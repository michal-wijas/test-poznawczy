/**
 * ============================================================================
 * apps-script/Code.gs — Referencyjny backend Google Apps Script (v2)
 * ============================================================================
 * Instrukcja konfiguracji:
 * 1. Utwórz nowy Arkusz Google i otwórz Rozszerzenia -> Apps Script.
 * 2. Wklej zawartość tego pliku i zapisz.
 * 3. Przejdź do: Ustawienia projektu -> Właściwości skryptu -> Dodaj właściwość:
 *      - ADMIN_KEY = <Twoje tajne hasło do panelu wyników>
 *      (opcjonalnie: ACCEPTING_RESPONSES = true)
 * 4. Kliknij Wdróż -> Nowe wdrożenie -> Aplikacja internetowa:
 *      - Wykonaj jako: Ja
 *      - Kto ma dostęp: Każdy
 * 5. Skopiuj adres .../exec do `apiUrl` w `config.js` i ustaw `mode: 'live'`.
 * ============================================================================
 */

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

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getProps_() {
  return PropertiesService.getScriptProperties();
}

function getAdminKey_() {
  return String(getProps_().getProperty('ADMIN_KEY') || '').trim();
}

function isAcceptingResponses_() {
  const val = getProps_().getProperty('ACCEPTING_RESPONSES');
  return val === null ? true : String(val).toLowerCase() !== 'false';
}

function todaySessionId_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Europe/Warsaw', 'yyyy-MM-dd');
}

function formatSessionVal_(val) {
  if (val === '' || val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Europe/Warsaw', 'yyyy-MM-dd');
  }
  return String(val).replace(/^'/, '').trim();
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
 * Idempotentny zapis wewnątrz LockService:
 * jeśli istnieje już wiersz o tym samym (session_id, client_id), aktualizuje go
 * zamiast dopisywać duplikat po ponowieniu z postWithRetry().
 */
function upsertRow_(sheet, headers, rowObj) {
  const values = headers.map(function (h) {
    const v = rowObj[h];
    if (h === 'code' || h === 'session_id' || h === 'client_id') {
      return v === undefined || v === null ? '' : String(v);
    }
    if (Array.isArray(v)) return v.join('; ');
    return v === undefined || v === null ? '' : v;
  });

  const sidIdx = headers.indexOf('session_id');
  const cidIdx = headers.indexOf('client_id');
  const textCols = ['session_id', 'client_id', 'code']
    .map(function (c) { return headers.indexOf(c) + 1; })
    .filter(function (c) { return c > 0; });

  const targetSid = formatSessionVal_(values[sidIdx]);
  const targetCid = String(values[cidIdx] || '').trim();

  const writeRowAsText_ = function (rowNum) {
    textCols.forEach(function (col) {
      sheet.getRange(rowNum, col).setNumberFormat('@');
    });
    sheet.getRange(rowNum, 1, 1, values.length).setValues([values]);
  };

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2 && targetSid && targetCid) {
    const existing = sheet.getRange(2, 1, lastRow - 1, Math.max(sidIdx, cidIdx) + 1).getValues();
    for (let i = 0; i < existing.length; i++) {
      const rSid = formatSessionVal_(existing[i][sidIdx]);
      const rCid = String(existing[i][cidIdx] || '').trim();
      if (rSid === targetSid && rCid === targetCid) {
        const rowNum = i + 2;
        writeRowAsText_(rowNum);
        return { action: 'updated', row: rowNum };
      }
    }
  }

  const nextRow = lastRow + 1;
  writeRowAsText_(nextRow);
  return { action: 'inserted', row: nextRow };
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
  const lock = LockService.getScriptLock();
  try {
    const acquired = lock.tryLock(25000);
    if (!acquired) {
      return jsonOut_({ ok: false, error: 'Serwer jest chwilowo zajęty. Spróbuj ponownie.' });
    }

    const bodyText = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(bodyText);
    const stage = String(data.stage || '').toLowerCase();

    // Kill-switch sterowany z panelu prowadzącego (autoryzowany przez ADMIN_KEY)
    if (stage === 'admin_set_accepting') {
      const expectedKey = getAdminKey_();
      if (!expectedKey || String(data.key || '').trim() !== expectedKey) {
        return jsonOut_({ ok: false, error: 'Unauthorized' });
      }
      const nextVal = Boolean(data.accepting);
      getProps_().setProperty('ACCEPTING_RESPONSES', nextVal ? 'true' : 'false');
      return jsonOut_({ ok: true, accepting_responses: nextVal });
    }

    if (!isAcceptingResponses_()) {
      return jsonOut_({
        ok: false,
        closed: true,
        error: 'Badanie zostało zamknięte przez prowadzącego.'
      });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const serverTs = new Date().toISOString();
    const sessionId = String(data.session_id || todaySessionId_()).trim();
    const record = Object.assign({}, data, {
      server_ts: serverTs,
      session_id: sessionId,
      code: String(data.code || '').trim().toUpperCase()
    });

    if (stage === 't0') {
      const sh0 = ensureSheet_(ss, 't0', T0_HEADERS);
      const res = upsertRow_(sh0, T0_HEADERS, record);
      return jsonOut_({ ok: true, stage: 't0', action: res.action });
    }

    if (stage === 't1') {
      const sh1 = ensureSheet_(ss, 't1', T1_HEADERS);
      const res = upsertRow_(sh1, T1_HEADERS, record);
      return jsonOut_({ ok: true, stage: 't1', action: res.action });
    }

    return jsonOut_({ ok: false, error: 'Nieznany etap: ' + stage });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function doGet(e) {
  try {
    const expectedKey = getAdminKey_();
    const providedKey = String((e && e.parameter && e.parameter.key) || '').trim();
    if (!expectedKey || providedKey !== expectedKey) {
      return jsonOut_({ ok: false, error: 'Unauthorized' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh0 = ss.getSheetByName('t0');
    const sh1 = ss.getSheetByName('t1');

    let t0 = readSheetObjects_(sh0);
    let t1 = readSheetObjects_(sh1);

    const sessionSet = {};
    t0.concat(t1).forEach(function (r) {
      if (r.session_id) sessionSet[String(r.session_id)] = true;
    });
    const sessions = Object.keys(sessionSet).sort().reverse();

    const filterSession = String((e && e.parameter && e.parameter.session_id) || '').trim();
    if (filterSession && filterSession !== 'ALL') {
      t0 = t0.filter(function (r) { return String(r.session_id) === filterSession; });
      t1 = t1.filter(function (r) { return String(r.session_id) === filterSession; });
    }

    return jsonOut_({
      ok: true,
      accepting_responses: isAcceptingResponses_(),
      sessions: sessions,
      t0: t0,
      t1: t1
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
