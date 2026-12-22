import { Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold } from '@expo-google-fonts/barlow';
import {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  useFonts,
} from '@expo-google-fonts/barlow-condensed';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { addNetworkStateListener } from 'expo-network';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { db, expoDb } from '@/db/client';
import migrations from '@/db/migrations/migrations';
import { seed } from '@/db/repo';
import { syncSafely } from '@/sync/run';
import { color, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';

SplashScreen.preventAutoHideAsync();

// With the app open, rest signals are haptics and a flash; the notification is only for a locked phone.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });
  const migrated = useMigrations(expoDb, migrations);
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<Error | null>(null);

  useEffect(() => {
    if (migrated.success) seed(db).then(() => setSeeded(true), setSeedError);
  }, [migrated.success]);

  const error = migrated.error ?? seedError;
  const ready = fontsLoaded && seeded;
  useEffect(() => {
    if (ready || error) SplashScreen.hideAsync();
  }, [ready, error]);

  // Sync on open, when the app comes back, and when the network returns (chapter 13). Never blocks the UI.
  useEffect(() => {
    if (!ready) return;
    syncSafely();
    const app = AppState.addEventListener('change', (s) => s === 'active' && syncSafely());
    const net = addNetworkStateListener((n) => n.isInternetReachable && syncSafely());
    return () => {
      app.remove();
      net.remove();
    };
  }, [ready]);

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: color.ground, justifyContent: 'center', padding: space.xl, gap: space.m }}>
        <Txt variant="title">Nie udało się otworzyć bazy na telefonie.</Txt>
        <Txt color={color.muted}>Zamknij apkę i otwórz ją jeszcze raz. Szczegóły: {error.message}</Txt>
      </View>
    );
  }
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.ground } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="wheel" options={{ animation: 'fade' }} />
        <Stack.Screen name="workout" options={{ gestureEnabled: false }} />
        <Stack.Screen name="summary" options={{ gestureEnabled: false }} />
        <Stack.Screen name="plan-item/[id]" />
        <Stack.Screen name="library" options={{ presentation: 'modal' }} />
        <Stack.Screen name="history/[id]" />
      </Stack>
    </GestureHandlerRootView>
  );
}
