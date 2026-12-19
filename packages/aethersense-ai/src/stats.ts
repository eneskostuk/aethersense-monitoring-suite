/**
 * Numerically stable statistical primitives for client-side time-series AI.
 */

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
  }
  return sum / values.length;
}

export function variance(values: readonly number[], sampleMean?: number): number {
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

export function stdDev(values: readonly number[], sampleMean?: number): number {
  return Math.sqrt(Math.max(0, variance(values, sampleMean)));
}

export function median(values: readonly number[]): number {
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
export function robustScale(values: readonly number[]): { med: number; mad: number; sigma: number } {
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
export function conformalQuantile(scores: readonly number[], alpha: number): number {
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

export function sigmoid(x: number): number {
  if (x >= 20) {
    return 1;
  }
  if (x <= -20) {
    return 0;
  }
  return 1 / (1 + Math.exp(-x));
}

export function pearsonCorrelation(xs: readonly number[], ys: readonly number[]): number {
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
export function laggedCorrelation(
  source: readonly number[],
  target: readonly number[],
  lag: number
): number {
  const n = Math.min(source.length, target.length);
  if (lag < 0 || n - lag < 8) {
    return 0;
  }
  const xs: number[] = [];
  const ys: number[] = [];
  for (let t = lag; t < n; t += 1) {
    xs.push(source[t - lag]);
    ys.push(target[t]);
  }
  return pearsonCorrelation(xs, ys);
}

/**
 * Approximate two-sided confidence [0, 1] for Pearson r via Fisher z-transform.
 */
export function correlationConfidence(r: number, n: number): number {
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

export function roundTo(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Deterministic PRNG (Mulberry32) so research benchmarks are 100% reproducible.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleGaussian(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
