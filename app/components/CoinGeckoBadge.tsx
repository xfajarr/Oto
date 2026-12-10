import { Image } from 'expo-image'
import * as WebBrowser from 'expo-web-browser'
import { Pressable, type StyleProp, type ViewStyle } from 'react-native'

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
}: {
  variant?: 'light' | 'dark'
  symbolOnly?: boolean
  height?: number
  style?: StyleProp<ViewStyle>
}) {
  const h = height ?? (symbolOnly ? 20 : 18)
  const ratio = symbolOnly ? 1000 / 1011 : 1000 / 219
  return (
    <Pressable
      onPress={() => WebBrowser.openBrowserAsync(URL)}
      accessibilityRole="link"
      accessibilityLabel="Data provided by CoinGecko"
      hitSlop={8}
      style={({ pressed }) => [
        { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
        style,
        pressed && { opacity: 0.65 },
      ]}
    >
      <Image
        source={symbolOnly ? SYMBOL : variant === 'dark' ? DARK : LIGHT}
        style={{ width: h * ratio, height: h }}
        contentFit="contain"
        accessible={false}
      />
    </Pressable>
  )
}
