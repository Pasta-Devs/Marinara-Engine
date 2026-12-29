// AgentModelMeta — an Agents list row's model line (#10017): the model the agent's runs use and whether it is the
// agent's own pick or inherited, the "If it fails" model it is set up with, and its token and message budgets.
// The server works these out the way agent runs do (GET /agents/model-summary); this only words them.
import { useTranslation } from "react-i18next";
import {
  LOCAL_SIDECAR_CONNECTION_ID,
  type AgentModelSummary,
  type AgentModelSummaryConnection,
} from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { WarningChip } from "../connections/JobRow";

const SOURCE_KEYS = {
  agent: "agents.modelSummary.source.agent",
  "chat-setting": "agents.modelSummary.source.chatSetting",
  default: "agents.modelSummary.source.default",
  chat: "agents.modelSummary.source.chat",
  utility: "agents.modelSummary.source.utility",
} as const;

const SOURCE_HELP_KEYS = {
  agent: "agents.modelSummary.sourceHelp.agent",
  "chat-setting": "agents.modelSummary.sourceHelp.chatSetting",
  default: "agents.modelSummary.sourceHelp.default",
  chat: "agents.modelSummary.sourceHelp.chat",
  utility: "agents.modelSummary.sourceHelp.utility",
} as const;

const UNAVAILABLE_KEYS = {
  deleted: "agents.modelSummary.unavailable.deleted",
  permission: "agents.modelSummary.unavailable.permission",
  no_model: "agents.modelSummary.unavailable.noModel",
  no_base_url: "agents.modelSummary.unavailable.noBaseUrl",
  local_unavailable: "agents.modelSummary.unavailable.localUnavailable",
  utility_unavailable: "agents.modelSummary.unavailable.utilityUnavailable",
} as const;

/** "Name (model)", or whichever of the two the connection has. */
function connectionLabel(connection: AgentModelSummaryConnection, builtInLabel: string): string {
  if (connection.connectionId === LOCAL_SIDECAR_CONNECTION_ID) return builtInLabel;
  if (connection.name && connection.model && connection.name !== connection.model) {
    return `${connection.name} (${connection.model})`;
  }
  return connection.name || connection.model || connection.connectionId;
}

export function AgentModelMeta({ summary, className }: { summary?: AgentModelSummary; className?: string }) {
  const { t, i18n } = useTranslation();
  if (!summary) return null;
  const segment = "max-w-full truncate";
  const { route } = summary;
  if (!route) {
    const reason = t(
      summary.notApplicable === "own-workflow"
        ? "agents.modelSummary.notApplicableReason.ownWorkflow"
        : "agents.modelSummary.notApplicableReason.noModel",
    );
    return (
      <div className={cn("truncate text-[0.625rem] text-[var(--muted-foreground)]", className)}>
        {t("agents.modelSummary.notApplicable", { reason })}
      </div>
    );
  }

  const builtInLabel = t("ui.agents.agenteditor.localModelSidecar");
  // A skipped agent whose model is gone has no model to name; the warning below says why.
  const model =
    route.source === "utility"
      ? t("ui.agents.agenteditor.utilityModelSidecar")
      : route.primary
        ? connectionLabel(route.primary, builtInLabel)
        : route.unavailable
          ? null
          : t("agents.modelSummary.chatModel");
  const numbers = new Intl.NumberFormat(i18n.resolvedLanguage ?? i18n.language);
  const tokens = numbers.format(route.maxOutputTokens);
  const output =
    route.outputCap !== null && route.outputCap < route.maxOutputTokens
      ? t("agents.modelSummary.outputTokensCapped", {
          count: route.outputCap,
          tokens,
          cap: numbers.format(route.outputCap),
        })
      : t("agents.modelSummary.outputTokens", { count: route.maxOutputTokens, tokens });
  const context =
    route.contextMessages > 0
      ? t("agents.modelSummary.contextMessages", { count: route.contextMessages })
      : t("agents.modelSummary.noContextMessages");
  const fallback = route.fallback
    ? t("agents.modelSummary.fallback", { model: connectionLabel(route.fallback, builtInLabel) })
    : t("agents.modelSummary.noFallback");

  return (
    <div className={cn("min-w-0 text-[0.625rem] text-[var(--muted-foreground)]", className)}>
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className="shrink-0 rounded-md bg-[var(--secondary)] px-1.5 py-px font-medium text-[var(--foreground)]/80"
          title={t(SOURCE_HELP_KEYS[route.source])}
        >
          {t(SOURCE_KEYS[route.source])}
        </span>
        {model && (
          <span className="min-w-0 truncate text-[var(--foreground)]/80" title={model}>
            {model}
          </span>
        )}
      </div>
      {route.unavailable ? (
        <WarningChip className="mt-0.5 max-w-full">{t(UNAVAILABLE_KEYS[route.unavailable])}</WarningChip>
      ) : (
        <div className="mt-0.5 flex flex-wrap gap-x-1.5">
          <span className={segment} title={fallback}>
            {fallback}
          </span>
          <span aria-hidden>·</span>
          <span className={segment}>{output}</span>
          <span aria-hidden>·</span>
          <span className={segment}>{context}</span>
        </div>
      )}
    </div>
  );
}
