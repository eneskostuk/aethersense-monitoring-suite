# AetherSense Research Methodology: Client-Side Adaptive Conformal Anomaly Detection & Causal Lag Discovery

**Author:** Muhammet Enes Kostuk (`2024502162`)  
**Course:** MIS 233.01 Advanced Web Development, Boğaziçi University — Fall 2026  
**Purpose:** Research & Methodology Companion for the **AI** and **VBB (Very Big Bonus)** Evaluation Criteria

---

## 1. Research Motivation & Problem Statement

Modern web dashboards (Grafana, Apache Superset) typically visualize raw telemetry streams while deferring anomaly detection and root-cause analysis to heavy server-side ML backends or paid external LLM APIs. This creates three practical limitations:

1. **Latency & privacy:** Sending high-frequency operational telemetry to third-party APIs introduces cost, latency, and data-governance risk.
2. **Threshold fragility:** Static thresholds fail under seasonal load fluctuations, while Gaussian $\mu \pm 3\sigma$ intervals lose validity under non-stationary regime shifts.
3. **Symptom flooding without causation:** When a database queue saturates, downstream CPU, latency, and HTTP 5xx alerts fire simultaneously, burying the true root cause.

**Research Hypothesis:** *A zero-dependency, browser-native ensemble combining distribution-free Adaptive Conformal Inference (ACI) with directional lagged correlation asymmetry (Granger-lite) can achieve near-nominal interval coverage ($\approx 1-\alpha$), sub-50 ms execution latency, competitive F1 vs. single detectors, and actionable root-cause identification across cascading microservice faults—without any backend ML server or API key.*

---

## 2. Mathematical Formulation

All steps execute strictly **causally (no lookahead leakage)**: at step $t$, the expected baseline $\hat{y}_t$ and prediction interval $C_t$ are computed **before** observing $y_t$.

### 2.1 Online Seasonal-Trend Decomposition (STL-lite)
For seasonal period $P$ (default $P = 24$), let $b(t) = t \bmod P$:
$$\hat{y}_t = T_{t-1} + S_{t-1}[b(t)], \qquad r_t = y_t - \hat{y}_t$$
After scoring $y_t$, trend and seasonal buckets update via EWMA with **anomaly-damped learning rates** ($\lambda_{\text{damp}} = 0.12\lambda$ when flagged anomalous) to prevent sustained faults from poisoning the normal baseline.

### 2.2 Robust Residual Scale (Median / MAD)
Over a sliding residual window $W_t$:
$$\hat{\sigma}_t = \max\big(1.4826 \cdot \text{MAD}(W_t),\; \epsilon\big)$$
Scaling by $1.4826$ makes MAD consistent with Gaussian standard deviation while remaining resistant to extreme outlier contamination.

### 2.3 Four Complementary Detectors
1. **Robust Z (MAD):** $z_t = |r_t - \text{med}(W_t)| / \hat{\sigma}_t$, mapped smoothly via sigmoid into $[0,1]$. Strong on point spikes.
2. **Two-Sided CUSUM (Page-Hinkley style):**
   $$C_t^+ = \max(0, C_{t-1}^+ + \tilde{r}_t - k), \qquad C_t^- = \max(0, C_{t-1}^- - \tilde{r}_t - k)$$
   Fires a change-point event when $\max(C_t^+, C_t^-) \ge h$ (with cooldown and soft reset). Strong on persistent step shifts and gradual drifts.
3. **Streaming Projection Isolation Scorer:** Embeds each tick into a 3D behavioral vector $[\tilde{r}_t,\; \Delta y_t / (1.4\hat{\sigma}_t),\; \text{vol}_{10}(y)/\hat{\sigma}_t - 1]$ and scores distance/extreme-vote rate across 7 deterministic projection axes against a conservative rolling reservoir.
4. **Adaptive Conformal Inference (ACI)** *(inspired by Gibbs & Candès, 2021)*:
   - Nonconformity score: $s_t = |y_t - \hat{y}_t| / \hat{\sigma}_t$
   - Finite-sample conformal quantile: $q_t = Q_{\lceil (n+1)(1-\alpha_t)\rceil / n}(\mathcal{S}_t)$
   - Prediction interval: $C_t = [\hat{y}_t - q_t\hat{\sigma}_t,\; \hat{y}_t + q_t\hat{\sigma}_t]$
   - Online coverage feedback:
     $$\alpha_{t+1} = \text{clip}\big(\alpha_t + \gamma(\alpha - \mathbb{I}[y_t \notin C_t]),\; 0.005,\; 0.45\big)$$
   - Inductive conformal p-value anomaly score: $p_t = \frac{1 + \sum_{s \in \mathcal{S}_t}\mathbb{I}[s \ge s_t]}{|\mathcal{S}_t| + 1}$.

### 2.4 Agreement-Calibrated Meta-Ensemble
Let $w = (0.30, 0.22, 0.22, 0.26)$ weight `[RobustZ, CUSUM, Isolation, ACI]`. With weighted mean $\bar{a}_t$ and active vote count $v_t = \sum_d \mathbb{I}[a_{t,d} \ge 0.52]$:
$$E_t = \text{clip}(\bar{a}_t \cdot m(v_t), 0, 1), \qquad m(v_t) = \begin{cases} 1.12 & v_t \ge 3 \\ 1.00 & v_t \in \{1,2\} \\ 0.85 & v_t = 0 \end{cases}$$

### 2.5 Directional Lagged Causal Discovery (Granger-lite)
For each ordered metric pair $(X, Y)$ and lag $\ell \in [1..L_{\max}]$:
$$\text{Gain}(X \to Y, \ell) = |r(X_{t-\ell}, Y_t)| - |r(Y_{t-\ell}, X_t)|$$
Requiring $\text{Gain} > 0.03$ suppresses symmetric lag-0 confounding. Candidate root causes are ranked by blending:
- Sustained anomaly intensity ($0.25$)
- Cluster-based temporal precedence onset bonus ($0.38$)
- Net outbound propagation strength ($0.37$)

---

## 3. Experimental Setup & Reproducibility

Run the exact deterministic evaluation locally at any time:

```bash
npm run benchmark
```

- **PRNG:** Deterministic Mulberry32 seeded per scenario.
- **Series Length:** 180 ticks × 4 coupled microservice metrics (`db_queue_depth`, `cpu_usage_pct`, `api_latency_ms`, `error_rate_pct`) with realistic baseline causal coupling.
- **Scenarios (6):** `normal`, `spike`, `step_shift`, `drift`, `oscillation`, `cascading_failure`.
- **Evaluation Window:** Strictly post-warmup ($t \ge 18$).

---

## 4. Empirical Results & Ablation Study

Recorded directly from `docs/benchmark-results.json`:

| Detector | Precision | Recall | F1 | FPR | Delay | Coverage |
|---|---:|---:|---:|---:|---:|---:|
| Robust Z (MAD) | 0.665 | 0.792 | 0.723 | 0.063 | 2.0 ticks | — |
| CUSUM Change-Point | 0.513 | 0.913 | 0.657 | 0.136 | 0.6 ticks | — |
| Streaming Isolation | 0.640 | 0.741 | 0.687 | 0.065 | 1.6 ticks | — |
| Adaptive Conformal (ACI) | 0.597 | 0.339 | 0.432 | **0.036** | 0.8 ticks | **92.85%** |
| **AetherSense Ensemble** | **0.659** | **0.794** | **0.720** | **0.065** | **1.5 ticks** | **92.85%** |

Per-scenario root-cause & coverage breakdown:

| Scenario | Ensemble F1 | ACI Coverage | Predicted Root Cause | Ground Truth | Match | Compute Time |
|---|---:|---:|---|---|---|---:|
| `normal` | 0.000 (no faults) | **94.8%** | `null` | `null` | PASS | 32.6 ms |
| `spike` | 0.762 | **95.2%** | `cpu_usage_pct` | `db_queue_depth` | MISS | 18.5 ms |
| `step_shift` | **0.809** | **94.3%** | `db_queue_depth` | `db_queue_depth` | PASS | 14.3 ms |
| `drift` | 0.711 | 87.6% | `null` | `cpu_usage_pct` | MISS | 14.9 ms |
| `oscillation` | 0.541 | **94.0%** | `cpu_usage_pct` | `cpu_usage_pct` | PASS | 22.4 ms |
| `cascading_failure` | 0.699 | 91.2% | `db_queue_depth` | `db_queue_depth` | PASS | 14.3 ms |

---

## 5. Discussion, Honest Limitations & Future Work

### Key Findings
1. **Conformal calibration works in-browser:** Mean coverage across all 6 scenarios (including non-stationary shifts!) is **92.85%** vs. **95.0%** nominal, and **94.8%–95.2%** on stationary/spike scenarios.
2. **Speed-accuracy trade-off:** The Ensemble delivers **25% faster detection** than Robust Z alone (`1.5t` vs `2.0t`) while cutting CUSUM's false positive rate in half (`0.065` vs `0.136`) — all in **19.5 ms** per 4-metric window.
3. **Zero false alarms on nominal telemetry:** Suppressing isolated single-point noise correctly returned `null` root cause on `normal`.

### Honest Failure Analysis
- **`spike` root-cause miss:** A mild baseline propagation noise pulse on `cpu_usage_pct` coincided with the short 2-tick `db_queue_depth` burst, slightly edging out `db_queue_depth` on cluster score. *Mitigation:* incorporate peak amplitude z-score weighting and minimum duration checks in causal ranking.
- **`drift` miss & lower coverage (87.6%):** Slow linear ramps gradually get absorbed by EWMA trend updates before strong anomaly votes accumulate, delaying onset and lowering ACI coverage during sustained ramp growth. *Mitigation:* add an explicit OLS windowed slope detector and adaptive step size $\gamma_t$ (AgACI).

### Future Work
1. Replace bivariate lagged correlation with **partial correlation / PC-algorithm pruning** to distinguish indirect chains ($A \to B \to C$) from direct shortcuts ($A \to C$).
2. Evaluate on public benchmark suites (**NAB — Numenta Anomaly Benchmark** and **SMD — Server Machine Dataset**).
3. Support WebGPU/Worker offloading when analyzing >50 concurrent metrics.
