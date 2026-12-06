import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        url: "http://localhost:5000/"
      }
    },
    globals: true,
    setupFiles: ["./src/test/setup.js"],
    include: ["src/test/**/*.test.{js,jsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: [
        "src/components/Header.jsx",
        "src/components/ModuleLayout.jsx",
        "src/components/ProtectedRoute.jsx",
        "src/components/SkeletonLoader.jsx",
        "src/components/SourceBadge.jsx",
        "src/components/StatCard.jsx",
        "src/components/navigation.js",
        "src/hooks/useWeather.js",
        "src/pages/AuthPage.jsx",
        "src/pages/Dashboard.jsx",
        "src/pages/modules/WhatIfSimulator.jsx",
        "src/pages/modules/NextBestAction.jsx",
        "src/pages/modules/DiseaseDetection.jsx",
        "src/services/api.js",
        "src/utils/LanguageContext.jsx"
      ],
      exclude: ["src/test/**", "src/main.jsx"],
      thresholds: {
        lines: 50
      }
    }
  }
});
