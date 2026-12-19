# FinGuard

> **Explainable, human-in-the-loop UPI fraud detection, mule-ring investigation, and compliance reporting.**

FinGuard uses a **cascaded ML-to-Agent architecture** built for India's real-time UPI payment rail: 100% of transactions are scored in **&lt;35 ms** by a histogram gradient-boosted model with SHAP &amp; counterfactual explanations, while only the top high-risk **HOLD** alerts (~3.4%) escalate to a **PII-masked LangGraph.js agent** with a 2-hop mule-network graph tool, hybrid RBI/NPCI policy RAG, bilingual Hindi/English nudges, and a **mandatory human approval gate** before any permanent freeze or FIU-IND STR filing.

---

## Architecture — Cascaded ML-to-Agent

```mermaid
flowchart LR
  subgraph RT["REAL-TIME PATH (100% of events · <35 ms)"]
    A["1. UPI Event"] --> B["2. ML + SHAP (<35ms)"]
    B --> C{"3. 3-Tier Router"}
    C -->|"< 0.35"| C1["ALLOW"]
    C -->|"0.35 - 0.72"| C2["30s Bilingual Nudge"]
    C -->|">= 0.72"| C3["Interim HOLD"]
  end

  subgraph ESC["ESCALATED PATH (Top ~3% only)"]
    C3 --> D["4. PII-Masked LangGraph Agent\n+ 2-Hop Mule Graph + Hybrid RAG"]
    D --> E["5. Mandatory Human Approval\n+ FIU-IND STR Export"]
    E --> F["6. Feedback + PSI Drift Check"]
  end
```

---

## Benchmark Results (Reproducible)

Evaluated out-of-time on **12,000 PaySim-schema + synthetic UPI behavioral events** (3.2% fraud rate, 16% hard negatives including festival high-value transfers, merchant pass-throughs, and stealth low-velocity fraudsters). Run `python ml-service/scripts/evaluate.py` to reproduce [`ml-service/artifacts/metrics.json`](./ml-service/artifacts/metrics.json).

| Metric | FinGuard Result | Baseline / Target |
| :--- | :--- | :--- |
| **PR-AUC vs. rule baseline** | **0.9722** (+0.8059 lift) | Static rules: `0.1663` |
| **ROC-AUC** | **0.9985** | — |
| **Recall @ 80% Precision** | **96.9%** | Static rules: `0.0%` |
| **ML p50 / p95 Latency** | **3.50 ms / 4.91 ms** | Target SLA: `<35 ms` |
| **3-Tier False-Positive Drop** | **58.6%** (`29 → 12` holds) | vs. naive single threshold |
| **Escalation Rate to Agent** | **3.43%** | Target: `~2–4%` |
| **RAG Hit@3 / Faithfulness** | **100% / 94.0%** | 10 canonical BFSI eval queries |
| **Agent Tool-Call Success** | **100%** | Mandatory HITL & PII masking |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **ML & Explainability** | Python, FastAPI, HistGradientBoosting (auto-upgrades to **XGBoost / LightGBM** when installed), **SHAP** (`TreeExplainer` + marginal log-odds fallback), counterfactuals, **Evidently / PSI-KS** drift monitor |
| **RAG & Policy Grounding** | Hybrid **BM25 + dense TF-IDF vector cosine** with Reciprocal Rank Fusion (RRF), cross-lexical reranker, faithfulness verifier, **Qdrant-ready**, 5 curated RBI / NPCI / FIU-IND / DPDP circulars |
| **GenAI & Privacy** | **DPDP Act 2023 PII redaction gateway** (`[VPA_01]`, `[PHONE_01]`, `[ACCT_01]`, `[AADHAAR_01]`, `[PAN_01]`, `[NAME_01]`), optional **Claude API** (`ANTHROPIC_API_KEY`) with deterministic grounded synthesizer fallback, **FIU-IND STR** JSON export, bilingual **Hindi & English** nudges |
| **Agentic AI** | **LangGraph.js** `StateGraph` with cascaded escalation, 2-hop mule-ring graph tool, policy RAG tool, and mandatory human-in-the-loop approval gate |
| **Backend & Simulator** | Node.js, TypeScript, Express, SSE live stream, PostgreSQL/Redis-ready with durable local & TTL cache fallbacks, live UPI attack simulator (Normal, Mule Ring, Structuring, SIM-Swap, Social Engineering, Phishing QR) |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Vite, live alert stream, interactive SVG 2-hop mule graph, SHAP & counterfactual panels, LangGraph trace & HITL controls, bilingual mobile nudge preview + customer dispute loop, Policy RAG chat |

---

## Repository Structure

```text
finguard/
├── docker-compose.yml            # Full stack: Postgres, Redis, Qdrant, ML, Backend, Frontend
├── .env.example                  # Optional ANTHROPIC_API_KEY, DATABASE_URL, REDIS_URL, QDRANT_URL
├── ml-service/
│   ├── app/
│   │   ├── main.py               # FastAPI /score, /drift, /rag/query, /metrics
│   │   ├── features.py           # 16 UPI behavioral features + static rule baseline
│   │   ├── model.py              # XGBoost / LightGBM / HistGradientBoosting wrapper
│   │   ├── explain.py            # SHAP attributions + counterfactual generator
│   │   ├── drift.py              # PSI / KS drift monitor (Evidently-compatible)
│   │   └── rag.py                # Hybrid BM25 + vector RRF + reranker + faithfulness
│   ├── data/generate_data.py     # PaySim-schema + synthetic UPI fraud generator
│   ├── policies/                 # RBI, NPCI OC-189, FIU-IND STR, DPDP Act markdown corpus
│   ├── scripts/evaluate.py       # Trains model & writes artifacts/metrics.json
│   └── tests/test_ml_service.py  # Pytest verification
├── backend/
│   └── src/
│       ├── index.ts              # Express + SSE server & startup seed
│       ├── routes/api.ts         # REST + SSE endpoints
│       └── services/
│           ├── agent.ts          # LangGraph.js cascaded workflow + HITL gate
│           ├── pii.ts            # DPDP Act deterministic PII redaction gateway
│           ├── graphTool.ts      # 2-hop mule-ring network graph builder
│           ├── ragService.ts     # ML/Qdrant hybrid RAG client + local fallback
│           ├── llmService.ts     # Claude API (PII-masked only) + grounded synthesizer
│           ├── mlClient.ts       # FastAPI client (<35ms budget) + parity fallback
│           ├── strExporter.ts    # FIU-IND STR compliant dossier exporter
│           ├── simulator.ts      # Live UPI attack simulator
│           ├── store.ts          # Durable JSON store (Postgres interface)
│           └── cache.ts          # TTL cache (Redis interface)
└── frontend/
    └── src/
        ├── App.tsx
        └── components/           # Header, PipelineBar, LiveAlertsPanel, MuleGraphView,
                                  # ExplainPanel, AgentTracePanel, NudgePreview, PolicyChat,
                                  # MetricsView, AuditStrModal
```

---

## Quick Start (Local — Zero Docker Needed)

Every service runs out-of-the-box with built-in local fallbacks.

### 1. Train & start the Python ML Microservice
```bash
cd ml-service
pip install -r requirements.txt   # Optional: installs XGBoost, LightGBM, SHAP, Qdrant, Evidently
python scripts/evaluate.py        # Generates artifacts/metrics.json & model.joblib
uvicorn app.main:app --port 8000
```

### 2. Start the Node.js + TypeScript Backend
```bash
cd backend
npm install
npm run dev                       # http://localhost:4000
```

### 3. Start the React + TypeScript Frontend
```bash
cd frontend
npm install
npm run dev                       # http://localhost:5173
```

---

## Quick Start (Full Docker Compose)

```bash
cp .env.example .env
# Optional: add ANTHROPIC_API_KEY in .env for live Claude API reports
docker compose up --build
```

- Frontend Dashboard: `http://localhost:5173`
- Backend API: `http://localhost:4000`
- FastAPI ML & RAG Docs: `http://localhost:8000/docs`
- Qdrant Vector DB: `http://localhost:6333`

---

## Regulatory Safeguards Built Into Code

- **Human-in-the-Loop Governance (`RBI/DOS/2024-25/118 Clause 4.3`)**: The LangGraph agent can apply only reversible interim holds; permanent freezes and STR filings require explicit officer sign-off.
- **Zero-PII LLM Egress (`DPDP-2023/SEC-08`)**: Names, VPAs, phone numbers, account numbers, Aadhaar, and PAN are deterministically tokenized before any external LLM request or trace log.
- **Tipping-Off Prohibition (`FIU-IND/PMLA/STR-UPI-2024 §4.4`)**: Customer-facing Hindi/English warning nudges never disclose internal risk scores or STR contemplation.
- **Customer Zero-Liability Dispute Loop (`RBI/2020-21/74 Clause 6.3`)**: One-click scam report & abort logs timestamped disputes directly into the immutable audit trail.

---

## Verification

```bash
# Python ML + RAG tests
python -m pytest ml-service/tests/test_ml_service.py -v

# Backend TypeScript build
npm --prefix backend run build

# Frontend TypeScript + Vite build
npm --prefix frontend run build
```

---

> *Note: Synthetic PaySim-schema and UPI behavioral signals are used for demonstration and placement evaluation. No real customer PII is included.*
