// Oto pays the network fee for buys: Jupiter Swap V2 builds the order with our fee payer, the user's wallet signs as
// taker, and the server adds the payer signature only to a transaction whose message it built itself.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export function base58Encode(bytes: Uint8Array): string {
  let n = 0n
  for (const b of bytes) n = n * 256n + BigInt(b)
  let out = ''
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out
    n /= 58n
  }
  for (const b of bytes) {
    if (b !== 0) break
    out = '1' + out
  }
  return out
}

export function base58Decode(text: string): Uint8Array {
  let n = 0n
  for (const ch of text) {
    const i = ALPHABET.indexOf(ch)
    if (i < 0) throw new Error('invalid base58')
    n = n * 58n + BigInt(i)
  }
  const bytes: number[] = []
  while (n > 0n) {
    bytes.unshift(Number(n % 256n))
    n /= 256n
  }
  for (const ch of text) {
    if (ch !== '1') break
    bytes.unshift(0)
  }
  return Uint8Array.from(bytes)
}

export const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
export const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

// Solana's compact-u16 length prefix.
function shortVec(bytes: Uint8Array, at: number): [value: number, next: number] {
  let value = 0
  for (let i = 0; i < 3; i++) {
    const b = bytes[at + i]
    if (b === undefined) throw new Error('truncated transaction')
    value |= (b & 0x7f) << (7 * i)
    if (!(b & 0x80)) return [value, at + i + 1]
  }
  throw new Error('bad length prefix')
}

/** A serialized (legacy or v0) transaction split into its signature slots, the signed message and its signers. */
export function parseTx(tx: Uint8Array) {
  const [count, sigStart] = shortVec(tx, 0)
  const messageStart = sigStart + count * 64
  const message = tx.subarray(messageStart)
  const header = message[0] & 0x80 ? 1 : 0 // v0 messages start with a version byte
  const required = message[header]
  const [keys, keyStart] = shortVec(message, header + 3)
  if (required !== count || keys < required) throw new Error('signature count does not match the message')
  const signers = Array.from({ length: required }, (_, i) =>
    base58Encode(message.subarray(keyStart + i * 32, keyStart + (i + 1) * 32)),
  )
  const signature = (i: number) => tx.subarray(sigStart + i * 64, sigStart + (i + 1) * 64)
  return { message, signers, signature, sigStart }
}

export const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])

const b64url = (bytes: Uint8Array) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** The fee payer from its 64-byte secret key (base58, as Solana CLI keypairs hold it): public key and a signer. */
export async function feePayer(secret: string) {
  const bytes = base58Decode(secret.trim())
  if (bytes.length !== 64) throw new Error('FEE_PAYER_SECRET must be a 64-byte base58 secret key')
  const seed = bytes.subarray(0, 32)
  const pub = bytes.subarray(32)
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'OKP', crv: 'Ed25519', d: b64url(seed), x: b64url(pub) },
    { name: 'Ed25519' },
    false,
    ['sign'],
  )
  return {
    address: base58Encode(pub),
    sign: async (message: Uint8Array) => new Uint8Array(await crypto.subtle.sign('Ed25519', key, message.slice())),
  }
}

/** Puts the payer's signature in its slot of the taker-signed transaction. */
export async function cosign(tx: Uint8Array, payer: Awaited<ReturnType<typeof feePayer>>) {
  const { message, signers, sigStart } = parseTx(tx)
  const slot = signers.indexOf(payer.address)
  if (slot < 0) throw new Error('payer is not a signer of this transaction')
  const out = tx.slice()
  out.set(await payer.sign(message), sigStart + slot * 64)
  return out
}
