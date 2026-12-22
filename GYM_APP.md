# GYM APP: specyfikacja dla Claude Code

Aplikacja na iPhone'a, która prowadzi dwie osoby (Przemek i Bartek) przez trening na siłowni: pokazuje kolejne ćwiczenia, serie i przerwy, zapisuje wyniki i liczy postęp siły.

## 0. Jak masz pracować

1. Przeczytaj cały plik przed napisaniem kodu.
2. Pracuj fazami z rozdziału 15. Faza jest skończona dopiero, gdy spełnia swoje kryteria i przechodzą `typecheck`, `lint` i testy.
3. Zatrzymaj się i poczekaj na użytkownika tylko w dwóch miejscach: po fazie 0 (restart sesji, żeby wczytały się skille) i po fazie 2 (akceptacja wyglądu).
4. Gdy skill albo Twój nawyk kłóci się z tym plikiem, wygrywa ten plik.
5. Czego tu nie ma, rozstrzygaj najprostszym wariantem i dopisz do `DECISIONS.md`. Nie dodawaj funkcji spoza zakresu.
6. Nie zgaduj API bibliotek. Sprawdzaj dokumentację dla zainstalowanej wersji Expo.
7. Interfejs wyłącznie po polsku. Kod, nazwy i commity po angielsku.

## 1. Skille: instalacja przed kodem

Przed użyciem przeczytaj zawartość każdego `SKILL.md`. To kod i instrukcje od osób trzecich. Jeśli któraś komenda nie działa, sprawdź README danego repozytorium.

```bash
# oficjalne skille Expo (React Native, animacje, router, EAS)
claude plugin install expo@claude-plugins-official

# projektowanie i krytyka interfejsu
npx impeccable install

# filtr na generyczny wygląd AI
npx -y skills add miqdadbadjuber/anti-slop --skill antislop -y

# bazowy skill projektowy Anthropic
npx -y skills add https://github.com/anthropics/skills --skill frontend-design -a claude-code -y
```

Po instalacji poproś użytkownika o restart sesji Claude Code.

| Kiedy | Czego użyć |
|---|---|
| Start projektu | `expo-overview`, `expo-project-structure`, `expo-router` |
| Kierunek wizualny (faza 2) | `/impeccable init`, `frontend-design`, `expo-design-system` |
| Koło, timer, przejścia, wibracje | `expo-animation` |
| Build na telefony | `expo-dev-client` |
| Na końcu każdej fazy z UI | `antislop`, potem `/impeccable critique` |
| Przed wydaniem (faza 7) | `/impeccable audit`, `/impeccable polish`, `antislop` |

Część tych skilli powstała z myślą o stronach www. Bierz z nich zasady (hierarchia, typografia, rytm, stany), a nie CSS, hover czy układy landing page.

## 2. Zakres

**v1**
- Trening „Razem”, „Przemek” albo „Bartek”
- Koło fortuny wybierające, kto zaczyna
- Prowadzenie przez serie i przerwy z osobnym timerem dla każdego
- Animacje ćwiczeń działające offline
- Zapis wyników na bieżąco, historia, poprawki po treningu
- Statystyki siły i wspólny wykres postępu w procentach
- Zakładka „Ćwiczenia” z prostym edytorem planu
- Synchronizacja dwóch telefonów po treningu
- Eksport wyników dla trenera do `.xlsx`

**v2 (nie buduj teraz, ale nie zamykaj drogi)**
- Licznik na ekranie blokady i w Dynamic Island
- Podpowiedzi ciężaru
- Rozbudowany edytor: kilka planów, tworzenie planu od zera

**Poza zakresem:** Android, iPad, rejestracja użytkowników, płatności, konto trenera, podgląd treningu na żywo na drugim telefonie, App Store.

## 3. Stack

- Najnowsze **stabilne** Expo SDK (w grudniu 2026: 58; SDK 59 jest w becie, nie używaj jej), TypeScript `strict`, Expo Router
- Development build, nie Expo Go
- `expo-sqlite` jako jedyne źródło prawdy dla interfejsu, z migracjami (Drizzle, jeśli wspiera tę wersję)
- Supabase: Postgres, Auth (logowanie anonimowe), Storage
- Reanimated i Gesture Handler, `expo-haptics`, `expo-keep-awake`, `expo-notifications`, `expo-image`
- Zustand tylko na stan ulotny interfejsu. Stan treningu żyje w SQLite.
- Testy logiki: Jest. Scenariusze na symulatorze: Maestro.

Logika treningu, statystyk i tygodni to czyste funkcje w `src/domain/`, bez importów z React Native, Expo i Supabase.

```text
app/                 ekrany (Expo Router)
src/domain/          maszyna stanów treningu, statystyki, tygodnie, koło
src/db/              schemat, migracje, repozytoria, dane startowe
src/sync/            kolejka wysyłki, pobieranie, parowanie
src/ui/              tokeny, komponenty
src/export/          generowanie xlsx
assets/exercises/    animacje
supabase/migrations/ SQL i polityki RLS
```

## 4. Plan treningowy: dane startowe

Cykl trwa 8 tygodni, w każdym Dzień 1 (trudniejszy) i Dzień 2. Obaj robią te same ćwiczenia, każdy ma własne ciężary i wyniki.

Pozycje z „+” w arkuszu trenera są rozbite na osobne ćwiczenia i wykonywane **po kolei**: najpierw wszystkie serie pierwszego, potem drugiego. To nie są superserie.

Typy obciążenia: `barbell`, `dumbbell`, `stack` (wyciąg lub maszyna), `assisted` (wspomaganie), `bodyweight`, `band`.

### Dzień 1

| Poz. | slug | Nazwa | Rozgrzewkowe | Robocze | Powt. | Przerwa (s) | Typ |
|---|---|---|---|---|---|---|---|
| 1a | `bird-dog` | Bird dog | – | 2 | 10–12 | 60 | bodyweight, tylko odhaczanie |
| 1b | `stability-ball-plank` | Deska na piłce | – | 2 | 10–12 | 60 | bodyweight, tylko odhaczanie |
| 1c | `monster-walk` | Monster walk | – | 2 | 10–12 | 60 | band, tylko odhaczanie |
| 1d | `prone-w-raise` | Prone W-raise | – | 2 | 10–12 | 60 | bodyweight, tylko odhaczanie |
| 2 | `deadlift` | Martwy ciąg klasyczny | 1 × 5 | 3 | 5–6 | 120–180 | barbell |
| 3 | `back-squat` | Przysiad ze sztangą | 1 × 5 | 3 | 5–7 | 120–180 | barbell |
| 4 | `incline-bench-press` | Wyciskanie na skosie dodatnim (sztanga) | – | 3 | 6–8 | 120 | barbell |
| 5 | `one-arm-row` | Wiosłowanie jednorącz z podparciem na ławce | – | 3 | 8–10 na stronę | 90–120 | dumbbell |
| 6 | `dumbbell-shoulder-press` | Wyciskanie barków hantlami | – | 3 | 8–10 | 90–120 | dumbbell |
| 7 | `back-extension` | Wyprosty tułowia na ławce rzymskiej | – | 3 | 10–12 | 90 | bodyweight |
| 8 | `cable-french-press` | Wyciskanie francuskie na wyciągu dolnym ze sznurem | – | 2–3 | 10–12 | 60–90 | stack |

### Dzień 2

| Poz. | slug | Nazwa | Rozgrzewkowe | Robocze | Powt. | Przerwa (s) | Typ |
|---|---|---|---|---|---|---|---|
| 1a | `dead-bug` | Martwy robak | – | 2 | 10–12 | 60 | bodyweight, tylko odhaczanie |
| 1b | `pallof-press` | Pallof press | – | 2 | 10–12 | 60 | band, tylko odhaczanie |
| 1c | `prone-w-raise` | Prone W-raise | – | 2 | 10–12 | 60 | bodyweight, tylko odhaczanie |
| 2 | `bulgarian-split-squat` | Przysiady bułgarskie | – | 3 | 8–10 na stronę | 90–120 | dumbbell |
| 3 | `hip-thrust` | Hip thrust | – | 3 | 10–12 | 90–120 | barbell |
| 4 | `assisted-pull-up` | Podciąganie na maszynie | – | 3 | 8–12 | 90–120 | assisted |
| 5 | `dips` | Dipy na poręczach | – | 3 | 8–12 | 90–120 | bodyweight |
| 6a | `cable-lateral-raise` | Wznosy bokiem na wyciągach | – | 3 | 12–15 | 60–90 | stack |
| 6b | `dumbbell-front-raise` | Wznosy hantli w przód | – | 3 | 12–15 | 60–90 | dumbbell |
| 7 | `rear-delt-raise` | Tył barku hantlami na ławce | – | 3 | 12–15 | 60–90 | dumbbell |
| 8 | `chest-fly` | Rozpiętki na maszynie / wyciągach | – | 2–3 | 12–15 | 60–90 | stack |
| 9a | `hammer-curl` | Biceps młotkowy | – | 2–3 | 8–15 | 60–90 | dumbbell |
| 9b | `ab-wheel` | Kółko na brzuch (klęcząc) | – | 2–3 | 8–15 | 60–90 | bodyweight |

Razem 23 różne ćwiczenia. Każde ma edytowalne pola: typ obciążenia, krok ciężaru, miara (powtórzenia albo sekundy).

## 5. Zapis ciężaru

| Typ | Co wpisuje użytkownik | Domyślny krok |
|---|---|---|
| `barbell` | Suma talerzy na sztandze: 20 kg z każdej strony to **40**. Bez gryfu. | 2,5 kg |
| `dumbbell` | Waga jednego hantla | 2 kg |
| `stack` | Liczba ze stosu | 5 kg |
| `assisted` | Ile kilogramów pomaga maszyna. **Mniej znaczy trudniej.** | 5 kg |
| `bodyweight` | Powtórzenia, opcjonalnie dodatkowy ciężar | 2,5 kg |
| `band` | Bez kilogramów | – |

- Gryf (domyślnie 20 kg, ustawienie przy ćwiczeniu) dolicza się wyłącznie do statystyk. Przy polu sztangi pokazuj podpis „talerze łącznie, bez gryfu”.
- Ćwiczenia „na stronę”: jeden wynik, a przy różnicy słabsza strona. Podpowiedz to w interfejsie.
- Ciężary trzymaj w bazie jako liczby całkowite w gramach. Wyświetlaj z polskim przecinkiem.

## 6. Przebieg treningu

### 6.1 Start

1. Ekran główny proponuje następny dzień. Użytkownik może go zmienić.
2. Wybór: **Razem / Przemek / Bartek**.
3. W trybie „Razem” pojawia się koło fortuny. Solo je pomija.
4. Rozgrzewka: wspólna lista ćwiczeń z animacjami, po dwie serie do odhaczenia. Bez wpisywania wyników, z opcjonalnym timerem 60 s.
5. Ćwiczenia główne.

### 6.2 Koło fortuny

- Dwa pola, wizualnie równe połówki: Przemek i Bartek. Kręci się, zwalnia i zatrzymuje.
- Wynik jest losowany **przed** animacją: Przemek 98%, Bartek 2%. Koło zatrzymuje się w losowym miejscu wygranej połówki.
- To żart rodzinny. Prawdopodobieństwo nie może być widoczne w interfejsie, ustawieniach, eksporcie ani w tekstach. Żaden tekst nie może obiecywać równych szans.
- Funkcja `pickStarter(random: () => number)` w `src/domain/`, stała `PRZEMEK_WIN_PROBABILITY = 0.98`.
- Kolejność obowiązuje do końca treningu. Zamiana jest w menu „⋯”.

### 6.3 Pętla serii w trybie „Razem”

Ćwiczą na zmianę na tym samym sprzęcie.

```text
SERIA(osoba A) → „Zrobione” → PRZERWA (wynik A, następny B) → „Zaczynam”
→ SERIA(osoba B) → „Zrobione” → PRZERWA (wynik B, następny A) → …
```

- „Zrobione” natychmiast zapisuje serię w SQLite i startuje przerwę tej osoby.
- Następna jest druga osoba, jeśli ma jeszcze serie w tym ćwiczeniu. W przeciwnym razie ta sama.
- Gdy następna osoba jeszcze odpoczywa, ekran pokazuje, ile zostało. „Zaczynam” działa zawsze, bez blokady.
- Do kolejnego ćwiczenia przechodzicie, gdy obaj skończą swoje serie. Trwająca przerwa przechodzi razem z osobą.
- Seria rozgrzewkowa 1 × 5 idzie przed roboczymi, zapisuje ciężar i **nie wchodzi do statystyk**.
- Przy „2–3 serie” po drugiej serii apka pyta daną osobę: „Robisz trzecią?”. Każdy odpowiada za siebie.
- W trybie solo pętla jest ta sama, tylko z jedną osobą.

### 6.4 Przerwy i sygnały

- Przerwa ma dwa progi, np. 120 i 180 s. Pierwszy: „Możesz zaczynać”. Drugi, mocniejszy: „Czas na serię”. Gdy plan podaje jedną wartość, jest tylko drugi sygnał.
- Zapisuj znaczniki czasu (`rest_started_at`, `rest_min_ends_at`, `rest_max_ends_at`), nigdy malejący licznik. Pozostały czas zawsze licz z zegara. Od tego zależy v2.
- Ekran nie gaśnie przez cały trening.
- Sygnał przy aktywnej apce: wibracja (`expo-haptics`) i jedno mignięcie ekranu w kolorze osoby. Bez dźwięku.
- Sygnał dotyczy tylko osoby, która ma teraz ćwiczyć. Gdy druga osoba jest w trakcie serii, nie wibruj. Jeśli próg już minął, pokaż gotowość od razu po zwolnieniu sprzętu.
- Przy zablokowanym ekranie apka nie może sama wibrować. Zaplanuj lokalne powiadomienia na oba progi i anuluj je przy starcie serii, pominięciu i zakończeniu.
- Na iOS wibracja powiadomienia jest związana z dźwiękiem i ustawieniami telefonu. Przetestuj na prawdziwym iPhonie cichy plik `.wav` jako własny dźwięk. Jeśli nie wibruje, zapisz to w `DECISIONS.md` i powiedz użytkownikowi. Nie udawaj, że działa.
- O zgodę na powiadomienia poproś przy pierwszym treningu, z jednym zdaniem wyjaśnienia. Odmowa niczego nie blokuje.

### 6.5 Wpisywanie wyniku

- Pola są wypełnione z góry. Ciężar: z poprzedniej serii tego ćwiczenia dzisiaj, a dla pierwszej serii z ostatniego treningu. Powtórzenia: z tej samej serii ostatniego treningu.
- Duże przyciski − i +. Dotknięcie liczby otwiera klawiaturę numeryczną.
- Trudność: **lekko / w sam raz / ciężko**, opcjonalna, jedno dotknięcie.
- Wartości wpisują się na ekranie przerwy i zapisują od razu, bez osobnego przycisku „Zapisz”.
- Bez historii (pierwszy tydzień) pola są puste i wyróżnione. Można wybrać „Uzupełnię później”. Puste serie nie wchodzą do statystyk, a podsumowanie o nich przypomina.

### 6.6 Kiedy kończyć serię

- Ekran serii pokazuje duży cel, np. „10–12 powtórzeń”.
- Pod nim krótko: „Skończ na 12 albo wcześniej, gdy psuje się technika”. Górna liczba pochodzi z planu.
- Bez zachęcania do upadku mięśniowego i bez testów maksymalnego ciężaru. Obaj są początkujący i prowadzi ich trener.
- Można zapisać wynik poza zakresem, bez ostrzeżeń.

### 6.7 Menu „⋯”

Nie na wierzchu. Zawiera: zmianę kolejności ćwiczeń, pominięcie ćwiczenia, zamianę osób, cofnięcie ostatniej serii, „Zakończ dla Przemka”, „Zakończ dla Bartka”, zakończenie treningu. Gdy jeden kończy, drugi płynnie ćwiczy dalej solo, a wykonane serie zostają.

### 6.8 Przerwanie i powrót

Po ubiciu apki albo restarcie telefonu ekran główny pokazuje „Wróć do treningu” i otwiera dokładnie to samo miejsce z poprawnym czasem przerwy. Jednocześnie może trwać jeden trening na telefon.

## 7. Tygodnie

- Liczone osobno dla każdej osoby, z zaliczonych treningów, a nie z kalendarza.
- Numer tygodnia treningu = liczba zaliczonych treningów tego dnia w cyklu + 1.
- Bieżący tydzień osoby = 1 + min(zaliczone Dni 1, zaliczone Dni 2). Choroba i wyjazd niczego nie psują.
- W trybie „Razem” proponuj następny dzień osoby, która jest mniej zaawansowana w cyklu.
- Przy wcześniejszym zakończeniu zapytaj: „Zaliczyć ten trening?”.
- Po 8 tygodniach: podsumowanie cyklu i nowy cykl z tym samym lub zmienionym planem. Historia zostaje.

## 8. Ekrany

Dolne zakładki: **Dziś, Ćwiczenia, Postęp, Ustawienia**. W trakcie treningu zakładki znikają.

**Dziś**
- „Dzień 1, tydzień 3” i wielki przycisk „Start”
- Karnet: siatka 8 tygodni × 2 dni z pieczątkami zaliczonych treningów
- Małe statystyki: ostatni trening i zmiana siły każdej osoby

**Koło** – pełny ekran, dotknięcie kręci.

**Seria** – imię w kolorze osoby, animacja, cel, ciężar, numer serii i jeden wielki przycisk „Zrobione”. Przed pierwszą serią animacja jest duża, potem mała i powiększana dotknięciem.

**Przerwa** – oba timery naraz, większy dla osoby, która teraz zaczyna. Niżej wpisywanie wyniku ostatniej serii. Przed zmianą ćwiczenia widać animację następnego.

**Podsumowanie** – dla każdego: czas, rekordy, co poszło lepiej niż poprzednio, puste serie do uzupełnienia.

**Ćwiczenia** – plan podzielony na Dzień 1 i Dzień 2:
- podgląd ćwiczenia z dużą animacją, historią i osobistą notatką
- zmiana kolejności przeciąganiem, usuwanie z planu, dodawanie z biblioteki
- edycja serii, powtórzeń, przerw, typu obciążenia, kroku i miary
- własne ćwiczenie: nazwa, typ i opcjonalne zdjęcie lub film z telefonu

Zmiany w planie działają od następnego treningu i nigdy nie zmieniają historii. Trening przy starcie kopiuje aktualny plan.

**Postęp** – przełącznik osoby, wykres dla wybranego ćwiczenia, lista rekordów, historia treningów z możliwością poprawek oraz **jeden** wspólny wykres: postęp Przemka i Bartka w procentach od początku. Innych porównań nie ma.

**Ustawienia** – parowanie telefonu, masa ciała, eksport dla trenera, stan synchronizacji, kopia zapasowa, źródło animacji.

## 9. Statystyki siły

- Do obliczeń wchodzą tylko uzupełnione serie robocze.
- Szacowany maks (Epley): `ciężar × (1 + powt / 30)` dla 2–15 powtórzeń, a przy 1 powtórzeniu sam ciężar. Zawsze podpisuj „szacowany”.
- `barbell`: ciężar = talerze + gryf. `dumbbell` i `stack`: wpisana wartość.
- `bodyweight` i `band`: rekord powtórzeń lub sekund. Serie z dodatkowym ciężarem pokazuj osobno.
- `assisted`: gdy znana jest masa ciała, ciężar = masa − wspomaganie i z niego szacowany maks. Bez masy pokazuj samo wspomaganie, gdzie spadek jest postępem.
- Masa ciała jest opcjonalna, wpisywana co jakiś czas. Do treningu bierz ostatni pomiar sprzed jego daty.
- Wynik ćwiczenia w treningu = najlepsza seria. Punkt odniesienia = pierwszy trening z danymi.
- Postęp osoby w procentach = średnia zmian procentowych z ćwiczeń, które mają punkt odniesienia i co najmniej jeden późniejszy wynik. Wspomagane bez masy ciała pomiń.
- Rekord = wynik ściśle lepszy od wszystkich wcześniejszych. Pierwszy trening nie daje rekordów.
- Poprawka w historii przelicza wszystko. Statystyk nie zapisuj w bazie, licz je z serii.

## 10. Humor i niespodzianki

- **Koło fortuny** – rozdział 6.2.
- **Konfetti** przy rekordzie, krótkie, w kolorze osoby. Nie zasłania przycisków.
- **Duch z zeszłego tygodnia** – na ekranie serii dyskretny ślad poprzedniego wyniku, np. „Duch: 40 kg × 6”. Po wyrównaniu lub pobiciu duch znika z małą animacją. Nie pokazuj go, gdy poprzednia seria była „ciężko”.
- **Ile to waży** – w podsumowaniu łączny tonaż jako zabawne porównanie, np. „Razem podnieśliście tyle, co 9 maluchów”. Około 20 obiektów z polskiego podwórka w pliku danych, z wagami sprawdzonymi w źródłach. Sztanga i `stack`: ciężar × powtórzenia. Hantle: waga jednego × powtórzenia. Bez masy ciała.
- **Pieczątki** na karnecie, każda lekko krzywo, jak przybita ręcznie.
- Około 30 krótkich tekstów na przerwy. Suchy, ojcowsko-synowski humor. Bez żartów z wyglądu, wagi i słabości, bez presji i motywacyjnych frazesów. Ten sam tekst nie wraca w jednym treningu.

Przy włączonym „Ogranicz ruch” w iOS skróć animacje i wyłącz konfetti.

## 11. Wygląd: ma nie wyglądać jak AI

**Pomysł przewodni:** dziennik treningowy i żelazo. Karnet z pieczątkami, talerze, tablica wyników. Ma być czytelny z dwóch metrów, na ławce, spoconą ręką.

- Ciemne, lekko ciepłe tło, nie czysta czerń. Jasny tekst o wysokim kontraście.
- Przemek: pomarańczowy. Bartek: niebieski. Kolor oznacza wyłącznie osobę. Zawsze towarzyszy mu imię.
- Animacje ćwiczeń mają białe tło. Pokaż je na świadomie jasnej „kartce”, nie próbuj ich wtapiać w ciemne tło.
- Krój z charakterem, wąski i mocny w cyfrach, z pełnymi polskimi znakami. Propozycja: Barlow Condensed do liczb i nagłówków, Barlow do tekstu. Cyfry w timerze nie mogą skakać.
- Hierarchię buduj skalą i odstępem, nie ramkami.
- Najważniejszy przycisk zajmuje całą szerokość, ma co najmniej 72 pt wysokości i leży w zasięgu kciuka. Pozostałe cele dotyku: co najmniej 48 pt.

**Zakazane:** fioletowe i neonowe gradienty, szkło i rozmycia, poświaty, siatki identycznych zaokrąglonych kart, karta w karcie, emoji jako ikony, ikona w kółku nad każdym nagłówkiem, Inter lub krój systemowy jako „styl”, wykresy bez opisu, puste hasła typu „Odblokuj swój potencjał”, ozdoby, które nic nie mówią.

**Test:** gdyby zasłonić nazwę, czy ten ekran mógłby należeć do dowolnej apki fitness z szablonu? Jeśli tak, popraw.

Zaprojektuj też stany: pusty, brak sieci, brak animacji, bardzo długa nazwa ćwiczenia, duży tekst systemowy. Teksty pisz prosto, zdaniami, a przyciski nazywaj tym, co robią.

## 12. Animacje ćwiczeń

**Źródło: Open Exercises Dataset** (https://github.com/laurentwu/open-exercises-dataset), Laurent Wu, licencja CC BY 4.0. Rysowane, w jednym stylu, z zaznaczonymi mięśniami. Darmowe.

- `npm run assets:fetch` pobiera pliki `media/<id>.webp` z commita `02e4fd1a676455a4a7624d8d2d96cb8e2fd59e70` i zapisuje je jako `assets/exercises/<slug>.webp`. Commituj je do repozytorium. Apka nigdy nie pobiera ich z GitHuba w trakcie działania.
- Bierz tylko 23 pliki z tabeli, razem około 3 MB. Większość ma 512 × 384 px, `prone-w-raise` i `dead-bug` około 358 × 267 px. Nie powiększaj ich ponad czytelność.
- `npm run assets:check` wypisuje braki i nie przepuszcza buildu na telefon, gdy czegoś brakuje.
- Licencja wymaga podpisu. W Ustawieniach → „Źródło animacji” pokaż: „Open Exercises Dataset, Laurent Wu, CC BY 4.0”, z linkami do repozytorium i licencji. Dopisz „zmodyfikowano”, jeśli pliki zostały zmienione.
- Przy „Ogranicz ruch” pokazuj nieruchomą klatkę z przyciskiem odtwarzania.
- Zakładka Ćwiczenia pozwala podmienić animację na własny film. Przyda się do nagrań z trenerem.

| slug | Plik źródłowy | Uwaga |
|---|---|---|
| `bird-dog` | `bird-dog.webp` | – |
| `stability-ball-plank` | `stability-ball-plank.webp` | – |
| `monster-walk` | `band-monster-walk.webp` | – |
| `prone-w-raise` | `prone-y-t-w-raise.webp` | pokazuje sekwencję Y-T-W, nie samo W |
| `deadlift` | `barbell-deadlift.webp` | – |
| `back-squat` | `barbell-back-squat.webp` | – |
| `incline-bench-press` | `barbell-incline-bench-press.webp` | – |
| `one-arm-row` | `dumbbell-single-arm-row.webp` | bez podparcia na ławce |
| `dumbbell-shoulder-press` | `dumbbell-seated-shoulder-press.webp` | – |
| `back-extension` | `back-extension.webp` | – |
| `cable-french-press` | `cable-lying-triceps-extension.webp` | wyciąg dolny, wersja leżąc; wersja stojąc: `cable-single-arm-overhead-triceps-extension` (jednorącz) |
| `dead-bug` | `dead-bug.webp` | – |
| `pallof-press` | `band-pallof-press.webp` | – |
| `bulgarian-split-squat` | `dumbbell-bulgarian-split-squat.webp` | – |
| `hip-thrust` | `barbell-hip-thrust.webp` | – |
| `assisted-pull-up` | `assisted-pull-up.webp` | – |
| `dips` | `chest-dip.webp` | – |
| `cable-lateral-raise` | `cable-lateral-raise.webp` | – |
| `dumbbell-front-raise` | `dumbbell-front-raise.webp` | – |
| `rear-delt-raise` | `dumbbell-incline-reverse-fly.webp` | zamiennik: `dumbbell-lying-reverse-fly` (ławka płaska) |
| `chest-fly` | `pec-deck-fly.webp` | zamiennik: `cable-standing-chest-fly` (wyciągi) |
| `hammer-curl` | `dumbbell-hammer-curl.webp` | – |
| `ab-wheel` | `ab-wheel-rollout.webp` | – |

Przy dwóch ćwiczeniach z rozbieżnością (`prone-w-raise`, `one-arm-row`) pokaż pod animacją krótką uwagę, czym różni się wersja z planu.

**Plan B:** gdyby te rysunki się nie sprawdziły, Gym visual sprzedaje pojedyncze GIF-y do 1080 px. Pliki kupuje użytkownik.

## 13. Dane i synchronizacja

### Tabele

`households`, `household_members`, `pairing_codes`, `people`, `exercises`, `plan_items`, `cycles`, `workouts`, `workout_participants`, `workout_items` (kopia planu na trening), `set_logs`, `body_weights`, `exercise_notes`.

`set_logs`: `id`, `workout_item_id`, `person_id`, `kind` (`warmup` | `working`), `set_index`, `load_g`, `reps`, `seconds`, `difficulty` (`easy` | `right` | `hard`), `completed_at`.

`workout_participants`: osoba, numer tygodnia, `finished_at`, `counted` (czy zaliczony).

Każda synchronizowana tabela ma: UUID nadany na telefonie, `household_id`, `client_updated_at`, `deleted_at` (miękkie usuwanie) i `server_rev` nadawany przez serwer.

### Zasady

- Interfejs czyta i pisze tylko do SQLite. Cały trening działa w trybie samolotowym.
- Trwający trening jest wyłącznie lokalny. Po zakończeniu trafia w całości do kolejki wysyłki.
- Wysyłka jest idempotentna (upsert po UUID). Ponowienia nie tworzą duplikatów.
- Pobieranie: rekordy z `server_rev` większym niż ostatnio widziany.
- Konflikt: wygrywa nowszy `client_updated_at` dla całego rekordu. Dwa treningi z dwóch telefonów zostają oba.
- Synchronizuj po treningu, przy otwarciu apki, po odzyskaniu sieci i ręcznie. Realtime nie jest potrzebny.
- Własne zdjęcia i filmy ćwiczeń: prywatny bucket w Supabase Storage, limit 20 MB na plik.

### Parowanie

- Pierwszy telefon loguje się anonimowo i tworzy gospodarstwo z profilami Przemek i Bartek.
- Drugi wpisuje jednorazowy kod: 8 znaków, ważny 10 minut, z limitem prób, sprawdzany funkcją po stronie bazy.
- Na telefonie można wybrać domyślny profil. Profile przełącza się bez haseł.
- RLS na wszystkich tabelach i w Storage: dostęp tylko dla członków gospodarstwa. Klucz `service_role` nigdy nie trafia do apki.
- Konto anonimowe znika z usunięciem apki, a dostęp można odzyskać kodem z drugiego telefonu. Na wypadek utraty obu dodaj w Ustawieniach eksport i import kopii JSON.

### Uwaga o darmowym Supabase

Projekt na darmowym planie jest usypiany po około tygodniu małej aktywności i trzeba go wznowić w panelu. Dane zostają. Apka ma wtedy działać normalnie i pokazać spokojne „Synchronizacja czeka”. Nie obchodź tego sztucznym ruchem.

## 14. Eksport dla trenera

Ustawienia → „Eksport dla trenera” → plik `.xlsx` przez systemowe udostępnianie. Ma się poprawnie otwierać w Google Sheets i Excelu.

- Osobny arkusz dla Przemka i Bartka
- Układ jak u trenera: Dzień 1 i Dzień 2 pod sobą, kolumny `Lp., Nazwa ćwiczenia, Serie rozgrzewkowe, Serie prawidłowe, Przerwy między seriami, Tydz I … Tydz VIII`
- Komórka tygodnia: kolejne serie, np. `40×6, 40×6, 42,5×5`. Dla masy ciała: `12, 10, 9`. Rozgrzewka: `✓`.
- Seria „ciężko” dostaje dopisek `(C)`, a wspomaganie zapis `wsp. 30×8`. Legenda pod tabelą.
- Wybór cyklu, domyślnie bieżący

Sprawdź, czy biblioteka xlsx działa w React Native i jest utrzymywana. Pakiet `xlsx` w npm jest nieaktualny, SheetJS instaluje się z ich oficjalnego źródła.

## 15. Fazy

**Faza 0: narzędzia.** Skille, projekt Expo, TypeScript, lint, testy, prywatne repo, `DECISIONS.md`, krótki `CLAUDE.md` z komendami i odesłaniem do tego pliku.
*Gotowe, gdy:* apka startuje na symulatorze. **STOP: restart sesji.**

**Faza 1: logika i baza.** `src/domain/`, schemat SQLite, dane startowe, testy.
*Gotowe, gdy:* cały trening „Razem” i solo da się przejść w testach bez interfejsu.

**Faza 2: kierunek wizualny.** Tokeny, typografia oraz ekrany Dziś, Koło, Seria i Przerwa na prawdziwych danych planu.
*Gotowe, gdy:* przeszły `antislop` i `/impeccable critique`. **STOP: pokaż zrzuty i poczekaj na akceptację.**

**Faza 3: trening.** Pełny przebieg, sygnały, menu „⋯”, powrót po ubiciu apki, podsumowanie.
*Gotowe, gdy:* da się zrobić cały Dzień 1 i Dzień 2 w trybie samolotowym.

**Faza 4: ćwiczenia i postęp.** Zakładka Ćwiczenia z edytorem, animacje, wykresy, historia, poprawki.

**Faza 5: synchronizacja.** Supabase, RLS, parowanie, kolejka, kopia JSON.
*Gotowe, gdy:* dwa symulatory mają te same dane po treningu offline, a obce konto nie widzi niczego.

**Faza 6: eksport i niespodzianki.** Xlsx, duch, tonaż, pieczątki, teksty, konfetti.

**Faza 7: szlif i telefony.** `/impeccable audit` i `polish`, `antislop`, VoiceOver, duży tekst. Instalacja na dwóch iPhone'ach przez EAS internal distribution (ad hoc) z konta Apple Developer użytkownika. Rejestrację urządzeń i logowanie wykonuje użytkownik.
*Gotowe, gdy:* przeszła lista z rozdziału 17.

## 16. Obowiązkowe testy logiki

- Naprzemienność A, B, A, B przy równej i różnej liczbie serii
- Jeden robi trzecią serię, drugi nie
- B kończy przed końcem przerwy A, w trakcie niej i po niej
- Przerwa z jednym i z dwoma progami, także po 10 minutach w tle
- Pominięcie, zmiana kolejności i cofnięcie serii w środku ćwiczenia
- Bartek kończy w połowie, Przemek dokańcza solo
- Powrót po ubiciu apki w każdym stanie
- `pickStarter`: wartości graniczne 0, 0,9799, 0,98 i 0,9999
- Numer tygodnia przy dwóch Dniach 1 z rzędu i przy różnym postępie osób
- Szacowany maks dla sztangi z gryfem i dla wspomagania z masą ciała i bez
- Rekord: remis nie jest rekordem, pierwszy trening też nie
- Zmiana planu nie zmienia historii
- Dwukrotna wysyłka tego samego treningu nie tworzy duplikatów

## 17. Odbiór na prawdziwym iPhonie

- [ ] Cały trening „Razem” bez internetu
- [ ] Wynik serii zapisany najwyżej trzema dotknięciami, gdy ciężar się nie zmienił
- [ ] Wibracja przy włączonym ekranie oraz sprawdzone zachowanie przy zablokowanym
- [ ] Muzyka gra dalej przez cały trening
- [ ] Ubicie apki w trakcie przerwy i powrót w to samo miejsce
- [ ] Timer czytelny z około dwóch metrów
- [ ] Wszystkie 23 animacje działają w trybie samolotowym
- [ ] Trening widoczny na drugim telefonie po odzyskaniu sieci
- [ ] Eksport otwarty w Google Sheets wygląda jak arkusz trenera

## 18. Przygotowanie pod v2

- **Licznik na ekranie blokady i Dynamic Island:** `expo-widgets`, stabilne od SDK 56, wymaga development buildu. Komponenty Live Activity działają w izolowanym środowisku, bez hooków i stanu, więc dostaną gotowe znaczniki czasu z rozdziału 6.4. Możliwość samodzielnego odliczania sprawdź w dokumentacji `@expo/ui/swift-ui`.
- **Podpowiedzi ciężaru:** najwcześniej od trzeciego treningu danego ćwiczenia. Warunek: w dwóch ostatnich treningach wszystkie serie robocze na górnej granicy powtórzeń i żadna „ciężko”. Propozycja o jeden krok, a dla `assisted` w dół. Zawsze tylko sugestia.

## 19. Do potwierdzenia przez użytkownika

Nie blokują prac. Przyjmij wartości domyślne, wszystkie da się zmienić w zakładce Ćwiczenia.

| Pytanie | Domyślnie |
|---|---|
| Deska na piłce: powtórzenia czy sekundy? | powtórzenia, jak w arkuszu |
| Dipy: masa ciała czy ze wspomaganiem? | masa ciała |
| Hip thrust: sztanga czy maszyna? | sztanga |
| Przysiady bułgarskie: hantle czy sztanga? | hantle |
| Wyciskanie francuskie na wyciągu: leżąc czy stojąc? | leżąc |
| Waga gryfu na siłowni | 20 kg |
