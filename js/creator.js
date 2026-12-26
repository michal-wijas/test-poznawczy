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
  EMPTY_URL: 'Wklej adres Web App (kończący się na /exec) z Google Apps Script.',
  SPREADSHEET_URL: 'Wkleiłeś/aś link do samego Arkusza Google (docs.google.com/spreadsheets/...) zamiast adresu wdrożonej Aplikacji internetowej (/exec). Otwórz w Arkuszu: Rozszerzenia → Apps Script → Wdróż i skopiuj link /exec. Upewnij się też, że Arkusz jest PRYWATNY (nie klikaj przycisku „Udostępnij”!).',
  DEV_DEPLOYMENT_URL: 'Wkleiłeś/aś link testowy kończący się na /dev — wymaga on logowania na Twoje konto Google i nie zadziała na telefonach studentów. Skopiuj adres produkcyjny kończący się na /exec (Apps Script → Wdróż → Zarządzaj wdrożeniami).',
  WORKSPACE_DOMAIN_URL: 'Wykryto adres z domeny Google Workspace (/a/macros/...). Konta uczelniane Workspace zwykle blokują anonimowy dostęp „Każdy” oraz używają innej ścieżki niż standardowy Blind Runner (/macros/s/.../exec). Użyj standardowego wdrożenia lub ścieżki JATOS/MindProbe.',
  INVALID_EXEC_URL: 'Nieprawidłowy adres. Oczekiwany format to: https://script.google.com/macros/s/<ID_WDROŻENIA>/exec'
});

const BASE_ERROR_TEXT = Object.freeze({
  EMPTY_BASE_URL: 'Wpisz rzeczywisty adres wdrożonego Blind Runnera (np. https://twoja-nazwa.pages.dev/uwaga/v2/), zanim wygenerujesz linki i kody QR.',
  PLACEHOLDER_BASE_URL: 'Adres Blind Runnera zawiera nieuzupełniony placeholder — wpisz prawdziwy adres HTTPS swojego wdrożenia Cloudflare Pages, aby uniknąć wygenerowania niedziałających kodów QR.',
  INVALID_BASE_URL: 'Nieprawidłowy adres Blind Runnera — wymagany jest poprawny adres zaczynający się od https:// (lub http://localhost do testów lokalnych).'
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
      <div class="method-header no-print">
        <h1>Kreator Sesji Live (B++)</h1>
        <p class="sub">
          Wygeneruj gotowe linki i lokalne kody QR dla własnych zajęć — bez zakładania konta na GitHubie. Całość działa <strong>w 100% lokalnie w Twojej przeglądarce</strong> (Twój adres <code>/exec</code> nie jest nigdzie zapisywany ani wysyłany do autora).
        </p>
        <div class="method-actions">
          <span id="cr-template-slot"></span>
          <a href="./docs/przewodnik-prowadzacego.pdf" target="_blank" rel="noopener noreferrer" class="opt-btn">Przewodnik PDF (2 str. A4)</a>
          <button id="cr-go-method" type="button" class="opt-btn">Metodologia</button>
        </div>
      </div>

      <section class="method-section no-print">
        <h2>1. Wklej adres swojego Web App (<code>/exec</code>)</h2>
        <div class="alert warn">
          <strong>Pamiętaj o Arkuszu Google:</strong> wpisz jednorazowe hasło (min. 8 znaków) w <code>START!B2</code>, wdróż Web App (<em>Wykonaj jako: Ja</em>, <em>Kto ma dostęp: Każdy</em>) i <strong>NIE klikaj niebieskiego przycisku „Udostępnij” (Share) na Arkuszu</strong>.
        </div>

        <div class="field">
          <label class="q" for="cr-exec-url">Adres Web App z Google Apps Script (kończący się na <code>/exec</code>):</label>
          <input id="cr-exec-url" type="url" class="creator-input" placeholder="https://script.google.com/macros/s/AKfycb.../exec" autocomplete="off" spellcheck="false" />
          <div id="cr-exec-err" class="alert err hidden mt-8"></div>
        </div>

        <div class="creator-two-col">
          <div class="field">
            <label class="q" for="cr-base-url">Adres Blind Runnera (Cloudflare Pages <code>/uwaga/v2/</code>):</label>
            <input id="cr-base-url" type="url" class="creator-input" placeholder="https://twoja-nazwa.pages.dev/uwaga/v2/" autocomplete="off" spellcheck="false" />
            <div class="sgic-hint">Wymagany rzeczywisty adres HTTPS wdrożonego Blind Runnera (lub <code>http://localhost:...</code> w testach).</div>
          </div>

          <div class="field">
            <label class="q" for="cr-session-id">Identyfikator sesji (opcjonalnie, np. <code>2026-12-26-gr1</code>):</label>
            <input id="cr-session-id" type="text" class="creator-input" maxlength="32" placeholder="domyślnie bieżąca data (YYYY-MM-DD)" autocomplete="off" spellcheck="false" />
            <div class="sgic-hint">Dozwolone litery, cyfry, <code>-</code> i <code>_</code> (bez spacji i polskich znaków).</div>
          </div>
        </div>

        <div id="cr-base-warn" class="alert warn hidden"></div>
        <div id="cr-session-err" class="alert err hidden"></div>

        <div class="creator-actions-row">
          <button id="cr-btn-health" type="button" class="btn">Sprawdź połączenie (?action=health)</button>
          <button id="cr-btn-generate" type="button" class="btn secondary">Generuj linki i kody QR</button>
        </div>

        <div id="cr-health-box" class="hidden mt-12"></div>
      </section>

      <section id="cr-output-section" class="method-section hidden">
        <div class="creator-output-head no-print">
          <h2>2. Gotowe linki i kody QR na salę</h2>
          <button id="cr-btn-print" type="button" class="btn-sm">Drukuj karty QR (A4)</button>
        </div>

        <div id="cr-links-list" class="creator-links-list no-print"></div>
        <div id="cr-qr-grid" class="qr-grid"></div>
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

  // Opcjonalny przycisk szablonu /copy (gdy skonfigurowany w config.js)
  const tplSlot = document.getElementById('cr-template-slot');
  if (config.sheetTemplateCopyUrl && /^https:\/\/docs\.google\.com\/spreadsheets\//i.test(config.sheetTemplateCopyUrl)) {
    const a = document.createElement('a');
    a.href = config.sheetTemplateCopyUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'btn';
    a.textContent = 'Utwórz kopię Arkusza Google (/copy) →';
    tplSlot.appendChild(a);
  } else {
    const span = document.createElement('span');
    span.className = 'small-note';
    span.textContent = 'Szablon /copy: zobacz docs/szablon-arkusza-spec.md lub Stronę 2 PDF.';
    tplSlot.appendChild(span);
  }

  document.getElementById('cr-go-method').addEventListener('click', () => onNavigate('?etap=metodologia'));

  const execInput = document.getElementById('cr-exec-url');
  const baseInput = document.getElementById('cr-base-url');
  const sessInput = document.getElementById('cr-session-id');
  const execErrEl = document.getElementById('cr-exec-err');
  const baseWarnEl = document.getElementById('cr-base-warn');
  const sessErrEl = document.getElementById('cr-session-err');
  const healthBox = document.getElementById('cr-health-box');
  const outputSec = document.getElementById('cr-output-section');
  const linksList = document.getElementById('cr-links-list');
  const qrGrid = document.getElementById('cr-qr-grid');
  const btnHealth = document.getElementById('cr-btn-health');
  const btnGen = document.getElementById('cr-btn-generate');
  const btnPrint = document.getElementById('cr-btn-print');

  const projModal = document.getElementById('qr-projector-modal');
  const projDialog = projModal.querySelector('.modal-dialog');
  const projTitle = document.getElementById('qr-proj-title');
  const projSvgWrap = document.getElementById('qr-proj-svg-wrap');
  const projHint = document.getElementById('qr-proj-hint');
  const projClose = document.getElementById('qr-proj-close');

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

  function renderHealthDiagnosticError(execUrl, errMsg) {
    healthBox.replaceChildren();
    healthBox.className = 'alert err mt-12';

    const title = document.createElement('strong');
    title.textContent = 'Nie udało się połączyć z adresem Web App (błąd sieci / CORS / dostępu):';
    healthBox.appendChild(title);

    const detail = document.createElement('p');
    detail.className = 'small-note mt-6 mb-8';
    detail.textContent = `Szczegół techniczny: ${errMsg}`;
    healthBox.appendChild(detail);

    const ul = document.createElement('ul');
    ul.className = 'creator-checklist';
    const checks = [
      'Sprawdź w Apps Script → Wdróż → Zarządzaj wdrożeniami, czy ustawiono: „Wykonaj jako: Ja” oraz „Kto ma dostęp: Każdy”.',
      'Jeśli używasz konta uczelnianego (Google Workspace), administrator domeny może blokować publiczne aplikacje Apps Script.',
      'Wyłącz na chwilę agresywny bloker (np. Brave Shields / uBlock) blokujący żądania do script.google.com.',
      'Otwórz poniższy przycisk w nowej karcie — jeśli Google wyświetli ekran logowania, brakuje ustawienia „Kto ma dostęp: Każdy”.'
    ];
    for (const c of checks) {
      const li = document.createElement('li');
      li.textContent = c;
      ul.appendChild(li);
    }
    healthBox.appendChild(ul);

    const sep = execUrl.includes('?') ? '&' : '?';
    const testLink = document.createElement('a');
    testLink.href = execUrl + sep + 'action=health';
    testLink.target = '_blank';
    testLink.rel = 'noopener noreferrer';
    testLink.className = 'btn-sm mt-8 inline-btn';
    testLink.textContent = 'Otwórz test ?action=health w nowej karcie →';
    healthBox.appendChild(testLink);
  }

  function renderHealthSuccess(data) {
    healthBox.replaceChildren();
    const versionOk = data && data.ok === true && data.api_version === 2 && data.app_id === 'uwaga-v2';
    const keyOk = Boolean(data && data.admin_key_configured);
    const accepting = data && data.accepting_responses !== false;

    healthBox.className = versionOk && keyOk ? 'alert ok mt-12' : 'alert warn mt-12';

    const heading = document.createElement('strong');
    heading.textContent = versionOk
      ? (keyOk ? 'Połączenie poprawne — backend gotowy do zajęć!' : 'Połączenie działa, ale dokończ ustawienie hasła w START!B2:')
      : 'Połączono, ale odpowiedź nie pasuje do oczekiwanego backendu uwaga-v2 (api_version: 2).';
    healthBox.appendChild(heading);

    const ul = document.createElement('ul');
    ul.className = 'creator-checklist';

    const items = [
      `Backend: api_version = ${String(data && data.api_version)} | app_id = ${String(data && data.app_id)}`,
      keyOk
        ? 'Hasło panelu (START!B2): skonfigurowane i automatycznie ukryte (SHA-256) ✓'
        : (data && data.admin_key_error === 'WEAK_ADMIN_KEY'
          ? 'Hasło panelu (START!B2): ZA KRÓTKIE lub domyślny tekst — wpisz min. 8 znaków w START!B2 i kliknij ponownie.'
          : 'Hasło panelu (START!B2): BRAK — utwórz zakładkę START, sformatuj B2 jako Zwykły tekst (@) i wpisz hasło min. 8 znaków.'),
      `Przyjmowanie odpowiedzi (kill-switch): ${accepting ? 'OTWARTE' : 'ZAMKNIĘTE'}`
    ];

    for (const txt of items) {
      const li = document.createElement('li');
      li.textContent = txt;
      ul.appendChild(li);
    }
    healthBox.appendChild(ul);
  }

  btnHealth.addEventListener('click', async () => {
    clearErrors();
    const parsed = parseInstructorWebAppUrl(execInput.value);
    if (!parsed.ok) {
      execErrEl.textContent = URL_ERROR_TEXT[parsed.errorCode] || URL_ERROR_TEXT.INVALID_EXEC_URL;
      execErrEl.classList.remove('hidden');
      return;
    }

    btnHealth.disabled = true;
    btnHealth.textContent = 'Sprawdzanie…';
    healthBox.className = 'alert info mt-12';
    healthBox.textContent = 'Wysyłam testowe żądanie GET ?action=health (credentials: omit)…';

    try {
      const data = await checkBackendHealth(parsed.execUrl);
      renderHealthSuccess(data);
    } catch (err) {
      renderHealthDiagnosticError(parsed.execUrl, err ? err.message : 'TypeError: Failed to fetch');
    } finally {
      btnHealth.disabled = false;
      btnHealth.textContent = 'Sprawdź połączenie (?action=health)';
    }
  });

  function renderGeneratedOutputs(links) {
    linksList.replaceChildren();
    qrGrid.replaceChildren();

    const linkDefs = [
      {
        title: 'Część 1 – pomiar bazowy (T0)',
        url: links.t0Url,
        badge: 'Dla studentów (przed napojem)',
        isAdmin: false
      },
      {
        title: 'Część 2 – zadanie uwagi i skale (T1)',
        url: links.t1Url,
        badge: 'Dla studentów (po przerwie 15–20 min)',
        isAdmin: false
      },
      {
        title: 'Panel wyników (wymaga hasła z START!B2)',
        url: links.resultsUrl,
        badge: 'TYLKO DLA PROWADZĄCEGO — bez kodu QR',
        isAdmin: true
      }
    ];

    for (const def of linkDefs) {
      const row = document.createElement('div');
      row.className = def.isAdmin ? 'creator-link-card is-admin' : 'creator-link-card';

      const top = document.createElement('div');
      top.className = 'creator-link-top';
      const strong = document.createElement('strong');
      strong.textContent = def.title;
      const badge = document.createElement('span');
      badge.className = def.isAdmin ? 'creator-badge-warn' : 'creator-badge';
      badge.textContent = def.badge;
      top.appendChild(strong);
      top.appendChild(badge);

      const urlBox = document.createElement('div');
      urlBox.className = 'creator-url-row';

      const inp = document.createElement('input');
      inp.type = 'text';
      inp.readOnly = true;
      inp.className = 'creator-url-out';
      inp.value = def.url;
      inp.setAttribute('aria-label', def.title);

      const btnCopy = document.createElement('button');
      btnCopy.type = 'button';
      btnCopy.className = 'btn-sm';
      btnCopy.textContent = 'Kopiuj';
      btnCopy.addEventListener('click', async () => {
        const ok = await copyString(def.url);
        btnCopy.textContent = ok ? 'Skopiowano ✓' : 'Zaznacz ręcznie';
        setTimeout(() => { btnCopy.textContent = 'Kopiuj'; }, 1800);
      });

      const openA = document.createElement('a');
      openA.href = def.url;
      openA.target = '_blank';
      openA.rel = 'noopener noreferrer';
      openA.className = 'btn-sm btn-step';
      openA.textContent = 'Otwórz';

      urlBox.appendChild(inp);
      urlBox.appendChild(btnCopy);
      urlBox.appendChild(openA);

      row.appendChild(top);
      row.appendChild(urlBox);
      linksList.appendChild(row);
    }

    // Wyłącznie 2 karty QR (T0 i T1 — świadomie ZERO QR dla Panelu wyników!)
    const qrDefs = [
      {
        title: 'Część 1 – Pomiar bazowy (T0)',
        subtitle: 'Zeskanuj aparatem telefonu przed wypiciem napoju',
        url: links.t0Url,
        pngName: 'qr-czesc-1-t0.png'
      },
      {
        title: 'Część 2 – Zadanie uwagi (T1)',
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
      btnProj.textContent = 'Powiększ na rzutnik';
      btnProj.addEventListener('click', () => openProjectorModal(qd.title, qd.url, qd.subtitle));

      const btnPng = document.createElement('button');
      btnPng.type = 'button';
      btnPng.className = 'btn-sm';
      btnPng.textContent = 'Pobierz PNG';
      btnPng.addEventListener('click', () => downloadQrAsPng(qd.url, qd.pngName));

      actions.appendChild(btnProj);
      actions.appendChild(btnPng);

      card.appendChild(h3);
      card.appendChild(sub);
      card.appendChild(svgWrap);
      card.appendChild(actions);
      qrGrid.appendChild(card);
    }

    outputSec.classList.remove('hidden');
    outputSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  btnGen.addEventListener('click', () => {
    clearErrors();
    outputSec.classList.add('hidden');

    const parsedExec = parseInstructorWebAppUrl(execInput.value);
    if (!parsedExec.ok) {
      execErrEl.textContent = URL_ERROR_TEXT[parsedExec.errorCode] || URL_ERROR_TEXT.INVALID_EXEC_URL;
      execErrEl.classList.remove('hidden');
      return;
    }

    // Strażnik bazowego URL Blind Runnera: blokada pustego adresu i placeholderów!
    const baseCheck = validateBlindRunnerBaseUrl(baseInput.value);
    if (!baseCheck.ok) {
      baseWarnEl.textContent = BASE_ERROR_TEXT[baseCheck.errorCode] || BASE_ERROR_TEXT.INVALID_BASE_URL;
      baseWarnEl.classList.remove('hidden');
      baseInput.focus();
      return;
    }

    const sid = sessInput.value.trim();
    if (sid && !isValidSessionId(sid)) {
      sessErrEl.textContent = 'Nieprawidłowy identyfikator sesji (użyj 1–32 znaków: litery ASCII, cyfry, - lub _, bez znaku - na początku).';
      sessErrEl.classList.remove('hidden');
      return;
    }

    const links = buildSessionLinks({
      blindRunnerBaseUrl: baseCheck.normalizedUrl,
      scriptId: parsedExec.scriptId,
      sessionId: sid
    });
    if (!links.ok) {
      baseWarnEl.textContent = BASE_ERROR_TEXT[links.errorCode] || 'Nie udało się zbudować linków sesji.';
      baseWarnEl.classList.remove('hidden');
      return;
    }

    renderGeneratedOutputs(links);
  });
}
