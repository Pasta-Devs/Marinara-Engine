// @ts-check
// How the server knows a request comes from the app's own window (README, "The window's secret"). The loopback address
// does not say so: other programs on this computer have it too, and so do a proxy's visitors. main.mjs makes a secret
// for each start of its server, hands it over in the environment and adds it to its window's requests as a header. The
// server reads both under the same names (packages/server/src/platform/env.ts and middleware/app-window.ts).
import { randomBytes } from "node:crypto";

export const WINDOW_SECRET_ENV = "MARINARA_APP_WINDOW_SECRET";
export const WINDOW_SECRET_HEADER = "x-marinara-app-window";

export const makeWindowSecret = () => randomBytes(32).toString("base64url");

/**
 * A request's headers as they go out: with the secret when it goes to `origin`, over HTTP or as a WebSocket, and
 * without that header anywhere else. Chromium asks again for each redirect, with the headers of the request before it.
 * @param {Record<string, string>} headers
 * @param {string} url
 * @param {string} origin The server's origin, or "" when the request gets no secret.
 * @param {string} secret
 */
export function withWindowSecret(headers, url, origin, secret) {
  const sent = Object.fromEntries(
    Object.entries(headers).filter(([name]) => name.toLowerCase() !== WINDOW_SECRET_HEADER),
  );
  // ws: and wss: are the origin's own http: and https:.
  if (origin && URL.parse(url.replace(/^ws/u, "http"))?.origin === origin) sent[WINDOW_SECRET_HEADER] = secret;
  return sent;
}
