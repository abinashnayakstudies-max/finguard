"""Unit tests for FinGuard ML, SHAP, drift, and hybrid RAG service."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.rag import HybridPolicyRAG, evaluate_rag_benchmark  # noqa: E402


def test_rag_benchmark_accuracy():
    rag = HybridPolicyRAG()
    report = evaluate_rag_benchmark(rag)
    assert report["corpusChunks"] >= 10
    assert report["hitRateAt3"] >= 0.8
    assert report["meanFaithfulness"] > 0.5


def test_score_endpoint_escalates_mule_event():
    with TestClient(app) as client:
        resp = client.post(
            "/score",
            json={
                "txId": "tx-test-mule",
                "amount": 24800,
                "senderAvgAmount30d": 1500,
                "oldBalanceOrig": 26500,
                "hourOfDay": 2,
                "txVelocity10m": 6,
                "txVelocity1h": 11,
                "isNewPayee": True,
                "payeeFanIn1h": 16,
                "payeePassThroughRatio": 0.94,
                "deviceAccountCount": 5,
                "simSwapHoursAgo": 8,
                "screenShareActive": True,
                "isCollectRequest": True,
                "payeeRiskPrior": 0.82,
                "geoVelocityKmh": 650,
                "includeExplanation": True,
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["riskScore"] >= 0.72
        assert data["tier"] == "HOLD"
        assert data["escalateToAgent"] is True
        assert data["scoreOnlyMs"] < 35.0
        assert len(data["explanation"]["shapFactors"]) >= 3
        assert len(data["explanation"]["counterfactuals"]) >= 1
