import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import * as repo from '@/db/repo';
import { type WorkoutEvent, type WorkoutState, needsExtraAnswer, nextUp, reduce, setInfo } from '@/domain/workout';
import { color, space } from '@/ui/theme';
import { Txt } from '@/ui/txt';
import { useNow } from '@/ui/use-now';
import { type LoggedSet, RestView } from '@/ui/workout/rest-view';
import { SetView } from '@/ui/workout/set-view';
import { WarmupView } from '@/ui/workout/warmup-view';

type Person = Awaited<ReturnType<typeof repo.getPeople>>[number];
/** Przemek → Przemka, Bartek → Bartka. */
const genitive = (name: string) => name.replace(/ek$/, 'ka');

type Loaded = { id: string; state: WorkoutState; view: Record<string, repo.ItemView>; people: Person[] };

export default function Workout() {
  useKeepAwake();
  const now = useNow();
  const [w, setW] = useState<Loaded | null>(null);
  // Tagged with the set it belongs to, so a slow load never pre-fills someone else's set.
  const [prefill, setPrefill] = useState<{ key: string; loadG: number | null; reps: number | null } | null>(null);
  const [lastSet, setLastSet] = useState<LoggedSet | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const finishing = useRef(false);
  const logging = useRef(false); // a double tap on "Zrobione" must log one set

  useEffect(() => {
    (async () => {
      const active = await repo.activeWorkout(db);
      if (!active) return router.replace('/(tabs)/index');
      const people = (await repo.getPeople(db)).filter((p) => active.state.people.includes(p.id));
      setW({ id: active.id, state: active.state, view: await repo.workoutView(db, active.id), people });
      setLastSet(await repo.lastSetOf(db, active.id));
    })().catch(setLoadError);
  }, []);

  const apply = useCallback(
    async (e: WorkoutEvent) => {
      if (!w) return;
      const state = reduce(w.state, e);
      setW({ ...w, state });
      await repo.saveState(db, w.id, state);
    },
    [w],
  );

  const s = w?.state;
  const phase = s?.phase;

  const setKey = phase?.kind === 'set' ? `${phase.itemId}/${phase.person}/${s!.sets[phase.itemId][phase.person].done}` : null;

  // Pre-fill the coming set's weight and reps as soon as it starts.
  useEffect(() => {
    if (!w || phase?.kind !== 'set' || !setKey) return;
    const info = setInfo(w.state, phase.itemId, phase.person);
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

  const done = async () => {
    if (phase.kind !== 'set' || logging.current) return;
    logging.current = true;
    try {
      await logDone(phase.itemId, phase.person);
    } finally {
      logging.current = false;
    }
  };

  const logDone = async (itemId: string, personId: string) => {
    const info = setInfo(s, itemId, personId);
    const ex = w.view[itemId].exercise;
    const values = { loadG: ex.loadType === 'band' ? null : (current?.loadG ?? null), reps: ex.measure === 'reps' ? (current?.reps ?? null) : null, seconds: null };
    // shortcut: set log and state are two writes; a crash between them can repeat one set on resume. Wrap in a transaction in phase 3.
    const id = await repo.logSet(db, { workoutItemId: itemId, personId, ...info, ...values, difficulty: null });
    setLastSet({ id, personId, ...info, ...values, difficulty: null });
    await apply({ type: 'done', now: Date.now() });
  };

  const editSet = async (patch: Partial<LoggedSet>) => {
    if (!lastSet) return;
    setLastSet({ ...lastSet, ...patch });
    await repo.updateSet(db, lastSet.id, patch);
  };

  async function finish() {
    if (!w || !s || finishing.current) return;
    const complete = nextUp(s) === null;
    const end = async (counted: boolean) => {
      finishing.current = true;
      await repo.finishWorkout(db, w.id, Object.fromEntries(s.people.map((p) => [p, counted])));
      router.replace('/(tabs)/index');
    };
    if (complete) return end(true);
    Alert.alert('Zaliczyć ten trening?', 'Zostały niezrobione serie. Zaliczony trening przesuwa tydzień w karnecie.', [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Nie zaliczaj', onPress: () => end(false) },
      { text: 'Zalicz', onPress: () => end(true) },
    ]);
  }

  const menu = () => {
    const current = phase.kind === 'set' ? phase.itemId : (nextUp(s)?.item.id ?? null);
    const actions: [string, () => void][] = [];
    if (s.undo) {
      actions.push([
        'Cofnij ostatnią serię',
        async () => {
          const last = await repo.lastSetOf(db, w.id);
          if (last) await repo.deleteSet(db, last.id);
          await apply({ type: 'undo' });
          setLastSet(await repo.lastSetOf(db, w.id));
        },
      ]);
    }
    if (current && phase.kind !== 'warmup') actions.push(['Pomiń to ćwiczenie', () => apply({ type: 'skipItem', itemId: current })]);
    if (s.people.length > 1) actions.push(['Zamień kolejność osób', () => apply({ type: 'swapPeople' })]);
    for (const id of s.active.length > 1 ? s.active : []) actions.push([`Zakończ dla ${genitive(person(id).name)}`, () => apply({ type: 'endFor', person: id })]);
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
        onCheck={(itemId, checks) => apply({ type: 'setWarmup', itemId, checks })}
        onNext={() => apply({ type: 'startMain' })}
        onMenu={menu}
      />
    );
  } else if (phase.kind === 'set') {
    body = (
      <SetView
        key={`${phase.itemId}/${phase.person}`}
        person={person(phase.person)}
        view={w.view[phase.itemId]}
        info={setInfo(s, phase.itemId, phase.person)}
        firstOfExercise={s.sets[phase.itemId][phase.person].done === 0}
        prefillLoadG={current?.loadG ?? null}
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
      {body}
    </SafeAreaView>
  );
}
