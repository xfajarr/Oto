/** Relative time. Falls back to a date when the device clock is behind the publish time. */
export function ago(iso: string, now = Date.now()) {
  const t = new Date(iso).getTime()
  const min = Math.floor((now - t) / 60000)
  if (min < -5) return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  if (min < 1440) return `${Math.floor(min / 60)}h ago`
  return `${Math.floor(min / 1440)}d ago`
}

export type Bucket = 'Last hour' | 'Today' | 'Earlier'
/** News grouping relative to `ref` (pass the query's fetch time, not Date.now(), to keep render pure). */
export function bucketOf(iso: string, ref: number): Bucket {
  const min = (ref - new Date(iso).getTime()) / 60000
  return min < 60 ? 'Last hour' : min < 1440 ? 'Today' : 'Earlier'
}
