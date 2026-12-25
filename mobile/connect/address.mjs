// @ts-check
// The Engine address typed on the connect screen, or read from a code there, turned into the origin the app checks, saves
// and opens.

/**
 * @typedef {{ ok: true, origin: string }
 *   | { ok: false, reason: "empty" | "invalid" | "scheme" | "credentials" }} AddressResult
 */

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const PORT_AFTER_HOST = /^\d+(?:[/?#]|$)/;

/**
 * Trims the address, assumes http when it has no scheme (an Engine on a home network has no certificate), allows only
 * http and https, and keeps only the origin: the Engine is always served from its root.
 * @param {unknown} input
 * @returns {AddressResult}
 */
export function normalizeAddress(input) {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) return { ok: false, reason: "empty" };
  // "localhost:7860" starts like a scheme, but a port follows the colon.
  const scheme = SCHEME.exec(text);
  const withScheme = scheme && !PORT_AFTER_HOST.test(text.slice(scheme[0].length)) ? text : `http://${text}`;
  /** @type {URL} */
  let url;
  try {
    url = new URL(withScheme);
  } catch (_error) {
    return { ok: false, reason: "invalid" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, reason: "scheme" };
  // A password in the address would be saved in plain text; the app asks for it when the Engine wants one.
  if (url.username || url.password) return { ok: false, reason: "credentials" };
  return { ok: true, origin: url.origin };
}

/**
 * The address in a scanned code, held to the rules for a typed one, or "" when the code holds anything else. The code
 * that an Engine shows names http or https, so nothing is assumed here: any word would pass as the name of a device.
 * @param {string} text
 * @returns {string}
 */
export function scannedAddress(text) {
  const address = /^\s*https?:\/\//i.test(text) ? normalizeAddress(text) : undefined;
  return address && address.ok ? address.origin : "";
}
