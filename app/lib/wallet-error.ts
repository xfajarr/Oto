// Seeker Connect error codes, plus MWA's -1 (authorization declined) and -3 (not signed).
const CANCEL_CODES = new Set<unknown>([
  'cancelled',
  'request-declined',
  'authorization-declined',
  'session-closed',
  -1,
  -3,
])

/** True when the user backed out in the wallet (declined, closed or cancelled) rather than something failing. */
export function isWalletCancel(e: unknown): boolean {
  const err = e as { code?: unknown; message?: unknown } | null | undefined
  // A coded error is classified by its code alone: a failure whose message merely says "rejected" is not a cancel.
  if (err?.code !== undefined && err.code !== null) return CANCEL_CODES.has(err.code)
  return /\b(user (declined|rejected|cancell?ed)|request (declined|rejected)|cancell?ed by( the)? user)\b/i.test(
    String(err?.message ?? ''),
  )
}
