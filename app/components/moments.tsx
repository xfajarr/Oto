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
    otter: 'happy' as const,
  },
  {
    title: 'Otto reads you the news every morning.',
    body: 'About a minute. You just listen.',
    otter: 'talk' as const,
    phones: true,
  },
  { title: 'Calm by design.', body: 'No charts to stare at all day.', otter: 'happy' as const },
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
      otter={s.otter}
      phones={s.phones}
      title={s.title}
      body={s.body}
      step={{ index: step, count: ONBOARDING.length }}
      actions={
        last ? (
          <>
            <Button label="Connect wallet" onPress={onConnect} />
            <Button label="Maybe later" variant="ghost" color={C.darkAccent} onPress={onLater} />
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

/** Failed buy: plain reason, reassurance that nothing was spent, and a way back. */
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
      details={[['Spent', '$0.00']]}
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
      title="You're all caught up"
      body="That was your Morning Radio. See you tomorrow."
      stats={
        <>
          <StatCard label="Assets" value={String(assets)} icon={Layers} color={C.darkAccent} />
          <StatCard label="Minutes" value={String(minutes)} icon={Clock} color={C.softAccent} />
          <StatCard label="Calm days" value={calm === null ? '0' : String(calm)} icon={Leaf} color="#5FD3A5" />
        </>
      }
      actions={<Button label="Done" onPress={onDone} />}
    />
  )
}
