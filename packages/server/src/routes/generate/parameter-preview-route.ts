import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  DEFAULT_GENERATION_PARAMS,
  GENERATION_PARAMETER_SEND_KEYS,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  parseManagedGenerationParameterDefinitions,
  withoutPresetTokenLimits,
  isStockMarinaraUniversalPreset,
} from "@marinara-engine/shared";
import { createConnectionsStorage } from "../../services/storage/connections.storage.js";
import { createChatsStorage } from "../../services/storage/chats.storage.js";
import { createPromptsStorage } from "../../services/storage/prompts.storage.js";
import { createAppSettingsStorage } from "../../services/storage/app-settings.storage.js";
import { getPresetGenerationParameters } from "../../services/prompt/assembler.js";
import { resolveGenerationProviderRuntime } from "../../services/generation/provider-generation-runtime.js";
import { keepsCodexDefaultEffort } from "../../services/generation/generation-parameters.js";
import { resolveModelAccessPolicy } from "../../services/generation/model-access-policy.js";
import { sentOutputBudget } from "../../services/generation/empty-response-reason.js";
import { buildGenerationPromptPresetCandidates } from "./prompt-preset-selection.js";
import { resolveBaseUrl, parseExtra, parseStoredGenerationParameters } from "./generate-route-utils.js";
import { notFound } from "../../utils/not-found.js";
import { applyChatModelOverride, readChatModelOverride } from "../../services/generation/connection-resolution.js";
import { isLocalInferenceBaseUrl } from "../../middleware/ip-allowlist.js";
import { localCustomEndpointSendsReasoningLevel } from "../../services/llm/providers/openai.provider.js";

/** Where a value comes from when nothing forced it: these give way to the chat that turned its switch on. */
const INHERITED_SOURCES = new Set(["defaults", "preset", "connection"]);

const previewSchema = z.object({
  connectionId: z.string().min(1),
  chatId: z.string().min(1).optional(),
  /**
   * Chat settings: a model the chat tries on this Connection runs with plain settings, not the saved Model's
   * (applyChatModelOverride), so show those. The model page leaves it off: it shows the saved Model.
   */
  applyChatModel: z.boolean().optional(),
});

/** Read saved settings using the same layer resolver as generation, without assembling a prompt or calling a model. */
export async function registerParameterPreviewRoute(app: FastifyInstance) {
  app.post("/parameters", async (request, reply) => {
    const input = previewSchema.parse(request.body);
    const savedConnection = await createConnectionsStorage(app.db).getById(input.connectionId);
    if (!savedConnection) return notFound(reply, "Connection not found");
    const chat = input.chatId ? await createChatsStorage(app.db).getById(input.chatId) : null;
    if (input.chatId && !chat) return notFound(reply, "Chat not found");
    const connection =
      chat && input.applyChatModel
        ? applyChatModelOverride(savedConnection, readChatModelOverride(chat))
        : savedConnection;
    const metadata = parseExtra(chat?.metadata);
    const chatMode = chat?.mode ?? "roleplay";
    const presets = createPromptsStorage(app.db);
    let preset: Awaited<ReturnType<typeof presets.getById>> = null;
    for (const candidate of buildGenerationPromptPresetCandidates({
      chatMode,
      chatPromptPresetId: chat?.promptPresetId,
      connectionPromptPresetId: connection.promptPresetId,
    })) {
      preset = await presets.getById(candidate.id);
      if (preset) break;
    }
    const presetParams = getPresetGenerationParameters(preset);
    const storedPresetParams =
      preset && isStockMarinaraUniversalPreset(preset)
        ? {}
        : withoutPresetTokenLimits(parseStoredGenerationParameters(preset?.parameters) ?? {});
    const policy = resolveModelAccessPolicy(connection);
    const definitions = parseManagedGenerationParameterDefinitions(
      await createAppSettingsStorage(app.db).get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
    );
    const runtime = resolveGenerationProviderRuntime({
      connectionId: connection.id,
      connection: { ...connection, apiKey: "" },
      baseUrl: resolveBaseUrl(connection),
      chatMode,
      isSceneChat: metadata?.sceneStatus === "active",
      chatParameters: metadata?.chatParameters,
      managedParameterDefinitions: definitions,
      modelAccessPolicy: policy,
      initialSources: Object.fromEntries(Object.keys(storedPresetParams ?? {}).map((key) => [key, "preset"])),
      initial: {
        ...DEFAULT_GENERATION_PARAMS,
        maxTokens: 4096,
        ...presetParams,
        enabledParameters: presetParams.enabledParameters,
        effectiveMaxContext: policy.effectiveMaxContext,
      },
    });
    const cappedOutput = sentOutputBudget(runtime.maxTokens, connection.maxTokensOverride);
    const values: Record<string, unknown> = {
      ...presetParams,
      ...runtime.connectionParams,
      ...runtime.chatParams,
      ...Object.fromEntries(
        [
          ...GENERATION_PARAMETER_SEND_KEYS,
          "minP",
          "serviceTier",
          "assistantPrefill",
          "assistantReasoningPrefill",
          "customThinkingTags",
          "customParameters",
        ]
          .filter((key) => key in runtime)
          .map((key) => [key, runtime[key as keyof typeof runtime]]),
      ),
      maxTokens: cappedOutput,
      reasoningEffort: runtime.providerReasoningEffort,
    };
    // Unset means Apply, as in postProcessMessages.
    values.strictRoleFormatting ??= true;
    values.singleUserMessage ??= false;
    // A custom endpoint on this computer or network gets a level other than Off only for a few model families.
    const reasoningLevelUnsent =
      connection.provider === "custom" &&
      isLocalInferenceBaseUrl(resolveBaseUrl(connection)) &&
      !!runtime.providerReasoningEffort &&
      runtime.providerReasoningEffort !== "none" &&
      !localCustomEndpointSendsReasoningLevel(connection.model ?? "");
    const sources = runtime.parameterSources;
    for (const key of ["strictRoleFormatting", "singleUserMessage"]) {
      sources[key] =
        runtime.chatParams?.[key as "strictRoleFormatting"] !== undefined
          ? "chat"
          : runtime.connectionParams?.[key as "strictRoleFormatting"] !== undefined
            ? "connection"
            : storedPresetParams?.[key as "strictRoleFormatting"] !== undefined
              ? "preset"
              : "defaults";
    }
    if (cappedOutput !== runtime.maxTokens) sources.maxTokens = "outputCap";
    const keys = [
      ...GENERATION_PARAMETER_SEND_KEYS,
      "minP",
      "serviceTier",
      "strictRoleFormatting",
      "singleUserMessage",
      "assistantPrefill",
      "assistantReasoningPrefill",
      "customThinkingTags",
      "customParameters",
    ];
    return {
      chatName: chat?.name ?? null,
      inheritedParameters: {
        maxTokens: 4096,
        ...presetParams,
        ...runtime.connectionParams,
        ...(keepsCodexDefaultEffort(connection.provider, runtime.connectionParams) ? { reasoningEffort: null } : {}),
        enabledParameters: {
          ...Object.fromEntries(GENERATION_PARAMETER_SEND_KEYS.map((key) => [key, true])),
          ...presetParams.enabledParameters,
          ...runtime.connectionParams?.enabledParameters,
        },
      },
      parameters: Object.fromEntries(
        keys.map((key) => {
          const sendKey = key as (typeof GENERATION_PARAMETER_SEND_KEYS)[number];
          const disabled = runtime.enabledParameters?.[sendKey] === false;
          const suppressed = policy.suppressModelParameters && GENERATION_PARAMETER_SEND_KEYS.includes(sendKey);
          return [
            key,
            {
              value: values[key] ?? null,
              source: suppressed
                ? "provider"
                : disabled
                  ? (sources[`send:${key}`] ?? (storedPresetParams?.enabledParameters ? "preset" : "defaults"))
                  : // Sent because this chat turned its switch on: the chat is what sends it (QC panel 4, #4).
                    // A forced or capped value (Game, scene, output cap) still names what forced it.
                    sources[`send:${key}`] === "chat" && INHERITED_SOURCES.has(sources[key] ?? "defaults")
                    ? "chat"
                    : (sources[key] ?? "defaults"),
              enabled:
                !disabled &&
                !suppressed &&
                (values[key] !== undefined || key === "reasoningEffort") &&
                !(key === "reasoningEffort" && reasoningLevelUnsent) &&
                // Min P at 0 sends nothing, whatever its Send switch says.
                !(key === "minP" && !(typeof values[key] === "number" && values[key] > 0)),
            },
          ];
        }),
      ),
    };
  });
}
