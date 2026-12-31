import type { ChatMessage } from "./base-provider.js";

/** A piece of a prompt. Chat text is sent whole; only when the prompt is larger than the model's window it gives way. */
export type PromptPart = string | { chatText: string };

/**
 * One user message built from several pieces. The context fit knows which of them are chat text (`scopedParts`), so on a
 * window that is too small it shortens those and keeps the instructions around them. Use it instead of a fixed length.
 */
export function userMessageFromParts(parts: readonly PromptPart[], separator = "\n"): ChatMessage {
  const scopedParts: NonNullable<ChatMessage["scopedParts"]> = [];
  let content = "";
  parts.forEach((part, index) => {
    if (index > 0) content += separator;
    const text = typeof part === "string" ? part : part.chatText;
    if (typeof part !== "string" && text) scopedParts.push({ start: content.length, text });
    content += text;
  });
  return { role: "user", content, contextKind: "history", ...(scopedParts.length > 0 ? { scopedParts } : {}) };
}
