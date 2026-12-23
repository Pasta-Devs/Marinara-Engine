import type { FastifyReply, FastifyRequest } from "fastify";

const SECURITY_HEADERS: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Origin-Agent-Cluster": "?1",
  // Keep user-authored remote media available without disclosing the local
  // Marinara URL in browser or CSS subresource requests.
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Permitted-Cross-Domain-Policies": "none",
};

const PERMISSIONS_POLICY = [
  "camera=(self)",
  "microphone=(self)",
  "display-capture=(self)",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "serial=()",
  "xr-spatial-tracking=()",
].join(", ");

const contentSecurityPolicy = (connections: string) =>
  [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    // 'wasm-unsafe-eval' lets package client scripts compile WebAssembly (#10847); eval() and new Function() stay refused.
    "script-src 'self' 'wasm-unsafe-eval' https://sdk.scdn.co https://www.youtube.com https://s.ytimg.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${connections}`,
    "frame-src 'self' https://sdk.scdn.co https://accounts.spotify.com https://www.youtube.com https://www.youtube-nocookie.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join("; ");
const CONTENT_SECURITY_POLICY = contentSecurityPolicy("http: https: ws: wss:");
const PHONE_CONTENT_SECURITY_POLICY = contentSecurityPolicy("https: wss:");

export function securityHeadersHook(_request: FastifyRequest, reply: FastifyReply, done: () => void) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    reply.header(name, value);
  }
  // Raw SSE responses call reply.raw.writeHead and skip reply.header; Node merges setHeader values into writeHead.
  reply.raw.setHeader("X-Robots-Tag", "noindex, nofollow");
  reply.header("Permissions-Policy", PERMISSIONS_POLICY);
  reply.header("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  done();
}

/**
 * What the phone apps send in their place, with their core's answers (core-entry.ts) and with the interface's own files
 * (mobile/build-client.mjs): the interface opens no http: or ws: connection but to its own server. Android's web view
 * sends a cookie for 127.0.0.1, and with it the secret that guards that server, to every port there. The app refuses such
 * a request itself, but sees neither a WebSocket nor where a redirect leads, and the browser checks this policy for both.
 * The client asks the Engine for everything else.
 */
export function phoneSecurityHeadersHook(request: FastifyRequest, reply: FastifyReply, done: () => void) {
  securityHeadersHook(request, reply, () => {
    reply.header("Content-Security-Policy", PHONE_CONTENT_SECURITY_POLICY);
    done();
  });
}
