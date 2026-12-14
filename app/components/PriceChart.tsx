import { useEffect } from 'react'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { LiveChart, type LiveChartPoint } from 'react-native-livechart'
import { C } from '@/constants/theme'
import { LIVE_WINDOW } from '@/lib/take'

export const PRICE_CHART_HEIGHT = 248

export function PriceChart({
  points,
  tfKey,
  loading = false,
  live = false,
  tick,
  color = C.text,
}: {
  points: LiveChartPoint[]
  tfKey: string
  loading?: boolean
  live?: boolean
  tick?: LiveChartPoint
  color?: string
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

  return (
    <Animated.View style={[{ height: PRICE_CHART_HEIGHT, backgroundColor: C.bg }, fade]}>
      <LiveChart
        data={data}
        value={value}
        theme="light"
        // With the screen's 16pt padding this puts the plot on the same 24pt edges as the text; 8pt each side
        // also leaves room for the end dot.
        insets={{ left: 8, right: 8 }}
        accentColor={color}
        line={{ width: 2.5, color }}
        gradient={{ topOpacity: 0.35, bottomOpacity: 0 }}
        timeWindow={live ? LIVE_WINDOW : Math.max(last - first, 1)}
        nowOverride={live ? undefined : last}
        windowBuffer={live ? 0.06 : 0.02}
        snapKey={tfKey}
        scrub={{ tooltip: true, clampToPlot: true }}
        palette={{ bgRgb: [255, 255, 255] }}
        valueLine={false}
        leftEdgeFade={live}
        badge={false}
        pulse={false}
        dot={{ radius: 5, ring: live, color }}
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
