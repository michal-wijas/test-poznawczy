// ============================================================================
// js/stats.js — Czysta logika pomiarowa i statystyczna (bez zależności od DOM)
// Kod niebiograficzny K5b (3 z 16 ikon + liczba 1–99), deduplikacja append-only
// oraz 5-warstwowa kaskada ścisłego parowania 1-do-1.
// ============================================================================

export const K5B_ICON_CODES = Object.freeze([
  'KOT', 'RAK', 'KLU', 'SLN',
  'ROW', 'SOW', 'GOR', 'GIT',
  'PAR', 'PAL', 'ZOL', 'LOD',
  'ZEG', 'KRN', 'BAL', 'LIS'
]);

const K5B_ICON_SET = new Set(K5B_ICON_CODES);
const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
const CLIENT_ID_RE = /^cid_[A-Za-z0-9_-]{8,36}$/;
const K5B_CODE_RE = /^([A-Z]{3})-([A-Z]{3})-([A-Z]{3})-(\d{1,2})$/;

export function toNum(v) {
  if (v === null || v === undefined || v === '') return NaN;
  const n = Number(String(v).replace(',', '.').trim());
  return Number.isFinite(n) ? n : NaN;
}

export function mean(arr) {
  const valid = arr.filter((x) => Number.isFinite(x));
  if (!valid.length) return NaN;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function sd(arr) {
  const valid = arr.filter((x) => Number.isFinite(x));
  if (valid.length < 2) return NaN;
  const m = mean(valid);
  const sumSq = valid.reduce((acc, x) => acc + (x - m) ** 2, 0);
  return Math.sqrt(sumSq / (valid.length - 1));
}

export function median(arr) {
  const valid = arr.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!valid.length) return NaN;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

export function fmt(v, dec = 1) {
  if (!Number.isFinite(v)) return '–';
  const rounded = Math.abs(v) < (0.5 / Math.pow(10, dec)) ? 0 : v;
  return rounded.toFixed(dec).replace('.', ',');
}

export function isValidSessionId(raw) {
  if (raw === null || raw === undefined) return false;
  const s = String(raw).trim();
  return SESSION_ID_RE.test(s);
}

export function isValidClientId(raw) {
  if (raw === null || raw === undefined) return false;
  const s = String(raw).trim();
  return CLIENT_ID_RE.test(s);
}

export function roundIsoToMinute(input) {
  if (input === null || input === undefined || input === '') return '';
  const ms = input instanceof Date ? input.getTime() : Date.parse(String(input));
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  d.setUTCSeconds(0, 0);
  return d.toISOString();
}

/**
 * Waliduje liczbę całkowitą 1–99 dla kodu K5b (usuwa wiodące zera, np. "07" -> 7).
 */
export function parseK5bNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = Number.parseInt(s, 10);
  return n >= 1 && n <= 99 ? n : null;
}

/**
 * Buduje kanoniczny kod ASCII K5b (np. "KOT-RAK-KLU-24") z 3 różnych ikon i liczby 1–99.
 */
export function formatK5bCode(icons, numRaw) {
  if (!Array.isArray(icons) || icons.length !== 3) return '';
  const norm = icons.map((c) => String(c ?? '').trim().toUpperCase());
  if (norm.some((c) => !K5B_ICON_SET.has(c))) return '';
  if (new Set(norm).size !== 3) return '';
  const num = parseK5bNumber(numRaw);
  if (num === null) return '';
  return `${norm[0]}-${norm[1]}-${norm[2]}-${num}`;
}

/**
 * Parsuje i kanonizuje kod K5b (np. "kot-rak-klu-07" -> "KOT-RAK-KLU-7").
 * Zwraca obiekt z kolejnością, zbiorem ikon i liczbą lub null dla błędnego kodu.
 */
export function parseK5bCode(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(/^'/, '').toUpperCase();
  const m = cleaned.match(K5B_CODE_RE);
  if (!m) return null;
  const icons = [m[1], m[2], m[3]];
  if (icons.some((c) => !K5B_ICON_SET.has(c))) return null;
  if (new Set(icons).size !== 3) return null;
  const num = parseK5bNumber(m[4]);
  if (num === null) return null;
  const canonical = `${icons[0]}-${icons[1]}-${icons[2]}-${num}`;
  const iconSetKey = [...icons].sort().join('-');
  return { canonical, icons, iconSetKey, num };
}

export function isValidK5bCode(raw) {
  return parseK5bCode(raw) !== null;
}

export function preserveCodeString(raw) {
  if (raw === null || raw === undefined) return '';
  const parsed = parseK5bCode(raw);
  if (parsed) return parsed.canonical;
  return String(raw).trim().replace(/^'/, '').toUpperCase();
}

export function computeArousal(row, suffix) {
  if (!row) return NaN;
  const pre = toNum(row['arousal_' + suffix]);
  if (Number.isFinite(pre)) return pre;
  const e = toNum(row['energy_' + suffix]);
  const f = toNum(row['focus_' + suffix]);
  const s = toNum(row['sleepiness_' + suffix]);
  if (Number.isFinite(e) && Number.isFinite(f) && Number.isFinite(s)) {
    return (e + f + (11 - s)) / 3;
  }
  return NaN;
}

/**
 * Zwraca liczbę faktycznie udzielonych odpowiedzi (bez timeoutów).
 * Wstecznie kompatybilne z rekordami v1 bez pola `flanker_answered`.
 */
export function getFlankerAnswered(row) {
  if (!row) return NaN;
  const explicit = toNum(row.flanker_answered);
  if (Number.isFinite(explicit)) return explicit;

  const corr = toNum(row.flanker_correct);
  const wrong = toNum(row.flanker_wrong);
  if (Number.isFinite(corr) && Number.isFinite(wrong)) return corr + wrong;

  const errs = toNum(row.flanker_errors);
  if (Number.isFinite(corr) && Number.isFinite(errs)) return corr + errs;

  return toNum(row.flanker_total);
}

/**
 * Ocenia wynik bramki zrozumienia instrukcji w treningu Flankera (mastery gate).
 * Wymagane: >= minTotal poprawnych ogółem (domyślnie 9/12 = 75%)
 * ORAZ >= minIncong poprawnych w próbach niezgodnych (domyślnie 4/6).
 */
export function evaluatePracticeMastery(trials, flankerCfg = {}) {
  const list = Array.isArray(trials) ? trials : [];
  const minTotal = flankerCfg.practiceMinCorrectTotal ?? 9;
  const minIncong = flankerCfg.practiceMinCorrectIncong ?? 4;

  let correctTotal = 0;
  let incongTotal = 0;
  let incongCorrect = 0;

  for (const t of list) {
    if (t && t.correct) correctTotal++;
    if (t && !t.cong) {
      incongTotal++;
      if (t.correct) incongCorrect++;
    }
  }

  const passed = correctTotal >= minTotal && incongCorrect >= minIncong;
  return {
    passed,
    total: list.length,
    correctTotal,
    incongTotal,
    incongCorrect,
    minTotal,
    minIncong
  };
}

/**
 * Zwraca listę powodów odrzucenia rekordu przez filtr jakości Flankera.
 * Pusta tablica oznacza wiersz poprawny poznawczo.
 */
export function getFlankerRejectionReasons(row, qualityCfg = {}) {
  const minAcc = qualityCfg.minAccPct ?? 60;
  const minAnswered = qualityCfg.minAnswered ?? 15;
  const minRt = qualityCfg.minMedianRtMs ?? 180;

  const reasons = [];
  if (!row) return ['missing_row'];

  const acc = toNum(row.flanker_acc_pct);
  const answered = getFlankerAnswered(row);
  const medRt = toNum(row.flanker_med_rt_ms);

  if (!Number.isFinite(acc) || acc < minAcc) reasons.push('low_acc');
  if (!Number.isFinite(answered) || answered < minAnswered) reasons.push('low_answered');
  if (!Number.isFinite(medRt) || medRt < minRt) reasons.push('low_rt');

  return reasons;
}

/**
 * Automatyczny filtr jakości danych poznawczych Flankera:
 * 1) trafność >= 60%,
 * 2) liczba udzielonych odpowiedzi bez timeoutów >= 15,
 * 3) mediana RT jest liczbą i >= 180 ms.
 */
export function isValidFlankerRow(row, qualityCfg = {}) {
  return getFlankerRejectionReasons(row, qualityCfg).length === 0;
}

/**
 * Wylicza odstęp czasowy T0 -> T1 w minutach na podstawie znaczników ISO.
 */
export function computeElapsedMin(t0Row, t1Row) {
  if (!t0Row || !t1Row) return NaN;
  const ts0 = Date.parse(t0Row.client_ts || t0Row.server_ts || '');
  const ts1 = Date.parse(t1Row.client_ts || t1Row.server_ts || '');
  if (!Number.isFinite(ts0) || !Number.isFinite(ts1)) return NaN;
  const diffMin = (ts1 - ts0) / 60000;
  return diffMin >= 0 ? diffMin : NaN;
}

export function extractSessions(t0Rows = [], t1Rows = []) {
  const set = new Set();
  [...t0Rows, ...t1Rows].forEach((r) => {
    const sid = String(r && r.session_id ? r.session_id : '').trim();
    if (sid && isValidSessionId(sid)) set.add(sid);
  });
  return Array.from(set).sort().reverse();
}

export function parseCues(raw) {
  if (Array.isArray(raw)) {
    return raw.map((c) => String(c).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(';').map((c) => c.trim()).filter(Boolean);
  }
  return [];
}

/**
 * Filtruje wskazania `coffee_cues` wyłącznie do białej listy z konfiguracji (ochrona przed XSS/śmieciami).
 */
export function sanitizeCoffeeCues(raw, allowedCues) {
  const cues = parseCues(raw);
  if (!Array.isArray(allowedCues) || !allowedCues.length) {
    return Array.from(new Set(cues));
  }
  const allowedSet = new Set(allowedCues.map((c) => String(c).trim()));
  const out = [];
  const seen = new Set();
  for (const c of cues) {
    if (allowedSet.has(c) && !seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}

/**
 * Deduplikacja dla trybu append-only (last-write-wins per session_id + client_id).
 * Przy tym samym znaczniku czasu (np. ponowienie w tej samej minucie) wygrywa
 * wiersz dopisany później (wyższy indeks). Wiersze bez client_id pozostają osobno.
 */
export function deduplicateRows(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  const bestByKey = new Map();
  const kept = [];
  let duplicatesDropped = 0;

  for (let idx = 0; idx < list.length; idx++) {
    const row = list[idx];
    if (!row || typeof row !== 'object') continue;
    const sid = String(row.session_id || '').trim();
    const cid = String(row.client_id || '').trim();
    if (!cid) {
      kept.push({ row, idx });
      continue;
    }
    const key = `${sid}::${cid}`;
    const ts = Date.parse(row.server_ts || row.client_ts || '');
    const prev = bestByKey.get(key);
    if (!prev) {
      const entry = { row, idx, ts };
      bestByKey.set(key, entry);
      kept.push(entry);
      continue;
    }
    duplicatesDropped++;
    const shouldReplace =
      (Number.isFinite(ts) && Number.isFinite(prev.ts))
        ? (ts > prev.ts || (ts === prev.ts && idx > prev.idx))
        : (idx > prev.idx);
    if (shouldReplace) {
      prev.row = row;
      prev.idx = idx;
      prev.ts = ts;
    }
  }

  kept.sort((a, b) => a.idx - b.idx);
  return {
    rows: kept.map((e) => e.row),
    duplicatesDropped
  };
}

function countSharedIcons(iconsA, iconsB) {
  let shared = 0;
  for (let i = 0; i < iconsA.length; i++) {
    if (iconsB.includes(iconsA[i])) shared++;
  }
  return shared;
}

/**
 * Ścisłe, wzajemnie jednoznaczne parowanie 1-do-1 (ZAKAZ zachłannego parowania).
 * Para (u, v) zostaje zaakceptowana wyłącznie wtedy, gdy v jest jedynym kandydatem
 * dla u ORAZ u jest jedynym kandydatem dla v w danej warstwie.
 */
function matchMutuallyUnique(freeT0, freeT1, predicate) {
  const t0ToT1 = new Map();
  const t1ToT0 = new Map();

  for (const u of freeT0) {
    for (const v of freeT1) {
      if (predicate(u, v)) {
        if (!t0ToT1.has(u.idx)) t0ToT1.set(u.idx, []);
        t0ToT1.get(u.idx).push(v.idx);
        if (!t1ToT0.has(v.idx)) t1ToT0.set(v.idx, []);
        t1ToT0.get(v.idx).push(u.idx);
      }
    }
  }

  const pairs = [];
  for (const [uIdx, vList] of t0ToT1.entries()) {
    if (vList.length !== 1) continue;
    const vIdx = vList[0];
    const uList = t1ToT0.get(vIdx);
    if (uList && uList.length === 1 && uList[0] === uIdx) {
      pairs.push([uIdx, vIdx]);
    }
  }
  return pairs;
}

const LAYER5_MAX_SUBGROUP_N = 15;

/**
 * Deduplikuje rekordy append-only, łączy T0 i T1 5-warstwową kaskadą ścisłego
 * parowania 1-do-1 (K5b + client_id), wylicza diagnostykę parowania,
 * medianę elapsed_min i statystyki wykluczeń Flankera.
 */
export function pairAndAggregate(t0RowsRaw = [], t1RowsRaw = [], opts = {}) {
  const {
    sessionId = 'ALL',
    onlyPaired = false,
    filterFlanker = true,
    quality = {},
    groupKeys = ['Kawa', 'Woda', 'Bez napoju'],
    allowedCues = null
  } = opts;

  const filterBySession = (rows) => {
    if (!sessionId || sessionId === 'ALL') return rows;
    return rows.filter((r) => String(r && r.session_id ? r.session_id : '').trim() === sessionId);
  };

  const t0Dedup = deduplicateRows(filterBySession(Array.isArray(t0RowsRaw) ? t0RowsRaw : []));
  const t1Dedup = deduplicateRows(filterBySession(Array.isArray(t1RowsRaw) ? t1RowsRaw : []));
  const t0Rows = t0Dedup.rows;
  const t1Rows = t1Dedup.rows;

  const t0Nodes = t0Rows.map((row, idx) => ({
    idx,
    row,
    cid: String(row.client_id || '').trim(),
    group: String(row.group || '').trim(),
    k5b: parseK5bCode(row.code)
  }));

  const t1Nodes = t1Rows.map((row, idx) => ({
    idx,
    row,
    cid: String(row.client_id || '').trim(),
    group: String(row.group || '').trim(),
    k5b: parseK5bCode(row.code)
  }));

  // Konserwatywna liczebność podgrupy dla bramki Warstwy 5: max(n_T0, n_T1) w danej grupie
  const t0CountByGroup = Object.create(null);
  const t1CountByGroup = Object.create(null);
  t0Nodes.forEach((n) => {
    if (n.group) t0CountByGroup[n.group] = (t0CountByGroup[n.group] || 0) + 1;
  });
  t1Nodes.forEach((n) => {
    if (n.group) t1CountByGroup[n.group] = (t1CountByGroup[n.group] || 0) + 1;
  });
  const subgroupSize = (group) => Math.max(t0CountByGroup[group] || 0, t1CountByGroup[group] || 0);

  const matchedT0Indices = new Set();
  const matchedT1Indices = new Set();
  const matches = new Array(t1Nodes.length).fill(null);
  const pairedByLayer = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  function runLayer(layerNum, method, predicate) {
    const freeT0 = t0Nodes.filter((n) => !matchedT0Indices.has(n.idx));
    const freeT1 = t1Nodes.filter((n) => !matchedT1Indices.has(n.idx));
    if (!freeT0.length || !freeT1.length) return;
    const pairs = matchMutuallyUnique(freeT0, freeT1, predicate);
    for (const [uIdx, vIdx] of pairs) {
      matchedT0Indices.add(uIdx);
      matchedT1Indices.add(vIdx);
      matches[vIdx] = { entry: t0Nodes[uIdx], layer: layerNum, method };
      pairedByLayer[layerNum]++;
    }
  }

  // Warstwa 1: dokładna kolejność 3 ikon + dokładna liczba + ten sam group
  runLayer(1, 'k5b_exact_group', (u, v) =>
    Boolean(u.k5b && v.k5b && u.k5b.canonical === v.k5b.canonical && u.group && u.group === v.group)
  );

  // Warstwa 2 (niesparowane): dokładny client_id + ten sam group
  runLayer(2, 'client_id_group', (u, v) =>
    Boolean(u.cid && u.cid === v.cid && u.group && u.group === v.group)
  );

  // Warstwa 3 (niesparowane, obsługa zmiany grupy T0->T1):
  // 3a: dokładna kolejność 3 ikon + dokładna liczba ponad group
  runLayer(3, 'k5b_cross_group', (u, v) =>
    Boolean(u.k5b && v.k5b && u.k5b.canonical === v.k5b.canonical)
  );
  // 3b: dokładny client_id ponad group
  runLayer(3, 'client_id_cross_group', (u, v) =>
    Boolean(u.cid && u.cid === v.cid)
  );

  // Warstwa 4 (niesparowane): ten sam zbiór 3 ikon (bez kolejności) + dokładna liczba + ten sam group
  runLayer(4, 'k5b_unordered_group', (u, v) =>
    Boolean(
      u.k5b && v.k5b &&
      u.k5b.iconSetKey === v.k5b.iconSetKey &&
      u.k5b.num === v.k5b.num &&
      u.group && u.group === v.group
    )
  );

  // Warstwa 5 (opcjonalny ratunek 1 pomyłki ikony, wyłącznie gdy w podgrupie n <= 15):
  // 2 z 3 wspólnych ikon + DOKŁADNA liczba (zero fuzzy na liczbie!) + ten sam group
  runLayer(5, 'k5b_2of3_group', (u, v) =>
    Boolean(
      u.k5b && v.k5b &&
      u.group && u.group === v.group &&
      subgroupSize(u.group) <= LAYER5_MAX_SUBGROUP_N &&
      u.k5b.num === v.k5b.num &&
      countSharedIcons(u.k5b.icons, v.k5b.icons) === 2
    )
  );

  let pairedCount = 0;
  let pairedByClientIdCount = 0;
  let pairedByCodeCount = 0;
  let groupChangedCount = 0;

  const mergedAll = t1Nodes.map((node, i) => {
    const r = node.row;
    const cid = node.cid;
    const code = preserveCodeString(r.code);
    const mInfo = matches[i];
    const matchEntry = mInfo ? mInfo.entry : null;
    const match = matchEntry ? matchEntry.row : null;
    const pairMethod = mInfo ? mInfo.method : 'none';
    const pairLayer = mInfo ? mInfo.layer : 0;

    if (matchEntry) {
      pairedCount++;
      if (pairMethod === 'client_id_group' || pairMethod === 'client_id_cross_group') {
        pairedByClientIdCount++;
      } else {
        pairedByCodeCount++;
      }
    }

    const t0Group = match ? String(match.group || '').trim() : '';
    const t1Group = node.group;
    const groupChanged = Boolean(match && t0Group && t1Group && t0Group !== t1Group);
    if (groupChanged) groupChangedCount++;

    const a1 = computeArousal(r, 't1');
    const a0 = match ? computeArousal(match, 't0') : NaN;
    const delta = Number.isFinite(a1) && Number.isFinite(a0) ? a1 - a0 : NaN;
    const elapsedMin = match ? computeElapsedMin(match, r) : NaN;
    const answered = getFlankerAnswered(r);
    const rejectionReasons = getFlankerRejectionReasons(r, quality);
    const flankerValid = rejectionReasons.length === 0;

    return {
      session_id: String(r.session_id || (match && match.session_id) || '').trim(),
      client_id: cid,
      code,
      group: String(r.group || (match && match.group) || '').trim(),
      t0_group: t0Group,
      group_changed: groupChanged,
      paired: Boolean(match),
      pair_layer: pairLayer,
      pair_method: pairMethod,
      arousal_t0: a0,
      arousal_t1: a1,
      delta,
      elapsed_min: elapsedMin,
      practice_attempts: toNum(r.practice_attempts),
      practice_passed: r.practice_passed !== false && String(r.practice_passed).trim().toLowerCase() !== 'false',
      flanker_net: toNum(r.flanker_net),
      flanker_correct: toNum(r.flanker_correct),
      flanker_wrong: toNum(r.flanker_wrong),
      flanker_timeouts: toNum(r.flanker_timeouts),
      flanker_errors: toNum(r.flanker_errors),
      flanker_answered: answered,
      flanker_total: toNum(r.flanker_total),
      flanker_acc_pct: toNum(r.flanker_acc_pct),
      flanker_med_rt_ms: toNum(r.flanker_med_rt_ms),
      flanker_effect_ms: toNum(r.flanker_effect_ms),
      flanker_rejection_reasons: rejectionReasons,
      flanker_valid: flankerValid,
      perf_subj: toNum(r.perf_subj),
      coffee_effect: toNum(r.coffee_effect),
      coffee_cues: sanitizeCoffeeCues(r.coffee_cues, allowedCues)
    };
  });

  const unpairedT0Count = Math.max(0, t0Rows.length - matchedT0Indices.size);
  const unpairedT1Count = Math.max(0, t1Rows.length - pairedCount);
  const unpairedCount = unpairedT0Count + unpairedT1Count;

  const elapsedValues = mergedAll.map((m) => m.elapsed_min).filter((v) => Number.isFinite(v));
  const medianElapsedMin = median(elapsedValues);
  const maxRecommended = quality.maxRecommendedElapsedMin ?? 30;
  const elapsedWarning = Number.isFinite(medianElapsedMin) && medianElapsedMin > maxRecommended;

  const activeRows = onlyPaired ? mergedAll.filter((m) => m.paired) : mergedAll;

  const byGroup = {};
  const flankerRowsByGroup = {};
  const excludedByGroup = {};

  groupKeys.forEach((key) => {
    const gRows = activeRows.filter((m) => m.group === key);
    byGroup[key] = gRows;
    if (filterFlanker) {
      const valid = gRows.filter((m) => m.flanker_valid);
      flankerRowsByGroup[key] = valid;
      excludedByGroup[key] = gRows.length - valid.length;
    } else {
      flankerRowsByGroup[key] = gRows;
      excludedByGroup[key] = 0;
    }
  });

  return {
    t0Count: t0Rows.length,
    t1Count: t1Rows.length,
    t0DuplicatesDropped: t0Dedup.duplicatesDropped,
    t1DuplicatesDropped: t1Dedup.duplicatesDropped,
    pairedCount,
    pairedByLayer,
    pairedByClientIdCount,
    pairedByCodeCount,
    groupChangedCount,
    unpairedT0Count,
    unpairedT1Count,
    unpairedCount,
    medianElapsedMin,
    elapsedWarning,
    mergedAll,
    activeRows,
    byGroup,
    flankerRowsByGroup,
    excludedByGroup
  };
}

const MIN_PRIVACY_N = 3;

function formatMeanSd(values, dec = 1) {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return '–';
  if (valid.length < MIN_PRIVACY_N) {
    return `ukryte (n = ${valid.length} < ${MIN_PRIVACY_N})`;
  }
  const m = mean(valid);
  const s = sd(valid);
  const roundedM = Math.abs(m) < (0.5 / Math.pow(10, dec)) ? 0 : m;
  return `${fmt(roundedM, dec)} (SD ${fmt(s, dec)})`;
}

function maskBelowMin(n) {
  return `n = ${n} (szczegóły ukryte przy n < ${MIN_PRIVACY_N})`;
}

/**
 * Generuje wyłącznie techniczno-operacyjne podsumowanie sesji (dla formularza B1).
 * Świadomie NIE zawiera żadnych wyników psychologicznych ani behawioralnych grup
 * (zero delta, coffee_effect, flanker_net, perf_subj, arousal_t0) ani żadnych
 * danych jednostkowych (zero kodów K5b, client_id, timestampów i coffee_cues).
 */
export function buildAnonymousSessionSummary({
  t0Rows = [],
  t1Rows = [],
  sessionId = 'ALL',
  isDemo = false,
  config = {}
} = {}) {
  const quality = config.quality || {};
  const minAcc = quality.minAccPct ?? 60;
  const minAns = quality.minAnswered ?? 15;
  const minRt = quality.minMedianRtMs ?? 180;
  const maxElapsed = quality.maxRecommendedElapsedMin ?? 30;

  const groupsCfg = Array.isArray(config.groups) && config.groups.length
    ? config.groups
    : [
        { key: 'Kawa', label: 'Kawa', isStimulant: true, nonRandomized: false },
        { key: 'Woda', label: 'Woda', isStimulant: false, nonRandomized: false },
        { key: 'Bez napoju', label: 'Bez napoju', isStimulant: false, nonRandomized: true }
      ];
  const groupKeys = groupsCfg.map((g) => g.key);

  const agg = pairAndAggregate(t0Rows, t1Rows, {
    sessionId,
    onlyPaired: false,
    filterFlanker: true,
    quality,
    groupKeys,
    allowedCues: config.cueOptions || null
  });

  const lines = [];
  if (isDemo) {
    lines.push('[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]');
  }

  const sessionLabel = !sessionId || sessionId === 'ALL' ? 'wszystkie sesje' : String(sessionId);
  lines.push('=== Raport techniczno-operacyjny sesji (bez wyników psychologicznych) ===');
  lines.push(`Tryb: ${isDemo ? 'Demo (dane symulowane)' : 'Live'} | Sesja: ${sessionLabel}`);
  lines.push(
    `Zakres: wyłącznie metryki techniczne i jakościowe (zero wyników psychologicznych grup, zero kodów uczestników; ` +
    `podzbiory n < ${MIN_PRIVACY_N} są maskowane).`
  );
  lines.push('');

  lines.push('[Operacyjne i jakość danych]');
  lines.push(
    `• Rekordy (po deduplikacji): T0 = ${agg.t0Count} | T1 = ${agg.t1Count} ` +
    `(odrzucone duplikaty retry: T0 = ${agg.t0DuplicatesDropped}, T1 = ${agg.t1DuplicatesDropped})`
  );
  const L = agg.pairedByLayer;
  lines.push(
    `• Parowanie (kaskada K5b): Sparowane = ${agg.pairedCount} ` +
    `(W1 kod+grupa: ${L[1]}, W2 client_id: ${L[2]}, W3 zmiana grupy: ${L[3]}, ` +
    `W4 kolejność ikon: ${L[4]}, W5 2/3 ikon: ${L[5]}) | ` +
    `Niesparowane = ${agg.unpairedCount} (T0 bez T1: ${agg.unpairedT0Count}, T1 bez T0: ${agg.unpairedT1Count})`
  );
  lines.push(`• Zmiany grupy T0→T1: ${agg.groupChangedCount}`);

  const elapsedStr = agg.pairedCount > 0 && Number.isFinite(agg.medianElapsedMin)
    ? `${fmt(agg.medianElapsedMin, 0)} min${agg.elapsedWarning ? ` (uwaga: > ${maxElapsed} min)` : ''}`
    : '–';
  lines.push(`• Mediana odstępu T0→T1: ${elapsedStr}`);

  if (agg.t1Count === 0) {
    lines.push('• Trening Flankera (T1): brak danych');
  } else if (agg.t1Count < MIN_PRIVACY_N) {
    lines.push(`• Trening Flankera (T1): ${maskBelowMin(agg.t1Count)}`);
  } else {
    const attemptVals = agg.mergedAll.map((m) => m.practice_attempts).filter((v) => Number.isFinite(v));
    const failedPractice = agg.mergedAll.filter((m) => m.practice_passed === false).length;
    const attemptsText = formatMeanSd(attemptVals, 1);
    lines.push(`• Trening Flankera (T1): podejścia śr. ${attemptsText} | niezdana bramka: ${failedPractice}/${agg.t1Count}`);
  }

  const excludedRows = agg.mergedAll.filter((m) => !m.flanker_valid);
  if (excludedRows.length === 0) {
    lines.push(`• Wykluczenia jakościowe Flankera: brak (0/${agg.t1Count})`);
  } else if (agg.t1Count < MIN_PRIVACY_N) {
    lines.push(`• Wykluczenia jakościowe Flankera: ${excludedRows.length}/${agg.t1Count} (szczegóły ukryte przy n < ${MIN_PRIVACY_N})`);
  } else {
    const hasSmallNonEmptyGroup = groupsCfg.some((g) => {
      const cnt = (agg.byGroup[g.key] || []).length;
      return cnt > 0 && cnt < MIN_PRIVACY_N;
    });
    const groupPart = hasSmallNonEmptyGroup
      ? `rozbicie per grupa ukryte — grupa z n < ${MIN_PRIVACY_N}`
      : groupsCfg.map((g) => `${g.label}: ${agg.excludedByGroup[g.key] || 0}`).join(', ');

    let reasonPart;
    if (excludedRows.length < MIN_PRIVACY_N) {
      reasonPart = `powody ukryte przy n < ${MIN_PRIVACY_N}`;
    } else {
      let lowAcc = 0;
      let lowAns = 0;
      let lowRt = 0;
      excludedRows.forEach((m) => {
        const reasons = Array.isArray(m.flanker_rejection_reasons) ? m.flanker_rejection_reasons : [];
        if (reasons.includes('low_acc')) lowAcc++;
        if (reasons.includes('low_answered')) lowAns++;
        if (reasons.includes('low_rt')) lowRt++;
      });
      reasonPart = `powody (wiersz może mieć >1): trafność < ${minAcc}%: ${lowAcc}, < ${minAns} odp.: ${lowAns}, mediana RT < ${minRt} ms: ${lowRt}`;
    }

    lines.push(`• Wykluczenia jakościowe Flankera: ${excludedRows.length}/${agg.t1Count} (${groupPart}) | ${reasonPart}`);
  }

  return lines.join('\n');
}
