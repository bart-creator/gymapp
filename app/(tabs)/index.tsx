import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { getMeta } from '@/sync/engine';
import { localSql } from '@/sync/local';
import type { Day } from '@/domain/types';
import { type DayCounts, currentWeek, nextDay, nextDayTogether, weekForDay } from '@/domain/weeks';
import { BigButton, BottomBar, Button } from '@/ui/button';
import { PunchCard } from '@/ui/punch-card';
import { color, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type Data = {
  people: Person[];
  counts: Record<string, DayCounts>;
  summaries: Record<string, Awaited<ReturnType<typeof repo.personSummary>>>;
  active: boolean;
};

const formatDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });
const formatPct = (pct: number) => `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1).replace('.', ',')}%`;

export default function Today() {
  const [data, setData] = useState<Data | null>(null);
  const [who, setWho] = useState<'together' | string>('together');
  const [dayOverride, setDayOverride] = useState<Day | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const defaultApplied = useRef(false);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const people = await repo.getPeople(db);
        const cycle = await repo.currentCycle(db);
        const counts: Data['counts'] = {};
        const summaries: Data['summaries'] = {};
        for (const p of people) {
          counts[p.id] = await repo.dayCounts(db, p.id, cycle.id);
          summaries[p.id] = await repo.personSummary(db, p.id);
        }
        if (!defaultApplied.current) {
          defaultApplied.current = true;
          const d = await getMeta(localSql, 'default_who');
          if (d && (d === 'together' || people.some((p) => p.id === d))) setWho(d);
        }
        setData({ people, counts, summaries, active: (await repo.activeWorkout(db)) !== null });
      })().catch(setError);
    }, []),
  );

  if (error) {
    return (
      <SafeAreaView style={[styles.root, styles.content]}>
        <Txt variant="title">Nie udało się wczytać danych z telefonu.</Txt>
        <Txt color={color.muted}>Zamknij apkę i otwórz ją jeszcze raz. Szczegóły: {error.message}</Txt>
      </SafeAreaView>
    );
  }
  if (!data) return null;
  const { people, counts, summaries } = data;
  const solo = people.find((p) => p.id === who);
  const suggested = solo ? nextDay(counts[solo.id]) : nextDayTogether(counts[people[0].id], counts[people[1].id]);
  const day = dayOverride ?? suggested;
  const weeks = (solo ? [solo] : people).map((p) => weekForDay(counts[p.id], day));
  const weekText = weeks.every((w) => w === weeks[0])
    ? `tydzień ${weeks[0]}`
    : people.map((p, i) => `${p.name}: tydzień ${weeks[i]}`).join(', ');
  const cardPerson = solo ?? people.reduce((a, b) => (currentWeek(counts[a.id]) <= currentWeek(counts[b.id]) ? a : b));

  const start = async () => {
    if (data.active) return router.push('/workout');
    if (!solo) return router.push({ pathname: '/wheel', params: { day: String(day) } });
    setBusy(true);
    try {
      await repo.startWorkout(db, day, [solo.id]);
      router.push('/workout');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headline}>
          <View style={{ flex: 1 }}>
            <Txt variant="hero" accessibilityRole="header">
              Dzień {day}
            </Txt>
            <Txt variant="title" color={color.muted}>
              {weekText}
            </Txt>
          </View>
          <Button
            label="Zmień dzień"
            accessibilityLabel={`Zmień na Dzień ${day === 1 ? 2 : 1}`}
            onPress={() => setDayOverride(day === 1 ? 2 : 1)}
          />
        </View>

        <View style={styles.section}>
          <Txt variant="label" color={color.muted}>
            Kto dziś ćwiczy
          </Txt>
          <View style={styles.choice}>
            <Button flex label="Razem" selected={who === 'together'} onPress={() => setWho('together')} />
            {people.map((p) => (
              <Button key={p.id} flex label={p.name} tint={personColor(p.slug)} selected={who === p.id} onPress={() => setWho(p.id)} />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Txt variant="label" color={color.muted}>
            Karnet, cykl 8 tygodni
          </Txt>
          <PunchCard people={people} counts={counts} next={{ week: weekForDay(counts[cardPerson.id], day), day }} />
        </View>

        <View style={styles.section}>
          {people.map((p) => {
            const s = summaries[p.id];
            return (
              <View key={p.id} style={styles.stat}>
                <Txt variant="title" color={personColor(p.slug)}>
                  {p.name}
                </Txt>
                <View>
                  <Txt variant="label">
                    {s.progressPct === null ? 'Siła: zmiana po drugim treningu' : `Siła ${formatPct(s.progressPct)} od początku`}
                  </Txt>
                  <Txt variant="caption" color={color.muted}>
                    {s.lastWorkoutAt === null ? 'Jeszcze bez treningu' : `Ostatnio ${formatDate(s.lastWorkoutAt)}`}
                  </Txt>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <BottomBar>
        <BigButton label={data.active ? 'Wróć do treningu' : 'Start'} onPress={start} disabled={busy} />
      </BottomBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, paddingTop: space.xl, gap: space.xxl },
  headline: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  section: { gap: space.m },
  choice: { flexDirection: 'row', gap: space.s },
  stat: { gap: space.xs },
});
