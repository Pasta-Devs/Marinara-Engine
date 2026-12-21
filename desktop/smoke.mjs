// @ts-check
// The desktop app's smoke test. It starts the shell with a hidden window, a temporary data folder and a free port,
// waits for the client to render, checks /api/health, that other sites open in the system browser, that a second
// copy hands over to the first and exits, and that the window follows an in-app restart onto a new PORT from .env.
// Then it proves that quitting keeps pending writes: it creates a chat and closes the window at once, while the store
// still holds the save in its debounce, starts the app again and reads the chat back. Last, a restart onto an unusable
// PORT must quit the app with its error. Exits non-zero on any failure.
// Needs the root build (pnpm build).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron as electron } from "playwright-core";

const desktop = import.meta.dirname;
/** @type {string} Outside Electron, the electron package exports the path of its binary. */
const electronPath = createRequire(import.meta.url)("electron");
const root = join(desktop, "..");
for (const file of ["packages/server/dist/index.js", "packages/client/dist/index.html"]) {
  if (!existsSync(join(root, file))) {
    process.stderr.write(`Missing ${file}. Build Marinara Engine first: pnpm build (in ${root})\n`);
    process.exit(1);
  }
}

/** @returns {Promise<number>} */
const freePort = () =>
  new Promise((done, fail) => {
    const probe = createServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });

const scratch = mkdtempSync(join(tmpdir(), "marinara-desktop-smoke-"));
let origin = `http://127.0.0.1:${await freePort()}`;
const envFile = join(scratch, ".env");
// PORT comes from the .env file, not the environment: the in-app restart below changes it.
writeFileSync(envFile, `PORT=${new URL(origin).port}\n`);
const { PORT: _inheritedPort, ...inherited } = process.env;
const env = {
  ...inherited,
  DATA_DIR: join(scratch, "data"),
  MARINARA_ENV_FILE: envFile,
  HOST: "127.0.0.1",
  SSL_CERT: "",
  SSL_KEY: "",
  AUTO_CREATE_DEFAULT_CONNECTION: "false",
  // A notices lookup still waiting on DNS holds the server's exit (#8947).
  MARINARA_NOTICES_ENABLED: "false",
  UPDATES_APPLY_DISABLED: "true",
};

const appArgs = [desktop, "--hidden", `--user-data-dir=${join(scratch, "profile")}`];
/** @type {import("playwright-core").ElectronApplication | undefined} */
let app;
/** The app's output (its server's log too), shown when a step fails. */
let output = "";
/** @type {Promise<number | null>} */
let exited = Promise.resolve(null);

/** Starts the app and waits until its window shows the rendered client; returns the window's page. */
async function launch() {
  output = "";
  app = await electron.launch({
    executablePath: electronPath,
    args: appArgs,
    cwd: desktop,
    env,
    // Without it Playwright adds --no-sandbox on Linux; the app runs with Chromium's sandbox, as it does normally.
    chromiumSandbox: true,
    timeout: 120_000,
  });
  const child = app.process();
  for (const stream of [child.stdout, child.stderr]) stream?.on("data", (chunk) => (output += chunk));
  // "close", not "exit": it comes after the app's output has been read to the end.
  exited = new Promise((done) => child.once("close", (code) => done(code)));
  const page = await app.firstWindow({ timeout: 120_000 });
  assert.equal(new URL(page.url()).origin, origin, "the window shows the server's own address");
  // A hidden window gets no animation frames, so poll on a timer.
  await page.waitForFunction(() => (document.getElementById("root")?.childElementCount ?? 0) > 0, null, {
    polling: 250,
    timeout: 120_000,
  });
  return page;
}

/** Closes the window the way a person does, and waits until the app and its server have exited. */
async function closeWindow() {
  await app?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => undefined);
  const code = await Promise.race([exited, sleep(20_000, "still running")]);
  assert.equal(code, 0, "the app exits with 0 once its server has shut down gracefully");
  app = undefined;
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
}

const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };

/** Restarts the server the way Settings → Advanced does. */
async function restartInApp() {
  const restart = await fetch(`${origin}/api/admin/restart`, {
    method: "POST",
    headers,
    body: JSON.stringify({ confirm: true }),
  });
  assert.equal(restart.status, 202, `the in-app restart answered ${restart.status}: ${await restart.clone().text()}`);
}

try {
  const page = await launch();
  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(/** @type {{ status?: string }} */ (await health.json()).status, "ok");
  console.log(`[smoke] The window rendered the client from ${origin} and /api/health answered ok.`);

  // The listener is in place before the second copy starts.
  await app?.evaluate(({ app: shell }) => {
    /** @type {any} */ (globalThis).handedOver = new Promise((done) => shell.once("second-instance", () => done(true)));
  });
  const second = spawn(electronPath, appArgs, { cwd: desktop, env, stdio: "ignore" });
  const secondCode = await Promise.race([
    new Promise((done) => second.once("exit", done)),
    sleep(30_000, "still running"),
  ]);
  if (secondCode === "still running") second.kill("SIGKILL");
  assert.equal(secondCode, 0, "a second copy exits at once");
  const handedOver = await Promise.race([
    app?.evaluate(() => /** @type {any} */ (globalThis).handedOver),
    sleep(10_000, "no word"),
  ]);
  assert.equal(handedOver, true, "the first copy heard from the second");
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the first copy's server still answers");
  console.log("[smoke] A second copy handed over to the open one and exited.");

  // A new window and a link to another site go to the system browser (recorded here, not opened); the window stays.
  await app?.evaluate(({ shell }) => {
    /** @type {string[]} */
    const opened = [];
    /** @type {any} */ (globalThis).openedOutside = opened;
    shell.openExternal = async (url) => void opened.push(url);
  });
  await page.evaluate(() => {
    window.open("https://example.org/new-window");
    location.href = "https://example.com/elsewhere";
  });
  /** @type {string[]} */
  let opened = [];
  for (let waited = 0; opened.length < 2 && waited < 10_000; waited += 100) {
    await sleep(100);
    opened = (await app?.evaluate(() => /** @type {any} */ (globalThis).openedOutside)) ?? [];
  }
  assert.deepEqual(opened.sort(), ["https://example.com/elsewhere", "https://example.org/new-window"]);
  assert.equal(new URL(page.url()).origin, origin, "the window stays on the server's address");
  assert.equal(app?.windows().length, 1, "no second window opened");
  console.log("[smoke] Another site and a new window went to the system browser; the window stayed on the app.");

  // PORT changes in .env, then an in-app restart: the server comes back on the new port and the window follows it.
  const before = origin;
  const newPort = await freePort();
  writeFileSync(envFile, `PORT=${newPort}\n`);
  await restartInApp();
  origin = `http://127.0.0.1:${newPort}`;
  for (let waited = 0; new URL(page.url()).origin !== origin && waited < 60_000; waited += 250) await sleep(250);
  assert.equal(new URL(page.url()).origin, origin, "the window follows the server to its new port");
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the restarted server answers on the new port");
  await assert.rejects(fetch(`${before}/api/health`), "nothing is left on the old port");
  console.log("[smoke] After PORT changed and an in-app restart, the window followed the server to the new port.");

  const created = await fetch(`${origin}/api/chats`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "Desktop smoke chat", mode: "conversation", characterIds: [] }),
  });
  assert.ok(created.ok, `creating a chat answered ${created.status}: ${await created.clone().text()}`);
  const { id } = /** @type {{ id: string }} */ (await created.json());
  // At once: the store writes a change 750 ms after it, so the save is still pending when the quit starts.
  await closeWindow();
  console.log("[smoke] Closed the window right after creating a chat; the app and its server exited cleanly.");

  await launch();
  const reread = await fetch(`${origin}/api/chats/${id}`, { headers });
  assert.equal(reread.status, 200, "the chat made before the quit is still there after a new start");
  assert.equal(/** @type {{ name?: string }} */ (await reread.json()).name, "Desktop smoke chat");
  console.log("[smoke] After a new start the chat was still there.");

  // A restart onto a PORT that cannot be used: the app says so and quits instead of staying open without a server.
  writeFileSync(envFile, "PORT=65536\n");
  await restartInApp();
  const code = await Promise.race([exited, sleep(20_000, "still running")]);
  assert.equal(code, 1, "the app quits with 1 when a restart finds an unusable PORT");
  assert.match(output, /PORT 65536 do not make a valid address/u);
  app = undefined;
  console.log("[smoke] A restart onto an unusable PORT was reported and the app quit. Desktop smoke passed.");
} catch (error) {
  process.exitCode = 1;
  console.error(error);
  console.error(`[smoke] The app's output:\n${output}`);
} finally {
  if (app) {
    const closing = app.close().catch(() => undefined);
    if ((await Promise.race([closing, sleep(20_000, "still running")])) === "still running")
      app.process().kill("SIGKILL");
  }
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  // Playwright's connection can keep this process alive after a failure.
  process.exit();
}
