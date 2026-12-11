import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { ArrowDownToLine, Play, Plus, UserRound, Wallet, type LucideIcon } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { AssetCard } from '@/components/AssetCard'
import { AssetRow } from '@/components/AssetRow'
import { BalanceCard } from '@/components/BalanceCard'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { OttoLoader, useSlow } from '@/components/OttoLoader'
import { PressFeedback } from '@/components/PressFeedback'
import { HomeSkeleton } from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Enter, ErrorRow, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { useAssets, useRefresh, usingSamples } from '@/lib/api'
import { usePortfolio } from '@/lib/use-portfolio'

const WASH_HEIGHT = 220

function SkyWash() {
  return (
    <View pointerEvents="none" accessible={false} style={styles.wash}>
      <Svg width="100%" height={WASH_HEIGHT}>
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={C.surfaceSkyWash} />
            <Stop offset="1" stopColor={C.bg} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={WASH_HEIGHT} fill="url(#wash)" />
      </Svg>
    </View>
  )
}

function HomeAction({
  icon: Icon,
  label,
  onPress,
  primary = false,
  play = false,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  primary?: boolean
  play?: boolean
}) {
  const color = primary ? C.onPrimary : C.text
  return (
    <PressFeedback
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.action, primary && styles.actionPrimary]}
    >
      <Icon size={play ? 15 : 18} color={color} fill={play ? color : 'none'} strokeWidth={play ? 2 : 2.4} />
      <T v="bodyB" color={color} numberOfLines={1} adjustsFontSizeToFit style={styles.actionLabel}>
        {label}
      </T>
    </PressFeedback>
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
      backdrop={<SkyWash />}
      bottomSpace={TAB_SPACE}
      contentContainerStyle={styles.content}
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
          <UserRound size={20} color={C.muted} />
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
            hasHoldings={holdings.length > 0}
          />

          <View style={styles.actions}>
            {wallet.account ? (
              <HomeAction icon={Plus} label="Buy" onPress={() => router.navigate('/discover')} primary />
            ) : (
              <HomeAction icon={Wallet} label="Connect wallet" onPress={connect} primary />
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
                  <>
                    <T v="caption" color={C.muted} style={styles.sectionTitle}>
                      Popular to start
                    </T>
                    <Enter i={1}>
                      <View style={styles.cards}>
                        {suggestions.map((a) => (
                          <AssetCard key={a.id} asset={a} />
                        ))}
                      </View>
                    </Enter>
                  </>
                )}
          </View>
        </>
      )}

      {!usingSamples() && (
        <View style={styles.attribution}>
          <T v="caption" color={C.muted} style={styles.attributionLabel}>
            Prices by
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
  wash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    width: 46,
    height: 46,
    marginLeft: -2,
  },
  profile: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.borderSky,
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
    backgroundColor: C.surfaceSkySoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  actionPrimary: {
    backgroundColor: C.primary,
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
  sectionTitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 10,
  },
  cards: {
    flexDirection: 'row',
    gap: 10,
  },
  attribution: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    // The badge's 44pt touch area already adds 13pt above the 18pt lockup.
    marginTop: 3,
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
