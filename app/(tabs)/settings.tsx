import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { formatKg, parseKg } from '@/domain/format';
import { shareCoachExport } from '@/export/share';
import { getMeta, setMeta } from '@/sync/engine';
import { localSql } from '@/sync/local';
import { BackupSection } from '@/ui/settings/backup-section';
import { SyncSection } from '@/ui/settings/sync-section';
import { Button } from '@/ui/button';
import { shortDate } from '@/ui/format';
import { Stepper } from '@/ui/stepper';
import { color, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type Weight = Awaited<ReturnType<typeof repo.bodyWeights>>[number];
type Cycle = Awaited<ReturnType<typeof repo.cycles>>[number];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt variant="title" accessibilityRole="header">
        {title}
      </Txt>
      {children}
    </View>
  );
}

/** Body weight is optional; it only lets assisted exercises count as estimated max. */
/** Who the Dziś screen starts with on this phone. Switching people needs no password. */
function DefaultProfile({ people }: { people: Person[] }) {
  const [value, setValue] = useState('together');
  useFocusEffect(
    useCallback(() => {
      getMeta(localSql, 'default_who').then((v) => setValue(v ?? 'together'));
    }, []),
  );
  const choose = (v: string) => {
    setValue(v);
    setMeta(localSql, 'default_who', v);
  };
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <Button flex label="Razem" selected={value === 'together'} onPress={() => choose('together')} />
      {people.map((p) => (
        <Button key={p.id} flex label={p.name} tint={personColor(p.slug)} selected={value === p.id} onPress={() => choose(p.id)} />
      ))}
    </View>
  );
}

/** The coach's .xlsx: a sheet per person, laid out like the coach's own sheet. Current cycle by default. */
function CoachExport() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      repo.cycles(db).then(setCycles, (e: Error) => setStatus(`Nie udało się wczytać cykli: ${e.message}`));
    }, []),
  );
  const cycle = cycles.find((c) => c.id === chosen) ?? cycles[0];
  if (!cycle) return null;
  return (
    <View style={{ gap: space.s }}>
      {cycles.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {cycles.map((c) => (
            <Button key={c.id} label={`Cykl ${c.number}`} selected={c.id === cycle.id} onPress={() => setChosen(c.id)} />
          ))}
        </View>
      ) : null}
      <Button
        label={`Wyślij arkusz, cykl ${cycle.number}`}
        onPress={async () => {
          setStatus('Przygotowuję plik…');
          try {
            await shareCoachExport(db, cycle);
            setStatus(null);
          } catch (e) {
            setStatus(`Nie udało się przygotować pliku: ${(e as Error).message}`);
          }
        }}
      />
      {status ? <Txt variant="caption" color={color.muted}>{status}</Txt> : null}
    </View>
  );
}

function BodyWeight({ person }: { person: Person }) {
  const [last, setLast] = useState<Weight | null>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const reload = useCallback(async () => {
    const ws = await repo.bodyWeights(db, person.id);
    setLast(ws[0] ?? null);
    setDraft(ws[0]?.grams ?? null);
  }, [person.id]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const remove = (w: Weight) =>
    Alert.alert('Usunąć pomiar?', `${person.name}: ${formatKg(w.grams)} kg, ${shortDate(w.measuredAt)}. Statystyki przeliczą się bez niego.`, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: async () => {
          await repo.deleteBodyWeight(db, w.id);
          setSaved(false);
          await reload();
        },
      },
    ]);

  return (
    <View style={{ gap: space.s }}>
      <Txt variant="label" color={personColor(person.slug)}>
        {person.name}
      </Txt>
      <Stepper
        label={last ? `Ostatni pomiar: ${formatKg(last.grams)} kg, ${shortDate(last.measuredAt)}` : 'Bez pomiaru'}
        unit="kg"
        value={draft}
        step={500}
        format={formatKg}
        parse={parseKg}
        onChange={(v) => {
          setDraft(v);
          setSaved(false);
        }}
      />
      <Button
        label={saved ? 'Zapisano' : 'Zapisz pomiar z dziś'}
        onPress={async () => {
          if (draft === null) return;
          await repo.addBodyWeight(db, person.id, draft);
          setSaved(true);
          setLast((await repo.bodyWeights(db, person.id))[0]);
        }}
      />
      {last ? <Button label="Usuń ostatni pomiar" tint={color.muted} onPress={() => remove(last)} /> : null}
    </View>
  );
}

export default function Settings() {
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState<Error | null>(null);
  useFocusEffect(
    useCallback(() => {
      repo.getPeople(db).then(setPeople, setError);
    }, []),
  );

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Txt variant="display" accessibilityRole="header">
          Ustawienia
        </Txt>

        {error ? <Txt color={color.muted}>Nie udało się wczytać danych. Szczegóły: {error.message}</Txt> : null}
        <Section title="Masa ciała">
          <Txt variant="caption" color={color.muted}>
            Nie trzeba. Wpisana od czasu do czasu pozwala liczyć szacowany maks w podciąganiu ze wspomaganiem.
          </Txt>
          {people.map((p) => (
            <BodyWeight key={p.id} person={p} />
          ))}
        </Section>

        <Section title="Eksport dla trenera">
          <Txt variant="caption" color={color.muted}>
            Plik .xlsx z arkuszem dla każdego, jak u trenera: Dzień 1 i Dzień 2, tygodnie w kolumnach. Otwiera się w Google Sheets i w Excelu.
          </Txt>
          <CoachExport />
        </Section>

        <Section title="Synchronizacja">
          <SyncSection />
        </Section>

        <Section title="Ten telefon">
          <Txt variant="caption" color={color.muted}>
            Kto jest wybrany na ekranie Dziś po otwarciu apki.
          </Txt>
          <DefaultProfile people={people} />
        </Section>

        <Section title="Kopia zapasowa">
          <Txt variant="caption" color={color.muted}>
            Plik ze wszystkimi treningami, na wypadek utraty obu telefonów. Zapisz go na przykład na iCloud Drive.
          </Txt>
          <BackupSection />
        </Section>

        <Section title="Źródło animacji">
          <Txt color={color.muted}>Open Exercises Dataset, Laurent Wu, CC BY 4.0</Txt>
          <Button label="Repozytorium" onPress={() => Linking.openURL('https://github.com/laurentwu/open-exercises-dataset')} />
          <Button label="Licencja CC BY 4.0" onPress={() => Linking.openURL('https://creativecommons.org/licenses/by/4.0/deed.pl')} />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, paddingTop: space.xl, gap: space.xl, paddingBottom: space.xxxl },
  section: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
});
