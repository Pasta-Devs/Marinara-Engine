import type { FastifyReply } from "fastify";
import { logger } from "../lib/logger.js";
import { CardRefusal } from "../services/characters/card-refusal.js";
import { CARD_FIELD_OUTPUT_LIMIT } from "../services/generation/card-field-generation.js";

/**
 * Answers an editor wand's request (card fields, wardrobe items, lorebook entries). A closed request aborts the model
 * call; the client words the output-limit error itself.
 */
export async function runEditorWand(
  reply: FastifyReply,
  label: string,
  run: (signal: AbortSignal) => Promise<unknown>,
) {
  const controller = new AbortController();
  const onClose = () => {
    if (!reply.raw.writableFinished) controller.abort(new Error(`${label} cancelled`));
  };
  reply.raw.once("close", onClose);
  if (reply.raw.destroyed) onClose();
  try {
    const body = await run(controller.signal);
    if (body instanceof CardRefusal) return reply.status(body.status).send(body.body);
    return reply.send(body);
  } catch (error) {
    if (controller.signal.aborted || reply.raw.destroyed) return;
    logger.error(error, `${label} failed`);
    const code = (error as { code?: unknown } | null)?.code;
    return reply.status(502).send({
      error: error instanceof Error ? error.message : `${label} failed`,
      ...(code === CARD_FIELD_OUTPUT_LIMIT ? { code } : {}),
    });
  } finally {
    reply.raw.off("close", onClose);
  }
}
