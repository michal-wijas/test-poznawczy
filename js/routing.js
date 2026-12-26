// ============================================================================
// js/routing.js — Czysty moduł routingu #s=<SCRIPT_ID> / ?s=<SCRIPT_ID>,
// walidacji adresów Google Apps Script (/exec) i zachowywania fragmentu URL
// ============================================================================
import { isValidSessionId } from './stats.js';

export const SCRIPT_ID_RE = /^[A-Za-z0-9_-]{30,128}$/;

export function isValidScriptId(raw) {
  if (typeof raw !== 'string') return false;
  return SCRIPT_ID_RE.test(raw.trim());
}

/**
 * Zwraca wyłącznie bezpieczny, kanoniczny adres Google Apps Script /exec
 * na podstawie zwalidowanego SCRIPT_ID (uniemożliwia wstrzyknięcie obcej domeny).
 */
export function buildAppsScriptExecUrl(scriptId) {
  const id = String(scriptId || '').trim();
  if (!isValidScriptId(id)) return '';
  return `https://script.google.com/macros/s/${id}/exec`;
}

/**
 * Odczytuje SCRIPT_ID z lokalizacji:
 *   1) Priorytet: fragment URL `#s=<SCRIPT_ID>` (nie jest wysyłany do serwera HTTP),
 *   2) Fallback: parametr zapytania `?s=<SCRIPT_ID>`.
 */
export function extractScriptIdFromLocation({ search = '', hash = '' } = {}) {
  const cleanHash = String(hash || '').replace(/^#/, '');
  if (cleanHash) {
    const hashParams = new URLSearchParams(cleanHash);
    if (hashParams.has('s')) {
      const rawHashId = (hashParams.get('s') || '').trim();
      if (!rawHashId) {
        return { ok: false, scriptId: '', source: 'hash', errorCode: 'MISSING_SCRIPT_ID' };
      }
      if (!isValidScriptId(rawHashId)) {
        return { ok: false, scriptId: '', source: 'hash', errorCode: 'INVALID_SCRIPT_ID' };
      }
      return { ok: true, scriptId: rawHashId, source: 'hash', errorCode: null };
    }
  }

  const cleanSearch = String(search || '').replace(/^\?/, '');
  if (cleanSearch) {
    const queryParams = new URLSearchParams(cleanSearch);
    if (queryParams.has('s')) {
      const rawQueryId = (queryParams.get('s') || '').trim();
      if (!rawQueryId) {
        return { ok: false, scriptId: '', source: 'query', errorCode: 'MISSING_SCRIPT_ID' };
      }
      if (!isValidScriptId(rawQueryId)) {
        return { ok: false, scriptId: '', source: 'query', errorCode: 'INVALID_SCRIPT_ID' };
      }
      return { ok: true, scriptId: rawQueryId, source: 'query', errorCode: null };
    }
  }

  return { ok: false, scriptId: '', source: 'none', errorCode: 'MISSING_SCRIPT_ID' };
}

/**
 * Waliduje adres wklejany przez prowadzącego w Kreatorze Sesji Live.
 * Rozróżnia najczęstsze pomyłki: link Arkusza, link /dev, konto Google Workspace (/a/macros/).
 */
export function parseInstructorWebAppUrl(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return { ok: false, errorCode: 'EMPTY_URL', scriptId: '', execUrl: '' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { ok: false, errorCode: 'INVALID_EXEC_URL', scriptId: '', execUrl: '' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, errorCode: 'INVALID_EXEC_URL', scriptId: '', execUrl: '' };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  if (host === 'docs.google.com' && pathname.includes('/spreadsheets/')) {
    return { ok: false, errorCode: 'SPREADSHEET_URL', scriptId: '', execUrl: '' };
  }

  if (host === 'script.google.com') {
    if (/\/dev\/?$/i.test(pathname)) {
      return { ok: false, errorCode: 'DEV_DEPLOYMENT_URL', scriptId: '', execUrl: '' };
    }
    if (/^\/a\/macros\//i.test(pathname)) {
      return { ok: false, errorCode: 'WORKSPACE_DOMAIN_URL', scriptId: '', execUrl: '' };
    }
    const m = pathname.match(/^\/macros\/s\/([^/]+)\/exec\/?$/);
    if (m && isValidScriptId(m[1])) {
      const scriptId = m[1];
      return {
        ok: true,
        errorCode: null,
        scriptId,
        execUrl: buildAppsScriptExecUrl(scriptId)
      };
    }
  }

  return { ok: false, errorCode: 'INVALID_EXEC_URL', scriptId: '', execUrl: '' };
}

/**
 * Waliduje bazowy URL Blind Runnera (odrzuca pusty adres i nieuzupełnione placeholdery).
 */
export function validateBlindRunnerBaseUrl(rawBase) {
  const trimmed = String(rawBase || '').trim();
  if (!trimmed) {
    return { ok: false, errorCode: 'EMPTY_BASE_URL', normalizedUrl: '' };
  }
  if (/[<>]|\btwoj-projekt\b|\bexample\.com\b|WKLEJ/i.test(trimmed)) {
    return { ok: false, errorCode: 'PLACEHOLDER_BASE_URL', normalizedUrl: '' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { ok: false, errorCode: 'INVALID_BASE_URL', normalizedUrl: '' };
  }

  const isLocalHttp = parsed.protocol === 'http:' && (
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  );
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return { ok: false, errorCode: 'INVALID_BASE_URL', normalizedUrl: '' };
  }

  const cleanPath = parsed.pathname.endsWith('/') ? parsed.pathname : parsed.pathname + '/';
  return {
    ok: true,
    errorCode: null,
    normalizedUrl: `${parsed.origin}${cleanPath}`
  };
}

/**
 * Składa gotowe linki sesji dla Blind Runnera w formacie `?etap=...#s=<SCRIPT_ID>`.
 */
export function buildSessionLinks({ blindRunnerBaseUrl, scriptId, sessionId = '' }) {
  const baseCheck = validateBlindRunnerBaseUrl(blindRunnerBaseUrl);
  if (!baseCheck.ok) {
    return { ok: false, errorCode: baseCheck.errorCode };
  }
  const id = String(scriptId || '').trim();
  if (!isValidScriptId(id)) {
    return { ok: false, errorCode: 'INVALID_SCRIPT_ID' };
  }
  const sid = String(sessionId || '').trim();
  if (sid && !isValidSessionId(sid)) {
    return { ok: false, errorCode: 'INVALID_SESSION_ID' };
  }

  const base = baseCheck.normalizedUrl;
  const sesjaPart = sid ? `&sesja=${encodeURIComponent(sid)}` : '';
  const hashPart = `#s=${encodeURIComponent(id)}`;

  return {
    ok: true,
    errorCode: null,
    t0Url: `${base}?etap=t0${sesjaPart}${hashPart}`,
    t1Url: `${base}?etap=t1${sesjaPart}${hashPart}`,
    resultsUrl: `${base}?etap=wyniki${sesjaPart}${hashPart}`
  };
}

/**
 * Buduje względny URL przejścia między etapami (np. T0 -> T1),
 * ZAWSZE zachowując istniejący fragment URL (`#s=<SCRIPT_ID>`) oraz `sesja`.
 */
export function buildStageUrl(currentHref, nextStage, cid = '') {
  const url = new URL(currentHref, 'https://local.invalid/');
  url.searchParams.set('etap', nextStage);
  if (cid) url.searchParams.set('cid', cid);
  else url.searchParams.delete('cid');
  url.searchParams.delete('podglad');
  url.searchParams.delete('tryb');
  return url.search + url.hash;
}

/**
 * Modyfikuje parametry zapytania bieżącego URL (do history.replaceState),
 * ZAWSZE zachowując istniejący fragment URL (`#s=<SCRIPT_ID>`).
 */
export function mutateQueryPreservingHash(currentHref, mutator) {
  const url = new URL(currentHref, 'https://local.invalid/');
  mutator(url.searchParams);
  return url.pathname + url.search + url.hash;
}
