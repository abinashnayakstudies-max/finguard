import { useEffect, useState } from "react";
import {
  Bell,
  FileDown,
  Languages,
  LogOut,
  Menu,
  Network,
  Scale,
  ScanSearch,
  Search,
  Settings,
  ShieldAlert,
} from "lucide-react";
import {
  checkCustomPayment,
  CustomPaymentInput,
  fetchAudit,
  fetchCases,
  fetchCurrentUser,
  fetchHealth,
  fetchMetrics,
  fetchStreamTicket,
  fetchStrExport,
  openCaseStream,
  submitDecision,
  submitDispute,
  toggleSimulator,
  triggerSimulation,
} from "./api";
import { AuditEntry, AuthUser, InvestigationCase, MetricsResponse, RiskTier, ScenarioType } from "./types";
import { AppRoute, Sidebar } from "./components/Sidebar";
import { DashboardHome } from "./components/DashboardHome";
import { LoginView } from "./components/LoginView";
import { PipelineBar } from "./components/PipelineBar";
import { LiveAlertsPanel } from "./components/LiveAlertsPanel";
import { ExplainPanel } from "./components/ExplainPanel";
import { MuleGraphView } from "./components/MuleGraphView";
import { AgentTracePanel } from "./components/AgentTracePanel";
import { NudgePreview } from "./components/NudgePreview";
import { PolicyChat } from "./components/PolicyChat";
import { MetricsView } from "./components/MetricsView";
import { AuditStrModal } from "./components/AuditStrModal";
import { CustomPaymentModal } from "./components/CustomPaymentModal";
import { DocsView } from "./components/DocsView";
import { SettingsView } from "./components/SettingsView";

type DetailTab = "explain" | "graph" | "agent" | "nudge";
const TOKEN_KEY = "finguard_auth_token";

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeRoute, setActiveRoute] = useState<AppRoute>("dashboard");
  const [detailTab, setDetailTab] = useState<DetailTab>("explain");
  const [cases, setCases] = useState<InvestigationCase[]>([]);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<RiskTier | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [simulatorRunning, setSimulatorRunning] = useState(false);
  const [busyScenario, setBusyScenario] = useState<string | null>(null);
  const [mlOnline, setMlOnline] = useState(false);
  const [llmMode, setLlmMode] = useState("grounded_local_synthesizer");
  const [lastUpdated, setLastUpdated] = useState(
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [checkModalOpen, setCheckModalOpen] = useState(false);

  const [modal, setModal] = useState<{
    mode: "str" | "audit";
    title: string;
    strPayload?: Record<string, unknown> | null;
    auditLogs?: AuditEntry[];
  } | null>(null);

  // Restore saved session if valid
  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (!saved) {
      setAuthChecking(false);
      return;
    }
    fetchCurrentUser(saved).then((u) => {
      if (u) setUser(u);
      else localStorage.removeItem(TOKEN_KEY);
      setAuthChecking(false);
    });
  }, []);

  // Load live cases, health, metrics & SSE stream once signed in
  useEffect(() => {
    if (!user) return;

    fetchHealth()
      .then((h) => {
        setMlOnline(Boolean(h?.mlMicroservice?.online));
        if (h?.llmMode) setLlmMode(h.llmMode);
      })
      .catch(() => {});

    fetchCases()
      .then((res) => {
        setCases(res.cases);
        setSimulatorRunning(res.simulatorRunning);
        if (res.cases.length > 0) {
          const preferred = res.cases.find((c) => c.score.tier === "HOLD") ?? res.cases[0];
          setSelectedId(preferred.caseId);
        }
        setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      })
      .catch(() => {});

    fetchMetrics()
      .then((m) => setMetrics(m))
      .catch(() => {});

    let cancelled = false;
    let es: EventSource | null = null;

    fetchStreamTicket()
      .then((ticket) => {
        if (cancelled) return;
        es = openCaseStream(ticket, (type, payload) => {
          if (type === "case") {
            const item = payload as InvestigationCase;
            setCases((prev) => [item, ...prev.filter((c) => c.caseId !== item.caseId)].slice(0, 80));
            setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
          } else if (type === "case_updated") {
            const item = payload as InvestigationCase;
            setCases((prev) => prev.map((c) => (c.caseId === item.caseId ? item : c)));
          } else if (type === "simulator") {
            setSimulatorRunning(Boolean((payload as { simulatorRunning: boolean }).simulatorRunning));
          }
        });
      })
      .catch(() => {
        // SSE falls back silently if ticket fetch fails
      });

    return () => {
      cancelled = true;
      es?.close();
    };
  }, [user]);

  const handleAuthenticated = (authUser: AuthUser, token: string) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(authUser);
    setActiveRoute("dashboard");
  };

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem("finguard_policy_chat_v1");
    setUser(null);
    setCases([]);
    setSelectedId(null);
    setMetrics(null);
    setSearchQuery("");
    setTierFilter("ALL");
    setModal(null);
    setCheckModalOpen(false);
    setAvatarOpen(false);
  };

  const navigate = (route: AppRoute) => {
    setActiveRoute(route);
    setAvatarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const searchedCases = searchQuery.trim()
    ? cases.filter((c) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          c.caseId.toLowerCase().includes(q) ||
          c.event.txId.toLowerCase().includes(q) ||
          c.event.payeeName.toLowerCase().includes(q) ||
          c.event.payeeVpa.toLowerCase().includes(q) ||
          c.event.scenario.toLowerCase().includes(q)
        );
      })
    : cases;

  const selected =
    searchedCases.find((c) => c.caseId === selectedId) ??
    cases.find((c) => c.caseId === selectedId) ??
    cases[0] ??
    null;

  const awaitingCount = cases.filter(
    (c) => c.status === "AWAITING_APPROVAL" || c.status === "DISPUTED_BY_USER"
  ).length;

  const handleSelectCase = (caseId: string) => {
    setSelectedId(caseId);
    const found = cases.find((c) => c.caseId === caseId);
    if (found) {
      setDetailTab(
        found.score.tier === "HOLD"
          ? "agent"
          : found.score.tier === "NUDGE"
          ? "nudge"
          : "explain"
      );
    }
    navigate("investigations");
  };

  const handleTrigger = async (scenario: ScenarioType) => {
    setBusyScenario(scenario);
    try {
      const created = await triggerSimulation(scenario);
      setCases((prev) => [created, ...prev.filter((c) => c.caseId !== created.caseId)].slice(0, 80));
      setSelectedId(created.caseId);
      setDetailTab(
        created.score.tier === "HOLD"
          ? "agent"
          : created.score.tier === "NUDGE"
          ? "nudge"
          : "explain"
      );
      setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    } finally {
      setBusyScenario(null);
    }
  };

  const handleCustomCheck = async (payload: CustomPaymentInput) => {
    const created = await checkCustomPayment(payload);
    setCases((prev) => [created, ...prev.filter((c) => c.caseId !== created.caseId)].slice(0, 80));
    setSelectedId(created.caseId);
    setActiveRoute("investigations");
    setDetailTab(
      created.score.tier === "HOLD"
        ? "agent"
        : created.score.tier === "NUDGE"
        ? "nudge"
        : "explain"
    );
    setCheckModalOpen(false);
    setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  };

  const handleToggleSim = async () => {
    const running = await toggleSimulator();
    setSimulatorRunning(running);
  };

  const handleDecide = async (
    decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE",
    notes: string
  ) => {
    if (!selected) return;
    const updated = await submitDecision(selected.caseId, decision, notes);
    setCases((prev) => prev.map((c) => (c.caseId === updated.caseId ? updated : c)));
  };

  const handleDispute = async (reason: string) => {
    if (!selected) return;
    const updated = await submitDispute(selected.caseId, reason);
    setCases((prev) => prev.map((c) => (c.caseId === updated.caseId ? updated : c)));
  };

  const openStr = async () => {
    if (!selected) return;
    const payload = await fetchStrExport(selected.caseId);
    setModal({
      mode: "str",
      title: `FIU-IND STR Compliance Export — ${selected.caseId}`,
      strPayload: payload as Record<string, unknown>,
    });
  };

  const openAudit = async () => {
    const logs = await fetchAudit();
    setModal({
      mode: "audit",
      title: "Immutable FinGuard Audit Trail",
      auditLogs: logs,
    });
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060d18] text-slate-400 text-sm">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return <LoginView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen flex bg-[#060d18]">
      <Sidebar
        active={activeRoute}
        onNavigate={navigate}
        mlOnline={mlOnline}
        llmMode={llmMode}
        awaitingCount={awaitingCount}
        lastUpdated={lastUpdated}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Calm Top Utility Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-slate-800/80 bg-[#060d18]/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-lg">
            <button
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (activeRoute !== "investigations") navigate("investigations");
              }}
              className="relative flex-1 min-w-0"
            >
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search transactions"
                placeholder="Search transaction, receiver or ID..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-slate-600"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCheckModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold transition cursor-pointer"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Check Payment</span>
            </button>

            <button
              onClick={openAudit}
              title="Audit Log"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium transition cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-slate-400" />
              <span>Audit Log</span>
            </button>

            <button
              aria-label={`Pending alerts (${awaitingCount})`}
              onClick={() => {
                setTierFilter("HOLD");
                navigate("investigations");
              }}
              className="relative p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {awaitingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {awaitingCount}
                </span>
              )}
            </button>

            {/* User Avatar Dropdown */}
            <div className="relative">
              <button
                aria-label="Account menu"
                aria-expanded={avatarOpen}
                aria-haspopup="menu"
                onClick={() => setAvatarOpen((o) => !o)}
                className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center cursor-pointer"
              >
                {user.name.charAt(0).toUpperCase()}
              </button>

              {avatarOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#0b111c] border border-slate-800 shadow-2xl p-2 z-40">
                  <div className="px-3 py-2 border-b border-slate-800">
                    <div className="text-xs font-semibold text-white truncate">{user.name}</div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">{user.email}</div>
                    <div className="text-[10px] font-medium text-slate-400 mt-1">
                      {user.role.replace("_", " ")}
                    </div>
                  </div>
                  <button
                    onClick={() => navigate("settings")}
                    className="w-full mt-1 px-3 py-2 rounded-lg text-xs text-slate-200 hover:bg-slate-900 flex items-center gap-2 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" /> Settings
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full px-3 py-2 rounded-lg text-xs text-red-300 hover:bg-red-500/10 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-5 space-y-5">
          {activeRoute === "dashboard" && (
            <DashboardHome
              user={user}
              cases={cases}
              metrics={metrics}
              onNavigate={navigate}
              onSelectCase={handleSelectCase}
              onOpenCheckPayment={() => setCheckModalOpen(true)}
            />
          )}

          {activeRoute === "investigations" && (
            <>
              <PipelineBar selected={selected} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-4">
                  <LiveAlertsPanel
                    cases={searchedCases}
                    selectedId={selected?.caseId ?? null}
                    onSelect={(id) => setSelectedId(id)}
                    onTrigger={handleTrigger}
                    simulatorRunning={simulatorRunning}
                    onToggleSim={handleToggleSim}
                    busyScenario={busyScenario}
                    tierFilter={tierFilter}
                    onFilterChange={setTierFilter}
                  />
                </div>

                <div className="lg:col-span-8">
                  {selected ? (
                    <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl overflow-hidden">
                      <div className="p-5 border-b border-[#1b2c46] flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-teal-300 font-semibold">
                              {selected.caseId}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="text-xs text-slate-400 font-mono">
                              {selected.event.txId}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${
                                selected.score.tier === "HOLD"
                                  ? "bg-red-500/15 text-red-300 border-red-500/40"
                                  : selected.score.tier === "NUDGE"
                                  ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                                  : "bg-slate-800 text-slate-300 border-slate-700"
                              }`}
                            >
                              {selected.score.tier} · {(selected.score.riskScore * 100).toFixed(1)}%
                            </span>
                          </div>
                          <h2 className="text-lg font-bold text-white mt-1">
                            ₹{selected.event.amount.toLocaleString("en-IN")} →{" "}
                            {selected.event.payeeName}
                          </h2>
                          <p className="text-xs text-slate-400">
                            {selected.event.narration} · {selected.event.city} ·{" "}
                            {selected.event.scenario.replace("_", " ")}
                          </p>
                        </div>

                        <button
                          onClick={openStr}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold transition cursor-pointer"
                        >
                          <FileDown className="w-4 h-4" />
                          Export FIU-IND STR
                        </button>
                      </div>

                      <div className="px-5 pt-3 border-b border-slate-800 flex flex-wrap gap-1.5 bg-[#090f1a]">
                        {[
                          { id: "explain" as DetailTab, label: "SHAP & Counterfactuals", Icon: Scale },
                          { id: "graph" as DetailTab, label: "2-Hop Mule Graph", Icon: Network },
                          { id: "agent" as DetailTab, label: "Agent Trace & HITL", Icon: ShieldAlert },
                          { id: "nudge" as DetailTab, label: "Hindi / English Nudge", Icon: Languages },
                        ].map(({ id, label, Icon }) => {
                          const active = detailTab === id;
                          return (
                            <button
                              key={id}
                              onClick={() => setDetailTab(id)}
                              className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
                                active
                                  ? "border-slate-200 text-white"
                                  : "border-transparent text-slate-400 hover:text-slate-100"
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                              <span>{label}</span>
                              {id === "agent" && selected.status === "AWAITING_APPROVAL" && (
                                <span className="w-2 h-2 rounded-full bg-red-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="p-5">
                        {detailTab === "explain" && <ExplainPanel caseItem={selected} />}
                        {detailTab === "graph" && <MuleGraphView key={selected.caseId} graph={selected.muleGraph} />}
                        {detailTab === "agent" && (
                          <AgentTracePanel
                            key={selected.caseId}
                            caseItem={selected}
                            currentUserRole={user.role}
                            currentUserLabel={`${user.name} (${user.role})`}
                            onDecide={handleDecide}
                            onExportStr={openStr}
                          />
                        )}
                        {detailTab === "nudge" && (
                          <NudgePreview caseItem={selected} onDispute={handleDispute} />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-12 text-center text-sm text-slate-400">
                      Connecting to FinGuard live UPI stream...
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeRoute === "analytics" && <MetricsView />}
          {activeRoute === "policy" && <PolicyChat />}
          {activeRoute === "docs" && (
            <DocsView
              onNavigate={navigate}
              onOpenCheckPayment={() => setCheckModalOpen(true)}
              onOpenAudit={openAudit}
            />
          )}
          {activeRoute === "settings" && (
            <SettingsView
              user={user}
              mlOnline={mlOnline}
              llmMode={llmMode}
              onLogout={handleLogout}
            />
          )}
        </main>

        <footer className="border-t border-[#15243b] py-3 px-6 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>FinGuard · Explainable, human-in-the-loop UPI fraud detection &amp; compliance</span>
          <span>Data: PaySim-schema + synthetic UPI behavioral signals · Human-in-the-loop by design</span>
        </footer>
      </div>

      {checkModalOpen && (
        <CustomPaymentModal
          onClose={() => setCheckModalOpen(false)}
          onSubmit={handleCustomCheck}
        />
      )}

      {modal && (
        <AuditStrModal
          title={modal.title}
          mode={modal.mode}
          strPayload={modal.strPayload}
          auditLogs={modal.auditLogs}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
export default App;
