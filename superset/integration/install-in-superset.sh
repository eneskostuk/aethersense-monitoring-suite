#!/usr/bin/env bash
set -euo pipefail

# Run inside the `superset_node` Docker container after copying
# `superset/superset-plugin-chart-kostuk` into `/app/superset-frontend/packages/`.
# Developed by Muhammet Enes Kostuk (2024502162), Fall 2026.

PLUGIN_NAME="superset-plugin-chart-kostuk"
PLUGIN_DIR="/app/superset-frontend/packages/${PLUGIN_NAME}"

if [ ! -d "${PLUGIN_DIR}" ]; then
  echo "ERROR: ${PLUGIN_DIR} not found. Copy superset/${PLUGIN_NAME} into /app/superset-frontend/packages/ first."
  exit 1
fi

echo "==> Ensuring writable permissions (matching course HOWTO)..."
chmod -R 777 "${PLUGIN_DIR}" || true
chmod -R 777 /root/ || true
chmod -R 777 /app/superset-frontend/node_modules/ || true

echo "==> Installing local chart plugin into superset-frontend..."
cd /app/superset-frontend
npm install --save "./packages/${PLUGIN_NAME}"

echo "==> Next manual edits (see superset/integration/):"
echo "    1. Verify /app/superset-frontend/package.json has:"
echo "       \"${PLUGIN_NAME}\": \"file:./packages/${PLUGIN_NAME}\""
echo "    2. Register SupersetPluginChartKostuk in /app/superset-frontend/src/visualizations/presets/MainPreset.js"
echo "       using key: 'ext-kostuk-aethersense' (see MainPreset.patch.js)"
echo "    3. Rebuild plugin and refresh http://localhost:8088"
echo "==> Done!"
