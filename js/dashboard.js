// ============================================================================
// js/dashboard.js — Panel wyników na żywo (Wariant B: odsłanianie 1 → 2 → 3)
// Ładowany leniwie (0 KB na telefonach studentów), z lokalnym Chart.js (lazy),
// pełnym renderowaniem DOM/textContent (zero Stored XSS), przyciskiem Wyloguj
// i wyłącznie techniczno-operacyjnym raportem dla formularza B1.
// ============================================================================
import {
  buildAnonymousSessionSummary,
  fmt,
  isValidSessionId,
  mean,
  pairAndAggregate,
  sanitizeCoffeeCues
} from './stats.js';
import { getAdminKey, setAdminKey, clearAdminKey } from './storage.js';

let chartJsLoadPromise = null;

function ensureChartJsLoaded() {
  if (typeof window !== 'undefined' && typeof window.Chart === 'function') {
    return Promise.resolve(window.Chart);
  }
  if (!chartJsLoadPromise) {
    chartJsLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('../vendor/chart.umd.min.js', import.meta.url).href;
      script.async = true;
      script.onload = () => {
        if (typeof window.Chart === 'function') resolve(window.Chart);
        else reject(new Error('Nie udało się zainicjalizować biblioteki wykresów (Chart.js).'));
      };
      script.onerror = () => {
        chartJsLoadPromise = null;
        reject(new Error('Nie udało się wczytać lokalnej biblioteki wykresów (./vendor/chart.umd.min.js).'));
      };
      document.head.appendChild(script);
    });
  }
  return chartJsLoadPromise;
}

export async function initDashboard({ app, config, storage, viewMeta = null }) {
  const ns = storage.namespace;
  if (!storage.requiresAuth()) {
    await renderDashboard({ app, config, storage, adminKey: '', initialData: null, viewMeta });
    return;
  }

  const savedKey = getAdminKey(ns);
  if (!savedKey) {
    renderDashboardLogin({ app, config, storage, viewMeta });
    return;
  }
  await renderDashboard({ app, config, storage, adminKey: savedKey, initialData: null, viewMeta });
}

function renderDashboardLogin({ app, config, storage, viewMeta = null, initialError = '' }) {
  const ns = storage.namespace;
  app.innerHTML = `
    <div class="wrap">
      <div class="card">
        <h1>Panel wyników – logowanie</h1>
        <p class="sub">Dostęp wyłącznie dla prowadzącego badanie (hasło z komórki <code>START!B2</code>).</p>
        <form id="admin-login-form" autocomplete="off">
          <div class="field">
            <label class="q" for="inp-admin-key">Hasło dostępu</label>
            <input id="inp-admin-key" type="password" placeholder="Wpisz hasło prowadzącego" autocomplete="one-time-code" />
          </div>
          <div id="login-err" class="alert err hidden"></div>
          <button id="btn-admin-login" type="submit" class="btn">Otwórz panel</button>
        </form>
      </div>
    </div>
  `;

  const form = document.getElementById('admin-login-form');
  const keyInput = document.getElementById('inp-admin-key');
  const errBox = document.getElementById('login-err');
  const btnLogin = document.getElementById('btn-admin-login');

  const showErr = (msg) => {
    errBox.textContent = msg;
    errBox.classList.remove('hidden');
  };

  if (initialError) {
    showErr(initialError);
  }

  keyInput.focus();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.add('hidden');
    const key = keyInput.value.trim();
    if (!key) return showErr('Wpisz hasło dostępu.');

    btnLogin.disabled = true;
    btnLogin.textContent = 'Sprawdzanie…';
    try {
      const data = await storage.fetchDataset(key);
      setAdminKey(key, ns);
      await renderDashboard({ app, config, storage, adminKey: key, initialData: data, viewMeta });
    } catch (err) {
      if (err && err.authFailed) {
        clearAdminKey(ns);
        showErr(err.message || 'Błędne hasło dostępu. Spróbuj ponownie.');
      } else {
        showErr('Nie udało się połączyć z serwerem: ' + (err ? err.message : 'błąd sieci'));
      }
      btnLogin.disabled = false;
      btnLogin.textContent = 'Otwórz panel';
      keyInput.focus();
      keyInput.select();
    }
  });
}

async function renderDashboard({ app, config, storage, adminKey, initialData, viewMeta = null }) {
  const isLiveMode = storage.requiresAuth();
  const ns = storage.namespace;
  const groupKeys = config.groups.map((g) => g.key);
  const stimGroup = config.groups.find((g) => g.isStimulant) || config.groups[0];
  const waterGroup = config.groups.find((g) => !g.isStimulant && !g.nonRandomized) || config.groups[1];
  const nonRandGroup = config.groups.find((g) => g.nonRandomized) || config.groups[2];

  app.innerHTML = `
    <div class="dash-wrap">
      <div class="dash-head">
        <div class="dash-title">
          <h1 id="dash-heading">Wyniki eksperymentu na żywo</h1>
          <div class="dash-meta-line">
            <span id="dash-updated" class="sub">Ładowanie danych...</span>
            <span class="dash-meta-sep" aria-hidden="true">·</span>
            <button id="btn-summary" type="button" class="btn-link-subtle" disabled>Raport techniczny sesji</button>
          </div>
        </div>
        <div class="dash-controls">
          <label>Sesja:
            <select id="sel-session" class="dash-select" aria-label="Wybierz sesję">
              <option value="ALL">Wszystkie</option>
            </select>
          </label>
          <label class="chk-muted"><input id="chk-only-paired" type="checkbox" /> Tylko sparowane T0+T1</label>
          <label><input id="chk-show-none" type="checkbox" /> „Bez napoju”</label>
          ${isLiveMode ? '<label><input id="chk-auto" type="checkbox" /> Auto (10 s)</label>' : ''}
          <button id="btn-killswitch" type="button" class="btn-sm btn-open" title="Otwiera lub zamyka przyjmowanie nowych odpowiedzi" disabled>Zapis: OTWARTY</button>
          <button id="btn-step" type="button" class="btn-sm btn-step">Odsłoń dalej (1/3) →</button>
          <button id="btn-refresh" type="button" class="btn-sm">Odśwież</button>
          ${isLiveMode ? '<button id="btn-logout" type="button" class="btn-sm btn-logout" title="Czyści hasło z tej karty i wraca do logowania">Wyloguj</button>' : ''}
        </div>
      </div>

      <div id="dash-pills" class="pills"></div>
      <div id="dash-mode-banner" class="alert warn hidden"></div>
      <div id="dash-err" class="alert err hidden"></div>

      <div class="dash-grid">
        <div class="dash-card" id="card-1">
          <div class="card-content">
            <h2>1. Średnia zmiana pobudzenia (po − przed)</h2>
            <div class="chart-box"><canvas id="ch-delta"></canvas></div>
            <div id="stat-delta"></div>
          </div>
        </div>

        <div class="dash-card is-masked" id="card-2" data-step="2">
          <div class="card-content">
            <h2 id="card-2-title">2. Odczucie działania kawy (skala 1–10)</h2>
            <div class="chart-box"><canvas id="ch-coffee"></canvas></div>
            <div id="stat-coffee"></div>
          </div>
          <div class="card-cover">
            <div class="cover-num">Wykres 2</div>
            <div class="cover-hint">Kliknij lub naciśnij → / Spację, aby odsłonić</div>
          </div>
        </div>

        <div class="dash-card span-2 is-masked" id="card-3" data-step="3">
          <div class="card-content">
            <div class="dash-card-head">
              <h2>3. Behawioralny wynik zadania (Flanker) vs. subiektywna ocena sprawności</h2>
              <div class="card3-filter-inline">
                <span id="card3-excl-badge" class="excl-badge hidden"></span>
                <label><input id="chk-filter-flanker" type="checkbox" checked /> Filtr jakości Flankera</label>
              </div>
            </div>
            <div class="dash-subgrid">
              <div>
                <h3>Wynik testu Flankera (poprawne − błędy/timeouty)</h3>
                <div class="chart-box"><canvas id="ch-flanker"></canvas></div>
                <div id="stat-flanker"></div>
              </div>
              <div>
                <h3>Subiektywna sprawność w zadaniu (1–10)</h3>
                <div class="chart-box"><canvas id="ch-subj"></canvas></div>
                <div id="stat-subj"></div>
              </div>
            </div>
          </div>
          <div class="card-cover">
            <div class="cover-num">Wykres 3</div>
            <div class="cover-hint">Kliknij lub naciśnij → / Spację, aby odsłonić</div>
          </div>
        </div>
      </div>
      <div id="flanker-filter-note" class="filter-note is-empty"></div>
    </div>

    <div id="summary-modal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="summary-modal-title">
      <div class="modal-dialog">
        <div class="modal-head">
          <h2 id="summary-modal-title">Raport techniczno-operacyjny sesji</h2>
          <button id="btn-summary-close" type="button" class="modal-close" aria-label="Zamknij okno">✕</button>
        </div>
        <div class="alert ok summary-trust">
          Wyłącznie metryki techniczno-operacyjne — zero wyników psychologicznych grup, zero kodów uczestników (podzbiory z n &lt; 3 są maskowane).
        </div>
        <textarea id="summary-textarea" class="summary-textarea" readonly rows="12" aria-label="Tekst raportu techniczno-operacyjnego sesji"></textarea>
        <div class="modal-actions">
          <button id="btn-copy-summary" type="button" class="btn">Kopiuj do schowka</button>
          <button id="btn-summary-done" type="button" class="btn outline">Zamknij</button>
        </div>
        <div id="summary-copy-status" class="copy-status" role="status" aria-live="polite"></div>
        <div id="summary-footer-slot"></div>
      </div>
    </div>
  `;

  if (viewMeta && viewMeta.heading) {
    document.getElementById('dash-heading').textContent = viewMeta.heading;
  }
  const summaryFooterSlot = document.getElementById('summary-footer-slot');
  if (viewMeta && viewMeta.summaryFooterNote) {
    const noteBox = document.createElement('div');
    noteBox.className = 'alert info summary-footer-note';
    noteBox.textContent = viewMeta.summaryFooterNote;
    summaryFooterSlot.appendChild(noteBox);
  } else if (isLiveMode && config.feedbackFormUrl) {
    const p = document.createElement('p');
    p.className = 'summary-feedback-note';
    p.appendChild(document.createTextNode('Po zajęciach (opcjonalnie): możesz wkleić powyższe metryki techniczne i dopisać 1–2 zdania uwag o konfiguracji lub zgrzytach w '));
    const a = document.createElement('a');
    a.href = config.feedbackFormUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'krótkim, anonimowym formularzu uwag (~20 s, bez logowania) →';
    p.appendChild(a);
    p.appendChild(document.createTextNode('.'));
    summaryFooterSlot.appendChild(p);
  }

  document.getElementById('card-2-title').textContent =
    `2. Odczucie działania kawy (grupa ${stimGroup.label}, skala 1–10)`;

  const charts = {};
  let lastData = null;
  let autoTimer = null;
  let revealStep = 1;
  let selectedSession = null;
  let acceptingResponses = true;
  let summaryOpen = false;
  let pointerDownInsideDialog = false;

  const card2 = document.getElementById('card-2');
  const card3 = document.getElementById('card-3');
  const btnStep = document.getElementById('btn-step');
  const btnKill = document.getElementById('btn-killswitch');
  const btnLogout = document.getElementById('btn-logout');
  const selSession = document.getElementById('sel-session');
  const btnSummary = document.getElementById('btn-summary');
  const summaryModal = document.getElementById('summary-modal');
  const summaryDialog = summaryModal.querySelector('.modal-dialog');
  const summaryTextarea = document.getElementById('summary-textarea');
  const btnSummaryClose = document.getElementById('btn-summary-close');
  const btnSummaryDone = document.getElementById('btn-summary-done');
  const btnCopySummary = document.getElementById('btn-copy-summary');
  const summaryCopyStatus = document.getElementById('summary-copy-status');

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  function cleanupDashboard() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    window.removeEventListener('keydown', onDashKey);
    Object.keys(charts).forEach(destroyChart);
  }

  function openSummaryModal() {
    if (!lastData) return;
    const reportText = buildAnonymousSessionSummary({
      t0Rows: lastData.t0,
      t1Rows: lastData.t1,
      sessionId: selectedSession || 'ALL',
      bannerText: (viewMeta && viewMeta.summaryBanner) || '',
      modeLabel: (viewMeta && viewMeta.summaryModeLabel) || 'Live',
      config
    });
    summaryTextarea.value = reportText;
    btnCopySummary.textContent = 'Kopiuj do schowka';
    summaryCopyStatus.textContent = '';
    pointerDownInsideDialog = false;
    summaryOpen = true;
    summaryModal.classList.remove('hidden');
    btnCopySummary.focus();
  }

  function closeSummaryModal() {
    if (!summaryOpen) return;
    pointerDownInsideDialog = false;
    summaryOpen = false;
    summaryModal.classList.add('hidden');
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  btnSummary.addEventListener('click', (e) => {
    e.currentTarget.blur();
    openSummaryModal();
  });

  btnSummaryClose.addEventListener('click', closeSummaryModal);
  btnSummaryDone.addEventListener('click', closeSummaryModal);
  if (summaryDialog) {
    summaryDialog.addEventListener('click', (e) => e.stopPropagation());
  }
  summaryModal.addEventListener('pointerdown', (e) => {
    pointerDownInsideDialog = Boolean(summaryDialog && summaryDialog.contains(e.target));
  });
  summaryModal.addEventListener('click', (e) => {
    if (!pointerDownInsideDialog && e.target === summaryModal) {
      closeSummaryModal();
    }
    pointerDownInsideDialog = false;
  });

  btnCopySummary.addEventListener('click', async () => {
    const text = summaryTextarea.value;
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (_) {
        copied = false;
      }
    }
    if (!copied) {
      summaryTextarea.focus();
      summaryTextarea.select();
      summaryTextarea.setSelectionRange(0, text.length);
      try {
        copied = document.execCommand('copy');
      } catch (_) {
        copied = false;
      }
    }
    if (copied) {
      btnCopySummary.textContent = 'Skopiowano ✓';
      summaryCopyStatus.textContent = 'Raport skopiowany do schowka.';
    } else {
      summaryCopyStatus.textContent = 'Zaznacz tekst w polu powyżej i skopiuj ręcznie (Ctrl+C).';
    }
  });

  if (btnLogout) {
    btnLogout.addEventListener('click', () => {
      cleanupDashboard();
      clearAdminKey(ns);
      renderDashboardLogin({ app, config, storage, viewMeta });
    });
  }

  function updateKillSwitchUI() {
    if (acceptingResponses) {
      btnKill.textContent = 'Zapis: OTWARTY';
      btnKill.className = 'btn-sm btn-open';
    } else {
      btnKill.textContent = 'Zapis: ZAMKNIĘTY';
      btnKill.className = 'btn-sm btn-closed';
    }
  }

  function applyRevealStep(step) {
    revealStep = Math.max(1, Math.min(3, step));
    card2.classList.toggle('is-masked', revealStep < 2);
    card3.classList.toggle('is-masked', revealStep < 3);

    if (revealStep < 3) {
      btnStep.textContent = `Odsłoń dalej (${revealStep}/3) →`;
      btnStep.classList.remove('is-done');
    } else {
      btnStep.textContent = 'Ukryj 2–3';
      btnStep.classList.add('is-done');
    }
  }

  btnStep.addEventListener('click', (e) => {
    applyRevealStep(revealStep < 3 ? revealStep + 1 : 1);
    e.currentTarget.blur();
  });

  [card2, card3].forEach((cardEl) => {
    cardEl.addEventListener('click', () => {
      if (cardEl.classList.contains('is-masked')) {
        const targetStep = Number(cardEl.dataset.step);
        applyRevealStep(Math.max(revealStep, targetStep));
      }
    });
  });

  function onDashKey(e) {
    if (summaryOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSummaryModal();
      }
      return;
    }
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
      if (revealStep < 3) {
        e.preventDefault();
        applyRevealStep(revealStep + 1);
      } else if (e.key === ' ') {
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      if (revealStep > 1) {
        e.preventDefault();
        applyRevealStep(revealStep - 1);
      }
    }
  }
  window.addEventListener('keydown', onDashKey);

  applyRevealStep(1);

  const toTwoLines = (lbl) => {
    const s = String(lbl);
    const mNone = s.match(/^Bez napoju\s*\(nielos\.\)\s*\((n=\d+)\)$/);
    if (mNone) return ['Bez napoju', `(nielos., ${mNone[1]})`];
    const m = s.match(/^(.+?)\s*\((n=\d+)\)$/);
    if (m) return [m[1], `(${m[2]})`];
    return s;
  };

  const barValueLabels = {
    id: 'barValueLabels',
    afterDatasetsDraw(chart, _args, opts) {
      if (!opts) return;
      const { ctx } = chart;
      const dec = opts.decimals ?? 1;
      const showPlus = !!opts.showPlus;
      const hideZero = !!opts.hideZero;
      const meta = chart.getDatasetMeta(0);
      const data = chart.data.datasets[0]?.data || [];

      ctx.save();
      ctx.font = '700 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';

      meta.data.forEach((bar, i) => {
        const raw = data[i];
        if (raw === null || raw === undefined || Number.isNaN(Number(raw))) return;
        const val = Number(raw);
        if (hideZero && val === 0) return;

        const rounded = Math.abs(val) < (0.5 / Math.pow(10, dec)) ? 0 : val;
        const sign = (showPlus && rounded > 0) ? '+' : '';
        const text = sign + rounded.toFixed(dec).replace('.', ',');

        if (rounded < 0) {
          ctx.textBaseline = 'top';
          ctx.fillText(text, bar.x, bar.y + 5);
        } else {
          ctx.textBaseline = 'bottom';
          ctx.fillText(text, bar.x, bar.y - 5);
        }
      });
      ctx.restore();
    }
  };

  function populateSessionDropdown(data) {
    const rawSessions = Array.isArray(data.sessions) ? data.sessions : [];
    const sessions = rawSessions
      .map((s) => String(s || '').trim())
      .filter((s) => isValidSessionId(s));
    const defaultCandidate = String(data.default_session || '').trim();
    const defaultSess = isValidSessionId(defaultCandidate)
      ? defaultCandidate
      : (sessions[0] || 'ALL');

    if (selectedSession === null) {
      selectedSession = defaultSess;
    }

    selSession.replaceChildren();
    sessions.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      selSession.appendChild(opt);
    });
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'Wszystkie sesje';
    selSession.appendChild(allOpt);

    if (sessions.includes(selectedSession) || selectedSession === 'ALL') {
      selSession.value = selectedSession;
    } else {
      selectedSession = defaultSess;
      selSession.value = selectedSession;
    }
  }

  function renderPills(agg, nStim, nWater, nNone, elapsedLabel) {
    const pillsEl = document.getElementById('dash-pills');
    pillsEl.replaceChildren();

    const defs = [
      { text: `T0: ${agg.t0Count}`, cls: 'pill' },
      { text: `T1: ${agg.t1Count}`, cls: 'pill' },
      { text: `Sparowane: ${agg.pairedCount}`, cls: 'pill' },
      { text: `Niesparowane: ${agg.unpairedCount}`, cls: agg.unpairedCount > 0 ? 'pill warn-pill' : 'pill' },
      { text: elapsedLabel, cls: agg.elapsedWarning ? 'pill warn-pill' : 'pill' },
      { text: `${stimGroup.label}: ${nStim}`, cls: 'pill coffee' },
      { text: `${waterGroup.label}: ${nWater}`, cls: 'pill water' },
      { text: `${nonRandGroup.label}: ${nNone}`, cls: 'pill none' }
    ];

    for (const d of defs) {
      const sp = document.createElement('span');
      sp.className = d.cls;
      sp.textContent = d.text;
      pillsEl.appendChild(sp);
    }
  }

  function renderStatCoffee(coffeeRows, meanCoffee, ge5, pctGe5, topCues) {
    const el = document.getElementById('stat-coffee');
    el.replaceChildren();

    if (!coffeeRows.length) {
      el.textContent = 'Brak jeszcze odpowiedzi z grupy Kawa.';
      return;
    }

    const addStrong = (txt) => {
      const s = document.createElement('strong');
      s.textContent = txt;
      el.appendChild(s);
    };

    addStrong(`n\u00A0=\u00A0${coffeeRows.length}`);
    el.appendChild(document.createTextNode(' | Średnia:\u00A0'));
    addStrong(`${fmt(meanCoffee, 1)}/10`);
    el.appendChild(document.createTextNode(' | Ocena\u00A0≥\u00A05:\u00A0'));
    addStrong(`${ge5}/${coffeeRows.length}\u00A0(${pctGe5}%)`);

    if (topCues.length) {
      el.appendChild(document.createElement('br'));
      el.appendChild(document.createTextNode('Najczęstsze wskazania: ' + topCues.join(', ')));
    }
  }

  function buildAndDraw(data, ChartCtor) {
    lastData = data;
    btnSummary.disabled = false;
    btnKill.disabled = false;
    acceptingResponses = data.accepting_responses !== false;
    updateKillSwitchUI();
    populateSessionDropdown(data);

    const onlyPaired = document.getElementById('chk-only-paired').checked;
    const filterFlanker = document.getElementById('chk-filter-flanker').checked;
    const showNone = document.getElementById('chk-show-none').checked;

    const agg = pairAndAggregate(data.t0, data.t1, {
      sessionId: selectedSession || 'ALL',
      onlyPaired,
      filterFlanker,
      quality: config.quality,
      groupKeys,
      allowedCues: config.cueOptions
    });

    const nStim = (agg.byGroup[stimGroup.key] || []).length;
    const nWater = (agg.byGroup[waterGroup.key] || []).length;
    const nNone = (agg.byGroup[nonRandGroup.key] || []).length;

    const elapsedLabel = Number.isFinite(agg.medianElapsedMin)
      ? `Mediana T0→T1: ${fmt(agg.medianElapsedMin, 0)} min${agg.elapsedWarning ? ' ⚠ (>30 min)' : ''}`
      : 'Mediana T0→T1: –';

    renderPills(agg, nStim, nWater, nNone, elapsedLabel);

    const isModeB = nWater === 0 && nStim > 0;
    const banner = document.getElementById('dash-mode-banner');
    if (isModeB) {
      banner.textContent = 'Tryb B (brak wylosowanej grupy Woda): wykresy pokazują grupę Kawa na tle nielosowanej grupy „Bez napoju”.';
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    const groupsToPlot = [];
    groupsToPlot.push({ key: stimGroup.key, name: stimGroup.label, color: stimGroup.color });
    if (!isModeB) {
      groupsToPlot.push({ key: waterGroup.key, name: waterGroup.label, color: waterGroup.color });
    }
    if (isModeB || showNone) {
      groupsToPlot.push({
        key: nonRandGroup.key,
        name: nonRandGroup.nonRandomized ? `${nonRandGroup.label} (nielos.)` : nonRandGroup.label,
        color: nonRandGroup.color
      });
    }

    // --- Wykres 1: Zmiana pobudzenia ---
    const dLabels = [], dVals = [], dColors = [], t0Info = [];
    groupsToPlot.forEach((g) => {
      const paired = (agg.byGroup[g.key] || []).filter((m) => Number.isFinite(m.delta));
      const mDelta = mean(paired.map((m) => m.delta));
      const mT0 = mean(paired.map((m) => m.arousal_t0));
      dLabels.push(`${g.name} (n=${paired.length})`);
      dVals.push(Number.isFinite(mDelta) ? mDelta : 0);
      dColors.push(g.color);
      const sign = Number.isFinite(mDelta) && mDelta >= 0.05 ? '+' : '';
      t0Info.push(`${g.name}: T0\u00A0=\u00A0${fmt(mT0, 1)}, Δ\u00A0=\u00A0${sign}${fmt(mDelta, 1)}`);
    });

    destroyChart('delta');
    charts.delta = new ChartCtor(document.getElementById('ch-delta'), {
      type: 'bar',
      data: {
        labels: dLabels.map(toTwoLines),
        datasets: [{ data: dVals, backgroundColor: dColors, borderRadius: 6, maxBarThickness: 72 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20, bottom: 4 } },
        plugins: { legend: { display: false }, barValueLabels: { decimals: 1, showPlus: true } },
        scales: {
          x: { ticks: { padding: 6, maxRotation: 0, minRotation: 0, color: '#0f172a', font: { size: 12, weight: '600' } }, grid: { display: false } },
          y: {
            suggestedMin: -2,
            suggestedMax: 2,
            title: { display: true, text: 'Zmiana (pkt, 1–10)', color: '#334155', font: { size: 11, weight: '600' } },
            ticks: { stepSize: 1, color: '#334155', font: { size: 11 } },
            grid: {
              color: (ctx) => (ctx.tick && ctx.tick.value === 0 ? '#334155' : '#e2e8f0'),
              lineWidth: (ctx) => (ctx.tick && ctx.tick.value === 0 ? 2 : 1)
            }
          }
        }
      },
      plugins: [barValueLabels]
    });
    document.getElementById('stat-delta').textContent = 'Bazowe pobudzenie (T0) i zmiana: ' + t0Info.join(' | ');

    // --- Wykres 2: Odczucie działania kawy ---
    const stimRows = agg.byGroup[stimGroup.key] || [];
    const coffeeRows = stimRows.filter((m) => Number.isFinite(m.coffee_effect));
    const counts = Array(10).fill(0);
    let ge5 = 0;
    coffeeRows.forEach((m) => {
      const v = Math.round(m.coffee_effect);
      if (v >= 1 && v <= 10) counts[v - 1]++;
      if (m.coffee_effect >= 5) ge5++;
    });
    const meanCoffee = mean(coffeeRows.map((m) => m.coffee_effect));
    const pctGe5 = coffeeRows.length ? Math.round((ge5 / coffeeRows.length) * 100) : 0;

    const cueCounts = new Map();
    stimRows.forEach((m) => {
      sanitizeCoffeeCues(m.coffee_cues, config.cueOptions).forEach((c) => {
        if (c && c !== config.noEffectCue) {
          cueCounts.set(c, (cueCounts.get(c) || 0) + 1);
        }
      });
    });
    const topCues = Array.from(cueCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([label, cnt]) => `${label} (${cnt})`);

    destroyChart('coffee');
    charts.coffee = new ChartCtor(document.getElementById('ch-coffee'), {
      type: 'bar',
      data: {
        labels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
        datasets: [{ data: counts, backgroundColor: stimGroup.color, borderRadius: 6, maxBarThickness: 40 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18 } },
        plugins: { legend: { display: false }, barValueLabels: { decimals: 0, hideZero: true } },
        scales: {
          x: {
            title: { display: true, text: 'Ocena działania (1–10)', color: '#334155', font: { size: 11, weight: '600' } },
            ticks: { color: '#0f172a', font: { size: 12, weight: '600' } },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            suggestedMax: Math.max(2, ...counts) + 1,
            title: { display: true, text: 'Liczba osób', color: '#334155', font: { size: 11, weight: '600' } },
            ticks: { stepSize: 1, precision: 0, color: '#334155', font: { size: 11 } },
            grid: { color: '#e2e8f0' }
          }
        }
      },
      plugins: [barValueLabels]
    });
    renderStatCoffee(coffeeRows, meanCoffee, ge5, pctGe5, topCues);

    // --- Wykres 3a & 3b: Flanker vs. subiektywna sprawność ---
    const fLabels = [], fVals = [], fColors = [], fMeta = [];
    const sLabels = [], sVals = [], sColors = [], sMeta = [];
    let excludedTotal = 0;
    const exclParts = [];

    groupsToPlot.forEach((g) => {
      const eligible = agg.flankerRowsByGroup[g.key] || [];
      const excl = agg.excludedByGroup[g.key] || 0;
      if (filterFlanker && excl > 0) {
        excludedTotal += excl;
        exclParts.push(`${g.key}: ${excl}`);
      }

      const rowsF = eligible.filter((m) => Number.isFinite(m.flanker_net));
      const mNet = mean(rowsF.map((m) => m.flanker_net));
      const mAcc = mean(rowsF.map((m) => m.flanker_acc_pct));
      const mRt = mean(rowsF.map((m) => m.flanker_med_rt_ms));
      fLabels.push(`${g.name} (n=${rowsF.length})`);
      fVals.push(Number.isFinite(mNet) ? mNet : 0);
      fColors.push(g.color);
      fMeta.push(`${g.name}: śr.\u00A0${fmt(mNet, 1)}\u00A0pkt (trafność\u00A0${fmt(mAcc, 0)}%, RT\u00A0${fmt(mRt, 0)}\u00A0ms)`);

      const rowsS = eligible.filter((m) => Number.isFinite(m.perf_subj));
      const mSubj = mean(rowsS.map((m) => m.perf_subj));
      sLabels.push(`${g.name} (n=${rowsS.length})`);
      sVals.push(Number.isFinite(mSubj) ? mSubj : 0);
      sColors.push(g.color);
      sMeta.push(`${g.name}: śr.\u00A0${fmt(mSubj, 1)}\u00A0/\u00A010`);
    });

    const badgeEl = document.getElementById('card3-excl-badge');
    const noteEl = document.getElementById('flanker-filter-note');
    if (filterFlanker && excludedTotal > 0) {
      const breakdown = exclParts.join(', ');
      badgeEl.textContent = `Wykluczone: ${excludedTotal} (${breakdown})`;
      badgeEl.classList.remove('hidden');
      noteEl.textContent = `Pominięto na Karcie 3: ${excludedTotal} (${breakdown}) — kryteria filtra: trafność < ${config.quality.minAccPct}%, < ${config.quality.minAnswered} odp. bez timeoutów lub RT < ${config.quality.minMedianRtMs} ms.`;
      noteEl.classList.remove('is-empty');
    } else {
      badgeEl.textContent = '';
      badgeEl.classList.add('hidden');
      noteEl.textContent = '';
      noteEl.classList.add('is-empty');
    }

    destroyChart('flanker');
    charts.flanker = new ChartCtor(document.getElementById('ch-flanker'), {
      type: 'bar',
      data: {
        labels: fLabels.map(toTwoLines),
        datasets: [{ data: fVals, backgroundColor: fColors, borderRadius: 6, maxBarThickness: 72 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18 } },
        plugins: { legend: { display: false }, barValueLabels: { decimals: 1 } },
        scales: {
          x: { ticks: { maxRotation: 0, minRotation: 0, color: '#0f172a', font: { size: 12, weight: '600' } }, grid: { display: false } },
          y: {
            beginAtZero: true,
            grace: '20%',
            title: { display: true, text: 'Wynik (pkt)', color: '#334155', font: { size: 11, weight: '600' } },
            ticks: { stepSize: 10, color: '#334155', font: { size: 11 } },
            grid: { color: '#e2e8f0' }
          }
        }
      },
      plugins: [barValueLabels]
    });
    document.getElementById('stat-flanker').textContent = fMeta.join(' | ');

    destroyChart('subj');
    charts.subj = new ChartCtor(document.getElementById('ch-subj'), {
      type: 'bar',
      data: {
        labels: sLabels.map(toTwoLines),
        datasets: [{ data: sVals, backgroundColor: sColors, borderRadius: 6, maxBarThickness: 72 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20 } },
        plugins: { legend: { display: false }, barValueLabels: { decimals: 1 } },
        scales: {
          x: { ticks: { maxRotation: 0, minRotation: 0, color: '#0f172a', font: { size: 12, weight: '600' } }, grid: { display: false } },
          y: { min: 1, max: 10, ticks: { stepSize: 1, color: '#334155', font: { size: 11 } }, grid: { color: '#e2e8f0' } }
        }
      },
      plugins: [barValueLabels]
    });
    document.getElementById('stat-subj').textContent = sMeta.join(' | ');
  }

  let ChartCtor = null;
  try {
    ChartCtor = await ensureChartJsLoaded();
  } catch (err) {
    const errEl = document.getElementById('dash-err');
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
    return;
  }

  async function fetchAndRender() {
    const errEl = document.getElementById('dash-err');
    const updEl = document.getElementById('dash-updated');
    errEl.classList.add('hidden');
    try {
      const data = await storage.fetchDataset(adminKey);
      if (storage.requiresAuth()) setAdminKey(adminKey, ns);
      const now = new Date();
      updEl.textContent = 'Ostatnia aktualizacja: ' + now.toLocaleTimeString('pl-PL');
      buildAndDraw(data, ChartCtor);
    } catch (err) {
      if (err && err.authFailed) {
        cleanupDashboard();
        clearAdminKey(ns);
        renderDashboardLogin({
          app,
          config,
          storage,
          viewMeta,
          initialError: err.message || 'Błędne hasło dostępu. Zaloguj się ponownie.'
        });
        return;
      }
      errEl.textContent = 'Nie udało się pobrać danych: ' + err.message;
      errEl.classList.remove('hidden');
    }
  }

  btnKill.addEventListener('click', async (e) => {
    const nextState = !acceptingResponses;
    btnKill.disabled = true;
    try {
      const res = await storage.setAcceptingResponses(adminKey, nextState);
      acceptingResponses = res.accepting_responses;
      if (lastData) lastData.accepting_responses = acceptingResponses;
      updateKillSwitchUI();
    } catch (err) {
      const errEl = document.getElementById('dash-err');
      errEl.textContent = 'Nie udało się przełączyć stanu zapisu: ' + err.message;
      errEl.classList.remove('hidden');
    } finally {
      btnKill.disabled = false;
      btnKill.blur();
    }
  });

  document.getElementById('btn-refresh').addEventListener('click', (e) => {
    fetchAndRender();
    e.currentTarget.blur();
  });

  selSession.addEventListener('change', (e) => {
    selectedSession = e.target.value;
    if (lastData) buildAndDraw(lastData, ChartCtor);
    e.currentTarget.blur();
  });

  ['chk-filter-flanker', 'chk-only-paired', 'chk-show-none'].forEach((id) => {
    document.getElementById(id).addEventListener('change', (e) => {
      if (lastData) buildAndDraw(lastData, ChartCtor);
      e.currentTarget.blur();
    });
  });

  const chkAuto = document.getElementById('chk-auto');
  if (chkAuto) {
    chkAuto.addEventListener('change', (e) => {
      if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
      if (e.target.checked) autoTimer = setInterval(fetchAndRender, 10000);
      e.currentTarget.blur();
    });
  }

  if (initialData) {
    const now = new Date();
    document.getElementById('dash-updated').textContent = 'Ostatnia aktualizacja: ' + now.toLocaleTimeString('pl-PL');
    buildAndDraw(initialData, ChartCtor);
  } else {
    await fetchAndRender();
  }
}
