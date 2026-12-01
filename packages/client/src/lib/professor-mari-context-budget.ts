import { LOCAL_SIDECAR_CONNECTION_ID, type APIConnection, type Message } from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "./chat-message-extra";

export type ProfessorMariContextBudget = {
  usedTokens: number;
  maxTokens: number;
  percentage: number;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function tokenCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

export function resolveProfessorMariContextBudget(
  messages: readonly Message[],
  maxContext: number | null | undefined,
): ProfessorMariContextBudget | null {
  const maxTokens = tokenCount(maxContext);
  if (!maxTokens || maxTokens <= 0) return null;

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "assistant") continue;
    const generationInfo = record(parseMessageExtraRecord(message.extra).generationInfo);
    if (!generationInfo) continue;
    if (
      Object.prototype.hasOwnProperty.call(generationInfo, "tokensContext") ||
      (tokenCount(generationInfo.requestCount) ?? 0) > 1
    ) {
      const usedTokens = tokenCount(generationInfo.tokensContext);
      // A missing latest request report cannot be reconstructed from turn-wide billing totals.
      if (usedTokens === null) return null;
      return { usedTokens, maxTokens, percentage: Math.min(100, (usedTokens / maxTokens) * 100) };
    }
    const legacyUsage = record(generationInfo.usage);
    const promptTokens = tokenCount(generationInfo.tokensPrompt) ?? tokenCount(legacyUsage?.promptTokens);
    if (promptTokens === null) continue;

    const cachedPromptTokens = tokenCount(generationInfo.tokensCachedPrompt) ?? 0;
    const cacheWritePromptTokens = tokenCount(generationInfo.tokensCacheWritePrompt) ?? 0;
    const completionTokens =
      tokenCount(generationInfo.tokensCompletion) ?? tokenCount(legacyUsage?.completionTokens) ?? 0;
    const usedTokens = promptTokens + cachedPromptTokens + cacheWritePromptTokens + completionTokens;
    return {
      usedTokens,
      maxTokens,
      percentage: Math.min(100, (usedTokens / maxTokens) * 100),
    };
  }

  return null;
}

export function resolveChatContextBudget(
  messages: readonly Message[],
  connectionId: string | null | undefined,
  connections: readonly unknown[],
  sidecarMaxContext?: number | null,
): ProfessorMariContextBudget | null {
  if (connectionId === "random") return null;
  if (connectionId === LOCAL_SIDECAR_CONNECTION_ID) {
    return resolveProfessorMariContextBudget(messages, sidecarMaxContext);
  }
  if (!connectionId) return null;
  const connection = connections.find(
    (candidate): candidate is APIConnection => record(candidate)?.id === connectionId,
  );
  return resolveProfessorMariContextBudget(messages, connection?.maxContext);
}

/**
 * A token count or context size, short: the one format for context sizes everywhere (QC panel 2, p4-12, had 32,768
 * as "33K", "32.8k" and "33k"). Binary sizes read the way local servers name them (32,768 is "32K", 1,048,576 is
 * "1M"); round decimal sizes stay decimal (128,000 is "128K"); other counts are rounded thousands ("1.2K").
 */
export function formatCompactTokenCount(value: number): string {
  // A round decimal size (128,000) stays decimal; only a size that is not one reads in binary units.
  if (value % 1_000 !== 0) {
    if (value >= 1_048_576 && value % 1_048_576 === 0) return `${value / 1_048_576}M`;
    if (value >= 1_024 && value < 1_048_576 && value % 1_024 === 0) return `${value / 1_024}K`;
  }
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `${millions >= 100 || Number.isInteger(millions) ? millions.toFixed(0) : millions.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const thousands = value / 1_000;
    return `${thousands >= 100 || Number.isInteger(thousands) ? thousands.toFixed(0) : thousands.toFixed(1)}K`;
  }
  return String(value);
}
