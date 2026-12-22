import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const PIECES = 26;

function Piece({ i, tint, width }: { i: number; tint: string; width: number }) {
  const t = useSharedValue(0);
  // Fixed per piece, so the burst looks scattered without randomness at render.
  const x = ((i * 37) % 100) / 100;
  const drift = (((i * 53) % 21) - 10) * 4;
  const spin = ((i * 29) % 7) * 90;
  useEffect(() => {
    t.value = withTiming(1, { duration: 1100 + (i % 5) * 80, easing: Easing.out(Easing.quad) });
  }, [t, i]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value * t.value,
    transform: [{ translateX: x * width + drift * t.value }, { translateY: -20 + t.value * 300 }, { rotate: `${spin * t.value}deg` }],
  }));
  return <Animated.View style={[styles.piece, { backgroundColor: tint, opacity: 0.6 + (i % 3) * 0.2 }, style]} />;
}

/** A short burst in the person's colour over the top of the screen, never over the buttons. Off with Reduce Motion. */
export function Confetti({ tint }: { tint: string }) {
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={styles.layer}>
      {Array.from({ length: PIECES }, (_, i) => (
        <Piece key={i} i={i} tint={tint} width={width} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, height: 320, overflow: 'hidden' },
  piece: { position: 'absolute', width: 8, height: 14, borderRadius: 2 },
});
