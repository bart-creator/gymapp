export const PRZEMEK_WIN_PROBABILITY = 0.98;

export type Starter = 'przemek' | 'bartek';

/** Decided before the wheel animation; the wheel then lands anywhere in the winner's half. */
export function pickStarter(random: () => number): Starter {
  return random() < PRZEMEK_WIN_PROBABILITY ? 'przemek' : 'bartek';
}
