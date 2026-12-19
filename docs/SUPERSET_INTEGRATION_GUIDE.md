# Apache Superset 4.1 Integration Guide

This guide matches the exact course assignment instructions (`MIS 233.01 Final Project PDF`, pages 5–11) for installing **`superset-plugin-chart-kostuk`** inside Apache Superset 4.1 running on Docker.

**Chart Display Name:** `Muhammet Enes Kostuk - AetherSense Chart`  
**Plugin Key:** `ext-kostuk-aethersense`  
**Student:** Muhammet Enes Kostuk (`2024502162`), Fall 2026

---

## 1. Clone Apache Superset 4.1

```bash
git clone https://github.com/apache/superset.git -b 4.1
cd superset
```

## 2. Update `docker-compose.yml` (`:rw` + `./root:/root:rw`)

Update the `x-superset-volumes` anchor to match [`superset/integration/docker-compose.patch.yml`](../superset/integration/docker-compose.patch.yml):

```yaml
x-superset-volumes: &superset-volumes
  # /app/pythonpath_docker will be appended to the PYTHONPATH in the final container
  - ./docker:/app/docker:rw
  - ./superset:/app/superset:rw
  - ./superset-frontend:/app/superset-frontend:rw
  - superset_home:/app/superset_home:rw
  - ./tests:/app/tests:rw
  - ./root:/root:rw
```

## 3. Start Superset Containers

```bash
docker compose up
```

Wait until initialization completes, then open `http://localhost:8088`.

### Low-Resource Machine Tip (from Course HOWTO)
If your laptop is tight on RAM/CPU, you may stop:
- `worker*`
- `websocket`
- `nginx`
- `redis`

## 4. Copy & Register `superset-plugin-chart-kostuk`

Copy the ready-built plugin folder `superset/superset-plugin-chart-kostuk/` from this repo into:

```text
<superset-repo>/superset-frontend/packages/superset-plugin-chart-kostuk/
```

Attach a shell to the `superset_node` container and run our automated script (or run each line manually):

```bash
chmod +x /app/superset-frontend/packages/superset-plugin-chart-kostuk/../../integration/install-in-superset.sh
# Or simply:
chmod -R 777 /app/superset-frontend/packages/superset-plugin-chart-kostuk
chmod -R 777 /root/
chmod -R 777 /app/superset-frontend/node_modules/
cd /app/superset-frontend
npm i -S /app/superset-frontend/packages/superset-plugin-chart-kostuk
```

### Verify `/app/superset-frontend/package.json`

Ensure `dependencies` contains:

```json
"superset-plugin-chart-kostuk": "file:./packages/superset-plugin-chart-kostuk",
```

### Register in `/app/superset-frontend/src/visualizations/presets/MainPreset.js`

Match [`superset/integration/MainPreset.patch.js`](../superset/integration/MainPreset.patch.js):

```js
import { SupersetPluginChartKostuk } from 'superset-plugin-chart-kostuk';

// Inside constructor() -> plugins: [ ... ]
new SupersetPluginChartKostuk().configure({ key: 'ext-kostuk-aethersense' }),
```

## 5. Verify Student Name in Chart Metadata

Already set in [`superset/superset-plugin-chart-kostuk/src/plugin/index.ts`](../superset/superset-plugin-chart-kostuk/src/plugin/index.ts):

```ts
name: t('Muhammet Enes Kostuk - AetherSense Chart'),
```

## 6. View Inside Superset Web UI

1. Navigate to `http://localhost:8088` → **Charts** → open any chart (or click **+ Chart**).
2. Click **View all charts** in the visualization picker.
3. Search **`Muhammet`** — you will see **`Muhammet Enes Kostuk - AetherSense Chart`** with its generated conformal-band thumbnail (`src/images/thumbnail.png`).
4. Select it to render the live AetherSense AI chart displaying `Developed by Muhammet Enes Kostuk (2024502162), Fall 2026`.
5. Take a screenshot showing both the chart picker name and the rendered chart for your Moodle submission!

*(Optional)* Enable **"Overlay Live WebSocket Stream"** in the **Live WebSocket Telemetry** control panel section while `server/ws-telemetry-server.js` is running on port `8091`.
