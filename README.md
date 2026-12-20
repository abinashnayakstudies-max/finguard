<div align="center">

# FinGuard

### Explainable, Human-in-the-Loop UPI Fraud Detection, Mule-Ring Investigation & Compliance Reporting

[![Live Demo](https://img.shields.io/badge/Live_Demo-finguard--five--theta.vercel.app-2dd4bf?style=for-the-badge&logo=vercel&logoColor=06101b)](https://finguard-five-theta.vercel.app)
[![Backend API](https://img.shields.io/badge/API-Render_Live-46E3B7?style=for-the-badge&logo=render&logoColor=06101b)](https://finguard-backend-fjwr.onrender.com/api/health)
[![GitHub CI](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/abinashnayakstudies-max/finguard/actions)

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
> FinGuard is an **engineering & placement prototype**, **not** connected to live bank accounts or NPCI UPI rails. All ML metrics below are measured on **PaySim-schema + synthetic UPI behavioral signals** (NOT real bank traffic) and measure **separability on synthetic data** — **not** real-world fraud detection accuracy. The 6.3M-row Kaggle PaySim CSV is not bundled (`evaluate.py --paysim-csv <path>` is provided to run on real PaySim). Render's free tier sleeps after ~15 min idle, so the first request after sleep takes ~30–45s (shown live on the Sign-in screen as a **`Waking server (~30s)...`** status pill).

---

## Screenshots

| Executive Dashboard | Split-Panel Sign-in & OTP | Policy RAG Assistant |
| :---: | :---: | :---: |
| ![Executive Dashboard](./docs/screenshots/dashboard.png) | ![Sign-in Page](./docs/screenshots/signin.png) | ![Policy RAG Chat](./docs/screenshots/policy-rag.png) |

### Demo Login Credentials
| Role | Email | Password |
| :--- | :--- | :--- |
| **Fraud Analyst** | `analyst@finguard.ai` | `Demo@1234` *(1-click button)* |
| **Principal Officer** | `officer@finguard.ai` | `Demo@1234` *(1-click button)* |
| **Custom Signup** | Any Gmail / Email | 2-step **OTP verification** (Demo OTP preview by default; set `SMTP_USER` + `SMTP_PASS` on Render for real Gmail delivery) |

---

## How a Single Payment Flows Through FinGuard

1. **Pre-Settlement ML Check (`model scoring p95: 7.5–21.8 ms`):** Extracts 16 point-in-time signals and scores fraud probability with **SHAP attributions**. *(Full end-to-end scoring + SHAP + counterfactuals is `p95: 63–98 ms` in-process, excluding HTTP network hop — varies with CPU load.)*
2. **3-Tier Router** *(thresholds tuned on the **validation** split, never the test split: `t_nudge = 0.55`, `t_hold = 0.70`)*:
   - **`< 0.55` → `ALLOW`:** Settles immediately with zero friction and zero LLM cost.
   - **`0.55 – 0.70` → `30s NUDGE`:** Shows a Hindi/English warning prompt with a cooling-off timer and zero-liability dispute button.
   - **`≥ 0.70` → `INTERIM HOLD`:** Reversible pause; escalates only this top ~4.8% to the investigation agent.
3. **PII-Masked Investigation (Hold only):** Tokenizes names, VPAs, email, phone, account numbers, Aadhaar, and PAN (`DPDP-2023/SEC-08`), builds a **2-hop mule-ring graph**, retrieves **RBI / NPCI / FIU-IND** clauses via hybrid RAG, and drafts a cited summary.
4. **Mandatory Human Sign-Off:** AI can never permanently freeze an account alone (`RBI/DOS/2024-25/118 Clause 4.3`). Officers approve a freeze + **FIU-IND STR JSON export** or release as a false positive.

---

## Evaluation & Honest Benchmarks (`ml-service/artifacts/metrics.json`)

Evaluated on a **strict chronological split** by monotonic `timestamp_step` (**`14,000` synthetic events**: `8,400` train / `2,800` val / `2,800` untouched future test; fraud rate `4.5%`). Thresholds (`t_nudge = 0.55`, `t_hold = 0.70`) and Platt calibration are fit **strictly on the validation split** and evaluated once on test.

### 1. Model Comparison & Paired Bootstrap 95% CIs (Test Split, `n = 2,800`, `137` fraud)

| Model | PR-AUC *(95% CI, 500 bootstraps)* | ROC-AUC | Recall @ 80%P | Brier Score | Model Scoring p95 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Static Rule Baseline** | `0.2339` | `0.7937` | `6.6%` | `0.05825` | `0.05 ms` |
| **Logistic Regression** *(scaled, balanced)* | `0.9875` (`[0.9750, 0.9961]`) | `0.9990` | `98.5%` | `0.00874` | `0.45 ms` |
| **Random Forest** *(160 trees, balanced)* | `0.9924` | `0.9986` | `99.3%` | `0.00249` | `20.89 ms` |
| **Primary (`HistGradientBoosting`)** | **`0.9920`** (`[0.9770, 0.9995]`) | **`0.9978`** | **`99.3%`** | **`0.00247`** | **`21.80 ms`** |

- **Why not Logistic Regression? (Honest answer):** Paired bootstrap difference **`Δ PR-AUC (HGB − LR) = +0.0047` with 95% CI `[-0.0059, +0.0154]`** — it **crosses zero**, so the gap is **within sampling noise** on this dataset. Boosting was chosen for non-linear feature interactions and tree-SHAP compatibility (`TreeExplainer`), while **Logistic Regression (`0.45 ms` p95) is a completely valid choice** for a latency-critical production path.
- **Why did the static rule baseline change from `0.1651` to `0.2339`?** Regenerating the dataset at `14,000` rows with chronological splitting slightly changed the test-split fraud prevalence and hard-negative density.

### 2. Most Important Result — PaySim-Core-Only Ablation

| Feature Set | PR-AUC | ROC-AUC | Takeaway |
| :--- | :---: | :---: | :--- |
| **PaySim-Core Only** (`log_amount`, `amount_vs_avg_ratio`, `balance_drain_ratio`) | **`0.4646`** | `0.9263` | Raw amount & balance alone get only **0.46** |
| **Full 16 Features** *(PaySim-core + synthetic UPI signals)* | **`0.9920`** | `0.9978` | Behavioral features drive the lift — and they are synthetic |

> **Key takeaway (viva line):** *"On amount and balance alone it gets **0.46**. The behavioral features are what lift it, and those are synthetic, so **0.99** shows separability on synthetic data — **not** real-world accuracy."*  
> **Real Kaggle PaySim CSV** is not bundled here (requires Kaggle download). Run:  
> `python ml-service/scripts/evaluate.py --paysim-csv path/to/PS_20174392719_1491204439457_log.csv`

### 3. Leave-One & Leave-Two-Typology-Out (Zero-Shot Generalization)

Every fraud typology was removed individually from training — **plus `mule_ring + sim_swap_takeover` removed together** so no correlated layering pattern remained:

| Held-Out Typology | Excluded Train | Test Unseen | Full Model Recall @ `t_hold` | Zero-Shot Recall @ `t_hold` | Drop |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`mule_ring`** | `130` | `39` | `87.2%` | **`69.2%`** | **`-17.9 pts`** |
| **`social_engineering`** | `101` | `32` | `100.0%` | **`87.5%`** | **`-12.5 pts`** |
| **`mule_ring + sim_swap_takeover`** | `195` | `70` | `92.9%` | **`82.9%`** | **`-10.0 pts`** |
| **`sim_swap_takeover`** | `65` | `31` | `100.0%` | **`96.8%`** | `-3.2 pts` |
| **`structuring`** | `79` | `35` | `100.0%` | **`100.0%`** | `0.0 pts` |

*Honest note:* Holding out `mule_ring` drops recall sharply (`-17.9 pts`), and holding out `social_engineering` drops `-12.5 pts`, confirming that the model genuinely relies on typology-specific patterns. `structuring` stays flat because its velocity/pass-through signals overlap heavily with remaining typologies.

### 4. Raw Test Confusion Counts & Bootstrap Recall Range

Out of **`2,800` test events** (`137` fraud, `2,663` legit) at validation-tuned `t_nudge = 0.55` / `t_hold = 0.70`:
- **`HGB Recall @ t_hold`:** **`96.3%`** (`95% bootstrap CI: [93.1%, 99.2%]`)
- **`ALLOW` (`< 0.55`):** `2,663` events (**`5` missed fraud** allowed)
- **`NUDGE` (`0.55 – 0.70`):** `2` events (`0` TP, `2` FP)
- **`HOLD` (`≥ 0.70`):** `135` events (`4.82%` escalation) — **`132` TP, `3` FP**

### 5. Probability Calibration Check (Non-Result — Kept Raw)

| Calibration | Brier Score *(lower = better)* | ECE *(lower = better)* |
| :--- | :---: | :---: |
| **Raw `HistGradientBoosting`** *(kept)* | `0.00247` | **`0.00218`** |
| **Platt Sigmoid (fit on validation split)** | `0.00232` | `0.00232` |

*Decision:* **Raw scores were already well calibrated on synthetic data, so I kept them** (Platt scaling made ECE slightly worse: `0.00232` vs `0.00218`).

### 6. Latency Breakdown (Separated Honestly)

| Measurement | p50 | p95 | What Is Included |
| :--- | :---: | :---: | :--- |
| **Model scoring only** | `8.84 ms` | **`21.80 ms`** | Pure `model.predict_proba` (varies ~7.5–22 ms across CPU load) |
| **End-to-end w/ explanations** | `23.16 ms` | **`98.35 ms`** | Feature vector + score + SHAP occlusion + counterfactuals *(in-process, excl. HTTP hop)* |

### 7. Permutation Feature Importance vs. Mean `|SHAP|` (Top 5)

| Feature | Permutation ΔPR-AUC | Mean `|SHAP|` (log-odds) |
| :--- | :---: | :---: |
| `tx_velocity_1h` | `0.0653` | `0.1329` |
| `payee_pass_through_ratio` | `0.0515` | `0.3695` |
| `payee_risk_prior` | `0.0165` | `0.1911` |
| `device_account_count` | `0.0153` | `0.2325` |
| `geo_velocity_kmh` | `0.0089` | `0.0751` |

#### Real Example Where the Local Explanation Is Misleading (`false_positive`)
- **Test case:** `legit_hard_negative` (**true label `0`**), predicted **`89.3%` fraud (`HOLD`)**
- **Top SHAP attributions:** `device_account_count = 2.0 (+6.42)`, `payee_pass_through_ratio = 0.637 (+6.37)`, `payee_risk_prior = 0.409 (+5.38)`
- **Why it matters:** Legitimate high-volume merchants and shared family devices mimic mule-ring features. SHAP faithfully explains *why the model worried*, **not** whether the customer is actually guilty — which is why mandatory human sign-off exists.

### 8. Amount-Confounding Fix (`test_no_raw_amount_shortcut_bias`)
Early testing caught shortcut bias where large benign payments (`₹45k` tuition → `0.9494 HOLD`) were flagged while small scams (`₹499` screen-share + collect + mule → `0.1817 ALLOW`) slipped through. After rebalancing the dataset with high-value legitimate transfers + micro-scam fraud:
- Legit `₹45k` tuition (known payee, day): `0.9494 HOLD` → **`0.0001 ALLOW`**
- Legit `₹85k` rent (known payee, day): `0.7037 NUDGE` → **`0.0002 ALLOW`**
- Fraud `₹499` (screen-share + collect + mule): `0.1817 ALLOW` → **`0.9975 HOLD`**

---

## All 16 Features & Point-in-Time Leakage Audit

Every feature is computed **strictly before settlement** using historical/device state available at `t_tx` (zero future labels or post-settlement reversals):

| Feature | Definition (Pre-Settlement) | Why It Cannot Leak the Label |
| :--- | :--- | :--- |
| `log_amount` | `log1p(amount_inr)` | Known at payment initiation |
| `amount_vs_avg_ratio` | `amount / sender_30d_avg` | Uses strictly past 30-day rolling mean (`< t_tx`) |
| `balance_drain_ratio` | `amount / old_balance_orig` | Pre-debit balance only (`newbalanceOrig` excluded) |
| `tx_velocity_10m` / `tx_velocity_1h` | Rolling sender tx counts | Trailing window `(t-10m, t)` / `(t-1h, t)` |
| `is_new_payee` | Sender has never paid VPA before | Historical graph lookup strictly `< t_tx` |
| `payee_fan_in_1h` | Distinct inbound senders to payee | Trailing 1-hour counter only |
| `payee_pass_through_ratio` | Historical outflow/inflow ratio | Computed over prior settled 30-min window |
| `device_account_count` | Distinct KYC accounts on `deviceId` | Pre-existing device binding registry |
| `sim_swap_hours_ago` | Hours since telecom SIM event | External telco signal before auth |
| `screen_share_active` | OS overlay detection flag | Real-time client telemetry at UPI PIN screen |
| `is_night_tx` | `00:00–05:00 IST` flag | Request timestamp |
| `is_collect_request` | Inbound pull/collect vs push pay | Payment rail metadata |
| `near_threshold_structuring` | Within 10% below ₹10k/₹25k/₹50k | Derived from `amount` only |
| `geo_velocity_kmh` | Implied speed vs previous login | Current vs *prior* device IP/GPS fix |
| `payee_risk_prior` ⚠️ | Historical fraud prior of payee | **Main leakage risk to guard in production:** must use *closed/matured* past fraud labels strictly `< t_tx − chargeback_window`, never the current or future labels. |

---

## Hybrid Policy RAG (40-Query Eval) & Agent Architecture

### 40-Query RAG Benchmark (Strict 50/50 Split: `20 dev` / `20 held-out test`)

Abstention threshold **`t = 0.52`** is tuned **strictly on the 20-query DEV split** (`16` answerable + `4` unanswerable), then evaluated once on the **20-query HELD-OUT TEST split** (`16` answerable + `4` unanswerable):

| Metric | Dev (`20` Qs) | Held-Out Test (`20` Qs) | Notes |
| :--- | :---: | :---: | :--- |
| **Hit@1 / Hit@3 / MRR@3** | `100% / 100% / 1.000` | **`100% / 100% / 1.000`** | Easy over only 5 curated docs (`18` chunks) |
| **Lexical Faithfulness** | `94.48%` | **`92.89%`** | Token-overlap ratio only — *not* semantic/NLI |
| **Unanswerable Abstention** | `4/4` (`100%`) | **`4/4` (`100%`)** | Threshold `0.52` tuned strictly on dev |
| **Answerable False Abstention** | `0/16` (`0%`) | **`0/16` (`0%`)** | Small clean query set; paraphrases will score lower |

**How to upgrade faithfulness from lexical → semantic:** Replace `verify_faithfulness()` with a **cross-encoder NLI model** (e.g., `DeBERTa-v3-mnli` scoring entailment vs contradiction per sentence) or **LLM-as-a-judge claim decomposition** checking each atomic claim against retrieved circular text.

### Why LangGraph.js Instead of a Plain Function Chain?
A plain `async` pipeline (`pii → graph → rag → report`) works for a single synchronous demo — **what LangGraph.js adds**:
- **Typed shared state + reducer (`trace`)** producing an auditable, append-only node execution trace out of the box.
- **Native graph topology & conditional routing** (easy to branch `SIM_SWAP` vs `MULE_RING` sub-investigations without sprawling `if/else`).
- **Checkpoint / `interrupt()` readiness for durable human-in-the-loop pause:** An officer can review an alert hours later across server restarts and resume from the exact node state. *(Honest note: in this single-process demo, step 5 pauses via `status = "AWAITING_APPROVAL"` in local state; production would attach a Postgres checkpointer.)*

---

## Auth & Engineering Polish Notes

- **Custom Auth Tradeoff:** FinGuard uses Node's built-in `crypto.scryptSync` (salted hashing) + HMAC-SHA256 Bearer tokens + optional **Gmail SMTP (`nodemailer`) / Resend** 2-step OTP signup for zero-external-vendor demo setup. **Tradeoffs vs standard library (Auth0 / Clerk / Better Auth):** no built-in refresh-token rotation, TOTP MFA, session revocation list, or OAuth PKCE; **mutating API routes aren't currently gated by server-side `401` RBAC middleware** (UI gates behind Sign-in for demo ergonomics). Production hardening: switch to Auth0/Clerk/Better Auth with `httpOnly; Secure; SameSite=Lax` cookies, strict server RBAC, and Maker-Checker dual approval.
- **Render Free-Tier Cold Start UX:** On load, `LoginView` pings `/api/health` and displays **`Connecting...` → `Waking server (~30s)...` → `Backend ready`** so visitors know when Render is waking up.
- **Policy RAG Chat Persistence:** Stored in `sessionStorage` across tab switches with a clear button.
- **Isolated Tests:** `npm test` writes to a temporary `os.tmpdir()` store file so tests never touch dev data.

---

## Quick Start & Deployment

```bash
# 1. ML Microservice (:8000)
cd ml-service
pip install -r requirements-deploy.txt
python scripts/evaluate.py          # Chronological split, ablation, LOTO, calibration, 40-query RAG
uvicorn app.main:app --port 8000

# 2. Backend (:4000)
cd backend && npm install && npm run dev

# 3. Frontend (:5173)
cd frontend && npm install && npm run dev
```

- **Docker Compose:** `cp .env.example .env && docker compose up --build` (Postgres, Redis, Qdrant, ML, Backend, Frontend).
- **Cloud:** Frontend on **Vercel** (`frontend/vercel.json`) · Backend + ML on **Render Blueprint** (`render.yaml`).
- **Verification & CI:** Every push runs [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (7 ML tests incl. anti-bias, backend `tsc` + 9 unit/HTTP/SSE/auth/OTP tests, frontend `tsc -b && vite build`).

*MIT License · Built as a portfolio & placement project.*
