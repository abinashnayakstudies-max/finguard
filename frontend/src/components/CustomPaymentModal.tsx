import { useEffect, useState } from "react";
import { ShieldCheck, X, Sparkles, ChevronDown, ChevronUp } from "lucide-react";
import { CustomPaymentInput } from "../api";

interface Props {
  onClose: () => void;
  onSubmit: (payload: CustomPaymentInput) => Promise<void>;
}

const PRESETS: Array<{ label: string; badge: string; values: CustomPaymentInput }> = [
  {
    label: "₹500 Coffee",
    badge: "Likely ALLOW",
    values: {
      amount: 500,
      senderAvgAmount30d: 1500,
      payeeName: "Third Wave Coffee",
      payeeVpa: "thirdwave@icici",
      hourOfDay: 14,
      isNewPayee: false,
      isCollectRequest: false,
      screenShareActive: false,
      simSwapRecent: false,
      payeeFanIn1h: 2,
      payeePassThroughRatio: 0.15,
      deviceAccountCount: 1,
      narration: "Evening coffee",
    },
  },
  {
    label: "₹9,800 Unfamiliar Collect",
    badge: "Likely NUDGE",
    values: {
      amount: 9800,
      senderAvgAmount30d: 2200,
      payeeName: "Refund Desk",
      payeeVpa: "refund.desk@okaxis",
      hourOfDay: 21,
      isNewPayee: true,
      isCollectRequest: true,
      screenShareActive: false,
      simSwapRecent: false,
      payeeFanIn1h: 5,
      payeePassThroughRatio: 0.45,
      deviceAccountCount: 2,
      narration: "Cashback collect request",
    },
  },
  {
    label: "₹35,000 Night SIM-Swap",
    badge: "Likely HOLD",
    values: {
      amount: 35000,
      senderAvgAmount30d: 1200,
      payeeName: "QuickCash Relay",
      payeeVpa: "quickcash.relay@ybl",
      hourOfDay: 2,
      isNewPayee: true,
      isCollectRequest: true,
      screenShareActive: true,
      simSwapRecent: true,
      payeeFanIn1h: 18,
      payeePassThroughRatio: 0.92,
      deviceAccountCount: 4,
      narration: "Urgent KYC verification transfer",
    },
  },
];

export function CustomPaymentModal({ onClose, onSubmit }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  const [form, setForm] = useState<CustomPaymentInput>({
    amount: 4500,
    senderAvgAmount30d: 1500,
    payeeName: "Sample Store",
    payeeVpa: "samplestore@ybl",
    hourOfDay: new Date().getHours(),
    isNewPayee: true,
    isCollectRequest: false,
    screenShareActive: false,
    simSwapRecent: false,
    payeeFanIn1h: 2,
    payeePassThroughRatio: 0.2,
    deviceAccountCount: 1,
    narration: "Custom UPI payment check",
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!Number.isFinite(form.amount) || form.amount <= 0) {
      setError("Please enter a payment amount greater than ₹0.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(form);
    } catch {
      setError("Could not score this payment. Make sure the backend server is running.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-payment-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#0b1526] border border-[#233a5b] rounded-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#1b2c46] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-300" />
            <div>
              <h3 id="custom-payment-title" className="text-sm font-bold text-white">
                Check a Custom UPI Payment
              </h3>
              <p className="text-[11px] text-slate-400">
                Runs your numbers through the live ML + SHAP + LangGraph.js pipeline
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Quick Presets */}
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1.5">
              Quick Presets
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  onClick={() => setForm(p.values)}
                  className="text-left px-3 py-2 rounded-xl bg-[#081220] hover:bg-[#102037] border border-[#1d314d] transition cursor-pointer"
                >
                  <div className="text-xs font-semibold text-white">{p.label}</div>
                  <div className="text-[10px] font-mono text-teal-300">{p.badge}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Core Payment Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Amount (₹)</span>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#060d18] border border-[#1f3454] text-sm font-mono text-white focus:outline-none focus:border-teal-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Your 30-Day Avg Payment (₹)</span>
              <input
                type="number"
                min={50}
                step="any"
                required
                value={form.senderAvgAmount30d}
                onChange={(e) => setForm({ ...form, senderAvgAmount30d: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#060d18] border border-[#1f3454] text-sm font-mono text-white focus:outline-none focus:border-teal-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Payee Name</span>
              <input
                value={form.payeeName}
                onChange={(e) => setForm({ ...form, payeeName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#060d18] border border-[#1f3454] text-xs text-white focus:outline-none focus:border-teal-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Payee UPI ID (VPA)</span>
              <input
                value={form.payeeVpa}
                onChange={(e) => setForm({ ...form, payeeVpa: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#060d18] border border-[#1f3454] text-xs font-mono text-white focus:outline-none focus:border-teal-400"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-300">Time of Day (IST)</span>
              <span className="font-mono text-teal-300">
                {String(form.hourOfDay).padStart(2, "0")}:00{" "}
                {form.hourOfDay <= 5 ? "(Anomalous night window)" : ""}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={23}
              value={form.hourOfDay}
              onChange={(e) => setForm({ ...form, hourOfDay: Number(e.target.value) })}
              className="w-full accent-teal-400"
            />
          </label>

          {/* Risk Context Toggles */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {[
              { key: "isNewPayee" as const, label: "First-time payee" },
              { key: "isCollectRequest" as const, label: "Inbound collect request" },
              { key: "screenShareActive" as const, label: "Screen-share active" },
              { key: "simSwapRecent" as const, label: "Recent SIM swap (<24h)" },
            ].map((item) => (
              <label
                key={item.key}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition ${
                  form[item.key]
                    ? "bg-teal-400/10 border-teal-400/40 text-white"
                    : "bg-[#081220] border-[#1b2c46] text-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={form[item.key]}
                  onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                  className="accent-teal-400"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          {/* Expandable Advanced Mule Signals */}
          <div className="border border-[#1b2c46] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full px-3.5 py-2.5 bg-[#081220] flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              <span>Advanced Mule-Network Signals (optional)</span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showAdvanced && (
              <div className="p-3.5 grid grid-cols-3 gap-2.5 bg-[#060d18]">
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">Payee Fan-In (1h)</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.payeeFanIn1h}
                    onChange={(e) => setForm({ ...form, payeeFanIn1h: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c1728] border border-[#1f3454] text-xs font-mono text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">Pass-Through (0–1)</span>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={form.payeePassThroughRatio}
                    onChange={(e) =>
                      setForm({ ...form, payeePassThroughRatio: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c1728] border border-[#1f3454] text-xs font-mono text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-slate-400">Shared Devices</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.deviceAccountCount}
                    onChange={(e) =>
                      setForm({ ...form, deviceAccountCount: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#0c1728] border border-[#1f3454] text-xs font-mono text-white"
                  />
                </label>
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#06101b] text-xs font-bold transition shadow-lg shadow-teal-500/20 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {submitting ? "Scoring..." : "Check Risk & Investigate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
