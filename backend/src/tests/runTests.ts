import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { Server } from "node:http";

// Isolate test storage, users, & feedback log so running `npm test` never clobbers live dev state
const TEST_DATA_FILE = path.join(os.tmpdir(), `finguard-test-${process.pid}.json`);
const TEST_USERS_FILE = path.join(os.tmpdir(), `finguard-users-${process.pid}.json`);
const TEST_FEEDBACK_FILE = path.join(os.tmpdir(), `finguard-feedback-${process.pid}.jsonl`);
process.env.FINGUARD_DATA_FILE = TEST_DATA_FILE;
process.env.FINGUARD_USERS_FILE = TEST_USERS_FILE;
process.env.FINGUARD_FEEDBACK_FILE = TEST_FEEDBACK_FILE;
process.env.SUPPRESS_REQUEST_LOGS = "true";
after(() => {
  for (const f of [TEST_DATA_FILE, TEST_USERS_FILE, TEST_FEEDBACK_FILE]) {
    try {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    } catch {
      // ignore cleanup errors
    }
  }
});

import { redactPii } from "../services/pii";
import { buildTwoHopMuleGraph } from "../services/graphTool";
import { generateUpiEvent } from "../services/simulator";
import { scoreTransaction } from "../services/mlClient";
import { runCascadedInvestigation } from "../services/agent";
import { buildBilingualNudge } from "../services/llmService";
import { buildFiuIndStrPayload } from "../services/strExporter";
import { queryPolicyRag, verifyFaithfulness } from "../services/ragService";
import { apiRouter } from "../routes/api";
import { requestLogger } from "../middleware/hardening";
import { config } from "../config";
import { store } from "../services/store";

describe("PII Redaction Gateway (DPDP Act 2023)", () => {
  it("masks name, VPA, email, phone, account, Aadhaar, and PAN with zero leakage", () => {
    const raw =
      "Sender: Aarav Sharma (aarav.sharma@okhdfcbank), email: aarav@example.com, phone: +91 9876543210, Acct: 50100123456789, Aadhaar: 4321 8765 1234, PAN: ABCDE1234F, repeat: aarav.sharma@okhdfcbank";
    const res = redactPii(raw, ["Aarav Sharma"]);

    assert.ok(!res.maskedText.includes("Aarav Sharma"), "name leaked");
    assert.ok(!res.maskedText.includes("aarav.sharma@okhdfcbank"), "VPA leaked");
    assert.ok(!res.maskedText.includes("aarav@example.com"), "email leaked");
    assert.ok(!res.maskedText.includes("9876543210"), "phone leaked");
    assert.ok(!res.maskedText.includes("50100123456789"), "account leaked");
    assert.ok(!res.maskedText.includes("4321 8765 1234"), "Aadhaar leaked");
    assert.ok(!res.maskedText.includes("ABCDE1234F"), "PAN leaked");

    // Deterministic token reuse for repeated VPA
    assert.equal(res.maskedText.split("[VPA_01]").length - 1, 2);
    assert.ok(res.maskedText.includes("[EMAIL_01]"));
    assert.ok(res.maskedText.includes("[PHONE_01]"));
    assert.ok(res.maskedText.includes("[ACCT_01]"));
    assert.ok(res.maskedText.includes("[AADHAAR_01]"));
    assert.ok(res.maskedText.includes("[PAN_01]"));
    assert.ok(res.maskedText.includes("[NAME_01]"));
    assert.equal(res.tokenCount, 7);

    // Lowercase PAN and spaced Indian phone number must also be masked
    const edge = redactPii("pan: abcde1234f, mob: +91 98765 43210", []);
    assert.ok(!edge.maskedText.includes("abcde1234f"), "lowercase PAN leaked");
    assert.ok(!edge.maskedText.includes("98765 43210"), "spaced phone leaked");
  });

  it("handles text with no PII cleanly", () => {
    const res = redactPii("No personal identifiers here at all.", []);
    assert.equal(res.tokenCount, 0);
    assert.equal(res.categoriesMasked.length, 0);
    assert.equal(res.maskedText, "No personal identifiers here at all.");
  });
});

describe("2-Hop Mule Network Graph Tool", () => {
  it("flags mule_ring topology with hop-2 layering and masked root VPA", () => {
    const mule = generateUpiEvent("mule_ring");
    const graph = buildTwoHopMuleGraph(mule, []);

    assert.equal(graph.ringDetected, true);
    assert.ok(graph.nodes.some((n) => n.hop === 0 && n.role === "mule_hub"));
    assert.ok(graph.nodes.some((n) => n.hop === 2 && n.role === "cashout"));
    assert.ok(graph.nodes.some((n) => n.role === "device"));
    assert.ok(!graph.maskedRootVpa.includes(mule.payeeVpa.split("@")[0]));
  });

  it("keeps normal payment graph clean", () => {
    const normal = generateUpiEvent("normal");
    const graph = buildTwoHopMuleGraph(normal, []);

    assert.equal(graph.ringDetected, false);
    assert.ok(graph.nodes.length >= 2);
  });
});

describe("Cascaded ML-to-Agent Workflow & Safeguards", () => {
  it("escalates mule_ring HOLD cases through all 5 LangGraph steps and pauses at HITL gate", async () => {
    const event = generateUpiEvent("mule_ring");
    const score = await scoreTransaction(event);
    assert.equal(score.tier, "HOLD");

    const inv = await runCascadedInvestigation(event, score, []);
    assert.equal(inv.status, "AWAITING_APPROVAL");
    assert.equal(inv.humanApproval?.required, true);
    assert.equal(inv.humanApproval?.decision, undefined);
    assert.equal(inv.agentTrace.length, 5);
    assert.equal(inv.agentTrace[4].status, "waiting_human");
    assert.ok((inv.piiRedaction?.tokenCount ?? 0) >= 6);
    assert.ok(inv.citations.length >= 2);
    assert.ok(inv.faithfulnessScore > 0.3);

    // Verify tipping-off safeguard: customer nudges must NEVER mention STR or Suspicious Transaction Report
    const nudge = buildBilingualNudge(event, score);
    const combined = `${nudge.englishTitle} ${nudge.englishBody} ${nudge.hindiTitle} ${nudge.hindiBody}`.toLowerCase();
    assert.ok(!combined.includes("str "), "tipping-off violation: STR mentioned");
    assert.ok(!combined.includes("suspicious transaction report"), "tipping-off violation");
  });

  it("keeps normal ALLOW transactions off the LLM escalation path", async () => {
    const event = generateUpiEvent("normal");
    const score = await scoreTransaction(event);
    assert.equal(score.tier, "ALLOW");

    const inv = await runCascadedInvestigation(event, score, []);
    assert.equal(inv.status, "AUTO_ALLOWED");
    assert.equal(inv.humanApproval?.required, false);
    assert.equal(inv.agentTrace.length, 1);
    assert.equal(inv.piiRedaction, undefined);
    assert.equal(inv.agentLatencyMs, 0);
  });

  it("builds valid FIU-IND STR export payload without raw PII", async () => {
    const event = generateUpiEvent("sim_swap");
    const score = await scoreTransaction(event);
    const inv = await runCascadedInvestigation(event, score, []);
    const str = buildFiuIndStrPayload(inv, []);

    assert.equal(str.reportHeader.reportType, "FIU-IND-STR-UPI");
    assert.equal(str.humanGovernance.decision, "PENDING");
    const strJson = JSON.stringify(str);
    assert.ok(!strJson.includes(event.senderAadhaar), "raw Aadhaar leaked in STR export");
    assert.ok(!strJson.includes(event.senderPan), "raw PAN leaked in STR export");
    assert.ok(!strJson.includes(event.senderPhone), "raw phone leaked in STR export");
  });
});

describe("Hybrid Policy RAG & Faithfulness", () => {
  it("retrieves RBI human-approval clause and distinguishes grounded vs ungrounded claims", async () => {
    const res = await queryPolicyRag("permanent account freeze without human review RBI", 3);
    assert.equal(res.results.length, 3);
    assert.ok(res.results.some((r) => r.circularId.includes("2024-25/118")));

    const high = verifyFaithfulness(
      "No automated model or AI agent may unilaterally freeze an account without human review",
      res.results
    );
    const low = verifyFaithfulness("purple elephant rocket quantum espresso pasta", res.results);
    assert.ok(high > low);
  });
});

describe("HTTP REST & SSE API Integration Tests", () => {
  const app = express();
  app.use(requestLogger);
  app.use(express.json());
  app.use("/api", apiRouter);
  let server: Server;
  let baseUrl = "";

  it("starts ephemeral server and exercises all endpoints end-to-end", async () => {
    store.clear();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    // 1. Health
    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.status, "ok");

    // 1b. Auth: seeded demo login, bad password, register, duplicate 409, /auth/me
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "analyst@finguard.ai", password: "wrong" }),
    });
    assert.equal(badLogin.status, 401);

    const demoLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "analyst@finguard.ai", password: "Demo@1234" }),
    });
    assert.equal(demoLogin.status, 200);
    const loginData = await demoLogin.json();
    assert.equal(loginData.user.role, "FRAUD_ANALYST");
    assert.ok(loginData.token);
    const analystHeaders = { Authorization: `Bearer ${loginData.token}`, "Content-Type": "application/json" };

    const officerLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "officer@finguard.ai", password: "Demo@1234" }),
    });
    assert.equal(officerLogin.status, 200);
    const officerData = await officerLogin.json();
    assert.equal(officerData.user.role, "PRINCIPAL_OFFICER");
    const officerHeaders = { Authorization: `Bearer ${officerData.token}`, "Content-Type": "application/json" };

    const me = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(me.status, 200);
    const meBad = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: "Bearer invalid.token" },
    });
    assert.equal(meBad.status, 401);

    const uniqueEmail = `tester+${Date.now()}@gmail.com`;
    // 1c. Gmail OTP flow: send, cooldown 429, wrong OTP 400, verify OTP, register with token
    const otpSend = await fetch(`${baseUrl}/api/auth/otp/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: uniqueEmail }),
    });
    assert.equal(otpSend.status, 200);
    const otpSendBody = await otpSend.json();
    assert.equal(otpSendBody.sent, true);
    assert.match(otpSendBody.demoOtp, /^\d{6}$/);

    const cooldownHit = await fetch(`${baseUrl}/api/auth/otp/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: uniqueEmail }),
    });
    assert.equal(cooldownHit.status, 429);

    const badOtp = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: uniqueEmail, otp: "000000" }),
    });
    assert.equal(badOtp.status, 400);

    const goodOtp = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: uniqueEmail, otp: otpSendBody.demoOtp }),
    });
    assert.equal(goodOtp.status, 200);
    const goodOtpBody = await goodOtp.json();
    assert.equal(goodOtpBody.verified, true);
    assert.ok(goodOtpBody.verificationToken);

    // Register WITHOUT OTP verificationToken must fail 400
    const noOtpReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Bypass User",
        email: uniqueEmail,
        password: "Password@1",
      }),
    });
    assert.equal(noOtpReg.status, 400);

    // Client-supplied role=PRINCIPAL_OFFICER MUST be ignored -> server assigns FRAUD_ANALYST
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Analyst",
        email: uniqueEmail,
        password: "Password@1",
        role: "PRINCIPAL_OFFICER",
        verificationToken: goodOtpBody.verificationToken,
      }),
    });
    assert.equal(reg.status, 201);
    const regBody = await reg.json();
    assert.equal(regBody.user.emailVerified, true);
    assert.equal(regBody.user.role, "FRAUD_ANALYST", "server must ignore client-supplied role");

    const dupReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test Analyst",
        email: uniqueEmail,
        password: "Password@1",
        verificationToken: goodOtpBody.verificationToken,
      }),
    });
    assert.equal(dupReg.status, 409);

    // 2. Trigger all 6 scenarios (authenticated)
    const scenarios = ["normal", "mule_ring", "structuring", "sim_swap", "social_engineering", "phishing_qr"];
    const createdIds: Record<string, string> = {};
    for (const sc of scenarios) {
      const resp = await fetch(`${baseUrl}/api/simulate/trigger`, {
        method: "POST",
        headers: analystHeaders,
        body: JSON.stringify({ scenario: sc }),
      });
      assert.equal(resp.status, 201, `scenario ${sc} failed`);
      const body = await resp.json();
      createdIds[sc] = body.caseItem.caseId;
      // Verify reverse tokenMap and raw Aadhaar/PAN are NEVER exposed to clients
      if (body.caseItem.piiRedaction) {
        assert.deepEqual(body.caseItem.piiRedaction.tokenMap, {});
      }
      assert.ok(body.caseItem.event.senderAadhaar.startsWith("XXXX XXXX "));
    }

    // 3. Invalid scenario -> 400
    const badSim = await fetch(`${baseUrl}/api/simulate/trigger`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ scenario: "not_a_real_scenario" }),
    });
    assert.equal(badSim.status, 400);

    // 4. Unknown case -> 404 (authenticated)
    const notFound = await fetch(`${baseUrl}/api/cases/CASE-DOES-NOT-EXIST`, { headers: analystHeaders });
    assert.equal(notFound.status, 404);

    // 4b. Unauthenticated access to protected endpoints -> 401
    const muleId = createdIds["mule_ring"];
    for (const [method, endpoint] of [
      ["GET", "/api/cases"],
      ["GET", `/api/cases/${muleId}`],
      ["GET", "/api/stream"],
      ["POST", "/api/simulate/trigger"],
      ["POST", "/api/simulate/toggle"],
      ["POST", "/api/policy/chat"],
      ["POST", "/api/auth/stream-ticket"],
      ["POST", `/api/cases/${muleId}/decision`],
      ["POST", `/api/cases/${muleId}/dispute`],
      ["GET", `/api/cases/${muleId}/str`],
      ["GET", "/api/audit"],
      ["GET", "/api/feedback/stats"],
      ["GET", "/api/feedback/export"],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: method === "POST" ? JSON.stringify({}) : undefined,
      });
      assert.equal(r.status, 401, `expected 401 on unauthenticated ${method} ${endpoint}`);
    }

    // 4c. FRAUD_ANALYST attempting freeze approval or feedback export -> 403
    const analystFreezeAttempt = await fetch(`${baseUrl}/api/cases/${muleId}/decision`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ decision: "APPROVE_FREEZE_STR", notes: "should be denied" }),
    });
    assert.equal(analystFreezeAttempt.status, 403);

    const analystExportAttempt = await fetch(`${baseUrl}/api/feedback/export`, {
      headers: analystHeaders,
    });
    assert.equal(analystExportAttempt.status, 403);

    // 5. PRINCIPAL_OFFICER approves freeze + STR; forged approvedBy in body MUST be ignored
    const decideResp = await fetch(`${baseUrl}/api/cases/${muleId}/decision`, {
      method: "POST",
      headers: officerHeaders,
      body: JSON.stringify({
        decision: "APPROVE_FREEZE_STR",
        approvedBy: "FORGED_BOSS_NAME",
        notes: "Verified 2-hop mule hub",
      }),
    });
    assert.equal(decideResp.status, 200);
    const decided = await decideResp.json();
    assert.equal(decided.caseItem.status, "APPROVED_FREEZE_STR");
    assert.equal(decided.caseItem.humanApproval.approvedBy, "Meera Krishnan (PRINCIPAL_OFFICER)");

    // 5b. State-machine RBAC guard: analyst CANNOT overwrite an officer-approved freeze (409)
    const overwriteAttempt = await fetch(`${baseUrl}/api/cases/${muleId}/decision`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ decision: "RELEASE_FALSE_POSITIVE", notes: "should be blocked" }),
    });
    assert.equal(overwriteAttempt.status, 409);

    // Finalized case CANNOT be reopened via /dispute (409)
    const reopenDispute = await fetch(`${baseUrl}/api/cases/${muleId}/dispute`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ reason: "attempt to reopen finalized freeze" }),
    });
    assert.equal(reopenDispute.status, 409);

    // 6. FRAUD_ANALYST can release false positive; approvedBy comes from verified token
    const structId = createdIds["structuring"];
    const releaseResp = await fetch(`${baseUrl}/api/cases/${structId}/decision`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({
        decision: "RELEASE_FALSE_POSITIVE",
        approvedBy: "FORGED_ANALYST",
        notes: "Legitimate invoice split",
      }),
    });
    assert.equal(releaseResp.status, 200);
    const released = await releaseResp.json();
    assert.equal(released.caseItem.status, "RELEASED_FALSE_POSITIVE");
    assert.equal(released.caseItem.humanApproval.approvedBy, "Abinash Nayak (FRAUD_ANALYST)");

    // 7. Customer dispute loop (authenticated)
    const scamId = createdIds["social_engineering"];
    const disputeResp = await fetch(`${baseUrl}/api/cases/${scamId}/dispute`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ reason: "Unauthorized collect request scam" }),
    });
    assert.equal(disputeResp.status, 200);
    const disputed = await disputeResp.json();
    assert.equal(disputed.caseItem.status, "DISPUTED_BY_USER");

    // 8. STR export requires PRINCIPAL_OFFICER (403 for analyst) and records STR_EXPORTED audit entry
    const analystStr = await fetch(`${baseUrl}/api/cases/${muleId}/str`, { headers: analystHeaders });
    assert.equal(analystStr.status, 403);
    const strResp = await fetch(`${baseUrl}/api/cases/${muleId}/str`, { headers: officerHeaders }).then((r) => r.json());
    assert.equal(strResp.humanGovernance.decision, "APPROVE_FREEZE_STR");
    assert.ok(strResp.auditTrail.some((a: { action: string }) => a.action === "STR_EXPORTED"));

    // 9. Simulator toggle on/off (authenticated)
    const togOn = await fetch(`${baseUrl}/api/simulate/toggle`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ running: true }),
    }).then((r) => r.json());
    assert.equal(togOn.simulatorRunning, true);

    const togOff = await fetch(`${baseUrl}/api/simulate/toggle`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ running: false }),
    }).then((r) => r.json());
    assert.equal(togOff.simulatorRunning, false);

    // 10. SSE stream connects via short-lived stream ticket and emits connected event
    const ticketResp = await fetch(`${baseUrl}/api/auth/stream-ticket`, {
      method: "POST",
      headers: analystHeaders,
    }).then((r) => r.json());
    assert.ok(ticketResp.ticket);
    // Stream ticket MUST be rejected as a regular Bearer session token
    const ticketAsBearer = await fetch(`${baseUrl}/api/cases`, {
      headers: { Authorization: `Bearer ${ticketResp.ticket}` },
    });
    assert.equal(ticketAsBearer.status, 401);
    const sseAbort = new AbortController();
    const sseResp = await fetch(`${baseUrl}/api/stream?ticket=${encodeURIComponent(ticketResp.ticket)}`, {
      signal: sseAbort.signal,
    });
    assert.equal(sseResp.status, 200);
    const reader = sseResp.body!.getReader();
    const chunk = await reader.read();
    const decoded = new TextDecoder().decode(chunk.value);
    assert.ok(decoded.includes("event: connected"), `unexpected SSE payload: ${decoded}`);
    sseAbort.abort();

    // 11. Policy chat & Metrics & Audit (authenticated)
    const chat = await fetch(`${baseUrl}/api/policy/chat`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ question: "How many working days for FIU-IND STR?" }),
    }).then((r) => r.json());
    assert.ok(chat.answer.includes("7 working days"));

    // 12. Custom payment check endpoint (safe, risky, and validation error)
    const safeCheck = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 350,
        senderAvgAmount30d: 1500,
        payeeName: "Chai Corner",
        payeeVpa: "chaicorner@icici",
        hourOfDay: 14,
        isNewPayee: false,
      }),
    });
    assert.equal(safeCheck.status, 201);
    const safeData = await safeCheck.json();
    assert.equal(safeData.caseItem.score.tier, "ALLOW");

    const riskyCheck = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 35000,
        senderAvgAmount30d: 1200,
        payeeName: "Urgent KYC Desk",
        payeeVpa: "kycdesk99@ybl",
        hourOfDay: 2,
        isNewPayee: true,
        isCollectRequest: true,
        screenShareActive: true,
        simSwapRecent: true,
        payeeFanIn1h: 18,
        payeePassThroughRatio: 0.92,
        deviceAccountCount: 4,
      }),
    });
    assert.equal(riskyCheck.status, 201);
    const riskyData = await riskyCheck.json();
    assert.equal(riskyData.caseItem.score.tier, "HOLD");
    assert.equal(riskyData.caseItem.agentTrace.length, 5);

    const invalidCheck = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: -100 }),
    });
    assert.equal(invalidCheck.status, 400);

    const metrics = await fetch(`${baseUrl}/api/metrics`).then((r) => r.json());
    assert.equal(metrics.liveSession.totalScored, 8);
    assert.equal(metrics.liveSession.approvedFreezeCount, 1);
    assert.equal(metrics.liveSession.releasedFalsePositiveCount, 1);
    assert.equal(metrics.drift.overallStatus, "unavailable", "drift must not fake healthy when ML is offline");
    assert.equal(metrics.drift.maxPsi, null);
    assert.equal(metrics.drift.sampleCount, 8, "driftBuffer must not duplicate events on decision/dispute/STR updates");

    const audit = await fetch(`${baseUrl}/api/audit`, { headers: officerHeaders }).then((r) => r.json());
    assert.ok(audit.logs.length >= 11);

    // 13. Verify X-Request-Id header is attached on every response
    const healthResp = await fetch(`${baseUrl}/api/health`);
    assert.ok(healthResp.headers.get("x-request-id")?.startsWith("fg-"));

    // 14. Verify analyst decisions fed the JSONL retraining feedback loop
    const fbStats = await fetch(`${baseUrl}/api/feedback/stats`, { headers: analystHeaders }).then((r) => r.json());
    assert.equal(fbStats.totalLabels, 2);
    assert.equal(fbStats.confirmedFraudLabels, 1);
    assert.equal(fbStats.releasedFalsePositiveLabels, 1);
    const fbJsonl = await fetch(`${baseUrl}/api/feedback/export`, { headers: officerHeaders }).then((r) => r.text());
    assert.equal(fbJsonl.trim().split("\n").length, 2);

    // 15. Failure test: ML service down -> honest heuristic_fallback (never mislabelled GBDT)
    const oldMlUrl = config.mlServiceUrl;
    config.mlServiceUrl = "http://127.0.0.1:59999";
    const downResp = await fetch(`${baseUrl}/api/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: 22000,
        senderAvgAmount30d: 1200,
        payeeName: "DownTest Hub",
        payeeVpa: "downtest@ybl",
        hourOfDay: 2,
        isNewPayee: true,
        isCollectRequest: true,
        screenShareActive: true,
        payeeFanIn1h: 15,
        payeePassThroughRatio: 0.9,
      }),
    });
    config.mlServiceUrl = oldMlUrl;
    assert.equal(downResp.status, 201);
    const downData = await downResp.json();
    assert.equal(downData.caseItem.score.scoringSource, "heuristic_fallback");
    assert.equal(downData.caseItem.score.modelEngine, "heuristic_fallback");

    // 16. Malformed input validation tests across key endpoints
    const badLoginReq = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", password: "" }),
    });
    assert.equal(badLoginReq.status, 400);

    const badOtpFormat = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@gmail.com", otp: "abc" }),
    });
    assert.equal(badOtpFormat.status, 400);

    const badChat = await fetch(`${baseUrl}/api/policy/chat`, {
      method: "POST",
      headers: analystHeaders,
      body: JSON.stringify({ question: "hi" }),
    });
    assert.equal(badChat.status, 400);

    const badDecision = await fetch(`${baseUrl}/api/cases/${muleId}/decision`, {
      method: "POST",
      headers: officerHeaders,
      body: JSON.stringify({ decision: "DELETE_BANK" }),
    });
    assert.equal(badDecision.status, 400);

    // Verify empty session does not fabricate avgFaithfulness
    store.clear();
    const emptyMetrics = await fetch(`${baseUrl}/api/metrics`).then((r) => r.json());
    assert.equal(emptyMetrics.liveSession.avgFaithfulness, null);

    // 17. Rate limiter test on /api/auth/login (limit = 20/min; burst should hit 429)
    let saw429 = false;
    for (let i = 0; i < 24; i++) {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "analyst@finguard.ai", password: "wrong" }),
      });
      if (r.status === 429) {
        saw429 = true;
        assert.ok(r.headers.get("retry-after"));
        break;
      }
    }
    assert.equal(saw429, true, "expected rate limiter to return HTTP 429");

    // Clean test artifacts from local store
    store.clear();
  });

  after(() => {
    if (server) server.close();
  });
});
