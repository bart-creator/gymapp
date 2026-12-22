import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import type { Day, Difficulty, LoadType, Measure, SetKind } from '../domain/types';

/** Columns every synced table carries. Times are epoch ms. */
const sync = {
  id: text('id').primaryKey(),
  householdId: text('household_id'),
  clientUpdatedAt: integer('client_updated_at').notNull(),
  deletedAt: integer('deleted_at'),
  serverRev: integer('server_rev'),
};

export const people = sqliteTable('people', {
  ...sync,
  slug: text('slug').notNull(),
  name: text('name').notNull(),
});

export const exercises = sqliteTable('exercises', {
  ...sync,
  /** Animation file name for built-ins; null for custom exercises. */
  slug: text('slug'),
  name: text('name').notNull(),
  loadType: text('load_type').$type<LoadType>().notNull(),
  stepG: integer('step_g'),
  barG: integer('bar_g').notNull(),
  measure: text('measure').$type<Measure>().notNull(),
  mediaUri: text('media_uri'),
  animationNote: text('animation_note'),
});

const planFields = {
  exerciseId: text('exercise_id').notNull(),
  position: integer('position').notNull(),
  label: text('label').notNull(),
  warmupSets: integer('warmup_sets').notNull(),
  warmupReps: integer('warmup_reps'),
  minSets: integer('min_sets').notNull(),
  maxSets: integer('max_sets').notNull(),
  repsMin: integer('reps_min').notNull(),
  repsMax: integer('reps_max').notNull(),
  perSide: integer('per_side', { mode: 'boolean' }).notNull(),
  restMinS: integer('rest_min_s'),
  restMaxS: integer('rest_max_s').notNull(),
  checkOnly: integer('check_only', { mode: 'boolean' }).notNull(),
};

export const planItems = sqliteTable('plan_items', {
  ...sync,
  day: integer('day').$type<Day>().notNull(),
  ...planFields,
});

export const cycles = sqliteTable('cycles', {
  ...sync,
  number: integer('number').notNull(),
  startedAt: integer('started_at').notNull(),
  endedAt: integer('ended_at'),
});

export const workouts = sqliteTable('workouts', {
  ...sync,
  cycleId: text('cycle_id').notNull(),
  day: integer('day').$type<Day>().notNull(),
  startedAt: integer('started_at').notNull(),
  finishedAt: integer('finished_at'),
  /** WorkoutState JSON while in progress; local only, never synced. */
  stateJson: text('state_json'),
});

export const workoutParticipants = sqliteTable('workout_participants', {
  ...sync,
  workoutId: text('workout_id').notNull(),
  personId: text('person_id').notNull(),
  week: integer('week').notNull(),
  finishedAt: integer('finished_at'),
  counted: integer('counted', { mode: 'boolean' }).notNull().default(false),
});

/** The plan as it was when the workout started: later plan edits never touch history. */
export const workoutItems = sqliteTable('workout_items', {
  ...sync,
  workoutId: text('workout_id').notNull(),
  ...planFields,
});

export const setLogs = sqliteTable('set_logs', {
  ...sync,
  workoutItemId: text('workout_item_id').notNull(),
  personId: text('person_id').notNull(),
  kind: text('kind').$type<SetKind>().notNull(),
  setIndex: integer('set_index').notNull(),
  loadG: integer('load_g'),
  reps: integer('reps'),
  seconds: integer('seconds'),
  difficulty: text('difficulty').$type<Difficulty>(),
  completedAt: integer('completed_at').notNull(),
});

export const bodyWeights = sqliteTable('body_weights', {
  ...sync,
  personId: text('person_id').notNull(),
  measuredAt: integer('measured_at').notNull(),
  grams: integer('grams').notNull(),
});

export const exerciseNotes = sqliteTable('exercise_notes', {
  ...sync,
  exerciseId: text('exercise_id').notNull(),
  personId: text('person_id').notNull(),
  text: text('text').notNull(),
});

/** Local-only sync bookkeeping: household id and the last pulled server_rev per table. Never synced. */
export const syncMeta = sqliteTable('sync_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
