import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  type SharedValue,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { C, F } from '@/constants/theme'

// Floating sky pill: sits on the page with a margin on every side, the active tab gets a white bubble.
const PILL_HEIGHT = 64
const PILL_PAD = 6 // space between the pill edge and the active bubble
const BAR_TOP = 6
const BAR_BOTTOM = 8 // added to the safe-area inset
const BAR_HEIGHT = BAR_TOP + PILL_HEIGHT + BAR_BOTTOM
const OTTO_HEIGHT = 52
const OTTO_GAP = 12

// The bar takes up layout space. Scroll content only needs to clear the pill above it.
export const TAB_SPACE = OTTO_HEIGHT + OTTO_GAP

function TabIcon({ name, color }: { name: string; color: string }) {
  return (
    <Svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === 'index' && <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />}
      {name === 'discover' && (
        <>
          <Circle cx={11} cy={11} r={7} />
          <Path d="M20 20l-4-4" />
        </>
      )}
      {name === 'news' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={3} />
          <Path d="M8 9h8M8 13h8M8 17h5" />
        </>
      )}
      {name === 'profile' && (
        <>
          <Circle cx={12} cy={8} r={4} />
          <Path d="M4 21a8 8 0 0 1 16 0" />
        </>
      )}
    </Svg>
  )
}

// One glide for the bubble and the colour fade: ease-out, no bounce. Reduced motion jumps straight there.
const GLIDE = { duration: 360, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System }

/** White bubble behind the active tab. `pos` is the active tab index as a float, so it slides between tabs. */
function ActiveBubble({ pos, tabWidth }: { pos: SharedValue<number>; tabWidth: number }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: pos.get() * tabWidth }] }))
  return <Animated.View pointerEvents="none" style={[styles.bubble, { width: tabWidth }, style]} />
}

function TabFace({ name, label, color }: { name: string; label: string; color: string }) {
  return (
    <>
      <TabIcon name={name} color={color} />
      <Text numberOfLines={1} style={[styles.label, { color }]}>
        {label}
      </Text>
    </>
  )
}

/** The tab drawn twice: muted below, blue on top, the blue one fading in as the bubble arrives. */
function TabContent({
  pos,
  index,
  name,
  label,
}: {
  pos: SharedValue<number>
  index: number
  name: string
  label: string
}) {
  const active = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(pos.get() - index)) }))
  return (
    <>
      <TabFace name={name} label={label} color={C.onSky} />
      <Animated.View pointerEvents="none" style={[styles.tabFace, active]}>
        <TabFace name={name} label={label} color={C.primary} />
      </Animated.View>
    </>
  )
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [width, setWidth] = useState(0)
  const tabWidth = width / state.routes.length
  const pos = useSharedValue(state.index)

  // Follows navigation that did not start from a tap here (back button, links). Same target = no restart.
  useEffect(() => {
    pos.set(withTiming(state.index, GLIDE))
  }, [pos, state.index])

  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: insets.bottom + BAR_BOTTOM,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
        },
      ]}
    >
      <View style={styles.pill}>
        <View style={styles.tabs} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 && <ActiveBubble pos={pos} tabWidth={tabWidth} />}
          {state.routes.map((route, index) => {
            const focused = state.index === index
            const label = descriptors[route.key].options.title ?? route.name
            return (
              <Pressable
                key={route.key}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                  if (focused || event.defaultPrevented) return
                  // Start the glide on the tap, not after the next screen has rendered.
                  pos.set(withTiming(index, GLIDE))
                  navigateToTab(route.key)
                }}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: focused }}
                style={styles.tab}
              >
                <TabContent pos={pos} index={index} name={route.name} label={label} />
              </Pressable>
            )
          })}
        </View>
      </View>
    </View>
  )
}

export function AskOtto() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const scale = useSharedValue(1)
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
        router.push('/call')
      }}
      onPressIn={() => scale.set(withTiming(0.96, { duration: 80, reduceMotion: ReduceMotion.System }))}
      onPressOut={() => scale.set(withTiming(1, { duration: 120, reduceMotion: ReduceMotion.System }))}
      accessibilityRole="button"
      accessibilityLabel="Ask Otto"
      style={{ position: 'absolute', right: 24 + insets.right, bottom: BAR_HEIGHT + insets.bottom + OTTO_GAP }}
    >
      <Animated.View style={[styles.otto, pressStyle]}>
        <Image
          source={require('@/assets/brand/otto_head.svg')}
          style={styles.ottoHead}
          contentFit="contain"
          accessible={false}
        />
        <Text style={styles.ottoLabel}>Ask Otto</Text>
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: C.bg,
    paddingTop: BAR_TOP,
  },
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    backgroundColor: C.surfaceSkyLight,
    padding: PILL_PAD,
    // The one floating surface on the page, so it is the one that gets elevation.
    boxShadow: '0 6px 18px rgba(31, 79, 160, 0.14)',
  },
  tabs: {
    flex: 1,
    flexDirection: 'row',
  },
  bubble: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: (PILL_HEIGHT - PILL_PAD * 2) / 2,
    backgroundColor: C.card,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabFace: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: {
    fontFamily: F.bold,
    fontSize: 11,
    lineHeight: 15,
  },
  otto: {
    height: OTTO_HEIGHT,
    borderRadius: OTTO_HEIGHT / 2,
    backgroundColor: C.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 6,
    paddingRight: 20,
    boxShadow: '0 8px 20px rgba(0, 0, 0, 0.12), 0 2px 4px rgba(0, 0, 0, 0.06)',
  },
  ottoHead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.bg,
  },
  ottoLabel: {
    color: C.onPrimary,
    fontFamily: F.bold,
    fontSize: 15,
  },
})
