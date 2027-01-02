// Settings → Advanced → Updates → Release channel, in the desktop app's own window. A switch here only asks the app's
// shell, which shows its own question at the computer, so nobody else may ask: not a page in a browser, not a client on
// the network, not another program on the computer.
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { DesktopChannelReply, DesktopChannelState } from "@marinara-engine/shared";
import { isAppWindowRequest } from "../middleware/app-window.js";
import { isLoopbackRequest, isProxiedRequest } from "../middleware/ip-allowlist.js";
import { STATUS_POLL_RATE_LIMIT, UTILITY_SIDECAR_RATE_LIMIT } from "../middleware/rate-limit.js";
import { hasDesktopShell } from "../platform/desktop-shell.js";
import { readDesktopChannel, requestDesktopChannel } from "../services/desktop-channel.service.js";

const REFUSED = "The release channel is chosen in the desktop app's own window, on its own computer.";

export async function desktopChannelRoutes(app: FastifyInstance) {
  const fromWindow = (req: FastifyRequest) =>
    isAppWindowRequest(req) && isLoopbackRequest(req) && !isProxiedRequest(req);

  app.get("/", { config: { rateLimit: STATUS_POLL_RATE_LIMIT } }, async (req, reply) => {
    if (!hasDesktopShell()) return { available: false } satisfies DesktopChannelState;
    if (!fromWindow(req)) return reply.status(403).send({ error: REFUSED });
    return readDesktopChannel();
  });

  app.post<{ Body: { channel?: unknown } }>(
    "/switch",
    { config: { rateLimit: UTILITY_SIDECAR_RATE_LIMIT } },
    async (req, reply: FastifyReply) => {
      if (!hasDesktopShell()) return { answer: "not-available" } satisfies DesktopChannelReply;
      if (!fromWindow(req)) return reply.status(403).send({ error: REFUSED });
      const id = req.body?.channel;
      if (typeof id !== "string") return reply.status(400).send({ error: "channel must be a channel id" });
      const { answered, said } = requestDesktopChannel(id);
      if (reply.raw.destroyed) said();
      else reply.raw.once("close", said);
      return answered;
    },
  );
}
