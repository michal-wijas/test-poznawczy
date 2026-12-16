// ============================================================================
// js/stats.js — Czysta logika pomiarowa i statystyczna (bez zależności od DOM)
// ============================================================================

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

export function median(arr) {
  const valid = arr.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!valid.length) return NaN;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

export function fmt(v, dec = 1) {
  if (!Number.isFinite(v)) return '–';
  return v.toFixed(dec).replace('.', ',');
}

/**
 * Normalizuje anonimowy kod SGIC (5 znaków):
 * - jawnie mapuje Ł/ł -> L przed dekompozycją NFD,
 * - usuwa polskie znaki diakrytyczne i sprowadza do wielkich liter ASCII,
 * - zachowuje zera wiodące jako tekst (np. "an057" -> "AN057").
 */
export function normalizeSgic(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

/**
 * Sprawdza poprawność 5-znakowego kodu SGIC:
 * [2 litery ASCII][dzień 01–31][ostatnia cyfra telefonu 0–9].
 */
export function isValidSgic(raw) {
  const code = normalizeSgic(raw);
  return /^[A-Z]{2}(0[1-9]|[12][0-9]|3[01])[0-9]$/.test(code);
}

/**
 * Zachowuje kod jako string bez utraty zer wiodących (wspiera SGIC 5 znaków
 * oraz wstecznie 4-cyfrowe kody numeryczne z v1, np. "0421").
 */
export function preserveCodeString(raw) {
  if (raw === null || raw === undefined) return '';
  const trimmed = String(raw).trim().replace(/^'/, '');
  if (!trimmed) return '';
  if (/^\d{4}$/.test(trimmed)) return trimmed;
  return normalizeSgic(trimmed);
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
    if (sid) set.add(sid);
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
 * Łączy wiersze T0 i T1 (najpierw po client_id, zapasowo po kodzie SGIC),
 * wylicza diagnostykę parowania, medianę elapsed_min i statystyki wykluczeń Flankera.
 */
export function pairAndAggregate(t0RowsRaw = [], t1RowsRaw = [], opts = {}) {
  const {
    sessionId = 'ALL',
    onlyPaired = false,
    filterFlanker = true,
    quality = {},
    groupKeys = ['Kawa', 'Woda', 'Bez napoju']
  } = opts;

  const filterBySession = (rows) => {
    if (!sessionId || sessionId === 'ALL') return rows;
    return rows.filter((r) => String(r && r.session_id ? r.session_id : '').trim() === sessionId);
  };

  const t0Rows = filterBySession(Array.isArray(t0RowsRaw) ? t0RowsRaw : []);
  const t1Rows = filterBySession(Array.isArray(t1RowsRaw) ? t1RowsRaw : []);

  const t0ByCid = new Map();
  const t0ByCode = new Map();
  t0Rows.forEach((r, idx) => {
    const entry = { row: r, idx };
    const cid = String(r.client_id || '').trim();
    const code = preserveCodeString(r.code);
    if (cid) t0ByCid.set(cid, entry);
    if (code) t0ByCode.set(code, entry);
  });

  const matchedT0Indices = new Set();
  let pairedCount = 0;

  const mergedAll = t1Rows.map((r) => {
    const cid = String(r.client_id || '').trim();
    const code = preserveCodeString(r.code);
    const matchEntry = (cid && t0ByCid.get(cid)) || (code && t0ByCode.get(code)) || null;
    const match = matchEntry ? matchEntry.row : null;
    if (matchEntry) {
      matchedT0Indices.add(matchEntry.idx);
      pairedCount++;
    }

    const a1 = computeArousal(r, 't1');
    const a0 = match ? computeArousal(match, 't0') : NaN;
    const delta = Number.isFinite(a1) && Number.isFinite(a0) ? a1 - a0 : NaN;
    const elapsedMin = match ? computeElapsedMin(match, r) : NaN;
    const answered = getFlankerAnswered(r);
    const flankerValid = isValidFlankerRow(r, quality);

    return {
      session_id: String(r.session_id || (match && match.session_id) || '').trim(),
      client_id: cid,
      code,
      group: String(r.group || (match && match.group) || '').trim(),
      paired: Boolean(match),
      arousal_t0: a0,
      arousal_t1: a1,
      delta,
      elapsed_min: elapsedMin,
      practice_attempts: toNum(r.practice_attempts),
      practice_passed: r.practice_passed !== false && String(r.practice_passed) !== 'false',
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
      flanker_valid: flankerValid,
      perf_subj: toNum(r.perf_subj),
      coffee_effect: toNum(r.coffee_effect),
      coffee_cues: parseCues(r.coffee_cues)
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
    pairedCount,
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
