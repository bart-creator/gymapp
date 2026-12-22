/**
 * Phone ↔ Supabase sync (GYM_APP.md chapter 13). Works on raw rows with the same column names on both sides.
 * - Push: rows the phone changed (server_rev IS NULL, set by local triggers), except an unfinished workout.
 *   Upsert by id, so a retry never duplicates; the server keeps the newer client_updated_at.
 * - Pull: rows with server_rev above the last one seen, applied only if not older than the local copy.
 */

export type Row = Record<string, unknown> & { id: string; client_updated_at: number };

export interface LocalSql {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<void>;
  transaction(task: () => Promise<void>): Promise<void>;
}

export interface Remote {
  /** Upserts rows; returns the ones the server stored, with their new server_rev. */
  push(table: string, rows: Row[]): Promise<{ id: string; server_rev: number }[]>;
  /** The household's rows with server_rev > since, ascending, at most `limit`. An account can belong to more than one. */
  pull(table: string, householdId: string, since: number, limit: number): Promise<Row[]>;
}

/** Parents before children, so a reader on the other phone never sees a set without its workout. */
export const TABLES = [
  'people',
  'exercises',
  'plan_items',
  'cycles',
  'workouts',
  'workout_participants',
  'workout_items',
  'set_logs',
  'body_weights',
  'exercise_notes',
] as const;
export type Table = (typeof TABLES)[number];

const LOCAL_ONLY = new Set(['state_json', 'server_rev']);
const PAGE = 500;

/** What may leave the phone: finished workouts only, and an own film only once its file is uploaded (media.ts). */
const PUSHABLE: Partial<Record<Table, string>> = {
  exercises: "(media_uri IS NULL OR media_uri LIKE 'storage:%')",
  workouts: 'finished_at IS NOT NULL',
  workout_participants: 'workout_id IN (SELECT id FROM workouts WHERE finished_at IS NOT NULL)',
  workout_items: 'workout_id IN (SELECT id FROM workouts WHERE finished_at IS NOT NULL)',
  set_logs: 'workout_item_id IN (SELECT wi.id FROM workout_items wi JOIN workouts w ON w.id = wi.workout_id WHERE w.finished_at IS NOT NULL)',
};

export async function getMeta(local: LocalSql, key: string) {
  const [r] = await local.all<{ value: string }>('SELECT value FROM sync_meta WHERE key = ?', [key]);
  return r?.value ?? null;
}

export async function setMeta(local: LocalSql, key: string, value: string) {
  await local.run('INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

export async function pendingCount(local: LocalSql) {
  let n = 0;
  for (const t of TABLES) {
    const filter = PUSHABLE[t] ? ` AND ${PUSHABLE[t]}` : '';
    n += (await local.all<{ n: number }>(`SELECT count(*) AS n FROM ${t} WHERE server_rev IS NULL${filter}`))[0].n;
  }
  return n;
}

export async function push(local: LocalSql, remote: Remote, householdId: string) {
  for (const t of TABLES) {
    const filter = PUSHABLE[t] ? ` AND ${PUSHABLE[t]}` : '';
    for (;;) {
      const rows = await local.all<Row>(`SELECT * FROM ${t} WHERE server_rev IS NULL${filter} LIMIT ${PAGE}`);
      if (!rows.length) break;
      const out = rows.map((r) => {
        const o: Row = { ...r, household_id: householdId };
        for (const k of LOCAL_ONLY) delete o[k];
        return o;
      });
      const stored = new Map((await remote.push(t, out)).map((r) => [r.id, r.server_rev]));
      // Rows the server kept an newer version of are marked sent too; the pull brings that version back.
      await local.transaction(async () => {
        for (const r of rows) {
          await local.run(`UPDATE ${t} SET server_rev = ?, household_id = ? WHERE id = ? AND client_updated_at = ?`, [
            stored.get(r.id) ?? 0,
            householdId,
            r.id,
            r.client_updated_at,
          ]);
        }
      });
      if (rows.length < PAGE) break;
    }
  }
}

/** Column names are put into SQL, so only the table's real columns pass (rows can come from a file). */
async function columnsOf(local: LocalSql, t: Table) {
  return new Set((await local.all<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name));
}

export async function apply(local: LocalSql, t: Table, rows: Row[]) {
  const known = await columnsOf(local, t);
  for (const r of rows) {
    const cols = Object.keys(r).filter((c) => known.has(c));
    if (!cols.includes('id') || !cols.includes('client_updated_at')) throw new Error(`row without id in ${t}`);
    const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
    await local.run(
      `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
       ON CONFLICT(id) DO UPDATE SET ${updates.join(', ')} WHERE excluded.client_updated_at >= ${t}.client_updated_at`,
      cols.map((c) => r[c]),
    );
  }
}

export async function pull(local: LocalSql, remote: Remote, householdId: string) {
  for (const t of TABLES) {
    let since = Number((await getMeta(local, `rev:${t}`)) ?? 0);
    for (;;) {
      const rows = await remote.pull(t, householdId, since, PAGE);
      if (!rows.length) break;
      await local.transaction(async () => {
        await apply(local, t, rows);
        since = Math.max(since, ...rows.map((r) => Number(r.server_rev)));
        await setMeta(local, `rev:${t}`, String(since));
      });
      if (rows.length < PAGE) break;
    }
  }
}

/** Push, then pull. Safe to call any time; a failure leaves both sides consistent and is retried next time. */
export async function syncNow(local: LocalSql, remote: Remote) {
  const household = await getMeta(local, 'household_id');
  if (!household) return { synced: false as const };
  await push(local, remote, household);
  await pull(local, remote, household);
  return { synced: true as const };
}

/**
 * Second phone joining a household: its own starter data is replaced by the household's.
 * Everything is downloaded first, so a dropped connection leaves the phone as it was.
 */
export async function joinHousehold(local: LocalSql, remote: Remote, householdId: string) {
  const all: Partial<Record<Table, Row[]>> = {};
  for (const t of TABLES) {
    all[t] = [];
    for (let since = 0; ; ) {
      const rows = await remote.pull(t, householdId, since, PAGE);
      all[t]!.push(...rows);
      if (rows.length < PAGE) break;
      since = Math.max(...rows.map((r) => Number(r.server_rev)));
    }
  }
  await local.transaction(async () => {
    for (const t of [...TABLES].reverse()) await local.run(`DELETE FROM ${t}`);
    await local.run('DELETE FROM sync_meta');
    for (const t of TABLES) {
      await apply(local, t, all[t]!);
      const top = Math.max(0, ...all[t]!.map((r) => Number(r.server_rev)));
      await setMeta(local, `rev:${t}`, String(top));
    }
    await setMeta(local, 'household_id', householdId);
  });
}
