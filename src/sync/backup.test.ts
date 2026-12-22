/** @jest-environment node */
import * as repo from '../db/repo';
import { testDb } from '../db/test-db';
import { buildBackup, parseBackup, restoreBackup } from './backup';
import { pendingCount } from './engine';

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

test('backup round trip restores everything and refuses broken files', async () => {
  const a = testDb();
  await repo.seed(a.db);
  const P = (await repo.getPeople(a.db))[0].id;
  const w = await repo.startWorkout(a.db, 1, [P]);
  await repo.logSet(a.db, { workoutItemId: w.state.items[0].id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 6, seconds: null, difficulty: null });
  await repo.finishWorkout(a.db, w.workoutId, { [P]: true });
  const text = JSON.stringify(await buildBackup(a.sql));

  const b = testDb();
  await repo.seed(b.db); // a phone with its own starter data
  await restoreBackup(b.sql, parseBackup(text));
  // Not paired: the rows get new ids, everything still points where it did.
  expect((await repo.getPeople(b.db)).map((p) => p.name).sort()).toEqual(['Bartek', 'Przemek']);
  const [restored] = await repo.finishedWorkouts(b.db);
  expect(restored.id).not.toBe(w.workoutId);
  expect(await repo.setsForWorkout(b.db, restored.id)).toHaveLength(1);
  expect(await pendingCount(b.sql)).toBeGreaterThan(0); // will be uploaded once paired

  expect(() => parseBackup('nie json')).toThrow('zły format');
  expect(() => parseBackup(JSON.stringify({ format: 'other' }))).toThrow('nie jest kopia');
  const broken = JSON.parse(text);
  broken.tables.set_logs = [{ nope: 1 }];
  expect(() => parseBackup(JSON.stringify(broken))).toThrow('set_logs');
  // An unknown column (e.g. crafted to inject SQL) is ignored, not executed.
  const crafted = JSON.parse(text);
  crafted.tables.people[0]['name) VALUES (1); DROP TABLE people; --'] = 'x';
  await restoreBackup(b.sql, parseBackup(JSON.stringify(crafted)));
  expect(await repo.getPeople(b.db)).toHaveLength(2);
});
