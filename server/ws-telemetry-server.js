'use strict';

/**
 * AetherSense Live Telemetry Server (WebSocket RFC 6455 + REST JSON + CSV + Fault Injection)
 * Zero external dependencies — built purely on Node.js core modules (http, crypto, fs, path).
 *
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 * MIS 233.01 Advanced Web Development, Bogazici University
 */

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const VALID_SCENARIOS = new Set([
  'normal',
  'spike',
  'step_shift',
  'drift',
  'oscillation',
  'cascading_failure',
]);

function encodeWsFrame(payload, opcode = 0x01) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, data]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const firstByte = buffer[offset];
    const secondByte = buffer[offset + 1];
    const opcode = firstByte & 0x0f;
    const isMasked = (secondByte & 0x80) !== 0;
    let payloadLen = secondByte & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskLen = isMasked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buffer.length) break;

    let maskKey = null;
    if (isMasked) {
      maskKey = buffer.subarray(cursor, cursor + 4);
      cursor += 4;
    }

    const payload = Buffer.from(buffer.subarray(cursor, cursor + payloadLen));
    if (maskKey) {
      for (let i = 0; i < payload.length; i += 1) {
        payload[i] ^= maskKey[i % 4];
      }
    }

    messages.push({ opcode, payload });
    offset = cursor + payloadLen;
  }

  return { messages, remaining: buffer.subarray(offset) };
}

function gaussian() {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function round(v, d = 3) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

class TelemetrySimulator {
  constructor() {
    this.tickCount = 0;
    this.activeScenario = 'normal';
    this.scenarioAge = 0;
    this.scenarioDuration = 36;
    this.paused = false;
    this.history = [];
    this.maxHistory = 240;

    // Seed initial healthy baseline history so newly connected dashboards look rich immediately.
    const now = Date.now();
    for (let i = 100; i >= 1; i -= 1) {
      this.history.push(this.generatePoint(now - i * 1000, 'normal', 0));
    }
  }

  inject(scenario, duration = 34) {
    const clean = VALID_SCENARIOS.has(scenario) ? scenario : 'cascading_failure';
    this.activeScenario = clean;
    this.scenarioAge = 0;
    this.scenarioDuration = Math.max(8, Math.min(120, Number(duration) || 34));
    return {
      scenario: this.activeScenario,
      duration: this.scenarioDuration,
      startedAt: new Date().toISOString(),
    };
  }

  generatePoint(timestamp, scenario, age) {
    const t = this.tickCount;
    this.tickCount += 1;
    const seasonal = Math.sin((2 * Math.PI * t) / 24);

    let db = 18 + 3.4 * seasonal + gaussian() * 1.2;
    let cpu = 42 + 5.8 * seasonal + gaussian() * 1.7;
    let latency = 85 + 10.5 * seasonal + gaussian() * 2.8;
    let errorRate = 0.6 + 0.14 * seasonal + gaussian() * 0.08;
    let isFaultActive = false;

    if (scenario === 'spike' && age < 6) {
      isFaultActive = true;
      if (age <= 2) db += 36;
      if (age >= 1 && age <= 4) latency += 98;
      if (age >= 2 && age <= 4) errorRate += 4.3;
    } else if (scenario === 'step_shift') {
      isFaultActive = true;
      db += 22;
      if (age >= 2) latency += 62;
      if (age >= 3) errorRate += 2.8;
    } else if (scenario === 'drift') {
      isFaultActive = true;
      const ramp = age * 1.1;
      cpu += ramp;
      if (age >= 2) latency += ramp * 2.6;
      if (age >= 6) errorRate += ramp * 0.16;
    } else if (scenario === 'oscillation') {
      isFaultActive = true;
      const wave = Math.sin((age * Math.PI) / 2.4);
      cpu += wave * 25;
      latency += Math.sin(((age - 1.5) * Math.PI) / 2.4) * 68;
      errorRate += Math.max(0, wave) * 2.1;
    } else if (scenario === 'cascading_failure') {
      isFaultActive = true;
      const s1 = Math.min(1, (age + 1) / 4);
      db += 34 * s1 + Math.max(0, gaussian() * 2.6);
      if (age >= 2) {
        const s2 = Math.min(1, (age - 1) / 4);
        cpu += 29 * s2 + Math.max(0, gaussian() * 2.1);
      }
      if (age >= 4) {
        const s3 = Math.min(1, (age - 3) / 3);
        latency += 130 * s3 + Math.max(0, gaussian() * 7);
      }
      if (age >= 6) {
        const s4 = Math.min(1, (age - 5) / 3);
        errorRate += 6.2 * s4 + Math.max(0, gaussian() * 0.35);
      }
    }

    return {
      timestamp,
      isoTime: new Date(timestamp).toISOString(),
      scenario,
      faultActive: isFaultActive,
      metrics: {
        db_queue_depth: round(Math.max(0, db), 2),
        cpu_usage_pct: round(Math.min(100, Math.max(0, cpu)), 2),
        api_latency_ms: round(Math.max(5, latency), 2),
        error_rate_pct: round(Math.max(0, errorRate), 3),
      },
    };
  }

  step() {
    const point = this.generatePoint(Date.now(), this.activeScenario, this.scenarioAge);
    if (this.activeScenario !== 'normal') {
      this.scenarioAge += 1;
      if (this.scenarioAge >= this.scenarioDuration) {
        this.activeScenario = 'normal';
        this.scenarioAge = 0;
      }
    }
    this.history.push(point);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    return point;
  }

  getHistorySlice(points = 120) {
    const count = Math.max(10, Math.min(this.maxHistory, Number(points) || 120));
    return this.history.slice(-count);
  }
}

function toCsv(records) {
  const header = 'timestamp,isoTime,scenario,db_queue_depth,cpu_usage_pct,api_latency_ms,error_rate_pct';
  const rows = records.map((r) =>
    [
      r.timestamp,
      r.isoTime,
      r.scenario,
      r.metrics.db_queue_depth,
      r.metrics.cpu_usage_pct,
      r.metrics.api_latency_ms,
      r.metrics.error_rate_pct,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

function createTelemetryServer(options = {}) {
  const intervalMs = Math.max(200, Number(options.intervalMs || process.env.TICK_MS || 1000));
  const sim = new TelemetrySimulator();
  const wsClients = new Set();

  const sendJson = (res, status, body) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(body, null, 2));
  };

  const broadcast = (messageObj) => {
    const frame = encodeWsFrame(JSON.stringify(messageObj), 0x01);
    for (const socket of wsClients) {
      if (socket.destroyed || !socket.writable) {
        wsClients.delete(socket);
        continue;
      }
      try {
        socket.write(frame);
      } catch {
        wsClients.delete(socket);
      }
    }
  };

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      });
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'aethersense-ws-telemetry',
        author: 'Muhammet Enes Kostuk (2024502162)',
        activeScenario: sim.activeScenario,
        wsClients: wsClients.size,
        historyPoints: sim.history.length,
        uptimeSeconds: Math.round(process.uptime()),
      });
      return;
    }

    if (pathname === '/api/sample.csv') {
      const csvPath = path.join(__dirname, 'sample-data.csv');
      if (fs.existsSync(csvPath)) {
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(fs.readFileSync(csvPath, 'utf8'));
      } else {
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(toCsv(sim.getHistorySlice(120)));
      }
      return;
    }

    if (pathname === '/api/sample.json') {
      const jsonPath = path.join(__dirname, 'sample-data.json');
      if (fs.existsSync(jsonPath)) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(fs.readFileSync(jsonPath, 'utf8'));
      } else {
        sendJson(res, 200, { records: sim.getHistorySlice(120) });
      }
      return;
    }

    if (pathname === '/api/telemetry') {
      const points = Number(reqUrl.searchParams.get('points') || 120);
      const format = (reqUrl.searchParams.get('format') || 'json').toLowerCase();
      const metric = reqUrl.searchParams.get('metric');
      const slice = sim.getHistorySlice(points);

      if (format === 'csv') {
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(toCsv(slice));
        return;
      }

      if (metric) {
        const filtered = slice.map((r) => ({
          timestamp: r.timestamp,
          isoTime: r.isoTime,
          value: r.metrics[metric] ?? null,
          scenario: r.scenario,
        }));
        sendJson(res, 200, {
          metric,
          author: 'Muhammet Enes Kostuk (2024502162)',
          activeScenario: sim.activeScenario,
          data: filtered,
        });
        return;
      }

      sendJson(res, 200, {
        author: 'Muhammet Enes Kostuk (2024502162)',
        activeScenario: sim.activeScenario,
        paused: sim.paused,
        count: slice.length,
        records: slice,
      });
      return;
    }

    if (pathname === '/api/inject') {
      const handleInject = (scenario, duration) => {
        const result = sim.inject(scenario, duration);
        broadcast({ type: 'scenario_changed', ...result });
        sendJson(res, 200, {
          ok: true,
          author: 'Muhammet Enes Kostuk (2024502162), Fall 2026',
          ...result,
        });
      };

      if (req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            const parsed = body ? JSON.parse(body) : {};
            handleInject(
              parsed.scenario || reqUrl.searchParams.get('scenario') || 'cascading_failure',
              parsed.duration || reqUrl.searchParams.get('duration') || 34
            );
          } catch {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body' });
          }
        });
      } else {
        handleInject(
          reqUrl.searchParams.get('scenario') || 'cascading_failure',
          reqUrl.searchParams.get('duration') || 34
        );
      }
      return;
    }

    if (pathname === '/api/reset') {
      sim.inject('normal', 1);
      sim.activeScenario = 'normal';
      sim.scenarioAge = 0;
      broadcast({ type: 'scenario_changed', scenario: 'normal' });
      sendJson(res, 200, {
        ok: true,
        author: 'Muhammet Enes Kostuk (2024502162), Fall 2026',
        activeScenario: 'normal',
      });
      return;
    }

    sendJson(res, 404, {
      error: 'Not Found',
      endpoints: [
        '/health',
        '/api/telemetry?points=120&format=json|csv&metric=api_latency_ms',
        '/api/sample.json',
        '/api/sample.csv',
        '/api/inject?scenario=cascading_failure',
        '/api/reset',
        'ws://<host>:<port>/ws',
      ],
    });
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }
    const accept = crypto
      .createHash('sha1')
      .update(key + WS_MAGIC_GUID)
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ];
    socket.write(headers.join('\r\n'));

    wsClients.add(socket);

    // Push snapshot immediately so the client renders full history + conformal bands on frame 0.
    socket.write(
      encodeWsFrame(
        JSON.stringify({
          type: 'snapshot',
          author: 'Muhammet Enes Kostuk (2024502162)',
          activeScenario: sim.activeScenario,
          paused: sim.paused,
          records: sim.getHistorySlice(120),
        }),
        0x01
      )
    );

    let recvBuffer = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      recvBuffer = Buffer.concat([recvBuffer, chunk]);
      const decoded = decodeWsFrames(recvBuffer);
      recvBuffer = decoded.remaining;

      for (const frame of decoded.messages) {
        if (frame.opcode === 0x08) {
          // Close handshake
          try {
            socket.write(encodeWsFrame(Buffer.alloc(0), 0x08));
          } catch {
            // ignore
          }
          socket.end();
          wsClients.delete(socket);
          return;
        }
        if (frame.opcode === 0x09) {
          // Ping -> Pong
          socket.write(encodeWsFrame(frame.payload, 0x0a));
          continue;
        }
        if (frame.opcode === 0x01) {
          try {
            const cmd = JSON.parse(frame.payload.toString('utf8'));
            if (cmd.type === 'inject') {
              const res = sim.inject(cmd.scenario, cmd.duration);
              broadcast({ type: 'scenario_changed', ...res });
            } else if (cmd.type === 'pause') {
              sim.paused = true;
              broadcast({ type: 'state', paused: true });
            } else if (cmd.type === 'resume') {
              sim.paused = false;
              broadcast({ type: 'state', paused: false });
            } else if (cmd.type === 'ping') {
              socket.write(encodeWsFrame(JSON.stringify({ type: 'pong', ts: Date.now() }), 0x01));
            }
          } catch {
            // Ignore malformed client messages cleanly.
          }
        }
      }
    });

    socket.on('close', () => wsClients.delete(socket));
    socket.on('error', () => wsClients.delete(socket));
  });

  const timer = setInterval(() => {
    if (sim.paused) return;
    const tick = sim.step();
    broadcast({ type: 'telemetry', record: tick });
  }, intervalMs);

  server.on('close', () => {
    clearInterval(timer);
    for (const s of wsClients) {
      s.destroy();
    }
    wsClients.clear();
  });

  return { server, simulator: sim, wsClients, stop: () => new Promise((r) => server.close(r)) };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8091);
  const { server } = createTelemetryServer();
  server.listen(port, '0.0.0.0', () => {
    console.info(`[AetherSense WS Telemetry] Listening on http://localhost:${port} and ws://localhost:${port}/ws`);
    console.info('[AetherSense WS Telemetry] Developed by Muhammet Enes Kostuk (2024502162), Fall 2026');
  });
}

module.exports = { createTelemetryServer, encodeWsFrame, decodeWsFrames, TelemetrySimulator };
