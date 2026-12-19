import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildQuery } from '../src/plugin/buildQuery.ts';
import { controlPanel } from '../src/plugin/controlPanel.ts';
import { transformProps } from '../src/plugin/transformProps.ts';
import { AUTHOR_BADGE, CHART_DISPLAY_NAME } from '../src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('Superset chart display name and author badge contain student full name and ID', () => {
  assert.match(CHART_DISPLAY_NAME, /Muhammet Enes Kostuk/);
  assert.match(AUTHOR_BADGE, /Muhammet Enes Kostuk/);
  assert.match(AUTHOR_BADGE, /2024502162/);

  const pluginIndexSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'plugin', 'index.ts'), 'utf8');
  assert.match(pluginIndexSrc, /name:\s*t\('Muhammet Enes Kostuk - AetherSense Chart'\)/);
});

test('buildQuery maps metrics, groupby, and rowLimit correctly', () => {
  const ctx = buildQuery({ metrics: ['avg_latency'], groupby: ['service'], rowLimit: 150 });
  assert.equal(ctx.queries.length, 1);
  assert.deepEqual(ctx.queries[0].metrics, ['avg_latency']);
  assert.deepEqual(ctx.queries[0].columns, ['service']);
  assert.equal(ctx.queries[0].row_limit, 150);
});

test('controlPanel exposes AetherSense AI and live WebSocket sections', () => {
  const labels = controlPanel.controlPanelSections.map((s) => s.label);
  assert.ok(labels.includes('Query'));
  assert.ok(labels.includes('AetherSense AI & Author'));
  assert.ok(labels.includes('Live WebSocket Telemetry'));
});

test('transformProps clamps alpha/threshold and keeps attribution badge', () => {
  const props = transformProps({
    width: 800,
    height: 450,
    formData: { alpha: 0.99, anomalyThreshold: 0.1, accentColor: '#10b981' },
    queriesData: [{ data: [{ timestamp: 1, api_latency_ms: 95 }] }],
  });
  assert.equal(props.width, 800);
  assert.equal(props.height, 450);
  assert.equal(props.alpha, 0.3);
  assert.equal(props.anomalyThreshold, 0.35);
  assert.equal(props.accentColor, '#10b981');
  assert.equal(props.data.length, 1);
  assert.match(props.authorBadge, /Muhammet Enes Kostuk/);
});

test('Superset built ESM, CJS, and thumbnail PNG artifacts exist', () => {
  const pkgRoot = path.join(__dirname, '..');
  assert.ok(fs.existsSync(path.join(pkgRoot, 'esm', 'index.js')), 'esm/index.js missing');
  assert.ok(fs.existsSync(path.join(pkgRoot, 'lib', 'index.js')), 'lib/index.js missing');
  assert.ok(fs.existsSync(path.join(pkgRoot, 'src', 'images', 'thumbnail.png')), 'thumbnail.png missing');
});
