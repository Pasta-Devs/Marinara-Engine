import {
  AVATAR_3D_AGENT_ID,
  BUILT_IN_AGENTS,
  getAgentContextSources,
  isAgentConfigDeleted,
  isRetiredBuiltInAgentId,
  LOCAL_SIDECAR_CONNECTION_ID,
  UTILITY_SIDECAR_CONNECTION_ID,
  type AgentModelSource,
  type AgentModelSummary,
  type AgentModelSummaryConnection,
  type AgentModelUnavailableReason,
} from "@marinara-engine/shared";
import { normalizeAgentContextSize, normalizeAgentMaxTokens } from "../agents/agent-executor.js";
import { isFallbackConnectionUsable } from "../llm/connection-fallback-provider.js";
import { LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { sidecarModelService } from "../sidecar/sidecar-model.service.js";
import {
  UTILITY_SIDECAR_CONNECTION_PREFIX,
  UTILITY_SIDECAR_MODEL,
} from "../utility-sidecar/utility-sidecar.provider.js";
import { utilitySidecarService } from "../utility-sidecar/utility-sidecar.service.js";
import {
  agentConnectionUnavailableReason,
  resolveAgentConnectionRequest,
  resolveAgentsDefaultConnectionId,
  resolveEffectiveAgentSettings,
} from "./agent-resolution.js";
import { resolveBaseUrl } from "./connection-base-url.js";
import { resolveKnownMaxOutputTokens } from "./output-token-limits.js";

type SummaryConnections = {
  getWithKey(id: string): Promise<any | null>;
  getDefaultForAgents(): Promise<any | null>;
  getFallbackForAgents(): Promise<any | null>;
};

type SummaryAgentConfig = { id: string; type: string; connectionId?: string | null; settings?: unknown };

type AgentModelRoute = NonNullable<AgentModelSummary["route"]>;

function connectionOf(connection: { id: string; name?: unknown; model?: unknown }): AgentModelSummaryConnection {
  return {
    connectionId: connection.id,
    name: typeof connection.name === "string" && connection.name.trim() ? connection.name.trim() : null,
    model: typeof connection.model === "string" ? connection.model.trim() : "",
  };
}

/** The connection's Max Tokens override and the model's known output limit cap an agent call the same way. */
function outputCapOf(connection: { provider: string; maxTokensOverride?: unknown }, model: string): number | null {
  const caps = [resolveKnownMaxOutputTokens(connection.provider, model)];
  const override = connection.maxTokensOverride;
  if (typeof override === "number" && Number.isFinite(override) && override > 0) caps.push(Math.floor(override));
  const known = caps.filter((cap): cap is number => cap !== null);
  return known.length > 0 ? Math.min(...known) : null;
}

/**
 * Each agent's model, "If it fails" model and budgets for the Agents list (#10017), worked out with the helpers an
 * agent run uses (resolveAgentPipelineAgents), so the list shows what a run would do.
 * ponytail: the chat's own model is not resolved (Shuffle picks it per reply), so an agent on it shows no model name.
 */
export async function summarizeAgentModels(args: {
  connections: SummaryConnections;
  configuredAgents: SummaryAgentConfig[];
  chatMetadata?: Record<string, unknown>;
  /** The chat's own connection, when it has a fixed one: a fallback that is the same connection is never tried. */
  chatConnectionId?: string | null;
}): Promise<AgentModelSummary[]> {
  const { connections, chatMetadata } = args;
  const localSidecarAvailable = sidecarModelService.getConfiguredModelRef() !== null;
  const defaultAgentConn = await connections.getDefaultForAgents();
  const fallbackAgentConn = await connections.getFallbackForAgents();
  const defaultAgentConnectionId = resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: sidecarModelService.getConfig().useAsAgentsDefault,
    localSidecarAvailable,
    rowDefaultConnectionId: defaultAgentConn?.id ?? null,
  });
  const fallbackBaseUrl = fallbackAgentConn ? resolveBaseUrl(fallbackAgentConn) : "";
  const fallbackFor = (primaryConnectionId: string): AgentModelSummaryConnection | null =>
    isFallbackConnectionUsable(fallbackAgentConn, primaryConnectionId, fallbackBaseUrl)
      ? connectionOf(fallbackAgentConn)
      : null;
  const loadedConnections = new Map<string, Promise<any | null>>();
  const loadConnection = (id: string) => {
    let loaded = loadedConnections.get(id);
    if (!loaded) {
      loaded = connections.getWithKey(id);
      loadedConnections.set(id, loaded);
    }
    return loaded;
  };

  const configuredTypes = new Set(args.configuredAgents.map((agent) => agent.type));
  const agents: SummaryAgentConfig[] = [
    ...args.configuredAgents.filter(
      (agent) => !isAgentConfigDeleted(agent.settings) && !isRetiredBuiltInAgentId(agent.type),
    ),
    // A built-in agent without a saved config runs with its defaults.
    ...BUILT_IN_AGENTS.filter((agent) => !configuredTypes.has(agent.id)).map((agent) => ({
      id: agent.id,
      type: agent.id,
      connectionId: null,
    })),
  ];

  const routeOf = async (agent: SummaryAgentConfig, isCustomAgent: boolean): Promise<AgentModelRoute> => {
    const settings = resolveEffectiveAgentSettings({ agentType: agent.type, settings: agent.settings, chatMetadata });
    const budget = {
      maxOutputTokens: normalizeAgentMaxTokens(settings.maxTokens),
      contextMessages: getAgentContextSources({ isCustomAgent, settings }).chatHistory
        ? normalizeAgentContextSize(settings.contextSize)
        : 0,
    };
    // The utility slot outranks every other pick, as in agent runs.
    if (utilitySidecarService.servesAgent(agent.type)) {
      return {
        source: "utility",
        primary: {
          connectionId: `${UTILITY_SIDECAR_CONNECTION_PREFIX}${agent.type}`,
          name: null,
          model: UTILITY_SIDECAR_MODEL,
        },
        fallback: null,
        outputCap: null,
        ...budget,
      };
    }
    const requested = resolveAgentConnectionRequest({
      agentType: agent.type,
      configuredConnectionId: agent.connectionId,
      defaultAgentConnectionId,
      chatMetadata,
      localSidecarAvailable,
    });
    if (!requested) {
      return { source: "chat", fallback: fallbackFor(args.chatConnectionId ?? ""), outputCap: null, ...budget };
    }
    const source: AgentModelSource =
      agent.type === "illustrator" &&
      typeof chatMetadata?.illustratorPromptConnectionId === "string" &&
      chatMetadata.illustratorPromptConnectionId.trim()
        ? "chat-setting"
        : agent.connectionId
          ? "agent"
          : "default";
    const unavailableRoute = (
      unavailable: AgentModelUnavailableReason,
      primary?: AgentModelSummaryConnection,
    ): AgentModelRoute => ({
      source,
      ...(primary ? { primary } : {}),
      unavailable,
      fallback: null,
      outputCap: null,
      ...budget,
    });
    if (requested === "skip-local-sidecar") return unavailableRoute("local_unavailable");
    if (requested === UTILITY_SIDECAR_CONNECTION_ID) return unavailableRoute("utility_unavailable");
    if (requested === LOCAL_SIDECAR_CONNECTION_ID) {
      return {
        source,
        primary: { connectionId: LOCAL_SIDECAR_CONNECTION_ID, name: null, model: LOCAL_SIDECAR_MODEL },
        fallback: null,
        outputCap: null,
        ...budget,
      };
    }
    const connection = await loadConnection(requested);
    const unavailable = agentConnectionUnavailableReason(connection, resolveBaseUrl);
    if (unavailable) return unavailableRoute(unavailable, connection ? connectionOf(connection) : undefined);
    const primary = connectionOf(connection);
    return {
      source,
      primary,
      fallback: fallbackFor(primary.connectionId),
      outputCap: outputCapOf(connection, primary.model),
      ...budget,
    };
  };

  return Promise.all(
    agents.map(async (agent): Promise<AgentModelSummary> => {
      const builtIn = BUILT_IN_AGENTS.find((entry) => entry.id === agent.type);
      const summary = { agentId: builtIn ? agent.type : agent.id, agentType: agent.type };
      // The 3D avatars agent has no model setting, and package-run or retired agents never reach the agent pipeline.
      if (agent.type === AVATAR_3D_AGENT_ID || builtIn?.execution === "feature" || builtIn?.runtimeDisabled) {
        return { ...summary, route: null, notApplicable: "no-model" };
      }
      // A dedicated workflow (Storyboard) chooses its own model.
      if (builtIn?.execution === "host") return { ...summary, route: null, notApplicable: "own-workflow" };
      return { ...summary, route: await routeOf(agent, !builtIn) };
    }),
  );
}
