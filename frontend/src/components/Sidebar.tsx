import {
  BarChart3,
  FileText,
  Home,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

export type AppRoute =
  | "dashboard"
  | "investigations"
  | "analytics"
  | "policy"
  | "docs"
  | "settings";

interface Props {
  active: AppRoute;
  onNavigate: (route: AppRoute) => void;
  mlOnline: boolean;
  llmMode: string;
  awaitingCount: number;
  lastUpdated: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: AppRoute; label: string; Icon: typeof Home }> = [
  { id: "dashboard", label: "Dashboard", Icon: Home },
  { id: "investigations", label: "Investigations", Icon: Search },
  { id: "analytics", label: "Analytics", Icon: BarChart3 },
  { id: "policy", label: "Policy Assistant", Icon: Sparkles },
  { id: "docs", label: "Docs", Icon: FileText },
  { id: "settings", label: "Settings", Icon: Settings },
];

export function Sidebar({
  active,
  onNavigate,
  mlOnline,
  llmMode,
  awaitingCount,
  lastUpdated,
  mobileOpen,
  onCloseMobile,
}: Props) {
  const content = (
    <div className="flex flex-col h-full bg-[#071121] border-r border-[#162742] w-60 shrink-0 relative overflow-hidden">
      {/* Subtle bottom glowing wave */}
      <div className="pointer-events-none absolute -bottom-16 -left-10 w-64 h-48 rounded-full bg-blue-600/15 blur-3xl" />

      {/* Brand Header */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-between gap-2">
        <button
          onClick={() => {
            onNavigate("dashboard");
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-300 via-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/25 shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#04101d]" />
          </div>
          <div>
            <div className="text-lg font-extrabold text-white tracking-tight leading-none">
              FinGuard
            </div>
            <div className="text-[10px] text-slate-400 mt-1 tracking-wide">
              Secure. Analyze. Protect.
            </div>
          </div>
        </button>

        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Nav Items */}
      <nav className="px-3 space-y-1 flex-1">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              onClick={() => {
                onNavigate(id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-600/30"
                  : "text-slate-300 hover:text-white hover:bg-[#10203a]"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </span>
              {id === "investigations" && awaitingCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  }`}
                >
                  {awaitingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom System Online Card */}
      <div className="p-4 relative z-10">
        <div className="rounded-xl bg-[#0b182e]/90 border border-[#1d3254] p-3.5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                mlOnline ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400"
              }`}
            />
            <span>{mlOnline ? "System Online" : "Parity Mode"}</span>
          </div>
          <div className="text-[11px] text-slate-400 leading-snug">
            {mlOnline ? "FastAPI ML active" : "Local ML fallback"} ·{" "}
            {llmMode === "claude_api" ? "Claude API" : "Grounded Synth"}
          </div>
          <div className="text-[10px] font-mono text-slate-500 pt-1 border-t border-[#182942]">
            Updated: {lastUpdated}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex h-screen sticky top-0 shrink-0">{content}</aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/65 backdrop-blur-sm" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
