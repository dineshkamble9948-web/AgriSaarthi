import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons.svg"],
      manifest: {
        name: "AgriSaarthi — Smart Farming Decision Support",
        short_name: "AgriSaarthi",
        description: "Smart farming decision support for crop suitability, soil health, weather, disease screening, and mandi prices.",
        theme_color: "#166534",
        background_color: "#f4f7f5",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable"
          }
        ]
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /\/api\/(weather|market|actions|crops|schemes|officers)/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "agrisaarthi-api-cache",
              networkTimeoutSeconds: 8,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 24 * 60 * 60
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("recharts") || id.includes("d3-") || id.includes("victory-vendor")) {
            return "vendor-charts";
          }
          if (id.includes("leaflet")) {
            return "vendor-leaflet";
          }
          if (id.includes("lucide-react")) {
            return "vendor-icons";
          }
          if (id.includes("react-router") || id.includes("@remix-run")) {
            return "vendor-router";
          }
          if (id.includes("react-dom") || id.includes("scheduler") || id.includes("/react/")) {
            return "vendor-react";
          }
          return "vendor-misc";
        }
      }
    }
  }
});
