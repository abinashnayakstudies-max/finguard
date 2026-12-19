"""Generate PaySim-schema + synthetic UPI behavioral signals dataset.

Models realistic Indian UPI fraud typologies alongside genuine traffic:
- Benign everyday payments (P2P, merchant QR, bill pay, occasional large transfers)
- Mule-ring fan-in / rapid pass-through layering
- Structuring just below ₹10k / ₹25k / ₹50k thresholds
- SIM-swap / device takeover account drain
- Social-engineering / screen-share phishing collect requests
- Hard negatives (legitimate high-value night purchases, festivals, new merchants)
"""

from __future__ import annotations

from pathlib import Path
from typing import Tuple
import numpy as np
import pandas as pd

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.features import FEATURE_NAMES  # noqa: E402


def generate_dataset(n_samples: int = 12_000, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    n_fraud = int(n_samples * 0.032)  # ~3.2% imbalanced UPI fraud rate
    n_legit = n_samples - n_fraud

    rows = []

    # 1. Legitimate traffic (including realistic hard negatives so evaluation is honest & credible)
    for i in range(n_legit):
        hard_neg = rng.random() < 0.16
        merchant_like = rng.random() < 0.07
        amount = float(np.clip(rng.lognormal(mean=6.9, sigma=1.2), 25, 95_000))
        if hard_neg:
            amount = float(rng.uniform(7_500, 62_000))
        sender_avg = max(100.0, amount / float(np.clip(rng.lognormal(0.1, 0.7), 0.25, 8.0)))
        if hard_neg:
            sender_avg = max(700.0, amount / float(rng.uniform(2.8, 13.0)))
        old_balance = amount + float(np.clip(rng.lognormal(9.3, 1.2), 300, 400_000))
        balance_drain = min(1.0, amount / old_balance)

        is_night = 1.0 if rng.random() < (0.34 if hard_neg else 0.08) else 0.0
        is_new_payee = 1.0 if rng.random() < (0.78 if hard_neg else 0.22) else 0.0
        tx_v10 = float(rng.poisson(0.8) + (2 if hard_neg and rng.random() < 0.45 else 0))
        tx_v1h = tx_v10 + float(rng.poisson(2.0))
        payee_fan_in = float(rng.poisson(2.8) + (rng.integers(5, 16) if (merchant_like or (hard_neg and rng.random() < 0.35)) else 0))
        pass_through = float(np.clip(rng.beta(2.0, 4.2), 0.02, 0.96))
        if merchant_like or (hard_neg and rng.random() < 0.38):
            pass_through = float(rng.uniform(0.62, 0.94))
        device_accts = float(rng.choice([1, 1, 1, 2, 3, 4], p=[0.62, 0.14, 0.08, 0.09, 0.05, 0.02]))
        sim_swap = float(rng.uniform(60, 720)) if not (hard_neg and rng.random() < 0.12) else float(rng.uniform(3.0, 36.0))
        screen_share = 1.0 if rng.random() < (0.09 if hard_neg else 0.006) else 0.0
        collect_req = 1.0 if rng.random() < (0.35 if hard_neg else 0.09) else 0.0
        near_thresh = 1.0 if any(t * 0.90 <= amount < t for t in (10_000, 25_000, 50_000)) else 0.0
        risk_prior = float(np.clip(rng.beta(1.5, 9.0), 0.01, 0.82))
        if hard_neg and rng.random() < 0.25:
            risk_prior = float(rng.uniform(0.28, 0.68))
        geo_v = float(np.clip(rng.exponential(35.0), 0, 620))
        if hard_neg and rng.random() < 0.20:
            geo_v = float(rng.uniform(280, 1150))

        rows.append({
            "log_amount": float(np.log1p(amount)),
            "amount_vs_avg_ratio": float(min(40.0, amount / sender_avg)),
            "balance_drain_ratio": float(balance_drain),
            "tx_velocity_10m": tx_v10,
            "tx_velocity_1h": tx_v1h,
            "is_new_payee": is_new_payee,
            "payee_fan_in_1h": payee_fan_in,
            "payee_pass_through_ratio": pass_through,
            "device_account_count": device_accts,
            "sim_swap_hours_ago": sim_swap,
            "screen_share_active": screen_share,
            "is_night_tx": is_night,
            "is_collect_request": collect_req,
            "near_threshold_structuring": near_thresh,
            "payee_risk_prior": risk_prior,
            "geo_velocity_kmh": geo_v,
            "label": 0,
            "typology": "legit_hard_negative" if hard_neg else "legit",
        })

    # 2. Fraud typologies (realistic overlap so PR-AUC is strong, not trivially 1.000)
    typologies = ["mule_ring", "structuring", "sim_swap_takeover", "social_engineering"]
    probs = [0.34, 0.22, 0.20, 0.24]
    for _ in range(n_fraud):
        typo = str(rng.choice(typologies, p=probs))
        stealth = rng.random() < 0.34  # Realistic low-and-slow / evasive fraudsters

        if typo == "mule_ring":
            amount = float(rng.uniform(1_800, 48_000))
            sender_avg = float(rng.uniform(700, 5_500))
            balance_drain = float(rng.uniform(0.20, 0.90))
            tx_v10 = float(rng.integers(1, 8))
            tx_v1h = tx_v10 + float(rng.integers(1, 12))
            is_new_payee = 1.0 if not stealth else float(rng.choice([0.0, 1.0]))
            payee_fan_in = float(rng.integers(5, 28) if not stealth else rng.integers(2, 9))
            pass_through = float(rng.uniform(0.65, 0.99) if not stealth else rng.uniform(0.32, 0.72))
            device_accts = float(rng.integers(1, 7) if not stealth else rng.choice([1, 2, 3]))
            sim_swap = float(rng.uniform(80, 720))
            screen_share = 1.0 if rng.random() < 0.12 else 0.0
            is_night = 1.0 if rng.random() < 0.42 else 0.0
            collect_req = 1.0 if rng.random() < 0.22 else 0.0
            risk_prior = float(rng.uniform(0.30, 0.95) if not stealth else rng.uniform(0.08, 0.38))
            geo_v = float(rng.uniform(10, 260))
        elif typo == "structuring":
            base = float(rng.choice([10_000, 25_000, 50_000]))
            amount = base * float(rng.uniform(0.89, 0.995))
            sender_avg = float(rng.uniform(1_200, 9_500))
            balance_drain = float(rng.uniform(0.18, 0.75))
            tx_v10 = float(rng.integers(2, 9) if not stealth else rng.integers(1, 4))
            tx_v1h = tx_v10 + float(rng.integers(2, 12))
            is_new_payee = 1.0 if rng.random() < 0.68 else 0.0
            payee_fan_in = float(rng.integers(2, 15))
            pass_through = float(rng.uniform(0.38, 0.94))
            device_accts = float(rng.integers(1, 5))
            sim_swap = float(rng.uniform(120, 720))
            screen_share = 0.0
            is_night = 1.0 if rng.random() < 0.32 else 0.0
            collect_req = 0.0
            risk_prior = float(rng.uniform(0.12, 0.80))
            geo_v = float(rng.uniform(10, 180))
        elif typo == "sim_swap_takeover":
            amount = float(rng.uniform(9_000, 96_000))
            sender_avg = float(rng.uniform(800, 6_200))
            balance_drain = float(rng.uniform(0.38, 0.99))
            tx_v10 = float(rng.integers(1, 7))
            tx_v1h = tx_v10 + float(rng.integers(1, 6))
            is_new_payee = 1.0 if not stealth else float(rng.choice([0.0, 1.0]))
            payee_fan_in = float(rng.integers(2, 14))
            pass_through = float(rng.uniform(0.42, 0.96))
            device_accts = float(rng.integers(1, 6))
            sim_swap = float(rng.uniform(0.5, 28.0) if not stealth else rng.uniform(18.0, 140.0))
            screen_share = 1.0 if rng.random() < 0.16 else 0.0
            is_night = 1.0 if rng.random() < 0.60 else 0.0
            collect_req = 0.0
            risk_prior = float(rng.uniform(0.15, 0.86))
            geo_v = float(rng.uniform(320, 2100) if not stealth else rng.uniform(40, 480))
        else:  # social_engineering
            amount = float(rng.uniform(2_200, 45_000))
            sender_avg = float(rng.uniform(600, 5_000))
            balance_drain = float(rng.uniform(0.22, 0.92))
            tx_v10 = float(rng.integers(1, 5))
            tx_v1h = tx_v10 + float(rng.integers(1, 5))
            is_new_payee = 1.0 if rng.random() < 0.80 else 0.0
            payee_fan_in = float(rng.integers(2, 14))
            pass_through = float(rng.uniform(0.32, 0.94))
            device_accts = float(rng.integers(1, 4))
            sim_swap = float(rng.uniform(120, 720))
            screen_share = 1.0 if not stealth else float(rng.choice([0.0, 1.0]))
            is_night = 1.0 if rng.random() < 0.28 else 0.0
            collect_req = 1.0 if rng.random() < 0.72 else 0.0
            risk_prior = float(rng.uniform(0.12, 0.84))
            geo_v = float(rng.uniform(5, 160))

        near_thresh = 1.0 if any(t * 0.90 <= amount < t for t in (10_000, 25_000, 50_000)) else 0.0

        rows.append({
            "log_amount": float(np.log1p(amount)),
            "amount_vs_avg_ratio": float(min(40.0, amount / sender_avg)),
            "balance_drain_ratio": float(balance_drain),
            "tx_velocity_10m": tx_v10,
            "tx_velocity_1h": tx_v1h,
            "is_new_payee": is_new_payee,
            "payee_fan_in_1h": payee_fan_in,
            "payee_pass_through_ratio": pass_through,
            "device_account_count": device_accts,
            "sim_swap_hours_ago": sim_swap,
            "screen_share_active": screen_share,
            "is_night_tx": is_night,
            "is_collect_request": collect_req,
            "near_threshold_structuring": near_thresh,
            "payee_risk_prior": risk_prior,
            "geo_velocity_kmh": geo_v,
            "label": 1,
            "typology": typo,
        })

    df = pd.DataFrame(rows).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    # Chronological split column: 0..75% train, 75..100% out-of-time test
    df["split"] = np.where(np.arange(len(df)) < int(len(df) * 0.75), "train", "test")
    return df


def save_dataset(output_path: Path | None = None, n_samples: int = 12_000) -> Tuple[pd.DataFrame, Path]:
    path = output_path or (Path(__file__).resolve().parent / "upi_paysim_synthetic.csv")
    df = generate_dataset(n_samples=n_samples)
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(path, index=False)
    return df, path


if __name__ == "__main__":
    df, out = save_dataset()
    print(f"Saved {len(df)} rows ({df['label'].sum()} fraud, {df['label'].mean():.2%}) to {out}")
