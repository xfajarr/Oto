import { fireEvent, render } from '@testing-library/react-native'
import { BackHandler, DeviceEventEmitter, Pressable } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sheet } from '@/components/Sheet'

const route = vi.hoisted(() => ({
  focused: true,
  router: { back: vi.fn(), canGoBack: () => true },
}))

vi.mock('expo-router', () => ({
  useRouter: () => route.router,
  useNavigation: () => ({ isFocused: () => route.focused }),
}))

// The test preset predates the v3 hooks: the drag gesture is a no-op here and the detector just renders its child.
vi.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: () => ({}),
}))

vi.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: () => void) => callback(),
}))

vi.mock('@/components/PressFeedback', async () => ({
  PressFeedback: (await import('react-native')).Pressable,
}))

afterEach(() => {
  route.focused = true
  route.router.back.mockClear()
})

describe('full-height Sheet', () => {
  it('leaves Android Back to the route above it and resumes after Buy closes', async () => {
    const stackBack = vi.fn(() => true)
    const fallback = BackHandler.addEventListener('hardwareBackPress', stackBack)
    try {
      await render(<Sheet fullHeight>{() => null}</Sheet>)

      route.focused = false
      DeviceEventEmitter.emit('hardwareBackPress')
      expect(stackBack).toHaveBeenCalledTimes(1)
      expect(route.router.back).not.toHaveBeenCalled()

      const buy = await render(<Sheet>{() => null}</Sheet>)
      DeviceEventEmitter.emit('hardwareBackPress')
      expect(route.router.back).toHaveBeenCalledTimes(1)
      await buy.unmount()

      route.focused = true
      DeviceEventEmitter.emit('hardwareBackPress')
      expect(route.router.back).toHaveBeenCalledTimes(2)
      expect(stackBack).toHaveBeenCalledTimes(1)
    } finally {
      fallback.remove()
    }
  })

  it('closes the asset sheet from its close control', async () => {
    const screen = await render(
      <Sheet fullHeight>
        {(close) => <Pressable accessibilityRole="button" accessibilityLabel="Close asset" onPress={close} />}
      </Sheet>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Close asset' }))
    expect(route.router.back).toHaveBeenCalledTimes(1)
  })
})
