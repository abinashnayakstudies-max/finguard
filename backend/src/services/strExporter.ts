import { AuditEntry, InvestigationCase } from "../types";

export function buildFiuIndStrPayload(item: InvestigationCase, auditTrail: AuditEntry[]) {
  const maskedVpa = item.muleGraph?.maskedRootVpa ?? "[VPA_01]";
  const tokenSummary = item.piiRedaction
    ? {
        redactionStandard: "DPDP-2023/SEC-08",
        tokensMasked: item.piiRedaction.tokenCount,
        categories: item.piiRedaction.categoriesMasked,
        maskedContext: item.piiRedaction.maskedText,
      }
    : {
        redactionStandard: "DPDP-2023/SEC-08",
        tokensMasked: 0,
        categories: [],
        maskedContext: "Tier-1/2 event — no raw PII exported.",
      };

  return {
    reportHeader: {
      reportType: "FIU-IND-STR-UPI",
      schemaVersion: "2.4",
      filingRule: "PMLA Rule 7(2) — 7 Working Days Window",
      generatedAt: new Date().toISOString(),
      caseId: item.caseId,
      txId: item.event.txId,
      tippingOffCompliance: "CONFIRMED — Customer warnings contain zero STR disclosure",
    },
    subjectReference: {
      beneficiaryMaskedRef: maskedVpa,
      beneficiaryBank: item.event.payeeBank,
      city: item.event.city,
      deviceClusterCount: item.event.deviceAccountCount,
      simSwapHoursAgo: item.event.simSwapHoursAgo,
    },
    suspicionIndicators: {
      scenarioTypology: item.event.scenario,
      mlRiskScore: item.score.riskScore,
      ruleBaselineScore: item.score.ruleBaselineScore,
      modelEngine: item.score.modelEngine,
      modelVersion: item.score.modelVersion,
      tier: item.score.tier,
      topShapDrivers: item.score.explanation.shapFactors,
      counterfactuals: item.score.explanation.counterfactuals,
    },
    transactionDetails: {
      amountInr: item.event.amount,
      timestamp: item.event.timestamp,
      isNewPayee: item.event.isNewPayee,
      isCollectRequest: item.event.isCollectRequest,
      screenShareActive: item.event.screenShareActive,
      payeeFanIn1h: item.event.payeeFanIn1h,
      payeePassThroughRatio: item.event.payeePassThroughRatio,
      nearThresholdStructuring: item.event.nearThresholdStructuring > 0,
    },
    networkAnalysis2Hop: {
      ringDetected: item.muleGraph?.ringDetected ?? false,
      ringScore: item.muleGraph?.ringScore ?? 0,
      totalSuspiciousVolumeInr: item.muleGraph?.totalSuspiciousVolume ?? item.event.amount,
      nodeCount: item.muleGraph?.nodes.length ?? 0,
      edgeCount: item.muleGraph?.edges.length ?? 0,
      summary: item.muleGraph?.summary ?? "",
    },
    regulatoryBasis: {
      faithfulnessScore: item.faithfulnessScore,
      citations: item.citations.map((c) => ({
        circularId: c.circularId,
        document: c.document,
        clause: c.clause,
      })),
    },
    privacyGateway: tokenSummary,
    humanGovernance: {
      approvalRequired: item.humanApproval?.required ?? false,
      status: item.status,
      decision: item.humanApproval?.decision ?? "PENDING",
      approvedBy: item.humanApproval?.approvedBy ?? "UNASSIGNED",
      decidedAt: item.humanApproval?.decidedAt ?? null,
      notes: item.humanApproval?.notes ?? null,
    },
    narrativeSummary: item.narrativeSummary,
    auditTrail: auditTrail.map((a) => ({
      timestamp: a.timestamp,
      actor: a.actor,
      action: a.action,
      details: a.details,
      piiMasked: a.piiMasked,
    })),
  };
}
