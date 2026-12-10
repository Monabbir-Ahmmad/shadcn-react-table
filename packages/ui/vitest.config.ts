import { defineConfig } from "vitest/config"

// Unit tests for the ui:add / ui:check tooling (no DOM).
export default defineConfig({
  test: {
    environment: "node",
    include: ["scripts/**/*.test.ts"],
  },
})
