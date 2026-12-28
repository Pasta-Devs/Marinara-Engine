// @ts-check
// The first screen: one button that starts the Engine on this phone, or the connect box, which asks for the address of
// an Engine on another device. The app's native half (android/.../HostPlugin.java, ios/App/App/HostPlugin.swift)
// starts the Engine on this phone; it checks an address, saves it and opens the Engine there: in this web view on
// Android, in a web view of its own on iOS.
//
// Every phone the app installs on shows this screen, those too old to run the Engine too, and no build step lowers its
// scripts. So they keep to iOS 16 and Android WebView 61 ("connectFloor" in scripts/web-core-features.json), which
// `pnpm web-features:check` holds them to: no ?., ?? or top-level await.
import { normalizeAddress } from "./address.mjs";
import { askFirst, termsVersion } from "./first-start.mjs";
import { scan } from "./scan.mjs";
import { format, helpUrl, privacyUrl, strings } from "./strings.mjs";

/**
 * What state() answers. `change`: the person asked for another Engine while the one on this phone was theirs, so the
 * connect box opens. `adult`: the person said once that they are 18 or older. `terms`: the version of the terms of use
 * that they accepted, 0 before that (first-start.mjs).
 * @typedef {{ address: string, autoConnect: boolean, adult?: boolean, terms?: number, change?: boolean, error?: string, phone?: PhoneState }} HostState
 */
/** @typedef {{ error?: string, status?: number }} ConnectResult */
/**
 * The Engine on this phone, as state() tells it. An app that cannot run one leaves `phone` out, and the screen is the
 * connect box alone.
 * @typedef {object} PhoneState
 * @property {boolean} autoStart whether the screen starts it without a tap: the person chose it last
 * @property {{ app: string, installed?: string, needed: string }} [unsupported] why this phone cannot run it: the
 *   package that provides Android's web view, or iOS or iPadOS, the version of that, and the lowest version that will do
 * @property {string} [error] why it is not running, one of strings.phone.errors
 * @property {string} [detail] what it said then
 */
/** @typedef {{ error?: string, detail?: string }} StartResult */

/** How long a start may take before the screen offers to try again. It takes 3 to 5 seconds on CI's emulator. */
const SLOW_START_MS = 20000;

/**
 * The bridge Capacitor gives this page (and no other origin). An old WebView without document-start scripts gets it
 * as an inline script instead, which this page's Content-Security-Policy blocks.
 */
const capacitor = /** @type {any} */ (window).Capacitor;

/**
 * Calls HostPlugin.
 * @param {"state" | "ageRangeDue" | "ageRange" | "confirmAdult" | "acceptTerms" | "leave" | "connect" | "startOnPhone" | "openSettings"} method
 * @param {Record<string, string | boolean | number>} [options]
 * @returns {Promise<any>}
 */
async function callHost(method, options = {}) {
  // An iPhone's answer with nothing in it is undefined here, and Android's an empty object.
  return (await capacitor.nativePromise("Host", method, options)) || {};
}

const isIos = () => Boolean(capacitor && capacitor.getPlatform && capacitor.getPlatform() === "ios");

/** How long iOS may take to say whether the law has the app ask for Apple's age range. The screen's own question shows then. */
const AGE_RANGE_DUE_MS = 5000;

/**
 * Whether the person is an adult as Apple tells it, on an iPhone or iPad in a place whose law has apps ask Apple
 * (HostPlugin.swift). Undefined everywhere else, and when the person does not share it.
 * @returns {Promise<boolean | undefined>}
 */
async function declaredAdult() {
  if (!isIos()) return undefined;
  const { due } = await Promise.race([
    callHost("ageRangeDue").catch(() => ({})),
    new Promise((resolve) => setTimeout(() => resolve({}), AGE_RANGE_DUE_MS)),
  ]);
  if (!due) return undefined;
  const { adult } = await callHost("ageRange").catch(() => ({}));
  return adult;
}

/** @template {HTMLElement} [T=HTMLElement] @param {string} selector */
const find = (selector) => /** @type {T} */ (document.querySelector(selector));

const logo = find("#logo");
const tagline = find("#tagline");
const status = find("#status");
const startView = find("#phone");
const startButton = find("#start");
const elsewhere = find("#elsewhere");
/** @type {HTMLFormElement} */
const box = find("form");
const backButton = find("#back");
/** @type {HTMLInputElement} */
const input = find("#address");
const scanButton = find("#scan");
const errorText = find("#error");
const connectButton = find("form [type=submit]");
const settingsButton = find("#settings");
/** @type {HTMLAnchorElement} */
const help = find("#hint a");
/** @type {HTMLAnchorElement} */
const privacy = find("#privacy-link");

document.title = strings.title;
find("#title").textContent = strings.title;
tagline.textContent = strings.tagline;
find("#elsewhere span").textContent = strings.phone.elsewhere;
find("#open-box").textContent = strings.phone.connect;
backButton.setAttribute("aria-label", strings.back);
find("#box-title").textContent = strings.heading;
input.setAttribute("aria-label", strings.addressLabel);
input.placeholder = strings.addressPlaceholder;
scanButton.setAttribute("aria-label", strings.scan.label);
find("#scan span").textContent = strings.scan.button;
settingsButton.textContent = strings.openSettings;
find("#hint span").textContent = strings.hint;
help.textContent = strings.hintLink;
help.href = helpUrl;
privacy.textContent = strings.privacy;
privacy.href = privacyUrl;

/** Whether the start button lies behind the connect box: the app and the phone can run the Engine. */
let canStart = false;
/** Counts what the person picked, so that a start or an address they have left says nothing more. */
let picks = 0;

// The room there is, which style.css lays the screen out for. The keyboard makes the web view smaller on Android, and on
// iOS only covers it, which the page hears of from its visual viewport alone.
function fit() {
  const page = document.documentElement;
  const seen = window.visualViewport;
  // A page pinched larger shows less of itself, and its room stays.
  const height = seen ? Math.round(seen.height * seen.scale) : window.innerHeight;
  page.style.setProperty("--height", `${height}px`);
  const rooms =
    height < 230
      ? ["row"]
      : height < 480 && page.clientWidth >= 480
        ? ["columns"]
        : height < 400
          ? ["short"]
          : ["whole"];
  // Over a keyboard an error may need the room of what nobody reads while typing.
  if (rooms[0] === "whole" && document.activeElement === input) rooms.push("typing", "short");
  // The phone's own text size may ask for more than any of these has. Then everything stands in one column that scrolls.
  const room = rooms.find((one) => {
    page.dataset.room = one;
    return find("main").scrollHeight <= height;
  });
  if (!room) page.dataset.room = "scroll";
  stay();
  // The logo has what everything else leaves, which may be next to nothing.
  logo.classList.toggle("tiny", logo.clientHeight < 64);
}
/**
 * iOS pushes the page up to show a field that its keyboard covers, before or after it tells the page of the keyboard. By
 * then the page fits above the keyboard, and the push would take the field off the screen.
 */
function stay() {
  const seen = window.visualViewport;
  // Whoever has pinched the page larger moves it about.
  if (!seen || !seen.pageTop || seen.scale > 1.01) return;
  if (document.documentElement.dataset.room !== "scroll") scrollTo(0, 0);
}
addEventListener("resize", fit);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", fit);
  window.visualViewport.addEventListener("scroll", stay);
}
// WebKit may run this script before style.css is there, and nothing has its size then.
addEventListener("load", fit);
// Over its keyboard iOS lets a finger push the whole page up, however little there is on it, and heeds neither `overflow`
// nor `touch-action` there. In the field the finger moves the cursor.
find("main").addEventListener("touchmove", (event) => {
  if (document.activeElement !== input || event.target === input) return;
  if (document.documentElement.dataset.room !== "scroll") event.preventDefault();
});
new MutationObserver(fit).observe(find("main"), { attributeFilter: ["hidden"], childList: true, subtree: true });
fit();

/** What the app is doing, or "" while it waits for the person. Home's line has the place when nothing is to be said. */
function say(/** @type {string} */ message) {
  status.textContent = message;
  tagline.hidden = message !== "" || startView.hidden || find("#phone-error").textContent !== "";
}

/** Whether the web view has drawn the page, and which of the two views waits for that. */
let drawn = false;
/** @type {"start" | "box" | undefined} */
let waiting;
/** @type {Promise<void>} */
const drawing = new Promise((resolve) => {
  // The web view tells Android about the page in the first frame after the load, and the second frame starts after that.
  addEventListener("load", () => {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        drawn = true;
        if (waiting) show(waiting);
        resolve();
      }),
    );
  });
});

// Change server over an open box loads the page anew in the box's own entry. It counts as the start button's from here,
// or Back would lead from one box to another.
if (history.state === "box") history.replaceState("", "");

/**
 * Shows the start button, or the connect box in its place. The first of them waits until the web view has drawn the page.
 * An Android WebView below 150 keeps a list of which parts of a page hold nothing for a screen reader, by their place in
 * memory, and keeps it when the page goes. Parts of the next page at the same places then count as empty: TalkBack finds
 * a box without its field and buttons, or nothing at all (#11653). Only what comes into a page that the web view has
 * already told Android about empties that list.
 */
function show(/** @type {"start" | "box"} */ view) {
  if (!drawn) {
    waiting = view;
    return;
  }
  // An entry of its own in the page's history: Android's Back then closes the box before it leaves the app.
  if (view === "box" && box.hidden && canStart) history.pushState("box", "");
  reveal(view);
}

function reveal(/** @type {"start" | "box"} */ view) {
  document.documentElement.dataset.view = view;
  startView.hidden = view !== "start";
  box.hidden = view !== "box";
  find("#foot").hidden = false;
  say(status.textContent || "");
}

// The way back, by the box's own button or by Android's.
backButton.addEventListener("click", () => history.back());
addEventListener("popstate", () => {
  // The notices are an entry too (notices.mjs), over whichever of the two showed. On a phone that cannot run the Engine
  // the box is all there is.
  if (location.hash || !canStart || (history.state === "box") === !box.hidden) return;
  reveal(history.state === "box" ? "box" : "start");
  startButton.focus();
});

// The Engine on this phone

/**
 * Shows why the Engine on this phone is not running, or clears it.
 * @param {string} [code]
 * @param {string} [said] what the Engine said
 */
function showStartError(code, said) {
  /** @type {Record<string, string>} */
  const errors = strings.phone.errors;
  find("#phone-error").textContent = code ? errors[code] || errors.start_failed : "";
  find("#phone-detail").textContent = code && said ? format(strings.phone.detail, { detail: said }) : "";
  find("#phone-failure").classList.toggle("error", Boolean(code));
  startButton.textContent = code ? strings.retry : strings.phone.start;
}

/** Nothing moves while it starts, not even a spinner: each file call of the core would wait for a frame to be drawn. */
function setStarting(/** @type {boolean} */ starting) {
  // Not `disabled`, which would take TalkBack's focus off the button.
  if (starting) startButton.setAttribute("aria-disabled", "true");
  else startButton.removeAttribute("aria-disabled");
  elsewhere.classList.toggle("away", starting);
  if (starting) startButton.textContent = strings.phone.startingButton;
  say(starting ? strings.phone.starting : "");
}

async function startOnPhone() {
  const mine = ++picks;
  setConnecting("");
  showStartError();
  setStarting(true);
  const slow = setTimeout(() => {
    if (mine !== picks) return;
    setStarting(false);
    show("start");
    startButton.textContent = strings.retry;
    say(strings.phone.slow);
  }, SLOW_START_MS);
  /** @type {StartResult} */
  const result = await callHost("startOnPhone").catch(() => ({ error: "start_failed" }));
  clearTimeout(slow);
  // On success the app replaces this page with the Engine.
  if (mine !== picks || !result.error) return;
  setStarting(false);
  showStartError(result.error, result.detail);
  // A slow start leaves time to open the box: who types an address there stays there.
  if (box.hidden) show("start");
}

startButton.addEventListener("click", () => {
  if (!startButton.hasAttribute("aria-disabled")) void startOnPhone();
});
find("#open-box").addEventListener("click", () => {
  show("box");
  // In the tap itself: iOS opens the keyboard for no other focus.
  input.focus();
});

/** What this phone has to update before it can run the Engine. */
function needs(/** @type {NonNullable<PhoneState["unsupported"]>} */ { app, installed = "", needed }) {
  const text = strings.phone;
  /** @type {Record<string, string>} */
  const apps = text.apps;
  const isSystem = app === "iOS" || app === "iPadOS";
  // Of a web view's version the first number says enough. That of iOS counts to the second.
  const version = isSystem ? installed : parseInt(installed, 10);
  return (
    format(isSystem ? text.needsSystem : text.needsUpdate, { app: isSystem ? app : apps[app] || apps[""], needed }) +
    (version ? ` ${format(text.installed, { installed: version })}` : "")
  );
}

// An Engine on another device

/**
 * Shows the reason the last try failed (an error code) and offers to try again, or clears it.
 * @param {string} [code]
 * @param {number} [httpStatus]
 */
function showError(code, httpStatus) {
  /** @type {Record<string, string>} */
  const errors = strings.errors;
  errorText.textContent = code ? format(errors[code] || errors.load_failed, { status: httpStatus }) : "";
  connectButton.textContent = code ? strings.retry : strings.connect;
  settingsButton.hidden = code !== "nearby_devices";
}

/** @param {string} address the one being checked, or "" when the box waits for the person */
function setConnecting(address) {
  const busy = address !== "";
  input.readOnly = busy;
  for (const button of [connectButton, scanButton]) {
    if (busy) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  }
  say(busy ? format(strings.connecting, { address }) : "");
}

/** @param {string} typed @param {boolean} [launch] whether the screen connects by itself, without a tap */
async function connect(typed, launch = false) {
  const address = normalizeAddress(typed);
  if (!address.ok) {
    show("box");
    showError(address.reason);
    if (!launch) input.focus();
    return;
  }
  const mine = ++picks;
  input.value = address.origin;
  // The keyboard goes: it would lie over the Engine, and over the reason when there is none.
  if (!launch) connectButton.focus();
  setStarting(false);
  showError();
  setConnecting(address.origin);
  /** @type {ConnectResult} */
  const result = await callHost("connect", { address: address.origin, launch }).catch(() => ({
    error: capacitor ? "unreachable" : "webview",
  }));
  // On success the app replaces this page with the Engine.
  if (mine !== picks || !result.error) return;
  setConnecting("");
  show("box");
  showError(result.error, result.status);
}

box.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!connectButton.hasAttribute("aria-disabled")) void connect(input.value);
});
input.addEventListener("input", () => showError());

// The address in a code goes the way of a typed one.
scanButton.addEventListener("click", async () => {
  if (scanButton.hasAttribute("aria-disabled")) return;
  showError();
  const { address, error } = await scan();
  if (address) {
    void connect(address);
    return;
  }
  // Not the field, which would bring the keyboard up.
  scanButton.focus();
  if (!error) return;
  errorText.textContent = strings.scan.errors[error === "refused" && isIos() ? "refused_ios" : error];
  settingsButton.hidden = error !== "refused";
});
settingsButton.addEventListener("click", () => void callHost("openSettings"));

/** Asks the app what to show, and shows it. */
async function start() {
  /** @type {HostState} */
  const state = await callHost("state").catch(() => ({
    address: "",
    autoConnect: false,
    error: capacitor ? undefined : "webview",
  }));
  const { phone } = state;
  input.value = state.address;
  canStart = Boolean(phone && !phone.unsupported);
  backButton.hidden = !canStart;
  if (phone && phone.unsupported) find("#needs").textContent = needs(phone.unsupported);
  showStartError(phone && phone.error, phone && phone.detail);
  showError(state.error);
  // Without the app's bridge nothing opens, and the box says why.
  if (capacitor && !(state.adult && (state.terms || 0) >= termsVersion)) {
    await drawing;
    const declared = state.adult ? undefined : await declaredAdult();
    find("main").hidden = true;
    // An answer that could not be saved keeps nobody out: the next start asks again.
    await askFirst({
      adult: Boolean(state.adult),
      declared,
      onYes: () => void callHost("confirmAdult").catch(() => {}),
      // Android closes the app. An iPhone lets no app close itself, and the screen says that the person can.
      onNo: () => void callHost("leave").catch(() => {}),
    });
    await callHost("acceptTerms", { version: termsVersion }).catch(() => {});
    find("main").hidden = false;
  }
  if (state.autoConnect) await connect(state.address, true);
  else if (canStart && phone && phone.autoStart) await startOnPhone();
  else show(canStart && !state.error && !state.change ? "start" : "box");
}

void start();
