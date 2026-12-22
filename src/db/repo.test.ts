/** @jest-environment node */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sqlite-proxy';

import { nextUp, reduce, setInfo } from '../domain/workout';
import { coachSheet } from '../export/coach';
import * as repo from './repo';
import * as schema from './schema';

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

/** Real SQLite (Node's built-in) behind the same Drizzle schema and the app's own migrations. */
function testDb(): repo.DB {
  const sqlite = new DatabaseSync(':memory:');
  const dir = join(__dirname, 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    for (const stmt of readFileSync(join(dir, f), 'utf8').split('--> statement-breakpoint')) sqlite.exec(stmt);
  }
  const db = drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      if (method === 'run') {
        stmt.run(...params);
        return { rows: [] };
      }
      stmt.setReturnArrays(true);
      const rows = stmt.all(...params) as unknown[];
      return { rows: method === 'get' ? (rows[0] as unknown[]) : rows } as { rows: unknown[] };
    },
    { schema },
  );
  return db as unknown as repo.DB;
}

async function seeded() {
  const db = testDb();
  await repo.seed(db, 1);
  const people = await repo.getPeople(db);
  const id = (slug: string) => people.find((p) => p.slug === slug)!.id;
  return { db, P: id('przemek'), B: id('bartek') };
}

/** Plays a whole workout through the database, reloading state from SQLite before every step. */
async function playThroughDb(db: repo.DB, workoutId: string) {
  let now = 1000;
  for (let guard = 0; guard < 500; guard++) {
    let s = (await repo.activeWorkout(db))!.state;
    if (s.phase.kind === 'finished') return;
    if (s.phase.kind === 'warmup') s = reduce(s, { type: 'startMain' });
    else if (s.phase.kind === 'between') s = nextUp(s) ? reduce(s, { type: 'start' }) : reduce(s, { type: 'finish' });
    else {
      const { person, itemId } = s.phase;
      await repo.logSet(db, { workoutItemId: itemId, personId: person, ...setInfo(s, itemId, person), loadG: 40_000, reps: 6, seconds: null, difficulty: null }, now);
      s = reduce(s, { type: 'done', now: (now += 1000) });
    }
    await repo.saveState(db, workoutId, s);
  }
  throw new Error('did not finish');
}

test('seed runs once: 23 exercises, both days, two people, cycle 1', async () => {
  const { db } = await seeded();
  await repo.seed(db);
  expect(await db.select().from(schema.exercises)).toHaveLength(23);
  expect(await db.select().from(schema.planItems)).toHaveLength(24);
  expect(await repo.getPeople(db)).toHaveLength(2);
  expect((await repo.currentCycle(db)).number).toBe(1);
});

test('a whole "Razem" workout and a solo one run through the database', async () => {
  const { db, P, B } = await seeded();
  const { workoutId } = await repo.startWorkout(db, 1, [P, B], 10);
  await expect(repo.startWorkout(db, 2, [P])).rejects.toThrow();
  await playThroughDb(db, workoutId);
  const sets = await repo.setsForWorkout(db, workoutId);
  expect(sets).toHaveLength(2 * (4 + 4 + 3 + 3 + 3 + 3 + 3)); // unanswered "Robisz trzecią?" counts as yes
  expect(sets.filter((x) => x.kind === 'warmup')).toHaveLength(4);
  await repo.finishWorkout(db, workoutId, { [P]: true, [B]: true });
  expect(await repo.activeWorkout(db)).toBeNull();
  expect(await repo.dayCounts(db, P, (await repo.currentCycle(db)).id)).toEqual({ day1: 1, day2: 0 });

  const solo = await repo.startWorkout(db, 1, [B]);
  const [part] = await db.select().from(schema.workoutParticipants).where(eq(schema.workoutParticipants.workoutId, solo.workoutId));
  expect(part.week).toBe(2);
  await playThroughDb(db, solo.workoutId);
  expect((await repo.setsForWorkout(db, solo.workoutId)).every((x) => x.personId === B)).toBe(true);
});

test('changing the plan does not change history', async () => {
  const { db, P } = await seeded();
  const { workoutId } = await repo.startWorkout(db, 1, [P]);
  await db.update(schema.planItems).set({ minSets: 5, maxSets: 5 });
  await db.delete(schema.planItems);
  const items = await db.select().from(schema.workoutItems).where(eq(schema.workoutItems.workoutId, workoutId));
  expect(items).toHaveLength(11);
  expect(items.find((i) => i.label === '2')!.minSets).toBe(3);
});

test('undo soft-deletes the logged set', async () => {
  const { db, P } = await seeded();
  const { workoutId, state } = await repo.startWorkout(db, 2, [P]);
  const item = state.items[0];
  const id = await repo.logSet(db, { workoutItemId: item.id, personId: P, kind: 'working', setIndex: 1, loadG: null, reps: 10, seconds: null, difficulty: 'right' });
  await repo.updateSet(db, id, { reps: 11 });
  expect((await repo.setsForWorkout(db, workoutId))[0].reps).toBe(11);
  await repo.deleteSet(db, id);
  expect(await repo.setsForWorkout(db, workoutId)).toHaveLength(0);
});

test('prefill: weight from earlier today, else last time; reps from the same set last time', async () => {
  const { db, P } = await seeded();
  const first = await repo.startWorkout(db, 1, [P], 1);
  const squat = first.state.items.find((i) => i.exerciseId && i.warmupSets === 1 && i !== first.state.items[0])!;
  const q = (workoutId: string, setIndex: number) => ({ workoutId, exerciseId: squat.exerciseId, personId: P, kind: 'working' as const, setIndex });

  expect(await repo.prefillSet(db, q(first.workoutId, 1))).toEqual({ loadG: null, reps: null, ghost: null });
  await repo.logSet(db, { workoutItemId: squat.id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 7, seconds: null, difficulty: null }, 2);
  await repo.logSet(db, { workoutItemId: squat.id, personId: P, kind: 'working', setIndex: 2, loadG: 42_500, reps: 6, seconds: null, difficulty: null }, 3);
  expect(await repo.prefillSet(db, q(first.workoutId, 3))).toEqual({ loadG: 42_500, reps: null, ghost: null });
  await repo.finishWorkout(db, first.workoutId, { [P]: true }, 4);

  const second = await repo.startWorkout(db, 1, [P], 5);
  expect(await repo.prefillSet(db, q(second.workoutId, 1))).toEqual({ loadG: 40_000, reps: 7, ghost: { loadG: 40_000, reps: 7, seconds: null } });
  expect(await repo.prefillSet(db, q(second.workoutId, 2))).toEqual({ loadG: 42_500, reps: 6, ghost: { loadG: 42_500, reps: 6, seconds: null } });
  expect((await repo.lastSetOf(db, first.workoutId))!.setIndex).toBe(2);
});

test('person summary: no progress after one workout, positive after a heavier one', async () => {
  const { db, P } = await seeded();
  expect(await repo.personSummary(db, P)).toEqual({ progressPct: null, lastWorkoutAt: null });
  for (const [t, load] of [[10, 40_000], [20, 44_000]]) {
    const w = await repo.startWorkout(db, 1, [P], t);
    const item = w.state.items[0];
    await repo.logSet(db, { workoutItemId: item.id, personId: P, kind: 'working', setIndex: 1, loadG: load, reps: 5, seconds: null, difficulty: null }, t + 1);
    await repo.finishWorkout(db, w.workoutId, { [P]: true }, t + 2);
  }
  const s = await repo.personSummary(db, P);
  expect(s.lastWorkoutAt).toBe(20);
  expect(s.progressPct).toBeCloseTo(((64_000 - 60_000) / 60_000) * 100); // bar added
});

test('workout summary: record, improvement, empty sets; the first workout has no records', async () => {
  const { db, P } = await seeded();
  const run = async (t: number, loads: [number, number | null][]) => {
    const w = await repo.startWorkout(db, 1, [P], t);
    const [deadlift, squat] = w.state.items;
    await repo.logSet(db, { workoutItemId: deadlift.id, personId: P, kind: 'working', setIndex: 1, loadG: loads[0][0], reps: loads[0][1], seconds: null, difficulty: null }, t + 1);
    await repo.logSet(db, { workoutItemId: squat.id, personId: P, kind: 'working', setIndex: 1, loadG: loads[1][0], reps: loads[1][1], seconds: null, difficulty: null }, t + 2);
    await repo.logSet(db, { workoutItemId: squat.id, personId: P, kind: 'working', setIndex: 2, loadG: 40_000, reps: null, seconds: null, difficulty: null }, t + 3);
    await repo.finishWorkout(db, w.workoutId, { [P]: true }, t + 600_000);
    return (await repo.workoutSummary(db, w.workoutId))[0];
  };
  const first = await run(10, [[60_000, 5], [40_000, 6]]);
  expect(first).toMatchObject({ records: [], improved: [], hadHistory: false, emptySets: 1, durationMs: 600_000 });
  await run(1_000_000, [[50_000, 5], [40_000, 5]]); // worse on both
  const third = await run(2_000_000, [[62_500, 5], [40_000, 5]]); // deadlift record; squat equals the second, below the first
  expect(third.records).toEqual(['Martwy ciąg klasyczny']);
  expect(third.improved).toEqual([]);
  expect(third.hadHistory).toBe(true);
});

describe('phase 4: plan editor and progress', () => {
  test('plan edits: update, reorder, add, remove; a running workout keeps its copy', async () => {
    const { db, P } = await seeded();
    const day2 = await repo.planForDay(db, 2);
    expect(day2).toHaveLength(13);
    const running = await repo.startWorkout(db, 2, [P]);

    await repo.updatePlanItem(db, day2[3].item.id, { minSets: 4, maxSets: 4 });
    await repo.reorderPlan(db, [day2[3].item.id, ...day2.filter((_, i) => i !== 3).map((r) => r.item.id)]);
    const id = await repo.createExercise(db, { name: '  Wiosłowanie na maszynie ', loadType: 'stack' });
    await repo.addToPlan(db, 2, id);
    await repo.removePlanItem(db, day2[12].item.id);

    const after = await repo.planForDay(db, 2);
    expect(after).toHaveLength(13);
    expect(after[0].item).toMatchObject({ minSets: 4, label: '1' });
    expect(after.at(-1)!.exercise).toMatchObject({ name: 'Wiosłowanie na maszynie', stepG: 5000, slug: null });
    await expect(repo.createExercise(db, { name: '   ', loadType: 'band' })).rejects.toThrow();

    const copy = await db.select().from(schema.workoutItems).where(eq(schema.workoutItems.workoutId, running.workoutId));
    expect(copy.find((i) => i.exerciseId === day2[3].item.exerciseId)!.minSets).toBe(3);
  });

  test('notes are per person and upsert', async () => {
    const { db, P, B } = await seeded();
    const [{ exercise }] = await repo.planForDay(db, 1);
    await repo.saveNote(db, exercise.id, P, 'Łokcie przy ciele');
    await repo.saveNote(db, exercise.id, P, 'Łokcie przy ciele, wolno w dół');
    expect((await repo.getNote(db, exercise.id, P))!.text).toBe('Łokcie przy ciele, wolno w dół');
    expect(await repo.getNote(db, exercise.id, B)).toBeNull();
  });

  test('history, records, series and corrections recalculate from sets', async () => {
    const { db, P } = await seeded();
    const setIds: string[] = [];
    let exerciseId = '';
    for (const [t, load] of [[10, 40_000], [20, 50_000]] as const) {
      const w = await repo.startWorkout(db, 1, [P], t);
      const item = w.state.items[0];
      exerciseId = item.exerciseId;
      setIds.push(await repo.logSet(db, { workoutItemId: item.id, personId: P, kind: 'working', setIndex: 1, loadG: load, reps: 5, seconds: null, difficulty: null }, t + 1));
      await repo.finishWorkout(db, w.workoutId, { [P]: true }, t + 2);
    }
    let h = await repo.exerciseHistory(db, exerciseId, P);
    expect(h.workouts.map((w) => w.date)).toEqual([20, 10]);
    expect(h.records).toHaveLength(1);
    expect((await repo.personRecords(db, P))[0].best.date).toBe(20);
    expect(await repo.personProgressSeries(db, P)).toHaveLength(1);

    await repo.updateSet(db, setIds[1], { loadG: 30_000 }); // correction after the workout
    h = await repo.exerciseHistory(db, exerciseId, P);
    expect(h.records).toHaveLength(0);
    expect((await repo.personProgressSeries(db, P))[0].pct).toBeLessThan(0);
    expect(await repo.finishedWorkouts(db)).toHaveLength(2);
  });

  test('body weight makes assisted pull-ups use estimated max', async () => {
    const { db, P } = await seeded();
    const logPullUp = async (t: number) => {
      const w = await repo.startWorkout(db, 2, [P], t);
      const view = await repo.workoutView(db, w.workoutId);
      const pullUp = Object.values(view).find((v) => v.exercise.slug === 'assisted-pull-up')!;
      await repo.logSet(db, { workoutItemId: pullUp.item.id, personId: P, kind: 'working', setIndex: 1, loadG: 30_000, reps: 8, seconds: null, difficulty: null }, t + 1);
      await repo.finishWorkout(db, w.workoutId, { [P]: true }, t + 2);
    };
    await logPullUp(10);
    expect((await repo.personRecords(db, P))[0].metric).toBe('assistance');
    await repo.addBodyWeight(db, P, 80_000, 1);
    expect((await repo.bodyWeights(db, P))[0].grams).toBe(80_000);
    const [rec] = await repo.personRecords(db, P);
    expect(rec.metric).toBe('e1rm');
    expect(rec.best.value).toBeCloseTo(50_000 * (1 + 8 / 30));
  });
});

test('coach export: warm-up checks become ✓, weeks come from the participant, removed exercises stay', async () => {
  const { db, P } = await seeded();
  let { workoutId, state } = await repo.startWorkout(db, 1, [P], 10);
  state = reduce(state, { type: 'setWarmup', itemId: Object.keys(state.warmup)[0], checks: 2 });
  const deadlift = state.items[0];
  await repo.logSet(db, { workoutItemId: deadlift.id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 6, seconds: null, difficulty: null }, 11);
  await repo.logWarmupChecks(db, state, 12);
  await repo.finishWorkout(db, workoutId, { [P]: true }, 13);
  await repo.removePlanItem(db, (await repo.planForDay(db, 1))[4].item.id); // drop the deadlift from the plan

  const cycle = (await repo.cycles(db))[0];
  const data = await repo.coachExportData(db, cycle.id, P);
  const sheet = coachSheet(data.plan, data.sets);
  const find = (name: string) => sheet.find((r) => r[1] === name)!;
  expect(find('Bird dog')[5]).toBe('✓');
  expect(find('Martwy ciąg klasyczny')[5]).toBe('40×6');
  expect(find('Przysiad ze sztangą')[5]).toBe('');
});

test('ghost stays away after a "ciężko" set; record check needs history and strictly better', async () => {
  const { db, P } = await seeded();
  const w1 = await repo.startWorkout(db, 1, [P], 10);
  const dl = w1.state.items[0];
  const q = (workoutId: string) => ({ workoutId, exerciseId: dl.exerciseId, personId: P, kind: 'working' as const, setIndex: 1 });
  expect(await repo.wouldBeRecord(db, dl.exerciseId, P, { loadG: 40_000, reps: 6, seconds: null })).toBe(false); // first time ever
  await repo.logSet(db, { workoutItemId: dl.id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 6, seconds: null, difficulty: 'hard' }, 11);
  await repo.finishWorkout(db, w1.workoutId, { [P]: true }, 12);
  const w2 = await repo.startWorkout(db, 1, [P], 20);
  expect((await repo.prefillSet(db, q(w2.workoutId))).ghost).toBeNull();
  expect(await repo.wouldBeRecord(db, dl.exerciseId, P, { loadG: 40_000, reps: 6, seconds: null }, 21)).toBe(false); // a tie
  expect(await repo.wouldBeRecord(db, dl.exerciseId, P, { loadG: 40_000, reps: 7, seconds: null }, 21)).toBe(true);
});
