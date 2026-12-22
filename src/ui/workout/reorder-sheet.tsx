import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BigButton, BottomBar } from '../button';
import { color, space, touch } from '../theme';
import { Txt } from '../txt';

type Row = { id: string; name: string; done: boolean };

/** Mid-workout order change: up and down buttons, big enough for a sweaty thumb. */
export function ReorderSheet({ rows, onSave, onClose }: { rows: Row[]; onSave: (ids: string[]) => void; onClose: () => void }) {
  const [order, setOrder] = useState(rows);
  const move = (i: number, by: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setOrder(next);
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.head}>
          <Txt variant="display" accessibilityRole="header" style={{ flex: 1 }}>
            Kolejność ćwiczeń
          </Txt>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancel}>
            <Txt variant="small" color={color.muted}>
              Anuluj
            </Txt>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.l }}>
          {order.map((r, i) => (
            <View key={r.id} style={styles.row}>
              <Txt variant="label" color={r.done ? color.faint : color.chalk} style={{ flex: 1 }}>
                {r.name}
                {r.done ? ' (zrobione)' : ''}
              </Txt>
              {([-1, 1] as const).map((by) => {
                const disabled = i + by < 0 || i + by >= order.length;
                return (
                  <Pressable
                    key={by}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.name}: ${by < 0 ? 'wyżej' : 'niżej'}`}
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    onPress={() => move(i, by)}
                    style={[styles.arrow, disabled && { opacity: 0.25 }]}>
                    <SymbolView name={by < 0 ? 'chevron.up' : 'chevron.down'} tintColor={color.chalk} size={22} weight="bold" />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
        <BottomBar>
          <BigButton label="Zapisz kolejność" onPress={() => onSave(order.map((r) => r.id))} />
        </BottomBar>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground, paddingBottom: space.xl },
  head: { flexDirection: 'row', alignItems: 'center', padding: space.l, paddingTop: space.xl },
  cancel: { minHeight: touch.min, justifyContent: 'center', paddingLeft: space.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: touch.min + 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  arrow: { width: touch.min, height: touch.min, borderRadius: 8, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' },
});
