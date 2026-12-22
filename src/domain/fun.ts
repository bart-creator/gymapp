import { FUN_OBJECTS } from './fun-objects';
import type { LoadType } from './types';

/** Tonnage in grams: barbell (with bar) and stack load × reps, one dumbbell × reps; body weight never counts. */
export function tonnageG(sets: { loadType: LoadType; barG: number; loadG: number | null; reps: number | null }[]): number {
  let g = 0;
  for (const s of sets) {
    if (s.loadG === null || s.reps === null) continue;
    if (s.loadType === 'barbell') g += (s.loadG + s.barG) * s.reps;
    else if (s.loadType === 'stack' || s.loadType === 'dumbbell') g += s.loadG * s.reps;
  }
  return g;
}

/** "1 maluch", "3 maluchy", "12 maluchów", "22 maluchy". */
export function plural(n: number, o: { one: string; few: string; many: string }) {
  const tens = n % 100;
  const form = n === 1 ? o.one : n % 10 >= 2 && n % 10 <= 4 && (tens < 12 || tens > 14) ? o.few : o.many;
  return `${n} ${form}`;
}

/** Picks an object that fits the tonnage 2 to 30 times; `seed` varies the pick between workouts. null below 7 kg. */
export function funComparison(kg: number, seed: number): string | null {
  const fits = FUN_OBJECTS.map((o) => ({ o, n: Math.round(kg / o.kg) })).filter((x) => x.n >= 2 && x.n <= 30);
  if (!fits.length) return null;
  const { o, n } = fits[Math.abs(seed) % fits.length];
  return plural(n, o);
}

/** Small stable number from an id, to vary picks per workout without randomness at render. */
export function seedOf(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return h;
}
