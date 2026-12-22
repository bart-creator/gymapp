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
import { type WorkoutEvent, type WorkoutState, currentItem, extraQuestions, nextUp, personComplete, reduce, setInfo } from '@/domain/workout';
import { Confetti } from '@/ui/confetti';
import { color, personColor, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';
import { useNow } from '@/ui/use-now';
import { ReorderSheet } from '@/ui/workout/reorder-sheet';
import { RestView } from '@/ui/workout/rest-view';
import { type LoggedSet, SetResult } from '@/ui/workout/set-result';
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
      if (!w || !latest.current || busy.current) return;
      const state = reduce(latest.current, e);
      latest.current = state;
      setS(state);
      // Queued like every other write here, so a background sync that fails cannot take it back.
      await inTransaction(() => repo.saveState(db, w.id, state));
    },
    [w],
  );

  const phase = s?.phase;

  // The set in progress, or during a rest the one coming next: its weight is shown so the bar can be loaded.
  const upNext = s && phase?.kind === 'between' ? nextUp(s) : null;
  const target = phase?.kind === 'set' ? { itemId: phase.itemId, person: phase.person } : upNext ? { itemId: upNext.item.id, person: upNext.person } : null;
  const targetKey = s && target ? `${target.itemId}/${target.person}/${s.sets[target.itemId][target.person].done}` : null;

  // Read again when the set starts: the last result may have been corrected during the rest. Queued after that write.
  useEffect(() => {
    if (!w || !s || !target || !targetKey) return;
    const q = { workoutId: w.id, exerciseId: w.view[target.itemId].item.exerciseId, personId: target.person, ...setInfo(s, target.itemId, target.person) };
    inTransaction(async () => {
      const v = await repo.prefillSet(db, q);
      setPrefill({ key: targetKey, ...v });
    }).catch(() => {}); // without it the fields just start empty
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey, phase?.kind]);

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
  const current = prefill && prefill.key === targetKey ? prefill : null;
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
        seconds: ex.measure === 'seconds' ? (current?.seconds ?? null) : null,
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
    } catch {
      Alert.alert('Seria się nie zapisała', 'Dotknij „Zrobione” jeszcze raz.');
    } finally {
      busy.current = false;
    }
  };

  const editSet = async (patch: Partial<LoggedSet>) => {
    if (!lastSet) return;
    const next = { ...lastSet, ...patch };
    // A late edit of an older set still saves, but must not bring that set back on screen.
    setLastSet((cur) => (cur?.id === next.id ? next : cur));
    const { loadG, reps, seconds, difficulty } = next;
    await inTransaction(() => repo.updateSet(db, next.id, { loadG, reps, seconds, difficulty }));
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
        await repo.finishWorkout(db, w.id, counted, Date.now(), st.endedAt);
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
    if (!latest.current!.undo || busy.current) return;
    busy.current = true;
    try {
      const last = await repo.lastSetOf(db, w.id);
      const prev = reduce(latest.current!, { type: 'undo' });
      await inTransaction(async () => {
        if (last) await repo.deleteSet(db, last.id);
        await repo.saveState(db, w.id, prev);
      });
      latest.current = prev;
      setS(prev);
      setLastSet(await repo.lastSetOf(db, w.id));
    } finally {
      busy.current = false;
    }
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
    for (const id of st.active.length > 1 ? st.active : []) actions.push([`Zakończ dla ${genitive(person(id).name)}`, () => apply({ type: 'endFor', person: id, now: Date.now() })]);
    actions.push(['Zakończ trening', finish]);
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...actions.map((a) => a[0]), 'Anuluj'], cancelButtonIndex: actions.length, destructiveButtonIndex: actions.length - 1 },
      (i) => actions[i]?.[1](),
    );
  };

  if (phase.kind === 'finished') return null;

  const exerciseStatus = (itemId: string | undefined) => {
    const list = s.items.filter((i) => !s.skipped.includes(i.id) || i.id === itemId);
    return itemId ? `Ćwiczenie ${list.findIndex((i) => i.id === itemId) + 1} z ${list.length}` : 'Koniec ćwiczeń';
  };
  const totalLabel = (itemId: string, personId: string) => {
    const it = w.view[itemId].item;
    const extra = s.sets[itemId][personId].wantsExtra;
    return extra === null && it.minSets < it.maxSets ? `${it.minSets}–${it.maxSets}` : String(extra === false ? it.minSets : it.maxSets);
  };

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
        status={exerciseStatus(phase.itemId)}
        person={person(phase.person)}
        view={w.view[phase.itemId]}
        info={setInfo(s, phase.itemId, phase.person)}
        workingDone={Math.max(0, ps.done - it.warmupSets)}
        workingTotal={total}
        totalLabel={totalLabel(phase.itemId, phase.person)}
        firstOfExercise={ps.done === 0}
        prefillLoadG={current?.loadG ?? null}
        ghost={current?.ghost ?? null}
        partner={partnerId ? { ...person(partnerId), rest: s.rest[partnerId] } : null}
        partnerResult={lastSet && lastSet.personId === partnerId ? <SetResult lastSet={lastSet} view={w.view[lastSet.workoutItemId]} onEdit={editSet} /> : null}
        now={now}
        onDone={done}
        onMenu={menu}
      />
    );
  } else {
    const next = upNext;
    const last = phase.last;
    // Solo, the weight just corrected on this screen is the one for the next set.
    const corrected = next && lastSet?.workoutItemId === next.item.id && lastSet.personId === next.person && lastSet.kind === setInfo(s, next.item.id, next.person).kind ? lastSet.loadG : null;
    const questions = extraQuestions(s);
    body = (
      <RestView
        status={exerciseStatus(next?.item.id)}
        people={s.people.filter((p) => s.active.includes(p)).map(person)}
        rests={s.rest}
        now={now}
        next={next ? person(next.person) : null}
        last={last ? { view: w.view[last.itemId], person: person(last.person) } : null}
        lastSet={lastSet}
        askExtra={questions.map((q) => person(q.person))}
        nextSet={
          next
            ? {
                view: w.view[next.item.id],
                info: setInfo(s, next.item.id, next.person),
                totalLabel: totalLabel(next.item.id, next.person),
                loadG: corrected ?? current?.loadG ?? null,
              }
            : null
        }
        isNewExercise={!!next && next.item.id !== last?.itemId}
        line={last ? restLine(seedOf(w.id), Object.values(s.sets).reduce((n, byPerson) => n + Object.values(byPerson).reduce((m, ps) => m + ps.done, 0), 0) - 1) : null}
        onAnswerExtra={(id, yes) => apply({ type: 'answerExtra', itemId: questions[0].itemId, person: id, yes })}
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
