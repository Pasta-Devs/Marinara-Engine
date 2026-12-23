// @ts-check
// The connect screen: one address field and, in an app that can run it, the Engine on this phone above it. The app's
// native half (android/.../HostPlugin.java, ios/App/App/HostPlugin.swift) checks the address, saves it and opens the
// Engine: in this web view on Android, in a web view of its own on iOS. It also starts the Engine on this phone.
//
// Every phone the app installs on shows this screen, those too old to run the Engine too, and no build step lowers its
// scripts. So they keep to iOS 16 and Android WebView 61 ("connectFloor" in scripts/web-core-features.json), which
// `pnpm web-features:check` holds them to: no ?., ?? or top-level await.
import { normalizeAddress } from "./address.mjs";
import { format, helpUrl, strings } from "./strings.mjs";

/** @typedef {{ address: string, autoConnect: boolean, error?: string, phone?: PhoneState }} HostState */
/** @typedef {{ error?: string, status?: number }} ConnectResult */
/**
 * The Engine on this phone, as state() tells it. An app that cannot run one leaves `phone` out, and the screen is the
 * address form alone.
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
 * @param {"state" | "connect" | "startOnPhone" | "openSettings"} method
 * @param {Record<string, string | boolean>} [options]
 * @returns {Promise<any>}
 */
async function callHost(method, options = {}) {
  return capacitor.nativePromise("Host", method, options);
}

const form = /** @type {HTMLFormElement} */ (document.querySelector("form"));
const input = /** @type {HTMLInputElement} */ (document.getElementById("address"));
const button = /** @type {HTMLButtonElement} */ (form.querySelector("button"));
const settingsButton = /** @type {HTMLButtonElement} */ (document.getElementById("settings"));
const errorText = /** @type {HTMLElement} */ (document.getElementById("error"));
const status = /** @type {HTMLElement} */ (document.getElementById("status"));
const heading = /** @type {HTMLElement} */ (document.getElementById("heading"));
const hint = /** @type {HTMLElement} */ (document.getElementById("hint"));
const help = /** @type {HTMLAnchorElement} */ (hint.querySelector("a"));

document.title = strings.title;
/** @type {HTMLElement} */ (document.getElementById("title")).textContent = strings.title;
heading.textContent = strings.heading;
/** @type {HTMLElement} */ (document.getElementById("address-label")).textContent = strings.addressLabel;
/** @type {HTMLElement} */ (hint.querySelector("span")).textContent = strings.hint;
help.textContent = strings.hintLink;
help.href = helpUrl;
input.placeholder = strings.addressPlaceholder;
button.textContent = strings.connect;
settingsButton.textContent = strings.openSettings;

/**
 * Shows the reason the last try failed (an error code) and offers to try again, or clears it.
 * @param {string} [code]
 * @param {number} [httpStatus]
 */
function showError(code, httpStatus) {
  /** @type {Record<string, string>} */
  const errors = strings.errors;
  errorText.textContent = code ? format(errors[code] || errors.load_failed, { status: httpStatus }) : "";
  button.textContent = code ? strings.retry : strings.connect;
  settingsButton.hidden = code !== "nearby_devices";
}

/** @param {string} message what is happening, or "" when the screen waits for the user */
function setBusy(message) {
  input.disabled = button.disabled = message !== "";
  if (phone) phone.setConnecting(message !== "");
  status.textContent = message;
}

/**
 * Puts the Engine on this phone above the form, as the first of two choices.
 * @param {PhoneState} state
 */
function offerPhone({ unsupported, error, detail }) {
  const text = strings.phone;
  form.before(/** @type {HTMLTemplateElement} */ (document.querySelector("template")).content);
  const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const panel = byId("phone");
  const startButton = /** @type {HTMLButtonElement} */ (panel.querySelector("button"));
  /** Counts the starts, so that one the person has left says nothing more. */
  let starts = 0;

  byId("phone-title").textContent = text.title;
  byId("other-title").textContent = text.otherTitle;
  form.prepend(byId("other-title"));
  form.setAttribute("aria-labelledby", "other-title");
  if (unsupported) {
    /** @type {Record<string, string>} */
    const apps = text.apps;
    const { app, installed = "", needed } = unsupported;
    const isSystem = app === "iOS" || app === "iPadOS";
    // Of a web view's version the first number says enough. That of iOS counts to the second.
    const version = isSystem ? installed : parseInt(installed, 10);
    byId("phone-text").textContent =
      format(isSystem ? text.needsSystem : text.needsUpdate, { app: isSystem ? app : apps[app] || apps[""], needed }) +
      (version ? ` ${format(text.installed, { installed: version })}` : "");
    startButton.disabled = true;
  } else {
    byId("phone-text").textContent = text.text;
    byId("phone-hint").textContent = text.hint;
    form.classList.add("second");
  }

  /**
   * Shows why the Engine on this phone is not running, or clears it.
   * @param {string} [code]
   * @param {string} [said] what the Engine said
   */
  function showPhoneError(code, said) {
    /** @type {Record<string, string>} */
    const errors = text.errors;
    byId("phone-error").textContent = code ? errors[code] || errors.start_failed : "";
    byId("phone-detail").textContent = code && said ? format(text.detail, { detail: said }) : "";
    startButton.textContent = code ? strings.retry : text.start;
  }

  /** @param {string} message what is happening, or "" when the button waits for a tap */
  function setStarting(message) {
    // Not `disabled`, which would take TalkBack's focus off the button.
    if (message) startButton.setAttribute("aria-disabled", "true");
    else startButton.removeAttribute("aria-disabled");
    // While the app opens the Engine by itself the choices are hidden, and the line under them says it.
    byId("phone-status").textContent = panel.hidden ? "" : message;
    if (panel.hidden) status.textContent = message;
  }

  async function startOnPhone() {
    const mine = ++starts;
    showPhoneError();
    setStarting(text.starting);
    // The form stays usable meanwhile. A start that takes long, or never ends, can be tried again.
    const slow = setTimeout(() => {
      if (mine !== starts) return;
      setStarting("");
      showChoices();
      byId("phone-status").textContent = text.slow;
      startButton.textContent = strings.retry;
    }, SLOW_START_MS);
    /** @type {StartResult} */
    const result = await callHost("startOnPhone").catch(() => ({ error: "start_failed" }));
    clearTimeout(slow);
    // On success the app replaces this page with the Engine.
    if (mine !== starts || !result.error) return;
    setStarting("");
    showChoices();
    showPhoneError(result.error, result.detail);
  }

  startButton.addEventListener("click", () => {
    if (!startButton.hasAttribute("aria-disabled")) void startOnPhone();
  });
  showPhoneError(error, detail);

  return {
    panel,
    start: startOnPhone,
    /** While an address is being checked the person has picked it: a start under way is left, and none begins. */
    setConnecting(/** @type {boolean} */ connecting) {
      starts += 1;
      setStarting("");
      startButton.disabled = connecting || Boolean(unsupported);
    },
  };
}

/** The Engine on this phone, once state() has said that the app can run it. @type {ReturnType<typeof offerPhone> | undefined} */
let phone;

/** Shows what the person can choose from. */
function showChoices() {
  form.hidden = false;
  if (!phone) return;
  phone.panel.hidden = heading.hidden = false;
  heading.textContent = strings.phone.heading;
}

/** @param {string} typed @param {boolean} [launch] whether the screen connects by itself, without a tap */
async function connect(typed, launch = false) {
  const address = normalizeAddress(typed);
  if (!address.ok) {
    showChoices();
    showError(address.reason);
    input.focus();
    return;
  }
  input.value = address.origin;
  showError();
  setBusy(format(strings.connecting, { address: address.origin }));
  /** @type {ConnectResult} */
  const result = await callHost("connect", { address: address.origin, launch }).catch(() => ({
    error: capacitor ? "unreachable" : "webview",
  }));
  // On success the app replaces this page with the Engine.
  if (!result.error) return;
  setBusy("");
  showChoices();
  showError(result.error, result.status);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void connect(input.value);
});
input.addEventListener("input", () => showError());
settingsButton.addEventListener("click", () => void callHost("openSettings"));

/** Asks the app what to show, and shows it. */
async function start() {
  /** @type {HostState} */
  const state = await callHost("state").catch(() => ({
    address: "",
    autoConnect: false,
    error: capacitor ? undefined : "webview",
  }));
  input.value = state.address;
  if (state.phone) phone = offerPhone(state.phone);
  if (state.autoConnect) {
    await connect(state.address, true);
  } else if (phone && state.phone && state.phone.autoStart) {
    heading.hidden = true;
    await phone.start();
  } else {
    showChoices();
    showError(state.error);
    // With two choices the first is this phone: the keyboard would cover it.
    if (!state.address && !phone) input.focus();
  }
}

void start();
