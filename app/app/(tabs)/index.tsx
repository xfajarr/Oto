import { TAB_SPACE } from '@/components/FloatingTabBar'
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { AssetList, AssetRow } from '@/components/AssetRow'
import { BalanceCard } from '@/components/BalanceCard'
import { OttoLoader, useSlow } from '@/components/OttoLoader'
import { HomeSkeleton } from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, Enter, ErrorRow, Screen, Section, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { useAssets, useRefresh } from '@/lib/api'
import { usePortfolio } from '@/lib/use-portfolio'

export default function Home() {
  const router = useRouter()
  const wallet = useSeekerWallet()
  const pq = usePortfolio(wallet.account?.address)
  const portfolio = pq.data
  const aq = useAssets()
  const assets = aq.data ?? []
  const refresh = useRefresh()
  const loading = !!wallet.account && (pq.isLoading || aq.isLoading)
  const slow = useSlow(loading)
  const now = new Date()
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'

  const holdings = (portfolio?.holdings ?? []).flatMap((h) => {
    const asset = assets.find((x) => x.id === h.assetId)
    return asset ? [{ ...h, asset }] : []
  })
  // 24h change in dollars: value now minus value a day ago, from each token's 24h % move.
  const changeUsd = holdings.reduce((n, h) => n + (h.valueUsd - h.valueUsd / (1 + h.asset.change24hPct / 100)), 0)
  const suggestions = assets.slice(0, 3)

  const connect = () => wallet.connect().catch(() => {})

  if (slow && !portfolio)
    return (
      <Screen scroll={false}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <OttoLoader caption="Otto is fetching your assets…" />
        </View>
      </Screen>
    )

  return (
    <Screen bottomSpace={TAB_SPACE} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <View>
        <T v="caption" color={C.muted}>
          {now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
        </T>
        <T v="h1">{greeting}</T>
      </View>

      {loading ? (
        <HomeSkeleton />
      ) : (
        <>
          <BalanceCard
            connected={!!wallet.account}
            total={portfolio?.totalUsd ?? 0}
            changeUsd={changeUsd}
            logos={holdings.map((h) => h.asset)}
            onBuy={() => router.navigate('/discover')}
            onReceive={() => router.push('/receive')}
            onConnect={connect}
          />

          {wallet.account && pq.isError && (
            <ErrorRow message="We couldn't load your assets." onRetry={() => pq.refetch()} />
          )}

          {holdings.length > 0 ? (
            <Section title="Your assets">
              <AssetList>
                {holdings.map((h, i) => (
                  <Enter key={h.assetId} i={i}>
                    <AssetRow asset={h.asset} value={h.valueUsd} symbolOnly />
                  </Enter>
                ))}
              </AssetList>
            </Section>
          ) : (
            suggestions.length > 0 && (
              <Section title="Popular to start">
                <AssetList>
                  {suggestions.map((a, i) => (
                    <Enter key={a.id} i={i}>
                      <AssetRow asset={a} symbolOnly />
                    </Enter>
                  ))}
                </AssetList>
              </Section>
            )
          )}
        </>
      )}
      <Attribution />
    </Screen>
  )
}
