import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { House, Newspaper, Search, UserRound } from 'lucide-react-native'
import { type ReactNode, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { GLIDE } from '@/components/ui'
import { scheduleOnRN } from 'react-native-worklets'
import { C, F } from '@/constants/theme'

const ASK_SIZE = 56
const PILL_WIDTH = 56
const BAR_TOP = 12
const INACTIVE = '#8A8A8E'

const MIN_BAR_HEIGHT = 104
// Shorter than the shared glide: the screen waits for it.
const TAB_GLIDE = { ...GLIDE, duration: 260 }

export function tabBarHeight(bottomInset: number) {
  return Math.max(MIN_BAR_HEIGHT, 1 + BAR_TOP + ASK_SIZE + bottomInset)
}

const ICONS = { index: House, discover: Search, news: Newspaper, profile: UserRound }

function tapFeedback() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
}

/** Slides under the tabs; `pos` is the selected index as a float, so it can sit between tabs mid-glide. */
function ActivePill({ pos, tabWidth, width }: { pos: SharedValue<number>; tabWidth: number; width: number }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (pos.get() + 0.5) * tabWidth - width / 2 }] }))
  return <Animated.View pointerEvents="none" style={[styles.pill, { width }, style]} />
}

/** The active look fades in as the pill arrives, instead of switching when navigation lands. */
function Lit({ pos, index, children }: { pos: SharedValue<number>; index: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(pos.get() - index)) }))
  return <Animated.View style={[StyleSheet.absoluteFill, styles.tabFace, style]}>{children}</Animated.View>
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const router = useRouter()
  const [width, setWidth] = useState(0)
  const tabWidth = width / state.routes.length
  const pillWidth = Math.min(PILL_WIDTH, tabWidth)
  // The glide starts on the tap itself, so a screen that is slow to mount can't hold the pill back.
  const pos = useSharedValue(state.index)
  useEffect(() => {
    pos.set(withTiming(state.index, TAB_GLIDE))
  }, [pos, state.index])

  return (
    <View
      style={[
        styles.bar,
        {
          height: tabBarHeight(insets.bottom),
          paddingBottom: insets.bottom,
          paddingLeft: 12 + insets.left,
          paddingRight: 24 + insets.right,
        },
      ]}
    >
      <View
        accessibilityRole="tablist"
        style={styles.tabs}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width > 0 && <ActivePill pos={pos} tabWidth={tabWidth} width={pillWidth} />}
        {state.routes.map((route, index) => {
          const focused = state.index === index
          const label = descriptors[route.key].options.title ?? route.name
          const Icon = ICONS[route.name as keyof typeof ICONS]
          return (
            <PressFeedback
              key={route.key}
              haptic={false}
              onPress={() => {
                tapFeedback()
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                if (focused || event.defaultPrevented) return
                // Switching screens busies the UI thread, so the screen changes once the pill lands.
                pos.set(withTiming(index, TAB_GLIDE, (done) => done && scheduleOnRN(navigateToTab, route.key)))
              }}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              style={styles.tab}
            >
              <View style={styles.tabFace}>
                <View style={styles.icon}>{Icon && <Icon size={24} color={INACTIVE} strokeWidth={2.2} />}</View>
                <Text numberOfLines={1} style={[styles.label, { color: INACTIVE, fontFamily: F.bold }]}>
                  {label}
                </Text>
              </View>
              <Lit pos={pos} index={index}>
                <View style={styles.icon}>{Icon && <Icon size={24} color={C.text} strokeWidth={2.2} />}</View>
                <Text numberOfLines={1} style={[styles.label, { color: C.text, fontFamily: F.black }]}>
                  {label}
                </Text>
              </Lit>
            </PressFeedback>
          )
        })}
      </View>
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
        <OttoArt pose="head" size={ASK_SIZE} />
      </PressFeedback>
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
    gap: 12,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.fill,
    paddingTop: BAR_TOP,
  },
  tabs: {
    flex: 1,
    flexDirection: 'row',
    paddingTop: 2,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  tabFace: { alignItems: 'center', gap: 4 },
  icon: {
    height: 32,
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
  },
  pill: {
    position: 'absolute',
    top: 2,
    left: 0,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.fill,
  },
  ask: {
    width: ASK_SIZE,
    height: ASK_SIZE,
    borderRadius: ASK_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: C.sky,
  },
})
