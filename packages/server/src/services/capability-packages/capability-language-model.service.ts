import {
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  LOCAL_SIDECAR_CONNECTION_ID,
  PROVIDERS,
  localAuthProviderBaseUrl,
  parseManagedGenerationParameterDefinitions,
  type CapabilityLanguageModelCompletionOptions,
  type CapabilityLanguageModelHost,
  type CapabilityLanguageModelMessage,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import {
  fitMessagesToContext,
  type BaseLLMProvider,
  type ChatMessage,
  type ChatOptions,
} from "../llm/base-provider.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { getAgentCallTimeoutMs } from "../../config/runtime-config.js";
import { withLlmInactivityTimeout } from "../llm/base-provider.js";
import { unwrapConnectionAdmissionProvider } from "../generation/connection-admission.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { resolveCapabilityChatOptions } from "../generation/agent-generation-parameters.js";
import { pickFromRandomPool } from "../connections/random-pool.js";

type SavedConnectionParameters = Omit<Parameters<typeof resolveCapabilityChatOptions>[0], "model">;

export function createCapabilityLanguageModelHost(db: DB): CapabilityLanguageModelHost {
  const connections = createConnectionsStorage(db);
  const appSettings = createAppSettingsStorage(db);
  const requireModel = (model: string | null | undefined) => {
    const resolved = model?.trim();
    if (!resolved) throw new Error("The selected language model connection has no model.");
    return resolved;
  };
  const resolvedModel = (
    provider: BaseLLMProvider,
    connectionId: string,
    model: string,
    saved: SavedConnectionParameters | null = null,
    extendedCacheTtl = false,
  ) =>
    Object.freeze({
      name: unwrapConnectionAdmissionProvider(provider).constructor.name,
      connectionId,
      model,
      maxContext: provider.maxContextValue,
      maxOutputTokens: provider.maxTokensOverrideValue,
      async chatComplete(
        messages: CapabilityLanguageModelMessage[],
        options: CapabilityLanguageModelCompletionOptions = {},
      ) {
        const timeoutMs = getAgentCallTimeoutMs();
        const packageOptions = {
          temperature: options.temperature,
          maxTokens: options.maxTokens,
          reasoningEffort: options.reasoningEffort,
          verbosity: options.verbosity,
        };
        // The connection's saved parameters apply like on any agent call; what it leaves unset stays the package's.
        const requestOptions = saved
          ? resolveCapabilityChatOptions({ ...saved, model }, packageOptions)
          : packageOptions;
        // A marked stable prefix (1.814) is cached whatever the connection's caching switch says, for the cache time the
        // call asks for (1.815), else the connection's.
        const cacheOptions = messages.some((message) => message.cacheBreakpoint === true)
          ? { anthropicExtendedCacheTtl: options.cacheTtl ? options.cacheTtl === "1h" : extendedCacheTtl }
          : {};
        const result = await withLlmInactivityTimeout(
          timeoutMs,
          (signal) =>
            provider.chatComplete(messages as ChatMessage[], {
              model,
              ...requestOptions,
              ...cacheOptions,
              // Keep upstream progress alive while the package receives only the completed response.
              stream: true,
              debugMode: options.debugMode,
              signal,
              responseFormat: options.responseFormat ? { ...options.responseFormat } : undefined,
            }),
          options.signal,
        );
        // A stream that broke partway resolves with the partial text so a live chat keeps what it showed. A package
        // only gets the finished reply, and a cut-off one would be parsed and saved as complete.
        // ponytail: the provider's own error is only logged; carry it on the result if packages need the cause.
        if (result.finishReason === "error")
          throw new Error("The language model stream failed before the reply finished.");
        return { content: result.content, finishReason: result.finishReason, usage: result.usage };
      },
      fitContext(messages: CapabilityLanguageModelMessage[], options = {}) {
        return fitMessagesToContext(
          messages as ChatMessage[],
          options as ChatOptions,
          provider.maxContextValue ?? undefined,
        );
      },
    });
  const resolveRandomConnectionId = async () => {
    const pool = await connections.listRandomPool();
    if (pool.length === 0) throw new Error("No language model connection is available in the random pool.");
    return pickFromRandomPool(pool)!.id;
  };
  const fromConnection = async (connectionId: string, model?: string) => {
    if (connectionId === LOCAL_SIDECAR_CONNECTION_ID) {
      return resolvedModel(getLocalSidecarProvider(), connectionId, requireModel(model ?? LOCAL_SIDECAR_MODEL));
    }
    const connection = await connections.getWithKey(connectionId);
    if (!connection) return null;

    let baseUrl = connection.baseUrl;
    if (!baseUrl) baseUrl = PROVIDERS[connection.provider as keyof typeof PROVIDERS]?.defaultBaseUrl ?? "";
    if (!baseUrl) baseUrl = localAuthProviderBaseUrl(connection.provider) ?? "";
    if (!baseUrl) throw new Error("The selected connection has no base URL.");

    return resolvedModel(
      createLLMProvider(
        connection.provider,
        baseUrl,
        connection.apiKey,
        connection.maxContext,
        connection.openrouterProvider,
        connection.maxTokensOverride,
        connection.claudeFastMode === "true",
        connection.treatAsLocalEndpoint === "true",
        // Custom headers and custom parameters saved on the connection (#7131).
        connection.defaultParameters,
        connection.id,
      ),
      connection.id,
      requireModel(model ?? connection.model),
      {
        provider: connection.provider,
        maxContext: connection.maxContext,
        maxTokensOverride: connection.maxTokensOverride,
        defaultParameters: connection.defaultParameters,
        managedParameterDefinitions: parseManagedGenerationParameterDefinitions(
          await appSettings.get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
        ),
      },
      connection.anthropicExtendedCacheTtl === "true",
    );
  };
  const defaultConnection = async (model?: string, preferAgentDefault = false) => {
    const connection = preferAgentDefault
      ? ((await connections.getDefaultForAgents()) ?? (await connections.getDefault()))
      : await connections.getDefault();
    if (!connection) throw new Error("Choose a language model connection before generating content.");
    const resolved = await fromConnection(connection.id, model);
    if (!resolved) throw new Error("The selected language model connection no longer exists.");
    return resolved;
  };
  return {
    async resolve(requestedConnectionId) {
      let connectionId = requestedConnectionId ?? undefined;
      if (connectionId === "random") connectionId = await resolveRandomConnectionId();
      if (!connectionId) return defaultConnection();
      const resolved = await fromConnection(connectionId);
      if (!resolved) throw new Error("The selected language model connection no longer exists.");
      return resolved;
    },
    async resolveForRequest(request) {
      let connectionId =
        request.connectionId ?? (await connections.getDefaultForAgents())?.id ?? request.chatConnectionId;
      if (connectionId === "random") connectionId = await resolveRandomConnectionId();
      if (connectionId) {
        const resolved = await fromConnection(connectionId, request.model);
        if (resolved) return resolved;
        if (request.connectionId) throw new Error(`Language model connection not found: ${request.connectionId}`);
        if (request.chatConnectionId === connectionId) {
          throw new Error(`Chat language model connection not found: ${request.chatConnectionId}`);
        }
      }
      return defaultConnection(request.model, true);
    },
  };
}
