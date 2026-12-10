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
  DollarSign,
  Fuel,
  History,
} from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, View } from 'react-native'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { Otter } from '@/components/Otter'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, I, Label, Logo, PrimaryButton, Screen, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { useActivity } from '@/lib/activity'
import { useAssets } from '@/lib/api'
import { cycleDemoBuy, useDemoBuy } from '@/lib/demo'
import { resetOnboarding } from '@/lib/onboarding'
import { usePortfolio } from '@/lib/use-portfolio'
import { useRadioVoice } from '@/lib/voices'

const REPO = 'https://github.com/xfajarr/Kabarin'
const LOW_SOL = 0.005

// Solid icon discs. Four hues, each with one meaning: sky = action, navy = info, mint = money, coral = destructive.
const HUE = {
  sky: '#4F9AD6',
  navy: '#16324A',
  mint: '#1DB17A',
  coral: '#E5534B',
} as const

type Pill = { text: string; tone?: 'muted' | 'good' | 'warn' | 'info' }
const PILL = {
  muted: { bg: C.bg, fg: C.muted },
  good: { bg: C.upBg, fg: C.up },
  warn: { bg: '#FDEDE3', fg: C.down },
  info: { bg: C.chip, fg: '#2A74B8' },
}

/**
 * One row = one soft card with Kabarin's 3D lip; pressing sinks it into the lip.
 * Solid colored icon disc on the left, an optional status pill on the right.
 */
function Row({
  icon,
  hue,
  label,
  sub,
  pill,
  onPress,
  danger,
}: {
  icon: LucideIcon
  hue: keyof typeof HUE
  label: string
  sub?: string
  pill?: Pill
  onPress?: () => void
  danger?: boolean
}) {
  const p = pill && PILL[pill.tone ?? 'muted']
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {})
        onPress?.()
      }}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={[label, sub, pill?.text].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: 72,
        paddingHorizontal: 14,
        borderRadius: 24,
        backgroundColor: C.card,
        borderBottomWidth: pressed ? 1 : 4,
        borderColor: C.border,
        transform: [{ translateY: pressed ? 3 : 0 }],
      })}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: HUE[hue],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <I icon={icon} size={20} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <T v="bodyB" color={danger ? C.down : C.text} numberOfLines={1}>
          {label}
        </T>
        {sub && (
          <T v="caption" color={C.muted} numberOfLines={1}>
            {sub}
          </T>
        )}
      </View>
      {p && (
        <View
          style={{
            borderRadius: 14,
            paddingHorizontal: 10,
            height: 28,
            justifyContent: 'center',
            backgroundColor: p.bg,
          }}
        >
          <T v="captionB" color={p.fg}>
            {pill!.text}
          </T>
        </View>
      )}
      {onPress && !danger && <I icon={ChevronRight} size={18} color={C.muted} />}
    </Pressable>
  )
}

const Rows = ({ title, children }: { title?: string; children: ReactNode }) => (
  <View style={{ gap: 8 }}>
    {title && <Label>{title}</Label>}
    {children}
  </View>
)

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
  const [showActivity, setShowActivity] = useState(false)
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
            width: 112,
            height: 112,
            borderRadius: 56,
            backgroundColor: C.primary,
            borderWidth: 4,
            borderColor: C.card,
            alignItems: 'center',
            justifyContent: 'flex-end',
            overflow: 'hidden',
          }}
        >
          <Otter size={108} />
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
        <Rows>
          <Row
            icon={QrCode}
            hue="sky"
            label="Add funds"
            sub="USDC or stocks on Solana"
            onPress={() => router.push('/receive')}
          />
          <Row
            icon={DollarSign}
            hue="mint"
            label="Ready to invest"
            sub="USDC in your wallet"
            pill={{ text: portfolio ? usd(portfolio.usdc) : '…', tone: 'info' }}
          />
          <Row
            icon={Fuel}
            hue="navy"
            label="Network fees"
            sub={lowSol ? 'Add about $1 of SOL to buy' : 'SOL in your wallet'}
            pill={{ text: sol === undefined ? '…' : `${sol.toFixed(3)} SOL`, tone: lowSol ? 'warn' : 'good' }}
          />
        </Rows>
      )}

      <Rows title="Activity">
        <Row
          icon={History}
          hue="navy"
          label="Your buys"
          sub={activity.length ? 'Tap to see them' : 'Nothing yet'}
          pill={{ text: String(activity.length), tone: activity.length ? 'info' : 'muted' }}
          onPress={activity.length ? () => setShowActivity((v) => !v) : undefined}
        />
        {showActivity &&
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
                  minHeight: 56,
                  paddingHorizontal: 18,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Logo asset={asset ?? { kind: 'stock', symbol: a.symbol }} size={32} />
                <View style={{ flex: 1 }}>
                  <T v="bodyB" numberOfLines={1}>
                    {a.name.replace(' xStock', '')}
                  </T>
                  <T v="caption" color={C.muted}>
                    {when(a.at)}
                  </T>
                </View>
                <T v="bodyB">{usd(a.usd)}</T>
              </Pressable>
            )
          })}
      </Rows>

      <Rows title="Morning Radio">
        <Row
          icon={Mic}
          hue="sky"
          label="Otto's voice"
          pill={{ text: radioVoice.voice?.label ?? 'On-device', tone: 'info' }}
          onPress={() => router.push('/voices')}
        />
        <Row icon={Clock} hue="navy" label="Radio time" pill={{ text: 'Soon' }} />
        <Row icon={Bell} hue="navy" label="Notifications" pill={{ text: 'Soon' }} />
      </Rows>

      <Rows title="About">
        <Row icon={FileText} hue="navy" label="How Kabarin works" onPress={() => WebBrowser.openBrowserAsync(REPO)} />
        <Row icon={Info} hue="mint" label="Not financial advice" sub="Otto shares news and data only" />
        {__DEV__ && (
          <Row
            icon={Code}
            hue="navy"
            label="Developer"
            pill={{ text: dev ? 'Hide' : 'Show' }}
            onPress={() => setDev((v) => !v)}
          />
        )}
        {__DEV__ && dev && (
          <>
            <Row icon={Code} hue="navy" label="Voice lab" onPress={() => router.push('/voice-lab')} />
            <Row icon={Code} hue="navy" label="Replay intro" onPress={() => resetOnboarding(qc)} />
            <Row
              icon={Code}
              hue="navy"
              label="Demo buys"
              pill={{ text: demoBuy, tone: demoBuy === 'off' ? 'muted' : 'warn' }}
              onPress={() => cycleDemoBuy(qc, demoBuy)}
            />
          </>
        )}
        {address && (
          <Row
            icon={LogOut}
            hue="coral"
            label="Disconnect wallet"
            danger
            onPress={async () => {
              await wallet.disconnect()
              router.replace('/')
            }}
          />
        )}
      </Rows>

      <Attribution />
    </Screen>
  )
}
