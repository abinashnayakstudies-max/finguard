import express from "express";
import cors from "cors";
import { config } from "./config";
import { errorHandler, requestLogger } from "./middleware/hardening";
import { apiRouter, processAndBroadcastScenario } from "./routes/api";
import { store } from "./services/store";

const KNOWN_DEV_SECRETS = new Set([
  "change-this-in-production",
  "finguard-local-dev-secret-change-in-production",
]);

// Fail fast in production if AUTH_SECRET is missing or left at a known dev fallback
if (
  config.nodeEnv === "production" &&
  (!process.env.AUTH_SECRET ||
    KNOWN_DEV_SECRETS.has(process.env.AUTH_SECRET.trim()) ||
    process.env.AUTH_SECRET.trim().length < 16)
) {
  console.error("FATAL: AUTH_SECRET must be set to a strong secret (16+ chars) when NODE_ENV=production.");
  process.exit(1);
}

const app = express();
app.disable("x-powered-by");
if (config.nodeEnv === "production") {
  // Trust Render / reverse-proxy X-Forwarded-For so rate limiting keys per client IP
  app.set("trust proxy", 1);
}

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(requestLogger);

const allowedOrigins = new Set(
  config.corsOrigin
    .split(",")
    .map((o) => o.trim())
    .filter((o) => o && o !== "*")
);
if (config.nodeEnv !== "production") {
  allowedOrigins.add("http://localhost:5173");
  allowedOrigins.add("http://127.0.0.1:5173");
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: allowedOrigins.size > 0,
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({
    name: "FinGuard API",
    tagline: "Explainable, human-in-the-loop UPI fraud detection, mule-ring investigation, and compliance reporting.",
    endpoints: [
      "GET  /api/health",
      "POST /api/auth/otp/send",
      "POST /api/auth/otp/verify",
      "POST /api/auth/register",
      "POST /api/auth/login",
      "GET  /api/auth/me (auth)",
      "POST /api/auth/stream-ticket (auth)",
      "GET  /api/stream?ticket=... (SSE, auth)",
      "GET  /api/cases (auth)",
      "GET  /api/cases/:caseId (auth)",
      "POST /api/check",
      "POST /api/simulate/trigger (auth)",
      "POST /api/simulate/toggle (auth)",
      "POST /api/cases/:caseId/decision (auth, officer for freeze)",
      "POST /api/cases/:caseId/dispute (auth)",
      "GET  /api/cases/:caseId/str (auth)",
      "POST /api/policy/chat (auth)",
      "GET  /api/audit (auth)",
      "GET  /api/feedback/stats (auth)",
      "GET  /api/feedback/export (officer)",
      "GET  /api/metrics",
    ],
  });
});

app.use("/api", apiRouter);
app.use(errorHandler);

async function seedIfEmpty() {
  if (store.listCases(5).length > 0) return;
  // Seed a rich realistic mix so the dashboard immediately tells the full FinGuard story
  await processAndBroadcastScenario("normal");
  await processAndBroadcastScenario("social_engineering");
  await processAndBroadcastScenario("structuring");
  await processAndBroadcastScenario("sim_swap");
  await processAndBroadcastScenario("mule_ring");
}

const server = app.listen(config.port, async () => {
  console.log(`FinGuard backend listening on http://localhost:${config.port}`);
  await seedIfEmpty();
  console.log(`Seeded ${store.listCases(20).length} initial UPI cases.`);
});

const shutdown = (signal: string) => {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
