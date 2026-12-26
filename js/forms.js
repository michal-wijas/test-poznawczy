// ============================================================================
// js/forms.js — Formularze T0 i T1 (kod niebiograficzny K5b, nota etyczna/RODO,
// detekcja WebView, ekran oczekiwania z backupem cid, czyszczenie po T1)
// ============================================================================
import { computeArousal, parseK5bCode, roundIsoToMinute } from './stats.js';
import { buildStageUrl, mutateQueryPreservingHash } from './routing.js';
import {
  clearMeta,
  getUrlClientId,
  loadMeta,
  resetParticipantMeta,
  saveMeta
} from './storage.js';
import { getK5bIconLabel, mountK5bPicker } from './icons.js';
import { startFlankerFlow } from './flanker.js';

export function detectInAppWebView(ua = navigator.userAgent || '') {
  return /FBAN|FBAV|Instagram|Messenger|Teams|Line\/|MicroMessenger|Snapchat|Musical_ly|TikTok|; wv\)/i.test(ua);
}

function webViewBannerHTML() {
  if (!detectInAppWebView()) return '';
  return `
    <div class="alert warn" role="note">
      <strong>Otwarto w przeglądarce aplikacji (np. Messenger / Teams):</strong>
      otwórz ten link w systemowej przeglądarce (<strong>Chrome</strong> lub <strong>Safari</strong> — menu ⋮ / „Otwórz w przeglądarce”), aby zachować ciągłość sesji między częścią 1 i 2.
    </div>
  `;
}

function renderScaleHTML(name, label, leftAnchor, rightAnchor, selectedVal = null) {
  let btns = '';
  for (let i = 1; i <= 10; i++) {
    const cls = Number(selectedVal) === i ? 'scale-btn selected' : 'scale-btn';
    btns += `<button type="button" class="${cls}" data-scale="${name}" data-val="${i}">${i}</button>`;
  }
  return `
    <div class="field">
      <label class="q">${label}</label>
      <div class="scale-row">${btns}</div>
      <div class="scale-anchors">
        <span>1 – ${leftAnchor}</span>
        <span>10 – ${rightAnchor}</span>
      </div>
    </div>
  `;
}

function bindInteractiveButtons(container, state) {
  container.querySelectorAll('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.opt;
      const val = btn.dataset.val;
      state[key] = val;
      container.querySelectorAll(`[data-opt="${key}"]`).forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  container.querySelectorAll('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.scale;
      const val = Number(btn.dataset.val);
      state[key] = val;
      container.querySelectorAll(`[data-scale="${key}"]`).forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });
}

function onBeforeUnloadSending(e) {
  e.preventDefault();
  e.returnValue = '';
}

async function sendWithUiGuard(sendFn, btnSend, sendingBox, sendingMsg) {
  let slowTimer = null;
  btnSend.disabled = true;
  btnSend.textContent = 'Zapisywanie…';
  sendingMsg.textContent = 'Zapisywanie odpowiedzi… Nie zamykaj karty i nie blokuj ekranu — może to potrwać kilkanaście sekund.';
  sendingBox.classList.remove('hidden');
  sendingBox.scrollIntoView({ behavior: 'smooth', block: 'center' });

  slowTimer = setTimeout(() => {
    sendingMsg.textContent = 'Duży ruch, nadal zapisuję — jeszcze chwilę…';
  }, 5000);

  window.addEventListener('beforeunload', onBeforeUnloadSending);
  try {
    return await sendFn();
  } finally {
    if (slowTimer !== null) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    window.removeEventListener('beforeunload', onBeforeUnloadSending);
  }
}

function updateUrlQuery(mutator) {
  try {
    const nextUrl = mutateQueryPreservingHash(window.location.href, mutator);
    window.history.replaceState(null, '', nextUrl);
  } catch (_) { /* ignore */ }
}

function buildStageQuery(nextStage, cid = '') {
  return buildStageUrl(window.location.href, nextStage, cid);
}

function formatCodeHuman(canonicalCode) {
  const parsed = parseK5bCode(canonicalCode);
  if (!parsed) return String(canonicalCode || '');
  return `${parsed.icons.map(getK5bIconLabel).join(' → ')} · liczba ${parsed.num}`;
}

function validateK5bSelection(picker) {
  if (picker.getIcons().length !== 3) {
    return { ok: false, error: 'Wybierz dokładnie 3 różne ikony z siatki powyżej.' };
  }
  if (picker.getNumber() === null) {
    return { ok: false, error: 'Wpisz ulubioną liczbę całkowitą od 1 do 99 (bez daty urodzenia).' };
  }
  const code = picker.getCode();
  if (!code) {
    return { ok: false, error: 'Sprawdź wybrany kod (3 różne ikony i liczba 1–99).' };
  }
  return { ok: true, code };
}

// ============================================================================
// ETAP T0 — POMIAR BAZOWY
// ============================================================================
export function renderT0({ app, config, storage, sessionId, demoUi = null, onNavigate }) {
  const isDemo = config.mode === 'demo';
  const ns = storage.namespace;
  const meta = loadMeta(ns, getUrlClientId());
  const validGroups = new Set(config.groups.map((g) => g.key));
  const initialGroup = validGroups.has(meta.group) ? meta.group : '';
  const initialParsed = parseK5bCode(meta.code);

  const state = {
    client_id: meta.client_id,
    code: initialParsed ? initialParsed.canonical : '',
    group: initialGroup,
    coffee_freq: '',
    caffeine_today: '',
    energy_t0: null,
    focus_t0: null,
    sleepiness_t0: null
  };

  app.innerHTML = `
    <div class="wrap">
      <div class="card">
        ${webViewBannerHTML()}
        <h1 id="t0-heading"></h1>
        <p class="sub">Krótki pomiar bazowy (ok. 30 sekund). Wypełnij przed wypiciem napoju.</p>

        <div class="alert info t0-ethics-box" role="note">
          <strong>Informacja o udziale:</strong> udział w ćwiczeniu (zarówno w napoju, jak i w ankiecie) jest całkowicie dobrowolny, nie wpływa na ocenę ani obecność i możesz go przerwać w dowolnym momencie. Pomiar jest <strong>kodowany (bez imienia i nazwiska)</strong>, służy wyłącznie do omówienia na dzisiejszych zajęciach, a surowe wpisy są usuwane po zajęciach.
        </div>

        <div id="t0-k5b-mount"></div>

        <div class="field">
          <label class="q">2. Twoja grupa w badaniu:</label>
          <div class="opt-grid cols-3">
            ${config.groups.map((g) => `<button type="button" class="opt-btn ${state.group === g.key ? 'selected' : ''}" data-opt="group" data-val="${g.key}">${g.label}</button>`).join('')}
          </div>
        </div>

        <div class="field">
          <label class="q">3. Jak często pijesz napoje z dużą zawartością kofeiny: kawę, energetyki, yerba mate, mocną herbatę?</label>
          <div class="opt-grid">
            ${config.coffeeFreqOptions.map((o) => `<button type="button" class="opt-btn" data-opt="coffee_freq" data-val="${o}">${o}</button>`).join('')}
          </div>
        </div>

        <div class="field">
          <label class="q">4. Czy w ciągu ostatnich 4 godzin spożywałeś/aś kofeinę (kawę, energetyk, yerba mate, mocną herbatę)?</label>
          <div class="opt-grid cols-2">
            <button type="button" class="opt-btn" data-opt="caffeine_today" data-val="Tak">Tak</button>
            <button type="button" class="opt-btn" data-opt="caffeine_today" data-val="Nie">Nie</button>
          </div>
        </div>

        ${renderScaleHTML('energy_t0', '5. Jak oceniasz teraz swój poziom energii?', 'bardzo niski', 'bardzo wysoki')}
        ${renderScaleHTML('focus_t0', '6. Jak oceniasz teraz swoją zdolność skupienia?', 'bardzo niska', 'bardzo wysoka')}
        ${renderScaleHTML('sleepiness_t0', '7. Jak bardzo senny/a się teraz czujesz?', 'wcale', 'bardzo mocno')}

        <div id="err-box" class="alert err hidden"></div>
        <div id="sending-box" class="sending-box hidden" role="status" aria-live="polite">
          <div class="spinner" aria-hidden="true"></div>
          <div id="sending-msg"></div>
        </div>
        <button id="btn-send-t0" type="button" class="btn">Wyślij część 1</button>
        <div class="reset-device-row">
          <button id="btn-new-person-t0" type="button" class="btn-link-subtle">Nowa osoba na tym telefonie</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('t0-heading').textContent =
    `${config.studyTitle || 'Zadanie uwagi wzrokowej'} – cz. 1`;

  const picker = mountK5bPicker({
    container: document.getElementById('t0-k5b-mount'),
    idPrefix: 't0',
    headingText: '1. Utwórz niebiograficzny kod sesji (służy wyłącznie do połączenia części 1 i 2):',
    initialIcons: initialParsed ? initialParsed.icons : [],
    initialNum: initialParsed ? initialParsed.num : ''
  });

  bindInteractiveButtons(app, state);
  const errBox = document.getElementById('err-box');
  const sendingBox = document.getElementById('sending-box');
  const sendingMsg = document.getElementById('sending-msg');
  const btnSend = document.getElementById('btn-send-t0');

  const showErr = (msg) => {
    errBox.textContent = msg;
    errBox.classList.remove('hidden');
    errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  document.getElementById('btn-new-person-t0').addEventListener('click', () => {
    resetParticipantMeta(ns);
    updateUrlQuery((sp) => sp.delete('cid'));
    renderT0({ app, config, storage, sessionId, demoUi, onNavigate });
  });

  btnSend.addEventListener('click', async () => {
    errBox.classList.add('hidden');
    const codeCheck = validateK5bSelection(picker);
    if (!codeCheck.ok) return showErr(codeCheck.error);
    state.code = codeCheck.code;

    if (!state.group) return showErr('Zaznacz swoją grupę (Kawa, Woda lub Bez napoju).');
    if (!state.coffee_freq) return showErr('Zaznacz, jak często pijesz napoje z kofeiną.');
    if (!state.caffeine_today) return showErr('Zaznacz, czy w ciągu ostatnich 4 godzin spożywałeś/aś kofeinę.');
    if (!state.energy_t0) return showErr('Oceń swój poziom energii (1–10).');
    if (!state.focus_t0) return showErr('Oceń swoją zdolność skupienia (1–10).');
    if (!state.sleepiness_t0) return showErr('Oceń swój poziom senności (1–10).');

    saveMeta({ client_id: state.client_id, code: state.code, group: state.group }, ns);

    const payload = {
      session_id: sessionId,
      client_ts: roundIsoToMinute(new Date()),
      client_id: state.client_id,
      code: state.code,
      group: state.group,
      coffee_freq: state.coffee_freq,
      caffeine_today: state.caffeine_today,
      energy_t0: state.energy_t0,
      focus_t0: state.focus_t0,
      sleepiness_t0: state.sleepiness_t0,
      arousal_t0: Number(computeArousal(state, 't0').toFixed(2))
    };

    try {
      await sendWithUiGuard(() => storage.submitT0(payload), btnSend, sendingBox, sendingMsg);

      // Backup client_id w pasku adresu na wypadek przeładowania karty w tle
      updateUrlQuery((sp) => {
        sp.set('etap', 't0');
        sp.set('cid', state.client_id);
      });

      const wrap = document.createElement('div');
      wrap.className = 'wrap';

      const card = document.createElement('div');
      card.className = 'card';

      const okAlert = document.createElement('div');
      okAlert.className = 'alert ok';
      const okStrong = document.createElement('strong');
      okStrong.textContent = 'Gotowe! Część 1 została zapisana.';
      okAlert.appendChild(okStrong);

      const summaryP = document.createElement('p');
      summaryP.appendChild(document.createTextNode('Twój kod: '));
      const codeStrong = document.createElement('strong');
      codeStrong.textContent = formatCodeHuman(state.code);
      summaryP.appendChild(codeStrong);
      summaryP.appendChild(document.createTextNode(' | Grupa: '));
      const grpStrong = document.createElement('strong');
      grpStrong.textContent = state.group;
      summaryP.appendChild(grpStrong);

      const waitP = document.createElement('p');
      waitP.className = 'sub';
      waitP.textContent = state.group === 'Bez napoju'
        ? 'Zostaw tę kartę otwartą w tle — wrócimy do części 2 na sygnał prowadzącego.'
        : 'Możesz teraz podejść po swój kubek napoju i wypić go w ciągu najbliższych 15 minut. Zostaw tę kartę otwartą — przejdziemy do części 2 na sygnał prowadzącego.';

      const nextBtn = document.createElement('button');
      nextBtn.id = 'btn-go-t1-wait';
      nextBtn.type = 'button';
      nextBtn.className = 'btn';
      nextBtn.textContent = 'Przejdź do Części 2 (na sygnał prowadzącego)';
      nextBtn.addEventListener('click', () => {
        onNavigate(buildStageQuery('t1', state.client_id));
      });

      const resetRow = document.createElement('div');
      resetRow.className = 'reset-device-row';
      const newPersonBtn = document.createElement('button');
      newPersonBtn.type = 'button';
      newPersonBtn.className = 'btn-link-subtle';
      newPersonBtn.textContent = 'Nowa osoba na tym telefonie';
      newPersonBtn.addEventListener('click', () => {
        resetParticipantMeta(ns);
        updateUrlQuery((sp) => sp.delete('cid'));
        renderT0({ app, config, storage, sessionId, demoUi, onNavigate });
      });
      resetRow.appendChild(newPersonBtn);

      card.appendChild(okAlert);
      card.appendChild(summaryP);
      card.appendChild(waitP);
      card.appendChild(nextBtn);
      card.appendChild(resetRow);
      wrap.appendChild(card);

      if (isDemo && demoUi) {
        demoUi.mountDemoT0Panel({ wrapEl: wrap, clientId: state.client_id, storage, onNavigate });
      }

      app.replaceChildren(wrap);
    } catch (err) {
      sendingBox.classList.add('hidden');
      showErr(err.message);
      btnSend.disabled = false;
      btnSend.textContent = 'Spróbuj wysłać ponownie';
    }
  });
}

// ============================================================================
// ETAP T1 — FLANKER + SKALE KOŃCOWE
// ============================================================================
export function renderT1({ app, config, storage, sessionId, allowSkipPractice = false, demoUi = null, onNavigate }) {
  const isDemo = config.mode === 'demo';
  const ns = storage.namespace;
  const meta = loadMeta(ns, getUrlClientId());
  const validGroups = new Set(config.groups.map((g) => g.key));
  const demoT0 = isDemo ? storage.getVisitorT0(meta.client_id) : null;
  const rememberedCode = (demoT0 && demoT0.code) || meta.code || '';
  const rememberedGroupRaw = (demoT0 && demoT0.group) || meta.group || '';
  const rememberedGroup = validGroups.has(rememberedGroupRaw) ? rememberedGroupRaw : '';

  const state = {
    client_id: meta.client_id,
    code: '',
    group: rememberedGroup,
    flanker: null,
    perf_subj: null,
    energy_t1: null,
    focus_t1: null,
    sleepiness_t1: null,
    coffee_effect: null,
    coffee_cues: []
  };

  function showStep1Ident() {
    app.innerHTML = `
      <div class="wrap">
        <div class="card">
          ${webViewBannerHTML()}
          <h1 id="t1-heading"></h1>
          <p class="sub">Krótkie zadanie uwagi selektywnej (trening + test właściwy) oraz kilka skal końcowych.</p>

          <div id="t1-demo-quickfill-slot"></div>
          <div id="t1-k5b-mount"></div>

          <div class="field">
            <label class="q">2. Potwierdź swoją grupę z początku zajęć:</label>
            <div class="opt-grid cols-3">
              ${config.groups.map((g) => `<button type="button" class="opt-btn ${state.group === g.key ? 'selected' : ''}" data-opt="group" data-val="${g.key}">${g.label}</button>`).join('')}
            </div>
            <div class="sgic-hint">Jeśli w trakcie jednak nie wypiłeś/aś napoju lub zrezygnowałeś/aś, po prostu zaznacz „Bez napoju”.</div>
          </div>

          <div id="err-box" class="alert err hidden"></div>
          <button id="btn-to-instr" type="button" class="btn">Dalej – instrukcja zadania</button>
          <div class="reset-device-row">
            <button id="btn-new-person-t1" type="button" class="btn-link-subtle">Nowa osoba na tym telefonie</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('t1-heading').textContent =
      `${config.studyTitle || 'Zadanie uwagi wzrokowej'} – cz. 2`;

    const picker = mountK5bPicker({
      container: document.getElementById('t1-k5b-mount'),
      idPrefix: 't1',
      headingText: '1. Wybierz swój kod sesji z części 1 (te same 3 ikony i ta sama liczba):'
    });

    bindInteractiveButtons(app, state);
    const errBox = document.getElementById('err-box');

    if (isDemo && demoUi && rememberedCode) {
      demoUi.mountDemoT1Quickfill({
        slotEl: document.getElementById('t1-demo-quickfill-slot'),
        rememberedCode,
        rememberedGroup,
        onQuickfill: (parsed, grp) => {
          picker.setSelection(parsed.icons, parsed.num);
          state.code = parsed.canonical;
          if (grp && validGroups.has(grp)) {
            state.group = grp;
            app.querySelectorAll('[data-opt="group"]').forEach((b) => {
              b.classList.toggle('selected', b.dataset.val === grp);
            });
          }
        }
      });
    }

    document.getElementById('btn-new-person-t1').addEventListener('click', () => {
      resetParticipantMeta(ns);
      updateUrlQuery((sp) => sp.delete('cid'));
      renderT1({ app, config, storage, sessionId, allowSkipPractice, demoUi, onNavigate });
    });

    document.getElementById('btn-to-instr').addEventListener('click', () => {
      errBox.classList.add('hidden');
      const codeCheck = validateK5bSelection(picker);
      if (!codeCheck.ok) {
        errBox.textContent = codeCheck.error;
        errBox.classList.remove('hidden');
        return;
      }
      state.code = codeCheck.code;
      if (!state.group) {
        errBox.textContent = 'Zaznacz swoją grupę (Kawa, Woda lub Bez napoju).';
        errBox.classList.remove('hidden');
        return;
      }
      saveMeta({ client_id: state.client_id, code: state.code, group: state.group }, ns);
      startFlankerFlow({
        app,
        config,
        previewConfig: isDemo ? {
          allowSkipPractice,
          quickDurationMs: config.flanker.demoQuickDurationMs || 15000
        } : null,
        onComplete: (flankerResult) => {
          state.flanker = flankerResult;
          showStep4Scales();
        }
      });
    });
  }

  function showStep4Scales() {
    const stimGroup = config.groups.find((g) => g.isStimulant);
    const isStimulant = Boolean(stimGroup && state.group === stimGroup.key);

    app.innerHTML = `
      <div class="wrap">
        <div class="card">
          <h1>Ostatni krok – krótkie skale</h1>
          <p class="sub">Zadanie ukończone! Odpowiedz jeszcze na kilka pytań o swój obecny stan.</p>

          ${renderScaleHTML('perf_subj', '1. Jak oceniasz swoją sprawność (szybkość i dokładność) w przed chwilą wykonanym zadaniu?', 'bardzo słabo', 'bardzo dobrze')}
          ${renderScaleHTML('energy_t1', '2. Jak oceniasz teraz swój poziom energii?', 'bardzo niski', 'bardzo wysoki')}
          ${renderScaleHTML('focus_t1', '3. Jak oceniasz teraz swoją zdolność skupienia?', 'bardzo niska', 'bardzo wysoka')}
          ${renderScaleHTML('sleepiness_t1', '4. Jak bardzo senny/a się teraz czujesz?', 'wcale', 'bardzo mocno')}

          ${isStimulant ? `
            ${renderScaleHTML('coffee_effect', '5. W jakim stopniu odczuwasz obecnie działanie wypitej kawy?', 'w ogóle nie odczuwam', 'odczuwam bardzo wyraźnie')}
            <div class="field">
              <label class="q">6. Po czym poznajesz działanie kawy? (opcjonalnie, możesz zaznaczyć kilka)</label>
              <div id="cue-list">
                ${config.cueOptions.map((cue, idx) => `
                  <label class="cue-item" data-cue-idx="${idx}">
                    <input type="checkbox" value="${cue}" />
                    <span>${cue}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div id="err-box" class="alert err hidden"></div>
          <div id="sending-box" class="sending-box hidden" role="status" aria-live="polite">
            <div class="spinner" aria-hidden="true"></div>
            <div id="sending-msg"></div>
          </div>
          <button id="btn-send-t1" type="button" class="btn">Wyślij i zobacz swój wynik</button>
        </div>
      </div>
    `;

    bindInteractiveButtons(app, state);

    if (isStimulant) {
      const cueInputs = Array.from(app.querySelectorAll('#cue-list input[type="checkbox"]'));
      const syncCues = (changedInput) => {
        if (changedInput.checked) {
          if (changedInput.value === config.noEffectCue) {
            cueInputs.forEach((inp) => { if (inp !== changedInput) inp.checked = false; });
          } else {
            cueInputs.forEach((inp) => { if (inp.value === config.noEffectCue) inp.checked = false; });
          }
        }
        state.coffee_cues = cueInputs.filter((i) => i.checked).map((i) => i.value);
        cueInputs.forEach((inp) => {
          inp.closest('.cue-item').classList.toggle('selected', inp.checked);
        });
      };
      cueInputs.forEach((inp) => inp.addEventListener('change', () => syncCues(inp)));
    }

    const errBox = document.getElementById('err-box');
    const sendingBox = document.getElementById('sending-box');
    const sendingMsg = document.getElementById('sending-msg');
    const btnSend = document.getElementById('btn-send-t1');
    const showErr = (msg) => {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
      errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    btnSend.addEventListener('click', async () => {
      errBox.classList.add('hidden');
      if (!state.perf_subj) return showErr('Oceń swoją sprawność w zadaniu (1–10).');
      if (!state.energy_t1) return showErr('Oceń swój obecny poziom energii (1–10).');
      if (!state.focus_t1) return showErr('Oceń swoją obecną zdolność skupienia (1–10).');
      if (!state.sleepiness_t1) return showErr('Oceń swój obecny poziom senności (1–10).');
      if (isStimulant && !state.coffee_effect) {
        return showErr('Zaznacz na skali 1–10, w jakim stopniu odczuwasz obecnie działanie wypitej kawy.');
      }

      const payload = {
        session_id: sessionId,
        client_ts: roundIsoToMinute(new Date()),
        client_id: state.client_id,
        code: state.code,
        group: state.group,
        ...state.flanker,
        perf_subj: state.perf_subj,
        energy_t1: state.energy_t1,
        focus_t1: state.focus_t1,
        sleepiness_t1: state.sleepiness_t1,
        arousal_t1: Number(computeArousal(state, 't1').toFixed(2)),
        coffee_effect: isStimulant ? state.coffee_effect : '',
        coffee_cues: isStimulant ? state.coffee_cues : []
      };

      try {
        await sendWithUiGuard(() => storage.submitT1(payload), btnSend, sendingBox, sendingMsg);

        // Higiena urządzenia: czyszczenie meta z localStorage i cid z URL po wysłaniu T1
        clearMeta(ns);
        updateUrlQuery((sp) => sp.delete('cid'));

        const fl = state.flanker || {};
        const medRtText = typeof fl.flanker_med_rt_ms === 'number' && Number.isFinite(fl.flanker_med_rt_ms)
          ? `${fl.flanker_med_rt_ms}\u00A0ms`
          : '–';

        const wrap = document.createElement('div');
        wrap.className = 'wrap';

        const card = document.createElement('div');
        card.className = 'card';

        const okAlert = document.createElement('div');
        okAlert.className = 'alert ok';
        const okStrong = document.createElement('strong');
        okStrong.textContent = 'Dziękujemy! Twoje wyniki zostały zapisane.';
        okAlert.appendChild(okStrong);

        const resBox = document.createElement('div');
        resBox.className = 'result-box';
        const resTitle = document.createElement('div');
        resTitle.className = 'result-title';
        resTitle.textContent = 'Twój wynik w zadaniu uwagi';

        const resGrid = document.createElement('div');
        resGrid.className = 'result-grid';
        const metrics = [
          [`${fl.flanker_net}\u00A0pkt`, 'Wynik końcowy'],
          [`${fl.flanker_acc_pct}%`, 'Trafność'],
          [medRtText, 'Mediana czasu reakcji']
        ];
        for (const [valStr, lblStr] of metrics) {
          const item = document.createElement('div');
          item.className = 'result-item';
          const vEl = document.createElement('div');
          vEl.className = 'result-val';
          vEl.textContent = valStr;
          const lEl = document.createElement('div');
          lEl.className = 'result-lbl';
          lEl.textContent = lblStr;
          item.appendChild(vEl);
          item.appendChild(lEl);
          resGrid.appendChild(item);
        }
        resBox.appendChild(resTitle);
        resBox.appendChild(resGrid);

        const pSub = document.createElement('p');
        pSub.className = 'sub text-center';
        pSub.textContent = 'Zachowaj wynik dla siebie — za chwilę porównamy go ze średnimi na ekranie.';

        const pEnd = document.createElement('p');
        pEnd.className = 'mb-0 text-center';
        pEnd.textContent = 'Możesz już odłożyć telefon.';

        card.appendChild(okAlert);
        card.appendChild(resBox);
        card.appendChild(pSub);
        card.appendChild(pEnd);
        wrap.appendChild(card);

        if (isDemo && demoUi) {
          demoUi.mountDemoT1EndPanel({ wrapEl: wrap, allowSkipPractice, onNavigate });
        }

        app.replaceChildren(wrap);
      } catch (err) {
        sendingBox.classList.add('hidden');
        showErr(err.message);
        btnSend.disabled = false;
        btnSend.textContent = 'Spróbuj wysłać ponownie';
      }
    });
  }

  showStep1Ident();
}
