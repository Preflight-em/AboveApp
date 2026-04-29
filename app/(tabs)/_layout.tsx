/**
 * Tab navigator — all 5 tabs wired with icons.
 */
import { Tabs } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

function icon(name: React.ComponentProps<typeof Feather>['name']) {
  return ({ color }: { color: string }) => <Feather name={name} size={22} color={color} />;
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
          paddingBottom: 4,
          height: 58,
        },
        tabBarLabelStyle: {
          fontFamily: 'DMSans_500Medium',
          fontSize: 11,
        },
      }}
    >
      <Tabs.Screen name="index"    options={{ title: 'בית',    tabBarIcon: icon('home') }} />
      <Tabs.Screen name="planning" options={{ title: 'תכנון',  tabBarIcon: icon('navigation') }} />
      <Tabs.Screen name="check"    options={{ href: null }} />
      <Tabs.Screen name="notam"    options={{ title: 'NOTAM',    tabBarIcon: icon('file-text') }} />
      <Tabs.Screen name="log"      options={{ title: 'היסטוריה', tabBarIcon: icon('clock') }} />
      <Tabs.Screen name="profile"  options={{ href: null }} />
    </Tabs>
  );
}
