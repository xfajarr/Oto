import * as Haptics from 'expo-haptics'
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export function PressFeedback({
  style,
  haptic = true,
  scale = false,
  disabled,
  ...props
}: Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> & {
  style?: StyleProp<ViewStyle>
  haptic?: boolean
  scale?: boolean
}) {
  const progress = useSharedValue(0)
  const feedback = useAnimatedStyle(() =>
    scale ? { transform: [{ scale: 1 - progress.get() * 0.04 }] } : { opacity: 1 - progress.get() * 0.3 },
  )

  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      style={[style, disabled ? { opacity: 0.5 } : feedback]}
      onPressIn={() => {
        progress.set(withTiming(1, { duration: 80, reduceMotion: ReduceMotion.System }))
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      }}
      onPressOut={() => progress.set(withTiming(0, { duration: 140, reduceMotion: ReduceMotion.System }))}
    />
  )
}
