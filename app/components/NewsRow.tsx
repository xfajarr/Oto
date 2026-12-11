import * as Speech from 'expo-speech'
import * as WebBrowser from 'expo-web-browser'
import { Headphones, Newspaper } from 'lucide-react-native'
import { View } from 'react-native'
import { PressFeedback } from '@/components/PressFeedback'
import { C } from '@/constants/theme'
import { ago, I, Logo, T } from '@/components/ui'
import type { Asset, NewsItem } from '@/lib/api'

/** Card-less news row: logo (or neutral icon), 2-line title, source + age, quiet listen button. */
export function NewsRow({ item, asset }: { item: NewsItem; asset?: Asset }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 4 }}>
      {asset ? (
        <Logo asset={asset} size={40} />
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
      <PressFeedback
        style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
        accessibilityRole="link"
        accessibilityLabel={`Open story: ${item.title}`}
        onPress={() => WebBrowser.openBrowserAsync(item.url)}
      >
        <T v="bodyB" numberOfLines={2}>
          {item.title}
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <T v="captionB" color={C.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.source}
          </T>
          <T v="caption" color={C.tertiary}>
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
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <I icon={Headphones} size={18} color={C.muted} />
      </PressFeedback>
    </View>
  )
}
