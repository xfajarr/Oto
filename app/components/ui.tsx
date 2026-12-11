import { Image } from 'expo-image'
import type { LucideIcon } from 'lucide-react-native'
import { Children, Fragment, ReactNode, useEffect, useState } from 'react'
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  interpolateColor,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { RefreshControl, ScrollView, StyleProp, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { Button } from '@/components/Button'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { PressFeedback } from '@/components/PressFeedback'
import { C, F, KIND_TILE } from '@/constants/theme'
import { usingSamples, type Asset } from '@/lib/api'

const V = {
  display: { fontFamily: F.head, fontSize: 34, lineHeight: 40 },
  h1: { fontFamily: F.head, fontSize: 26, lineHeight: 32 },
  h2: { fontFamily: F.head, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: F.body, fontSize: 15, lineHeight: 22 },
  bodyB: { fontFamily: F.bold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  captionB: { fontFamily: F.bold, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: F.bold, fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>

export function T({ v = 'body', color = C.text, style, ...p }: TextProps & { v?: keyof typeof V; color?: string }) {
  return <Text {...p} style={[V[v], { color }, style]} />
}

export function Label({ children, color = C.muted }: { children: string; color?: string }) {
  return (
    <T v="label" color={color}>
      {children}
    </T>
  )
}

export function I({
  icon: Ic,
  size = 20,
  color = C.text,
  fill,
}: {
  icon: LucideIcon
  size?: number
  color?: string
  fill?: string
}) {
  return <Ic size={size} color={color} strokeWidth={2} fill={fill ?? 'none'} /> // undefined fill renders black in SVG
}

export { Card } from '@/components/ds'

/** One card per list; children are rows separated by 1px dividers. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const rows = Children.toArray(children).filter(Boolean)
  return (
    <View style={[{ backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 16 }, style]}>
      {rows.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={{ height: 1, backgroundColor: C.border }} />}
          {r}
        </Fragment>
      ))}
    </View>
  )
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {title && <Label>{title}</Label>}
      {children}
    </View>
  )
}

/** One glide for every sliding selector (tab bar, segmented, chips): ease-out, no bounce; reduced motion jumps. */
export const GLIDE = { duration: 360, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System }

/**
 * Selected index as a float that glides between options. `go` starts the glide on the tap itself and calls `then`
 * when it lands: screens that re-render heavily on change (the chart) would otherwise freeze the glide midway.
 * A newer tap cancels the older callback. Also follows value changes made elsewhere; starts at rest, no slide on mount.
 */
function useGlide(selected: number) {
  const pos = useSharedValue(selected)
  useEffect(() => {
    pos.set(withTiming(selected, GLIDE))
  }, [pos, selected])
  const go = (i: number, then: () => void) =>
    pos.set(withTiming(i, GLIDE, (finished) => finished && scheduleOnRN(then)))
  return { pos, go }
}

/** Label whose colour fades from `off` to `on` as the selection reaches its index. */
function GlideText({
  pos,
  index,
  on,
  off,
  v,
  children,
}: {
  pos: SharedValue<number>
  index: number
  on: string
  off: string
  v: keyof typeof V
  children: string
}) {
  const color = useAnimatedStyle(() => ({
    color: interpolateColor(Math.min(1, Math.abs(pos.get() - index)), [0, 1], [on, off]),
  }))
  return <Animated.Text style={[V[v], color]}>{children}</Animated.Text>
}

/** Filter chips with one pill that slides (and resizes) to the chosen chip. Place it in a horizontal ScrollView. */
export function ChipGroup<K>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: K; label: string }[]
  value: K
  onChange: (k: K) => void
}) {
  const selected = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  )
  const { pos, go } = useGlide(selected)
  const [boxes, setBoxes] = useState<{ x: number; w: number }[]>([])
  const ready = boxes.filter(Boolean).length === options.length
  // Plain arrays built on the JS side: the style worklet below runs on the UI thread and cannot call JS callbacks.
  const idx = options.map((_, i) => i)
  const xs = ready ? boxes.map((b) => b.x) : []
  const ws = ready ? boxes.map((b) => b.w) : []
  const pill = useAnimatedStyle(() => {
    if (xs.length < 2) return { opacity: xs.length ? 1 : 0, width: ws[0] ?? 0 }
    const p = pos.get()
    return {
      opacity: 1,
      width: interpolate(p, idx, ws),
      transform: [{ translateX: interpolate(p, idx, xs) }],
    }
  })

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {/* Resting tints sit under the sliding pill, so the pill always covers them cleanly. */}
      {ready &&
        boxes.map((b, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: b.x,
              width: b.w,
              borderRadius: 22,
              backgroundColor: C.surface,
            }}
          />
        ))}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 22, backgroundColor: C.primary },
          pill,
        ]}
      />
      {options.map((o, i) => (
        <PressFeedback
          key={o.label}
          onPress={() => {
            if (i === selected) return
            go(i, () => onChange(o.key))
          }}
          onLayout={(e) => {
            const { x, width } = e.nativeEvent.layout
            setBoxes((prev) => {
              const next = [...prev]
              next[i] = { x, w: width }
              return next
            })
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === selected }}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            paddingHorizontal: 20,
            borderRadius: 22,
            // The sliding pill paints the chosen chip; the rest keep their own tint.
            backgroundColor: ready ? 'transparent' : i === selected ? C.primary : C.surface,
          }}
        >
          <GlideText pos={pos} index={i} on={C.onPrimary} off={C.muted} v="bodyB">
            {o.label}
          </GlideText>
        </PressFeedback>
      ))}
    </View>
  )
}

export function Segmented<K extends string>({
  options,
  value,
  onChange,
  compact = false,
}: {
  options: readonly { key: K; label: string }[]
  value: K
  onChange: (k: K) => void
  compact?: boolean
}) {
  const [width, setWidth] = useState(0)
  const cell = (width - 8) / options.length
  const selected = options.findIndex((o) => o.key === value)
  const { pos, go } = useGlide(Math.max(0, selected))
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: pos.get() * cell }] }))

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        height: compact ? 44 : 48,
        borderRadius: 24,
        backgroundColor: C.surface,
        paddingHorizontal: 4,
      }}
    >
      {width > 8 && selected >= 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 4,
              top: 4,
              bottom: 4,
              width: cell,
              borderRadius: 20,
              backgroundColor: C.card,
            },
            thumb,
          ]}
        />
      )}
      {options.map((o, i) => (
        <PressFeedback
          key={o.key}
          onPress={() => {
            if (i === selected) return
            go(i, () => onChange(o.key))
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.key === value }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <GlideText pos={pos} index={i} on={C.text} off={C.muted} v={compact ? 'captionB' : 'bodyB'}>
            {o.label}
          </GlideText>
        </PressFeedback>
      ))}
    </View>
  )
}

export function IconButton({
  icon,
  label,
  onPress,
  bg = C.surface,
  color = C.text,
  size = 44,
  border = false,
  fill,
  radius,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  bg?: string
  color?: string
  size?: number
  border?: boolean
  fill?: string
  radius?: number
}) {
  return (
    <PressFeedback
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? size / 2,
        backgroundColor: bg,
        borderWidth: border ? 1 : 0,
        borderColor: C.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <I icon={icon} size={size >= 64 ? 28 : size >= 56 ? 22 : 20} color={color} fill={fill} />
    </PressFeedback>
  )
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}) {
  return <Button label={label} onPress={onPress} disabled={disabled} style={style} />
}

export function SecondaryButton({
  label,
  onPress,
  style,
}: {
  label: string
  onPress: () => void
  style?: StyleProp<ViewStyle>
}) {
  return <Button label={label} onPress={onPress} variant="secondary" style={style} />
}

/** Real logo (round) or a monogram tinted by kind when logoUrl is null. */
export function Logo({
  asset,
  size = 40,
}: {
  asset: Pick<Asset, 'kind' | 'symbol'> & { logoUrl?: string | null }
  size?: number
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (asset.logoUrl && failedUrl !== asset.logoUrl) {
    return (
      <Image
        source={{ uri: asset.logoUrl }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.bg }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={asset.logoUrl}
        onError={() => setFailedUrl(asset.logoUrl ?? null)}
        accessibilityLabel={`${asset.symbol} logo`}
      />
    )
  }
  const t = KIND_TILE[asset.kind]
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: t.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: F.headBold, fontSize: size >= 48 ? 18 : 13, color: t.fg }}>
        {asset.symbol.slice(0, 2).toUpperCase()}
      </Text>
    </View>
  )
}

/** CoinGecko credit; caption says what it covers. Hidden on sample data, which is not CoinGecko's. */
export function Attribution({
  pill = false,
  caption = 'Price data by',
  note,
}: {
  pill?: boolean
  caption?: string
  note?: string
}) {
  if (usingSamples()) return null
  return (
    <View style={{ alignItems: 'center' }}>
      <CoinGeckoBadge caption={caption} pill={pill} />
      {!!note && (
        <T v="caption" color={C.muted} style={{ textAlign: 'center', fontSize: 12 }}>
          {note}
        </T>
      )}
    </View>
  )
}

/** Small persistent label shown while the app runs on bundled sample data. */
export function SampleBanner() {
  const { top } = useSafeAreaInsets()
  if (!usingSamples()) return null
  return (
    <View
      accessible
      accessibilityLabel="Sample data"
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: top + 2,
        alignSelf: 'center',
        height: 22,
        paddingHorizontal: 10,
        borderRadius: 11,
        justifyContent: 'center',
        backgroundColor: C.softAccent,
      }}
    >
      <T v="captionB" color={C.text} style={{ fontSize: 11 }}>
        Sample data
      </T>
    </View>
  )
}

export function Screen({
  children,
  scroll = true,
  bg = C.bg,
  backdrop,
  footer,
  bottomSpace = 0,
  contentContainerStyle,
  onRefresh,
  refreshing = false,
}: {
  children: ReactNode
  scroll?: boolean
  bg?: string
  /** Sits behind the content and under the status bar; does not scroll. */
  backdrop?: ReactNode
  /** Floats over the content (no backdrop); pair with bottomSpace so the last item can scroll clear of it. */
  footer?: ReactNode
  bottomSpace?: number
  contentContainerStyle?: StyleProp<ViewStyle>
  onRefresh?: () => void
  refreshing?: boolean
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={['top']}>
      {backdrop}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[
            { padding: 24, paddingTop: 12, paddingBottom: 24 + bottomSpace, gap: 24 },
            contentContainerStyle,
          ]}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={C.primary}
                colors={[C.primary]}
                progressBackgroundColor={C.card}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
      {footer && (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          {footer}
        </View>
      )}
    </SafeAreaView>
  )
}

export const STICKY_SPACE = 96
export function StickyBar({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        paddingTop: 12,
        paddingBottom: Math.max(bottom, 12),
        paddingHorizontal: 24,
        backgroundColor: C.bg,
        borderTopWidth: 1,
        borderColor: C.border,
      }}
    >
      {children}
    </View>
  )
}

export function Change({ pct, suffix = '' }: { pct: number; suffix?: string }) {
  return (
    <T v="captionB" color={pct >= 0 ? C.up : C.down}>
      {pct >= 0 ? '+' : ''}
      {pct.toFixed(1)}%{suffix}
    </T>
  )
}

export const usd = (n: number) =>
  '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 })

export const compact = (n: number) =>
  '$' + Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

export { ago } from '@/lib/time'

/** Fade + 8px rise on mount; staggered ~30ms per index, capped so long lists don't drag. */
export function Enter({ i = 0, children }: { i?: number; children: ReactNode }) {
  return (
    <Animated.View
      entering={FadeInDown.duration(220)
        .delay(Math.min(i, 8) * 30)
        .easing(Easing.out(Easing.cubic))
        .reduceMotion(ReduceMotion.System)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 8 }] })}
    >
      {children}
    </Animated.View>
  )
}

/** Compact error: small otter, one plain sentence, Try again. */
export function ErrorRow({ message, onRetry, dark }: { message: string; onRetry: () => void; dark?: boolean }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: dark ? C.darkSurface : C.surface,
        borderRadius: 24,
        padding: 12,
      }}
    >
      <Image source={require('@/assets/brand/otto_head.svg')} style={{ width: 40, height: 40 }} accessible={false} />
      <T v="caption" color={dark ? C.darkText : C.text} style={{ flex: 1 }}>
        {message}
      </T>
      <Button label="Try again" small variant="white" onPress={onRetry} />
    </View>
  )
}
