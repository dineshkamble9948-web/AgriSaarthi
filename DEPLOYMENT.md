# AgriSaarthi 🌱 — Production Deployment Guide

This project is configured for automated, one-click multi-service deployment on **Render** via Infrastructure-as-Code ([render.yaml](./render.yaml)).

---

## Architecture on Render

When deployed using the blueprint, Render spins up three interconnected services:

```mermaid
graph TD
    Client["Farmer Browser"] -->|HTTPS| Frontend["agrisaarthi-frontend<br/>(Render Static Site)"]
    Frontend -->|REST API| Backend["agrisaarthi-backend<br/>(Render Web Service - Node.js)"]
    Backend -->|Internal HTTP| ML["agrisaarthi-ml<br/>(Render Web Service - FastAPI)"]
    Backend -->|Database| Mongo["MongoDB Atlas / Local Fallback"]
```

1. **`agrisaarthi-frontend`** (Static Site)
   * React 19 + Vite single-page application
   * Rewrite rule: `/* -> /index.html`
   * Environment variable: `VITE_API_URL` dynamically linked to `agrisaarthi-backend`
2. **`agrisaarthi-backend`** (Node.js Web Service)
   * Express 5 API server
   * Health Check: `/api/health`
   * Auto-generated `JWT_SECRET`
   * Automatically wired to `agrisaarthi-ml` and `agrisaarthi-frontend`
3. **`agrisaarthi-ml`** (Python Web Service)
   * FastAPI + Scikit-Learn crop recommendation service
   * Health Check: `/health` (public; `/docs` also available; all inference routes require `X-Internal-Token` when `ENV=production`)
   * Auto-generated `ML_INTERNAL_TOKEN` (must be synced to `agrisaarthi-backend`)
   * Restricted CORS via `ML_ALLOWED_ORIGINS` (`allow_credentials=False`)

---

## One-Click Deployment Steps on Render

### Step 1: Push Changes to GitHub
Commit and push the deployment files to your repository:
```bash
git add .
git commit -m "Add Render blueprint and deployment configurations"
git push origin main
```

### Step 2: Create Blueprint on Render
1. Go to [dashboard.render.com](https://dashboard.render.com) and log in.
2. Click **New +** in the top navigation bar and select **Blueprint**.
3. Connect your GitHub repository: `dineshkamble9948-web/AgriSaarthi`.
4. Render will automatically parse [render.yaml](./render.yaml) and display the three services:
   * `agrisaarthi-ml`
   * `agrisaarthi-backend`
   * `agrisaarthi-frontend`

### Step 3: Configure Environment Secrets
Render will prompt you for the un-synced environment variables. Fill in your credentials:
* **`MONGO_URI`**: Your MongoDB connection string (e.g., `mongodb+srv://...`). **Required in production** (`NODE_ENV=production` refuses to start in fallback mode).
* **`ML_INTERNAL_TOKEN`**: Shared secret authenticating `agrisaarthi-backend` requests to `agrisaarthi-ml` via the `X-Internal-Token` header. Copy the auto-generated `ML_INTERNAL_TOKEN` from `agrisaarthi-ml` and paste the same value into `agrisaarthi-backend`.
* **`OPENWEATHER_API_KEY`**: Your OpenWeather API key.
* **`PLANTNET_API_KEY`**: Your Pl@ntNet API key.
* **`CDSE_CLIENT_ID`**: Copernicus CDSE Client ID (for Sentinel-2 satellite data).
* **`CDSE_CLIENT_SECRET`**: Copernicus CDSE Client Secret.

> **Cross-Domain Cookie Authentication & CSRF on Render:** Because `agrisaarthi-frontend` and `agrisaarthi-backend` run on separate `*.onrender.com` origins, `NODE_ENV=production` sets the JWT session cookie `agrisaarthi_auth` with **`HttpOnly; Secure; SameSite=None`**, requires CORS `credentials: true` against the exact `CLIENT_URL` origin, and enforces the `X-Requested-With: AgriSaarthi` CSRF header on state-changing requests. Because modern browsers (Chrome/Brave/Safari) frequently block third-party `*.onrender.com` cookies across separate subdomains, `render.yaml` also sets **`ENABLE_BEARER_AUTH=true`** on `agrisaarthi-backend` so the frontend seamlessly falls back to an in-session Bearer header (never `localStorage`) when third-party cookies are blocked.

### Step 4: Click "Apply"
Render will build and deploy all three services in order:
1. `agrisaarthi-ml` installs Python dependencies and starts Uvicorn.
   * **Git LFS / Model Weights Note**: `ml-service/crop_model.pkl` and `ml-service/disease_model/pytorch_model.bin` (plus large synthetic `10k.csv` files) are tracked via **Git LFS** (`.gitattributes`). If your Render environment does not pull LFS blobs automatically during clone, run `git lfs pull` or `python ../scripts/download_models.py` as part of your build command so `crop_model.pkl` is present (disease detection gracefully falls back to heuristic colour check if PyTorch weights are absent or disabled).
2. `agrisaarthi-backend` starts Express and connects to ML.
3. `agrisaarthi-frontend` builds Vite assets and serves the static site on a public `*.onrender.com` URL.

---

## Alternative: Self-Hosted Docker Deployment

If you prefer deploying with Docker on a VPS (AWS EC2, DigitalOcean, Hetzner):

```bash
# Build and start all three containers
docker compose up -d --build

# View logs
docker compose logs -f
```
* Frontend will be accessible on `http://<your-server-ip>:3000`
* Backend on `http://<your-server-ip>:5000`
* ML Service on `http://<your-server-ip>:8000`
