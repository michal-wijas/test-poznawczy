import test from 'node:test';
import assert from 'node:assert/strict';
import qrcodegen from '../vendor/qrcodegen.js';
import {
  isValidScriptId,
  buildAppsScriptExecUrl,
  extractScriptIdFromLocation,
  parseInstructorWebAppUrl,
  validateBlindRunnerBaseUrl,
  buildSessionLinks,
  buildStageUrl,
  mutateQueryPreservingHash
} from '../js/routing.js';

const VALID_ID = 'AKfycbxRnE7c--GoT-qBi6cwjDyRZlpd0iERcivO_ZJBeTjP3MUVBuHnFI0NrjKX2tabJiW2';
const OTHER_ID = 'AKfycbzZZZZZ1234567890_abcdefghijklmnopqrstuvwxyz_0123456789ABCD';

test('isValidScriptId and buildAppsScriptExecUrl block foreign hosts and path traversal', () => {
  assert.equal(isValidScriptId(VALID_ID), true);
  assert.equal(
    buildAppsScriptExecUrl(VALID_ID),
    `https://script.google.com/macros/s/${VALID_ID}/exec`
  );

  for (const bad of [
    '',
    'short_id',
    '../evil/macros/s/123456789012345678901234567890',
    'https://evil.example/macros/s/123456789012345678901234567890',
    `${VALID_ID}?foo=bar`,
    `${VALID_ID}#hash`,
    `${VALID_ID}/exec`,
    'AKfycb<script>alert(1)</script>12345678901234567890'
  ]) {
    assert.equal(isValidScriptId(bad), false, `Expected invalid SCRIPT_ID: ${bad}`);
    assert.equal(buildAppsScriptExecUrl(bad), '');
  }
});

test('extractScriptIdFromLocation prioritizes #s= over ?s= and supports ?s= fallback', () => {
  // Primary #s=
  assert.deepEqual(
    extractScriptIdFromLocation({ search: '?etap=t0', hash: `#s=${VALID_ID}` }),
    { ok: true, scriptId: VALID_ID, source: 'hash', errorCode: null }
  );

  // Hash wins when both #s= and ?s= are present
  assert.deepEqual(
    extractScriptIdFromLocation({ search: `?etap=t0&s=${OTHER_ID}`, hash: `#foo=1&s=${VALID_ID}` }),
    { ok: true, scriptId: VALID_ID, source: 'hash', errorCode: null }
  );

  // Fallback to ?s= when hash is empty
  assert.deepEqual(
    extractScriptIdFromLocation({ search: `?etap=t0&s=${VALID_ID}`, hash: '' }),
    { ok: true, scriptId: VALID_ID, source: 'query', errorCode: null }
  );

  // Missing s
  assert.deepEqual(
    extractScriptIdFromLocation({ search: '?etap=t0', hash: '' }),
    { ok: false, scriptId: '', source: 'none', errorCode: 'MISSING_SCRIPT_ID' }
  );

  // Invalid s in hash or query
  assert.equal(
    extractScriptIdFromLocation({ search: '', hash: '#s=../../evil' }).errorCode,
    'INVALID_SCRIPT_ID'
  );
  assert.equal(
    extractScriptIdFromLocation({ search: '?s=too-short', hash: '' }).errorCode,
    'INVALID_SCRIPT_ID'
  );
});

test('parseInstructorWebAppUrl validates /exec and diagnoses /dev, Spreadsheet, and Workspace URLs', () => {
  const ok = parseInstructorWebAppUrl(`  https://script.google.com/macros/s/${VALID_ID}/exec?action=health  `);
  assert.equal(ok.ok, true);
  assert.equal(ok.scriptId, VALID_ID);
  assert.equal(ok.execUrl, `https://script.google.com/macros/s/${VALID_ID}/exec`);

  assert.equal(parseInstructorWebAppUrl('').errorCode, 'EMPTY_URL');
  assert.equal(
    parseInstructorWebAppUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#gid=0').errorCode,
    'SPREADSHEET_URL'
  );
  assert.equal(
    parseInstructorWebAppUrl(`https://script.google.com/macros/s/${VALID_ID}/dev`).errorCode,
    'DEV_DEPLOYMENT_URL'
  );
  assert.equal(
    parseInstructorWebAppUrl(`https://script.google.com/a/macros/uczelnia.edu.pl/s/${VALID_ID}/exec`).errorCode,
    'WORKSPACE_DOMAIN_URL'
  );
  assert.equal(
    parseInstructorWebAppUrl(`http://script.google.com/macros/s/${VALID_ID}/exec`).errorCode,
    'INVALID_EXEC_URL'
  );
  assert.equal(
    parseInstructorWebAppUrl(`https://evil.example/macros/s/${VALID_ID}/exec`).errorCode,
    'INVALID_EXEC_URL'
  );
});

test('validateBlindRunnerBaseUrl and buildSessionLinks guard against placeholders and emit #s= links', () => {
  assert.equal(validateBlindRunnerBaseUrl('').errorCode, 'EMPTY_BASE_URL');
  assert.equal(validateBlindRunnerBaseUrl('https://<twoj-projekt>.pages.dev/uwaga/v2/').errorCode, 'PLACEHOLDER_BASE_URL');
  assert.equal(validateBlindRunnerBaseUrl('https://twoj-projekt.pages.dev/uwaga/v2/').errorCode, 'PLACEHOLDER_BASE_URL');
  assert.equal(validateBlindRunnerBaseUrl('javascript:alert(1)').errorCode, 'INVALID_BASE_URL');
  assert.equal(validateBlindRunnerBaseUrl('http://niebezpieczna.pl/uwaga/v2/').errorCode, 'INVALID_BASE_URL');

  // Local dev HTTP localhost allowed
  assert.equal(validateBlindRunnerBaseUrl('http://127.0.0.1:8080/uwaga/v2').normalizedUrl, 'http://127.0.0.1:8080/uwaga/v2/');

  const links = buildSessionLinks({
    blindRunnerBaseUrl: 'https://uwaga-formularz.pages.dev/uwaga/v2',
    scriptId: VALID_ID,
    sessionId: '2026-12-26-gr1'
  });
  assert.equal(links.ok, true);
  assert.equal(links.t0Url, `https://uwaga-formularz.pages.dev/uwaga/v2/?etap=t0&sesja=2026-12-26-gr1#s=${VALID_ID}`);
  assert.equal(links.t1Url, `https://uwaga-formularz.pages.dev/uwaga/v2/?etap=t1&sesja=2026-12-26-gr1#s=${VALID_ID}`);
  assert.equal(links.resultsUrl, `https://uwaga-formularz.pages.dev/uwaga/v2/?etap=wyniki&sesja=2026-12-26-gr1#s=${VALID_ID}`);
});

test('URL mutation helpers ALWAYS preserve #s=<SCRIPT_ID> across T0 cid save, T0->T1 transition, T1 cleanup, and device reset', () => {
  const startT0 = `https://uwaga-formularz.pages.dev/uwaga/v2/?etap=t0&sesja=gr1#s=${VALID_ID}`;

  // 1. After T0 save: add cid via replaceState
  const afterT0Save = mutateQueryPreservingHash(startT0, (sp) => {
    sp.set('etap', 't0');
    sp.set('cid', 'cid_abc123456789');
  });
  assert.equal(afterT0Save, `/uwaga/v2/?etap=t0&sesja=gr1&cid=cid_abc123456789#s=${VALID_ID}`);

  // 2. Waiting screen button T0 -> T1
  const goT1 = buildStageUrl(`https://uwaga-formularz.pages.dev${afterT0Save}`, 't1', 'cid_abc123456789');
  assert.equal(goT1, `?etap=t1&sesja=gr1&cid=cid_abc123456789#s=${VALID_ID}`);

  // 3. After T1 save / "Nowa osoba na tym telefonie": delete cid while preserving #s=<SCRIPT_ID>
  const afterT1Clean = mutateQueryPreservingHash(
    `https://uwaga-formularz.pages.dev/uwaga/v2/${goT1}`,
    (sp) => sp.delete('cid')
  );
  assert.equal(afterT1Clean, `/uwaga/v2/?etap=t1&sesja=gr1#s=${VALID_ID}`);
});

test('Local vendor/qrcodegen.js encodes full Blind Runner #s= URL cleanly offline', () => {
  const sampleUrl = `https://uwaga-formularz.pages.dev/uwaga/v2/?etap=t0#s=${VALID_ID}`;
  const qr = qrcodegen.QrCode.encodeText(sampleUrl, qrcodegen.QrCode.Ecc.MEDIUM);
  assert.ok(qr.size >= 29 && qr.size <= 177);
  let darkCount = 0;
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.getModule(x, y)) darkCount++;
    }
  }
  assert.ok(darkCount > 100);
});
