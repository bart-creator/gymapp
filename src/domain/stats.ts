import type { LoadType, Measure, SetKind } from './types';

/** A logged set as statistics need it. Loads in grams. */
export interface StatSet {
  workoutId: string;
  date: number;
  kind: SetKind;
  loadG: number | null;
  reps: number | null;
  seconds: number | null;
}

export interface BodyWeight {
  date: number;
  grams: number;
}

export interface ExerciseInfo {
  loadType: LoadType;
  measure: Measure;
  barG: number;
}

/** Score of one exercise in one workout = its best set. */
export interface Score {
  workoutId: string;
  date: number;
  value: number;
}

export type Metric = 'e1rm' | 'assistance' | 'reps' | 'seconds';

/** Epley estimate, always labelled "szacowany" in the UI. null outside 1–15 reps. */
export function estimatedMax(loadG: number, reps: number): number | null {
  if (reps === 1) return loadG;
  if (reps >= 2 && reps <= 15) return loadG * (1 + reps / 30);
  return null;
}

/** Latest measurement on or before the date. */
export function bodyWeightAt(weights: BodyWeight[], date: number): number | null {
  let best: BodyWeight | null = null;
  for (const w of weights) if (w.date <= date && (!best || w.date > best.date)) best = w;
  return best?.grams ?? null;
}

/** Assisted exercises use estimated max only if every workout has a known body weight. */
export function metricFor(ex: ExerciseInfo, sets: StatSet[], weights: BodyWeight[]): Metric {
  if (ex.loadType === 'bodyweight' || ex.loadType === 'band') return ex.measure === 'seconds' ? 'seconds' : 'reps';
  if (ex.loadType === 'assisted') {
    return usable(sets).every((s) => bodyWeightAt(weights, s.date) !== null) ? 'e1rm' : 'assistance';
  }
  return 'e1rm';
}

export function lowerIsBetter(m: Metric): boolean {
  return m === 'assistance';
}

/** A set that cannot count yet: no reps or seconds, or no load where the exercise needs one. */
export function setMissing(loadType: LoadType, s: Pick<StatSet, 'loadG' | 'reps' | 'seconds'>): boolean {
  return (s.reps === null && s.seconds === null) || (s.loadG === null && loadType !== 'bodyweight' && loadType !== 'band');
}

/** Only filled-in working sets count. */
function usable(sets: StatSet[]): StatSet[] {
  return sets.filter((s) => s.kind === 'working' && (s.reps !== null || s.seconds !== null));
}

function setValue(ex: ExerciseInfo, m: Metric, s: StatSet, weights: BodyWeight[]): number | null {
  switch (m) {
    case 'reps':
      // Sets with extra weight are a separate track, not mixed into the rep record.
      return s.loadG ? null : s.reps;
    case 'seconds':
      return s.loadG ? null : s.seconds;
    case 'assistance':
      return s.loadG;
    case 'e1rm': {
      if (s.loadG === null || s.reps === null) return null;
      let load = s.loadG;
      if (ex.loadType === 'barbell') load += ex.barG;
      if (ex.loadType === 'assisted') load = bodyWeightAt(weights, s.date)! - s.loadG;
      return estimatedMax(load, s.reps);
    }
  }
}

/** One person, one exercise: best set per workout, oldest first. */
export function exerciseScores(ex: ExerciseInfo, sets: StatSet[], weights: BodyWeight[]): { metric: Metric; scores: Score[] } {
  const metric = metricFor(ex, sets, weights);
  const lower = lowerIsBetter(metric);
  const byWorkout = new Map<string, Score>();
  for (const s of usable(sets)) {
    const v = setValue(ex, metric, s, weights);
    if (v === null) continue;
    const cur = byWorkout.get(s.workoutId);
    if (!cur || (lower ? v < cur.value : v > cur.value)) byWorkout.set(s.workoutId, { workoutId: s.workoutId, date: s.date, value: v });
  }
  return { metric, scores: [...byWorkout.values()].sort((a, b) => a.date - b.date) };
}

/** Workouts that set a record: strictly better than everything before. The first workout never does. */
export function recordWorkouts(metric: Metric, scores: Score[]): string[] {
  const lower = lowerIsBetter(metric);
  const out: string[] = [];
  let best: number | null = null;
  for (const sc of scores) {
    if (best !== null && (lower ? sc.value < best : sc.value > best)) out.push(sc.workoutId);
    if (best === null || (lower ? sc.value < best : sc.value > best)) best = sc.value;
  }
  return out;
}

/** Percent change from the first workout with data to the latest; null without a later result. */
export function changePct(scores: Score[]): number | null {
  if (scores.length < 2) return null;
  const first = scores[0].value;
  const last = scores[scores.length - 1].value;
  return first === 0 ? null : ((last - first) / first) * 100;
}

/** A person's overall progress: mean of per-exercise changes. Assisted without body weight is left out. */
export function overallProgressPct(perExercise: { metric: Metric; scores: Score[] }[]): number | null {
  const changes = perExercise
    .filter((e) => e.metric !== 'assistance')
    .map((e) => changePct(e.scores))
    .filter((c): c is number => c !== null);
  return changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : null;
}

/** The shared chart: a person's overall progress after each workout date, from what was known by then. */
export function progressSeries(perExercise: { metric: Metric; scores: Score[] }[]): { date: number; pct: number }[] {
  const dates = [...new Set(perExercise.flatMap((e) => e.scores.map((s) => s.date)))].sort((a, b) => a - b);
  const out: { date: number; pct: number }[] = [];
  for (const d of dates) {
    const pct = overallProgressPct(perExercise.map((e) => ({ metric: e.metric, scores: e.scores.filter((s) => s.date <= d) })));
    if (pct !== null) out.push({ date: d, pct });
  }
  return out;
}
