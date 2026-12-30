import { formatKg } from './format';
import type { LoadType, Measure } from './types';
import { type WorkoutState, nextUp, setInfo } from './workout';

/** What the lock screen and the Dynamic Island show. Plain JSON: it leaves the app's process. Times are epoch ms. */
export type LiveCard = {
  /** `rest` turns into "ready" on the phone by itself once `endsAt` passes. */
  mode: 'rest' | 'ready' | 'set';
  name: string;
  /** The person's colour, a hex string. */
  color: string;
  exercise: string;
  /** "Seria 2 z 3 · 40 kg" */
  detail: string;
  /** "2/3" for the smallest places, "R" for a warm-up set. */
  short: string;
  /** "5–7" */
  goal: string;
  goalUnit: string;
  startedAt: number;
  /** First threshold, "Możesz zaczynać"; null when the plan has one rest value. */
  minEndsAt: number | null;
  endsAt: number;
  /** One quiet line: when this person may start, or who goes next. */
  note: string | null;
  /** Names the exact set the button acts on, so a late or double tap does nothing. */
  action: string;
};

export interface LiveItem {
  exercise: string;
  loadType: LoadType;
  measure: Measure;
  warmupReps: number | null;
  repsMin: number;
  repsMax: number;
  perSide: boolean;
}

/** The set the card is about: the one in progress, or the one coming up. null when there is nothing to show. */
export function liveSet(s: WorkoutState): { person: string; itemId: string } | null {
  if (s.phase.kind === 'set') return { person: s.phase.person, itemId: s.phase.itemId };
  if (s.phase.kind !== 'between') return null;
  const next = nextUp(s);
  return next ? { person: next.person, itemId: next.item.id } : null;
}

/** Changes with every step of the workout. */
export function liveAction(s: WorkoutState): string | null {
  const up = liveSet(s);
  return up ? `${s.phase.kind}:${up.itemId}:${up.person}:${s.sets[up.itemId][up.person].done}` : null;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });

function loadText(loadType: LoadType, loadG: number | null): string | null {
  if (loadType === 'band' || !loadG) return null;
  if (loadType === 'assisted') return `wsp. ${formatKg(loadG)} kg`;
  return `${loadType === 'bodyweight' ? '+' : ''}${formatKg(loadG)} kg`;
}

export function liveCard(
  s: WorkoutState,
  now: number,
  look: {
    person: (id: string) => { name: string; color: string };
    item: (id: string) => LiveItem;
    /** Weight expected for this set, if known. */
    loadG: number | null;
  },
): LiveCard | null {
  const up = liveSet(s);
  if (!up) return null;
  const plan = s.items.find((i) => i.id === up.itemId)!;
  const it = look.item(up.itemId);
  const { kind, setIndex } = setInfo(s, up.itemId, up.person);
  const wantsExtra = s.sets[up.itemId][up.person].wantsExtra;
  const total =
    wantsExtra === null && plan.minSets < plan.maxSets && setIndex <= plan.minSets
      ? `${plan.minSets}–${plan.maxSets}`
      : String(wantsExtra === false ? plan.minSets : plan.maxSets);
  const warmup = kind === 'warmup';
  const load = loadText(it.loadType, look.loadG);

  const inSet = s.phase.kind === 'set';
  const rest = inSet ? null : s.rest[up.person];
  const resting = !!rest && rest.maxEndsAt > now;

  let note: string | null = null;
  if (resting && rest.minEndsAt !== null) note = `Możesz od ${clock(rest.minEndsAt)}`;
  if (inSet) {
    const other = s.active.find((p) => p !== up.person);
    const otherRest = other ? s.rest[other] : null;
    const from = otherRest ? (otherRest.minEndsAt ?? otherRest.maxEndsAt) : 0;
    if (other) note = `${look.person(other).name}: ${from > now ? `może od ${clock(from)}` : 'gotowy'}`;
  }

  return {
    mode: inSet ? 'set' : resting ? 'rest' : 'ready',
    ...look.person(up.person),
    exercise: it.exercise,
    detail: [warmup ? 'Rozgrzewka' : `Seria ${setIndex} z ${total}`, load].filter(Boolean).join(' · '),
    short: warmup ? 'R' : `${setIndex}/${wantsExtra === false ? plan.minSets : plan.maxSets}`,
    goal: warmup ? String(it.warmupReps ?? it.repsMax) : it.repsMin === it.repsMax ? `${it.repsMax}` : `${it.repsMin}–${it.repsMax}`,
    goalUnit: `${it.measure === 'seconds' ? 'sekund' : 'powtórzeń'}${it.perSide ? ' na stronę' : ''}`,
    startedAt: resting ? rest.startedAt : 0,
    minEndsAt: resting ? rest.minEndsAt : null,
    endsAt: resting ? rest.maxEndsAt : 0,
    note,
    action: liveAction(s)!,
  };
}
