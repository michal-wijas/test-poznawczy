# Stymulanty a funkcje poznawcze — narzędzie dydaktyczno-eksperymentalne (v2)

> **Język dokumentacji:** Polski | [English (`README.md`)](./README.md)
> **Interaktywne Demo na żywo (GitHub Pages):** https://michal-wijas.github.io/test-poznawczy/
> **Przewodnik dla prowadzącego (PDF, 2 strony A4):** [docs/przewodnik-prowadzacego.pdf](./docs/przewodnik-prowadzacego.pdf)

[![Licencja kodu: MIT](https://img.shields.io/badge/Licencja_kodu-MIT-blue.svg)](./LICENSE)
[![Licencja dokumentacji: CC BY 4.0](https://img.shields.io/badge/Licencja_dokumentacji-CC_BY_4.0-lightgrey.svg)](./LICENSE)
[![Architektura: Zero-Build ES Modules](https://img.shields.io/badge/Architektura-Zero--Build_ES_Modules-0f172a.svg)](#architektura)

Otwarte, lekkie narzędzie webowe (bez bundlera i bez własnego serwera) do przeprowadzania na zajęciach akademickich demonstracji **dysocjacji między subiektywnym efektem oczekiwań (placebo) a obiektywną kontrolą uwagi selektywnej w zadaniu Flankera**. Uczestnicy wypełniają pomiary T0/T1 i zadanie reakcji na własnych smartfonach, a prowadzący prezentuje wyniki na rzutniku z progresywnym odsłanianiem wykresów (Wariant B: `1 → 2 → 3`).

---

## Podgląd interfejsu (Tryb Demo)

| Ekran rozwidlenia (Uczestnik vs. Badacz) | Mobilne zadanie Flankera |
|---|---|
| ![Ekran rozwidlenia](./docs/screenshots/fork-landing.png) | <img src="./docs/screenshots/flanker-task.png" alt="Zadanie Flankera na telefonie" width="260" /> |

### Dashboard wyników (układ 16:9 pod rzutnik — Wariant B i filtr jakości)
![Dashboard 16:9](./docs/screenshots/dashboard-16x9.png)

---

## 1. Architektura hybrydowa: Tryb Demo vs. Tryb Live

Całym zachowaniem aplikacji steruje jeden plik konfiguracyjny — [`config.js`](./config.js):

| Element | `mode: 'demo'` (domyślny — portfolio) | `mode: 'live'` (ścisły tryb ślepy na salę) |
|---|---|---|
| Źródło danych | Statyczny fixture R (`data/demo-data.json`) + zapis lokalny w `localStorage` | Google Apps Script (`apps-script/Code.gs`) + Arkusz Google |
| Ekran główny (`/`) | **Ekran rozwidlenia (Wariant 6B):** Ścieżka uczestnika vs. Tryb badacza | Neutralne menu studenta (`liveMenuStages: ['t0', 't1']`), brak spoilerów |
| Zakładka Metodologia i baner Demo | Widoczne (`?etap=metodologia`) + przycisk PDF | **Zablokowane i nieobecne w DOM** |
| Słowo „placebo” i ekran debriefingu | Wyłącznie w trybie badacza lub **po** zapisaniu T1 w ścieżce uczestnika | **Całkowicie nieobecne** w widoku studenta i w `<title>` |
| Skróty zadania Flankera | Wybór 15 s / 45 s; opcja pominięcia treningu tylko w podglądzie badacza | Zawsze 12 prób z bramką treningową + 45 s testu właściwego |
| Panel wyników (`?etap=wyniki`) | Odblokowany (z dopisanym lokalnym wynikiem odwiedzającego) | Chroniony hasłem `ADMIN_KEY` (`sessionStorage` + `?key=` w GET) |

Jeśli ustawisz `mode: 'live'` przy pustym `apiUrl`, aplikacja wyświetli komunikat błędu konfiguracji zamiast przełączać się na Demo — eliminuje to ryzyko przypadkowego ujawnienia procedury na sali.

---

## 2. Założenia metodologiczne i cytowania

- **Zadanie uwagi selektywnej Flankera:** adaptacja klasycznego paradygmatu **Eriksen, B. A., & Eriksen, C. W. (1974).** *Effects of noise letters upon the identification of a target letter in a nonsearch task.* Perception & Psychophysics, 16(1), 143–149. DOI: [10.3758/BF03203267](https://doi.org/10.3758/BF03203267).
  - Wynik netto: `flanker_net = flanker_correct - (flanker_wrong + flanker_timeouts)` (`+1` za poprawną odpowiedź, `−1` za błędny klawisz lub timeout `> 1500 ms`).
  - **Bramka zrozumienia instrukcji (*mastery gate*):** 12 zbalansowanych prób treningowych (6 zgodnych + 6 niezgodnych); zaliczenie wymaga **≥ 9/12 (75%) poprawnych ogółem ORAZ ≥ 4/6 poprawnych w próbach niezgodnych** (limit 3 podejść). Flaga `practice_passed` zapisywana w T1 ma charakter **informacyjny** (nie blokuje studenta na sali po 3. próbie), natomiast twarde filtrowanie na Karcie 3 Dashboardu opiera się na 3 kryteriach: `flanker_acc_pct >= 60`, `flanker_answered >= 15` (rzeczywiste odpowiedzi bez timeoutów) oraz liczbowa mediana `flanker_med_rt_ms >= 180 ms`.
- **Nota o skalach subiektywnych:** 10-punktowe pytania o energię, skupienie, senność, samoocenę sprawności i odczucie działania kawy są **niewalidowanymi skalami dydaktycznymi *ad hoc*** — służą wyłącznie ilustracji zjawiska na zajęciach. Indeks pobudzenia: `(energia + skupienie + (11 − senność)) / 3`.
- **Anonimowy kod SGIC:** 5 znaków: 2 pierwsze litery imienia matki (lub dowolne 2 stałe litery wybrane przez uczestnika) + dzień urodzin `01–31` *bez miesiąca* + ostatnia cyfra nr telefonu (np. `AN057`), z obowiązkowym polem **„Powtórz kod”** oraz automatyczną normalizacją polskich znaków (`Ł/ł → L`, wielkie ASCII). Oparte na literaturze parowania anonimowego SGIC (Yurek i in., 2008; Schnell i in., 2010; Audette i in., 2020).

---

## 3. Etyka, prywatność i reprodukowalne dane syntetyczne (R)

- **Brak realnych danych uczestników:** w repozytorium i historii git nie ma żadnych realnych danych (ani surowych, ani pseudonimizowanych, ani średnich psychologicznych grup) z przeprowadzonych zajęć (`N = 17`). Przy małej grupie studenckiej istnieje ryzyko reidentyfikacji, sesja miała charakter dydaktyczny z manipulacją placebo, a uczestnicy nie wyrażali zgody na publikację danych.
- **Deterministyczny skrypt R (`scripts/generate_demo_data.R`):** używa wyłącznie base R + `jsonlite` (`set.seed(20261209)`) do wygenerowania [`data/demo-data.json`](./data/demo-data.json):
  - 48 poprawnych obserwacji w 3 grupach z wyraźną dysocjacją placebo, prawostronnie skośnymi medianami RT (`380–520 ms`) i efektem Flankera (`~30–60 ms`),
  - 6 celowych przypadków brzegowych testujących wszystkie gałęzie filtra jakości Flankera (błąd instrukcji `48%` w 2-AFC, pułapka timeoutów `answered = 12 < 15` przy `total = 16` i `acc = 63%`, spam `RT = 145 ms`, pusty przebieg `0` odp., skrajny outlier `10% / −40` oraz rekord progowy `60% / 15 odp. / 180 ms`, który przechodzi),
  - 2 rekordy niesparowane oraz 1 spóźniony wpis z kolejnego dnia (`2026-12-10`) do demonstracji filtra sesji (`session_id`).

Odtworzenie danych lokalnie:
```bash
Rscript scripts/generate_demo_data.R
```

---

## 4. Field Post-Mortem — wnioski z wdrożenia salowego (`v1.0-field-study` → `v2`)

Poniższe wnioski opierają się wyłącznie na metrykach techniczno-operacyjnych i jakościowych z sesji `N = 17` (bez ujawniania realnych wyników psychologicznych grup):

1. **100% skuteczności zapisu (~100 s na uczelnianym Wi-Fi, 0 duplikatów):** poprzedzone testem obciążeniowym 20 równoległych żądań (`20/20`, `2,7–21,2 s`) po dodaniu losowego jittera w `postWithRetry` i naprawie kaskadowych timerów Flankera (`respTimer`, `trialSeq`, `e.repeat`).
2. **Ochrona przed nawykową blokadą ekranu na telefonach:** świadomie zrezygnowano z `keepalive: true` (niestabilność na przekierowaniach `302` Apps Script w Safari/WebKit) na rzecz spinnera CSS, komunikatu po 5 s, `beforeunload` czyszczonego w `finally` oraz wyświetlenia własnego wyniku Flankera dopiero po zapisie.
3. **Rozpad `localStorage` w WebView (Messenger/Teams):** u większości uczestników otwarcie linków QR w wbudowanych przeglądarkach zrywało `client_id`. W v2 wdrożono kod SGIC z polem potwierdzenia, detekcję WebView oraz pasek diagnostyczny `T0 | T1 | Sparowane | Niesparowane`.
4. **~1/3 odrzuceń filtra Flankera przy normalnym RT:** wskazywało na błędne zrozumienie instrukcji (klikanie bocznych strzałek). W v2 dodano bramkę treningową (12 prób, progi 9/12 i 4/6 niezgodnych) oraz jawny licznik wykluczeń na grupę na Karcie 3.
5. **Wydłużony odstęp T0→T1 i spóźniony wpis po zajęciach:** w v2 Dashboard wylicza medianę `elapsed_min` (miękkie ostrzeżenie `> 30 min`), izoluje sesje po `session_id`, a referencyjne `Code.gs` zawiera idempotentny zapis po `(session_id, client_id)` i przycisk zamykania zapisu (*kill-switch* na `PropertiesService`).

---

## 5. Architektura i uruchamianie lokalne

Ponieważ v2 używa natywnych modułów ES (`type="module"`), uruchamiaj projekt przez lokalny serwer HTTP (nie przez `file://`):

```bash
# Uruchomienie testów jednostkowych (Node.js >= 18, zero zależności npm)
node --test

# Lokalny podgląd w przeglądarce
python -m http.server 8080
# Otwórz http://localhost:8080/
```

Pełna instrukcja wdrożenia na własnym Arkuszu Google (wraz z przejściem ekranu *„Google nie zweryfikował tej aplikacji”*) znajduje się w [docs/przewodnik-prowadzacego.pdf](./docs/przewodnik-prowadzacego.pdf).

---

## 6. Autorstwo, licencje i deklaracja wsparcia AI (AI Assistance Disclosure)

- **Autor:** **Michał Wijas** (wyłącznie ludzkie autorstwo; narzędzia AI nie są współautorami projektu).
- **Podwójna licencja** (szczegóły w [`LICENSE`](./LICENSE)):
  - Kod źródłowy: **MIT**
  - Dokumentacja, opisy metodologiczne, przewodnik PDF i syntetyczny zbiór demo: **CC BY 4.0**
  - Zależność zewnętrzna: **Chart.js 4.4.3** (licencja MIT, weryfikowana przez hash SRI SHA-384).
- **AI Assistance Disclosure:** podczas refaktoryzacji v2, pisania modułów ES, skryptu `apps-script/Code.gs`, generatora danych w R, testów jednostkowych i redakcji dokumentacji korzystano ze wsparcia asystenta AI (Google Antigravity / Gemini). Wszystkie decyzje metodologiczne, projekt badania, przeprowadzenie sesji salowej, audyt bezpieczeństwa oraz końcowa weryfikacja należą wyłącznie do autora, który ponosi pełną odpowiedzialność za całość projektu.
