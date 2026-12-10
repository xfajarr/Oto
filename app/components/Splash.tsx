import { useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Otter } from '@/components/Otter'
import { C, F } from '@/constants/theme'

/**
 * Launch splash drawn in JS on the same sky as the native splash, so the hand-off is seamless:
 * Otto pops in, the wordmark rises, then the whole layer fades away and unmounts.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion()
  const otto = useSharedValue(reduce ? 1 : 0)
  const word = useSharedValue(reduce ? 1 : 0)
  const layer = useSharedValue(1)

  useEffect(() => {
    otto.set(withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }))
    word.set(withDelay(reduce ? 0 : 220, withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) })))
    layer.set(
      withDelay(
        reduce ? 400 : 1300,
        withTiming(0, { duration: 320 }, (done) => {
          if (done) scheduleOnRN(onDone)
        }),
      ),
    )
  }, [otto, word, layer, reduce, onDone])

  const ottoStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - otto.get()) * 16 }],
    opacity: otto.get(),
  }))
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.get(),
    transform: [{ translateY: (1 - word.get()) * 12 }],
  }))
  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.get() }))

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', inset: 0, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
        layerStyle,
      ]}
    >
      <Animated.View style={ottoStyle}>
        <View
          style={{
            width: 168,
            height: 168,
            borderRadius: 84,
            backgroundColor: '#FFFFFF33',
            alignItems: 'center',
            justifyContent: 'flex-end',
            overflow: 'hidden',
          }}
        >
          <Otter size={160} mood="happy" phones />
        </View>
      </Animated.View>
      <Animated.View style={[{ alignItems: 'center', marginTop: 20, gap: 4 }, wordStyle]}>
        <Text style={{ fontFamily: F.headBold, fontSize: 40, lineHeight: 46, color: C.onPrimary }}>Kabarin</Text>
        <Text style={{ fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: 'rgba(15,42,64,0.7)' }}>
          Calm news for the stocks you own
        </Text>
      </Animated.View>
    </Animated.View>
  )
}
