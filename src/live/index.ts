import { requireOptionalNativeModule } from 'expo';

import type { RestActivityProps } from './rest-activity';

type Factory = typeof import('./rest-activity').default;

let factory: Factory | null | undefined;

/** The native module exists only in a real build, not in Expo Go; there this whole feature is skipped. */
function getFactory(): Factory | null {
  if (factory === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- load only where the native module exists
    factory = requireOptionalNativeModule('ExpoWidgets') ? (require('./rest-activity').default as Factory) : null;
  }
  return factory;
}

/**
 * Shows, updates or removes the rest countdown on the lock screen and in the Dynamic Island.
 * `null` ends it (a set started, the workout finished). Failures (e.g. Live Activities turned off) are ignored.
 */
export async function syncRestActivity(props: RestActivityProps | null) {
  const f = getFactory();
  if (!f) return;
  try {
    const running = f.getInstances();
    if (!props) {
      await Promise.all(running.map((a) => a.end('immediate')));
      return;
    }
    const stale = new Date(props.endsAt + 10 * 60_000);
    if (running.length) await running[0].update(props, stale);
    else f.start(props, 'gymapp://workout', stale);
  } catch {
    // The notification still covers a locked phone.
  }
}

export type { RestActivityProps };
