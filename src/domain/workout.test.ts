import { SEED_PLAN } from '../db/seed-data';
import { restStatus } from './rest';
import type { Day, WorkoutItem } from './types';
import {
  type WorkoutState,
  createWorkout,
  currentItem,
  extraQuestions,
  needsExtraAnswer,
  nextUp,
  pendingSignals,
  personComplete,
  reduce,
  setInfo,
} from './workout';

const P = 'przemek';
const B = 'bartek';

function planItems(day: Day): WorkoutItem[] {
  return SEED_PLAN.filter((i) => i.day === day).map((i) => ({
    id: `${day}-${i.position}`,
    exerciseId: i.slug,
    checkOnly: i.checkOnly,
    warmupSets: i.warmupSets,
    minSets: i.minSets,
    maxSets: i.maxSets,
    restMinS: i.restMinS,
    restMaxS: i.restMaxS,
  }));
}

type Step = { person: string; itemId: string; kind: string; setIndex: number };

/** Plays the workout to the end; `extra` answers "Robisz trzecią?" (default: no). */
function playAll(
  s: WorkoutState,
  opts: { extra?: (person: string, itemId: string) => boolean; roundTrip?: boolean } = {},
) {
  const steps: Step[] = [];
  let now = 0;
  if (s.phase.kind === 'warmup') s = reduce(s, { type: 'startMain' });
  for (let guard = 0; guard < 500; guard++) {
    if (opts.roundTrip) s = JSON.parse(JSON.stringify(s)); // app killed and reopened
    if (s.phase.kind === 'finished') return { s, steps };
    if (s.phase.kind === 'between') {
      s = reduce(s, { type: 'start' });
      continue;
    }
    if (s.phase.kind === 'set') {
      const { person, itemId } = s.phase;
      steps.push({ person, itemId, ...setInfo(s, itemId, person) });
      now += 30_000;
      s = reduce(s, { type: 'done', now });
      if (needsExtraAnswer(s, itemId, person)) {
        s = reduce(s, { type: 'answerExtra', itemId, person, yes: opts.extra?.(person, itemId) ?? false });
      }
    }
  }
  throw new Error('workout did not finish');
}

const whoFor = (steps: Step[], itemId: string) => steps.filter((x) => x.itemId === itemId).map((x) => x.person);

describe('together loop', () => {
  test('alternates A, B, A, B with equal sets, warm-up set first', () => {
    const { steps } = playAll(createWorkout(planItems(1), [P, B]));
    expect(whoFor(steps, '1-2')).toEqual([P, B, P, B, P, B, P, B]);
    const deadliftP = steps.filter((x) => x.itemId === '1-2' && x.person === P);
    expect(deadliftP.map((x) => `${x.kind}${x.setIndex}`)).toEqual(['warmup1', 'working1', 'working2', 'working3']);
    // check-only drills are not in the loop
    expect(steps.some((x) => x.itemId === '1-1a')).toBe(false);
  });

  test('starter order holds for every exercise', () => {
    const { steps } = playAll(createWorkout(planItems(2), [B, P]));
    for (const id of ['2-2', '2-3', '2-4']) expect(whoFor(steps, id)[0]).toBe(B);
  });

  test('one does the third set, the other does not', () => {
    const { steps } = playAll(createWorkout(planItems(1), [P, B]), { extra: (p) => p === P });
    expect(whoFor(steps, '1-8')).toEqual([P, B, P, B, P]);
  });

  test('unequal sets: the one with sets left goes again', () => {
    const { steps } = playAll(createWorkout(planItems(1), [P, B]), { extra: (p) => p === B });
    expect(whoFor(steps, '1-8')).toEqual([P, B, P, B, B]);
  });

  test('asks about the third set only after the minimum', () => {
    let s = reduce(createWorkout(planItems(1), [P]), { type: 'startMain' });
    while (currentItem(s)?.id !== '1-8') {
      s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 0 });
    }
    s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 0 });
    expect(needsExtraAnswer(s, '1-8', P)).toBe(false);
    s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 0 });
    expect(needsExtraAnswer(s, '1-8', P)).toBe(true);
  });

  test('solo is the same loop with one person', () => {
    const { steps } = playAll(createWorkout(planItems(2), [B]));
    expect(new Set(steps.map((x) => x.person))).toEqual(new Set([B]));
    expect(whoFor(steps, '2-2')).toHaveLength(3);
  });

  test('Day 1 and Day 2 run to the end together', () => {
    for (const day of [1, 2] as const) {
      const { s, steps } = playAll(createWorkout(planItems(day), [P, B]));
      expect(s.phase.kind).toBe('finished');
      const expected = planItems(day)
        .filter((i) => !i.checkOnly)
        .reduce((n, i) => n + 2 * (i.warmupSets + i.minSets), 0);
      expect(steps).toHaveLength(expected);
    }
  });
});

describe('rest', () => {
  const at = (s: WorkoutState, person: string, now: number) => restStatus(s.rest[person]!, now);

  // Deadlift: rest 120–180 s. P finishes at t=0, then B does a set.
  function afterPDone() {
    let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
    s = reduce(s, { type: 'start' });
    return reduce(s, { type: 'done', now: 0 });
  }

  test('B finishes before, during and after the end of A rest: A is next every time', () => {
    for (const bDoneAt of [60_000, 150_000, 200_000]) {
      let s = reduce(afterPDone(), { type: 'start' });
      expect(s.phase).toMatchObject({ kind: 'set', person: B });
      s = reduce(s, { type: 'done', now: bDoneAt });
      expect(nextUp(s)?.person).toBe(P);
      expect(at(s, P, bDoneAt).phase).toBe(bDoneAt < 120_000 ? 'resting' : bDoneAt < 180_000 ? 'canStart' : 'go');
    }
  });

  test('"Zaczynam" is never blocked by rest, and clears that rest', () => {
    let s = afterPDone();
    s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 1_000 });
    s = reduce(s, { type: 'start' }); // P starts 1 s into a 120 s rest
    expect(s.phase).toMatchObject({ kind: 'set', person: P });
    expect(s.rest[P]).toBeNull();
    expect(s.rest[B]).not.toBeNull();
  });

  test('two thresholds', () => {
    const s = afterPDone();
    expect(at(s, P, 0)).toMatchObject({ phase: 'resting', remainingMs: 120_000 });
    expect(at(s, P, 119_999).phase).toBe('resting');
    expect(at(s, P, 120_000)).toMatchObject({ phase: 'canStart', remainingMs: 60_000 });
    expect(at(s, P, 180_000)).toMatchObject({ phase: 'go', remainingMs: 0 });
  });

  test('one threshold: only "go"', () => {
    const rest = { startedAt: 0, minEndsAt: null, maxEndsAt: 120_000 };
    expect(restStatus(rest, 119_000)).toMatchObject({ phase: 'resting', remainingMs: 1_000 });
    expect(restStatus(rest, 120_000).phase).toBe('go');
  });

  test('10 minutes in the background is computed from the clock', () => {
    const s = JSON.parse(JSON.stringify(afterPDone())) as WorkoutState;
    expect(at(s, P, 600_000)).toMatchObject({ phase: 'go', elapsedMs: 600_000, remainingMs: 0 });
  });

  test('rest travels with the person to the next exercise', () => {
    let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
    for (let i = 0; i < 8; i++) s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: i * 1000 });
    expect(currentItem(s)?.id).toBe('1-3');
    expect(s.rest[B]!.startedAt).toBe(7000);
    expect(s.rest[P]!.startedAt).toBe(6000);
  });
});

describe('menu actions mid-exercise', () => {
  function midDeadlift() {
    let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
    for (let i = 0; i < 3; i++) s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: i });
    return s; // P: 2 sets, B: 1 set, B is next
  }

  test('skip moves everyone to the next exercise', () => {
    const s = reduce(midDeadlift(), { type: 'skipItem', itemId: '1-2' });
    expect(nextUp(s)).toMatchObject({ person: P, item: { id: '1-3' } });
  });

  test('skip during a set returns to the start button', () => {
    let s = reduce(midDeadlift(), { type: 'start' });
    s = reduce(s, { type: 'skipItem', itemId: '1-2' });
    expect(s.phase).toEqual({ kind: 'between', last: null });
  });

  test('reorder puts a later exercise next, current one comes back after', () => {
    let s = midDeadlift();
    const ids = s.items.map((i) => i.id);
    s = reduce(s, { type: 'reorder', itemIds: ['1-5', ...ids.filter((id) => id !== '1-5')] });
    expect(currentItem(s)?.id).toBe('1-5');
    expect(() => reduce(s, { type: 'reorder', itemIds: ids.slice(1) })).toThrow();
  });

  test('undo restores the state before the last set', () => {
    const before = reduce(midDeadlift(), { type: 'start' });
    const after = reduce(before, { type: 'done', now: 99 });
    const undone = reduce(after, { type: 'undo' });
    expect(undone).toEqual({ ...before, undo: null }); // one level: "the last set"
    expect(undone.sets['1-2'][B].done).toBe(1);
  });

  test('swap people changes the order for the next exercise', () => {
    const s = reduce(midDeadlift(), { type: 'swapPeople' });
    expect(s.people).toEqual([B, P]);
  });
});

test('Bartek ends halfway, Przemek finishes solo with sets kept', () => {
  let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
  for (let i = 0; i < 9; i++) s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: i });
  s = reduce(s, { type: 'start' }); // B is mid-set on squat
  expect(s.phase).toMatchObject({ person: B });
  s = reduce(s, { type: 'endFor', person: B, now: 99 });
  expect(s.phase).toEqual({ kind: 'between', last: null });
  expect(s.sets['1-2'][B].done).toBe(4);
  expect(s.endedAt).toEqual({ [B]: 99 });
  const { s: end, steps } = playAll(s);
  expect(end.phase.kind).toBe('finished');
  expect(steps.every((x) => x.person === P)).toBe(true);
});

test('ending for the last person finishes the workout', () => {
  const s = reduce(createWorkout(planItems(1), [P]), { type: 'endFor', person: P, now: 1 });
  expect(s.phase.kind).toBe('finished');
});

test('resume after the app is killed in every state gives the same workout', () => {
  const a = playAll(createWorkout(planItems(1), [P, B]), { extra: (p) => p === P });
  const b = playAll(createWorkout(planItems(1), [P, B]), { extra: (p) => p === P, roundTrip: true });
  expect(b.steps).toEqual(a.steps);
  expect(JSON.parse(JSON.stringify(b.s))).toEqual(JSON.parse(JSON.stringify(a.s)));
});

test('warm-up checklist is shared and capped at two', () => {
  let s = createWorkout(planItems(1), [P, B]);
  expect(Object.keys(s.warmup)).toEqual(['1-1a', '1-1b', '1-1c', '1-1d']);
  s = reduce(s, { type: 'setWarmup', itemId: '1-1a', checks: 5 });
  expect(s.warmup['1-1a']).toBe(2);
});

describe('phase 3 helpers', () => {
  test('personComplete: minimum sets, skipped exercises do not block', () => {
    let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
    expect(personComplete(s, P)).toBe(false);
    const { s: end } = playAll(s);
    expect(personComplete(end, P)).toBe(true);
    for (const i of s.items) s = reduce(s, { type: 'skipItem', itemId: i.id });
    expect(personComplete(s, B)).toBe(false); // everything skipped: the app asks
    const oneSet = reduce(reduce(createWorkout(planItems(1), [P]), { type: 'startMain' }), { type: 'start' });
    s = reduce(oneSet, { type: 'done', now: 0 });
    for (const i of s.items) s = reduce(s, { type: 'skipItem', itemId: i.id });
    expect(personComplete(s, P)).toBe(true);
  });

  test('pendingSignals: next person only, nothing during a set, past thresholds dropped', () => {
    let s = reduce(reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' }), { type: 'start' });
    expect(pendingSignals(s, 0)).toEqual([]); // P is mid-set
    s = reduce(s, { type: 'done', now: 0 }); // P rests 120–180 s, B is next and has no rest
    expect(pendingSignals(s, 0)).toEqual([]);
    s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 10_000 }); // P is next
    expect(pendingSignals(s, 10_000)).toEqual([
      { person: P, at: 120_000, kind: 'canStart' },
      { person: P, at: 180_000, kind: 'go' },
    ]);
    expect(pendingSignals(s, 150_000)).toEqual([{ person: P, at: 180_000, kind: 'go' }]);
    expect(pendingSignals(reduce(s, { type: 'start' }), 10_000)).toEqual([]);
  });
});

test('undo takes back only the set, not what happened after it', () => {
  let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
  s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 0 });
  s = reduce(s, { type: 'skipItem', itemId: '1-7' });
  s = reduce(s, { type: 'swapPeople' });
  s = reduce(s, { type: 'endFor', person: B, now: 5 });
  const u = reduce(s, { type: 'undo' });
  expect(u).toMatchObject({ active: [P], skipped: ['1-7'], people: [B, P], phase: { kind: 'set', person: P, itemId: '1-2' }, undo: null });
  expect(u.sets['1-2'][P].done).toBe(0);
  expect(u.rest).toEqual({ [P]: null, [B]: null });

  // The exercise was skipped since: the set goes, but nobody is sent back into it.
  const skipped = reduce(reduce(s, { type: 'skipItem', itemId: '1-2' }), { type: 'undo' });
  expect(skipped.phase).toEqual({ kind: 'between', last: null });
  expect(skipped.sets['1-2'][P].done).toBe(0);
});

test('"Robisz trzecią?" stays until that person answers, and "no" works right before their set', () => {
  let s = reduce(createWorkout(planItems(1), [P, B]), { type: 'startMain' });
  for (const i of s.items) if (i.id !== '1-8') s = reduce(s, { type: 'skipItem', itemId: i.id });
  const set = () => (s = reduce(reduce(s, { type: 'start' }), { type: 'done', now: 0 }));
  set();
  set();
  expect(extraQuestions(s)).toEqual([]);
  set();
  expect(extraQuestions(s).map((q) => q.person)).toEqual([P]);
  set(); // B did a set before P answered
  expect(extraQuestions(s).map((q) => q.person)).toEqual([P, B]);
  s = reduce(s, { type: 'answerExtra', itemId: '1-8', person: P, yes: false });
  expect(nextUp(s)?.person).toBe(B);
  s = reduce(s, { type: 'answerExtra', itemId: '1-8', person: B, yes: false });
  expect(extraQuestions(s)).toEqual([]);
  expect(nextUp(s)).toBeNull();
});
