import { Pressable, StyleSheet, View } from 'react-native';

import { color, space, touch } from './theme';
import { Txt } from './txt';

/** The one big action of a screen: full width, at least 72 pt, at the bottom within thumb reach. */
export function BigButton({ label, onPress, tint = color.chalk, disabled }: { label: string; onPress: () => void; tint?: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.big, { backgroundColor: tint, opacity: disabled ? 0.4 : pressed ? 0.82 : 1 }]}>
      <Txt variant="button" color={color.ground}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Secondary action: outlined, 52 pt. `selected` fills it, for segmented choices. */
export function Button({
  label,
  onPress,
  tint = color.chalk,
  selected,
  flex,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  tint?: string;
  selected?: boolean;
  flex?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.small,
        flex && { flex: 1 },
        { borderColor: selected ? tint : color.line, backgroundColor: selected ? tint : 'transparent', opacity: pressed ? 0.7 : 1 },
      ]}>
      <Txt variant="small" color={selected ? color.ground : tint} numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Keeps the big button pinned to the bottom edge over scrolling content. */
export function BottomBar({ children }: { children: React.ReactNode }) {
  return <View style={styles.bar}>{children}</View>;
}

const styles = StyleSheet.create({
  big: { minHeight: touch.primary, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l },
  small: {
    minHeight: touch.min,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.l,
  },
  bar: { paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.s, gap: space.s, backgroundColor: color.ground },
});
