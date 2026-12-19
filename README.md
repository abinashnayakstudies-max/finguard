<div align="center">

# FinGuard

### Explainable, Human-in-the-Loop UPI Fraud Detection, Mule-Ring Investigation & Compliance Reporting

![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Microservice-009688?logo=fastapi&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph.js-Agentic_AI-1C3C3C?logo=langchain&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=06101b)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-Ready-2496ED?logo=docker&logoColor=white)

**Cascaded ML-to-Agent Funnel** · **100% scored in &lt;35 ms** · **Top ~3% escalated to PII-masked AI Agent** · **Human-in-the-loop by design**

</div>

---

## How a Single Payment Flows Through FinGuard (30-Second Summary)

When someone sends a UPI payment (for example, **₹31,800 to a new payee at 2:00 AM**):

1. **Instant ML Risk Check (<35 ms):** FinGuard extracts 16 signals (amount vs. 30-day average, velocity, beneficiary fan-in, pass-through ratio, SIM-swap recency, screen-share overlay, structuring) and outputs a **fraud probability** plus **SHAP reasons**.
2. **3-Tier Decision:**
   - **Low risk (`< 0.35`) → `ALLOW`:** Settles immediately with zero friction or AI cost.
   - **Medium risk (`0.35 – 0.72`) → `30s NUDGE`:** Shows a Hindi/English warning prompt with a 30-second cooling-off timer and a one-click scam-dispute button.
   - **High risk (`≥ 0.72`) → `INTERIM HOLD`:** Pauses settlement temporarily and escalates only this top ~3% to the investigation agent.
3. **PII-Masked AI Investigation (Hold only):** Before any LLM sees the event, FinGuard masks names, VPAs, phone numbers, account numbers, Aadhaar, and PAN. It then builds a **2-hop mule-ring graph**, retrieves matching **RBI / NPCI / FIU-IND clauses**, and drafts a cited case report.
4. **Human Sign-Off & Reporting:** FinGuard **never permanently freezes an account on its own**. An analyst reviews the evidence and clicks either **Approve Debit Freeze + Queue STR** (exporting a ready-to-file FIU-IND STR dossier) or **Release as False Positive** (logged for drift monitoring).

---

## How to Use FinGuard (Live Demo Walkthrough)

1. **Open the Dashboard:** Visit `http://127.0.0.1:5173` (or `http://localhost:5173` with Docker).
2. **Simulate Payments:** In the left panel (**Live UPI Attack Simulator**), click **`Normal`**, **`Mule Ring`**, **`Structuring`**, **`SIM Swap`**, **`Scam Call`**, or **`Phish QR`** — or toggle **`Auto-Stream`** for continuous live traffic.
3. **Inspect Any Alert:**
   - **`SHAP & Counterfactuals`:** See which features pushed the risk up and what change would lower the score.
   - **`2-Hop Mule Graph`:** Click nodes to inspect inbound senders, shared devices, and cash-out hops; toggle **PII-Masked / Raw VPAs**.
   - **`Agent Trace & HITL`:** Review the masked-vs-raw PII diff, the 5-step LangGraph trace, then approve a **Debit Freeze + STR** or **Release as False Positive**.
   - **`Hindi / English Nudge`:** Preview the customer warning screen, switch languages with **`हिन्दी में देखें`**, and test the **Cancel & Report Scam** dispute button.
4. **Export Compliance Records:** Click **`Export FIU-IND STR`** on a case or **`Audit Log`** in the top bar to view and download JSON compliance reports.
5. **Ask Policy Questions:** Open **`Policy RAG`** in the top nav to query RBI, NPCI, FIU-IND, and DPDP Act rules with cited clauses and faithfulness scores.
6. **Track Performance & Drift:** Open **`Metrics & Drift`** to inspect PR-AUC, Recall @ 80% Precision, latency, false-positive reduction, live session funnel counts, and PSI drift bars.

---

## Why FinGuard?

UPI transactions settle in **under 2 seconds**, leaving fraud teams milliseconds to act before funds vanish through layered mule accounts.

| Challenge | How FinGuard Solves It |
| :--- | :--- |
| **Fraud moves in seconds** | A **3-tier risk router** (`Allow` / `30s Bilingual Nudge` / `Interim Hold`) applies graduated friction in real time without blocking genuine payers. |
| **Alerts lack context** | Analysts receive **SHAP feature attributions**, **actionable counterfactuals**, and an **interactive 2-hop mule-ring graph** — never raw unexplained scores. |
| **Audit & PII compliance** | Every outbound LLM prompt passes a **DPDP Act 2023 PII redaction gateway**, every decision cites verified **RBI / NPCI / FIU-IND clauses**, and no account can be permanently frozen without **human officer sign-off**. |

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

  subgraph ESC["ESCALATED PATH (Top ~3% HOLD alerts only)"]
    C3 --> D["4. LangGraph.js Agent\nPII Redaction → 2-Hop Graph\n→ Hybrid Policy RAG → Case Report"]
    D --> E["5. Mandatory Human Gate\nApprove Freeze + FIU-IND STR\nor Release False Positive"]
    E --> F["6. Audit Trail & PSI Drift Monitor\n(Feedback loop)"]
  end
```

### LangGraph.js Escalated Workflow (`backend/src/services/agent.ts`)

```text
START
  └─▶ pii_redact           Masks names, VPAs, phones, accounts, Aadhaar & PAN
        └─▶ mule_graph_2hop  Builds 2-hop fan-in, shared device & cash-out graph
              └─▶ policy_rag       Hybrid BM25 + TF-IDF vector RRF + reranker
                    └─▶ case_report      Grounded summary + bilingual nudge + faithfulness check
                          └─▶ human_approval_gate   Pauses for officer sign-off (RBI Clause 4.3)
                                └─▶ END
```

---

## Key Features

- **Real-Time ML Scoring (<35 ms SLA)**: 16 engineered UPI behavioral features (velocity, amount/30d avg ratio, balance drain, beneficiary fan-in, pass-through ratio, SIM-swap recency, screen-share overlay, near-threshold structuring, impossible travel). Automatically uses **XGBoost / LightGBM** when installed, or scikit-learn `HistGradientBoostingClassifier` locally.
- **SHAP + Actionable Counterfactuals**: Explains why an alert fired and computes the minimum feature changes required to bring the score back to the safe tier.
- **Interactive 2-Hop Mule-Ring Graph**: Visualizes inbound sender fan-in (hop 1), shared device clusters, beneficiary mule hubs (hop 0), and onward relay/cash-out flows (hop 2), with a one-click PII-masked / raw toggle.
- **Hybrid Policy RAG + Faithfulness Verification**: Combines **BM25 + dense TF-IDF vector cosine + Reciprocal Rank Fusion (RRF) + cross-lexical reranking** over 5 curated Indian BFSI regulatory circulars (**Qdrant-ready** in Docker).
- **DPDP Act PII Redaction Gateway**: Deterministically replaces direct identifiers with `[NAME_01]`, `[VPA_01]`, `[PHONE_01]`, `[ACCT_01]`, `[AADHAAR_01]`, and `[PAN_01]` before any prompt exits to Claude API or trace logs.
- **Mandatory Human-in-the-Loop Gate**: AI can only apply reversible interim holds. Analysts approve a debit freeze + FIU-IND STR export, or release as a false positive (logging feedback for drift tracking).
- **Bilingual Hindi & English Warning Nudge**: Live mobile preview with a 30-second cooling-off timer, tipping-off-safe wording, and a one-click customer dispute loop mapped to RBI's 3-day zero-liability policy.
- **One-Click FIU-IND STR Export & Audit Trail**: Downloads structured JSON dossiers containing masked subject refs, indicators, SHAP factors, 2-hop graph summary, cited circulars, governance decision, and append-only audit logs.
- **Live UPI Attack Simulator**: Inject `Normal`, `Mule Ring`, `Structuring`, `SIM Swap`, `Scam Call`, or `Phishing QR` events manually or via an auto-streaming SSE feed.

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

Reproduce anytime:

```bash
python ml-service/scripts/evaluate.py
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **ML & Explainability** | Python, FastAPI, HistGradientBoosting (**XGBoost / LightGBM** supported), **SHAP** (`TreeExplainer` + marginal log-odds attribution), counterfactual search, **Evidently / PSI-KS** drift monitor |
| **RAG & Policy Grounding** | Hybrid **BM25 + TF-IDF cosine** with RRF & reranker, faithfulness verifier, **Qdrant** adapter, 5 RBI / NPCI / FIU-IND / DPDP markdown policy documents |
| **GenAI & Privacy** | DPDP Act deterministic PII redaction, optional **Claude API** (`ANTHROPIC_API_KEY`) with grounded local synthesizer fallback, Hindi/English nudges, FIU-IND STR export |
| **Agentic AI** | **LangGraph.js** (`@langchain/langgraph`), cascaded escalation, 2-hop mule graph tool, mandatory human approval gate |
| **Backend & Simulator** | Node.js, TypeScript, Express, SSE live stream, Zod validation, PostgreSQL & Redis adapters with local durable/TTL fallbacks |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Vite, Lucide icons |
| **Infra** | Docker Compose (`postgres:16`, `redis:7`, `qdrant`, `ml-service`, `backend`, `frontend`) |

---

## Project Structure

```text
finguard/
├── docker-compose.yml                # Full 6-service stack
├── .env.example                      # Configuration template
├── ml-service/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                   # FastAPI: /health, /score, /drift, /rag/query, /metrics
│   │   ├── features.py               # 16 UPI features + static rule baseline
│   │   ├── model.py                  # XGBoost / LightGBM / HistGradientBoosting trainer
│   │   ├── explain.py                # SHAP attributions + counterfactuals
│   │   ├── drift.py                  # PSI / KS drift monitor
│   │   └── rag.py                    # Hybrid BM25 + vector RRF + faithfulness check
│   ├── data/generate_data.py         # PaySim-schema + UPI behavioral generator
│   ├── policies/                     # Curated RBI, NPCI, FIU-IND, DPDP circulars
│   ├── scripts/evaluate.py           # Trains model & writes artifacts/metrics.json
│   ├── artifacts/metrics.json        # Committed reproducible benchmark report
│   └── tests/test_ml_service.py      # Pytest tests
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── index.ts                  # Express server + initial seed
│       ├── config.ts                 # Env loader
│       ├── types.ts                  # Shared domain models
│       ├── data/policies.ts          # Embedded policy corpus fallback
│       ├── routes/api.ts             # REST + SSE endpoints
│       └── services/
│           ├── agent.ts              # LangGraph.js cascaded workflow + HITL gate
│           ├── pii.ts                # DPDP Act PII redaction gateway
│           ├── graphTool.ts          # 2-hop mule-ring graph builder
│           ├── ragService.ts         # Hybrid RAG client + local fallback
│           ├── llmService.ts         # Claude API (masked only) + grounded synthesizer
│           ├── mlClient.ts           # FastAPI client + calibrated parity scorer
│           ├── strExporter.ts        # FIU-IND STR dossier builder
│           ├── simulator.ts          # Live UPI attack simulator
│           ├── store.ts              # Durable JSON store (Postgres interface)
│           └── cache.ts              # In-memory TTL cache (Redis interface)
└── frontend/
    ├── Dockerfile
    ├── nginx.conf
    ├── package.json
    └── src/
        ├── App.tsx
        ├── api.ts
        ├── types.ts
        └── components/
            ├── Header.tsx
            ├── PipelineBar.tsx
            ├── LiveAlertsPanel.tsx
            ├── MuleGraphView.tsx
            ├── ExplainPanel.tsx
            ├── AgentTracePanel.tsx
            ├── NudgePreview.tsx
            ├── PolicyChat.tsx
            ├── MetricsView.tsx
            └── AuditStrModal.tsx
```

---

## Quick Start

### Option A — Local Development (No Docker Required)

Every external integration (PostgreSQL, Redis, Qdrant, Claude API) has a built-in local fallback so you can run the entire app in under 2 minutes.

**1. Train & start the Python ML Microservice**
```bash
cd ml-service
pip install -r requirements.txt   # Optional: adds XGBoost, LightGBM, SHAP, Qdrant, Evidently
python scripts/evaluate.py        # Trains model & generates artifacts/metrics.json
uvicorn app.main:app --port 8000
```

**2. Start the Node.js + TypeScript Backend**
```bash
cd backend
npm install
npm run dev                       # http://localhost:4000
```

**3. Start the React + TypeScript Frontend**
```bash
cd frontend
npm install
npm run dev                       # http://localhost:5173
```

Open **`http://localhost:5173`** and click any attack scenario (`Mule Ring`, `Structuring`, `SIM Swap`, `Scam Call`, `Phishing QR`) or toggle **Auto-Stream**.

### Option B — Full Stack with Docker Compose

```bash
cp .env.example .env
# Optional: add ANTHROPIC_API_KEY in .env for live Claude API case narratives
docker compose up --build
```

| Service | URL |
| :--- | :--- |
| Frontend Dashboard | `http://localhost:5173` |
| Backend API | `http://localhost:4000` |
| FastAPI ML & RAG Docs | `http://localhost:8000/docs` |
| Qdrant Vector DB | `http://localhost:6333` |

---

## API Reference

### Backend (`http://localhost:4000`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health, ML microservice status, store/cache/LLM modes |
| `GET` | `/api/stream` | Server-Sent Events (SSE) live stream of scored cases & updates |
| `GET` | `/api/cases` | List recent investigation cases and simulator state |
| `GET` | `/api/cases/:caseId` | Full case detail + linked audit trail |
| `POST` | `/api/simulate/trigger` | Inject a UPI event (`normal`, `mule_ring`, `structuring`, `sim_swap`, `social_engineering`, `phishing_qr`) |
| `POST` | `/api/check` | Score & investigate a custom user-entered UPI payment through the live pipeline |
| `POST` | `/api/simulate/toggle` | Start or pause continuous background traffic simulation |
| `POST` | `/api/cases/:caseId/decision` | Human analyst sign-off (`APPROVE_FREEZE_STR` or `RELEASE_FALSE_POSITIVE`) |
| `POST` | `/api/cases/:caseId/dispute` | Customer zero-liability dispute submission |
| `GET` | `/api/cases/:caseId/str` | Generate and export FIU-IND STR compliant JSON dossier |
| `POST` | `/api/policy/chat` | Hybrid RAG compliance Q&A with citations & faithfulness score |
| `GET` | `/api/audit` | Append-only audit log of ML, agent, analyst, and customer events |
| `GET` | `/api/metrics` | Benchmark report (`metrics.json`), live funnel stats & PSI drift report |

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

## Environment Variables (`.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `4000` | Backend HTTP port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin |
| `ML_SERVICE_URL` | `http://localhost:8000` | FastAPI ML microservice URL |
| `ML_TIMEOUT_MS` | `35` | Strict timeout before local parity scorer fallback |
| `TIER_NUDGE_THRESHOLD` | `0.35` | Score cutoff for Tier-2 (30s bilingual nudge) |
| `TIER_HOLD_THRESHOLD` | `0.72` | Score cutoff for Tier-3 (Hold + LangGraph escalation) |
| `ANTHROPIC_API_KEY` | *(empty)* | Optional Claude API key (only masked PII is ever sent) |
| `DATABASE_URL` | *(empty)* | Optional PostgreSQL DSN (Docker Compose) |
| `REDIS_URL` | *(empty)* | Optional Redis URL (Docker Compose) |
| `QDRANT_URL` | *(empty)* | Optional Qdrant URL (Docker Compose) |

---

## Regulatory & Privacy Safeguards

| Circular / Act | Control Implemented in Code |
| :--- | :--- |
| **RBI/DOS/2024-25/118 (Clause 4.3)** | Automated systems apply only reversible interim holds; permanent freezes require explicit human officer sign-off in the HITL gate. |
| **RBI/DOS/2024-25/118 (Clause 4.5)** | Retains immutable SHAP attributions, model versions, PSI drift checks, and timestamped analyst decisions. |
| **NPCI/UPI/OC-189/2024-25** | 2-hop mule fan-in & pass-through ratio analysis, near-threshold structuring detection, and 3-tier graduated friction. |
| **FIU-IND/PMLA/STR-UPI-2024** | Structured STR dossier export (7-working-day filing rule) and tipping-off safeguard (nudges never mention STR). |
| **DPDP Act 2023 (Section 8)** | Tokenized PII redaction gateway ensures raw customer identifiers never leave the bank boundary to external LLM APIs. |
| **RBI/2020-21/74 (Clause 6.3)** | One-click customer dispute flow aligned with the 3-working-day zero-liability window. |

---

## Verification & Build Checks

```bash
# Re-train & evaluate ML + RAG benchmark
python ml-service/scripts/evaluate.py

# Run Python ML microservice tests
python -m pytest ml-service/tests/test_ml_service.py -v

# Typecheck & build backend
npm --prefix backend run build

# Typecheck & build frontend
npm --prefix frontend run build
```

---

## License & Disclaimer

MIT License. This project uses **PaySim-schema and synthetic UPI behavioral signals** for research, demonstration, and placement evaluation. No real customer data or PII is stored or transmitted.
