import { cycleDemoBuy, useDemoBuy } from '@/lib/demo'
import { resetOnboarding } from '@/lib/onboarding'
import { useQueryClient } from '@tanstack/react-query'
import { TAB_SPACE } from '@/components/FloatingTabBar'
import { usePortfolio } from '@/lib/use-portfolio'
import Clipboard from '@react-native-clipboard/clipboard'
import * as WebBrowser from 'expo-web-browser'
import { ChevronRight, Copy } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Button } from '@/components/Button'
import { Otter } from '@/components/Otter'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, Card, Group, I, Logo, PrimaryButton, Screen, Section, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { useRadioVoice } from '@/lib/voices'
import { useActivity } from '@/lib/activity'
import { useAssets } from '@/lib/api'

const SETTINGS = [
  ['Morning Radio time', '7:00 AM'],
  ['Notifications', 'Big news only'],
]

export default function Profile() {
  const qc = useQueryClient()
  const { data: demoBuy = 'off' } = useDemoBuy()
  const router = useRouter()
  const wallet = useSeekerWallet()
  const address = wallet.account?.address
  const { data: portfolio } = usePortfolio(address)
  const { data: activity = [] } = useActivity()
  const { data: assets = [] } = useAssets()
  const [copied, setCopied] = useState(false)
  const radioVoice = useRadioVoice()
  const short = address ? `${address.slice(0, 4)}…${address.slice(-4)}` : ''
  const when = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  return (
    <Screen bottomSpace={TAB_SPACE}>
      <T v="h1">You</T>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Otter size={56} />
          <View style={{ flex: 1 }}>
            <T v="label" color={C.muted}>
              YOUR WALLET
            </T>
            {address ? (
              <Pressable
                onPress={() => {
                  Clipboard.setString(address)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1500)
                }}
                accessibilityRole="button"
                accessibilityLabel="Copy wallet address"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}
              >
                <T v="bodyB">{copied ? 'Copied!' : short}</T>
                <I icon={Copy} size={16} color={C.muted} />
              </Pressable>
            ) : (
              <T color={C.muted}>Not connected</T>
            )}
            <T v="caption" color={C.muted}>
              Seeker Connect
            </T>
            <T v="caption" color={C.muted}>
              Solana mainnet
            </T>
          </View>
        </View>
        {address ? (
          <View style={{ borderTopWidth: 1, borderTopColor: C.bg, paddingTop: 12 }}>
            <T v="caption" color={C.muted}>
              Ready to invest
            </T>
            <T v="h2">{portfolio ? `${usd(portfolio.usdc)} USDC` : '…'}</T>
          </View>
        ) : (
          <PrimaryButton label="Connect wallet" onPress={() => wallet.connect().catch(() => {})} />
        )}
      </Card>

      <Section title="Activity">
        {activity.length === 0 ? (
          <T color={C.muted}>Your buys will show up here.</T>
        ) : (
          <Group>
            {activity.map((a) => {
              const asset = assets.find((x) => x.id === a.assetId)
              return (
                <Pressable
                  key={a.signature}
                  onPress={() => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${a.signature}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`${a.type === 'buy' ? 'Bought' : 'Sold'} ${a.name}, view on Solscan`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 64 }}
                >
                  <Logo asset={asset ?? { kind: 'stock', symbol: a.symbol }} size={40} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>
                      {a.type === 'buy' ? 'Bought' : 'Sold'} {a.name.replace(' xStock', '')}
                    </T>
                    <T v="caption" color={C.muted}>
                      {when(a.at)}
                    </T>
                  </View>
                  <T v="bodyB">{usd(a.usd)}</T>
                </Pressable>
              )
            })}
          </Group>
        )}
      </Section>

      <Section title="Settings">
        <Group>
          <Pressable
            onPress={() => router.push('/voices')}
            accessibilityRole="button"
            accessibilityLabel="Radio voice"
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 52 }}
          >
            <T v="bodyB">Radio voice</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T v="caption" color={C.muted}>
                {radioVoice.voice?.label ?? 'On-device'}
              </T>
              <I icon={ChevronRight} size={16} color={C.muted} />
            </View>
          </Pressable>
          {SETTINGS.map(([k, v]) => (
            <View
              key={k}
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 52 }}
            >
              <T v="bodyB">{k}</T>
              <T v="caption" color={C.muted}>
                {v}
              </T>
            </View>
          ))}
        </Group>
      </Section>

      {__DEV__ && (
        <Pressable
          onPress={() => router.push('/voice-lab')}
          accessibilityRole="button"
          style={{ height: 44, justifyContent: 'center' }}
        >
          <T v="captionB" color={C.muted}>
            Voice lab (dev)
          </T>
        </Pressable>
      )}
      {__DEV__ && (
        <Pressable
          onPress={() => resetOnboarding(qc)}
          accessibilityRole="button"
          style={{ height: 44, justifyContent: 'center' }}
        >
          <T v="captionB" color={C.muted}>
            Replay intro (dev)
          </T>
        </Pressable>
      )}
      {__DEV__ && (
        <Pressable
          onPress={() => cycleDemoBuy(qc, demoBuy)}
          accessibilityRole="button"
          style={{ height: 44, justifyContent: 'center' }}
        >
          <T v="captionB" color={demoBuy === 'off' ? C.muted : C.down}>
            {`Demo buys: ${demoBuy} (dev, tap to change)`}
          </T>
        </Pressable>
      )}
      {address && (
        <Button
          label="Disconnect wallet"
          variant="danger"
          onPress={async () => {
            await wallet.disconnect()
            router.replace('/')
          }}
        />
      )}
      <Attribution />
    </Screen>
  )
}
