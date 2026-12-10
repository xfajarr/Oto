import AsyncStorage from '@react-native-async-storage/async-storage'
import { QueryClient, useQuery } from '@tanstack/react-query'

/** Dev-only buy simulation, so success and failure screens can be reviewed without real funds. */
export type DemoBuy = 'off' | 'success' | 'fail'
const KEY = 'kabarin.demoBuy'
const NEXT: Record<DemoBuy, DemoBuy> = { off: 'success', success: 'fail', fail: 'off' }

export const useDemoBuy = () =>
  useQuery({
    queryKey: ['demoBuy'],
    queryFn: async (): Promise<DemoBuy> => (__DEV__ ? ((await AsyncStorage.getItem(KEY)) as DemoBuy) || 'off' : 'off'),
    staleTime: Infinity,
  })

export async function cycleDemoBuy(qc: QueryClient, now: DemoBuy) {
  const next = NEXT[now]
  await AsyncStorage.setItem(KEY, next)
  qc.setQueryData(['demoBuy'], next)
}

/** Stand-in for wallet signing: resolves a fake signature or throws a realistic wallet error. */
export async function simulateBuy(mode: Exclude<DemoBuy, 'off'>): Promise<string> {
  await new Promise((r) => setTimeout(r, 1500))
  if (mode === 'fail') throw new Error('Transaction simulation failed: insufficient funds for instruction')
  return 'DEMO'
}
