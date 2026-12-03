import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import type { createConnectionsStorage } from "../storage/connections.storage.js";
import type { BaseLLMProvider, ChatOptions } from "../llm/base-provider.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../llm/connection-fallback-provider.js";
import { resolveStoredChatOptions } from "../generation/generation-parameters.js";
import {
  resolveAgentConnectionParameters,
  resolveConnectionMaxTokens,
} from "../generation/agent-generation-parameters.js";
import { pickFromRandomPool } from "../connections/random-pool.js";

type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;
type ConnectionWithKey = NonNullable<Awaited<ReturnType<ConnectionsStorage["getWithKey"]>>>;
type SummaryConnectionSource = "summary" | "agent-default" | "default" | "chat";

type SummaryConnectionCandidate = {
  id: string;
  source: SummaryConnectionSource;
};

export type ResolvedChatSummaryConnection =
  | {
      ok: true;
      provider: BaseLLMProvider;
      model: string;
      connectionId: string;
      source: SummaryConnectionSource;
      warnings: string[];
      temperature?: number;
      enabledParameters?: ChatOptions["enabledParameters"];
      /**
       * The reasoning level (or Off) chosen on the connection, as every agent call reads it (#7131): present only when
       * the connection chose one, or saved none on a model that cannot turn thinking off (Gemini 4 Argon and Carbon).
       * A caller with its own default (Advanced Memory asks for none) lets it win (#8983).
       */
      reasoning?: { reasoningEffort?: ChatOptions["reasoningEffort"]; enableThinking: boolean };
      /**
       * The connection's own Max Tokens when it saved one with its Send switch on, capped at the model's output limit.
       * A call with a smaller fixed allowance may raise it to this; nothing lowers an allowance with it (#10027).
       */
      maxTokens?: number;
      /** The connection's provider id and output cap, so a call can add the thinking room an agent call gets (#10027). */
      apiProvider?: string;
      maxTokensOverride?: number | null;
    }
  | {
      ok: false;
      error: string;
      warnings: string[];
    };

function normalizeId(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function pushUniqueCandidate(candidates: SummaryConnectionCandidate[], candidate: SummaryConnectionCandidate | null) {
  if (!candidate) return;
  if (candidates.some((entry) => entry.id === candidate.id)) return;
  candidates.push(candidate);
}

export function resolveChatSummaryTemperatureOptions(connection: {
  temperature?: number;
  enabledParameters?: ChatOptions["enabledParameters"];
}): Pick<ChatOptions, "temperature" | "enabledParameters"> {
  const hasTemperature = typeof connection.temperature === "number";
  return {
    ...(hasTemperature ? { temperature: connection.temperature } : {}),
    enabledParameters: {
      ...connection.enabledParameters,
      temperature: hasTemperature,
      maxTokens: true,
    },
  };
}

async function resolveRandomConnection(
  connections: ConnectionsStorage,
  warnings: string[],
): Promise<ConnectionWithKey | null> {
  const pool = await connections.listRandomPool();
  if (!pool.length) {
    warnings.push("No connections in random pool");
    return null;
  }
  return pickFromRandomPool(pool) ?? null;
}

async function loadSummaryConnection(
  candidate: SummaryConnectionCandidate,
  connections: ConnectionsStorage,
  warnings: string[],
): Promise<ConnectionWithKey | null> {
  if (candidate.id === "random") return resolveRandomConnection(connections, warnings);
  const conn = await connections.getWithKey(candidate.id);
  if (!conn) warnings.push(`Connection ${candidate.id} was not found`);
  return conn;
}

export async function resolveChatSummaryConnection(args: {
  chatConnectionId?: string | null;
  defaultConnectionId?: string | null;
  chatMetadata: Record<string, unknown>;
  connections: ConnectionsStorage;
  resolveBaseUrl: (connection: Pick<ConnectionWithKey, "baseUrl" | "provider">) => string;
  /** What to say when no connection works, for callers that aren't chat summaries (character card fields). */
  errors?: { missing: string; unusable: string };
}): Promise<ResolvedChatSummaryConnection> {
  const warnings: string[] = [];
  const candidates: SummaryConnectionCandidate[] = [];
  const summaryConnectionId = normalizeId(args.chatMetadata.summaryConnectionId);
  const defaultAgentConnection = await args.connections.getDefaultForAgents();
  const fallbackAgentConnection = await args.connections.getFallbackForAgents();
  const wrapWithFallback = (provider: BaseLLMProvider, primaryConnectionId: string) =>
    withConnectionFallbackProvider({
      primary: provider,
      primaryConnectionId,
      fallbackConnection: fallbackAgentConnection ? { ...fallbackAgentConnection, maxTokensOverride: null } : null,
      fallbackBaseUrl: fallbackAgentConnection ? args.resolveBaseUrl(fallbackAgentConnection) : "",
      category: "agents",
    });

  // A chat that follows Main has no connection of its own: Main is the default when the caller names none and the chat has none.
  const mainConnectionId =
    args.defaultConnectionId ?? (args.chatConnectionId ? null : (await args.connections.getDefault())?.id);
  pushUniqueCandidate(candidates, summaryConnectionId ? { id: summaryConnectionId, source: "summary" } : null);
  pushUniqueCandidate(
    candidates,
    defaultAgentConnection?.id ? { id: defaultAgentConnection.id, source: "agent-default" } : null,
  );
  pushUniqueCandidate(candidates, mainConnectionId ? { id: mainConnectionId, source: "default" } : null);
  pushUniqueCandidate(candidates, args.chatConnectionId ? { id: args.chatConnectionId, source: "chat" } : null);

  if (candidates.length === 0) {
    return { ok: false, error: args.errors?.missing ?? "No API connection configured for chat summary", warnings };
  }

  for (const candidate of candidates) {
    if (candidate.id === LOCAL_SIDECAR_CONNECTION_ID) {
      return {
        ok: true,
        provider: wrapWithFallback(getLocalSidecarProvider(), LOCAL_SIDECAR_CONNECTION_ID),
        model: LOCAL_SIDECAR_MODEL,
        connectionId: LOCAL_SIDECAR_CONNECTION_ID,
        source: candidate.source,
        warnings,
      };
    }

    const conn = await loadSummaryConnection(candidate, args.connections, warnings);
    if (!conn) continue;
    if (conn.provider === "image_generation") {
      warnings.push(`Connection ${conn.id} is an image-generation connection`);
      continue;
    }
    if (conn.provider === "video_generation") {
      warnings.push(`Connection ${conn.id} is a video-generation connection`);
      continue;
    }

    const baseUrl = args.resolveBaseUrl(conn);
    if (!baseUrl) {
      warnings.push(`Connection ${conn.id} has no base URL`);
      continue;
    }
    const storedOptions = resolveStoredChatOptions(conn.defaultParameters, conn.provider, conn.model);
    const temperature = storedOptions.enabledParameters?.temperature === false ? undefined : storedOptions.temperature;
    const parameterSource = {
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      defaultParameters: conn.defaultParameters,
    };
    const { reasoning } = resolveAgentConnectionParameters(parameterSource).generation;
    const maxTokens = resolveConnectionMaxTokens({ ...parameterSource, maxTokensOverride: conn.maxTokensOverride });

    return {
      ok: true,
      provider: wrapWithFallback(
        createLLMProvider(
          conn.provider,
          baseUrl,
          conn.apiKey,
          conn.maxContext,
          conn.openrouterProvider,
          null, // Chat Summary → Maximum output size is authoritative for these calls.
          conn.claudeFastMode === "true",
          conn.treatAsLocalEndpoint === "true",
          conn.defaultParameters,
        ),
        conn.id,
      ),
      model: conn.model,
      connectionId: conn.id,
      source: candidate.source,
      warnings,
      ...(typeof temperature === "number" ? { temperature } : {}),
      ...(storedOptions.enabledParameters ? { enabledParameters: storedOptions.enabledParameters } : {}),
      ...(reasoning ? { reasoning } : {}),
      ...(maxTokens !== undefined ? { maxTokens } : {}),
      apiProvider: conn.provider,
      maxTokensOverride: conn.maxTokensOverride,
    };
  }

  return {
    ok: false,
    error: args.errors?.unusable ?? "No usable text generation connection configured for chat summary",
    warnings,
  };
}
