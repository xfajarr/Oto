import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CURATED } from '../src/assets'
import { briefKey, lineAt, liveSlot, MAX_IDS, normalizeIds, ttsCacheUrl } from '../src/lib'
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
    expect(briefKey(a, 7)).toBe('brief2:apple-xstock,tesla-xstock:7')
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
