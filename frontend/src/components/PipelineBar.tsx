import { ArrowRight, CheckCircle2, Clock3, ShieldAlert } from "lucide-react";
import { InvestigationCase } from "../types";

interface Props {
  selected: InvestigationCase | null;
}

export function PipelineBar({ selected }: Props) {
  const tier = selected?.score.tier;
  const escalated = tier === "HOLD";
  const decided =
    selected?.status === "APPROVED_FREEZE_STR" ||
    selected?.status === "RELEASED_FALSE_POSITIVE";

  const steps = [
    {
      num: "1",
      label: "UPI Event",
      sub: selected ? `₹${selected.event.amount.toLocaleString("en-IN")}` : "Real-time",
      lane: "RT",
      active: Boolean(selected),
      done: Boolean(selected),
    },
    {
      num: "2",
      label: "ML + SHAP",
      sub: selected ? `${selected.score.scoreOnlyMs.toFixed(1)} ms (${selected.score.latencyMs.toFixed(0)} w/ SHAP)` : "~7.5 ms model / ~63 ms w/ SHAP",
      lane: "RT",
      active: Boolean(selected),
      done: Boolean(selected),
    },
    {
      num: "3",
      label: "3-Tier Router",
      sub:
        tier === "HOLD"
          ? "HOLD"
          : tier === "NUDGE"
          ? "30s Nudge"
          : tier === "ALLOW"
          ? "Allow"
          : "Allow / Nudge / Hold",
      lane: "RT",
      active: Boolean(selected),
      done: Boolean(selected),
      badgeColor:
        tier === "HOLD"
          ? "text-rose-300"
          : tier === "NUDGE"
          ? "text-amber-300"
          : "text-emerald-300",
    },
    {
      num: "4",
      label: "PII-Masked Agent + 2-Hop",
      sub: escalated
        ? `${selected?.piiRedaction?.tokenCount ?? 0} tokens masked`
        : "Top ~2-3% only",
      lane: "ESC",
      active: escalated,
      done: escalated,
    },
    {
      num: "5",
      label: "Analyst Approves + STR",
      sub: decided
        ? selected?.status === "APPROVED_FREEZE_STR"
          ? "Freeze Approved"
          : "Released (FP)"
        : escalated
        ? "Human Gate Open"
        : "Mandatory HITL",
      lane: "ESC",
      active: escalated,
      done: decided,
      highlight: escalated && !decided,
    },
    {
      num: "6",
      label: "Feedback + Drift Check",
      sub: decided ? "Logged to PSI" : "Continuous",
      lane: "ESC",
      active: decided,
      done: decided,
    },
  ];

  return (
    <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
            Cascaded ML-to-Agent Funnel
          </span>
          <span className="text-[11px] text-slate-400">
            Model scoring p95 ~7.5 ms · End-to-end w/ SHAP ~63 ms · Top ~4.8% HOLDs escalate
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Allow
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> 30s Nudge
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-rose-400" /> Hold
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        {steps.map((s, idx) => (
          <div key={s.num} className="relative flex items-center">
            <div
              className={`w-full rounded-xl px-3 py-2.5 border transition ${
                s.highlight
                  ? "bg-teal-400 text-[#06101b] border-teal-300 shadow-lg shadow-teal-500/20"
                  : s.active
                  ? s.lane === "RT"
                    ? "bg-[#10223a] border-cyan-500/40 text-white"
                    : "bg-[#132436] border-amber-500/40 text-white"
                  : "bg-[#081220] border-[#17263d] text-slate-500"
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                    s.highlight
                      ? "bg-[#06101b]/15 text-[#06101b]"
                      : s.lane === "RT"
                      ? "bg-cyan-500/15 text-cyan-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {s.lane === "RT" ? "Real-Time" : "Escalated"}
                </span>
                {s.highlight ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-[#06101b]" />
                ) : s.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                ) : (
                  <Clock3 className="w-3.5 h-3.5 opacity-40" />
                )}
              </div>
              <div className="text-xs font-semibold truncate">
                {s.num}. {s.label}
              </div>
              <div
                className={`text-[11px] font-mono truncate mt-0.5 ${
                  s.highlight
                    ? "text-[#06101b]/80 font-semibold"
                    : s.badgeColor ?? "text-slate-400"
                }`}
              >
                {s.sub}
              </div>
            </div>
            {idx < steps.length - 1 && (
              <ArrowRight className="hidden xl:block w-3.5 h-3.5 text-slate-600 absolute -right-2.5 z-10 pointer-events-none" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
