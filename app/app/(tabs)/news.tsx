import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { Play } from 'lucide-react-native'
import { type ReactNode, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tabBarHeight } from '@/components/FloatingTabBar'
import { HeadlinePlayer, useHeadline } from '@/components/HeadlinePlayer'
import { NewsImage, NewsRow } from '@/components/NewsRow'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { Bone, Shimmer } from '@/components/Skeleton'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { NewsListSkeleton } from '@/components/skeletons'
import { ago, Attribution, Change, Chip, Enter, ErrorRow, I, Logo, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { type Breaking, heldIds, type NewsItem, useAssets, useDigest, useNews, useRefresh } from '@/lib/api'
import { type Bucket, bucketOf } from '@/lib/time'
import { usePortfolio } from '@/lib/use-portfolio'

const BUCKETS: Bucket[] = ['Last hour', 'Today', 'Earlier']
const FEEDS = [
  { key: 'mine', label: 'For you' },
  { key: 'all', label: 'All markets' },
] as const
const PLAYER_SPACE = 72 // the headline player's height plus its gap, so the last story scrolls clear of it
const RADIO_BG = '#EAF4FD' // C.sky at ~15%, dark text stays readable on it

type Story = { key: string; text: string; url?: string; breaking?: Breaking; source?: string; imageUrl?: string | null }

export default function News() {
  const router = useRouter()
  const { bottom } = useSafeAreaInsets()
  const wallet = useSeekerWallet()
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const { data: assets = [] } = useAssets()
  const held = heldIds(portfolio)
  const [tab, setTab] = useState<'mine' | 'all'>(held.length ? 'mine' : 'all')
  const ids = tab === 'mine' ? held : []
  const dq = useDigest(ids)
  const nq = useNews(ids)
  const { data: items = [], isLoading, isError, dataUpdatedAt } = nq
  const refresh = useRefresh()
  const headline = useHeadline(ids)

  const stories = useMemo<Story[]>(() => {
    const d = dq.data
    if (!d) return []
    return [
      ...d.breaking.map((b) => ({
        key: 'b-' + b.assetId,
        text: `${b.symbol} is ${b.changePct >= 0 ? 'up' : 'down'} ${Math.abs(b.changePct).toFixed(1)}%`,
        breaking: b,
      })),
      ...d.bullets.slice(0, 3).map((b, i) => ({
        key: 't-' + i,
        text: b.text,
        url: b.newsIds.find((id) => id.startsWith('http')),
        source: b.source,
        imageUrl: b.imageUrl,
      })),
    ]
  }, [dq.data])

  const groups = useMemo(() => {
    const g = new Map<Bucket, typeof items>()
    const seen = new Set<string>()
    for (const n of items) {
      if (seen.has(n.id)) continue
      seen.add(n.id)
      const b = bucketOf(n.publishedAt, dataUpdatedAt)
      g.set(b, [...(g.get(b) ?? []), n])
    }
    return BUCKETS.filter((b) => g.get(b)?.length).map((b) => [b, g.get(b)!] as const)
  }, [items, dataUpdatedAt])

  // The story's source article: its picture, outlet and asset.
  const sourceOf = (s: Story): NewsItem | undefined =>
    s.breaking?.headline ?? (s.url ? items.find((n) => n.id === s.url || n.url === s.url) : undefined)
  const assetOf = (s: Story, item?: NewsItem) =>
    assets.find((a) => a.id === (s.breaking?.assetId ?? item?.assetId))

  const openStory = (s: Story): (() => void) | undefined => {
    const assetId = s.breaking?.assetId
    if (assetId) return () => router.push(`/asset/${assetId}`)
    const url = s.url
    if (url)
      return () => {
        void WebBrowser.openBrowserAsync(url)
      }
  }
  const [lead, ...more] = stories

  return (
    <Screen
      onRefresh={refresh.onRefresh}
      refreshing={refresh.refreshing}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: tabBarHeight(bottom) + 2 + (headline.now ? PLAYER_SPACE : 0) },
      ]}
      footer={
        <View style={[styles.player, { paddingBottom: tabBarHeight(bottom) + 8 }]}>
          <HeadlinePlayer now={headline.now} onStop={headline.stop} />
        </View>
      }
    >
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <T v="h1" style={styles.title}>
            News
          </T>
        </View>
        <Enter>
          <View accessibilityRole="tablist" style={styles.feeds}>
            {FEEDS.map((feed) => (
              <Chip key={feed.key} label={feed.label} on={tab === feed.key} onPress={() => setTab(feed.key)} />
            ))}
          </View>
        </Enter>
        {tab === 'mine' && held.length === 0 && (
          <T v="caption" color={C.muted}>
            Buy something to see its news here. Meanwhile, the wider market.
          </T>
        )}
      </View>

      <Enter>
        <PressFeedback
          scale
          onPress={() => router.push('/radio')}
          accessibilityRole="button"
          accessibilityLabel="Play today's Morning Radio"
          style={styles.radio}
        >
          <OttoArt pose="listen" size={64} accessible={false} />
          <View style={styles.radioCopy}>
            <T v="h2">Morning Radio</T>
            <T v="caption" color={C.label}>
              Today’s brief, read by Otto
            </T>
          </View>
          <View style={styles.play}>
            <I icon={Play} size={18} color={C.onPrimary} fill={C.onPrimary} />
          </View>
        </PressFeedback>
      </Enter>

      <View style={styles.sectionHead}>
        <T v="h2">Top stories</T>
        <T v="caption" color={C.muted}>
          {!dq.isLoading && !lead
            ? 'No big stories in the last 24 hours.'
            : dq.data?.source === 'llm'
              ? 'Summarized by Otto from the last 24 hours'
              : 'From the last 24 hours'}
        </T>
      </View>
      {dq.isLoading ? (
        <Shimmer>
          <View style={styles.hero}>
            <Bone h={190} r={0} />
            <View style={styles.heroCopy}>
              <Bone w={132} h={24} r={12} />
              <Bone h={24} r={8} />
              <Bone w="72%" h={24} r={8} />
            </View>
          </View>
        </Shimmer>
      ) : (
        lead && (
          <Enter i={1}>
            <Hero story={lead} item={sourceOf(lead)} onPress={openStory(lead)} />
          </Enter>
        )
      )}

      <View style={styles.more}>
        {more.map((s, i) => {
          const item = sourceOf(s)
          const asset = assetOf(s, item)
          const action = openStory(s)
          const row = (
            <View style={styles.storyRow}>
              <View style={styles.storyCopy}>
                <T v="bodyB" numberOfLines={3} style={styles.storyTitle}>
                  {s.breaking?.headline?.title ?? s.text}
                </T>
                {s.breaking ? (
                  <View style={styles.byline}>
                    <T v="caption" color={C.muted}>
                      {s.breaking.symbol}
                    </T>
                    <Change pct={s.breaking.changePct} />
                    <T v="caption" color={C.muted}>{`last ${s.breaking.windowHours}h`}</T>
                  </View>
                ) : (
                  <T v="caption" color={C.muted} numberOfLines={1}>
                    {['TL;DR', item?.source ?? s.source].filter(Boolean).join(' · ')}
                  </T>
                )}
              </View>
              <NewsImage
                uri={item?.imageUrl ?? s.imageUrl}
                style={styles.thumb}
                fallback={asset ? <Logo asset={asset} size={36} /> : undefined}
              />
            </View>
          )
          return (
            <Enter key={s.key} i={i}>
              {i > 0 && <View style={styles.divider} />}
              {action ? (
                <PressFeedback onPress={action} accessibilityRole={s.breaking ? 'button' : 'link'}>
                  {row}
                </PressFeedback>
              ) : (
                row
              )}
            </Enter>
          )
        })}
      </View>

      {isLoading && <NewsListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the news." onRetry={() => nq.refetch()} />}
      {groups.map(([bucket, list]) => (
        <View key={bucket}>
          <T v="h2" style={styles.bucket}>
            {bucket}
          </T>
          {list.map((n, i) => (
            <Enter key={n.id} i={i}>
              {i > 0 && <View style={styles.divider} />}
              <NewsRow
                item={n}
                asset={assets.find((a) => a.id === n.assetId)}
                listening={headline.stateOf(n)}
                onListen={headline.toggle}
              />
            </Enter>
          ))}
        </View>
      ))}
      <Attribution caption="News by" />
    </Screen>
  )
}

function Hero({ story, item, onPress }: { story: Story; item?: NewsItem; onPress?: () => void }) {
  const byline = story.breaking
    ? (story.breaking.headline?.title ?? 'Tap to see the chart')
    : item
      ? [item.source, ago(item.publishedAt)].filter(Boolean).join(' · ')
      : story.source
  const picture = item?.imageUrl ?? story.imageUrl
  const body: ReactNode = (
    <>
      {!!picture && <NewsImage uri={picture} style={styles.heroImage} />}
      <View style={styles.heroCopy}>
        <View style={styles.badges}>
          <Badge label="Top story" strong />
          <Badge label={story.breaking ? 'Breaking' : 'TL;DR'} />
        </View>
        <T v="h2" numberOfLines={4} style={styles.heroTitle}>
          {story.text}
        </T>
        {!!byline && (
          <T v="caption" color={C.muted} numberOfLines={2}>
            {byline}
          </T>
        )}
      </View>
    </>
  )
  return onPress ? (
    <PressFeedback scale onPress={onPress} accessibilityRole={story.breaking ? 'button' : 'link'} style={styles.hero}>
      {body}
    </PressFeedback>
  ) : (
    <View style={styles.hero}>{body}</View>
  )
}

function Badge({ label, strong = false }: { label: string; strong?: boolean }) {
  return (
    <View style={[styles.badge, { backgroundColor: strong ? C.primary : C.fill }]}>
      {/* One line: Android otherwise breaks "Top story" inside its own fitted width and hides "story". */}
      <T v="captionB" numberOfLines={1} color={strong ? C.onPrimary : C.label}>
        {label}
      </T>
    </View>
  )
}

const styles = StyleSheet.create({
  player: { paddingHorizontal: 16 },
  content: { paddingTop: 0, gap: 24 },
  head: { gap: 12 },
  titleRow: { height: 56, justifyContent: 'center' },
  title: { fontSize: 28, lineHeight: 36, includeFontPadding: false },
  feeds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  radio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingRight: 16,
    borderRadius: 24,
    backgroundColor: RADIO_BG,
  },
  radioCopy: { flex: 1, gap: 2 },
  play: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { borderRadius: 24, overflow: 'hidden', backgroundColor: C.group },
  heroImage: { width: '100%', aspectRatio: 16 / 9 },
  heroCopy: { padding: 16, gap: 8 },
  heroTitle: { fontSize: 20, lineHeight: 28, includeFontPadding: false },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  sectionHead: { gap: 2, marginBottom: -12 },
  bucket: { paddingBottom: 4 },
  more: { marginTop: -12 },
  storyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingVertical: 16 },
  storyCopy: { flex: 1, minHeight: 84, gap: 8, justifyContent: 'space-between' },
  storyTitle: { fontSize: 16, lineHeight: 22, includeFontPadding: false },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  thumb: { width: 84, height: 84, borderRadius: 16 },
  divider: { height: 1, backgroundColor: C.fill },
})
