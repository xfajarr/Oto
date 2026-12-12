import { Image } from 'expo-image'
import type { LucideIcon } from 'lucide-react-native'
import { Children, Fragment, ReactNode, useState } from 'react'
import Animated, { Easing, FadeInDown, ReduceMotion, useAnimatedStyle, withSpring } from 'react-native-reanimated'
import { RefreshControl, ScrollView, StyleProp, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/Button'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { PressFeedback } from '@/components/PressFeedback'
import { C, F, KIND_TILE, SORA_CARD } from '@/constants/theme'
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
    <View style={[SORA_CARD, { borderRadius: 22, paddingHorizontal: 16 }, style]}>
      {rows.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={{ height: 1, backgroundColor: C.borderSky }} />}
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

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressFeedback
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      style={{
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 20,
        borderRadius: 22,
        backgroundColor: on ? C.primary : C.surfaceSkySoft,
      }}
    >
      <T v="bodyB" color={on ? C.onPrimary : C.onSky}>
        {label}
      </T>
    </PressFeedback>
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
  const thumb = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: withSpring(selected * cell, {
          damping: 22,
          stiffness: 280,
          reduceMotion: ReduceMotion.System,
        }),
      },
    ],
  }))

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        height: compact ? 44 : 48,
        borderRadius: 24,
        backgroundColor: C.surfaceSkySoft,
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
      {options.map((o) => (
        <PressFeedback
          key={o.key}
          onPress={() => onChange(o.key)}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.key === value }}
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <T v={compact ? 'captionB' : 'bodyB'} color={o.key === value ? C.primary : C.onSky}>
            {o.label}
          </T>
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
        borderColor: C.borderSky,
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
  const [loaded, setLoaded] = useState<{ url: string; ok: boolean } | null>(null)
  const url = asset.logoUrl ?? null
  const state = loaded?.url === url ? loaded.ok : undefined
  const t = KIND_TILE[asset.kind]
  // Monogram underneath: shown while the logo loads and kept if it never does.
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: state ? C.bg : t.bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {!state && (
        <Text style={{ fontFamily: F.headBold, fontSize: size >= 48 ? 18 : 13, color: t.fg }}>
          {asset.symbol.slice(0, 2).toUpperCase()}
        </Text>
      )}
      {url && state !== false && (
        <Image
          source={{ uri: url }}
          style={{ position: 'absolute', width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          onLoad={() => setLoaded({ url, ok: true })}
          onError={() => setLoaded({ url, ok: false })}
          accessibilityLabel={`${asset.symbol} logo`}
        />
      )}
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

const WASH_HEIGHT = 220

/** Sky fading to white behind the header; the screen background every Sora screen shares. */
export function SkyWash() {
  return (
    <View pointerEvents="none" accessible={false} style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
      <Svg width="100%" height={WASH_HEIGHT}>
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.surfaceSkyWash} />
            <Stop offset="1" stopColor={C.bg} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={WASH_HEIGHT} fill="url(#wash)" />
      </Svg>
    </View>
  )
}

export function Screen({
  children,
  scroll = true,
  bg = C.bg,
  wash = false,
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
  wash?: boolean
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
      {wash && <SkyWash />}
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
        borderColor: C.borderSky,
      }}
    >
      {children}
    </View>
  )
}

// Treat an exact 0 like null: a real 24h move is never exactly zero.
export function Change({ pct }: { pct: number | null | undefined }) {
  const known = pct != null && pct !== 0
  const up = !known || pct >= 0
  return (
    <View
      style={{
        height: 22,
        paddingHorizontal: 7,
        borderRadius: 11,
        justifyContent: 'center',
        backgroundColor: !known ? C.surface : up ? C.upBg : C.downBg,
      }}
    >
      <Text
        style={{
          fontFamily: F.bold,
          fontSize: 11,
          lineHeight: 14,
          fontVariant: ['tabular-nums'],
          color: !known ? C.muted : up ? C.onUpBg : C.onDownBg,
        }}
      >
        {known ? `${up ? '+' : '−'}${Math.abs(pct).toFixed(1)}%` : '—'}
      </Text>
    </View>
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
export function ErrorRow({
  message,
  onRetry,
  dark,
  art,
}: {
  message: string
  onRetry: () => void
  dark?: boolean
  art?: ReactNode
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: dark ? C.darkSurface : C.surface,
        borderWidth: dark ? 0 : 1,
        borderColor: C.borderSky,
        borderRadius: 22,
        padding: 12,
      }}
    >
      {art ?? (
        <Image source={require('@/assets/brand/otto_head.svg')} style={{ width: 40, height: 40 }} accessible={false} />
      )}
      <T v="caption" color={dark ? C.darkText : C.text} style={{ flex: 1 }}>
        {message}
      </T>
      <Button label="Try again" small variant="white" onPress={onRetry} />
    </View>
  )
}
