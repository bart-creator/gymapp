import { useSyncExternalStore } from 'react';

import { getMeta, pendingCount, setMeta, syncNow } from './engine';
import { localSql } from './local';
import { uploadPendingMedia } from './media';
import { supabase, supabaseRemote } from './supabase';

export type SyncStatus = {
  /** off: not configured; unpaired: no household yet; waiting: last try failed, data safe on the phone. */
  state: 'off' | 'unpaired' | 'idle' | 'syncing' | 'waiting';
  lastAt: number | null;
  pending: number;
  error: string | null;
};

let status: SyncStatus = { state: supabase ? 'idle' : 'off', lastAt: null, pending: 0, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncStatus>) => {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
};

export function useSyncStatus() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

let running: Promise<void> | null = null;

/** After a workout, on app open, when the network comes back, and by hand. One at a time; never throws. */
export function syncSafely(): Promise<void> {
  running ??= (async () => {
    try {
      const household = await getMeta(localSql, 'household_id');
      const lastAt = Number((await getMeta(localSql, 'last_sync_at')) ?? 0) || null;
      if (!supabase) return set({ state: 'off', lastAt });
      if (!household) return set({ state: 'unpaired', lastAt, pending: await pendingCount(localSql) });
      set({ state: 'syncing' });
      // A film that will not upload must not hold back the workouts; it is reported after they are safe.
      const mediaError = await uploadPendingMedia(household).then(() => null, (e: Error) => e);
      await syncNow(localSql, supabaseRemote);
      const now = Date.now();
      await setMeta(localSql, 'last_sync_at', String(now));
      if (mediaError) throw mediaError;
      set({ state: 'idle', lastAt: now, pending: await pendingCount(localSql), error: null });
    } catch (e) {
      // A paused free project, no signal or a timeout all look the same: wait calmly, retry later.
      set({ state: 'waiting', error: (e as Error).message, pending: await pendingCount(localSql).catch(() => status.pending) });
    } finally {
      running = null;
    }
  })();
  return running;
}
