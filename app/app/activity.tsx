import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { ChevronLeft } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { Enter, IconButton, Logo, Screen, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { type ActivityItem, useWalletActivity } from '@/lib/activity'
import { useAssets } from '@/lib/api'

const day = (t: number) => {
  const d = new Date(t)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (same(d, today)) return 'Today'
  if (same(d, yesterday)) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}

/** Every buy and sale of the wallet, read from the chain (plus this phone's latest), grouped by day. Each opens on Solscan. */
export default function Activity() {
  const router = useRouter()
  const wallet = useSeekerWallet()
  const { items: activity } = useWalletActivity(wallet.account?.address)
  const { data: assets = [] } = useAssets()
  const sorted = [...activity].sort((a, b) => b.at - a.at)
  const groups = sorted.reduce<[string, ActivityItem[]][]>((out, item) => {
    const label = day(item.at)
    const last = out[out.length - 1]
    if (last?.[0] === label) last[1].push(item)
    else out.push([label, [item]])
    return out
  }, [])

  return (
    <Screen contentContainerStyle={{ paddingTop: 0, gap: 16 }}>
      <View style={styles.header}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
        <T v="h1" style={styles.title}>
          Your activity
        </T>
      </View>

      {!sorted.length && (
        <View style={styles.empty}>
          <OttoArt pose="sleep" size={140} />
          <T v="bodyB">Nothing yet</T>
          <T color={C.muted} style={{ textAlign: 'center' }}>
            Your buys and sales show up here, each with a link to the transaction.
          </T>
        </View>
      )}

      {groups.map(([label, items]) => (
        <View key={label} style={{ gap: 4 }}>
          <T v="captionB" color={C.muted}>
            {label}
          </T>
          {items.map((a, i) => {
            const asset = assets.find((x) => x.id === a.assetId)
            const sold = a.type === 'sell'
            const name = a.name.replace(' xStock', '')
            return (
              <Enter key={a.signature} i={i}>
                <PressFeedback
                  onPress={() => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${a.signature}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`${sold ? 'Sold' : 'Bought'} ${name} for ${usd(a.usd)}, view on Solscan`}
                  style={styles.row}
                >
                  <Logo asset={asset ?? { kind: 'stock', symbol: a.symbol }} size={40} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>
                      {name}
                    </T>
                    <T v="caption" color={C.muted}>
                      {`${sold ? 'Sold' : 'Bought'} at ${new Date(a.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`}
                    </T>
                  </View>
                  {/* Read as the position: a buy adds to it (green +), a sale takes from it (red −). */}
                  <T v="bodyB" color={sold ? C.down : C.up}>
                    {`${sold ? '−' : '+'}${usd(a.usd)}`}
                  </T>
                </PressFeedback>
              </Enter>
            )
          })}
        </View>
      ))}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 28, lineHeight: 36, includeFontPadding: false },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14 },
  empty: { alignItems: 'center', gap: 8, paddingTop: 48, paddingHorizontal: 24 },
})
