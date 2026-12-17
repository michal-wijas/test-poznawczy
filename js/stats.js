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
    if (code) {
      if (!t0ByCode.has(code)) t0ByCode.set(code, []);
      t0ByCode.get(code).push(entry);
    }
  });

  // Dwuetapowe parowanie 1-do-1: najpierw dokładne dopasowania po client_id,
  // a dopiero potem zapasowe po kodzie SGIC (bez ponownego użycia tego samego wiersza T0).
  const matchedT0Indices = new Set();
  const matches = new Array(t1Rows.length).fill(null);

  t1Rows.forEach((r, i) => {
    const cid = String(r.client_id || '').trim();
    const byCid = cid ? t0ByCid.get(cid) || null : null;
    if (byCid && !matchedT0Indices.has(byCid.idx)) {
      matchedT0Indices.add(byCid.idx);
      matches[i] = { entry: byCid, method: 'client_id' };
    }
  });

  t1Rows.forEach((r, i) => {
    if (matches[i]) return;
    const code = preserveCodeString(r.code);
    const candidates = code ? t0ByCode.get(code) || [] : [];
    const freeEntry = candidates.find((e) => !matchedT0Indices.has(e.idx)) || null;
    if (freeEntry) {
      matchedT0Indices.add(freeEntry.idx);
      matches[i] = { entry: freeEntry, method: 'code' };
    }
  });

  let pairedCount = 0;
  let pairedByClientIdCount = 0;
  let pairedByCodeCount = 0;
  let groupChangedCount = 0;

  const mergedAll = t1Rows.map((r, i) => {
    const cid = String(r.client_id || '').trim();
    const code = preserveCodeString(r.code);
    const mInfo = matches[i];
    const matchEntry = mInfo ? mInfo.entry : null;
    const match = matchEntry ? matchEntry.row : null;
    const pairMethod = mInfo ? mInfo.method : 'none';
    if (matchEntry) {
      pairedCount++;
      if (pairMethod === 'client_id') pairedByClientIdCount++;
      else pairedByCodeCount++;
    }

    const t0Group = match ? String(match.group || '').trim() : '';
    const t1Group = String(r.group || '').trim();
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

function formatMeanSd(values, dec = 1, opts = {}) {
  const { showPlus = false, unit = '' } = opts;
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return '–';
  if (valid.length < MIN_PRIVACY_N) {
    return `ukryte (n = ${valid.length} < ${MIN_PRIVACY_N})`;
  }
  const m = mean(valid);
  const s = sd(valid);
  const roundedM = Math.abs(m) < (0.5 / Math.pow(10, dec)) ? 0 : m;
  const sign = showPlus && roundedM > 0 ? '+' : '';
  return `${sign}${fmt(roundedM, dec)}${unit} (SD ${fmt(s, dec)})`;
}

function maskBelowMin(n) {
  return `n = ${n} (statystyki ukryte przy n < ${MIN_PRIVACY_N} dla ochrony anonimowości)`;
}

/**
 * Generuje tekstowe, wyłącznie zagregowane podsumowanie sesji bez jakichkolwiek
 * danych jednostkowych (zero SGIC, client_id, timestampów i wskazań coffee_cues).
 * Blok porównania grup zawsze stosuje a priori kryteria jakości Flankera.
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
    groupKeys
  });

  const lines = [];
  if (isDemo) {
    lines.push('[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]');
  }

  const sessionLabel = !sessionId || sessionId === 'ALL' ? 'wszystkie sesje' : String(sessionId);
  lines.push('=== Podsumowanie sesji (dane wyłącznie zagregowane) ===');
  lines.push(`Tryb: ${isDemo ? 'Demo (dane symulowane)' : 'Live'} | Sesja: ${sessionLabel}`);
  lines.push(
    `Definicja: porównanie grup zawsze z włączonymi kryteriami jakości Flankera a priori ` +
    `(trafność ≥ ${minAcc}%, ≥ ${minAns} odp. bez timeoutów, mediana RT ≥ ${minRt} ms); ` +
    `statystyki dla grup/metryk z n < ${MIN_PRIVACY_N} są maskowane.`
  );
  lines.push('');

  // --- Sekcja operacyjna i jakości danych ---
  lines.push('[Operacyjne i jakość danych]');
  lines.push(
    `• Rekordy: T0 = ${agg.t0Count} | T1 = ${agg.t1Count} | ` +
    `Sparowane = ${agg.pairedCount} (client_id: ${agg.pairedByClientIdCount}, kod SGIC: ${agg.pairedByCodeCount}) | ` +
    `Niesparowane = ${agg.unpairedCount} (T0 bez T1: ${agg.unpairedT0Count}, T1 bez T0: ${agg.unpairedT1Count})`
  );
  lines.push(`• Zmiany grupy T0→T1: ${agg.groupChangedCount}`);

  const elapsedStr = agg.pairedCount > 0 && Number.isFinite(agg.medianElapsedMin)
    ? `${fmt(agg.medianElapsedMin, 0)} min${agg.elapsedWarning ? ` (uwaga: > ${maxElapsed} min)` : ''}`
    : '–';
  lines.push(`• Mediana odstępu T0→T1: ${elapsedStr}`);

  // Trening Flankera (T1) — chronimy przed ujawnieniem pojedynczej osoby przy t1Count < 3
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

  // Wykluczenia jakościowe Flankera (ochrona przed ujawnieniem pojedynczej osoby i atakiem przez odejmowanie)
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
  lines.push('');

  // --- Sekcja porównania grup ---
  lines.push('[Porównanie grup — kryteria jakości Flankera a priori]');
  groupsCfg.forEach((g) => {
    const gLabel = g.nonRandomized ? `${g.label} (nielos.)` : g.label;
    const allRows = agg.byGroup[g.key] || [];
    const validFlanker = agg.flankerRowsByGroup[g.key] || [];

    if (allRows.length === 0) {
      lines.push(`• ${gLabel}: brak danych`);
      return;
    }
    if (allRows.length < MIN_PRIVACY_N) {
      lines.push(`• ${gLabel}: ${maskBelowMin(allRows.length)}`);
      return;
    }

    lines.push(`• ${gLabel} (T1: n = ${allRows.length}):`);

    // 1) Pobudzenie T0 i zmiana Δ (pary T0–T1)
    const pairedDelta = allRows.filter((m) => Number.isFinite(m.delta));
    if (pairedDelta.length === 0) {
      lines.push('  - Pobudzenie (pary T0–T1): – (brak danych)');
    } else if (pairedDelta.length < MIN_PRIVACY_N) {
      lines.push(`  - Pobudzenie (pary T0–T1): ${maskBelowMin(pairedDelta.length)}`);
    } else {
      const t0Str = formatMeanSd(pairedDelta.map((m) => m.arousal_t0), 1);
      const dStr = formatMeanSd(pairedDelta.map((m) => m.delta), 1, { showPlus: true });
      lines.push(`  - Pobudzenie (pary T0–T1, n = ${pairedDelta.length}): T0 śr. ${t0Str} | Δ śr. ${dStr}`);
    }

    // 2) Flanker + samoocena (po filtrze jakości a priori)
    if (validFlanker.length === 0) {
      lines.push('  - Flanker i samoocena (po filtrze jakości): brak danych');
    } else if (validFlanker.length < MIN_PRIVACY_N) {
      lines.push(`  - Flanker i samoocena (po filtrze jakości): ${maskBelowMin(validFlanker.length)}`);
    } else {
      const netStr = formatMeanSd(validFlanker.map((m) => m.flanker_net), 1, { unit: ' pkt' });
      const accStr = formatMeanSd(validFlanker.map((m) => m.flanker_acc_pct), 1, { unit: '%' });
      const rtStr = formatMeanSd(validFlanker.map((m) => m.flanker_med_rt_ms), 0, { unit: ' ms' });
      const effStr = formatMeanSd(validFlanker.map((m) => m.flanker_effect_ms), 0, { unit: ' ms' });
      const subjStr = formatMeanSd(validFlanker.map((m) => m.perf_subj), 1, { unit: '/10' });
      lines.push(
        `  - Flanker i samoocena (po filtrze jakości, n = ${validFlanker.length}): ` +
        `netto śr. ${netStr} | trafność śr. ${accStr} | mediana RT śr. ${rtStr} | ` +
        `efekt Flankera śr. ${effStr} | samoocena śr. ${subjStr}`
      );
    }

    // 3) Odczucie działania napoju (tylko grupa stymulanta; bez rzadkich coffee_cues)
    if (g.isStimulant) {
      const coffeeVals = allRows.map((m) => m.coffee_effect).filter((v) => Number.isFinite(v));
      if (coffeeVals.length === 0) {
        lines.push('  - Odczucie działania kawy (1–10): brak danych');
      } else if (coffeeVals.length < MIN_PRIVACY_N) {
        lines.push(`  - Odczucie działania kawy (1–10): ${maskBelowMin(coffeeVals.length)}`);
      } else {
        const ge5 = coffeeVals.filter((v) => v >= 5).length;
        const pctGe5 = Math.round((ge5 / coffeeVals.length) * 100);
        const effStr = formatMeanSd(coffeeVals, 1);
        lines.push(
          `  - Odczucie działania kawy (1–10, n = ${coffeeVals.length}): ` +
          `śr. ${effStr} | oceny ≥ 5: ${ge5}/${coffeeVals.length} (${pctGe5}%)`
        );
      }
    }
  });

  return lines.join('\n');
}
