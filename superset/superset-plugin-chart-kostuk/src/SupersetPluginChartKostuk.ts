/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Apache Superset 4.1 Chart Component: Muhammet Enes Kostuk - AetherSense Chart
 * Runs the shared AetherSense AI engine (Ensemble + Adaptive Conformal Inference +
 * Causal Lag Discovery) directly inside Superset Explore & Dashboards.
 *
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

export function createSupersetKostukChart(React: any, aiCore: any) {
  return function SupersetPluginChartKostuk(props: any) {
    const {
      width = 720,
      height = 380,
      data = [],
      headerText = 'Muhammet Enes Kostuk — AetherSense AI Telemetry',
      accentColor = '#38bdf8',
      alpha = 0.05,
      anomalyThreshold = 0.62,
      showConformalBand = true,
      enableWebSocket = false,
      wsUrl = 'ws://localhost:8091/ws',
      authorBadge = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026',
    } = props;

    const [hoverIdx, setHoverIdx] = React.useState(null as number | null);
    const [selectedMetricIdx, setSelectedMetricIdx] = React.useState(0);
    const [wsRecords, setWsRecords] = React.useState([] as any[]);
    const [wsLive, setWsLive] = React.useState(false);

    React.useEffect(() => {
      if (!enableWebSocket || typeof WebSocket === 'undefined') {
        setWsLive(false);
        return undefined;
      }
      let active = true;
      let socket: any;
      try {
        socket = new WebSocket(wsUrl);
        socket.onopen = () => { if (active) setWsLive(true); };
        socket.onmessage = (evt: any) => {
          if (!active) return;
          try {
            const msg = JSON.parse(String(evt.data));
            if (msg.type === 'snapshot' && Array.isArray(msg.records)) {
              setWsRecords(msg.records.slice(-120));
            } else if (msg.type === 'telemetry' && msg.record) {
              setWsRecords((prev: any[]) => [...prev.slice(-119), msg.record]);
            }
          } catch {
            // ignore
          }
        };
        socket.onerror = () => { if (active) setWsLive(false); };
        socket.onclose = () => { if (active) setWsLive(false); };
      } catch {
        setWsLive(false);
      }
      return () => {
        active = false;
        if (socket && socket.readyState <= 1) socket.close();
      };
    }, [enableWebSocket, wsUrl]);

    const seriesList = React.useMemo(() => {
      if (enableWebSocket && wsRecords.length >= 16) {
        const keys = Object.keys(wsRecords[0].metrics || {});
        return keys.map((k) => ({
          name: k,
          points: wsRecords.map((r: any) => ({ timestamp: r.timestamp, value: Number(r.metrics[k] ?? 0) })),
        }));
      }
      if (Array.isArray(data) && data.length >= 8) {
        const sample = data[0] || {};
        const numericKeys = Object.keys(sample).filter(
          (k) => k !== 'timestamp' && k !== '__timestamp' && typeof Number(sample[k]) === 'number' && Number.isFinite(Number(sample[k]))
        );
        if (numericKeys.length > 0) {
          return numericKeys.slice(0, 6).map((k) => ({
            name: k,
            points: data.map((row: any, i: number) => ({
              timestamp: Number(row.timestamp ?? row.__timestamp ?? Date.now() - (data.length - i) * 10000),
              value: Number(row[k] ?? 0),
            })),
          }));
        }
      }
      return aiCore.generateSyntheticDataset('cascading_failure', 120, 42).series;
    }, [data, enableWebSocket, wsRecords]);

    const analysis = React.useMemo(
      () => aiCore.analyzeMultiSeries(seriesList, { alpha, anomalyThreshold }),
      [seriesList, alpha, anomalyThreshold]
    );

    const safeIdx = Math.min(selectedMetricIdx, Math.max(0, analysis.series.length - 1));
    const current = analysis.series[safeIdx];
    const pts = current ? current.points : [];

    const chartW = Math.max(260, width - 28);
    const chartH = Math.max(130, height - 135);
    const padL = 46;
    const padR = 14;
    const padT = 12;
    const padB = 22;
    const plotW = Math.max(100, chartW - padL - padR);
    const plotH = Math.max(60, chartH - padT - padB);

    let yMin = 0;
    let yMax = 100;
    if (pts.length > 0) {
      const vals: number[] = [];
      for (const p of pts) {
        vals.push(p.value, p.decomposition.expected);
        if (showConformalBand) vals.push(p.conformal.lower, p.conformal.upper);
      }
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      const pad = Math.max(1, (hi - lo) * 0.12);
      yMin = lo - pad;
      yMax = hi + pad;
    }
    const xOf = (i: number) => padL + (pts.length <= 1 ? 0 : (i / (pts.length - 1)) * plotW);
    const yOf = (v: number) => padT + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;
    const linePath = (arr: number[]) =>
      arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ');
    const bandPath =
      showConformalBand && pts.length > 1
        ? [
            ...pts.map((p: any, i: number) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.conformal.upper).toFixed(1)}`),
            ...[...pts].reverse().map((p: any, ri: number) => `L ${xOf(pts.length - 1 - ri).toFixed(1)} ${yOf(p.conformal.lower).toFixed(1)}`),
            'Z',
          ].join(' ')
        : '';

    const activeRoot = analysis.causal.nodes[0];

    return React.createElement(
      'div',
      {
        style: {
          width,
          height,
          background: 'linear-gradient(180deg, #0b1120 0%, #0f172a 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 14,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          borderRadius: 10,
          overflow: 'hidden',
        },
      },
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
        React.createElement(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8 } },
          React.createElement('span', { style: { fontSize: 13.5, fontWeight: 700, color: '#f8fafc' } }, headerText),
          React.createElement(
            'span',
            {
              style: {
                fontSize: 10,
                padding: '2px 7px',
                borderRadius: 99,
                background: wsLive ? 'rgba(16,185,129,0.2)' : 'rgba(56,189,248,0.16)',
                color: wsLive ? '#6ee7b7' : '#7dd3fc',
                border: `1px solid ${wsLive ? '#10b98166' : '#38bdf866'}`,
              },
            },
            wsLive ? '● WS LIVE' : 'SUPERSET 4.1 PLUGIN'
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
          ...analysis.series.map((s: any, i: number) =>
            React.createElement(
              'button',
              {
                key: s.name,
                onClick: () => setSelectedMetricIdx(i),
                style: {
                  background: i === safeIdx ? `${accentColor}30` : 'rgba(30,41,59,0.85)',
                  color: i === safeIdx ? '#f8fafc' : '#94a3b8',
                  border: `1px solid ${i === safeIdx ? accentColor : '#334155'}`,
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  cursor: 'pointer',
                },
              },
              s.name
            )
          )
        )
      ),
      current
        ? React.createElement(
            'div',
            { style: { display: 'flex', gap: 14, fontSize: 11, color: '#cbd5e1', flexWrap: 'wrap' } },
            React.createElement('span', null, `Anomalies: `, React.createElement('strong', { style: { color: current.summary.anomalyCount > 0 ? '#fb7185' : '#6ee7b7' } }, current.summary.anomalyCount)),
            React.createElement('span', null, `ACI Coverage: `, React.createElement('strong', { style: { color: '#7dd3fc' } }, `${(current.summary.empiricalCoverage * 100).toFixed(1)}%`)),
            React.createElement('span', null, `Root Cause: `, React.createElement('strong', { style: { color: '#fbbf24' } }, activeRoot?.isRootCandidate ? activeRoot.name : 'Nominal')),
            React.createElement('span', null, `Compute: ${analysis.computedInMs.toFixed(1)} ms`)
          )
        : null,
      React.createElement(
        'div',
        { style: { position: 'relative', flex: 1, minHeight: 110 } },
        React.createElement(
          'svg',
          {
            width: '100%',
            height: '100%',
            viewBox: `0 0 ${chartW} ${chartH}`,
            preserveAspectRatio: 'none',
            onMouseMove: (e: any) => {
              if (pts.length === 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / Math.max(1, plotW)));
              setHoverIdx(Math.round(frac * (pts.length - 1)));
            },
            onMouseLeave: () => setHoverIdx(null),
          },
          ...[0, 0.5, 1].map((t) => {
            const v = yMin + t * (yMax - yMin);
            return React.createElement(
              'g',
              { key: `sg-${t}` },
              React.createElement('line', { x1: padL, x2: chartW - padR, y1: yOf(v), y2: yOf(v), stroke: 'rgba(148,163,184,0.14)' }),
              React.createElement('text', { x: padL - 6, y: yOf(v) + 3, textAnchor: 'end', fill: '#64748b', fontSize: 9.5 }, v.toFixed(0))
            );
          }),
          bandPath ? React.createElement('path', { d: bandPath, fill: `${accentColor}24`, stroke: `${accentColor}44` }) : null,
          pts.length > 0 ? React.createElement('path', { d: linePath(pts.map((p: any) => p.decomposition.expected)), fill: 'none', stroke: '#94a3b8', strokeDasharray: '4 3', strokeWidth: 1.2 }) : null,
          pts.length > 0 ? React.createElement('path', { d: linePath(pts.map((p: any) => p.value)), fill: 'none', stroke: accentColor, strokeWidth: 2.1 }) : null,
          ...pts.filter((p: any) => p.isAnomaly).map((p: any) =>
            React.createElement('circle', { key: `sa-${p.index}`, cx: xOf(p.index), cy: yOf(p.value), r: 4, fill: '#f43f5e', stroke: '#0f172a', strokeWidth: 1.2 })
          ),
          hoverIdx !== null && pts[hoverIdx]
            ? React.createElement('circle', { cx: xOf(hoverIdx), cy: yOf(pts[hoverIdx].value), r: 5, fill: '#f8fafc', stroke: accentColor, strokeWidth: 2 })
            : null
        ),
        hoverIdx !== null && pts[hoverIdx]
          ? React.createElement(
              'div',
              {
                style: {
                  position: 'absolute',
                  top: 6,
                  right: 12,
                  background: 'rgba(2,6,23,0.92)',
                  border: `1px solid ${accentColor}88`,
                  borderRadius: 6,
                  padding: '5px 8px',
                  fontSize: 10.5,
                  pointerEvents: 'none',
                },
              },
              `#${pts[hoverIdx].index} val=${pts[hoverIdx].value} | ACI=[${pts[hoverIdx].conformal.lower}, ${pts[hoverIdx].conformal.upper}] | Ens=${(pts[hoverIdx].ensembleScore * 100).toFixed(0)}%`
            )
          : null
      ),
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(51,65,85,0.55)', paddingTop: 6, fontSize: 10.5, gap: 8 } },
        React.createElement('span', { style: { color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, analysis.causal.narrative),
        React.createElement(
          'span',
          { style: { color: '#7dd3fc', background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.4)', borderRadius: 99, padding: '2px 8px', fontWeight: 600, whiteSpace: 'nowrap' } },
          authorBadge
        )
      )
    );
  };
}
