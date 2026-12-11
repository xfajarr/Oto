import { useRouter } from 'expo-router'
import { useCallback, useEffect, type ReactNode } from 'react'
import { BackHandler, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { PressFeedback } from '@/components/PressFeedback'

const IN = { stiffness: 280, damping: 28, overshootClamping: true, reduceMotion: ReduceMotion.System }
const OUT = { duration: 220, easing: Easing.in(Easing.cubic), reduceMotion: ReduceMotion.System }

/**
 * Bottom sheet for transparent-modal routes (use with animation: 'none').
 * Backdrop fades while only the sheet slides, so the dim layer never slides up with it.
 */
export function Sheet({ children }: { children: (close: () => void) => ReactNode }) {
  const router = useRouter()
  const { height } = useWindowDimensions()
  const p = useSharedValue(0)

  useEffect(() => {
    p.set(withSpring(1, IN))
  }, [p])

  const close = useCallback(() => {
    const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))
    p.set(withTiming(0, OUT, (done) => done && scheduleOnRN(leave)))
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
      <PressFeedback
        style={{ position: 'absolute', inset: 0 }}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close sheet"
      >
        <Animated.View style={[{ flex: 1, backgroundColor: '#13233D7A' }, backdrop]} />
      </PressFeedback>
      <Animated.View style={sheet}>{children(close)}</Animated.View>
    </View>
  )
}
