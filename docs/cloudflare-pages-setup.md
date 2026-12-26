# Jednorazowa konfiguracja Blind Runnera na Cloudflare Pages

Ten przewodnik służy **wyłącznie autorowi / administratorowi** hostującemu wspólny, w 100% ślepy interfejs dla studentów (`/uwaga/v2/`). Prowadzący zajęcia nie potrzebują konta Cloudflare ani GitHuba.

## 1. Wybór neutralnej nazwy projektu
- Utwórz darmowy projekt w **Cloudflare Dashboard → Workers & Pages → Create → Pages**.
- Wybierz neutralną nazwę projektu **bez nazwiska i bez słów zdradzających manipulację**, np. `uwaga-formularz` lub `zadanie-uwagi` → otrzymasz adres `https://<nazwa>.pages.dev/uwaga/v2/`.
- **Ważne:** wejście na goły adres `https://<nazwa>.pages.dev/` wyświetla wyłącznie neutralną zaślepkę (bez linków i bez odniesień do projektu).

## 2. Dwie metody publikacji (bez GitHub Actions)

### Opcja A — Natywna integracja Cloudflare Pages z Git (zalecana)
1. Połącz repozytorium z projektem Cloudflare Pages.
2. Ustaw konfigurację buildu:
   - **Build command:** `node scripts/build-blind-runner.mjs`
   - **Build output directory:** `dist/blind-runner`
   - **Node version:** zmienna środowiskowa `NODE_VERSION = 20` (lub `18`).
   - *(Opcjonalnie)* **Kontakt techniczny do modalu Prywatność:** ustaw zmienną środowiskową `BLIND_PRIVACY_EMAIL = <neutralny-email-techniczny>` (jeśli pusta, modal nie wyświetla żadnego adresu e-mail ani placeholdera).
3. Zapisz i uruchom pierwszy deploy. Skrypt `build-blind-runner.mjs` automatycznie sprawdza SHA-384 lokalnego Chart.js i blokuje build, jeśli w katalogu wynikowym pojawi się jakikolwiek ślad spoilera lub link do GitHuba.

### Opcja B — Ręczny Direct Upload (bez podpinania repozytorium)
1. Lokalnie uruchom:
   ```bash
   node scripts/build-blind-runner.mjs
   ```
   *(Z opcjonalnym kontaktem technicznym w PowerShell: `$env:BLIND_PRIVACY_EMAIL='kontakt@twoja-domena.pl'; node scripts/build-blind-runner.mjs`)*
2. W Cloudflare Pages wybierz **Direct Upload** i przeciągnij zawartość katalogu `dist/blind-runner/`.

## 3. Ustawienia prywatności i dostępności na uczelniach (OBOWIĄZKOWE)
- **Wyłącz Cloudflare Web Analytics** (zero skryptów analitycznych, pełna zgodność z CSP i notą Prywatność).
- **Wyłącz Bot Fight Mode / Managed Challenges** dla tej domeny (chroni przed fałszywym CAPTCHA/Turnstile, gdy 30 telefonów studentów łączy się jednocześnie z tego samego uczelnianego adresu NAT Wi-Fi).
- **Weryfikacja nagłówków HTTP (`_headers`):** po deployu uruchom w terminalu:
  ```bash
  curl -I https://<nazwa>.pages.dev/uwaga/v2/
  ```
  Potwierdź obecność nagłówków: `content-security-policy` (z `frame-ancestors 'none'`), `x-frame-options: DENY`, `x-robots-tag: noindex, nofollow`, `referrer-policy: no-referrer`, `x-content-type-options: nosniff`.

## 4. Checklista przed podpięciem do `config.js` i opcjonalna domena własna
1. Sprawdź w sieci uczelnianej **`eduroam`**, czy subdomena `*.pages.dev` nie jest blokowana przez lokalny filtr DNS (jeśli uczelnia blokuje `.pages.dev`, podepnij w panelu Cloudflare Pages własną tanią neutralną domenę).
2. Wygeneruj w Kreatorze (`?etap=kreator`) kod QR dla T0 i przetestuj skanowanie na iOS Camera, Android Camera oraz kliknięcie linku z `#s=<SCRIPT_ID>` w MS Teams / Messengerze.
3. Wpisz docelowy adres `https://<domena>/uwaga/v2/` w polu `blindRunnerUrl` w głównym [config.js](../config.js).
