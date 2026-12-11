import { View } from 'react-native'
import { BALANCE_CARD_HEIGHT } from '@/components/BalanceCard'
import { Bone, Shimmer } from '@/components/Skeleton'
import { Card, Group } from '@/components/ui'
import { C } from '@/constants/theme'

// Every layout below mirrors the real one (heights/paddings from docs/DESIGN.md) so nothing jumps.

const AssetRowBones = ({ compact = false }: { compact?: boolean }) => (
  <View style={{ height: compact ? 64 : 72, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    <Bone w={compact ? 40 : 48} h={compact ? 40 : 48} r={compact ? 20 : 24} />
    <View style={{ flex: 1, gap: 6 }}>
      <Bone w={compact ? '60%' : 110} h={16} r={6} />
      <Bone w={compact ? '35%' : 150} h={12} r={6} />
    </View>
    <View style={{ alignItems: 'flex-end', gap: 6 }}>
      <Bone w={64} h={16} r={6} />
      <Bone w={40} h={12} r={6} />
    </View>
  </View>
)

const NewsRowBones = () => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
    <Bone w={40} h={40} r={20} />
    <View style={{ flex: 1, gap: 6 }}>
      <Bone h={16} r={6} />
      <Bone w="70%" h={16} r={6} />
      <Bone w="45%" h={12} r={6} />
    </View>
    <Bone w={36} h={36} r={18} />
  </View>
)

export function AssetListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Shimmer>
      <View>
        {Array.from({ length: rows }, (_, i) => (
          <AssetRowBones key={i} />
        ))}
      </View>
    </Shimmer>
  )
}

export function NewsListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Shimmer>
      <Group>
        {Array.from({ length: rows }, (_, i) => (
          <NewsRowBones key={i} />
        ))}
      </Group>
    </Shimmer>
  )
}

/** Portfolio total + holdings rows. */
export function HoldingsSkeleton() {
  return (
    <Shimmer>
      <View style={{ gap: 12 }}>
        <Bone w={150} h={40} r={10} />
        <View>
          {[0, 1, 2].map((i) => (
            <AssetRowBones key={i} />
          ))}
        </View>
      </View>
    </Shimmer>
  )
}

/** Weekend Tape banner (dark). */
export function BannerSkeleton() {
  return (
    <Shimmer dark>
      <View
        style={{
          backgroundColor: C.darkSurface,
          borderRadius: 20,
          padding: 16,
          flexDirection: 'row',
          gap: 12,
          alignItems: 'center',
        }}
      >
        <Bone w={24} h={24} r={12} />
        <View style={{ flex: 1, gap: 6 }}>
          <Bone w={100} h={12} r={6} />
          <Bone h={18} r={6} />
        </View>
      </View>
    </Shimmer>
  )
}

/** Asset detail header placeholders (back button stays real). */
export function AssetHeaderSkeleton() {
  return (
    <Shimmer>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Bone w={48} h={48} r={24} />
        <View style={{ gap: 6 }}>
          <Bone w={120} h={20} r={6} />
          <Bone w={180} h={14} r={6} />
        </View>
      </View>
    </Shimmer>
  )
}

/** Everything under the header on the Asset screen. The timeframe control is real and stays interactive. */
export function AssetBodySkeleton({ children }: { children?: React.ReactNode }) {
  return (
    <Shimmer>
      <View style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Bone w={160} h={40} r={10} />
          <Bone w={90} h={18} r={6} />
        </View>
        <Bone h={220} r={20} />
        {children}
      </View>
      <View style={{ gap: 24, marginTop: 24 }}>
        <Card style={{ flexDirection: 'row', paddingVertical: 12, gap: 12 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flex: 1, gap: 6 }}>
              <Bone w="60%" h={14} r={6} />
              <Bone w="80%" h={18} r={6} />
            </View>
          ))}
        </Card>
        <Group>
          <NewsRowBones />
          <NewsRowBones />
        </Group>
      </View>
    </Shimmer>
  )
}

export function ChartSkeleton() {
  return (
    <Shimmer>
      <Bone h={220} r={20} />
    </Shimmer>
  )
}

/** Shimmer sweep over a chart that is being replaced (previous data stays visible underneath). */
export function ChartRefreshOverlay() {
  return (
    <Shimmer>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <Bone h={220} r={0} base="transparent" />
      </View>
    </Shimmer>
  )
}

/** Quote line in the Buy sheet. */
export function QuoteBone() {
  return (
    <Shimmer>
      <Bone w={150} h={18} r={6} style={{ marginVertical: 0 }} />
    </Shimmer>
  )
}

/** Transcript lines (dark). */
export function TranscriptSkeleton() {
  return (
    <Shimmer dark>
      <View style={{ gap: 12 }}>
        <Bone w="85%" h={24} r={6} />
        <Bone w="60%" h={15} r={6} />
        <Bone w="90%" h={15} r={6} />
        <Bone w="40%" h={15} r={6} />
      </View>
    </Shimmer>
  )
}

/** Home balance, action pills and asset cards. */
export function HomeSkeleton() {
  return (
    <Shimmer>
      <View
        style={{
          height: BALANCE_CARD_HEIGHT,
          backgroundColor: C.surfaceSky,
          borderRadius: 32,
          paddingTop: 28,
          paddingHorizontal: 24,
          gap: 12,
        }}
      >
        <Bone w={72} h={16} r={8} base={C.surfaceSkyLight} />
        <Bone w={152} h={44} r={12} base={C.surfaceSkyLight} />
        <Bone w={180} h={16} r={8} base={C.surfaceSkyLight} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
        <Bone h={48} r={24} style={{ flex: 1 }} />
        <Bone h={48} r={24} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 54 }}>
        {[0, 1, 2].map((i) => (
          <Bone key={i} h={170} r={22} style={{ flex: 1 }} />
        ))}
      </View>
    </Shimmer>
  )
}
