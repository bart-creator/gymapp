export type LoadType = 'barbell' | 'dumbbell' | 'stack' | 'assisted' | 'bodyweight' | 'band';
export type Measure = 'reps' | 'seconds';
export type Difficulty = 'easy' | 'right' | 'hard';
export type SetKind = 'warmup' | 'working';
export type Day = 1 | 2;

/** One plan position as copied into a workout. Rest values in seconds. */
export interface WorkoutItem {
  id: string;
  exerciseId: string;
  /** Activation drills done together as a checklist before the main part. */
  checkOnly: boolean;
  warmupSets: number;
  minSets: number;
  maxSets: number;
  /** null when the plan gives a single rest value: only the "go" signal fires. */
  restMinS: number | null;
  restMaxS: number;
}
