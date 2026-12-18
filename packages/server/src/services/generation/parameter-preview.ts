import {
  DEFAULT_GENERATION_PARAMS,
  GENERATION_PARAMETER_SEND_KEYS,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  parseManagedGenerationParameterDefinitions,
  withoutPresetTokenLimits,
  isStockMarinaraUniversalPreset,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import type { ConnectionRow } from "../storage/connection-accounts.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { getPresetGenerationParameters } from "../prompt/assembler.js";
import { resolveGenerationProviderRuntime } from "./provider-generation-runtime.js";
import { keepsCodexDefaultEffort, parseStoredGenerationParameters } from "./generation-parameters.js";
import { resolveModelAccessPolicy } from "./model-access-policy.js";
import { sentOutputBudget } from "./empty-response-reason.js";
import { applyChatModelOverride, readChatModelOverride } from "./connection-resolution.js";
import { isLocalInferenceBaseUrl } from "../../middleware/ip-allowlist.js";
import { localCustomEndpointSendsReasoningLevel } from "../llm/providers/openai.provider.js";
import {
  buildGenerationPromptPresetCandidates,
  type PromptPresetCandidate,
} from "../../routes/generate/prompt-preset-selection.js";
import { resolveBaseUrl } from "./connection-base-url.js";
import { parseExtra } from "./prompt-attachments.js";

/** Where a value comes from when nothing forced it: these give way to the chat that turned its switch on. */
const INHERITED_SOURCES = new Set(["defaults", "preset", "connection"]);

type PromptPresetLookup = Pick<ReturnType<typeof createPromptsStorage>, "getById">;

/**
 * The first saved preset among generation's candidates, and which candidate it was (`request`, `connection` or `chat`).
 * `onMissing` hears each candidate passed over because no preset has its id.
 */
export async function findGenerationPromptPreset(
  presets: PromptPresetLookup,
  args: Parameters<typeof buildGenerationPromptPresetCandidates>[0],
  onMissing?: (candidate: PromptPresetCandidate) => void,
) {
  for (const candidate of buildGenerationPromptPresetCandidates(args)) {
    const preset = await presets.getById(candidate.id);
    if (preset) return { preset, source: candidate.source };
    onMissing?.(candidate);
  }
  return null;
}

/**
 * Read saved settings using the same layer resolver as generation, without assembling a prompt or calling a model.
 * `POST /generate/parameters` (the Effective line) returns `preview`; Mari's `chat.effective` also names `preset`, and
 * passes `resolved`, the connection the chat replies with (its own model pick applied), in place of the saved row.
 * Without `resolved`, the chat's own model pick is applied to its connection here, as generation does (#10223),
 * unless `applyChatModel` is false: the model page shows the saved Model.
 */
export async function previewGenerationParameters(
  db: DB,
  input: { connectionId: string; chatId?: string; applyChatModel?: boolean },
  resolved?: ConnectionRow,
) {
  const saved = resolved ?? (await createConnectionsStorage(db).getById(input.connectionId));
  if (!saved) return { notFound: "Connection not found" } as const;
  const chat = input.chatId ? await createChatsStorage(db).getById(input.chatId) : null;
  if (input.chatId && !chat) return { notFound: "Chat not found" } as const;
  // The pick runs with neutral tuning: no saved default parameters, preset or Max output tokens override.
  const connection =
    chat && input.applyChatModel !== false ? applyChatModelOverride(saved, readChatModelOverride(chat)) : saved;
  const metadata = parseExtra(chat?.metadata);
  const chatMode = chat?.mode ?? "roleplay";
  const found = await findGenerationPromptPreset(createPromptsStorage(db), {
    chatMode,
    chatPromptPresetId: chat?.promptPresetId,
    connectionPromptPresetId: connection.promptPresetId,
  });
  const preset = found?.preset ?? null;
  const presetParams = getPresetGenerationParameters(preset);
  const storedPresetParams =
    preset && isStockMarinaraUniversalPreset(preset)
      ? {}
      : withoutPresetTokenLimits(parseStoredGenerationParameters(preset?.parameters) ?? {});
  const policy = resolveModelAccessPolicy(connection);
  const definitions = parseManagedGenerationParameterDefinitions(
    await createAppSettingsStorage(db).get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
  );
  const runtime = resolveGenerationProviderRuntime({
    connectionId: connection.id,
    connection: { ...connection, apiKey: "" },
    baseUrl: resolveBaseUrl(connection),
    chatMode,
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
  const preview = {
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
  return { preset: found, preview };
}
