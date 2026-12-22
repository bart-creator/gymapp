import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ItemView } from '../../db/repo';
import { formatKg } from '../../domain/format';
import type { SetKind } from '../../domain/types';
import { BigButton, BottomBar } from '../button';
import { ExerciseArt } from '../exercise-art';
import { color, personColor, space } from '../theme';
import { Txt } from '../txt';
import { TopRow } from './top-row';

export const loadCaption: Record<string, string | undefined> = {
  barbell: 'talerze łącznie, bez gryfu',
  dumbbell: 'jeden hantel',
  stack: 'liczba ze stosu',
  assisted: 'ile pomaga maszyna: mniej znaczy trudniej',
  bodyweight: 'dodatkowy ciężar, jeśli jest',
};

export function SetView({
  person,
  view,
  info,
  firstOfExercise,
  prefillLoadG,
  onDone,
  onMenu,
}: {
  person: { name: string; slug: string };
  view: ItemView;
  info: { kind: SetKind; setIndex: number };
  firstOfExercise: boolean;
  prefillLoadG: number | null;
  onDone: () => void;
  onMenu: () => void;
}) {
  const [bigArt, setBigArt] = useState(false);
  const { item, exercise } = view;
  const tint = personColor(person.slug);
  const warmup = info.kind === 'warmup';
  const sets = item.minSets === item.maxSets ? `${item.maxSets}` : `${item.minSets}–${item.maxSets}`;
  const reps = warmup ? `${item.warmupReps}` : item.repsMin === item.repsMax ? `${item.repsMax}` : `${item.repsMin}–${item.repsMax}`;
  const unit = exercise.measure === 'seconds' ? 'sekund' : 'powtórzeń';

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <TopRow onMenu={onMenu}>
          <Txt variant="hero" color={tint} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {person.name}
          </Txt>
        </TopRow>

        <View style={{ gap: space.xs }}>
          <Txt variant="small" color={color.muted}>
            {warmup ? 'Seria rozgrzewkowa' : `Seria ${info.setIndex} z ${sets}`}
          </Txt>
          <Txt variant="display">{exercise.name}</Txt>
        </View>

        <ExerciseArt
          slug={exercise.slug}
          mediaUri={exercise.mediaUri}
          note={exercise.animationNote}
          maxWidth={firstOfExercise || bigArt ? 512 : 168}
          onPress={firstOfExercise ? undefined : () => setBigArt((b) => !b)}
        />

        <View style={{ gap: space.xs }}>
          <View style={styles.target}>
            <Txt variant="number">{reps}</Txt>
            <Txt variant="title" color={color.muted}>
              {unit}
              {item.perSide ? ' na stronę' : ''}
            </Txt>
          </View>
          <Txt color={color.muted}>
            {warmup
              ? 'Lekko, żeby się rozgrzać. Ta seria nie wchodzi do statystyk.'
              : `Skończ na ${item.repsMax} albo wcześniej, gdy psuje się technika.`}
          </Txt>
        </View>

        {exercise.loadType !== 'band' ? (
          <View style={{ gap: space.xs }}>
            <Txt variant="title">{prefillLoadG === null ? 'Ciężar wpiszesz w przerwie' : `${formatKg(prefillLoadG)} kg`}</Txt>
            {prefillLoadG !== null && loadCaption[exercise.loadType] ? (
              <Txt variant="caption" color={color.faint}>
                {loadCaption[exercise.loadType]}
              </Txt>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      <BottomBar>
        <BigButton label="Zrobione" tint={tint} onPress={onDone} />
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.l, gap: space.xl, paddingBottom: space.xxl },
  target: { flexDirection: 'row', alignItems: 'baseline', gap: space.s, flexWrap: 'wrap' },
});
