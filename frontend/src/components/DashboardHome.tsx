import { useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { AuthUser, InvestigationCase, MetricsResponse } from "../types";
import { AppRoute } from "./Sidebar";

interface Props {
  user: AuthUser;
  cases: InvestigationCase[];
  metrics: MetricsResponse | null;
  onNavigate: (route: AppRoute) => void;
  onSelectCase: (caseId: string) => void;
  onOpenCheckPayment: () => void;
}

function getHoldReason(item: InvestigationCase): string {
  const topFactor = item.score.explanation.shapFactors
    .filter((f) => f.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)[0];
  if (topFactor) {
    return `${topFactor.label} (${topFactor.value})`;
  }
  return item.event.scenario.replace(/_/g, " ");
}

function getStatusLabel(item: InvestigationCase): string {
  switch (item.status) {
    case "AWAITING_APPROVAL":
      return "Awaiting review";
    case "DISPUTED_BY_USER":
      return "Disputed";
    case "APPROVED_FREEZE_STR":
      return "Freeze approved";
    case "RELEASED_FALSE_POSITIVE":
      return "Released";
    case "NUDGED":
      return "Nudged";
    default:
      return "Allowed";
  }
}

export function DashboardHome({
  cases,
  metrics,
  onNavigate,
  onSelectCase,
  onOpenCheckPayment,
}: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalCount = cases.length;
  const holdCases = cases.filter((c) => c.score.tier === "HOLD");
  const nudgeCases = cases.filter((c) => c.score.tier === "NUDGE");
  const allowCount = cases.filter((c) => c.score.tier === "ALLOW").length;

  // Prioritize held cases needing action first, then other held cases (top 4)
  const prioritizedHolds = [...holdCases]
    .sort((a, b) => {
      const aOpen = a.status === "AWAITING_APPROVAL" || a.status === "DISPUTED_BY_USER" ? 0 : 1;
      const bOpen = b.status === "AWAITING_APPROVAL" || b.status === "DISPUTED_BY_USER" ? 0 : 1;
      if (aOpen !== bOpen) return aOpen - bOpen;
      return b.score.riskScore - a.score.riskScore;
    })
    .slice(0, 4);

  const holdPct = totalCount ? (holdCases.length / totalCount) * 100 : 0;
  const nudgePct = totalCount ? (nudgeCases.length / totalCount) * 100 : 0;
  const allowPct = totalCount ? (allowCount / totalCount) * 100 : 0;

  const holdThresholdPct = Math.round((metrics?.evaluation?.thresholdTuning?.tHold ?? 0.7) * 100);
  const recentRows = cases.slice(0, 6);

  // Real session risk scores only (no placeholder/fake trend series)
  const trendCases = [...cases.slice(0, 12)].reverse();
  const trendPoints = trendCases.map((c, idx) => ({
    label: c.event.txId.slice(-4),
    score: Math.round(c.score.riskScore * 100),
    tier: c.score.tier,
    x: trendCases.length === 1 ? 260 : 38 + (idx * 450) / Math.max(1, trendCases.length - 1),
    y: 160 - Math.round(c.score.riskScore * 136),
  }));
  const activePoint =
    hoveredIdx !== null ? trendPoints[hoveredIdx] : trendPoints[trendPoints.length - 1] ?? null;
  const polyPoints = trendPoints.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="space-y-6">
      {/* 1. Primary Work Queue: Held Payments First */}
      <section className="rounded-xl bg-[#0b111c] border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-semibold text-white">Held payments</h1>
            <span
              className={`px-2 py-0.5 rounded text-xs font-mono font-semibold border ${
                holdCases.length > 0
                  ? "bg-red-500/10 text-red-300 border-red-500/35"
                  : "bg-slate-800 text-slate-300 border-slate-700"
              }`}
            >
              {prioritizedHolds.length} of {holdCases.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenCheckPayment}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold transition cursor-pointer"
            >
              Check payment
            </button>
            <button
              onClick={() => onNavigate("investigations")}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1 transition cursor-pointer"
            >
              All cases <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {prioritizedHolds.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 text-[10px] uppercase tracking-wider text-slate-400 bg-slate-900/40">
                  <th className="py-2.5 pl-5 pr-3">Amount</th>
                  <th className="py-2.5 pr-3">Receiver</th>
                  <th className="py-2.5 pr-3">Risk score</th>
                  <th className="py-2.5 pr-3">Reason</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {prioritizedHolds.map((c) => {
                  const pct = Math.round(c.score.riskScore * 100);
                  const needsAction =
                    c.status === "AWAITING_APPROVAL" || c.status === "DISPUTED_BY_USER";
                  return (
                    <tr
                      key={c.caseId}
                      tabIndex={0}
                      onClick={() => onSelectCase(c.caseId)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectCase(c.caseId);
                        }
                      }}
                      className="hover:bg-slate-900/70 transition cursor-pointer"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono tabular-nums text-sm font-semibold text-white whitespace-nowrap">
                        ₹{c.event.amount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3.5 pr-3">
                        <div className="font-medium text-slate-100">{c.event.payeeName}</div>
                        <div className="text-[11px] font-mono text-slate-500 truncate max-w-[200px]">
                          {c.event.payeeVpa}
                        </div>
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-xs font-semibold bg-red-500/10 text-red-300 border border-red-500/35">
                          Hold · {pct}%
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 text-slate-300 max-w-[280px] truncate">
                        {getHoldReason(c)}
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-medium ${
                            needsAction ? "text-red-300" : "text-slate-400"
                          }`}
                        >
                          {getStatusLabel(c)}
                        </span>
                      </td>
                      <td className="py-3.5 pr-5 text-right whitespace-nowrap">
                        <span className="text-xs font-medium text-slate-200 inline-flex items-center gap-1">
                          Review <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-slate-500" />
            <span>No payments are currently on hold in this session.</span>
          </div>
        )}
      </section>

      {/* 2. Calm Operational Counts (No fake sparklines, no model metrics) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#0b111c] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Hold</div>
          <div
            className={`text-2xl font-mono font-semibold mt-1 ${
              holdCases.length > 0 ? "text-red-400" : "text-slate-100"
            }`}
          >
            {holdCases.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {holdPct.toFixed(1)}% of session traffic
          </div>
        </div>

        <div className="rounded-xl bg-[#0b111c] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Nudge</div>
          <div
            className={`text-2xl font-mono font-semibold mt-1 ${
              nudgeCases.length > 0 ? "text-amber-300" : "text-slate-100"
            }`}
          >
            {nudgeCases.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {nudgePct.toFixed(1)}% · 30s warning cooldown
          </div>
        </div>

        <div className="rounded-xl bg-[#0b111c] border border-slate-800 p-4">
          <div className="text-xs text-slate-400">Allow</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 mt-1">
            {allowCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {allowPct.toFixed(1)}% · cleared with no friction
          </div>
        </div>
      </section>

      {/* Proportional tier bar */}
      <section className="rounded-xl bg-[#0b111c] border border-slate-800 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-200">
            Session tier distribution ({totalCount} payments)
          </span>
          <button
            onClick={() => onNavigate("analytics")}
            className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            Model performance <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
          {holdPct > 0 && (
            <div className="h-full bg-red-500" style={{ width: `${holdPct}%` }} />
          )}
          {nudgePct > 0 && (
            <div className="h-full bg-amber-400" style={{ width: `${nudgePct}%` }} />
          )}
          {allowPct > 0 && (
            <div className="h-full bg-slate-500" style={{ width: `${allowPct}%` }} />
          )}
        </div>
        <div className="flex flex-wrap gap-5 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" /> Hold ({holdPct.toFixed(1)}%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> Nudge ({nudgePct.toFixed(1)}%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-500" /> Allow ({allowPct.toFixed(1)}%)
          </span>
        </div>
      </section>

      {/* 3. Recent Transactions & Live Risk Scores */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 rounded-xl bg-[#0b111c] border border-slate-800 p-5 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-white">Recent payments</h2>
            <button
              onClick={() => onNavigate("investigations")}
              className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Receiver</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Tier</th>
                  <th className="py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {recentRows.map((c) => {
                  const pct = Math.round(c.score.riskScore * 100);
                  const isHold = c.score.tier === "HOLD";
                  const isNudge = c.score.tier === "NUDGE";
                  return (
                    <tr
                      key={c.caseId}
                      onClick={() => onSelectCase(c.caseId)}
                      className="hover:bg-slate-900/70 transition cursor-pointer"
                    >
                      <td className="py-2.5 pr-3 font-mono font-medium text-white whitespace-nowrap">
                        ₹{c.event.amount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300 truncate max-w-[170px]">
                        {c.event.payeeName}
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-mono font-semibold ${
                          isHold ? "text-red-400" : isNudge ? "text-amber-300" : "text-slate-300"
                        }`}
                      >
                        {pct}%
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={
                            isHold
                              ? "text-red-300 font-medium"
                              : isNudge
                              ? "text-amber-300 font-medium"
                              : "text-slate-400"
                          }
                        >
                          {isHold ? "Hold" : isNudge ? "Nudge" : "Allow"}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-500 whitespace-nowrap">
                        {new Date(c.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                    </tr>
                  );
                })}
                {recentRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No payments scored yet in this session.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-xl bg-[#0b111c] border border-slate-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-white">Recent risk scores</h2>
            <span className="text-[11px] font-mono text-slate-400">
              Hold threshold: {holdThresholdPct}%
            </span>
          </div>

          {trendPoints.length > 0 ? (
            <svg viewBox="0 0 520 190" className="w-full h-[180px] overflow-visible">
              {[0, 25, 50, 75, 100].map((v) => {
                const y = 160 - v * 1.36;
                return (
                  <g key={v}>
                    <line x1="34" y1={y} x2="500" y2={y} stroke="#1e293b" strokeWidth="1" />
                    <text x="26" y={y + 3} textAnchor="end" className="fill-slate-500 text-[9px] font-mono">
                      {v}%
                    </text>
                  </g>
                );
              })}

              <line
                x1="34"
                y1={160 - holdThresholdPct * 1.36}
                x2="500"
                y2={160 - holdThresholdPct * 1.36}
                stroke="#ef4444"
                strokeDasharray="4 4"
                strokeWidth="1.2"
                strokeOpacity="0.65"
              />

              <polyline
                fill="none"
                stroke="#64748b"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyPoints}
              />

              {trendPoints.map((pt, i) => (
                <g
                  key={`${pt.label}-${i}`}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={activePoint === pt ? 5 : 3.5}
                    fill={
                      pt.tier === "HOLD"
                        ? "#ef4444"
                        : pt.tier === "NUDGE"
                        ? "#f59e0b"
                        : "#94a3b8"
                    }
                    stroke="#0b111c"
                    strokeWidth="2"
                  />
                  <text
                    x={pt.x}
                    y="178"
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}

              {activePoint && (
                <g
                  transform={`translate(${Math.min(430, Math.max(40, activePoint.x - 40))}, ${Math.max(
                    4,
                    activePoint.y - 30
                  )})`}
                >
                  <rect
                    width="80"
                    height="22"
                    rx="5"
                    fill="#0f172a"
                    stroke={
                      activePoint.tier === "HOLD"
                        ? "#ef4444"
                        : activePoint.tier === "NUDGE"
                        ? "#f59e0b"
                        : "#475569"
                    }
                    strokeWidth="1"
                  />
                  <text
                    x="40"
                    y="14.5"
                    textAnchor="middle"
                    className="fill-white text-[10px] font-mono font-semibold"
                  >
                    {activePoint.score}% risk
                  </text>
                </g>
              )}
            </svg>
          ) : (
            <div className="h-[180px] flex items-center justify-center text-xs text-slate-500">
              No session risk data yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
