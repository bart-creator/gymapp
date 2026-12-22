import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { drizzle } from 'drizzle-orm/sqlite-proxy';

import type { LocalSql } from '../sync/engine';
import type { DB } from './repo';
import * as schema from './schema';

/** Real SQLite (Node's built-in) behind the app's Drizzle schema and its own migrations. */
export function testDb(): { db: DB; sql: LocalSql } {
  const sqlite = new DatabaseSync(':memory:');
  const dir = join(__dirname, 'migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    for (const stmt of readFileSync(join(dir, f), 'utf8').split('--> statement-breakpoint')) sqlite.exec(stmt);
  }
  const db = drizzle(
    async (query, params, method) => {
      const stmt = sqlite.prepare(query);
      if (method === 'run') {
        stmt.run(...params);
        return { rows: [] };
      }
      stmt.setReturnArrays(true);
      const rows = stmt.all(...params) as unknown[];
      return { rows: method === 'get' ? (rows[0] as unknown[]) : rows } as { rows: unknown[] };
    },
    { schema },
  ) as unknown as DB;
  type P = Parameters<ReturnType<DatabaseSync['prepare']>['run']>;
  const sql: LocalSql = {
    all: async <T,>(q: string, p: unknown[] = []) => sqlite.prepare(q).all(...(p as P)) as T[],
    run: async (q, p = []) => {
      sqlite.prepare(q).run(...(p as P));
    },
    transaction: async (task) => {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return { db, sql };
}
