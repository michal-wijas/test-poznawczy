# Zasady projektu `test-poznawczy`

## 0. Pierwszeństwo decyzji użytkownika
- Bieżąca decyzja użytkownika w rozmowie **zawsze** ma pierwszeństwo przed tym plikiem.
- Jeśli polecenie zmienia którąś z poniższych zasad, wykonaj je i na końcu zapytaj krótko, czy zaktualizować plik reguł — nie cofaj zmian po cichu w kolejnych sesjach.

## 1. Prywatność, RODO i uczciwość metodologiczna
- **Zero danych biograficznych i cech widocznych na sali** (brak daty urodzenia, inicjałów, danych z USOS, koloru oczu itp.).
- W interfejsie studenta nie obiecuj prawnie pełnej „anonimowości” w trakcie zajęć — używaj sformułowania o pomiarze kodowanym (bez imienia i nazwiska).
- **Uczciwość metodologiczna:** nie nazywaj autorskich rozwiązań (w tym schematu kodowania K5b) „zwalidowanym narzędziem / SGIC” — opisuj je jako rozwiązania projektowe oparte na przesłankach z literatury, wymagające weryfikacji terenowej.
- Raport operacyjny (B1) zawiera wyłącznie metryki techniczno-operacyjne, nigdy wyników psychologicznych grup ani kodów uczestników.

## 2. Separacja studenta i bezpieczeństwo frontendu
- Pliki ładowane przez studentów (i katalog wynikowy Blind Runnera) nie mogą zawierać żadnych spoilerów manipulacji (`placebo`, `bezkofein`, `decaf`, `debrief`, `manipulacj`, `forms.gle`), linków do GitHuba ani modułów Demo/Metodologii.
- **Zero zewnętrznych CDN-ów i zewnętrznych API** — biblioteki (Chart.js, generator QR) wyłącznie lokalnie w `vendor/` z weryfikacją hasha.
- Ścisłe CSP: zero atrybutów inline `style="..."`, zero `innerHTML` z danymi użytkownika/serwera (wyłącznie DOM + `textContent`), `credentials: 'omit'` we wszystkich `fetch`.

## 3. Pułapki techniczne (GAS i parowanie)
- W `apps-script/Code.gs` zachowuj `/** @OnlyCurrentDoc */` w linii 1 oraz neutralizację Formula Injection wyłącznie dla stringów (nie zamieniaj liczb ujemnych w tekst).
- `Utilities.computeDigest` w GAS zwraca podpisane bajty `-128..127` — zawsze stosuj `(b & 0xff)` i testuj na podpisanych bajtach w `node:vm`.
- Parowanie w `stats.js` wyłącznie **wzajemnie jednoznaczne 1-do-1** (bez zachłannego parowania i bez fuzzy matchingu na polach liczbowych).

## 4. Dokumentacja i nawyki pracy (Self-Audit)
- Przy edycji `docs/przewodnik-prowadzacego.html` pilnuj zwięzłego układu A4 bez pustych przepełnień (domyślnie 3 strony A4; pytaj przed zwiększeniem liczby stron).
- Przed przedstawieniem nowego planu implementacji lub zakończeniem kodowania wykonaj krótką auto-recenzję (Red Team) pod kątem punktów 1–3 i wskaż ewentualne ryzyka brzegowe.
- Po każdej zmianie kodu uruchom `node --test` i napraw błędy przed oddaniem wyniku; nie zostawiaj w `git status` tymczasowych kluczy, testowych URL-i ani skryptów pomocniczych.
