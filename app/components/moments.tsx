import { Clock, Layers, Leaf } from 'lucide-react-native'
import { Button } from '@/components/Button'
import { Moment } from '@/components/Moment'
import { ResultScreen } from '@/components/ResultScreen'
import { StatCard } from '@/components/ds'
import { C } from '@/constants/theme'

export const ONBOARDING = [
  {
    title: 'Own a slice of Nvidia, Apple and gold.',
    body: 'From $5. Tokenized stocks on Solana, bought with USDC.',
  },
  {
    title: 'Otto reads you the news every morning.',
    body: 'About a minute. You just listen.',
    phones: true,
  },
  { title: 'Calm by design.', body: 'No charts to stare at all day.' },
]

export function OnboardingMoment({
  step,
  onNext,
  onConnect,
  onLater,
}: {
  step: number
  onNext: () => void
  onConnect: () => void
  onLater: () => void
}) {
  const s = ONBOARDING[step]
  const last = step === ONBOARDING.length - 1
  return (
    <Moment
      key={step}
      phones={s.phones}
      title={s.title}
      body={s.body}
      step={{ index: step, count: ONBOARDING.length }}
      actions={
        last ? (
          <>
            <Button label="Connect wallet" onPress={onConnect} />
            <Button label="Maybe later" variant="ghost" onPress={onLater} />
          </>
        ) : (
          <Button label="Continue" onPress={onNext} />
        )
      }
    />
  )
}

export function BuySuccessMoment({
  amount,
  price,
  got,
  onDone,
  onSolscan,
}: {
  amount: string
  price: string
  got: string
  onDone: () => void
  onSolscan?: () => void
}) {
  return (
    <ResultScreen
      kind="success"
      title="It's yours!"
      body="Its news joins your Morning Radio from tomorrow."
      details={[
        ['You paid', amount],
        ['Price', price],
        ['You got', got],
      ]}
      actions={
        <>
          <Button label="Done" onPress={onDone} />
          {onSolscan && <Button label="View on Solscan" variant="ghost" onPress={onSolscan} />}
        </>
      }
    />
  )
}

/** Sent, not yet confirmed: no success until the chain says so. `late` = gave up waiting, the user checks later. */
export function BuyPendingMoment({
  amount,
  late,
  onDone,
  onSolscan,
}: {
  amount: string
  late: boolean
  onDone: () => void
  onSolscan?: () => void
}) {
  return (
    <ResultScreen
      kind="pending"
      title={late ? 'Still confirming' : 'Confirming…'}
      body={
        late
          ? 'Your order was sent but hasn’t confirmed yet. Check your wallet in a minute.'
          : 'Your order is on its way. This takes a few seconds.'
      }
      details={[
        ['You pay', amount],
        ['Status', late ? 'Not confirmed yet' : 'Confirming'],
      ]}
      actions={
        late ? (
          <>
            <Button label="Done" onPress={onDone} />
            {onSolscan && <Button label="View on Solscan" variant="ghost" onPress={onSolscan} />}
          </>
        ) : (
          onSolscan && <Button label="View on Solscan" variant="ghost" onPress={onSolscan} />
        )
      }
    />
  )
}

/** Failed buy: plain reason, reassurance that no USDC was spent, and a way back. */
export function BuyFailedMoment({
  reason,
  onRetry,
  onClose,
}: {
  reason: string
  onRetry: () => void
  onClose: () => void
}) {
  return (
    <ResultScreen
      kind="error"
      title="That didn't go through"
      body={reason}
      details={[['USDC spent', '$0.00']]}
      actions={
        <>
          <Button label="Try again" onPress={onRetry} />
          <Button label="Close" variant="ghost" onPress={onClose} />
        </>
      }
    />
  )
}

export function RadioDoneMoment({
  assets,
  minutes,
  calm,
  onDone,
}: {
  assets: number
  minutes: number
  calm: number | null
  onDone: () => void
}) {
  return (
    <Moment
      night
      phones
      title="You're all caught up"
      body="That was your Morning Radio. See you tomorrow."
      stats={
        <>
          <StatCard label="Assets" value={String(assets)} icon={Layers} color={C.darkAccent} />
          <StatCard label="Minutes" value={String(minutes)} icon={Clock} color={C.softAccent} />
          <StatCard label="Calm days" value={calm === null ? '0' : String(calm)} icon={Leaf} color={C.darkAccent} />
        </>
      }
      actions={<Button label="Done" variant="white" onPress={onDone} />}
    />
  )
}
