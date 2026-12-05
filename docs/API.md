# AgriSaarthi REST API Reference

Base URL (local): `http://localhost:5000/api` (also mirrored at `http://localhost:5000/api/v1`).

All protected endpoints require header:
`Authorization: Bearer <jwt_token>`

Every data endpoint returns a top-level `source` classification badge (`live_api`, `official_dataset`, `synthetic_model`, `ml_model`, or `fallback`).

---

## 1. System & Health

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | None | Liveness probe returning `service`, `database` (`mongodb` \| `fallback`), and `timestamp`. |
| `GET` | `/api/ready` | None | Readiness probe returning `200 { ready: true }` when MongoDB is connected (or in non-prod fallback), `503` otherwise. |
| `GET` | `/api/provenance` | None | Returns `MASTER_PROVENANCE_REGISTRY.json` dataset inventory. |

## 2. Authentication & Profile

Auth mutation endpoints (`/register`, `/login`, `/demo-login`) are rate-limited to **10 requests per 15 minutes per IP**.

| Method | Path | Auth | Body / Query |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | None | `{ name, email, password (min 8, letter+digit), consentAccepted: true }` |
| `POST` | `/api/auth/login` | None | `{ email, password }` — standard `bcrypt.compare` verification only |
| `POST` | `/api/auth/demo-login` | None | Enabled **only** when `ENABLE_DEMO_LOGIN="true"` in non-production; creates/uses random-password demo account |
| `GET` | `/api/auth/me` | JWT | Returns authenticated user profile |
| `PUT` | `/api/auth/profile` | JWT | Updates validated name/phone/language (`en`, `kn`, `hi`) |
| `PUT` | `/api/auth/location` | JWT | Saves validated `{ state, district, village, city, pincode, latitude, longitude }` |
| `POST` | `/api/auth/reverse-geocode` | JWT | `{ latitude, longitude }` via OpenStreetMap Nominatim with BigDataCloud fallback |

## 3. Farms, Plots, Crops & History

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/farms/me` | JWT | Returns owner's primary farm |
| `POST` | `/api/farms` | JWT | Zod-validated create/update farm (`farmName`, `area > 0`, `soilType`, `latitude`/`longitude`, GeoJSON boundary) |
| `GET` | `/api/farms/:farmId/plots` | JWT | List farm plots |
| `POST` | `/api/farms/:farmId/plots` | JWT | Create plot with GeoJSON geometry |
| `GET` / `POST` | `/api/farms/:farmId/crops` | JWT | List / register phenological crop cycles (`sowingDate < expectedHarvestDate`) |
| `GET` | `/api/farms/:farmId/irrigation` | JWT | FAO-56 Kc water demand & 24h forecast deferral guidance |
| `GET` | `/api/farms/:farmId/satellite` | JWT | Copernicus Sentinel-2 NDVI time series & vigor classification |
| `GET` | `/api/farms/:farmId/alerts` | JWT | Active weather/crop alerts; `PATCH .../acknowledge` marks resolved |
| `GET` / `POST` | `/api/records` | JWT | Owner-scoped farm activity & expense log |

## 4. Decision Support & Simulation

| Method | Path | Auth | Body / Query |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/actions/next` | JWT | Optional `?farmId=...`. Returns top <= 5 ranked actions `{ id, title, reason, priority, category, dueBy, evidence[], source }` |
| `POST` | `/api/simulate` | JWT | `{ options: [{ crop, costPerAcre? }] (1-3 items), area (>0), irrigationMethod, sowingMonth, district, state }`. Returns yield, FAO-56 water need, disease risk, price, profit, ROI, highlights & assumptions |

## 5. Agronomic, Weather, Market & ML Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/crops/recommend` | JWT | Queries FastAPI ML `/recommend` + district soil/rainfall/CACP/MSP enrichment (`source: "ml_model"` or `"fallback"`) |
| `GET` | `/api/crops/model-info` | JWT | Proxies ML `/model-info` (`model_type`, `accuracy`, `f1`, `class_list`, `disease_model`, `advisory_disclaimer`) |
| `POST` | `/api/disease/analyze` | JWT | Multipart upload (`image`, <= 5 MB, magic-byte verified JPEG/PNG/WebP) forwarded to ML + ICAR fallback |
| `POST` | `/api/disease/symptoms` | JWT | Rule-based ICAR & CIBRC symptom matrix diagnosis (`official_dataset`) |
| `GET` | `/api/weather/current` | JWT | `?location=...` or `?lat=...&lon=...` — returns live forecast + IMD normals (`live_api` / `fallback`) |
| `GET` / `POST` | `/api/soil/lookup` / `/lab-report` | JWT | ISRIC SoilGrids estimates (`synthetic_model`) vs Farmer Soil Health Card upload + STCR fertilizer plan |
| `GET` | `/api/market/prices` | JWT | Live Agmarknet (`data.gov.in`) query with automatic cached/dataset fallback notice |
| `GET` | `/api/datasets/*` | JWT | Protected paginated endpoints (`/summary`, `/crops`, `/soil`, `/market`, `/rainfall`, `/disease`, `/fertilizer`, `/irrigation`, `/schemes`, `/officers`); `limit` capped at `100` |
| `GET` | `/api/schemes`, `/api/officers`, `/api/calendar`, `/api/reports` | JWT | Curated schemes, RSK/KVK directory, UAS calendar tasks, and farm health report generator |
