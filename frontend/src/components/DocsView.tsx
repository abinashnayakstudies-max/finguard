import {
  Activity,
  BarChart3,
  BookOpen,
  FileDown,
  FileText,
  Languages,
  Lock,
  Network,
  Scale,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Zap,
  ArrowRight,
  Info,
} from "lucide-react";
import { AppRoute } from "./Sidebar";

interface Props {
  onNavigate: (tab: AppRoute) => void;
  onOpenCheckPayment: () => void;
  onOpenAudit: () => void;
}

const FEATURES = [
  {
    title: "Cascaded ML-to-Agent Funnel Bar",
    tag: "Workbench · Top",
    Icon: Activity,
    description:
      "Displays the live 6-step pipeline for whichever transaction is selected: UPI Event → ML + SHAP (model scoring ~7.5 ms p95; ~63 ms w/ SHAP) → 3-Tier Router → PII-Masked Agent + 2-Hop Graph → Analyst Approves + STR → Feedback + Drift Check.",
    howToUse:
      "Click any alert in the left stream to watch the active steps highlight in real time (Tier-1/2 stays in Real-Time; Tier-3 HOLD illuminates Escalated and Step 5).",
    action: { label: "Open Workbench", type: "tab" as const, target: "investigations" as AppRoute },
  },
  {
    title: "Live UPI Attack Simulator",
    tag: "Workbench · Left Panel",
    Icon: Zap,
    description:
      "Generates realistic synthetic UPI events across 6 scenarios: Normal, Mule Ring, Structuring (just below ₹10k/₹25k/₹50k), SIM Swap, Scam Call (social engineering), and Phish QR. Supports continuous SSE streaming via Auto-Stream.",
    howToUse:
      "Click any scenario button to fire a single event instantly, or press Auto-Stream to continuously feed traffic into the queue. Filter by ALL, HOLD, NUDGE, or ALLOW.",
    action: { label: "Try Simulator", type: "tab" as const, target: "investigations" as AppRoute },
  },
  {
    title: "Check Custom Payment Modal",
    tag: "Header · Primary Button",
    Icon: ScanSearch,
    description:
      "Lets you enter your own payment values (amount, 30-day average, payee name/VPA, time of day, first-time payee, collect request, screen-share, recent SIM swap, and optional mule-network signals) and sends them through POST /api/check.",
    howToUse:
      "Use one of the 3 presets (₹500 Coffee, ₹9,800 Unfamiliar Collect, ₹35,000 Night SIM-Swap) or type custom values, then click Check Risk & Investigate.",
    action: { label: "Open Check Payment", type: "check" as const },
  },
  {
    title: "SHAP & Counterfactuals Panel",
    tag: "Workbench · Tab 1",
    Icon: Scale,
    description:
      "Compares FinGuard's ML risk probability against a traditional static-rule baseline, separates pure model-scoring latency (~7.5 ms p95) from end-to-end explanation time (~63 ms p95 w/ SHAP), plots SHAP attributions, and lists counterfactual changes.",
    howToUse:
      "Check red bars (risk-increasing signals) vs green bars (risk-decreasing signals), read the counterfactual card for 'what would change this decision', and review cited policy pills under the summary.",
    action: { label: "View in Workbench", type: "tab" as const, target: "investigations" as AppRoute },
  },
  {
    title: "Interactive 2-Hop Mule-Ring Graph",
    tag: "Workbench · Tab 2",
    Icon: Network,
    description:
      "Visualizes inbound fan-in senders and shared devices (Hop 1), the beneficiary VPA / mule hub (Hop 0), and onward relay/cash-out hubs (Hop 2) with animated money-flow edges and legible INR amount pills.",
    howToUse:
      "Click any circle node to inspect its risk score, transaction count, and volume. Use the top-right toggle to switch between PII-Masked tokens and Raw VPAs.",
    action: { label: "View in Workbench", type: "tab" as const, target: "investigations" as AppRoute },
  },
  {
    title: "Agent Trace & Mandatory HITL Gate",
    tag: "Workbench · Tab 3",
    Icon: ShieldAlert,
    description:
      "Shows the 5-step LangGraph.js execution trace (pii_redaction_gateway → mule_graph_2hop_tool → hybrid_policy_rag → grounded_case_report → human_approval_gate) plus a side-by-side raw-vs-redacted DPDP Act PII diff.",
    howToUse:
      "On any HOLD or disputed case, add an optional audit note, then click Approve Debit Freeze + Queue STR (PRINCIPAL_OFFICER only) or Release as False Positive. Approver identity comes strictly from your verified token.",
    action: { label: "View in Workbench", type: "tab" as const, target: "investigations" as AppRoute },
  },
  {
    title: "Bilingual Hindi / English 30s Nudge",
    tag: "Workbench · Tab 4",
    Icon: Languages,
    description:
      "Mobile frame preview of the customer-facing warning shown before UPI PIN authorization. Strictly obeys the FIU-IND tipping-off prohibition (generic scam guidance only — never mentions STR filing).",
    howToUse:
      "Toggle 'हिन्दी में देखें' / 'View in English', watch the live cooling-off countdown, and click Cancel & Report Scam to log a timestamped RBI zero-liability customer dispute.",
    action: { label: "View in Workbench", type: "tab" as const, target: "investigations" as AppRoute },
  },
  {
    title: "FIU-IND STR Export & Audit Log",
    tag: "Case Banner & Header",
    Icon: FileDown,
    description:
      "Generates a structured JSON Suspicious Transaction Report (STR) dossier containing masked subject refs, SHAP drivers, 2-hop graph summary, cited circulars, governance decision, and linked append-only audit trail.",
    howToUse:
      "Click Export FIU-IND STR on any case banner or Audit Log in the top bar to inspect records and click Download JSON.",
    action: { label: "Open Audit Log", type: "audit" as const },
  },
  {
    title: "Policy RAG Chat",
    tag: "Top Nav · Policy RAG",
    Icon: BookOpen,
    description:
      "Hybrid BM25 + dense TF-IDF vector search with Reciprocal Rank Fusion (RRF), cross-lexical reranking, and faithfulness verification over 5 curated Indian BFSI regulatory circulars (Qdrant-ready in Docker).",
    howToUse:
      "Ask any compliance question or click a preset prompt on the left. Review the cited Circular IDs, BM25 / Vec / Rerank scores, and Faithfulness percentage.",
    action: { label: "Open Policy RAG", type: "tab" as const, target: "policy" as AppRoute },
  },
  {
    title: "Metrics & Drift Monitor",
    tag: "Top Nav · Metrics & Drift",
    Icon: BarChart3,
    description:
      "Displays reproducible offline benchmark results from ml-service/artifacts/metrics.json (PR-AUC, Recall @ 80% Precision, ML p50/p95 latency, RAG Hit@3 & faithfulness, 3-tier FP drop, escalation rate), live session funnel counts, and PSI drift bars.",
    howToUse:
      "Trigger several attack scenarios, then click Refresh to watch the Live Session Funnel Breakdown and Population Stability Index (PSI) drift status update dynamically.",
    action: { label: "Open Model performance", type: "tab" as const, target: "analytics" as AppRoute },
  },
];

const ML_FEATURES = [
  "log_amount — Log-scaled transaction amount (₹)",
  "amount_vs_avg_ratio — Current amount vs sender 30-day average",
  "balance_drain_ratio — Share of sender balance drained by this transfer",
  "tx_velocity_10m — Sender transaction count in the last 10 minutes",
  "tx_velocity_1h — Sender transaction count in the last 1 hour",
  "is_new_payee — Whether the beneficiary VPA is first-time",
  "payee_fan_in_1h — Distinct inbound senders paying this beneficiary (1h)",
  "payee_pass_through_ratio — Fraction quickly routed onward (mule indicator)",
  "device_account_count — Accounts sharing the same device fingerprint",
  "sim_swap_hours_ago — Hours elapsed since last SIM change",
  "screen_share_active — Remote-access / screen-share overlay active",
  "is_night_tx — Anomalous night window (00:00–05:00 IST)",
  "is_collect_request — Inbound UPI collect request (PIN deducts money)",
  "near_threshold_structuring — Clustered just below ₹10k / ₹25k / ₹50k",
  "payee_risk_prior — Historical risk signal of the beneficiary handle",
  "geo_velocity_kmh — Impossible-travel speed between consecutive logins",
];

const POLICIES = [
  {
    id: "RBI/DOS/2024-25/118",
    title: "Master Directions on Fraud Risk Management (2024)",
    rule: "Clause 4.3 forbids unilateral permanent account freezes by automated AI; Clause 4.5 mandates SHAP explainability, PSI drift checks, and immutable audit records.",
  },
  {
    id: "RBI/2020-21/74",
    title: "Digital Payment Security Controls (2021)",
    rule: "Real-time pre-settlement risk monitoring, SIM-swap & screen-share cooling-off controls, and Clause 6.3 zero-liability 3-working-day dispute loop.",
  },
  {
    id: "NPCI/UPI/OC-189/2024-25",
    title: "UPI Guidelines on Mule Accounts & Cyber Fraud",
    rule: "2-hop mule fan-in/pass-through detection, structuring below ₹10k/₹25k/₹50k thresholds, and graduated 3-tier Allow / Nudge / Hold friction.",
  },
  {
    id: "FIU-IND/PMLA/STR-UPI-2024",
    title: "STR Reporting Rules & Tipping-Off Prohibition",
    rule: "7-working-day STR filing window with evidentiary dossier payload, plus strict prohibition on telling customers an STR is being filed.",
  },
  {
    id: "DPDP-2023/SEC-08",
    title: "DPDP Act 2023 PII Redaction Standard",
    rule: "Direct identifiers (names, VPAs, phones, account numbers, Aadhaar, PAN, email) are tokenized before any outbound LLM call or trace log.",
  },
];

const API_ROWS = [
  ["GET", "/api/health", "Service health, ML microservice status, store/cache/LLM modes"],
  ["GET", "/api/stream", "Server-Sent Events (SSE) live stream of new & updated cases"],
  ["GET", "/api/cases", "List recent scored investigation cases & simulator state"],
  ["POST", "/api/check", "Score & investigate a custom user-entered UPI payment"],
  ["POST", "/api/simulate/trigger", "Trigger one of 6 synthetic UPI attack scenarios"],
  ["POST", "/api/simulate/toggle", "Start or pause continuous background traffic"],
  ["POST", "/api/cases/:caseId/decision", "Analyst HITL sign-off (Approve Freeze + STR or Release FP)"],
  ["POST", "/api/cases/:caseId/dispute", "Log customer zero-liability scam dispute"],
  ["GET", "/api/cases/:caseId/str", "Export FIU-IND STR compliant JSON dossier"],
  ["POST", "/api/policy/chat", "Hybrid BM25+TF-IDF RAG compliance Q&A with citations"],
  ["GET", "/api/audit", "Append-only audit log across ML, agent, analyst & customer"],
  ["GET", "/api/metrics", "Reproducible benchmark report, live funnel stats & PSI drift"],
];

export function DocsView({ onNavigate, onOpenCheckPayment, onOpenAudit }: Props) {
  const triggerAction = (
    action:
      | { label: string; type: "tab"; target: AppRoute }
      | { label: string; type: "check" }
      | { label: string; type: "audit" }
  ) => {
    if (action.type === "tab") onNavigate(action.target);
    else if (action.type === "check") onOpenCheckPayment();
    else onOpenAudit();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">
      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-[#0c1d33] via-[#0b1728] to-[#081320] border border-[#1f3554] rounded-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-teal-400/15 text-teal-300 border border-teal-400/30">
            <FileText className="w-3.5 h-3.5" />
            Documentation &amp; Feature Guide
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono text-slate-300 bg-slate-900/70 border border-slate-700">
            Auth + RBAC · Public Demo Accounts
          </span>
        </div>

        <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          How FinGuard Works — Every Feature Explained
        </h2>
        <p className="text-sm text-slate-300 mt-2 max-w-3xl leading-relaxed">
          FinGuard is an explainable, human-in-the-loop UPI fraud detection, mule-ring investigation,
          and FIU-IND compliance platform. It scores <strong className="text-white">100% of events</strong>{" "}
          with pure model scoring at <strong className="text-teal-300">8.82 ms p95</strong>{" "}
          (end-to-end with SHAP + counterfactuals <strong className="text-white">50.78 ms p95</strong> in latest run),
          and escalates only the top <strong className="text-white">~4.8% HOLD alerts</strong> to a
          PII-masked LangGraph.js investigation agent.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          {[
            { k: "Model Scoring p95", v: "8.82 ms", s: "50.78 ms p95 w/ SHAP" },
            { k: "Agent Escalation", v: "~4.8%", s: "HOLD tier only" },
            { k: "Synthetic PR-AUC", v: "0.992", s: "PaySim-core only: 0.465" },
            { k: "RAG (Held-Out Test)", v: "40 Qs", s: "20 dev / 20 test split" },
          ].map((stat) => (
            <div
              key={stat.k}
              className="rounded-xl bg-[#07101d]/80 border border-[#1a2c47] p-3.5"
            >
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{stat.k}</div>
              <div className="text-xl font-mono font-bold text-teal-300 mt-0.5">{stat.v}</div>
              <div className="text-[11px] text-slate-400">{stat.s}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 3-Tier Risk Routing */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-300" />
          3-Tier Risk Routing (How Decisions Are Made)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#0c1728]/90 border border-emerald-500/30 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Tier 1 · ALLOW
              </span>
              <span className="font-mono text-xs text-slate-300">score &lt; 0.55</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Clears instantaneously on the fast ML path with zero customer friction and zero LLM cost.
              No agent escalation or human review needed.
            </p>
          </div>
          <div className="bg-[#0c1728]/90 border border-amber-500/30 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Tier 2 · 30s NUDGE
              </span>
              <span className="font-mono text-xs text-slate-300">0.55 – 0.70</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Presents a bilingual Hindi &amp; English warning screen with a 30-second cooling-off
              timer and a one-click scam-dispute abort path before UPI PIN entry.
            </p>
          </div>
          <div className="bg-[#0c1728]/90 border border-rose-500/30 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-300">
                Tier 3 · INTERIM HOLD
              </span>
              <span className="font-mono text-xs text-slate-300">score ≥ 0.70</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Applies a reversible interim hold and triggers the PII-masked LangGraph.js agent
              (2-hop graph, hybrid RAG, case report), then pauses for mandatory human sign-off.
            </p>
          </div>
        </div>
      </section>

      {/* Complete Feature Catalog */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Lock className="w-4 h-4 text-teal-300" />
          All Features on This Site
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FEATURES.map(({ title, tag, Icon, description, howToUse, action }) => (
            <div
              key={title}
              className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-teal-400/10 border border-teal-400/30 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-teal-300" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white leading-tight">{title}</h4>
                    <div className="text-[10px] font-mono text-cyan-300 mt-0.5">{tag}</div>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{description}</p>

              <div className="bg-[#081220] border border-[#182940] rounded-xl px-3 py-2 text-[11px] text-slate-300">
                <span className="font-semibold text-white">How to use: </span>
                {howToUse}
              </div>

              <div className="mt-auto pt-1">
                <button
                  onClick={() => triggerAction(action)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:text-teal-200 cursor-pointer"
                >
                  {action.label}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 16 ML Features */}
      <section className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">16 Engineered ML Behavioral Signals</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {ML_FEATURES.map((feat) => {
            const [name, desc] = feat.split(" — ");
            return (
              <div
                key={name}
                className="bg-[#081220] border border-[#182940] rounded-lg px-3 py-2 flex flex-col gap-0.5"
              >
                <span className="font-mono text-[11px] font-semibold text-cyan-300">{name}</span>
                <span className="text-[11px] text-slate-400">{desc}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Regulatory & Privacy Mapping */}
      <section className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Regulatory &amp; Privacy Corpus (RAG Grounding)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {POLICIES.map((p) => (
            <div
              key={p.id}
              className="bg-[#081220] border border-[#182940] rounded-xl p-3.5 space-y-1"
            >
              <div className="font-mono text-[11px] font-bold text-teal-300">{p.id}</div>
              <div className="text-xs font-semibold text-white">{p.title}</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{p.rule}</p>
            </div>
          ))}
        </div>
      </section>

      {/* API Quick Reference */}
      <section className="bg-[#0c1728]/90 border border-[#1b2c46] rounded-2xl p-5 space-y-3 overflow-hidden">
        <h3 className="text-sm font-bold text-white">Backend API Endpoints Reference</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1b2c46] text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Method</th>
                <th className="py-2 pr-4">Endpoint</th>
                <th className="py-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#15243b]">
              {API_ROWS.map(([method, endpoint, desc]) => (
                <tr key={`${method}-${endpoint}`}>
                  <td className="py-2 pr-3">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                        method === "POST"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-teal-400/15 text-teal-300"
                      }`}
                    >
                      {method}
                    </span>
                  </td>
                  <td className="py-2 pr-4 font-mono text-[11px] text-cyan-300 whitespace-nowrap">
                    {endpoint}
                  </td>
                  <td className="py-2 text-slate-300">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Honest Demo Scope Note */}
      <section className="bg-[#081220] border border-amber-500/30 rounded-2xl p-5 flex gap-3 items-start">
        <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-slate-300 leading-relaxed">
          <h4 className="font-bold text-white">Demo Scope &amp; Production Notes</h4>
          <p>
            FinGuard is a placement/research prototype and is <strong>not connected to live bank
            accounts or NPCI UPI rails</strong>. It runs on PaySim-schema + synthetic UPI behavioral
            data with zero real customer PII. Local execution uses zero-Docker fallbacks
            (<code className="text-cyan-300">HistGradientBoosting</code>, hybrid BM25+TF-IDF, durable
            JSON store, in-memory TTL cache, grounded synthesizer). Full production adapters for
            PostgreSQL, Redis, Qdrant, XGBoost/LightGBM, exact TreeSHAP, and Claude API are wired via{" "}
            <code className="text-cyan-300">docker-compose.yml</code> and{" "}
            <code className="text-cyan-300">.env.example</code>.
          </p>
        </div>
      </section>
    </div>
  );
}
