import type { Day, LoadType } from '../domain/types';

export interface SeedExercise {
  slug: string;
  name: string;
  loadType: LoadType;
  /** Shown under the animation where the drawing differs from the plan's variant. */
  animationNote?: string;
}

export interface SeedPlanItem {
  day: Day;
  position: string;
  slug: string;
  warmupSets: number;
  warmupReps: number | null;
  minSets: number;
  maxSets: number;
  repsMin: number;
  repsMax: number;
  perSide: boolean;
  restMinS: number | null;
  restMaxS: number;
  checkOnly: boolean;
}

export const DEFAULT_STEP_G: Record<LoadType, number | null> = {
  barbell: 2500,
  dumbbell: 2000,
  stack: 5000,
  assisted: 5000,
  bodyweight: 2500,
  band: null,
};

export const DEFAULT_BAR_G = 20000;

export const SEED_EXERCISES: SeedExercise[] = [
  { slug: 'bird-dog', name: 'Bird dog', loadType: 'bodyweight' },
  { slug: 'stability-ball-plank', name: 'Deska na piłce', loadType: 'bodyweight' },
  { slug: 'monster-walk', name: 'Monster walk', loadType: 'band' },
  {
    slug: 'prone-w-raise',
    name: 'Prone W-raise',
    loadType: 'bodyweight',
    animationNote: 'Animacja pokazuje całą sekwencję Y-T-W. W planie robisz tylko W.',
  },
  { slug: 'deadlift', name: 'Martwy ciąg klasyczny', loadType: 'barbell' },
  { slug: 'back-squat', name: 'Przysiad ze sztangą', loadType: 'barbell' },
  { slug: 'incline-bench-press', name: 'Wyciskanie na skosie dodatnim (sztanga)', loadType: 'barbell' },
  {
    slug: 'one-arm-row',
    name: 'Wiosłowanie jednorącz z podparciem na ławce',
    loadType: 'dumbbell',
    animationNote: 'Animacja pokazuje wersję bez ławki. W planie opierasz kolano i rękę na ławce.',
  },
  { slug: 'dumbbell-shoulder-press', name: 'Wyciskanie barków hantlami', loadType: 'dumbbell' },
  { slug: 'back-extension', name: 'Wyprosty tułowia na ławce rzymskiej', loadType: 'bodyweight' },
  { slug: 'cable-french-press', name: 'Wyciskanie francuskie na wyciągu dolnym ze sznurem', loadType: 'stack' },
  { slug: 'dead-bug', name: 'Martwy robak', loadType: 'bodyweight' },
  { slug: 'pallof-press', name: 'Pallof press', loadType: 'band' },
  { slug: 'bulgarian-split-squat', name: 'Przysiady bułgarskie', loadType: 'dumbbell' },
  { slug: 'hip-thrust', name: 'Hip thrust', loadType: 'barbell' },
  { slug: 'assisted-pull-up', name: 'Podciąganie na maszynie', loadType: 'assisted' },
  { slug: 'dips', name: 'Dipy na poręczach', loadType: 'bodyweight' },
  { slug: 'cable-lateral-raise', name: 'Wznosy bokiem na wyciągach', loadType: 'stack' },
  { slug: 'dumbbell-front-raise', name: 'Wznosy hantli w przód', loadType: 'dumbbell' },
  { slug: 'rear-delt-raise', name: 'Tył barku hantlami na ławce', loadType: 'dumbbell' },
  { slug: 'chest-fly', name: 'Rozpiętki na maszynie / wyciągach', loadType: 'stack' },
  { slug: 'hammer-curl', name: 'Biceps młotkowy', loadType: 'dumbbell' },
  { slug: 'ab-wheel', name: 'Kółko na brzuch (klęcząc)', loadType: 'bodyweight' },
];

type Row = [position: string, slug: string, warmup: 0 | 1, sets: [number, number], reps: [number, number], rest: [number | null, number], extra?: 'check' | 'side'];

const DAY1: Row[] = [
  ['1a', 'bird-dog', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['1b', 'stability-ball-plank', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['1c', 'monster-walk', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['1d', 'prone-w-raise', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['2', 'deadlift', 1, [3, 3], [5, 6], [120, 180]],
  ['3', 'back-squat', 1, [3, 3], [5, 7], [120, 180]],
  ['4', 'incline-bench-press', 0, [3, 3], [6, 8], [null, 120]],
  ['5', 'one-arm-row', 0, [3, 3], [8, 10], [90, 120], 'side'],
  ['6', 'dumbbell-shoulder-press', 0, [3, 3], [8, 10], [90, 120]],
  ['7', 'back-extension', 0, [3, 3], [10, 12], [null, 90]],
  ['8', 'cable-french-press', 0, [2, 3], [10, 12], [60, 90]],
];

const DAY2: Row[] = [
  ['1a', 'dead-bug', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['1b', 'pallof-press', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['1c', 'prone-w-raise', 0, [2, 2], [10, 12], [null, 60], 'check'],
  ['2', 'bulgarian-split-squat', 0, [3, 3], [8, 10], [90, 120], 'side'],
  ['3', 'hip-thrust', 0, [3, 3], [10, 12], [90, 120]],
  ['4', 'assisted-pull-up', 0, [3, 3], [8, 12], [90, 120]],
  ['5', 'dips', 0, [3, 3], [8, 12], [90, 120]],
  ['6a', 'cable-lateral-raise', 0, [3, 3], [12, 15], [60, 90]],
  ['6b', 'dumbbell-front-raise', 0, [3, 3], [12, 15], [60, 90]],
  ['7', 'rear-delt-raise', 0, [3, 3], [12, 15], [60, 90]],
  ['8', 'chest-fly', 0, [2, 3], [12, 15], [60, 90]],
  ['9a', 'hammer-curl', 0, [2, 3], [8, 15], [60, 90]],
  ['9b', 'ab-wheel', 0, [2, 3], [8, 15], [60, 90]],
];

const toItems = (day: Day, rows: Row[]): SeedPlanItem[] =>
  rows.map(([position, slug, warmup, [minSets, maxSets], [repsMin, repsMax], [restMinS, restMaxS], extra]) => ({
    day,
    position,
    slug,
    warmupSets: warmup,
    warmupReps: warmup ? 5 : null,
    minSets,
    maxSets,
    repsMin,
    repsMax,
    perSide: extra === 'side',
    restMinS,
    restMaxS,
    checkOnly: extra === 'check',
  }));

export const SEED_PLAN: SeedPlanItem[] = [...toItems(1, DAY1), ...toItems(2, DAY2)];

export const SEED_PEOPLE = [
  { slug: 'przemek', name: 'Przemek' },
  { slug: 'bartek', name: 'Bartek' },
] as const;
