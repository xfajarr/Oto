import { useEffect, useState } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { T } from '@/components/ui'
import { C } from '@/constants/theme'

/** True once `active` has been true for `ms` (so quick loads never flash a loader). */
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

function Ripple({ width, dark }: { width: number; dark: boolean }) {
  return (
    <View
      style={{
        position: 'absolute',
        bottom: 0,
        width,
        height: 16,
        borderRadius: 8,
        borderWidth: 2,
        borderColor: dark ? C.darkLine : C.fill,
      }}
    />
  )
}

export function OttoLoader({
  caption,
  dark = false,
  phones = false,
  size = 112,
}: {
  caption?: string
  dark?: boolean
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
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={caption ?? 'Loading'}
      style={{ alignItems: 'center', gap: 12 }}
    >
      <View style={{ width: 160, height: size + 24, alignItems: 'center', justifyContent: 'flex-end' }}>
        <Ripple width={150} dark={dark} />
        <Ripple width={100} dark={dark} />
        <Animated.View style={[{ marginBottom: 8 }, bob]}>
          <OttoArt size={size} pose={phones ? 'listen' : 'sleep'} />
        </Animated.View>
      </View>
      {caption && (
        <T v="caption" color={dark ? C.darkMuted : C.muted}>
          {caption}
        </T>
      )}
    </View>
  )
}
