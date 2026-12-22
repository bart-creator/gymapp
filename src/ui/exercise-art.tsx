import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { exerciseMedia } from './exercise-media';
import { color, space } from './theme';
import { Txt } from './txt';

/**
 * The drawing on its own sheet of paper. With Reduce Motion it stays still until tapped.
 * Most drawings are 512×384; never scale them past `maxWidth`.
 */
export function ExerciseArt({ slug, maxWidth = 512, note, onPress }: { slug: string | null; maxWidth?: number; note?: string | null; onPress?: () => void }) {
  const reduce = useReducedMotion();
  const [play, setPlay] = useState(false);
  const source = slug ? exerciseMedia[slug] : undefined;

  return (
    <View style={{ gap: space.s, maxWidth, width: '100%', alignSelf: 'center' }}>
      <Pressable
        onPress={reduce ? () => setPlay((p) => !p) : onPress}
        disabled={!reduce && !onPress}
        accessibilityRole={reduce || onPress ? 'button' : 'image'}
        accessibilityLabel={reduce ? (play ? 'Zatrzymaj animację' : 'Odtwórz animację') : onPress ? 'Powiększ animację' : 'Animacja ćwiczenia'}
        style={styles.paper}>
        {source ? (
          <Image source={source} style={styles.image} contentFit="contain" autoplay={!reduce || play} />
        ) : (
          <Txt variant="caption" color="#5B5249" style={styles.missing}>
            Brak animacji dla tego ćwiczenia.
          </Txt>
        )}
        {reduce && !play && source ? (
          <View style={styles.play}>
            <Txt variant="small" color={color.chalk}>
              Odtwórz
            </Txt>
          </View>
        ) : null}
      </Pressable>
      {note ? (
        <Txt variant="caption" color={color.muted}>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: color.paper, borderRadius: 4, aspectRatio: 4 / 3, overflow: 'hidden', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  missing: { textAlign: 'center', padding: space.l },
  play: {
    position: 'absolute',
    right: space.s,
    bottom: space.s,
    backgroundColor: color.ground,
    borderRadius: 4,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
});
