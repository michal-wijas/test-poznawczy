// ============================================================================
// js/flanker.js — Zadanie uwagi selektywnej Flankera (Eriksen & Eriksen, 1974)
// Z bramką zrozumienia instrukcji (12 prób: 6 zgodnych + 6 niezgodnych, maks. 3 próby)
// ============================================================================
import { evaluatePracticeMastery, median } from './stats.js';

const BASE_STIMULI = [
  { text: '←←←←←', dir: 'L', cong: true },
  { text: '→→→→→', dir: 'R', cong: true },
  { text: '→→←→→', dir: 'L', cong: false },
  { text: '←←→←←', dir: 'R', cong: false }
];

export function makeBalancedBlock(trialCount = 12) {
  const repeats = Math.max(1, Math.round(trialCount / 4));
  const items = [];
  for (let r = 0; r < repeats; r++) {
    BASE_STIMULI.forEach((item) => items.push({ ...item }));
  }
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Uruchamia pełny przepływ zadania Flankera:
 * instrukcja -> trening z bramką (do 3 podejść) -> ekran przed testem -> test właściwy -> onComplete(result).
 */
export function startFlankerFlow({
  app,
  config,
  isDemo = false,
  allowSkipPractice = false,
  onComplete
}) {
  const fCfg = config.flanker;
  const practiceCount = fCfg.practiceTrials || 12;
  const maxAttempts = fCfg.practiceMaxAttempts || 3;
  let practiceAttempts = 0;
  let practicePassed = false;
  let selectedMainDurationMs = fCfg.mainDurationMs || 45000;

  function showInstructions() {
    app.innerHTML = `
      <div class="wrap">
        <div class="card">
          <h1>Zadanie uwagi selektywnej</h1>
          <p>Na ekranie będzie pojawiać się rząd <strong>5 strzałek</strong>, np.:</p>
          <div style="text-align:center;font-family:ui-monospace,monospace;font-size:1.75rem;font-weight:800;letter-spacing:0.15em;margin:10px 0 14px">
            ← ← <span style="color:#2563eb;text-decoration:underline">→</span> ← ←
          </div>
          <p>Wskazuj kierunek <strong>WYŁĄCZNIE ŚRODKOWEJ strzałki</strong> przyciskiem <strong>←</strong> lub <strong>→</strong> (albo klawiszami strzałek / A / D). Ignoruj strzałki po bokach!</p>
          <p class="sub">Najpierw wykonasz <strong>${practiceCount} zbalansowanych prób treningowych</strong> z informacją zwrotną (aby przejść dalej, potrzebujesz min. ${fCfg.practiceMinCorrectTotal}/${practiceCount} poprawnych ogółem oraz min. ${fCfg.practiceMinCorrectIncong}/${practiceCount / 2} w próbach mylących).</p>
          <div class="opt-grid" style="gap:10px">
            <button id="btn-start-practice" type="button" class="btn">Rozpocznij trening (${practiceCount} prób)</button>
            ${isDemo && allowSkipPractice ? `<button id="btn-skip-practice" type="button" class="btn outline">Pomiń trening (podgląd badacza)</button>` : ''}
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-start-practice').addEventListener('click', () => {
      practiceAttempts = 1;
      runSession('practice');
    });
    const skipBtn = document.getElementById('btn-skip-practice');
    if (skipBtn) {
      skipBtn.addEventListener('click', () => {
        practiceAttempts = 0;
        practicePassed = true;
        showPreMainScreen();
      });
    }
  }

  function showPracticeRetry(evalRes) {
    const canRetry = practiceAttempts < maxAttempts;
    app.innerHTML = `
      <div class="wrap">
        <div class="card">
          <h1>Krótka poprawka treningu</h1>
          <div class="alert warn">
            <strong>Wynik treningu (podejście ${practiceAttempts} z ${maxAttempts}):</strong><br>
            Poprawne ogółem: <strong>${evalRes.correctTotal} / ${evalRes.total}</strong> (wymagane min. ${evalRes.minTotal})<br>
            Próby mylące (różne strzałki): <strong>${evalRes.incongCorrect} / ${evalRes.incongTotal}</strong> (wymagane min. ${evalRes.minIncong})
          </div>
          <p><strong>Pamiętaj:</strong> klikaj kierunek <strong>TYLKO ŚRODKOWEJ</strong> strzałki — ignoruj cztery strzałki po bokach.</p>
          <div style="text-align:center;font-family:ui-monospace,monospace;font-size:1.55rem;font-weight:800;letter-spacing:0.14em;margin:10px 0 14px">
            → → <span style="color:#2563eb;text-decoration:underline">←</span> → → &nbsp;=&nbsp; <strong>←</strong>
          </div>
          ${canRetry
            ? `<button id="btn-retry-practice" type="button" class="btn">Powtórz trening (podejście ${practiceAttempts + 1} z ${maxAttempts})</button>`
            : `<p class="sub">Wykorzystano limit ${maxAttempts} podejść treningowych — możesz teraz przejść do zadania właściwego.</p>
               <button id="btn-continue-anyway" type="button" class="btn">Przejdź do testu właściwego</button>`
          }
        </div>
      </div>
    `;

    const retryBtn = document.getElementById('btn-retry-practice');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        practiceAttempts++;
        runSession('practice');
      });
    }
    const contBtn = document.getElementById('btn-continue-anyway');
    if (contBtn) {
      contBtn.addEventListener('click', () => {
        practicePassed = false;
        showPreMainScreen();
      });
    }
  }

  function showPreMainScreen() {
    const fullSec = Math.round((fCfg.mainDurationMs || 45000) / 1000);
    const quickSec = Math.round((fCfg.demoQuickDurationMs || 15000) / 1000);
    const defaultQuick = isDemo && allowSkipPractice;

    app.innerHTML = `
      <div class="wrap">
        <div class="card">
          <h1 style="text-align:center">${practicePassed ? 'Trening zaliczony!' : 'Przejście do testu właściwego'}</h1>
          <div class="alert warn">
            Za chwilę rozpocznie się test właściwy — reaguj <strong>jak najszybciej i jak najdokładniej</strong> na środkową strzałkę: za poprawną odpowiedź <strong>+1 pkt</strong>, za błąd lub brak reakcji <strong>−1 pkt</strong>. Liczy się wynik końcowy.
          </div>
          <p class="sub">Podczas testu nie będzie już komunikatów o poprawności — pracuj bez przerwy aż do zakończenia czasu.</p>
          ${isDemo ? `
            <div class="field" style="margin-bottom:14px">
              <label class="q">Czas trwania w trybie Demo:</label>
              <div class="opt-grid cols-2">
                <button type="button" id="dur-full" class="opt-btn ${defaultQuick ? '' : 'selected'}">Pełny test (${fullSec} s)</button>
                <button type="button" id="dur-quick" class="opt-btn ${defaultQuick ? 'selected' : ''}">Szybki podgląd (${quickSec} s)</button>
              </div>
              <div class="sgic-hint">Pełny test (${fullSec} s) daje wynik porównywalny ze średnimi na wykresach i bezpiecznie przekracza próg 15 odpowiedzi; szybki podgląd (${quickSec} s) służy tylko do sprawdzenia mechaniki zadania.</div>
            </div>
          ` : ''}
          <button id="btn-start-main" type="button" class="btn">Rozpocznij test właściwy (${defaultQuick ? quickSec : fullSec} s)</button>
        </div>
      </div>
    `;

    const startBtn = document.getElementById('btn-start-main');
    if (isDemo) {
      selectedMainDurationMs = defaultQuick
        ? (fCfg.demoQuickDurationMs || 15000)
        : (fCfg.mainDurationMs || 45000);
      const btnQuick = document.getElementById('dur-quick');
      const btnFull = document.getElementById('dur-full');
      btnQuick.addEventListener('click', () => {
        selectedMainDurationMs = fCfg.demoQuickDurationMs || 15000;
        btnQuick.classList.add('selected');
        btnFull.classList.remove('selected');
        startBtn.textContent = `Rozpocznij test właściwy (${quickSec} s)`;
      });
      btnFull.addEventListener('click', () => {
        selectedMainDurationMs = fCfg.mainDurationMs || 45000;
        btnFull.classList.add('selected');
        btnQuick.classList.remove('selected');
        startBtn.textContent = `Rozpocznij test właściwy (${fullSec} s)`;
      });
    } else {
      selectedMainDurationMs = fCfg.mainDurationMs || 45000;
    }

    startBtn.addEventListener('click', () => runSession('main'));
  }

  function runSession(mode) {
    const isPractice = mode === 'practice';
    const mainDurationMs = selectedMainDurationMs;

    app.innerHTML = `
      <div class="fl-wrap">
        <div class="fl-top">
          <span id="fl-label">${isPractice ? `Trening (${practiceAttempts}/${maxAttempts}) — próba 1 / ${practiceCount}` : 'Test właściwy'}</span>
          <span id="fl-timer">${isPractice ? 'Bez limitu czasu' : `${Math.round(mainDurationMs / 1000)} s`}</span>
        </div>
        <div class="fl-stage">
          <div id="fl-stim" class="fl-stim">+</div>
          <div id="fl-fb" class="fl-fb"></div>
        </div>
        <div class="fl-btns">
          <button id="btn-left" type="button" class="fl-btn" aria-label="Lewo">←</button>
          <button id="btn-right" type="button" class="fl-btn" aria-label="Prawo">→</button>
        </div>
      </div>
    `;

    const labelEl = document.getElementById('fl-label');
    const timerEl = document.getElementById('fl-timer');
    const stimEl = document.getElementById('fl-stim');
    const fbEl = document.getElementById('fl-fb');
    const btnLeft = document.getElementById('btn-left');
    const btnRight = document.getElementById('btn-right');

    let queue = makeBalancedBlock(isPractice ? practiceCount : 16);
    let active = true;
    let waitingResp = false;
    let currentTrial = null;
    let stimShownAt = 0;
    let practiceIdx = 0;
    const practiceLog = [];

    let correct = 0;
    let wrong = 0;
    let timeouts = 0;
    const rtsAll = [];
    const rtsCong = [];
    const rtsIncong = [];

    let timers = [];
    let respTimer = null;
    let trialSeq = 0;
    let tickInterval = null;
    let mainEndsAt = 0;

    function setT(fn, ms) {
      const id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    }

    function clearAllTimers() {
      if (respTimer !== null) {
        clearTimeout(respTimer);
        respTimer = null;
      }
      timers.forEach((id) => clearTimeout(id));
      timers = [];
      if (tickInterval) {
        clearInterval(tickInterval);
        tickInterval = null;
      }
    }

    function finishMain() {
      if (!active) return;
      active = false;
      waitingResp = false;
      clearAllTimers();
      window.removeEventListener('keydown', onKey);

      const answered = correct + wrong;
      const total = answered + timeouts;
      const accPct = total > 0 ? Math.round((correct / total) * 100) : 0;
      const medRt = rtsAll.length ? Math.round(median(rtsAll)) : '';
      const medCong = rtsCong.length ? median(rtsCong) : NaN;
      const medIncong = rtsIncong.length ? median(rtsIncong) : NaN;
      const effectMs = Number.isFinite(medCong) && Number.isFinite(medIncong)
        ? Math.round(medIncong - medCong)
        : '';

      onComplete({
        practice_attempts: practiceAttempts,
        practice_passed: practicePassed,
        flanker_net: correct - (wrong + timeouts),
        flanker_correct: correct,
        flanker_wrong: wrong,
        flanker_timeouts: timeouts,
        flanker_answered: answered,
        flanker_total: total,
        flanker_acc_pct: accPct,
        flanker_med_rt_ms: medRt,
        flanker_effect_ms: effectMs
      });
    }

    function handleResponse(dir) {
      if (!active || !waitingResp || !currentTrial) return;
      waitingResp = false;
      if (respTimer !== null) {
        clearTimeout(respTimer);
        respTimer = null;
      }
      const mySeq = trialSeq;
      const rt = Math.round(performance.now() - stimShownAt);
      const isTimeout = dir === 'TIMEOUT';
      const isOk = !isTimeout && dir === currentTrial.dir;

      if (isPractice) {
        practiceIdx++;
        practiceLog.push({ cong: currentTrial.cong, correct: isOk });
        if (isTimeout) {
          fbEl.textContent = 'Za wolno! Reaguj szybciej.';
          fbEl.className = 'fl-fb bad';
        } else if (isOk) {
          fbEl.textContent = 'Dobrze!';
          fbEl.className = 'fl-fb good';
        } else {
          fbEl.textContent = 'Klikaj kierunek TYLKO środkowej strzałki!';
          fbEl.className = 'fl-fb bad';
        }
        stimEl.textContent = '';
        setT(() => {
          if (active && trialSeq === mySeq) nextTrial();
        }, 620);
      } else {
        if (isOk) {
          correct++;
          if (rt >= (fCfg.minValidTrialRtMs || 120) && rt <= (fCfg.maxRtMs || 1500)) {
            rtsAll.push(rt);
            if (currentTrial.cong) rtsCong.push(rt);
            else rtsIncong.push(rt);
          }
        } else if (isTimeout) {
          timeouts++;
        } else {
          wrong++;
        }
        stimEl.textContent = '';
        setT(() => {
          if (active && trialSeq === mySeq) nextTrial();
        }, fCfg.isiMs || 100);
      }
    }

    function nextTrial() {
      if (!active) return;
      if (respTimer !== null) {
        clearTimeout(respTimer);
        respTimer = null;
      }
      if (!isPractice && performance.now() >= mainEndsAt) {
        finishMain();
        return;
      }
      if (isPractice && practiceIdx >= practiceCount) {
        active = false;
        clearAllTimers();
        window.removeEventListener('keydown', onKey);
        const evalRes = evaluatePracticeMastery(practiceLog, fCfg);
        if (evalRes.passed) {
          practicePassed = true;
          showPreMainScreen();
        } else {
          showPracticeRetry(evalRes);
        }
        return;
      }
      const mySeq = ++trialSeq;
      if (queue.length === 0) queue = makeBalancedBlock(16);
      currentTrial = queue.shift();
      if (isPractice) {
        labelEl.textContent = `Trening (${practiceAttempts}/${maxAttempts}) — próba ${practiceIdx + 1} / ${practiceCount}`;
      }
      fbEl.textContent = '';
      fbEl.className = 'fl-fb';
      stimEl.textContent = '+';

      setT(() => {
        if (!active || trialSeq !== mySeq) return;
        stimEl.textContent = currentTrial.text;
        stimShownAt = performance.now();
        waitingResp = true;
        respTimer = setTimeout(() => {
          respTimer = null;
          if (active && waitingResp && trialSeq === mySeq) {
            handleResponse('TIMEOUT');
          }
        }, fCfg.maxRtMs || 1500);
      }, fCfg.fixationMs || 250);
    }

    const bindDirBtn = (el, dir) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        handleResponse(dir);
      });
    };
    bindDirBtn(btnLeft, 'L');
    bindDirBtn(btnRight, 'R');

    function onKey(e) {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') handleResponse('L');
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') handleResponse('R');
    }
    window.addEventListener('keydown', onKey);

    if (!isPractice) {
      mainEndsAt = performance.now() + mainDurationMs;
      tickInterval = setInterval(() => {
        const leftSec = Math.max(0, Math.ceil((mainEndsAt - performance.now()) / 1000));
        timerEl.textContent = leftSec + ' s';
        if (leftSec <= 0) finishMain();
      }, 150);
      setT(finishMain, mainDurationMs + 50);
    }

    nextTrial();
  }

  showInstructions();
}
