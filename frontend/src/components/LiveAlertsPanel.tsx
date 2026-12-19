import { Play, Pause, Zap, Network, Split, Smartphone, MessageSquareWarning, QrCode, CheckCircle } from "lucide-react";
import { InvestigationCase, RiskTier, ScenarioType } from "../types";

interface Props {
  cases: InvestigationCase[];
  selectedId: string | null;
  onSelect: (caseId: string) => void;
  onTrigger: (scenario: ScenarioType) => void;
  simulatorRunning: boolean;
  onToggleSim: () => void;
  busyScenario: string | null;
  tierFilter: RiskTier | "ALL";
  onFilterChange: (tier: RiskTier | "ALL") => void;
}

const SCENARIO_BUTTONS: Array<{
  id: ScenarioType;
  label: string;
  Icon: typeof Zap;
  color: string;
}> = [
  { id: "normal", label: "Normal", Icon: CheckCircle, color: "hover:border-emerald-400/50 text-emerald-300" },
  { id: "mule_ring", label: "Mule Ring", Icon: Network, color: "hover:border-rose-400/50 text-rose-300" },
  { id: "structuring", label: "Structuring", Icon: Split, color: "hover:border-amber-400/50 text-amber-300" },
  { id: "sim_swap", label: "SIM Swap", Icon: Smartphone, color: "hover:border-rose-400/50 text-rose-300" },
  { id: "social_engineering", label: "Scam Call", Icon: MessageSquareWarning, color: "hover:border-amber-400/50 text-amber-300" },
  { id: "phishing_qr", label: "Phish QR", Icon: QrCode, color: "hover:border-amber-400/50 text-amber-300" },
];

export function LiveAlertsPanel({
  cases,
  selectedId,
  onSelect,
  onTrigger,
  simulatorRunning,
  onToggleSim,
  busyScenario,
  tierFilter,
  onFilterChange,
}: Props) {
  const filtered =
    tierFilter === "ALL" ? cases : cases.filter((c) => c.score.tier === tierFilter);

  const tierPill = (tier: RiskTier) => {
    if (tier === "HOLD") return "bg-rose-500/15 text-rose-300 border-rose-500/40";
    if (tier === "NUDGE") return "bg-amber-500/15 text-amber-300 border-amber-500/40";
    return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
  };

  return (
    <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl flex flex-col h-full min-h-[600px] max-h-[780px] overflow-hidden">
      {/* Attack Simulator Controls */}
      <div className="p-4 border-b border-[#1b2c46]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-teal-300" />
            <h2 className="text-sm font-semibold text-white">Live UPI Attack Simulator</h2>
          </div>
          <button
            onClick={onToggleSim}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              simulatorRunning
                ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
                : "bg-teal-400/15 border-teal-400/40 text-teal-300"
            }`}
          >
            {simulatorRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {simulatorRunning ? "Pause" : "Auto-Stream"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {SCENARIO_BUTTONS.map(({ id, label, Icon, color }) => (
            <button
              key={id}
              onClick={() => onTrigger(id)}
              disabled={busyScenario !== null}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#081220] border border-[#1b2c46] ${color} transition cursor-pointer disabled:opacity-50 whitespace-nowrap`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{busyScenario === id ? "..." : label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tier Filter */}
      <div className="px-4 py-2.5 border-b border-[#1b2c46] flex items-center justify-between gap-2 bg-[#091322]">
        <div className="flex items-center gap-1">
          {(["ALL", "HOLD", "NUDGE", "ALLOW"] as const).map((t) => (
            <button
              key={t}
              onClick={() => onFilterChange(t)}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition cursor-pointer ${
                tierFilter === t
                  ? "bg-teal-400/20 text-teal-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
          {filtered.length} events
        </span>
      </div>

      {/* Event Stream */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#15243b]">
        {filtered.map((item) => {
          const active = item.caseId === selectedId;
          return (
            <button
              key={item.caseId}
              onClick={() => onSelect(item.caseId)}
              className={`w-full text-left px-4 py-3 transition cursor-pointer ${
                active
                  ? "bg-teal-400/10 border-l-2 border-l-teal-400"
                  : "hover:bg-[#102037]/60 border-l-2 border-l-transparent"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-white truncate">
                  {item.event.payeeName}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${tierPill(
                    item.score.tier
                  )}`}
                >
                  {item.score.tier}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span className="font-mono text-slate-200">
                  ₹{item.event.amount.toLocaleString("en-IN")}
                </span>
                <span className="uppercase tracking-wider text-[10px] text-slate-400">
                  {item.event.scenario.replace("_", " ")}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 h-1.5 bg-[#15243b] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      item.score.tier === "HOLD"
                        ? "bg-rose-400"
                        : item.score.tier === "NUDGE"
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                    }`}
                    style={{ width: `${Math.round(item.score.riskScore * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono text-slate-300 w-10 text-right">
                  {Math.round(item.score.riskScore * 100)}%
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {item.score.latencyMs.toFixed(0)}ms
                </span>
              </div>

              {item.status === "AWAITING_APPROVAL" && (
                <div className="mt-1.5 text-[10px] font-medium text-teal-300">
                  ● Awaiting human analyst approval
                </div>
              )}
              {item.status === "APPROVED_FREEZE_STR" && (
                <div className="mt-1.5 text-[10px] font-medium text-rose-300">
                  ✓ Freeze approved · STR ready
                </div>
              )}
              {item.status === "RELEASED_FALSE_POSITIVE" && (
                <div className="mt-1.5 text-[10px] font-medium text-emerald-300">
                  ✓ Released (False Positive)
                </div>
              )}
              {item.status === "DISPUTED_BY_USER" && (
                <div className="mt-1.5 text-[10px] font-medium text-amber-300">
                  ! Disputed by customer
                </div>
              )}
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="p-8 text-center text-xs text-slate-500">
            No transactions match this filter. Trigger a simulation above!
          </div>
        )}
      </div>
    </div>
  );
}
