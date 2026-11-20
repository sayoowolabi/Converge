import { defineConfig } from "vitest/config";

// Unit tests for pure domain code (ADR 002, ADR 012, NFR 28). Playwright owns e2e/, so it's excluded here.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
