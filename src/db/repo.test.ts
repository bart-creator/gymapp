/** @jest-environment node */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sqlite-proxy';

import { nextUp, reduce, setInfo } from '../domain/workout';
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

  expect(await repo.prefillSet(db, q(first.workoutId, 1))).toEqual({ loadG: null, reps: null });
  await repo.logSet(db, { workoutItemId: squat.id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 7, seconds: null, difficulty: null }, 2);
  await repo.logSet(db, { workoutItemId: squat.id, personId: P, kind: 'working', setIndex: 2, loadG: 42_500, reps: 6, seconds: null, difficulty: null }, 3);
  expect(await repo.prefillSet(db, q(first.workoutId, 3))).toEqual({ loadG: 42_500, reps: null });
  await repo.finishWorkout(db, first.workoutId, { [P]: true }, 4);

  const second = await repo.startWorkout(db, 1, [P], 5);
  expect(await repo.prefillSet(db, q(second.workoutId, 1))).toEqual({ loadG: 40_000, reps: 7 });
  expect(await repo.prefillSet(db, q(second.workoutId, 2))).toEqual({ loadG: 42_500, reps: 6 });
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
