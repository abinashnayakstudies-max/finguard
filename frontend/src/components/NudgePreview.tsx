import { useEffect, useState } from "react";
import { AlertTriangle, Languages, ShieldAlert, CheckCircle2 } from "lucide-react";
import { InvestigationCase } from "../types";

interface Props {
  caseItem: InvestigationCase;
  onDispute: (reason: string) => Promise<void>;
}

export function NudgePreview({ caseItem, onDispute }: Props) {
  const { bilingualNudge, event } = caseItem;
  const [countdown, setCountdown] = useState(bilingualNudge.cooldownSeconds);
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [disputing, setDisputing] = useState(false);
  const [proceeded, setProceeded] = useState(false);

  useEffect(() => {
    setCountdown(bilingualNudge.cooldownSeconds);
    setProceeded(false);
    const id = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [caseItem.caseId, bilingualNudge.cooldownSeconds]);

  const handleDispute = async () => {
    setDisputing(true);
    try {
      await onDispute("Customer aborted UPI payment & reported suspected scam collect request");
    } finally {
      setDisputing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Realistic Mobile UPI Warning Frame */}
      <div className="mx-auto w-full max-w-[340px] rounded-[2rem] border-4 border-slate-700 bg-[#050b14] p-4 shadow-2xl shadow-black/60">
        <div className="w-20 h-1 bg-slate-700 rounded-full mx-auto mb-4" />

        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
            FinGuard UPI Shield
          </span>
          <button
            onClick={() => setLang((l) => (l === "en" ? "hi" : "en"))}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-200 border border-slate-600 cursor-pointer"
          >
            <Languages className="w-3 h-3 text-teal-300" />
            {lang === "en" ? "हिन्दी में देखें" : "View in English"}
          </button>
        </div>

        <div className="rounded-2xl bg-[#1a1315] border border-amber-500/40 p-4 space-y-3" lang={lang}>
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <h4 className="text-sm font-bold text-white leading-snug">
              {lang === "en" ? bilingualNudge.englishTitle : bilingualNudge.hindiTitle}
            </h4>
          </div>

          <p className="text-xs text-slate-200 leading-relaxed">
            {lang === "en" ? bilingualNudge.englishBody : bilingualNudge.hindiBody}
          </p>

          <div className="rounded-xl bg-[#0b1322] border border-[#22344d] p-2.5 text-[11px] flex justify-between">
            <span className="text-slate-400">Amount</span>
            <span className="font-mono font-bold text-white">
              ₹{event.amount.toLocaleString("en-IN")}
            </span>
          </div>

          <div className="text-center py-1">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 mb-0.5">
              {lang === "en" ? "Cooling-Off Timer" : "सुरक्षा टाइमर"}
            </div>
            <div className="text-2xl font-mono font-bold text-amber-300">{countdown}s</div>
          </div>

          <div className="space-y-2 pt-1">
            <button
              onClick={handleDispute}
              disabled={disputing || caseItem.status === "DISPUTED_BY_USER"}
              className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
            >
              {caseItem.status === "DISPUTED_BY_USER"
                ? lang === "en"
                  ? "✓ Payment Cancelled & Dispute Logged"
                  : "✓ भुगतान रद्द व शिकायत दर्ज"
                : lang === "en"
                ? "Cancel & Report Scam (Zero Liability)"
                : "रद्द करें और धोखाधड़ी रिपोर्ट करें"}
            </button>

            <button
              type="button"
              onClick={() => setProceeded(true)}
              disabled={countdown > 0 || caseItem.status === "DISPUTED_BY_USER" || proceeded}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {caseItem.status === "DISPUTED_BY_USER"
                ? lang === "en"
                  ? "Payment Cancelled"
                  : "भुगतान रद्द कर दिया गया"
                : proceeded
                ? lang === "en"
                  ? "Preview: User Acknowledged Warning"
                  : "पूर्वावलोकन: उपयोगकर्ता ने चेतावनी स्वीकार की"
                : countdown > 0
                ? lang === "en"
                  ? `Wait ${countdown}s before proceeding`
                  : `आगे बढ़ने से पहले ${countdown}s रुकें`
                : lang === "en"
                ? "I Know This Payee — Proceed"
                : "मैं इस प्राप्तकर्ता को जानता हूँ"}
            </button>
          </div>
        </div>
      </div>

      {/* Compliance Explanation & Dispute Loop */}
      <div className="space-y-3">
        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldAlert className="w-4 h-4 text-teal-300" />
            <span>Why this bilingual nudge triggered</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
            {bilingualNudge.riskReasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4 space-y-2 text-xs text-slate-300">
          <div className="font-semibold text-white">FIU-IND Tipping-Off Safeguard</div>
          <p className="leading-relaxed">
            Per <span className="font-mono text-cyan-300">FIU-IND/PMLA/STR-UPI-2024 §4.4</span>,
            customer-facing nudges never reveal internal mule scores or mention Suspicious
            Transaction Reports (STR). They provide neutral scam-prevention guidance in Hindi and
            English.
          </p>
        </div>

        <div className="bg-[#081220] border border-[#1b2c46] rounded-xl p-4 space-y-2 text-xs text-slate-300">
          <div className="font-semibold text-white flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            RBI Zero-Liability Dispute Loop
          </div>
          <p className="leading-relaxed">
            Clicking <span className="text-white font-medium">Cancel &amp; Report Scam</span>{" "}
            immediately logs a timestamped customer dispute linked to{" "}
            <span className="font-mono text-cyan-300">RBI/2020-21/74 Clause 6.3</span> (3-working-day
            zero-liability window) and escalates the case to the analyst queue.
          </p>
          {caseItem.dispute && (
            <div className="mt-2 rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5 text-amber-200 font-mono text-[11px]">
              Dispute recorded at {new Date(caseItem.dispute.reportedAt).toLocaleTimeString()} —{" "}
              {caseItem.dispute.reason}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
