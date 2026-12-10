import type { Timeframe } from './api'

export const TF_PHRASE: Record<Timeframe, string> = {
  '1D': 'in the last 24h',
  '1W': 'this past week',
  '1M': 'this past month',
  '3M': 'over 3 months',
  '1Y': 'this past year',
  ALL: 'since it launched',
}

/** Dollar move over the range, from the current price and the range % change. */
export const rangeDelta = (price: number, pct: number) => price - price / (1 + pct / 100)

/**
 * Otto's two-sentence, plain-English summary. Facts only (move, hours); never advice.
 * The latest headline is shown separately as a tappable row, so this stays short.
 * ponytail: rule-based, no LLM, so it is instant, free and can't drift into buy/sell talk.
 */
export function ottoTake(o: { name: string; pct: number | undefined; tf: Timeframe; hours: '24/7' | '24/5' }): string {
  const move =
    o.pct === undefined
      ? `Here's ${o.name} at a glance.`
      : Math.abs(o.pct) < 0.5
        ? `${o.name} has barely moved ${TF_PHRASE[o.tf]}.`
        : `${o.name} is ${o.pct > 0 ? 'up' : 'down'} ${Math.abs(o.pct).toFixed(1)}% ${TF_PHRASE[o.tf]}.`
  const hours =
    o.hours === '24/7' ? ' The token trades 24/7, even when Wall Street is closed.' : ' The token trades on weekdays.'
  return move + hours
}
