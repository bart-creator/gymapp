# Decyzje

Rozstrzygnięcia spraw, których `GYM_APP.md` nie przesądza, i odstępstwa wymuszone przez środowisko.

## Faza 0

- **Expo SDK 58.1.4** (`latest` w npm, 2026-12-22). SDK 59 ma tag `next` i nie jest używane.
- **Ekrany w `app/` w katalogu głównym**, jak w rozdziale 3. Skill `expo-project-structure` proponuje `src/app/`, ale plik wygrywa. Alias `@/*` wskazuje na `src/*`.
- **Szablon:** `create-expo-app --template default@sdk-58` bez przykładowych ekranów i komponentów. Usunięte `expo-glass-effect` (szkło jest zakazane w rozdziale 11), `react-native-web` i `expo-web-browser` (tylko iPhone). `react-dom` zostaje, bo wymaga go `@expo/ui`.
- **`app.json`:** tylko iOS, bez iPada, ciemny motyw. Tymczasowy bundle ID `com.gymapp.family`, do zmiany przed pierwszym buildem EAS.
- **Lint:** `eslint .` z `eslint-config-expo`, z pominięciem folderów skilli (`.claude`, `.agents`, `.codex`). Testy: `jest-expo`, `--passWithNoTests` do czasu fazy 1.
- **antislop w trybie „after”**: tabela w rozdziale 1 każe go uruchamiać na końcu każdej fazy z UI.
- **`.claude/settings.local.json` i `.codex/` poza repo**: to lokalne hooki impeccable, ustawiane przez `npx impeccable install`.
- **Brak symulatora iOS.** Prace idą na Windowsie, bez Xcode. Zamiast uruchomienia na symulatorze sprawdzono: paczka JS dla iOS buduje się (`npx expo export --platform ios`), `expo-doctor` 20/20. Uruchomienie na symulatorze wymaga Maca albo symulatora w chmurze EAS (skill `eas-simulator`, logowanie do EAS robi użytkownik). Dotyczy też scenariuszy Maestro z rozdziału 3.

## Faza 1

- **Drizzle 0.45.4** ze sterownikiem `expo-sqlite`. Migracje generuje `npx drizzle-kit generate` do `src/db/migrations/`. Pliki `.sql` trafiają do paczki przez `babel-plugin-inline-import` i `metro.config.js`. Testy bazy biegną na wbudowanym w Node `node:sqlite` przez sterownik `sqlite-proxy`, z tymi samymi migracjami.
- **Stan treningu to jeden obiekt JSON** (`workouts.state_json`), zapisywany po każdym zdarzeniu. Powrót po ubiciu apki to odczyt tego pola. Przerwy trzymają znaczniki czasu, nie liczniki. Serie idą osobno do `set_logs` w chwili „Zrobione”.
- **Brak odpowiedzi na „Robisz trzecią?” liczy się jak „tak”.** Pytanie wraca, dopóki ktoś nie odpowie, a „nie” kończy serie tej osoby.
- **Każde ćwiczenie zaczyna osoba wylosowana przez koło** (o ile ma serie). W obrębie ćwiczenia osoby się przeplatają.
- **Cofnięcie serii działa na jeden poziom** („cofnięcie ostatniej serii”). Seria jest usuwana miękko (`deleted_at`), żeby usunięcie się zsynchronizowało.
- **Pozycje „tylko odhaczanie” (1a–1d) to wspólna lista rozgrzewkowa** przed pętlą serii, maksymalnie 2 odhaczenia na pozycję.
- **Statystyki:** szacowany maks tylko dla 1–15 powtórzeń. Wspomagane liczone przez masę ciała tylko wtedy, gdy masa jest znana dla każdego treningu, inaczej samo wspomaganie. Serie z masą ciała i dodatkowym ciężarem nie wchodzą do rekordu powtórzeń. Postęp ćwiczenia = ostatni wynik względem pierwszego.
- **„Razem” proponuje dzień osoby z mniejszą liczbą zaliczonych treningów**, a przy remisie osoby pierwszej na liście.
- **`households`, `household_members` i `pairing_codes` powstaną tylko w Supabase** (faza 5). Lokalnie każda tabela ma `household_id`, na razie puste.
- **TypeScript 6** domyślnie nie ładuje `@types`, więc `tsconfig.json` wskazuje `jest` i `node`.
- **Expo Go:** apka uruchamia się w Expo Go na iPhonie. Plik wymaga development buildu, ale dopóki wszystkie moduły są w Expo Go, to najszybszy podgląd bez Maca.
