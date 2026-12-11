import { Image } from 'expo-image'
import { usePortfolio } from '@/lib/use-portfolio'
import { ChevronDown, ChevronLeft, ChevronUp, Info } from 'lucide-react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'
import { NewsRow } from '@/components/NewsRow'
import { PressFeedback } from '@/components/PressFeedback'
import { isXStock, XStocksMark } from '@/components/AssetFacts'
import { PriceChart } from '@/components/PriceChart'
import { TimeframeTabs } from '@/components/TimeframeTabs'
import {
  AssetBodySkeleton,
  AssetHeaderSkeleton,
  ChartRefreshOverlay,
  ChartSkeleton,
  NewsListSkeleton,
} from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import {
  Attribution,
  Enter,
  ErrorRow,
  Group,
  I,
  IconButton,
  Logo,
  PrimaryButton,
  Screen,
  Section,
  StickyBar,
  STICKY_SPACE,
  T,
  compact,
  usd,
} from '@/components/ui'
import { C, F, SORA_CARD } from '@/constants/theme'
import { useAsset, useChart, useNews, usePrices } from '@/lib/api'
import { LIVE_WINDOW, ottoTake, type Range, TF_PHRASE } from '@/lib/take'

const NEWS_MAX_AGE_MS = 14 * 86_400_000
const TFS = ['Live', '1D', '1W', '1M', '3M', '1Y', 'ALL'] as const satisfies readonly Range[]

export default function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const wallet = useSeekerWallet()
  const aq = useAsset(id)
  const { data: a, isLoading, isError } = aq
  const nq = useNews([id])
  // Only this asset's stories from the last two weeks; old or general headlines read as today's news about it.
  const news = (nq.data ?? []).filter(
    (n) => n.assetId === id && nq.dataUpdatedAt - Date.parse(n.publishedAt) < NEWS_MAX_AGE_MS,
  )
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const [tf, setTf] = useState<Range>('1W')
  const live = tf === 'Live'
  // Live is client-side: seed it with the 1D series, then extend it with price ticks every 5s.
  const cq = useChart(id, live ? '1D' : tf)
  const { data: chart, isLoading: chartLoading, isError: chartError } = cq
  const chartBusy = cq.isFetching
  const owned = portfolio?.holdings.find((h) => h.assetId === id)?.valueUsd ?? 0
  const [open, setOpen] = useState(false)
  const pq = usePrices([id], live ? 5_000 : 10_000)
  const tick = pq.data?.prices[id]
  // Ticking clock (5s) so "Live" can lapse; Date.now() is only called inside the interval callback.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])
  const tickAt = tick ? Date.parse(tick.updatedAt) : NaN
  const ageMs = tick && !Number.isNaN(tickAt) ? Math.max(0, Math.max(now, pq.dataUpdatedAt) - tickAt) : Infinity
  const fresh = ageMs < 30_000
  const price = tick?.price ?? a?.priceUsd ?? 0
  const ageText =
    ageMs === Infinity
      ? ''
      : ageMs < 60_000
        ? `Updated ${Math.round(ageMs / 1000)}s ago`
        : `Updated ${Math.floor(ageMs / 60_000)}m ago`
  // 1D and Live: extend the series with the fresh tick so the line keeps moving between chart refreshes.
  // Live shows only the last LIVE_WINDOW seconds (at least the last 2 points so there is a line).
  const tickPrice = tick?.price
  const liveTick = useMemo(
    () => (tickPrice !== undefined && fresh ? { time: Math.floor(tickAt / 1000), value: tickPrice } : undefined),
    [tickPrice, tickAt, fresh],
  )
  const points = useMemo(() => {
    let pts = chart?.points ?? []
    if (!pts.length) return pts
    if (live) {
      const end = Math.max(pts[pts.length - 1].time, liveTick?.time ?? 0)
      const recent = pts.filter((p) => p.time >= end - LIVE_WINDOW)
      pts = recent.length >= 2 ? recent : pts.slice(-2)
    }
    if ((tf !== '1D' && !live) || !liveTick) return pts
    return liveTick.time > pts[pts.length - 1].time ? [...pts, liveTick] : pts
  }, [chart, tf, live, liveTick])
  // Change chip comes from the displayed points so header and chart agree.
  const first = points[0]?.value
  const last = points[points.length - 1]?.value
  const range = first && last !== undefined && points.length > 1 ? (last / first - 1) * 100 : undefined
  const rangeUsd = first !== undefined && last !== undefined ? last - first : 0
  const stats = a?.stats
  const sym = a?.symbol ?? ''
  const facts = [
    stats?.marketCapUsd != null && {
      label: 'Market size',
      value: compact(stats.marketCapUsd),
      help: `The total value of every ${sym} token that exists right now.`,
    },
    stats?.volume24hUsd != null && {
      label: 'Traded today',
      value: compact(stats.volume24hUsd),
      help: `How much ${sym} changed hands in the last 24 hours. Higher usually means easier to buy and sell.`,
    },
    stats?.holders != null && {
      label: 'People holding',
      value: Intl.NumberFormat('en-US').format(stats.holders),
      help: `Wallets that hold ${sym} today.`,
    },
    a?.referencePriceUsd != null && {
      label: 'Real stock price',
      value: usd(a.referencePriceUsd),
      help: `The price of the actual share on the stock exchange${a.marketOpen ? '' : ' at its last close'}. The token trades 24/7, so the two can drift apart.`,
    },
    a?.premiumPct != null && {
      label: 'vs. the real stock',
      value:
        Math.abs(a.premiumPct) < 0.05
          ? 'Same'
          : `${a.premiumPct >= 0 ? '+' : '−'}${Math.abs(a.premiumPct).toFixed(1)}%`,
      help: `How far the token's price is ${a.premiumPct >= 0 ? 'above' : 'below'} the share price on the stock exchange.`,
    },
    a?.marketOpen !== undefined && {
      label: 'US market',
      value: a.marketOpen ? 'Open' : 'Closed',
      help: 'Whether the US stock exchange is open right now. The token trades even when it is closed.',
    },
    a && {
      label: 'Trading hours',
      value: a.tradingHours,
      help: a.tradingHours === '24/7' ? 'Buy any time, weekends included.' : 'Trades on weekdays, around the clock.',
    },
    a && {
      label: 'Issued by',
      value: a.issuer,
      mark: isXStock(a),
      help: 'The company that holds the real asset behind each token.',
    },
  ].filter(Boolean) as FactProps[]

  return (
    <Screen
      wash
      bottomSpace={STICKY_SPACE}
      contentContainerStyle={{ paddingTop: 0, gap: 20 }}
      footer={
        a && (
          <StickyBar>
            <View style={{ flex: 1 }}>
              <T v="caption" color={C.muted}>
                You hold
              </T>
              <T v="bodyB" style={{ fontFamily: F.black, fontVariant: ['tabular-nums'] }}>
                {usd(owned)}
              </T>
            </View>
            <PrimaryButton label="Buy from $5" onPress={() => router.push(`/buy/${id}`)} style={{ flex: 1.4 }} />
          </StickyBar>
        )
      }
    >
      <View style={{ flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 12 }}>
        <IconButton
          icon={ChevronLeft}
          label="Back"
          bg={C.card}
          border
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        {isLoading && <AssetHeaderSkeleton />}
        {a && (
          <>
            <Logo asset={a} size={40} />
            <View style={{ flex: 1 }}>
              <T v="bodyB" style={{ fontSize: 16 }} numberOfLines={1}>
                {a.name.replace(' xStock', '')}
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {isXStock(a) && <XStocksMark />}
                <T v="captionB" color={C.muted}>
                  {a.symbol}
                </T>
                <T v="caption" color={C.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {a.blurb}
                </T>
              </View>
            </View>
          </>
        )}
      </View>
      {isLoading && (
        <AssetBodySkeleton>
          <TimeframeTabs options={TFS} value={tf} onChange={setTf} />
        </AssetBodySkeleton>
      )}
      {isError && <ErrorRow message="We couldn't load this asset." onRetry={() => aq.refetch()} />}
      {a && (
        <>
          <View style={{ gap: 16, marginTop: 8 }}>
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T
                  v="display"
                  color={C.primary}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    fontFamily: F.black,
                    fontSize: 44,
                    lineHeight: 52,
                    fontVariant: ['tabular-nums'],
                    flexShrink: 1,
                  }}
                >
                  {usd(price)}
                </T>
                {tick && fresh && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      height: 22,
                      paddingHorizontal: 8,
                      borderRadius: 11,
                      backgroundColor: C.upBg,
                    }}
                  >
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.up }} />
                    <T v="captionB" color={C.onUpBg}>
                      Live
                    </T>
                  </View>
                )}
                {tick && !fresh && ageText !== '' && (
                  <T v="caption" color={C.muted}>
                    {ageText}
                  </T>
                )}
              </View>
              {range !== undefined && (
                <View
                  style={{
                    alignSelf: 'flex-start',
                    height: 26,
                    paddingHorizontal: 10,
                    borderRadius: 13,
                    justifyContent: 'center',
                    backgroundColor: range >= 0 ? C.upBg : C.downBg,
                  }}
                >
                  <T v="captionB" color={range >= 0 ? C.onUpBg : C.onDownBg} style={{ fontVariant: ['tabular-nums'] }}>
                    {`${range >= 0 ? '+' : '−'}$${Math.abs(rangeUsd).toFixed(2)} (${range >= 0 ? '+' : '−'}${Math.abs(range).toFixed(1)}%) ${TF_PHRASE[tf]}`}
                  </T>
                </View>
              )}
            </View>
            {points.length > 1 ? (
              <View>
                <PriceChart points={points} tfKey={tf} loading={chartBusy && !live} live={live} tick={liveTick} />
                {chartBusy && <ChartRefreshOverlay />}
              </View>
            ) : chartLoading ? (
              <ChartSkeleton />
            ) : chartError ? (
              <ErrorRow message="The chart isn't available right now." onRetry={() => cq.refetch()} />
            ) : (
              <View style={{ height: 180, alignItems: 'center', justifyContent: 'center' }}>
                <T color={C.muted}>No chart data for this range.</T>
              </View>
            )}
            <TimeframeTabs options={TFS} value={tf} onChange={setTf} />
          </View>

          <PressFeedback
            onPress={() => setOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={[SORA_CARD, { borderRadius: 22, padding: 16, flexDirection: 'row', gap: 12 }]}
          >
            <Image
              source={require('@/assets/brand/otto_head.svg')}
              style={{ width: 44, height: 44 }}
              accessible={false}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <T v="bodyB" style={{ fontSize: 16, flexShrink: 1 }}>
                  What do you own?
                </T>
                <I icon={open ? ChevronUp : ChevronDown} size={16} color={C.muted} />
              </View>
              {a.explainer.slice(0, open ? undefined : 1).map((line) => (
                <T key={line} color={C.muted} style={{ fontSize: 14 }}>
                  {line}
                </T>
              ))}
            </View>
          </PressFeedback>
          <Attribution note="Live price and holders: GeckoTerminal. Stock price: Jupiter." />

          <View style={[SORA_CARD, { borderRadius: 22, padding: 16, gap: 4 }]}>
            <T v="label" color={C.muted}>
              Otto&apos;s take
            </T>
            <T>
              {ottoTake({
                name: a.name.replace(' xStock', ''),
                pct: range,
                tf,
                hours: a.tradingHours,
              })}
            </T>
          </View>

          <Section title="About this token">
            <View>
              {facts.map((f, i) => (
                <Fact key={f.label} {...f} first={i === 0} />
              ))}
            </View>
          </Section>

          <Section title="Latest news">
            {nq.isLoading ? (
              <NewsListSkeleton rows={2} />
            ) : news.length === 0 ? (
              <T color={C.muted}>No fresh stories for this one.</T>
            ) : (
              <Group>
                {news.slice(0, 4).map((n, i) => (
                  <Enter key={n.id} i={i}>
                    <NewsRow item={n} asset={a} />
                  </Enter>
                ))}
              </Group>
            )}
          </Section>
        </>
      )}
    </Screen>
  )
}

type FactProps = { label: string; value: string; help: string; first?: boolean; mark?: boolean }

/** Plain label + value; tap to reveal a one-line explanation. Card-less row with a hairline divider. */
function Fact({ label, value, help, first, mark }: FactProps) {
  const [show, setShow] = useState(false)
  return (
    <PressFeedback
      onPress={() => setShow((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: show }}
      accessibilityLabel={`${label}, ${value}. Tap for what this means`}
      style={{
        paddingVertical: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: C.borderSky,
        gap: 4,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T color={C.muted} numberOfLines={1} style={{ flexShrink: 0 }}>
          {label}
        </T>
        <I icon={Info} size={14} color={show ? C.text : C.tertiary} />
        <View style={{ flex: 1 }} />
        {mark && <XStocksMark size={18} />}
        <T v="bodyB" numberOfLines={1} style={{ flexShrink: 1, minWidth: 0, textAlign: 'right' }}>
          {value}
        </T>
      </View>
      {show && (
        <T v="caption" color={C.muted}>
          {help}
        </T>
      )}
    </PressFeedback>
  )
}
