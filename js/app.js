// ============================================================================
// js/app.js — Główny router aplikacji (ścisła izolacja trybu Demo i Live,
// leniwe ładowanie dashboard.js, methodology.js i demo-ui.js)
// ============================================================================
import { CONFIG } from '../config.js';
import { createStorage, getActiveSessionId } from './storage.js';
import { renderT0, renderT1 } from './forms.js';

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

function renderLiveConfigError() {
  app.innerHTML = `
    <div class="wrap">
      <div class="card">
        <div class="alert err">
          <strong>Błąd konfiguracji trybu Live:</strong> pole <code>apiUrl</code> w pliku <code>config.js</code> jest puste.
        </div>
        <p class="sub mb-0">
          Uzupełnij adres Web App (<code>/exec</code>) w <code>config.js</code> lub przełącz konfigurację na tryb demonstracyjny.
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
        <div class="opt-grid gap-10">
          ${showT0 ? '<a href="?etap=t0" class="btn">Część 1 – pomiar bazowy (T0)</a>' : ''}
          ${showT1 ? '<a href="?etap=t1" class="btn">Część 2 – zadanie uwagi i skale (T1)</a>' : ''}
        </div>
      </div>
    </div>
  `;
}

async function boot() {
  const params = new URLSearchParams(window.location.search);
  const etap = (params.get('etap') || '').toLowerCase();
  const isResearcherPreview = !isLive && (params.get('podglad') || '').toLowerCase() === 'badacz';

  if (isLive && !CONFIG.apiUrl) {
    renderLiveConfigError();
    return;
  }

  let demoUi = null;
  if (!isLive) {
    demoUi = await import('./demo-ui.js');
    demoUi.renderDemoBar({ mountEl: demoBarMount, currentEtap: etap, storage });
  }

  if (etap === 't0') {
    renderT0({ app, config: CONFIG, storage, sessionId, demoUi, onNavigate: navigateTo });
  } else if (etap === 't1') {
    renderT1({
      app,
      config: CONFIG,
      storage,
      sessionId,
      allowSkipPractice: isResearcherPreview,
      demoUi,
      onNavigate: navigateTo
    });
  } else if (etap === 'wyniki') {
    const { initDashboard } = await import('./dashboard.js');
    await initDashboard({ app, config: CONFIG, storage });
  } else if (etap === 'metodologia' && !isLive) {
    const { renderMethodology } = await import('./methodology.js');
    renderMethodology({ app, config: CONFIG, onNavigate: navigateTo });
  } else if (isLive) {
    renderLiveStudentMenu();
  } else if (demoUi) {
    demoUi.renderDemoForkLanding({ app, config: CONFIG });
  }
}

boot();
