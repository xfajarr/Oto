import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CURATED } from '../src/assets'
import { balanceWeek, changeFromLine, companyAbout, briefKey, lineAt, liveSlot, MAX_IDS, mergeTold, newsLine, normalizeIds, parseTrade, trustedOnchain, ttsCacheUrl } from '../src/lib'
import worker from '../src/index'

describe('request bounds', () => {
  const known = CURATED.map(a => a.id)
  it('keeps known ids only, deduped and sorted', () => {
    expect(normalizeIds(' tesla-xstock,nope,apple-xstock,tesla-xstock,', known)).toEqual(['apple-xstock', 'tesla-xstock'])
    expect(normalizeIds(undefined, known)).toEqual([])
    expect(normalizeIds('nope,,', known)).toEqual([])
  })
  it('caps the list', () => {
    expect(normalizeIds(known.join(','), known)).toHaveLength(MAX_IDS)
    expect(normalizeIds(known.join(','), known, 3)).toEqual([...known].sort().slice(0, 3))
  })
  it('builds one cache key per normalized set, whatever the query order', () => {
    const a = normalizeIds('tesla-xstock,apple-xstock', known), b = normalizeIds('apple-xstock,junk,tesla-xstock,apple-xstock', known)
    expect(briefKey(a, 7)).toBe(briefKey(b, 7))
    expect(briefKey(a, 7)).toBe('brief3:apple-xstock,tesla-xstock:7')
    expect(briefKey([], 7)).not.toBe(briefKey(a, 7))
  })
  it('voices only the current or previous hour, and only real lines', () => {
    expect(liveSlot(100, 100)).toBe(true)
    expect(liveSlot(99, 100)).toBe(true)
    expect(liveSlot(98, 100)).toBe(false)
    expect(liveSlot(101, 100)).toBe(false)
    expect(liveSlot(NaN, 100)).toBe(false)
    const segs = [{ label: 'a', assetId: null, lines: ['One.', 'Two.'] }, { label: 'b', assetId: null, lines: ['Three.'] }]
    expect(lineAt(segs, 0)).toBe('One.')
    expect(lineAt(segs, 2)).toBe('Three.')
    expect(lineAt(segs, 3)).toBeNull()
    expect(lineAt(segs, -1)).toBeNull()
    expect(lineAt(segs, 1.5)).toBeNull()
    expect(lineAt(segs, NaN)).toBeNull()
  })
})

describe('parseTrade', () => {
  // The shape of a real gasless buy: 2 USDC for 0.0157 ANTx (balances trimmed to the ones that matter).
  const buy = {"blockTime":1797268019,"meta":{"err":null,"preTokenBalances":[{"accountIndex":5,"owner":"7GyhUnKw2NAjTv9NmpAT3H6VXg7cFHzKA3TFnpiXEAFC","mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","uiTokenAmount":{"uiAmountString":"443.103191"}},{"accountIndex":6,"owner":"BSo2LX7cd3o8kw1mYG7wpjPY2sBq12xTyooc2kAmM3VT","mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","uiTokenAmount":{"uiAmountString":"2"}}],"postTokenBalances":[{"accountIndex":4,"owner":"BSo2LX7cd3o8kw1mYG7wpjPY2sBq12xTyooc2kAmM3VT","mint":"XsYzw7Anthropic","uiTokenAmount":{"uiAmountString":"0.01571744"}},{"accountIndex":5,"owner":"7GyhUnKw2NAjTv9NmpAT3H6VXg7cFHzKA3TFnpiXEAFC","mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","uiTokenAmount":{"uiAmountString":"445.103191"}},{"accountIndex":6,"owner":"BSo2LX7cd3o8kw1mYG7wpjPY2sBq12xTyooc2kAmM3VT","mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","uiTokenAmount":{"uiAmountString":"0"}}]},"transaction":{"signatures":["4eyFM5"]}}
  const wallet = 'BSo2LX7cd3o8kw1mYG7wpjPY2sBq12xTyooc2kAmM3VT'
  const assets = new Map([['XsYzw7Anthropic', { id: 'anthropic-xstock', symbol: 'ANTx', name: 'Anthropic xStock' }]])
  it('reads a buy from the wallet\'s own balances', () => {
    expect(parseTrade(buy, wallet, assets)).toEqual({ type: 'buy', assetId: 'anthropic-xstock', symbol: 'ANTx', name: 'Anthropic xStock', amount: 0.01571744, usd: 2, signature: '4eyFM5', at: 1797268019000 })
  })
  it('reads the reverse as a sale, and ignores other wallets, failures and unknown tokens', () => {
    const swap = (rows: any[]) => rows.map((r) => ({ ...r }))
    const sale = { ...buy, meta: { ...buy.meta, preTokenBalances: swap(buy.meta.postTokenBalances), postTokenBalances: swap(buy.meta.preTokenBalances) } }
    expect(parseTrade(sale, wallet, assets)).toMatchObject({ type: 'sell', usd: 2 })
    expect(parseTrade(buy, '7GyhUnKw2NAjTv9NmpAT3H6VXg7cFHzKA3TFnpiXEAFC', assets)).toBeNull()
    expect(parseTrade({ ...buy, meta: { ...buy.meta, err: { InstructionError: [0, 'x'] } } }, wallet, assets)).toBeNull()
    expect(parseTrade(buy, wallet, new Map())).toBeNull()
  })
})

describe('companyAbout', () => {
  const p = { name: 'router', key: 'k', base: 'https://x', chatModel: 'm', ttsModel: '', voice: '' } as any
  const reply = (content: string) => (async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }))) as any
  it('keeps a plain description and drops unknown or advice-like answers', async () => {
    const ok = 'Riot Platforms mines bitcoin in large data centers in the United States. It also builds and runs the power systems those centers use.'
    expect(await companyAbout('Riot Platforms xStock', 'RIOTx', 'stock', p, reply(ok))).toBe(ok)
    expect(await companyAbout('X xStock', 'Xx', 'stock', p, reply('UNKNOWN'))).toBeNull()
    expect(await companyAbout('X xStock', 'Xx', 'stock', p, reply('X makes chips for phones and cars. Many people think you should buy it now.'))).toBeNull()
  })
})

describe('changeFromLine', () => {
  it('compares with the point a day back, or the oldest for a young token, and gives up with one point', () => {
    const week = Array.from({ length: 30 }, (_, i) => 100 + i) // hourly, 129 now
    expect(changeFromLine(110, week)).toBeCloseTo((110 / 105 - 1) * 100) // 24 h back is week[5] = 105
    expect(changeFromLine(12, [10, 11])).toBeCloseTo(20)
    expect(changeFromLine(12, [10])).toBeNull()
  })
})

describe('balanceWeek', () => {
  const H = 3_600_000
  const now = 100 * H
  it('is cash before a buy and the holding at each hour\'s price after it', () => {
    // Held 0.016 ANTx now, bought for $2 two hours ago, no USDC left; ANTx was 120, 125, 130 at the last three hours.
    const week = balanceWeek(now, { usdc: 0, holdings: { ant: 0.016 } }, [{ type: 'buy', assetId: 'ant', amount: 0.016, usd: 2, at: now - 1.5 * H }], { ant: [120, 125, 130] })
    expect(week.start).toBe(now - 2 * H)
    expect(week.points).toEqual([2, 0.016 * 125, 0.016 * 130])
  })
  it('puts sold tokens back before the sale, and is empty with nothing priced', () => {
    const week = balanceWeek(now, { usdc: 5, holdings: {} }, [{ type: 'sell', assetId: 'x', amount: 1, usd: 5, at: now - 0.5 * H }], { x: [4, 5] })
    expect(week.points).toEqual([4, 5]) // one token at $4 an hour ago, $5 cash now
    expect(balanceWeek(now, { usdc: 5, holdings: {} }, [], {}).points).toEqual([])
  })
})

describe('trustedOnchain', () => {
  it('divides by the multiplier and trusts only deep pools that agree with the aggregate', () => {
    expect(trustedOnchain(200, 2, 300_000, 101)).toBe(100)
    expect(trustedOnchain(200, 2, 100_000, 100)).toBeNull() // shallow pools
    expect(trustedOnchain(200, 2, 300_000, 90)).toBeNull() // 11% off the aggregate
    expect(trustedOnchain(200, 2, 300_000, undefined)).toBeNull()
    expect(trustedOnchain(0, 1, 300_000, 100)).toBeNull()
  })
})

describe('routes', () => {
  const NOW = Date.UTC(2026, 11, 11, 9, 30)
  const slot = Math.floor(NOW / 3600_000)
  const defaultBrief = { date: '2026-12-11', slot, segments: [{ label: 'Intro', assetId: null, lines: ["Hi, it's Otto.", 'Default line.'] }] }
  const nvBrief = { date: '2026-12-11', slot, segments: [{ label: 'NVDAx', assetId: 'nvidia-xstock', lines: ['Nvidia line.'] }] }
  const cacheReq = (key: string) => 'https://cache.oto.local/' + encodeURIComponent(key)
  let cache: Map<string, string>
  let kv: Map<string, string>
  let spoken: string[]
  let aiAllowed: boolean

  const env = () => ({
    COINGECKO_API_KEY: 'k',
    AI: { run: async (_m: string, i: { text: string }) => { spoken.push(i.text); return { audio: btoa('mp3:' + i.text) } } },
    RL_API: { limit: async () => ({ success: true }) },
    RL_AI: { limit: async () => ({ success: aiAllowed }) },
    OTO_KV: {
      get: async (k: string, t: string) => kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)!) : new TextEncoder().encode(kv.get(k)!).buffer) : null,
      put: async (k: string, v: string) => { kv.set(k, typeof v === 'string' ? v : 'bin') },
      delete: async (k: string) => { kv.delete(k) },
    },
  })
  const get = (path: string) => worker.fetch(new Request('https://oto.test' + path), env() as any, { waitUntil() {}, passThroughOnException() {} } as any)

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    cache = new Map([[cacheReq(briefKey(['nvidia-xstock'], slot)), JSON.stringify(nvBrief)]])
    kv = new Map([['universe:v4', JSON.stringify({ at: NOW, assets: CURATED })], [briefKey([], slot), JSON.stringify(defaultBrief)]])
    spoken = []
    aiAllowed = true
    ;(globalThis as any).caches = { default: {
      match: async (r: Request) => cache.has(r.url) ? new Response(cache.get(r.url)) : undefined,
      put: async (r: Request, res: Response) => { cache.set(r.url, await res.text()) },
    } }
  })
  afterAll(() => vi.useRealTimers())

  it('voices line i of the cached default brief', async () => {
    const r = await get(`/v1/brief/line?slot=${slot}&i=1&voice=aura2:iris`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('audio/mpeg')
    expect(spoken).toEqual(['Default line.'])
  })
  it('rejects lines out of range and hours that are not current or previous', async () => {
    for (const q of [`slot=${slot}&i=2`, `slot=${slot}&i=-1`, `slot=${slot}&i=x`, `slot=${slot - 2}&i=0`, `slot=${slot + 1}&i=0`, 'i=0'])
      expect((await get(`/v1/brief/line?${q}&voice=aura2:iris`)).status).toBe(404)
    expect(spoken).toEqual([])
  })
  it('never rebuilds a past hour', async () => {
    const r = await get(`/v1/brief/line?slot=${slot - 1}&i=0&voice=aura2:iris`)
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({ error: 'brief_expired' })
  })
  it('normalizes ids to find the same brief', async () => {
    const r = await get(`/v1/brief/line?ids=junk,nvidia-xstock,nvidia-xstock&slot=${slot}&i=0&voice=aura2:iris`)
    expect(r.status).toBe(200)
    expect(spoken).toEqual(['Nvidia line.'])
  })
  it('synthesizes only within the AI limit; cached clips still play', async () => {
    aiAllowed = false
    expect((await get(`/v1/brief/line?slot=${slot}&i=0&voice=aura2:iris`)).status).toBe(429)
    cache.set(await ttsCacheUrl('aura2:iris', "Hi, it's Otto."), 'mp3')
    expect((await get(`/v1/brief/line?slot=${slot}&i=0&voice=aura2:iris`)).status).toBe(200)
    expect(spoken).toEqual([])
  })
  it('voices a headline the server has, by its id, and nothing else', async () => {
    const story = { id: 'https://news.test/a', assetId: 'nvidia-xstock', title: 'Nvidia ships a chip', source: 'Wire', url: 'https://news.test/a', publishedAt: new Date(NOW - 3600_000).toISOString() }
    cache.set(cacheReq('news2:nvidia-xstock'), JSON.stringify([story]))
    const r = await get(`/v1/news/line?ids=nvidia-xstock&id=${encodeURIComponent(story.id)}&voice=aura2:iris`)
    expect(r.status).toBe(200)
    expect(spoken).toEqual(['Nvidia ships a chip. From Wire.'])
    for (const q of ['id=https%3A%2F%2Fnews.test%2Fother', 'id=', 'text=Say%20anything'])
      expect((await get(`/v1/news/line?ids=nvidia-xstock&${q}&voice=aura2:iris`)).status).toBe(404)
    expect(spoken).toHaveLength(1)
  })
  it("voices a story from the last day's list after it drops off the live one", async () => {
    cache.set(cacheReq('news2:nvidia-xstock'), JSON.stringify([]))
    cache.set(cacheReq('news2:*'), JSON.stringify([]))
    cache.set('https://cache.oto.local/told1', JSON.stringify({ 'https://news.test/old': { title: 'Old story', source: 'Wire', at: NOW } }))
    expect((await get(`/v1/news/line?ids=nvidia-xstock&id=${encodeURIComponent('https://news.test/old')}&voice=aura2:iris`)).status).toBe(200)
    expect(spoken).toEqual(['Old story. From Wire.'])
  })
  it("keeps the last day's headlines, newest first, up to the cap", () => {
    const n = (id: string) => ({ id, assetId: null, title: id, source: 'W', url: id, publishedAt: '' })
    const day = 86400_000
    const old = { gone: { title: 'gone', source: 'W', at: NOW - day }, kept: { title: 'kept', source: 'W', at: NOW - 1000 } }
    expect(Object.keys(mergeTold(old, [n('new')], NOW))).toEqual(['new', 'kept'])
    expect(Object.keys(mergeTold(old, [n('a'), n('b')], NOW, day, 2))).toEqual(['a', 'b'])
  })
  it('serves news the cron stored instead of calling CoinGecko', async () => {
    const story = { id: 'https://news.test/s', assetId: null, title: 'Stored story', source: 'Wire', url: 'https://news.test/s', publishedAt: new Date(NOW).toISOString() }
    kv.set('news:v1', JSON.stringify({ at: NOW - 60_000, general: [story], assets: {} }))
    const fetch = vi.spyOn(globalThis, 'fetch')
    const r = await get('/v1/news')
    expect(r.status).toBe(200)
    expect(((await r.json()) as any).items.map((n: any) => n.title)).toEqual(['Stored story'])
    expect(fetch).not.toHaveBeenCalled()
    fetch.mockRestore()
  })
  it('the news round reuses last round\'s pictures instead of fetching the article again', async () => {
    const row = { title: 'Same story', url: 'https://news.test/same', source_name: 'Wire', posted_at: NOW / 1000 }
    kv.set('news:v1', JSON.stringify({ at: NOW - 900_000, general: [{ id: row.url, assetId: null, title: row.title, source: 'Wire', url: row.url, publishedAt: '', imageUrl: 'https://img.test/a.png' }], assets: {} }))
    const urls: string[] = []
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (u: any) => {
      urls.push(String(u))
      return Response.json(String(u).includes('/news') ? [row] : {})
    })
    const when = Date.UTC(2026, 11, 11, 9, 7)
    await (worker as any).scheduled({ scheduledTime: when }, env(), { waitUntil() {} })
    const stored = JSON.parse(kv.get('news:v1')!)
    expect(stored.general[0].imageUrl).toBe('https://img.test/a.png')
    expect(urls.some(u => u.startsWith('https://news.test/'))).toBe(false)
    fetch.mockRestore()
  })
  it('reads a headline as a sentence with its outlet', () => {
    const n = { id: 'x', assetId: null, title: ' Gold hits a record… ', source: 'Wire', url: 'x', publishedAt: '' }
    expect(newsLine(n)).toBe('Gold hits a record. From Wire.')
    expect(newsLine({ ...n, source: '' })).toBe('Gold hits a record.')
  })
  it('replays cached audio by hash and never synthesizes', async () => {
    const url = await ttsCacheUrl('aura2:iris', 'Some reply.')
    const hash = url.split('/').pop()!
    expect((await get(`/v1/audio/${hash}`)).status).toBe(404)
    cache.set(url, 'mp3')
    expect((await get(`/v1/audio/${hash}`)).status).toBe(200)
    expect((await get('/v1/audio/not-a-hash')).status).toBe(404)
    expect(spoken).toEqual([])
  })
  it('has no free-text speech routes', async () => {
    expect((await get('/v1/tts?text=hello&voice=aura2:iris')).status).toBe(404)
    expect((await get('/v1/brief/audio?voice=aura2:iris')).status).toBe(404)
    expect(spoken).toEqual([])
  })
})
