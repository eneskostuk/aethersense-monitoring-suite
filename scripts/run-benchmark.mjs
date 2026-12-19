import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAblationBenchmark } from '../packages/aethersense-ai/src/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const report = runAblationBenchmark();

console.info('========================================================================');
console.info('  AetherSense AI Ablation & Causal Root-Cause Benchmark Report');
console.info('  Author: Muhammet Enes Kostuk (2024502162), Fall 2026');
console.info('========================================================================\n');

console.info(`Generated At       : ${report.generatedAt}`);
console.info(`Nominal Coverage   : ${((1 - report.alpha) * 100).toFixed(1)}% (alpha=${report.alpha})`);
console.info(`Empirical Coverage : ${(report.meanCoverage * 100).toFixed(2)}%`);
console.info(`Root-Cause Accuracy: ${(report.rootCauseAccuracy * 100).toFixed(1)}%`);
console.info(`Mean Browser Time  : ${report.meanRuntimeMs.toFixed(2)} ms / 4-metric scenario\n`);

console.info('--- Aggregate Detector Ablation (6 Fault Scenarios, Post-Warmup) ---');
console.info(
  `${'Detector'.padEnd(26)} ${'Prec'.padStart(6)} ${'Rec'.padStart(6)} ${'F1'.padStart(6)} ${'FPR'.padStart(6)} ${'Delay'.padStart(7)} ${'Cov'.padStart(7)}`
);
console.info('-'.repeat(70));
for (const m of report.aggregateAblation) {
  const delay = m.meanDetectionDelay === null ? 'n/a' : `${m.meanDetectionDelay.toFixed(1)}t`;
  const cov = m.empiricalCoverage === undefined ? '-' : `${(m.empiricalCoverage * 100).toFixed(1)}%`;
  console.info(
    `${m.detector.padEnd(26)} ${m.precision.toFixed(3).padStart(6)} ${m.recall.toFixed(3).padStart(6)} ${m.f1.toFixed(3).padStart(6)} ${m.fpr.toFixed(3).padStart(6)} ${delay.padStart(7)} ${cov.padStart(7)}`
  );
}

console.info('\n--- Scenario Root-Cause & Coverage Breakdown ---');
for (const s of report.scenarioResults) {
  const ens = s.metrics.find((m) => m.detector === 'AetherSense Ensemble');
  const mark = s.rootCauseCorrect ? 'PASS' : 'MISS';
  console.info(
    `[${mark}] ${s.scenario.padEnd(18)} | F1=${(ens?.f1 ?? 0).toFixed(3)} | Cov=${(s.empiricalCoverage * 100).toFixed(1)}% | Root=${String(s.predictedRootCause).padEnd(16)} (truth: ${String(s.groundTruthRootCause)}) | ${s.runtimeMs.toFixed(1)}ms`
  );
}

const outPath = path.join(__dirname, '..', 'docs', 'benchmark-results.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.info(`\nSaved JSON benchmark report to ${outPath}`);
