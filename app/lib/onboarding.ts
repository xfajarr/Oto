import AsyncStorage from '@react-native-async-storage/async-storage'
import { QueryClient, useQuery } from '@tanstack/react-query'

const KEY = 'kabarin.onboarded'

/** undefined while loading, then true/false. */
export const useOnboarded = () =>
  useQuery({
    queryKey: ['onboarded'],
    queryFn: async () => (await AsyncStorage.getItem(KEY)) === '1',
    staleTime: Infinity,
  })

export async function finishOnboarding(qc: QueryClient) {
  await AsyncStorage.setItem(KEY, '1')
  qc.setQueryData(['onboarded'], true)
}

/** Dev only: show the intro again on next render. */
export async function resetOnboarding(qc: QueryClient) {
  await AsyncStorage.removeItem(KEY)
  qc.setQueryData(['onboarded'], false)
}
