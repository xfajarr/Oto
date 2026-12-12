import { useNavigation, useRouter } from 'expo-router'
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
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { PressFeedback } from '@/components/PressFeedback'
import { C } from '@/constants/theme'

const IN = { stiffness: 280, damping: 28, overshootClamping: true, reduceMotion: ReduceMotion.System }
const OUT = { duration: 220, easing: Easing.in(Easing.cubic), reduceMotion: ReduceMotion.System }

export function Sheet({
  children,
  fullHeight = false,
}: {
  children: (close: () => void) => ReactNode
  fullHeight?: boolean
}) {
  const router = useRouter()
  const navigation = useNavigation()
  const { height } = useWindowDimensions()
  const { top } = useSafeAreaInsets()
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
      // The asset sheet can stay mounted beneath another route.
      if (fullHeight && !navigation.isFocused()) return false
      close()
      return true
    })
    return () => sub.remove()
  }, [close, fullHeight, navigation])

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
        <Animated.View style={[{ flex: 1, backgroundColor: fullHeight ? '#00000080' : '#13233D7A' }, backdrop]} />
      </PressFeedback>
      <Animated.View
        style={[
          fullHeight && {
            flex: 1,
            marginTop: top + 16,
            borderTopLeftRadius: 40,
            borderTopRightRadius: 40,
            overflow: 'hidden',
            backgroundColor: C.bg,
          },
          sheet,
        ]}
      >
        {fullHeight && (
          <View
            style={{
              alignSelf: 'center',
              marginTop: 12,
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: '#DADADA',
            }}
          />
        )}
        {children(close)}
      </Animated.View>
    </View>
  )
}
