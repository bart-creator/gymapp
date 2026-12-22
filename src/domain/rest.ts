/** Rest is stored as wall-clock timestamps (ms); remaining time is always derived from `now`. */
export interface Rest {
  startedAt: number;
  minEndsAt: number | null;
  maxEndsAt: number;
}

export type RestPhase = 'resting' | 'canStart' | 'go';

export function startRest(now: number, restMinS: number | null, restMaxS: number): Rest {
  return {
    startedAt: now,
    minEndsAt: restMinS === null ? null : now + restMinS * 1000,
    maxEndsAt: now + restMaxS * 1000,
  };
}

export function restStatus(rest: Rest, now: number) {
  const phase: RestPhase =
    now >= rest.maxEndsAt ? 'go' : rest.minEndsAt !== null && now >= rest.minEndsAt ? 'canStart' : 'resting';
  return {
    phase,
    elapsedMs: now - rest.startedAt,
    /** Until the next threshold that has not passed yet; 0 once "go". */
    remainingMs: phase === 'resting' && rest.minEndsAt !== null ? rest.minEndsAt - now : Math.max(0, rest.maxEndsAt - now),
  };
}
