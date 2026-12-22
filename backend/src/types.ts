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
  actor: "SYSTEM_ML" | "LANGGRAPH_AGENT" | "HUMAN_ANALYST" | "CUSTOMER" | `USER:${string}`;
  action: string;
  details: string;
  citedCirculars: string[];
  piiMasked: boolean;
}
