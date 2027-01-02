import { DEFAULT_GENERATION_PARAMS, type GenerationParameters } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { parseExtra } from "../../routes/generate/generate-route-utils.js";
import type { ChatsStorage } from "../chats/chat-records.js";
import { peekChatPrompt } from "../prompt/peek-prompt.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { applyChatModelOverride, readChatModelOverride } from "./connection-resolution.js";
import { resolveReasoningMacroValue } from "./provider-generation-runtime.js";

/** Providers join neighbouring messages with more or fewer blank lines, which must not count as a change. */
const squash = (text: string) => text.replace(/\s+/gu, " ").trim();
/** Enough of the cached part's end to find it again, and not a short "Yes." somewhere else. */
const END_LENGTH = 400;

/**
 * Tells whether a chat's prompt still starts with what a service cached, without asking the service: the prompt is
 * built again and compared with how it was built when the reply was written. Building it can leave out what only a real
 * reply has, but it leaves that out both times. Null when the comparison would mean nothing: the cached part's end
 * is not in the built prompt, or two builds in a row already differ there (a random macro).
 */
export async function createPromptCacheCheck(
  cachedText: string,
  build: () => Promise<string>,
): Promise<(() => Promise<boolean>) | null> {
  const end = squash(cachedText).slice(-END_LENGTH);
  const first = squash(await build());
  const at = end ? first.lastIndexOf(end) : -1;
  if (at < 0) return null;
  const cached = first.slice(0, at + end.length);
  if (!squash(await build()).startsWith(cached)) return null;
  return async () => !squash(await build()).startsWith(cached);
}

/** What the chat would send now, led by the model and effort, which a cache depends on as well. Asks no model. */
export async function buildPromptForCacheCheck(db: DB, chats: ChatsStorage, chatId: string): Promise<string> {
  const [chat, { messages, parameters }] = await Promise.all([
    chats.getById(chatId),
    // Advanced Memory builds its prompt with model calls, so those chats are not checked.
    peekChatPrompt(
      db,
      chats,
      chatId,
      { current: true },
      () => Promise.reject(new Error("A chat with Advanced Memory cannot be checked")),
      true,
    ),
  ]);
  const connections = createConnectionsStorage(db);
  const stored = chat?.connectionId ? await connections.getById(chat.connectionId) : await connections.getDefault();
  const connection = chat && stored ? applyChatModelOverride(stored, readChatModelOverride(chat)) : null;
  const effort =
    chat && connection
      ? resolveReasoningMacroValue({
          connection,
          chatMode: chat.mode,
          chatParameters: parseExtra(chat.metadata).chatParameters,
          // The preset's own level, where a preset builds the prompt.
          baseReasoningEffort: parameters
            ? ((parameters as Partial<GenerationParameters>).reasoningEffort ?? null)
            : DEFAULT_GENERATION_PARAMS.reasoningEffort,
        })
      : "";
  return [connection?.id, connection?.model, effort, ...messages.map((message) => message.content)].join("\n");
}
