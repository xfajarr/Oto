/** Polyline points fitting `values` into a w×h box, 1.5px inset so the round stroke is not clipped. */
export function sparkPoints(values: number[], w: number, h: number): string {
  if (values.length < 2 || w <= 0) return ''
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  const pad = 1.5
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2)
      const y = span ? h - pad - ((v - min) / span) * (h - pad * 2) : h / 2
      return `${+x.toFixed(1)},${+y.toFixed(1)}`
    })
    .join(' ')
}
