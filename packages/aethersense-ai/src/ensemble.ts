import { AdaptiveConformalPredictor } from './conformal.ts';
import { discoverCausalGraph } from './causal.ts';
import { OnlineSeasonalDecomposer } from './decomposition.ts';
import {
  CusumChangePointDetector,
  RobustZDetector,
  StreamingIsolationDetector,
} from './detectors.ts';
import { clamp, mean, roundTo } from './stats.ts';
import type {
  AnalysisConfig,
  AuthorMetadata,
  MultiSeriesAnalysisResult,
  NamedSeries,
  PointAnalysis,
  SeriesAnalysisResult,
  SeverityLevel,
} from './types.ts';

export const AUTHOR_METADATA: AuthorMetadata = {
  name: 'Muhammet Enes Kostuk',
  studentId: '2024502162',
  term: 'Fall 2026',
  course: 'MIS 233.01 Advanced Web Development',
  institution: 'Bogazici University',
  badgeText: 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026',
};

export const DEFAULT_ANALYSIS_CONFIG: AnalysisConfig = {
  alpha: 0.05,
  aciGamma: 0.03,
  calibrationWindow: 80,
  warmupCount: 18,
  seasonPeriod: 24,
  ewmaAlpha: 0.16,
  anomalyThreshold: 0.62,
  maxCausalLag: 8,
  causalMinCorrelation: 0.28,
  weights: {
    robustZ: 0.3,
    cusum: 0.22,
    isolation: 0.22,
    conformal: 0.26,
  },
};

export function mergeConfig(partial?: Partial<AnalysisConfig>): AnalysisConfig {
  if (!partial) {
    return DEFAULT_ANALYSIS_CONFIG;
  }
  return {
    ...DEFAULT_ANALYSIS_CONFIG,
    ...partial,
    weights: {
      ...DEFAULT_ANALYSIS_CONFIG.weights,
      ...(partial.weights ?? {}),
    },
  };
}

function buildExplanation(
  value: number,
  expected: number,
  lower: number,
  upper: number,
  scores: {
    robustZ: number;
    robustZRaw: number;
    cusum: number;
    isChangePoint: boolean;
    isolation: number;
    conformal: number;
  },
  severity: SeverityLevel
): string {
  if (severity === 'normal') {
    return 'Within adaptive conformal prediction interval; detectors agree on nominal behavior.';
  }
  const direction = value >= expected ? 'above' : 'below';
  const drivers: string[] = [];
  if (scores.robustZ >= 0.55) {
    drivers.push(`Robust Z=${scores.robustZRaw.toFixed(2)}`);
  }
  if (scores.conformal >= 0.55) {
    drivers.push(`outside ACI band [${lower.toFixed(2)}, ${upper.toFixed(2)}]`);
  }
  if (scores.isolation >= 0.55) {
    drivers.push(`multivariate isolation=${(scores.isolation * 100).toFixed(0)}%`);
  }
  if (scores.isChangePoint) {
    drivers.push('CUSUM regime change-point triggered');
  } else if (scores.cusum >= 0.55) {
    drivers.push(`elevated CUSUM drift (${(scores.cusum * 100).toFixed(0)}%)`);
  }
  const driverText = drivers.length > 0 ? drivers.join(', ') : 'multi-detector consensus';
  return `${severity.toUpperCase()}: value ${value.toFixed(2)} is ${direction} expected ${expected.toFixed(2)} (${driverText}).`;
}

/**
 * Runs the full client-side AetherSense AI pipeline on a single time series.
 */
export function analyzeSeries(
  series: NamedSeries,
  partialConfig?: Partial<AnalysisConfig>
): SeriesAnalysisResult {
  const cfg = mergeConfig(partialConfig);
  const wSum =
    cfg.weights.robustZ + cfg.weights.cusum + cfg.weights.isolation + cfg.weights.conformal;
  const normW = wSum > 1e-9 ? wSum : 1;

  const decomposer = new OnlineSeasonalDecomposer(cfg.seasonPeriod, cfg.ewmaAlpha);
  const robustZ = new RobustZDetector(Math.max(32, cfg.calibrationWindow));
  const cusum = new CusumChangePointDetector(0.55, 4.1);
  const isolation = new StreamingIsolationDetector(Math.max(48, cfg.calibrationWindow));
  const conformal = new AdaptiveConformalPredictor(
    cfg.alpha,
    cfg.aciGamma,
    cfg.calibrationWindow
  );

  const points: PointAnalysis[] = [];
  let anomalyCount = 0;
  let criticalCount = 0;
  let changePointCount = 0;
  let firstAnomalyIndex: number | null = null;
  let firstAnomalyTimestamp: number | null = null;
  const widths: number[] = [];

  for (let i = 0; i < series.points.length; i += 1) {
    const pt = series.points[i];
    const isWarmup = i < cfg.warmupCount;

    // 1. Predict baseline BEFORE seeing y_t (zero lookahead leakage).
    const pred = decomposer.predict();
    const rawResidual = i === 0 ? 0 : pt.value - pred.expected;

    // 2. Score against robust residual distribution.
    const rz = robustZ.score(rawResidual);
    const stdResidual = rz.scale > 1e-9 ? rawResidual / rz.scale : 0;

    // 3. Adaptive Conformal Inference prediction interval.
    const aci = conformal.predictAndUpdate(pt.value, i === 0 ? pt.value : pred.expected, rz.scale, isWarmup);

    // 4. CUSUM change-point detector.
    const cs = isWarmup
      ? { score: 0, pos: 0, neg: 0, isChangePoint: false }
      : cusum.step(stdResidual);

    // 5. Multivariate streaming isolation score.
    const isoScore = isWarmup ? 0 : isolation.scoreAndUpdate(pt.value, rawResidual, rz.scale);

    // 6. Agreement-calibrated meta-ensemble score.
    const detectorVals = [rz.normalized, cs.score, isoScore, aci.score];
    const weightedAvg = isWarmup
      ? 0
      : (rz.normalized * cfg.weights.robustZ +
          cs.score * cfg.weights.cusum +
          isoScore * cfg.weights.isolation +
          aci.score * cfg.weights.conformal) /
        normW;

    const votes = detectorVals.filter((d) => d >= 0.52).length;
    const agreement = votes / detectorVals.length;
    // Slight agreement boost when >=3 detectors concur; dampens single-detector noise.
    const consensusMultiplier = isWarmup ? 0 : votes >= 3 ? 1.12 : votes === 0 ? 0.85 : 1.0;
    const ensembleScore = clamp(weightedAvg * consensusMultiplier, 0, 1);

    const isAnomaly = !isWarmup && (ensembleScore >= cfg.anomalyThreshold || (cs.isChangePoint && ensembleScore >= cfg.anomalyThreshold * 0.88));
    const severity: SeverityLevel = !isAnomaly
      ? 'normal'
      : ensembleScore >= Math.min(0.92, cfg.anomalyThreshold + 0.18)
        ? 'critical'
        : 'warning';

    if (isAnomaly) {
      anomalyCount += 1;
      if (firstAnomalyIndex === null) {
        firstAnomalyIndex = i;
        firstAnomalyTimestamp = pt.timestamp;
      }
      if (severity === 'critical') {
        criticalCount += 1;
      }
    }
    if (cs.isChangePoint) {
      changePointCount += 1;
    }
    if (!isWarmup) {
      widths.push(aci.interval.width);
    }

    // 7. Update baseline state AFTER scoring, damping confirmed anomalies to avoid masking.
    const decompStep = decomposer.update(pt.value, isAnomaly);
    robustZ.update(rawResidual, isAnomaly);

    const scores = {
      robustZ: roundTo(isWarmup ? 0 : rz.normalized, 3),
      robustZRaw: roundTo(isWarmup ? 0 : rz.rawZ, 3),
      cusum: roundTo(cs.score, 3),
      cusumPos: roundTo(cs.pos, 3),
      cusumNeg: roundTo(cs.neg, 3),
      isChangePoint: cs.isChangePoint,
      isolation: roundTo(isoScore, 3),
      conformal: roundTo(aci.score, 3),
    };

    const explanation = isWarmup
      ? `Warming up baseline (${i + 1}/${cfg.warmupCount}).`
      : buildExplanation(pt.value, i === 0 ? pt.value : pred.expected, aci.interval.lower, aci.interval.upper, scores, severity);

    points.push({
      index: i,
      timestamp: pt.timestamp,
      value: roundTo(pt.value, 4),
      decomposition: {
        expected: roundTo(i === 0 ? pt.value : pred.expected, 4),
        trend: roundTo(decompStep.trend, 4),
        seasonal: roundTo(decompStep.seasonal, 4),
        residual: roundTo(rawResidual, 4),
      },
      scores,
      conformal: {
        lower: roundTo(aci.interval.lower, 4),
        upper: roundTo(aci.interval.upper, 4),
        width: roundTo(aci.interval.width, 4),
        effectiveAlpha: roundTo(aci.interval.effectiveAlpha, 4),
        covered: aci.interval.covered,
        nonconformity: roundTo(aci.interval.nonconformity, 3),
      },
      ensembleScore: roundTo(ensembleScore, 3),
      agreement: roundTo(agreement, 2),
      isAnomaly,
      severity,
      explanation,
    });
  }

  const empiricalCoverage = roundTo(conformal.getEmpiricalCoverage(), 4);
  const targetCoverage = roundTo(1 - cfg.alpha, 4);
  const latest = points[points.length - 1];

  return {
    name: series.name,
    unit: series.unit,
    points,
    summary: {
      name: series.name,
      unit: series.unit,
      totalPoints: points.length,
      anomalyCount,
      criticalCount,
      changePointCount,
      empiricalCoverage,
      targetCoverage,
      coverageGap: roundTo(empiricalCoverage - targetCoverage, 4),
      meanIntervalWidth: roundTo(mean(widths), 4),
      maxEnsembleScore: roundTo(
        points.reduce((m, p) => Math.max(m, p.ensembleScore), 0),
        3
      ),
      latestScore: latest ? latest.ensembleScore : 0,
      latestValue: latest ? latest.value : 0,
      latestSeverity: latest ? latest.severity : 'normal',
      firstAnomalyIndex,
      firstAnomalyTimestamp,
    },
  };
}

/**
 * Runs AetherSense AI across multiple correlated metrics and builds
 * the cross-metric causal lag DAG and root-cause explanation.
 */
export function analyzeMultiSeries(
  seriesList: readonly NamedSeries[],
  partialConfig?: Partial<AnalysisConfig>
): MultiSeriesAnalysisResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const cfg = mergeConfig(partialConfig);
  const analyzed = seriesList.map((s) => analyzeSeries(s, cfg));
  const causal = discoverCausalGraph(analyzed, cfg.maxCausalLag, cfg.causalMinCorrelation);
  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const totalAnomalies = analyzed.reduce((acc, s) => acc + s.summary.anomalyCount, 0);
  const headline =
    totalAnomalies === 0
      ? `All ${analyzed.length} telemetry stream(s) nominal. Mean ACI coverage ${(
          mean(analyzed.map((s) => s.summary.empiricalCoverage)) * 100
        ).toFixed(1)}% (target ${((1 - cfg.alpha) * 100).toFixed(0)}%).`
      : `${totalAnomalies} anomalies flagged across ${analyzed.length} stream(s). ${causal.narrative}`;

  return {
    series: analyzed,
    causal,
    config: cfg,
    computedInMs: roundTo(end - start, 2),
    author: AUTHOR_METADATA,
    headline,
  };
}
