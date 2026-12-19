import { useEffect, useState } from "react";
import { FileDown, Network, Scale, ShieldAlert, Languages } from "lucide-react";
import {
  checkCustomPayment,
  CustomPaymentInput,
  fetchAudit,
  fetchCases,
  fetchHealth,
  fetchStrExport,
  openCaseStream,
  submitDecision,
  submitDispute,
  toggleSimulator,
  triggerSimulation,
} from "./api";
import { AuditEntry, InvestigationCase, RiskTier, ScenarioType } from "./types";
import { Header, MainTab } from "./components/Header";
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

type DetailTab = "explain" | "graph" | "agent" | "nudge";

export function App() {
  const [activeTab, setActiveTab] = useState<MainTab>("workbench");
  const [detailTab, setDetailTab] = useState<DetailTab>("explain");
  const [cases, setCases] = useState<InvestigationCase[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<RiskTier | "ALL">("ALL");
  const [simulatorRunning, setSimulatorRunning] = useState(false);
  const [busyScenario, setBusyScenario] = useState<string | null>(null);
  const [mlOnline, setMlOnline] = useState(false);
  const [llmMode, setLlmMode] = useState("grounded_local_synthesizer");

  const [checkModalOpen, setCheckModalOpen] = useState(false);

  const [modal, setModal] = useState<{
    mode: "str" | "audit";
    title: string;
    strPayload?: Record<string, unknown> | null;
    auditLogs?: AuditEntry[];
  } | null>(null);

  const selected = cases.find((c) => c.caseId === selectedId) ?? cases[0] ?? null;
  const awaitingCount = cases.filter(
    (c) => c.status === "AWAITING_APPROVAL" || c.status === "DISPUTED_BY_USER"
  ).length;

  useEffect(() => {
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
          const preferred =
            res.cases.find((c) => c.score.tier === "HOLD") ?? res.cases[0];
          setSelectedId(preferred.caseId);
        }
      })
      .catch(() => {});

    const es = openCaseStream((type, payload) => {
      if (type === "case") {
        const item = payload as InvestigationCase;
        setCases((prev) => [item, ...prev.filter((c) => c.caseId !== item.caseId)].slice(0, 80));
      } else if (type === "case_updated") {
        const item = payload as InvestigationCase;
        setCases((prev) => prev.map((c) => (c.caseId === item.caseId ? item : c)));
      } else if (type === "simulator") {
        setSimulatorRunning(Boolean((payload as { simulatorRunning: boolean }).simulatorRunning));
      }
    });

    return () => es.close();
  }, []);

  const handleTrigger = async (scenario: ScenarioType) => {
    setBusyScenario(scenario);
    try {
      const created = await triggerSimulation(scenario);
      setCases((prev) => [created, ...prev.filter((c) => c.caseId !== created.caseId)].slice(0, 80));
      setSelectedId(created.caseId);
      setDetailTab(created.score.tier === "HOLD" ? "agent" : created.score.tier === "NUDGE" ? "nudge" : "explain");
    } finally {
      setBusyScenario(null);
    }
  };

  const handleCustomCheck = async (payload: CustomPaymentInput) => {
    const created = await checkCustomPayment(payload);
    setCases((prev) => [created, ...prev.filter((c) => c.caseId !== created.caseId)].slice(0, 80));
    setSelectedId(created.caseId);
    setActiveTab("workbench");
    setDetailTab(
      created.score.tier === "HOLD"
        ? "agent"
        : created.score.tier === "NUDGE"
        ? "nudge"
        : "explain"
    );
    setCheckModalOpen(false);
  };

  const handleToggleSim = async () => {
    const running = await toggleSimulator();
    setSimulatorRunning(running);
  };

  const handleDecide = async (
    decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE",
    approvedBy: string,
    notes: string
  ) => {
    if (!selected) return;
    const updated = await submitDecision(selected.caseId, decision, approvedBy, notes);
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

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        mlOnline={mlOnline}
        llmMode={llmMode}
        awaitingCount={awaitingCount}
        onOpenAudit={openAudit}
        onOpenCheckPayment={() => setCheckModalOpen(true)}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {activeTab === "workbench" && (
          <>
            <PipelineBar selected={selected} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Live Alert Feed & Attack Simulator */}
              <div className="lg:col-span-4 xl:col-span-3">
                <LiveAlertsPanel
                  cases={cases}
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

              {/* Right Column: Deep Case Investigator */}
              <div className="lg:col-span-8 xl:col-span-9">
                {selected ? (
                  <div className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl overflow-hidden">
                    {/* Case Banner */}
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
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              selected.score.tier === "HOLD"
                                ? "bg-rose-500/15 text-rose-300 border-rose-500/40"
                                : selected.score.tier === "NUDGE"
                                ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                                : "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                            }`}
                          >
                            {selected.score.tier} · {(selected.score.riskScore * 100).toFixed(1)}%
                          </span>
                        </div>
                        <h2 className="text-lg font-bold text-white mt-1">
                          ₹{selected.event.amount.toLocaleString("en-IN")} → {selected.event.payeeName}
                        </h2>
                        <p className="text-xs text-slate-400">
                          {selected.event.narration} · {selected.event.city} ·{" "}
                          {selected.event.scenario.replace("_", " ")}
                        </p>
                      </div>

                      <button
                        onClick={openStr}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#06101b] text-xs font-bold transition shadow-lg shadow-teal-500/15 cursor-pointer"
                      >
                        <FileDown className="w-4 h-4" />
                        Export FIU-IND STR
                      </button>
                    </div>

                    {/* Investigator Sub-tabs */}
                    <div className="px-5 pt-3 border-b border-[#1b2c46] flex flex-wrap gap-1.5 bg-[#091322]">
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
                                ? "border-teal-400 text-teal-300"
                                : "border-transparent text-slate-400 hover:text-white"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{label}</span>
                            {id === "agent" && selected.status === "AWAITING_APPROVAL" && (
                              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-5">
                      {detailTab === "explain" && <ExplainPanel caseItem={selected} />}
                      {detailTab === "graph" && <MuleGraphView graph={selected.muleGraph} />}
                      {detailTab === "agent" && (
                        <AgentTracePanel
                          caseItem={selected}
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

        {activeTab === "policy" && <PolicyChat />}
        {activeTab === "metrics" && <MetricsView />}
        {activeTab === "docs" && (
          <DocsView
            onNavigate={setActiveTab}
            onOpenCheckPayment={() => setCheckModalOpen(true)}
            onOpenAudit={openAudit}
          />
        )}
      </main>

      <footer className="border-t border-[#15243b] py-3 px-6 text-[11px] text-slate-500 max-w-[1440px] w-full mx-auto flex flex-wrap items-center justify-between gap-2">
        <span>FinGuard · Explainable, human-in-the-loop UPI fraud detection &amp; compliance</span>
        <span>Data: PaySim-schema + synthetic UPI behavioral signals · Human-in-the-loop by design</span>
      </footer>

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
