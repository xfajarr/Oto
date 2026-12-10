import { useRouter } from 'expo-router'
import { Children, Fragment, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { C } from '@/constants/theme'
import { Change, Logo, T, usd } from '@/components/ui'
import type { Asset } from '@/lib/api'

/** Rows sit straight on the page: no card, hairline dividers inset past the logo. */
export function AssetList({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean)
  return (
    <View>
      {rows.map((r, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={{ height: 1, marginLeft: 60, backgroundColor: C.border }} />}
          {r}
        </Fragment>
      ))}
    </View>
  )
}

/** 72px row: round logo, name over symbol/blurb, price over 24h change. */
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
  return (
    <Pressable
      onPress={() => router.push(`/asset/${asset.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${asset.name}, ${usd(value ?? asset.priceUsd)}`}
      style={({ pressed }) => ({
        height: 72,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Logo asset={asset} size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyB" numberOfLines={1}>
          {asset.name.replace(' xStock', '')}
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <T v="captionB" color={C.muted}>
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
        <T v="bodyB">{usd(value ?? asset.priceUsd)}</T>
        {showChange && <Change pct={asset.change24hPct} />}
      </View>
    </Pressable>
  )
}
