import { Sparkles, ArrowDownRight, Scale, ShieldCheck } from "lucide-react";
import { InvestigationCase } from "../types";

interface Props {
  caseItem: InvestigationCase;
}

export function ExplainPanel({ caseItem }: Props) {
  const { score, narrativeSummary, recommendedAction, citations, faithfulnessScore } = caseItem;
  const maxAbs = Math.max(
    0.5,
    ...score.explanation.shapFactors.map((s) => Math.abs(s.contribution))
  );

  return (
    <div className="space-y-4">
      {/* Score Comparison vs Static Rule Baseline */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            ML Risk Score ({score.modelEngine})
          </div>
          <div
            className={`text-2xl font-mono font-bold mt-1 ${
              score.tier === "HOLD"
                ? "text-rose-400"
                : score.tier === "NUDGE"
                ? "text-amber-400"
                : "text-emerald-400"
            }`}
          >
            {(score.riskScore * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Tier: <span className="text-white font-semibold">{score.tier}</span> ·{" "}
            {score.scoringSource === "ml_microservice" ? "FastAPI" : "Parity Scorer"}
          </div>
        </div>

        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            Static Rule Baseline
          </div>
          <div className="text-2xl font-mono font-bold text-slate-300 mt-1">
            {(score.ruleBaselineScore * 100).toFixed(0)}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            ML catch lift:{" "}
            <span className="text-teal-300 font-mono">
              {score.riskScore - score.ruleBaselineScore >= 0 ? "+" : ""}
              {((score.riskScore - score.ruleBaselineScore) * 100).toFixed(1)} pts
            </span>
          </div>
        </div>

        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">
            ML Score Latency &amp; SLA
          </div>
          <div className="text-2xl font-mono font-bold text-teal-300 mt-1">
            {score.scoreOnlyMs.toFixed(1)} <span className="text-sm text-slate-400">ms</span>
          </div>
          <div
            className={`text-[11px] mt-0.5 flex items-center gap-1 ${
              score.scoreOnlyMs < 35 ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {score.scoreOnlyMs < 35
                ? "Under 35 ms SLA"
                : "Above 35 ms SLA"}
              {" · "}with SHAP: {score.latencyMs.toFixed(1)} ms
            </span>
          </div>
        </div>
      </div>

      {/* SHAP Feature Attribution Waterfall */}
      <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-teal-300" />
            <h3 className="text-sm font-semibold text-white">
              SHAP Feature Attributions
            </h3>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            explainer: {score.explanation.explainer}
          </span>
        </div>

        <div className="space-y-2.5">
          {score.explanation.shapFactors.map((f) => {
            const pct = Math.min(100, (Math.abs(f.contribution) / maxAbs) * 100);
            const inc = f.contribution >= 0;
            return (
              <div key={f.feature} className="grid grid-cols-12 items-center gap-3 text-xs">
                <div className="col-span-5 sm:col-span-4 truncate">
                  <span className="text-slate-200 font-medium">{f.label}</span>
                  <span className="ml-1.5 text-[10px] font-mono text-slate-500">({f.value})</span>
                </div>
                <div className="col-span-5 sm:col-span-6 h-2.5 bg-[#122035] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${inc ? "bg-rose-400" : "bg-emerald-400"}`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
                <div
                  className={`col-span-2 text-right font-mono font-semibold ${
                    inc ? "text-rose-300" : "text-emerald-300"
                  }`}
                >
                  {inc ? "+" : ""}
                  {f.contribution.toFixed(2)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Counterfactual "What would change this decision?" */}
      <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <ArrowDownRight className="w-4 h-4 text-cyan-300" />
          <h3 className="text-sm font-semibold text-white">
            Counterfactual Explanations
          </h3>
          <span className="text-[11px] text-slate-400">Minimum change to lower risk</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {score.explanation.counterfactuals.map((cf, i) => (
            <div
              key={`${cf.feature}-${i}`}
              className="rounded-xl bg-[#0c1728] border border-[#1b2c46] p-3"
            >
              <div className="text-xs text-slate-200 font-medium leading-snug">
                {cf.change}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-400">
                  Projected score:{" "}
                  <span className="text-teal-300 font-semibold">
                    {(cf.projectedScore * 100).toFixed(1)}%
                  </span>
                </span>
                {cf.deltaScore < 0 && (
                  <span className="text-emerald-300">
                    {(cf.deltaScore * 100).toFixed(1)} pts
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Grounded Case Narrative + Policy Citations */}
      <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-300" />
            <h3 className="text-sm font-semibold text-white">
              Grounded Compliance Case Summary
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-teal-400/15 text-teal-300 border border-teal-400/30">
            Faithfulness: {(faithfulnessScore * 100).toFixed(0)}%
          </span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{narrativeSummary}</p>
        <div className="text-xs bg-[#0c1728] border border-[#1d324f] rounded-lg px-3 py-2 text-teal-200">
          <span className="font-semibold text-white">Recommended Action: </span>
          {recommendedAction}
        </div>

        {citations.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {citations.map((c) => (
              <div
                key={c.id}
                className="px-2.5 py-1.5 rounded-lg bg-[#0d1d33] border border-[#22395a] text-[11px]"
              >
                <span className="font-mono font-semibold text-cyan-300">{c.circularId}</span>
                <span className="text-slate-400 ml-1.5">{c.clause.split("—")[0].trim()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
