import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { previewGenerationParameters } from "../../services/generation/parameter-preview.js";
import { notFound } from "../../utils/not-found.js";

const previewSchema = z.object({ connectionId: z.string().min(1), chatId: z.string().min(1).optional() });

/** Read saved settings using the same layer resolver as generation, without assembling a prompt or calling a model. */
export async function registerParameterPreviewRoute(app: FastifyInstance) {
  app.post("/parameters", async (request, reply) => {
    const result = await previewGenerationParameters(app.db, previewSchema.parse(request.body));
    if (result.notFound) return notFound(reply, result.notFound);
    return result.preview;
  });
}
