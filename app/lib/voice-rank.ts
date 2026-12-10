export const SPEECH_DEFAULTS = { rate: 0.95, pitch: 1.0, pauseMs: 350 }

interface V {
  identifier: string
  name: string
  language: string
  quality: string
}

const LANG_RANK = (l: string) => {
  const x = l.replace('_', '-').toLowerCase()
  if (x === 'en-us') return 0
  if (x === 'en-gb') return 1
  if (x === 'en-au') return 2
  return x.startsWith('en') ? 3 : 9
}

/** English voices only, best first: Enhanced quality, then on-device (no "network" voices), then en-US > en-GB > en-AU. */
export function rankVoices<T extends V>(voices: T[]): T[] {
  const score = (v: T) =>
    (v.quality === 'Enhanced' ? 0 : 100) +
    (/network/i.test(v.identifier + v.name) ? 50 : 0) +
    (/-language$/i.test(v.identifier) ? 10 : 0) + // generic engine placeholder, not a real voice
    LANG_RANK(v.language)
  return voices
    .filter((v) => LANG_RANK(v.language) < 9)
    .sort((a, b) => score(a) - score(b) || a.identifier.localeCompare(b.identifier))
}

/** Split a long script into chunks the TTS engine accepts (Android limit is 4000 chars). */
export function chunkText(text: string, max = 3500) {
  const out: string[] = []
  let cur = ''
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    if ((cur + ' ' + s).length > max && cur) {
      out.push(cur)
      cur = s
    } else cur = cur ? cur + ' ' + s : s
  }
  if (cur) out.push(cur)
  return out
}
