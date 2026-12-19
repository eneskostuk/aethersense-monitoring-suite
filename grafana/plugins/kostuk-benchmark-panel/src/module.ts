/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * AetherSense AI Ablation & Coverage Benchmark Panel (Additional Grafana Panel #2)
 * Developed by Muhammet Enes Kostuk (2024502162), Fall 2026
 */

const AUTHOR_BADGE = 'Developed by Muhammet Enes Kostuk (2024502162), Fall 2026';

export function createBenchmarkPanelComponent(React: any, aiCore: any) {
  return function BenchmarkPanel(props: any) {
    const { width = 620, height = 380, options = {} } = props;
    const alpha = Number(options.alpha ?? 0.05);
    const badgeText = options.badgeText || AUTHOR_BADGE;
    const [selectedScenario, setSelectedScenario] = React.useState('all');

    const report = React.useMemo(() => aiCore.runAblationBenchmark({ alpha }), [alpha]);
    const metrics =
      selectedScenario === 'all'
        ? report.aggregateAblation
        : (report.scenarioResults.find((s: any) => s.scenario === selectedScenario)?.metrics ||
            report.aggregateAblation);

    const chartW = Math.max(360, width - 32);
    const chartH = Math.max(150, Math.min(210, height - 160));
    const padL = 38;
    const padR = 14;
    const padT = 14;
    const padB = 38;
    const plotW = chartW - padL - padR;
    const plotH = chartH - padT - padB;
    const groupW = plotW / Math.max(1, metrics.length);

    const downloadReport = () => {
      if (typeof document === 'undefined') return;
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aethersense-ablation-benchmark.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const shortLabel = (name: string) =>
      name
        .replace('Robust Z (MAD)', 'Robust Z')
        .replace('CUSUM Change-Point', 'CUSUM')
        .replace('Streaming Isolation', 'Isolation')
        .replace('Adaptive Conformal (ACI)', 'ACI')
        .replace('AetherSense Ensemble', 'Ensemble');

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
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 } },
        React.createElement(
          'div',
          null,
          React.createElement('div', { style: { fontSize: 13, fontWeight: 700, color: '#f8fafc' } }, 'AI Ablation & Coverage Benchmark'),
          React.createElement(
            'div',
            { style: { fontSize: 11, color: '#94a3b8' } },
            `Mean ACI Coverage: ${(report.meanCoverage * 100).toFixed(1)}% (target ${((1 - alpha) * 100).toFixed(0)}%) • Root-Cause Acc: ${(report.rootCauseAccuracy * 100).toFixed(0)}% • ${report.meanRuntimeMs < 0.1 ? '<0.1' : report.meanRuntimeMs.toFixed(1)} ms`
          )
        ),
        React.createElement(
          'div',
          { style: { display: 'flex', gap: 6, alignItems: 'center' } },
          React.createElement(
            'select',
            {
              value: selectedScenario,
              onChange: (e: any) => setSelectedScenario(e.target.value),
              style: {
                background: '#0f172a',
                color: '#f1f5f9',
                colorScheme: 'dark',
                border: '1px solid #475569',
                borderRadius: 5,
                padding: '3px 8px',
                fontSize: 11,
                height: 26,
                minWidth: 168,
                lineHeight: '18px',
              },
            },
            React.createElement('option', { value: 'all' }, 'All 6 Scenarios (Aggregate)'),
            ...report.scenarioResults.map((s: any) =>
              React.createElement('option', { key: s.scenario, value: s.scenario }, s.scenario)
            )
          ),
          React.createElement(
            'button',
            {
              onClick: downloadReport,
              style: {
                background: 'rgba(16,185,129,0.16)',
                border: '1px solid #10b981',
                color: '#6ee7b7',
                borderRadius: 5,
                padding: '3px 8px',
                fontSize: 11,
                cursor: 'pointer',
              },
            },
            'Export JSON'
          )
        )
      ),
      // Legend
      React.createElement(
        'div',
        { style: { display: 'flex', gap: 14, fontSize: 10.5, color: '#cbd5e1' } },
        React.createElement('span', null, React.createElement('span', { style: { color: '#38bdf8' } }, '■ '), 'Precision'),
        React.createElement('span', null, React.createElement('span', { style: { color: '#a855f7' } }, '■ '), 'Recall'),
        React.createElement('span', null, React.createElement('span', { style: { color: '#10b981' } }, '■ '), 'F1 Score')
      ),
      // Grouped Bar Chart
      React.createElement(
        'svg',
        { width: '100%', height: chartH, viewBox: `0 0 ${chartW} ${chartH}` },
        ...[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + plotH - t * plotH;
          return React.createElement(
            'g',
            { key: `yg-${t}` },
            React.createElement('line', { x1: padL, x2: chartW - padR, y1: y, y2: y, stroke: 'rgba(148,163,184,0.15)' }),
            React.createElement('text', { x: padL - 6, y: y + 3, textAnchor: 'end', fill: '#64748b', fontSize: 9.5 }, `${(t * 100).toFixed(0)}%`)
          );
        }),
        ...metrics.map((m: any, idx: number) => {
          const gx = padL + idx * groupW;
          const bw = Math.min(20, Math.max(8, (groupW - 18) / 3));
          const startX = gx + (groupW - bw * 3 - 4) / 2;
          const bar = (val: number, offset: number, color: string, title: string) => {
            const h = Math.max(2, val * plotH);
            return React.createElement(
              'rect',
              {
                x: startX + offset,
                y: padT + plotH - h,
                width: bw,
                height: h,
                rx: 3,
                fill: color,
              },
              React.createElement('title', null, `${m.detector} ${title}: ${(val * 100).toFixed(1)}%`)
            );
          };
          return React.createElement(
            'g',
            { key: `grp-${m.detector}` },
            bar(m.precision, 0, '#38bdf8', 'Precision'),
            bar(m.recall, bw + 2, '#a855f7', 'Recall'),
            bar(m.f1, (bw + 2) * 2, '#10b981', 'F1'),
            React.createElement(
              'text',
              { x: gx + groupW / 2, y: chartH - 20, textAnchor: 'middle', fill: '#cbd5e1', fontSize: 10, fontWeight: m.detector.includes('Ensemble') ? 700 : 500 },
              shortLabel(m.detector)
            ),
            React.createElement(
              'text',
              { x: gx + groupW / 2, y: chartH - 7, textAnchor: 'middle', fill: '#64748b', fontSize: 9 },
              `F1 ${(m.f1 * 100).toFixed(0)}%`
            )
          );
        })
      ),
      // Compact Scenario Status Pills
      React.createElement(
        'div',
        { style: { display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 10 } },
        ...report.scenarioResults.map((s: any) =>
          React.createElement(
            'span',
            {
              key: `pill-${s.scenario}`,
              onClick: () => setSelectedScenario(s.scenario),
              style: {
                cursor: 'pointer',
                padding: '2px 7px',
                borderRadius: 5,
                background: s.rootCauseCorrect ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.14)',
                border: `1px solid ${s.rootCauseCorrect ? '#10b98166' : '#f59e0b66'}`,
                color: s.rootCauseCorrect ? '#6ee7b7' : '#fcd34d',
              },
            },
            `${s.rootCauseCorrect ? '✓' : '△'} ${s.scenario} (${(s.empiricalCoverage * 100).toFixed(0)}% cov)`
          )
        )
      ),
      // Footer Badge
      React.createElement(
        'div',
        { style: { marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, borderTop: '1px solid rgba(51,65,85,0.5)', paddingTop: 5 } },
        React.createElement('span', { style: { color: '#64748b' } }, 'Live reproducible benchmark (in-browser TS)'),
        React.createElement(
          'span',
          { style: { color: '#7dd3fc', background: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.38)', borderRadius: 99, padding: '2px 8px', fontWeight: 600 } },
          badgeText
        )
      )
    );
  };
}

export function registerBenchmarkPanelOptions(builder: any) {
  return builder
    .addTextInput({ path: 'badgeText', name: 'Author Attribution Text', defaultValue: AUTHOR_BADGE })
    .addSliderInput({ path: 'alpha', name: 'Target Miscoverage (α)', defaultValue: 0.05, settings: { min: 0.01, max: 0.25, step: 0.01 } });
}
