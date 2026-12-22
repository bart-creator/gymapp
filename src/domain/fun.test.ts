import { FUN_OBJECTS } from './fun-objects';
import { funComparison, plural, seedOf, tonnageG } from './fun';
import { REST_LINES, restLine } from './rest-lines';

test('tonnage: bar counts with plates, one dumbbell, no body weight', () => {
  expect(
    tonnageG([
      { loadType: 'barbell', barG: 20_000, loadG: 40_000, reps: 5 },
      { loadType: 'dumbbell', barG: 0, loadG: 10_000, reps: 10 },
      { loadType: 'stack', barG: 0, loadG: 25_000, reps: 12 },
      { loadType: 'bodyweight', barG: 0, loadG: 5_000, reps: 10 },
      { loadType: 'assisted', barG: 0, loadG: 30_000, reps: 8 },
      { loadType: 'barbell', barG: 20_000, loadG: 40_000, reps: null },
    ]),
  ).toBe(300_000 + 100_000 + 300_000);
});

test('Polish plural forms', () => {
  const m = FUN_OBJECTS.find((o) => o.one === 'maluch')!;
  expect([1, 2, 4, 5, 12, 13, 22, 25, 112].map((n) => plural(n, m))).toEqual([
    '1 maluch', '2 maluchy', '4 maluchy', '5 maluchów', '12 maluchów', '13 maluchów', '22 maluchy', '25 maluchów', '112 maluchów',
  ]);
});

test('comparison fits 2 to 30 times and varies with the seed', () => {
  expect(funComparison(5, 0)).toBeNull();
  const picks = new Set([0, 1, 2, 3, 4, 5].map((s) => funComparison(5400, s)));
  expect(picks.size).toBeGreaterThan(1);
  for (const p of picks) expect(Number(p!.split(' ')[0])).toBeGreaterThanOrEqual(2);
  expect(funComparison(5400, seedOf('abc'))).toBe(funComparison(5400, seedOf('abc')));
});

test('rest lines: 30, distinct, never repeat inside a workout', () => {
  expect(REST_LINES).toHaveLength(30);
  expect(new Set(REST_LINES).size).toBe(30);
  const seen = Array.from({ length: 40 }, (_, n) => restLine(seedOf('w1'), n)).filter(Boolean);
  expect(seen).toHaveLength(30);
  expect(new Set(seen).size).toBe(30);
  expect(REST_LINES.some((l) => l.includes('—'))).toBe(false);
});
