// @ts-check
// What the core's page says to a person, in one place so it can be localized later, as connect/strings.mjs does. A
// core that cannot start answers every request of the interface with its reason, which the interface shows.

/**
 * The oldest web views the on-device core runs on (#11270): "floor" in scripts/web-core-features.json, which a check
 * keeps equal to this.
 */
export const FLOOR = { ios: "17.4", webview: "124" };

export const strings = {
  /** The web view is older than FLOOR: Android's where the web view is Chromium's, iOS's elsewhere. */
  tooOld: {
    android:
      "This phone's Android System WebView is too old to run the Engine on the phone: it needs version {webview} or later. Update Android System WebView in Google Play, or keep using the app with an Engine on a computer.",
    ios: "This device's iOS is too old to run the Engine on it: it needs iOS {ios} or later. Update iOS, or keep using the app with an Engine on a computer.",
  },
  /** What the page found, after that line. */
  lacks: "It lacks {features}.",
  version: "It is version {version}.",
  loadFailed: "Loading the core failed: {said}",
  /** The iPhone's keychain, which has the key to the saved API keys (ios-secrets.mjs). */
  keychainLocked:
    "This device's keychain does not answer, so saved API keys can be neither read nor saved now. Unlock the device and try again.",
};

/**
 * The line for a web view older than FLOOR, then what was found.
 * @param {string} userAgent the web view's
 * @param {string} found one of the sentences above, filled
 */
export function tooOld(userAgent, found) {
  const line = /Chrome\/\d+/u.test(userAgent) ? strings.tooOld.android : strings.tooOld.ios;
  return `${format(line, FLOOR)} ${found}`;
}

/**
 * Fills {name} placeholders.
 * @param {string} text
 * @param {Record<string, string | number | undefined>} values
 */
export function format(text, values) {
  return text.replace(/\{(\w+)\}/gu, (match, name) => String(values[name] ?? match));
}
