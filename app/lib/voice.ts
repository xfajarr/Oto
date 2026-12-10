import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Speech from 'expo-speech'
import { useQuery } from '@tanstack/react-query'
import { rankVoices } from './voice-rank'

export { chunkText, rankVoices, SPEECH_DEFAULTS } from './voice-rank'

const KEY = 'kabarin.voice'

export const getStoredVoice = () => AsyncStorage.getItem(KEY)
export const setStoredVoice = (id: string | null) => (id ? AsyncStorage.setItem(KEY, id) : AsyncStorage.removeItem(KEY))

/** The user's override if still installed, otherwise the top-ranked English voice (undefined = engine default). */
export async function chooseVoice(): Promise<string | undefined> {
  const [voices, stored] = await Promise.all([Speech.getAvailableVoicesAsync(), getStoredVoice()])
  if (stored && voices.some((v) => v.identifier === stored)) return stored
  return rankVoices(voices)[0]?.identifier
}

export const useVoice = () => useQuery({ queryKey: ['voice'], queryFn: chooseVoice, staleTime: Infinity })
