import { ScrollView, StyleSheet, View } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { Enter, T } from '@/components/ui'
import { C } from '@/constants/theme'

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
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
      accessibilityLabel="Price range"
    >
      {options.map((key) => {
        const selected = key === value
        return (
          <Enter key={key}>
            <PressFeedback
              onPress={() => onChange(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              hitSlop={{ top: 6, bottom: 6 }}
              style={[styles.pill, selected && styles.selected]}
            >
              {key === 'Live' && <View style={styles.dot} />}
              <T v={selected ? 'h2' : 'captionB'} color={selected ? C.text : C.muted} style={styles.label}>
                {key}
              </T>
            </PressFeedback>
          </Enter>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  // Same 24pt edges as the text and the chart above; the ranges spread across that width.
  row: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    paddingHorizontal: 24,
  },
  pill: {
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selected: {
    backgroundColor: C.fill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.up,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    includeFontPadding: false,
  },
})
