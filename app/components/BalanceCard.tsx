import * as Haptics from 'expo-haptics'
import { ArrowDownToLine, Plus, Wallet, type LucideIcon } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Otter } from '@/components/Otter'
import { Logo, T } from '@/components/ui'
import { C, F } from '@/constants/theme'
import type { Asset } from '@/lib/api'

/**
 * Strip action: a pill on the dark strip with a round icon chip. Pressing sinks it 2px and brightens it.
 * `primary` gets the sky chip so the main action (Buy) reads first.
 */
function Action({
  icon: Ic,
  label,
  onPress,
  primary,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  primary?: boolean
}) {
  const y = useSharedValue(0)
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        y.set(withTiming(2, { duration: 80 }))
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      }}
      onPressOut={() => y.set(withTiming(0, { duration: 80 }))}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flex: 1 }}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            {
              height: 52,
              borderRadius: 18,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              backgroundColor: pressed ? '#24364F' : C.darkSurface,
            },
            face,
          ]}
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: primary ? C.primary : 'rgba(255,255,255,0.12)',
            }}
          >
            <Ic size={16} color={primary ? C.onPrimary : '#FFFFFF'} strokeWidth={2.5} />
          </View>
          <Text style={{ fontFamily: F.black, fontSize: 16, color: '#FFFFFF' }}>{label}</Text>
        </Animated.View>
      )}
    </Pressable>
  )
}

/** Dark frame, sky top panel (logos, big balance, change), dark action strip. */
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
  const shown = logos.slice(0, 4)
  const more = logos.length - shown.length
  const ink = connected ? '#0F2A40' : 'rgba(15,42,64,0.45)'
  const up = changeUsd >= 0
  return (
    <View style={{ backgroundColor: C.darkBg, borderRadius: 28, padding: 6 }}>
      <View style={{ backgroundColor: C.primary, borderRadius: 22, padding: 20, gap: 8, overflow: 'hidden' }}>
        {/* ponytail: Otto peeks in when the card has nothing else to show */}
        {shown.length === 0 && (
          <View style={{ position: 'absolute', right: 6, bottom: -18 }} pointerEvents="none">
            <Otter size={112} mood={connected ? 'happy' : 'default'} />
          </View>
        )}
        <T v="captionB" color="rgba(15,42,64,0.6)">
          Total balance
        </T>
        {shown.length > 0 && (
          <View style={{ height: 32, flexDirection: 'row', alignItems: 'center' }}>
            {shown.map((a, i) => (
              <View
                key={a.id}
                style={{
                  marginLeft: i ? -8 : 0,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: '#FFFFFF',
                  backgroundColor: '#FFFFFF',
                }}
              >
                <Logo asset={a} size={28} />
              </View>
            ))}
            {more > 0 && (
              <View
                style={{
                  marginLeft: -8,
                  height: 32,
                  minWidth: 32,
                  paddingHorizontal: 6,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: '#FFFFFF',
                  backgroundColor: C.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T v="captionB" color="#7A5300">{`+${more}`}</T>
              </View>
            )}
          </View>
        )}
        <View
          accessible
          accessibilityLabel={`Balance ${total.toFixed(2)} dollars`}
          style={{ flexDirection: 'row', alignItems: 'baseline' }}
        >
          <Text style={{ fontFamily: F.head, fontSize: 44, lineHeight: 52, color: ink }}>
            {'$' + Number(dollars).toLocaleString('en-US')}
          </Text>
          <Text style={{ fontFamily: F.head, fontSize: 24, lineHeight: 30, color: ink }}>{'.' + cents}</Text>
        </View>
        {shown.length === 0 && (
          <T v="caption" color="rgba(15,42,64,0.7)" style={{ maxWidth: '62%' }}>
            {connected ? 'Add USDC, then pick your first stock.' : 'Connect a wallet to see your assets.'}
          </T>
        )}
        {connected && Math.abs(changeUsd) >= 0.005 && (
          <View
            style={{
              alignSelf: 'flex-start',
              borderRadius: 18,
              height: 32,
              paddingHorizontal: 12,
              justifyContent: 'center',
              backgroundColor: up ? C.upBg : C.downBg,
            }}
          >
            <T v="captionB" color={up ? C.up : C.down}>
              {`${up ? '+' : '−'} $${Math.abs(changeUsd).toFixed(2)} today`}
            </T>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, padding: 4, paddingTop: 8 }}>
        {connected ? (
          <>
            <Action icon={Plus} label="Buy" onPress={onBuy} primary />
            <Action icon={ArrowDownToLine} label="Add funds" onPress={onReceive} />
          </>
        ) : (
          <Action icon={Wallet} label="Connect wallet" onPress={onConnect} primary />
        )}
      </View>
    </View>
  )
}
