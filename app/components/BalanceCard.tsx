import { ArrowDownToLine, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react-native'
import { Text, View } from 'react-native'
import { Button } from '@/components/Button'
import { Otter } from '@/components/Otter'
import { I, Logo, T } from '@/components/ui'
import { C, F } from '@/constants/theme'
import type { Asset } from '@/lib/api'

const INK = '#0F2A40'
const INK_SOFT = 'rgba(15,42,64,0.62)'

/**
 * Home balance: one calm sky card with Kabarin's 3D lip.
 * Amount first, a 24h change pill when there is one, and the two actions inside the card.
 * Otto peeks in only when there is nothing to show yet; holders see their asset logos instead.
 */
export function BalanceCard({
  connected,
  total,
  changeUsd,
  logos,
  onBuy,
  onReceive,
  onConnect,
}: {
  connected: boolean
  total: number
  changeUsd: number
  logos: Asset[]
  onBuy: () => void
  onReceive: () => void
  onConnect: () => void
}) {
  const [dollars, cents] = total.toFixed(2).split('.')
  const empty = logos.length === 0
  const shown = logos.slice(0, 3)
  const more = logos.length - shown.length
  const up = changeUsd >= 0
  const hasChange = connected && Math.abs(changeUsd) >= 0.005

  return (
    <View
      style={{
        backgroundColor: C.primary,
        borderRadius: 28,
        borderBottomWidth: 5,
        borderColor: '#4F9AD6',
        padding: 20,
        gap: 16,
        overflow: 'hidden',
      }}
    >
      {empty && (
        <View pointerEvents="none" style={{ position: 'absolute', right: -6, top: 18 }}>
          <Otter size={104} mood={connected ? 'happy' : 'default'} />
        </View>
      )}

      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
          <T v="captionB" color={INK_SOFT} numberOfLines={1} style={{ flex: 1 }}>
            Total balance
          </T>
          {!empty && (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {shown.map((a, i) => (
                <View
                  key={a.id}
                  style={{ marginLeft: i ? -8 : 0, borderRadius: 14, borderWidth: 2, borderColor: C.primary }}
                >
                  <Logo asset={a} size={24} />
                </View>
              ))}
              {more > 0 && (
                <T v="captionB" color={INK_SOFT} style={{ marginLeft: 6 }}>
                  {`+${more}`}
                </T>
              )}
            </View>
          )}
        </View>

        <View
          accessible
          accessibilityLabel={`Total balance ${total.toFixed(2)} dollars`}
          style={{ flexDirection: 'row', alignItems: 'baseline' }}
        >
          <Text style={{ fontFamily: F.headBold, fontSize: 44, lineHeight: 52, color: connected ? INK : INK_SOFT }}>
            {'$' + Number(dollars).toLocaleString('en-US')}
          </Text>
          <Text style={{ fontFamily: F.head, fontSize: 24, lineHeight: 30, color: INK_SOFT }}>{'.' + cents}</Text>
        </View>

        {hasChange ? (
          <View
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              height: 28,
              paddingHorizontal: 10,
              borderRadius: 14,
              backgroundColor: up ? C.upBg : C.downBg,
            }}
          >
            <I icon={up ? TrendingUp : TrendingDown} size={14} color={up ? C.up : C.down} />
            <T v="captionB" color={up ? C.up : C.down}>
              {`${up ? '+' : '−'}$${Math.abs(changeUsd).toFixed(2)} in 24h`}
            </T>
          </View>
        ) : (
          <T v="caption" color={INK_SOFT} style={{ maxWidth: '62%' }}>
            {!connected
              ? 'Connect your wallet to see your balance.'
              : empty
                ? 'Add USDC, then pick your first stock.'
                : 'No change in the last 24h.'}
          </T>
        )}
      </View>

      {connected ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Buy" icon={Plus} variant="dark" onPress={onBuy} style={{ flex: 1 }} />
          <Button label="Add funds" icon={ArrowDownToLine} variant="secondary" onPress={onReceive} style={{ flex: 1 }} />
        </View>
      ) : (
        <Button label="Connect wallet" icon={Wallet} variant="dark" onPress={onConnect} />
      )}
    </View>
  )
}
