# Specyfikacja wzorcowego szablonu Arkusza Google (`/copy`)

Ten dokument opisuje jednorazowe przygotowanie wzorcowego Arkusza Google przez autora projektu, tak aby prowadzący zajęcia mogli tworzyć własną prywatną kopię jednym kliknięciem (`.../copy`) — bez ręcznego kopiowania `Code.gs` ani zakładania konta na GitHubie.

## 1. Zakładka `START` (układ komórek)
Utwórz nowy Arkusz Google o neutralnym tytule (np. `Szablon – Zadanie uwagi (v2)`), zmień nazwę pierwszej zakładki na dokładnie **`START`** i sformatuj układ następująco:

| Komórka | Zawartość | Formatowanie |
|---|---|---|
| `A1:B1` (scalone) | `⛔ NIE KLIKAJ NIEBIESKIEGO PRZYCISKU „UDOSTĘPNIJ” (SHARE) W PRAWYM GÓRNYM ROGU! Twój Arkusz musi pozostać PRYWATNY.` | Czerwone tło (`#fef2f2`), ciemny czerwony pogrubiony tekst (`#991b1b`), zawijanie tekstu |
| `A2` | `Hasło do panelu wyników (min. 8 znaków):` | Pogrubione, wyrównanie do prawej |
| **`B2`** | `WPISZ_HASLO_TUTAJ` | **OBOWIĄZKOWO: Formatuj → Liczba → Zwykły tekst (`@`)**, wyraźna ramka, żółte tło (`#fffbeb`) |
| `A3:B3` (scalone) | `Wpisz jednorazowe hasło (min. 8 znaków — NIE używaj hasła do Gmaila ani USOS). Przy pierwszym teście połączenia skrypt zapisze hash SHA-256 i automatycznie ukryje hasło w B2. Aby zmienić hasło, po prostu wpisz nowe w B2.` | Szary tekst pomocniczy, zawijanie tekstu |
| `A5:B5` (scalone) | `Krok 1: Wpisz własne hasło w komórce B2 powyżej (min. 8 znaków).` | Zwykły tekst |
| `A6:B6` (scalone) | `Krok 2: Menu górne → Rozszerzenia → Apps Script → Wdróż → Nowe wdrożenie → Aplikacja internetowa (Wykonaj jako: Ja | Kto ma dostęp: Każdy) → skopiuj link /exec.` | Zwykły tekst |
| `A7:B7` (scalone) | `Krok 3: Wklej link /exec do Kreatora Sesji Live, kliknij „Sprawdź połączenie” i wygeneruj kody QR.` | Zwykły tekst |
| `A9:B9` (scalone) | `PO ZAJĘCIACH (RODO / etyka): zamknij zapis w panelu, kliknij Wyloguj i usuń wszystkie wiersze danych z zakładek t0 i t1 (zostaw wiersz 1 z nagłówkami). NIE pokazuj tej zakładki na rzutniku!` | Pogrubione ostrzeżenie (`#fff7ed`) |

- **Nie twórz** ręcznie zakładek `t0` ani `t1` — `Code.gs` utworzy je automatycznie z nagłówkami i formatem `@` przy pierwszym zapisie.

## 2. Podpięcie skryptu `apps-script/Code.gs`
1. W tym wzorcowym Arkuszu otwórz **Rozszerzenia → Apps Script**.
2. Usuń domyślny pusty kod i wklej **całą** zawartość [apps-script/Code.gs](../apps-script/Code.gs) (upewnij się, że linia 1 to `/** @OnlyCurrentDoc */`).
3. Zapisz projekt (np. jako `Backend zadania uwagi v2`). **Nie musisz** wdrażać Web App na samym szablonie — każdy prowadzący wdroży go na swojej prywatnej kopii.

## 3. Udostępnienie szablonu wyłącznie w trybie `/copy`
1. Na **wzorcowym** (pustym!) Arkuszu kliknij *Udostępnij* → *Dostęp ogólny*: **Każdy mający link → Przeglądający** (wyłącznie do odczytu — nikt nie może edytować oryginału).
2. Z adresu `https://docs.google.com/spreadsheets/d/<TEMPLATE_ID>/edit...` utwórz link kopiowania:
   ```text
   https://docs.google.com/spreadsheets/d/<TEMPLATE_ID>/copy
   ```
3. Wklej ten link do pola `sheetTemplateCopyUrl` w [config.js](../config.js) (pojawi się automatycznie w Kreatorze Sesji Live).
