import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  K5B_ICON_CODES,
  parseK5bNumber,
  formatK5bCode,
  parseK5bCode,
  isValidK5bCode,
  isValidSessionId,
  isValidClientId,
  roundIsoToMinute,
  sanitizeCoffeeCues,
  deduplicateRows,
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

test('K5b code formatting, parsing, and strict 16-icon / 1-99 validation', () => {
  assert.equal(K5B_ICON_CODES.length, 16);
  assert.equal(parseK5bNumber('07'), 7);
  assert.equal(parseK5bNumber('99'), 99);
  assert.equal(parseK5bNumber('0'), null);
  assert.equal(parseK5bNumber('00'), null);
  assert.equal(parseK5bNumber('100'), null);
  assert.equal(parseK5bNumber('7a'), null);

  assert.equal(formatK5bCode(['kot', 'rak', 'klu'], '07'), 'KOT-RAK-KLU-7');
  assert.equal(formatK5bCode(['KOT', 'KOT', 'KLU'], 24), ''); // duplicate icon rejected
  assert.equal(formatK5bCode(['KOT', 'RAK', 'XXX'], 24), ''); // unknown icon rejected
  assert.equal(formatK5bCode(['KOT', 'RAK'], 24), '');        // only 2 icons

  const parsed = parseK5bCode("'kot-rak-klu-07");
  assert.deepEqual(parsed, {
    canonical: 'KOT-RAK-KLU-7',
    icons: ['KOT', 'RAK', 'KLU'],
    iconSetKey: 'KLU-KOT-RAK',
    num: 7
  });

  assert.equal(isValidK5bCode('KOT-RAK-KLU-24'), true);
  assert.equal(isValidK5bCode('KOT-KOT-KLU-24'), false);
  assert.equal(isValidK5bCode('KOT-RAK-KLU-0'), false);
  assert.equal(isValidK5bCode('AN057'), false); // old biographical SGIC rejected
});

test('Session ID, client_id, coffee_cues allowlist, and minute rounding validators', () => {
  assert.equal(isValidSessionId('2026-12-26'), true);
  assert.equal(isValidSessionId('grupa_A1'), true);
  assert.equal(isValidSessionId('-2026'), false);
  assert.equal(isValidSessionId('=SUM(1,1)'), false);
  assert.equal(isValidSessionId('"><img src=x onerror=alert(1)>'), false);

  assert.equal(isValidClientId('cid_demo_001'), true);
  assert.equal(isValidClientId('cid_a1b2c3d4e5f6'), true);
  assert.equal(isValidClientId('cid_short'), false); // 5 chars after cid_ < 8
  assert.equal(isValidClientId('demo_001'), false);

  assert.equal(roundIsoToMinute('2026-12-26T09:15:47.823Z'), '2026-12-26T09:15:00.000Z');
  assert.equal(roundIsoToMinute('not-a-date'), '');

  const cleaned = sanitizeCoffeeCues(
    ['Lepsze skupienie', '<img src=x onerror=alert(1)>', 'Lepsze skupienie', 'Poprawa nastroju'],
    CONFIG.cueOptions
  );
  assert.deepEqual(cleaned, ['Lepsze skupienie', 'Poprawa nastroju']);
});

test('deduplicateRows enforces last-write-wins for append-only retries (including same-minute ties)', () => {
  const rows = [
    { session_id: '2026-12-26', server_ts: '2026-12-26T09:10:00.000Z', client_id: 'cid_retry_0001', code: 'KOT-RAK-KLU-7', energy_t0: 4 },
    // Same rounded minute retry -> later index wins!
    { session_id: '2026-12-26', server_ts: '2026-12-26T09:10:00.000Z', client_id: 'cid_retry_0001', code: 'KOT-RAK-KLU-7', energy_t0: 8 },
    // Distinct client_id kept
    { session_id: '2026-12-26', server_ts: '2026-12-26T09:10:00.000Z', client_id: 'cid_other_0002', code: 'SLN-ROW-SOW-9', energy_t0: 5 },
    // Later timestamp replaces earlier even if earlier had higher energy
    { session_id: '2026-12-26', server_ts: '2026-12-26T09:11:00.000Z', client_id: 'cid_other_0002', code: 'SLN-ROW-SOW-9', energy_t0: 6 },
    // Empty client_id rows are never merged together
    { session_id: '2026-12-26', client_id: '', code: 'GOR-GIT-PAR-11', energy_t0: 3 },
    { session_id: '2026-12-26', client_id: '', code: 'PAL-ZOL-LOD-12', energy_t0: 9 }
  ];

  const res = deduplicateRows(rows);
  assert.equal(res.duplicatesDropped, 2);
  assert.equal(res.rows.length, 4);
  assert.equal(res.rows.find((r) => r.client_id === 'cid_retry_0001').energy_t0, 8);
  assert.equal(res.rows.find((r) => r.client_id === 'cid_other_0002').energy_t0, 6);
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
  assert.equal(evaluatePracticeMastery(mk(5, 4), CONFIG.flanker).passed, true);
  assert.equal(evaluatePracticeMastery(mk(6, 3), CONFIG.flanker).passed, false);
  assert.equal(evaluatePracticeMastery(mk(4, 4), CONFIG.flanker).passed, false);
});

test('isValidFlankerRow catches all rejection branches and accepts boundary threshold', () => {
  assert.equal(isValidFlankerRow({
    flanker_correct: 46, flanker_wrong: 2, flanker_timeouts: 0,
    flanker_answered: 48, flanker_total: 48, flanker_acc_pct: 96, flanker_med_rt_ms: 450
  }, CONFIG.quality), true);

  assert.deepEqual(getFlankerRejectionReasons({
    flanker_answered: 48, flanker_acc_pct: 48, flanker_med_rt_ms: 435
  }, CONFIG.quality), ['low_acc']);

  assert.deepEqual(getFlankerRejectionReasons({
    flanker_correct: 10, flanker_wrong: 2, flanker_timeouts: 4,
    flanker_answered: 12, flanker_total: 16, flanker_acc_pct: 63, flanker_med_rt_ms: 460
  }, CONFIG.quality), ['low_answered']);

  assert.deepEqual(getFlankerRejectionReasons({
    flanker_answered: 55, flanker_acc_pct: 80, flanker_med_rt_ms: 145
  }, CONFIG.quality), ['low_rt']);

  assert.equal(isValidFlankerRow({
    flanker_answered: 0, flanker_total: 24, flanker_acc_pct: 0, flanker_med_rt_ms: ''
  }, CONFIG.quality), false);

  assert.equal(isValidFlankerRow({
    flanker_answered: 15, flanker_total: 15, flanker_acc_pct: 60, flanker_med_rt_ms: 180
  }, CONFIG.quality), true);

  assert.equal(getFlankerAnswered({ flanker_correct: 14, flanker_errors: 2, flanker_total: 16 }), 16);
});

test('K5b 5-layer cascade: Layers 1–4 exact, client_id, cross-group, and unordered icons (strict 1-to-1)', () => {
  const mkT0 = (cid, code, group, a0) => ({
    session_id: '2026-12-26', client_ts: '2026-12-26T09:00:00Z',
    client_id: cid, code, group, arousal_t0: a0
  });
  const mkT1 = (cid, code, group, a1) => ({
    session_id: '2026-12-26', client_ts: '2026-12-26T09:20:00Z',
    client_id: cid, code, group, arousal_t1: a1,
    flanker_net: 40, flanker_answered: 44, flanker_acc_pct: 95, flanker_med_rt_ms: 430, perf_subj: 7
  });

  const t0 = [
    // Layer 1: exact K5b + group (even with WebView new client_id)
    mkT0('cid_l1_old_001', 'KOT-RAK-KLU-12', 'Kawa', 5),
    // Collision in Layer 1 (two students chose SLN-ROW-SOW-33 in Kawa!) -> resolved cleanly in Layer 2 by client_id!
    mkT0('cid_col_a_0001', 'SLN-ROW-SOW-33', 'Kawa', 4),
    mkT0('cid_col_b_0002', 'SLN-ROW-SOW-33', 'Kawa', 6),
    // Layer 2: typo in K5b on same phone -> resolved by client_id + same group
    mkT0('cid_l2_same_01', 'GOR-GIT-PAR-44', 'Woda', 5),
    // Layer 3a: group change Kawa -> Bez napoju + WebView new client_id -> resolved by exact K5b cross-group
    mkT0('cid_l3a_old_01', 'PAL-ZOL-LOD-55', 'Kawa', 5),
    // Layer 3b: group change Woda -> Bez napoju + different K5b -> resolved by client_id cross-group
    mkT0('cid_l3b_same_1', 'ZEG-KRN-BAL-66', 'Woda', 5),
    // Layer 4: same 3 icons in scrambled order + exact number + same group (WebView)
    mkT0('cid_l4_old_001', 'LIS-KOT-RAK-77', 'Woda', 5)
  ];

  const t1 = [
    mkT1('cid_l1_new_001', 'KOT-RAK-KLU-12', 'Kawa', 7),
    mkT1('cid_col_a_0001', 'SLN-ROW-SOW-33', 'Kawa', 7),
    mkT1('cid_col_b_0002', 'SLN-ROW-SOW-33', 'Kawa', 8),
    mkT1('cid_l2_same_01', 'GOR-GIT-LIS-44', 'Woda', 5),
    mkT1('cid_l3a_new_01', 'PAL-ZOL-LOD-55', 'Bez napoju', 5),
    mkT1('cid_l3b_same_1', 'ZEG-KRN-LIS-99', 'Bez napoju', 5),
    mkT1('cid_l4_new_001', 'RAK-LIS-KOT-77', 'Woda', 6)
  ];

  const agg = pairAndAggregate(t0, t1, { sessionId: '2026-12-26', quality: CONFIG.quality });
  assert.equal(agg.pairedCount, 7);
  assert.equal(agg.unpairedCount, 0);
  assert.equal(agg.pairedByLayer[1], 1);
  assert.equal(agg.pairedByLayer[2], 3); // col_a, col_b, and l2_same
  assert.equal(agg.pairedByLayer[3], 2); // l3a + l3b
  assert.equal(agg.pairedByLayer[4], 1);
  assert.equal(agg.pairedByLayer[5], 0);
  assert.equal(agg.groupChangedCount, 2);

  assert.equal(agg.mergedAll.find((m) => m.client_id === 'cid_col_a_0001').arousal_t0, 4);
  assert.equal(agg.mergedAll.find((m) => m.client_id === 'cid_col_b_0002').arousal_t0, 6);
  assert.equal(agg.mergedAll.find((m) => m.client_id === 'cid_l3a_new_01').group_changed, true);
  assert.equal(agg.mergedAll.find((m) => m.client_id === 'cid_l3b_same_1').group_changed, true);
  assert.equal(agg.mergedAll.find((m) => m.client_id === 'cid_l4_new_001').pair_layer, 4);
});

test('K5b Layer 5 (2/3 icons): activates ONLY for subgroup n <= 15, NEVER fuzzy on number, NEVER greedy', () => {
  const mkT0 = (cid, code, group) => ({
    session_id: '2026-12-26', client_ts: '2026-12-26T09:00:00Z',
    client_id: cid, code, group, arousal_t0: 5
  });
  const mkT1 = (cid, code, group) => ({
    session_id: '2026-12-26', client_ts: '2026-12-26T09:20:00Z',
    client_id: cid, code, group, arousal_t1: 6,
    flanker_net: 40, flanker_answered: 44, flanker_acc_pct: 95, flanker_med_rt_ms: 430, perf_subj: 7
  });

  // Case A: subgroup n <= 15, unique 2-of-3 match with EXACT number -> PAIRED in Layer 5
  const resOk = pairAndAggregate(
    [mkT0('cid_a_t0_00001', 'KOT-RAK-KLU-24', 'Kawa')],
    [mkT1('cid_a_t1_00001', 'KOT-RAK-SLN-24', 'Kawa')],
    { sessionId: '2026-12-26', quality: CONFIG.quality }
  );
  assert.equal(resOk.pairedCount, 1);
  assert.equal(resOk.pairedByLayer[5], 1);

  // Case B: NO fuzzy matching on number — even with 3/3 identical icons, 24 vs 25 MUST NOT pair!
  const resDiffNum = pairAndAggregate(
    [mkT0('cid_b_t0_00001', 'KOT-RAK-KLU-24', 'Kawa')],
    [mkT1('cid_b_t1_00001', 'KOT-RAK-KLU-25', 'Kawa')],
    { sessionId: '2026-12-26', quality: CONFIG.quality }
  );
  assert.equal(resDiffNum.pairedCount, 0);
  assert.equal(resDiffNum.unpairedCount, 2);

  // Case C: NO greedy matching — 1 T0 shares 2/3 icons with TWO distinct T1 rows -> 0 paired!
  const resAmbiguous = pairAndAggregate(
    [mkT0('cid_c_t0_00001', 'KOT-RAK-KLU-24', 'Kawa')],
    [
      mkT1('cid_c_t1_00001', 'KOT-RAK-SLN-24', 'Kawa'),
      mkT1('cid_c_t1_00002', 'KOT-RAK-ROW-24', 'Kawa')
    ],
    { sessionId: '2026-12-26', quality: CONFIG.quality }
  );
  assert.equal(resAmbiguous.pairedCount, 0);
  assert.equal(resAmbiguous.pairedByLayer[5], 0);

  // Case D: Subgroup size gate — when subgroup has 16 rows (> 15), Layer 5 MUST NOT fire!
  const t0Big = [];
  const t1Big = [];
  for (let i = 1; i <= 15; i++) {
    const code = `${K5B_ICON_CODES[(i - 1) % 16]}-${K5B_ICON_CODES[(i + 2) % 16]}-${K5B_ICON_CODES[(i + 5) % 16]}-${i + 30}`;
    t0Big.push(mkT0(`cid_big_${String(i).padStart(4, '0')}`, code, 'Kawa'));
    t1Big.push(mkT1(`cid_big_${String(i).padStart(4, '0')}`, code, 'Kawa'));
  }
  // 16th participant in Kawa has 2/3 icons + same number (subgroup n = 16 > 15) -> must stay UNPAIRED!
  t0Big.push(mkT0('cid_big_t0_016', 'ZEG-KRN-BAL-88', 'Kawa'));
  t1Big.push(mkT1('cid_big_t1_016', 'ZEG-KRN-LIS-88', 'Kawa'));

  const resBig = pairAndAggregate(t0Big, t1Big, { sessionId: '2026-12-26', quality: CONFIG.quality });
  assert.equal(resBig.pairedCount, 15);
  assert.equal(resBig.pairedByLayer[5], 0);
  assert.equal(resBig.unpairedCount, 2);
});

test('computeElapsedMin handles minute-rounded ISO timestamps and elapsedWarning', () => {
  const t0 = [
    { session_id: '2026-12-26', client_ts: '2026-12-26T09:00:00Z', client_id: 'cid_time_00001', code: 'KOT-RAK-KLU-10', group: 'Kawa', energy_t0: 5, focus_t0: 5, sleepiness_t0: 6 },
    { session_id: '2026-12-26', client_ts: '2026-12-26T09:00:00Z', client_id: 'cid_time_00002', code: 'SLN-ROW-SOW-20', group: 'Woda', energy_t0: 5, focus_t0: 5, sleepiness_t0: 5 }
  ];
  const t1 = [
    { session_id: '2026-12-26', client_ts: '2026-12-26T09:20:00Z', client_id: 'cid_time_00001', code: 'KOT-RAK-KLU-10', group: 'Kawa', energy_t1: 7, focus_t1: 7, sleepiness_t1: 4, flanker_net: 45, flanker_answered: 49, flanker_acc_pct: 96, flanker_med_rt_ms: 450, perf_subj: 8 },
    { session_id: '2026-12-26', client_ts: '2026-12-26T09:40:00Z', client_id: 'cid_time_00002', code: 'SLN-ROW-SOW-20', group: 'Woda', energy_t1: 5, focus_t1: 5, sleepiness_t1: 5, flanker_net: 44, flanker_answered: 48, flanker_acc_pct: 94, flanker_med_rt_ms: 470, perf_subj: 6 }
  ];

  assert.equal(computeElapsedMin(t0[0], t1[0]), 20);
  const res = pairAndAggregate(t0, t1, { sessionId: '2026-12-26', quality: CONFIG.quality });
  assert.equal(res.medianElapsedMin, 30);
  assert.equal(res.elapsedWarning, false);

  const resStrict = pairAndAggregate(t0, t1, {
    sessionId: '2026-12-26',
    quality: { ...CONFIG.quality, maxRecommendedElapsedMin: 25 }
  });
  assert.equal(resStrict.elapsedWarning, true);
});

test('data/demo-data.json matches K5b contract, placebo dissociation, and all 6 edge cases', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../data/demo-data.json', import.meta.url), 'utf8'));
  assert.equal(raw.ok, true);
  assert.equal(raw.synthetic, true);
  assert.equal(raw.default_session, '2026-12-09');
  assert.ok(raw.sessions.includes('2026-12-09'));
  assert.ok(raw.sessions.includes('2026-12-10'));

  for (const row of [...raw.t0, ...raw.t1]) {
    assert.ok(isValidClientId(row.client_id), `Invalid client_id: ${row.client_id}`);
    assert.ok(isValidK5bCode(row.code), `Invalid K5b code: ${row.code}`);
  }

  const agg = pairAndAggregate(raw.t0, raw.t1, {
    sessionId: '2026-12-09',
    onlyPaired: false,
    filterFlanker: true,
    quality: CONFIG.quality,
    allowedCues: CONFIG.cueOptions
  });

  assert.equal(agg.t0Count, 55);
  assert.equal(agg.t1Count, 55);
  assert.equal(agg.pairedCount, 54);
  assert.equal(agg.unpairedT0Count, 1);
  assert.equal(agg.unpairedT1Count, 1);
  assert.equal(agg.unpairedCount, 2);
  assert.ok(agg.medianElapsedMin >= 15 && agg.medianElapsedMin <= 25);
  assert.equal(agg.elapsedWarning, false);

  const totalExcluded = Object.values(agg.excludedByGroup).reduce((a, b) => a + b, 0);
  assert.equal(totalExcluded, 5);
  assert.equal(agg.excludedByGroup['Kawa'], 2);
  assert.equal(agg.excludedByGroup['Woda'], 2);
  assert.equal(agg.excludedByGroup['Bez napoju'], 1);

  const kDelta = mean(agg.byGroup['Kawa'].map((m) => m.delta));
  const wDelta = mean(agg.byGroup['Woda'].map((m) => m.delta));
  assert.ok(kDelta - wDelta > 0.8);

  const kSubj = mean(agg.flankerRowsByGroup['Kawa'].map((m) => m.perf_subj));
  const wSubj = mean(agg.flankerRowsByGroup['Woda'].map((m) => m.perf_subj));
  assert.ok(kSubj - wSubj > 1.0);

  const kNet = mean(agg.flankerRowsByGroup['Kawa'].map((m) => m.flanker_net));
  const wNet = mean(agg.flankerRowsByGroup['Woda'].map((m) => m.flanker_net));
  assert.ok(Math.abs(kNet - wNet) < 5);

  const aggPairedOnly = pairAndAggregate(raw.t0, raw.t1, {
    sessionId: '2026-12-09',
    onlyPaired: true,
    filterFlanker: true,
    quality: CONFIG.quality
  });
  assert.equal(aggPairedOnly.activeRows.length, 54);
});

test('buildAnonymousSessionSummary (B1) emits ONLY operational metrics (ZERO psychological outcomes, ZERO PII)', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../data/demo-data.json', import.meta.url), 'utf8'));
  const summary = buildAnonymousSessionSummary({
    t0Rows: raw.t0,
    t1Rows: raw.t1,
    sessionId: raw.default_session,
    bannerText: '[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]',
    modeLabel: 'Demo (dane symulowane)',
    config: CONFIG
  });

  assert.ok(summary.startsWith('[UWAGA: TRYB DEMO — DANE SYMULOWANE, NIE WYSYŁAJ JAKO RAPORT Z ZAJĘĆ]'));
  assert.ok(summary.includes('Raport techniczno-operacyjny sesji (bez wyników psychologicznych)'));
  assert.ok(summary.includes('Wykluczenia jakościowe Flankera: 5/55'));
  assert.ok(summary.includes('Parowanie (kaskada K5b): Sparowane = 54'));
  assert.ok(!summary.includes('NaN'));

  // ZERO psychological outcomes (group means / delta / Flanker net / perf_subj / coffee_effect)
  assert.ok(!summary.includes('[Porównanie grup'));
  assert.ok(!summary.includes('Odczucie działania kawy'));
  assert.ok(!summary.includes('Pobudzenie (pary'));
  assert.ok(!summary.includes('Flanker i samoocena'));
  assert.ok(!summary.includes('netto śr.'));
  assert.ok(!summary.includes('samoocena śr.'));
  assert.ok(!summary.includes('Δ śr.'));

  for (const row of [...raw.t0, ...raw.t1]) {
    assert.ok(!summary.includes(row.client_id), `Leaked client_id: ${row.client_id}`);
    assert.ok(!summary.includes(row.code), `Leaked K5b code: ${row.code}`);
  }
});

test('buildAnonymousSessionSummary masks small-group exclusion breakdown and handles empty dataset', () => {
  const mkOk = (id, code, group) => ({
    session_id: '2026-12-26', client_id: id, code, group,
    practice_attempts: 1, practice_passed: true,
    flanker_net: 45, flanker_answered: 48, flanker_acc_pct: 94, flanker_med_rt_ms: 430, flanker_effect_ms: 35,
    perf_subj: 7, energy_t1: 6, focus_t1: 6, sleepiness_t1: 4
  });
  const mkBad = (id, code, group) => ({
    session_id: '2026-12-26', client_id: id, code, group,
    practice_attempts: 3, practice_passed: false,
    flanker_net: -20, flanker_answered: 40, flanker_acc_pct: 25, flanker_med_rt_ms: 440, flanker_effect_ms: 10,
    perf_subj: 5, energy_t1: 5, focus_t1: 5, sleepiness_t1: 5
  });

  const t1SmallGroup = [
    mkOk('cid_mask_k001', 'KOT-RAK-KLU-1', 'Kawa'),
    mkOk('cid_mask_k002', 'KOT-RAK-SLN-2', 'Kawa'),
    mkOk('cid_mask_k003', 'KOT-RAK-ROW-3', 'Kawa'),
    mkOk('cid_mask_w001', 'SOW-GOR-GIT-4', 'Woda'),
    mkOk('cid_mask_w002', 'SOW-GOR-PAR-5', 'Woda'),
    mkOk('cid_mask_w003', 'SOW-GOR-PAL-6', 'Woda'),
    mkBad('cid_mask_b001', 'ZOL-LOD-ZEG-7', 'Bez napoju')
  ];
  const s1 = buildAnonymousSessionSummary({
    t0Rows: [], t1Rows: t1SmallGroup, sessionId: '2026-12-26', isDemo: false, config: CONFIG
  });
  assert.ok(s1.includes('Wykluczenia jakościowe Flankera: 1/7 (rozbicie per grupa ukryte — grupa z n < 3) | powody ukryte przy n < 3'));
  assert.ok(!s1.includes('Bez napoju: 1'));

  const empty = buildAnonymousSessionSummary({
    t0Rows: [], t1Rows: [], sessionId: '2026-12-26', isDemo: false, config: CONFIG
  });
  assert.ok(empty.includes('Trening Flankera (T1): brak danych'));
  assert.ok(empty.includes('Wykluczenia jakościowe Flankera: brak (0/0)'));
  assert.ok(!empty.includes('NaN'));
});

test('sd and fmt handle edge cases without signed zero', () => {
  assert.ok(Number.isNaN(sd([])));
  assert.ok(Number.isNaN(sd([5])));
  assert.equal(sd([2, 4, 4, 4, 5, 5, 7, 9]), Math.sqrt(32 / 7));
  assert.equal(fmt(-0.02, 1), '0,0');
  assert.equal(fmt(0.02, 1), '0,0');
  assert.equal(fmt(-0.001, 2), '0,00');
});
