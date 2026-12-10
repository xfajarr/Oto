import Clipboard from '@react-native-clipboard/clipboard'
import { useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import {
  Bell,
  Check,
  ChevronRight,
  Clock,
  Code,
  Copy,
  FileText,
  Info,
  LogOut,
  type LucideIcon,
  Mic,
  QrCode,
  Receipt,
} from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, View } from 'react-native'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { Otter } from '@/components/Otter'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, Group, I, Label, Logo, PrimaryButton, Screen, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { useActivity } from '@/lib/activity'
import { useAssets } from '@/lib/api'
import { cycleDemoBuy, useDemoBuy } from '@/lib/demo'
import { resetOnboarding } from '@/lib/onboarding'
import { usePortfolio } from '@/lib/use-portfolio'
import { useRadioVoice } from '@/lib/voices'

const REPO = 'https://github.com/xfajarr/Kabarin'
const LOW_SOL = 0.005

/** iOS-style grouped row: tinted icon tile, label, value, chevron. */
function Row({
  icon,
  tint = C.chip,
  color = C.onPrimary,
  label,
  value,
  onPress,
  soon,
  danger,
}: {
  icon: LucideIcon
  tint?: string
  color?: string
  label: string
  value?: ReactNode
  onPress?: () => void
  soon?: boolean
  danger?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          backgroundColor: danger ? '#FDEDE3' : tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <I icon={icon} size={17} color={danger ? C.down : color} />
      </View>
      <T v="bodyB" color={danger ? C.down : C.text} style={{ flex: 1 }}>
        {label}
      </T>
      {soon ? (
        <View
          style={{
            borderRadius: 10,
            paddingHorizontal: 8,
            height: 22,
            justifyContent: 'center',
            backgroundColor: C.bg,
          }}
        >
          <T v="captionB" color={C.muted}>
            Soon
          </T>
        </View>
      ) : typeof value === 'string' ? (
        <T v="caption" color={C.muted}>
          {value}
        </T>
      ) : (
        value
      )}
      {onPress && !danger && <I icon={ChevronRight} size={16} color={C.muted} />}
    </Pressable>
  )
}

/** Small balance tile; `warn` tints it when the balance is too low to be useful. */
function Tile({ label, value, hint, warn }: { label: string; value: string; hint: string; warn?: boolean }) {
  return (
    <View
      style={{
        flex: 1,
        gap: 2,
        padding: 14,
        borderRadius: 20,
        backgroundColor: warn ? '#FDEDE3' : C.card,
        borderWidth: 2,
        borderColor: warn ? 'rgba(229,83,75,0.3)' : C.border,
      }}
    >
      <T v="caption" color={C.muted}>
        {label}
      </T>
      <T v="h2">{value}</T>
      <T v="caption" color={warn ? C.down : C.muted} numberOfLines={2}>
        {hint}
      </T>
    </View>
  )
}

export default function Profile() {
  const qc = useQueryClient()
  const router = useRouter()
  const wallet = useSeekerWallet()
  const address = wallet.account?.address
  const { data: portfolio } = usePortfolio(address)
  const { data: activity = [] } = useActivity()
  const { data: assets = [] } = useAssets()
  const { data: demoBuy = 'off' } = useDemoBuy()
  const radioVoice = useRadioVoice()
  const [copied, setCopied] = useState(false)
  const [dev, setDev] = useState(false)
  const short = address ? `${address.slice(0, 4)}…${address.slice(-4)}` : ''
  const when = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const sol = portfolio?.sol
  const lowSol = sol !== undefined && sol < LOW_SOL

  const copy = () => {
    if (!address) return
    Clipboard.setString(address)
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Screen bottomSpace={TAB_SPACE}>
      {/* Profile header */}
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            backgroundColor: C.primary,
            borderWidth: 4,
            borderColor: C.card,
            alignItems: 'center',
            justifyContent: 'flex-end',
            overflow: 'hidden',
          }}
        >
          <Otter size={84} />
        </View>
        {address ? (
          <>
            <Pressable
              onPress={copy}
              accessibilityRole="button"
              accessibilityLabel="Copy wallet address"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}
            >
              <T v="h2">{short}</T>
              <I icon={copied ? Check : Copy} size={16} color={copied ? C.up : C.muted} />
            </Pressable>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                borderRadius: 12,
                height: 24,
                paddingHorizontal: 10,
                backgroundColor: C.upBg,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.up }} />
              <T v="captionB" color={C.up}>
                Seeker wallet connected
              </T>
            </View>
          </>
        ) : (
          <>
            <T v="h2">Not connected</T>
            <T v="caption" color={C.muted} style={{ textAlign: 'center' }}>
              Connect your Seeker wallet to buy and to see what you own.
            </T>
            <PrimaryButton
              label="Connect wallet"
              onPress={() => wallet.connect().catch(() => {})}
              style={{ alignSelf: 'stretch' }}
            />
          </>
        )}
      </View>

      {address && (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Tile label="Ready to invest" value={portfolio ? `${usd(portfolio.usdc)}` : '…'} hint="USDC in your wallet" />
          <Tile
            label="For network fees"
            value={sol === undefined ? '…' : `${sol.toFixed(3)} SOL`}
            hint={lowSol ? 'Low: add about $1 of SOL' : 'Enough for fees'}
            warn={lowSol}
          />
        </View>
      )}

      {address && (
        <Group>
          <Row icon={QrCode} label="Add funds" onPress={() => router.push('/receive')} />
        </Group>
      )}

      <View style={{ gap: 8 }}>
        <Label>Activity</Label>
        <Group>
          {activity.length === 0 ? (
            <Row icon={Receipt} label="No buys yet" value="Your buys show up here" />
          ) : (
            activity.slice(0, 5).map((a) => {
              const asset = assets.find((x) => x.id === a.assetId)
              return (
                <Pressable
                  key={a.signature}
                  onPress={() => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${a.signature}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`Bought ${a.name}, view on Solscan`}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 60,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <Logo asset={asset ?? { kind: 'stock', symbol: a.symbol }} size={32} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>
                      Bought {a.name.replace(' xStock', '')}
                    </T>
                    <T v="caption" color={C.muted}>
                      {when(a.at)}
                    </T>
                  </View>
                  <T v="bodyB">{usd(a.usd)}</T>
                </Pressable>
              )
            })
          )}
        </Group>
      </View>

      <View style={{ gap: 8 }}>
        <Label>Morning Radio</Label>
        <Group>
          <Row
            icon={Mic}
            label="Otto's voice"
            value={radioVoice.voice?.label ?? 'On-device'}
            onPress={() => router.push('/voices')}
          />
          <Row icon={Clock} label="Radio time" soon />
          <Row icon={Bell} label="Notifications" soon />
        </Group>
      </View>

      <View style={{ gap: 8 }}>
        <Label>About</Label>
        <Group>
          <Row icon={Info} label="Not financial advice" value="News and data only" />
          <Row icon={FileText} label="How Kabarin works" onPress={() => WebBrowser.openBrowserAsync(REPO)} />
          {__DEV__ && (
            <Row icon={Code} label="Developer" value={dev ? 'Hide' : 'Show'} onPress={() => setDev((v) => !v)} />
          )}
          {__DEV__ && dev && (
            <>
              <Row icon={Code} label="Voice lab" onPress={() => router.push('/voice-lab')} />
              <Row icon={Code} label="Replay intro" onPress={() => resetOnboarding(qc)} />
              <Row
                icon={Code}
                label="Demo buys"
                value={
                  <T v="captionB" color={demoBuy === 'off' ? C.muted : C.down}>
                    {demoBuy}
                  </T>
                }
                onPress={() => cycleDemoBuy(qc, demoBuy)}
              />
            </>
          )}
        </Group>
      </View>

      {address && (
        <Group>
          <Row
            icon={LogOut}
            label="Disconnect wallet"
            danger
            onPress={async () => {
              await wallet.disconnect()
              router.replace('/')
            }}
          />
        </Group>
      )}
      <Attribution />
    </Screen>
  )
}
