"""Demonstrate FinGuard PSI drift monitor firing under simulated traffic shift."""

from __future__ import annotations

from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.drift import evaluate_drift  # noqa: E402
from app.features import FEATURE_NAMES  # noqa: E402
from app.model import load_model_bundle  # noqa: E402
from data.generate_data import generate_dataset, generate_hard_dataset  # noqa: E402


def main() -> None:
    _, baseline_stats = load_model_bundle()

    # 1. In-distribution recent window (should be healthy)
    normal_df = generate_dataset(n_samples=400, seed=99)
    normal_rows = normal_df[FEATURE_NAMES].head(120).to_dict(orient="records")
    healthy = evaluate_drift(baseline_stats, normal_rows)
    print(f"[BASELINE WINDOW] status={healthy['overallStatus']} maxPsi={healthy['maxPsi']} drifted={healthy['driftedFeatures']}")

    # 2. Shifted festival + new mule wave (PSI alert MUST fire!)
    shifted_df = generate_hard_dataset(n_samples=400, seed=2026)
    # Amplify realistic sudden shift: night surge + shared device ring + high pass-through
    shifted_df["payee_pass_through_ratio"] = (shifted_df["payee_pass_through_ratio"] + 0.35).clip(0, 0.99)
    shifted_df["payee_fan_in_1h"] = shifted_df["payee_fan_in_1h"] * 3.0 + 4.0
    shifted_df["device_account_count"] = shifted_df["device_account_count"] + 2.5
    shifted_rows = shifted_df[FEATURE_NAMES].head(120).to_dict(orient="records")
    drifted = evaluate_drift(baseline_stats, shifted_rows)
    print(f"[SHIFTED WAVE]    status={drifted['overallStatus']} maxPsi={drifted['maxPsi']} drifted={drifted['driftedFeatures']}")
    print(f"Recommendation: {drifted['recommendation']}")
    for feat in drifted["features"][:4]:
        print(f"  - {feat['feature']:26s} PSI={feat['psi']:.4f}  z={feat['meanShiftZ']:.2f}  status={feat['status']}")

    assert drifted["overallStatus"] == "drifted", "Expected PSI drift alert to fire!"
    print("\nDRIFT ALERT DEMO VERIFIED!")


if __name__ == "__main__":
    main()
