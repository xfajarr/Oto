import * as Speech from 'expo-speech'
import * as WebBrowser from 'expo-web-browser'
import { Headphones, Newspaper } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { C } from '@/constants/theme'
import { ago, I, Logo, T } from '@/components/ui'
import type { Asset, NewsItem } from '@/lib/api'

/** Card-less news row: logo (or neutral icon), 2-line title, source + age, quiet listen button. */
export function NewsRow({ item, asset }: { item: NewsItem; asset?: Asset }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
      {asset ? (
        <Logo asset={asset} size={40} />
      ) : (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: C.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <I icon={Newspaper} color={C.muted} />
        </View>
      )}
      <Pressable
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
      </Pressable>
      <Pressable
        onPress={() => {
          Speech.stop()
          Speech.speak(item.title, { language: 'en-US' })
        }}
        accessibilityRole="button"
        accessibilityLabel="Listen to this headline"
        hitSlop={8}
        style={({ pressed }) => ({
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? C.chip : 'transparent',
        })}
      >
        <I icon={Headphones} size={18} color={C.muted} />
      </Pressable>
    </View>
  )
}
