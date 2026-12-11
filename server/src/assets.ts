// Curated list. Mints/decimals come from CoinGecko `/coins/{id}` -> `detail_platforms.solana`
// (keyless api.coingecko.com, fetched 2026-12-08). Prices are always fetched live.
export type AssetKind = 'stock' | 'etf' | 'gold' | 'bond'
export type Curated = {
  id: string; symbol: string; name: string; kind: AssetKind; blurb: string
  mint: string; decimals: number; issuer: 'xstocks' | 'ondo'
}
export const ISSUERS = {
  xstocks: { label: 'Backed (xStocks)', tradingHours: '24/7' as const,
    explainer: (a: Curated) => [
      `${a.symbol} is a tracker certificate issued by Backed that follows the price of ${a.name.replace(' xStock', '')}.`,
      'You do not own the share itself and get no voting rights.'] },
  ondo: { label: 'Ondo', tradingHours: '24/7' as const,
    explainer: (a: Curated) => [
      `${a.symbol} is a token issued by Ondo, backed by short-term US Treasuries and bank deposits.`,
      'Its price rises slowly as interest builds up; access can be limited by region.'] },
}
export const CURATED: Curated[] = [
  { id: 'nvidia-xstock', symbol: 'NVDAx', name: 'NVIDIA xStock', kind: 'stock', blurb: 'AI chips', mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', decimals: 8, issuer: 'xstocks' },
  { id: 'apple-xstock', symbol: 'AAPLx', name: 'Apple xStock', kind: 'stock', blurb: 'iPhone maker', mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp', decimals: 8, issuer: 'xstocks' },
  { id: 'tesla-xstock', symbol: 'TSLAx', name: 'Tesla xStock', kind: 'stock', blurb: 'Electric cars', mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', decimals: 8, issuer: 'xstocks' },
  { id: 'microsoft-xstock', symbol: 'MSFTx', name: 'Microsoft xStock', kind: 'stock', blurb: 'Software and cloud', mint: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX', decimals: 8, issuer: 'xstocks' },
  { id: 'alphabet-xstock', symbol: 'GOOGLx', name: 'Alphabet xStock', kind: 'stock', blurb: 'Google parent', mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', decimals: 8, issuer: 'xstocks' },
  { id: 'amazon-xstock', symbol: 'AMZNx', name: 'Amazon xStock', kind: 'stock', blurb: 'Shopping and cloud', mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', decimals: 8, issuer: 'xstocks' },
  { id: 'sp500-xstock', symbol: 'SPYx', name: 'SP500 xStock', kind: 'etf', blurb: 'Top 500 US firms', mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', decimals: 8, issuer: 'xstocks' },
  { id: 'nasdaq-xstock', symbol: 'QQQx', name: 'Nasdaq xStock', kind: 'etf', blurb: 'Big tech basket', mint: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ', decimals: 8, issuer: 'xstocks' },
  { id: 'gold-xstock', symbol: 'GLDx', name: 'Gold xStock', kind: 'gold', blurb: 'Digital gold', mint: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re', decimals: 8, issuer: 'xstocks' },
  { id: 'ondo-us-dollar-yield', symbol: 'USDY', name: 'Ondo US Dollar Yield', kind: 'bond', blurb: 'T-bill yield', mint: 'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6', decimals: 6, issuer: 'ondo' },
]

const ETF = /\b(etf|sp500|s&p|nasdaq|russell|index)\b/i
// Ticker-based kinds for funds whose CoinGecko names don't say "ETF". Extend when CoinGecko lists new ones.
const KIND_BY_TICKER: Record<string, AssetKind> = {
  SPY: 'etf', QQQ: 'etf', TQQQ: 'etf', VTI: 'etf', VT: 'etf', IWM: 'etf', IEMG: 'etf', SCHF: 'etf', XLE: 'etf', URA: 'etf', COPX: 'etf',
  GLD: 'gold', SLV: 'gold', PPLT: 'gold', PALL: 'gold', TBLL: 'bond',
}
/** "nvdax" -> "NVDAx" (xStocks keep a lowercase x suffix). */
export const xSymbol = (s: string) => (/x$/i.test(s) ? s.slice(0, -1).toUpperCase() + 'x' : s.toUpperCase())

/**
 * Every xStock CoinGecko knows (category xstocks-ecosystem) with a Backed Solana mint, merged with the curated list.
 * Curated entries win (hand-written blurbs/kinds); USDY and other non-xStocks curated assets are kept.
 * Backed mints all start with "Xs"; anything else in the category is not a Backed xStock. `decimals` is read onchain
 * per mint, and a coin without it is skipped rather than guessed.
 */
export function mergeUniverse(
  curated: Curated[],
  category: { id: string; symbol: string; name: string }[],
  list: { id: string; platforms?: Record<string, string | null> }[],
  decimals: Record<string, number>,
): Curated[] {
  const mints = new Map(list.map(c => [c.id, c.platforms?.solana]))
  const byId = new Map(curated.map(a => [a.id, a]))
  for (const c of category) {
    const mint = mints.get(c.id)
    if (byId.has(c.id) || !mint?.startsWith('Xs') || decimals[mint] === undefined) continue
    const ticker = c.symbol.replace(/x$/i, '').toUpperCase()
    const kind: AssetKind = KIND_BY_TICKER[ticker] ?? (/\b(gold|silver)\b/i.test(c.name) ? 'gold' : ETF.test(c.name) ? 'etf' : 'stock')
    byId.set(c.id, { id: c.id, symbol: xSymbol(c.symbol), name: c.name, kind, blurb: '', mint, decimals: decimals[mint], issuer: 'xstocks' })
  }
  return [...byId.values()]
}
