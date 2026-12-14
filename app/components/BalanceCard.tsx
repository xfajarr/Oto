import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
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
import Svg, { Path } from 'react-native-svg'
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
  stocksUsd = 0,
  cashUsd = 0,
  week = [],
}: {
  connected: boolean
  total: number
  changeUsd: number
  hasHoldings: boolean
  /** What is in stocks and what is ready to invest (USDC); shown once a wallet is connected. */
  stocksUsd?: number
  cashUsd?: number
  /** The wallet's value over the past week, oldest first (lib/week.ts). */
  week?: number[]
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
        {connected && <WeekLine points={week} />}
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
        {connected && (
          <View style={styles.split}>
            <Figure label="Stocks" usd={stocksUsd} />
            <Figure label="Cash" usd={cashUsd} />
          </View>
        )}
      </View>
    </Enter>
  )
}

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Figure({ label, usd }: { label: string; usd: number }) {
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label} ${usd.toFixed(2)} dollars`}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={styles.figureValue} numberOfLines={1}>
        {money(usd)}
      </Text>
    </View>
  )
}

const LINE_HEIGHT = 84

/** The past week as one thin line along the bottom of the card; nothing when there is no history to draw. */
function WeekLine({ points }: { points: number[] }) {
  const [width, setWidth] = useState(0)
  const min = Math.min(...points)
  const span = Math.max(...points) - min
  const d =
    points.length > 1 && width > 0
      ? points
          .map((v, i) => {
            const x = (i / (points.length - 1)) * width
            // A flat week sits mid-height instead of dividing by zero.
            const y = span > 0 ? 6 + (1 - (v - min) / span) * (LINE_HEIGHT - 12) : LINE_HEIGHT / 2
            return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
          })
          .join('')
      : ''
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={styles.week}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {!!d && (
        <Svg width={width} height={LINE_HEIGHT}>
          <Path d={d} stroke="rgba(255, 255, 255, 0.55)" strokeWidth={2} fill="none" strokeLinejoin="round" />
        </Svg>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  // Ends before the Stocks and Cash figures, so the line never runs under the numbers.
  week: { position: 'absolute', left: 0, right: 118, bottom: 28, height: LINE_HEIGHT },
  split: { position: 'absolute', right: 22, bottom: 20, alignItems: 'flex-end', gap: 8 },
  figure: { alignItems: 'flex-end' },
  figureLabel: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: F.bold,
    fontSize: 13,
    lineHeight: 16,
    includeFontPadding: false,
  },
  figureValue: {
    color: C.onPrimary,
    fontFamily: F.black,
    fontSize: 17,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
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
