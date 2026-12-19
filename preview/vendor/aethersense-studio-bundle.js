/* Auto-generated Live Preview Studio bundle — loads exact compiled plugins! */
(function (global) {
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
  const aiCore = createAetherSenseCore();

  const dsModule = (function () {
    /* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense Multi-Mode Grafana Data Source Plugin
 * Supports:
 *   1. Live WebSocket telemetry stream (with auto-reconnect + REST/synthetic fallback)
 *   2. REST JSON API ingestion (custom endpoint + timeout + retries + error surfacing)
 *   3. REST CSV dataset ingestion (custom endpoint + header auto-detection)
 *   4. Deterministic synthetic fault-scenario generator (6 labeled scenarios)
 *   5. Live AI ablation benchmark table query
 *
 * Operations: metric selection, aggregation (raw/avg/sum/min/max/p95),
 *             window resampling, threshold filter, output format (timeseries/table).
 *
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

                                               
                      
                 
                     
                      
                           
 

                                   
                
                                                                            
                                                                                               
                                                                                            
                  
                                                              
                          
                                  
                                        
                     
                 
 

const DEFAULT_API_BASE = 'http://localhost:8091';
const DEFAULT_WS_URL = 'ws://localhost:8091/ws';
const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';
function parseCsvTelemetry(csvText        )         
                    
                   
                                  
   {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV response does not contain a header row and data rows.');
  }
  const headers = lines[0].split(',').map((h) => h.trim());
  const tsIdx = headers.indexOf('timestamp');
  const isoIdx = headers.indexOf('isoTime');
  const scenIdx = headers.indexOf('scenario');
  const metricHeaders = headers.filter(
    (h) => h !== 'timestamp' && h !== 'isoTime' && h !== 'scenario'
  );

  const records                                                                                  = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim());
    let ts = Date.now() - (lines.length - i) * 1000;
    if (tsIdx >= 0 && cols[tsIdx]) {
      const parsed = Number(cols[tsIdx]);
      if (Number.isFinite(parsed)) ts = parsed;
    } else if (isoIdx >= 0 && cols[isoIdx]) {
      const parsed = Date.parse(cols[isoIdx]);
      if (Number.isFinite(parsed)) ts = parsed;
    }
    const metrics                         = {};
    for (const mh of metricHeaders) {
      const idx = headers.indexOf(mh);
      const val = Number(cols[idx]);
      if (Number.isFinite(val)) {
        metrics[mh] = val;
      }
    }
    records.push({
      timestamp: ts,
      scenario: scenIdx >= 0 ? cols[scenIdx] || 'csv' : 'csv',
      metrics,
    });
  }
  return records;
}

function aggregateValues(vals          , agg        )         {
  if (vals.length === 0) return 0;
  if (agg === 'sum') return vals.reduce((a, b) => a + b, 0);
  if (agg === 'min') return Math.min(...vals);
  if (agg === 'max') return Math.max(...vals);
  if (agg === 'p95') {
    const s = [...vals].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(0.95 * (s.length - 1)))];
  }
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function applyResampleAndFilter(
  timestamps          ,
  values          ,
  aggregation        ,
  bucketSize        ,
  threshold                           
)                                             {
  let ts = timestamps;
  let vs = values;

  const bucket = Math.max(1, Math.floor(Number(bucketSize) || 1));
  if (aggregation !== 'raw' && bucket > 1) {
    const rTs           = [];
    const rVs           = [];
    for (let i = 0; i < vs.length; i += bucket) {
      const slice = vs.slice(i, i + bucket);
      rTs.push(ts[Math.min(ts.length - 1, i + slice.length - 1)]);
      rVs.push(Math.round(aggregateValues(slice, aggregation) * 1000) / 1000);
    }
    ts = rTs;
    vs = rVs;
  }

  if (typeof threshold === 'number' && Number.isFinite(threshold)) {
    const fTs           = [];
    const fVs           = [];
    for (let i = 0; i < vs.length; i += 1) {
      if (vs[i] >= threshold) {
        fTs.push(ts[i]);
        fVs.push(vs[i]);
      }
    }
    ts = fTs;
    vs = fVs;
  }

  return { timestamps: ts, values: vs };
}

async function fetchWithRetry(url        , timeoutMs        , maxRetries        )                    {
  let lastErr          = new Error('Request failed');
  const attempts = Math.max(1, Math.min(4, maxRetries + 1));

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1000, timeoutMs));
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} from ${url}`);
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < attempts - 1) {
        await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
function createAetherSenseDataSourceClass(grafanaData     , aiCore     ) {
  const { DataSourceApi, FieldType, createDataFrame } = grafanaData;

  return class AetherSenseDataSource extends DataSourceApi {
                     apiBaseUrl        ;
                     wsUrl        ;
                     timeoutMs        ;
                     maxRetries        ;
                     enableFallback         ;
            wsBuffer                                                                                  = [];
            ws                   = null;
            wsConnected = false;

    constructor(instanceSettings     ) {
      super(instanceSettings);
      const json                               = instanceSettings.jsonData || {};
      this.apiBaseUrl = (json.apiBaseUrl || DEFAULT_API_BASE).replace(/\/$/, '');
      this.wsUrl = json.wsUrl || DEFAULT_WS_URL;
      this.timeoutMs = Number(json.timeoutMs || 5000);
      this.maxRetries = Number(json.maxRetries ?? 1);
      this.enableFallback = json.enableFallback !== false;
    }

            ensureWebSocket()       {
      if (typeof WebSocket === 'undefined') return;
      if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
      try {
        const socket = new WebSocket(this.wsUrl);
        socket.onopen = () => {
          this.wsConnected = true;
        };
        socket.onmessage = (evt              ) => {
          try {
            const msg = JSON.parse(String(evt.data));
            if (msg.type === 'snapshot' && Array.isArray(msg.records)) {
              this.wsBuffer = msg.records.slice(-180);
            } else if (msg.type === 'telemetry' && msg.record) {
              this.wsBuffer.push(msg.record);
              if (this.wsBuffer.length > 240) this.wsBuffer.shift();
            }
          } catch {
            // Ignore malformed WS packets
          }
        };
        socket.onclose = () => {
          this.wsConnected = false;
          this.ws = null;
        };
        socket.onerror = () => {
          this.wsConnected = false;
        };
        this.ws = socket;
      } catch {
        this.wsConnected = false;
      }
    }

            recordsToFrames(
      records                                                                                  ,
      target                  ,
      sourceLabel        
    )        {
      if (records.length === 0) return [];
      const selectedMetric = target.metric || 'all';
      const allKeys = Object.keys(records[0].metrics || {});
      const keys =
        selectedMetric !== 'all' && allKeys.includes(selectedMetric)
          ? [selectedMetric]
          : allKeys;

      const format = target.outputFormat || 'timeseries';
      if (format === 'table') {
        const fields        = [
          {
            name: 'timestamp',
            type: FieldType.time,
            values: records.map((r) => r.timestamp),
          },
          {
            name: 'scenario',
            type: FieldType.string,
            values: records.map((r) => r.scenario || sourceLabel),
          },
        ];
        for (const key of keys) {
          fields.push({
            name: key,
            type: FieldType.number,
            values: records.map((r) => Number(r.metrics[key] ?? 0)),
          });
        }
        return [
          createDataFrame({
            refId: target.refId,
            name: `AetherSense Table (${sourceLabel})`,
            fields,
          }),
        ];
      }

      const frames        = [];
      for (const key of keys) {
        const rawTs = records.map((r) => r.timestamp);
        const rawVs = records.map((r) => Number(r.metrics[key] ?? 0));
        const processed = applyResampleAndFilter(
          rawTs,
          rawVs,
          target.aggregation || 'raw',
          target.resampleBucket || 1,
          target.thresholdFilter
        );
        frames.push(
          createDataFrame({
            refId: target.refId,
            name: key,
            meta: { custom: { source: sourceLabel, author: AUTHOR_BADGE } },
            fields: [
              { name: 'Time', type: FieldType.time, values: processed.timestamps },
              { name: key, type: FieldType.number, values: processed.values },
            ],
          })
        );
      }
      return frames;
    }

    async query(options     )                                           {
      const targets                     = (options.targets || []).filter((t                  ) => !t.hide);
      const data        = [];
      const errors           = [];

      for (const target of targets) {
        const mode = target.mode || 'synthetic';
        const points = Math.max(30, Math.min(360, Number(target.points || 140)));

        try {
          if (mode === 'benchmark') {
            const report = aiCore.runAblationBenchmark();
            data.push(
              createDataFrame({
                refId: target.refId,
                name: 'AetherSense AI Ablation Benchmark',
                fields: [
                  { name: 'Detector', type: FieldType.string, values: report.aggregateAblation.map((m     ) => m.detector) },
                  { name: 'Precision', type: FieldType.number, values: report.aggregateAblation.map((m     ) => m.precision) },
                  { name: 'Recall', type: FieldType.number, values: report.aggregateAblation.map((m     ) => m.recall) },
                  { name: 'F1', type: FieldType.number, values: report.aggregateAblation.map((m     ) => m.f1) },
                  { name: 'FPR', type: FieldType.number, values: report.aggregateAblation.map((m     ) => m.fpr) },
                  { name: 'Mean Delay', type: FieldType.number, values: report.aggregateAblation.map((m     ) => m.meanDetectionDelay ?? 0) },
                ],
              })
            );
            continue;
          }

          if (mode === 'websocket') {
            this.ensureWebSocket();
            if (this.wsBuffer.length >= 10) {
              data.push(...this.recordsToFrames(this.wsBuffer.slice(-points), target, 'websocket-live'));
              continue;
            }
            // Attempt REST history bootstrap from telemetry server before falling back.
            try {
              const res = await fetchWithRetry(`${this.apiBaseUrl}/api/telemetry?points=${points}`, this.timeoutMs, 0);
              const json = await res.json();
              const recs = Array.isArray(json.records) ? json.records : [];
              if (recs.length > 0) {
                this.wsBuffer = recs;
                data.push(...this.recordsToFrames(recs, target, 'websocket-bootstrap'));
                continue;
              }
            } catch (wsErr) {
              if (!this.enableFallback) throw wsErr;
            }
          }

          if (mode === 'rest_json') {
            const url = target.customUrl || `${this.apiBaseUrl}/api/telemetry?points=${points}`;
            const res = await fetchWithRetry(url, this.timeoutMs, this.maxRetries);
            const json = await res.json();
            const records = Array.isArray(json.records)
              ? json.records
              : Array.isArray(json)
                ? json
                : Array.isArray(json.data)
                  ? json.data.map((d     ) => ({
                      timestamp: d.timestamp || Date.now(),
                      scenario: d.scenario || 'rest',
                      metrics: { [target.metric || 'value']: Number(d.value ?? 0) },
                    }))
                  : [];
            if (records.length === 0) {
              throw new Error(`REST JSON endpoint returned no recognizable telemetry records: ${url}`);
            }
            data.push(...this.recordsToFrames(records.slice(-points), target, 'rest-json'));
            continue;
          }

          if (mode === 'rest_csv') {
            const url = target.customUrl || `${this.apiBaseUrl}/api/sample.csv`;
            const res = await fetchWithRetry(url, this.timeoutMs, this.maxRetries);
            const csvText = await res.text();
            const records = parseCsvTelemetry(csvText);
            data.push(...this.recordsToFrames(records.slice(-points), target, 'rest-csv'));
            continue;
          }

          // Deterministic synthetic dataset (also serves as graceful fallback when enabled).
          const scenario = target.scenario || 'cascading_failure';
          const ds = aiCore.generateSyntheticDataset(scenario, points, 42);
          const selected =
            target.metric && target.metric !== 'all'
              ? ds.series.filter((s     ) => s.name === target.metric)
              : ds.series;

          if ((target.outputFormat || 'timeseries') === 'table') {
            const first = selected[0] || ds.series[0];
            const fields        = [
              { name: 'Time', type: FieldType.time, values: first.points.map((p     ) => p.timestamp) },
              { name: 'scenario', type: FieldType.string, values: first.points.map(() => scenario) },
            ];
            for (const s of selected) {
              fields.push({ name: s.name, type: FieldType.number, values: s.points.map((p     ) => p.value) });
            }
            data.push(
              createDataFrame({
                refId: target.refId,
                name: `AetherSense Synthetic (${scenario})`,
                fields,
              })
            );
          } else {
            for (const s of selected) {
              const processed = applyResampleAndFilter(
                s.points.map((p     ) => p.timestamp),
                s.points.map((p     ) => p.value),
                target.aggregation || 'raw',
                target.resampleBucket || 1,
                target.thresholdFilter
              );
              data.push(
                createDataFrame({
                  refId: target.refId,
                  name: s.name,
                  meta: { custom: { source: `synthetic:${scenario}`, author: AUTHOR_BADGE } },
                  fields: [
                    { name: 'Time', type: FieldType.time, values: processed.timestamps },
                    { name: s.name, type: FieldType.number, values: processed.values },
                  ],
                })
              );
            }
          }
        } catch (err     ) {
          const msg = err?.message || 'Unknown data source error';
          if (this.enableFallback && mode !== 'synthetic') {
            const fallbackDs = aiCore.generateSyntheticDataset(target.scenario || 'cascading_failure', points, 99);
            for (const s of fallbackDs.series) {
              data.push(
                createDataFrame({
                  refId: target.refId,
                  name: s.name,
                  meta: { custom: { source: 'offline-fallback', warning: msg, author: AUTHOR_BADGE } },
                  fields: [
                    { name: 'Time', type: FieldType.time, values: s.points.map((p     ) => p.timestamp) },
                    { name: s.name, type: FieldType.number, values: s.points.map((p     ) => p.value) },
                  ],
                })
              );
            }
          } else {
            errors.push(`[${target.refId}] ${msg}`);
          }
        }
      }

      if (errors.length > 0 && data.length === 0) {
        throw new Error(`AetherSense DataSource Error: ${errors.join(' | ')}`);
      }
      return { data };
    }

    async testDatasource()                                               {
      try {
        const res = await fetchWithRetry(`${this.apiBaseUrl}/health`, Math.min(this.timeoutMs, 3000), 0);
        const body = await res.json();
        return {
          status: 'success',
          message: `Connected to AetherSense Telemetry Server (${body.status}, WS clients: ${body.wsClients}, scenario: ${body.activeScenario}). ${AUTHOR_BADGE}`,
        };
      } catch (err     ) {
        if (this.enableFallback) {
          return {
            status: 'success',
            message: `Telemetry server unreachable (${err?.message}). Offline synthetic & AI fallback is enabled and ready. ${AUTHOR_BADGE}`,
          };
        }
        return {
          status: 'error',
          message: `Failed to reach ${this.apiBaseUrl}/health: ${err?.message}. ${AUTHOR_BADGE}`,
        };
      }
    }
  };
}
function createConfigEditor(React     ) {
  return function ConfigEditor(props     ) {
    const { options, onOptionsChange } = props;
    const json                               = options.jsonData || {};

    const update = (patch                                       ) => {
      onOptionsChange({
        ...options,
        jsonData: { ...json, ...patch },
      });
    };

    const rowStyle = { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12, maxWidth: 520 };
    const inputStyle = {
      background: '#0f172a',
      color: '#e2e8f0',
      border: '1px solid #334155',
      borderRadius: 6,
      padding: '7px 10px',
      fontSize: 13,
    };

    return React.createElement(
      'div',
      { style: { padding: 12 } },
      React.createElement(
        'div',
        {
          style: {
            marginBottom: 14,
            padding: '8px 12px',
            borderRadius: 6,
            background: 'rgba(14,165,233,0.12)',
            border: '1px solid rgba(14,165,233,0.35)',
            fontSize: 12,
            color: '#7dd3fc',
          },
        },
        `AetherSense Multi-Mode Data Source — ${AUTHOR_BADGE}`
      ),
      React.createElement(
        'div',
        { style: rowStyle },
        React.createElement('label', { style: { fontSize: 12, fontWeight: 600 } }, 'REST API Base URL'),
        React.createElement('input', {
          type: 'text',
          style: inputStyle,
          value: json.apiBaseUrl ?? DEFAULT_API_BASE,
          onChange: (e     ) => update({ apiBaseUrl: e.target.value }),
          placeholder: 'http://localhost:8091',
        })
      ),
      React.createElement(
        'div',
        { style: rowStyle },
        React.createElement('label', { style: { fontSize: 12, fontWeight: 600 } }, 'WebSocket Live Stream URL'),
        React.createElement('input', {
          type: 'text',
          style: inputStyle,
          value: json.wsUrl ?? DEFAULT_WS_URL,
          onChange: (e     ) => update({ wsUrl: e.target.value }),
          placeholder: 'ws://localhost:8091/ws',
        })
      ),
      React.createElement(
        'div',
        { style: { display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 } },
        React.createElement(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
          React.createElement('label', { style: { fontSize: 12, fontWeight: 600 } }, 'Timeout (ms)'),
          React.createElement('input', {
            type: 'number',
            style: { ...inputStyle, width: 140 },
            value: json.timeoutMs ?? 5000,
            onChange: (e     ) => update({ timeoutMs: Number(e.target.value) }),
          })
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
          React.createElement('label', { style: { fontSize: 12, fontWeight: 600 } }, 'Max Retries'),
          React.createElement('input', {
            type: 'number',
            style: { ...inputStyle, width: 120 },
            value: json.maxRetries ?? 1,
            onChange: (e     ) => update({ maxRetries: Number(e.target.value) }),
          })
        )
      ),
      React.createElement(
        'label',
        { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' } },
        React.createElement('input', {
          type: 'checkbox',
          checked: json.enableFallback !== false,
          onChange: (e     ) => update({ enableFallback: e.target.checked }),
        }),
        'Enable graceful offline fallback to synthetic fault telemetry when REST/WebSocket server is unreachable'
      )
    );
  };
}
function createQueryEditor(React     ) {
  return function QueryEditor(props     ) {
    const { query, onChange, onRunQuery } = props;
    const q                   = {
      mode: 'synthetic',
      scenario: 'cascading_failure',
      metric: 'all',
      points: 140,
      aggregation: 'raw',
      resampleBucket: 2,
      outputFormat: 'timeseries',
      ...query,
    };

    const setField = (patch                           , run = true) => {
      onChange({ ...q, ...patch });
      if (run && onRunQuery) onRunQuery();
    };

    const cellStyle = { display: 'flex', flexDirection: 'column', gap: 3 };
    const labelStyle = { fontSize: 11, color: '#94a3b8', fontWeight: 600 };
    const ctrlStyle = {
      background: '#0f172a',
      color: '#e2e8f0',
      border: '1px solid #334155',
      borderRadius: 5,
      padding: '5px 8px',
      fontSize: 12,
    };

    return React.createElement(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 10, padding: '6px 0' } },
      React.createElement(
        'div',
        { style: { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' } },
        React.createElement(
          'div',
          { style: cellStyle },
          React.createElement('label', { style: labelStyle }, 'Data Mode'),
          React.createElement(
            'select',
            {
              style: ctrlStyle,
              value: q.mode,
              onChange: (e     ) => setField({ mode: e.target.value }),
            },
            React.createElement('option', { value: 'websocket' }, 'Live WebSocket Stream'),
            React.createElement('option', { value: 'rest_json' }, 'REST API (JSON)'),
            React.createElement('option', { value: 'rest_csv' }, 'REST / Mock CSV'),
            React.createElement('option', { value: 'synthetic' }, 'Synthetic Fault Scenario'),
            React.createElement('option', { value: 'benchmark' }, 'AI Ablation Benchmark Table')
          )
        ),
        React.createElement(
          'div',
          { style: cellStyle },
          React.createElement('label', { style: labelStyle }, 'Fault Scenario'),
          React.createElement(
            'select',
            {
              style: ctrlStyle,
              value: q.scenario,
              onChange: (e     ) => setField({ scenario: e.target.value }),
            },
            React.createElement('option', { value: 'cascading_failure' }, 'Cascading Failure'),
            React.createElement('option', { value: 'spike' }, 'Spike Burst'),
            React.createElement('option', { value: 'step_shift' }, 'Step Shift'),
            React.createElement('option', { value: 'drift' }, 'Gradual Drift'),
            React.createElement('option', { value: 'oscillation' }, 'Oscillation'),
            React.createElement('option', { value: 'normal' }, 'Normal Baseline')
          )
        ),
        React.createElement(
          'div',
          { style: cellStyle },
          React.createElement('label', { style: labelStyle }, 'Metric'),
          React.createElement(
            'select',
            {
              style: ctrlStyle,
              value: q.metric,
              onChange: (e     ) => setField({ metric: e.target.value }),
            },
            React.createElement('option', { value: 'all' }, 'All 4 Microservice Metrics'),
            React.createElement('option', { value: 'db_queue_depth' }, 'db_queue_depth'),
            React.createElement('option', { value: 'cpu_usage_pct' }, 'cpu_usage_pct'),
            React.createElement('option', { value: 'api_latency_ms' }, 'api_latency_ms'),
            React.createElement('option', { value: 'error_rate_pct' }, 'error_rate_pct')
          )
        ),
        React.createElement(
          'div',
          { style: cellStyle },
          React.createElement('label', { style: labelStyle }, 'Aggregation'),
          React.createElement(
            'select',
            {
              style: ctrlStyle,
              value: q.aggregation,
              onChange: (e     ) => setField({ aggregation: e.target.value }),
            },
            React.createElement('option', { value: 'raw' }, 'Raw'),
            React.createElement('option', { value: 'avg' }, 'Average'),
            React.createElement('option', { value: 'p95' }, 'P95'),
            React.createElement('option', { value: 'max' }, 'Max'),
            React.createElement('option', { value: 'min' }, 'Min'),
            React.createElement('option', { value: 'sum' }, 'Sum')
          )
        ),
        React.createElement(
          'div',
          { style: cellStyle },
          React.createElement('label', { style: labelStyle }, 'Points'),
          React.createElement('input', {
            type: 'number',
            style: { ...ctrlStyle, width: 76 },
            value: q.points,
            onChange: (e     ) => setField({ points: Number(e.target.value) }, false),
            onBlur: () => onRunQuery && onRunQuery(),
          })
        ),
        React.createElement(
          'div',
          { style: cellStyle },
          React.createElement('label', { style: labelStyle }, 'Format'),
          React.createElement(
            'select',
            {
              style: ctrlStyle,
              value: q.outputFormat,
              onChange: (e     ) => setField({ outputFormat: e.target.value }),
            },
            React.createElement('option', { value: 'timeseries' }, 'Time Series'),
            React.createElement('option', { value: 'table' }, 'Table')
          )
        )
      ),
      (q.mode === 'rest_json' || q.mode === 'rest_csv')
        ? React.createElement(
            'div',
            { style: { ...cellStyle, maxWidth: 540 } },
            React.createElement('label', { style: labelStyle }, 'Custom REST/CSV URL (optional override)'),
            React.createElement('input', {
              type: 'text',
              style: ctrlStyle,
              value: q.customUrl || '',
              placeholder: q.mode === 'rest_csv' ? 'http://localhost:8091/api/sample.csv' : 'http://localhost:8091/api/telemetry',
              onChange: (e     ) => setField({ customUrl: e.target.value }, false),
              onBlur: () => onRunQuery && onRunQuery(),
            })
          )
        : null,
      React.createElement('div', { style: { fontSize: 11, color: '#64748b' } }, AUTHOR_BADGE)
    );
  };
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\grafana\plugins\kostuk-aethersense-datasource\src\module.ts
    return { createAetherSenseDataSourceClass, parseCsvTelemetry };
  })();

  const primaryPanelModule = (function () {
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
    return { createAetherSensePanelComponent, extractNamedSeriesFromFrames };
  })();

  const causalPanelModule = (function () {
    /* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense Causal Lag & Root-Cause DAG Panel (Additional Grafana Panel #1)
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';

function readValues(field     )        {
  if (!field || !field.values) return [];
  if (Array.isArray(field.values)) return field.values;
  if (typeof field.values.toArray === 'function') return field.values.toArray();
  return [];
}

function extractSeries(data     , aiCore     )        {
  const frames = data?.series || [];
  const out        = [];
  for (const frame of frames) {
    const fields = frame.fields || [];
    const timeField = fields.find((f     ) => f.type === 'time' || String(f.name).toLowerCase() === 'time');
    const numericFields = fields.filter((f     ) => f.type === 'number');
    const times = timeField ? readValues(timeField) : [];
    for (const nf of numericFields) {
      const vals = readValues(nf);
      const points = vals
        .map((v, i) => ({
          timestamp: Number(times[i] ?? Date.now() - (vals.length - i) * 10000),
          value: Number(v),
        }))
        .filter((p) => Number.isFinite(p.value));
      if (points.length >= 12) {
        out.push({
          name: numericFields.length === 1 && frame.name ? frame.name : nf.name || frame.name,
          points,
        });
      }
    }
  }
  return out.length >= 2 ? out : aiCore.generateSyntheticDataset('cascading_failure', 150, 42).series;
}
function createCausalGraphPanelComponent(React     , aiCore     ) {
  return function CausalGraphPanel(props     ) {
    const { data, width = 620, height = 380, options = {} } = props;
    const maxLag = Number(options.maxCausalLag ?? 8);
    const minCorr = Number(options.minCorrelation ?? 0.25);
    const badgeText = options.badgeText || AUTHOR_BADGE;

    const [selectedNode, setSelectedNode] = React.useState(null                 );

    const analysis = React.useMemo(() => {
      const series = extractSeries(data, aiCore);
      return aiCore.analyzeMultiSeries(series, {
        maxCausalLag: maxLag,
        causalMinCorrelation: minCorr,
      });
    }, [data, maxLag, minCorr]);

    const { nodes, edges, propagationChains, narrative } = analysis.causal;
    const svgW = Math.max(360, width - 24);
    const svgH = Math.max(190, Math.min(280, height - 135));
    const cx = svgW / 2;
    const cy = svgH / 2;
    const rx = Math.max(115, svgW * 0.34);
    const ry = Math.max(65, svgH * 0.31);

    const posMap                                           = {};
    nodes.forEach((n     , i        ) => {
      const angle = Math.PI + (2 * Math.PI * i) / Math.max(1, nodes.length);
      posMap[n.name] = {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      };
    });

    const isEdgeHighlighted = (e     ) =>
      !selectedNode || e.from === selectedNode || e.to === selectedNode;

    const selectedEdgesIn = selectedNode ? edges.filter((e     ) => e.to === selectedNode) : [];
    const selectedEdgesOut = selectedNode ? edges.filter((e     ) => e.from === selectedNode) : [];

    return React.createElement(
      'div',
      {
        style: {
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #0b1120 0%, #111827 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 12,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          borderRadius: 8,
          overflow: 'hidden',
        },
      },
      // Header
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 } },
        React.createElement(
          'div',
          null,
          React.createElement('div', { style: { fontSize: 13, fontWeight: 700, color: '#f8fafc' } }, 'Causal Lag & Root-Cause DAG'),
          React.createElement('div', { style: { fontSize: 11, color: '#94a3b8' } }, `${edges.length} directed lag edge(s) • Click any node to trace propagation`)
        ),
        selectedNode
          ? React.createElement(
              'button',
              {
                onClick: () => setSelectedNode(null),
                style: {
                  background: 'rgba(56,189,248,0.16)',
                  border: '1px solid #38bdf8',
                  color: '#e0f2fe',
                  borderRadius: 6,
                  padding: '3px 8px',
                  fontSize: 11,
                  cursor: 'pointer',
                },
              },
              'Reset Selection'
            )
          : null
      ),
      // SVG DAG Canvas
      React.createElement(
        'div',
        { style: { flex: 1, minHeight: 160, display: 'flex', alignItems: 'center', justifyContent: 'center' } },
        React.createElement(
          'svg',
          { width: '100%', height: '100%', viewBox: `0 0 ${svgW} ${svgH}` },
          React.createElement(
            'defs',
            null,
            React.createElement(
              'marker',
              { id: 'arrow-normal', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
              React.createElement('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#38bdf8' })
            ),
            React.createElement(
              'marker',
              { id: 'arrow-hot', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
              React.createElement('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#f43f5e' })
            )
          ),
          // Directed Edges
          ...edges.map((e     , idx        ) => {
            const p1 = posMap[e.from];
            const p2 = posMap[e.to];
            if (!p1 || !p2) return null;
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / len;
            const uy = dy / len;
            const padStart = 42;
            const padEnd = 46;
            const sx = p1.x + ux * padStart;
            const sy = p1.y + uy * padStart;
            const ex = p2.x - ux * padEnd;
            const ey = p2.y - uy * padEnd;
            // Offset edge control & label cleanly so diagonal crossing pairs never collide.
            const curveSign = e.from < e.to ? 1 : -1;
            const curveOffset = Math.abs(dx) > 120 && Math.abs(dy) > 40 ? 28 * curveSign : 16 * curveSign;
            const mx = (sx + ex) / 2 - uy * curveOffset;
            const my = (sy + ey) / 2 + ux * curveOffset;
            const labelX = (sx + ex) / 2 - uy * (curveOffset * 1.15) + (Math.abs(ux) < 0.35 ? 24 * curveSign : 0);
            const labelY = (sy + ey) / 2 + ux * (curveOffset * 1.15) + (Math.abs(uy) < 0.35 ? 16 * curveSign : 0);
            const highlighted = isEdgeHighlighted(e);
            const stroke =
              selectedNode && e.from === selectedNode
                ? '#f43f5e'
                : selectedNode && e.to === selectedNode
                  ? '#f59e0b'
                  : e.strength >= 0.65
                    ? '#f43f5e'
                    : '#38bdf8';

            return React.createElement(
              'g',
              { key: `e-${idx}`, opacity: highlighted ? 0.95 : 0.18 },
              React.createElement('path', {
                d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
                fill: 'none',
                stroke,
                strokeWidth: 1.5 + e.strength * 2.6,
                markerEnd: stroke === '#f43f5e' ? 'url(#arrow-hot)' : 'url(#arrow-normal)',
              }),
              React.createElement(
                'rect',
                {
                  x: labelX - 31,
                  y: labelY - 9,
                  width: 62,
                  height: 17,
                  rx: 5,
                  fill: '#020617',
                  stroke: `${stroke}88`,
                  strokeWidth: 0.9,
                }
              ),
              React.createElement(
                'text',
                {
                  x: labelX,
                  y: labelY + 3,
                  textAnchor: 'middle',
                  fill: '#e2e8f0',
                  fontSize: 9.5,
                  fontWeight: 600,
                },
                `+${e.lagSteps}t r=${e.correlation}`
              )
            );
          }),
          // Metric Nodes
          ...nodes.map((n     ) => {
            const p = posMap[n.name];
            if (!p) return null;
            const isSelected = selectedNode === n.name;
            const border = n.isRootCandidate
              ? '#f43f5e'
              : n.anomalyCount > 0
                ? '#f59e0b'
                : '#38bdf8';
            return React.createElement(
              'g',
              {
                key: `n-${n.name}`,
                style: { cursor: 'pointer' },
                onClick: () => setSelectedNode(isSelected ? null : n.name),
              },
              n.isRootCandidate
                ? React.createElement('ellipse', {
                    cx: p.x,
                    cy: p.y,
                    rx: 68,
                    ry: 31,
                    fill: 'rgba(244,63,94,0.16)',
                    stroke: 'rgba(244,63,94,0.45)',
                    strokeDasharray: '4 3',
                  })
                : null,
              React.createElement('rect', {
                x: p.x - 60,
                y: p.y - 24,
                width: 120,
                height: 48,
                rx: 10,
                fill: isSelected ? '#1e293b' : '#0f172a',
                stroke: border,
                strokeWidth: isSelected || n.isRootCandidate ? 2.4 : 1.5,
              }),
              React.createElement(
                'text',
                { x: p.x, y: p.y - 5, textAnchor: 'middle', fill: '#f8fafc', fontSize: 10.5, fontWeight: 700 },
                n.isRootCandidate ? `★ ${n.name}` : n.name
              ),
              React.createElement(
                'text',
                { x: p.x, y: p.y + 12, textAnchor: 'middle', fill: '#94a3b8', fontSize: 9.5 },
                `RC:${n.rootCauseScore.toFixed(2)} • ${n.anomalyCount} anom`
              )
            );
          })
        )
      ),
      // Selected Node Details or Propagation Summary
      React.createElement(
        'div',
        {
          style: {
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(51,65,85,0.7)',
            borderRadius: 6,
            padding: '6px 10px',
            fontSize: 11,
            color: '#cbd5e1',
          },
        },
        selectedNode
          ? `Node ${selectedNode}: ${selectedEdgesIn.length} upstream cause(s) [${selectedEdgesIn.map((e     ) => `${e.from}(+${e.lagSteps}t)`).join(', ') || 'none'}] • ${selectedEdgesOut.length} downstream impact(s) [${selectedEdgesOut.map((e     ) => `${e.to}(+${e.lagSteps}t)`).join(', ') || 'none'}]`
          : `${narrative}${propagationChains.length > 0 ? ` • Chain: ${propagationChains[0].join(' → ')}` : ''}`
      ),
      // Footer Badge
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, borderTop: '1px solid rgba(51,65,85,0.5)', paddingTop: 5 } },
        React.createElement('span', { style: { color: '#64748b' } }, 'Method: Directional Lagged Correlation Asymmetry (Granger-lite)'),
        React.createElement(
          'span',
          { style: { color: '#7dd3fc', background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.38)', borderRadius: 99, padding: '2px 8px', fontWeight: 600 } },
          badgeText
        )
      )
    );
  };
}
function registerCausalPanelOptions(builder     ) {
  return builder
    .addTextInput({ path: 'badgeText', name: 'Author Attribution Text', defaultValue: AUTHOR_BADGE })
    .addSliderInput({ path: 'maxCausalLag', name: 'Max Lag Steps', defaultValue: 8, settings: { min: 2, max: 16, step: 1 } })
    .addSliderInput({ path: 'minCorrelation', name: 'Min Directional Correlation', defaultValue: 0.25, settings: { min: 0.1, max: 0.8, step: 0.05 } });
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\grafana\plugins\kostuk-causal-graph-panel\src\module.ts
    return { createCausalGraphPanelComponent };
  })();

  const benchmarkPanelModule = (function () {
    /* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense AI Ablation & Coverage Benchmark Panel (Additional Grafana Panel #2)
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';
function createBenchmarkPanelComponent(React     , aiCore     ) {
  return function BenchmarkPanel(props     ) {
    const { width = 620, height = 380, options = {} } = props;
    const alpha = Number(options.alpha ?? 0.05);
    const badgeText = options.badgeText || AUTHOR_BADGE;
    const [selectedScenario, setSelectedScenario] = React.useState('all');

    const report = React.useMemo(() => aiCore.runAblationBenchmark({ alpha }), [alpha]);
    const metrics =
      selectedScenario === 'all'
        ? report.aggregateAblation
        : (report.scenarioResults.find((s     ) => s.scenario === selectedScenario)?.metrics ||
            report.aggregateAblation);

    const chartW = Math.max(360, width - 32);
    const chartH = Math.max(150, Math.min(210, height - 160));
    const padL = 38;
    const padR = 14;
    const padT = 14;
    const padB = 38;
    const plotW = chartW - padL - padR;
    const plotH = chartH - padT - padB;
    const groupW = plotW / Math.max(1, metrics.length);

    const downloadReport = () => {
      if (typeof document === 'undefined') return;
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aethersense-ablation-benchmark.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const shortLabel = (name        ) =>
      name
        .replace('Robust Z (MAD)', 'Robust Z')
        .replace('CUSUM Change-Point', 'CUSUM')
        .replace('Streaming Isolation', 'Isolation')
        .replace('Adaptive Conformal (ACI)', 'ACI')
        .replace('AetherSense Ensemble', 'Ensemble');

    return React.createElement(
      'div',
      {
        style: {
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #0b1120 0%, #111827 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 12,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          borderRadius: 8,
          overflow: 'hidden',
        },
      },
      // Header
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 } },
        React.createElement(
          'div',
          null,
          React.createElement('div', { style: { fontSize: 13, fontWeight: 700, color: '#f8fafc' } }, 'AI Ablation & Coverage Benchmark'),
          React.createElement(
            'div',
            { style: { fontSize: 11, color: '#94a3b8' } },
            `Mean ACI Coverage: ${(report.meanCoverage * 100).toFixed(1)}% (target ${((1 - alpha) * 100).toFixed(0)}%) • Root-Cause Acc: ${(report.rootCauseAccuracy * 100).toFixed(0)}% • ${report.meanRuntimeMs < 0.1 ? '<0.1' : report.meanRuntimeMs.toFixed(1)} ms`
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: 6, alignItems: 'center' } },
          React.createElement(
            'select',
            {
              value: selectedScenario,
              onChange: (e     ) => setSelectedScenario(e.target.value),
              style: {
                background: '#0f172a',
                color: '#f1f5f9',
                colorScheme: 'dark',
                border: '1px solid #475569',
                borderRadius: 5,
                padding: '3px 8px',
                fontSize: 11,
                height: 26,
                minWidth: 168,
                lineHeight: '18px',
              },
            },
            React.createElement('option', { value: 'all' }, 'All 6 Scenarios (Aggregate)'),
            ...report.scenarioResults.map((s     ) =>
              React.createElement('option', { key: s.scenario, value: s.scenario }, s.scenario)
            )
          ),
          React.createElement(
            'button',
            {
              onClick: downloadReport,
              style: {
                background: 'rgba(16,185,129,0.16)',
                border: '1px solid #10b981',
                color: '#6ee7b7',
                borderRadius: 5,
                padding: '3px 8px',
                fontSize: 11,
                cursor: 'pointer',
              },
            },
            'Export JSON'
          )
        )
      ),
      // Legend
      React.createElement(
        'div',
        { style: { display: 'flex', gap: 14, fontSize: 10.5, color: '#cbd5e1' } },
        React.createElement('span', null, React.createElement('span', { style: { color: '#38bdf8' } }, '■ '), 'Precision'),
        React.createElement('span', null, React.createElement('span', { style: { color: '#a855f7' } }, '■ '), 'Recall'),
        React.createElement('span', null, React.createElement('span', { style: { color: '#10b981' } }, '■ '), 'F1 Score')
      ),
      // Grouped Bar Chart
      React.createElement(
        'svg',
        { width: '100%', height: chartH, viewBox: `0 0 ${chartW} ${chartH}` },
        ...[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + plotH - t * plotH;
          return React.createElement(
            'g',
            { key: `yg-${t}` },
            React.createElement('line', { x1: padL, x2: chartW - padR, y1: y, y2: y, stroke: 'rgba(148,163,184,0.15)' }),
            React.createElement('text', { x: padL - 6, y: y + 3, textAnchor: 'end', fill: '#64748b', fontSize: 9.5 }, `${(t * 100).toFixed(0)}%`)
          );
        }),
        ...metrics.map((m     , idx        ) => {
          const gx = padL + idx * groupW;
          const bw = Math.min(20, Math.max(8, (groupW - 18) / 3));
          const startX = gx + (groupW - bw * 3 - 4) / 2;
          const bar = (val        , offset        , color        , title        ) => {
            const h = Math.max(2, val * plotH);
            return React.createElement(
              'rect',
              {
                x: startX + offset,
                y: padT + plotH - h,
                width: bw,
                height: h,
                rx: 3,
                fill: color,
              },
              React.createElement('title', null, `${m.detector} ${title}: ${(val * 100).toFixed(1)}%`)
            );
          };
          return React.createElement(
            'g',
            { key: `grp-${m.detector}` },
            bar(m.precision, 0, '#38bdf8', 'Precision'),
            bar(m.recall, bw + 2, '#a855f7', 'Recall'),
            bar(m.f1, (bw + 2) * 2, '#10b981', 'F1'),
            React.createElement(
              'text',
              { x: gx + groupW / 2, y: chartH - 20, textAnchor: 'middle', fill: '#cbd5e1', fontSize: 10, fontWeight: m.detector.includes('Ensemble') ? 700 : 500 },
              shortLabel(m.detector)
            ),
            React.createElement(
              'text',
              { x: gx + groupW / 2, y: chartH - 7, textAnchor: 'middle', fill: '#64748b', fontSize: 9 },
              `F1 ${(m.f1 * 100).toFixed(0)}%`
            )
          );
        })
      ),
      // Compact Scenario Status Pills
      React.createElement(
        'div',
        { style: { display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 10 } },
        ...report.scenarioResults.map((s     ) =>
          React.createElement(
            'span',
            {
              key: `pill-${s.scenario}`,
              onClick: () => setSelectedScenario(s.scenario),
              style: {
                cursor: 'pointer',
                padding: '2px 7px',
                borderRadius: 5,
                background: s.rootCauseCorrect ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                border: `1px solid ${s.rootCauseCorrect ? '#10b98166' : '#f59e0b66'}`,
                color: s.rootCauseCorrect ? '#6ee7b7' : '#fcd34d',
              },
            },
            `${s.rootCauseCorrect ? '✓' : '△'} ${s.scenario} (${(s.empiricalCoverage * 100).toFixed(0)}% cov)`
          )
        )
      ),
      // Footer Badge
      React.createElement(
        'div',
        { style: { marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, borderTop: '1px solid rgba(51,65,85,0.5)', paddingTop: 5 } },
        React.createElement('span', { style: { color: '#64748b' } }, 'Live reproducible benchmark (in-browser TS)'),
        React.createElement(
          'span',
          { style: { color: '#7dd3fc', background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.38)', borderRadius: 99, padding: '2px 8px', fontWeight: 600 } },
          badgeText
        )
      )
    );
  };
}
function registerBenchmarkPanelOptions(builder     ) {
  return builder
    .addTextInput({ path: 'badgeText', name: 'Author Attribution Text', defaultValue: AUTHOR_BADGE })
    .addSliderInput({ path: 'alpha', name: 'Target Miscoverage (α)', defaultValue: 0.05, settings: { min: 0.01, max: 0.25, step: 0.01 } });
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\grafana\plugins\kostuk-benchmark-panel\src\module.ts
    return { createBenchmarkPanelComponent };
  })();

  const supersetModule = (function () {
    /* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Apache Superset 4.1 Chart Component: Muhammet Enes Kostuk - AetherSense Chart
 * Runs the shared AetherSense AI engine (Ensemble + Adaptive Conformal Inference +
 * Causal Lag Discovery) directly inside Superset Explore & Dashboards.
 *
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */
function createSupersetKostukChart(React     , aiCore     ) {
  return function SupersetPluginChartKostuk(props     ) {
    const {
      width = 720,
      height = 380,
      data = [],
      headerText = 'Muhammet Enes Kostuk — AetherSense AI Telemetry',
      accentColor = '#38bdf8',
      alpha = 0.05,
      anomalyThreshold = 0.62,
      showConformalBand = true,
      enableWebSocket = false,
      wsUrl = 'ws://localhost:8091/ws',
      authorBadge = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026',
    } = props;

    const [hoverIdx, setHoverIdx] = React.useState(null                 );
    const [selectedMetricIdx, setSelectedMetricIdx] = React.useState(0);
    const [wsRecords, setWsRecords] = React.useState([]         );
    const [wsLive, setWsLive] = React.useState(false);

    React.useEffect(() => {
      if (!enableWebSocket || typeof WebSocket === 'undefined') {
        setWsLive(false);
        return undefined;
      }
      let active = true;
      let socket     ;
      try {
        socket = new WebSocket(wsUrl);
        socket.onopen = () => { if (active) setWsLive(true); };
        socket.onmessage = (evt     ) => {
          if (!active) return;
          try {
            const msg = JSON.parse(String(evt.data));
            if (msg.type === 'snapshot' && Array.isArray(msg.records)) {
              setWsRecords(msg.records.slice(-120));
            } else if (msg.type === 'telemetry' && msg.record) {
              setWsRecords((prev       ) => [...prev.slice(-119), msg.record]);
            }
          } catch {
            // ignore
          }
        };
        socket.onerror = () => { if (active) setWsLive(false); };
        socket.onclose = () => { if (active) setWsLive(false); };
      } catch {
        setWsLive(false);
      }
      return () => {
        active = false;
        if (socket && socket.readyState <= 1) socket.close();
      };
    }, [enableWebSocket, wsUrl]);

    const seriesList = React.useMemo(() => {
      if (enableWebSocket && wsRecords.length >= 16) {
        const keys = Object.keys(wsRecords[0].metrics || {});
        return keys.map((k) => ({
          name: k,
          points: wsRecords.map((r     ) => ({ timestamp: r.timestamp, value: Number(r.metrics[k] ?? 0) })),
        }));
      }
      if (Array.isArray(data) && data.length >= 8) {
        const sample = data[0] || {};
        const numericKeys = Object.keys(sample).filter(
          (k) => k !== 'timestamp' && k !== '__timestamp' && typeof Number(sample[k]) === 'number' && Number.isFinite(Number(sample[k]))
        );
        if (numericKeys.length > 0) {
          return numericKeys.slice(0, 6).map((k) => ({
            name: k,
            points: data.map((row     , i        ) => ({
              timestamp: Number(row.timestamp ?? row.__timestamp ?? Date.now() - (data.length - i) * 10000),
              value: Number(row[k] ?? 0),
            })),
          }));
        }
      }
      return aiCore.generateSyntheticDataset('cascading_failure', 120, 42).series;
    }, [data, enableWebSocket, wsRecords]);

    const analysis = React.useMemo(
      () => aiCore.analyzeMultiSeries(seriesList, { alpha, anomalyThreshold }),
      [seriesList, alpha, anomalyThreshold]
    );

    const safeIdx = Math.min(selectedMetricIdx, Math.max(0, analysis.series.length - 1));
    const current = analysis.series[safeIdx];
    const pts = current ? current.points : [];

    const chartW = Math.max(260, width - 28);
    const chartH = Math.max(130, height - 135);
    const padL = 46;
    const padR = 14;
    const padT = 12;
    const padB = 22;
    const plotW = Math.max(100, chartW - padL - padR);
    const plotH = Math.max(60, chartH - padT - padB);

    let yMin = 0;
    let yMax = 100;
    if (pts.length > 0) {
      const vals           = [];
      for (const p of pts) {
        vals.push(p.value, p.decomposition.expected);
        if (showConformalBand) vals.push(p.conformal.lower, p.conformal.upper);
      }
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      const pad = Math.max(1, (hi - lo) * 0.12);
      yMin = lo - pad;
      yMax = hi + pad;
    }
    const xOf = (i        ) => padL + (pts.length <= 1 ? 0 : (i / (pts.length - 1)) * plotW);
    const yOf = (v        ) => padT + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;
    const linePath = (arr          ) =>
      arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ');
    const bandPath =
      showConformalBand && pts.length > 1
        ? [
            ...pts.map((p     , i        ) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.conformal.upper).toFixed(1)}`),
            ...[...pts].reverse().map((p     , ri        ) => `L ${xOf(pts.length - 1 - ri).toFixed(1)} ${yOf(p.conformal.lower).toFixed(1)}`),
            'Z',
          ].join(' ')
        : '';

    const activeRoot = analysis.causal.nodes[0];

    return React.createElement(
      'div',
      {
        style: {
          width,
          height,
          background: 'linear-gradient(180deg, #0b1120 0%, #0f172a 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 14,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          borderRadius: 10,
          overflow: 'hidden',
        },
      },
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          React.createElement('span', { style: { fontSize: 13.5, fontWeight: 700, color: '#f8fafc' } }, headerText),
          React.createElement(
            'span',
            {
              style: {
                fontSize: 10,
                padding: '2px 7px',
                borderRadius: 99,
                background: wsLive ? 'rgba(16,185,129,0.2)' : 'rgba(56,189,248,0.16)',
                color: wsLive ? '#6ee7b7' : '#7dd3fc',
                border: `1px solid ${wsLive ? '#10b98166' : '#38bdf866'}`,
              },
            },
            wsLive ? '● WS LIVE' : 'SUPERSET 4.1 PLUGIN'
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
          ...analysis.series.map((s     , i        ) =>
            React.createElement(
              'button',
              {
                key: s.name,
                onClick: () => setSelectedMetricIdx(i),
                style: {
                  background: i === safeIdx ? `${accentColor}30` : 'rgba(30,41,59,0.85)',
                  color: i === safeIdx ? '#f8fafc' : '#94a3b8',
                  border: `1px solid ${i === safeIdx ? accentColor : '#334155'}`,
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  cursor: 'pointer',
                },
              },
              s.name
            )
          )
        )
      ),
      current
        ? React.createElement(
            'div',
            { style: { display: 'flex', gap: 14, fontSize: 11, color: '#cbd5e1', flexWrap: 'wrap' } },
            React.createElement('span', null, `Anomalies: `, React.createElement('strong', { style: { color: current.summary.anomalyCount > 0 ? '#fb7185' : '#6ee7b7' } }, current.summary.anomalyCount)),
            React.createElement('span', null, `ACI Coverage: `, React.createElement('strong', { style: { color: '#7dd3fc' } }, `${(current.summary.empiricalCoverage * 100).toFixed(1)}%`)),
            React.createElement('span', null, `Root Cause: `, React.createElement('strong', { style: { color: '#fbbf24' } }, activeRoot?.isRootCandidate ? activeRoot.name : 'Nominal')),
            React.createElement('span', null, `Compute: ${analysis.computedInMs.toFixed(1)} ms`)
          )
        : null,
      React.createElement(
        'div',
        { style: { position: 'relative', flex: 1, minHeight: 110 } },
        React.createElement(
          'svg',
          {
            width: '100%',
            height: '100%',
            viewBox: `0 0 ${chartW} ${chartH}`,
            preserveAspectRatio: 'none',
            onMouseMove: (e     ) => {
              if (pts.length === 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / Math.max(1, plotW)));
              setHoverIdx(Math.round(frac * (pts.length - 1)));
            },
            onMouseLeave: () => setHoverIdx(null),
          },
          ...[0, 0.5, 1].map((t) => {
            const v = yMin + t * (yMax - yMin);
            return React.createElement(
              'g',
              { key: `sg-${t}` },
              React.createElement('line', { x1: padL, x2: chartW - padR, y1: yOf(v), y2: yOf(v), stroke: 'rgba(148,163,184,0.14)' }),
              React.createElement('text', { x: padL - 6, y: yOf(v) + 3, textAnchor: 'end', fill: '#64748b', fontSize: 9.5 }, v.toFixed(0))
            );
          }),
          bandPath ? React.createElement('path', { d: bandPath, fill: `${accentColor}24`, stroke: `${accentColor}44` }) : null,
          pts.length > 0 ? React.createElement('path', { d: linePath(pts.map((p     ) => p.decomposition.expected)), fill: 'none', stroke: '#94a3b8', strokeDasharray: '4 3', strokeWidth: 1.2 }) : null,
          pts.length > 0 ? React.createElement('path', { d: linePath(pts.map((p     ) => p.value)), fill: 'none', stroke: accentColor, strokeWidth: 2.1 }) : null,
          ...pts.filter((p     ) => p.isAnomaly).map((p     ) =>
            React.createElement('circle', { key: `sa-${p.index}`, cx: xOf(p.index), cy: yOf(p.value), r: 4, fill: '#f43f5e', stroke: '#0f172a', strokeWidth: 1.2 })
          ),
          hoverIdx !== null && pts[hoverIdx]
            ? React.createElement('circle', { cx: xOf(hoverIdx), cy: yOf(pts[hoverIdx].value), r: 5, fill: '#f8fafc', stroke: accentColor, strokeWidth: 2 })
            : null
        ),
        hoverIdx !== null && pts[hoverIdx]
          ? React.createElement(
              'div',
              {
                style: {
                  position: 'absolute',
                  top: 6,
                  right: 12,
                  background: 'rgba(2,6,23,0.92)',
                  border: `1px solid ${accentColor}88`,
                  borderRadius: 6,
                  padding: '5px 8px',
                  fontSize: 10.5,
                  pointerEvents: 'none',
                },
              },
              `#${pts[hoverIdx].index} val=${pts[hoverIdx].value} | ACI=[${pts[hoverIdx].conformal.lower}, ${pts[hoverIdx].conformal.upper}] | Ens=${(pts[hoverIdx].ensembleScore * 100).toFixed(0)}%`
            )
          : null
      ),
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(51,65,85,0.55)', paddingTop: 6, fontSize: 10.5, gap: 8 } },
        React.createElement('span', { style: { color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, analysis.causal.narrative),
        React.createElement(
          'span',
          { style: { color: '#7dd3fc', background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.4)', borderRadius: 99, padding: '2px 8px', fontWeight: 600, whiteSpace: 'nowrap' } },
          authorBadge
        )
      )
    );
  };
}


//# sourceURL=C:\Users\ENES\OneDrive\Desktop\superset-chart-plugin\superset\superset-plugin-chart-kostuk\src\SupersetPluginChartKostuk.ts
    return { createSupersetKostukChart };
  })();

  global.AetherSenseStudio = {
    aiCore,
    dsModule,
    primaryPanelModule,
    causalPanelModule,
    benchmarkPanelModule,
    supersetModule,
  };
})(typeof window !== 'undefined' ? window : globalThis);
