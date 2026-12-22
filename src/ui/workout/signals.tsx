import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Alert, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { type RestPhase, restStatus } from '../../domain/rest';
import { type WorkoutState, nextUp, pendingSignals } from '../../domain/workout';

type Name = (personId: string) => { name: string; color: string };

/**
 * Watches rest thresholds while the app is open. Fires only when the person who goes next crosses one
 * while nobody is mid-set; a threshold crossed during the other person's set just shows as "ready".
 * Renders the overlay that flashes once in that person's colour.
 */
export function RestSignals({ s, now, who }: { s: WorkoutState; now: number; who: Name }) {
  const prev = useRef<Record<string, RestPhase | 'none'>>({});
  const flash = useSharedValue(0);
  const tint = useSharedValue('transparent');

  useEffect(() => {
    const next = s.phase.kind === 'between' ? nextUp(s)?.person : undefined;
    for (const p of s.people) {
      const rest = s.rest[p];
      const st = rest ? restStatus(rest, now).phase : 'none';
      const before = prev.current[p];
      prev.current[p] = st;
      if (before === undefined || before === st || p !== next || (st !== 'canStart' && st !== 'go')) continue;
      // First threshold a light tap, second a stronger warning. No sound.
      if (st === 'go') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      tint.value = who(p).color;
      flash.value = withSequence(withTiming(0.45, { duration: 120 }), withTiming(0, { duration: 480 }));
    }
  }, [s, now, who, flash, tint]);

  const style = useAnimatedStyle(() => ({ opacity: flash.value, backgroundColor: tint.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]} />;
}

/** Reschedules the locked-phone notifications after every state change; finishing passes `null`. */
export async function syncRestNotifications(s: WorkoutState | null, who: Name) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!s) return;
  for (const sig of pendingSignals(s, Date.now())) {
    const { name } = who(sig.person);
    await Notifications.scheduleNotificationAsync({
      content: { title: sig.kind === 'go' ? `${name}, czas na serię` : `${name}, możesz zaczynać`, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: sig.at },
    });
  }
}

/** Asked once, at the first workout. Refusing blocks nothing. */
export async function askForNotificationsOnce() {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'undetermined') return;
  await new Promise<void>((resolve) =>
    Alert.alert('Sygnał przy zablokowanym telefonie', 'Gdy ekran jest zablokowany, apka da znać powiadomieniem, że kończy się przerwa.', [
      { text: 'Dalej', onPress: () => resolve() },
    ]),
  );
  await Notifications.requestPermissionsAsync();
}
