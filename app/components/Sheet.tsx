import { useNavigation, useRouter } from 'expo-router'
import { useCallback, useEffect, type ReactNode } from 'react'
import { BackHandler, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { PressFeedback } from '@/components/PressFeedback'
import { C } from '@/constants/theme'

const IN = { stiffness: 280, damping: 28, overshootClamping: true, reduceMotion: ReduceMotion.System }
const OUT = { duration: 220, easing: Easing.in(Easing.cubic), reduceMotion: ReduceMotion.System }

const SNAP_BACK = { duration: 200, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }

/**
 * Pull a sheet down to close it: `drag` follows the finger (downward only). Past 120pt, or a quick flick, it calls
 * `close`, which slides the sheet the rest of the way down; otherwise it settles back up without a bounce.
 */
export function useDragToClose(drag: SharedValue<number>, close: () => void, enabled = true) {
  return usePanGesture({
    enabled,
    activeOffsetY: 10,
    failOffsetX: [-16, 16], // sideways drags (the amount ruler) stay with the content
    onUpdate: (e) => {
      'worklet'
      drag.set(Math.max(0, e.translationY))
    },
    onDeactivate: (e) => {
      'worklet'
      if (e.translationY > 120 || e.velocityY > 900) scheduleOnRN(close)
      else drag.set(withTiming(0, SNAP_BACK))
    },
  })
}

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
  const drag = useSharedValue(0)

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

  const pan = useDragToClose(drag, close, !fullHeight)
  const grab = useDragToClose(drag, close)
  // The backdrop fades with the pull, so dragging reads as the start of closing.
  const backdrop = useAnimatedStyle(() => ({ opacity: p.get() * (1 - Math.min(1, drag.get() / height)) }))
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * height + drag.get() }] }))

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
      <GestureDetector gesture={pan}>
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
          // The content scrolls, so here only the bar's strip pulls the sheet down.
          <GestureDetector gesture={grab}>
            <View accessibilityLabel="Drag down to close" style={{ height: 28, alignItems: 'center', paddingTop: 12 }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: '#DADADA' }} />
            </View>
          </GestureDetector>
        )}
        {children(close)}
      </Animated.View>
      </GestureDetector>
    </View>
  )
}
