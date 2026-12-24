// @ts-check
// The choice between the Engine on this phone and one on another device (#11270), on an emulator. No npm
// dependencies. CI runs it (.github/workflows/mobile-app.yml) after emulator-interface.mjs, which checks the interface
// itself. This one starts the app as a person does, from the launcher, without an adb extra.
//
//   node mobile/scripts/emulator-this-phone.mjs <debug apk> --engine http://10.0.2.2:7860 [--release <apk>] [--out <dir>]
//
// --engine: an Engine on this machine that needs no login (see emulator-smoke.mjs), for the other choice.
// --release: the release build, signed with any key so that the emulator installs it. Without it that part is left out.
// It checks, in this order:
// - a fresh install shows both choices and starts nothing; TalkBack's tree names them; at 360 dp nothing scrolls
//   sideways, in portrait and landscape, light and dark, with the keyboard open;
// - a tap on the phone's button: the Engine's Home, and Home again after the app was killed, without the choices;
// - Change server, then the Engine on this machine: the phone's Engine stops, and neither that Engine's page nor a
//   frame of the app's own page inside it can start it again; the next launch opens that Engine;
// - back to the phone; the renderer ended three times in a row; a start that fails, then the other Engine and back; a
//   WebView that is too old;
// - the release build: an adb extra starts nothing, the button reaches Home, and so does the next launch. Its core's
//   channels go over sockets (CoreSockets.java). It has no driver. The emulator's Android opens every app's web views to
//   DevTools; a phone's keeps a release build's shut.
// The times come from an emulator on a PC processor: they compare runs with each other, not a phone's speed.
// It prints a line per check and writes this-phone.json, the pages' console and screenshots to --out.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { format, strings } from "../connect/strings.mjs";
import {
  ACTIVITY,
  adb,
  ADB,
  driver,
  forwardDriver,
  hasPage,
  homeWatch,
  INTERFACE,
  lightenDrawing,
  openPage,
  PACKAGE,
  ROAD,
  SECRET,
  sleep,
  startApp,
  state,
  waitFor,
} from "./emulator-kit.mjs";

const APP_ORIGIN = "https://localhost";
const DEVTOOLS_PORT = 9346;
const text = strings.phone;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    engine: { type: "string" },
    release: { type: "string" },
    out: { type: "string", default: "/tmp/mobile-qc" },
  },
});
const [apk] = positionals;
if (!apk || !values.engine) {
  throw new Error("Usage: emulator-this-phone.mjs <debug apk> --engine <url> [--release <apk>] [--out <dir>]");
}
const ENGINE = new URL(values.engine).origin;
const out = values.out ?? "/tmp/mobile-qc";
mkdirSync(out, { recursive: true });

const say = (/** @type {string} */ line) => console.log(`[this-phone] ${line}`);
const note = (/** @type {string} */ line) => console.log(`[this-phone]   ${line}`);
/** @type {Record<string, any>} */
const report = { started: new Date().toISOString() };
/** @type {string[]} */
const failures = [];
/** @type {string[]} */
const consoleLines = [];
const save = () => {
  writeFileSync(join(out, "this-phone.json"), `${JSON.stringify({ ...report, failures }, null, 2)}\n`);
  writeFileSync(join(out, "this-phone-console.txt"), `${consoleLines.join("\n")}\n`);
};
/** @param {string} name */
const screenshot = (name) =>
  writeFileSync(
    join(out, `this-phone-${name}.png`),
    execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6, timeout: 60_000 }),
  );
/** @param {unknown} value */
const js = (value) => JSON.stringify(value);

// The app

/** The app as a tap on its icon starts it. @param {string[]} extras */
const launch = (...extras) =>
  startApp("-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER", ...extras);
/** The launcher shortcut. */
const changeServer = () => startApp("-a", `${PACKAGE}.CHANGE_SERVER`);
/** As a person leaves: the app goes to the background, and its process ends later. */
async function kill() {
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  await sleep(6_000);
  page?.close();
  page = undefined;
  adb("shell", "am", "force-stop", PACKAGE);
}
const preferences = () => adb("shell", `run-as ${PACKAGE} cat shared_prefs/host.xml 2>/dev/null; true`);
/** Whether the next launch goes to the Engine on this phone. */
const phoneSaved = () => /name="phone" value="true"/.test(preferences());
/** Whether something listens where the interface would be. */
function interfaceListens() {
  const port = Number(new URL(INTERFACE).port).toString(16).toUpperCase();
  return adb("shell", "cat /proc/net/tcp /proc/net/tcp6")
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .some((fields) => fields[3] === "0A" && fields[1]?.endsWith(`:${port}`));
}

/** @typedef {Awaited<ReturnType<typeof openPage>>} Page */
/** Capacitor's web view through Chrome DevTools: the connect screen or an Engine. @type {Page | undefined} */
let page;
/** @returns {Page} */
const shown = () => {
  if (!page) throw new Error("no page is open");
  return page;
};
/** Attaches to Capacitor's web view, at whichever of its places it is. */
async function attach() {
  page?.close();
  const origin = await waitFor(
    "a page of the app's",
    async () => {
      for (const place of [APP_ORIGIN, INTERFACE, ENGINE]) if (await hasPage(`${place}/`, DEVTOOLS_PORT)) return place;
      return false;
    },
    60_000,
    100,
  );
  page = await openPage(`${origin}/`, DEVTOOLS_PORT, undefined, consoleLines);
  await page.send("Page.enable");
  for (const engine of [INTERFACE, ENGINE]) {
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: homeWatch(engine) });
    await page.run(`${homeWatch(engine)}, true`);
  }
}
/** Waits for an Engine's Home; answers the device's wall clock when it was drawn. @param {string} origin */
const home = (origin) =>
  waitFor(
    `the Home at ${origin}`,
    () => shown().run(`location.origin === ${js(origin)} && window.qcHome`),
    120_000,
    100,
  );

/** What the connect screen shows, once it has drawn the choices. */
const choices = () =>
  waitFor(
    "the choices",
    () =>
      shown().run(`(async () => {
        const [form, panel] = [document.querySelector("form"), document.getElementById("phone")];
        if (location.origin !== ${js(APP_ORIGIN)} || !form || form.hidden || !panel || panel.hidden) return null;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const says = (id) => document.getElementById(id).textContent;
        const start = panel.querySelector("button");
        return {
          heading: says("heading"), text: says("phone-text"), button: start.textContent, off: start.disabled,
          error: says("phone-error"), detail: says("phone-detail"), hint: says("phone-hint"),
          formOff: form.querySelector("button").disabled, formError: says("error"),
          address: document.getElementById("address").value, focus: document.activeElement?.id || document.activeElement?.tagName,
        };
      })()`),
    30_000,
    100,
  );

/**
 * What TalkBack reaches on the screen, through uiautomator: each view's name, state and middle. Android's own "isn't
 * responding" dialog, which a busy emulator may show for another app, is told to wait first.
 */
function views() {
  const file = "/sdcard/this-phone.xml";
  const xml = adb("shell", `rm -f ${file}; uiautomator dump ${file} >/dev/null 2>&1; cat ${file}`);
  const all = [...xml.matchAll(/<node ([^>]*)>/g)].map(([, attributes]) => {
    const get = (/** @type {string} */ name) =>
      (new RegExp(` ${name}="([^"]*)"`).exec(` ${attributes}`)?.[1] ?? "").replaceAll("&amp;", "&");
    const [left = 0, top = 0, right = 0, bottom = 0] = (get("bounds").match(/-?\d+/g) ?? []).map(Number);
    return {
      id: get("resource-id"),
      name: get("text") || get("content-desc"),
      kind: get("class").replace("android.widget.", ""),
      enabled: get("enabled") === "true",
      clickable: get("clickable") === "true",
      at: [String((left + right) >> 1), String((top + bottom) >> 1)],
    };
  });
  const wait = all.find((view) => view.id === "android:id/aerr_wait");
  if (wait) adb("shell", "input", "tap", ...wait.at);
  return wait ? [] : all;
}
/** What TalkBack reaches, once that holds a view of this name: the first look only has the page build its tree. */
const viewsWith = (/** @type {string} */ name) =>
  waitFor(
    `"${name}" on the screen`,
    () => {
      const all = views();
      return all.some((one) => one.name === name) ? all : null;
    },
    60_000,
    500,
  );
/** Taps a view as a finger does. @param {string} name */
async function tap(name) {
  const view = (await viewsWith(name)).find((one) => one.name === name && one.enabled);
  assert.ok(view, `"${name}" can be tapped`);
  adb("shell", "input", "tap", ...view.at);
}

/**
 * Taps the phone's button and waits for Home; answers how long that took. The release build has no driver to ask, and
 * its Engine does not run yet.
 */
async function tapToHome({ button = text.start, release = false } = {}) {
  /**
   * The tap's time and what the screen said then. The page tells them itself: it may be gone soon after the tap.
   * @type {[number, string] | undefined}
   */
  let tapped;
  shown().on(({ method, params }) => {
    if (method === "Runtime.bindingCalled" && params.name === "qcTapped") tapped = JSON.parse(params.payload);
  });
  await shown().send("Runtime.addBinding", { name: "qcTapped" });
  await shown().run(`(() => {
    let down = 0;
    addEventListener("pointerdown", () => { down = Date.now(); }, true);
    addEventListener("click", () => qcTapped(JSON.stringify([down, document.getElementById("phone-status").textContent])));
  })(), true`);
  const running = !release && (await state()).core;
  await tap(button);
  const [down, said] = await waitFor("the tap", () => tapped, 10_000, 50);
  if (!running) assert.equal(said, text.starting, "the screen says that the Engine is starting");
  const drawn = await home(INTERFACE);
  if (!release) await waitFor("the choice to be saved", phoneSaved, 5_000);
  return drawn - down;
}

/** One part of the check. When it fails the run goes on from the choices, and fails at its end. @param {string} title @param {() => Promise<void>} run */
async function part(title, run) {
  say(title);
  try {
    await run();
  } catch (error) {
    failures.push(`${title}: ${error instanceof Error ? error.message : error}`);
    note(`FAILED: ${error instanceof Error ? error.stack : error}`);
    try {
      screenshot(`failed-${failures.length}`);
      note(
        js(
          views()
            .map((one) => one.name)
            .filter(Boolean),
        ).slice(0, 2_000),
      );
      note(js(await state()).slice(0, 4_000));
      page?.close();
      page = undefined;
      adb("shell", "am", "force-stop", PACKAGE);
      changeServer();
      forwardDriver();
      await attach();
      await choices();
    } catch (after) {
      note(`the app did not come back: ${after}`);
    }
  }
  save();
}

// The run

report.screen = lightenDrawing();
// 540 pixels across at 240 a inch: 360 dp, the narrowest phone in use.
adb("shell", "wm", "density", "240");
adb("logcat", "-c");
try {
  adb("uninstall", PACKAGE);
} catch {
  // It was not installed.
}
adb("install", apk);

await part("a fresh install offers this phone first, and an Engine on another device second", async () => {
  launch();
  forwardDriver();
  await attach();
  const first = await choices();
  note(js(first));
  assert.deepEqual(
    { ...first, text: "" },
    {
      heading: text.heading,
      text: "",
      button: text.start,
      off: false,
      error: "",
      detail: "",
      hint: text.hint,
      formOff: false,
      formError: "",
      address: "",
      focus: "BODY",
    },
  );
  assert.ok(!/mInputShown=true/.test(adb("shell", "dumpsys", "input_method")), "no keyboard covers the choices");
  const now = await state();
  report.webView = now.webView;
  assert.equal(now.core, false, "nothing starts without a tap");
  assert.equal(interfaceListens(), false);
  const reached = (await viewsWith(text.start)).filter((one) => one.name || one.kind === "EditText");
  note(`TalkBack reaches: ${reached.map((one) => `${one.kind} "${one.name}"`).join(", ")}`);
  for (const [name, kind] of [
    [text.start, "Button"],
    [strings.connect, "Button"],
    [text.title, ""],
    [text.otherTitle, ""],
  ]) {
    const found = reached.find((one) => one.name === name);
    assert.ok(found?.enabled, `TalkBack reaches "${name}"`);
    if (kind) assert.ok(found.kind === kind && found.clickable, `"${name}" is a button`);
  }
  assert.ok(
    reached.some((one) => one.kind === "EditText"),
    "and the address field",
  );
});

await part("the layout at 360 dp", async () => {
  /** @type {Record<string, any>} */
  const seen = {};
  const measure = async (/** @type {string} */ name) => {
    await sleep(1_200);
    seen[name] = await shown().run(`(() => {
      const at = scrollY;
      scrollTo(200, at);
      const wide = [...document.querySelectorAll("main *")].filter((one) => one.getClientRects().length &&
        (one.getBoundingClientRect().left < 0 || one.getBoundingClientRect().right > innerWidth + 0.5));
      const answer = { width: innerWidth, height: innerHeight, pageWidth: document.documentElement.scrollWidth,
        scrolled: scrollX, wide: wide.map((one) => one.id || one.tagName) };
      scrollTo(0, at);
      return answer;
    })()`);
    screenshot(name);
    const { width, pageWidth, scrolled, wide } = seen[name];
    assert.ok(pageWidth <= width && scrolled === 0 && !wide.length, `${name} scrolls sideways: ${js(seen[name])}`);
  };
  const keyboard = () => /mInputShown=true/.test(adb("shell", "dumpsys", "input_method"));
  adb("shell", "settings put system accelerometer_rotation 0");
  try {
    for (const [name, rotation] of /** @type {const} */ ([
      ["portrait", 0],
      ["landscape", 1],
    ])) {
      adb("shell", `settings put system user_rotation ${rotation}`);
      await waitFor(name, () => shown().run(`(innerWidth < innerHeight) === ${rotation === 0}`), 20_000);
      for (const night of ["no", "yes"]) {
        adb("shell", "cmd", "uimode", "night", night);
        await measure(`1-${name}-${night === "yes" ? "dark" : "light"}`);
      }
      await shown().run(`document.getElementById("address").scrollIntoView({ block: "center" }), true`);
      const field = await waitFor("the address field", () => views().find((one) => one.kind === "EditText"), 30_000);
      adb("shell", "input", "tap", ...field.at);
      await waitFor("the keyboard", keyboard, 20_000);
      await measure(`1-${name}-keyboard`);
      const { top, bottom, height } = await shown().run(`(() => {
        const { top, bottom } = document.getElementById("address").getBoundingClientRect();
        return { top, bottom, height: innerHeight };
      })()`);
      assert.ok(top >= 0 && bottom <= height, `${name}: the field is at ${top} to ${bottom} of ${height}`);
      adb("shell", "input", "keyevent", "KEYCODE_BACK");
      await waitFor("the keyboard to go", () => !keyboard(), 20_000);
      await shown().run(`document.activeElement.blur(), scrollTo(0, 0), true`);
    }
  } finally {
    adb("shell", "cmd uimode night no; settings put system user_rotation 0");
  }
  await waitFor("portrait", () => shown().run("innerWidth < innerHeight"), 20_000);
  report.layout = seen;
  note(js(seen));
  assert.equal(seen["1-portrait-light"].width, 360);
});

await part("a tap starts the Engine on this phone, and the next launch goes straight to it", async () => {
  report.firstTapToHomeMs = await tapToHome();
  await sleep(1_500);
  screenshot("2-first-home");
  note(`tap to Home, on empty files: ${report.firstTapToHomeMs} ms`);
  const reach = await shown().run(
    `["Capacitor", "androidBridge", "marinaraCoreRelay"].filter((name) => name in window)`,
  );
  assert.deepEqual(reach, [], "the interface's page has no way to call the app's plugin");

  await kill();
  launch();
  forwardDriver();
  await attach();
  /** When the connect screen began to load, by the device's clock. */
  const screenAt = await shown().run("performance.timeOrigin");
  // The screen may still be loading when the driver attaches, and it says what it does only once the app has answered
  // it. Read it when it shows the choices or says something, whichever comes first.
  const seen = await waitFor(
    "the connect screen to show the choices or say what it does",
    () =>
      shown().run(`(() => {
        if (location.origin !== ${js(APP_ORIGIN)}) return location.origin;
        const [form, panel, status] = ["form", "#phone", "#status"].map((name) => document.querySelector(name));
        if (!form || !panel || !status) return null;
        const choices = !form.hidden || !panel.hidden;
        return choices || status.textContent ? { choices, status: status.textContent } : null;
      })()`),
    30_000,
    50,
  );
  screenshot("3-relaunch-starting");
  const drawn = await home(INTERFACE);
  const [{ processStartedAt, roads }, { wall, now }] = [await state(), await driver({ cmd: "clock" })];
  assert.deepEqual([roads.relay, roads.files], [ROAD, ROAD], "the roads the core's channels took");
  const started = processStartedAt + wall - now;
  report.relaunch = {
    seen,
    processToScreenMs: Math.round(screenAt - started),
    processToHomeMs: Math.round(drawn - started),
  };
  screenshot("3-relaunch-home");
  note(`the next launch: ${js(report.relaunch)}`);
  assert.deepEqual(seen, { choices: false, status: text.starting }, "the choices stay hidden while it starts");

  changeServer();
  const again = await choices();
  note(js(again));
  assert.equal(again.error + again.formError + again.address, "", "Change server shows the choices, and no error");
  const { cookies } = await shown().send("Network.getCookies", { urls: [`${INTERFACE}/`] });
  assert.ok(!cookies.some((/** @type {{ name: string }} */ cookie) => cookie.name === SECRET), "the secret has gone");
});

await part("this phone again while its Engine still runs, then the Engine on the other device", async () => {
  await choices();
  report.warmTapToHomeMs = await tapToHome();
  note(`tap to Home, with the Engine running: ${report.warmTapToHomeMs} ms`);
  changeServer();
  await choices();
  const address = new URL(ENGINE).host;
  await shown().run(`document.getElementById("address").focus(), true`);
  await shown().send("Input.insertText", { text: address });
  await tap(strings.connect);
  await home(ENGINE);
  screenshot("4-other-engine");
  await waitFor("the phone's Engine to stop", async () => !(await state()).core && !phoneSaved(), 20_000);
  assert.match(preferences(), new RegExp(`>${ENGINE}<`));

  // That Engine's own page, then the connect screen in a frame of it, which only a page without a policy may have.
  const bridges = `["Capacitor", "androidBridge"].filter((name) => name in window)`;
  assert.deepEqual(await shown().run(bridges), [], "another Engine's page has no way to call the app's plugin");
  await shown().send("Page.setBypassCSP", { enabled: true });
  await shown().send("Page.reload");
  await sleep(1_000);
  await home(ENGINE);
  await shown().run(`new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.onload = () => resolve(true);
    frame.src = ${js(`${APP_ORIGIN}/`)};
    document.body.append(frame);
  })`);
  const inFrame = await shown().inFrame(
    `${APP_ORIGIN}/`,
    `(async () => {
      const call = { callbackId: "9001", pluginId: "Host", methodName: "startOnPhone", options: {} };
      if ("androidBridge" in window) androidBridge.postMessage(JSON.stringify(call));
      const asked = window.Capacitor?.nativePromise?.("Host", "startOnPhone", {}).then(() => "answered", String);
      const nothing = new Promise((resolve) => setTimeout(resolve, 4000, "no answer"));
      return { bridges: ${bridges}, answer: await Promise.race([asked ?? nothing, nothing]) };
    })()`,
  );
  report.frame = inFrame;
  note(`the connect screen in a frame of that page: ${js(inFrame)}`);
  assert.ok(inFrame, "the frame loaded");
  assert.notEqual(inFrame.answer, "answered");
  assert.equal((await state()).core, false, "a frame starts nothing");
  await shown().send("Page.setBypassCSP", { enabled: false });
  // The page leads the web view to the connect screen itself, which waits for a tap.
  await shown().run(`location.assign("${APP_ORIGIN}/"), true`);
  await choices();
  await sleep(3_000);
  assert.equal((await state()).core, false, "the connect screen starts nothing without a tap");
  assert.equal(phoneSaved(), false);

  await kill();
  launch();
  forwardDriver();
  await attach();
  await home(ENGINE);
  assert.equal((await state()).core, false, "the next launch goes to the other device's Engine alone");
  changeServer();
  assert.equal((await choices()).address, ENGINE, "its address is still there");
});

await part("back to this phone, with data; then the web views' process ends three times in a row", async () => {
  await choices();
  assert.equal((await state()).core, false);
  report.coldTapToHomeMs = await tapToHome();
  note(`tap to Home, with data and the Engine not running: ${report.coldTapToHomeMs} ms`);
  for (let death = 1; death <= 3; death += 1) {
    assert.equal((await driver({ cmd: "killRenderer" })).terminated, true);
    page?.close();
    page = undefined;
    await sleep(1_500);
    await attach();
    if (death < 3) await home(INTERFACE);
  }
  const stopped = await choices();
  screenshot("5-crashed");
  note(js(stopped));
  assert.equal(stopped.error, text.errors.crashed);
  assert.equal(stopped.button, strings.retry);
  assert.equal((await state()).core, false, "it waits for a tap");
  await tapToHome({ button: strings.retry });
});

await part("a start that fails says why, and Try again starts it", async () => {
  await kill();
  const files = (/** @type {string} */ command) => adb("shell", `run-as ${PACKAGE} sh -c '${command}'`);
  // The folder of the Engine's data cannot be made while a file has its name.
  files("mv files/engine files/engine-away && touch files/engine");
  try {
    launch();
    forwardDriver();
    await attach();
    const failed = await choices();
    screenshot("6-start-failed");
    note(js(failed));
    assert.equal(failed.error, text.errors.start_failed);
    assert.ok(failed.detail.length > format(text.detail, { detail: "" }).length, "with what the Engine said");
    assert.equal(failed.button, strings.retry);
    assert.ok(!failed.off && !failed.formOff, "both choices can be used");
    // The other choice, and back while the folder still cannot be made.
    await shown().run(`document.querySelector("form button").scrollIntoView({ block: "center" }), true`);
    await tap(strings.connect);
    await home(ENGINE);
    await waitFor("the core that failed to go", async () => !(await state()).core, 20_000);
    changeServer();
    await choices();
    await tap(text.start);
    await waitFor("the reason again", async () => (await choices()).error === text.errors.start_failed, 30_000);
  } finally {
    files("if [ -f files/engine ]; then rm files/engine; fi; mv files/engine-away files/engine");
  }
  await tapToHome({ button: strings.retry });
});

await part("a phone whose WebView is too old", async () => {
  await kill();
  launch("--ei", "coreFloor", "999");
  forwardDriver();
  await attach();
  const off = await choices();
  screenshot("7-too-old");
  note(js(off));
  assert.ok(off.off, "its choice is switched off");
  assert.match(off.text, /999 or newer/);
  assert.equal(off.hint + off.error, "");
  const button = (await viewsWith(text.start)).find((one) => one.name === text.start);
  assert.equal(button?.enabled, false, "TalkBack reaches the choice and says that it is off");
  const answer = await shown().run(`Capacitor.nativePromise("Host", "startOnPhone", {})`);
  assert.equal(answer.error, "start_failed", "and the app refuses the call as well");
  assert.equal((await state()).core, false);
  await tap(strings.connect);
  await home(ENGINE);
  note("the other device's Engine opens there");
});

const { release } = values;
if (release) {
  await part("the release build: only the button starts the Engine on this phone", async () => {
    page?.close();
    page = undefined;
    adb("uninstall", PACKAGE);
    adb("logcat", "-c");
    adb("install", release);
    // The extra that starts the core in a debug build.
    launch("--es", "core", "interface");
    await attach();
    await choices();
    await sleep(5_000);
    await choices();
    assert.equal(interfaceListens(), false, "the debug build's extra starts nothing");
    assert.ok(!adb("shell", "cat /proc/net/unix").includes("app.core-driver"), "it has no driver");
    report.releaseTapToHomeMs = await tapToHome({ release: true });
    await sleep(1_500);
    screenshot("8-release-home");
    note(`tap to Home, on empty files: ${report.releaseTapToHomeMs} ms`);

    await kill();
    launch();
    await attach();
    await home(INTERFACE);
    await sleep(1_500);
    screenshot("9-release-relaunch");
    changeServer();
    await choices();
    note("the next launch went to Home, and Change server showed both choices");
    // The app's log says which road each channel took. A release build has no switch for the sockets.
    const roads = adb("logcat", "-d", "-s", "MarinaraCore:I")
      .split("\n")
      .flatMap((line) => /The core's (relay|files) goes over (.*)$/.exec(line.trim())?.slice(1) ?? []);
    note(`its core: ${roads.join(", ")}`);
    assert.ok(roads.includes("relay") && roads.includes("files"), "the log names the roads");
    const off = roads.filter((one) => !["relay", "files", "a socket"].includes(one));
    assert.deepEqual(off, [], "every start took the sockets");
  });
  adb("uninstall", PACKAGE);
}

page?.close();
if (!release) adb("shell", "am", "force-stop", PACKAGE);
report.finished = new Date().toISOString();
save();
if (failures.length) {
  console.error(`::error::${failures.length} checks failed: ${failures.join("; ")}`);
  process.exit(1);
}
say("passed");
