import { SymbolView } from 'expo-symbols';
import { router, useFocusEffect } from 'expo-router';
import { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReorderableList, { type ReorderableListReorderEvent, reorderItems, useReorderableDrag } from 'react-native-reorderable-list';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import type { Day } from '@/domain/types';
import { BottomBar, Button } from '@/ui/button';
import { color, space, touch } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const range = (a: number | null, b: number) => (a === null || a === b ? `${b}` : `${a}–${b}`);

function planSummary(item: repo.PlanRow['item']) {
  const sets = range(item.minSets, item.maxSets);
  const reps = range(item.repsMin, item.repsMax);
  return `${item.warmupSets ? 'rozgrzewka + ' : ''}${sets} × ${reps}${item.perSide ? ' na stronę' : ''}, przerwa ${range(item.restMinS, item.restMaxS)} s`;
}

const Row = memo(function Row({ row }: { row: repo.PlanRow }) {
  const drag = useReorderableDrag();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/plan-item/[id]', params: { id: row.item.id } })}
      onLongPress={drag}
      accessibilityRole="button"
      accessibilityHint="Przytrzymaj i przeciągnij, żeby zmienić kolejność."
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.raised }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="title">{row.exercise.name}</Txt>
        <Txt variant="caption" color={color.muted}>
          {row.item.checkOnly ? `Rozgrzewka razem: ${planSummary(row.item)}` : planSummary(row.item)}
        </Txt>
      </View>
      <SymbolView name="line.3.horizontal" tintColor={color.faint} size={22} />
    </Pressable>
  );
});

export default function Exercises() {
  const [day, setDay] = useState<Day>(1);
  const [rows, setRows] = useState<repo.PlanRow[] | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useFocusEffect(
    useCallback(() => {
      repo.planForDay(db, day).then(setRows, setError);
    }, [day]),
  );

  const onReorder = ({ from, to }: ReorderableListReorderEvent) => {
    if (!rows) return;
    const next = reorderItems(rows, from, to);
    setRows(next);
    repo.reorderPlan(db, next.map((r) => r.item.id)).catch(setError);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <View style={styles.head}>
        <Txt variant="display" accessibilityRole="header">
          Ćwiczenia
        </Txt>
        <View style={styles.choice}>
          {([1, 2] as const).map((d) => (
            <Button key={d} flex label={`Dzień ${d}`} selected={day === d} onPress={() => setDay(d)} />
          ))}
        </View>
        <Txt variant="caption" color={color.faint}>
          Zmiany działają od następnego treningu. Historia zostaje bez zmian. Przytrzymaj wiersz, żeby go przeciągnąć.
        </Txt>
      </View>
      {error ? (
        <Txt color={color.muted} style={{ padding: space.l }}>
          Nie udało się wczytać planu. Szczegóły: {error.message}
        </Txt>
      ) : rows && rows.length === 0 ? (
        <Txt color={color.muted} style={{ padding: space.l }}>
          Ten dzień nie ma jeszcze ćwiczeń. Dodaj pierwsze z biblioteki.
        </Txt>
      ) : rows ? (
        <ReorderableList data={rows} onReorder={onReorder} keyExtractor={(r) => r.item.id} renderItem={({ item }) => <Row row={item} />} />
      ) : null}
      <BottomBar>
        <Button label="Dodaj ćwiczenie" onPress={() => router.push({ pathname: '/library', params: { day: String(day) } })} />
      </BottomBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  head: { padding: space.l, paddingTop: space.xl, gap: space.m },
  choice: { flexDirection: 'row', gap: space.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    minHeight: touch.min + 20,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
    backgroundColor: color.ground,
  },
});
