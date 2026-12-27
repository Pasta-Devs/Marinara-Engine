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
// Then it connects to a stand-in for an Engine whose proxy wants a sign-in on another site (sign-in-sites.mjs), and signs
//   in there inside the app: the bar with the host name, Cancel, Back, a third site, what those pages are refused, a
//   relaunch and an expired session.
// Then it connects to a small site this script serves, as if it were an Engine, and saves files from it: a blob, the
//   same name twice, a link, a page load under /api/ that answers once, a name with a path in it and a data: address.
//   Each must end up in the emulator's Downloads folder with the right name and bytes. A save whose page stops
//   sending pieces must be given up and leave nothing there, and a save must go on after Android froze the app in the
//   background past that wait. Downloads offered by a frame on the same origin and by a frame on another origin must
//   not be saved. The status bar icons must follow the page.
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
import { installApp, pidOf, screenTree, sendAddress } from "./emulator-kit.mjs";
import { PASS_LANGUAGE_SCREEN } from "./interface-cases.mjs";
import { SECRET, signInSites } from "./sign-in-sites.mjs";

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
const screenshot = (name, timeout = 60_000) =>
  writeFileSync(
    join(out, `${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout }),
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
  const pid = await waitFor("the app's process", pidOf);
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
    /**
     * Runs an expression in the frame whose address starts with `start`, in a world of its own, as if the user had
     * tapped in that frame.
     * @param {string} start @param {string} expression
     */
    async inFrame(start, expression) {
      const { frameTree } = await send("Page.getFrameTree", {});
      /** @type {{ frame: { id: string, url: string } }[]} */
      const children = frameTree.childFrames ?? [];
      const frame = children.map((child) => child.frame).find((child) => child.url.startsWith(start));
      if (!frame) throw new Error(`No frame at ${start}`);
      const world = await send("Page.createIsolatedWorld", { frameId: frame.id, worldName: "mobile-qc" });
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        contextId: world.executionContextId,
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
  page.run("location.origin === 'https://localhost' && Boolean(document.documentElement.dataset.view)");

/** @param {Page} page @param {string} address */
async function typeAddress(page, address) {
  await page.run(
    "(() => { const field = document.getElementById('address'); field.value = ''; " +
      "if (document.querySelector('form').hidden) document.getElementById('open-box').click(); field.focus(); })(), true",
  );
  await page.type(address);
  await sendAddress(page);
}

/** @param {Page} page @param {string} origin */
const engineHomeLoaded = (page, origin) =>
  page.run(
    `${PASS_LANGUAGE_SCREEN} location.origin === ${JSON.stringify(origin)} && document.readyState === 'complete' && ` +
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
  const node = new RegExp(`resource-id="${id}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(screenTree());
  if (!node) return null;
  const [left, top, right, bottom] = node.slice(1).map(Number);
  return [String(Math.round((left + right) / 2)), String(Math.round((top + bottom) / 2))];
}

/** @param {string} id */
async function tapView(id) {
  const [x, y] = await waitFor(`the view ${id}`, () => findView(id), 30_000);
  adb("shell", "input", "tap", x, y);
}

/**
 * Types the name and the password into the app's sign-in dialog, and answers once both fields hold them. `input text`
 * can end before a busy emulator has put every character in the field, and some may never get there. So this waits for
 * the text, and clears and types again what a field holds wrongly after 10 seconds, twice at most.
 * @param {string} name @param {string} secret
 */
async function typeSignIn(name, secret) {
  // The screen's tree gives a password as dots, and an empty field's hint as its text.
  const fields = [
    { id: `${PACKAGE}:id/sign_in_user`, text: name, shows: name, holds: "" },
    { id: `${PACKAGE}:id/sign_in_password`, text: secret, shows: "•".repeat(secret.length), holds: "" },
  ];
  let wrong = fields;
  let held = "";
  for (let times = 1; times <= 3; times += 1) {
    for (const field of wrong) {
      // A look after the other field was typed can have found this one right: its text only came late. Typing it again
      // would need another look.
      if (!wrong.includes(field)) continue;
      await tapView(field.id);
      if (times > 1) {
        adb("shell", "input", "keycombination", "KEYCODE_CTRL_LEFT", "KEYCODE_A");
        adb("shell", "input", "keyevent", "KEYCODE_DEL");
      }
      adb("shell", "input", "text", field.text);
      field.holds = "(not seen since it was typed)";
      const typed = () => {
        const xml = screenTree();
        for (const one of fields) one.holds = new RegExp(`text="([^"]*)" resource-id="${one.id}"`).exec(xml)?.[1] ?? "";
        wrong = fields.filter(({ holds, shows }) => holds !== shows);
        return !wrong.includes(field);
      };
      await waitFor("the typed text", typed, 10_000).catch(() => false);
    }
    if (!wrong.length) return;
    held = wrong.map(({ id, holds }) => `${id} holds "${holds}"`).join(" and ");
    step(`typed ${times} of 3 times, but ${held}`);
  }
  throw new Error(`The sign-in dialog does not hold what was typed: ${held}`);
}

/** The message of the app's dialog, or null when none shows. */
const dialogText = () => /text="([^"]*)" resource-id="android:id\/message"/.exec(screenTree())?.[1] ?? null;

/** The files in the emulator's Downloads folder. */
const downloads = () =>
  adb("shell", "ls -1 /sdcard/Download/")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
/** A file's bytes from the emulator's Downloads folder. @param {string} name */
const downloaded = (name) =>
  execFileSync(ADB, ["exec-out", `cat '/sdcard/Download/${name}'`], { maxBuffer: 64e6, timeout: 60_000 });

/**
 * Waits for the app's "Saved" dialog naming a file, checks the file's bytes, then closes the dialog with Close (or
 * opens the file with Open).
 * @param {string} name the name the file should get @param {Buffer} bytes @param {{ open?: boolean }} [options]
 */
async function expectSaved(name, bytes, { open = false } = {}) {
  await waitFor(`the dialog that says ${name} was saved`, () => dialogText()?.includes(name), 60_000);
  const saved = downloaded(name);
  assert.ok(saved.equals(bytes), `${name} holds ${saved.length} bytes that differ from the ${bytes.length} sent`);
  await tapView(open ? "android:id/button1" : "android:id/button2");
  if (!open) await waitFor("the dialog to close", () => dialogText() === null, 15_000);
}

/** How many downloads the app has refused so far (its log). */
/** How many of the app's log lines so far hold a text. @param {string} text */
const logged = (text) => adb("logcat", "-d", "-s", "MarinaraHost:I").split(text).length - 1;
/** How many downloads the app has refused so far. */
const refusals = () => logged("Refused a download");

/** The app's window in the window manager's dump. */
function appWindow() {
  const dump = adb("shell", "dumpsys", "window", "windows");
  const start = dump.indexOf(`${ACTIVITY.replace("/.", `/${PACKAGE}.`)}}`);
  assert.ok(start >= 0, "the app's window is in the window dump");
  const end = dump.indexOf("Window #", start);
  return dump.slice(start, end < 0 ? undefined : end);
}
/** Whether the app's window asks for dark status bar icons, which a light page needs. */
const lightStatusBar = () => /LIGHT_STATUS_BARS/.test(appWindow());

/** Gives the page a background color and the theme-color that names it, as the Engine does. @param {string} color */
const themeColor = (color) =>
  `document.querySelector('meta[name=theme-color]').content = document.body.style.background = ${JSON.stringify(color)}; true`;

/** Has the page download what it made into a blob, the way the Engine's client saves an export. */
const blobDownload = (/** @type {string} */ name, /** @type {string} */ contents) =>
  `(() => { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([${contents}])); ` +
  `link.download = ${JSON.stringify(name)}; link.target = '_blank'; document.body.append(link); link.click(); ` +
  `link.remove(); return true; })()`;
/** Has the page download an address through a link with a download name. */
const linkDownload = (/** @type {string} */ href, /** @type {string} */ name) =>
  `(() => { const link = document.createElement('a'); link.href = ${JSON.stringify(href)}; ` +
  `link.download = ${JSON.stringify(name)}; document.body.append(link); link.click(); link.remove(); return true; })()`;

/**
 * A server on this machine, which the emulator reaches at --engine's host.
 * @param {import("node:http").RequestListener} handler
 * @param {string} [host] another name for it, once `adb reverse` leads the port here
 */
async function serve(handler, host = new URL(/** @type {string} */ (engine)).hostname) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(undefined)));
  server.unref();
  const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
  return { server, origin: `http://${host}:${port}` };
}

step(`installing ${apk}`);
await installApp(apk);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
let page = await openWebView();

step("first launch shows the connect screen");
await waitFor("the connect screen", () => connectScreenReady(page));
assert.equal(await page.run("document.getElementById('address').value"), "");
screenshot("1-connect-screen");

step("the link at its foot shows the third-party notices, and Back returns to the start button as it was");
await page.run(
  "document.getElementById('address').value = 'typed before'; document.getElementById('notices-link').click(); true",
);
await waitFor("the notices", () =>
  page.run("/^@capacitor\\/android \\d/m.test(document.querySelector('#notices:not([hidden]) pre').textContent)"),
);
assert.equal(await page.run("document.documentElement.scrollWidth - innerWidth"), 0, "the page scrolls sideways");
// Back would close the address field's keyboard first.
await waitFor("the keyboard to close", () => !keyboardShown(), 15_000);
await sleep(1000);
screenshot("1b-third-party-notices");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("Back to return", () => page.run("!document.querySelector('main').hidden"), 15_000);
assert.ok(appInFront(), "the app is still in front after Back");
assert.ok(await page.run("document.getElementById('start').offsetHeight > 0"), "the start button shows");
assert.equal(
  await page.run("document.getElementById('address').value"),
  "typed before",
  "the form keeps what was typed",
);

step("an address where nothing answers gives a plain error and a way to retry");
await typeAddress(page, "10.0.2.2:9");
await waitFor("the error", () => page.run("document.getElementById('error').textContent"), 30_000);
assert.match(await page.run("document.querySelector('form [type=submit]').textContent"), /Try again/);
screenshot("2-unreachable");

step("an address that redirects to no web page gives an error, and the app stays on the connect screen");
const nowhere = await serve((_request, response) =>
  response.writeHead(302, { Location: "mailto:mobile-qc@example.com" }).end(),
);
await typeAddress(page, nowhere.origin);
await waitFor("the error", () => page.run("document.getElementById('error').textContent"), 30_000);
assert.match(await page.run("document.getElementById('error').textContent"), /keeps redirecting, or leads nowhere/);
assert.ok(appInFront(), "the app is still in front");
nowhere.server.close();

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
await typeSignIn(user, password);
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

// Each run's files get new names.
const tag = `mobile-qc-${Date.now()}`;

// An Engine behind a proxy that sends visitors to a login page on another host (sign-in-sites.mjs). The emulator's own
// localhost and 127.0.0.1 lead to this machine for these two ports, so each site has a host name of its own.
/** @type {ReturnType<typeof signInSites>} */
let signInListeners;
const gate = await serve((request, response) => signInListeners.engine(request, response));
const login = await serve((request, response) => signInListeners.signIn(request, response), "localhost");
const provider = await serve((request, response) => signInListeners.provider(request, response), "127.0.0.1");
signInListeners = signInSites({ engine: gate.origin, signIn: login.origin, provider: provider.origin }, tag);
const forwarded = [login, provider].map(({ origin }) => `tcp:${new URL(origin).port}`);
for (const port of forwarded) adb("reverse", port, port);

/** The host that the app's sign-in bar names, or null when no bar shows. */
const signInBar = () => {
  const tree = screenTree();
  const name = new RegExp(
    `text="([^"]*)" resource-id="${PACKAGE}:id/sign_in_bar_host"[^>]*content-desc="([^"]*)"`,
  ).exec(tree);
  if (name) assert.equal(name[2], `Signing in at ${name[1]}`, "what TalkBack says for the bar");
  return name?.[1] ?? null;
};
/** @param {string} origin @param {string} path */
const shows = (origin, path) =>
  page.run(
    `location.origin === ${JSON.stringify(origin)} && location.pathname === ${JSON.stringify(path)} && document.readyState === 'complete'`,
  );
/** Waits for a page of the sign-in, and for the bar to name its host. @param {{ origin: string }} site @param {string} path */
async function signInPage(site, path) {
  await waitFor(`the sign-in page ${site.origin}${path}`, () => shows(site.origin, path), 60_000);
  await waitFor("the bar with its host", () => signInBar() === new URL(site.origin).hostname, 15_000);
}
/** Waits for the Engine's page behind the login, with no bar over it. */
async function engineBehindLogin() {
  await waitFor("the page behind the login", () => shows(gate.origin, "/"), 60_000);
  await waitFor("the bar to go", () => signInBar() === null, 15_000);
}
/** Types into the login page and presses one of its buttons. @param {"engine" | "provider"} to */
async function logIn(to) {
  await page.run("document.querySelector('[name=password]').focus(); true");
  await page.type(SECRET);
  await page.run(`document.querySelector('button[value=${to}]').click(); true`);
}
/** How often a sign-in on another site has begun so far. */
const signInsBegun = () => logged("leads to a sign-in on another site");

step(`connecting to ${gate.origin}, whose proxy wants a sign-in on another site, opens that site under the app's bar`);
await typeAddress(page, gate.origin);
await signInPage(login, "/login");
assert.ok(appInFront(), "the app is still in front, not the system browser");
screenshot("7b-sign-in-bar");
const barTop = /\[\d+,(\d+)\]\[\d+,(\d+)\]/.exec(
  new RegExp(`resource-id="${PACKAGE}:id/sign_in_bar_cancel"[^>]*bounds="([^"]*)"`).exec(screenTree())?.[1] ?? "",
);
const pageTop = /class="android\.webkit\.WebView"[^>]*bounds="\[\d+,(\d+)\]/.exec(screenTree())?.[1];
assert.ok(barTop && Number(pageTop) >= Number(barTop[2]), `the page starts below the bar: ${pageTop}, ${barTop?.[2]}`);

step("a sign-in page without colors of its own is white, as in a browser");
const picture = execFileSync(ADB, ["exec-out", "screencap"], { maxBuffer: 64e6, timeout: 60_000 });
const [width, height] = [picture.readUInt32LE(0), picture.readUInt32LE(4)];
// RGBA after the header; the middle of the screen's lower third.
const middle = picture.length - width * height * 4 + (Math.round(height * 0.8) * width + Math.round(width / 2)) * 4;
assert.deepEqual([...picture.subarray(middle, middle + 3)], [255, 255, 255]);

step("in the dark scheme the bar is dark, and in the light one light");
const night = adb("shell", "cmd", "uimode", "night").includes("yes");
for (const [scheme, light] of /** @type {const} */ ([
  ["yes", false],
  ["no", true],
])) {
  adb("shell", "cmd", "uimode", "night", scheme);
  await waitFor(`the ${light ? "light" : "dark"} bar`, () => lightStatusBar() === light, 15_000);
  await sleep(1000);
  assert.equal(signInBar(), "localhost");
  screenshot(`7c-sign-in-bar-${light ? "light" : "dark"}`);
}
adb("shell", "cmd", "uimode", "night", night ? "yes" : "no");

step("the sign-in page gets nothing of the app: no bridge, no channel, no permission, no file and no download");
// Capacitor's bridge, the Engine page's channel and its notifications, and the relay and the channels of the Engine on this phone.
const native = [
  "androidBridge",
  "marinaraAppChannel",
  "MarinaraAndroid",
  "marinaraCoreRelay",
  "marinaraDeviceFiles",
  "marinaraHostHttp",
];
assert.deepEqual(await page.run(`["Capacitor", ...${JSON.stringify(native)}].filter((name) => name in window)`), []);
for (const [what, devices] of [
  ["camera", "{ video: true }"],
  ["microphone", "{ audio: true }"],
]) {
  const refused = logged("Refused a permission during a sign-in");
  const answer = await page.run(
    `navigator.mediaDevices.getUserMedia(${devices}).then(() => 'granted', (error) => error.name)`,
  );
  console.log(`[mobile-qc] the sign-in page's request for the ${what} ended with ${answer}`);
  assert.notEqual(answer, "granted", what);
  assert.ok(answer !== "NotAllowedError" || logged("Refused a permission during a sign-in") > refused, what);
}
assert.equal(
  await page.run(
    "new Promise((done) => navigator.geolocation.getCurrentPosition(() => done('granted'), (error) => done(error.code)))",
  ),
  1,
  "the location is refused (PERMISSION_DENIED)",
);
const filesRefused = logged("Refused a file field during a sign-in");
await page.run("document.getElementById('picker').click(); true");
await waitFor(
  "the app to refuse the file field",
  () => logged("Refused a file field during a sign-in") > filesRefused,
  15_000,
);
assert.ok(appInFront(), "no picker opens");
const downloadsRefused = logged("Refused a download during a sign-in");
await page.run(blobDownload(`${tag}-sign-in.txt`, "'sign-in'"));
await waitFor(
  "the app to refuse the blob",
  () => logged("Refused a download during a sign-in") > downloadsRefused,
  15_000,
);
await page.run("document.getElementById('file').click(); true");
await waitFor(
  "the app to refuse the file",
  () => logged("Refused a download during a sign-in") > downloadsRefused + 1,
  15_000,
);
// The app's own page, which has the bridge, and the link that shows the connect screen are not a sign-in's to open.
for (const own of ["https://localhost/", "marinara-engine-app:change"]) {
  await page.run(`location.href = ${JSON.stringify(own)}; true`);
  await sleep(1500);
  assert.ok(await shows(login.origin, "/login"), `${own} opens nothing`);
}
assert.deepEqual(
  downloads().filter((name) => name.includes(tag)),
  [],
);
assert.equal(dialogText(), null, "no dialog of the app's");

step("Back on the first page of the sign-in shows the connect screen, with the address in its open box");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("the connect screen", () => connectScreenReady(page), 30_000);
assert.equal(await page.run("document.getElementById('address').value"), gate.origin);
assert.equal(await page.run("document.documentElement.dataset.view"), "box");
await waitFor("the bar to go", () => signInBar() === null, 15_000);
assert.ok(appInFront(), "the app is still in front");

step("and so does Cancel");
await sendAddress(page);
await signInPage(login, "/login");
await tapView(`${PACKAGE}:id/sign_in_bar_cancel`);
await waitFor("the connect screen", () => connectScreenReady(page), 30_000);
assert.equal(await page.run("document.getElementById('address').value"), gate.origin);
await waitFor("the bar to go", () => signInBar() === null, 15_000);

step("Back on a later page of the sign-in goes to the page before");
await sendAddress(page);
await signInPage(login, "/login");
await page.run("document.getElementById('help').click(); true");
await signInPage(login, "/help");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await signInPage(login, "/login");

step("a new window of the sign-in opens in place");
await page.run("document.getElementById('window').click(); true");
await signInPage(provider, "/consent");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await signInPage(login, "/login");

step("the sign-in goes on at a third site, and ends on the Engine's page without the bar");
await logIn("provider");
await signInPage(provider, "/consent");
screenshot("7d-sign-in-third-site");
await page.run("document.querySelector('button').click(); true");
await engineBehindLogin();
screenshot("7e-signed-in-elsewhere");

step("a link and a script on the Engine's page still send another site to the system browser");
const begun = signInsBegun();
for (const leave of ["document.getElementById('outside').click()", "location.href = 'https://example.com/'"]) {
  await page.run(`${leave}; true`);
  await waitFor("Chrome in front", () => inFront("com.android.chrome"), 30_000);
  adb("shell", "am", "force-stop", "com.android.chrome");
  adb("shell", "am", "start", "-n", ACTIVITY);
  await waitFor("the app back in front", () => appInFront(), 30_000);
}
assert.ok(await shows(gate.origin, "/"), "the app stays on the Engine");
assert.equal(signInsBegun(), begun);

step("Back from the Engine's page leaves the app, not into the sign-in");
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("Back to leave the app", () => !appInFront(), 15_000);

step("a relaunch opens the Engine without a new sign-in while the proxy's session lasts");
page.close();
adb("shell", "am", "force-stop", PACKAGE);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
page = await openWebView();
await engineBehindLogin();
assert.equal(signInsBegun(), begun);

step("once the session has expired, a request of the page's fails, and the next page load leads to the sign-in");
const expire = (how = "") => fetch(`http://127.0.0.1:${new URL(gate.origin).port}/qc/expire${how}`);
await expire();
assert.equal(await page.run("fetch('/api/chats').then((answer) => answer.status, (error) => error.name)"), "TypeError");
assert.ok(await shows(gate.origin, "/"), "the page stays");
assert.equal(signInBar(), null);
await page.run("location.reload(); true");
await signInPage(login, "/login");
await logIn("engine");
await engineBehindLogin();

step("so does a relaunch, and a sign-in that leads back to a file ends on the Engine's first page");
await expire();
page.close();
adb("shell", "am", "force-stop", PACKAGE);
adb("shell", "am", "start", "-W", "-n", ACTIVITY);
page = await openWebView();
await signInPage(login, "/login");
await logIn("engine");
await engineBehindLogin();
await expire();
await page.run("location.href = '/api/file'; true");
await signInPage(login, "/login");
await logIn("engine");
await engineBehindLogin();
assert.deepEqual(
  downloads().filter((name) => name.includes(tag)),
  [],
);

step("a login page that still knows the person sends them back at once: the page loads, and so does a file");
const ended = () => logged("The sign-in on another site is over");
for (const [address, comes] of /** @type {const} */ ([
  ["/", () => engineBehindLogin()],
  ["/api/file", () => expectSaved(`${tag}-after-sign-in.zip`, Buffer.from("a file")).then(() => engineBehindLogin())],
])) {
  await expire("?remembers");
  const over = ended();
  await page.run(`location.href = ${JSON.stringify(address)}; true`);
  await waitFor("the sign-in to end by itself", () => ended() > over, 30_000);
  await comes();
}

step("a login page that does not load brings the connect screen back, which says so");
await expire("?lost");
await page.run("location.reload(); true");
await waitFor("the connect screen", () => connectScreenReady(page), 30_000);
assert.match(await page.run("document.getElementById('error').textContent"), /^The sign-in page did not load/);
await waitFor("the bar to go", () => signInBar() === null, 15_000);

step("nothing of a sign-in is in the phone's log");
const log = execFileSync(ADB, ["logcat", "-d"], { encoding: "utf8", maxBuffer: 256e6, timeout: 60_000 })
  .split("\n")
  // A debug build logs what the Engine's page writes to its console, and there the web view names where the request led.
  .filter((line) => !line.includes(`Capacitor/Console: File: http://${new URL(gate.origin).hostname}:`))
  .join("\n");
assert.ok(log.includes("leads to a sign-in on another site"), "the log is there");
for (const text of [SECRET, "/login?rd", "/callback", "qc_session"]) {
  assert.ok(!log.includes(text), `the phone's log holds ${text}`);
}
for (const port of forwarded) adb("reverse", "--remove", port);
for (const { server } of [gate, login, provider]) server.close();

// Saving files, on a site that stands in for an Engine.
const blobBytes = Buffer.from(Array.from({ length: 2.5 * 2 ** 20 }, (_, index) => (index * 7 + 3) % 256));
const linkBytes = Buffer.from(Array.from({ length: 300_000 }, (_, index) => (index * 13 + 5) % 256));
const onceBytes = Buffer.from(`${tag}: a file this address gives once`);
let onceRequests = 0;
const other = await serve((_request, response) =>
  response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><p>a frame on another origin</p>"),
);
const site = await serve((request, response) => {
  const path = new URL(request.url ?? "/", "http://site").pathname;
  if (path === "/api/health") return response.writeHead(200, { "Content-Type": "application/json" }).end("{}");
  if (path === "/") {
    return response
      .writeHead(200, { "Content-Type": "text/html" })
      .end(
        '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
          '<meta name="theme-color" content="#121114"><body style="background:#121114">' +
          `<p>save checks</p><iframe src="/frame"></iframe><iframe src="${other.origin}/frame"></iframe>`,
      );
  }
  if (path === "/frame")
    return response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><p>a frame</p>");
  if (path === "/files/link.bin") {
    return response.writeHead(200, { "Content-Type": "application/octet-stream" }).end(linkBytes);
  }
  if (path === "/api/once") {
    onceRequests++;
    if (onceRequests > 1) return response.writeHead(404).end("used up");
    return response
      .writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${tag}-once.zip"`,
      })
      .end(onceBytes);
  }
  response.writeHead(404).end();
});

step(`connecting to ${site.origin}, a site that stands in for an Engine, to save files from it`);
await typeAddress(page, site.origin);
await waitFor(
  "the site's page and its frames",
  () =>
    page.run(
      `location.origin === ${JSON.stringify(site.origin)} && document.readyState === 'complete' && ` +
        "[...document.querySelectorAll('iframe')].length === 2",
    ),
  60_000,
);
await sleep(2000);

step("the page has neither Capacitor's bridge nor the app's channel object");
assert.equal(await page.run("typeof window.Capacitor + ' ' + typeof window.androidBridge"), "undefined undefined");
assert.equal(await page.run("'marinaraAppChannel' in window"), false);
console.log(
  `[mobile-qc] speech recognition in the web view: ${await page.run("typeof (window.SpeechRecognition ?? window.webkitSpeechRecognition)")}`,
);

// The page asks to draw under the bars (viewport-fit=cover), as the Engine does. SystemBars lets it from WebView 140;
// an older one pads the page below the bars, which then sit on the app's dark background and keep light icons.
const webView = Number(/Chrome\/(\d+)/.exec(await page.run("navigator.userAgent"))?.[1]);
const underBars = webView >= 140;
step(
  `the status bar icons follow the page where it draws under them (WebView ${webView}: ${underBars ? "it does" : "it does not"})`,
);
try {
  await waitFor("light icons on the dark page", () => !lightStatusBar(), 15_000);
  const heard = logged("The Engine page is light");
  // The Engine sets theme-color to its background; the body follows here so the screenshot shows a light page.
  await page.run(themeColor("rgb(250, 248, 245)"));
  await waitFor("the app to hear that the page is light", () => logged("The Engine page is light") > heard, 15_000);
  if (underBars) await waitFor("dark icons on the light page", () => lightStatusBar(), 15_000);
  else {
    await sleep(1000);
    assert.equal(lightStatusBar(), false, "light icons on the app's background above the page");
  }
} catch (error) {
  console.log(`[mobile-qc] the app's window:\n${appWindow()}`);
  throw error;
}
screenshot("8-light-page-bars");
await page.run(themeColor("#121114"));
await waitFor("light icons again", () => !lightStatusBar(), 15_000);

step("a 2.5 MiB blob the page downloads is saved in Downloads under the page's name, in pieces");
const blobContents = `Uint8Array.from({ length: ${blobBytes.length} }, (_, index) => (index * 7 + 3) % 256)`;
await page.run(blobDownload(`${tag}-blob.bin`, blobContents));
await waitFor("the saved dialog", () => dialogText(), 60_000);
screenshot("9-saved-dialog");
await expectSaved(`${tag}-blob.bin`, blobBytes);

step("a second file with the same name gets a new name, and the first stays as it was");
await page.run(blobDownload(`${tag}-same.txt`, "'first'"));
await expectSaved(`${tag}-same.txt`, Buffer.from("first"));
await page.run(blobDownload(`${tag}-same.txt`, "'second'"));
await expectSaved(`${tag}-same (1).txt`, Buffer.from("second"));
assert.equal(downloaded(`${tag}-same.txt`).toString(), "first");

step("a link on the Engine's origin downloads with the app's own request, and Open leaves the app for the file");
await page.run(linkDownload("/files/link.bin", `${tag}-link.bin`));
await expectSaved(`${tag}-link.bin`, linkBytes, { open: true });
await waitFor("another app showing the file", () => !appInFront(), 15_000);
adb("shell", "am", "start", "-n", ACTIVITY);
await waitFor("the app back in front", () => appInFront(), 30_000);

step("a page load under /api/ that answers with a file once is saved from that one answer, and the page stays");
await page.run("location.assign('/api/once'); true");
await expectSaved(`${tag}-once.zip`, onceBytes);
assert.equal(onceRequests, 1, "the address was requested once");
assert.equal(await page.run("location.origin + location.pathname"), `${site.origin}/`);

step("a name with a path in it is saved as a plain name in Downloads");
await page.run(blobDownload(`../${tag}-path.txt`, "'path'"));
await expectSaved(`_${tag}-path.txt`, Buffer.from("path"));

step("a data: address the page downloads is saved");
await page.run(linkDownload(`data:text/plain;base64,${Buffer.from("data").toString("base64")}`, `${tag}-data.txt`));
await expectSaved(`${tag}-data.txt`, Buffer.from("data"));

step("a save whose page stops sending pieces is given up after 30 seconds, and nothing of it stays in Downloads");
const gaveUp = logged("Gave up a save");
// The page script reads each piece with FileReader: one that never reads stalls the save after the app opened its file.
await page.run(
  "window.qcReadAsDataURL = FileReader.prototype.readAsDataURL; FileReader.prototype.readAsDataURL = () => {}; true",
);
await page.run(blobDownload(`${tag}-stalled.bin`, "'stalled'"));
await waitFor("the app to give the save up", () => logged("Gave up a save") > gaveUp, 60_000);
await page.run("FileReader.prototype.readAsDataURL = window.qcReadAsDataURL; true");
await waitFor(
  "nothing of the save in Downloads",
  () => !adb("shell", "ls -1a /sdcard/Download/").includes(`${tag}-stalled`),
  15_000,
);
assert.equal(dialogText(), null, "no Saved dialog for a save that was given up");

step("a save goes on after Android froze the app in the background for longer than its 30-second wait");
// The page holds its first read until the test lets it go; later reads go through.
await page.run(
  "(() => { const read = FileReader.prototype.readAsDataURL; FileReader.prototype.readAsDataURL = function (blob) { " +
    "FileReader.prototype.readAsDataURL = read; window.qcRead = () => read.call(this, blob); }; return true; })()",
);
await page.run(blobDownload(`${tag}-frozen.txt`, "'frozen'"));
await waitFor("the app to ask for the first piece", () => page.run("typeof window.qcRead === 'function'"), 30_000);
// Android freezes an app in the background that was not the last one shown (Home never counts as that one).
const app = pidOf();
assert.ok(app, "the app runs");
adb("shell", "am", "start", "-W", "-a", "android.settings.SETTINGS");
adb("shell", "input", "keyevent", "KEYCODE_HOME");
const left = Date.now();
// DevTools answers from the app's own process, so it stops answering while the app is frozen.
async function answers() {
  try {
    await (await fetch(`http://127.0.0.1:${DEVTOOLS_PORT}/json/version`, { signal: AbortSignal.timeout(2000) })).text();
    return true;
  } catch {
    return false;
  }
}
await waitFor("Android to freeze the app", async () => !(await answers()), 20_000);
const frozenAfter = Math.round((Date.now() - left) / 1000);
await sleep(35_000);
assert.equal(await answers(), false, "the app stayed frozen for 35 seconds");
console.log(
  `[mobile-qc] Android froze the app ${frozenAfter} seconds after it left the screen, for 35 seconds; its freezer: ` +
    adb("shell", `cat /sys/fs/cgroup/uid_*/pid_${app}/cgroup.events 2>&1 | tr '\\n' ' '; true`),
);
adb("shell", "am", "start", "-n", ACTIVITY);
await waitFor("the app back in front", () => appInFront(), 30_000);
await sleep(3000);
assert.equal(logged("Gave up a save"), gaveUp + 1, "the save is still on after the app thawed");
await page.run("window.qcRead(); true");
await expectSaved(`${tag}-frozen.txt`, Buffer.from("frozen"));

step("downloads offered by a frame on the same origin and by a frame on another origin are not saved");
const refusedBefore = refusals();
for (const frame of [`${site.origin}/frame`, `${other.origin}/frame`]) {
  await page.inFrame(frame, blobDownload(`${tag}-frame-blob.txt`, "'frame'"));
  await sleep(1000);
  await page.inFrame(frame, linkDownload("/files/link.bin", `${tag}-frame-link.bin`));
  await sleep(1000);
}
// The same-origin frame's two downloads reach the app, which refuses them; Chromium may stop the other frame's first.
await waitFor("the app to refuse the same-origin frame's downloads", () => refusals() - refusedBefore >= 2, 30_000);
await sleep(5000);
console.log(`[mobile-qc] downloads refused: ${refusals() - refusedBefore} of 4 offered by frames`);
assert.deepEqual(
  downloads().filter((name) => name.includes(`${tag}-frame`)),
  [],
);
assert.equal(dialogText(), null, "no dialog for a refused download");

step("the dark connect screen gets light icons back after a light page");
const heardWhite = logged("The Engine page is light");
await page.run(themeColor("#ffffff"));
await waitFor("the app to hear that the page is light", () => logged("The Engine page is light") > heardWhite, 15_000);
if (underBars) await waitFor("dark icons on the light page", () => lightStatusBar(), 15_000);
site.server.close();
other.server.close();
adb("shell", "am", "start", "-W", "-a", `${PACKAGE}.CHANGE_SERVER`, "-n", ACTIVITY);
await waitFor("the connect screen", () => connectScreenReady(page));
assert.equal(await page.run("document.getElementById('address').value"), site.origin);
await waitFor("light icons on the connect screen", () => !lightStatusBar(), 15_000);

step(`connecting to ${engine}, which needs no login, and seeing the Engine's Home`);
await typeAddress(page, engine);
await waitFor("the Engine's Home", () => engineHomeLoaded(page, engine), 180_000);
screenshot("10-engine-home");
// The emulator's software GPU takes seconds to draw the first frames of Home. A later screenshot, if the emulator
// is still up.
await sleep(15_000);
try {
  screenshot("11-engine-home-later", 15_000);
} catch (error) {
  console.log(`[mobile-qc] no later screenshot: ${error instanceof Error ? error.message : error}`);
}

step("passed");
try {
  page.close();
} catch {
  // The emulator has gone; its forwarded port went with it.
}
