// ============================================================================
// scripts/build-blind-runner.mjs — Deterministyczny skrypt budujący katalog
// publikacji Blind Runnera (dist/blind-runner/) pod Cloudflare Pages.
// Zero zewnętrznych zależności npm, wbudowany audyt SHA-384 i spoiler lint.
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const EXPECTED_CHARTJS_SHA384 = 'sha384-JUh163oCRItcbPme8pYnROHQMC6fNKTBWtRG3I3I0erJkzNgL7uxKlNwcrcFKeqF';

export const BLIND_FORBIDDEN_RE = /placebo|bezkofein|decaf|debrief|manipulacj|forms\.gle|github\.com|michal-wijas|demo-data\.json|Stymulanty|Tryb Demo|podgląd badacza|cdn\.jsdelivr\.net/i;

function stripMarkedCssSections(cssText) {
  return cssText.replace(/\/\*\s*@blind-strip-start\s*\*\/[\s\S]*?\/\*\s*@blind-strip-end\s*\*\//g, '').replace(/\n{3,}/g, '\n\n');
}

function walkFiles(dir, baseDir = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, baseDir));
    } else {
      out.push({
        full,
        rel: path.relative(baseDir, full).replace(/\\/g, '/')
      });
    }
  }
  return out;
}

export function buildBlindRunner({
  outDir = path.join(ROOT_DIR, 'dist', 'blind-runner'),
  privacyContactEmail = process.env.BLIND_PRIVACY_EMAIL || ''
} = {}) {
  const v2Dir = path.join(outDir, 'uwaga', 'v2');
  const jsDir = path.join(v2Dir, 'js');
  const vendorDir = path.join(v2Dir, 'vendor');

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(jsDir, { recursive: true });
  fs.mkdirSync(vendorDir, { recursive: true });

  // 1. Pliki w katalogu głównym publikacji Cloudflare Pages
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', '_headers'), path.join(outDir, '_headers'));
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', 'robots.txt'), path.join(outDir, 'robots.txt'));
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', 'favicon.svg'), path.join(outDir, 'favicon.svg'));
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', 'root-index.html'), path.join(outDir, 'index.html'));
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', 'root-index.html'), path.join(outDir, '404.html'));

  // 2. Pliki pod zamrożoną ścieżką /uwaga/v2/
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', 'v2-index.html'), path.join(v2Dir, 'index.html'));

  const cleanEmail = String(privacyContactEmail || '').trim().replace(/['"\\<>]/g, '');
  const blindConfigSrc = fs.readFileSync(path.join(ROOT_DIR, 'blind', 'config.js'), 'utf8')
    .replace('__BLIND_PRIVACY_EMAIL__', cleanEmail);
  fs.writeFileSync(path.join(v2Dir, 'config.js'), blindConfigSrc, 'utf8');

  // 3. Oczyszczony styles.css (bez reguł Demo/Fork/Methodology/Debrief/Creator)
  const rawCss = fs.readFileSync(path.join(ROOT_DIR, 'styles.css'), 'utf8');
  const blindCss = stripMarkedCssSections(rawCss);
  fs.writeFileSync(path.join(v2Dir, 'styles.css'), blindCss, 'utf8');

  // 4. Moduły JS (wyłącznie biała lista plików Live)
  fs.copyFileSync(path.join(ROOT_DIR, 'blind', 'app.js'), path.join(jsDir, 'app.js'));
  const sharedJsFiles = [
    'routing.js',
    'forms.js',
    'flanker.js',
    'icons.js',
    'stats.js',
    'storage.js',
    'dashboard.js'
  ];
  for (const f of sharedJsFiles) {
    fs.copyFileSync(path.join(ROOT_DIR, 'js', f), path.join(jsDir, f));
  }

  // 5. Lokalny Chart.js z twardą weryfikacją SHA-384
  const chartSrcPath = path.join(ROOT_DIR, 'vendor', 'chart.umd.min.js');
  const chartBuf = fs.readFileSync(chartSrcPath);
  const chartHash = 'sha384-' + crypto.createHash('sha384').update(chartBuf).digest('base64');
  if (chartHash !== EXPECTED_CHARTJS_SHA384) {
    throw new Error(`Chart.js SHA-384 mismatch: got ${chartHash}`);
  }
  fs.copyFileSync(chartSrcPath, path.join(vendorDir, 'chart.umd.min.js'));
  fs.copyFileSync(
    path.join(ROOT_DIR, 'vendor', 'chart.umd.min.js.LICENSE'),
    path.join(vendorDir, 'chart.umd.min.js.LICENSE')
  );

  // 6. Wbudowany self-check czystości artefaktu wyjściowego
  const producedFiles = walkFiles(outDir);
  for (const file of producedFiles) {
    if (file.rel.endsWith('chart.umd.min.js') || file.rel.endsWith('chart.umd.min.js.LICENSE')) continue;
    const text = fs.readFileSync(file.full, 'utf8');
    const badMatch = text.match(BLIND_FORBIDDEN_RE);
    if (badMatch) {
      throw new Error(`Build blocked — forbidden trace "${badMatch[0]}" in ${file.rel}`);
    }
    if (/\sstyle="/i.test(text)) {
      throw new Error(`Build blocked — inline style="..." found in ${file.rel}`);
    }
  }

  return {
    outDir,
    files: producedFiles.map((f) => f.rel).sort()
  };
}

// Bezpośrednie uruchomienie z CLI
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const outArgIdx = process.argv.indexOf('--out');
  const customOut = outArgIdx >= 0 && process.argv[outArgIdx + 1]
    ? path.resolve(process.argv[outArgIdx + 1])
    : undefined;
  const result = buildBlindRunner({ outDir: customOut });
  console.log(`Built Blind Runner (${result.files.length} files) -> ${result.outDir}`);
}
