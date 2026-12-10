import { ReactNode, useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { Otter } from '@/components/Otter'
import { C, F } from '@/constants/theme'

/** Row of scallops (semicircle bumps) filling from y down to the bottom edge. */
function scallop(w: number, h: number, y: number, r: number, offset: number) {
  const x0 = -2 * r + offset
  const n = Math.ceil((w - x0) / (2 * r)) + 1
  let d = `M${x0} ${h} L${x0} ${y}`
  for (let i = 0; i < n; i++) d += ` a${r} ${r} 0 0 1 ${2 * r} 0`
  return `${d} L${x0 + n * 2 * r} ${h} Z`
}

function Twinkle({ x, y, delay = 0, color = C.accent }: { x: number; y: number; delay?: number; color?: string }) {
  const reduced = useReducedMotion()
  const o = useSharedValue(0.3)
  useEffect(() => {
    if (reduced) return
    o.set(
      withDelay(
        delay,
        withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0.2, { duration: 700 })), -1, false),
      ),
    )
  }, [delay, reduced, o])
  const style = useAnimatedStyle(() => ({ opacity: o.get() }))
  return (
    <Animated.View style={[{ position: 'absolute', left: `${x}%`, top: `${y}%` }, style]}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" fill={color} />
      </Svg>
    </Animated.View>
  )
}

/**
 * Full-screen illustrated beat: sky (or night) hero with scalloped cloud bands and a big happy Otto,
 * navy bottom half with headline, body, stat cards and 3D buttons.
 */
export function Moment({
  night = false,
  otter = 'happy',
  phones = false,
  title,
  body,
  stats,
  actions,
  step,
}: {
  night?: boolean
  otter?: 'default' | 'happy' | 'talk'
  phones?: boolean
  title: string
  body?: string
  stats?: ReactNode
  actions: ReactNode
  step?: { index: number; count: number }
}) {
  const insets = useSafeAreaInsets()
  const [size, setSize] = useState({ w: 0, h: 0 })
  const pop = useSharedValue(0)
  useEffect(() => {
    pop.set(0)
    pop.set(withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }))
  }, [pop, title])
  const popStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - pop.get()) * 12 }],
    opacity: pop.get(),
  }))
  const { w, h } = size
  const bands = night
    ? [
        ['#182639', 84, 36, 0],
        ['#22324A', 58, 30, 20],
        ['#2E4264', 34, 26, 8],
        [C.darkBg, 14, 22, 30],
      ]
    : [
        [C.chip, 84, 36, 0],
        [C.accent, 58, 30, 20],
        [C.darkAccent, 34, 26, 8],
        [C.darkBg, 14, 22, 30],
      ]

  return (
    <View style={{ flex: 1, backgroundColor: C.darkBg }}>
      <View
        style={{ flex: 1 }}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      >
        {w > 0 && (
          <Svg width={w} height={h} style={{ position: 'absolute' }}>
            <Defs>
              <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={night ? '#182639' : '#9CCBF2'} />
                <Stop offset="1" stopColor={night ? '#0F1A2B' : '#EEF6FD'} />
              </LinearGradient>
            </Defs>
            <Rect width={w} height={h} fill="url(#sky)" />
          </Svg>
        )}
        <Animated.View
          style={[{ position: 'absolute', left: 0, right: 0, bottom: 104, alignItems: 'center' }, popStyle]}
        >
          <Otter size={Math.min(200, Math.max(120, h - 140))} mood={otter} phones={phones} />
        </Animated.View>
        {w > 0 && (
          <Svg width={w} height={h} style={{ position: 'absolute' }} pointerEvents="none">
            {bands.map(([color, up, r, off]) => (
              <Path
                key={String(color) + up}
                d={scallop(w, h, h - (up as number), r as number, off as number)}
                fill={color as string}
              />
            ))}
          </Svg>
        )}
        <Twinkle x={14} y={22} />
        <Twinkle x={80} y={16} delay={300} color={C.darkAccent} />
        <Twinkle x={72} y={46} delay={600} />
      </View>

      <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16 }}>
        <Animated.View entering={FadeInDown.duration(260).delay(80)} style={{ gap: 8, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.head, fontSize: 28, lineHeight: 34, color: '#FFFFFF', textAlign: 'center' }}>
            {title}
          </Text>
          {body && (
            <Text style={{ fontFamily: F.body, fontSize: 15, lineHeight: 22, color: C.darkMuted, textAlign: 'center' }}>
              {body}
            </Text>
          )}
        </Animated.View>
        {stats && (
          <Animated.View entering={FadeInDown.duration(260).delay(160)} style={{ flexDirection: 'row', gap: 8 }}>
            {stats}
          </Animated.View>
        )}
        {step && (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            {Array.from({ length: step.count }, (_, i) => (
              <View
                key={i}
                style={{
                  width: i === step.index ? 24 : 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: i === step.index ? C.darkAccent : C.darkSurface,
                }}
              />
            ))}
          </View>
        )}
        <Animated.View
          entering={FadeInDown.duration(260).delay(240).easing(Easing.out(Easing.quad))}
          style={{ gap: 8 }}
        >
          {actions}
        </Animated.View>
      </View>
    </View>
  )
}
