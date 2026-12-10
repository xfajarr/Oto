import { TAB_SPACE } from '@/components/FloatingTabBar'
import { Search } from 'lucide-react-native'
import { useDeferredValue, useState } from 'react'
import { FlatList, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { Otter } from '@/components/Otter'
import { AssetRow } from '@/components/AssetRow'
import { AssetListSkeleton } from '@/components/skeletons'
import { Attribution, Chip, Enter, ErrorRow, I, Screen, T } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { AssetKind, useAssets, useRefresh } from '@/lib/api'

const KINDS: { label: string; kind?: AssetKind }[] = [
  { label: 'All' },
  { label: 'Stocks', kind: 'stock' },
  { label: 'ETF', kind: 'etf' },
  { label: 'Gold', kind: 'gold' },
  { label: 'Bonds', kind: 'bond' },
]

export default function Discover() {
  const { data: assets = [], isLoading, isError, refetch } = useAssets()
  const refresh = useRefresh()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<AssetKind | undefined>()
  const q = useDeferredValue(query).trim().toLowerCase() // typing stays smooth while the list filters
  const shown = assets.filter(
    (a) => (!kind || a.kind === kind) && (!q || [a.name, a.symbol, a.blurb].some((s) => s.toLowerCase().includes(q))),
  )

  const header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <T v="h1">Discover</T>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: C.card,
          borderColor: C.border,
          borderWidth: 1,
          borderRadius: 16,
          paddingHorizontal: 16,
          height: 48,
        }}
      >
        <I icon={Search} size={20} color={C.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          accessibilityLabel="Search assets"
          placeholder="Search Nvidia, gold, Apple…"
          placeholderTextColor={C.muted}
          style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: C.text, padding: 0 }}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
        style={{ flexGrow: 0, marginHorizontal: -20 }}
      >
        <View style={{ width: 12 }} />
        {KINDS.map((k) => (
          <Chip key={k.label} label={k.label} on={kind === k.kind} onPress={() => setKind(k.kind)} />
        ))}
        <View style={{ width: 12 }} />
      </ScrollView>
      <View
        style={{
          backgroundColor: C.softAccent,
          borderRadius: 20,
          paddingVertical: 8,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Otter size={48} mood="happy" />
        <T v="captionB" style={{ flex: 1 }}>
          {`Not sure where to start? Otto picked the best-known first. ${assets.length || ''} assets, from $5.`}
        </T>
      </View>
      {isLoading && <AssetListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the assets." onRetry={() => refetch()} />}
    </View>
  )

  // Virtualized: only rows near the viewport are mounted, so 100+ assets scroll smoothly.
  return (
    <Screen scroll={false}>
      <FlatList
        data={shown}
        keyExtractor={(a) => a.id}
        renderItem={({ item, index }) =>
          index < 8 ? (
            <Enter i={index}>
              <AssetRow asset={item} />
            </Enter>
          ) : (
            <AssetRow asset={item} />
          )
        }
        ItemSeparatorComponent={Divider}
        ListHeaderComponent={header}
        ListEmptyComponent={!isLoading && !isError ? <T color={C.muted}>Nothing matches that search.</T> : undefined}
        ListFooterComponent={<View style={{ marginTop: 24 }}>{shown.length > 0 && <Attribution />}</View>}
        getItemLayout={(_, i) => ({ length: ROW + 1, offset: (ROW + 1) * i, index: i })}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={C.primary}
            colors={[C.primary]}
          />
        }
        contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: TAB_SPACE + 24 }}
      />
    </Screen>
  )
}

const ROW = 72
const Divider = () => <View style={{ height: 1, marginLeft: 60, backgroundColor: C.border }} />
