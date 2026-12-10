import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import * as Speech from 'expo-speech'
import { Mic, MicOff, MessageSquareText, PhoneOff } from 'lucide-react-native'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import Animated, { FadeInUp, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { Otter } from '@/components/Otter'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { T } from '@/components/ui'
import { C, F } from '@/constants/theme'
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
const ORB = 150
const BTN = 64

type Vad = { start: number; firstVoice: number; lastVoice: number }

export default function Call() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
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

  const tap = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})

  const onOrb = () => {
    tap()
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
    tap()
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

  // Glow follows the mic level while listening; steady bright while Otto talks; dim when idle or muted.
  const glow = useSharedValue(0.35)
  const level = Math.max(0, Math.min(1, ((recState.metering ?? -160) + 60) / 45))
  const glowTarget =
    muted && phase === 'idle'
      ? 0.2
      : phase === 'listening'
        ? 0.4 + 0.6 * level
        : phase === 'speaking'
          ? 1
          : phase === 'thinking'
            ? 0.6
            : 0.35
  useEffect(() => {
    glow.set(withTiming(glowTarget, { duration: phase === 'listening' ? 120 : 300 }))
  }, [glow, glowTarget, phase])
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.get() }))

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

  const round = (bg: string) => ({
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: bg,
  })
  const glass = 'rgba(255,255,255,0.18)'

  return (
    <View style={{ flex: 1, backgroundColor: C.darkBg }}>
      <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
        <Defs>
          <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#9CCBF2" />
            <Stop offset="0.5" stopColor="#4F9AD6" />
            <Stop offset="1" stopColor="#0F1A2B" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bg)" />
      </Svg>

      <View style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingHorizontal: 20 }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 17, color: '#FFFFFF' }}>Otto</Text>
          <Text style={{ fontFamily: F.body, fontSize: 14, color: 'rgba(255,255,255,0.7)' }}>{`${mm}:${ss}`}</Text>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, paddingHorizontal: 8 }}>
          {!!caption && (
            <Text
              numberOfLines={5}
              style={{
                fontFamily: F.head,
                fontSize: 26,
                lineHeight: 34,
                textAlign: 'center',
                color: thinking ? 'rgba(255,255,255,0.65)' : '#FFFFFF',
              }}
            >
              {`“${caption}”`}
            </Text>
          )}
          <Text style={{ fontFamily: F.bold, fontSize: 14, color: 'rgba(255,255,255,0.8)', textAlign: 'center' }}>
            {status}
          </Text>
          {!!note && (
            <Text style={{ fontFamily: F.body, fontSize: 13, color: C.accent, textAlign: 'center' }}>{note}</Text>
          )}
        </View>

        <View style={{ alignItems: 'center', marginBottom: 12 }}>
          <Pressable
            onPress={onOrb}
            disabled={thinking}
            accessibilityRole="button"
            accessibilityLabel={orbLabel}
            style={{ width: ORB + 70, height: ORB + 70, alignItems: 'center', justifyContent: 'center' }}
          >
            <Animated.View style={[{ position: 'absolute', width: ORB + 70, height: ORB + 70 }, glowStyle]}>
              <Svg width={ORB + 70} height={ORB + 70}>
                <Defs>
                  <RadialGradient id="orb" cx="50%" cy="50%" r="50%">
                    <Stop offset="0" stopColor="#BFE3FF" stopOpacity="1" />
                    <Stop offset="0.5" stopColor="#4F9AD6" stopOpacity="0.9" />
                    <Stop offset="1" stopColor="#4F9AD6" stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Circle cx={(ORB + 70) / 2} cy={(ORB + 70) / 2} r={(ORB + 70) / 2} fill="url(#orb)" />
              </Svg>
            </Animated.View>
            <Otter
              size={70}
              phones
              mood={phase === 'speaking' ? 'talk' : phase === 'listening' ? 'happy' : 'default'}
            />
          </Pressable>
        </View>

        {turns.length <= 1 && !showCaptions && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginBottom: 16 }}>
            {SUGGESTIONS.map((q) => (
              <Pressable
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
                style={({ pressed }) => ({
                  height: 34,
                  justifyContent: 'center',
                  borderRadius: 17,
                  paddingHorizontal: 12,
                  backgroundColor: pressed ? 'rgba(255,255,255,0.3)' : glass,
                })}
              >
                <T v="captionB" color="#FFFFFF">
                  {q}
                </T>
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }}>
          <Pressable
            onPress={onMute}
            accessibilityRole="button"
            accessibilityLabel={muted ? 'Unmute microphone' : 'Mute microphone'}
            style={round(muted ? 'rgba(255,255,255,0.45)' : glass)}
          >
            {muted ? <MicOff size={26} color="#FFFFFF" /> : <Mic size={26} color="#FFFFFF" />}
          </Pressable>
          <Pressable onPress={hangUp} accessibilityRole="button" accessibilityLabel="End call" style={round('#E5534B')}>
            <PhoneOff size={26} color="#FFFFFF" />
          </Pressable>
          <Pressable
            onPress={() => setShowCaptions((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={showCaptions ? 'Hide captions' : 'Show captions'}
            style={round(showCaptions ? 'rgba(255,255,255,0.45)' : glass)}
          >
            <MessageSquareText size={26} color="#FFFFFF" />
          </Pressable>
        </View>
        <Text
          style={{
            fontFamily: F.body,
            fontSize: 12,
            color: 'rgba(255,255,255,0.6)',
            textAlign: 'center',
            marginTop: 12,
          }}
        >
          Otto shares the news, never advice.
        </Text>
      </View>

      {showCaptions && (
        <View
          style={{
            position: 'absolute',
            left: 12,
            right: 12,
            bottom: insets.bottom + 12 + BTN + 12 + 20 + 12,
            maxHeight: '55%',
            borderRadius: 24,
            backgroundColor: 'rgba(15,26,43,0.88)',
            padding: 12,
          }}
        >
          <ScrollView
            ref={scroll}
            contentContainerStyle={{ gap: 8 }}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          >
            {turns.map((t, i) => (
              <Animated.View
                key={i}
                entering={FadeInUp.duration(200)}
                style={{
                  alignSelf: t.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '85%',
                  backgroundColor: t.role === 'user' ? C.primary : C.darkSurface,
                  borderRadius: 20,
                  borderBottomRightRadius: t.role === 'user' ? 6 : 20,
                  borderBottomLeftRadius: t.role === 'user' ? 20 : 6,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                }}
              >
                <T v="body" color={t.role === 'user' ? C.onPrimary : '#FFFFFF'}>
                  {t.text}
                </T>
              </Animated.View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  )
}
