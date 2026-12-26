// The on-device core's test bed (#11270), apart from the browser suites in playwright.config.ts: the core's page from
// mobile/core/ in one browser context, the client's production build in another, and the bed's relay between them
// (e2e/web-core-bed/). Chromium and WebKit are the engines of Android's and the iPhone's web views.
//   pnpm build:client && pnpm exec playwright test -c playwright.web-core.config.ts
// Its global setup builds the core bundle as the phone app gets it; each project starts its own bed. On pull requests
// .github/workflows/web-core-bed.yml runs it in parts, and a new *.bed.ts file has to be named in one of them.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/web-core-bed",
  testMatch: "**/*.bed.ts",
  globalSetup: "./e2e/web-core-bed/global-setup.ts",
  outputDir: "test-results/web-core-bed",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    // Without a limit of its own, an action that never gets to act takes the whole test's time, and the report says only
    // that the time ran out. With one it fails with its locator and what it was waiting for.
    actionTimeout: 30_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    {
      name: "webkit",
      // With a trace recording, WebKit ends the core page's process in most runs during the long streamed reply (tens
      // of thousands of WebSocket messages); with none, it never did. device-core.bed.ts traces the interface's page
      // alone, which has no WebSocket.
      use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 }, trace: "off" },
    },
  ],
});
