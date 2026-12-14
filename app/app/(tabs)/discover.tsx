import { useFocusEffect } from 'expo-router'
import { Search } from 'lucide-react-native'
import { useCallback, useDeferredValue, useState } from 'react'
import { FlatList, Keyboard, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tabBarHeight } from '@/components/FloatingTabBar'
import { HomeAssetRow } from '@/components/HomeAssetRow'
import { AssetListSkeleton } from '@/components/skeletons'
import { Attribution, Chip, Enter, ErrorRow, I, Screen, T } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { AssetKind, useAssets, useRefresh } from '@/lib/api'

const KINDS: { label: string; kind?: AssetKind }[] = [
  { label: 'All' },
  { label: 'Stocks', kind: 'stock' },
  { label: 'Funds', kind: 'etf' },
  { label: 'Gold', kind: 'gold' },
  { label: 'Bonds', kind: 'bond' },
]

export default function Discover() {
  const { bottom } = useSafeAreaInsets()
  const { data: assets = [], isLoading, isError, refetch } = useAssets()
  const refresh = useRefresh()
  // Opening an asset from a search leaves the keyboard over its sheet otherwise.
  useFocusEffect(useCallback(() => () => Keyboard.dismiss(), []))
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<AssetKind | undefined>()
  const q = useDeferredValue(query).trim().toLowerCase() // typing stays smooth while the list filters
  const shown = assets.filter(
    (a) => (!kind || a.kind === kind) && (!q || [a.name, a.symbol, a.blurb].some((s) => s.toLowerCase().includes(q))),
  )

  const header = (
    <Enter>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <T v="h1" style={styles.title}>
            Discover
          </T>
        </View>
        <View style={styles.search}>
          <I icon={Search} size={20} color={C.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Search assets"
            placeholder="Search Nvidia, gold, Apple…"
            placeholderTextColor={C.muted}
            style={styles.input}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="tablist"
          contentContainerStyle={styles.filters}
          style={styles.filterScroll}
        >
          {KINDS.map((k) => (
            <Chip key={k.label} label={k.label} on={kind === k.kind} onPress={() => setKind(k.kind)} />
          ))}
        </ScrollView>
        {isLoading && <AssetListSkeleton />}
        {isError && <ErrorRow message="We couldn't load the assets." onRetry={() => refetch()} />}
      </View>
    </Enter>
  )

  return (
    <Screen scroll={false}>
      <FlatList
        data={shown}
        keyExtractor={(a) => a.id}
        renderItem={({ item, index }) => (
          <Enter i={index}>
            <HomeAssetRow asset={item} />
          </Enter>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={!isLoading && !isError ? <T color={C.muted}>Nothing matches that search.</T> : undefined}
        ListFooterComponent={
          assets.length > 0 ? (
            <View style={styles.attribution}>
              <Attribution />
            </View>
          ) : undefined
        }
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
        contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight(bottom) + 2 }]}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24 },
  header: { gap: 12, marginBottom: 12 },
  titleRow: { height: 56, justifyContent: 'center' },
  title: { fontSize: 28, lineHeight: 36, includeFontPadding: false },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.fill,
    borderRadius: 24,
    paddingHorizontal: 20,
    height: 48,
  },
  input: { flex: 1, fontFamily: F.body, fontSize: 16, color: C.text, padding: 0 },
  filters: { gap: 8, paddingHorizontal: 24 },
  filterScroll: { flexGrow: 0, marginHorizontal: -24 },
  attribution: { paddingTop: 8 },
})
