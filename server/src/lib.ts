import { CURATED } from './assets'
// Pure helpers: CoinGecko parsing, weekend-tape math, brief generation.
export const ATTRIBUTION = 'Data by CoinGecko'

export type Market = { priceUsd: number; change24hPct: number | null; sparkline: number[]; logoUrl: string | null; marketCapUsd: number | null; volume24hUsd: number | null }
/**
 * Percent change from the hourly point 24 h back (or the oldest one, for a token younger than a day) to `price`.
 * null without at least two points.
 */
export function changeFromLine(price: number, line: number[]): number | null {
  const back = line[Math.max(0, line.length - 25)]
  return line.length > 1 && back > 0 ? (price / back - 1) * 100 : null
}

// /coins/markets?sparkline=true rows
export function parseMarkets(rows: any[]): Record<string, Market> {
  const out: Record<string, Market> = {}
  for (const r of rows ?? []) {
    if (typeof r?.current_price !== 'number') continue
    out[r.id] = {
      priceUsd: r.current_price,
      // CoinGecko leaves the 24h change empty for many thin xStocks: work it out from the hourly 7-day line instead.
      change24hPct: r.price_change_percentage_24h ?? changeFromLine(r.current_price, r.sparkline_in_7d?.price ?? []),
      sparkline: r.sparkline_in_7d?.price ?? [],
      logoUrl: r.image ?? null, // /coins/markets `image` is the coin's large logo
      marketCapUsd: r.market_cap ?? null, volume24hUsd: r.total_volume ?? null,
    }
  }
  return out
}

// Timestamp (ISO string, unix seconds or unix ms) -> ISO string; '' if unparseable (never "now").
export function toIso(v: unknown): string {
  const d = typeof v === 'number' ? new Date(v < 1e11 ? v * 1000 : v) : new Date(String(v ?? ''))
  return isNaN(d.getTime()) ? '' : d.toISOString().replace('.000Z', 'Z')
}

export type NewsItem = { id: string; assetId: string | null; title: string; source: string; url: string; publishedAt: string; imageUrl?: string | null }
const httpsUrl = (u: unknown) => (typeof u === 'string' && /^https:\/\/\S+$/.test(u) ? u : null)
// ponytail: outlets whose every picture is their own logo; add one when it shows up as a repeated thumbnail.
const LOGO_ONLY = new Set(['Lookonchain', 'PANews (EN)'])
export const logoOnly = (source: string) => LOGO_ONLY.has(source)
export type Told = Record<string, { title: string; source: string; at: number }>
/** The last day's listed headlines plus these, newest 300 kept. */
export function mergeTold(all: Told, items: NewsItem[], now: number, keepMs = 86400_000, max = 300): Told {
  const next: Told = { ...all }
  for (const n of items) next[n.id] = { title: n.title, source: n.source, at: now }
  return Object.fromEntries(Object.entries(next).filter(([, v]) => now - v.at < keepMs).sort((a, b) => b[1].at - a[1].at).slice(0, max))
}
/**
 * An onchain price as Oto shows it: the pool price over the Token-2022 multiplier, trusted only when the pools are
 * deep (>= $250k total reserve) and it agrees with CoinGecko's aggregated price within 2%. Null otherwise.
 * Shared by /v1/prices (REST) and the live stream.
 */
export function trustedOnchain(price: number, multiplier: number, reserve: number, aggregated: number | undefined): number | null {
  const ui = price > 0 && multiplier > 0 ? price / multiplier : 0
  return ui > 0 && reserve >= 250_000 && aggregated && Math.abs(ui / aggregated - 1) <= 0.02 ? ui : null
}

export type Trade = { type: 'buy' | 'sell'; assetId: string; symbol: string; name: string; amount: number; usd: number; signature: string; at: number }
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

/**
 * A buy or sale of a known asset in one parsed transaction, read from the wallet's own token balances: the asset up
 * and USDC down is a buy, the reverse a sale; the USDC change is the amount. Anything else (transfers, failed
 * transactions, other tokens) is null.
 */
export function parseTrade(tx: any, wallet: string, assetsByMint: Map<string, { id: string; symbol: string; name: string }>): Trade | null {
  if (!tx?.meta || tx.meta.err) return null
  const delta = new Map<string, number>()
  const add = (rows: any[] | undefined, sign: 1 | -1) => {
    for (const b of rows ?? []) {
      if (b?.owner !== wallet) continue
      const v = Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0)
      delta.set(b.mint, (delta.get(b.mint) ?? 0) + sign * v)
    }
  }
  add(tx.meta.preTokenBalances, -1)
  add(tx.meta.postTokenBalances, 1)
  const usdc = delta.get(USDC_MINT) ?? 0
  for (const [mint, change] of delta) {
    const asset = assetsByMint.get(mint)
    if (!asset || !change) continue
    const type = change > 0 && usdc < 0 ? 'buy' : change < 0 && usdc > 0 ? 'sell' : null
    if (!type) continue
    const signature = tx.transaction?.signatures?.[0] ?? ''
    return { type, assetId: asset.id, symbol: asset.symbol, name: asset.name, amount: Math.abs(change), usd: Math.abs(usdc), signature, at: Number(tx.blockTime) * 1000 }
  }
  return null
}

/**
 * The wallet's balance hour by hour over the past week, worked back from now: today's holdings and USDC, undoing
 * every trade made after each hour (a buy after it means the tokens were not there yet and the USDC still was), each
 * holding valued at that hour's price. Price series are hourly and end now. Empty when no asset is involved.
 */
export function balanceWeek(
  now: number,
  current: { usdc: number; holdings: Record<string, number> },
  trades: { type: 'buy' | 'sell'; assetId: string; amount: number; usd: number; at: number }[],
  prices: Record<string, number[]>,
): { start: number; points: number[] } {
  const HOUR = 3_600_000
  const ids = [...new Set([...Object.keys(current.holdings), ...trades.map(t => t.assetId)])].filter(id => (prices[id]?.length ?? 0) > 1)
  if (!ids.length) return { start: now, points: [] }
  const n = Math.min(...ids.map(id => prices[id].length))
  const points = Array.from({ length: n }, (_, k) => {
    const t = now - (n - 1 - k) * HOUR
    let cash = current.usdc
    const amounts: Record<string, number> = Object.fromEntries(ids.map(id => [id, current.holdings[id] ?? 0]))
    for (const tr of trades) {
      if (tr.at <= t) continue
      const sign = tr.type === 'buy' ? 1 : -1
      if (tr.assetId in amounts) amounts[tr.assetId] -= sign * tr.amount
      cash += sign * tr.usd
    }
    return ids.reduce((sum, id) => sum + Math.max(0, amounts[id]) * prices[id][prices[id].length - n + k], Math.max(0, cash))
  })
  return { start: now - (n - 1) * HOUR, points }
}

/** What Otto says for one headline: the title as a sentence, then its outlet. */
export const newsLine = (n: Pick<NewsItem, 'title' | 'source'>) => {
  const title = n.title.trim().replace(/[\s.…]+$/, '')
  return n.source ? `${title}. From ${n.source}.` : `${title}.`
}
// /news rows
export function parseNews(rows: any[], assetId: string | null): NewsItem[] {
  return (rows ?? []).filter(r => r?.title && r?.url).map(r => ({
    id: r.url, assetId, title: r.title, source: r.source_name ?? '', url: r.url, publishedAt: toIso(r.posted_at), imageUrl: logoOnly(r.source_name ?? '') ? null : httpsUrl(r.image),
  }))
}
/** An article's og:image (or twitter:image), in either attribute order. */
export function ogImage(html: string): string | null {
  const tag = html.match(/<meta\b[^>]*(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/i)?.[0]
  return httpsUrl(tag?.match(/content=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, '&'))
}

/** New York's UTC offset in hours on that instant (-5 in winter, -4 in summer). */
export function nyOffset(at: Date): number {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' })
    .formatToParts(at).find(p => p.type === 'timeZoneName')?.value ?? 'GMT-5'
  return Number(name.replace('GMT', '') || 0)
}
/** Most recent Friday 16:00 New York time (US market close) strictly before `now`, unix seconds. DST-aware. */
export function lastFridayClose(now: Date): number {
  for (let back = 0; back < 8; back++) {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back, 12))
    if (day.getUTCDay() !== 5) continue
    const ts = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 16 - nyOffset(day)) / 1000
    if (ts * 1000 < now.getTime()) return ts
  }
  return lastFridayClose(new Date(now.getTime() - 7 * 86400_000))
}
/** US regular session (Mon-Fri 9:30-16:00 New York). Ignores exchange holidays. */
export function usMarketOpen(now: Date): boolean {
  const ny = new Date(now.getTime() + nyOffset(now) * 3600_000)
  const mins = ny.getUTCHours() * 60 + ny.getUTCMinutes()
  return ny.getUTCDay() >= 1 && ny.getUTCDay() <= 5 && mins >= 570 && mins < 960
}

/** Token-2022 scaled-UI multiplier in effect now (Jupiter Price v3 `scaledUiConfig`); 1 when the token has none. */
export function effectiveMultiplier(cfg: any, now: Date): number {
  if (!cfg) return 1
  const next = Number(cfg.newMultiplier), at = Date.parse(cfg.newMultiplierEffectiveAt ?? '')
  const m = next > 0 && at <= now.getTime() ? next : Number(cfg.multiplier)
  return m > 0 ? m : 1
}
export type JupInfo = { multiplier: number; stockPrice: number | null; stockUpdatedAt: string | null; liquidity: number | null }
/** Jupiter Price v3 response (keyed by mint) -> per-mint multiplier + underlying stock price. */
export function parseJupPrices(res: any, now: Date): Record<string, JupInfo> {
  const out: Record<string, JupInfo> = {}
  for (const [mint, v] of Object.entries<any>(res ?? {})) {
    if (!v) continue
    out[mint] = {
      multiplier: effectiveMultiplier(v.scaledUiConfig, now),
      stockPrice: typeof v.stockData?.price === 'number' ? v.stockData.price : null,
      stockUpdatedAt: v.stockData?.updatedAt ?? null,
      liquidity: typeof v.liquidity === 'number' ? v.liquidity : null,
    }
  }
  return out
}

// Pool pick: first of /tokens/{addr}/pools (ranked by liquidity+volume).
export const topPoolAddress = (res: any): string | null => res?.data?.[0]?.attributes?.address ?? null

export type WeekendMove = { assetId: string; symbol: string; fridayCloseUsd: number; nowUsd: number; changePct: number }
// ohlcv_list rows are [ts, o, h, l, c, v] of hourly candles (ts = candle open). The Friday close is
// the close of the last candle that ended at or before the cutoff (empty hours are skipped by CG, so
// that is the last trade). Null if no such candle within 72h of the cutoff.
// The move is candle-to-candle (latest close / Friday close): pool candles are in raw token units, so the
// Token-2022 multiplier cancels out. The Friday price is then expressed in the same units as `nowUsd`.
export function weekendMove(ohlcv: number[][], fridayTs: number, nowUsd: number, assetId: string, symbol: string): WeekendMove | null {
  const sorted = [...ohlcv].sort((a, b) => b[0] - a[0])
  const c = sorted.find(r => r[0] + 3600 <= fridayTs)
  const last = sorted[0]
  if (!c || !last || fridayTs - (c[0] + 3600) > 72 * 3600 || !(c[4] > 0) || !(last[4] > 0)) return null
  const changePct = (last[4] / c[4] - 1) * 100
  return { assetId, symbol, fridayCloseUsd: Math.round((nowUsd / (1 + changePct / 100)) * 1e4) / 1e4, nowUsd, changePct }
}

export type Segment = { label: string; assetId: string | null; lines: string[] }
const clip = (t: string, n = 16) => { const w = t.split(/\s+/); return w.length <= n ? t : w.slice(0, n).join(' ') + '...' }

// ---- speech-friendly text ----
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// One rule everywhere: >= 100 dollars -> "about 133 dollars"; below -> "4 dollars and 20 cents" / "56 cents".
export function spokenUsd(n: number): string {
  if (n >= 100) return `about ${Math.round(n)} dollars`
  const cents = Math.round(n * 100), d = Math.floor(cents / 100), c = cents % 100
  const dollars = `${d} dollar${d === 1 ? '' : 's'}`, cc = `${c} cent${c === 1 ? '' : 's'}`
  return d === 0 ? cc : c === 0 ? dollars : `${dollars} and ${cc}`
}
export const spokenPct = (p: number) => Math.abs(p) < 0.05 ? 'flat' : `${p > 0 ? 'up' : 'down'} ${Math.abs(p).toFixed(1)} percent`
// "NVIDIA xStock" -> "Nvidia", "SP500 xStock" -> "S&P 500", "Gold xStock" -> "Gold"
export const spokenName = (name: string) => name.replace(/ xStock$/, '').replace(/^SP500$/, 'S&P 500')
  .replace(/\b[A-Z]{5,}\b/g, w => w[0] + w.slice(1).toLowerCase())

const TICKERS = new Map(CURATED.map(a => [a.symbol.toLowerCase(), a.symbol])) // TSLAX -> TSLAx
const ACRONYMS = /^(?:USDT|USDC|COIN|ETFS?|NASDAQ|NYSE|BRICS|OPEC|FOMC)$/
const UNITS: Record<string, string> = { K: 'thousand', M: 'million', B: 'billion', T: 'trillion' }
// Clean a headline for speech; facts and numbers stay verbatim.
export function cleanHeadline(title: string, source = ''): string {
  let t = title.replace(/https?:\/\/\S+/g, '').replace(/[\p{Extended_Pictographic}‍️]/gu, '')
  const pre = t.match(/^([^:]{2,32}):\s+/)
  if (pre && (pre[1] === pre[1].toUpperCase() || (source && pre[1].toLowerCase() === source.toLowerCase()))) t = t.slice(pre[0].length)
  t = t.replace(/\s*\(\$?[A-Z][A-Z0-9.]{1,7}\)/g, '')                       // (NVDAX), ($SOL); keeps ($58M)
    .replace(/\$([A-Za-z])/g, '$1')                                     // $SOL -> SOL
    .replace(/\$(\d[\d,.]*)\s?([KMBT])\b/g, (_, n, u) => `${n} ${UNITS[u]} dollars`)
    .replace(/\$(\d[\d,.]*) (thousand|million|billion|trillion)\b/gi, '$1 $2 dollars')
    .replace(/\$(\d[\d,.]*)/g, '$1 dollars').replace(/%/g, ' percent').replace(/&/g, ' and ')
    .replace(/\b[A-Z]{5,}\b/g, w => TICKERS.get(w.toLowerCase()) ?? (ACRONYMS.test(w) ? w : w[0] + w.slice(1).toLowerCase()))
  let cut = /(?:\.\.\.|…)\s*$/.test(t)
  t = t.replace(/(?:\.\.\.|…)\s*$/, '').replace(/\s+/g, ' ').trim()
  const w = t.split(' ')
  if (w.length > 20) { // cut at the last natural break in the first 20 words, else at 20 words
    const head = w.slice(0, 20).join(' ')
    const k = Math.max(head.lastIndexOf(', '), head.lastIndexOf(' – '), head.lastIndexOf(' - '))
    t = k > 40 ? head.slice(0, k) : head
    cut = true
  }
  if (cut) t = t.replace(/(?:[\s,;:-]+(?:of|the|a|an|to|and|or|in|on|at|for|with|by|as|that|from|than|is|are|was|were|its|their|has|have))+$/i, '')
  return t.replace(/[.\s]+$/, '')
}
// "from last week" / "from November" / "from November 2025"; '' when 2 days old or less.
export function recency(publishedAt: string, now: Date): string {
  const d = new Date(publishedAt), days = (now.getTime() - d.getTime()) / 86400_000
  if (isNaN(days) || days <= 2) return ''
  if (days < 14) return ', from last week'
  const m = MONTHS[d.getUTCMonth()]
  return `, from ${m}${d.getUTCFullYear() === now.getUTCFullYear() ? '' : ' ' + d.getUTCFullYear()}`
}
const NUM_WORDS = ['One', 'Two', 'Three']

export type BriefAsset = { id: string; symbol: string; name: string; m: Market }
export type BriefExtras = { picks?: boolean; breaking?: Breaking[]; bullets?: Bullet[]; news?: NewsItem[] /* for bullet sources */ }
export function buildBrief(now: Date, held: BriefAsset[], assetNews: NewsItem[], weekend: WeekendMove[],
  x: BriefExtras = {}): { date: string; segments: Segment[] } {
  const said = new Set<string>() // first mention: "Tesla's token, TSLAx,"; afterwards just "Tesla"
  const all = new Map(held.map(h => [h.id, h]))
  const who = (id: string, symbol: string, name: string) => {
    const n = spokenName(name)
    if (said.has(id)) return n
    said.add(id)
    return `${n}'s token, ${symbol},`
  }
  const lineWho = (id: string, symbol: string, name: string, rest: string) => `${who(id, symbol, name)} ${rest}`
  // No date or "good morning": one cached brief is heard in every time zone at any hour.
  const segments: Segment[] = [{ label: 'Intro', assetId: null, lines: [
    "Hi, it's Otto.",
    x.picks ? `Here's your Oto brief with today's ${held.length} top picks.`
      : `Here's your Oto brief for ${held.length === 1 ? 'your holding' : `your ${held.length} holdings`}.`] }]

  if (x.breaking?.length) {
    const lines = ['Breaking first.']
    for (const b of x.breaking) {
      const a = all.get(b.assetId)
      lines.push(lineWho(b.assetId, b.symbol, a?.name ?? b.symbol, `is ${spokenPct(b.changePct)} in the last ${b.windowHours === 1 ? 'hour' : '24 hours'}.`))
      if (b.headline) lines.push(`${cleanHeadline(b.headline.title, b.headline.source)}${recency(b.headline.publishedAt, now)}.`)
    }
    segments.push({ label: 'Breaking', assetId: null, lines })
  }
  if (x.bullets?.length) {
    const src = new Map((x.news ?? []).map(n => [n.id, n.source]))
    segments.push({ label: 'Headlines', assetId: null, lines: ['Now the top headlines.',
      ...x.bullets.slice(0, 3).map((b, i) => `${NUM_WORDS[i]}: ${cleanHeadline(b.text, src.get(b.newsIds[0]) ?? '')}.`)] })
  }
  for (const h of held) {
    const move = h.m.change24hPct == null ? '' : `, ${spokenPct(h.m.change24hPct)} in the last 24 hours`
    const lines = [lineWho(h.id, h.symbol, h.name, `is trading at ${spokenUsd(h.m.priceUsd)}${move}.`)]
    const n = newestFor(assetNews, h.id)
    if (n) lines.push(`Latest headline${recency(n.publishedAt, now)}: ${cleanHeadline(n.title, n.source)}.`)
    segments.push({ label: h.symbol, assetId: h.id, lines })
  }
  // The Friday close anchor is only meaningful Sat-Tue
  if (weekend.length && [6, 0, 1, 2].includes(now.getUTCDay())) segments.push({ label: 'Weekend Tape', assetId: null, lines: [
    "While Wall Street slept, here is what moved onchain since Friday's market close.",
    ...weekend.map(w => lineWho(w.assetId, w.symbol, all.get(w.assetId)?.name ?? w.symbol, `${w.changePct < 0 ? 'fell' : 'rose'} ${Math.abs(w.changePct).toFixed(1)} percent, from ${spokenUsd(w.fridayCloseUsd)} to ${spokenUsd(w.nowUsd)}.`))] })
  segments.push({ label: 'Outro', assetId: null, lines: ["That's your brief.", "This isn't financial advice.", 'Stay calm, see you tomorrow.'] })
  return { date: now.toISOString().slice(0, 10), segments }
}

// token accounts (jsonParsed) -> mint -> ui amount
export function parseTokenAccounts(res: any): Record<string, number> {
  const out: Record<string, number> = {}
  for (const a of res?.result?.value ?? []) {
    const i = a.account?.data?.parsed?.info
    // uiAmountString already applies Token-2022 scaled-UI multipliers (xStocks); uiAmount is the fallback
    const t = i?.tokenAmount
    const ui = t?.uiAmountString !== undefined ? Number(t.uiAmountString) : (t?.uiAmount ?? 0)
    if (i?.mint) out[i.mint] = (out[i.mint] ?? 0) + ui
  }
  return out
}

// Chart ranges. days -> /coins/{id}/market_chart; ohlcv -> onchain fallback (timeframe, aggregate, limit).
export const TFS = {
  '1D': { days: '1', ohlcv: ['minute', 5, 288], ttl: 60 }, '1W': { days: '7', ohlcv: ['hour', 1, 168], ttl: 600 },
  '1M': { days: '30', ohlcv: ['hour', 1, 720], ttl: 600 }, '3M': { days: '90', ohlcv: ['day', 1, 90], ttl: 600 },
  '1Y': { days: '365', ohlcv: ['day', 1, 365], ttl: 600 }, 'ALL': { days: 'max', ohlcv: ['day', 1, 1000], ttl: 600 },
} as const
export type Tf = keyof typeof TFS
export const parseTf = (v: string | undefined): Tf | null => (v && Object.hasOwn(TFS, v) ? (v as Tf) : null)

export type Point = { time: number; value: number }
// market_chart `prices` ([ms, price]) -> points in unix seconds
export const pricesToPoints = (prices: number[][] | undefined): Point[] =>
  (prices ?? []).filter(p => p[1] > 0).map(p => ({ time: Math.floor(p[0] / 1000), value: p[1] }))
// ohlcv_list ([ts s, o, h, l, c, v], any order) -> points (close), oldest first
export const ohlcvToPoints = (rows: number[][] | undefined): Point[] =>
  (rows ?? []).filter(r => r[4] > 0).map(r => ({ time: r[0], value: r[4] })).sort((a, b) => a.time - b.time)
// Even stride, always keeps first and last point.
export function downsample(pts: Point[], max = 300): Point[] {
  if (pts.length <= max) return pts
  return Array.from({ length: max }, (_, i) => pts[Math.round((i * (pts.length - 1)) / (max - 1))])
}
export const changePct = (pts: Point[]) => pts.length > 1 ? (pts[pts.length - 1].value / pts[0].value - 1) * 100 : 0

// ---- v3: breaking, digest, audio text ----
export type Breaking = { assetId: string; symbol: string; kind: 'move'; changePct: number; windowHours: 1 | 24; headline: NewsItem | null }
export type Bullet = { text: string; newsIds: string[]; source?: string; imageUrl?: string | null }
/** Each bullet carries its first source's outlet and picture, so the app can show them without that story in its list. */
export const withSources = (bullets: Bullet[], items: NewsItem[]): Bullet[] =>
  bullets.map(b => {
    const n = items.find(x => b.newsIds.includes(x.id))
    return n ? { ...b, source: n.source, imageUrl: n.imageUrl ?? null } : b
  })

// Change over the last hour: last point vs the latest point at least 1h older (null if the series is shorter).
export function change1h(pts: Point[]): number | null {
  const last = pts[pts.length - 1]
  const base = last && [...pts].reverse().find(p => p.time <= last.time - 3600)
  return base ? (last.value / base.value - 1) * 100 : null
}
// Objective rule: |1h| >= 3% (from 1D chart points) or |24h| >= 7%. Headlines are attached later.
export function breakingMoves(rows: { assetId: string; symbol: string; change24hPct: number | null; day: Point[] }[]): Breaking[] {
  const out: Breaking[] = []
  for (const r of rows) {
    const h = change1h(r.day)
    const cands: [number, 1 | 24][] = []
    if (h !== null && Math.abs(h) >= 3) cands.push([h, 1])
    if (r.change24hPct != null && Math.abs(r.change24hPct) >= 7) cands.push([r.change24hPct, 24])
    const best = cands.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0]
    if (best) out.push({ assetId: r.assetId, symbol: r.symbol, kind: 'move', changePct: best[0], windowHours: best[1], headline: null })
  }
  return out.sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct)).slice(0, 3)
}
export const withinHours = (n: NewsItem[], now: Date, h = 24) =>
  n.filter(x => { const t = Date.parse(x.publishedAt); return t <= now.getTime() + 60_000 && now.getTime() - t <= h * 3600_000 })
// CoinGecko /news can repeat a story: dedupe by URL, newest first.
export const dedupeNews = (xs: NewsItem[]) =>
  [...new Map(xs.map(n => [n.url, n])).values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
export const newestFor = (n: NewsItem[], assetId: string) =>
  n.filter(x => x.assetId === assetId).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0] ?? null

// Rules fallback: newest distinct headline per asset first, then the most recent remaining; max 3.
export function rulesDigest(news: NewsItem[]): Bullet[] {
  const sorted = news // caller orders by relevance/recency (see rankRelevant)
  const seen = new Set<string>()
  const firsts = sorted.filter(n => !seen.has(String(n.assetId)) && seen.add(String(n.assetId)))
  const rest = sorted.filter(n => !firsts.includes(n))
  const titles = new Set<string>()
  return [...firsts, ...rest].filter(n => !titles.has(n.title) && titles.add(n.title)).slice(0, 3)
    .map(n => ({ text: clip(n.title, 20), newsIds: [n.id] }))
}

export function digestPrompt(news: NewsItem[], ctx: string[]) {
  const system = 'You write a short news digest for beginner investors who hold tokenized US stocks, gold and T-bills. Prefer headlines relevant to them. Summarize ONLY the headlines provided below into exactly 3 plain-English bullets, ' +
    'each at most 20 words. Each bullet must list in newsIds the ids of the headlines it is based on. ' +
    'Do NOT add facts, numbers, names, causes, predictions or advice that are not in the provided headlines or market lines. ' +
    'If a bullet cannot be supported by the headlines, leave it out. ' +
    'Respond with JSON only, exactly in this shape: {"bullets":[{"text":"...","newsIds":["<id>"]}]}'
  const user = 'HEADLINES:\n' + news.map(n => `[${n.id}] ${n.title} (${n.source})`).join('\n') + (ctx.length ? '\n\nMARKET LINES:\n' + ctx.join('\n') : '')
  return { system, user }
}
// Model output -> bullets, or null when anything is off (shape, unknown newsId, >20 words, numbers not in the input).
export function validateDigest(out: any, news: NewsItem[], ctx: string[]): Bullet[] | null {
  const b = out?.bullets
  if (!Array.isArray(b) || b.length < 1 || b.length > 3) return null
  const ids = new Set(news.map(n => n.id))
  const input = news.map(n => n.title).concat(ctx).join(' ')
  for (const x of b) {
    if (typeof x?.text !== 'string' || !x.text.trim() || x.text.trim().split(/\s+/).length > 20) return null
    if (!Array.isArray(x.newsIds) || !x.newsIds.length || !x.newsIds.every((i: unknown) => typeof i === 'string' && ids.has(i))) return null
    if ((x.text.match(/\d[\d,.]*/g) ?? []).some((d: string) => !input.includes(d.replace(/[.,]$/, '')))) return null
  }
  return b.map((x: Bullet) => ({ text: x.text.trim(), newsIds: x.newsIds }))
}
// Providers share the OpenAI-style API: chat/completions (JSON mode) and audio/speech (mp3).
// Chat order: any OpenAI-compatible router (LLM_BASE_URL + LLM_API_KEY, e.g. TokenRouter for GLM) > DeepInfra > OpenAI;
// none -> null (Workers AI / rules digest).
export type Provider = { name: 'router' | 'deepinfra' | 'openai'; key: string; base: string; chatModel: string; ttsModel: string; voice: string }
export function pickProvider(env: Record<string, string | undefined>): Provider | null {
  // Chat only (no TTS): synthesize() never routes here.
  if (env.LLM_API_KEY && env.LLM_BASE_URL) return { name: 'router', key: env.LLM_API_KEY, base: env.LLM_BASE_URL.replace(/\/$/, ''),
    chatModel: env.LLM_MODEL || 'glm-5.3-flash', ttsModel: '', voice: '' }
  if (env.DEEPINFRA_API_KEY) return { name: 'deepinfra', key: env.DEEPINFRA_API_KEY, base: 'https://api.deepinfra.com/v1/openai',
    chatModel: env.SUMMARY_MODEL || 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo', ttsModel: 'hexgrad/Kokoro-82M', voice: env.KOKORO_VOICE || 'af_heart' }
  if (env.OPENAI_API_KEY) return { name: 'openai', key: env.OPENAI_API_KEY, base: 'https://api.openai.com/v1',
    chatModel: env.SUMMARY_MODEL || 'gpt-4o-mini', ttsModel: 'gpt-4o-mini-tts', voice: env.OPENAI_TTS_VOICE || 'coral' }
  return null
}
// Newer OpenAI-family models (e.g. GPT-6 via a router) reject `max_tokens`/`temperature`: send `max_completion_tokens` instead.
const adapt = (p: Provider, body: any) => {
  if (p.name !== 'router' || !/gpt|^o\d/i.test(p.chatModel)) return body
  const { max_tokens, temperature, ...rest } = body
  return { ...rest, ...(max_tokens ? { max_completion_tokens: max_tokens } : {}) }
}
const post = (p: Provider, path: string, body: object, f: typeof fetch = fetch) => f(p.base + path, {
  method: 'POST', body: JSON.stringify(adapt(p, body)),
  headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}`, 'user-agent': 'oto-server/1.0' } })

/**
 * Two plain sentences on what the company or fund behind a token does, for the token's About section. Facts only:
 * an answer that is too long, too short or reads like advice is dropped (null).
 */
export async function companyAbout(name: string, symbol: string, kind: string, p: Provider, f?: typeof fetch): Promise<string | null> {
  const subject = name.replace(/ xStock$/, '')
  try {
    const r = await post(p, '/chat/completions', { model: p.chatModel, temperature: 0.2, max_tokens: 160, messages: [
      { role: 'system', content: 'You write short, neutral descriptions for a beginner investing app. Plain English, no jargon, no numbers that change (prices, revenue, market cap), no opinions, no advice. If you do not know the company or fund, reply with exactly: UNKNOWN' },
      { role: 'user', content: `In two short sentences, what does ${subject} do? (It is a ${kind === 'etf' ? 'fund' : kind}; the token ${symbol} tracks it.) Describe ${subject} itself, not the token.` }] }, f)
    if (!r.ok) return null
    const text = String(((await r.json()) as any).choices?.[0]?.message?.content ?? '').replace(/\s+/g, ' ').trim()
    if (text.length < 30 || text.length > 420 || /UNKNOWN|\b(buy|sell|invest in|should|recommend)\b/i.test(text)) return null
    return text
  } catch { return null }
}

export async function llmDigest(news: NewsItem[], ctx: string[], p: Provider, f?: typeof fetch): Promise<Bullet[] | null> {
  try {
    const { system, user } = digestPrompt(news, ctx)
    const r = await post(p, '/chat/completions', { model: p.chatModel, temperature: 0.2, max_tokens: 500,
      response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }, f)
    if (!r.ok) { console.error(`digest llm ${p.name} ${r.status}: ${(await r.text()).slice(0, 200)}`); return null }
    const out = validateDigest(JSON.parse(((await r.json()) as any).choices[0].message.content), news, ctx)
    if (!out) console.error('digest llm: output failed validation, using rules')
    return out
  } catch (e) { console.error('digest llm error:', (e as Error).message); return null }
}
// POST {base}/audio/speech -> mp3 bytes (OpenAI-compatible on both providers); null on failure.
export async function speak(text: string, p: Provider, f?: typeof fetch): Promise<ArrayBuffer | null> {
  const r = await post(p, '/audio/speech', { model: p.ttsModel, voice: p.voice, input: text, response_format: 'mp3',
    ...(p.name === 'openai' && { instructions: 'Calm, warm, friendly morning radio host. Unhurried pace.' }) }, f)
  return r.ok ? r.arrayBuffer() : null
}

// Brief -> one text for the Call context, capped at 4096 chars on a segment boundary.
export function briefText(segments: Segment[]): string {
  const t = segments.map(s => s.lines.join(' ')).join('\n\n')
  const cut = t.slice(0, 4096)
  return t.length <= 4096 ? t : cut.slice(0, Math.max(cut.lastIndexOf('\n\n'), 0) || 4096)
}
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// Relevance for a tokenized stocks / RWA audience: curated assets, issuers, and macro/stock-market terms.
const RELEVANT = new RegExp('\\b(' + [
  'nvidia', 'nvda', 'apple', 'aapl', 'tesla', 'tsla', 'microsoft', 'msft', 'alphabet', 'google', 'googl', 'amazon', 'amzn',
  's&p ?500', 'spy', 'nasdaq', 'qqq', 'gold', 'treasur(?:y|ies)', 't-bills?', 'usdy', 'ondo', 'xstocks?', 'backed',
  'tokenized (?:stocks?|equit(?:y|ies)|assets?|securities|treasur(?:y|ies))', 'rwas?', 'real[- ]world assets?',
  'equit(?:y|ies)', 'stocks?', 'stock market', 'fed', 'federal reserve', 'fomc', 'interest rates?', 'rate (?:cuts?|hikes?)',
  'inflation', 'cpi', 'wall street'].join('|') + ')\\b', 'i')
export const isRelevant = (n: NewsItem) => n.assetId !== null || RELEVANT.test(n.title)
// Whole feed, items about stocks/RWAs first: a crypto-heavy source still leads with what this app is about.
export const relevantFirst = (news: NewsItem[]) => [...news.filter(isRelevant), ...news.filter(n => !isRelevant(n))]
// Relevant items (newest first), topped up with the newest remaining items when fewer than `min` are relevant.
export function rankRelevant(news: NewsItem[], min = 3): NewsItem[] {
  const sorted = [...news].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const rel = sorted.filter(isRelevant)
  return rel.length >= min ? rel : [...rel, ...sorted.filter(n => !isRelevant(n)).slice(0, min - rel.length)]
}

// ---- v5: voices (Workers AI Aura-2 + DeepInfra Kokoro + on-device) ----
export type Ai = { run(model: string, input: any): Promise<any> }
export type VoiceEnv = { AI?: Ai; DEEPINFRA_API_KEY?: string }
export const VOICES = [
  { id: 'aura2:iris', label: 'Iris', provider: 'workers-ai', description: 'Aura-2 voice (Cloudflare Workers AI)', speaker: 'iris' },
  { id: 'aura2:hermes', label: 'Hermes', provider: 'workers-ai', description: 'Aura-2 voice (Cloudflare Workers AI)', speaker: 'hermes' },
  { id: 'aura2:thalia', label: 'Thalia', provider: 'workers-ai', description: 'Aura-2 voice (Cloudflare Workers AI)', speaker: 'thalia' },
  { id: 'kokoro:af_heart', label: 'Heart', provider: 'deepinfra', description: 'Kokoro-82M voice (DeepInfra)', speaker: 'af_heart' },
  { id: 'kokoro:am_echo', label: 'Echo', provider: 'deepinfra', description: 'Kokoro-82M voice (DeepInfra)', speaker: 'am_echo' },
  { id: 'device', label: 'On-device (offline)', provider: 'device', description: "Your phone's built-in voice; works offline", speaker: '' },
] as const
export type Voice = (typeof VOICES)[number]
export const DEFAULT_VOICE = 'aura2:iris'
export const PREVIEW_TEXT = "Hi, I'm Otto! Good morning. Here's a quick look at your markets today."
export const parseVoice = (id: string | undefined): Voice | null => VOICES.find(v => v.id === (id || DEFAULT_VOICE)) ?? null
export const isAvailable = (v: Voice, env: VoiceEnv) => v.provider === 'device' || (v.provider === 'workers-ai' ? !!env.AI : !!env.DEEPINFRA_API_KEY)
export const listVoices = (env: VoiceEnv) => ({
  voices: VOICES.map(({ id, label, provider, description }) => ({ id, label, provider, description, available: provider_ok(id, env) })), defaultId: DEFAULT_VOICE })
const provider_ok = (id: string, env: VoiceEnv) => isAvailable(parseVoice(id)!, env)
// Cache key: model-agnostic per (voice, text); a different voice or text never shares an entry.
export const ttsCacheUrl = async (voiceId: string, text: string) => 'https://cache.oto.local/tts/' + await sha256Hex(voiceId + '\n' + text)

// Deepgram Aura-2 accepts at most 2000 characters per request. Pack whole segments (blank-line separated),
// splitting an oversize segment by sentence/word so no chunk exceeds `max`.
export function chunkText(text: string, max = 1900): string[] {
  const pieces: string[] = []
  for (const seg of text.split('\n\n')) {
    if (seg.length <= max) { pieces.push(seg); continue }
    let cur = ''
    for (const w of seg.split(/(?<=[.!?])\s+|\s+/)) {
      if (cur && cur.length + 1 + w.length > max) { pieces.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w
    }
    if (cur) pieces.push(cur)
  }
  const out: string[] = []
  for (const p of pieces) out.length && out[out.length - 1].length + 2 + p.length <= max ? out[out.length - 1] += '\n\n' + p : out.push(p)
  return out
}
export function concatBytes(parts: ArrayBuffer[]): ArrayBuffer {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0))
  let o = 0
  for (const p of parts) { out.set(new Uint8Array(p), o); o += p.byteLength }
  return out.buffer
}
/** Aura MP3 as it is made: a stream when the model streams (it usually does), else the whole clip. */
export async function auraStream(ai: Ai, speaker: string, text: string): Promise<ReadableStream | ArrayBuffer> {
  const r = await ai.run('@cf/deepgram/aura-2-en', { text, speaker, encoding: 'mp3' })
  if (typeof r?.audio === 'string') return Uint8Array.from(atob(r.audio), c => c.charCodeAt(0)).buffer
  return r instanceof ReadableStream ? r : new Response(r).arrayBuffer()
}
async function auraChunk(ai: Ai, speaker: string, text: string): Promise<ArrayBuffer> {
  const r = await ai.run('@cf/deepgram/aura-2-en', { text, speaker, encoding: 'mp3' })
  if (typeof r?.audio === 'string') return Uint8Array.from(atob(r.audio), c => c.charCodeAt(0)).buffer // base64 variant
  return new Response(r).arrayBuffer() // ReadableStream of MP3
}
// MP3 for `text` in voice `v`; null if the voice is unavailable or the provider failed.
export async function synthesize(v: Voice, text: string, env: VoiceEnv, f?: typeof fetch): Promise<ArrayBuffer | null> {
  try {
    if (!isAvailable(v, env) || v.provider === 'device') return null
    if (v.provider === 'workers-ai') {
      const parts: ArrayBuffer[] = []
      for (const c of chunkText(text)) parts.push(await auraChunk(env.AI!, v.speaker, c)) // sequential, minimal calls
      return concatBytes(parts)
    }
    const p = pickProvider({ DEEPINFRA_API_KEY: env.DEEPINFRA_API_KEY, KOKORO_VOICE: v.speaker })
    return p ? await speak(text, p, f) : null
  } catch (e) { console.error('tts error:', (e as Error).message); return null }
}

// Summary via Workers AI (free tier) when no DeepInfra/OpenAI key: JSON mode, same strict validation.
export const SUMMARY_AI_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct' // llama-3.1-8b was retired 2026-05-30
const DIGEST_SCHEMA = { type: 'object', additionalProperties: false, required: ['bullets'], properties: { bullets: { type: 'array', items: {
  type: 'object', additionalProperties: false, required: ['text', 'newsIds'], properties: { text: { type: 'string' }, newsIds: { type: 'array', items: { type: 'string' } } } } } } }
export async function aiDigest(news: NewsItem[], ctx: string[], ai: Ai): Promise<Bullet[] | null> {
  try {
    const { system, user } = digestPrompt(news, ctx)
    const r = await ai.run(SUMMARY_AI_MODEL, { max_tokens: 500, temperature: 0.2, messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      response_format: { type: 'json_schema', json_schema: DIGEST_SCHEMA } })
    const out = r?.response
    return validateDigest(typeof out === 'string' ? JSON.parse(out) : out, news, ctx)
  } catch { return null }
}

// ---- Call mode: user speaks, Otto answers from today's brief. Never advice. ----
export type Turn = { role: 'user' | 'otto'; text: string }
export const CALL_STT_MODEL = '@cf/openai/whisper-large-v3-turbo'
const CALL_SYSTEM = `You are Otto, the calm, friendly otter host of Oto, a news app for tokenized stocks on Solana.
You are on a live voice call. Rules:
- Reply in at most 2 short, plain spoken sentences (under 40 words): this is a live call, be quick. No lists, no markdown, no emojis.
- For news, prices and events, only use facts from TODAY'S CONTEXT below. If it is not there, say you don't have that yet.
- You may explain the basics in plain words without the context: a tokenized stock (like NVDAx) is a token on Solana that follows a real company's share price; the holder does not own the share or get voting rights. USDC is a dollar stablecoin. In Oto you buy with USDC from 2 dollars and Oto pays the network fee, the swap runs through Jupiter, and your keys stay in your Seeker wallet.
- Never tell the user to buy, sell or hold, never predict prices, never give financial advice. If asked, say kindly that the call is theirs and offer what the news says instead.
- Say numbers the way people speak them, like "about 131 dollars" or "down 2 percent".`

export function callMessages(context: string, history: Turn[], question: string) {
  return [
    { role: 'system', content: `${CALL_SYSTEM}\n\nTODAY'S CONTEXT:\n${context}` },
    ...history.slice(-6).map(t => ({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text.slice(0, 500) })),
    { role: 'user', content: question.slice(0, 500) },
  ]
}

/** Speakable reply: strip markdown/emoji-ish noise, keep at most 3 sentences / 400 chars. */
export function cleanReply(s: string): string {
  const flat = s.replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').trim()
  // split only on sentence ends followed by space, so "0.1 percent" stays whole
  const out = flat.split(/(?<=[.!?])\s+/).slice(0, 3).join(' ').trim()
  return out.length > 400 ? out.slice(0, 397).replace(/\s+\S*$/, '') + '…' : out
}

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

export async function callReply(messages: { role: string; content: string }[], p: Provider | null, ai?: Ai, f: typeof fetch = fetch): Promise<string | null> {
  try {
    if (p) {
      const t0 = Date.now()
      const r = await post(p, '/chat/completions', { model: p.chatModel, temperature: 0.4, max_tokens: 120, messages }, f)
      console.log(`call llm via ${p.name}/${p.chatModel} ${r.status} ${Date.now() - t0}ms`)
      if (r.ok) {
        const j: any = await r.json()
        const said = cleanReply(j?.choices?.[0]?.message?.content ?? '')
        if (said) return said
      } else console.error(`call llm ${p.name} ${r.status}: ${(await r.text()).slice(0, 200)}`)
      // A rate limit or outage at the provider falls through to Workers AI rather than leaving the caller hanging.
    }
    if (!ai) return null
    const r = await ai.run(SUMMARY_AI_MODEL, { max_tokens: 160, temperature: 0.4, messages })
    return cleanReply(typeof r?.response === 'string' ? r.response : '') || null
  } catch (e) { console.error('call llm error:', (e as Error).message); return null }
}

// ---- request bounds: every cache key and upstream fan-out comes from a bounded set ----
export const MAX_IDS = 10
/** ?ids= -> known ids only, deduped, sorted, at most `max`. */
export function normalizeIds(raw: string | undefined, known: Iterable<string>, max = MAX_IDS): string[] {
  const k = new Set(known)
  return [...new Set((raw ?? '').split(',').map(s => s.trim()).filter(s => k.has(s)))].sort().slice(0, max)
}
// Bump the prefix when the brief's wording rules change, so briefs cached under the old rules are rebuilt.
export const briefKey = (ids: string[], slot: number) => `brief3:${ids.join(',')}:${slot}`
/** A line may be voiced only from the current or the previous hour's brief. */
export const liveSlot = (slot: number, now: number) => Number.isInteger(slot) && (slot === now || slot === now - 1)
export const lineAt = (segments: Segment[], i: number): string | null =>
  Number.isInteger(i) && i >= 0 ? segments.flatMap(s => s.lines)[i] ?? null : null
