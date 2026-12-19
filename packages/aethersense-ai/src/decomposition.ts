import type { DecompositionStep } from './types.ts';

/**
 * Lightweight Online Seasonal-Trend Decomposition (STL-lite).
 * Uses EWMA trend estimation plus phase-bucket seasonal smoothing so
 * it runs in O(1) time per incoming telemetry tick in the browser.
 */
export class OnlineSeasonalDecomposer {
  private readonly seasonPeriod: number;
  private readonly ewmaAlpha: number;
  private readonly seasonalAlpha: number;
  private readonly seasonBuckets: number[];
  private readonly seasonCounts: number[];
  private trend = 0;
  private initialized = false;
  private stepCount = 0;

  constructor(seasonPeriod: number, ewmaAlpha: number, seasonalAlpha = 0.25) {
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
  public predict(): { expected: number; trend: number; seasonal: number } {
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
  public update(value: number, dampUpdate = false): DecompositionStep {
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

  private getSeasonalEstimate(index: number): number {
    if (this.seasonPeriod <= 1) {
      return 0;
    }
    const bucket = index % this.seasonPeriod;
    return this.seasonCounts[bucket] >= 1 ? this.seasonBuckets[bucket] : 0;
  }
}
