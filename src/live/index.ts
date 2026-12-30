import { requireOptionalNativeModule } from 'expo';

import type { LiveCard } from '../domain/live';

type Factory = typeof import('./workout-activity').default;

let factory: Factory | null | undefined;

const supported = () => !!requireOptionalNativeModule('ExpoWidgets');

/** The native module exists only in a real build, not in Expo Go; there this whole feature is skipped. */
function getFactory(): Factory | null {
  if (factory === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- load only where the native module exists
    factory = supported() ? (require('./workout-activity').default as Factory) : null;
  }
  return factory;
}

/**
 * Shows, updates or removes the workout card on the lock screen and in the Dynamic Island. `null` ends it.
 * One card lives through the whole workout, because iOS lets an app start one only while it is open.
 * Failures (e.g. Live Activities turned off) are ignored.
 */
export async function syncLiveCard(card: LiveCard | null) {
  try {
    const f = getFactory();
    if (!f) return;
    const running = f.getInstances();
    if (!card) {
      await Promise.all(running.map((a) => a.end('immediate')));
      return;
    }
    // The end of the rest is the "stale" moment: iOS redraws the card then, with the app asleep.
    const stale = card.mode === 'rest' ? new Date(card.endsAt) : undefined;
    if (running.length) await running[0].update(card, stale);
    else f.start(card, 'gymapp://workout', stale);
  } catch {
    // The notification still covers a locked phone.
  }
}

/** Taps on "Zaczynam" and "Zrobione" on the card (iOS 17+). `action` is the card's `action`. */
export function onLiveAction(listener: (action: string) => void): () => void {
  if (!supported()) return () => {};
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- load only where the native module exists
  const { addUserInteractionListener } = require('expo-widgets') as typeof import('expo-widgets');
  const sub = addUserInteractionListener((e) => listener(e.target));
  return () => sub.remove();
}
