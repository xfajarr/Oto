// Live prices pushed to the app. One Durable Object holds a single CoinGecko WebSocket (OnchainSimpleTokenPrice, the
// key stays on the server) and fans each update out to the phones watching that asset. It connects upstream only
// while a phone is connected, so credits (0.1 per pushed update) are spent only while someone is watching.
import { trustedOnchain } from './lib'

type Watched = { id: string; mint: string; mult: number; agg?: number }
export type Tick = { id: string; price: number; at: string; source: 'onchain' }
type Env = { COINGECKO_API_KEY?: string }

const CHANNEL = JSON.stringify({ channel: 'OnchainSimpleTokenPrice' })
const KEEPALIVE_MS = 30_000 // phones and proxies drop quiet sockets; xStocks can go minutes without a trade

export class PriceStream {
  private clients = new Map<WebSocket, Set<string>>() // phone socket -> asset ids it watches
  private byMint = new Map<string, Watched[]>()
  private last = new Map<string, Tick>()
  private upstream: WebSocket | null = null
  private connecting = false
  private ready = false
  private subscribed = new Set<string>()
  private retries = 0
  private keepalive: ReturnType<typeof setInterval> | undefined

  constructor(_state: unknown, private env: Env) {}

  async fetch(req: Request): Promise<Response> {
    const assets = JSON.parse(req.headers.get('x-assets') ?? '[]') as Watched[]
    const { 0: client, 1: server } = new WebSocketPair()
    server.accept()
    this.clients.set(server, new Set(assets.map((a) => a.id)))
    for (const a of assets) this.byMint.set(a.mint, [...(this.byMint.get(a.mint) ?? []).filter((x) => x.id !== a.id), a])
    // The last known price straight away, so the page does not wait for the next trade.
    for (const a of assets) {
      const t = this.last.get(a.id)
      if (t) server.send(JSON.stringify(t))
    }
    server.addEventListener('close', () => this.drop(server))
    server.addEventListener('error', () => this.drop(server))
    this.keepalive ??= setInterval(() => this.send({ type: 'ping' }), KEEPALIVE_MS)
    await this.connect()
    this.subscribeMissing()
    return new Response(null, { status: 101, webSocket: client })
  }

  private drop(ws: WebSocket) {
    this.clients.delete(ws)
    if (this.clients.size) return
    clearInterval(this.keepalive)
    this.keepalive = undefined
    // Nobody is watching: close on purpose. Cleared first, so its close event is not taken for a lost connection.
    const up = this.upstream
    this.upstream = null
    up?.close()
    this.ready = false
    this.subscribed.clear()
  }

  private async connect() {
    if (this.upstream || this.connecting || !this.env.COINGECKO_API_KEY) return
    this.connecting = true
    try {
      const res = await fetch('https://stream.coingecko.com/v1', {
        headers: { Upgrade: 'websocket', 'x-cg-pro-api-key': this.env.COINGECKO_API_KEY },
      })
      const ws = res.webSocket
      if (!ws) throw new Error(`upstream refused (${res.status})`)
      ws.accept()
      this.upstream = ws
      this.retries = 0
      ws.addEventListener('message', (e) => this.onUpstream(String(e.data)))
      ws.addEventListener('close', () => this.upstream === ws && this.lost('closed'))
      ws.addEventListener('error', () => this.upstream === ws && this.lost('error'))
    } catch (e) {
      this.lost((e as Error).message)
    } finally {
      this.connecting = false
    }
  }

  // Reconnect with backoff while phones are still watching.
  private lost(why: string) {
    console.error('price stream upstream:', why)
    this.upstream = null
    this.ready = false
    this.subscribed.clear()
    if (!this.clients.size) return
    const wait = Math.min(30_000, 1000 * 2 ** this.retries++)
    setTimeout(() => this.connect().then(() => this.subscribeMissing()), wait)
  }

  private onUpstream(raw: string) {
    let m: any
    try {
      m = JSON.parse(raw)
    } catch {
      return
    }
    if (m.type === 'welcome') this.upstream?.send(JSON.stringify({ command: 'subscribe', identifier: CHANNEL }))
    else if (m.type === 'confirm_subscription') {
      this.ready = true
      this.subscribeMissing()
    } else if (m.c === 'G1') {
      for (const a of this.byMint.get(m.ta) ?? []) {
        const price = trustedOnchain(Number(m.p), a.mult, Number(m.tr ?? m.r), a.agg)
        if (!price) continue
        const tick: Tick = { id: a.id, price, at: new Date(Number(m.t) * 1000).toISOString(), source: 'onchain' }
        this.last.set(a.id, tick)
        this.send(tick, a.id)
      }
    }
  }

  private subscribeMissing() {
    if (!this.ready || !this.upstream) return
    // ponytail: never unsubscribes until every phone leaves; CoinGecko allows 100 tokens per channel per socket.
    const missing = [...this.byMint.keys()].filter((mint) => !this.subscribed.has(mint))
    if (!missing.length) return
    missing.forEach((mint) => this.subscribed.add(mint))
    const data = { 'network_id:token_addresses': missing.map((mint) => 'solana:' + mint), action: 'set_tokens' }
    this.upstream.send(JSON.stringify({ command: 'message', identifier: CHANNEL, data: JSON.stringify(data) }))
  }

  private send(message: object, id?: string) {
    const text = JSON.stringify(message)
    for (const [ws, ids] of this.clients) {
      if (id && !ids.has(id)) continue
      try {
        ws.send(text)
      } catch {
        this.drop(ws)
      }
    }
  }
}
