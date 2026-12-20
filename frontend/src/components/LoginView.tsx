import { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2, MailCheck, ShieldCheck, UserCheck } from "lucide-react";
import { fetchHealth, loginUser, registerUser, sendEmailOtp, verifyEmailOtp } from "../api";
import { AuthUser, UserRole } from "../types";

interface Props {
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export function LoginView({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("FRAUD_ANALYST");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "ready" | "sleeping">("checking");
  const [error, setError] = useState<string | null>(null);

  // Ping /api/health on first screen so visitors immediately see Render free-tier cold start status
  useEffect(() => {
    let active = true;
    const slowTimer = setTimeout(() => {
      if (active) setBackendStatus("sleeping");
    }, 2500);
    fetchHealth()
      .then((h) => {
        if (!active) return;
        clearTimeout(slowTimer);
        setBackendStatus(h?.status === "ok" ? "ready" : "sleeping");
      })
      .catch(() => {
        if (active) setBackendStatus("sleeping");
      });
    return () => {
      active = false;
      clearTimeout(slowTimer);
    };
  }, []);

  // 2-step Gmail / Email OTP verification state for Create account
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [deliveryMode, setDeliveryMode] = useState<"email_provider" | "demo_preview" | null>(null);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  // Show a calm wake-up note if free-tier backend takes >3.5s to respond
  useEffect(() => {
    if (!loading && !otpSending) {
      setWakingServer(false);
      return;
    }
    const timer = setTimeout(() => setWakingServer(true), 3500);
    return () => clearTimeout(timer);
  }, [loading, otpSending]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const resetOtpState = () => {
    setOtpSent(false);
    setOtpCode("");
    setDemoOtp(null);
    setDeliveryMode(null);
    setVerificationToken(null);
    setResendCooldown(0);
  };

  const handleSendOtp = async () => {
    setError(null);
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid Gmail or email address first.");
      return;
    }
    setOtpSending(true);
    try {
      const res = await sendEmailOtp(email.trim());
      setOtpSent(true);
      setDeliveryMode(res.deliveryMode);
      setDemoOtp(res.demoOtp ?? null);
      setResendCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send OTP.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError("Please enter the 6-digit OTP code.");
      return;
    }
    setOtpVerifying(true);
    try {
      const res = await verifyEmailOtp(email.trim(), otpCode.trim());
      setVerificationToken(res.verificationToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "register" && !verificationToken) {
      setError("Please verify your Gmail/email with OTP before creating your account.");
      return;
    }
    setLoading(true);
    try {
      const res =
        mode === "login"
          ? await loginUser(email, password)
          : await registerUser(name, email, password, role, verificationToken ?? undefined);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  const quickDemoLogin = async (demoEmail: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await loginUser(demoEmail, "Demo@1234");
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-8 bg-[#050b16] relative overflow-hidden">
      {/* Subtle outer atmospheric glow */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_25%,rgba(20,184,166,0.16),transparent_42%),radial-gradient(circle_at_80%_65%,rgba(37,99,235,0.22),transparent_46%)]" />

      <div className="relative z-10 w-full max-w-[960px] rounded-[28px] overflow-hidden border border-[#23385b]/80 shadow-[0_30px_90px_rgba(0,0,0,0.65)] grid grid-cols-1 md:grid-cols-12 bg-[#071122]">
        {/* Left Auth Form Panel */}
        <div className="md:col-span-6 p-8 sm:p-11 flex flex-col justify-center bg-[radial-gradient(circle_at_30%_0%,rgba(20,184,166,0.20),transparent_52%),radial-gradient(circle_at_70%_100%,rgba(37,99,235,0.24),transparent_55%),#060f1f]">
          {/* Brand */}
          <div className="flex items-center gap-2.5 mb-7">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-300 via-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <ShieldCheck className="w-5 h-5 text-[#04101d]" />
            </div>
            <div>
              <div className="text-base font-extrabold text-white tracking-tight leading-none">
                FinGuard
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 tracking-wide">
                Secure. Analyze. Protect.
              </div>
            </div>
          </div>

          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            {mode === "login" ? "Sign in" : "Create account"}
          </h1>
          <div className="mt-2 mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <p>
              {mode === "login" ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === "login" ? "register" : "login"));
                  setError(null);
                  resetOtpState();
                }}
                className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2 font-medium cursor-pointer"
              >
                {mode === "login" ? "Create now" : "Sign in"}
              </button>
            </p>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                backendStatus === "ready"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : backendStatus === "sleeping"
                  ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                  : "bg-slate-800 text-slate-300 border-slate-700"
              }`}
            >
              {backendStatus === "ready" ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Backend ready
                </>
              ) : (
                <>
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  {backendStatus === "sleeping" ? "Waking server (~30s)..." : "Connecting..."}
                </>
              )}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-200 flex items-center justify-between">
                <span>{mode === "register" ? "Gmail / Email" : "Email"}</span>
                {mode === "register" && verificationToken && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </span>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  disabled={mode === "register" && Boolean(verificationToken)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (mode === "register" && otpSent) resetOtpState();
                  }}
                  placeholder={mode === "register" ? "you@gmail.com" : "analyst@finguard.ai"}
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 disabled:bg-slate-200 disabled:text-slate-600"
                />
                {mode === "register" && !verificationToken && (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={otpSending || resendCooldown > 0}
                    className="px-3 py-2.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {otpSending
                      ? "Sending..."
                      : resendCooldown > 0
                      ? `Resend (${resendCooldown}s)`
                      : otpSent
                      ? "Resend OTP"
                      : "Send OTP"}
                  </button>
                )}
              </div>
            </label>

            {/* Step 1b: OTP Code Verification */}
            {mode === "register" && otpSent && !verificationToken && (
              <div className="rounded-xl bg-[#0b1c36] border border-cyan-500/35 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-cyan-100">
                  <MailCheck className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                  <div>
                    {deliveryMode === "email_provider" ? (
                      <span>We sent a 6-digit OTP to your inbox. Enter it below.</span>
                    ) : (
                      <span>
                        Demo OTP preview:{" "}
                        <strong className="font-mono text-white tracking-widest bg-cyan-500/20 px-1.5 py-0.5 rounded">
                          {demoOtp}
                        </strong>
                        <span className="block text-[10px] text-slate-400 mt-0.5">
                          Set SMTP_USER &amp; SMTP_PASS (Gmail App Password) on Render to email real inboxes.
                        </span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter 6-digit OTP"
                    className="flex-1 px-3 py-2 rounded-lg bg-white text-slate-900 font-mono tracking-widest text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={otpVerifying || otpCode.length !== 6}
                    className="px-3.5 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#05101d] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {otpVerifying ? "Checking..." : "Verify OTP"}
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Account details (shown immediately for Sign in, or after OTP verified for Register) */}
            {(mode === "login" || verificationToken) && (
              <>
                {mode === "register" && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-200">Full Name</span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Abinash Nayak"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                  </label>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-200">Password</span>
                  <div className="relative">
                    <input
                      type={showPw ? "text" : "password"}
                      required
                      minLength={mode === "register" ? 6 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "register" ? "Min 6 characters" : "••••••••"}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    />
                    <button
                      type="button"
                      aria-label={showPw ? "Hide password" : "Show password"}
                      onClick={() => setShowPw((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {mode === "register" && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-200">Role</span>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0d1c34] border border-[#2a426a] text-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400"
                    >
                      <option value="FRAUD_ANALYST">Fraud Analyst (Investigate &amp; Triage)</option>
                      <option value="PRINCIPAL_OFFICER">Principal Officer (Approve Freeze &amp; STR)</option>
                    </select>
                  </label>
                )}
              </>
            )}

            {wakingServer && !error && (
              <div className="text-xs text-cyan-200 bg-cyan-500/15 border border-cyan-400/35 rounded-lg px-3 py-2">
                Waking up cloud backend (free tier takes ~30–45s after idle)...
              </div>
            )}

            {error && (
              <div className="text-xs text-rose-200 bg-rose-500/20 border border-rose-400/40 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            {(mode === "login" || verificationToken) && (
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold shadow-lg shadow-blue-600/35 transition cursor-pointer disabled:opacity-60"
              >
                {loading ? "Signing in..." : mode === "login" ? "Sign in" : "Create account"}
              </button>
            )}
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <div className="h-px flex-1 bg-slate-700/70" />
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              Quick Demo Access
            </span>
            <div className="h-px flex-1 bg-slate-700/70" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => quickDemoLogin("analyst@finguard.ai")}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-600/80 hover:border-cyan-400/70 bg-white/5 hover:bg-white/10 text-slate-100 text-xs font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-teal-300" />
              <span>Continue as Fraud Analyst (Abinash)</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => quickDemoLogin("officer@finguard.ai")}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-600/80 hover:border-blue-400/70 bg-white/5 hover:bg-white/10 text-slate-100 text-xs font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              <span>Continue as Principal Officer (Meera)</span>
            </button>
          </div>
          <p className="text-[10px] text-slate-400 text-center mt-3 font-mono">
            Demo password: <span className="text-slate-200">Demo@1234</span> · Local scrypt-hashed auth
          </p>
        </div>

        {/* Right Cyber Shield Visual Panel */}
        <div className="hidden md:flex md:col-span-6 relative items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_45%,rgba(14,165,233,0.28),rgba(2,6,23,0.96)_68%)] border-l border-[#1a2e4d]">
          <svg
            viewBox="0 0 520 560"
            className="w-full h-full object-cover select-none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="shieldGlow" cx="50%" cy="42%" r="50%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#2563eb" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="shieldFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#67e8f9" />
                <stop offset="48%" stopColor="#06b6d4" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
              <linearGradient id="waveLine" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#14b8a6" stopOpacity="0" />
                <stop offset="40%" stopColor="#22d3ee" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Ambient glow behind shield */}
            <circle cx="260" cy="245" r="195" fill="url(#shieldGlow)" opacity="0.38" />

            {/* Concentric particle rings */}
            {[115, 150, 188, 228, 270].map((r, idx) => (
              <circle
                key={r}
                cx="260"
                cy="255"
                r={r}
                fill="none"
                stroke="#38bdf8"
                strokeOpacity={0.22 - idx * 0.03}
                strokeWidth="1.2"
                strokeDasharray={idx % 2 === 0 ? "2 9" : "1 12"}
              />
            ))}

            {/* Sweeping energy waves */}
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={`M -20 ${410 + i * 24} Q 150 ${280 - i * 16}, 260 ${360 + i * 14} T 540 ${250 + i * 28}`}
                fill="none"
                stroke="url(#waveLine)"
                strokeWidth={1.6}
                strokeDasharray="3 6"
              />
            ))}

            {/* Circuit lines radiating */}
            {[
              "M260 110 L260 50",
              "M165 180 L95 145",
              "M355 180 L425 145",
              "M165 305 L90 345",
              "M355 305 L430 345",
            ].map((d) => (
              <path key={d} d={d} stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="1.5" />
            ))}

            {/* Main glowing cyber shield */}
            <g transform="translate(260, 240)">
              <path
                d="M0 -105 L82 -72 C82 14, 52 72, 0 112 C-52 72, -82 14, -82 -72 Z"
                fill="url(#shieldFill)"
                stroke="#a5f3fc"
                strokeWidth="2.5"
              />
              {/* Inner circuit contour */}
              <path
                d="M0 -84 L64 -58 C64 8, 40 54, 0 86 C-40 54, -64 8, -64 -58 Z"
                fill="none"
                stroke="#e0f2fe"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
              {/* Keyhole */}
              <circle cx="0" cy="-14" r="22" fill="#041224" />
              <path d="M-12 2 L12 2 L18 52 L-18 52 Z" fill="#041224" />
            </g>

            {/* Caption */}
            <text
              x="260"
              y="476"
              textAnchor="middle"
              className="fill-white text-[18px] font-bold"
            >
              Explainable UPI Fraud Defense
            </text>
            <text
              x="260"
              y="502"
              textAnchor="middle"
              className="fill-cyan-200/80 text-[12px]"
            >
              ~7.5 ms Model Scoring · PII-Masked Agent · Human Approval Gate
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
