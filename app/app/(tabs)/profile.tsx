import { Image } from 'expo-image'
import Clipboard from '@react-native-clipboard/clipboard'
import { useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import {
  Check,
  ChevronRight,
  Code,
  Copy,
  FileText,
  Info,
  LogOut,
  ShieldCheck,
  type LucideIcon,
  Mic,
  DollarSign,
  Fuel,
  History,
  Wallet,
  Plus,
  Smartphone,
} from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { View } from 'react-native'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { Button } from '@/components/Button'
import { PressFeedback } from '@/components/PressFeedback'
import { SkyCard } from '@/components/SkyCard'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, Enter, I, IconButton, Label, Logo, Screen, T, usd } from '@/components/ui'
import { C, SORA_CARD } from '@/constants/theme'
import { useActivity } from '@/lib/activity'
import { useAssets } from '@/lib/api'
import { cycleDemoBuy, useDemoBuy } from '@/lib/demo'
import { resetOnboarding } from '@/lib/onboarding'
import { usePortfolio } from '@/lib/use-portfolio'
import { useRadioVoice } from '@/lib/voices'
import { isWalletCancel } from '@/lib/wallet-error'

const HOW = [
  'Otto reads you a one-minute Morning Radio about what you own.',
  'Prices, charts and news come from CoinGecko. Stock reference prices come from Jupiter.',
  'Buys swap USDC through Jupiter. You sign each one in your Seeker wallet.',
  'Otto shares facts, never advice to buy or sell.',
]
const LOW_SOL = 0.005

type Pill = { text: string; tone?: 'muted' | 'good' | 'warn' | 'info' }
const PILL_COLOR = { muted: C.muted, good: C.onUpBg, warn: C.onDownBg, info: C.primary }

function Row({
  icon,
  label,
  sub,
  pill,
  onPress,
  danger,
}: {
  icon: LucideIcon
  label: string
  sub?: string
  pill?: Pill
  onPress?: () => void
  danger?: boolean
}) {
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 44,
        paddingVertical: 4,
        paddingHorizontal: 16,
      }}
    >
      <I icon={icon} size={18} color={danger ? C.down : C.muted} />
      <View style={{ flex: 1 }}>
        <T v="bodyB" color={danger ? C.down : C.text}>
          {label}
        </T>
        {sub && (
          <T v="caption" color={C.muted}>
            {sub}
          </T>
        )}
      </View>
      {pill && (
        <T v="captionB" color={PILL_COLOR[pill.tone ?? 'muted']} style={{ flexShrink: 1, textAlign: 'right' }}>
          {pill.text}
        </T>
      )}
      {onPress && <I icon={ChevronRight} size={16} color={danger ? C.down : C.muted} />}
    </View>
  )
  return (
    <Enter>
      {onPress ? (
        <PressFeedback
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={[label, sub, pill?.text].filter(Boolean).join(', ')}
        >
          {content}
        </PressFeedback>
      ) : (
        content
      )}
    </Enter>
  )
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <Label>{title}</Label>
      </View>
      <View style={[SORA_CARD, { borderRadius: 22, overflow: 'hidden' }]}>{children}</View>
    </View>
  )
}

const Divider = () => <View style={{ height: 1, backgroundColor: C.borderSky, marginLeft: 48 }} />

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
  const [showHow, setShowHow] = useState(false)
  const [verify, setVerify] = useState<'idle' | 'busy' | 'done' | 'cancelled' | 'failed'>('idle')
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

  // A signature costs nothing and needs no funds: it proves the wallet works.
  const verifyWallet = async () => {
    if (!address || verify === 'busy') return
    setVerify('busy')
    try {
      await wallet.signMessages(new TextEncoder().encode(`Verify my wallet for Oto\n${address}`))
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      setVerify('done')
    } catch (e) {
      const cancel = isWalletCancel(e)
      Haptics.notificationAsync(
        cancel ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error,
      ).catch(() => {})
      setVerify(cancel ? 'cancelled' : 'failed')
    }
  }

  return (
    <Screen wash bottomSpace={TAB_SPACE} contentContainerStyle={{ paddingTop: 0, gap: 16 }}>
      <View style={{ height: 44, justifyContent: 'center' }}>
        <T v="h1" style={{ fontSize: 28 }}>
          You
        </T>
      </View>
      <SkyCard radius={28} style={{ padding: 16, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: C.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <I icon={Wallet} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {!!address && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} />}
              <T v="bodyB" style={{ fontSize: 16 }}>
                {address ? 'Wallet connected' : 'Not connected'}
              </T>
            </View>
            <T v="caption" color={C.onSky} style={{ fontVariant: ['tabular-nums'] }}>
              {address ? short : 'Connect your Seeker wallet to buy and to see what you own.'}
            </T>
          </View>
          {!!address && (
            <IconButton
              icon={copied ? Check : Copy}
              label="Copy wallet address"
              bg={C.card}
              color={C.primary}
              onPress={copy}
            />
          )}
        </View>
        {address ? (
          <Button label="Add funds" small icon={Plus} onPress={() => router.push('/receive')} />
        ) : (
          <Button label="Connect wallet" onPress={() => wallet.connect().catch(() => {})} />
        )}
      </SkyCard>

      {!!address && (
        <Rows title="Wallet">
          <Row
            icon={verify === 'done' ? Check : ShieldCheck}
            label="Verify wallet"
            sub={
              verify === 'done'
                ? 'Signed. Your wallet works with Oto.'
                : verify === 'cancelled'
                  ? 'Cancelled. Tap to try again.'
                  : verify === 'failed'
                    ? "Couldn't reach your wallet. Tap to try again."
                    : 'Sign a free message. No funds needed.'
            }
            pill={
              verify === 'busy'
                ? { text: 'Waiting…', tone: 'info' }
                : verify === 'done'
                  ? { text: 'Verified', tone: 'good' }
                  : undefined
            }
            onPress={verifyWallet}
          />
          {!!portfolio?.skr?.amount && (
            <>
              <Divider />
              <Row
                icon={Smartphone}
                label="SKR holder"
                sub={`${portfolio.skr.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} SKR, Seeker's token`}
                pill={
                  portfolio.skr.priceUsd != null
                    ? { text: usd(portfolio.skr.amount * portfolio.skr.priceUsd), tone: 'info' }
                    : undefined
                }
              />
            </>
          )}
        </Rows>
      )}

      <Rows title="Activity">
        <Row
          icon={History}
          label="Your buys"
          sub={activity.length ? 'Tap to see them' : 'Nothing yet'}
          pill={{ text: String(activity.length), tone: activity.length ? 'info' : 'muted' }}
          onPress={activity.length ? () => setShowActivity((v) => !v) : undefined}
        />
        {showActivity &&
          activity.slice(0, 5).map((a, i) => {
            const asset = assets.find((x) => x.id === a.assetId)
            return (
              <Enter key={a.signature} i={i}>
                <PressFeedback
                  onPress={() => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${a.signature}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`Bought ${a.name}, view on Solscan`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 64,
                    paddingHorizontal: 18,
                  }}
                >
                  <Logo asset={asset ?? { kind: 'stock', symbol: a.symbol }} size={40} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>
                      {a.name.replace(' xStock', '')}
                    </T>
                    <T v="caption" color={C.muted}>
                      {when(a.at)}
                    </T>
                  </View>
                  <T v="bodyB">{usd(a.usd)}</T>
                </PressFeedback>
              </Enter>
            )
          })}
      </Rows>

      <Rows title="Morning Radio">
        <Row
          icon={Mic}
          label="Otto's voice"
          pill={{ text: radioVoice.voice?.label ?? 'On-device', tone: 'info' }}
          onPress={() => router.push('/voices')}
        />
      </Rows>

      <Rows title="About">
        <Row
          icon={FileText}
          label="How Oto works"
          pill={{ text: showHow ? 'Hide' : 'Show' }}
          onPress={() => setShowHow((v) => !v)}
        />
        {showHow && (
          <View style={{ paddingLeft: 46, paddingRight: 16, paddingBottom: 12, gap: 8 }}>
            {HOW.map((line, i) => (
              <Enter key={line} i={i}>
                <T v="caption" color={C.muted}>
                  {line}
                </T>
              </Enter>
            ))}
          </View>
        )}
        <Divider />
        <Row icon={Info} label="Not financial advice" />
        {!!address && (
          <>
            <Divider />
            <Row
              icon={Fuel}
              label="Network fees"
              sub={lowSol ? 'Add about $1 of SOL to buy' : 'SOL in your wallet'}
              pill={{ text: sol === undefined ? '…' : `${sol.toFixed(3)} SOL`, tone: lowSol ? 'warn' : 'good' }}
            />
            <Divider />
            <Row
              icon={DollarSign}
              label="Ready to invest"
              sub="USDC in your wallet"
              pill={{ text: portfolio ? usd(portfolio.usdc) : '…', tone: 'info' }}
            />
          </>
        )}
        {__DEV__ && (
          <Row icon={Code} label="Developer" pill={{ text: dev ? 'Hide' : 'Show' }} onPress={() => setDev((v) => !v)} />
        )}
        {__DEV__ && dev && (
          <>
            <Row icon={Code} label="Voice lab" onPress={() => router.push('/voice-lab')} />
            <Row icon={Code} label="Replay intro" onPress={() => resetOnboarding(qc)} />
            <Row
              icon={Code}
              label="Demo buys"
              pill={{ text: demoBuy, tone: demoBuy === 'off' ? 'muted' : 'warn' }}
              onPress={() => cycleDemoBuy(qc, demoBuy)}
            />
          </>
        )}
        {address && (
          <Row
            icon={LogOut}
            label="Disconnect wallet"
            danger
            onPress={async () => {
              await wallet.disconnect()
              router.replace('/')
            }}
          />
        )}
      </Rows>

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
        <Image source={require('@/assets/brand/otto_head.svg')} style={{ width: 20, height: 20 }} accessible={false} />
        <T v="caption" color={C.muted}>
          Otto shares news and data only
        </T>
      </View>
      <Attribution />
    </Screen>
  )
}
