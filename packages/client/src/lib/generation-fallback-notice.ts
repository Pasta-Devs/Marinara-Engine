import { toast } from "sonner";
import type { GenerationFallbackUnavailableReason } from "@marinara-engine/shared";
import { i18n, translate } from "../localization/i18n";
import { useUIStore } from "../stores/ui.store";
import { trimmedStringOrNull } from "@marinara-engine/shared";

export const GENERATION_FALLBACK_HEADER = "X-Marinara-Fallback-Used";

type GenerationFallbackNotice = {
  category?: unknown;
  connectionName?: unknown;
  connectionId?: unknown;
  model?: unknown;
  reason?: unknown;
  unavailableConnectionId?: unknown;
  unavailableName?: unknown;
  unavailableAccountId?: unknown;
  failed?: unknown;
  agents?: unknown;
};

type FallbackAgent = { id?: unknown; type?: unknown; name?: unknown; custom?: unknown };

type FailedConnection = {
  connectionId?: unknown;
  connectionName?: unknown;
  model?: unknown;
  reason?: unknown;
  status?: unknown;
};

const UNAVAILABLE_REASONS = new Set<GenerationFallbackUnavailableReason>(["off", "needs_key", "review", "deleted"]);

/** "Fix" opens where the reason is fixed: the Connection (on/off, key, review), else the Model, else the panel. */
function openFix(
  reason: GenerationFallbackUnavailableReason | null,
  accountId: string | null,
  connectionId: string | null,
): void {
  const ui = useUIStore.getState();
  if (reason && reason !== "deleted" && accountId) ui.openModal("connection-account", { accountId });
  else if (reason && reason !== "deleted" && connectionId) ui.openConnectionDetail(connectionId);
  else ui.openRightPanel("connections");
}

function readNotice<T>(raw: unknown): T | null {
  return raw && typeof raw === "object" ? (raw as T) : null;
}

/** "Name (model)", the name alone, or the model alone when the connection has no name. */
function connectionLabel(connection: string | null, model: unknown): string | null {
  const modelText = trimmedStringOrNull(model);
  if (!connection) return modelText;
  return modelText ? `${connection} (${modelText})` : connection;
}

function fallbackLabel(notice: GenerationFallbackNotice): string {
  const connection =
    trimmedStringOrNull(notice.connectionName) ??
    trimmedStringOrNull(notice.connectionId) ??
    translate("generation.fallback.unnamed");
  return connectionLabel(connection, notice.model) ?? connection;
}

function categoryLabel(category: unknown): string {
  switch (category) {
    case "agents":
      return translate("generation.fallback.category.agents");
    case "illustrator":
      return translate("generation.fallback.category.illustrator");
    case "video":
      return translate("generation.fallback.category.video");
    case "feature":
      return translate("generation.fallback.category.feature");
    default:
      return translate("generation.fallback.category.main");
  }
}

const REASON_KEYS: Record<string, string> = {
  rate_limit: "generation.fallback.reason.rateLimit",
  auth: "generation.fallback.reason.auth",
  not_found: "generation.fallback.reason.notFound",
  timeout: "generation.fallback.reason.timeout",
  network: "generation.fallback.reason.network",
  server: "generation.fallback.reason.server",
  empty: "generation.fallback.reason.empty",
};

/** The short reason, with the HTTP status when the failure had one (#10017). */
function reasonLabel(reason: unknown, status: unknown): string {
  const key =
    typeof reason === "string" && Object.prototype.hasOwnProperty.call(REASON_KEYS, reason)
      ? REASON_KEYS[reason]
      : undefined;
  if (!key) {
    return typeof status === "number"
      ? translate("generation.fallback.reason.errorStatus", { status })
      : translate("generation.fallback.reason.error");
  }
  return typeof status === "number"
    ? translate("generation.fallback.reason.withStatus", { reason: translate(key), status })
    : translate(key);
}

/** The connection that failed and why, or null when the notice does not say which one failed. */
function failedParts(notice: GenerationFallbackNotice | null): { failed: string; reason: string } | null {
  const failed = readNotice<FailedConnection>(notice?.failed);
  if (!failed) return null;
  const failedLabel =
    connectionLabel(trimmedStringOrNull(failed.connectionName), failed.model) ??
    trimmedStringOrNull(failed.connectionId);
  return failedLabel ? { failed: failedLabel, reason: reasonLabel(failed.reason, failed.status) } : null;
}

/**
 * Names the connection that failed and the fallback that wrote a saved reply (#7697), or null when
 * the notice does not say which connection failed.
 */
export function describeGenerationFallback(raw: unknown): string | null {
  const notice = readNotice<GenerationFallbackNotice>(raw);
  const parts = failedParts(notice);
  if (!notice || !parts) return null;
  return translate("generation.fallback.failedOver", { ...parts, fallback: fallbackLabel(notice) });
}

/** The agents a notice names, each with the id its settings open by: the type for built-ins, the id for custom. */
function fallbackAgents(notice: GenerationFallbackNotice): Array<{ name: string; settingsId: string }> {
  if (!Array.isArray(notice.agents)) return [];
  return notice.agents.flatMap((entry) => {
    const agent = readNotice<FallbackAgent>(entry);
    const name = trimmedStringOrNull(agent?.name);
    const settingsId = trimmedStringOrNull(agent?.custom === true ? agent?.id : agent?.type);
    return name && settingsId ? [{ name, settingsId }] : [];
  });
}

/** One agent opens its settings; several open the Agents panel, where each row shows its model. */
function openAgentSettings(agents: Array<{ settingsId: string }>): void {
  const ui = useUIStore.getState();
  if (agents.length === 1) ui.openAgentDetail(agents[0]!.settingsId);
  else ui.openRightPanel("agents");
}

export function showGenerationFallbackToast(raw: unknown): void {
  const notice = readNotice<GenerationFallbackNotice>(raw) ?? {};
  // The toast comes before the fallback has answered, so it says only what failed; the title names the switch.
  const unavailable = UNAVAILABLE_REASONS.has(notice.reason as GenerationFallbackUnavailableReason)
    ? (notice.reason as GenerationFallbackUnavailableReason)
    : null;
  const parts = failedParts(notice);
  const reasonDescription = unavailable
    ? translate(`generation.fallback.reason.${unavailable}`, {
        model: trimmedStringOrNull(notice.unavailableName) ?? translate("generation.fallback.thisModel"),
      })
    : parts
      ? translate("generation.fallback.failed", parts)
      : translate("generation.fallback.reason.failed");
  // An agent's request names its agents, every one of them for a batched request (#10017).
  const agents = fallbackAgents(notice);
  const description = agents.length
    ? `${reasonDescription} ${translate("generation.fallback.agents", {
        count: agents.length,
        agents: new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: "conjunction" }).format(
          agents.map((agent) => agent.name),
        ),
      })}`
    : reasonDescription;
  toast.info(
    translate("generation.fallback.switched", {
      category: categoryLabel(notice.category),
      connection: fallbackLabel(notice),
    }),
    {
      description,
      duration: 10_000,
      action: {
        label: translate("generation.fallback.fix"),
        onClick: () =>
          openFix(
            unavailable,
            trimmedStringOrNull(notice.unavailableAccountId),
            trimmedStringOrNull(notice.unavailableConnectionId),
          ),
      },
      ...(agents.length
        ? {
            cancel: {
              label: translate(
                agents.length === 1 ? "generation.fallback.agentSettings" : "generation.fallback.agentsPanel",
              ),
              onClick: () => openAgentSettings(agents),
            },
          }
        : {}),
    },
  );
}

/** The notice a response's header carries when the fallback was chosen before the response began, else undefined. */
export function readGenerationFallbackHeader(response: Response): unknown {
  const encoded = response.headers.get(GENERATION_FALLBACK_HEADER);
  if (!encoded) return undefined;
  try {
    return JSON.parse(decodeURIComponent(encoded));
  } catch {
    return {};
  }
}

export function showGenerationFallbackHeader(response: Response): void {
  const notice = readGenerationFallbackHeader(response);
  if (notice !== undefined) showGenerationFallbackToast(notice);
}
