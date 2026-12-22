import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import type { ItemView } from '../../db/repo';
import { BigButton, BottomBar } from '../button';
import { ExerciseArt } from '../exercise-art';
import { color, space, touch } from '../theme';
import { Txt } from '../txt';
import { TopRow } from './top-row';

/** Shared activation drills: two sets each to tick off, no results. */
export function WarmupView({ items, checks, onCheck, onNext, onMenu }: { items: ItemView[]; checks: Record<string, number>; onCheck: (itemId: string, checks: number) => void; onNext: () => void; onMenu: () => void }) {
  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <TopRow onMenu={onMenu}>
          <Txt variant="hero" accessibilityRole="header">
            Rozgrzewka
          </Txt>
        </TopRow>
        <Txt color={color.muted}>Razem, po dwie serie. Nic nie wpisujecie, tylko odhaczacie.</Txt>
        {items.map(({ item, exercise }) => (
          <View key={item.id} style={styles.row}>
            <View style={{ gap: space.s }}>
              <Txt variant="title">{exercise.name}</Txt>
              <Txt variant="caption" color={color.muted}>{`${item.maxSets} serie po ${item.repsMin}–${item.repsMax}`}</Txt>
            </View>
            <ExerciseArt slug={exercise.slug} note={exercise.animationNote} maxWidth={360} />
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
