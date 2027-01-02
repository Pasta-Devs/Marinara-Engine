import type { ChatMessage, ChatOptions, LLMUsage, PromptCacheReport } from "@marinara-engine/shared";
import type { BaseLLMProvider } from "./base-provider.js";

export const PROMPT_CACHE_5_MINUTES_MS = 5 * 60_000;
export const PROMPT_CACHE_HOUR_MS = 60 * 60_000;

/** Repeats a request on the provider that sent it, as one that only restarts its prompt cache's time. */
export function cacheRefresher(
  provider: BaseLLMProvider,
  messages: ChatMessage[],
  options: ChatOptions,
): NonNullable<PromptCacheReport["refresh"]> {
  // Its own copy: whatever changes these turns later, this has to match what was sent, or the cache misses.
  const sent = messages.map((message) => ({ ...message }));
  return (signal) => sendCacheRefresh(provider, sent, options, signal);
}

async function sendCacheRefresh(
  provider: BaseLLMProvider,
  messages: ChatMessage[],
  options: ChatOptions,
  signal?: AbortSignal,
): Promise<LLMUsage | undefined> {
  const request: ChatOptions = {
    ...options,
    keepCacheWarm: true,
    stream: false,
    signal,
    onPromptCached: undefined,
    onToken: undefined,
    onThinking: undefined,
    onResponseParts: undefined,
    onEncryptedReasoning: undefined,
    onChatCompletionsReasoning: undefined,
    onRateLimitPause: undefined,
  };
  // Tools come first in what a service caches, so a request that had them needs the path that sends them.
  if (request.tools?.length) return (await provider.chatComplete(messages, request)).usage;
  const reply = provider.chat(messages, request);
  let part = await reply.next();
  while (!part.done) part = await reply.next();
  return part.value || undefined;
}
