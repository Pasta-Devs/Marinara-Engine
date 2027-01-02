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
 * Where the cached part ends: how many messages are in it whole, and how much of the next one. Another message can
 * repeat its last words, so the place with the most matching text in front of it counts.
 */
function findCachedEnd(messages: string[], cachedText: string): { whole: number; rest: number } | null {
  let text = "";
  const ends = messages.map((message) => {
    const part = squash(message);
    if (part) text += (text && " ") + part;
    return text.length;
  });
  const cached = squash(cachedText);
  const end = cached.slice(-END_LENGTH);
  let best = -1;
  let longest = 0;
  for (let at = end ? text.indexOf(end) : -1; at >= 0; at = text.indexOf(end, at + 1)) {
    const stop = at + end.length;
    let matching = end.length;
    while (matching < Math.min(cached.length, stop) && cached.at(-1 - matching) === text[stop - 1 - matching])
      matching++;
    if (matching > longest) [best, longest] = [stop, matching];
  }
  if (best < 0) return null;
  const last = ends.findIndex((at) => at >= best);
  // A cached message that got words added at its end no longer fits, so one that ends here is compared whole.
  if (ends[last] === best) return { whole: last + 1, rest: 0 };
  return { whole: last, rest: best - (ends[last]! - squash(messages[last]!).length) };
}

/**
 * Tells whether a chat's prompt still starts with what a service cached, without asking the service: the prompt is
 * built again and compared with how it was built when the reply was written. Building it can leave out what only a real
 * reply has, but it leaves that out both times. Null when the comparison would mean nothing: the cached part's end
 * is not in the built prompt, or two builds in a row already differ there (a random macro).
 */
export async function createPromptCacheCheck(
  cachedText: string,
  build: () => Promise<string[]>,
): Promise<(() => Promise<boolean>) | null> {
  const first = await build();
  const end = findCachedEnd(first, cachedText);
  if (!end) return null;
  const whole = first.slice(0, end.whole);
  const startOf = (messages: string[]) => squash(messages[end.whole] ?? "").slice(0, end.rest);
  const rest = startOf(first);
  const isSame = async () => {
    const now = await build();
    return whole.every((message, index) => message === now[index]) && startOf(now) === rest;
  };
  return (await isSame()) ? async () => !(await isSame()) : null;
}

/** What the chat would send now, led by the model and effort, which a cache depends on as well. Asks no model. */
export async function buildPromptForCacheCheck(db: DB, chats: ChatsStorage, chatId: string): Promise<string[]> {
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
  return [connection?.id ?? "", connection?.model ?? "", effort, ...messages.map((message) => message.content)];
}
