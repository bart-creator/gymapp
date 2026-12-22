import * as Haptics from 'expo-haptics';
import { Pressable, type PressableProps, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { color, space, touch } from './theme';
import { Txt } from './txt';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Press feedback: a slight spring-in and a light tap, so a sweaty thumb knows it landed. No movement with Reduce Motion. */
function PressScale({ style, onPressIn, onPressOut, haptic = true, ...rest }: PressableProps & { haptic?: boolean; style?: object }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (!reduce) scale.set(withSpring(0.97, { damping: 18, stiffness: 400 }));
        if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, { damping: 14, stiffness: 300 }));
        onPressOut?.(e);
      }}
      style={[style, animated]}
    />
  );
}

/** The one big action of a screen: full width, at least 72 pt, at the bottom within thumb reach. */
export function BigButton({
  label,
  hint,
  onPress,
  tint = color.chalk,
  disabled,
}: {
  label: string;
  /** When to tap it or what follows, in one short line under the label. */
  hint?: string;
  onPress: () => void;
  tint?: string;
  disabled?: boolean;
}) {
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.big, { backgroundColor: tint, opacity: disabled ? 0.4 : 1 }]}>
      <Txt variant="button" color={color.ground}>
        {label}
      </Txt>
      {hint ? (
        <Txt variant="label" color={color.ground} style={{ textAlign: 'center' }}>
          {hint}
        </Txt>
      ) : null}
    </PressScale>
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
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.small,
        flex ? { flex: 1, paddingHorizontal: space.s } : {},
        { borderColor: selected ? tint : color.line, backgroundColor: selected ? tint : 'transparent' },
      ]}>
      <Txt variant="small" color={selected ? color.ground : tint} numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </Txt>
    </PressScale>
  );
}

/** Keeps the big button pinned to the bottom edge over scrolling content. */
export function BottomBar({ children }: { children: React.ReactNode }) {
  return <View style={styles.bar}>{children}</View>;
}

const styles = StyleSheet.create({
  big: { minHeight: touch.primary, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, paddingVertical: space.s },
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
