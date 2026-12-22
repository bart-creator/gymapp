import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { funComparison, seedOf } from '@/domain/fun';
import { BigButton, BottomBar } from '@/ui/button';
import { color, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type Row = Awaited<ReturnType<typeof repo.workoutSummary>>[number];

function duration(ms: number) {
  const min = Math.round(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

const sets = (n: number) => (n === 1 ? '1 pusta seria' : n < 5 ? `${n} puste serie` : `${n} pustych serii`);

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Txt variant="label" color={color.muted}>
        {label}
      </Txt>
      <Txt>{children}</Txt>
    </View>
  );
}

/** After the workout, per person: time, records, what beat last time, sets still to fill in. */
export default function Summary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [rows, setRows] = useState<(Row & { person: Person })[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [tonnage, setTonnage] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const people = await repo.getPeople(db);
      const summary = await repo.workoutSummary(db, id);
      setRows(summary.map((r) => ({ ...r, person: people.find((p) => p.id === r.personId)! })));
      setTonnage(await repo.workoutTonnage(db, id));
    })().catch(setError);
  }, [id]);

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Txt variant="hero" accessibilityRole="header">
          Koniec treningu
        </Txt>
        {rows && tonnage !== null && funComparison(tonnage / 1000, seedOf(id)) ? (
          <Txt variant="title">
            {`${rows.length > 1 ? 'Razem podnieśliście' : `${rows[0].person.name} podniósł`} mniej więcej tyle, co ${funComparison(tonnage / 1000, seedOf(id))}.`}
          </Txt>
        ) : null}
        {error ? <Txt color={color.muted}>Nie udało się policzyć podsumowania. Serie są zapisane. Szczegóły: {error.message}</Txt> : null}
        {rows?.map((r) => (
          <View key={r.personId} style={styles.person}>
            <Txt variant="display" color={personColor(r.person.slug)}>
              {r.person.name}
            </Txt>
            <Line label="Czas">{`${duration(r.durationMs)}${r.counted ? '' : ', trening niezaliczony'}`}</Line>
            {r.hadHistory ? (
              <>
                <Line label="Rekordy">{r.records.length ? r.records.join(', ') : 'Tym razem bez rekordu.'}</Line>
                {r.improved.length ? <Line label="Lepiej niż ostatnio">{r.improved.join(', ')}</Line> : null}
              </>
            ) : (
              <Line label="Rekordy">Pierwszy trening z wynikami. Od następnego jest się z czym porównać.</Line>
            )}
            {r.emptySets > 0 ? (
              <Line label="Do uzupełnienia">{`${sets(r.emptySets)} bez powtórzeń. Uzupełnisz je w zakładce Postęp, w historii treningów.`}</Line>
            ) : null}
          </View>
        ))}
      </ScrollView>
      <BottomBar>
        <BigButton label="Gotowe" onPress={() => router.dismissAll()} />
      </BottomBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, paddingTop: space.xl, gap: space.xxl },
  person: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
});
