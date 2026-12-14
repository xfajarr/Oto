import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { TabIcon, isTab, type TabName } from '@/components/TabIcons'
import { C, F } from '@/constants/theme'

// A floating rounded bar: the tabs in one white pill, Otto in his own circle beside it.
// Inside, Dicky's motion: the open tab widens and shows its name, the bubble slides to it, the icon plays its move.
const BAR_HEIGHT = 64
const BAR_GAP = 10 // above the screen's bottom edge, and the scroll room above the bar
const BAR_PAD = 4
const OPEN_WIDTH = 124
const PEEK_EVERY = 6000
// Eases into place without overshooting: no bounce at the end.
const SLIDE = { duration: 320, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System }
// Switching screens busies the UI thread; letting the slide run this long first keeps it from freezing midway.
const NAVIGATE_AFTER_MS = 240

export function tabBarHeight(bottomInset: number) {
  return BAR_HEIGHT + BAR_GAP * 2 + bottomInset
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
  closedWidth,
  onPress,
}: {
  name: TabName
  label: string
  index: number
  focused: boolean
  position: SharedValue<number>
  closedWidth: number
  onPress: () => void
}) {
  const on = useDerivedValue(() => Math.max(0, 1 - Math.abs(position.get() - index)))
  const box = useAnimatedStyle(() => ({ width: closedWidth + on.get() * (OPEN_WIDTH - closedWidth) }))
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
        <OttoArt pose="head" size={BAR_HEIGHT} />
      </Animated.View>
    </PressFeedback>
  )
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [width, setWidth] = useState(0)
  const tabs = state.routes.flatMap((route) => (isTab(route.name) ? [{ ...route, name: route.name }] : []))
  const active = tabs.findIndex((route) => route.key === state.routes[state.index].key)
  const inner = Math.max(0, width - BAR_PAD * 2)
  const closedWidth = tabs.length > 1 ? (inner - OPEN_WIDTH) / (tabs.length - 1) : inner

  const position = useSharedValue(Math.max(active, 0))
  useEffect(() => {
    if (active >= 0) position.set(withTiming(active, SLIDE))
  }, [active, position])
  const bubble = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() * closedWidth }] }))

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.bar,
        { paddingBottom: insets.bottom + BAR_GAP, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right },
      ]}
    >
      <View accessibilityRole="tablist" testID="tab-bar" style={styles.tabs} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <>
            <Animated.View pointerEvents="none" style={[styles.bubble, bubble]} />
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
                  closedWidth={closedWidth}
                  onPress={() => {
                    tapFeedback()
                    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                    if (focused || event.defaultPrevented) return
                    // The slide starts on the tap; the screen follows once it is mostly there.
                    position.set(withTiming(index, SLIDE))
                    setTimeout(() => navigateToTab(route.key), NAVIGATE_AFTER_MS)
                  }}
                />
              )
            })}
          </>
        )}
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
    alignItems: 'center',
    gap: 10,
  },
  tabs: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: BAR_PAD,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    borderColor: C.fill,
    backgroundColor: C.card,
    // Lifts the bar off the content it floats over.
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.08)',
  },
  tab: {
    height: BAR_HEIGHT - 8,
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
  bubble: {
    position: 'absolute',
    top: 6,
    left: BAR_PAD - 1,
    width: OPEN_WIDTH,
    height: BAR_HEIGHT - 14,
    borderRadius: (BAR_HEIGHT - 14) / 2,
    backgroundColor: C.fill,
  },
  ask: {
    width: BAR_HEIGHT,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    overflow: 'hidden',
    backgroundColor: C.sky,
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.08)',
  },
  askArt: {
    transformOrigin: '50% 100%',
  },
})
