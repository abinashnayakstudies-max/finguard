import { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, Info, RefreshCw } from "lucide-react";
import { fetchMetrics } from "../api";
import { MetricsResponse } from "../types";

export function MetricsView() {
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setData(await fetchMetrics());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return <div className="p-12 text-center text-sm text-slate-400">Loading evaluation metrics...</div>;
  }

  const ev = data?.evaluation;
  const live = data?.liveSession;
  const drift = data?.drift;
  const rawBins = ev?.calibration?.raw.bins ?? [];
  const plattBins = ev?.calibration?.plattSigmoidValFit.bins ?? [];

  const cards = ev
    ? [
        {
          label: "Model Scoring p50 / p95",
          value: `${ev.latency.mlP50Ms} / ${ev.latency.mlP95Ms} ms`,
          sub: ev.latency.endToEndWithShapP95Ms
            ? `End-to-end w/ SHAP p95: ${ev.latency.endToEndWithShapP95Ms} ms`
            : `Pure predict_proba SLA <${ev.latency.targetSlaMs} ms`,
          accent: "text-emerald-300",
        },
        {
          label: "Val-Tuned 3-Tier Thresholds",
          value: ev.thresholdTuning
            ? `${ev.thresholdTuning.tNudge} / ${ev.thresholdTuning.tHold}`
            : "0.55 / 0.70",
          sub: `Tuned on val split (${ev.dataset.valRows ?? 0} rows) · untouched test`,
          accent: "text-cyan-300",
        },
        {
          label: "Synthetic PR-AUC (vs Rules)",
          value: ev.model.prAuc.toFixed(4),
          sub: `Static rules: ${ev.model.ruleBaselinePrAuc.toFixed(4)} · synthetic data`,
          accent: "text-teal-300",
        },
        {
          label: "Test Hold Confusion (Raw)",
          value: ev.routing.confusionCounts
            ? `${ev.routing.confusionCounts.holdTruePositives} TP / ${ev.routing.confusionCounts.holdFalsePositives} FP`
            : `${ev.routing.holdEscalationRatePct}% hold`,
          sub: ev.routing.confusionCounts
            ? `Out of ${ev.routing.confusionCounts.testFraud} fraud & ${ev.routing.confusionCounts.testLegit} legit`
            : "Chronological test split",
          accent: "text-amber-300",
        },
        {
          label: "HGB Recall @ t_hold (95% CI)",
          value: ev.bootstrapCIs
            ? `${(ev.bootstrapCIs.hgbRecallAtTHold.mean * 100).toFixed(1)}%`
            : "—",
          sub: ev.bootstrapCIs
            ? `[${(ev.bootstrapCIs.hgbRecallAtTHold.ci95Low * 100).toFixed(1)}% – ${(ev.bootstrapCIs.hgbRecallAtTHold.ci95High * 100).toFixed(1)}%] (${ev.bootstrapCIs.testFraudCount} fraud)`
            : "Bootstrap CI",
          accent: "text-rose-300",
        },
        {
          label: "RAG Held-Out Test (20 Qs)",
          value: `${(ev.rag.hitRateAt3 * 100).toFixed(0)}% Hit@3`,
          sub: `Lexical faith: ${(ev.rag.meanFaithfulness * 100).toFixed(1)}% · 20 dev / 20 test`,
          accent: "text-teal-300",
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-300" />
            Benchmark Evaluation, Calibration &amp; Drift Monitor
          </h2>
          <p className="text-xs text-slate-400">
            Reproducible evaluation from{" "}
            <span className="font-mono text-slate-300">ml-service/artifacts/metrics.json</span>
            {ev ? ` · ${ev.dataset.splitMethod ?? "chronological split"}` : ""}
          </p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0c1728] hover:bg-[#13233b] border border-[#1b2c46] text-slate-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Honest Data Disclaimer */}
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
        <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <span>
          <strong>Synthetic Prototype Disclaimer:</strong> All metrics below reflect separability on{" "}
          <strong>synthetic PaySim-schema + simulated UPI behavioral signals</strong> (not real bank/NPCI data).
          Never read high synthetic PR-AUC as real-world fraud detection accuracy.
        </span>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">{c.label}</div>
            <div className={`text-xl font-mono font-extrabold mt-1.5 ${c.accent}`}>{c.value}</div>
            <div className="text-[11px] text-slate-400 mt-1">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Model Comparison Table */}
      {ev?.modelComparison && (
        <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 overflow-hidden">
          <h3 className="text-sm font-bold text-white mb-3">
            Model Comparison (Chronological Held-Out Test Split)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1b2c46] text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-4">Model</th>
                  <th className="py-2 pr-4">PR-AUC</th>
                  <th className="py-2 pr-4">ROC-AUC</th>
                  <th className="py-2 pr-4">Recall@80%P</th>
                  <th className="py-2 pr-4">Brier Score</th>
                  <th className="py-2">Scoring p95</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#15243b] font-mono">
                {ev.modelComparison.map((r) => (
                  <tr key={r.model}>
                    <td className="py-2.5 pr-4 font-sans font-semibold text-white">{r.model}</td>
                    <td className="py-2.5 pr-4 text-teal-300">{r.prAuc.toFixed(4)}</td>
                    <td className="py-2.5 pr-4 text-slate-200">{r.rocAuc.toFixed(4)}</td>
                    <td className="py-2.5 pr-4 text-cyan-300">{(r.recallAt80Precision * 100).toFixed(1)}%</td>
                    <td className="py-2.5 pr-4 text-slate-300">{r.brierScore.toFixed(5)}</td>
                    <td className="py-2.5 text-emerald-300">{r.modelScoringP95Ms} ms</td>
                  </tr>
                ))}
                {ev.paysimCoreAblation && (
                  <tr className="bg-[#081220]">
                    <td className="py-2.5 pr-4 font-sans text-amber-200">
                      Ablation: PaySim-Core Only (3 feats, no UPI signals)
                    </td>
                    <td className="py-2.5 pr-4 text-amber-300">{ev.paysimCoreAblation.prAuc.toFixed(4)}</td>
                    <td className="py-2.5 pr-4 text-amber-200">{ev.paysimCoreAblation.rocAuc.toFixed(4)}</td>
                    <td className="py-2.5 pr-4 text-amber-200">
                      {(ev.paysimCoreAblation.recallAt80Precision * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500">—</td>
                    <td className="py-2.5 text-slate-500">—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Leave-One / Leave-Two-Typology-Out Table + Bootstrap CIs */}
      {Array.isArray(ev?.leaveOneTypologyOut) && (
        <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">
              Leave-One &amp; Leave-Two-Typology-Out (Zero-Shot Generalization)
            </h3>
            {ev.bootstrapCIs && (
              <span className="text-[11px] font-mono text-cyan-300">
                HGB − LR ΔPR-AUC: {ev.bootstrapCIs.deltaHgbMinusLrPrAuc.mean >= 0 ? "+" : ""}
                {ev.bootstrapCIs.deltaHgbMinusLrPrAuc.mean.toFixed(4)} [
                {ev.bootstrapCIs.deltaHgbMinusLrPrAuc.ci95Low.toFixed(4)},{" "}
                {ev.bootstrapCIs.deltaHgbMinusLrPrAuc.ci95High.toFixed(4)}]
              </span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#1b2c46] text-[10px] font-sans uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-4">Held-Out Typology</th>
                  <th className="py-2 pr-4">Excl. Train</th>
                  <th className="py-2 pr-4">Test Unseen</th>
                  <th className="py-2 pr-4">Full Recall</th>
                  <th className="py-2 pr-4">Zero-Shot Recall</th>
                  <th className="py-2">Drop</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#15243b]">
                {ev.leaveOneTypologyOut.map((row) => (
                  <tr key={row.heldOut}>
                    <td className="py-2 pr-4 font-sans text-white font-medium">{row.heldOut}</td>
                    <td className="py-2 pr-4 text-slate-300">{row.excludedTrainRows}</td>
                    <td className="py-2 pr-4 text-slate-300">{row.testUnseenCount}</td>
                    <td className="py-2 pr-4 text-teal-300">
                      {(row.fullModelRecallAtTHold * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 pr-4 text-cyan-300">
                      {(row.unseenRecallAtTHold * 100).toFixed(1)}%
                    </td>
                    <td
                      className={`py-2 font-bold ${
                        row.dropPtsAtTHold < -5 ? "text-rose-300" : "text-slate-300"
                      }`}
                    >
                      {row.dropPtsAtTHold >= 0 ? "+" : ""}
                      {row.dropPtsAtTHold.toFixed(1)} pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reliability Curve (Calibration) + Misleading Explanation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ev?.calibration && (
          <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Probability Calibration (Reliability Curve)</h3>
              <span className="text-[10px] font-mono text-slate-400">
                Raw ECE {ev.calibration.raw.ece.toFixed(4)} · Platt ECE {ev.calibration.plattSigmoidValFit.ece.toFixed(4)}
              </span>
            </div>
            <svg viewBox="0 0 320 190" className="w-full h-44">
              {/* Diagonal perfect calibration */}
              <line x1="36" y1="162" x2="296" y2="18" stroke="#475569" strokeDasharray="4 4" strokeWidth="1.2" />
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
                points={rawBins.map((b) => `${36 + b.meanPredictedProb * 260},${162 - b.empiricalFraudRate * 144}`).join(" ")}
              />
              <polyline
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2"
                points={plattBins.map((b) => `${36 + b.meanPredictedProb * 260},${162 - b.empiricalFraudRate * 144}`).join(" ")}
              />
              {rawBins.map((b) => (
                <circle
                  key={`r-${b.bin}`}
                  cx={36 + b.meanPredictedProb * 260}
                  cy={162 - b.empiricalFraudRate * 144}
                  r="3.2"
                  fill="#f59e0b"
                />
              ))}
              {plattBins.map((b) => (
                <circle
                  key={`p-${b.bin}`}
                  cx={36 + b.meanPredictedProb * 260}
                  cy={162 - b.empiricalFraudRate * 144}
                  r="3.2"
                  fill="#2dd4bf"
                />
              ))}
              <text x="166" y="182" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                Mean Predicted Probability
              </text>
              <text x="10" y="92" transform="rotate(-90 10 92)" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                Empirical Fraud Rate
              </text>
            </svg>
            <div className="flex flex-wrap gap-4 text-[11px] text-slate-300 font-mono">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Raw (Brier {ev.calibration.raw.brierScore})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400" /> Platt Val-Fit (Brier {ev.calibration.plattSigmoidValFit.brierScore})
              </span>
            </div>
            {ev.calibration.note && (
              <p className="text-[11px] text-slate-400">{ev.calibration.note}</p>
            )}
          </div>
        )}

        {ev?.misleadingExplanationExample && (
          <div className="bg-[#0c1728]/90 border border-rose-500/30 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <span>Real Case Where SHAP Is Misleading ({ev.misleadingExplanationExample.caseType.replace("_", " ")})</span>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Typology: <span className="text-white">{ev.misleadingExplanationExample.typology}</span> · True label:{" "}
              <span className="text-white">{ev.misleadingExplanationExample.trueLabel}</span> · Predicted:{" "}
              <span className="text-rose-300">{(ev.misleadingExplanationExample.predictedProb * 100).toFixed(1)}%</span>
            </div>
            <div className="space-y-1.5">
              {ev.misleadingExplanationExample.topAttributions.map((a) => (
                <div
                  key={a.feature}
                  className="bg-[#081220] border border-[#182942] rounded-lg px-3 py-1.5 flex justify-between text-xs"
                >
                  <span className="text-slate-200">{a.label} ({a.value})</span>
                  <span className={`font-mono font-bold ${a.contribution >= 0 ? "text-rose-300" : "text-emerald-300"}`}>
                    {a.contribution >= 0 ? "+" : ""}{a.contribution.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{ev.misleadingExplanationExample.lesson}</p>
          </div>
        )}
      </div>

      {/* Permutation Importance vs Mean |SHAP| */}
      {ev?.featureImportanceVsShap && (
        <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Permutation Feature Importance vs. Mean |SHAP|</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {ev.featureImportanceVsShap.map((item) => (
              <div key={item.feature} className="bg-[#081220] border border-[#182942] rounded-xl p-3">
                <div className="font-medium text-white truncate">{item.label}</div>
                <div className="mt-1 font-mono text-[11px] text-teal-300">
                  Perm ΔPR-AUC: {item.permutationPrAucDrop.toFixed(4)}
                </div>
                <div className="font-mono text-[11px] text-cyan-300">
                  Mean |SHAP|: {item.meanAbsShapLogOdds.toFixed(3)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Session Stats */}
      {live && (
        <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-300" />
            Live Session Funnel Breakdown
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
            {[
              { k: "Scored", v: live.totalScored, col: "text-white" },
              { k: "Allow", v: live.allowCount, col: "text-emerald-300" },
              { k: "30s Nudge", v: live.nudgeCount, col: "text-amber-300" },
              { k: "Hold (Agent)", v: live.holdCount, col: "text-rose-300" },
              { k: "Freeze Approved", v: live.approvedFreezeCount, col: "text-rose-400" },
              { k: "Released FP", v: live.releasedFalsePositiveCount, col: "text-teal-300" },
            ].map((item) => (
              <div key={item.k} className="rounded-xl bg-[#081220] border border-[#192a43] py-3 px-2">
                <div className={`text-xl font-mono font-bold ${item.col}`}>{item.v}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{item.k}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PSI Drift Monitor */}
      {drift && (
        <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`w-4 h-4 ${
                  drift.overallStatus === "healthy" ? "text-emerald-400" : "text-amber-400"
                }`}
              />
              <h3 className="text-sm font-semibold text-white">Population Stability Index (PSI) Drift Monitor</h3>
            </div>
            <span className="text-xs font-mono text-slate-400">
              engine: {drift.engine} · samples: {drift.sampleCount} · max PSI: {drift.maxPsi}
            </span>
          </div>
          <p className="text-xs text-slate-300">{drift.recommendation}</p>
        </div>
      )}
    </div>
  );
}
