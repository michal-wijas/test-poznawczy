import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

const readText = (relPath) => fs.readFileSync(new URL('../' + relPath, import.meta.url), 'utf8');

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

test('vendor/chart.umd.min.js exists locally and matches verified Chart.js 4.4.3 SHA-384 hash', () => {
  const buf = fs.readFileSync(new URL('../vendor/chart.umd.min.js', import.meta.url));
  const sha384 = 'sha384-' + crypto.createHash('sha384').update(buf).digest('base64');
  assert.equal(sha384, 'sha384-JUh163oCRItcbPme8pYnROHQMC6fNKTBWtRG3I3I0erJkzNgL7uxKlNwcrcFKeqF');
});

test('ZERO inline style="..." attributes in HTML or JS modules (strict style-src self compatibility)', () => {
  const files = [
    'index.html',
    'js/app.js',
    'js/icons.js',
    'js/forms.js',
    'js/flanker.js',
    'js/dashboard.js',
    'js/demo-ui.js',
    'js/methodology.js',
    'js/storage.js',
    'js/stats.js'
  ];
  for (const f of files) {
    const src = readText(f);
    assert.doesNotMatch(src, /\sstyle="/i, `Found inline style="..." in ${f}`);
  }
});

test('dashboard.js eliminates Stored XSS innerHTML sinks, disables password-manager save, and includes Logout', () => {
  const dash = readText('js/dashboard.js');
  assert.doesNotMatch(dash, /selSession\.innerHTML\s*=/);
  assert.doesNotMatch(dash, /stat-coffee['"]\)\.innerHTML\s*=/);
  assert.doesNotMatch(dash, /dash-pills['"]\)\.innerHTML\s*=/);
  assert.doesNotMatch(dash, /autocomplete="current-password"/i);
  assert.match(dash, /autocomplete="one-time-code"/i);
  assert.match(dash, /id="btn-logout"/);
  assert.match(dash, /vendor\/chart\.umd\.min\.js/);
});

test('Spoiler lint: student-loaded Live runtime files contain ZERO spoiler strings and ZERO static imports of Demo/Dashboard/Methodology', () => {
  const studentRuntimeFiles = [
    'index.html',
    'js/app.js',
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

  // app.js and forms.js must NEVER statically import methodology.js, dashboard.js, or demo-ui.js
  const appSrc = readText('js/app.js');
  const formsSrc = readText('js/forms.js');
  assert.doesNotMatch(appSrc, /^\s*import\s+.*from\s+['"]\.\/(methodology|dashboard|demo-ui)\.js['"]/m);
  assert.doesNotMatch(formsSrc, /^\s*import\s+.*from\s+['"]\.\/(methodology|dashboard|demo-ui)\.js['"]/m);
});
