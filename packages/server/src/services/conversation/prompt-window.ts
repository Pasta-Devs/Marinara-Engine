import { estimateTextTokens, sliceTextToTokenBudget } from "@marinara-engine/shared";

import {
  mergeModelContextLimit,
  resolveStoredModelContextLimit,
  type ModelAccessPolicy,
} from "../generation/model-access-policy.js";
import { measureContextBudget, type ChatMessage } from "../llm/base-provider.js";

/** The window of the model a prompt is for. Without `maxContext` it is unknown and every text goes whole. */
export type PromptWindow = { maxContext?: number; maxTokens?: number };

/** The window a chat's reply will have, before its provider is set up: the model's, then each parameter layer's own. */
export function resolvePromptWindow(args: {
  policy: ModelAccessPolicy;
  maxTokens: number;
  parameterLayers: ReadonlyArray<Record<string, unknown> | null | undefined>;
}): PromptWindow {
  let maxContext = args.policy.effectiveMaxContext;
  let maxTokens = args.maxTokens;
  for (const layer of args.parameterLayers) {
    if (!layer) continue;
    if (typeof layer.maxTokens === "number" && layer.maxTokens > 0) maxTokens = layer.maxTokens;
    maxContext = mergeModelContextLimit(args.policy, maxContext, resolveStoredModelContextLimit(args.policy, layer));
  }
  return { maxContext, maxTokens };
}

/**
 * How many tokens text from another chat may take in a prompt that already holds `messages`: half of the room that is
 * left, so the blocks after it have room too. A chat that fills its window still gives it a quarter, and the context
 * fit drops that chat's oldest messages for it.
 */
export function linkedTextBudget(messages: ChatMessage[], { maxContext, maxTokens }: PromptWindow): number {
  if (!maxContext) return Number.POSITIVE_INFINITY;
  const { inputBudget, estimatedTokens } = measureContextBudget(messages, { maxContext, maxTokens });
  return Math.floor(Math.max(inputBudget / 4, (inputBudget - estimatedTokens) / 2));
}

/** The newest of `lines` (oldest first) that fit `budget` tokens. The newest one is always there, by its end if need be. */
export function newestLinesWithin(lines: readonly string[], budget: number): string[] {
  const kept: string[] = [];
  let left = budget;
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index]!;
    const tokens = estimateTextTokens(line) + 1;
    if (tokens > left) {
      if (kept.length === 0) kept.push(`…${sliceTextToTokenBudget(line, left - 1, true)}`);
      break;
    }
    left -= tokens;
    kept.unshift(line);
  }
  return kept;
}

/**
 * A system prompt that holds story, card or chat `texts`, for a call of its own. The context fit cuts a system prompt
 * from its end, where the rules for the answer stand, so on a window that is too small the texts give way here first,
 * longest first. `keepEnd` for a transcript: its newest part stays.
 */
export function fitSystemPrompt(
  prompt: string,
  texts: ReadonlyArray<{ text: string; keepEnd?: boolean }>,
  others: ChatMessage[],
  { maxContext, maxTokens = 0 }: PromptWindow,
): string {
  if (!maxContext) return prompt;
  let fitted = prompt;
  for (const { text, keepEnd } of [...texts].sort((a, b) => b.text.length - a.text.length)) {
    // The fit lets the reply give way down to a quarter of the window before any text.
    const { inputBudget, estimatedTokens } = measureContextBudget([{ role: "system", content: fitted }, ...others], {
      maxContext,
      maxTokens: Math.min(maxTokens, Math.floor(maxContext / 4)),
    });
    if (estimatedTokens <= inputBudget) break;
    const at = text ? fitted.indexOf(text) : -1;
    if (at < 0) continue;
    const room = estimateTextTokens(text) - (estimatedTokens - inputBudget);
    fitted = fitted.slice(0, at) + sliceTextToTokenBudget(text, room, keepEnd) + fitted.slice(at + text.length);
  }
  return fitted;
}
