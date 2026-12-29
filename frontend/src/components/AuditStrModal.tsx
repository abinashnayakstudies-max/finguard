import { useEffect } from "react";
import { Download, X, ShieldCheck } from "lucide-react";
import { AuditEntry } from "../types";

interface Props {
  title: string;
  mode: "str" | "audit";
  strPayload?: Record<string, unknown> | null;
  auditLogs?: AuditEntry[];
  onClose: () => void;
}

export function AuditStrModal({ title, mode, strPayload, auditLogs = [], onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const downloadJson = () => {
    const content = JSON.stringify(mode === "str" ? strPayload : auditLogs, null, 2);
    const blob = new Blob([content], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = mode === "str" ? "finguard-fiu-ind-str.json" : "finguard-audit-trail.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-str-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[85vh] bg-[#0b1526] border border-[#233a5b] rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#1b2c46] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-300" />
            <h3 id="audit-str-modal-title" className="text-sm font-bold text-white">
              {title}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={downloadJson}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#06101b] text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download JSON
            </button>
            <button
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {mode === "str" ? (
            <pre className="text-[11px] font-mono text-teal-100 bg-[#060d18] border border-[#1a2b44] rounded-xl p-4 whitespace-pre-wrap overflow-x-auto leading-relaxed">
              {JSON.stringify(strPayload, null, 2)}
            </pre>
          ) : (
            <div className="space-y-2">
              {auditLogs.map((a) => (
                <div
                  key={a.auditId}
                  className="bg-[#07101d] border border-[#192a43] rounded-xl p-3 text-xs flex flex-col gap-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-teal-300">{a.action}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                        {a.actor}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">{a.caseId}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {new Date(a.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-slate-300">{a.details}</div>
                  {a.citedCirculars.length > 0 && (
                    <div className="text-[10px] font-mono text-cyan-300">
                      Citations: {a.citedCirculars.join(" · ")}
                    </div>
                  )}
                </div>
              ))}
              {auditLogs.length === 0 && (
                <div className="text-center text-xs text-slate-500 py-8">No audit logs recorded yet.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
