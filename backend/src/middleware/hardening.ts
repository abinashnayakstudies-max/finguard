import crypto from "crypto";
import { NextFunction, Request, Response } from "express";

/**
 * Attaches an X-Request-Id header and emits structured single-line JSON logs
 * suitable for Render / Datadog / CloudWatch log aggregation.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const incomingId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"].trim() : "";
  const safeIncoming = /^[a-zA-Z0-9._-]{1,64}$/.test(incomingId) ? incomingId : "";
  const reqId = safeIncoming || `fg-${crypto.randomBytes(6).toString("hex")}`;
  res.setHeader("X-Request-Id", reqId);
  (req as Request & { reqId?: string }).reqId = reqId;

  const start = performance.now();
  res.on("finish", () => {
    // Skip noisy SSE stream keep-alive close logs during tests
    if (process.env.SUPPRESS_REQUEST_LOGS === "true") return;
    const entry = {
      ts: new Date().toISOString(),
      level: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      reqId,
      method: req.method,
      // Omit query string so short-lived SSE stream tickets are never written to logs
      path: req.path,
      status: res.statusCode,
      durationMs: Number((performance.now() - start).toFixed(2)),
    };
    console.log(JSON.stringify(entry));
  });
  next();
}

interface Bucket {
  timestamps: number[];
}

/**
 * Zero-dependency in-memory sliding-window rate limiter.
 * Returns HTTP 429 + Retry-After when a client exceeds `max` requests per `windowMs`.
 */
export function createRateLimiter(opts: { windowMs: number; max: number; name?: string }) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV !== "production" && process.env.DISABLE_RATE_LIMIT === "true") {
      next();
      return;
    }
    const now = Date.now();
    const key = `${opts.name ?? "global"}:${req.ip || req.socket.remoteAddress || "unknown"}`;
    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < opts.windowMs);

    if (bucket.timestamps.length >= opts.max) {
      const oldest = bucket.timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((opts.windowMs - (now - oldest)) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: "Too many requests. Please slow down and try again.",
        retryAfterSec,
      });
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);

    // Prune expired buckets before evicting active keys
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (!v.timestamps.some((t) => now - t < opts.windowMs)) {
          buckets.delete(k);
        }
      }
      if (buckets.size > 5000) {
        const firstKey = buckets.keys().next().value;
        if (firstKey) buckets.delete(firstKey);
      }
    }
    next();
  };
}

/** Wraps async Express 4 route handlers so rejected promises reach `errorHandler`. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/** Terminal JSON error handler — never leaks stack traces to clients. */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const reqId = (req as Request & { reqId?: string }).reqId;
  if (process.env.SUPPRESS_REQUEST_LOGS !== "true") {
    console.error(JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      reqId,
      message: err instanceof Error ? err.message : "Unhandled server error",
    }));
  }
  if (res.headersSent) return;
  res.status(500).json({ error: "Internal server error.", requestId: reqId });
}
