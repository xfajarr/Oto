import * as Haptics from 'expo-haptics'
import { memo, useEffect, useRef, useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import Animated, { FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { C, F } from '@/constants/theme'

const TICK = 12 // px per $1
const PER = 10 // ticks per rendered segment (one Svg each, so the list stays light)

const Segment = memo(function Segment({ start }: { start: number }) {
  return (
    <Svg width={TICK * PER} height={44}>
      {Array.from({ length: PER }, (_, i) => {
        const v = start + i
        const h = v % 10 === 0 ? 30 : v % 5 === 0 ? 20 : 12
        return (
          <Rect
            key={i}
            x={i * TICK + TICK / 2 - 1}
            y={(44 - h) / 2}
            width={2}
            height={h}
            rx={1}
            fill={v % 10 === 0 ? C.tertiary : C.borderSky}
          />
        )
      })}
    </Svg>
  )
})

/** Edge fade so ticks melt into the sheet instead of being cut. */
function Fade({ side, bg }: { side: 'left' | 'right'; bg: string }) {
  return (
    <Svg width={56} height={44} style={{ position: 'absolute', top: 0, [side]: 0 }} pointerEvents="none">
      <Defs>
        <LinearGradient id={`f${side}`} x1={side === 'left' ? 0 : 1} y1={0} x2={side === 'left' ? 1 : 0} y2={0}>
          <Stop offset={0} stopColor={bg} stopOpacity={1} />
          <Stop offset={1} stopColor={bg} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width={56} height={44} fill={`url(#f${side})`} />
    </Svg>
  )
}

/**
 * Drag-to-pick dollar amount: a tick ruler that snaps to whole dollars under a fixed center needle,
 * with a light haptic per dollar. Presets elsewhere can move it via `value`.
 */
export function AmountRuler({
  value,
  onChange,
  min = 1,
  max = 1000,
  bg = C.card,
}: {
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  bg?: string
}) {
  const reduced = useReducedMotion()
  const [w, setW] = useState(0)
  const list = useRef<FlatList<number>>(null)
  const last = useRef(value)
  const ready = useRef(false) // ignore scroll events until we've parked on the starting value
  const segments = Array.from({ length: Math.ceil((max - min + 1) / PER) }, (_, i) => min + i * PER)

  // Follow outside changes (presets) without echoing our own scroll back.
  useEffect(() => {
    if (value !== last.current && w) {
      last.current = value
      list.current?.scrollToOffset({ offset: (value - min) * TICK, animated: !reduced })
    }
  }, [value, min, w, reduced])

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 44 }}>
      {w > 0 && (
        <FlatList
          ref={list}
          horizontal
          data={segments}
          keyExtractor={(s) => String(s)}
          renderItem={({ item }) => <Segment start={item} />}
          getItemLayout={(_, i) => ({ length: TICK * PER, offset: TICK * PER * i, index: i })}
          initialNumToRender={Math.ceil(w / (TICK * PER)) + 2}
          windowSize={5}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: w / 2 - TICK / 2 }}
          onContentSizeChange={() => {
            if (ready.current) return
            list.current?.scrollToOffset({ offset: (value - min) * TICK, animated: false })
            requestAnimationFrame(() => (ready.current = true))
          }}
          snapToInterval={TICK}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={(e) => {
            if (!ready.current) return
            const v = Math.min(max, Math.max(min, min + Math.round(e.nativeEvent.contentOffset.x / TICK)))
            if (v !== last.current) {
              last.current = v
              Haptics.selectionAsync().catch(() => {})
              onChange(v)
            }
          }}
          accessibilityRole="adjustable"
          accessibilityLabel={`Amount ${value} dollars. Swipe to change`}
        />
      )}
      <Fade side="left" bg={bg} />
      <Fade side="right" bg={bg} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: w / 2 - 1.5,
          top: 0,
          width: 3,
          height: 44,
          borderRadius: 2,
          backgroundColor: C.text,
        }}
      />
    </View>
  )
}

/** "$1,250" where each digit slides in when it changes, so scrubbing feels like an odometer. */
export function RollingAmount({ value, muted }: { value: number; muted?: boolean }) {
  const chars = ('$' + value.toLocaleString('en-US')).split('')
  const color = muted ? C.muted : C.primary
  return (
    <View
      style={{ flexDirection: 'row', height: 64, overflow: 'hidden' }}
      accessible
      accessibilityLabel={`${value} dollars`}
    >
      {chars.map((ch, i) => (
        // key by position from the right + char: only the digits that change re-mount and animate
        <Animated.View
          key={`${chars.length - i}-${ch}`}
          entering={FadeInDown.duration(160).reduceMotion(ReduceMotion.System)}
        >
          <Text style={{ fontFamily: F.black, fontSize: 48, lineHeight: 64, color }}>{ch}</Text>
        </Animated.View>
      ))}
    </View>
  )
}
