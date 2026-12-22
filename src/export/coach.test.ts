/** @jest-environment node */
import * as XLSX from 'xlsx';

import { type CoachRow, coachSheet } from './coach';
import { workbookBytes } from './xlsx';

const row = (label: string, name: string, extra: Partial<CoachRow> = {}): CoachRow => ({
  label,
  name,
  exerciseId: name,
  loadType: 'barbell',
  checkOnly: false,
  warmupSets: 0,
  warmupReps: null,
  minSets: 3,
  maxSets: 3,
  restMinS: 120,
  restMaxS: 180,
  ...extra,
});

test('workouts past week VIII get their own columns', () => {
  const set = { day: 1, week: 9, exerciseId: 'Martwy ciąg', kind: 'working' as const, loadG: 40_000, reps: 6, seconds: null, difficulty: null };
  const rows = coachSheet({ 1: [row('2', 'Martwy ciąg')], 2: [] }, [set]);
  expect(rows[1].at(-1)).toBe('Tydz 9');
  expect(rows[2].at(-1)).toBe('40×6');
});

test('coach sheet: weeks as columns, coach notation, legend; xlsx opens back', () => {
  const plan = {
    1: [row('1a', 'Bird dog', { checkOnly: true, loadType: 'bodyweight' }), row('2', 'Martwy ciąg', { warmupSets: 1, warmupReps: 5 })],
    2: [row('4', 'Podciąganie', { loadType: 'assisted', restMinS: 90, restMaxS: 120 }), row('5', 'Dipy', { loadType: 'bodyweight', minSets: 2 })],
  } as const;
  const sets = [
    { day: 1, week: 1, exerciseId: 'Bird dog', kind: 'warmup' as const, loadG: null, reps: null, seconds: null, difficulty: null },
    { day: 1, week: 1, exerciseId: 'Martwy ciąg', kind: 'warmup' as const, loadG: 20_000, reps: 5, seconds: null, difficulty: null },
    { day: 1, week: 1, exerciseId: 'Martwy ciąg', kind: 'working' as const, loadG: 40_000, reps: 6, seconds: null, difficulty: null },
    { day: 1, week: 1, exerciseId: 'Martwy ciąg', kind: 'working' as const, loadG: 42_500, reps: 5, seconds: null, difficulty: 'hard' },
    { day: 2, week: 2, exerciseId: 'Podciąganie', kind: 'working' as const, loadG: 30_000, reps: 8, seconds: null, difficulty: null },
    { day: 2, week: 1, exerciseId: 'Dipy', kind: 'working' as const, loadG: null, reps: 12, seconds: null, difficulty: null },
    { day: 2, week: 1, exerciseId: 'Dipy', kind: 'working' as const, loadG: null, reps: null, seconds: null, difficulty: null },
  ];
  const rows = coachSheet({ 1: [...plan[1]], 2: [...plan[2]] }, sets);
  expect(rows[1].slice(0, 6)).toEqual(['Lp.', 'Nazwa ćwiczenia', 'Serie rozgrzewkowe', 'Serie prawidłowe', 'Przerwy między seriami', 'Tydz I']);
  expect(rows[2].slice(0, 6)).toEqual(['1a', 'Bird dog', '–', '3', '120–180 s', '✓']);
  expect(rows[3].slice(2, 7)).toEqual(['1 × 5', '3', '120–180 s', '40×6, 42,5×5 (C)', '']);
  const day2 = rows.findIndex((r) => r[0] === 'Dzień 2');
  expect(rows[day2 + 2][6]).toBe('wsp. 30×8');
  expect(rows[day2 + 3][5]).toBe('12, ?');
  expect(rows.some((r) => r[0] === 'Legenda')).toBe(true);

  const bytes = workbookBytes([{ name: 'Przemek', rows }, { name: 'Bartek', rows }]);
  const wb = XLSX.read(bytes, { type: 'array' });
  expect(wb.SheetNames).toEqual(['Przemek', 'Bartek']);
  expect(wb.Sheets.Przemek.F4.v).toBe('40×6, 42,5×5 (C)');
});
