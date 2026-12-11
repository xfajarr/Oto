import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, G, Use } from 'react-native-svg'
import { SkyCard } from '@/components/SkyCard'
import { Enter } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { usingSamples } from '@/lib/api'

export const BALANCE_CARD_HEIGHT = 216
const WAVE_SPACING = 36
const WAVE_ROWS = [166, 176, 186, 196, 206, 216, 226, 236]

function Seigaiha({ width }: { width: number }) {
  const columns = Math.ceil(width / WAVE_SPACING) + 2
  return (
    <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
      <Svg width={width} height={BALANCE_CARD_HEIGHT}>
        <Defs>
          <G id="wave" fill={C.surfaceSky} stroke={C.skyLine} strokeWidth={1.4}>
            <Circle r={18} />
            <Circle r={12} />
            <Circle r={6} />
          </G>
        </Defs>
        <Circle cx={width - 62} cy={152} r={24} fill={C.accent} />
        {WAVE_ROWS.map((y, row) =>
          Array.from({ length: columns }, (_, column) => {
            const x = column * WAVE_SPACING - (row % 2 === 0 ? WAVE_SPACING / 2 : 0)
            return <Use key={`${x},${y}`} href="#wave" x={x} y={y} />
          }),
        )}
      </Svg>
    </View>
  )
}

export function BalanceCard({
  connected,
  total,
  changeUsd,
  hasHoldings,
}: {
  connected: boolean
  total: number
  changeUsd: number
  hasHoldings: boolean
}) {
  const [width, setWidth] = useState(0)
  const balance = '$' + total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const showChange = connected && Math.abs(changeUsd) >= 0.005
  const up = changeUsd >= 0

  return (
    <Enter>
      <SkyCard style={styles.card} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && <Seigaiha width={width} />}
        <Text style={styles.label}>Your stocks</Text>
        <Text
          accessibilityLabel={`Balance ${total.toFixed(2)} dollars`}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.balance}
        >
          {balance}
        </Text>
        {showChange && (
          <View style={styles.pill}>
            <Text style={[styles.change, { color: up ? C.onUpBg : C.onDownBg }]}>
              {`${up ? '+' : '−'}$${Math.abs(changeUsd).toFixed(2)} today`}
            </Text>
          </View>
        )}
        {!hasHoldings && (
          <Text style={styles.hint}>
            {usingSamples()
              ? 'Balances need the live server.'
              : connected
                ? 'Add USDC, then pick your first stock.'
                : 'Connect a wallet to see your assets.'}
          </Text>
        )}
      </SkyCard>
    </Enter>
  )
}

const styles = StyleSheet.create({
  card: {
    height: BALANCE_CARD_HEIGHT,
    paddingTop: 26,
    paddingHorizontal: 24,
  },
  label: {
    color: C.onSky,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
  },
  balance: {
    color: C.primary,
    fontFamily: F.black,
    fontSize: 46,
    lineHeight: 53,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  pill: {
    alignSelf: 'flex-start',
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    marginTop: 6,
  },
  change: {
    fontFamily: F.bold,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  hint: {
    color: C.onSky,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
})
