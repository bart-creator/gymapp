import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db, inTransaction } from '@/db/client';
import * as repo from '@/db/repo';
import { formatKg, parseKg } from '@/domain/format';
import { setMissing } from '@/domain/stats';
import type { Difficulty } from '@/domain/types';
import { syncSafely } from '@/sync/run';
import { BigButton, BottomBar, Button } from '@/ui/button';
import { formatSet, longDate } from '@/ui/format';
import { Stepper } from '@/ui/stepper';
import { color, personColor, space, touch } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type SetRow = Awaited<ReturnType<typeof repo.setsForWorkout>>[number];
type Loaded = {
  day: number;
  startedAt: number;
  people: Person[];
  counted: Record<string, boolean>;
  sets: SetRow[];
  view: Record<string, repo.ItemView>;
};

const int = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : null);

/** Correcting a finished set: statistics are computed from sets, so everything updates. */
function EditSheet({ set, view, onClose, onSaved }: { set: SetRow; view: repo.ItemView; onClose: () => void; onSaved: () => void }) {
  const [draft, setDraft] = useState(set);
  const ex = view.exercise;
  const seconds = ex.measure === 'seconds';
  const save = async () => {
    await repo.updateSet(db, set.id, {
      loadG: draft.loadG,
      reps: draft.reps,
      seconds: draft.seconds,
      difficulty: draft.difficulty,
    });
    onSaved();
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Txt variant="title" style={{ flex: 1 }}>
            {`${ex.name}, ${set.kind === 'warmup' ? 'rozgrzewka' : `seria ${set.setIndex}`}`}
          </Txt>
          <Button label="Anuluj" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ padding: space.l, gap: space.xl }} keyboardShouldPersistTaps="handled">
          {ex.loadType !== 'band' ? (
            <Stepper
              label={ex.loadType === 'assisted' ? 'Wspomaganie' : ex.loadType === 'bodyweight' ? 'Dodatkowy ciężar' : 'Ciężar'}
              unit="kg"
              value={draft.loadG}
              step={ex.stepG ?? 2500}
              format={formatKg}
              parse={parseKg}
              onChange={(loadG) => setDraft({ ...draft, loadG })}
            />
          ) : null}
          <Stepper
            label={seconds ? 'Sekundy' : 'Powtórzenia'}
            value={seconds ? draft.seconds : draft.reps}
            step={1}
            format={String}
            parse={int}
            onChange={(v) => setDraft(seconds ? { ...draft, seconds: v } : { ...draft, reps: v })}
          />
          <View style={styles.choice}>
            {(
              [
                ['easy', 'Lekko'],
                ['right', 'W sam raz'],
                ['hard', 'Ciężko'],
              ] as [Difficulty, string][]
            ).map(([v, label]) => (
              <Button
                key={v}
                flex
                label={label}
                selected={draft.difficulty === v}
                onPress={() =>
                  setDraft({
                    ...draft,
                    difficulty: draft.difficulty === v ? null : v,
                  })
                }
              />
            ))}
          </View>
        </ScrollView>
        <BottomBar>
          <BigButton label="Zapisz poprawkę" onPress={save} />
        </BottomBar>
      </View>
    </Modal>
  );
}

export default function WorkoutHistory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState<SetRow | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [version, setVersion] = useState(0); // bumped after a correction to reload

  useEffect(() => {
    (async () => {
      const ws = await repo.finishedWorkouts(db);
      const w = ws.find((x) => x.id === id);
      if (!w) throw new Error('nie ma takiego treningu');
      const all = await repo.getPeople(db);
      setData({
        day: w.day,
        startedAt: w.startedAt,
        people: all.filter((p) => w.participants.some((x) => x.personId === p.id)),
        counted: Object.fromEntries(w.participants.map((x) => [x.personId, x.counted])),
        sets: await repo.setsForWorkout(db, id),
        view: await repo.workoutView(db, id),
      });
    })().catch(setError);
  }, [id, version]);

  if (error) {
    return (
      <SafeAreaView style={[styles.root, { padding: space.l }]}>
        <Txt color={color.muted}>Nie udało się wczytać treningu. Szczegóły: {error.message}</Txt>
      </SafeAreaView>
    );
  }
  if (!data) return null;

  const toggleCounted = async (personId: string) => {
    try {
      await inTransaction(() => repo.setCounted(db, id, personId, !data.counted[personId]));
      setVersion((v) => v + 1);
      syncSafely();
    } catch (e) {
      setError(e as Error);
    }
  };

  // Exercises in the order they were done.
  const itemIds = [...new Set(data.sets.map((s) => s.workoutItemId))];

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button label="Wróć" onPress={() => router.back()} />
        </View>
        <Txt variant="display" accessibilityRole="header">{`Dzień ${data.day}`}</Txt>
        <Txt color={color.muted}>{`${longDate(data.startedAt)}. Dotknij serii, żeby ją poprawić.`}</Txt>
        {data.sets.length === 0 ? <Txt color={color.muted}>W tym treningu nie zapisano żadnej serii.</Txt> : null}
        {data.people.map((p) => (
          <View key={p.id} style={styles.section}>
            <Txt variant="title" color={personColor(p.slug)}>
              {p.name}
            </Txt>
            <View style={{ gap: space.xs }}>
              <Button
                label={data.counted[p.id] ? 'Zaliczony: zmień na niezaliczony' : 'Niezaliczony: zmień na zaliczony'}
                onPress={() => toggleCounted(p.id)}
              />
              <Txt variant="caption" color={color.faint}>
                Zmiana poprawia karnet i numery tygodni.
              </Txt>
            </View>
            {itemIds.map((itemId) => {
              const sets = data.sets.filter((s) => s.workoutItemId === itemId && s.personId === p.id);
              if (!sets.length) return null;
              const v = data.view[itemId];
              return (
                <View key={itemId} style={{ gap: space.s }}>
                  <Txt variant="label" color={color.muted}>
                    {v.exercise.name}
                  </Txt>
                  <View style={styles.sets}>
                    {sets.map((s) => {
                      const empty = s.reps === null && s.seconds === null;
                      const missing = s.kind === 'working' && setMissing(v.exercise.loadType, s);
                      const text = `${formatSet(s, v.exercise.loadType)}${missing ? ', brak kg' : ''}`;
                      return (
                        <Pressable
                          key={s.id}
                          accessibilityRole="button"
                          accessibilityLabel={`${s.kind === 'warmup' ? 'Rozgrzewka' : `Seria ${s.setIndex}`}: ${empty ? 'pusta, uzupełnij' : text}`}
                          onPress={() => setEditing(s)}
                          style={[styles.set, (empty || missing) && styles.empty]}
                        >
                          <Txt variant="label" color={s.kind === 'warmup' ? color.muted : color.chalk}>
                            {empty ? 'Uzupełnij' : text}
                          </Txt>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
      {editing ? (
        <EditSheet
          set={editing}
          view={data.view[editing.workoutItemId]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, gap: space.xl, paddingBottom: space.xxxl },
  section: {
    gap: space.l,
    paddingTop: space.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
  },
  sets: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  set: {
    minHeight: touch.min,
    minWidth: 72,
    paddingHorizontal: space.m,
    borderRadius: 8,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: color.chalk,
  },
  sheet: { flex: 1, backgroundColor: color.ground, paddingBottom: space.xl },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.l,
    paddingTop: space.xl,
  },
  choice: { flexDirection: 'row', gap: space.s },
});
