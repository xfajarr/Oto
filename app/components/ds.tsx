import * as Haptics from 'expo-haptics'
import type { LucideIcon } from 'lucide-react-native'
import { ReactNode } from 'react'
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { C, F } from '@/constants/theme'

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
    borderRadius: 20,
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
          backgroundColor: C.fill,
        }}
      />
      <Animated.View style={[base, style, face]}>{children}</Animated.View>
    </Pressable>
  )
}

const ROLES = {
  up: { fg: C.up, tint: C.fill },
  down: { fg: C.down, tint: C.fill },
  info: { fg: C.primary, tint: C.group },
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
      <Text style={{ fontFamily: F.bold, fontSize: 12, lineHeight: 16, color: r.fg, letterSpacing: 0.6 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  )
}

export function StatCard({
  label,
  value,
  icon: Ic,
  color,
}: {
  label: string
  value: string
  icon: LucideIcon
  color: string
}) {
  return (
    <View style={{ flex: 1, borderRadius: 24, padding: 12, gap: 4, backgroundColor: C.group }}>
      <Ic size={16} color={color} strokeWidth={2} />
      <Text style={{ fontFamily: F.bold, fontSize: 22, color: C.text }}>{value}</Text>
      <Text style={{ fontFamily: F.body, fontSize: 13, color: C.muted }}>{label}</Text>
    </View>
  )
}
