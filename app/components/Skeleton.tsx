import { createContext, ReactNode, useContext, useEffect, useMemo } from 'react'
import { DimensionValue, StyleProp, View, ViewStyle } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { C } from '@/constants/theme'

type Clock = { progress: SharedValue<number> | null; dark: boolean }
const ClockCtx = createContext<Clock>({ progress: null, dark: false })

/** One shimmer clock for every Bone inside, so they sweep in sync. Static when reduced motion is on. */
export function Shimmer({ dark = false, children }: { dark?: boolean; children: ReactNode }) {
  const reduced = useReducedMotion()
  const progress = useSharedValue(0)
  useEffect(() => {
    if (reduced) return
    progress.set(0)
    progress.set(withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false))
    return () => cancelAnimation(progress)
  }, [reduced, progress])
  const value = useMemo(() => ({ progress: reduced ? null : progress, dark }), [reduced, progress, dark])
  return <ClockCtx.Provider value={value}>{children}</ClockCtx.Provider>
}

/** Skeleton block with a soft light band sweeping across. */
export function Bone({
  w = '100%',
  h,
  r = 8,
  base,
  style,
}: {
  w?: DimensionValue
  h: number
  r?: number
  base?: string
  style?: StyleProp<ViewStyle>
}) {
  const { progress, dark } = useContext(ClockCtx)
  const width = useSharedValue(0)
  const band = useAnimatedStyle(() => ({
    width: width.get() * 0.6,
    transform: [{ translateX: interpolate(progress ? progress.get() : 0, [0, 1], [-width.get() * 0.6, width.get()]) }],
  }))
  return (
    <View
      accessible={false}
      onLayout={(e) => width.set(e.nativeEvent.layout.width)}
      style={[
        {
          width: w,
          height: h,
          borderRadius: r,
          backgroundColor: base ?? (dark ? C.darkSurface : C.surface),
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {progress && (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0 }, band]}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={dark ? 0.1 : 0.7} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#sweep)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  )
}
