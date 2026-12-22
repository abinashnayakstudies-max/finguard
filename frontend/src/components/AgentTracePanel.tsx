import { useState } from "react";
import { CheckCircle2, Lock, ShieldAlert, UserCheck, XCircle, EyeOff } from "lucide-react";
import { InvestigationCase, UserRole } from "../types";

interface Props {
  caseItem: InvestigationCase;
  currentUserRole?: UserRole;
  currentUserLabel?: string;
  onDecide: (
    decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE",
    notes: string
  ) => Promise<void>;
  onExportStr: () => void;
}

export function AgentTracePanel({ caseItem, currentUserRole, currentUserLabel, onDecide, onExportStr }: Props) {
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOfficer = currentUserRole === "PRINCIPAL_OFFICER";

  const handleDecision = async (decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE") => {
    setError(null);
    setSaving(true);
    try {
      await onDecide(decision, notes.trim());
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record decision.");
    } finally {
      setSaving(false);
    }
  };

  const canDecide =
    caseItem.status === "AWAITING_APPROVAL" || caseItem.status === "DISPUTED_BY_USER";

  return (
    <div className="space-y-4">
      {/* Human-in-the-Loop Mandatory Approval Gate */}
      <div
        className={`rounded-2xl p-4 border ${
          canDecide
            ? "bg-teal-400/10 border-teal-400/40"
            : "bg-[#081220] border-[#1b2c46]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-teal-300" />
            <h3 className="text-sm font-semibold text-white">
              Mandatory Human-in-the-Loop Approval Gate
            </h3>
          </div>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
            RBI/DOS/2024-25/118 · Clause 4.3
          </span>
        </div>

        <p className="text-xs text-slate-300 mb-3">
          FinGuard's LangGraph.js agent can apply only reversible interim holds. It can{" "}
          <span className="text-white font-semibold">never permanently freeze</span> an account or
          submit an FIU-IND STR without explicit human sign-off below.
        </p>

        {canDecide ? (
          <div className="space-y-2.5">
            <div className="text-[11px] font-mono text-slate-400">
              Signed-in actor (verified server-side):{" "}
              <span className="text-slate-200">{currentUserLabel || "Authenticated User"}</span>
            </div>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional audit justification note..."
              className="w-full px-3 py-2 rounded-lg bg-[#060d18] border border-[#1f3454] text-xs text-white focus:outline-none focus:border-teal-400"
            />
            {error && (
              <div className="text-xs text-red-200 bg-red-500/15 border border-red-500/35 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <div className="flex flex-wrap gap-2 items-center">
              <button
                disabled={saving || !isOfficer}
                title={isOfficer ? "Approve debit freeze & queue STR" : "Requires PRINCIPAL_OFFICER role"}
                onClick={() => handleDecision("APPROVE_FREEZE_STR")}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ShieldAlert className="w-4 h-4" />
                Approve Debit Freeze + Queue STR
              </button>
              <button
                disabled={saving}
                onClick={() => handleDecision("RELEASE_FALSE_POSITIVE")}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 transition cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                Release as False Positive
              </button>
              {!isOfficer && (
                <span className="text-[11px] text-amber-300">
                  Freeze approval requires <span className="font-mono">PRINCIPAL_OFFICER</span> role.
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0c1728] border border-[#1b2c46] rounded-xl px-3.5 py-2.5 text-xs">
            <div className="text-slate-300">
              {caseItem.humanApproval?.decision ? (
                <>
                  Decision:{" "}
                  <span className="font-semibold text-white">
                    {caseItem.humanApproval.decision.replace(/_/g, " ")}
                  </span>{" "}
                  by <span className="text-teal-300">{caseItem.humanApproval.approvedBy}</span>
                </>
              ) : (
                "No human approval required for Tier-1/2 real-time scoring."
              )}
            </div>
            <button
              onClick={onExportStr}
              className="px-3 py-1.5 rounded-lg bg-teal-400/15 hover:bg-teal-400/25 border border-teal-400/40 text-teal-200 font-semibold text-xs cursor-pointer"
            >
              Export FIU-IND STR
            </button>
          </div>
        )}
      </div>

      {/* PII Redaction Gateway Diff */}
      {caseItem.piiRedaction && (
        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-cyan-300" />
              <h3 className="text-sm font-semibold text-white">
                DPDP Act 2023 PII Redaction Gateway
              </h3>
            </div>
            <span className="text-[11px] font-mono text-teal-300">
              {caseItem.piiRedaction.tokenCount} identifiers masked ·{" "}
              {caseItem.piiRedaction.categoriesMasked.join(", ")}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
            <div className="rounded-xl bg-[#160f16] border border-rose-500/30 p-3">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-rose-300 mb-1.5">
                Vault-Only Raw Input (Never Sent to LLM)
              </div>
              <pre className="whitespace-pre-wrap text-slate-300 leading-relaxed">
                {`Sender: ${caseItem.event.senderName} (${caseItem.event.senderVpa})\nPhone: ${caseItem.event.senderPhone}\nAcct: ${caseItem.event.senderAccount} | Aadhaar: ${caseItem.event.senderAadhaar}\nPAN: ${caseItem.event.senderPan}`}
              </pre>
            </div>
            <div className="rounded-xl bg-[#07191d] border border-teal-500/30 p-3">
              <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-teal-300 mb-1.5">
                Redacted Prompt Sent to Agent / Claude API
              </div>
              <pre className="whitespace-pre-wrap text-teal-100 leading-relaxed">
                {caseItem.piiRedaction.maskedText}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* LangGraph.js Execution Trace */}
      <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-teal-300" />
            <h3 className="text-sm font-semibold text-white">LangGraph.js Agent Trace</h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            total agent time: {caseItem.agentLatencyMs} ms · source: {caseItem.llmSource}
          </span>
        </div>

        <div className="space-y-2.5">
          {caseItem.agentTrace.map((t, idx) => (
            <div
              key={`${t.node}-${idx}`}
              className="flex gap-3 items-start rounded-xl bg-[#0c1728] border border-[#192b44] p-3"
            >
              <div className="mt-0.5">
                {t.status === "waiting_human" ? (
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-teal-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-white">
                    {t.step}. {t.node}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {t.durationMs} ms · {t.status}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{t.summary}</p>
                {t.toolOutputPreview && (
                  <div className="mt-1.5 text-[11px] font-mono text-cyan-200/90 bg-[#060d18] rounded px-2 py-1 border border-[#182940] truncate">
                    {t.toolOutputPreview}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
