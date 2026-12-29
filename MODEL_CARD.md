# FinGuard Model Card (`finguard-v1.0.0`)

> **Prototype & Synthetic Data Notice:** This model is trained and evaluated on **synthetic PaySim-schema + simulated UPI behavioral signals** — **not** live bank/NPCI UPI traffic. All metrics measure separability on synthetic data, not real-world fraud detection accuracy.

---

## 1. Model Details & Intended Use
- **Primary Model:** `HistGradientBoostingClassifier` (`scikit-learn`, `max_iter=180`, `class_weight="balanced"`; supports `XGBoost`/`LightGBM` drop-in).
- **Alternatives Benchmarked:** Static rule baseline, tuned weighted rule baseline, `LogisticRegression` (scaled, balanced), and `RandomForest` (160 trees, balanced).
- **Intended Use:** Pre-settlement UPI risk triage in a **3-tier cascaded funnel** (`ALLOW` / `30s NUDGE` / `INTERIM HOLD`). Only `HOLD` escalates to the PII-masked investigation agent, and **every account freeze requires mandatory human sign-off** (`RBI/DOS/2024-25/118 Clause 4.3`).
- **Out-of-Scope / Prohibited Use:** Autonomous permanent account freezing without human review, production deployment on live UPI rails without retraining on matured bank chargeback labels and formal compliance audit.

---

## 2. Training & Evaluation Datasets

| Dataset Variant | Rows | Fraud Rate | Split Method | Characteristics |
| :--- | :---: | :---: | :--- | :--- |
| **Clean Synthetic** (`generate_dataset`) | `14,000` | `4.5%` | Shuffled 60/20/20 split (`8,400` train / `2,800` val / `2,800` test; `timestamp_step` assigned post-shuffle — *not* true out-of-time) | PaySim-core + 13 UPI signals; high-value legit & micro-scam fraud included to prevent amount confounding |
| **Hard / Noisy Stress Test** (`generate_hard_dataset`) | `14,000` × 5 seeds (`11, 22, 33, 42, 77`) | ~`5.7%` | Shuffled 60/20/20 split | Adds SME/family-device overlap, telemetry jitter, **`1.2%` symmetric label noise** (corrupts ~20% of positive labels), and 2 shifted typologies (`crypto_p2p_mule`, `dormant_burst`) |
| **Real Kaggle PaySim CSV** (`PS_20174392719_1491204439457_log.csv`, `TRANSFER`/`CASH_OUT`) | `2,770,409` *(of 6.36M)* | `0.55%` test (`4,580` fraud) | Chronological `step` (70% train / 30% future test) | Evaluated **strict pre-settlement** vs **leaky `newbalanceOrig == 0` diagnostic** (`8,213` total fraud) |

---

## 3. Input Features (16 Point-in-Time Signals & Leakage Audit)

All features are computed strictly **before settlement** (`< t_tx`), excluding `newbalanceOrig` and post-settlement chargebacks:
- **PaySim-Core (3):** `log_amount`, `amount_vs_avg_ratio`, `balance_drain_ratio`
- **Velocity & Graph (5):** `tx_velocity_10m`, `tx_velocity_1h`, `is_new_payee`, `payee_fan_in_1h`, `payee_pass_through_ratio`
- **Device, Rail & Context (7):** `device_account_count`, `sim_swap_hours_ago`, `screen_share_active`, `is_night_tx`, `is_collect_request`, `near_threshold_structuring`, `geo_velocity_kmh`
- **Historical Prior (1 — ⚠️ Leakage Risk):** `payee_risk_prior` — in production, must only aggregate *closed/matured* fraud labels strictly `< t_tx − chargeback_window` to prevent target leakage.

---

## 4. Benchmark Metrics

### Clean Split vs. Hard / Noisy 5-Seed Stress Test

| Model | Clean Test PR-AUC | Hard/Noisy 5-Seed PR-AUC *(mean ± std)* | Drop | Model Scoring p95 |
| :--- | :---: | :---: | :---: | :---: |
| **Static Rule Baseline** (`evaluate.py`) | `0.2339` | — | — | `0.05 ms` |
| **Tuned Weighted Rule** (`hard_eval_and_plots.py`) | `0.8897` | `0.4188 ± 0.0362` | `-0.4709` | — |
| **Logistic Regression** *(scaled, balanced)* | `0.9875` (`[0.9750, 0.9961]`) | `0.7460 ± 0.0284` | `-0.2415` | `0.45 ms` |
| **Primary (`HistGradientBoosting`)** | **`0.9920`** (`[0.9770, 0.9995]`) | **`0.7722 ± 0.0383`** | **`-0.2198`** | `21.80 ms` |

- **Paired Bootstrap CI (Clean, 500 resamples, `n_fraud = 137`):** `Δ PR-AUC (HGB − LR) = +0.0047 [-0.0059, +0.0154]` (crosses zero → boosting vs LR gap is within sampling noise on clean synthetic data; LR is a strong choice for ultra-low-latency paths).
- **PaySim-Core-Only Ablation (Synthetic):** Using only `log_amount`, `amount_vs_avg_ratio`, and `balance_drain_ratio` on our synthetic dataset achieves **`PR-AUC 0.4646`**. The synthetic behavioral signals account for nearly all of the lift to `0.9920`.
- **Real Kaggle PaySim Benchmark (`6,362,620` total rows scanned → `2,770,409` `TRANSFER`/`CASH_OUT` rows containing 100% of `8,213` fraud; `4,580` future test fraud, `0.55%` test rate):**

  | Transaction `type` | Rows | Fraud (`isFraud = 1`) | Included? |
  | :--- | :---: | :---: | :---: |
  | `CASH_OUT` | `2,237,500` | `4,116` | Yes |
  | `TRANSFER` | `532,909` | `4,097` | Yes |
  | `PAYMENT` / `CASH_IN` / `DEBIT` | `3,592,211` | **`0`** | Excluded (zero fraud; keeping them inflates ROC-AUC) |

  | Feature Set | PR-AUC | ROC-AUC | Recall @ 80%P | Notes |
  | :--- | :---: | :---: | :---: | :--- |
  | **Pre-Settlement Only** (`log_amount`, `log_old_balance_orig`, `balance_drain_ratio`) | **`0.8656`** | `0.9989` | **`68.3%`** | Zero post-settlement leakage |
  | **Leaky Diagnostic** (`+ is_zero_after_leaky` from `newbalanceOrig == 0`) | `0.9193` | `0.9993` | `84.1%` | **+`0.0537` PR-AUC / +`15.7 pts` R@80P artificial inflation** from PaySim's balance-zeroing quirk |

  *Honest note:* Real Kaggle PaySim is itself a mobile-money simulator where fraud frequently drains `100%` of `oldbalanceOrg`, which explains why `balance_drain_ratio` + `log_old_balance_orig` score higher (`0.8656`) than on our harder synthetic ablation (`0.4646`). Still, it is **not** live NPCI UPI traffic.
- **Single-Split Plot Note:** `docs/images/pr_curves.png` plots `seed=42` (`0.818` HGB / `0.775` LR / `0.453` Tuned Rule); the table above reports the 5-seed mean.
- **Calibration Decision:** Raw HGB scores had **lower ECE (`0.00218`)** than validation-fit Platt sigmoid (`0.00232`), so **raw probabilities were kept**.

### Threshold, Confusion Matrix & Analyst Workload (Hard/Noisy Test Split, `seed=42`, `n = 2,800`, `161` fraud)

| Threshold | Precision | Recall | TP | FP | TN | FN | Alerts / 10k tx |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `0.35` | `63.2%` | `82.0%` | `132` | `77` | `2,562` | `29` | `746.4` |
| `0.55` *(clean `t_nudge`)* | `83.6%` | `78.9%` | `127` | `25` | `2,614` | `34` | `542.9` |
| `0.70` *(clean `t_hold`)* | `90.3%` | `75.2%` | `121` | `13` | `2,626` | `40` | `478.6` |
| `0.72` | `90.2%` | `74.5%` | `120` | `13` | `2,626` | `41` | `475.0` |

- **Cost-Based Threshold (`FN = ₹15,000`, `FP Hold = ₹400`):** Threshold selected strictly on the **hard validation split** is **`t = 0.25`** (`val ₹1,999,286 / 10k tx`), yielding an **untouched hard test loss of `₹1,641,429 / 10k tx`** (`FP = 174`, `FN = 26`).

### Leave-One / Two-Typology-Out (Zero-Shot Recall @ `t_hold = 0.70`)

| Held-Out Typology | Full Recall | Zero-Shot Recall | Drop |
| :--- | :---: | :---: | :---: |
| `mule_ring` | `87.2%` | `69.2%` | **`-17.9 pts`** |
| `social_engineering` | `100.0%` | `87.5%` | **`-12.5 pts`** |
| `mule_ring + sim_swap_takeover` | `92.9%` | `82.9%` | **`-10.0 pts`** |
| `sim_swap_takeover` | `100.0%` | `96.8%` | `-3.2 pts` |
| `structuring` | `100.0%` | `100.0%` | `0.0 pts` |

---

## 5. Known Failure Modes & Misleading Explanations
1. **Merchant / Family-Device False Positives:** On clean test data, a `legit_hard_negative` (`trueLabel = 0`) scored **`89.3%` fraud (`HOLD`)** driven by `device_account_count = 2.0 (+6.42)`, `payee_pass_through_ratio = 0.637 (+6.37)`, and `payee_risk_prior = 0.409 (+5.38)`. SHAP explains *why the model worried*, **not** ground-truth guilt.
2. **Novel / Shifted Fraud Typologies:** Unseen `mule_ring` drops `-17.9 pts` zero-shot; adding label noise + `crypto_p2p_mule` / `dormant_burst` drops overall PR-AUC by `-0.2198`.
3. **Prior-Label Staleness / Feedback Loop Bias:** `payee_risk_prior` can degrade or leak if unmatured labels are fed back prematurely, or if released false positives are never captured.
4. **Amount Shortcut Mitigation:** Verified by `test_no_raw_amount_shortcut_bias` (legit `₹45k` tuition scores `0.0001 ALLOW`; fraud `₹499` screen-share + collect + mule scores `0.9975 HOLD`).

---

## 6. Monitoring, Feedback & Governance
- **Drift Detection (`ml-service/scripts/drift_demo.py`):** PSI/KS checks across all 16 features (`healthy maxPSI = 0.1031` → `shifted wave maxPSI = 5.1331`, triggering `drifted` alert across 9 features).
- **Fallback Scorer Disclosure:** When the Python FastAPI ML service is unreachable, Node degrades to **`heuristic_fallback`** — a hand-weighted logistic formula, **not** a trained GBDT.
- **Retraining Feedback Loop (`backend/src/services/feedback.ts`):** Every verified officer `APPROVE_FREEZE_STR` (`label = 1`, `PRINCIPAL_OFFICER` only) and `RELEASE_FALSE_POSITIVE` (`label = 0`) appends a JSONL record exposed via authenticated `GET /api/feedback/stats` and officer-only `GET /api/feedback/export`.
- **Privacy & Oversight:** DPDP Act 2023 PII masking gateway strips Name, VPA, Email, Phone, Account, Aadhaar, and PAN before LLM escalation. Mandatory human sign-off prevents autonomous permanent freezes.
