import { StyleSheet, Text, View } from 'react-native'
import { OttoArt } from '@/components/OttoArt'
import { Enter } from '@/components/ui'
import { C, F } from '@/constants/theme'

export const BALANCE_CARD_HEIGHT = 240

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
  const balance = '$' + total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const previous = total - changeUsd
  const changePct = previous > 0 ? (changeUsd / previous) * 100 : 0
  const sign = Math.abs(changeUsd) >= 0.005 ? (changeUsd < 0 ? '−' : '+') : ''
  const today = Number.isFinite(changeUsd)
    ? `${sign}$${Math.abs(changeUsd).toFixed(2)} (${sign}${Math.abs(changePct).toFixed(1)}%) today`
    : '— today'
  const listening = connected && total !== 0 && hasHoldings

  return (
    <Enter>
      <View style={styles.card}>
        <OttoArt
          pose={listening ? 'listen' : 'sleep'}
          size={listening ? 176 : 200}
          style={[styles.otto, listening ? styles.listening : styles.sleeping]}
        />
        <Text
          accessibilityLabel={`Balance ${total.toFixed(2)} dollars`}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.balance}
        >
          {balance}
        </Text>
        <Text style={styles.subtitle}>{connected ? today : 'Connect a wallet to see your stocks'}</Text>
      </View>
    </Enter>
  )
}

const styles = StyleSheet.create({
  card: {
    height: BALANCE_CARD_HEIGHT,
    borderRadius: 40,
    backgroundColor: C.sky,
    paddingTop: 40,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  balance: {
    color: C.onPrimary,
    fontFamily: F.black,
    fontSize: 48,
    lineHeight: 56,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    includeFontPadding: false,
  },
  subtitle: {
    color: C.onPrimary,
    fontFamily: F.bold,
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    includeFontPadding: false,
    marginTop: 4,
  },
  otto: {
    position: 'absolute',
    left: 8,
  },
  // The PNGs have transparent margins around the poses.
  listening: { bottom: -56 },
  sleeping: { bottom: -45 },
})
