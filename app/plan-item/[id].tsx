import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { formatKg, parseKg } from '@/domain/format';
import type { LoadType } from '@/domain/types';
import { Button } from '@/ui/button';
import { ExerciseArt } from '@/ui/exercise-art';
import { LOAD_LABEL, formatScore, formatSet, metricLabel, shortDate } from '@/ui/format';
import { LineChart } from '@/ui/line-chart';
import { pickExerciseMedia } from '@/ui/media';
import { Stepper } from '@/ui/stepper';
import { color, font, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type History = Awaited<ReturnType<typeof repo.exerciseHistory>>;

const int = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : null);
const LOAD_TYPES = Object.keys(LOAD_LABEL) as LoadType[];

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

export default function PlanItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [row, setRow] = useState<repo.PlanRow | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [who, setWho] = useState<Person | null>(null);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reload = useCallback(async () => setRow(await repo.planItem(db, id)), [id]);

  useEffect(() => {
    (async () => {
      await reload();
      const ps = await repo.getPeople(db);
      setPeople(ps);
      setWho(ps[0]);
    })().catch(setError);
  }, [reload]);

  useEffect(() => {
    if (!row || !who) return;
    (async () => {
      setNote((await repo.getNote(db, row.exercise.id, who.id))?.text ?? '');
      setHistory(await repo.exerciseHistory(db, row.exercise.id, who.id));
    })().catch(setError);
  }, [row, who]);

  if (error) {
    return (
      <SafeAreaView style={[styles.root, { padding: space.l }]}>
        <Txt color={color.muted}>Nie udało się wczytać ćwiczenia. Szczegóły: {error.message}</Txt>
      </SafeAreaView>
    );
  }
  if (!row || !who) return null;
  const { item, exercise } = row;

  const plan = async (patch: repo.PlanPatch) => {
    await repo.updatePlanItem(db, item.id, patch);
    await reload();
  };
  const ex = async (patch: repo.ExercisePatch) => {
    await repo.updateExercise(db, exercise.id, patch);
    await reload();
  };

  const chooseLoadType = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Typ obciążenia', options: [...LOAD_TYPES.map((t) => LOAD_LABEL[t]), 'Anuluj'], cancelButtonIndex: LOAD_TYPES.length },
      (i) => i < LOAD_TYPES.length && ex({ loadType: LOAD_TYPES[i] }),
    );

  const remove = () =>
    Alert.alert('Usunąć z planu?', `${exercise.name} zniknie z Dnia ${item.day}. Historia zostaje.`, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: async () => {
          await repo.removePlanItem(db, item.id);
          router.back();
        },
      },
    ]);

  const setMedia = async () => {
    const uri = await pickExerciseMedia();
    if (uri) await ex({ mediaUri: uri });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={{ alignSelf: 'flex-start' }}>
          <Button label="Wróć" onPress={() => router.back()} />
        </View>
        <Txt variant="display" accessibilityRole="header">
          {exercise.name}
        </Txt>
        <ExerciseArt slug={exercise.slug} mediaUri={exercise.mediaUri} note={exercise.animationNote} />
        <View style={styles.choice}>
          <Button flex label={exercise.mediaUri ? 'Zmień film' : 'Własny film lub zdjęcie'} onPress={setMedia} />
          {exercise.mediaUri && exercise.slug ? <Button flex label="Przywróć rysunek" onPress={() => ex({ mediaUri: null })} /> : null}
        </View>

        <View style={styles.choice}>
          {people.map((p) => (
            <Button key={p.id} flex label={p.name} tint={personColor(p.slug)} selected={who.id === p.id} onPress={() => setWho(p)} />
          ))}
        </View>

        <Section title="Notatka">
          <TextInput
            accessibilityLabel={`Notatka: ${who.name}`}
            value={note}
            onChangeText={setNote}
            onBlur={() => repo.saveNote(db, exercise.id, who.id, note)}
            placeholder="Na przykład wskazówka od trenera"
            placeholderTextColor={color.faint}
            multiline
            style={styles.note}
          />
        </Section>

        <Section title="Wyniki">
          {history?.metric ? (
            <>
              <Txt variant="caption" color={color.muted}>
                {metricLabel[history.metric]}
              </Txt>
              <LineChart
                series={[{ id: who.id, name: who.name, color: personColor(who.slug), points: history.scores.map((s) => ({ x: s.date, y: s.value })) }]}
                formatY={(v) => formatScore(history.metric!, v)}
                formatX={shortDate}
                summary={`${metricLabel[history.metric]}, ${history.scores.length} treningów`}
              />
            </>
          ) : null}
          {history && history.workouts.length === 0 ? <Txt color={color.muted}>{`${who.name} jeszcze tego nie robił.`}</Txt> : null}
          {history?.workouts.slice(0, 8).map((w) => (
            <View key={w.workoutId} style={styles.historyRow}>
              <Txt variant="label" color={color.muted} style={{ width: 72 }}>
                {shortDate(w.date)}
              </Txt>
              <Txt style={{ flex: 1 }}>
                {w.sets
                  .filter((s) => s.kind === 'working')
                  .map((s) => formatSet(s, exercise.loadType))
                  .join(', ')}
                {history.records.includes(w.workoutId) ? ' (rekord)' : ''}
              </Txt>
            </View>
          ))}
        </Section>

        <Section title={`W planie Dnia ${item.day}`}>
          <Txt variant="caption" color={color.faint}>
            Zmiany działają od następnego treningu.
          </Txt>
          <Stepper label="Serie robocze, od" value={item.minSets} step={1} format={String} parse={int} onChange={(v) => v && plan({ minSets: v, maxSets: Math.max(v, item.maxSets) })} />
          <Stepper label="Serie robocze, do" value={item.maxSets} step={1} format={String} parse={int} onChange={(v) => v && plan({ maxSets: v, minSets: Math.min(v, item.minSets) })} />
          <Stepper label="Powtórzenia, od" value={item.repsMin} step={1} format={String} parse={int} onChange={(v) => v && plan({ repsMin: v, repsMax: Math.max(v, item.repsMax) })} />
          <Stepper label="Powtórzenia, do" value={item.repsMax} step={1} format={String} parse={int} onChange={(v) => v && plan({ repsMax: v, repsMin: Math.min(v, item.repsMin) })} />
          <Stepper
            label="Przerwa, pierwszy sygnał (s)"
            caption="Puste pole: tylko jeden sygnał, „Czas na serię”."
            value={item.restMinS}
            step={15}
            format={String}
            parse={int}
            onChange={(v) => plan({ restMinS: v ? Math.min(v, item.restMaxS) : null })}
          />
          <Stepper
            label="Przerwa, czas na serię (s)"
            value={item.restMaxS}
            step={15}
            format={String}
            parse={int}
            onChange={(v) => v && plan({ restMaxS: v, restMinS: item.restMinS === null ? null : Math.min(item.restMinS, v) })}
          />
          <View style={styles.choice}>
            <Button flex label="Rozgrzewka 1 × 5" selected={item.warmupSets > 0} onPress={() => plan({ warmupSets: item.warmupSets ? 0 : 1, warmupReps: item.warmupReps ?? 5 })} />
            <Button flex label="Na stronę" selected={item.perSide} onPress={() => plan({ perSide: !item.perSide })} />
          </View>
        </Section>

        <Section title="Ćwiczenie">
          <Txt variant="caption" color={color.faint}>
            Te ustawienia dotyczą ćwiczenia w obu dniach.
          </Txt>
          <Button label={`Obciążenie: ${LOAD_LABEL[exercise.loadType]}`} onPress={chooseLoadType} />
          {exercise.loadType !== 'band' ? (
            <Stepper label="Krok ciężaru" unit="kg" value={exercise.stepG} step={500} format={formatKg} parse={parseKg} onChange={(v) => v && ex({ stepG: v })} />
          ) : null}
          {exercise.loadType === 'barbell' ? (
            <Stepper label="Gryf" caption="Doliczany tylko do statystyk." unit="kg" value={exercise.barG} step={2500} format={formatKg} parse={parseKg} onChange={(v) => v !== null && ex({ barG: v })} />
          ) : null}
          <View style={styles.choice}>
            <Button flex label="Powtórzenia" selected={exercise.measure === 'reps'} onPress={() => ex({ measure: 'reps' })} />
            <Button flex label="Sekundy" selected={exercise.measure === 'seconds'} onPress={() => ex({ measure: 'seconds' })} />
          </View>
        </Section>

        <Button label={`Usuń z planu Dnia ${item.day}`} tint={color.muted} onPress={remove} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, gap: space.xl, paddingBottom: space.xxxl },
  section: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  choice: { flexDirection: 'row', gap: space.s },
  note: {
    minHeight: 88,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: color.line,
    padding: space.m,
    color: color.chalk,
    fontFamily: font.text,
    fontSize: 18,
    textAlignVertical: 'top',
  },
  historyRow: { flexDirection: 'row', gap: space.m, alignItems: 'baseline' },
});
