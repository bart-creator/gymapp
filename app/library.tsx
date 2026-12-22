import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import type { Day, LoadType } from '@/domain/types';
import { BigButton, BottomBar, Button } from '@/ui/button';
import { ExerciseArt } from '@/ui/exercise-art';
import { LOAD_LABEL } from '@/ui/format';
import { pickExerciseMedia } from '@/ui/media';
import { color, font, space, touch } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Exercise = Awaited<ReturnType<typeof repo.library>>[number];

/** Add an exercise to a day: one from the library, or a new one with an optional photo or film. */
export default function Library() {
  const day = Number(useLocalSearchParams<{ day: string }>().day) as Day;
  const [all, setAll] = useState<Exercise[] | null>(null);
  const [name, setName] = useState('');
  const [loadType, setLoadType] = useState<LoadType>('dumbbell');
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const inPlan = new Set((await repo.planForDay(db, day)).map((r) => r.exercise.id));
      setAll((await repo.library(db)).filter((e) => !inPlan.has(e.id)));
    })().catch((e: Error) => setError(e.message));
  }, [day]);

  const add = async (exerciseId: string) => {
    await repo.addToPlan(db, day, exerciseId);
    router.back();
  };

  const create = async () => {
    if (!name.trim()) return setError('Wpisz nazwę ćwiczenia.');
    await add(await repo.createExercise(db, { name, loadType, mediaUri }));
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Txt variant="display" accessibilityRole="header" style={{ flex: 1 }}>
            {`Dodaj do Dnia ${day}`}
          </Txt>
          <Button label="Anuluj" onPress={() => router.back()} />
        </View>

        {all && all.length > 0 ? (
          <View>
            {all.map((e) => (
              <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Dodaj: ${e.name}`} onPress={() => add(e.id)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.raised }]}>
                <Txt variant="title" style={{ flex: 1 }}>
                  {e.name}
                </Txt>
                <Txt variant="caption" color={color.muted}>
                  {LOAD_LABEL[e.loadType]}
                </Txt>
              </Pressable>
            ))}
          </View>
        ) : all ? (
          <Txt color={color.muted}>Wszystkie ćwiczenia z biblioteki są już w tym dniu.</Txt>
        ) : null}

        <View style={styles.section}>
          <Txt variant="title" accessibilityRole="header">
            Nowe ćwiczenie
          </Txt>
          <TextInput
            accessibilityLabel="Nazwa ćwiczenia"
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="Nazwa"
            placeholderTextColor={color.faint}
            style={styles.input}
          />
          <Txt variant="label" color={color.muted}>
            Obciążenie
          </Txt>
          <View style={styles.wrap}>
            {(Object.keys(LOAD_LABEL) as LoadType[]).map((t) => (
              <Button key={t} label={LOAD_LABEL[t]} selected={loadType === t} onPress={() => setLoadType(t)} />
            ))}
          </View>
          {mediaUri ? <ExerciseArt slug={null} mediaUri={mediaUri} maxWidth={320} /> : null}
          <Button label={mediaUri ? 'Zmień zdjęcie lub film' : 'Dodaj zdjęcie lub film (opcjonalnie)'} onPress={async () => setMediaUri((await pickExerciseMedia()) ?? mediaUri)} />
          {error ? <Txt color={color.chalk}>{error}</Txt> : null}
        </View>
      </ScrollView>
      <BottomBar>
        <BigButton label="Dodaj nowe ćwiczenie" onPress={create} />
      </BottomBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  content: { padding: space.l, gap: space.xl, paddingBottom: space.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: touch.min + 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  section: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  input: { minHeight: touch.min, borderRadius: 8, borderWidth: 2, borderColor: color.line, paddingHorizontal: space.m, color: color.chalk, fontFamily: font.text, fontSize: 18 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
