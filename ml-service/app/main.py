"""FastAPI microservice for FinGuard real-time UPI model scoring, SHAP, drift & hybrid RAG."""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Optional
import json
import time

import numpy as np
from fastapi import FastAPI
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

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
    txId: Optional[str] = "tx-live"
    amount: float = Field(..., gt=0)
    senderAvgAmount30d: float = 1200.0
    oldBalanceOrig: float = 25000.0
    hourOfDay: int = 14
    txVelocity10m: float = 1.0
    txVelocity1h: float = 2.0
    isNewPayee: bool = False
    payeeFanIn1h: float = 2.0
    payeePassThroughRatio: float = 0.2
    deviceAccountCount: float = 1.0
    simSwapHoursAgo: float = 720.0
    screenShareActive: bool = False
    isCollectRequest: bool = False
    nearThresholdStructuring: Optional[float] = None
    payeeRiskPrior: float = 0.05
    geoVelocityKmh: float = 15.0
    includeExplanation: bool = True


class DriftRequest(BaseModel):
    events: List[Dict]


class RagQueryRequest(BaseModel):
    query: str
    topK: int = 3


class VerifyRequest(BaseModel):
    claim: str
    citations: List[Dict]


def _route_tier(score: float, nudge_t: float = 0.55, hold_t: float = 0.70) -> str:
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


@app.post("/score")
def score_transaction(req: ScoreRequest) -> Dict:
    _ensure_loaded()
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


@app.post("/drift")
def drift_check(req: DriftRequest) -> Dict:
    _ensure_loaded()
    feat_rows = [extract_feature_dict(e) for e in req.events]
    return evaluate_drift(BASELINE_STATS, feat_rows)


@app.post("/rag/query")
def rag_query(req: RagQueryRequest) -> Dict:
    return RAG_ENGINE.search(req.query, top_k=req.topK)


@app.post("/rag/verify")
def rag_verify(req: VerifyRequest) -> Dict:
    score = RAG_ENGINE.verify_faithfulness(req.claim, req.citations)
    return {"faithfulness": score}


def _read_artifact_json(filename: str) -> Dict:
    p = ARTIFACTS_DIR / filename
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"status": "missing", "message": f"{filename} not found in artifacts."}


@app.get("/metrics")
def get_metrics() -> Dict:
    return _read_artifact_json("metrics.json")


@app.get("/metrics/hard-eval")
def get_hard_eval() -> Dict:
    return _read_artifact_json("hard_eval.json")


@app.get("/metrics/load-test")
def get_load_test() -> Dict:
    return _read_artifact_json("load_test.json")
