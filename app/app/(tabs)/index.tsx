import { useRouter } from 'expo-router'
import { Play, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BalanceCard, HOME_HEADER_HEIGHT, HOME_SIDE } from '@/components/BalanceCard'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { tabBarHeight } from '@/components/FloatingTabBar'
import { AddAssetRow, HomeAssetRow, UsdcRow } from '@/components/HomeAssetRow'
import { OttoArt } from '@/components/OttoArt'
import { OttoLoader, useSlow } from '@/components/OttoLoader'
import { PressFeedback } from '@/components/PressFeedback'
import { HomeSkeleton } from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Enter, ErrorRow, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { useAssets, useBalanceWeek, useRefresh, usingSamples } from '@/lib/api'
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
  const suggestions = assets.slice(0, 3)
  // USDC counts toward the balance and leads the list; under a cent is dust and stays hidden.
  const usdc = portfolio?.usdc ?? 0
  const hasUsdc = usdc >= 0.01
  const balanceWeek = useBalanceWeek(wallet.account?.address).data
  // The wallet's own change over the last 24 hours (hourly points), so a buy or sale is not counted as a gain or loss.
  const points = balanceWeek?.points ?? []
  const total = (portfolio?.totalUsd ?? 0) + (hasUsdc ? usdc : 0)
  const changeUsd = points.length > 1 ? total - points[Math.max(0, points.length - 25)] : 0
  const hasHoldings = holdings.length > 0 || hasUsdc

  const connect = () => wallet.connect().catch(() => {})

  if (slow && !portfolio)
    return (
      <Screen scroll={false}>
        <View style={[styles.loader, { paddingBottom: bottomSpace }]}>
          <OttoLoader caption="One moment, Otto's checking your wallet…" />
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
        <T v="h1" accessibilityRole="header" style={styles.title}>
          Home
        </T>
        <PressFeedback
          onPress={() => router.navigate('/profile')}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={styles.profile}
        >
          <UserRound size={24} fill="#8A8A8E" strokeWidth={0} />
        </PressFeedback>
      </View>

      {loading ? (
        <HomeSkeleton />
      ) : (
        <>
          <BalanceCard
            connected={!!wallet.account}
            total={total}
            changeUsd={changeUsd}
            hasHoldings={hasHoldings}
            week={balanceWeek?.points ?? []}
            weekStart={balanceWeek?.start}
            weekStep={balanceWeek?.stepMs}
          />

          <View style={styles.actions}>
            {wallet.account ? (
              <HomeAction icon={Plus} label="Buy" onPress={() => router.navigate('/discover')} />
            ) : (
              <HomeAction icon={Wallet} label="Connect wallet" onPress={connect} />
            )}
            <HomeAction icon={Play} label="Radio" onPress={() => router.push('/radio')} play />
          </View>

          <View style={styles.holdings}>
            {wallet.account && pq.isError && !portfolio && (
              <ErrorRow
                message="We couldn't load your assets."
                onRetry={() => pq.refetch()}
                art={<OttoArt pose="head" size={40} />}
              />
            )}

            {hasHoldings && (
              <T v="captionB" color={C.muted} style={styles.sectionTitle}>
                Your assets
              </T>
            )}
            {hasUsdc && (
              <Enter i={0}>
                <UsdcRow amount={usdc} />
              </Enter>
            )}
            {holdings.map((h, i) => (
              <Enter key={h.assetId} i={i + 1}>
                <HomeAssetRow asset={h.asset} holding={h} />
              </Enter>
            ))}
            {/* Until the first stock, show a few to start with, under the cash if there is some. */}
            {!holdings.length && suggestions.length > 0 && (
              <T v="captionB" color={C.muted} style={[styles.sectionTitle, hasUsdc && styles.nextSection]}>
                Popular to start
              </T>
            )}
            {!holdings.length &&
              suggestions.map((asset, i) => (
                <Enter key={asset.id} i={i + 1}>
                  <HomeAssetRow asset={asset} />
                </Enter>
              ))}
            <Enter i={(holdings.length || suggestions.length) + 1}>
              <AddAssetRow count={assets.length} first={!holdings.length} />
            </Enter>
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
    paddingHorizontal: HOME_SIDE,
    gap: 0,
  },
  header: {
    height: HOME_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 28, lineHeight: 36, includeFontPadding: false },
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
    gap: 10,
    paddingHorizontal: 20,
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
  nextSection: { marginTop: 16 },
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
