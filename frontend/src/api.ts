import { AuditEntry, AuthUser, InvestigationCase, MetricsResponse, PolicyCitation, ScenarioType, UserRole } from "./types";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";

function url(path: string) {
  return `${API_BASE}${path}`;
}

export async function loginUser(email: string, password: string): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch(url("/api/auth/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Sign in failed");
  return data;
}

export async function sendEmailOtp(email: string): Promise<{
  sent: boolean;
  expiresInSec: number;
  deliveryMode: "email_provider" | "demo_preview";
  demoOtp?: string;
}> {
  const res = await fetch(url("/api/auth/otp/send"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to send OTP");
  return data;
}

export async function verifyEmailOtp(email: string, otp: string): Promise<{
  verified: boolean;
  verificationToken: string;
  email: string;
}> {
  const res = await fetch(url("/api/auth/otp/verify"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Invalid OTP code");
  return data;
}

export async function registerUser(
  name: string,
  email: string,
  password: string,
  role: UserRole,
  verificationToken?: string
): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch(url("/api/auth/register"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password, role, verificationToken }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Registration failed");
  return data;
}

export async function fetchCurrentUser(token: string): Promise<AuthUser | null> {
  try {
    const res = await fetch(url("/api/auth/me"), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.user as AuthUser;
  } catch {
    return null;
  }
}

export async function fetchHealth() {
  const res = await fetch(url("/api/health"));
  return res.json();
}

export async function fetchCases(): Promise<{ cases: InvestigationCase[]; simulatorRunning: boolean }> {
  const res = await fetch(url("/api/cases"));
  if (!res.ok) throw new Error("Failed to load cases");
  return res.json();
}

export interface CustomPaymentInput {
  amount: number;
  senderAvgAmount30d: number;
  senderVpa?: string;
  payeeName: string;
  payeeVpa: string;
  hourOfDay: number;
  isNewPayee: boolean;
  isCollectRequest: boolean;
  screenShareActive: boolean;
  simSwapRecent: boolean;
  payeeFanIn1h: number;
  payeePassThroughRatio: number;
  deviceAccountCount: number;
  narration?: string;
}

export async function checkCustomPayment(payload: CustomPaymentInput): Promise<InvestigationCase> {
  const res = await fetch(url("/api/check"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to score custom payment");
  const data = await res.json();
  return data.caseItem as InvestigationCase;
}

export async function triggerSimulation(scenario?: ScenarioType): Promise<InvestigationCase> {
  const res = await fetch(url("/api/simulate/trigger"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scenario }),
  });
  if (!res.ok) throw new Error("Failed to trigger simulation");
  const data = await res.json();
  return data.caseItem as InvestigationCase;
}

export async function toggleSimulator(running?: boolean): Promise<boolean> {
  const res = await fetch(url("/api/simulate/toggle"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(typeof running === "boolean" ? { running } : {}),
  });
  const data = await res.json();
  return Boolean(data.simulatorRunning);
}

export async function submitDecision(
  caseId: string,
  decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE",
  approvedBy: string,
  notes: string
): Promise<InvestigationCase> {
  const res = await fetch(url(`/api/cases/${caseId}/decision`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision, approvedBy, notes }),
  });
  if (!res.ok) throw new Error("Failed to submit decision");
  const data = await res.json();
  return data.caseItem as InvestigationCase;
}

export async function submitDispute(caseId: string, reason: string): Promise<InvestigationCase> {
  const res = await fetch(url(`/api/cases/${caseId}/dispute`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw new Error("Failed to submit dispute");
  const data = await res.json();
  return data.caseItem as InvestigationCase;
}

export async function fetchStrExport(caseId: string) {
  const res = await fetch(url(`/api/cases/${caseId}/str`));
  if (!res.ok) throw new Error("Failed to export STR");
  return res.json();
}

export async function fetchAudit(): Promise<AuditEntry[]> {
  const res = await fetch(url("/api/audit"));
  const data = await res.json();
  return data.logs as AuditEntry[];
}

export async function fetchMetrics(): Promise<MetricsResponse> {
  const res = await fetch(url("/api/metrics"));
  if (!res.ok) throw new Error("Failed to load metrics");
  return res.json();
}

export function getFeedbackExportUrl(): string {
  return url("/api/feedback/export");
}

export async function askPolicyChat(question: string): Promise<{
  question: string;
  answer: string;
  source: string;
  ragBackend: string;
  faithfulness: number;
  citations: PolicyCitation[];
}> {
  const res = await fetch(url("/api/policy/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) throw new Error("Policy chat request failed");
  return res.json();
}

export function openCaseStream(onEvent: (type: string, data: unknown) => void): EventSource {
  const es = new EventSource(url("/api/stream"));
  es.addEventListener("case", (e) => onEvent("case", JSON.parse((e as MessageEvent).data)));
  es.addEventListener("case_updated", (e) =>
    onEvent("case_updated", JSON.parse((e as MessageEvent).data))
  );
  es.addEventListener("simulator", (e) =>
    onEvent("simulator", JSON.parse((e as MessageEvent).data))
  );
  return es;
}
