// ============================================================================
// js/storage.js — Wspólny kontrakt danych dla trybu Demo i trybu Live
// ============================================================================
import { extractSessions, preserveCodeString } from './stats.js';

const META_KEY = 'eksperyment_kawa_meta_v2';
const ADMIN_KEY_STORAGE = 'eksperyment_kawa_admin_key_v1';
const DEMO_RECORDS_KEY = 'eksperyment_kawa_demo_records_v2';
const DEMO_ACCEPTING_KEY = 'eksperyment_kawa_demo_accepting_v2';

export function getLocalSessionDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getActiveSessionId(config) {
  const param = (new URLSearchParams(window.location.search).get('sesja') || '').trim();
  if (param) return param;
  if (config.mode === 'demo') return config.demoSessionId || '2026-12-09';
  return config.sessionId || getLocalSessionDate();
}

export function generateClientId() {
  if (window.crypto && crypto.randomUUID) {
    return 'cid_' + crypto.randomUUID().slice(0, 12);
  }
  return 'cid_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function loadMeta() {
  let meta = {};
  try {
    meta = JSON.parse(localStorage.getItem(META_KEY) || '{}') || {};
  } catch (_) {
    meta = {};
  }
  if (!meta.client_id) {
    meta.client_id = generateClientId();
    saveMeta(meta);
  }
  return meta;
}

export function saveMeta(patch) {
  let current = {};
  try {
    current = JSON.parse(localStorage.getItem(META_KEY) || '{}') || {};
  } catch (_) {
    current = {};
  }
  const next = { ...current, ...patch };
  if (!next.client_id) next.client_id = generateClientId();
  try {
    localStorage.setItem(META_KEY, JSON.stringify(next));
  } catch (_) { /* incognito / brak storage */ }
  return next;
}

export function clearMeta() {
  try {
    localStorage.removeItem(META_KEY);
  } catch (_) { /* ignore */ }
}

export function getAdminKey() {
  try {
    return sessionStorage.getItem(ADMIN_KEY_STORAGE) || '';
  } catch (_) {
    return '';
  }
}

export function setAdminKey(key) {
  try {
    sessionStorage.setItem(ADMIN_KEY_STORAGE, key);
  } catch (_) { /* ignore */ }
}

export function clearAdminKey() {
  try {
    sessionStorage.removeItem(ADMIN_KEY_STORAGE);
  } catch (_) { /* ignore */ }
}

/**
 * Wysyłka POST do Google Apps Script z losowym jitterem (przetestowane na 20 równoległych żądaniach).
 * Bez `keepalive: true` (ryzyko błędu na 302 redirect w iOS Safari) i bez własnych nagłówków CORS.
 */
export async function postWithRetry(apiUrl, payload, maxTries = 3) {
  if (!apiUrl || apiUrl.includes('WKLEJ_SWOJ_LINK')) {
    throw new Error('Brak skonfigurowanego apiUrl w pliku config.js.');
  }
  let lastErr = null;
  for (let attempt = 1; attempt <= maxTries; attempt++) {
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Błąd serwera HTTP ' + res.status);
      const data = await res.json();
      if (data && data.ok === false) {
        const err = new Error(data.error || 'Serwer odrzucił zapis.');
        if (data.closed) err.closed = true;
        throw err;
      }
      return data;
    } catch (err) {
      lastErr = err;
      // Nie ponawiaj, gdy badanie zostało celowo zamknięte przez prowadzącego
      if (err && err.closed) throw err;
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

function readDemoOverlay() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DEMO_RECORDS_KEY) || '{}') || {};
    return {
      t0: Array.isArray(parsed.t0) ? parsed.t0 : [],
      t1: Array.isArray(parsed.t1) ? parsed.t1 : []
    };
  } catch (_) {
    return { t0: [], t1: [] };
  }
}

function writeDemoOverlay(overlay) {
  try {
    localStorage.setItem(DEMO_RECORDS_KEY, JSON.stringify(overlay));
  } catch (_) { /* ignore */ }
}

function upsertBySessionClient(list, record) {
  const sid = String(record.session_id || '');
  const cid = String(record.client_id || '');
  const idx = list.findIndex((r) => String(r.session_id || '') === sid && String(r.client_id || '') === cid);
  if (idx >= 0) {
    list[idx] = record;
  } else {
    list.push(record);
  }
  return list;
}

export function createStorage(config) {
  if (config.mode === 'live') {
    return {
      mode: 'live',
      requiresAuth: () => true,
      async submitT0(record) {
        return postWithRetry(config.apiUrl, { stage: 't0', ...record });
      },
      async submitT1(record) {
        return postWithRetry(config.apiUrl, { stage: 't1', ...record });
      },
      async fetchDataset(adminKey) {
        if (!config.apiUrl || config.apiUrl.includes('WKLEJ_SWOJ_LINK')) {
          throw new Error('Brak skonfigurowanego apiUrl w pliku config.js.');
        }
        const sep = config.apiUrl.includes('?') ? '&' : '?';
        const url = config.apiUrl + sep + 'key=' + encodeURIComponent(adminKey) + '&t=' + Date.now();
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (!data || data.ok === false) {
          const err = new Error((data && data.error) || 'Błędne hasło dostępu.');
          err.authFailed = true;
          throw err;
        }
        const t0 = Array.isArray(data.t0) ? data.t0 : [];
        const t1 = Array.isArray(data.t1) ? data.t1 : [];
        const sessions = Array.isArray(data.sessions) && data.sessions.length
          ? data.sessions
          : extractSessions(t0, t1);
        return {
          ok: true,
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
      shiftDemoT0Timestamp: () => {},
      getVisitorT0: () => null,
      resetDemoData: () => {}
    };
  }

  // --- DEMO STORAGE ---
  let cachedBase = null;

  async function loadBaseFixture() {
    if (cachedBase) return cachedBase;
    const res = await fetch('./data/demo-data.json');
    if (!res.ok) throw new Error('Nie udało się wczytać ./data/demo-data.json (HTTP ' + res.status + ')');
    cachedBase = await res.json();
    return cachedBase;
  }

  function isDemoAccepting() {
    try {
      const v = localStorage.getItem(DEMO_ACCEPTING_KEY);
      return v === null ? true : v === 'true';
    } catch (_) {
      return true;
    }
  }

  return {
    mode: 'demo',
    requiresAuth: () => false,
    async submitT0(record) {
      if (!isDemoAccepting()) {
        throw new Error('Zapis w trybie Demo został tymczasowo zamknięty (przełącznik zapisu w panelu wyników).');
      }
      await new Promise((r) => setTimeout(r, 320));
      const overlay = readDemoOverlay();
      const row = {
        ...record,
        session_id: record.session_id || config.demoSessionId || '2026-12-09',
        code: preserveCodeString(record.code)
      };
      upsertBySessionClient(overlay.t0, row);
      writeDemoOverlay(overlay);
      return { ok: true, demo: true };
    },
    async submitT1(record) {
      if (!isDemoAccepting()) {
        throw new Error('Zapis w trybie Demo został tymczasowo zamknięty (przełącznik zapisu w panelu wyników).');
      }
      await new Promise((r) => setTimeout(r, 380));
      const overlay = readDemoOverlay();
      const row = {
        ...record,
        session_id: record.session_id || config.demoSessionId || '2026-12-09',
        code: preserveCodeString(record.code)
      };
      upsertBySessionClient(overlay.t1, row);
      writeDemoOverlay(overlay);
      return { ok: true, demo: true };
    },
    async fetchDataset() {
      const base = await loadBaseFixture();
      const overlay = readDemoOverlay();
      const t0 = [...(base.t0 || []), ...overlay.t0];
      const t1 = [...(base.t1 || []), ...overlay.t1];
      const sessions = extractSessions(t0, t1);
      return {
        ok: true,
        synthetic: true,
        accepting_responses: isDemoAccepting(),
        default_session: base.default_session || config.demoSessionId || sessions[0] || '2026-12-09',
        sessions,
        t0,
        t1
      };
    },
    async setAcceptingResponses(_adminKey, accepting) {
      try {
        localStorage.setItem(DEMO_ACCEPTING_KEY, accepting ? 'true' : 'false');
      } catch (_) { /* ignore */ }
      return { ok: true, accepting_responses: Boolean(accepting) };
    },
    shiftDemoT0Timestamp(clientId, minutesBack = 15) {
      const overlay = readDemoOverlay();
      const target = overlay.t0.find((r) => r.client_id === clientId);
      if (target) {
        const now = Date.now();
        target.client_ts = new Date(now - minutesBack * 60000).toISOString();
        writeDemoOverlay(overlay);
      }
    },
    getVisitorT0(clientId) {
      const overlay = readDemoOverlay();
      return overlay.t0.find((r) => r.client_id === clientId) || null;
    },
    resetDemoData() {
      try {
        localStorage.removeItem(DEMO_RECORDS_KEY);
        localStorage.removeItem(DEMO_ACCEPTING_KEY);
      } catch (_) { /* ignore */ }
      clearMeta();
    }
  };
}
