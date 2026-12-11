import { Image } from 'expo-image'
import type { ReactNode } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ListeningOtto } from '@/components/ListeningOtto'
import { Enter, T } from '@/components/ui'
import { C } from '@/constants/theme'

export function Moment({
  night = false,
  phones = false,
  title,
  body,
  stats,
  actions,
  step,
}: {
  night?: boolean
  phones?: boolean
  title: string
  body?: string
  stats?: ReactNode
  actions: ReactNode
  step?: { index: number; count: number }
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const artSize = Math.min(width - 48, height < 720 ? 168 : 228)
  const foreground = night ? C.darkText : C.text
  const muted = night ? C.darkMuted : C.muted
  return (
    <ScrollView
      style={{ backgroundColor: night ? C.darkBg : C.bg }}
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
            {night || phones ? (
              <ListeningOtto size={artSize} />
            ) : (
              <Image
                source={require('@/assets/brand/otto_float.svg')}
                style={{ width: artSize, height: artSize, borderRadius: 32 }}
                accessible={false}
              />
            )}
          </View>
        </Enter>
        <Enter i={2}>
          <T v="display" color={foreground} style={{ fontSize: 30, lineHeight: 38, textAlign: 'center' }}>
            {title}
          </T>
          {body && (
            <T color={muted} style={{ marginTop: 8, textAlign: 'center' }}>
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
                  backgroundColor: i === step.index ? C.accent : C.borderSky,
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
