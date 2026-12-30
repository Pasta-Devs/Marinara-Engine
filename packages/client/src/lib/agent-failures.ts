import { isConcurrencyLimitError } from "./generation-parameter-errors";
import { translate } from "../localization/i18n";

export type IllustratorRetryTarget = "illustration" | "background";

export interface AgentFailure {
  agentType: string;
  agentName: string;
  error: string | null;
  reasonLabel: string | null;
  retryTarget: IllustratorRetryTarget | null;
}

interface RawAgentFailure {
  agentType: string;
  agentName?: string | null;
  error?: string | null;
  retryTarget?: unknown;
}

function parseIllustratorRetryTarget(value: unknown): IllustratorRetryTarget | null {
  return value === "illustration" || value === "background" ? value : null;
}

function classifyAgentFailureReason(error: string | null | undefined): string | null {
  if (!error) return null;
  const value = error.toLowerCase();

  if (
    /\b(max(?:imum)? length|too many tokens|prompt too long|context_length_exceeded)\b/.test(value) ||
    (/\b(context|prompt|input)\b/.test(value) &&
      /\b(limit|length|window|too long|max(?:imum)? tokens?|tokens? limit)\b/.test(value))
  ) {
    return translate("agents.failure.contextLimit");
  }
  if (/\b(timed?\s*out|timeout|etimedout|deadline|aborted|aborterror)\b/.test(value)) {
    return translate("agents.failure.timeout");
  }
  if (/\b(refus(?:ed|al)|reject(?:ed|ion)|blocked|content policy|safety|moderation)\b/.test(value)) {
    return translate("agents.failure.rejection");
  }
  if (/\b(unauthorized|forbidden|invalid api key|api key|401|403|permission|credential|auth)\b/.test(value)) {
    return translate("agents.failure.authentication");
  }
  if (isConcurrencyLimitError(value)) {
    return translate("agents.failure.concurrencyLimit");
  }
  if (/\b(rate limit|too many requests|quota|429)\b/.test(value)) {
    return translate("agents.failure.rateLimit");
  }
  if (/\b(network|fetch failed|econn|enotfound|dns|socket|connection|connect)\b/.test(value)) {
    return translate("chat.settingsProfile.builder.slot.conn");
  }
  if (/\b(json|parse|schema|invalid response|malformed)\b/.test(value)) {
    return translate("agents.failure.invalidResponse");
  }
  if (/\btool\b/.test(value)) {
    return translate("agents.failure.toolError");
  }

  return null;
}

export function toAgentFailure(raw: RawAgentFailure): AgentFailure {
  const fallbackName = raw.agentType.trim() || translate("agents.failure.agent");
  const agentName = raw.agentName?.trim() || fallbackName;
  const error = raw.error?.trim() || null;

  return {
    agentType: raw.agentType,
    agentName,
    error,
    reasonLabel: classifyAgentFailureReason(error),
    retryTarget: raw.agentType === "illustrator" ? parseIllustratorRetryTarget(raw.retryTarget) : null,
  };
}

export function mergeAgentFailures(existing: AgentFailure[], incoming: AgentFailure[]): AgentFailure[] {
  const merged = [...existing];
  for (const failure of incoming) {
    for (let index = merged.length - 1; index >= 0; index--) {
      const current = merged[index]!;
      if (current.agentType !== failure.agentType) continue;
      if (current.retryTarget === null || failure.retryTarget === null || current.retryTarget === failure.retryTarget) {
        merged.splice(index, 1);
      }
    }
    merged.push(failure);
  }
  return merged;
}

export function illustratorRetryTargetsForFailures(failures: AgentFailure[]): IllustratorRetryTarget[] | undefined {
  const illustratorFailures = failures.filter((failure) => failure.agentType === "illustrator");
  if (illustratorFailures.length === 0 || illustratorFailures.some((failure) => failure.retryTarget === null)) {
    return undefined;
  }
  return Array.from(new Set(illustratorFailures.map((failure) => failure.retryTarget as IllustratorRetryTarget)));
}

export function formatAgentFailureTitle(failure: AgentFailure): string {
  return failure.reasonLabel ? `${failure.agentName} (${failure.reasonLabel})` : failure.agentName;
}

export function formatAgentFailureDetail(failure: AgentFailure): string {
  if (failure.reasonLabel && failure.error) return `${failure.reasonLabel}: ${failure.error}`;
  if (failure.reasonLabel) return failure.reasonLabel;
  return failure.error ?? translate("agents.failure.noDetails");
}

export function formatAgentFailuresToast(failures: AgentFailure[]): string {
  if (failures.length === 0) return translate("agents.failure.retryFailed");

  if (failures.length === 1) {
    const failure = failures[0]!;
    const detail = formatAgentFailureDetail(failure);
    return translate("agents.failure.one", { name: failure.agentName, detail });
  }

  const visible = failures.slice(0, 3).map(formatAgentFailureTitle).join(", ");
  const remaining = failures.length > 3 ? `, ${translate("ui.app.banner.more", { count: failures.length - 3 })}` : "";
  return translate("agents.failure.many", { count: failures.length, names: `${visible}${remaining}` });
}
