import { estimateTextTokens, sliceTextToTokenBudget } from "@marinara-engine/shared";

import { measureContextBudget, type ChatMessage, type LLMToolDefinition } from "../llm/base-provider.js";

/** The window of the model a prompt is for, and the tools sent along. Without `maxContext` every text goes whole. */
export type PromptWindow = { maxContext?: number; maxTokens?: number; tools?: LLMToolDefinition[] };

/** The reply counts for a quarter of the window at most: a large Max tokens must not take all the room for text. */
function measurePrompt(messages: ChatMessage[], maxContext: number, { maxTokens = 0, tools }: PromptWindow) {
  const { inputBudget, estimatedTokens } = measureContextBudget(messages, {
    maxContext,
    maxTokens: Math.min(maxTokens, Math.floor(maxContext / 4)),
    tools,
  });
  return { inputBudget, free: inputBudget - estimatedTokens };
}

/** The tokens still free in a prompt that holds `messages`. Below zero, the prompt is that much too large. */
export function freePromptTokens(messages: ChatMessage[], window: PromptWindow): number {
  return window.maxContext ? measurePrompt(messages, window.maxContext, window).free : Number.POSITIVE_INFINITY;
}

/**
 * How many tokens text from another chat may take in a prompt that already holds `messages`: half of the room that is
 * left, so the blocks after it have room too. A chat that fills its window still gives it a quarter, and the context
 * fit drops that chat's oldest messages for it.
 */
export function linkedTextBudget(messages: ChatMessage[], window: PromptWindow): number {
  if (!window.maxContext) return Number.POSITIVE_INFINITY;
  const { inputBudget, free } = measurePrompt(messages, window.maxContext, window);
  return Math.floor(Math.max(inputBudget / 4, free / 2));
}

/** What `lines` take of a budget for `newestLinesWithin`. */
export function linesTokens(lines: readonly string[]): number {
  return lines.reduce((sum, line) => sum + estimateTextTokens(line) + 1, 0);
}

/** The newest of `lines` (oldest first) that fit `budget` tokens, the end of the newest one if not even that fits. */
export function newestLinesWithin(lines: readonly string[], budget: number): string[] {
  const kept: string[] = [];
  let left = budget;
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index]!;
    const tokens = linesTokens([line]);
    if (tokens > left) {
      if (kept.length === 0 && left > 1) kept.push(`…${sliceTextToTokenBudget(line, left - 1, true)}`);
      break;
    }
    left -= tokens;
    kept.unshift(line);
  }
  return kept;
}

/**
 * A system prompt that holds story, card or chat `texts`, for a call of its own. The context fit cuts a system prompt
 * from its end, where the rules for the answer stand, so on a window that is too small the texts give way here first.
 * A transcript (`keepEnd`) goes first, down to its newest part, a quarter of the window. Then the longest text does.
 */
export function fitSystemPrompt(
  prompt: string,
  texts: ReadonlyArray<{ text: string; keepEnd?: boolean }>,
  others: ChatMessage[],
  window: PromptWindow,
): string {
  let fitted = prompt;
  const left = texts.map((entry) => ({ ...entry }));
  const shorten = (entry: (typeof left)[number], atLeast: number) => {
    const free = freePromptTokens([{ role: "system", content: fitted }, ...others], window);
    const at = free < 0 && entry.text ? fitted.indexOf(entry.text) : -1;
    if (at < 0) return;
    // One token less, for rounding: the next text must not lose its last letters for it.
    const room = Math.max(atLeast, estimateTextTokens(entry.text) + free - 1);
    const shortened = sliceTextToTokenBudget(entry.text, room, entry.keepEnd);
    fitted = fitted.slice(0, at) + shortened + fitted.slice(at + entry.text.length);
    entry.text = shortened;
  };
  for (const entry of left) if (entry.keepEnd) shorten(entry, Math.floor((window.maxContext ?? 0) / 4));
  for (const entry of left.sort((a, b) => b.text.length - a.text.length)) shorten(entry, 0);
  return fitted;
}
