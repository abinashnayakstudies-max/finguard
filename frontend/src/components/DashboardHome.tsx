import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  CreditCard,
  Lightbulb,
  ShieldCheck,
} from "lucide-react";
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

function Sparkline({ stroke, points }: { stroke: string; points: string }) {
  return (
    <svg viewBox="0 0 80 28" className="w-20 h-7 shrink-0 overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function DashboardHome({
  user,
  cases,
  metrics,
  onNavigate,
  onSelectCase,
  onOpenCheckPayment,
}: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const firstName = user.name.split(" ")[0] || user.name;
  const totalCount = cases.length;
  const allowCount = cases.filter((c) => c.score.tier === "ALLOW").length;
  const nudgeCount = cases.filter((c) => c.score.tier === "NUDGE").length;
  const holdCount = cases.filter((c) => c.score.tier === "HOLD").length;

  const safePct = totalCount ? (allowCount / totalCount) * 100 : 100;
  const suspiciousPct = totalCount ? (nudgeCount / totalCount) * 100 : 0;
  const highRiskPct = totalCount ? (holdCount / totalCount) * 100 : 0;

  const avgRespMs = totalCount
    ? cases.reduce((acc, c) => acc + c.score.scoreOnlyMs, 0) / totalCount
    : metrics?.evaluation?.latency.mlP50Ms ?? 3.5;

  const datasetRows = metrics?.evaluation?.dataset.totalRows ?? 14000;
  const latestHold = cases.find((c) => c.score.tier === "HOLD") ?? cases[0] ?? null;
  const recentRows = cases.slice(0, 5);

  // Donut chart stroke math (r = 52, circumference ~ 326.7)
  const r = 52;
  const circ = 2 * Math.PI * r;
  const safeLen = (safePct / 100) * circ;
  const suspLen = (suspiciousPct / 100) * circ;
  const highLen = (highRiskPct / 100) * circ;

  // Risk trend points from up to 10 most recent cases (chronological left->right)
  const trendCases = [...cases.slice(0, 10)].reverse();
  const trendPoints = trendCases.length
    ? trendCases.map((c, idx) => ({
        label: c.event.txId.slice(-4),
        score: Math.round(c.score.riskScore * 100),
        payee: c.event.payeeName,
        x: trendCases.length === 1 ? 260 : 38 + (idx * 450) / Math.max(1, trendCases.length - 1),
        y: 165 - Math.round(c.score.riskScore * 140),
      }))
    : [
        { label: "Mon", score: 18, payee: "Baseline", x: 38, y: 140 },
        { label: "Tue", score: 42, payee: "Spike", x: 188, y: 106 },
        { label: "Wed", score: 26, payee: "Normal", x: 338, y: 129 },
        { label: "Thu", score: 68, payee: "Alert", x: 488, y: 70 },
      ];

  const activePoint =
    hoveredIdx !== null ? trendPoints[hoveredIdx] : trendPoints[trendPoints.length - 1];
  const polyPoints = trendPoints.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPoints = `${trendPoints[0].x},165 ${polyPoints} ${trendPoints[trendPoints.length - 1].x},165`;

  return (
    <div className="space-y-5">
      {/* Hero Greeting Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#1d345a] bg-[radial-gradient(circle_at_82%_45%,rgba(37,99,235,0.34),transparent_48%),linear-gradient(120deg,#09172e_0%,#0a1e3e_58%,#081428_100%)] p-6 sm:p-7">
        {/* Decorative wave + glowing shield */}
        <svg
          viewBox="0 0 600 180"
          className="pointer-events-none hidden md:block absolute right-0 top-0 h-full w-[58%] opacity-90"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="bannerWave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity="0" />
              <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.25" />
            </linearGradient>
            <linearGradient id="bannerShield" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="100%" stopColor="#2563eb" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={`M 0 ${115 + i * 11} Q 180 ${25 + i * 14}, 370 ${95 - i * 8} T 610 ${55 + i * 10}`}
              fill="none"
              stroke="url(#bannerWave)"
              strokeWidth="1.8"
            />
          ))}
          <g transform="translate(470, 90)">
            <circle r="66" fill="#2563eb" opacity="0.18" />
            <path
              d="M0 -44 L36 -30 C36 6, 22 30, 0 48 C-22 30, -36 6, -36 -30 Z"
              fill="url(#bannerShield)"
              fillOpacity="0.25"
              stroke="#67e8f9"
              strokeWidth="2.4"
            />
            <rect x="-12" y="-4" width="24" height="22" rx="4" fill="#67e8f9" fillOpacity="0.9" />
            <path d="M-7 -4 V-12 A7 7 0 0 1 7 -12 V-4" fill="none" stroke="#e0f2fe" strokeWidth="2.6" />
          </g>
        </svg>

        <div className="relative z-10 max-w-xl">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Welcome back, {firstName}!
          </h1>
          <p className="text-sm text-slate-300 mt-1.5">
            AI-powered UPI fraud detection for a safer digital tomorrow ·{" "}
            <span className="font-mono text-cyan-300 text-xs">
              {user.role.replace("_", " ")}
            </span>
          </p>
          <div className="flex flex-wrap gap-2.5 mt-4">
            <button
              onClick={onOpenCheckPayment}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/30 transition cursor-pointer"
            >
              Check a Payment
            </button>
            <button
              onClick={() => onNavigate("investigations")}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold transition cursor-pointer"
            >
              Open Live Queue ({holdCount} Holds)
            </button>
          </div>
        </div>
      </section>

      {/* 4 KPI Sparkline Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#0e203c] to-[#0a1528] border border-blue-500/25 p-4 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CreditCard className="w-4 h-4 text-blue-400" />
              <span>Total Transactions</span>
            </div>
            <div className="text-2xl font-mono font-extrabold text-white mt-1.5">
              {(datasetRows + totalCount).toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-emerald-300 mt-0.5">
              +{totalCount} live in session
            </div>
          </div>
          <Sparkline stroke="#34d399" points="0,24 14,18 28,20 42,10 56,14 70,6 80,4" />
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#231624] to-[#0b1526] border border-rose-500/25 p-4 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <span>Suspicious Alerts</span>
            </div>
            <div className="text-2xl font-mono font-extrabold text-white mt-1.5">
              {holdCount + nudgeCount}
            </div>
            <div className="text-[11px] text-rose-300 mt-0.5">
              {holdCount} HOLD · {nudgeCount} Nudge
            </div>
          </div>
          <Sparkline stroke="#fb7185" points="0,22 16,15 32,19 46,12 62,15 80,4" />
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#0e2629] to-[#0a1526] border border-teal-500/25 p-4 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-teal-400" />
              <span>Synthetic PR-AUC</span>
            </div>
            <div className="text-2xl font-mono font-extrabold text-white mt-1.5">
              {metrics?.evaluation
                ? `${metrics.evaluation.model.prAuc.toFixed(3)}`
                : "0.99"}
            </div>
            <div className="text-[11px] text-teal-300 mt-0.5">
              {metrics?.evaluation
                ? `Rules: ${metrics.evaluation.model.ruleBaselinePrAuc.toFixed(3)} · synthetic data`
                : "Prototype · synthetic data"}
            </div>
          </div>
          <Sparkline stroke="#2dd4bf" points="0,24 14,17 28,21 44,12 60,10 80,3" />
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#191834] to-[#0a1526] border border-indigo-500/25 p-4 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Clock3 className="w-4 h-4 text-indigo-400" />
              <span>Avg Response</span>
            </div>
            <div className="text-2xl font-mono font-extrabold text-white mt-1.5">
              {avgRespMs.toFixed(1)} <span className="text-sm font-medium text-slate-400">ms</span>
            </div>
            <div className="text-[11px] text-emerald-300 mt-0.5">Model scoring p95: ~7.5 ms</div>
          </div>
          <Sparkline stroke="#818cf8" points="0,24 16,20 32,15 48,17 64,9 80,6" />
        </div>
      </section>

      {/* Middle Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Fraud Risk Overview Donut */}
        <div className="xl:col-span-5 rounded-2xl bg-[#0b1628]/95 border border-[#1a2c48] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white">Fraud Risk Overview</h2>
            <span className="px-2.5 py-1 rounded-lg bg-[#081220] border border-[#1b2e4b] text-[11px] text-slate-300">
              Live Session ({totalCount})
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-around gap-5">
            <svg viewBox="0 0 140 140" className="w-40 h-40">
              <circle cx="70" cy="70" r={r} fill="none" stroke="#13233c" strokeWidth="16" />
              {/* Safe */}
              <circle
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke="#10b981"
                strokeWidth="16"
                strokeDasharray={`${safeLen} ${circ}`}
                transform="rotate(-90 70 70)"
              />
              {/* Suspicious */}
              <circle
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="16"
                strokeDasharray={`${suspLen} ${circ}`}
                strokeDashoffset={-safeLen}
                transform="rotate(-90 70 70)"
              />
              {/* High Risk */}
              <circle
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke="#ef4444"
                strokeWidth="16"
                strokeDasharray={`${highLen} ${circ}`}
                strokeDashoffset={-(safeLen + suspLen)}
                transform="rotate(-90 70 70)"
              />
              <text
                x="70"
                y="67"
                textAnchor="middle"
                className="fill-white text-[18px] font-mono font-extrabold"
              >
                {safePct.toFixed(1)}%
              </text>
              <text x="70" y="84" textAnchor="middle" className="fill-slate-400 text-[9px]">
                Safe Payments
              </text>
            </svg>

            <div className="space-y-3 text-xs min-w-[140px]">
              {[
                { label: "Safe", pct: safePct, dot: "bg-emerald-400" },
                { label: "Suspicious", pct: suspiciousPct, dot: "bg-amber-400" },
                { label: "High Risk", pct: highRiskPct, dot: "bg-rose-500" },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className={`w-2.5 h-2.5 rounded-full ${item.dot}`} />
                    {item.label}
                  </span>
                  <span className="font-mono font-bold text-white">{item.pct.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Transaction Risk Trend Line Chart */}
        <div className="xl:col-span-7 rounded-2xl bg-[#0b1628]/95 border border-[#1a2c48] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold text-white">Transaction Risk Trend</h2>
            <div className="flex items-center gap-4 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-400" /> Fraud Risk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-rose-400" /> 70% Hold Threshold
              </span>
            </div>
          </div>

          <svg viewBox="0 0 520 195" className="w-full h-[185px] overflow-visible">
            <defs>
              <linearGradient id="riskArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 25, 50, 75, 100].map((v) => {
              const y = 165 - v * 1.4;
              return (
                <g key={v}>
                  <line x1="34" y1={y} x2="500" y2={y} stroke="#162742" strokeWidth="1" />
                  <text x="26" y={y + 3} textAnchor="end" className="fill-slate-500 text-[9px] font-mono">
                    {v}%
                  </text>
                </g>
              );
            })}

            {/* Hold threshold dashed line (70%) */}
            <line
              x1="34"
              y1={165 - 70 * 1.4}
              x2="500"
              y2={165 - 70 * 1.4}
              stroke="#fb7185"
              strokeDasharray="5 5"
              strokeWidth="1.2"
              strokeOpacity="0.7"
            />

            {/* Filled area + crisp line */}
            <polygon points={areaPoints} fill="url(#riskArea)" />
            <polyline
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyPoints}
            />

            {/* Interactive data points */}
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
                  r={activePoint === pt ? 5.5 : 3.5}
                  fill={pt.score >= 72 ? "#fb7185" : pt.score >= 35 ? "#fbbf24" : "#60a5fa"}
                  stroke="#0b1628"
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y="182"
                  textAnchor="middle"
                  className="fill-slate-500 text-[9px] font-mono"
                >
                  {pt.label}
                </text>
              </g>
            ))}

            {/* Active tooltip pill */}
            {activePoint && (
              <g transform={`translate(${Math.min(430, Math.max(40, activePoint.x - 42))}, ${Math.max(4, activePoint.y - 34)})`}>
                <rect
                  width="84"
                  height="24"
                  rx="6"
                  fill="#06101f"
                  stroke="#3b82f6"
                  strokeWidth="1.2"
                />
                <text
                  x="42"
                  y="15.5"
                  textAnchor="middle"
                  className="fill-white text-[10px] font-mono font-bold"
                >
                  {activePoint.score}% risk
                </text>
              </g>
            )}
          </svg>
        </div>
      </section>

      {/* Bottom Row: Recent Transactions + Latest Investigation */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 rounded-2xl bg-[#0b1628]/95 border border-[#1a2c48] p-5 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white">Recent Transactions</h2>
            <button
              onClick={() => onNavigate("investigations")}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#162742] text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Receiver</th>
                  <th className="py-2 pr-3">Risk Score</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#13223a]">
                {recentRows.map((c) => {
                  const pct = Math.round(c.score.riskScore * 100);
                  const isHold = c.score.tier === "HOLD";
                  const isNudge = c.score.tier === "NUDGE";
                  return (
                    <tr
                      key={c.caseId}
                      onClick={() => onSelectCase(c.caseId)}
                      className="hover:bg-[#10203a]/70 transition cursor-pointer"
                    >
                      <td className="py-2.5 pr-3 font-mono font-semibold text-white whitespace-nowrap">
                        ₹{c.event.amount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200 truncate max-w-[160px]">
                        {c.event.payeeName}
                      </td>
                      <td
                        className={`py-2.5 pr-3 font-mono font-bold ${
                          isHold ? "text-rose-400" : isNudge ? "text-amber-400" : "text-emerald-400"
                        }`}
                      >
                        {pct}%
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {isHold ? (
                          <span className="inline-flex items-center gap-1 text-rose-300 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" /> Flagged
                          </span>
                        ) : isNudge ? (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" /> Nudge
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Normal
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-400 whitespace-nowrap">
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
                      No transactions yet. Click &ldquo;Check a Payment&rdquo; to score one!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Latest Investigation Spotlight */}
        <div className="xl:col-span-5 rounded-2xl bg-[#0b1628]/95 border border-[#1a2c48] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Latest Investigation</h2>
            {latestHold && (
              <button
                onClick={() => onSelectCase(latestHold.caseId)}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
              >
                View Details <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {latestHold ? (
            <>
              <div className="grid grid-cols-12 gap-3 items-center">
                <div className="col-span-7 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        latestHold.score.tier === "HOLD"
                          ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                          : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      }`}
                    >
                      {latestHold.score.tier === "HOLD" ? "High Risk" : latestHold.score.tier}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {latestHold.event.txId}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white font-mono">
                    ₹{latestHold.event.amount.toLocaleString("en-IN")} · {latestHold.event.payeeName}
                  </div>
                  <div className="text-xs text-slate-300 leading-relaxed flex gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <span className="line-clamp-3">
                      {latestHold.muleGraph?.summary || latestHold.narrativeSummary}
                    </span>
                  </div>
                </div>

                {/* Mini 2-hop graph graphic */}
                <div className="col-span-5">
                  <svg viewBox="0 0 140 110" className="w-full h-28">
                    {[
                      [20, 22],
                      [20, 56],
                      [20, 90],
                      [120, 32],
                      [120, 78],
                    ].map(([x, y], i) => (
                      <line
                        key={i}
                        x1={x}
                        y1={y}
                        x2="70"
                        y2="55"
                        stroke={i >= 3 ? "#fb7185" : "#38bdf8"}
                        strokeOpacity="0.6"
                        strokeWidth="1.4"
                      />
                    ))}
                    {[
                      [20, 22],
                      [20, 56],
                      [20, 90],
                      [120, 32],
                      [120, 78],
                    ].map(([x, y], i) => (
                      <circle
                        key={i}
                        cx={x}
                        cy={y}
                        r="8"
                        fill={i >= 3 ? "#2b1420" : "#0e223d"}
                        stroke={i >= 3 ? "#fb7185" : "#38bdf8"}
                        strokeWidth="1.6"
                      />
                    ))}
                    <circle
                      cx="70"
                      cy="55"
                      r="16"
                      fill="#2c121e"
                      stroke="#f43f5e"
                      strokeWidth="2.4"
                    />
                    <text
                      x="70"
                      y="59"
                      textAnchor="middle"
                      className="fill-rose-200 text-[9px] font-mono font-bold"
                    >
                      {Math.round(latestHold.score.riskScore * 100)}%
                    </text>
                  </svg>
                </div>
              </div>

              <button
                onClick={() => onSelectCase(latestHold.caseId)}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-blue-600/25 transition cursor-pointer"
              >
                View Full Report <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              No escalated investigations yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
