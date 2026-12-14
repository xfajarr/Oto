import { describe, expect, it, vi } from 'vitest'
import { aiDigest, chunkText, concatBytes, isAvailable, listVoices, parseVoice, synthesize, ttsCacheUrl, cleanHeadline, recency, spokenName, spokenPct, spokenUsd, breakingMoves, briefText, change1h, isRelevant, rankRelevant, relevantFirst, llmDigest, newestFor, pickProvider, speak, rulesDigest, validateDigest, withinHours, buildBrief, digestPrompt, changePct, downsample, ohlcvToPoints, parseTf, pricesToPoints, toIso, lastFridayClose, usMarketOpen, effectiveMultiplier, parseJupPrices, parseMarkets, parseNews, ogImage, withSources, parseTokenAccounts, topPoolAddress, weekendMove } from '../src/lib'

// Handwritten fixtures matching documented CoinGecko shapes.
const marketsRows = [
  { id: 'nvidia-xstock', current_price: 131.08, image: 'https://img/l.png', market_cap: 5, total_volume: 7, price_change_percentage_24h: -6.8567, sparkline_in_7d: { price: [150, 140, 131.08] } },
  { id: 'broken', current_price: null },
]
const newsRows = [
  { title: 'NVIDIA xStock balance adjustment', url: 'https://x.test/a', image: '', author: 'a', posted_at: '2026-12-01T22:25:00Z', type: 'news', source_name: 'Tree News', related_coin_ids: ['nvidia-xstock'] },
  { title: '', url: 'https://x.test/b' },
]
const FRI = Date.UTC(2026, 11, 4, 21) / 1000 // Fri 4 Dec 2026 16:00 New York (EST) = 21:00 UTC
const H = 3600
// ohlcv rows [ts, o, h, l, c, v], newest first like the API; hour opening at 19:00 closes exactly at the cutoff
const ohlcv = [[FRI + 2 * H, 1, 1, 1, 110, 1], [FRI, 1, 1, 1, 108, 1], [FRI - H, 100, 101, 99, 100, 5], [FRI - 2 * H, 95, 96, 94, 95, 5]]

describe('parsing', () => {
  it('markets skips rows without price', () => {
    const m = parseMarkets(marketsRows)
    expect(Object.keys(m)).toEqual(['nvidia-xstock'])
    expect(m['nvidia-xstock']).toEqual({ priceUsd: 131.08, change24hPct: -6.8567, sparkline: [150, 140, 131.08], logoUrl: 'https://img/l.png', marketCapUsd: 5, volume24hUsd: 7 })
  })
  it('markets keeps a missing 24h change as null, not 0', () => {
    expect(parseMarkets([{ id: 'x', current_price: 1 }]).x.change24hPct).toBeNull()
  })
  it('news maps fields and drops untitled', () => {
    expect(parseNews(newsRows, 'nvidia-xstock')).toEqual([{ id: 'https://x.test/a', assetId: 'nvidia-xstock', title: 'NVIDIA xStock balance adjustment', source: 'Tree News', url: 'https://x.test/a', publishedAt: '2026-12-01T22:25:00Z', imageUrl: null }])
  })
  it('news keeps an https image and drops anything else', () => {
    expect(parseNews([{ ...newsRows[0], image: 'https://img.test/a.jpg' }], null)[0].imageUrl).toBe('https://img.test/a.jpg')
    expect(parseNews([{ ...newsRows[0], image: 'javascript:alert(1)' }], null)[0].imageUrl).toBeNull()
    expect(parseNews([{ ...newsRows[0], image: 'https://img.test/logo.png', source_name: 'Lookonchain' }], null)[0].imageUrl).toBeNull()
  })
  it("digest bullets borrow their first source's outlet and picture", () => {
    const items = parseNews([{ ...newsRows[0], image: 'https://img.test/a.jpg' }], null)
    expect(withSources([{ text: 't', newsIds: ['https://x.test/a'] }], items)[0]).toEqual({ text: 't', newsIds: ['https://x.test/a'], source: 'Tree News', imageUrl: 'https://img.test/a.jpg' })
    expect(withSources([{ text: 't', newsIds: ['nope'] }], items)[0]).toEqual({ text: 't', newsIds: ['nope'] })
  })
  it('og:image in either attribute order, with &amp; decoded', () => {
    expect(ogImage('<meta property="og:image" content="https://a.test/x.jpg?w=1&amp;h=2">')).toBe('https://a.test/x.jpg?w=1&h=2')
    expect(ogImage("<meta content='https://a.test/y.png' name='twitter:image' />")).toBe('https://a.test/y.png')
    expect(ogImage('<meta property="og:title" content="https://a.test/z">')).toBeNull()
    expect(ogImage('<meta property="og:image" content="/relative.jpg">')).toBeNull()
  })
  it('top pool and token accounts', () => {
    expect(topPoolAddress({ data: [{ attributes: { address: 'POOL' } }] })).toBe('POOL')
    expect(topPoolAddress({ data: [] })).toBeNull()
    const acc = (mint: string, ui: number) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { uiAmount: ui } } } } } })
    expect(parseTokenAccounts({ result: { value: [acc('M', 1.5), acc('M', 2), acc('N', 3)] } })).toEqual({ M: 3.5, N: 3 })
  })
})

describe('weekend tape', () => {
  it('finds last Friday 16:00 New York, DST-aware', () => {
    expect(lastFridayClose(new Date('2026-12-07T09:00:00Z'))).toBe(FRI) // Monday
    expect(lastFridayClose(new Date('2026-12-04T22:00:00Z'))).toBe(FRI) // Friday after close
    expect(lastFridayClose(new Date('2026-12-04T20:30:00Z'))).toBe(FRI - 7 * 86400) // Friday before close (EST)
    expect(lastFridayClose(new Date('2026-12-04T21:00:00Z'))).toBe(FRI - 7 * 86400) // exactly at close -> previous
    expect(lastFridayClose(new Date('2026-07-13T09:00:00Z'))).toBe(Date.UTC(2026, 6, 10, 20) / 1000) // summer: EDT -> 20:00 UTC
  })
  it('US market hours', () => {
    expect(usMarketOpen(new Date('2026-12-08T15:00:00Z'))).toBe(true) // Tue 10:00 EST
    expect(usMarketOpen(new Date('2026-12-08T14:00:00Z'))).toBe(false) // Tue 9:00 EST
    expect(usMarketOpen(new Date('2026-12-08T21:30:00Z'))).toBe(false) // after close
    expect(usMarketOpen(new Date('2026-12-05T15:00:00Z'))).toBe(false) // Saturday
  })
  it('effective scaled-UI multiplier', () => {
    const now = new Date('2026-12-10T00:00:00Z')
    expect(effectiveMultiplier({ multiplier: 1.0017, newMultiplier: 1.0028, newMultiplierEffectiveAt: '2026-12-02T01:30:00Z' }, now)).toBe(1.0028)
    expect(effectiveMultiplier({ multiplier: 10, newMultiplier: 11, newMultiplierEffectiveAt: '2027-01-01T00:00:00Z' }, now)).toBe(10)
    expect(effectiveMultiplier(undefined, now)).toBe(1)
    const j = parseJupPrices({ M: { usdPrice: 1, liquidity: 5, stockData: { price: 127.69, updatedAt: 'T' }, scaledUiConfig: { multiplier: 10 } } }, now)
    expect(j.M).toEqual({ multiplier: 10, stockPrice: 127.69, stockUpdatedAt: 'T', liquidity: 5 })
  })
  it('uses the last candle closed by the cutoff', () => {
    const w = weekendMove(ohlcv, FRI, 110, 'a', 'AX')!
    expect(w.fridayCloseUsd).toBe(100)
    expect(w.changePct).toBeCloseTo(10)
  })
  it('null when no candle or too stale', () => {
    expect(weekendMove([[FRI + H, 1, 1, 1, 1, 1]], FRI, 1, 'a', 'AX')).toBeNull()
    expect(weekendMove([[FRI - 100 * H, 1, 1, 1, 1, 1]], FRI, 1, 'a', 'AX')).toBeNull()
  })
})

describe('brief', () => {
  const mkAsset = (id: string, symbol: string, name: string, priceUsd: number, change24hPct: number) =>
    ({ id, symbol, name, m: { priceUsd, change24hPct, sparkline: [], logoUrl: null, marketCapUsd: null, volume24hUsd: null } })
  const nv = mkAsset('nvidia-xstock', 'NVDAx', 'NVIDIA xStock', 131.08, -6.8567)
  const ts = mkAsset('tesla-xstock', 'TSLAx', 'Tesla xStock', 59.5, -10.2386)
  const item = (id: string, assetId: string | null, title: string, at: string, source = 'S') => ({ id, assetId, title, source, url: id, publishedAt: at })
  const own = [item('n1', 'nvidia-xstock', 'NVIDIA xStock balance adjustment', '2026-12-07T22:25:00Z'), item('t1', 'tesla-xstock', 'Tesla recalls cars', '2025-11-19T08:30:00Z')]
  const bullets = [
    { text: 'BUSINESS TIMES SG: Asian stocks drop on AI trade woes; Bitcoin slide', newsIds: ['g1'] },
    { text: 'Fed holds rates at 4.5%', newsIds: ['g2'] }, { text: 'Gold hits $2B volume', newsIds: ['g3'] }]
  const breaking = [{ assetId: 'tesla-xstock', symbol: 'TSLAx', kind: 'move' as const, changePct: -10.2386, windowHours: 24 as const, headline: null }]
  const w = [weekendMove(ohlcv, FRI, 110, 'nvidia-xstock', 'NVDAx')!]
  const MON = new Date('2026-12-07T09:00:00Z'), TUE = new Date('2026-12-08T09:00:00Z')

  it('segment order and exact wording (Tuesday, picks)', () => {
    const b = buildBrief(TUE, [nv, ts], own, [], { picks: true, breaking, bullets })
    expect(b.segments.map(s => s.label)).toEqual(['Intro', 'Breaking', 'Headlines', 'NVDAx', 'TSLAx', 'Outro'])
    expect(b.segments[0].lines).toEqual(["Hi, it's Otto.", "Here's your Oto brief with today's 2 top picks."])
    expect(b.segments[1].lines).toEqual(['Breaking first.', "Tesla's token, TSLAx, is down 10.2 percent in the last 24 hours."])
    expect(b.segments[2].lines).toEqual(['Now the top headlines.', 'One: Asian stocks drop on AI trade woes; Bitcoin slide.', 'Two: Fed holds rates at 4.5 percent.', 'Three: Gold hits 2 billion dollars volume.'])
    // first mention in Breaking -> afterwards just "Tesla"; recency for the old headline
    expect(b.segments[4].lines).toEqual(['Tesla is trading at 59 dollars and 50 cents, down 10.2 percent in the last 24 hours.', 'Latest headline, from November 2025: Tesla recalls cars.'])
    expect(b.segments[3].lines[0]).toBe("Nvidia's token, NVDAx, is trading at about 131 dollars, down 6.9 percent in the last 24 hours.")
    expect(b.segments[3].lines[1]).toBe('Latest headline: Nvidia xStock balance adjustment.')
    expect(b.segments.at(-1)!.lines).toEqual(["That's your brief.", "This isn't financial advice.", 'Stay calm, see you tomorrow.'])
    for (const s of b.segments) for (const l of s.lines) expect(l.split(/\s+/).length).toBeLessThanOrEqual(25)
  })
  it('holdings wording, singular, weekend tape on Monday, none on Wednesday', () => {
    const m = buildBrief(MON, [nv], own, w, { bullets: [], breaking: [] })
    expect(m.date).toBe('2026-12-07')
    expect(m.segments.map(s => s.label)).toEqual(['Intro', 'NVDAx', 'Weekend Tape', 'Outro'])
    expect(m.segments[0].lines[1]).toBe("Here's your Oto brief for your holding.")
    expect(m.segments[2].lines[1]).toBe('Nvidia fell 0.0 percent'.replace('fell 0.0', 'rose 10.0') + ', from about 100 dollars to about 110 dollars.')
    expect(buildBrief(MON, [nv, ts], [], [], {}).segments[0].lines[1]).toBe("Here's your Oto brief for your 2 holdings.")
    expect(buildBrief(new Date('2026-12-09T09:00:00Z'), [nv], own, w).segments.map(s => s.label)).toEqual(['Intro', 'NVDAx', 'Outro'])
  })
  it('unknown 24h change is left out of the spoken line', () => {
    const quiet = { ...nv, m: { ...nv.m, change24hPct: null } }
    expect(buildBrief(MON, [quiet], [], []).segments[1].lines[0]).toBe("Nvidia's token, NVDAx, is trading at about 131 dollars.")
  })
  it('number formatting', () => {
    expect(spokenUsd(133.04)).toBe('about 133 dollars')
    expect(spokenUsd(100)).toBe('about 100 dollars')
    expect(spokenUsd(4.2)).toBe('4 dollars and 20 cents')
    expect(spokenUsd(1)).toBe('1 dollar')
    expect(spokenUsd(1.01)).toBe('1 dollar and 1 cent')
    expect(spokenUsd(0.56)).toBe('56 cents')
    expect(spokenPct(-10.26)).toBe('down 10.3 percent')
    expect(spokenPct(2)).toBe('up 2.0 percent')
    expect(spokenPct(0.01)).toBe('flat')
    expect(spokenName('NVIDIA xStock')).toBe('Nvidia')
    expect(spokenName('SP500 xStock')).toBe('S&P 500')
    expect(spokenName('Ondo US Dollar Yield')).toBe('Ondo US Dollar Yield')
  })
  it('headline cleaning', () => {
    expect(cleanHeadline('BUSINESS TIMES SG: Asian stocks drop on AI trade woes')).toBe('Asian stocks drop on AI trade woes')
    expect(cleanHeadline('CNBC: Stocks rally')).toBe('Stocks rally')
    expect(cleanHeadline('Tree News: Fed holds', 'Tree News')).toBe('Fed holds')
    expect(cleanHeadline('Santiment: crypto traders lose', 'Other')).toBe('Santiment: crypto traders lose')
    expect(cleanHeadline('Announcement on NVIDIA (NVDAON) and NVIDIA xStock (NVDAX) Tokenized Balance Adjustment'))
      .toBe('Announcement on Nvidia and Nvidia xStock Tokenized Balance Adjustment')
    expect(cleanHeadline('Whale deposits 958,968 $SOL ($58M) now \u{1F680} https://x.test/a')).toBe('Whale deposits 958,968 SOL (58 million dollars) now')
    expect(cleanHeadline('USA Rare Earth shares plunged 15% after a $300 million offering')).toBe('USA Rare Earth shares plunged 15 percent after a 300 million dollars offering')
    expect(cleanHeadline('Fed holds at 4.5% & Gold up...')).toBe('Fed holds at 4.5 percent and Gold up')
    expect(cleanHeadline('Huobi HTX Lists Tesla Stock Token TSLAX Perpetual Contract')).toBe('Huobi HTX Lists Tesla Stock Token TSLAx Perpetual Contract')
    expect(cleanHeadline('Traders posting an average loss of...')).toBe('Traders posting an average loss') // truncated tail loses dangling words
    expect(cleanHeadline(Array.from({ length: 30 }, (_, i) => 'w' + i).join(' ')).split(' ')).toHaveLength(20)
  })
  it('recency wording', () => {
    expect(recency('2026-12-07T00:00:00Z', TUE)).toBe('')
    expect(recency('2026-12-01T00:00:00Z', TUE)).toBe(', from last week')
    expect(recency('2026-11-19T00:00:00Z', TUE)).toBe(', from November')
    expect(recency('2025-11-19T00:00:00Z', TUE)).toBe(', from November 2025')
  })
})

describe('chart + timestamps', () => {
  it('validates tf', () => {
    for (const t of ['1D', '1W', '1M', '3M', '1Y', 'ALL']) expect(parseTf(t)).toBe(t)
    for (const t of ['1d', 'toString', '', undefined, '5Y']) expect(parseTf(t)).toBeNull()
  })
  it('market_chart ms -> seconds, drops zero prices', () => {
    expect(pricesToPoints([[1700000000123, 10], [1700000060000, 0], [1700000120000, 12]])).toEqual([{ time: 1700000000, value: 10 }, { time: 1700000120, value: 12 }])
  })
  it('ohlcv fallback sorts oldest first using close', () => {
    expect(ohlcvToPoints([[20, 0, 0, 0, 2, 0], [10, 0, 0, 0, 1, 0]])).toEqual([{ time: 10, value: 1 }, { time: 20, value: 2 }])
  })
  it('downsample caps at 300, keeps first/last; changePct', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ time: i, value: 100 + i }))
    const d = downsample(pts)
    expect(d).toHaveLength(300)
    expect(d[0]).toEqual(pts[0]); expect(d[299]).toEqual(pts[999])
    expect(downsample(pts.slice(0, 50))).toHaveLength(50)
    expect(changePct([{ time: 0, value: 100 }, { time: 1, value: 110 }])).toBeCloseTo(10)
    expect(changePct([])).toBe(0)
  })
  it('toIso handles ISO, unix seconds, unix ms, garbage', () => {
    expect(toIso('2026-12-01T22:25:00Z')).toBe('2026-12-01T22:25:00Z')
    expect(toIso(1796163900)).toBe('2026-12-01T22:25:00Z')
    expect(toIso(1796163900000)).toBe('2026-12-01T22:25:00Z')
    expect(toIso(undefined)).toBe('')
  })
})

describe('breaking', () => {
  const day = (...v: number[]) => v.map((value, i) => ({ time: i * 1800, value })) // 30-min spacing
  it('1h move >= 3% triggers; 24h >= 7% triggers; sorted, max 3', () => {
    const rows = [
      { assetId: 'flat', symbol: 'F', change24hPct: 1, day: day(100, 100, 100, 100) },
      { assetId: 'h1', symbol: 'H', change24hPct: 1, day: day(100, 100, 100, 96) }, // last vs 1h earlier (100 -> 96) = -4%
      { assetId: 'd24', symbol: 'D', change24hPct: -7.5, day: day(100, 100, 100, 100) },
      { assetId: 'both', symbol: 'B', change24hPct: 8, day: day(100, 100, 100, 105) }, // 1h +5% beats 24h +8%? no: 8 > 5
      { assetId: 'x', symbol: 'X', change24hPct: 9.9, day: [] },
    ]
    const b = breakingMoves(rows)
    expect(b.map(x => x.assetId)).toEqual(['x', 'both', 'd24'])
    expect(b[1]).toMatchObject({ changePct: 8, windowHours: 24, kind: 'move', headline: null })
    expect(breakingMoves(rows.slice(0, 2))[0]).toMatchObject({ assetId: 'h1', windowHours: 1 })
    expect(breakingMoves(rows.slice(0, 2))[0].changePct).toBeCloseTo(-4)
  })
  it('change1h needs >=1h of history; just under thresholds do not trigger', () => {
    expect(change1h([{ time: 0, value: 1 }, { time: 600, value: 2 }])).toBeNull()
    expect(breakingMoves([{ assetId: 'a', symbol: 'A', change24hPct: 6.9, day: day(100, 100, 100, 102.9) }])).toEqual([])
  })
  it('newest headline within 24h', () => {
    const now = new Date('2026-12-08T12:00:00Z')
    const n = [
      { id: '1', assetId: 'a', title: 't1', source: '', url: '1', publishedAt: '2026-12-08T10:00:00Z' },
      { id: '2', assetId: 'a', title: 't2', source: '', url: '2', publishedAt: '2026-12-08T11:00:00Z' },
      { id: '3', assetId: 'a', title: 't3', source: '', url: '3', publishedAt: '2026-12-06T11:00:00Z' },
    ]
    const w = withinHours(n, now)
    expect(w).toHaveLength(2)
    expect(newestFor(w, 'a')?.id).toBe('2')
    expect(newestFor(w, 'zzz')).toBeNull()
  })
})

describe('digest', () => {
  const mk = (id: string, assetId: string | null, title: string, at: string) => ({ id, assetId, title, source: 'S', url: id, publishedAt: at })
  const news = [
    mk('a1', 'nv', 'Nvidia surges 5% on chip demand', '2026-12-08T10:00:00Z'),
    mk('a2', 'nv', 'Nvidia second story', '2026-12-08T09:00:00Z'),
    mk('g1', null, 'Fed holds rates steady', '2026-12-08T08:00:00Z'),
    mk('t1', 'ts', 'Tesla recalls cars', '2026-12-08T07:00:00Z'),
  ]
  it('rules: one per asset first, newest first, max 3', () => {
    expect(rulesDigest(news).map(b => b.newsIds[0])).toEqual(['a1', 'g1', 't1'])
    expect(rulesDigest([])).toEqual([])
  })
  it('validateDigest accepts good output, rejects unknown ids / long / invented numbers / bad shape', () => {
    const ok = { bullets: [{ text: 'Nvidia rose 5% on chip demand.', newsIds: ['a1'] }] }
    expect(validateDigest(ok, news, [])).toEqual(ok.bullets)
    expect(validateDigest({ bullets: [{ text: 'x', newsIds: ['nope'] }] }, news, [])).toBeNull()
    expect(validateDigest({ bullets: [{ text: 'x', newsIds: [] }] }, news, [])).toBeNull()
    expect(validateDigest({ bullets: [{ text: 'Nvidia rose 12% today', newsIds: ['a1'] }] }, news, [])).toBeNull()
    expect(validateDigest({ bullets: [{ text: Array(21).fill('w').join(' '), newsIds: ['a1'] }] }, news, [])).toBeNull()
    expect(validateDigest({ nope: 1 }, news, [])).toBeNull()
  })
  const reply = (bullets: unknown) => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ bullets }) } }] }) })
  const good = [{ text: 'Nvidia rose 5% on chip demand.', newsIds: ['a1'] }]
  it('pickProvider: DeepInfra first, OpenAI second, none -> null; env overrides', () => {
    expect(pickProvider({})).toBeNull()
    expect(pickProvider({ OPENAI_API_KEY: 'o' })).toMatchObject({ name: 'openai', chatModel: 'gpt-4o-mini', ttsModel: 'gpt-4o-mini-tts', voice: 'coral' })
    expect(pickProvider({ OPENAI_API_KEY: 'o', DEEPINFRA_API_KEY: 'd' })).toMatchObject({ name: 'deepinfra', ttsModel: 'hexgrad/Kokoro-82M', voice: 'af_heart', chatModel: 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo' })
    expect(pickProvider({ DEEPINFRA_API_KEY: 'd', KOKORO_VOICE: 'af_bella', SUMMARY_MODEL: 'x/y' })).toMatchObject({ voice: 'af_bella', chatModel: 'x/y' })
  })
  for (const [name, env, base] of [['deepinfra', { DEEPINFRA_API_KEY: 'k' }, 'https://api.deepinfra.com/v1/openai'], ['openai', { OPENAI_API_KEY: 'k' }, 'https://api.openai.com/v1']] as const) {
    it(`llmDigest via ${name}: prompt holds only the supplied headlines; valid output used`, async () => {
      const f = vi.fn().mockResolvedValue(reply(good))
      expect(await llmDigest(news, ['NVDAx: $131.08, -6.9% in 24h'], pickProvider(env)!, f as any)).toEqual(good)
      const [url, init] = f.mock.calls[0]
      const body = JSON.parse(init.body)
      expect(url).toBe(base + '/chat/completions')
      expect(init.headers.authorization).toBe('Bearer k')
      expect(body.response_format).toEqual({ type: 'json_object' })
      for (const n of news) expect(body.messages[1].content).toContain(n.title)
      expect(body.messages[1].content).not.toContain('Bitcoin')
      expect(body.messages[0].content).toContain('Do NOT add facts')
    })
    it(`speak via ${name}: POST /audio/speech mp3`, async () => {
      const f = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })
      expect((await speak('Hello', pickProvider(env)!, f as any))?.byteLength).toBe(4)
      const [url, init] = f.mock.calls[0]
      const body = JSON.parse(init.body)
      expect(url).toBe(base + '/audio/speech')
      expect(body).toMatchObject({ input: 'Hello', response_format: 'mp3' })
      expect('instructions' in body).toBe(name === 'openai')
      expect(body.model).toBe(name === 'openai' ? 'gpt-4o-mini-tts' : 'hexgrad/Kokoro-82M')
      expect(await speak('Hello', pickProvider(env)!, vi.fn().mockResolvedValue({ ok: false }) as any)).toBeNull()
    })
  }
  it('llmDigest falls back (null) on invalid id, http error, bad json, thrown fetch', async () => {
    const p = pickProvider({ DEEPINFRA_API_KEY: 'k' })!
    const run = (f: any) => llmDigest(news, [], p, f)
    expect(await run(vi.fn().mockResolvedValue(reply([{ text: 'x', newsIds: ['ghost'] }])))).toBeNull()
    expect(await run(vi.fn().mockResolvedValue({ ok: false }))).toBeNull()
    expect(await run(vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: 'not json' } }] }) }))).toBeNull()
    expect(await run(vi.fn().mockRejectedValue(new Error('net')))).toBeNull()
  })
  it('relevance: keywords match, crypto-only does not; ranking tops up only below 3', () => {
    const g = (id: string, title: string, at: string) => mk(id, null, title, at)
    expect(isRelevant(g('1', 'Nvidia earnings beat estimates', 'x'))).toBe(true)
    expect(isRelevant(g('2', 'Fed signals rate cut as inflation cools', 'x'))).toBe(true)
    expect(isRelevant(g('3', 'Ondo launches tokenized Treasuries on Solana', 'x'))).toBe(true)
    expect(isRelevant(g('4', '$2B of Old Bitcoin Moves, but Only 9.7% Reaches Exchanges', 'x'))).toBe(false)
    expect(isRelevant(g('5', 'KuCoin Has Temporarily Closed Deposits of Telcoin (TEL)', 'x'))).toBe(false)
    expect(isRelevant(mk('6', 'nvidia-xstock', 'anything', 'x'))).toBe(true)
    const pool = [g('c1', 'Bitcoin whales move coins', '2026-12-08T11:00:00Z'), g('r1', 'Wall Street rallies on Fed hopes', '2026-12-08T05:00:00Z'),
      g('r2', 'Gold hits record', '2026-12-08T06:00:00Z'), g('r3', 'Tesla stock slides', '2026-12-08T04:00:00Z'), g('c2', 'Solana NFT sales', '2026-12-08T10:00:00Z')]
    expect(rankRelevant(pool).map(n => n.id)).toEqual(['r2', 'r1', 'r3']) // 3 relevant -> no generic items
    expect(rankRelevant(pool.slice(0, 3)).map(n => n.id)).toEqual(['r2', 'r1', 'c1']) // 2 relevant -> top up with newest generic
  })
  it('relevantFirst keeps the whole feed, stock items first, order kept within each group', () => {
    const g = (id: string, title: string) => mk(id, null, title, 'x')
    const feed = [g('c1', 'Bitcoin whales move coins'), g('r1', 'Tesla stock slides'), g('c2', 'Solana NFT sales'), g('r2', 'Gold hits record')]
    expect(relevantFirst(feed).map(n => n.id)).toEqual(['r1', 'r2', 'c1', 'c2'])
  })
  it('LLM prompt names the audience and still forbids new facts', () => {
    const sys = digestPrompt(news, []).system
    expect(sys).toContain('tokenized US stocks, gold and T-bills')
    expect(sys).toContain('Do NOT add facts')
  })
  it('briefText joins lines and caps at 4096', () => {
    expect(briefText([{ label: 'a', assetId: null, lines: ['One.', 'Two.'] }, { label: 'b', assetId: null, lines: ['Three.'] }])).toBe('One. Two.\n\nThree.')
    const long = Array.from({ length: 200 }, () => ({ label: 'x', assetId: null, lines: ['y'.repeat(60)] }))
    expect(briefText(long).length).toBeLessThanOrEqual(4096)
  })
})

describe('voices', () => {
  const ai = (impl?: any): any => ({ run: vi.fn(impl ?? (async () => new Response(new Uint8Array([1, 2, 3])).body)) })
  it('availability follows configured providers; device always available', () => {
    const none = Object.fromEntries(listVoices({}).voices.map(v => [v.id, v.available]))
    expect(none).toEqual({ 'aura2:iris': false, 'aura2:hermes': false, 'aura2:thalia': false, 'kokoro:af_heart': false, 'kokoro:am_echo': false, device: true })
    const withAi = Object.fromEntries(listVoices({ AI: ai() }).voices.map(v => [v.id, v.available]))
    expect(withAi['aura2:thalia']).toBe(true); expect(withAi['kokoro:af_heart']).toBe(false)
    expect(listVoices({ AI: ai(), DEEPINFRA_API_KEY: 'k' }).voices.every(v => v.available)).toBe(true)
    expect(listVoices({}).defaultId).toBe('aura2:iris')
    expect(listVoices({}).voices.map(v => v.id)[0]).toBe('aura2:iris')
  })
  it('voice id parsing: default, known, unknown', () => {
    expect(parseVoice(undefined)?.id).toBe('aura2:iris')
    expect(parseVoice('kokoro:am_echo')).toMatchObject({ provider: 'deepinfra', speaker: 'am_echo' })
    expect(parseVoice('aura2:hermes')).toMatchObject({ provider: 'workers-ai', speaker: 'hermes' })
    expect(parseVoice('aura2:nope')).toBeNull()
    expect(parseVoice('toString')).toBeNull()
    expect(isAvailable(parseVoice('device')!, {})).toBe(true)
  })
  it('cache key depends on voice and text', async () => {
    const a = await ttsCacheUrl('aura2:iris', 'hello'), b = await ttsCacheUrl('aura2:hermes', 'hello'), c = await ttsCacheUrl('aura2:iris', 'hello!')
    expect(new Set([a, b, c]).size).toBe(3)
    expect(await ttsCacheUrl('aura2:iris', 'hello')).toBe(a)
  })
  it('chunking: single chunk when short, packs segments, never exceeds max, loses no words', () => {
    expect(chunkText('a b\n\nc d')).toEqual(['a b\n\nc d'])
    const seg = (n: number) => Array.from({ length: n }, (_, i) => `Sentence number ${i}.`).join(' ')
    const text = [seg(40), seg(40), seg(40)].join('\n\n') // ~750 chars each
    const ch = chunkText(text, 1900)
    expect(ch.length).toBe(2); ch.forEach(c => expect(c.length).toBeLessThanOrEqual(1900))
    const huge = seg(400) // one oversize segment gets split on sentences
    const hc = chunkText(huge, 500)
    hc.forEach(c => expect(c.length).toBeLessThanOrEqual(500))
    expect(hc.join(' ').split(/\s+/)).toEqual(huge.split(/\s+/))
  })
  it('synthesize via Workers AI: one call per chunk, bytes concatenated; no call when unavailable', async () => {
    const a = ai()
    const out = await synthesize(parseVoice('aura2:iris')!, 'hi there', { AI: a })
    expect(new Uint8Array(out!)).toEqual(new Uint8Array([1, 2, 3]))
    expect(a.run).toHaveBeenCalledTimes(1)
    expect(a.run).toHaveBeenCalledWith('@cf/deepgram/aura-2-en', { text: 'hi there', speaker: 'iris', encoding: 'mp3' })
    const long = Array.from({ length: 3 }, () => 'x'.repeat(1500)).join('\n\n')
    const a2 = ai(); await synthesize(parseVoice('aura2:hermes')!, long, { AI: a2 })
    expect(a2.run).toHaveBeenCalledTimes(3)
    expect(new Uint8Array(concatBytes([new Uint8Array([1]).buffer, new Uint8Array([2, 3]).buffer]))).toEqual(new Uint8Array([1, 2, 3]))
    expect(await synthesize(parseVoice('aura2:iris')!, 'x', {})).toBeNull()
    expect(await synthesize(parseVoice('kokoro:af_heart')!, 'x', { AI: a })).toBeNull()
    expect(await synthesize(parseVoice('aura2:iris')!, 'x', { AI: ai(async () => { throw new Error('quota') }) })).toBeNull()
  })
  it('synthesize via Kokoro uses the voice speaker on DeepInfra', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(2) })
    expect((await synthesize(parseVoice('kokoro:am_echo')!, 'hi', { DEEPINFRA_API_KEY: 'k' }, f as any))?.byteLength).toBe(2)
    expect(JSON.parse(f.mock.calls[0][1].body)).toMatchObject({ model: 'hexgrad/Kokoro-82M', voice: 'am_echo', response_format: 'mp3' })
  })
  it('aiDigest: JSON mode request, validated output, falls back on bad output', async () => {
    const news = [{ id: 'a1', assetId: null, title: 'Fed holds rates', source: 'S', url: 'a1', publishedAt: '2026-12-08T10:00:00Z' }]
    const good = { bullets: [{ text: 'Fed holds rates.', newsIds: ['a1'] }] }
    const a = ai(async () => ({ response: good }))
    expect(await aiDigest(news, [], a)).toEqual(good.bullets)
    expect(a.run.mock.calls[0][0]).toBe('@cf/meta/llama-4-scout-17b-16e-instruct')
    expect(a.run.mock.calls[0][1].response_format.type).toBe('json_schema')
    expect(await aiDigest(news, [], ai(async () => ({ response: JSON.stringify(good) })))).toEqual(good.bullets)
    expect(await aiDigest(news, [], ai(async () => ({ response: { bullets: [{ text: 'x', newsIds: ['ghost'] }] } })))).toBeNull()
    expect(await aiDigest(news, [], ai(async () => { throw new Error('JSON Mode couldn\'t be met') }))).toBeNull()
  })
})

import { callMessages, cleanReply } from '../src/lib'
describe('call mode', () => {
  it('keeps decimals, caps at 3 sentences, strips markdown', () => {
    expect(cleanReply('**NVDAx** is down 0.1 percent. Two. Three! Four?')).toBe('NVDAx is down 0.1 percent. Two. Three!')
  })
  it('caps length at 400 chars', () => {
    expect(cleanReply('word '.repeat(200)).length).toBeLessThanOrEqual(400)
  })
  it('grounds in context, keeps the last 6 turns, maps otto to assistant', () => {
    const h = Array.from({ length: 8 }, (_, i) => ({ role: i % 2 ? 'otto' : 'user', text: 't' + i }) as const)
    const m = callMessages('CTX', h, 'q?')
    expect(m[0].content).toContain('CTX')
    expect(m[0].content).toMatch(/never tell the user to buy, sell or hold/i)
    // The app's own suggestion "What is a tokenized stock?" must get an answer even on a quiet news day.
    expect(m[0].content).toMatch(/tokenized stock .* follows a real company's share price/i)
    expect(m).toHaveLength(8)
    expect(m[1]).toEqual({ role: 'user', content: 't2' })
    expect(m[2].role).toBe('assistant')
    expect(m.at(-1)).toEqual({ role: 'user', content: 'q?' })
  })
})

import { CURATED, mergeUniverse, xSymbol } from '../src/assets'
describe('xStocks universe', () => {
  it('formats xStock symbols', () => {
    expect(xSymbol('nvdax')).toBe('NVDAx')
    expect(xSymbol('usdy')).toBe('USDY')
  })
  it('adds every Solana xStock, keeps curated entries and skips coins without a Solana mint', () => {
    const u = mergeUniverse(
      CURATED,
      [
        { id: 'nvidia-xstock', symbol: 'nvdax', name: 'NVIDIA xStock' },
        { id: 'coinbase-xstock', symbol: 'coinx', name: 'Coinbase xStock' },
        { id: 'vanguard-xstock', symbol: 'vtix', name: 'Vanguard Total Market ETF xStock' },
        { id: 'eth-only-xstock', symbol: 'ethx', name: 'Eth only xStock' },
        { id: 'gs-xstock', symbol: 'gsx', name: 'Goldman Sachs xStock' },
        { id: 'fake-xstock', symbol: 'fakex', name: 'Not Backed xStock' },
        { id: 'nodec-xstock', symbol: 'nodecx', name: 'No Decimals xStock' },
      ],
      [
        { id: 'coinbase-xstock', platforms: { solana: 'XsCoin' } },
        { id: 'vanguard-xstock', platforms: { solana: 'XsVti' } },
        { id: 'eth-only-xstock', platforms: { ethereum: '0xabc' } },
        { id: 'gs-xstock', platforms: { solana: 'XsGs' } },
        { id: 'fake-xstock', platforms: { solana: 'FakeMint' } },
        { id: 'nodec-xstock', platforms: { solana: 'XsNoDecimals' } },
      ],
      { XsCoin: 8, XsVti: 8, XsGs: 6, FakeMint: 8 },
    )
    expect(u).toHaveLength(CURATED.length + 3)
    expect(u.find(a => a.id === 'gs-xstock')?.decimals).toBe(6)
    expect(u.find(a => a.id === 'gs-xstock')?.kind).toBe('stock')
    expect(u.find(a => a.id === 'nvidia-xstock')?.blurb).toBe('AI chips')
    expect(u.find(a => a.id === 'coinbase-xstock')).toMatchObject({ symbol: 'COINx', mint: 'XsCoin', kind: 'stock', decimals: 8 })
    expect(u.find(a => a.id === 'vanguard-xstock')?.kind).toBe('etf')
    expect(u.some(a => a.id === 'eth-only-xstock')).toBe(false)
    expect(u.some(a => a.id === 'fake-xstock')).toBe(false) // not a Backed (Xs) mint
    expect(u.some(a => a.id === 'nodec-xstock')).toBe(false) // decimals unknown
  })
})
