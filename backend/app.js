import express from "express";
import cors from "cors";
import helmet from "helmet";
import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { isFallbackMode } from "./config/fallbackStore.js";
import { globalLimiter, mongoSanitizeMiddleware } from "./middleware/securityMiddleware.js";
import authRoutes from "./routes/authRoutes.js";
import farmRoutes from "./routes/farmRoutes.js";
import agriculturalRecordRoutes from "./routes/agriculturalRecordRoutes.js";
import diseaseRoutes from "./routes/diseaseRoutes.js";
import marketRoutes from "./routes/marketRoutes.js";
import cropRecommendationRoutes from "./routes/cropRecommendationRoutes.js";
import weatherRoutes from "./routes/weatherRoutes.js";
import soilRoutes from "./routes/soilRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import schemeRoutes from "./routes/schemeRoutes.js";
import officerRoutes from "./routes/officerRoutes.js";
import calendarRoutes from "./routes/calendarRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import datasetRoutes from "./routes/datasetRoutes.js";
import actionRoutes from "./routes/actionRoutes.js";
import simulationRoutes from "./routes/simulationRoutes.js";

export function validateSecurityConfig() {
  const isTestEnv = process.env.NODE_ENV === "test";
  if (isTestEnv) return;

  const secret = String(process.env.JWT_SECRET || "").trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "FATAL: JWT_SECRET environment variable must be configured and at least 32 characters long."
    );
  }
}

export function createCorsOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  const configuredOrigins = (process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return {
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, mobile apps, server-to-server)
      if (!origin) return callback(null, true);

      const normalizedOrigin = origin.replace(/\/+$/, "");

      if (configuredOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      if (!isProduction) {
        const isLocalhost =
          normalizedOrigin.startsWith("http://localhost:") ||
          normalizedOrigin.startsWith("http://127.0.0.1:") ||
          normalizedOrigin === "http://localhost" ||
          normalizedOrigin === "http://127.0.0.1";
        if (isLocalhost) {
          return callback(null, true);
        }
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true
  };
}

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors(createCorsOptions()));
  app.use(express.json({ limit: "2mb" }));
  app.use(mongoSanitizeMiddleware);
  app.use("/api", globalLimiter);

  app.get("/", (req, res) => {
    res.json({
      success: true,
      message: "Welcome to AgriSaarthi API",
      status: "Running"
    });
  });

  app.get("/api/health", (req, res) => {
    res.json({
      success: true,
      service: "AgriSaarthi Backend",
      database: isFallbackMode() ? "fallback" : "mongodb",
      timestamp: new Date().toISOString()
    });
  });

  app.get("/api/provenance", (req, res) => {
    try {
      const registryPath = resolve(
        dirname(fileURLToPath(import.meta.url)),
        "../data/government/MASTER_PROVENANCE_REGISTRY.json"
      );
      if (fs.existsSync(registryPath)) {
        const data = JSON.parse(fs.readFileSync(registryPath, "utf-8"));
        return res.json({ success: true, ...data });
      }
    } catch (err) {
      console.warn("Could not read master provenance registry:", err.message);
    }
    return res.json({
      success: true,
      registry_title: "AgriSaarthi Master Agricultural Data Registry",
      status: "Active",
      compiled_at_utc: new Date().toISOString()
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/farms", farmRoutes);
  app.use("/api/records", agriculturalRecordRoutes);
  app.use("/api/disease", diseaseRoutes);
  app.use("/api/market", marketRoutes);
  app.use("/api/crops", cropRecommendationRoutes);
  app.use("/api/weather", weatherRoutes);
  app.use("/api/soil", soilRoutes);
  app.use("/api/plots", dashboardRoutes);
  app.use("/api/schemes", schemeRoutes);
  app.use("/api/officers", officerRoutes);
  app.use("/api/calendar", calendarRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/datasets", datasetRoutes);
  app.use("/api/actions", actionRoutes);
  app.use("/api/simulate", simulationRoutes);

  // Global async/sync error handler — never expose stack traces to clients
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    if (err?.message?.startsWith("CORS blocked")) {
      return res.status(403).json({
        success: false,
        message: "Origin not permitted by CORS policy."
      });
    }

    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({
        success: false,
        message: "Malformed JSON request payload."
      });
    }

    const status = Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;
    const message = status < 500 && err?.message
      ? err.message
      : "Something went wrong on the server.";

    if (status >= 500) {
      console.error("Unhandled server error:", err?.message || err);
    }

    return res.status(status).json({
      success: false,
      message
    });
  });

  return app;
}

export default createApp;
