import { TAB_SPACE } from '@/components/FloatingTabBar'
import { Search } from 'lucide-react-native'
import { useDeferredValue, useState } from 'react'
import { FlatList, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { AssetRow } from '@/components/AssetRow'
import { AssetListSkeleton } from '@/components/skeletons'
import { Attribution, Chip, Enter, ErrorRow, I, Screen, T } from '@/components/ui'
import { C, F, SKY_SHADOW } from '@/constants/theme'
import { AssetKind, useAssets, useRefresh } from '@/lib/api'

const KINDS: { label: string; kind?: AssetKind }[] = [
  { label: 'All' },
  { label: 'Stocks', kind: 'stock' },
  { label: 'Funds', kind: 'etf' },
  { label: 'Gold', kind: 'gold' },
  { label: 'Bonds', kind: 'bond' },
]

const Hairline = () => <View style={{ height: 1, backgroundColor: C.borderSky }} />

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
      <View style={{ height: 44, justifyContent: 'center' }}>
        <T v="h1" style={{ fontSize: 28 }}>
          Discover
        </T>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: C.card,
          borderWidth: 1,
          borderColor: C.borderSky,
          boxShadow: SKY_SHADOW,
          borderRadius: 24,
          paddingHorizontal: 20,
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
          style={{ flex: 1, fontFamily: F.body, fontSize: 16, color: C.text, padding: 0 }}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}
        style={{ flexGrow: 0, marginHorizontal: -24 }}
      >
        {KINDS.map((k) => (
          <Chip key={k.label} label={k.label} on={kind === k.kind} onPress={() => setKind(k.kind)} />
        ))}
      </ScrollView>
      {/* Credit up top: a ~100-row list would bury it at the bottom */}
      {assets.length > 0 && <Attribution />}
      {isLoading && <AssetListSkeleton />}
      {isError && <ErrorRow message="We couldn't load the assets." onRetry={() => refetch()} />}
    </View>
  )

  // Virtualized: only rows near the viewport are mounted, so 100+ assets scroll smoothly.
  return (
    <Screen wash scroll={false}>
      <FlatList
        data={shown}
        keyExtractor={(a) => a.id}
        renderItem={({ item, index }) => (
          <Enter i={index}>
            <AssetRow asset={item} symbolOnly />
          </Enter>
        )}
        ListHeaderComponent={header}
        ItemSeparatorComponent={Hairline}
        ListEmptyComponent={!isLoading && !isError ? <T color={C.muted}>Nothing matches that search.</T> : undefined}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refresh.refreshing}
            onRefresh={refresh.onRefresh}
            tintColor={C.primary}
            colors={[C.primary]}
          />
        }
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 0, paddingBottom: TAB_SPACE + 24 }}
      />
    </Screen>
  )
}
