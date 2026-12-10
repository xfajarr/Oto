import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated'
import { C, F } from '@/constants/theme'

const EASE = { duration: 240, easing: Easing.out(Easing.cubic) }

/**
 * Chart range picker: plain labels on the page (no track, no border); one navy pill glides to the active one.
 */
export function TimeframeTabs<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly K[]
  value: K
  onChange: (k: K) => void
}) {
  const [w, setW] = useState(0)
  const n = options.length
  const i = Math.max(0, options.indexOf(value))
  const cell = w / n
  const pill = useAnimatedStyle(() => ({
    width: withTiming(cell - 8, EASE),
    transform: [{ translateX: withTiming(i * cell + 4, EASE) }],
  }))
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', height: 40, alignItems: 'center' }}
    >
      {w > 0 && (
        <Animated.View
          style={[
            { position: 'absolute', left: 0, top: 4, height: 32, borderRadius: 16, backgroundColor: C.text },
            pill,
          ]}
        />
      )}
      {options.map((k) => {
        const on = k === value
        return (
          <Pressable
            key={k}
            onPress={() => {
              if (on) return
              Haptics.selectionAsync().catch(() => {})
              onChange(k)
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontFamily: on ? F.black : F.bold, fontSize: 13, color: on ? '#FFFFFF' : C.muted }}>
              {k}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}
