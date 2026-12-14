import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, type QueryClient } from '@tanstack/react-query'

// The wallet address that signed in (Sign-In-With-Solana) or signed the verify message, kept on this phone.
const KEY = 'oto.verified'
const queryKey = ['verified']

export const useVerifiedAddress = () =>
  useQuery({ queryKey, queryFn: () => AsyncStorage.getItem(KEY), staleTime: Infinity })

export async function markVerified(qc: QueryClient, address: string | null) {
  await (address ? AsyncStorage.setItem(KEY, address) : AsyncStorage.removeItem(KEY))
  qc.setQueryData(queryKey, address)
}

/** Code and message of a wallet error, for the logs: the cause of a decline is otherwise invisible. */
export const walletErrorText = (e: unknown) => {
  const err = e as { code?: unknown; message?: unknown } | null
  return `${String(err?.code ?? 'no-code')}: ${String(err?.message ?? e)}`
}
