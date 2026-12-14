/** "−$1.23 (−0.4%) today"; a move under half a cent shows only its percent, and each part keeps its own sign. */
export function todayLine(total: number, changeUsd: number): string {
  if (!Number.isFinite(changeUsd)) return '— today'
  const previous = total - changeUsd
  const pct = previous > 0 ? (changeUsd / previous) * 100 : 0
  const sign = (n: number, min: number) => (Math.abs(n) >= min ? (n < 0 ? '−' : '+') : '')
  const pctText = `${sign(pct, 0.05)}${Math.abs(pct).toFixed(1)}%`
  return Math.abs(changeUsd) >= 0.005
    ? `${sign(changeUsd, 0.005)}$${Math.abs(changeUsd).toFixed(2)} (${pctText}) today`
    : `${pctText} today`
}
