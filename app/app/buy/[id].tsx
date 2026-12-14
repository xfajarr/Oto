import { usePortfolio } from '@/lib/use-portfolio'
import * as WebBrowser from 'expo-web-browser'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { AppState, ScrollView, useWindowDimensions, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { FadeInDown, LinearTransition, ReduceMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { PressFeedback } from '@/components/PressFeedback'
import { BuyFailedMoment, BuyPendingMoment, BuySuccessMoment } from '@/components/moments'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { X } from 'lucide-react-native'
import { QuoteBone } from '@/components/skeletons'
import { AmountRuler, RollingAmount } from '@/components/AmountRuler'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/Button'
import { USDC_LOGO } from '@/components/HomeAssetRow'
import { Attribution, IconButton, Logo, Parts, PrimaryButton, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { saveActivity } from '@/lib/activity'
import { simulateBuy, useDemoBuy } from '@/lib/demo'
import { buyExecute, buyOrder, refreshPortfolioSoon, useAsset, usePrices, useSponsor } from '@/lib/api'
import {
  getQuote,
  getSwapTransaction,
  MAX_PRICE_IMPACT,
  outToTokens,
  type Quote,
  quoteDrift,
  SLIPPAGE_BPS,
  tooMuchImpact,
} from '@/lib/jupiter'
import { isWalletCancel } from '@/lib/wallet-error'
import { walletLog } from '@/lib/wallet-log'

const PRESETS = [5, 10, 25, 50]
const MIN_USD = 1

/**
 * The wallet hands the signed transaction back while it is still on screen, and Android can hold a background app's
 * network: wait (up to 15 s) for Oto to be in front, then send, with two retries if the request never got out.
 */
async function executeWhenBack(body: { requestId: string; signedTransaction: string }) {
  if (AppState.currentState !== 'active')
    await new Promise<void>((resolve) => {
      const sub = AppState.addEventListener('change', (s) => {
        if (s !== 'active') return
        sub.remove()
        resolve()
      })
      setTimeout(() => {
        sub.remove()
        resolve()
      }, 15_000)
    })
  for (let attempt = 0; ; attempt++) {
    try {
      return await buyExecute(body)
    } catch (e) {
      // A fetch that never reached the server is a TypeError ("Network request failed"); the server's own
      // refusals come back as ordinary errors and are not retried.
      if (!(e instanceof TypeError) || attempt >= 2) throw e
      walletLog('buy: execute network error, retrying', e.message)
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    }
  }
}

export function friendlyError(e: unknown): string {
  const m = String((e as Error)?.message ?? e).toLowerCase()
  if (m === 'quote_failed') return 'We could not get a price right now. Please try again in a moment.'
  if (m === 'swap_failed') return 'Jupiter could not build this trade. Try a different amount or try again soon.'
  if (m === 'quote_mismatch') return 'Jupiter offered a different trade, so nothing was sent. Please try again.'
  // 0x1771 = Jupiter's SlippageToleranceExceeded
  if (/slippage|0x1771/.test(m)) return 'The price moved before your trade went through. Please try again.'
  if (/insufficient|0x1\b/.test(m)) return 'Not enough USDC in your wallet for this trade.'
  if (/free buys are used up/.test(m)) return String((e as Error).message)
  return 'Something went wrong. Please try again.'
}

export default function Buy() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const qc = useQueryClient()
  const wallet = useSeekerWallet()
  const { data: a } = useAsset(id)
  // Same live tick as the asset page, so the two prices agree.
  const price = usePrices([id]).data?.prices[id]?.price ?? a?.priceUsd ?? 0
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const [amount, setAmount] = useState(10)
  const [custom, setCustom] = useState(false) // ruler only after the user asks for another amount
  const [quoteState, setQuote] = useState<{ key: string; units: number; raw: Quote } | null>(null)
  const [quoteErr, setQuoteErr] = useState<{ key: string; msg: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const [movedKey, setMovedKey] = useState('')
  const [signature, setSignature] = useState('')
  // Sent transactions wait here for the chain; only 'done' is a success.
  const [phase, setPhase] = useState<'sheet' | 'confirming' | 'late' | 'done'>('sheet')
  const [receipt, setReceipt] = useState<{ price: number; units: number } | null>(null)
  const [failed, setFailed] = useState('')
  const { data: demo = 'off' } = useDemoBuy()
  const valid = amount >= MIN_USD
  const multiplier = a?.multiplier ?? 1
  // Oto pays the SOL network fee for buys within its range, so USDC alone is enough.
  const sponsor = useSponsor().data
  const sponsored = !!sponsor?.available && amount >= (sponsor.minUsd ?? MIN_USD) && amount <= (sponsor.maxUsd ?? 250)
  const needSol = sponsor?.available
    ? `Buys from $${sponsor.minUsd ?? MIN_USD} are free. Under that, you need a little SOL (about $1) for the network fee.`
    : 'You need a little SOL (about $1) in your wallet to pay the network fee.'

  const key = `${id}:${amount}`
  const quote = quoteState?.key === key ? quoteState : null
  const quoteError = quoteErr?.key === key ? quoteErr.msg : ''
  const impactHigh = !!quote && tooMuchImpact(quote.raw)

  useEffect(() => {
    if (!a || !valid) return
    let stale = false
    const t = setTimeout(() => {
      getQuote(a.mint, amount)
        .then((q) => !stale && setQuote({ key, units: outToTokens(q.outAmount, a.decimals), raw: q }))
        .catch((e) => !stale && setQuoteErr({ key, msg: friendlyError(e) }))
    }, 400)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [a, amount, valid, key, attempt])

  const retryQuote = () => {
    Haptics.selectionAsync().catch(() => {})
    setQuoteErr(null)
    setAttempt((n) => n + 1)
  }

  async function confirm() {
    if (!a || !quote) return
    setError('')
    setCancelled(false)
    setMovedKey('')
    setBusy(true)
    try {
      if (demo !== 'off') {
        const sig = await simulateBuy(demo)
        setReceipt({ price, units: quote.units })
        setSignature(sig)
        setPhase('confirming')
        await new Promise((r) => setTimeout(r, 1200))
        setPhase('done')
        return
      }
      if (portfolio && portfolio.usdc < amount)
        throw new Error(
          `You have ${portfolio.usdc.toFixed(2)} USDC but this needs ${amount}. Add USDC or pick a smaller amount.`,
        )
      if (!sponsored && portfolio && portfolio.sol < 0.005)
        throw new Error(needSol)
      const account = wallet.account ?? (await wallet.connect())
      let sig: string
      let units: number
      if (sponsored) {
        // Gasless: the server orders with Oto as fee payer; the wallet only signs, and Jupiter sends it.
        walletLog(`buy: order ${a.symbol} $${amount}`)
        const order = await buyOrder({ taker: account.address, assetId: a.id, usd: amount })
        walletLog('buy: order ok', `${order.requestId.slice(0, 8)} out=${order.outAmount} impact=${order.priceImpact}`)
        units = outToTokens(order.outAmount, a.decimals)
        const floor = (BigInt(quote.raw.outAmount) * BigInt(10_000 - SLIPPAGE_BPS)) / BigInt(10_000)
        const impact = Math.abs(order.priceImpact ?? 0) / 100 > MAX_PRICE_IMPACT
        if (impact || BigInt(order.outAmount) < floor) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
          setQuote({ key, units, raw: { ...quote.raw, outAmount: order.outAmount } })
          if (!impact) setMovedKey(key)
          else setError('The price would move too much for this amount. Try a smaller one.')
          return
        }
        const signed = await wallet.signSerializedTransaction(order.transaction)
        walletLog('buy: execute start', `${signed.length} chars, app ${AppState.currentState}`)
        const result = await executeWhenBack({ requestId: order.requestId, signedTransaction: signed })
        walletLog('buy: execute', `${result.status} ${result.signature?.slice(0, 8) ?? ''} ${result.error ?? ''}`)
        if (result.status !== 'Success' || !result.signature) {
          setFailed('The trade did not go through, so your USDC stayed in your wallet. Please try again.')
          return
        }
        sig = result.signature
      } else {
        // Quotes go stale fast: re-quote, and sign only if it is still the trade the sheet shows.
        const fresh = await getQuote(a.mint, amount)
        const drift = quoteDrift(fresh, quote.raw, a.mint, amount)
        if (drift === 'mismatch') throw new Error('quote_mismatch')
        units = outToTokens(fresh.outAmount, a.decimals)
        setQuote({ key, units, raw: fresh })
        if (drift) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
          if (drift === 'moved') setMovedKey(key)
          return
        }
        const tx = await getSwapTransaction(fresh, account.address)
        sig = await wallet.sendSerializedTransaction(tx)
      }
      setReceipt({ price, units })
      setSignature(sig)
      setPhase('confirming')
      // The chain needs a moment to settle: refresh the server-side portfolio a few times, without blocking.
      for (const ms of [2000, 5000, 10000, 30000])
        setTimeout(() => refreshPortfolioSoon(qc, account.address).catch(() => {}), ms)
      const outcome = await wallet.confirmTransaction(sig)
      if (outcome === 'failed') {
        setPhase('sheet')
        setFailed('The trade failed onchain, so your USDC stayed in your wallet. Please try again.')
        return
      }
      if (outcome === 'pending') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
        setPhase('late')
        return
      }
      // The buy is final onchain; a local history write failing must not turn it into a failure screen.
      await saveActivity({
        type: 'buy',
        assetId: a.id,
        symbol: a.symbol,
        name: a.name,
        usd: amount,
        signature: sig,
        at: Date.now(),
      }).catch(() => {})
      qc.invalidateQueries({ queryKey: ['activity'] })
      setPhase('done')
    } catch (e) {
      // The friendly screen hides the cause; the wallet log (You > Developer) and logcat keep it.
      walletLog('buy: failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e))
      if (isWalletCancel(e)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
        setCancelled(true)
        return
      }
      const msg = String((e as Error)?.message ?? '')
      const text = /^(You (have|need)|Buys from)/.test(msg) ? msg : friendlyError(e)
      // A funds shortfall keeps the user on the sheet. Anything else gets the failed screen.
      if (/^(You (have|need)|Buys from)/.test(text)) setError(text)
      else setFailed(text)
    } finally {
      setBusy(false)
    }
  }

  const name = a?.name.replace(' xStock', '') ?? 'asset'
  // Opened from an asset page: pop back to it. Opened cold (deep link): there's nothing to pop, go Home.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const solscan =
    signature && signature !== 'DEMO'
      ? () => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${signature}`)
      : undefined

  if (failed) return <BuyFailedMoment reason={failed} onRetry={() => setFailed('')} onClose={leave} />

  if (phase === 'confirming' || phase === 'late')
    return <BuyPendingMoment amount={`$${amount}`} late={phase === 'late'} onDone={leave} onSolscan={solscan} />

  if (phase === 'done')
    return (
      <BuySuccessMoment
        amount={`$${amount}`}
        price={receipt ? usd(receipt.price) : '—'}
        got={receipt ? `≈ ${(receipt.units * multiplier).toFixed(4)} ${a?.symbol ?? ''}` : '—'}
        onDone={leave}
        onSolscan={solscan}
      />
    )

  const usdc = portfolio?.usdc
  const pick = (v: number) => {
    Haptics.selectionAsync().catch(() => {})
    setAmount(v)
    setCustom(false)
  }
  const details: [string, ReactNode][] = [
    ['You pay', `${usd(amount)} USDC`],
    [
      'You get',
      quoteError ? (
        <T v="captionB" color={C.down}>
          Price unavailable
        </T>
      ) : quote ? (
        `≈ ${(quote.units * multiplier).toFixed(4)} ${a?.symbol}`
      ) : (
        <QuoteBone />
      ),
    ],
    ['Network fee', sponsored ? 'Free, Oto pays' : 'Paid in SOL'],
    ['Route', 'Jupiter'],
  ]
  const chip = (on: boolean) =>
    ({
      minHeight: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: on ? C.text : C.fill,
    }) as const

  return (
    <Sheet>
      {(close) => (
        <Animated.View
          layout={LinearTransition.duration(220).reduceMotion(ReduceMotion.System)}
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
                  Buy {name}
                </T>
                {a && (
                  <Parts parts={[a.symbol, usd(price)]} />
                )}
              </View>
              {demo !== 'off' && (
                <View
                  style={{
                    backgroundColor: C.fill,
                    borderRadius: 10,
                    paddingHorizontal: 8,
                    height: 24,
                    justifyContent: 'center',
                  }}
                >
                  <T v="captionB" color={C.text}>{`DEMO ${demo}`}</T>
                </View>
              )}
              <IconButton icon={X} label="Close" border onPress={close} />
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 48,
                backgroundColor: C.group,
                paddingLeft: 16,
                paddingRight: 8,
                borderRadius: 24,
                gap: 8,
              }}
            >
              <T color={C.muted}>Pay with</T>
              <T v="caption" color={C.muted} style={{ flex: 1, textAlign: 'right' }}>
                {usdc === undefined ? '' : `${usd(usdc)} available`}
              </T>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: C.card,
                  borderRadius: 18,
                  padding: 6,
                  paddingRight: 12,
                  gap: 8,
                }}
              >
                <Logo asset={{ kind: 'etf', symbol: 'USDC', logoUrl: USDC_LOGO }} size={24} />
                <T v="bodyB">USDC</T>
              </View>
            </View>

            <View style={{ alignItems: 'center', gap: 6 }}>
              {custom && (
                <Animated.View
                  entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}
                  style={{ alignSelf: 'stretch' }}
                >
                  <AmountRuler value={amount} min={MIN_USD} onChange={setAmount} />
                </Animated.View>
              )}
              <RollingAmount value={amount} />
              {custom && (
                <T v="caption" color={C.muted}>
                  Slide to pick an amount
                </T>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {PRESETS.map((v) => {
                const on = !custom && amount === v
                return (
                  <PressFeedback
                    key={v}
                    onPress={() => pick(v)}
                    haptic={false}
                    accessibilityRole="button"
                    accessibilityLabel={`${v} dollars`}
                    accessibilityState={{ selected: on }}
                    style={[chip(on), { flex: 1 }]}
                  >
                    <T v="captionB" color={on ? C.onPrimary : C.label}>{`$${v}`}</T>
                  </PressFeedback>
                )
              })}
              <PressFeedback
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {})
                  setCustom(true)
                }}
                accessibilityRole="button"
                accessibilityLabel="Other amount"
                haptic={false}
                accessibilityState={{ selected: custom }}
                style={[chip(custom), { flex: 2.1, paddingHorizontal: 4 }]}
              >
                <T v="captionB" color={custom ? C.onPrimary : C.label}>
                  Other amount
                </T>
              </PressFeedback>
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
                  <T color={C.muted} numberOfLines={1} style={{ flexShrink: 0, marginRight: 12 }}>
                    {k}
                  </T>
                  {typeof v === 'string' ? (
                    <T v="bodyB" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {v}
                    </T>
                  ) : (
                    v
                  )}
                </View>
              ))}
            </View>

            {!sponsored && (!portfolio || portfolio.sol < 0.005) && (
              <T v="caption" color={C.muted}>
                {needSol}
              </T>
            )}
            {!!quoteError && (
              <Animated.View
                entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <T v="caption" color={C.down} style={{ flex: 1 }}>
                  {quoteError}
                </T>
                <PressFeedback
                  onPress={retryQuote}
                  haptic={false}
                  accessibilityRole="button"
                  style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
                >
                  <T v="captionB" color={C.primary}>
                    Try again
                  </T>
                </PressFeedback>
              </Animated.View>
            )}
            {impactHigh && (
              <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}>
                <T v="caption" color={C.down} accessibilityLiveRegion="polite">
                  This amount would move the price too much. Try a smaller one.
                </T>
              </Animated.View>
            )}
            {movedKey === key && !impactHigh && (
              <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}>
                <T v="captionB" color={C.primary} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                  The price moved. Check the new amount and approve again.
                </T>
              </Animated.View>
            )}
            {cancelled && (
              <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}>
                <T v="caption" color={C.muted} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                  Cancelled. Nothing was sent.
                </T>
              </Animated.View>
            )}
            {!!error && (
              <View style={{ backgroundColor: C.fill, borderRadius: 16, padding: 12, gap: 8 }}>
                <T v="caption" color={C.down}>
                  {error}
                </T>
                {/^(You (have|need)|Buys from)/.test(error) && (
                  <Button label="Add funds" variant="secondary" small onPress={() => router.push('/receive')} />
                )}
              </View>
            )}
            <PrimaryButton
              label={
                busy ? 'Waiting for your wallet…' : wallet.account ? 'Approve in wallet' : 'Connect wallet and buy'
              }
              disabled={busy || !quote || impactHigh}
              onPress={confirm}
              style={{ minHeight: 56, borderRadius: 28 }}
            />
            {a && <Attribution />}
          </ScrollView>
        </Animated.View>
      )}
    </Sheet>
  )
}
