"""Hard/noisy evaluation, PR curves, tuned-rule baseline, multi-seed CIs,
threshold workload tables (0.35/0.72 vs 0.55/0.70), cost-based threshold analysis,
and clean publication charts saved to docs/images/.
"""

from __future__ import annotations

from pathlib import Path
import json
import os
import sys

# Ensure matplotlib has a writable config dir in sandboxed environments
os.environ.setdefault("MPLCONFIGDIR", str(Path(__file__).resolve().parent.parent / "artifacts" / ".mplconfig"))

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, confusion_matrix, precision_recall_curve, precision_score, recall_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent
IMAGES_DIR = REPO_ROOT / "docs" / "images"
sys.path.insert(0, str(ROOT))

from app.features import FEATURE_NAMES, static_rule_score  # noqa: E402
from app.model import ARTIFACTS_DIR, _build_estimator  # noqa: E402
from data.generate_data import generate_dataset, generate_hard_dataset  # noqa: E402


def tuned_rule_scores(df, weights: dict[str, float]) -> np.ndarray:
    """Weighted behavioral rule score tuned on validation set."""
    s = np.zeros(len(df), dtype=float)
    s += weights["pass_through"] * (df["payee_pass_through_ratio"].to_numpy(float) >= 0.65)
    s += weights["fan_in"] * (df["payee_fan_in_1h"].to_numpy(float) >= 7)
    s += weights["device"] * (df["device_account_count"].to_numpy(float) >= 3)
    s += weights["risk_prior"] * (df["payee_risk_prior"].to_numpy(float) >= 0.40)
    s += weights["velocity"] * (df["tx_velocity_10m"].to_numpy(float) >= 3)
    s += weights["sim_swap"] * (df["sim_swap_hours_ago"].to_numpy(float) < 36)
    s += weights["screen_share"] * (df["screen_share_active"].to_numpy(float) >= 0.5)
    s += weights["new_night"] * ((df["is_new_payee"].to_numpy(float) >= 0.5) & (df["is_night_tx"].to_numpy(float) >= 0.5))
    return np.clip(s, 0.0, 0.99)


def fit_best_rule_weights(val_df) -> dict[str, float]:
    y_val = val_df["label"].to_numpy(int)
    candidates = [
        {"pass_through": 0.22, "fan_in": 0.18, "device": 0.16, "risk_prior": 0.22, "velocity": 0.12, "sim_swap": 0.20, "screen_share": 0.22, "new_night": 0.10},
        {"pass_through": 0.25, "fan_in": 0.20, "device": 0.18, "risk_prior": 0.25, "velocity": 0.10, "sim_swap": 0.18, "screen_share": 0.20, "new_night": 0.08},
        {"pass_through": 0.18, "fan_in": 0.15, "device": 0.12, "risk_prior": 0.20, "velocity": 0.18, "sim_swap": 0.22, "screen_share": 0.18, "new_night": 0.14},
    ]
    best_w = candidates[0]
    best_ap = -1.0
    for w in candidates:
        ap = float(average_precision_score(y_val, tuned_rule_scores(val_df, w)))
        if ap > best_ap:
            best_ap = ap
            best_w = w
    return best_w


def threshold_report(y_true: np.ndarray, probs: np.ndarray, threshold: float) -> dict:
    preds = (probs >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, preds, labels=[0, 1]).ravel()
    alerts_per_10k = round(((tp + fp) / len(y_true)) * 10_000, 1)
    return {
        "threshold": threshold,
        "precision": round(float(precision_score(y_true, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, preds, zero_division=0)), 4),
        "confusionMatrix": {"tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn)},
        "alertsPer10kTx": alerts_per_10k,
    }


def cost_analysis_val_to_test(
    y_val: np.ndarray,
    val_probs: np.ndarray,
    y_test: np.ndarray,
    test_probs: np.ndarray,
    cost_fn: float = 15000.0,
    cost_fp: float = 400.0,
) -> dict:
    """Select the cost-optimal threshold strictly on VALIDATION, then evaluate loss once on TEST."""
    grid = np.linspace(0.05, 0.95, 37)
    val_rows = []
    test_rows = []
    for t in grid:
        v_tn, v_fp, v_fn, v_tp = confusion_matrix(y_val, (val_probs >= t).astype(int), labels=[0, 1]).ravel()
        v_loss = ((v_fn * cost_fn + v_fp * cost_fp) / len(y_val)) * 10_000
        val_rows.append({"threshold": round(float(t), 3), "valLossPer10kInr": round(float(v_loss), 0)})

        t_tn, t_fp, t_fn, t_tp = confusion_matrix(y_test, (test_probs >= t).astype(int), labels=[0, 1]).ravel()
        t_loss = ((t_fn * cost_fn + t_fp * cost_fp) / len(y_test)) * 10_000
        test_rows.append({
            "threshold": round(float(t), 3),
            "expectedLossPer10kInr": round(float(t_loss), 0),
            "fp": int(t_fp),
            "fn": int(t_fn),
        })

    best_val = min(val_rows, key=lambda r: r["valLossPer10kInr"])
    chosen_t = best_val["threshold"]
    test_at_chosen = next(r for r in test_rows if r["threshold"] == chosen_t)
    return {
        "assumptions": {"costMissedFraudInr": cost_fn, "costFalseHoldInr": cost_fp},
        "selectionSplit": "validation (hard seed=42)",
        "evaluationSplit": "untouched test (hard seed=42)",
        "optimalThreshold": chosen_t,
        "valExpectedLossPer10kInr": best_val["valLossPer10kInr"],
        "minExpectedLossPer10kInr": test_at_chosen["expectedLossPer10kInr"],
        "testFpAtOptimal": test_at_chosen["fp"],
        "testFnAtOptimal": test_at_chosen["fn"],
        "curve": test_rows,
    }


def plot_pr_curves(clean_curves, hard_curves, out_path: Path) -> None:
    plt.style.use("dark_background")
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.8), facecolor="#060d18")
    for ax, title, curves in [
        (axes[0], "Clean Synthetic Split (PR-AUC)", clean_curves),
        (axes[1], "Hard / Noisy Split w/ Label Noise & Overlap", hard_curves),
    ]:
        ax.set_facecolor("#0b1628")
        for label, color, ls, y_t, probs in curves:
            p, r, _ = precision_recall_curve(y_t, probs)
            ap = average_precision_score(y_t, probs)
            ax.plot(r, p, label=f"{label} ({ap:.3f})", color=color, linestyle=ls, linewidth=2.2)
        ax.set_title(title, fontsize=11, color="#f8fafc", fontweight="bold", pad=10)
        ax.set_xlabel("Recall", color="#cbd5e1", fontsize=10)
        ax.set_ylabel("Precision", color="#cbd5e1", fontsize=10)
        ax.set_xlim(0, 1.02)
        ax.set_ylim(0, 1.04)
        ax.grid(color="#1d3252", linestyle="--", alpha=0.55)
        ax.legend(loc="lower left", fontsize=8.5, facecolor="#081220", edgecolor="#233a5b")
    fig.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, dpi=160, facecolor="#060d18")
    plt.close(fig)


def plot_cost_curve(cost_obj: dict, out_path: Path) -> None:
    plt.style.use("dark_background")
    fig, ax = plt.subplots(figsize=(7.6, 4.2), facecolor="#060d18")
    ax.set_facecolor("#0b1628")
    xs = [r["threshold"] for r in cost_obj["curve"]]
    ys = [r["expectedLossPer10kInr"] / 1000.0 for r in cost_obj["curve"]]
    ax.plot(xs, ys, color="#2dd4bf", linewidth=2.4, label="Expected Loss (Hard/Noisy Test)")
    opt_t = cost_obj["optimalThreshold"]
    opt_y = cost_obj["minExpectedLossPer10kInr"] / 1000.0
    ax.scatter([opt_t], [opt_y], color="#fb7185", s=65, zorder=5, label=f"Val-selected t={opt_t} (test ₹{opt_y:.0f}k / 10k tx)")
    ax.axvline(0.35, color="#f59e0b", linestyle="--", alpha=0.65, label="Legacy t=0.35")
    ax.axvline(0.72, color="#60a5fa", linestyle=":", alpha=0.75, label="Legacy t=0.72")
    ax.set_title("Cost-Based Threshold Analysis (FN = ₹15,000 vs FP Hold = ₹400)", fontsize=11, color="#f8fafc", fontweight="bold")
    ax.set_xlabel("Hold Decision Threshold", color="#cbd5e1")
    ax.set_ylabel("Expected Loss (₹ thousands / 10k txns)", color="#cbd5e1")
    ax.grid(color="#1d3252", linestyle="--", alpha=0.55)
    ax.legend(fontsize=8.5, facecolor="#081220", edgecolor="#233a5b")
    fig.tight_layout()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out_path, dpi=160, facecolor="#060d18")
    plt.close(fig)


def main() -> None:
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Clean dataset (seed=42)
    clean_df = generate_dataset(n_samples=14_000, seed=42)
    c_tr, c_va, c_te = clean_df[clean_df["split"] == "train"], clean_df[clean_df["split"] == "val"], clean_df[clean_df["split"] == "test"]
    best_w_clean = fit_best_rule_weights(c_va)
    c_lr = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500, class_weight="balanced", random_state=42))
    c_lr.fit(c_tr[FEATURE_NAMES].to_numpy(float), c_tr["label"].to_numpy(int))
    c_hgb, engine = _build_estimator(seed=42)
    c_hgb.fit(c_tr[FEATURE_NAMES].to_numpy(float), c_tr["label"].to_numpy(int))

    c_y = c_te["label"].to_numpy(int)
    c_rule_p = tuned_rule_scores(c_te, best_w_clean)
    c_lr_p = c_lr.predict_proba(c_te[FEATURE_NAMES].to_numpy(float))[:, 1]
    c_hgb_p = c_hgb.predict_proba(c_te[FEATURE_NAMES].to_numpy(float))[:, 1]

    # 2. Hard / noisy dataset (5 seeds for mean ± std!)
    seeds = [11, 22, 33, 42, 77]
    hgb_aps, lr_aps, rule_aps = [], [], []
    hard_snapshot = None
    for seed in seeds:
        hdf = generate_hard_dataset(n_samples=14_000, seed=seed, label_noise_rate=0.012)
        h_tr, h_va, h_te = hdf[hdf["split"] == "train"], hdf[hdf["split"] == "val"], hdf[hdf["split"] == "test"]
        w_h = fit_best_rule_weights(h_va)
        lr_h = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500, class_weight="balanced", random_state=seed))
        lr_h.fit(h_tr[FEATURE_NAMES].to_numpy(float), h_tr["label"].to_numpy(int))
        hgb_h, _ = _build_estimator(seed=seed)
        hgb_h.fit(h_tr[FEATURE_NAMES].to_numpy(float), h_tr["label"].to_numpy(int))

        hy = h_te["label"].to_numpy(int)
        r_p = tuned_rule_scores(h_te, w_h)
        l_p = lr_h.predict_proba(h_te[FEATURE_NAMES].to_numpy(float))[:, 1]
        g_p = hgb_h.predict_proba(h_te[FEATURE_NAMES].to_numpy(float))[:, 1]

        rule_aps.append(float(average_precision_score(hy, r_p)))
        lr_aps.append(float(average_precision_score(hy, l_p)))
        hgb_aps.append(float(average_precision_score(hy, g_p)))

        if seed == 42:
            h_vy = h_va["label"].to_numpy(int)
            g_vp = hgb_h.predict_proba(h_va[FEATURE_NAMES].to_numpy(float))[:, 1]
            hard_snapshot = (h_vy, g_vp, hy, r_p, l_p, g_p)

    h_vy, h_val_hgb_p, hy, h_rule_p, h_lr_p, h_hgb_p = hard_snapshot

    # Threshold reports (0.35, 0.55, 0.70, 0.72) on the hard/noisy test split
    thresholds_hard = [threshold_report(hy, h_hgb_p, t) for t in (0.35, 0.55, 0.70, 0.72)]
    cost_hard = cost_analysis_val_to_test(h_vy, h_val_hgb_p, hy, h_hgb_p, cost_fn=15000.0, cost_fp=400.0)

    # Generate real charts
    plot_pr_curves(
        [
            ("Tuned Rule", "#f59e0b", "--", c_y, c_rule_p),
            ("Logistic Reg.", "#60a5fa", "-.", c_y, c_lr_p),
            (engine, "#2dd4bf", "-", c_y, c_hgb_p),
        ],
        [
            ("Tuned Rule", "#f59e0b", "--", hy, h_rule_p),
            ("Logistic Reg.", "#60a5fa", "-.", hy, h_lr_p),
            (engine, "#2dd4bf", "-", hy, h_hgb_p),
        ],
        IMAGES_DIR / "pr_curves.png",
    )
    plot_cost_curve(cost_hard, IMAGES_DIR / "cost_curve.png")

    result = {
        "engine": engine,
        "cleanPrAuc": {
            "tunedRule": round(float(average_precision_score(c_y, c_rule_p)), 4),
            "logisticRegression": round(float(average_precision_score(c_y, c_lr_p)), 4),
            "boostedModel": round(float(average_precision_score(c_y, c_hgb_p)), 4),
        },
        "hardNoisy5Seed": {
            "seeds": seeds,
            "labelNoiseRate": 0.012,
            "extraFraudGenerators": ["crypto_p2p_mule", "dormant_burst"],
            "tunedRuleMean": round(float(np.mean(rule_aps)), 4),
            "tunedRuleStd": round(float(np.std(rule_aps)), 4),
            "logisticRegressionMean": round(float(np.mean(lr_aps)), 4),
            "logisticRegressionStd": round(float(np.std(lr_aps)), 4),
            "boostedModelMean": round(float(np.mean(hgb_aps)), 4),
            "boostedModelStd": round(float(np.std(hgb_aps)), 4),
        },
        "dropCleanToHardPrAuc": round(float(average_precision_score(c_y, c_hgb_p) - np.mean(hgb_aps)), 4),
        "hardThresholdReports": thresholds_hard,
        "costAnalysisHard": cost_hard,
    }

    out_json = ARTIFACTS_DIR / "hard_eval.json"
    out_json.write_text(json.dumps(result, indent=2), encoding="utf-8")

    print(f"CLEAN PR-AUC:  rule={result['cleanPrAuc']['tunedRule']:.4f} | LR={result['cleanPrAuc']['logisticRegression']:.4f} | {engine}={result['cleanPrAuc']['boostedModel']:.4f}")
    print(f"HARD 5-SEED:   rule={result['hardNoisy5Seed']['tunedRuleMean']:.4f}±{result['hardNoisy5Seed']['tunedRuleStd']:.4f} | LR={result['hardNoisy5Seed']['logisticRegressionMean']:.4f}±{result['hardNoisy5Seed']['logisticRegressionStd']:.4f} | {engine}={result['hardNoisy5Seed']['boostedModelMean']:.4f}±{result['hardNoisy5Seed']['boostedModelStd']:.4f}")
    print(f"DROP CLEAN->HARD: -{result['dropCleanToHardPrAuc']:.4f}")
    print("\n--- Thresholds on Hard/Noisy Test Split (seed=42) ---")
    for tr in thresholds_hard:
        print(f"  t={tr['threshold']:.2f}  P={tr['precision']:.3f}  R={tr['recall']:.3f}  CM={tr['confusionMatrix']}  workload={tr['alertsPer10kTx']}/10k tx")
    print(
        f"\nVal-selected cost threshold: t={cost_hard['optimalThreshold']} "
        f"(val ₹{cost_hard['valExpectedLossPer10kInr']:,.0f} -> test ₹{cost_hard['minExpectedLossPer10kInr']:,.0f} / 10k tx, "
        f"test FP={cost_hard['testFpAtOptimal']}, FN={cost_hard['testFnAtOptimal']})"
    )
    print(f"Saved charts to {IMAGES_DIR} and report to {out_json}")


if __name__ == "__main__":
    main()
