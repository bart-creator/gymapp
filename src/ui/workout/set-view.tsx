import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { Ghost, ItemView } from '../../db/repo';
import { formatKg } from '../../domain/format';
import { type Rest, restStatus } from '../../domain/rest';
import type { SetKind } from '../../domain/types';
import { BigButton, BottomBar, Button } from '../button';
import { Clock } from '../clock';
import { ExerciseArt } from '../exercise-art';
import { targetReps } from '../format';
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

/** One scoreboard cell: a number readable from two metres, its unit underneath, and what the number means. */
function Cell({ value, unit, note, size }: { value: string; unit: string; note?: string; size: number }) {
  return (
    <View style={styles.cell}>
      <Txt maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[styles.big, { fontSize: size, lineHeight: size + 2 }]}>
        {value}
      </Txt>
      <Txt variant="small" color={color.muted} maxFontSizeMultiplier={1.4} style={{ textAlign: 'center' }}>
        {unit}
      </Txt>
      {note ? (
        <Txt variant="caption" color={color.muted} style={{ textAlign: 'center' }}>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

/**
 * The set screen as a scoreboard: who, which set, what, and the two numbers that matter (reps, weight),
 * all on one screen without scrolling. The drawing takes whatever height is left.
 */
export function SetView({
  status,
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
  partnerResult,
  now,
  onDone,
  onMenu,
}: {
  /** "Ćwiczenie 2 z 7". */
  status: string;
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
  /** Editor for the partner's last set, so they can fill it in while this set is on. */
  partnerResult: ReactNode;
  now: number;
  onDone: () => void;
  onMenu: () => void;
}) {
  const [bigArt, setBigArt] = useState(false);
  const [editPartner, setEditPartner] = useState(false);
  const { item, exercise } = view;
  const tint = personColor(person.slug);
  const warmup = info.kind === 'warmup';
  const reps = targetReps(item, info.kind);
  const unit = `${exercise.measure === 'seconds' ? 'sekund' : 'powtórzeń'}${item.perSide ? ' na stronę' : ''}`;
  const showLoad = exercise.loadType !== 'band' && !(exercise.loadType === 'bodyweight' && !prefillLoadG);
  const loadUnit = exercise.loadType === 'assisted' ? 'kg wspomagania' : 'kg';
  const load = prefillLoadG === null ? null : formatKg(prefillLoadG);
  // One size for both numbers, small enough for the longer one ("10–12", "42,5").
  const longest = Math.max(reps.length, showLoad ? (load?.length ?? 0) : 0);
  const size = !showLoad || longest <= 3 ? 88 : longest === 4 ? 76 : 62;
  const smallArt = !firstOfExercise && !bigArt;
  const partnerRest = partner?.rest ? restStatus(partner.rest, now) : null;

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <TopRow status={status} onMenu={onMenu} />
        <View>
          <Txt variant="hero" color={tint} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {person.name}
          </Txt>
          <View style={styles.progress} accessible accessibilityLabel={warmup ? 'Seria rozgrzewkowa' : `Seria ${info.setIndex} z ${totalLabel}`}>
            <Txt variant="title">{warmup ? 'Seria rozgrzewkowa' : `Seria ${info.setIndex} z ${totalLabel}`}</Txt>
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
          </View>
        </View>

        <View style={smallArt ? styles.compact : { flex: 1, gap: space.m }}>
          {smallArt ? null : <Txt variant="title">{exercise.name}</Txt>}
          <View style={smallArt ? styles.artSmall : styles.artBand}>
            <ExerciseArt
              slug={exercise.slug}
              mediaUri={exercise.mediaUri}
              note={smallArt ? null : exercise.animationNote}
              fill
              onPress={firstOfExercise ? undefined : () => setBigArt((b) => !b)}
            />
          </View>
          {smallArt ? (
            <Txt variant="title" style={{ flex: 1 }}>
              {exercise.name}
            </Txt>
          ) : null}
        </View>

        <View style={styles.board}>
          <Cell value={reps} unit={unit} size={size} />
          {showLoad ? (
            <>
              <View style={styles.rule} />
              {load === null ? (
                <View style={[styles.cell, { justifyContent: 'center' }]}>
                  <Txt variant="title" style={{ textAlign: 'center' }}>
                    Dobierz ciężar
                  </Txt>
                  <Txt variant="caption" color={color.muted} style={{ textAlign: 'center' }}>
                    wpiszesz go po serii
                  </Txt>
                </View>
              ) : (
                <Cell value={load} unit={loadUnit} note={loadCaption[exercise.loadType]} size={size} />
              )}
            </>
          ) : null}
        </View>

        <View style={{ gap: space.xs }}>
          <Txt>{warmup ? 'Lekko, na rozgrzanie. Nie liczy się do statystyk.' : `Skończ na ${item.repsMax} albo wcześniej, gdy psuje się technika.`}</Txt>
          {ghost ? (
            <Txt variant="label" color={color.muted}>
              {`Duch z zeszłego razu: ${ghost.loadG ? `${formatKg(ghost.loadG)} kg × ` : ''}${ghost.reps ?? `${ghost.seconds} s`}`}
            </Txt>
          ) : null}
        </View>

        {partner ? (
          <View style={styles.partner}>
            <View style={styles.partnerRest} accessible accessibilityLabel={`${partner.name} ${partnerRest ? REST_TEXT[partnerRest.phase] : 'jest gotowy'}`}>
              <Txt variant="label" color={personColor(partner.slug)}>
                {partner.name}
              </Txt>
              <Txt variant="label" color={color.muted}>
                {partnerRest ? REST_TEXT[partnerRest.phase] : 'gotowy'}
              </Txt>
              {partnerRest && partnerRest.phase !== 'go' ? <Clock ms={partnerRest.remainingMs} size={22} color={color.muted} /> : null}
            </View>
            {partnerResult ? (
              <Button
                label={editPartner ? 'Schowaj' : 'Wpisz wynik'}
                accessibilityLabel={editPartner ? `Schowaj wynik: ${partner.name}` : `Wpisz wynik: ${partner.name}`}
                tint={personColor(partner.slug)}
                onPress={() => setEditPartner((v) => !v)}
              />
            ) : null}
          </View>
        ) : null}
        {partner && editPartner ? partnerResult : null}
      </ScrollView>
      <BottomBar>
        <BigButton label="Zrobione" hint="Dotknij po ostatnim powtórzeniu" tint={tint} onPress={onDone} />
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: space.l, paddingTop: 0, gap: space.l },
  progress: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  pip: { width: 28, height: 8, borderRadius: 2, borderWidth: 2, borderColor: color.faint },
  artBand: { flex: 1, minHeight: 160 },
  compact: { flexDirection: 'row', alignItems: 'center', gap: space.l },
  artSmall: { height: 120, width: 160 },
  board: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    paddingVertical: space.m,
  },
  cell: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space.s },
  big: { fontFamily: font.display, color: color.chalk, fontVariant: ['tabular-nums'] },
  rule: { width: StyleSheet.hairlineWidth, backgroundColor: color.line },
  partner: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.s },
  partnerRest: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
