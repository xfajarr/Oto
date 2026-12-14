import { useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { X } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ResultScreen } from '@/components/ResultScreen'
import { Button } from '@/components/Button'
import { Sheet } from '@/components/Sheet'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Attribution, ChipGroup, IconButton, Logo, Parts, PrimaryButton, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { saveActivity } from '@/lib/activity'
import { refreshPortfolioSoon, sellOrder, useAsset, usePrices, useSponsor } from '@/lib/api'
import { executeWhenBack } from '@/lib/trade'
import { usePortfolio } from '@/lib/use-portfolio'
import { isWalletCancel } from '@/lib/wallet-error'
import { walletLog } from '@/lib/wallet-log'

const SHARES = [
  { key: 0.25, label: '25%' },
  { key: 0.5, label: '50%' },
  { key: 1, label: 'All' },
] as const

/** Sells a share of what the wallet holds for USDC. Oto pays the network fee, like buys. */
export default function Sell() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const qc = useQueryClient()
  const wallet = useSeekerWallet()
  const { data: a } = useAsset(id)
  const price = usePrices([id]).data?.prices[id]?.price ?? a?.priceUsd ?? 0
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const holding = portfolio?.holdings.find((h) => h.assetId === id)
  const sponsor = useSponsor().data
  const [fraction, setFraction] = useState<number>(1)
  const [busy, setBusy] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState('')
  const [done, setDone] = useState<{ units: number; usdc: number; signature: string } | null>(null)

  const name = a?.name.replace(' xStock', '') ?? 'asset'
  const units = (holding?.amount ?? 0) * fraction
  const value = (holding?.valueUsd ?? units * price) * (holding ? fraction : 1)
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))

  async function confirm() {
    if (!a || !holding || !wallet.account) return
    setBusy(true)
    setCancelled(false)
    setNotice('')
    try {
      walletLog(`sell: order ${a.symbol} ${fraction * 100}%`)
      const order = await sellOrder({ taker: wallet.account.address, assetId: a.id, fraction })
      walletLog('sell: order ok', `${order.requestId.slice(0, 8)} out=${order.outAmount} sponsored=${order.sponsored}`)
      // No gasless route for this one right now: it needs the wallet's own SOL for the fee.
      if (order.sponsored === false && (portfolio?.sol ?? 0) < 0.005) {
        setNotice(`There is no free route for ${a.symbol} right now, so this sale needs a little SOL (about $1) for the network fee.`)
        return
      }
      const signed = await wallet.signSerializedTransaction(order.transaction)
      const result = await executeWhenBack({ requestId: order.requestId, signedTransaction: signed })
      walletLog('sell: execute', `${result.status} ${result.signature?.slice(0, 8) ?? ''} ${result.error ?? ''}`)
      if (result.status !== 'Success' || !result.signature) {
        setFailed(`The sale did not go through, so your ${a.symbol} stayed in your wallet. Please try again.`)
        return
      }
      const usdc = Number(order.outAmount) / 1e6
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      for (const ms of [2000, 5000, 10000]) setTimeout(() => refreshPortfolioSoon(qc, wallet.account!.address).catch(() => {}), ms)
      await saveActivity({
        type: 'sell',
        assetId: a.id,
        symbol: a.symbol,
        name: a.name,
        usd: usdc,
        signature: result.signature,
        at: Date.now(),
      }).catch(() => {})
      qc.invalidateQueries({ queryKey: ['activity'] })
      qc.invalidateQueries({ queryKey: ['wallet-activity'] })
      setDone({ units, usdc, signature: result.signature })
    } catch (e) {
      walletLog('sell: failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e))
      if (isWalletCancel(e)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
        setCancelled(true)
        return
      }
      const m = String((e as Error)?.message ?? '')
      // No route at all, usually for a very small amount: say so on the sheet instead of a failure screen.
      if (/no_order|failed to get quotes/i.test(m))
        setNotice(`Jupiter has no route to sell this amount of ${a?.symbol ?? 'it'} right now. Try a larger share.`)
      else setFailed(/free buys are used up/i.test(m) ? m : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (done)
    return (
      <ResultScreen
        kind="success"
        title="Sold"
        body="The USDC is in your wallet, ready for your next buy."
        details={[
          ['You sold', `${done.units.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${a?.symbol ?? ''}`],
          ['You got', `≈ ${usd(done.usdc)} USDC`],
        ]}
        actions={
          <>
            <Button label="Done" onPress={leave} />
            <Button
              label="View on Solscan"
              variant="ghost"
              onPress={() => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${done.signature}`)}
            />
          </>
        }
      />
    )

  if (failed)
    return (
      <ResultScreen
        kind="error"
        title="That didn't go through"
        body={failed}
        details={[['Sold', 'Nothing']]}
        actions={
          <>
            <Button label="Try again" onPress={() => setFailed('')} />
            <Button label="Close" variant="ghost" onPress={leave} />
          </>
        }
      />
    )

  const details: [string, string][] = [
    ['You sell', `${units.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${a?.symbol ?? ''}`],
    ['You get', `≈ ${usd(value)} USDC`],
    // Oto pays where Jupiter has a gasless route; small or thinly traded sales fall back to the wallet's SOL.
    ['Network fee', sponsor?.available ? 'Free when Oto can pay' : 'Paid in SOL'],
    ['Route', 'Jupiter'],
  ]

  return (
    <Sheet>
      {(close) => (
        <View
          style={{
            backgroundColor: C.card,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            maxHeight: height - insets.top,
            overflow: 'hidden',
          }}
        >
          <ScrollView
            bounces={false}
            contentContainerStyle={{
              paddingTop: 12,
              paddingHorizontal: 24,
              paddingBottom: Math.max(insets.bottom, 16),
              gap: 16,
            }}
          >
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.fill }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {a && <Logo asset={a} size={40} />}
              <View style={{ flex: 1 }}>
                <T v="h2" numberOfLines={1}>
                  Sell {name}
                </T>
                {a && <Parts parts={[a.symbol, usd(price)]} />}
              </View>
              <IconButton icon={X} label="Close" border onPress={close} />
            </View>

            <View style={{ alignItems: 'center', gap: 4 }}>
              <T v="caption" color={C.muted}>
                You have
              </T>
              <T v="display">{usd(holding?.valueUsd ?? 0)}</T>
              <T v="caption" color={C.muted}>
                {`${(holding?.amount ?? 0).toLocaleString('en-US', { maximumFractionDigits: 6 })} ${a?.symbol ?? ''}`}
              </T>
            </View>

            <View style={{ alignItems: 'center' }}>
              <ChipGroup options={SHARES} value={fraction} onChange={setFraction} />
            </View>

            <View style={{ backgroundColor: C.group, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 4 }}>
              {details.map(([k, v], i) => (
                <View
                  key={k}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 44,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: C.fill,
                  }}
                >
                  <T color={C.muted} numberOfLines={1} style={{ marginRight: 12 }}>
                    {k}
                  </T>
                  <T v="bodyB" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {v}
                  </T>
                </View>
              ))}
            </View>

            {!!notice && (
              <T v="caption" color={C.down} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                {notice}
              </T>
            )}
            {cancelled && (
              <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}>
                <T v="caption" color={C.muted} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                  Cancelled. Nothing was sold.
                </T>
              </Animated.View>
            )}
            <PrimaryButton
              label={busy ? 'Waiting for your wallet…' : 'Approve in wallet'}
              disabled={busy || !holding}
              onPress={confirm}
              style={{ minHeight: 56, borderRadius: 28 }}
            />
            {a && <Attribution />}
          </ScrollView>
        </View>
      )}
    </Sheet>
  )
}
