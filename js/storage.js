// ============================================================================
// js/storage.js — Czysty kontrakt transportu i pamięci przeglądarki (tryb Live)
// Izolacja kluczy per SCRIPT_ID/apiUrl, credentials: 'omit', POST admin_fetch
// i mapowanie stałych kodów błędów. (Zero kodu trybu symulowanego.)
// ============================================================================
import {
  extractSessions,
  isValidClientId,
  isValidSessionId,
  roundIsoToMinute
} from './stats.js';

const ERROR_MESSAGES = Object.freeze({
  NO_ADMIN_KEY: 'Nie ustawiono hasła dostępu w komórce START!B2 w Arkuszu Google.',
  WEAK_ADMIN_KEY: 'Hasło w komórce START!B2 jest za krótkie (wymagane min. 8 znaków) lub jest domyślnym tekstem.',
  WRONG_ADMIN_KEY: 'Błędne hasło dostępu. Spróbuj ponownie.',
  RATE_LIMITED: 'Zbyt wiele błędnych prób logowania — odczekaj 5 minut (lub wpisz nowe hasło w START!B2).',
  CLOSED: 'Przyjmowanie odpowiedzi zostało zamknięte przez prowadzącego.',
  ROW_LIMIT: 'Osiągnięto limit wierszy w Arkuszu Google dla tej części badania.',
  PAYLOAD_TOO_LARGE: 'Przesyłany formularz przekroczył dozwolony rozmiar.',
  INVALID_SCHEMA: 'Nieprawidłowy format danych formularza — sprawdź wszystkie pola i spróbuj ponownie.',
  INVALID_JSON: 'Nieprawidłowe żądanie (błąd formatu JSON).',
  INVALID_STAGE: 'Nieznany etap formularza.',
  BUSY: 'Serwer jest chwilowo zajęty. Spróbuj ponownie za chwilę.',
  NOT_FOUND: 'Nieobsługiwane żądanie serwera.',
  SERVER_ERROR: 'Wewnętrzny błąd serwera. Spróbuj ponownie za chwilę.'
});

const AUTH_ERROR_CODES = new Set([
  'NO_ADMIN_KEY',
  'WEAK_ADMIN_KEY',
  'WRONG_ADMIN_KEY',
  'RATE_LIMITED'
]);

export function mapErrorCode(code, fallback = 'Serwer odrzucił żądanie.') {
  const key = String(code || '').trim().toUpperCase();
  return ERROR_MESSAGES[key] || fallback;
}

/**
 * Deterministyczny 8-znakowy hash FNV-1a do izolacji kluczy localStorage/sessionStorage
 * między różnymi wdrożeniami / SCRIPT_ID.
 */
export function computeStorageNamespace(seed = 'default') {
  const str = String(seed || 'default');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function getStorageKeys(namespace = 'default') {
  const ns = String(namespace || 'default');
  return {
    meta: `uwaga_v2_m_${ns}`,
    admin: `uwaga_v2_a_${ns}`
  };
}

export function getLocalSessionDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getActiveSessionId(config) {
  const param = (new URLSearchParams(window.location.search).get('sesja') || '').trim();
  if (param && isValidSessionId(param)) return param;
  if (config.defaultSessionId && isValidSessionId(config.defaultSessionId)) return config.defaultSessionId;
  if (config.sessionId && isValidSessionId(config.sessionId)) return config.sessionId;
  return getLocalSessionDate();
}

export function getUrlClientId() {
  const raw = (new URLSearchParams(window.location.search).get('cid') || '').trim();
  return isValidClientId(raw) ? raw : '';
}

export function generateClientId() {
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
    return 'cid_' + window.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  const part = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return 'cid_' + part.padEnd(12, '0').slice(0, 12);
}

export function loadMeta(namespace = 'default', urlCid = '') {
  const keys = getStorageKeys(namespace);
  let meta = {};
  try {
    meta = JSON.parse(localStorage.getItem(keys.meta) || '{}') || {};
  } catch (_) {
    meta = {};
  }
  if (!isValidClientId(meta.client_id)) {
    meta.client_id = isValidClientId(urlCid) ? urlCid : generateClientId();
    saveMeta(meta, namespace);
  }
  return meta;
}

export function saveMeta(patch, namespace = 'default') {
  const keys = getStorageKeys(namespace);
  let current = {};
  try {
    current = JSON.parse(localStorage.getItem(keys.meta) || '{}') || {};
  } catch (_) {
    current = {};
  }
  const next = { ...current, ...patch };
  if (!isValidClientId(next.client_id)) next.client_id = generateClientId();
  try {
    localStorage.setItem(keys.meta, JSON.stringify(next));
  } catch (_) { /* incognito / brak storage */ }
  return next;
}

export function clearMeta(namespace = 'default') {
  const keys = getStorageKeys(namespace);
  try {
    localStorage.removeItem(keys.meta);
  } catch (_) { /* ignore */ }
}

export function resetParticipantMeta(namespace = 'default') {
  clearMeta(namespace);
  const fresh = { client_id: generateClientId(), code: '', group: '' };
  saveMeta(fresh, namespace);
  return fresh;
}

export function getAdminKey(namespace = 'default') {
  const keys = getStorageKeys(namespace);
  try {
    return sessionStorage.getItem(keys.admin) || '';
  } catch (_) {
    return '';
  }
}

export function setAdminKey(key, namespace = 'default') {
  const keys = getStorageKeys(namespace);
  try {
    sessionStorage.setItem(keys.admin, key);
  } catch (_) { /* ignore */ }
}

export function clearAdminKey(namespace = 'default') {
  const keys = getStorageKeys(namespace);
  try {
    sessionStorage.removeItem(keys.admin);
  } catch (_) { /* ignore */ }
}

function buildServerError(data, fallback) {
  const code = String((data && data.error_code) || '').trim().toUpperCase();
  const msg = mapErrorCode(code, fallback);
  const err = new Error(msg);
  err.errorCode = code || 'SERVER_ERROR';
  if ((data && data.closed) || code === 'CLOSED') err.closed = true;
  if (AUTH_ERROR_CODES.has(code)) err.authFailed = true;
  if (code === 'INVALID_SCHEMA' || code === 'PAYLOAD_TOO_LARGE' || code === 'ROW_LIMIT') {
    err.nonRetryable = true;
  }
  return err;
}

/**
 * Wysyłka POST do Google Apps Script z losowym jitterem i `credentials: 'omit'`.
 * Bez `keepalive: true` (ryzyko na przekierowaniu 302 w iOS Safari) i bez niestandardowych nagłówków CORS.
 */
export async function postWithRetry(apiUrl, payload, maxTries = 3) {
  if (!apiUrl || apiUrl.includes('WKLEJ_SWOJ_LINK')) {
    throw new Error('Brak skonfigurowanego adresu serwera.');
  }
  let lastErr = null;
  for (let attempt = 1; attempt <= maxTries; attempt++) {
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Błąd serwera HTTP ' + res.status);
      const data = await res.json();
      if (data && data.ok === false) {
        throw buildServerError(data, 'Serwer odrzucił zapis.');
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (err && (err.closed || err.authFailed || err.nonRetryable)) throw err;
      if (attempt < maxTries) {
        await new Promise((r) => setTimeout(r, 1200 + Math.random() * 1800));
      }
    }
  }
  throw new Error(
    'Nie udało się wysłać danych po ' + maxTries + ' próbach. Sprawdź internet i spróbuj ponownie. (' +
    (lastErr ? lastErr.message : 'błąd sieci') + ')'
  );
}

export async function checkBackendHealth(apiUrl) {
  if (!apiUrl || apiUrl.includes('WKLEJ_SWOJ_LINK')) {
    throw new Error('Brak skonfigurowanego adresu serwera.');
  }
  const sep = apiUrl.includes('?') ? '&' : '?';
  const res = await fetch(apiUrl + sep + 'action=health', {
    method: 'GET',
    credentials: 'omit'
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export function createLiveStorage(config) {
  const namespace = computeStorageNamespace(config.apiUrl || 'live');

  return {
    mode: 'live',
    namespace,
    requiresAuth: () => true,
    async submitT0(record) {
      const sanitized = {
        ...record,
        client_ts: roundIsoToMinute(record.client_ts || new Date())
      };
      return postWithRetry(config.apiUrl, { stage: 't0', ...sanitized });
    },
    async submitT1(record) {
      const sanitized = {
        ...record,
        client_ts: roundIsoToMinute(record.client_ts || new Date())
      };
      return postWithRetry(config.apiUrl, { stage: 't1', ...sanitized });
    },
    async fetchDataset(adminKey) {
      const data = await postWithRetry(config.apiUrl, {
        stage: 'admin_fetch',
        key: adminKey
      }, 1);
      const t0 = Array.isArray(data.t0) ? data.t0 : [];
      const t1 = Array.isArray(data.t1) ? data.t1 : [];
      const sessions = Array.isArray(data.sessions) && data.sessions.length
        ? data.sessions
        : extractSessions(t0, t1);
      return {
        ok: true,
        api_version: data.api_version || 2,
        accepting_responses: data.accepting_responses !== false,
        default_session: sessions[0] || getActiveSessionId(config),
        sessions,
        t0,
        t1
      };
    },
    async setAcceptingResponses(adminKey, accepting) {
      const res = await postWithRetry(config.apiUrl, {
        stage: 'admin_set_accepting',
        key: adminKey,
        accepting: Boolean(accepting)
      }, 1);
      return { ok: true, accepting_responses: res.accepting_responses !== false };
    },
    async checkHealth() {
      return checkBackendHealth(config.apiUrl);
    },
    shiftDemoT0Timestamp: () => {},
    getVisitorT0: () => null,
    resetDemoData: () => {}
  };
}
