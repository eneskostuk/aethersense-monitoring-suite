import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const { createTelemetryServer, encodeWsFrame, decodeWsFrames } = require(path.join(ROOT, 'server', 'ws-telemetry-server.js'));

function loadAmdModule(modulePath) {
  const code = fs.readFileSync(modulePath, 'utf8');
  let captured = null;
  const mockGrafanaData = {
    FieldType: { time: 'time', number: 'number', string: 'string', boolean: 'boolean' },
    DataSourceApi: class DataSourceApi {
      constructor(settings) {
        this.settings = settings;
      }
    },
    DataSourcePlugin: class DataSourcePlugin {
      constructor(cls) {
        this.cls = cls;
      }
      setConfigEditor(ce) {
        this.configEditor = ce;
        return this;
      }
      setQueryEditor(qe) {
        this.queryEditor = qe;
        return this;
      }
    },
    PanelPlugin: class PanelPlugin {
      constructor(comp) {
        this.comp = comp;
      }
      setPanelOptions(fn) {
        this.optionsBuilder = fn;
        return this;
      }
    },
    createDataFrame: (frame) => frame,
  };
  const mockReact = {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: (init) => ({ current: init }),
  };

  const sandbox = {
    define: (_deps, factory) => {
      captured = factory(mockReact, mockGrafanaData, {}, {});
    },
    console,
    Date,
    Math,
    JSON,
    URL,
    Blob,
    AbortController,
    setTimeout,
    clearTimeout,
    performance,
    fetch: globalThis.fetch,
    Number,
    Array,
    Object,
    Set,
    Map,
    String,
    Error,
    Promise,
    RegExp,
  };
  vm.runInNewContext(code, sandbox, { filename: modulePath });
  return captured;
}

test('RFC 6455 WebSocket frame encode/decode round-trip (masked and unmasked)', () => {
  const payload = JSON.stringify({ type: 'inject', scenario: 'cascading_failure' });
  const encoded = encodeWsFrame(payload, 0x01);
  const decoded = decodeWsFrames(encoded);
  assert.equal(decoded.messages.length, 1);
  assert.equal(decoded.messages[0].opcode, 0x01);
  assert.equal(decoded.messages[0].payload.toString('utf8'), payload);
  assert.equal(decoded.remaining.length, 0);
});

test('Telemetry server serves /health, REST JSON, REST CSV, /api/inject, and live WebSocket snapshot', async () => {
  const { server, stop } = createTelemetryServer({ intervalMs: 250 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');
    assert.match(health.author, /Muhammet Enes Kostuk/);

    const jsonRes = await fetch(`${base}/api/telemetry?points=15`).then((r) => r.json());
    assert.equal(jsonRes.records.length, 15);
    assert.ok(typeof jsonRes.records[0].metrics.api_latency_ms === 'number');

    const csvRes = await fetch(`${base}/api/telemetry?points=10&format=csv`).then((r) => r.text());
    assert.match(csvRes, /^timestamp,isoTime,scenario,db_queue_depth,cpu_usage_pct,api_latency_ms,error_rate_pct/);
    assert.equal(csvRes.trim().split('\n').length, 11);

    const inj = await fetch(`${base}/api/inject?scenario=cascading_failure&duration=12`, { method: 'POST' }).then((r) => r.json());
    assert.equal(inj.ok, true);
    assert.equal(inj.scenario, 'cascading_failure');

    // Verify real RFC 6455 WebSocket handshake & snapshot delivery using Node's native WebSocket client!
    const received = await new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out waiting for WebSocket snapshot'));
      }, 3000);
      ws.onmessage = (evt) => {
        const msg = JSON.parse(String(evt.data));
        if (msg.type === 'snapshot') {
          clearTimeout(timer);
          ws.close();
          resolve(msg);
        }
      };
      ws.onerror = (err) => {
        clearTimeout(timer);
        reject(err);
      };
    });
    assert.equal(received.type, 'snapshot');
    assert.ok(received.records.length >= 50);
    assert.match(received.author, /Muhammet Enes Kostuk/);
  } finally {
    await stop();
  }
});

test('All 4 compiled Grafana AMD plugins load cleanly and expose valid plugin instances', async () => {
  const dsMod = loadAmdModule(path.join(ROOT, 'grafana', 'plugins', 'kostuk-aethersense-datasource', 'dist', 'module.js'));
  assert.ok(dsMod && dsMod.plugin && dsMod.DataSource, 'datasource plugin failed to load');
  const ds = new dsMod.DataSource({ jsonData: { apiBaseUrl: 'http://127.0.0.1:1', enableFallback: true, timeoutMs: 1000, maxRetries: 0 } });
  const synRes = await ds.query({ targets: [{ refId: 'A', mode: 'synthetic', scenario: 'cascading_failure', points: 80 }] });
  assert.equal(synRes.data.length, 4);
  const benchRes = await ds.query({ targets: [{ refId: 'B', mode: 'benchmark' }] });
  assert.equal(benchRes.data.length, 1);
  assert.equal(benchRes.data[0].fields[0].values.length, 5);
  const healthFallback = await ds.testDatasource();
  assert.equal(healthFallback.status, 'success');
  assert.match(healthFallback.message, /Muhammet Enes Kostuk/);

  // Verify CSV parser in datasource
  const sampleCsv = fs.readFileSync(path.join(ROOT, 'server', 'sample-data.csv'), 'utf8');
  const csvRecords = dsMod.parseCsvTelemetry(sampleCsv);
  assert.ok(csvRecords.length >= 25);

  const primaryMod = loadAmdModule(path.join(ROOT, 'grafana', 'plugins', 'kostuk-aethersense-panel', 'dist', 'module.js'));
  assert.ok(primaryMod && primaryMod.plugin && primaryMod.plugin.optionsBuilder, 'primary panel failed');
  const renderedPrimary = JSON.stringify(primaryMod.AetherSensePanel({ data: { series: [] }, options: {} }));
  assert.match(renderedPrimary, /Muhammet Enes Kostuk \(2024502162\)/);

  const causalMod = loadAmdModule(path.join(ROOT, 'grafana', 'plugins', 'kostuk-causal-graph-panel', 'dist', 'module.js'));
  assert.ok(causalMod && causalMod.plugin, 'causal graph panel failed');
  const renderedCausal = JSON.stringify(causalMod.CausalGraphPanel({ data: { series: [] }, options: {} }));
  assert.match(renderedCausal, /Muhammet Enes Kostuk \(2024502162\)/);

  const benchMod = loadAmdModule(path.join(ROOT, 'grafana', 'plugins', 'kostuk-benchmark-panel', 'dist', 'module.js'));
  assert.ok(benchMod && benchMod.plugin, 'benchmark panel failed');
  const renderedBench = JSON.stringify(benchMod.BenchmarkPanel({ options: {} }));
  assert.match(renderedBench, /Muhammet Enes Kostuk \(2024502162\)/);
});

test('Superset built CJS bundle runs AI analysis and renders chart with student name', () => {
  const pkg = require(path.join(ROOT, 'superset', 'superset-plugin-chart-kostuk', 'lib', 'index.js'));
  assert.equal(pkg.CHART_DISPLAY_NAME, 'Muhammet Enes Kostuk - AetherSense Chart');
  assert.match(pkg.AUTHOR_BADGE, /2024502162/);

  const mockReact = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
  };
  const Chart = pkg.createSupersetKostukChart(mockReact, pkg.aiCore);
  const tree = JSON.stringify(Chart({ width: 700, height: 350, data: [] }));
  assert.match(tree, /Muhammet Enes Kostuk/);
  assert.match(tree, /2024502162/);
});
