import Clipboard from '@react-native-clipboard/clipboard'
import * as Haptics from 'expo-haptics'
import { Check, Copy, Share2, X } from 'lucide-react-native'
import createQrCode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import { ScrollView, Share, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path, Rect } from 'react-native-svg'
import { Button } from '@/components/Button'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { Sheet } from '@/components/Sheet'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { SOLANA_LOGO } from '@/components/HomeAssetRow'
import { useSkrName } from '@/lib/skr'
import { IconButton, Logo, T } from '@/components/ui'
import { C, F } from '@/constants/theme'

const QR = 216

// Level H error correction covers the center cutout for Otto.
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
          backgroundColor: C.sky,
          borderWidth: 3,
          borderColor: C.bg,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <OttoArt pose="head" size={logo * 0.84} accessible={false} />
      </View>
    </View>
  )
}

// Emphasize the first and last groups for checking the address on the sender's screen.
/** The whole address with no gaps (it is copied as one piece); the first and last four stand out for checking. */
function GroupedAddress({ address }: { address: string }) {
  const head = address.slice(0, 4)
  const tail = address.length > 8 ? address.slice(-4) : ''
  const middle = address.slice(4, address.length - tail.length)
  return (
    <Text style={{ flex: 1, fontFamily: F.bold, fontSize: 15, lineHeight: 22, color: C.muted }}>
      <Text style={{ color: C.text }}>{head}</Text>
      {middle}
      <Text style={{ color: C.text }}>{tail}</Text>
    </Text>
  )
}

export default function Receive() {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const wallet = useSeekerWallet()
  const address = wallet.account?.address ?? ''
  const skrName = useSkrName(address || undefined).data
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
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.fill }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T v="h2">Add funds</T>
              <T v="caption" color={C.muted}>
                USDC and tokenized stocks land here
              </T>
            </View>
            <IconButton icon={X} label="Close" bg={C.fill} onPress={close} />
          </View>

          {address ? (
            <>
              <View
                style={{
                  alignSelf: 'center',
                  alignItems: 'center',
                  gap: 14,
                  backgroundColor: C.group,
                  borderRadius: 20,
                  padding: 12,
                }}
              >
                <View style={{ backgroundColor: C.bg, borderRadius: 12, padding: 16 }}>
                  <AddressQR value={address} />
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: C.fill,
                    borderRadius: 99,
                    paddingHorizontal: 12,
                    height: 28,
                  }}
                >
                  <Logo asset={{ kind: 'etf', symbol: 'SOL', logoUrl: SOLANA_LOGO }} size={16} />
                  <T v="captionB" color={C.primary}>
                    Solana network
                  </T>
                </View>
              </View>

              <PressFeedback
                onPress={copy}
                accessibilityRole="button"
                accessibilityLabel={`${skrName ? skrName + ', ' : ''}Wallet address ${address}. Tap to copy`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  backgroundColor: C.fill,
                  borderRadius: 24,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                }}
              >
                <Logo asset={{ kind: 'etf', symbol: 'SOL', logoUrl: SOLANA_LOGO }} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  {!!skrName && <T v="bodyB">{skrName}</T>}
                  <GroupedAddress address={address} />
                </View>
              </PressFeedback>

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Button
                  label={copied ? 'Copied!' : 'Copy address'}
                  icon={copied ? Check : Copy}
                  variant="secondary"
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
                  backgroundColor: C.group,
                  borderRadius: 24,
                  padding: 14,
                  paddingLeft: 8,
                }}
              >
                <View style={{ borderRadius: 22, backgroundColor: C.sky, overflow: 'hidden' }}>
                  <OttoArt pose="head" size={44} accessible={false} />
                </View>
                <T v="caption" color={C.text} style={{ flex: 1 }}>
                  Only send on Solana. Coins sent from other networks can&apos;t reach this address.
                </T>
              </View>
            </>
          ) : (
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 12 }}>
              <View style={{ borderRadius: 48, backgroundColor: C.sky, overflow: 'hidden' }}>
                <OttoArt pose="head" size={96} accessible={false} />
              </View>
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
