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

**Cascaded ML-to-Agent Funnel** · **100% scored in &lt;35 ms** · **Top ~4% escalated to PII-masked AI Agent** · **Human-in-the-loop by design**

### 🚀 Try It Live — Demo Credentials

| Role | Email | Password | Quick Access |
| :--- | :--- | :--- | :--- |
| **Fraud Analyst** | `analyst@finguard.ai` | `Demo@1234` | 1-click button on Sign-in page |
| **Principal Officer** | `officer@finguard.ai` | `Demo@1234` | 1-click button on Sign-in page |
| **Custom Signup** | Any Gmail / Email | Your choice | 2-step **OTP verification** (Demo OTP preview built in; set `RESEND_API_KEY` for real inbox emails) |

<sub>*Note: Free Render backend/ML services sleep after ~15 min idle; the first request after sleep takes ~30–50s to wake up.*</sub>

</div>

---

## How a Single Payment Flows Through FinGuard (30-Second Summary)

When someone initiates a UPI payment (for example, **₹35,000 to a new payee at 2:00 AM**):

1. **Instant ML Risk Check (<35 ms):** FinGuard extracts 16 behavioral signals (amount vs. 30-day average, velocity, beneficiary fan-in, pass-through ratio, SIM-swap recency, screen-share overlay, structuring) and outputs a **fraud probability** plus **SHAP reasons**.
2. **3-Tier Decision:**
   - **Low risk (`< 0.35`) → `ALLOW`:** Settles immediately with zero friction or AI cost.
   - **Medium risk (`0.35 – 0.72`) → `30s NUDGE`:** Shows a Hindi/English warning prompt with a 30-second cooling-off timer and a one-click scam-dispute button.
   - **High risk (`≥ 0.72`) → `INTERIM HOLD`:** Pauses settlement temporarily and escalates only this top ~4% to the investigation agent.
3. **PII-Masked AI Investigation (Hold only):** Before any LLM sees the event, FinGuard masks names, VPAs, phone numbers, account numbers, Aadhaar, and PAN. It then builds a **2-hop mule-ring graph**, retrieves matching **RBI / NPCI / FIU-IND clauses**, and drafts a cited case report.
4. **Human Sign-Off & Reporting:** FinGuard **never permanently freezes an account on its own**. An analyst reviews the evidence and clicks either **Approve Debit Freeze + Queue STR** (exporting a ready-to-file FIU-IND STR dossier) or **Release as False Positive** (logged for drift monitoring).

---

## How to Use FinGuard (Live Demo Walkthrough)

1. **Sign In:** Visit **[finguard-five-theta.vercel.app](https://finguard-five-theta.vercel.app)** and click **Continue as Fraud Analyst**, or register with **Gmail + OTP**.
2. **Executive Dashboard:** View live KPI sparkline cards, **Fraud Risk Overview** donut chart, **Transaction Risk Trend** line chart (with `72%` hold threshold), **Recent Transactions**, and **Latest Investigation**.
3. **Check a Custom Payment:** Click **`Check Payment`** in the top bar and try the 3 presets (**`₹500 Coffee`**, **`₹9,800 Unfamiliar Collect`**, **`₹35,000 Night SIM-Swap`**) or enter your own values.
4. **Simulate Live Attacks:** Open **`Investigations`** and click **`Normal`**, **`Mule Ring`**, **`Structuring`**, **`SIM Swap`**, **`Scam Call`**, or **`Phish QR`** — or toggle **`Auto-Stream`** for continuous SSE traffic.
5. **Investigate Every Layer:**
   - **`SHAP & Counterfactuals`:** Score-only ML latency (`<35 ms`), risk-increasing/decreasing bars, counterfactuals, and policy citations.
   - **`2-Hop Mule Graph`:** Click nodes to inspect inbound fan-in, shared devices, and cash-out hops; toggle **PII-Masked / Raw VPAs**.
   - **`Agent Trace & HITL`:** Raw-vs-masked DPDP PII diff, 5-step LangGraph trace, and mandatory human approval controls.
   - **`Hindi / English Nudge`:** Live cooling-off timer, **`हिन्दी में देखें`** toggle, and zero-liability **Cancel & Report Scam** dispute loop.
6. **Export, Policy Chat & Docs:** Export **FIU-IND STR** JSON dossiers, inspect the immutable **Audit Log**, query RBI/NPCI circulars in **Policy Assistant**, monitor drift in **Analytics**, or browse the built-in **Docs** tab.

---

## Architecture — Cascaded ML-to-Agent

```mermaid
flowchart LR
  subgraph RT["REAL-TIME PATH (100% of events · <35 ms SLA)"]
    A["1. UPI Event\n(PaySim + behavioral signals)"] --> B["2. ML + SHAP\n(<35 ms scoring)"]
    B --> C{"3. 3-Tier Router"}
    C -->|"< 0.35"| C1["ALLOW\n(Instant settle)"]
    C -->|"0.35 - 0.72"| C2["30s NUDGE\n(Hindi / English warning)"]
    C -->|">= 0.72"| C3["INTERIM HOLD\n(Reversible)"]
  end

  subgraph ESC["ESCALATED PATH (Top ~4% HOLD alerts only)"]
    C3 --> D["4. LangGraph.js Agent\nPII Redaction → 2-Hop Graph\n→ Hybrid Policy RAG → Case Report"]
    D --> E["5. Mandatory Human Gate\nApprove Freeze + FIU-IND STR\nor Release False Positive"]
    E --> F["6. Audit Trail & PSI Drift Monitor\n(Feedback loop)"]
  end
```

### LangGraph.js Escalated Workflow (`backend/src/services/agent.ts`)

```text
START
  └─▶ pii_redact           Masks names, VPAs, phones, accounts, Aadhaar, PAN & email
        └─▶ mule_graph_2hop  Builds 2-hop fan-in, shared device & cash-out graph
              └─▶ policy_rag       Hybrid BM25 + TF-IDF vector RRF + reranker
                    └─▶ case_report      Grounded summary + bilingual nudge + faithfulness check
                          └─▶ human_approval_gate   Pauses for officer sign-off (RBI Clause 4.3)
                                └─▶ END
```

---

## Reproducible Benchmark Results

Evaluated out-of-time on **12,000 PaySim-schema + synthetic UPI behavioral events** (4.5% fraud rate, deliberately decorrelating raw ticket size from fraud labels with high-value legitimate rent/tuition/laptop payments and low-value micro-scam collects). Full JSON output is committed at [`ml-service/artifacts/metrics.json`](./ml-service/artifacts/metrics.json).

| Metric | FinGuard Result | Baseline / Target |
| :--- | :---: | :---: |
| **PR-AUC vs. rule baseline** | **0.9919** (`+0.8268` lift) | Static rules: `0.1651` |
| **ROC-AUC** | **0.9980** | — |
| **Recall @ 80% Precision** | **99.3%** | Static rules: `0.0%` |
| **ML p50 / p95 Latency** | **3.46 ms / 4.43 ms** | Target SLA: `<35 ms` |
| **3-Tier False-Positive Drop** | **80.0%** (`5 → 1` holds) | vs. naive single threshold |
| **Escalation Rate to Agent** | **4.43%** | Target: `~2–5%` |
| **RAG Hit@3 / Faithfulness** | **100% / 94.02%** | 10 canonical BFSI eval queries |
| **Agent Tool-Call Success** | **100%** | PII masking & HITL enforced |

### ML Bias Debugging Story (Amount Confounding Fix)

During testing, we caught a classic **shortcut-learning bug**: the model flagged large legitimate daytime payments (`₹45,000` tuition → `0.9494 HOLD`) while missing low-value behavioral scams (`₹499` screen-share + collect + mule → `0.1817 ALLOW`). After rebalancing the dataset with high-value legitimate transfers + micro-scam fraud, tightening the parity scorer, and adding `test_no_raw_amount_shortcut_bias`:

| Test Case | Before (Amount-Biased) | After (Behavioral) |
| :--- | :---: | :---: |
| Legit ₹45k tuition (known payee, day) | `0.9494` HOLD ❌ | **`0.0001` ALLOW ✅** |
| Legit ₹85k rent (known payee, day) | `0.7037` NUDGE ❌ | **`0.0002` ALLOW ✅** |
| Small fraud ₹499 (screen-share + collect + mule) | `0.1817` ALLOW ❌ | **`0.9975` HOLD ✅** |
| Small fraud ₹1,200 (mule + pass-through) | `0.0565` ALLOW ❌ | **`0.9698` HOLD ✅** |

---

## Key Features

- **Executive Dashboard & Auth Shell**: Split-panel Sign-in / Create Account page with cyber-shield art, `scrypt` + HMAC-SHA256 auth, **2-step Gmail / Email OTP verification**, sidebar navigation, global search, notification bell, avatar menu, and Settings.
- **Real-Time ML Scoring (<35 ms SLA)**: 16 engineered UPI behavioral features. Uses **XGBoost / LightGBM** when installed, or scikit-learn `HistGradientBoostingClassifier` for fast lightweight deploys.
- **SHAP + Actionable Counterfactuals**: Explains risk drivers and computes minimum feature changes to reach a safe tier.
- **Interactive 2-Hop Mule-Ring Graph**: Dynamic SVG layout with Hop 1 → Hop 0 → Hop 2 lanes, clickable node inspector, and PII-masked / raw VPA toggle.
- **Hybrid Policy RAG + Faithfulness Verification**: BM25 + dense TF-IDF vector cosine + RRF + reranker over 5 Indian BFSI regulatory circulars (**Qdrant-ready** in Docker).
- **DPDP Act PII Redaction Gateway**: Deterministic tokenization (`[NAME_01]`, `[VPA_01]`, `[EMAIL_01]`, `[PHONE_01]`, `[ACCT_01]`, `[AADHAAR_01]`, `[PAN_01]`) before any outbound LLM prompt.
- **Mandatory Human-in-the-Loop Gate**: AI applies only reversible interim holds; officers approve freezes/STRs or release false positives.
- **Bilingual Hindi & English Nudge + Dispute Loop**: 30-second cooling-off timer, tipping-off-safe wording, and RBI zero-liability dispute logging.
- **FIU-IND STR Export & Immutable Audit Log**: One-click JSON dossier export and append-only event log.
- **Built-in `Docs` Tab**: Interactive in-app feature catalog, 16 ML signals, regulatory corpus, and API reference.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **ML & Explainability** | Python, FastAPI, HistGradientBoosting (**XGBoost / LightGBM** supported), **SHAP**, counterfactual search, **Evidently / PSI-KS** drift monitor |
| **RAG & Policy Grounding** | Hybrid **BM25 + TF-IDF cosine** with RRF & reranker, faithfulness verifier, **Qdrant** adapter, 5 RBI / NPCI / FIU-IND / DPDP circulars |
| **GenAI & Privacy** | DPDP Act PII redaction, optional **Claude API** (`ANTHROPIC_API_KEY`) with grounded local synthesizer fallback, Hindi/English nudges, FIU-IND STR export |
| **Agentic AI** | **LangGraph.js** (`@langchain/langgraph`), cascaded escalation, 2-hop mule graph tool, mandatory human approval gate |
| **Backend & Auth** | Node.js, TypeScript, Express, SSE live stream, Zod, `crypto.scryptSync` + HMAC-SHA256 auth, optional **Resend** email OTP |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Vite, Lucide icons |
| **Deployment & CI** | **Vercel** (frontend), **Render Blueprint** (backend + ML service), **Docker Compose** (Postgres, Redis, Qdrant), **GitHub Actions CI** |

---

## API Reference

### Backend (`https://finguard-backend-fjwr.onrender.com` / `http://localhost:4000`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/otp/send` | Send 6-digit hashed OTP (Resend email or Demo OTP preview, 30s cooldown) |
| `POST` | `/api/auth/otp/verify` | Verify OTP and issue signed 10-min `verificationToken` |
| `POST` | `/api/auth/register` | Create account (`scrypt` password hash + optional verified email flag) |
| `POST` | `/api/auth/login` | Sign in and return HMAC-SHA256 Bearer token |
| `GET` | `/api/auth/me` | Return authenticated user for Bearer token |
| `GET` | `/api/health` | Service health, ML microservice status, store/cache/LLM modes |
| `GET` | `/api/stream` | Server-Sent Events (SSE) live stream of scored cases & updates |
| `GET` | `/api/cases` | List recent investigation cases and simulator state |
| `GET` | `/api/cases/:caseId` | Full case detail + linked audit trail |
| `POST` | `/api/check` | Score & investigate a custom user-entered UPI payment |
| `POST` | `/api/simulate/trigger` | Inject a UPI event (`normal`, `mule_ring`, `structuring`, `sim_swap`, `social_engineering`, `phishing_qr`) |
| `POST` | `/api/simulate/toggle` | Start or pause continuous background traffic simulation |
| `POST` | `/api/cases/:caseId/decision` | Human analyst sign-off (`APPROVE_FREEZE_STR` or `RELEASE_FALSE_POSITIVE`) |
| `POST` | `/api/cases/:caseId/dispute` | Customer zero-liability dispute submission |
| `GET` | `/api/cases/:caseId/str` | Generate and export FIU-IND STR compliant JSON dossier |
| `POST` | `/api/policy/chat` | Hybrid RAG compliance Q&A with citations & faithfulness score |
| `GET` | `/api/audit` | Append-only audit log of ML, agent, analyst, and customer events |
| `GET` | `/api/metrics` | Benchmark report (`metrics.json` or ML HTTP fallback), live stats & PSI drift |

### ML Microservice (`http://localhost:8000`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Model engine, version, and RAG backend status |
| `POST` | `/score` | Real-time fraud scoring, SHAP attributions, and counterfactuals |
| `POST` | `/drift` | PSI / KS feature drift analysis against training baseline |
| `POST` | `/rag/query` | Hybrid BM25 + TF-IDF RRF search with reranker |
| `POST` | `/rag/verify` | Lexical faithfulness check for a generated claim against citations |
| `GET` | `/metrics` | Returns `artifacts/metrics.json` |

---

## Quick Start

### Option A — Local Development (Zero Docker Needed)

```bash
# 1. ML Microservice (:8000)
cd ml-service
pip install -r requirements-deploy.txt   # or requirements.txt for XGBoost/LightGBM/SHAP/Qdrant
python scripts/evaluate.py
uvicorn app.main:app --port 8000

# 2. Backend (:4000)
cd backend
npm install
npm run dev

# 3. Frontend (:5173)
cd frontend
npm install
npm run dev
```

### Option B — Full Stack with Docker Compose

```bash
cp .env.example .env
# Optional: set AUTH_SECRET, ANTHROPIC_API_KEY, RESEND_API_KEY
docker compose up --build
```

### Option C — Cloud Deployment (Already Configured)
- **Backend + ML Service:** [`render.yaml`](./render.yaml) (1-click Render Blueprint)
- **Frontend:** [`frontend/vercel.json`](./frontend/vercel.json) (Vercel, Root Directory = `frontend`, env `VITE_API_URL`)

---

## Environment Variables (`.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `4000` | Backend HTTP port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin |
| `AUTH_SECRET` | *(dev fallback)* | Secret for HMAC-SHA256 session & OTP tokens |
| `ML_SERVICE_URL` | `http://localhost:8000` | FastAPI ML microservice URL |
| `ML_TIMEOUT_MS` | `250` | HTTP timeout before local parity scorer fallback |
| `TIER_NUDGE_THRESHOLD` | `0.35` | Score cutoff for Tier-2 (30s bilingual nudge) |
| `TIER_HOLD_THRESHOLD` | `0.72` | Score cutoff for Tier-3 (Hold + LangGraph escalation) |
| `RESEND_API_KEY` | *(empty)* | Optional Resend API key for real Gmail OTP delivery |
| `MAIL_FROM` | `FinGuard <onboarding@resend.dev>` | Sender address for OTP emails |
| `ANTHROPIC_API_KEY` | *(empty)* | Optional Claude API key (only masked PII is ever sent) |
| `DATABASE_URL` / `REDIS_URL` / `QDRANT_URL` | *(empty)* | Optional Docker Compose infra URLs |

---

## Verification & CI

Every push and PR to `main` runs [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

```bash
# Re-train & evaluate ML + RAG benchmark
python ml-service/scripts/evaluate.py

# Run 7 ML/RAG/drift/anti-bias unit tests
python -c "import sys; sys.path.insert(0, 'ml-service'); import tests.test_ml_service as t; [getattr(t, n)() for n in sorted(dir(t)) if n.startswith('test_')]"

# Backend typecheck, build & 9 unit/HTTP/SSE/auth/OTP tests
npm --prefix backend run typecheck && npm --prefix backend run build && npm --prefix backend test

# Frontend TypeScript & Vite production build
npm --prefix frontend run build
```

---

## Regulatory Safeguards & Disclaimer

| Circular / Act | Control Implemented |
| :--- | :--- |
| **RBI/DOS/2024-25/118 (Clauses 4.3 & 4.5)** | Mandatory human sign-off for permanent freezes; SHAP explainability, PSI drift checks & immutable audit logs. |
| **RBI/2020-21/74 (Clause 6.3)** | Real-time pre-settlement risk controls & zero-liability 3-working-day customer dispute loop. |
| **NPCI/UPI/OC-189/2024-25** | 2-hop mule fan-in/pass-through analysis, structuring detection & graduated 3-tier friction. |
| **FIU-IND/PMLA/STR-UPI-2024** | Structured STR JSON export (7-working-day rule) & tipping-off prohibition in customer nudges. |
| **DPDP Act 2023 (Section 8)** | Tokenized PII redaction gateway ensures raw customer identifiers never leave the bank boundary. |

*MIT License. FinGuard is a placement/portfolio prototype using **PaySim-schema and synthetic UPI behavioral signals** — it is not connected to live bank accounts or NPCI UPI rails, and no real customer PII is stored or transmitted.*
