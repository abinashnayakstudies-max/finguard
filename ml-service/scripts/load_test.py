"""Concurrent end-to-end HTTP load test against FinGuard backend.

Starts the built Node backend ephemerally (rate limit disabled for throughput benchmarking),
fires concurrent POST /api/check requests across worker threads, and reports real
throughput (req/s), error rate, and p50 / p95 / p99 end-to-end HTTP latencies.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import json
import os
import subprocess
import time
import urllib.request

import numpy as np

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
ARTIFACTS_DIR = REPO_ROOT / "ml-service" / "artifacts"


# Bypass ambient HTTP_PROXY env vars for local loopback benchmarking.
_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _send_one(url: str, payload: bytes) -> tuple[int, float]:
    req = urllib.request.Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    t0 = time.perf_counter()
    try:
        with _OPENER.open(req, timeout=10) as resp:
            _ = resp.read()
            return resp.status, (time.perf_counter() - t0) * 1000.0
    except Exception:
        return 0, (time.perf_counter() - t0) * 1000.0


def main() -> None:
    env = os.environ.copy()
    env.update({
        "PORT": "4011",
        "DISABLE_RATE_LIMIT": "true",
        "SUPPRESS_REQUEST_LOGS": "true",
        "FINGUARD_DATA_FILE": str(ARTIFACTS_DIR / "_load_test_tmp.json"),
        "FINGUARD_FEEDBACK_FILE": str(ARTIFACTS_DIR / "_load_test_fb.jsonl"),
        "ML_SERVICE_URL": "http://127.0.0.1:59998",  # parity scorer fast path
    })
    proc = subprocess.Popen(
        ["node", str(BACKEND_DIR / "dist" / "index.js")],
        cwd=str(BACKEND_DIR),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        # Wait for startup
        ready = False
        for _ in range(40):
            try:
                with _OPENER.open("http://127.0.0.1:4011/api/health", timeout=2) as r:
                    if r.status == 200:
                        ready = True
                        break
            except Exception:
                time.sleep(0.25)
        if not ready:
            raise RuntimeError("Ephemeral backend failed to start for load test.")

        payload = json.dumps({
            "amount": 2400,
            "senderAvgAmount30d": 1600,
            "payeeName": "Load Merchant",
            "payeeVpa": "load@icici",
            "hourOfDay": 15,
            "isNewPayee": False,
        }).encode("utf-8")

        total_reqs = 200
        concurrency = 20
        t_start = time.perf_counter()
        latencies = []
        ok_count = 0
        with ThreadPoolExecutor(max_workers=concurrency) as pool:
            futs = [pool.submit(_send_one, "http://127.0.0.1:4011/api/check", payload) for _ in range(total_reqs)]
            for fut in as_completed(futs):
                code, ms = fut.result()
                latencies.append(ms)
                if code == 201:
                    ok_count += 1
        elapsed = time.perf_counter() - t_start

        report = {
            "totalRequests": total_reqs,
            "concurrency": concurrency,
            "succeeded201": ok_count,
            "errorRatePct": round(((total_reqs - ok_count) / total_reqs) * 100, 2),
            "throughputReqPerSec": round(total_reqs / elapsed, 1),
            "durationSec": round(elapsed, 2),
            "latencyMs": {
                "p50": round(float(np.percentile(latencies, 50)), 2),
                "p95": round(float(np.percentile(latencies, 95)), 2),
                "p99": round(float(np.percentile(latencies, 99)), 2),
            },
            "mode": "node_backend_local_parity_scorer",
        }
        out = ARTIFACTS_DIR / "load_test.json"
        out.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"LOAD TEST: {ok_count}/{total_reqs} ok ({report['errorRatePct']}% err) | {report['throughputReqPerSec']} req/s | p50={report['latencyMs']['p50']}ms p95={report['latencyMs']['p95']}ms p99={report['latencyMs']['p99']}ms")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        for tmp in ("_load_test_tmp.json", "_load_test_fb.jsonl"):
            p = ARTIFACTS_DIR / tmp
            if p.exists():
                p.unlink()


if __name__ == "__main__":
    main()
