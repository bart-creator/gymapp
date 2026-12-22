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

## Faza 2

- **`PRODUCT.md` spisany ze specyfikacji**, bez wywiadu `impeccable init`: `GYM_APP.md` odpowiada na wszystkie jego pytania.
- **Kierunek wizualny przypięty przez rozdział 11**, więc bez losowania wariantów i strony wyboru impeccable. Ciepła ciemność (`#1B1815`), kreda (`#F3EEE7`), Przemek `#FF8A2A`, Bartek `#4EA8FF`. Kontrast tekstu ≥ 5:1 wszędzie.
- **Barlow / Barlow Condensed zamiast San Francisco**, wbrew zasadom iOS w impeccable, bo tak każe specyfikacja.
- **Zakładki z `expo-router/js-tabs` z pełnym tłem**, nie `NativeTabs`: na iOS 26 natywny pasek jest „szklany”, a szkło jest zakazane.
- **Timer rysuje każdą cyfrę w komórce stałej szerokości**, więc cyfry nie skaczą niezależnie od tego, czy krój ma cyfry tabelaryczne.
- **Animacje pobrane już w fazie 2** (`npm run assets:fetch`), bo potrzebuje ich ekran serii. Ustawienia mają już podpis CC BY 4.0. Pliki nie są modyfikowane. `assets:check` podepnę pod build EAS w fazie 7.
- **Faza 2 zawiera już szkielet treningu**: zapis w SQLite, menu „⋯” bez zmiany kolejności, ekran nie gaśnie. Brakuje sygnałów, powiadomień, zmiany kolejności, timera rozgrzewki i podsumowania (faza 3).
- **Koło:** przed zakręceniem można wrócić. Po wylosowaniu powrót gestem też działa, a trening rusza dopiero po „Zaczynamy”.
- **Ikona i ekran startowy z szablonu Expo zostają**: użytkownik uznał podstawowe za wystarczające (2026-12-22).
- **Animacje ćwiczeń kręcą się bez przerwy**, decyzja użytkownika (2026-12-22). Przy „Ogranicz ruch” stoją, z przyciskiem odtwarzania.
- **Bramki fazy 2:** antislop (`anti-slop/audit-001-2026-12-22.md`) i krytyka impeccable (`.impeccable/critique/phase-2-2026-12-22.md`, 29/40) przeprowadzone na kodzie. Zrzutów z symulatora nie da się zrobić na Windowsie, więc wygląd ocenia użytkownik w Expo Go (`npm run go`).

## Faza 3

- **Sygnały:** pierwszy próg to średnie stuknięcie (`impactAsync Medium`), drugi to mocniejsze ostrzeżenie (`notificationAsync Warning`). Do tego jedno mignięcie w kolorze osoby. Bez dźwięku. Sygnał dostaje tylko osoba, która ćwiczy następna, i tylko gdy nikt nie robi serii.
- **Powiadomienia przy zablokowanym ekranie** są planowane od nowa po każdej zmianie stanu (`pendingSignals`), więc start serii, pominięcie i zakończenie same je anulują. Przy otwartej apce powiadomienia nie wyświetlają się, bo sygnałem jest wibracja.
- **Dźwięk powiadomienia: domyślny systemowy.** Test cichego pliku `.wav` z rozdziału 6.4 wymaga development buildu, bo Expo Go nie obsługuje własnych dźwięków. Czy powiadomienie wibruje przy wyciszonym telefonie, nie zostało sprawdzone na sprzęcie. Do zrobienia w fazie 7.
- **Zgoda na powiadomienia:** pytanie przy pierwszym wejściu w trening, z jednym zdaniem wyjaśnienia. Odmowa niczego nie blokuje.
- **„Zaliczyć ten trening?” pada osobno dla każdej osoby**, która nie zrobiła minimum serii w każdym niepominiętym ćwiczeniu. Kto zrobił wszystko, zalicza automatycznie. „Anuluj” wraca do treningu.
- **Seria i stan zapisują się w jednej transakcji** (`withTransactionAsync`), tak samo cofnięcie. Ubicie apki nie zdubluje ani nie zgubi serii.
- **Zmiana kolejności w trakcie treningu działa przyciskami w górę i w dół.** Przeciąganie jest w planie zakładki Ćwiczenia (faza 4).
- **Timer 60 s na rozgrzewce żyje tylko na ekranie**, poza zapisanym stanem: po ubiciu apki się nie odtwarza.
- **Typowane trasy Expo Router wyłączone.** Generowany plik `.expo/types` zmieniał się zależnie od tego, kto ostatnio uruchomił serwer, przez co typecheck raz przechodził, a raz nie. Powrót z treningu na „Dziś” przez `router.dismissAll()`.
- **Scenariusze Maestro z rozdziału 3 nie powstały.** Nie da się ich uruchomić na tej maszynie (brak symulatora iOS). Całe przejście treningu sprawdzają testy logiki i bazy.

## Faza 4

- **Kolory osób przyciemnione do `#EC7A1F` (Przemek) i `#4598EC` (Bartek)** w całej apce. Walidator palety ze skilla `dataviz` wymaga pasma jasności 0,48–0,70 na ciemnym tle i teraz wszystkie testy przechodzą. Ciemny tekst na tych kolorach ma kontrast 6,2:1 i 5,85:1.
- **Przeciąganie kolejności: `react-native-reorderable-list` 0.18.3** (sam JS, w Expo Go działa). Korzysta ze starszego API `Gesture` w Gesture Handler 3, więc trzeba to sprawdzić na iPhonie. Root layout dostał wymagany `GestureHandlerRootView`.
- **Zmiana kolejności w planie numeruje pozycje od nowa (1, 2, 3…).** Etykiety trenera „1a/1b” znikają, bo po przestawieniu przestają cokolwiek znaczyć.
- **Nowe ćwiczenie w planie dostaje domyślnie 3 × 8–12 i przerwę 90–120 s.** Wszystko da się zmienić.
- **Typ obciążenia, krok, gryf, miara i własny film należą do ćwiczenia**, więc obowiązują w obu dniach. Serie, powtórzenia, przerwy, rozgrzewka i „na stronę” należą do pozycji w planie danego dnia.
- **Własne zdjęcia i filmy są kopiowane do katalogu dokumentów apki** (`expo-file-system`), z limitem 20 MB. Wysyłka do Supabase Storage przyjdzie w fazie 5. Filmy są wyciszone i grają razem z muzyką (`audioMixingMode: 'mixWithOthers'`).
- **Wykresy rysowane w `react-native-svg`** według skilla `dataviz`: jedna oś, legenda z imionami tekstem dla dwóch serii, odczyt wartości po dotknięciu.
- **Wspólny wykres %:** po każdym treningu średnia zmian względem pierwszego wyniku, liczona z tego, co było wtedy wiadomo (`progressSeries`).
- **Masa ciała wpisywana w Ustawieniach.** Do treningu liczy się ostatni pomiar sprzed jego daty.

## Faza 6

- **SheetJS 0.20.3 z oficjalnego CDN** (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`). Paczka `xlsx` w npm (0.18.5) jest przestarzała. Plik zapisuje `expo-file-system`, a udostępnia `expo-sharing`. Test zapisuje plik `.xlsx` i czyta go z powrotem.
- **Arkusz trenera:** komórka tygodnia zawiera serie robocze, na przykład „40×6, 42,5×5 (C)”, „wsp. 30×8” albo „12, 10, 9”. Pusta seria to „?”, rozgrzewka 1a–1d to „✓”. Wiersze idą według aktualnego planu, a ćwiczenia usunięte z planu, które były robione w cyklu, są dopisane na końcu dnia. Przy powtórzonym dniu i tygodniu liczy się ostatni trening.
- **Odhaczenia rozgrzewki zapisują się przy końcu treningu jako serie rozgrzewkowe**, w tej samej transakcji co zakończenie. Wcześniej ginęły razem ze stanem.
- **Duch** to ta sama seria z ostatniego treningu. Nie pojawia się, gdy tamta seria była „ciężko”. Na ekranie przerwy znika z animacją, gdy wynik ją wyrówna albo pobije. Przy wspomaganiu wygrywa mniejsze wspomaganie.
- **Tonaż:** sztanga liczona z gryfem, wyciąg z liczby ze stosu, hantle jako waga jednego hantla, każde razy powtórzenia. Ćwiczenia z masą ciała i wspomaganiem się nie liczą. Rozgrzewkowe serie z ciężarem się liczą. Porównanie wybiera obiekt, który mieści się 2–30 razy, różny dla różnych treningów. 19 obiektów ma wagi ze źródłami podanymi w `fun-objects.ts`. Obiekty bez źródła (skrzynka piwa, butla gazowa, lodówka, autobus) odpadły.
- **Teksty na przerwach:** 30 linijek, każda najwyżej raz na trening. Po wyczerpaniu kolejne przerwy są bez tekstu.
- **Konfetti przy rekordzie** odpala raz na ćwiczenie i osobę w treningu, gdy wpisana seria robocza bije wszystkie wcześniejsze wyniki. Remis i pierwszy raz się nie liczą.

## Faza 5 (przygotowanie bez projektu Supabase)

- **Schemat serwera:** `supabase/migrations/20261222000000_init.sql`. Te same nazwy kolumn co w telefonie. Bez `state_json`, bo trwający trening nie wychodzi z telefonu. `server_rev` nadaje trigger z jednej sekwencji. Przy konflikcie ten sam trigger odrzuca zapis ze starszym `client_updated_at`, więc ponowiona wysyłka niczego nie zmienia. Usuwanie jest tylko miękkie (`deleted_at`) i nie ma polityki DELETE.
- **RLS:** każda tabela jest dostępna tylko dla członków gospodarstwa (`is_member`). Tabele kodów i prób parowania nie mają żadnych polityk, korzystają z nich wyłącznie funkcje `security definer`.
- **Parowanie:** kod ma 8 znaków bez łatwych do pomylenia (0/O, 1/I/L), jest ważny 10 minut i działa raz. Wolno 10 nieudanych prób na godzinę na konto. Zły kod zwraca `null` zamiast błędu, bo błąd wycofałby zapisaną próbę i limit by nie działał. Ten błąd wykrył test.
- **Storage:** prywatny bucket `exercise-media` z limitem 20 MB, ścieżki `<household>/<plik>`, dostęp tylko dla członków. W bazie zapisywane jest `storage:<ścieżka>`, a drugi telefon pobiera plik raz i trzyma go lokalnie.
- **Testy serwera na PGlite** (Postgres w WebAssembly) z zaślepkami `auth.uid()` i `storage`, bo Docker nie był uruchomiony. PGlite wymaga flagi `--experimental-vm-modules`, dlatego `npm test` uruchamia Jesta przez `node`.
- **Kolejka wysyłki:** lokalne triggery SQLite czyszczą `server_rev` przy każdej zmianie wiersza, więc „brudny” wiersz to `server_rev IS NULL`. Wiersze trwającego treningu wypadają z kolejki, dopóki nie ma `finished_at`. Po potwierdzeniu serwera wiersz dostaje jego `server_rev` (albo 0, gdy serwer miał nowszą wersję, którą sprowadzi pobieranie).
- **Drugi telefon przy parowaniu przejmuje dane gospodarstwa w miejsce własnych danych startowych.** Najpierw wszystko się pobiera, potem w jednej transakcji następuje podmiana. Wymaga to braku trwającego treningu, a apka ostrzega i sugeruje kopię.
- **Nazwy kolumn z odebranych wierszy przechodzą przez białą listę** z `PRAGMA table_info`. Dotyczy to zarówno serwera, jak i kopii JSON z pliku.
- **Kopia JSON** obejmuje wszystkie synchronizowane tabele. Przy wczytaniu dane telefonu są zastępowane, a wiersze oznaczane jako niewysłane, żeby trafiły do gospodarstwa.
- **Sesja Supabase:** `localStorage` z `expo-sqlite`, odświeżanie tokenu tylko przy aktywnej apce, logowanie anonimowe. Konfiguracja przez `EXPO_PUBLIC_SUPABASE_URL` i `EXPO_PUBLIC_SUPABASE_KEY` w `.env.local`. Bez nich synchronizacja jest wyłączona, a apka działa normalnie.
- **Synchronizacja uruchamia się** przy otwarciu apki, po powrocie apki na ekran, po odzyskaniu sieci (`expo-network`), po zakończeniu treningu i ręcznie. Przy błędzie pokazuje spokojne „Synchronizacja czeka”.
- **Domyślny profil telefonu** (Razem, Przemek albo Bartek) jest zapisany lokalnie w `sync_meta` i nie jest synchronizowany.
- **Do zrobienia po otrzymaniu kluczy:** uruchomić migrację w projekcie, sprawdzić logowanie anonimowe, parowanie i RLS na żywym projekcie na dwóch telefonach.
- **Sprawdzone na żywym projekcie (2026-12-22):** logowanie anonimowe, tworzenie gospodarstwa, kod parowania, dołączenie drugiego konta, zły kod, obce konto bez odczytu i zapisu (RLS, `42501`), dostęp do bucketu, upsert z `server_rev`, ponowienie, odrzucenie starszego zapisu i pobieranie. W projekcie zostały konta i gospodarstwa testowe.
- **Supabase wymaga włączenia obu przełączników:** „Allow new users to sign up” i „Allow anonymous sign-ins”.
- **`pgcrypto` w Supabase leży w schemacie `extensions`.** Kod parowania losuje się teraz z `gen_random_uuid()`, bez rozszerzenia (migracja `20261222000001`). Serwer testowy odtwarza ten układ.

## Faza 7

- **Live Activity i Dynamic Island zrobione na życzenie użytkownika** (w pliku to v2). Użyty `expo-widgets` 58.0.34 i komponenty `@expo/ui/swift-ui`. Odliczanie robi sam system (`Text timerInterval`), więc apka nie musi działać w tle. Licznik pokazuje czas do „Czas na serię”, a podpis podaje „Możesz zaczynać od HH:MM”. Aktywność startuje i aktualizuje się razem z powiadomieniami, a kończy przy starcie serii i przy końcu treningu. Kolor tekstu zależy od jasnego lub ciemnego trybu ekranu blokady.
- **W Expo Go nie ma modułu `ExpoWidgets`.** Komponent ładuje się tylko wtedy, gdy moduł natywny istnieje (`requireOptionalNativeModule`). W Expo Go Live Activity jest po prostu pominięta.
- **`NSSupportsLiveActivities` dopisany jawnie w `app.json`.** Dokumentacja nie mówi, czy plugin dodaje go sam.
- **Docelowy identyfikator apki: `pl.przemekbartek.silownia`**, App Group: `group.pl.przemekbartek.silownia`. Trzeba go ustalić przed pierwszym buildem, bo potem rejestruje się go w Apple.
- **Prebuild iOS nie działa na Windowsie.** Projekt Xcode i rozszerzenie widgetu powstaną dopiero na serwerze EAS. Live Activity nie została więc jeszcze zbudowana ani sprawdzona na telefonie.
- **`eas.json`:** profil `preview` (dystrybucja wewnętrzna, ad hoc, numer buildu podbijany zdalnie) i `development` (dev client). Adres i klucz publishable Supabase są wpisane w `eas.json`, bo `.env.local` nie jedzie na serwer EAS, a ten klucz jest z założenia publiczny. Klucz `service_role` nigdzie nie trafia.
- **Build nie przejdzie bez wszystkich 23 animacji:** `eas-build-pre-install` uruchamia `npm run assets:check` (rozdział 12).

## Audyt logiki (2026-12-22)

- **Transakcje idą przez jedną kolejkę** (`src/db/queue.ts`). Apka ma jedno połączenie z SQLite, a `withTransactionAsync` nie jest wyłączna, więc synchronizacja w tle mogła zablokować zapis „Zrobione”. Zapisy z ekranu treningu też idą przez kolejkę. Gdy zapis serii się nie uda, apka to mówi.
- **Nowy cykl jest wspólny.** Gdy obaj skończą 8 tygodni, „Start” zmienia się w „Zacznij cykl N”. Gdy skończył jeden, można zacząć wcześniej po potwierdzeniu. Identyfikator cyklu wynika z poprzedniego (`<uuid>:<numer>`), więc dwa telefony offline utworzą ten sam cykl.
- **Treningi po 8. tygodniu** (jeden czeka na drugiego) dostają w arkuszu trenera dodatkowe kolumny.
- **Wczytanie kopii nadaje nowe identyfikatory i odłącza telefon**, chyba że jest sparowany w tym samym gospodarstwie. Serwer nie przyjmuje identyfikatorów należących do obcego gospodarstwa.
- **Kod parowania można wpisać także na już sparowanym telefonie.** Konto może wtedy należeć do kilku gospodarstw, więc pobieranie filtruje po bieżącym.
- **Ćwiczenie z niewysłanym filmem czeka w kolejce**, a treningi idą bez niego. Do tego czasu drugi telefon nie pokazuje serii tego ćwiczenia.
- **Własne filmy zapisywane są jako `local:<plik>`**, bez pełnej ścieżki. Starsze wpisy `file:///…` nadal działają.
- **Ciężar serii roboczej podpowiadają tylko serie robocze**, a rozgrzewkowej tylko rozgrzewkowe.
- **„Robisz trzecią?” pyta każdą osobę, która jeszcze nie odpowiedziała**, na każdej przerwie tego ćwiczenia.
- **Cofnięcie usuwa tylko serię.** Pominięcia, kolejność i zakończenie jednej osoby zostają.
- **Trening bez ani jednej serii nie zalicza się sam**, apka pyta.
- **Seria bez kilogramów liczy się jako nieuzupełniona**, poza masą ciała i gumą.
- **Wynik partnera można wpisać na ekranie serii** (przycisk „Wpisz wynik” przy imieniu partnera).
- **Zmiana „zaliczony” w historii numeruje od nowa tygodnie** tej osoby dla tego dnia w cyklu.
- **Migracja `20261222000002`** (ponowna wysyłka filmu) uruchomiona w projekcie Supabase 2026-12-22 przez edytor SQL. Samej ponownej wysyłki filmu z telefonu jeszcze nie sprawdzono.

## Czytelność treningu dla nowej osoby (2026-12-22)

- **Każdy ekran treningu odpowiada po kolei: kto, co teraz, ile, co dotknąć.** Kierunek wyglądu (kolory, kroje, tablica wyników) bez zmian.
- **Duży przycisk ma podpis, kiedy go dotknąć** („Dotknij po ostatnim powtórzeniu”), bo samo „Zrobione” nie mówi, czy chodzi o serię, czy o ćwiczenie.
- **Na przerwie widać następną serię z ciężarem**, żeby zdążyć założyć talerze. Podpowiedź czyta się jeszcze raz przy „Zaczynam”, gdyby wynik poprawiono w trakcie przerwy.
- **Zegar drugiej osoby stoi przy jej wyniku**, mniejszy i szary. Na ekranie jest jeden duży zegar: tej osoby, która zaczyna.
- **Zamiast „?” przy nieznanym ciężarze jest „Dobierz ciężar”.** Sposób liczenia ciężaru („talerze łącznie, bez gryfu”) stoi pod samą liczbą.
- **Menu „⋯” ma słowo „Opcje”**, a obok widać „Ćwiczenie 2 z 7”. Pominięte ćwiczenia się nie liczą.
- **Zrobione ćwiczenie rozgrzewki zwija rysunek**, więc następne samo wchodzi na ekran.
