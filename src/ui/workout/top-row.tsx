import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { color, touch } from '../theme';
import { Txt } from '../txt';

/** Where you are in the workout, and the menu. Named in words: three dots alone say nothing to a first-timer. */
export function TopRow({ status, onMenu }: { status: string; onMenu: () => void }) {
  return (
    <View style={styles.row}>
      <Txt variant="label" color={color.muted} style={{ flex: 1 }}>
        {status}
      </Txt>
      <Pressable accessibilityRole="button" accessibilityLabel="Opcje treningu" onPress={onMenu} hitSlop={8} style={({ pressed }) => [styles.menu, pressed && { opacity: 0.6 }]}>
        <Txt variant="small" color={color.muted}>
          Opcje
        </Txt>
        <SymbolView name="ellipsis" tintColor={color.muted} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  menu: { minWidth: touch.min, minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
});
