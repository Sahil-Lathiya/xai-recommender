# XAI Recommender

A deployed explainable-ranking demo built with FastAPI, React, XGBoost and SHAP.

[Open the live demo](https://www.xairecommender.me) · [Read the API docs](https://api.xairecommender.me/docs)

> Portfolio project, not a commercial recommendation service. Product details and shared personas are curated for demonstration. Model scores are ranking signals, not purchase guarantees.

## What the demo proves

- authenticated recommendation and profile flows;
- server-enforced ownership checks for user-specific data;
- server-enforced role-based access control for administration;
- XGBoost ranking with local SHAP feature attributions;
- optional GPT-4o-mini summaries with a deterministic fallback;
- a three-persona demo with read-only interaction histories;
- responsive React UI, Docker packaging and automated quality checks.

## Recruiter walkthrough

1. Open the live demo.
2. Choose **Tech**, **Books** or **Fashion** - no shared password is required.
3. Compare recommendation cards and their canonical match values.
4. Select **Why Recommended?** to inspect feature contributions and the plain-English summary.
5. Switch persona and confirm that the recommendations change without changing shared demo data.

The admin dashboard is deliberately invisible to normal users. It requires a real administrator JWT verified by the API.

## Architecture

```mermaid
flowchart LR
    UI[React + Vite] -->|Bearer JWT| API[FastAPI]
    API --> DB[(PostgreSQL)]
    API --> Rank[XGBoost ranker]
    Rank --> Explain[SHAP]
    Explain --> Summary[Optional GPT summary]
    API --> Cache[In-process TTL caches]
```

| Layer | Implementation |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, React Query, Zustand |
| API | FastAPI, Pydantic, async SQLAlchemy |
| Authentication | bcrypt password hashing, signed JWTs, ownership checks |
| Authorisation | server-side administrator dependency and per-user access checks |
| Ranking | XGBoost `rank:pairwise` using eight engineered signals |
| Explainability | SHAP TreeExplainer local attributions |
| Summary | GPT-4o-mini when configured; deterministic text fallback otherwise |
| Storage | Supabase-hosted PostgreSQL |
| Caching | process-local TTL caches for recommendations, explanations and model metadata |
| Delivery | Docker, DigitalOcean backend, Vercel frontend |

The database schema contains an optional pgvector field for future experiments. The current ranking path does **not** claim to use vector search or Redis.

## Security model

- JWTs are required for recommendations, interactions, profiles, histories and explanations.
- A normal user cannot request another user's data by changing a UUID.
- Dashboard and product-refresh routes require a database-backed administrator account.
- Demo personas use an intentional public token exchange, cannot use password login and cannot record new interactions.
- Production refuses to start with the development signing key.
- The deployment script accepts SSH keys only, rejects root deployment and never packages `.env` files.
- CORS is restricted to configured origins.

This is a portfolio system, so it does not claim the complete control set expected from a regulated or high-scale commercial platform.

## Local setup

### Requirements

- Python 3.11
- Node.js 20+
- PostgreSQL database
- trained model artifacts in `backend/models/`

### Backend

```bash
git clone https://github.com/Sahil-Lathiya/xai-recommender.git
cd xai-recommender/backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

Use a unique `SECRET_KEY` of at least 32 characters. Never commit the completed `.env`.

### Frontend

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

### Quality checks

```bash
cd backend
python -m compileall -q app tests
pytest -q

cd ../frontend
npm run lint
npm run build
```

Database integration tests are skipped when `SUPABASE_DB_URL` is absent. Authentication and cryptographic unit tests still run in CI without external credentials.

## Model evaluation policy

The repository previously displayed a perfect NDCG value produced by a split that allowed aggregate information from the holdout data to enter model features. That number has been removed.

Model metrics are shown only when `backend/models/model_metadata.json` exists after a leakage-safe, reproducible evaluation. Until then, the admin dashboard states **Not published** rather than inventing a value.

Current limitations:

- the public catalogue is small and curated;
- recommendation confidence is a normalised presentation of ranking strength, not calibrated probability;
- process-local caches reset when the API restarts;
- the demo has not been load-tested for high traffic;
- product availability and marketplace prices can change.

## Repository map

```text
backend/
  app/api/routes/      FastAPI endpoints
  app/core/            configuration and cryptography
  app/ml/              ranking, SHAP and cache logic
  tests/               unit and integration tests
frontend/
  src/components/      product, explanation and dashboard UI
  src/pages/           login, recommendations, profile and admin pages
scripts/
  train_local.py       local model-training experiment
  remote_deploy.py     SSH-key-only deployment for a provisioned server
supabase/migrations/   PostgreSQL schema
```

## Responsible presentation

The project demonstrates engineering decisions and explainability mechanics. It does not claim mathematically causal explanations, guaranteed uptime, a four-tier distributed cache, active vector retrieval or independently audited production readiness.

## Licence

[MIT](LICENSE)
