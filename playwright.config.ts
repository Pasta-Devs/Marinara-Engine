import { defineConfig, devices } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { desktopOnlySpecs } from "./e2e/desktop-only-specs.js";
import { forceColorValueEnablesColor } from "./e2e/playwright-color-environment.js";
import { resolvePlaywrightPorts } from "./e2e/playwright-ports.mjs";

const callerDisabledColors = process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== "";
const shouldPreventPlaywrightColorOverride =
  callerDisabledColors && !forceColorValueEnablesColor(process.env.FORCE_COLOR);
if (shouldPreventPlaywrightColorOverride) {
  const noColorPreload = `--require=${JSON.stringify(fileURLToPath(new URL("./e2e/respect-no-color.cjs", import.meta.url)))}`;
  const nodeOptions = process.env.NODE_OPTIONS?.trim();
  if (!nodeOptions?.includes(noColorPreload)) {
    process.env.NODE_OPTIONS = nodeOptions ? `${nodeOptions} ${noColorPreload}` : noColorPreload;
  }
}

// Exported, else the root .env, else 5178/7971/5179/7972: a checkout keeps its own in .env (#10477).
const { clientPort, serverPort, mobileClientPort, mobileServerPort } = resolvePlaywrightPorts();
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${clientPort}`;
// Chromium with its audio output off (a Chromium-only switch, so never on WebKit). Opening an audio
// device for the first AudioContext, such as the generation-complete sound, can block a headless
// page's main thread for many seconds on a Linux audio stack; toasts, timers and Playwright's own
// checks all stall with it, and a toast can be gone before it is checked. Audio still plays, to a
// device nobody hears, and --mute-audio keeps the tab silent as well. WebKit has neither switch:
// seedUIState in e2e/ui-state-fixture.ts mutes its pages and turns the reply pings off.
const chromiumLaunchOptions = { args: ["--disable-audio-output", "--mute-audio"] };
// WebKit on Linux plays through GStreamer, which opens the audio device on the page's main thread for the
// first <audio> play() or AudioContext; the app does both on the first tap (its audio unlock). An audio
// stack that hangs then freezes the page at that tap, so the click never finishes. Ranking GStreamer's
// fake audio sink first keeps every device closed while playback keeps its clock and events. Browsers
// inherit this environment, including a spec's own WebKit launch options; other browsers ignore it.
// Workers load this file again, so it is only added once.
const fakeAudioSinkFirst = "fakeaudiosink:MAX";
if (!process.env.GST_PLUGIN_FEATURE_RANK?.split(",").includes(fakeAudioSinkFirst)) {
  process.env.GST_PLUGIN_FEATURE_RANK = [process.env.GST_PLUGIN_FEATURE_RANK, fakeAudioSinkFirst]
    .filter(Boolean)
    .join(",");
}
const mobileBaseURL = process.env.PLAYWRIGHT_MOBILE_BASE_URL ?? `http://127.0.0.1:${mobileClientPort}`;
// The mobile projects skip the specs listed in e2e/desktop-only-specs.ts and every test tagged @desktop-only:
// those check nothing a phone changes, so desktop Chromium alone runs them.
const skippedOnPhones = {
  testIgnore: desktopOnlySpecs.map((spec) => `**/e2e/${spec}`),
  grepInvert: /@desktop-only/,
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  globalSetup: "./e2e/global-setup.mjs",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer:
    process.env.PLAYWRIGHT_SKIP_WEBSERVER === "true"
      ? undefined
      : {
          command: "node ./e2e/start-servers.mjs",
          stdout: "pipe",
          // The readiness check must target a server that actually boots:
          // when a CI shard gates the boot to one project pair (#5637), the
          // desktop URL would never come up on a mobile-only shard.
          url: process.env.PLAYWRIGHT_ONLY_PROJECT?.trim() === "mobile" ? mobileBaseURL : baseURL,
          reuseExistingServer: false,
          timeout: 180_000,
          gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
          env: {
            AUTO_CREATE_DEFAULT_CONNECTION: "false",
            AUTO_OPEN_BROWSER: "false",
            DEV_PRESERVE_SHARED_DIST: "true",
            DEV_SERVER_READY_TIMEOUT_MS: "180000",
            LOG_DISABLE_REQUEST_LOGGING: "true",
            // Only the error that ends the server; stdout is piped for it.
            LOG_LEVEL: "fatal",
            DEV_SERVER_WATCH: "false",
            MARINARA_E2E_DISABLE_RATE_LIMIT: "true",
            // The world, town and map specs make Overworld games, which are locked by default.
            MARINARA_OVERWORLD_GAMES: "true",
            PLAYWRIGHT_CLIENT_PORT: String(clientPort),
            PLAYWRIGHT_MOBILE_CLIENT_PORT: String(mobileClientPort),
            PLAYWRIGHT_MOBILE_SERVER_PORT: String(mobileServerPort),
            PLAYWRIGHT_SERVER_PORT: String(serverPort),
            // Playwright defaults web servers to FORCE_COLOR=1. Honor an
            // inherited NO_COLOR preference instead of creating a conflict.
            ...(shouldPreventPlaywrightColorOverride ? { FORCE_COLOR: "0" } : {}),
            VITE_HOST: "127.0.0.1",
            // Playwright's request client reuses idle connections, so the dev server must not close them (#10105).
            VITE_KEEP_IDLE_CONNECTIONS: "true",
            VITE_OPEN_BROWSER: "false",
          },
        },
  projects: [
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
        baseURL,
        viewport: { width: 1440, height: 900 },
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: "mobile-chromium",
      ...skippedOnPhones,
      use: {
        ...devices["Pixel 7"],
        baseURL: mobileBaseURL,
        viewport: { width: 390, height: 844 },
        launchOptions: chromiumLaunchOptions,
      },
    },
    {
      name: "mobile-webkit",
      ...skippedOnPhones,
      use: { ...devices["iPhone 15 Pro"], baseURL: mobileBaseURL },
    },
  ],
});
