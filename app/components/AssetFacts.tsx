import { Image } from 'expo-image'

const XSTOCKS_LOGO = require('@/assets/issuers/xstocks.png')
export const isXStock = (a: { issuer: string }) => /xstocks/i.test(a.issuer)

/** Small xStocks issuer mark shown next to the token symbol. */
export function XStocksMark({ size = 14 }: { size?: number }) {
  return (
    <Image
      source={XSTOCKS_LOGO}
      style={{ width: size, height: size, borderRadius: size / 4 }}
      accessibilityLabel="xStocks"
    />
  )
}
