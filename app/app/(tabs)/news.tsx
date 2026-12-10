import * as WebBrowser from 'expo-web-browser'
import { useRouter } from 'expo-router'
import { Headphones, Sparkles, Zap } from 'lucide-react-native'
import { Fragment, useMemo, useState } from 'react'
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { NewsRow } from '@/components/NewsRow'
import { Bone, Shimmer } from '@/components/Skeleton'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { NewsListSkeleton } from '@/components/skeletons'
import { Attribution, Chip, Enter, ErrorRow, I, Label, Screen, T } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { type Breaking, heldIds, useAssets, useDigest, useNews, useRefresh } from '@/lib/api'
import { type Bucket, bucketOf } from '@/lib/time'
import { usePortfolio } from '@/lib/use-portfolio'

const RED = '#E5534B'
const urlOf = (id: string) => (id.startsWith('http') ? id : null)

type Story =
  | { kind: 'breaking'; key: string; item: Breaking }
  | { kind: 'tldr'; key: string; n: number; text: string; url: string | null }

/** One big swipeable card: a breaking move (red) or a TL;DR line (sky). */
function StoryCard({ s, width, ai }: { s: Story; width: number; ai: boolean }) {
  const router = useRouter()
  const breaking = s.kind === 'breaking'
  const onPress = () =>
    breaking ? router.push(`/asset/${s.item.assetId}`) : s.url && WebBrowser.openBrowserAsync(s.url)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={breaking ? 'button' : 'link'}
      style={({ pressed }) => ({
        width,
        minHeight: 172,
        borderRadius: 28,
        padding: 20,
        gap: 12,
        justifyContent: 'space-between',
        backgroundColor: breaking ? '#FDEDE3' : C.card,
        borderWidth: 2,
        borderBottomWidth: 5,
        borderColor: breaking ? 'rgba(229,83,75,0.35)' : C.border,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {breaking ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              borderRadius: 12,
              paddingHorizontal: 10,
              height: 24,
              backgroundColor: RED,
            }}
          >
            <I icon={Zap} size={12} color="#FFFFFF" fill="#FFFFFF" />
            <T v="label" color="#FFFFFF">
              BREAKING
            </T>
          </View>
        ) : (
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 10,
              backgroundColor: C.chip,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="captionB" color="#2A74B8">
              {String(s.n)}
            </T>
          </View>
        )}
        <T v="captionB" color={C.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
          {breaking ? `${s.item.symbol} · last ${s.item.windowHours}h` : 'Top story'}
        </T>
      </View>
      <T style={{ fontFamily: F.head, fontSize: 20, lineHeight: 26, color: C.text }} numberOfLines={4}>
        {breaking
          ? `${s.item.symbol} is ${s.item.changePct >= 0 ? 'up' : 'down'} ${Math.abs(s.item.changePct).toFixed(1)}%`
          : s.text}
      </T>
      <T v="caption" color={C.muted} numberOfLines={2}>
        {breaking
          ? (s.item.headline?.title ?? 'Tap to see the chart')
          : ai
            ? 'Summarized by AI from today’s headlines'
            : 'From today’s headlines'}
      </T>
    </Pressable>
  )
}

const BUCKETS: Bucket[] = ['Last hour', 'Today', 'Earlier']

export default function News() {
  const router = useRouter()
  const { width } = useWindowDimensions()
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
      ...d.breaking.map((b) => ({ kind: 'breaking' as const, key: 'b-' + b.assetId, item: b })),
      ...d.bullets.slice(0, 3).map((b, i) => ({
        kind: 'tldr' as const,
        key: 't-' + i,
        n: i + 1,
        text: b.text,
        url: b.newsIds.map(urlOf).find(Boolean) ?? null,
      })),
    ]
  }, [dq.data])

  // Grouped by age relative to the fetch time (keeps render pure).
  const groups = useMemo(() => {
    const g = new Map<Bucket, typeof items>()
    const seen = new Set<string>() // keys must be unique even if the feed repeats a story
    for (const n of items) {
      if (seen.has(n.id)) continue
      seen.add(n.id)
      const b = bucketOf(n.publishedAt, dataUpdatedAt)
      g.set(b, [...(g.get(b) ?? []), n])
    }
    return BUCKETS.filter((b) => g.get(b)?.length).map((b) => [b, g.get(b)!] as const)
  }, [items, dataUpdatedAt])

  const cardW = width - 40 - 36 // peek the next card so it reads as swipeable

  return (
    <Screen bottomSpace={TAB_SPACE} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="h1">News</T>
        <Pressable
          onPress={() => router.push('/radio')}
          accessibilityRole="button"
          accessibilityLabel="Play today's Morning Radio"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            height: 36,
            paddingHorizontal: 14,
            borderRadius: 18,
            backgroundColor: pressed ? C.primary : C.chip,
          })}
        >
          <I icon={Headphones} size={16} color={C.onPrimary} />
          <T v="captionB" color={C.onPrimary}>
            Radio · 1 min
          </T>
        </Pressable>
      </View>

      {/* Top stories: breaking moves first, then the TL;DR, as big swipeable cards */}
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <I icon={Sparkles} size={14} color={C.muted} />
          <Label>Top stories · last 24h</Label>
        </View>
        {dq.isLoading ? (
          <Shimmer>
            <Bone w={cardW} h={172} r={28} />
          </Shimmer>
        ) : stories.length > 0 ? (
          <FlatList
            horizontal
            data={stories}
            keyExtractor={(s) => s.key}
            renderItem={({ item }) => <StoryCard s={item} width={cardW} ai={dq.data?.source === 'llm'} />}
            ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 12}
            decelerationRate="fast"
            style={{ marginHorizontal: -20 }}
            contentContainerStyle={{ paddingHorizontal: 20 }}
          />
        ) : (
          <T color={C.muted}>No big stories in the last 24 hours.</T>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="For you" on={tab === 'mine'} onPress={() => setTab('mine')} />
        <Chip label="All markets" on={tab === 'all'} onPress={() => setTab('all')} />
      </View>
      {tab === 'mine' && held.length === 0 && (
        <T v="caption" color={C.muted}>
          News about what you own shows up here once you buy something. Here is the wider market meanwhile.
        </T>
      )}

      {isLoading && <NewsListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the news." onRetry={() => nq.refetch()} />}
      {groups.map(([bucket, list]) => (
        <View key={bucket} style={{ gap: 4 }}>
          <Label>{bucket}</Label>
          {list.map((n, i) => (
            <Fragment key={n.id}>
              {i > 0 && <View style={{ height: 1, marginLeft: 52, backgroundColor: C.border }} />}
              <Enter i={i}>
                <NewsRow item={n} asset={assets.find((a) => a.id === n.assetId)} />
              </Enter>
            </Fragment>
          ))}
        </View>
      ))}
      <Attribution />
    </Screen>
  )
}
