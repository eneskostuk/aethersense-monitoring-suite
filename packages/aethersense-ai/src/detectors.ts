import { clamp, robustScale, sigmoid, mean, stdDev } from './stats.ts';

/**
 * Robust residual Z-score detector backed by sliding median & MAD.
 */
export class RobustZDetector {
  private readonly window: number[] = [];
  private readonly maxWindow: number;

  constructor(maxWindow = 64) {
    this.maxWindow = Math.max(12, maxWindow);
  }

  public score(residual: number): { rawZ: number; normalized: number; scale: number } {
    if (this.window.length < 6) {
      return { rawZ: 0, normalized: 0, scale: Math.max(Math.abs(residual), 1e-6) };
    }
    const { med, sigma } = robustScale(this.window);
    const rawZ = Math.abs(residual - med) / sigma;
    // Map Z in [0, 6+] smoothly into [0, 1], with Z=3.0 around 0.65.
    const normalized = clamp(sigmoid((rawZ - 2.65) * 1.35), 0, 1);
    return { rawZ, normalized, scale: sigma };
  }

  public update(residual: number, damp = false): void {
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
export class CusumChangePointDetector {
  private pos = 0;
  private neg = 0;
  private readonly slackK: number;
  private readonly thresholdH: number;
  private cooldown = 0;

  constructor(slackK = 0.55, thresholdH = 4.2) {
    this.slackK = slackK;
    this.thresholdH = thresholdH;
  }

  public step(standardizedResidual: number): {
    score: number;
    pos: number;
    neg: number;
    isChangePoint: boolean;
  } {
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
export class StreamingIsolationDetector {
  private readonly reservoir: [number, number, number][] = [];
  private readonly maxReservoir: number;
  private readonly projections: [number, number, number][];
  private prevValue: number | null = null;
  private readonly recentValues: number[] = [];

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

  public scoreAndUpdate(value: number, residual: number, scale: number): number {
    const safeScale = Math.max(scale, 1e-6);
    const delta = this.prevValue === null ? 0 : value - this.prevValue;
    this.prevValue = value;

    this.recentValues.push(value);
    if (this.recentValues.length > 10) {
      this.recentValues.shift();
    }
    const localVol =
      this.recentValues.length >= 4 ? stdDev(this.recentValues) / safeScale : 1.0;

    const feat: [number, number, number] = [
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
        const refVals: number[] = [];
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
