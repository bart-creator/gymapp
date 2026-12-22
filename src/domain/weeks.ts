import type { Day } from './types';

/** One person's counted ("zaliczony") workouts in the current cycle. */
export interface DayCounts {
  day1: number;
  day2: number;
}

export const CYCLE_WEEKS = 8;

export function countDays(counted: Day[]): DayCounts {
  return { day1: counted.filter((d) => d === 1).length, day2: counted.filter((d) => d === 2).length };
}

/** Week number a new workout of this day gets. */
export function weekForDay(c: DayCounts, day: Day): number {
  return (day === 1 ? c.day1 : c.day2) + 1;
}

/** Driven by completed workouts, not the calendar: a sick week changes nothing. */
export function currentWeek(c: DayCounts): number {
  return 1 + Math.min(c.day1, c.day2);
}

export function nextDay(c: DayCounts): Day {
  return c.day2 < c.day1 ? 2 : 1;
}

/** In "Razem" mode follow whoever is less advanced in the cycle. */
export function nextDayTogether(a: DayCounts, b: DayCounts): Day {
  const behind = a.day1 + a.day2 <= b.day1 + b.day2 ? a : b;
  return nextDay(behind);
}

export function cycleComplete(c: DayCounts): boolean {
  return c.day1 >= CYCLE_WEEKS && c.day2 >= CYCLE_WEEKS;
}
