import { Tabs } from 'expo-router/js-tabs';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { color, font } from '@/ui/theme';

function TabIcon({ name, tint }: { name: SymbolViewProps['name']; tint: ColorValue }) {
  return <SymbolView name={name} tintColor={tint} size={26} />;
}

/** Solid tab bar on the iron ground: no glass. Hidden during a workout (that screen sits outside the tabs). */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: color.ground },
        tabBarStyle: { backgroundColor: color.ground, borderTopColor: color.line },
        tabBarActiveTintColor: color.chalk,
        tabBarInactiveTintColor: color.faint,
        tabBarLabelStyle: { fontFamily: font.textMedium, fontSize: 12 },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Dziś', tabBarIcon: ({ color: c }) => <TabIcon name="calendar" tint={c} /> }} />
      <Tabs.Screen
        name="exercises"
        options={{ title: 'Ćwiczenia', tabBarIcon: ({ color: c }) => <TabIcon name="figure.strengthtraining.traditional" tint={c} /> }}
      />
      <Tabs.Screen name="progress" options={{ title: 'Postęp', tabBarIcon: ({ color: c }) => <TabIcon name="chart.line.uptrend.xyaxis" tint={c} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Ustawienia', tabBarIcon: ({ color: c }) => <TabIcon name="gearshape" tint={c} /> }} />
    </Tabs>
  );
}
