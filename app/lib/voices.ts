import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { DEVICE_VOICE, resolveVoiceId } from './voices-resolve'
import type { VoicesResponse } from './voices-resolve'

export { DEVICE_VOICE } from './voices-resolve'
export type { RadioVoice, VoicesResponse } from './voices-resolve'

const KEY = 'kabarin.radioVoice'
export const PREVIEW_LINE = "Hi, I'm Otto! Good morning. Here's a quick look at your markets today."

export const useVoices = () => useQuery({ queryKey: ['voices'], queryFn: () => api<VoicesResponse>('/v1/voices') })

/** Absolute MP3 URLs, or null when running on bundled samples (no server). */
export const previewUrl = (id: string) => {
  const base = process.env.EXPO_PUBLIC_API_URL
  return base ? `${base.replace(/\/$/, '')}/v1/voices/${encodeURIComponent(id)}/preview` : null
}

/** The Radio voice in effect, plus a setter that persists it. `isLoading` until both sources resolve. */
export function useRadioVoice() {
  const qc = useQueryClient()
  const voices = useVoices()
  const stored = useQuery({
    queryKey: ['radioVoiceStored'],
    queryFn: () => AsyncStorage.getItem(KEY),
    staleTime: Infinity,
  })
  const id = resolveVoiceId(stored.data ?? null, voices.data)
  return {
    id,
    voice: voices.data?.voices.find((v) => v.id === id),
    isLoading: voices.isLoading || stored.isLoading,
    setId: async (next: string) => {
      await AsyncStorage.setItem(KEY, next)
      qc.setQueryData(['radioVoiceStored'], next)
    },
  }
}
