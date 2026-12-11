import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { Newspaper, Play } from 'lucide-react-native'
import { Fragment, useMemo, useState } from 'react'
import { View } from 'react-native'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { NewsRow } from '@/components/NewsRow'
import { PressFeedback } from '@/components/PressFeedback'
import { SkyCard } from '@/components/SkyCard'
import { Bone, Shimmer } from '@/components/Skeleton'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { NewsListSkeleton } from '@/components/skeletons'
import { Attribution, Change, Enter, ErrorRow, Group, I, Label, Logo, Screen, Segmented, T } from '@/components/ui'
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
      <T v="captionB" color={C.onSky}>
        Top story
      </T>
      <T v="h2" style={{ fontSize: 21, lineHeight: 28, marginTop: 8 }}>
        {lead.text}
      </T>
      {lead.breaking && (
        <T color={C.onSky} style={{ fontSize: 14, marginTop: 8 }}>
          {lead.breaking.headline?.title ?? 'Tap to see the chart'}
        </T>
      )}
    </>
  ) : (
    <T v="h2">Morning Radio</T>
  )

  return (
    <Screen
      wash
      bottomSpace={TAB_SPACE}
      onRefresh={refresh.onRefresh}
      refreshing={refresh.refreshing}
      contentContainerStyle={{ paddingTop: 0, gap: 16 }}
    >
      <View style={{ height: 44, justifyContent: 'center' }}>
        <T v="h1" style={{ fontSize: 28 }}>
          News
        </T>
      </View>
      <Segmented options={FEEDS} value={tab} onChange={setTab} />
      {tab === 'mine' && held.length === 0 && (
        <T v="caption" color={C.muted}>
          News about what you own shows up here once you buy something. Here is the wider market meanwhile.
        </T>
      )}

      <SkyCard style={{ padding: 24 }}>
        <Image
          source={require('@/assets/brand/otto_listen.svg')}
          contentFit="contain"
          accessible={false}
          style={{ width: 104, height: 104, position: 'absolute', right: -6, top: 14 }}
        />
        {dq.isLoading ? (
          <Shimmer>
            <View style={{ gap: 8, paddingRight: 84 }}>
              <Bone w={60} h={16} r={8} base={C.surfaceSkyLight} />
              <Bone w="100%" h={24} r={8} base={C.surfaceSkyLight} />
              <Bone w="76%" h={24} r={8} base={C.surfaceSkyLight} />
            </View>
          </Shimmer>
        ) : leadAction ? (
          <PressFeedback
            onPress={leadAction}
            accessibilityRole={lead.breaking ? 'button' : 'link'}
            style={{ minHeight: 44, paddingRight: 76 }}
          >
            {leadCopy}
          </PressFeedback>
        ) : (
          <View style={{ paddingRight: 76 }}>{leadCopy}</View>
        )}
        <PressFeedback
          onPress={() => router.push('/radio')}
          accessibilityRole="button"
          accessibilityLabel="Play today's Morning Radio"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            minHeight: 48,
            marginTop: 16,
            paddingLeft: 6,
            paddingRight: 20,
            borderRadius: 24,
            alignSelf: 'flex-start',
            backgroundColor: C.primary,
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: C.card,
            }}
          >
            <I icon={Play} size={16} color={C.primary} fill={C.primary} />
          </View>
          <T v="bodyB" color={C.onPrimary} style={{ fontSize: 16 }}>
            Play today’s radio
          </T>
        </PressFeedback>
      </SkyCard>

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
        <Group style={{ marginTop: -4 }}>
          {more.map((s, i) => {
            const action = openStory(s)
            const item = s.url && items.find((n) => n.id === s.url || n.url === s.url)
            const assetId = s.breaking?.assetId ?? (item ? item.assetId : null)
            const asset = assets.find((a) => a.id === assetId)
            const content = (
              <View style={{ minHeight: 64, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {asset ? (
                  <Logo asset={asset} />
                ) : (
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: C.surfaceSkySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <I icon={Newspaper} color={C.muted} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <T v="bodyB" numberOfLines={2}>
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
        </Group>
      )}

      <Attribution caption="News by" />
      {isLoading && <NewsListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the news." onRetry={() => nq.refetch()} />}
      {groups.map(([bucket, list]) => (
        <View key={bucket} style={{ gap: 4 }}>
          <Label>{bucket}</Label>
          {list.map((n, i) => (
            <Fragment key={n.id}>
              {i > 0 && <View style={{ height: 1, marginLeft: 52, backgroundColor: C.borderSky }} />}
              <Enter i={i}>
                <NewsRow item={n} asset={assets.find((a) => a.id === n.assetId)} />
              </Enter>
            </Fragment>
          ))}
        </View>
      ))}
    </Screen>
  )
}
