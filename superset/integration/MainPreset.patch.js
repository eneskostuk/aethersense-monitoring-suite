/**
 * Patch snippet for: /app/superset-frontend/src/visualizations/presets/MainPreset.js
 * Matches MIS 233.01 Final Project PDF, page 9.
 */

// 1. Add import at top alongside existing chart plugin imports:
import { SupersetPluginChartKostuk } from 'superset-plugin-chart-kostuk';

// 2. Add plugin registration inside constructor() -> plugins: [ ... ]:
new SupersetPluginChartKostuk().configure({ key: 'ext-kostuk-aethersense' }),
