// @ts-check
// The desktop app's main process (Electron). It starts the checkout's built server (packages/server/dist) as its
// child on Electron's own Node, shows the built client in one window once the server is ready, and on quit stops the
// server through its graceful shutdown so pending saves are written. The server keeps the checkout's own settings:
// the same .env, data folder, HOST, PORT and TLS files that `pnpm start` uses.
//
// Flags: --devtools opens the DevTools; --hidden never shows the window (the smoke test).
import { app, BrowserWindow, dialog, shell } from "electron";
import { fork } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer, isIP } from "node:net";
import { join, resolve } from "node:path";
import { readLauncherEnvValue } from "../scripts/read-launcher-env.mjs";
import {
  chooseServerHeapMb,
  exitCode,
  hasExplicitHeapFlag,
  outOfMemoryRestarts,
  RESTART_EXIT_CODE,
  STOP_TIMEOUT_MS,
  supervisedServerEnv,
} from "../scripts/server-supervisor.mjs";

const root = join(import.meta.dirname, "..");
const serverEntry = join(root, "packages/server/dist/index.js");
const clientEntry = join(root, "packages/client/dist/index.html");
const devTools = process.argv.includes("--devtools");
const hidden = process.argv.includes("--hidden");

const envFile = resolve(root, process.env.MARINARA_ENV_FILE?.trim() || ".env");

/**
 * The server's address and certificate, read before each start of the server: an in-app restart applies a changed
 * HOST, PORT or TLS setting. The environment comes first, then the .env file the server loads (MARINARA_ENV_FILE, or
 * the checkout's .env), as in packages/server/src/platform/env.ts.
 */
function readConnection() {
  let envText = "";
  try {
    envText = readFileSync(envFile, "utf8");
  } catch {
    // No .env yet: the server creates it.
  }
  /** @param {string} key */
  const setting = (key) => (process.env[key] ?? readLauncherEnvValue(envText, key) ?? "").trim();
  const host = setting("HOST") || "127.0.0.1";
  const parsedPort = Number.parseInt(setting("PORT"), 10);
  const port = Number.isFinite(parsedPort) ? parsedPort : 7860;
  const tlsCertFile = setting("SSL_CERT") && setting("SSL_KEY") ? resolve(root, setting("SSL_CERT")) : null;
  // The certificate the window trusts on this address (certificate-error below).
  let certificate = "";
  try {
    if (tlsCertFile) {
      certificate =
        /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/u
          .exec(readFileSync(tlsCertFile, "utf8"))?.[0]
          .replace(/\s+/gu, "") ?? "";
    }
  } catch {
    // The server reports a missing certificate file itself.
  }
  // A server on every address (0.0.0.0, ::) is reached on loopback, as the launchers open it.
  const windowHost = ["0.0.0.0", "::"].includes(host) ? "127.0.0.1" : isIP(host) === 6 ? `[${host}]` : host;
  const address = `${tlsCertFile ? "https" : "http"}://${windowHost}:${port}`;
  if (!URL.canParse(address)) throw new Error(`HOST ${host} and PORT ${port} do not make a valid address.`);
  return { host, port, certificate, origin: new URL(address).origin };
}
/** @type {ReturnType<typeof readConnection>} */
let connection;

/** Reads the address settings; when the app cannot use them, it says so and quits. */
function loadConnection() {
  try {
    connection = readConnection();
    return true;
  } catch (error) {
    fail(`${error instanceof Error ? error.message : error} Change HOST or PORT in ${envFile} or the environment.`);
    return false;
  }
}

/** Asks the server to stop the way SIGTERM does (packages/server/src/platform/shutdown-signals.ts, onStopMessage). */
const STOP_MESSAGE = { type: "marinara:stop" };
/** @type {BrowserWindow | null} */
let window = null;
/** The server address the window shows. */
let windowOrigin = "";
/** @type {import("node:child_process").ChildProcess | null} */
let server = null;
let quitting = false;

/** Explains why the app cannot go on, then quits. The smoke test (--hidden) gets the text without a dialog. */
function fail(/** @type {string} */ message) {
  process.stderr.write(`\n  [ERROR] ${message}\n\n`);
  if (!hidden) dialog.showErrorBox("Marinara Engine could not start", message);
  app.exit(1);
}

/** Pages the window does not show (other sites, new windows) open in the system browser. */
function openOutside(/** @type {string} */ url) {
  if (/^https?:/u.test(url)) void shell.openExternal(url);
}

function showWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 360,
    minHeight: 560,
    title: "Marinara Engine",
    backgroundColor: "#121114",
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools },
  });
  // The app has one window: links that would open another go to the system browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  // The window never leaves the server's origin, by a link or by a redirect.
  /** @param {Electron.Event<Electron.WebContentsWillNavigateEventParams | Electron.WebContentsWillRedirectEventParams>} navigation */
  const stayOnOrigin = (navigation) => {
    if (!navigation.isMainFrame || new URL(navigation.url).origin === windowOrigin) return;
    navigation.preventDefault();
    openOutside(navigation.url);
  };
  window.webContents.on("will-navigate", stayOnOrigin);
  window.webContents.on("will-redirect", stayOnOrigin);
  if (!hidden) window.once("ready-to-show", () => window?.show());
  if (devTools) window.webContents.openDevTools({ mode: "detach" });
  window.on("closed", () => {
    window = null;
  });
  windowOrigin = connection.origin;
  void window.loadURL(windowOrigin);
}

/** Whether the server could listen on its address: anything already there (another Marinara, too) blocks it. */
function portIsFree() {
  return new Promise((done) => {
    const probe = createServer();
    probe.once("error", (/** @type {NodeJS.ErrnoException} */ error) => done(error.code !== "EADDRINUSE"));
    probe.listen({ host: connection.host, port: connection.port }, () => probe.close(() => done(true)));
  });
}

/** Runs the server like scripts/run-server.mjs does: the same heap size, in-app restarts and out-of-memory restarts. */
async function superviseServer() {
  const explicitHeapFlag = hasExplicitHeapFlag();
  const heapMb = chooseServerHeapMb(envFile, explicitHeapFlag);
  const restartAfterOutOfMemory = outOfMemoryRestarts(heapMb, explicitHeapFlag);
  let ready = false;
  let lastCode = 0;
  while (true) {
    const startedAt = Date.now();
    if (!loadConnection()) return;
    // ponytail: fork with ELECTRON_RUN_AS_NODE, not utilityProcess, because the server speaks Node's IPC (its ready
    // message, the stop message) and starts process.execPath for its own Node helpers. A packaged app must keep
    // Electron's RunAsNode fuse on, or move this to utilityProcess with a parentPort bridge.
    const child = fork(serverEntry, [], {
      cwd: root,
      execPath: process.execPath,
      execArgv: heapMb ? [`--max-old-space-size=${heapMb}`] : [],
      env: { ...supervisedServerEnv(), ELECTRON_RUN_AS_NODE: "1" },
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    server = child;
    child.on("message", (/** @type {{ type?: unknown } | null} */ message) => {
      if (message?.type !== "marinara:ready") return;
      // A quit during startup can reach the server before it listens for the stop message: ask again.
      if (quitting) return void child.send(STOP_MESSAGE);
      if (!ready) showWindow();
      // A restart onto another address (a changed HOST, PORT or TLS setting) moves the window there.
      else if (connection.origin !== windowOrigin) {
        windowOrigin = connection.origin;
        void window?.loadURL(windowOrigin);
      }
      // After an in-app restart the page reloads itself; after a crash it needs a reload.
      else if (lastCode !== RESTART_EXIT_CODE) window?.reload();
      ready = true;
    });
    lastCode = await exitCode(child);
    server = null;
    if (quitting) return app.exit(lastCode);
    if (lastCode === RESTART_EXIT_CODE || restartAfterOutOfMemory(lastCode, startedAt)) continue;
    return fail(
      ready
        ? `Marinara Engine's server stopped (exit code ${lastCode}). Its log is in the terminal that started the app.`
        : `Marinara Engine's server stopped before it was ready (exit code ${lastCode}). Its log is in the terminal that started the app.`,
    );
  }
}

/** Quit: ask the server to stop the way SIGTERM does on every system, and kill it only if it overruns the bound. */
function stopServer() {
  quitting = true;
  window?.destroy();
  if (server?.connected) server.send(STOP_MESSAGE);
  else server?.kill("SIGTERM");
  setTimeout(() => server?.kill("SIGKILL"), STOP_TIMEOUT_MS).unref();
}

async function start() {
  if (!existsSync(serverEntry) || !existsSync(clientEntry)) {
    return fail(`Marinara Engine is not built yet. Run "pnpm build" in ${root}, then start the desktop app again.`);
  }
  if (!loadConnection()) return;
  if (!(await portIsFree())) {
    return fail(
      `Port ${connection.port} on ${connection.host} is already in use, so Marinara Engine's server cannot start. ` +
        `If Marinara Engine is already running (pnpm start, a launcher or another copy), close it first, or set PORT ` +
        `to another value in ${envFile}.`,
    );
  }
  void superviseServer();
}

if (!app.requestSingleInstanceLock()) {
  // Another copy is open: it comes to the front instead (second-instance below).
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  // Closing the window quits the app, and quitting stops the server first.
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (event) => {
    if (!server) return;
    event.preventDefault();
    if (!quitting) stopServer();
  });
  // The checkout's own certificate (often self-signed) is trusted for the server's address only.
  app.on("certificate-error", (event, _contents, url, _error, certificate, callback) => {
    const trusted =
      new URL(url).origin === connection.origin && certificate.data.replace(/\s+/gu, "") === connection.certificate;
    if (trusted) event.preventDefault();
    callback(trusted);
  });
  if (hidden) app.dock?.hide();
  void app.whenReady().then(start);
}
