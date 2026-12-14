import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { useFocusEffect, useRouter } from 'expo-router'
import * as Speech from 'expo-speech'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Modal, StyleSheet, useWindowDimensions, View } from 'react-native'
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { NewsImage, openArticle } from '@/components/NewsRow'
import { PressFeedback } from '@/components/PressFeedback'
import { useDragToClose } from '@/components/Sheet'
import { ago, I, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { newsLineUrl, type NewsItem } from '@/lib/api'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'

export type Listening = 'loading' | 'playing' | 'paused' | 'ended'

// Same sentence the server voices (newsLine in server/src/lib.ts).
const spoken = (n: NewsItem) => `${n.title.trim().replace(/[\s.…]+$/, '')}.${n.source ? ` From ${n.source}.` : ''}`

/**
 * Reads one headline of `list` at a time: Otto's voice from the server, or the phone's voice when Otto's is off,
 * unavailable, or slow to start. Pause, next and previous move within `list`. Stops when the screen loses focus.
 */
export function useHeadline(ids: string[], list: NewsItem[]) {
  const radioVoice = useRadioVoice()
  const phoneVoice = useVoice().data
  const player = useAudioPlayer(null)
  const status = useAudioPlayerStatus(player)
  const [now, setNow] = useState<{ item: NewsItem; phone: boolean } | null>(null)
  const [paused, setPaused] = useState(false)
  // Finished: kept (paused at the end) so an open transcript stays; play reads it again.
  const [ended, setEnded] = useState(false)
  const url = now && !now.phone && radioVoice.id !== DEVICE_VOICE ? newsLineUrl(ids, now.item.id, radioVoice.id) : null
  const onPhone = !!now && !url
  const item = now?.item

  const play = useCallback((n: NewsItem | undefined) => {
    setPaused(false)
    setEnded(false)
    setNow(n ? { item: n, phone: false } : null)
  }, [])
  const stop = useCallback(() => play(undefined), [play])
  useFocusEffect(useCallback(() => stop, [stop]))

  useEffect(() => {
    if (!url) return
    player.replace({ uri: url })
    return () => {
      try {
        player.pause()
      } catch {}
    }
  }, [player, url])
  useEffect(() => {
    if (!url) return
    try {
      if (paused) player.pause()
      else player.play()
    } catch {}
    if (paused) return
    // A clip that never starts (rate limit, TTS down, offline): the phone reads it instead.
    const t = setTimeout(() => {
      if (!player.playing) setNow((n) => (n && !n.phone ? { ...n, phone: true } : n))
    }, 10_000)
    return () => clearTimeout(t)
  }, [player, url, paused])

  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) {
        setPaused(true)
        setEnded(true)
      }
      // Otto's clip failed to load (story gone, TTS down): the phone reads it now instead of after the timeout.
      else if (s.error) setNow((n) => (n && !n.phone ? { ...n, phone: true } : n))
    })
    return () => sub.remove()
  }, [player])

  // The phone's voice cannot pause on Android, so pausing stops it and resuming reads the headline again.
  useEffect(() => {
    if (!onPhone || !item || paused) return
    let cancelled = false
    Speech.stop()
    Speech.speak(spoken(item), {
      language: 'en-US',
      voice: phoneVoice,
      rate: SPEECH_DEFAULTS.rate,
      pitch: SPEECH_DEFAULTS.pitch,
      onDone: () => {
        if (cancelled) return
        setPaused(true)
        setEnded(true)
      },
      onError: () => {
        if (!cancelled) setNow(null)
      },
    })
    return () => {
      cancelled = true
      Speech.stop()
    }
  }, [onPhone, item, phoneVoice, paused])

  const at = item ? list.findIndex((n) => n.id === item.id) : -1
  const state: Listening | null = !now
    ? null
    : ended
      ? 'ended'
      : paused
        ? 'paused'
        : onPhone || status.playing
          ? 'playing'
          : 'loading'
  return {
    now: item
      ? {
          item,
          state: state!,
          byOtto: !onPhone,
          prev: at > 0 ? () => play(list[at - 1]) : undefined,
          next: at >= 0 && at < list.length - 1 ? () => play(list[at + 1]) : undefined,
          togglePause: () => {
            if (ended) {
              setEnded(false)
              if (!onPhone) player.seekTo(0).catch(() => {})
            }
            setPaused((p) => !p)
          },
        }
      : null,
    stop,
    /** Plays this headline, or stops it if it is the one playing. */
    toggle: (n: NewsItem) => play(item?.id === n.id ? undefined : n),
    stateOf: (n: NewsItem) => (item?.id === n.id && state !== 'ended' ? state : null),
  }
}

type Now = NonNullable<ReturnType<typeof useHeadline>['now']>

const caption = (now: Now) =>
  now.state === 'loading'
    ? "Getting Otto's voice…"
    : now.state === 'paused'
      ? 'Paused'
      : now.state === 'ended'
        ? 'Finished'
      : now.byOtto
        ? 'Otto is reading'
        : 'Your phone is reading'

// Bar heights at rest; the wave scales them while the headline plays and settles when it pauses.
const MINI_BARS = [8, 14, 20, 12, 16]
const SHEET_BARS = [8, 16, 28, 20, 12, 32, 22, 10, 18, 36, 22, 14, 26, 16, 30, 12, 22, 34, 18, 10, 26, 16, 28, 20]

function Bar({ h, index, phase, color }: { h: number; index: number; phase: SharedValue<number>; color: string }) {
  const wave = useAnimatedStyle(() => {
    const a = phase.get()
    return { transform: [{ scaleY: 1 + Math.sin(a) * Math.cos(a + index * 0.85) * 0.45 }] }
  })
  return <Animated.View style={[{ width: 3, height: h, borderRadius: 2, backgroundColor: color }, wave]} />
}

/** Rhythm bars: they move only while a headline plays. */
function Rhythm({ playing, bars, color }: { playing: boolean; bars: number[]; color: string }) {
  const reduced = useReducedMotion()
  const phase = useSharedValue(0)
  useEffect(() => {
    if (playing && !reduced) {
      phase.set(withRepeat(withTiming(Math.PI * 2, { duration: 1400, easing: Easing.linear }), -1, false))
      return () => cancelAnimation(phase)
    }
    phase.set(withTiming(0, { duration: 160, reduceMotion: ReduceMotion.System }))
  }, [phase, playing, reduced])
  return (
    <View style={styles.rhythm} accessible={false}>
      {bars.map((h, i) => (
        <Bar key={i} h={h} index={i} phase={phase} color={color} />
      ))}
    </View>
  )
}

function Round({
  icon,
  label,
  onPress,
  size = 40,
  bg,
  color,
}: {
  icon: typeof Play
  label: string
  onPress?: () => void
  size?: number
  bg: string
  color: string
}) {
  return (
    <PressFeedback
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      hitSlop={6}
      style={[
        styles.round,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, opacity: onPress ? 1 : 0.35 },
      ]}
    >
      <I icon={icon} size={size > 60 ? 26 : 18} color={color} fill={color} />
    </PressFeedback>
  )
}

/** The bar that says which headline is playing; tap it for the transcript and every control. */
export function HeadlinePlayer({ now, onStop }: { now: ReturnType<typeof useHeadline>['now']; onStop: () => void }) {
  const [open, setOpen] = useState(false)
  const ended = now?.state === 'ended'
  useEffect(() => {
    if (ended && !open) onStop()
  }, [ended, open, onStop])
  if (!now) return null
  const paused = now.state === 'paused' || ended
  return (
    <>
      <PressFeedback
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${caption(now)}: ${now.item.title}. Open the transcript`}
        style={styles.bar}
      >
        <View style={styles.icon}>
          {now.state === 'loading' ? (
            <ActivityIndicator size="small" color={C.text} />
          ) : (
            <Rhythm playing={now.state === 'playing'} bars={MINI_BARS} color={C.text} />
          )}
        </View>
        <View style={styles.copy} accessibilityLiveRegion="polite">
          <T v="caption" color={CAPTION} numberOfLines={1}>
            {caption(now)}
          </T>
          <T v="bodyB" color={C.onPrimary} numberOfLines={1}>
            {now.item.title}
          </T>
        </View>
        <Round
          icon={paused ? Play : Pause}
          label={paused ? 'Resume' : 'Pause'}
          onPress={now.togglePause}
          bg={ON_DARK}
          color={C.onPrimary}
        />
        <Round icon={SkipForward} label="Next headline" onPress={now.next} bg={ON_DARK} color={C.onPrimary} />
      </PressFeedback>
      <HeadlineSheet now={now} visible={open} onClose={() => setOpen(false)} onStop={onStop} />
    </>
  )
}

function HeadlineSheet({
  now,
  visible,
  onClose,
  onStop,
}: {
  now: Now
  visible: boolean
  onClose: () => void
  onStop: () => void
}) {
  const { bottom } = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const router = useRouter()
  const paused = now.state === 'paused' || now.state === 'ended'
  // Slides up to open; closing (tap outside, Back, pull down, Stop) slides it back down, then hides it.
  const p = useSharedValue(0)
  const drag = useSharedValue(0)
  useEffect(() => {
    if (!visible) return
    drag.set(0)
    p.set(withTiming(1, OPEN))
  }, [visible, p, drag])
  const close = (then?: () => void) => {
    const done = () => {
      onClose()
      then?.()
    }
    p.set(withTiming(0, SHUT, (finished) => finished && scheduleOnRN(done)))
  }
  const pan = useDragToClose(drag, () => close())
  const backdrop = useAnimatedStyle(() => ({ opacity: p.get() * (1 - Math.min(1, drag.get() / height)) }))
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.get()) * height + drag.get() }] }))
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={() => close()}>
      <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.View style={[styles.backdrop, backdrop]}>
        <PressFeedback haptic={false} onPress={() => close()} accessibilityLabel="Close" style={{ flex: 1 }} />
      </Animated.View>
      <GestureDetector gesture={pan}>
      <Animated.View style={[styles.sheet, { paddingBottom: bottom + 12 }, sheet]}>
        <View style={styles.grabber} />
        <T v="captionB" color={C.muted} accessibilityLiveRegion="polite">
          {caption(now)}
        </T>
        {!!now.item.imageUrl && <NewsImage uri={now.item.imageUrl} style={styles.picture} />}
        <View style={styles.transcript}>
          <T v="captionB" color={C.muted}>
            Transcript
          </T>
          <T v="h2">{spoken(now.item)}</T>
          <T v="caption" color={C.muted}>
            {ago(now.item.publishedAt)}
          </T>
        </View>
        <PressFeedback
          onPress={() => close(() => openArticle(router, now.item))}
          accessibilityRole="link"
          style={styles.read}
        >
          <T v="bodyB">Read article</T>
        </PressFeedback>
        <View style={styles.sheetRhythm}>
          {now.state === 'loading' ? (
            <ActivityIndicator color={C.text} />
          ) : (
            <Rhythm playing={now.state === 'playing'} bars={SHEET_BARS} color={C.text} />
          )}
        </View>
        <View style={styles.controls}>
          <Round icon={SkipBack} label="Previous headline" onPress={now.prev} size={52} bg={C.fill} color={C.text} />
          <Round
            icon={paused ? Play : Pause}
            label={paused ? 'Resume' : 'Pause'}
            onPress={now.togglePause}
            size={68}
            bg={C.primary}
            color={C.onPrimary}
          />
          <Round icon={SkipForward} label="Next headline" onPress={now.next} size={52} bg={C.fill} color={C.text} />
        </View>
        <PressFeedback
          onPress={() => close(onStop)}
          accessibilityRole="button"
          style={styles.stopText}
        >
          <T v="bodyB" color={C.down}>
            Stop reading
          </T>
        </PressFeedback>
      </Animated.View>
      </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  )
}

const OPEN = { duration: 280, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }
const SHUT = { duration: 220, easing: Easing.in(Easing.cubic), reduceMotion: ReduceMotion.System }
const CAPTION = 'rgba(255, 255, 255, 0.72)'
const ON_DARK = 'rgba(255, 255, 255, 0.14)'

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 24,
    backgroundColor: C.primary,
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.16)',
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.sky,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 1 },
  round: { alignItems: 'center', justifyContent: 'center' },
  rhythm: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0, 0, 0, 0.32)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 16,
    paddingTop: 10,
    paddingHorizontal: 24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: C.bg,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.fill },
  picture: { width: '100%', aspectRatio: 16 / 9, borderRadius: 20 },
  transcript: { gap: 6 },
  read: {
    height: 48,
    borderRadius: 24,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetRhythm: { height: 40, alignItems: 'center', justifyContent: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  stopText: {
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(207, 58, 58, 0.1)', // C.down at 10%
    alignItems: 'center',
    justifyContent: 'center',
  },
})
