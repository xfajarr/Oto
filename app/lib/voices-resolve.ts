export const DEVICE_VOICE = 'device'

export interface RadioVoice {
  id: string
  label: string
  provider: string
  description: string
  available: boolean
}
export interface VoicesResponse {
  voices: RadioVoice[]
  defaultId: string
}

/** Stored choice if still valid, else the server default if available, else on-device. */
export function resolveVoiceId(stored: string | null, data?: VoicesResponse): string {
  const ok = (id?: string | null) =>
    !!id && (id === DEVICE_VOICE || !!data?.voices.find((v) => v.id === id && v.available))
  if (ok(stored)) return stored!
  if (ok(data?.defaultId)) return data!.defaultId
  return DEVICE_VOICE
}
