import * as Haptics from 'expo-haptics'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { C, F } from '@/constants/theme'

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'danger' | 'ghost'

const V = {
  primary: { bg: C.primary, fg: C.onPrimary, lip: C.text, border: 'transparent' },
  secondary: { bg: C.card, fg: C.primary, lip: C.border, border: C.border },
  dark: { bg: C.darkSurface, fg: C.darkText, lip: C.text, border: 'transparent' },
  danger: { bg: C.down, fg: C.onPrimary, lip: C.text, border: 'transparent' },
  ghost: { bg: 'transparent', fg: C.primary, lip: 'transparent', border: 'transparent' },
} as const

/** 3D button: 4px bottom lip; on press the face drops 4px over the lip and a light haptic fires. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  small = false,
  disabled,
  icon: Ic,
  color,
  style,
}: {
  label: string
  onPress: () => void
  variant?: ButtonVariant
  small?: boolean
  disabled?: boolean
  icon?: LucideIcon
  /** Override label colour (e.g. sky text on a dark moment screen). */
  color?: string
  style?: StyleProp<ViewStyle>
}) {
  const v = V[variant]
  const h = small ? 40 : 52
  const r = small ? 12 : 16
  const y = useSharedValue(0)
  const [pressed, setPressed] = useState(false)
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  const flat = variant === 'ghost'
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => {
        setPressed(true)
        y.set(withTiming(flat ? 0 : 4, { duration: 80 }))
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      }}
      onPressOut={() => {
        setPressed(false)
        y.set(withTiming(0, { duration: 80 }))
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[{ height: h + (flat ? 0 : 4), opacity: disabled ? 0.45 : 1 }, style]}
    >
      {!flat && (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 4,
            height: h,
            borderRadius: r,
            backgroundColor: v.lip,
          }}
        />
      )}
      <Animated.View
        style={[
          {
            height: h,
            borderRadius: r,
            backgroundColor: pressed && flat ? C.surface : v.bg,
            borderWidth: variant === 'secondary' ? 2 : 0,
            borderColor: v.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: small ? 16 : 24,
          },
          face,
        ]}
      >
        {Ic && <Ic size={18} color={color ?? v.fg} strokeWidth={2} />}
        <Text numberOfLines={1} style={{ fontFamily: F.bold, fontSize: 15, letterSpacing: 0.8, color: color ?? v.fg }}>
          {label.toUpperCase()}
        </Text>
      </Animated.View>
    </Pressable>
  )
}
