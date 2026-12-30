import { type LiveItem, liveAction, liveCard } from './live';
import type { WorkoutItem } from './types';
import { createWorkout, reduce } from './workout';

const item: WorkoutItem = { id: 'sq', exerciseId: 'sq', checkOnly: false, warmupSets: 0, minSets: 2, maxSets: 3, restMinS: 120, restMaxS: 180 };
const view: LiveItem = { exercise: 'Przysiad', loadType: 'barbell', measure: 'reps', warmupReps: 5, repsMin: 5, repsMax: 7, perSide: false };
const look = (over: Partial<LiveItem> = {}, loadG: number | null = 40_000) => ({
  person: (id: string) => ({ name: id, color: '#fff' }),
  item: () => ({ ...view, ...over }),
  loadG,
});
const start = (people = ['P', 'B'], over: Partial<WorkoutItem> = {}) => createWorkout([{ ...item, ...over }], people);

test('before the first set: ready, with no countdown', () => {
  expect(liveCard(start(), 0, look())).toMatchObject({ mode: 'ready', name: 'P', detail: 'Seria 1 z 2–3 · 40 kg', short: '1/3', goal: '5–7', endsAt: 0, note: null });
});

test('during a set: the person lifting, and when the other one may start', () => {
  let s = reduce(start(), { type: 'start' });
  expect(liveCard(s, 0, look())).toMatchObject({ mode: 'set', name: 'P', note: 'B: gotowy' });
  s = reduce(reduce(s, { type: 'done', now: 0 }), { type: 'start' });
  expect(liveCard(s, 1000, look())!.note).toMatch(/^P: może od \d\d:\d\d$/);
  expect(liveCard(s, 121_000, look())!.note).toBe('P: gotowy');
});

test('rest counts for the next person and becomes ready once it is over', () => {
  const s = reduce(reduce(start(['P']), { type: 'start' }), { type: 'done', now: 1000 });
  expect(liveCard(s, 2000, look())).toMatchObject({ mode: 'rest', startedAt: 1000, minEndsAt: 121_000, endsAt: 181_000, detail: 'Seria 2 z 2–3 · 40 kg' });
  expect(liveCard(s, 181_000, look())).toMatchObject({ mode: 'ready', endsAt: 0, note: null });
});

test('loads read like the app: assisted, band, bodyweight, unknown, warm-up', () => {
  const s = start();
  expect(liveCard(s, 0, look({ loadType: 'assisted' }, 30_000))!.detail).toBe('Seria 1 z 2–3 · wsp. 30 kg');
  expect(liveCard(s, 0, look({ loadType: 'band' }))!.detail).toBe('Seria 1 z 2–3');
  expect(liveCard(s, 0, look({ loadType: 'bodyweight' }, 2500))!.detail).toBe('Seria 1 z 2–3 · +2,5 kg');
  expect(liveCard(s, 0, look({}, null))!.detail).toBe('Seria 1 z 2–3');
  expect(liveCard(start(['P'], { warmupSets: 1 }), 0, look())).toMatchObject({ detail: 'Rozgrzewka · 40 kg', short: 'R', goal: '5' });
});

test('the action changes with every step, so an old button never matches', () => {
  let s = start(['P']);
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    seen.add(liveAction(s)!);
    s = reduce(s, { type: 'start' });
    seen.add(liveAction(s)!);
    s = reduce(s, { type: 'done', now: 0 });
  }
  expect(seen.size).toBe(6);
  expect(liveAction(s)).toBeNull();
  expect(liveCard(s, 0, look())).toBeNull();
});
