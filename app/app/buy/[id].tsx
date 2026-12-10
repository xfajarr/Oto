import { usePortfolio } from '@/lib/use-portfolio'
import * as WebBrowser from 'expo-web-browser'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { Otter } from '@/components/Otter'
import { BuyFailedMoment, BuySuccessMoment } from '@/components/moments'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { X } from 'lucide-react-native'
import { QuoteBone } from '@/components/skeletons'
import { AmountRuler, RollingAmount } from '@/components/AmountRuler'
import { Sheet } from '@/components/Sheet'
import { IconButton, Logo, PrimaryButton, T, usd } from '@/components/ui'
import { C } from '@/constants/theme'
import { saveActivity } from '@/lib/activity'
import { simulateBuy, useDemoBuy } from '@/lib/demo'
import { refreshPortfolioSoon, useAsset } from '@/lib/api'
import { getQuote, getSwapTransaction, outToTokens } from '@/lib/jupiter'

const PRESETS = [5, 10, 25, 50]

export function friendlyError(e: unknown): string {
  const m = String((e as Error)?.message ?? e).toLowerCase()
  if (m === 'quote_failed') return 'We could not get a price right now. Please try again in a moment.'
  if (m === 'swap_failed') return 'Jupiter could not build this trade. Try a different amount or try again soon.'
  if (/declin|reject|cancel|denied|user/.test(m)) return 'You cancelled it in your wallet. Nothing was spent.'
  if (/insufficient|simulat|0x1\b/.test(m)) return 'Not enough USDC in your wallet for this trade.'
  return 'Something went wrong and nothing was spent. Please try again.'
}

export default function Buy() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const qc = useQueryClient()
  const wallet = useSeekerWallet()
  const { data: a } = useAsset(id)
  const { data: portfolio } = usePortfolio(wallet.account?.address)
  const [amount, setAmount] = useState(10)
  const [custom, setCustom] = useState(false) // ruler only after the user asks for another amount
  const [quoteState, setQuote] = useState<{ key: string; units: number; raw: unknown } | null>(null)
  const [quoteErr, setQuoteErr] = useState<{ key: string; msg: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      const msg = String((e as Error)?.message ?? '')
      const text = /^You (have|need)/.test(msg) ? msg : friendlyError(e)
      // A wallet cancel is the user's choice: keep them on the sheet. Anything else gets the failed screen.
      if (/cancelled it/.test(text)) setError(text)
      else setFailed(text)
    } finally {
      setBusy(false)
    }
  }

  const name = a?.name.replace(' xStock', '') ?? 'asset'
  // Opened from an asset page: pop back to it. Opened cold (deep link): there's nothing to pop, go Home.
  const leave = () => (router.canGoBack() ? router.dismissAll() : router.replace('/'))
  const done = !!signature

  if (failed)
    return <BuyFailedMoment reason={`${failed} Nothing was spent.`} onRetry={() => setFailed('')} onClose={leave} />

  if (done)
    return (
      <BuySuccessMoment
        amount={`$${amount}`}
        price={usd(a?.priceUsd ?? 0)}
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
    ['Pay with', usdc !== undefined ? `USDC · ${usd(usdc)} available` : 'USDC'],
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
    ['Route', 'Jupiter'],
  ]
  const chip = (on: boolean) =>
    ({
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: on ? C.text : C.surface,
    }) as const

  return (
    <Sheet>
      {(close) => (
        <Animated.View
          layout={LinearTransition.duration(220)}
          style={{
            backgroundColor: C.card,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            paddingTop: 10,
            paddingHorizontal: 20,
            paddingBottom: Math.max(insets.bottom, 12) + 8,
            gap: 16,
          }}
        >
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {a && <Logo asset={a} size={40} />}
            <T v="h2" style={{ flex: 1 }} numberOfLines={1}>
              Buy {name}
            </T>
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
            <IconButton icon={X} label="Close" bg={C.surface} border={false} onPress={close} />
          </View>

          {/* Amount: odometer digits; the ruler appears only for a custom amount */}
          <View style={{ alignItems: 'center', gap: 6 }}>
            {custom && (
              <Animated.View entering={FadeInDown.duration(220)} style={{ alignSelf: 'stretch' }}>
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
                <Pressable
                  key={v}
                  onPress={() => pick(v)}
                  accessibilityRole="button"
                  accessibilityLabel={`${v} dollars`}
                  accessibilityState={{ selected: on }}
                  style={[chip(on), { flex: 1 }]}
                >
                  <T v="captionB" color={on ? '#FFFFFF' : C.text}>{`$${v}`}</T>
                </Pressable>
              )
            })}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {})
                setCustom(true)
              }}
              accessibilityRole="button"
              accessibilityLabel="Other amount"
              accessibilityState={{ selected: custom }}
              style={[chip(custom), { flex: 1.3 }]}
            >
              <T v="captionB" color={custom ? '#FFFFFF' : C.text}>
                Other
              </T>
            </Pressable>
          </View>

          {/* Receipt-style preview */}
          <View style={{ backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 16 }}>
            {details.map(([k, v], i) => (
              <View
                key={k}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  minHeight: 46,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.border,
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

          {!!error && (
            <View style={{ backgroundColor: C.downBg, borderRadius: 16, padding: 12 }}>
              <T v="caption" color={C.down}>
                {error}
              </T>
            </View>
          )}
          <PrimaryButton
            label={busy ? 'Waiting for your wallet…' : wallet.account ? 'Approve in wallet' : 'Connect wallet and buy'}
            disabled={busy || !quote}
            onPress={confirm}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: -4 }}>
            <Otter size={22} />
            <T v="caption" color={C.muted}>
              Otto never tells you to buy. The call is yours.
            </T>
          </View>
        </Animated.View>
      )}
    </Sheet>
  )
}
