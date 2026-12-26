// ============================================================================
// js/methodology.js — Zakładka „Metodologia i wnioski z wdrożenia”
// Widoczna WYŁĄCZNIE w trybie Demo (ładowana leniwie, zablokowana w trybie Live)
// ============================================================================

const FEEDBACK_FORM_URL = 'https://forms.gle/u5rdB97vwg2FbgnL8';

function buildContactEmail() {
  const local = ['michal', 'wijas', '2'].join('.');
  const domain = ['gmail', 'com'].join('.');
  return `${local}@${domain}`;
}

async function copyTextWithFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      // fallback poniżej
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.className = 'sr-copy-ta';
  document.body.appendChild(ta);
  ta.focus({ preventScroll: true });
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (_) {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

export function renderMethodology({ app, config, onNavigate }) {
  const issuesUrl = `${config.repoUrl}/issues`;

  app.innerHTML = `
    <div class="method-wrap">
      <div class="method-header">
        <h1>Metodologia i wnioski z wdrożenia salowego</h1>
        <p class="sub">
          Otwarte narzędzie dydaktyczne do przeprowadzania na żywo (na smartfonach uczestników) demonstracji wpływu manipulacji oczekiwaniami (efektu placebo kofeiny) na subiektywne poczucie pobudzenia w zestawieniu z behawioralnym wykonaniem zmodyfikowanego zadania Flankera.
        </p>
        <div class="method-actions">
          <a href="./docs/przewodnik-prowadzacego.pdf" target="_blank" rel="noopener noreferrer" class="btn">Pobierz przewodnik dla prowadzącego (PDF, 2 str. A4)</a>
          <button id="m-go-creator" type="button" class="opt-btn">Kreator Sesji Live (QR)</button>
          <button id="m-go-dash" type="button" class="opt-btn">Otwórz panel wyników (Demo)</button>
          <button id="m-go-part" type="button" class="opt-btn">Przejdź jak uczestnik</button>
          <a href="${config.repoUrl}" target="_blank" rel="noopener noreferrer" class="opt-btn">Kod źródłowy na GitHubie</a>
        </div>
      </div>

      <section class="method-section">
        <h2>1. Paradygmat poznawczy i konstrukcja pomiaru</h2>
        <p>
          Procedura łączy schemat powtarzanego pomiaru (<strong>przydział naprzemienny 1–2 z rzutem monetą → T0 przed kubkami z wolnymi rękami → przerwa 15–20 min → T1 po napoju</strong>) z mobilną adaptacją <strong>zadania uwagi selektywnej Flankera</strong>:
        </p>
        <ul>
          <li><strong>Zadanie Flankera:</strong> wzorowane na klasycznym paradygmacie <em>Eriksen, B. A., &amp; Eriksen, C. W. (1974). Effects of noise letters upon the identification of a target letter in a nonsearch task. Perception &amp; Psychophysics, 16(1), 143–149. DOI: 10.3758/BF03203267</em>. Uczestnik wskazuje kierunek środkowej strzałki w rzędzie 5 strzałek (próby zgodne i niezgodne), przy limicie 45 s i punktacji netto (+1 za poprawną odpowiedź, −1 za błąd lub brak reakcji &gt; 1500 ms).</li>
          <li><strong>Okno 15–20 min i heterogeniczność telefonów:</strong> choć farmakologiczny szczyt stężenia kofeiny w osoczu przypada zwykle później (ok. 30–60 min), wchłanianie startuje po ~15–20 min, a oczekiwania działają natychmiast — dlatego okno 15–20 min dobrze uwidacznia komponent oczekiwań. Różne rozmiary i odświeżanie ekranów smartfonów stanowią dodatkowy punkt dydaktyczny o błędzie pomiaru i zmiennych zakłócających.</li>
          <li><strong>Nota metodologiczna o skalach subiektywnych:</strong> 10-punktowe skale energii, skupienia, senności, samooceny sprawności i odczucia działania kawy to <strong>niewalidowane, jednoitemowe skale dydaktyczne <em>ad hoc</em></strong> — służą wyłącznie celom demonstracyjnym na zajęciach i nie stanowią zwalidowanych narzędzi psychometrycznych. Złożony wskaźnik pobudzenia wyliczany jest jako <code>(energia + skupienie + (11 − senność)) / 3</code>.</li>
          <li><strong>Progresywny debriefing (panel wyników — Wariant B):</strong> prowadzący odsłania wykresy krok po kroku (1. zmiana pobudzenia → 2. odczucie działania kawy → 3. behawioralny wynik Flankera vs. samoocena), utrzymując napięcie poznawcze przed ujawnieniem manipulacji placebo.</li>
        </ul>

        <details class="debrief-details">
          <summary>Gotowe pytania do dyskusji ze studentami podczas debriefingu (6 pytań z puentami)</summary>
          <ol class="debrief-q-list">
            <li>
              <strong>Jeśli osoby w grupie „Kawa” zgłosiły wyraźne działanie kawy lub wzrost pobudzenia mimo braku kofeiny — czy to znaczy, że zmyślały?</strong>
              <span class="debrief-point">Puenta: Nie — oczekiwania realnie modulują subiektywne odczuwanie stanu organizmu (predykcyjne przetwarzanie mózgu) oraz interpretację neutralnych sygnałów sensorycznych (ciepło, smak, zapach, przerwę w zajęciach).</span>
            </li>
            <li>
              <strong>Czy w tej grupie subiektywna ocena sprawności (Wykres 3 po prawej) idzie w parze z behawioralnym wynikiem w 45-sekundowym zadaniu ze strzałkami (Wykres 3 po lewej)?</strong>
              <span class="debrief-point">Puenta: Nawet gdy oczekiwania podnoszą poczucie własnej skuteczności, nie muszą przekładać się na wynik w zadaniu czasowym łączącym szybkość i dokładność odpowiedzi — choć w małej grupie oba wykresy mogą układać się różnie przez zmienność losową.</span>
            </li>
            <li>
              <strong>Dlaczego grupa „Bez napoju” jest domyślnie ukryta na wykresach i nie stanowi równoważnej grupy kontrolnej dla „Kawy”?</strong>
              <span class="debrief-point">Puenta: To grupa z autoselekcją (inne nawyki kofeinowe, przeciwwskazania lub poziom wyjściowy), dlatego właściwe porównanie eksperymentalne dotyczy grup „Kawa” i „Woda”.</span>
            </li>
            <li>
              <strong>Co zmienia odznaczenie „Filtra jakości Flankera” na Wykresie 3 i dlaczego pomijamy wyniki z trafnością &lt; 60%, liczbą odpowiedzi &lt; 15 lub przy <code>mediana RT &lt; 180 ms</code>?</strong>
              <span class="debrief-point">Puenta: Kryteria jakości ustalone a priori oddzielają nietypowe wzorce techniczne lub odwrócenie zasady instrukcji (częste na ekranie telefonu) od typowego wykonania zadania, a jawny licznik wykluczeń na grupę chroni przed selektywnym poprawianiem wyniku.</span>
            </li>
            <li>
              <strong>Kto wiedział, co jest w kubkach, i jak przydział naprzemienny 1–2 z rzutem monetą różni się od procedury badania klinicznego?</strong>
              <span class="debrief-point">Puenta: Na sali mamy pojedyncze zaślepienie (prowadzący wiedział, co rodzi ryzyko efektu oczekiwań badacza) oraz systematyczny przydział naprzemienny z rzutem monetą zamiast podwójnego zaślepienia i pełnej indywidualnej randomizacji z ukrytą alokacją.</span>
            </li>
            <li>
              <strong>Dlaczego ten jeden pomiar na zajęciach nie wystarcza jako formalny dowód naukowy — niezależnie od tego, czy na wykresach widać różnicę?</strong>
              <span class="debrief-point">Puenta: Mała liczebność grup oznacza duży błąd losowy i niską moc a priori przy formalnych testach, skale 1–10 są niewalidowanymi pytaniami dydaktycznymi ad hoc, a czas od spożycia, heterogeniczność telefonów i przydział systematyczny ograniczają uogólnianie wniosków.</span>
            </li>
          </ol>
        </details>
      </section>

      <section class="method-section">
        <h2>2. Etyka, prywatność (RODO) i brak realnych danych w repozytorium</h2>
        <ul>
          <li><strong>Brak publikacji i brak zbierania realnych wyników psychologicznych:</strong> w repozytorium nie ma surowych, pseudonimizowanych ani zagregowanych wyników psychologicznych z przeprowadzonej sesji dydaktycznej (N = 17). Również formularz uwag po sesji zbiera <strong>wyłącznie uwagi UX/dydaktyczne oraz metryki techniczno-operacyjne</strong> (zero średnich psychologicznych grup).</li>
          <li><strong>Niebiograficzny kod K5b zamiast SGIC (schemat autorski):</strong> przy 15-minutowej przerwie T0→T1 zrezygnowano z biograficznego kodu SGIC (inicjały matki, dzień urodzenia, cyfra telefonu) na rzecz autorskiego, <strong>niebiograficznego kodu ikoniczno-liczbowego K5b</strong> (3 z 16 ikon inline SVG + ulubiona liczba 1–99 bez daty urodzenia, np. <code>KOT-RAK-KLU-24</code>), opartego na przesłankach z psychologii poznawczej i HCI — <strong>nie jest to jeszcze empirycznie zwalidowany standard i wymaga weryfikacji terenowej</strong>. Parowanie realizuje 5-warstwowa kaskada ścisłego parowania 1-do-1 przy zaokrąglaniu znaczników czasu do pełnych minut.</li>
          <li><strong>Ochrona dobrowolności, zdrowia i usuwanie danych:</strong> ekran T0 informuje wprost o pełnej dobrowolności i kodowanym charakterze pomiaru; przewodnik PDF zawiera skrypt wykluczeń medycznych, zasady BHP/alergenów (100% czysta czarna kawa bezkofeinowa, zakaz kawy zbożowej/glutenu i suplementów), protokół awaryjnego debriefingu (nocebo / wyjście w przerwie) oraz nakaz natychmiastowego usunięcia wierszy <code>t0</code>/<code>t1</code> zaraz po zajęciach (APA 8.07(c) + RODO).</li>
          <li><strong>Dane demonstracyjne (tryb Demo):</strong> dane wyświetlane w panelu wyników (<code>data/demo-data.json</code>) są w pełni symulowane (nie pochodzą od realnych uczestników) — obejmują 48 obserwacji głównych, 6 przypadków brzegowych testujących kryteria jakości, 2 rekordy niesparowane oraz 1 spóźniony wpis z kolejnego dnia.</li>
        </ul>
      </section>

      <section class="method-section">
        <h2>3. Field Post-Mortem — wnioski techniczne i jakościowe z wdrożenia (v1 → v2 / Faza 0)</h2>
        <p class="small-note">Poniższe metryki obejmują wyłącznie aspekty operacyjne i jakość pomiaru z wdrożenia salowego (N = 17), bez wyników psychologicznych grup:</p>
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-val">100%</div>
            <div class="kpi-lbl">skuteczności zapisu (N = 17 w ~100 s na uczelnianym Wi-Fi, 0 duplikatów)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-val">~1/3</div>
            <div class="kpi-lbl">wyników wykluczonych przez kryteria jakości zadania Flankera przy normalnym RT (błąd instrukcji)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-val">WebView</div>
            <div class="kpi-lbl">rozpad <code>localStorage</code> w większości sesji (Messenger/Teams)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-val">20 / 20</div>
            <div class="kpi-lbl">test obciążeniowy przed salą (losowy jitter w <code>postWithRetry</code>)</div>
          </div>
        </div>
        <ul>
          <li><strong>Błąd zrozumienia instrukcji Flankera → bramka treningowa (<em>mastery gate</em>):</strong> 12 zbalansowanych prób (6 zgodnych + 6 niezgodnych) z progiem <strong>≥ 9/12 ogółem i ≥ 4/6 niezgodnych</strong> (maks. 3 podejścia; flaga <code>practice_passed</code> ma charakter informacyjny, a twardy filtr Karty 3 opiera się na <code>trafność ≥ 60%</code>, <code>odpowiedzi bez timeoutów ≥ 15</code> i <code>mediana RT ≥ 180 ms</code>).</li>
          <li><strong>Rozpad <code>localStorage</code> w WebView → kod K5b + 5-warstwowa kaskada 1-do-1 + backup <code>cid</code> w URL:</strong> zastąpienie biograficznego SGIC niebiograficznym kodem 3 z 16 ikon SVG + liczba 1–99, ekran oczekiwania T0 z zapisem <code>cid</code> przez <code>history.replaceState</code>, czyszczenie <code>localStorage</code> po T1 oraz link „Nowa osoba na tym telefonie”.</li>
          <li><strong>Utwardzenie AppSec (Faza 0):</strong> dyrektywa <code>/** @OnlyCurrentDoc */</code> w <code>Code.gs</code>, auto-ukrywanie hasła z <code>START!B2</code> (hash SHA-256 + sól w <code>PropertiesService</code>) + rate-limit w <code>CacheService</code>, <code>POST admin_fetch</code> z <code>credentials: 'omit'</code>, lokalny leniwie ładowany <code>vendor/chart.umd.min.js</code> (0 KB na telefonach studentów), ścisłe CSP (<code>script-src 'self'</code>, <code>style-src 'self'</code>) i pełne renderowanie DOM bez <code>innerHTML</code> dla danych z serwera.</li>
          <li><strong>Raport techniczno-operacyjny sesji:</strong> dyskretny przycisk w panelu wyników generuje wyłącznie metryki techniczne (liczba par per warstwa K5b, duplikaty retry, wykluczenia Flankera z maskowaniem <code>n &lt; 3</code>) — bez żadnych wyników psychologicznych grup.</li>
        </ul>
      </section>

      <section class="method-section">
        <h2>4. Jak wdrożyć na własnych zajęciach (Tryb Live — B++ bez GitHuba)</h2>
        <p>
          W architekturze <strong>B++</strong> prowadzący nie potrzebuje konta na GitHubie: kopiuje wzorcowy Arkusz Google (<code>/copy</code> z gotowym <code>Code.gs</code> i dyrektywą <code>@OnlyCurrentDoc</code>), wpisuje jednorazowe hasło w <code>START!B2</code>, wdraża Web App (<em>Wykonaj jako: Ja</em>, <em>Kto ma dostęp: Każdy</em> — bez klikania „Udostępnij”!) i wkleja adres <code>/exec</code> do <strong>Kreatora Sesji Live</strong> (<code>?etap=kreator</code>), który sprawdza połączenie i generuje lokalne kody QR wskazujące na neutralny <strong>Blind Runner</strong> (<code>/uwaga/v2/?etap=t0#s=&lt;SCRIPT_ID&gt;</code>). Dla uczelni wymagających pełnego self-hostingu nadal dostępna jest opcja własnego forka (szczegóły w <code>README.md</code>). Pełna instrukcja mieści się w <strong>2-stronicowym przewodniku PDF</strong>.
        </p>
      </section>

      <section class="method-section">
        <h2>5. Uwagi metodologiczne, zgrzyty i kontakt</h2>
        <p>
          Narzędzie rozwija się w oparciu o realne uwagi krytyczne, błędy w procedurze, niejasne kroki konfiguracji i zgrzyty logistyczne. Wystarczy jedno zdanie (bez logowania i bez podawania adresu e-mail).
        </p>
        <div class="contact-actions">
          <a href="${FEEDBACK_FORM_URL}" target="_blank" rel="noopener noreferrer" class="btn">Zgłoś uwagę lub zgrzyt (~20 s, bez logowania) →</a>
          <button id="m-copy-email" type="button" class="opt-btn">Kopiuj adres e-mail</button>
          <a href="${issuesUrl}" target="_blank" rel="noopener noreferrer" class="contact-subtle-link">GitHub Issues</a>
        </div>
        <div id="m-copy-status" class="copy-status" role="status" aria-live="polite"></div>
      </section>

      <section class="method-section">
        <h2>6. Autorstwo, licencje i deklaracja użycia AI (AI Assistance Disclosure)</h2>
        <ul>
          <li><strong>Autor:</strong> ${config.author}</li>
          <li><strong>Podwójna licencja:</strong> kod źródłowy udostępniany na licencji <strong>MIT</strong>; dokumentacja, opisy metodologiczne i materiały dydaktyczne (w tym przewodnik PDF) na licencji <strong>CC BY 4.0</strong>.</li>
          <li><strong>AI Assistance Disclosure:</strong> koncepcja dydaktyczna, założenia metodologiczne, przeprowadzenie zajęć, analiza problemów z terenu oraz weryfikacja końcowa należą do mnie. Kod implementacyjny (HTML/CSS/JS, Google Apps Script, skrypt R, testy) oraz pierwsza redakcja dokumentacji powstały w przeważającej mierze przy użyciu narzędzi AI (Google Antigravity / Gemini) pod moim nadzorem i według mojej specyfikacji. Zgodnie ze standardami Open Science pełną odpowiedzialność za projekt ponosi autor (narzędzia AI nie są traktowane jako współautorzy).</li>
        </ul>
      </section>

      <div class="method-footer">
        <p class="mb-6">
          Korzystasz z narzędzia na zajęciach? Możesz podać na slajdzie: ${config.author} (2026), <a href="${config.repoUrl}" target="_blank" rel="noopener noreferrer" class="link-inherit">github.com/michal-wijas/test-poznawczy</a> (metadane cytowania w pliku <a href="${config.repoUrl}/blob/main/CITATION.cff" target="_blank" rel="noopener noreferrer" class="link-inherit">CITATION.cff</a>).
        </p>
        ${config.author} · Licencja: MIT (kod) + CC BY 4.0 (dokumentacja) · Wersja v2 (Demo/Live · Faza 0)
      </div>
    </div>
  `;

  document.getElementById('m-go-creator').addEventListener('click', () => onNavigate('?etap=kreator'));
  document.getElementById('m-go-dash').addEventListener('click', () => onNavigate('?etap=wyniki'));
  document.getElementById('m-go-part').addEventListener('click', () => onNavigate('?etap=t0'));

  const copyBtn = document.getElementById('m-copy-email');
  const copyStatus = document.getElementById('m-copy-status');
  if (copyBtn && copyStatus) {
    copyBtn.addEventListener('click', async () => {
      const email = buildContactEmail();
      const copied = await copyTextWithFallback(email);
      if (copied) {
        copyBtn.textContent = 'Skopiowano e-mail ✓';
        copyStatus.textContent = `Skopiowano do schowka: ${email}`;
      } else {
        copyStatus.textContent = `Adres e-mail: ${email}`;
      }
    });
  }
}
