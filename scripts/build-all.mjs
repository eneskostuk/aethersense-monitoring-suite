import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function stripTsAndModules(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const stripped = stripTypeScriptTypes(raw, { mode: 'strip', sourceUrl: filePath });
  // Remove import statements (single-line and multi-line) and convert export declarations to local declarations.
  return stripped
    .replace(/^\s*import\s[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+[A-Za-z0-9_$]+\s*;?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, 'const __default_export__ = ')
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '')
    .replace(/^\s*export\s*\{[^}]*\}(?:\s*from\s+['"][^'"]+['"])?;?\s*$/gm, '')
    .replace(/^\s*export\s+\*\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    .trim();
}

function buildAiCoreCode() {
  const srcDir = path.join(ROOT, 'packages', 'aethersense-ai', 'src');
  const order = [
    'stats.ts',
    'decomposition.ts',
    'detectors.ts',
    'conformal.ts',
    'causal.ts',
    'ensemble.ts',
    'benchmark.ts',
  ];
  const chunks = order.map((file) => `// --- ${file} ---\n${stripTsAndModules(path.join(srcDir, file))}`);
  return `function createAetherSenseCore() {\n${chunks.join('\n\n')}\n  return {\n    AUTHOR_METADATA,\n    DEFAULT_ANALYSIS_CONFIG,\n    mergeConfig,\n    analyzeSeries,\n    analyzeMultiSeries,\n    discoverCausalGraph,\n    generateSyntheticDataset,\n    runAblationBenchmark,\n    robustScale,\n    conformalQuantile,\n    laggedCorrelation,\n    OnlineSeasonalDecomposer,\n    RobustZDetector,\n    CusumChangePointDetector,\n    StreamingIsolationDetector,\n    AdaptiveConformalPredictor,\n  };\n}`;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a crisp 240x160 RGBA PNG thumbnail showing an adaptive conformal band,
 * telemetry curve, and highlighted anomaly markers for Apache Superset's chart picker.
 */
function generateThumbnailPng(outPath) {
  const width = 240;
  const height = 160;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const row = y * (width * 4 + 1) + 1;
    const idx = row + x * 4;
    const alpha = a / 255;
    raw[idx] = Math.round(raw[idx] * (1 - alpha) + r * alpha);
    raw[idx + 1] = Math.round(raw[idx + 1] * (1 - alpha) + g * alpha);
    raw[idx + 2] = Math.round(raw[idx + 2] * (1 - alpha) + b * alpha);
    raw[idx + 3] = 255;
  };

  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0; // filter byte
    const t = y / height;
    const bgR = Math.round(11 + t * 8);
    const bgG = Math.round(17 + t * 10);
    const bgB = Math.round(32 + t * 16);
    for (let x = 0; x < width; x += 1) {
      const idx = row + 1 + x * 4;
      raw[idx] = bgR;
      raw[idx + 1] = bgG;
      raw[idx + 2] = bgB;
      raw[idx + 3] = 255;
    }
  }

  // Subtle horizontal gridlines
  for (let gy = 30; gy < height - 20; gy += 30) {
    for (let x = 16; x < width - 16; x += 2) {
      setPx(x, gy, 148, 163, 184, 38);
    }
  }

  // Curve + Adaptive Conformal Band + Anomaly spike
  for (let x = 16; x < width - 16; x += 1) {
    const u = (x - 16) / (width - 32);
    const base = 92 - 22 * Math.sin(u * Math.PI * 3.2) - u * 8;
    const bandHalf = 18 + 3 * Math.cos(u * Math.PI * 4);
    const spike = Math.exp(-(((u - 0.68) / 0.045) ** 2)) * 46;
    const valY = Math.round(base - spike);
    const upperY = Math.round(base - bandHalf);
    const lowerY = Math.round(base + bandHalf);

    for (let y = upperY; y <= lowerY; y += 1) {
      setPx(x, y, 56, 189, 248, 52);
    }
    for (let d = -1; d <= 1; d += 1) {
      setPx(x, valY + d, spike > 18 ? 244 : 56, spike > 18 ? 63 : 189, spike > 18 ? 94 : 248, 255);
    }
    setPx(x, upperY, 56, 189, 248, 140);
    setPx(x, lowerY, 56, 189, 248, 140);
  }

  // Glowing anomaly dot
  const ax = Math.round(16 + 0.68 * (width - 32));
  const ay = Math.round(92 - 22 * Math.sin(0.68 * Math.PI * 3.2) - 0.68 * 8 - 46);
  for (let dy = -12; dy <= 12; dy += 1) {
    for (let dx = -12; dx <= 12; dx += 1) {
      const dist = Math.hypot(dx, dy);
      if (dist <= 5) setPx(ax + dx, ay + dy, 244, 63, 94, 255);
      else if (dist <= 11) setPx(ax + dx, ay + dy, 244, 63, 94, 70);
    }
  }

  // Border frame
  for (let x = 0; x < width; x += 1) {
    setPx(x, 0, 56, 189, 248, 120);
    setPx(x, height - 1, 56, 189, 248, 120);
  }
  for (let y = 0; y < height; y += 1) {
    setPx(0, y, 56, 189, 248, 120);
    setPx(width - 1, y, 56, 189, 248, 120);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);

  ensureDir(path.dirname(outPath));
  fs.writeFileSync(outPath, png);
}

function copyPluginAssets(pluginRoot) {
  const srcDir = path.join(pluginRoot, 'src');
  const distDir = path.join(pluginRoot, 'dist');
  ensureDir(path.join(distDir, 'img'));
  fs.copyFileSync(path.join(srcDir, 'plugin.json'), path.join(distDir, 'plugin.json'));
  const logoSrc = path.join(srcDir, 'img', 'logo.svg');
  if (fs.existsSync(logoSrc)) {
    fs.copyFileSync(logoSrc, path.join(distDir, 'img', 'logo.svg'));
  }
}

function buildGrafanaPlugins(aiCoreCode) {
  const plugins = [
    {
      id: 'kostuk-aethersense-datasource',
      kind: 'datasource',
      wrap: (code) => `define(['react', '@grafana/data', '@grafana/ui', '@grafana/runtime'], function(React, grafanaData) {
  'use strict';
  ${aiCoreCode}
  const __aiCore = createAetherSenseCore();
  ${code}
  const DataSource = createAetherSenseDataSourceClass(grafanaData, __aiCore);
  const ConfigEditor = createConfigEditor(React);
  const QueryEditor = createQueryEditor(React);
  const plugin = new grafanaData.DataSourcePlugin(DataSource)
    .setConfigEditor(ConfigEditor)
    .setQueryEditor(QueryEditor);
  return { plugin, DataSource, ConfigEditor, QueryEditor, parseCsvTelemetry };
});
`,
    },
    {
      id: 'kostuk-aethersense-panel',
      kind: 'panel',
      wrap: (code) => `define(['react', '@grafana/data', '@grafana/ui', '@grafana/runtime'], function(React, grafanaData) {
  'use strict';
  ${aiCoreCode}
  const __aiCore = createAetherSenseCore();
  ${code}
  const AetherSensePanel = createAetherSensePanelComponent(React, __aiCore);
  const plugin = new grafanaData.PanelPlugin(AetherSensePanel).setPanelOptions(registerAetherSensePanelOptions);
  return { plugin, AetherSensePanel, extractNamedSeriesFromFrames, readFieldArray };
});
`,
    },
    {
      id: 'kostuk-causal-graph-panel',
      kind: 'panel',
      wrap: (code) => `define(['react', '@grafana/data', '@grafana/ui', '@grafana/runtime'], function(React, grafanaData) {
  'use strict';
  ${aiCoreCode}
  const __aiCore = createAetherSenseCore();
  ${code}
  const CausalGraphPanel = createCausalGraphPanelComponent(React, __aiCore);
  const plugin = new grafanaData.PanelPlugin(CausalGraphPanel).setPanelOptions(registerCausalPanelOptions);
  return { plugin, CausalGraphPanel };
});
`,
    },
    {
      id: 'kostuk-benchmark-panel',
      kind: 'panel',
      wrap: (code) => `define(['react', '@grafana/data', '@grafana/ui', '@grafana/runtime'], function(React, grafanaData) {
  'use strict';
  ${aiCoreCode}
  const __aiCore = createAetherSenseCore();
  ${code}
  const BenchmarkPanel = createBenchmarkPanelComponent(React, __aiCore);
  const plugin = new grafanaData.PanelPlugin(BenchmarkPanel).setPanelOptions(registerBenchmarkPanelOptions);
  return { plugin, BenchmarkPanel };
});
`,
    },
  ];

  const rawCodes = {};
  for (const p of plugins) {
    const pluginRoot = path.join(ROOT, 'grafana', 'plugins', p.id);
    const code = stripTsAndModules(path.join(pluginRoot, 'src', 'module.ts'));
    rawCodes[p.id] = code;
    copyPluginAssets(pluginRoot);
    fs.writeFileSync(path.join(pluginRoot, 'dist', 'module.js'), p.wrap(code), 'utf8');
    console.info(`[build] Built Grafana ${p.kind}: grafana/plugins/${p.id}/dist/module.js`);
  }
  return rawCodes;
}

function buildSupersetPlugin(aiCoreCode) {
  const pkgRoot = path.join(ROOT, 'superset', 'superset-plugin-chart-kostuk');
  const srcRoot = path.join(pkgRoot, 'src');

  ensureDir(path.join(srcRoot, 'ai'));
  ensureDir(path.join(pkgRoot, 'esm'));
  ensureDir(path.join(pkgRoot, 'lib'));

  // 1. Standalone PNG thumbnail
  generateThumbnailPng(path.join(srcRoot, 'images', 'thumbnail.png'));

  // 2. Embedded AI core for standalone Superset container builds
  fs.writeFileSync(
    path.join(srcRoot, 'ai', 'aethersense-core.js'),
    `/* Auto-generated from packages/aethersense-ai/src */\n${aiCoreCode}\nexport const aiCore = createAetherSenseCore();\nexport default aiCore;\n`,
    'utf8'
  );

  const typesCode = stripTsAndModules(path.join(srcRoot, 'types.ts'));
  const buildQueryCode = stripTsAndModules(path.join(srcRoot, 'plugin', 'buildQuery.ts'));
  const controlPanelCode = stripTsAndModules(path.join(srcRoot, 'plugin', 'controlPanel.ts'));
  const transformPropsCode = stripTsAndModules(path.join(srcRoot, 'plugin', 'transformProps.ts'));
  const chartCode = stripTsAndModules(path.join(srcRoot, 'SupersetPluginChartKostuk.ts'));

  // 3. ESM bundle (for Superset Webpack / Vite)
  const esmBundle = `/* Auto-generated ESM build for superset-plugin-chart-kostuk */
import React from 'react';
import { t, ChartMetadata, ChartPlugin } from '@superset-ui/core';
import thumbnail from '../src/images/thumbnail.png';
${aiCoreCode}
const __aiCore = createAetherSenseCore();
${typesCode}
${buildQueryCode}
${controlPanelCode}
${transformPropsCode}
${chartCode}
const SupersetPluginChartKostukComponent = createSupersetKostukChart(React, __aiCore);
export class SupersetPluginChartKostuk extends ChartPlugin {
  constructor() {
    const metadata = new ChartMetadata({
      category: t('AI & Telemetry'),
      description: t('AetherSense client-side Adaptive Conformal anomaly detection, causal root-cause explainer, and live WebSocket telemetry chart. Developed by Muhammet Enes Kostuk (2024502162), Fall 2026.'),
      name: t(CHART_DISPLAY_NAME),
      tags: [t('AI'), t('Anomaly'), t('Conformal'), t('WebSocket'), t('Time Series'), t('MIS 233')],
      thumbnail,
    });
    super({
      buildQuery,
      controlPanel,
      loadChart: async () => SupersetPluginChartKostukComponent,
      metadata,
      transformProps,
    });
  }
}
export { buildQuery, controlPanel, transformProps, AUTHOR_BADGE, CHART_DISPLAY_NAME, SupersetPluginChartKostukComponent };
export default SupersetPluginChartKostuk;
`;
  fs.writeFileSync(path.join(pkgRoot, 'esm', 'index.js'), esmBundle, 'utf8');

  // 4. CommonJS bundle (for Node / Jest / older bundlers)
  const cjsBundle = `'use strict';
/* Auto-generated CommonJS build for superset-plugin-chart-kostuk */
${aiCoreCode}
const __aiCore = createAetherSenseCore();
${typesCode}
${buildQueryCode}
${controlPanelCode}
${transformPropsCode}
${chartCode}
module.exports = {
  AUTHOR_BADGE,
  CHART_DISPLAY_NAME,
  buildQuery,
  controlPanel,
  transformProps,
  createSupersetKostukChart,
  aiCore: __aiCore,
};
`;
  fs.writeFileSync(path.join(pkgRoot, 'lib', 'index.js'), cjsBundle, 'utf8');
  console.info('[build] Built Superset 4.1 plugin: esm/index.js, lib/index.js, src/images/thumbnail.png');
  return chartCode;
}

function buildPreviewBundle(aiCoreCode, grafanaCodes, supersetChartCode) {
  const vendorDir = path.join(ROOT, 'preview', 'vendor');
  ensureDir(vendorDir);

  const bundle = `/* Auto-generated Live Preview Studio bundle — loads exact compiled plugins! */
(function (global) {
  'use strict';
  ${aiCoreCode}
  const aiCore = createAetherSenseCore();

  const dsModule = (function () {
    ${grafanaCodes['kostuk-aethersense-datasource']}
    return { createAetherSenseDataSourceClass, parseCsvTelemetry };
  })();

  const primaryPanelModule = (function () {
    ${grafanaCodes['kostuk-aethersense-panel']}
    return { createAetherSensePanelComponent, extractNamedSeriesFromFrames };
  })();

  const causalPanelModule = (function () {
    ${grafanaCodes['kostuk-causal-graph-panel']}
    return { createCausalGraphPanelComponent };
  })();

  const benchmarkPanelModule = (function () {
    ${grafanaCodes['kostuk-benchmark-panel']}
    return { createBenchmarkPanelComponent };
  })();

  const supersetModule = (function () {
    ${supersetChartCode}
    return { createSupersetKostukChart };
  })();

  global.AetherSenseStudio = {
    aiCore,
    dsModule,
    primaryPanelModule,
    causalPanelModule,
    benchmarkPanelModule,
    supersetModule,
  };
})(typeof window !== 'undefined' ? window : globalThis);
`;
  fs.writeFileSync(path.join(vendorDir, 'aethersense-studio-bundle.js'), bundle, 'utf8');
  console.info('[build] Built Live Preview bundle: preview/vendor/aethersense-studio-bundle.js');
}

function main() {
  console.info('=== Building AetherSense Suite (Grafana + Superset + AI Core + Preview) ===');
  const aiCoreCode = buildAiCoreCode();
  const grafanaCodes = buildGrafanaPlugins(aiCoreCode);
  const supersetChartCode = buildSupersetPlugin(aiCoreCode);
  buildPreviewBundle(aiCoreCode, grafanaCodes, supersetChartCode);
  console.info('=== Build complete ===');
}

main();
