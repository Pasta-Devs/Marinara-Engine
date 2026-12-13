import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { pauseBackgroundWork, waitForBackgroundWork } from "../services/background-work.js";

/** What the Engine is doing that nobody is waiting on, for the top bar's "Working" chip. */
export async function backgroundWorkRoutes(app: FastifyInstance) {
  // A long poll: answers at once when the list differs from `after`, else when it changes or after 25 s.
  app.get("/", async (req, reply) => {
    const parsed = z.object({ after: z.coerce.number().int().optional() }).safeParse(req.query);
    const after = parsed.success ? parsed.data.after : undefined;
    const stop = new AbortController();
    // The response closing (answered, or the page gone) ends the wait; the request stream closes once it is read.
    reply.raw.once("close", () => stop.abort());
    return waitForBackgroundWork(after ?? -1, after === undefined ? 0 : 25_000, stop.signal);
  });

  app.post("/:id/pause", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!pauseBackgroundWork(id)) return reply.status(409).send({ error: "This work can't be paused" });
    return { ok: true };
  });
}
