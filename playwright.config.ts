import { defineConfig, devices } from "@playwright/test";

// Tests the production build: run "npm run build" first.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: "http://localhost:4000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm start",
    url: "http://localhost:4000/api/health",
    // Never the caller's own DATABASE_URL: the tests leave accounts and questions behind.
    env: { PORT: "4000", SESSION_SECRET: "e2e", DATABASE_URL: process.env.TEST_DATABASE_URL ?? "" },
  },
});
