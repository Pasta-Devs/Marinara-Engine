// One small question to the game's own model, answered in JSON: who a fight is against, what a newcomer can do.
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { resolveStoredChatOptions } from "../generation/generation-parameters.js";
import { withConnectionThinkingHeadroom } from "../generation/agent-generation-parameters.js";
import { parseJSON } from "./combat-encounter-blueprint.js";
import { resolveGameConnection } from "./connection.service.js";

/** How long an answer is waited for: a proxy that never answered left a fight "being set up" for good. */
const PATIENCE = 180_000;

/** The JSON answer to one prompt. `what` names it in the log, `maxTokens` is how long the answer may be. */
export async function askGameJson(
  db: DB,
  chatId: string,
  prompt: ChatMessage[],
  { what = "cya:cast", maxTokens = 2000, debugMode }: { what?: string; maxTokens?: number; debugMode?: boolean } = {},
): Promise<{ ok: true; answer: unknown } | { ok: false; error: string }> {
  const chat = await createChatsStorage(db).getById(chatId);
  if (!chat) return { ok: false, error: "Chat not found." };
  const { conn, baseUrl } = await resolveGameConnection(createConnectionsStorage(db), null, chat);
  const provider = createLLMProvider(
    conn.provider,
    baseUrl,
    conn.apiKey,
    conn.maxContext,
    conn.openrouterProvider,
    conn.maxTokensOverride,
    conn.claudeFastMode === "true",
    conn.treatAsLocalEndpoint === "true",
    conn.defaultParameters,
    conn.id,
  );
  const stored = resolveStoredChatOptions(conn.defaultParameters, conn.provider, conn.model);
  // A short list needs no long thought: whatever the connection thinks at, this thinks little.
  const thinks = !!stored.reasoningEffort && stored.reasoningEffort !== "none";
  const effort = thinks ? ("low" as const) : stored.reasoningEffort;
  const signal = AbortSignal.timeout(PATIENCE);
  const asked = provider.chatComplete(prompt, {
    model: conn.model,
    signal,
    ...stored,
    ...(effort !== undefined ? { reasoningEffort: effort } : {}),
    enableThinking: thinks,
    ...(debugMode ? { debugMode } : {}),
    maxTokens: withConnectionThinkingHeadroom({
      provider: conn.provider,
      model: conn.model ?? "",
      maxTokens,
      reasoningEffort: thinks ? "low" : null,
      maxTokensOverride: conn.maxTokensOverride,
    }),
  });
  const result = await asked.catch((error: unknown) => {
    if (!signal.aborted) throw error;
    return null;
  });
  if (!result) return { ok: false, error: `The model gave no answer in ${PATIENCE / 60_000} minutes.` };
  logger.info(
    "[game/%s] chatId=%s model=%s finish=%s chars=%d",
    what,
    chatId,
    conn.model ?? "",
    result.finishReason,
    result.content?.length ?? 0,
  );
  try {
    return { ok: true, answer: parseJSON(result.content ?? "") };
  } catch {
    return { ok: false, error: "The model's answer could not be read." };
  }
}
