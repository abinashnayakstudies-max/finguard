import { config } from "../config";
import { redactPii } from "./pii";
import { BilingualNudge, InvestigationCase, MlScoreResult, MuleGraphResult, PiiMaskResult, PolicyCitation, UpiEvent } from "../types";

export function buildBilingualNudge(event: UpiEvent, score: MlScoreResult): BilingualNudge {
  const reasons: string[] = [];
  if (event.isNewPayee) reasons.push("First-time payee");
  if (event.screenShareActive) reasons.push("Active screen-share app detected");
  if (event.isCollectRequest) reasons.push("Inbound collect request (PIN deducts money)");
  if (event.simSwapHoursAgo < 24) reasons.push("Recent SIM change on device");
  if (event.payeeFanIn1h >= 7) reasons.push("Unusually high recent senders to this UPI ID");
  if (event.nearThresholdStructuring > 0) reasons.push("Amount clustered just below reporting limit");
  if (!reasons.length) reasons.push("Transaction deviates from your 30-day payment pattern");

  const amt = `₹${event.amount.toLocaleString("en-IN")}`;
  // Strictly respects FIU-IND tipping-off prohibition: generic scam warning only, never mentions STR.
  return {
    cooldownSeconds: score.tier === "HOLD" ? 60 : 30,
    englishTitle:
      score.tier === "HOLD"
        ? "Security Hold: Verify before proceeding"
        : "Pause 30 seconds — Verify this UPI payment",
    englishBody: `You are about to send ${amt} to an unfamiliar UPI handle. Our safety check noticed: ${reasons
      .slice(0, 2)
      .join(" & ")}. Entering your UPI PIN will DEDUCT money from your account. Never approve collect requests or share your screen for refunds, prizes, or KYC updates.`,
    hindiTitle:
      score.tier === "HOLD"
        ? "सुरक्षा रोक: आगे बढ़ने से पहले जाँच करें"
        : "30 सेकंड रुकें — इस UPI भुगतान की पुष्टि करें",
    hindiBody: `आप एक अपरिचित UPI आईडी को ${amt} भेजने वाले हैं। सुरक्षा जाँच में पाया गया: ${
      event.screenShareActive
        ? "स्क्रीन-शेयरिंग ऐप सक्रिय है"
        : event.isCollectRequest
        ? "अनुरोध स्वीकार करने पर पैसे कटेंगे"
        : "असामान्य भुगतान पैटर्न"
    }। रिफंड, इनाम या KYC अपडेट के लिए कभी भी UPI PIN दर्ज न करें या स्क्रीन साझा न करें।`,
    riskReasons: reasons,
  };
}

interface NarrativeOutput {
  narrativeSummary: string;
  recommendedAction: string;
  source: "claude_api" | "grounded_local_synthesizer";
}

/**
 * Generates a PII-safe, citation-grounded case report.
 * Uses Claude API when ANTHROPIC_API_KEY is configured — ONLY ever transmitting
 * the redacted text from `redactPii`. Falls back cleanly to a deterministic
 * grounded synthesizer when running without an API key.
 */
export async function generateGroundedCaseReport(params: {
  event: UpiEvent;
  score: MlScoreResult;
  pii: PiiMaskResult;
  graph: MuleGraphResult;
  citations: PolicyCitation[];
}): Promise<NarrativeOutput> {
  const { event, score, pii, graph, citations } = params;
  const citeRefs = citations.map((c) => `${c.circularId} (${c.clause.split("—")[0].trim()})`).join(", ");

  if (config.anthropicApiKey) {
    try {
      const prompt = [
        "You are FinGuard, a BFSI fraud compliance analyst assistant in India.",
        "Strictly cite ONLY the regulatory clauses provided below. Never invent PII or circular numbers.",
        "Remember: AI agents may NEVER permanently freeze an account without human sign-off.",
        "",
        `REDACTED TRANSACTION CONTEXT:\n${pii.maskedText}`,
        `ML RISK SCORE: ${(score.riskScore * 100).toFixed(1)}% (tier: ${score.tier})`,
        `TOP SHAP FACTORS: ${score.explanation.shapFactors
          .slice(0, 4)
          .map((s) => `${s.label}=${s.value} (${s.contribution >= 0 ? "+" : ""}${s.contribution})`)
          .join("; ")}`,
        `2-HOP GRAPH SUMMARY: ${graph.summary}`,
        `VERIFIED POLICY CITATIONS:\n${citations
          .map((c) => `- ${c.circularId} | ${c.clause}: ${c.text}`)
          .join("\n")}`,
        "",
        "Return JSON only with keys: narrativeSummary (3 concise sentences referencing masked tokens and circular IDs) and recommendedAction (1 sentence).",
      ].join("\n");

      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: AbortSignal.timeout(12_000),
        headers: {
          "content-type": "application/json",
          "x-api-key": config.anthropicApiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.anthropicModel,
          max_tokens: 360,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          content?: Array<{ type: string; text?: string }>;
        };
        const rawText = data.content?.[0]?.text ?? "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            narrativeSummary?: string;
            recommendedAction?: string;
          };
          if (parsed.narrativeSummary && parsed.recommendedAction) {
            return {
              narrativeSummary: parsed.narrativeSummary,
              recommendedAction: parsed.recommendedAction,
              source: "claude_api",
            };
          }
        }
      }
    } catch {
      // Gracefully fall back to grounded local synthesizer
    }
  }

  const topDriver = score.explanation.shapFactors
    .filter((f) => f.contribution > 0)
    .slice(0, 3)
    .map((f) => f.label)
    .join(", ");

  const narrativeSummary = `Redacted alert (${pii.tokenCount} PII tokens masked under DPDP-2023/SEC-08) scored ${(
    score.riskScore * 100
  ).toFixed(1)}% fraud probability vs ${(score.ruleBaselineScore * 100).toFixed(
    0
  )}% static-rule baseline for ₹${event.amount.toLocaleString("en-IN")} (${event.scenario.replace(
    "_",
    " "
  )}). Primary risk drivers: ${topDriver || "behavioral deviation"}. ${graph.summary} Governed by ${
    citeRefs || "RBI/DOS/2024-25/118"
  }: reversible interim hold applied; human officer sign-off is mandatory before any permanent freeze or FIU-IND STR filing.`;

  const recommendedAction =
    score.tier === "HOLD"
      ? "Maintain reversible interim hold pending human analyst review; approve debit freeze + FIU-IND STR (7-day window) or release as false positive."
      : "Display 30-second bilingual Hindi/English warning nudge and allow user to proceed or cancel/dispute.";

  return {
    narrativeSummary,
    recommendedAction,
    source: "grounded_local_synthesizer",
  };
}

export async function generatePolicyChatAnswer(
  question: string,
  citations: PolicyCitation[]
): Promise<{ answer: string; source: "claude_api" | "grounded_local_synthesizer" }> {
  if (config.anthropicApiKey) {
    try {
      const maskedQuestion = redactPii(question, []).maskedText;
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: AbortSignal.timeout(12_000),
        headers: {
          "content-type": "application/json",
          "x-api-key": config.anthropicApiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.anthropicModel,
          max_tokens: 300,
          messages: [
            {
              role: "user",
              content: `Answer this Indian BFSI compliance question concisely in 2-4 sentences using ONLY the verified policy clauses below and cite their Circular IDs.\n\nQuestion: ${maskedQuestion}\n\nClauses:\n${citations
                .map((c) => `[${c.circularId} | ${c.clause}] ${c.text}`)
                .join("\n")}`,
            },
          ],
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { content?: Array<{ text?: string }> };
        const txt = data.content?.[0]?.text?.trim();
        if (txt) return { answer: txt, source: "claude_api" };
      }
    } catch {
      // fall through
    }
  }

  if (!citations.length) {
    return {
      answer: "No matching RBI, NPCI, FIU-IND, or DPDP policy clauses were retrieved for this query.",
      source: "grounded_local_synthesizer",
    };
  }

  const top = citations[0];
  const secondary = citations.slice(1).map((c) => `${c.circularId} (${c.clause.split("—")[0].trim()})`).join(", ");
  const answer = `Per ${top.document} (${top.circularId}, ${top.clause}): ${top.text}${
    secondary ? ` Related guidance also appears in ${secondary}.` : ""
  }`;
  return { answer, source: "grounded_local_synthesizer" };
}
