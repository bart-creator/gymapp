import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { db } from '../../db/client';
import * as repo from '../../db/repo';
import { getMeta, joinHousehold, setMeta } from '../../sync/engine';
import { localSql } from '../../sync/local';
import { syncSafely, useSyncStatus } from '../../sync/run';
import { createHousehold, createPairingCode, redeemPairingCode, supabaseRemote } from '../../sync/supabase';
import { Button } from '../button';
import { color, font, space, touch } from '../theme';
import { Txt } from '../txt';

const time = (ms: number) => new Date(ms).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function confirm(title: string, message: string, action: string): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Anuluj', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

/** Pairing and sync state (chapter 13). Everything works without it; it only copies finished workouts between phones. */
export function SyncSection() {
  const status = useSyncStatus();
  const [household, setHousehold] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [shownCode, setShownCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getMeta(localSql, 'household_id').then(setHousehold);
      syncSafely();
    }, []),
  );

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (e) {
      setMessage(`Nie udało się: ${(e as Error).message}. Sprawdź internet i spróbuj jeszcze raz.`);
    } finally {
      setBusy(false);
    }
  };

  if (status.state === 'off') {
    return <Txt color={color.muted}>Synchronizacja nie jest jeszcze skonfigurowana. Apka działa w pełni bez niej.</Txt>;
  }

  const join = (
    <>
      <TextInput
        accessibilityLabel="Kod z pierwszego telefonu"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
        placeholder="Kod z pierwszego telefonu"
        placeholderTextColor={color.faint}
        autoCapitalize="characters"
        autoCorrect={false}
        style={styles.input}
      />
      <Button
        label="Połącz z kodem"
        onPress={() =>
          run(async () => {
            if (code.length !== 8) return setMessage('Kod ma 8 znaków.');
            if (await repo.activeWorkout(db)) return setMessage('Najpierw zakończ trwający trening.');
            const ok = await confirm(
              'Połączyć ten telefon?',
              'Dane z tego telefonu zostaną zastąpione danymi z pierwszego. Jeśli są tu treningi, których tam nie ma, najpierw zapisz kopię zapasową.',
              'Połącz',
            );
            if (!ok) return;
            const h = await redeemPairingCode(code);
            if (!h) return setMessage('Ten kod jest zły albo wygasł. Poproś o nowy na pierwszym telefonie.');
            if (h === household) return setMessage('To kod z tego telefonu. Wpisz go na drugim.');
            await syncSafely(); // let a running sync finish, or it could write into the new household's data
            await joinHousehold(localSql, supabaseRemote, h);
            setHousehold(h);
            setCode('');
            setShownCode(null);
            await syncSafely();
          })
        }
      />
    </>
  );

  if (!household) {
    return (
      <View style={{ gap: space.m }}>
        <Txt color={color.muted}>Na pierwszym telefonie utwórz wspólne konto. Na drugim wpisz kod, który pokaże pierwszy.</Txt>
        <Button
          label="To pierwszy telefon"
          onPress={() =>
            run(async () => {
              const h = await createHousehold();
              await setMeta(localSql, 'household_id', h);
              setHousehold(h);
              await syncSafely();
            })
          }
        />
        {join}
        {message ? <Txt color={color.chalk}>{message}</Txt> : null}
      </View>
    );
  }

  const line =
    status.state === 'syncing'
      ? 'Synchronizuję…'
      : status.state === 'waiting'
        ? 'Synchronizacja czeka. Wszystko jest zapisane w telefonie i wyśle się samo, gdy serwer odpowie.'
        : status.lastAt
          ? `Zsynchronizowano ${time(status.lastAt)}.`
          : 'Jeszcze nie zsynchronizowano.';

  return (
    <View style={{ gap: space.m }}>
      <Txt accessibilityLiveRegion="polite">{line}</Txt>
      {status.pending > 0 ? <Txt variant="caption" color={color.muted}>{`Czeka na wysłanie: ${status.pending}.`}</Txt> : null}
      <Button label="Synchronizuj teraz" onPress={() => run(syncSafely)} />
      <Button label="Pokaż kod dla drugiego telefonu" onPress={() => run(async () => setShownCode(await createPairingCode(household)))} />
      {shownCode ? (
        <View style={{ gap: space.xs }}>
          <Txt style={styles.code} accessibilityLabel={`Kod: ${shownCode.split('').join(' ')}`}>
            {shownCode}
          </Txt>
          <Txt variant="caption" color={color.muted}>
            Wpisz go na drugim telefonie w ciągu 10 minut. Działa jeden raz.
          </Txt>
        </View>
      ) : null}
      <Txt variant="caption" color={color.muted}>
        Ten telefon miał być drugi? Wpisz kod z pierwszego.
      </Txt>
      {join}
      {busy ? <Txt variant="caption" color={color.muted}>Chwilę…</Txt> : null}
      {message ? <Txt color={color.chalk}>{message}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: touch.min,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: color.line,
    paddingHorizontal: space.m,
    color: color.chalk,
    fontFamily: font.display,
    fontSize: 28,
    letterSpacing: 4,
  },
  code: { fontFamily: font.display, fontSize: 48, letterSpacing: 6, color: color.chalk },
});
