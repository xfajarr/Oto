// Dev-only: compare installed TTS voices on the current brief.
import * as Speech from 'expo-speech'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Button } from '@/components/Button'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { Attribution, Enter, IconButton, Label, Screen, Segmented, T } from '@/components/ui'
import { C } from '@/constants/theme'
import { useBrief } from '@/lib/api'
import { chunkText, rankVoices, setStoredVoice, SPEECH_DEFAULTS, useVoice } from '@/lib/voice'

const RATES = [0.85, 0.95, 1.0].map((r) => ({ key: String(r), label: r.toFixed(2) }))
const PITCHES = [0.95, 1.0, 1.05].map((r) => ({ key: String(r), label: r.toFixed(2) }))

export default function VoiceLab() {
  const router = useRouter()
  const qc = useQueryClient()
  const { data: brief } = useBrief([])
  const { data: chosen } = useVoice()
  const [voices, setVoices] = useState<ReturnType<typeof rankVoices<Speech.Voice>>>([])
  const [sel, setSel] = useState<string | undefined>()
  const [rate, setRate] = useState(String(SPEECH_DEFAULTS.rate))
  const [pitch, setPitch] = useState(String(SPEECH_DEFAULTS.pitch))
  const script = (brief?.segments ?? []).flatMap((s) => s.lines).join(' ')

  useEffect(() => {
    Speech.getAvailableVoicesAsync().then((v) => setVoices(rankVoices(v)))
    return () => {
      Speech.stop()
    }
  }, [])

  const speak = (id: string) => {
    setSel(id)
    Speech.stop()
    for (const chunk of chunkText(script || 'Good morning. This is a voice test.'))
      Speech.speak(chunk, { language: 'en-US', voice: id, rate: Number(rate), pitch: Number(pitch) })
  }

  return (
    <Screen contentContainerStyle={{ paddingTop: 0, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon={ChevronLeft} label="Back" onPress={() => router.back()} />
        <T v="h1">Voice lab</T>
      </View>
      <Button label="Radio voice picker" variant="secondary" small onPress={() => router.push('/voices')} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: C.group,
          borderRadius: 20,
          padding: 16,
        }}
      >
        <OttoArt pose="listen" size={56} accessible={false} />
        <T v="caption" color={C.muted} style={{ flex: 1 }}>
          Tap a voice to read the current brief ({script.length} characters). Best voices first.
        </T>
      </View>
      <View style={{ gap: 8 }}>
        <Label>Rate</Label>
        <Segmented options={RATES} value={rate} onChange={setRate} />
        <Label>Pitch</Label>
        <Segmented options={PITCHES} value={pitch} onChange={setPitch} />
        <Button label="Stop" variant="danger" small onPress={() => Speech.stop()} />
      </View>
      <View style={{ gap: 12 }}>
        {voices.map((v, i) => (
          <Enter key={v.identifier} i={i}>
            <View
              style={{
                borderRadius: 24,
                padding: 16,
                gap: 8,
                backgroundColor: C.group,
                borderWidth: 1,
                borderColor: sel === v.identifier ? C.text : C.fill,
              }}
            >
              <PressFeedback
                onPress={() => speak(v.identifier)}
                accessibilityRole="button"
                style={{ minHeight: 44, gap: 4 }}
              >
                <T v="bodyB">{v.name}</T>
                <T v="caption" color={C.muted} selectable>
                  {v.identifier}
                </T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <T v="captionB">{v.language}</T>
                  <T v="captionB" color={v.quality === 'Enhanced' ? C.up : C.muted}>
                    {v.quality}
                  </T>
                  {chosen === v.identifier && (
                    <T v="captionB" color={C.primary}>
                      In use
                    </T>
                  )}
                </View>
              </PressFeedback>
              {sel === v.identifier && (
                <Button
                  label="Use this voice"
                  small
                  onPress={async () => {
                    await setStoredVoice(v.identifier)
                    qc.invalidateQueries({ queryKey: ['voice'] })
                  }}
                />
              )}
            </View>
          </Enter>
        ))}
        {voices.length === 0 && <T color={C.muted}>No English voices found on this device.</T>}
      </View>
      {!!script && <Attribution caption="Data provided by" />}
    </Screen>
  )
}
