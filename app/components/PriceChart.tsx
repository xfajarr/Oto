import { useEffect } from 'react'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { LiveChart, type LiveChartPoint } from 'react-native-livechart'
import { C } from '@/constants/theme'

/** Historical (non-ticking) line chart with scrubbing, fed by /v1/assets/:id/chart. */
export function PriceChart({
  points,
  up,
  tfKey,
  loading = false,
}: {
  points: LiveChartPoint[]
  up: boolean
  tfKey: string
  loading?: boolean
}) {
  const data = useSharedValue<LiveChartPoint[]>([])
  const value = useSharedValue(points[points.length - 1]?.value ?? 0)
  const first = points[0]?.time ?? 0
  const last = points[points.length - 1]?.time ?? 1

  useEffect(() => {
    data.set(points)
    value.set(points[points.length - 1]?.value ?? 0)
  }, [points, data, value])

  const opacity = useSharedValue(1)
  useEffect(() => {
    opacity.set(withTiming(loading ? 0.45 : 1, { duration: 260 }))
  }, [loading, opacity])
  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }))

  const color = up ? C.primary : C.down
  return (
    <Animated.View style={[{ height: 220, backgroundColor: C.bg }, fade]}>
      <LiveChart
        data={data}
        value={value}
        theme="light"
        accentColor={color}
        line={{ width: 2.5, color }}
        gradient={{ topOpacity: 0.25, bottomOpacity: 0 }}
        timeWindow={Math.max(last - first, 1)}
        nowOverride={last}
        windowBuffer={0.02}
        snapKey={tfKey}
        scrub={{ tooltip: true, clampToPlot: true }}
        palette={{ bgRgb: [238, 246, 253] }}
        valueLine={false}
        leftEdgeFade={false}
        badge={false}
        pulse={false}
        dot={false}
        momentum={false}
        yAxis={false}
        xAxis={false}
        autoSleep
        formatValue={(v: number) => {
          'worklet'
          return '$' + v.toFixed(v < 10 ? 4 : 2)
        }}
        accessibilityLabel="Price chart. Drag to see the price at a point in time."
      />
    </Animated.View>
  )
}
