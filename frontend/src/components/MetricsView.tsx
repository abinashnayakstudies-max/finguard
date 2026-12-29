import { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, Database, Download, Gauge, Info, RefreshCw, ShieldCheck } from "lucide-react";
import { fetchMetrics, downloadFeedbackExport } from "../api";
import { MetricsResponse } from "../types";

export function MetricsView() {
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setData(await fetchMetrics());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load model performance metrics.");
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
  const hard = data?.hardEval;
  const loadTest = data?.loadTest;
  const feedback = data?.feedback;
  const realPaysim = ev?.paysimCoreAblation?.realKagglePaysim;
  const live = data?.liveSession;
  const drift = data?.drift;
  const rawBins = ev?.calibration?.raw.bins ?? [];
  const plattBins = ev?.calibration?.plattSigmoidValFit.bins ?? [];
  const costCurve = hard?.costAnalysisHard.curve ?? [];
  const minCost = costCurve.length ? Math.min(...costCurve.map((c) => c.expectedLossPer10kInr)) : 0;
  const maxCost = costCurve.length ? Math.max(...costCurve.map((c) => c.expectedLossPer10kInr)) : 1;
  const costSpan = Math.max(1, maxCost - minCost);
  const optPoint = hard
    ? costCurve.find((c) => Math.abs(c.threshold - hard.costAnalysisHard.optimalThreshold) < 0.001)
    : undefined;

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
            <BarChart3 className="w-5 h-5 text-slate-300" />
            Model performance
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

      {/* Load error banner */}
      {loadError && (
        <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/35 px-4 py-3 text-xs text-red-200 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button onClick={load} className="underline font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Honest Data Disclaimer */}
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
        <Info className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <span>
          <strong>Prototype &amp; Benchmark Disclaimer:</strong> The 16-feature benchmarks use{" "}
          <strong>synthetic PaySim-schema + simulated UPI behavioral signals</strong>, alongside a separate{" "}
          <strong>real Kaggle PaySim (2.77M rows)</strong> run below. Both are simulated datasets (not live NPCI UPI
          traffic) — never read high PR-AUC as real-world fraud detection accuracy.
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

      {/* Real Kaggle PaySim Benchmark (2.77M rows) + Leakage Diagnostic */}
      {realPaysim?.status === "evaluated" && realPaysim.preSettlementOnly && realPaysim.withPostSettlementNewBalanceOrigLeakyDiagnostic && (
        <div className="bg-[#0c1728]/90 border border-cyan-500/30 rounded-2xl p-5 space-y-3 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-300" />
              Real Kaggle PaySim Benchmark &amp; Leakage Diagnostic
            </h3>
            <span className="text-[11px] font-mono text-cyan-300">
              {realPaysim.rowsUsedTransferCashOut?.toLocaleString()} TRANSFER/CASH_OUT rows ·{" "}
              {realPaysim.fraudCountTest?.toLocaleString()} test fraud ({realPaysim.fraudRateTestPct}%)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#1b2c46] text-[10px] font-sans uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-4">Feature Set</th>
                  <th className="py-2 pr-4">PR-AUC</th>
                  <th className="py-2 pr-4">ROC-AUC</th>
                  <th className="py-2 pr-4">Recall@80%P</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#15243b]">
                <tr>
                  <td className="py-2.5 pr-4 font-sans font-semibold text-emerald-200">
                    Strict Pre-Settlement Only
                  </td>
                  <td className="py-2.5 pr-4 text-emerald-300 font-bold">
                    {realPaysim.preSettlementOnly.prAuc.toFixed(4)}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-200">
                    {realPaysim.preSettlementOnly.rocAuc.toFixed(4)}
                  </td>
                  <td className="py-2.5 pr-4 text-emerald-300">
                    {(realPaysim.preSettlementOnly.recallAt80Precision * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 font-sans text-slate-300">
                    {realPaysim.preSettlementOnly.features.join(", ")} (no post-tx leakage)
                  </td>
                </tr>
                <tr className="bg-amber-500/5">
                  <td className="py-2.5 pr-4 font-sans font-semibold text-amber-200">
                    Leaky Diagnostic (+newbalanceOrig)
                  </td>
                  <td className="py-2.5 pr-4 text-amber-300">
                    {realPaysim.withPostSettlementNewBalanceOrigLeakyDiagnostic.prAuc.toFixed(4)}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300">
                    {realPaysim.withPostSettlementNewBalanceOrigLeakyDiagnostic.rocAuc.toFixed(4)}
                  </td>
                  <td className="py-2.5 pr-4 text-amber-300">
                    {(realPaysim.withPostSettlementNewBalanceOrigLeakyDiagnostic.recallAt80Precision * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 font-sans text-amber-100/90">
                    +{(
                      realPaysim.withPostSettlementNewBalanceOrigLeakyDiagnostic.prAuc -
                      realPaysim.preSettlementOnly.prAuc
                    ).toFixed(4)}{" "}
                    PR-AUC / +{(
                      (realPaysim.withPostSettlementNewBalanceOrigLeakyDiagnostic.recallAt80Precision -
                        realPaysim.preSettlementOnly.recallAt80Precision) *
                      100
                    ).toFixed(1)}{" "}
                    pts artificial inflation
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Scanned all{" "}
            <span className="font-mono text-slate-200">
              {(realPaysim.rowsTotalCsv ?? 6362620).toLocaleString()}
            </span>{" "}
            rows of <span className="font-mono text-slate-300">{realPaysim.csvPath}</span> and evaluated on the{" "}
            <span className="font-mono text-slate-200">
              {realPaysim.rowsUsedTransferCashOut?.toLocaleString()}
            </span>{" "}
            <span className="font-mono">TRANSFER</span>/<span className="font-mono">CASH_OUT</span> rows containing{" "}
            <strong>100% ({realPaysim.fraudCountTotal?.toLocaleString() ?? "8,213"})</strong> of fraud —{" "}
            <span className="font-mono">
              {(realPaysim.rowsExcludedZeroFraud ?? 3592211).toLocaleString()}
            </span>{" "}
            <span className="font-mono">PAYMENT</span>/<span className="font-mono">CASH_IN</span>/
            <span className="font-mono">DEBIT</span> rows have <strong>0 fraud</strong>. Chronological{" "}
            <span className="font-mono text-slate-300">step</span> split (70% train / 30% future test). PaySim is a
            mobile-money simulator, not live NPCI UPI traffic.
          </p>
        </div>
      )}

      {/* Hard / Noisy 5-Seed Stress Test + Cost-Based Threshold Curve */}
      {hard && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Hard / Noisy 5-Seed Stress Test</h3>
              <span className="text-[11px] font-mono text-rose-300 font-bold">
                Drop: -{hard.dropCleanToHardPrAuc.toFixed(4)} PR-AUC
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Adds SME/family-device overlap, jitter, {(hard.hardNoisy5Seed.labelNoiseRate * 100).toFixed(1)}% label
              noise, and shifted generators ({hard.hardNoisy5Seed.extraFraudGenerators.join(", ")}) over seeds{" "}
              [{hard.hardNoisy5Seed.seeds.join(", ")}].
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[#1b2c46] text-[10px] font-sans uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 pr-3">Clean</th>
                    <th className="py-2">Hard (5-seed)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#15243b]">
                  <tr>
                    <td className="py-2 pr-3 font-sans text-slate-200">Tuned Weighted Rule</td>
                    <td className="py-2 pr-3 text-slate-300">{hard.cleanPrAuc.tunedRule.toFixed(4)}</td>
                    <td className="py-2 text-amber-300">
                      {hard.hardNoisy5Seed.tunedRuleMean.toFixed(4)} ± {hard.hardNoisy5Seed.tunedRuleStd.toFixed(4)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-sans text-slate-200">Logistic Regression</td>
                    <td className="py-2 pr-3 text-slate-300">{hard.cleanPrAuc.logisticRegression.toFixed(4)}</td>
                    <td className="py-2 text-cyan-300">
                      {hard.hardNoisy5Seed.logisticRegressionMean.toFixed(4)} ±{" "}
                      {hard.hardNoisy5Seed.logisticRegressionStd.toFixed(4)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-sans font-semibold text-white">
                      Primary ({hard.engine})
                    </td>
                    <td className="py-2 pr-3 text-teal-300">{hard.cleanPrAuc.boostedModel.toFixed(4)}</td>
                    <td className="py-2 text-teal-300 font-bold">
                      {hard.hardNoisy5Seed.boostedModelMean.toFixed(4)} ±{" "}
                      {hard.hardNoisy5Seed.boostedModelStd.toFixed(4)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="pt-2 border-t border-[#15243b]">
              <div className="text-[11px] font-semibold text-slate-300 mb-2">
                Threshold Confusion &amp; Analyst Workload (Hard Test, seed=42)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] font-mono">
                  <thead>
                    <tr className="text-[10px] font-sans uppercase tracking-wider text-slate-400">
                      <th className="py-1 pr-2">Thr</th>
                      <th className="py-1 pr-2">P / R</th>
                      <th className="py-1 pr-2">TP / FP / FN</th>
                      <th className="py-1">Alerts/10k</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#15243b]">
                    {hard.hardThresholdReports.map((r) => (
                      <tr key={r.threshold}>
                        <td className="py-1.5 pr-2 text-white font-bold">{r.threshold.toFixed(2)}</td>
                        <td className="py-1.5 pr-2 text-cyan-300">
                          {(r.precision * 100).toFixed(1)}% / {(r.recall * 100).toFixed(1)}%
                        </td>
                        <td className="py-1.5 pr-2 text-slate-300">
                          {r.confusionMatrix.tp} / {r.confusionMatrix.fp} / {r.confusionMatrix.fn}
                        </td>
                        <td className="py-1.5 text-amber-300">{r.alertsPer10kTx.toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Cost-Based Hold Threshold Curve</h3>
              <span className="text-[11px] font-mono text-emerald-300 font-bold">
                Val-selected t = {hard.costAnalysisHard.optimalThreshold.toFixed(2)}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Assumes <span className="font-mono text-slate-200">₹{hard.costAnalysisHard.assumptions.costMissedFraudInr.toLocaleString()}</span>{" "}
              missed fraud (FN) vs{" "}
              <span className="font-mono text-slate-200">₹{hard.costAnalysisHard.assumptions.costFalseHoldInr.toLocaleString()}</span>{" "}
              false hold cost (FP). Selected on <strong>validation</strong> → untouched test loss:{" "}
              <span className="font-mono text-emerald-300 font-semibold">
                ₹{Math.round(hard.costAnalysisHard.minExpectedLossPer10kInr / 1000).toLocaleString()}k / 10k tx
              </span>
              {typeof hard.costAnalysisHard.testFpAtOptimal === "number"
                ? ` (FP=${hard.costAnalysisHard.testFpAtOptimal}, FN=${hard.costAnalysisHard.testFnAtOptimal}).`
                : "."}
            </p>
            <svg viewBox="0 0 320 190" className="w-full h-44">
              <line x1="38" y1="160" x2="300" y2="160" stroke="#334155" strokeWidth="1" />
              <line x1="38" y1="18" x2="38" y2="160" stroke="#334155" strokeWidth="1" />
              <polyline
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2.2"
                points={costCurve
                  .map((c) => {
                    const x = 38 + c.threshold * 262;
                    const y = 158 - ((c.expectedLossPer10kInr - minCost) / costSpan) * 134;
                    return `${x},${y}`;
                  })
                  .join(" ")}
              />
              {[0.35, 0.72].map((thr) => (
                <line
                  key={thr}
                  x1={38 + thr * 262}
                  y1="18"
                  x2={38 + thr * 262}
                  y2="160"
                  stroke={thr === 0.35 ? "#f59e0b" : "#60a5fa"}
                  strokeDasharray="3 3"
                  strokeWidth="1.1"
                />
              ))}
              {optPoint && (
                <circle
                  cx={38 + optPoint.threshold * 262}
                  cy={158 - ((optPoint.expectedLossPer10kInr - minCost) / costSpan) * 134}
                  r="4.5"
                  fill="#fb7185"
                />
              )}
              <text x="169" y="180" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                Hold Threshold (0.05 – 0.95)
              </text>
              <text x="12" y="92" transform="rotate(-90 12 92)" textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                Loss (₹ / 10k tx)
              </text>
            </svg>
            <div className="flex flex-wrap gap-4 text-[10px] font-mono text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /> Optimal t={hard.costAnalysisHard.optimalThreshold.toFixed(2)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-amber-400" /> t=0.35
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-blue-400" /> t=0.72
              </span>
            </div>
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

      {/* Load Test, Hardening & Retraining Feedback Queue */}
      {(loadTest || feedback) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {loadTest && (
            <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-emerald-300" />
                  Concurrent Load Test &amp; Hardening
                </h3>
                <span className="text-[11px] font-mono text-emerald-300">
                  {loadTest.succeeded201}/{loadTest.totalRequests} ok ({loadTest.errorRatePct}% err)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono">
                {[
                  { k: "Throughput", v: `${loadTest.throughputReqPerSec} r/s`, col: "text-teal-300" },
                  { k: "HTTP p50", v: `${loadTest.latencyMs.p50} ms`, col: "text-cyan-300" },
                  { k: "HTTP p95", v: `${loadTest.latencyMs.p95} ms`, col: "text-amber-300" },
                  { k: "HTTP p99", v: `${loadTest.latencyMs.p99} ms`, col: "text-rose-300" },
                ].map((m) => (
                  <div key={m.k} className="rounded-xl bg-[#081220] border border-[#192a43] py-2.5 px-2">
                    <div className={`text-sm font-bold ${m.col}`}>{m.v}</div>
                    <div className="text-[10px] font-sans text-slate-400 mt-0.5">{m.k}</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {loadTest.concurrency} concurrent workers · <span className="font-mono text-slate-300">{loadTest.mode}</span>.
                Includes rate limiting (<span className="font-mono">20/min</span> auth, <span className="font-mono">60/min</span>{" "}
                check), <span className="font-mono">X-Request-Id</span> structured logs, and production{" "}
                <span className="font-mono">AUTH_SECRET</span> fail-fast guard.
              </p>
            </div>
          )}

          {feedback && (
            <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-300" />
                  Analyst Feedback Retraining Queue
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    setExportError(null);
                    try {
                      await downloadFeedbackExport();
                    } catch (err) {
                      setExportError(err instanceof Error ? err.message : "Export failed");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/40 text-teal-200 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Export JSONL (Officer)
                </button>
              </div>
              {exportError && (
                <div className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                  {exportError}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
                <div className="rounded-xl bg-[#081220] border border-[#192a43] py-2.5 px-2">
                  <div className="text-lg font-bold text-white">{feedback.totalLabels}</div>
                  <div className="text-[10px] font-sans text-slate-400">Total Labels</div>
                </div>
                <div className="rounded-xl bg-[#081220] border border-[#192a43] py-2.5 px-2">
                  <div className="text-lg font-bold text-rose-300">{feedback.confirmedFraudLabels}</div>
                  <div className="text-[10px] font-sans text-slate-400">Fraud (label=1)</div>
                </div>
                <div className="rounded-xl bg-[#081220] border border-[#192a43] py-2.5 px-2">
                  <div className="text-lg font-bold text-emerald-300">{feedback.releasedFalsePositiveLabels}</div>
                  <div className="text-[10px] font-sans text-slate-400">Released FP (0)</div>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
                  <span>Retrain readiness</span>
                  <span>
                    {feedback.totalLabels} / {feedback.readyForRetrainThreshold} labels
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#081220] border border-[#192a43] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-teal-400 to-cyan-400 transition-all"
                    style={{
                      width: `${Math.min(100, (feedback.totalLabels / Math.max(1, feedback.readyForRetrainThreshold)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PSI Drift Monitor */}
      {drift && (
        <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {drift.overallStatus === "healthy" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : drift.overallStatus === "unavailable" ? (
                <Info className="w-4 h-4 text-slate-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              <h3 className="text-sm font-semibold text-white">Population Stability Index (PSI) Drift Monitor</h3>
            </div>
            <span className="text-xs font-mono text-slate-400">
              status: {drift.overallStatus} · samples: {drift.sampleCount} · max PSI:{" "}
              {drift.maxPsi === null ? "unavailable" : drift.maxPsi}
            </span>
          </div>
          <p className="text-xs text-slate-300">{drift.recommendation}</p>
        </div>
      )}
    </div>
  );
}
