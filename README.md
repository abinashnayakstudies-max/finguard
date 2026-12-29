<div align="center">

# FinGuard

### Explainable, Human-in-the-Loop UPI Fraud Detection, Mule-Ring Investigation & Compliance Reporting

[![Live Demo](https://img.shields.io/badge/Live_Demo-finguard--five--theta.vercel.app-2dd4bf?style=for-the-badge&logo=vercel&logoColor=06101b)](https://finguard-five-theta.vercel.app)
[![Backend API](https://img.shields.io/badge/API-Render_Live-46E3B7?style=for-the-badge&logo=render&logoColor=06101b)](https://finguard-backend-fjwr.onrender.com/api/health)
[![GitHub CI](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/abinashnayakstudies-max/finguard/actions)
[![Model Card](https://img.shields.io/badge/Model_Card-MODEL__CARD.md-3b82f6?style=for-the-badge)](./MODEL_CARD.md)

![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Microservice-009688?logo=fastapi&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph.js-Agentic_AI-1C3C3C?logo=langchain&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=06101b)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-Ready-2496ED?logo=docker&logoColor=white)

</div>

> **⚠️ Prototype & Synthetic Data Disclaimer:**  
> FinGuard is an **engineering & placement prototype**, **not** connected to live bank accounts or NPCI UPI rails. The main 16-feature benchmarks use **PaySim-schema + synthetic UPI behavioral signals**, and we also report a **real Kaggle PaySim** run (`2.77M` `TRANSFER`/`CASH_OUT` rows, chronological 70/30 split — CSV itself is gitignored/not bundled). Even Kaggle PaySim is a simulator, so these numbers measure **separability on benchmark data — not real-world NPCI UPI fraud accuracy**. Render's free tier sleeps after ~15 min idle, so the first request after sleep takes ~30–45s (shown live on the Sign-in screen as a **`Waking server (~30s)...`** status pill).

<p align="center">
  <img src="./docs/images/demo.gif" alt="FinGuard Product & Evaluation Walkthrough" width="900" />
</p>

---

## Architecture

<p align="center">
  <img src="./docs/images/architecture.png" alt="FinGuard Cascaded ML-to-Agent Architecture" width="920" />
</p>

### How a Single Payment Flows Through FinGuard
1. **Pre-Settlement ML Check (`model scoring p95: 8.82 ms` in latest `metrics.json`):** Extracts 16 point-in-time signals and scores fraud probability with **SHAP attributions**. *(In-process scoring + SHAP + counterfactuals is `p95: 50.78 ms`, excluding HTTP hop — varies with CPU load.)*
2. **3-Tier Router** *(validation-tuned thresholds on clean split: `t_nudge = 0.55`, `t_hold = 0.70`)*:
   - **`< 0.55` → `ALLOW`:** Settles immediately with zero friction and zero LLM cost.
   - **`0.55 – 0.70` → `30s NUDGE`:** Hindi/English warning prompt with cooling-off timer and zero-liability dispute loop.
   - **`≥ 0.70` → `INTERIM HOLD`:** Reversible pause; escalates only this top `~4.8%` to the investigation agent.
3. **PII-Masked Investigation (Hold only):** Tokenizes names, VPAs, email, phone, account numbers, Aadhaar, and PAN (`DPDP-2023/SEC-08`), builds a **2-hop mule-ring graph**, retrieves **RBI / NPCI / FIU-IND** clauses via hybrid BM25 + TF-IDF RAG, and drafts a cited case summary.
4. **Mandatory Human Sign-Off + Closed-Loop Feedback:** AI can never permanently freeze an account alone (`RBI/DOS/2024-25/118 Clause 4.3`). Officer decisions (`APPROVE_FREEZE_STR` → `1`, `RELEASE_FALSE_POSITIVE` → `0`) export FIU-IND STR JSON and append directly to a **JSONL retraining dataset** (`/api/feedback/stats`, `/api/feedback/export`).

### Accessing the Live Demo
Two **public seeded demo accounts** are provided for reviewer convenience (both share the public demo password **`Demo@1234`**, shown on the Sign-in screen and hashed with `scrypt` in `backend/src/services/auth.ts` — intended **only** for this public demo, never production):
- `analyst@finguard.ai` (`FRAUD_ANALYST` — investigate, dispute, release false positives)
- `officer@finguard.ai` (`PRINCIPAL_OFFICER` — also approve debit freezes & export feedback JSONL)

Custom accounts require **2-step Gmail / email OTP verification** (`ALLOW_DEMO_OTP=true` enables Demo OTP preview for this public demo; production fails closed with `503` unless `SMTP_USER`+`SMTP_PASS` or `RESEND_API_KEY` are set) and are **always assigned `FRAUD_ANALYST` server-side**. Cases, SSE stream (via 60s single-purpose ticket), simulator controls, policy chat, decisions, disputes, STR exports, audit logs, and feedback endpoints all require a verified Bearer token (`401`/`403`/`409`). Reverse `tokenMap` and raw Aadhaar/PAN/phone/account are stripped/masked from client responses, and `approvedBy` is derived strictly from the signed token.

---

## Evaluation & Honest Benchmarks

Full one-page model documentation lives in **[`MODEL_CARD.md`](./MODEL_CARD.md)** (`ml-service/artifacts/metrics.json` & `hard_eval.json`).

### 1. Clean Synthetic Split vs. Hard / Noisy 5-Seed Stress Test

Evaluated on a **shuffled 60/20/20 split** (`14,000` synthetic events: `8,400` train / `2,800` val / `2,800` untouched test; *note: `generate_data.py` shuffles before assigning `timestamp_step`, so the synthetic split is i.i.d. shuffled while the real Kaggle PaySim split below is true chronological `step`*). The **Hard/Noisy variant** adds SME/family-device overlap, telemetry jitter, **`1.2%` symmetric label noise**, and 2 shifted fraud generators (`crypto_p2p_mule`, `dormant_burst`) averaged over 5 seeds (`11, 22, 33, 42, 77`):

| Model | Clean Test PR-AUC *(95% CI)* | Hard/Noisy 5-Seed PR-AUC *(mean ± std)* | Drop | Model Scoring p95 |
| :--- | :---: | :---: | :---: | :---: |
| **Static Rule Baseline** *(`evaluate.py`)* | `0.2339` | — | — | `0.05 ms` |
| **Tuned Weighted Rule** *(`hard_eval_and_plots.py`)* | `0.8897` | `0.4188 ± 0.0362` | `-0.4709` | — |
| **Logistic Regression** *(scaled, balanced)* | `0.9875` (`[0.9750, 0.9961]`) | `0.7460 ± 0.0284` | `-0.2415` | `0.23 ms` |
| **Random Forest** *(160 trees, balanced)* | `0.9924` | — | — | `7.07 ms` |
| **Primary (`HistGradientBoosting`)** | **`0.9920`** (`[0.9770, 0.9995]`) | **`0.7722 ± 0.0383`** | **`-0.2198`** | **`8.82 ms`** |

<p align="center">
  <img src="./docs/images/pr_curves.png" alt="Precision-Recall Curves: Clean vs Hard Noisy Split" width="900" />
</p>

- *Note on rule baselines:* `evaluate.py` uses a naive `static_rule_score()` (`0.2339`), while `hard_eval_and_plots.py` uses a stronger val-tuned weighted rule (`0.8897` clean / `0.4188 ± 0.0362` hard) for a fairer ML comparison.
- *Note on plot vs table:* `pr_curves.png` plots the single `seed=42` split (`0.818` HGB / `0.775` LR / `0.453` Tuned Rule); the table above reports the 5-seed mean (`0.772 ± 0.038` HGB).
- **Why not Logistic Regression?** Paired bootstrap `Δ PR-AUC (HGB − LR) = +0.0047 [-0.0059, +0.0154]` crosses zero on clean data — boosting was chosen for feature interactions and tree-SHAP tooling, while **Logistic Regression (`0.45 ms` p95)** is a completely valid choice for latency-critical production paths.

### 2. Threshold Workload, Confusion Matrix & Cost-Based Analysis (Hard/Noisy Test, `seed=42`, `n = 2,800`, `161` fraud)

| Threshold | Precision | Recall | TP | FP | TN | FN | Analyst Alerts / 10k tx |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`0.35`** | `63.2%` | `82.0%` | `132` | `77` | `2,562` | `29` | `746.4` |
| **`0.55`** *(clean `t_nudge`)* | `83.6%` | `78.9%` | `127` | `25` | `2,614` | `34` | `542.9` |
| **`0.70`** *(clean `t_hold`)* | `90.3%` | `75.2%` | `121` | `13` | `2,626` | `40` | `478.6` |
| **`0.72`** | `90.2%` | `74.5%` | `120` | `13` | `2,626` | `41` | `475.0` |

<p align="center">
  <img src="./docs/images/cost_curve.png" alt="Cost-Based Hold Threshold Analysis" width="760" />
</p>

Assuming **`₹15,000` missed fraud loss (`FN`)** vs **`₹400` false hold friction/review cost (`FP`)**, selecting the threshold strictly on the **hard validation split** picks **`t = 0.25`** (`val ₹1,999,286 / 10k tx`), yielding an **untouched test loss of `₹1,641,429 / 10k tx`** (`FP = 174`, `FN = 26`). *(Previously picking on test gave `t = 0.45` / `₹1,619k` — fixed so threshold selection never peeks at test data.)*

### 3. PaySim-Core Ablation & Real Kaggle PaySim (`6.36M` Scanned → `2.77M` Fraud-Bearing Rows)

All **`6,362,620`** rows of Kaggle PaySim are scanned. Following standard PaySim practice, we evaluate on the **`2,770,409` `TRANSFER` + `CASH_OUT` rows** because they contain **100% (`8,213 / 8,213`)** of all fraud cases — the other **`3,592,211`** rows (`PAYMENT`: `2,151,495`, `CASH_IN`: `1,399,284`, `DEBIT`: `41,432`) have **`0` fraud** (excluding them makes the benchmark *harder*, not easier):

| Benchmark & Feature Set | Rows / Test Fraud | PR-AUC | ROC-AUC | Recall @ 80%P | Takeaway |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Synthetic — PaySim-Core Only** (`log_amount`, `amount_vs_avg_ratio`, `balance_drain_ratio`) | `2,800` / `137` | **`0.4646`** | `0.9263` | `12.4%` | Raw amount/balance alone get **0.46** on our synthetic split |
| **Synthetic — Full 16 Features** *(+ synthetic UPI signals)* | `2,800` / `137` | **`0.9920`** | `0.9978` | `99.3%` | Synthetic behavioral features drive the lift |
| **Real Kaggle PaySim — Pre-Settlement Only** (`log_amount`, `log_old_balance_orig`, `balance_drain_ratio`) | `2,770,409` / `4,580` | **`0.8656`** | `0.9989` | **`68.3%`** | Strict chronological `step` 70/30 split, zero `newbalanceOrig` leakage |
| **Real Kaggle PaySim — Leaky Diagnostic** *(`+ newbalanceOrig == 0`)* | `2,770,409` / `4,580` | `0.9193` | `0.9993` | `84.1%` | **+`0.0537` PR-AUC / +`15.7 pts` R@80P inflation** from simulator balance-zeroing quirk |

*Honest note:* PaySim (`PS_20174392719_1491204439457_log.csv`, gitignored) is itself a mobile-money simulator where fraud frequently drains `100%` of `oldbalanceOrg`, explaining why pre-settlement PaySim features score `0.8656` vs `0.4646` on our harder synthetic ablation. Reproduce with:  
`python ml-service/scripts/evaluate.py --paysim-csv path/to/PS_20174392719_1491204439457_log.csv`

### 4. Leave-One & Leave-Two-Typology-Out, Calibration & Misleading SHAP
- **Zero-Shot Recall @ `t_hold = 0.70`:** `mule_ring` **`-17.9 pts`** (`87.2% → 69.2%`), `social_engineering` **`-12.5 pts`** (`100.0% → 87.5%`), `mule_ring + sim_swap_takeover` **`-10.0 pts`** (`92.9% → 82.9%`), `sim_swap_takeover` `-3.2 pts`, `structuring` `0.0 pts`.
- **Clean Split Raw Confusion (`n = 2,800`, `137` fraud):** `ALLOW`: `2,663` (`5` missed fraud), `NUDGE`: `2` (`2` FP), `HOLD`: `135` (`4.82%` escalation; `132` TP, `3` FP). Recall @ `t_hold`: **`96.3%` (`95% CI: [93.1%, 99.2%]`)**.
- **Calibration (Non-Result):** Raw HGB ECE **`0.00218`** vs validation-fit Platt sigmoid **`0.00232`** — raw scores kept.
- **Misleading Local Explanation (`false_positive`):** A `legit_hard_negative` (`trueLabel = 0`) scored **`89.3% HOLD`** (`device_account_count = 2.0 (+6.42)`, `payee_pass_through_ratio = 0.637 (+6.37)`, `payee_risk_prior = 0.409 (+5.38)`). SHAP explains *why the model worried*, not guilt.
- **Amount-Confounding Fix (`test_no_raw_amount_shortcut_bias`):** Legit `₹45k` tuition dropped `0.9494 → 0.0001 ALLOW`; fraud `₹499` screen-share + collect + mule jumped `0.1817 → 0.9975 HOLD`.

---

## System Testing, Drift, Feedback & Hardening

### Concurrent Load Test & Failure Testing
- **Load Test (`ml-service/scripts/load_test.py` → `ml-service/artifacts/load_test.json`):** `200` concurrent `POST /api/check` requests (`concurrency = 20`, local Node backend w/ parity scorer fallback):
  - **`200/200` succeeded (`0.0%` errors)** · **`52.5 req/s`** · **`p50 = 371.0 ms` / `p95 = 517.54 ms` / `p99 = 531.72 ms`**
  - *Honest bottleneck note:* End-to-end concurrent latency is dominated by synchronous JSON-file persistence (`fs.writeFileSync`) + ML connection-refuse fallback rather than model scoring (`0.45–21.8 ms`). A ready-to-run **`k6` script** is also included at [`tests/load/k6_finguard.js`](./tests/load/k6_finguard.js).
- **Failure & Hardening Integration Tests (`backend/src/tests/runTests.ts`, `9/9` passing):**
  - **ML microservice down:** gracefully degrades to **`heuristic_fallback`** (honestly labelled hand-weighted logistic formula, not a GBDT) without dropping payments.
  - **Auth & RBAC enforced:** unauthenticated calls to case decisions, disputes, STR export, audit log, and feedback endpoints return **`401`**; `FRAUD_ANALYST` attempting freeze approval or feedback export returns **`403`**; `/auth/register` requires OTP and ignores client-supplied `role`; `approvedBy` comes strictly from the verified token (forged body ignored).
  - **Honest missing-data reporting:** `/api/metrics` returns `drift.overallStatus = "unavailable"` / `maxPsi = null` and `avgFaithfulness = null` when data is missing (no fabricated healthy defaults).
  - **Rate limiting:** sliding-window limiter (`20 req/min` on auth/OTP, `60 req/min` on `/api/check`) returns `429` + `Retry-After`.
  - **Input validation:** malformed login, OTP, policy query, and officer decision payloads return strict `400` responses via `zod`.
  - **Production `AUTH_SECRET` guard:** verified `NODE_ENV=production` without a strong `AUTH_SECRET` (16+ chars) fails fast with exit code `1`.
  - **Structured observability:** every response emits `X-Request-Id` with single-line JSON request logs (`requestLogger`).
- **Drift Alert Demo (`ml-service/scripts/drift_demo.py`):**
  - **Baseline window:** `status = healthy`, `maxPsi = 0.1031`, `drifted = []`.
  - **Shifted wave:** `status = drifted`, **`maxPsi = 5.1331`** across **9 features** (led by `device_account_count` `PSI 5.13`, `payee_fan_in_1h` `PSI 3.26`, `payee_pass_through_ratio` `PSI 2.49`).
- **Analyst Feedback Loop (`backend/src/services/feedback.ts`):** Every freeze approval (`label = 1`) and false-positive release (`label = 0`) appends a full 16-feature JSONL record exposed via `GET /api/feedback/stats` and `GET /api/feedback/export`.

---

## Hybrid Policy RAG & LangGraph.js Agent

- **40-Query RAG Split (`20 dev` / `20 held-out test`, 5 RBI/NPCI/FIU/DPDP docs, 18 chunks):**
  - Abstention threshold **`t = 0.52`** tuned strictly on dev.
  - Held-out test: **Hit@1 `100%`**, **MRR@3 `1.000`**, **Lexical Faithfulness `92.89%`**, **Unanswerable Abstention `4/4`**, **False Abstention `0/16`**. *(Lexical overlap only — upgrade to cross-encoder NLI like `DeBERTa-v3-mnli` for semantic faithfulness.)*
- **Why LangGraph.js?** Typed shared state + append-only execution `trace`, clean conditional branching, and native `interrupt()` / checkpoint readiness for durable human-in-the-loop pauses across restarts.

---

## Screenshots

| Held Payments Queue (Dashboard) | Model Performance (PaySim & Stress Test) |
| :---: | :---: |
| ![Held Payments Dashboard](./docs/screenshots/dashboard.png) | ![Model Performance Page](./docs/screenshots/model-performance.png) |

| Split-Panel Sign-in & OTP | Policy RAG Assistant |
| :---: | :---: |
| ![Sign-in Page](./docs/screenshots/signin.png) | ![Policy RAG Chat](./docs/screenshots/policy-rag.png) |

---

## Limitations & Future Work

1. **Simulated Benchmarks (Not Live NPCI Traffic):** Both the synthetic UPI behavioral signals and Kaggle PaySim are simulated datasets; retrain and validate on real matured bank chargeback labels before making real-world accuracy claims.
2. **Synchronous File Persistence Under Concurrency:** Local JSON persistence caps concurrent throughput (`52.5 req/s`, `p95 518 ms` at 20 VUs). Swap to PostgreSQL connection pooling + async Redis Streams queue for sub-50 ms HTTP tail latency.
3. **Custom Auth Tradeoffs:** Uses Node `scrypt` + HMAC Bearer tokens with server-side RBAC, mandatory OTP on self-signup, and token-derived audit actors — still lacks refresh-token rotation, MFA, token revocation list, and Maker-Checker dual approval. Migrate to Auth0 / Clerk / Better Auth with `httpOnly; Secure` cookies for production.
4. **Small Policy Corpus & Lexical Faithfulness:** 5 curated circulars / 18 chunks make retrieval easy; expand to full RBI Master Directions with dense embeddings + Qdrant + cross-encoder NLI claim verification.
5. **Ephemeral Free-Tier Hosting:** Render free tier sleeps when idle and uses ephemeral disk (`feedback_labels.jsonl` and local store reset on redeploy). Attach managed Postgres + object storage for durable audit & retraining data.

---

## Quick Start & Verification

```bash
# 1. ML Microservice (:8000) & Evaluations
cd ml-service
pip install -r requirements-deploy.txt
python scripts/evaluate.py               # Chronological split, ablation, LOTO, calibration, 40-query RAG
python scripts/hard_eval_and_plots.py    # 5-seed hard/noisy stress test + PR/cost curves
python scripts/drift_demo.py             # PSI drift alert demo (healthy vs shifted wave)
uvicorn app.main:app --port 8000

# 2. Backend (:4000)
cd backend && npm install && npm test && npm run build

# 3. Concurrent Load Test (uses ephemeral backend)
python ml-service/scripts/load_test.py   # Or: k6 run tests/load/k6_finguard.js

# 4. Frontend (:5173)
cd frontend && npm install && npm run dev
```

- **Docker Compose:** `cp .env.example .env && docker compose up --build` (Postgres, Redis, Qdrant, ML, Backend, Frontend).
- **Cloud:** Frontend on **Vercel** (`frontend/vercel.json`) · Backend + ML on **Render Blueprint** (`render.yaml`, `AUTH_SECRET` auto-generated).
- **CI:** Every push runs [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (ML tests incl. anti-bias, backend `tsc` + 9 suites incl. failure/rate-limit/validation/feedback tests, frontend `tsc -b && vite build`).

*MIT License · Built as a portfolio & placement project.*
