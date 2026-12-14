import { useEffect, useState } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Ellipse } from 'react-native-svg'
import { OttoArt } from '@/components/OttoArt'
import { T } from '@/components/ui'
import { C } from '@/constants/theme'

// Delay the loader so a quick load does not flash it.
export function useSlow(active: boolean, ms = 600) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!active) return
    const t = setTimeout(() => setSlow(true), ms)
    return () => {
      clearTimeout(t)
      setSlow(false)
    }
  }, [active, ms])
  return active && slow
}

// A water ring that grows out from under Otto and fades; `delay` staggers the second ring.
function Ripple({ t, delay }: { t: SharedValue<number>; delay: number }) {
  const style = useAnimatedStyle(() => {
    const p = (t.get() + delay) % 1
    return { opacity: 0.8 * (1 - p), transform: [{ scale: 0.4 + 0.6 * p }] }
  })
  return (
    <Animated.View style={[{ position: 'absolute', bottom: 0 }, style]}>
      <Svg width={180} height={28}>
        <Ellipse cx={90} cy={14} rx={88} ry={12} stroke={C.sky} strokeWidth={2} fill="none" />
      </Svg>
    </Animated.View>
  )
}

export function OttoLoader({
  caption,
  phones = false,
  size = 112,
}: {
  caption?: string
  phones?: boolean
  size?: number
}) {
  const reduced = useReducedMotion()
  const y = useSharedValue(0)
  useEffect(() => {
    if (reduced) return
    y.set(
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
          withTiming(4, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    )
  }, [reduced, y])
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  // Ripples run only while the loader is on screen.
  const t = useSharedValue(reduced ? 0.5 : 0)
  useEffect(() => {
    if (reduced) return
    t.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.linear }), -1, false))
  }, [reduced, t])
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={caption ?? 'Loading'}
      style={{ alignItems: 'center', gap: 12 }}
    >
      <View style={{ width: 180, height: size + 24, alignItems: 'center', justifyContent: 'flex-end' }}>
        <Ripple t={t} delay={0} />
        {!reduced && <Ripple t={t} delay={0.5} />}
        <Animated.View style={[{ marginBottom: 8 }, bob]}>
          <OttoArt size={size} pose={phones ? 'listen' : 'sleep'} />
        </Animated.View>
      </View>
      {caption && (
        <T v="caption" color={C.muted}>
          {caption}
        </T>
      )}
    </View>
  )
}
