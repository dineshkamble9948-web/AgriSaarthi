# AgriSaarthi System Architecture

## 1. High-Level Topology

AgriSaarthi separates concerns across three runtime services plus persisted and fallback storage:

1. **Frontend Client (`frontend/`)**:
   - **Stack**: React 19, Vite 8, `react-router-dom` 7, Recharts, Leaflet/React-Leaflet, `lucide-react`, `vite-plugin-pwa`.
   - **Routing & Splitting**: Route-level `React.lazy()` + `<Suspense>` across 18 authenticated views (`/`, `/crops`, `/disease`, `/weather`, `/soil`, `/fertilizer`, `/irrigation`, `/satellite`, `/calendar`, `/health-report`, `/farm-history`, `/digital-twin`, `/simulator`, `/actions`, `/market`, `/schemes`, `/officers`) plus `/login`, `/register`, `/farm-setup`, and `*` (`NotFoundPage`).
   - **Security & Auth**: Uses `httpOnly` cookie sessions (`agrisaarthi_auth`) via `withCredentials: true` (never `localStorage`), deriving login state from `GET /api/auth/me` and clearing via `POST /api/auth/logout`, while sending `X-Requested-With: AgriSaarthi` CSRF protection header on state-changing requests.
   - **Resilience**: Global `<ErrorBoundary>`, Axios 401 unauthorized event interceptor, Workbox `NetworkFirst` runtime API cache with `<OfflineBanner />`, and `<ColdStartBanner />` polling `/api/health`.
   - **i18n & Accessibility**: Tri-lingual locales (`src/locales/{en,kn,hi}.json`), WCAG AA `focus-visible` & `prefers-reduced-motion`, skeleton loaders, 360px responsive grids, and optional Web Speech API voice dictation.

2. **Backend API Gateway & Decision Engine (`backend/`)**:
   - **Stack**: Node.js 20+, Express 5 (native ESM), Mongoose 9, Zod validation, `helmet`, `express-rate-limit`, `pino` structured JSON logger, custom Express-5-safe `mongoSanitizeMiddleware`.
   - **API Versioning**: Identical router mounted on both `/api/*` and `/api/v1/*` with `/api/health`, `/api/ready`, and `/api/provenance`.
   - **Persistence**: MongoDB 7 (`MONGO_URI`); refuses fallback mode when `NODE_ENV=production`. Local dev and unit tests fall back cleanly to an in-memory owner-scoped store (`config/fallbackStore.js`).
   - **Agronomic Rules Services**:
     - `nextBestActionService.js`: Synthesizes weather forecast, SoilGrids/lab pH & NPK, active crop-cycle age, disease microclimate heuristics, and mandi/MSP spreads into <= 5 prioritized actions.
     - `simulationService.js`: Computes crop yield bounds (DES + Sujala), net/gross water requirement (`FAO-56 Kc × ETo / method efficiency`), disease risk (`0–100`), CACP cost, net profit, and ROI for up to 3 crops.

3. **Python ML Microservice (`ml-service/`)**:
   - **Stack**: FastAPI, Uvicorn, `scikit-learn` (`RandomForestClassifier`), Pillow, NumPy/Pandas, lazy-loaded optional PyTorch/torchvision (`MobileNetV2` PlantVillage 38-class model).
   - **Security & Resource Safety**: CORS restricted to `ML_ALLOWED_ORIGINS` (`allow_credentials=False`). When `ENV=production`, all routes except `/health` and `/docs` enforce `X-Internal-Token` (`ML_INTERNAL_TOKEN`). PyTorch weights load lazily on the first `/predict-disease` request with `MemoryError`/`ImportError` protection for 512 MB containers; if unavailable, `/predict-disease` returns `mode: "heuristic"`, `is_diagnosis: false` with disease names & confidence hidden.
   - **Crop Evaluation & Provenance**: Trains with 80/20 stratified split + 5-fold stratified CV, per-class precision/recall/F1, `artifacts/confusion_matrix.png`, explicit `limitations`, and a Karnataka-relevant crop whitelist in `karnataka_engine.py`.

---

## 2. Request & Security Lifecycle

```mermaid
sequenceDiagram
  participant Client as React PWA
  participant Express as Express 5 Backend
  participant Guard as Helmet / RateLimit / Zod / JWT
  participant Service as Agronomic Service / External API
  participant ML as FastAPI ML Service

  Client->>Express: HTTP Request (httpOnly Cookie + X-Requested-With CSRF header)
  Express->>Guard: CORS (credentials:true) -> Helmet -> mongoSanitize -> CSRF -> RateLimit
  Guard->>Guard: Verify Cookie JWT (or Bearer if ENABLE_BEARER_AUTH=true) & Zod schema
  alt Predictive ML needed (/crops/recommend or /disease/analyze)
    Express->>ML: Forward with X-Internal-Token header & validated/magic-byte input
    ML-->>Express: Top-3 predictions (or heuristic warning) + metadata + limitations
  else Deterministic / External Data
    Express->>Service: Query simulation_constants.json / DES / FAO-56 / Live APIs
    Service-->>Express: Response tagged with explicit source, price_source & ranges
  end
  Express-->>Client: JSON payload (`source`, data) without stack trace leaks
```

---

## 3. Infrastructure & Deployment Parity

- **Local Container Stack (`docker-compose.yml`)**: Non-root `mongo:7` (persistent `mongo_data` volume), `ml-service` (`appuser`), `backend` (`node`), and `frontend` (`nginx-unprivileged` on port `8080`, mapped to host `3000`), wired with healthchecks (`depends_on: condition: service_healthy`).
- **Cloud Blueprint (`render.yaml`)**: Mirrors the three web/static services (`agrisaarthi-ml`, `agrisaarthi-backend`, `agrisaarthi-frontend`) on Render.
- **CI Pipeline (`.github/workflows/ci.yml`)**: Runs Gitleaks secret scanning, backend `node --test` + `c8` (>= 70% lines check), frontend `oxlint` + `vitest` + `vite build`, and `ml-service` `pytest`.
