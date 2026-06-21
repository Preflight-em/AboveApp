/**
 * Tab navigator — 3 visible tabs in RTL order (Home right, Planning centre, NOTAM left).
 */
import { Tabs } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

function icon(name: React.ComponentProps<typeof Feather>['name']) {
  return ({ color }: { color: string }) => (
    <Feather name={name} size={32} color={color} style={{ width: 48, height: 48, lineHeight: 48, textAlign: 'center', textAlignVertical: 'center' }} />
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.graphiteLight,
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: '#E2E8F0',
          paddingBottom: 8,
          paddingTop: 8,
          height: 80,
        },
        tabBarLabelStyle: {
          fontFamily: 'DMSans_500Medium',
          fontSize: 12,
          marginTop: 4,
        },
        tabBarItemStyle: {
          paddingVertical: 6,
        },
      }}
    >
      <Tabs.Screen name="notam"    options={{ title: 'NOTAM', tabBarIcon: icon('file-text') }} />
      <Tabs.Screen name="planning" options={{ title: 'תכנון', tabBarIcon: icon('navigation') }} />
      <Tabs.Screen name="index"    options={{ title: 'בית',   tabBarIcon: icon('home') }} />
      <Tabs.Screen name="check"    options={{ href: null }} />
      <Tabs.Screen name="log"      options={{ href: null }} />
      <Tabs.Screen name="profile"  options={{ href: null }} />
    </Tabs>
  );
}
