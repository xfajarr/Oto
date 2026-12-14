export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BASE = 'https://lite-api.jup.ag/swap/v1'
export const SLIPPAGE_BPS = 100
/** Largest price impact the app will sign, as a fraction (Jupiter's priceImpactPct is a fraction too). */
export const MAX_PRICE_IMPACT = 0.02

export type Quote = {
  inputMint: string
  outputMint: string
  inAmount: string
  outAmount: string
  slippageBps: number
  priceImpactPct: string
  [k: string]: unknown
}

/** USD amount -> USDC base units (6 decimals) as an integer string. */
export const usdToUsdcUnits = (usd: number) => String(Math.round(usd * 1e6))

/** Jupiter outAmount (base units string) -> human token amount. */
export const outToTokens = (outAmount: string, decimals: number) => Number(outAmount) / 10 ** decimals

// A pooled connection can die while the wallet is in front; without a deadline the request hangs until a restart.
// Aborting closes it, so the next try opens a fresh one.
export async function fetchWithin(url: string, init: RequestInit, ms: number, failure: string) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: ctl.signal })
  } catch {
    throw new Error(failure)
  } finally {
    clearTimeout(t)
  }
}

export async function getQuote(outputMint: string, usd: number): Promise<Quote> {
  const url = `${BASE}/quote?inputMint=${USDC_MINT}&outputMint=${outputMint}&amount=${usdToUsdcUnits(usd)}&slippageBps=${SLIPPAGE_BPS}`
  const res = await fetchWithin(url, {}, 10_000, 'quote_failed')
  if (!res.ok) throw new Error('quote_failed')
  const quote = await res.json()
  if (!/^\d+$/.test(String(quote?.outAmount ?? ''))) throw new Error('quote_failed')
  return quote as Quote
}

export const tooMuchImpact = (q: Quote) => !(Number(q.priceImpactPct) <= MAX_PRICE_IMPACT)

/**
 * Whether the fresh quote may be signed in place of the one the sheet showed:
 * 'mismatch' = not the trade the user asked for, 'impact' = price impact over the cap,
 * 'moved' = it pays out less than the shown quote by more than the slippage, null = sign it.
 */
export function quoteDrift(fresh: Quote, shown: Quote, outputMint: string, usd: number) {
  if (
    fresh.inputMint !== USDC_MINT ||
    fresh.outputMint !== outputMint ||
    fresh.inAmount !== usdToUsdcUnits(usd) ||
    fresh.slippageBps !== SLIPPAGE_BPS
  )
    return 'mismatch' as const
  if (tooMuchImpact(fresh)) return 'impact' as const
  // BigInt: base units can pass 2^53.
  const floor = (BigInt(shown.outAmount) * BigInt(10_000 - SLIPPAGE_BPS)) / BigInt(10_000)
  if (BigInt(fresh.outAmount) < floor) return 'moved' as const
  return null
}

/** Returns a base64 versioned transaction ready to be signed and sent by the wallet. */
export async function getSwapTransaction(quoteResponse: Quote, userPublicKey: string) {
  const res = await fetchWithin(
    `${BASE}/swap`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quoteResponse, userPublicKey }),
    },
    15_000,
    'swap_failed',
  )
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.swapTransaction) throw new Error('swap_failed')
  return json.swapTransaction as string
}
