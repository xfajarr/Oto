import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { Logo, T, usd } from '@/components/ui'
import { C, F } from '@/constants/theme'
import type { Asset, Holding } from '@/lib/api'

export function HomeAssetRow({ asset, holding }: { asset: Asset; holding?: Holding }) {
  const router = useRouter()
  const name = asset.name.replace(' xStock', '')
  const price = usd(holding?.valueUsd ?? asset.priceUsd)
  const amount = holding ? `${holding.amount.toLocaleString('en-US', { maximumFractionDigits: 9 })} ` : ''
  const units = amount + asset.symbol
  const pct = asset.change24hPct
  const up = pct != null && pct >= 0
  const magnitude = pct ? `${Math.abs(pct).toFixed(1)}%` : undefined
  const change = magnitude ? `${up ? '+' : '−'}${magnitude}` : '—'
  const changeLabel = magnitude ? `${up ? 'up' : 'down'} ${magnitude} today` : 'no change data'
  const changeColor = magnitude ? (up ? C.up : C.down) : C.muted

  return (
    <PressFeedback
      scale={!holding}
      onPress={() => router.push(`/asset/${asset.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${price}, ${units}, ${changeLabel}`}
      style={styles.row}
    >
      <Logo asset={asset} size={48} />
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

const styles = StyleSheet.create({
  row: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    lineHeight: 24,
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
    lineHeight: 20,
    includeFontPadding: false,
  },
  number: {
    fontVariant: ['tabular-nums'],
  },
})
