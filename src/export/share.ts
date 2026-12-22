import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { DB } from '../db/repo';
import * as repo from '../db/repo';
import { coachSheet } from './coach';
import { workbookBytes } from './xlsx';

/** Writes the coach's workbook for a cycle (a sheet per person) and opens the system share sheet. */
export async function shareCoachExport(db: DB, cycle: { id: string; number: number }) {
  const people = await repo.getPeople(db);
  const sheets = [];
  for (const p of people) {
    const data = await repo.coachExportData(db, cycle.id, p.id);
    sheets.push({ name: p.name, rows: coachSheet(data.plan, data.sets) });
  }
  const file = new File(Paths.cache, `Trening-cykl-${cycle.number}.xlsx`);
  if (file.exists) file.delete();
  file.create();
  await file.write(workbookBytes(sheets));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: 'Eksport dla trenera',
  });
}
