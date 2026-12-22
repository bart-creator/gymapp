import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { ItemView } from '../../db/repo';
import { BigButton, BottomBar, Button } from '../button';
import { Clock } from '../clock';
import { ExerciseArt } from '../exercise-art';
import { color, space, touch } from '../theme';
import { Txt } from '../txt';
import { TopRow } from './top-row';

/** Shared activation drills: two sets each to tick off, no results. */
export function WarmupView({
  items,
  checks,
  now,
  onCheck,
  onNext,
  onMenu,
}: {
  items: ItemView[];
  checks: Record<string, number>;
  now: number;
  onCheck: (itemId: string, checks: number) => void;
  onNext: () => void;
  onMenu: () => void;
}) {
  // Optional 60 s timer for holds and breaks; it only lives on this screen, nothing depends on it.
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const finished = items.filter(({ item }) => (checks[item.id] ?? 0) >= 2).length;
  const running = endsAt !== null && now < endsAt;
  useEffect(() => {
    if (endsAt === null) return;
    const id = setTimeout(() => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setEndsAt(null);
    }, endsAt - Date.now());
    return () => clearTimeout(id);
  }, [endsAt]);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={{ gap: space.s }}>
          <TopRow status={`Zrobione ${finished} z ${items.length}`} onMenu={onMenu} />
          <Txt variant="hero" accessibilityRole="header">
            Rozgrzewka
          </Txt>
          <Txt>Każde ćwiczenie po dwie serie. Po serii dotknij jej przycisku.</Txt>
        </View>
        <View style={styles.timer}>
          {running ? <Clock ms={endsAt - now} size={56} /> : null}
          <Button label={running ? 'Zatrzymaj' : 'Odlicz 60 s'} onPress={() => setEndsAt(running ? null : Date.now() + 60_000)} />
        </View>
        {items.map(({ item, exercise }) => {
          const done = (checks[item.id] ?? 0) >= 2;
          return (
            <View key={item.id} style={styles.row}>
              <View style={{ gap: space.s }}>
                <Txt variant="title">{exercise.name}</Txt>
                {done ? null : <Txt color={color.muted}>{`${item.maxSets} serie po ${item.repsMin}–${item.repsMax} powtórzeń`}</Txt>}
              </View>
              {/* A finished drill folds up, so the next one moves into view. */}
              {done ? null : <ExerciseArt slug={exercise.slug} mediaUri={exercise.mediaUri} note={exercise.animationNote} maxWidth={360} />}
              <View style={styles.checks}>
                {[1, 2].map((n) => {
                  const on = (checks[item.id] ?? 0) >= n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${exercise.name}, seria ${n}`}
                      onPress={() => onCheck(item.id, on ? n - 1 : n)}
                      style={[styles.check, on && styles.checked]}>
                      {on ? <SymbolView name="checkmark" tintColor={color.ground} size={22} weight="bold" /> : null}
                      <Txt variant="small" color={on ? color.ground : color.muted}>{`Seria ${n}`}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
      <BottomBar>
        <BigButton label="Przejdź do ćwiczeń" hint={finished === items.length ? 'Rozgrzewka zrobiona' : 'Resztę rozgrzewki możesz pominąć'} onPress={onNext} />
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.l, paddingTop: 0, gap: space.xl, paddingBottom: space.xxl },
  row: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  checks: { flexDirection: 'row', gap: space.s },
  timer: { flexDirection: 'row', alignItems: 'center', gap: space.l },
  check: {
    flex: 1,
    minHeight: touch.min,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: color.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
  },
  checked: { backgroundColor: color.chalk, borderColor: color.chalk },
});
