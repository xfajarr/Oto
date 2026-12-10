import * as Speech from 'expo-speech'
import * as WebBrowser from 'expo-web-browser'
import { Headphones, Newspaper } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { C } from '@/constants/theme'
import { ago, I, IconButton, Logo, T } from '@/components/ui'
import type { Asset, NewsItem } from '@/lib/api'

/** News row for a <Group>: logo (or neutral icon), 2-line title, meta, listen button. */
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
            backgroundColor: C.bg,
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
          <T v="caption" color="#8FA4BC">
            {ago(item.publishedAt)}
          </T>
        </View>
      </Pressable>
      <IconButton
        icon={Headphones}
        label="Listen to this story"
        size={36}
        bg={C.chip}
        border={false}
        onPress={() => {
          Speech.stop()
          Speech.speak(item.title, { language: 'en-US' })
        }}
      />
    </View>
  )
}
