/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense Causal Lag & Root-Cause DAG Panel (Additional Grafana Panel #1)
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';

function readValues(field: any): any[] {
  if (!field || !field.values) return [];
  if (Array.isArray(field.values)) return field.values;
  if (typeof field.values.toArray === 'function') return field.values.toArray();
  return [];
}

function extractSeries(data: any, aiCore: any): any[] {
  const frames = data?.series || [];
  const out: any[] = [];
  for (const frame of frames) {
    const fields = frame.fields || [];
    const timeField = fields.find((f: any) => f.type === 'time' || String(f.name).toLowerCase() === 'time');
    const numericFields = fields.filter((f: any) => f.type === 'number');
    const times = timeField ? readValues(timeField) : [];
    for (const nf of numericFields) {
      const vals = readValues(nf);
      const points = vals
        .map((v, i) => ({
          timestamp: Number(times[i] ?? Date.now() - (vals.length - i) * 10000),
          value: Number(v),
        }))
        .filter((p) => Number.isFinite(p.value));
      if (points.length >= 12) {
        out.push({
          name: numericFields.length === 1 && frame.name ? frame.name : nf.name || frame.name,
          points,
        });
      }
    }
  }
  return out.length >= 2 ? out : aiCore.generateSyntheticDataset('cascading_failure', 150, 42).series;
}

export function createCausalGraphPanelComponent(React: any, aiCore: any) {
  return function CausalGraphPanel(props: any) {
    const { data, width = 620, height = 380, options = {} } = props;
    const maxLag = Number(options.maxCausalLag ?? 8);
    const minCorr = Number(options.minCorrelation ?? 0.25);
    const badgeText = options.badgeText || AUTHOR_BADGE;

    const [selectedNode, setSelectedNode] = React.useState(null as string | null);

    const analysis = React.useMemo(() => {
      const series = extractSeries(data, aiCore);
      return aiCore.analyzeMultiSeries(series, {
        maxCausalLag: maxLag,
        causalMinCorrelation: minCorr,
      });
    }, [data, maxLag, minCorr]);

    const { nodes, edges, propagationChains, narrative } = analysis.causal;
    const svgW = Math.max(360, width - 24);
    const svgH = Math.max(190, Math.min(280, height - 135));
    const cx = svgW / 2;
    const cy = svgH / 2;
    const rx = Math.max(115, svgW * 0.34);
    const ry = Math.max(65, svgH * 0.31);

    const posMap: Record<string, { x: number; y: number }> = {};
    nodes.forEach((n: any, i: number) => {
      const angle = Math.PI + (2 * Math.PI * i) / Math.max(1, nodes.length);
      posMap[n.name] = {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      };
    });

    const isEdgeHighlighted = (e: any) =>
      !selectedNode || e.from === selectedNode || e.to === selectedNode;

    const selectedEdgesIn = selectedNode ? edges.filter((e: any) => e.to === selectedNode) : [];
    const selectedEdgesOut = selectedNode ? edges.filter((e: any) => e.from === selectedNode) : [];

    return React.createElement(
      'div',
      {
        style: {
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #0b1120 0%, #111827 100%)',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: 12,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          borderRadius: 8,
          overflow: 'hidden',
        },
      },
      // Header
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 } },
        React.createElement(
          'div',
          null,
          React.createElement('div', { style: { fontSize: 13, fontWeight: 700, color: '#f8fafc' } }, 'Causal Lag & Root-Cause DAG'),
          React.createElement('div', { style: { fontSize: 11, color: '#94a3b8' } }, `${edges.length} directed lag edge(s) • Click any node to trace propagation`)
        ),
        selectedNode
          ? React.createElement(
              'button',
              {
                onClick: () => setSelectedNode(null),
                style: {
                  background: 'rgba(56,189,248,0.16)',
                  border: '1px solid #38bdf8',
                  color: '#e0f2fe',
                  borderRadius: 6,
                  padding: '3px 8px',
                  fontSize: 11,
                  cursor: 'pointer',
                },
              },
              'Reset Selection'
            )
          : null
      ),
      // SVG DAG Canvas
      React.createElement(
        'div',
        { style: { flex: 1, minHeight: 160, display: 'flex', alignItems: 'center', justifyContent: 'center' } },
        React.createElement(
          'svg',
          { width: '100%', height: '100%', viewBox: `0 0 ${svgW} ${svgH}` },
          React.createElement(
            'defs',
            null,
            React.createElement(
              'marker',
              { id: 'arrow-normal', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
              React.createElement('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#38bdf8' })
            ),
            React.createElement(
              'marker',
              { id: 'arrow-hot', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
              React.createElement('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#f43f5e' })
            )
          ),
          // Directed Edges
          ...edges.map((e: any, idx: number) => {
            const p1 = posMap[e.from];
            const p2 = posMap[e.to];
            if (!p1 || !p2) return null;
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / len;
            const uy = dy / len;
            const padStart = 42;
            const padEnd = 46;
            const sx = p1.x + ux * padStart;
            const sy = p1.y + uy * padStart;
            const ex = p2.x - ux * padEnd;
            const ey = p2.y - uy * padEnd;
            // Offset edge control & label cleanly so diagonal crossing pairs never collide.
            const curveSign = e.from < e.to ? 1 : -1;
            const curveOffset = Math.abs(dx) > 120 && Math.abs(dy) > 40 ? 28 * curveSign : 16 * curveSign;
            const mx = (sx + ex) / 2 - uy * curveOffset;
            const my = (sy + ey) / 2 + ux * curveOffset;
            const labelX = (sx + ex) / 2 - uy * (curveOffset * 1.15) + (Math.abs(ux) < 0.35 ? 24 * curveSign : 0);
            const labelY = (sy + ey) / 2 + ux * (curveOffset * 1.15) + (Math.abs(uy) < 0.35 ? 16 * curveSign : 0);
            const highlighted = isEdgeHighlighted(e);
            const stroke =
              selectedNode && e.from === selectedNode
                ? '#f43f5e'
                : selectedNode && e.to === selectedNode
                  ? '#f59e0b'
                  : e.strength >= 0.65
                    ? '#f43f5e'
                    : '#38bdf8';

            return React.createElement(
              'g',
              { key: `e-${idx}`, opacity: highlighted ? 0.95 : 0.18 },
              React.createElement('path', {
                d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
                fill: 'none',
                stroke,
                strokeWidth: 1.5 + e.strength * 2.6,
                markerEnd: stroke === '#f43f5e' ? 'url(#arrow-hot)' : 'url(#arrow-normal)',
              }),
              React.createElement(
                'rect',
                {
                  x: labelX - 31,
                  y: labelY - 9,
                  width: 62,
                  height: 17,
                  rx: 5,
                  fill: '#020617',
                  stroke: `${stroke}88`,
                  strokeWidth: 0.9,
                }
              ),
              React.createElement(
                'text',
                {
                  x: labelX,
                  y: labelY + 3,
                  textAnchor: 'middle',
                  fill: '#e2e8f0',
                  fontSize: 9.5,
                  fontWeight: 600,
                },
                `+${e.lagSteps}t r=${e.correlation}`
              )
            );
          }),
          // Metric Nodes
          ...nodes.map((n: any) => {
            const p = posMap[n.name];
            if (!p) return null;
            const isSelected = selectedNode === n.name;
            const border = n.isRootCandidate
              ? '#f43f5e'
              : n.anomalyCount > 0
                ? '#f59e0b'
                : '#38bdf8';
            return React.createElement(
              'g',
              {
                key: `n-${n.name}`,
                style: { cursor: 'pointer' },
                onClick: () => setSelectedNode(isSelected ? null : n.name),
              },
              n.isRootCandidate
                ? React.createElement('ellipse', {
                    cx: p.x,
                    cy: p.y,
                    rx: 68,
                    ry: 31,
                    fill: 'rgba(244,63,94,0.16)',
                    stroke: 'rgba(244,63,94,0.45)',
                    strokeDasharray: '4 3',
                  })
                : null,
              React.createElement('rect', {
                x: p.x - 60,
                y: p.y - 24,
                width: 120,
                height: 48,
                rx: 10,
                fill: isSelected ? '#1e293b' : '#0f172a',
                stroke: border,
                strokeWidth: isSelected || n.isRootCandidate ? 2.4 : 1.5,
              }),
              React.createElement(
                'text',
                { x: p.x, y: p.y - 5, textAnchor: 'middle', fill: '#f8fafc', fontSize: 10.5, fontWeight: 700 },
                n.isRootCandidate ? `★ ${n.name}` : n.name
              ),
              React.createElement(
                'text',
                { x: p.x, y: p.y + 12, textAnchor: 'middle', fill: '#94a3b8', fontSize: 9.5 },
                `RC:${n.rootCauseScore.toFixed(2)} • ${n.anomalyCount} anom`
              )
            );
          })
        )
      ),
      // Selected Node Details or Propagation Summary
      React.createElement(
        'div',
        {
          style: {
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(51,65,85,0.7)',
            borderRadius: 6,
            padding: '6px 10px',
            fontSize: 11,
            color: '#cbd5e1',
          },
        },
        selectedNode
          ? `Node ${selectedNode}: ${selectedEdgesIn.length} upstream cause(s) [${selectedEdgesIn.map((e: any) => `${e.from}(+${e.lagSteps}t)`).join(', ') || 'none'}] • ${selectedEdgesOut.length} downstream impact(s) [${selectedEdgesOut.map((e: any) => `${e.to}(+${e.lagSteps}t)`).join(', ') || 'none'}]`
          : `${narrative}${propagationChains.length > 0 ? ` • Chain: ${propagationChains[0].join(' → ')}` : ''}`
      ),
      // Footer Badge
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, borderTop: '1px solid rgba(51,65,85,0.5)', paddingTop: 5 } },
        React.createElement('span', { style: { color: '#64748b' } }, 'Method: Directional Lagged Correlation Asymmetry (Granger-lite)'),
        React.createElement(
          'span',
          { style: { color: '#7dd3fc', background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.38)', borderRadius: 99, padding: '2px 8px', fontWeight: 600 } },
          badgeText
        )
      )
    );
  };
}

export function registerCausalPanelOptions(builder: any) {
  return builder
    .addTextInput({ path: 'badgeText', name: 'Author Attribution Text', defaultValue: AUTHOR_BADGE })
    .addSliderInput({ path: 'maxCausalLag', name: 'Max Lag Steps', defaultValue: 8, settings: { min: 2, max: 16, step: 1 } })
    .addSliderInput({ path: 'minCorrelation', name: 'Min Directional Correlation', defaultValue: 0.25, settings: { min: 0.1, max: 0.8, step: 0.05 } });
}
