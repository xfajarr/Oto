import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Defs, G, Use } from 'react-native-svg'
import { Enter } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { usingSamples } from '@/lib/api'

const CARD_HEIGHT = 232
const WAVE_SPACING = 36
const WAVE_ROWS = [176, 186, 196, 206, 216, 226, 236, 246]

function Seigaiha({ width }: { width: number }) {
  const columns = Math.ceil(width / WAVE_SPACING) + 1
  return (
    <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
      <Svg width={width} height={CARD_HEIGHT}>
        <Defs>
          <G id="wave" fill={C.primary} stroke={C.darkLine} strokeWidth={1.4}>
            <Circle r={18} />
            <Circle r={12} />
            <Circle r={6} />
          </G>
        </Defs>
        <Circle cx={width - 66} cy={164} r={24} fill={C.accent} />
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

  return (
    <Enter>
      <View style={styles.card} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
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
          <Text style={styles.change}>{`${changeUsd >= 0 ? '+' : '−'}$${Math.abs(changeUsd).toFixed(2)} today`}</Text>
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
      </View>
    </Enter>
  )
}

const styles = StyleSheet.create({
  card: {
    height: CARD_HEIGHT,
    borderRadius: 32,
    backgroundColor: C.primary,
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 16,
    gap: 4,
  },
  label: {
    color: C.darkMuted,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
  },
  balance: {
    color: C.onPrimary,
    fontFamily: F.black,
    fontSize: 46,
    lineHeight: 53,
    fontVariant: ['tabular-nums'],
    maxWidth: '100%',
  },
  change: {
    color: C.darkMuted,
    fontFamily: F.bold,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  hint: {
    color: C.darkMuted,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
})
