import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { ArrowDownToLine, Play, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import { AssetRow } from '@/components/AssetRow'
import { BalanceCard } from '@/components/BalanceCard'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { OttoLoader, useSlow } from '@/components/OttoLoader'
import { HomeSkeleton } from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Enter, ErrorRow, Screen, Section, T } from '@/components/ui'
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
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Icon size={play ? 16 : 18} color={C.text} fill={play ? C.text : 'none'} strokeWidth={play ? 2 : 2.6} />
      <T v="bodyB" numberOfLines={1} adjustsFontSizeToFit style={styles.actionLabel}>
        {label}
      </T>
    </Pressable>
  )
}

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
        <View style={styles.loader}>
          <OttoLoader caption="Otto is fetching your assets…" />
        </View>
      </Screen>
    )

  return (
    <Screen
      bottomSpace={TAB_SPACE}
      contentContainerStyle={styles.content}
      onRefresh={refresh.onRefresh}
      refreshing={refresh.refreshing}
    >
      <View style={styles.header}>
        <Image
          source={require('@/assets/brand/logo.svg')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="Oto"
        />
        <Pressable
          onPress={() => router.navigate('/profile')}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
        >
          <UserRound size={20} color={C.muted} />
        </Pressable>
      </View>

      {loading ? (
        <HomeSkeleton />
      ) : (
        <>
          <BalanceCard
            connected={!!wallet.account}
            total={portfolio?.totalUsd ?? 0}
            changeUsd={changeUsd}
            hasHoldings={holdings.length > 0}
          />

          <View style={styles.actions}>
            {wallet.account ? (
              <HomeAction icon={Plus} label="Buy" onPress={() => router.navigate('/discover')} />
            ) : (
              <HomeAction icon={Wallet} label="Connect wallet" onPress={connect} />
            )}
            <HomeAction icon={Play} label="Today’s news" onPress={() => router.push('/radio')} play />
          </View>

          <View style={styles.holdings}>
            {wallet.account && pq.isError && (
              <ErrorRow message="We couldn't load your assets." onRetry={() => pq.refetch()} />
            )}

            {holdings.length > 0
              ? holdings.map((h, i) => (
                  <Enter key={h.assetId} i={i}>
                    <AssetRow asset={h.asset} value={h.valueUsd} symbolOnly />
                  </Enter>
                ))
              : suggestions.length > 0 && (
                  <Section title="Popular to start">
                    <View>
                      {suggestions.map((a, i) => (
                        <Enter key={a.id} i={i}>
                          <AssetRow asset={a} symbolOnly />
                        </Enter>
                      ))}
                    </View>
                  </Section>
                )}
          </View>
        </>
      )}

      {!usingSamples() && (
        <View style={styles.attribution}>
          <T v="caption" color={C.muted} style={styles.attributionLabel}>
            Price data by
          </T>
          <CoinGeckoBadge variant="light" style={styles.attributionBadge} />
        </View>
      )}

      {!loading && wallet.account && (
        <Pressable
          onPress={() => router.push('/receive')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.addFunds, pressed && styles.pressed]}
        >
          <ArrowDownToLine size={16} color={C.primary} />
          <T v="bodyB" color={C.primary}>
            Add funds
          </T>
        </Pressable>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 0,
    paddingHorizontal: 24,
    gap: 0,
  },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    height: 64,
    width: (64 * 220) / 268,
    marginLeft: -4,
  },
  profile: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.surface,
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
    height: 48,
    borderRadius: 24,
    backgroundColor: C.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  actionLabel: {
    fontSize: 16,
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.65,
  },
  holdings: {
    marginTop: 24,
  },
  attribution: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    // The badge's 44pt touch area places the visible 18pt lockup 8pt below the rows.
    marginTop: -5,
  },
  attributionLabel: {
    fontSize: 12,
  },
  attributionBadge: {
    paddingHorizontal: 0,
  },
  addFunds: {
    alignSelf: 'flex-start',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
