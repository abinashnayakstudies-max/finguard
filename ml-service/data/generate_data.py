"""Generate PaySim-schema + synthetic UPI behavioral signals dataset.

Models realistic Indian UPI fraud typologies alongside genuine traffic,
deliberately decorrelating raw ticket size from fraud label so the model
learns *behavioral* fraud signals instead of flagging every large payment:
- Benign everyday payments (₹25–₹5,000)
- Benign high-value payments (rent, tuition, medical, travel, laptop: ₹15k–₹95k)
- Hard negatives (legitimate high-value night purchases, merchant pass-throughs)
- Micro-scam / low-value fraud (₹200–₹3,500 phishing collects, mule test hops)
- Medium & high-value fraud (mule rings, structuring, SIM-swap, social engineering)
"""

from __future__ import annotations

from pathlib import Path
from typing import Tuple
import numpy as np
import pandas as pd

import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def _near_thresh(amount: float) -> float:
    return 1.0 if any(t * 0.90 <= amount < t for t in (10_000, 25_000, 50_000)) else 0.0


def generate_dataset(n_samples: int = 14_000, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    n_fraud = int(n_samples * 0.045)  # ~4.5% imbalanced fraud rate
    n_legit = n_samples - n_fraud

    rows = []

    # 1. Legitimate traffic — includes realistic high-value rent / tuition / laptop payments
    for _ in range(n_legit):
        r = rng.random()
        high_val_legit = r < 0.22         # Rent, fees, medical, travel, electronics (₹15k–₹95k)
        hard_neg = 0.22 <= r < 0.34       # Unusual timing / merchant pass-through / new merchant
        merchant_like = rng.random() < 0.06

        if high_val_legit:
            amount = float(rng.uniform(15_000, 95_000))
            sender_avg = float(rng.uniform(1_200, 12_000))
            old_balance = amount + float(rng.uniform(8_000, 350_000))
            is_night = 1.0 if rng.random() < 0.08 else 0.0
            is_new_payee = 1.0 if rng.random() < 0.30 else 0.0
            tx_v10 = float(rng.choice([0, 1, 1, 2], p=[0.35, 0.45, 0.15, 0.05]))
            tx_v1h = tx_v10 + float(rng.poisson(1.2))
            payee_fan_in = float(rng.integers(1, 5))
            pass_through = float(np.clip(rng.beta(1.5, 6.0), 0.02, 0.45))
            device_accts = float(rng.choice([1, 1, 1, 2], p=[0.82, 0.08, 0.05, 0.05]))
            sim_swap = float(rng.uniform(160, 720))
            screen_share = 0.0
            collect_req = 1.0 if rng.random() < 0.08 else 0.0
            risk_prior = float(np.clip(rng.beta(1.1, 15.0), 0.01, 0.22))
            geo_v = float(np.clip(rng.exponential(20.0), 0, 200))
            typo = "legit_high_value"
        else:
            amount = float(np.clip(rng.lognormal(mean=7.0, sigma=1.25), 25, 95_000))
            if hard_neg:
                amount = float(rng.uniform(6_000, 72_000))
            sender_avg = max(150.0, amount / float(np.clip(rng.lognormal(0.1, 0.8), 0.25, 10.0)))
            if hard_neg:
                sender_avg = max(700.0, amount / float(rng.uniform(3.0, 16.0)))
            old_balance = amount + float(np.clip(rng.lognormal(9.4, 1.2), 500, 420_000))

            is_night = 1.0 if rng.random() < (0.28 if hard_neg else 0.07) else 0.0
            is_new_payee = 1.0 if rng.random() < (0.68 if hard_neg else 0.22) else 0.0
            tx_v10 = float(rng.poisson(0.75) + (1 if hard_neg and rng.random() < 0.35 else 0))
            tx_v1h = tx_v10 + float(rng.poisson(1.8))
            payee_fan_in = float(
                rng.poisson(2.4) + (rng.integers(5, 16) if (merchant_like or (hard_neg and rng.random() < 0.35)) else 0)
            )
            pass_through = float(np.clip(rng.beta(1.9, 4.8), 0.02, 0.92))
            if merchant_like or (hard_neg and rng.random() < 0.34):
                pass_through = float(rng.uniform(0.60, 0.93))
            device_accts = float(rng.choice([1, 1, 1, 2, 3, 4], p=[0.62, 0.14, 0.08, 0.09, 0.05, 0.02]))
            sim_swap = float(rng.uniform(72, 720)) if not (hard_neg and rng.random() < 0.12) else float(rng.uniform(6.0, 36.0))
            screen_share = 1.0 if rng.random() < (0.08 if hard_neg else 0.005) else 0.0
            collect_req = 1.0 if rng.random() < (0.34 if hard_neg else 0.09) else 0.0
            risk_prior = float(np.clip(rng.beta(1.4, 9.5), 0.01, 0.72))
            if hard_neg and rng.random() < 0.28:
                risk_prior = float(rng.uniform(0.28, 0.65))
            geo_v = float(np.clip(rng.exponential(28.0), 0, 520))
            if hard_neg and rng.random() < 0.16:
                geo_v = float(rng.uniform(220, 880))
            typo = "legit_hard_negative" if hard_neg else "legit"

        balance_drain = min(1.0, amount / max(amount, old_balance))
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
            "near_threshold_structuring": _near_thresh(amount),
            "payee_risk_prior": risk_prior,
            "geo_velocity_kmh": geo_v,
            "label": 0,
            "typology": typo,
        })

    # 2. Fraud traffic — explicitly spans LOW (₹200–₹3,500) to HIGH (₹96k) amounts
    typologies = ["mule_ring", "structuring", "sim_swap_takeover", "social_engineering"]
    probs = [0.34, 0.20, 0.20, 0.26]
    for _ in range(n_fraud):
        typo = str(rng.choice(typologies, p=probs))
        stealth = rng.random() < 0.32
        micro_scam = rng.random() < 0.30  # Low-value phishing collects & mule probe transfers!

        if typo == "mule_ring":
            amount = float(rng.uniform(250, 3_200)) if micro_scam else float(rng.uniform(3_200, 48_000))
            sender_avg = float(rng.uniform(800, 4_500))
            balance_drain = float(rng.uniform(0.05, 0.35)) if micro_scam else float(rng.uniform(0.25, 0.90))
            tx_v10 = float(rng.integers(2, 9) if not stealth else rng.integers(1, 5))
            tx_v1h = tx_v10 + float(rng.integers(2, 12))
            is_new_payee = 1.0 if rng.random() < 0.86 else 0.0
            payee_fan_in = float(rng.integers(7, 28) if not stealth else rng.integers(2, 9))
            pass_through = float(rng.uniform(0.72, 0.99) if not stealth else rng.uniform(0.32, 0.72))
            device_accts = float(rng.integers(2, 7) if not stealth else rng.choice([1, 2, 3]))
            sim_swap = float(rng.uniform(90, 720))
            screen_share = 1.0 if rng.random() < 0.14 else 0.0
            is_night = 1.0 if rng.random() < 0.42 else 0.0
            collect_req = 1.0 if rng.random() < 0.24 else 0.0
            risk_prior = float(rng.uniform(0.42, 0.95) if not stealth else rng.uniform(0.10, 0.42))
            geo_v = float(rng.uniform(15, 240))
        elif typo == "structuring":
            base = float(rng.choice([10_000, 25_000, 50_000]))
            amount = base * float(rng.uniform(0.90, 0.995))
            sender_avg = float(rng.uniform(1_200, 7_500))
            balance_drain = float(rng.uniform(0.20, 0.78))
            tx_v10 = float(rng.integers(3, 10) if not stealth else rng.integers(2, 5))
            tx_v1h = tx_v10 + float(rng.integers(3, 14))
            is_new_payee = 1.0 if rng.random() < 0.76 else 0.0
            payee_fan_in = float(rng.integers(5, 16))
            pass_through = float(rng.uniform(0.56, 0.94))
            device_accts = float(rng.integers(2, 5))
            sim_swap = float(rng.uniform(120, 720))
            screen_share = 0.0
            is_night = 1.0 if rng.random() < 0.35 else 0.0
            collect_req = 0.0
            risk_prior = float(rng.uniform(0.32, 0.85))
            geo_v = float(rng.uniform(10, 180))
        elif typo == "sim_swap_takeover":
            amount = float(rng.uniform(1_500, 5_000)) if micro_scam else float(rng.uniform(10_000, 96_000))
            sender_avg = float(rng.uniform(800, 5_500))
            balance_drain = float(rng.uniform(0.15, 0.50)) if micro_scam else float(rng.uniform(0.45, 0.99))
            tx_v10 = float(rng.integers(2, 7))
            tx_v1h = tx_v10 + float(rng.integers(2, 7))
            is_new_payee = 1.0 if not stealth else float(rng.choice([0.0, 1.0]))
            payee_fan_in = float(rng.integers(4, 15))
            pass_through = float(rng.uniform(0.56, 0.96))
            device_accts = float(rng.integers(2, 6))
            sim_swap = float(rng.uniform(0.5, 22.0) if not stealth else rng.uniform(16.0, 72.0))
            screen_share = 1.0 if rng.random() < 0.18 else 0.0
            is_night = 1.0 if rng.random() < 0.60 else 0.0
            collect_req = 0.0
            risk_prior = float(rng.uniform(0.32, 0.88))
            geo_v = float(rng.uniform(360, 2100) if not stealth else rng.uniform(60, 480))
        else:  # social_engineering (heavily includes low-value ₹200–₹3,500 QR/collect scams!)
            amount = float(rng.uniform(200, 3_500)) if micro_scam else float(rng.uniform(3_500, 45_000))
            sender_avg = float(rng.uniform(600, 4_500))
            balance_drain = float(rng.uniform(0.05, 0.35)) if micro_scam else float(rng.uniform(0.25, 0.92))
            tx_v10 = float(rng.integers(1, 5))
            tx_v1h = tx_v10 + float(rng.integers(1, 6))
            is_new_payee = 1.0 if rng.random() < 0.88 else 0.0
            payee_fan_in = float(rng.integers(5, 18))
            pass_through = float(rng.uniform(0.55, 0.95))
            device_accts = float(rng.integers(2, 5))
            sim_swap = float(rng.uniform(120, 720))
            screen_share = 1.0 if not stealth else float(rng.choice([0.0, 1.0]))
            is_night = 1.0 if rng.random() < 0.32 else 0.0
            collect_req = 1.0 if rng.random() < 0.85 else 0.0
            risk_prior = float(rng.uniform(0.34, 0.88))
            geo_v = float(rng.uniform(5, 160))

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
            "near_threshold_structuring": _near_thresh(amount),
            "payee_risk_prior": risk_prior,
            "geo_velocity_kmh": geo_v,
            "label": 1,
            "typology": typo,
        })

    df = pd.DataFrame(rows).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    # Assign monotonic hourly timestamp_step before splitting chronologically:
    # 60% train (past) / 20% val (threshold tuning) / 20% test (untouched future)
    n = len(df)
    df.insert(0, "timestamp_step", np.arange(n, dtype=int))
    train_end = int(n * 0.60)
    val_end = int(n * 0.80)
    df["split"] = np.where(
        df["timestamp_step"] < train_end,
        "train",
        np.where(df["timestamp_step"] < val_end, "val", "test"),
    )
    return df


def save_dataset(output_path: Path | None = None, n_samples: int = 14_000) -> Tuple[pd.DataFrame, Path]:
    path = output_path or (Path(__file__).resolve().parent / "upi_paysim_synthetic.csv")
    df = generate_dataset(n_samples=n_samples)
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(path, index=False)
    return df, path


def generate_hard_dataset(
    n_samples: int = 14_000,
    seed: int = 42,
    label_noise_rate: float = 0.012,
) -> pd.DataFrame:
    """Harder, noisier dataset variant simulating messy production UPI traffic.

    Deliberately adds:
    - Broad overlap between legitimate SME/merchant accounts and fraud signals
    - Feature Gaussian noise mimicking imperfect telemetry / delayed sync
    - Two alternate fraud generators (`crypto_p2p_mule`, `dormant_burst`) that behave
      differently from the clean set
    - Realistic label noise (1.2% flips mirroring late chargebacks & misclassified disputes)
    """
    rng = np.random.default_rng(seed)
    n_fraud = int(n_samples * 0.045)
    n_legit = n_samples - n_fraud
    rows = []

    # Legitimate traffic with heavier real-world SME / family-device overlap
    for _ in range(n_legit):
        r = rng.random()
        sme_merchant = r < 0.16
        noisy_hard = 0.16 <= r < 0.34
        amount = float(np.clip(rng.lognormal(7.2, 1.3), 30, 95_000))
        if sme_merchant:
            amount = float(rng.uniform(2_500, 68_000))
        sender_avg = max(200.0, amount / float(np.clip(rng.lognormal(0.15, 0.9), 0.25, 14.0)))
        old_balance = amount + float(np.clip(rng.lognormal(9.3, 1.3), 400, 420_000))
        is_night = 1.0 if rng.random() < (0.30 if noisy_hard else 0.10) else 0.0
        is_new_payee = 1.0 if rng.random() < (0.72 if noisy_hard else 0.28) else 0.0
        tx_v10 = float(rng.poisson(1.1) + (2 if (sme_merchant or noisy_hard) and rng.random() < 0.45 else 0))
        tx_v1h = tx_v10 + float(rng.poisson(2.6))
        payee_fan_in = float(rng.poisson(3.2) + (rng.integers(5, 19) if (sme_merchant or noisy_hard) and rng.random() < 0.42 else 0))
        pass_through = float(np.clip(rng.beta(2.2, 3.8), 0.03, 0.96))
        if sme_merchant and rng.random() < 0.45:
            pass_through = float(rng.uniform(0.62, 0.95))
        device_accts = float(rng.choice([1, 1, 2, 3, 4, 5], p=[0.46, 0.14, 0.16, 0.12, 0.08, 0.04]))
        sim_swap = float(rng.uniform(48, 720)) if not (noisy_hard and rng.random() < 0.18) else float(rng.uniform(4.0, 42.0))
        screen_share = 1.0 if rng.random() < (0.12 if noisy_hard else 0.015) else 0.0
        collect_req = 1.0 if rng.random() < (0.36 if noisy_hard else 0.11) else 0.0
        risk_prior = float(np.clip(rng.beta(1.8, 7.0), 0.01, 0.86))
        if sme_merchant and rng.random() < 0.30:
            risk_prior = float(rng.uniform(0.32, 0.72))
        geo_v = float(np.clip(rng.exponential(55.0), 0, 1200))

        rows.append({
            "log_amount": float(np.log1p(amount)),
            "amount_vs_avg_ratio": float(min(40.0, amount / sender_avg)),
            "balance_drain_ratio": float(min(1.0, amount / max(amount, old_balance))),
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
            "near_threshold_structuring": _near_thresh(amount),
            "payee_risk_prior": risk_prior,
            "geo_velocity_kmh": geo_v,
            "label": 0,
            "typology": "legit_sme" if sme_merchant else ("legit_noisy" if noisy_hard else "legit"),
        })

    # Fraud traffic including 2 shifted alternate generators (`crypto_p2p_mule`, `dormant_burst`)
    typos = ["mule_ring", "structuring", "sim_swap_takeover", "social_engineering", "crypto_p2p_mule", "dormant_burst"]
    probs = [0.22, 0.15, 0.15, 0.18, 0.15, 0.15]
    for _ in range(n_fraud):
        typo = str(rng.choice(typos, p=probs))
        evasive = rng.random() < 0.36
        if typo == "crypto_p2p_mule":
            # Looks like normal daytime business volume except moderate fan-in + pass-through
            amount = float(rng.uniform(4_000, 38_000))
            sender_avg = float(rng.uniform(1_500, 12_000))
            balance_drain = float(rng.uniform(0.15, 0.65))
            tx_v10 = float(rng.integers(1, 5))
            tx_v1h = tx_v10 + float(rng.integers(1, 6))
            is_new_payee = 1.0 if rng.random() < 0.68 else 0.0
            payee_fan_in = float(rng.integers(5, 16))
            pass_through = float(rng.uniform(0.58, 0.92))
            device_accts = float(rng.integers(1, 4))
            sim_swap = float(rng.uniform(120, 720))
            screen_share = 0.0
            is_night = 1.0 if rng.random() < 0.25 else 0.0
            collect_req = 1.0 if rng.random() < 0.15 else 0.0
            risk_prior = float(rng.uniform(0.24, 0.72))
            geo_v = float(rng.uniform(15, 280))
        elif typo == "dormant_burst":
            # Uses clean old device (1 acct) and no screen-share, spikes velocity & drain
            amount = float(rng.uniform(3_000, 42_000))
            sender_avg = float(rng.uniform(600, 4_500))
            balance_drain = float(rng.uniform(0.45, 0.95))
            tx_v10 = float(rng.integers(2, 7))
            tx_v1h = tx_v10 + float(rng.integers(3, 10))
            is_new_payee = 1.0 if rng.random() < 0.74 else 0.0
            payee_fan_in = float(rng.integers(2, 10))
            pass_through = float(rng.uniform(0.40, 0.85))
            device_accts = float(rng.choice([1, 2], p=[0.65, 0.35]))
            sim_swap = float(rng.uniform(24, 300))
            screen_share = 0.0
            is_night = 1.0 if rng.random() < 0.45 else 0.0
            collect_req = 0.0
            risk_prior = float(rng.uniform(0.18, 0.65))
            geo_v = float(rng.uniform(50, 620))
        else:
            amount = float(rng.uniform(300, 46_000))
            sender_avg = float(rng.uniform(800, 6_500))
            balance_drain = float(rng.uniform(0.10, 0.88))
            tx_v10 = float(rng.integers(1, 7) if not evasive else rng.integers(1, 4))
            tx_v1h = tx_v10 + float(rng.integers(1, 10))
            is_new_payee = 1.0 if rng.random() < (0.80 if not evasive else 0.55) else 0.0
            payee_fan_in = float(rng.integers(5, 22) if not evasive else rng.integers(2, 9))
            pass_through = float(rng.uniform(0.58, 0.96) if not evasive else rng.uniform(0.28, 0.72))
            device_accts = float(rng.integers(2, 6) if not evasive else rng.choice([1, 2, 3]))
            sim_swap = float(rng.uniform(1.0, 36.0) if (typo == "sim_swap_takeover" and not evasive) else rng.uniform(60, 720))
            screen_share = 1.0 if (typo == "social_engineering" and rng.random() < 0.65) else 0.0
            is_night = 1.0 if rng.random() < 0.36 else 0.0
            collect_req = 1.0 if (typo == "social_engineering" and rng.random() < 0.75) else 0.0
            risk_prior = float(rng.uniform(0.32, 0.88) if not evasive else rng.uniform(0.10, 0.48))
            geo_v = float(rng.uniform(220, 1400) if typo == "sim_swap_takeover" else rng.uniform(10, 320))

        # Add telemetry jitter
        pass_through = float(np.clip(pass_through + rng.normal(0, 0.06), 0.01, 0.99))
        risk_prior = float(np.clip(risk_prior + rng.normal(0, 0.07), 0.01, 0.99))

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
            "near_threshold_structuring": _near_thresh(amount),
            "payee_risk_prior": risk_prior,
            "geo_velocity_kmh": geo_v,
            "label": 1,
            "typology": typo,
        })

    df = pd.DataFrame(rows).sample(frac=1.0, random_state=seed).reset_index(drop=True)
    # Apply realistic label noise (flipped ground-truth disputes / delayed chargebacks)
    flip_mask = rng.random(len(df)) < label_noise_rate
    df.loc[flip_mask, "label"] = 1 - df.loc[flip_mask, "label"]

    n = len(df)
    df.insert(0, "timestamp_step", np.arange(n, dtype=int))
    train_end = int(n * 0.60)
    val_end = int(n * 0.80)
    df["split"] = np.where(
        df["timestamp_step"] < train_end,
        "train",
        np.where(df["timestamp_step"] < val_end, "val", "test"),
    )
    return df


if __name__ == "__main__":
    df, out = save_dataset()
    print(f"Saved {len(df)} rows ({df['label'].sum()} fraud, {df['label'].mean():.2%}) to {out}")
