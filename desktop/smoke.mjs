// @ts-check
// The desktop app's smoke test. It starts the shell with a hidden window, a temporary data folder and a free port, and
// goes through the first start on a malformed settings file, the server's sandboxes and pictures, links to other sites,
// a second copy, restarts onto another PORT, the tray and Keep running, hardware acceleration, and an unusable PORT. A
// chat made just before the app quits, is killed or (on Windows) its session ends must be there at the next start.
// README, "Smoke test and checks", says what each step must show. Exits non-zero on any failure.
//
// node smoke.mjs runs the checkout's build (pnpm build first). node smoke.mjs --packaged <executable> runs a packaged
// app (package.mjs) the same way, with its user-data folder in a temporary folder, and also checks what only that app
// has: its native modules (native-modules.mjs), the Claude Code download, the window's secret, the log file, the
// spell-checker, TLS files named by relative paths, and that nothing inside the app's folder was created or changed.
// Put the packaged folder outside the repository, so a path into the checkout fails. The executable can be an AppImage:
// the app then starts through its launcher, and the files are read from a mount of it. Every start must keep Chromium's
// sandbox, which a launcher could turn off with --no-sandbox.
//
// Every start of a packaged app keeps Chromium's own log of its network use (--log-net-log), and the test fails when
// one names an address outside this computer. That log also has what Chromium asks for by itself, such as a dictionary
// for the spell-checker, which session.webRequest does not show. The server is a Node process, so its requests are not
// in there. The app also starts with an empty profile (firstStartIn).
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { _electron as electron } from "playwright-core";
import { clickPastFirstStart } from "../scripts/first-start-terms.mjs";
import { STOP_TIMEOUT_MS } from "../scripts/server-supervisor.mjs";
import { clickPastLanguageScreen, freePort, launchApp, NO_UPDATES, ownFolders, quitApp } from "./smoke-app.mjs";
import { photo } from "./test-pictures.mjs";
import { makeWindowSecret, WINDOW_SECRET_HEADER } from "./window-secret.mjs";

const desktop = import.meta.dirname;
const packagedAt = process.argv.indexOf("--packaged");
const packaged = packagedAt === -1 ? null : resolve(process.argv[packagedAt + 1] ?? "");
/** @type {string} Outside Electron, the electron package exports the path of its binary. */
const electronPath = packaged ?? createRequire(import.meta.url)("electron");
// An AppImage prints where it mounted itself and keeps the mount until it is stopped.
const appImageMount = packaged?.endsWith(".AppImage")
  ? spawn(packaged, ["--appimage-mount"], { stdio: ["ignore", "pipe", "inherit"] })
  : null;
// The packaged app's folder (the .app bundle on macOS, an AppImage's mount) and the resources folder that holds the
// Engine.
const appFolder = appImageMount
  ? String((await once(appImageMount.stdout, "data"))[0]).trim()
  : packaged
    ? process.platform === "darwin"
      ? resolve(packaged, "../../..")
      : dirname(packaged)
    : null;
const root = appFolder
  ? join(appFolder, ...(process.platform === "darwin" ? ["Contents", "Resources"] : ["resources"]))
  : join(desktop, "..");
for (const file of ["packages/server/dist/index.js", "packages/client/dist/index.html"]) {
  if (!existsSync(join(root, file))) {
    process.stderr.write(
      packaged
        ? `Missing ${file} in ${root}. Is ${packaged} a packaged Marinara Engine (node package.mjs)?\n`
        : `Missing ${file}. Build Marinara Engine first: pnpm build (in ${root})\n`,
    );
    appImageMount?.kill();
    process.exit(1);
  }
}

const scratch = mkdtempSync(join(tmpdir(), "marinara-desktop-smoke-"));
const profile = join(scratch, "profile");
let origin = `http://127.0.0.1:${await freePort()}`;
// A packaged app keeps its data and .env in its user-data folder; the checkout's build gets them from the environment.
const dataDir = join(packaged ? profile : scratch, "data");
const envFile = packaged ? join(dataDir, ".env") : join(scratch, ".env");
// A packaged app's log, which becomes server.log.1 at main.mjs's LOG_LIMIT_BYTES.
const logFile = join(dataDir, "logs", "server.log");
const LOG_LIMIT_BYTES = 10 * 1024 * 1024;
// PORT comes from the .env file, not the environment: the in-app restart below changes it.
mkdirSync(dataDir, { recursive: true });
writeFileSync(envFile, `PORT=${new URL(origin).port}\n`);
const own = ownFolders(scratch);
// TLS comes from the .env file only: the packaged run turns it on there.
const {
  PORT: _port,
  DATA_DIR: _dataDir,
  MARINARA_ENV_FILE: _envFile,
  SSL_CERT: _sslCert,
  SSL_KEY: _sslKey,
  ...inherited
} = process.env;
const env = {
  ...inherited,
  ...own.env,
  // A packaged app carries no Claude Code: the computer's own one stays out of the test, so it shows what the app
  // does on a computer without one. On Linux it runs in Italian, a language it carries no Chromium language file for.
  ...(packaged
    ? {
        LOG_LEVEL: "info",
        CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false",
        ...(process.platform === "linux" ? { LANGUAGE: "it", LANG: "it_IT.UTF-8" } : {}),
      }
    : { DATA_DIR: dataDir, MARINARA_ENV_FILE: envFile }),
  HOST: "127.0.0.1",
  AUTO_CREATE_DEFAULT_CONNECTION: "false",
  // The first step of the gate that lets this test add a Personal Extension (runServerExtension).
  ENABLE_EXTERNAL_EXTENSIONS: "true",
  // A notices lookup still waiting on DNS holds the server's exit (#8947).
  MARINARA_NOTICES_ENABLED: "false",
  UPDATES_APPLY_DISABLED: "true",
  ...NO_UPDATES,
};

const appArgs = [...(packaged ? [] : [desktop]), "--hidden", `--user-data-dir=${profile}`];
// Run outside the checkout, so a packaged app that reaches into it fails.
const appCwd = packaged ? scratch : desktop;
// The shell's own settings (main.mjs): Keep running, hardware acceleration, and whether its notice was shown.
const settingsFile = join(profile, "desktop-settings.json");
const readSettings = () => JSON.parse(readFileSync(settingsFile, "utf8"));

/**
 * Every file and folder below a folder, with each file's size and modification time, to tell whether anything inside
 * it changed. Links are not followed.
 * @param {string} folder
 * @param {Map<string, string>} [entries]
 */
function snapshot(folder, entries = new Map()) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) snapshot(path, entries.set(path, "folder"));
    else {
      const stat = lstatSync(path);
      entries.set(path, `${stat.size} ${stat.mtimeMs}`);
    }
  }
  return entries;
}
const appFolderBefore = appFolder ? snapshot(appFolder) : null;

/** @type {{ start: string, file: string }[]} Chromium's network log of each start of the packaged app. */
const netLogs = [];

/** The switch that gives a start a network log of its own. @param {string} start What the start is called. */
function keepNetLog(start) {
  const file = join(scratch, `net-log-${netLogs.length + 1}.json`);
  netLogs.push({ start, file });
  return `--log-net-log=${file}`;
}

/**
 * The addresses in a network log, one JSON event to a line. The first two lines hold what its numbers mean, and the last
 * one of an app that was killed can be half a line. An event names an address as a URL (what was asked for) or as a host
 * (what was looked up). Left out is the socket Chromium opens towards a public address to learn whether the computer has
 * IPv6 (UDP_CONNECT): nothing is sent through it.
 * @param {string} file
 */
function addressesIn(file) {
  /** @type {Set<string>} */
  const addresses = new Set();
  for (const line of readFileSync(file, "utf8").split("\n").slice(2)) {
    if (!line.startsWith("{")) continue;
    let params;
    try {
      ({ params } = JSON.parse(line.replace(/,$/u, "")));
    } catch {
      continue;
    }
    if (params?.url) addresses.add(params.url);
    if (params?.host) addresses.add(params.host.includes("://") ? params.host : `//${params.host}`);
  }
  return [...addresses];
}

/**
 * Windows lets programs look for a proxy ("Automatically detect settings", which is on by default), and Chromium then
 * looks for a computer named wpad in the local network, whatever the app does.
 */
const expectedHosts = process.platform === "win32" ? ["wpad"] : [];

/** Whether an address is outside this computer and not an expected one. @param {string} address */
function outside(address) {
  const { hostname } = new URL(address, "http://127.0.0.1");
  return !["", "127.0.0.1", "localhost", "[::1]", ...expectedHosts].includes(hostname);
}

/** No start may have asked for anything outside this computer. Prints every host that one did. */
function asksNobodyOutside() {
  /** @type {string[]} */
  const unexpected = [];
  for (const { start, file } of netLogs) {
    const addresses = addressesIn(file);
    assert.ok(
      addresses.some((address) => address.startsWith("http://127.0.0.1:")),
      `the network log of ${start} has the page's requests to the server`,
    );
    const asked = addresses.filter(outside);
    console.log(
      `[smoke] Network log of ${start}: ${addresses.length} addresses, ` +
        `${asked.length === 0 ? "none" : asked.length} outside this computer.${asked.map((address) => `\n    ${address}`).join("")}`,
    );
    unexpected.push(...asked.map((address) => `${start}: ${address}`));
  }
  assert.deepEqual(unexpected, [], "Chromium asked for nothing outside this computer");
}

/** @type {import("playwright-core").ElectronApplication | undefined} */
let app;
/** The app's output (its server's log too), shown when a step fails. */
let output = "";
/** @type {number | undefined} A server whose app was killed and that has not stopped yet: the test ends it. */
let leftoverServer;
/** @type {Promise<number | null>} */
let exited = Promise.resolve(null);

/** Starts the app and waits until its window shows the rendered client; returns the window's page. */
async function launch() {
  output = "";
  app = await electron.launch({
    executablePath: electronPath,
    args: packaged ? [...appArgs, keepNetLog(`start ${netLogs.length + 1}`)] : appArgs,
    cwd: appCwd,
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
  await clientRendered(page);
  assert.equal(
    await app.evaluate(({ app: shell }) => shell.commandLine.hasSwitch("no-sandbox")),
    false,
    "the window runs in Chromium's sandbox (the app did not start with --no-sandbox)",
  );
  return page;
}

/**
 * Waits until a window shows the rendered client from the server's address.
 * @param {import("playwright-core").Page} page
 */
async function clientRendered(page) {
  assert.equal(new URL(page.url()).origin, origin, "the window shows the server's own address");
  // A hidden window gets no animation frames, so poll on a timer.
  await page.waitForFunction(() => (document.getElementById("root")?.childElementCount ?? 0) > 0, null, {
    polling: 250,
    timeout: 120_000,
  });
}

/**
 * Waits until the app has exited with the expected code.
 * @param {number} expected
 * @param {string} message
 */
async function appExits(expected, message) {
  const code = await Promise.race([exited, sleep(20_000, "still running")]);
  assert.equal(code, expected, message);
  app = undefined;
}

/** Closes the window the way a person does, and waits until the app and its server have exited. */
async function closeWindow() {
  await app?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => undefined);
  await appExits(0, "the app exits with 0 once its server has shut down gracefully");
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
}

/**
 * Clicks an item of the tray's menu the way a person does (Electron flips a checkbox before its handler runs), and
 * returns whether the item is checked in the menu the app then shows. The menu comes from main.mjs's export, which
 * only code running in the app's own process can import; the window cannot.
 * @param {string} id
 * @param {{ click?: boolean }} [options] click: false only reads the item.
 */
async function trayItem(id, { click = true } = {}) {
  return app?.evaluate(({ app: shell }, [itemId, press]) => {
    const main = process.getBuiltinModule("node:path").join(shell.getAppPath(), "main.mjs");
    // The module's live exports: a click can set a new menu.
    const exports = process.getBuiltinModule("node:module").createRequire(main)(main);
    if (press) exports.trayMenu.getMenuItemById(itemId).click();
    return exports.trayMenu.getMenuItemById(itemId).checked;
  }, /** @type {[string, boolean]} */ ([id, click]));
}

/**
 * Records what the app would show instead of showing it: the tray icon's notification (Windows), a system
 * notification and a message box, which answers with globalThis.answer (0 is its first button).
 */
async function catchNotices() {
  await app?.evaluate(({ dialog, Notification, Tray }) => {
    /** @type {string[]} */
    const shown = [];
    /** @type {any} */ (globalThis).shown = shown;
    Tray.prototype.displayBalloon = function (/** @type {{ title: string }} */ options) {
      shown.push(options.title);
    };
    Notification.prototype.show = function () {
      shown.push(this.title);
    };
    /** @type {any} */ (dialog).showMessageBox = async (/** @type {any[]} */ ...args) => {
      shown.push(args.at(-1).message);
      return { response: /** @type {any} */ (globalThis).answer ?? 1, checkboxChecked: false };
    };
  });
}
const shown = async () => /** @type {string[]} */ (await app?.evaluate(() => /** @type {any} */ (globalThis).shown));

/** What the row of Reduce motion and effects says after the app turned the setting on. */
const TURNED_ON_BY_APP = "Turned on because Hardware acceleration is off.";

/**
 * Reduce motion and effects as Settings shows it once the page has the server's settings: whether it is on and what its
 * row says below its name. The page's calm look must agree with it, and it must be told whether the app runs with
 * hardware acceleration by a value it cannot change. With press, the switch is pressed first. The server must keep the
 * setting as the page shows it, and who set it.
 * @param {import("playwright-core").Page} page
 * @param {{ accelerated: boolean, press?: boolean }} options
 */
async function reducedEffects(page, { accelerated, press = false }) {
  const row = await page.evaluate(async (pressIt) => {
    /** @type {<T>(look: () => T, what: string, timeout?: number) => Promise<NonNullable<T>>} */
    const until = async (look, what, timeout = 30_000) => {
      for (const end = Date.now() + timeout; Date.now() < end;) {
        const found = look();
        if (found) return found;
        await new Promise((done) => setTimeout(done, 50));
      }
      throw new Error(what);
    };
    // Settings keeps a tab it does not show in the page, hidden and out of date.
    const visible = (/** @type {string} */ selector) => {
      const found = /** @type {HTMLElement | null} */ (document.querySelector(selector));
      return found?.checkVisibility() ? found : null;
    };
    const element = (/** @type {string} */ selector, timeout = 30_000) =>
      until(() => visible(selector), `${selector} is not there`, timeout);
    // The page asked for its settings as it rendered, before this request, and changes the setting once it has them.
    await (await fetch("/api/app-settings/ui")).text();
    await new Promise((done) => setTimeout(done, 1_000));
    const selector = "#settings-control-reduce-ambient-effects";
    if (!visible(selector)) {
      // A page that opened with Settings open shows it a moment later.
      const tab = await element("#settings-tab-appearance", 3_000).catch(async () => {
        (await element('[data-tour="panel-settings"]')).click();
        return element("#settings-tab-appearance");
      });
      tab.click();
      (await element("#settings-topic-app-style")).click();
    }
    const [setting, control] = [await element(selector), await element(`${selector} [role="switch"]`)];
    const isOn = () => control.getAttribute("aria-checked") === "true";
    if (pressIt) {
      const before = isOn();
      control.click();
      await until(() => isOn() !== before, "the switch did not change");
    }
    const system = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const calm = () => document.documentElement.dataset.marinaraReducedEffects === "true";
    await until(() => calm() === (isOn() || system), "the page's look does not follow the setting");
    const { value, writable, configurable } =
      Object.getOwnPropertyDescriptor(window, "marinaraHardwareAcceleration") ?? {};
    const note = [...setting.querySelectorAll("label")].slice(1).map((label) => label.textContent);
    return { told: { value, writable, configurable }, on: isOn(), note: note.join("\n") };
  }, press);
  assert.deepEqual(row.told, { value: accelerated, writable: false, configurable: false }, "what the page is told");
  const expected = { on: row.on, setBy: accelerated ? null : row.note ? "app" : "person" };
  // The client saves a change after a second.
  let saved;
  for (let waited = 0; !isDeepStrictEqual(saved, expected) && waited < 10_000; waited += 250) {
    await sleep(250);
    const { value } = await api("/app-settings/ui");
    const settings = value ? JSON.parse(value) : {};
    saved = { on: settings.reduceAmbientEffects, setBy: settings.reduceAmbientEffectsSetBy };
  }
  assert.deepEqual(saved, expected, "the server keeps the setting as the page shows it, and who set it");
  return { on: row.on, note: row.note };
}

/**
 * App icon in Settings, in the section that reducedEffects leaves open. A page may name an icon only after a click, and the
 * app takes none that it does not have; one that it has shows at once and at the next start, and the first one comes back.
 * @param {import("playwright-core").Page} page
 * @returns {Promise<import("playwright-core").Page>} The window after that new start.
 */
async function appIcon(page) {
  /** The icon that the app says it has, and the one in its settings file. @param {import("playwright-core").Page} of */
  const icon = async (of) => [
    await of.evaluate(() => /** @type {any} */ (globalThis).marinaraAppIcon.current()),
    readSettings().icon,
  ];
  /** Playwright's evaluate counts as a click. @param {import("playwright-core").Page} on @param {string} name */
  const ask = async (on, name, wait = 0) => {
    await on.evaluate(
      ([wanted, ms]) => {
        const choose = () => /** @type {any} */ (globalThis).marinaraAppIcon.choose(wanted);
        if (ms) setTimeout(choose, Number(ms));
        else choose();
      },
      [name, wait],
    );
    await sleep(wait + 1_000);
  };
  assert.deepEqual(await icon(page), ["Default", undefined]);
  const icons = await page.evaluate(() =>
    Array.from(document.querySelectorAll("#settings-control-app-icon input"), (radio) => radio.getAttribute("value")),
  );
  assert.equal(icons.length, 7, `Settings shows the default icon and six others: ${icons}`);
  // Chromium lets a click count for five seconds.
  await ask(page, "MariPesto", 6_000);
  assert.deepEqual(await icon(page), ["Default", undefined], "a page cannot choose without a click");
  await ask(page, "../icon");
  assert.deepEqual(await icon(page), ["Default", undefined], "the app takes no icon that it does not have");

  // What the system hears: the Dock a file, or null for the app's own icon, and the window and the tray a picture.
  await app?.evaluate(({ app: shell, BrowserWindow, Tray }) => {
    /** @type {unknown[]} */
    const heard = [];
    /** @type {any} */ (globalThis).heard = heard;
    if (shell.dock) shell.dock.setIcon = (file) => void heard.push(file);
    /** @param {string | import("electron").NativeImage} picture */
    BrowserWindow.prototype.setIcon = (picture) => void heard.push(typeof picture === "string" || picture.getSize());
    Tray.prototype.setImage = () => void heard.push("tray");
  });
  await page.evaluate(() => {
    const pesto = document.querySelector('#settings-control-app-icon input[value="MariPesto"]');
    /** @type {HTMLInputElement} */ (pesto).click();
  });
  await sleep(1_000);
  assert.deepEqual(await icon(page), ["MariPesto", "MariPesto"], "the icon chosen in Settings is saved");
  assert.equal(
    await page.evaluate(() =>
      document.querySelector("#settings-control-app-icon input:checked")?.getAttribute("value"),
    ),
    "MariPesto",
    "Settings marks the icon that the app has",
  );
  const heard = await app?.evaluate(() => /** @type {any} */ (globalThis).heard);
  if (process.platform === "darwin") assert.match(String(heard), /choices-mac\/MariPesto\.png$/u);
  else assert.deepEqual(heard, [{ width: 256, height: 256 }, "tray"], "the window and the tray show it at once");

  await closeWindow();
  const again = await launch();
  await again.waitForFunction(() => /** @type {any} */ (globalThis).marinaraAppIcon.current(), null, { polling: 250 });
  assert.deepEqual(await icon(again), ["MariPesto", "MariPesto"], "the next start has it");
  await ask(again, "Default");
  assert.deepEqual(await icon(again), ["Default", undefined], "the default icon is back");
  console.log(
    "[smoke] An icon chosen in Settings showed at once and after a new start, and the default one came back.",
  );
  return again;
}

/** Closes the window the way a person does while Keep running is on, and waits until it is gone. */
async function closeWindowToTray() {
  await app?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  let left = Infinity;
  for (let waited = 0; left > 0 && waited < 15_000; waited += 250) {
    await sleep(250);
    left = /** @type {number} */ (await app?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length));
  }
  assert.equal(left, 0, "the window is gone");
}

async function serverAnswers() {
  let status = 0;
  for (let waited = 0; status !== 200 && waited < 60_000; waited += 250) {
    status = await fetch(`${origin}/api/health`).then(
      (response) => response.status,
      () => 0,
    );
    if (status !== 200) await sleep(250);
  }
  assert.equal(status, 200, `the server answers on ${origin}`);
}

/**
 * Creates a chat and returns its id. Right after it the store still holds the save in its 750 ms debounce.
 * @param {string} name
 */
async function createChat(name) {
  const { id } = await api("/chats", "POST", { name, mode: "conversation", characterIds: [] });
  return /** @type {string} */ (id);
}

/**
 * Checks that a chat saved before the last quit is there after a new start.
 * @param {string} id
 * @param {string} name
 */
async function chatIsThere(id, name) {
  const reread = await fetch(`${origin}/api/chats/${id}`, { headers });
  assert.equal(reread.status, 200, `the chat "${name}" made before the quit is still there after a new start`);
  assert.equal(/** @type {{ name?: string }} */ (await reread.json()).name, name);
}

/** Whether a process is still running. A process that has exited answers ESRCH, one of another user's EPERM. */
function running(/** @type {number} */ pid) {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === "EPERM";
  }
}

/** The server's process id, from the lease it holds on its store (packages/server/src/platform/writer-lease.ts). */
const serverProcess = () =>
  /** @type {number} */ (JSON.parse(readFileSync(join(dataDir, "storage", ".writer-lease", "owner.json"), "utf8")).pid);

/** Quits the app, and kills it when it is still running 20 seconds later. */
async function endApp() {
  if (!app) return;
  const child = app.process();
  const closing = app.close().catch(() => undefined);
  if ((await Promise.race([closing, sleep(20_000, "still running")])) !== "still running") return;
  // On Windows the process Playwright started is the shell around the app. Killing that one alone leaves the app, its
  // helpers and its server running, and keeps Playwright from ending them at its exit.
  if (process.platform === "win32")
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "inherit" });
  else child.kill("SIGKILL");
}

/**
 * Windows only. An app whose main process hangs can only be killed (endApp). Playwright starts the app through a shell
 * there, and the shell, the app, its helpers and its server must all be gone after that: with the app only hung, its
 * server has no reason to stop by itself.
 */
async function killHungApp() {
  origin = `http://127.0.0.1:${await freePort()}`;
  writeFileSync(envFile, `PORT=${new URL(origin).port}\n`);
  await launch();
  const hung = /** @type {import("playwright-core").ElectronApplication} */ (app);
  const helpers = await hung.evaluate(({ app: shell }) => shell.getAppMetrics().map(({ pid }) => pid));
  const tree = [/** @type {number} */ (hung.process().pid), ...helpers, serverProcess()];
  hung
    .evaluate(() => {
      for (;;);
    })
    .catch(() => undefined);
  await endApp();
  for (let waited = 0; tree.some(running) && waited < 5_000; waited += 100) await sleep(100);
  const left = tree.filter(running);
  if (left.length > 0) spawnSync("taskkill", ["/F", ...left.flatMap((pid) => ["/PID", String(pid)])]);
  assert.deepEqual(left, [], `none of the hung app's processes (${tree}) outlives the kill`);
  app = undefined;
  console.log(`[smoke] An app that hung was killed with everything it had started (${tree.length} processes).`);
}

/**
 * Kills the app's main process outright, as a crash, a force quit or the task manager does, right after a chat is made
 * while its save is still pending. Only that process ends: on Windows too, process.kill() ends the process and not its
 * tree. Its process id comes from the app itself: on Windows Playwright starts the app through a shell, so
 * app.process() is that shell there, and an AppImage's is its launcher. The server must notice that its app is gone and
 * stop the way Quit stops it, within Quit's bound: its process gone, its writer lease released and the port free.
 * @param {string} name
 * @returns {Promise<string>} the chat's id
 */
async function killApp(name) {
  const lease = join(dataDir, "storage", ".writer-lease");
  const serverPid = serverProcess();
  const mainPid = await /** @type {import("playwright-core").ElectronApplication} */ (app).evaluate(() => process.pid);
  const chat = await createChat(name);
  const killedAt = Date.now();
  process.kill(mainPid, "SIGKILL");
  while (running(mainPid) && Date.now() - killedAt < STOP_TIMEOUT_MS) await sleep(50);
  assert.equal(running(mainPid), false, "the app's main process was killed");
  app = undefined;
  leftoverServer = serverPid;
  while (running(serverPid) && Date.now() - killedAt < STOP_TIMEOUT_MS) await sleep(100);
  if (running(serverPid)) {
    // Tells a server that never noticed (still answering) from one stuck while stopping or at its exit.
    const health = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(5_000) }).then(
      (response) => `answers ${response.status}`,
      () => "does not answer",
    );
    const leaseState = existsSync(lease) ? "holds its writer lease" : "released its writer lease";
    assert.fail(`the server stopped within ${STOP_TIMEOUT_MS / 1000} s of its app's end (it ${health}, ${leaseState})`);
  }
  console.log(`[smoke] The server stopped ${Date.now() - killedAt} ms after its app was killed.`);
  leftoverServer = undefined;
  assert.equal(existsSync(lease), false, "the server shut down gracefully: it released its writer lease");
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
  return chat;
}

const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };

/**
 * Restarts the server the way Settings → Advanced does, from the window's page, which also reaches a server on TLS
 * with a certificate only the window trusts.
 * @param {import("playwright-core").Page} page
 */
async function restartInApp(page) {
  const restart = await page.evaluate(async (requestHeaders) => {
    const response = await fetch("/api/admin/restart", {
      method: "POST",
      headers: requestHeaders,
      body: JSON.stringify({ confirm: true }),
    });
    return { status: response.status, text: await response.text() };
  }, headers);
  assert.equal(restart.status, 202, `the in-app restart answered ${restart.status}: ${restart.text}`);
}

/**
 * Sends one request to the server's API and returns its JSON answer, failing on an error status.
 * @param {string} path
 * @param {string} [method]
 * @param {unknown} [body]
 * @returns {Promise<any>}
 */
async function api(path, method = "GET", body = undefined) {
  const response = await fetch(`${origin}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  assert.ok(response.ok, `${method} ${path} answered ${response.status}: ${await response.clone().text()}`);
  return response.json();
}

/**
 * Signing in to Claude belongs to the app's own window. The packaged app adds its secret to the window's requests to
 * its server, over HTTP and as a WebSocket, and to none that go to another address, and the server offers the sign-in
 * to those alone: the same requests from this test, another program on the computer, are refused without the secret
 * and with another one (`wrong`). The checkout's build adds nothing and offers no sign-in. Nothing here starts a
 * sign-in, which would open a browser. Returns the secret.
 * @param {import("playwright-core").Page} page
 * @param {string} [wrong]
 */
async function onlyTheWindowSignsIn(page, wrong = makeWindowSecret()) {
  /** @type {import("node:http").IncomingHttpHeaders[]} */
  const elsewhereGot = [];
  const elsewhere = createServer((request, response) => {
    elsewhereGot.push(request.headers);
    response.end();
  });
  elsewhere.listen(0, "127.0.0.1");
  await once(elsewhere, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (elsewhere.address());
  // What leaves the window, as Chromium sends it.
  await app?.evaluate(({ session }) => {
    /** @type {{ url: string, headers: Record<string, string> }[]} */
    const sent = [];
    /** @type {any} */ (globalThis).sentByWindow = sent;
    session.defaultSession.webRequest.onSendHeaders(({ url, requestHeaders }) => {
      sent.push({ url, headers: requestHeaders });
    });
  });
  const socket = `${origin.replace(/^http/u, "ws")}/smoke-socket`;
  const window = await page.evaluate(
    async ([requestHeaders, socketUrl, otherUrl]) => {
      const status = await (await fetch("/api/connections/claude-code")).json();
      const cancel = await fetch("/api/connections/claude-code/sign-in/cancel", {
        method: "POST",
        headers: requestHeaders,
        body: "{}",
      });
      await new Promise((done) => {
        const opened = new WebSocket(socketUrl);
        opened.onclose = opened.onopen = done;
      });
      await fetch(otherUrl, { mode: "no-cors" });
      return { signIn: "signIn" in status, cancel: cancel.status };
    },
    /** @type {[Record<string, string>, string, string]} */ ([headers, socket, `http://127.0.0.1:${port}/`]),
  );
  elsewhere.close();
  const sent = /** @type {{ url: string, headers: Record<string, string> }[]} */ (
    await app?.evaluate(({ session }) => {
      session.defaultSession.webRequest.onSendHeaders(null);
      return /** @type {any} */ (globalThis).sentByWindow;
    })
  );
  const secretTo = (/** @type {string} */ url) => {
    const request = sent.find((one) => one.url === url);
    assert.ok(request, `the window asked for ${url}: ${sent.map((one) => one.url)}`);
    return request.headers[WINDOW_SECRET_HEADER];
  };
  const status = "/connections/claude-code";
  const secret = secretTo(`${origin}/api${status}`);
  assert.equal(elsewhereGot.length, 1, "the window's request to another address arrived");
  assert.ok(!(WINDOW_SECRET_HEADER in (elsewhereGot[0] ?? {})), "another address gets no secret");
  assert.equal(secretTo(socket), secret, "a WebSocket to the server carries what other requests to it do");
  if (packaged) {
    assert.match(secret ?? "", /^[\w-]{43}$/u, "the window sends the server a secret of 32 bytes");
    assert.deepEqual(window, { signIn: true, cancel: 200 }, "the window may start and cancel a sign-in");
  } else {
    assert.equal(secret, undefined, "the checkout's build sends no secret");
    assert.deepEqual(window, { signIn: false, cancel: 403 }, "the checkout's build offers no sign-in");
  }
  /** @type {Record<string, string>[]} */
  const fromOutside = [headers, { ...headers, [WINDOW_SECRET_HEADER]: wrong }];
  for (const asked of fromOutside) {
    const answer = await (await fetch(`${origin}/api${status}`, { headers: asked })).json();
    assert.ok(!("signIn" in answer), "another program is offered no sign-in");
    for (const path of ["/sign-in", "/sign-in/cancel"]) {
      const refused = await fetch(`${origin}/api${status}${path}`, { method: "POST", headers: asked, body: "{}" });
      assert.equal(refused.status, 403, `another program's POST ${path} is refused`);
    }
  }
  console.log(
    `[smoke] ${packaged ? "The window's requests to its server carry its secret and may sign in to Claude" : "The checkout's window sends no secret and is offered no Claude sign-in"}; ` +
      "another program's are refused.",
  );
  return secret;
}

const EXTENSION_NAME = "Desktop smoke extension";
// It asks the server for a value through its storage, then logs it with what it found about the process it runs in.
const EXTENSION_SOURCE = `
  const host = globalThis.constructor.constructor("return process")();
  const saved = await marinara.storage.patch({ asked: 6 * 7 });
  let envReadable = true;
  try { host.getBuiltinModule("node:fs").readFileSync(${JSON.stringify(envFile)}); } catch { envReadable = false; }
  marinara.log.warn("desktop smoke answer", {
    answer: saved.asked,
    electron: typeof host.versions.electron,
    permissionModel: typeof host.permission?.has,
    envReadable,
  });
`;

/**
 * Adds and approves a server-side Personal Extension, the way a person does after turning on External extensions,
 * and waits for its answer in the server console (Settings → Advanced). It must run on the app's own Node in its OS
 * sandbox: Electron's Node, Node's permission model on, and the .env out of reach. Windows has no sandbox for them.
 */
async function runServerExtension() {
  const policy = await api("/personal-extensions/policy");
  if (process.platform === "win32") {
    assert.equal(policy.serverSandboxAvailable, false, "Windows has no sandbox for server-side extensions");
    console.log("[smoke] Skipped the server-side Personal Extension: Windows has no sandbox for them.");
    return;
  }
  assert.ok(policy.serverSandboxAvailable, `the extension sandbox is unavailable: ${policy.serverSandboxReason}`);
  await api("/personal-extensions/policy/external", "PATCH", { enabled: true });
  const draft = await api("/personal-extensions", "POST", {
    name: EXTENSION_NAME,
    runtime: "server",
    serverJs: EXTENSION_SOURCE,
  });
  const approved = await api(`/personal-extensions/${draft.id}/approve`, "POST", {
    contentHash: draft.contentHash,
    acknowledgeSandboxedCode: true,
  });
  assert.equal(approved.serverStatus, "running", `the extension did not start: ${approved.serverError}`);
  let answer;
  for (let waited = 0; answer === undefined && waited < 15_000; waited += 250) {
    const { entries } = await api("/admin/logs");
    answer = entries.find((/** @type {any} */ entry) => entry.fields?.extensionName === EXTENSION_NAME)?.fields.args[1];
    if (answer === undefined) await sleep(250);
  }
  assert.deepEqual(
    answer,
    { answer: 42, electron: "string", permissionModel: "function", envReadable: false },
    "the extension ran on Electron's Node in its sandbox and answered",
  );
  console.log("[smoke] A server-side Personal Extension ran in its sandbox on the app's Node and answered.");
}

// What a script tries in one of Professor Mari's sandboxes, and which Node it runs on. Electron's own bindings
// (_linkedBinding), which open addresses and programs, are not covered by Node's permission flags.
const SANDBOX_ATTEMPTS = `
  const attempt = async (run) => {
    try { return (await run())?.error?.code ?? "done"; } catch (error) {
      return error.cause?.code ?? error.code ?? "refused";
    }
  };
  const host = (name) => process.getBuiltinModule(name);
  const tried = {
    electron: process.versions.electron,
    process: await attempt(() => host("node:child_process").spawnSync(process.execPath, ["--version"])),
    addon: await attempt(() => process.dlopen({ exports: {} }, "addon.node")),
    bindings: await attempt(() => process._linkedBinding("electron_common_shell")),
    write: await attempt(() => host("node:fs").writeFileSync(process.env.TMPDIR + "/written", "x")),
    env: await attempt(() => host("node:fs").readFileSync(${JSON.stringify(envFile)})),
    network: await attempt(() => fetch("http://127.0.0.1:${new URL(origin).port}/api/health")),
  };
`;

/**
 * Professor Mari's two sandboxes, which are on in a checkout and off in the installed app. A `mari db transform` must
 * run its script on the app's own Node, with Node's permission flags on. Her shell must have a `node` on a computer
 * without one: the command keeps only the last folder of her PATH, which is the app's. Her shell runs what a model
 * answers, so a stand-in for a model sends the command. Windows has no sandbox for either.
 */
async function runMariSandboxes() {
  if (process.platform === "win32") {
    console.log("[smoke] Skipped Professor Mari's sandboxes: Windows has none.");
    return;
  }
  const electronVersion = await app?.evaluate(() => process.versions.electron);
  // Both are there outside the sandbox. Seatbelt refuses them; under Bubblewrap the file is not mounted and the network
  // is an empty one.
  readFileSync(envFile);
  await api("/health");
  const closed =
    process.platform === "darwin" ? { env: "EPERM", network: "EPERM" } : { env: "ENOENT", network: "ECONNREFUSED" };
  const { id } = await api("/characters", "POST", { data: { name: "Desktop smoke character" } });
  const folder = join(scratch, "mari");
  mkdirSync(folder);
  const answer = `row.id === ${JSON.stringify(id)} ? { update: { comment: JSON.stringify(tried) } } : undefined`;
  writeFileSync(join(folder, "transform.mjs"), `${SANDBOX_ATTEMPTS}\nexport default (row) => (${answer});\n`);
  const transform = await api("/professor-mari/workspace/db/command", "POST", {
    argv: ["db", "transform", "characters", "transform.mjs"],
    cwd: folder,
  });
  assert.equal(transform.ok, true, `the transform ran: ${transform.error}`);
  assert.deepEqual(
    JSON.parse(transform.summary.preview[0].after.comment),
    {
      electron: electronVersion,
      process: "ERR_ACCESS_DENIED",
      addon: "ERR_DLOPEN_DISABLED",
      bindings: "refused",
      write: "ERR_ACCESS_DENIED",
      ...closed,
    },
    "the transform ran on Electron's Node and could do nothing but answer",
  );

  const script = `${SANDBOX_ATTEMPTS}\nconsole.log("TRIED " + JSON.stringify(tried));`;
  const quoted = `'${script.replaceAll("'", "'\\''")}'`;
  const command = `PATH="\${PATH##*:}"; node --input-type=module --eval ${quoted}`;
  let asked = 0;
  const model = createServer((request, response) => {
    request.resume().on("end", () => {
      const turn =
        asked++ === 0
          ? { say: "", commands: [{ name: "bash", arguments: { command, timeout: 30 } }], stop: false }
          : { say: "Done.", commands: [], stop: true };
      const chunk = { choices: [{ index: 0, delta: { content: JSON.stringify(turn) }, finish_reason: "stop" }] };
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
    });
  });
  model.listen(0, "127.0.0.1");
  await once(model, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (model.address());
  try {
    await api("/professor-mari/workspace/runtime", "PUT", { runtime: "classic" });
    const connection = await api("/connections", "POST", {
      name: "Desktop smoke model",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: "none",
      model: "stand-in",
      maxContext: 65536,
    });
    const chat = await api(`/chats/internal/professor-mari?connectionId=${connection.id}`);
    const run = await fetch(`${origin}/api/professor-mari/workspace/prompt`, {
      method: "POST",
      headers,
      body: JSON.stringify({ chatId: chat.id, connectionId: connection.id, message: "Which Node do you have?" }),
      signal: AbortSignal.timeout(60_000),
    });
    const events = await run.text();
    const ended = events
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)))
      .find(({ type }) => type === "tool_end");
    const tried = /^TRIED (.*)$/mu.exec(ended?.data.output ?? "")?.[1];
    assert.ok(tried, `her shell ran the command: ${ended?.data.output ?? events}`);
    const { electron: shellElectron, env, network } = JSON.parse(tried);
    assert.deepEqual(
      { shellElectron, env, network },
      { shellElectron: electronVersion, ...closed },
      "node in her shell is the app's own, without the .env or the network",
    );
  } finally {
    model.close();
  }
  console.log("[smoke] Professor Mari's data transform and the node in her shell ran on the app's Node, sandboxed.");
}

/**
 * Pictures of ordinary size, made with the checkout's sharp on this Node (test-pictures.mjs), a few MB each. Returns
 * them with that sharp, which reads back what the server sends.
 */
async function testPictures() {
  const sharp = createRequire(join(desktop, "../packages/server/package.json"))("sharp");
  return {
    sharp,
    avatars: {
      "smoke-avatar.png": await photo(sharp, 1024, 1024, 1, 30).png().toBuffer(),
      "smoke-avatar.jpg": await photo(sharp, 1200, 1600, 2, 80).jpeg({ quality: 95 }).toBuffer(),
    },
    backgrounds: {
      "smoke-background.jpg": await photo(sharp, 2560, 1440, 3, 60).jpeg({ quality: 95 }).toBuffer(),
      "smoke-background.png": await photo(sharp, 1920, 1080, 4, 30).png().toBuffer(),
      "smoke-background.webp": await photo(sharp, 2560, 1440, 5, 60).webp({ quality: 92 }).toBuffer(),
      "smoke-background.avif": await photo(sharp, 1280, 720, 6, 30).avif({ quality: 60 }).toBuffer(),
    },
  };
}

/**
 * The server's image work, as the client's page asks for it, on pictures of ordinary size: the previews the page's
 * tiles and lists ask for (?w=320 and ?w=1024, which sharp makes as WebP) of two avatars and four backgrounds, all
 * asked at once as a page of tiles does, and a character exported as a PNG card, which converts its JPEG avatar.
 * Each preview must be a WebP of the size asked for, the card's picture the avatar's size, and the server must still
 * answer. On Linux, Electron's GLib and the one in sharp's native libvips clashed here and the server crashed (#11346).
 */
async function serverMakesPictures() {
  const { sharp, avatars, backgrounds } = await testPictures();
  /** @type {{ name: string, url: string, bytes: Buffer }[]} */
  const sources = [];
  for (const [name, bytes] of Object.entries(avatars)) {
    const character = await api("/characters", "POST", { data: { name: `Smoke ${name}` } });
    const mime = name.endsWith(".png") ? "image/png" : "image/jpeg";
    const updated = await api(`/characters/${character.id}/avatar`, "POST", {
      avatar: `data:${mime};base64,${bytes.toString("base64")}`,
    });
    sources.push({ name, url: updated.avatarPath, bytes });
    if (mime === "image/jpeg")
      sources.push({ name: `${name} as a PNG card`, url: `/api/characters/${character.id}/export-png`, bytes });
  }
  for (const [name, bytes] of Object.entries(backgrounds)) {
    const form = new FormData();
    form.append("file", new Blob([bytes]), name);
    const response = await fetch(`${origin}/api/backgrounds/upload`, {
      method: "POST",
      headers: { "x-marinara-csrf": "1" },
      body: form,
    });
    assert.ok(response.ok, `uploading ${name} answered ${response.status}: ${await response.clone().text()}`);
    sources.push({ name, url: /** @type {{ url: string }} */ (await response.json()).url, bytes });
  }
  const asked = sources.flatMap((source) =>
    source.url.includes("export-png")
      ? [{ ...source, width: 0 }]
      : [320, 1024].map((width) => ({ ...source, url: `${source.url}?w=${width}`, width })),
  );
  const startedAt = Date.now();
  const answers = await Promise.all(
    asked.map(async (item) => {
      const response = await fetch(`${origin}${item.url}`).catch((/** @type {unknown} */ error) => error);
      if (!(response instanceof Response)) {
        // The app says why its server stopped, then quits.
        await Promise.race([exited, sleep(10_000)]);
        const stopped = /Marinara Engine's server stopped[^.]*/u.exec(output)?.[0] ?? "the server did not answer";
        assert.fail(`${item.url} got no answer (${response}): ${stopped}`);
      }
      assert.equal(response.status, 200, `${item.url} answered ${response.status}`);
      return {
        ...item,
        type: response.headers.get("content-type") ?? "",
        body: Buffer.from(await response.arrayBuffer()),
      };
    }),
  );
  const tookMs = Date.now() - startedAt;
  for (const answer of answers) {
    const original = await sharp(answer.bytes).metadata();
    const made = await sharp(answer.body).metadata();
    if (answer.width === 0) {
      assert.equal(made.format, "png", `${answer.name} is a PNG`);
      assert.deepEqual(
        [made.width, made.height],
        [original.width, original.height],
        `${answer.name} has the avatar's size, not a blank picture`,
      );
      continue;
    }
    assert.match(answer.type, /^image\/webp/u, `${answer.url} is a preview, not the original (${answer.type})`);
    assert.equal(made.format, "webp", `${answer.url} is a WebP`);
    const expected = Math.min(answer.width, Math.max(original.width ?? 0, original.height ?? 0));
    assert.equal(Math.max(made.width ?? 0, made.height ?? 0), expected, `${answer.url} fits ${answer.width} px`);
  }
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the server still answers after its image work");
  console.log(
    `[smoke] The server made ${answers.length - 1} previews of ${Object.keys(avatars).length} avatars and ` +
      `${Object.keys(backgrounds).length} backgrounds (PNG, JPEG, WebP, AVIF; ` +
      `${(Object.values({ ...avatars, ...backgrounds }).reduce((sum, bytes) => sum + bytes.length, 0) / 2 ** 20).toFixed(1)} MiB), ` +
      `asked at once, and converted a JPEG avatar into a PNG card, in ${tookMs} ms.`,
  );
}

/**
 * Turns on TLS with relative paths in the packaged app's .env and restarts. The server must read the files from the
 * .env's folder, and the window must trust the same certificate (desktop/main.mjs), or the page never renders. The
 * certificate comes from openssl; without it the step is skipped.
 * @param {import("playwright-core").Page} page
 */
async function useTlsFromRelativePaths(page) {
  const tls = join(dataDir, "tls");
  mkdirSync(tls, { recursive: true });
  const request = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1"];
  const made = spawnSync("openssl", [...request, "-keyout", join(tls, "key.pem"), "-out", join(tls, "cert.pem")], {
    encoding: "utf8",
    timeout: 60_000,
  });
  if (made.error || made.status !== 0) {
    console.log(`[smoke] Skipped TLS from relative paths: openssl failed. ${made.error ?? made.stderr}`);
    return;
  }
  const tlsPort = await freePort();
  writeFileSync(envFile, `PORT=${tlsPort}\nSSL_CERT=tls/cert.pem\nSSL_KEY=tls/key.pem\n`);
  await restartInApp(page);
  origin = `https://127.0.0.1:${tlsPort}`;
  for (let waited = 0; new URL(page.url()).origin !== origin && waited < 60_000; waited += 250) await sleep(250);
  assert.equal(new URL(page.url()).origin, origin, "the window follows the server onto TLS");
  await page.waitForFunction(() => (document.getElementById("root")?.childElementCount ?? 0) > 0, null, {
    polling: 250,
    timeout: 60_000,
  });
  const claudeCode = await page.evaluate(async () => (await fetch("/api/connections/claude-code")).json());
  assert.ok(claudeCode.signIn, "the server answers on TLS and knows the app's own window there");
  console.log(
    "[smoke] TLS files named relative to the .env's folder: the server serves them and the window trusts them.",
  );
}

/**
 * Windows only. Windows ends a session (a shut down, a restart, a sign-out) without a quit: it sends
 * WM_QUERYENDSESSION and WM_ENDSESSION to every top-level window, and Electron ends the app and its server as soon as
 * the handlers return. With the window closed the app hears it through a hidden window, which gets the same messages
 * here from PowerShell, and the server must still shut down gracefully: a chat made right before, whose save is still
 * pending, must be there after a new start.
 * @returns {Promise<string>} the chat's id
 */
async function endSessionWithWindowClosed() {
  await launch();
  if (!(await trayItem("keep-running", { click: false }))) assert.equal(await trayItem("keep-running"), true);
  await closeWindowToTray();
  const handle = await app?.evaluate(({ BaseWindow, BrowserWindow }) =>
    BaseWindow.getAllWindows()
      .find((window) => !(window instanceof BrowserWindow))
      ?.getNativeWindowHandle()
      .readBigUInt64LE(0)
      .toString(),
  );
  assert.ok(handle, "the app keeps a hidden window that hears the session end");
  // Compiled first and waiting for a line, so the messages go out well inside the store's 750 ms debounce.
  const sendMessage =
    'Add-Type -Name User32 -Namespace Smoke -MemberDefinition \'[DllImport("user32.dll")] public static extern ' +
    "IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);'";
  const endSession =
    `${sendMessage}; 'ready'; [void][Console]::In.ReadLine(); $window = [IntPtr][long]${handle}; ` +
    "[void][Smoke.User32]::SendMessage($window, 0x11, [IntPtr]::Zero, [IntPtr]::Zero); " +
    "[void][Smoke.User32]::SendMessage($window, 0x16, [IntPtr]1, [IntPtr]::Zero)";
  const sender = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", endSession], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const senderExit = once(sender, "exit");
  await once(sender.stdout, "data");
  const chat = await createChat("Desktop smoke session chat");
  sender.stdin.end("\n");
  assert.equal((await senderExit)[0], 0, "PowerShell sent the session's end");
  await appExits(0, "Electron ends the app with 0 once its session-end handler returns");
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
  console.log("[smoke] Windows ended the session with the window closed; the server shut down first.");
  return chat;
}

/**
 * The packaged app's first start with an empty profile on a system in another language. Returns the words that Electron
 * then reports as misspelled in a text field of the window's page, and when there are none, what it reports in English.
 * Linux takes the language from the environment. Windows has none for one program, so there a stub tells the app that the
 * system is in it. macOS's own spell-checker finds a word's language by itself.
 * @param {string} language
 * @param {string[]} words
 * @param {{ useMenu?: boolean }} [options] useMenu: also uses the right-click menu on the last of the words.
 */
async function firstStartIn(language, words, { useMenu = false } = {}) {
  const folder = join(scratch, language);
  const data = join(folder, "profile", "data");
  mkdirSync(data, { recursive: true });
  const port = await freePort();
  writeFileSync(join(data, ".env"), `PORT=${port}\n`);
  const stub = join(folder, "stub.cjs");
  writeFileSync(
    stub,
    `const { app, Menu } = require("electron");
    // The menu of the last right-click, kept instead of shown.
    Menu.prototype.popup = function () { globalThis.menu = this; };
    globalThis.dictionaries = [];
    app.on("session-created", (session) => {
      for (const step of ["initialized", "download-begin", "download-success", "download-failure"]) {
        session.on("spellcheck-dictionary-" + step, (_event, language) => dictionaries.push(language + " " + step));
      }
    });
    if (process.platform === "win32") app.getPreferredSystemLanguages = () => [process.env.SMOKE_LANGUAGE];`,
  );
  const system =
    process.platform === "win32"
      ? { SMOKE_LANGUAGE: language }
      : { LANGUAGE: language.split("-")[0], LANG: `${language.replace("-", "_")}.UTF-8` };
  const run = await launchApp(
    electronPath,
    ["--hidden", `--user-data-dir=${dirname(data)}`, keepNetLog(`a first start in ${language}`)],
    { stub, cwd: appCwd, env: { ...env, ...system } },
  );
  /** Types the words again until one is reported: the dictionary may still be loading. @param {string[]} typed */
  const misspelledOf = async (typed) => {
    /** @type {string[]} */
    const misspelled = [];
    for (const end = Date.now() + 15_000; misspelled.length === 0 && Date.now() < end;) {
      for (const word of typed)
        if (await run.evaluate(`(${reportedMisspelling})(${JSON.stringify(word)})`, true)) misspelled.push(word);
    }
    return misspelled;
  };
  try {
    const rendered =
      "require('electron').BrowserWindow.getAllWindows()[0]?.webContents.executeJavaScript(" +
      "\"document.getElementById('root')?.childElementCount > 0\")";
    let shown = false;
    for (let waited = 0; !shown && waited < 120_000; waited += 250) {
      await sleep(250);
      shown = await run.evaluate(rendered, true).catch(() => false);
    }
    assert.ok(shown, `the window rendered the client in ${language}`);
    // A first start opens the welcome tour, which keeps the page behind it from being typed into.
    const closedTour = await run.evaluate(
      `require('electron').BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(${JSON.stringify(`(${closeWelcomeTour})()`)})`,
      true,
    );
    assert.ok(closedTour, `the welcome tour opened and closed in ${language}`);
    const languages = await run.evaluate("require('electron').session.defaultSession.getSpellCheckerLanguages()");
    if (process.platform !== "darwin")
      assert.equal(languages[0]?.split("-")[0], language.split("-")[0], `the spell-checker checks ${languages}`);
    // A run that was cut short can have left it there.
    if (useMenu) await forgetWord(run, words.at(-1) ?? "");
    const misspelled = await misspelledOf(words);
    // When it reports nothing, the same field is tried in English: a test that sees nothing there either proves nothing.
    /** @type {string[] | null} */
    let english = null;
    if (misspelled.length === 0) {
      await run.evaluate("require('electron').session.defaultSession.setSpellCheckerLanguages(['en-US'])");
      english = await misspelledOf(["spelling", "speling"]);
    }
    const files = join(dirname(data), "Dictionaries");
    console.log(
      `[smoke] A first start in ${language}: the spell-checker checks ${languages}, and of ${words.join(", ")} it ` +
        `reports ${misspelled.join(", ") || "none"} as misspelled${english ? `, and in English ${english.join(", ") || "none"}` : ""}. ` +
        `Dictionaries in the profile: ${(existsSync(files) && readdirSync(files).join(", ")) || "none"}. ` +
        `What Electron says of them: ${(await run.evaluate("dictionaries.join(', ')")) || "nothing"}.`,
    );
    if (useMenu) await useRightClickMenu(run, words.at(-1) ?? "", () => misspelledOf(words.slice(-1)));
    return { misspelled, english };
  } catch (error) {
    console.error(`[smoke] The app's output in ${language}:\n${run.output()}`);
    throw error;
  } finally {
    await quitApp(run);
  }
}

/** Runs in the window's page. Closes the welcome tour once it is up. Returns whether it came and went. */
async function closeWelcomeTour() {
  const closeButton = () =>
    /** @type {HTMLElement | null} */ (document.querySelector('[data-component="OnboardingTutorial.Close"]'));
  let clicked = false;
  for (const end = Date.now() + 30_000; Date.now() < end; await new Promise((done) => setTimeout(done, 250))) {
    const button = closeButton();
    if (clicked && !button) return true;
    button?.click();
    clicked ||= Boolean(button);
  }
  return false;
}

/**
 * Runs in the app's own process. Types a word into a text field over the window's page and clicks it with the right
 * button. Returns what Electron's "context-menu" event says is misspelled there.
 * @param {string} word
 */
async function reportedMisspelling(word) {
  const { webContents } = require("electron").BrowserWindow.getAllWindows()[0];
  // Chromium can hold back a page that nobody sees, its spell-check included.
  webContents.setBackgroundThrottling(false);
  const click = (/** @type {"left" | "right"} */ button) => {
    for (const type of /** @type {const} */ (["mouseDown", "mouseUp"])) {
      webContents.sendInputEvent({ type, button, x: 40, y: 25, clickCount: 1 });
    }
  };
  await webContents.executeJavaScript(`{
    document.getElementById("smoke-words")?.remove();
    const field = document.createElement("textarea");
    field.id = "smoke-words";
    field.style = "position: fixed; inset: 0; z-index: 2147483647; font: 40px monospace; padding: 0;";
    document.body.append(field);
    field.focus();
  }`);
  // Chromium checks only what is typed soon after a person's click or key.
  click("left");
  await new Promise((done) => setTimeout(done, 250));
  await webContents.insertText(`${word} `);
  await new Promise((done) => setTimeout(done, 1_000));
  const menu = new Promise((done, fail) => {
    webContents.once("context-menu", (_event, { misspelledWord }) => done(misspelledWord));
    setTimeout(() => fail(new Error(`a right-click on ${word} asked for no menu`)), 10_000);
  });
  click("right");
  return menu;
}

/**
 * Runs in the app's own process. Clicks with the right button where reportedMisspelling does. Returns the word reported
 * there and the items of the menu that the app made for the click, with "(off)" after one that is greyed out.
 */
async function rightClickAgain() {
  const { webContents } = require("electron").BrowserWindow.getAllWindows()[0];
  const kept = /** @type {any} */ (globalThis);
  kept.menu = null;
  /** @type {string} */
  const word = await new Promise((done, fail) => {
    webContents.once("context-menu", (_event, { misspelledWord }) => done(misspelledWord));
    setTimeout(() => fail(new Error("a right-click was not reported")), 10_000);
    for (const type of /** @type {const} */ (["mouseDown", "mouseUp"])) {
      webContents.sendInputEvent({ type, button: "right", x: 40, y: 25, clickCount: 1 });
    }
  });
  const items = /** @type {Electron.MenuItem[]} */ (kept.menu?.items ?? []).map(({ type, label, enabled }) =>
    type === "separator" ? "---" : enabled ? label : `${label} (off)`,
  );
  return { word, items };
}

/**
 * Takes a word out of the app's dictionary. On Windows and macOS Electron takes it out of the dictionary of the account
 * that runs the test too, where it also adds one.
 * @param {Awaited<ReturnType<typeof launchApp>>} run
 * @param {string} word
 */
const forgetWord = (run, word) =>
  run.evaluate(
    `require('electron').session.defaultSession.removeWordFromSpellCheckerDictionary(${JSON.stringify(word)})`,
  );

/**
 * Uses the right-click menu on a misspelled word in the field that reportedMisspelling made: the first suggestion takes
 * the word's place, and after Add to dictionary the word is no longer reported. Then clicks where the menu is another
 * one, or none. Copy and Paste go through the computer's clipboard, so only a CI run uses them. On macOS they are the
 * system's own commands, which reach no hidden window.
 * @param {Awaited<ReturnType<typeof launchApp>>} run
 * @param {string} word The word in the field, just reported.
 * @param {() => Promise<string[]>} typeAgain Types it again and returns it once it is reported.
 */
async function useRightClickMenu(run, word, typeAgain) {
  /** @type {() => ReturnType<typeof rightClickAgain>} */
  const rightClick = () => run.evaluate(`(${rightClickAgain})()`, true);
  const contents = "require('electron').BrowserWindow.getAllWindows()[0].webContents";
  /** @type {(code: string) => Promise<any>} */
  const inPage = (code) => run.evaluate(`${contents}.executeJavaScript(${JSON.stringify(code)})`, true);
  const text = () => inPage(`document.getElementById("smoke-words").value`);
  const choose = (/** @type {string} */ id) =>
    run.evaluate(`void menu.getMenuItemById("${id}").click(null, null, ${contents})`);
  const until = async (/** @type {() => Promise<boolean>} */ look, /** @type {string} */ what) => {
    for (const end = Date.now() + 10_000; Date.now() < end; await sleep(100)) if (await look()) return;
    assert.fail(what);
  };
  const names = (/** @type {string[]} */ items) => items.map((item) => item.replace(" (off)", ""));
  try {
    const misspelled = await rightClick();
    assert.equal(misspelled.word, word);
    const suggestions = misspelled.items.slice(0, misspelled.items.indexOf("Add to dictionary"));
    assert.ok(suggestions.length > 0 && !suggestions[0].endsWith("(off)"), `suggestions: ${misspelled.items}`);
    assert.deepEqual(names(misspelled.items.slice(suggestions.length)), [
      "Add to dictionary",
      "---",
      "Cut",
      "Copy",
      "Paste",
    ]);
    await run.evaluate("menu.items[0].click()");
    await until(async () => (await text()) === `${suggestions[0]} `, "the first suggestion takes the word's place");

    assert.deepEqual(await typeAgain(), [word], "the word is reported before it is added");
    await choose("add-to-dictionary");
    await until(async () => (await rightClick()).word === "", "a word in the dictionary is not reported");
    assert.equal(await text(), `${word} `);
    assert.deepEqual(names((await rightClick()).items), ["Cut", "Copy", "Paste"]);

    const copies = Boolean(process.env.CI) && process.platform !== "darwin";
    if (copies) {
      await inPage(`document.getElementById("smoke-words").select()`);
      assert.deepEqual((await rightClick()).items.slice(0, 2), ["Cut", "Copy"]);
      // Another program can hold the clipboard for a moment, so Copy is chosen until the text is there.
      await until(async () => {
        await choose("copy");
        await sleep(100);
        return (await run.evaluate("require('electron').clipboard.readText()", true)) === `${word} `;
      }, "Copy puts the field's text on the clipboard");
      await inPage(`document.getElementById("smoke-words").value = ""`);
      assert.deepEqual((await rightClick()).items, ["Cut (off)", "Copy (off)", "Paste"]);
      await choose("paste");
      await until(async () => (await text()) === `${word} `, "Paste puts it back");
    }

    const style = "position: fixed; inset: 0; z-index: 2147483647; font: 40px monospace; padding: 0;";
    /** @type {Record<string, string[]>} */
    const others = {};
    for (const [place, html, select] of [
      ["a password", `<input id="smoke-words" type="password" value="secret" style="${style}">`, "field.select()"],
      ["selected text", `<p id="smoke-words" style="${style}">words</p>`, "getSelection().selectAllChildren(field)"],
      ["nothing", `<p id="smoke-words" style="${style}"></p>`, "getSelection().removeAllRanges()"],
    ]) {
      await inPage(`{
        document.getElementById("smoke-words").outerHTML = ${JSON.stringify(html)};
        const field = document.getElementById("smoke-words");
        ${select};
      }`);
      others[place] = (await rightClick()).items;
    }
    assert.deepEqual(others["a password"].slice(0, 2), ["Cut (off)", "Copy (off)"], "a password is not copied");
    assert.deepEqual(names(others["a password"]), ["Cut", "Copy", "Paste"]);
    assert.deepEqual(others["selected text"], ["Copy"]);
    assert.deepEqual(others.nothing, [], "a click on nothing opens no menu");
    console.log(
      `[smoke] The right-click menu on ${word}: ${misspelled.items.join(", ")}. The first suggestion took its place, and ` +
        `once added to the dictionary it was not reported. ${copies ? "Copy and Paste brought the text back. " : ""}` +
        `On ${Object.entries(others)
          .map(([place, items]) => `${place}: ${items.join(", ") || "no menu"}`)
          .join("; ")}.`,
    );
  } finally {
    await forgetWord(run, word).catch(() => undefined);
  }
}

try {
  if (packaged) {
    const check = spawnSync(packaged, [join(desktop, "native-modules.mjs"), root], {
      cwd: appCwd,
      env: { ...env, ELECTRON_RUN_AS_NODE: "1" },
      encoding: "utf8",
      timeout: 180_000,
    });
    process.stdout.write(check.stdout ?? "");
    assert.equal(check.status, 0, `native modules failed to load:\n${check.stderr}${check.error ?? ""}`);
    console.log("[smoke] The server's native modules load on the packaged app's Node.");
    const dictionaries = join(root, "dictionaries");
    const carried = existsSync(dictionaries) ? readdirSync(dictionaries).filter((name) => name.endsWith(".bdic")) : [];
    assert.equal(
      carried.length > 0,
      process.platform !== "darwin",
      "only Windows and Linux carry spelling dictionaries",
    );
    console.log(`[smoke] Spelling dictionaries in the app: ${carried.join(", ") || "none"}.`);
  }

  // A log file that cannot be opened (a folder in its place) must not keep the packaged app from starting.
  if (packaged) mkdirSync(logFile, { recursive: true });
  // A malformed settings file must not stop the app: it starts with the defaults.
  mkdirSync(profile, { recursive: true });
  writeFileSync(settingsFile, '{ "keepRunning": ');
  const page = await launch();
  await page.waitForFunction(clickPastFirstStart, null, { polling: 250, timeout: 120_000 });
  await page.waitForFunction(clickPastLanguageScreen, null, { polling: 250, timeout: 120_000 });
  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(/** @type {{ status?: string }} */ (await health.json()).status, "ok");
  console.log(`[smoke] The window rendered the client from ${origin} and /api/health answered ok.`);
  if (packaged) await serverMakesPictures();
  assert.equal(
    await trayItem("keep-running", { click: false }),
    process.platform !== "linux",
    "Keep running starts on, except on Linux",
  );
  assert.equal(await trayItem("hardware-acceleration", { click: false }), true, "hardware acceleration starts on");
  // Whether this machine draws on its GPU at all: a runner without one draws in software either way.
  const acceleratedByDefault = await app?.evaluate(({ app: shell }) => shell.isHardwareAccelerationEnabled());
  console.log(
    `[smoke] A malformed settings file gave the defaults (hardware acceleration enabled: ${acceleratedByDefault}).`,
  );
  await runServerExtension();
  if (!packaged) await runMariSandboxes();

  const windowSecret = await onlyTheWindowSignsIn(page);
  if (packaged) {
    // The server offers to download Claude Code, with its size and checked against the hash its build wrote, and
    // starts no download by itself: only a person's test or message does (checked again at the end).
    const claudeCode = await api("/connections/claude-code");
    assert.equal(claudeCode.state, "missing", `Claude Code: ${JSON.stringify(claudeCode)}`);
    assert.ok(claudeCode.sizeBytes > 0, "the server knows the download's size");
    console.log("[smoke] The app carries no Claude Code; the server offers to download it and has not started.");
  }

  if (packaged && process.platform !== "darwin") {
    // Chromium runs in English where the app has no language file for the system's language (on Linux, Italian), and
    // the spell-checker keeps the system's language (main.mjs).
    const languages = await app?.evaluate(({ app: shell, session }) => ({
      locale: shell.getLocale(),
      system: shell.getPreferredSystemLanguages()[0] ?? "",
      spelling: session.defaultSession.getSpellCheckerLanguages(),
    }));
    const base = (/** @type {string} */ code) => code.toLowerCase().split(/[-_]/u)[0];
    if (process.platform === "linux") {
      assert.equal(base(languages?.system ?? ""), "it", `the system's language is Italian: ${languages?.system}`);
      assert.equal(base(languages?.locale ?? ""), "en", `Chromium runs in English: ${languages?.locale}`);
    }
    assert.equal(
      base(languages?.spelling[0] ?? ""),
      base(languages?.system ?? ""),
      `the spell-checker checks ${languages?.system}: ${languages?.spelling}`,
    );
    console.log(`[smoke] Chromium runs in ${languages?.locale}; the spell-checker checks ${languages?.spelling}.`);
  }

  if (packaged) {
    // From here the app's lines reach the log file again (checked at the end).
    rmSync(logFile, { recursive: true, maxRetries: 10 });
    // The server names the installed app. It asks GitHub nothing, because the shell looks for updates itself.
    const updates = /** @type {{ installType?: string, applyUnavailableReason?: string }} */ (
      await (await fetch(`${origin}/api/updates/check`)).json()
    );
    assert.equal(updates.installType, "desktop-app", "the packaged app is not a git install");
    assert.equal(updates.applyUnavailableReason, "unsupported-install", "it cannot update itself yet");
    console.log("[smoke] The update check reports an install that is not a git checkout.");
  }

  // The window has no service workers, so the client shows its message notifications itself, and a click on one brings
  // the window forward (preload.cjs). Playwright's evaluate counts as a click.
  await app?.evaluate(({ BrowserWindow }) => {
    const asked = new Promise((done) =>
      BrowserWindow.getAllWindows()[0]?.webContents.ipc.once("bring-forward", () => done(true)),
    );
    /** @type {any} */ (globalThis).broughtForward = asked;
  });
  const notifies = await page.evaluate(() => {
    window.focus();
    return { workers: "serviceWorker" in navigator, permission: Notification.permission };
  });
  assert.deepEqual(notifies, { workers: false, permission: "granted" });
  const broughtForward = await Promise.race([
    app?.evaluate(() => /** @type {any} */ (globalThis).broughtForward),
    sleep(10_000, "no word"),
  ]);
  assert.equal(broughtForward, true, "the shell heard the page ask for the focus");
  console.log("[smoke] The window has no service worker, and a page asking for the focus brings the window forward.");

  // The listener is in place before the second copy starts.
  await app?.evaluate(({ app: shell }) => {
    /** @type {any} */ (globalThis).handedOver = new Promise((done) => shell.once("second-instance", () => done(true)));
  });
  const second = spawn(electronPath, appArgs, { cwd: appCwd, env, stdio: "ignore" });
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

  // A new window and a link to another site go to the system browser, and an email address to the mail app (recorded
  // here, not opened); the window stays. An address of any other kind goes nowhere.
  await app?.evaluate(({ shell }) => {
    /** @type {string[]} */
    const opened = [];
    /** @type {any} */ (globalThis).openedOutside = opened;
    shell.openExternal = async (url) => void opened.push(url);
  });
  /** @type {string[]} */
  let opened = [];
  /** @type {(count: number) => Promise<void>} */
  const openedReach = async (count) => {
    for (let waited = 0; opened.length < count && waited < 10_000; waited += 100) {
      await sleep(100);
      opened = (await app?.evaluate(() => /** @type {any} */ (globalThis).openedOutside)) ?? [];
    }
  };
  await page.evaluate(() => {
    window.open("other-app:open");
    window.open("https://example.org/new-window");
    location.href = "mailto:someone@example.com";
  });
  await openedReach(2);
  await page.evaluate(() => {
    location.href = "https://example.com/elsewhere";
  });
  await openedReach(3);
  assert.deepEqual(opened.sort(), [
    "https://example.com/elsewhere",
    "https://example.org/new-window",
    "mailto:someone@example.com",
  ]);
  assert.equal(new URL(page.url()).origin, origin, "the window stays on the server's address");
  assert.equal(app?.windows().length, 1, "no second window opened");
  console.log("[smoke] Another site, a new window and an email address left the app; the window stayed on it.");

  // PORT changes in .env, then an in-app restart: the server comes back on the new port and the window follows it.
  const before = origin;
  const newPort = await freePort();
  writeFileSync(envFile, `PORT=${newPort}\n`);
  await restartInApp(page);
  origin = `http://127.0.0.1:${newPort}`;
  for (let waited = 0; new URL(page.url()).origin !== origin && waited < 60_000; waited += 250) await sleep(250);
  assert.equal(new URL(page.url()).origin, origin, "the window follows the server to its new port");
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the restarted server answers on the new port");
  await assert.rejects(fetch(`${before}/api/health`), "nothing is left on the old port");
  console.log("[smoke] After PORT changed and an in-app restart, the window followed the server to the new port.");
  // The first server's secret is the wrong one now.
  const secrets = [windowSecret, await onlyTheWindowSignsIn(page, windowSecret)].filter(
    (secret) => secret !== undefined,
  );
  assert.equal(new Set(secrets).size, packaged ? 2 : 0, "each start of the server gets a secret of its own");
  assert.ok(!secrets.some((secret) => output.includes(secret)), "neither the app nor its server prints a secret");

  // Keep running on: closing the window frees it (no page process) while the server keeps answering, and the app says
  // once where it went.
  if (!(await trayItem("keep-running", { click: false }))) {
    assert.equal(await trayItem("keep-running"), true);
    assert.equal(readSettings().keepRunning, true, "the tray's Keep running is saved");
  }
  await catchNotices();
  const pageProcess = await app?.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.getOSProcessId(),
  );
  await closeWindowToTray();
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "the server still answers with the window closed");
  // The window's page process exits with it, and no service worker keeps another.
  /** @type {{ renderers: number[], pages: number, workers: number } | undefined} */
  let left;
  for (let waited = 0; waited < 15_000; waited += 250) {
    await sleep(250);
    left = await app?.evaluate(({ app: shell, session, webContents }) => ({
      renderers: shell
        .getAppMetrics()
        .filter(({ type }) => type === "Tab")
        .map(({ pid }) => pid),
      pages: webContents.getAllWebContents().length,
      workers: Object.keys(session.defaultSession.serviceWorkers.getAllRunning()).length,
    }));
    if (!left?.renderers.length) break;
  }
  assert.ok(pageProcess, "the window had a page process");
  assert.deepEqual(left, { renderers: [], pages: 0, workers: 0 }, "no page, renderer or service worker is left");
  assert.deepEqual(await shown(), ["Marinara Engine is still running"], "the app said once that it is still running");
  assert.equal(readSettings().noticeShown, true, "the notice is recorded as shown");
  console.log("[smoke] With Keep running on, closing the window left the server answering and no page process.");

  // Starting the app again brings the window back, with the client rendered.
  const windowAgain = app?.waitForEvent("window", { timeout: 120_000 });
  const again = spawn(electronPath, appArgs, { cwd: appCwd, env, stdio: "ignore" });
  const againCode = await Promise.race([
    new Promise((done) => again.once("exit", done)),
    sleep(30_000, "still running"),
  ]);
  if (againCode === "still running") again.kill("SIGKILL");
  assert.equal(againCode, 0, "a second copy exits at once");
  const broughtBack = await windowAgain;
  assert.ok(broughtBack, "starting the app again opened a window");
  await clientRendered(broughtBack);
  await closeWindowToTray();
  assert.deepEqual(await shown(), ["Marinara Engine is still running"], "the notice is not shown again");
  console.log("[smoke] Starting the app again brought the window back; closing it again showed no second notice.");

  // An in-app restart onto another PORT while the window is closed: Open in browser and Open use the new address.
  const trayPort = await freePort();
  writeFileSync(envFile, `PORT=${trayPort}\n`);
  await api("/admin/restart", "POST", { confirm: true });
  const beforeTray = origin;
  origin = `http://127.0.0.1:${trayPort}`;
  await serverAnswers();
  await assert.rejects(fetch(`${beforeTray}/api/health`), "nothing is left on the old port");
  await trayItem("open-in-browser");
  for (let waited = 0; !opened.includes(origin) && waited < 10_000; waited += 100) {
    await sleep(100);
    opened = (await app?.evaluate(() => /** @type {any} */ (globalThis).openedOutside)) ?? [];
  }
  assert.ok(opened.includes(origin), `Open in browser asked for ${origin}: ${opened}`);
  const windowFromTray = app?.waitForEvent("window", { timeout: 120_000 });
  await trayItem("open");
  const fromTray = await windowFromTray;
  assert.ok(fromTray, "the tray's Open made a window");
  await clientRendered(fromTray);
  await closeWindowToTray();
  console.log("[smoke] After a restart onto another PORT with the window closed, Open in browser and Open used it.");

  // Quit with the window closed stops the server gracefully: a save made just before it is there after a new start.
  const trayChat = await createChat("Desktop smoke tray chat");
  await trayItem("quit");
  await appExits(0, "the tray's Quit exits with 0 once the server has shut down gracefully");
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
  await launch();
  await chatIsThere(trayChat, "Desktop smoke tray chat");
  console.log("[smoke] The tray's Quit with the window closed kept a save made just before it.");

  // Keep running off: closing the window quits.
  assert.equal(await trayItem("keep-running"), false);
  assert.equal(readSettings().keepRunning, false, "the tray's Keep running is saved");
  const id = await createChat("Desktop smoke chat");
  // At once: the store writes a change 750 ms after it, so the save is still pending when the quit starts.
  await closeWindow();
  console.log("[smoke] Closed the window right after creating a chat; the app and its server exited cleanly.");

  // A full log whose rotation fails (a folder in server.log.1's place) keeps taking lines, and rotates once it can.
  if (packaged) {
    appendFileSync(logFile, Buffer.alloc(LOG_LIMIT_BYTES, "\n"));
    mkdirSync(`${logFile}.1`);
  }
  await launch();
  await chatIsThere(id, "Desktop smoke chat");
  console.log("[smoke] After a new start the chat was still there.");
  if (packaged) rmSync(`${logFile}.1`, { recursive: true, maxRetries: 10 });

  // The app's main process killed outright: its server stops by itself and keeps a save made just before.
  const killedChat = await killApp("Desktop smoke killed app chat");
  const accelerated = await launch();
  await chatIsThere(killedChat, "Desktop smoke killed app chat");
  console.log(
    "[smoke] The app's main process was killed; its server stopped by itself and kept a save made just before.",
  );

  const untouched = { on: false, note: "" };
  assert.deepEqual(await reducedEffects(accelerated, { accelerated: true }), untouched, "the full look by default");

  // Hardware acceleration off: the switch is saved and asks to restart. Later keeps the app running; turned back on
  // to what this run started with, there is nothing to ask; Restart now goes through Quit's graceful stop and asks
  // Electron to start the app again (recorded here, so the test starts the next copy itself).
  await catchNotices();
  await app?.evaluate(({ app: shell }) => {
    const recorded = (/** @type {unknown[]} */ ...args) => {
      process.stdout.write(`[smoke] relaunch requested ${JSON.stringify(args)}\n`);
    };
    shell.relaunch = recorded;
    // An AppImage starts its next copy through a shell.
    const childProcess = process.getBuiltinModule("node:child_process");
    childProcess.spawn = /** @type {any} */ (
      (/** @type {unknown[]} */ ...args) => (recorded(...args), { on() {}, unref() {} })
    );
    process.getBuiltinModule("node:module").syncBuiltinESMExports();
  });
  // A switch that cannot be saved (a folder in the way of the new file) is set back and says so, with no restart.
  mkdirSync(`${settingsFile}.tmp`);
  assert.equal(await trayItem("hardware-acceleration"), true, "a switch that cannot be saved is set back");
  for (let waited = 0; (await shown()).length === 0 && waited < 10_000; waited += 100) await sleep(100);
  await sleep(500);
  assert.deepEqual(await shown(), ["Marinara Engine could not save this setting, so it is unchanged."]);
  assert.equal(readSettings().hardwareAcceleration, true, "the saved switch is unchanged");
  rmSync(`${settingsFile}.tmp`, { recursive: true, maxRetries: 10 });
  console.log("[smoke] A switch that could not be saved was set back with a message and asked for no restart.");
  await catchNotices();
  assert.equal(await trayItem("hardware-acceleration"), false);
  assert.equal(readSettings().hardwareAcceleration, false, "the hardware acceleration switch is saved");
  for (let waited = 0; (await shown()).length === 0 && waited < 10_000; waited += 100) await sleep(100);
  assert.deepEqual(await shown(), ["Restart Marinara Engine to turn hardware acceleration off?"]);
  await sleep(500);
  assert.equal((await fetch(`${origin}/api/health`)).status, 200, "Later keeps the app running");
  assert.equal(await trayItem("hardware-acceleration"), true);
  await sleep(500);
  assert.equal((await shown()).length, 1, "back to the setting this run started with, nothing was asked");
  await app?.evaluate(() => {
    /** @type {any} */ (globalThis).answer = 0;
  });
  const restartChat = await createChat("Desktop smoke restart chat");
  assert.equal(await trayItem("hardware-acceleration"), false);
  await appExits(0, "Restart now exits with 0 once the server has shut down gracefully");
  assert.match(output, /\[smoke\] relaunch requested/u, "Restart now asked Electron to start the app again");
  assert.equal(readSettings().hardwareAcceleration, false);
  await assert.rejects(fetch(`${origin}/api/health`), "no server is left on the port");
  console.log("[smoke] Turning hardware acceleration off asked to restart, and Restart now stopped the app cleanly.");

  const sessionChat = process.platform === "win32" ? await endSessionWithWindowClosed() : null;

  let reopened = await launch();
  await chatIsThere(restartChat, "Desktop smoke restart chat");
  if (sessionChat) await chatIsThere(sessionChat, "Desktop smoke session chat");
  assert.equal(await trayItem("hardware-acceleration", { click: false }), false);
  const gpu = await app?.evaluate(({ app: shell }) => ({
    accelerated: shell.isHardwareAccelerationEnabled(),
    compositing: shell.getGPUFeatureStatus().gpu_compositing,
  }));
  assert.equal(gpu?.accelerated, false, "the app runs without hardware acceleration");
  assert.doesNotMatch(gpu?.compositing ?? "", /^enabled/u, `Chromium composites without the GPU: ${gpu?.compositing}`);
  console.log(
    `[smoke] With hardware acceleration off the client rendered and Chromium reports gpu_compositing ${gpu?.compositing}` +
      (acceleratedByDefault ? "." : " (this machine draws in software either way)."),
  );

  // Without it the client has turned Reduce motion and effects on, and its row says why. From then on the setting is the
  // person's: off by hand, it is off at the next start too, and on by hand, it is on after acceleration came back.
  assert.deepEqual(
    await reducedEffects(reopened, { accelerated: false }),
    { on: true, note: TURNED_ON_BY_APP },
    "without hardware acceleration the app turned Reduce motion and effects on",
  );
  assert.deepEqual(await reducedEffects(reopened, { accelerated: false, press: true }), { on: false, note: "" });
  // Ending the session on Windows left Keep running on, and closing the window would not end the app.
  if (await trayItem("keep-running", { click: false })) assert.equal(await trayItem("keep-running"), false);
  await closeWindow();
  reopened = await launch();
  assert.deepEqual(
    await reducedEffects(reopened, { accelerated: false }),
    { on: false, note: "" },
    "turned off by hand, it stays off at the next start",
  );
  assert.deepEqual(await reducedEffects(reopened, { accelerated: false, press: true }), { on: true, note: "" });
  await catchNotices();
  assert.equal(await trayItem("hardware-acceleration"), true);
  await closeWindow();
  reopened = await launch();
  assert.deepEqual(
    await reducedEffects(reopened, { accelerated: true }),
    { on: true, note: "" },
    "with acceleration on, a person's own choice stays",
  );
  console.log(
    "[smoke] Without hardware acceleration the app turned Reduce motion and effects on and said why; off by hand it " +
      "stayed off after a new start, and on by hand it stayed on with acceleration back on.",
  );

  reopened = await appIcon(reopened);
  if (packaged) await useTlsFromRelativePaths(reopened);

  // A restart onto a PORT that cannot be used: the app says so and quits instead of staying open without a server.
  writeFileSync(envFile, "PORT=65536\n");
  await restartInApp(reopened);
  const code = await Promise.race([exited, sleep(20_000, "still running")]);
  assert.equal(code, 1, "the app quits with 1 when a restart finds an unusable PORT");
  assert.match(output, /PORT 65536 do not make a valid address/u);
  app = undefined;
  console.log("[smoke] A restart onto an unusable PORT was reported and the app quit.");

  if (appFolder && appFolderBefore) {
    own.used();
    const storage = join(dataDir, "storage");
    assert.ok(existsSync(storage) && readdirSync(storage).length > 0, `the data is in ${dataDir}`);
    assert.ok(existsSync(envFile), `the .env is in ${dataDir}`);
    assert.ok(!existsSync(join(dataDir, "sidecar-runtime", "claude-code")), "nothing started a Claude Code download");
    const rotated = `${logFile}.1`;
    assert.ok(existsSync(rotated) && lstatSync(rotated).isFile(), "the full log became server.log.1");
    const logFiles = [rotated, logFile].filter((file) => existsSync(file));
    // This test made the logs folder, with the usual permissions, before the app's first start.
    if (process.platform !== "win32") {
      for (const path of [dirname(logFile), ...logFiles]) {
        assert.equal(lstatSync(path).mode & 0o077, 0, `${path} is private to its owner`);
      }
    }
    const log = logFiles.map((file) => readFileSync(file, "utf8")).join("");
    assert.match(log, /"bootId"/u, "the server's own lines reach the log file");
    assert.ok(!secrets.some((secret) => log.includes(secret)), "the window's secrets are not in the log");
    assert.match(log, /PORT 65536 do not make a valid address/u, "the app's own messages reach the log file");
    const after = snapshot(appFolder);
    const changed = [...new Set([...appFolderBefore.keys(), ...after.keys()])].filter(
      (path) => appFolderBefore.get(path) !== after.get(path),
    );
    assert.deepEqual(changed, [], "nothing inside the app's folder was created, changed or removed");
    console.log(`[smoke] The data, .env and log are in ${profile}, and the app's folder is unchanged.`);
  }
  const spelling =
    packaged && process.platform !== "darwin"
      ? {
          polish: await firstStartIn("pl-PL", ["książka", "ksiąszka"], { useMenu: true }),
          italian: await firstStartIn("it-IT", ["parola", "parrola"]),
        }
      : null;
  if (packaged && process.platform === "darwin") {
    const { misspelled } = await firstStartIn("en-US", ["receive", "recieve"], { useMenu: true });
    assert.deepEqual(misspelled, ["recieve"], "macOS checks the spelling");
  }
  if (process.platform === "win32") await killHungApp();
  if (packaged) asksNobodyOutside();
  if (spelling) {
    assert.deepEqual(spelling.polish.misspelled, ["ksiąszka"], "Polish is checked with the app's own dictionary");
    // The app carries no Italian dictionary, so Linux checks nothing. Windows may have a spell-checker for Italian.
    if (process.platform === "linux") {
      assert.deepEqual(
        spelling.italian,
        { misspelled: [], english: ["speling"] },
        "Italian is not checked, English is",
      );
    }
  }
  console.log("[smoke] Desktop smoke passed.");
} catch (error) {
  process.exitCode = 1;
  console.error(error);
  console.error(`[smoke] The app's output:\n${output}`);
} finally {
  await endApp();
  // SIGTERM first, which the server handles as it handles Quit, so its own children (the extension sandbox) stop too.
  if (leftoverServer && running(leftoverServer)) {
    process.kill(leftoverServer, "SIGTERM");
    for (let waited = 0; running(leftoverServer) && waited < STOP_TIMEOUT_MS; waited += 100) await sleep(100);
    if (running(leftoverServer)) process.kill(leftoverServer, "SIGKILL");
  }
  appImageMount?.kill();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  // Playwright's connection can keep this process alive after a failure.
  process.exit();
}
