import { Image } from 'expo-image'
import * as WebBrowser from 'expo-web-browser'
import { Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { C, F } from '@/constants/theme'

const LIGHT = require('@/assets/coingecko/CG-Lockup-2.svg') // dark wordmark, for light backgrounds
const DARK = require('@/assets/coingecko/CG-Lockup.svg') // white wordmark, for dark backgrounds
const SYMBOL = require('@/assets/coingecko/CG-Symbol.svg')

const URL = 'https://www.coingecko.com/en/api?utm_source=oto&utm_medium=referral'

/**
 * Official CoinGecko attribution. Files are unmodified (no recolor). Keep it right under the data,
 * on a plain background, with clear space around it.
 */
export function CoinGeckoBadge({
  variant = 'light',
  symbolOnly = false,
  height,
  style,
  caption,
  pill = false,
}: {
  variant?: 'light' | 'dark'
  symbolOnly?: boolean
  height?: number
  style?: StyleProp<ViewStyle>
  caption?: string
  pill?: boolean
}) {
  const h = height ?? (symbolOnly ? 20 : 18)
  const ratio = symbolOnly ? 1000 / 1011 : 1000 / 219
  return (
    <PressFeedback
      onPress={() => WebBrowser.openBrowserAsync(URL)}
      accessibilityRole="link"
      accessibilityLabel="Data provided by CoinGecko"
      style={[{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: pill ? 0 : 8 }, style]}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          paddingHorizontal: pill ? 12 : 0,
          minHeight: pill ? 28 : undefined,
          backgroundColor: pill ? C.surface : undefined,
          borderRadius: 14,
        }}
      >
        {caption && (
          <Text
            style={{
              fontFamily: F.body,
              fontSize: 12,
              lineHeight: 16,
              includeFontPadding: false,
              color: variant === 'dark' ? C.darkMuted : C.muted,
            }}
          >
            {caption}
          </Text>
        )}
        <Image
          source={symbolOnly ? SYMBOL : variant === 'dark' ? DARK : LIGHT}
          style={{ width: h * ratio, height: h }}
          contentFit="contain"
          accessible={false}
        />
      </View>
    </PressFeedback>
  )
}
