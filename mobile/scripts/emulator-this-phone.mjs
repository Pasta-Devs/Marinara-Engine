// @ts-check
// The choice between the Engine on this phone and one on another device (#11270), on an emulator. No npm
// dependencies. CI runs it (.github/workflows/mobile-app.yml) after emulator-interface.mjs, which checks the interface
// itself. This one starts the app as a person does, from the launcher, without an adb extra.
//
//   node mobile/scripts/emulator-this-phone.mjs <debug apk> --engine http://10.0.2.2:7860 [--release <apk>] [--out <dir>]
//
// --engine: an Engine on this machine that needs no login (see emulator-smoke.mjs), for the other choice.
// --release: the release build, signed with any key so that the emulator installs it. Without it that part is left out.
// mobile/README.md, "Testing the choice", describes the checks. The emulator's Android opens every app's web views to
// DevTools, the release build's too; a phone's keeps a release build's shut.
//
// The times come from an emulator on a PC processor: they compare runs with each other, not a phone's speed.
// It prints a line per check and writes this-phone.json, the pages' console and screenshots to --out, and after a failure
// the whole tree that TalkBack gets, beside the screenshot (this-phone-failed-<n>.xml).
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
  allowLocalNetwork,
  answerQuestion,
  asked,
  ASKS_TO_NOTIFY,
  closeWelcomes,
  driver,
  forwardDriver,
  homeWatch,
  installApp,
  INTERFACE,
  lightenDrawing,
  openPage,
  PACKAGE,
  passFirstStart,
  pidOf,
  replyNotifications,
  ROAD,
  SECRET,
  sendMessage,
  sleep,
  startApp,
  startProvider,
  state,
  waitFor,
} from "./emulator-kit.mjs";
import {
  api,
  click as clickOne,
  MESSAGE_BOX,
  NOTIFICATION_TEXTS,
  openReplySwitch,
  replySwitch,
  tapReplySwitch,
} from "./interface-cases.mjs";

const APP_ORIGIN = "https://localhost";
const DEVTOOLS_PORT = 9346;
/** The address of the client's link that shows the connect screen (packages/client/src/lib/phone-app.ts). */
const CHANGE = "marinara-engine-app:change";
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

const LAUNCHER = ["-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER"];
/** The app as a tap on its icon starts it. @param {string[]} extras */
const launch = (...extras) => startApp(...LAUNCHER, ...extras);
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
/** Attaches to Capacitor's web view, at whichever of its places it is. @param {string} [closed] the page of one that goes */
async function attach(closed) {
  page?.close();
  const places = [APP_ORIGIN, INTERFACE, ENGINE].map((origin) => `${origin}/`);
  page = await openPage(places, DEVTOOLS_PORT, closed, consoleLines);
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

/** What the connect screen shows, once it shows the start button or the connect box. */
const choices = () =>
  waitFor(
    "the start button or the connect box",
    () =>
      shown().run(`(async () => {
        const { view } = document.documentElement.dataset;
        if (location.origin !== ${js(APP_ORIGIN)} || !view) return null;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const says = (id) => document.getElementById(id).textContent;
        const start = document.getElementById("start");
        return {
          view, button: start.textContent, off: start.hasAttribute("aria-disabled"),
          error: says("phone-error"), detail: says("phone-detail"), needs: says("needs"),
          formError: says("error"), address: document.getElementById("address").value,
          back: !document.getElementById("back").hidden,
          focus: document.activeElement?.id || document.activeElement?.tagName,
        };
      })()`),
    30_000,
    100,
  );
/** Taps the small text under the start button, when that shows. */
async function openBox() {
  if ((await choices()).view === "start") await tap(text.connect);
  await waitFor("the connect box", async () => (await choices()).view === "box", 10_000);
}
/** Types an address into the connect box and taps Connect. */
async function connectTo(/** @type {string} */ address) {
  await openBox();
  await shown().run(
    `(() => { const field = document.getElementById("address"); field.value = ""; field.focus(); })(), true`,
  );
  await shown().send("Input.insertText", { text: address });
  await tap(strings.connect);
}
/** Whether the keyboard is up. */
const keyboard = () => /mInputShown=true/.test(adb("shell", "dumpsys", "input_method"));
const pressBack = () => adb("shell", "input", "keyevent", "KEYCODE_BACK");
const inFront = () =>
  new RegExp(`topResumedActivity=.*${PACKAGE}/`).test(adb("shell", "dumpsys", "activity", "activities"));

/** Whether the app is among the recent ones. */
const isRecent = () => new RegExp(`Recent #\\d+: .*${PACKAGE}`).test(adb("shell", "dumpsys", "activity", "recents"));

/** The tree of the screen that TalkBack gets too, as uiautomator writes it. */
function tree() {
  const file = "/sdcard/this-phone.xml";
  return adb("shell", `rm -f ${file}; uiautomator dump ${file} >/dev/null 2>&1; cat ${file}`);
}
/**
 * What TalkBack reaches on the screen: each view's name, state and middle. Android's own "isn't responding" dialog, which
 * a busy emulator may show for another app, is told to wait first.
 */
function views(xml = tree()) {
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
/** The names of the buttons, links and fields that TalkBack reaches, once it reaches `name`. */
async function reached(/** @type {string} */ name) {
  const all = (await viewsWith(name)).filter((one) => one.name || one.kind === "EditText");
  note(`TalkBack reaches: ${all.map((one) => `${one.kind} "${one.name}"`).join(", ")}`);
  return all.filter((one) => one.clickable).map((one) => (one.kind === "EditText" ? "the field" : one.name));
}
/** What reached() answers while the connect box shows. */
const CONTROLS = [
  strings.back,
  "the field",
  strings.scan.label,
  strings.connect,
  strings.hintLink,
  strings.privacy,
  strings.notices.title,
];
/** Taps a view as a finger does. @param {string} name */
async function tap(name) {
  const view = (await viewsWith(name)).find((one) => one.name === name && one.enabled);
  assert.ok(view, `"${name}" can be tapped`);
  adb("shell", "input", "tap", ...view.at);
}

/**
 * Taps the start button, behind the box when that shows, and waits for Home; answers how long that took. The release
 * build has no driver to ask, and its Engine does not run yet.
 */
async function tapToHome({ button = text.start, release = false } = {}) {
  if ((await choices()).view === "box") await tap(strings.back);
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
    addEventListener("click", () => qcTapped(JSON.stringify([down, document.getElementById("status").textContent])));
  })(), true`);
  const running = !release && (await state()).core;
  await tap(button);
  const [down, said] = await waitFor("the tap", () => tapped, 10_000, 50);
  if (!running) assert.equal(said, text.starting, "the screen says that the Engine is starting");
  const drawn = await home(INTERFACE);
  if (!release) await waitFor("the choice to be saved", phoneSaved, 5_000);
  return drawn - down;
}

/** One part of the check. When it fails the run goes on from the connect screen, and fails at its end. @param {string} title @param {() => Promise<void>} run */
async function part(title, run) {
  say(title);
  try {
    await run();
  } catch (error) {
    failures.push(`${title}: ${error instanceof Error ? error.message : error}`);
    note(`FAILED: ${error instanceof Error ? error.stack : error}`);
    try {
      screenshot(`failed-${failures.length}`);
      const xml = tree();
      writeFileSync(join(out, `this-phone-failed-${failures.length}.xml`), xml);
      note(
        js(
          views(xml)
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

// Settings > Advanced, in an Engine's own page

/** Clicks what is named so in the page, once it is there. @param {string} what @param {string} name */
const click = (what, name) =>
  waitFor(
    `"${name}"`,
    () =>
      shown().run(`(() => {
        const one = [...document.querySelectorAll(${js(what)})].find((one) => one.getClientRects().length &&
          (one.getAttribute("aria-label") || one.innerText).trim() === ${js(name)});
        one?.click();
        return Boolean(one);
      })()`),
    30_000,
    100,
  );
/** Makes a chat in the Engine that shows, opens it, and opens Settings > Advanced over it. Answers the chat's id. */
async function openAdvanced(/** @type {string} */ origin) {
  // The tutorial of a first visit closes whatever chat is open, and a question comes after it.
  await waitFor(
    "the end of the tutorial",
    () =>
      shown().run(`(() => {
        [...document.querySelectorAll("button")].find((one) => ["Skip tutorial", "No"].includes(one.innerText.trim()))?.click();
        const state = JSON.parse(localStorage.getItem("marinara-engine-ui"))?.state;
        return state?.hasCompletedOnboarding === true && state.aiIntroduction?.status !== "new";
      })()`),
    60_000,
    250,
  );
  const id = await shown().run(`fetch("/api/chats", {
    method: "POST",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ name: "A draft", mode: "roleplay", characterIds: [] }),
  }).then((answer) => answer.json()).then((chat) => (localStorage.setItem("marinara-active-chat-id", chat.id), chat.id))`);
  await shown().send("Page.reload");
  await sleep(1_000);
  await waitFor(
    "the chat's message box",
    () => shown().run(`location.origin === ${js(origin)} && Boolean(document.querySelector("textarea"))`),
    120_000,
  );
  await click("button", "More");
  await click("[role=menuitem]", "Settings");
  await click("[role=tab]", "Advanced");
  await click("button", "All settings");
  return id;
}
/**
 * The buttons that close what the client opens by itself, by name. The last one closes the help of a first chat. That
 * help can lie over Settings here, because a click by script reaches a button under it, and then it takes every tap.
 */
const CLOSE = js([
  "Skip tutorial",
  "No",
  "Got it",
  "Keep it",
  "Tap a section you want to learn more about or this button to exit the help overlay.",
]);
/** The section's link, in view with no welcome over it: its name and middle, in the page's pixels. */
const changeLink = () =>
  waitFor(
    "the link to another Engine",
    () =>
      shown().run(`(async () => {
        const welcome = [...document.querySelectorAll("button")].find((one) =>
          one.getClientRects().length && ${CLOSE}.includes(one.innerText.trim()));
        if (welcome) return welcome.click(), null;
        const link = document.querySelector('a[href="${CHANGE}"]');
        if (!link) return null;
        link.scrollIntoView({ block: "center" });
        await new Promise((resolve) => setTimeout(resolve, 500));
        const box = link.getBoundingClientRect();
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        return link.contains(document.elementFromPoint(x, y)) && { name: link.innerText.trim(), x, y };
      })()`),
    30_000,
    250,
  );
/** Taps the page there. Both halves go out together: on a busy computer the second could come late, as a long press. */
const tapAt = (/** @type {{ x: number, y: number }} */ { x, y }) =>
  Promise.all([
    shown().send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }),
    shown().send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }),
  ]);
/** Types a draft in the chat under Settings, and taps the link at once, before the client would have saved it. */
async function typeAndTap(/** @type {string} */ draft, /** @type {{ x: number, y: number }} */ link) {
  await shown().run(`(() => {
    const box = document.querySelector("textarea");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, ${js(draft)});
    box.dispatchEvent(new Event("input", { bubbles: true }));
  })(), true`);
  await tapAt(link);
}
const draftOf = (/** @type {string} */ id) =>
  shown().run(
    `Object.fromEntries(JSON.parse(localStorage.getItem("marinara-input-drafts") || "[]"))[${js(id)}] ?? null`,
  );

// The run

report.screen = lightenDrawing();
// 540 pixels across at 240 a inch: 360 dp, the narrowest phone in use.
adb("shell", "wm", "density", "240");
adb("logcat", "-c");
await installApp(apk);
allowLocalNetwork();

await part("a fresh install shows one button, and the connect box in its place after a tap", async () => {
  launch();
  forwardDriver();
  await attach();
  const asksAge = () =>
    waitFor("the question for the age", () =>
      shown().run(`Boolean(document.querySelector("#first:not([hidden]) #age:not([hidden])"))`),
    );
  const showsTerms = () => shown().run(`!document.getElementById("terms").hidden`);
  await asksAge();
  assert.ok(isRecent(), "an app that runs is among the recent ones");
  assert.equal(await shown().run("document.documentElement.dataset.view ?? ''"), "", "nothing else is on the screen");
  screenshot("0-age");
  await tap(strings.first.age.no);
  await waitFor("the app to close", () => !inFront(), 20_000);
  assert.ok(!isRecent(), "the recent apps show it no longer");
  const { id: closed } = shown();
  launch();
  await attach(closed);
  await asksAge();
  assert.ok(!preferences().includes("adultAt"), "nothing is kept of a No");
  await tap(strings.first.age.yes);
  await waitFor("the terms", showsTerms);
  await kill();
  launch();
  await attach();
  await waitFor("the terms after a restart", showsTerms);
  assert.ok(await shown().run(`document.getElementById("age").hidden`), "the question is answered");
  screenshot("0-terms");
  // Once per install: every later launch below would wait here in vain for the button or the box.
  await passFirstStart(shown());
  const first = await choices();
  note(js(first));
  const nothing = { off: false, error: "", detail: "", needs: "", formError: "", address: "", back: true };
  assert.deepEqual(first, { ...nothing, view: "start", button: text.start, focus: "BODY" });
  assert.ok(!keyboard(), "no keyboard covers the screen");
  const now = await state();
  report.webView = now.webView;
  assert.equal(now.core, false, "nothing starts without a tap");
  assert.equal(interfaceListens(), false);
  assert.deepEqual(await reached(text.start), [text.start, text.connect, strings.privacy, strings.notices.title]);
  screenshot("1-start");

  await tap(text.connect);
  await waitFor("the keyboard", keyboard, 20_000);
  const opened = await choices();
  assert.deepEqual([opened.view, opened.focus], ["box", "address"]);
  screenshot("1-box-keyboard");
  pressBack();
  await waitFor("the keyboard to go", () => !keyboard(), 20_000);
  assert.equal((await choices()).view, "box", "Back closes the keyboard first");
  await sleep(1_000);
  assert.deepEqual(await reached(strings.connect), CONTROLS);
  screenshot("1-box");
  pressBack();
  await waitFor("Back to close the box", async () => (await choices()).view === "start", 10_000);
  assert.equal((await choices()).focus, "start", "the focus is on the start button");
  assert.ok(inFront(), "the app is still in front");
  assert.deepEqual(await reached(text.start), [text.start, text.connect, strings.privacy, strings.notices.title]);
  await openBox();
  await waitFor("the keyboard", keyboard, 20_000);
  await tap(strings.back);
  await waitFor("the box to close", async () => (await choices()).view === "start", 10_000);
  await waitFor("the keyboard to go", () => !keyboard(), 20_000);
  pressBack();
  await waitFor("Back to leave the app from the start button", () => !inFront(), 20_000);
  // Leaving this way ends the page.
  launch();
  forwardDriver();
  await attach();
  await choices();
});

await part("the layout at 360 dp: nothing scrolls", async () => {
  /** @type {Record<string, any>} */
  const seen = {};
  const measure = async (/** @type {string} */ name, /** @type {string[]} */ ...ids) => {
    await sleep(1_200);
    seen[name] = await shown().run(`(() => {
      scrollTo(200, 2000);
      const scrolled = [scrollX, scrollY];
      scrollTo(0, 0);
      const boxes = ${js(ids)}.map((id) => document.querySelector(id).getBoundingClientRect());
      return { width: innerWidth, height: innerHeight, room: document.documentElement.dataset.room, scrolled,
        out: ${js(ids)}.filter((_, at) => !boxes[at].height || boxes[at].top < 0 || boxes[at].left < 0 ||
          boxes[at].bottom > innerHeight || boxes[at].right > innerWidth) };
    })()`);
    screenshot(name);
    assert.deepEqual([seen[name].scrolled, seen[name].out], [[0, 0], []], `${name}: ${js(seen[name])}`);
  };
  adb("shell", "settings put system accelerometer_rotation 0");
  try {
    for (const [name, rotation] of /** @type {const} */ ([
      ["portrait", 0],
      ["landscape", 1],
    ])) {
      adb("shell", `settings put system user_rotation ${rotation}`);
      await waitFor(name, () => shown().run(`(innerWidth < innerHeight) === ${rotation === 0}`), 20_000);
      await measure(`1-${name}`, "#title", "#start", "#open-box", "#privacy-link", "#notices-link");
      await openBox();
      await waitFor("the keyboard", keyboard, 20_000);
      await measure(`1-${name}-keyboard`, "#back", "#address", "#scan", "form [type=submit]");
      // A port that cannot be one: the reason comes without a check, and the keyboard stays.
      await shown().send("Input.insertText", { text: "192.168.1.50:78600" });
      await tap(strings.connect);
      await waitFor("the reason", async () => (await choices()).formError === strings.errors.invalid, 10_000);
      await waitFor("the keyboard", keyboard, 20_000);
      await measure(`1-${name}-keyboard-error`, "#back", "#address", "#error", "form [type=submit]");
      pressBack();
      await waitFor("the keyboard to go", () => !keyboard(), 20_000);
      await measure(
        `1-${name}-error`,
        "#back",
        "#address",
        "#error",
        "form [type=submit]",
        "#hint a",
        "#privacy-link",
        "#notices-link",
      );
      pressBack();
      await waitFor("the box to close", async () => (await choices()).view === "start", 10_000);
      await shown().run(`document.getElementById("address").value = "", true`);
    }
  } finally {
    adb("shell", "settings put system user_rotation 0");
  }
  await waitFor("portrait", () => shown().run("innerWidth < innerHeight"), 20_000);
  report.layout = seen;
  note(js(seen));
  assert.equal(seen["1-portrait"].width, 360);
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
  // it. Read it when it shows a button or the box or says something, whichever comes first.
  const seen = await waitFor(
    "the connect screen to show something to tap or say what it does",
    () =>
      shown().run(`(() => {
        if (location.origin !== ${js(APP_ORIGIN)}) return location.origin;
        const [view, status] = [document.documentElement.dataset.view ?? "", document.getElementById("status")];
        return view || status?.textContent ? { view, status: status.textContent } : null;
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
  assert.deepEqual(seen, { view: "", status: text.starting }, "nothing to tap shows while it starts");

  changeServer();
  const again = await choices();
  note(js(again));
  assert.equal(again.error + again.formError + again.address, "", "Change server shows no error");
  assert.deepEqual([again.view, again.back, keyboard()], ["box", true, false], "the box, without the keyboard");
  // The app opened the box, and nobody has touched the page yet. The web view tells the app of the box's entry in the
  // page's history a moment after it shows.
  await sleep(1_000);
  pressBack();
  await waitFor("Back to show the start button", async () => (await choices()).view === "start", 10_000);
  assert.ok(inFront(), "the app is still in front");
  const { cookies } = await shown().send("Network.getCookies", { urls: [`${INTERFACE}/`] });
  assert.ok(!cookies.some((/** @type {{ name: string }} */ cookie) => cookie.name === SECRET), "the secret has gone");
});

await part("the scanner's camera is asked for once, stops with the app, and is no Engine's", async () => {
  const CAMERA = "android.permission.CAMERA";
  const says = (/** @type {string} */ id) => shown().run(`document.getElementById(${js(id)}).textContent`);
  const scanning = () => shown().run(`!document.getElementById("scanner").hidden`);
  const pictured = () => shown().run(`document.querySelector("#scanner video").videoWidth > 0`);
  /** Whether Android has given a camera to the app. */
  const filming = () => adb("shell", "dumpsys", "media.camera").includes(`Client Package Name: ${PACKAGE}`);
  /** Whether a screen of Android's own, and not the app's, has the focus. */
  const covered = () => /mCurrentFocus=.*(PickActivity|PhotoPicker)/.test(adb("shell", "dumpsys", "window"));
  /** A field of the page's that wants a new photo opens Android's picker. */
  const photoField = async () => {
    await shown().run(`(() => {
      const field = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
      field.capture = "environment";
      field.click();
    })(), true`);
    await waitFor("Android's picker", covered, 20_000);
    pressBack();
    await waitFor("the picker to go", inFront, 20_000);
  };

  await openBox();
  await tap(strings.scan.label);
  const refuse = await waitFor(
    "Android's question",
    () => views().find((view) => view.id.endsWith("permission_deny_button")),
    20_000,
  );
  assert.ok(await scanning(), "the scanner waits under the question");
  screenshot("scan-question");
  adb("shell", "input", "tap", ...refuse.at);
  await waitFor("the reason", async () => (await says("error")) === strings.scan.errors.refused, 20_000);
  assert.equal(await scanning(), false);
  const named = await viewsWith(strings.openSettings);
  assert.ok(named.some((view) => view.name === strings.scan.errors.refused));
  screenshot("scan-refused");
  await shown().run(`document.getElementById("error").textContent = "", true`);
  await tap(strings.scan.label);
  await waitFor("the reason, without the question", async () => says("error"), 20_000);
  assert.ok(inFront(), "Android asks once");

  await tapToHome();
  await photoField();
  adb("shell", "pm", "grant", PACKAGE, CAMERA);
  await photoField();
  const asked = await shown().run(
    `navigator.mediaDevices.getUserMedia({ video: true }).then(() => "a camera", (error) => error.name)`,
  );
  assert.equal(asked, "NotAllowedError", "the Engine's page gets no camera, though the app may have it");
  assert.equal(filming(), false);

  changeServer();
  await openBox();
  await tap(strings.scan.label);
  await waitFor("the camera's picture", pictured, 30_000);
  assert.ok(filming(), "Android says that the app has the camera");
  screenshot("scan-picture");
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
  await waitFor("the camera to stop", () => !filming(), 20_000);
  launch();
  await waitFor("the app", inFront, 20_000);
  assert.equal(await scanning(), false, "the box is back");
  await tap(strings.scan.label);
  await waitFor("the camera's picture", pictured, 30_000);
  pressBack();
  await waitFor("Back to close the scanner", async () => !(await scanning()), 10_000);
  await waitFor("the camera to stop", () => !filming(), 10_000);
  assert.equal((await choices()).view, "box");
});

// An Android WebView below 150 took parts of the connect screen for empty when the page before had had empty ones at the
// same places in memory (show() in connect.mjs). It happens by chance, and more often after a long text that TalkBack has
// read. On an Android 15 emulator, 3 of 20 rounds from Home and 15 of 20 from the start button were bad.
await part("TalkBack reaches the whole connect box each time, also after a page with much text", async () => {
  const LINES = 400;
  await tapToHome();
  // The first round comes from Home, as a person does, and the others from the start button, which is quicker.
  for (let round = 1; round <= 5; round += 1) {
    if (round > 1) {
      pressBack();
      await waitFor("Back to show the start button", async () => (await choices()).view === "start", 10_000);
    }
    await shown().run(`(() => {
      const text = Object.assign(document.createElement("div"), { id: "qc-text" });
      text.style.cssText = "position: fixed; inset: 0; overflow: hidden; z-index: 2147483647";
      for (let line = 1; line <= ${LINES}; line += 1) {
        text.append(Object.assign(document.createElement("p"), { textContent: "Line " + line }));
      }
      document.body.append(text);
    })(), true`);
    await viewsWith(`Line ${LINES}`);
    changeServer();
    await waitFor("a new page", () => shown().run(`!document.getElementById("qc-text")`), 20_000);
    assert.equal((await choices()).view, "box");
    assert.deepEqual(await reached(strings.notices.title), CONTROLS, `round ${round}`);
  }
  // Once more over the open box, which Back then closes as before.
  await shown().run(`document.body.id = "qc-old"`);
  changeServer();
  await waitFor("a new page", () => shown().run(`!document.getElementById("qc-old")`), 20_000);
  assert.equal((await choices()).view, "box");
  pressBack();
  await waitFor("Back to show the start button", async () => (await choices()).view === "start", 10_000);
  assert.ok(inFront(), "the app is still in front");
});

/** The chats that the two drafts below are in, and what they say. */
const drafts = { phone: { id: "", text: "To the lighthouse" }, other: { id: "", text: "And back again" } };

await part("this phone again while its Engine still runs, then the Engine on the other device", async () => {
  await choices();
  report.warmTapToHomeMs = await tapToHome();
  note(`tap to Home, with the Engine running: ${report.warmTapToHomeMs} ms`);

  // Settings > Advanced, on this phone's Engine.
  report.userAgent = await shown().run("navigator.userAgent");
  note(`the User-Agent: ${report.userAgent}`);
  assert.match(report.userAgent, / MarinaraEngineApp$/);
  drafts.phone.id = await openAdvanced(INTERFACE);
  const toBox = await changeLink();
  screenshot("4-settings-this-phone");
  assert.equal(toBox.name, "Connect to another device");
  // Not without a tap, not another address, and not from a frame, whose tap is one of the page's document alone.
  await shown().run(`(async () => {
    const link = document.querySelector('a[href="${CHANGE}"]');
    link.click();
    location.href = ${js(CHANGE)};
    open(${js(CHANGE)});
    const frame = document.createElement("iframe");
    frame.srcdoc = '<a href="${CHANGE}" target="_top">x</a>';
    const other = document.createElement("a");
    other.href = ${js(`${CHANGE}?now`)};
    const place = "position: fixed; top: 0; width: 80px; height: 80px; z-index: 2147483647; background: red;";
    frame.style.cssText = place + "left: 0";
    other.style.cssText = place + "left: 100px";
    const loaded = new Promise((resolve) => (frame.onload = resolve));
    document.body.append(frame, other);
    await loaded;
    const inFrame = frame.contentDocument.querySelector("a");
    inFrame.style.cssText = "position: fixed; top: 0; left: 0; width: 100%; height: 100%";
    globalThis.qcTaps = [];
    for (const [name, one] of Object.entries({ inFrame, other })) {
      one.addEventListener("click", (event) => qcTaps.push(event.isTrusted && name));
    }
    globalThis.qcAdded = [frame, other];
  })()`);
  await sleep(1_000);
  for (const x of [40, 140]) {
    await tapAt({ x, y: 40 });
    await sleep(1_500);
  }
  assert.equal(await shown().run("location.origin"), INTERFACE, "the page is still there");
  assert.deepEqual(await shown().run("qcTaps"), ["inFrame", "other"], "and both links were tapped");
  assert.ok(inFront(), "no other app came to the front");
  // A page with unsaved edits asks first, and who stays has a page that still works.
  await shown().run(`(() => {
    qcAdded.forEach((one) => one.remove());
    globalThis.qcEdits = (event) => { event.preventDefault(); event.returnValue = "unsaved"; };
    addEventListener("beforeunload", qcEdits);
  })(), true`);
  // The page answers only once the question has gone.
  const tapped = tapAt(toBox).catch(() => undefined);
  const stay = await waitFor(
    "the question about unsaved edits",
    () => views().find((one) => /^stay on this page$/i.test(one.name)),
    30_000,
    500,
  );
  adb("shell", "input", "tap", ...stay.at);
  await tapped;
  assert.equal(await shown().run(`fetch("/api/health").then((answer) => answer.status)`), 200, "the page still works");
  await shown().run(`removeEventListener("beforeunload", qcEdits), true`);
  await typeAndTap(drafts.phone.text, toBox);
  const asked = await choices();
  assert.deepEqual([asked.view, asked.back, asked.formError], ["box", true, ""], "the connect box, as Change server");
  assert.equal((await state()).core, true, "the phone's Engine goes on");
  screenshot("4-box");

  await connectTo(new URL(ENGINE).host);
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
  assert.equal((await choices()).view, "start");
  await sleep(3_000);
  assert.equal((await state()).core, false, "the connect screen starts nothing without a tap");
  assert.equal(phoneSaved(), false);

  await kill();
  launch();
  forwardDriver();
  await attach();
  await home(ENGINE);
  assert.equal((await state()).core, false, "the next launch goes to the other device's Engine alone");
  assert.match(await shown().run("navigator.userAgent"), / MarinaraEngineApp$/);
  drafts.other.id = await openAdvanced(ENGINE);
  const toStart = await changeLink();
  screenshot("4-settings-other-engine");
  assert.equal(toStart.name, "Switch Engine");
  await typeAndTap(drafts.other.text, toStart);
  const back = await choices();
  assert.deepEqual([back.view, back.address], ["start", ENGINE], "the start button, and the address is still there");
});

await part("notifications from the Engine on the other device: a no, then a yes in Android's settings", async () => {
  await openBox();
  await tap(strings.connect);
  await home(ENGINE);
  // That Engine runs on this machine, and so does the provider.
  const provider = await startProvider();
  try {
    const make = async (/** @type {string} */ path, /** @type {object} */ body) => {
      const { status, json } = await api(shown(), "POST", path, body);
      assert.equal(status, 200, js(json));
      return json.id;
    };
    const connectionId = await make("/api/connections", {
      name: "QC provider",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${provider.port}/v1`,
      apiKey: "qc-not-a-key",
      model: "qc-model",
    });
    const characterIds = [await make("/api/characters", { data: { name: "Ada" } })];
    const chatId = await make("/api/chats", { name: "QC reply", mode: "roleplay", characterIds, connectionId });
    // The client writes down the chat that it shows as its page goes.
    await click("button", "Home");
    await sleep(500);
    await shown().run(`localStorage.setItem("marinara-active-chat-id", ${js(chatId)}), true`);
    await shown().send("Page.reload");
    await waitFor("the chat's message box", () => shown().run(`Boolean(${MESSAGE_BOX}?.offsetParent)`));

    await openReplySwitch(shown());
    const says = async (/** @type {string} */ notice) =>
      waitFor(`the client to say "${notice}"`, async () => {
        const now = await replySwitch(shown());
        return now.notices.some((/** @type {string} */ one) => one.includes(notice)) && now;
      });
    if (ASKS_TO_NOTIFY) {
      assert.equal((await replySwitch(shown())).permission, "default");
      assert.equal(asked(), false, "nothing has asked yet");
      await tapReplySwitch(shown());
      await answerQuestion(false);
      const refused = await says(NOTIFICATION_TEXTS.blocked);
      // The client's note about this Engine's password lies over it.
      await clickOne(shown(), "Dismiss");
      await sleep(500);
      screenshot("notifications-refused");
      assert.deepEqual([refused.on, refused.permission], [false, "denied"]);
      await tapReplySwitch(shown());
      await sleep(3_000);
      assert.equal(asked(), false, "Android asks once");
      assert.equal((await replySwitch(shown())).on, false);
      // As a person does in Android's settings, away from the app.
      adb("shell", "input", "keyevent", "KEYCODE_HOME");
      adb("shell", "pm", "grant", PACKAGE, "android.permission.POST_NOTIFICATIONS");
      launch();
      await waitFor("the page to hear of it", async () => (await replySwitch(shown())).permission === "granted");
    }
    await tapReplySwitch(shown());
    assert.equal((await says(NOTIFICATION_TEXTS.on)).on, true);
    await click("button", "Close panel");
    await closeWelcomes(shown());

    // Android 15 cuts the app's connections some seconds after it left the screen (mobile/README.md), so this one is short.
    const answered = await sendMessage(shown(), provider, "behind Home [for 2]");
    adb("shell", "input", "keyevent", "KEYCODE_HOME");
    await answered();
    assert.deepEqual(replyNotifications(), [
      { title: "New message from Ada", text: "Open Marinara to read it.", tag: `marinara-chat-${chatId}` },
    ]);
    launch();
    await waitFor("the app in front", inFront, 20_000);
  } finally {
    provider.close();
  }
  changeServer();
  assert.equal((await choices()).view, "start");
});

await part("back to this phone, with data; then the web views' process ends three times in a row", async () => {
  await choices();
  assert.equal((await state()).core, false);
  report.coldTapToHomeMs = await tapToHome();
  note(`tap to Home, with data and the Engine not running: ${report.coldTapToHomeMs} ms`);
  assert.equal(await draftOf(drafts.phone.id), drafts.phone.text, "the draft typed just before the switch");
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

await part("the app's icon: the one chosen in Settings is the app's one entry in the launcher", async () => {
  /** The app's entries in the launcher. */
  const entries = () =>
    adb("shell", "cmd", "package", "query-activities", "--components", ...LAUNCHER, PACKAGE)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith(PACKAGE));
  const entry = (/** @type {string} */ name) => `${PACKAGE}/.icon.${name}`;
  /**
   * Settings > Appearance > App style, in either view, with no welcome over it. Answers the icons there and the marked one.
   */
  const openIcons = () =>
    waitFor(
      "the icons",
      () =>
        shown().run(`(() => {
          const click = (what, ...names) => {
            const one = [...document.querySelectorAll(what)].find((one) => one.getClientRects().length &&
              names.includes((one.getAttribute("aria-label") || one.innerText).trim()));
            one?.click();
            return Boolean(one);
          };
          if (click("button", ...${CLOSE})) return null;
          const icons = [...document.querySelectorAll("#settings-control-app-icon input")];
          if (icons[0]?.parentElement.getClientRects().length)
            return { all: icons.map((one) => one.value), marked: icons.find((one) => one.checked)?.value };
          const topic = document.querySelector("#settings-topic-app-style");
          topic?.click();
          topic || click("[role=tab]", "Appearance") || click("[role=menuitem]", "Settings") || click("button", "More");
          return null;
        })()`),
      60_000,
      500,
    );
  /** Taps one until the page marks it, which it does on the app's word. A list that just opened may still move. */
  const choose = (/** @type {string} */ name) =>
    waitFor(`the mark on ${name}`, async () => {
      if ((await openIcons()).marked === name) return true;
      const label = `document.querySelector('#settings-control-app-icon input[value="${name}"]').parentElement`;
      await shown().run(`${label}.scrollIntoView({ block: "center" }), true`);
      await sleep(500);
      const at = await shown().run(`(() => {
        const box = ${label}.getBoundingClientRect();
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        return ${label}.contains(document.elementFromPoint(at.x, at.y)) && at;
      })()`);
      if (at) await tapAt(at);
      await sleep(500);
      return (await openIcons()).marked === name;
    });
  const leave = () => adb("shell", "input", "keyevent", "KEYCODE_HOME");
  /** The app as its one entry starts it. */
  const open = async (/** @type {string} */ name) => {
    adb("shell", "am", "start", "-W", ...LAUNCHER, "-n", entry(name));
    await waitFor("the app in front", inFront, 20_000);
  };

  await home(INTERFACE);
  const { all, marked } = await openIcons();
  assert.deepEqual([all.length, marked], [7, "Default"]);
  assert.deepEqual(entries(), [entry("Default")]);
  await shown().run(`marinaraAppIcon.choose("Gone"), true`);
  await choose("MariPesto");
  screenshot("6-icons");
  await sleep(2_000);
  assert.deepEqual(entries(), [entry("Default")], "nothing changes while the person is in the app");
  const pid = pidOf();
  leave();
  await waitFor("the new entry", () => js(entries()) === js([entry("MariPesto")]), 30_000, 250);
  await sleep(12_000);
  screenshot("6-icon-in-launcher");
  note(pidOf() === pid ? "the app went on in the background" : "Android ended the app");
  await open("MariPesto");

  page?.close();
  page = undefined;
  adb("install", "-r", apk);
  assert.deepEqual(entries(), [entry("MariPesto")], "after an update too");
  await open("MariPesto");
  forwardDriver();
  await attach();
  await home(INTERFACE);
  assert.equal((await openIcons()).marked, "MariPesto");
  await choose("Default");
  leave();
  await waitFor("the first entry", () => js(entries()) === js([entry("Default")]), 30_000, 250);
  // Android closes the screen that the old entry opened a second later, also when the person is back by then.
  await sleep(5_000);
  await open("Default");
  note("MariPesto was the one entry, after an update too, and Default came back");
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
    assert.deepEqual([failed.view, failed.off], ["start", false], "it waits for a tap");
    // The other choice, and back while the folder still cannot be made.
    await openBox();
    await tap(strings.connect);
    await home(ENGINE);
    assert.equal(await draftOf(drafts.other.id), drafts.other.text, "the draft typed just before the switch there");
    await waitFor("the core that failed to go", async () => !(await state()).core, 20_000);
    changeServer();
    assert.equal((await choices()).view, "start", "Change server from another device's Engine shows the start button");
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
  assert.deepEqual([off.view, off.back, off.error + off.formError], ["box", false, ""], "the box alone");
  assert.match(off.needs, /999 or newer/);
  assert.ok(
    !(await viewsWith(strings.connect)).some((one) => one.name === text.start),
    "TalkBack finds no start button",
  );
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
    adb("logcat", "-c");
    await installApp(release);
    // The extra that starts the core in a debug build.
    launch("--es", "core", "interface");
    await attach();
    await passFirstStart(shown());
    await choices();
    await sleep(5_000);
    await choices();
    assert.equal(interfaceListens(), false, "the debug build's extra starts nothing");
    assert.ok(!adb("shell", "cat /proc/net/unix").includes("app.core-driver"), "it has no driver");
    report.releaseTapToHomeMs = await tapToHome({ release: true });
    await sleep(1_500);
    screenshot("8-release-home");
    note(`tap to Home, on empty files: ${report.releaseTapToHomeMs} ms`);
    // The log of this launch's process says which road each channel took. A release build has no switch for the sockets.
    const onSockets = () => {
      const roads = adb("logcat", "-d", `--pid=${pidOf()}`, "-s", "MarinaraCore:I")
        .split("\n")
        .flatMap((line) => /The core's ((?:relay|files) goes over .*)$/.exec(line.trim())?.[1] ?? []);
      note(`its core: ${roads.join(", ")}`);
      const took = [...new Set(roads)].sort();
      assert.deepEqual(took, ["files goes over a socket", "relay goes over a socket"], "this launch took the sockets");
    };
    onSockets();

    await kill();
    launch();
    await attach();
    await home(INTERFACE);
    onSockets();
    await sleep(1_500);
    screenshot("9-release-relaunch");
    changeServer();
    await choices();
    note("the next launch went to Home, and Change server showed the connect box");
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
