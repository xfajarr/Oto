import { Image, type ImageStyle } from 'expo-image'
import type { StyleProp } from 'react-native'

const poses = {
  sleep: require('@/assets/brand/otto/sleep.png'),
  listen: require('@/assets/brand/otto/listen.png'),
  happy: require('@/assets/brand/otto/happy.png'),
  head: require('@/assets/brand/otto/head.png'),
}

export function OttoArt({
  pose,
  size,
  style,
}: {
  pose: keyof typeof poses
  size: number
  style?: StyleProp<ImageStyle>
}) {
  return (
    <Image
      source={poses[pose]}
      contentFit="contain"
      accessibilityLabel="Otto"
      style={[{ width: size, height: size }, style]}
    />
  )
}
