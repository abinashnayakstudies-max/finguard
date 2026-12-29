import {
  BarChart3,
  FileText,
  Home,
  Search,
  Settings,
  Shield,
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
  { id: "analytics", label: "Model performance", Icon: BarChart3 },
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
    <div className="flex flex-col h-full bg-[#0a0f18] border-r border-slate-800/80 w-60 shrink-0">
      {/* Brand Header */}
      <div className="px-5 pt-5 pb-5 flex items-center justify-between gap-2">
        <button
          onClick={() => {
            onNavigate("dashboard");
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-slate-200" />
          </div>
          <span className="text-base font-semibold text-white tracking-tight">
            FinGuard
          </span>
        </button>

        <button
          onClick={onCloseMobile}
          aria-label="Close navigation"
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
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                onNavigate(id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                isActive
                  ? "bg-slate-800 text-white border border-slate-700"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </span>
              {id === "investigations" && awaitingCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded-full bg-red-500/15 text-red-300 border border-red-500/40">
                  {awaitingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom System Status */}
      <div className="p-4">
        <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
            <span
              className={`w-2 h-2 rounded-full ${
                mlOnline ? "bg-slate-300" : "bg-amber-400"
              }`}
            />
            <span>{mlOnline ? "Scoring online" : "Heuristic fallback"}</span>
          </div>
          <div className="text-[11px] text-slate-400 leading-snug">
            {mlOnline ? "FastAPI ML active" : "Local scorer"} ·{" "}
            {llmMode === "claude_api" ? "Claude API" : "Grounded synth"}
          </div>
          <div className="text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-800">
            Updated {lastUpdated}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex h-screen sticky top-0 shrink-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/65" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
