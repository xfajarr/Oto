import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg'

const FUR = '#7A5650'
const DARK = '#5E3F3A'
const FACE = '#FBE8DA'
const INK = '#2A1A16'

type Props = { mood?: 'default' | 'happy' | 'talk'; size?: number; phones?: boolean; rock?: boolean }

// Port of tools/otter_lib.py. Viewbox 200x200.
export function Otter({ mood = 'default', size = 100, phones = false, rock = false }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessible={false}>
      {mood === 'happy' && (
        <>
          <Path d="M24 40l5 10 10 3-10 3-5 10-4-10-10-3 10-3z" fill="#FFE3A3" />
          <Path d="M176 52l4 8 8 2-8 3-4 8-3-8-8-3 8-2z" fill="#9CCBF2" />
        </>
      )}
      <Ellipse cx={100} cy={206} rx={72} ry={44} fill={FUR} />
      <Ellipse cx={100} cy={212} rx={40} ry={30} fill={FACE} />
      <Circle cx={52} cy={70} r={18} fill={DARK} />
      <Circle cx={148} cy={70} r={18} fill={DARK} />
      <Path d="M86 50 Q100 30 120 44" fill="none" stroke={FUR} strokeWidth={14} strokeLinecap="round" />
      <Ellipse cx={100} cy={112} rx={74} ry={70} fill={FUR} />
      <Ellipse cx={100} cy={136} rx={58} ry={42} fill={FACE} />
      {mood === 'happy' ? (
        <Path
          d="M64 106 q10 -12 20 0 M116 106 q10 -12 20 0"
          fill="none"
          stroke={INK}
          strokeWidth={6}
          strokeLinecap="round"
        />
      ) : (
        <>
          <Ellipse cx={74} cy={104} rx={9} ry={12} fill={INK} />
          <Circle cx={77} cy={99} r={3.5} fill="#FFFFFF" />
          <Ellipse cx={126} cy={104} rx={9} ry={12} fill={INK} />
          <Circle cx={129} cy={99} r={3.5} fill="#FFFFFF" />
        </>
      )}
      <Ellipse cx={100} cy={124} rx={12} ry={8} fill={INK} />
      {mood === 'talk' ? (
        <>
          <Ellipse cx={100} cy={142} rx={9} ry={7} fill={INK} />
          <Ellipse cx={100} cy={145} rx={5} ry={3} fill="#FF9EB0" />
        </>
      ) : (
        <Path d="M90 136 q10 8 20 0" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      )}
      <Path
        d="M56 132 h-22 M58 142 h-20 M144 132 h22 M142 142 h20"
        stroke={DARK}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Ellipse cx={62} cy={124} rx={8} ry={5} fill="#FFB8B0" opacity={0.7} />
      <Ellipse cx={138} cy={124} rx={8} ry={5} fill="#FFB8B0" opacity={0.7} />
      {phones && (
        <>
          <Path
            d="M30 104 Q30 30 100 30 Q170 30 170 104"
            fill="none"
            stroke="#FFE3A3"
            strokeWidth={12}
            strokeLinecap="round"
          />
          <Rect x={16} y={88} width={28} height={44} rx={14} fill="#7CBDF2" />
          <Rect x={156} y={88} width={28} height={44} rx={14} fill="#7CBDF2" />
        </>
      )}
      {rock && (
        <>
          <Ellipse cx={100} cy={184} rx={22} ry={14} fill="#CFE8FB" />
          <Ellipse cx={94} cy={179} rx={7} ry={4} fill="#FFFFFF" opacity={0.9} />
          <Ellipse cx={76} cy={186} rx={14} ry={10} fill={DARK} />
          <Ellipse cx={124} cy={186} rx={14} ry={10} fill={DARK} />
        </>
      )}
    </Svg>
  )
}
