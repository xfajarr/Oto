import { fireEvent, render } from '@testing-library/react-native'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FloatingTabBar } from '@/components/FloatingTabBar'

const push = vi.hoisted(() => vi.fn())
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('expo-haptics', () => ({ impactAsync: async () => {}, ImpactFeedbackStyle: { Light: 'light' } }))
vi.mock('@/components/PressFeedback', async () => ({ PressFeedback: (await import('react-native')).Pressable }))
vi.mock('@/components/OttoArt', () => ({ OttoArt: () => null }))
vi.mock('@/components/ui', () => ({ GLIDE: { duration: 0 } }))
vi.mock('@/components/TabIcons', () => ({
  TabIcon: () => null,
  isTab: (name: string) => ['index', 'discover', 'news', 'profile'].includes(name),
}))
// The screen changes when the pill's slide lands; here the slide lands at once.
vi.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: (...a: unknown[]) => void, ...args: unknown[]) => fn(...args) }))

const titles = { index: 'Home', discover: 'Discover', news: 'News', profile: 'You' }
const navigateToTab = vi.fn()
const bar = (index: number) => {
  const routes = Object.keys(titles).map((name) => ({ key: name, name }))
  const props = {
    state: { index, routes },
    descriptors: Object.fromEntries(Object.entries(titles).map(([name, title]) => [name, { options: { title } }])),
    emitter: { emit: () => ({ defaultPrevented: false }) },
    navigateToTab,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  }
  return <FloatingTabBar {...(props as unknown as ComponentProps<typeof FloatingTabBar>)} />
}

beforeEach(() => {
  navigateToTab.mockClear()
  push.mockClear()
})

describe('FloatingTabBar', () => {
  it('shows the four tabs, opens the tapped one and Ask Otto opens the call', async () => {
    const view = await render(bar(0))
    expect(view.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual(['Home', 'Discover', 'News', 'You'])
    await fireEvent.press(view.getByLabelText('News'))
    expect(navigateToTab).toHaveBeenCalledWith('news')
    await fireEvent.press(view.getByLabelText('Ask Otto'))
    expect(push).toHaveBeenCalledWith('/call')
  })

  it('marks the open tab and does not reopen it', async () => {
    const view = await render(bar(3))
    expect(view.getAllByRole('tab').map((tab) => tab.props.accessibilityState.selected)).toEqual([false, false, false, true])
    await fireEvent.press(view.getByLabelText('You'))
    expect(navigateToTab).not.toHaveBeenCalled()
  })
})
