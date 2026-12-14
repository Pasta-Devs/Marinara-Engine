import { allowsDefaultChatModel } from "../llm/local-context-limit.js";
import { LOCAL_SIDECAR_CONNECTION_ID, UTILITY_SIDECAR_CONNECTION_ID, type ChatOptions } from "@marinara-engine/shared";
import { gateAgentTemperature, resolveAgentCallMaxTokens } from "../agents/agent-executor.js";
import type { BaseLLMProvider, ChatMessage } from "../llm/base-provider.js";
import { withConnectionFallbackProvider, type FallbackConnection } from "../llm/connection-fallback-provider.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { localModels } from "../sidecar/local-models.js";
import { buildUtilitySidecarEntry } from "../utility-sidecar/utility-sidecar.provider.js";
import { resolveAgentConnectionParameters } from "./agent-generation-parameters.js";
import type { GenerationFallbackNotifier } from "./fallback-notification.js";
import { resolveModelAccessPolicy } from "./model-access-policy.js";
import { resolveKnownMaxOutputTokens } from "./output-token-limits.js";

export type IllustratorPromptConnection = FallbackConnection & {
  defaultParameters?: string | Record<string, unknown> | null;
  enableCaching?: string | boolean | null;
  anthropicExtendedCacheTtl?: string | boolean | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
  imageEndpointId?: string | null;
  imagePromptInstructions?: string | null;
  comfyuiWorkflow?: string | null;
};

export type IllustratorPromptConnectionsStore = {
  getWithKey(id: string): Promise<IllustratorPromptConnection | null>;
  getFallbackForAgents(): Promise<FallbackConnection | null>;
  getDefault?(): Promise<{ id: string } | null>;
};

export type IllustratorPromptRuntime = {
  provider: BaseLLMProvider;
  model: string;
  connectionId: string;
  suppressModelParameters: boolean;
  resolveAgentPromptOptions(
    visibleMaxTokens: number,
    messages: ChatMessage[],
    defaultTemperature: number,
  ): Pick<ChatOptions, "maxTokens" | "temperature" | "enabledParameters">;
  enableCaching: boolean;
  anthropicExtendedCacheTtl: boolean;
};

function readConnectionId(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isEnabled(value: unknown): boolean {
  return value === true || value === "true";
}

/**
 * Resolve the text-generation runtime that writes Illustrator prompts.
 * A per-chat Prompt Model selection takes precedence over the chat's main
 * connection for every caller, including Conversation selfie generation.
 */
export async function resolveIllustratorPromptRuntime(args: {
  chatMetadata: Record<string, unknown>;
  defaultConnection: IllustratorPromptConnection | null;
  defaultConnectionId: string | null;
  connections: IllustratorPromptConnectionsStore;
  resolveBaseUrl(connection: Pick<IllustratorPromptConnection, "baseUrl" | "provider">): string;
  onFallback?: GenerationFallbackNotifier;
}): Promise<IllustratorPromptRuntime> {
  const overrideConnectionId = readConnectionId(args.chatMetadata.illustratorPromptConnectionId);
  const defaultConnectionId = readConnectionId(args.defaultConnectionId);
  // A chat that follows Main has no connection of its own: Main writes the prompt.
  const connectionId =
    overrideConnectionId ?? defaultConnectionId ?? (await args.connections.getDefault?.())?.id ?? null;
  if (!connectionId) {
    throw new Error("No text connection is configured for selfie prompt generation.");
  }

  // A local pick must not reach the remote Agents fallback: without a local model it fails here instead.
  if (connectionId === LOCAL_SIDECAR_CONNECTION_ID && localModels.chat.getConfiguredModelRef() === null) {
    throw new Error("Local Model writes Illustrator prompts, but no local model is set up.");
  }
  if (connectionId === UTILITY_SIDECAR_CONNECTION_ID) {
    const entry = await buildUtilitySidecarEntry("illustrator");
    if (!entry) throw new Error("The local utility model is not set to serve the Illustrator.");
    return {
      provider: entry.provider,
      model: entry.model,
      connectionId: entry.connectionId,
      suppressModelParameters: entry.suppressModelParameters,
      resolveAgentPromptOptions: (visibleMaxTokens, messages) => ({
        maxTokens: resolveAgentCallMaxTokens(entry.provider, {}, visibleMaxTokens, { messages }),
        temperature: entry.temperature,
        enabledParameters: entry.enabledParameters,
      }),
      enableCaching: entry.enableCaching,
      anthropicExtendedCacheTtl: entry.anthropicExtendedCacheTtl,
    };
  }

  const fallbackConnection = await args.connections.getFallbackForAgents();
  const wrapWithFallback = (provider: BaseLLMProvider) =>
    withConnectionFallbackProvider({
      primary: provider,
      primaryConnectionId: connectionId,
      fallbackConnection,
      fallbackBaseUrl: fallbackConnection ? args.resolveBaseUrl(fallbackConnection) : "",
      category: "agents",
      onFallback: args.onFallback,
    });

  if (connectionId === LOCAL_SIDECAR_CONNECTION_ID) {
    const provider = wrapWithFallback(getLocalSidecarProvider());
    return {
      provider,
      model: LOCAL_SIDECAR_MODEL,
      connectionId,
      suppressModelParameters: false,
      resolveAgentPromptOptions: (visibleMaxTokens, messages, temperature) => ({
        maxTokens: resolveAgentCallMaxTokens(provider, {}, visibleMaxTokens, { messages }),
        temperature,
      }),
      enableCaching: false,
      anthropicExtendedCacheTtl: false,
    };
  }

  const connection =
    args.defaultConnection?.id === connectionId
      ? args.defaultConnection
      : await args.connections.getWithKey(connectionId);
  if (!connection) {
    throw new Error(
      overrideConnectionId
        ? "The selected selfie Prompt Model connection could not be found."
        : "The conversation connection could not be found.",
    );
  }
  if (connection.provider === "image_generation" || connection.provider === "video_generation") {
    throw new Error("The selected selfie Prompt Model must be a text-generation connection.");
  }

  const model = connection.model.trim();
  if (!model && !allowsDefaultChatModel(connection))
    throw new Error("The selected selfie Prompt Model has no model configured.");
  const baseUrl = args.resolveBaseUrl(connection);
  if (!baseUrl) throw new Error("The selected selfie Prompt Model has no usable Base URL.");

  const modelAccessPolicy = resolveModelAccessPolicy({
    provider: connection.provider,
    model,
    maxContext: connection.maxContext,
  });
  const provider = wrapWithFallback(
    createLLMProvider(
      connection.provider,
      baseUrl,
      connection.apiKey,
      connection.maxContext,
      connection.openrouterProvider,
      connection.maxTokensOverride,
      isEnabled(connection.claudeFastMode),
      isEnabled(connection.treatAsLocalEndpoint),
      connection.defaultParameters,
    ),
  );
  return {
    provider,
    model,
    connectionId,
    suppressModelParameters: modelAccessPolicy.suppressModelParameters,
    resolveAgentPromptOptions: (visibleMaxTokens, messages, defaultTemperature) => {
      const parameters = resolveAgentConnectionParameters({
        ...connection,
        model,
        defaultParameters: connection.defaultParameters,
      });
      const temperature = gateAgentTemperature(
        { ...parameters, suppressModelParameters: modelAccessPolicy.suppressModelParameters },
        parameters.temperature ?? defaultTemperature,
      );
      return {
        maxTokens: resolveAgentCallMaxTokens(
          provider,
          { ...parameters, maxOutputTokens: resolveKnownMaxOutputTokens(connection.provider, model) },
          visibleMaxTokens,
          { messages },
        ),
        ...(temperature === undefined ? { enabledParameters: { temperature: false } } : { temperature }),
      };
    },
    enableCaching: isEnabled(connection.enableCaching),
    anthropicExtendedCacheTtl: isEnabled(connection.anthropicExtendedCacheTtl),
  };
}
