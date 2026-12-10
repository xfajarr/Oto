import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery } from '@tanstack/react-query'

export interface ActivityItem {
  type: 'buy' | 'sell'
  assetId: string
  symbol: string
  name: string
  usd: number
  signature: string
  at: number
}

const KEY = 'kabarin.activity'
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

/** Whole days since the last sell (or since the first activity if there never was a sell). null = no activity yet. */
export function calmDays(items: ActivityItem[], now = Date.now()): number | null {
  if (!items.length) return null
  const sells = items.filter((i) => i.type === 'sell').map((i) => i.at)
  const since = sells.length ? Math.max(...sells) : Math.min(...items.map((i) => i.at))
  return Math.max(0, Math.floor((now - since) / DAY))
}
