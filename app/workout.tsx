import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { ActionSheetIOS, Alert } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db, inTransaction } from '@/db/client';
import * as repo from '@/db/repo';
import { seedOf } from '@/domain/fun';
import { syncRestActivity } from '@/live';
import { syncSafely } from '@/sync/run';
import { restLine } from '@/domain/rest-lines';
import { type WorkoutEvent, type WorkoutState, currentItem, needsExtraAnswer, nextUp, personComplete, reduce, setInfo } from '@/domain/workout';
import { Confetti } from '@/ui/confetti';
import { color, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';
import { useNow } from '@/ui/use-now';
import { ReorderSheet } from '@/ui/workout/reorder-sheet';
import { type LoggedSet, RestView } from '@/ui/workout/rest-view';
import { SetView } from '@/ui/workout/set-view';
import { RestSignals, askForNotificationsOnce, syncRestNotifications } from '@/ui/workout/signals';
import { WarmupView } from '@/ui/workout/warmup-view';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
type Loaded = { id: string; view: Record<string, repo.ItemView>; people: Person[] };

/** Przemek → Przemka, Bartek → Bartka. */
const genitive = (name: string) => name.replace(/ek$/, 'ka');
/** Przemek → Przemkowi, Bartek → Bartkowi. */
const dative = (name: string) => name.replace(/ek$/, 'kowi');

function ask(title: string, message: string): Promise<boolean | null> {
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Anuluj', style: 'cancel', onPress: () => resolve(null) },
      { text: 'Nie zaliczaj', onPress: () => resolve(false) },
      { text: 'Zalicz', onPress: () => resolve(true) },
    ]),
  );
}

export default function Workout() {
  useKeepAwake();
  const now = useNow();
  const [w, setW] = useState<Loaded | null>(null);
  const [s, setS] = useState<WorkoutState | null>(null);
  /** Always the latest state, so two quick events never build on a stale one. */
  const latest = useRef<WorkoutState | null>(null);
  // Tagged with the set it belongs to, so a slow load never pre-fills someone else's set.
  const [prefill, setPrefill] = useState<({ key: string } & Awaited<ReturnType<typeof repo.prefillSet>>) | null>(null);
  const [lastSet, setLastSet] = useState<LoggedSet | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [reordering, setReordering] = useState(false);
  const [confetti, setConfetti] = useState<{ key: number; tint: string } | null>(null);
  /** One burst per exercise and person per workout. */
  const celebrated = useRef(new Set<string>());
  const busy = useRef(false); // one "Zrobione" or finish at a time, whatever the taps

  useEffect(() => {
    (async () => {
      const active = await repo.activeWorkout(db);
      if (!active) return router.dismissAll();
      const people = (await repo.getPeople(db)).filter((p) => active.state.people.includes(p.id));
      setW({ id: active.id, view: await repo.workoutView(db, active.id), people });
      latest.current = active.state;
      setS(active.state);
      setLastSet(await repo.lastSetOf(db, active.id));
      await askForNotificationsOnce();
    })().catch(setLoadError);
  }, []);

  const who = useCallback(
    (id: string) => {
      const p = w!.people.find((x) => x.id === id)!;
      return { name: p.name, color: personColor(p.slug) };
    },
    [w],
  );

  // Locked-phone signals follow the state: notifications and the lock screen / Dynamic Island countdown.
  useEffect(() => {
    if (!w || !s || s.phase.kind === 'finished') return;
    syncRestNotifications(s, who);
    const next = s.phase.kind === 'between' ? nextUp(s) : null;
    const rest = next ? s.rest[next.person] : null;
    if (!next || !rest || rest.maxEndsAt <= Date.now()) {
      syncRestActivity(null);
      return;
    }
    const p = who(next.person);
    const at = (ms: number) => new Date(ms).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    syncRestActivity({
      name: p.name,
      color: p.color,
      startedAt: rest.startedAt,
      endsAt: rest.maxEndsAt,
      canStartLine: rest.minEndsAt && rest.minEndsAt > Date.now() ? `Możesz zaczynać od ${at(rest.minEndsAt)}` : null,
    });
  }, [w, s, who]);

  const apply = useCallback(
    async (e: WorkoutEvent) => {
      if (!w || !latest.current) return;
      const state = reduce(latest.current, e);
      latest.current = state;
      setS(state);
      await repo.saveState(db, w.id, state);
    },
    [w],
  );

  const phase = s?.phase;
  const setKey = phase?.kind === 'set' ? `${phase.itemId}/${phase.person}/${s!.sets[phase.itemId][phase.person].done}` : null;

  // Pre-fill the coming set's weight and reps as soon as it starts.
  useEffect(() => {
    if (!w || !s || phase?.kind !== 'set' || !setKey) return;
    const info = setInfo(s, phase.itemId, phase.person);
    repo
      .prefillSet(db, { workoutId: w.id, exerciseId: w.view[phase.itemId].item.exerciseId, personId: phase.person, ...info })
      .then((v) => setPrefill({ key: setKey, ...v }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey]);

  // A resumed workout can already be finished: wrap it up once, outside render.
  useEffect(() => {
    if (phase?.kind === 'finished') finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase?.kind]);

  if (loadError) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: color.ground, padding: space.l, gap: space.m }}>
        <Txt variant="title">Nie udało się wczytać treningu.</Txt>
        <Txt color={color.muted}>Zapisane serie są w telefonie. Zamknij apkę i otwórz ją jeszcze raz. Szczegóły: {loadError.message}</Txt>
      </SafeAreaView>
    );
  }
  if (!w || !s || !phase) return null;
  const current = prefill && prefill.key === setKey ? prefill : null;
  const person = (id: string) => w.people.find((p) => p.id === id)!;

  /** "Zrobione": the set and the new state are written together, so a killed app never repeats or loses a set. */
  const done = async () => {
    const st = latest.current!;
    if (st.phase.kind !== 'set' || busy.current) return;
    busy.current = true;
    try {
      const { itemId, person: personId } = st.phase;
      const info = setInfo(st, itemId, personId);
      const ex = w.view[itemId].exercise;
      const values = {
        loadG: ex.loadType === 'band' ? null : (current?.loadG ?? null),
        reps: ex.measure === 'reps' ? (current?.reps ?? null) : null,
        seconds: null,
      };
      const next = reduce(st, { type: 'done', now: Date.now() });
      let id = '';
      await inTransaction(async () => {
        id = await repo.logSet(db, { workoutItemId: itemId, personId, ...info, ...values, difficulty: null });
        await repo.saveState(db, w.id, next);
      });
      latest.current = next;
      setS(next);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const logged = { id, workoutItemId: itemId, personId, ...info, ...values, difficulty: null, ghost: current?.ghost ?? null };
      setLastSet(logged);
      checkRecord(logged);
    } finally {
      busy.current = false;
    }
  };

  const editSet = async (patch: Partial<LoggedSet>) => {
    if (!lastSet) return;
    const next = { ...lastSet, ...patch };
    setLastSet(next);
    const { loadG, reps, seconds, difficulty } = next;
    await repo.updateSet(db, lastSet.id, { loadG, reps, seconds, difficulty });
    checkRecord(next);
  };

  /** Confetti when a filled-in working set beats every earlier result on the exercise (chapter 10). */
  async function checkRecord(ls: LoggedSet) {
    const key = `${ls.workoutItemId}/${ls.personId}`;
    if (ls.kind !== 'working' || (ls.reps === null && ls.seconds === null) || celebrated.current.has(key)) return;
    const exerciseId = w!.view[ls.workoutItemId].item.exerciseId;
    if (!(await repo.wouldBeRecord(db, exerciseId, ls.personId, ls))) return;
    celebrated.current.add(key);
    setConfetti({ key: Date.now(), tint: who(ls.personId).color });
    setTimeout(() => setConfetti(null), 1600);
  }

  async function finish() {
    const st = latest.current;
    if (!w || !st || busy.current) return;
    busy.current = true;
    try {
      // Whoever did every exercise counts automatically; for the rest, ask (chapter 7).
      const counted: Record<string, boolean> = {};
      for (const p of st.people) {
        if (personComplete(st, p)) {
          counted[p] = true;
          continue;
        }
        const answer = await ask(
          `Zaliczyć ten trening ${dative(person(p).name)}?`,
          'Zostały niezrobione serie. Zaliczony trening dostaje pieczątkę w karnecie i przesuwa tydzień.',
        );
        if (answer === null) return;
        counted[p] = answer;
      }
      await inTransaction(async () => {
        await repo.logWarmupChecks(db, st);
        await repo.finishWorkout(db, w.id, counted);
      });
      await syncRestNotifications(null, who);
      await syncRestActivity(null);
      syncSafely(); // the finished workout goes to the queue now (chapter 13)
      router.replace({ pathname: '/summary', params: { id: w.id } });
    } finally {
      busy.current = false;
    }
  }

  const undo = async () => {
    const last = await repo.lastSetOf(db, w.id);
    const prev = latest.current!.undo;
    if (!prev) return;
    await inTransaction(async () => {
      if (last) await repo.deleteSet(db, last.id);
      await repo.saveState(db, w.id, prev);
    });
    latest.current = prev;
    setS(prev);
    setLastSet(await repo.lastSetOf(db, w.id));
  };

  const menu = () => {
    const st = latest.current!;
    const inProgress = currentItem(st);
    const actions: [string, () => void][] = [];
    if (st.undo) actions.push(['Cofnij ostatnią serię', undo]);
    if (st.phase.kind !== 'warmup') {
      actions.push(['Zmień kolejność ćwiczeń', () => setReordering(true)]);
      if (inProgress) actions.push([`Pomiń: ${w.view[inProgress.id].exercise.name}`, () => apply({ type: 'skipItem', itemId: inProgress.id })]);
    }
    if (st.people.length > 1) actions.push(['Zamień kolejność osób', () => apply({ type: 'swapPeople' })]);
    for (const id of st.active.length > 1 ? st.active : []) actions.push([`Zakończ dla ${genitive(person(id).name)}`, () => apply({ type: 'endFor', person: id })]);
    actions.push(['Zakończ trening', finish]);
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...actions.map((a) => a[0]), 'Anuluj'], cancelButtonIndex: actions.length, destructiveButtonIndex: actions.length - 1 },
      (i) => actions[i]?.[1](),
    );
  };

  if (phase.kind === 'finished') return null;

  let body: React.ReactNode;
  if (phase.kind === 'warmup') {
    body = (
      <WarmupView
        items={Object.keys(s.warmup).map((id) => w.view[id])}
        checks={s.warmup}
        now={now}
        onCheck={(itemId, checks) => apply({ type: 'setWarmup', itemId, checks })}
        onNext={() => apply({ type: 'startMain' })}
        onMenu={menu}
      />
    );
  } else if (phase.kind === 'set') {
    const it = w.view[phase.itemId].item;
    const ps = s.sets[phase.itemId][phase.person];
    const total = ps.wantsExtra === false ? it.minSets : it.maxSets;
    const partnerId = s.active.find((p) => p !== phase.person);
    body = (
      <SetView
        key={`${phase.itemId}/${phase.person}`}
        person={person(phase.person)}
        view={w.view[phase.itemId]}
        info={setInfo(s, phase.itemId, phase.person)}
        workingDone={Math.max(0, ps.done - it.warmupSets)}
        workingTotal={total}
        totalLabel={ps.wantsExtra === null && it.minSets < it.maxSets ? `${it.minSets}–${it.maxSets}` : String(total)}
        firstOfExercise={ps.done === 0}
        prefillLoadG={current?.loadG ?? null}
        ghost={current?.ghost ?? null}
        partner={partnerId ? { ...person(partnerId), rest: s.rest[partnerId] } : null}
        now={now}
        onDone={done}
        onMenu={menu}
      />
    );
  } else {
    const next = nextUp(s);
    const last = phase.last;
    body = (
      <RestView
        people={s.people.filter((p) => s.active.includes(p)).map(person)}
        rests={s.rest}
        now={now}
        next={next ? person(next.person) : null}
        last={last ? { view: w.view[last.itemId], person: person(last.person) } : null}
        lastSet={lastSet}
        askExtra={!!last && needsExtraAnswer(s, last.itemId, last.person) && s.active.includes(last.person)}
        upcoming={next && next.item.id !== last?.itemId ? w.view[next.item.id] : null}
        line={last ? restLine(seedOf(w.id), Object.values(s.sets).reduce((n, byPerson) => n + Object.values(byPerson).reduce((m, ps) => m + ps.done, 0), 0) - 1) : null}
        onAnswerExtra={(yes) => last && apply({ type: 'answerExtra', itemId: last.itemId, person: last.person, yes })}
        onEditSet={editSet}
        onStart={() => apply({ type: 'start' })}
        onFinish={finish}
        onMenu={menu}
      />
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.ground }} edges={['top', 'bottom']}>
      {/* A short cross-fade between warm-up, set and rest; skipped with Reduce Motion (Reanimated's default). */}
      <Animated.View key={phase.kind === 'set' ? `set/${phase.itemId}/${phase.person}` : phase.kind} entering={FadeIn.duration(220)} style={{ flex: 1 }}>
        {body}
      </Animated.View>
      <RestSignals s={s} now={now} who={who} />
      {confetti ? <Confetti key={confetti.key} tint={confetti.tint} /> : null}
      {reordering ? (
        <ReorderSheet
          rows={s.items
            .filter((i) => !s.skipped.includes(i.id))
            .map((i) => ({ id: i.id, name: w.view[i.id].exercise.name, done: !s.active.some((p) => s.sets[i.id][p].done < i.warmupSets + i.minSets) }))}
          onClose={() => setReordering(false)}
          onSave={(ids) => {
            setReordering(false);
            // Skipped exercises keep their place at the end; the reducer needs every item listed.
            apply({ type: 'reorder', itemIds: [...ids, ...s.skipped] });
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
