import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

const CODE_GS_PATH = new URL('../apps-script/Code.gs', import.meta.url);
const CODE_GS_SRC = fs.readFileSync(CODE_GS_PATH, 'utf8');

function createGasHarness({ includeStartSheet = true, initialB2 = '' } = {}) {
  const sheets = new Map();
  const propsStore = new Map();
  const cacheStore = new Map();
  let lockCalls = 0;

  function makeSheet(name, initialRows = []) {
    const data = initialRows.map((r) => [...r]);
    const formats = new Map();

    const ensureCell = (r, c) => {
      while (data.length < r) data.push([]);
      while (data[r - 1].length < c) data[r - 1].push('');
    };

    const parseA1 = (a1) => {
      const m = /^([A-Z]+)(\d+)$/i.exec(String(a1).trim());
      if (!m) throw new Error('Unsupported A1 notation in mock: ' + a1);
      const col = m[1].toUpperCase().charCodeAt(0) - 64;
      const row = parseInt(m[2], 10);
      return { row, col };
    };

    return {
      _name: name,
      _data: data,
      _formats: formats,
      getLastRow: () => data.length,
      setFrozenRows: () => {},
      appendRow: (row) => { data.push([...row]); },
      getDataRange: () => ({
        getValues: () => data.map((r) => [...r])
      }),
      getRange: (rowOrA1, col, numRows = 1, numCols = 1) => {
        let r0;
        let c0;
        if (typeof rowOrA1 === 'string') {
          const parsed = parseA1(rowOrA1);
          r0 = parsed.row;
          c0 = parsed.col;
        } else {
          r0 = rowOrA1;
          c0 = col;
        }
        return {
          setNumberFormat: (fmt) => {
            formats.set(`${r0}:${c0}`, fmt);
          },
          getDisplayValue: () => {
            if (data.length < r0 || (data[r0 - 1] || []).length < c0) return '';
            const v = data[r0 - 1][c0 - 1];
            return v === null || v === undefined ? '' : String(v);
          },
          getValue: () => {
            if (data.length < r0 || (data[r0 - 1] || []).length < c0) return '';
            return data[r0 - 1][c0 - 1];
          },
          setValue: (val) => {
            ensureCell(r0, c0);
            data[r0 - 1][c0 - 1] = val;
          },
          setValues: (matrix) => {
            for (let dr = 0; dr < matrix.length; dr++) {
              for (let dc = 0; dc < matrix[dr].length; dc++) {
                ensureCell(r0 + dr, c0 + dc);
                data[r0 + dr - 1][c0 + dc - 1] = matrix[dr][dc];
              }
            }
          }
        };
      }
    };
  }

  if (includeStartSheet) {
    const start = makeSheet('START', [
      ['Ustawienie', 'Wartość'],
      ['Hasło panelu', initialB2]
    ]);
    sheets.set('START', start);
  }

  const spreadsheet = {
    getSheetByName: (name) => sheets.get(name) || null,
    insertSheet: (name) => {
      const sh = makeSheet(name);
      sheets.set(name, sh);
      return sh;
    }
  };

  const sandbox = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsStore.has(k) ? propsStore.get(k) : null),
        setProperty: (k, v) => { propsStore.set(k, String(v)); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cacheStore.has(k) ? cacheStore.get(k) : null),
        put: (k, v) => { cacheStore.set(k, String(v)); },
        remove: (k) => { cacheStore.delete(k); }
      })
    },
    LockService: {
      getScriptLock: () => {
        lockCalls++;
        return {
          tryLock: () => true,
          releaseLock: () => {}
        };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (txt) => ({
        _text: txt,
        setMimeType() { return this; },
        getContent() { return this._text; }
      })
    },
    Session: {
      getScriptTimeZone: () => 'Europe/Warsaw'
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
      getUuid: () => crypto.randomUUID(),
      formatDate: (d) => d.toISOString().slice(0, 10),
      // Zwraca dokładnie podpisane bajty (-128..127), jak prawdziwe Google Apps Script!
      computeDigest: (_alg, str) => {
        const buf = crypto.createHash('sha256').update(String(str), 'utf8').digest();
        const signed = [];
        for (let i = 0; i < buf.length; i++) {
          signed.push(buf[i] > 127 ? buf[i] - 256 : buf[i]);
        }
        return signed;
      }
    },
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    parseInt
  };

  vm.createContext(sandbox);
  vm.runInContext(CODE_GS_SRC, sandbox, { filename: 'apps-script/Code.gs' });

  const callGet = (params = {}) => JSON.parse(sandbox.doGet({ parameter: params }).getContent());
  const callPostRaw = (rawText) => JSON.parse(sandbox.doPost({ postData: { contents: rawText } }).getContent());
  const callPost = (obj) => callPostRaw(JSON.stringify(obj));

  return {
    sandbox,
    sheets,
    propsStore,
    cacheStore,
    getLockCalls: () => lockCalls,
    resetLockCalls: () => { lockCalls = 0; },
    callGet,
    callPost,
    callPostRaw
  };
}

function validT0(overrides = {}) {
  return {
    stage: 't0',
    session_id: '2026-12-26',
    client_ts: '2026-12-26T09:05:42.123Z',
    client_id: 'cid_test_00001',
    code: 'KOT-RAK-KLU-24',
    group: 'Kawa',
    coffee_freq: 'Codziennie',
    caffeine_today: 'Nie',
    energy_t0: 6,
    focus_t0: 5,
    sleepiness_t0: 4,
    ...overrides
  };
}

function validT1(overrides = {}) {
  return {
    stage: 't1',
    session_id: '2026-12-26',
    client_ts: '2026-12-26T09:25:19.999Z',
    client_id: 'cid_test_00001',
    code: 'KOT-RAK-KLU-24',
    group: 'Kawa',
    practice_attempts: 1,
    practice_passed: true,
    flanker_correct: 42,
    flanker_wrong: 3,
    flanker_timeouts: 1,
    flanker_answered: 45,
    flanker_total: 46,
    flanker_net: 38,
    flanker_acc_pct: Math.round((42 / 46) * 100),
    flanker_med_rt_ms: 430,
    flanker_effect_ms: 42,
    perf_subj: 8,
    energy_t1: 7,
    focus_t1: 8,
    sleepiness_t1: 3,
    coffee_effect: 7,
    coffee_cues: ['Lepsze skupienie', 'Poprawa nastroju'],
    ...overrides
  };
}

test('Code.gs starts with @OnlyCurrentDoc JSDoc scope restriction', () => {
  assert.match(CODE_GS_SRC.slice(0, 300), /@OnlyCurrentDoc/);
});

test('Code.gs handles missing START tab cleanly without throwing (fail-closed NO_ADMIN_KEY)', () => {
  const h = createGasHarness({ includeStartSheet: false });
  const health = h.callGet({ action: 'health' });
  assert.equal(health.ok, true);
  assert.equal(health.api_version, 2);
  assert.equal(health.app_id, 'uwaga-v2');
  assert.equal(health.admin_key_configured, false);
  assert.equal(health.admin_key_error, 'NO_ADMIN_KEY');

  const fetchRes = h.callPost({ stage: 'admin_fetch', key: 'whatever123' });
  assert.equal(fetchRes.ok, false);
  assert.equal(fetchRes.error_code, 'NO_ADMIN_KEY');

  // Legacy GET ?key=... MUST be rejected
  const legacyGet = h.callGet({ key: 'whatever123' });
  assert.equal(legacyGet.ok, false);
  assert.equal(legacyGet.error_code, 'NOT_FOUND');
});

test('Code.gs START!B2 auto-hide (signed-byte SHA-256), weak/placeholder rejection, rate-limit, and reset', () => {
  // Placeholder rejected
  const hPlace = createGasHarness({ initialB2: 'WPISZ_HASLO_TUTAJ' });
  assert.equal(hPlace.callGet({ action: 'health' }).admin_key_error, 'NO_ADMIN_KEY');

  // Short password (< 8 chars) rejected without hiding
  const hWeak = createGasHarness({ initialB2: 'kawa123' });
  assert.equal(hWeak.callGet({ action: 'health' }).admin_key_error, 'WEAK_ADMIN_KEY');
  assert.equal(hWeak.sheets.get('START').getRange('B2').getDisplayValue(), 'kawa123');

  // Valid password with leading zeros ("00123456") auto-hidden on first health check
  const h = createGasHarness({ initialB2: '00123456' });
  const health = h.callGet({ action: 'health' });
  assert.equal(health.admin_key_configured, true);
  assert.equal(health.admin_key_error, null);
  assert.equal(h.sheets.get('START').getRange('B2').getDisplayValue(), '✓ Hasło zapisane i ukryte');
  assert.ok(h.propsStore.get('ADMIN_KEY_HASH'));
  assert.equal(h.propsStore.get('ADMIN_KEY_HASH').length, 64); // valid hex SHA-256

  // admin_fetch runs BEFORE LockService (0 lock acquisitions!)
  h.resetLockCalls();
  const okFetch = h.callPost({ stage: 'admin_fetch', key: '00123456' });
  assert.equal(okFetch.ok, true);
  assert.equal(h.getLockCalls(), 0);

  // 8 wrong passwords -> 9th returns RATE_LIMITED even with valid password!
  for (let i = 0; i < 8; i++) {
    const bad = h.callPost({ stage: 'admin_fetch', key: 'zle_haslo_999' });
    assert.equal(bad.ok, false);
    assert.equal(bad.error_code, 'WRONG_ADMIN_KEY');
  }
  const locked = h.callPost({ stage: 'admin_fetch', key: '00123456' });
  assert.equal(locked.ok, false);
  assert.equal(locked.error_code, 'RATE_LIMITED');

  // Password reset via START!B2 rotates hash, re-hides cell, invalidates old password, and clears lockout!
  h.sheets.get('START').getRange('B2').setValue('NoweHaslo2026!');
  const afterReset = h.callPost({ stage: 'admin_fetch', key: 'NoweHaslo2026!' });
  assert.equal(afterReset.ok, true);
  assert.equal(h.sheets.get('START').getRange('B2').getDisplayValue(), '✓ Hasło zapisane i ukryte');

  const oldKeyDenied = h.callPost({ stage: 'admin_fetch', key: '00123456' });
  assert.equal(oldKeyDenied.ok, false);
  assert.equal(oldKeyDenied.error_code, 'WRONG_ADMIN_KEY');
});

test('Code.gs enforces 4096-char limit BEFORE JSON.parse, rounds server_ts to full minutes, and preserves negative flanker_net', () => {
  const h = createGasHarness({ initialB2: 'BezpieczneHaslo99' });

  // Malformed JSON > 4096 chars -> PAYLOAD_TOO_LARGE (NOT INVALID_JSON!)
  const hugeMalformed = '{' + 'x'.repeat(4096);
  assert.equal(h.callPostRaw(hugeMalformed).error_code, 'PAYLOAD_TOO_LARGE');

  // Valid T0 + Valid T1 with NEGATIVE flanker_net (-15) and NEGATIVE flanker_effect_ms (-12)
  assert.equal(h.callPost(validT0()).ok, true);
  const negT1 = validT1({
    flanker_correct: 5,
    flanker_wrong: 20,
    flanker_timeouts: 0,
    flanker_answered: 25,
    flanker_total: 25,
    flanker_net: -15,
    flanker_acc_pct: 20,
    flanker_med_rt_ms: 410,
    flanker_effect_ms: -12
  });
  assert.equal(h.callPost(negT1).ok, true);

  const fetched = h.callPost({ stage: 'admin_fetch', key: 'BezpieczneHaslo99' });
  assert.equal(fetched.ok, true);
  assert.equal(fetched.t0.length, 1);
  assert.equal(fetched.t1.length, 1);
  assert.match(fetched.t0[0].server_ts, /:00\.000Z$/);
  assert.match(fetched.t0[0].client_ts, /:00\.000Z$/);

  // CRITICAL: negative numbers must stay exact numbers (NOT stringified to "'-15")!
  assert.strictEqual(typeof fetched.t1[0].flanker_net, 'number');
  assert.strictEqual(fetched.t1[0].flanker_net, -15);
  assert.strictEqual(typeof fetched.t1[0].flanker_effect_ms, 'number');
  assert.strictEqual(fetched.t1[0].flanker_effect_ms, -12);

  // Formula Injection neutralization on string values (direct unit check on neutralizeFormula_)
  for (const payload of ['=SUM(1,1)', ' =HYPERLINK("http://evil")', '+cmd', '-evil', '@cmd', '\t=1', '\r=1', '\n=1']) {
    const out = h.sandbox.neutralizeFormula_(payload);
    assert.ok(out.startsWith("'"), `Expected formula prefix quote for: ${JSON.stringify(payload)}`);
  }
  assert.strictEqual(h.sandbox.neutralizeFormula_(-15), -15);
  assert.strictEqual(h.sandbox.neutralizeFormula_('Kawa'), 'Kawa');
});

test('Code.gs rejects invalid schema, XSS cues, forged Flanker metrics, and accepts fast/slow legitimate runs', () => {
  const h = createGasHarness({ initialB2: 'BezpieczneHaslo99' });

  // XSS in session_id or coffee_cues rejected
  assert.equal(h.callPost(validT0({ session_id: '"><img src=x>' })).error_code, 'INVALID_SCHEMA');
  assert.equal(h.callPost(validT1({ coffee_cues: ['<img src=x onerror=alert(1)>'] })).error_code, 'INVALID_SCHEMA');
  // Old SGIC rejected
  assert.equal(h.callPost(validT0({ code: 'AN057' })).error_code, 'INVALID_SCHEMA');
  // Duplicate icon rejected
  assert.equal(h.callPost(validT0({ code: 'KOT-KOT-KLU-24' })).error_code, 'INVALID_SCHEMA');
  // Forged Flanker net score rejected
  assert.equal(h.callPost(validT1({ flanker_net: 99 })).error_code, 'INVALID_SCHEMA');

  // Legitimate very fast student (190 trials) and slow RT (1800 ms) accepted
  const fastT1 = validT1({
    flanker_correct: 185,
    flanker_wrong: 5,
    flanker_timeouts: 0,
    flanker_answered: 190,
    flanker_total: 190,
    flanker_net: 180,
    flanker_acc_pct: Math.round((185 / 190) * 100),
    flanker_med_rt_ms: 1850
  });
  assert.equal(h.callPost(fastT1).ok, true);
});

test('Code.gs enforces separate 5000-row cap per tab (full t0 does NOT block t1)', () => {
  const h = createGasHarness({ initialB2: 'BezpieczneHaslo99' });
  // Trigger t0 creation, then pad t0 sheet to 5000 rows directly in mock
  assert.equal(h.callPost(validT0()).ok, true);
  const t0Sheet = h.sheets.get('t0');
  while (t0Sheet._data.length < 5000) {
    t0Sheet._data.push(['pad']);
  }

  // Next t0 hits ROW_LIMIT
  assert.equal(h.callPost(validT0({ client_id: 'cid_test_00002' })).error_code, 'ROW_LIMIT');
  // t1 is STILL open and accepts writes cleanly!
  assert.equal(h.callPost(validT1({ client_id: 'cid_test_00002' })).ok, true);
});
