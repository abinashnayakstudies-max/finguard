"""Shared feature engineering & static rule baseline for FinGuard UPI fraud detection."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List
import math

FEATURE_NAMES: List[str] = [
    "log_amount",
    "amount_vs_avg_ratio",
    "balance_drain_ratio",
    "tx_velocity_10m",
    "tx_velocity_1h",
    "is_new_payee",
    "payee_fan_in_1h",
    "payee_pass_through_ratio",
    "device_account_count",
    "sim_swap_hours_ago",
    "screen_share_active",
    "is_night_tx",
    "is_collect_request",
    "near_threshold_structuring",
    "payee_risk_prior",
    "geo_velocity_kmh",
]

FEATURE_LABELS: Dict[str, str] = {
    "log_amount": "Transaction Amount (log ₹)",
    "amount_vs_avg_ratio": "Amount / 30d Avg Ratio",
    "balance_drain_ratio": "Balance Drain Ratio",
    "tx_velocity_10m": "Sender Tx Count (10m)",
    "tx_velocity_1h": "Sender Tx Count (1h)",
    "is_new_payee": "First-Time Beneficiary",
    "payee_fan_in_1h": "Payee Inbound Senders (1h)",
    "payee_pass_through_ratio": "Payee Pass-Through Ratio",
    "device_account_count": "Accounts on Same Device",
    "sim_swap_hours_ago": "Hours Since SIM Swap",
    "screen_share_active": "Screen-Share Overlay Active",
    "is_night_tx": "Anomalous Hour (00-05 IST)",
    "is_collect_request": "UPI Collect Request",
    "near_threshold_structuring": "Near-Threshold Structuring",
    "payee_risk_prior": "Payee Historical Risk Prior",
    "geo_velocity_kmh": "Impossible-Travel Speed (km/h)",
}

# Realistic benign medians used as reference for counterfactual suggestions
REFERENCE_SAFE: Dict[str, float] = {
    "amount_vs_avg_ratio": 1.1,
    "balance_drain_ratio": 0.12,
    "tx_velocity_10m": 1.0,
    "tx_velocity_1h": 2.0,
    "is_new_payee": 0.0,
    "payee_fan_in_1h": 2.0,
    "payee_pass_through_ratio": 0.25,
    "device_account_count": 1.0,
    "sim_swap_hours_ago": 720.0,
    "screen_share_active": 0.0,
    "is_night_tx": 0.0,
    "is_collect_request": 0.0,
    "near_threshold_structuring": 0.0,
    "payee_risk_prior": 0.08,
    "geo_velocity_kmh": 15.0,
}

# Features ordered by actionability for counterfactual guidance
ACTIONABLE_COUNTERFACTUAL_FEATURES: List[str] = [
    "payee_fan_in_1h",
    "payee_pass_through_ratio",
    "screen_share_active",
    "sim_swap_hours_ago",
    "device_account_count",
    "amount_vs_avg_ratio",
    "near_threshold_structuring",
    "tx_velocity_10m",
    "is_new_payee",
    "balance_drain_ratio",
    "is_collect_request",
    "is_night_tx",
    "geo_velocity_kmh",
]


def is_near_structuring_threshold(amount: float) -> float:
    """Flag amounts clustered within 8% below common ₹10k / ₹25k / ₹50k thresholds."""
    for threshold in (10_000.0, 25_000.0, 50_000.0):
        if threshold * 0.90 <= amount < threshold:
            return 1.0
    return 0.0


def extract_feature_dict(event: Dict) -> Dict[str, float]:
    """Convert a raw UPI transaction event (PaySim + UPI signals) into model features."""
    amount = max(1.0, float(event.get("amount", 100.0)))
    sender_avg = max(50.0, float(event.get("senderAvgAmount30d", 1200.0)))
    old_balance = max(amount, float(event.get("oldBalanceOrig", amount * 3.0)))
    hour = int(event.get("hourOfDay", 14))
    is_night = 1.0 if (hour >= 0 and hour <= 5) else 0.0
    near_thresh = float(
        event.get("nearThresholdStructuring")
        if event.get("nearThresholdStructuring") is not None
        else is_near_structuring_threshold(amount)
    )

    return {
        "log_amount": math.log1p(amount),
        "amount_vs_avg_ratio": min(40.0, amount / sender_avg),
        "balance_drain_ratio": min(1.0, amount / old_balance),
        "tx_velocity_10m": float(event.get("txVelocity10m", 1)),
        "tx_velocity_1h": float(event.get("txVelocity1h", 2)),
        "is_new_payee": 1.0 if event.get("isNewPayee", False) else 0.0,
        "payee_fan_in_1h": float(event.get("payeeFanIn1h", 2)),
        "payee_pass_through_ratio": min(1.0, max(0.0, float(event.get("payeePassThroughRatio", 0.2)))),
        "device_account_count": float(event.get("deviceAccountCount", 1)),
        "sim_swap_hours_ago": min(720.0, max(0.0, float(event.get("simSwapHoursAgo", 720.0)))),
        "screen_share_active": 1.0 if event.get("screenShareActive", False) else 0.0,
        "is_night_tx": is_night,
        "is_collect_request": 1.0 if event.get("isCollectRequest", False) else 0.0,
        "near_threshold_structuring": near_thresh,
        "payee_risk_prior": min(1.0, max(0.0, float(event.get("payeeRiskPrior", 0.05)))),
        "geo_velocity_kmh": min(2500.0, max(0.0, float(event.get("geoVelocityKmh", 10.0)))),
    }


def vectorize(feature_dict: Dict[str, float]) -> List[float]:
    return [float(feature_dict[name]) for name in FEATURE_NAMES]


def static_rule_score(feature_dict: Dict[str, float]) -> float:
    """Traditional static rule-based baseline score (0..1) for PR-AUC comparison."""
    points = 0.0
    if feature_dict["log_amount"] > math.log1p(25_000):
        points += 0.28
    if feature_dict["is_new_payee"] >= 0.5 and feature_dict["is_night_tx"] >= 0.5:
        points += 0.26
    if feature_dict["tx_velocity_10m"] >= 5:
        points += 0.24
    if feature_dict["balance_drain_ratio"] > 0.85:
        points += 0.22
    if feature_dict["screen_share_active"] >= 0.5:
        points += 0.20
    return min(0.99, points)
