import { useState } from 'react';
import { Alert, View } from 'react-native';

import { db } from '../../db/client';
import * as repo from '../../db/repo';
import { restoreBackup } from '../../sync/backup';
import { pickBackup, shareBackup } from '../../sync/backup-file';
import { localSql } from '../../sync/local';
import { syncSafely } from '../../sync/run';
import { Button } from '../button';
import { color, space } from '../theme';
import { Txt } from '../txt';

/** JSON copy of everything, for the case when both phones are lost (chapter 13). */
export function BackupSection() {
  const [message, setMessage] = useState<string | null>(null);

  const restore = async () => {
    setMessage(null);
    try {
      if (await repo.activeWorkout(db)) return setMessage('Najpierw zakończ trwający trening.');
      const b = await pickBackup();
      if (!b) return;
      Alert.alert('Wczytać kopię?', `Kopia z ${new Date(b.exportedAt).toLocaleDateString('pl-PL')} zastąpi wszystkie dane na tym telefonie.`, [
        { text: 'Anuluj', style: 'cancel' },
        {
          text: 'Wczytaj',
          style: 'destructive',
          onPress: async () => {
            try {
              await syncSafely(); // let a running sync finish, or it could mix its rows into the backup
              const unpaired = await restoreBackup(localSql, b);
              setMessage(
                unpaired
                  ? 'Kopia wczytana. Ten telefon jest teraz odłączony: w Synchronizacji wybierz „To pierwszy telefon”, a drugi połącz kodem.'
                  : 'Kopia wczytana.',
              );
              syncSafely();
            } catch (e) {
              setMessage(`Nie udało się wczytać kopii: ${(e as Error).message}`);
            }
          },
        },
      ]);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <View style={{ gap: space.m }}>
      <Button label="Zapisz kopię" onPress={() => shareBackup().catch((e: Error) => setMessage(`Nie udało się zapisać kopii: ${e.message}`))} />
      <Button label="Wczytaj kopię" onPress={restore} />
      {message ? <Txt color={color.chalk}>{message}</Txt> : null}
    </View>
  );
}
