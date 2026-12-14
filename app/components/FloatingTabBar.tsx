import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { type ReactNode, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { type SharedValue, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { TabIcon, isTab } from '@/components/TabIcons'
import { GLIDE } from '@/components/ui'
import { scheduleOnRN } from 'react-native-worklets'
import { C, F } from '@/constants/theme'

// A floating rounded bar: the tabs in one white pill, Otto in his own circle beside it.
const BAR_HEIGHT = 64
const BAR_GAP = 10 // above the screen's bottom edge, and the scroll room above the bar
const BUBBLE_INSET = 6
const BUBBLE_MAX = 84
const INACTIVE = '#8A8A8E'
// Shorter than the shared glide: the screen waits for it.
const TAB_GLIDE = { ...GLIDE, duration: 260 }

export function tabBarHeight(bottomInset: number) {
  return BAR_HEIGHT + BAR_GAP * 2 + bottomInset
}


function tapFeedback() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
}

/** Slides under the tabs; `pos` is the selected index as a float, so it can sit between tabs mid-glide. */
function ActivePill({ pos, tabWidth, width }: { pos: SharedValue<number>; tabWidth: number; width: number }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (pos.get() + 0.5) * tabWidth - width / 2 }] }))
  return <Animated.View pointerEvents="none" style={[styles.pill, { width }, style]} />
}

/** Otto's tab icon: its colour follows the sliding pill, and it gives its small motion once the tab opens. */
function TabGlyph({ pos, index, name, focused }: { pos: SharedValue<number>; index: number; name: string; focused: boolean }) {
  const on = useDerivedValue(() => Math.max(0, 1 - Math.abs(pos.get() - index)))
  return <View style={styles.icon}>{isTab(name) && <TabIcon name={name} focused={focused} on={on} />}</View>
}

/** The active label fades in as the pill arrives (and the plain one out, so the two never overlap). */
function Lit({ pos, index, children }: { pos: SharedValue<number>; index: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(pos.get() - index)) }))
  // Wider than the plain label it sits on: the heavier weight would otherwise be cut short.
  return <Animated.View style={[styles.litLabel, style]}>{children}</Animated.View>
}
function Unlit({ pos, index, children }: { pos: SharedValue<number>; index: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(pos.get() - index)) }))
  return <Animated.View style={style}>{children}</Animated.View>
}

export function FloatingTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const router = useRouter()
  const [width, setWidth] = useState(0)
  const tabWidth = (width - 8) / state.routes.length // inside the 4px side padding
  const pillWidth = Math.min(BUBBLE_MAX, tabWidth - 4)
  // The glide starts on the tap itself, so a screen that is slow to mount can't hold the pill back.
  const pos = useSharedValue(state.index)
  useEffect(() => {
    pos.set(withTiming(state.index, TAB_GLIDE))
  }, [pos, state.index])

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.bar,
        {
          paddingBottom: insets.bottom + BAR_GAP,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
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
                <TabGlyph pos={pos} index={index} name={route.name} focused={focused} />
                <View>
                  <Unlit pos={pos} index={index}>
                    <Text numberOfLines={1} style={[styles.label, { color: INACTIVE, fontFamily: F.bold }]}>
                      {label}
                    </Text>
                  </Unlit>
                  <Lit pos={pos} index={index}>
                    <Text numberOfLines={1} style={[styles.label, { color: C.text, fontFamily: F.black }]}>
                      {label}
                    </Text>
                  </Lit>
                </View>
              </View>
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
        <OttoArt pose="head" size={BAR_HEIGHT} />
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
    alignItems: 'center',
    gap: 10,
  },
  tabs: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    paddingHorizontal: 4,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    borderColor: C.fill,
    backgroundColor: C.card,
    // Lifts the bar off the content it floats over.
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.08)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabFace: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  litLabel: { position: 'absolute', top: 0, bottom: 0, left: -24, right: -24, alignItems: 'center' },
  icon: {
    height: 28,
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
  },
  pill: {
    position: 'absolute',
    top: BUBBLE_INSET - 1,
    left: 4,
    height: BAR_HEIGHT - BUBBLE_INSET * 2,
    borderRadius: (BAR_HEIGHT - BUBBLE_INSET * 2) / 2,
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
})
