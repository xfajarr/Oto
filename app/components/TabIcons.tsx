import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

const SIZE = 28
const OFF = '#8A8A8E'
const OFF_SOFT = '#C9C9CE'
const WOOD = '#5A3420'

/** `on` runs 0..1 as the tab opens; `kick` runs 0..1 once each time it does. */
type IconProps = { on: SharedValue<number>; kick: SharedValue<number> }

function Layers({ on, off, color }: { on: SharedValue<number>; off: ReactNode; color: ReactNode }) {
  const hide = useAnimatedStyle(() => ({ opacity: 1 - on.get() }))
  const show = useAnimatedStyle(() => ({ opacity: on.get() }))
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, hide]}>{off}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, show]}>{color}</Animated.View>
    </>
  )
}

const ROOF = 'M12.2 3.4a2.7 2.7 0 0 1 3.6 0l9.3 8.3a1.8 1.8 0 0 1-1.2 3.1H4.1a1.8 1.8 0 0 1-1.2-3.1z'
const WALL = 'M5.5 12v10.5A2.5 2.5 0 0 0 8 25h12a2.5 2.5 0 0 0 2.5-2.5V12z'

function HomeIcon({ on, kick }: IconProps) {
  const hop = useAnimatedStyle(() => {
    const k = kick.get()
    return {
      transform: [
        { translateY: interpolate(k, [0, 0.2, 0.5, 0.8, 1], [0, 0, -3, 0, 0]) },
        { scaleX: interpolate(k, [0, 0.2, 0.5, 0.8, 1], [1, 1.07, 0.97, 1, 1]) },
        { scaleY: interpolate(k, [0, 0.2, 0.5, 0.8, 1], [1, 0.86, 1.05, 1, 1]) },
      ],
    }
  })
  const door = useAnimatedStyle(() => ({
    transform: [{ scaleX: interpolate(kick.get(), [0, 0.35, 0.6, 1], [1, 0.3, 0.3, 1]) }],
  }))
  const house = (roof: string, wall: string) => (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 28 28">
      <Path d={WALL} fill={wall} />
      <Path d={ROOF} fill={roof} />
      {roof === OFF && <Path d="M11.2 25v-4.2a2.8 2.8 0 0 1 5.6 0V25z" fill={OFF} />}
    </Svg>
  )
  return (
    <Animated.View style={[styles.icon, styles.fromBottom, hop]}>
      <Layers
        on={on}
        off={house(OFF, OFF_SOFT)}
        color={
          <>
            {house('#B5734C', '#F2C79E')}
            <Animated.View style={[styles.door, door]} />
          </>
        }
      />
    </Animated.View>
  )
}

function DiscoverIcon({ on, kick }: IconProps) {
  const seek = useAnimatedStyle(() => {
    const k = kick.get()
    return {
      transform: [
        { translateX: interpolate(k, [0, 0.3, 0.65, 1], [0, -2, 2, 0]) },
        { rotate: `${interpolate(k, [0, 0.3, 0.65, 1], [0, -16, 12, 0])}deg` },
      ],
    }
  })
  const glass = (ring: string, lens: string, grip: string) => (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 28 28">
      <Path d="M18.8 18.8L24 24" stroke={grip} strokeWidth={4.6} strokeLinecap="round" />
      <Circle cx={12.2} cy={12.2} r={8} fill={lens} stroke={ring} strokeWidth={3.2} />
      <Path d="M8.6 11.2a4 4 0 0 1 2.8-2.8" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" fill="none" />
    </Svg>
  )
  return (
    <Animated.View style={[styles.icon, seek]}>
      <Layers on={on} off={glass(OFF, '#E4E4E7', OFF)} color={glass('#3E8FD0', '#CFE7FA', WOOD)} />
    </Animated.View>
  )
}

function NewsIcon({ on, kick }: IconProps) {
  const flip = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(kick.get(), [0, 0.15, 0.6, 1], [0, -9, 3, 0])}deg` }],
  }))
  const first = useAnimatedStyle(() => ({
    transform: [{ scaleX: interpolate(kick.get(), [0, 0.01, 0.6, 1], [1, 0, 1, 1]) }],
  }))
  const second = useAnimatedStyle(() => ({
    transform: [{ scaleX: interpolate(kick.get(), [0, 0.01, 0.4, 1], [1, 0, 0, 1]) }],
  }))
  const paper = (page: string, fold: string) => (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 28 28">
      <Path d="M19 10h4a2.5 2.5 0 0 1 2.5 2.5v9a3.5 3.5 0 0 1-6.5 1.8z" fill={fold} />
      <Path
        d="M6 3.5h12.5A2.5 2.5 0 0 1 21 6v16a3 3 0 0 0 1.2 2.5H6.5a3.5 3.5 0 0 1-3.5-3.5V6.5a3 3 0 0 1 3-3z"
        fill={page}
      />
      <Rect x={6.6} y={7.4} width={10.8} height={5.4} rx={1.4} fill="#FFFFFF" />
    </Svg>
  )
  return (
    <Animated.View style={[styles.icon, styles.fromBottom, flip]}>
      <Layers on={on} off={paper(OFF, OFF_SOFT)} color={paper('#16A36A', '#0F7F52')} />
      <Animated.View style={[styles.line, { top: 15.6, width: 10.8 }, first]} />
      <Animated.View style={[styles.line, { top: 19.6, width: 7.6 }, second]} />
    </Animated.View>
  )
}

// You: Otto's palette on a person, who gives a small nod when the tab opens.
function ProfileIcon({ on, kick }: IconProps) {
  const nod = useAnimatedStyle(() => {
    const k = kick.get()
    return {
      transform: [
        { translateY: interpolate(k, [0, 0.25, 0.55, 1], [0, -2.5, 0.5, 0]) },
        { rotate: `${interpolate(k, [0, 0.25, 0.55, 1], [0, -8, 5, 0])}deg` },
      ],
    }
  })
  const person = (head: string, body: string) => (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 28 28">
      <Path d="M4.5 24.2c0-5 4.2-8.7 9.5-8.7s9.5 3.7 9.5 8.7a1.3 1.3 0 0 1-1.3 1.3H5.8a1.3 1.3 0 0 1-1.3-1.3z" fill={body} />
      <Circle cx={14} cy={8.6} r={5.6} fill={head} />
    </Svg>
  )
  return (
    <Animated.View style={[styles.icon, styles.fromBottom, nod]}>
      <Layers on={on} off={person(OFF, OFF_SOFT)} color={person('#B5734C', '#7FBFF0')} />
    </Animated.View>
  )
}

const ICONS = { index: HomeIcon, discover: DiscoverIcon, news: NewsIcon, profile: ProfileIcon }
export type TabName = keyof typeof ICONS
export const isTab = (name: string): name is TabName => name in ICONS

export function TabIcon({ name, focused, on }: { name: TabName; focused: boolean; on: SharedValue<number> }) {
  const kick = useSharedValue(0)
  useEffect(() => {
    if (!focused) return
    kick.set(0)
    kick.set(withTiming(1, { duration: 620, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }))
  }, [focused, kick])
  const Icon = ICONS[name]
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants">
      <Icon on={on} kick={kick} />
    </View>
  )
}

const styles = StyleSheet.create({
  icon: { width: SIZE, height: SIZE },
  fromBottom: { transformOrigin: '50% 100%' },
  door: {
    position: 'absolute',
    left: 11.2,
    top: 18,
    width: 5.6,
    height: 7,
    borderTopLeftRadius: 2.8,
    borderTopRightRadius: 2.8,
    backgroundColor: WOOD,
    transformOrigin: '0% 50%',
  },
  line: {
    position: 'absolute',
    left: 6.6,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
    transformOrigin: '0% 50%',
  },
})
