import { clamp, correlationConfidence, laggedCorrelation, roundTo } from './stats.ts';
import type { CausalEdge, CausalGraph, CausalNodeSummary, SeriesAnalysisResult } from './types.ts';

/**
 * Cross-Metric Granger-Style Lagged Causal Discovery & Root-Cause DAG.
 *
 * For every ordered pair of metrics (X, Y), evaluates lagged correlation on
 * their standardized anomaly residual streams over lags l in [1..maxLag]:
 *
 *   directionalGain(X -> Y, l) = |corr(X_{t-l}, Y_t)| - |corr(Y_{t-l}, X_t)|
 *
 * Requiring positive directional gain filters out symmetric confounding
 * and identifies true lead-lag propagation edges. Root-cause candidates
 * are ranked by combining local anomaly severity, temporal precedence
 * (earlier onset), and weighted downstream propagation influence.
 */
export function discoverCausalGraph(
  seriesResults: readonly SeriesAnalysisResult[],
  maxLag = 8,
  minCorrelation = 0.28
): CausalGraph {
  const count = seriesResults.length;
  if (count === 0) {
    return {
      nodes: [],
      edges: [],
      rootCauseRanking: [],
      propagationChains: [],
      narrative: 'No telemetry series available for causal analysis.',
    };
  }

  // Use seasonal-trend residuals (absolute energy mixed with signed residual)
  // so both positive spikes and inverse relationships can be detected.
  const signals = seriesResults.map((s) => s.points.map((p) => p.decomposition.residual));
  const rawValues = seriesResults.map((s) => s.points.map((p) => p.value));

  const edges: CausalEdge[] = [];
  const safeMaxLag = Math.max(1, Math.min(20, Math.floor(maxLag)));

  for (let i = 0; i < count; i += 1) {
    for (let j = 0; j < count; j += 1) {
      if (i === j) {
        continue;
      }
      let bestLag = 1;
      let bestScore = -1;
      let bestCorr = 0;
      let bestRev = 0;
      let bestGain = 0;

      for (let lag = 1; lag <= safeMaxLag; lag += 1) {
        const fwdRes = laggedCorrelation(signals[i], signals[j], lag);
        const revRes = laggedCorrelation(signals[j], signals[i], lag);
        const fwdRaw = laggedCorrelation(rawValues[i], rawValues[j], lag);
        const revRaw = laggedCorrelation(rawValues[j], rawValues[i], lag);

        // Blend residual-space and raw-space lagged correlations for robustness to shifts.
        const fwd = Math.abs(fwdRes) >= Math.abs(fwdRaw) ? fwdRes : fwdRaw;
        const rev = Math.abs(fwdRes) >= Math.abs(fwdRaw) ? revRes : revRaw;
        const gain = Math.abs(fwd) - Math.abs(rev);
        const score = Math.abs(fwd) * 0.65 + Math.max(0, gain) * 0.35;

        if (score > bestScore) {
          bestScore = score;
          bestLag = lag;
          bestCorr = fwd;
          bestRev = rev;
          bestGain = gain;
        }
      }

      const absCorr = Math.abs(bestCorr);
      const nEff = Math.min(signals[i].length, signals[j].length) - bestLag;
      const conf = correlationConfidence(bestCorr, nEff);

      if (absCorr >= minCorrelation && bestGain > 0.03) {
        edges.push({
          from: seriesResults[i].name,
          to: seriesResults[j].name,
          lagSteps: bestLag,
          correlation: roundTo(bestCorr, 3),
          reverseCorrelation: roundTo(bestRev, 3),
          directionalGain: roundTo(bestGain, 3),
          strength: roundTo(clamp(absCorr * 0.7 + bestGain * 0.6, 0, 1), 3),
          sign: bestCorr >= 0 ? 'positive' : 'negative',
          confidence: roundTo(conf, 3),
        });
      }
    }
  }

  // Sort edges strongest-first and prune bidirectional duplicates if any slipped through.
  edges.sort((a, b) => b.strength - a.strength);
  const keptEdges: CausalEdge[] = [];
  const seenPairs = new Set<string>();
  for (const edge of edges) {
    const revKey = `${edge.to}=>${edge.from}`;
    if (seenPairs.has(revKey)) {
      continue;
    }
    seenPairs.add(`${edge.from}=>${edge.to}`);
    keptEdges.push(edge);
  }

  const outMap = new Map<string, CausalEdge[]>();
  const inMap = new Map<string, CausalEdge[]>();
  for (const s of seriesResults) {
    outMap.set(s.name, []);
    inMap.set(s.name, []);
  }
  for (const edge of keptEdges) {
    outMap.get(edge.from)?.push(edge);
    inMap.get(edge.to)?.push(edge);
  }

  // Determine robust onset index per metric using anomaly clusters (reduces single-noise-spike hijacking).
  const robustOnsets = new Map<string, number | null>();
  const incidentActiveMap = new Map<string, boolean>();
  for (const s of seriesResults) {
    const anomPts = s.points.filter((p) => p.isAnomaly);
    const strongPts = anomPts.filter((p) => p.severity === 'critical' || p.ensembleScore >= 0.72);
    const hasIncident = anomPts.length >= 2 || strongPts.length >= 1;
    incidentActiveMap.set(s.name, hasIncident);

    let onset: number | null = null;
    if (hasIncident) {
      // Prefer the earliest point belonging to a cluster of >=2 anomalies within 8 steps, or a critical spike.
      for (let k = 0; k < anomPts.length; k += 1) {
        const curr = anomPts[k];
        const next = anomPts[k + 1];
        const inCluster = next && next.index - curr.index <= 8;
        if (inCluster || curr.severity === 'critical') {
          onset = curr.index;
          break;
        }
      }
      if (onset === null && anomPts.length > 0) {
        onset = anomPts[0].index;
      }
    }
    robustOnsets.set(s.name, onset);
  }

  // Compute earliest incident onset across actively anomalous metrics.
  const onsetIndices = [...robustOnsets.values()].filter((v): v is number => v !== null);
  const minOnset = onsetIndices.length > 0 ? Math.min(...onsetIndices) : 0;
  const maxOnset = onsetIndices.length > 0 ? Math.max(...onsetIndices) : 1;
  const onsetSpan = Math.max(1, maxOnset - minOnset);

  const countReachable = (start: string, adjacency: Map<string, CausalEdge[]>, dir: 'out' | 'in') => {
    const visited = new Set<string>([start]);
    const queue = [start];
    while (queue.length > 0) {
      const curr = queue.shift() as string;
      const list = adjacency.get(curr) ?? [];
      for (const e of list) {
        const next = dir === 'out' ? e.to : e.from;
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return visited.size - 1;
  };

  const nodes: CausalNodeSummary[] = seriesResults.map((s) => {
    const outs = outMap.get(s.name) ?? [];
    const ins = inMap.get(s.name) ?? [];
    const outWeight = outs.reduce((acc, e) => acc + e.strength, 0);
    const inWeight = ins.reduce((acc, e) => acc + e.strength, 0);
    const anomalyLevel = clamp(
      s.summary.maxEnsembleScore * 0.5 + Math.min(1, s.summary.anomalyCount / 12) * 0.5,
      0,
      1
    );

    const hasIncident = incidentActiveMap.get(s.name) === true;
    const robustOnset = robustOnsets.get(s.name) ?? null;
    const precedenceBonus =
      hasIncident && robustOnset !== null
        ? clamp(1 - (robustOnset - minOnset) / onsetSpan, 0, 1)
        : 0;

    // Higher score if metric anomalies are sustained, started earlier, and propagate outward more than inward.
    const propagationScore = clamp((outWeight - inWeight * 0.6) / 2.0 + 0.35, 0, 1);
    const rootCauseScore = hasIncident
      ? clamp(anomalyLevel * 0.25 + precedenceBonus * 0.38 + propagationScore * 0.37, 0, 1)
      : clamp(propagationScore * 0.22, 0, 1);

    return {
      name: s.name,
      anomalyScore: roundTo(s.summary.maxEnsembleScore, 3),
      anomalyCount: s.summary.anomalyCount,
      isRootCandidate: false,
      rootCauseScore: roundTo(rootCauseScore, 3),
      firstAnomalyIndex: robustOnset,
      outDegree: outs.length,
      inDegree: ins.length,
      upstreamCount: countReachable(s.name, inMap, 'in'),
      downstreamCount: countReachable(s.name, outMap, 'out'),
    };
  });

  nodes.sort((a, b) => b.rootCauseScore - a.rootCauseScore);
  // Suppress spurious root-cause declaration on nominal systems: rank incident-active nodes first.
  const rankedIncidentNodes = nodes.filter(
    (n) => incidentActiveMap.get(n.name) === true && n.anomalyCount >= 2
  );
  const topRootNode = rankedIncidentNodes[0];
  const hasRealRoot = topRootNode !== undefined;
  const topRoot = hasRealRoot ? topRootNode.name : null;

  const finalNodes = nodes.map((n) => ({
    ...n,
    isRootCandidate: hasRealRoot && n.name === topRoot,
  }));

  // Ensure nodes array itself stays sorted by rootCauseScore descending.
  finalNodes.sort((a, b) => b.rootCauseScore - a.rootCauseScore);

  // Build readable propagation chains starting from top root candidates.
  const propagationChains: string[][] = [];
  const roots = finalNodes.filter((n) => n.outDegree > 0).slice(0, 2);
  for (const r of roots) {
    const chain = [r.name];
    const used = new Set<string>([r.name]);
    let current = r.name;
    for (let depth = 0; depth < 4; depth += 1) {
      const nextEdge = (outMap.get(current) ?? [])
        .filter((e) => !used.has(e.to))
        .sort((a, b) => b.strength - a.strength)[0];
      if (!nextEdge) {
        break;
      }
      chain.push(nextEdge.to);
      used.add(nextEdge.to);
      current = nextEdge.to;
    }
    if (chain.length >= 2) {
      propagationChains.push(chain);
    }
  }

  let narrative: string;
  if (!topRoot) {
    narrative =
      keptEdges.length > 0
        ? `System stable. Discovered ${keptEdges.length} baseline lag dependency link(s), led by ${keptEdges[0].from} -> ${keptEdges[0].to} (lag ${keptEdges[0].lagSteps}, r=${keptEdges[0].correlation}).`
        : 'System stable. No statistically significant anomalies or directional lag cascades detected.';
  } else {
    const primaryChain = propagationChains[0];
    const chainText = primaryChain
      ? ` Propagation path: ${primaryChain.join(' -> ')}.`
      : '';
    narrative = `Probable root cause: ${topRoot} (score ${finalNodes[0].rootCauseScore.toFixed(2)}, ${finalNodes[0].anomalyCount} anomalies, ${finalNodes[0].downstreamCount} downstream metric(s)).${chainText}`;
  }

  return {
    nodes: finalNodes,
    edges: keptEdges,
    rootCauseRanking: finalNodes.map((n) => n.name),
    propagationChains,
    narrative,
  };
}
