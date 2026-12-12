import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { Newspaper, Play } from 'lucide-react-native'
import { Fragment, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tabBarHeight } from '@/components/FloatingTabBar'
import { NewsRow } from '@/components/NewsRow'
import { PressFeedback } from '@/components/PressFeedback'
import { Bone, Shimmer } from '@/components/Skeleton'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { NewsListSkeleton } from '@/components/skeletons'
import { Attribution, Change, Chip, Enter, ErrorRow, I, Label, Logo, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { type Breaking, heldIds, useAssets, useDigest, useNews, useRefresh } from '@/lib/api'
import { type Bucket, bucketOf } from '@/lib/time'
import { usePortfolio } from '@/lib/use-portfolio'

const BUCKETS: Bucket[] = ['Last hour', 'Today', 'Earlier']
const FEEDS = [
  { key: 'mine', label: 'For you' },
  { key: 'all', label: 'All markets' },
] as const

type Story = { key: string; text: string; url?: string; breaking?: Breaking }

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
  const leadAction = lead && openStory(lead)
  const leadCopy = lead ? (
    <>
      <View style={styles.leadBadges}>
        <T v="captionB" color={C.muted}>
          Top story
        </T>
        <StoryBadge breaking={!!lead.breaking} />
      </View>
      <T v="bodyB" style={styles.storyTitle}>
        {lead.text}
      </T>
      {lead.breaking && (
        <T v="caption" color={C.muted}>
          {lead.breaking.headline?.title ?? 'Tap to see the chart'}
        </T>
      )}
    </>
  ) : (
    <T v="h2">Morning Radio</T>
  )

  return (
    <Screen
      onRefresh={refresh.onRefresh}
      refreshing={refresh.refreshing}
      contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight(bottom) + 2 }]}
    >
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
          News about what you own shows up here once you buy something. Here is the wider market meanwhile.
        </T>
      )}

      <Enter>
        <View style={styles.leadRow}>
          <View style={styles.leadBody}>
            {dq.isLoading ? (
              <Shimmer>
                <View style={styles.leadCopy}>
                  <Bone w={60} h={16} r={8} />
                  <Bone h={24} r={8} />
                  <Bone w="76%" h={24} r={8} />
                </View>
              </Shimmer>
            ) : leadAction ? (
              <PressFeedback
                onPress={leadAction}
                accessibilityRole={lead.breaking ? 'button' : 'link'}
                style={styles.leadCopy}
              >
                {leadCopy}
              </PressFeedback>
            ) : (
              <View style={styles.leadCopy}>{leadCopy}</View>
            )}
            <PressFeedback
              onPress={() => router.push('/radio')}
              accessibilityRole="button"
              accessibilityLabel="Play today's Morning Radio"
              style={styles.play}
            >
              <I icon={Play} size={18} color={C.label} fill={C.label} />
              <T v="bodyB" color={C.label} style={styles.playLabel}>
                Play today’s radio
              </T>
            </PressFeedback>
          </View>
          <Image
            source={require('@/assets/brand/otto_listen.svg')}
            contentFit="contain"
            accessible={false}
            style={styles.otto}
          />
        </View>
      </Enter>

      <View style={{ gap: 4, marginTop: 8 }}>
        <T v="bodyB" style={{ fontSize: 16 }}>
          Top stories from the last 24 hours
        </T>
        {!!lead && (
          <T v="caption" color={C.muted}>
            {dq.data?.source === 'llm' ? 'Summarized by AI from today’s headlines' : 'From today’s headlines'}
          </T>
        )}
        {!dq.isLoading && !lead && <T color={C.muted}>No big stories in the last 24 hours.</T>}
      </View>
      {more.length > 0 && (
        <View style={styles.digest}>
          {more.map((s, i) => {
            const action = openStory(s)
            const item = s.url && items.find((n) => n.id === s.url || n.url === s.url)
            const assetId = s.breaking?.assetId ?? (item ? item.assetId : null)
            const asset = assets.find((a) => a.id === assetId)
            const content = (
              <View style={styles.digestRow}>
                {asset ? (
                  <Logo asset={asset} />
                ) : (
                  <View style={styles.storyIcon}>
                    <I icon={Newspaper} color={C.muted} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <T v="bodyB" numberOfLines={2} style={styles.storyTitle}>
                    {s.breaking?.headline?.title ?? s.text}
                  </T>
                  {s.breaking && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <T v="caption" color={C.muted}>
                        {s.breaking.symbol} ·
                      </T>
                      <Change pct={s.breaking.changePct} />
                      <T v="caption" color={C.muted}>{`· last ${s.breaking.windowHours}h`}</T>
                    </View>
                  )}
                </View>
                <StoryBadge breaking={!!s.breaking} />
              </View>
            )
            return (
              <Enter key={s.key} i={i}>
                {action ? (
                  <PressFeedback onPress={action} accessibilityRole={s.breaking ? 'button' : 'link'}>
                    {content}
                  </PressFeedback>
                ) : (
                  content
                )}
              </Enter>
            )
          })}
        </View>
      )}

      {isLoading && <NewsListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the news." onRetry={() => nq.refetch()} />}
      {groups.map(([bucket, list]) => (
        <View key={bucket} style={{ gap: 4 }}>
          <Label>{bucket}</Label>
          {list.map((n, i) => (
            <Fragment key={n.id}>
              {i > 0 && <View style={{ height: 1, marginLeft: 52, backgroundColor: C.fill }} />}
              <Enter i={i}>
                <NewsRow item={n} asset={assets.find((a) => a.id === n.assetId)} />
              </Enter>
            </Fragment>
          ))}
        </View>
      ))}
      <Attribution caption="News by" />
    </Screen>
  )
}

function StoryBadge({ breaking }: { breaking: boolean }) {
  return (
    <View style={styles.badge}>
      <T v="captionB" color={C.label}>
        {breaking ? 'Breaking' : 'TL;DR'}
      </T>
    </View>
  )
}

const styles = StyleSheet.create({
  content: { paddingTop: 0, gap: 12 },
  titleRow: { height: 56, justifyContent: 'center' },
  title: { fontSize: 28, lineHeight: 36, includeFontPadding: false },
  feeds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  leadRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  leadBody: { flex: 1, gap: 12 },
  leadCopy: { gap: 4, minHeight: 44, justifyContent: 'center' },
  leadBadges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  otto: { width: 88, height: 88 },
  play: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    alignSelf: 'flex-start',
    backgroundColor: C.fill,
  },
  playLabel: { flexShrink: 1, fontSize: 16, lineHeight: 24, includeFontPadding: false },
  digest: { marginTop: -4 },
  digestRow: { minHeight: 64, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  storyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyTitle: { fontSize: 16, lineHeight: 24, includeFontPadding: false },
  badge: { borderRadius: 14, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: C.fill },
})
