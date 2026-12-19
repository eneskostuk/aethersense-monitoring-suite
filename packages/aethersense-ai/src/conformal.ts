import { clamp, conformalQuantile, sigmoid } from './stats.ts';
import type { ConformalInterval } from './types.ts';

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
export class AdaptiveConformalPredictor {
  private readonly targetAlpha: number;
  private readonly gamma: number;
  private readonly windowSize: number;
  private effectiveAlpha: number;
  private readonly nonconformityWindow: number[] = [];
  private totalEvaluated = 0;
  private totalCovered = 0;

  constructor(targetAlpha = 0.05, gamma = 0.025, windowSize = 80) {
    this.targetAlpha = clamp(targetAlpha, 0.01, 0.4);
    this.gamma = clamp(gamma, 0.001, 0.2);
    this.windowSize = Math.max(16, Math.floor(windowSize));
    this.effectiveAlpha = this.targetAlpha;
  }

  public predictAndUpdate(
    value: number,
    expected: number,
    scale: number,
    isWarmup: boolean
  ): { interval: ConformalInterval; score: number } {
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

  public getEmpiricalCoverage(): number {
    if (this.totalEvaluated === 0) {
      return 1 - this.targetAlpha;
    }
    return this.totalCovered / this.totalEvaluated;
  }
}
