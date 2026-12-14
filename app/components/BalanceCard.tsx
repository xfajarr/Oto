import { useFocusEffect } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { useCallback, useMemo, useState } from 'react'
import { PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Line, Path } from 'react-native-svg'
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
  week = [],
  weekStart,
  weekStep = 3_600_000,
}: {
  connected: boolean
  total: number
  changeUsd: number
  hasHoldings: boolean
  /** The wallet's own balance over the past week, oldest first (server: /v1/portfolio/:wallet/week). */
  week?: number[]
  /** Time of week[0] (ms) and the step between points. */
  weekStart?: number
  weekStep?: number
}) {
  // Drag across the card to read the week: the balance and the line under it follow the finger.
  const [scrub, setScrub] = useState<{ i: number } | null>(null)
  const { width: screen } = useWindowDimensions()
  const n = week.length
  const pan = useMemo(() => {
    // The card spans the screen less Home's side margins, so the finger's page x maps straight onto the week.
    const pick = (pageX: number) =>
      setScrub({ i: Math.round(Math.min(1, Math.max(0, (pageX - HOME_SIDE) / Math.max(1, screen - HOME_SIDE * 2))) * (n - 1)) })
    return PanResponder.create({
      // Only a sideways drag reads the line; a vertical one stays with the page's scroll.
      onMoveShouldSetPanResponder: (_, g) => n > 1 && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: (e) => {
        Haptics.selectionAsync().catch(() => {})
        pick(e.nativeEvent.pageX)
      },
      onPanResponderMove: (e) => setScrub((s) => (s ? { ...s, i: pickIndex(e.nativeEvent.pageX) } : s)),
      onPanResponderRelease: () => setScrub(null),
      onPanResponderTerminate: () => setScrub(null),
      onPanResponderTerminationRequest: () => false,
    })
    function pickIndex(pageX: number) {
      return Math.round(Math.min(1, Math.max(0, (pageX - HOME_SIDE) / Math.max(1, screen - HOME_SIDE * 2))) * (n - 1))
    }
  }, [n, screen])
  const reading = scrub !== null && n > 1
  const shown = reading ? week[scrub.i] : total
  const balance = '$' + shown.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const today = reading
    ? scrub.i === n - 1 || weekStart === undefined
      ? 'Now'
      : new Date(weekStart + scrub.i * weekStep).toLocaleString('en-US', { weekday: 'short', hour: 'numeric' })
    : todayLine(total, changeUsd)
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
      <View style={styles.card} {...pan.panHandlers}>
        {connected && <WeekLine points={week} active={reading ? scrub.i : null} />}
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

const LINE_HEIGHT = 104

/**
 * The wallet's past week as a line along the bottom of the card: green if the balance rose over the week, red if it
 * fell, with a soft fill underneath. Nothing when there is no history to draw.
 */
function WeekLine({ points, active }: { points: number[]; active: number | null }) {
  const [width, setWidth] = useState(0)
  // At least 2% of the balance tall, so a cent's move does not look like a crash.
  const hi = Math.max(...points)
  const span = Math.max(hi - Math.min(...points), hi * 0.02)
  const min = (hi + Math.min(...points)) / 2 - span / 2
  // Green up, red down; a week that barely moved (under 0.2%) stays neutral instead of flashing red over a cent.
  const change = points[0] > 0 ? points[points.length - 1] / points[0] - 1 : 0
  const color = Math.abs(change) < 0.002 ? C.onPrimary : change > 0 ? C.up : C.down
  const at = (i: number) => ({
    x: (i / (points.length - 1)) * width,
    // A flat week sits mid-height instead of dividing by zero.
    y: span > 0 ? 6 + (1 - (points[i] - min) / span) * (LINE_HEIGHT - 12) : LINE_HEIGHT / 2,
  })
  const d =
    points.length > 1 && width > 0
      ? points
          .map((_, i) => {
            const p = at(i)
            return `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`
          })
          .join('')
      : ''
  const mark = active !== null && d ? at(active) : null
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={styles.week}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {!!d && (
        <Svg width={width} height={LINE_HEIGHT}>
          <Path d={`${d}L${width},${LINE_HEIGHT}L0,${LINE_HEIGHT}Z`} fill={color} fillOpacity={0.07} />
          <Path d={d} stroke={color} strokeOpacity={0.85} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {mark && (
            <>
              <Line x1={mark.x} x2={mark.x} y1={0} y2={LINE_HEIGHT} stroke="rgba(255, 255, 255, 0.75)" strokeWidth={1.5} />
              <Circle cx={mark.x} cy={mark.y} r={5} fill={color} stroke={C.onPrimary} strokeWidth={2} />
            </>
          )}
        </Svg>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  // Down to the card's edge, so the fill under the line meets the bottom (the card clips its rounded corners).
  week: { position: 'absolute', left: 0, right: 0, bottom: 0, height: LINE_HEIGHT },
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
