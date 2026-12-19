import { defineConfig } from "vitest/config";

export default defineConfig({
  server: { port: 5173 },
  // Three.js alone is ~550 kB minified; that's expected for this app.
  build: { chunkSizeWarningLimit: 800 },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
