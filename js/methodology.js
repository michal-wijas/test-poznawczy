// ============================================================================
// js/methodology.js — Zakładka „Metodologia i wnioski z wdrożenia”
// Widoczna WYŁĄCZNIE w trybie Demo (zablokowana w trybie Live)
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
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  ta.style.left = '-9999px';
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
          <li><strong>Nota metodologiczna o skalach subiektywnych:</strong> 10-punktowe skale energii, skupienia, senności, samooceny sprawności i odczucia działania kawy to <strong>niewalidowane, jednoitemowe skale dydaktyczne <em>ad hoc</em></strong> — służą wyłącznie celom demonstracyjnym na zajęciach i nie stanowią zwalidowanych narzędzi psychometrycznych. Złożony wskaźnik pobudzenia wyliczany jest jako <code>(energia + skupienie + (11 − senność)) / 3</code>.</li>
          <li><strong>Progresywny debriefing (panel wyników — Wariant B):</strong> prowadzący odsłania wykresy krok po kroku (1. zmiana pobudzenia → 2. odczucie działania kawy → 3. behawioralny wynik Flankera vs. samoocena), utrzymując napięcie poznawcze przed ujawnieniem manipulacji placebo.</li>
        </ul>

        <details class="debrief-details">
          <summary>Gotowe pytania do dyskusji ze studentami podczas debriefingu (6 pytań z puentami)</summary>
          <ol class="debrief-q-list">
            <li>
              <strong>Jeśli osoby w grupie „Kawa” zgłosiły wyraźne działanie kawy lub wzrost pobudzenia mimo braku kofeiny — czy to znaczy, że zmyślały?</strong>
              <span class="debrief-point">Puenta: Nie — oczekiwania realnie modulują subiektywne odczuwanie stanu organizmu oraz sposób, w jaki interpretujemy neutralne sygnały sensoryczne (ciepło, smak, zapach, przerwę w zajęciach).</span>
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
              <span class="debrief-point">Puenta: Kryteria jakości ustalone a priori oddzielają niezrozumienie instrukcji i przypadkowe przeklikanie od realnego wykonania zadania, a jawny licznik wykluczeń na grupę chroni przed selektywnym poprawianiem wyniku.</span>
            </li>
            <li>
              <strong>Kto wiedział, co jest w kubkach, i jak przydział naprzemienny 1–2 z rzutem monetą różni się od procedury badania klinicznego?</strong>
              <span class="debrief-point">Puenta: Na sali mamy pojedyncze zaślepienie (prowadzący wiedział, co rodzi ryzyko efektu oczekiwań badacza) oraz systematyczny przydział naprzemienny z rzutem monetą zamiast podwójnego zaślepienia i pełnej indywidualnej randomizacji z ukrytą alokacją.</span>
            </li>
            <li>
              <strong>Dlaczego ten jeden pomiar na zajęciach nie wystarcza jako formalny dowód naukowy — niezależnie od tego, czy na wykresach widać różnicę?</strong>
              <span class="debrief-point">Puenta: Mała liczebność grup oznacza duży błąd losowy i niską moc a priori przy formalnych testach, skale 1–10 są niewalidowanymi pytaniami dydaktycznymi ad hoc, a czas od spożycia i przydział systematyczny 1–2 z rzutem monetą ograniczają uogólnianie wniosków.</span>
            </li>
          </ol>
        </details>
      </section>

      <section class="method-section">
        <h2>2. Etyka, prywatność i brak realnych danych w repozytorium</h2>
        <ul>
          <li><strong>Brak publikacji realnych wyników z sali:</strong> w repozytorium ani na tej stronie nie ma surowych, pseudonimizowanych ani zagregowanych wyników psychologicznych z przeprowadzonej sesji dydaktycznej (N = 17). Przy tak małej próbie w znanej grupie studenckiej istnieje realne ryzyko reidentyfikacji, w procedurze wykorzystano manipulację placebo, a uczestnicy nie byli pytani o zgodę na upublicznienie danych (sesja miała wyłącznie charakter dydaktyczny).</li>
          <li><strong>Anonimowy kod SGIC zamiast 4 cyfr telefonu:</strong> w v2 zastąpiłem końcówkę numeru telefonu 5-znakowym kodem SGIC (2 pierwsze litery imienia matki lub dowolne 2 stałe litery + dzień urodzenia <code>01–31</code> <em>bez miesiąca</em> + ostatnia cyfra telefonu) z obowiązkowym polem „Powtórz kod” i automatyczną normalizacją polskich znaków (Ł→L).</li>
          <li><strong>Dane demonstracyjne (tryb Demo):</strong> dane wyświetlane w panelu wyników (<code>data/demo-data.json</code>) są w pełni symulowane (nie pochodzą od realnych uczestników) — obejmują 48 obserwacji w 3 grupach, 6 przypadków brzegowych testujących kryteria jakości oraz 1 spóźniony wpis z kolejnego dnia.</li>
        </ul>
      </section>

      <section class="method-section">
        <h2>3. Field Post-Mortem — wnioski techniczne i jakościowe z wdrożenia (v1 → v2)</h2>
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
          <li><strong>Błąd zrozumienia instrukcji Flankera → bramka treningowa (<em>mastery gate</em>):</strong> w v1 ok. 1/3 wyników została wykluczona przez kryteria jakości zadania Flankera przy normalnych czasach reakcji (klikanie strzałek bocznych zamiast środkowej). W v2 wydłużyłem trening z 8 do <strong>12 zbalansowanych prób</strong> (6 zgodnych + 6 niezgodnych) z progiem zaliczenia <strong>≥ 9/12 ogółem i ≥ 4/6 niezgodnych</strong> (maks. 3 podejścia; flaga <code>practice_passed</code> ma charakter informacyjny, a twarde kryteria jakości opierają się na <code>trafność ≥ 60%</code>, <code>odpowiedzi bez timeoutów ≥ 15</code> i <code>mediana RT ≥ 180 ms</code>).</li>
          <li><strong>Rozpad <code>localStorage</code> w WebView → SGIC + „Powtórz kod” + detekcja WebView:</strong> otwieranie linków T0 i T1 w różnych przeglądarkach wbudowanych niszczyło <code>client_id</code>. W v2 wprowadziłem ostrzeżenie przed WebView, kod SGIC z potwierdzeniem oraz pasek diagnostyczny <code>T0 | T1 | Sparowane | Niesparowane</code>.</li>
          <li><strong>Wydłużony odstęp T0→T1 i spóźniony wpis po zajęciach → <code>elapsed_min</code>, <code>session_id</code> i kill-switch:</strong> w v2 dodałem w panelu wyników wyliczanie mediany odstępu T0→T1 (miękkie ostrzeżenie &gt; 30 min), filtrowanie po dacie sesji <code>YYYY-MM-DD</code> oraz zamykanie zapisu jednym przyciskiem (<code>PropertiesService</code> w <code>Code.gs</code>).</li>
          <li><strong>Stabilność mobilna (iOS/Android):</strong> świadomie zrezygnowałem z <code>fetch(..., { keepalive: true })</code> ze względu na problemy przekierowań 302 Google Apps Script na Safari, zastępując je spinnerem, komunikatem po 5 s, <code>beforeunload</code> czyszczonym w <code>finally</code> oraz pokazaniem własnego wyniku po zapisie.</li>
          <li><strong>Anonimowe podsumowanie sesji w panelu wyników:</strong> dyskretny przycisk <em>„Podsumowanie sesji”</em> (obok znacznika aktualizacji, bez wpływu na rzutnik 16:9) generuje wyłącznie zagregowany raport tekstowy z odchyleniami standardowymi (<code>SD</code>), licznikiem zmian grupy T0→T1 oraz maskowaniem grup i podzbiorów przy <code>n &lt; 3</code> (zero kodów SGIC i wyników jednostkowych).</li>
        </ul>
      </section>

      <section class="method-section">
        <h2>4. Jak wdrożyć na własnych zajęciach (Tryb Live)</h2>
        <p>
          Aplikacja działa w architekturze hybrydowej bez bundlera. Aby uruchomić własną sesję w ścisłym trybie ślepym (bez banera Demo, bez tej zakładki i bez słowa „placebo” w widoku studenta), wystarczy zrobić fork repozytorium, wkleić <code>apps-script/Code.gs</code> do nowego Arkusza Google i wpisać <code>mode: 'live'</code> oraz swój <code>apiUrl</code> w pliku <code>config.js</code>. Pełna instrukcja (wraz z obejściem ekranu „Google nie zweryfikował tej aplikacji”) znajduje się w <strong>2-stronicowym przewodniku PDF</strong>.
        </p>
      </section>

      <section class="method-section">
        <h2>5. Uwagi metodologiczne, zgrzyty i kontakt</h2>
        <p>
          Wersja v2 powstała z poprawek po realnych wpadkach z sali — dlatego najbardziej pomagają mi konkretne uwagi krytyczne, błędy w procedurze, niejasne kroki konfiguracji oraz relacje z sesji, w których efekt wyszedł płaski albo coś rozjechało się logistycznie. Wystarczy jedno zdanie (bez logowania i bez podawania adresu e-mail).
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
        <p style="margin-bottom:6px">
          Korzystasz z narzędzia na zajęciach? Możesz podać na slajdzie: ${config.author} (2026), <a href="${config.repoUrl}" target="_blank" rel="noopener noreferrer" style="color:inherit">github.com/michal-wijas/test-poznawczy</a> (metadane cytowania w pliku <a href="${config.repoUrl}/blob/main/CITATION.cff" target="_blank" rel="noopener noreferrer" style="color:inherit">CITATION.cff</a>).
        </p>
        ${config.author} · Licencja: MIT (kod) + CC BY 4.0 (dokumentacja) · Wersja v2 (Demo/Live)
      </div>
    </div>
  `;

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
