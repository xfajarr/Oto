import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { C } from '@/constants/theme'
import { Change, Logo, T, usd } from '@/components/ui'
import type { Asset } from '@/lib/api'

export function AssetRow({
  asset,
  value,
  showChange = true,
  symbolOnly = false,
}: {
  asset: Asset
  value?: number
  showChange?: boolean
  symbolOnly?: boolean
}) {
  const router = useRouter()
  const money = usd(value ?? asset.priceUsd)

  return (
    <Pressable
      onPress={() => router.push(`/asset/${asset.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${asset.name}, ${money}`}
      style={({ pressed }) => ({
        height: symbolOnly ? 64 : 72,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Logo asset={asset} size={symbolOnly ? 40 : 48} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyB" numberOfLines={1} style={symbolOnly && { fontSize: 16 }}>
          {asset.name.replace(' xStock', '')}
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <T v={symbolOnly ? 'caption' : 'captionB'} color={C.muted}>
            {asset.symbol}
          </T>
          {!symbolOnly && (
            <T v="caption" color={C.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
              {asset.blurb}
            </T>
          )}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <T v="bodyB" style={symbolOnly && { fontSize: 16, fontVariant: ['tabular-nums'] }}>
          {money}
        </T>
        {showChange && <Change pct={asset.change24hPct} />}
      </View>
    </Pressable>
  )
}
