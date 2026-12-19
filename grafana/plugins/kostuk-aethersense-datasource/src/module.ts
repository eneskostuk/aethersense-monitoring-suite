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

export interface AetherSenseDataSourceOptions {
  apiBaseUrl?: string;
  wsUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  enableFallback?: boolean;
}

export interface AetherSenseQuery {
  refId: string;
  mode?: 'synthetic' | 'rest_json' | 'rest_csv' | 'websocket' | 'benchmark';
  scenario?: 'normal' | 'spike' | 'step_shift' | 'drift' | 'oscillation' | 'cascading_failure';
  metric?: 'all' | 'db_queue_depth' | 'cpu_usage_pct' | 'api_latency_ms' | 'error_rate_pct';
  points?: number;
  aggregation?: 'raw' | 'avg' | 'sum' | 'min' | 'max' | 'p95';
  resampleBucket?: number;
  thresholdFilter?: number | null;
  outputFormat?: 'timeseries' | 'table';
  customUrl?: string;
  hide?: boolean;
}

const DEFAULT_API_BASE = 'http://localhost:8091';
const DEFAULT_WS_URL = 'ws://localhost:8091/ws';
const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';

export function parseCsvTelemetry(csvText: string): Array<{
  timestamp: number;
  scenario: string;
  metrics: Record<string, number>;
}> {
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

  const records: Array<{ timestamp: number; scenario: string; metrics: Record<string, number> }> = [];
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
    const metrics: Record<string, number> = {};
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

function aggregateValues(vals: number[], agg: string): number {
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
  timestamps: number[],
  values: number[],
  aggregation: string,
  bucketSize: number,
  threshold: number | null | undefined
): { timestamps: number[]; values: number[] } {
  let ts = timestamps;
  let vs = values;

  const bucket = Math.max(1, Math.floor(Number(bucketSize) || 1));
  if (aggregation !== 'raw' && bucket > 1) {
    const rTs: number[] = [];
    const rVs: number[] = [];
    for (let i = 0; i < vs.length; i += bucket) {
      const slice = vs.slice(i, i + bucket);
      rTs.push(ts[Math.min(ts.length - 1, i + slice.length - 1)]);
      rVs.push(Math.round(aggregateValues(slice, aggregation) * 1000) / 1000);
    }
    ts = rTs;
    vs = rVs;
  }

  if (typeof threshold === 'number' && Number.isFinite(threshold)) {
    const fTs: number[] = [];
    const fVs: number[] = [];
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

async function fetchWithRetry(url: string, timeoutMs: number, maxRetries: number): Promise<Response> {
  let lastErr: unknown = new Error('Request failed');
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

export function createAetherSenseDataSourceClass(grafanaData: any, aiCore: any) {
  const { DataSourceApi, FieldType, createDataFrame } = grafanaData;

  return class AetherSenseDataSource extends DataSourceApi {
    private readonly apiBaseUrl: string;
    private readonly wsUrl: string;
    private readonly timeoutMs: number;
    private readonly maxRetries: number;
    private readonly enableFallback: boolean;
    private wsBuffer: Array<{ timestamp: number; scenario: string; metrics: Record<string, number> }> = [];
    private ws: WebSocket | null = null;
    private wsConnected = false;

    constructor(instanceSettings: any) {
      super(instanceSettings);
      const json: AetherSenseDataSourceOptions = instanceSettings.jsonData || {};
      this.apiBaseUrl = (json.apiBaseUrl || DEFAULT_API_BASE).replace(/\/$/, '');
      this.wsUrl = json.wsUrl || DEFAULT_WS_URL;
      this.timeoutMs = Number(json.timeoutMs || 5000);
      this.maxRetries = Number(json.maxRetries ?? 1);
      this.enableFallback = json.enableFallback !== false;
    }

    private ensureWebSocket(): void {
      if (typeof WebSocket === 'undefined') return;
      if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
      try {
        const socket = new WebSocket(this.wsUrl);
        socket.onopen = () => {
          this.wsConnected = true;
        };
        socket.onmessage = (evt: MessageEvent) => {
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

    private recordsToFrames(
      records: Array<{ timestamp: number; scenario?: string; metrics: Record<string, number> }>,
      target: AetherSenseQuery,
      sourceLabel: string
    ): any[] {
      if (records.length === 0) return [];
      const selectedMetric = target.metric || 'all';
      const allKeys = Object.keys(records[0].metrics || {});
      const keys =
        selectedMetric !== 'all' && allKeys.includes(selectedMetric)
          ? [selectedMetric]
          : allKeys;

      const format = target.outputFormat || 'timeseries';
      if (format === 'table') {
        const fields: any[] = [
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

      const frames: any[] = [];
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

    async query(options: any): Promise<{ data: any[]; state?: string }> {
      const targets: AetherSenseQuery[] = (options.targets || []).filter((t: AetherSenseQuery) => !t.hide);
      const data: any[] = [];
      const errors: string[] = [];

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
                  { name: 'Detector', type: FieldType.string, values: report.aggregateAblation.map((m: any) => m.detector) },
                  { name: 'Precision', type: FieldType.number, values: report.aggregateAblation.map((m: any) => m.precision) },
                  { name: 'Recall', type: FieldType.number, values: report.aggregateAblation.map((m: any) => m.recall) },
                  { name: 'F1', type: FieldType.number, values: report.aggregateAblation.map((m: any) => m.f1) },
                  { name: 'FPR', type: FieldType.number, values: report.aggregateAblation.map((m: any) => m.fpr) },
                  { name: 'Mean Delay', type: FieldType.number, values: report.aggregateAblation.map((m: any) => m.meanDetectionDelay ?? 0) },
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
                  ? json.data.map((d: any) => ({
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
              ? ds.series.filter((s: any) => s.name === target.metric)
              : ds.series;

          if ((target.outputFormat || 'timeseries') === 'table') {
            const first = selected[0] || ds.series[0];
            const fields: any[] = [
              { name: 'Time', type: FieldType.time, values: first.points.map((p: any) => p.timestamp) },
              { name: 'scenario', type: FieldType.string, values: first.points.map(() => scenario) },
            ];
            for (const s of selected) {
              fields.push({ name: s.name, type: FieldType.number, values: s.points.map((p: any) => p.value) });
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
                s.points.map((p: any) => p.timestamp),
                s.points.map((p: any) => p.value),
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
        } catch (err: any) {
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
                    { name: 'Time', type: FieldType.time, values: s.points.map((p: any) => p.timestamp) },
                    { name: s.name, type: FieldType.number, values: s.points.map((p: any) => p.value) },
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

    async testDatasource(): Promise<{ status: string; message: string }> {
      try {
        const res = await fetchWithRetry(`${this.apiBaseUrl}/health`, Math.min(this.timeoutMs, 3000), 0);
        const body = await res.json();
        return {
          status: 'success',
          message: `Connected to AetherSense Telemetry Server (${body.status}, WS clients: ${body.wsClients}, scenario: ${body.activeScenario}). ${AUTHOR_BADGE}`,
        };
      } catch (err: any) {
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

export function createConfigEditor(React: any) {
  return function ConfigEditor(props: any) {
    const { options, onOptionsChange } = props;
    const json: AetherSenseDataSourceOptions = options.jsonData || {};

    const update = (patch: Partial<AetherSenseDataSourceOptions>) => {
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
          onChange: (e: any) => update({ apiBaseUrl: e.target.value }),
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
          onChange: (e: any) => update({ wsUrl: e.target.value }),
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
            onChange: (e: any) => update({ timeoutMs: Number(e.target.value) }),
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
            onChange: (e: any) => update({ maxRetries: Number(e.target.value) }),
          })
        )
      ),
      React.createElement(
        'label',
        { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' } },
        React.createElement('input', {
          type: 'checkbox',
          checked: json.enableFallback !== false,
          onChange: (e: any) => update({ enableFallback: e.target.checked }),
        }),
        'Enable graceful offline fallback to synthetic fault telemetry when REST/WebSocket server is unreachable'
      )
    );
  };
}

export function createQueryEditor(React: any) {
  return function QueryEditor(props: any) {
    const { query, onChange, onRunQuery } = props;
    const q: AetherSenseQuery = {
      mode: 'synthetic',
      scenario: 'cascading_failure',
      metric: 'all',
      points: 140,
      aggregation: 'raw',
      resampleBucket: 2,
      outputFormat: 'timeseries',
      ...query,
    };

    const setField = (patch: Partial<AetherSenseQuery>, run = true) => {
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
              onChange: (e: any) => setField({ mode: e.target.value }),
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
              onChange: (e: any) => setField({ scenario: e.target.value }),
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
              onChange: (e: any) => setField({ metric: e.target.value }),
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
              onChange: (e: any) => setField({ aggregation: e.target.value }),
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
            onChange: (e: any) => setField({ points: Number(e.target.value) }, false),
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
              onChange: (e: any) => setField({ outputFormat: e.target.value }),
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
              onChange: (e: any) => setField({ customUrl: e.target.value }, false),
              onBlur: () => onRunQuery && onRunQuery(),
            })
          )
        : null,
      React.createElement('div', { style: { fontSize: 11, color: '#64748b' } }, AUTHOR_BADGE)
    );
  };
}
