import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio'
import { useRouter } from 'expo-router'
import * as Speech from 'expo-speech'
import { StatusBar } from 'expo-status-bar'
import { Mic, MicOff, MessageSquareText, PhoneOff, X } from 'lucide-react-native'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import Animated, {
  cancelAnimation,
  FadeInUp,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ListeningOtto } from '@/components/ListeningOtto'
import { PressFeedback } from '@/components/PressFeedback'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, IconButton, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { callTurn, heldIds, type CallTurn } from '@/lib/api'
import { usePortfolio } from '@/lib/use-portfolio'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

const GREETING = "Hi, it's Otto. Ask me anything about today's news."
const SUGGESTIONS = ["What's new with Nvidia?", 'Why is the market down?', 'What is a tokenized stock?']
const MAX_MS = 30_000 // hard cap per question; keeps uploads small
const SPEECH_DB = -45 // metering above this counts as speech
const MIN_SPEECH_MS = 300 // must talk this long before silence can end the turn
const SILENCE_MS = 1100 // continuous silence that ends the turn
const NO_SPEECH_MS = 12_000 // give up listening if nothing is said

type Vad = { start: number; firstVoice: number; lastVoice: number }

export default function Call() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const compact = height - insets.top - insets.bottom < 700
  const orbSize = Math.min(260, width - 48, compact ? 196 : 260)
  const reduced = useReducedMotion()
  const wallet = useSeekerWallet()
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const ids = heldIds(portfolio)
  const { data: deviceVoice } = useVoice()
  const radio = useRadioVoice()
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true })
  const recState = useAudioRecorderState(recorder, 100)
  const player = useAudioPlayer(null)

  const [phase, setPhase] = useState<Phase>('idle')
  const [turns, setTurns] = useState<CallTurn[]>([{ role: 'otto', text: GREETING }])
  const [heard, setHeard] = useState('')
  const [note, setNote] = useState('')
  const [secs, setSecs] = useState(0)
  const [muted, setMuted] = useState(false)
  const [showCaptions, setShowCaptions] = useState(false)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)

  // Mutable call state read from timers and audio callbacks (state would be stale there).
  const st = useRef({
    phase: 'idle' as Phase,
    muted: false,
    turns: [{ role: 'otto', text: GREETING }] as CallTurn[],
    ids: [] as string[],
    voiceId: undefined as string | undefined,
    deviceVoice: undefined as string | undefined,
    turnId: 0, // bumps on every interrupt so late callbacks are ignored
    audioActive: false,
    listening: false,
    starting: false,
    vad: { start: 0, firstVoice: 0, lastVoice: 0 } as Vad,
    poll: undefined as ReturnType<typeof setInterval> | undefined,
    watchdog: undefined as ReturnType<typeof setTimeout> | undefined,
    relisten: () => {},
  })
  useEffect(() => {
    st.current.ids = ids
    st.current.voiceId = radio.id
    st.current.deviceVoice = deviceVoice
  })

  const go = (p: Phase) => {
    st.current.phase = p
    setPhase(p)
  }

  // Call timer.
  useEffect(() => {
    const t = setInterval(() => setSecs((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])

  const stopSpeaking = () => {
    const s = st.current
    s.turnId++
    s.audioActive = false
    clearTimeout(s.watchdog)
    Speech.stop()
    try {
      player.pause()
    } catch {}
  }

  const speakDone = (id: number) => {
    if (id !== st.current.turnId || st.current.phase !== 'speaking') return
    st.current.audioActive = false
    clearTimeout(st.current.watchdog)
    go('idle')
    if (!st.current.muted) st.current.relisten()
  }

  const speakDevice = (text: string, id: number) => {
    Speech.speak(text, {
      language: 'en-US',
      voice: st.current.deviceVoice,
      rate: SPEECH_DEFAULTS.rate,
      pitch: SPEECH_DEFAULTS.pitch,
      onDone: () => speakDone(id),
      onError: () => speakDone(id),
    })
  }

  const say = async (text: string, audioUrl: string | null) => {
    stopSpeaking()
    const s = st.current
    const id = s.turnId
    go('speaking')
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {})
    if (id !== s.turnId) return
    if (audioUrl) {
      try {
        s.audioActive = true
        player.replace({ uri: audioUrl })
        player.play()
        // If the clip never starts (bad URL, decode error), fall back to the device voice.
        s.watchdog = setTimeout(() => {
          if (id === s.turnId && s.audioActive && !player.playing) {
            s.audioActive = false
            speakDevice(text, id)
          }
        }, 6000)
        return
      } catch {
        s.audioActive = false
      }
    }
    speakDevice(text, id)
  }

  // Server clip finished -> hands-free: listen again.
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish && st.current.audioActive) speakDone(st.current.turnId)
    })
    return () => sub.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player])

  const ask = async (input: { uri: string } | { text: string }) => {
    const s = st.current
    go('thinking')
    setNote('')
    const history = s.turns.slice(1) // skip the greeting
    const id = ++s.turnId
    if ('text' in input) {
      setHeard(input.text)
      s.turns = [...s.turns, { role: 'user', text: input.text }]
      setTurns(s.turns)
    } else setHeard('')
    try {
      const r = await callTurn(
        input,
        history,
        s.ids,
        s.voiceId && s.voiceId !== DEVICE_VOICE ? s.voiceId : DEVICE_VOICE,
      )
      if (id !== s.turnId) return // hung up or interrupted meanwhile
      if (!('text' in input) && r.transcript) s.turns = [...s.turns, { role: 'user', text: r.transcript }]
      s.turns = [...s.turns, { role: 'otto', text: r.reply }]
      setTurns(s.turns)
      setHeard('')
      say(r.reply, r.audioUrl)
    } catch {
      if (id !== s.turnId) return
      go('idle')
      setNote("Otto couldn't hear the line. Check your connection and try again.")
    }
  }

  const clearPoll = () => {
    clearInterval(st.current.poll)
    st.current.poll = undefined
  }

  /** End the current recording; send it when `send`, otherwise drop it. */
  const finishListening = async (send: boolean) => {
    const s = st.current
    if (!s.listening) return
    s.listening = false
    clearPoll()
    try {
      await recorder.stop()
    } catch {}
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {})
    if (send && recorder.uri) ask({ uri: recorder.uri })
    else {
      go('idle')
      if (!send) setNote('Tap the mic to talk')
    }
  }

  const startListening = async () => {
    const s = st.current
    if (s.listening || s.starting) return
    s.starting = true
    try {
      const perm = await requestRecordingPermissionsAsync()
      if (!perm.granted) {
        setNote('Allow the microphone to talk to Otto, or tap a question below.')
        go('idle')
        return
      }
      stopSpeaking()
      setNote('')
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      // Android keeps the recorder prepared after stop(); preparing twice throws, so ignore that failure.
      await recorder.prepareToRecordAsync().catch(() => {})
      recorder.record()
      const now = Date.now()
      s.vad = { start: now, firstVoice: 0, lastVoice: 0 }
      s.listening = true
      go('listening')
      s.poll = setInterval(() => {
        const t = Date.now()
        const v = s.vad
        const m = recorder.getStatus().metering ?? -160
        if (m > SPEECH_DB) {
          if (!v.firstVoice) v.firstVoice = t
          v.lastVoice = t
        } else if (v.firstVoice && v.lastVoice - v.firstVoice < MIN_SPEECH_MS && t - v.lastVoice > SILENCE_MS) {
          v.firstVoice = 0 // a click or cough, not a question
        }
        const spoke = v.firstVoice && v.lastVoice - v.firstVoice >= MIN_SPEECH_MS
        if (t - v.start >= MAX_MS) finishListening(!!v.firstVoice)
        else if (spoke && t - v.lastVoice >= SILENCE_MS) finishListening(true)
        else if (!v.firstVoice && t - v.start >= NO_SPEECH_MS) finishListening(false)
      }, 100)
    } finally {
      s.starting = false
    }
  }

  useEffect(() => {
    st.current.relisten = () => startListening().catch(() => setNote('The microphone is not available.'))
  })

  // Otto picks up the call, then the hands-free loop takes over.
  useEffect(() => {
    const t = setTimeout(() => say(GREETING, null), 400)
    const s = st.current
    return () => {
      clearTimeout(t)
      clearPoll()
      s.turnId++
      clearTimeout(s.watchdog)
      Speech.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onOrb = () => {
    const s = st.current
    if (s.phase === 'listening') finishListening(!!s.vad.firstVoice)
    else if (s.phase === 'speaking') {
      stopSpeaking()
      go('idle')
      startListening().catch(() => setNote('The microphone is not available.'))
    } else if (s.phase === 'idle') {
      s.muted = false
      setMuted(false)
      startListening().catch(() => setNote('The microphone is not available.'))
    }
  }

  const onMute = () => {
    const s = st.current
    const next = !s.muted
    s.muted = next
    setMuted(next)
    if (next) {
      if (s.phase === 'listening') finishListening(false).then(() => setNote(''))
    } else if (s.phase === 'idle') startListening().catch(() => setNote('The microphone is not available.'))
  }

  const hangUp = () => {
    const s = st.current
    clearPoll()
    s.listening = false
    stopSpeaking()
    recorder.stop().catch(() => {})
    router.back()
  }

  const level = Math.max(0, Math.min(1, ((recState.metering ?? -160) + 60) / 45))
  const ring = useSharedValue(0)
  const ringTarget = phase === 'listening' ? 0.25 + level * 0.5 : 0
  useEffect(() => {
    if (phase === 'speaking' && !reduced) {
      ring.set(0)
      ring.set(withRepeat(withTiming(1, { duration: 720 }), -1, true, undefined, ReduceMotion.System))
      return () => cancelAnimation(ring)
    }
    ring.set(withTiming(ringTarget, { duration: 140, reduceMotion: ReduceMotion.System }))
  }, [ring, ringTarget, phase, reduced])
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.8 + ring.get() * 0.2,
    transform: [{ scale: 1 + ring.get() * 0.06 }],
  }))

  const mm = String(Math.floor(secs / 60)).padStart(2, '0')
  const ss = String(secs % 60).padStart(2, '0')
  const lastOtto = [...turns].reverse().find((t) => t.role === 'otto')?.text ?? GREETING
  const thinking = phase === 'thinking'
  const caption = thinking ? heard : lastOtto
  const status =
    muted && phase === 'idle'
      ? 'Muted'
      : phase === 'listening'
        ? 'Listening…'
        : thinking
          ? 'Otto is thinking…'
          : phase === 'speaking'
            ? 'Otto is talking · tap to interrupt'
            : 'Tap the mic to talk'
  const orbLabel =
    phase === 'listening'
      ? 'Send question'
      : phase === 'speaking'
        ? 'Interrupt Otto and talk'
        : thinking
          ? 'Otto is thinking'
          : 'Talk to Otto'

  return (
    <View style={{ flex: 1, backgroundColor: C.darkBg, paddingTop: insets.top }}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 24,
          paddingBottom: Math.max(insets.bottom, compact ? 16 : 24),
        }}
      >
        <View style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon={X} label="Close" onPress={hangUp} bg={C.darkSurface} color={C.darkText} />
          <View style={{ alignItems: 'center' }}>
            <T v="bodyB" color={C.darkText} style={{ fontSize: 16 }}>
              Otto
            </T>
            <T v="caption" color={C.darkMuted} style={{ fontVariant: ['tabular-nums'] }}>{`${mm}:${ss}`}</T>
          </View>
          <View style={{ width: 44 }} />
        </View>

        <PressFeedback
          onPress={onOrb}
          disabled={thinking}
          accessibilityRole="button"
          accessibilityLabel={orbLabel}
          style={{ alignSelf: 'center', marginTop: compact ? 16 : 40 }}
        >
          <ListeningOtto size={orbSize} ringStyle={ringStyle} />
        </PressFeedback>

        <View style={{ alignItems: 'center', gap: 8, marginTop: compact ? 16 : 32 }}>
          {!!caption && (
            <T
              v="h2"
              numberOfLines={5}
              color={thinking ? C.darkMuted : C.darkText}
              style={{ textAlign: 'center', fontSize: 22, lineHeight: 31 }}
            >
              {`“${caption}”`}
            </T>
          )}
          <T color={C.darkMuted} style={{ textAlign: 'center', fontSize: 14 }}>
            {status}
          </T>
          {!!note && (
            <T v="caption" color={C.darkMuted} style={{ textAlign: 'center' }}>
              {note}
            </T>
          )}
        </View>

        <View style={{ flex: 1, minHeight: 16 }} />
        {turns.length <= 1 && !showCaptions && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {SUGGESTIONS.map((q) => (
              <PressFeedback
                key={q}
                disabled={thinking}
                onPress={() => {
                  st.current.turnId++
                  stopSpeaking()
                  if (st.current.listening) {
                    st.current.listening = false
                    clearPoll()
                    recorder.stop().catch(() => {})
                  }
                  ask({ text: q })
                }}
                accessibilityRole="button"
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  borderRadius: 22,
                  paddingHorizontal: 16,
                  backgroundColor: C.darkSurface,
                }}
              >
                <T v="captionB" color={C.darkText} style={{ fontSize: 14 }}>
                  {q}
                </T>
              </PressFeedback>
            ))}
          </View>
        )}

        {showCaptions && (
          <View
            style={{ maxHeight: compact ? 156 : 208, borderRadius: 24, backgroundColor: C.darkSurface, padding: 12 }}
          >
            <ScrollView
              ref={scroll}
              nestedScrollEnabled
              contentContainerStyle={{ gap: 8 }}
              onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: !reduced })}
            >
              {turns.map((t, i) => (
                <Animated.View
                  key={i}
                  entering={FadeInUp.duration(200).reduceMotion(ReduceMotion.System)}
                  style={{
                    alignSelf: t.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '90%',
                    backgroundColor: t.role === 'user' ? C.darkLine : C.darkBg,
                    borderRadius: 24,
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                  }}
                >
                  <T color={C.darkText}>{t.text}</T>
                </Animated.View>
              ))}
            </ScrollView>
          </View>
        )}

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 36,
            marginTop: compact ? 16 : 28,
          }}
        >
          <IconButton
            icon={muted ? MicOff : Mic}
            onPress={onMute}
            label={muted ? 'Unmute microphone' : 'Mute microphone'}
            size={56}
            bg={muted ? C.darkLine : C.darkSurface}
            color={C.darkText}
          />
          <IconButton
            icon={PhoneOff}
            onPress={hangUp}
            label="End call"
            size={72}
            radius={24}
            bg={C.accent}
            color={C.darkText}
          />
          <IconButton
            icon={MessageSquareText}
            onPress={() => setShowCaptions((v) => !v)}
            label={showCaptions ? 'Hide transcript' : 'Show transcript'}
            size={56}
            bg={showCaptions ? C.darkLine : C.darkSurface}
            color={C.darkText}
          />
        </View>
        <T v="caption" color={C.darkMuted} style={{ textAlign: 'center', marginTop: 20 }}>
          Otto shares the news, never advice.
        </T>
        {turns.some((turn, i) => i > 0 && turn.role === 'otto') && <Attribution pill caption="Data by" />}
      </ScrollView>
    </View>
  )
}
