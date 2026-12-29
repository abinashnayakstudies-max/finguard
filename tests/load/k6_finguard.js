import http from "k6/http";
import { check, sleep } from "k6";

// Run with: k6 run tests/load/k6_finguard.js
// Optional override: k6 run -e BASE_URL=https://finguard-backend-fjwr.onrender.com tests/load/k6_finguard.js
const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:4000";

export const options = {
  stages: [
    { duration: "10s", target: 10 },
    { duration: "20s", target: 25 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<350"],
  },
};

export default function () {
  const payload = JSON.stringify({
    amount: Math.floor(Math.random() * 20000) + 250,
    senderAvgAmount30d: 1800,
    payeeName: "LoadTest Merchant",
    payeeVpa: "loadtest@icici",
    hourOfDay: 14,
    isNewPayee: false,
    payeeFanIn1h: 2,
    payeePassThroughRatio: 0.18,
  });

  const res = http.post(`${BASE_URL}/api/check`, payload, {
    headers: { "Content-Type": "application/json" },
    responseCallback: http.expectedStatuses(201, 429),
  });

  check(res, {
    "status is 201 or 429": (r) => r.status === 201 || r.status === 429,
    "has request id": (r) => Boolean(r.headers["X-Request-Id"]),
  });

  sleep(0.2);
}
