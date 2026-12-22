import { Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { color, touch } from '../theme';

/** Screen heading with the "⋯" menu: present but not in the way. */
export function TopRow({ children, onMenu }: { children: React.ReactNode; onMenu: () => void }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>{children}</View>
      <Pressable accessibilityRole="button" accessibilityLabel="Więcej opcji treningu" onPress={onMenu} hitSlop={8} style={styles.menu}>
        <SymbolView name="ellipsis" tintColor={color.muted} size={24} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  menu: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
});
