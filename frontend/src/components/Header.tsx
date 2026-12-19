import { Activity, BookOpen, BarChart3, ShieldCheck, FileDown, ScanSearch, FileText } from "lucide-react";

export type MainTab = "workbench" | "policy" | "metrics" | "docs";

interface Props {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  mlOnline: boolean;
  llmMode: string;
  awaitingCount: number;
  onOpenAudit: () => void;
  onOpenCheckPayment: () => void;
}

export function Header({
  activeTab,
  onTabChange,
  mlOnline,
  llmMode,
  awaitingCount,
  onOpenAudit,
  onOpenCheckPayment,
}: Props) {
  const navBtn = (tab: MainTab, label: string, Icon: typeof Activity) => {
    const active = activeTab === tab;
    return (
      <button
        onClick={() => onTabChange(tab)}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
          active
            ? "bg-teal-400/15 text-teal-300 border border-teal-400/40 shadow-sm shadow-teal-500/10"
            : "text-slate-300 hover:text-white hover:bg-slate-800/70 border border-transparent"
        }`}
      >
        <Icon className="w-4 h-4" />
        <span>{label}</span>
        {tab === "workbench" && awaitingCount > 0 && (
          <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
            {awaitingCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#1b2c46] bg-[#060d18]/90 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 flex items-center justify-center shadow-lg shadow-teal-500/20 shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#06101b]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-white">FinGuard</h1>
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-slate-800 text-teal-300 border border-teal-500/30">
                Cascaded ML → Agent
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              Explainable UPI fraud detection, mule-ring investigation & FIU-IND compliance
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 flex-wrap">
          {navBtn("workbench", "Workbench", Activity)}
          {navBtn("policy", "Policy RAG", BookOpen)}
          {navBtn("metrics", "Metrics & Drift", BarChart3)}
          {navBtn("docs", "Docs", FileText)}
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#0c1728] border border-[#1b2c46] text-[11px] text-slate-300">
            <span
              className={`w-2 h-2 rounded-full ${
                mlOnline ? "bg-teal-400 animate-pulse" : "bg-amber-400"
              }`}
            />
            <span>{mlOnline ? "FastAPI ML Online" : "Parity ML Scorer"}</span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">
              {llmMode === "claude_api" ? "Claude API" : "Grounded Synth"}
            </span>
          </div>

          <button
            onClick={onOpenCheckPayment}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-400 hover:bg-teal-300 text-[#06101b] transition cursor-pointer shadow-sm shadow-teal-500/20"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            <span>Check Payment</span>
          </button>

          <button
            onClick={onOpenAudit}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0c1728] hover:bg-[#13233b] border border-[#1b2c46] text-slate-200 transition cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-teal-300" />
            <span className="hidden sm:inline">Audit Log</span>
          </button>
        </div>
      </div>
    </header>
  );
}
