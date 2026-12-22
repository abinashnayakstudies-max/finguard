import { LogOut, Server, ShieldCheck, UserCircle2 } from "lucide-react";
import { AuthUser } from "../types";

interface Props {
  user: AuthUser;
  mlOnline: boolean;
  llmMode: string;
  onLogout: () => void;
}

export function SettingsView({ user, mlOnline, llmMode, onLogout }: Props) {
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <h2 className="text-xl font-bold text-white">Settings &amp; Account</h2>

      {/* User Profile */}
      <div className="rounded-2xl bg-[#0b1628] border border-[#1b2c46] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-blue-600 flex items-center justify-center text-white font-bold text-lg">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="text-base font-bold text-white">{user.name}</div>
              <div className="text-xs font-mono text-slate-400">{user.email}</div>
              <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                <UserCircle2 className="w-3 h-3" />
                {user.role.replace("_", " ")}
              </span>
            </div>
          </div>

          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* System Configuration Summary */}
      <div className="rounded-2xl bg-[#0b1628] border border-[#1b2c46] p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Server className="w-4 h-4 text-teal-300" />
          <span>Active Runtime Modes</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { k: "ML Scoring Engine", v: mlOnline ? "FastAPI Microservice (:8000)" : "Heuristic Fallback (hand-weighted formula)" },
            { k: "Case Narrative LLM", v: llmMode === "claude_api" ? "Claude API (PII-masked)" : "Grounded Local Synthesizer" },
            { k: "Allow / Nudge Threshold", v: "0.55 (val-tuned; 30s warning)" },
            { k: "Hold / Agent Threshold", v: "0.70 (val-tuned; HITL gate)" },
          ].map((row) => (
            <div
              key={row.k}
              className="rounded-xl bg-[#07101e] border border-[#182942] px-3.5 py-2.5"
            >
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{row.k}</div>
              <div className="text-slate-100 font-mono font-semibold mt-0.5">{row.v}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-[#081220] border border-teal-500/25 p-5 flex gap-3 items-start text-xs text-slate-300">
        <ShieldCheck className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Authentication uses Node&apos;s <code className="text-cyan-300">crypto.scryptSync</code> salted
          password hashing and HMAC-SHA256 signed session tokens. Your signed-in name and role are
          automatically recorded in the immutable audit trail whenever you approve freezes or release
          alerts.
        </p>
      </div>
    </div>
  );
}
