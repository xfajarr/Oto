import * as Haptics from 'expo-haptics'
import type { LucideIcon } from 'lucide-react-native'
import { ReactNode } from 'react'
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { C, F } from '@/constants/theme'

/** White card, 2px border, radius 16. With `onPress` it gets the 4px lip and presses down. */
export function Card({
  style,
  children,
  onPress,
  accessibilityLabel,
}: {
  style?: StyleProp<ViewStyle>
  children: ReactNode
  onPress?: () => void
  accessibilityLabel?: string
}) {
  const y = useSharedValue(0)
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  const base = {
    backgroundColor: C.card,
    borderColor: C.border,
    borderWidth: 2,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  } as const
  if (!onPress) return <View style={[base, style]}>{children}</View>
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        y.set(withTiming(4, { duration: 80 }))
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      }}
      onPressOut={() => y.set(withTiming(0, { duration: 80 }))}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 4,
          bottom: -4,
          borderRadius: 16,
          backgroundColor: C.border,
        }}
      />
      <Animated.View style={[base, style, face]}>{children}</Animated.View>
    </Pressable>
  )
}

export function SectionLabel({ children, color = '#8FA4BC' }: { children: string; color?: string }) {
  return (
    <Text style={{ fontFamily: F.black, fontSize: 12, lineHeight: 16, letterSpacing: 2, color }}>
      {children.toUpperCase()}
    </Text>
  )
}

const ROLES = {
  up: { fg: '#0E6B4E', tint: '#E9FBF4' },
  down: { fg: '#B5400B', tint: '#FDEDE3' },
  info: { fg: '#2A74B8', tint: '#E3EEF7' },
  reward: { fg: '#7A5300', tint: '#FFF4D6' },
  streak: { fg: '#C26A10', tint: '#FFEBD6' },
} as const

export function Badge({
  label,
  role = 'info',
  icon: Ic,
}: {
  label: string
  role?: keyof typeof ROLES
  icon?: LucideIcon
}) {
  const r = ROLES[role]
  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        alignItems: 'center',
        gap: 4,
        borderRadius: 20,
        paddingVertical: 4,
        paddingHorizontal: 10,
        backgroundColor: r.tint,
      }}
    >
      {Ic && <Ic size={14} color={r.fg} strokeWidth={2} />}
      <Text style={{ fontFamily: F.black, fontSize: 12, lineHeight: 16, color: r.fg, letterSpacing: 0.6 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  )
}

export function ProgressBar({ value, color = C.primary }: { value: number; color?: string }) {
  return (
    <View style={{ height: 12, borderRadius: 6, backgroundColor: '#E3EEF7', overflow: 'hidden' }}>
      <View
        style={{
          width: `${Math.max(0, Math.min(1, value)) * 100}%`,
          height: 12,
          borderRadius: 6,
          backgroundColor: color,
        }}
      />
    </View>
  )
}

/** Celebration stat: coloured border + filled label strip, big value with icon. */
export function StatCard({
  label,
  value,
  icon: Ic,
  color,
  dark = true,
}: {
  label: string
  value: string
  icon: LucideIcon
  color: string
  dark?: boolean
}) {
  return (
    <View
      style={{
        flex: 1,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: color,
        overflow: 'hidden',
        backgroundColor: dark ? C.darkSurface : C.card,
      }}
    >
      <View style={{ backgroundColor: color, paddingVertical: 4, alignItems: 'center' }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: F.black, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: '#0F1A2B' }}
        >
          {label.toUpperCase()}
        </Text>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          height: 56,
          paddingHorizontal: 4,
        }}
      >
        <Ic size={18} color={color} strokeWidth={2} />
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontFamily: F.head, fontSize: 22, color: dark ? '#FFFFFF' : C.text }}
        >
          {value}
        </Text>
      </View>
    </View>
  )
}
