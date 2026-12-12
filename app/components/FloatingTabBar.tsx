import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { House, Newspaper, Search, UserRound } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { C, F } from '@/constants/theme'

const ASK_SIZE = 56
const PILL_WIDTH = 56
const BAR_TOP = 12
const INACTIVE = '#8A8A8E'

const MIN_BAR_HEIGHT = 104

export function tabBarHeight(bottomInset: number) {
  return Math.max(MIN_BAR_HEIGHT, 1 + BAR_TOP + ASK_SIZE + bottomInset)
}

const ICONS = { index: House, discover: Search, news: Newspaper, profile: UserRound }

function tapFeedback() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
}

function ActivePill({ x, width }: { x: number; width: number }) {
  const position = useSharedValue(x)
  useEffect(() => {
    position.set(withSpring(x, { damping: 22, stiffness: 280, reduceMotion: ReduceMotion.System }))
  }, [position, x])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() }] }))

  return <Animated.View pointerEvents="none" style={[styles.pill, { width }, style]} />
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const router = useRouter()
  const [width, setWidth] = useState(0)
  const tabWidth = width / state.routes.length
  const pillWidth = Math.min(PILL_WIDTH, tabWidth)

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
        {width > 0 && <ActivePill x={(state.index + 0.5) * tabWidth - pillWidth / 2} width={pillWidth} />}
        {state.routes.map((route, index) => {
          const focused = state.index === index
          const color = focused ? C.text : INACTIVE
          const label = descriptors[route.key].options.title ?? route.name
          const Icon = ICONS[route.name as keyof typeof ICONS]
          return (
            <PressFeedback
              key={route.key}
              haptic={false}
              onPress={() => {
                tapFeedback()
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                if (!focused && !event.defaultPrevented) navigateToTab(route.key)
              }}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              style={styles.tab}
            >
              <View style={styles.icon}>{Icon && <Icon size={24} color={color} strokeWidth={2.2} />}</View>
              <Text numberOfLines={1} style={[styles.label, { color, fontFamily: focused ? F.black : F.bold }]}>
                {label}
              </Text>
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
