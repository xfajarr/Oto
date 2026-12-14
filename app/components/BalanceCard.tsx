import { useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { Enter } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { todayLine } from '@/lib/today'

// The splash lands on this card, so it reads the same numbers.
export const BALANCE_CARD_HEIGHT = 240
export const BALANCE_CARD_RADIUS = 40
export const HOME_HEADER_HEIGHT = 64
export const HOME_SIDE = 24

export function BalanceCard({
  connected,
  total,
  changeUsd,
  hasHoldings,
}: {
  connected: boolean
  total: number
  changeUsd: number
  hasHoldings: boolean
}) {
  const balance = '$' + total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const today = todayLine(total, changeUsd)
  const listening = connected && total !== 0 && hasHoldings
  const reduced = useReducedMotion()
  const breath = useSharedValue(0)
  // Only while Home is in front, so it costs nothing behind other screens.
  useFocusEffect(
    useCallback(() => {
      if (reduced) return
      breath.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true))
      return () => {
        cancelAnimation(breath)
        breath.set(withTiming(0, { duration: 200 }))
      }
    }, [reduced, breath]),
  )
  const breathe = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 + breath.get() * 0.012 }, { scaleY: 1 + breath.get() * 0.024 }],
  }))

  return (
    <Enter>
      <View style={styles.card}>
        <Animated.View style={[styles.otto, listening ? styles.listening : styles.sleeping, breathe]}>
          <OttoArt pose={listening ? 'listen' : 'sleep'} size={listening ? 164 : 200} />
        </Animated.View>
        <Text
          accessibilityLabel={`Balance ${total.toFixed(2)} dollars`}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.balance}
        >
          {balance}
        </Text>
        <Text style={styles.subtitle}>{connected ? today : 'Connect a wallet to see your stocks'}</Text>
      </View>
    </Enter>
  )
}

const styles = StyleSheet.create({
  card: {
    height: BALANCE_CARD_HEIGHT,
    borderRadius: BALANCE_CARD_RADIUS,
    backgroundColor: C.sky,
    paddingTop: 40,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  balance: {
    color: C.onPrimary,
    fontFamily: F.black,
    fontSize: 48,
    lineHeight: 56,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    includeFontPadding: false,
  },
  subtitle: {
    color: C.onPrimary,
    fontFamily: F.bold,
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    includeFontPadding: false,
    marginTop: 4,
  },
  otto: {
    position: 'absolute',
    left: 8,
    transformOrigin: '50% 100%',
  },
  // The PNGs have transparent margins around the poses.
  listening: { bottom: -58 },
  sleeping: { bottom: -12 },
})
