import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { ActivityIndicator, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'
import { AudioLines, Headphones, Newspaper } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { PressFeedback } from '@/components/PressFeedback'
import { C } from '@/constants/theme'
import { ago, I, Logo, Parts, T } from '@/components/ui'
import type { Listening } from '@/components/HeadlinePlayer'
import type { Asset, NewsItem } from '@/lib/api'

/** Opens a news article on its own page inside the app. */
export const openArticle = (router: ReturnType<typeof useRouter>, n: { url: string; source?: string }) =>
  router.push({ pathname: '/article', params: { url: n.url, source: n.source ?? '' } })

/** Article picture that fades in; the fallback shows while it loads and stays if it never does. */
export function NewsImage({
  uri,
  style,
  fallback,
}: {
  uri?: string | null
  style: StyleProp<ViewStyle>
  fallback?: ReactNode
}) {
  const [state, setState] = useState<{ uri: string; ok: boolean } | null>(null)
  const ok = state && state.uri === uri ? state.ok : undefined
  return (
    <View style={[styles.image, style]}>
      {/* Hidden once loaded: a transparent picture would show it through. */}
      {!ok && (fallback ?? <I icon={Newspaper} color={C.muted} />)}
      {!!uri && ok !== false && (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={220}
          onLoad={() => setState({ uri, ok: true })}
          onError={() => setState({ uri, ok: false })}
          accessible={false}
        />
      )}
    </View>
  )
}

export function NewsRow({
  item,
  asset,
  listening,
  onListen,
}: {
  item: NewsItem
  asset?: Asset
  /** This headline's state in the headline player; null when another one (or none) is playing. */
  listening?: Listening | null
  /** Plays or stops this headline; without it there is no listen button. */
  onListen?: (item: NewsItem) => void
}) {
  const router = useRouter()
  return (
    <PressFeedback
      style={styles.row}
      accessibilityRole="link"
      accessibilityLabel={`Open story: ${item.title}`}
      onPress={() => openArticle(router, item)}
    >
      <View style={styles.copy}>
        <T v="bodyB" numberOfLines={3} style={styles.title}>
          {item.title}
        </T>
        <View style={styles.byline}>
          {asset && <Logo asset={asset} size={18} />}
          <Parts parts={[item.source, ago(item.publishedAt)]} style={styles.source} />
          {onListen && (
            <PressFeedback
              onPress={() => onListen(item)}
              accessibilityRole="button"
              accessibilityLabel={listening ? 'Stop reading this headline' : 'Listen to this headline'}
              accessibilityState={{ busy: listening === 'loading' }}
              hitSlop={10}
              style={[styles.listen, listening && styles.listenOn]}
            >
              {listening === 'loading' ? (
                <ActivityIndicator size="small" color={C.text} />
              ) : (
                <I icon={listening ? AudioLines : Headphones} size={16} color={listening ? C.text : C.muted} />
              )}
            </PressFeedback>
          )}
        </View>
      </View>
      <NewsImage
        uri={item.imageUrl}
        style={styles.thumb}
        fallback={asset ? <Logo asset={asset} size={36} /> : undefined}
      />
    </PressFeedback>
  )
}

export const NEWS_THUMB = 84

const styles = StyleSheet.create({
  image: { backgroundColor: C.group, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingVertical: 16 },
  copy: { flex: 1, minHeight: NEWS_THUMB, gap: 8, justifyContent: 'space-between' },
  title: { fontSize: 16, lineHeight: 22, includeFontPadding: false },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  source: { flex: 1 },
  listen: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  listenOn: { backgroundColor: C.sky },
  thumb: { width: NEWS_THUMB, height: NEWS_THUMB, borderRadius: 16 },
})
