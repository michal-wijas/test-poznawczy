/**
 * @OnlyCurrentDoc
 * ============================================================================
 * apps-script/Code.gs — Utwardzony backend Google Apps Script (v2 / Faza 0)
 * ============================================================================
 * Instrukcja konfiguracji:
 * 1. Utwórz Arkusz Google z zakładką `START` (komórka B2 sformatowana jako tekst `@`).
 * 2. Wpisz w `START!B2` jednorazowe hasło dostępu do panelu (min. 8 znaków;
 *    NIE używaj hasła do Gmaila/USOS). Przy pierwszym wywołaniu skrypt zapisze
 *    hash SHA-256 w PropertiesService i ukryje hasło w B2. Aby zmienić hasło,
 *    wpisz nowe (min. 8 znaków) w `START!B2`.
 * 3. Otwórz Rozszerzenia -> Apps Script, wklej cały ten plik i zapisz.
 * 4. Kliknij Wdróż -> Nowe wdrożenie -> Aplikacja internetowa:
 *      - Wykonaj jako: Ja
 *      - Kto ma dostęp: Każdy
 *    UWAGA: NIE klikaj niebieskiego przycisku „Udostępnij” na Arkuszu Google!
 * ============================================================================
 */

const API_VERSION = 2;
const APP_ID = 'uwaga-v2';

const MAX_BODY_CHARS = 4096;
const MAX_ROWS_PER_SHEET = 5000;
const MIN_ADMIN_KEY_LEN = 8;
const AUTH_MAX_FAILURES = 8;
const AUTH_LOCKOUT_SEC = 300;
const AUTH_FAIL_CACHE_KEY = 'auth_fail_count_v2';

const START_SHEET_NAME = 'START';
const START_KEY_CELL = 'B2';
const KEY_HIDDEN_MARKER = '✓ Hasło zapisane i ukryte';
const KEY_PLACEHOLDERS = [
  'WPISZ_HASLO_TUTAJ',
  'TUTAJ_WPISZ_HASLO',
  'HASLO',
  'PASSWORD',
  'ADMIN_KEY',
  '12345678',
  'QWERTY123'
];

const FLANKER_MAX_TRIALS = 250;
const FLANKER_MIN_RT_MS = 50;
const FLANKER_MAX_RT_MS = 5000;

const T0_HEADERS = [
  'server_ts', 'session_id', 'client_ts', 'client_id', 'code', 'group',
  'coffee_freq', 'caffeine_today', 'energy_t0', 'focus_t0', 'sleepiness_t0', 'arousal_t0'
];

const T1_HEADERS = [
  'server_ts', 'session_id', 'client_ts', 'client_id', 'code', 'group',
  'practice_attempts', 'practice_passed',
  'flanker_net', 'flanker_correct', 'flanker_wrong', 'flanker_timeouts',
  'flanker_answered', 'flanker_total', 'flanker_acc_pct',
  'flanker_med_rt_ms', 'flanker_effect_ms',
  'perf_subj', 'energy_t1', 'focus_t1', 'sleepiness_t1', 'arousal_t1',
  'coffee_effect', 'coffee_cues'
];

const ALLOWED_GROUPS = ['Kawa', 'Woda', 'Bez napoju'];
const ALLOWED_COFFEE_FREQ = ['Codziennie', 'Kilka razy w tygodniu', 'Rzadko lub wcale'];
const ALLOWED_CAFFEINE_TODAY = ['Tak', 'Nie'];
const ALLOWED_CUES = [
  'Mniejsza senność / większe pobudzenie',
  'Lepsze skupienie',
  'Szybsze bicie serca / lekkie drżenie',
  'Poprawa nastroju',
  'Nie czuję żadnego działania'
];
const K5B_ICONS = [
  'KOT', 'RAK', 'KLU', 'SLN',
  'ROW', 'SOW', 'GOR', 'GIT',
  'PAR', 'PAL', 'ZOL', 'LOD',
  'ZEG', 'KRN', 'BAL', 'LIS'
];

const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
const CLIENT_ID_RE = /^cid_[A-Za-z0-9_-]{8,36}$/;
const K5B_CODE_RE = /^([A-Z]{3})-([A-Z]{3})-([A-Z]{3})-(\d{1,2})$/;
const FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r\n]/;

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getProps_() {
  return PropertiesService.getScriptProperties();
}

function getCache_() {
  return CacheService.getScriptCache();
}

function isAcceptingResponses_() {
  const val = getProps_().getProperty('ACCEPTING_RESPONSES');
  return val === null ? true : String(val).toLowerCase() !== 'false';
}

function todaySessionId_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Warsaw', 'yyyy-MM-dd');
}

function roundIsoToMinute_(input) {
  const d = input instanceof Date ? new Date(input.getTime()) : new Date(String(input || ''));
  if (!Number.isFinite(d.getTime())) return '';
  d.setUTCSeconds(0, 0);
  return d.toISOString();
}

/**
 * SHA-256 w formacie hex; obsługuje podpisane bajty (-128..127) zwracane przez
 * Utilities.computeDigest w Google Apps Script.
 */
function sha256Hex_(input) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input),
    Utilities.Charset.UTF_8
  );
  let hex = '';
  for (let i = 0; i < digest.length; i++) {
    const b = digest[i] & 0xff;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function isKeyPlaceholder_(val) {
  const upper = String(val || '').trim().toUpperCase();
  if (!upper) return true;
  return KEY_PLACEHOLDERS.indexOf(upper) !== -1;
}

/**
 * Synchronizuje hasło z START!B2 do PropertiesService (hash SHA-256 z solą)
 * i automatycznie ukrywa komórkę START!B2. Wpisanie nowego hasła w START!B2
 * natychmiast rotuje hash i znosi ewentualną blokadę rate-limit.
 */
function syncAndGetAdminAuthState_() {
  const props = getProps_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const startSheet = ss ? ss.getSheetByName(START_SHEET_NAME) : null;
  let rawCell = '';
  if (startSheet) {
    rawCell = String(startSheet.getRange(START_KEY_CELL).getDisplayValue() || '').trim();
  }

  const isMarker = rawCell === KEY_HIDDEN_MARKER || rawCell.indexOf('✓') === 0;
  const hasNewCandidate = Boolean(rawCell) && !isMarker && !isKeyPlaceholder_(rawCell);

  if (hasNewCandidate) {
    if (rawCell.length < MIN_ADMIN_KEY_LEN) {
      return { configured: false, errorCode: 'WEAK_ADMIN_KEY' };
    }
    const lock = LockService.getScriptLock();
    const gotLock = lock.tryLock(5000);
    try {
      let salt = String(props.getProperty('ADMIN_KEY_SALT') || '').trim();
      if (!salt) {
        salt = Utilities.getUuid();
        props.setProperty('ADMIN_KEY_SALT', salt);
      }
      const hash = sha256Hex_(salt + ':' + rawCell);
      props.setProperty('ADMIN_KEY_HASH', hash);
      if (startSheet) {
        const cell = startSheet.getRange(START_KEY_CELL);
        cell.setNumberFormat('@');
        cell.setValue(KEY_HIDDEN_MARKER);
      }
      try {
        getCache_().remove(AUTH_FAIL_CACHE_KEY);
      } catch (_) {}
      return { configured: true, hash: hash, salt: salt };
    } finally {
      if (gotLock) {
        try { lock.releaseLock(); } catch (_) {}
      }
    }
  }

  const storedHash = String(props.getProperty('ADMIN_KEY_HASH') || '').trim();
  const storedSalt = String(props.getProperty('ADMIN_KEY_SALT') || '').trim();
  if (storedHash && storedSalt) {
    return { configured: true, hash: storedHash, salt: storedSalt };
  }

  return { configured: false, errorCode: 'NO_ADMIN_KEY' };
}

function verifyAdminKey_(providedKeyRaw) {
  const auth = syncAndGetAdminAuthState_();
  if (!auth.configured) {
    return { ok: false, errorCode: auth.errorCode };
  }

  const cache = getCache_();
  const fails = Number(cache.get(AUTH_FAIL_CACHE_KEY) || 0);
  if (Number.isFinite(fails) && fails >= AUTH_MAX_FAILURES) {
    return { ok: false, errorCode: 'RATE_LIMITED' };
  }

  const providedKey = String(providedKeyRaw || '').trim();
  const candidateHash = providedKey ? sha256Hex_(auth.salt + ':' + providedKey) : '';
  if (!providedKey || candidateHash !== auth.hash) {
    const nextFails = (Number.isFinite(fails) ? fails : 0) + 1;
    cache.put(AUTH_FAIL_CACHE_KEY, String(nextFails), AUTH_LOCKOUT_SEC);
    return { ok: false, errorCode: 'WRONG_ADMIN_KEY' };
  }

  cache.remove(AUTH_FAIL_CACHE_KEY);
  return { ok: true };
}

function formatSessionVal_(val) {
  if (val === '' || val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Europe/Warsaw', 'yyyy-MM-dd');
  }
  return String(val).replace(/^'/, '').trim();
}

/**
 * Neutralizuje Formula Injection WYŁĄCZNIE dla wartości tekstowych.
 * Zwalidowane liczby (w tym ujemne flanker_net / flanker_effect_ms) pozostają liczbami.
 */
function neutralizeFormula_(val) {
  if (typeof val !== 'string') return val;
  if (FORMULA_PREFIX_RE.test(val)) {
    return "'" + val;
  }
  return val;
}

function parseK5bCode_(raw) {
  const cleaned = String(raw || '').trim().replace(/^'/, '').toUpperCase();
  const m = cleaned.match(K5B_CODE_RE);
  if (!m) return '';
  const icons = [m[1], m[2], m[3]];
  for (let i = 0; i < 3; i++) {
    if (K5B_ICONS.indexOf(icons[i]) === -1) return '';
  }
  if (icons[0] === icons[1] || icons[0] === icons[2] || icons[1] === icons[2]) return '';
  const num = parseInt(m[4], 10);
  if (!Number.isFinite(num) || num < 1 || num > 99) return '';
  return icons[0] + '-' + icons[1] + '-' + icons[2] + '-' + num;
}

function parseIntInRange_(raw, minVal, maxVal) {
  if (typeof raw === 'boolean' || raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.floor(n) !== n) return null;
  if (n < minVal || n > maxVal) return null;
  return n;
}

function parseOptionalNumInRange_(raw, minVal, maxVal) {
  if (raw === '' || raw === null || raw === undefined) return '';
  if (typeof raw === 'boolean') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < minVal || n > maxVal) return null;
  return Math.round(n);
}

function validateSubmission_(stage, data) {
  const sessionRaw = data.session_id ? String(data.session_id).trim() : todaySessionId_();
  if (!SESSION_ID_RE.test(sessionRaw)) {
    return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'session_id' };
  }

  const clientId = String(data.client_id || '').trim();
  if (!CLIENT_ID_RE.test(clientId)) {
    return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'client_id' };
  }

  const code = parseK5bCode_(data.code);
  if (!code) {
    return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'code' };
  }

  const group = String(data.group || '').trim();
  if (ALLOWED_GROUPS.indexOf(group) === -1) {
    return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'group' };
  }

  const clientTs = data.client_ts ? roundIsoToMinute_(data.client_ts) : '';
  if (data.client_ts && !clientTs) {
    return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'client_ts' };
  }

  const base = {
    session_id: sessionRaw,
    client_ts: clientTs,
    client_id: clientId,
    code: code,
    group: group
  };

  if (stage === 't0') {
    const coffeeFreq = String(data.coffee_freq || '').trim();
    const caffeineToday = String(data.caffeine_today || '').trim();
    if (ALLOWED_COFFEE_FREQ.indexOf(coffeeFreq) === -1) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'coffee_freq' };
    }
    if (ALLOWED_CAFFEINE_TODAY.indexOf(caffeineToday) === -1) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'caffeine_today' };
    }
    const e0 = parseIntInRange_(data.energy_t0, 1, 10);
    const f0 = parseIntInRange_(data.focus_t0, 1, 10);
    const s0 = parseIntInRange_(data.sleepiness_t0, 1, 10);
    if (e0 === null || f0 === null || s0 === null) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'scales_t0' };
    }
    const arousalT0 = Math.round(((e0 + f0 + (11 - s0)) / 3) * 100) / 100;
    return {
      ok: true,
      record: Object.assign(base, {
        coffee_freq: coffeeFreq,
        caffeine_today: caffeineToday,
        energy_t0: e0,
        focus_t0: f0,
        sleepiness_t0: s0,
        arousal_t0: arousalT0
      })
    };
  }

  if (stage === 't1') {
    const practiceAttempts = parseIntInRange_(data.practice_attempts, 0, 3);
    if (practiceAttempts === null) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'practice_attempts' };
    }
    const practicePassed = Boolean(data.practice_passed);

    const correct = parseIntInRange_(data.flanker_correct, 0, FLANKER_MAX_TRIALS);
    const wrong = parseIntInRange_(data.flanker_wrong, 0, FLANKER_MAX_TRIALS);
    const timeouts = parseIntInRange_(data.flanker_timeouts, 0, FLANKER_MAX_TRIALS);
    const answered = parseIntInRange_(data.flanker_answered, 0, FLANKER_MAX_TRIALS);
    const total = parseIntInRange_(data.flanker_total, 0, FLANKER_MAX_TRIALS);
    const net = parseIntInRange_(data.flanker_net, -FLANKER_MAX_TRIALS, FLANKER_MAX_TRIALS);
    const accPct = parseIntInRange_(data.flanker_acc_pct, 0, 100);

    if (
      correct === null || wrong === null || timeouts === null ||
      answered === null || total === null || net === null || accPct === null
    ) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'flanker_counts' };
    }

    // Spójność algebraiczna metryk Flankera
    const expectedAcc = total > 0 ? Math.round((correct / total) * 100) : 0;
    if (
      answered !== correct + wrong ||
      total !== answered + timeouts ||
      net !== correct - (wrong + timeouts) ||
      accPct !== expectedAcc
    ) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'flanker_consistency' };
    }

    const medRt = parseOptionalNumInRange_(data.flanker_med_rt_ms, FLANKER_MIN_RT_MS, FLANKER_MAX_RT_MS);
    const effMs = parseOptionalNumInRange_(data.flanker_effect_ms, -FLANKER_MAX_RT_MS, FLANKER_MAX_RT_MS);
    if (medRt === null || effMs === null) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'flanker_rt' };
    }

    const perfSubj = parseIntInRange_(data.perf_subj, 1, 10);
    const e1 = parseIntInRange_(data.energy_t1, 1, 10);
    const f1 = parseIntInRange_(data.focus_t1, 1, 10);
    const s1 = parseIntInRange_(data.sleepiness_t1, 1, 10);
    if (perfSubj === null || e1 === null || f1 === null || s1 === null) {
      return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'scales_t1' };
    }
    const arousalT1 = Math.round(((e1 + f1 + (11 - s1)) / 3) * 100) / 100;

    let coffeeEffect = '';
    let coffeeCues = [];
    if (group === 'Kawa') {
      const ce = parseIntInRange_(data.coffee_effect, 1, 10);
      if (ce === null) {
        return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'coffee_effect' };
      }
      coffeeEffect = ce;

      if (data.coffee_cues !== undefined && data.coffee_cues !== null && data.coffee_cues !== '') {
        const rawList = Array.isArray(data.coffee_cues)
          ? data.coffee_cues
          : String(data.coffee_cues).split(';');
        if (rawList.length > ALLOWED_CUES.length) {
          return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'coffee_cues_len' };
        }
        for (let i = 0; i < rawList.length; i++) {
          const item = String(rawList[i] || '').trim();
          if (!item) continue;
          if (ALLOWED_CUES.indexOf(item) === -1) {
            return { ok: false, errorCode: 'INVALID_SCHEMA', detail: 'coffee_cues_val' };
          }
          if (coffeeCues.indexOf(item) === -1) coffeeCues.push(item);
        }
      }
    }

    return {
      ok: true,
      record: Object.assign(base, {
        practice_attempts: practiceAttempts,
        practice_passed: practicePassed,
        flanker_net: net,
        flanker_correct: correct,
        flanker_wrong: wrong,
        flanker_timeouts: timeouts,
        flanker_answered: answered,
        flanker_total: total,
        flanker_acc_pct: accPct,
        flanker_med_rt_ms: medRt,
        flanker_effect_ms: effMs,
        perf_subj: perfSubj,
        energy_t1: e1,
        focus_t1: f1,
        sleepiness_t1: s1,
        arousal_t1: arousalT1,
        coffee_effect: coffeeEffect,
        coffee_cues: coffeeCues
      })
    };
  }

  return { ok: false, errorCode: 'INVALID_STAGE' };
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    ['session_id', 'client_id', 'code'].forEach(function (colName) {
      const colIdx = headers.indexOf(colName) + 1;
      if (colIdx > 0) sh.getRange(2, colIdx, 1000, 1).setNumberFormat('@');
    });
  }
  return sh;
}

/**
 * Szybki zapis append-only wewnątrz LockService z osobnym bezpiecznikiem wierszy per zakładka.
 * Deduplikację ewentualnych ponowień wykonuje stats.js (last-write-wins).
 */
function appendValidatedRow_(sheet, headers, rowObj) {
  const lastRow = sheet.getLastRow();
  if (lastRow >= MAX_ROWS_PER_SHEET) {
    return { ok: false, errorCode: 'ROW_LIMIT' };
  }

  const values = headers.map(function (h) {
    const v = rowObj[h];
    if (v === undefined || v === null) return '';
    if (Array.isArray(v)) return neutralizeFormula_(v.join('; '));
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    return neutralizeFormula_(String(v));
  });

  const nextRow = lastRow + 1;
  ['session_id', 'client_id', 'code'].forEach(function (c) {
    const colIdx = headers.indexOf(c) + 1;
    if (colIdx > 0) sheet.getRange(nextRow, colIdx).setNumberFormat('@');
  });
  sheet.getRange(nextRow, 1, 1, values.length).setValues([values]);
  return { ok: true, action: 'appended', row: nextRow };
}

function readSheetObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const raw = sheet.getDataRange().getValues();
  const headers = raw[0].map(function (h) { return String(h).trim(); });
  const rows = [];
  for (let i = 1; i < raw.length; i++) {
    const obj = {};
    let hasContent = false;
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j];
      if (!key) continue;
      let val = raw[i][j];
      if (key === 'session_id') {
        val = formatSessionVal_(val);
      } else if (val instanceof Date) {
        val = val.toISOString();
      } else if (key === 'code' || key === 'client_id') {
        val = val === '' || val === null || val === undefined ? '' : String(val).replace(/^'/, '');
      }
      if (val !== '' && val !== null && val !== undefined) hasContent = true;
      obj[key] = val;
    }
    if (hasContent) rows.push(obj);
  }
  return rows;
}

function doPost(e) {
  try {
    const bodyText = e && e.postData && typeof e.postData.contents === 'string'
      ? e.postData.contents
      : '';
    if (bodyText.length > MAX_BODY_CHARS) {
      return jsonOut_({ ok: false, error_code: 'PAYLOAD_TOO_LARGE' });
    }

    let data;
    try {
      data = JSON.parse(bodyText || '{}');
    } catch (_) {
      return jsonOut_({ ok: false, error_code: 'INVALID_JSON' });
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return jsonOut_({ ok: false, error_code: 'INVALID_JSON' });
    }

    const stage = String(data.stage || '').toLowerCase();

    // Odczyt panelu prowadzącego — WYKONYWANY PRZED LockService!
    if (stage === 'admin_fetch') {
      const auth = verifyAdminKey_(data.key);
      if (!auth.ok) {
        return jsonOut_({ ok: false, error_code: auth.errorCode });
      }
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      let t0 = readSheetObjects_(ss.getSheetByName('t0'));
      let t1 = readSheetObjects_(ss.getSheetByName('t1'));

      const sessionSet = {};
      t0.concat(t1).forEach(function (r) {
        if (r.session_id && SESSION_ID_RE.test(String(r.session_id))) {
          sessionSet[String(r.session_id)] = true;
        }
      });
      const sessions = Object.keys(sessionSet).sort().reverse();

      const filterSession = String(data.session_id || '').trim();
      if (filterSession && filterSession !== 'ALL') {
        t0 = t0.filter(function (r) { return String(r.session_id) === filterSession; });
        t1 = t1.filter(function (r) { return String(r.session_id) === filterSession; });
      }

      return jsonOut_({
        ok: true,
        api_version: API_VERSION,
        accepting_responses: isAcceptingResponses_(),
        sessions: sessions,
        t0: t0,
        t1: t1
      });
    }

    // Kill-switch prowadzącego — WYKONYWANY PRZED LockService!
    if (stage === 'admin_set_accepting') {
      const auth = verifyAdminKey_(data.key);
      if (!auth.ok) {
        return jsonOut_({ ok: false, error_code: auth.errorCode });
      }
      const nextVal = Boolean(data.accepting);
      getProps_().setProperty('ACCEPTING_RESPONSES', nextVal ? 'true' : 'false');
      return jsonOut_({ ok: true, accepting_responses: nextVal });
    }

    if (stage !== 't0' && stage !== 't1') {
      return jsonOut_({ ok: false, error_code: 'INVALID_STAGE' });
    }

    if (!isAcceptingResponses_()) {
      return jsonOut_({ ok: false, closed: true, error_code: 'CLOSED' });
    }

    // Walidacja całego schematu PRZED zajęciem LockService
    const validated = validateSubmission_(stage, data);
    if (!validated.ok) {
      return jsonOut_({ ok: false, error_code: validated.errorCode, detail: validated.detail || '' });
    }

    const lock = LockService.getScriptLock();
    const acquired = lock.tryLock(25000);
    if (!acquired) {
      return jsonOut_({ ok: false, error_code: 'BUSY' });
    }

    try {
      if (!isAcceptingResponses_()) {
        return jsonOut_({ ok: false, closed: true, error_code: 'CLOSED' });
      }
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const headers = stage === 't0' ? T0_HEADERS : T1_HEADERS;
      const sh = ensureSheet_(ss, stage, headers);
      const record = Object.assign({}, validated.record, {
        server_ts: roundIsoToMinute_(new Date())
      });

      const res = appendValidatedRow_(sh, headers, record);
      if (!res.ok) {
        return jsonOut_({ ok: false, error_code: res.errorCode });
      }
      return jsonOut_({ ok: true, stage: stage, action: res.action });
    } finally {
      try { lock.releaseLock(); } catch (_) {}
    }
  } catch (err) {
    return jsonOut_({ ok: false, error_code: 'SERVER_ERROR' });
  }
}

function doGet(e) {
  try {
    const action = String((e && e.parameter && e.parameter.action) || '').trim().toLowerCase();
    if (action === 'health') {
      const auth = syncAndGetAdminAuthState_();
      return jsonOut_({
        ok: true,
        api_version: API_VERSION,
        app_id: APP_ID,
        admin_key_configured: Boolean(auth.configured),
        admin_key_error: auth.configured ? null : auth.errorCode,
        accepting_responses: isAcceptingResponses_()
      });
    }
    // Stare GET ?key=... zostało całkowicie usunięte (używaj POST admin_fetch)
    return jsonOut_({ ok: false, error_code: 'NOT_FOUND' });
  } catch (_) {
    return jsonOut_({ ok: false, error_code: 'SERVER_ERROR' });
  }
}
