// @ts-check
// What Android 17 does differently, on an Android 17 emulator: its local network permission (LocalNetwork.java, #11433),
// and Back, which reaches an app as a gesture's callback and no longer as a key. No npm dependencies. CI runs it
// (.github/workflows/mobile-app.yml, android-17) after scripts/perf/setup-android.sh boots one.
//
//   node mobile/scripts/emulator-local-network.mjs <debug apk> --engine http://10.0.2.2:7860 [--out <dir>]
//
// --engine: an Engine on this machine that needs no login (see emulator-smoke.mjs). The emulator is on 10.0.2.0/24, so
//   to Android this machine is a device on the phone's own network.
// It checks, in this order, with Android's own dialog answered by taps:
// - the connect screen: nothing is asked at install or launch; Connect asks before anything is sent; "Don't allow"
//   gives the message and the button for the settings, and Try again gives them again without the dialog; once the
//   permission is on, Try again opens the Engine without a restart; a launch without the permission asks nothing, and
//   Try again then asks, and Allow opens the Engine;
// - Back, swiped from the screen's edge in an app started from its icon: it closes the connect box and shows the start
//   button, goes through the history of a page in an Engine's place, and on the first page leaves the app, whose process
//   and page are still there when the icon is tapped again;
// - the core's HTTP on the debug build's check page: this phone's own address and a public one ask nothing; two requests
//   at once share one dialog and wait for it, both fail with the message after "Don't allow", and later ones without a
//   dialog; Test connection and a reply in the Engine on the phone say the same; once the permission is on, the same
//   page's next request works; a request that waited is sent after Allow.
// It prints a line per check and writes screenshots to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { strings } from "../connect/strings.mjs";
import {
  ACTIVITY,
  adb,
  ADB,
  forwardDriver,
  HOST,
  installApp,
  lightenDrawing,
  ON_ROAD,
  openPage,
  PACKAGE,
  pidOf,
  ready,
  request,
  screenTree,
  sendAddress,
  sleep,
  startApp,
  state,
  waitFor,
} from "./emulator-kit.mjs";

const PERMISSION = "android.permission.ACCESS_LOCAL_NETWORK";
const APP_ORIGIN = "https://localhost";
const CORE_ORIGIN = "https://marinara-core.invalid";
const DEVTOOLS_PORT = 9347;
/** An answer that waits for no network. The app's own limit for a connection is 10 s. */
const AT_ONCE_MS = 5_000;
/** The start of what the core's requests fail with (res/values/strings.xml, local_network_refused). */
const REFUSED = "Android does not let Marinara Engine reach devices on this network.";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { engine: { type: "string" }, out: { type: "string", default: "/tmp/mobile-qc" } },
});
const [apk] = positionals;
if (!apk || !values.engine) {
  throw new Error("Usage: emulator-local-network.mjs <debug apk> --engine <url> [--out <dir>]");
}
const ENGINE = new URL(values.engine).origin;
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

const say = (/** @type {string} */ line) => console.log(`[local-network] ${line}`);
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `local-network-${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );

// Android

/** The screen in front, such as net.marinaraengine.app/.MainActivity. */
const inFront = () =>
  /topResumedActivity=.*? (\S+\/\S+) /.exec(adb("shell", "dumpsys", "activity", "activities"))?.[1] ?? "";
const asking = () => inFront().includes("GrantPermissionsActivity");
const granted = () => adb("shell", "dumpsys", "package", PACKAGE).includes(`${PERMISSION}: granted=true`);
/** As the switch in Android's settings: the app runs on. */
const allowInSettings = () => adb("shell", "pm", "grant", PACKAGE, PERMISSION);
/** As if the person had never been asked. Android ends the app when it takes a permission away. */
async function forget() {
  adb("shell", "pm", "revoke", PACKAGE, PERMISSION);
  adb("shell", "pm", "clear-permission-flags", PACKAGE, PERMISSION, "user-set", "user-fixed");
  await waitFor("the app to end", () => !pidOf());
}
/** The middle of the view on the screen that has `attribute`, or null. @param {string} attribute */
function middleOf(attribute) {
  const bounds = new RegExp(`${attribute}[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(screenTree());
  if (!bounds) return null;
  const [left = 0, top = 0, right = 0, bottom = 0] = bounds.slice(1).map(Number);
  return [String((left + right) >> 1), String((top + bottom) >> 1)];
}
/**
 * A tap can get lost: some time after its start Android reads its displays again, and drops a touch that is under way
 * then ("dropping inconsistent event" in its log). So this taps again while the dialog stays.
 * @param {"allow" | "deny"} answer @param {string} [picture]
 */
async function answerDialog(answer, picture) {
  await waitFor("Android's dialog", asking, 8_000);
  const button = () => middleOf(`permission_${answer}_button"`);
  let place = /** @type {string[] | null} */ (await waitFor(`the dialog's button to ${answer}`, button));
  if (picture) screenshot(picture);
  let taps = 0;
  await waitFor("the dialog to go", async () => {
    const at = place ?? button();
    place = null;
    // Last before the tap, which would reach the app's own screen once the dialog has gone.
    if (!asking()) return true;
    if (!at) return false;
    adb("shell", "input", "tap", ...at);
    taps += 1;
    return waitFor("an answer to the tap", () => !asking(), 5_000).catch(() => false);
  });
  if (taps > 1) say(`Android's dialog took ${taps} taps: the others got lost`);
}
/** Android's dialog does not come up. @param {string} what */
async function asksNothing(what) {
  for (let look = 0; look < 4; look += 1) {
    assert.ok(!asking(), `${what} does not ask`);
    await sleep(500);
  }
}

// The connect screen

async function openScreen() {
  startApp();
  const screen = await openPage(APP_ORIGIN, DEVTOOLS_PORT);
  await waitFor("the connect screen", () => screen.run("Boolean(document.documentElement.dataset.view)"));
  return screen;
}
const connect = (address = ENGINE) => sendAddress(page, address);
/** What the form says, once it says why it could not connect, and whether it offers the settings. */
const failure = () =>
  waitFor(
    "the connect screen's message",
    () =>
      page.run(`(() => {
        const text = document.getElementById("error").textContent;
        return text && { text, settings: document.getElementById("settings")?.hidden === false };
      })()`),
    20_000,
  );
async function engineOpens(address = ENGINE) {
  page.close();
  const engine = await openPage(address, DEVTOOLS_PORT);
  await waitFor("the Engine's page", () => engine.run("document.readyState === 'complete' && !!document.title"));
  assert.ok(granted());
  return engine;
}

say(`Android ${adb("shell", "getprop", "ro.build.version.release")}, ${lightenDrawing()}`);
assert.ok(Number(adb("shell", "getprop", "ro.build.version.sdk")) >= 37, "this check needs Android 17");

await installApp(apk);
let page = await openScreen();
await asksNothing("a fresh install's first launch");
say("a fresh install asks nothing when it starts");

const refusal = { text: strings.errors.nearby_devices, settings: true };
await connect();
await answerDialog("deny", "1-dialog");
let since = Date.now();
assert.deepEqual(await failure(), refusal);
assert.ok(Date.now() - since < AT_ONCE_MS, `the message took ${Date.now() - since} ms`);
screenshot("2-refused");
say(`Connect asks; after "Don't allow" the screen says why ${Date.now() - since} ms later and offers the settings`);

since = Date.now();
await connect();
assert.deepEqual(await failure(), refusal);
assert.ok(Date.now() - since < AT_ONCE_MS, `the second message took ${Date.now() - since} ms`);
await asksNothing("Try again after a no");
say("Try again says it again, without the dialog");

const pid = pidOf();
await page.run("document.getElementById('settings').click(), true");
await waitFor("Android's settings", () => inFront().startsWith("com.android.settings/"));
await sleep(2_000);
screenshot("3-settings");
allowInSettings();
adb("shell", "input", "keyevent", "KEYCODE_BACK");
await waitFor("the app", () => inFront().startsWith(PACKAGE));
await connect();
page = await engineOpens();
assert.equal(pidOf(), pid, "the app was not started again");
say("the button opens Android's settings; allowed there, Try again opens the Engine in the same process");

page.close();
await forget();
page = await openScreen();
assert.deepEqual(await failure(), refusal);
await asksNothing("a launch that opens the saved address");
say("a launch without the permission says why and asks nothing");

await connect();
await answerDialog("allow");
page = await engineOpens();
await sleep(3_000);
screenshot("4-engine");
page.close();
say("Try again asks, and Allow opens the Engine");

// Back

const [width = 0, height = 0] = (adb("shell", "wm", "size").match(/\d+/g) ?? []).slice(-2).map(Number);
/** @param {number[]} places x and y of the start, x and y of the end, as parts of the screen */
const swipe = (...places) =>
  adb(
    "shell",
    "input",
    "swipe",
    ...places.map((part, at) => String(Math.round(part * (at % 2 ? height : width)))),
    "150",
  );
const swipeBack = () => swipe(0, 0.5, 0.5, 0.5);
const appInFront = () => inFront().startsWith(PACKAGE);
/** The last line in Android's log that says it was asked to start the app. */
const lastStart = () =>
  adb("logcat", "-d", "-b", "system", "-s", "ActivityTaskManager:I")
    .split("\n")
    .findLast((line) => line.includes("START ") && line.includes(`cmp=${ACTIVITY} `));
/**
 * As a person starts it. When Back leaves the app, Android keeps what the launcher started and ends what adb did.
 * A tap can miss: the launcher's window takes none while Android makes it again after a change of the overlays. So this
 * looks for the icon and taps again until Android says that it was asked to start the app, however late it says so. From
 * then on it only waits: an app that is started and does not come to the front fails.
 */
async function tapIcon() {
  const before = lastStart();
  const asked = () => ![undefined, before].includes(lastStart());
  let taps = 0;
  await waitFor("a tap on the app's icon to start it", async () => {
    if (asked()) return true;
    adb("shell", "input", "keyevent", "KEYCODE_HOME");
    await sleep(1_500);
    swipe(0.5, 0.85, 0.5, 0.25);
    await sleep(1_500);
    const icon = middleOf(`text="${strings.title}"`);
    if (asked()) return true;
    if (icon) {
      adb("shell", "input", "tap", ...icon);
      taps += 1;
      if (await waitFor("the start", asked, 10_000).catch(() => false)) return true;
    }
    throw new Error(`${taps} taps, the icon ${icon ? "shows" : "is not there"}, in front is ${inFront()}`);
  });
  if (taps > 1) say(`the app's icon took ${taps} taps: the others missed`);
  await waitFor("the app", () => {
    if (appInFront()) return true;
    throw new Error(`in front is ${inFront()}`);
  });
}

await installApp(apk);
allowInSettings();
adb("shell", "cmd", "overlay", "enable-exclusive", "--category", "com.android.internal.systemui.navbar.gestural");
await tapIcon();
page = await openPage(APP_ORIGIN, DEVTOOLS_PORT);
const view = () => page.run("document.documentElement.dataset.view");
await waitFor("the start button", async () => (await view()) === "start");
await page.run("document.getElementById('open-box').click(), true");
await waitFor("the connect box", async () => (await view()) === "box");
// Back goes to the keyboard as long as its window is there. That comes a moment after the field gets the focus and goes a
// moment after the field loses it. Android's mInputShown says no before the window has gone.
const keyboard = () => /mHasSurface=true/.test(adb("shell", "dumpsys", "window", "InputMethod"));
await waitFor("the keyboard", keyboard);
await page.run("document.activeElement?.blur(), true");
await waitFor("the keyboard to go", () => !keyboard());
await sleep(1_000);
swipeBack();
await waitFor("Back to close the connect box", async () => (await view()) === "start", 15_000);
assert.ok(appInFront(), "the app is still in front");
say("Back closes the connect box and shows the start button");

// A page in an Engine's place: the Engine's own adds to its history by itself while it starts.
const site = createServer((_request, response) =>
  response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><title>In an Engine's place</title>"),
);
await new Promise((resolve) => site.listen(0, "127.0.0.1", () => resolve(undefined)));
const sitePort = /** @type {import("node:net").AddressInfo} */ (site.address()).port;
const standIn = `http://${HOST}:${sitePort}`;
await connect(standIn);
page = await engineOpens(standIn);
await page.run("window.qcSame = true, history.pushState({}, '', '/second'), true");
await sleep(1_000);
swipeBack();
await waitFor("Back to return to the first page", () => page.run("location.pathname === '/'"), 15_000);
assert.ok(appInFront(), "the app is still in front");
await sleep(1_000);
const running = pidOf();
swipeBack();
await waitFor("Back to leave the app", () => !appInFront(), 15_000);
await sleep(2_000);
assert.equal(pidOf(), running, "the app still runs");
await tapIcon();
assert.equal(await page.run("window.qcSame"), true, "the page is the one that was left");
assert.equal(pidOf(), running, "the app was not started again");
page.close();
site.close();
say("Back goes through the history of an Engine's page, then leaves the app, and the icon returns to the same page");

// The core's HTTP

const helpers = `(async () => {
  const { createHostHttp } = await import("/connect/host-http.mjs");
  const http = createHostHttp();
  window.ask = async (url, connectTo, giveUpMs) => {
    const started = Date.now();
    try {
      const reply = await http.request({ url, method: "GET", headers: [], body: null, connectTo, headersTimeoutMs: 0,
        idleTimeoutMs: 0, signal: AbortSignal.timeout(giveUpMs ?? 60_000) });
      return { status: reply.status, text: await new Response(reply.body).text(), ms: Date.now() - started };
    } catch (error) {
      return { code: error.code ?? null, message: error.message, ms: Date.now() - started };
    }
  };
  return true;
})()`;
async function openCheckPage() {
  startApp("--es", "core", "check");
  const check = await openPage(CORE_ORIGIN, DEVTOOLS_PORT);
  await waitFor("the check page's helpers", () => check.run(helpers));
  return check;
}
/** @param {string} url @param {string} connectTo @param {number} [giveUpMs] @returns {Promise<any>} */
const ask = (url, connectTo, giveUpMs) =>
  page.run(`ask(${JSON.stringify(url)}, ${JSON.stringify(connectTo)}, ${giveUpMs})`);
const health = `${ENGINE}/api/health`;
const home = new URL(ENGINE).hostname;
/** @param {any} answer */
const wasRefused = (answer) => {
  assert.equal(answer.code, "EPERM", JSON.stringify(answer));
  assert.ok(answer.message.startsWith(REFUSED), answer.message);
};

await installApp(apk);
const { port } = new URL(ENGINE);
adb("reverse", `tcp:${port}`, `tcp:${port}`);
page = await openCheckPage();
const own = await ask(`http://127.0.0.1:${port}/api/health`, "127.0.0.1");
assert.equal(own.status, 200, JSON.stringify(own));
// An address kept for documentation: nothing answers there.
const elsewhere = ask("http://203.0.113.7/", "203.0.113.7", 4_000);
await asksNothing("a request to a public address");
assert.notEqual((await elsewhere).code, "EPERM");
say("requests to 127.0.0.1 and to a public address ask nothing");

const both = Promise.all([ask(health, home), ask(health, home)]);
await sleep(1_000);
await answerDialog("deny");
since = Date.now();
(await both).forEach(wasRefused);
assert.ok(Date.now() - since < AT_ONCE_MS, `the answer took ${Date.now() - since} ms`);
await asksNothing("the second of two requests");
const later = await ask(health, home);
wasRefused(later);
assert.ok(later.ms < AT_ONCE_MS, `the later request took ${later.ms} ms`);
await asksNothing("a later request");
say(
  `two requests share one dialog and fail with the message after a no, and the next one ${later.ms} ms after its start`,
);
say(`  "${later.message}"`);

page.close();
adb("shell", "am", "force-stop", PACKAGE);
startApp("--es", "core", "start");
forwardDriver();
await waitFor("the core", () => ready(), 120_000);
/** @param {string} path @param {object} body @returns {Promise<string>} */
const post = async (path, body) => {
  const { head, body: reply } = await request({
    method: "POST",
    path,
    headers: [["content-type", "application/json"]],
    body: Buffer.from(JSON.stringify(body)),
  });
  assert.equal(head.status, 200, reply.toString("utf8"));
  return reply.toString("utf8");
};
const connection = JSON.parse(
  await post("/api/connections", {
    name: "Local network check",
    provider: "custom",
    baseUrl: `${ENGINE}/v1`,
    apiKey: "qc-not-a-key",
    model: "qc-model",
  }),
);
const test = JSON.parse(await post(`/api/connections/${connection.id}/test`, {}));
assert.ok(test.message.includes(REFUSED), JSON.stringify(test));
const chat = JSON.parse(
  await post("/api/chats", {
    name: "Local network check",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
  }),
);
const reply = await post("/api/generate", { chatId: chat.id, userMessage: "Hello" });
assert.ok(reply.includes(`{"type":"error","data":"${REFUSED}`), reply);
await asksNothing("the Engine on the phone after a no");
// This is the check that runs on the newest Android, so it also says which road the core's channels take there.
const { roads, webView } = await state();
assert.deepEqual(roads, ON_ROAD, "the roads the core's channels took");
say(
  `with WebView ${webView} the relay goes over ${roads.relay}, the files over ${roads.files}, the HTTP over ${roads.http}`,
);
say("Test connection and a reply in the Engine on the phone say why, without the dialog");
say(`  "${test.message}"`);

adb("shell", "am", "force-stop", PACKAGE);
page = await openCheckPage();
wasRefused(await ask(health, home));
allowInSettings();
const allowed = await ask(health, home);
assert.equal(allowed.status, 200, JSON.stringify(allowed));
say("allowed in the settings, the same page's next request is answered");

page.close();
await forget();
page = await openCheckPage();
const waiting = ask(health, home);
await answerDialog("allow");
const answered = await waiting;
assert.equal(answered.status, 200, JSON.stringify(answered));
await asksNothing("a request after a yes");
say("a request that waited for the answer is sent after Allow");

page.close();
adb("reverse", "--remove", `tcp:${port}`);
say("passed");
process.exit(0);
