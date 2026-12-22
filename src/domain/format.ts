/** 42500 g → "42,5". Weights are stored as integer grams. */
export function formatKg(grams: number): string {
  return (Math.round(grams / 100) / 10).toString().replace('.', ',');
}

/** "42,5" or "42.5" → 42500; null for anything that is not a number. */
export function parseKg(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) : null;
}
