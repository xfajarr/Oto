import { describe, expect, it, vi } from 'vitest'
import { fetchWithin } from './jupiter'
import { calmDays, ActivityItem } from './activity'
import { api, Asset, AssetDetail, ChartResponse } from './api'
import { ago, bucketOf } from './time'
import { resolveVoiceId } from './voices-resolve'
import { chunkText, rankVoices } from './voice-rank'
import { outToTokens, quoteDrift, tooMuchImpact, usdToUsdcUnits, USDC_MINT, type Quote } from './jupiter'
import { confirmSignature, type SignatureStatus } from './confirm'
import { todayLine } from './today'
import { weekSeries } from './week'
import { heldIds, lineAudioUrl, type PortfolioResponse } from './api'

import { ottoTake, rangeDelta } from './take'
import { sparkPoints } from './spark'
import { isWalletCancel } from './wallet-error'

describe('api fixtures fallback', () => {
  it('serves sample data when EXPO_PUBLIC_API_URL is unset', async () => {
    delete process.env.EXPO_PUBLIC_API_URL
    const { assets } = await api<{ assets: Asset[] }>('/v1/assets')
    expect(assets.map((a) => a.id)).toContain('nvidia-xstock')
    for (const id of ['nvidia-xstock', 'gold-xstock', 'sp500-xstock']) {
      const logoUrl = assets.find((a) => a.id === id)?.logoUrl
      expect(logoUrl).toMatch(/^https:\/\/coin-images\.coingecko\.com\//)
      const { asset } = await api<{ asset: AssetDetail }>(`/v1/assets/${id}`)
      expect(asset.logoUrl).toBe(logoUrl)
    }
    const news = await api<{ items: { assetId: string | null }[] }>('/v1/news?ids=gold-xstock')
    expect(news.items.every((n) => n.assetId === 'gold-xstock')).toBe(true)
    const brief = await api<{ segments: unknown[] }>('/v1/brief')
    expect(brief.segments.length).toBeGreaterThan(1)
  })
})

describe('jupiter units', () => {
  it('converts USD to USDC base units', () => {
    expect(usdToUsdcUnits(10)).toBe('10000000')
    expect(usdToUsdcUnits(5.25)).toBe('5250000')
    expect(usdToUsdcUnits(0.1 + 0.2)).toBe('300000')
  })
  it('converts out amount to tokens', () => {
    expect(outToTokens('54800000', 8)).toBeCloseTo(0.548)
  })
})

describe('calmDays', () => {
  const day = 86400000
  const item = (type: 'buy' | 'sell', daysAgo: number, now: number): ActivityItem => ({
    type,
    assetId: 'x',
    symbol: 'X',
    name: 'X',
    usd: 1,
    signature: 's' + daysAgo + type,
    at: now - daysAgo * day,
  })
  it('is null with no activity', () => expect(calmDays([], 0)).toBeNull())
  it('counts from the last sell', () => {
    const now = 100 * day
    expect(calmDays([item('buy', 1, now), item('sell', 4, now), item('sell', 9, now)], now)).toBe(4)
  })
  it('counts from the first buy when never sold', () => {
    const now = 100 * day
    expect(calmDays([item('buy', 2, now), item('buy', 12, now)], now)).toBe(12)
  })
})

describe('chart fixture + relative time', () => {
  it('serves a chart per timeframe', async () => {
    const c = await api<ChartResponse>('/v1/assets/nvidia-xstock/chart?tf=1M')
    expect(c.tf).toBe('1M')
    expect(c.points.length).toBeGreaterThan(10)
    expect(c.points[0].time).toBeLessThan(c.points[c.points.length - 1].time)
  })
  it('formats relative time', () => {
    const now = Date.parse('2026-12-08T12:00:00Z')
    expect(ago('2026-12-08T11:30:00Z', now)).toBe('30m ago')
    expect(ago('2026-12-08T09:00:00Z', now)).toBe('3h ago')
    expect(ago('2026-12-06T12:00:00Z', now)).toBe('2d ago')
  })
})

describe('voices', () => {
  const v = (identifier: string, language: string, quality: 'Default' | 'Enhanced') => ({
    identifier,
    name: identifier,
    language,
    quality,
  })
  it('ranks Enhanced, on-device, en-US first and drops non-English', () => {
    const r = rankVoices([
      v('fr', 'fr-FR', 'Enhanced'),
      v('gb-default', 'en-GB', 'Default'),
      v('us-network', 'en-us', 'Default').identifier === ''
        ? v('x', 'en-US', 'Default')
        : v('en-us-x-tpd-network', 'en-US', 'Default'),
      v('us-default', 'en-US', 'Default'),
      v('au-enh', 'en-AU', 'Enhanced'),
      v('us-enh', 'en-US', 'Enhanced'),
    ])
    expect(r.map((x) => x.identifier)).toEqual(['us-enh', 'au-enh', 'us-default', 'gb-default', 'en-us-x-tpd-network'])
  })
  it('chunks long text on sentence boundaries', () => {
    const c = chunkText('One two. Three four. Five six.', 12)
    expect(c.join(' ')).toBe('One two. Three four. Five six.')
    expect(c.every((x) => x.length <= 20)).toBe(true)
  })
})

describe('resolveVoiceId', () => {
  const data = {
    defaultId: 'aura2:iris',
    voices: [
      { id: 'aura2:iris', label: 'Iris', provider: 'x', description: '', available: true },
      { id: 'kokoro:af_heart', label: 'Heart', provider: 'x', description: '', available: false },
      { id: 'device', label: 'On-device', provider: 'device', description: '', available: true },
    ],
  }
  it('keeps a valid stored choice', () => expect(resolveVoiceId('device', data)).toBe('device'))
  it('ignores unavailable or unknown stored voices and uses the default', () => {
    expect(resolveVoiceId('kokoro:af_heart', data)).toBe('aura2:iris')
    expect(resolveVoiceId('nope', data)).toBe('aura2:iris')
  })
  it('falls back to device when nothing is available', () => {
    expect(resolveVoiceId(null, undefined)).toBe('device')
    expect(resolveVoiceId(null, { ...data, defaultId: 'kokoro:af_heart' })).toBe('device')
  })
})

describe("Otto's take", () => {
  it('states the move and hours in plain words', () => {
    expect(ottoTake({ name: 'NVIDIA', pct: -14.68, tf: '1W', hours: '24/7' })).toBe(
      'NVIDIA is down 14.7% this past week. The token trades 24/7, even when Wall Street is closed.',
    )
  })
  it('calls tiny moves flat and works without news or range', () => {
    expect(ottoTake({ name: 'Gold', pct: 0.2, tf: '1D', hours: '24/7' })).toMatch(
      /^Gold has barely moved in the last 24h\./,
    )
    expect(ottoTake({ name: 'Gold', pct: undefined, tf: '1D', hours: '24/5' })).toBe(
      "Here's Gold at a glance. The token trades on weekdays.",
    )
  })
  it('never gives advice', () => {
    const t = ottoTake({ name: 'X', pct: 30, tf: '1M', hours: '24/7' })
    expect(t).not.toMatch(/\b(buy|sell|hold|should)\b/i)
  })
  it('turns a range % into a dollar move', () => {
    expect(rangeDelta(110, 10)).toBeCloseTo(10)
    expect(rangeDelta(90, -10)).toBeCloseTo(-10)
  })
})

describe('news buckets', () => {
  const ref = Date.parse('2026-12-11T12:00:00Z')
  it('groups by age', () => {
    expect(bucketOf('2026-12-11T11:30:00Z', ref)).toBe('Last hour')
    expect(bucketOf('2026-12-11T01:00:00Z', ref)).toBe('Today')
    expect(bucketOf('2026-12-09T12:00:00Z', ref)).toBe('Earlier')
  })
})

describe('sparkPoints', () => {
  it('fits values into the box, highest at the top', () => {
    expect(sparkPoints([1, 3, 2], 83, 26)).toBe('1.5,24.5 41.5,1.5 81.5,13')
  })
  it('draws nothing without two points and centres a flat line', () => {
    expect(sparkPoints([5], 83, 26)).toBe('')
    expect(sparkPoints([5, 5], 83, 26)).toBe('1.5,13 81.5,13')
  })
})

describe('wallet cancel', () => {
  it('treats Seeker Connect and MWA declines as a cancel, real failures not', () => {
    for (const code of ['cancelled', 'request-declined', 'authorization-declined', 'session-closed', -1, -3])
      expect(isWalletCancel({ code, message: '' })).toBe(true)
    expect(isWalletCancel(new Error('User declined the request'))).toBe(true)
    expect(isWalletCancel(new Error('Request rejected'))).toBe(true)
    expect(isWalletCancel({ code: 'internal-error', message: 'Transaction rejected by the RPC node' })).toBe(false)
    expect(isWalletCancel(new Error('Transaction rejected by the RPC node'))).toBe(false)
    expect(isWalletCancel({ code: 'no-wallet-found', message: 'No wallet found' })).toBe(false)
    expect(isWalletCancel(new Error('swap_failed'))).toBe(false)
    expect(isWalletCancel(undefined)).toBe(false)
  })
})

describe('quote drift', () => {
  const MINT = 'XsMint'
  const shown: Quote = {
    inputMint: USDC_MINT,
    outputMint: MINT,
    inAmount: '10000000',
    outAmount: '1000000',
    slippageBps: 100,
    priceImpactPct: '0.001',
  }
  it('signs the same trade at the same or a better price', () => {
    expect(quoteDrift(shown, shown, MINT, 10)).toBeNull()
    expect(quoteDrift({ ...shown, outAmount: '1200000' }, shown, MINT, 10)).toBeNull()
    expect(quoteDrift({ ...shown, outAmount: '990000' }, shown, MINT, 10)).toBeNull() // within 1% slippage
  })
  it('asks again when the payout dropped by more than the slippage', () => {
    expect(quoteDrift({ ...shown, outAmount: '989999' }, shown, MINT, 10)).toBe('moved')
  })
  it('refuses a different trade or a high price impact', () => {
    expect(quoteDrift({ ...shown, outputMint: 'Other' }, shown, MINT, 10)).toBe('mismatch')
    expect(quoteDrift({ ...shown, inputMint: 'Other' }, shown, MINT, 10)).toBe('mismatch')
    expect(quoteDrift(shown, shown, MINT, 11)).toBe('mismatch')
    expect(quoteDrift({ ...shown, slippageBps: 5000 }, shown, MINT, 10)).toBe('mismatch')
    expect(quoteDrift({ ...shown, priceImpactPct: '0.05' }, shown, MINT, 10)).toBe('impact')
    expect(tooMuchImpact({ ...shown, priceImpactPct: 'nope' })).toBe(true)
    expect(tooMuchImpact(shown)).toBe(false)
  })
})

describe('confirmSignature', () => {
  const run = (statuses: (SignatureStatus | Error)[], timeoutMs = 3_000) => {
    let t = 0
    let calls = 0
    const outcome = confirmSignature(
      async () => {
        const s = statuses[Math.min(calls++, statuses.length - 1)]
        if (s instanceof Error) throw s
        return s
      },
      { timeoutMs, everyMs: 1_000, now: () => t, sleep: async (ms) => void (t += ms) },
    )
    return outcome.then((o) => ({ o, calls }))
  }
  it('waits for confirmed', async () => {
    expect(
      await run([null, { err: null, confirmationStatus: 'processed' }, { err: null, confirmationStatus: 'confirmed' }]),
    ).toEqual({ o: 'confirmed', calls: 3 })
  })
  it('reports an onchain failure', async () => {
    expect(
      (await run([null, { err: { InstructionError: [2, { Custom: 6001 }] }, confirmationStatus: 'confirmed' }])).o,
    ).toBe('failed')
  })
  it('keeps going through RPC errors and gives up as pending', async () => {
    expect(await run([new Error('429'), null])).toEqual({ o: 'pending', calls: 4 })
  })
})

describe('brief ids and line audio', () => {
  it('sends the 10 biggest holdings, largest first', () => {
    const holdings = Array.from({ length: 12 }, (_, i) => ({ assetId: `a${i}`, amount: 1, valueUsd: i }))
    const ids = heldIds({ holdings, totalUsd: 0, usdc: 0, sol: 0, slot: null } as PortfolioResponse)
    expect(ids).toEqual(['a11', 'a10', 'a9', 'a8', 'a7', 'a6', 'a5', 'a4', 'a3', 'a2'])
  })
  it('points at a server-written line, never at free text', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.test/'
    expect(lineAudioUrl(['b', 'a'], 42, 3, 'aura2:iris')).toBe(
      'https://api.test/v1/brief/line?ids=b,a&slot=42&i=3&voice=aura2%3Airis',
    )
    expect(lineAudioUrl([], 42, 0, 'aura2:iris')).toBe('https://api.test/v1/brief/line?slot=42&i=0&voice=aura2%3Airis')
    expect(lineAudioUrl([], undefined, 0, 'aura2:iris')).toBeNull()
    delete process.env.EXPO_PUBLIC_API_URL
    expect(lineAudioUrl([], 42, 0, 'aura2:iris')).toBeNull()
  })
})

describe('weekSeries', () => {
  it('adds each stock at its hourly price, newest points aligned, plus cash', () => {
    const a = { amount: 2, spark: [9, 10, 11] }
    const b = { amount: 1, spark: [5, 6] } // shorter history: only the last two points line up
    expect(weekSeries([a, b], 100)).toEqual([100 + 20 + 5, 100 + 22 + 6])
  })
  it('is empty without stocks to draw, even with cash', () => {
    expect(weekSeries([], 5)).toEqual([])
    expect(weekSeries([{ amount: 1, spark: [1] }], 5)).toEqual([])
    expect(weekSeries([{ amount: 0, spark: [1, 2] }], 5)).toEqual([])
  })
})

describe('todayLine', () => {
  it('signs dollars and percent', () => {
    expect(todayLine(98.77, -1.23)).toBe('−$1.23 (−1.2%) today')
    expect(todayLine(101, 1)).toBe('+$1.00 (+1.0%) today')
  })
  it('keeps the percent sign when the dollar move rounds to zero, and shows a flat day in dollars too', () => {
    expect(todayLine(1, -0.002)).toBe('$0.00 (−0.2%) today')
    expect(todayLine(2, 0)).toBe('$0.00 (0.0%) today')
  })
  it('shows a dash when the change is unknown', () => {
    expect(todayLine(1, NaN)).toBe('— today')
  })
})

describe('fetchWithin', () => {
  it('gives up with the failure code when a request hangs', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    )
    const pending = fetchWithin('https://lite-api.jup.ag/swap/v1/quote', {}, 10_000, 'quote_failed')
    vi.advanceTimersByTime(10_000)
    await expect(pending).rejects.toThrow('quote_failed')
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
})
