import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Polyline } from 'react-native-svg'
import { PressFeedback } from '@/components/PressFeedback'
import { Change, Logo, usd } from '@/components/ui'
import { C, F, SORA_CARD } from '@/constants/theme'
import { useAsset, usingSamples, type Asset } from '@/lib/api'
import { sparkPoints } from '@/lib/spark'

const SPARK_HEIGHT = 26

export function AssetCard({ asset }: { asset: Asset }) {
  const router = useRouter()
  const [width, setWidth] = useState(0)
  // Sample history is synthetic, so the line is drawn from live data only.
  const live = !usingSamples()
  const history = useAsset(asset.id).data?.sparkline7d
  // Last 24 hourly points of the 7d series, so the line matches the 24h change pill.
  const points = live && history ? sparkPoints(history.slice(-24), width, SPARK_HEIGHT) : ''
  const name = asset.name.replace(' xStock', '')
  const price = usd(asset.priceUsd)
  const pct = asset.change24hPct
  const change = pct ? `${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(1)}% today` : 'no change data'

  return (
    <PressFeedback
      scale
      onPress={() => router.push(`/asset/${asset.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${price}, ${change}`}
      style={styles.card}
    >
      <View style={styles.top}>
        <Logo asset={asset} size={36} />
        <Change pct={asset.change24hPct} />
      </View>
      <Text numberOfLines={1} style={styles.name}>
        {name}
      </Text>
      <Text numberOfLines={1} style={styles.symbol}>
        {asset.symbol}
      </Text>
      <View style={live ? styles.spark : styles.noSpark} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {!!points && (
          <Svg width={width} height={SPARK_HEIGHT}>
            <Polyline
              points={points}
              fill="none"
              stroke={C.primary}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        )}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.price}>
        {price}
      </Text>
    </PressFeedback>
  )
}

const styles = StyleSheet.create({
  card: {
    ...SORA_CARD,
    // Fixed width: a third of a phone cannot fit the logo, 8dp of air and "−12.4%".
    width: 144,
    borderRadius: 22,
    padding: 16,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  name: {
    color: C.text,
    fontFamily: F.bold,
    fontSize: 15,
    lineHeight: 20,
    marginTop: 10,
  },
  symbol: {
    color: C.muted,
    fontFamily: F.body,
    fontSize: 12,
    lineHeight: 16,
  },
  spark: {
    height: SPARK_HEIGHT,
    marginTop: 8,
    marginBottom: 6,
  },
  noSpark: {
    height: 10,
  },
  price: {
    color: C.text,
    fontFamily: F.bold,
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
})
