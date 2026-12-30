# AgriSaarthi — Smart Farming Decision Support Platform

[![AgriSaarthi CI](https://github.com/dineshkamble9948-web/AgriSaarthi/actions/workflows/ci.yml/badge.svg)](https://github.com/dineshkamble9948-web/AgriSaarthi/actions/workflows/ci.yml)

🌐 **Live Website:** [https://agrisaarthi-frontend.onrender.com](https://agrisaarthi-frontend.onrender.com)

**AgriSaarthi** is a full-stack agricultural intelligence and farm management platform built with **React 19 + Vite (PWA)**, **Express 5 + MongoDB**, and a **FastAPI ML microservice**, tailored for Karnataka farming workflows and multi-language farmer accessibility (`English`, `ಕನ್ನಡ`, `हिन्दी`).

### Quick Overview
- **Live Deployment (Render):** Hosted on Render at [https://agrisaarthi-frontend.onrender.com](https://agrisaarthi-frontend.onrender.com) (see [`render.yaml`](render.yaml) and [`DEPLOYMENT.md`](DEPLOYMENT.md) for the multi-service Render Blueprint setup).
- **Full-Stack Capabilities:** Combines a Next-Best-Action engine, 3-crop What-If Simulator, Farm Digital Twin (GeoJSON + NDVI), Random Forest crop recommendations (39 Karnataka crops), MobileNetV2 plant disease screening, live weather/market/soil integrations, and offline-ready PWA support.

**Automated Test & Coverage Gates:** Backend `>= 70%` lines via `c8` across `controllers/`, `services/`, `middleware/`, `validators/`, and `routes/` | Frontend `>= 50%` lines across tested core/module UI via Vitest `@vitest/coverage-v8` | ML Service validated with `pytest` | Production dependency audit via `npm audit --audit-level=high --omit=dev`.

---

## Architecture Overview

```mermaid
flowchart LR
  U["Farmer Browser / PWA (React 19 + Vite)"] -->|"JWT + REST /api & /api/v1"| API["Express 5 Backend (Helmet, Zod, Rate Limit, Pino)"]
  API -->|"Mongoose ODM"| DB[("MongoDB 7")]
  API -->|"Dev/Test Fallback"| MEM[("In-Memory Store")]
  API -->|"POST /recommend, /predict-disease, /model-info"| ML["FastAPI ML Service (RandomForest + MobileNetV2)"]
  API -->|"Weather / Geocoding"| OWM["OpenWeather & Nominatim"]
  API -->|"Sentinel-2 NDVI"| CDSE["Copernicus Data Space (CDSE)"]
  API -->|"APMC Market Prices"| GOV["data.gov.in / Agmarknet"]
  API -->|"Soil Benchmarks"| SG["ISRIC SoilGrids v2.0"]
```

---

## Key Features

- **Decision-Centre Dashboard**: Ranks daily priorities at the top (`Today's Actions` from `/api/actions/next`), followed by weather overview, agro-climatic water balance, phenological crop-cycle tracker, alerts, and district APMC market snapshot.
- **Next-Best-Action Engine (`/api/actions/next`)**: Deterministic rules engine combining weather/forecast, SoilGrids/lab pH & NPK, crop-cycle growth stage, disease weather risk, and MSP market spread.
- **What-If Farm Simulator (`/api/simulate`)**: Side-by-side comparison of up to 3 crops across DES expected yield ranges, FAO-56 water needs (`ETc = ETo × Kc`), disease risk score + drivers, CACP cultivation costs, net profit, and ROI with highlights (`Best by Profit`, `Lowest Water`, `Lowest Risk`).
- **Farm Digital Twin**: Interactive Leaflet/satellite field boundary drawing (`GeoJSON`), plot CRUD, active crop-cycle stage tracker, SoilGrids estimates, NDVI chart, and **Farm History Timeline**.
- **AI & Agronomic Modules**:
  - **Crop Recommendation**: Random Forest (`RandomForestClassifier`, 39 Karnataka crops across 31 districts; **91.26% in-distribution accuracy (random stratified split)** on semi-synthetic `karnataka_crop_dataset_V2.csv` with 21,960 rows, and **91.53% ± 0.33% across 5-fold stratified CV**; originally prototyped on Kaggle `Crop_recommendation.csv`) combined with a Karnataka-relevant crop whitelist, district soil/rainfall benchmarks, and CACP/MSP economics. See `GET /api/crops/model-info` for full per-class metrics and limitations.
  - **Disease Detection**: Lazy-loaded MobileNetV2 (PlantVillage 38-class pretrained model; memory-safe for 512 MB hosts, catching `MemoryError`/`ImportError`). When unavailable, runs in transparent `mode: "heuristic"` (`is_diagnosis: false`), hiding disease names & confidence and warning growers to consult an RSK/KVK officer or use the ICAR Symptom Matrix + Web Speech voice input.
  - **Weather & Irrigation**: Live OpenWeather 5-day forecast + IMD/KSNDMC rainfall normals + FAO-56 Kc irrigation deferral guidance.
  - **Soil Intelligence & Fertilizer Schedule**: ISRIC SoilGrids lookup, lab Soil Health Card analysis, and STCR NPK schedules.
  - **Market Intelligence, Government Schemes & RSK/KVK Expert Directory**: Paginated APMC mandi comparison (with explicit cached/fallback banner if live API fails), filtered Karnataka schemes, and district extension officer contacts.
- **Data Transparency (`<SourceBadge />`)**: Every data-driven card explicitly displays provenance (`Live API`, `Official Dataset`, `Synthetic Model`, `ML Model`, or `Cached / Fallback`).
- **Offline PWA & Cold-Start UX**: Workbox service worker caches app shell + API responses with an offline banner (`Offline — showing saved data`) and `/api/health` cold-start wakeup progress banner.

---

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and set required secrets before starting:

| Variable | Required | Default / Example | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `5000` | Express HTTP port |
| `NODE_ENV` | Yes (prod) | `development` / `production` | Enables strict CORS, disables dev fallback DB, sets cookie/security behavior |
| `MONGO_URI` | Yes (prod) | `mongodb://localhost:27017/agrisaarthi` | MongoDB connection string (startup exits fatally if missing/unreachable in `production`) |
| `JWT_SECRET` | Yes | ≥ 32 random characters | Signs JWT auth tokens (required ≥ 32 chars in non-test environments) |
| `JWT_EXPIRES_IN` | No | `1d` | JWT access token expiry |
| `CLIENT_URL` | Yes (prod) | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `ENABLE_DEMO_LOGIN` | No | `false` | Enables `POST /api/auth/demo-login` only in non-production environments |
| `ENABLE_BEARER_AUTH` | No | `false` | Allows `Authorization: Bearer` header fallback (keep `false` in prod; enable only for API tests) |
| `ML_API_URL` | No | `http://localhost:8000` | FastAPI ML service base URL |
| `ML_INTERNAL_TOKEN` | Yes (prod) | — | Shared secret sent in `X-Internal-Token` header between Express and FastAPI ML service |
| `OPENWEATHER_API_KEY` | Optional | — | Live weather forecasts and agro-meteorological irrigation triggers |
| `PLANTNET_API_KEY` | Optional | — | PlantNet secondary species/disease matching |
| `SOILGRIDS_API_URL` | No | `https://rest.isric.org/soilgrids/v2.0/properties/query` | ISRIC SoilGrids endpoint |
| `CDSE_CLIENT_ID` / `CDSE_CLIENT_SECRET` | Optional | — | Copernicus Data Space OAuth credentials for live Sentinel-2 NDVI |
| `DATA_GOV_API_KEY` | Optional | — | Live Agmarknet mandi price API key (`data.gov.in`) |

Frontend (`frontend/.env`): `VITE_API_URL=http://localhost:5000/api`
ML Service (`ml-service/.env`): `ENV=development|production`, `ML_ALLOWED_ORIGINS` (comma-separated allowed origins; `allow_credentials=False`), `ML_INTERNAL_TOKEN` (required on all inference routes except `/health` and `/docs` when `ENV=production`).

### Security & Authentication Notes
- Browser authentication uses an **`httpOnly` cookie (`agrisaarthi_auth`)** (`SameSite=Lax` in dev/test; **`SameSite=None; Secure`** in production for cross-domain Render deployments) paired with `POST /api/auth/logout`.
- State-changing `/api` requests enforce CORS `credentials: true` against `CLIENT_URL` plus custom CSRF header protection (`X-Requested-With: AgriSaarthi` or `X-CSRF-Token`; missing -> `403`). Bearer token auth is disabled unless `ENABLE_BEARER_AUTH=true`.

---

## Core API Endpoints

Both `/api/*` and `/api/v1/*` prefixes are mounted uniformly. Full reference: [`docs/API.md`](docs/API.md).

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health`, `/api/ready` | Public | Liveness & DB readiness checks |
| `POST` | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Public / CSRF | Zod-validated signup, bcrypt login (`httpOnly` cookie), and logout |
| `GET` | `/api/auth/me` | Cookie / JWT | Returns authenticated user session profile |
| `GET` | `/api/farms/me`, `POST /api/farms` | JWT | Farm profile & GeoJSON plot digital twin |
| `GET` | `/api/actions/next` | JWT | Ranked Top-5 deterministic farm actions |
| `POST` | `/api/simulate` | JWT | Side-by-side 3-crop What-If simulation |
| `POST` | `/api/crops/recommend` | JWT | ML crop prediction + Karnataka agronomic context |
| `GET` | `/api/crops/model-info` | JWT | RandomForest & MobileNetV2 metadata/accuracy/disclaimer |
| `POST` | `/api/disease/analyze` | JWT | Magic-byte validated image disease screening |
| `GET` | `/api/weather/current` | JWT | Live OpenWeather + IMD normals |
| `GET` | `/api/market/prices` | JWT | Live Agmarknet API or dataset/cached fallback |
| `GET` | `/api/datasets/*` | JWT | Paginated (`limit <= 100`) agricultural datasets |
| `GET` | `/api/schemes`, `/api/officers` | JWT | Karnataka government schemes & RSK/KVK directory |

---

## Data Provenance & Ethical Limitations

See [`docs/DATA_SOURCES.md`](docs/DATA_SOURCES.md) and [`data/government/MASTER_PROVENANCE_REGISTRY.json`](data/government/MASTER_PROVENANCE_REGISTRY.json).

- **Downloaded Official & Open Datasets (`official_dataset`)**: Soil Health Card district averages (`clean_soil_data.csv`), DES Karnataka district crop production (`clean_crop_production.csv`), IMD/KSNDMC rainfall normals (`clean_rainfall.csv`), curated Sujala-3 LRI / UAS Package of Practices / FAO-56 JSON tables, and government scheme/RSK directories.
- **Generated Stress-Test Datasets (`synthetic, modelled on ICAR/UAS/DES guideline ranges`)**: Scaled 10,000+ row CSVs generated by `scripts/generate_large_datasets.py` are **explicitly labelled as synthetic/modelled**, never claimed as raw government downloads.
- **Limitations**: ML predictions and simulations are advisory decision support tools based on semi-synthetic and historical statistics (`DES 1997–2014`, `karnataka_crop_dataset_V2.csv`) and should be verified with plot-level laboratory Soil Health Cards and local KVK/RSK extension officers before chemical or high-capital interventions.

---

## Local Development & Verification

```bash
# 1. Verify / prepare ML model artifacts
python scripts/download_models.py

# 2. Run all 3 services cleanly with Docker Compose (Mongo 7 + FastAPI + Express + Nginx)
docker compose up --build

# Or run tests individually:
cd backend && NODE_ENV=test npm run test:coverage          # 130+ tests + c8 >= 70% coverage gate
cd frontend && npm run test:coverage && npm run lint && npm run build  # Vitest + MSW + axe a11y (>= 50% coverage gate) + oxlint + PWA build
cd ml-service && pytest                                      # 19 FastAPI, security & model unit tests
```
