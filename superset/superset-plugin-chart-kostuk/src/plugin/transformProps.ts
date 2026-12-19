import { AUTHOR_BADGE } from '../types.ts';
import type { KostukChartFormData, KostukChartProps, SupersetDataRow } from '../types.ts';

interface SupersetRawChartProps {
  width?: number;
  height?: number;
  formData?: KostukChartFormData;
  queriesData?: Array<{ data?: SupersetDataRow[] }>;
}

/**
 * Superset transformProps: converts Superset query response + formData
 * into strongly typed props for SupersetPluginChartKostuk.
 */
export function transformProps(chartProps: SupersetRawChartProps): KostukChartProps {
  const { width = 720, height = 380, formData = {}, queriesData = [] } = chartProps;
  const rows = Array.isArray(queriesData[0]?.data) ? (queriesData[0].data as SupersetDataRow[]) : [];

  return {
    width: Math.max(240, Number(width) || 720),
    height: Math.max(200, Number(height) || 380),
    data: rows,
    headerText: formData.headerText || 'Muhammet Enes Kostuk — AetherSense AI Telemetry',
    accentColor: formData.accentColor || '#38bdf8',
    alpha: Math.max(0.01, Math.min(0.3, Number(formData.alpha ?? 0.05) || 0.05)),
    anomalyThreshold: Math.max(0.35, Math.min(0.95, Number(formData.anomalyThreshold ?? 0.62) || 0.62)),
    showConformalBand: formData.showConformalBand !== false,
    enableWebSocket: formData.enableWebSocket === true,
    wsUrl: formData.wsUrl || 'ws://localhost:8091/ws',
    authorBadge: formData.authorBadge || AUTHOR_BADGE,
  };
}

export default transformProps;
