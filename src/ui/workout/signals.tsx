import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Alert, StyleSheet, Vibration } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { type RestPhase, restStatus } from '../../domain/rest';
import { type WorkoutState, nextUp, pendingSignals } from '../../domain/workout';
import { getMeta, setMeta } from '../../sync/engine';
import { localSql } from '../../sync/local';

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
      // Full vibration, felt from a pocket or a bench: once = you may start, three times = time for the set. No sound.
      if (st === 'go') Vibration.vibrate([0, 700, 700]);
      else Vibration.vibrate();
      tint.set(who(p).color);
      flash.set(withSequence(withTiming(0.45, { duration: 120 }), withTiming(0, { duration: 480 })));
    }
  }, [s, now, who, flash, tint]);

  const style = useAnimatedStyle(() => ({ opacity: flash.get(), backgroundColor: tint.get() }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]} />;
}

/** How a locked phone signals. Kept on this phone only. */
export type LockedSignal = 'vibrate' | 'sound';
const LOCKED_SIGNAL = 'locked_signal';

export async function getLockedSignal(): Promise<LockedSignal> {
  return (await getMeta(localSql, LOCKED_SIGNAL)) === 'sound' ? 'sound' : 'vibrate';
}
export const setLockedSignal = (v: LockedSignal) => setMeta(localSql, LOCKED_SIGNAL, v);

/** iOS vibrates only for a notification that has a sound, so "vibrate" plays a silent file. */
const content = (signal: LockedSignal, title: string, body: string): Notifications.NotificationContentInput => ({
  title,
  body,
  sound: signal === 'sound' ? 'default' : 'silent.wav',
  // A workout often runs with a Focus on; the rest signal is the one thing that should get through.
  interruptionLevel: 'timeSensitive',
  threadIdentifier: 'rest',
});

const TITLE = {
  canStart: (name: string) => `${name}, możesz zaczynać`,
  go: (name: string) => `${name}, czas na serię`,
  reminder: (name: string) => `${name}, przerwa już minęła`,
} as const;

let latestSync = 0;
let queue: Promise<void> = Promise.resolve();

/**
 * Reschedules the locked-phone notifications after every state change; finishing passes `null`.
 * One at a time and only the newest state counts, so quick taps never leave an old signal behind.
 */
export function syncRestNotifications(s: WorkoutState | null, who: Name, body = ''): Promise<void> {
  const mine = ++latestSync;
  queue = queue
    .then(async () => {
      if (mine !== latestSync) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.dismissAllNotificationsAsync();
      if (!s) return;
      const signal = await getLockedSignal();
      for (const sig of pendingSignals(s, Date.now())) {
        if (mine !== latestSync) return; // the newer call clears whatever was scheduled so far
        await Notifications.scheduleNotificationAsync({
          content: content(signal, TITLE[sig.kind](who(sig.person).name), body),
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: sig.at },
        });
      }
    })
    .catch(() => {}); // signals are a convenience: they never stop a workout
  return queue;
}

/** Settings: a trial signal in 5 seconds, time enough to lock the phone. false = notifications are off. */
export async function tryLockedSignal(): Promise<boolean> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: content(await getLockedSignal(), 'Próba sygnału', 'Tak apka da znać, że przerwa się skończyła.'),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5 },
  });
  return true;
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
