import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  buildBlindRunner,
  BLIND_FORBIDDEN_RE,
  EXPECTED_CHARTJS_SHA384
} from '../scripts/build-blind-runner.mjs';

const readText = (relPath) => fs.readFileSync(new URL('../' + relPath, import.meta.url), 'utf8');

function sha384Of(relPath) {
  const buf = fs.readFileSync(new URL('../' + relPath, import.meta.url));
  return 'sha384-' + crypto.createHash('sha384').update(buf).digest('base64');
}

test('index.html enforces strict CSP, no-referrer, and ZERO external CDN scripts', () => {
  const html = readText('index.html');
  assert.match(html, /<meta\s+name="referrer"\s+content="no-referrer"/i);
  assert.match(html, /http-equiv="Content-Security-Policy"/i);
  assert.match(html, /script-src\s+'self'/i);
  assert.match(html, /style-src\s+'self'/i);
  assert.match(html, /https:\/\/script\.google\.com/i);
  assert.match(html, /https:\/\/script\.googleusercontent\.com/i);
  assert.match(html, /https:\/\/\*\.script\.googleusercontent\.com/i);
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i);
});

test('Local vendor libraries (Chart.js 4.4.3 and Nayuki qrcodegen 1.8.0) match verified SHA-384 hashes', () => {
  assert.equal(sha384Of('vendor/chart.umd.min.js'), EXPECTED_CHARTJS_SHA384);
  assert.equal(
    sha384Of('vendor/qrcodegen.js'),
    'sha384-kQHXLNuGfEnWl5MU2rGaj2puBbGybUEQu8K4FHH5t5Z44IM+/yVdvdK9f8JZxb6b'
  );
});

test('ZERO inline style="..." attributes in HTML, JS modules, or blind/ sources', () => {
  const files = [
    'index.html',
    'js/app.js',
    'js/routing.js',
    'js/icons.js',
    'js/forms.js',
    'js/flanker.js',
    'js/dashboard.js',
    'js/creator.js',
    'js/demo-ui.js',
    'js/demo-storage.js',
    'js/methodology.js',
    'js/storage.js',
    'js/stats.js',
    'blind/root-index.html',
    'blind/v2-index.html',
    'blind/app.js',
    'blind/config.js'
  ];
  for (const f of files) {
    const src = readText(f);
    assert.doesNotMatch(src, /\sstyle="/i, `Found inline style="..." in ${f}`);
  }
});

test('dashboard.js and creator.js uphold XSS, CSP, credentials:omit, and zero external QR APIs', () => {
  const dash = readText('js/dashboard.js');
  assert.doesNotMatch(dash, /selSession\.innerHTML\s*=/);
  assert.doesNotMatch(dash, /stat-coffee['"]\)\.innerHTML\s*=/);
  assert.doesNotMatch(dash, /dash-pills['"]\)\.innerHTML\s*=/);
  assert.doesNotMatch(dash, /autocomplete="current-password"/i);
  assert.match(dash, /autocomplete="one-time-code"/i);
  assert.match(dash, /id="btn-logout"/);
  assert.match(dash, /vendor\/chart\.umd\.min\.js/);
  assert.doesNotMatch(dash, /forms\.gle/i);

  const creator = readText('js/creator.js');
  assert.doesNotMatch(creator, /api\.qrserver\.com|chart\.googleapis\.com|quickchart\.io/i);
  assert.doesNotMatch(creator, /data:image\/svg\+xml/i);
  assert.doesNotMatch(creator, /\bfetch\s*\(/, 'creator.js should delegate network calls to storage.js checkBackendHealth');
  assert.match(creator, /fillRect/);
  assert.match(creator, /toBlob/);
  assert.match(creator, /revokeObjectURL/);

  const storageNoComments = readText('js/storage.js')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const fetchCalls = storageNoComments.match(/\bfetch\s*\(/g) || [];
  const omitMatches = storageNoComments.match(/credentials:\s*['"]omit['"]/g) || [];
  assert.ok(fetchCalls.length >= 2, 'Expected at least 2 fetch() calls in storage.js');
  assert.equal(fetchCalls.length, omitMatches.length, 'Every fetch() in storage.js must set credentials: omit');
});

test('Spoiler lint: student-loaded Live runtime files contain ZERO spoiler strings and ZERO static imports of Demo/Dashboard/Methodology/Creator', () => {
  const studentRuntimeFiles = [
    'index.html',
    'js/app.js',
    'js/routing.js',
    'js/icons.js',
    'js/forms.js',
    'js/flanker.js',
    'js/stats.js',
    'js/storage.js'
  ];
  const forbiddenRe = /placebo|bezkofein|decaf|debrief|manipulacj|forms\.gle/i;

  for (const f of studentRuntimeFiles) {
    const src = readText(f);
    const match = src.match(forbiddenRe);
    assert.equal(match, null, `Spoiler trace "${match && match[0]}" found in student runtime file ${f}`);
  }

  const appSrc = readText('js/app.js');
  const formsSrc = readText('js/forms.js');
  assert.doesNotMatch(appSrc, /^\s*import\s+.*from\s+['"]\.\/(methodology|dashboard|demo-ui|demo-storage|creator)\.js['"]/m);
  assert.doesNotMatch(formsSrc, /^\s*import\s+.*from\s+['"]\.\/(methodology|dashboard|demo-ui|demo-storage|creator)\.js['"]/m);
});

test('Blind Runner build artifact audit: _headers, neutral root, zero Demo/GitHub/spoiler files or strings, optional email', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blind-runner-audit-'));
  try {
    // Build without BLIND_PRIVACY_EMAIL -> must have empty string (no placeholder!)
    const res = buildBlindRunner({ outDir: tmpDir, privacyContactEmail: '' });

    // Required files exist
    for (const req of [
      '_headers',
      'robots.txt',
      'favicon.svg',
      'index.html',
      'uwaga/v2/index.html',
      'uwaga/v2/config.js',
      'uwaga/v2/styles.css',
      'uwaga/v2/js/app.js',
      'uwaga/v2/js/routing.js',
      'uwaga/v2/js/forms.js',
      'uwaga/v2/js/flanker.js',
      'uwaga/v2/js/icons.js',
      'uwaga/v2/js/stats.js',
      'uwaga/v2/js/storage.js',
      'uwaga/v2/js/dashboard.js',
      'uwaga/v2/vendor/chart.umd.min.js'
    ]) {
      assert.ok(res.files.includes(req), `Missing required Blind Runner file: ${req}`);
    }

    // Forbidden files MUST NOT exist
    for (const rel of res.files) {
      assert.doesNotMatch(
        rel,
        /demo-ui|demo-storage|methodology|creator|qrcodegen|demo-data|README|AGENTS|CITATION|docs\//i,
        `Forbidden file leaked into Blind Runner: ${rel}`
      );
    }

    // Verify Cloudflare _headers directives
    const headersTxt = fs.readFileSync(path.join(tmpDir, '_headers'), 'utf8');
    assert.match(headersTxt, /frame-ancestors\s+'none'/i);
    assert.match(headersTxt, /X-Frame-Options:\s*DENY/i);
    assert.match(headersTxt, /X-Content-Type-Options:\s*nosniff/i);
    assert.match(headersTxt, /Referrer-Policy:\s*no-referrer/i);
    assert.match(headersTxt, /X-Robots-Tag:\s*noindex,\s*nofollow/i);
    assert.match(headersTxt, /script-src\s+'self'/i);
    assert.match(headersTxt, /style-src\s+'self'/i);
    assert.doesNotMatch(headersTxt, /interest-cohort/i, 'Deprecated interest-cohort must not appear in Permissions-Policy');

    // Verify neutral distinct title, safe asset paths (no doubled uwaga/v2/), and Art. 13 controller role
    const rootHtml = fs.readFileSync(path.join(tmpDir, 'index.html'), 'utf8');
    assert.match(rootHtml, /href="\/uwaga\/v2\/styles\.css"/);
    assert.doesNotMatch(rootHtml, /href="\.\/uwaga\/v2\/styles\.css"/);
    assert.ok(res.files.includes('404.html'), 'Expected neutral 404.html to prevent SPA HTML fallback on missing assets');

    const v2Html = fs.readFileSync(path.join(tmpDir, 'uwaga/v2/index.html'), 'utf8');
    assert.match(v2Html, /<title>Zadanie uwagi – formularz<\/title>/);
    assert.match(v2Html, /href="\.\/styles\.css"/);
    assert.doesNotMatch(v2Html, /uwaga\/v2\/styles\.css/);
    assert.match(v2Html, /name="robots"\s+content="noindex,\s*nofollow"/i);

    const blindCfg = fs.readFileSync(path.join(tmpDir, 'uwaga/v2/config.js'), 'utf8');
    assert.match(blindCfg, /privacyContactEmail:\s*''/);
    assert.doesNotMatch(blindCfg, /__BLIND_PRIVACY_EMAIL__/);

    const blindApp = fs.readFileSync(path.join(tmpDir, 'uwaga/v2/js/app.js'), 'utf8');
    assert.match(blindApp, /administratorem danych ze zbieranych odpowiedzi jest prowadzący zajęcia lub jego uczelnia/i);

    // Every non-vendor text file must be 100% spoiler-free and inline-style-free
    for (const rel of res.files) {
      if (rel.includes('vendor/')) continue;
      const content = fs.readFileSync(path.join(tmpDir, rel), 'utf8');
      const m = content.match(BLIND_FORBIDDEN_RE);
      assert.equal(m, null, `Forbidden string "${m && m[0]}" found in Blind Runner file ${rel}`);
      assert.doesNotMatch(content, /\sstyle="/i, `Inline style="..." found in Blind Runner file ${rel}`);
    }

    // Verify optional BLIND_PRIVACY_EMAIL injection works cleanly
    const resWithEmail = buildBlindRunner({
      outDir: tmpDir,
      privacyContactEmail: 'tech-kontakt@neutralna-domena.example'
    });
    assert.ok(resWithEmail.files.includes('uwaga/v2/config.js'));
    const cfgWithEmail = fs.readFileSync(path.join(tmpDir, 'uwaga/v2/config.js'), 'utf8');
    assert.match(cfgWithEmail, /privacyContactEmail:\s*'tech-kontakt@neutralna-domena\.example'/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
