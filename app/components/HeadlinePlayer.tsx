import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { useFocusEffect } from 'expo-router'
import * as Speech from 'expo-speech'
import { Headphones, Square } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { PressFeedback } from '@/components/PressFeedback'
import { I, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { newsLineUrl, type NewsItem } from '@/lib/api'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'

export type Listening = 'loading' | 'playing'

// Same sentence the server voices (newsLine in server/src/lib.ts).
const spoken = (n: NewsItem) => `${n.title.trim().replace(/[\s.…]+$/, '')}.${n.source ? ` From ${n.source}.` : ''}`

/**
 * Reads one headline at a time: Otto's voice from the server, or the phone's voice when Otto's is off,
 * unavailable, or slow to start. Stops when the screen loses focus.
 */
export function useHeadline(ids: string[]) {
  const radioVoice = useRadioVoice()
  const phoneVoice = useVoice().data
  const player = useAudioPlayer(null)
  const status = useAudioPlayerStatus(player)
  const [now, setNow] = useState<{ item: NewsItem; phone: boolean } | null>(null)
  const url = now && !now.phone && radioVoice.id !== DEVICE_VOICE ? newsLineUrl(ids, now.item.id, radioVoice.id) : null
  const onPhone = !!now && !url

  const stop = useCallback(() => setNow(null), [])
  useFocusEffect(useCallback(() => stop, [stop]))

  useEffect(() => {
    if (!url) return
    player.replace({ uri: url })
    player.play()
    // A clip that never starts (rate limit, TTS down, offline): the phone reads it instead.
    const t = setTimeout(() => {
      if (!player.playing) setNow((n) => n && { ...n, phone: true })
    }, 10_000)
    return () => {
      clearTimeout(t)
      try {
        player.pause()
      } catch {}
    }
  }, [player, url])

  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) setNow(null)
      // Otto's clip failed to load (story gone, TTS down): the phone reads it now instead of after the timeout.
      else if (s.error) setNow((n) => (n && !n.phone ? { ...n, phone: true } : n))
    })
    return () => sub.remove()
  }, [player])

  const item = now?.item
  useEffect(() => {
    if (!onPhone || !item) return
    let cancelled = false
    Speech.stop()
    Speech.speak(spoken(item), {
      language: 'en-US',
      voice: phoneVoice,
      rate: SPEECH_DEFAULTS.rate,
      pitch: SPEECH_DEFAULTS.pitch,
      onDone: () => {
        if (!cancelled) setNow(null)
      },
      onError: () => {
        if (!cancelled) setNow(null)
      },
    })
    return () => {
      cancelled = true
      Speech.stop()
    }
  }, [onPhone, item, phoneVoice])

  const state: Listening | null = !now ? null : onPhone || status.playing ? 'playing' : 'loading'
  return {
    now: item ? { item, state: state!, byOtto: !onPhone } : null,
    stop,
    /** Plays this headline, or stops it if it is the one playing. */
    toggle: (n: NewsItem) => setNow((cur) => (cur?.item.id === n.id ? null : { item: n, phone: false })),
    stateOf: (n: NewsItem) => (item?.id === n.id ? state : null),
  }
}

/** The bar that says which headline is playing, and stops it. */
export function HeadlinePlayer({ now, onStop }: { now: ReturnType<typeof useHeadline>['now']; onStop: () => void }) {
  if (!now) return null
  const caption =
    now.state === 'loading' ? "Getting Otto's voice…" : now.byOtto ? 'Otto is reading' : 'Your phone is reading'
  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(160)}
      style={styles.bar}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.icon}>
        {now.state === 'loading' ? (
          <ActivityIndicator size="small" color={C.text} />
        ) : (
          <I icon={Headphones} size={18} color={C.text} />
        )}
      </View>
      <View style={styles.copy}>
        <T v="caption" color={CAPTION} numberOfLines={1}>
          {caption}
        </T>
        <T v="bodyB" color={C.onPrimary} numberOfLines={1}>
          {now.item.title}
        </T>
      </View>
      <PressFeedback
        onPress={onStop}
        accessibilityRole="button"
        accessibilityLabel="Stop reading"
        hitSlop={8}
        style={styles.stop}
      >
        <I icon={Square} size={14} color={C.onPrimary} fill={C.onPrimary} />
      </PressFeedback>
    </Animated.View>
  )
}

const CAPTION = 'rgba(255, 255, 255, 0.72)'

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 12,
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
  stop: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
