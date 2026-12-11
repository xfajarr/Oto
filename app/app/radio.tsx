import { usePortfolio } from '@/lib/use-portfolio'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import * as Speech from 'expo-speech'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ListeningOtto } from '@/components/ListeningOtto'
import { PressFeedback } from '@/components/PressFeedback'
import { Button } from '@/components/Button'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AlignLeft, ChevronDown, Pause, Play, SkipBack, SkipForward, Phone } from 'lucide-react-native'
import { RadioDoneMoment } from '@/components/moments'
import { TranscriptSkeleton } from '@/components/skeletons'
import { Attribution, Enter, ErrorRow, I, IconButton, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'
import { calmDays, useActivity } from '@/lib/activity'
import { briefAudioUrl, heldIds, useBrief } from '@/lib/api'

const BARS = [
  8, 16, 28, 20, 12, 32, 22, 10, 18, 36, 22, 14, 26, 16, 30, 12, 22, 34, 18, 10, 26, 16, 28, 20, 12, 34, 24, 12, 20, 32,
  14, 24, 10, 28, 16, 24, 14, 8,
]

function WaveBar({
  height,
  index,
  phase,
  lit,
}: {
  height: number
  index: number
  phase: SharedValue<number>
  lit: boolean
}) {
  const wave = useAnimatedStyle(() => {
    const angle = phase.get()
    const scale = 1 + Math.sin(angle) * Math.cos(angle + index * 0.85) * 0.37
    return { transform: [{ scaleY: scale }] }
  })
  return (
    <Animated.View
      style={[{ width: 4, height, borderRadius: 2, backgroundColor: lit ? C.darkText : C.darkLine }, wave]}
    />
  )
}

function Waveform({ playing, progress }: { playing: boolean; progress: number }) {
  const reduced = useReducedMotion()
  const phase = useSharedValue(0)
  useEffect(() => {
    if (playing && !reduced) {
      phase.set(
        withRepeat(
          withTiming(Math.PI * 2, { duration: 1800, easing: Easing.linear }),
          -1,
          false,
          undefined,
          ReduceMotion.System,
        ),
      )
      return () => cancelAnimation(phase)
    }
    phase.set(withTiming(0, { duration: 160, reduceMotion: ReduceMotion.System }))
  }, [phase, playing, reduced])

  return (
    <View
      accessible={false}
      style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 40 }}
    >
      {BARS.map((height, i) => (
        <WaveBar key={i} height={height} index={i} phase={phase} lit={i / BARS.length < progress} />
      ))}
    </View>
  )
}

export default function Radio() {
  const router = useRouter()
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const compact = height - insets.top - insets.bottom < 700
  const wallet = useSeekerWallet()
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const ids = heldIds(portfolio)
  const { data: brief, isLoading, isError, refetch } = useBrief(ids)
  const [speechIdx, setSpeechIdx] = useState(0)
  const [speechPlaying, setSpeechPlaying] = useState(false)
  const [transcript, setTranscript] = useState(false)
  const [finished, setFinished] = useState(false)
  const { data: activity = [] } = useActivity()
  const voiceQ = useVoice()
  const voice = voiceQ.data

  const lines = useMemo(
    () => (brief?.segments ?? []).flatMap((s, seg) => s.lines.map((text) => ({ text, seg }))),
    [brief],
  )

  // Server MP3 first (HEAD says whether TTS is available); on any failure fall back to on-device speech.
  const radioVoice = useRadioVoice()
  const audioEndpoint =
    radioVoice.isLoading || radioVoice.id === DEVICE_VOICE ? null : briefAudioUrl(ids, radioVoice.id)
  const [okUrl, setOkUrl] = useState<string | null>(null)
  const [failUrl, setFailUrl] = useState<string | null>(null)
  const audioUrl = okUrl === audioEndpoint ? okUrl : null
  useEffect(() => {
    if (!audioEndpoint) return
    let stale = false
    // ponytail: wait at most 10s for the AI voice; the server keeps synthesizing and caches it, so the next open is instant
    const ac = new AbortController()
    const t = setTimeout(() => ac.abort(), 10_000)
    fetch(audioEndpoint, { method: 'HEAD', signal: ac.signal })
      .then((r) => {
        if (stale) return
        if (r.ok) setOkUrl(audioEndpoint)
        else setFailUrl(audioEndpoint)
      })
      .catch(() => !stale && setFailUrl(audioEndpoint))
      .finally(() => clearTimeout(t))
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [audioEndpoint])

  const player = useAudioPlayer(audioUrl ? { uri: audioUrl } : null)
  const status = useAudioPlayerStatus(player)
  const useMp3 = !!audioUrl
  // Server voice chosen but not yet confirmed or rejected: wait before starting any speech.
  const deciding = !!audioEndpoint && okUrl !== audioEndpoint && failUrl !== audioEndpoint

  // Approximate line timing: split the MP3 duration by character count.
  const starts = useMemo(() => {
    const total = lines.reduce((n, l) => n + l.text.length, 0) || 1
    return lines.map(
      (_, i) => (lines.slice(0, i).reduce((n, l) => n + l.text.length, 0) / total) * (status.duration || 0),
    )
  }, [lines, status.duration])
  let mp3Idx = 0
  for (let i = 0; i < starts.length; i++) if (status.currentTime >= starts[i]) mp3Idx = i

  const idx = useMp3 ? mp3Idx : speechIdx
  const playing = useMp3 ? status.playing : speechPlaying
  const current = lines[idx]

  const mp3Done = useMp3 && status.didJustFinish
  if (mp3Done && !finished) setFinished(true)
  useEffect(() => {
    if (mp3Done) player.seekTo(0)
  }, [mp3Done, player])

  useEffect(() => {
    if (useMp3 || !speechPlaying || !current || voiceQ.isLoading) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    Speech.stop()
    Speech.speak(current.text, {
      language: 'en-US',
      voice,
      rate: SPEECH_DEFAULTS.rate,
      pitch: SPEECH_DEFAULTS.pitch,
      onDone: () => {
        if (cancelled) return
        // Short pause between lines so it sounds less robotic.
        timer = setTimeout(() => {
          if (cancelled) return
          if (speechIdx + 1 < lines.length) setSpeechIdx(speechIdx + 1)
          else {
            setSpeechPlaying(false)
            setSpeechIdx(0)
            setFinished(true)
          }
        }, SPEECH_DEFAULTS.pauseMs)
      },
      onError: () => {
        if (!cancelled) setSpeechPlaying(false)
      },
    })
    return () => {
      cancelled = true
      clearTimeout(timer)
      Speech.stop()
    }
  }, [useMp3, speechPlaying, speechIdx, current, lines.length, voice, voiceQ.isLoading])

  const jump = (to: number) => {
    const i = Math.min(Math.max(to, 0), Math.max(lines.length - 1, 0))
    if (useMp3) player.seekTo(starts[i] ?? 0)
    else setSpeechIdx(i)
  }
  const toggle = () => {
    if (!lines.length) return
    if (deciding) {
      // Don't make a tap wait on the AI voice: read it on-device now.
      setFailUrl(audioEndpoint)
      setSpeechPlaying(true)
      return
    }
    if (useMp3) {
      if (status.playing) player.pause()
      else player.play()
    } else setSpeechPlaying((p) => !p)
  }
  const firstOfSegment = (seg: number) => lines.findIndex((l) => l.seg === seg)

  if (finished)
    return (
      <>
        <StatusBar style="light" />
        <RadioDoneMoment
          assets={brief?.segments.filter((s) => s.assetId).length ?? 0}
          minutes={Math.max(1, Math.round(lines.length / 6))}
          calm={calmDays(activity)}
          onDone={() => router.back()}
        />
      </>
    )

  return (
    <Screen bg={C.darkBg} scroll={false}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) }}
      >
        <View style={{ flexDirection: 'row', minHeight: 44, justifyContent: 'space-between', alignItems: 'center' }}>
          <IconButton
            icon={ChevronDown}
            label="Close Morning Radio"
            bg={C.darkSurface}
            color={C.darkText}
            onPress={() => router.back()}
          />
          <View style={{ alignItems: 'center', flex: 1 }}>
            <T v="bodyB" color={C.darkText} style={{ fontSize: 16 }}>
              Morning Radio
            </T>
            <T v="caption" color={C.darkMuted} style={{ textAlign: 'center' }}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} · Read by
              Otto
            </T>
          </View>
          <View style={{ width: 44 }} />
        </View>

        <View style={{ alignItems: 'center', marginTop: compact ? 16 : 28 }}>
          <ListeningOtto size={compact ? 136 : 176} />
          {(isLoading || deciding) && (
            <T v="caption" color={C.darkMuted} style={{ marginTop: 8 }}>
              Otto is tuning in…
            </T>
          )}
        </View>

        <View style={{ marginTop: compact ? 16 : 28, gap: 8 }}>
          <T v="captionB" color={C.darkAccent} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
            {transcript ? 'Full transcript' : current ? `Now reading · ${idx + 1} of ${lines.length}` : 'Now reading'}
          </T>
          {isLoading && <TranscriptSkeleton />}
          {isError && <ErrorRow dark message="We couldn't load today's brief." onRetry={() => refetch()} />}
          {transcript ? (
            <View style={{ backgroundColor: C.darkSurface, borderRadius: 24, padding: 16, gap: 12 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(brief?.segments ?? []).map((s, i) => {
                  const on = current?.seg === i
                  return (
                    <PressFeedback
                      key={`${s.label}-${i}`}
                      onPress={() => jump(firstOfSegment(i))}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={{
                        minHeight: 44,
                        justifyContent: 'center',
                        borderRadius: 22,
                        paddingHorizontal: 16,
                        backgroundColor: on ? C.darkAccent : C.darkBg,
                      }}
                    >
                      <T v="captionB" color={on ? C.darkBg : C.darkText}>
                        {s.label}
                      </T>
                    </PressFeedback>
                  )
                })}
              </ScrollView>
              <ScrollView nestedScrollEnabled style={{ maxHeight: 196 }} contentContainerStyle={{ gap: 12 }}>
                {lines.map((l, i) => (
                  <T
                    key={`${l.seg}-${i}`}
                    v={i === idx ? 'bodyB' : 'body'}
                    color={i === idx ? C.darkText : C.darkMuted}
                  >
                    {l.text}
                  </T>
                ))}
              </ScrollView>
            </View>
          ) : (
            current && (
              <Enter key={idx}>
                <T v="h2" color={C.darkText} style={{ textAlign: 'center', fontSize: 24, lineHeight: 34 }}>
                  {current.text}
                </T>
              </Enter>
            )
          )}
          {useMp3 && (
            <T v="caption" color={C.darkAccent} style={{ textAlign: 'center' }}>
              AI voice
            </T>
          )}
        </View>

        <View style={{ flex: 1, minHeight: 16 }} />
        <Waveform playing={playing} progress={lines.length ? (idx + 1) / lines.length : 0} />
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 36,
            marginTop: compact ? 12 : 24,
          }}
        >
          <IconButton
            icon={SkipBack}
            fill={C.darkText}
            label="Previous line"
            size={56}
            bg={C.darkSurface}
            color={C.darkText}
            onPress={() => jump(idx - 1)}
          />
          <IconButton
            icon={playing ? Pause : Play}
            fill={C.darkText}
            label={playing ? 'Pause' : 'Play'}
            size={72}
            radius={24}
            bg={C.accent}
            color={C.darkText}
            onPress={toggle}
          />
          <IconButton
            icon={SkipForward}
            fill={C.darkText}
            label="Next line"
            size={56}
            bg={C.darkSurface}
            color={C.darkText}
            onPress={() => jump(idx + 1)}
          />
        </View>

        <Button
          label={transcript ? 'Hide full transcript' : 'Read full transcript'}
          icon={AlignLeft}
          variant="dark"
          small
          style={{ marginTop: compact ? 16 : 28 }}
          onPress={() => setTranscript((v) => !v)}
        />
        <PressFeedback
          onPress={() => {
            if (useMp3) player.pause()
            setSpeechPlaying(false)
            Speech.stop()
            router.push('/call')
          }}
          accessibilityRole="button"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 44,
            marginTop: 8,
          }}
        >
          <I icon={Phone} size={18} color={C.darkAccent} />
          <T v="bodyB" color={C.darkMuted}>
            Call Otto and ask a question
          </T>
        </PressFeedback>
        <Attribution pill caption="Data by" />
        {transcript && (
          <T v="caption" color={C.darkMuted} style={{ textAlign: 'center' }}>
            Not investment advice
          </T>
        )}
      </ScrollView>
    </Screen>
  )
}
