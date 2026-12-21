// @ts-check
// The Android app on an emulator. No npm dependencies. CI runs it (.github/workflows/mobile-app.yml) after
// scripts/perf/setup-android.sh boots the emulator.
//
//   node mobile/scripts/emulator-smoke.mjs <apk> --remote http://<this machine's network address>:7860 \
//     --user <name> --password <password> --engine http://10.0.2.2:7860 [--out <dir>]
//
// --remote: an Engine with BASIC_AUTH_USER and BASIC_AUTH_PASS set, at an address it counts as another device. The
//   check connects to it, relaunches, tries Back and a link to another site on its login page, then signs in through
//   the app's dialog for an HTTP Basic challenge.
// --engine: the same Engine at an address that needs no login, for the last step: Change server, then the Engine's
//   Home. The emulator reaches this machine at 10.0.2.2, which the Engine sees as a loopback connection relayed with
//   another Host: start it with REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false so that counts as this computer. Home comes last
//   because the emulator stops about a minute after the app draws it (its software GPU; Android Chrome draws the same
//   page there without trouble).
// The page is read through Chrome DevTools, which the debug build opens to adb. Screenshots go to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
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
const { engine, remote, user, password } = values;
if (!apk || !engine || !remote || !user || !password) {
  throw new Error("Usage: emulator-smoke.mjs <apk> --remote <url> --user <name> --password <password> --engine <url>");
}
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

/** @param {Page} page @param {string} origin */
const signInPageLoaded = (page, origin) =>
  page.run(
    `location.origin === ${JSON.stringify(origin)} && location.pathname === '/login' && document.readyState === 'complete'`,
  );

/** Whether the on-screen keyboard is up. */
const keyboardShown = () => /mInputShown=true/.test(adb("shell", "dumpsys", "input_method"));

/** Whether an app's screen is the one in front. @param {string} name the app's package */
const inFront = (name) =>
  new RegExp(`(?:topResumedActivity=|mResumedActivity: )ActivityRecord\\{[^}]* ${name.replaceAll(".", "\\.")}/`).test(
    adb("shell", "dumpsys", "activity", "activities"),
  );
const appInFront = () => inFront(PACKAGE);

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

step("an address that redirects to another site gives an error, and the app stays on the connect screen");
// A server on this machine, which the emulator reaches at --engine's host.
const elsewhere = createServer((_request, response) =>
  response.writeHead(302, { Location: "https://example.com/" }).end(),
);
await new Promise((resolve) => elsewhere.listen(0, "127.0.0.1", () => resolve(undefined)));
elsewhere.unref();
const elsewherePort = /** @type {import("node:net").AddressInfo} */ (elsewhere.address()).port;
await typeAddress(page, `${new URL(engine).hostname}:${elsewherePort}`);
await waitFor("the error", () => page.run("document.getElementById('error').textContent"), 30_000);
assert.match(await page.run("document.getElementById('error').textContent"), /another site/);
assert.ok(appInFront(), "the app is still in front");
elsewhere.close();

step(`connecting to ${remote} (typed without http://), where the Engine wants a login`);
await typeAddress(page, remote.replace(/^http:\/\//, ""));
await waitFor("the Engine's sign-in page", () => signInPageLoaded(page, remote), 120_000);
screenshot("3-engine-sign-in-page");

// The second Back leaves the app only if the connect screen is out of the history.
step("Back goes through the page's history, then leaves the app");
const before = await page.run("location.pathname + location.search");
// The sign-in page focuses its first field, and Back would close the keyboard first.
await page.run("document.activeElement?.blur(); true");
await waitFor("the keyboard to close", () => !keyboardShown(), 15_000);
await sleep(1000);
await page.run("history.pushState({}, '', '/login?mobile-qc=back'); true");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("Back to return", async () => (await page.run("location.pathname + location.search")) === before, 15_000);
assert.ok(appInFront(), "the app is still in front after the first Back");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("Back to leave the app", () => !appInFront(), 15_000);

step("a relaunch goes straight to the Engine");
page.close();
adb("shell", "am", "force-stop", PACKAGE);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
page = await openWebView();
await waitFor("the Engine's sign-in page after a relaunch", () => signInPageLoaded(page, remote), 120_000);
screenshot("4-relaunch");

step("a link to another site opens in the system browser, and the app stays on the Engine");
await page.run("location.href = 'https://example.com/'; true");
// Chrome is the emulator's browser. Its first-run screen opens over whatever starts meanwhile, so it is closed first.
await waitFor("Chrome in front", () => inFront("com.android.chrome"), 30_000);
adb("shell", "am", "force-stop", "com.android.chrome");
adb("shell", "am", "start", "-n", ACTIVITY);
await waitFor("the app back in front", () => appInFront(), 30_000);
assert.equal(await page.run("location.origin"), remote);

step("an HTTP Basic challenge opens the app's sign-in dialog");
await page.run("location.href = '/api/chats'; true");
await tapView(`${PACKAGE}:id/sign_in_user`);
adb("shell", "input", "text", user);
await tapView(`${PACKAGE}:id/sign_in_password`);
adb("shell", "input", "text", password);
screenshot("5-sign-in-dialog");
await tapView("android:id/button1");
await waitFor(
  "the Engine's answer after signing in",
  async () =>
    (await page.run("location.pathname")) === "/api/chats" &&
    (await page.run("document.body.innerText.trim()")).startsWith("["),
  30_000,
);
screenshot("6-signed-in");

step("Change server (the launcher shortcut's intent) opens the connect screen with the saved address");
adb("shell", "am", "start", "-W", "-a", `${PACKAGE}.CHANGE_SERVER`, "-n", ACTIVITY);
await waitFor("the connect screen", () => connectScreenReady(page));
assert.equal(await page.run("document.getElementById('address').value"), remote);
screenshot("7-change-server");

step(`connecting to ${engine}, which needs no login, and seeing the Engine's Home`);
await typeAddress(page, engine);
await waitFor("the Engine's Home", () => engineHomeLoaded(page, engine), 180_000);
screenshot("8-engine-home");
// The emulator's software GPU takes seconds to draw the first frames of Home. A later screenshot, if the emulator
// is still up.
await sleep(15_000);
try {
  screenshot("9-engine-home-later");
} catch (error) {
  console.log(`[mobile-qc] no later screenshot: ${error instanceof Error ? error.message : error}`);
}

step("passed");
try {
  page.close();
} catch {
  // The emulator has gone; its forwarded port went with it.
}
