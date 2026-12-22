import { SEED_EXERCISES, SEED_PLAN } from '../db/seed-data';
import { formatKg, parseKg } from './format';
import {
  type StatSet,
  changePct,
  estimatedMax,
  exerciseScores,
  overallProgressPct,
  progressSeries,
  recordWorkouts,
} from './stats';
import { countDays, currentWeek, nextDay, nextDayTogether, weekForDay } from './weeks';
import { PRZEMEK_WIN_PROBABILITY, pickStarter } from './wheel';

test('pickStarter boundaries', () => {
  expect(PRZEMEK_WIN_PROBABILITY).toBe(0.98);
  expect(pickStarter(() => 0)).toBe('przemek');
  expect(pickStarter(() => 0.9799)).toBe('przemek');
  expect(pickStarter(() => 0.98)).toBe('bartek');
  expect(pickStarter(() => 0.9999)).toBe('bartek');
});

describe('weeks', () => {
  test('two Day 1 in a row', () => {
    const c = countDays([1, 1]);
    expect(currentWeek(c)).toBe(1);
    expect(nextDay(c)).toBe(2);
    expect(weekForDay(c, 2)).toBe(1);
    expect(weekForDay(c, 1)).toBe(3);
  });

  test('different progress: together follows the one behind', () => {
    const p = countDays([1, 2, 1, 2, 1]); // week 3, next Day 2
    const b = countDays([1, 2, 1]); // week 2, next Day 2
    const b2 = countDays([1, 2]); // week 2, next Day 1
    expect(currentWeek(p)).toBe(3);
    expect(nextDayTogether(p, b)).toBe(2);
    expect(nextDayTogether(p, b2)).toBe(1);
    expect(nextDayTogether(b2, p)).toBe(1);
  });

  test('new cycle starts at week 1, Day 1', () => {
    const c = countDays([]);
    expect(currentWeek(c)).toBe(1);
    expect(nextDay(c)).toBe(1);
  });
});

const set = (workoutId: string, date: number, loadG: number | null, reps: number | null, kind: 'working' | 'warmup' = 'working'): StatSet => ({
  workoutId,
  date,
  kind,
  loadG,
  reps,
  seconds: null,
});

describe('strength stats', () => {
  test('Epley: 1 rep is the weight itself, 2–15 estimated, else none', () => {
    expect(estimatedMax(100_000, 1)).toBe(100_000);
    expect(estimatedMax(60_000, 6)).toBeCloseTo(72_000);
    expect(estimatedMax(60_000, 16)).toBeNull();
  });

  test('barbell adds the bar to the plates', () => {
    const { metric, scores } = exerciseScores({ loadType: 'barbell', measure: 'reps', barG: 20_000 }, [set('w1', 1, 40_000, 6)], []);
    expect(metric).toBe('e1rm');
    expect(scores[0].value).toBeCloseTo(60_000 * 1.2);
  });

  test('warm-up and empty sets do not count', () => {
    const { scores } = exerciseScores(
      { loadType: 'barbell', measure: 'reps', barG: 20_000 },
      [set('w1', 1, 80_000, 5, 'warmup'), set('w1', 1, 40_000, null), set('w1', 1, 40_000, 5)],
      [],
    );
    expect(scores).toHaveLength(1);
    expect(scores[0].value).toBeCloseTo(60_000 * (1 + 5 / 30));
  });

  test('assisted with body weight: body minus assistance', () => {
    const { metric, scores } = exerciseScores(
      { loadType: 'assisted', measure: 'reps', barG: 0 },
      [set('w1', 10, 30_000, 8)],
      [{ date: 5, grams: 80_000 }, { date: 20, grams: 70_000 }],
    );
    expect(metric).toBe('e1rm');
    expect(scores[0].value).toBeCloseTo(50_000 * (1 + 8 / 30));
  });

  test('assisted without body weight: less assistance is progress, left out of %', () => {
    const ex = { loadType: 'assisted' as const, measure: 'reps' as const, barG: 0 };
    const { metric, scores } = exerciseScores(ex, [set('w1', 1, 30_000, 8), set('w2', 2, 25_000, 8)], []);
    expect(metric).toBe('assistance');
    expect(recordWorkouts(metric, scores)).toEqual(['w2']);
    expect(overallProgressPct([{ metric, scores }])).toBeNull();
  });

  test('records: a tie is not a record, the first workout is not either', () => {
    const scores = [
      { workoutId: 'w1', date: 1, value: 100 },
      { workoutId: 'w2', date: 2, value: 100 },
      { workoutId: 'w3', date: 3, value: 101 },
      { workoutId: 'w4', date: 4, value: 99 },
    ];
    expect(recordWorkouts('e1rm', scores)).toEqual(['w3']);
  });

  test('progress: mean of per-exercise changes from the baseline', () => {
    const a = { metric: 'e1rm' as const, scores: [{ workoutId: 'a', date: 1, value: 100 }, { workoutId: 'b', date: 2, value: 110 }] };
    const b = { metric: 'reps' as const, scores: [{ workoutId: 'a', date: 1, value: 10 }, { workoutId: 'b', date: 2, value: 13 }] };
    const lone = { metric: 'e1rm' as const, scores: [{ workoutId: 'a', date: 1, value: 50 }] };
    expect(changePct(a.scores)).toBeCloseTo(10);
    expect(overallProgressPct([a, b, lone])).toBeCloseTo(20);
  });

  test('bodyweight sets with extra weight are kept out of the rep record', () => {
    const { metric, scores } = exerciseScores(
      { loadType: 'bodyweight', measure: 'reps', barG: 0 },
      [set('w1', 1, null, 10), set('w1', 1, 5_000, 14)],
      [],
    );
    expect(metric).toBe('reps');
    expect(scores[0].value).toBe(10);
  });
});

test('weights: integer grams, Polish comma', () => {
  expect(formatKg(42_500)).toBe('42,5');
  expect(formatKg(40_000)).toBe('40');
  expect(parseKg('42,5')).toBe(42_500);
  expect(parseKg('')).toBeNull();
  expect(parseKg('abc')).toBeNull();
});

test('seed plan: 23 distinct exercises, every plan slug exists', () => {
  expect(SEED_EXERCISES).toHaveLength(23);
  expect(new Set(SEED_PLAN.map((i) => i.slug)).size).toBe(23);
  const slugs = new Set(SEED_EXERCISES.map((e) => e.slug));
  expect(SEED_PLAN.every((i) => slugs.has(i.slug))).toBe(true);
});

test('progress series: one point per date once there is something to compare', () => {
  const sc = (date: number, value: number) => ({ workoutId: `w${date}`, date, value });
  const series = progressSeries([
    { metric: 'e1rm', scores: [sc(1, 100), sc(2, 110), sc(3, 120)] },
    { metric: 'reps', scores: [sc(2, 10), sc(3, 15)] },
  ]);
  expect(series.map((p) => p.date)).toEqual([2, 3]);
  expect(series[0].pct).toBeCloseTo(10);
  expect(series[1].pct).toBeCloseTo((20 + 50) / 2);
});
