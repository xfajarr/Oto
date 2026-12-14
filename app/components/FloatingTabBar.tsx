import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { useEffect } from 'react'
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { TabIcon, isTab, type TabName } from '@/components/TabIcons'
import { C, F } from '@/constants/theme'

const ASK_SIZE = 56
const OPEN_WIDTH = 132
const GAP = 16
const SIDE = 24
const BAR_TOP = 12
const PEEK_EVERY = 6000

const MIN_BAR_HEIGHT = 104

export function tabBarHeight(bottomInset: number) {
  return Math.max(MIN_BAR_HEIGHT, 1 + BAR_TOP + ASK_SIZE + bottomInset)
}

function tapFeedback() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
}

function Tab({
  name,
  label,
  index,
  focused,
  position,
  shown,
  closedWidth,
  evenWidth,
  onPress,
}: {
  name: TabName
  label: string
  index: number
  focused: boolean
  position: SharedValue<number>
  shown: SharedValue<number>
  closedWidth: number
  evenWidth: number
  onPress: () => void
}) {
  const on = useDerivedValue(() => shown.get() * Math.max(0, 1 - Math.abs(position.get() - index)))
  const box = useAnimatedStyle(() => ({
    width: interpolate(shown.get(), [0, 1], [evenWidth, closedWidth]) + on.get() * (OPEN_WIDTH - closedWidth),
  }))
  const text = useAnimatedStyle(() => ({
    maxWidth: on.get() * 80,
    marginLeft: on.get() * 8,
    opacity: on.get() * on.get(),
  }))
  return (
    <Animated.View style={box}>
      <PressFeedback
        haptic={false}
        scale
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        style={styles.tab}
      >
        <TabIcon name={name} focused={focused} on={on} />
        <Animated.View style={[styles.labelBox, text]}>
          <Text numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1.15} style={styles.label}>
            {label}
          </Text>
        </Animated.View>
      </PressFeedback>
    </Animated.View>
  )
}

function AskOtto() {
  const router = useRouter()
  const reduced = useReducedMotion()
  const peek = useSharedValue(0)
  // A timer, not an endless animation: the bar is always on screen and should cost nothing between peeks.
  useEffect(() => {
    if (reduced) return
    const timer = setInterval(() => {
      peek.set(0)
      peek.set(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }))
    }, PEEK_EVERY)
    return () => clearInterval(timer)
  }, [reduced, peek])
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(peek.get(), [0, 0.2, 0.45, 0.7, 1], [0, 7, -3, -2, 0]) },
      { rotate: `${interpolate(peek.get(), [0, 0.2, 0.45, 0.7, 1], [0, 0, -5, 5, 0])}deg` },
    ],
  }))
  return (
    <PressFeedback
      haptic={false}
      scale
      onPress={() => {
        tapFeedback()
        router.push('/call')
      }}
      accessibilityRole="button"
      accessibilityLabel="Ask Otto"
      style={styles.ask}
    >
      <Animated.View style={[styles.askArt, style]}>
        <OttoArt pose="head" size={ASK_SIZE} />
      </Animated.View>
    </PressFeedback>
  )
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const window = useWindowDimensions()
  // You is a tab screen without a button here: Home's header opens it.
  const tabs = state.routes.flatMap((route) => (isTab(route.name) ? [{ ...route, name: route.name }] : []))
  const current = state.routes[state.index].key
  const active = tabs.findIndex((route) => route.key === current)
  const width = window.width - insets.left - insets.right - SIDE * 2 - ASK_SIZE - GAP
  const closedWidth = (width - OPEN_WIDTH) / (tabs.length - 1)

  const position = useSharedValue(Math.max(active, 0))
  const shown = useSharedValue(active < 0 ? 0 : 1)
  useEffect(() => {
    shown.set(withTiming(active < 0 ? 0 : 1, { duration: 200, reduceMotion: ReduceMotion.System }))
    if (active >= 0)
      position.set(withSpring(active, { mass: 1, damping: 24, stiffness: 260, reduceMotion: ReduceMotion.System }))
  }, [active, position, shown])
  const pill = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateX: position.get() * closedWidth }],
  }))

  return (
    <View
      style={[
        styles.bar,
        {
          height: tabBarHeight(insets.bottom),
          paddingBottom: insets.bottom,
          paddingLeft: SIDE + insets.left,
          paddingRight: SIDE + insets.right,
        },
      ]}
    >
      <View accessibilityRole="tablist" style={[styles.tabs, { width }]}>
        <Animated.View pointerEvents="none" style={[styles.pill, pill]} />
        {tabs.map((route, index) => {
          const focused = index === active
          return (
            <Tab
              key={route.key}
              name={route.name}
              label={descriptors[route.key].options.title ?? route.name}
              index={index}
              focused={focused}
              position={position}
              shown={shown}
              closedWidth={closedWidth}
              evenWidth={width / tabs.length}
              onPress={() => {
                tapFeedback()
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                if (!focused && !event.defaultPrevented) navigateToTab(route.key)
              }}
            />
          )
        })}
      </View>
      <AskOtto />
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.fill,
    paddingTop: BAR_TOP,
  },
  tabs: {
    height: ASK_SIZE,
    flexDirection: 'row',
  },
  tab: {
    height: ASK_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelBox: {
    overflow: 'hidden',
  },
  label: {
    color: C.text,
    fontFamily: F.black,
    fontSize: 15,
    lineHeight: 20,
    includeFontPadding: false,
  },
  pill: {
    position: 'absolute',
    top: 4,
    left: 0,
    width: OPEN_WIDTH,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.fill,
  },
  ask: {
    width: ASK_SIZE,
    height: ASK_SIZE,
    borderRadius: ASK_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: C.sky,
  },
  askArt: {
    transformOrigin: '50% 100%',
  },
})
