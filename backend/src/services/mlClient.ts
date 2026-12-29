import { config } from "../config";
import { CounterfactualItem, MlScoreResult, RiskTier, ShapFactor, UpiEvent } from "../types";

function routeTier(score: number): RiskTier {
  if (score >= config.tierHoldThreshold) return "HOLD";
  if (score >= config.tierNudgeThreshold) return "NUDGE";
  return "ALLOW";
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function computeHeuristicFallbackScore(event: UpiEvent): MlScoreResult {
  const t0 = performance.now();
  const amountRatio = Math.min(40, event.amount / Math.max(50, event.senderAvgAmount30d));
  const drainRatio = Math.min(1, event.amount / Math.max(event.amount, event.oldBalanceOrig));
  const isNight = event.hourOfDay >= 0 && event.hourOfDay <= 5 ? 1 : 0;

  const factors: Array<{ feature: string; label: string; value: number; contrib: number }> = [
    {
      feature: "payee_fan_in_1h",
      label: "Payee Inbound Senders (1h)",
      value: event.payeeFanIn1h,
      contrib: Math.max(0, (event.payeeFanIn1h - 3) * 0.14),
    },
    {
      feature: "payee_pass_through_ratio",
      label: "Payee Pass-Through Ratio",
      value: Number(event.payeePassThroughRatio.toFixed(2)),
      contrib: (event.payeePassThroughRatio - 0.35) * 2.2,
    },
    {
      feature: "screen_share_active",
      label: "Screen-Share Overlay Active",
      value: event.screenShareActive ? 1 : 0,
      contrib: event.screenShareActive ? 1.85 : -0.08,
    },
    {
      feature: "sim_swap_hours_ago",
      label: "Hours Since SIM Swap",
      value: event.simSwapHoursAgo,
      contrib: event.simSwapHoursAgo < 24 ? 1.95 : event.simSwapHoursAgo < 72 ? 0.85 : -0.15,
    },
    {
      feature: "device_account_count",
      label: "Accounts on Same Device",
      value: event.deviceAccountCount,
      contrib: Math.max(0, (event.deviceAccountCount - 1) * 0.48),
    },
    {
      feature: "amount_vs_avg_ratio",
      label: "Amount / 30d Avg Ratio",
      value: Number(amountRatio.toFixed(2)),
      // Keep ticket-size influence gentle so clean large rent/tuition transfers stay ALLOW
      contrib: Math.max(-0.15, Math.min(0.55, (amountRatio - 2.5) * 0.06)),
    },
    {
      feature: "balance_drain_ratio",
      label: "Balance Drain Ratio",
      value: Number(drainRatio.toFixed(2)),
      contrib: Math.max(-0.15, Math.min(0.75, (drainRatio - 0.35) * 1.1)),
    },
    {
      feature: "near_threshold_structuring",
      label: "Near-Threshold Structuring",
      value: event.nearThresholdStructuring,
      // Only flag structuring when backed by repeat velocity or a new payee
      contrib:
        event.nearThresholdStructuring > 0 && (event.txVelocity10m >= 2 || event.isNewPayee)
          ? 0.95
          : -0.04,
    },
    {
      feature: "is_new_payee",
      label: "First-Time Beneficiary",
      value: event.isNewPayee ? 1 : 0,
      contrib: event.isNewPayee ? 0.65 : -0.35,
    },
    {
      feature: "is_collect_request",
      label: "UPI Collect Request",
      value: event.isCollectRequest ? 1 : 0,
      contrib: event.isCollectRequest ? 0.72 : -0.06,
    },
    {
      feature: "is_night_tx",
      label: "Anomalous Hour (00-05 IST)",
      value: isNight,
      contrib: isNight ? 0.48 : -0.08,
    },
    {
      feature: "payee_risk_prior",
      label: "Payee Historical Risk Prior",
      value: Number(event.payeeRiskPrior.toFixed(2)),
      contrib: (event.payeeRiskPrior - 0.15) * 2.1,
    },
  ];

  const baseLogit = -2.35;
  const logit = baseLogit + factors.reduce((acc, f) => acc + f.contrib, 0);
  const score = Number(Math.min(0.994, Math.max(0.012, sigmoid(logit))).toFixed(4));

  // Static rule baseline for side-by-side comparison
  let ruleScore = 0;
  if (event.amount > 25_000) ruleScore += 0.28;
  if (event.isNewPayee && isNight) ruleScore += 0.26;
  if (event.txVelocity10m >= 5) ruleScore += 0.24;
  if (drainRatio > 0.85) ruleScore += 0.22;
  if (event.screenShareActive) ruleScore += 0.2;
  ruleScore = Number(Math.min(0.99, ruleScore).toFixed(4));

  const shapFactors: ShapFactor[] = [...factors]
    .sort((a, b) => Math.abs(b.contrib) - Math.abs(a.contrib))
    .slice(0, 6)
    .map((f) => ({
      feature: f.feature,
      label: f.label,
      value: f.value,
      contribution: Number(f.contrib.toFixed(4)),
      direction: f.contrib >= 0 ? "increases_risk" : "decreases_risk",
    }));

  const counterfactuals: CounterfactualItem[] = [];
  if (score >= config.tierNudgeThreshold) {
    for (const f of shapFactors) {
      if (f.contribution <= 0.15) continue;
      const newLogit = logit - f.contribution;
      const projected = Number(Math.min(0.99, Math.max(0.01, sigmoid(newLogit))).toFixed(4));
      counterfactuals.push({
        feature: f.feature,
        label: f.label,
        fromValue: f.value,
        toValue: 0,
        projectedScore: projected,
        deltaScore: Number((projected - score).toFixed(4)),
        change: `Normalize ${f.label} to benign baseline`,
      });
      if (counterfactuals.length >= 3) break;
    }
  } else {
    counterfactuals.push({
      feature: "none",
      label: "No intervention required",
      fromValue: score,
      toValue: score,
      projectedScore: score,
      deltaScore: 0,
      change: "Transaction sits well below Nudge threshold (0.55)",
    });
  }

  const elapsed = Number((performance.now() - t0).toFixed(2));
  const tier = routeTier(score);

  return {
    txId: event.txId,
    riskScore: score,
    ruleBaselineScore: ruleScore,
    tier,
    escalateToAgent: tier === "HOLD",
    modelEngine: "heuristic_fallback",
    modelVersion: "finguard-heuristic-v1",
    scoringSource: "heuristic_fallback",
    latencyMs: elapsed,
    scoreOnlyMs: elapsed,
    explanation: {
      explainer: "heuristic_weight_attribution",
      baseScore: score,
      shapFactors,
      counterfactuals,
    },
  };
}

function mlHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    ...(config.mlInternalToken ? { "X-Internal-Token": config.mlInternalToken } : {}),
    ...(extra ?? {}),
  };
}

export async function scoreTransaction(event: UpiEvent): Promise<MlScoreResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(25, config.mlTimeoutMs));
  try {
    const resp = await fetch(`${config.mlServiceUrl}/score`, {
      method: "POST",
      headers: mlHeaders({ "Content-Type": "application/json" }),
      signal: controller.signal,
      body: JSON.stringify({
        txId: event.txId,
        amount: event.amount,
        senderAvgAmount30d: event.senderAvgAmount30d,
        oldBalanceOrig: event.oldBalanceOrig,
        hourOfDay: event.hourOfDay,
        txVelocity10m: event.txVelocity10m,
        txVelocity1h: event.txVelocity1h,
        isNewPayee: event.isNewPayee,
        payeeFanIn1h: event.payeeFanIn1h,
        payeePassThroughRatio: event.payeePassThroughRatio,
        deviceAccountCount: event.deviceAccountCount,
        simSwapHoursAgo: event.simSwapHoursAgo,
        screenShareActive: event.screenShareActive,
        isCollectRequest: event.isCollectRequest,
        nearThresholdStructuring: event.nearThresholdStructuring,
        payeeRiskPrior: event.payeeRiskPrior,
        geoVelocityKmh: event.geoVelocityKmh,
        includeExplanation: true,
      }),
    });

    if (!resp.ok) {
      return computeHeuristicFallbackScore(event);
    }

    const data = (await resp.json()) as MlScoreResult;
    return {
      ...data,
      scoringSource: "ml_microservice",
    };
  } catch {
    return computeHeuristicFallbackScore(event);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchMlHealth(): Promise<{ online: boolean; engine?: string; ragBackend?: string }> {
  const controller = new AbortController();
  // Allow headroom for cloud internal latency / cold starts on hosted tiers
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(`${config.mlServiceUrl}/health`, { signal: controller.signal });
    if (!resp.ok) return { online: false };
    const data = (await resp.json()) as { modelEngine?: string; ragBackend?: string };
    return { online: true, engine: data.modelEngine, ragBackend: data.ragBackend };
  } catch {
    return { online: false };
  } finally {
    clearTimeout(timeout);
  }
}
