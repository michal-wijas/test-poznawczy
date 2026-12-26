# Stymulanty a funkcje poznawcze — narzędzie dydaktyczno-eksperymentalne (v2)

> **Język dokumentacji:** Polski | [English (`README.md`)](./README.md)
> **Interaktywne Demo na żywo (GitHub Pages):** https://michal-wijas.github.io/test-poznawczy/
> **Przewodnik dla prowadzącego (PDF, 2 strony A4):** [docs/przewodnik-prowadzacego.pdf](./docs/przewodnik-prowadzacego.pdf)

[![Licencja kodu: MIT](https://img.shields.io/badge/Licencja_kodu-MIT-blue.svg)](./LICENSE)
[![Licencja dokumentacji: CC BY 4.0](https://img.shields.io/badge/Licencja_dokumentacji-CC_BY_4.0-lightgrey.svg)](./LICENSE)
[![Architektura: Zero-Build ES Modules](https://img.shields.io/badge/Architektura-Zero--Build_ES_Modules-0f172a.svg)](#architektura)

Otwarte narzędzie dydaktyczne (bez bundlera i bez własnego serwera) do przeprowadzania na żywo (na smartfonach uczestników) demonstracji wpływu manipulacji oczekiwaniami (efektu placebo kofeiny) na subiektywne poczucie pobudzenia w zestawieniu z behawioralnym wykonaniem zmodyfikowanego zadania Flankera. Uczestnicy wypełniają pomiary T0/T1 i zadanie na własnych smartfonach, a prowadzący prezentuje wyniki na rzutniku w panelu wyników z progresywnym odsłanianiem wykresów (Wariant B: `1 → 2 → 3`).

---

## Podgląd interfejsu (Tryb Demo)

| Ekran rozwidlenia (Uczestnik vs. Badacz) | Mobilne zadanie Flankera |
|---|---|
| ![Ekran rozwidlenia](./docs/screenshots/fork-landing.png) | <img src="./docs/screenshots/flanker-task.png" alt="Zadanie Flankera na telefonie" width="260" /> |

### Panel wyników (układ 16:9 pod rzutnik — stopniowe odsłanianie, filtr jakości i podsumowanie sesji)
![Panel wyników 16:9](./docs/screenshots/dashboard-16x9.png)

---

## 1. Architektura hybrydowa: Tryb Demo vs. Tryb Live

Całym zachowaniem aplikacji steruje jeden plik konfiguracyjny — [`config.js`](./config.js):

| Element | `mode: 'demo'` (domyślny — portfolio) | `mode: 'live'` (ścisły tryb ślepy na salę) |
|---|---|---|
| Źródło danych | W pełni symulowany zbiór lokalny (`data/demo-data.json`) + zapis w `localStorage` | Google Apps Script (`apps-script/Code.gs`) + Arkusz Google |
| Ekran główny (`/`) | **Ekran rozwidlenia (Wariant 6B):** Ścieżka uczestnika vs. Tryb badacza | Neutralne menu studenta (`liveMenuStages: ['t0', 't1']`), brak spoilerów |
| Zakładka Metodologia i baner Demo | Widoczne (`?etap=metodologia`) + przycisk PDF | **Zablokowane i nieobecne w DOM** |
| Słowo „placebo” i ekran debriefingu | Wyłącznie w trybie badacza lub w zewnętrznym panelu Demo **po** wyjściu z roli uczestnika po T1 | **Całkowicie nieobecne** w widoku studenta i w `<title>` |
| Skróty zadania Flankera | Wybór 15 s / 45 s; opcja pominięcia treningu tylko w podglądzie badacza | Zawsze 12 prób z bramką treningową + 45 s testu właściwego |
| Panel wyników (`?etap=wyniki`) | Odblokowany (z lokalnym wynikiem i podglądem raportu technicznego) | Chroniony hasłem z `START!B2` (auto-ukrywany hash SHA-256 + rate-limit + `POST admin_fetch` z `credentials: 'omit'`) + raport techniczno-operacyjny (`n < 3` maskowane, bez wyników psychologicznych) |

Jeśli ustawisz `mode: 'live'` przy pustym `apiUrl`, aplikacja wyświetli komunikat błędu konfiguracji zamiast przełączać się na Demo — eliminuje to ryzyko przypadkowego ujawnienia procedury na sali.

---

## 2. Założenia metodologiczne i cytowania

- **Zadanie uwagi selektywnej Flankera:** adaptacja klasycznego paradygmatu **Eriksen, B. A., & Eriksen, C. W. (1974).** *Effects of noise letters upon the identification of a target letter in a nonsearch task.* Perception & Psychophysics, 16(1), 143–149. DOI: [10.3758/BF03203267](https://doi.org/10.3758/BF03203267).
  - Wynik netto: `flanker_net = flanker_correct - (flanker_wrong + flanker_timeouts)` (`+1` za poprawną odpowiedź, `−1` za błędny klawisz lub timeout `> 1500 ms`).
  - **Bramka zrozumienia instrukcji (*mastery gate*):** 12 zbalansowanych prób treningowych (6 zgodnych + 6 niezgodnych); zaliczenie wymaga **≥ 9/12 (75%) poprawnych ogółem ORAZ ≥ 4/6 poprawnych w próbach niezgodnych** (limit 3 podejść). Flaga `practice_passed` zapisywana w T1 ma charakter **informacyjny** (nie blokuje studenta na sali po 3. próbie), natomiast twarde filtrowanie na Karcie 3 panelu wyników opiera się na 3 kryteriach: `flanker_acc_pct >= 60`, `flanker_answered >= 15` (rzeczywiste odpowiedzi bez timeoutów) oraz liczbowa mediana `flanker_med_rt_ms >= 180 ms`.
- **Procedura salowa (3B) i gotowe pytania do debriefingu:** przydział naprzemienny 1–2 z rzutem monetą po odliczeniu → T0 z wolnymi rękami przed rozdaniem kubków → przerwa 15–20 min → T1 (z neutralną furtką „Bez napoju” przy rezygnacji). 6 pytań do dyskusji z 1-zdaniowymi puentami znajduje się w zakładce *Metodologia* (5 skróconych na Stronie 1 przewodnika PDF).
- **Nota o skalach subiektywnych:** 10-punktowe pytania o energię, skupienie, senność, samoocenę sprawności i odczucie działania kawy są **niewalidowanymi skalami dydaktycznymi *ad hoc*** — służą wyłącznie ilustracji zjawiska na zajęciach. Indeks pobudzenia: `(energia + skupienie + (11 − senność)) / 3`.
- **Niebiograficzny kod sesji (K5b — schemat autorski):** zamiast biograficznego SGIC (inicjały matki, dzień urodzenia, cyfra telefonu) na 15-minutową przerwę stosowany jest autorski kod ikoniczno-liczbowy: **3 różne ikony z siatki 4×4 (16 jednolitych ikon inline SVG) + ulubiona liczba całkowita 1–99** (bez daty urodzenia, zapis kanoniczny np. `KOT-RAK-KLU-24`). Jest to **autorski schemat niebiograficzny oparty na przesłankach z psychologii poznawczej i HCI, wymagający weryfikacji terenowej** (nie stanowi empirycznie zwalidowanego standardu SGIC). Parowanie realizuje **5-warstwowa kaskada ścisłego parowania 1-do-1** (bez zachłannego parowania i bez fuzzy matchingu na liczbie) poprzedzona deduplikacją append-only (*last-write-wins*) oraz zaokrąglaniem znaczników czasu do pełnych minut.
- **Utwardzenie bezpieczeństwa i prywatności (Faza 0):** `/** @OnlyCurrentDoc */` w `Code.gs`, auto-ukrywanie hasła z `START!B2` (SHA-256 + sól w `PropertiesService`), rate-limit w `CacheService`, `POST admin_fetch` (usunięte stare `GET ?key=`), limit 4 KB przed `JSON.parse`, ścisła walidacja schematu i spójności algebraicznej Flankera, neutralizacja Formula Injection wyłącznie dla stringów (z zachowaniem ujemnego `flanker_net`), osobne limity 5000 wierszy dla `t0` i `t1`, ścisłe CSP (`script-src 'self'`, `style-src 'self'`), `no-referrer`, lokalny leniwie ładowany `vendor/chart.umd.min.js` (0 KB na telefonach studentów) oraz leniwy import `dashboard.js`/`methodology.js`/`demo-ui.js`.

---

## 3. Etyka, prywatność i symulowane dane demonstracyjne

- **Brak publikacji i brak zbierania realnych wyników psychologicznych:** w repozytorium i historii git nie ma żadnych realnych danych (ani surowych, ani pseudonimizowanych, ani średnich psychologicznych grup) z przeprowadzonych zajęć (`N = 17`). Opcjonalny formularz uwag dla prowadzących zbiera **wyłącznie uwagi UX/dydaktyczne i metryki techniczno-operacyjne** (zero wyników psychologicznych). Przewodnik nakazuje natychmiastowe usunięcie wierszy `t0`/`t1` zaraz po zajęciach (APA 8.07(c) i RODO).
- **W pełni symulowane dane demonstracyjne:** dane wyświetlane w trybie Demo ([`data/demo-data.json`](./data/demo-data.json)) **są w pełni symulowane (nie pochodzą od realnych uczestników)** i zawierają:
  - 48 poprawnych obserwacji w 3 grupach ilustrujących efekt oczekiwań (wyższe subiektywne pobudzenie i samoocena w grupie Kawa przy zbliżonym behawioralnym wykonaniu zadania Flankera), prawostronnie skośne mediany RT (`380–520 ms`) i efekt Flankera (`~30–60 ms`),
  - 6 celowych przypadków brzegowych testujących wszystkie gałęzie kryteriów jakości zadania Flankera (błąd instrukcji `48%` w 2-AFC, pułapka timeoutów `answered = 12 < 15` przy `total = 16` i `acc = 63%`, spam `RT = 145 ms`, pusty przebieg `0` odp., skrajny wynik `10% / −40` oraz rekord progowy `60% / 15 odp. / 180 ms`, który przechodzi),
  - 2 rekordy niesparowane oraz 1 spóźniony wpis z kolejnego dnia (`2026-12-10`) do demonstracji filtra sesji (`session_id`).

Odtworzenie symulowanego pliku lokalnie skryptem R (`scripts/generate_demo_data.R`, base R + `jsonlite`, ustalone ziarno `20261209`):
```bash
Rscript scripts/generate_demo_data.R
```

---

## 4. Field Post-Mortem — wnioski z wdrożenia salowego (`v1.0-field-study` → `v2`)

Poniższe wnioski opierają się wyłącznie na metrykach techniczno-operacyjnych i jakościowych z sesji `N = 17` (bez ujawniania realnych wyników psychologicznych grup):

1. **100% skuteczności zapisu (~100 s na uczelnianym Wi-Fi, 0 duplikatów):** przed zajęciami przeprowadziłem test obciążeniowy 20 równoległych żądań (`20/20`, `2,7–21,2 s`), dodałem losowy jitter w `postWithRetry` i naprawiłem kaskadowe timery Flankera (`respTimer`, `trialSeq`, `e.repeat`).
2. **Ochrona przed nawykową blokadą ekranu na telefonach:** świadomie zrezygnowałem z `keepalive: true` (niestabilność na przekierowaniach `302` Apps Script w Safari/WebKit) na rzecz spinnera CSS, komunikatu po 5 s, `beforeunload` czyszczonego w `finally` oraz wyświetlenia własnego wyniku Flankera dopiero po zapisie.
3. **Rozpad `localStorage` w WebView (Messenger/Teams):** u większości uczestników otwarcie linków w wbudowanych przeglądarkach zrywało `client_id`. Po wstępnej iteracji v2 z SGIC, w Fazie 0 zastąpiłem pola biograficzne autorskim niebiograficznym kodem **K5b** (3 ikony SVG + liczba 1–99; wymaga weryfikacji terenowej), ekranem oczekiwania T0 zapisującym `cid` w URL przez `history.replaceState`, detekcją WebView oraz paskiem diagnostycznym `T0 | T1 | Sparowane | Niesparowane`.
4. **~1/3 wyników wykluczonych przez kryteria jakości zadania Flankera przy normalnym RT:** wskazywało to na błędne zrozumienie instrukcji (klikanie bocznych strzałek). W v2 wydłużyłem trening do 12 prób z bramką zrozumienia (progi 9/12 i 4/6 niezgodnych) oraz dodałem jawny licznik wykluczeń na grupę na Karcie 3.
5. **Wydłużony odstęp T0→T1, spóźniony wpis po zajęciach i raport operacyjny:** dodałem w panelu wyników wyliczanie mediany `elapsed_min` (miękkie ostrzeżenie `> 30 min`), izolację sesji po `session_id`, szybki zapis append-only z deduplikacją *last-write-wins*, przycisk zamykania zapisu (*kill-switch* na `PropertiesService`) oraz dyskretny modal **„Raport techniczno-operacyjny sesji”** (wyłącznie metryki techniczne i jakościowe z maskowaniem przy `n < 3`, bez wyników psychologicznych grup).

---

## 5. Architektura i uruchamianie lokalne

Ponieważ v2 używa natywnych modułów ES (`type="module"`), uruchamiaj projekt przez lokalny serwer HTTP (nie przez `file://`):

```bash
# Budowanie czystego katalogu Blind Runnera (dist/blind-runner/ pod Cloudflare Pages)
node scripts/build-blind-runner.mjs

# Uruchomienie testów jednostkowych i audytu bezpieczeństwa (Node.js >= 18, zero zależności npm)
node --test

# Lokalny podgląd w przeglądarce
python -m http.server 8080
# Otwórz http://localhost:8080/ (Kreator Sesji Live: http://localhost:8080/?etap=kreator)
```

Pełna instrukcja wdrożenia w ścieżce **B++** ([utwórz własną kopię szablonu Arkusza `/copy` →](https://docs.google.com/spreadsheets/d/14MLuono7_JqsfoJlmqEnSrPRY4soC9F5rvU93wH19dw/copy) + hasło w `START!B2` + [Kreator Sesji Live `?etap=kreator` →](https://michal-wijas.github.io/test-poznawczy/?etap=kreator), bez konta GitHub) znajduje się na Stronie 2 [docs/przewodnik-prowadzacego.pdf](./docs/przewodnik-prowadzacego.pdf).

### Opcja Self-Hosting / Zero-Trust (własny serwer uczelniany lub fork GitHub Pages)
Instytucje wymagające zerowej zależności od wspólnego Blind Runnera mogą w 2 minuty zbudować katalog `dist/blind-runner/` (`node scripts/build-blind-runner.mjs`) i wdrożyć go na własnym Cloudflare Pages / serwerze uczelnianym (instrukcja: [docs/cloudflare-pages-setup.md](./docs/cloudflare-pages-setup.md)) albo zrobić fork tego repozytorium na GitHub Pages i wpisać `mode: 'live'` + własny `apiUrl` w `config.js`.

---

## 6. Uwagi metodologiczne, zgrzyty i kontakt

Wersja v2 powstała z poprawek po realnych wpadkach z sali — dlatego najbardziej pomagają konkretne uwagi krytyczne, błędy w procedurze, niejasne kroki w instrukcji konfiguracji oraz relacje z sesji, w których wynik wyszedł płaski albo pojawiły się problemy logistyczne.

- **Krótki, anonimowy formularz (~20 s, bez logowania i bez wymogu maila):** [Zgłoś uwagę lub zgrzyt →](https://forms.gle/u5rdB97vwg2FbgnL8)
- **Sprawy techniczne / błędy kodu:** [GitHub Issues](https://github.com/michal-wijas/test-poznawczy/issues)
- **Kontakt bezpośredni (e-mail):** przycisk *„Kopiuj adres e-mail”* w zakładce *Metodologia* w wersji [Demo na GitHub Pages](https://michal-wijas.github.io/test-poznawczy/?etap=metodologia).

---

## 7. Autorstwo, licencje i deklaracja wsparcia AI (AI Assistance Disclosure)

- **Autor:** **Michał Wijas**
- **Podwójna licencja** (szczegóły w [`LICENSE`](./LICENSE)):
  - Kod źródłowy: **MIT**
  - Dokumentacja, opisy metodologiczne, przewodnik PDF i symulowany zbiór demo: **CC BY 4.0**
  - Zależności lokalne (wyłącznie w `vendor/`, weryfikowane SHA-384, zero CDN): **Chart.js 4.4.3** (MIT) oraz **Project Nayuki QR Code generator 1.8.0** (MIT, wyłącznie w Kreatorze).
- **AI Assistance Disclosure:** koncepcja dydaktyczna, założenia metodologiczne, przeprowadzenie zajęć, analiza problemów z terenu oraz weryfikacja końcowa należą do mnie. Kod implementacyjny (HTML/CSS/JS, Google Apps Script, skrypt R, testy) oraz pierwsza redakcja dokumentacji powstały w przeważającej mierze przy użyciu narzędzi AI (Google Antigravity / Gemini) pod moim nadzorem i według mojej specyfikacji. Zgodnie ze standardami Open Science pełną odpowiedzialność za projekt ponosi autor (narzędzia AI nie są traktowane jako współautorzy).

Korzystasz z narzędzia na zajęciach? Możesz podać na slajdzie: Michał Wijas (2026), github.com/michal-wijas/test-poznawczy (metadane cytowania w pliku [`CITATION.cff`](./CITATION.cff)).
