export type SignatureStatus = { err: unknown; confirmationStatus?: string | null } | null
export type TxOutcome = 'confirmed' | 'failed' | 'pending'

/** Polls a sent transaction until it confirms or fails onchain; 'pending' once `timeoutMs` passes first. */
export async function confirmSignature(
  getStatus: () => Promise<SignatureStatus>,
  {
    timeoutMs = 30_000,
    everyMs = 1_000,
    now = Date.now,
    sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  } = {},
): Promise<TxOutcome> {
  const end = now() + timeoutMs
  for (;;) {
    // An RPC hiccup is not an answer: keep asking until the deadline.
    const s = await getStatus().catch(() => null)
    if (s?.err) return 'failed'
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return 'confirmed'
    if (now() >= end) return 'pending'
    await sleep(everyMs)
  }
}
