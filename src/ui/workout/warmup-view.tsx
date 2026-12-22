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
        <TopRow onMenu={onMenu}>
          <Txt variant="hero" accessibilityRole="header">
            Rozgrzewka
          </Txt>
        </TopRow>
        <Txt color={color.muted}>Razem, po dwie serie. Nic nie wpisujecie, tylko odhaczacie.</Txt>
        <View style={styles.timer}>
          {running ? <Clock ms={endsAt - now} size={56} /> : null}
          <Button label={running ? 'Zatrzymaj' : 'Odlicz 60 s'} onPress={() => setEndsAt(running ? null : Date.now() + 60_000)} />
        </View>
        {items.map(({ item, exercise }) => (
          <View key={item.id} style={styles.row}>
            <View style={{ gap: space.s }}>
              <Txt variant="title">{exercise.name}</Txt>
              <Txt variant="caption" color={color.muted}>{`${item.maxSets} serie po ${item.repsMin}–${item.repsMax}`}</Txt>
            </View>
            <ExerciseArt slug={exercise.slug} mediaUri={exercise.mediaUri} note={exercise.animationNote} maxWidth={360} />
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
        ))}
      </ScrollView>
      <BottomBar>
        <BigButton label="Ćwiczenia główne" onPress={onNext} />
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.l, gap: space.xl, paddingBottom: space.xxl },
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
