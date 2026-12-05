# AgriSaarthi System Architecture

## 1. High-Level Topology

AgriSaarthi separates concerns across three runtime services plus persisted and fallback storage:

1. **Frontend Client (`frontend/`)**:
   - **Stack**: React 19, Vite 8, `react-router-dom` 7, Recharts, Leaflet/React-Leaflet, `lucide-react`, `vite-plugin-pwa`.
   - **Routing & Splitting**: Route-level `React.lazy()` + `<Suspense>` across 18 authenticated views (`/`, `/crops`, `/disease`, `/weather`, `/soil`, `/fertilizer`, `/irrigation`, `/satellite`, `/calendar`, `/health-report`, `/farm-history`, `/digital-twin`, `/simulator`, `/actions`, `/market`, `/schemes`, `/officers`) plus `/login`, `/register`, `/farm-setup`, and `*` (`NotFoundPage`).
   - **Resilience**: Global `<ErrorBoundary>`, Axios 401 token-expiry interceptor, Workbox `NetworkFirst` runtime API cache with `<OfflineBanner />`, and `<ColdStartBanner />` polling `/api/health`.
   - **i18n & Accessibility**: Tri-lingual locales (`src/locales/{en,kn,hi}.json`), WCAG AA `focus-visible` & `prefers-reduced-motion`, skeleton loaders, 360px responsive grids, and optional Web Speech API voice dictation.

2. **Backend API Gateway & Decision Engine (`backend/`)**:
   - **Stack**: Node.js 20+, Express 5 (native ESM), Mongoose 9, Zod validation, `helmet`, `express-rate-limit`, `pino` structured JSON logger, custom Express-5-safe `mongoSanitizeMiddleware`.
   - **API Versioning**: Identical router mounted on both `/api/*` and `/api/v1/*` with `/api/health`, `/api/ready`, and `/api/provenance`.
   - **Persistence**: MongoDB 7 (`MONGO_URI`); refuses fallback mode when `NODE_ENV=production`. Local dev and unit tests fall back cleanly to an in-memory owner-scoped store (`config/fallbackStore.js`).
   - **Agronomic Rules Services**:
     - `nextBestActionService.js`: Synthesizes weather forecast, SoilGrids/lab pH & NPK, active crop-cycle age, disease microclimate heuristics, and mandi/MSP spreads into <= 5 prioritized actions.
     - `simulationService.js`: Computes crop yield bounds (DES + Sujala), net/gross water requirement (`FAO-56 Kc × ETo / method efficiency`), disease risk (`0–100`), CACP cost, net profit, and ROI for up to 3 crops.

3. **Python ML Microservice (`ml-service/`)**:
   - **Stack**: FastAPI, Uvicorn, `scikit-learn` (`RandomForestClassifier`), Pillow, NumPy/Pandas, optional PyTorch/Transformers (`MobileNetV2` PlantVillage 38-class model).
   - **Graceful Degradation**: Uses `crop_model.pkl` + `model_metadata.json` for 39-crop Karnataka classification and PlantVillage `MobileNetV2` for leaf pathology when loaded, or deterministic heuristic color/lesion analysis if PyTorch/weights are absent in lightweight CPU test containers.

---

## 2. Request & Security Lifecycle

```mermaid
sequenceDiagram
  participant Client as React PWA
  participant Express as Express 5 Backend
  participant Guard as Helmet / RateLimit / Zod / JWT
  participant Service as Agronomic Service / External API
  participant ML as FastAPI ML Service

  Client->>Express: HTTP Request (Bearer JWT)
  Express->>Guard: CORS check -> Helmet headers -> mongoSanitize -> RateLimit
  Guard->>Guard: Verify JWT & Zod request body schema
  alt Predictive ML needed (/crops/recommend or /disease/analyze)
    Express->>ML: Forward validated features or magic-byte checked image
    ML-->>Express: Top-3 predictions + metadata + advisory disclaimer
  else Deterministic / External Data
    Express->>Service: Query DES/FAO-56/ICAR benchmarks + OpenWeather/CDSE/Agmarknet
    Service-->>Express: Response tagged with explicit `source`
  end
  Express-->>Client: JSON payload (`source`, data) without stack trace leaks
```

---

## 3. Infrastructure & Deployment Parity

- **Local Container Stack (`docker-compose.yml`)**: Non-root `mongo:7` (persistent `mongo_data` volume), `ml-service` (`appuser`), `backend` (`node`), and `frontend` (`nginx-unprivileged` on port `8080`, mapped to host `3000`), wired with healthchecks (`depends_on: condition: service_healthy`).
- **Cloud Blueprint (`render.yaml`)**: Mirrors the three web/static services (`agrisaarthi-ml`, `agrisaarthi-backend`, `agrisaarthi-frontend`) on Render.
- **CI Pipeline (`.github/workflows/ci.yml`)**: Runs Gitleaks secret scanning, backend `node --test` + `c8` (>= 70% lines check), frontend `oxlint` + `vitest` + `vite build`, and `ml-service` `pytest`.
