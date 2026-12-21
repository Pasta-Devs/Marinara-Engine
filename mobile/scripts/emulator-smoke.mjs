// @ts-check
// The Android app on an emulator: install the APK, connect to an Engine, see its Home, relaunch straight into it, and
// with --remote sign in through the app's own dialog when the Engine sends an HTTP Basic challenge. No npm
// dependencies. CI runs it (.github/workflows/mobile-app.yml) after scripts/perf/setup-android.sh boots the emulator.
//
//   node mobile/scripts/emulator-smoke.mjs <apk> --engine http://10.0.2.2:7860
//     [--remote http://<this machine's network address>:7860 --user <name> --password <password>] [--out <dir>]
//
// --engine: an Engine that asks the emulator for no login. The emulator reaches this machine at 10.0.2.2, which the
//   Engine sees as a loopback connection relayed with another Host: start it with REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false
//   so that counts as this computer.
// --remote: the same Engine at an address it counts as another device, with BASIC_AUTH_USER and BASIC_AUTH_PASS set.
// The page is read through Chrome DevTools, which the debug build opens to adb. Screenshots go to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const PACKAGE = "net.marinaraengine.app";
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const DEVTOOLS_PORT = 9333;
const ADB = process.env.ADB ?? "adb";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    engine: { type: "string" },
    remote: { type: "string" },
    user: { type: "string" },
    password: { type: "string" },
    out: { type: "string", default: "/tmp/mobile-qc" },
  },
});
const [apk] = positionals;
const engine = values.engine;
if (!apk || !engine) throw new Error("Usage: emulator-smoke.mjs <apk> --engine <url> [--remote <url> ...]");
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {string[]} args */
const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", timeout: 60_000 }).trim();
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );
const step = (/** @type {string} */ text) => console.log(`[mobile-qc] ${text}`);

/**
 * @template T
 * @param {string} what
 * @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
async function waitFor(what, test, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/** The app's web view through Chrome DevTools: adb forwards to the socket the debug build opens. */
async function openWebView() {
  const pid = await waitFor("the app's process", () => adb("shell", "pidof", PACKAGE));
  adb("forward", `tcp:${DEVTOOLS_PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  /** @type {{ type: string, webSocketDebuggerUrl: string }} */
  const target = await waitFor("the web view's page", async () => {
    const pages = await (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json`)).json();
    return pages.find((/** @type {{ type: string }} */ page) => page.type === "page");
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  /** @type {Map<number, (message: any) => void>} */
  const pending = new Map();
  let nextId = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    const settle = pending.get(message.id);
    pending.delete(message.id);
    if (typeof settle === "function") settle(message);
  };
  /**
   * A DevTools call. It fails after 20 seconds: Android freezes an app in the background, page included, and its
   * answer would never come.
   * @param {string} method @param {object} params @returns {Promise<any>}
   */
  const send = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} got no answer`));
      }, 20_000);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return {
    /** Runs an expression in the page as if the user had tapped (so history entries count). @param {string} expression */
    async run(expression) {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    /** Types into the focused field like the keyboard does. @param {string} text */
    type: (text) => send("Input.insertText", { text }),
    close() {
      socket.close();
      adb("forward", "--remove", `tcp:${DEVTOOLS_PORT}`);
    },
  };
}

/** @typedef {Awaited<ReturnType<typeof openWebView>>} Page */

/** @param {Page} page */
const connectScreenReady = (page) =>
  page.run("location.origin === 'https://localhost' && !document.querySelector('form').hidden");

/** @param {Page} page @param {string} address */
async function typeAddress(page, address) {
  await page.run(
    "(() => { const field = document.getElementById('address'); field.value = ''; field.focus(); })(), true",
  );
  await page.type(address);
  await page.run("document.querySelector('form').requestSubmit(); true");
}

/** @param {Page} page @param {string} origin */
const engineHomeLoaded = (page, origin) =>
  page.run(
    `location.origin === ${JSON.stringify(origin)} && document.readyState === 'complete' && ` +
      `!!document.querySelector('[aria-label="Home"]') && (document.getElementById('root')?.innerText.trim().length ?? 0) > 20`,
  );

/** Whether the app's screen is the one in front. */
const appInFront = () =>
  /(?:topResumedActivity=|mResumedActivity: )ActivityRecord\{[^}]* net\.marinaraengine\.app\//.test(
    adb("shell", "dumpsys", "activity", "activities"),
  );

/** The centre of a view in the app's native layout, found by its resource id. @param {string} id */
function findView(id) {
  adb("shell", "uiautomator", "dump", "/sdcard/mobile-qc.xml");
  const xml = adb("shell", "cat", "/sdcard/mobile-qc.xml");
  const node = new RegExp(`resource-id="${id}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(xml);
  if (!node) return null;
  const [left, top, right, bottom] = node.slice(1).map(Number);
  return [String(Math.round((left + right) / 2)), String(Math.round((top + bottom) / 2))];
}

/** @param {string} id */
async function tapView(id) {
  const [x, y] = await waitFor(`the view ${id}`, () => findView(id), 30_000);
  adb("shell", "input", "tap", x, y);
}

/** The busiest processes on the emulator, for the log. */
function logBusiest() {
  try {
    console.log(adb("shell", "top", "-b", "-n", "1", "-m", "10"));
  } catch (error) {
    console.log(`top: ${error instanceof Error ? error.message : error}`);
  }
}

// "Remove animations": pages then match prefers-reduced-motion, and the Engine's client runs each animation once
// instead of without end. The emulator draws with a software GPU, which cannot keep up with endless animations.
const ANIMATION_SCALES = ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"];
const setAnimations = (/** @type {string} */ scale) => {
  for (const name of ANIMATION_SCALES) adb("shell", "settings", "put", "global", name, scale);
};
setAnimations("0");
process.on("exit", () => {
  try {
    setAnimations("1");
  } catch {
    // The emulator is gone.
  }
});

step(`installing ${apk}`);
adb("install", "-r", apk);
adb("shell", "pm", "clear", PACKAGE);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
let page = await openWebView();

step("first launch shows the connect screen");
await waitFor("the connect screen", () => connectScreenReady(page));
assert.equal(await page.run("document.getElementById('address').value"), "");
screenshot("1-connect-screen");

step("an address where nothing answers gives a plain error and a way to retry");
await typeAddress(page, "10.0.2.2:9");
await waitFor("the error", () => page.run("document.getElementById('error').textContent"), 30_000);
assert.match(await page.run("document.querySelector('button').textContent"), /Try again/);
screenshot("2-unreachable");

step(`connecting to ${engine} (typed without http://)`);
await typeAddress(page, engine.replace(/^http:\/\//, ""));
await waitFor("the Engine's Home", () => engineHomeLoaded(page, engine), 180_000);
logBusiest();
screenshot("3-engine-home");

// The second Back leaves the app only if the connect screen is out of the history.
step("Back goes through the page's history, then leaves the app");
await page.run("history.pushState({}, '', '/?mobile-qc=back'); true");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("Back to return to /", async () => (await page.run("location.search")) === "", 15_000);
assert.ok(appInFront(), "the app is still in front after the first Back");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("Back to leave the app", () => !appInFront(), 15_000);

step("a relaunch goes straight to the Engine");
page.close();
adb("shell", "am", "force-stop", PACKAGE);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
page = await openWebView();
await waitFor("the Engine's Home after a relaunch", () => engineHomeLoaded(page, engine), 180_000);
screenshot("4-relaunch");

step("a link to another site opens in the system browser, and the app stays on the Engine");
await page.run("location.href = 'https://example.com/'; true");
await waitFor("another app in front", () => !appInFront(), 15_000);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
await waitFor("the app back in front", () => appInFront(), 15_000);
assert.equal(await page.run("location.origin"), engine);

if (values.remote) {
  const remote = values.remote;
  const user = values.user ?? "";
  const password = values.password ?? "";
  step("Change server (the launcher shortcut's intent) opens the connect screen with the saved address");
  adb("shell", "am", "start", "-W", "-a", `${PACKAGE}.CHANGE_SERVER`, "-n", ACTIVITY);
  await waitFor("the connect screen", () => connectScreenReady(page));
  assert.equal(await page.run("document.getElementById('address').value"), engine);
  screenshot("5-change-server");

  step(`connecting to ${remote}, where the Engine wants a login`);
  await typeAddress(page, remote);
  await waitFor(
    "the Engine's sign-in page",
    () => page.run(`location.origin === ${JSON.stringify(remote)} && location.pathname === '/login'`),
    120_000,
  );
  screenshot("6-engine-sign-in-page");

  step("an HTTP Basic challenge opens the app's sign-in dialog");
  await page.run("location.href = '/api/chats'; true");
  await tapView(`${PACKAGE}:id/sign_in_user`);
  adb("shell", "input", "text", user);
  await tapView(`${PACKAGE}:id/sign_in_password`);
  adb("shell", "input", "text", password);
  screenshot("7-sign-in-dialog");
  await tapView("android:id/button1");
  await waitFor(
    "the Engine's answer after signing in",
    async () =>
      (await page.run("location.pathname")) === "/api/chats" &&
      (await page.run("document.body.innerText.trim()")).startsWith("["),
    30_000,
  );
  screenshot("8-signed-in");
}

page.close();
step("passed");
