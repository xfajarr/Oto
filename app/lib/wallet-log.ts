/** Code and message of a wallet error: the cause of a decline is otherwise invisible. */
export const walletErrorText = (e: unknown) => {
  const err = e as { code?: unknown; message?: unknown } | null
  return `${String(err?.code ?? 'no-code')}: ${String(err?.message ?? e)}`
}

// The last wallet steps, kept in memory so they can be read on the phone (You > Developer > Wallet log),
// also in a release build where there is no Metro console.
const MAX = 50
const lines: string[] = []

export function walletLog(step: string, detail?: unknown) {
  const extra =
    detail === undefined ? '' : ' ' + (detail instanceof Error || (detail as any)?.code ? walletErrorText(detail) : String(detail))
  const line = `${new Date().toISOString().slice(11, 19)} ${step}${extra}`
  lines.push(line)
  if (lines.length > MAX) lines.shift()
  console.log('[wallet] ' + line)
}

export const walletLogLines = () => [...lines]
