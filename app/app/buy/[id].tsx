import { usePortfolio } from '@/lib/use-portfolio'
import * as WebBrowser from 'expo-web-browser'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { FadeInDown, LinearTransition, ReduceMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { PressFeedback } from '@/components/PressFeedback'
import { BuyFailedMoment, BuySuccessMoment } from '@/components/moments'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { X } from 'lucide-react-native'
import { QuoteBone } from '@/components/skeletons'
import { AmountRuler, RollingAmount } from '@/components/AmountRuler'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/Button'
import { Attribution, IconButton, Logo, PrimaryButton, T, usd } from '@/components/ui'
import { C, SORA_CARD } from '@/constants/theme'
import { saveActivity } from '@/lib/activity'
import { simulateBuy, useDemoBuy } from '@/lib/demo'
import { refreshPortfolioSoon, useAsset, usePrices } from '@/lib/api'
import { getQuote, getSwapTransaction, outToTokens } from '@/lib/jupiter'
import { isWalletCancel } from '@/lib/wallet-error'

const PRESETS = [5, 10, 25, 50]

export function friendlyError(e: unknown): string {
  const m = String((e as Error)?.message ?? e).toLowerCase()
  if (m === 'quote_failed') return 'We could not get a price right now. Please try again in a moment.'
  if (m === 'swap_failed') return 'Jupiter could not build this trade. Try a different amount or try again soon.'
  if (/insufficient|simulat|0x1\b/.test(m)) return 'Not enough USDC in your wallet for this trade.'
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
  const [quoteState, setQuote] = useState<{ key: string; units: number; raw: unknown } | null>(null)
  const [quoteErr, setQuoteErr] = useState<{ key: string; msg: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const [signature, setSignature] = useState('')
  const [failed, setFailed] = useState('')
  const { data: demo = 'off' } = useDemoBuy()
  const valid = amount >= 1
  const multiplier = a?.multiplier ?? 1

  const key = `${id}:${amount}`
  const quote = quoteState?.key === key ? quoteState : null
  const quoteError = quoteErr?.key === key ? quoteErr.msg : ''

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
  }, [a, amount, valid, key])

  async function confirm() {
    if (!a || !quote) return
    setError('')
    setCancelled(false)
    setBusy(true)
    try {
      if (demo !== 'off') {
        setSignature(await simulateBuy(demo))
        return
      }
      if (portfolio && portfolio.usdc < amount)
        throw new Error(
          `You have ${portfolio.usdc.toFixed(2)} USDC but this needs ${amount}. Add USDC or pick a smaller amount.`,
        )
      if (portfolio && portfolio.sol < 0.005)
        throw new Error('You need a little SOL (about $1) in your wallet to pay the network fee.')
      const account = wallet.account ?? (await wallet.connect())
      // Quotes go stale fast: re-quote right before building the swap.
      const fresh = await getQuote(a.mint, amount)
      setQuote({ key, units: outToTokens(fresh.outAmount, a.decimals), raw: fresh })
      const tx = await getSwapTransaction(fresh, account.address)
      const sig = await wallet.sendSerializedTransaction(tx)
      await saveActivity({
        type: 'buy',
        assetId: a.id,
        symbol: a.symbol,
        name: a.name,
        usd: amount,
        signature: sig,
        at: Date.now(),
      })
      qc.invalidateQueries({ queryKey: ['activity'] })
      // The chain needs a moment to settle: refresh the server-side portfolio a few times, without blocking.
      for (const ms of [2000, 5000, 10000])
        setTimeout(() => refreshPortfolioSoon(qc, account.address).catch(() => {}), ms)
      setSignature(sig)
    } catch (e) {
      if (isWalletCancel(e)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
        setCancelled(true)
        return
      }
      const msg = String((e as Error)?.message ?? '')
      const text = /^You (have|need)/.test(msg) ? msg : friendlyError(e)
      // A funds shortfall keeps the user on the sheet. Anything else gets the failed screen.
      if (/^You (have|need)/.test(text)) setError(text)
      else setFailed(text)
    } finally {
      setBusy(false)
    }
  }

  const name = a?.name.replace(' xStock', '') ?? 'asset'
  // Opened from an asset page: pop back to it. Opened cold (deep link): there's nothing to pop, go Home.
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const done = !!signature

  if (failed) return <BuyFailedMoment reason={failed} onRetry={() => setFailed('')} onClose={leave} />

  if (done)
    return (
      <BuySuccessMoment
        amount={`$${amount}`}
        price={usd(price)}
        got={quote ? `${(quote.units * multiplier).toFixed(4)} ${a?.symbol ?? ''}` : '—'}
        onDone={leave}
        onSolscan={
          signature === 'DEMO' ? undefined : () => WebBrowser.openBrowserAsync(`https://solscan.io/tx/${signature}`)
        }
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
        <T v="captionB" color={C.onDownBg}>
          Price unavailable
        </T>
      ) : quote ? (
        `≈ ${(quote.units * multiplier).toFixed(4)} ${a?.symbol}`
      ) : (
        <QuoteBone />
      ),
    ],
    ['Network fee', 'Paid in SOL'],
    ['Route', 'Jupiter'],
  ]
  const chip = (on: boolean) =>
    ({
      minHeight: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: on ? C.primary : C.surfaceSkySoft,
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
            <View
              style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.borderSky }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {a && <Logo asset={a} size={40} />}
              <View style={{ flex: 1 }}>
                <T v="h2" numberOfLines={1}>
                  Buy {name}
                </T>
                {a && (
                  <T v="caption" color={C.muted} style={{ fontVariant: ['tabular-nums'] }}>
                    {a.symbol} · {usd(price)}
                  </T>
                )}
              </View>
              {demo !== 'off' && (
                <View
                  style={{
                    backgroundColor: C.softAccent,
                    borderRadius: 10,
                    paddingHorizontal: 8,
                    height: 24,
                    justifyContent: 'center',
                  }}
                >
                  <T v="captionB" color={C.text}>{`DEMO · ${demo}`}</T>
                </View>
              )}
              <IconButton icon={X} label="Close" border onPress={close} />
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 48,
                backgroundColor: C.surface,
                borderWidth: 1,
                borderColor: C.borderSky,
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
                  borderWidth: 1,
                  borderColor: C.borderSky,
                  borderRadius: 18,
                  padding: 6,
                  paddingRight: 12,
                  gap: 8,
                }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: C.softAccent,
                  }}
                >
                  <T v="captionB" color={C.primary}>
                    $
                  </T>
                </View>
                <T v="bodyB">USDC</T>
              </View>
            </View>

            {/* Amount: odometer digits; the ruler appears only for a custom amount */}
            <View style={{ alignItems: 'center', gap: 6 }}>
              {custom && (
                <Animated.View
                  entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}
                  style={{ alignSelf: 'stretch' }}
                >
                  <AmountRuler value={amount} onChange={setAmount} />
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
                    <T v="captionB" color={on ? C.onPrimary : C.text}>{`$${v}`}</T>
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
                <T v="captionB" color={custom ? C.onPrimary : C.text}>
                  Other amount
                </T>
              </PressFeedback>
            </View>

            {/* Receipt-style preview */}
            <View style={[SORA_CARD, { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 4 }]}>
              {details.map(([k, v], i) => (
                <View
                  key={k}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 44,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: C.borderSky,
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

            <T v="caption" color={C.muted}>
              You need a little SOL (about $1) in your wallet to pay the network fee.
            </T>
            {!!quoteError && (
              <T v="caption" color={C.onDownBg}>
                {quoteError}
              </T>
            )}
            {cancelled && (
              <Animated.View entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}>
                <T v="caption" color={C.muted} style={{ textAlign: 'center' }} accessibilityLiveRegion="polite">
                  Cancelled. Nothing was sent.
                </T>
              </Animated.View>
            )}
            {!!error && (
              <View style={{ backgroundColor: C.downBg, borderRadius: 16, padding: 12, gap: 8 }}>
                <T v="caption" color={C.onDownBg}>
                  {error}
                </T>
                {/^You (have|need)/.test(error) && (
                  <Button label="Add funds" variant="secondary" small onPress={() => router.push('/receive')} />
                )}
              </View>
            )}
            <PrimaryButton
              label={
                busy ? 'Waiting for your wallet…' : wallet.account ? 'Approve in wallet' : 'Connect wallet and buy'
              }
              disabled={busy || !quote}
              onPress={confirm}
            />
            {a && <Attribution />}
          </ScrollView>
        </Animated.View>
      )}
    </Sheet>
  )
}
