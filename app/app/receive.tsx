import { Image } from 'expo-image'
import Clipboard from '@react-native-clipboard/clipboard'
import * as Haptics from 'expo-haptics'
import { Check, Copy, Share2, X } from 'lucide-react-native'
import createQrCode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { ScrollView, Share, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path, Rect } from 'react-native-svg'
import { Button } from '@/components/Button'
import { PressFeedback } from '@/components/PressFeedback'
import { Sheet } from '@/components/Sheet'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { IconButton, T } from '@/components/ui'
import { useSkrName } from '@/lib/skr'
import { C, F } from '@/constants/theme'

const QR = 216

/** Soft-square modules, navy eyes with a sky pupil, Otto in the middle (level H tolerates the hole). */
function AddressQR({ value }: { value: string }) {
  const { n, dark } = useMemo(() => {
    const q = createQrCode(0, 'H')
    q.addData(value)
    q.make()
    return { n: q.getModuleCount(), dark: (r: number, c: number) => q.isDark(r, c) }
  }, [value])
  const cell = QR / n
  const eye = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7)
  const hole = Math.ceil(n * 0.26) | 1
  const h0 = (n - hole) / 2
  const inHole = (r: number, c: number) => r >= h0 - 0.5 && r < h0 + hole && c >= h0 - 0.5 && c < h0 + hole
  // One <Path> for all modules: ~1000 separate <Rect>s made the sheet stutter while sliding in.
  const w = cell * 0.84
  const rr = cell * 0.3
  let d = ''
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (dark(r, c) && !eye(r, c) && !inHole(r, c)) {
        const x = c * cell + cell * 0.08
        const y = r * cell + cell * 0.08
        d += `M${x + rr} ${y}h${w - 2 * rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}v${w - 2 * rr}a${rr} ${rr} 0 0 1 ${-rr} ${rr}h${2 * rr - w}a${rr} ${rr} 0 0 1 ${-rr} ${-rr}v${2 * rr - w}a${rr} ${rr} 0 0 1 ${rr} ${-rr}z`
      }
  const eyes = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ].map(([r, c]) => (
    <View key={`${r}-${c}`} style={{ position: 'absolute', top: r * cell, left: c * cell }}>
      <Svg width={cell * 7} height={cell * 7}>
        <Rect
          x={cell / 2}
          y={cell / 2}
          width={cell * 6}
          height={cell * 6}
          rx={cell * 2}
          fill="none"
          stroke={C.text}
          strokeWidth={cell}
        />
        <Rect x={cell * 2} y={cell * 2} width={cell * 3} height={cell * 3} rx={cell} fill={C.primary} />
      </Svg>
    </View>
  ))
  const logo = hole * cell - 6
  return (
    <View style={{ width: QR, height: QR }}>
      <Svg width={QR} height={QR}>
        <Path d={d} fill={C.text} />
      </Svg>
      {eyes}
      <View
        style={{
          position: 'absolute',
          top: (QR - logo) / 2,
          left: (QR - logo) / 2,
          width: logo,
          height: logo,
          borderRadius: logo / 2,
          backgroundColor: C.primary,
          borderWidth: 3,
          borderColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <Image
          source={require('@/assets/brand/otto_head.svg')}
          style={{ width: logo * 0.84, height: logo * 0.84 }}
          accessible={false}
        />
      </View>
    </View>
  )
}

/** Address in groups of 4; first and last groups in ink so people can check them against the sender's screen. */
function GroupedAddress({ address }: { address: string }) {
  const groups = address.match(/.{1,4}/g) ?? []
  return (
    <Text style={{ textAlign: 'center', fontFamily: F.bold, fontSize: 16, lineHeight: 26, letterSpacing: 0.6 }}>
      {groups.map((g, i) => {
        const key = i === 0 || i === groups.length - 1
        return (
          <Text key={i} style={{ color: key ? C.text : C.muted, fontFamily: F.bold }}>
            {g + (i < groups.length - 1 ? '  ' : '')}
          </Text>
        )
      })}
    </Text>
  )
}

export default function Receive() {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const wallet = useSeekerWallet()
  const address = wallet.account?.address ?? ''
  const { data: skrName } = useSkrName(address || undefined)
  const [copied, setCopied] = useState(false)

  const copy = () => {
    Clipboard.setString(address)
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <Sheet>
      {(close) => (
        <ScrollView
          bounces={false}
          style={{
            backgroundColor: C.bg,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            maxHeight: height - insets.top,
          }}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16),
            gap: 16,
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T v="h2">Add funds</T>
              <T v="caption" color={C.muted}>
                USDC and tokenized stocks land here
              </T>
            </View>
            <IconButton icon={X} label="Close" bg={C.surface} border={false} onPress={close} />
          </View>

          {address ? (
            <>
              <View
                style={{
                  alignSelf: 'center',
                  alignItems: 'center',
                  gap: 14,
                  backgroundColor: C.card,
                  borderRadius: 28,
                  borderWidth: 1,
                  borderColor: C.border,
                  padding: 16,
                }}
              >
                <AddressQR value={address} />
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: C.chip,
                    borderRadius: 99,
                    paddingHorizontal: 12,
                    height: 28,
                  }}
                >
                  <T v="captionB" color={C.primary}>
                    Solana network
                  </T>
                </View>
              </View>

              <PressFeedback
                onPress={copy}
                accessibilityRole="button"
                accessibilityLabel={`${skrName ? skrName + ', ' : ''}wallet address ${address}. Tap to copy`}
                style={{ backgroundColor: C.surface, borderRadius: 24, paddingVertical: 12, paddingHorizontal: 16 }}
              >
                {!!skrName && (
                  <T v="bodyB" style={{ textAlign: 'center', marginBottom: 2 }}>
                    {skrName}
                  </T>
                )}
                <GroupedAddress address={address} />
              </PressFeedback>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Button
                  label={copied ? 'Copied!' : 'Copy address'}
                  icon={copied ? Check : Copy}
                  onPress={copy}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Share"
                  icon={Share2}
                  variant="secondary"
                  onPress={() => Share.share({ message: address }).catch(() => {})}
                />
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  backgroundColor: C.surface,
                  borderRadius: 24,
                  padding: 14,
                  paddingLeft: 8,
                }}
              >
                <Image
                  source={require('@/assets/brand/otto_head.svg')}
                  style={{ width: 44, height: 44 }}
                  accessible={false}
                />
                <T v="caption" color={C.text} style={{ flex: 1 }}>
                  Only send on Solana. Coins sent from other networks can&apos;t reach this address.
                </T>
              </View>
            </>
          ) : (
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 12 }}>
              <Image
                source={require('@/assets/brand/otto_head.svg')}
                style={{ width: 96, height: 96 }}
                accessible={false}
              />
              <T color={C.muted} style={{ textAlign: 'center' }}>
                Connect a wallet to get your deposit address.
              </T>
              <Button
                label="Connect wallet"
                onPress={() => wallet.connect().catch(() => {})}
                style={{ alignSelf: 'stretch' }}
              />
            </View>
          )}
        </ScrollView>
      )}
    </Sheet>
  )
}
