import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { color, font, space, touch } from './theme';
import { Txt } from './txt';

/**
 * Big − value + for sweaty thumbs. Tapping the number opens the numeric keyboard.
 * An empty value is highlighted: it still needs filling in.
 */
export function Stepper({
  label,
  caption,
  value,
  step,
  format,
  parse,
  onChange,
  unit,
}: {
  label: string;
  caption?: string;
  value: number | null;
  step: number;
  format: (v: number) => string;
  parse: (text: string) => number | null;
  onChange: (v: number | null) => void;
  unit?: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const empty = value === null;
  const commit = () => {
    if (editing !== null) onChange(editing.trim() === '' ? null : (parse(editing) ?? value));
    setEditing(null);
  };

  return (
    <View style={{ gap: space.xs }}>
      <Txt variant="label" color={color.muted}>
        {label}
      </Txt>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: mniej`}
          onPress={() => onChange(Math.max(0, (value ?? 0) - step))}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}>
          <Txt variant="title">−</Txt>
        </Pressable>
        <View style={[styles.value, empty && styles.empty]}>
          <TextInput
            accessibilityLabel={label}
            value={editing ?? (empty ? '' : format(value))}
            placeholder="?"
            placeholderTextColor={color.chalk}
            onFocus={() => setEditing(empty ? '' : format(value))}
            onChangeText={setEditing}
            onBlur={commit}
            onSubmitEditing={commit}
            keyboardType="decimal-pad"
            selectTextOnFocus
            maxFontSizeMultiplier={1.3}
            style={styles.input}
          />
          {unit ? (
            <Txt variant="small" color={color.muted}>
              {unit}
            </Txt>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: więcej`}
          onPress={() => onChange((value ?? 0) + step)}
          style={({ pressed }) => [styles.btn, pressed && styles.pressed]}>
          <Txt variant="title">+</Txt>
        </Pressable>
      </View>
      {caption ? (
        <Txt variant="caption" color={color.faint}>
          {caption}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.s },
  btn: {
    width: 64,
    minHeight: touch.min + 8,
    borderRadius: 8,
    backgroundColor: color.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  value: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: space.xs,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    paddingTop: space.xs,
  },
  empty: { borderColor: color.chalk, borderStyle: 'dashed' },
  input: { fontFamily: font.display, fontSize: 44, color: color.chalk, minWidth: 48, textAlign: 'center', padding: 0 },
});
