import type { ChatUsageSummary } from "@marinara-engine/shared";
import { reportsCachedInputSeparately } from "./generation-text-utils.js";

type ExtraSource = { extra: unknown };

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function reportedCost(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Tokens one chat used: every saved swipe's reply usage (a regenerated swipe was paid for too) and every agent run.
 * A message's own extra only mirrors its shown swipe, so it counts only for a message with no swipe rows. Costs are
 * the ones services reported (generationInfo.cost); nothing is priced here.
 */
export function summarizeChatUsage(input: {
  messages: Array<ExtraSource & { id: string }>;
  swipesByMessage: Map<string, ExtraSource[]>;
  /** Agent runs for this chat: their summed tokens, as saved. */
  agentRuns: Array<{ tokensUsed: unknown }>;
}): ChatUsageSummary {
  const summary: ChatUsageSummary = {
    newInput: 0,
    cachedInput: 0,
    output: 0,
    agents: 0,
    replies: 0,
    agentCalls: 0,
    cost: null,
    costPartial: false,
  };
  let costed = 0;
  let uncosted = 0;
  const addCost = (value: unknown) => {
    const cost = reportedCost(value);
    if (cost === null) {
      uncosted++;
      return;
    }
    costed++;
    summary.cost = (summary.cost ?? 0) + cost;
  };

  const addExtra = (rawExtra: unknown) => {
    const extra = parseRecord(rawExtra);
    if (!extra) return;
    const info = parseRecord(extra.generationInfo);
    if (info && typeof info.tokensPrompt === "number" && Number.isFinite(info.tokensPrompt)) {
      const prompt = count(info.tokensPrompt);
      const cached = count(info.tokensCachedPrompt);
      const cacheWrite = count(info.tokensCacheWritePrompt);
      const provider = typeof info.provider === "string" ? info.provider : "";
      if (reportsCachedInputSeparately(provider)) {
        summary.newInput += prompt + cacheWrite;
      } else {
        summary.newInput += Math.max(0, prompt - cached);
      }
      summary.cachedInput += cached;
      summary.output += count(info.tokensCompletion);
      summary.replies++;
      addCost(info.cost);
    }
    // Game mode's separate tool planner bills apart from the narrator: counted with the agents.
    const planning = parseRecord(extra.gameToolPlanning);
    const planningUsage = planning ? parseRecord(planning.usage) : null;
    if (planningUsage) {
      const total =
        count(planningUsage.totalTokens) || count(planningUsage.promptTokens) + count(planningUsage.completionTokens);
      if (total > 0) {
        summary.agents += total;
        summary.agentCalls++;
        addCost(planningUsage.cost);
      }
    }
  };

  for (const message of input.messages) {
    const swipes = input.swipesByMessage.get(message.id);
    if (swipes?.length) for (const swipe of swipes) addExtra(swipe.extra);
    else addExtra(message.extra);
  }
  for (const run of input.agentRuns) {
    const tokens = count(run.tokensUsed);
    if (tokens === 0) continue;
    summary.agents += tokens;
    summary.agentCalls++;
    // Agent runs save no cost, so a cost shown beside them covers the replies only.
    uncosted++;
  }
  summary.costPartial = costed > 0 && uncosted > 0;
  return summary;
}
