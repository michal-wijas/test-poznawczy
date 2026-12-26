// ============================================================================
// js/app.js — Główny router aplikacji (ścisła izolacja trybu Demo i Live,
// leniwe ładowanie dashboard.js, methodology.js, creator.js, demo-ui.js, demo-storage.js)
// ============================================================================
import { CONFIG } from '../config.js';
import { createLiveStorage, getActiveSessionId } from './storage.js';
import { renderT0, renderT1 } from './forms.js';

const demoBarMount = document.getElementById('demo-bar-mount');
const app = document.getElementById('app');

const isLive = CONFIG.mode === 'live';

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

  let storage;
  let demoUi = null;
  let runtimeConfig = CONFIG;

  if (isLive) {
    storage = createLiveStorage(CONFIG);
  } else {
    const [{ createDemoStorage }, demoMod] = await Promise.all([
      import('./demo-storage.js'),
      import('./demo-ui.js')
    ]);
    demoUi = demoMod;
    runtimeConfig = { ...CONFIG, defaultSessionId: CONFIG.demoSessionId || '2026-12-09' };
    storage = createDemoStorage(runtimeConfig);
    demoUi.renderDemoBar({ mountEl: demoBarMount, currentEtap: etap, storage });
  }

  const sessionId = getActiveSessionId(runtimeConfig);

  if (etap === 't0') {
    renderT0({ app, config: runtimeConfig, storage, sessionId, demoUi, onNavigate: navigateTo });
  } else if (etap === 't1') {
    renderT1({
      app,
      config: runtimeConfig,
      storage,
      sessionId,
      allowSkipPractice: isResearcherPreview,
      demoUi,
      onNavigate: navigateTo
    });
  } else if (etap === 'wyniki') {
    const { initDashboard } = await import('./dashboard.js');
    await initDashboard({
      app,
      config: runtimeConfig,
      storage,
      viewMeta: demoUi ? demoUi.DEMO_DASHBOARD_META : null
    });
  } else if (etap === 'kreator' && !isLive) {
    const { renderCreator } = await import('./creator.js');
    renderCreator({ app, config: runtimeConfig, onNavigate: navigateTo });
  } else if (etap === 'metodologia' && !isLive) {
    const { renderMethodology } = await import('./methodology.js');
    renderMethodology({ app, config: runtimeConfig, onNavigate: navigateTo });
  } else if (isLive) {
    renderLiveStudentMenu();
  } else if (demoUi) {
    demoUi.renderDemoForkLanding({ app, config: runtimeConfig });
  }
}

boot();
