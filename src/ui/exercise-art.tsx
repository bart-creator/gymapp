import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { exerciseMedia } from './exercise-media';
import { localMedia, resolveMedia } from '../sync/media';
import { isVideo } from './media';
import { color, space } from './theme';
import { Txt } from './txt';

/**
 * The drawing on its own sheet of paper. With Reduce Motion it stays still until tapped.
 * Most drawings are 512×384; never scale them past `maxWidth`.
 */
export function ExerciseArt({
  slug,
  mediaUri,
  maxWidth = 512,
  note,
  onPress,
  fill,
}: {
  slug: string | null;
  /** The user's own photo or film, replacing the drawing. */
  mediaUri?: string | null;
  maxWidth?: number;
  note?: string | null;
  onPress?: () => void;
  /** Grow into the space a screen leaves for it, instead of a fixed 4:3 sheet. */
  fill?: boolean;
}) {
  const reduce = useReducedMotion();
  const [play, setPlay] = useState(false);
  // A photo or film added on the other phone is fetched once and kept locally.
  const local = useMemo(() => (mediaUri ? localMedia(mediaUri) : null), [mediaUri]);
  const [resolved, setResolved] = useState<{ from: string; uri: string | null } | null>(null);
  useEffect(() => {
    const from = mediaUri;
    if (from && !local) resolveMedia(from).then((uri) => setResolved({ from, uri }), () => setResolved({ from, uri: null }));
  }, [mediaUri, local]);
  const own = local ?? (resolved?.from === mediaUri ? resolved?.uri : null);
  if (own && isVideo(own)) return <OwnVideo uri={own} maxWidth={maxWidth} paused={reduce && !play} onToggle={() => setPlay((p) => !p)} />;
  const source = own ? { uri: own } : slug ? exerciseMedia[slug] : undefined;

  return (
    <View style={[{ gap: space.s, maxWidth, width: '100%', alignSelf: 'center' }, fill && { flex: 1 }]}>
      <Pressable
        onPress={reduce ? () => setPlay((p) => !p) : onPress}
        disabled={!reduce && !onPress}
        accessibilityRole={reduce || onPress ? 'button' : 'image'}
        accessibilityLabel={reduce ? (play ? 'Zatrzymaj animację' : 'Odtwórz animację') : onPress ? 'Powiększ animację' : 'Animacja ćwiczenia'}
        style={[styles.paper, fill && styles.fill]}>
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
      {note && !own ? (
        <Txt variant="caption" color={color.muted}>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

/** Muted and mixed with other audio, so music keeps playing (chapter 17). */
function OwnVideo({ uri, maxWidth, paused, onToggle }: { uri: string; maxWidth: number; paused: boolean; onToggle: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
    if (!paused) p.play();
  });
  return (
    <Pressable
      onPress={() => {
        onToggle();
        if (player.playing) player.pause();
        else player.play();
      }}
      accessibilityRole="button"
      accessibilityLabel="Film z ćwiczeniem: zatrzymaj lub odtwórz"
      style={[styles.paper, { maxWidth, width: '100%', alignSelf: 'center', backgroundColor: color.raised }]}>
      <VideoView player={player} style={styles.image} contentFit="contain" nativeControls={false} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: color.paper, borderRadius: 4, aspectRatio: 4 / 3, overflow: 'hidden', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  fill: { flex: 1, aspectRatio: 'auto' },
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
