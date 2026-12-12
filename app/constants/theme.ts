const white = '#FFFFFF'
const ink = '#1E1E1E'

export const C = {
  bg: white,
  text: ink,
  muted: '#6B6B70',
  label: '#48484C',
  fill: '#F0F0F0',
  group: '#F7F7F7',
  sky: '#7FBFF0',
  up: '#23802B',
  down: '#CF3A3A',
  primary: ink,
  onPrimary: white,
  card: white,
}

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
