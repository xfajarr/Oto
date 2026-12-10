import { useEffect } from 'react'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { LiveChart, type LiveChartPoint } from 'react-native-livechart'
import { C } from '@/constants/theme'
import { LIVE_WINDOW } from '@/lib/take'

/**
 * Price line with scrubbing, fed by /v1/assets/:id/chart.
 * Historical ranges are a fixed window. `live` turns it into a real-time view: a rolling LIVE_WINDOW that follows
 * the clock, each new `tick` appended as it arrives, and a dot (with a still halo, no pulse) on the latest price.
 */
export function PriceChart({
  points,
  up,
  tfKey,
  loading = false,
  live = false,
  tick,
}: {
  points: LiveChartPoint[]
  up: boolean
  tfKey: string
  loading?: boolean
  live?: boolean
  tick?: LiveChartPoint
}) {
  const data = useSharedValue<LiveChartPoint[]>([])
  const value = useSharedValue(points[points.length - 1]?.value ?? 0)
  const first = points[0]?.time ?? 0
  const last = points[points.length - 1]?.time ?? 1

  useEffect(() => {
    data.set(points)
    value.set(points[points.length - 1]?.value ?? 0)
  }, [points, data, value])

  // Live: append each new tick without waiting for React to rebuild the whole series.
  useEffect(() => {
    if (!live || !tick) return
    const arr = data.get()
    if (!arr.length || tick.time > arr[arr.length - 1].time) data.set([...arr, tick])
    value.set(tick.value)
  }, [live, tick, data, value])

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
        timeWindow={live ? LIVE_WINDOW : Math.max(last - first, 1)}
        nowOverride={live ? undefined : last}
        windowBuffer={live ? 0.06 : 0.02}
        snapKey={tfKey}
        scrub={{ tooltip: true, clampToPlot: true }}
        palette={{ bgRgb: [238, 246, 253] }}
        valueLine={false}
        leftEdgeFade={live}
        badge={false}
        pulse={false}
        dot={live ? { radius: 5, ring: true, color } : false}
        momentum={false}
        yAxis={false}
        xAxis={false}
        autoSleep={!live}
        formatValue={(v: number) => {
          'worklet'
          return '$' + v.toFixed(v < 10 ? 4 : 2)
        }}
        accessibilityLabel={
          live
            ? 'Live price chart for the last 15 minutes. Drag to see earlier prices.'
            : 'Price chart. Drag to see the price at a point in time.'
        }
      />
    </Animated.View>
  )
}
