import { useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Headphones, Phone, ShieldCheck, Sparkles } from 'lucide-react-native'
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/Button'
import { Otter } from '@/components/Otter'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { I, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { finishOnboarding } from '@/lib/onboarding'

/** A chip that drifts up and down slowly; staggered so the scene feels alive but calm. */
function Floaty({ children, delay, style }: { children: ReactNode; delay: number; style: object }) {
  const reduce = useReducedMotion()
  const y = useSharedValue(0)
  useEffect(() => {
    if (reduce) return
    y.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(-6, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
          ),
          -1,
        ),
      ),
    )
  }, [y, delay, reduce])
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  return <Animated.View style={[{ position: 'absolute' }, style, a]}>{children}</Animated.View>
}

function Chip({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        paddingVertical: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderWidth: 2,
        borderBottomWidth: 4,
        borderColor: C.border,
      }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: bg }} />
      <T v="captionB" color={fg}>
        {label}
      </T>
    </View>
  )
}

function Bubble({ icon, text }: { icon: typeof Sparkles; text: string }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderWidth: 2,
        borderBottomWidth: 4,
        borderColor: C.border,
      }}
    >
      <I icon={icon} size={16} color={C.text} />
      <T v="captionB">{text}</T>
    </View>
  )
}

const PAGES = [
  {
    title: 'Own a slice of real stocks',
    body: 'Nvidia, Apple, gold and more, as tokens on Solana. Start from $5 with USDC.',
    bg: '#CFE8FB',
    scene: (
      <>
        <Floaty delay={0} style={{ top: 28, left: 18 }}>
          <Chip label="NVDAx" bg="#76B900" fg={C.text} />
        </Floaty>
        <Floaty delay={500} style={{ top: 88, right: 16 }}>
          <Chip label="AAPLx" bg="#555555" fg={C.text} />
        </Floaty>
        <Floaty delay={900} style={{ top: 150, left: 22 }}>
          <Chip label="GLDx" bg="#E9B949" fg={C.text} />
        </Floaty>
        <Otter size={250} mood="happy" />
      </>
    ),
  },
  {
    title: 'Otto reads you the news',
    body: 'A one-minute Morning Radio about what you own. Call Otto any time to ask a question.',
    bg: '#FFF1CC',
    scene: (
      <>
        <Floaty delay={0} style={{ top: 30, left: 16 }}>
          <Bubble icon={Headphones} text="Morning Radio" />
        </Floaty>
        <Floaty delay={700} style={{ top: 86, right: 14 }}>
          <Bubble icon={Phone} text="Call Otto" />
        </Floaty>
        <Otter size={250} mood="talk" phones />
      </>
    ),
  },
  {
    title: 'Calm, never pushy',
    body: 'No buy or sell signals. Just clear facts in plain words. Your keys stay in your Seeker wallet.',
    bg: '#DDF5E9',
    scene: (
      <>
        <Floaty delay={0} style={{ top: 30, right: 18 }}>
          <Bubble icon={ShieldCheck} text="Your keys, your coins" />
        </Floaty>
        <Floaty delay={800} style={{ top: 92, left: 16 }}>
          <Bubble icon={Sparkles} text="No hype" />
        </Floaty>
        <Otter size={250} mood="default" />
      </>
    ),
  },
]

/** Thin story-style progress bars instead of dots. */
function Progress({ index }: { index: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, flex: 1 }}>
      {PAGES.map((_, i) => (
        <View
          key={i}
          style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= index ? C.text : C.border }}
        />
      ))}
    </View>
  )
}

export default function Onboarding() {
  const qc = useQueryClient()
  const wallet = useSeekerWallet()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const pager = useRef<ComponentRef<typeof ScrollView>>(null)
  const [index, setIndex] = useState(0)
  const last = index === PAGES.length - 1
  const done = () => finishOnboarding(qc)

  const goTo = (i: number) => {
    Haptics.selectionAsync().catch(() => {})
    pager.current?.scrollTo({ x: i * width, animated: true })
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

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, height: 44 }}>
        <Progress index={index} />
        <Pressable
          onPress={done}
          accessibilityRole="button"
          accessibilityLabel="Skip intro"
          style={{ opacity: last ? 0 : 1, paddingVertical: 8 }}
          disabled={last}
        >
          <T v="bodyB" color={C.muted}>
            Skip
          </T>
        </Pressable>
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {PAGES.map((p) => (
          <View key={p.title} style={{ width, paddingHorizontal: 20, paddingTop: 12, gap: 24 }}>
            <View
              style={{
                flex: 1,
                maxHeight: 420,
                backgroundColor: p.bg,
                borderRadius: 36,
                alignItems: 'center',
                justifyContent: 'flex-end',
                overflow: 'hidden',
              }}
            >
              {p.scene}
            </View>
            <View style={{ gap: 8, paddingHorizontal: 4, minHeight: 130 }}>
              <T v="display">{p.title}</T>
              <T color={C.muted}>{p.body}</T>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 8, minHeight: 124 }}>
        {last ? (
          <>
            <Button label="Connect wallet" onPress={connect} />
            <Button label="Explore first" variant="ghost" onPress={done} />
          </>
        ) : (
          <Button label="Next" onPress={() => goTo(index + 1)} />
        )}
      </View>
    </View>
  )
}
