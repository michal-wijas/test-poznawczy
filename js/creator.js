// ============================================================================
// js/creator.js — Kreator Sesji Live (wyłącznie w głównym repozytorium Demo,
// 100% lokalnie w przeglądarce — zero zewnętrznych API QR, lokalny qrcodegen).
// ============================================================================
import qrcodegen from '../vendor/qrcodegen.js';
import {
  buildSessionLinks,
  parseInstructorWebAppUrl,
  validateBlindRunnerBaseUrl
} from './routing.js';
import { checkBackendHealth } from './storage.js';
import { isValidSessionId } from './stats.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const URL_ERROR_TEXT = Object.freeze({
  EMPTY_URL: 'Wklej adres Aplikacji internetowej (kończący się na /exec) skopiowany z Apps Script.',
  SPREADSHEET_URL: 'Wkleiłeś/aś link do samego Arkusza Google zamiast adresu wdrożonego skryptu (/exec). Otwórz w Arkuszu: Rozszerzenia → Apps Script → Wdróż i skopiuj link kończący się na /exec. Arkusz musi pozostać prywatny (nie klikaj „Udostępnij”).',
  DEV_DEPLOYMENT_URL: 'Wkleiłeś/aś link testowy kończący się na /dev — nie zadziała na telefonach studentów. Skopiuj adres produkcyjny kończący się na /exec (Apps Script → Wdróż → Zarządzaj wdrożeniami).',
  WORKSPACE_DOMAIN_URL: 'Wykryto adres konta uczelnianego Google Workspace (/a/macros/...). Konta Workspace zwykle blokują anonimowy dostęp „Każdy” — użyj standardowego konta Google albo wdrożenia na własnym serwerze.',
  INVALID_EXEC_URL: 'Nieprawidłowy adres. Oczekiwany format to: https://script.google.com/macros/s/<ID>/exec'
});

const BASE_ERROR_TEXT = Object.freeze({
  EMPTY_BASE_URL: 'Wpisz w „Opcjach zaawansowanych” adres wdrożonego formularza (HTTPS), zanim wygenerujesz kody QR.',
  PLACEHOLDER_BASE_URL: 'Adres formularza w „Opcjach zaawansowanych” zawiera nieuzupełniony placeholder — wpisz prawdziwy adres HTTPS.',
  INVALID_BASE_URL: 'Nieprawidłowy adres formularza w „Opcjach zaawansowanych” — wymagany jest adres zaczynający się od https:// (lub http://localhost).'
});

/**
 * Buduje wektorowy kod QR jako inline <svg> przez DOM createElementNS (zero inline style, zero data:).
 */
export function createQrSvgElement(text, quietZone = 4) {
  const qr = qrcodegen.QrCode.encodeText(String(text), qrcodegen.QrCode.Ecc.MEDIUM);
  const fullSize = qr.size + quietZone * 2;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${fullSize} ${fullSize}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Kod QR dla linku sesji');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.classList.add('qr-svg');

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(fullSize));
  bg.setAttribute('height', String(fullSize));
  bg.setAttribute('fill', '#ffffff');
  svg.appendChild(bg);

  const parts = [];
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.getModule(x, y)) {
        parts.push(`M${x + quietZone},${y + quietZone}h1v1h-1z`);
      }
    }
  }
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', parts.join(''));
  path.setAttribute('fill', '#0f172a');
  svg.appendChild(path);

  return svg;
}

/**
 * Eksportuje kod QR do PNG bezpośrednio z macierzy qrcodegen przez Canvas fillRect + toBlob
 * (w 100% zgodne ze ścisłym CSP img-src 'self' — bez serializacji SVG przez data: URL!).
 */
export function downloadQrAsPng(text, filename, scale = 12, quietZone = 4) {
  const qr = qrcodegen.QrCode.encodeText(String(text), qrcodegen.QrCode.Ecc.MEDIUM);
  const totalModules = qr.size + quietZone * 2;
  const px = totalModules * scale;

  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#0f172a';

  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.getModule(x, y)) {
        ctx.fillRect((x + quietZone) * scale, (y + quietZone) * scale, scale, scale);
      }
    }
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  }, 'image/png');
}

async function copyString(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) { /* fallback below */ }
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

export function renderCreator({ app, config, onNavigate }) {
  app.innerHTML = `
    <div class="creator-wrap">
      <header class="creator-header no-print">
        <div class="creator-header-top">
          <div>
            <h1>Przygotuj własne zajęcia (Kreator QR)</h1>
            <p class="sub mb-0">
              Wszystko działa w 100% lokalnie w przeglądarce — Twój adres skryptu nie jest nigdzie zapisywany ani wysyłany do autora.
            </p>
          </div>
          <div class="creator-header-links">
            <a href="./docs/przewodnik-prowadzacego.pdf" target="_blank" rel="noopener noreferrer" class="opt-btn">Przewodnik PDF</a>
            <button id="cr-go-method" type="button" class="opt-btn">Metodologia</button>
          </div>
        </div>
      </header>

      <section class="creator-step no-print">
        <div class="creator-step-head">
          <span class="step-num">1</span>
          <h2>Przygotuj prywatny Arkusz Google</h2>
        </div>
        <ol class="creator-mini-steps">
          <li>Kliknij poniżej, aby utworzyć własną kopię Arkusza (zawiera gotowy skrypt <code>Code.gs</code>).</li>
          <li>Na zakładce <code>START</code> wpisz w żółtą komórkę <code>B2</code> jednorazowe hasło do panelu (min. 8 znaków).</li>
          <li>Wybierz <strong>Rozszerzenia → Apps Script → Wdróż → Nowe wdrożenie → Aplikacja internetowa</strong> (<em>Wykonaj jako: Ja</em>, <em>Kto ma dostęp: Każdy</em>) i skopiuj adres kończący się na <code>/exec</code>.</li>
        </ol>
        <div class="creator-step1-bar">
          <span id="cr-template-slot"></span>
          <p class="creator-inline-warn mb-0">
            <strong>Nie klikaj przycisku „Udostępnij” na Arkuszu</strong> — Arkusz pozostaje prywatny; dostęp „Każdy” ustawiasz tylko w oknie <em>Wdróż</em>.
          </p>
        </div>
      </section>

      <section class="creator-step no-print">
        <div class="creator-step-head">
          <span class="step-num">2</span>
          <h2>Połącz swój Arkusz i wygeneruj kody QR</h2>
        </div>

        <div class="field mb-14">
          <label class="q" for="cr-exec-url">Adres Web App z Apps Script (kończący się na <code>/exec</code>):</label>
          <input id="cr-exec-url" type="url" class="creator-input" placeholder="https://script.google.com/macros/s/AKfycb.../exec" autocomplete="off" spellcheck="false" />
          <div id="cr-exec-err" class="alert err hidden mt-8"></div>
        </div>

        <div class="creator-actions-row">
          <button id="cr-btn-run" type="button" class="btn">Sprawdź połączenie i wygeneruj kody QR</button>
        </div>

        <details id="cr-advanced" class="creator-advanced">
          <summary>Opcje zaawansowane (nazwa sesji, własny adres formularza)</summary>
          <div class="creator-two-col mt-12">
            <div class="field mb-0">
              <label class="q" for="cr-session-id">Nazwa sesji (opcjonalnie):</label>
              <input id="cr-session-id" type="text" class="creator-input" maxlength="32" placeholder="domyślnie bieżąca data (RRRR-MM-DD)" autocomplete="off" spellcheck="false" />
              <div class="sgic-hint">Litery bez polskich znaków, cyfry, <code>-</code> i <code>_</code> (np. <code>gr1-wtorek</code>).</div>
            </div>
            <div class="field mb-0">
              <label class="q" for="cr-base-url">Adres formularza dla studentów:</label>
              <input id="cr-base-url" type="url" class="creator-input" placeholder="https://twoja-domena.pages.dev/uwaga/v2/" autocomplete="off" spellcheck="false" />
              <div class="sgic-hint">Domyślny neutralny adres z konfiguracji — zmień tylko przy własnym hostingu.</div>
            </div>
          </div>
        </details>

        <div id="cr-base-warn" class="alert warn hidden mt-12"></div>
        <div id="cr-session-err" class="alert err hidden mt-12"></div>
        <div id="cr-health-box" class="hidden mt-12"></div>
      </section>

      <section id="cr-output-section" class="creator-step hidden">
        <div class="creator-output-head no-print">
          <div class="creator-step-head mb-0">
            <span class="step-num">3</span>
            <h2>Gotowe kody QR na salę</h2>
          </div>
          <button id="cr-btn-print" type="button" class="btn-sm">Drukuj karty QR (A4)</button>
        </div>

        <div id="cr-output-warn" class="alert warn hidden no-print"></div>
        <div id="cr-qr-grid" class="qr-grid"></div>
        <div id="cr-admin-slot" class="no-print"></div>
      </section>
    </div>

    <div id="qr-projector-modal" class="modal-backdrop hidden no-print" role="dialog" aria-modal="true" aria-labelledby="qr-proj-title">
      <div class="modal-dialog qr-proj-dialog">
        <div class="modal-head">
          <h2 id="qr-proj-title">Kod QR</h2>
          <button id="qr-proj-close" type="button" class="modal-close" aria-label="Zamknij podgląd">✕</button>
        </div>
        <div id="qr-proj-svg-wrap" class="qr-proj-svg-wrap"></div>
        <p id="qr-proj-hint" class="sub text-center mb-0"></p>
      </div>
    </div>
  `;

  // Przycisk szablonu /copy czytany bezpośrednio z config.js (bez duplikowania URL)
  const tplSlot = document.getElementById('cr-template-slot');
  if (config.sheetTemplateCopyUrl && /^https:\/\/docs\.google\.com\/spreadsheets\//i.test(config.sheetTemplateCopyUrl)) {
    const a = document.createElement('a');
    a.href = config.sheetTemplateCopyUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'btn';
    a.textContent = 'Utwórz kopię Arkusza Google →';
    tplSlot.appendChild(a);
  } else {
    const span = document.createElement('span');
    span.className = 'small-note';
    span.textContent = 'Szablon /copy: zobacz docs/szablon-arkusza-spec.md lub Przewodnik PDF.';
    tplSlot.appendChild(span);
  }

  document.getElementById('cr-go-method').addEventListener('click', () => onNavigate('?etap=metodologia'));

  const execInput = document.getElementById('cr-exec-url');
  const baseInput = document.getElementById('cr-base-url');
  const sessInput = document.getElementById('cr-session-id');
  const advDetails = document.getElementById('cr-advanced');
  const execErrEl = document.getElementById('cr-exec-err');
  const baseWarnEl = document.getElementById('cr-base-warn');
  const sessErrEl = document.getElementById('cr-session-err');
  const healthBox = document.getElementById('cr-health-box');
  const outputSec = document.getElementById('cr-output-section');
  const outputWarn = document.getElementById('cr-output-warn');
  const qrGrid = document.getElementById('cr-qr-grid');
  const adminSlot = document.getElementById('cr-admin-slot');
  const btnRun = document.getElementById('cr-btn-run');
  const btnPrint = document.getElementById('cr-btn-print');

  const projModal = document.getElementById('qr-projector-modal');
  const projDialog = projModal.querySelector('.modal-dialog');
  const projTitle = document.getElementById('qr-proj-title');
  const projSvgWrap = document.getElementById('qr-proj-svg-wrap');
  const projHint = document.getElementById('qr-proj-hint');
  const projClose = document.getElementById('qr-proj-close');

  // Domyślna wartość z config.js bez duplikowania logiki
  if (config.blindRunnerUrl) {
    baseInput.value = config.blindRunnerUrl;
  }

  let projOpen = false;
  function openProjectorModal(titleText, urlText, hintText) {
    projTitle.textContent = titleText;
    projSvgWrap.replaceChildren(createQrSvgElement(urlText, 4));
    projHint.textContent = hintText;
    projOpen = true;
    projModal.classList.remove('hidden');
    projClose.focus();
  }
  function closeProjectorModal() {
    if (!projOpen) return;
    projOpen = false;
    projModal.classList.add('hidden');
  }
  projClose.addEventListener('click', closeProjectorModal);
  projDialog.addEventListener('click', (e) => e.stopPropagation());
  projModal.addEventListener('click', (e) => {
    if (e.target === projModal) closeProjectorModal();
  });
  window.addEventListener('keydown', (e) => {
    if (projOpen && e.key === 'Escape') {
      e.preventDefault();
      closeProjectorModal();
    }
  });

  btnPrint.addEventListener('click', () => window.print());

  function clearErrors() {
    execErrEl.classList.add('hidden');
    execErrEl.textContent = '';
    baseWarnEl.classList.add('hidden');
    baseWarnEl.textContent = '';
    sessErrEl.classList.add('hidden');
    sessErrEl.textContent = '';
  }

  function validateInputs() {
    const parsedExec = parseInstructorWebAppUrl(execInput.value);
    if (!parsedExec.ok) {
      execErrEl.textContent = URL_ERROR_TEXT[parsedExec.errorCode] || URL_ERROR_TEXT.INVALID_EXEC_URL;
      execErrEl.classList.remove('hidden');
      execInput.focus();
      return null;
    }

    const baseCheck = validateBlindRunnerBaseUrl(baseInput.value);
    if (!baseCheck.ok) {
      advDetails.open = true;
      baseWarnEl.textContent = BASE_ERROR_TEXT[baseCheck.errorCode] || BASE_ERROR_TEXT.INVALID_BASE_URL;
      baseWarnEl.classList.remove('hidden');
      baseInput.focus();
      return null;
    }

    const sid = sessInput.value.trim();
    if (sid && !isValidSessionId(sid)) {
      advDetails.open = true;
      sessErrEl.textContent = 'Nieprawidłowa nazwa sesji — użyj 1–32 znaków (litery bez polskich znaków, cyfry, - lub _, bez znaku - na początku).';
      sessErrEl.classList.remove('hidden');
      sessInput.focus();
      return null;
    }

    const links = buildSessionLinks({
      blindRunnerBaseUrl: baseCheck.normalizedUrl,
      scriptId: parsedExec.scriptId,
      sessionId: sid
    });
    if (!links.ok) {
      advDetails.open = true;
      baseWarnEl.textContent = BASE_ERROR_TEXT[links.errorCode] || 'Nie udało się zbudować linków sesji.';
      baseWarnEl.classList.remove('hidden');
      return null;
    }

    return { parsedExec, links };
  }

  function renderGeneratedOutputs(links, warningBannerText = '') {
    qrGrid.replaceChildren();
    adminSlot.replaceChildren();

    if (warningBannerText) {
      outputWarn.textContent = warningBannerText;
      outputWarn.classList.remove('hidden');
    } else {
      outputWarn.textContent = '';
      outputWarn.classList.add('hidden');
    }

    // Wyłącznie 2 karty QR dla studentów (świadomie ZERO QR dla Panelu wyników!)
    const qrDefs = [
      {
        title: 'Część 1 — przed napojem (T0)',
        subtitle: 'Zeskanuj aparatem telefonu przed rozdaniem kubków',
        url: links.t0Url,
        pngName: 'qr-czesc-1-t0.png'
      },
      {
        title: 'Część 2 — po przerwie (T1)',
        subtitle: 'Zeskanuj po przerwie (na sygnał prowadzącego)',
        url: links.t1Url,
        pngName: 'qr-czesc-2-t1.png'
      }
    ];

    for (const qd of qrDefs) {
      const card = document.createElement('div');
      card.className = 'qr-card';

      const h3 = document.createElement('h3');
      h3.textContent = qd.title;

      const sub = document.createElement('p');
      sub.className = 'small-note text-center mb-8';
      sub.textContent = qd.subtitle;

      const svgWrap = document.createElement('div');
      svgWrap.className = 'qr-svg-wrap';
      svgWrap.appendChild(createQrSvgElement(qd.url, 4));

      const actions = document.createElement('div');
      actions.className = 'qr-card-actions no-print';

      const btnProj = document.createElement('button');
      btnProj.type = 'button';
      btnProj.className = 'btn-sm btn-step';
      btnProj.textContent = 'Rzutnik';
      btnProj.addEventListener('click', () => openProjectorModal(qd.title, qd.url, qd.subtitle));

      const btnPng = document.createElement('button');
      btnPng.type = 'button';
      btnPng.className = 'btn-sm';
      btnPng.textContent = 'Pobierz PNG';
      btnPng.addEventListener('click', () => downloadQrAsPng(qd.url, qd.pngName));

      const btnCopy = document.createElement('button');
      btnCopy.type = 'button';
      btnCopy.className = 'btn-sm btn-logout';
      btnCopy.textContent = 'Kopiuj link';
      btnCopy.addEventListener('click', async () => {
        const ok = await copyString(qd.url);
        btnCopy.textContent = ok ? 'Skopiowano ✓' : 'Błąd kopiowania';
        setTimeout(() => { btnCopy.textContent = 'Kopiuj link'; }, 1800);
      });

      actions.appendChild(btnProj);
      actions.appendChild(btnPng);
      actions.appendChild(btnCopy);

      card.appendChild(h3);
      card.appendChild(sub);
      card.appendChild(svgWrap);
      card.appendChild(actions);
      qrGrid.appendChild(card);
    }

    // Osobny boks wyłącznie dla prowadzącego (Panel wyników — bez QR)
    const adminCard = document.createElement('div');
    adminCard.className = 'creator-link-card is-admin mt-16';

    const top = document.createElement('div');
    top.className = 'creator-link-top';
    const strong = document.createElement('strong');
    strong.textContent = 'Panel wyników — wyłącznie na Twój laptop';
    const badge = document.createElement('span');
    badge.className = 'creator-badge-warn';
    badge.textContent = 'Bez QR · hasło z START!B2';
    top.appendChild(strong);
    top.appendChild(badge);

    const hint = document.createElement('p');
    hint.className = 'small-note mb-8';
    hint.textContent = 'Zapisz ten adres w zakładce przeglądarki lub skopiuj do notatki — nie pokazuj go studentom.';

    const urlBox = document.createElement('div');
    urlBox.className = 'creator-url-row';

    const inp = document.createElement('input');
    inp.id = 'cr-panel-url';
    inp.type = 'text';
    inp.readOnly = true;
    inp.className = 'creator-url-out';
    inp.value = links.resultsUrl;
    inp.setAttribute('aria-label', 'Link do Panelu wyników');

    const btnCopyAdmin = document.createElement('button');
    btnCopyAdmin.type = 'button';
    btnCopyAdmin.className = 'btn-sm';
    btnCopyAdmin.textContent = 'Kopiuj';
    btnCopyAdmin.addEventListener('click', async () => {
      const ok = await copyString(links.resultsUrl);
      btnCopyAdmin.textContent = ok ? 'Skopiowano ✓' : 'Zaznacz ręcznie';
      setTimeout(() => { btnCopyAdmin.textContent = 'Kopiuj'; }, 1800);
    });

    const openAdmin = document.createElement('a');
    openAdmin.href = links.resultsUrl;
    openAdmin.target = '_blank';
    openAdmin.rel = 'noopener noreferrer';
    openAdmin.className = 'btn-sm btn-step';
    openAdmin.textContent = 'Otwórz panel';

    urlBox.appendChild(inp);
    urlBox.appendChild(btnCopyAdmin);
    urlBox.appendChild(openAdmin);

    adminCard.appendChild(top);
    adminCard.appendChild(hint);
    adminCard.appendChild(urlBox);
    adminSlot.appendChild(adminCard);

    outputSec.classList.remove('hidden');
    outputSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderHealthDiagnosticError(execUrl, errMsg, fallbackLinks) {
    healthBox.replaceChildren();
    healthBox.className = 'alert err mt-12';

    const title = document.createElement('strong');
    title.textContent = 'Nie udało się połączyć z Twoim Arkuszem — sprawdź 3 rzeczy:';
    healthBox.appendChild(title);

    const ul = document.createElement('ul');
    ul.className = 'creator-checklist';
    const checks = [
      'W Apps Script → Wdróż → Zarządzaj wdrożeniami ustaw: „Wykonaj jako: Ja” oraz „Kto ma dostęp: Każdy”.',
      'Konta uczelniane Google Workspace często blokują dostęp „Każdy” — przetestuj na prywatnym koncie Google.',
      'Jeśli używasz blokera (np. Brave Shields / uBlock), wyłącz go na chwilę lub kliknij test w nowej karcie poniżej.'
    ];
    for (const c of checks) {
      const li = document.createElement('li');
      li.textContent = c;
      ul.appendChild(li);
    }
    healthBox.appendChild(ul);

    const detail = document.createElement('p');
    detail.className = 'small-note mt-6 mb-8';
    detail.textContent = `Szczegół techniczny: ${errMsg}`;
    healthBox.appendChild(detail);

    const row = document.createElement('div');
    row.className = 'creator-actions-row';

    const sep = execUrl.includes('?') ? '&' : '?';
    const testLink = document.createElement('a');
    testLink.href = execUrl + sep + 'action=health';
    testLink.target = '_blank';
    testLink.rel = 'noopener noreferrer';
    testLink.className = 'btn-sm btn-step inline-btn';
    testLink.textContent = 'Sprawdź w nowej karcie →';

    const btnForce = document.createElement('button');
    btnForce.id = 'cr-btn-force-qr';
    btnForce.type = 'button';
    btnForce.className = 'btn-sm btn-logout';
    btnForce.textContent = 'Wygeneruj kody QR mimo błędu';
    btnForce.addEventListener('click', () => {
      renderGeneratedOutputs(
        fallbackLinks,
        'Uwaga: połączenie z Arkuszem Google NIE zostało zweryfikowane. Przed zajęciami koniecznie zeskanuj kod QR na własnym telefonie i upewnij się, że odpowiedź zapisuje się w Arkuszu.'
      );
    });

    row.appendChild(testLink);
    row.appendChild(btnForce);
    healthBox.appendChild(row);
  }

  function renderHealthSuccess(data, links) {
    healthBox.replaceChildren();
    const versionOk = data && data.ok === true && data.api_version === 2 && data.app_id === 'uwaga-v2';
    const keyOk = Boolean(data && data.admin_key_configured);
    const accepting = data && data.accepting_responses !== false;

    healthBox.className = versionOk && keyOk ? 'alert ok mt-12' : 'alert warn mt-12';

    const heading = document.createElement('strong');
    heading.textContent = versionOk
      ? (keyOk ? 'Połączenie poprawne — kody QR są gotowe poniżej ✓' : 'Połączenie działa, ale dokończ ustawienie hasła w START!B2:')
      : 'Połączono, ale skrypt nie zwraca oczekiwanej wersji backendu (v2).';
    healthBox.appendChild(heading);

    const ul = document.createElement('ul');
    ul.className = 'creator-checklist';
    const items = [
      keyOk
        ? 'Hasło panelu (START!B2): zapisane i automatycznie ukryte ✓'
        : (data && data.admin_key_error === 'WEAK_ADMIN_KEY'
          ? 'Hasło w START!B2 jest za krótkie lub domyślne — wpisz min. 8 znaków i kliknij ponownie.'
          : 'Brak hasła w START!B2 — wpisz hasło (min. 8 znaków) w żółtą komórkę na zakładce START.'),
      `Zapis odpowiedzi: ${accepting ? 'OTWARTY ✓' : 'ZAMKNIĘTY (otwórz go w Panelu wyników przed zajęciami)'}`
    ];
    for (const txt of items) {
      const li = document.createElement('li');
      li.textContent = txt;
      ul.appendChild(li);
    }
    healthBox.appendChild(ul);

    let warnBanner = '';
    if (!versionOk) {
      warnBanner = 'Uwaga: skrypt pod podanym adresem nie zwrócił oczekiwanej wersji v2 — upewnij się, że wkleiłeś/aś aktualny plik Code.gs przed użyciem kodów QR.';
    } else if (!keyOk) {
      warnBanner = 'Uwaga: nie wykryto poprawnego hasła w START!B2. Wpisz hasło (min. 8 znaków) w Arkuszu przed zajęciami, aby móc zalogować się do Panelu wyników.';
    } else if (!accepting) {
      warnBanner = 'Uwaga: zapis odpowiedzi jest obecnie ZAMKNIĘTY — otwórz go przyciskiem w Panelu wyników przed startem zajęć.';
    }
    renderGeneratedOutputs(links, warnBanner);
  }

  btnRun.addEventListener('click', async () => {
    clearErrors();
    outputSec.classList.add('hidden');

    const validated = validateInputs();
    if (!validated) return;

    btnRun.disabled = true;
    btnRun.textContent = 'Sprawdzam połączenie…';
    healthBox.className = 'alert info mt-12';
    healthBox.textContent = 'Łączę się z Twoim skryptem Google Apps Script…';

    try {
      const data = await checkBackendHealth(validated.parsedExec.execUrl);
      renderHealthSuccess(data, validated.links);
    } catch (err) {
      renderHealthDiagnosticError(
        validated.parsedExec.execUrl,
        err ? err.message : 'TypeError: Failed to fetch',
        validated.links
      );
    } finally {
      btnRun.disabled = false;
      btnRun.textContent = 'Sprawdź połączenie i wygeneruj kody QR';
    }
  });
}
