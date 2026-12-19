/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense AI Anomaly & Adaptive Conformal Telemetry Panel
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

export interface AetherSensePanelOptions {
  accentColor: string;
  displayMode: 'telemetry' | 'scores' | 'residuals';
  alpha: number;
  anomalyThreshold: number;
  showConformalBand: boolean;
  showBaseline: boolean;
  showChangePoints: boolean;
  enableWebSocket: boolean;
  wsUrl: string;
  compactMode: boolean;
  badgeText: string;
}

const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';

export function readFieldArray(field: any): any[] {
  if (!field || !field.values) return [];
  if (Array.isArray(field.values)) return field.values;
  if (typeof field.values.toArray === 'function') return field.values.toArray();
  if (typeof field.values.length === 'number' && typeof field.values.get === 'function') {
    const out: any[] = [];
    for (let i = 0; i < field.values.length; i += 1) out.push(field.values.get(i));
    return out;
  }
  return [];
}

export function extractNamedSeriesFromFrames(data: any, aiCore: any): any[] {
  const frames = data?.series || [];
  const extracted: any[] = [];

  for (const frame of frames) {
    const fields = frame.fields || [];
    const timeField = fields.find((f: any) => f.type === 'time' || String(f.name).toLowerCase() === 'time' || String(f.name).toLowerCase() === 'timestamp');
    const numericFields = fields.filter((f: any) => f.type === 'number');
    if (numericFields.length === 0) continue;

    const times = timeField ? readFieldArray(timeField) : [];
    for (const nf of numericFields) {
      const vals = readFieldArray(nf);
      const pts: any[] = [];
      for (let i = 0; i < vals.length; i += 1) {
        const v = Number(vals[i]);
        if (!Number.isFinite(v)) continue;
        const ts = Number(times[i] ?? Date.now() - (vals.length - i) * 10000);
        pts.push({ timestamp: ts, value: v });
      }
      if (pts.length >= 6) {
        extracted.push({
          name: numericFields.length === 1 && frame.name ? frame.name : nf.name || frame.name || 'metric',
          unit: nf.config?.unit || '',
          points: pts,
        });
      }
    }
  }

  if (extracted.length === 0) {
    return aiCore.generateSyntheticDataset('cascading_failure', 140, 42).series;
  }
  return extracted;
}

function downloadFile(filename: string, content: string, mime: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createAetherSensePanelComponent(React: any, aiCore: any) {
  return function AetherSensePanel(props: any) {
    const { data, width = 760, height = 420, options = {} } = props;
    const accent = options.accentColor || '#38bdf8';
    const initialMode = options.displayMode || 'telemetry';
    const alpha = Number(options.alpha ?? 0.05);
    const threshold = Number(options.anomalyThreshold ?? 0.62);
    const showBand = options.showConformalBand !== false;
    const showBaseline = options.showBaseline !== false;
    const showChangePoints = options.showChangePoints !== false;
    const enableWs = options.enableWebSocket === true;
    const wsUrl = options.wsUrl || 'ws://localhost:8091/ws';
    const badgeText = options.badgeText || AUTHOR_BADGE;

    const [mode, setMode] = React.useState(initialMode);
    const [selectedSeriesIdx, setSelectedSeriesIdx] = React.useState(0);
    const [hoverIdx, setHoverIdx] = React.useState(null as number | null);
    const [selectedPointIdx, setSelectedPointIdx] = React.useState(null as number | null);
    const [wsStatus, setWsStatus] = React.useState('idle');
    const [wsRecords, setWsRecords] = React.useState([] as any[]);
    const wsRef = React.useRef(null as any);

    React.useEffect(() => {
      setMode(initialMode);
    }, [initialMode]);

    React.useEffect(() => {
      if (!enableWs || typeof WebSocket === 'undefined') {
        setWsStatus('off');
        return undefined;
      }
      let active = true;
      setWsStatus('connecting');
      let socket: any;
      try {
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;
        socket.onopen = () => {
          if (active) setWsStatus('live');
        };
        socket.onmessage = (evt: any) => {
          if (!active) return;
          try {
            const msg = JSON.parse(String(evt.data));
            if (msg.type === 'snapshot' && Array.isArray(msg.records)) {
              setWsRecords(msg.records.slice(-140));
            } else if (msg.type === 'telemetry' && msg.record) {
              setWsRecords((prev: any[]) => [...prev.slice(-139), msg.record]);
            }
          } catch {
            // ignore
          }
        };
        socket.onerror = () => {
          if (active) setWsStatus('fallback');
        };
        socket.onclose = () => {
          if (active) setWsStatus((s: string) => (s === 'live' ? 'reconnecting' : 'fallback'));
        };
      } catch {
        setWsStatus('fallback');
      }
      return () => {
        active = false;
        if (socket && socket.readyState <= 1) socket.close();
      };
    }, [enableWs, wsUrl]);

    const rawSeries = React.useMemo(() => {
      if (enableWs && wsRecords.length >= 16) {
        const keys = Object.keys(wsRecords[0].metrics || {});
        return keys.map((k) => ({
          name: k,
          unit: k.includes('pct') ? '%' : k.includes('ms') ? 'ms' : 'jobs',
          points: wsRecords.map((r: any) => ({
            timestamp: r.timestamp,
            value: Number(r.metrics[k] ?? 0),
          })),
        }));
      }
      return extractNamedSeriesFromFrames(data, aiCore);
    }, [data, enableWs, wsRecords]);

    const analysis = React.useMemo(() => {
      return aiCore.analyzeMultiSeries(rawSeries, {
        alpha: Math.max(0.01, Math.min(0.3, alpha)),
        anomalyThreshold: Math.max(0.3, Math.min(0.95, threshold)),
      });
    }, [rawSeries, alpha, threshold]);

    const safeIdx = Math.min(selectedSeriesIdx, Math.max(0, analysis.series.length - 1));
    const current = analysis.series[safeIdx];
    const pts = current ? current.points : [];

    const injectScenario = (scenario: string) => {
      if (wsRef.current && wsRef.current.readyState === 1) {
        wsRef.current.send(JSON.stringify({ type: 'inject', scenario, duration: 30 }));
      }
    };

    const exportAnomaliesJson = () => {
      const payload = {
        author: badgeText,
        generatedAt: new Date().toISOString(),
        headline: analysis.headline,
        causal: analysis.causal,
        seriesSummary: analysis.series.map((s: any) => s.summary),
        anomalies: current
          ? current.points.filter((p: any) => p.isAnomaly)
          : [],
      };
      downloadFile('aethersense-ai-report.json', JSON.stringify(payload, null, 2), 'application/json');
    };

    const exportAnomaliesCsv = () => {
      if (!current) return;
      const head = 'timestamp,value,expected,aci_lower,aci_upper,ensemble_score,robust_z,cusum,isolation,conformal,severity';
      const rows = current.points.map((p: any) =>
        [
          new Date(p.timestamp).toISOString(),
          p.value,
          p.decomposition.expected,
          p.conformal.lower,
          p.conformal.upper,
          p.ensembleScore,
          p.scores.robustZ,
          p.scores.cusum,
          p.scores.isolation,
          p.scores.conformal,
          p.severity,
        ].join(',')
      );
      downloadFile(`aethersense-${current.name}.csv`, [head, ...rows].join('\n'), 'text/csv');
    };

    const padL = 52;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const chartW = Math.max(260, width - 32);
    const headerH = options.compactMode ? 90 : 126;
    const footerH = 42;
    const chartH = Math.max(150, height - headerH - footerH - (selectedPointIdx !== null ? 74 : 0));
    const plotW = Math.max(120, chartW - padL - padR);
    const plotH = Math.max(80, chartH - padT - padB);

    let yMin = 0;
    let yMax = 1;
    if (pts.length > 0) {
      if (mode === 'scores') {
        yMin = 0;
        yMax = 1;
      } else if (mode === 'residuals') {
        const resVals = pts.map((p: any) => p.decomposition.residual);
        const absMax = Math.max(1, ...resVals.map((v: number) => Math.abs(v))) * 1.15;
        yMin = -absMax;
        yMax = absMax;
      } else {
        const allY: number[] = [];
        for (const p of pts) {
          allY.push(p.value, p.decomposition.expected);
          if (showBand) allY.push(p.conformal.lower, p.conformal.upper);
        }
        const lo = Math.min(...allY);
        const hi = Math.max(...allY);
        const pad = Math.max(0.5, (hi - lo) * 0.12);
        yMin = lo - pad;
        yMax = hi + pad;
      }
    }

    const xOf = (i: number) => padL + (pts.length <= 1 ? 0 : (i / (pts.length - 1)) * plotW);
    const yOf = (v: number) => padT + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

    const linePath = (arr: number[]) =>
      arr
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`)
        .join(' ');

    const bandPath =
      showBand && mode === 'telemetry' && pts.length > 1
        ? [
            ...pts.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.conformal.upper).toFixed(1)}`),
            ...[...pts].reverse().map((p: any, ri: number) => {
              const i = pts.length - 1 - ri;
              return `L ${xOf(i).toFixed(1)} ${yOf(p.conformal.lower).toFixed(1)}`;
            }),
            'Z',
          ].join(' ')
        : '';

    const activeIdx = hoverIdx !== null ? hoverIdx : selectedPointIdx;
    const activePt = activeIdx !== null && pts[activeIdx] ? pts[activeIdx] : null;
    const rootNode = analysis.causal.nodes[0];

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * (yMax - yMin));
    const statusColor =
      wsStatus === 'live' ? '#10b981' : wsStatus === 'connecting' ? '#f59e0b' : '#64748b';

    const onSvgMove = (e: any) => {
      if (pts.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left - padL;
      const frac = Math.max(0, Math.min(1, relX / Math.max(1, plotW)));
      setHoverIdx(Math.round(frac * (pts.length - 1)));
    };

    const onSvgClick = () => {
      if (hoverIdx !== null) {
        setSelectedPointIdx((prev: number | null) => (prev === hoverIdx ? null : hoverIdx));
      }
    };

    const chipBtn = (label: string, isActive: boolean, onClick: () => void, color = accent) =>
      React.createElement(
        'button',
        {
          onClick,
          style: {
            background: isActive ? `${color}28` : 'rgba(30,41,59,0.85)',
            color: isActive ? '#f8fafc' : '#94a3b8',
            border: `1px solid ${isActive ? color : 'rgba(71,85,105,0.55)'}`,
            borderRadius: 6,
            padding: '3px 8px',
            fontSize: 11,
            fontWeight: isActive ? 600 : 500,
            cursor: 'pointer',
          },
        },
        label
      );

    const kpiCard = (title: string, value: string, sub: string, color: string) =>
      React.createElement(
        'div',
        {
          style: {
            background: 'rgba(15,23,42,0.8)',
            border: '1px solid rgba(51,65,85,0.65)',
            borderRadius: 7,
            padding: '5px 9px',
            minWidth: 108,
            flex: '1 1 110px',
          },
        },
        React.createElement('div', { style: { fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.4 } }, title),
        React.createElement('div', { style: { fontSize: 15, fontWeight: 700, color, lineHeight: 1.25 } }, value),
        React.createElement('div', { style: { fontSize: 10, color: '#64748b' } }, sub)
      );

    return React.createElement(
      'div',
      {
        style: {
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #0b1120 0%, #0f172a 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 12,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          overflow: 'hidden',
          borderRadius: 8,
        },
      },
      // Top Header & Controls
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          React.createElement(
            'span',
            { style: { fontSize: 13, fontWeight: 700, color: '#f8fafc', letterSpacing: 0.2 } },
            'AetherSense AI Telemetry'
          ),
          enableWs
            ? React.createElement(
                'span',
                {
                  style: {
                    fontSize: 10,
                    padding: '2px 7px',
                    borderRadius: 99,
                    background: `${statusColor}22`,
                    border: `1px solid ${statusColor}66`,
                    color: statusColor,
                    fontWeight: 600,
                  },
                },
                wsStatus === 'live' ? '● WS LIVE' : wsStatus === 'connecting' ? '● CONNECTING' : '● FALLBACK'
              )
            : null,
          ...analysis.series.map((s: any, idx: number) =>
            chipBtn(
              `${s.name}${s.summary.anomalyCount > 0 ? ` (${s.summary.anomalyCount})` : ''}`,
              idx === safeIdx,
              () => {
                setSelectedSeriesIdx(idx);
                setSelectedPointIdx(null);
              },
              s.summary.criticalCount > 0 ? '#f43f5e' : accent
            )
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' } },
          chipBtn('Telemetry + ACI', mode === 'telemetry', () => setMode('telemetry')),
          chipBtn('Detector Scores', mode === 'scores', () => setMode('scores')),
          chipBtn('Residuals', mode === 'residuals', () => setMode('residuals')),
          enableWs && wsStatus === 'live'
            ? chipBtn('⚡ Inject Cascade', false, () => injectScenario('cascading_failure'), '#f43f5e')
            : null,
          chipBtn('JSON', false, exportAnomaliesJson, '#10b981'),
          chipBtn('CSV', false, exportAnomaliesCsv, '#10b981')
        )
      ),
      // KPI Strip
      !options.compactMode && current
        ? React.createElement(
            'div',
            { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
            kpiCard(
              'Latest Value',
              `${current.summary.latestValue.toFixed(2)} ${current.unit || ''}`,
              `Status: ${current.summary.latestSeverity.toUpperCase()}`,
              current.summary.latestSeverity === 'critical'
                ? '#f43f5e'
                : current.summary.latestSeverity === 'warning'
                  ? '#f59e0b'
                  : accent
            ),
            kpiCard(
              'Anomalies / Shifts',
              `${current.summary.anomalyCount} / ${current.summary.changePointCount}`,
              `Critical: ${current.summary.criticalCount} | Max: ${(current.summary.maxEnsembleScore * 100).toFixed(0)}%`,
              current.summary.anomalyCount > 0 ? '#f43f5e' : '#10b981'
            ),
            kpiCard(
              'ACI Coverage',
              `${(current.summary.empiricalCoverage * 100).toFixed(1)}%`,
              `Target: ${(current.summary.targetCoverage * 100).toFixed(0)}% (α=${alpha.toFixed(2)})`,
              Math.abs(current.summary.coverageGap) <= 0.06 ? '#10b981' : '#f59e0b'
            ),
            kpiCard(
              'Root Cause AI',
              rootNode && rootNode.isRootCandidate ? rootNode.name : 'Nominal',
              rootNode && rootNode.isRootCandidate
                ? `Score ${rootNode.rootCauseScore.toFixed(2)} • ${rootNode.downstreamCount} downstream`
                : `Computed in ${analysis.computedInMs.toFixed(1)} ms`,
              rootNode && rootNode.isRootCandidate ? '#fb7185' : '#38bdf8'
            )
          )
        : null,
      // Main Responsive SVG Chart
      React.createElement(
        'div',
        { style: { position: 'relative', flex: 1, minHeight: 140 } },
        React.createElement(
          'svg',
          {
            width: '100%',
            height: '100%',
            viewBox: `0 0 ${chartW} ${chartH}`,
            preserveAspectRatio: 'none',
            style: { display: 'block', cursor: 'crosshair' },
            onMouseMove: onSvgMove,
            onMouseLeave: () => setHoverIdx(null),
            onClick: onSvgClick,
          },
          // Horizontal grid + Y ticks
          ...yTicks.map((val, idx) =>
            React.createElement(
              'g',
              { key: `grid-${idx}` },
              React.createElement('line', {
                x1: padL,
                x2: chartW - padR,
                y1: yOf(val),
                y2: yOf(val),
                stroke: 'rgba(148,163,184,0.14)',
                strokeDasharray: idx === 0 ? undefined : '3 3',
              }),
              React.createElement(
                'text',
                {
                  x: padL - 7,
                  y: yOf(val) + 3.5,
                  textAnchor: 'end',
                  fill: '#64748b',
                  fontSize: 10,
                },
                val.toFixed(Math.abs(yMax - yMin) < 5 ? 2 : 0)
              )
            )
          ),
          // Adaptive Conformal Prediction Shaded Band
          bandPath
            ? React.createElement('path', {
                d: bandPath,
                fill: `${accent}24`,
                stroke: `${accent}44`,
                strokeWidth: 1,
              })
            : null,
          // CUSUM Change-point vertical indicators (capped to avoid visual clutter on very long series)
          ...(showChangePoints
            ? pts
                .filter((p: any) => p.scores.isChangePoint)
                .slice(-10)
                .map((p: any) =>
                  React.createElement('line', {
                    key: `cp-${p.index}`,
                    x1: xOf(p.index),
                    x2: xOf(p.index),
                    y1: padT,
                    y2: padT + plotH,
                    stroke: '#f59e0b',
                    strokeOpacity: 0.5,
                    strokeWidth: 1.4,
                    strokeDasharray: '4 3',
                  })
                )
            : []),
          // Main Curves
          mode === 'telemetry' && pts.length > 0
            ? React.createElement(
                React.Fragment,
                null,
                showBaseline
                  ? React.createElement('path', {
                      d: linePath(pts.map((p: any) => p.decomposition.expected)),
                      fill: 'none',
                      stroke: '#94a3b8',
                      strokeWidth: 1.4,
                      strokeDasharray: '5 4',
                    })
                  : null,
                React.createElement('path', {
                  d: linePath(pts.map((p: any) => p.value)),
                  fill: 'none',
                  stroke: accent,
                  strokeWidth: 2.2,
                }),
                ...pts
                  .filter((p: any) => p.isAnomaly)
                  .map((p: any) =>
                    React.createElement('circle', {
                      key: `anom-${p.index}`,
                      cx: xOf(p.index),
                      cy: yOf(p.value),
                      r: p.severity === 'critical' ? 4.8 : 3.6,
                      fill: p.severity === 'critical' ? '#f43f5e' : '#f59e0b',
                      stroke: '#0f172a',
                      strokeWidth: 1.4,
                    })
                  )
              )
            : null,
          mode === 'scores' && pts.length > 0
            ? React.createElement(
                React.Fragment,
                null,
                React.createElement('line', {
                  x1: padL,
                  x2: chartW - padR,
                  y1: yOf(threshold),
                  y2: yOf(threshold),
                  stroke: '#f43f5e',
                  strokeDasharray: '5 3',
                  strokeWidth: 1.4,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p: any) => p.scores.robustZ)),
                  fill: 'none',
                  stroke: '#38bdf8',
                  strokeWidth: 1.3,
                  strokeOpacity: 0.85,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p: any) => p.scores.cusum)),
                  fill: 'none',
                  stroke: '#f59e0b',
                  strokeWidth: 1.3,
                  strokeOpacity: 0.85,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p: any) => p.scores.conformal)),
                  fill: 'none',
                  stroke: '#a855f7',
                  strokeWidth: 1.3,
                  strokeOpacity: 0.85,
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p: any) => p.ensembleScore)),
                  fill: 'none',
                  stroke: '#f43f5e',
                  strokeWidth: 2.4,
                })
              )
            : null,
          mode === 'residuals' && pts.length > 0
            ? React.createElement(
                React.Fragment,
                null,
                React.createElement('line', {
                  x1: padL,
                  x2: chartW - padR,
                  y1: yOf(0),
                  y2: yOf(0),
                  stroke: '#64748b',
                  strokeDasharray: '3 3',
                }),
                React.createElement('path', {
                  d: linePath(pts.map((p: any) => p.decomposition.residual)),
                  fill: 'none',
                  stroke: '#22d3ee',
                  strokeWidth: 1.9,
                })
              )
            : null,
          // Crosshair hover guide
          activePt
            ? React.createElement(
                'g',
                null,
                React.createElement('line', {
                  x1: xOf(activePt.index),
                  x2: xOf(activePt.index),
                  y1: padT,
                  y2: padT + plotH,
                  stroke: '#e2e8f0',
                  strokeOpacity: 0.45,
                  strokeDasharray: '2 2',
                }),
                React.createElement('circle', {
                  cx: xOf(activePt.index),
                  cy: yOf(
                    mode === 'scores'
                      ? activePt.ensembleScore
                      : mode === 'residuals'
                        ? activePt.decomposition.residual
                        : activePt.value
                  ),
                  r: 5.5,
                  fill: '#f8fafc',
                  stroke: accent,
                  strokeWidth: 2,
                })
              )
            : null,
          // X-axis first/middle/last timestamps
          pts.length > 1
            ? [0, Math.floor((pts.length - 1) / 2), pts.length - 1].map((idx) =>
                React.createElement(
                  'text',
                  {
                    key: `xt-${idx}`,
                    x: xOf(idx),
                    y: chartH - 8,
                    textAnchor: idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle',
                    fill: '#64748b',
                    fontSize: 10,
                  },
                  new Date(pts[idx].timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })
                )
              )
            : null
        ),
        // Floating Hover Tooltip
        hoverIdx !== null && pts[hoverIdx]
          ? React.createElement(
              'div',
              {
                style: {
                  position: 'absolute',
                  top: 8,
                  left: hoverIdx > pts.length * 0.55 ? 60 : undefined,
                  right: hoverIdx <= pts.length * 0.55 ? 20 : undefined,
                  background: 'rgba(2,6,23,0.92)',
                  border: `1px solid ${pts[hoverIdx].isAnomaly ? '#f43f5e' : accent}88`,
                  borderRadius: 7,
                  padding: '8px 10px',
                  fontSize: 11,
                  pointerEvents: 'none',
                  maxWidth: 270,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                },
              },
              React.createElement(
                'div',
                { style: { fontWeight: 700, color: '#f8fafc', marginBottom: 3 } },
                `${current.name} • #${pts[hoverIdx].index} (${pts[hoverIdx].severity.toUpperCase()})`
              ),
              React.createElement(
                'div',
                { style: { color: '#cbd5e1' } },
                `Value: ${pts[hoverIdx].value} | Expected: ${pts[hoverIdx].decomposition.expected}`
              ),
              React.createElement(
                'div',
                { style: { color: '#7dd3fc' } },
                `ACI Band: [${pts[hoverIdx].conformal.lower}, ${pts[hoverIdx].conformal.upper}] (αₜ=${pts[hoverIdx].conformal.effectiveAlpha})`
              ),
              React.createElement(
                'div',
                { style: { color: '#94a3b8', marginTop: 3 } },
                `Ens: ${(pts[hoverIdx].ensembleScore * 100).toFixed(0)}% | Z: ${(pts[hoverIdx].scores.robustZ * 100).toFixed(0)}% | CUSUM: ${(pts[hoverIdx].scores.cusum * 100).toFixed(0)}% | Iso: ${(pts[hoverIdx].scores.isolation * 100).toFixed(0)}% | ACI: ${(pts[hoverIdx].scores.conformal * 100).toFixed(0)}%`
              ),
              React.createElement(
                'div',
                { style: { color: '#cbd5e1', marginTop: 4, fontSize: 10, lineHeight: 1.35 } },
                pts[hoverIdx].explanation
              )
            )
          : null
      ),
      // Click-to-inspect drawer
      selectedPointIdx !== null && pts[selectedPointIdx]
        ? React.createElement(
            'div',
            {
              style: {
                background: 'rgba(15,23,42,0.95)',
                border: '1px solid rgba(56,189,248,0.45)',
                borderRadius: 7,
                padding: '8px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                fontSize: 11,
              },
            },
            React.createElement(
              'div',
              null,
              React.createElement(
                'strong',
                { style: { color: pts[selectedPointIdx].isAnomaly ? '#fb7185' : '#38bdf8' } },
                `Pinned Observation #${selectedPointIdx} (${new Date(pts[selectedPointIdx].timestamp).toLocaleTimeString()}): `
              ),
              React.createElement('span', { style: { color: '#e2e8f0' } }, pts[selectedPointIdx].explanation),
              React.createElement(
                'div',
                { style: { color: '#94a3b8', marginTop: 2 } },
                `Detector Agreement: ${(pts[selectedPointIdx].agreement * 100).toFixed(0)}% • Causal Narrative: ${analysis.causal.narrative}`
              )
            ),
            chipBtn('Close', false, () => setSelectedPointIdx(null))
          )
        : null,
      // Footer with Causal Headline + Mandatory Student Attribution Badge
      React.createElement(
        'div',
        {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            borderTop: '1px solid rgba(51,65,85,0.55)',
            paddingTop: 6,
            fontSize: 11,
            flexWrap: 'wrap',
          },
        },
        React.createElement(
          'span',
          {
            style: {
              color: '#94a3b8',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '58%',
            },
            title: analysis.headline,
          },
          analysis.headline
        ),
        React.createElement(
          'span',
          {
            style: {
              background: 'rgba(14,165,233,0.14)',
              border: '1px solid rgba(14,165,233,0.4)',
              color: '#7dd3fc',
              padding: '2px 9px',
              borderRadius: 99,
              fontWeight: 600,
              fontSize: 11,
              whiteSpace: 'nowrap',
            },
          },
          badgeText
        )
      )
    );
  };
}

export function registerAetherSensePanelOptions(builder: any) {
  return builder
    .addTextInput({
      path: 'badgeText',
      name: 'Author Attribution Text',
      description: 'Mandatory visible student attribution inside the plugin UI.',
      defaultValue: AUTHOR_BADGE,
    })
    .addSelect({
      path: 'displayMode',
      name: 'Initial Display Mode',
      defaultValue: 'telemetry',
      settings: {
        options: [
          { value: 'telemetry', label: 'Telemetry + Adaptive Conformal Band' },
          { value: 'scores', label: 'Ensemble & Sub-Detector Scores' },
          { value: 'residuals', label: 'Seasonal-Trend Residuals' },
        ],
      },
    })
    .addColorPicker({
      path: 'accentColor',
      name: 'Accent Color',
      defaultValue: '#38bdf8',
    })
    .addSliderInput({
      path: 'alpha',
      name: 'Conformal Miscoverage (α)',
      description: 'Target interval coverage is (1 - α), e.g., α=0.05 gives 95% nominal band.',
      defaultValue: 0.05,
      settings: { min: 0.01, max: 0.25, step: 0.01 },
    })
    .addSliderInput({
      path: 'anomalyThreshold',
      name: 'Ensemble Anomaly Threshold',
      defaultValue: 0.62,
      settings: { min: 0.35, max: 0.9, step: 0.01 },
    })
    .addBooleanSwitch({
      path: 'showConformalBand',
      name: 'Show Adaptive Conformal Band',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showBaseline',
      name: 'Show Seasonal-Trend Baseline',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showChangePoints',
      name: 'Show CUSUM Change-Points',
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'enableWebSocket',
      name: 'Enable Live WebSocket Overlay',
      defaultValue: false,
    })
    .addTextInput({
      path: 'wsUrl',
      name: 'WebSocket Stream URL',
      defaultValue: 'ws://localhost:8091/ws',
    })
    .addBooleanSwitch({
      path: 'compactMode',
      name: 'Compact Mode (hide KPI strip)',
      defaultValue: false,
    });
}
