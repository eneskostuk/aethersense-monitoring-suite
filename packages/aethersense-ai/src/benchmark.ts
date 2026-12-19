import { analyzeMultiSeries, DEFAULT_ANALYSIS_CONFIG } from './ensemble.ts';
import { createSeededRandom, mean, roundTo, sampleGaussian } from './stats.ts';
import type {
  AnalysisConfig,
  BenchmarkReport,
  DetectorMetrics,
  FaultScenario,
  LabeledDataset,
  NamedSeries,
  ScenarioBenchmarkResult,
  TimeSeriesPoint,
} from './types.ts';

/**
 * Generates deterministic multi-metric microservice telemetry datasets
 * with ground-truth anomaly labels and causal root-cause propagation.
 */
export function generateSyntheticDataset(
  scenario: FaultScenario,
  length = 180,
  seed = 42,
  baseTimestamp = Date.UTC(2026, 11, 19, 9, 0, 0)
): LabeledDataset {
  const rng = createSeededRandom(seed);
  const stepMs = 10_000;
  const faultStart = Math.floor(length * 0.58);

  const dbQueue: number[] = [];
  const cpu: number[] = [];
  const latency: number[] = [];
  const errorRate: number[] = [];

  const dbLabels: boolean[] = new Array(length).fill(false);
  const cpuLabels: boolean[] = new Array(length).fill(false);
  const latLabels: boolean[] = new Array(length).fill(false);
  const errLabels: boolean[] = new Array(length).fill(false);

  for (let t = 0; t < length; t += 1) {
    const seasonal = Math.sin((2 * Math.PI * t) / 24);
    let db = 18 + 3.5 * seasonal + sampleGaussian(rng) * 1.3;
    let cp = 42 + 6.0 * seasonal + sampleGaussian(rng) * 1.8;
    let lt = 85 + 11.0 * seasonal + sampleGaussian(rng) * 3.0;
    let er = 0.6 + 0.15 * seasonal + sampleGaussian(rng) * 0.08;

    if (scenario === 'spike') {
      if (t === faultStart || t === faultStart + 1 || t === faultStart + 26) {
        db += 38;
        dbLabels[t] = true;
      }
      if (t === faultStart + 2 || t === faultStart + 3 || t === faultStart + 28) {
        lt += 95;
        latLabels[t] = true;
      }
      if (t === faultStart + 3 || t === faultStart + 29) {
        er += 4.2;
        errLabels[t] = true;
      }
    } else if (scenario === 'step_shift') {
      if (t >= faultStart) {
        db += 22;
        dbLabels[t] = true;
      }
      if (t >= faultStart + 2) {
        lt += 58;
        latLabels[t] = true;
      }
      if (t >= faultStart + 3) {
        er += 2.6;
        errLabels[t] = true;
      }
    } else if (scenario === 'drift') {
      if (t >= faultStart) {
        const ramp = (t - faultStart) * 0.9;
        cp += ramp;
        if (ramp > 7.5) cpuLabels[t] = true;
      }
      if (t >= faultStart + 2) {
        const ramp = (t - faultStart - 2) * 2.1;
        lt += ramp;
        if (ramp > 14) latLabels[t] = true;
      }
    } else if (scenario === 'oscillation') {
      if (t >= faultStart && t < faultStart + 42) {
        const wave = Math.sin(((t - faultStart) * Math.PI) / 2.5);
        cp += wave * 24;
        cpuLabels[t] = Math.abs(wave) > 0.6;
        if (t >= faultStart + 2) {
          lt += Math.sin(((t - faultStart - 2) * Math.PI) / 2.5) * 65;
          latLabels[t] = Math.abs(Math.sin(((t - faultStart - 2) * Math.PI) / 2.5)) > 0.6;
        }
      }
    } else if (scenario === 'cascading_failure') {
      // Realistic database saturation -> CPU thrash -> API latency -> 5xx error cascade
      if (t >= faultStart && t < faultStart + 32) {
        const intensity = Math.min(1, (t - faultStart + 1) / 4);
        db += 32 * intensity + Math.max(0, sampleGaussian(rng) * 3);
        dbLabels[t] = true;
      }
      if (t >= faultStart + 2 && t < faultStart + 35) {
        const intensity = Math.min(1, (t - faultStart - 1) / 4);
        cp += 28 * intensity + Math.max(0, sampleGaussian(rng) * 2.5);
        cpuLabels[t] = true;
      }
      if (t >= faultStart + 4 && t < faultStart + 37) {
        const intensity = Math.min(1, (t - faultStart - 3) / 3);
        lt += 125 * intensity + Math.max(0, sampleGaussian(rng) * 8);
        latLabels[t] = true;
      }
      if (t >= faultStart + 6 && t < faultStart + 38) {
        const intensity = Math.min(1, (t - faultStart - 5) / 3);
        er += 6.5 * intensity + Math.max(0, sampleGaussian(rng) * 0.4);
        errLabels[t] = true;
      }
    }

    dbQueue.push(Math.max(0, db));
    cpu.push(Math.min(100, Math.max(0, cp)));
    latency.push(Math.max(5, lt));
    errorRate.push(Math.max(0, er));
  }

  // Inject mild normal causal propagation across the whole series so lag links are realistic.
  for (let t = length - 1; t >= 4; t -= 1) {
    cpu[t] = Math.min(100, cpu[t] + 0.12 * (dbQueue[t - 2] - 18));
    latency[t] = Math.max(5, latency[t] + 0.65 * (cpu[t - 2] - 42));
    errorRate[t] = Math.max(0, errorRate[t] + 0.025 * (latency[t - 2] - 85));
  }

  const toSeries = (name: string, unit: string, vals: number[]): NamedSeries => ({
    name,
    unit,
    points: vals.map((v, idx): TimeSeriesPoint => ({
      timestamp: baseTimestamp + idx * stepMs,
      value: roundTo(v, 3),
    })),
  });

  const rootCauseMap: Record<FaultScenario, string | null> = {
    normal: null,
    spike: 'db_queue_depth',
    step_shift: 'db_queue_depth',
    drift: 'cpu_usage_pct',
    oscillation: 'cpu_usage_pct',
    cascading_failure: 'db_queue_depth',
  };

  const descMap: Record<FaultScenario, string> = {
    normal: 'Nominal seasonal microservice telemetry with zero injected faults.',
    spike: 'Transient multi-point spikes propagating db_queue -> api_latency -> error_rate.',
    step_shift: 'Persistent regime step shift starting at db_queue_depth.',
    drift: 'Gradual resource exhaustion drift originating in cpu_usage_pct.',
    oscillation: 'Control-loop instability oscillation radiating from cpu_usage_pct.',
    cascading_failure: '4-stage cascade: db_queue_depth (+0) -> cpu_usage_pct (+2) -> api_latency_ms (+4) -> error_rate_pct (+6).',
  };

  return {
    scenario,
    series: [
      toSeries('db_queue_depth', 'jobs', dbQueue),
      toSeries('cpu_usage_pct', '%', cpu),
      toSeries('api_latency_ms', 'ms', latency),
      toSeries('error_rate_pct', '%', errorRate),
    ],
    labelsBySeries: {
      db_queue_depth: dbLabels,
      cpu_usage_pct: cpuLabels,
      api_latency_ms: latLabels,
      error_rate_pct: errLabels,
    },
    groundTruthRootCause: rootCauseMap[scenario],
    faultStartIndex: faultStart,
    description: descMap[scenario],
  };
}

function computeBinaryMetrics(
  detector: string,
  preds: readonly boolean[],
  truths: readonly boolean[],
  delays: readonly number[],
  empiricalCoverage?: number
): DetectorMetrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (let i = 0; i < Math.min(preds.length, truths.length); i += 1) {
    if (preds[i] && truths[i]) tp += 1;
    else if (preds[i] && !truths[i]) fp += 1;
    else if (!preds[i] && truths[i]) fn += 1;
    else tn += 1;
  }
  const precision = tp + fp > 0 ? tp / (tp + fp) : truths.some(Boolean) ? 0 : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  return {
    detector,
    precision: roundTo(precision, 3),
    recall: roundTo(recall, 3),
    f1: roundTo(f1, 3),
    fpr: roundTo(fpr, 3),
    tp,
    fp,
    tn,
    fn,
    meanDetectionDelay: delays.length > 0 ? roundTo(mean(delays), 2) : null,
    ...(empiricalCoverage !== undefined ? { empiricalCoverage: roundTo(empiricalCoverage, 4) } : {}),
  };
}

function delayForRun(preds: readonly boolean[], truths: readonly boolean[]): number | null {
  const firstTruth = truths.indexOf(true);
  if (firstTruth < 0) return null;
  for (let i = firstTruth; i < preds.length; i += 1) {
    if (preds[i]) return i - firstTruth;
  }
  return null;
}

/**
 * Executes a full ablation benchmark comparing individual detectors
 * against the AetherSense Adaptive Conformal Ensemble across all fault scenarios.
 */
export function runAblationBenchmark(
  partialConfig?: Partial<AnalysisConfig>,
  scenarios: readonly FaultScenario[] = [
    'normal',
    'spike',
    'step_shift',
    'drift',
    'oscillation',
    'cascading_failure',
  ]
): BenchmarkReport {
  const cfg: AnalysisConfig = {
    ...DEFAULT_ANALYSIS_CONFIG,
    ...(partialConfig ?? {}),
    weights: {
      ...DEFAULT_ANALYSIS_CONFIG.weights,
      ...(partialConfig?.weights ?? {}),
    },
  };

  const scenarioResults: ScenarioBenchmarkResult[] = [];
  const aggPreds: Record<string, boolean[]> = {
    'Robust Z (MAD)': [],
    'CUSUM Change-Point': [],
    'Streaming Isolation': [],
    'Adaptive Conformal (ACI)': [],
    'AetherSense Ensemble': [],
  };
  const aggTruths: boolean[] = [];
  const aggDelays: Record<string, number[]> = {
    'Robust Z (MAD)': [],
    'CUSUM Change-Point': [],
    'Streaming Isolation': [],
    'Adaptive Conformal (ACI)': [],
    'AetherSense Ensemble': [],
  };

  for (let sIdx = 0; sIdx < scenarios.length; sIdx += 1) {
    const scenario = scenarios[sIdx];
    const dataset = generateSyntheticDataset(scenario, 180, 100 + sIdx * 17);
    const analysis = analyzeMultiSeries(dataset.series, cfg);

    const sPreds: Record<string, boolean[]> = {
      'Robust Z (MAD)': [],
      'CUSUM Change-Point': [],
      'Streaming Isolation': [],
      'Adaptive Conformal (ACI)': [],
      'AetherSense Ensemble': [],
    };
    const sTruths: boolean[] = [];
    const sDelays: Record<string, number[]> = {
      'Robust Z (MAD)': [],
      'CUSUM Change-Point': [],
      'Streaming Isolation': [],
      'Adaptive Conformal (ACI)': [],
      'AetherSense Ensemble': [],
    };

    for (const ser of analysis.series) {
      const truth = dataset.labelsBySeries[ser.name];
      // Evaluate strictly post-warmup to measure fair steady-state detection accuracy.
      const subTruth = truth.slice(cfg.warmupCount);
      const subPts = ser.points.slice(cfg.warmupCount);

      const pRZ = subPts.map((p) => p.scores.robustZ >= 0.65);
      const pCU = subPts.map((p) => p.scores.cusum >= 0.65);
      const pIS = subPts.map((p) => p.scores.isolation >= 0.62);
      const pAC = subPts.map((p) => p.scores.conformal >= 0.62);
      const pEN = subPts.map((p) => p.isAnomaly);

      const pairs: [string, boolean[]][] = [
        ['Robust Z (MAD)', pRZ],
        ['CUSUM Change-Point', pCU],
        ['Streaming Isolation', pIS],
        ['Adaptive Conformal (ACI)', pAC],
        ['AetherSense Ensemble', pEN],
      ];

      sTruths.push(...subTruth);
      aggTruths.push(...subTruth);

      for (const [name, predArr] of pairs) {
        sPreds[name].push(...predArr);
        aggPreds[name].push(...predArr);
        const d = delayForRun(predArr, subTruth);
        if (d !== null) {
          sDelays[name].push(d);
          aggDelays[name].push(d);
        }
      }
    }

    const empCov = mean(analysis.series.map((s) => s.summary.empiricalCoverage));
    const metrics = Object.keys(sPreds).map((name) =>
      computeBinaryMetrics(
        name,
        sPreds[name],
        sTruths,
        sDelays[name],
        name.includes('Conformal') || name.includes('Ensemble') ? empCov : undefined
      )
    );

    const predictedRoot =
      analysis.causal.nodes[0]?.isRootCandidate ? analysis.causal.nodes[0].name : null;

    scenarioResults.push({
      scenario,
      metrics,
      predictedRootCause: predictedRoot,
      groundTruthRootCause: dataset.groundTruthRootCause,
      rootCauseCorrect: predictedRoot === dataset.groundTruthRootCause,
      empiricalCoverage: roundTo(empCov, 4),
      targetCoverage: roundTo(1 - cfg.alpha, 4),
      runtimeMs: analysis.computedInMs,
    });
  }

  const meanCov = mean(scenarioResults.map((r) => r.empiricalCoverage));
  const aggregateAblation = Object.keys(aggPreds).map((name) =>
    computeBinaryMetrics(
      name,
      aggPreds[name],
      aggTruths,
      aggDelays[name],
      name.includes('Conformal') || name.includes('Ensemble') ? meanCov : undefined
    )
  );

  const rootCauseAccuracy =
    scenarioResults.filter((r) => r.rootCauseCorrect).length / Math.max(1, scenarioResults.length);

  return {
    generatedAt: new Date().toISOString(),
    alpha: cfg.alpha,
    scenarioResults,
    aggregateAblation,
    rootCauseAccuracy: roundTo(rootCauseAccuracy, 3),
    meanCoverage: roundTo(meanCov, 4),
    meanRuntimeMs: roundTo(mean(scenarioResults.map((r) => r.runtimeMs)), 2),
  };
}
