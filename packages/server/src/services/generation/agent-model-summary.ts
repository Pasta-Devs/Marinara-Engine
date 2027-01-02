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
import { localModels } from "../sidecar/local-models.js";
import {
  UTILITY_SIDECAR_CONNECTION_PREFIX,
  UTILITY_SIDECAR_MODEL,
} from "../utility-sidecar/utility-sidecar.provider.js";
import {
  agentConnectionUnavailableReason,
  isCharacterActivityAgent,
  resolveAgentConnectionRequest,
  resolveAgentsDefaultConnectionId,
  resolveEffectiveAgentSettings,
} from "./agent-resolution.js";
import { resolveBaseUrl } from "./connection-base-url.js";
import { resolveKnownMaxOutputTokens } from "./output-token-limits.js";

type SummaryConnections = {
  getWithKey(id: string): Promise<any | null>;
  unavailableReason?(id: string): Promise<{ reason: string } | null>;
  getDefaultForAgents(): Promise<any | null>;
  getFallbackForAgents(): Promise<any | null>;
  getFallbackForMain(): Promise<any | null>;
};

type SummaryAgentConfig = {
  id: string;
  type: string;
  phase?: unknown;
  connectionId?: string | null;
  settings?: unknown;
};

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
 * ponytail: an agent on the chat's model names it only when the chat has a fixed one; Shuffle picks it per reply, and a
 * chat without a model answers through Main. Naming those would mean resolving the reply's connection here too.
 */
export async function summarizeAgentModels(args: {
  connections: SummaryConnections;
  configuredAgents: SummaryAgentConfig[];
  chatMetadata?: Record<string, unknown>;
  /** The chat's own connection, when it has a fixed one: agents on the chat's model use it, and never fall back to it. */
  chatConnectionId?: string | null;
}): Promise<AgentModelSummary[]> {
  const { connections, chatMetadata } = args;
  const localSidecarAvailable = localModels.chat.getConfiguredModelRef() !== null;
  const defaultAgentConn = await connections.getDefaultForAgents();
  const fallbackAgentConn = await connections.getFallbackForAgents();
  const fallbackMainConn = await connections.getFallbackForMain();
  const defaultAgentConnectionId = resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: localModels.chat.getConfig().useAsAgentsDefault,
    localSidecarAvailable,
    rowDefaultConnectionId: defaultAgentConn?.id ?? null,
  });
  const fallbackFor = (
    primaryConnectionId: string,
    fallback = fallbackAgentConn,
  ): AgentModelSummaryConnection | null =>
    isFallbackConnectionUsable(fallback, primaryConnectionId, fallback ? resolveBaseUrl(fallback) : "")
      ? connectionOf(fallback)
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
    if (localModels.utility.servesAgent(agent.type)) {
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
      const chatConnection = args.chatConnectionId ? await loadConnection(args.chatConnectionId) : null;
      const primary = chatConnection ? connectionOf(chatConnection) : null;
      // Character routing on the chat's model fails over like the reply, through Main's "If it fails" model.
      const fallback = isCharacterActivityAgent(agent.type, agent.phase, settings)
        ? fallbackMainConn
        : fallbackAgentConn;
      return {
        source: "chat",
        ...(primary ? { primary } : {}),
        fallback: fallbackFor(args.chatConnectionId ?? "", fallback),
        outputCap: primary ? outputCapOf(chatConnection, primary.model) : null,
        ...budget,
      };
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
    if (!connection && (await connections.unavailableReason?.(requested))?.reason === "permission") {
      return unavailableRoute("permission");
    }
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
      // The 3D avatars agent has no model setting, and retired agents never run.
      if (agent.type === AVATAR_3D_AGENT_ID || builtIn?.runtimeDisabled) {
        return { ...summary, route: null, notApplicable: "no-model" };
      }
      // A dedicated workflow (Storyboard) or the agent's package (Gacha Forge, Conversation calls) picks its model.
      if (builtIn?.execution === "host" || builtIn?.execution === "feature") {
        return { ...summary, route: null, notApplicable: "own-workflow" };
      }
      return { ...summary, route: await routeOf(agent, !builtIn) };
    }),
  );
}
