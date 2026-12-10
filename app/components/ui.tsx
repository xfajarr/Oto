import { Image } from 'expo-image'
import type { LucideIcon } from 'lucide-react-native'
import { Children, Fragment, ReactNode } from 'react'
import Animated, { Easing, FadeInDown, ReduceMotion } from 'react-native-reanimated'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  Text,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/Button'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { Otter } from '@/components/Otter'
import { C, F, KIND_TILE } from '@/constants/theme'
import type { Asset } from '@/lib/api'

// Type scale from docs/DESIGN.md. No other sizes.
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

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      hitSlop={4}
      style={{
        height: 36,
        justifyContent: 'center',
        paddingHorizontal: 16,
        borderRadius: 18,
        borderWidth: 2,
        borderColor: on ? C.primary : C.border,
        backgroundColor: on ? C.primary : C.card,
      }}
    >
      <T v="captionB" color={on ? C.onPrimary : C.text}>
        {label}
      </T>
    </Pressable>
  )
}

/** Segmented control in one pill track. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[]
  value: K
  onChange: (k: K) => void
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        height: 36,
        borderRadius: 18,
        backgroundColor: C.card,
        borderColor: C.border,
        borderWidth: 2,
        padding: 2,
      }}
    >
      {options.map((o) => {
        const on = o.key === value
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? C.primary : 'transparent',
            }}
          >
            <T v="captionB" color={on ? C.onPrimary : C.muted}>
              {o.label}
            </T>
          </Pressable>
        )
      })}
    </View>
  )
}

export function IconButton({
  icon,
  label,
  onPress,
  bg = C.card,
  color = C.text,
  size = 44,
  border = true,
  fill,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  bg?: string
  color?: string
  size?: number
  border?: boolean
  fill?: string
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        borderWidth: border ? 1 : 0,
        borderColor: C.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <I icon={icon} size={size >= 64 ? 28 : 20} color={color} fill={fill} />
    </Pressable>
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
  if (asset.logoUrl) {
    return (
      <Image
        source={{ uri: asset.logoUrl }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.bg }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={asset.logoUrl}
        transition={120}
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

export function Attribution({ dark }: { dark?: boolean }) {
  return <CoinGeckoBadge variant={dark ? 'dark' : 'light'} />
}

export function Screen({
  children,
  scroll = true,
  bg = C.bg,
  footer,
  bottomSpace = 0,
  contentContainerStyle,
  onRefresh,
  refreshing = false,
}: {
  children: ReactNode
  scroll?: boolean
  bg?: string
  /** Floats over the content (no backdrop); pair with bottomSpace so the last item can scroll clear of it. */
  footer?: ReactNode
  bottomSpace?: number
  contentContainerStyle?: StyleProp<ViewStyle>
  onRefresh?: () => void
  refreshing?: boolean
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }} edges={['top']}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[
            { padding: 20, paddingTop: 12, paddingBottom: 24 + bottomSpace, gap: 24 },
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

/** Floating action card above the gesture area, same pill language as the tab bar. No full-width backdrop. */
export const STICKY_SPACE = 110
export function StickyBar({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        marginHorizontal: 16,
        marginBottom: Math.max(bottom, 12),
        paddingVertical: 8,
        paddingLeft: 20,
        paddingRight: 8,
        backgroundColor: C.card,
        borderRadius: 28,
        borderWidth: 2,
        borderBottomWidth: 5,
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
        backgroundColor: dark ? C.darkSurface : C.card,
        borderRadius: 20,
        padding: 12,
      }}
    >
      <Otter size={40} />
      <T v="caption" color={dark ? C.darkText : C.text} style={{ flex: 1 }}>
        {message}
      </T>
      <Button label="Try again" small variant={dark ? 'primary' : 'secondary'} onPress={onRetry} />
    </View>
  )
}
