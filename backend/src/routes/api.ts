import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { store } from "../services/store";
import { cache } from "../services/cache";
import { fetchMlHealth, scoreTransaction } from "../services/mlClient";
import { runCascadedInvestigation } from "../services/agent";
import { generateUpiEvent } from "../services/simulator";
import { buildFiuIndStrPayload } from "../services/strExporter";
import { queryPolicyRag } from "../services/ragService";
import { generatePolicyChatAnswer } from "../services/llmService";
import { config } from "../config";
import { authService } from "../services/auth";
import { otpService } from "../services/otp";
import { feedbackService } from "../services/feedback";
import { redactPii } from "../services/pii";
import { asyncHandler, createRateLimiter } from "../middleware/hardening";
import { AuthenticatedRequest, requireAuth, requireRole } from "../middleware/auth";
import { InvestigationCase, ScenarioType, UpiEvent } from "../types";

export const apiRouter = Router();

const authLimiter = createRateLimiter({ windowMs: 60_000, max: 20, name: "auth" });
const checkLimiter = createRateLimiter({ windowMs: 60_000, max: 60, name: "check" });
const simLimiter = createRateLimiter({ windowMs: 60_000, max: 30, name: "sim" });
const chatLimiter = createRateLimiter({ windowMs: 60_000, max: 30, name: "chat" });

const MAX_SSE_CLIENTS = 100;
const sseClients = new Set<Response>();

function maskTail(val: string, keep = 4): string {
  const cleaned = val.trim();
  if (cleaned.length <= keep) return "XXXX";
  return `${"X".repeat(Math.min(8, cleaned.length - keep))}${cleaned.slice(-keep)}`;
}

/**
 * Strips the reverse pseudonym `tokenMap` / `originalPreview` and masks raw
 * government/banking identifiers before returning a case over HTTP or SSE.
 */
function sanitizeCaseForClient(item: InvestigationCase): InvestigationCase {
  const maskedEvent: UpiEvent = {
    ...item.event,
    senderPhone: maskTail(item.event.senderPhone, 2),
    senderAccount: maskTail(item.event.senderAccount, 4),
    senderAadhaar: `XXXX XXXX ${item.event.senderAadhaar.replace(/\D/g, "").slice(-4) || "XXXX"}`,
    senderPan: maskTail(item.event.senderPan, 2),
  };
  return {
    ...item,
    event: maskedEvent,
    piiRedaction: item.piiRedaction
      ? {
          ...item.piiRedaction,
          originalPreview: "[redacted-vault-only]",
          tokenMap: {},
        }
      : undefined,
  };
}

function broadcast(event: string, payload: unknown) {
  const safePayload =
    (event === "case" || event === "case_updated") && payload && typeof payload === "object"
      ? sanitizeCaseForClient(payload as InvestigationCase)
      : payload;
  const data = `event: ${event}\ndata: ${JSON.stringify(safePayload)}\n\n`;
  for (const res of sseClients) {
    if (res.destroyed || res.writableEnded) {
      sseClients.delete(res);
      continue;
    }
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

export async function processAndBroadcastEvent(event: UpiEvent): Promise<InvestigationCase> {
  // Track velocity window in Redis/TTL cache
  const recentCount = cache.incrementWindow(`vel:${event.senderVpa}`, 600_000);
  if (recentCount > event.txVelocity10m) {
    event.txVelocity10m = recentCount;
  }

  const score = await scoreTransaction(event);
  const recentEvents = store.listCases(30).map((c) => c.event);
  const investigation = await runCascadedInvestigation(event, score, recentEvents);

  store.saveCase(investigation);
  store.addAudit({
    auditId: `AUD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
    timestamp: new Date().toISOString(),
    caseId: investigation.caseId,
    txId: event.txId,
    actor: score.tier === "HOLD" ? "LANGGRAPH_AGENT" : "SYSTEM_ML",
    action:
      score.tier === "HOLD"
        ? "INTERIM_HOLD_ESCALATED"
        : score.tier === "NUDGE"
        ? "BILINGUAL_NUDGE_TRIGGERED"
        : "TX_AUTO_ALLOWED",
    details:
      score.tier === "HOLD"
        ? `Escalated to LangGraph agent (${investigation.piiRedaction?.tokenCount ?? 0} PII tokens masked). Paused at mandatory human approval gate.`
        : `Tier ${score.tier} assigned in ${score.latencyMs}ms (score ${(score.riskScore * 100).toFixed(1)}%).`,
    citedCirculars: investigation.citations.map((c) => c.circularId),
    piiMasked: Boolean(investigation.piiRedaction),
  });

  broadcast("case", investigation);
  return investigation;
}

export async function processAndBroadcastScenario(scenario?: ScenarioType): Promise<InvestigationCase> {
  return processAndBroadcastEvent(generateUpiEvent(scenario));
}

let simulatorTimer: NodeJS.Timeout | null = null;
let simulatorRunning = false;

const OtpSendSchema = z.object({
  email: z.string().email().max(120),
});

const OtpVerifySchema = z.object({
  email: z.string().email().max(120),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

const RegisterSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(120),
  password: z.string().min(6).max(120),
  verificationToken: z.string().min(10, "Email OTP verification is required."),
});

const LoginSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(1).max(120),
});

apiRouter.post("/auth/otp/send", authLimiter, asyncHandler(async (req: Request, res: Response) => {
  const parsed = OtpSendSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Please enter a valid Gmail or email address." });
  try {
    const result = await otpService.sendOtp(parsed.data.email);
    return res.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "COOLDOWN") {
      const wait = (err as Error & { retryAfterSec?: number }).retryAfterSec ?? 30;
      return res.status(429).json({ error: `Please wait ${wait}s before requesting another OTP.`, retryAfterSec: wait });
    }
    if (err instanceof Error && err.message === "EMAIL_PROVIDER_NOT_CONFIGURED") {
      return res.status(503).json({
        error: "Email OTP delivery is not configured on this server. Configure SMTP_USER/SMTP_PASS or RESEND_API_KEY.",
      });
    }
    return res.status(500).json({ error: "Failed to send OTP." });
  }
}));

apiRouter.post("/auth/otp/verify", authLimiter, (req: Request, res: Response) => {
  const parsed = OtpVerifySchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Please enter the 6-digit OTP code." });
  try {
    const result = otpService.verifyOtp(parsed.data.email, parsed.data.otp);
    return res.json({ verified: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "INVALID_OTP";
    if (msg === "OTP_EXPIRED") return res.status(400).json({ error: "OTP expired. Please request a new code." });
    if (msg === "TOO_MANY_ATTEMPTS") return res.status(429).json({ error: "Too many wrong attempts. Request a new OTP." });
    if (msg === "OTP_NOT_FOUND") return res.status(400).json({ error: "No active OTP found for this email. Send OTP first." });
    return res.status(400).json({ error: "Incorrect OTP code. Please try again." });
  }
});

apiRouter.post("/auth/register", authLimiter, (req: Request, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: "Please provide a valid name, email, password (6+ chars), and verified OTP token." });
  }
  if (!otpService.verifyEmailToken(parsed.data.verificationToken, parsed.data.email)) {
    return res.status(400).json({ error: "Email OTP verification expired or invalid. Please re-verify OTP." });
  }
  try {
    // Role is assigned strictly server-side (always FRAUD_ANALYST for self-registration)
    const result = authService.register({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      emailVerified: true,
    });
    return res.status(201).json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "EMAIL_EXISTS") {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    return res.status(500).json({ error: "Registration failed." });
  }
});

apiRouter.post("/auth/login", authLimiter, (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Please enter a valid email and password." });
  const result = authService.login(parsed.data.email, parsed.data.password);
  if (!result) return res.status(401).json({ error: "Invalid email or password." });
  return res.json(result);
});

apiRouter.get("/auth/me", (req: Request, res: Response) => {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const user = token ? authService.verifyToken(token) : null;
  if (!user) return res.status(401).json({ error: "Unauthorized" });
  return res.json({ user });
});

apiRouter.post("/auth/stream-ticket", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const ticket = authService.issueStreamTicket(req.user!);
  return res.json({ ticket, expiresInSec: 60 });
});

apiRouter.get("/stream", (req: Request, res: Response) => {
  const ticket = typeof req.query.ticket === "string" ? req.query.ticket.trim() : "";
  const user = ticket ? authService.verifyStreamTicket(ticket) : null;
  if (!user) {
    return res.status(401).json({ error: "Valid stream ticket required." });
  }
  if (sseClients.size >= MAX_SSE_CLIENTS) {
    return res.status(503).json({ error: "Stream capacity reached. Retry shortly." });
  }
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, simulatorRunning })}\n\n`);
  sseClients.add(res);
  const heartbeat = setInterval(() => {
    if (res.destroyed || res.writableEnded) {
      clearInterval(heartbeat);
      sseClients.delete(res);
      return;
    }
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25_000);
  req.on("close", () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

apiRouter.get("/health", asyncHandler(async (_req: Request, res: Response) => {
  const ml = await fetchMlHealth();
  res.json({
    status: "ok",
    backend: "finguard-node-ts",
    mlMicroservice: ml,
    storeMode: store.mode,
    cacheMode: cache.mode,
    llmMode: config.anthropicApiKey ? "claude_api" : "grounded_local_synthesizer",
    simulatorRunning,
    caseCount: store.listCases(200).length,
  });
}));

apiRouter.get("/cases", requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json({
    cases: store.listCases(80).map(sanitizeCaseForClient),
    simulatorRunning,
  });
});

apiRouter.get("/cases/:caseId", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const found = store.getCase(String(req.params.caseId));
  if (!found) return res.status(404).json({ error: "Case not found" });
  const audit = store.listAudit(200).filter((a) => a.caseId === found.caseId);
  return res.json({ caseItem: sanitizeCaseForClient(found), auditTrail: audit });
});

const SimulateSchema = z.object({
  scenario: z
    .enum(["normal", "mule_ring", "structuring", "sim_swap", "social_engineering", "phishing_qr"])
    .optional(),
});

apiRouter.post("/simulate/trigger", requireAuth, simLimiter, asyncHandler(async (req: Request, res: Response) => {
  const parsed = SimulateSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const created = await processAndBroadcastScenario(parsed.data.scenario);
  return res.status(201).json({ caseItem: sanitizeCaseForClient(created) });
}));

const CustomCheckSchema = z.object({
  amount: z.number().positive().max(10_000_000),
  senderAvgAmount30d: z.number().positive().max(5_000_000).default(1500),
  senderVpa: z.string().min(3).max(80).default("you@okhdfcbank"),
  payeeName: z.string().min(1).max(80).default("Custom Payee"),
  payeeVpa: z.string().min(3).max(80).default("merchant@ybl"),
  hourOfDay: z.number().int().min(0).max(23).default(new Date().getHours()),
  isNewPayee: z.boolean().default(true),
  isCollectRequest: z.boolean().default(false),
  screenShareActive: z.boolean().default(false),
  simSwapRecent: z.boolean().default(false),
  payeeFanIn1h: z.number().int().min(1).max(100).default(2),
  payeePassThroughRatio: z.number().min(0).max(1).default(0.2),
  deviceAccountCount: z.number().int().min(1).max(20).default(1),
  narration: z.string().max(160).default("Custom UPI payment check"),
});

apiRouter.post("/check", checkLimiter, asyncHandler(async (req: Request, res: Response) => {
  const parsed = CustomCheckSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const d = parsed.data;
  const nearStructuring = [10_000, 25_000, 50_000].some((t) => d.amount >= t * 0.9 && d.amount < t) ? 1 : 0;
  const inferredScenario: ScenarioType =
    d.payeeFanIn1h >= 10 || d.payeePassThroughRatio >= 0.78
      ? "mule_ring"
      : d.simSwapRecent
      ? "sim_swap"
      : d.screenShareActive || d.isCollectRequest
      ? "social_engineering"
      : nearStructuring
      ? "structuring"
      : "normal";

  const event: UpiEvent = {
    txId: `CHK${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 900 + 100)}`,
    timestamp: new Date().toISOString(),
    scenario: inferredScenario,
    senderName: "Demo User",
    senderVpa: d.senderVpa,
    senderPhone: "+91 9876500001",
    senderAccount: "50100999888777",
    senderAadhaar: "4444 5555 6666",
    senderPan: "ABCDE9999Z",
    payeeName: d.payeeName,
    payeeVpa: d.payeeVpa,
    payeeBank: "UPI PSP",
    amount: d.amount,
    senderAvgAmount30d: d.senderAvgAmount30d,
    oldBalanceOrig: Math.max(d.amount + 500, d.simSwapRecent ? d.amount * 1.05 : d.amount * 4),
    hourOfDay: d.hourOfDay,
    txVelocity10m: inferredScenario === "normal" ? 1 : 4,
    txVelocity1h: inferredScenario === "normal" ? 2 : 7,
    isNewPayee: d.isNewPayee,
    payeeFanIn1h: d.payeeFanIn1h,
    payeePassThroughRatio: d.payeePassThroughRatio,
    deviceId: d.deviceAccountCount >= 3 ? "dev-SHARED99" : "dev-USER01",
    deviceAccountCount: d.deviceAccountCount,
    simSwapHoursAgo: d.simSwapRecent ? 6 : 500,
    screenShareActive: d.screenShareActive,
    isCollectRequest: d.isCollectRequest,
    nearThresholdStructuring: nearStructuring,
    payeeRiskPrior:
      inferredScenario === "mule_ring"
        ? 0.78
        : inferredScenario === "normal"
        ? 0.06
        : 0.48,
    geoVelocityKmh: d.simSwapRecent ? 920 : 18,
    city: "Custom Input",
    narration: d.narration,
  };

  const created = await processAndBroadcastEvent(event);
  return res.status(201).json({ caseItem: sanitizeCaseForClient(created) });
}));

apiRouter.post("/simulate/toggle", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const wantRun = typeof req.body?.running === "boolean" ? req.body.running : !simulatorRunning;
  if (wantRun && !simulatorRunning) {
    simulatorRunning = true;
    simulatorTimer = setInterval(() => {
      processAndBroadcastScenario().catch(() => {});
    }, config.simulatorDefaultIntervalMs);
  } else if (!wantRun && simulatorRunning) {
    simulatorRunning = false;
    if (simulatorTimer) clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
  broadcast("simulator", { simulatorRunning });
  res.json({ simulatorRunning });
});

const DecisionSchema = z.object({
  decision: z.enum(["APPROVE_FREEZE_STR", "RELEASE_FALSE_POSITIVE"]),
  notes: z.string().max(400).default(""),
});

apiRouter.post("/cases/:caseId/decision", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user!;
  const item = store.getCase(String(req.params.caseId));
  if (!item) return res.status(404).json({ error: "Case not found" });

  const parsed = DecisionSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  // Only Principal Officer may authorize a debit freeze + FIU-IND STR
  if (parsed.data.decision === "APPROVE_FREEZE_STR" && actor.role !== "PRINCIPAL_OFFICER") {
    return res.status(403).json({
      error: "Only a PRINCIPAL_OFFICER may approve a debit freeze and STR filing. Analysts may release false positives.",
    });
  }

  // Enforce legal state transitions so finalized cases cannot be overwritten
  if (item.status !== "AWAITING_APPROVAL" && item.status !== "DISPUTED_BY_USER") {
    return res.status(409).json({
      error: `Case ${item.caseId} is already finalized with status ${item.status} and cannot be overwritten.`,
    });
  }

  // Always derive approver identity from verified server token and mask PII in free-text notes
  const verifiedActorLabel = `${actor.name} (${actor.role})`;
  const safeNotes = parsed.data.notes ? redactPii(parsed.data.notes, [actor.name, item.event.senderName]).maskedText : "";
  const now = new Date().toISOString();
  item.status =
    parsed.data.decision === "APPROVE_FREEZE_STR"
      ? "APPROVED_FREEZE_STR"
      : "RELEASED_FALSE_POSITIVE";
  item.updatedAt = now;
  item.humanApproval = {
    required: true,
    decision: parsed.data.decision,
    approvedBy: verifiedActorLabel,
    notes: safeNotes,
    decidedAt: now,
  };
  item.agentTrace.push({
    step: item.agentTrace.length + 1,
    node: "analyst_signoff_completed",
    status: "completed",
    durationMs: 1,
    summary:
      parsed.data.decision === "APPROVE_FREEZE_STR"
        ? `Approved by ${verifiedActorLabel}: debit freeze authorized & queued for FIU-IND STR filing.`
        : `Released by ${verifiedActorLabel}: marked as false positive and logged for model recalibration.`,
    timestamp: now,
  });

  store.saveCase(item);
  const feedbackResult = feedbackService.recordDecision(
    item,
    parsed.data.decision,
    verifiedActorLabel,
    safeNotes
  );
  store.addAudit({
    auditId: `AUD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
    timestamp: now,
    caseId: item.caseId,
    txId: item.event.txId,
    actor: `USER:${actor.userId}`,
    action: parsed.data.decision,
    details: `${verifiedActorLabel}: ${safeNotes || "Reviewed SHAP, 2-hop graph, and policy citations."} [Feedback label=${feedbackResult.record.label} ${feedbackResult.saved ? "queued" : "write_failed"}]`,
    citedCirculars: item.citations.map((c) => c.circularId),
    piiMasked: true,
  });

  broadcast("case_updated", item);
  return res.json({ caseItem: sanitizeCaseForClient(item), feedbackQueued: feedbackService.getStats(), feedbackSaved: feedbackResult.saved });
});

apiRouter.get("/feedback/stats", requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json(feedbackService.getStats());
});

apiRouter.get("/feedback/export", requireAuth, requireRole("PRINCIPAL_OFFICER"), (_req: AuthenticatedRequest, res: Response) => {
  res.setHeader("Content-Type", "application/x-ndjson");
  res.setHeader("Content-Disposition", "attachment; filename=finguard-feedback-labels.jsonl");
  res.send(feedbackService.exportJsonl());
});

const DisputeSchema = z.object({
  reason: z.string().min(3).max(300).default("I did not authorize this collect request"),
});

apiRouter.post("/cases/:caseId/dispute", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user!;
  const item = store.getCase(String(req.params.caseId));
  if (!item) return res.status(404).json({ error: "Case not found" });

  const parsed = DisputeSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  if (item.status !== "NUDGED" && item.status !== "AWAITING_APPROVAL") {
    return res.status(409).json({
      error: `Cannot dispute case ${item.caseId} with status ${item.status}.`,
    });
  }

  const safeReason = redactPii(parsed.data.reason, [actor.name, item.event.senderName]).maskedText;
  const now = new Date().toISOString();
  item.status = "DISPUTED_BY_USER";
  item.updatedAt = now;
  item.dispute = {
    reportedAt: now,
    reason: safeReason,
    channel: "USER_APP_DISPUTE",
  };
  item.humanApproval = { required: true };
  store.saveCase(item);
  store.addAudit({
    auditId: `AUD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
    timestamp: now,
    caseId: item.caseId,
    txId: item.event.txId,
    actor: `USER:${actor.userId}`,
    action: "USER_DISPUTE_SUBMITTED",
    details: `${actor.name} (${actor.role}) logged dispute: "${safeReason}"`,
    citedCirculars: ["RBI/2020-21/74"],
    piiMasked: true,
  });

  broadcast("case_updated", item);
  return res.json({ caseItem: sanitizeCaseForClient(item) });
});

apiRouter.get("/cases/:caseId/str", requireAuth, requireRole("PRINCIPAL_OFFICER"), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.user!;
  const item = store.getCase(String(req.params.caseId));
  if (!item) return res.status(404).json({ error: "Case not found" });
  const now = new Date().toISOString();
  item.strExportedAt = now;
  store.saveCase(item);
  store.addAudit({
    auditId: `AUD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
    timestamp: now,
    caseId: item.caseId,
    txId: item.event.txId,
    actor: `USER:${actor.userId}`,
    action: "STR_EXPORTED",
    details: `${actor.name} (${actor.role}) exported FIU-IND STR compliance dossier.`,
    citedCirculars: ["FIU-IND/PMLA/STR-UPI-2024"],
    piiMasked: true,
  });
  const audit = store.listAudit(300).filter((a) => a.caseId === item.caseId);
  const payload = buildFiuIndStrPayload(item, audit);
  return res.json(payload);
});

apiRouter.get("/audit", requireAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json({ logs: store.listAudit(150) });
});

const ChatSchema = z.object({
  question: z.string().min(3).max(400),
});

apiRouter.post("/policy/chat", requireAuth, chatLimiter, asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const parsed = ChatSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const maskedQ = redactPii(parsed.data.question, [req.user!.name]).maskedText;
  const ragRes = await queryPolicyRag(maskedQ, 3);
  const synth = await generatePolicyChatAnswer(maskedQ, ragRes.results);
  return res.json({
    question: maskedQ,
    answer: synth.answer,
    source: synth.source,
    ragBackend: ragRes.backend,
    faithfulness: ragRes.faithfulness,
    citations: ragRes.results,
  });
}));

async function loadArtifactJson(filename: string, remotePath: string): Promise<Record<string, unknown> | null> {
  const localPath = path.resolve(__dirname, `../../../ml-service/artifacts/${filename}`);
  if (fs.existsSync(localPath)) {
    try {
      return JSON.parse(fs.readFileSync(localPath, "utf-8")) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const resp = await fetch(`${config.mlServiceUrl}${remotePath}`, {
      signal: controller.signal,
      headers: config.mlInternalToken ? { "X-Internal-Token": config.mlInternalToken } : undefined,
    });
    if (resp.ok) {
      const data = (await resp.json()) as Record<string, unknown>;
      return data.status === "missing" ? null : data;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
  return null;
}

apiRouter.get("/metrics", asyncHandler(async (_req: Request, res: Response) => {
  // Read real evaluation JSONs locally, or fetch from ml-service when deployed in separate containers
  const [evalMetrics, hardEval, loadTest] = await Promise.all([
    loadArtifactJson("metrics.json", "/metrics"),
    loadArtifactJson("hard_eval.json", "/metrics/hard-eval"),
    loadArtifactJson("load_test.json", "/metrics/load-test"),
  ]);

  // Live session stats
  const cases = store.listCases(120);
  const allow = cases.filter((c) => c.score.tier === "ALLOW").length;
  const nudge = cases.filter((c) => c.score.tier === "NUDGE").length;
  const hold = cases.filter((c) => c.score.tier === "HOLD").length;
  const approvedFreeze = cases.filter((c) => c.status === "APPROVED_FREEZE_STR").length;
  const releasedFp = cases.filter((c) => c.status === "RELEASED_FALSE_POSITIVE").length;

  // Drift check via ML microservice; never fabricate healthy/PSI values when unavailable
  const driftEvents = store.getDriftEvents().slice(0, 60);
  let drift: Record<string, unknown> = {
    engine: "psi_ks_monitor",
    sampleCount: store.getDriftEvents().length,
    overallStatus: "unavailable",
    maxPsi: null,
    recommendation:
      driftEvents.length < 5
        ? "Drift monitor unavailable (requires at least 5 recent scored events)."
        : "Drift monitor unavailable (ML microservice unreachable).",
    features: [],
  };
  if (driftEvents.length >= 5) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 900);
    try {
      const resp = await fetch(`${config.mlServiceUrl}/drift`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(config.mlInternalToken ? { "X-Internal-Token": config.mlInternalToken } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({ events: driftEvents }),
      });
      if (resp.ok) {
        drift = (await resp.json()) as Record<string, unknown>;
      }
    } catch {
      // Keep honest "unavailable" status
    } finally {
      clearTimeout(timeout);
    }
  }

  return res.json({
    evaluation: evalMetrics,
    hardEval,
    loadTest,
    feedback: feedbackService.getStats(),
    liveSession: {
      totalScored: cases.length,
      allowCount: allow,
      nudgeCount: nudge,
      holdCount: hold,
      approvedFreezeCount: approvedFreeze,
      releasedFalsePositiveCount: releasedFp,
      avgMlLatencyMs: cases.length
        ? Number((cases.reduce((a, c) => a + c.score.latencyMs, 0) / cases.length).toFixed(2))
        : 0,
      avgFaithfulness: cases.filter((c) => c.score.tier === "HOLD").length
        ? Number(
            (
              cases
                .filter((c) => c.score.tier === "HOLD")
                .reduce((a, c) => a + c.faithfulnessScore, 0) /
              cases.filter((c) => c.score.tier === "HOLD").length
            ).toFixed(3)
          )
        : null,
    },
    drift,
  });
}));
