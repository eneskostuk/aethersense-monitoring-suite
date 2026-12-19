import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const errors = [];
const checks = [];

function check(label, cond, detail = '') {
  if (cond) {
    checks.push(`PASS  ${label}`);
  } else {
    errors.push(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

// 1. Verify all 4 Grafana plugins
const grafanaPlugins = [
  'kostuk-aethersense-datasource',
  'kostuk-aethersense-panel',
  'kostuk-causal-graph-panel',
  'kostuk-benchmark-panel',
];

for (const id of grafanaPlugins) {
  const dir = path.join(ROOT, 'grafana', 'plugins', id);
  const srcJsonPath = path.join(dir, 'src', 'plugin.json');
  const distJsonPath = path.join(dir, 'dist', 'plugin.json');
  const distModPath = path.join(dir, 'dist', 'module.js');
  const distLogoPath = path.join(dir, 'dist', 'img', 'logo.svg');

  check(`Grafana ${id}: src/plugin.json exists`, fs.existsSync(srcJsonPath));
  check(`Grafana ${id}: dist/plugin.json exists`, fs.existsSync(distJsonPath));
  check(`Grafana ${id}: dist/module.js exists`, fs.existsSync(distModPath));
  check(`Grafana ${id}: dist/img/logo.svg exists`, fs.existsSync(distLogoPath));

  if (fs.existsSync(distJsonPath)) {
    const pj = JSON.parse(fs.readFileSync(distJsonPath, 'utf8'));
    check(`Grafana ${id}: plugin.json id matches`, pj.id === id, `got ${pj.id}`);
    check(
      `Grafana ${id}: plugin.json includes student name`,
      JSON.stringify(pj).includes('Muhammet Enes Kostuk')
    );
  }
  if (fs.existsSync(distModPath)) {
    const mod = fs.readFileSync(distModPath, 'utf8');
    check(`Grafana ${id}: dist/module.js is AMD formatted`, mod.startsWith("define(['react'"));
    check(
      `Grafana ${id}: dist/module.js renders student name & ID`,
      mod.includes('Muhammet Enes Kostuk') && mod.includes('2024502162')
    );
  }
}

// 2. Verify Grafana dashboard JSON & provisioning
const dashPath = path.join(ROOT, 'grafana', 'provisioning', 'dashboards', 'aethersense-dashboard.json');
check('Grafana dashboard JSON exists and parses', fs.existsSync(dashPath));
if (fs.existsSync(dashPath)) {
  const dash = JSON.parse(fs.readFileSync(dashPath, 'utf8'));
  check('Dashboard contains >= 4 panels (custom DS + built-in TestData)', Array.isArray(dash.panels) && dash.panels.length >= 4);
}

// 3. Verify Superset 4.1 plugin & integration files
const supersetDir = path.join(ROOT, 'superset', 'superset-plugin-chart-kostuk');
check('Superset esm/index.js exists', fs.existsSync(path.join(supersetDir, 'esm', 'index.js')));
check('Superset lib/index.js exists', fs.existsSync(path.join(supersetDir, 'lib', 'index.js')));
check('Superset src/images/thumbnail.png exists', fs.existsSync(path.join(supersetDir, 'src', 'images', 'thumbnail.png')));
check('Superset docker-compose.patch.yml exists', fs.existsSync(path.join(ROOT, 'superset', 'integration', 'docker-compose.patch.yml')));
check('Superset MainPreset.patch.js exists', fs.existsSync(path.join(ROOT, 'superset', 'integration', 'MainPreset.patch.js')));
const supIndex = fs.readFileSync(path.join(supersetDir, 'src', 'plugin', 'index.ts'), 'utf8');
check('Superset chart metadata name is student name', supIndex.includes("Muhammet Enes Kostuk - AetherSense Chart"));

// 4. Verify WebSocket server & Docker Compose
check('WebSocket telemetry server exists', fs.existsSync(path.join(ROOT, 'server', 'ws-telemetry-server.js')));
check('Sample CSV dataset exists', fs.existsSync(path.join(ROOT, 'server', 'sample-data.csv')));
check('Sample JSON dataset exists', fs.existsSync(path.join(ROOT, 'server', 'sample-data.json')));
check('docker-compose.yml exists', fs.existsSync(path.join(ROOT, 'docker-compose.yml')));
check('GitHub Actions CI workflow exists', fs.existsSync(path.join(ROOT, '.github', 'workflows', 'ci.yml')));

// 5. Verify Preview Studio
check('Preview Studio index.html exists', fs.existsSync(path.join(ROOT, 'preview', 'index.html')));
check('Preview Studio compiled bundle exists', fs.existsSync(path.join(ROOT, 'preview', 'vendor', 'aethersense-studio-bundle.js')));

console.info(`Submission Verification: ${checks.length} passed, ${errors.length} failed.`);
if (errors.length > 0) {
  errors.forEach((e) => console.error(e));
  process.exit(1);
}
console.info('All submission integrity checks PASSED!');
