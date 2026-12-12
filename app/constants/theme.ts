const white = '#FFFFFF'
const ink = '#1E1E1E'
const muted = '#6B6B70'
const label = '#48484C'
const fill = '#F0F0F0'
const group = '#F7F7F7'
const up = '#23802B'

export const C = {
  bg: white,
  text: ink,
  muted,
  label,
  fill,
  group,
  sky: '#7FBFF0',
  up,
  down: '#CF3A3A',
  primary: ink,
  onPrimary: white,
  card: white,
  surface: group,
  surfaceSky: fill,
  surfaceSkyLight: group,
  surfaceSkyWash: group,
  surfaceSkySoft: fill,
  borderSky: fill,
  onSky: label,
  tertiary: muted,
  accent: ink,
  softAccent: fill,
  upBg: fill,
  onUpBg: up,
  downBg: fill,
  onDownBg: '#A82A1C',
  chip: fill,
  darkBg: ink,
  darkSurface: '#343437',
  darkLine: '#626267',
  darkText: white,
  darkMuted: '#D1D1D4',
  darkAccent: fill,
}

export const SKY_SHADOW = '0 6px 18px rgba(30, 30, 30, 0.1)'

export const SORA_CARD = {
  backgroundColor: C.group,
} as const

const nunitoExtraBold = 'Nunito_800ExtraBold'

export const F = {
  head: nunitoExtraBold,
  headBold: nunitoExtraBold,
  body: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  black: nunitoExtraBold,
}

export const KIND_TILE = {
  stock: { bg: '#DDF5E9', fg: C.up },
  etf: { bg: '#E3E8FF', fg: '#2A3B8F' },
  gold: { bg: '#FFF1CC', fg: '#7A5300' },
  bond: { bg: '#EDE3FF', fg: '#4B2A8F' },
} as const
