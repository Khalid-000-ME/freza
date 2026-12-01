import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Devnet tests send real transactions and wait out 300s market durations.
    testTimeout: process.env.FREZA_DEVNET_TESTS === "1" ? 900_000 : 10_000,
    hookTimeout: 60_000,
  },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
