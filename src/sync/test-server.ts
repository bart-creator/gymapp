import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { PGlite } from '@electric-sql/pglite';

/** Just enough of Supabase (roles, auth.uid(), storage) to run our real migration in tests. */
const SUPABASE_STUBS = `
create role anon; create role authenticated;
create schema extensions;
create extension pgcrypto schema extensions;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

// What Supabase grants by default; RLS then decides per row.
const SUPABASE_GRANTS = `
grant usage on schema public, auth, storage to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select, insert, update on storage.objects to authenticated;
`;

export async function testServer() {
  // The React Native test setup defines `window`, which makes PGlite take its browser path; hide it while it boots.
  const g = globalThis as { window?: unknown };
  const win = g.window;
  delete g.window;
  let db: PGlite;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- must load after `window` is hidden
    const { PGlite: Pg } = require('@electric-sql/pglite') as typeof import('@electric-sql/pglite');
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- same as above
    const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto') as typeof import('@electric-sql/pglite/contrib/pgcrypto');
    db = new Pg({ extensions: { pgcrypto } });
    await db.waitReady;
  } finally {
    g.window = win;
  }
  await db.exec(SUPABASE_STUBS);
  const dir = join(__dirname, '..', '..', 'supabase', 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'));
  await db.exec(SUPABASE_GRANTS);

  /** Runs `fn` as a signed-in (anonymous) user, like a request through PostgREST. */
  async function as<T>(userId: string, fn: (q: PGlite) => Promise<T>): Promise<T> {
    await db.query('insert into auth.users (id) values ($1) on conflict do nothing', [userId]);
    await db.query("select set_config('request.jwt.sub', $1, false)", [userId]);
    await db.exec('set role authenticated');
    try {
      return await fn(db);
    } finally {
      await db.exec('reset role');
    }
  }
  return { db, as };
}
