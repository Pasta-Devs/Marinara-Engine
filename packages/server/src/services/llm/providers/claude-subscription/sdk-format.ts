// What the Claude (Subscription) provider hands the Agent SDK as its prompt, and the details it reads from an SDK
// error. No Node here: claude-subscription.provider.ts runs the SDK.
import type { ChatMessage } from "../../base-provider.js";
import { buildAssistantPrefillContinuationPrompt } from "./assistant-prefill.js";
import type { SdkUserMessageForPrompt } from "./jsonl-entries.js";

const SDK_ERROR_DETAIL_LIMIT = 1600;

function compactSdkErrorText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const compact = value.trim().replace(/\s+/g, " ");
  return compact ? compact.slice(0, SDK_ERROR_DETAIL_LIMIT) : null;
}

export function collectSdkErrorDetails(err: unknown, seen = new Set<unknown>()): string[] {
  if (!err || seen.has(err)) return [];
  seen.add(err);

  const parts: string[] = [];
  if (err instanceof Error) {
    const message = compactSdkErrorText(err.message);
    if (message) parts.push(message);
  } else {
    const message = compactSdkErrorText(String(err));
    if (message && message !== "[object Object]") parts.push(message);
  }

  if (typeof err === "object") {
    const record = err as Record<string, unknown>;
    for (const key of ["stderr", "stdout", "details", "detail", "code", "status"]) {
      const value = compactSdkErrorText(record[key]);
      if (value) parts.push(`${key}: ${value}`);
    }
    const errors = record.errors;
    if (Array.isArray(errors)) {
      for (const item of errors) parts.push(...collectSdkErrorDetails(item, seen));
    }
    if (record.cause) parts.push(...collectSdkErrorDetails(record.cause, seen));
  }

  return Array.from(new Set(parts));
}

/**
 * Wrap a single SDK-shaped user message in an AsyncIterable suitable for the
 * SDK's `prompt: AsyncIterable<SDKUserMessage>` form. We yield once and
 * return — the SDK consumes one message and proceeds to generation.
 *
 * The `unknown` cast on the yielded value is because `SdkUserMessageForPrompt`
 * is declared locally (in `jsonl-entries.ts`, kept SDK-free); structurally it
 * matches the SDK's `SDKUserMessage` shape for the fields we set. The cast
 * happens at the `query()` call site where the SDK type narrows it.
 */
export async function* singleMessageIterable(msg: SdkUserMessageForPrompt): AsyncIterable<unknown> {
  yield msg;
}

/**
 * Extract system-role messages into a single concatenated string for the
 * SDK's `systemPrompt` option, used by both the fold path and the resume
 * path. System messages never ride in the JSONL.
 */
export function extractSystemPrompt(messages: ChatMessage[]): string | undefined {
  const blocks: string[] = [];
  for (const m of messages) {
    if (m.role !== "system") continue;
    const text = m.content?.trim();
    if (text) blocks.push(text);
  }
  return blocks.length > 0 ? blocks.join("\n\n") : undefined;
}

/**
 * Render the chat history into the single-string `prompt` form the Agent SDK
 * accepts. We extract system messages so they can be passed through the
 * dedicated `systemPrompt` option (preserving system/user separation), then
 * fold the rest of the conversation into a labelled transcript so the model
 * sees prior turns even though the SDK is one-shot per call.
 *
 * Used by the fold path (legacy / fallback). The resume path uses
 * `splitHistoryForResume` + synthetic JSONL session instead.
 */
export function renderTranscript(messages: ChatMessage[]): { systemPrompt: string | undefined; prompt: string } {
  const systemBlocks: string[] = [];
  const turns: string[] = [];
  const nonSystemMessages = messages.filter((message) => message.role !== "system");
  const trailingAssistant =
    nonSystemMessages.length > 0 && nonSystemMessages[nonSystemMessages.length - 1]!.role === "assistant"
      ? nonSystemMessages[nonSystemMessages.length - 1]!
      : null;

  for (const message of messages) {
    if (message === trailingAssistant) continue;
    const text = message.content?.trim();
    if (!text) continue;
    if (message.role === "system") {
      systemBlocks.push(text);
      continue;
    }
    const label = message.role === "user" ? "User" : "Assistant";
    turns.push(`${label}: ${text}`);
  }

  if (trailingAssistant) {
    turns.push(`User: ${buildAssistantPrefillContinuationPrompt(trailingAssistant.content ?? "")}`);
  }

  // Claude Agent SDK requires a non-empty prompt; if the caller only supplied
  // system content (rare but possible during connection-test pings), inject a
  // minimal user turn so the SDK accepts the request.
  if (turns.length === 0) turns.push("User: [Start]");

  return {
    systemPrompt: systemBlocks.length ? systemBlocks.join("\n\n") : undefined,
    prompt: turns.join("\n\n"),
  };
}
