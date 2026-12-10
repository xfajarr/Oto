import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs'
import { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Otter } from '@/components/Otter'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { C, F } from '@/constants/theme'

const INK = '#16324A'
const BLUE = '#2A74B8'

/** Outline when idle, solid blue with white details when active. */
function TabIcon({ name, active }: { name: string; active: boolean }) {
  const c = active ? BLUE : INK
  const fill = active ? BLUE : 'none'
  const inner = active ? '#FFFFFF' : INK
  const common = { stroke: c, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {name === 'index' && (
        <>
          <Path d="M4.5 10.5L12 4.5l7.5 6V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19z" fill={fill} {...common} />
          <Path d="M10 20.5v-4.5a2 2 0 0 1 4 0v4.5" fill="none" {...common} stroke={inner} />
        </>
      )}
      {name === 'discover' && (
        <>
          <Circle cx={12} cy={12} r={9} fill={fill} {...common} />
          <Path d="M15.5 8.5l-2 5-5 2 2-5z" fill={inner} stroke={inner} strokeWidth={1.5} strokeLinejoin="round" />
        </>
      )}
      {name === 'news' && (
        <>
          <Rect x={3} y={5} width={18} height={15} rx={3} fill={fill} {...common} />
          <Path d="M7 10h10M7 14h6" fill="none" {...common} stroke={inner} />
        </>
      )}
      {name === 'profile' && (
        <>
          <Circle cx={12} cy={8.5} r={4} fill={fill} {...common} />
          <Path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5z" fill={fill} {...common} />
        </>
      )}
    </Svg>
  )
}

const LABELS: Record<string, string> = {
  index: 'Home',
  discover: 'Discover',
  radio: 'Radio',
  news: 'News',
  profile: 'You',
}

/** Icon over label. The active tile is drawn once by the bar and glides between tabs. */
function Tab({ name, focused, onPress }: { name: string; focused: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        if (!focused) Haptics.selectionAsync().catch(() => {})
        onPress()
      }}
      accessibilityRole="button"
      accessibilityLabel={LABELS[name]}
      accessibilityState={{ selected: focused }}
      style={{ width: 62, height: 56, alignItems: 'center', justifyContent: 'center', gap: 3 }}
    >
      <TabIcon name={name} active={focused} />
      <Text
        numberOfLines={1}
        style={{ fontFamily: focused ? F.black : F.bold, fontSize: 11.5, lineHeight: 14, color: focused ? BLUE : INK }}
      >
        {LABELS[name]}
      </Text>
    </Pressable>
  )
}

const GLIDE = { duration: 280, easing: Easing.out(Easing.cubic) }

/** The one sky tile behind the active tab; slides (no bounce) when the tab changes. */
// Fixed geometry of the pill: padding 6, tab 62 wide, gap 2, orb slot 76 after the second tab.
const TAB_W = 62
const slotX = (slot: number) => 6 + slot * (TAB_W + 2) + (slot >= 2 ? 76 + 2 : 0)
// Remember where the tile was, so it still glides if the bar remounts on a screen change.
let lastX = -1

function Glider({ x }: { x: number }) {
  const sx = useSharedValue(lastX < 0 ? x : lastX)
  useEffect(() => {
    sx.set(withTiming(x, GLIDE))
    lastX = x
  }, [x, sx])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: sx.get() }] }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 6,
          width: TAB_W,
          height: 56,
          borderRadius: 18,
          backgroundColor: '#E6F2FC',
        },
        style,
      ]}
    />
  )
}

const ORB = 60
const LIP = 4

/** Raised 3D orb with Otto in headphones; shares the pill's border so it reads as part of the bar. */
function RadioOrb() {
  const router = useRouter()
  const reduce = useReducedMotion()
  const press = useSharedValue(0)
  const bob = useSharedValue(0)
  useEffect(() => {
    if (reduce) return
    bob.set(withRepeat(withSequence(withTiming(-2, { duration: 1400 }), withTiming(0, { duration: 1400 })), -1))
  }, [bob, reduce])
  const face = useAnimatedStyle(() => ({
    borderBottomWidth: LIP - press.get(),
    transform: [{ translateY: press.get() }],
  }))
  const otto = useAnimatedStyle(() => ({ transform: [{ translateY: bob.get() }] }))
  return (
    <Pressable
      onPress={() => router.push('/radio')}
      onPressIn={() => {
        press.set(withTiming(LIP, { duration: 70 }))
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      }}
      onPressOut={() => press.set(withTiming(0, { duration: 110 }))}
      accessibilityRole="button"
      accessibilityLabel="Play Morning Radio"
      style={{ width: 76, height: 56, alignItems: 'center' }}
    >
      <View
        style={{
          position: 'absolute',
          top: -32,
          padding: 4,
          borderRadius: 99,
          backgroundColor: '#FFFFFF',
          borderWidth: 2,
          borderBottomWidth: 5,
          borderColor: C.border,
        }}
      >
        <Animated.View
          style={[
            {
              width: ORB,
              height: ORB,
              borderRadius: ORB / 2,
              backgroundColor: C.primary,
              borderColor: '#4F9AD6',
              alignItems: 'center',
              justifyContent: 'flex-end',
              overflow: 'hidden',
            },
            face,
          ]}
        >
          <Animated.View style={[{ marginBottom: -6 }, otto]}>
            <Otter size={56} phones />
          </Animated.View>
        </Animated.View>
        <View
          style={{
            position: 'absolute',
            right: -6,
            bottom: -6,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: C.accent,
            borderWidth: 2,
            borderColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Svg width={10} height={10} viewBox="0 0 10 10">
            <Path d="M2.5 1.5v7l6-3.5z" fill="#7A5300" stroke="#7A5300" strokeWidth={1} strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
    </Pressable>
  )
}

/** Floating 3D pill: Home, Discover, [Radio orb], News, You. Overlays the screen; screens pad by TAB_SPACE. */
export const TAB_SPACE = 120
export function FloatingTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const items = state.routes.map((route, i) => ({ route, focused: state.index === i }))
  const press = (route: (typeof items)[number]['route'], focused: boolean) => {
    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
    if (!focused && !e.defaultPrevented) navigateToTab(route.key)
  }
  const tabs = items.filter((it) => LABELS[it.route.name])
  const tab = (it: (typeof items)[number]) =>
    LABELS[it.route.name] ? (
      <Tab key={it.route.key} name={it.route.name} focused={it.focused} onPress={() => press(it.route, it.focused)} />
    ) : null
  const slot = tabs.findIndex((it) => it.focused)
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: insets.bottom + 12,
        alignItems: 'center',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 2,
          backgroundColor: '#FFFFFF',
          borderWidth: 2,
          borderBottomWidth: 5,
          borderColor: C.border,
          borderRadius: 30,
          padding: 6,
        }}
      >
        {slot >= 0 && <Glider x={slotX(slot)} />}
        {items.slice(0, 2).map(tab)}
        <RadioOrb />
        {items.slice(2).map(tab)}
      </View>
    </View>
  )
}
