import * as Haptics from 'expo-haptics'
import { Image } from 'expo-image'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Label, T, compact, usd } from '@/components/ui'
import { C, F } from '@/constants/theme'
import type { AssetDetail } from '@/lib/api'

const XSTOCKS_LOGO = require('@/assets/issuers/xstocks.png')
export const isXStock = (a: Pick<AssetDetail, 'issuer'>) => /xstocks/i.test(a.issuer)

// Reading rhythm for this page: navy body text at 16/25, bold only for numbers.
const P = { fontFamily: F.body, fontSize: 16, lineHeight: 25, color: C.text } as const
const Num = ({ children }: { children: string }) => <Text style={{ fontFamily: F.black }}>{children}</Text>

type Stat = { key: string; label: string; value: string; help: string }

/** Three key numbers, big and plain. Tap one to read what it means in one sentence. */
export function KeyNumbers({ a }: { a: AssetDetail }) {
  const [open, setOpen] = useState<string | null>(null)
  const s = a.stats
  const sym = a.symbol
  const stats = [
    s?.marketCapUsd != null && {
      key: 'size',
      label: 'Market size',
      value: compact(s.marketCapUsd),
      help: `The total value of every ${sym} token that exists right now.`,
    },
    s?.volume24hUsd != null && {
      key: 'traded',
      label: 'Traded in 24h',
      value: compact(s.volume24hUsd),
      help: `How much ${sym} changed hands in the last 24 hours. More trading usually means easier buying and selling.`,
    },
    s?.holders != null && {
      key: 'holders',
      label: 'Holders',
      value: Intl.NumberFormat('en-US', { notation: s.holders >= 100_000 ? 'compact' : 'standard' }).format(s.holders),
      help: `Wallets that hold ${sym} today.`,
    },
  ].filter(Boolean) as Stat[]
  if (!stats.length) return null
  const shown = stats.find((x) => x.key === open)

  return (
    <View style={{ gap: 12 }}>
      <Label>Key numbers</Label>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {stats.map((x) => {
          const on = x.key === open
          return (
            <Pressable
              key={x.key}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {})
                setOpen(on ? null : x.key)
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={`${x.label}, ${x.value}. Tap for what this means`}
              style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontFamily: F.headBold, fontSize: 22, lineHeight: 28, color: C.text }} numberOfLines={1}>
                {x.value}
              </Text>
              <T v="caption" color={on ? C.text : C.muted}>
                {x.label}
              </T>
            </Pressable>
          )
        })}
      </View>
      {shown ? (
        <Animated.View entering={FadeIn.duration(160)} key={shown.key}>
          <Text style={P}>{shown.help}</Text>
        </Animated.View>
      ) : (
        <T v="caption" color={C.muted}>
          Tap a number to see what it means.
        </T>
      )}
    </View>
  )
}

/** Token vs the real share and trading hours: two short sentences, one number in bold each. */
export function HowItTrades({ a, price }: { a: AssetDetail; price: number }) {
  const name = a.name.replace(' xStock', '')
  const stock = a.referencePriceUsd
  const gap = stock ? (price / stock - 1) * 100 : null
  return (
    <View style={{ gap: 12 }}>
      <Label>How it trades</Label>
      {stock != null && gap != null && (
        <Text style={P}>
          One real {name} share is <Num>{usd(stock)}</Num>
          {a.marketOpen ? '' : ' at the last close'}.{' '}
          {Math.abs(gap) < 0.05 ? (
            'This token is level with it.'
          ) : (
            <>
              This token is <Num>{`${Math.abs(gap).toFixed(1)}%`}</Num> {gap > 0 ? 'above' : 'below'} it.
            </>
          )}
        </Text>
      )}
      <Text style={P}>
        The US market is {a.marketOpen ? 'open now' : 'closed now'}.{' '}
        {a.tradingHours === '24/7' ? 'This token trades any time, weekends too.' : 'This token trades on weekdays.'}
      </Text>
    </View>
  )
}

/** Who issues it and what you actually hold, in plain words. */
export function WhatYouOwn({ a }: { a: AssetDetail }) {
  const xs = isXStock(a)
  return (
    <View style={{ gap: 12 }}>
      <Label>What you own</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {xs && (
          <Image
            source={XSTOCKS_LOGO}
            style={{ width: 36, height: 36, borderRadius: 10 }}
            accessibilityLabel="xStocks logo"
          />
        )}
        <View style={{ flex: 1 }}>
          <T v="bodyB">{xs ? 'xStocks by Backed' : a.issuer}</T>
          <T v="caption" color={C.muted}>
            {xs ? 'Tokenized stocks on Solana' : 'Issuer of this token'}
          </T>
        </View>
      </View>
      {a.explainer.length > 0 && <Text style={P}>{a.explainer.join(' ')}</Text>}
    </View>
  )
}

/** Tiny issuer mark for headers and rows. */
export function XStocksMark({ size = 14 }: { size?: number }) {
  return (
    <Image
      source={XSTOCKS_LOGO}
      style={{ width: size, height: size, borderRadius: size / 4 }}
      accessibilityLabel="xStocks"
    />
  )
}
