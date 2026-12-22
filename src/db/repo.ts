import { and, asc, desc, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { randomUUID } from 'expo-crypto';

import type { Day, Difficulty, LoadType, Measure, SetKind, WorkoutItem } from '../domain/types';
import { type StatSet, exerciseScores, lowerIsBetter, overallProgressPct, progressSeries, recordWorkouts, setMissing } from '../domain/stats';
import { tonnageG } from '../domain/fun';
import { countDays, weekForDay } from '../domain/weeks';
import { type WorkoutState, createWorkout } from '../domain/workout';
import * as schema from './schema';
import { DEFAULT_BAR_G, DEFAULT_STEP_G, SEED_EXERCISES, SEED_PEOPLE, SEED_PLAN } from './seed-data';

/** The app uses the expo-sqlite driver, tests an in-memory one; both speak this. */
export type DB = BaseSQLiteDatabase<'sync' | 'async', unknown, typeof schema>;

const stamp = (now: number) => ({ id: randomUUID(), clientUpdatedAt: now });

/** Inserts people, exercises, the plan and cycle 1 on first launch. Safe to call every launch. */
export async function seed(db: DB, now = Date.now()) {
  if ((await db.select({ id: schema.people.id }).from(schema.people).limit(1)).length > 0) return;

  const exerciseIds = new Map<string, string>();
  for (const e of SEED_EXERCISES) {
    const row = {
      ...stamp(now),
      slug: e.slug,
      name: e.name,
      loadType: e.loadType,
      stepG: DEFAULT_STEP_G[e.loadType],
      barG: e.loadType === 'barbell' ? DEFAULT_BAR_G : 0,
      measure: 'reps' as const,
      animationNote: e.animationNote ?? null,
    };
    exerciseIds.set(e.slug, row.id);
    await db.insert(schema.exercises).values(row);
  }
  for (const [i, p] of SEED_PLAN.entries()) {
    const { slug, position, ...rest } = p;
    await db.insert(schema.planItems).values({
      ...stamp(now),
      ...rest,
      exerciseId: exerciseIds.get(slug)!,
      label: position,
      position: i,
    });
  }
  await db.insert(schema.cycles).values({ ...stamp(now), number: 1, startedAt: now });
  // People last: their presence marks the seed as complete.
  for (const p of SEED_PEOPLE) await db.insert(schema.people).values({ ...stamp(now), ...p });
}

export async function getPeople(db: DB) {
  return db.select().from(schema.people).where(isNull(schema.people.deletedAt));
}

export async function currentCycle(db: DB) {
  const [c] = await db.select().from(schema.cycles).where(isNull(schema.cycles.endedAt)).orderBy(asc(schema.cycles.number)).limit(1);
  return c;
}

/**
 * Ends the cycle and opens the next one; the plan and history stay. The new id is derived from the old one,
 * so two phones that both do this offline end up with the same cycle.
 */
export async function startNextCycle(db: DB, now = Date.now()) {
  if (await activeWorkout(db)) throw new Error('a workout is in progress');
  const cur = await currentCycle(db);
  const number = cur.number + 1;
  await db.update(schema.cycles).set({ endedAt: now, clientUpdatedAt: now }).where(eq(schema.cycles.id, cur.id));
  await db.insert(schema.cycles).values({ id: `${cur.id.split(':')[0]}:${number}`, clientUpdatedAt: now, number, startedAt: now });
}

/** One person's cycle in short: how many workouts set a record, and the strength change within the cycle. */
export async function cycleSummary(db: DB, personId: string, cycleId: string) {
  const { perExercise } = await personHistory(db, personId);
  const inCycle = new Set((await db.select({ id: schema.workouts.id }).from(schema.workouts).where(eq(schema.workouts.cycleId, cycleId))).map((w) => w.id));
  return {
    records: perExercise.reduce((n, e) => n + recordWorkouts(e.metric, e.scores).filter((id) => inCycle.has(id)).length, 0),
    progressPct: overallProgressPct(perExercise.map((e) => ({ metric: e.metric, scores: e.scores.filter((s) => inCycle.has(s.workoutId)) }))),
  };
}

/** Counted workouts per day for one person in a cycle. */
export async function dayCounts(db: DB, personId: string, cycleId: string) {
  const rows = await db
    .select({ day: schema.workouts.day })
    .from(schema.workoutParticipants)
    .innerJoin(schema.workouts, eq(schema.workouts.id, schema.workoutParticipants.workoutId))
    .where(
      and(
        eq(schema.workoutParticipants.personId, personId),
        eq(schema.workoutParticipants.counted, true),
        eq(schema.workouts.cycleId, cycleId),
        isNull(schema.workouts.deletedAt),
        isNull(schema.workoutParticipants.deletedAt),
      ),
    );
  return countDays(rows.map((r) => r.day));
}

/** Copies the current plan for the day into the workout, so later plan edits never change it. */
export async function startWorkout(db: DB, day: Day, personIds: string[], now = Date.now()) {
  if (await activeWorkout(db)) throw new Error('a workout is already in progress');
  const cycle = await currentCycle(db);
  const workoutId = randomUUID();

  const plan = await db
    .select()
    .from(schema.planItems)
    .where(and(eq(schema.planItems.day, day), isNull(schema.planItems.deletedAt)))
    .orderBy(asc(schema.planItems.position));

  const items: WorkoutItem[] = [];
  for (const p of plan) {
    const { id: _planId, day: _day, householdId: _h, deletedAt: _d, serverRev: _r, ...fields } = p;
    const row = { ...fields, ...stamp(now), workoutId };
    await db.insert(schema.workoutItems).values(row);
    items.push({
      id: row.id,
      exerciseId: row.exerciseId,
      checkOnly: row.checkOnly,
      warmupSets: row.warmupSets,
      minSets: row.minSets,
      maxSets: row.maxSets,
      restMinS: row.restMinS,
      restMaxS: row.restMaxS,
    });
  }
  for (const personId of personIds) {
    const week = weekForDay(await dayCounts(db, personId, cycle.id), day);
    await db.insert(schema.workoutParticipants).values({ ...stamp(now), workoutId, personId, week });
  }
  const state = createWorkout(items, personIds);
  // Inserted last: a workout row with state exists only once everything it needs does.
  await db.insert(schema.workouts).values({
    id: workoutId,
    clientUpdatedAt: now,
    cycleId: cycle.id,
    day,
    startedAt: now,
    stateJson: JSON.stringify(state),
  });
  return { workoutId, state };
}

export async function saveState(db: DB, workoutId: string, state: WorkoutState, now = Date.now()) {
  await db
    .update(schema.workouts)
    .set({ stateJson: JSON.stringify(state), clientUpdatedAt: now })
    .where(eq(schema.workouts.id, workoutId));
}

/** The one workout in progress on this phone, if any ("Wróć do treningu"). */
export async function activeWorkout(db: DB): Promise<{ id: string; day: Day; state: WorkoutState } | null> {
  const [w] = await db
    .select()
    .from(schema.workouts)
    .where(and(isNull(schema.workouts.finishedAt), isNotNull(schema.workouts.stateJson), isNull(schema.workouts.deletedAt)))
    .limit(1);
  return w ? { id: w.id, day: w.day, state: JSON.parse(w.stateJson!) } : null;
}

export interface NewSet {
  workoutItemId: string;
  personId: string;
  kind: SetKind;
  setIndex: number;
  loadG: number | null;
  reps: number | null;
  seconds: number | null;
  difficulty: Difficulty | null;
}

/** Written the moment "Zrobione" is tapped. */
export async function logSet(db: DB, set: NewSet, now = Date.now()) {
  const row = { ...stamp(now), ...set, completedAt: now };
  await db.insert(schema.setLogs).values(row);
  return row.id;
}

export async function updateSet(
  db: DB,
  id: string,
  patch: Partial<Pick<NewSet, 'loadG' | 'reps' | 'seconds' | 'difficulty'>>,
  now = Date.now(),
) {
  await db
    .update(schema.setLogs)
    .set({ ...patch, clientUpdatedAt: now })
    .where(eq(schema.setLogs.id, id));
}

/** Soft delete, so the removal syncs. */
export async function deleteSet(db: DB, id: string, now = Date.now()) {
  await db.update(schema.setLogs).set({ deletedAt: now, clientUpdatedAt: now }).where(eq(schema.setLogs.id, id));
}

export async function setsForWorkout(db: DB, workoutId: string) {
  return db
    .select({ set: schema.setLogs })
    .from(schema.setLogs)
    .innerJoin(schema.workoutItems, eq(schema.workoutItems.id, schema.setLogs.workoutItemId))
    .where(and(eq(schema.workoutItems.workoutId, workoutId), isNull(schema.setLogs.deletedAt)))
    .orderBy(asc(schema.setLogs.completedAt))
    .then((rows) => rows.map((r) => r.set));
}

/** Ends the workout; `counted` says per person whether it counts towards their week, `endedAt` who left earlier and when. */
export async function finishWorkout(db: DB, workoutId: string, counted: Record<string, boolean>, now = Date.now(), endedAt: Record<string, number> = {}) {
  for (const [personId, c] of Object.entries(counted)) {
    await db
      .update(schema.workoutParticipants)
      .set({ counted: c, finishedAt: endedAt[personId] ?? now, clientUpdatedAt: now })
      .where(and(eq(schema.workoutParticipants.workoutId, workoutId), eq(schema.workoutParticipants.personId, personId)));
  }
  await db.update(schema.workouts).set({ finishedAt: now, stateJson: null, clientUpdatedAt: now }).where(eq(schema.workouts.id, workoutId));
}

/** Workout items with their exercise, keyed by workout item id, for the workout screens. */
export async function workoutView(db: DB, workoutId: string) {
  const rows = await db
    .select({ item: schema.workoutItems, exercise: schema.exercises })
    .from(schema.workoutItems)
    .innerJoin(schema.exercises, eq(schema.exercises.id, schema.workoutItems.exerciseId))
    .where(eq(schema.workoutItems.workoutId, workoutId));
  return Object.fromEntries(rows.map((r) => [r.item.id, r]));
}
export type ItemView = Awaited<ReturnType<typeof workoutView>>[string];

export type Ghost = {
  loadG: number | null;
  reps: number | null;
  seconds: number | null;
};

/**
 * Pre-filled values for the next set (chapter 6.5): weight from the previous set of the same kind today (a light
 * warm-up says nothing about the working weight), otherwise from the same set last time; reps or seconds from that set.
 */
export async function prefillSet(
  db: DB,
  q: {
    workoutId: string;
    exerciseId: string;
    personId: string;
    kind: SetKind;
    setIndex: number;
  },
): Promise<Ghost & { ghost: Ghost | null }> {
  const base = and(
    eq(schema.workoutItems.exerciseId, q.exerciseId),
    eq(schema.setLogs.personId, q.personId),
    isNull(schema.setLogs.deletedAt),
  );
  const fromSets = db
    .select({ set: schema.setLogs })
    .from(schema.setLogs)
    .innerJoin(schema.workoutItems, eq(schema.workoutItems.id, schema.setLogs.workoutItemId));

  const [today] = await fromSets
    .where(and(base, eq(schema.workoutItems.workoutId, q.workoutId), eq(schema.setLogs.kind, q.kind), isNotNull(schema.setLogs.loadG)))
    .orderBy(desc(schema.setLogs.completedAt))
    .limit(1);
  const [lastTime] = await fromSets
    .where(
      and(base, ne(schema.workoutItems.workoutId, q.workoutId), eq(schema.setLogs.kind, q.kind), eq(schema.setLogs.setIndex, q.setIndex)),
    )
    .orderBy(desc(schema.setLogs.completedAt))
    .limit(1);
  const last = lastTime?.set;
  // The ghost is the same set last time; it stays away after a set that felt "ciężko" (chapter 10).
  const ghost =
    last && q.kind === 'working' && (last.reps !== null || last.seconds !== null) && last.difficulty !== 'hard'
      ? { loadG: last.loadG, reps: last.reps, seconds: last.seconds }
      : null;
  return {
    loadG: today?.set.loadG ?? last?.loadG ?? null,
    reps: last?.reps ?? null,
    seconds: last?.seconds ?? null,
    ghost,
  };
}

/** Most recent set of the workout, for undo. */
export async function lastSetOf(db: DB, workoutId: string) {
  const sets = await setsForWorkout(db, workoutId);
  return sets.at(-1) ?? null;
}

type Exercise = typeof schema.exercises.$inferSelect;

/** A person's sets from finished workouts, grouped by exercise, with body weights for the stats. */
async function personHistory(db: DB, personId: string) {
  const rows = await db
    .select({
      set: schema.setLogs,
      exercise: schema.exercises,
      workoutId: schema.workouts.id,
      startedAt: schema.workouts.startedAt,
    })
    .from(schema.setLogs)
    .innerJoin(schema.workoutItems, eq(schema.workoutItems.id, schema.setLogs.workoutItemId))
    .innerJoin(schema.workouts, eq(schema.workouts.id, schema.workoutItems.workoutId))
    .innerJoin(schema.exercises, eq(schema.exercises.id, schema.workoutItems.exerciseId))
    .where(
      and(
        eq(schema.setLogs.personId, personId),
        isNull(schema.setLogs.deletedAt),
        isNotNull(schema.workouts.finishedAt),
        isNull(schema.workouts.deletedAt),
      ),
    );
  const weights = (
    await db
      .select()
      .from(schema.bodyWeights)
      .where(and(eq(schema.bodyWeights.personId, personId), isNull(schema.bodyWeights.deletedAt)))
  ).map((w) => ({ date: w.measuredAt, grams: w.grams }));

  const byExercise = new Map<string, { exercise: Exercise; sets: StatSet[] }>();
  for (const r of rows) {
    const entry = byExercise.get(r.exercise.id) ?? {
      exercise: r.exercise,
      sets: [],
    };
    entry.sets.push({
      workoutId: r.workoutId,
      date: r.startedAt,
      kind: r.set.kind,
      loadG: r.set.loadG,
      reps: r.set.reps,
      seconds: r.set.seconds,
    });
    byExercise.set(r.exercise.id, entry);
  }
  const perExercise = [...byExercise.values()].map(({ exercise, sets }) => ({
    exercise,
    ...exerciseScores(exercise, sets, weights),
  }));
  return { rows, perExercise };
}

/** Strength change since the first workout with data, and when this person last trained. */
export async function personSummary(db: DB, personId: string) {
  const { rows, perExercise } = await personHistory(db, personId);
  return {
    progressPct: overallProgressPct(perExercise),
    lastWorkoutAt: rows.reduce<number | null>((m, r) => (m === null || r.startedAt > m ? r.startedAt : m), null),
  };
}

/** End-of-workout summary per person: time, records, what beat last time, sets left empty. Call after finishing. */
export async function workoutSummary(db: DB, workoutId: string) {
  const [workout] = await db.select().from(schema.workouts).where(eq(schema.workouts.id, workoutId));
  const participants = await db.select().from(schema.workoutParticipants).where(eq(schema.workoutParticipants.workoutId, workoutId));
  const sets = await setsForWorkout(db, workoutId);
  const view = await workoutView(db, workoutId);
  const out = [];
  for (const p of participants) {
    const { perExercise } = await personHistory(db, p.personId);
    const records: string[] = [];
    const improved: string[] = [];
    let hadHistory = false;
    for (const e of perExercise) {
      const idx = e.scores.findIndex((sc) => sc.workoutId === workoutId);
      if (idx < 1) continue; // not trained today, or the first time ever
      hadHistory = true;
      if (recordWorkouts(e.metric, e.scores.slice(0, idx + 1)).includes(workoutId)) records.push(e.exercise.name);
      else if (lowerIsBetter(e.metric) ? e.scores[idx].value < e.scores[idx - 1].value : e.scores[idx].value > e.scores[idx - 1].value) {
        improved.push(e.exercise.name);
      }
    }
    out.push({
      personId: p.personId,
      counted: p.counted,
      durationMs: (p.finishedAt ?? workout.finishedAt ?? workout.startedAt) - workout.startedAt,
      records,
      improved,
      hadHistory,
      emptySets: sets.filter((x) => x.personId === p.personId && x.kind === 'working' && setMissing(view[x.workoutItemId].exercise.loadType, x)).length,
    });
  }
  return out;
}

// ---- Plan editor (tab Ćwiczenia). Edits touch only the plan; workouts keep their own copy. ----

export async function planForDay(db: DB, day: Day) {
  return db
    .select({ item: schema.planItems, exercise: schema.exercises })
    .from(schema.planItems)
    .innerJoin(schema.exercises, eq(schema.exercises.id, schema.planItems.exerciseId))
    .where(and(eq(schema.planItems.day, day), isNull(schema.planItems.deletedAt)))
    .orderBy(asc(schema.planItems.position));
}
export type PlanRow = Awaited<ReturnType<typeof planForDay>>[number];

export async function planItem(db: DB, id: string): Promise<PlanRow | null> {
  const [row] = await db
    .select({ item: schema.planItems, exercise: schema.exercises })
    .from(schema.planItems)
    .innerJoin(schema.exercises, eq(schema.exercises.id, schema.planItems.exerciseId))
    .where(eq(schema.planItems.id, id));
  return row ?? null;
}

export type PlanPatch = Partial<
  Pick<
    typeof schema.planItems.$inferInsert,
    'warmupSets' | 'warmupReps' | 'minSets' | 'maxSets' | 'repsMin' | 'repsMax' | 'restMinS' | 'restMaxS' | 'perSide'
  >
>;

export async function updatePlanItem(db: DB, id: string, patch: PlanPatch, now = Date.now()) {
  await db
    .update(schema.planItems)
    .set({ ...patch, clientUpdatedAt: now })
    .where(eq(schema.planItems.id, id));
}

export async function removePlanItem(db: DB, id: string, now = Date.now()) {
  await db.update(schema.planItems).set({ deletedAt: now, clientUpdatedAt: now }).where(eq(schema.planItems.id, id));
}

/** Positions follow the given order; labels become 1, 2, 3… since the coach's "1a/1b" grouping no longer holds. */
export async function reorderPlan(db: DB, ids: string[], now = Date.now()) {
  for (const [i, id] of ids.entries()) {
    await db
      .update(schema.planItems)
      .set({ position: i, label: String(i + 1), clientUpdatedAt: now })
      .where(eq(schema.planItems.id, id));
  }
}

/** Appends an exercise to the end of a day with plain defaults: 3 × 8–12, rest 90–120 s. */
export async function addToPlan(db: DB, day: Day, exerciseId: string, now = Date.now()) {
  const rows = await planForDay(db, day);
  const row = {
    ...stamp(now),
    day,
    exerciseId,
    position: rows.length ? Math.max(...rows.map((r) => r.item.position)) + 1 : 0,
    label: String(rows.length + 1),
    warmupSets: 0,
    warmupReps: null,
    minSets: 3,
    maxSets: 3,
    repsMin: 8,
    repsMax: 12,
    perSide: false,
    restMinS: 90,
    restMaxS: 120,
    checkOnly: false,
  };
  await db.insert(schema.planItems).values(row);
  return row.id;
}

export async function library(db: DB) {
  return db.select().from(schema.exercises).where(isNull(schema.exercises.deletedAt)).orderBy(asc(schema.exercises.name));
}

export type ExercisePatch = Partial<Pick<Exercise, 'name' | 'loadType' | 'stepG' | 'barG' | 'measure' | 'mediaUri'>>;

export async function updateExercise(db: DB, id: string, patch: ExercisePatch, now = Date.now()) {
  await db
    .update(schema.exercises)
    .set({ ...patch, clientUpdatedAt: now })
    .where(eq(schema.exercises.id, id));
}

export async function createExercise(
  db: DB,
  e: {
    name: string;
    loadType: LoadType;
    measure?: Measure;
    mediaUri?: string | null;
  },
  now = Date.now(),
) {
  const row = {
    ...stamp(now),
    slug: null,
    name: e.name.trim(),
    loadType: e.loadType,
    stepG: DEFAULT_STEP_G[e.loadType],
    barG: e.loadType === 'barbell' ? DEFAULT_BAR_G : 0,
    measure: e.measure ?? 'reps',
    mediaUri: e.mediaUri ?? null,
    animationNote: null,
  };
  if (!row.name) throw new Error('exercise name is empty');
  await db.insert(schema.exercises).values(row);
  return row.id;
}

export async function getNote(db: DB, exerciseId: string, personId: string) {
  const [n] = await db
    .select()
    .from(schema.exerciseNotes)
    .where(
      and(
        eq(schema.exerciseNotes.exerciseId, exerciseId),
        eq(schema.exerciseNotes.personId, personId),
        isNull(schema.exerciseNotes.deletedAt),
      ),
    );
  return n ?? null;
}

export async function saveNote(db: DB, exerciseId: string, personId: string, text: string, now = Date.now()) {
  const existing = await getNote(db, exerciseId, personId);
  if (existing) await db.update(schema.exerciseNotes).set({ text, clientUpdatedAt: now }).where(eq(schema.exerciseNotes.id, existing.id));
  else await db.insert(schema.exerciseNotes).values({ ...stamp(now), exerciseId, personId, text });
}

// ---- Progress tab ----

/** One exercise for one person: chart scores plus the sets of each workout, newest first. */
export async function exerciseHistory(db: DB, exerciseId: string, personId: string) {
  const { rows, perExercise } = await personHistory(db, personId);
  const stats = perExercise.find((e) => e.exercise.id === exerciseId) ?? null;
  const byWorkout = new Map<string, { workoutId: string; date: number; sets: (typeof rows)[number]['set'][] }>();
  for (const r of rows) {
    if (r.exercise.id !== exerciseId) continue;
    const w = byWorkout.get(r.workoutId) ?? {
      workoutId: r.workoutId,
      date: r.startedAt,
      sets: [],
    };
    w.sets.push(r.set);
    byWorkout.set(r.workoutId, w);
  }
  const workouts = [...byWorkout.values()].sort((a, b) => b.date - a.date);
  for (const w of workouts) w.sets.sort((a, b) => a.completedAt - b.completedAt);
  return {
    metric: stats?.metric ?? null,
    scores: stats?.scores ?? [],
    records: stats ? recordWorkouts(stats.metric, stats.scores) : [],
    workouts,
  };
}

/** Current best per exercise (the record to beat), for the records list. */
export async function personRecords(db: DB, personId: string) {
  const { perExercise } = await personHistory(db, personId);
  return perExercise
    .filter((e) => e.scores.length > 0)
    .map((e) => {
      const lower = lowerIsBetter(e.metric);
      const best = e.scores.reduce((b, sc) => ((lower ? sc.value < b.value : sc.value > b.value) ? sc : b));
      return { exercise: e.exercise, metric: e.metric, best };
    })
    .sort((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'pl'));
}

export async function personProgressSeries(db: DB, personId: string) {
  return progressSeries((await personHistory(db, personId)).perExercise);
}

export async function finishedWorkouts(db: DB) {
  const ws = await db
    .select()
    .from(schema.workouts)
    .where(and(isNotNull(schema.workouts.finishedAt), isNull(schema.workouts.deletedAt)))
    .orderBy(desc(schema.workouts.startedAt));
  const parts = await db.select().from(schema.workoutParticipants).where(isNull(schema.workoutParticipants.deletedAt));
  return ws.map((w) => ({
    ...w,
    participants: parts.filter((p) => p.workoutId === w.id),
  }));
}

export async function bodyWeights(db: DB, personId: string) {
  return db
    .select()
    .from(schema.bodyWeights)
    .where(and(eq(schema.bodyWeights.personId, personId), isNull(schema.bodyWeights.deletedAt)))
    .orderBy(desc(schema.bodyWeights.measuredAt));
}

export async function addBodyWeight(db: DB, personId: string, grams: number, now = Date.now()) {
  await db.insert(schema.bodyWeights).values({ ...stamp(now), personId, grams, measuredAt: now });
}

/** Soft delete, so the removal syncs. */
export async function deleteBodyWeight(db: DB, id: string, now = Date.now()) {
  await db.update(schema.bodyWeights).set({ deletedAt: now, clientUpdatedAt: now }).where(eq(schema.bodyWeights.id, id));
}

/** Corrects whether a finished workout counts, and renumbers that person's weeks for the same day of the cycle. */
export async function setCounted(db: DB, workoutId: string, personId: string, counted: boolean, now = Date.now()) {
  const [w] = await db.select().from(schema.workouts).where(eq(schema.workouts.id, workoutId));
  await db
    .update(schema.workoutParticipants)
    .set({ counted, clientUpdatedAt: now })
    .where(and(eq(schema.workoutParticipants.workoutId, workoutId), eq(schema.workoutParticipants.personId, personId)));
  const rows = await db
    .select({ part: schema.workoutParticipants })
    .from(schema.workoutParticipants)
    .innerJoin(schema.workouts, eq(schema.workouts.id, schema.workoutParticipants.workoutId))
    .where(
      and(
        eq(schema.workoutParticipants.personId, personId),
        eq(schema.workouts.cycleId, w.cycleId),
        eq(schema.workouts.day, w.day),
        isNull(schema.workouts.deletedAt),
        isNull(schema.workoutParticipants.deletedAt),
      ),
    )
    .orderBy(asc(schema.workouts.startedAt));
  let week = 1;
  for (const { part } of rows) {
    if (part.week !== week) {
      await db.update(schema.workoutParticipants).set({ week, clientUpdatedAt: now }).where(eq(schema.workoutParticipants.id, part.id));
    }
    if (part.counted) week++;
  }
}

// ---- Phase 6: coach export ----

/** Check-only drills (1a–1d) are kept as warm-up sets, so the coach's sheet can show "✓". */
export async function logWarmupChecks(db: DB, state: WorkoutState, now = Date.now()) {
  for (const [workoutItemId, checks] of Object.entries(state.warmup)) {
    for (const personId of state.people) {
      for (let setIndex = 1; setIndex <= checks; setIndex++) {
        await logSet(
          db,
          {
            workoutItemId,
            personId,
            kind: 'warmup',
            setIndex,
            loadG: null,
            reps: null,
            seconds: null,
            difficulty: null,
          },
          now,
        );
      }
    }
  }
}

export async function cycles(db: DB) {
  return db.select().from(schema.cycles).where(isNull(schema.cycles.deletedAt)).orderBy(desc(schema.cycles.number));
}

/** Everything one person's coach sheet needs for a cycle. With repeats of a day and week, the latest workout wins. */
export async function coachExportData(db: DB, cycleId: string, personId: string) {
  const plan = { 1: await planForDay(db, 1), 2: await planForDay(db, 2) };
  const rows = await db
    .select({
      set: schema.setLogs,
      item: schema.workoutItems,
      workout: schema.workouts,
      part: schema.workoutParticipants,
      exercise: schema.exercises,
    })
    .from(schema.setLogs)
    .innerJoin(schema.workoutItems, eq(schema.workoutItems.id, schema.setLogs.workoutItemId))
    .innerJoin(schema.workouts, eq(schema.workouts.id, schema.workoutItems.workoutId))
    .innerJoin(schema.exercises, eq(schema.exercises.id, schema.workoutItems.exerciseId))
    .innerJoin(
      schema.workoutParticipants,
      and(eq(schema.workoutParticipants.workoutId, schema.workouts.id), eq(schema.workoutParticipants.personId, schema.setLogs.personId)),
    )
    .where(
      and(
        eq(schema.setLogs.personId, personId),
        eq(schema.workouts.cycleId, cycleId),
        isNotNull(schema.workouts.finishedAt),
        isNull(schema.workouts.deletedAt),
        isNull(schema.setLogs.deletedAt),
      ),
    )
    .orderBy(asc(schema.setLogs.completedAt));

  const latest = new Map<string, string>(); // day|week -> workout id
  for (const r of rows) {
    const key = `${r.workout.day}|${r.part.week}`;
    const cur = latest.get(key);
    if (!cur || rows.find((x) => x.workout.id === cur)!.workout.startedAt < r.workout.startedAt) latest.set(key, r.workout.id);
  }
  const sets = rows
    .filter((r) => latest.get(`${r.workout.day}|${r.part.week}`) === r.workout.id)
    .map((r) => ({
      day: r.workout.day,
      week: r.part.week,
      exerciseId: r.item.exerciseId,
      ...r.set,
    }));

  const toRow = (p: PlanRow) => ({
    ...p.item,
    label: p.item.label,
    name: p.exercise.name,
    loadType: p.exercise.loadType,
  });
  const coachPlan = { 1: plan[1].map(toRow), 2: plan[2].map(toRow) };
  // Exercises done this cycle but since removed from the plan still belong on the sheet.
  for (const day of [1, 2] as const) {
    const known = new Set(coachPlan[day].map((r) => r.exerciseId));
    for (const r of rows) {
      if (r.workout.day !== day || known.has(r.item.exerciseId)) continue;
      known.add(r.item.exerciseId);
      coachPlan[day].push({
        ...r.item,
        day,
        label: r.item.label,
        name: r.exercise.name,
        loadType: r.exercise.loadType,
      } as (typeof coachPlan)[1][number]);
    }
  }
  return { plan: coachPlan, sets };
}

/** Would this set beat everything this person did on the exercise before? The first time never counts. */
export async function wouldBeRecord(
  db: DB,
  exerciseId: string,
  personId: string,
  set: { loadG: number | null; reps: number | null; seconds: number | null },
  now = Date.now(),
) {
  const { rows } = await personHistory(db, personId);
  const past = rows.filter((r) => r.exercise.id === exerciseId);
  if (!past.length) return false;
  const exercise = past[0].exercise;
  const weights = (await bodyWeights(db, personId)).map((w) => ({
    date: w.measuredAt,
    grams: w.grams,
  }));
  const sets: StatSet[] = past.map((r) => ({
    workoutId: r.workoutId,
    date: r.startedAt,
    kind: r.set.kind,
    loadG: r.set.loadG,
    reps: r.set.reps,
    seconds: r.set.seconds,
  }));
  sets.push({ workoutId: 'now', date: now, kind: 'working', ...set });
  const { metric, scores } = exerciseScores(exercise, sets, weights);
  return recordWorkouts(metric, scores).includes('now');
}

/** Tonnage of a whole workout in grams (everyone together), for the "ile to waży" line. */
export async function workoutTonnage(db: DB, workoutId: string) {
  const rows = await db
    .select({ set: schema.setLogs, exercise: schema.exercises })
    .from(schema.setLogs)
    .innerJoin(schema.workoutItems, eq(schema.workoutItems.id, schema.setLogs.workoutItemId))
    .innerJoin(schema.exercises, eq(schema.exercises.id, schema.workoutItems.exerciseId))
    .where(and(eq(schema.workoutItems.workoutId, workoutId), isNull(schema.setLogs.deletedAt)));
  return tonnageG(rows.map((r) => ({ loadType: r.exercise.loadType, barG: r.exercise.barG, loadG: r.set.loadG, reps: r.set.reps })));
}
