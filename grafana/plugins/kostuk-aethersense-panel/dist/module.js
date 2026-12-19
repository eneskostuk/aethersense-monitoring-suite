define(['react', '@grafana/data', '@grafana/ui', '@grafana/runtime'], function(React, grafanaData) {
  'use strict';
  function createAetherSenseCore() {
// --- stats.ts ---
/**
 * Numerically stable statistical primitives for client-side time-series AI.
 */
function clamp(value        , min        , max        )         {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}
function mean(values                   )         {
  if (values.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
  }
  return sum / values.length;
}
function variance(values                   , sampleMean         )         {
  if (values.length < 2) {
    return 0;
  }
  const mu = sampleMean ?? mean(values);
  let acc = 0;
  for (let i = 0; i < values.length; i += 1) {
    const diff = values[i] - mu;
    acc += diff * diff;
  }
  return acc / (values.length - 1);
}
function stdDev(values                   , sampleMean         )         {
  return Math.sqrt(Math.max(0, variance(values, sampleMean)));
}
function median(values                   )         {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Median Absolute Deviation scaled to match Gaussian standard deviation (1.4826 * MAD).
 */
function robustScale(values                   )                                              {
  if (values.length === 0) {
    return { med: 0, mad: 0, sigma: 1e-6 };
  }
  const med = median(values);
  const absDevs = values.map((v) => Math.abs(v - med));
  const mad = median(absDevs);
  const scaled = 1.4826 * mad;
  // Fall back to standard deviation if MAD collapses on sparse/stepped series.
  const sigma = scaled > 1e-9 ? scaled : Math.max(stdDev(values), 1e-6);
  return { med, mad, sigma };
}

/**
 * Finite-sample conformal quantile: ceil((n + 1) * (1 - alpha)) / n.
 * Preserves marginal coverage guarantee under exchangeability.
 */
function conformalQuantile(scores                   , alpha        )         {
  if (scores.length === 0) {
    return 1.96;
  }
  const clampedAlpha = clamp(alpha, 0.001, 0.99);
  const sorted = [...scores].sort((a, b) => a - b);
  const n = sorted.length;
  const rank = Math.ceil((n + 1) * (1 - clampedAlpha));
  const idx = clamp(rank - 1, 0, n - 1);
  return sorted[idx];
}
function sigmoid(x        )         {
  if (x >= 20) {
    return 1;
  }
  if (x <= -20) {
    return 0;
  }
  return 1 / (1 + Math.exp(-x));
}
function pearsonCorrelation(xs                   , ys                   )         {
  const n = Math.min(xs.length, ys.length);
  if (n < 4) {
    return 0;
  }
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const muX = sumX / n;
  const muY = sumY / n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - muX;
    const dy = ys[i] - muY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  if (denom < 1e-12) {
    return 0;
  }
  return clamp(cov / denom, -1, 1);
}

/**
 * Lagged correlation corr(source[t - lag], target[t]) for lag >= 0.
 */
function laggedCorrelation(
  source                   ,
  target                   ,
  lag        
)         {
  const n = Math.min(source.length, target.length);
  if (lag < 0 || n - lag < 8) {
    return 0;
  }
  const xs           = [];
  const ys           = [];
  for (let t = lag; t < n; t += 1) {
    xs.push(source[t - lag]);
    ys.push(target[t]);
  }
  return pearsonCorrelation(xs, ys);
}

/**
 * Approximate two-sided confidence [0, 1] for Pearson r via Fisher z-transform.
 */
function correlationConfidence(r        , n        )         {
  if (n <= 4) {
    return 0;
  }
  const safeR = clamp(Math.abs(r), 0, 0.9999);
  const fisherZ = 0.5 * Math.log((1 + safeR) / (1 - safeR));
  const zStat = fisherZ * Math.sqrt(Math.max(1, n - 3));
  // Smooth mapping of |z| to confidence using Gaussian tail approximation.
  const t = 1 / (1 + 0.2316419 * zStat);
  const poly =
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const pdf = Math.exp(-0.5 * zStat * zStat) / Math.sqrt(2 * Math.PI);
  const oneTail = clamp(pdf * poly, 0, 0.5);
  return clamp(1 - 2 * oneTail, 0, 1);
}
function roundTo(value        , digits = 3)         {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Deterministic PRNG (Mulberry32) so research benchmarks are 100% reproducible.
 */
function createSeededRandom(seed        )               {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function sampleGaussian(rng              )         {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\stats.ts

// --- decomposition.ts ---
/**
 * Lightweight Online Seasonal-Trend Decomposition (STL-lite).
 * Uses EWMA trend estimation plus phase-bucket seasonal smoothing so
 * it runs in O(1) time per incoming telemetry tick in the browser.
 */
class OnlineSeasonalDecomposer {
                   seasonPeriod        ;
                   ewmaAlpha        ;
                   seasonalAlpha        ;
                   seasonBuckets          ;
                   seasonCounts          ;
          trend = 0;
          initialized = false;
          stepCount = 0;

  constructor(seasonPeriod        , ewmaAlpha        , seasonalAlpha = 0.25) {
    this.seasonPeriod = Math.max(0, Math.floor(seasonPeriod));
    this.ewmaAlpha = Math.max(0.01, Math.min(0.9, ewmaAlpha));
    this.seasonalAlpha = Math.max(0.05, Math.min(0.8, seasonalAlpha));
    this.seasonBuckets = this.seasonPeriod > 1 ? new Array(this.seasonPeriod).fill(0) : [];
    this.seasonCounts = this.seasonPeriod > 1 ? new Array(this.seasonPeriod).fill(0) : [];
  }

  /**
   * Predicts the current expected value before observing y_t,
   * preventing anomaly leakage into the prediction baseline.
   */
         predict()                                                        {
    if (!this.initialized) {
      return { expected: 0, trend: 0, seasonal: 0 };
    }
    const seasonal = this.getSeasonalEstimate(this.stepCount);
    return {
      expected: this.trend + seasonal,
      trend: this.trend,
      seasonal,
    };
  }

  /**
   * Updates internal state after scoring y_t.
   * Passing dampUpdate=true reduces contamination from confirmed anomalies.
   */
         update(value        , dampUpdate = false)                    {
    if (!this.initialized) {
      this.trend = value;
      this.initialized = true;
      this.stepCount += 1;
      return {
        expected: value,
        trend: value,
        seasonal: 0,
        residual: 0,
      };
    }

    const bucket = this.seasonPeriod > 1 ? this.stepCount % this.seasonPeriod : -1;
    const seasonalBefore = this.getSeasonalEstimate(this.stepCount);
    const expected = this.trend + seasonalBefore;
    const residual = value - expected;

    const effectiveTrendAlpha = dampUpdate ? this.ewmaAlpha * 0.12 : this.ewmaAlpha;
    const effectiveSeasonAlpha = dampUpdate ? this.seasonalAlpha * 0.08 : this.seasonalAlpha;

    const deseasonalized = value - seasonalBefore;
    this.trend = effectiveTrendAlpha * deseasonalized + (1 - effectiveTrendAlpha) * this.trend;

    if (bucket >= 0) {
      const seasonalObs = value - this.trend;
      if (this.seasonCounts[bucket] === 0) {
        this.seasonBuckets[bucket] = seasonalObs;
      } else {
        this.seasonBuckets[bucket] =
          effectiveSeasonAlpha * seasonalObs +
          (1 - effectiveSeasonAlpha) * this.seasonBuckets[bucket];
      }
      this.seasonCounts[bucket] += 1;
    }

    this.stepCount += 1;
    return {
      expected,
      trend: this.trend,
      seasonal: seasonalBefore,
      residual,
    };
  }

          getSeasonalEstimate(index        )         {
    if (this.seasonPeriod <= 1) {
      return 0;
    }
    const bucket = index % this.seasonPeriod;
    return this.seasonCounts[bucket] >= 1 ? this.seasonBuckets[bucket] : 0;
  }
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\decomposition.ts

// --- detectors.ts ---
/**
 * Robust residual Z-score detector backed by sliding median & MAD.
 */
class RobustZDetector {
                   window           = [];
                   maxWindow        ;

  constructor(maxWindow = 64) {
    this.maxWindow = Math.max(12, maxWindow);
  }

         score(residual        )                                                      {
    if (this.window.length < 6) {
      return { rawZ: 0, normalized: 0, scale: Math.max(Math.abs(residual), 1e-6) };
    }
    const { med, sigma } = robustScale(this.window);
    const rawZ = Math.abs(residual - med) / sigma;
    // Map Z in [0, 6+] smoothly into [0, 1], with Z=3.0 around 0.65.
    const normalized = clamp(sigmoid((rawZ - 2.65) * 1.35), 0, 1);
    return { rawZ, normalized, scale: sigma };
  }

         update(residual        , damp = false)       {
    if (damp && this.window.length >= this.maxWindow / 2) {
      return;
    }
    this.window.push(residual);
    if (this.window.length > this.maxWindow) {
      this.window.shift();
    }
  }
}

/**
 * Two-sided CUSUM (Page-Hinkley style) change-point detector.
 * Sensitive to persistent step shifts and subtle regime drifts that
 * single-point spike detectors can miss.
 */
class CusumChangePointDetector {
          pos = 0;
          neg = 0;
                   slackK        ;
                   thresholdH        ;
          cooldown = 0;

  constructor(slackK = 0.55, thresholdH = 4.2) {
    this.slackK = slackK;
    this.thresholdH = thresholdH;
  }

         step(standardizedResidual        )   
                  
                
                
                           
    {
    const z = clamp(standardizedResidual, -8, 8);
    this.pos = Math.max(0, this.pos + z - this.slackK);
    this.neg = Math.max(0, this.neg - z - this.slackK);

    const maxStat = Math.max(this.pos, this.neg);
    let isChangePoint = false;
    if (this.cooldown > 0) {
      this.cooldown -= 1;
    }
    if (maxStat >= this.thresholdH && this.cooldown === 0) {
      isChangePoint = true;
      // Soft reset after firing so sustained shifts remain elevated without spamming triggers.
      this.pos *= 0.35;
      this.neg *= 0.35;
      this.cooldown = 6;
    }

    const score = clamp(maxStat / (this.thresholdH * 1.15), 0, 1);
    return {
      score,
      pos: this.pos,
      neg: this.neg,
      isChangePoint,
    };
  }
}

/**
 * Lightweight Streaming Isolation Scorer (Random-Cut / Half-Space Inspired).
 * Embeds each telemetry point into a 3D behavioral feature vector:
 *   [standardized residual, standardized delta, local volatility ratio]
 * and evaluates inverse local density against an adaptive rolling reference
 * reservoir using Chebyshev/L1 subspace distances across random projections.
 */
class StreamingIsolationDetector {
                   reservoir                             = [];
                   maxReservoir        ;
                   projections                            ;
          prevValue                = null;
                   recentValues           = [];

  constructor(maxReservoir = 96) {
    this.maxReservoir = Math.max(24, maxReservoir);
    // Fixed orthonormal-like projection basis for deterministic, fast browser scoring.
    this.projections = [
      [1.0, 0.0, 0.0],
      [0.0, 1.0, 0.0],
      [0.0, 0.0, 1.0],
      [0.707, 0.707, 0.0],
      [0.707, -0.707, 0.0],
      [0.577, 0.577, 0.577],
      [0.577, -0.577, 0.577],
    ];
  }

         scoreAndUpdate(value        , residual        , scale        )         {
    const safeScale = Math.max(scale, 1e-6);
    const delta = this.prevValue === null ? 0 : value - this.prevValue;
    this.prevValue = value;

    this.recentValues.push(value);
    if (this.recentValues.length > 10) {
      this.recentValues.shift();
    }
    const localVol =
      this.recentValues.length >= 4 ? stdDev(this.recentValues) / safeScale : 1.0;

    const feat                           = [
      clamp(residual / safeScale, -10, 10),
      clamp(delta / (safeScale * 1.4), -10, 10),
      clamp(localVol - 1.0, -5, 10),
    ];

    let score = 0;
    if (this.reservoir.length >= 12) {
      // Score via average normalized isolation depth across projections:
      // points outside the interquartile range in multiple subspaces get high scores.
      let extremeVotes = 0;
      let distanceSum = 0;
      for (let p = 0; p < this.projections.length; p += 1) {
        const proj = this.projections[p];
        const pointProj = feat[0] * proj[0] + feat[1] * proj[1] + feat[2] * proj[2];
        const refVals           = [];
        for (let i = 0; i < this.reservoir.length; i += 1) {
          const r = this.reservoir[i];
          refVals.push(r[0] * proj[0] + r[1] * proj[1] + r[2] * proj[2]);
        }
        const mu = mean(refVals);
        const sd = Math.max(stdDev(refVals, mu), 0.35);
        const z = Math.abs(pointProj - mu) / sd;
        distanceSum += Math.min(z, 6);
        if (z > 2.4) {
          extremeVotes += 1;
        }
      }
      const avgDist = distanceSum / this.projections.length;
      const voteFrac = extremeVotes / this.projections.length;
      // Isolation-style exponential scoring: 2^(-E[depth]/c) approximated smoothly.
      score = clamp(0.6 * sigmoid((avgDist - 2.1) * 1.45) + 0.4 * voteFrac, 0, 1);
    }

    // Add to reservoir conservatively so heavy anomalies do not immediately mask future anomalies.
    if (this.reservoir.length < 16 || score < 0.72) {
      this.reservoir.push(feat);
      if (this.reservoir.length > this.maxReservoir) {
        this.reservoir.shift();
      }
    }

    return score;
  }
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\detectors.ts

// --- conformal.ts ---
/**
 * Adaptive Conformal Inference (ACI) Predictor
 *
 * Implements an online distribution-free prediction interval inspired by
 * Gibbs & Candes (2021), "Adaptive Conformal Inference Under Distribution Shift":
 *
 *   1. Nonconformity score: s_t = |y_t - y_hat_t| / (sigma_t + eps)
 *   2. Prediction set:      [y_hat_t - q_t * sigma_t, y_hat_t + q_t * sigma_t]
 *      where q_t = ConformalQuantile(recentScores, effectiveAlpha_t)
 *   3. Adaptive update:     effectiveAlpha_{t+1} = clamp(
 *                             effectiveAlpha_t + gamma * (alpha - err_t),
 *                             0.005, 0.50
 *                           )
 *      where err_t = 1 if y_t falls outside the interval else 0.
 *
 * This yields interpretable, calibrated uncertainty bands with empirical
 * coverage converging to (1 - alpha) even under non-stationary telemetry.
 */
class AdaptiveConformalPredictor {
                   targetAlpha        ;
                   gamma        ;
                   windowSize        ;
          effectiveAlpha        ;
                   nonconformityWindow           = [];
          totalEvaluated = 0;
          totalCovered = 0;

  constructor(targetAlpha = 0.05, gamma = 0.025, windowSize = 80) {
    this.targetAlpha = clamp(targetAlpha, 0.01, 0.4);
    this.gamma = clamp(gamma, 0.001, 0.2);
    this.windowSize = Math.max(16, Math.floor(windowSize));
    this.effectiveAlpha = this.targetAlpha;
  }

         predictAndUpdate(
    value        ,
    expected        ,
    scale        ,
    isWarmup         
  )                                                 {
    const safeScale = Math.max(scale, 1e-6);
    const q =
      this.nonconformityWindow.length >= 10
        ? conformalQuantile(this.nonconformityWindow, this.effectiveAlpha)
        : 2.4;

    const halfWidth = q * safeScale;
    const lower = expected - halfWidth;
    const upper = expected + halfWidth;
    const nonconformity = Math.abs(value - expected) / safeScale;
    const covered = value >= lower && value <= upper;

    // Textbook inductive conformal p-value: fraction of calibration scores >= s_t.
    // Small p-value => statistically unusual relative to calibration distribution.
    const nCal = this.nonconformityWindow.length;
    let conformalScore = 0;
    if (!isWarmup && nCal >= 10) {
      let geCount = 1;
      for (let i = 0; i < nCal; i += 1) {
        if (this.nonconformityWindow[i] >= nonconformity) {
          geCount += 1;
        }
      }
      const pValue = geCount / (nCal + 1);
      // Combine conformal p-value surprise with ratio beyond prediction boundary.
      const boundaryRatio = q > 1e-6 ? nonconformity / q : 0;
      const surprise = clamp(1 - pValue / Math.max(this.targetAlpha * 3.0, 0.12), 0, 1);
      const ratioBoost = clamp(sigmoid((boundaryRatio - 0.92) * 3.4), 0, 1);
      conformalScore = clamp(0.55 * surprise + 0.45 * ratioBoost, 0, 1);
    }

    if (!isWarmup) {
      this.totalEvaluated += 1;
      if (covered) {
        this.totalCovered += 1;
      }
      const err = covered ? 0 : 1;
      this.effectiveAlpha = clamp(
        this.effectiveAlpha + this.gamma * (this.targetAlpha - err),
        0.005,
        0.45
      );
    }

    // Add winsorized nonconformity score; heavily dampen confirmed anomalies so
    // a sustained fault cannot poison the calibration distribution's upper tail.
    const isExtreme = nCal >= 16 && nonconformity > q * 1.45;
    if (!isExtreme || nCal < 16) {
      const storedScore = Math.min(nonconformity, Math.max(q * 1.6, 4.5));
      this.nonconformityWindow.push(storedScore);
      if (this.nonconformityWindow.length > this.windowSize) {
        this.nonconformityWindow.shift();
      }
    } else {
      // Gentle residual drift admission keeps ACI coverage responsive without blindness.
      this.nonconformityWindow.push(Math.min(nonconformity, Math.max(q * 1.25, 3.8)));
      if (this.nonconformityWindow.length > this.windowSize) {
        this.nonconformityWindow.shift();
      }
    }

    return {
      interval: {
        lower,
        upper,
        width: upper - lower,
        effectiveAlpha: this.effectiveAlpha,
        covered,
        nonconformity,
      },
      score: conformalScore,
    };
  }

         getEmpiricalCoverage()         {
    if (this.totalEvaluated === 0) {
      return 1 - this.targetAlpha;
    }
    return this.totalCovered / this.totalEvaluated;
  }
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\conformal.ts

// --- causal.ts ---
/**
 * Cross-Metric Granger-Style Lagged Causal Discovery & Root-Cause DAG.
 *
 * For every ordered pair of metrics (X, Y), evaluates lagged correlation on
 * their standardized anomaly residual streams over lags l in [1..maxLag]:
 *
 *   directionalGain(X -> Y, l) = |corr(X_{t-l}, Y_t)| - |corr(Y_{t-l}, X_t)|
 *
 * Requiring positive directional gain filters out symmetric confounding
 * and identifies true lead-lag propagation edges. Root-cause candidates
 * are ranked by combining local anomaly severity, temporal precedence
 * (earlier onset), and weighted downstream propagation influence.
 */
function discoverCausalGraph(
  seriesResults                                 ,
  maxLag = 8,
  minCorrelation = 0.28
)              {
  const count = seriesResults.length;
  if (count === 0) {
    return {
      nodes: [],
      edges: [],
      rootCauseRanking: [],
      propagationChains: [],
      narrative: 'No telemetry series available for causal analysis.',
    };
  }

  // Use seasonal-trend residuals (absolute energy mixed with signed residual)
  // so both positive spikes and inverse relationships can be detected.
  const signals = seriesResults.map((s) => s.points.map((p) => p.decomposition.residual));
  const rawValues = seriesResults.map((s) => s.points.map((p) => p.value));

  const edges               = [];
  const safeMaxLag = Math.max(1, Math.min(20, Math.floor(maxLag)));

  for (let i = 0; i < count; i += 1) {
    for (let j = 0; j < count; j += 1) {
      if (i === j) {
        continue;
      }
      let bestLag = 1;
      let bestScore = -1;
      let bestCorr = 0;
      let bestRev = 0;
      let bestGain = 0;

      for (let lag = 1; lag <= safeMaxLag; lag += 1) {
        const fwdRes = laggedCorrelation(signals[i], signals[j], lag);
        const revRes = laggedCorrelation(signals[j], signals[i], lag);
        const fwdRaw = laggedCorrelation(rawValues[i], rawValues[j], lag);
        const revRaw = laggedCorrelation(rawValues[j], rawValues[i], lag);

        // Blend residual-space and raw-space lagged correlations for robustness to shifts.
        const fwd = Math.abs(fwdRes) >= Math.abs(fwdRaw) ? fwdRes : fwdRaw;
        const rev = Math.abs(fwdRes) >= Math.abs(fwdRaw) ? revRes : revRaw;
        const gain = Math.abs(fwd) - Math.abs(rev);
        const score = Math.abs(fwd) * 0.65 + Math.max(0, gain) * 0.35;

        if (score > bestScore) {
          bestScore = score;
          bestLag = lag;
          bestCorr = fwd;
          bestRev = rev;
          bestGain = gain;
        }
      }

      const absCorr = Math.abs(bestCorr);
      const nEff = Math.min(signals[i].length, signals[j].length) - bestLag;
      const conf = correlationConfidence(bestCorr, nEff);

      if (absCorr >= minCorrelation && bestGain > 0.03) {
        edges.push({
          from: seriesResults[i].name,
          to: seriesResults[j].name,
          lagSteps: bestLag,
          correlation: roundTo(bestCorr, 3),
          reverseCorrelation: roundTo(bestRev, 3),
          directionalGain: roundTo(bestGain, 3),
          strength: roundTo(clamp(absCorr * 0.7 + bestGain * 0.6, 0, 1), 3),
          sign: bestCorr >= 0 ? 'positive' : 'negative',
          confidence: roundTo(conf, 3),
        });
      }
    }
  }

  // Sort edges strongest-first and prune bidirectional duplicates if any slipped through.
  edges.sort((a, b) => b.strength - a.strength);
  const keptEdges               = [];
  const seenPairs = new Set        ();
  for (const edge of edges) {
    const revKey = `${edge.to}=>${edge.from}`;
    if (seenPairs.has(revKey)) {
      continue;
    }
    seenPairs.add(`${edge.from}=>${edge.to}`);
    keptEdges.push(edge);
  }

  const outMap = new Map                      ();
  const inMap = new Map                      ();
  for (const s of seriesResults) {
    outMap.set(s.name, []);
    inMap.set(s.name, []);
  }
  for (const edge of keptEdges) {
    outMap.get(edge.from)?.push(edge);
    inMap.get(edge.to)?.push(edge);
  }

  // Determine robust onset index per metric using anomaly clusters (reduces single-noise-spike hijacking).
  const robustOnsets = new Map                       ();
  const incidentActiveMap = new Map                 ();
  for (const s of seriesResults) {
    const anomPts = s.points.filter((p) => p.isAnomaly);
    const strongPts = anomPts.filter((p) => p.severity === 'critical' || p.ensembleScore >= 0.72);
    const hasIncident = anomPts.length >= 2 || strongPts.length >= 1;
    incidentActiveMap.set(s.name, hasIncident);

    let onset                = null;
    if (hasIncident) {
      // Prefer the earliest point belonging to a cluster of >=2 anomalies within 8 steps, or a critical spike.
      for (let k = 0; k < anomPts.length; k += 1) {
        const curr = anomPts[k];
        const next = anomPts[k + 1];
        const inCluster = next && next.index - curr.index <= 8;
        if (inCluster || curr.severity === 'critical') {
          onset = curr.index;
          break;
        }
      }
      if (onset === null && anomPts.length > 0) {
        onset = anomPts[0].index;
      }
    }
    robustOnsets.set(s.name, onset);
  }

  // Compute earliest incident onset across actively anomalous metrics.
  const onsetIndices = [...robustOnsets.values()].filter((v)              => v !== null);
  const minOnset = onsetIndices.length > 0 ? Math.min(...onsetIndices) : 0;
  const maxOnset = onsetIndices.length > 0 ? Math.max(...onsetIndices) : 1;
  const onsetSpan = Math.max(1, maxOnset - minOnset);

  const countReachable = (start        , adjacency                           , dir              ) => {
    const visited = new Set        ([start]);
    const queue = [start];
    while (queue.length > 0) {
      const curr = queue.shift()          ;
      const list = adjacency.get(curr) ?? [];
      for (const e of list) {
        const next = dir === 'out' ? e.to : e.from;
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return visited.size - 1;
  };

  const nodes                      = seriesResults.map((s) => {
    const outs = outMap.get(s.name) ?? [];
    const ins = inMap.get(s.name) ?? [];
    const outWeight = outs.reduce((acc, e) => acc + e.strength, 0);
    const inWeight = ins.reduce((acc, e) => acc + e.strength, 0);
    const anomalyLevel = clamp(
      s.summary.maxEnsembleScore * 0.5 + Math.min(1, s.summary.anomalyCount / 12) * 0.5,
      0,
      1
    );

    const hasIncident = incidentActiveMap.get(s.name) === true;
    const robustOnset = robustOnsets.get(s.name) ?? null;
    const precedenceBonus =
      hasIncident && robustOnset !== null
        ? clamp(1 - (robustOnset - minOnset) / onsetSpan, 0, 1)
        : 0;

    // Higher score if metric anomalies are sustained, started earlier, and propagate outward more than inward.
    const propagationScore = clamp((outWeight - inWeight * 0.6) / 2.0 + 0.35, 0, 1);
    const rootCauseScore = hasIncident
      ? clamp(anomalyLevel * 0.25 + precedenceBonus * 0.38 + propagationScore * 0.37, 0, 1)
      : clamp(propagationScore * 0.22, 0, 1);

    return {
      name: s.name,
      anomalyScore: roundTo(s.summary.maxEnsembleScore, 3),
      anomalyCount: s.summary.anomalyCount,
      isRootCandidate: false,
      rootCauseScore: roundTo(rootCauseScore, 3),
      firstAnomalyIndex: robustOnset,
      outDegree: outs.length,
      inDegree: ins.length,
      upstreamCount: countReachable(s.name, inMap, 'in'),
      downstreamCount: countReachable(s.name, outMap, 'out'),
    };
  });

  nodes.sort((a, b) => b.rootCauseScore - a.rootCauseScore);
  // Suppress spurious root-cause declaration on nominal systems: rank incident-active nodes first.
  const rankedIncidentNodes = nodes.filter(
    (n) => incidentActiveMap.get(n.name) === true && n.anomalyCount >= 2
  );
  const topRootNode = rankedIncidentNodes[0];
  const hasRealRoot = topRootNode !== undefined;
  const topRoot = hasRealRoot ? topRootNode.name : null;

  const finalNodes = nodes.map((n) => ({
    ...n,
    isRootCandidate: hasRealRoot && n.name === topRoot,
  }));

  // Ensure nodes array itself stays sorted by rootCauseScore descending.
  finalNodes.sort((a, b) => b.rootCauseScore - a.rootCauseScore);

  // Build readable propagation chains starting from top root candidates.
  const propagationChains             = [];
  const roots = finalNodes.filter((n) => n.outDegree > 0).slice(0, 2);
  for (const r of roots) {
    const chain = [r.name];
    const used = new Set        ([r.name]);
    let current = r.name;
    for (let depth = 0; depth < 4; depth += 1) {
      const nextEdge = (outMap.get(current) ?? [])
        .filter((e) => !used.has(e.to))
        .sort((a, b) => b.strength - a.strength)[0];
      if (!nextEdge) {
        break;
      }
      chain.push(nextEdge.to);
      used.add(nextEdge.to);
      current = nextEdge.to;
    }
    if (chain.length >= 2) {
      propagationChains.push(chain);
    }
  }

  let narrative        ;
  if (!topRoot) {
    narrative =
      keptEdges.length > 0
        ? `System stable. Discovered ${keptEdges.length} baseline lag dependency link(s), led by ${keptEdges[0].from} -> ${keptEdges[0].to} (lag ${keptEdges[0].lagSteps}, r=${keptEdges[0].correlation}).`
        : 'System stable. No statistically significant anomalies or directional lag cascades detected.';
  } else {
    const primaryChain = propagationChains[0];
    const chainText = primaryChain
      ? ` Propagation path: ${primaryChain.join(' -> ')}.`
      : '';
    narrative = `Probable root cause: ${topRoot} (score ${finalNodes[0].rootCauseScore.toFixed(2)}, ${finalNodes[0].anomalyCount} anomalies, ${finalNodes[0].downstreamCount} downstream metric(s)).${chainText}`;
  }

  return {
    nodes: finalNodes,
    edges: keptEdges,
    rootCauseRanking: finalNodes.map((n) => n.name),
    propagationChains,
    narrative,
  };
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\causal.ts

// --- ensemble.ts ---
const AUTHOR_METADATA                 = {
  name: 'Muhammet Enes Kostuk',
  studentId: '2024502162',
  term: 'Fall 2026',
  course: 'MIS 233.01 Advanced Web Development',
  institution: 'Bogazici University',
  badgeText: 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026',
};
const DEFAULT_ANALYSIS_CONFIG                 = {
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
function mergeConfig(partial                          )                 {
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
  value        ,
  expected        ,
  lower        ,
  upper        ,
  scores   
                    
                       
                  
                           
                      
                      
   ,
  severity               
)         {
  if (severity === 'normal') {
    return 'Within adaptive conformal prediction interval; detectors agree on nominal behavior.';
  }
  const direction = value >= expected ? 'above' : 'below';
  const drivers           = [];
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
function analyzeSeries(
  series             ,
  partialConfig                          
)                       {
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

  const points                  = [];
  let anomalyCount = 0;
  let criticalCount = 0;
  let changePointCount = 0;
  let firstAnomalyIndex                = null;
  let firstAnomalyTimestamp                = null;
  const widths           = [];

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
    const severity                = !isAnomaly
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
function analyzeMultiSeries(
  seriesList                        ,
  partialConfig                          
)                            {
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


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\ensemble.ts

// --- benchmark.ts ---
/**
 * Generates deterministic multi-metric microservice telemetry datasets
 * with ground-truth anomaly labels and causal root-cause propagation.
 */
function generateSyntheticDataset(
  scenario               ,
  length = 180,
  seed = 42,
  baseTimestamp = Date.UTC(2026, 11, 19, 9, 0, 0)
)                 {
  const rng = createSeededRandom(seed);
  const stepMs = 10_000;
  const faultStart = Math.floor(length * 0.58);

  const dbQueue           = [];
  const cpu           = [];
  const latency           = [];
  const errorRate           = [];

  const dbLabels            = new Array(length).fill(false);
  const cpuLabels            = new Array(length).fill(false);
  const latLabels            = new Array(length).fill(false);
  const errLabels            = new Array(length).fill(false);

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

  const toSeries = (name        , unit        , vals          )              => ({
    name,
    unit,
    points: vals.map((v, idx)                  => ({
      timestamp: baseTimestamp + idx * stepMs,
      value: roundTo(v, 3),
    })),
  });

  const rootCauseMap                                       = {
    normal: null,
    spike: 'db_queue_depth',
    step_shift: 'db_queue_depth',
    drift: 'cpu_usage_pct',
    oscillation: 'cpu_usage_pct',
    cascading_failure: 'db_queue_depth',
  };

  const descMap                                = {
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
  detector        ,
  preds                    ,
  truths                    ,
  delays                   ,
  empiricalCoverage         
)                  {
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

function delayForRun(preds                    , truths                    )                {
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
function runAblationBenchmark(
  partialConfig                          ,
  scenarios                           = [
    'normal',
    'spike',
    'step_shift',
    'drift',
    'oscillation',
    'cascading_failure',
  ]
)                  {
  const cfg                 = {
    ...DEFAULT_ANALYSIS_CONFIG,
    ...(partialConfig ?? {}),
    weights: {
      ...DEFAULT_ANALYSIS_CONFIG.weights,
      ...(partialConfig?.weights ?? {}),
    },
  };

  const scenarioResults                            = [];
  const aggPreds                            = {
    'Robust Z (MAD)': [],
    'CUSUM Change-Point': [],
    'Streaming Isolation': [],
    'Adaptive Conformal (ACI)': [],
    'AetherSense Ensemble': [],
  };
  const aggTruths            = [];
  const aggDelays                           = {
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

    const sPreds                            = {
      'Robust Z (MAD)': [],
      'CUSUM Change-Point': [],
      'Streaming Isolation': [],
      'Adaptive Conformal (ACI)': [],
      'AetherSense Ensemble': [],
    };
    const sTruths            = [];
    const sDelays                           = {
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

      const pairs                        = [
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


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\packages\aethersense-ai\src\benchmark.ts
  return {
    AUTHOR_METADATA,
    DEFAULT_ANALYSIS_CONFIG,
    mergeConfig,
    analyzeSeries,
    analyzeMultiSeries,
    discoverCausalGraph,
    generateSyntheticDataset,
    runAblationBenchmark,
    robustScale,
    conformalQuantile,
    laggedCorrelation,
    OnlineSeasonalDecomposer,
    RobustZDetector,
    CusumChangePointDetector,
    StreamingIsolationDetector,
    AdaptiveConformalPredictor,
  };
}
  const __aiCore = createAetherSenseCore();
  /* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense AI Anomaly & Adaptive Conformal Telemetry Panel
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

                                          
                      
                                                    
                
                           
                             
                        
                            
                           
                
                       
                    
 

const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';
function readFieldArray(field     )        {
  if (!field || !field.values) return [];
  if (Array.isArray(field.values)) return field.values;
  if (typeof field.values.toArray === 'function') return field.values.toArray();
  if (typeof field.values.length === 'number' && typeof field.values.get === 'function') {
    const out        = [];
    for (let i = 0; i < field.values.length; i += 1) out.push(field.values.get(i));
    return out;
  }
  return [];
}
function extractNamedSeriesFromFrames(data     , aiCore     )        {
  const frames = data?.series || [];
  const extracted        = [];

  for (const frame of frames) {
    const fields = frame.fields || [];
    const timeField = fields.find((f     ) => f.type === 'time' || String(f.name).toLowerCase() === 'time' || String(f.name).toLowerCase() === 'timestamp');
    const numericFields = fields.filter((f     ) => f.type === 'number');
    if (numericFields.length === 0) continue;

    const times = timeField ? readFieldArray(timeField) : [];
    for (const nf of numericFields) {
      const vals = readFieldArray(nf);
      const pts        = [];
      for (let i = 0; i < vals.length; i += 1) {
        const v = Number(vals[i]);
        if (!Number.isFinite(v)) continue;
        const ts = Number(times[i] ?? Date.now() - (vals.length - i) * 10000);
        pts.push({ timestamp: ts, value: v });
      }
      if (pts.length >= 6) {
        extracted.push({
          name: numericFields.length === 1 && frame.name ? frame.name : nf.name || frame.name || 'metric',
          unit: nf.config?.unit || '',
          points: pts,
        });
      }
    }
  }

  if (extracted.length === 0) {
    return aiCore.generateSyntheticDataset('cascading_failure', 140, 42).series;
  }
  return extracted;
}

function downloadFile(filename        , content        , mime        )       {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function createAetherSensePanelComponent(React     , aiCore     ) {
  return function AetherSensePanel(props     ) {
    const { data, width = 760, height = 420, options = {} } = props;
    const accent = options.accentColor || '#38bdf8';
    const initialMode = options.displayMode || 'telemetry';
    const alpha = Number(options.alpha ?? 0.05);
    const threshold = Number(options.anomalyThreshold ?? 0.62);
    const showBand = options.showConformalBand !== false;
    const showBaseline = options.showBaseline !== false;
    const showChangePoints = options.showChangePoints !== false;
    const enableWs = options.enableWebSocket === true;
    const wsUrl = options.wsUrl || 'ws://localhost:8091/ws';
    const badgeText = options.badgeText || AUTHOR_BADGE;

    const [mode, setMode] = React.useState(initialMode);
    const [selectedSeriesIdx, setSelectedSeriesIdx] = React.useState(0);
    const [hoverIdx, setHoverIdx] = React.useState(null                 );
    const [selectedPointIdx, setSelectedPointIdx] = React.useState(null                 );
    const [wsStatus, setWsStatus] = React.useState('idle');
    const [wsRecords, setWsRecords] = React.useState([]         );
    const wsRef = React.useRef(null       );

    React.useEffect(() => {
      setMode(initialMode);
    }, [initialMode]);

    React.useEffect(() => {
      if (!enableWs || typeof WebSocket === 'undefined') {
        setWsStatus('off');
        return undefined;
      }
      let active = true;
      setWsStatus('connecting');
      let socket     ;
      try {
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;
        socket.onopen = () => {
          if (active) setWsStatus('live');
        };
        socket.onmessage = (evt     ) => {
          if (!active) return;
          try {
            const msg = JSON.parse(String(evt.data));
            if (msg.type === 'snapshot' && Array.isArray(msg.records)) {
              setWsRecords(msg.records.slice(-140));
            } else if (msg.type === 'telemetry' && msg.record) {
              setWsRecords((prev       ) => [...prev.slice(-139), msg.record]);
            }
          } catch {
            // ignore
          }
        };
        socket.onerror = () => {
          if (active) setWsStatus('fallback');
        };
        socket.onclose = () => {
          if (active) setWsStatus((s        ) => (s === 'live' ? 'reconnecting' : 'fallback'));
        };
      } catch {
        setWsStatus('fallback');
      }
      return () => {
        active = false;
        if (socket && socket.readyState <= 1) socket.close();
      };
    }, [enableWs, wsUrl]);

    const rawSeries = React.useMemo(() => {
      if (enableWs && wsRecords.length >= 16) {
        const keys = Object.keys(wsRecords[0].metrics || {});
        return keys.map((k) => ({
          name: k,
          unit: k.includes('pct') ? '%' : k.includes('ms') ? 'ms' : 'jobs',
          points: wsRecords.map((r     ) => ({
            timestamp: r.timestamp,
            value: Number(r.metrics[k] ?? 0),
          })),
        }));
      }
      return extractNamedSeriesFromFrames(data, aiCore);
    }, [data, enableWs, wsRecords]);

    const analysis = React.useMemo(() => {
      return aiCore.analyzeMultiSeries(rawSeries, {
        alpha: Math.max(0.01, Math.min(0.3, alpha)),
        anomalyThreshold: Math.max(0.3, Math.min(0.95, threshold)),
      });
    }, [rawSeries, alpha, threshold]);

    const safeIdx = Math.min(selectedSeriesIdx, Math.max(0, analysis.series.length - 1));
    const current = analysis.series[safeIdx];
    const pts = current ? current.points : [];

    const injectScenario = (scenario        ) => {
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify({ type: 'inject', scenario, duration: 30 }));
      }
    };

    const exportAnomaliesJson = () => {
      const payload = {
        author: badgeText,
        generatedAt: new Date().toISOString(),
        headline: analysis.headline,
        causal: analysis.causal,
        seriesSummary: analysis.series.map((s     ) => s.summary),
        anomalies: current
          ? current.points.filter((p     ) => p.isAnomaly)
          : [],
      };
      downloadFile('aethersense-ai-report.json', JSON.stringify(payload, null, 2), 'application/json');
    };

    const exportAnomaliesCsv = () => {
      if (!current) return;
      const head = 'timestamp,value,expected,aci_lower,aci_upper,ensemble_score,robust_z,cusum,isolation,conformal,severity';
      const rows = current.points.map((p     ) =>
        [
          new Date(p.timestamp).toISOString(),
          p.value,
          p.decomposition.expected,
          p.conformal.lower,
          p.conformal.upper,
          p.ensembleScore,
          p.scores.robustZ,
          p.scores.cusum,
          p.scores.isolation,
          p.scores.conformal,
          p.severity,
        ].join(',')
      );
      downloadFile(`aethersense-${current.name}.csv`, [head, ...rows].join('\n'), 'text/csv');
    };

    const padL = 52;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const chartW = Math.max(260, width - 32);
    const headerH = options.compactMode ? 90 : 126;
    const footerH = 42;
    const chartH = Math.max(150, height - headerH - footerH - (selectedPointIdx !== null ? 74 : 0));
    const plotW = Math.max(120, chartW - padL - padR);
    const plotH = Math.max(80, chartH - padT - padB);

    let yMin = 0;
    let yMax = 1;
    if (pts.length > 0) {
      if (mode === 'scores') {
        yMin = 0;
        yMax = 1;
      } else if (mode === 'residuals') {
        const resVals = pts.map((p     ) => p.decomposition.residual);
        const absMax = Math.max(1, ...resVals.map((v        ) => Math.abs(v))) * 1.15;
        yMin = -absMax;
        yMax = absMax;
      } else {
        const allY           = [];
        for (const p of pts) {
          allY.push(p.value, p.decomposition.expected);
          if (showBand) allY.push(p.conformal.lower, p.conformal.upper);
        }
        const lo = Math.min(...allY);
        const hi = Math.max(...allY);
        const pad = Math.max(0.5, (hi - lo) * 0.12);
        yMin = lo - pad;
        yMax = hi + pad;
      }
    }

    const xOf = (i        ) => padL + (pts.length <= 1 ? 0 : (i / (pts.length - 1)) * plotW);
    const yOf = (v        ) => padT + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

    const linePath = (arr          ) =>
      arr
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`)
        .join(' ');

    const bandPath =
      showBand && mode === 'telemetry' && pts.length > 1
        ? [
            ...pts.map((p     , i        ) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.conformal.upper).toFixed(1)}`),
            ...[...pts].reverse().map((p     , ri        ) => {
              const i = pts.length - 1 - ri;
              return `L ${xOf(i).toFixed(1)} ${yOf(p.conformal.lower).toFixed(1)}`;
            }),
            'Z',
          ].join(' ')
        : '';

    const activeIdx = hoverIdx !== null ? hoverIdx : selectedPointIdx;
    const activePt = activeIdx !== null && pts[activeIdx] ? pts[activeIdx] : null;
    const rootNode = analysis.causal.nodes[0];

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
    const statusColor =
      wsStatus === 'live' ? '#10b981' : wsStatus === 'connecting' ? '#f59e0b' : '#64748b';

    const onSvgMove = (e     ) => {
      if (pts.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left - padL;
      const frac = Math.max(0, Math.min(1, relX / Math.max(1, plotW)));
      setHoverIdx(Math.round(frac * (pts.length - 1)));
    };

    const onSvgClick = () => {
      if (hoverIdx !== null) {
        setSelectedPointIdx((prev               ) => (prev === hoverIdx ? null : hoverIdx));
      }
    };

    const chipBtn = (label        , isActive         , onClick            , color = accent) =>
      React.createElement(
        'button',
        {
          onClick,
          style: {
            background: isActive ? `${color}28` : 'rgba(30,41,59,0.85)',
            color: isActive ? '#f8fafc' : '#94a3b8',
            border: `1px solid ${isActive ? color : 'rgba(71,85,105,0.55)'}`,
            borderRadius: 6,
            padding: '3px 8px',
            fontSize: 11,
            fontWeight: isActive ? 600 : 500,
            cursor: 'pointer',
          },
        },
        label
      );

    const kpiCard = (title        , value        , sub        , color        ) =>
      React.createElement(
        'div',
        {
          style: {
            background: 'rgba(15,23,42,0.8)',
            border: '1px solid rgba(51,65,85,0.65)',
            borderRadius: 7,
            padding: '5px 9px',
            minWidth: 108,
            flex: '1 1 110px',
          },
        },
        React.createElement('div', { style: { fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.4 } }, title),
        React.createElement('div', { style: { fontSize: 15, fontWeight: 700, color, lineHeight: 1.25 } }, value),
        React.createElement('div', { style: { fontSize: 10, color: '#64748b' } }, sub)
      );

    return React.createElement(
      'div',
      {
        style: {
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #0b1120 0%, #0f172a 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 12,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          overflow: 'hidden',
          borderRadius: 8,
        },
      },
      // Top Header & Controls
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          React.createElement(
            'span',
            { style: { fontSize: 13, fontWeight: 700, color: '#f8fafc', letterSpacing: 0.2 } },
            'AetherSense AI Telemetry'
          ),
          enableWs
            ? React.createElement(
                'span',
                {
                  style: {
                    fontSize: 10,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: `${statusColor}22`,
                    border: `1px solid ${statusColor}66`,
                    color: statusColor,
                    fontWeight: 600,
                  },
                },
                wsStatus === 'live' ? '● WS LIVE' : wsStatus === 'connecting' ? '● CONNECTING' : '● FALLBACK'
              )
            : null,
          ...analysis.series.map((s     , idx        ) =>
            chipBtn(
              `${s.name}${s.summary.anomalyCount > 0 ? ` (${s.summary.anomalyCount})` : ''}`,
              idx === safeIdx,
              () => {
                setSelectedSeriesIdx(idx);
                setSelectedPointIdx(null);
              },
              s.summary.criticalCount > 0 ? '#f43f5e' : accent
            )
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' } },
          chipBtn('Telemetry + ACI', mode === 'telemetry', () => setMode('telemetry')),
          chipBtn('Detector Scores', mode === 'scores', () => setMode('scores')),
          chipBtn('Residuals', mode === 'residuals', () => setMode('residuals')),
          enableWs && wsStatus === 'live'
            ? chipBtn('⚡ Inject Cascade', false, () => injectScenario('cascading_failure'), '#f43f5e')
            : null,
          chipBtn('JSON', false, exportAnomaliesJson, '#10b981'),
          chipBtn('CSV', false, exportAnomaliesCsv, '#10b981')
        )
      ),
      // KPI Strip
      !options.compactMode && current
        ? React.createElement(
            'div',
            { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
            kpiCard(
              'Latest Value',
              `${current.summary.latestValue.toFixed(2)} ${current.unit || ''}`,
              `Status: ${current.summary.latestSeverity.toUpperCase()}`,
              current.summary.latestSeverity === 'critical'
                ? '#f43f5e'
                : current.summary.latestSeverity === 'warning'
                  ? '#f59e0b'
                  : accent
            ),
            kpiCard(
              'Anomalies / Shifts',
              `${current.summary.anomalyCount} / ${current.summary.changePointCount}`,
              `Critical: ${current.summary.criticalCount} | Max: ${(current.summary.maxEnsembleScore * 100).toFixed(0)}%`,
              current.summary.anomalyCount > 0 ? '#f43f5e' : '#10b981'
            ),
            kpiCard(
              'ACI Coverage',
              `${(current.summary.empiricalCoverage * 100).toFixed(1)}%`,
              `Target: ${(current.summary.targetCoverage * 100).toFixed(0)}% (α=${alpha.toFixed(2)})`,
              Math.abs(current.summary.coverageGap) <= 0.06 ? '#10b981' : '#f59e0b'
            ),
            kpiCard(
              'Root Cause AI',
              rootNode && rootNode.isRootCandidate ? rootNode.name : 'Nominal',
              rootNode && rootNode.isRootCandidate
                ? `Score ${rootNode.rootCauseScore.toFixed(2)} • ${rootNode.downstreamCount} downstream`
                : `Computed in ${analysis.computedInMs.toFixed(1)} ms`,
              rootNode && rootNode.isRootCandidate ? '#fb7185' : '#38bdf8'
            )
          )
        : null,
      // Main Responsive SVG Chart
      React.createElement(
        'div',
        { style: { position: 'relative', flex: 1, minHeight: 140 } },
        React.createElement(
          'svg',
          {
            width: '100%',
            height: '100%',
            viewBox: `0 0 ${chartW} ${chartH}`,
            preserveAspectRatio: 'none',
            style: { display: 'block', cursor: 'crosshair' },
            onMouseMove: onSvgMove,
            onMouseLeave: () => setHoverIdx(null),
            onClick: onSvgClick,
          },
          // Horizontal grid + Y ticks
          ...yTicks.map((val, idx) =>
            React.createElement(
              'g',
              { key: `grid-${idx}` },
              React.createElement('line', {
                x1: padL,
                x2: chartW - padR,
                y1: yOf(val),
                y2: yOf(val),
                stroke: 'rgba(148,163,184,0.14)',
                strokeDasharray: idx === 0 ? undefined : '3 3',
              }),
              React.createElement(
                'text',
                {
                  x: padL - 7,
                  y: yOf(val) + 3.5,
                  textAnchor: 'end',
                  fill: '#64748b',
                  fontSize: 10,
                },
                val.toFixed(Math.abs(yMax - yMin) < 5 ? 2 : 0)
              )
            )
          ),
          // Adaptive Conformal Prediction Shaded Band
          bandPath
            ? React.createElement('path', {
                d: bandPath,
                fill: `${accent}24`,
                stroke: `${accent}44`,
                strokeWidth: 1,
              })
            : null,
          // CUSUM Change-point vertical indicators (capped to avoid visual clutter on very long series)
          ...(showChangePoints
            ? pts
                .filter((p     ) => p.scores.isChangePoint)
                .slice(-10)
                .map((p     ) =>
                  React.createElement('line', {
                    key: `cp-${p.index}`,
                    x1: xOf(p.index),
                    x2: xOf(p.index),
                    y1: padT,
                    y2: padT + plotH,
                    stroke: '#f59e0b',
                    strokeOpacity: 0.5,
                    strokeWidth: 1.4,
                    strokeDasharray: '4 3',
                  })
                )
            : []),
          // Main Curves
          mode === 'telemetry' && pts.length > 0
            ? React.createElement(
                React.Fragment,
                null,
                showBaseline
                  ? React.createElement('path', {
                      d: linePath(pts.map((p     ) => p.decomposition.expected)),
                      fill: 'none',
                      stroke: '#94a3b8',
                      strokeWidth: 1.4,
                      strokeDasharray: '5 4',
                    })
                  : null,
                React.createElement('path', {
                  d: linePath(pts.map((p     ) => p.value)),
                  fill: 'none',
                  stroke: accent,
                  strokeWidth: 2.2,
                }),
                ...pts
                  .filter((p     ) => p.isAnomaly)
                  .map((p     ) =>
                    React.createElement('circle', {
                      key: `anom-${p.index}`,
                      cx: xOf(p.index),
                      cy: yOf(p.value),
                      r: p.severity === 'critical' ? 4.8 : 3.6,
                      fill: p.severity === 'critical' ? '#f43f5e' : '#f59e0b',
                      stroke: '#0f172a',
                      strokeWidth: 1.4,
                    })
                  )
              )
            : null,
          mode === 'scores' && pts.length > 0
            ? React.createElement(
                React.Fragment,
                null,
                React.createElement('line', {
                  x1: padL,
                  x2: chartW - padR,
                  y1: yOf(threshold),
                  y2: yOf(threshold),
                  stroke: '#f43f5e',
                  strokeDasharray: '5 3',
                  strokeWidth: 1.4,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p     ) => p.scores.robustZ)),
                  fill: 'none',
                  stroke: '#38bdf8',
                  strokeWidth: 1.3,
                  strokeOpacity: 0.85,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p     ) => p.scores.cusum)),
                  fill: 'none',
                  stroke: '#f59e0b',
                  strokeWidth: 1.3,
                  strokeOpacity: 0.85,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p     ) => p.scores.conformal)),
                  fill: 'none',
                  stroke: '#a855f7',
                  strokeWidth: 1.3,
                  strokeOpacity: 0.85,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p     ) => p.ensembleScore)),
                  fill: 'none',
                  stroke: '#f43f5e',
                  strokeWidth: 2.4,
                })
              )
            : null,
          mode === 'residuals' && pts.length > 0
            ? React.createElement(
                React.Fragment,
                null,
                React.createElement('line', {
                  x1: padL,
                  x2: chartW - padR,
                  y1: yOf(0),
                  y2: yOf(0),
                  stroke: '#64748b',
                  strokeDasharray: '3 3',
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p     ) => p.decomposition.residual)),
                  fill: 'none',
                  stroke: '#22d3ee',
                  strokeWidth: 1.9,
                })
              )
            : null,
          // Crosshair hover guide
          activePt
            ? React.createElement(
                'g',
                null,
                React.createElement('line', {
                  x1: xOf(activePt.index),
                  x2: xOf(activePt.index),
                  y1: padT,
                  y2: padT + plotH,
                  stroke: '#e2e8f0',
                  strokeOpacity: 0.45,
                  strokeDasharray: '2 2',
                }),
                React.createElement('circle', {
                  cx: xOf(activePt.index),
                  cy: yOf(
                    mode === 'scores'
                      ? activePt.ensembleScore
                      : mode === 'residuals'
                        ? activePt.decomposition.residual
                        : activePt.value
                  ),
                  r: 5.5,
                  fill: '#f8fafc',
                  stroke: accent,
                  strokeWidth: 2,
                })
              )
            : null,
          // X-axis first/middle/last timestamps
          pts.length > 1
            ? [0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((idx) =>
                React.createElement(
                  'text',
                  {
                    key: `xt-${idx}`,
                    x: xOf(idx),
                    y: chartH - 8,
                    textAnchor: idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle',
                    fill: '#64748b',
                    fontSize: 10,
                  },
                  new Date(pts[idx].timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                )
              )
            : null
        ),
        // Floating Hover Tooltip
        hoverIdx !== null && pts[hoverIdx]
          ? React.createElement(
              'div',
              {
                style: {
                  position: 'absolute',
                  top: 8,
                  left: hoverIdx > pts.length * 0.55 ? 60 : undefined,
                  right: hoverIdx <= pts.length * 0.55 ? 20 : undefined,
                  background: 'rgba(2,6,23,0.92)',
                  border: `1px solid ${pts[hoverIdx].isAnomaly ? '#f43f5e' : accent}88`,
                  borderRadius: 7,
                  padding: '8px 10px',
                  fontSize: 11,
                  pointerEvents: 'none',
                  maxWidth: 270,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                },
              },
              React.createElement(
                'div',
                { style: { fontWeight: 700, color: '#f8fafc', marginBottom: 3 } },
                `${current.name} • #${pts[hoverIdx].index} (${pts[hoverIdx].severity.toUpperCase()})`
              ),
              React.createElement(
                'div',
                { style: { color: '#cbd5e1' } },
                `Value: ${pts[hoverIdx].value} | Expected: ${pts[hoverIdx].decomposition.expected}`
              ),
              React.createElement(
                'div',
                { style: { color: '#7dd3fc' } },
                `ACI Band: [${pts[hoverIdx].conformal.lower}, ${pts[hoverIdx].conformal.upper}] (αₜ=${pts[hoverIdx].conformal.effectiveAlpha})`
              ),
              React.createElement(
                'div',
                { style: { color: '#94a3b8', marginTop: 3 } },
                `Ens: ${(pts[hoverIdx].ensembleScore * 100).toFixed(0)}% | Z: ${(pts[hoverIdx].scores.robustZ * 100).toFixed(0)}% | CUSUM: ${(pts[hoverIdx].scores.cusum * 100).toFixed(0)}% | Iso: ${(pts[hoverIdx].scores.isolation * 100).toFixed(0)}% | ACI: ${(pts[hoverIdx].scores.conformal * 100).toFixed(0)}%`
              ),
              React.createElement(
                'div',
                { style: { color: '#cbd5e1', marginTop: 4, fontSize: 10, lineHeight: 1.35 } },
                pts[hoverIdx].explanation
              )
            )
          : null
      ),
      // Click-to-inspect drawer
      selectedPointIdx !== null && pts[selectedPointIdx]
        ? React.createElement(
            'div',
            {
              style: {
                background: 'rgba(15,23,42,0.95)',
                border: '1px solid rgba(56,189,248,0.45)',
                borderRadius: 7,
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                fontSize: 11,
              },
            },
            React.createElement(
              'div',
              null,
              React.createElement(
                'strong',
                { style: { color: pts[selectedPointIdx].isAnomaly ? '#fb7185' : '#38bdf8' } },
                `Pinned Observation #${selectedPointIdx} (${new Date(pts[selectedPointIdx].timestamp).toLocaleTimeString()}): `
              ),
              React.createElement('span', { style: { color: '#e2e8f0' } }, pts[selectedPointIdx].explanation),
              React.createElement(
                'div',
                { style: { color: '#94a3b8', marginTop: 2 } },
                `Detector Agreement: ${(pts[selectedPointIdx].agreement * 100).toFixed(0)}% • Causal Narrative: ${analysis.causal.narrative}`
              )
            ),
            chipBtn('Close', false, () => setSelectedPointIdx(null))
          )
        : null,
      // Footer with Causal Headline + Mandatory Student Attribution Badge
      React.createElement(
        'div',
        {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            borderTop: '1px solid rgba(51,65,85,0.55)',
            paddingTop: 6,
            fontSize: 11,
            flexWrap: 'wrap',
          },
        },
        React.createElement(
          'span',
          {
            style: {
              color: '#94a3b8',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '58%',
            },
            title: analysis.headline,
          },
          analysis.headline
        ),
        React.createElement(
          'span',
          {
            style: {
              background: 'rgba(14,165,233,0.14)',
              border: '1px solid rgba(14,165,233,0.4)',
              color: '#7dd3fc',
              padding: '2px 9px',
              borderRadius: 99,
              fontWeight: 600,
              fontSize: 11,
              whiteSpace: 'nowrap',
            },
          },
          badgeText
        )
      )
    );
  };
}
function registerAetherSensePanelOptions(builder     ) {
  return builder
    .addTextInput({
      path: 'badgeText',
      name: 'Author Attribution Text',
      description: 'Mandatory visible student attribution inside the plugin UI.',
      defaultValue: AUTHOR_BADGE,
    })
    .addSelect({
      path: 'displayMode',
      name: 'Initial Display Mode',
      defaultValue: 'telemetry',
      settings: {
        options: [
          { value: 'telemetry', label: 'Telemetry + Adaptive Conformal Band' },
          { value: 'scores', label: 'Ensemble & Sub-Detector Scores' },
          { value: 'residuals', label: 'Seasonal-Trend Residuals' },
        ],
      },
    })
    .addColorPicker({
      path: 'accentColor',
      name: 'Accent Color',
      defaultValue: '#38bdf8',
    })
    .addSliderInput({
      path: 'alpha',
      name: 'Conformal Miscoverage (α)',
      description: 'Target interval coverage is (1 - α), e.g., α=0.05 gives 95% nominal band.',
      defaultValue: 0.05,
      settings: { min: 0.01, max: 0.25, step: 0.01 },
    })
    .addSliderInput({
      path: 'anomalyThreshold',
      name: 'Ensemble Anomaly Threshold',
      defaultValue: 0.62,
      settings: { min: 0.35, max: 0.9, step: 0.01 },
    })
    .addBooleanSwitch({
      path: 'showConformalBand',
      name: 'Show Adaptive Conformal Band',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showBaseline',
      name: 'Show Seasonal-Trend Baseline',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showChangePoints',
      name: 'Show CUSUM Change-Points',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'enableWebSocket',
      name: 'Enable Live WebSocket Overlay',
      defaultValue: false,
    })
    .addTextInput({
      path: 'wsUrl',
      name: 'WebSocket Stream URL',
      defaultValue: 'ws://localhost:8091/ws',
    })
    .addBooleanSwitch({
      path: 'compactMode',
      name: 'Compact Mode (hide KPI strip)',
      defaultValue: false,
    });
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\grafana\plugins\kostuk-aethersense-panel\src\module.ts
  const AetherSensePanel = createAetherSensePanelComponent(React, __aiCore);
  const plugin = new grafanaData.PanelPlugin(AetherSensePanel).setPanelOptions(registerAetherSensePanelOptions);
  return { plugin, AetherSensePanel, extractNamedSeriesFromFrames, readFieldArray };
});
