import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { Ghost, ItemView } from '../../db/repo';
import { formatKg } from '../../domain/format';
import { type Rest, restStatus } from '../../domain/rest';
import type { SetKind } from '../../domain/types';
import { BigButton, BottomBar } from '../button';
import { Clock } from '../clock';
import { ExerciseArt } from '../exercise-art';
import { color, font, personColor, space } from '../theme';
import { Txt } from '../txt';
import { TopRow } from './top-row';

export const loadCaption: Record<string, string | undefined> = {
  barbell: 'talerze łącznie, bez gryfu',
  dumbbell: 'jeden hantel',
  stack: 'liczba ze stosu',
  assisted: 'ile pomaga maszyna: mniej znaczy trudniej',
  bodyweight: 'dodatkowy ciężar, jeśli jest',
};

const REST_TEXT = { resting: 'odpoczywa', canStart: 'może już zaczynać', go: 'czeka na swoją serię' } as const;

/** One scoreboard cell: a number readable from two metres, its unit underneath. */
function Cell({ value, unit, muted }: { value: string; unit: string; muted?: boolean }) {
  return (
    <View style={styles.cell}>
      <Txt maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[styles.big, muted && { color: color.faint }]}>
        {value}
      </Txt>
      <Txt variant="small" color={color.muted} maxFontSizeMultiplier={1.4}>
        {unit}
      </Txt>
    </View>
  );
}

/**
 * The set screen as a scoreboard: who, which set, what, and the two numbers that matter (reps, weight),
 * all on one screen without scrolling. The drawing takes whatever height is left.
 */
export function SetView({
  person,
  view,
  info,
  workingDone,
  workingTotal,
  totalLabel,
  firstOfExercise,
  prefillLoadG,
  ghost,
  partner,
  now,
  onDone,
  onMenu,
}: {
  person: { name: string; slug: string };
  view: ItemView;
  info: { kind: SetKind; setIndex: number };
  /** Working sets already done and planned for this person in this exercise. */
  workingDone: number;
  workingTotal: number;
  /** "3", or "2–3" while the third set is still undecided. */
  totalLabel: string;
  firstOfExercise: boolean;
  prefillLoadG: number | null;
  /** Last time's result for this set (chapter 10); hidden after a "ciężko" set. */
  ghost: Ghost | null;
  /** The other person in "Razem", so you know how long they have been resting. */
  partner: { name: string; slug: string; rest: Rest | null } | null;
  now: number;
  onDone: () => void;
  onMenu: () => void;
}) {
  const [bigArt, setBigArt] = useState(false);
  const { item, exercise } = view;
  const tint = personColor(person.slug);
  const warmup = info.kind === 'warmup';
  const reps = warmup ? `${item.warmupReps}` : item.repsMin === item.repsMax ? `${item.repsMax}` : `${item.repsMin}–${item.repsMax}`;
  const unit = `${exercise.measure === 'seconds' ? 'sekund' : 'powtórzeń'}${item.perSide ? ' na stronę' : ''}`;
  const showLoad = exercise.loadType !== 'band' && !(exercise.loadType === 'bodyweight' && !prefillLoadG);
  const loadUnit = exercise.loadType === 'assisted' ? 'kg wspomagania' : 'kg';
  const partnerRest = partner?.rest ? restStatus(partner.rest, now) : null;

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <TopRow onMenu={onMenu}>
          <Txt variant="hero" color={tint} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {person.name}
          </Txt>
          <View style={styles.progress} accessible accessibilityLabel={warmup ? 'Seria rozgrzewkowa' : `Seria ${info.setIndex} z ${totalLabel}`}>
            {Array.from({ length: workingTotal }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.pip,
                  i < workingDone && { backgroundColor: tint, borderColor: tint },
                  !warmup && i === workingDone && { borderColor: color.chalk },
                ]}
              />
            ))}
            <Txt variant="small" color={color.muted} style={{ marginLeft: space.s }}>
              {warmup ? 'Rozgrzewka' : `Seria ${info.setIndex} z ${totalLabel}`}
            </Txt>
          </View>
        </TopRow>

        <Txt variant="title">{exercise.name}</Txt>

        <View style={[styles.artBand, firstOfExercise || bigArt ? { flex: 1 } : styles.artSmall]}>
          <ExerciseArt
            slug={exercise.slug}
            mediaUri={exercise.mediaUri}
            note={exercise.animationNote}
            fill
            onPress={firstOfExercise ? undefined : () => setBigArt((b) => !b)}
          />
        </View>

        <View style={styles.board}>
          <Cell value={reps} unit={unit} />
          {showLoad ? (
            <>
              <View style={styles.rule} />
              <Cell value={prefillLoadG === null ? '?' : formatKg(prefillLoadG)} unit={prefillLoadG === null ? 'kg, wpiszesz w przerwie' : loadUnit} muted={prefillLoadG === null} />
            </>
          ) : null}
        </View>

        <Txt color={color.muted}>
          {warmup ? 'Lekko, żeby się rozgrzać. Ta seria nie wchodzi do statystyk.' : `Skończ na ${item.repsMax} albo wcześniej, gdy psuje się technika.`}
          {showLoad && prefillLoadG !== null && loadCaption[exercise.loadType] ? ` Ciężar: ${loadCaption[exercise.loadType]}.` : ''}
        </Txt>

        {ghost ? (
          <Txt variant="label" color={color.faint}>
            {`Duch z zeszłego razu: ${ghost.loadG ? `${formatKg(ghost.loadG)} kg × ` : ''}${ghost.reps ?? `${ghost.seconds} s`}`}
          </Txt>
        ) : null}

        {partner ? (
          <View style={styles.partner} accessible accessibilityLabel={`${partner.name} ${partnerRest ? REST_TEXT[partnerRest.phase] : 'jest gotowy'}`}>
            <Txt variant="label" color={personColor(partner.slug)}>
              {partner.name}
            </Txt>
            <Txt variant="label" color={color.muted}>
              {partnerRest ? REST_TEXT[partnerRest.phase] : 'gotowy'}
            </Txt>
            {partnerRest && partnerRest.phase !== 'go' ? <Clock ms={partnerRest.remainingMs} size={22} color={color.muted} /> : null}
          </View>
        ) : null}
      </ScrollView>
      <BottomBar>
        <BigButton label="Zrobione" tint={tint} onPress={onDone} />
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: space.l, paddingTop: space.m, gap: space.l },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.xs },
  pip: { width: 28, height: 8, borderRadius: 2, borderWidth: 2, borderColor: color.faint },
  artBand: { minHeight: 120 },
  artSmall: { height: 120, maxWidth: 160 },
  board: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    paddingVertical: space.m,
  },
  cell: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space.s },
  big: { fontFamily: font.display, fontSize: 88, lineHeight: 90, color: color.chalk, fontVariant: ['tabular-nums'] },
  rule: { width: StyleSheet.hairlineWidth, backgroundColor: color.line },
  partner: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
