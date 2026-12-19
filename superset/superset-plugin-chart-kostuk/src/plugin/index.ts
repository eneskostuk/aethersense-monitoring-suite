import { t, ChartMetadata, ChartPlugin } from '@superset-ui/core';
import buildQuery from './buildQuery';
import controlPanel from './controlPanel';
import transformProps from './transformProps';
import thumbnail from '../images/thumbnail.png';

/**
 * Superset 4.1 Chart Plugin registration.
 * Per course assignment requirement, the chart display name prominently features
 * the student's own full name: "Muhammet Enes Kostuk - AetherSense Chart".
 */
export default class SupersetPluginChartKostuk extends ChartPlugin {
  constructor() {
    const metadata = new ChartMetadata({
      category: t('AI & Telemetry'),
      description: t(
        'AetherSense client-side Adaptive Conformal anomaly detection, causal root-cause explainer, and live WebSocket telemetry chart. Developed by Muhammet Enes Kostuk (2024502162), Fall 2026.'
      ),
      name: t('Muhammet Enes Kostuk - AetherSense Chart'),
      tags: [t('AI'), t('Anomaly'), t('Conformal'), t('WebSocket'), t('Time Series'), t('MIS 233')],
      thumbnail,
    });

    super({
      buildQuery,
      controlPanel,
      loadChart: () => import('../SupersetPluginChartKostuk'),
      metadata,
      transformProps,
    });
  }
}
