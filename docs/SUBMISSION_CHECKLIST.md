# GitHub & Moodle Submission Checklist

**Student:** Muhammet Enes Kostuk (`2024502162`), Solo — Fall 2026  
**Course:** MIS 233.01 Advanced Web Development, Boğaziçi University

---

## 1. Local Pre-Submission Check (Run Once Before Uploading)

```powershell
npm run check
```

Verify that every command succeeds:
- `npm run build` — builds all 4 Grafana AMD plugins, Superset ESM/CJS/PNG, and Preview Studio bundle.
- `npm test` — passes **17/17** unit & integration tests.
- `npm run verify` — passes **47/47** submission integrity & student-name checks.
- `npm run benchmark` — generates `docs/benchmark-results.json`.

---

## 2. Publish to Public GitHub Repository (+1 Bonus)

> Note: `git` was not yet on Windows `PATH` in the build environment. Install Git from https://git-scm.com/downloads (or run inside WSL2 Ubuntu), then run:

```bash
git init
git add .
git commit -m "feat: AetherSense Grafana & Superset AI telemetry suite (MIS 233 final project)"
git branch -M main
git remote add origin https://github.com/eneskostuk/aethersense-monitoring-suite.git
git push -u origin main
```

Update the repository URL inside:
- `README.md` (Screenshots / GitHub row)
- `grafana/plugins/*/src/plugin.json` (and re-run `npm run build`)

---

## 3. Capture Required Screenshots

Save crisp PNG screenshots in `docs/screenshots/`:
1. **Grafana Dashboard (`grafana-dashboard.png`):** Run `docker compose up --build`, open `http://localhost:3000`, capture dashboard showing all 3 custom panels + your visible name `Muhammet Enes Kostuk (2024502162)`.
2. **Superset Chart Picker (`superset-chart-picker.png`):** Capture Superset visualization picker showing `Muhammet Enes Kostuk - AetherSense Chart` (per PDF page 11).
3. **Live Preview Studio (`preview-studio.png`):** Run `npm run demo`, open `http://localhost:8090`, click `⚡ Inject Live Cascade (WS)`, and capture the live streaming view.

---

## 4. Record & Upload Demo Video (+1 YouTube Bonus)

Follow [DEMO_VIDEO_SCRIPT.md](DEMO_VIDEO_SCRIPT.md) (90–110 seconds), upload to YouTube (Unlisted or Public), and paste the link into `README.md` and your Moodle submission text.

---

## 5. Moodle Upload Package Checklist

1. **Public GitHub repository link**
2. **YouTube demo video link** (and/or MP4 upload)
3. **Plugin folders (source code, `plugin.json`, build scripts, pre-built `dist/`):**
   - `grafana/plugins/kostuk-aethersense-datasource/`
   - `grafana/plugins/kostuk-aethersense-panel/`
   - `grafana/plugins/kostuk-causal-graph-panel/`
   - `grafana/plugins/kostuk-benchmark-panel/`
   - `superset/superset-plugin-chart-kostuk/`
4. **Screenshots** showing your name inside Grafana / Superset / Preview Studio
5. **Optional exported dashboard JSON:** `grafana/provisioning/dashboards/aethersense-dashboard.json`
6. **Documentation:** `README.md` + `docs/RESEARCH_METHODOLOGY.md` (explaining every bonus claimed!)
