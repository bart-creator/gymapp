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
