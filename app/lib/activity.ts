import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery } from '@tanstack/react-query'
import { api, usingSamples } from '@/lib/api'

export interface ActivityItem {
  type: 'buy' | 'sell'
  assetId: string
  symbol: string
  name: string
  usd: number
  signature: string
  at: number
}

const KEY = 'oto.activity'
const DAY = 86400000

export async function loadActivity(): Promise<ActivityItem[]> {
  const raw = await AsyncStorage.getItem(KEY)
  return raw ? JSON.parse(raw) : []
}

export async function saveActivity(item: ActivityItem) {
  const all = await loadActivity()
  await AsyncStorage.setItem(KEY, JSON.stringify([item, ...all].slice(0, 100)))
}

export const useActivity = () => useQuery({ queryKey: ['activity'], queryFn: loadActivity })

/** Local items plus the chain's (one entry per signature), newest first. */
export function mergeActivity(local: ActivityItem[], chain: ActivityItem[]): ActivityItem[] {
  const seen = new Set<string>()
  return [...chain, ...local]
    .filter((i) => (seen.has(i.signature) ? false : (seen.add(i.signature), true)))
    .sort((a, b) => b.at - a.at)
}

/**
 * The wallet's buys and sales: read from the chain by the server (so they survive a reinstall), merged with what
 * this phone saved (which shows a trade before the chain read catches up).
 */
export function useWalletActivity(wallet?: string) {
  const local = useActivity().data ?? []
  const chain = useQuery({
    queryKey: ['wallet-activity', wallet],
    queryFn: () => api<{ items: ActivityItem[] }>(`/v1/activity/${wallet}`).then((r) => r.items),
    enabled: !!wallet && !usingSamples(),
    staleTime: 30_000,
  })
  return { items: mergeActivity(local, chain.data ?? []), loading: chain.isLoading }
}

/** Whole days since the last sell (or since the first activity if there never was a sell). null = no activity yet. */
export function calmDays(items: ActivityItem[], now = Date.now()): number | null {
  if (!items.length) return null
  const sells = items.filter((i) => i.type === 'sell').map((i) => i.at)
  const since = sells.length ? Math.max(...sells) : Math.min(...items.map((i) => i.at))
  return Math.max(0, Math.floor((now - since) / DAY))
}
