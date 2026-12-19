export const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';
export const CHART_DISPLAY_NAME = 'Muhammet Enes Kostuk - AetherSense Chart';

export interface SupersetDataRow {
  [key: string]: string | number | boolean | null | undefined;
}

export interface KostukChartFormData {
  metrics?: unknown[];
  groupby?: string[];
  headerText?: string;
  accentColor?: string;
  alpha?: number;
  anomalyThreshold?: number;
  showConformalBand?: boolean;
  enableWebSocket?: boolean;
  wsUrl?: string;
  authorBadge?: string;
  timeGrainSqla?: string;
  rowLimit?: number;
}

export interface KostukChartProps {
  width: number;
  height: number;
  data: SupersetDataRow[];
  headerText: string;
  accentColor: string;
  alpha: number;
  anomalyThreshold: number;
  showConformalBand: boolean;
  enableWebSocket: boolean;
  wsUrl: string;
  authorBadge: string;
}
