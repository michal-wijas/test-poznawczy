// ============================================================================
// js/app.js — Router formularza zajęciowego (#s=<SCRIPT_ID>, fallback ?s=)
// ============================================================================
import { CONFIG } from '../config.js';
import {
  buildAppsScriptExecUrl,
  buildStageUrl,
  extractScriptIdFromLocation,
  mutateQueryPreservingHash
} from './routing.js';
import { createLiveStorage, getActiveSessionId } from './storage.js';
import { renderT0, renderT1 } from './forms.js';

const app = document.getElementById('app');
const privacyFooterMount = document.getElementById('privacy-footer-mount');

document.body.classList.add('is-live');
document.title = 'Zadanie uwagi – formularz';

function navigateTo(queryAndHash) {
  window.location.href = queryAndHash;
}

function renderSessionLinkError(errorCode) {
  const wrap = document.createElement('div');
  wrap.className = 'wrap';

  const card = document.createElement('div');
  card.className = 'card';

  const alert = document.createElement('div');
  alert.className = 'alert warn';
  const title = document.createElement('strong');
  title.textContent = errorCode === 'INVALID_SCRIPT_ID'
    ? 'Nieprawidłowy link sesji'
    : 'Brak identyfikatora sesji w adresie';
  alert.appendChild(title);

  const p = document.createElement('p');
  p.className = 'sub mb-0';
  p.textContent = 'Zeskanuj ponownie kod QR albo otwórz pełny link sesji udostępniony przez prowadzącego zajęcia.';

  card.appendChild(alert);
  card.appendChild(p);
  wrap.appendChild(card);
  app.replaceChildren(wrap);
}

function renderStudentMenu() {
  const stages = Array.isArray(CONFIG.liveMenuStages) && CONFIG.liveMenuStages.length
    ? CONFIG.liveMenuStages
    : ['t0', 't1'];
  const showT0 = stages.includes('t0');
  const showT1 = stages.includes('t1');

  const wrap = document.createElement('div');
  wrap.className = 'wrap';

  const card = document.createElement('div');
  card.className = 'card';

  const h1 = document.createElement('h1');
  h1.textContent = CONFIG.studyTitle;

  const sub = document.createElement('p');
  sub.className = 'sub';
  sub.textContent = showT0 && showT1 ? 'Wybierz etap ćwiczenia:' : 'Kliknij poniżej, aby rozpocząć:';

  const grid = document.createElement('div');
  grid.className = 'opt-grid gap-10';

  if (showT0) {
    const a0 = document.createElement('a');
    a0.href = buildStageUrl(window.location.href, 't0');
    a0.className = 'btn';
    a0.textContent = 'Część 1 – pomiar bazowy (T0)';
    grid.appendChild(a0);
  }
  if (showT1) {
    const a1 = document.createElement('a');
    a1.href = buildStageUrl(window.location.href, 't1');
    a1.className = 'btn';
    a1.textContent = 'Część 2 – zadanie uwagi i skale (T1)';
    grid.appendChild(a1);
  }

  card.appendChild(h1);
  card.appendChild(sub);
  card.appendChild(grid);
  wrap.appendChild(card);
  app.replaceChildren(wrap);
}

function mountPrivacyFooter() {
  if (!privacyFooterMount) return;
  privacyFooterMount.replaceChildren();

  const trigger = document.createElement('button');
  trigger.id = 'btn-privacy-info';
  trigger.type = 'button';
  trigger.className = 'btn-link-subtle';
  trigger.textContent = 'Prywatność';

  const backdrop = document.createElement('div');
  backdrop.id = 'privacy-modal';
  backdrop.className = 'modal-backdrop hidden';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'privacy-modal-title');

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog privacy-dialog';

  const head = document.createElement('div');
  head.className = 'modal-head';

  const h2 = document.createElement('h2');
  h2.id = 'privacy-modal-title';
  h2.textContent = 'Informacja o prywatności (RODO)';

  const closeX = document.createElement('button');
  closeX.type = 'button';
  closeX.className = 'modal-close';
  closeX.setAttribute('aria-label', 'Zamknij okno');
  closeX.textContent = '✕';

  head.appendChild(h2);
  head.appendChild(closeX);

  const body = document.createElement('div');
  body.className = 'privacy-body';

  const pController = document.createElement('p');
  const s1 = document.createElement('strong');
  s1.textContent = 'Administrator danych z odpowiedzi: ';
  pController.appendChild(s1);
  pController.appendChild(document.createTextNode(
    'administratorem danych ze zbieranych odpowiedzi jest prowadzący zajęcia lub jego uczelnia. Wypełnione odpowiedzi są wysyłane bezpośrednio z Twojej przeglądarki do prywatnego Arkusza Google prowadzącego i nie przechodzą przez serwer tej strony.'
  ));
  body.appendChild(pController);

  const pStatic = document.createElement('p');
  const s2 = document.createElement('strong');
  s2.textContent = 'Działanie strony statycznej: ';
  pStatic.appendChild(s2);
  pStatic.appendChild(document.createTextNode(
    'ta strona udostępnia wyłącznie statyczny interfejs formularza na infrastrukturze Cloudflare Pages (która w ramach standardowej obsługi połączeń i ochrony sieciowej loguje techniczne metadane, w tym adres IP, z udziałem w ramach EU-US Data Privacy Framework). Strona nie używa plików cookie śledzących ani skryptów analitycznych; identyfikator sesji w części po znaku # nie jest przesyłany w żądaniu HTTP do hostingu.'
  ));
  body.appendChild(pStatic);

  const pLocal = document.createElement('p');
  const s3 = document.createElement('strong');
  s3.textContent = 'Pamięć urządzenia: ';
  pLocal.appendChild(s3);
  pLocal.appendChild(document.createTextNode(
    'przeglądarka przechowuje tymczasowy identyfikator ciągłości między częścią 1 i 2 (czyszczony automatycznie po wysłaniu części 2) oraz nie wysyła plików cookie konta Google przy zapisie formularza.'
  ));
  body.appendChild(pLocal);

  const contactEmail = String(CONFIG.privacyContactEmail || '').trim();
  if (contactEmail && !contactEmail.includes('__BLIND_PRIVACY_EMAIL__')) {
    const pContact = document.createElement('p');
    pContact.className = 'mb-0';
    const s4 = document.createElement('strong');
    s4.textContent = 'Kontakt techniczny (wyłącznie sprawy działania strony, nie dotyczy danych z ankiety): ';
    pContact.appendChild(s4);
    pContact.appendChild(document.createTextNode(contactEmail));
    body.appendChild(pContact);
  }

  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn outline';
  closeBtn.textContent = 'Zamknij';
  actions.appendChild(closeBtn);

  dialog.appendChild(head);
  dialog.appendChild(body);
  dialog.appendChild(actions);
  backdrop.appendChild(dialog);

  let isOpen = false;
  const openModal = () => {
    isOpen = true;
    backdrop.classList.remove('hidden');
    closeBtn.focus();
  };
  const closeModal = () => {
    if (!isOpen) return;
    isOpen = false;
    backdrop.classList.add('hidden');
    trigger.focus();
  };

  trigger.addEventListener('click', openModal);
  closeX.addEventListener('click', closeModal);
  closeBtn.addEventListener('click', closeModal);
  dialog.addEventListener('click', (e) => e.stopPropagation());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (isOpen && e.key === 'Escape') {
      e.preventDefault();
      closeModal();
    }
  });

  privacyFooterMount.appendChild(trigger);
  privacyFooterMount.appendChild(backdrop);
}

async function boot() {
  mountPrivacyFooter();

  const loc = extractScriptIdFromLocation({
    search: window.location.search,
    hash: window.location.hash
  });

  if (!loc.ok) {
    renderSessionLinkError(loc.errorCode);
    return;
  }

  // Gdy wejście nastąpiło awaryjnie przez ?s=<ID>, przenieś s do fragmentu #s=<ID>,
  // aby kolejne kroki nie przesyłały SCRIPT_ID w zapytaniu HTTP.
  if (loc.source === 'query') {
    try {
      const upgraded = mutateQueryPreservingHash(window.location.href, (sp) => sp.delete('s'));
      const hashPrefix = window.location.hash && window.location.hash !== '#'
        ? `${window.location.hash}&s=${encodeURIComponent(loc.scriptId)}`
        : `#s=${encodeURIComponent(loc.scriptId)}`;
      const baseWithoutHash = upgraded.split('#')[0];
      window.history.replaceState(null, '', baseWithoutHash + hashPrefix);
    } catch (_) { /* ignore */ }
  }

  const apiUrl = buildAppsScriptExecUrl(loc.scriptId);
  const runtimeConfig = { ...CONFIG, apiUrl };
  const storage = createLiveStorage(runtimeConfig);
  const sessionId = getActiveSessionId(runtimeConfig);
  const etap = (new URLSearchParams(window.location.search).get('etap') || '').toLowerCase();

  if (etap === 't0') {
    renderT0({ app, config: runtimeConfig, storage, sessionId, demoUi: null, onNavigate: navigateTo });
  } else if (etap === 't1') {
    renderT1({
      app,
      config: runtimeConfig,
      storage,
      sessionId,
      allowSkipPractice: false,
      demoUi: null,
      onNavigate: navigateTo
    });
  } else if (etap === 'wyniki') {
    const { initDashboard } = await import('./dashboard.js');
    await initDashboard({ app, config: runtimeConfig, storage });
  } else {
    renderStudentMenu();
  }
}

boot();
