// @ts-check
// Three stand-in sites for the phone checks (emulator-smoke.mjs, and ios-sites.mjs for the UI tests): an Engine behind a
// proxy that sends every visitor without a session to a login page on another host and back, that login page, and an
// identity provider on a third host. They stand in for the likes of Authelia, Authentik, Keycloak or Cloudflare Access,
// none of which any check runs. No npm dependencies.
import { randomUUID } from "node:crypto";

/** What the checks type into the login page. It must reach no log. */
export const SECRET = "mobile-qc-typed-secret";

/**
 * Answers with a whole body and its length: the UI test's own HTTP reader decodes no chunks.
 * @param {import("node:http").ServerResponse} response
 * @param {number} status
 * @param {Record<string, string>} headers
 * @param {string} [body]
 */
function send(response, status, headers, body = "") {
  response.writeHead(status, { ...headers, "Content-Length": String(Buffer.byteLength(body)) }).end(body);
}
/** @param {import("node:http").ServerResponse} response @param {string} title @param {string} body */
const page = (response, title, body) =>
  send(
    response,
    200,
    { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    // No colors: a browser shows such a page black on white.
    `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title><style>body { font: 17px system-ui; margin: 24px }
input, button, a { display: block; font-size: 17px; margin: 0 0 16px; padding: 8px }</style><h1>${title}</h1>${body}`,
  );
/** @param {import("node:http").ServerResponse} response @param {string} name */
const attachment = (response, name) =>
  send(
    response,
    200,
    { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${name}"` },
    "a file",
  );
/** An address as an HTML attribute's text. @param {string} address */
const attribute = (address) => address.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/**
 * The three sites' request listeners.
 * @param {{ engine: string, signIn: string, provider: string }} origins each on a host of its own
 * @param {string} tag how the names of their files begin
 */
export function signInSites(origins, tag) {
  const sessions = new Set();
  const codes = new Set();
  /** Whether the login page sends a visitor whom it knows back at once, as most do while their own session lasts. */
  let remembers = false;
  /** Whether the login page ends each connection without an answer. */
  let lost = false;
  /** Back to the Engine with a code that works once, as an identity provider does. @param {string} next */
  const back = (next) => {
    const code = randomUUID();
    codes.add(code);
    return `${origins.engine}/callback?code=${code}&rd=${encodeURIComponent(next)}`;
  };
  /** @param {import("node:http").IncomingMessage} request */
  const form = async (request) => {
    let body = "";
    for await (const piece of request) body += piece;
    return new URLSearchParams(body);
  };
  /** @param {import("node:http").IncomingMessage} request */
  const address = (request) => new URL(request.url ?? "/", "http://site");

  /** @type {Record<"engine" | "signIn" | "provider", import("node:http").RequestListener>} */
  const listeners = {
    engine(request, response) {
      const url = address(request);
      // Every session of the proxy's ends, as after its time limit. With ?remembers the login page's goes on, and with
      // ?lost the login page does not answer.
      if (url.pathname === "/qc/expire") {
        sessions.clear();
        remembers = url.searchParams.has("remembers");
        lost = url.searchParams.has("lost");
        return send(response, 200, { "Content-Type": "application/json" }, "{}");
      }
      if (url.pathname === "/callback" && codes.delete(url.searchParams.get("code"))) {
        const session = randomUUID();
        sessions.add(session);
        const cookie = `qc_session=${session}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax`;
        return send(response, 302, { "Set-Cookie": cookie, Location: url.searchParams.get("rd") || "/" });
      }
      if (!sessions.has(/(?:^|; )qc_session=([^;]+)/.exec(request.headers.cookie ?? "")?.[1])) {
        const next = encodeURIComponent(request.url ?? "/");
        return send(response, 302, { Location: `${origins.signIn}/login?rd=${next}`, "Cache-Control": "no-store" });
      }
      if (url.pathname === "/api/file") {
        if (remembers) response.once("finish", () => console.info("[mobile-qc] Sent the automatic sign-in attachment"));
        return attachment(response, `${tag}-after-sign-in.zip`);
      }
      if (url.pathname.startsWith("/api/"))
        return send(response, 200, { "Content-Type": "application/json", "Cache-Control": "no-store" }, "[]");
      page(response, "Stand-in Engine", '<a id="outside" href="https://example.com/">Another site</a>');
    },
    async signIn(request, response) {
      if (lost) return void request.socket.destroy();
      const url = address(request);
      const next = url.searchParams.get("rd") ?? "/";
      if (url.pathname === "/file") return attachment(response, `${tag}-from-sign-in.zip`);
      if (request.method === "POST") {
        const to = (await form(request)).get("to");
        const provider = `${origins.provider}/consent?rd=${encodeURIComponent(next)}`;
        const headers = { "Set-Cookie": "qc_login=1; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax" };
        return send(response, 303, { ...headers, Location: to === "provider" ? provider : back(next) });
      }
      if (url.pathname === "/login" && remembers && request.headers.cookie?.includes("qc_login=1"))
        return send(response, 302, { Location: back(next), "Cache-Control": "no-store" });
      if (url.pathname === "/help") return page(response, "Sign-in help", "<p>A second page of the sign-in.</p>");
      const provider = attribute(`${origins.provider}/consent?rd=${encodeURIComponent(next)}`);
      page(
        response,
        "Stand-in login",
        `<form method="post" action="${attribute(`/login?rd=${encodeURIComponent(next)}`)}">
<input name="user" placeholder="Name" autocomplete="username">
<input name="password" type="password" placeholder="Password" autocomplete="current-password">
<button name="to" value="engine">Log in</button><button name="to" value="provider">Log in elsewhere</button></form>
<a id="help" href="/help">Help</a><a id="window" href="${provider}" target="_blank">New window</a>
<a id="file" href="/file">File</a><input id="picker" type="file" aria-label="Picture">`,
      );
    },
    provider(request, response) {
      const next = address(request).searchParams.get("rd") ?? "/";
      if (request.method === "POST") return send(response, 303, { Location: back(next) });
      page(response, "Stand-in provider", `<form method="post"><button>Allow</button></form>`);
    },
  };
  return listeners;
}
