import fs from "fs";
import path from "path";
import { InvestigationCase } from "../types";

export interface FeedbackRecord {
  recordedAt: string;
  caseId: string;
  txId: string;
  label: 0 | 1;
  decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE";
  approvedBy: string;
  notes: string;
  predictedProb: number;
  modelVersion: string;
  features: {
    amount: number;
    senderAvgAmount30d: number;
    oldBalanceOrig: number;
    hourOfDay: number;
    txVelocity10m: number;
    txVelocity1h: number;
    isNewPayee: boolean;
    payeeFanIn1h: number;
    payeePassThroughRatio: number;
    deviceAccountCount: number;
    simSwapHoursAgo: number;
    screenShareActive: boolean;
    isCollectRequest: boolean;
    nearThresholdStructuring: number;
    payeeRiskPrior: number;
    geoVelocityKmh: number;
  };
}

function getFeedbackFile(): string {
  return process.env.FINGUARD_FEEDBACK_FILE
    ? path.resolve(process.env.FINGUARD_FEEDBACK_FILE)
    : path.resolve(__dirname, "../../data/feedback_labels.jsonl");
}

/**
 * Append-only analyst feedback store feeding future retraining runs.
 * Maps APPROVED_FREEZE_STR -> label=1 and RELEASED_FALSE_POSITIVE -> label=0.
 */
class FeedbackService {
  recordDecision(
    item: InvestigationCase,
    decision: "APPROVE_FREEZE_STR" | "RELEASE_FALSE_POSITIVE",
    approvedBy: string,
    notes: string
  ): { saved: boolean; record: FeedbackRecord } {
    const rec: FeedbackRecord = {
      recordedAt: new Date().toISOString(),
      caseId: item.caseId,
      txId: item.event.txId,
      label: decision === "APPROVE_FREEZE_STR" ? 1 : 0,
      decision,
      approvedBy,
      notes,
      predictedProb: item.score.riskScore,
      modelVersion: item.score.modelVersion,
      features: {
        amount: item.event.amount,
        senderAvgAmount30d: item.event.senderAvgAmount30d,
        oldBalanceOrig: item.event.oldBalanceOrig,
        hourOfDay: item.event.hourOfDay,
        txVelocity10m: item.event.txVelocity10m,
        txVelocity1h: item.event.txVelocity1h,
        isNewPayee: item.event.isNewPayee,
        payeeFanIn1h: item.event.payeeFanIn1h,
        payeePassThroughRatio: item.event.payeePassThroughRatio,
        deviceAccountCount: item.event.deviceAccountCount,
        simSwapHoursAgo: item.event.simSwapHoursAgo,
        screenShareActive: item.event.screenShareActive,
        isCollectRequest: item.event.isCollectRequest,
        nearThresholdStructuring: item.event.nearThresholdStructuring,
        payeeRiskPrior: item.event.payeeRiskPrior,
        geoVelocityKmh: item.event.geoVelocityKmh,
      },
    };
    let saved = false;
    try {
      const file = getFeedbackFile();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, JSON.stringify(rec) + "\n", "utf-8");
      saved = true;
    } catch {
      saved = false;
    }
    return { saved, record: rec };
  }

  listAll(): FeedbackRecord[] {
    try {
      const file = getFeedbackFile();
      if (!fs.existsSync(file)) return [];
      return fs
        .readFileSync(file, "utf-8")
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as FeedbackRecord);
    } catch {
      return [];
    }
  }

  getStats() {
    const all = this.listAll();
    const positives = all.filter((r) => r.label === 1).length;
    const falsePositivesReleased = all.filter((r) => r.label === 0).length;
    return {
      totalLabels: all.length,
      confirmedFraudLabels: positives,
      releasedFalsePositiveLabels: falsePositivesReleased,
      readyForRetrainThreshold: 50,
      readyForRetrain: all.length >= 50,
      format: "JSONL (ml-service retraining schema)",
    };
  }

  exportJsonl(): string {
    try {
      const file = getFeedbackFile();
      return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
    } catch {
      return "";
    }
  }
}

export const feedbackService = new FeedbackService();
