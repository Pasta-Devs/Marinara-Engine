// Settings → Advanced → Source mode, in the desktop app's own window (#11632). A press here only asks the app's shell,
// which shows its own question at the computer, so nobody else may open one: not a page in a browser, not a client on
// the network, not another program on the computer.
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { SourceModeReply, SourceModeState } from "@marinara-engine/shared";
import { isAppWindowRequest } from "../middleware/app-window.js";
import { isLoopbackRequest, isProxiedRequest } from "../middleware/ip-allowlist.js";
import { STATUS_POLL_RATE_LIMIT, UTILITY_SIDECAR_RATE_LIMIT } from "../middleware/rate-limit.js";
import { hasDesktopShell } from "../platform/desktop-shell.js";
import { getProfessorMariWorkspaceService } from "../services/professor-mari/workspace-agent.service.js";
import { readSourceMode, requestSourceMode } from "../services/source-mode.service.js";

const REFUSED = "Source mode is turned on and off in the desktop app's own window, on its own computer.";

export async function sourceModeRoutes(app: FastifyInstance) {
  const fromWindow = (req: FastifyRequest) =>
    isAppWindowRequest(req) && isLoopbackRequest(req) && !isProxiedRequest(req);

  app.get("/", { config: { rateLimit: STATUS_POLL_RATE_LIMIT } }, async (req, reply) => {
    if (!hasDesktopShell()) return { available: false } satisfies SourceModeState;
    if (!fromWindow(req)) return reply.status(403).send({ error: REFUSED });
    return readSourceMode();
  });

  const press = async (what: "ask" | "off" | "rebuild", req: FastifyRequest, reply: FastifyReply) => {
    if (!hasDesktopShell()) return { answer: "not-available" } satisfies SourceModeReply;
    if (!fromWindow(req)) return reply.status(403).send({ error: REFUSED });
    // The build runs outside her sandbox, so it does not start on files that she is still changing.
    if (what === "rebuild" && getProfessorMariWorkspaceService(app).isRunActive()) {
      return { answer: "busy" } satisfies SourceModeReply;
    }
    const { said, ...answer } = await requestSourceMode(what);
    // The Engine restarts once the window has the answer, or is gone.
    if (reply.raw.destroyed) said();
    else reply.raw.once("close", said);
    return answer;
  };
  const pressed = { config: { rateLimit: UTILITY_SIDECAR_RATE_LIMIT } };
  app.post("/on", pressed, (req, reply) => press("ask", req, reply));
  app.post("/off", pressed, (req, reply) => press("off", req, reply));
  app.post("/rebuild", pressed, (req, reply) => press("rebuild", req, reply));
}
