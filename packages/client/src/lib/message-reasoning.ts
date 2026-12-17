import { recordOrNull } from "@marinara-engine/shared";

export interface MessageReasoningDisplay {
  summary: string | null;
  summaryUnavailable: boolean;
  hasReasoning: boolean;
}

/**
 * Resolve the user-visible reasoning state from persisted message metadata.
 * A positive reasoning-token count proves that reasoning ran even when the
 * provider omitted the separately requested displayable summary.
 */
export function resolveMessageReasoningDisplay(extra: unknown): MessageReasoningDisplay {
  const extraRecord = recordOrNull(extra);
  const rawThinking = extraRecord?.thinking;
  const summary = typeof rawThinking === "string" && rawThinking.trim().length > 0 ? rawThinking : null;
  const generationInfo = recordOrNull(extraRecord?.generationInfo);
  const reasoningTokens = generationInfo?.tokensReasoning;
  const summaryUnavailable =
    summary === null && typeof reasoningTokens === "number" && Number.isFinite(reasoningTokens) && reasoningTokens > 0;

  return {
    summary,
    summaryUnavailable,
    hasReasoning: summary !== null || summaryUnavailable,
  };
}
