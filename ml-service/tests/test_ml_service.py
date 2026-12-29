"""Comprehensive unit tests for FinGuard ML, SHAP, counterfactuals, drift, and hybrid RAG.

Calls FastAPI handlers and core modules directly so tests run deterministically
and fast across Python versions without event-loop hangs.
"""

from pathlib import Path
import sys
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.features import (  # noqa: E402
    FEATURE_NAMES,
    extract_feature_dict,
    is_near_structuring_threshold,
    static_rule_score,
    vectorize,
)
from app.model import load_model_bundle  # noqa: E402
from app.explain import explain_prediction  # noqa: E402
from app.drift import evaluate_drift  # noqa: E402
from app.rag import HybridPolicyRAG, evaluate_rag_benchmark  # noqa: E402
from app.main import _startup, score_transaction, ScoreRequest, drift_check, DriftRequest, rag_query, RagQueryRequest, get_metrics  # noqa: E402


def _make_normal_event(**overrides):
    base = {
        "txId": "tx-normal-1",
        "amount": 450.0,
        "senderAvgAmount30d": 1200.0,
        "oldBalanceOrig": 45000.0,
        "hourOfDay": 14,
        "txVelocity10m": 1,
        "txVelocity1h": 2,
        "isNewPayee": False,
        "payeeFanIn1h": 2,
        "payeePassThroughRatio": 0.15,
        "deviceAccountCount": 1,
        "simSwapHoursAgo": 500.0,
        "screenShareActive": False,
        "isCollectRequest": False,
        "payeeRiskPrior": 0.04,
        "geoVelocityKmh": 12.0,
        "includeExplanation": True,
    }
    base.update(overrides)
    return base


def _make_mule_event(**overrides):
    base = {
        "txId": "tx-mule-1",
        "amount": 24800.0,
        "senderAvgAmount30d": 1500.0,
        "oldBalanceOrig": 26500.0,
        "hourOfDay": 2,
        "txVelocity10m": 6,
        "txVelocity1h": 11,
        "isNewPayee": True,
        "payeeFanIn1h": 16,
        "payeePassThroughRatio": 0.94,
        "deviceAccountCount": 5,
        "simSwapHoursAgo": 8.0,
        "screenShareActive": True,
        "isCollectRequest": True,
        "payeeRiskPrior": 0.82,
        "geoVelocityKmh": 650.0,
        "includeExplanation": True,
    }
    base.update(overrides)
    return base


def test_feature_extraction_and_structuring_flag():
    assert is_near_structuring_threshold(9800.0) == 1.0
    assert is_near_structuring_threshold(24500.0) == 1.0
    assert is_near_structuring_threshold(49200.0) == 1.0
    assert is_near_structuring_threshold(500.0) == 0.0
    assert is_near_structuring_threshold(10000.0) == 0.0

    feats = extract_feature_dict(_make_mule_event())
    vec = vectorize(feats)
    assert len(vec) == len(FEATURE_NAMES)
    assert all(np.isfinite(v) for v in vec)
    assert feats["is_night_tx"] == 1.0
    assert feats["near_threshold_structuring"] == 1.0
    assert 0.0 <= static_rule_score(feats) <= 0.99


def test_model_scores_normal_low_and_mule_high():
    _startup()
    normal_res = score_transaction(ScoreRequest(**_make_normal_event()))
    mule_res = score_transaction(ScoreRequest(**_make_mule_event()))

    assert normal_res["tier"] == "ALLOW"
    assert normal_res["escalateToAgent"] is False
    assert normal_res["riskScore"] < 0.55

    assert mule_res["tier"] == "HOLD"
    assert mule_res["escalateToAgent"] is True
    assert mule_res["riskScore"] >= 0.70
    assert mule_res["scoreOnlyMs"] < 35.0


def test_shap_and_counterfactuals_consistency():
    bundle, stats = load_model_bundle()
    feats = extract_feature_dict(_make_mule_event())
    exp = explain_prediction(bundle["model"], feats, stats, top_k=6)

    assert len(exp["shapFactors"]) == 6
    assert all(f["direction"] in {"increases_risk", "decreases_risk"} for f in exp["shapFactors"])
    assert len(exp["counterfactuals"]) >= 1
    assert all(0.0 <= cf["projectedScore"] <= 1.0 for cf in exp["counterfactuals"])

    # Benign event should require no intervention
    safe_feats = extract_feature_dict(_make_normal_event())
    safe_exp = explain_prediction(bundle["model"], safe_feats, stats, top_k=6)
    assert safe_exp["counterfactuals"][0]["feature"] == "none"


def test_drift_monitor_detects_insufficient_and_shifted_batches():
    _, stats = load_model_bundle()

    too_small = evaluate_drift(stats, [extract_feature_dict(_make_normal_event()) for _ in range(3)])
    assert too_small["sampleCount"] == 3
    assert too_small["overallStatus"] == "unavailable"
    assert too_small["maxPsi"] is None

    # Severely shifted batch (including out-of-range values) must clip & flag drift
    extreme = [extract_feature_dict(_make_mule_event(amount=500000.0, payeeFanIn1h=100, payeePassThroughRatio=0.99)) for _ in range(40)]
    extreme_res = evaluate_drift(stats, extreme)
    assert extreme_res["overallStatus"] == "drifted"
    assert extreme_res["maxPsi"] >= 0.25

    # Severely shifted batch (all extreme mule events) must flag drift
    shifted = [extract_feature_dict(_make_mule_event(amount=90000.0, payeeFanIn1h=30, payeePassThroughRatio=0.99)) for _ in range(40)]
    res = drift_check(DriftRequest(events=[_make_mule_event(amount=90000.0, payeeFanIn1h=30, payeePassThroughRatio=0.99) for _ in range(40)]))
    assert res["sampleCount"] == 40
    assert res["maxPsi"] >= 0.25
    assert res["overallStatus"] == "drifted"
    assert len(res["driftedFeatures"]) >= 1
    assert len(res["features"]) <= 8
    assert evaluate_drift(stats, shifted)["overallStatus"] == "drifted"


def test_rag_hybrid_search_and_faithfulness():
    rag = HybridPolicyRAG()
    report = evaluate_rag_benchmark(rag)
    assert report["corpusChunks"] >= 10
    assert report["hitRateAt3"] >= 0.9
    assert report["meanFaithfulness"] >= 0.8

    # Query via FastAPI handler
    qres = rag_query(RagQueryRequest(query="Can an AI agent permanently freeze an account without human approval?", topK=3))
    assert len(qres["results"]) == 3
    assert any("rbi_fraud_risk_management_2024.md" in r["sourceFile"] for r in qres["results"])

    # Unrelated claim must have lower faithfulness than exact policy wording
    low = rag.verify_faithfulness("quantum blockchain unicorn spaceship bananas", qres["results"])
    high = rag.verify_faithfulness("No automated model or AI agent may execute a permanent account freeze without human review", qres["results"])
    assert high > low


def test_no_raw_amount_shortcut_bias():
    _startup()
    # Large legitimate daytime rent/tuition transfers to known payees must NOT trigger HOLD
    tuition = score_transaction(
        ScoreRequest(**_make_normal_event(amount=45000.0, senderAvgAmount30d=2000.0, oldBalanceOrig=150000.0))
    )
    rent = score_transaction(
        ScoreRequest(**_make_normal_event(amount=85000.0, senderAvgAmount30d=2000.0, oldBalanceOrig=180000.0, hourOfDay=12))
    )
    assert tuition["riskScore"] < 0.55 and tuition["tier"] == "ALLOW", tuition
    assert rent["riskScore"] < 0.55 and rent["tier"] == "ALLOW", rent

    # Low-value behavioral scams (screen-share + collect + mule hub) MUST still be caught
    micro_scam = score_transaction(
        ScoreRequest(
            **_make_normal_event(
                amount=499.0,
                hourOfDay=2,
                isNewPayee=True,
                isCollectRequest=True,
                screenShareActive=True,
                payeeFanIn1h=16,
                payeePassThroughRatio=0.92,
                deviceAccountCount=4,
                payeeRiskPrior=0.78,
            )
        )
    )
    assert micro_scam["riskScore"] >= 0.70 and micro_scam["tier"] == "HOLD", micro_scam


def test_saved_evaluation_metrics_contract():
    m = get_metrics()
    assert m["model"]["prAuc"] > m["model"]["ruleBaselinePrAuc"]
    assert m["latency"]["mlP95Ms"] < m["latency"]["targetSlaMs"]
    assert m["latency"]["endToEndWithShapP95Ms"] > m["latency"]["mlP95Ms"]
    assert m["routing"]["confusionCounts"]["totalTest"] > 0
    assert m["calibration"]["raw"]["brierScore"] >= 0.0
    assert m["rag"]["evalQueriesTotal"] == 40
    assert m["rag"]["faithfulnessMethod"] == "lexical_token_overlap"
    assert m["rag"]["hitRateAt3"] >= 0.9
    assert len(m["modelComparison"]) >= 4
    assert isinstance(m["leaveOneTypologyOut"], list) and len(m["leaveOneTypologyOut"]) == 5
    assert "ci95Low" in m["bootstrapCIs"]["deltaHgbMinusLrPrAuc"]
    assert m["calibration"]["decision"] in {"kept_raw", "platt_recommended"}
    assert m["misleadingExplanationExample"] is not None
