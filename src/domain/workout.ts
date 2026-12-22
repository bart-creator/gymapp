import { type Rest, startRest } from './rest';
import type { SetKind, WorkoutItem } from './types';

export interface PersonSets {
  /** Warm-up and working sets done so far. */
  done: number;
  /** Answer to "Robisz trzecią?"; null = not asked yet (counts as yes). */
  wantsExtra: boolean | null;
}

export type Phase =
  | { kind: 'warmup' }
  /** Waiting for "Zaczynam". `last` is the set just finished, if any. */
  | { kind: 'between'; last: { person: string; itemId: string } | null }
  | { kind: 'set'; person: string; itemId: string }
  | { kind: 'finished' };

/** Whole in-progress workout. Plain JSON: saved after every event, so a killed app resumes exactly here. */
export interface WorkoutState {
  /** Starter first. */
  people: string[];
  active: string[];
  /** Main part in its current order. */
  items: WorkoutItem[];
  /** Check-only activation drills: checked sets per item (0–2), shared by everyone. */
  warmup: Record<string, number>;
  sets: Record<string, Record<string, PersonSets>>;
  skipped: string[];
  rest: Record<string, Rest | null>;
  phase: Phase;
  /** When someone finished before the other person (ms). Absent in workouts saved by older versions. */
  endedAt?: Record<string, number>;
  /** State before the last finished set, for "Cofnij ostatnią serię". */
  undo: WorkoutState | null;
}

export type WorkoutEvent =
  | { type: 'setWarmup'; itemId: string; checks: number }
  | { type: 'startMain' }
  | { type: 'start' }
  | { type: 'done'; now: number }
  | { type: 'answerExtra'; itemId: string; person: string; yes: boolean }
  | { type: 'skipItem'; itemId: string }
  | { type: 'reorder'; itemIds: string[] }
  | { type: 'swapPeople' }
  | { type: 'endFor'; person: string; now: number }
  | { type: 'undo' }
  | { type: 'finish' };

export function createWorkout(items: WorkoutItem[], people: string[]): WorkoutState {
  const main = items.filter((i) => !i.checkOnly);
  const warmup = Object.fromEntries(items.filter((i) => i.checkOnly).map((i) => [i.id, 0]));
  return {
    people,
    active: [...people],
    items: main,
    warmup,
    sets: Object.fromEntries(
      main.map((i) => [i.id, Object.fromEntries(people.map((p) => [p, { done: 0, wantsExtra: null }]))]),
    ),
    skipped: [],
    rest: Object.fromEntries(people.map((p) => [p, null])),
    phase: Object.keys(warmup).length > 0 ? { kind: 'warmup' } : { kind: 'between', last: null },
    undo: null,
  };
}

function targetSets(item: WorkoutItem, ps: PersonSets): number {
  return item.warmupSets + (ps.wantsExtra === false ? item.minSets : item.maxSets);
}

export function hasSetsLeft(s: WorkoutState, item: WorkoutItem, person: string): boolean {
  const ps = s.sets[item.id][person];
  return s.active.includes(person) && !s.skipped.includes(item.id) && ps.done < targetSets(item, ps);
}

/** The exercise in progress: the first one where anyone still has sets. */
export function currentItem(s: WorkoutState): WorkoutItem | null {
  return s.items.find((i) => s.active.some((p) => hasSetsLeft(s, i, p))) ?? null;
}

/** Who does the next set, and of what. null = nothing left. */
export function nextUp(s: WorkoutState): { person: string; item: WorkoutItem } | null {
  const item = currentItem(s);
  if (!item) return null;
  const last = s.phase.kind === 'between' ? s.phase.last : null;
  // Within an exercise people alternate; a new exercise starts in the wheel's order.
  const order =
    last && last.itemId === item.id
      ? [...s.people.filter((p) => p !== last.person), last.person]
      : s.people;
  const person = order.find((p) => hasSetsLeft(s, item, p));
  return person ? { person, item } : null;
}

/** Kind and 1-based number of the set this person does next in this item. */
export function setInfo(s: WorkoutState, itemId: string, person: string): { kind: SetKind; setIndex: number } {
  const item = s.items.find((i) => i.id === itemId)!;
  const done = s.sets[itemId][person].done;
  return done < item.warmupSets
    ? { kind: 'warmup', setIndex: done + 1 }
    : { kind: 'working', setIndex: done - item.warmupSets + 1 };
}

/** True when this person has done the minimum of a "2–3" exercise and has not said whether a third follows. */
export function needsExtraAnswer(s: WorkoutState, itemId: string, person: string): boolean {
  const item = s.items.find((i) => i.id === itemId)!;
  const ps = s.sets[itemId][person];
  const working = ps.done - item.warmupSets;
  return item.minSets < item.maxSets && ps.wantsExtra === null && working >= item.minSets && working < item.maxSets;
}

/** Everyone who still owes an answer about the extra set of the current exercise, asked until they give one. */
export function extraQuestions(s: WorkoutState): { person: string; itemId: string }[] {
  const item = s.phase.kind === 'between' ? currentItem(s) : null;
  if (!item) return [];
  return s.people.filter((p) => s.active.includes(p) && needsExtraAnswer(s, item.id, p)).map((person) => ({ person, itemId: item.id }));
}

export function reduce(s: WorkoutState, e: WorkoutEvent): WorkoutState {
  switch (e.type) {
    case 'setWarmup':
      if (!(e.itemId in s.warmup)) return s;
      return { ...s, warmup: { ...s.warmup, [e.itemId]: Math.max(0, Math.min(2, e.checks)) } };

    case 'startMain':
      return s.phase.kind === 'warmup' ? { ...s, phase: { kind: 'between', last: null } } : s;

    case 'start': {
      if (s.phase.kind !== 'between') return s;
      const next = nextUp(s);
      if (!next) return { ...s, phase: { kind: 'finished' } };
      return {
        ...s,
        rest: { ...s.rest, [next.person]: null },
        phase: { kind: 'set', person: next.person, itemId: next.item.id },
      };
    }

    case 'done': {
      if (s.phase.kind !== 'set') return s;
      const { person, itemId } = s.phase;
      const item = s.items.find((i) => i.id === itemId)!;
      const ps = s.sets[itemId][person];
      return {
        ...s,
        sets: { ...s.sets, [itemId]: { ...s.sets[itemId], [person]: { ...ps, done: ps.done + 1 } } },
        rest: { ...s.rest, [person]: startRest(e.now, item.restMinS, item.restMaxS) },
        phase: { kind: 'between', last: { person, itemId } },
        undo: { ...s, undo: null },
      };
    }

    case 'answerExtra': {
      const ps = s.sets[e.itemId]?.[e.person];
      if (!ps) return s;
      return {
        ...s,
        sets: { ...s.sets, [e.itemId]: { ...s.sets[e.itemId], [e.person]: { ...ps, wantsExtra: e.yes } } },
      };
    }

    case 'skipItem': {
      if (!s.sets[e.itemId] || s.skipped.includes(e.itemId)) return s;
      const inProgress = s.phase.kind === 'set' && s.phase.itemId === e.itemId;
      return {
        ...s,
        skipped: [...s.skipped, e.itemId],
        phase: inProgress ? { kind: 'between', last: null } : s.phase,
      };
    }

    case 'reorder': {
      const byId = new Map(s.items.map((i) => [i.id, i]));
      if (e.itemIds.length !== s.items.length || !e.itemIds.every((id) => byId.has(id))) {
        throw new Error('reorder must list every item exactly once');
      }
      return { ...s, items: e.itemIds.map((id) => byId.get(id)!) };
    }

    case 'swapPeople':
      return { ...s, people: [...s.people].reverse() };

    case 'endFor': {
      if (!s.active.includes(e.person)) return s;
      const active = s.active.filter((p) => p !== e.person);
      const wasDoingSet = s.phase.kind === 'set' && s.phase.person === e.person;
      return {
        ...s,
        active,
        endedAt: { ...s.endedAt, [e.person]: e.now },
        rest: { ...s.rest, [e.person]: null },
        phase: active.length === 0 ? { kind: 'finished' } : wasDoingSet ? { kind: 'between', last: null } : s.phase,
      };
    }

    case 'undo': {
      // Only the set is taken back: skips, a new order or someone leaving since then stay.
      const u = s.undo;
      if (u?.phase.kind !== 'set') return s;
      const { person, itemId } = u.phase;
      const canRedo = s.active.includes(person) && !s.skipped.includes(itemId);
      return {
        ...s,
        sets: { ...s.sets, [itemId]: { ...s.sets[itemId], [person]: u.sets[itemId][person] } },
        rest: Object.fromEntries(s.people.map((p) => [p, s.active.includes(p) ? u.rest[p] : null])),
        phase: canRedo ? u.phase : { kind: 'between', last: null },
        undo: null,
      };
    }

    case 'finish':
      return { ...s, phase: { kind: 'finished' } };
  }
}

/** Did this person do at least one set, and the minimum of every exercise that was not skipped? */
export function personComplete(s: WorkoutState, person: string): boolean {
  return s.items.some((i) => s.sets[i.id][person].done > 0) && s.items.every((i) => s.skipped.includes(i.id) || s.sets[i.id][person].done >= i.warmupSets + i.minSets);
}

/**
 * Rest signals to schedule for a locked phone: only for whoever goes next, and only while nobody
 * is mid-set (a signal during the other person's set would be noise). Thresholds already passed are left out.
 */
export function pendingSignals(s: WorkoutState, now: number): { person: string; at: number; kind: 'canStart' | 'go' }[] {
  if (s.phase.kind !== 'between') return [];
  const next = nextUp(s);
  const rest = next ? s.rest[next.person] : null;
  if (!next || !rest) return [];
  const out: { person: string; at: number; kind: 'canStart' | 'go' }[] = [];
  if (rest.minEndsAt !== null && rest.minEndsAt > now) out.push({ person: next.person, at: rest.minEndsAt, kind: 'canStart' });
  if (rest.maxEndsAt > now) out.push({ person: next.person, at: rest.maxEndsAt, kind: 'go' });
  return out;
}
