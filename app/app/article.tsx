import { useLocalSearchParams, useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { ChevronLeft, ExternalLink } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { ErrorRow, IconButton, T } from '@/components/ui'
import { C } from '@/constants/theme'

const host = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** A news article inside the app: the publisher's own page, with a way back and a way out to the browser. */
export default function Article() {
  const router = useRouter()
  const { url = '', source } = useLocalSearchParams<{ url: string; source?: string }>()
  const [progress, setProgress] = useState(0)
  const [failed, setFailed] = useState(false)
  // Only web pages: links from the news feed are https, and nothing else should load here.
  const safe = /^https:\/\//.test(url)

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <T v="bodyB" numberOfLines={1}>
            {source || host(url) || 'Article'}
          </T>
          {!!source && (
            <T v="caption" color={C.muted} numberOfLines={1}>
              {host(url)}
            </T>
          )}
        </View>
        <IconButton icon={ExternalLink} label="Open in browser" onPress={() => WebBrowser.openBrowserAsync(url)} />
      </View>
      <View style={{ height: 2, backgroundColor: C.fill }}>
        {progress < 1 && !failed && (
          <View style={{ height: 2, width: `${Math.max(5, progress * 100)}%`, backgroundColor: C.sky }} />
        )}
      </View>
      {!safe || failed ? (
        <View style={{ padding: 24 }}>
          <ErrorRow
            message="We couldn't open this article here."
            onRetry={() => (safe ? setFailed(false) : WebBrowser.openBrowserAsync(url))}
          />
        </View>
      ) : (
        <WebView
          source={{ uri: url }}
          style={{ flex: 1, backgroundColor: C.bg }}
          originWhitelist={['https://*', 'http://*']}
          // Links inside the article stay on the web; app links and other schemes are not followed.
          onShouldStartLoadWithRequest={(r) => /^https?:\/\//.test(r.url)}
          setSupportMultipleWindows={false}
          onLoadProgress={(e) => setProgress(e.nativeEvent.progress)}
          onError={() => setFailed(true)}
          allowsBackForwardNavigationGestures
        />
      )}
    </SafeAreaView>
  )
}
