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
  UserRound,
  Plus,
  Smartphone,
} from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tabBarHeight } from '@/components/FloatingTabBar'
import { Button } from '@/components/Button'
import { OttoArt } from '@/components/OttoArt'
import { PressFeedback } from '@/components/PressFeedback'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, Enter, I, Logo, Screen, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { useActivity } from '@/lib/activity'
import { useAssets } from '@/lib/api'
import { cycleDemoBuy, useDemoBuy } from '@/lib/demo'
import { resetOnboarding } from '@/lib/onboarding'
import { usePortfolio } from '@/lib/use-portfolio'
import { useRadioVoice } from '@/lib/voices'
import { markVerified, useVerifiedAddress, walletErrorText } from '@/lib/verified'
import { isWalletCancel } from '@/lib/wallet-error'

const HOW = [
  'Otto reads you a one-minute Morning Radio about what you own.',
  'Prices, charts and news come from CoinGecko. Stock reference prices come from Jupiter.',
  'Buys swap USDC through Jupiter. You sign each one in your Seeker wallet.',
  'Otto shares facts, never advice to buy or sell.',
]
const LOW_SOL = 0.005

type Pill = { text: string; tone?: 'muted' | 'good' | 'warn' | 'info' }
const PILL_COLOR = { muted: C.muted, good: C.up, warn: C.down, info: C.label }
const WALLET_ICON = C.label
const ACTIVITY_ICON = '#4196E6'
const RADIO_ICON = '#9A6A44'
const ABOUT_ICON = C.muted

function Row({
  icon,
  iconColor = ABOUT_ICON,
  label,
  sub,
  pill,
  value,
  onPress,
  expanded,
  danger,
}: {
  icon: LucideIcon
  iconColor?: string
  label: string
  sub?: string
  pill?: Pill
  value?: string
  onPress?: () => void
  expanded?: boolean
  danger?: boolean
}) {
  const content = (
    <>
      <View style={[styles.rowIcon, { backgroundColor: iconColor }]}>
        <I icon={icon} size={20} color={C.onPrimary} />
      </View>
      <View style={styles.rowCopy}>
        <T v="bodyB" color={danger ? C.down : C.text} style={styles.label}>
          {label}
        </T>
        {sub && (
          <T v="caption" color={C.muted} style={styles.sub}>
            {sub}
          </T>
        )}
      </View>
      {(pill || value) && (
        <View style={styles.trailing}>
          {pill && (
            <View style={[styles.pill, pill.tone === 'good' && styles.goodPill]}>
              <T v="captionB" color={PILL_COLOR[pill.tone ?? 'muted']} style={styles.pillLabel} numberOfLines={1}>
                {pill.text}
              </T>
            </View>
          )}
          {value && (
            <T v="captionB" color={C.label} style={styles.pillLabel} numberOfLines={1}>
              {value}
            </T>
          )}
        </View>
      )}
      {onPress && !danger && <I icon={ChevronRight} size={20} color={C.muted} />}
    </>
  )
  return (
    <Enter>
      {onPress ? (
        <PressFeedback
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={[label, sub, pill?.text, value].filter(Boolean).join(', ')}
          accessibilityState={expanded === undefined ? undefined : { expanded }}
          style={styles.row}
        >
          {content}
        </PressFeedback>
      ) : (
        <View style={styles.row}>{content}</View>
      )}
    </Enter>
  )
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <T v="captionB" color={C.muted} style={styles.groupTitle}>
        {title}
      </T>
      <View style={styles.rows}>{children}</View>
    </View>
  )
}

export default function Profile() {
  const qc = useQueryClient()
  const router = useRouter()
  const { bottom } = useSafeAreaInsets()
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
  const verifiedAddress = useVerifiedAddress().data
  // Signed in at connect (or verified before) on this phone: no need to ask again.
  const verified = verify === 'done' || (!!address && verifiedAddress === address)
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

  // Signing a message verifies the wallet without requiring funds.
  const verifyWallet = async () => {
    if (!address || verify === 'busy') return
    setVerify('busy')
    try {
      await wallet.signMessages(new TextEncoder().encode(`Verify my wallet for Oto\n${address}`))
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      await markVerified(qc, address)
      setVerify('done')
    } catch (e) {
      console.warn('wallet verify:', walletErrorText(e))
      const cancel = isWalletCancel(e)
      Haptics.notificationAsync(
        cancel ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Error,
      ).catch(() => {})
      setVerify(cancel ? 'cancelled' : 'failed')
    }
  }

  return (
    <Screen contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight(bottom) + 2 }]}>
      <Enter>
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <UserRound size={40} fill="#B4B8BF" strokeWidth={0} />
          </View>
          {address ? (
            <PressFeedback
              onPress={copy}
              accessibilityRole="button"
              accessibilityLabel="Copy wallet address"
              style={styles.address}
            >
              <T v="bodyB" color={C.muted} style={[styles.label, styles.addressLabel]}>
                {short}
              </T>
              <I icon={copied ? Check : Copy} size={16} color={copied ? C.up : C.muted} />
            </PressFeedback>
          ) : (
            <Button label="Connect wallet" onPress={() => wallet.connect().catch(() => {})} />
          )}
        </View>
      </Enter>

      {!!address && (
        <Rows title="Wallet">
          <Row icon={Plus} iconColor={C.up} label="Add funds" onPress={() => router.push('/receive')} />
          <Row
            icon={verified ? Check : ShieldCheck}
            iconColor={WALLET_ICON}
            label="Verify wallet"
            sub={
              verified
                ? 'Signed. Your wallet works with Oto.'
                : verify === 'cancelled'
                  ? 'Your wallet declined. Tap to try again.'
                  : verify === 'failed'
                    ? "Couldn't reach your wallet. Tap to try again."
                    : 'Sign a free message. No funds needed.'
            }
            pill={
              verify === 'busy'
                ? { text: 'Waiting…', tone: 'info' }
                : verified
                  ? { text: 'Verified', tone: 'good' }
                  : undefined
            }
            onPress={verified ? undefined : verifyWallet}
          />
          {!!portfolio?.skr?.amount && (
            <Row
              icon={Smartphone}
              iconColor={WALLET_ICON}
              label="SKR holder"
              sub={`${portfolio.skr.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} SKR, Seeker's token`}
              pill={{ text: 'Holder', tone: 'good' }}
              value={portfolio.skr.priceUsd != null ? usd(portfolio.skr.amount * portfolio.skr.priceUsd) : undefined}
            />
          )}
        </Rows>
      )}

      <Rows title="Activity">
        <Row
          icon={History}
          iconColor={ACTIVITY_ICON}
          label="Your buys"
          sub={activity.length ? 'Tap to see them' : 'Nothing yet'}
          pill={{ text: String(activity.length), tone: activity.length ? 'info' : 'muted' }}
          onPress={activity.length ? () => setShowActivity((v) => !v) : undefined}
          expanded={activity.length ? showActivity : undefined}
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
                  style={styles.row}
                >
                  <Logo asset={asset ?? { kind: 'stock', symbol: a.symbol }} size={36} />
                  <View style={styles.rowCopy}>
                    <T v="bodyB" numberOfLines={1} style={styles.label}>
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
          iconColor={RADIO_ICON}
          label="Otto's voice"
          pill={{ text: radioVoice.voice?.label ?? 'On-device', tone: 'info' }}
          onPress={() => router.push('/voices')}
        />
        {__DEV__ && dev && (
          <Row icon={Code} iconColor={RADIO_ICON} label="Voice lab" onPress={() => router.push('/voice-lab')} />
        )}
      </Rows>

      <Rows title="About">
        <Row
          icon={FileText}
          label="How Oto works"
          pill={{ text: showHow ? 'Hide' : 'Show' }}
          onPress={() => setShowHow((v) => !v)}
          expanded={showHow}
        />
        {showHow && (
          <View style={styles.how}>
            {HOW.map((line, i) => (
              <Enter key={line} i={i}>
                <T v="caption" color={C.muted}>
                  {line}
                </T>
              </Enter>
            ))}
          </View>
        )}
        <Row icon={Info} label="Not financial advice" />
        {!!address && (
          <>
            <Row
              icon={Fuel}
              label="Network fees"
              sub={lowSol ? 'Add about $1 of SOL to buy' : 'SOL in your wallet'}
              pill={{ text: sol === undefined ? '…' : `${sol.toFixed(3)} SOL`, tone: lowSol ? 'warn' : 'good' }}
            />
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

      <View style={styles.footer}>
        <OttoArt pose="head" size={20} accessible={false} />
        <T v="caption" color={C.muted}>
          Otto shares news and data only
        </T>
      </View>
      <Attribution />
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { paddingTop: 16, gap: 20 },
  profile: { alignItems: 'center', gap: 12, paddingBottom: 4 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  address: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 8 },
  addressLabel: { fontVariant: ['tabular-nums'] },
  group: { gap: 4 },
  groupTitle: { marginHorizontal: 16, fontSize: 14, lineHeight: 24, includeFontPadding: false },
  rows: { gap: 8 },
  row: {
    minHeight: 64,
    borderRadius: 20,
    backgroundColor: C.group,
    paddingLeft: 12,
    paddingRight: 16,
    gap: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  label: { fontSize: 16, lineHeight: 24, includeFontPadding: false },
  sub: { includeFontPadding: false },
  trailing: { maxWidth: '40%', alignItems: 'flex-end' },
  pill: {
    minHeight: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    justifyContent: 'center',
    backgroundColor: C.fill,
  },
  goodPill: { backgroundColor: '#E4F3E2' },
  pillLabel: { fontSize: 14, lineHeight: 20, includeFontPadding: false, textAlign: 'right' },
  how: { paddingLeft: 46, paddingRight: 16, paddingBottom: 12, gap: 8 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
})
