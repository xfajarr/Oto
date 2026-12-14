/**
 * The wallet's value over the past week: each stock's amount times its hourly price (the asset's sparkline7d),
 * lined up from the newest point back, plus the cash, which holds its value. Empty without stocks: cash alone
 * would be a flat line that reads as a divider, not a week.
 */
export function weekSeries(stocks: { amount: number; spark: number[] }[], cash: number): number[] {
  const usable = stocks.filter((s) => s.spark.length > 1 && s.amount > 0)
  if (!usable.length) return []
  const n = Math.min(...usable.map((s) => s.spark.length))
  return Array.from({ length: n }, (_, i) =>
    usable.reduce((sum, s) => sum + s.amount * s.spark[s.spark.length - n + i], cash),
  )
}
