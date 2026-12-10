import { useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { type ComponentRef, useRef, useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/Button'
import { PressFeedback } from '@/components/PressFeedback'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { T } from '@/components/ui'
import { C } from '@/constants/theme'
import { finishOnboarding } from '@/lib/onboarding'

const PAGES = [
  {
    title: 'Otto reads you the news',
    body: 'A one-minute Morning Radio about what you own. Call Otto any time to ask a question.',
    art: require('@/assets/brand/otto_float.svg'),
    fullBleed: true,
  },
  {
    title: 'Own a slice of real stocks',
    body: 'Nvidia, Apple, gold and more, as tokens on Solana. Start from $5 with USDC.',
    art: require('@/assets/brand/otto_head.svg'),
    fullBleed: false,
  },
  {
    title: 'Calm, never pushy',
    body: 'No buy or sell signals. Just clear facts in plain words. Your keys stay in your Seeker wallet.',
    art: require('@/assets/brand/otto_listen.svg'),
    fullBleed: false,
  },
]

export default function Onboarding() {
  const qc = useQueryClient()
  const wallet = useSeekerWallet()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const reduced = useReducedMotion()
  const pager = useRef<ComponentRef<typeof ScrollView>>(null)
  const [index, setIndex] = useState(0)
  const last = index === PAGES.length - 1
  const artSize = Math.min(width - 48, Math.max(156, height - insets.top - insets.bottom - 370))
  const done = () => finishOnboarding(qc)

  const goTo = (i: number) => {
    pager.current?.scrollTo({ x: i * width, animated: !reduced })
    setIndex(i)
  }

  const connect = async () => {
    try {
      await wallet.connect()
    } catch {
      // Cancelled in the wallet: still let them in to explore.
    }
    done()
  }

  const dots = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessible={false}>
      {PAGES.map((p, i) => (
        <View
          key={p.title}
          style={{
            width: i === index ? 24 : 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: i === index ? C.accent : C.border,
          }}
        />
      ))}
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 24,
          height: 64,
        }}
      >
        <Image
          source={require('@/assets/brand/logo.svg')}
          contentFit="contain"
          style={{ width: (64 * 220) / 268, height: 64, marginLeft: -4 }}
          accessibilityLabel="Oto"
        />
        {!last && (
          <PressFeedback
            onPress={done}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}
          >
            <T v="bodyB" color={C.muted}>
              Skip intro
            </T>
          </PressFeedback>
        )}
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        onLayout={() => pager.current?.scrollTo({ x: index * width, animated: false })}
        style={{ flex: 1 }}
      >
        {PAGES.map((p, i) => (
          <View
            key={p.title}
            style={{ width }}
            accessibilityElementsHidden={i !== index}
            importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}
          >
            <ScrollView nestedScrollEnabled contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 12 }}>
              <View
                style={{
                  height: artSize,
                  backgroundColor: C.surface,
                  borderRadius: 32,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <Image
                  source={p.art}
                  contentFit={p.fullBleed ? 'cover' : 'contain'}
                  accessible={false}
                  style={
                    p.fullBleed ? { width: '100%', height: '100%' } : { width: artSize * 0.64, height: artSize * 0.64 }
                  }
                />
              </View>
              <T v="display" style={{ fontSize: 30, lineHeight: 38, marginTop: 28 }}>
                {p.title}
              </T>
              <T color={C.muted} style={{ fontSize: 16, lineHeight: 26, marginTop: 8 }}>
                {p.body}
              </T>
              <View style={{ marginTop: 12, minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' }}>
                {last ? (
                  <View accessible accessibilityLabel={`Page ${index + 1} of ${PAGES.length}`}>
                    {dots}
                  </View>
                ) : (
                  <PressFeedback
                    onPress={() => goTo(index + 1)}
                    accessibilityRole="button"
                    accessibilityLabel={`Page ${index + 1} of ${PAGES.length}. Next page`}
                    style={{ minHeight: 44, minWidth: 64, justifyContent: 'center' }}
                  >
                    {dots}
                  </PressFeedback>
                )}
              </View>
            </ScrollView>
          </View>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16), gap: 8 }}>
        {index === 1 ? (
          <Button label="Next" onPress={() => goTo(index + 1)} />
        ) : (
          <>
            <Button label="Connect wallet" onPress={connect} />
            <Button label="Explore first" variant="ghost" onPress={done} />
          </>
        )}
      </View>
    </View>
  )
}
