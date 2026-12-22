import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { formatKg, parseKg } from '@/domain/format';
import { shareCoachExport } from '@/export/share';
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

  useFocusEffect(
    useCallback(() => {
      repo.bodyWeights(db, person.id).then((ws) => {
        setLast(ws[0] ?? null);
        setDraft(ws[0]?.grams ?? null);
      });
    }, [person.id]),
  );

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

        <Section title="Jeszcze nie działa">
          <Txt color={color.muted}>Parowanie telefonów, stan synchronizacji i kopia zapasowa pojawią się w kolejnych wersjach.</Txt>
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
