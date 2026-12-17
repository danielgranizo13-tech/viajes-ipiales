import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
const frontend = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
  testDir: "./e2e",
  testMatch: "smoke.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 12_000 },
  reporter: [["list"]],
  outputDir: "test-results/browser",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: "http://127.0.0.1:5181",
    browserName: "chromium",
    channel: process.env.PLAYWRIGHT_CHANNEL || "msedge",
    headless: true,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    locale: "es-EC",
    timezoneId: "America/Guayaquil",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      },
    },
  ],
  webServer: [
    {
      command:
        "node ../node_modules/tsx/dist/cli.mjs --tsconfig ../backend/tsconfig.json ../backend/scripts/serve-browser-qa.ts",
      cwd: frontend,
      url: "http://127.0.0.1:3105/api/health",
      timeout: 60_000,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
    },
    {
      command:
        "node ../node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5181",
      cwd: frontend,
      env: {
        API_PROXY_TARGET: "http://127.0.0.1:3105",
        VITE_API_URL: "/api",
      },
      url: "http://127.0.0.1:5181",
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
