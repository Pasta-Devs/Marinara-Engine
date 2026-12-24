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
