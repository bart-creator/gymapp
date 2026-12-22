import { formatSet } from '../ui/format';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export interface CoachRow {
  label: string;
  name: string;
  exerciseId: string;
  loadType: string;
  checkOnly: boolean;
  warmupSets: number;
  warmupReps: number | null;
  minSets: number;
  maxSets: number;
  restMinS: number | null;
  restMaxS: number;
}

export interface CoachSet {
  day: number;
  week: number;
  exerciseId: string;
  kind: 'warmup' | 'working';
  loadG: number | null;
  reps: number | null;
  seconds: number | null;
  difficulty: string | null;
}

const range = (a: number | null, b: number) => (a === null || a === b ? `${b}` : `${a}–${b}`);

/** One person's sheet laid out like the coach's: Day 1 and Day 2 one under the other, a week per column, a legend. */
export function coachSheet(plan: Record<1 | 2, CoachRow[]>, sets: CoachSet[]): (string | number)[][] {
  const rows: (string | number)[][] = [];
  // Someone waiting for the other to finish the cycle can go past week VIII; those workouts get their own columns.
  const weeks = Array.from({ length: Math.max(ROMAN.length, ...sets.map((s) => s.week)) }, (_, i) => ROMAN[i] ?? String(i + 1));
  const header = ['Lp.', 'Nazwa ćwiczenia', 'Serie rozgrzewkowe', 'Serie prawidłowe', 'Przerwy między seriami', ...weeks.map((r) => `Tydz ${r}`)];
  for (const day of [1, 2] as const) {
    rows.push([`Dzień ${day}`], header);
    for (const r of plan[day]) {
      const cells = weeks.map((_, i) => {
        const done = sets.filter((s) => s.day === day && s.week === i + 1 && s.exerciseId === r.exerciseId);
        if (r.checkOnly) return done.length ? '✓' : '';
        return done
          .filter((s) => s.kind === 'working')
          .map((s) => formatSet(s, r.loadType))
          .join(', ');
      });
      rows.push([
        r.label,
        r.name,
        r.warmupSets ? `${r.warmupSets} × ${r.warmupReps ?? ''}`.trim() : '–',
        range(r.minSets, r.maxSets),
        `${range(r.restMinS, r.restMaxS)} s`,
        ...cells,
      ]);
    }
    rows.push([]);
  }
  rows.push(
    ['Legenda'],
    ['40×6', '40 kg × 6 powtórzeń. Sztanga: talerze łącznie, bez gryfu. Hantle: waga jednego hantla.'],
    ['12, 10, 9', 'ćwiczenie z masą ciała: same powtórzenia'],
    ['wsp. 30×8', 'maszyna pomagała 30 kg, mniej znaczy trudniej'],
    ['(C)', 'seria oceniona jako ciężka'],
    ['✓', 'rozgrzewka zrobiona'],
    ['?', 'seria bez wpisanych powtórzeń'],
  );
  return rows;
}
