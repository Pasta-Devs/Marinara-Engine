// QC panel 6 p11-03: Peek prompt counts a cached Anthropic request's whole input, not only its uncached part, and
// names what was read from the cache.
import assert from "node:assert/strict";
import { peekSentTokens } from "../../../packages/client/src/lib/peek-sent-tokens.js";

// Anthropic: 4 new input tokens, 857 read from the cache; the server's one-request input counts both.
assert.deepEqual(
  peekSentTokens({ tokensPrompt: 4, tokensCachedPrompt: 857, tokensLastRequestInput: 861, requestCount: 1 }),
  { total: 861, cached: 857 },
);
// OpenAI-compatible: the prompt count already holds the cached part.
assert.deepEqual(
  peekSentTokens({ tokensPrompt: 900, tokensCachedPrompt: 512, tokensLastRequestInput: 900, requestCount: 1 }),
  { total: 900, cached: 512 },
);
// Older replies saved no one-request input: their prompt count, as before.
assert.deepEqual(peekSentTokens({ tokensPrompt: 120 }), { total: 120, cached: 0 });
// A turn with tool rounds keeps its summed prompt; the cache split is per request, so none is named.
assert.deepEqual(
  peekSentTokens({ tokensPrompt: 2000, tokensCachedPrompt: 900, tokensLastRequestInput: 1100, requestCount: 2 }),
  { total: 2000, cached: 0 },
);
assert.equal(peekSentTokens({}), null);
console.log("peek-sent-tokens: ok");
