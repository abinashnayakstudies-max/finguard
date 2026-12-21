import express from "express";
import cors from "cors";
import { config } from "./config";
import { requestLogger } from "./middleware/hardening";
import { apiRouter, processAndBroadcastScenario } from "./routes/api";
import { store } from "./services/store";

// Fail fast in production if AUTH_SECRET is missing or left at the dev fallback
if (
  config.nodeEnv === "production" &&
  (!process.env.AUTH_SECRET || process.env.AUTH_SECRET === "change-this-in-production" || process.env.AUTH_SECRET.length < 16)
) {
  console.error("FATAL: AUTH_SECRET must be set to a strong secret (16+ chars) when NODE_ENV=production.");
  process.exit(1);
}

const app = express();

app.use(requestLogger);

app.use(
  cors({
    origin: config.corsOrigin === "*" ? true : [config.corsOrigin, "http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({
    name: "FinGuard API",
    tagline: "Explainable, human-in-the-loop UPI fraud detection, mule-ring investigation, and compliance reporting.",
    endpoints: [
      "GET  /api/health",
      "GET  /api/stream (SSE)",
      "GET  /api/cases",
      "GET  /api/cases/:caseId",
      "POST /api/simulate/trigger",
      "POST /api/simulate/toggle",
      "POST /api/cases/:caseId/decision",
      "POST /api/cases/:caseId/dispute",
      "GET  /api/cases/:caseId/str",
      "POST /api/policy/chat",
      "GET  /api/audit",
      "GET  /api/metrics",
    ],
  });
});

app.use("/api", apiRouter);

async function seedIfEmpty() {
  if (store.listCases(5).length > 0) return;
  // Seed a rich realistic mix so the dashboard immediately tells the full FinGuard story
  await processAndBroadcastScenario("normal");
  await processAndBroadcastScenario("social_engineering");
  await processAndBroadcastScenario("structuring");
  await processAndBroadcastScenario("sim_swap");
  await processAndBroadcastScenario("mule_ring");
}

app.listen(config.port, async () => {
  console.log(`FinGuard backend listening on http://localhost:${config.port}`);
  await seedIfEmpty();
  console.log(`Seeded ${store.listCases(20).length} initial UPI cases.`);
});
