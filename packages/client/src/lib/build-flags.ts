// The client's build flags, read here and nowhere else in the client (#10605). The build fills them in: Vite replaces
// `import.meta.env` from the environment the client is built in, and vite.config.ts defines __MARINARA_BUILD_COMMIT__.
// RUNS_ON_PHONE is the one the build does not decide: the phone app marks the page it serves. A Node regression has no
// `import.meta.env`, hence the `?.`, which Vite replaces the same way.

declare const __MARINARA_BUILD_COMMIT__: string | null;

/** Marinara Lite (Dockerfile.lite builds with `VITE_MARINARA_LITE=true`): no local models, speech or memory recall. */
export const IS_LITE_BUILD = import.meta.env?.VITE_MARINARA_LITE === "true";

/**
 * The Engine's core runs on this phone: the page is the client packaged in the phone app, whose index.html carries this
 * mark (mobile/phone-client.mjs). False in every client a computer serves, so also in one the app opens on another
 * machine. True hides what a phone's core cannot do (#11270); the build itself is the same one.
 */
export const RUNS_ON_PHONE =
  typeof document !== "undefined" &&
  document.querySelector?.('meta[name="marinara-core"]')?.getAttribute("content") === "phone";

const phoneMark = (name: string) =>
  RUNS_ON_PHONE ? (document.querySelector?.(`meta[name="${name}"]`)?.getAttribute("content") ?? null) : null;

/** Which phone app packs this page, as its build marks it (mobile/phone-client.mjs), or null off a phone. */
export const PHONE_APP: "android" | "ios" | null = ((app) => (app === "android" || app === "ios" ? app : null))(
  phoneMark("marinara-phone-app"),
);

/**
 * The release channel this page's build follows (release-channels.json), when CI built it for one: a bundle of the
 * Android app or an iPhone TestFlight build. Null in the stores' builds and off a phone.
 */
export const PHONE_CHANNEL: string | null = phoneMark("marinara-phone-channel");

/** The branch of that channel, such as staging. */
export const PHONE_BRANCH: string | null = phoneMark("marinara-phone-branch");

/** The Engine can run models itself: chat, helper, embedding, voice and speech models. Not in Lite, nor on a phone. */
export const HAS_LOCAL_MODELS = !IS_LITE_BUILD && !RUNS_ON_PHONE;

/** Vite's dev server, not a production build. False in a Node regression, where import.meta.env is unset. */
export const IS_DEV_BUILD = import.meta.env?.DEV === true;

/** The commit the client was built from, or null. Null too where nothing defines it, as in a Node regression. */
export const BUILD_COMMIT: string | null =
  typeof __MARINARA_BUILD_COMMIT__ === "string" ? __MARINARA_BUILD_COMMIT__ : null;
