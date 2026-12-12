import type { ComponentProps, ReactNode } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { OttoArt } from '@/components/OttoArt'
import { Enter, T } from '@/components/ui'
import { C } from '@/constants/theme'

export function Moment({
  pose,
  title,
  body,
  stats,
  actions,
  step,
}: {
  pose: ComponentProps<typeof OttoArt>['pose']
  title: string
  body?: string
  stats?: ReactNode
  actions: ReactNode
  step?: { index: number; count: number }
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const artSize = Math.min(width - 48, height < 720 ? 168 : 228)
  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingTop: insets.top + 24,
        paddingBottom: Math.max(insets.bottom, 16),
        gap: 24,
      }}
    >
      <View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
        <Enter>
          <View style={{ alignItems: 'center' }}>
            <View style={{ borderRadius: 40, backgroundColor: C.sky, overflow: 'hidden' }}>
              <OttoArt pose={pose} size={artSize} accessible={false} />
            </View>
          </View>
        </Enter>
        <Enter i={2}>
          <T v="display" style={{ fontSize: 30, lineHeight: 38, textAlign: 'center' }}>
            {title}
          </T>
          {body && (
            <T color={C.muted} style={{ marginTop: 8, textAlign: 'center' }}>
              {body}
            </T>
          )}
        </Enter>
        {stats && (
          <Enter i={4}>
            <View style={{ flexDirection: 'row', gap: 8 }}>{stats}</View>
          </Enter>
        )}
        {!!step && (
          <View
            accessible
            accessibilityLabel={`Page ${step.index + 1} of ${step.count}`}
            style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}
          >
            {Array.from({ length: step.count }, (_, i) => (
              <View
                key={i}
                style={{
                  width: i === step.index ? 24 : 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: i === step.index ? C.text : C.fill,
                }}
              />
            ))}
          </View>
        )}
      </View>
      <Enter i={6}>
        <View style={{ gap: 8 }}>{actions}</View>
      </Enter>
    </ScrollView>
  )
}
