// Exercise animations: Open Exercises Dataset, Laurent Wu, CC BY 4.0.
// Usage: node scripts/assets.mjs fetch | check
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const COMMIT = '02e4fd1a676455a4a7624d8d2d96cb8e2fd59e70';
const BASE = `https://raw.githubusercontent.com/laurentwu/open-exercises-dataset/${COMMIT}/media`;
const OUT = join(import.meta.dirname, '..', 'assets', 'exercises');

/** slug in the app → file id in the dataset (GYM_APP.md, chapter 12). */
const SOURCES = {
  'bird-dog': 'bird-dog',
  'stability-ball-plank': 'stability-ball-plank',
  'monster-walk': 'band-monster-walk',
  'prone-w-raise': 'prone-y-t-w-raise',
  deadlift: 'barbell-deadlift',
  'back-squat': 'barbell-back-squat',
  'incline-bench-press': 'barbell-incline-bench-press',
  'one-arm-row': 'dumbbell-single-arm-row',
  'dumbbell-shoulder-press': 'dumbbell-seated-shoulder-press',
  'back-extension': 'back-extension',
  'cable-french-press': 'cable-lying-triceps-extension',
  'dead-bug': 'dead-bug',
  'pallof-press': 'band-pallof-press',
  'bulgarian-split-squat': 'dumbbell-bulgarian-split-squat',
  'hip-thrust': 'barbell-hip-thrust',
  'assisted-pull-up': 'assisted-pull-up',
  dips: 'chest-dip',
  'cable-lateral-raise': 'cable-lateral-raise',
  'dumbbell-front-raise': 'dumbbell-front-raise',
  'rear-delt-raise': 'dumbbell-incline-reverse-fly',
  'chest-fly': 'pec-deck-fly',
  'hammer-curl': 'dumbbell-hammer-curl',
  'ab-wheel': 'ab-wheel-rollout',
};

const missing = () => Object.keys(SOURCES).filter((slug) => !existsSync(join(OUT, `${slug}.webp`)));

const mode = process.argv[2];
if (mode === 'fetch') {
  mkdirSync(OUT, { recursive: true });
  for (const slug of missing()) {
    const url = `${BASE}/${SOURCES[slug]}.webp`;
    const res = await fetch(url);
    if (!res.ok) {
      console.error(`FAILED ${slug}: ${res.status} ${url}`);
      continue;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (new TextDecoder().decode(bytes.subarray(8, 12)) !== 'WEBP') {
      console.error(`FAILED ${slug}: not a WebP file`);
      continue;
    }
    writeFileSync(join(OUT, `${slug}.webp`), bytes);
    console.log(`ok ${slug} (${Math.round(bytes.byteLength / 1024)} KB)`);
  }
}
const left = missing();
if (left.length) {
  console.error(`Missing ${left.length} of ${Object.keys(SOURCES).length} animations: ${left.join(', ')}`);
  process.exit(1);
}
console.log(`All ${Object.keys(SOURCES).length} animations present.`);
