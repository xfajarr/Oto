import type { ReactNode } from 'react'
import { type LayoutChangeEvent, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { C, SKY_SHADOW } from '@/constants/theme'

export function SkyCard({
  radius = 32,
  style,
  onLayout,
  children,
}: {
  radius?: number
  style?: StyleProp<ViewStyle>
  onLayout?: (event: LayoutChangeEvent) => void
  children: ReactNode
}) {
  return (
    // Shadow sits on an outer view: the card itself clips its gradient.
    <View style={{ borderRadius: radius, boxShadow: SKY_SHADOW }}>
      <View style={[styles.card, { borderRadius: radius }, style]} onLayout={onLayout}>
        <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={C.surfaceSkyLight} />
                <Stop offset="0.62" stopColor={C.surfaceSky} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#sky)" />
          </Svg>
        </View>
        {children}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surfaceSky,
    overflow: 'hidden',
  },
})
