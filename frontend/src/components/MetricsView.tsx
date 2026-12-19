import { useEffect, useState } from "react";
import { Activity, BarChart3, CheckCircle2, RefreshCw } from "lucide-react";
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

  const cards = ev
    ? [
        {
          label: "PR-AUC vs Rule Baseline",
          value: ev.model.prAuc.toFixed(4),
          sub: `Rule baseline: ${ev.model.ruleBaselinePrAuc.toFixed(4)} (+${ev.model.prAucLift.toFixed(3)})`,
          accent: "text-teal-300",
        },
        {
          label: "Recall @ 80% Precision",
          value: `${(ev.model.recallAt80Precision * 100).toFixed(1)}%`,
          sub: `Rule baseline: ${(ev.model.ruleRecallAt80Precision * 100).toFixed(1)}%`,
          accent: "text-cyan-300",
        },
        {
          label: "ML p50 / p95 Latency",
          value: `${ev.latency.mlP50Ms} / ${ev.latency.mlP95Ms} ms`,
          sub: `SLA target: <${ev.latency.targetSlaMs} ms`,
          accent: "text-emerald-300",
        },
        {
          label: "RAG Hit@3 / Faithfulness",
          value: `${(ev.rag.hitRateAt3 * 100).toFixed(0)}% / ${(ev.rag.meanFaithfulness * 100).toFixed(1)}%`,
          sub: `${ev.rag.corpusChunks} clauses · ${ev.rag.evalQueries} eval queries`,
          accent: "text-teal-300",
        },
        {
          label: "3-Tier False-Positive Drop",
          value: `${ev.routing.falsePositiveDropPct}%`,
          sub: `${ev.routing.naiveBlockFalsePositives} → ${ev.routing.tier3HoldFalsePositives} holds`,
          accent: "text-amber-300",
        },
        {
          label: "Agent Escalation Rate",
          value: `${ev.routing.holdEscalationRatePct}%`,
          sub: `Tool-call success: ${(ev.agent.toolCallSuccessRate * 100).toFixed(0)}%`,
          accent: "text-rose-300",
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-300" />
            Benchmark Results &amp; Drift Monitor
          </h2>
          <p className="text-xs text-slate-400">
            Reproducible metrics from{" "}
            <span className="font-mono text-slate-300">ml-service/artifacts/metrics.json</span>
            {ev ? ` · ${ev.dataset.totalRows.toLocaleString()} rows · ${ev.model.engine}` : ""}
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

      {/* Results We Report Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5"
          >
            <div className="text-xs uppercase tracking-wider text-slate-400">{c.label}</div>
            <div className={`text-2xl font-mono font-extrabold mt-2 ${c.accent}`}>{c.value}</div>
            <div className="text-xs text-slate-400 mt-1">{c.sub}</div>
          </div>
        ))}
      </div>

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
              <div
                key={item.k}
                className="rounded-xl bg-[#081220] border border-[#192a43] py-3 px-2"
              >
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
              <h3 className="text-sm font-semibold text-white">
                Population Stability Index (PSI) Drift Monitor
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-400">
              engine: {drift.engine} · samples: {drift.sampleCount} · max PSI: {drift.maxPsi}
            </span>
          </div>
          <p className="text-xs text-slate-300">{drift.recommendation}</p>

          {drift.features.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
              {drift.features.map((f) => (
                <div
                  key={f.feature}
                  className="bg-[#081220] border border-[#192a43] rounded-xl p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 font-medium">{f.label}</span>
                    <span
                      className={`font-mono font-bold ${
                        f.status === "drifted"
                          ? "text-rose-300"
                          : f.status === "warning"
                          ? "text-amber-300"
                          : "text-emerald-300"
                      }`}
                    >
                      PSI {f.psi.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#122035] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        f.status === "drifted"
                          ? "bg-rose-400"
                          : f.status === "warning"
                          ? "bg-amber-400"
                          : "bg-emerald-400"
                      }`}
                      style={{ width: `${Math.min(100, (f.psi / 0.4) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
