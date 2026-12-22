# Gym app

The spec is `GYM_APP.md`. Read it first; it wins over skills and habits. Record every decision it leaves open in `DECISIONS.md`.

Expo SDK 58. Check versioned docs (`https://docs.expo.dev/versions/v58.0.0/`), never memory. UI text in Polish; code, names and commits in English.

## Commands

```bash
npx expo install <pkg>   # always, instead of npm install <pkg>
npm run typecheck
npm run lint
npm test
npx expo export --platform ios   # bundle check (no iOS simulator on this Windows machine)
npx expo-doctor
```

A phase is done only when typecheck, lint and tests pass.
