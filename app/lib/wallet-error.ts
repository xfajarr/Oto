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
  return CANCEL_CODES.has(err?.code) || /declin|cancel|reject|denied/i.test(String(err?.message ?? ''))
}
