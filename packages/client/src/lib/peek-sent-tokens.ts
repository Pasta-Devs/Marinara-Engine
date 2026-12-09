// Peek prompt's "tokens sent" (QC panel 6 p11-03). Anthropic counts cached input apart from its input tokens, so a
// cached request read "4 tokens sent". One request's whole input (tokensLastRequestInput, cache included, from the
// server) is the count; the part read from the provider's cache is named beside it.
export interface PeekSentTokens {
  total: number;
  /** Read from the cache; the rest of `total` was new input. */
  cached: number;
}

export function peekSentTokens(gen: {
  tokensPrompt?: number | null;
  tokensLastRequestInput?: number | null;
  tokensCachedPrompt?: number | null;
  requestCount?: number;
}): PeekSentTokens | null {
  const count = (value: number | null | undefined) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  const single = (gen.requestCount ?? 1) <= 1;
  // Several requests in one turn (tool rounds): their summed prompt, as before; the cache split is per request.
  const total = (single ? count(gen.tokensLastRequestInput) : null) ?? count(gen.tokensPrompt);
  if (total === null) return null;
  const cached = single ? Math.min(total, count(gen.tokensCachedPrompt) ?? 0) : 0;
  return { total, cached };
}

/**
 * What the provider counted beyond the parts' local estimate (QC7 p4-02): message formatting, tools, images and the
 * tokenizer's own difference. Null when there is no provider count or the estimate already reaches it.
 */
export function peekUnlistedTokens(sentTotal: number | null | undefined, partsEstimate: number): number | null {
  if (typeof sentTotal !== "number" || !Number.isFinite(sentTotal)) return null;
  const other = Math.round(sentTotal - partsEstimate);
  return other > 0 ? other : null;
}
