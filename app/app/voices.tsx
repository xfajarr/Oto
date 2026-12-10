import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import * as Speech from 'expo-speech'
import { useRouter } from 'expo-router'
import { Check, ChevronLeft, Play, Square } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Otter } from '@/components/Otter'
import { Bone, Shimmer } from '@/components/Skeleton'
import { Card } from '@/components/ds'
import { Enter, ErrorRow, I, IconButton, Screen, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { SPEECH_DEFAULTS, chooseVoice } from '@/lib/voice'
import { DEVICE_VOICE, PREVIEW_LINE, previewUrl, useRadioVoice, useVoices } from '@/lib/voices'

export default function Voices() {
  const router = useRouter()
  const vq = useVoices()
  const current = useRadioVoice()
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const player = useAudioPlayer(src ? { uri: src } : null)
  const status = useAudioPlayerStatus(player)

  useEffect(() => {
    if (src && status.isLoaded) {
      console.log('[voices] preview loaded, duration', status.duration)
      player.play()
    }
  }, [src, status.isLoaded, status.duration, player])
  const finished = status.didJustFinish
  if (finished && playingId) setPlayingId(null)
  useEffect(
    () => () => {
      Speech.stop()
    },
    [],
  )

  const stop = () => {
    Speech.stop()
    if (src) player.pause()
    setSrc(null)
    setPlayingId(null)
  }
  const preview = async (id: string) => {
    if (playingId === id) return stop()
    stop()
    setPlayingId(id)
    if (id === DEVICE_VOICE) {
      const voice = await chooseVoice()
      Speech.speak(PREVIEW_LINE, {
        language: 'en-US',
        voice,
        rate: SPEECH_DEFAULTS.rate,
        pitch: SPEECH_DEFAULTS.pitch,
        onDone: () => setPlayingId(null),
        onStopped: () => setPlayingId(null),
      })
    } else {
      const url = previewUrl(id)
      setFailed(null)
      try {
        const head = url ? await fetch(url, { method: 'HEAD' }) : null
        if (!url || !head?.ok) throw new Error('preview_unavailable')
        setSrc(url)
      } catch {
        setPlayingId(null)
        setFailed(id)
      }
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
        <T v="h1">Radio voice</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Otter size={48} phones />
        <T v="caption" color={C.muted} style={{ flex: 1 }}>
          Pick who reads your Morning Radio. AI voices are synthetic.
        </T>
      </View>

      {vq.isLoading && (
        <Shimmer>
          <View style={{ gap: 12 }}>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={{
                  height: 76,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: C.border,
                  backgroundColor: C.card,
                  padding: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 8 }}>
                  <Bone w={110} h={16} r={6} />
                  <Bone w="80%" h={12} r={6} />
                </View>
                <Bone w={44} h={44} r={22} />
              </View>
            ))}
          </View>
        </Shimmer>
      )}
      {vq.isError && <ErrorRow message="We couldn't load the voices." onRetry={() => vq.refetch()} />}

      <View style={{ gap: 12 }}>
        {vq.data?.voices.map((v, i) => {
          const selected = current.id === v.id
          const off = !v.available
          return (
            <Enter key={v.id} i={i}>
              <Card
                onPress={off ? undefined : () => current.setId(v.id)}
                accessibilityLabel={`${v.label}${selected ? ', selected' : ''}${off ? ', not available yet' : ''}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  borderColor: selected ? C.primary : C.border,
                  opacity: off ? 0.5 : 1,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T v="bodyB">{v.label}</T>
                    {selected && <I icon={Check} size={18} color="#2A74B8" />}
                  </View>
                  <T v="caption" color={C.muted}>
                    {off ? 'Not available yet' : failed === v.id ? 'Preview unavailable right now' : v.description}
                  </T>
                </View>
                {!off && (
                  <IconButton
                    icon={playingId === v.id ? Square : Play}
                    fill={C.onPrimary}
                    label={playingId === v.id ? `Stop ${v.label} preview` : `Preview ${v.label}`}
                    bg={C.primary}
                    color={C.onPrimary}
                    border={false}
                    onPress={() => preview(v.id)}
                  />
                )}
              </Card>
            </Enter>
          )
        })}
      </View>
    </Screen>
  )
}
