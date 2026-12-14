import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { useEffect, useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { BALANCE_CARD_HEIGHT, BALANCE_CARD_RADIUS, HOME_HEADER_HEIGHT, HOME_SIDE } from '@/components/BalanceCard'
import { C, F } from '@/constants/theme'
import { useOnboarded } from '@/lib/onboarding'

const STAMP_AT = 480
const HOLD = 1500
const MORPH = 460
const FADE = 200

/** Opens on the same sky as the native splash, then the sky shrinks into Home's balance card. */
export function Splash({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion()
  const frame = useSafeAreaFrame()
  const insets = useSafeAreaInsets()
  const { data: onboarded } = useOnboarded()
  const [ready, setReady] = useState(false)
  const start = reduce ? 1 : 0
  const otto = useSharedValue(start)
  const stamp = useSharedValue(start)
  const word = useSharedValue(start)
  const line = useSharedValue(start)
  const leave = useSharedValue(0)
  const morph = useSharedValue(0)
  const layer = useSharedValue(1)

  useEffect(() => {
    if (!ready || reduce) return
    const rise = { duration: 360, easing: Easing.out(Easing.cubic) }
    otto.set(withSpring(1, { mass: 1, damping: 22, stiffness: 180 }))
    word.set(withDelay(260, withTiming(1, rise)))
    line.set(withDelay(380, withTiming(1, rise)))
    stamp.set(withDelay(STAMP_AT, withSpring(1, { mass: 1, damping: 18, stiffness: 240 })))
    const tap = setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), STAMP_AT + 60)
    return () => clearTimeout(tap)
  }, [ready, reduce, otto, word, line, stamp])

  useEffect(() => {
    if (!ready || onboarded === undefined) return
    // Onboarding has no balance card to land on, so the sky only fades there.
    const land = onboarded && !reduce
    const hold = reduce ? 600 : HOLD
    if (land) {
      leave.set(withDelay(hold, withTiming(1, { duration: 320, easing: Easing.in(Easing.cubic) })))
      morph.set(withDelay(hold + 160, withTiming(1, { duration: MORPH, easing: Easing.inOut(Easing.cubic) })))
    }
    layer.set(
      withDelay(
        land ? hold + 160 + MORPH : hold,
        withTiming(0, { duration: FADE }, (done) => {
          if (done) scheduleOnRN(onDone)
        }),
      ),
    )
  }, [ready, onboarded, reduce, leave, morph, layer, onDone])

  const size = Math.min(frame.width * 1.21, 560)
  const cardTop = insets.top + HOME_HEADER_HEIGHT
  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.get() }))
  const skyStyle = useAnimatedStyle(() => ({
    top: morph.get() * cardTop,
    left: morph.get() * HOME_SIDE,
    width: frame.width - morph.get() * HOME_SIDE * 2,
    height: interpolate(morph.get(), [0, 1], [frame.height, BALANCE_CARD_HEIGHT]),
    borderRadius: morph.get() * BALANCE_CARD_RADIUS,
  }))
  const ottoStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - otto.get() + leave.get() * 1.05) * size }],
  }))
  const stampStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, stamp.get() * 3),
    transform: [
      { scale: interpolate(stamp.get(), [0, 1], [0.2, 1]) },
      { rotate: `${interpolate(stamp.get(), [0, 1], [-35, 0])}deg` },
    ],
  }))
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.get() * (1 - leave.get()),
    transform: [{ translateY: (1 - word.get()) * 24 - leave.get() * 16 }],
  }))
  const lineStyle = useAnimatedStyle(() => ({
    opacity: line.get() * (1 - leave.get()),
    transform: [{ translateY: (1 - line.get()) * 24 - leave.get() * 16 }],
  }))

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.layer, layerStyle]}>
      <Animated.View style={[styles.sky, skyStyle]} />
      <Animated.View
        style={[
          { position: 'absolute', left: (frame.width - size) / 2, bottom: -size * 0.04, width: size, height: size },
          ottoStyle,
        ]}
      >
        <Image
          source={require('@/assets/brand/otto/bag.png')}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          accessible={false}
          onLoadEnd={() => setReady(true)}
        />
        {/* The dollar sits on the bag at the same spot as in the app icon (a 1024 px square). */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: (size * 385) / 1024,
              top: (size * 640) / 1024,
              width: (size * 240) / 1024,
              height: (size * 300) / 1024,
            },
            stampStyle,
          ]}
        >
          <Image
            source={require('@/assets/brand/otto/dollar.png')}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            accessible={false}
          />
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.copy, { top: frame.height * 0.19 }, wordStyle]}>
        <Text style={styles.word}>Oto</Text>
      </Animated.View>
      <Animated.View style={[styles.copy, { top: frame.height * 0.19 + 96 }, lineStyle]}>
        <Text style={styles.line}>Calm news for the stocks you own</Text>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  layer: { overflow: 'hidden' },
  sky: { position: 'absolute', backgroundColor: C.sky },
  copy: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  word: { color: C.onPrimary, fontFamily: F.black, fontSize: 80, lineHeight: 88, includeFontPadding: false },
  line: {
    color: C.text,
    fontFamily: F.black,
    fontSize: 20,
    lineHeight: 28,
    textAlign: 'center',
    includeFontPadding: false,
  },
})
