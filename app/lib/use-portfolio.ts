import { useQuery } from '@tanstack/react-query'
import { api, PortfolioResponse } from './api'

/** Holdings read server-side (`/v1/portfolio/:wallet`). Amounts are already UI-scaled. */
export function usePortfolio(wallet?: string) {
  return useQuery({
    queryKey: ['portfolio', wallet],
    enabled: !!wallet,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnMount: true,
    queryFn: () => api<PortfolioResponse>(`/v1/portfolio/${wallet}`),
  })
}
