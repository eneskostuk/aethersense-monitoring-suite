export interface AuthorMetadata {
  readonly name: string;
  readonly studentId: string;
  readonly term: string;
  readonly course: string;
  readonly institution: string;
  readonly badgeText: string;
}

export interface TimeSeriesPoint {
  readonly timestamp: number;
  readonly value: number;
}

export interface NamedSeries {
  readonly name: string;
  readonly unit?: string;
  readonly points: readonly TimeSeriesPoint[];
}

export type FaultScenario =
  | 'normal'
  | 'spike'
  | 'step_shift'
  | 'drift'
  | 'oscillation'
  | 'cascading_failure';

export interface DetectorWeights {
  readonly robustZ: number;
  readonly cusum: number;
  readonly isolation: number;
  readonly conformal: number;
}

export interface AnalysisConfig {
  /** Target miscoverage rate alpha (e.g., 0.05 => 95% nominal prediction interval). */
  readonly alpha: number;
  /** Adaptive Conformal Inference step size gamma (Gibbs & Candes, 2021). */
  readonly aciGamma: number;
  /** Sliding calibration window length for conformal nonconformity scores. */
  readonly calibrationWindow: number;
  /** Warmup sample count before anomaly alerts activate. */
  readonly warmupCount: number;
  /** Seasonal period in samples (0 disables seasonal bucket component). */
  readonly seasonPeriod: number;
  /** EWMA smoothing factor (0 < lambda <= 1). */
  readonly ewmaAlpha: number;
  /** Anomaly ensemble alert threshold in [0, 1]. */
  readonly anomalyThreshold: number;
  /** Maximum lag steps for cross-metric causal discovery. */
  readonly maxCausalLag: number;
  /** Minimum absolute net directional correlation to include a causal edge. */
  readonly causalMinCorrelation: number;
  /** Detector ensemble blend weights. */
  readonly weights: DetectorWeights;
}

export interface DecompositionStep {
  readonly expected: number;
  readonly trend: number;
  readonly seasonal: number;
  readonly residual: number;
}

export interface DetectorScores {
  readonly robustZ: number;
  readonly robustZRaw: number;
  readonly cusum: number;
  readonly cusumPos: number;
  readonly cusumNeg: number;
  readonly isChangePoint: boolean;
  readonly isolation: number;
  readonly conformal: number;
}

export interface ConformalInterval {
  readonly lower: number;
  readonly upper: number;
  readonly width: number;
  readonly effectiveAlpha: number;
  readonly covered: boolean;
  readonly nonconformity: number;
}

export type SeverityLevel = 'normal' | 'warning' | 'critical';

export interface PointAnalysis {
  readonly index: number;
  readonly timestamp: number;
  readonly value: number;
  readonly decomposition: DecompositionStep;
  readonly scores: DetectorScores;
  readonly conformal: ConformalInterval;
  readonly ensembleScore: number;
  readonly agreement: number;
  readonly isAnomaly: boolean;
  readonly severity: SeverityLevel;
  readonly explanation: string;
}

export interface SeriesSummary {
  readonly name: string;
  readonly unit?: string;
  readonly totalPoints: number;
  readonly anomalyCount: number;
  readonly criticalCount: number;
  readonly changePointCount: number;
  readonly empiricalCoverage: number;
  readonly targetCoverage: number;
  readonly coverageGap: number;
  readonly meanIntervalWidth: number;
  readonly maxEnsembleScore: number;
  readonly latestScore: number;
  readonly latestValue: number;
  readonly latestSeverity: SeverityLevel;
  readonly firstAnomalyIndex: number | null;
  readonly firstAnomalyTimestamp: number | null;
}

export interface SeriesAnalysisResult {
  readonly name: string;
  readonly unit?: string;
  readonly points: readonly PointAnalysis[];
  readonly summary: SeriesSummary;
}

export interface CausalEdge {
  readonly from: string;
  readonly to: string;
  readonly lagSteps: number;
  readonly correlation: number;
  readonly reverseCorrelation: number;
  readonly directionalGain: number;
  readonly strength: number;
  readonly sign: 'positive' | 'negative';
  readonly confidence: number;
}

export interface CausalNodeSummary {
  readonly name: string;
  readonly anomalyScore: number;
  readonly anomalyCount: number;
  readonly isRootCandidate: boolean;
  readonly rootCauseScore: number;
  readonly firstAnomalyIndex: number | null;
  readonly outDegree: number;
  readonly inDegree: number;
  readonly upstreamCount: number;
  readonly downstreamCount: number;
}

export interface CausalGraph {
  readonly nodes: readonly CausalNodeSummary[];
  readonly edges: readonly CausalEdge[];
  readonly rootCauseRanking: readonly string[];
  readonly propagationChains: readonly (readonly string[])[];
  readonly narrative: string;
}

export interface MultiSeriesAnalysisResult {
  readonly series: readonly SeriesAnalysisResult[];
  readonly causal: CausalGraph;
  readonly config: AnalysisConfig;
  readonly computedInMs: number;
  readonly author: AuthorMetadata;
  readonly headline: string;
}

export interface LabeledDataset {
  readonly scenario: FaultScenario;
  readonly series: readonly NamedSeries[];
  readonly labelsBySeries: Record<string, readonly boolean[]>;
  readonly groundTruthRootCause: string | null;
  readonly faultStartIndex: number;
  readonly description: string;
}

export interface DetectorMetrics {
  readonly detector: string;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly fpr: number;
  readonly tp: number;
  readonly fp: number;
  readonly tn: number;
  readonly fn: number;
  readonly meanDetectionDelay: number | null;
  readonly empiricalCoverage?: number;
}

export interface ScenarioBenchmarkResult {
  readonly scenario: FaultScenario;
  readonly metrics: readonly DetectorMetrics[];
  readonly predictedRootCause: string | null;
  readonly groundTruthRootCause: string | null;
  readonly rootCauseCorrect: boolean;
  readonly empiricalCoverage: number;
  readonly targetCoverage: number;
  readonly runtimeMs: number;
}

export interface BenchmarkReport {
  readonly generatedAt: string;
  readonly alpha: number;
  readonly scenarioResults: readonly ScenarioBenchmarkResult[];
  readonly aggregateAblation: readonly DetectorMetrics[];
  readonly rootCauseAccuracy: number;
  readonly meanCoverage: number;
  readonly meanRuntimeMs: number;
}
