import { Image } from 'expo-image'
import { View } from 'react-native'
import Animated, { type AnimatedStyle } from 'react-native-reanimated'
import type { ViewStyle } from 'react-native'
import { C } from '@/constants/theme'

export function ListeningOtto({ size, ringStyle }: { size: number; ringStyle?: AnimatedStyle<ViewStyle> }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          { position: 'absolute', inset: 0, borderRadius: size / 2, borderWidth: 1.5, borderColor: C.darkLine },
          ringStyle,
        ]}
      />
      <View
        style={{ width: size * 0.8, height: size * 0.8, borderRadius: size * 0.4, backgroundColor: C.darkSurface }}
      />
      <Image
        source={require('@/assets/brand/otto_listen.svg')}
        contentFit="contain"
        style={{ position: 'absolute', width: size * 0.74, height: size * 0.74 }}
        accessible={false}
      />
    </View>
  )
}
