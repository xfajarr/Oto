import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { C, F } from '@/constants/theme'

const TAB_HEIGHT = 60
const TAB_INSET = 8
const MARK_WIDTH = 28
const OTTO_HEIGHT = 52
const OTTO_GAP = 16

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

function ActiveMark({ x }: { x: number }) {
  const position = useSharedValue(x)
  useEffect(() => {
    position.set(withSpring(x, { damping: 22, stiffness: 280, reduceMotion: ReduceMotion.System }))
  }, [position, x])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() }] }))

  return <Animated.View pointerEvents="none" style={[styles.mark, style]} />
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [width, setWidth] = useState(0)

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: insets.bottom, paddingLeft: TAB_INSET + insets.left, paddingRight: TAB_INSET + insets.right },
      ]}
    >
      <View style={styles.tabs} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {state.routes.map((route, index) => {
          const focused = state.index === index
          const color = focused ? C.primary : C.tertiary
          const label = descriptors[route.key].options.title ?? route.name
          return (
            <Pressable
              key={route.key}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
                if (!focused && !event.defaultPrevented) navigateToTab(route.key)
              }}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
            >
              <TabIcon name={route.name} color={color} />
              <Text numberOfLines={1} style={[styles.label, { color }]}>
                {label}
              </Text>
            </Pressable>
          )
        })}
        {width > 0 && <ActiveMark x={((state.index + 0.5) * width) / state.routes.length - MARK_WIDTH / 2} />}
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
      style={{ position: 'absolute', right: 24 + insets.right, bottom: TAB_HEIGHT + insets.bottom + OTTO_GAP }}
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
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  tabs: {
    flexDirection: 'row',
    height: TAB_HEIGHT - 1,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 12,
    gap: 4,
  },
  tabPressed: {
    opacity: 0.6,
  },
  label: {
    fontFamily: F.bold,
    fontSize: 11,
    lineHeight: 16,
  },
  mark: {
    position: 'absolute',
    top: -1,
    left: 0,
    width: MARK_WIDTH,
    height: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: C.accent,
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
