import { Tabs } from 'expo-router'
import { useReducedMotion } from 'react-native-reanimated'
import { FloatingTabBar } from '@/components/FloatingTabBar'

export default function TabsLayout() {
  const reducedMotion = useReducedMotion()
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: reducedMotion ? 'none' : 'shift' }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="news" options={{ title: 'News' }} />
      <Tabs.Screen name="profile" options={{ title: 'You' }} />
    </Tabs>
  )
}
