import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { CURATED, ISSUERS, mergeUniverse, type Curated } from './assets'
import { PREVIEW_TEXT, aiDigest, listVoices, parseVoice, synthesize, ttsCacheUrl, isAvailable, type Ai, ATTRIBUTION, breakingMoves, briefText, llmDigest, newestFor, rankRelevant, relevantFirst, pickProvider, rulesDigest, sha256Hex, withinHours, type Tf, TFS, buildBrief, changePct, downsample, ohlcvToPoints, parseTf, pricesToPoints,  lastFridayClose, usMarketOpen, parseJupPrices, type JupInfo, parseMarkets, parseNews, parseTokenAccounts, topPoolAddress, weekendMove, type Bullet, type Market, type WeekendMove, type NewsItem, CALL_STT_MODEL, callMessages, callReply, toBase64, type Turn } from './lib'

type RateLimit = { limit(o: { key: string }): Promise<{ success: boolean }> }
type Env = { OTO_KV?: Kv; AI?: Ai; RL_API?: RateLimit; RL_AI?: RateLimit; LLM_BASE_URL?: string; LLM_API_KEY?: string; LLM_MODEL?: string; CALL_MODEL?: string; JUPITER_API_KEY?: string; COINGECKO_API_KEY: string; SOLANA_RPC_URL?: string; DEEPINFRA_API_KEY?: string; OPENAI_API_KEY?: string; SUMMARY_MODEL?: string; KOKORO_VOICE?: string; OPENAI_TTS_VOICE?: string }
const CG = 'https://pro-api.coingecko.com/api/v3'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
// Seeker's own token (Solana Mobile). CoinGecko id 'seeker'; priced in the same snapshot as the assets.
const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const SKR_ID = 'seeker'
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
const app = new Hono<{ Bindings: Env }>()
app.use('*', cors())
app.onError((e, c) => c.json({ error: e.message }, 502))

// Per-IP rate limits on everything; a much tighter one on routes that spend AI credits.
const AI_ROUTE = /^\/v1\/(call|tts|brief\/audio|voices\/[^/]+\/preview)$/
app.use('*', async (c, next) => {
  const ip = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local'
  const ai = AI_ROUTE.test(c.req.path)
  for (const rl of ai ? [c.env.RL_API, c.env.RL_AI] : [c.env.RL_API]) {
    if (rl && !(await rl.limit({ key: ip })).success) {
      c.header('retry-after', '60')
      return c.json({ error: 'rate_limited', message: 'Too many requests. Try again in a minute.' }, 429)
    }
  }
  await next()
})

// Workers Cache API wrapper: cache the JSON result of `fn` for `ttl` seconds.
// lkg = also keep a last-known-good copy in KV: refreshed on every success, served if `fn` throws.
type Kv = { get(k: string, t: 'json' | 'arrayBuffer'): Promise<any>; put(k: string, v: string | ArrayBuffer, o?: { expirationTtl?: number }): Promise<void> }
async function cached<T>(c: { env?: any; executionCtx: { waitUntil(p: Promise<unknown>): void } }, key: string, ttl: number, fn: () => Promise<T>, lkg = false): Promise<T> {
  const req = new Request('https://cache.oto.local/' + encodeURIComponent(key))
  const hit = await (caches as any).default.match(req)
  if (hit) return hit.json()
  const kv: Kv | undefined = lkg ? c.env?.OTO_KV : undefined
  let v: T
  try { v = await fn() }
  catch (e) {
    const old = await kv?.get('lkg:' + key, 'json').catch(() => null)
    if (old == null) throw e
    console.error(`serving last-known-good ${key}:`, (e as Error).message)
    return old as T
  }
  c.executionCtx.waitUntil((caches as any).default.put(req, new Response(JSON.stringify(v), { headers: { 'cache-control': `max-age=${ttl}` } })))
  if (kv) c.executionCtx.waitUntil(kv.put('lkg:' + key, JSON.stringify(v), { expirationTtl: 7 * 86400 }).catch(() => {}))
  return v
}

async function cg(env: Env, path: string, q: Record<string, string | number> = {}): Promise<any> {
  if (!env.COINGECKO_API_KEY) throw new Error('COINGECKO_API_KEY is not configured')
  const r = await fetch(`${CG}${path}?${new URLSearchParams(q as any)}`, { headers: { 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
  if (!r.ok) throw new Error(`CoinGecko ${path} -> ${r.status}`)
  return r.json()
}

// Every Solana xStock on CoinGecko (category xstocks-ecosystem) + curated extras. Refreshed every 6h; curated list if CoinGecko is down.
const universe = async (c: any): Promise<Curated[]> => {
  try {
    return await cached<Curated[]>(c, 'universe:v3', 21600, async () => {
      const [cat, list] = await Promise.all([
        cg(c.env, '/coins/markets', { vs_currency: 'usd', category: 'xstocks-ecosystem', per_page: 250 }),
        cg(c.env, '/coins/list', { include_platform: 'true' })])
      return mergeUniverse(CURATED, cat, list)
    }, true)
  } catch (e) { console.error('universe:', (e as Error).message); return CURATED }
}
const findAsset = async (c: any, id: string) => (await universe(c)).find(a => a.id === id)

const markets = (c: any) => cached<Record<string, Market>>(c, 'markets:v2', 60, async () => parseMarkets(await cg(c.env, '/coins/markets', {
  vs_currency: 'usd', ids: (await universe(c)).map(a => a.id).join(','), sparkline: 'true', price_change_percentage: '24h', per_page: 250 })), true)

// Jupiter Price v3 per mint: Token-2022 multiplier + underlying stock price (50 ids per call), 60s.
const jup = (c: any) => cached<Record<string, JupInfo>>(c, 'jup:v1', 60, async () => {
  const mints = (await universe(c)).map(a => a.mint)
  const key = c.env.JUPITER_API_KEY
  const base = key ? 'https://api.jup.ag/price/v3' : 'https://lite-api.jup.ag/price/v3'
  const out: Record<string, JupInfo> = {}
  for (let i = 0; i < mints.length; i += 50) {
    const r = await fetch(`${base}?ids=${mints.slice(i, i + 50).join(',')}`, { headers: key ? { 'x-api-key': key } : {} })
    if (!r.ok) throw new Error(`Jupiter price -> ${r.status}`)
    Object.assign(out, parseJupPrices(await r.json(), new Date()))
  }
  return out
}, true).catch(e => { console.error('jup:', (e as Error).message); return {} as Record<string, JupInfo> })
const multiplierOf = (j: Record<string, JupInfo>, a: Curated) => j[a.mint]?.multiplier ?? 1

// One price snapshot for every asset (CoinGecko aggregated, already in per-share UI units), 20s.
type Snap = Record<string, { usd: number; change24h: number | null; updatedAt: string }>
const snapshot = (c: any) => cached<Snap>(c, 'simple:v1', 20, async () => {
  const r = await cg(c.env, '/simple/price', { ids: [...(await universe(c)).map(a => a.id), SKR_ID].join(','), vs_currencies: 'usd',
    include_24hr_change: 'true', include_last_updated_at: 'true' })
  const out: Snap = {}
  for (const [id, v] of Object.entries<any>(r ?? {})) if (v?.usd > 0)
    out[id] = { usd: v.usd, change24h: v.usd_24h_change ?? null, updatedAt: new Date((v.last_updated_at ?? 0) * 1000).toISOString() }
  return out
}, true)

const toAsset = (a: Curated, m: Market, multiplier = 1) => ({
  id: a.id, symbol: a.symbol, name: a.name, kind: a.kind, blurb: a.blurb, mint: a.mint, decimals: a.decimals,
  issuer: ISSUERS[a.issuer].label, tradingHours: ISSUERS[a.issuer].tradingHours, logoUrl: m.logoUrl, priceUsd: m.priceUsd, change24hPct: m.change24hPct, multiplier })

// ?ids=a,b -> those assets from the full universe (unknown ids ignored). Missing -> first `fallback` curated (featured) assets,
// so feeds that cost one CoinGecko call per asset (weekend tape, breaking) stay bounded.
const pick = async (c: any, ids: string | undefined, fallback = CURATED.length) => {
  const want = ids?.split(',').map(s => s.trim()).filter(Boolean)
  return want?.length ? (await universe(c)).filter(a => want.includes(a.id)).slice(0, 25) : CURATED.slice(0, fallback)
}

app.get('/health', c => c.json({ ok: true }))

app.get('/v1/assets', async c => {
  const [m, j] = await Promise.all([markets(c), jup(c)])
  return c.json({ assets: (await universe(c)).filter(a => m[a.id]).map(a => toAsset(a, m[a.id], multiplierOf(j, a))), attribution: ATTRIBUTION })
})

// Holder count from onchain token info (CoinGecko marks it Beta); null if unavailable.
const holders = (c: any, a: Curated) => cached<number | null>(c, 'holders:' + a.mint, 600, async () => {
  try { return (await cg(c.env, `/onchain/networks/solana/tokens/${a.mint}/info`))?.data?.attributes?.holders?.count ?? null } catch { return null }
})

app.get('/v1/assets/:id', async c => {
  const a = await findAsset(c, c.req.param('id'))
  const m = a && (await markets(c))[a.id]
  if (!a || !m) return c.json({ error: 'unknown asset' }, 404)
  // Underlying stock price comes from Jupiter's stockData (secondary source); CoinGecko stays the token price source.
  const info = (await jup(c))[a.mint]
  const stock = info?.stockPrice ?? null
  return c.json({ asset: { ...toAsset(a, m, info?.multiplier ?? 1), sparkline7d: m.sparkline,
    referencePriceUsd: stock, premiumPct: stock ? (m.priceUsd / stock - 1) * 100 : null, stockUpdatedAt: info?.stockUpdatedAt ?? null,
    marketOpen: usMarketOpen(new Date()),
    stats: { marketCapUsd: m.marketCapUsd, volume24hUsd: m.volume24hUsd, holders: await holders(c, a) },
    explainer: ISSUERS[a.issuer].explainer(a) }, attribution: ATTRIBUTION })
})

const chartPoints = (c: any, a: Curated, tf: Tf) => cached(c, `chart:${a.id}:${tf}`, TFS[tf].ttl, async () => {
  let pts = pricesToPoints((await cg(c.env, `/coins/${a.id}/market_chart`, { vs_currency: 'usd', days: TFS[tf].days })).prices)
  if (!pts.length) { // fallback: onchain pool OHLCV
    const pool = await cached<string | null>(c, 'pool:' + a.mint, 3600, async () => topPoolAddress(await cg(c.env, `/onchain/networks/solana/tokens/${a.mint}/pools`)))
    const [frame, aggregate, limit] = TFS[tf].ohlcv
    // onchain candles are priced per raw token: divide by the scaled-UI multiplier to get per-share prices
    const mult = multiplierOf(await jup(c), a)
    if (pool) pts = ohlcvToPoints((await cg(c.env, `/onchain/networks/solana/pools/${pool}/ohlcv/${frame}`, { aggregate, limit, currency: 'usd', token: a.mint }))?.data?.attributes?.ohlcv_list)
      .map(p => ({ time: p.time, value: p.value / mult }))
  }
  return downsample(pts)
})

app.get('/v1/assets/:id/chart', async c => {
  const tf = parseTf(c.req.query('tf'))
  if (!tf) return c.json({ error: 'tf must be one of 1D, 1W, 1M, 3M, 1Y, ALL' }, 400)
  const a = await findAsset(c, c.req.param('id'))
  if (!a) return c.json({ error: 'unknown asset' }, 404)
  const points = await chartPoints(c, a, tf)
  return c.json({ tf, points, changePct: changePct(points), attribution: ATTRIBUTION })
})

// Live prices. Per asset: CoinGecko onchain token price (10s) divided by the Token-2022 multiplier, used only when the
// pools are deep (>= $250k reserve) and it agrees with CoinGecko's aggregated price within 2%; otherwise the aggregated
// /simple/price snapshot (20s). Each price carries its upstream time so the app can show "Live" honestly.
app.get('/v1/prices', async c => {
  const assets = await pick(c, c.req.query('ids'))
  const [snap, j] = await Promise.all([snapshot(c), jup(c)])
  const out: Record<string, { price: number; updatedAt: string; source: 'onchain' | 'coingecko' }> = {}
  for (let i = 0; i < assets.length; i += 30) {
    const chunk = assets.slice(i, i + 30)
    const onchain = await cached<{ at: string; prices: Record<string, string>; reserves: Record<string, string> }>(c, 'px2:' + chunk.map(a => a.mint).join(','), 10, async () => {
      const r = await cg(c.env, `/onchain/simple/networks/solana/token_price/${chunk.map(a => a.mint).join(',')}`, { include_total_reserve_in_usd: 'true' })
      const at = r?.data?.attributes ?? {}
      return { at: new Date().toISOString(), prices: at.token_prices ?? {}, reserves: at.total_reserve_in_usd ?? {} }
    }).catch(() => null)
    for (const a of chunk) {
      const agg = snap[a.id]
      const raw = Number(onchain?.prices[a.mint])
      const ui = raw > 0 ? raw / multiplierOf(j, a) : 0
      const deep = Number(onchain?.reserves[a.mint]) >= 250_000
      if (ui > 0 && deep && agg && Math.abs(ui / agg.usd - 1) <= 0.02) out[a.id] = { price: ui, updatedAt: onchain!.at, source: 'onchain' }
      else if (agg) out[a.id] = { price: agg.usd, updatedAt: agg.updatedAt, source: 'coingecko' }
    }
  }
  return c.json({ prices: out, at: new Date().toISOString(), attribution: ATTRIBUTION })
})

async function news(c: any, ids: Curated[]) {
  const key = ids.map(a => a.id).join(',')
  return cached(c, 'news2:' + key, 600, async () => {
    // CoinGecko /news can repeat a story: dedupe by URL on every path, newest first
    const uniq = (xs: NewsItem[]) => [...new Map(xs.map(n => [n.url, n])).values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    const general = async () => relevantFirst(uniq(parseNews(await cg(c.env, '/news', { per_page: 20, type: 'news' }), null)))
    if (!ids.length) return general()
    const per = await Promise.all(ids.map(async a => parseNews(await cg(c.env, '/news', { coin_id: a.id, per_page: 5, type: 'news' }), a.id)))
    const own = withinHours(per.flat(), new Date(), 14 * 24) // a year-old headline under a live price reads as today's news
    const out = own.length ? uniq(own) : await general() // no fresh coverage for these assets -> general news, assetId null
    return out.slice(0, 20)
  })
}
app.get('/v1/news', async c => c.json({ items: await news(c, await pick(c, c.req.query('ids'), 0)), attribution: ATTRIBUTION }))

async function weekend(c: any, assets: Curated[]): Promise<WeekendMove[]> {
  const m = await markets(c)
  const fri = lastFridayClose(new Date())
  const res = await Promise.all(assets.filter(a => m[a.id]).map(async a => {
    const ohlcv = await cached<number[][]>(c, `ohlcv:${a.mint}:${fri}`, 600, async () => {
      const pool = await cached<string | null>(c, 'pool:' + a.mint, 3600, async () =>
        topPoolAddress(await cg(c.env, `/onchain/networks/solana/tokens/${a.mint}/pools`)))
      if (!pool) return []
      // hourly candles, USD, priced in terms of this token; 7d+ of history covers the Friday cutoff
      const r = await cg(c.env, `/onchain/networks/solana/pools/${pool}/ohlcv/hour`, { aggregate: 1, limit: 240, currency: 'usd', token: a.mint })
      return r?.data?.attributes?.ohlcv_list ?? []
    })
    return weekendMove(ohlcv, fri, m[a.id].priceUsd, a.id, a.symbol)
  }))
  return res.filter((x): x is WeekendMove => !!x)
}
app.get('/v1/weekend-tape', async c => c.json({ items: await weekend(c, await pick(c, c.req.query('ids'))), attribution: ATTRIBUTION }))

// One brief per hour shared through KV, so every data center asks for the same lines the cron already voiced.
const hourSlot = () => Math.floor(Date.now() / 3600_000)
const brief = (c: any) => {
  const key = `brief:${c.req.query('ids') ?? ''}:${hourSlot()}`
  return cached(c, key, 3600, async () => {
    const kv: Kv | undefined = c.env?.OTO_KV
    const shared = await kv?.get(key, 'json').catch(() => null)
    if (shared) return shared as Awaited<ReturnType<typeof buildBriefNow>>
    const b = await buildBriefNow(c)
    await kv?.put(key, JSON.stringify(b), { expirationTtl: 7200 }).catch(() => {})
    return b
  })
}
async function buildBriefNow(c: any) {
  const ids = c.req.query('ids')
  const assets = await pick(c, ids, 3)
  const all = await universe(c)
  const [m, n, w, d] = await Promise.all([markets(c), news(c, assets), weekend(c, assets), digest(c, ids)])
  const held = assets.filter(a => m[a.id]).map(a => ({ id: a.id, symbol: a.symbol, name: a.name, m: m[a.id] }))
  // breaking/headlines are exactly what /v1/digest returns for the same ids; breaking names must be speakable even if not held
  const extra = d.breaking.filter(b => !held.some(h => h.id === b.assetId)).flatMap(b => { const a = all.find(x => x.id === b.assetId); return a ? [{ id: a.id, symbol: a.symbol, name: a.name, m: m[a.id] }] : [] })
  return buildBrief(new Date(), held.concat(extra).filter((h, i, all) => all.findIndex(x => x.id === h.id) === i), n, w,
    { picks: !ids, breaking: d.breaking, bullets: d.bullets, news: n })
}
app.get('/v1/brief', async c => c.json({ ...(await brief(c)), attribution: ATTRIBUTION }))

// Cached MP3 (voice + text hash). Synthesis (paid/neuron-metered) happens only on a cache miss.
const inflight = new Map<string, Promise<ArrayBuffer | null>>()
/** Cached MP3 for (voice, text). Synthesizes once per text even if requests race; null when TTS fails.
 * keep = also store it in KV (global), for audio the cron pre-voices. */
async function getAudio(c: any, v: NonNullable<ReturnType<typeof parseVoice>>, t: string, ttl: number, keep = false) {
  const key = new Request(await ttsCacheUrl(v.id, t))
  const hit = await (caches as any).default.match(key)
  if (hit) return { audio: await hit.arrayBuffer() as ArrayBuffer, hit: true }
  const kv: Kv | undefined = c.env?.OTO_KV
  const kvKey = 'tts:' + key.url.split('/').pop()
  const stored: ArrayBuffer | null = await kv?.get(kvKey, 'arrayBuffer').catch(() => null) ?? null
  if (stored?.byteLength) {
    c.executionCtx.waitUntil((caches as any).default.put(key, new Response(stored, { headers: { 'content-type': 'audio/mpeg', 'cache-control': `max-age=${ttl}` } })))
    return { audio: stored, hit: true }
  }
  // waitUntil keeps synthesis running (and caching) if the app gives up waiting.
  let job = inflight.get(key.url)
  if (!job) {
    job = synthesize(v, t, c.env).then(async a => {
      if (a?.byteLength) await (caches as any).default.put(key, new Response(a, { headers: { 'content-type': 'audio/mpeg', 'cache-control': `max-age=${ttl}` } }))
      if (a?.byteLength && keep) await kv?.put(kvKey, a, { expirationTtl: ttl }).catch(() => {})
      return a
    }).finally(() => inflight.delete(key.url))
    inflight.set(key.url, job)
  }
  c.executionCtx.waitUntil(job)
  const audio = await job
  return audio?.byteLength ? { audio, hit: false } : null
}

async function audioResponse(c: any, voiceId: string | undefined, text: (() => Promise<string>) | string, ttl: number) {
  const v = parseVoice(voiceId)
  if (!v || v.provider === 'device' || !isAvailable(v, c.env)) return c.json({ error: 'voice_unavailable' }, 404)
  const t = typeof text === 'string' ? text : await text()
  const r = await getAudio(c, v, t, ttl)
  if (!r) return c.json({ error: 'tts_failed' }, 503)
  console.log(`tts ${r.hit ? 'cache HIT' : 'synthesized'} voice=${v.id} chars=${t.length} bytes=${r.audio.byteLength}`)
  return new Response(r.audio, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*', 'x-tts-cache': r.hit ? 'HIT' : 'MISS' } })
}
// Short spoken replies (Call mode). Text is capped so this can't be used as a free bulk TTS.
app.get('/v1/tts', c => {
  const text = (c.req.query('text') ?? '').trim()
  if (!text || text.length > 500) return c.json({ error: 'text must be 1-500 characters' }, 400)
  return audioResponse(c, c.req.query('voice'), text, 86400)
})
app.get('/v1/voices', c => c.json(listVoices(c.env)))
app.get('/v1/brief/audio', c => audioResponse(c, c.req.query('voice'), async () => briefText((await brief(c)).segments), 86400))
app.get('/v1/voices/:id/preview', c => audioResponse(c, c.req.param('id'), PREVIEW_TEXT, 30 * 86400))

// Call mode: multipart { audio (m4a) | text, history (JSON Turn[]) } + ?ids=&voice= -> { transcript, reply, audioUrl }.
// Whisper (Workers AI) for speech-to-text, then the same LLM chain as the digest, grounded in today's brief.
app.post('/v1/call', async c => {
  const form = await c.req.formData().catch(() => null)
  if (!form) return c.json({ error: 'form_required' }, 400)
  let history: Turn[] = []
  try { history = JSON.parse(String(form.get('history') ?? '[]')).filter((t: Turn) => (t.role === 'user' || t.role === 'otto') && typeof t.text === 'string') } catch {}
  // A typed/tapped question skips speech-to-text.
  let transcript = String(form.get('text') ?? '').trim().slice(0, 500)
  if (!transcript) {
    const audio = form.get('audio') as unknown as Blob | null
    if (!audio || typeof audio === 'string' || !audio.size) return c.json({ error: 'audio_or_text_required' }, 400)
    if (audio.size > 4_000_000) return c.json({ error: 'audio_too_long' }, 413)
    if (!c.env.AI) return c.json({ error: 'stt_unavailable' }, 503)
    const stt = await c.env.AI.run(CALL_STT_MODEL, { audio: toBase64(await audio.arrayBuffer()), language: 'en' }).catch((e: Error) => { console.error('stt error:', e.message); return null })
    transcript = String(stt?.text ?? '').trim()
    if (!transcript) return c.json({ transcript: '', reply: "Sorry, I couldn't hear that. Could you say it again?" })
  }
  const b = await brief(c)
  const d = await digest(c, c.req.query('ids'))
  const context = [briefText(b.segments), ...d.bullets.map(x => '- ' + x.text)].join('\n').slice(0, 6000)
  // CALL_MODEL: optional faster model just for Call ("workers-ai" = Cloudflare's Llama 4 Scout); default = same as the digest.
  const base = pickProvider(c.env as any)
  const callProvider = c.env.CALL_MODEL === 'workers-ai' ? null : base && c.env.CALL_MODEL ? { ...base, chatModel: c.env.CALL_MODEL } : base
  const reply = await callReply(callMessages(context, history, transcript), callProvider, c.env.AI)
  const said = reply ?? "I'm having trouble thinking right now. Try again in a moment."
  // Speak it in the caller's Radio voice: synthesize + cache now so the app's GET of audioUrl is an instant cache hit.
  const v = parseVoice(c.req.query('voice'))
  let audioUrl: string | null = null
  if (v && v.provider !== 'device' && isAvailable(v, c.env) && (await getAudio(c, v, said, 86400)))
    audioUrl = `/v1/tts?voice=${encodeURIComponent(v.id)}&text=${encodeURIComponent(said)}`
  console.log(`call turn chars=${transcript.length} reply=${reply ? reply.length : 'none'} audio=${!!audioUrl}`)
  return c.json({ transcript, reply: said, audioUrl })
})

async function digest(c: any, ids: string | undefined) {
  const assets = await pick(c, ids, 0) // none -> general market news
  const now = new Date()
  const m = await markets(c)
  const scope = ids ? assets : CURATED
  // bullets: cached 30 min per ids set; breaking is recomputed (cheap, 60s-cached inputs)
  const d = await cached<{ generatedAt: string; source: string; bullets: Bullet[] }>(c, 'digest:' + assets.map(a => a.id).join(','), 1800, async () => {
    let items = withinHours(await news(c, assets), now)
    if (!items.length && assets.length) items = withinHours(await news(c, []), now) // nothing fresh for these assets -> general news
    const ctx = assets.filter(a => m[a.id]).map(a => { const p = m[a.id].change24hPct
      return `${a.symbol}: $${m[a.id].priceUsd.toFixed(2)}${p == null ? '' : `, ${p.toFixed(1)}% in 24h`}` })
    items = rankRelevant(items).slice(0, 15) // relevance first; only top up with generic news if <3 relevant
    const p = pickProvider(c.env) // DeepInfra > OpenAI > Workers AI (free tier) > rules
    const llm = !items.length ? null : p ? await llmDigest(items, ctx, p) : c.env.AI ? await aiDigest(items, ctx, c.env.AI) : null
    return { generatedAt: now.toISOString(), source: llm ? 'llm' : 'rules', bullets: llm ?? rulesDigest(items) }
  })
  const rows = await Promise.all(scope.filter(a => m[a.id]).map(async a => ({ assetId: a.id, symbol: a.symbol, change24hPct: m[a.id].change24hPct, day: await chartPoints(c, a, '1D') })))
  const breaking = breakingMoves(rows)
  const bnews = breaking.length ? withinHours(await news(c, scope.filter(a => breaking.some(b => b.assetId === a.id))), now) : []
  for (const b of breaking) b.headline = newestFor(bnews, b.assetId)
  return { ...d, windowHours: 24, breaking }
}
app.get('/v1/digest', async c => c.json({ ...(await digest(c, c.req.query('ids'))), attribution: ATTRIBUTION }))

// Wallet holdings, read server-side so the phone makes no RPC calls. One batched JSON-RPC request to the configured
// RPC (Helius): token accounts for both token programs + SOL balance. Fallback: Jupiter Ultra holdings. 15s cache per
// wallet; ?fresh=1 bypasses it (used right after a buy). Values use the same 20s price snapshot as the lists.
type Balances = { tokens: Record<string, number>; sol: number; slot: number | null }
async function rpcBalances(rpc: string, wallet: string): Promise<Balances> {
  const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify([
    ...TOKEN_PROGRAMS.map((programId, id) => ({ jsonrpc: '2.0', id, method: 'getTokenAccountsByOwner', params: [wallet, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }] })),
    { jsonrpc: '2.0', id: 9, method: 'getBalance', params: [wallet, { commitment: 'confirmed' }] }]) })
  if (!r.ok) throw new Error(`RPC -> ${r.status}`)
  const res: any[] = await r.json()
  const err = res.find(x => x.error)
  if (err) throw new Error('RPC: ' + err.error.message)
  const tokens: Record<string, number> = {}
  for (const x of res.filter(x => x.id !== 9)) for (const [k, v] of Object.entries(parseTokenAccounts(x))) tokens[k] = (tokens[k] ?? 0) + v
  const bal = res.find(x => x.id === 9)?.result
  return { tokens, sol: (bal?.value ?? 0) / 1e9, slot: bal?.context?.slot ?? null }
}
async function jupBalances(key: string | undefined, wallet: string): Promise<Balances> {
  const r = await fetch(`${key ? 'https://api.jup.ag' : 'https://lite-api.jup.ag'}/ultra/v1/holdings/${wallet}`, { headers: key ? { 'x-api-key': key } : {} })
  if (!r.ok) throw new Error(`Jupiter holdings -> ${r.status}`)
  const j: any = await r.json()
  const tokens: Record<string, number> = {}
  for (const [mint, accts] of Object.entries<any>(j?.tokens ?? {}))
    tokens[mint] = (accts as any[]).reduce((n, x) => n + Number(x.uiAmountString ?? x.uiAmount ?? 0), 0)
  return { tokens, sol: Number(j?.uiAmountString ?? j?.uiAmount ?? 0), slot: null }
}
app.get('/v1/portfolio/:wallet', async c => {
  const wallet = c.req.param('wallet')
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) return c.json({ error: 'invalid wallet address' }, 400)
  const load = async () => {
    try { return await rpcBalances(c.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com', wallet) }
    catch (e) { console.error('portfolio rpc:', (e as Error).message); return jupBalances(c.env.JUPITER_API_KEY, wallet) }
  }
  const b = c.req.query('fresh') === '1' ? await load() : await cached<Balances>(c, 'bal:' + wallet, 15, load)
  const [snap, m] = await Promise.all([snapshot(c).catch(() => ({} as Snap)), markets(c)])
  const price = (id: string) => snap[id]?.usd ?? m[id]?.priceUsd ?? 0
  const holdings = (await universe(c)).filter(a => b.tokens[a.mint] > 0 && price(a.id) > 0)
    .map(a => ({ assetId: a.id, amount: b.tokens[a.mint], valueUsd: b.tokens[a.mint] * price(a.id) }))
  return c.json({ totalUsd: holdings.reduce((s, h) => s + h.valueUsd, 0), holdings, usdc: b.tokens[USDC] ?? 0, sol: b.sol, slot: b.slot,
    skr: { amount: b.tokens[SKR] ?? 0, priceUsd: snap[SKR_ID]?.usd ?? null }, attribution: ATTRIBUTION })
})

// Cron (every minute): refresh the shared datasets so KV always holds a recent last-known-good copy.
// (Cache API is per data center, so the cron can't warm it for users elsewhere; KV is global.)
async function scheduled(_: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
  const c = { env, executionCtx: ctx, req: { query: () => undefined } }
  await Promise.allSettled([markets(c), snapshot(c), jup(c), voiceBrief(c)])
}

// Voice the default (no wallet) brief once an hour so Morning Radio starts on a cache hit, not a cold synthesis.
async function voiceBrief(c: any) {
  const kv: Kv | undefined = c.env.OTO_KV
  const v = parseVoice(undefined)
  if (!kv || !v || !isAvailable(v, c.env)) return
  const mark = 'voiced:' + hourSlot()
  if (await kv.get(mark, 'json').catch(() => null)) return
  await kv.put(mark, '1', { expirationTtl: 7200 }) // claim the slot first so the next minute's run doesn't redo it
  const b = await brief(c)
  for (const line of b.segments.flatMap((s: { lines: string[] }) => s.lines)) await getAudio(c, v, line, 86400, true)
}

export default { fetch: app.fetch, scheduled }
