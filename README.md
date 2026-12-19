# AetherSense: Client-Side Conformal Anomaly Detection & Causal Root-Cause Telemetry Suite

[![AetherSense CI](https://github.com/eneskostuk/aethersense-monitoring-suite/actions/workflows/ci.yml/badge.svg)](https://github.com/eneskostuk/aethersense-monitoring-suite/actions/workflows/ci.yml)

**Course:** MIS 233.01 Advanced Web Development — Boğaziçi University  
**Term:** Fall 2026  
**Author (Solo):** **Muhammet Enes Kostuk**  
**Student No:** `2024502162`  
**Mandatory Visible Attribution:** `Developed by Muhammet Enes Kostuk (2024502162), Fall 2026`  
**Superset Chart Display Name:** `Muhammet Enes Kostuk - AetherSense Chart`  
**GitHub Repository:** https://github.com/eneskostuk/aethersense-monitoring-suite  
**YouTube Demo Video (1:30 Full HD):** https://youtu.be/4scASvM4or0

---

## Executive Summary

**AetherSense** is an end-to-end monitoring, observability, and **client-side research AI** plugin suite built for **both Grafana and Apache Superset 4.1**. Rather than relying on opaque cloud LLM APIs or brittle static thresholds, AetherSense executes a lightweight, zero-dependency, mathematically grounded statistical AI engine **directly inside the browser**:

1. **Online Seasonal-Trend Decomposition (STL-lite)** — separates nominal periodic load from true residuals in $O(1)$ per tick.
2. **4-Detector Anomaly Ensemble** — Robust Z (Median/MAD), Two-Sided CUSUM Change-Point Detection, Streaming Half-Space/Projection Isolation Scoring, and **Adaptive Conformal Inference (ACI)** (Gibbs & Candès, 2021) prediction intervals with distribution-free coverage calibration.
3. **Cross-Metric Granger-Style Causal Lag DAG** — discovers directed lead-lag propagation edges (`db_queue_depth -> cpu_usage_pct -> api_latency_ms -> error_rate_pct`) to pinpoint the probable root cause and propagation delay.
4. **Live WebSocket Telemetry Server (RFC 6455)** — streams real-time multi-metric telemetry with interactive fault injection (`spike`, `step_shift`, `drift`, `oscillation`, `cascading_failure`), plus REST JSON and CSV endpoints.

---

## Explicit Bonus Points Claimed

Per the assignment instructions (*"If you think you deserve a bonus, please indicate it in the documentation."*), this repository intentionally satisfies **every rubric category**:

| Rubric Category | Guide Pts | Status | Where It Is Implemented |
|---|---:|---|---|
| **Required: Plugin loads + student name visible** | **90%** | Implemented | Every Grafana plugin (`dist/module.js`, `plugin.json`) & Superset chart (`src/plugin/index.ts`, UI badge) prominently shows `Muhammet Enes Kostuk (2024502162), Fall 2026`. |
| **Datasource usage** | 1 | Implemented | Dashboard Panel #4 consumes Grafana's built-in `testdata` datasource alongside custom DS ([aethersense-dashboard.json](grafana/provisioning/dashboards/aethersense-dashboard.json)). |
| **Datasource ops** | 1 / 3 / 5 | Implemented (5) | 5 query modes (`websocket`, `rest_json`, `rest_csv`, `synthetic`, `benchmark`), metric selector, aggregation (`raw`/`avg`/`sum`/`min`/`max`/`p95`), resampling bucket, threshold filter, `timeseries`/`table` output, timeout/retry, graceful offline fallback, and health check. |
| **Datasource add** | 5 | Implemented | Full Grafana Data Source Plugin: [`grafana/plugins/kostuk-aethersense-datasource`](grafana/plugins/kostuk-aethersense-datasource/). |
| **Panel ops** | 1–15 | Implemented | 11 panel configuration options, 3 display modes (`telemetry`, `scores`, `residuals`), metric switcher, responsive SVG layout, shaded ACI bands, hover crosshair tooltips, click-to-inspect drawer, live WS fault injection, and JSON/CSV export. |
| **Additional panel** | +1 each | Implemented (+2) | **2 extra distinct Grafana panel plugins**: `kostuk-causal-graph-panel` (interactive DAG) and `kostuk-benchmark-panel` (live ablation study & coverage monitor). |
| **AI (Client-Side)** | 1–10 | Implemented | Zero-dependency TS engine [`packages/aethersense-ai`](packages/aethersense-ai/) with STL-lite, Robust Z/MAD, CUSUM, Streaming Isolation, ACI conformal bands, Granger-style causal lag DAG, and NL diagnostic explainer. |
| **VBB (Very Big Bonus)** | Qualitative | Addressed | Original distribution-free **ACI + Causal Lag Root-Cause** formulation, reproducible ablation benchmark (`npm run benchmark`), honest error analysis, and academic methodology write-up ([docs/RESEARCH_METHODOLOGY.md](docs/RESEARCH_METHODOLOGY.md)). |
| **WebSocket** | 5 | Implemented | Zero-dependency RFC 6455 WebSocket server ([server/ws-telemetry-server.js](server/ws-telemetry-server.js)) + live WS streaming inside Grafana DataSource, Primary Panel, and Superset Chart Plugin. |
| **Superset** | 5 | Implemented | Complete Apache Superset 4.1 chart plugin ([superset/superset-plugin-chart-kostuk](superset/superset-plugin-chart-kostuk/)) + generated PNG thumbnail + exact PDF-matching integration patches ([superset/integration](superset/integration/)). |
| **Test** | 1 | Implemented | 17 automated unit & integration tests across AI core, WebSocket/REST server, all 4 compiled Grafana AMD plugins, Superset CJS/TS plugin, and Preview Studio (`npm test` — 17/17 passing). |
| **Good code** | 1–3 | Implemented | Strict TypeScript (`tsconfig.base.json`), modular shared package architecture, ESLint & Prettier configs, zero external runtime dependencies, error boundaries, and CI workflow. |
| **Documentation** | 1 | Implemented | Complete README, research methodology paper, Superset guide, submission checklist, exported dashboard JSON, and demo script. |
| **GitHub** | 1 | Implemented | Public repository: https://github.com/eneskostuk/aethersense-monitoring-suite with `.gitignore`, `LICENSE`, and GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)). |
| **YouTube** | 1 | Implemented | 90-second Full HD demo video published on YouTube: https://youtu.be/4scASvM4or0 (script in [docs/DEMO_VIDEO_SCRIPT.md](docs/DEMO_VIDEO_SCRIPT.md)). |

---

## System Architecture

```mermaid
flowchart LR
    WS["Live Telemetry Server\n(Node RFC 6455 WS + REST JSON/CSV)\n:8091"] --> DS["Grafana DataSource\nkostuk-aethersense-datasource"]
    WS --> P1["Primary Grafana Panel\nkostuk-aethersense-panel"]
    WS --> SUP["Apache Superset 4.1 Chart\nsuperset-plugin-chart-kostuk"]
    TD["Grafana Built-in\nTestData Source"] --> P1B["Primary Panel\n(Existing DS Demo)"]
    DS --> P1
    DS --> P2["Additional Panel #1\nkostuk-causal-graph-panel"]
    DS --> P3["Additional Panel #2\nkostuk-benchmark-panel"]
    AI["Shared Client-Side AI Core\n@aethersense/ai-core\n(STL-lite + MAD + CUSUM +\nIsolation + ACI + Causal DAG)"] -.-> P1
    AI -.-> P2
    AI -.-> P3
    AI -.-> SUP
    AI -.-> DS
```

---

## Reproducible AI Benchmark Results

Generated by executing `node scripts/run-benchmark.mjs` across 6 deterministic labeled fault scenarios (`normal`, `spike`, `step_shift`, `drift`, `oscillation`, `cascading_failure`), post-warmup (saved in [docs/benchmark-results.json](docs/benchmark-results.json)):

- **Nominal Target Coverage:** `95.0%` ($\alpha = 0.05$)
- **Measured Mean ACI Empirical Coverage:** **`92.85%`**
- **Root-Cause Identification Accuracy:** **`66.7%`** (4/6 scenarios; exact on `normal`, `step_shift`, `oscillation`, `cascading_failure`)
- **Mean Client-Side Compute Latency:** **`19.50 ms`** per 4-metric scenario (real-time 60 fps-safe inside browser!)

| Detector | Precision | Recall | F1 | FPR | Mean Delay | Coverage |
|---|---:|---:|---:|---:|---:|---:|
| Robust Z (MAD) | 0.665 | 0.792 | 0.723 | 0.063 | 2.0 ticks | — |
| CUSUM Change-Point | 0.513 | 0.913 | 0.657 | 0.136 | 0.6 ticks | — |
| Streaming Isolation | 0.640 | 0.741 | 0.687 | 0.065 | 1.6 ticks | — |
| Adaptive Conformal (ACI) | 0.597 | 0.339 | 0.432 | **0.036** | 0.8 ticks | **92.8%** |
| **AetherSense Ensemble** | **0.659** | **0.794** | **0.720** | **0.065** | **1.5 ticks** | **92.8%** |

See [docs/RESEARCH_METHODOLOGY.md](docs/RESEARCH_METHODOLOGY.md) for the mathematical formulation, honest analysis of failure cases (`spike` and `drift`), and research limitations.

---

## Quick Start (Zero-Docker Local Demo — Works Immediately!)

Prerequisites: Node.js `>= 20` (tested on Node `v26.13.1`). No external npm install is required!

```bash
# 1. Build all 4 Grafana AMD plugins, Superset ESM/CJS/PNG, and Preview Studio bundle
npm run build

# 2. Run all 17 unit & integration tests
npm test

# 3. Verify all 47 submission integrity & attribution checks
npm run verify

# 4. Run reproducible AI ablation benchmark
npm run benchmark

# 5. Launch Preview Studio (:8090) + Live WebSocket Telemetry Server (:8091)
npm run demo
```

Then open **`http://localhost:8090`** in your browser to interact with all 3 Grafana panels, the Superset chart preview, live WebSocket fault injection, and REST JSON/CSV Data Source diagnostics.

---

## Running Inside Grafana 11 (Docker Compose)

Prerequisites: Docker Desktop (on Windows: enable WSL2 + Ubuntu 22.04 + Docker Desktop *Enable WSL Integration*, and verify VT-x / VT-d virtualization in BIOS as described in the course HOWTO).

```bash
docker compose up --build
```

Services started:
- **Grafana OSS 11.3.0:** `http://localhost:3000` (login: `admin` / `admin`, anonymous viewer enabled)
  - Unsigned plugin allowlist (`GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS`) is pre-configured for all 4 plugins.
  - Both custom `AetherSense Live Telemetry` datasource and built-in `Grafana TestData` datasource are auto-provisioned.
  - Pre-built dashboard **"AetherSense AI Telemetry & Causal Root-Cause — Muhammet Enes Kostuk (2024502162)"** loads automatically inside folder **AetherSense AI**.
- **WebSocket & REST Telemetry Server:** `http://localhost:8091` (`ws://localhost:8091/ws`)
  - Health: `GET /health`
  - REST JSON: `GET /api/telemetry?points=120`
  - REST CSV: `GET /api/sample.csv` or `GET /api/telemetry?format=csv`
  - Trigger live fault: `POST /api/inject?scenario=cascading_failure`

---

## Running Inside Apache Superset 4.1

Full step-by-step instructions matching the course assignment PDF (including the `:rw` volume & `./root:/root:rw` patch, `MainPreset.js`, `package.json`, and low-resource container tips) are in:

👉 **[docs/SUPERSET_INTEGRATION_GUIDE.md](docs/SUPERSET_INTEGRATION_GUIDE.md)**

---

## Repository Structure

```text
├── docker-compose.yml                    # Grafana 11.3 + live WebSocket telemetry stack
├── packages/aethersense-ai/              # Shared pure-TS AI research core engine + tests
├── server/                               # Zero-dependency RFC 6455 WS + REST JSON/CSV server
├── grafana/
│   ├── plugins/
│   │   ├── kostuk-aethersense-datasource/ # Bonus Data Source plugin (+5)
│   │   ├── kostuk-aethersense-panel/      # Primary Panel plugin (90% + Panel Ops + AI + WS)
│   │   ├── kostuk-causal-graph-panel/     # Additional Panel #1 (+1)
│   │   └── kostuk-benchmark-panel/        # Additional Panel #2 (+1)
│   └── provisioning/                     # Auto-provisioned datasources + exported dashboard JSON
├── superset/
│   ├── superset-plugin-chart-kostuk/      # Apache Superset 4.1 chart plugin (+5)
│   └── integration/                       # PDF-matching docker-compose/MainPreset/package.json patches
├── preview/                              # Local zero-dependency studio workbench
├── scripts/                              # build-all.mjs, run-benchmark.mjs, verify-submission.mjs, tests
└── docs/                                 # Research paper, Superset guide, demo script, checklist
```

## Documentation Links

- [Research Methodology & VBB Analysis](docs/RESEARCH_METHODOLOGY.md)
- [Apache Superset 4.1 Integration Guide](docs/SUPERSET_INTEGRATION_GUIDE.md)
- [90-Second Demo Video Script & YouTube Template](docs/DEMO_VIDEO_SCRIPT.md)
- [GitHub & Moodle Submission Checklist](docs/SUBMISSION_CHECKLIST.md)
- [Benchmark JSON Output](docs/benchmark-results.json)
- [Exported Grafana Dashboard JSON](grafana/provisioning/dashboards/aethersense-dashboard.json)

## Screenshots & Demo Video

### Grafana 11.3.0 Live Dashboard (All 4 Custom Plugins + Live WebSocket + Built-in TestData)

![AetherSense Grafana 11.3.0 Dashboard](docs/screenshots/grafana-dashboard.png)

### Live Preview Studio + Apache Superset 4.1 Chart Plugin Preview

![AetherSense Preview Studio and Superset Chart Plugin](docs/screenshots/preview-studio.png)

### Apache Superset 4.1 Chart Plugin Picker (`Muhammet Enes Kostuk - AetherSense Chart`)

![Apache Superset 4.1 Chart Picker](docs/screenshots/superset-chart-picker.png)

### Apache Superset 4.1 Explore Editor (Custom Control Panel & Student Attribution)

![Apache Superset 4.1 Explore Editor](docs/screenshots/superset-chart-rendered.png)

### Demo Video (1:30 Full HD — YouTube)

- **Watch on YouTube:** https://youtu.be/4scASvM4or0

## License

MIT License — © 2026 **Muhammet Enes Kostuk (`2024502162`)**
