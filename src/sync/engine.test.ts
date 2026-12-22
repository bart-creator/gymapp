/** @jest-environment node */
import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';

import * as repo from '../db/repo';
import * as schema from '../db/schema';
import { testDb } from '../db/test-db';
import { buildBackup, restoreBackup } from './backup';
import { type Remote, type Row, TABLES, getMeta, joinHousehold, pendingCount, setMeta, syncNow } from './engine';
import { testServer } from './test-server';

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

jest.setTimeout(30_000); // each test boots its own Postgres

type Server = Awaited<ReturnType<typeof testServer>>;
const plain = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])) as Row;

/** A Remote that behaves like PostgREST: every call runs as the signed-in user, under RLS. */
function remoteFor(server: Server, userId: string): Remote & { pushes: number } {
  const r = {
    pushes: 0,
    async push(table: string, rows: Row[]) {
      r.pushes++;
      const out: { id: string; server_rev: number }[] = [];
      for (const row of rows) {
        const cols = Object.keys(row);
        const res = await server.as(userId, (q) =>
          q.query<{ id: string; server_rev: number }>(
            `insert into ${table} (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})
             on conflict (id) do update set ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}
             returning id, server_rev`,
            cols.map((c) => row[c]),
          ),
        );
        out.push(...res.rows.map((x) => ({ id: x.id, server_rev: Number(x.server_rev) })));
      }
      return out;
    },
    async pull(table: string, householdId: string, since: number, limit: number) {
      const res = await server.as(userId, (q) => q.query<Record<string, unknown>>(`select * from ${table} where household_id = $1 and server_rev > $2 order by server_rev limit $3`, [householdId, since, limit]));
      return res.rows.map(plain);
    },
  };
  return r;
}

async function phone() {
  const { db, sql } = testDb();
  await repo.seed(db);
  return { db, sql, user: randomUUID() };
}

const count = async (server: Server, table: string) => (await server.db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n;

test('two phones: pairing, offline workout, double push, last writer wins', async () => {
  const server = await testServer();
  const a = await phone();
  const b = await phone();
  const ra = remoteFor(server, a.user);
  const rb = remoteFor(server, b.user);

  // Phone A creates the household and uploads its starter data.
  const h = await server.as(a.user, async (q) => (await q.query<{ h: string }>('select create_household() as h')).rows[0].h);
  await setMeta(a.sql, 'household_id', h);
  await syncNow(a.sql, ra);
  expect(await count(server, 'exercises')).toBe(23);
  expect(await pendingCount(a.sql)).toBe(0);

  // Phone B pairs and takes over the household's data in place of its own.
  const code = await server.as(a.user, async (q) => (await q.query<{ c: string }>('select create_pairing_code($1) as c', [h])).rows[0].c);
  const joined = await server.as(b.user, async (q) => (await q.query<{ h: string }>('select redeem_pairing_code($1) as h', [code])).rows[0].h);
  await joinHousehold(b.sql, rb, joined);
  const ids = async (p: typeof a) => (await repo.getPeople(p.db)).map((x) => x.id).sort();
  expect(await ids(b)).toEqual(await ids(a));
  expect(await pendingCount(b.sql)).toBe(0);

  // Phone A trains offline. While the workout runs, nothing of it leaves the phone.
  const P = (await repo.getPeople(a.db)).find((p) => p.slug === 'przemek')!.id;
  const w = await repo.startWorkout(a.db, 1, [P]);
  await repo.logSet(a.db, { workoutItemId: w.state.items[0].id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 6, seconds: null, difficulty: null });
  await syncNow(a.sql, ra);
  expect(await count(server, 'workouts')).toBe(0);
  expect(await count(server, 'set_logs')).toBe(0);
  await repo.finishWorkout(a.db, w.workoutId, { [P]: true });

  // After the workout it goes up whole; sending twice creates no duplicates.
  await syncNow(a.sql, ra);
  const pushes = ra.pushes;
  await syncNow(a.sql, ra);
  expect(ra.pushes).toBe(pushes); // nothing left to send
  await a.sql.run('UPDATE set_logs SET server_rev = NULL'); // simulate a lost acknowledgement: the same rows go again
  await syncNow(a.sql, ra);
  expect(await count(server, 'workouts')).toBe(1);
  expect(await count(server, 'set_logs')).toBe(1);
  expect(await count(server, 'workout_items')).toBe(11);

  // Phone B sees the same training after syncing.
  await syncNow(b.sql, rb);
  expect((await repo.finishedWorkouts(b.db)).map((x) => x.id)).toEqual([w.workoutId]);
  expect((await repo.setsForWorkout(b.db, w.workoutId))[0]).toMatchObject({ loadG: 40_000, reps: 6 });
  for (const t of TABLES) {
    const n = async (p: typeof a) => (await p.sql.all<{ n: number }>(`SELECT count(*) AS n FROM ${t}`))[0].n;
    expect([t, await n(b)]).toEqual([t, await n(a)]);
  }

  // Both edit the same plan item offline: the newer edit wins on both phones.
  const item = (await repo.planForDay(a.db, 2))[3].item.id;
  await repo.updatePlanItem(a.db, item, { minSets: 4, maxSets: 4 }, Date.now() + 1_000);
  await repo.updatePlanItem(b.db, item, { minSets: 2, maxSets: 2 }, Date.now() + 2_000);
  await syncNow(b.sql, rb);
  await syncNow(a.sql, ra);
  await syncNow(b.sql, rb);
  for (const p of [a, b]) expect((await repo.planItem(p.db, item))!.item.minSets).toBe(2);

  // A correction after the workout travels too.
  const setId = (await repo.setsForWorkout(a.db, w.workoutId))[0].id;
  await repo.updateSet(b.db, setId, { reps: 7 });
  await syncNow(b.sql, rb);
  await syncNow(a.sql, ra);
  expect((await a.db.select().from(schema.setLogs).where(eq(schema.setLogs.id, setId)))[0].reps).toBe(7);
});

test('a phone without a household does not sync', async () => {
  const server = await testServer();
  const a = await phone();
  expect(await syncNow(a.sql, remoteFor(server, a.user))).toEqual({ synced: false });
  expect(await count(server, 'people')).toBe(0);
});

const createHousehold = (server: Server, user: string) => server.as(user, async (q) => (await q.query<{ h: string }>('select create_household() as h')).rows[0].h);

test('both phones lost: a restored backup syncs into a new household, and the second phone can join it', async () => {
  const server = await testServer();
  const old = await phone();
  await setMeta(old.sql, 'household_id', await createHousehold(server, old.user));
  const P = (await repo.getPeople(old.db)).find((p) => p.slug === 'przemek')!.id;
  const done = await repo.startWorkout(old.db, 1, [P]);
  await repo.logSet(old.db, { workoutItemId: done.state.items[0].id, personId: P, kind: 'working', setIndex: 1, loadG: 40_000, reps: 6, seconds: null, difficulty: null });
  await repo.finishWorkout(old.db, done.workoutId, { [P]: true });
  await repo.startNextCycle(old.db);
  await repo.startWorkout(old.db, 2, [P]); // still running when the backup is made
  await syncNow(old.sql, remoteFor(server, old.user));
  const backup = await buildBackup(old.sql);

  // Restoring on the phone it came from keeps it paired and keeps the ids.
  expect(await restoreBackup(old.sql, backup)).toBe(false);
  expect((await repo.getPeople(old.db)).map((p) => p.id)).toContain(P);

  // The new phone was already paired somewhere else by mistake: the restore unpairs it.
  const a = await phone();
  const ra = remoteFor(server, a.user);
  await setMeta(a.sql, 'household_id', await createHousehold(server, a.user));
  await syncNow(a.sql, ra);
  expect(await restoreBackup(a.sql, backup)).toBe(true);
  expect(await getMeta(a.sql, 'household_id')).toBeNull();
  const running = (await repo.activeWorkout(a.db))!;
  expect(Object.keys(await repo.workoutView(a.db, running.id))).toEqual(expect.arrayContaining(running.state.items.map((i) => i.id)));

  const h = await createHousehold(server, a.user);
  await setMeta(a.sql, 'household_id', h);
  await syncNow(a.sql, ra);
  expect(await pendingCount(a.sql)).toBe(0);
  // This account is in two households now; only the current one is pulled.
  expect(await repo.getPeople(a.db)).toHaveLength(2);

  // A second phone that also tapped "To pierwszy telefon" can still join, without mixing in its own household.
  const b = await phone();
  const rb = remoteFor(server, b.user);
  await setMeta(b.sql, 'household_id', await createHousehold(server, b.user));
  await syncNow(b.sql, rb);
  const code = await server.as(a.user, async (q) => (await q.query<{ c: string }>('select create_pairing_code($1) as c', [h])).rows[0].c);
  await server.as(b.user, (q) => q.query('select redeem_pairing_code($1)', [code]));
  await joinHousehold(b.sql, rb, h);
  await syncNow(b.sql, rb);
  expect(await repo.getPeople(b.db)).toHaveLength(2);
  const [w] = await repo.finishedWorkouts(b.db);
  expect((await repo.setsForWorkout(b.db, w.id))[0]).toMatchObject({ loadG: 40_000, reps: 6 });
  expect((await repo.currentCycle(b.db)).number).toBe(2);
});

test('an exercise waits for its film to upload; everything else goes', async () => {
  const server = await testServer();
  const a = await phone();
  const ra = remoteFor(server, a.user);
  await setMeta(a.sql, 'household_id', await createHousehold(server, a.user));
  const id = await repo.createExercise(a.db, { name: 'Własne', loadType: 'stack', mediaUri: 'local:film.mp4' });
  await syncNow(a.sql, ra);
  expect(await count(server, 'exercises')).toBe(23);
  expect((await repo.library(a.db)).find((e) => e.id === id)!.mediaUri).toBe('local:film.mp4');
  await repo.updateExercise(a.db, id, { mediaUri: 'storage:h/film.mp4' }, Date.now() + 1000);
  await syncNow(a.sql, ra);
  expect(await count(server, 'exercises')).toBe(24);
});
