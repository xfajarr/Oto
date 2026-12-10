// SAMPLE DATA ONLY. Used when EXPO_PUBLIC_API_URL is unset so the app is clickable offline.
// Ids, symbols and mints mirror the curated list in server/src/assets.ts; prices and news are made up.
import type {
  Asset,
  ChartResponse,
  DigestResponse,
  Timeframe,
  AssetDetail,
  BriefResponse,
  NewsItem,
  PortfolioResponse,
  WeekendMove,
} from './api'

// Image paths from the same CoinGecko asset data used by the live catalog.
const LOGOS: Partial<Record<string, string>> = {
  'alphabet-xstock': '55610/large/Ticker_GOOG__Company_Name_Alphabet_Inc.__size_200x200_2x.png?1746858803',
  'amazon-xstock': '55590/large/Ticker_AMZN__Company_Name_Amazon.com_Inc.__size_200x200_2x.png?1746809003',
  'apple-xstock': '55586/large/Ticker_AAPL__Company_Name_Apple_Inc.__size_200x200_2x.png?1746807196',
  'gold-xstock': '66699/large/Ticker_GLD__Company_Name_Gold__size_200x200_2x.png?1750267259',
  'microsoft-xstock': '55630/large/Ticker_MSFT__Company_Name_Microsoft_Inc.__size_200x200_2x.png?1746862508',
  'nasdaq-xstock': '66696/large/QQQx.png?1750266952',
  'nvidia-xstock': '55633/large/Ticker_NVDA__Company_Name_NVIDIA_Corp__size_200x200_2x.png?1746862704',
  'ondo-us-dollar-yield': '31700/large/usdy_%281%29.png?1696530524',
  'sp500-xstock': '66695/large/Ticker_SPX__Company_Name_SP500__size_200x200_2x.png?1750266819',
  'tesla-xstock': '55638/large/Ticker_TSLA__Company_Name_Tesla_Inc.__size_200x200_2x.png?1746863299',
}

const A = (
  id: string,
  symbol: string,
  name: string,
  kind: Asset['kind'],
  blurb: string,
  mint: string,
  priceUsd: number,
  change24hPct: number,
  decimals = 8,
  issuer = 'Backed (xStocks)',
): Asset => ({
  id,
  symbol,
  name,
  kind,
  blurb,
  mint,
  decimals,
  issuer,
  logoUrl: LOGOS[id] ? 'https://coin-images.coingecko.com/coins/images/' + LOGOS[id] : null,
  tradingHours: '24/7',
  priceUsd,
  change24hPct,
})

export const SAMPLE_ASSETS: Asset[] = [
  A(
    'nvidia-xstock',
    'NVDAx',
    'NVIDIA xStock',
    'stock',
    'AI chips',
    'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    182.4,
    1.4,
  ),
  A(
    'gold-xstock',
    'GLDx',
    'Gold xStock',
    'gold',
    'Digital gold',
    'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re',
    396.2,
    0.2,
  ),
  A(
    'sp500-xstock',
    'SPYx',
    'SP500 xStock',
    'etf',
    'Top 500 US firms',
    'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
    684.5,
    0.5,
  ),
  A(
    'apple-xstock',
    'AAPLx',
    'Apple xStock',
    'stock',
    'iPhone maker',
    'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
    272.1,
    -0.6,
  ),
  A(
    'tesla-xstock',
    'TSLAx',
    'Tesla xStock',
    'stock',
    'Electric cars',
    'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
    441.3,
    -2.3,
  ),
  A(
    'microsoft-xstock',
    'MSFTx',
    'Microsoft xStock',
    'stock',
    'Software and cloud',
    'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX',
    478.9,
    0.3,
  ),
  A(
    'alphabet-xstock',
    'GOOGLx',
    'Alphabet xStock',
    'stock',
    'Google parent',
    'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
    321.7,
    1.1,
  ),
  A(
    'amazon-xstock',
    'AMZNx',
    'Amazon xStock',
    'stock',
    'Shopping and cloud',
    'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg',
    228.4,
    0.8,
  ),
  A(
    'nasdaq-xstock',
    'QQQx',
    'Nasdaq xStock',
    'etf',
    'Big tech basket',
    'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ',
    618.0,
    0.9,
  ),
  A(
    'ondo-us-dollar-yield',
    'USDY',
    'Ondo US Dollar Yield',
    'bond',
    'T-bill yield',
    'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6',
    1.12,
    0.01,
    6,
    'Ondo',
  ),
]

export function sampleDetail(id: string): AssetDetail {
  const a = SAMPLE_ASSETS.find((x) => x.id === id) ?? SAMPLE_ASSETS[0]
  const sparkline7d = Array.from({ length: 56 }, (_, i) => {
    const wave = Math.sin(i / 5) * 0.012 + Math.sin(i / 2.3) * 0.004
    const drift = (a.change24hPct / 100) * (i / 55)
    return +(a.priceUsd * (1 + wave + drift - a.change24hPct / 100)).toFixed(4)
  })
  const own =
    a.issuer === 'Ondo'
      ? `${a.symbol} is a token issued by Ondo, backed by short-term US Treasuries and bank deposits.`
      : `${a.symbol} is a tracker certificate issued by Backed that follows the price of ${a.name.replace(' xStock', '')}.`
  return {
    ...a,
    sparkline7d,
    stats: { marketCapUsd: 121_800_000, volume24hUsd: 11_900_000, holders: 235_000 },
    referencePriceUsd: null,
    premiumPct: null,
    explainer: [
      own,
      own.includes('Ondo')
        ? 'Its price rises slowly as interest builds up; access can be limited by region.'
        : 'You do not own the share itself and get no voting rights.',
    ],
  }
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600000).toISOString()
export const SAMPLE_NEWS: NewsItem[] = [
  {
    id: 'https://www.coingecko.com/en/news#n1',
    assetId: 'nvidia-xstock',
    title: 'Sample: Nvidia unveils next-gen AI chip, with orders from 3 major clouds',
    source: 'Sample News',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: hoursAgo(2),
  },
  {
    id: 'https://www.coingecko.com/en/news#n2',
    assetId: 'gold-xstock',
    title: 'Sample: Gold holds steady as the dollar softens',
    source: 'Sample News',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: hoursAgo(5),
  },
  {
    id: 'https://www.coingecko.com/en/news#n3',
    assetId: 'ondo-us-dollar-yield',
    title: 'Sample: T-bill yields stay near 4% after Fed minutes',
    source: 'Sample News',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: hoursAgo(26),
  },
  {
    id: 'https://www.coingecko.com/en/news#n4',
    assetId: null,
    title: 'Sample: Tokenized stocks on Solana hit a new weekly volume record',
    source: 'Sample News',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: hoursAgo(48),
  },
  {
    id: 'https://www.coingecko.com/en/news#n5',
    assetId: 'apple-xstock',
    title: 'Sample: Apple is testing a foldable iPhone, suppliers say',
    source: 'Sample News',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: hoursAgo(3),
  },
  {
    id: 'https://www.coingecko.com/en/news#n6',
    assetId: 'tesla-xstock',
    title: 'Sample: Tesla slips after a softer delivery forecast',
    source: 'Sample News',
    url: 'https://www.coingecko.com/en/news',
    publishedAt: hoursAgo(27),
  },
]

export const SAMPLE_WEEKEND: WeekendMove[] = SAMPLE_ASSETS.slice(0, 4).map((a, i) => ({
  assetId: a.id,
  symbol: a.symbol,
  fridayCloseUsd: +(a.priceUsd / (1 + [0.021, 0.004, 0.006, -0.012][i])).toFixed(2),
  nowUsd: a.priceUsd,
  changePct: [2.1, 0.4, 0.6, -1.2][i],
}))

export function sampleBrief(ids: string[]): BriefResponse {
  const picked = (ids.length ? ids : SAMPLE_ASSETS.slice(0, 3).map((a) => a.id))
    .map((id) => SAMPLE_ASSETS.find((a) => a.id === id))
    .filter((a): a is Asset => !!a)
  return {
    date: new Date().toISOString().slice(0, 10),
    segments: [
      {
        label: 'Intro',
        assetId: null,
        lines: [
          `Good morning. This is a sample brief on ${picked.length} assets.`,
          'Nothing here is advice. Otto just reads the numbers.',
        ],
      },
      ...picked.map((a) => ({
        label: a.symbol,
        assetId: a.id,
        lines: [
          `${a.symbol} is trading at ${a.priceUsd.toFixed(2)} dollars, ${a.change24hPct >= 0 ? 'up' : 'down'} ${Math.abs(a.change24hPct).toFixed(1)} percent in 24 hours.`,
        ],
      })),
      {
        label: 'Weekend Tape',
        assetId: null,
        lines: ['While Wall Street was closed, NVDAx rose 2.1 percent onchain.'],
      },
    ],
    attribution: 'Data by CoinGecko',
  }
}

export const SAMPLE_PORTFOLIO: PortfolioResponse = {
  totalUsd: 312.4,
  usdc: 48.2,
  sol: 0.5,
  slot: null,
  holdings: [
    { assetId: 'nvidia-xstock', amount: 0.85, valueUsd: 155 },
    { assetId: 'gold-xstock', amount: 0.24, valueUsd: 95 },
    { assetId: 'ondo-us-dollar-yield', amount: 55.7, valueUsd: 62.4 },
  ],
}

const SPAN: Record<Timeframe, number> = { '1D': 1, '1W': 7, '1M': 30, '3M': 90, '1Y': 365, ALL: 700 }

/** Synthetic sample curve ending at the sample price. */
export function sampleChart(id: string, tf: Timeframe): ChartResponse {
  const a = SAMPLE_ASSETS.find((x) => x.id === id) ?? SAMPLE_ASSETS[0]
  const n = 80
  const end = Math.floor(Date.now() / 1000)
  const step = (SPAN[tf] * 86400) / n
  const raw = Array.from(
    { length: n },
    (_, i) => 1 + Math.sin(i / 7 + SPAN[tf]) * 0.03 + Math.sin(i / 2.7) * 0.006 + i * 0.0008,
  )
  const k = a.priceUsd / raw[n - 1]
  const points = raw.map((r, i) => ({ time: Math.round(end - (n - 1 - i) * step), value: +(r * k).toFixed(4) }))
  return { tf, points, changePct: +((points[n - 1].value / points[0].value - 1) * 100).toFixed(2) }
}

/** SAMPLE digest built from the sample headlines (rules-style, no AI note). */
export function sampleDigest(): DigestResponse {
  return {
    generatedAt: new Date().toISOString(),
    windowHours: 24,
    source: 'rules',
    bullets: SAMPLE_NEWS.slice(0, 3).map((n) => ({ text: n.title.replace('Sample: ', ''), newsIds: [n.id] })),
    breaking: [
      {
        assetId: 'tesla-xstock',
        symbol: 'TSLAx',
        kind: 'move',
        changePct: -8.2,
        windowHours: 24,
        headline: SAMPLE_NEWS[5],
      },
    ],
  }
}
