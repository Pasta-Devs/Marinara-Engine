// The Playwright set-up: the web server keeps the shared build and starts e2e/start-servers.mjs, desktop and mobile
// projects get their own servers, ports and data folders, and Chromium and WebKit get only their own audio and
// launch settings. The mobile projects skip the desktop-only specs and tests, and every listed spec exists.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { desktopOnlySpecs } from "../../../e2e/desktop-only-specs.js";
import { resolvePlaywrightPorts } from "../../../e2e/playwright-ports.mjs";
import playwrightConfig from "../../../playwright.config.js";

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const playwrightWebServer = Array.isArray(playwrightConfig.webServer)
  ? playwrightConfig.webServer[0]
  : playwrightConfig.webServer;
assert.equal(playwrightWebServer?.env?.DEV_PRESERVE_SHARED_DIST, "true");
assert.match(playwrightWebServer?.command ?? "", /e2e\/start-servers\.mjs/u);
const desktopPlaywrightProject = playwrightConfig.projects?.find((project) => project.name === "desktop-chromium");
const mobilePlaywrightProject = playwrightConfig.projects?.find((project) => project.name === "mobile-chromium");
assert.ok(desktopPlaywrightProject);
assert.ok(mobilePlaywrightProject);
assert.notEqual(
  desktopPlaywrightProject.use?.baseURL,
  mobilePlaywrightProject.use?.baseURL,
  "desktop and mobile Playwright projects must use isolated app servers",
);
// Chromium runs with its audio output off, so opening an audio device cannot stall a headless page
// (and the toasts with it); the switch is Chromium's own, so a WebKit project never gets it.
for (const project of [desktopPlaywrightProject, mobilePlaywrightProject]) {
  assert.ok(project.use?.launchOptions?.args?.includes("--disable-audio-output"), `${project.name} mutes Chromium`);
}
for (const project of playwrightConfig.projects ?? []) {
  if (!/chromium/u.test(project.name ?? "")) assert.ok(!project.use?.launchOptions?.args?.length, project.name);
}
// WebKit on Linux opens its audio device through GStreamer on the page's main thread (the first tap's audio
// unlock), and a hung audio stack froze that tap. The config ranks the fake audio sink first for every browser.
assert.ok(
  process.env.GST_PLUGIN_FEATURE_RANK?.split(",").includes("fakeaudiosink:MAX"),
  "WebKit e2e browsers play to GStreamer's fake audio sink",
);
// Desktop Chromium runs every spec. The two mobile projects skip the specs listed in e2e/desktop-only-specs.ts and
// the tests tagged @desktop-only. A listed spec that was renamed or deleted fails here, so the list stays true.
const phonePlaywrightProjects = (playwrightConfig.projects ?? []).filter(
  (project) => project !== desktopPlaywrightProject,
);
assert.deepEqual(
  phonePlaywrightProjects.map((project) => project.name),
  ["mobile-chromium", "mobile-webkit"],
);
assert.ok(desktopOnlySpecs.length > 0);
for (const spec of desktopOnlySpecs) {
  assert.match(spec, /^[^/\\]+\.e2e\.ts$/u, `${spec} is a spec file name, without a folder`);
  assert.ok(
    existsSync(join(REPOSITORY_ROOT, "e2e", spec)),
    `e2e/desktop-only-specs.ts lists ${spec}, which is not in e2e/`,
  );
}
for (const project of phonePlaywrightProjects) {
  assert.deepEqual(
    project.testIgnore,
    desktopOnlySpecs.map((spec) => `**/e2e/${spec}`),
    `${project.name} skips the listed specs`,
  );
  assert.ok(project.grepInvert instanceof RegExp && project.grepInvert.test("a title @desktop-only"), project.name);
}
assert.equal(desktopPlaywrightProject.testIgnore, undefined, "desktop Chromium skips no spec");
assert.equal(desktopPlaywrightProject.grepInvert, undefined, "desktop Chromium skips no tagged test");
const playwrightServerSource = readFileSync(join(REPOSITORY_ROOT, "e2e/start-servers.mjs"), "utf8");
assert.match(playwrightServerSource, /startProject\("mobile", mobileClientPort, mobileServerPort\)/u);
assert.match(playwrightServerSource, /startProject\("desktop", desktopClientPort, desktopServerPort\)/u);
assert.match(playwrightServerSource, /resolve\(dataRoot, name\)/u);
assert.match(playwrightServerSource, /DATA_DIR:\s*dataDir/u);

// The e2e ports: exported wins, then the checkout's .env, then the defaults, so two checkouts side by side can each
// keep their own in .env and run specs at the same time (#10477).
const portsDir = mkdtempSync(join(tmpdir(), "playwright-ports-"));
try {
  const envFile = join(portsDir, ".env");
  const defaults = { clientPort: 5178, serverPort: 7971, mobileClientPort: 5179, mobileServerPort: 7972 };
  assert.deepEqual(resolvePlaywrightPorts({}, join(portsDir, "missing.env")), defaults, "no .env keeps the defaults");
  writeFileSync(
    envFile,
    [
      "PORT=6975",
      "PLAYWRIGHT_SERVER_PORT=16975",
      "PLAYWRIGHT_MOBILE_SERVER_PORT=17975",
      "PLAYWRIGHT_CLIENT_PORT = 18975",
      "PLAYWRIGHT_MOBILE_CLIENT_PORT=not-a-port",
    ].join("\n"),
  );
  assert.deepEqual(
    resolvePlaywrightPorts({}, envFile),
    { clientPort: 18975, serverPort: 16975, mobileClientPort: 5179, mobileServerPort: 17975 },
    ".env decides when nothing is exported; an invalid value falls back to its default",
  );
  assert.deepEqual(
    resolvePlaywrightPorts({ PLAYWRIGHT_SERVER_PORT: "26000", PLAYWRIGHT_CLIENT_PORT: "70000" }, envFile),
    { clientPort: 5178, serverPort: 26000, mobileClientPort: 5179, mobileServerPort: 17975 },
    "an exported value wins over .env, and an exported out-of-range one falls back to the default",
  );
  // MARINARA_ENV_FILE names the .env relative to the repo root, as for `pnpm dev`.
  assert.equal(resolvePlaywrightPorts({ MARINARA_ENV_FILE: envFile }).serverPort, 16975);
} finally {
  rmSync(portsDir, { recursive: true, force: true });
}
