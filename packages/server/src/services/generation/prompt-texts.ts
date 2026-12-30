import type { ChatMessage } from "../llm/base-provider.js";

/** A story, card or chat text inside a prompt. `keepEnd`, for a transcript: on a small window its newest part stays. */
export type PromptText = string | { text: string; keepEnd?: boolean } | null | undefined;

/** The context fit leaves every text about this long, so there is nothing to mark in a shorter one. */
const SHORT_TEXT_CHARS = 32;

/**
 * Marks where `texts` stand in a finished prompt that comes out of a template or a list of blocks (`scopedParts`), so on
 * a window that is too small they give way before the instructions around them. Every place counts, since a template may
 * repeat a text; a text that a template left out is skipped.
 */
function markTexts(prompt: string, texts: readonly PromptText[]): Pick<ChatMessage, "content" | "scopedParts"> {
  const found: NonNullable<ChatMessage["scopedParts"]> = [];
  const longestFirst = texts
    .map((entry) => (typeof entry === "string" ? { text: entry } : entry))
    .filter((entry): entry is { text: string; keepEnd?: boolean } => !!entry && entry.text.length > SHORT_TEXT_CHARS)
    .sort((a, b) => b.text.length - a.text.length);
  for (const { text, keepEnd } of longestFirst) {
    let start = prompt.indexOf(text);
    while (start >= 0) {
      const end = start + text.length;
      const taken = found.find((part) => start < part.start + part.text.length && end > part.start);
      if (!taken) found.push({ start, text, ...(keepEnd ? { keepEnd } : {}) });
      start = prompt.indexOf(text, taken ? taken.start + taken.text.length : end);
    }
  }
  found.sort((a, b) => a.start - b.start);
  return { content: prompt, ...(found.length > 0 ? { scopedParts: found } : {}) };
}

/** The user message of a request of its own, with its texts marked. */
export function userMessageWithTexts(prompt: string, texts: readonly PromptText[]): ChatMessage {
  return { role: "user", contextKind: "history", ...markTexts(prompt, texts) };
}

/** The same for a system prompt that holds such texts, itself or through a template the person edited. */
export function systemMessageWithTexts(prompt: string, texts: readonly PromptText[]): ChatMessage {
  return { role: "system", ...markTexts(prompt, texts) };
}
