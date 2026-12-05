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
    include: ["src/test/**/*.test.{js,jsx}"]
  }
});
