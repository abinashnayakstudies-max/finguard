import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  mlServiceUrl: (process.env.ML_SERVICE_URL ?? "http://localhost:8000").replace(/\/$/, ""),
  mlTimeoutMs: Number(process.env.ML_TIMEOUT_MS ?? 350),
  tierNudgeThreshold: Number(process.env.TIER_NUDGE_THRESHOLD ?? 0.35),
  tierHoldThreshold: Number(process.env.TIER_HOLD_THRESHOLD ?? 0.72),
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-20250514",
  databaseUrl: process.env.DATABASE_URL ?? "",
  redisUrl: process.env.REDIS_URL ?? "",
  qdrantUrl: process.env.QDRANT_URL ?? "",
  simulatorDefaultIntervalMs: Number(process.env.SIMULATOR_DEFAULT_INTERVAL_MS ?? 2600),
};
