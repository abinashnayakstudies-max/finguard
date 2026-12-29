"""FastAPI microservice for FinGuard real-time UPI model scoring, SHAP, drift & hybrid RAG."""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Optional
import hmac
import json
import math
import os
import time

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.drift import evaluate_drift
from app.explain import explain_prediction
from app.features import FEATURE_NAMES, extract_feature_dict, static_rule_score, vectorize
from app.model import ARTIFACTS_DIR, load_model_bundle
from app.rag import HybridPolicyRAG

app = FastAPI(
    title="FinGuard ML & Explainability Service",
    version="1.0.0",
    description="Real-time UPI fraud scoring, SHAP + counterfactuals, drift monitor, and hybrid policy RAG.",
)

_allowed_origins = [
    o.strip() for o in os.getenv("CORS_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Internal-Token"],
)

_INTERNAL_TOKEN = os.getenv("ML_INTERNAL_TOKEN", "").strip()
_TIER_NUDGE = float(os.getenv("TIER_NUDGE_THRESHOLD", "0.55"))
_TIER_HOLD = float(os.getenv("TIER_HOLD_THRESHOLD", "0.70"))


def verify_internal_token(x_internal_token: Optional[str] = Header(default=None)) -> None:
    """Enforce shared internal secret when ML_INTERNAL_TOKEN is configured."""
    if not _INTERNAL_TOKEN:
        return
    if not x_internal_token or not hmac.compare_digest(x_internal_token, _INTERNAL_TOKEN):
        raise HTTPException(status_code=401, detail="Unauthorized internal ML request.")

MODEL_BUNDLE: Dict = {}
BASELINE_STATS: Dict = {}
RAG_ENGINE = HybridPolicyRAG()


@app.on_event("startup")
def _startup() -> None:
    _ensure_loaded()


def _ensure_loaded() -> None:
    global MODEL_BUNDLE, BASELINE_STATS
    if not MODEL_BUNDLE or not BASELINE_STATS:
        MODEL_BUNDLE, BASELINE_STATS = load_model_bundle()


class ScoreRequest(BaseModel):
    txId: Optional[str] = Field(default="tx-live", max_length=64)
    amount: float = Field(..., gt=0, le=100_000_000)
    senderAvgAmount30d: float = Field(default=1200.0, gt=0, le=100_000_000)
    oldBalanceOrig: float = Field(default=25000.0, ge=0, le=1_000_000_000)
    hourOfDay: int = Field(default=14, ge=0, le=23)
    txVelocity10m: float = Field(default=1.0, ge=0, le=10_000)
    txVelocity1h: float = Field(default=2.0, ge=0, le=50_000)
    isNewPayee: bool = False
    payeeFanIn1h: float = Field(default=2.0, ge=0, le=100_000)
    payeePassThroughRatio: float = Field(default=0.2, ge=0.0, le=1.0)
    deviceAccountCount: float = Field(default=1.0, ge=1.0, le=1000)
    simSwapHoursAgo: float = Field(default=720.0, ge=0.0, le=100_000)
    screenShareActive: bool = False
    isCollectRequest: bool = False
    nearThresholdStructuring: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    payeeRiskPrior: float = Field(default=0.05, ge=0.0, le=1.0)
    geoVelocityKmh: float = Field(default=15.0, ge=0.0, le=20_000)
    includeExplanation: bool = True


class DriftRequest(BaseModel):
    events: List[Dict] = Field(..., max_length=200)


class RagQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=400)
    topK: int = Field(default=3, ge=1, le=10)


class VerifyRequest(BaseModel):
    claim: str = Field(..., min_length=1, max_length=2000)
    citations: List[Dict] = Field(..., max_length=10)


def _route_tier(score: float, nudge_t: float = _TIER_NUDGE, hold_t: float = _TIER_HOLD) -> str:
    if score >= hold_t:
        return "HOLD"
    if score >= nudge_t:
        return "NUDGE"
    return "ALLOW"


@app.get("/health")
def health() -> Dict:
    return {
        "status": "ok",
        "modelEngine": MODEL_BUNDLE.get("engine", "unloaded"),
        "modelVersion": MODEL_BUNDLE.get("version", "unknown"),
        "ragBackend": RAG_ENGINE.backend,
        "policyChunks": len(RAG_ENGINE.chunks),
    }


@app.post("/score", dependencies=[Depends(verify_internal_token)])
def score_transaction(req: ScoreRequest) -> Dict:
    _ensure_loaded()
    for val in (
        req.amount, req.senderAvgAmount30d, req.oldBalanceOrig,
        req.txVelocity10m, req.txVelocity1h, req.payeeFanIn1h,
        req.payeePassThroughRatio, req.deviceAccountCount,
        req.simSwapHoursAgo, req.payeeRiskPrior, req.geoVelocityKmh,
    ):
        if not math.isfinite(val):
            raise HTTPException(status_code=422, detail="Numeric feature values must be finite.")
    t0 = time.perf_counter()
    feat_dict = extract_feature_dict(req.model_dump())
    vec = np.array([vectorize(feat_dict)], dtype=float)
    model = MODEL_BUNDLE["model"]
    prob = float(model.predict_proba(vec)[0, 1])
    score_ms = (time.perf_counter() - t0) * 1000.0

    tier = _route_tier(prob)
    rule_prob = static_rule_score(feat_dict)

    explanation = None
    explain_ms = 0.0
    if req.includeExplanation:
        t1 = time.perf_counter()
        explanation = explain_prediction(model, feat_dict, BASELINE_STATS, top_k=6)
        explain_ms = (time.perf_counter() - t1) * 1000.0

    return {
        "txId": req.txId,
        "riskScore": round(prob, 4),
        "ruleBaselineScore": round(rule_prob, 4),
        "tier": tier,
        "escalateToAgent": tier == "HOLD",
        "modelEngine": MODEL_BUNDLE["engine"],
        "modelVersion": MODEL_BUNDLE["version"],
        "latencyMs": round(score_ms + explain_ms, 2),
        "scoreOnlyMs": round(score_ms, 2),
        "features": {k: round(v, 3) for k, v in feat_dict.items()},
        "explanation": explanation,
    }


@app.post("/drift", dependencies=[Depends(verify_internal_token)])
def drift_check(req: DriftRequest) -> Dict:
    _ensure_loaded()
    try:
        feat_rows = [extract_feature_dict(e) for e in req.events]
    except Exception:
        raise HTTPException(status_code=422, detail="Invalid numeric feature value in drift events.")
    return evaluate_drift(BASELINE_STATS, feat_rows)


@app.post("/rag/query", dependencies=[Depends(verify_internal_token)])
def rag_query(req: RagQueryRequest) -> Dict:
    return RAG_ENGINE.search(req.query, top_k=req.topK)


@app.post("/rag/verify", dependencies=[Depends(verify_internal_token)])
def rag_verify(req: VerifyRequest) -> Dict:
    score = RAG_ENGINE.verify_faithfulness(req.claim, req.citations)
    return {"faithfulness": score}


def _read_artifact_json(filename: str) -> Dict:
    p = ARTIFACTS_DIR / filename
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"status": "missing", "message": f"{filename} not found in artifacts."}


@app.get("/metrics", dependencies=[Depends(verify_internal_token)])
def get_metrics() -> Dict:
    return _read_artifact_json("metrics.json")


@app.get("/metrics/hard-eval", dependencies=[Depends(verify_internal_token)])
def get_hard_eval() -> Dict:
    return _read_artifact_json("hard_eval.json")


@app.get("/metrics/load-test", dependencies=[Depends(verify_internal_token)])
def get_load_test() -> Dict:
    return _read_artifact_json("load_test.json")
