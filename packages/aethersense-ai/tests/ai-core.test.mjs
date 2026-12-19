import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTHOR_METADATA,
  analyzeMultiSeries,
  analyzeSeries,
  conformalQuantile,
  generateSyntheticDataset,
  laggedCorrelation,
  robustScale,
  runAblationBenchmark,
} from '../src/index.ts';

test('AUTHOR_METADATA exposes exact required student identity', () => {
  assert.equal(AUTHOR_METADATA.name, 'Muhammet Enes Kostuk');
  assert.equal(AUTHOR_METADATA.studentId, '2024502162');
  assert.match(AUTHOR_METADATA.badgeText, /Muhammet Enes Kostuk/);
  assert.match(AUTHOR_METADATA.badgeText, /2024502162/);
});

test('robustScale resists single extreme outlier contamination', () => {
  const clean = [10, 10.2, 9.8, 10.1, 9.9, 10.0, 10.3, 9.7];
  const poisoned = [...clean, 500];
  const rClean = robustScale(clean);
  const rPoison = robustScale(poisoned);
  assert.ok(rPoison.med >= 9.9 && rPoison.med <= 10.2, `median shifted unexpectedly: ${rPoison.med}`);
  assert.ok(rPoison.sigma < rClean.sigma * 2.5, 'MAD scale should stay robust under extreme outlier');
});

test('conformalQuantile matches finite-sample rank ceil((n+1)(1-alpha))/n', () => {
  const scores = Array.from({ length: 19 }, (_, i) => i + 1);
  // (19+1)*(1-0.1) = 18 => 18th smallest = 18
  assert.equal(conformalQuantile(scores, 0.1), 18);
  // alpha=0.05 => (20*0.95) = 19 => 19th smallest = 19
  assert.equal(conformalQuantile(scores, 0.05), 19);
});

test('laggedCorrelation identifies lead-lag direction accurately', () => {
  const x = Array.from({ length: 120 }, (_, i) => Math.sin(i * 0.4) + Math.cos(i * 0.17));
  const y = Array.from({ length: 120 }, (_, i) => (i >= 3 ? x[i - 3] * 1.5 : 0));
  const fwd = laggedCorrelation(x, y, 3);
  const rev = laggedCorrelation(y, x, 3);
  assert.ok(fwd > 0.95, `expected strong forward lag correlation, got ${fwd}`);
  assert.ok(Math.abs(rev) < fwd, `expected directional asymmetry, fwd=${fwd}, rev=${rev}`);
});

test('analyzeSeries keeps Adaptive Conformal coverage close to target on normal data', () => {
  const dataset = generateSyntheticDataset('normal', 260, 7);
  const result = analyzeSeries(dataset.series[0], { alpha: 0.1, aciGamma: 0.04, warmupCount: 20 });
  assert.ok(result.summary.empiricalCoverage >= 0.80, `coverage too low: ${result.summary.empiricalCoverage}`);
  assert.ok(result.summary.empiricalCoverage <= 0.98, `coverage too high: ${result.summary.empiricalCoverage}`);
  assert.ok(result.summary.anomalyCount <= 25, `too many false positives on normal series: ${result.summary.anomalyCount}`);
});

test('analyzeMultiSeries detects cascading failure and identifies db_queue_depth as root cause', () => {
  const dataset = generateSyntheticDataset('cascading_failure', 200, 123);
  const result = analyzeMultiSeries(dataset.series);
  assert.ok(result.causal.edges.length >= 2, 'should discover cross-metric causal edges');
  assert.equal(result.causal.nodes[0].name, 'db_queue_depth');
  assert.ok(result.causal.nodes[0].isRootCandidate, 'top node should be marked as root candidate');
  assert.ok(result.causal.propagationChains.length >= 1, 'should emit propagation chain');
  assert.match(result.causal.narrative, /db_queue_depth/);
});

test('runAblationBenchmark completes cleanly with strong ensemble F1 and high coverage', () => {
  const report = runAblationBenchmark();
  assert.equal(report.scenarioResults.length, 6);
  const ensemble = report.aggregateAblation.find((m) => m.detector === 'AetherSense Ensemble');
  assert.ok(ensemble, 'ensemble metrics missing');
  assert.ok(ensemble.f1 >= 0.6, `expected ensemble F1 >= 0.60, got ${ensemble.f1}`);
  assert.ok(report.meanCoverage >= 0.85, `expected mean coverage >= 0.85, got ${report.meanCoverage}`);
  assert.ok(report.rootCauseAccuracy >= 0.66, `expected root cause accuracy >= 0.66, got ${report.rootCauseAccuracy}`);
  assert.ok(report.meanRuntimeMs < 250, `expected fast browser runtime, got ${report.meanRuntimeMs}ms`);
});
