import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CURATED } from '../src/assets'
import { base58Decode, base58Encode, cosign, feePayer, fromB64, parseTx, toB64 } from '../src/sponsor'
import worker from '../src/index'

async function keypair() {
  const k = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', k.privateKey)
  const raw = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const pub = raw(jwk.x!)
  return { secret: base58Encode(Uint8Array.from([...raw(jwk.d!), ...pub])), address: base58Encode(pub), publicKey: k.publicKey }
}

// A v0 transaction with two signers (taker, payer), empty signature slots, one program key and no instructions.
function unsignedTx(signers: string[], seed = 7) {
  const keys = [...signers.map(base58Decode), new Uint8Array(32).fill(seed)]
  const message = Uint8Array.from([
    0x80,
    signers.length, 0, 1,
    keys.length, ...keys.flatMap((k) => [...k]),
    ...new Uint8Array(32).fill(9), // recent blockhash
    0, // instructions
    0, // address table lookups
  ])
  return Uint8Array.from([signers.length, ...new Uint8Array(64 * signers.length), ...message])
}

describe('sponsor helpers', () => {
  it('round-trips base58, leading zeros included', () => {
    const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    expect(base58Decode(usdc)).toHaveLength(32)
    expect(base58Encode(base58Decode(usdc))).toBe(usdc)
    expect(base58Encode(Uint8Array.from([0, 0, 1]))).toBe('112')
    expect([...base58Decode('112')]).toEqual([0, 0, 1])
  })

  it("reads a transaction's signers and puts the payer's signature in the payer's slot", async () => {
    const taker = await keypair(), payer = await keypair()
    const tx = unsignedTx([taker.address, payer.address])
    const parsed = parseTx(tx)
    expect(parsed.signers).toEqual([taker.address, payer.address])
    const signed = await cosign(tx, await feePayer(payer.secret))
    const after = parseTx(signed)
    expect(after.signature(0).every((b) => b === 0)).toBe(true)
    expect(await crypto.subtle.verify('Ed25519', payer.publicKey, after.signature(1).slice(), after.message.slice())).toBe(true)
  })

  it('refuses to co-sign a transaction the payer is not part of', async () => {
    const a = await keypair(), payer = await keypair()
    await expect(cosign(unsignedTx([a.address]), await feePayer(payer.secret))).rejects.toThrow(/not a signer/)
  })
})

describe('gasless buy routes', () => {
  let cache: Map<string, string>
  let kv: Map<string, string>
  let jupiter: { order?: Record<string, string>; executed?: { signedTransaction: string; requestId: string } }
  let held: string[] // raw balances of the asset's token accounts, as the RPC returns them
  let gaslessRoute: boolean // whether Jupiter quotes the pair with a payer
  let payer: Awaited<ReturnType<typeof keypair>>
  let taker: Awaited<ReturnType<typeof keypair>>
  const env = () => ({
    COINGECKO_API_KEY: 'k',
    FEE_PAYER_SECRET: payer.secret,
    RL_API: { limit: async () => ({ success: true }) },
    OTO_KV: {
      get: async (k: string, t: string) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)!) : kv.get(k)) : null),
      put: async (k: string, v: string) => void kv.set(k, v),
      delete: async (k: string) => void kv.delete(k),
    },
  })
  const call = (path: string, body: unknown) =>
    worker.fetch(
      new Request('https://oto.test' + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
      env() as any,
      { waitUntil() {}, passThroughOnException() {} } as any,
    )
  const order = () => call('/v1/buy/order', { taker: taker.address, assetId: CURATED[0].id, usd: 5 })

  beforeEach(async () => {
    payer = await keypair()
    taker = await keypair()
    cache = new Map()
    kv = new Map([['universe:v4', JSON.stringify({ at: Date.now(), assets: CURATED })]])
    jupiter = {}
    held = ['1000000']
    gaslessRoute = true
    ;(globalThis as any).caches = {
      default: {
        match: async (r: Request) => (cache.has(r.url) ? new Response(cache.get(r.url)) : undefined),
        put: async (r: Request, res: Response) => void cache.set(r.url, await res.text()),
        delete: async (r: Request) => cache.delete(r.url),
      },
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init?: any) => {
      const u = new URL(String(url))
      if (init?.body && JSON.parse(init.body).method === 'getTokenAccountsByOwner')
        return Response.json({ result: { value: held.map((amount) => ({ account: { data: { parsed: { info: { tokenAmount: { amount } } } } } })) } })
      if (u.pathname.endsWith('/order')) {
        jupiter.order = Object.fromEntries(u.searchParams)
        if (u.searchParams.has('payer') && !gaslessRoute) return Response.json({ error: 'Failed to get quotes' }, { status: 400 })
        const signers = u.searchParams.has('payer') ? [taker.address, payer.address] : [taker.address]
        return Response.json({ requestId: 'req-1', transaction: toB64(unsignedTx(signers)), outAmount: '123', priceImpact: -0.1, router: 'metis' })
      }
      jupiter.executed = JSON.parse(init.body)
      return Response.json({ status: 'Success', signature: 'sig-1', code: 0 })
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('orders with Oto as payer and the amount in USDC base units, already signed by the payer', async () => {
    const r = await order()
    expect(r.status).toBe(200)
    const body = (await r.json()) as { transaction: string }
    expect(body).toMatchObject({ requestId: 'req-1', outAmount: '123' })
    // The payer's slot is filled before the wallet sees it, so the wallet will not rewrite the transaction.
    const sent = parseTx(fromB64(body.transaction))
    expect(await crypto.subtle.verify('Ed25519', payer.publicKey, sent.signature(1).slice(), sent.message.slice())).toBe(true)
    expect(sent.signature(0).every((b) => b === 0)).toBe(true)
    expect(jupiter.order).toMatchObject({ taker: taker.address, payer: payer.address, amount: '5000000', outputMint: CURATED[0].mint })
  })

  it('rejects bad input before calling Jupiter', async () => {
    expect((await call('/v1/buy/order', { taker: 'nope', assetId: CURATED[0].id, usd: 5 })).status).toBe(400)
    expect((await call('/v1/buy/order', { taker: taker.address, assetId: CURATED[0].id, usd: 0.5 })).status).toBe(400)
    expect((await call('/v1/buy/order', { taker: taker.address, assetId: 'unknown', usd: 5 })).status).toBe(404)
    expect(jupiter.order).toBeUndefined()
  })

  it('co-signs only the exact transaction it ordered, after the taker signed it', async () => {
    const { transaction } = (await (await order()).json()) as { transaction: string }
    const tx = fromB64(transaction)

    const unsigned = await call('/v1/buy/execute', { requestId: 'req-1', signedTransaction: transaction })
    expect(unsigned.status).toBe(400)
    expect(await unsigned.json()).toEqual({ error: 'not_signed' })

    const takerSigned = await cosign(tx, await feePayer(taker.secret))
    const changed = takerSigned.slice()
    changed[changed.length - 3] ^= 1 // a byte of the blockhash
    expect(await (await call('/v1/buy/execute', { requestId: 'req-1', signedTransaction: toB64(changed) })).json()).toEqual({ error: 'transaction_changed' })
    expect(jupiter.executed).toBeUndefined()

    const ok = await call('/v1/buy/execute', { requestId: 'req-1', signedTransaction: toB64(takerSigned) })
    expect(await ok.json()).toMatchObject({ status: 'Success', signature: 'sig-1' })
    const sent = parseTx(fromB64(jupiter.executed!.signedTransaction))
    expect(sent.signature(1).every((b) => b === 0)).toBe(false) // the payer's slot is filled
    expect([...kv.keys()].filter((k) => k.startsWith('sp:'))).toHaveLength(2)

    // One order, one co-signature: the cached order is gone.
    expect((await call('/v1/buy/execute', { requestId: 'req-1', signedTransaction: toB64(takerSigned) })).status).toBe(404)
  })

  it('sells a share of the onchain balance for USDC, all of it when asked', async () => {
    held = ['600000', '400001'] // two token accounts: 1,000,001 base units
    const sell = (fraction: number) => call('/v1/sell/order', { taker: taker.address, assetId: CURATED[0].id, fraction })
    expect((await sell(0.25)).status).toBe(200)
    expect(jupiter.order).toMatchObject({ inputMint: CURATED[0].mint, outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: '250000', taker: taker.address, payer: payer.address })
    await sell(1)
    expect(jupiter.order?.amount).toBe('1000001')
  })
  it('sells without the payer when no gasless route quotes it, and sends it as the wallet signed it', async () => {
    gaslessRoute = false
    const r = await call('/v1/sell/order', { taker: taker.address, assetId: CURATED[0].id, fraction: 1 })
    const body = (await r.json()) as { transaction: string; sponsored: boolean }
    expect(body.sponsored).toBe(false)
    expect(jupiter.order?.payer).toBeUndefined()
    const signed = await cosign(fromB64(body.transaction), await feePayer(taker.secret))
    expect(await (await call('/v1/buy/execute', { requestId: 'req-1', signedTransaction: toB64(signed) })).json()).toMatchObject({ status: 'Success' })
    expect(jupiter.executed?.signedTransaction).toBe(toB64(signed)) // untouched: no payer slot to fill
    expect([...kv.keys()].filter((k) => k.startsWith('sp:'))).toHaveLength(0) // not a free one
  })
  it('refuses to sell nothing or a share outside (0, 1]', async () => {
    held = []
    expect(((await (await call('/v1/sell/order', { taker: taker.address, assetId: CURATED[0].id, fraction: 1 })).json()) as any).error).toBe('nothing_to_sell')
    for (const fraction of [0, 1.5, -1])
      expect((await call('/v1/sell/order', { taker: taker.address, assetId: CURATED[0].id, fraction })).status).toBe(400)
    expect(jupiter.order).toBeUndefined()
  })
  it('stops sponsoring a wallet after its daily free buys', async () => {
    kv.set(`sp:${new Date().toISOString().slice(0, 10)}:${taker.address}`, '10')
    const r = await order()
    expect(r.status).toBe(429)
    expect(((await r.json()) as any).error).toBe('sponsor_limit')
  })
})
