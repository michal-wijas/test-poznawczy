// ============================================================================
// js/demo-storage.js — Lokalny magazyn danych symulowanych (WYŁĄCZNIE tryb Demo)
// Ładowany leniwie wyłącznie w głównym repozytorium; nie trafia do Blind Runnera.
// ============================================================================
import { extractSessions, preserveCodeString, roundIsoToMinute } from './stats.js';
import { clearMeta, computeStorageNamespace } from './storage.js';

export function createDemoStorage(config) {
  const namespace = computeStorageNamespace('demo');
  const recordsKey = `uwaga_v2_d_${namespace}`;
  const acceptingKey = `uwaga_v2_acc_${namespace}`;
  let cachedBase = null;

  function readDemoOverlay() {
    try {
      const parsed = JSON.parse(localStorage.getItem(recordsKey) || '{}') || {};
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
      localStorage.setItem(recordsKey, JSON.stringify(overlay));
    } catch (_) { /* ignore */ }
  }

  async function loadBaseFixture() {
    if (cachedBase) return cachedBase;
    const res = await fetch('./data/demo-data.json', { credentials: 'omit' });
    if (!res.ok) throw new Error('Nie udało się wczytać danych symulowanych (HTTP ' + res.status + ')');
    cachedBase = await res.json();
    return cachedBase;
  }

  function isDemoAccepting() {
    try {
      const v = localStorage.getItem(acceptingKey);
      return v === null ? true : v === 'true';
    } catch (_) {
      return true;
    }
  }

  return {
    mode: 'demo',
    namespace,
    requiresAuth: () => false,
    async submitT0(record) {
      if (!isDemoAccepting()) {
        throw new Error('Zapis w trybie Demo został tymczasowo zamknięty (przełącznik zapisu w panelu wyników).');
      }
      await new Promise((r) => setTimeout(r, 320));
      const overlay = readDemoOverlay();
      const row = {
        ...record,
        client_ts: roundIsoToMinute(record.client_ts || new Date()),
        server_ts: roundIsoToMinute(new Date()),
        session_id: record.session_id || config.demoSessionId || '2026-12-09',
        code: preserveCodeString(record.code)
      };
      overlay.t0.push(row);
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
        client_ts: roundIsoToMinute(record.client_ts || new Date()),
        server_ts: roundIsoToMinute(new Date()),
        session_id: record.session_id || config.demoSessionId || '2026-12-09',
        code: preserveCodeString(record.code)
      };
      overlay.t1.push(row);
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
        localStorage.setItem(acceptingKey, accepting ? 'true' : 'false');
      } catch (_) { /* ignore */ }
      return { ok: true, accepting_responses: Boolean(accepting) };
    },
    async checkHealth() {
      return {
        ok: true,
        api_version: 2,
        app_id: 'uwaga-v2',
        admin_key_configured: true,
        accepting_responses: isDemoAccepting()
      };
    },
    shiftDemoT0Timestamp(clientId, minutesBack = 15) {
      const overlay = readDemoOverlay();
      for (let i = overlay.t0.length - 1; i >= 0; i--) {
        if (overlay.t0[i].client_id === clientId) {
          overlay.t0[i].client_ts = roundIsoToMinute(new Date(Date.now() - minutesBack * 60000));
          writeDemoOverlay(overlay);
          break;
        }
      }
    },
    getVisitorT0(clientId) {
      const overlay = readDemoOverlay();
      for (let i = overlay.t0.length - 1; i >= 0; i--) {
        if (overlay.t0[i].client_id === clientId) return overlay.t0[i];
      }
      return null;
    },
    resetDemoData() {
      try {
        localStorage.removeItem(recordsKey);
        localStorage.removeItem(acceptingKey);
      } catch (_) { /* ignore */ }
      clearMeta(namespace);
    }
  };
}
