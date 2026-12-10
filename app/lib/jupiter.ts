export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BASE = 'https://lite-api.jup.ag/swap/v1'

/** USD amount -> USDC base units (6 decimals) as an integer string. */
export const usdToUsdcUnits = (usd: number) => String(Math.round(usd * 1e6))

/** Jupiter outAmount (base units string) -> human token amount. */
export const outToTokens = (outAmount: string, decimals: number) => Number(outAmount) / 10 ** decimals

export async function getQuote(outputMint: string, usd: number) {
  const url = `${BASE}/quote?inputMint=${USDC_MINT}&outputMint=${outputMint}&amount=${usdToUsdcUnits(usd)}&slippageBps=100`
  const res = await fetch(url)
  if (!res.ok) throw new Error('quote_failed')
  const quote = await res.json()
  if (!quote?.outAmount) throw new Error('quote_failed')
  return quote as { outAmount: string; [k: string]: unknown }
}

/** Returns a base64 versioned transaction ready to be signed and sent by the wallet. */
export async function getSwapTransaction(quoteResponse: unknown, userPublicKey: string) {
  const res = await fetch(`${BASE}/swap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quoteResponse, userPublicKey }),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.swapTransaction) throw new Error('swap_failed')
  return json.swapTransaction as string
}
