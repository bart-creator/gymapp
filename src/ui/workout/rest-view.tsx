import { ScrollView, StyleSheet, View } from 'react-native';

import type { ItemView } from '../../db/repo';
import { formatKg } from '../../domain/format';
import { type Rest, restStatus } from '../../domain/rest';
import type { SetKind } from '../../domain/types';
import { BigButton, BottomBar, Button } from '../button';
import { Clock } from '../clock';
import { ExerciseArt } from '../exercise-art';
import { targetReps } from '../format';
import { color, personColor, space } from '../theme';
import { Txt } from '../txt';
import { type LoggedSet, type SetPatch, SetResult } from './set-result';
import { TopRow } from './top-row';

type Person = { id: string; name: string; slug: string };
export type NextSet = { view: ItemView; info: { kind: SetKind; setIndex: number }; totalLabel: string; loadG: number | null };

/** How far the rest has gone, with a tick where "Możesz zaczynać" begins. Full bar = "Czas na serię". */
function RestBar({ rest, now, tint }: { rest: Rest; now: number; tint: string }) {
  const span = rest.maxEndsAt - rest.startedAt;
  const done = Math.min(1, Math.max(0, (now - rest.startedAt) / span));
  const tick = rest.minEndsAt === null ? null : (rest.minEndsAt - rest.startedAt) / span;
  return (
    <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.barFill, { width: `${done * 100}%`, backgroundColor: tint }]} />
      {tick !== null ? <View style={[styles.barTick, { left: `${tick * 100}%` }]} /> : null}
    </View>
  );
}

const STATUS = { resting: 'Odpocznij jeszcze', canStart: 'Możesz zaczynać', go: 'Czas na serię' } as const;

/** Whose turn it is and whether to go: the one thing to read from two metres. */
function Turn({ person, rest, now }: { person: Person; rest: Rest | null; now: number }) {
  const tint = personColor(person.slug);
  const st = rest ? restStatus(rest, now) : null;
  const status = st ? STATUS[st.phase] : 'Twoja kolej';
  const waiting = st !== null && st.phase !== 'go';
  return (
    <View style={{ gap: space.s }}>
      <View style={styles.turn}>
        <View style={{ flexGrow: 1, flexShrink: 1 }} accessible accessibilityRole="header" accessibilityLabel={`${person.name}: ${status}`}>
          <Txt variant="display" color={tint}>
            {person.name}
          </Txt>
          <Txt variant={waiting ? 'title' : 'display'} color={st?.phase === 'resting' ? color.muted : color.chalk}>
            {status}
          </Txt>
        </View>
        {waiting ? <Clock ms={st.remainingMs} size={96} /> : null}
      </View>
      {waiting ? <RestBar rest={rest!} now={now} tint={tint} /> : null}
    </View>
  );
}

/** What the next set is, so the weight can be loaded during the rest. */
function NextUp({ next, isNew }: { next: NextSet; isNew: boolean }) {
  const { item, exercise } = next.view;
  const set = next.info.kind === 'warmup' ? 'Seria rozgrzewkowa' : `Seria ${next.info.setIndex} z ${next.totalLabel}`;
  const load = next.loadG ? `, ${exercise.loadType === 'assisted' ? 'wspomaganie ' : ''}${formatKg(next.loadG)} kg` : '';
  return (
    <View style={{ gap: space.xs }}>
      <Txt variant="title">{exercise.name}</Txt>
      <Txt>{`${set}: ${targetReps(item, next.info.kind)} ${exercise.measure === 'seconds' ? 'sekund' : 'powtórzeń'}${item.perSide ? ' na stronę' : ''}${load}`}</Txt>
      {isNew ? (
        <View style={{ paddingTop: space.s }}>
          <ExerciseArt slug={exercise.slug} mediaUri={exercise.mediaUri} note={exercise.animationNote} maxWidth={240} />
        </View>
      ) : null}
    </View>
  );
}

/** The other person's rest, on one quiet line. */
function OtherRest({ rest, now }: { rest: Rest | null; now: number }) {
  const st = rest ? restStatus(rest, now) : null;
  if (!st || st.phase === 'go') return null;
  return (
    <View style={styles.other}>
      <Txt variant="label" color={color.muted}>
        przerwa
      </Txt>
      <Clock ms={st.remainingMs} size={28} color={color.muted} />
    </View>
  );
}

export function RestView({
  status,
  people,
  rests,
  now,
  next,
  nextSet,
  isNewExercise,
  last,
  lastSet,
  askExtra,
  line,
  onAnswerExtra,
  onEditSet,
  onStart,
  onFinish,
  onMenu,
}: {
  /** "Ćwiczenie 2 z 7". */
  status: string;
  people: Person[];
  rests: Record<string, Rest | null>;
  now: number;
  next: Person | null;
  nextSet: NextSet | null;
  /** The next set is a different exercise than the last one: show its drawing. */
  isNewExercise: boolean;
  /** Exercise of the set just done, with the person who did it. */
  last: { view: ItemView; person: Person } | null;
  lastSet: LoggedSet | null;
  /** Who has not said yet whether they do an extra set; stays until answered. */
  askExtra: Person[];
  /** A short line for this rest, if any are left (chapter 10). */
  line: string | null;
  onAnswerExtra: (personId: string, yes: boolean) => void;
  onEditSet: (patch: SetPatch) => void;
  onStart: () => void;
  onFinish: () => void;
  onMenu: () => void;
}) {
  const result = last && lastSet && lastSet.personId === last.person.id ? { ...last, set: lastSet } : null;
  // The other person's rest normally sits next to their result; without a result it gets its own line.
  const others = people.filter((p) => p.id !== next?.id && p.id !== result?.person.id && rests[p.id]);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={{ gap: space.m }}>
          <TopRow status={status} onMenu={onMenu} />
          {next ? <Turn person={next} rest={rests[next.id]} now={now} /> : <Txt variant="display">Wszystko zrobione</Txt>}
          {nextSet ? <NextUp next={nextSet} isNew={isNewExercise} /> : null}
        </View>
        {others.map((p) => (
          <View key={p.id} style={styles.head}>
            <Txt variant="title" color={personColor(p.slug)}>
              {p.name}
            </Txt>
            <OtherRest rest={rests[p.id]} now={now} />
          </View>
        ))}

        {askExtra.map((p) => (
          <View key={p.id} style={styles.section}>
            <Txt variant="title">{`${p.name}, robisz trzecią?`}</Txt>
            <View style={styles.choice}>
              <Button flex label="Tak" tint={personColor(p.slug)} onPress={() => onAnswerExtra(p.id, true)} />
              <Button flex label="Nie, wystarczy" onPress={() => onAnswerExtra(p.id, false)} />
            </View>
          </View>
        ))}

        {result ? (
          <View style={styles.section}>
            <View>
              <View style={styles.head}>
                <Txt variant="title" style={{ flexShrink: 1 }}>
                  <Txt variant="title" color={personColor(result.person.slug)}>
                    {result.person.name}
                  </Txt>
                  {result.set.kind === 'warmup' ? ': wynik rozgrzewki' : `: wynik serii ${result.set.setIndex}`}
                </Txt>
                {result.person.id !== next?.id ? <OtherRest rest={rests[result.person.id] ?? null} now={now} /> : null}
              </View>
              <Txt variant="caption" color={color.muted}>
                {isNewExercise ? `${result.view.exercise.name}. Popraw, jeśli było inaczej. Zapisuje się samo.` : 'Popraw, jeśli było inaczej. Zapisuje się samo.'}
              </Txt>
            </View>
            <SetResult lastSet={result.set} view={result.view} onEdit={onEditSet} />
          </View>
        ) : null}

        {line ? (
          <Txt variant="caption" color={color.faint}>
            {line}
          </Txt>
        ) : null}
      </ScrollView>
      <BottomBar>
        {next ? (
          <BigButton label="Zaczynam" hint={`${next.name}, dotknij tuż przed serią`} tint={personColor(next.slug)} onPress={onStart} />
        ) : (
          <BigButton label="Zakończ trening" hint="Zobaczysz podsumowanie" onPress={onFinish} />
        )}
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.l, paddingTop: 0, gap: space.xl, paddingBottom: space.xxl },
  // Wraps with large system text: the clock then goes under the name.
  turn: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.m },
  bar: { height: 6, borderRadius: 3, backgroundColor: color.line, overflow: 'visible', marginVertical: space.xs },
  barFill: { height: 6, borderRadius: 3 },
  barTick: { position: 'absolute', top: -4, width: 2, height: 14, backgroundColor: color.chalk },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.m },
  other: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  section: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  choice: { flexDirection: 'row', gap: space.s },
});
