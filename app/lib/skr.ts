import { getPrimarySkrDomain, getSkrDomains } from '@solana-mobile/skr-domain'
import { address, createSolanaRpc } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'

// Runs on the phone against public mainnet: Helius returns no accounts for the owned-names lookup
// (getProgramAccounts), and the public RPC refuses Cloudflare Workers, so the server cannot do it.
const rpc = createSolanaRpc('https://api.mainnet-beta.solana.com')

/** The wallet's .skr name (Seeker owners get one): its primary name, else the first it owns. null = none. */
export function useSkrName(wallet?: string) {
  return useQuery({
    queryKey: ['skr-name', wallet],
    enabled: !!wallet,
    staleTime: 60 * 60_000,
    retry: 1,
    queryFn: async () => {
      const w = address(wallet!)
      return (await getPrimarySkrDomain(rpc, w)) ?? (await getSkrDomains(rpc, w))[0] ?? null
    },
  })
}
