// @ts-check
// Every install asks for the age and shows the terms of use before anything else opens
// (packages/client/src/components/onboarding/FirstStartTermsScreen.tsx; in the phone apps mobile/connect/first-start.mjs).
// This is how the tests and the tools that open the app get past it, so that a change of the screen is one change here.

/** Where a browser keeps the answer (use-first-start-terms.ts). */
export const TERMS_STORAGE_KEY = "marinara-terms-of-use";
/** An answer as the browser and the server keep it, for a version above any, so that a test need not follow the terms. */
export const ACCEPTED_TERMS = JSON.stringify({ version: 99, acceptedAt: "2026-01-01T00:00:00.000Z" });
/** What starts the iPhone app past its own screen: an argument stands before what the app saved (UserDefaults). */
export const TERMS_LAUNCH_ARGUMENTS = ["-terms", "99"];

/** Saves the answer on a test's own Engine. @param {string} origin the server's, or that of a client in front of it */
export async function acceptTermsOnServer(origin) {
  const saved = await fetch(`${origin}/api/app-settings/terms-of-use`, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ value: ACCEPTED_TERMS }),
  });
  if (!saved.ok) throw new Error(`The answer to the terms of use could not be saved (${saved.status})`);
}

/**
 * Runs in the page, on either screen: types an adult's date of birth, and accepts the terms once they show. Call it until
 * it answers true, which it does when it has accepted. It uses nothing from outside itself.
 */
export function clickPastTerms() {
  const form = /** @type {HTMLFormElement | null} */ (
    document.querySelector("#first-start-terms-birth, #first:not([hidden]) form:not([hidden])")
  );
  if (form) {
    for (const [name, value] of Object.entries({ day: "1", month: "1", year: "1990" })) {
      /** @type {HTMLInputElement} */ (form.elements.namedItem(name)).value = value;
    }
    form.requestSubmit();
  }
  const accept = /** @type {HTMLElement | null} */ (
    document.querySelector(
      '[data-component="FirstStartTerms"] button[type="button"], #first:not([hidden]) #terms:not([hidden]) #accept',
    )
  );
  accept?.click();
  return Boolean(accept);
}
