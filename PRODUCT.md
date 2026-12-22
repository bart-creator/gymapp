# Product

<!-- impeccable:product-schema 1 -->

Source: every fact below comes from `GYM_APP.md` (the binding spec); no separate interview was held.

## Platform

ios

## Users

Two people, Przemek (father) and Bartek (son), both beginners, training together at a gym under a coach. They use one iPhone each, mostly lying on a bench or standing at a rack between sets: sweaty hands, phone on the floor or a bench, glanced at from about two metres.

## Product Purpose

Walks them through a workout: which exercise, whose set, how long to rest. Logs each set as it happens, keeps history, and shows strength progress. Success: a whole workout done without thinking about the app, a set logged in at most three taps when the weight did not change.

## Positioning

Built for exactly two people sharing equipment and alternating sets, with the coach's 8-week, two-day plan and a family sense of humour (a rigged wheel of fortune, a ghost of last week's result, tonnage as "maluchy").

## Operating Context

Gym floor, often offline (airplane mode must work), music playing from the phone. Coach's plan lives in a spreadsheet; results go back to the coach as .xlsx. Rest timers run while the screen is on and keep working when the phone is locked.

## Capabilities and Constraints

- Modes: "Razem", "Przemek", "Bartek". Wheel picks who starts in "Razem".
- Set → rest → set loop with a separate rest timer per person; two rest thresholds ("Możesz zaczynać", "Czas na serię").
- Exercise animations from Open Exercises Dataset (CC BY 4.0), white background, offline.
- Weights: barbell = plates only, without the bar; dumbbell = one dumbbell; assisted = less is harder.
- UI text only in Polish. Out of scope: Android, iPad, accounts, payments, App Store.

## Brand Commitments

- Guiding idea: training log and iron. Punch card with stamps, plates, scoreboard.
- Przemek is orange, Bartek is blue. Colour means only the person and always comes with the name.
- Dry father-and-son humour; no jokes about looks, weight or weakness; no motivational slogans.

## Evidence on Hand

- Plan: `GYM_APP.md` chapter 4 (seeded in `src/db/seed-data.ts`).
- Animations: 23 `.webp` files to fetch into `assets/exercises/` (not yet fetched).
- No logo, no photos, no testimonials. Do not invent any.

## Product Principles

1. Readable from two metres, usable with a sweaty thumb.
2. The app keeps the order and the clock; the people only lift.
3. Never lose a set: write immediately, resume exactly where they were.
4. Encourage technique, never failure or max testing.
5. Humour is quiet and occasional, never in the way.

## Accessibility & Inclusion

Large system text and VoiceOver must work. Reduce Motion shortens animations and turns off confetti. Primary button ≥ 72 pt high, other targets ≥ 48 pt.
