import { type LocalSql, type Row, TABLES, type Table, apply } from './engine';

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

/** Replaces this phone's data with the backup. Rows are marked unsent, so a paired phone uploads them again. */
export async function restoreBackup(local: LocalSql, b: Backup) {
  await local.transaction(async () => {
    for (const t of [...TABLES].reverse()) await local.run(`DELETE FROM ${t}`);
    for (const t of TABLES) await apply(local, t, b.tables[t].map((r) => ({ ...r, server_rev: null })));
    await local.run("DELETE FROM sync_meta WHERE key LIKE 'rev:%'");
  });
}
