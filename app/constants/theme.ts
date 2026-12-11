export const C = {
  bg: '#FFFFFF',
  card: '#FFFFFF',
  surface: '#EFF8FC',
  surfaceSky: '#A0D8EF',
  surfaceSkyLight: '#C9E9F6',
  surfaceSkyWash: '#DDF1FA',
  surfaceSkySoft: '#D4EEF8',
  borderSky: '#CDE8F4',
  skyLine: '#E6F5FB',
  // App muted is 3.3:1 on sora; this is 5.5:1.
  onSky: '#3A4D6B',
  text: '#13233D',
  muted: '#5F6E85',
  tertiary: '#66738A',
  primary: '#1F4FA0',
  onPrimary: '#FFFFFF',
  accent: '#E0482B',
  softAccent: '#A9CDF0',
  up: '#18865A',
  upBg: '#E9FBF4',
  // up/down fall under 4.5:1 on their own tints.
  onUpBg: '#126B48',
  down: '#D23B2A',
  downBg: '#FDEDE3',
  onDownBg: '#A82A1C',
  chip: '#EFF8FC',
  darkBg: '#1F4FA0',
  darkSurface: '#3462B4',
  darkLine: '#4F7CC6',
  darkText: '#FFFFFF',
  darkMuted: '#CADBF3',
  darkAccent: '#A9CDF0',
}

export const SKY_SHADOW = '0 6px 18px rgba(60, 140, 180, 0.1)'

export const SORA_CARD = {
  backgroundColor: C.surface,
  borderWidth: 1,
  borderColor: C.borderSky,
  boxShadow: SKY_SHADOW,
} as const

export const F = {
  head: 'ZenMaruGothic-Bold',
  headBold: 'ZenMaruGothic-Bold',
  body: 'ZenMaruGothic-Medium',
  bold: 'ZenMaruGothic-Bold',
  black: 'ZenMaruGothic-Black',
}

export const KIND_TILE = {
  stock: { bg: '#DDF5E9', fg: C.up },
  etf: { bg: '#E3E8FF', fg: '#2A3B8F' },
  gold: { bg: '#FFF1CC', fg: '#7A5300' },
  bond: { bg: '#EDE3FF', fg: '#4B2A8F' },
} as const
