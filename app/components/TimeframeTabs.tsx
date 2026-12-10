import { Segmented } from '@/components/ui'

export function TimeframeTabs<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly K[]
  value: K
  onChange: (k: K) => void
}) {
  return (
    <Segmented
      compact
      options={options.map((key) => ({ key, label: key === 'ALL' ? 'All' : key }))}
      value={value}
      onChange={onChange}
    />
  )
}
