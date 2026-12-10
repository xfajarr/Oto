import { useRouter } from 'expo-router'
import { useCallback, useEffect, type ReactNode } from 'react'
import { BackHandler, Pressable, useWindowDimensions, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

const IN = { duration: 360, easing: Easing.bezier(0.22, 1, 0.36, 1) } // ease-out-quint: fast start, long soft landing
const OUT = { duration: 220, easing: Easing.in(Easing.cubic) }

/**
 * Bottom sheet for transparent-modal routes (use with animation: 'none').
 * Backdrop fades while only the sheet slides, so the dim layer never slides up with it.
 */
export function Sheet({ children }: { children: (close: () => void) => ReactNode }) {
  const router = useRouter()
  const { height } = useWindowDimensions()
  const p = useSharedValue(0)

  useEffect(() => {
    p.set(withTiming(1, IN))
  }, [p])

  const close = useCallback(() => {
    p.set(withTiming(0, OUT, (done) => done && scheduleOnRN(router.back)))
  }, [p, router])

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close()
      return true
    })
    return () => sub.remove()
  }, [close])

  const backdrop = useAnimatedStyle(() => ({ opacity: p.get() }))
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * height }] }))

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Animated.View
        style={[{ position: 'absolute', inset: 0, backgroundColor: 'rgba(15,26,43,0.45)' }, backdrop]}
      />
      <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel="Close" />
      <Animated.View style={sheet}>{children(close)}</Animated.View>
    </View>
  )
}
