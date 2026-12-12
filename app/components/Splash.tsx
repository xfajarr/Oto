import { Image } from 'expo-image'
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
import { OttoArt } from '@/components/OttoArt'
import { C, F } from '@/constants/theme'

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
        { position: 'absolute', inset: 0, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center' },
        layerStyle,
      ]}
    >
      <Image
        source={require('@/assets/images/splash-icon.png')}
        style={{ width: 200, height: 200, marginBottom: -28 }}
        contentFit="contain"
        accessible={false}
      />
      <Animated.View style={ottoStyle}>
        <View
          style={{
            width: 168,
            height: 168,
            borderRadius: 84,
            backgroundColor: C.sky,
            alignItems: 'center',
            justifyContent: 'flex-end',
            overflow: 'hidden',
          }}
        >
          <OttoArt pose="listen" size={168} accessible={false} />
        </View>
      </Animated.View>
      <Animated.View style={[{ alignItems: 'center', marginTop: 20, gap: 4 }, wordStyle]}>
        <Text style={{ fontFamily: F.headBold, fontSize: 40, lineHeight: 46, color: C.onPrimary }}>Oto</Text>
        <Text style={{ fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: C.fill }}>
          Calm news for the stocks you own
        </Text>
      </Animated.View>
    </Animated.View>
  )
}
