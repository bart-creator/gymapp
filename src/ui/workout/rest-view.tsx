import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeOutUp } from 'react-native-reanimated';

import type { Ghost, ItemView } from '../../db/repo';
import { formatKg, parseKg } from '../../domain/format';
import { type Rest, restStatus } from '../../domain/rest';
import type { Difficulty } from '../../domain/types';
import { BigButton, BottomBar, Button } from '../button';
import { Clock } from '../clock';
import { ExerciseArt } from '../exercise-art';
import { Stepper } from '../stepper';
import { color, personColor, space } from '../theme';
import { Txt } from '../txt';
import { TopRow } from './top-row';
import { loadCaption } from './set-view';

type Person = { id: string; name: string; slug: string };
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

const STATUS = { resting: 'Odpoczywa', canStart: 'Możesz zaczynać', go: 'Czas na serię' } as const;

function Timer({ person, rest, now, big }: { person: Person; rest: Rest | null; now: number; big: boolean }) {
  const tint = personColor(person.slug);
  const st = rest ? restStatus(rest, now) : null;
  const status = st ? STATUS[st.phase] : 'Gotowy';
  return (
    <View style={big ? styles.timerBig : styles.timerSmall} accessible accessibilityLabel={`${person.name}: ${status}`}>
      <Txt variant={big ? 'display' : 'title'} color={tint}>
        {person.name}
      </Txt>
      {st && st.phase !== 'go' ? <Clock ms={st.remainingMs} size={big ? 112 : 40} /> : null}
      {big && rest ? <RestBar rest={rest} now={now} tint={tint} /> : null}
      <Txt variant={big ? 'title' : 'label'} color={st?.phase === 'resting' || !st ? color.muted : color.chalk}>
        {status}
      </Txt>
    </View>
  );
}

export function RestView({
  people,
  rests,
  now,
  next,
  last,
  lastSet,
  askExtra,
  upcoming,
  line,
  onAnswerExtra,
  onEditSet,
  onStart,
  onFinish,
  onMenu,
}: {
  people: Person[];
  rests: Record<string, Rest | null>;
  now: number;
  next: Person | null;
  /** Exercise of the set just done, with the person who did it. */
  last: { view: ItemView; person: Person } | null;
  lastSet: LoggedSet | null;
  askExtra: boolean;
  /** Shown when the next set is a different exercise. */
  upcoming: ItemView | null;
  /** A short line for this rest, if any are left (chapter 10). */
  line: string | null;
  onAnswerExtra: (yes: boolean) => void;
  onEditSet: (patch: Partial<Pick<LoggedSet, 'loadG' | 'reps' | 'seconds' | 'difficulty'>>) => void;
  onStart: () => void;
  onFinish: () => void;
  onMenu: () => void;
}) {
  const others = people.filter((p) => p.id !== next?.id);
  const ex = last?.view.exercise;
  const seconds = ex?.measure === 'seconds';

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TopRow onMenu={onMenu}>
          {next ? <Timer person={next} rest={rests[next.id]} now={now} big /> : <Txt variant="display">Wszystko zrobione</Txt>}
        </TopRow>
        {others.map((p) => (
          <Timer key={p.id} person={p} rest={rests[p.id]} now={now} big={false} />
        ))}
        {line ? (
          <Txt variant="caption" color={color.faint}>
            {line}
          </Txt>
        ) : null}

        {askExtra && last ? (
          <View style={styles.section}>
            <Txt variant="title">{`${last.person.name}, robisz trzecią?`}</Txt>
            <View style={styles.choice}>
              <Button flex label="Tak" tint={personColor(last.person.slug)} onPress={() => onAnswerExtra(true)} />
              <Button flex label="Nie, wystarczy" onPress={() => onAnswerExtra(false)} />
            </View>
          </View>
        ) : null}

        {last && lastSet && lastSet.personId === last.person.id ? (
          <View style={styles.section}>
            <Txt variant="title">
              <Txt variant="title" color={personColor(last.person.slug)}>
                {last.person.name}
              </Txt>
              {lastSet.kind === 'warmup' ? ', rozgrzewka' : `, seria ${lastSet.setIndex}`}
            </Txt>
            <Txt variant="caption" color={color.muted}>
              {ex!.name}
            </Txt>
            {lastSet.ghost && !ghostBeaten(lastSet, ex!.loadType) ? (
              <Animated.View exiting={FadeOutUp.duration(450)}>
                <Txt variant="label" color={color.faint}>{`Duch z zeszłego razu: ${ghostText(lastSet.ghost, ex!.loadType)}`}</Txt>
              </Animated.View>
            ) : null}
            {ex!.loadType !== 'band' ? (
              <Stepper
                label={ex!.loadType === 'assisted' ? 'Wspomaganie' : ex!.loadType === 'bodyweight' ? 'Dodatkowy ciężar' : 'Ciężar'}
                caption={[loadCaption[ex!.loadType], last.view.item.perSide ? 'na stronę: przy różnicy wpisz słabszą' : null].filter(Boolean).join('. ')}
                unit="kg"
                value={lastSet.loadG}
                step={ex!.stepG ?? 2500}
                format={formatKg}
                parse={parseKg}
                onChange={(loadG) => onEditSet({ loadG })}
              />
            ) : null}
            <Stepper
              label={seconds ? 'Sekundy' : 'Powtórzenia'}
              value={seconds ? lastSet.seconds : lastSet.reps}
              step={1}
              format={String}
              parse={(t) => (/^\d+$/.test(t.trim()) ? Number(t) : null)}
              onChange={(v) => onEditSet(seconds ? { seconds: v } : { reps: v })}
            />
            <View style={{ gap: space.xs }}>
              <Txt variant="label" color={color.muted}>
                Jak było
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
                    onPress={() => onEditSet({ difficulty: lastSet.difficulty === value ? null : value })}
                  />
                ))}
              </View>
            </View>
            {lastSet.loadG === null || (seconds ? lastSet.seconds : lastSet.reps) === null ? (
              <Txt variant="caption" color={color.faint}>
                Puste pola możesz uzupełnić później. Do tego czasu ta seria nie wchodzi do statystyk.
              </Txt>
            ) : null}
          </View>
        ) : null}

        {upcoming ? (
          <View style={styles.section}>
            <Txt variant="label" color={color.muted}>
              {last ? 'Następne ćwiczenie' : 'Pierwsze ćwiczenie'}
            </Txt>
            <Txt variant="title">{upcoming.exercise.name}</Txt>
            <ExerciseArt slug={upcoming.exercise.slug} mediaUri={upcoming.exercise.mediaUri} note={upcoming.exercise.animationNote} maxWidth={320} />
          </View>
        ) : null}
      </ScrollView>
      <BottomBar>
        {next ? (
          <BigButton label="Zaczynam" tint={personColor(next.slug)} onPress={onStart} />
        ) : (
          <BigButton label="Zakończ trening" onPress={onFinish} />
        )}
      </BottomBar>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.l, gap: space.xl, paddingBottom: space.xxl },
  timerBig: { gap: space.xs },
  bar: { height: 6, borderRadius: 3, backgroundColor: color.line, overflow: 'visible', marginVertical: space.xs },
  barFill: { height: 6, borderRadius: 3 },
  barTick: { position: 'absolute', top: -4, width: 2, height: 14, backgroundColor: color.chalk },
  timerSmall: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.l },
  section: { gap: space.m, paddingTop: space.l, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  choice: { flexDirection: 'row', gap: space.s },
});
