import assert from "node:assert/strict";
import {
  addGenerationUsage,
  getRequestContextTokens,
  getRequestInputTokens,
} from "../../packages/server/src/services/generation/generation-text-utils.js";
import { summarizeChatUsage } from "../../packages/server/src/services/generation/chat-usage.js";
import type { LLMUsage } from "../../packages/shared/src/types/generation-integration.js";

// Tool continuations reuse the prompt. Three requests can exceed 65k in billed
// input even though every individual outgoing prompt remains below that limit.
const rounds: LLMUsage[] = [44000, 44500, 45000].map((promptTokens) => ({
  promptTokens,
  completionTokens: 1000,
  totalTokens: promptTokens + 1000,
}));
const billed = rounds.reduce<LLMUsage | undefined>(addGenerationUsage, undefined);
assert.equal(billed?.promptTokens, 133500);
assert.equal(billed?.completionTokens, 3000);
assert.equal(getRequestInputTokens(rounds.at(-1), "anthropic"), 45000);
assert.equal(getRequestContextTokens(rounds.at(-1), "anthropic"), 46000);
assert(rounds.every((round) => getRequestInputTokens(round, "anthropic")! < 65000));

const cached: LLMUsage = {
  promptTokens: 1000,
  completionTokens: 8192,
  totalTokens: 9192,
  cachedPromptTokens: 40000,
  cacheWritePromptTokens: 4000,
};
for (const provider of ["anthropic", "claude_subscription"]) {
  assert.equal(getRequestInputTokens(cached, provider), 45000);
  assert.equal(getRequestContextTokens(cached, provider), 53192);
}
for (const provider of ["openai", "openrouter", "custom", "google"]) {
  const inclusive = { ...cached, promptTokens: 45000, totalTokens: 53192 };
  assert.equal(getRequestInputTokens(inclusive, provider), 45000, `${provider} already includes cached input`);
}
assert.equal(getRequestInputTokens(undefined, "anthropic"), null);
assert.equal(getRequestInputTokens({ promptTokens: 0, completionTokens: 5, totalTokens: 5 }, "anthropic"), 0);
for (const invalid of [NaN, Infinity, -1]) {
  assert.equal(getRequestInputTokens({ ...cached, promptTokens: invalid }, "anthropic"), null);
}

// A cost the service reported adds up over a turn's requests like its tokens; none reported stays none.
assert.equal(
  addGenerationUsage(
    { promptTokens: 1, completionTokens: 1, totalTokens: 2, cost: 0.0012 },
    { promptTokens: 1, completionTokens: 1, totalTokens: 2, cost: 0.0003 },
  )?.cost?.toFixed(4),
  "0.0015",
);
assert.equal(addGenerationUsage({ promptTokens: 1, completionTokens: 1, totalTokens: 2 }, undefined)?.cost, undefined);

// Chat settings > Usage (owner call 16): new input, cached input, output and agents for one chat.
const extra = (generationInfo: Record<string, unknown> | null, more: Record<string, unknown> = {}) =>
  JSON.stringify({ generationInfo, ...more });
const usage = summarizeChatUsage({
  messages: [
    // Anthropic counts its cache apart: 4 new, 857 read from the cache, 100 written to it.
    {
      id: "m1",
      extra: extra({
        provider: "anthropic",
        tokensPrompt: 4,
        tokensCachedPrompt: 857,
        tokensCacheWritePrompt: 100,
        tokensCompletion: 50,
      }),
    },
    // OpenRouter's prompt already holds its cached part, and it reported a cost.
    { id: "m2", extra: "{}" },
    // A user message and an older reply that saved no usage count nothing.
    { id: "m3", extra: extra(null) },
    { id: "m4", extra: extra({ provider: "openai", tokensPrompt: null, tokensCompletion: null }) },
  ],
  swipesByMessage: new Map([
    [
      "m2",
      [
        // Both swipes were paid for, the one shown and the regenerated one.
        {
          extra: extra({
            provider: "openrouter",
            tokensPrompt: 1000,
            tokensCachedPrompt: 600,
            tokensCompletion: 200,
            cost: 0.002,
          }),
        },
        {
          extra: extra(
            { provider: "openrouter", tokensPrompt: 500, tokensCompletion: 100, cost: 0.001 },
            {
              gameToolPlanning: {
                model: "m",
                provider: "openrouter",
                usage: { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
              },
            },
          ),
        },
      ],
    ],
  ]),
  agentRuns: [{ tokensUsed: 300 }, { tokensUsed: 0 }, { tokensUsed: 120 }],
});
assert.equal(usage.newInput, 104 + 400 + 500);
assert.equal(usage.cachedInput, 857 + 600);
assert.equal(usage.output, 350);
assert.equal(usage.agents, 460);
assert.equal(usage.replies, 3);
assert.equal(usage.agentCalls, 3);
assert.equal(usage.cost?.toFixed(4), "0.0030");
assert.equal(usage.costPartial, true, "the Anthropic reply and the agents reported no cost");
// A message with no swipe rows counts its own extra; a chat whose services report no cost shows none.
const plain = summarizeChatUsage({
  messages: [{ id: "a", extra: extra({ provider: "google", tokensPrompt: 10, tokensCompletion: 5 }) }],
  swipesByMessage: new Map(),
  agentRuns: [],
});
assert.deepEqual(plain, {
  newInput: 10,
  cachedInput: 0,
  output: 5,
  agents: 0,
  replies: 1,
  agentCalls: 0,
  cost: null,
  costPartial: false,
});

process.stdout.write("Generation usage regression passed.\n");
