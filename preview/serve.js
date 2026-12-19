'use strict';

/**
 * Local Preview Studio Server for AetherSense Grafana & Superset Plugins.
 * Pass --with-telemetry to start the live WebSocket/REST telemetry server alongside it.
 *
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.csv': 'text/csv; charset=utf-8',
};

function createPreviewServer(rootDir = __dirname) {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    let safePath = decodeURIComponent(reqUrl.pathname);
    if (safePath === '/') safePath = '/index.html';

    // Expose Superset PNG thumbnail too for the chart-picker preview card.
    let filePath;
    if (safePath === '/assets/superset-thumbnail.png') {
      filePath = path.join(rootDir, '..', 'superset', 'superset-plugin-chart-kostuk', 'src', 'images', 'thumbnail.png');
    } else if (safePath.startsWith('/assets/logo-')) {
      const slug = safePath.replace('/assets/logo-', '').replace('.svg', '');
      filePath = path.join(rootDir, '..', 'grafana', 'plugins', slug, 'src', 'img', 'logo.svg');
    } else {
      filePath = path.join(rootDir, safePath);
    }

    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(resolved).pipe(res);
  });
}

if (require.main === module) {
  const port = Number(process.env.PREVIEW_PORT || 8090);
  const wsPort = Number(process.env.PORT || 8091);
  const withTelemetry = process.argv.includes('--with-telemetry');

  if (withTelemetry) {
    const { createTelemetryServer } = require('../server/ws-telemetry-server.js');
    const telemetry = createTelemetryServer();
    telemetry.server.listen(wsPort, '0.0.0.0', () => {
      console.info(`[Telemetry] http://localhost:${wsPort}  |  ws://localhost:${wsPort}/ws`);
    });
  }

  const server = createPreviewServer(__dirname);
  server.listen(port, '0.0.0.0', () => {
    console.info(`[AetherSense Preview Studio] Open http://localhost:${port}`);
    console.info('[AetherSense Preview Studio] Developed by Muhammet Enes Kostuk (2024502162), Fall 2026');
  });
}

module.exports = { createPreviewServer };
