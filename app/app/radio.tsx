import { usePortfolio } from '@/lib/use-portfolio'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import * as Speech from 'expo-speech'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Otter } from '@/components/Otter'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { AudioLines, AlignLeft, ChevronDown, Pause, Play, SkipBack, SkipForward, Phone } from 'lucide-react-native'
import { RadioDoneMoment } from '@/components/moments'
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { OttoLoader } from '@/components/OttoLoader'
import { TranscriptSkeleton } from '@/components/skeletons'
import { ErrorRow, I, IconButton, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'
import { calmDays, useActivity } from '@/lib/activity'
import { briefAudioUrl, heldIds, useBrief } from '@/lib/api'

const BARS = Array.from({ length: 28 }, (_, i) => 10 + Math.abs(Math.sin(i * 1.7) * 22) + (i % 3) * 3)

export default function Radio() {
  const router = useRouter()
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
      <View style={{ flex: 1, padding: 20, paddingTop: 12, gap: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <IconButton
            icon={ChevronDown}
            label="Close Morning Radio"
            bg={C.darkSurface}
            color="#FFFFFF"
            border={false}
            onPress={() => router.back()}
          />
          {/* The dot marks a real state: it shows only while Otto is actually reading. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: playing ? C.softAccent : C.darkSurface,
              borderRadius: 18,
              height: 36,
              paddingHorizontal: 14,
            }}
          >
            {playing && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.darkBg }} />}
            <T v="label" color={playing ? C.darkBg : C.darkMuted}>
              {playing ? 'On air' : 'Paused'}
            </T>
          </View>
          <IconButton
            icon={AlignLeft}
            label="Read full transcript"
            bg={C.darkSurface}
            color="#FFFFFF"
            border={false}
            onPress={() => setTranscript((v) => !v)}
          />
        </View>

        <View style={{ alignItems: 'center' }}>
          {isLoading || deciding ? (
            <OttoLoader dark phones size={112} caption="Otto is tuning in…" />
          ) : (
            <Otter size={140} mood={playing ? 'talk' : 'default'} phones />
          )}
          <T v="h1" color="#FFFFFF">
            Morning Radio
          </T>
          <T v="caption" color={C.darkMuted}>
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
          </T>
          <T v="caption" color={C.darkMuted}>
            Read by Otto
          </T>
          <Pressable
            onPress={() => {
              if (useMp3) player.pause()
              setSpeechPlaying(false)
              Speech.stop()
              router.push('/call')
            }}
            accessibilityRole="button"
            accessibilityLabel="Call Otto and ask a question"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: 8,
              height: 36,
              paddingHorizontal: 14,
              borderRadius: 18,
              backgroundColor: pressed ? C.darkLine : C.darkSurface,
            })}
          >
            <Phone size={16} color={C.softAccent} />
            <T v="captionB" color="#FFFFFF">
              Call Otto
            </T>
          </Pressable>
          {useMp3 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <I icon={AudioLines} size={12} color={C.darkAccent} />
              <T v="caption" color={C.darkAccent}>
                AI voice
              </T>
            </View>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
          style={{ flexGrow: 0 }}
        >
          {(brief?.segments ?? []).map((s, i) => {
            const on = current?.seg === i
            return (
              <Pressable
                key={`${s.label}-${i}`}
                onPress={() => jump(firstOfSegment(i))}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{
                  height: 36,
                  justifyContent: 'center',
                  borderRadius: 18,
                  paddingHorizontal: 16,
                  backgroundColor: on ? C.darkAccent : C.darkSurface,
                }}
              >
                <T v="captionB" color={on ? C.darkBg : '#FFFFFF'}>
                  {s.label}
                </T>
              </Pressable>
            )
          })}
        </ScrollView>

        <View style={{ flex: 1, backgroundColor: C.darkSurface, borderRadius: 20, padding: 16, gap: 12 }}>
          <T v="label" color={C.darkMuted}>
            {transcript ? 'Full transcript' : 'Now reading'}
          </T>
          {isLoading && <TranscriptSkeleton />}
          {isError && <ErrorRow dark message="We couldn't load today's brief." onRetry={() => refetch()} />}
          <ScrollView contentContainerStyle={{ gap: 12 }}>
            {(transcript ? lines : lines.slice(idx, idx + 3)).map((l, i) => {
              const isCurrent = transcript ? lines.indexOf(l) === idx : i === 0
              return (
                <T
                  key={`${l.seg}-${l.text}`}
                  v={isCurrent ? 'h2' : 'body'}
                  color={isCurrent ? '#FFFFFF' : C.darkMuted}
                  style={isCurrent ? { lineHeight: 26 } : undefined}
                >
                  {l.text}
                </T>
              )
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <CoinGeckoBadge variant="dark" />
            <T v="caption" color={C.darkMuted}>
              Not investment advice
            </T>
          </View>
        </View>

        <View
          style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 32, justifyContent: 'center' }}
          accessible={false}
        >
          {BARS.map((h, i) => (
            <View
              key={i}
              style={{
                width: 4,
                height: h,
                borderRadius: 2,
                backgroundColor:
                  lines.length > 0 && i / BARS.length <= (idx + 1) / lines.length ? C.darkAccent : C.darkSurface,
              }}
            />
          ))}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 24 }}>
          <IconButton
            icon={SkipBack}
            fill="#FFFFFF"
            label="Previous line"
            size={48}
            bg={C.darkSurface}
            color="#FFFFFF"
            border={false}
            onPress={() => jump(idx - 1)}
          />
          <IconButton
            icon={playing ? Pause : Play}
            fill={C.darkBg}
            label={playing ? 'Pause' : 'Play'}
            size={64}
            bg={C.darkAccent}
            color={C.darkBg}
            border={false}
            onPress={toggle}
          />
          <IconButton
            icon={SkipForward}
            fill="#FFFFFF"
            label="Next line"
            size={48}
            bg={C.darkSurface}
            color="#FFFFFF"
            border={false}
            onPress={() => jump(idx + 1)}
          />
        </View>
      </View>
    </Screen>
  )
}
