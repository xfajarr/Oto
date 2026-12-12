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
  FadeIn,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { Button } from '@/components/Button'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AlignLeft, ChevronDown, Pause, Play, SkipBack, SkipForward, Phone } from 'lucide-react-native'
import { RadioDoneMoment } from '@/components/moments'
import { TranscriptSkeleton } from '@/components/skeletons'
import { Attribution, Enter, ErrorRow, Group, I, IconButton, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'
import { calmDays, useActivity } from '@/lib/activity'
import { heldIds, lineAudioUrl, useBrief, usingSamples } from '@/lib/api'

const ORB_SIZE = 168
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
  return <Animated.View style={[{ width: 4, height, borderRadius: 2, backgroundColor: lit ? C.text : C.fill }, wave]} />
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
  const portfolioQ = usePortfolio(wallet.account?.address)
  const ids = heldIds(portfolioQ.data)
  // Wait for holdings so a connected wallet never starts on the generic brief and then jumps into its own.
  const settled = !wallet.account || usingSamples() || !portfolioQ.isPending
  const { data: brief, isLoading: briefLoading, isError, refetch } = useBrief(ids, settled)
  const isLoading = briefLoading || !settled
  const [idx, setIdx] = useState(0)
  // The line index belongs to one brief: a new brief starts from its first line.
  const [idxBrief, setIdxBrief] = useState(brief)
  if (idxBrief !== brief) {
    setIdxBrief(brief)
    setIdx(0)
  }
  const [playing, setPlaying] = useState(true) // autoplay as soon as the first line is ready
  const [onPhone, setOnPhone] = useState(false)
  const [transcript, setTranscript] = useState(false)
  const { data: activity = [] } = useActivity()
  const voiceQ = useVoice()
  const voice = voiceQ.data

  const lines = useMemo(
    () => (brief?.segments ?? []).flatMap((s, seg) => s.lines.map((text) => ({ text, seg }))),
    [brief],
  )
  const finished = lines.length > 0 && idx >= lines.length
  const current = lines[idx]

  // Otto's voice is fetched line by line (cached on the server), so playback starts after one short clip.
  const radioVoice = useRadioVoice()
  const voiceReady = !radioVoice.isLoading
  // A brief without a slot can't be voiced by the server, so the phone reads it.
  const otto =
    voiceReady && !onPhone && radioVoice.id !== DEVICE_VOICE && !usingSamples() && (!brief || brief.slot !== undefined)
  const lineUrl = otto && current ? lineAudioUrl(ids, brief?.slot, idx, radioVoice.id) : null
  const player = useAudioPlayer(null)
  const status = useAudioPlayerStatus(player)

  useEffect(() => {
    if (lineUrl) player.replace({ uri: lineUrl })
  }, [player, lineUrl])
  useEffect(() => {
    try {
      if (lineUrl && playing) player.play()
      else player.pause()
    } catch {}
  }, [player, lineUrl, playing])
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) setIdx((i) => i + 1)
    })
    return () => sub.remove()
  }, [player])
  // A clip that never starts (rate limit, TTS down, offline): the phone reads the rest, and the header says so.
  useEffect(() => {
    if (!lineUrl || !playing) return
    const t = setTimeout(() => {
      if (!player.playing) setOnPhone(true)
    }, 8000)
    return () => clearTimeout(t)
  }, [player, lineUrl, playing])

  useEffect(() => {
    if (!voiceReady || otto || !playing || !current || voiceQ.isLoading) return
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
        timer = setTimeout(() => !cancelled && setIdx((i) => i + 1), SPEECH_DEFAULTS.pauseMs)
      },
      onError: () => {
        if (!cancelled) setPlaying(false)
      },
    })
    return () => {
      cancelled = true
      clearTimeout(timer)
      Speech.stop()
    }
  }, [voiceReady, otto, playing, current, voice, voiceQ.isLoading])

  const jump = (to: number) => setIdx(Math.min(Math.max(to, 0), Math.max(lines.length - 1, 0)))
  const toggle = () => {
    if (lines.length) setPlaying((p) => !p)
  }
  const firstOfSegment = (seg: number) => lines.findIndex((l) => l.seg === seg)
  const tuning = isLoading || (otto && playing && idx === 0 && !status.playing && status.currentTime === 0)
  const readBy = !voiceReady ? '' : otto ? ' · Read by Otto' : ' · Read by your phone'

  if (finished)
    return (
      <>
        <StatusBar style="dark" />
        <RadioDoneMoment
          assets={brief?.segments.filter((s) => s.assetId).length ?? 0}
          minutes={Math.max(1, Math.round(lines.length / 6))}
          calm={calmDays(activity)}
          onDone={() => router.back()}
        />
      </>
    )

  return (
    <Screen scroll={false}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) }}
      >
        <View style={{ flexDirection: 'row', minHeight: 44, justifyContent: 'space-between', alignItems: 'center' }}>
          <IconButton
            icon={ChevronDown}
            label="Close Morning Radio"
            size={56}
            bg={C.fill}
            onPress={() => router.back()}
          />
          <View style={{ alignItems: 'center', flex: 1 }}>
            <T v="bodyB" style={{ fontSize: 16 }}>
              Morning Radio
            </T>
            <T v="caption" color={C.muted} style={{ textAlign: 'center' }}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              {readBy}
            </T>
          </View>
          <View style={{ width: 56 }} />
        </View>

        {/* Hide the art so the open transcript leaves room for the controls. */}
        {!transcript && (
          <Animated.View
            entering={FadeIn.duration(200).reduceMotion(ReduceMotion.System)}
            exiting={FadeOut.duration(160).reduceMotion(ReduceMotion.System)}
            style={{ alignItems: 'center', marginTop: compact ? 16 : 28 }}
          >
            <View style={{ borderRadius: ORB_SIZE / 2, backgroundColor: C.sky, overflow: 'hidden' }}>
              <OttoArt pose="listen" size={ORB_SIZE} accessible={false} />
            </View>
          </Animated.View>
        )}
        {tuning && (
          <T v="caption" color={C.muted} style={{ marginTop: 8, textAlign: 'center' }}>
            Otto is tuning in…
          </T>
        )}

        <View style={{ marginTop: compact ? 16 : 28, gap: 8 }}>
          <T v="captionB" color={C.primary} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
            {transcript ? 'Full transcript' : current ? `Now reading · ${idx + 1} of ${lines.length}` : 'Now reading'}
          </T>
          {isLoading && <TranscriptSkeleton />}
          {isError && <ErrorRow message="We couldn't load today's brief." onRetry={() => refetch()} />}
          {transcript ? (
            <View style={{ gap: 12 }}>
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
                        borderRadius: 20,
                        paddingHorizontal: 16,
                        backgroundColor: C.group,
                        borderWidth: 1,
                        borderColor: on ? C.text : C.group,
                      }}
                    >
                      <T v="captionB" color={on ? C.text : C.label}>
                        {s.label}
                      </T>
                    </PressFeedback>
                  )
                })}
              </ScrollView>
              <ScrollView nestedScrollEnabled style={{ maxHeight: 196, borderRadius: 20 }}>
                <Group style={{ borderRadius: 20 }}>
                  {lines.map((l, i) => (
                    <T
                      key={`${l.seg}-${i}`}
                      v={i === idx ? 'bodyB' : 'body'}
                      color={i === idx ? C.text : C.muted}
                      style={{ paddingVertical: 10 }}
                    >
                      {l.text}
                    </T>
                  ))}
                </Group>
              </ScrollView>
            </View>
          ) : (
            current && (
              <Enter key={idx}>
                <T v="h2" style={{ textAlign: 'center', fontSize: 24, lineHeight: 34 }}>
                  {current.text}
                </T>
              </Enter>
            )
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
            fill={C.text}
            label="Previous line"
            size={56}
            bg={C.fill}
            onPress={() => jump(idx - 1)}
          />
          <IconButton
            icon={playing ? Pause : Play}
            fill={C.onPrimary}
            label={playing ? 'Pause' : 'Play'}
            size={72}
            bg={C.text}
            color={C.onPrimary}
            onPress={toggle}
          />
          <IconButton
            icon={SkipForward}
            fill={C.text}
            label="Next line"
            size={56}
            bg={C.fill}
            onPress={() => jump(idx + 1)}
          />
        </View>

        <Button
          label={transcript ? 'Hide full transcript' : 'Read full transcript'}
          icon={AlignLeft}
          variant="secondary"
          small
          style={{ marginTop: compact ? 16 : 28 }}
          onPress={() => setTranscript((v) => !v)}
        />
        <PressFeedback
          onPress={() => {
            setPlaying(false)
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
          <I icon={Phone} size={18} color={C.primary} />
          <T v="bodyB" color={C.primary}>
            Call Otto and ask a question
          </T>
        </PressFeedback>
        <Attribution pill caption="Data provided by" />
        {transcript && (
          <T v="caption" color={C.muted} style={{ textAlign: 'center' }}>
            Not investment advice
          </T>
        )}
      </ScrollView>
    </Screen>
  )
}
