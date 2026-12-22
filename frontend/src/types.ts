export type UserRole = "FRAUD_ANALYST" | "PRINCIPAL_OFFICER";

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified?: boolean;
  createdAt: string;
}

export type RiskTier = "ALLOW" | "NUDGE" | "HOLD";

export type ScenarioType =
  | "normal"
  | "mule_ring"
  | "structuring"
  | "sim_swap"
  | "social_engineering"
  | "phishing_qr";

export type CaseStatus =
  | "AUTO_ALLOWED"
  | "NUDGED"
  | "AWAITING_APPROVAL"
  | "APPROVED_FREEZE_STR"
  | "RELEASED_FALSE_POSITIVE"
  | "DISPUTED_BY_USER";

export interface UpiEvent {
  txId: string;
  timestamp: string;
  scenario: ScenarioType;
  senderName: string;
  senderVpa: string;
  senderPhone: string;
  senderAccount: string;
  senderAadhaar: string;
  senderPan: string;
  payeeName: string;
  payeeVpa: string;
  payeeBank: string;
  amount: number;
  senderAvgAmount30d: number;
  oldBalanceOrig: number;
  hourOfDay: number;
  txVelocity10m: number;
  txVelocity1h: number;
  isNewPayee: boolean;
  payeeFanIn1h: number;
  payeePassThroughRatio: number;
  deviceId: string;
  deviceAccountCount: number;
  simSwapHoursAgo: number;
  screenShareActive: boolean;
  isCollectRequest: boolean;
  nearThresholdStructuring: number;
  payeeRiskPrior: number;
  geoVelocityKmh: number;
  city: string;
  narration: string;
}

export interface ShapFactor {
  feature: string;
  label: string;
  value: number;
  contribution: number;
  direction: "increases_risk" | "decreases_risk";
}

export interface CounterfactualItem {
  feature: string;
  label: string;
  fromValue: number;
  toValue: number;
  projectedScore: number;
  deltaScore: number;
  change: string;
}

export interface MlScoreResult {
  txId: string;
  riskScore: number;
  ruleBaselineScore: number;
  tier: RiskTier;
  escalateToAgent: boolean;
  modelEngine: string;
  modelVersion: string;
  scoringSource: "ml_microservice" | "heuristic_fallback";
  latencyMs: number;
  scoreOnlyMs: number;
  explanation: {
    explainer: string;
    baseScore: number;
    shapFactors: ShapFactor[];
    counterfactuals: CounterfactualItem[];
  };
}

export interface PiiMaskResult {
  maskedText: string;
  originalPreview: string;
  tokenCount: number;
  categoriesMasked: string[];
  tokenMap: Record<string, string>;
}

export interface GraphNode {
  id: string;
  label: string;
  maskedLabel: string;
  role: "sender" | "beneficiary" | "mule_hub" | "cashout" | "linked_account" | "device";
  hop: 0 | 1 | 2;
  riskScore: number;
  txCount: number;
  totalVolume: number;
  flagged: boolean;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  amount: number;
  count: number;
  relation: "UPI_PAY" | "LAYER_HOP" | "CASHOUT" | "SHARED_DEVICE";
  timestamp: string;
}

export interface MuleGraphResult {
  rootVpa: string;
  maskedRootVpa: string;
  ringDetected: boolean;
  ringScore: number;
  fanIn1h: number;
  passThroughRatio: number;
  sharedDeviceAccounts: number;
  totalSuspiciousVolume: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
  summary: string;
}

export interface PolicyCitation {
  id: string;
  sourceFile: string;
  document: string;
  circularId: string;
  clause: string;
  text: string;
  bm25Score: number;
  vectorScore: number;
  rerankScore: number;
}

export interface AgentTraceStep {
  step: number;
  node: string;
  status: "completed" | "waiting_human" | "skipped";
  durationMs: number;
  summary: string;
  toolOutputPreview?: string;
  timestamp: string;
}

export interface BilingualNudge {
  englishTitle: string;
  englishBody: string;
  hindiTitle: string;
  hindiBody: string;
  cooldownSeconds: number;
  riskReasons: string[];
}

export interface InvestigationCase {
  caseId: string;
  createdAt: string;
  updatedAt: string;
  event: UpiEvent;
  score: MlScoreResult;
  status: CaseStatus;
  piiRedaction?: PiiMaskResult;
  muleGraph?: MuleGraphResult;
  citations: PolicyCitation[];
  faithfulnessScore: number;
  agentTrace: AgentTraceStep[];
  agentLatencyMs: number;
  llmSource: "claude_api" | "grounded_local_synthesizer";
  narrativeSummary: string;
  recommendedAction: string;
  bilingualNudge: BilingualNudge;
  humanApproval?: {
    required: boolean;
    approvedBy?: string;
    decision?: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE";
    notes?: string;
    decidedAt?: string;
  };
  dispute?: {
    reportedAt: string;
    reason: string;
    channel: "USER_APP_DISPUTE";
  };
  strExportedAt?: string;
}

export interface AuditEntry {
  auditId: string;
  timestamp: string;
  caseId: string;
  txId: string;
  actor: string;
  action: string;
  details: string;
  citedCirculars: string[];
  piiMasked: boolean;
}

export interface MetricsResponse {
  evaluation: {
    generatedAt: string;
    dataDisclaimer?: string;
    dataset: {
      name: string;
      totalRows: number;
      splitMethod?: string;
      trainRows: number;
      valRows?: number;
      testRows: number;
      fraudRatePct: number;
    };
    thresholdTuning?: {
      tNudge: number;
      tHold: number;
      strategy: string;
    };
    model: {
      engine: string;
      version: string;
      prAuc: number;
      ruleBaselinePrAuc: number;
      prAucLift: number;
      rocAuc: number;
      recallAt80Precision: number;
      ruleRecallAt80Precision: number;
    };
    modelComparison?: Array<{
      model: string;
      prAuc: number;
      rocAuc: number;
      recallAt80Precision: number;
      brierScore: number;
      modelScoringP95Ms: number;
    }>;
    paysimCoreAblation?: {
      featuresUsed: string[];
      prAuc: number;
      rocAuc: number;
      recallAt80Precision: number;
      realKagglePaysim?: {
        status: string;
        note?: string;
        csvPath?: string;
        rowsTotalCsv?: number;
        rowsUsedTransferCashOut?: number;
        rowsExcludedZeroFraud?: number;
        fraudByType?: Record<string, { rows: number; fraud: number }>;
        fraudCountTotal?: number;
        fraudCountTest?: number;
        fraudRateTestPct?: number;
        splitMethod?: string;
        engine?: string;
        preSettlementOnly?: {
          features: string[];
          prAuc: number;
          rocAuc: number;
          recallAt80Precision: number;
        };
        withPostSettlementNewBalanceOrigLeakyDiagnostic?: {
          features: string[];
          prAuc: number;
          rocAuc: number;
          recallAt80Precision: number;
          warning: string;
        };
      };
    };
    leaveOneTypologyOut?: Array<{
      heldOut: string;
      excludedTrainRows: number;
      testUnseenCount: number;
      fullModelRecallAtTHold: number;
      unseenRecallAtTHold: number;
      dropPtsAtTHold: number;
      unseenRecallAtTNudge: number;
      seenFraudRecallAtTHold: number;
      overallPrAuc: number;
    }>;
    bootstrapCIs?: {
      iterations: number;
      testFraudCount: number;
      hgbPrAuc: { mean: number; ci95Low: number; ci95High: number };
      lrPrAuc: { mean: number; ci95Low: number; ci95High: number };
      deltaHgbMinusLrPrAuc: { mean: number; ci95Low: number; ci95High: number };
      hgbRecallAtTHold: { mean: number; ci95Low: number; ci95High: number };
      note: string;
    };
    calibration?: {
      decision?: string;
      note?: string;
      raw: {
        brierScore: number;
        ece: number;
        bins: Array<{
          bin: string;
          count: number;
          meanPredictedProb: number;
          empiricalFraudRate: number;
          gap: number;
        }>;
      };
      plattSigmoidValFit: {
        brierScore: number;
        ece: number;
        bins: Array<{
          bin: string;
          count: number;
          meanPredictedProb: number;
          empiricalFraudRate: number;
          gap: number;
        }>;
      };
    };
    featureImportanceVsShap?: Array<{
      feature: string;
      label: string;
      permutationPrAucDrop: number;
      meanAbsShapLogOdds: number;
    }>;
    misleadingExplanationExample?: {
      caseType: string;
      typology: string;
      trueLabel: number;
      predictedProb: number;
      topAttributions: Array<{
        feature: string;
        label: string;
        value: number;
        contribution: number;
        direction: string;
      }>;
      lesson: string;
    };
    latency: {
      mlP50Ms: number;
      mlP95Ms: number;
      endToEndWithShapP50Ms?: number;
      endToEndWithShapP95Ms?: number;
      targetSlaMs: number;
      note?: string;
    };
    routing: {
      tNudge?: number;
      tHold?: number;
      allowRatePct: number;
      nudgeRatePct: number;
      holdEscalationRatePct: number;
      confusionCounts?: {
        totalTest: number;
        testFraud: number;
        testLegit: number;
        allowCount: number;
        nudgeCount: number;
        holdCount: number;
        holdTruePositives: number;
        holdFalsePositives: number;
        nudgeTruePositives: number;
        nudgeFalsePositives: number;
        missedFraudAllowed: number;
        escalationRatePct: number;
      };
    };
    rag: {
      evalQueriesTotal?: number;
      answerableQueries?: number;
      unanswerableQueries?: number;
      hitRateAt1?: number;
      hitRateAt3: number;
      mrrAt3?: number;
      faithfulnessMethod?: string;
      meanFaithfulness: number;
      unanswerableAbstentionRate?: number;
      answerableFalseAbstentionRate?: number;
      corpusChunks: number;
      backend: string;
    };
    agent: {
      toolCallSuccessRate: number;
      piiMaskingEnforced: boolean;
      humanApprovalGateEnforced: boolean;
    };
  } | null;
  hardEval?: {
    engine: string;
    cleanPrAuc: {
      tunedRule: number;
      logisticRegression: number;
      boostedModel: number;
    };
    hardNoisy5Seed: {
      seeds: number[];
      labelNoiseRate: number;
      extraFraudGenerators: string[];
      tunedRuleMean: number;
      tunedRuleStd: number;
      logisticRegressionMean: number;
      logisticRegressionStd: number;
      boostedModelMean: number;
      boostedModelStd: number;
    };
    dropCleanToHardPrAuc: number;
    hardThresholdReports: Array<{
      threshold: number;
      precision: number;
      recall: number;
      confusionMatrix: { tp: number; fp: number; tn: number; fn: number };
      alertsPer10kTx: number;
    }>;
    costAnalysisHard: {
      assumptions: { costMissedFraudInr: number; costFalseHoldInr: number };
      selectionSplit?: string;
      evaluationSplit?: string;
      optimalThreshold: number;
      valExpectedLossPer10kInr?: number;
      minExpectedLossPer10kInr: number;
      testFpAtOptimal?: number;
      testFnAtOptimal?: number;
      curve: Array<{
        threshold: number;
        expectedLossPer10kInr: number;
        fp: number;
        fn: number;
      }>;
    };
  } | null;
  loadTest?: {
    totalRequests: number;
    concurrency: number;
    succeeded201: number;
    errorRatePct: number;
    throughputReqPerSec: number;
    durationSec: number;
    latencyMs: { p50: number; p95: number; p99: number };
    mode: string;
  } | null;
  feedback?: {
    totalLabels: number;
    confirmedFraudLabels: number;
    releasedFalsePositiveLabels: number;
    readyForRetrainThreshold: number;
    readyForRetrain: boolean;
    format: string;
  } | null;
  liveSession: {
    totalScored: number;
    allowCount: number;
    nudgeCount: number;
    holdCount: number;
    approvedFreezeCount: number;
    releasedFalsePositiveCount: number;
    avgMlLatencyMs: number;
    avgFaithfulness: number | null;
  };
  drift: {
    engine: string;
    sampleCount: number;
    overallStatus: "healthy" | "warning" | "drifted" | "unavailable";
    maxPsi: number | null;
    avgPsi?: number | null;
    recommendation: string;
    features: Array<{
      feature: string;
      label: string;
      psi: number;
      meanShiftZ: number;
      baselineMean: number;
      currentMean: number;
      status: string;
    }>;
  };
}
