// ============================================================================
// js/app.js — Główny router aplikacji (ścisła izolacja trybu Demo i Live)
// ============================================================================
import { CONFIG } from '../config.js';
import { createStorage, getActiveSessionId } from './storage.js';
import { renderT0, renderT1 } from './forms.js';
import { initDashboard } from './dashboard.js';
import { renderMethodology } from './methodology.js';

const demoBarMount = document.getElementById('demo-bar-mount');
const app = document.getElementById('app');

const isLive = CONFIG.mode === 'live';
const storage = createStorage(CONFIG);
const sessionId = getActiveSessionId(CONFIG);

if (isLive) {
  document.body.classList.add('is-live');
  document.title = 'Stymulanty a funkcje poznawcze – badanie';
} else {
  document.title = 'Stymulanty a funkcje poznawcze – Demo';
}

function navigateTo(query) {
  window.location.href = query;
}

function renderDemoBar(currentEtap) {
  if (isLive || !demoBarMount) return;
  demoBarMount.innerHTML = `
    <div class="demo-bar">
      <div class="demo-bar-left">
        <span class="demo-badge">Demo</span>
        <span>Pasek Demo (niewidoczny na sali) · dane symulowane</span>
      </div>
      <nav class="demo-bar-nav" aria-label="Nawigacja demo">
        <a href="./" class="demo-link ${!currentEtap ? 'active' : ''}">Start</a>
        <a href="?etap=wyniki" class="demo-link ${currentEtap === 'wyniki' ? 'active' : ''}">Panel wyników</a>
        <a href="?etap=metodologia" class="demo-link ${currentEtap === 'metodologia' ? 'active' : ''}">Metodologia i PDF</a>
        <button id="btn-reset-demo" type="button" class="demo-link reset">Resetuj dane demo</button>
      </nav>
    </div>
  `;

  document.getElementById('btn-reset-demo').addEventListener('click', () => {
    storage.resetDemoData();
    window.location.href = './';
  });
}

function renderLiveConfigError() {
  app.innerHTML = `
    <div class="wrap">
      <div class="card">
        <div class="alert err">
          <strong>Błąd konfiguracji trybu Live:</strong> pole <code>apiUrl</code> w pliku <code>config.js</code> jest puste.
        </div>
        <p class="sub" style="margin-bottom:0">
          W trybie <code>live</code> aplikacja nie przełącza się automatycznie na tryb Demo, aby wykluczyć ujawnienie procedury uczestnikom na sali. Uzupełnij <code>apiUrl</code> w <code>config.js</code> lub zmień <code>mode</code> na <code>'demo'</code>.
        </p>
      </div>
    </div>
  `;
}

function renderLiveStudentMenu() {
  const stages = Array.isArray(CONFIG.liveMenuStages) && CONFIG.liveMenuStages.length
    ? CONFIG.liveMenuStages
    : ['t0', 't1'];
  const showT0 = stages.includes('t0');
  const showT1 = stages.includes('t1');

  app.innerHTML = `
    <div class="wrap">
      <div class="card">
        <h1>Badanie: Stymulanty a funkcje poznawcze</h1>
        <p class="sub">${showT0 && showT1 ? 'Wybierz etap badania:' : 'Kliknij poniżej, aby rozpocząć:'}</p>
        <div class="opt-grid" style="gap:10px">
          ${showT0 ? `<a href="?etap=t0" class="btn">Część 1 – pomiar bazowy (T0)</a>` : ''}
          ${showT1 ? `<a href="?etap=t1" class="btn">Część 2 – zadanie uwagi i skale (T1)</a>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderDemoForkLanding() {
  app.innerHTML = `
    <div class="wrap wide">
      <div class="fork-hero">
        <h1>Stymulanty a funkcje poznawcze</h1>
        <p class="sub">
          Interaktywne narzędzie dydaktyczno-eksperymentalne (zadanie Flankera + pomiar T0/T1 + panel wyników na żywo).<br>
          Wybierz ścieżkę, w której chcesz przetestować aplikację:
        </p>
      </div>

      <div class="fork-grid">
        <div class="fork-card accent">
          <div>
            <span class="fork-tag">Ścieżka 1 · Pełne doświadczenie</span>
            <h2>Przejdź jak uczestnik (bez spoilera)</h2>
            <p class="sub">Biała karta pokazuje dokładnie widok studenta na sali (bez spoilera); zewnętrzny panel Demo pod spodem pozwala przyspieszyć 15-minutową przerwę i na końcu odkryć ujawnienie procedury.</p>
            <ul class="fork-list">
              <li>Pomiar bazowy T0 z anonimowym kodem <strong>SGIC</strong> i potwierdzeniem</li>
              <li>Przycisk <strong>„Symuluj upływ 15 min”</strong> (realistyczny odstęp T0→T1)</li>
              <li>Zadanie <strong>Flankera</strong> (12 prób treningowych z bramką + szybki test 15 s lub 45 s)</li>
              <li>Skale końcowe T1, <strong>debriefing</strong> i Twój własny wynik w panelu wyników</li>
            </ul>
          </div>
          <div class="fork-actions">
            <a href="?etap=t0" class="btn">Rozpocznij jako uczestnik (Część 1) →</a>
          </div>
        </div>

        <div class="fork-card">
          <div>
            <span class="fork-tag research">Ścieżka 2 · Dla badaczy i prowadzących</span>
            <h2>Tryb badacza / Podgląd wyników</h2>
            <p class="sub">Natychmiastowy dostęp do w pełni symulowanych wyników (nie pochodzą od realnych uczestników), narzędzi jakości danych i dokumentacji wdrożeniowej.</p>
            <ul class="fork-list">
              <li>Odblokowany <strong>panel wyników</strong> (stopniowe odsłanianie wykresów 1 → 2 → 3)</li>
              <li>Przełącznik <strong>filtra jakości Flankera</strong> (6 przypadków brzegowych), spójna próba i filtr sesji</li>
              <li>Szybki podgląd Flankera z możliwością pominięcia treningu</li>
              <li>Zakładka <strong>Metodologia i Field Post-Mortem</strong> + przewodnik PDF (2 str. A4)</li>
            </ul>
          </div>
          <div class="fork-actions">
            <a href="?etap=wyniki" class="btn secondary">Otwórz panel wyników</a>
            <a href="?etap=t1&podglad=badacz" class="opt-btn">Szybki podgląd zadania Flankera</a>
            <a href="?etap=metodologia" class="opt-btn">Metodologia, wnioski z wdrożenia i PDF</a>
          </div>
        </div>
      </div>

      <p class="small-note" style="text-align:center;margin-top:16px">
        Autor: ${CONFIG.author} · Licencja: MIT (kod) + CC BY 4.0 (dokumentacja) · Tryb Demo używa wyłącznie w pełni symulowanych danych (nie pochodzą od realnych uczestników).
      </p>
    </div>
  `;
}

// ============================================================================
// URUCHOMIENIE ROUTERA
// ============================================================================
const params = new URLSearchParams(window.location.search);
const etap = (params.get('etap') || '').toLowerCase();
const isResearcherPreview = !isLive && (params.get('podglad') || '').toLowerCase() === 'badacz';

if (isLive && !CONFIG.apiUrl) {
  renderLiveConfigError();
} else {
  renderDemoBar(etap);

  if (etap === 't0') {
    renderT0({ app, config: CONFIG, storage, sessionId, onNavigate: navigateTo });
  } else if (etap === 't1') {
    renderT1({
      app,
      config: CONFIG,
      storage,
      sessionId,
      allowSkipPractice: isResearcherPreview,
      onNavigate: navigateTo
    });
  } else if (etap === 'wyniki') {
    initDashboard({ app, config: CONFIG, storage });
  } else if (etap === 'metodologia' && !isLive) {
    renderMethodology({ app, config: CONFIG, onNavigate: navigateTo });
  } else if (isLive) {
    renderLiveStudentMenu();
  } else {
    renderDemoForkLanding();
  }
}
