// @ts-check
// The encryption of the saved API keys and other secrets on the iPhone (#11270): the core's HostSecrets
// (packages/server/src/platform-web/host-secrets.ts) over the app, which does it with iOS's CryptoKit and a key from the
// keychain (ios/App/EngineCore/Sources/EngineCore/SecretsPlugin.swift). No key comes here.
//
// The core's code asks for a saved key in the middle of synchronous work, in a hundred places. So these calls wait for
// the app: a synchronous XMLHttpRequest, which a page may not hold itself up with and a worker may. The core's worker
// makes them itself, since the page could only answer it later. Its key for the app opens this plugin and no other.

import { strings } from "./strings.mjs";

/** XMLHttpRequest's own functions, so a later change of them in the worker does not see the key. */
const { open, send, setRequestHeader } = globalThis.XMLHttpRequest?.prototype ?? {};

/** What was opened last is kept, since a list of Connections asks for each of its keys several times. */
const KEPT = 500;

/**
 * Opens the app's encryption with the key that takeSecretsKey() (ios-app.mjs) took off the page.
 * @param {string} key
 */
export function openAppSecrets(key) {
  /** @param {string} call @param {string} text @returns {string | null} the app's answer, null when no key opens `text` */
  const ask = (call, text) => {
    const bytes = new TextEncoder().encode(text);
    const request = new XMLHttpRequest();
    // The app checks the length: WebKit hands it no bytes at all for some kinds of body.
    open.call(request, "POST", `marinara-core://app/secrets/${call}?length=${bytes.byteLength}`, false);
    request.responseType = "arraybuffer";
    setRequestHeader.call(request, "X-Marinara-Key", key);
    send.call(request, bytes);
    if (request.status === 422) return null;
    if (request.status === 503) throw new Error(strings.keychainLocked);
    if (request.status !== 200) throw new Error(`The app did not ${call} a saved secret (${request.status})`);
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(request.response);
  };
  /** @param {string} call @param {string} text */
  const answer = (call, text) => /** @type {string} */ (ask(call, text));
  /** @type {Map<string, string>} */
  const opened = new Map();
  return {
    /** @param {string} plaintext */
    seal: (plaintext) => answer("seal", plaintext),
    /** @param {string} sealed */
    open(sealed) {
      const known = opened.get(sealed);
      if (known !== undefined) return known;
      const plaintext = ask("open", sealed);
      if (opened.size >= KEPT) opened.clear();
      if (plaintext !== null) opened.set(sealed, plaintext);
      return plaintext;
    },
    /** @param {string} purpose */
    derive: (purpose) => Uint8Array.from(answer("derive", purpose).match(/../g) ?? [], (byte) => parseInt(byte, 16)),
  };
}
