import { estimateTextTokens, sliceTextToTokenBudget } from "@marinara-engine/shared";

const MIN_MEMORY_RECALL_BUDGET_TOKENS = 384;
const MIN_RECALLED_MEMORY_TOKENS = 96;
const MEMORY_RECALL_CONTEXT_SHARE = 0.15;
const RECALL_TRUNCATION_MARKER = "\n...[recalled memory truncated]...\n";

export function truncateRecalledMemory(content: string, tokenBudget: number): string {
  if (estimateTextTokens(content) <= tokenBudget) return content;
  const availableTokens = Math.floor(tokenBudget) - estimateTextTokens(RECALL_TRUNCATION_MARKER);
  if (availableTokens <= 0) return sliceTextToTokenBudget(content, tokenBudget);
  const head = sliceTextToTokenBudget(content, Math.ceil(availableTokens * 0.7)).trimEnd();
  const tail = sliceTextToTokenBudget(content, availableTokens - estimateTextTokens(head), true).trimStart();
  return `${head}${RECALL_TRUNCATION_MARKER}${tail}`;
}

/** The most tokens recalled memories may take: a share of the context window, or no limit when it is unknown. */
export function memoryRecallBudgetTokens(maxContext?: number): number {
  if (!maxContext) return Number.POSITIVE_INFINITY;
  return Math.max(MIN_MEMORY_RECALL_BUDGET_TOKENS, Math.floor(maxContext * MEMORY_RECALL_CONTEXT_SHARE));
}

/** Whole memories in rank order; only the one that reaches the budget is shortened, and the rest are left out. */
export function packRecalledMemories(
  recalled: Array<{ content: string }>,
  maxContext?: number,
): { lines: string[]; estimatedTokens: number; budgetTokens: number; trimmed: boolean } {
  const budgetTokens = memoryRecallBudgetTokens(maxContext);

  const lines: string[] = [];
  let estimatedTokens = 0;
  let trimmed = false;

  for (const memory of recalled) {
    const remainingTokens = budgetTokens - estimatedTokens;
    if (remainingTokens < MIN_RECALLED_MEMORY_TOKENS) {
      trimmed = true;
      break;
    }

    const packed = truncateRecalledMemory(memory.content, remainingTokens);
    const packedTokens = estimateTextTokens(packed.trim());
    if (packedTokens <= 0 || packedTokens > remainingTokens) {
      trimmed = true;
      break;
    }

    lines.push(packed);
    estimatedTokens += packedTokens;
    if (packed !== memory.content) trimmed = true;
  }

  return { lines, estimatedTokens, budgetTokens, trimmed };
}
