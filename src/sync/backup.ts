import { randomUUID } from 'expo-crypto';

import { type LocalSql, type Row, TABLES, type Table, apply, getMeta } from './engine';

export const BACKUP_FORMAT = 'gymapp-backup';

export type Backup = { format: typeof BACKUP_FORMAT; version: 1; exportedAt: number; tables: Record<Table, Row[]> };

/** Every synced table as it is on this phone, the running workout included. */
export async function buildBackup(local: LocalSql, now = Date.now()): Promise<Backup> {
  const tables = {} as Record<Table, Row[]>;
  for (const t of TABLES) tables[t] = await local.all<Row>(`SELECT * FROM ${t}`);
  return { format: BACKUP_FORMAT, version: 1, exportedAt: now, tables };
}

/** Checks a file someone picked: right format, every table an array of rows with an id. Throws a Polish message. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('To nie jest plik kopii zapasowej (zły format).');
  }
  const b = data as Partial<Backup>;
  if (!b || b.format !== BACKUP_FORMAT || b.version !== 1 || typeof b.tables !== 'object' || !b.tables) {
    throw new Error('To nie jest kopia zapasowa tej apki.');
  }
  for (const t of TABLES) {
    const rows = (b.tables as Record<string, unknown>)[t];
    if (!Array.isArray(rows) || !rows.every((r) => r && typeof r === 'object' && typeof r.id === 'string' && typeof r.client_updated_at === 'number')) {
      throw new Error(`Kopia jest uszkodzona (tabela ${t}).`);
    }
  }
  return b as Backup;
}

/** Gives every row a new id and follows it everywhere it is mentioned, also inside a running workout's state_json. */
function withNewIds(tables: Backup['tables']): Backup['tables'] {
  const ids = new Map(TABLES.flatMap((t) => tables[t].map((r) => [r.id, randomUUID() as string])));
  // A later cycle's id is "<uuid>:<number>" (startNextCycle).
  const text = JSON.stringify(tables).replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?::\d+)?/gi, (m) => ids.get(m) ?? m);
  return JSON.parse(text);
}

/**
 * Replaces this phone's data with the backup. Rows are marked unsent, so a paired phone uploads them again.
 * Unless this phone is paired in the household the backup comes from, the rows get new ids (the server would refuse
 * ids that belong to a household this account is not in) and the phone is unpaired. Returns whether it was unpaired.
 */
export async function restoreBackup(local: LocalSql, b: Backup) {
  const paired = (await getMeta(local, 'household_id')) !== null;
  const here = new Set((await local.all<{ id: string }>('SELECT id FROM people')).map((p) => p.id));
  const sameHousehold = paired && b.tables.people.some((p) => here.has(p.id));
  const tables = sameHousehold ? b.tables : withNewIds(b.tables);
  await local.transaction(async () => {
    for (const t of [...TABLES].reverse()) await local.run(`DELETE FROM ${t}`);
    for (const t of TABLES) await apply(local, t, tables[t].map((r) => ({ ...r, server_rev: null })));
    await local.run("DELETE FROM sync_meta WHERE key LIKE 'rev:%'");
    if (!sameHousehold) await local.run("DELETE FROM sync_meta WHERE key = 'household_id'");
  });
  return paired && !sameHousehold;
}
