import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { randomUUID } from 'expo-crypto';

import type { Day, Difficulty, SetKind, WorkoutItem } from '../domain/types';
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
    await db.insert(schema.planItems).values({ ...stamp(now), ...rest, exerciseId: exerciseIds.get(slug)!, label: position, position: i });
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

export async function updateSet(db: DB, id: string, patch: Partial<Pick<NewSet, 'loadG' | 'reps' | 'seconds' | 'difficulty'>>, now = Date.now()) {
  await db.update(schema.setLogs).set({ ...patch, clientUpdatedAt: now }).where(eq(schema.setLogs.id, id));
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

/** Ends the workout; `counted` says per person whether it counts towards their week. */
export async function finishWorkout(db: DB, workoutId: string, counted: Record<string, boolean>, now = Date.now()) {
  for (const [personId, c] of Object.entries(counted)) {
    await db
      .update(schema.workoutParticipants)
      .set({ counted: c, finishedAt: now, clientUpdatedAt: now })
      .where(and(eq(schema.workoutParticipants.workoutId, workoutId), eq(schema.workoutParticipants.personId, personId)));
  }
  await db.update(schema.workouts).set({ finishedAt: now, stateJson: null, clientUpdatedAt: now }).where(eq(schema.workouts.id, workoutId));
}
