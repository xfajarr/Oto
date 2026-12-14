import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { CURATED, ISSUERS, mergeUniverse, type Curated } from './assets'
import { base58Decode, cosign, feePayer, fromB64, parseTx, sameBytes, toB64 } from './sponsor'
export { PriceStream } from './stream'
import { PREVIEW_TEXT, aiDigest, listVoices, parseVoice, synthesize, ttsCacheUrl, isAvailable, type Ai, ATTRIBUTION, breakingMoves, briefText, llmDigest, newestFor, rankRelevant, relevantFirst, pickProvider, rulesDigest, withinHours, type Tf, TFS, buildBrief, changePct, downsample, ohlcvToPoints, parseTf, pricesToPoints, lastFridayClose, usMarketOpen, withSources, parseJupPrices, type JupInfo, parseMarkets, parseNews, ogImage, logoOnly, parseTokenAccounts, topPoolAddress, weekendMove, type Bullet, type Market, type WeekendMove, type NewsItem, CALL_STT_MODEL, callMessages, callReply, toBase64, type Turn, normalizeIds, briefKey, liveSlot, lineAt, newsLine, mergeTold, type Told, trustedOnchain, parseTrade, balanceWeek, companyAbout, auraStream, type Trade, dedupeNews, type Segment } from './lib'

type RateLimit = { limit(o: { key: string }): Promise<{ success: boolean }> }
type Env = { OTO_KV?: Kv; AI?: Ai; RL_API?: RateLimit; RL_AI?: RateLimit; LLM_BASE_URL?: string; LLM_API_KEY?: string; LLM_MODEL?: string; CALL_MODEL?: string; JUPITER_API_KEY?: string; COINGECKO_API_KEY: string; SOLANA_RPC_URL?: string; DEEPINFRA_API_KEY?: string; OPENAI_API_KEY?: string; SUMMARY_MODEL?: string; KOKORO_VOICE?: string; OPENAI_TTS_VOICE?: string; FEE_PAYER_SECRET?: string; PRICES?: DurableObjectNamespace; DB?: D1Database }
const CG = 'https://pro-api.coingecko.com/api/v3'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const SKR = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const SKR_ID = 'seeker'
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
const app = new Hono<{ Bindings: Env; Variables: { aiCounted: boolean } }>()
app.onError((e, c) => {
  if (e instanceof HTTPException) return e.getResponse()
  console.error(`${c.req.path}:`, e.message)
  return c.json({ error: 'upstream_unavailable' }, 502)
})

const clientIp = (c: any): string => c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'local'
const tooMany = () => new HTTPException(429, { res: Response.json({ error: 'rate_limited', message: 'Too many requests. Try again in a minute.' },
  { status: 429, headers: { 'retry-after': '60' } }) })
app.use('*', async (c, next) => {
  if (c.env.RL_API && !(await c.env.RL_API.limit({ key: clientIp(c) })).success) throw tooMany()
  await next()
})
// Spends one RL_AI token per request, only when it is about to pay for AI (LLM, speech) on a cache miss.
async function aiLimit(c: any) {
  if (c.cron || c.get('aiCounted')) return
  c.set('aiCounted', true)
  if (c.env.RL_AI && !(await c.env.RL_AI.limit({ key: clientIp(c) })).success) throw tooMany()
}

// Workers Cache API wrapper: cache the JSON result of `fn` for `ttl` seconds.
// lkg = serve the KV last-known-good copy if `fn` throws. Only the cron writes that copy (c.lkgWrite), to stay under the KV write quota.
type Kv = { get(k: string, t: 'json' | 'arrayBuffer'): Promise<any>; put(k: string, v: string | ArrayBuffer, o?: { expirationTtl?: number }): Promise<void>; delete(k: string): Promise<void> }
type Ctx = { env?: any; lkgWrite?: boolean; executionCtx: { waitUntil(p: Promise<unknown>): void } }
async function cached<T>(c: Ctx, key: string, ttl: number, fn: () => Promise<T>, lkg = false): Promise<T> {
  const req = new Request('https://cache.oto.local/' + encodeURIComponent(key))
  const kv: Kv | undefined = lkg ? c.env?.OTO_KV : undefined
  const hit = await (caches as any).default.match(req)
  let v: T
  if (hit) v = await hit.json()
  else {
    try { v = await fn() }
    catch (e) {
      const old = await kv?.get('lkg:' + key, 'json').catch(() => null)
      if (old == null) throw e
      console.error(`serving last-known-good ${key}:`, (e as Error).message)
      return old as T
    }
    c.executionCtx.waitUntil((caches as any).default.put(req, new Response(JSON.stringify(v), { headers: { 'cache-control': `max-age=${ttl}` } })))
  }
  if (kv && c.lkgWrite) c.executionCtx.waitUntil(kv.put('lkg:' + key, JSON.stringify(v), { expirationTtl: 7 * 86400 }).catch(() => {}))
  return v
}

async function cg(env: Env, path: string, q: Record<string, string | number> = {}): Promise<any> {
  if (!env.COINGECKO_API_KEY) throw new Error('COINGECKO_API_KEY is not configured')
  const r = await fetch(`${CG}${path}?${new URLSearchParams(q as any)}`, { headers: { 'x-cg-pro-api-key': env.COINGECKO_API_KEY } })
  if (!r.ok) throw new Error(`CoinGecko ${path} -> ${r.status}`)
  return r.json()
}

// Every Solana xStock on CoinGecko (category xstocks-ecosystem) + curated extras, with decimals read onchain.
async function fetchUniverse(env: Env): Promise<Curated[]> {
  const [cat, list] = await Promise.all([
    cg(env, '/coins/markets', { vs_currency: 'usd', category: 'xstocks-ecosystem', per_page: 250 }),
    cg(env, '/coins/list', { include_platform: 'true' })])
  const known = new Set(CURATED.map(a => a.id))
  const sol = new Map<string, string | null | undefined>(list.map((x: any) => [x.id, x.platforms?.solana]))
  const mints = cat.filter((x: any) => !known.has(x.id)).map((x: any) => sol.get(x.id)).filter((m: any): m is string => !!m && m.startsWith('Xs'))
  const decimals: Record<string, number> = {}
  for (let i = 0; i < mints.length; i += 30) {
    const r = await cg(env, `/onchain/networks/solana/tokens/multi/${mints.slice(i, i + 30).join(',')}`)
    for (const t of r?.data ?? []) if (Number.isInteger(t?.attributes?.decimals)) decimals[t.attributes.address] = t.attributes.decimals
  }
  return mergeUniverse(CURATED, cat, list, decimals)
}
// KV holds the universe globally with its fetch time, so a cold data center reads it instead of refetching CoinGecko.
const UNIVERSE_TTL = 21600
const universe = async (c: any): Promise<Curated[]> => {
  try {
    return await cached<Curated[]>(c, 'universe:v4', UNIVERSE_TTL, async () => {
      const kv: Kv | undefined = c.env?.OTO_KV
      const stored: { at: number; assets: Curated[] } | null = await kv?.get('universe:v4', 'json').catch(() => null) ?? null
      if (stored && Date.now() - stored.at < UNIVERSE_TTL * 1000) return stored.assets
      try {
        const assets = await fetchUniverse(c.env)
        await kv?.put('universe:v4', JSON.stringify({ at: Date.now(), assets })).catch(() => {})
        return assets
      } catch (e) { if (stored) return stored.assets; throw e }
    })
  } catch (e) { console.error('universe:', (e as Error).message); return CURATED }
}
const findAsset = async (c: any, id: string) => (await universe(c)).find(a => a.id === id)

const markets = (c: any) => cached<Record<string, Market>>(c, 'markets:v3', 60, async () => parseMarkets(await cg(c.env, '/coins/markets', {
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

// ?ids= -> known universe assets only, sorted, deduped and capped, so callers can't mint unbounded cache keys.
const pick = async (c: any, raw: string | undefined): Promise<Curated[]> => {
  const u = await universe(c)
  return normalizeIds(raw, u.map(a => a.id)).map(id => u.find(a => a.id === id)!)
}

app.get('/health', c => c.json({ ok: true }))

/**
 * Markets with the 24h change filled from /simple/price where /coins/markets and its line have none. Left empty after
 * that, the token has not traded for days (no line, no change), so its price has not moved: 0.
 */
async function marketsWithChange(c: any): Promise<Record<string, Market>> {
  const [m, snap] = await Promise.all([markets(c), snapshot(c).catch(() => ({} as Snap))])
  return Object.fromEntries(Object.entries(m).map(([id, v]) => [id, v.change24hPct == null ? { ...v, change24hPct: snap[id]?.change24h ?? 0 } : v]))
}

app.get('/v1/assets', async c => {
  const [m, j] = await Promise.all([marketsWithChange(c), jup(c)])
  return c.json({ assets: (await universe(c)).filter(a => m[a.id]).map(a => ({ ...toAsset(a, m[a.id], multiplierOf(j, a)), spark24h: m[a.id].sparkline.slice(-24) })),
    attribution: ATTRIBUTION })
})

// Holder count from onchain token info (CoinGecko marks it Beta); null if unavailable.
const holders = (c: any, a: Curated) => cached<number | null>(c, 'holders:' + a.mint, 600, async () => {
  try { return (await cg(c.env, `/onchain/networks/solana/tokens/${a.mint}/info`))?.data?.attributes?.holders?.count ?? null } catch { return null }
})

// What the company or fund behind a token does (companyAbout), written once per token and kept in KV for good. Waits
// at most 6 s on the first view; null until one is written.
async function aboutOf(c: any, a: Curated): Promise<string | null> {
  const kv: Kv | undefined = c.env.OTO_KV
  const key = 'about:v1:' + a.id
  const stored: { text: string } | null = await kv?.get(key, 'json').catch(() => null)
  if (stored?.text) return stored.text
  const p = pickProvider(c.env)
  if (!p) return null
  const text = await Promise.race([companyAbout(a.name, a.symbol, a.kind, p), new Promise<null>(r => setTimeout(() => r(null), 6000))])
  if (text) await kv?.put(key, JSON.stringify({ text })).catch(() => {})
  return text
}

app.get('/v1/assets/:id', async c => {
  const a = await findAsset(c, c.req.param('id'))
  const m = a && (await marketsWithChange(c))[a.id]
  if (!a || !m) return c.json({ error: 'unknown asset' }, 404)
  // Underlying stock price comes from Jupiter's stockData (secondary source); CoinGecko stays the token price source.
  const info = (await jup(c))[a.mint]
  const stock = info?.stockPrice ?? null
  return c.json({ asset: { ...toAsset(a, m, info?.multiplier ?? 1), sparkline7d: m.sparkline,
    referencePriceUsd: stock, premiumPct: stock ? (m.priceUsd / stock - 1) * 100 : null, stockUpdatedAt: info?.stockUpdatedAt ?? null,
    marketOpen: usMarketOpen(new Date()),
    stats: { marketCapUsd: m.marketCapUsd, volume24hUsd: m.volume24hUsd, holders: await holders(c, a) },
    about: await aboutOf(c, a), explainer: ISSUERS[a.issuer].explainer(a) }, attribution: ATTRIBUTION })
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
// Onchain price per mint, cached per mint (not per request's id set) so CoinGecko calls stay bounded by the universe.
type Onchain = { at: string; price: number; reserve: number }
const PX_TTL = 10
async function onchainPrices(c: any, assets: Curated[]): Promise<Record<string, Onchain>> {
  const key = (mint: string) => new Request('https://cache.oto.local/px1/' + mint)
  const out: Record<string, Onchain> = {}
  const missing: Curated[] = []
  for (const a of assets) {
    const hit = await (caches as any).default.match(key(a.mint))
    if (hit) out[a.mint] = await hit.json()
    else missing.push(a)
  }
  if (!missing.length) return out
  try {
    const r = await cg(c.env, `/onchain/simple/networks/solana/token_price/${missing.map(a => a.mint).join(',')}`, { include_total_reserve_in_usd: 'true' })
    const attrs = r?.data?.attributes ?? {}
    const at = new Date().toISOString()
    for (const a of missing) {
      const v: Onchain = { at, price: Number(attrs.token_prices?.[a.mint]) || 0, reserve: Number(attrs.total_reserve_in_usd?.[a.mint]) || 0 }
      out[a.mint] = v
      c.executionCtx.waitUntil((caches as any).default.put(key(a.mint), new Response(JSON.stringify(v), { headers: { 'cache-control': `max-age=${PX_TTL}` } })))
    }
  } catch (e) { console.error('onchain prices:', (e as Error).message) }
  return out
}

app.get('/v1/prices', async c => {
  const picked = await pick(c, c.req.query('ids'))
  const assets = picked.length ? picked : CURATED
  const [snap, j, onchain] = await Promise.all([snapshot(c), jup(c), onchainPrices(c, assets)])
  const out: Record<string, { price: number; updatedAt: string; source: 'onchain' | 'coingecko' }> = {}
  for (const a of assets) {
    const agg = snap[a.id]
    const o = onchain[a.mint]
    const ui = o ? trustedOnchain(o.price, multiplierOf(j, a), o.reserve, agg?.usd) : null
    if (ui) out[a.id] = { price: ui, updatedAt: o.at, source: 'onchain' }
    else if (agg) out[a.id] = { price: agg.usd, updatedAt: agg.updatedAt, source: 'coingecko' }
  }
  return c.json({ prices: out, at: new Date().toISOString(), attribution: ATTRIBUTION })
})

// News is cached per asset and composed per request, so a new id set never costs more CoinGecko calls.
// The cron fetches news from CoinGecko every NEWS_EVERY_MIN minutes and stores it in KV (general + CURATED), so
// requests in any data center read the stored lists instead of calling CoinGecko. Other assets (a wallet's other
// stocks) and a store older than two rounds fall back to CoinGecko, cached per data center like before.
const NEWS_KEY = 'news:v1'
const NEWS_EVERY_MIN = 15
type NewsStore = { at: number; general: NewsItem[]; assets: Record<string, NewsItem[]> }
type Pictures = Map<string, string | null | undefined>
const fetchGeneral = async (c: any, known?: Pictures) =>
  withImages(relevantFirst(dedupeNews(parseNews(await cg(c.env, '/news', { per_page: 20, type: 'news' }), null))), 8, known)
const fetchAsset = async (c: any, a: Curated, known?: Pictures) =>
  withImages(parseNews(await cg(c.env, '/news', { coin_id: a.id, per_page: 5, type: 'news' }), a.id), 2, known)
async function storedNews(c: any): Promise<NewsStore | null> {
  const s: NewsStore | null = await c.env?.OTO_KV?.get(NEWS_KEY, 'json').catch(() => null)
  return s && Date.now() - s.at < 2 * NEWS_EVERY_MIN * 60_000 ? s : null
}
const generalNews = (c: any) => cached<NewsItem[]>(c, 'news2:*', 600, async () =>
  remember(c, (await storedNews(c))?.general ?? await fetchGeneral(c)))
const assetNews = (c: any, a: Curated) => cached<NewsItem[]>(c, 'news2:' + a.id, 600, async () =>
  remember(c, (await storedNews(c))?.assets[a.id] ?? await fetchAsset(c, a)))
// Pictures found last round are reused, so an article's page is fetched once, not every round.
async function storeNews(c: any) {
  const kv: Kv | undefined = c.env.OTO_KV
  if (!kv) return
  const prev: NewsStore | null = await kv.get(NEWS_KEY, 'json').catch(() => null)
  const known: Pictures = new Map([...(prev?.general ?? []), ...Object.values(prev?.assets ?? {}).flat()].map(n => [n.id, n.imageUrl]))
  const [general, ...lists] = await Promise.all([fetchGeneral(c, known), ...CURATED.map(a => fetchAsset(c, a, known))])
  await kv.put(NEWS_KEY, JSON.stringify({ at: Date.now(), general, assets: Object.fromEntries(CURATED.map((a, i) => [a.id, lists[i]])) }))
  console.log(`news stored: ${general.length} general, ${lists.flat().length} for ${CURATED.length} assets`)
}

// Headlines the server listed in the last day, by id, so a story on a phone's older list can still be voiced
// after it drops off the live one. ponytail: one blob per data center and last write wins on a race; a lost
// entry only means the phone reads that story itself. Two cache calls per refresh, whatever the list length.
const TOLD = () => new Request('https://cache.oto.local/told1')
const told = async (): Promise<Told> => (await (caches as any).default.match(TOLD()))?.json() ?? {}
function remember(c: any, items: NewsItem[]) {
  c.executionCtx.waitUntil((async () => {
    const next = mergeTold(await told().catch(() => ({})), items, Date.now())
    await (caches as any).default.put(TOLD(), new Response(JSON.stringify(next), { headers: { 'cache-control': 'max-age=86400' } }))
  })().catch(() => {}))
  return items
}
// Rows CoinGecko sends without an image borrow the article's og:image.
// ponytail: capped per list (8 general, 2 per asset) to stay under the Worker's subrequest limit; raise on a paid plan.
async function withImages(items: NewsItem[], max: number, known?: Pictures): Promise<NewsItem[]> {
  let left = max
  return Promise.all(items.map(async n => {
    if (!n.imageUrl && known?.get(n.id)) return { ...n, imageUrl: known.get(n.id) }
    if (n.imageUrl || logoOnly(n.source) || left-- <= 0) return n
    try {
      const r = await fetch(n.url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; OtoBot/1.0)' }, signal: AbortSignal.timeout(2500) })
      if (!r.ok || !r.headers.get('content-type')?.includes('html')) return n
      return { ...n, imageUrl: ogImage((await r.text()).slice(0, 300_000)) }
    } catch { return n }
  }))
}
async function news(c: any, assets: Curated[]): Promise<NewsItem[]> {
  if (!assets.length) return (await generalNews(c)).slice(0, 20)
  const per = await Promise.all(assets.map(a => assetNews(c, a)))
  const own = withinHours(per.flat(), new Date(), 14 * 24) // a year-old headline under a live price reads as today's news
  return (own.length ? dedupeNews(own) : await generalNews(c)).slice(0, 20) // no fresh coverage -> general news, assetId null
}
app.get('/v1/news', async c => c.json({ items: await news(c, await pick(c, c.req.query('ids'))), attribution: ATTRIBUTION }))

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

// One brief per id set per hour. Only the default brief goes to KV: it is the one the cron voices for every data center.
const hourSlot = () => Math.floor(Date.now() / 3600_000)
type Brief = { date: string; slot: number; segments: Segment[] }
const brief = (c: any, picked: Curated[], slot = hourSlot()) => {
  const key = briefKey(picked.map(a => a.id), slot)
  return cached<Brief>(c, key, 7200, async () => {
    const kv: Kv | undefined = picked.length ? undefined : c.env?.OTO_KV
    const shared = await kv?.get(key, 'json').catch(() => null)
    if (shared) return shared
    if (slot !== hourSlot()) throw new HTTPException(404, { res: Response.json({ error: 'brief_expired' }, { status: 404 }) })
    await aiLimit(c)
    const b = { ...(await buildBriefNow(c, picked)), slot }
    await kv?.put(key, JSON.stringify(b), { expirationTtl: 7200 }).catch(() => {})
    return b
  })
}
async function buildBriefNow(c: any, picked: Curated[]) {
  const assets = picked.length ? picked : CURATED.slice(0, 3)
  const all = await universe(c)
  const [m, n, w, d] = await Promise.all([markets(c), news(c, assets), weekend(c, assets), digest(c, picked)])
  const held = assets.filter(a => m[a.id]).map(a => ({ id: a.id, symbol: a.symbol, name: a.name, m: m[a.id] }))
  // breaking/headlines are exactly what /v1/digest returns for the same ids; breaking names must be speakable even if not held
  const extra = d.breaking.filter(b => !held.some(h => h.id === b.assetId)).flatMap(b => { const a = all.find(x => x.id === b.assetId); return a ? [{ id: a.id, symbol: a.symbol, name: a.name, m: m[a.id] }] : [] })
  return buildBrief(new Date(), held.concat(extra).filter((h, i, all) => all.findIndex(x => x.id === h.id) === i), n, w,
    { picks: !picked.length, breaking: d.breaking, bullets: d.bullets, news: n })
}
app.get('/v1/brief', async c => c.json({ ...(await brief(c, await pick(c, c.req.query('ids')))), attribution: ATTRIBUTION }))

// Cached MP3 per (voice, text). Synthesis (paid/neuron-metered) happens only on a miss, under the AI limit.
const inflight = new Map<string, Promise<ArrayBuffer | null>>()
const audioCache = (hash: string) => new Request('https://cache.oto.local/tts/' + hash)
const ttsHash = async (voiceId: string, text: string) => (await ttsCacheUrl(voiceId, text)).split('/').pop()!
/** Synthesizes once per text even if requests race; null when TTS fails. keep = also store it in KV (global), for audio the cron pre-voices. */
async function getAudio(c: any, v: NonNullable<ReturnType<typeof parseVoice>>, t: string, ttl: number, keep = false) {
  const hash = await ttsHash(v.id, t)
  const key = audioCache(hash)
  const kv: Kv | undefined = c.env?.OTO_KV
  const kvKey = 'tts:' + hash
  const hit = await (caches as any).default.match(key)
  const local: ArrayBuffer | null = hit ? await hit.arrayBuffer() : null
  if (local && !keep) return { audio: local, hit: true }
  const stored: ArrayBuffer | null = await kv?.get(kvKey, 'arrayBuffer').catch(() => null) ?? null
  if (local) { // another data center may not have it: make sure KV does
    if (!stored?.byteLength) await kv?.put(kvKey, local, { expirationTtl: ttl }).catch(() => {})
    return { audio: local, hit: true }
  }
  if (stored?.byteLength) {
    c.executionCtx.waitUntil((caches as any).default.put(key, new Response(stored, { headers: { 'content-type': 'audio/mpeg', 'cache-control': `max-age=${ttl}` } })))
    return { audio: stored, hit: true }
  }
  // waitUntil keeps synthesis running (and caching) if the app gives up waiting.
  let job = inflight.get(key.url)
  if (!job) {
    await aiLimit(c)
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

const mp3 = (audio: ArrayBuffer, hit: boolean) =>
  new Response(audio, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=3600', 'x-tts-cache': hit ? 'HIT' : 'MISS' } })
async function audioResponse(c: any, voiceId: string | undefined, text: string, ttl: number) {
  const v = parseVoice(voiceId)
  if (!v || v.provider === 'device' || !isAvailable(v, c.env)) return c.json({ error: 'voice_unavailable' }, 404)
  const r = await getAudio(c, v, text, ttl)
  if (!r) return c.json({ error: 'tts_failed' }, 503)
  console.log(`tts ${r.hit ? 'cache HIT' : 'synthesized'} voice=${v.id} chars=${text.length} bytes=${r.audio.byteLength}`)
  return mp3(r.audio, r.hit)
}
app.get('/v1/voices', c => c.json(listVoices(c.env)))
app.get('/v1/voices/:id/preview', c => audioResponse(c, c.req.param('id'), PREVIEW_TEXT, 30 * 86400))

// Radio: voices only lines the server wrote. Line i of the cached brief for these ids and hour (current or previous).
app.get('/v1/brief/line', async c => {
  const slot = Number(c.req.query('slot')), i = Number(c.req.query('i'))
  if (!liveSlot(slot, hourSlot())) return c.json({ error: 'brief_expired' }, 404)
  const b = await brief(c, await pick(c, c.req.query('ids')), slot)
  const line = lineAt(b.segments, i)
  if (!line) return c.json({ error: 'no_such_line' }, 404)
  return audioResponse(c, c.req.query('voice'), line, 86400)
})

// News: voices only a headline the server listed, found by its id (the article URL) in the news for these ids or the last day's.
app.get('/v1/news/line', async c => {
  const id = c.req.query('id')
  const item = id ? (await news(c, await pick(c, c.req.query('ids')))).find(n => n.id === id) ?? (await told())[id] : undefined
  if (!item) return c.json({ error: 'no_such_story' }, 404)
  return audioResponse(c, c.req.query('voice'), newsLine(item), 86400)
})

// A call reply's audio: replays a cached clip, or speaks a reply POST /v1/call just wrote (and only that), streaming
// the MP3 while it is made so Otto starts talking within a moment. The finished clip is cached for replays.
const pendingSay = (hash: string) => new Request('https://cache.oto.local/say/' + hash)
app.get('/v1/audio/:hash', async c => {
  const hash = c.req.param('hash')
  if (!/^[0-9a-f]{64}$/.test(hash)) return c.json({ error: 'not_found' }, 404)
  const hit = await (caches as any).default.match(audioCache(hash))
  if (hit) return mp3(await hit.arrayBuffer(), true)
  const stored: ArrayBuffer | null = await c.env.OTO_KV?.get('tts:' + hash, 'arrayBuffer').catch(() => null) ?? null
  if (stored?.byteLength) return mp3(stored, true)
  const said = await (caches as any).default.match(pendingSay(hash))
  const p: { voice: string; text: string } | null = said ? await said.json() : await c.env.OTO_KV?.get('say:' + hash, 'json').catch(() => null)
  const v = p && parseVoice(p.voice)
  if (!p || !v || v.provider === 'device' || !isAvailable(v, c.env)) return c.json({ error: 'not_found' }, 404)
  if (v.provider !== 'workers-ai') return audioResponse(c, v.id, p.text, 86400)
  await aiLimit(c)
  const t0 = Date.now()
  const out = await auraStream(c.env.AI!, v.speaker, p.text).catch((e: Error) => { console.error('say error:', e.message); return null })
  if (!out) return c.json({ error: 'tts_failed' }, 503)
  const keep = (a: ArrayBuffer) => (caches as any).default.put(audioCache(hash), new Response(a, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'max-age=86400' } }))
  if (out instanceof ArrayBuffer) { c.executionCtx.waitUntil(keep(out)); return mp3(out, false) }
  const [toApp, toCache] = out.tee()
  c.executionCtx.waitUntil(new Response(toCache).arrayBuffer().then(a => { console.log(`say streamed bytes=${a.byteLength} in ${Date.now() - t0}ms`); return keep(a) }))
  return new Response(toApp, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'x-tts-cache': 'STREAM' } })
})

/** Prices only, for a call turn that cannot wait for the brief: one line per picked asset. */
async function quickContext(c: any, picked: Curated[]): Promise<string> {
  const m = await marketsWithChange(c)
  return picked.filter(a => m[a.id]).map(a => `${a.name.replace(' xStock', '')} (${a.symbol}): $${m[a.id].priceUsd.toFixed(2)}, ${(m[a.id].change24hPct ?? 0).toFixed(1)}% in 24h`).join('\n')
    || 'No news is loaded yet.'
}

// Call mode: multipart { audio (m4a) | text, history (JSON Turn[]) } + ?ids=&voice= -> { transcript, reply, audioUrl }.
// Whisper (Workers AI) for speech-to-text, then the same LLM chain as the digest, grounded in today's brief.
app.post('/v1/call', async c => {
  const t0 = Date.now(), ms: Record<string, number> = {}
  const mark = (k: string) => { ms[k] = Date.now() - t0 }
  await aiLimit(c)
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
    mark('stt')
    if (!transcript) return c.json({ transcript: '', reply: "Sorry, I couldn't hear that. Could you say it again?" })
  }
  const picked = await pick(c, c.req.query('ids'))
  // Today's brief and news, if ready within 2.5 s (they are cached, and the app warms them when the call opens).
  // Otherwise answer from prices now and let the build finish for the next turn.
  const full = Promise.all([brief(c, picked), digest(c, picked)])
    .then(([b, d]) => [briefText(b.segments), ...d.bullets.map(x => '- ' + x.text)].join('\n'))
  c.executionCtx.waitUntil(full.catch(() => ''))
  const context = ((await Promise.race([full.catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 2500))]))
    ?? await quickContext(c, picked)).slice(0, 6000)
  mark('context')
  // CALL_MODEL: optional faster model just for Call ("workers-ai" = Cloudflare's Llama 4 Scout); default = same as the digest.
  const base = pickProvider(c.env as any)
  const callProvider = c.env.CALL_MODEL === 'workers-ai' ? null : base && c.env.CALL_MODEL ? { ...base, chatModel: c.env.CALL_MODEL } : base
  const reply = await callReply(callMessages(context, history, transcript), callProvider, c.env.AI)
  mark('llm')
  const said = reply ?? "I'm having trouble thinking right now. Try again in a moment."
  // Spoken in the caller's Radio voice by GET audioUrl, which streams it: answering now saves the whole synthesis.
  // The reply is parked for 10 minutes so that route speaks only what Otto said here.
  const v = parseVoice(c.req.query('voice'))
  let audioUrl: string | null = null
  if (v && v.provider !== 'device' && isAvailable(v, c.env)) {
    const hash = await ttsHash(v.id, said)
    const parked = JSON.stringify({ voice: v.id, text: said })
    await (caches as any).default.put(pendingSay(hash), new Response(parked, { headers: { 'cache-control': 'max-age=600' } }))
    c.executionCtx.waitUntil(c.env.OTO_KV?.put('say:' + hash, parked, { expirationTtl: 600 }).catch(() => {}) ?? Promise.resolve())
    audioUrl = '/v1/audio/' + hash
  }
  mark('park')
  console.log(`call turn chars=${transcript.length} reply=${reply ? reply.length : 'none'} audio=${!!audioUrl} ms=${JSON.stringify(ms)}`)
  c.header('server-timing', Object.entries(ms).map(([k, v]) => `${k};dur=${v}`).join(', '))
  return c.json({ transcript, reply: said, audioUrl })
})

async function digest(c: any, assets: Curated[]) {
  const now = new Date()
  const m = await markets(c)
  const scope = assets.length ? assets : CURATED // none -> general market news, breaking over the featured assets
  // bullets: cached 30 min per ids set; breaking is recomputed (cheap, 60s-cached inputs)
  const d = await cached<{ generatedAt: string; source: string; bullets: Bullet[] }>(c, 'digest2:' + assets.map(a => a.id).join(','), 1800, async () => {
    let items = withinHours(await news(c, assets), now)
    if (!items.length && assets.length) items = withinHours(await news(c, []), now) // nothing fresh for these assets -> general news
    const ctx = assets.filter(a => m[a.id]).map(a => { const p = m[a.id].change24hPct
      return `${a.symbol}: $${m[a.id].priceUsd.toFixed(2)}${p == null ? '' : `, ${p.toFixed(1)}% in 24h`}` })
    items = rankRelevant(items).slice(0, 15) // relevance first; only top up with generic news if <3 relevant
    const p = pickProvider(c.env) // router > DeepInfra > OpenAI > Workers AI (free tier) > rules
    if (items.length && (p || c.env.AI)) await aiLimit(c)
    const llm = !items.length ? null : p ? await llmDigest(items, ctx, p) : c.env.AI ? await aiDigest(items, ctx, c.env.AI) : null
    return { generatedAt: now.toISOString(), source: llm ? 'llm' : 'rules', bullets: withSources(llm ?? rulesDigest(items), items) }
  })
  const rows = await Promise.all(scope.filter(a => m[a.id]).map(async a => ({ assetId: a.id, symbol: a.symbol, change24hPct: m[a.id].change24hPct, day: await chartPoints(c, a, '1D') })))
  const breaking = breakingMoves(rows)
  const bnews = breaking.length ? withinHours(await news(c, scope.filter(a => breaking.some(b => b.assetId === a.id))), now) : []
  for (const b of breaking) b.headline = newestFor(bnews, b.assetId)
  return { ...d, windowHours: 24, breaking }
}
app.get('/v1/digest', async c => c.json({ ...(await digest(c, await pick(c, c.req.query('ids')))), attribution: ATTRIBUTION }))

// Wallet holdings, read server-side so the phone makes no RPC calls. One batched JSON-RPC request to the configured
// RPC (Helius): token accounts for both token programs + SOL balance. Fallback: Jupiter Ultra holdings. 15s cache per
// wallet; ?fresh=1 (right after a buy) reads at most every 5s per wallet. Values use the same 20s price snapshot as the lists.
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
/** The wallet's token balances (UI amounts) and SOL: the RPC, else Jupiter; cached 15 s (5 s when fresh). */
async function balancesOf(c: any, wallet: string, fresh = false): Promise<Balances> {
  const load = async () => {
    try { return await rpcBalances(c.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com', wallet) }
    catch (e) { console.error('portfolio rpc:', (e as Error).message); return jupBalances(c.env.JUPITER_API_KEY, wallet) }
  }
  return fresh ? cached<Balances>(c, 'balf:' + wallet, 5, load) : cached<Balances>(c, 'bal:' + wallet, 15, load)
}

app.get('/v1/portfolio/:wallet', async c => {
  const wallet = c.req.param('wallet')
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet)) return c.json({ error: 'invalid wallet address' }, 400)
  const b = await balancesOf(c, wallet, c.req.query('fresh') === '1')
  const [snap, m] = await Promise.all([snapshot(c).catch(() => ({} as Snap)), markets(c)])
  const price = (id: string) => snap[id]?.usd ?? m[id]?.priceUsd ?? 0
  const holdings = (await universe(c)).filter(a => b.tokens[a.mint] > 0 && price(a.id) > 0)
    .map(a => ({ assetId: a.id, amount: b.tokens[a.mint], valueUsd: b.tokens[a.mint] * price(a.id) }))
  return c.json({ totalUsd: holdings.reduce((s, h) => s + h.valueUsd, 0), holdings, usdc: b.tokens[USDC] ?? 0, sol: b.sol, slot: b.slot,
    skr: { amount: b.tokens[SKR] ?? 0, priceUsd: snap[SKR_ID]?.usd ?? null }, attribution: ATTRIBUTION })
})

// Cron (every minute): refresh the shared datasets. KV (global, 1,000 writes/day on the free plan) gets a last-known-good
// copy only every LKG_EVERY_MIN minutes; the Cache API is per data center, so the cron can't warm it for users elsewhere.
const LKG_EVERY_MIN = 15
async function scheduled(event: { scheduledTime: number }, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
  const minute = new Date(event.scheduledTime).getUTCMinutes()
  const lkgWrite = minute % LKG_EVERY_MIN === 0
  const c = { env, executionCtx: ctx, cron: true, lkgWrite }
  // News on its own minute, away from the LKG writes, to keep each run's subrequests low.
  const newsRound = minute % NEWS_EVERY_MIN === 7
  await Promise.allSettled([markets(c), snapshot(c), jup(c), voiceBrief(c), ...(newsRound ? [storeNews(c).catch(e => console.error('news store:', (e as Error).message))] : [])])
}

// Voice the default (no wallet) brief once an hour so Morning Radio starts on a cache hit, not a cold synthesis.
async function voiceBrief(c: any) {
  const kv: Kv | undefined = c.env.OTO_KV
  const v = parseVoice(undefined)
  if (!kv || !v || !isAvailable(v, c.env)) return
  const mark = 'voiced:' + hourSlot()
  if (await kv.get(mark, 'json').catch(() => null)) return
  await kv.put(mark, '1', { expirationTtl: 7200 }) // claim the slot first so the next minute's run doesn't redo it
  try {
    const b = await brief(c, [])
    for (const line of b.segments.flatMap(s => s.lines)) await getAudio(c, v, line, 86400, true)
  } catch (e) {
    console.error('voice brief:', (e as Error).message)
    await kv.delete(mark).catch(() => {}) // let the next minute retry this hour
  }
}

// Trade history lives in D1 (migrations/0001_trades.sql). syncTrades reads the wallet's last 30 transactions from the
// chain (at most every 30 s per wallet and data center) and stores the buys and sales it recognises; reads come from D1,
// so history survives a reinstall and covers trades made outside Oto.
async function chainTrades(c: any, wallet: string): Promise<Trade[]> {
  return cached<Trade[]>(c, 'activity2:' + wallet, 30, async () => {
    const rpc = c.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'
    const call = async (body: unknown) => (await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json() as Promise<any>
    const sigs: any[] = (await call({ jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [wallet, { limit: 30 }] }))?.result ?? []
    const ok = sigs.filter(s => !s.err)
    if (!ok.length) return []
    const txs: any[] = await call(ok.map((s, id) => ({ jsonrpc: '2.0', id, method: 'getTransaction', params: [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }] })))
    const byMint = new Map((await universe(c)).map(a => [a.mint, { id: a.id, symbol: a.symbol, name: a.name }]))
    const found = (Array.isArray(txs) ? txs : []).flatMap(r => { const t = parseTrade(r?.result, wallet, byMint); return t ? [t] : [] })
    const db: D1Database | undefined = c.env.DB
    if (db && found.length)
      await db.batch(found.map(t => db.prepare('INSERT OR IGNORE INTO trades (signature, wallet, type, asset_id, symbol, name, amount, usd, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(t.signature, wallet, t.type, t.assetId, t.symbol, t.name, t.amount, t.usd, t.at))).catch(e => console.error('trades store:', (e as Error).message))
    return found
  })
}

/** The wallet's trades since `since` (ms), newest first: from D1 after a chain sync, or straight from the chain without D1. */
async function tradesOf(c: any, wallet: string, since = 0): Promise<Trade[]> {
  const fromChain = await chainTrades(c, wallet)
  const db: D1Database | undefined = c.env.DB
  if (!db) return fromChain.filter(t => t.at >= since).sort((a, b) => b.at - a.at)
  const { results } = await db.prepare('SELECT signature, type, asset_id AS assetId, symbol, name, amount, usd, at FROM trades WHERE wallet = ? AND at >= ? ORDER BY at DESC LIMIT 200')
    .bind(wallet, since).all<Trade>()
  return results
}

app.get('/v1/activity/:wallet', async c => {
  const wallet = c.req.param('wallet')
  if (!isAddress(wallet)) return c.json({ error: 'invalid wallet address' }, 400)
  return c.json({ items: await tradesOf(c, wallet) })
})

// The wallet's own balance over the past week, hour by hour (balanceWeek in src/lib.ts): today's holdings and USDC,
// with every trade since each hour undone, at that hour's prices. Drives the line on Home's balance card.
app.get('/v1/portfolio/:wallet/week', async c => {
  const wallet = c.req.param('wallet')
  if (!isAddress(wallet)) return c.json({ error: 'invalid wallet address' }, 400)
  const now = Date.now()
  const [b, m, u, trades] = await Promise.all([balancesOf(c, wallet), markets(c), universe(c), tradesOf(c, wallet, now - 8 * 86_400_000)])
  const holdings = Object.fromEntries(u.filter(a => b.tokens[a.mint] > 0).map(a => [a.id, b.tokens[a.mint]]))
  const prices = Object.fromEntries(Object.entries(m).map(([id, v]) => [id, v.sparkline]))
  return c.json({ ...balanceWeek(now, { usdc: b.tokens[USDC] ?? 0, holdings }, trades, prices), stepMs: 3_600_000 })
})

// Live prices over a WebSocket (src/stream.ts): /v1/stream?ids=a,b upgrades to a socket that receives
// { id, price, at, source } whenever CoinGecko pushes a trusted onchain price for one of those assets.
app.get('/v1/stream', async c => {
  if (c.req.header('upgrade')?.toLowerCase() !== 'websocket') return c.json({ error: 'websocket_required' }, 426)
  if (!c.env.PRICES) return c.json({ error: 'stream_unavailable' }, 503)
  const picked = await pick(c, c.req.query('ids'))
  if (!picked.length) return c.json({ error: 'ids_required' }, 400)
  const [snap, j] = await Promise.all([snapshot(c), jup(c)])
  const assets = picked.map(a => ({ id: a.id, mint: a.mint, mult: multiplierOf(j, a), agg: snap[a.id]?.usd }))
  const stub = c.env.PRICES.get(c.env.PRICES.idFromName('prices'))
  return stub.fetch('https://stream.oto/connect', { headers: { Upgrade: 'websocket', 'x-assets': JSON.stringify(assets) } })
})

// Gasless buys: Oto's fee payer (FEE_PAYER_SECRET) pays the SOL fees and rent, so USDC alone buys from $1.
// The server orders from Jupiter Swap V2 with itself as payer and keeps the message; the payer signs only that exact
// message once the user's wallet has signed it. Daily caps keep the payer's SOL from being drained.
// Jupiter builds no order with a taker under about $2 ("Failed to get quotes"); smaller buys pay their own SOL fee.
const BUY_MIN_USD = 2
const BUY_MAX_USD = 250
const SPONSORED_PER_WALLET_DAY = 10
const SPONSORED_PER_DAY = 200
const JUP_V2 = 'https://api.jup.ag/swap/v2'
const jupHeaders = (env: Env): Record<string, string> => (env.JUPITER_API_KEY ? { 'x-api-key': env.JUPITER_API_KEY } : {})
const orderCache = (id: string) => new Request('https://cache.oto.local/buy/' + encodeURIComponent(id))
const utcDay = () => new Date().toISOString().slice(0, 10)
const isAddress = (a: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && base58Decode(a).length === 32

async function sponsoredToday(c: any, taker: string) {
  const kv: Kv | undefined = c.env.OTO_KV, d = utcDay()
  const [mine, all] = await Promise.all([kv?.get(`sp:${d}:${taker}`, 'json').catch(() => 0), kv?.get(`sp:${d}`, 'json').catch(() => 0)])
  return { mine: Number(mine ?? 0), all: Number(all ?? 0) }
}
async function sponsorLimit(c: any, taker: string) {
  const used = await sponsoredToday(c, taker)
  if (used.mine >= SPONSORED_PER_WALLET_DAY || used.all >= SPONSORED_PER_DAY)
    throw new HTTPException(429, { res: Response.json({ error: 'sponsor_limit', message: 'Free buys are used up for today. You can still buy with a little SOL for the fee.' }, { status: 429 }) })
}
async function countSponsored(c: any, taker: string) {
  const kv: Kv | undefined = c.env.OTO_KV, d = utcDay(), used = await sponsoredToday(c, taker)
  await Promise.all([
    kv?.put(`sp:${d}:${taker}`, String(used.mine + 1), { expirationTtl: 2 * 86400 }),
    kv?.put(`sp:${d}`, String(used.all + 1), { expirationTtl: 2 * 86400 }),
  ]).catch(() => {})
}

app.get('/v1/buy/sponsor', async c => {
  if (!c.env.FEE_PAYER_SECRET) return c.json({ available: false })
  const payer = await feePayer(c.env.FEE_PAYER_SECRET)
  return c.json({ available: true, payer: payer.address, minUsd: BUY_MIN_USD, maxUsd: BUY_MAX_USD })
})

// { taker, assetId, usd } -> a Jupiter order paying usd USDC for the asset, with Oto as fee payer.
// One Jupiter order with Oto as fee payer, presigned by the payer and kept for /v1/buy/execute. Buy and sell share it.
// With `fallback`, a pair no sponsored route quotes (setting a payer rules out OKX and Dflow) gets an ordinary order
// instead, whose fee the wallet pays: the payer never signs it and it does not count toward the daily free ones.
async function sponsoredOrder(c: any, taker: string, inputMint: string, outputMint: string, amount: string, fallback = false) {
  await sponsorLimit(c, taker)
  const payer = await feePayer(c.env.FEE_PAYER_SECRET)
  const ask = (withPayer: boolean) =>
    fetch(`${JUP_V2}/order?${new URLSearchParams({ inputMint, outputMint, amount, taker, slippageBps: '100', ...(withPayer ? { payer: payer.address } : {}) })}`, { headers: jupHeaders(c.env) })
  let sponsored = true
  let r = await ask(true)
  let o: any = await r.json().catch(() => null)
  // JupiterZ quotes come from market makers, who now and then have none; one more ask usually finds one.
  if (!r.ok || !o?.transaction) {
    await new Promise(done => setTimeout(done, 400))
    r = await ask(true)
    o = await r.json().catch(() => null)
  }
  if (fallback && (!r.ok || !o?.transaction)) {
    sponsored = false
    r = await ask(false)
    o = await r.json().catch(() => null)
  }
  if (!r.ok || !o?.transaction || !o?.requestId) {
    console.error('order:', r.status, o?.router, o?.errorCode, o?.errorMessage ?? o?.error)
    return c.json({ error: 'no_order', code: o?.errorCode ?? null, message: o?.errorMessage ?? o?.error ?? null }, 502)
  }
  const { message, signers } = parseTx(fromB64(o.transaction))
  if (!signers.includes(taker) || (sponsored && !signers.includes(payer.address))) return c.json({ error: 'not_sponsored' }, 502)
  await (caches as any).default.put(orderCache(o.requestId), new Response(JSON.stringify({ message: toB64(message), taker, sponsored }), { headers: { 'cache-control': 'max-age=180' } }))
  if (!sponsored) return c.json({ requestId: o.requestId, transaction: o.transaction, inAmount: o.inAmount, outAmount: o.outAmount, priceImpact: o.priceImpact ?? null, router: o.router ?? null, sponsored })
  // The payer signs before the wallet does. A wallet will not rewrite a transaction that already carries another
  // signature (Phantom otherwise adds its own guard instructions, which changes the message and breaks the order).
  // The signature covers only this exact message, which Jupiter built and the server keeps.
  const presigned = toB64(await cosign(fromB64(o.transaction), payer))
  return c.json({ requestId: o.requestId, transaction: presigned, inAmount: o.inAmount, outAmount: o.outAmount, priceImpact: o.priceImpact ?? null, router: o.router ?? null, sponsored })
}

// { taker, assetId, usd } -> a Jupiter order paying usd USDC for the asset, with Oto as fee payer.
app.post('/v1/buy/order', async c => {
  if (!c.env.FEE_PAYER_SECRET) return c.json({ error: 'sponsor_unavailable' }, 503)
  const body = (await c.req.json().catch(() => null)) as { taker?: unknown; assetId?: unknown; usd?: unknown } | null
  const taker = String(body?.taker ?? ''), usd = Number(body?.usd)
  if (!isAddress(taker)) return c.json({ error: 'invalid_taker' }, 400)
  if (!(usd >= BUY_MIN_USD && usd <= BUY_MAX_USD)) return c.json({ error: 'invalid_amount' }, 400)
  const asset = (await universe(c)).find(a => a.id === body?.assetId)
  if (!asset) return c.json({ error: 'unknown_asset' }, 404)
  return sponsoredOrder(c, taker, USDC, asset.mint, String(Math.round(usd * 1e6)))
})

// { taker, assetId, fraction } -> a Jupiter order selling that share (0..1] of the wallet's onchain balance of the
// asset for USDC, with Oto as fee payer. The amount comes from the chain, never from the app, so it cannot exceed
// what the wallet holds.
app.post('/v1/sell/order', async c => {
  if (!c.env.FEE_PAYER_SECRET) return c.json({ error: 'sponsor_unavailable' }, 503)
  const body = (await c.req.json().catch(() => null)) as { taker?: unknown; assetId?: unknown; fraction?: unknown } | null
  const taker = String(body?.taker ?? ''), fraction = Number(body?.fraction)
  if (!isAddress(taker)) return c.json({ error: 'invalid_taker' }, 400)
  if (!(fraction > 0 && fraction <= 1)) return c.json({ error: 'invalid_amount' }, 400)
  const asset = (await universe(c)).find(a => a.id === body?.assetId)
  if (!asset) return c.json({ error: 'unknown_asset' }, 404)
  const raw = await rawBalance(c.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com', taker, asset.mint)
  // Basis points keep the arithmetic in integers; a full sale takes every last unit.
  const amount = fraction === 1 ? raw : (raw * BigInt(Math.round(fraction * 10_000))) / 10_000n
  if (amount <= 0n) return c.json({ error: 'nothing_to_sell' }, 400)
  return sponsoredOrder(c, taker, asset.mint, USDC, amount.toString(), true)
})

/** The wallet's balance of one mint in base units, summed over its token accounts (classic and Token-2022). */
async function rawBalance(rpc: string, owner: string, mint: string): Promise<bigint> {
  const r = await fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }] }),
  })
  const j: any = await r.json()
  return (j?.result?.value ?? []).reduce((sum: bigint, a: any) => sum + BigInt(a?.account?.data?.parsed?.info?.tokenAmount?.amount ?? '0'), 0n)
}

// { requestId, signedTransaction } -> the payer co-signs the order it built (byte for byte) and Jupiter sends it.
app.post('/v1/buy/execute', async c => {
  if (!c.env.FEE_PAYER_SECRET) return c.json({ error: 'sponsor_unavailable' }, 503)
  const body = (await c.req.json().catch(() => null)) as { requestId?: unknown; signedTransaction?: unknown } | null
  const requestId = String(body?.requestId ?? '')
  const hit = requestId ? await (caches as any).default.match(orderCache(requestId)) : undefined
  if (!hit) {
    console.warn('buy execute rejected: order_expired', requestId.slice(0, 8))
    return c.json({ error: 'order_expired' }, 404)
  }
  const order = (await hit.json()) as { message: string; taker: string; sponsored?: boolean }
  let parsed: ReturnType<typeof parseTx>, tx: Uint8Array
  try {
    tx = fromB64(String(body?.signedTransaction ?? ''))
    parsed = parseTx(tx)
  } catch {
    console.warn('buy execute rejected: invalid_transaction', requestId.slice(0, 8))
    return c.json({ error: 'invalid_transaction' }, 400)
  }
  if (!sameBytes(parsed.message, fromB64(order.message))) {
    // The wallet changed what it signed (added instructions, a new blockhash...): the payer must not sign that.
    console.warn('buy execute rejected: transaction_changed', requestId.slice(0, 8), `sent ${parsed.message.length} bytes, ordered ${fromB64(order.message).length}`)
    return c.json({ error: 'transaction_changed' }, 400)
  }
  const takerSlot = parsed.signers.indexOf(order.taker)
  if (takerSlot < 0 || parsed.signature(takerSlot).every(b => b === 0)) {
    console.warn('buy execute rejected: not_signed', requestId.slice(0, 8))
    return c.json({ error: 'not_signed' }, 400)
  }
  if (order.sponsored !== false) await sponsorLimit(c, order.taker)
  // An unsponsored order (a sale with no gasless route) goes out as the wallet signed it; the payer is not in it.
  const signed = order.sponsored === false ? tx : await cosign(tx, await feePayer(c.env.FEE_PAYER_SECRET))
  await (caches as any).default.delete(orderCache(requestId))
  const r = await fetch(`${JUP_V2}/execute`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...jupHeaders(c.env) },
    body: JSON.stringify({ signedTransaction: toB64(signed), requestId }),
  })
  const out: any = await r.json().catch(() => null)
  console.log('buy execute:', out?.status, out?.code ?? '', out?.signature?.slice(0, 12) ?? '')
  if (out?.status === 'Success' && order.sponsored !== false) await countSponsored(c, order.taker)
  else console.error('buy execute:', r.status, out?.code, out?.error)
  return c.json({ status: out?.status ?? 'Failed', signature: out?.signature ?? null, code: out?.code ?? null, error: out?.error ?? null }, r.ok ? 200 : 502)
})

export default { fetch: app.fetch, scheduled }
