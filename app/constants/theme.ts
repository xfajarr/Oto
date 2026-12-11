export const C = {
  bg: '#FFFFFF',
  card: '#FFFFFF',
  surface: '#EEF3FA',
  // The sky tokens hold the brand/jp palette again (blue balance card, white page); the names stay so the
  // sora-home layout works unchanged. Sky values were: #A0D8EF #C9E9F6 #DDF1FA #D4EEF8 #CDE8F4 #E6F5FB.
  surfaceSky: '#1F4FA0',
  surfaceSkyLight: '#1F4FA0',
  surfaceSkyWash: '#FFFFFF',
  surfaceSkySoft: '#EEF3FA',
  border: '#E3EAF4',
  borderSky: '#E3EAF4',
  skyLine: '#4F7CC6',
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
  chip: '#EEF3FA',
  darkBg: '#1F4FA0',
  darkSurface: '#3462B4',
  darkLine: '#4F7CC6',
  darkText: '#FFFFFF',
  darkMuted: '#CADBF3',
  darkAccent: '#A9CDF0',
}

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
