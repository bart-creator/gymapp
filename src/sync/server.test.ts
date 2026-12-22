/** @jest-environment node */
import { randomUUID } from 'node:crypto';

import { testServer } from './test-server';

const A = randomUUID(); // first phone
const B = randomUUID(); // second phone
const C = randomUUID(); // a stranger

const redeem = (q: { query: <T>(s: string, p?: unknown[]) => Promise<{ rows: T[] }> }, code: string) => q.query<{ h: string | null }>('select redeem_pairing_code($1) as h', [code]).then((r) => r.rows[0].h);
const person = (household: string, id: string, at: number, name = 'Przemek') => ({ id, household_id: household, client_updated_at: at, slug: 'przemek', name });
const upsert = `insert into people (id, household_id, client_updated_at, slug, name) values ($1, $2, $3, $4, $5)
  on conflict (id) do update set household_id = excluded.household_id, client_updated_at = excluded.client_updated_at, slug = excluded.slug, name = excluded.name`;
const args = (p: ReturnType<typeof person>) => [p.id, p.household_id, p.client_updated_at, p.slug, p.name];

test('household, pairing, RLS, idempotent upsert and last-writer-wins', async () => {
  const { db, as } = await testServer();

  const h = await as(A, async (q) => (await q.query<{ h: string }>('select create_household() as h')).rows[0].h);
  const p1 = person(h, randomUUID(), 100);
  await as(A, (q) => q.query(upsert, args(p1)));
  await as(A, (q) => q.query(upsert, args(p1))); // a retry
  const code = await as(A, async (q) => (await q.query<{ c: string }>('select create_pairing_code($1) as c', [h])).rows[0].c);
  expect(code).toMatch(/^[A-HJ-KM-NP-Z2-9]{8}$/);

  // The stranger sees nothing and cannot write into the household.
  expect((await as(C, (q) => q.query('select * from people'))).rows).toHaveLength(0);
  expect((await as(C, (q) => q.query('select * from households'))).rows).toHaveLength(0);
  await expect(as(C, (q) => q.query(upsert, args(person(h, randomUUID(), 1))))).rejects.toThrow();
  await expect(as(C, (q) => q.query('select create_pairing_code($1)', [h]))).rejects.toThrow(/not a member/);
  expect(await as(C, (q) => redeem(q, 'WRONGCOD'))).toBeNull();

  // The second phone joins with the code (any case, spaces) and sees the same data.
  const joined = await as(B, async (q) => (await q.query<{ h: string }>('select redeem_pairing_code($1) as h', [` ${code.toLowerCase()} `])).rows[0].h);
  expect(joined).toBe(h);
  expect((await as(B, (q) => q.query('select id from people'))).rows).toEqual([{ id: p1.id }]);
  expect(await as(C, (q) => redeem(q, code))).toBeNull(); // one-time

  // Newer write wins for the whole row; an older one is dropped; every accepted write gets a new server_rev.
  const rev = async () => (await as(A, (q) => q.query<{ server_rev: number; name: string }>('select server_rev, name from people'))).rows[0];
  const before = await rev();
  await as(B, (q) => q.query(upsert, args({ ...p1, client_updated_at: 200, name: 'Przemo' })));
  await as(A, (q) => q.query(upsert, args({ ...p1, client_updated_at: 150, name: 'stale' })));
  const after = await rev();
  expect(after.name).toBe('Przemo');
  expect(Number(after.server_rev)).toBeGreaterThan(Number(before.server_rev));
  expect((await db.query('select count(*)::int as n from people')).rows).toEqual([{ n: 1 }]);
});

test('pairing: codes expire and failed attempts are limited', async () => {
  const { db, as } = await testServer();
  const h = await as(A, async (q) => (await q.query<{ h: string }>('select create_household() as h')).rows[0].h);
  const code = await as(A, async (q) => (await q.query<{ c: string }>('select create_pairing_code($1) as c', [h])).rows[0].c);
  await db.query("update pairing_codes set expires_at = now() - interval '1 second'");
  expect(await as(B, (q) => redeem(q, code))).toBeNull();

  for (let i = 0; i < 10; i++) expect(await as(C, (q) => redeem(q, 'AAAAAAAA'))).toBeNull();
  await expect(as(C, (q) => redeem(q, 'AAAAAAAA'))).rejects.toThrow(/too many attempts/);
});

test('storage: only household members reach their folder', async () => {
  const { as } = await testServer();
  const h = await as(A, async (q) => (await q.query<{ h: string }>('select create_household() as h')).rows[0].h);
  await as(A, (q) => q.query("insert into storage.objects (bucket_id, name) values ('exercise-media', $1)", [`${h}/film.mp4`]));
  expect((await as(A, (q) => q.query('select name from storage.objects'))).rows).toHaveLength(1);
  expect((await as(C, (q) => q.query('select name from storage.objects'))).rows).toHaveLength(0);
  await expect(as(C, (q) => q.query("insert into storage.objects (bucket_id, name) values ('exercise-media', $1)", [`${h}/x.mp4`]))).rejects.toThrow();
});

test('storage: a member can re-send an uploaded file, a stranger cannot', async () => {
  const { as } = await testServer();
  const h = await as(A, async (q) => (await q.query<{ h: string }>('select create_household() as h')).rows[0].h);
  const name = `${h}/film.mp4`;
  await as(A, (q) => q.query("insert into storage.objects (bucket_id, name) values ('exercise-media', $1)", [name]));
  const touch = "update storage.objects set name = name where name = $1 returning name";
  expect((await as(A, (q) => q.query(touch, [name]))).rows).toHaveLength(1);
  expect((await as(C, (q) => q.query(touch, [name]))).rows).toHaveLength(0);
});
