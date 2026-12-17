import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeSgic,
  isValidSgic,
  preserveCodeString,
  computeArousal,
  mean,
  sd,
  median,
  fmt,
  evaluatePracticeMastery,
  getFlankerAnswered,
  getFlankerRejectionReasons,
  isValidFlankerRow,
  computeElapsedMin,
  pairAndAggregate,
  buildAnonymousSessionSummary
} from '../js/stats.js';
import { CONFIG } from '../config.js';

test('SGIC normalization maps Polish diacritics (including Ł/ł) and preserves leading zeros', () => {
  assert.equal(normalizeSgic('an057'), 'AN057');
  assert.equal(normalizeSgic('  łż019 '), 'LZ019');
  assert.equal(normalizeSgic('Łu090'), 'LU090');
  assert.equal(normalizeSgic('ąę310'), 'AE310');
  assert.equal(normalizeSgic('śĆ048extra'), 'SC048');
});

test('SGIC validation enforces [A-Z]{2}(01-31)[0-9]', () => {
  assert.equal(isValidSgic('AN057'), true);
  assert.equal(isValidSgic('łż019'), true);
  assert.equal(isValidSgic('KA310'), true);
  // Invalid day 00 or 32
  assert.equal(isValidSgic('AN007'), false);
  assert.equal(isValidSgic('AN327'), false);
  // Missing leading zero / wrong length
  assert.equal(isValidSgic('AN57'), false);
  assert.equal(isValidSgic('12057'), false);
  assert.equal(isValidSgic(''), false);
});

test('preserveCodeString preserves leading zeros for both SGIC and legacy 4-digit codes', () => {
  assert.equal(preserveCodeString('0421'), '0421');
  assert.equal(preserveCodeString("'0421"), '0421');
  assert.equal(preserveCodeString('an057'), 'AN057');
  assert.equal(preserveCodeString("'ŁU012"), 'LU012');
});

test('computeArousal reverses sleepiness (11 - sleepiness) and handles missing values', () => {
  assert.equal(computeArousal({ energy_t0: 8, focus_t0: 7, sleepiness_t0: 2 }, 't0'), 8);
  assert.equal(computeArousal({ arousal_t1: '6,5' }, 't1'), 6.5);
  assert.ok(Number.isNaN(computeArousal({ energy_t0: 5, focus_t0: '' }, 't0')));
  assert.equal(median([500, 400, 450, 600]), 475);
  assert.equal(mean([2, 4, NaN, 6]), 4);
});

test('evaluatePracticeMastery enforces >= 9/12 overall AND >= 4/6 incongruent', () => {
  const mk = (congOk, incongOk) => [
    ...Array.from({ length: 6 }, (_, i) => ({ cong: true, correct: i < congOk })),
    ...Array.from({ length: 6 }, (_, i) => ({ cong: false, correct: i < incongOk }))
  ];

  // Exactly on threshold: 5 cong + 4 incong = 9/12, 4/6 incong -> PASS
  assert.equal(evaluatePracticeMastery(mk(5, 4), CONFIG.flanker).passed, true);
  // Flanker-following pattern: 6/6 cong + 3/6 incong = 9/12 total, but only 3/6 incong -> FAIL
  assert.equal(evaluatePracticeMastery(mk(6, 3), CONFIG.flanker).passed, false);
  // Below overall threshold: 4 cong + 4 incong = 8/12 -> FAIL
  assert.equal(evaluatePracticeMastery(mk(4, 4), CONFIG.flanker).passed, false);
});

test('isValidFlankerRow catches all rejection branches and accepts boundary threshold', () => {
  // Valid normal row
  assert.equal(isValidFlankerRow({
    flanker_correct: 46, flanker_wrong: 2, flanker_timeouts: 0,
    flanker_answered: 48, flanker_total: 48, flanker_acc_pct: 96, flanker_med_rt_ms: 450
  }, CONFIG.quality), true);

  // Edge 1: 48% accuracy (instruction misunderstanding)
  assert.deepEqual(getFlankerRejectionReasons({
    flanker_answered: 48, flanker_acc_pct: 48, flanker_med_rt_ms: 435
  }, CONFIG.quality), ['low_acc']);

  // Edge 2: Timeout trap (total=16 >= 15, acc=63% >= 60%, RT=460ms, but answered=12 < 15)
  assert.deepEqual(getFlankerRejectionReasons({
    flanker_correct: 10, flanker_wrong: 2, flanker_timeouts: 4,
    flanker_answered: 12, flanker_total: 16, flanker_acc_pct: 63, flanker_med_rt_ms: 460
  }, CONFIG.quality), ['low_answered']);

  // Edge 3: Spam RT < 180 ms
  assert.deepEqual(getFlankerRejectionReasons({
    flanker_answered: 55, flanker_acc_pct: 80, flanker_med_rt_ms: 145
  }, CONFIG.quality), ['low_rt']);

  // Edge 4: Empty run
  assert.equal(isValidFlankerRow({
    flanker_answered: 0, flanker_total: 24, flanker_acc_pct: 0, flanker_med_rt_ms: ''
  }, CONFIG.quality), false);

  // Edge 6: Exact boundary pass (acc=60, answered=15, RT=180)
  assert.equal(isValidFlankerRow({
    flanker_answered: 15, flanker_total: 15, flanker_acc_pct: 60, flanker_med_rt_ms: 180
  }, CONFIG.quality), true);

  // Backward compatibility with v1 rows lacking flanker_answered
  assert.equal(getFlankerAnswered({ flanker_correct: 14, flanker_errors: 2, flanker_total: 16 }), 16);
});

test('computeElapsedMin and pairAndAggregate pair by client_id or SGIC fallback and compute elapsed_min', () => {
  const t0 = [
    { session_id: '2026-12-09', client_ts: '2026-12-09T09:00:00Z', client_id: 'cid_1', code: 'AN057', group: 'Kawa', energy_t0: 5, focus_t0: 5, sleepiness_t0: 6 },
    // WebView split: different client_id in T1, same SGIC code with diacritic variation
    { session_id: '2026-12-09', client_ts: '2026-12-09T09:00:00Z', client_id: 'cid_webview_a', code: 'ŁU012', group: 'Woda', energy_t0: 5, focus_t0: 5, sleepiness_t0: 5 }
  ];
  const t1 = [
    { session_id: '2026-12-09', client_ts: '2026-12-09T09:20:00Z', client_id: 'cid_1', code: 'AN057', group: 'Kawa', energy_t1: 7, focus_t1: 7, sleepiness_t1: 4, flanker_net: 45, flanker_answered: 49, flanker_acc_pct: 96, flanker_med_rt_ms: 450, perf_subj: 8 },
    { session_id: '2026-12-09', client_ts: '2026-12-09T09:40:00Z', client_id: 'cid_safari_b', code: 'lu012', group: 'Woda', energy_t1: 5, focus_t1: 5, sleepiness_t1: 5, flanker_net: 44, flanker_answered: 48, flanker_acc_pct: 94, flanker_med_rt_ms: 470, perf_subj: 6 }
  ];

  assert.equal(computeElapsedMin(t0[0], t1[0]), 20);
  const res = pairAndAggregate(t0, t1, { sessionId: '2026-12-09', quality: CONFIG.quality });
  assert.equal(res.pairedCount, 2);
  assert.equal(res.unpairedCount, 0);
  assert.equal(res.medianElapsedMin, 30);
  assert.equal(res.elapsedWarning, false);

  const resStrictWarn = pairAndAggregate(t0, t1, {
    sessionId: '2026-12-09',
    quality: { ...CONFIG.quality, maxRecommendedElapsedMin: 25 }
  });
  assert.equal(resStrictWarn.elapsedWarning, true);
});

test('R-generated data/demo-data.json matches contract, placebo dissociation, and all 6 edge cases', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../data/demo-data.json', import.meta.url), 'utf8'));
  assert.equal(raw.ok, true);
  assert.equal(raw.synthetic, true);
  assert.equal(raw.default_session, '2026-12-09');
  assert.ok(raw.sessions.includes('2026-12-09'));
  assert.ok(raw.sessions.includes('2026-12-10'));

  const agg = pairAndAggregate(raw.t0, raw.t1, {
    sessionId: '2026-12-09',
    onlyPaired: false,
    filterFlanker: true,
    quality: CONFIG.quality
  });

  // 48 main + 6 edges + 1 unpaired T0 = 55 T0; 48 main + 6 edges + 1 unpaired T1 = 55 T1
  assert.equal(agg.t0Count, 55);
  assert.equal(agg.t1Count, 55);
  assert.equal(agg.pairedCount, 54);
  assert.equal(agg.unpairedT0Count, 1);
  assert.equal(agg.unpairedT1Count, 1);
  assert.equal(agg.unpairedCount, 2);
  assert.ok(agg.medianElapsedMin >= 15 && agg.medianElapsedMin <= 25);
  assert.equal(agg.elapsedWarning, false);

  // Exactly 5 of the 6 edge cases rejected (boundary_pass #54 passes!)
  const totalExcluded = Object.values(agg.excludedByGroup).reduce((a, b) => a + b, 0);
  assert.equal(totalExcluded, 5);
  assert.equal(agg.excludedByGroup['Kawa'], 2);
  assert.equal(agg.excludedByGroup['Woda'], 2);
  assert.equal(agg.excludedByGroup['Bez napoju'], 1);

  // Check placebo dissociation: Kawa delta > Woda delta by > 0.8 and Kawa perf_subj > Woda perf_subj
  const kDelta = mean(agg.byGroup['Kawa'].map((m) => m.delta));
  const wDelta = mean(agg.byGroup['Woda'].map((m) => m.delta));
  assert.ok(kDelta - wDelta > 0.8, `Expected Kawa delta (${kDelta}) > Woda delta (${wDelta}) + 0.8`);

  const kSubj = mean(agg.flankerRowsByGroup['Kawa'].map((m) => m.perf_subj));
  const wSubj = mean(agg.flankerRowsByGroup['Woda'].map((m) => m.perf_subj));
  assert.ok(kSubj - wSubj > 1.0, `Expected Kawa perf_subj (${kSubj}) > Woda (${wSubj}) + 1.0`);

  // Objective Flanker net close between Kawa and Woda (within 5 pts)
  const kNet = mean(agg.flankerRowsByGroup['Kawa'].map((m) => m.flanker_net));
  const wNet = mean(agg.flankerRowsByGroup['Woda'].map((m) => m.flanker_net));
  assert.ok(Math.abs(kNet - wNet) < 5, `Expected Kawa net (${kNet}) close to Woda net (${wNet})`);

  // Consistent sample toggle excludes the unpaired T1 row
  const aggPairedOnly = pairAndAggregate(raw.t0, raw.t1, {
    sessionId: '2026-12-09',
    onlyPaired: true,
    filterFlanker: true,
    quality: CONFIG.quality
  });
  assert.equal(aggPairedOnly.activeRows.length, 54);
});

test('sd computes sample standard deviation (n - 1) and returns NaN for n < 2', () => {
  assert.ok(Number.isNaN(sd([])));
  assert.ok(Number.isNaN(sd([5])));
  assert.equal(sd([2, 4, 4, 4, 5, 5, 7, 9]), Math.sqrt(32 / 7));
});

test('buildAnonymousSessionSummary masks n=1 and n=2, handles n=0, includes SD and groupChangedCount, and leaks zero PII', () => {
  const t0 = [
    // 3 paired rows for Kawa (1 switches group to Bez napoju in T1 -> leaves 2 in Kawa? Wait: let's keep 3 valid in Kawa, 2 in Woda, 1 in Bez napoju)
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:00:00Z', client_id: 'cid_priv_k1', code: 'KA011', group: 'Kawa', energy_t0: 5, focus_t0: 5, sleepiness_t0: 6 },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:00:00Z', client_id: 'cid_priv_k2', code: 'KA022', group: 'Kawa', energy_t0: 6, focus_t0: 5, sleepiness_t0: 5 },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:00:00Z', client_id: 'cid_priv_k3', code: 'KA033', group: 'Kawa', energy_t0: 4, focus_t0: 4, sleepiness_t0: 6 },
    // 2 rows in Woda (n = 2 -> masked)
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:00:00Z', client_id: 'cid_priv_w1', code: 'WO044', group: 'Woda', energy_t0: 5, focus_t0: 5, sleepiness_t0: 5 },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:00:00Z', client_id: 'cid_priv_w2_old', code: 'WO055', group: 'Woda', energy_t0: 6, focus_t0: 6, sleepiness_t0: 4 },
    // 1 row originally assigned Kawa, changed to Bez napoju in T1 (n = 1 in Bez napoju -> masked; groupChangedCount = 1)
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:00:00Z', client_id: 'cid_priv_b1', code: 'BN066', group: 'Kawa', energy_t0: 5, focus_t0: 5, sleepiness_t0: 5 }
  ];

  const t1 = [
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:20:00Z', client_id: 'cid_priv_k1', code: 'KA011', group: 'Kawa', practice_attempts: 1, practice_passed: true, flanker_net: 48, flanker_answered: 50, flanker_acc_pct: 96, flanker_med_rt_ms: 420, flanker_effect_ms: 35, perf_subj: 8, energy_t1: 8, focus_t1: 7, sleepiness_t1: 3, coffee_effect: 8, coffee_cues: ['Rzadki objaw prywatny XYZ'] },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:22:00Z', client_id: 'cid_priv_k2', code: 'KA022', group: 'Kawa', practice_attempts: 2, practice_passed: true, flanker_net: 42, flanker_answered: 46, flanker_acc_pct: 91, flanker_med_rt_ms: 460, flanker_effect_ms: 45, perf_subj: 7, energy_t1: 7, focus_t1: 7, sleepiness_t1: 3, coffee_effect: 6, coffee_cues: ['Lepsze skupienie'] },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:24:00Z', client_id: 'cid_priv_k3', code: 'KA033', group: 'Kawa', practice_attempts: 1, practice_passed: true, flanker_net: 52, flanker_answered: 54, flanker_acc_pct: 98, flanker_med_rt_ms: 400, flanker_effect_ms: 30, perf_subj: 9, energy_t1: 6, focus_t1: 7, sleepiness_t1: 4, coffee_effect: 7, coffee_cues: ['Poprawa nastroju'] },
    // Woda n = 2 (one paired via SGIC fallback!)
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:20:00Z', client_id: 'cid_priv_w1', code: 'WO044', group: 'Woda', practice_attempts: 1, practice_passed: true, flanker_net: 99, flanker_answered: 99, flanker_acc_pct: 99, flanker_med_rt_ms: 333, flanker_effect_ms: 11, perf_subj: 2, energy_t1: 5, focus_t1: 5, sleepiness_t1: 5 },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:25:00Z', client_id: 'cid_priv_w2_new', code: 'wo055', group: 'Woda', practice_attempts: 3, practice_passed: false, flanker_net: 45, flanker_answered: 47, flanker_acc_pct: 95, flanker_med_rt_ms: 444, flanker_effect_ms: 22, perf_subj: 4, energy_t1: 5, focus_t1: 6, sleepiness_t1: 5 },
    // Bez napoju n = 1 (changed group from Kawa -> Bez napoju)
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:21:00Z', client_id: 'cid_priv_b1', code: 'BN066', group: 'Bez napoju', practice_attempts: 1, practice_passed: true, flanker_net: 77, flanker_answered: 77, flanker_acc_pct: 97, flanker_med_rt_ms: 377, flanker_effect_ms: 17, perf_subj: 3, energy_t1: 5, focus_t1: 5, sleepiness_t1: 5 }
  ];

  const agg = pairAndAggregate(t0, t1, { sessionId: '2026-12-17', quality: CONFIG.quality });
  assert.equal(agg.groupChangedCount, 1);
  assert.equal(agg.pairedByClientIdCount, 5);
  assert.equal(agg.pairedByCodeCount, 1);

  const liveSummary = buildAnonymousSessionSummary({
    t0Rows: t0,
    t1Rows: t1,
    sessionId: '2026-12-17',
    isDemo: false,
    config: CONFIG
  });

  // Live mode must NOT have Demo warning banner
  assert.ok(!liveSummary.includes('TRYB DEMO'));
  assert.ok(liveSummary.startsWith('=== Podsumowanie sesji'));
  assert.ok(liveSummary.includes('client_id: 5, kod SGIC: 1'));
  assert.ok(liveSummary.includes('Zmiany grupy T0→T1: 1'));
  assert.ok(liveSummary.includes('Wykluczenia jakościowe Flankera: brak (0/6)'));

  // Kawa (n = 3) shows SD for arousal, Flanker, perf_subj, and coffee_effect
  assert.ok(liveSummary.includes('Kawa (T1: n = 3):'));
  assert.ok(liveSummary.includes('(SD '));
  assert.ok(liveSummary.includes('Odczucie działania kawy (1–10, n = 3):'));

  // Woda (n = 2) and Bez napoju (n = 1) MUST be masked and must NOT leak individual values
  assert.ok(liveSummary.includes('• Woda: n = 2 (statystyki ukryte przy n < 3 dla ochrony anonimowości)'));
  assert.ok(liveSummary.includes('• Bez napoju (nielos.): n = 1 (statystyki ukryte przy n < 3 dla ochrony anonimowości)'));
  assert.ok(!liveSummary.includes('333'));
  assert.ok(!liveSummary.includes('377'));

  // Zero PII / individual identifiers / timestamps / rare coffee_cues
  for (const row of [...t0, ...t1]) {
    assert.ok(!liveSummary.includes(row.client_id), `Leaked client_id: ${row.client_id}`);
    assert.ok(!liveSummary.includes(row.code.toUpperCase()), `Leaked SGIC: ${row.code}`);
    assert.ok(!liveSummary.includes(row.client_ts), `Leaked timestamp: ${row.client_ts}`);
  }
  assert.ok(!liveSummary.includes('Rzadki objaw prywatny XYZ'));
  assert.ok(!liveSummary.includes('NaN'));
});

test('buildAnonymousSessionSummary handles pairedCount=0, n=0 groups, post-filter n<3 masking, and Demo warning', () => {
  // 3 T1 rows in Kawa, 0 T0 rows -> pairedCount = 0; 1 of 3 fails Flanker filter -> post-filter n = 2 (masked!)
  const t1Only = [
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:20:00Z', client_id: 'cid_unp_1', code: 'UN011', group: 'Kawa', practice_attempts: 1, practice_passed: true, flanker_net: 40, flanker_answered: 44, flanker_acc_pct: 90, flanker_med_rt_ms: 450, flanker_effect_ms: 30, perf_subj: 7, energy_t1: 7, focus_t1: 7, sleepiness_t1: 3, coffee_effect: 7 },
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:21:00Z', client_id: 'cid_unp_2', code: 'UN022', group: 'Kawa', practice_attempts: 1, practice_passed: true, flanker_net: 44, flanker_answered: 46, flanker_acc_pct: 92, flanker_med_rt_ms: 430, flanker_effect_ms: 32, perf_subj: 8, energy_t1: 8, focus_t1: 7, sleepiness_t1: 2, coffee_effect: 8 },
    // Fails Flanker filter (acc 40% < 60%)
    { session_id: '2026-12-17', client_ts: '2026-12-17T09:22:00Z', client_id: 'cid_unp_3', code: 'UN033', group: 'Kawa', practice_attempts: 3, practice_passed: false, flanker_net: -10, flanker_answered: 40, flanker_acc_pct: 40, flanker_med_rt_ms: 440, flanker_effect_ms: 20, perf_subj: 6, energy_t1: 6, focus_t1: 6, sleepiness_t1: 4, coffee_effect: 6 }
  ];

  const demoSummary = buildAnonymousSessionSummary({
    t0Rows: [],
    t1Rows: t1Only,
    sessionId: '2026-12-17',
    isDemo: true,
    config: CONFIG
  });

  // Demo mode line 1 warning
  assert.ok(demoSummary.startsWith('[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]\n'));
  // pairedCount = 0 -> dash, no NaN
  assert.ok(demoSummary.includes('Mediana odstępu T0→T1: –'));
  assert.ok(demoSummary.includes('Pobudzenie (pary T0–T1): – (brak danych)'));
  // Post-filter n = 2 in Kawa must be masked
  assert.ok(demoSummary.includes('Flanker i samoocena (po filtrze jakości): n = 2 (statystyki ukryte przy n < 3 dla ochrony anonimowości)'));
  // Empty groups (n = 0)
  assert.ok(demoSummary.includes('• Woda: brak danych'));
  assert.ok(demoSummary.includes('• Bez napoju (nielos.): brak danych'));
  assert.ok(!demoSummary.includes('NaN'));

  // Completely empty dataset (no T0, no T1)
  const emptySummary = buildAnonymousSessionSummary({
    t0Rows: [],
    t1Rows: [],
    sessionId: '2026-12-17',
    isDemo: false,
    config: CONFIG
  });
  assert.ok(emptySummary.includes('Trening Flankera (T1): brak danych'));
  assert.ok(emptySummary.includes('Wykluczenia jakościowe Flankera: brak (0/0)'));
  assert.ok(emptySummary.includes('• Kawa: brak danych'));
  assert.ok(!emptySummary.includes('NaN'));
});

test('buildAnonymousSessionSummary on data/demo-data.json leaks zero SGIC codes or client_ids', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../data/demo-data.json', import.meta.url), 'utf8'));
  const summary = buildAnonymousSessionSummary({
    t0Rows: raw.t0,
    t1Rows: raw.t1,
    sessionId: raw.default_session,
    isDemo: true,
    config: CONFIG
  });

  assert.ok(summary.startsWith('[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]'));
  assert.ok(summary.includes('Wykluczenia jakościowe Flankera: 5/55'));
  assert.ok(summary.includes('Kawa (T1: n = 18):'));
  assert.ok(summary.includes('(SD '));
  assert.ok(!summary.includes('NaN'));

  for (const row of [...raw.t0, ...raw.t1]) {
    if (row.client_id) assert.ok(!summary.includes(row.client_id), `Leaked client_id: ${row.client_id}`);
    if (row.code) assert.ok(!summary.includes(String(row.code).toUpperCase()), `Leaked code: ${row.code}`);
  }
});

test('groupChangedCount ignores empty/null/whitespace group values and counts only distinct non-empty T0->T1 groups', () => {
  const t0 = [
    { session_id: '2026-12-17', client_id: 'c1', code: 'AA011', group: '' },
    { session_id: '2026-12-17', client_id: 'c2', code: 'AA022', group: '   ' },
    { session_id: '2026-12-17', client_id: 'c3', code: 'AA033', group: null },
    { session_id: '2026-12-17', client_id: 'c4', code: 'AA044', group: 'Kawa' },
    { session_id: '2026-12-17', client_id: 'c5', code: 'AA055', group: ' Kawa ' },
    { session_id: '2026-12-17', client_id: 'c6', code: 'AA066', group: 'Kawa' }
  ];
  const t1 = [
    { session_id: '2026-12-17', client_id: 'c1', code: 'AA011', group: 'Kawa' },      // empty t0 -> NOT counted
    { session_id: '2026-12-17', client_id: 'c2', code: 'AA022', group: 'Woda' },      // whitespace t0 -> NOT counted
    { session_id: '2026-12-17', client_id: 'c3', code: 'AA033', group: 'Bez napoju' },// null t0 -> NOT counted
    { session_id: '2026-12-17', client_id: 'c4', code: 'AA044', group: '' },          // empty t1 -> NOT counted
    { session_id: '2026-12-17', client_id: 'c5', code: 'AA055', group: 'Kawa' },      // same after trim -> NOT counted
    { session_id: '2026-12-17', client_id: 'c6', code: 'AA066', group: 'Woda' }       // distinct non-empty -> COUNTED
  ];

  const agg = pairAndAggregate(t0, t1, { sessionId: '2026-12-17', quality: CONFIG.quality });
  assert.equal(agg.pairedCount, 6);
  assert.equal(agg.groupChangedCount, 1);
  assert.equal(agg.mergedAll.find((m) => m.client_id === 'c6').group_changed, true);
  assert.equal(agg.mergedAll.find((m) => m.client_id === 'c1').group_changed, false);
});

test('buildAnonymousSessionSummary masks exclusion per-group breakdown when any group has 1<=n<3 and masks reasons when excluded<3', () => {
  const mkOk = (id, group) => ({
    session_id: '2026-12-17', client_id: id, code: 'OK011', group,
    practice_attempts: 1, practice_passed: true,
    flanker_net: 45, flanker_answered: 48, flanker_acc_pct: 94, flanker_med_rt_ms: 430, flanker_effect_ms: 35,
    perf_subj: 7, energy_t1: 6, focus_t1: 6, sleepiness_t1: 4
  });
  const mkBad = (id, group) => ({
    session_id: '2026-12-17', client_id: id, code: 'BD022', group,
    practice_attempts: 3, practice_passed: false,
    flanker_net: -20, flanker_answered: 40, flanker_acc_pct: 25, flanker_med_rt_ms: 440, flanker_effect_ms: 10,
    perf_subj: 5, energy_t1: 5, focus_t1: 5, sleepiness_t1: 5
  });

  // 3 Kawa (valid) + 3 Woda (valid) + 1 Bez napoju (excluded) -> total T1 = 7, excluded = 1, small group = Bez napoju (n=1)
  const t1SmallGroup = [
    mkOk('k1', 'Kawa'), mkOk('k2', 'Kawa'), mkOk('k3', 'Kawa'),
    mkOk('w1', 'Woda'), mkOk('w2', 'Woda'), mkOk('w3', 'Woda'),
    mkBad('b1', 'Bez napoju')
  ];
  const s1 = buildAnonymousSessionSummary({ t0Rows: [], t1Rows: t1SmallGroup, sessionId: '2026-12-17', isDemo: false, config: CONFIG });
  assert.ok(s1.includes('Wykluczenia jakościowe Flankera: 1/7 (rozbicie per grupa ukryte — grupa z n < 3) | powody ukryte przy n < 3'));
  assert.ok(!s1.includes('Bez napoju: 1'));
  assert.ok(!s1.includes('trafność < 60%: 1'));

  // 3 Kawa (2 bad) + 3 Woda (1 bad) + 0 Bez napoju -> no small non-empty group, excluded = 3 -> both per-group and reasons visible
  const t1AllLarge = [
    mkOk('k1', 'Kawa'), mkBad('k2', 'Kawa'), mkBad('k3', 'Kawa'),
    mkOk('w1', 'Woda'), mkOk('w2', 'Woda'), mkBad('w3', 'Woda')
  ];
  const s2 = buildAnonymousSessionSummary({ t0Rows: [], t1Rows: t1AllLarge, sessionId: '2026-12-17', isDemo: false, config: CONFIG });
  assert.ok(s2.includes('Wykluczenia jakościowe Flankera: 3/6 (Kawa: 2, Woda: 1, Bez napoju: 0) | powody (wiersz może mieć >1): trafność < 60%: 3'));
});

test('fmt and buildAnonymousSessionSummary never emit signed zero (-0,0 or +0,0)', () => {
  assert.equal(fmt(-0.02, 1), '0,0');
  assert.equal(fmt(0.02, 1), '0,0');
  assert.equal(fmt(-0.001, 2), '0,00');

  const mkPair = (id, group, a0, a1) => ([
    { session_id: '2026-12-17', client_id: id, code: 'ZZ011', group, arousal_t0: a0 },
    { session_id: '2026-12-17', client_id: id, code: 'ZZ011', group, arousal_t1: a1, flanker_net: 45, flanker_answered: 48, flanker_acc_pct: 94, flanker_med_rt_ms: 420, flanker_effect_ms: 30, perf_subj: 7, coffee_effect: 6 }
  ]);
  // Mean delta for Woda = (-0.04 + 0.00 - 0.02) / 3 = -0.02 -> rounds to 0,0 (NOT -0,0)
  // Mean delta for Kawa = (+0.04 + 0.00 + 0.02) / 3 = +0.02 -> rounds to 0,0 (NOT +0,0)
  const pairs = [
    mkPair('w1', 'Woda', 5.04, 5.00),
    mkPair('w2', 'Woda', 5.00, 5.00),
    mkPair('w3', 'Woda', 5.02, 5.00),
    mkPair('k1', 'Kawa', 5.00, 5.04),
    mkPair('k2', 'Kawa', 5.00, 5.00),
    mkPair('k3', 'Kawa', 5.00, 5.02)
  ];
  const s = buildAnonymousSessionSummary({
    t0Rows: pairs.map((p) => p[0]),
    t1Rows: pairs.map((p) => p[1]),
    sessionId: '2026-12-17',
    isDemo: false,
    config: CONFIG
  });
  assert.ok(!s.includes('-0,0'), `Unexpected -0,0 in:\n${s}`);
  assert.ok(!s.includes('+0,0'), `Unexpected +0,0 in:\n${s}`);
  assert.ok(s.includes('Δ śr. 0,0 (SD 0,0)'));
});

test('pairAndAggregate enforces 1-to-1 SGIC fallback matching and prioritizes exact client_id', () => {
  // Two students share SGIC AN057; student A keeps client_id, student B lost localStorage (WebView)
  // Plus a stray duplicate T1 with the same SGIC that must NOT double-pair an already matched T0
  const t0 = [
    { session_id: '2026-12-17', client_id: 'cid_A', code: 'AN057', group: 'Kawa', arousal_t0: 5 },
    { session_id: '2026-12-17', client_id: 'cid_B_old', code: 'AN057', group: 'Woda', arousal_t0: 6 }
  ];
  const t1 = [
    // Student B appears first in T1 with new client_id -> must NOT steal cid_A's T0 row!
    { session_id: '2026-12-17', client_id: 'cid_B_new', code: 'AN057', group: 'Woda', arousal_t1: 6 },
    // Student A appears second with exact client_id -> claims cid_A
    { session_id: '2026-12-17', client_id: 'cid_A', code: 'AN057', group: 'Kawa', arousal_t1: 7 },
    // Extra T1 with same SGIC but no remaining free T0 -> stays unpaired!
    { session_id: '2026-12-17', client_id: 'cid_C_stray', code: 'AN057', group: 'Kawa', arousal_t1: 8 }
  ];

  const agg = pairAndAggregate(t0, t1, { sessionId: '2026-12-17', quality: CONFIG.quality });
  assert.equal(agg.pairedCount, 2);
  assert.equal(agg.pairedByClientIdCount, 1);
  assert.equal(agg.pairedByCodeCount, 1);
  assert.equal(agg.unpairedT0Count, 0);
  assert.equal(agg.unpairedT1Count, 1);
  assert.equal(agg.groupChangedCount, 0);

  const rowA = agg.mergedAll.find((m) => m.client_id === 'cid_A');
  const rowB = agg.mergedAll.find((m) => m.client_id === 'cid_B_new');
  const rowC = agg.mergedAll.find((m) => m.client_id === 'cid_C_stray');
  assert.equal(rowA.pair_method, 'client_id');
  assert.equal(rowA.arousal_t0, 5);
  assert.equal(rowB.pair_method, 'code');
  assert.equal(rowB.arousal_t0, 6);
  assert.equal(rowC.paired, false);
});
