import { keepPreviousData, type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { SAMPLE_ASSETS, sampleChart, sampleDigest, SAMPLE_NEWS, sampleBrief, sampleDetail } from './fixtures'

export type AssetKind = 'stock' | 'etf' | 'gold' | 'bond'
export interface Asset {
  id: string
  symbol: string
  name: string
  kind: AssetKind
  blurb: string
  mint: string
  decimals: number
  issuer: string
  logoUrl: string | null
  tradingHours: '24/7' | '24/5'
  priceUsd: number
  /** Null when CoinGecko has no 24h change for it. */
  change24hPct: number | null
  /** Token-2022 scaled-UI multiplier (1 if none). Optional: fixtures omit it. */
  multiplier?: number
  /** Last 24 hourly prices, list endpoint only. */
  spark24h?: number[]
}
export interface AssetDetail extends Asset {
  sparkline7d: number[]
  referencePriceUsd: number | null
  premiumPct: number | null
  marketOpen?: boolean
  stockUpdatedAt?: string | null
  /** What the company or fund does (server-written once per token); null until written. */
  about?: string | null
  explainer: string[]
  stats?: { marketCapUsd: number | null; volume24hUsd: number | null; holders: number | null }
}
export type Timeframe = '1D' | '1W' | '1M' | '3M' | '1Y' | 'ALL'
export interface ChartResponse {
  tf: Timeframe
  points: { time: number; value: number }[]
  changePct: number
}
export interface NewsItem {
  id: string
  assetId: string | null
  title: string
  source: string
  url: string
  publishedAt: string
  imageUrl?: string | null
}
export interface Holding {
  assetId: string
  amount: number
  valueUsd: number
}
export interface PortfolioResponse {
  totalUsd: number
  holdings: Holding[]
  usdc: number
  sol: number
  slot: number | null
  /** Seeker's own token; not counted in totalUsd. */
  skr?: { amount: number; priceUsd: number | null }
}
export interface PriceTick {
  price: number
  updatedAt: string
  source: 'onchain' | 'coingecko'
}
export interface Breaking {
  assetId: string
  symbol: string
  kind: 'move'
  changePct: number
  windowHours: 1 | 24
  headline: NewsItem | null
}
export interface DigestResponse {
  generatedAt: string
  windowHours: number
  source: 'llm' | 'rules'
  bullets: { text: string; newsIds: string[]; source?: string; imageUrl?: string | null }[]
  breaking: Breaking[]
}
export interface BriefResponse {
  date: string
  /** UTC hour the brief was written for; needed to voice its lines. Absent in samples. */
  slot?: number
  segments: { label: string; assetId: string | null; lines: string[] }[]
  attribution?: string
}

/** True when no backend is configured and the bundled sample data is served instead. */
export const usingSamples = () => !process.env.EXPO_PUBLIC_API_URL

function fixtureFor(path: string): unknown {
  const [route, query = ''] = path.split('?')
  const ids = (new URLSearchParams(query).get('ids') ?? '').split(',').filter(Boolean)
  const attribution = 'Data by CoinGecko'
  if (route === '/v1/assets') return { assets: SAMPLE_ASSETS, attribution }
  if (/^\/v1\/assets\/[^/]+\/chart$/.test(route))
    return {
      ...sampleChart(route.split('/')[3], (new URLSearchParams(query).get('tf') ?? '1W') as Timeframe),
      attribution,
    }
  if (route.startsWith('/v1/assets/')) return { asset: sampleDetail(route.split('/')[3]), attribution }
  if (route === '/v1/news')
    return {
      items: ids.length ? SAMPLE_NEWS.filter((n) => n.assetId && ids.includes(n.assetId)) : SAMPLE_NEWS,
      attribution,
    }
  if (route === '/v1/voices')
    return {
      voices: [
        {
          id: 'device',
          label: 'On-device (offline)',
          provider: 'device',
          description: 'Sample list. Connect to the server for AI voices.',
          available: true,
        },
      ],
      defaultId: 'device',
    }
  if (route === '/v1/digest') return { ...sampleDigest(), attribution }
  if (route === '/v1/brief') return sampleBrief(ids)
  throw new Error(`No sample for ${route}`)
}

// Debug only: artificial latency to inspect loading states. Leave unset.
const DEBUG_DELAY = Number(process.env.EXPO_PUBLIC_DEBUG_DELAY_MS ?? 0)

export async function api<T>(path: string): Promise<T> {
  if (DEBUG_DELAY) await new Promise((r) => setTimeout(r, DEBUG_DELAY))
  const base = process.env.EXPO_PUBLIC_API_URL
  if (!base) return fixtureFor(path) as T
  const res = await fetch(base.replace(/\/$/, '') + path)
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return res.json() as Promise<T>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL
  if (!base) throw new Error('sponsor_unavailable')
  const res = await fetch(base.replace(/\/$/, '') + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) throw Object.assign(new Error(String(json.message ?? json.error ?? `Request failed (${res.status})`)), { reason: json.error })
  return json as T
}

/** Gasless buys: Oto's server pays the SOL fee, so USDC alone is enough (server/src/index.ts, /v1/buy/*). */
export const useSponsor = () =>
  useQuery({
    queryKey: ['sponsor'],
    queryFn: () => api<{ available: boolean; minUsd?: number; maxUsd?: number }>('/v1/buy/sponsor'),
    enabled: !usingSamples(),
    staleTime: 5 * 60_000,
  })
export type BuyOrder = {
  requestId: string
  transaction: string
  inAmount?: string
  outAmount: string
  priceImpact: number | null
  /** false: no gasless route, so the wallet pays the network fee in SOL. */
  sponsored?: boolean
}
/** Sells a share (0..1] of the wallet's onchain balance of the asset for USDC; the server reads the amount onchain. */
export const sellOrder = (b: { taker: string; assetId: string; fraction: number }) => post<BuyOrder>('/v1/sell/order', b)
export const buyOrder = (b: { taker: string; assetId: string; usd: number }) => post<BuyOrder>('/v1/buy/order', b)
export const buyExecute = (b: { requestId: string; signedTransaction: string }) =>
  post<{ status: 'Success' | 'Failed'; signature: string | null; error: string | null }>('/v1/buy/execute', b)

const q = (ids: string[]) => (ids.length ? `?ids=${ids.join(',')}` : '')

export const useAssets = () =>
  useQuery({
    queryKey: ['assets'],
    queryFn: () => api<{ assets: Asset[] }>('/v1/assets').then((r) => r.assets),
    refetchInterval: 30_000,
    staleTime: 20_000,
  })

export const useAsset = (id: string) =>
  useQuery({
    queryKey: ['asset', id],
    queryFn: () => api<{ asset: AssetDetail }>(`/v1/assets/${id}`).then((r) => r.asset),
  })

/** The wallet's own balance over the past week, hourly (server: /v1/portfolio/:wallet/week). Empty without assets. */
export const useBalanceWeek = (wallet?: string) =>
  useQuery({
    queryKey: ['balance-week', wallet],
    queryFn: () => api<{ start: number; stepMs: number; points: number[] }>(`/v1/portfolio/${wallet}/week`),
    enabled: !!wallet && !usingSamples(),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })

export const useChart = (id: string, tf: Timeframe) =>
  useQuery({
    queryKey: ['chart', id, tf],
    queryFn: () => api<ChartResponse>(`/v1/assets/${id}/chart?tf=${tf}`),
    placeholderData: keepPreviousData,
    refetchInterval: tf === '1D' ? 60_000 : false,
  })

/** Live prices by asset id (CoinGecko onchain price, 10s server cache). Polls every 10s while mounted. */
export const usePrices = (ids: string[], every = 10_000) =>
  useQuery({
    queryKey: ['prices', ids.join(',')],
    queryFn: () => api<{ prices: Record<string, PriceTick>; at: string }>(`/v1/prices?ids=${ids.join(',')}`),
    enabled: ids.length > 0 && !usingSamples(),
    refetchInterval: every,
    staleTime: Math.min(5_000, every / 2),
  })

export const useNews = (ids: string[]) =>
  useQuery({
    queryKey: ['news', ids],
    queryFn: () => api<{ items: NewsItem[] }>(`/v1/news${q(ids)}`).then((r) => r.items),
  })

export const useDigest = (ids: string[]) =>
  useQuery({ queryKey: ['digest', ids], queryFn: () => api<DigestResponse>(`/v1/digest${q(ids)}`) })

/** Absolute URL of line `i` of a brief, voiced by the server; null on bundled samples. */
export const lineAudioUrl = (ids: string[], slot: number | undefined, i: number, voice: string) => {
  const base = process.env.EXPO_PUBLIC_API_URL
  if (!base || slot === undefined) return null
  const params = [
    ids.length ? `ids=${ids.join(',')}` : '',
    `slot=${slot}`,
    `i=${i}`,
    `voice=${encodeURIComponent(voice)}`,
  ]
  return `${base.replace(/\/$/, '')}/v1/brief/line?${params.filter(Boolean).join('&')}`
}

/** Absolute URL of one headline voiced by the server (found by its id among the news for these ids); null on samples. */
export const newsLineUrl = (ids: string[], id: string, voice: string) => {
  const base = process.env.EXPO_PUBLIC_API_URL
  if (!base) return null
  const params = [ids.length ? `ids=${ids.join(',')}` : '', `id=${encodeURIComponent(id)}`, `voice=${encodeURIComponent(voice)}`]
  return `${base.replace(/\/$/, '')}/v1/news/line?${params.filter(Boolean).join('&')}`
}

export const useBrief = (ids: string[], enabled = true) =>
  useQuery({ queryKey: ['brief', ids], queryFn: () => api<BriefResponse>(`/v1/brief${q(ids)}`), enabled })

// The server keeps at most 10 ids, so send the 10 biggest holdings.
export const MAX_IDS = 10
/** Asset ids the wallet holds (value > 0), largest first; empty when not connected. */
export const heldIds = (p?: PortfolioResponse) =>
  (p?.holdings ?? [])
    .filter((h) => h.valueUsd > 0)
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, MAX_IDS)
    .map((h) => h.assetId)

/** Fetch the wallet's portfolio bypassing the server cache and write it into the query cache. */
export async function refreshPortfolioSoon(qc: QueryClient, wallet: string) {
  const data = await api<PortfolioResponse>(`/v1/portfolio/${wallet}?fresh=1`)
  qc.setQueryData(['portfolio', wallet], data)
  return data
}

/** Pull-to-refresh: refetch everything on screen. */
export function useRefresh() {
  const qc = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  return {
    refreshing,
    onRefresh: async () => {
      setRefreshing(true)
      try {
        await qc.refetchQueries()
      } finally {
        setRefreshing(false)
      }
    },
  }
}

export type CallTurn = { role: 'user' | 'otto'; text: string }

/** One call turn: a recorded question (m4a uri) or a typed one -> what Otto heard + Otto's spoken reply. */
export async function callTurn(
  input: { uri: string } | { text: string },
  history: CallTurn[],
  ids: string[] = [],
  voice?: string,
): Promise<{ transcript: string; reply: string; audioUrl: string | null }> {
  const base = process.env.EXPO_PUBLIC_API_URL
  if (!base)
    return {
      transcript: 'text' in input ? input.text : '…',
      reply: 'I need the Oto server to answer. Try again online.',
      audioUrl: null,
    }
  const root = base.replace(/\/$/, '')
  const params = [ids.length ? `ids=${ids.join(',')}` : '', voice ? `voice=${encodeURIComponent(voice)}` : '']
    .filter(Boolean)
    .join('&')
  const form = new FormData()
  if ('text' in input) form.append('text', input.text)
  else form.append('audio', { uri: input.uri, name: 'question.m4a', type: 'audio/m4a' } as unknown as Blob)
  form.append('history', JSON.stringify(history))
  // XHR, not fetch: SDK 58's fetch (expo/fetch) rejects { uri } file parts; RN's XHR networking streams them.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${root}/v1/call${params ? `?${params}` : ''}`)
    xhr.timeout = 30_000
    xhr.onload = () => {
      try {
        if (xhr.status >= 200 && xhr.status < 300) {
          const r = JSON.parse(xhr.responseText) as { transcript: string; reply: string; audioUrl?: string | null }
          resolve({ transcript: r.transcript, reply: r.reply, audioUrl: r.audioUrl ? root + r.audioUrl : null })
        } else reject(new Error(`call_failed_${xhr.status}`))
      } catch (e) {
        reject(e)
      }
    }
    xhr.onerror = () => reject(new Error('call_network'))
    xhr.ontimeout = () => reject(new Error('call_timeout'))
    xhr.send(form)
  })
}
