import type { KostukChartFormData } from '../types.ts';

/**
 * Superset buildQuery hook: maps Explore control panel selections into
 * a Superset QueryContext object.
 */
export function buildQuery(formData: KostukChartFormData) {
  const { metrics = [], groupby = [], rowLimit = 200 } = formData;
  return {
    queries: [
      {
        columns: Array.isArray(groupby) ? groupby : [],
        metrics: Array.isArray(metrics) ? metrics : [],
        row_limit: Number(rowLimit) || 200,
        orderby: [] as unknown[],
      },
    ],
  };
}

export default buildQuery;
