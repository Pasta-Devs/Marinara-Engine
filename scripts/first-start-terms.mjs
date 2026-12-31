// @ts-check
// Every install asks for the age and shows the terms of use before anything else opens
// (packages/client/src/components/onboarding/FirstStartTermsScreen.tsx; in the phone apps mobile/connect/first-start.mjs).
// This is how the tests and the tools that open the app get past it, so that a change of the screen is one change here.

/**
 * Both answers as the server keeps them, by their app_settings key. The version of the terms is above any, so that a test
 * need not follow the terms.
 */
export const FIRST_START_ANSWERS = {
  "adult-confirmed": JSON.stringify({ confirmedAt: "2026-01-01T00:00:00.000Z" }),
  "terms-of-use": JSON.stringify({ version: 99, acceptedAt: "2026-01-01T00:00:00.000Z" }),
};
/** The same as a browser keeps them in its localStorage (use-first-start-terms.ts). */
export const FIRST_START_STORAGE = Object.fromEntries(
  Object.entries(FIRST_START_ANSWERS).map(([key, answer]) => [`marinara-${key}`, answer]),
);
/** What starts the iPhone app past its own screen: an argument stands before what the app saved (UserDefaults). */
export const FIRST_START_LAUNCH_ARGUMENTS = ["-adultAt", "1", "-terms", "99"];

/** Saves the answers on a test's own Engine. @param {string} origin the server's, or that of a client in front of it */
export async function answerFirstStartOnServer(origin) {
  for (const [key, value] of Object.entries(FIRST_START_ANSWERS)) {
    const saved = await fetch(`${origin}/api/app-settings/${key}`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
      body: JSON.stringify({ value }),
    });
    if (!saved.ok) throw new Error(`The first start's answer "${key}" could not be saved (${saved.status})`);
  }
}

/**
 * A new install opens the language screen and not the app. This answers it with English and keeps every other setting.
 * @param {string} settings the address of the Engine's `ui` setting: <origin>/api/app-settings/ui
 */
export async function skipLanguageScreen(settings) {
  const { value } = await (await fetch(settings)).json();
  const current = value ? JSON.parse(value) : { firstStartLanguage: "ask" };
  if (current.firstStartLanguage !== "ask") return;
  const saved = await fetch(settings, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ value: JSON.stringify({ ...current, firstStartLanguage: "done" }) }),
  });
  if (!saved.ok) throw new Error(`The settings could not be saved (${saved.status})`);
}

/**
 * Runs in the page, on either screen: answers Yes, and accepts the terms once they show. Call it until it answers true,
 * which it does when it has accepted. It uses nothing from outside itself.
 */
export function clickPastFirstStart() {
  const click = (/** @type {string} */ answer) => {
    const button = /** @type {HTMLElement | null} */ (document.querySelector(`[data-answer="${answer}"]`));
    if (!button || !button.getClientRects().length) return false;
    button.click();
    return true;
  };
  click("yes");
  return click("accept");
}
