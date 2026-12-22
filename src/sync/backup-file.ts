import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { type Backup, buildBackup, parseBackup } from './backup';
import { localSql } from './local';

/** Saves the backup as a .json file and opens the share sheet (e.g. to iCloud Drive or mail). */
export async function shareBackup() {
  const b = await buildBackup(localSql);
  const file = new File(Paths.cache, `Silownia-kopia-${new Date(b.exportedAt).toISOString().slice(0, 10)}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(b));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Kopia zapasowa' });
}

/** Lets the user pick a backup file; null if they cancel. Throws a Polish message for a wrong file. */
export async function pickBackup(): Promise<Backup | null> {
  const picked = await File.pickFileAsync();
  if (!picked.result) return null;
  return parseBackup(await picked.result.text());
}
