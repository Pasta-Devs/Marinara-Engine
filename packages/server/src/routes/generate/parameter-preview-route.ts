import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { previewGenerationParameters } from "../../services/generation/parameter-preview.js";
import { notFound } from "../../utils/not-found.js";

const previewSchema = z.object({
  connectionId: z.string().min(1),
  chatId: z.string().min(1).optional(),
  /**
   * Chat settings: a model the chat tries on this Connection runs with plain settings, not the saved Model's
   * (applyChatModelOverride), so show those. The model page leaves it off: it shows the saved Model.
   */
  applyChatModel: z.boolean().optional(),
});

/** Read saved settings using the same layer resolver as generation, without assembling a prompt or calling a model. */
export async function registerParameterPreviewRoute(app: FastifyInstance) {
  app.post("/parameters", async (request, reply) => {
    const input = previewSchema.parse(request.body);
    const result = await previewGenerationParameters(app.db, { ...input, applyChatModel: input.applyChatModel ?? false });
    if (result.notFound) return notFound(reply, result.notFound);
    return result.preview;
  });
}
