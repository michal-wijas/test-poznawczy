import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeSgic,
  isValidSgic,
  preserveCodeString,
  computeArousal,
  mean,
  median,
  evaluatePracticeMastery,
  getFlankerAnswered,
  getFlankerRejectionReasons,
  isValidFlankerRow,
  computeElapsedMin,
  pairAndAggregate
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
