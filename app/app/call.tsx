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
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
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
import { CoinGeckoBadge } from '@/components/CoinGeckoBadge'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { IconButton, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { api, callTurn, heldIds, usingSamples, type CallTurn } from '@/lib/api'
import { usePortfolio } from '@/lib/use-portfolio'
import { SPEECH_DEFAULTS, useVoice } from '@/lib/voice'
import { DEVICE_VOICE, useRadioVoice } from '@/lib/voices'

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

const ORB_SIZE = 168
const GREETING = "Hi, it's Otto. Ask me anything about today's news."
const SUGGESTIONS = ["What's new with Nvidia?", 'Why is the market down?', 'What is a tokenized stock?']
const MAX_MS = 30_000 // hard cap per question; keeps uploads small
// Speech is judged against the room, not a fixed level: a fan, AC or TV kept a fixed -45 dB line "speaking" forever,
// so the turn never ended. The floor follows the quietest recent level; speech is clearly above it.
const SPEECH_OVER_FLOOR_DB = 12 // this far above the room's noise counts as speech
const SPEECH_MIN_DB = -50 // and never quieter than this, so a silent room does not hear breathing
const FLOOR_RISE = 0.01 // how fast the floor follows a room that gets louder (per 100 ms)
const MIN_SPEECH_MS = 300 // must talk this long before silence can end the turn
const SILENCE_MS = 800 // continuous silence that ends the turn
const NO_SPEECH_MS = 12_000 // give up listening if nothing is said

// Speech only: 16 kHz mono AAC is what Whisper uses anyway and a tenth of HIGH_QUALITY's upload.
const VOICE_RECORDING = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 16_000,
  numberOfChannels: 1,
  bitRate: 32_000,
  isMeteringEnabled: true,
}

type Vad = { start: number; firstVoice: number; lastVoice: number; floor: number }

export default function Call() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const compact = height - insets.top - insets.bottom < 700
  const reduced = useReducedMotion()
  const wallet = useSeekerWallet()
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const ids = heldIds(portfolio)
  // Warm today's brief and news for these assets while Otto greets, so the first answer does not wait to build them.
  const idsKey = ids.join(',')
  useEffect(() => {
    if (usingSamples()) return
    const q = idsKey ? `?ids=${idsKey}` : ''
    api(`/v1/brief${q}`).catch(() => {})
    api(`/v1/digest${q}`).catch(() => {})
  }, [idsKey])
  const { data: deviceVoice } = useVoice()
  const radio = useRadioVoice()
  const recorder = useAudioRecorder(VOICE_RECORDING)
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
    vad: { start: 0, firstVoice: 0, lastVoice: 0, floor: -160 } as Vad,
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
      s.vad = { start: now, firstVoice: 0, lastVoice: 0, floor: s.vad.floor > -160 ? s.vad.floor : 0 }
      s.listening = true
      go('listening')
      s.poll = setInterval(() => {
        const t = Date.now()
        const v = s.vad
        const m = recorder.getStatus().metering ?? -160
        // Drop to any quieter level at once, rise slowly: the floor tracks the room between words.
        v.floor = m < v.floor ? m : v.floor + (m - v.floor) * FLOOR_RISE
        if (m > Math.max(SPEECH_MIN_DB, v.floor + SPEECH_OVER_FLOOR_DB)) {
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
  const showSuggestions = turns.length <= 1 && !showCaptions
  const caption = thinking ? heard : lastOtto
  const status =
    muted && phase === 'idle'
      ? 'Muted'
      : phase === 'listening'
        ? 'Listening…'
        : thinking
          ? 'Otto is thinking…'
          : phase === 'speaking'
            ? 'Otto is talking. Tap to interrupt'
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
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, compact ? 16 : 24) }]}
      >
        <View style={styles.header}>
          <IconButton icon={X} label="Close" onPress={hangUp} bg={C.fill} />
          <View style={styles.centered}>
            <T v="bodyB" style={styles.buttonText}>
              Otto
            </T>
            <T v="caption" color={C.muted} style={styles.timer}>{`${mm}:${ss}`}</T>
          </View>
          <View style={{ width: 44 }} />
        </View>

        <PressFeedback
          onPress={onOrb}
          disabled={thinking}
          accessibilityRole="button"
          accessibilityLabel={orbLabel}
          style={[styles.orbButton, compact && { marginTop: 16 }]}
        >
          <Animated.View pointerEvents="none" style={[styles.ring, ringStyle]} />
          <View style={styles.orb}>
            <OttoArt pose="listen" size={ORB_SIZE} />
          </View>
        </PressFeedback>

        <View style={styles.statusBlock}>
          {!!caption && (
            <T
              v="h1"
              numberOfLines={5}
              textBreakStrategy="balanced"
              color={thinking ? C.muted : C.text}
              style={styles.title}
            >
              {caption === GREETING ? caption : `“${caption}”`}
            </T>
          )}
          <T color={C.muted} style={styles.status}>
            {status}
          </T>
          {!!note && note !== status && (
            <T v="caption" color={C.muted} style={styles.status}>
              {note}
            </T>
          )}
        </View>

        {showSuggestions && (
          <View style={[styles.suggestions, compact && { marginTop: 24 }]}>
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
                style={styles.suggestion}
              >
                <T v="bodyB" color={C.label} style={styles.buttonText}>
                  {q}
                </T>
              </PressFeedback>
            ))}
          </View>
        )}

        {showCaptions && (
          <View style={[styles.transcript, { maxHeight: compact ? 156 : 208 }]}>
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
                  style={[styles.bubble, t.role === 'user' ? styles.userBubble : styles.ottoBubble]}
                >
                  <T>{t.text}</T>
                </Animated.View>
              ))}
            </ScrollView>
          </View>
        )}

        {!showSuggestions && <View style={styles.spacer} />}
        <View style={[styles.controls, compact && { marginTop: 24 }]}>
          <IconButton
            icon={muted ? MicOff : Mic}
            onPress={onMute}
            label={muted ? 'Unmute microphone' : 'Mute microphone'}
            size={64}
            bg={C.fill}
            color={muted ? C.muted : C.text}
          />
          <IconButton icon={PhoneOff} onPress={hangUp} label="End call" size={64} bg={C.down} color={C.onPrimary} />
          <IconButton
            icon={MessageSquareText}
            onPress={() => setShowCaptions((v) => !v)}
            label={showCaptions ? 'Hide transcript' : 'Show transcript'}
            size={64}
            bg={C.fill}
            color={showCaptions ? C.muted : C.text}
          />
        </View>
        <View style={[styles.footer, compact && { marginTop: 24 }]}>
          <T v="caption" color={C.muted} style={styles.status}>
            Otto shares the news, never advice.
          </T>
          {!usingSamples() && <CoinGeckoBadge caption="Data by" height={16} />}
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  header: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centered: {
    alignItems: 'center',
  },
  timer: {
    fontVariant: ['tabular-nums'],
  },
  orbButton: {
    alignSelf: 'center',
    marginTop: 28,
  },
  ring: {
    ...StyleSheet.absoluteFill,
    borderRadius: ORB_SIZE / 2,
    borderWidth: 1.5,
    borderColor: C.fill,
  },
  orb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: C.sky,
    overflow: 'hidden',
  },
  statusBlock: {
    alignItems: 'center',
    gap: 8,
    marginTop: 24,
    marginHorizontal: 8,
  },
  title: {
    textAlign: 'center',
    fontSize: 26,
    lineHeight: 34,
    includeFontPadding: false,
  },
  status: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    includeFontPadding: false,
  },
  suggestions: {
    alignItems: 'center',
    gap: 8,
    marginTop: 36,
  },
  suggestion: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 24,
    paddingHorizontal: 24,
    backgroundColor: C.fill,
  },
  buttonText: {
    fontSize: 16,
    lineHeight: 24,
    includeFontPadding: false,
    textAlign: 'center',
  },
  transcript: {
    marginTop: 16,
    borderRadius: 24,
    backgroundColor: C.group,
    padding: 12,
  },
  bubble: {
    maxWidth: '90%',
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: C.fill,
  },
  ottoBubble: {
    alignSelf: 'flex-start',
    backgroundColor: C.bg,
  },
  spacer: {
    flex: 1,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    marginTop: 48,
  },
  footer: {
    marginTop: 40,
  },
})
