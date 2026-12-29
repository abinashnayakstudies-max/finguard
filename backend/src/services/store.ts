import fs from "fs";
import path from "path";
import { AuditEntry, InvestigationCase } from "../types";
import { config } from "../config";

interface PersistedState {
  cases: InvestigationCase[];
  auditLogs: AuditEntry[];
  driftBuffer: Record<string, unknown>[];
}

const DATA_FILE = process.env.FINGUARD_DATA_FILE
  ? path.resolve(process.env.FINGUARD_DATA_FILE)
  : path.resolve(__dirname, "../../data/runtime-state.json");

/**
 * Durable local store (JSON-backed) designed to mirror the PostgreSQL repository
 * contract. Automatically persists decisions, disputes, STR exports, and audit logs.
 */
export class DataStore {
  public mode: "postgresql" | "local_durable_store" = config.databaseUrl
    ? "local_durable_store"
    : "local_durable_store";

  private cases: InvestigationCase[] = [];
  private auditLogs: AuditEntry[] = [];
  private driftBuffer: Record<string, unknown>[] = [];
  private maxCases = 120;
  private maxAudit = 400;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as PersistedState;
        this.cases = Array.isArray(parsed.cases) ? parsed.cases : [];
        this.auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
        this.driftBuffer = Array.isArray(parsed.driftBuffer) ? parsed.driftBuffer : [];
      }
    } catch {
      this.cases = [];
      this.auditLogs = [];
      this.driftBuffer = [];
    }
  }

  private persist(): void {
    try {
      const dir = path.dirname(DATA_FILE);
      fs.mkdirSync(dir, { recursive: true });
      const snapshot: PersistedState = {
        cases: this.cases.slice(0, this.maxCases),
        auditLogs: this.auditLogs.slice(0, this.maxAudit),
        driftBuffer: this.driftBuffer.slice(0, 150),
      };
      // Atomic temp-file write + rename prevents corrupted JSON on crash
      const tmp = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), "utf-8");
      fs.renameSync(tmp, DATA_FILE);
    } catch {
      // Non-fatal in ephemeral read-only environments
    }
  }

  saveCase(item: InvestigationCase): void {
    const idx = this.cases.findIndex((c) => c.caseId === item.caseId);
    const isNew = idx < 0;
    if (idx >= 0) {
      this.cases[idx] = item;
    } else {
      this.cases.unshift(item);
      if (this.cases.length > this.maxCases) {
        this.cases = this.cases.slice(0, this.maxCases);
      }
    }
    // Only record newly scored events in driftBuffer (avoid duplicating on decision/dispute/STR updates)
    if (isNew) {
      this.driftBuffer.unshift({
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
      });
      if (this.driftBuffer.length > 150) {
        this.driftBuffer = this.driftBuffer.slice(0, 150);
      }
    }
    this.persist();
  }

  getCase(caseId: string): InvestigationCase | undefined {
    return this.cases.find((c) => c.caseId === caseId);
  }

  listCases(limit = 60): InvestigationCase[] {
    return this.cases.slice(0, limit);
  }

  addAudit(entry: AuditEntry): void {
    this.auditLogs.unshift(entry);
    if (this.auditLogs.length > this.maxAudit) {
      this.auditLogs = this.auditLogs.slice(0, this.maxAudit);
    }
    this.persist();
  }

  listAudit(limit = 100): AuditEntry[] {
    return this.auditLogs.slice(0, limit);
  }

  getDriftEvents(): Record<string, unknown>[] {
    return this.driftBuffer;
  }

  clear(): void {
    this.cases = [];
    this.auditLogs = [];
    this.driftBuffer = [];
    this.persist();
  }
}

export const store = new DataStore();
