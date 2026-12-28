// @ts-check
// How the core's page calls the iPhone app (#11270). WebKit's messages between a page and its app carry no binary data,
// so the page fetches from its own scheme, marinara-core://app, which the app answers: a plugin of the app has every
// address under its name (ios/App/EngineCore/Sources/EngineCore/CoreScheme.swift), and bytes travel as the request's
// and the answer's body.
//
// The app answers a call only with the key of this load of the page. It puts the key on window at document start, in
// the main frame alone, and takeApp() takes it off: the embedder (embedder.mjs) calls it before anything else runs and
// hands the function it gets to each plugin's page half. No frame ever has the key, and no later script finds it.
// The secret this iPhone marks its downloaded packages with comes the same way, and takePackageKey() takes it off. So does
// the key for the one part of the app that answers the core's worker itself, its encryption (ios-secrets.mjs).

const KEY = "marinaraCoreKey";
const PACKAGE_KEY = "marinaraPackageKey";
const SECRETS_KEY = "marinaraSecretsKey";
/** Takes `name` off the page, so nothing that runs later finds it. @param {string} name */
function take(name) {
  const page = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis));
  const value = page[name];
  delete page[name];
  return typeof value === "string" ? value : undefined;
}

/** The page's own fetch, so a later change of window.fetch does not see the key. */
const { fetch } = globalThis;

/**
 * Calls the app: `address` is `<plugin>/<call>?<fields>`. Bytes in `body` are copied when this is called, so the caller
 * may use its buffer again. Resolves once the answer's head is here.
 * @typedef {(address: string, options?: { body?: Uint8Array, signal?: AbortSignal }) => Promise<Response>} CallApp
 */

/**
 * Takes this page's way to the app, which only the first call gets.
 * @returns {CallApp}
 */
export function takeApp() {
  const key = take(KEY);
  if (key === undefined) {
    throw new Error("This page has no way to the app: it is not the iPhone app's core page, or another script took it");
  }
  return (address, { body, signal } = {}) =>
    fetch(`marinara-core://app/${address}`, {
      method: "POST",
      headers: { "X-Marinara-Key": key },
      body: /** @type {Uint8Array<ArrayBuffer> | undefined} */ (body),
      signal,
    });
}

/**
 * Takes the secret this iPhone marks the packages it downloads with (PackageKey.swift). Empty when the app could not
 * read it: the core then runs no package's code.
 */
export const takePackageKey = () => take(PACKAGE_KEY) ?? "";

/** Takes the key with which the core's worker calls the app's encryption, and nothing else of the app. */
export const takeSecretsKey = () => take(SECRETS_KEY);
