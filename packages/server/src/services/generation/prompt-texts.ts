import { sliceTextToTokenBudget } from "@marinara-engine/shared";
import { measureContextBudget, type ChatMessage } from "../llm/base-provider.js";
import { type PromptPart, userMessageFromParts } from "../llm/prompt-parts.js";

/**
 * A finished user prompt whose story, card and chat texts give way before its instructions on a window that is too small
 * (`userMessageFromParts`), for prompts that come out of a template or a list of blocks. Each text is found as it stands
 * in the prompt; one that a template left out is skipped.
 */
export function userMessageWithTexts(prompt: string, texts: ReadonlyArray<string | null | undefined>): ChatMessage {
  const found: Array<{ start: number; end: number }> = [];
  const longestFirst = texts.filter((text): text is string => !!text).sort((a, b) => b.length - a.length);
  for (const text of longestFirst) {
    let start = prompt.indexOf(text);
    while (start >= 0) {
      const end = start + text.length;
      const taken = found.find((range) => start < range.end && end > range.start);
      if (!taken) {
        found.push({ start, end });
        break;
      }
      start = prompt.indexOf(text, taken.end);
    }
  }
  const parts: PromptPart[] = [];
  let cursor = 0;
  for (const { start, end } of found.sort((a, b) => a.start - b.start)) {
    parts.push(prompt.slice(cursor, start), { chatText: prompt.slice(start, end) });
    cursor = end;
  }
  return userMessageFromParts([...parts, prompt.slice(cursor)], "");
}

/**
 * The same request, with `text` shortened to half the window when the whole does not fit. For a text inside a system
 * prompt, which the context fit cuts from its end, instructions included, and for a transcript whose newest part counts.
 */
export function shortenTextForWindow(
  messages: ChatMessage[],
  text: string,
  window: { maxContext?: number; maxTokens?: number },
  keepNewest = false,
): ChatMessage[] {
  const { maxContext } = window;
  if (!text || !maxContext) return messages;
  // The fit lets the reply give way down to a quarter of the window before it shortens any text.
  const maxTokens = Math.min(window.maxTokens ?? 0, Math.floor(maxContext / 4));
  if (measureContextBudget(messages, { maxContext, maxTokens }).fits) return messages;
  const shortened = sliceTextToTokenBudget(text, Math.floor(maxContext / 2), keepNewest);
  return messages.map((message) =>
    message.content.includes(text) ? { ...message, content: message.content.replace(text, () => shortened) } : message,
  );
}
