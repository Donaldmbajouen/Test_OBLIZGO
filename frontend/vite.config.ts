import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    // En développement (npm run dev), les appels /api sont envoyés au backend local.
    proxy: { "/api": "http://localhost:8000" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    // Chaque test repart d'un fetch et d'un DOM propres.
    restoreMocks: true,
  },
});
