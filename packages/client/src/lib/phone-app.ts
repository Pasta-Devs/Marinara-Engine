// The iPhone and Android apps (mobile/), as a page in their web view knows them. RUNS_ON_PHONE (build-flags.ts) says that
// the Engine itself runs on this phone.

/**
 * The address of the link that shows the app's first screen, where the person picks an Engine. It has to be a link that
 * the person taps, in the page itself: each app looks for this address and opens nothing (HostPlugin.java and
 * engine_page.js on Android, EngineViewController.swift on iOS).
 */
export const APP_CHANGE_ENGINE_URL = "marinara-engine-app:change";

/** The page shows in one of the apps. Both add the name to their web view's User-Agent; the old Android app has its own. */
export function isInPhoneApp(): boolean {
  return typeof navigator !== "undefined" && /\bMarinaraEngineApp\b/u.test(navigator.userAgent ?? "");
}

/**
 * The version of the terms of use that the person accepted in the app before it opened this page, or 0. The app opens no
 * Engine without that and a Yes to the question for the age, and its script says so before the page's own run
 * (engine_page.js on Android, engine-page.js on iOS). An app from before the question says nothing, and the page asks then.
 */
export function termsAcceptedInPhoneApp(): number {
  if (typeof window === "undefined") return 0;
  const version = (window as { MarinaraAndroid?: { termsVersion?: unknown } }).MarinaraAndroid?.termsVersion;
  return isInPhoneApp() && typeof version === "number" ? version : 0;
}

/**
 * The largest JSON profile that Import Profile takes when the Engine runs on this phone. This page and the core hold a
 * JSON whole, several times over, and Android ended the app's page at 226 MiB (#11560); a ZIP goes through in pieces,
 * whatever its size. The core refuses by the same number (APP_SETTINGS in mobile/core/core-page.mjs), and
 * mobile-core-relay-protocol.regression.ts fails when the two differ.
 */
export const PHONE_PROFILE_JSON_LIMIT_BYTES = 32 * 1024 * 1024;
