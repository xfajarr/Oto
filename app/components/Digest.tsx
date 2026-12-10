import * as WebBrowser from 'expo-web-browser'
import { useRouter } from 'expo-router'
import { ChevronRight, Zap } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { Bone, Shimmer } from '@/components/Skeleton'
import { Badge, Card } from '@/components/ds'
import { Enter, I, T } from '@/components/ui'
import { C, F } from '@/constants/theme'
import type { Breaking, DigestResponse } from '@/lib/api'

const DANGER = '#E5534B'
const open = (url: string) => WebBrowser.openBrowserAsync(url)
/** News ids are the story URL; fall back to nothing if not. */
const urlOf = (id: string) => (id.startsWith('http') ? id : null)

/** Red-accented banner for objective big moves; opens the asset. */
export function BreakingBanner({ items }: { items: Breaking[] }) {
  const router = useRouter()
  if (!items.length) return null
  return (
    <View
      style={{
        borderRadius: 16,
        borderWidth: 2,
        borderColor: 'rgba(229,83,75,0.35)',
        backgroundColor: 'rgba(229,83,75,0.10)',
        padding: 12,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <I icon={Zap} size={18} color={DANGER} fill={DANGER} />
        <View style={{ borderRadius: 20, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: DANGER }}>
          <T v="label" color="#FFFFFF">
            Breaking
          </T>
        </View>
      </View>
      {items.map((b) => (
        <Pressable
          key={b.assetId}
          onPress={() => router.push(`/asset/${b.assetId}`)}
          accessibilityRole="button"
          accessibilityLabel={`Breaking: ${b.symbol} moved ${b.changePct.toFixed(1)} percent`}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <T v="bodyB">
            {b.symbol} {b.changePct >= 0 ? '+' : '−'}
            {Math.abs(b.changePct).toFixed(1)}% in {b.windowHours}h
          </T>
          {b.headline && (
            <T v="caption" color={C.muted} numberOfLines={2}>
              {b.headline.title}
            </T>
          )}
        </Pressable>
      ))}
    </View>
  )
}

/** TL;DR: three tappable bullets, each opens its cited story. */
export function DigestCard({ digest }: { digest: DigestResponse }) {
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Badge label="TL;DR" role="info" />
        <T v="caption" color={C.muted}>
          Last {digest.windowHours} hours
        </T>
      </View>
      {digest.bullets.slice(0, 3).map((b, i) => {
        const url = b.newsIds.map(urlOf).find(Boolean)
        return (
          <Enter key={i} i={i}>
            <Pressable
              onPress={() => url && open(url)}
              disabled={!url}
              accessibilityRole={url ? 'link' : 'text'}
              style={{ flexDirection: 'row', gap: 12, minHeight: 44, alignItems: 'center' }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 8,
                  backgroundColor: '#E3EEF7',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T v="captionB" color="#2A74B8">
                  {String(i + 1)}
                </T>
              </View>
              <T v="body" numberOfLines={3} style={{ flex: 1, fontFamily: F.bold }}>
                {b.text}
              </T>
            </Pressable>
          </Enter>
        )
      })}
      {digest.source === 'llm' && (
        <T v="caption" color={C.muted}>
          Summarized by AI from the headlines below
        </T>
      )}
    </Card>
  )
}

/** Compact one-bullet teaser for Home; opens News. */
export function DigestTeaser({ digest }: { digest: DigestResponse }) {
  const router = useRouter()
  const first = digest.bullets[0]
  if (!first) return null
  return (
    <Card onPress={() => router.navigate('/news')} accessibilityLabel="TL;DR, open News" style={{ gap: 4 }}>
      <Badge label="TL;DR" role="info" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T v="bodyB" numberOfLines={2} style={{ flex: 1 }}>
          {first.text}
        </T>
        <I icon={ChevronRight} color={C.muted} />
      </View>
    </Card>
  )
}

export function DigestSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <Shimmer>
      <Card style={{ gap: 12 }}>
        <Bone w={90} h={24} r={12} />
        {Array.from({ length: compact ? 1 : 3 }, (_, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: compact ? 0 : 44 }}>
            {!compact && <Bone w={24} h={24} r={8} />}
            <View style={{ flex: 1, gap: 6 }}>
              <Bone h={16} r={6} />
              <Bone w="60%" h={16} r={6} />
            </View>
          </View>
        ))}
      </Card>
    </Shimmer>
  )
}
