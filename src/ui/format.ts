import { formatKg } from '../domain/format';
import type { Metric } from '../domain/stats';

export const shortDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
export const longDate = (ms: number) => new Date(ms).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
export const formatPct = (pct: number) => `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1).replace('.', ',')}%`;

/** What the chart's y values are, said plainly. Estimated max is always labelled as an estimate. */
export const metricLabel: Record<Metric, string> = {
  e1rm: 'Szacowany maks (kg)',
  assistance: 'Wspomaganie (kg), mniej znaczy lepiej',
  reps: 'Powtórzenia',
  seconds: 'Sekundy',
};

export function formatScore(metric: Metric, value: number) {
  if (metric === 'e1rm' || metric === 'assistance') return `${formatKg(value)} kg`;
  return metric === 'seconds' ? `${Math.round(value)} s` : `${Math.round(value)}`;
}

/** The goal of a set: "5" for a warm-up, "8–10" for a working set. */
export function targetReps(item: { warmupReps: number | null; repsMin: number; repsMax: number }, kind: 'warmup' | 'working') {
  if (kind === 'warmup') return `${item.warmupReps ?? 5}`;
  return item.repsMin === item.repsMax ? `${item.repsMax}` : `${item.repsMin}–${item.repsMax}`;
}

/** "40×6", "wsp. 30×8", "12" for bodyweight, "?" for an empty set; "(C)" marks "ciężko". */
export function formatSet(s: { loadG: number | null; reps: number | null; seconds: number | null; difficulty: string | null }, loadType: string) {
  const count = s.reps ?? (s.seconds !== null ? `${s.seconds} s` : '?');
  const base =
    s.loadG === null || s.loadG === 0 ? `${count}` : loadType === 'assisted' ? `wsp. ${formatKg(s.loadG)}×${count}` : `${formatKg(s.loadG)}×${count}`;
  return s.difficulty === 'hard' ? `${base} (C)` : base;
}

export const LOAD_LABEL: Record<string, string> = {
  barbell: 'Sztanga',
  dumbbell: 'Hantle',
  stack: 'Wyciąg lub maszyna',
  assisted: 'Maszyna ze wspomaganiem',
  bodyweight: 'Masa ciała',
  band: 'Guma',
};
