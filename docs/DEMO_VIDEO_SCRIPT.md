# Demo Video Script (90–110 Seconds) — YouTube Submission

**Title:** `AetherSense: Conformal Anomaly Detection & Causal Root-Cause Plugins for Grafana & Superset | MIS 233`  
**Presenter:** Muhammet Enes Kostuk (`2024502162`) — Fall 2026, Boğaziçi University

---

## Recording Checklist
- Record at **1080p** (OBS Studio or Windows Game Bar `Win+G`).
- Keep browser zoom at **100%** so your name badge (`Developed by Muhammet Enes Kostuk (2024502162), Fall 2026`) is crisp and unmistakably readable.
- Upload to YouTube as **Unlisted** or **Public** and paste the URL into `README.md` + Moodle submission to claim the **+1 YouTube** bonus.

---

## Timed Storyboard & Narration

| Time | On Screen | Narration (English) |
|---|---|---|
| **0:00 – 0:12** | Title / `http://localhost:8090` (or Grafana `:3000`) showing header & student attribution pill | *"Hi, I'm Muhammet Enes Kostuk, student ID 2024502162. This is AetherSense, my MIS 233 final project — a full-stack monitoring suite with plugins for both Grafana and Apache Superset 4.1."* |
| **0:12 – 0:30** | Primary panel (`kostuk-aethersense-panel`) in `Cascading Failure` mode. Switch tabs: **Telemetry + ACI → Detector Scores → Residuals**. Hover over a red anomaly spike to show tooltip & click to pin drawer. | *"First, here is the primary Grafana panel plugin. Everything runs client-side in pure TypeScript — no paid LLM APIs. We decompose seasonal trends, score anomalies with four complementary detectors, and wrap the baseline in Adaptive Conformal Inference prediction bands targeting 95% coverage. Hovering shows exact detector votes and explanations; clicking pins the diagnostic drawer."* |
| **0:30 – 0:46** | Click **⚡ Inject Live Cascade (WS)** button; show `● WS LIVE` badge pulsing and telemetry streaming from `:8091`. Test **REST JSON** & **REST CSV** buttons. | *"The custom data source plugin supports live RFC 6455 WebSocket streaming, REST JSON, CSV ingestion, aggregation, resampling, and automatic offline fallback. Clicking Inject Cascade triggers a real fault over the WebSocket server in real time."* |
| **0:46 – 1:02** | Additional Panel #1 (`kostuk-causal-graph-panel`). Click `db_queue_depth` node to highlight downstream edges (`+2t`, `+4t`, `+6t`). | *"To fight alert fatigue, my second panel builds a Granger-style lagged causal DAG directly in the browser. Clicking the root-cause node db_queue_depth highlights how the fault propagates to CPU, API latency, and HTTP 5xx errors."* |
| **1:02 – 1:18** | Additional Panel #2 (`kostuk-benchmark-panel`). Toggle scenario dropdown (`All 6 Scenarios` → `step_shift`). | *"For research rigor, the third panel executes a reproducible ablation study comparing each detector against the ensemble across six labeled fault scenarios — achieving 92.85% empirical conformal coverage and under 20 ms latency."* |
| **1:18 – 1:32** | Scroll to Apache Superset 4.1 plugin card (`Muhammet Enes Kostuk - AetherSense Chart` + thumbnail) — or switch to Superset `:8088` chart picker screenshot. | *"Finally, the same shared AI engine powers my Apache Superset 4.1 custom chart plugin, registered under my name: Muhammet Enes Kostuk - AetherSense Chart."* |
| **1:32 – 1:42** | Terminal running `npm test` (17/17 passing) + `README.md` bonus table. | *"All 17 automated tests and 47 submission checks pass, and full documentation with reproducible scripts is on GitHub. Thank you for watching!"* |

---

## Suggested YouTube Description Template

```text
MIS 233.01 Advanced Web Development — Final Project (Fall 2026, Boğaziçi University)
Student: Muhammet Enes Kostuk (2024502162)

AetherSense: Client-side Adaptive Conformal Inference (ACI) anomaly detection,
Granger-style causal lag root-cause DAG, live RFC 6455 WebSocket streaming, and
custom plugins for BOTH Grafana and Apache Superset 4.1.

- 1 Grafana Data Source Plugin (WS + REST JSON + CSV + Synthetic + Benchmark)
- 3 Grafana Panel Plugins (Primary AI + Causal DAG + Ablation Benchmark)
- 1 Apache Superset 4.1 Chart Plugin (Muhammet Enes Kostuk - AetherSense Chart)
- 17 automated tests passing + reproducible ablation benchmark

GitHub Repository: <PASTE_YOUR_PUBLIC_GITHUB_URL_HERE>
```
