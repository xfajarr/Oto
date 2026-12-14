import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Info, X } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { isXStock, XStocksMark } from '@/components/AssetFacts'
import { HeadlinePlayer, useHeadline } from '@/components/HeadlinePlayer'
import { NewsRow } from '@/components/NewsRow'
import { PressFeedback } from '@/components/PressFeedback'
import { PRICE_CHART_HEIGHT, PriceChart } from '@/components/PriceChart'
import { Sheet } from '@/components/Sheet'
import { TimeframeTabs } from '@/components/TimeframeTabs'
import {
  AssetBodySkeleton,
  AssetHeaderSkeleton,
  ChartRefreshOverlay,
  ChartSkeleton,
  NewsListSkeleton,
} from '@/components/skeletons'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, Enter, ErrorRow, I, Logo, Parts, T, compact, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { useAsset, useChart, useNews, usePrices } from '@/lib/api'
import { useLivePrice } from '@/lib/live'
import { LIVE_WINDOW, ottoTake, type Range, TF_PHRASE } from '@/lib/take'
import { usePortfolio } from '@/lib/use-portfolio'

const NEWS_MAX_AGE_MS = 14 * 86_400_000
const TFS = ['Live', '1D', '1W', '1M', '3M', '1Y', 'ALL'] as const satisfies readonly Range[]

export default function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { bottom } = useSafeAreaInsets()
  const wallet = useSeekerWallet()
  const aq = useAsset(id)
  const { data: a, isLoading, isError } = aq
  const nq = useNews([id])
  // A general or old headline can read like current news about this asset.
  const news = (nq.data ?? []).filter(
    (n) => n.assetId === id && nq.dataUpdatedAt - Date.parse(n.publishedAt) < NEWS_MAX_AGE_MS,
  )
  const headline = useHeadline([id], news.slice(0, 4))
  // Keep the portfolio cache warm for Buy while viewing an asset; it also tells whether there is any to sell.
  const holds = !!usePortfolio(wallet.account?.address).data?.holdings.some((h) => h.assetId === id && h.amount > 0)
  const [tf, setTf] = useState<Range>('1W')
  const live = tf === 'Live'
  // Live uses the 1D series as a seed for price ticks.
  const cq = useChart(id, live ? '1D' : tf)
  const { data: chart, isLoading: chartLoading, isError: chartError } = cq
  const chartBusy = cq.isFetching
  // The stream pushes each trade; polling backs it up, and slows down while the stream is connected.
  const stream = useLivePrice(id)
  const pq = usePrices([id], stream.connected ? 30_000 : live ? 5_000 : 10_000)
  const tick = stream.tick ?? pq.data?.prices[id]
  // Let the live badge expire even when no new prices arrive.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])
  const tickAt = tick ? Date.parse(tick.updatedAt) : NaN
  const ageMs = tick && !Number.isNaN(tickAt) ? Math.max(0, Math.max(now, pq.dataUpdatedAt) - tickAt) : Infinity
  // A connected stream is live even between trades: no trade means the price has not moved.
  const fresh = (stream.connected && !!stream.tick) || ageMs < 30_000
  const price = tick?.price ?? a?.priceUsd ?? 0
  const ageText =
    ageMs === Infinity
      ? ''
      : ageMs < 60_000
        ? `Updated ${Math.round(ageMs / 1000)}s ago`
        : `Updated ${Math.floor(ageMs / 60_000)}m ago`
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
  // Use the plotted points so the header and chart agree.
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

  const name = a?.name.replace(' xStock', '') ?? ''
  const changeColor = range === undefined ? C.text : range >= 0 ? C.up : C.down
  const sign = (range ?? 0) >= 0 ? '+' : '−'

  return (
    <Sheet fullHeight>
      {(close) => (
        <>
          <StatusBar style="light" />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.content, !a && { paddingBottom: bottom + 24 }]}
            contentInsetAdjustmentBehavior="never"
          >
            <Enter>
              <View style={styles.header}>
                {isLoading && <AssetHeaderSkeleton />}
                {a && (
                  <>
                    <Logo asset={a} size={48} />
                    <View style={styles.identity}>
                      <T v="h2" style={styles.name} numberOfLines={1}>
                        {name}
                      </T>
                      <Parts v="body" parts={[a.symbol, a.blurb]} textStyle={styles.subtitle} />
                    </View>
                  </>
                )}
                <PressFeedback
                  onPress={close}
                  accessibilityRole="button"
                  accessibilityLabel="Close asset"
                  style={styles.close}
                >
                  <X size={24} color={C.text} strokeWidth={2.2} />
                </PressFeedback>
              </View>
            </Enter>
            {isLoading && (
              <AssetBodySkeleton chartHeight={PRICE_CHART_HEIGHT}>
                <TimeframeTabs options={TFS} value={tf} onChange={setTf} />
              </AssetBodySkeleton>
            )}
            {isError && (
              <View style={styles.inset}>
                <ErrorRow message="We couldn't load this asset." onRetry={() => aq.refetch()} />
              </View>
            )}
            {a && (
              <>
                <View style={[styles.inset, styles.priceBlock]}>
                  <View style={styles.priceRow}>
                    <T v="display" numberOfLines={1} adjustsFontSizeToFit style={styles.price}>
                      {usd(price)}
                    </T>
                    {tick && fresh && (
                      <View style={styles.liveBadge}>
                        <View style={styles.liveDot} />
                        <T v="captionB" color={C.up}>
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
                    <T v="bodyB" color={changeColor} style={styles.change}>
                      {`${sign}$${Math.abs(rangeUsd).toFixed(2)} (${sign}${Math.abs(range).toFixed(1)}%) `}
                      <T color={C.muted} style={styles.change}>
                        {TF_PHRASE[tf]}
                      </T>
                    </T>
                  )}
                </View>
                <View style={styles.chart}>
                  {points.length > 1 ? (
                    <>
                      <PriceChart
                        points={points}
                        tfKey={tf}
                        loading={chartBusy && !live}
                        live={live}
                        tick={liveTick}
                        color={changeColor}
                      />
                      {chartBusy && <ChartRefreshOverlay height={PRICE_CHART_HEIGHT} />}
                    </>
                  ) : chartLoading ? (
                    <ChartSkeleton height={PRICE_CHART_HEIGHT} />
                  ) : chartError ? (
                    <View style={styles.inset}>
                      <ErrorRow message="The chart isn't available right now." onRetry={() => cq.refetch()} />
                    </View>
                  ) : (
                    <View style={styles.emptyChart}>
                      <T color={C.muted}>No chart data for this range.</T>
                    </View>
                  )}
                </View>
                <View style={styles.ranges}>
                  <TimeframeTabs options={TFS} value={tf} onChange={setTf} />
                </View>

                <View style={[styles.inset, styles.details]}>
                  <View>
                    <T v="h2" style={styles.heading}>
                      About {name}
                    </T>
                    <T v="bodyB" style={styles.take}>
                      {ottoTake({
                        name,
                        pct: range,
                        tf,
                        hours: a.tradingHours,
                      })}
                    </T>
                    <Description key={a.id} text={[a.about, ...a.explainer].filter(Boolean).join(' ')} />
                    <View style={styles.facts}>
                      {facts.map((f, i) => (
                        <Fact key={f.label} {...f} first={i === 0} />
                      ))}
                    </View>
                  </View>
                  <View style={styles.news}>
                    <T v="h2" style={styles.heading}>
                      Latest news
                    </T>
                    {nq.isLoading ? (
                      <NewsListSkeleton rows={2} />
                    ) : news.length === 0 ? (
                      <T color={C.muted}>No fresh stories for this one.</T>
                    ) : (
                      news.slice(0, 4).map((n, i) => (
                        <Enter key={n.id} i={i}>
                          <NewsRow item={n} asset={a} listening={headline.stateOf(n)} onListen={headline.toggle} />
                        </Enter>
                      ))
                    )}
                  </View>
                  <Attribution />
                </View>
              </>
            )}
          </ScrollView>
          {a && (
            <View style={[styles.footer, { paddingBottom: bottom + 6 }]}>
              <HeadlinePlayer now={headline.now} onStop={headline.stop} />
              <Enter>
                <View style={styles.trade}>
                  {holds && (
                    <PressFeedback
                      onPress={() => router.push(`/sell/${id}`)}
                      accessibilityRole="button"
                      style={[styles.buy, styles.sell]}
                    >
                      <T v="bodyB" style={styles.buyLabel}>
                        Sell
                      </T>
                    </PressFeedback>
                  )}
                  <PressFeedback
                    onPress={() => router.push(`/buy/${id}`)}
                    accessibilityRole="button"
                    style={[styles.buy, { flex: 1 }]}
                  >
                    <T v="bodyB" color={C.onPrimary} style={styles.buyLabel}>
                      {holds ? 'Buy more' : 'Buy from $1'}
                    </T>
                  </PressFeedback>
                </View>
              </Enter>
            </View>
          )}
        </>
      )}
    </Sheet>
  )
}

const DESCRIPTION_LINES = 4

function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  if (!text) return null
  return (
    <View style={styles.descriptionBlock}>
      {/* Measure unclamped text because native line events can report only the visible lines. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.measure}
      >
        <T
          style={styles.description}
          onTextLayout={(e) => setOverflows(e.nativeEvent.lines.length > DESCRIPTION_LINES)}
        >
          {text}
        </T>
      </View>
      <Enter key={expanded ? 'expanded' : 'collapsed'}>
        <T color={C.muted} style={styles.description} numberOfLines={expanded ? undefined : DESCRIPTION_LINES}>
          {text}
        </T>
      </Enter>
      {overflows && (
        <Enter>
          <PressFeedback
            onPress={() => setExpanded((value) => !value)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            style={styles.readMore}
          >
            <T v="h2" style={styles.readMoreLabel}>
              {expanded ? 'Read less ▴' : 'Read more ▾'}
            </T>
          </PressFeedback>
        </Enter>
      )}
    </View>
  )
}

type FactProps = { label: string; value: string; help: string; first?: boolean; mark?: boolean }

function Fact({ label, value, help, first, mark }: FactProps) {
  const [show, setShow] = useState(false)
  return (
    <Enter>
      <PressFeedback
        onPress={() => setShow((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: show }}
        accessibilityLabel={`${label}, ${value}. Tap for what this means`}
        style={{
          paddingVertical: 14,
          borderTopWidth: first ? 0 : 1,
          borderTopColor: C.fill,
          gap: 4,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T color={C.muted} numberOfLines={1} style={{ flexShrink: 0 }}>
            {label}
          </T>
          <I icon={Info} size={14} color={show ? C.text : C.muted} />
          <View style={{ flex: 1 }} />
          {mark && <XStocksMark size={18} />}
          <T v="bodyB" numberOfLines={1} style={{ flexShrink: 1, minWidth: 0, textAlign: 'right' }}>
            {value}
          </T>
        </View>
        {show && (
          <Enter>
            <T v="caption" color={C.muted}>
              {help}
            </T>
          </Enter>
        )}
      </PressFeedback>
    </Enter>
  )
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingTop: 20, paddingBottom: 24 },
  inset: { paddingHorizontal: 24 },
  header: {
    paddingHorizontal: 24,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
  },
  identity: { flex: 1 },
  name: { fontSize: 22, lineHeight: 28, includeFontPadding: false },
  subtitle: { fontSize: 14, lineHeight: 20, includeFontPadding: false },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceBlock: { marginTop: 16, gap: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  price: {
    fontSize: 40,
    lineHeight: 52,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.up },
  change: { fontSize: 16, lineHeight: 24, includeFontPadding: false, fontVariant: ['tabular-nums'] },
  chart: { marginTop: 16, paddingHorizontal: 16 },
  emptyChart: { height: PRICE_CHART_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  ranges: { marginTop: 12 },
  details: { marginTop: 32, gap: 24 },
  heading: { fontSize: 20, lineHeight: 28, includeFontPadding: false },
  take: { fontSize: 15, lineHeight: 24, includeFontPadding: false, marginTop: 8 },
  descriptionBlock: { marginTop: 4 },
  description: { fontSize: 16, lineHeight: 26, includeFontPadding: false },
  measure: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  readMore: { alignSelf: 'flex-start', marginTop: 4, minHeight: 40, justifyContent: 'center' },
  readMoreLabel: { fontSize: 16, lineHeight: 24, includeFontPadding: false },
  facts: { marginTop: 12 },
  news: { gap: 8 },
  footer: { paddingTop: 12, paddingHorizontal: 24, gap: 12 },
  buy: { height: 56, borderRadius: 28, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  buyLabel: { fontSize: 18, lineHeight: 24, includeFontPadding: false },
  trade: { flexDirection: 'row', gap: 12 },
  sell: { flex: 1, backgroundColor: C.fill },
})
