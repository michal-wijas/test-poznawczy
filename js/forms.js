// ============================================================================
// js/forms.js — Formularze T0 i T1 (kod SGIC + Powtórz kod, detekcja WebView,
// spinner + beforeunload, symulacja 15 min i debriefing wyłącznie w trybie Demo)
// ============================================================================
import { normalizeSgic, isValidSgic, computeArousal } from './stats.js';
import { loadMeta, saveMeta } from './storage.js';
import { startFlankerFlow } from './flanker.js';

export function detectInAppWebView(ua = navigator.userAgent || '') {
  return /FBAN|FBAV|Instagram|Messenger|Teams|Line\/|MicroMessenger|Snapchat|Musical_ly|TikTok|; wv\)/i.test(ua);
}

function webViewBannerHTML() {
  if (!detectInAppWebView()) return '';
  return `
    <div class="alert warn" role="note">
      <strong>Otwarto w przeglądarce aplikacji (np. Messenger / Teams):</strong>
      otwórz ten link w systemowej przeglądarce (<strong>Chrome</strong> lub <strong>Safari</strong> — menu ⋮ / „Otwórz w przeglądarce”), aby zapisać ciągłość sesji między częścią 1 i 2.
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

function sgicFieldHTML(idPrefix, labelText, initialCode = '') {
  return `
    <div class="field">
      <label class="q" for="${idPrefix}-code">${labelText}</label>
      <div class="sgic-pair">
        <div>
          <input id="${idPrefix}-code" type="text" maxlength="5" placeholder="np. AN057" value="${initialCode}" autocomplete="off" autocapitalize="characters" spellcheck="false" />
        </div>
        <div>
          <input id="${idPrefix}-code-confirm" type="text" maxlength="5" placeholder="Powtórz kod" value="${initialCode}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Powtórz anonimowy kod" />
        </div>
      </div>
      <div class="sgic-hint">
        Format (5 znaków): <strong>2 pierwsze litery imienia matki</strong> + <strong>dzień Twoich urodzin (01–31, bez miesiąca)</strong> + <strong>ostatnia cyfra nr telefonu</strong> (np. Anna, 5. dzień, …7 → <code>AN057</code>).<br>
        Polskie znaki są automatycznie zamieniane (np. Ł→L). Jeśli wolisz, zamiast inicjałów matki możesz użyć dowolnych 2 stałych liter, które łatwo zapamiętasz w obu częściach badania.
      </div>
    </div>
  `;
}

function validateSgicPair(codeInput, confirmInput) {
  const code = normalizeSgic(codeInput.value);
  const confirm = normalizeSgic(confirmInput.value);
  codeInput.value = code;
  confirmInput.value = confirm;
  if (!isValidSgic(code)) {
    return { ok: false, error: 'Wpisz poprawny 5-znakowy kod: 2 litery + dzień 01–31 + 1 cyfra (np. AN057).' };
  }
  if (code !== confirm) {
    return { ok: false, error: 'Oba pola kodu muszą być identyczne — sprawdź, czy nie ma literówki.' };
  }
  return { ok: true, code };
}

// ============================================================================
// ETAP T0 — POMIAR BAZOWY
// ============================================================================
export function renderT0({ app, config, storage, sessionId, onNavigate }) {
  const isDemo = config.mode === 'demo';
  const meta = loadMeta();
  const state = {
    client_id: meta.client_id,
    code: meta.code || '',
    group: meta.group || '',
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
        <h1>Stymulanty a funkcje poznawcze – cz. 1</h1>
        <p class="sub">Krótki, anonimowy pomiar bazowy (ok. 30 sekund). Wypełnij przed wypiciem napoju.</p>

        ${sgicFieldHTML('t0', '1. Utwórz swój anonimowy kod (służy wyłącznie do połączenia części 1 i 2):', state.code)}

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
      </div>
    </div>
  `;

  bindInteractiveButtons(app, state);
  const codeInput = document.getElementById('t0-code');
  const confirmInput = document.getElementById('t0-code-confirm');
  const errBox = document.getElementById('err-box');
  const sendingBox = document.getElementById('sending-box');
  const sendingMsg = document.getElementById('sending-msg');
  const btnSend = document.getElementById('btn-send-t0');

  const showErr = (msg) => {
    errBox.textContent = msg;
    errBox.classList.remove('hidden');
    errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  [codeInput, confirmInput].forEach((inp) => {
    inp.addEventListener('blur', () => {
      inp.value = normalizeSgic(inp.value);
    });
  });

  btnSend.addEventListener('click', async () => {
    errBox.classList.add('hidden');
    const codeCheck = validateSgicPair(codeInput, confirmInput);
    if (!codeCheck.ok) return showErr(codeCheck.error);
    state.code = codeCheck.code;

    if (!state.group) return showErr('Zaznacz swoją grupę (Kawa, Woda lub Bez napoju).');
    if (!state.coffee_freq) return showErr('Zaznacz, jak często pijesz napoje z kofeiną.');
    if (!state.caffeine_today) return showErr('Zaznacz, czy w ciągu ostatnich 4 godzin spożywałeś/aś kofeinę.');
    if (!state.energy_t0) return showErr('Oceń swój poziom energii (1–10).');
    if (!state.focus_t0) return showErr('Oceń swoją zdolność skupienia (1–10).');
    if (!state.sleepiness_t0) return showErr('Oceń swój poziom senności (1–10).');

    saveMeta({ client_id: state.client_id, code: state.code, group: state.group });

    const payload = {
      session_id: sessionId,
      client_ts: new Date().toISOString(),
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
      app.innerHTML = `
        <div class="wrap">
          <div class="card">
            <div class="alert ok">
              <strong>Gotowe! Część 1 została zapisana.</strong>
            </div>
            <p>Twój kod SGIC: <strong>${state.code}</strong> | Grupa: <strong>${state.group}</strong></p>
            <p class="sub" style="margin-bottom:0">${
              state.group === 'Bez napoju'
                ? 'Możesz zamknąć tę kartę — wrócimy do części 2 na początku prezentacji.'
                : 'Możesz teraz podejść po swój kubek napoju i wypić go w ciągu najbliższych 15 minut. Do części 2 wrócimy na początku prezentacji.'
            }</p>
          </div>
          ${isDemo ? `
            <div class="demo-stage-panel">
              <div class="demo-stage-tag">Tryb Demo · poza widokiem uczestnika</div>
              <p class="demo-stage-desc">Na tym ekranie kończy się Część 1 dla studenta na sali (następuje 15–20 min przerwy). Kliknij poniżej, aby zasymulować upływ 15 minut i przejść do Części 2.</p>
              <button id="btn-sim-15m" type="button" class="btn">Symuluj upływ 15 min i przejdź do Części 2 →</button>
            </div>
          ` : ''}
        </div>
      `;

      const simBtn = document.getElementById('btn-sim-15m');
      if (simBtn) {
        simBtn.addEventListener('click', () => {
          storage.shiftDemoT0Timestamp(state.client_id, 15);
          onNavigate('?etap=t1&tryb=uczestnik');
        });
      }
    } catch (err) {
      sendingBox.classList.add('hidden');
      showErr(err.message);
      btnSend.disabled = false;
      btnSend.textContent = 'Spróbuj wysłać ponownie';
    }
  });
}

// ============================================================================
// ETAP T1 — FLANKER + SKALE KOŃCOWE (+ DEBRIEFING W TRYBIE DEMO)
// ============================================================================
export function renderT1({ app, config, storage, sessionId, allowSkipPractice = false, onNavigate }) {
  const isDemo = config.mode === 'demo';
  const meta = loadMeta();
  const demoT0 = isDemo ? storage.getVisitorT0(meta.client_id) : null;
  const rememberedCode = (demoT0 && demoT0.code) || meta.code || '';
  const rememberedGroup = (demoT0 && demoT0.group) || meta.group || '';

  const state = {
    client_id: meta.client_id,
    code: isDemo ? '' : (meta.code || ''),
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
          <h1>Stymulanty a funkcje poznawcze – cz. 2</h1>
          <p class="sub">Krótkie zadanie uwagi selektywnej (trening + test właściwy) oraz kilka skal końcowych.</p>

          ${isDemo && rememberedCode ? `
            <div class="sgic-quickfill">
              <span>Przypomnienie z cz. 1 (Demo): kod <strong>${rememberedCode}</strong>${rememberedGroup ? ` · grupa <strong>${rememberedGroup}</strong>` : ''}</span>
              <button id="btn-quickfill-sgic" type="button" class="btn-sm">Uzupełnij kod z cz. 1</button>
            </div>
          ` : ''}

          ${sgicFieldHTML('t1', '1. Wpisz swój anonimowy kod SGIC (taki sam jak w części 1):', state.code)}

          <div class="field">
            <label class="q">2. Potwierdź swoją grupę z początku zajęć:</label>
            <div class="opt-grid cols-3">
              ${config.groups.map((g) => `<button type="button" class="opt-btn ${state.group === g.key ? 'selected' : ''}" data-opt="group" data-val="${g.key}">${g.label}</button>`).join('')}
            </div>
            <div class="sgic-hint">Jeśli w trakcie jednak nie wypiłeś/aś napoju lub zrezygnowałeś/aś, po prostu zaznacz „Bez napoju”.</div>
          </div>

          <div id="err-box" class="alert err hidden"></div>
          <button id="btn-to-instr" type="button" class="btn">Dalej – instrukcja zadania</button>
        </div>
      </div>
    `;

    bindInteractiveButtons(app, state);
    const codeInput = document.getElementById('t1-code');
    const confirmInput = document.getElementById('t1-code-confirm');
    const errBox = document.getElementById('err-box');

    [codeInput, confirmInput].forEach((inp) => {
      inp.addEventListener('blur', () => {
        inp.value = normalizeSgic(inp.value);
      });
    });

    const qfBtn = document.getElementById('btn-quickfill-sgic');
    if (qfBtn && rememberedCode) {
      qfBtn.addEventListener('click', () => {
        codeInput.value = rememberedCode;
        confirmInput.value = rememberedCode;
        state.code = rememberedCode;
        if (rememberedGroup) {
          state.group = rememberedGroup;
          app.querySelectorAll('[data-opt="group"]').forEach((b) => {
            b.classList.toggle('selected', b.dataset.val === rememberedGroup);
          });
        }
      });
    }

    document.getElementById('btn-to-instr').addEventListener('click', () => {
      errBox.classList.add('hidden');
      const codeCheck = validateSgicPair(codeInput, confirmInput);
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
      saveMeta({ client_id: state.client_id, code: state.code, group: state.group });
      startFlankerFlow({
        app,
        config,
        isDemo,
        allowSkipPractice,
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
        client_ts: new Date().toISOString(),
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

        const fl = state.flanker || {};
        const medRtText = typeof fl.flanker_med_rt_ms === 'number' && Number.isFinite(fl.flanker_med_rt_ms)
          ? `${fl.flanker_med_rt_ms}\u00A0ms`
          : '–';

        const debriefContentHTML = (tagText) => `
          <div class="demo-stage-tag">${tagText}</div>
          <p style="margin-bottom:8px">W tym eksperymencie dydaktycznym kawa podawana grupie „Kawa” jest w rzeczywistości <strong>kawą bezkofeinową (placebo)</strong>. Demonstracja zestawia wpływ <strong>manipulacji oczekiwaniami</strong> (subiektywne poczucie pobudzenia i samoocena sprawności) z <strong>behawioralnym wykonaniem zmodyfikowanego zadania Flankera</strong>.</p>
          <p class="demo-stage-desc">Twój wynik został dopisany lokalnie do przykładowej sesji Demo — możesz go teraz zobaczyć na wykresach grupowych.</p>
          <div class="opt-grid" style="gap:8px">
            <button id="btn-go-dash" type="button" class="btn">Otwórz panel wyników (z Twoim wynikiem) →</button>
            <button id="btn-go-method" type="button" class="btn outline">Metodologia i omówienie badania</button>
          </div>
        `;

        const bindDemoNav = () => {
          const goDash = document.getElementById('btn-go-dash');
          if (goDash) goDash.addEventListener('click', () => onNavigate('?etap=wyniki'));
          const goMethod = document.getElementById('btn-go-method');
          if (goMethod) goMethod.addEventListener('click', () => onNavigate('?etap=metodologia'));
        };

        app.innerHTML = `
          <div class="wrap">
            <div class="card">
              <div class="alert ok">
                <strong>Dziękujemy! Twoje wyniki zostały zapisane.</strong>
              </div>
              <div class="result-box">
                <div class="result-title">Twój wynik w zadaniu uwagi</div>
                <div class="result-grid">
                  <div class="result-item">
                    <div class="result-val">${fl.flanker_net}\u00A0pkt</div>
                    <div class="result-lbl">Wynik końcowy</div>
                  </div>
                  <div class="result-item">
                    <div class="result-val">${fl.flanker_acc_pct}%</div>
                    <div class="result-lbl">Trafność</div>
                  </div>
                  <div class="result-item">
                    <div class="result-val">${medRtText}</div>
                    <div class="result-lbl">Mediana czasu reakcji</div>
                  </div>
                </div>
              </div>
              <p class="sub" style="text-align:center">Zachowaj wynik dla siebie — za chwilę porównamy go ze średnimi na ekranie.</p>
              <p style="margin-bottom:0;text-align:center">Możesz już odłożyć telefon.</p>
            </div>
            ${isDemo ? `
              <div id="demo-end-panel" class="demo-stage-panel">
                ${allowSkipPractice ? debriefContentHTML('Tryb Demo · podgląd badacza') : `
                  <div class="demo-stage-tag">Tryb Demo · poza widokiem uczestnika</div>
                  <p class="demo-stage-desc">Dokładnie na tym ekranie kończy badanie student na sali — bez ujawniania celu eksperymentu ani dostępu do wyników grupy.</p>
                  <button id="btn-reveal-debrief" type="button" class="btn secondary">Wyjdź z roli uczestnika: odkryj debriefing i swój wynik →</button>
                `}
              </div>
            ` : ''}
          </div>
        `;

        if (isDemo && allowSkipPractice) {
          bindDemoNav();
        } else {
          const revealBtn = document.getElementById('btn-reveal-debrief');
          const demoPanel = document.getElementById('demo-end-panel');
          if (revealBtn && demoPanel) {
            revealBtn.addEventListener('click', () => {
              demoPanel.innerHTML = debriefContentHTML('Tryb Demo · ujawnienie procedury (debriefing)');
              bindDemoNav();
              demoPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
          }
        }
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
