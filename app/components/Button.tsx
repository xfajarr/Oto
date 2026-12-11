import type { LucideIcon } from 'lucide-react-native'
import { type StyleProp, Text, type ViewStyle } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { C, F } from '@/constants/theme'

const V = {
  primary: { bg: C.primary, fg: C.onPrimary, border: 'transparent' },
  secondary: { bg: C.surfaceSkySoft, fg: C.text, border: 'transparent' },
  white: { bg: C.card, fg: C.primary, border: 'transparent' },
  dark: { bg: C.darkSurface, fg: C.darkText, border: 'transparent' },
  danger: { bg: C.surface, fg: C.down, border: C.borderSky },
  ghost: { bg: 'transparent', fg: C.primary, border: 'transparent' },
} as const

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
  variant?: keyof typeof V
  small?: boolean
  disabled?: boolean
  icon?: LucideIcon
  color?: string
  style?: StyleProp<ViewStyle>
}) {
  const v = V[variant]
  const h = small ? 48 : 52
  return (
    <PressFeedback
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        {
          minHeight: h,
          borderRadius: h / 2,
          backgroundColor: v.bg,
          borderWidth: variant === 'danger' ? 1 : 0,
          borderColor: v.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingHorizontal: small ? 12 : 16,
        },
        style,
      ]}
    >
      {Ic && <Ic size={18} color={color ?? v.fg} strokeWidth={2} />}
      <Text style={{ flexShrink: 1, textAlign: 'center', fontFamily: F.bold, fontSize: 16, color: color ?? v.fg }}>
        {label}
      </Text>
    </PressFeedback>
  )
}
