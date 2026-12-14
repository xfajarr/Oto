import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { ChevronRight, Plus } from 'lucide-react-native'
import { changeText, I, Logo, T, usd } from '@/components/ui'
import { C, F } from '@/constants/theme'
import type { Asset, Holding } from '@/lib/api'

export const USDC_LOGO = 'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png'
export const SOLANA_LOGO = 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png'

/** The wallet's USDC, listed first: it is the cash every buy is paid from. Tapping it opens Receive to add more. */
export function UsdcRow({ amount }: { amount: number }) {
  const router = useRouter()
  const value = usd(amount)
  const units = `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`
  return (
    <PressFeedback
      onPress={() => router.push('/receive')}
      accessibilityRole="button"
      accessibilityLabel={`USDC, ${value}, ready to invest`}
      style={styles.row}
    >
      <Logo asset={{ kind: 'etf', symbol: 'USDC', logoUrl: USDC_LOGO }} size={LOGO} />
      <View style={styles.identity}>
        <T v="bodyB" numberOfLines={1} style={[styles.mainText, styles.name]}>
          USDC
        </T>
        <T v="caption" color={C.muted} numberOfLines={1}>
          Ready to invest
        </T>
      </View>
      <View style={styles.value}>
        <T numberOfLines={1} adjustsFontSizeToFit style={[styles.mainText, styles.number, styles.price]}>
          {value}
        </T>
        <T v="caption" color={C.muted} numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, styles.number]}>
          {units}
        </T>
      </View>
    </PressFeedback>
  )
}

/** Last row of Home's list: opens Discover to pick another asset. `count` is how many Oto lists. */
export function AddAssetRow({ count, first }: { count: number; first: boolean }) {
  const router = useRouter()
  const title = first ? 'Find your first stock' : 'Add another stock'
  const sub = count ? `Browse ${count} stocks, funds and gold` : 'Browse stocks, funds and gold'
  return (
    <PressFeedback
      onPress={() => router.navigate('/discover')}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={styles.row}
    >
      <View style={styles.add}>
        <I icon={Plus} size={20} color={C.text} />
      </View>
      <View style={styles.addText}>
        <T v="bodyB" numberOfLines={1} style={styles.mainText}>
          {title}
        </T>
        <T v="caption" color={C.muted} numberOfLines={1}>
          {sub}
        </T>
      </View>
      <I icon={ChevronRight} color={C.muted} />
    </PressFeedback>
  )
}

export function HomeAssetRow({ asset, holding }: { asset: Asset; holding?: Holding }) {
  const router = useRouter()
  const name = asset.name.replace(' xStock', '')
  const price = usd(holding?.valueUsd ?? asset.priceUsd)
  const amount = holding ? `${holding.amount.toLocaleString('en-US', { maximumFractionDigits: 9 })} ` : ''
  const units = amount + asset.symbol
  const c = changeText(asset.change24hPct)
  const change = c.text
  const changeLabel =
    c.tone === 'none' ? 'no change data' : c.tone === 'flat' ? 'unchanged today' : `${c.tone} ${c.text.slice(1)} today`
  const changeColor = c.tone === 'up' ? C.up : c.tone === 'down' ? C.down : C.muted

  return (
    <PressFeedback
      scale={!holding}
      onPress={() => router.push(`/asset/${asset.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${price}, ${units}, ${changeLabel}`}
      style={styles.row}
    >
      <Logo asset={asset} size={LOGO} />
      <View style={styles.identity}>
        <T v="bodyB" numberOfLines={1} style={[styles.mainText, styles.name]}>
          {name}
        </T>
        <T v="bodyB" color={changeColor} numberOfLines={1} style={[styles.mainText, styles.number]}>
          {change}
        </T>
      </View>
      <View style={styles.value}>
        <T numberOfLines={1} adjustsFontSizeToFit style={[styles.mainText, styles.number, styles.price]}>
          {price}
        </T>
        <T v="caption" color={C.muted} numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, styles.number]}>
          {units}
        </T>
      </View>
    </PressFeedback>
  )
}

// Rows read as groups when the space between them is clearly larger than the space inside them:
// a taller row with a smaller logo, and the value and amount stacked tight on the right.
const LOGO = 40

const styles = StyleSheet.create({
  row: {
    height: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  name: {
    flexShrink: 1,
  },
  mainText: {
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
  },
  value: {
    maxWidth: '50%',
    alignItems: 'flex-end',
  },
  price: {
    fontFamily: F.black,
  },
  amount: {
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
  },
  number: {
    fontVariant: ['tabular-nums'],
  },
  add: {
    width: LOGO,
    height: LOGO,
    borderRadius: LOGO / 2,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: {
    flex: 1,
    gap: 2,
  },
})
