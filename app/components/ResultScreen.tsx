import * as Haptics from 'expo-haptics'
import { type ReactNode, useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path } from 'react-native-svg'
import { OttoArt } from '@/components/OttoArt'
import { Attribution, T } from '@/components/ui'
import { C } from '@/constants/theme'

const APath = Animated.createAnimatedComponent(Path)

type Kind = 'success' | 'error' | 'pending'
const ART_SIZE = 168

// Dash lengths let each stroke draw in without scaling the artwork.
const CHECK = { d: 'M30 52 L44 66 L72 38', len: 60 }
const CROSS = { d: 'M36 36 L64 64 M64 36 L36 64', len: 80 }

function PendingMark() {
  const reduce = useReducedMotion()
  const spin = useSharedValue(0)
  useEffect(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
    if (reduce) return
    spin.set(withRepeat(withTiming(360, { duration: 1100, easing: Easing.linear }), -1, false))
    return () => cancelAnimation(spin)
  }, [spin, reduce])
  const arc = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get()}deg` }] }))
  return (
    <View>
      <View style={styles.art}>
        <OttoArt pose="listen" size={ART_SIZE} accessible={false} />
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, arc]}>
        <Svg width={ART_SIZE} height={ART_SIZE} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={48} stroke={C.fill} strokeWidth={2} fill="none" />
          <Circle
            cx={50}
            cy={50}
            r={48}
            stroke={C.text}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            strokeDasharray="84 302"
          />
        </Svg>
      </Animated.View>
    </View>
  )
}

function Mark({ kind }: { kind: 'success' | 'error' }) {
  const reduce = useReducedMotion()
  const mark = kind === 'success' ? CHECK : CROSS
  const show = useSharedValue(reduce ? 1 : 0)
  const draw = useSharedValue(reduce ? 1 : 0)

  useEffect(() => {
    if (!reduce) {
      show.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }))
      draw.set(withDelay(180, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })))
    }
    Haptics.notificationAsync(
      kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    ).catch(() => {})
  }, [show, draw, kind, reduce])

  const fade = useAnimatedStyle(() => ({ opacity: show.get() }))
  const strokeProps = useAnimatedProps(() => ({ strokeDashoffset: mark.len * (1 - draw.get()) }))

  return (
    <Animated.View style={fade}>
      <View style={styles.art}>
        <OttoArt pose={kind === 'success' ? 'happy' : 'head'} size={ART_SIZE} accessible={false} />
      </View>
      <View style={[styles.badge, { backgroundColor: kind === 'success' ? C.text : C.down }]}>
        <Svg width={44} height={44} viewBox="0 0 100 100">
          <APath
            d={mark.d}
            stroke={C.onPrimary}
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={mark.len}
            animatedProps={strokeProps}
          />
        </Svg>
      </View>
    </Animated.View>
  )
}

export function ResultScreen({
  kind,
  title,
  body,
  details,
  actions,
}: {
  kind: Kind
  title: string
  body: string
  details?: [string, string][]
  actions: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + 24,
        paddingBottom: Math.max(insets.bottom, 12) + 8,
        paddingHorizontal: 24,
      }}
    >
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingBottom: 24 }}>
        {kind === 'pending' ? <PendingMark /> : <Mark kind={kind} />}
        <Animated.View
          entering={FadeInDown.delay(250).duration(300).reduceMotion(ReduceMotion.System)}
          style={{ alignItems: 'center', gap: 8 }}
        >
          <T v="display" style={{ textAlign: 'center' }}>
            {title}
          </T>
          <T color={C.muted} style={{ textAlign: 'center', maxWidth: 320 }}>
            {body}
          </T>
        </Animated.View>
        {details && (
          <Animated.View
            entering={FadeInDown.delay(380).duration(300).reduceMotion(ReduceMotion.System)}
            style={{ alignSelf: 'stretch', backgroundColor: C.group, borderRadius: 20, paddingHorizontal: 16 }}
          >
            {details.map(([k, v], i) => (
              <View
                key={k}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: 14,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.fill,
                }}
              >
                <T color={C.muted} numberOfLines={1} style={{ flexShrink: 0, marginRight: 12 }}>
                  {k}
                </T>
                <T v="bodyB" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {v}
                </T>
              </View>
            ))}
          </Animated.View>
        )}
        {kind === 'success' && <Attribution />}
      </View>
      <View style={{ gap: 8 }}>{actions}</View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  art: {
    backgroundColor: C.sky,
    borderRadius: ART_SIZE / 2,
    overflow: 'hidden',
  },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    borderRadius: 22,
  },
})
