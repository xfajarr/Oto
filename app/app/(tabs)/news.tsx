import { TAB_SPACE } from '@/components/FloatingTabBar'
import { usePortfolio } from '@/lib/use-portfolio'
import { Play } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Otter } from '@/components/Otter'
import { BreakingBanner, DigestCard, DigestSkeleton } from '@/components/Digest'
import { NewsRow } from '@/components/NewsRow'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { NewsListSkeleton } from '@/components/skeletons'
import { Attribution, Enter, ErrorRow, Group, I, Label, Screen, Segmented, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { heldIds, useAssets, useDigest, useNews, useRefresh } from '@/lib/api'

export default function News() {
  const router = useRouter()
  const wallet = useSeekerWallet()
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const { data: assets = [] } = useAssets()
  const held = heldIds(portfolio)
  const [tab, setTab] = useState<'mine' | 'all'>('mine')
  const ids = tab === 'mine' ? held : [] // no holdings: server returns all markets
  const dq = useDigest(ids)
  const nq = useNews(ids)
  const { data: items = [], isLoading, isError } = nq
  const refresh = useRefresh()
  const mineEmpty = tab === 'mine' && held.length === 0

  return (
    <Screen bottomSpace={TAB_SPACE} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <View style={{ gap: 12 }}>
        <T v="h1">News</T>
        {dq.data && <BreakingBanner items={dq.data.breaking} />}
        {dq.isLoading ? <DigestSkeleton /> : dq.data && dq.data.bullets.length > 0 && <DigestCard digest={dq.data} />}
        <Pressable
          onPress={() => router.push('/radio')}
          accessibilityRole="button"
          accessibilityLabel="Play today's Morning Radio"
          style={{
            backgroundColor: C.darkSurface,
            borderRadius: 20,
            paddingVertical: 8,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Otter size={48} phones />
          <View style={{ flex: 1 }}>
            <Label color={C.accent}>Today&apos;s Morning Radio</Label>
            <T v="captionB" color={C.darkText} numberOfLines={1}>
              {held.length ? 'Your assets in about a minute' : 'Top picks in about a minute'}
            </T>
          </View>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: C.darkAccent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <I icon={Play} size={16} color={C.darkBg} fill={C.darkBg} />
          </View>
        </Pressable>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { key: 'mine', label: 'Your assets' },
            { key: 'all', label: 'All markets' },
          ]}
        />
      </View>
      {mineEmpty && (
        <T v="caption" color={C.muted}>
          News about your assets shows up here once you hold some. Here is the wider market meanwhile.
        </T>
      )}
      {isLoading && <NewsListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the news." onRetry={() => nq.refetch()} />}
      {items.length > 0 && (
        <Group>
          {items.map((n, i) => (
            <Enter key={n.id} i={i}>
              <NewsRow item={n} asset={assets.find((a) => a.id === n.assetId)} />
            </Enter>
          ))}
        </Group>
      )}
      <Attribution />
    </Screen>
  )
}
