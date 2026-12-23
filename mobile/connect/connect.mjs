// @ts-check
// The connect screen: one address field. The app's native half (android/.../HostPlugin.java, ios/App/App/HostPlugin.swift)
// checks the address, saves it and opens the Engine: in this web view on Android, in a web view of its own on iOS.
//
// Every phone the app installs on shows this screen, those too old to run the Engine too, and no build step lowers its
// scripts. So they keep to iOS 16 and Android WebView 61 ("connectFloor" in scripts/web-core-features.json), which
// `pnpm web-features:check` holds them to: no ?., ?? or top-level await.
import { normalizeAddress } from "./address.mjs";
import { format, helpUrl, strings } from "./strings.mjs";

/** @typedef {{ address: string, autoConnect: boolean, error?: string }} HostState */
/** @typedef {{ error?: string, status?: number }} ConnectResult */

/**
 * The bridge Capacitor gives this page (and no other origin). An old WebView without document-start scripts gets it
 * as an inline script instead, which this page's Content-Security-Policy blocks.
 */
const capacitor = /** @type {any} */ (window).Capacitor;

/**
 * Calls HostPlugin.
 * @param {"state" | "connect"} method
 * @param {Record<string, string>} [options]
 * @returns {Promise<any>}
 */
async function callHost(method, options = {}) {
  return capacitor.nativePromise("Host", method, options);
}

const form = /** @type {HTMLFormElement} */ (document.querySelector("form"));
const input = /** @type {HTMLInputElement} */ (document.getElementById("address"));
const button = /** @type {HTMLButtonElement} */ (form.querySelector("button"));
const errorText = /** @type {HTMLElement} */ (document.getElementById("error"));
const status = /** @type {HTMLElement} */ (document.getElementById("status"));
const hint = /** @type {HTMLElement} */ (document.getElementById("hint"));
const help = /** @type {HTMLAnchorElement} */ (hint.querySelector("a"));

document.title = strings.title;
/** @type {HTMLElement} */ (document.getElementById("title")).textContent = strings.title;
/** @type {HTMLElement} */ (document.getElementById("heading")).textContent = strings.heading;
/** @type {HTMLElement} */ (document.getElementById("address-label")).textContent = strings.addressLabel;
/** @type {HTMLElement} */ (hint.querySelector("span")).textContent = strings.hint;
help.textContent = strings.hintLink;
help.href = helpUrl;
input.placeholder = strings.addressPlaceholder;
button.textContent = strings.connect;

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
}

/** @param {string} message what is happening, or "" when the screen waits for the user */
function setBusy(message) {
  input.disabled = button.disabled = message !== "";
  status.textContent = message;
}

/** @param {string} typed */
async function connect(typed) {
  const address = normalizeAddress(typed);
  if (!address.ok) {
    form.hidden = false;
    showError(address.reason);
    input.focus();
    return;
  }
  input.value = address.origin;
  showError();
  setBusy(format(strings.connecting, { address: address.origin }));
  /** @type {ConnectResult} */
  const result = await callHost("connect", { address: address.origin }).catch(() => ({
    error: capacitor ? "unreachable" : "webview",
  }));
  // On success the app replaces this page with the Engine.
  if (!result.error) return;
  setBusy("");
  form.hidden = false;
  showError(result.error, result.status);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void connect(input.value);
});
input.addEventListener("input", () => showError());

/** Asks the app what to show, and shows it. */
async function start() {
  /** @type {HostState} */
  const state = await callHost("state").catch(() => ({
    address: "",
    autoConnect: false,
    error: capacitor ? undefined : "webview",
  }));
  input.value = state.address;
  if (state.autoConnect) {
    await connect(state.address);
  } else {
    form.hidden = false;
    showError(state.error);
    if (!state.address) input.focus();
  }
}

void start();
