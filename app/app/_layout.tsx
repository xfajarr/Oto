import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold'
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold'
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold'
import { useFonts } from 'expo-font'
import { useCallback, useState } from 'react'
import { Stack } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { Splash } from '@/components/Splash'
import { SampleBanner } from '@/components/ui'
import { C, F } from '@/constants/theme'
import { useOnboarded } from '@/lib/onboarding'

function RootStack() {
  const { data: onboarded } = useOnboarded()
  if (onboarded === undefined) return null
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Protected guard={!onboarded}>
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="asset/[id]"
          options={{
            presentation: 'transparentModal',
            animation: 'none',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="voice-lab" />
        <Stack.Screen name="voices" />
        <Stack.Screen name="article" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="activity" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="radio" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="call" options={{ presentation: 'fullScreenModal', animation: 'fade_from_bottom' }} />
        <Stack.Screen
          name="receive"
          options={{
            presentation: 'transparentModal',
            animation: 'none', // <Sheet> animates backdrop + sheet itself
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="buy/[id]"
          options={{
            presentation: 'transparentModal',
            animation: 'none', // <Sheet> animates it
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="sell/[id]"
          options={{
            presentation: 'transparentModal',
            animation: 'none', // <Sheet> animates it
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
      </Stack.Protected>
    </Stack>
  )
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [F.body]: Nunito_600SemiBold,
    [F.bold]: Nunito_700Bold,
    [F.black]: Nunito_800ExtraBold,
  })
  const [splash, setSplash] = useState(true)
  const hideSplash = useCallback(() => setSplash(false), [])
  if (!loaded && !error) return null
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProviders>
        <StatusBar style="dark" />
        <RootStack />
        <SampleBanner />
        {splash && <Splash onDone={hideSplash} />}
      </AppProviders>
    </GestureHandlerRootView>
  )
}
