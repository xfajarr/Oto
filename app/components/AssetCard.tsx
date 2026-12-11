import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Polyline } from 'react-native-svg'
import { PressFeedback } from '@/components/PressFeedback'
import { Logo, usd } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { useAsset, usingSamples, type Asset } from '@/lib/api'
import { sparkPoints } from '@/lib/spark'

const SPARK_HEIGHT = 26

export function AssetCard({ asset }: { asset: Asset }) {
  const router = useRouter()
  const [width, setWidth] = useState(0)
  // Sample history is synthetic, so the line is drawn from live data only.
  const live = !usingSamples()
  const history = useAsset(asset.id).data?.sparkline7d
  const points = live && history ? sparkPoints(history, width, SPARK_HEIGHT) : ''
  const up = asset.change24hPct >= 0
  const name = asset.name.replace(' xStock', '')
  const price = usd(asset.priceUsd)
  const change = `${up ? '+' : '−'}${Math.abs(asset.change24hPct).toFixed(1)}%`

  return (
    <PressFeedback
      scale
      onPress={() => router.push(`/asset/${asset.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${price}, ${change} today`}
      style={styles.card}
    >
      <View style={styles.top}>
        <Logo asset={asset} size={36} />
        <View style={[styles.pill, { backgroundColor: up ? C.upBg : C.downBg }]}>
          <Text style={[styles.change, { color: up ? C.onUpBg : C.onDownBg }]}>{change}</Text>
        </View>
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
    flex: 1,
    minWidth: 0,
    borderRadius: 22,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderSky,
    boxShadow: '0 6px 18px rgba(60, 140, 180, 0.1)',
    paddingTop: 12,
    paddingHorizontal: 12,
    paddingBottom: 14,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  pill: {
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    justifyContent: 'center',
  },
  change: {
    fontFamily: F.bold,
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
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
