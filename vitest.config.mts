import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts"],
    env: { BOOKINGS_LOG_DISABLED: "true", AGENT_MODE: "mock", RESEND_API_KEY: "" },
  },
});
