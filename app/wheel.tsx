import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import type { Day } from '@/domain/types';
import { pickStarter } from '@/domain/wheel';
import { BigButton, BottomBar, Button } from '@/ui/button';
import { color, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];

/**
 * Two equal halves, Przemek on the left, Bartek on the right; the pointer is at the top.
 * Rotating the disc clockwise by θ puts Przemek under the pointer when θ mod 360 is in (0, 180).
 */
function targetAngle(winner: 'przemek' | 'bartek') {
  const inHalf = 15 + Math.random() * 150; // never on the seam
  return 360 * 6 + (winner === 'przemek' ? inHalf : 180 + inHalf);
}

export default function Wheel() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const [people, setPeople] = useState<Person[]>([]);
  const [winner, setWinner] = useState<Person | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [busy, setBusy] = useState(false);
  const rotation = useSharedValue(0);
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const size = Math.min(width - space.xxl * 2, 340);

  useEffect(() => {
    repo.getPeople(db).then(setPeople);
  }, []);

  const disc = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}deg` }] }));
  const bySlug = (slug: string) => people.find((p) => p.slug === slug)!;

  const spin = () => {
    if (spinning || winner || people.length < 2) return;
    const result = pickStarter(Math.random);
    // Resolved here, on the JS thread: the finish callback runs on the UI thread and may only hand over plain values.
    const starter = bySlug(result);
    setSpinning(true);
    rotation.set(
      withTiming(targetAngle(result), { duration: reduce ? 600 : 4200, easing: Easing.out(Easing.cubic) }, (done) => {
        if (done) scheduleOnRN(setWinner, starter);
      }),
    );
  };

  const begin = async () => {
    if (!winner) return;
    setBusy(true);
    try {
      const other = people.find((p) => p.id !== winner.id)!;
      await repo.startWorkout(db, Number(day) as Day, [winner.id, other.id]);
      router.replace('/workout');
    } finally {
      setBusy(false);
    }
  };

  if (people.length < 2) return null;
  const przemek = bySlug('przemek');
  const bartek = bySlug('bartek');

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.top}>
        {!spinning && !winner ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button label="Wróć" onPress={() => router.back()} />
          </View>
        ) : null}
        <Txt variant="display" accessibilityRole="header" color={winner ? personColor(winner.slug) : color.chalk}>
          {winner ? `Zaczyna ${winner.name}` : 'Kto zaczyna?'}
        </Txt>
        <Txt color={color.muted}>{winner ? 'Ta kolejność obowiązuje do końca treningu.' : spinning ? 'Kręci się…' : 'Dotknij koła.'}</Txt>
      </View>

      <Pressable
        onPress={spin}
        accessibilityRole="button"
        accessibilityLabel="Zakręć kołem"
        accessibilityState={{ disabled: spinning || !!winner }}
        style={styles.center}>
        <View style={styles.pointer} />
        <Animated.View style={[{ width: size, height: size, borderRadius: size / 2 }, styles.disc, disc]}>
          <View style={[styles.half, { backgroundColor: color.przemek }]}>
            <Txt variant="title" color={color.ground} style={styles.halfName}>
              {przemek.name}
            </Txt>
          </View>
          <View style={[styles.half, { backgroundColor: color.bartek }]}>
            <Txt variant="title" color={color.ground} style={styles.halfName}>
              {bartek.name}
            </Txt>
          </View>
          <View style={[styles.hub, { left: size / 2 - 14, top: size / 2 - 14 }]} />
        </Animated.View>
      </Pressable>

      <BottomBar>
        {winner ? (
          <BigButton label="Zaczynamy" tint={personColor(winner.slug)} onPress={begin} disabled={busy} />
        ) : (
          <BigButton label="Zakręć" onPress={spin} disabled={spinning} />
        )}
      </BottomBar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground },
  top: { padding: space.l, paddingTop: space.xl, gap: space.s, minHeight: 120 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pointer: {
    width: 0,
    height: 0,
    borderLeftWidth: 16,
    borderRightWidth: 16,
    borderTopWidth: 28,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: color.chalk,
    marginBottom: -12,
    zIndex: 1,
  },
  disc: { flexDirection: 'row', overflow: 'hidden', borderWidth: 6, borderColor: color.chalk },
  half: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  halfName: { transform: [{ rotate: '-90deg' }], width: 140, textAlign: 'center' },
  hub: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: color.ground, borderWidth: 4, borderColor: color.chalk },
});
