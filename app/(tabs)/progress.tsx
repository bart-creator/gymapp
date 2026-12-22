import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActionSheetIOS, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { Button } from '@/ui/button';
import { formatPct, formatScore, longDate, metricLabel, shortDate } from '@/ui/format';
import { LineChart } from '@/ui/line-chart';
import { color, personColor, space, touch } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type Data = {
  people: Person[];
  series: Record<string, { date: number; pct: number }[]>;
  records: Record<string, Awaited<ReturnType<typeof repo.personRecords>>>;
  workouts: Awaited<ReturnType<typeof repo.finishedWorkouts>>;
};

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

export default function Progress() {
  const [data, setData] = useState<Data | null>(null);
  const [whoId, setWhoId] = useState<string | null>(null);
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof repo.exerciseHistory>> | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const people = await repo.getPeople(db);
        const series: Data['series'] = {};
        const records: Data['records'] = {};
        for (const p of people) {
          series[p.id] = await repo.personProgressSeries(db, p.id);
          records[p.id] = await repo.personRecords(db, p.id);
        }
        setData({ people, series, records, workouts: await repo.finishedWorkouts(db) });
      })().catch(setError);
    }, []),
  );

  const who = data?.people.find((p) => p.id === whoId) ?? data?.people[0];
  const recs = who ? data!.records[who.id] : [];
  const chosen = recs.find((r) => r.exercise.id === exerciseId) ?? recs[0];

  useFocusEffect(
    useCallback(() => {
      if (!who || !chosen) return setHistory(null);
      repo.exerciseHistory(db, chosen.exercise.id, who.id).then(setHistory, setError);
    }, [who, chosen]),
  );

  if (error) {
    return (
      <SafeAreaView edges={['top']} style={[styles.root, { padding: space.l }]}>
        <Txt color={color.muted}>Nie udało się policzyć postępu. Szczegóły: {error.message}</Txt>
      </SafeAreaView>
    );
  }
  if (!data || !who) return null;
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? '';
  const latest = data.people
    .map((p) => (data.series[p.id].length ? `${p.name} ${formatPct(data.series[p.id].at(-1)!.pct)}` : null))
    .filter(Boolean)
    .join(', ');

  const pickExercise = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Ćwiczenie', options: [...recs.map((r) => r.exercise.name), 'Anuluj'], cancelButtonIndex: recs.length },
      (i) => i < recs.length && setExerciseId(recs[i].exercise.id),
    );

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Txt variant="display" accessibilityRole="header">
          Postęp
        </Txt>

        <Section title="Siła od początku">
          <Txt variant="caption" color={color.muted}>
            Średnia zmiana szacowanego maksa i rekordów powtórzeń, w procentach od pierwszego treningu z wynikami.
          </Txt>
          <LineChart
            series={data.people.map((p) => ({ id: p.id, name: p.name, color: personColor(p.slug), points: data.series[p.id].map((s) => ({ x: s.date, y: s.pct })) }))}
            formatY={formatPct}
            formatX={shortDate}
            zeroLine
            summary={latest ? `Zmiana siły od początku: ${latest}.` : 'Za mało treningów na porównanie.'}
          />
          {latest ? <Txt variant="label">{`Teraz: ${latest}`}</Txt> : null}
        </Section>

        <View style={styles.choice}>
          {data.people.map((p) => (
            <Button key={p.id} flex label={p.name} tint={personColor(p.slug)} selected={who.id === p.id} onPress={() => setWhoId(p.id)} />
          ))}
        </View>

        <Section title="Ćwiczenie">
          {chosen ? (
            <>
              <Button label={chosen.exercise.name} onPress={pickExercise} accessibilityLabel={`Wybierz ćwiczenie, teraz: ${chosen.exercise.name}`} />
              {history?.metric ? (
                <>
                  <Txt variant="caption" color={color.muted}>
                    {metricLabel[history.metric]}
                  </Txt>
                  <LineChart
                    series={[{ id: who.id, name: who.name, color: personColor(who.slug), points: history.scores.map((s) => ({ x: s.date, y: s.value })) }]}
                    formatY={(v) => formatScore(history.metric!, v)}
                    formatX={shortDate}
                    summary={`${chosen.exercise.name}, ${metricLabel[history.metric]}, ${history.scores.length} treningów`}
                  />
                </>
              ) : null}
            </>
          ) : (
            <Txt color={color.muted}>{`${who.name} nie ma jeszcze zapisanych wyników.`}</Txt>
          )}
        </Section>

        {recs.length ? (
          <Section title="Rekordy">
            {recs.map((r) => (
              <View key={r.exercise.id} style={styles.recRow}>
                <Txt style={{ flex: 1 }}>{r.exercise.name}</Txt>
                <View style={{ alignItems: 'flex-end' }}>
                  <Txt variant="label">{formatScore(r.metric, r.best.value)}</Txt>
                  <Txt variant="caption" color={color.faint}>
                    {`${r.metric === 'e1rm' ? 'szacowany maks, ' : ''}${shortDate(r.best.date)}`}
                  </Txt>
                </View>
              </View>
            ))}
          </Section>
        ) : null}

        <Section title="Historia treningów">
          {data.workouts.length === 0 ? <Txt color={color.muted}>Jeszcze żadnego zakończonego treningu.</Txt> : null}
          {data.workouts.map((w) => (
            <Pressable
              key={w.id}
              accessibilityRole="button"
              accessibilityHint="Otwiera serie do poprawienia."
              onPress={() => router.push({ pathname: '/history/[id]', params: { id: w.id } })}
              style={({ pressed }) => [styles.histRow, pressed && { backgroundColor: color.raised }]}>
              <Txt variant="label">{`Dzień ${w.day}, ${longDate(w.startedAt)}`}</Txt>
              <Txt variant="caption" color={color.muted}>
                {w.participants.map((p) => `${name(p.personId)}: tydzień ${p.week}${p.counted ? '' : ', niezaliczony'}`).join('; ')}
              </Txt>
            </Pressable>
          ))}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, paddingTop: space.xl, gap: space.xl, paddingBottom: space.xxxl },
  section: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  choice: { flexDirection: 'row', gap: space.s },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.xs },
  histRow: { minHeight: touch.min + 8, justifyContent: 'center', gap: 2, paddingVertical: space.s, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
});
