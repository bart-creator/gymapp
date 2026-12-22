import { StyleSheet, View } from 'react-native';
import Animated, { FadeOutUp } from 'react-native-reanimated';

import type { Ghost, ItemView } from '../../db/repo';
import { formatKg, parseKg } from '../../domain/format';
import { setMissing } from '../../domain/stats';
import type { Difficulty } from '../../domain/types';
import { Button } from '../button';
import { Stepper } from '../stepper';
import { color, space } from '../theme';
import { Txt } from '../txt';
import { loadCaption } from './set-view';

export type LoggedSet = {
  id: string;
  workoutItemId: string;
  personId: string;
  setIndex: number;
  kind: 'warmup' | 'working';
  loadG: number | null;
  reps: number | null;
  seconds: number | null;
  difficulty: Difficulty | null;
  /** Same set last time; disappears once matched or beaten. */
  ghost?: Ghost | null;
};

export function ghostText(g: Ghost, loadType: string) {
  const count = g.reps !== null ? `${g.reps}` : `${g.seconds} s`;
  return g.loadG ? `${formatKg(g.loadG)} kg × ${count}` : `${count}${g.reps !== null ? ' powtórzeń' : ''}`;
}

/** Matched or beaten: at least the reps (or seconds) at the same or better load (less help when assisted). */
export function ghostBeaten(s: LoggedSet, loadType: string) {
  const g = s.ghost;
  if (!g) return false;
  const count = s.reps ?? s.seconds;
  const target = g.reps ?? g.seconds;
  if (count === null || target === null || count < target) return false;
  if (g.loadG === null) return true;
  if (s.loadG === null) return false;
  return loadType === 'assisted' ? s.loadG <= g.loadG : s.loadG >= g.loadG;
}

export type SetPatch = Partial<Pick<LoggedSet, 'loadG' | 'reps' | 'seconds' | 'difficulty'>>;

/** Weight, reps and difficulty of the set just done. Every change is saved at once. */
export function SetResult({ lastSet, view, onEdit }: { lastSet: LoggedSet; view: ItemView; onEdit: (patch: SetPatch) => void }) {
  const ex = view.exercise;
  const seconds = ex.measure === 'seconds';
  return (
    // Keyed by the set, so a number still being typed lands in the set it was typed for.
    <View key={lastSet.id} style={{ gap: space.m }}>
      {lastSet.ghost && !ghostBeaten(lastSet, ex.loadType) ? (
        <Animated.View exiting={FadeOutUp.duration(450)}>
          <Txt variant="label" color={color.faint}>{`Duch z zeszłego razu: ${ghostText(lastSet.ghost, ex.loadType)}`}</Txt>
        </Animated.View>
      ) : null}
      {ex.loadType !== 'band' ? (
        <Stepper
          inline
          label={ex.loadType === 'assisted' ? 'Wspomaganie' : ex.loadType === 'bodyweight' ? 'Dodatkowy ciężar' : 'Ciężar'}
          caption={[loadCaption[ex.loadType], view.item.perSide ? 'na stronę: przy różnicy wpisz słabszą' : null].filter(Boolean).join('. ')}
          unit="kg"
          value={lastSet.loadG}
          step={ex.stepG ?? 2500}
          format={formatKg}
          parse={parseKg}
          onChange={(loadG) => onEdit({ loadG })}
        />
      ) : null}
      <Stepper
        inline
        label={seconds ? 'Sekundy' : 'Powtórzenia'}
        value={seconds ? lastSet.seconds : lastSet.reps}
        step={1}
        format={String}
        parse={(t) => (/^\d+$/.test(t.trim()) ? Number(t) : null)}
        onChange={(v) => onEdit(seconds ? { seconds: v } : { reps: v })}
      />
      <View style={{ gap: space.xs }}>
        <Txt variant="label" color={color.muted}>
          Jak było? Możesz pominąć.
        </Txt>
        <View style={styles.choice}>
          {(
            [
              ['easy', 'Lekko'],
              ['right', 'W sam raz'],
              ['hard', 'Ciężko'],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              flex
              label={label}
              selected={lastSet.difficulty === value}
              onPress={() => onEdit({ difficulty: lastSet.difficulty === value ? null : value })}
            />
          ))}
        </View>
      </View>
      {setMissing(ex.loadType, lastSet) ? (
        <Txt variant="caption" color={color.faint}>
          Puste pola możesz uzupełnić później, w historii treningów.
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ choice: { flexDirection: 'row', gap: space.s } });
