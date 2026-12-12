import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { Play, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BalanceCard } from '@/components/BalanceCard'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { tabBarHeight } from '@/components/FloatingTabBar'
import { HomeAssetRow } from '@/components/HomeAssetRow'
import { OttoArt } from '@/components/OttoArt'
import { OttoLoader, useSlow } from '@/components/OttoLoader'
import { PressFeedback } from '@/components/PressFeedback'
import { HomeSkeleton } from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Enter, ErrorRow, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { useAssets, useRefresh, usingSamples } from '@/lib/api'
import { usePortfolio } from '@/lib/use-portfolio'

function HomeAction({
  icon: Icon,
  label,
  onPress,
  play = false,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  play?: boolean
}) {
  return (
    <PressFeedback onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.action}>
      <Icon size={play ? 20 : 24} color={C.label} fill={play ? C.label : 'none'} strokeWidth={play ? 2 : 2.2} />
      <T v="bodyB" color={C.label} numberOfLines={1} adjustsFontSizeToFit style={styles.actionLabel}>
        {label}
      </T>
    </PressFeedback>
  )
}

export default function Home() {
  const router = useRouter()
  const { bottom } = useSafeAreaInsets()
  const bottomSpace = tabBarHeight(bottom)
  const wallet = useSeekerWallet()
  const pq = usePortfolio(wallet.account?.address)
  const portfolio = pq.data
  const aq = useAssets()
  const assets = aq.data ?? []
  const refresh = useRefresh()
  const loading = !!wallet.account && (pq.isLoading || aq.isLoading)
  const slow = useSlow(loading)

  const holdings = (portfolio?.holdings ?? []).flatMap((h) => {
    const asset = assets.find((x) => x.id === h.assetId)
    return asset ? [{ ...h, asset }] : []
  })
  const changeUsd = holdings.reduce(
    (n, h) => n + (h.valueUsd - h.valueUsd / (1 + (h.asset.change24hPct ?? 0) / 100)),
    0,
  )
  const suggestions = assets.slice(0, 3)
  const hasHoldings = holdings.length > 0

  const connect = () => wallet.connect().catch(() => {})

  if (slow && !portfolio)
    return (
      <Screen scroll={false}>
        <View style={[styles.loader, { paddingBottom: bottomSpace }]}>
          <OttoLoader caption="Otto is fetching your assets…" />
        </View>
      </Screen>
    )

  return (
    <Screen
      contentContainerStyle={[styles.content, { paddingBottom: bottomSpace + 2 }]}
      onRefresh={refresh.onRefresh}
      refreshing={refresh.refreshing}
    >
      <View style={styles.header}>
        <Image
          source={require('@/assets/brand/enso.svg')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="Oto"
        />
        <PressFeedback
          onPress={() => router.navigate('/profile')}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={styles.profile}
        >
          <UserRound size={24} color={C.text} />
        </PressFeedback>
      </View>

      {loading ? (
        <HomeSkeleton />
      ) : (
        <>
          <BalanceCard
            connected={!!wallet.account}
            total={portfolio?.totalUsd ?? 0}
            changeUsd={changeUsd}
            hasHoldings={hasHoldings}
          />

          <View style={styles.actions}>
            {wallet.account ? (
              <HomeAction icon={Plus} label="Buy" onPress={() => router.navigate('/discover')} />
            ) : (
              <HomeAction icon={Wallet} label="Connect wallet" onPress={connect} />
            )}
            <HomeAction icon={Play} label="Today’s brief" onPress={() => router.push('/radio')} play />
          </View>

          <View style={styles.holdings}>
            {wallet.account && pq.isError && (
              <ErrorRow
                message="We couldn't load your assets."
                onRetry={() => pq.refetch()}
                art={<OttoArt pose="head" size={40} />}
              />
            )}

            {(hasHoldings || suggestions.length > 0) && (
              <T v="captionB" color={C.muted} style={styles.sectionTitle}>
                {hasHoldings ? 'Your stocks' : 'Popular to start'}
              </T>
            )}
            {hasHoldings
              ? holdings.map((h, i) => (
                  <Enter key={h.assetId} i={i}>
                    <HomeAssetRow asset={h.asset} holding={h} />
                  </Enter>
                ))
              : suggestions.map((asset, i) => (
                  <Enter key={asset.id} i={i + 1}>
                    <HomeAssetRow asset={asset} />
                  </Enter>
                ))}
          </View>
        </>
      )}

      {!usingSamples() && (
        <View style={styles.attribution}>
          <CoinGeckoBadge caption="Prices by" height={16} />
        </View>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: 0,
    paddingHorizontal: 24,
    gap: 0,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    width: 40,
    height: 40,
  },
  profile: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  action: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.fill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionLabel: {
    fontSize: 18,
    lineHeight: 24,
    includeFontPadding: false,
    flexShrink: 1,
  },
  holdings: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 14,
    lineHeight: 24,
    includeFontPadding: false,
  },
  attribution: {
    marginTop: 'auto',
    paddingTop: 8,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
