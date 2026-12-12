import * as Speech from 'expo-speech'
import * as WebBrowser from 'expo-web-browser'
import { Headphones, Newspaper } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { C } from '@/constants/theme'
import { ago, I, Logo, T } from '@/components/ui'
import type { Asset, NewsItem } from '@/lib/api'

export function NewsRow({ item, asset }: { item: NewsItem; asset?: Asset }) {
  return (
    <View style={styles.row}>
      {asset ? (
        <Logo asset={asset} size={40} />
      ) : (
        <View style={styles.icon}>
          <I icon={Newspaper} color={C.muted} />
        </View>
      )}
      <PressFeedback
        style={styles.story}
        accessibilityRole="link"
        accessibilityLabel={`Open story: ${item.title}`}
        onPress={() => WebBrowser.openBrowserAsync(item.url)}
      >
        <T v="bodyB" numberOfLines={2} style={styles.title}>
          {item.title}
        </T>
        <View style={styles.byline}>
          {!!item.source && (
            <T v="caption" color={C.muted} numberOfLines={1} style={styles.source}>
              {item.source}
            </T>
          )}
          <T v="caption" color={C.muted} numberOfLines={1}>
            {item.source ? '· ' : ''}
            {ago(item.publishedAt)}
          </T>
        </View>
      </PressFeedback>
      <PressFeedback
        onPress={() => {
          Speech.stop()
          Speech.speak(item.title, { language: 'en-US' })
        }}
        accessibilityRole="button"
        accessibilityLabel="Listen to this headline"
        style={styles.listen}
      >
        <I icon={Headphones} size={18} color={C.label} />
      </PressFeedback>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 4 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  story: { flex: 1, minHeight: 44, justifyContent: 'center' },
  title: { fontSize: 16, lineHeight: 24, includeFontPadding: false },
  byline: { flexDirection: 'row', gap: 4 },
  source: { flexShrink: 1 },
  listen: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
