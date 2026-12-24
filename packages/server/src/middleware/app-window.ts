// Which requests come from the desktop app's own window (#11270). A request from the loopback address may also be another
// program's, or a visitor's behind a proxy on this computer that adds no header. The app's shell makes a secret for each
// start of the server, hands it over (platform/env.ts) and adds it to its window's requests (desktop/window-secret.mjs).
import type { FastifyReply, FastifyRequest } from "fastify";
import { isAppWindowSecret } from "../config/runtime-config.js";

const APP_WINDOW_HEADER = "x-marinara-app-window";
const fromAppWindow = new WeakSet<FastifyRequest>();

/** The first onRequest hook: it takes the secret off the request, so no route, package or log line after it gets it. */
export function appWindowHook(request: FastifyRequest, _reply: FastifyReply, done: () => void) {
  const { headers } = request;
  const { rawHeaders } = request.raw;
  const sent = headers[APP_WINDOW_HEADER];
  if (sent !== undefined) {
    delete headers[APP_WINDOW_HEADER];
    // A legacy package gets Node's own request too. Its list of names and values keeps its length, because Node still
    // makes headersDistinct from it by that length.
    rawHeaders.forEach((name, at) => {
      if (at % 2 === 0 && name.toLowerCase() === APP_WINDOW_HEADER) rawHeaders[at + 1] = "";
    });
    if (typeof sent === "string" && isAppWindowSecret(sent)) fromAppWindow.add(request);
  }
  done();
}

/** True for a request the desktop app's own window made. Never true where no app's shell started the server. */
export function isAppWindowRequest(request: FastifyRequest): boolean {
  return fromAppWindow.has(request);
}
