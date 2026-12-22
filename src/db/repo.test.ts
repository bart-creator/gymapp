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
