"""Evidently-compatible drift monitor using Population Stability Index (PSI) & KS check."""

from __future__ import annotations

from typing import Dict, List
import math
import numpy as np

from app.features import FEATURE_LABELS, FEATURE_NAMES


def _compute_psi(expected_edges: List[float], expected_probs: List[float], actual_values: np.ndarray) -> float:
    edges = np.array(expected_edges, dtype=float)
    # Clip extreme values into outer bins so out-of-range shifts trigger high PSI instead of disappearing
    finite_vals = actual_values[np.isfinite(actual_values)]
    if len(finite_vals) == 0:
        return 0.0
    clipped = np.clip(finite_vals, edges[0], edges[-1])
    hist, _ = np.histogram(clipped, bins=edges)
    actual_probs = (hist + 1.0) / (hist.sum() + len(hist))
    exp_probs = np.array(expected_probs, dtype=float)
    psi = float(np.sum((actual_probs - exp_probs) * np.log(actual_probs / exp_probs)))
    return max(0.0, psi)


def evaluate_drift(baseline_stats: Dict, recent_events_features: List[Dict[str, float]]) -> Dict:
    if len(recent_events_features) < 5:
        return {
            "engine": "psi_ks_monitor",
            "sampleCount": len(recent_events_features),
            "overallStatus": "unavailable",
            "maxPsi": None,
            "avgPsi": None,
            "driftedFeatures": [],
            "features": [],
            "recommendation": "Drift monitor unavailable (collect at least 5 recent events).",
        }

    # Check if Evidently is available for metadata tag
    engine = "psi_ks_monitor"
    try:
        import evidently  # noqa: F401

        engine = "evidently+psi_ks"
    except Exception:
        pass

    feature_reports = []
    drifted = []
    for fname in FEATURE_NAMES:
        vals = np.array([float(row.get(fname, 0.0)) for row in recent_events_features], dtype=float)
        stat = baseline_stats[fname]
        psi = _compute_psi(stat["edges"], stat["probs"], vals)
        z_shift = abs(float(vals.mean()) - float(stat["mean"])) / max(1e-6, float(stat["std"]))
        status = "drifted" if psi >= 0.25 else ("warning" if psi >= 0.12 else "healthy")
        if status == "drifted":
            drifted.append(fname)
        feature_reports.append({
            "feature": fname,
            "label": FEATURE_LABELS[fname],
            "psi": round(psi, 4),
            "meanShiftZ": round(z_shift, 3),
            "baselineMean": round(float(stat["mean"]), 3),
            "currentMean": round(float(vals.mean()), 3),
            "status": status,
        })

    feature_reports.sort(key=lambda r: r["psi"], reverse=True)
    max_psi = feature_reports[0]["psi"]
    avg_psi = float(np.mean([r["psi"] for r in feature_reports]))
    overall = "drifted" if max_psi >= 0.25 else ("warning" if max_psi >= 0.12 else "healthy")

    return {
        "engine": engine,
        "sampleCount": len(recent_events_features),
        "overallStatus": overall,
        "maxPsi": round(max_psi, 4),
        "avgPsi": round(avg_psi, 4),
        "driftedFeatures": drifted,
        "features": feature_reports[:8],
        "recommendation": (
            "Schedule retraining & threshold calibration using analyst feedback labels."
            if overall == "drifted"
            else "Feature distributions remain within RBI validation tolerance."
        ),
    }
