import type { EffectiveGenerationParameters } from "../../hooks/use-effective-generation-parameters";
import { useEffect, useId, useRef, useState } from "react";
import {
  DEFAULT_GENERATION_PARAMS,
  GENERATION_PARAMETER_SEND_KEYS,
  SELF_HOSTED_PARAMETER_ID_PREFIX,
  definitionsForConnection,
  takesSelfHostedParameters,
  customRequestHeadersSchema,
  normalizeThinkingTagPairs,
  reasoningEffortChoices,
  reasoningEffortSchema,
  relevantGenerationParameters,
  modelIgnoredGenerationParameters,
  verbosityChoices,
  type GenerationParameterKey,
  type GenerationParameterSendKey,
  type GenerationParameterSendMap,
  type GenerationParameters,
  type ModelParameterCapabilities,
  type ManagedGenerationParameterDefinition,
  type ThinkingTagPair,
} from "@marinara-engine/shared";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { MacroTextarea, type MacroTextareaProps } from "./MacroTextarea";
import { HelpTooltip } from "./HelpTooltip";
import { Input } from "./Input";
import { Select } from "./Select";
import { cn } from "../../lib/utils";
import { OvSeg } from "../overhaul/LoreEntryParts";
import { parseGenerationParameterDraft } from "../../lib/generation-parameter-draft";
import { parseCustomParametersDraft } from "../../lib/generation-custom-parameters";
import { generationLevelLabel, generationLevelOptions } from "../../lib/generation-level-label";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useCustomGenerationParameters } from "../../hooks/use-custom-generation-parameters";
import { formatNumber } from "../../lib/format";
import { translate } from "../../localization/i18n";

export type EditableGenerationParameters = Pick<
  GenerationParameters,
  | "temperature"
  | "maxTokens"
  | "topP"
  | "topK"
  | "minP"
  | "frequencyPenalty"
  | "presencePenalty"
  | "reasoningEffort"
  | "verbosity"
  | "serviceTier"
  | "strictRoleFormatting"
  | "singleUserMessage"
  | "assistantPrefill"
  | "assistantReasoningPrefill"
  | "customThinkingTags"
  | "customParameters"
  | "customHeaders"
  | "managedCustomParameters"
  | "enabledParameters"
> & {
  /** Left out until set, so a preset's or connection's own stop strings keep applying. */
  stopSequences?: string[];
};

type EditableGenerationParameterOverrides = Partial<EditableGenerationParameters>;

const SERVICE_TIERS = [null, "flex", "priority"] as const;
const THINKING_TAG_CONTENT_PLACEHOLDER = "{{thinking}}";
/** Stands for "not set" (null) in a dropdown or segmented control, whose values are strings. */
const UNSET_CHOICE = "__unset__";
const PARAM_TEXTAREA_CLASS = "mt-1 [text-indent:0] placeholder:[text-indent:0]";

const LEGACY_PARAMETER_SEND_DEFAULTS: GenerationParameterSendMap = Object.fromEntries(
  GENERATION_PARAMETER_SEND_KEYS.map((key) => [key, true]),
) as GenerationParameterSendMap;

export const STRICT_CONNECTION_PARAMETER_SEND_DEFAULTS: GenerationParameterSendMap = {
  temperature: false,
  maxTokens: true,
  topP: false,
  topK: false,
  // Min P sends nothing at 0, and before it had a switch a value above 0 was always sent: on keeps that.
  minP: true,
  frequencyPenalty: false,
  presencePenalty: false,
  reasoningEffort: true,
  verbosity: false,
};

export const CHAT_PARAMETER_DEFAULTS: EditableGenerationParameters = {
  temperature: 1,
  maxTokens: 4096,
  topP: 1,
  topK: 0,
  minP: 0,
  frequencyPenalty: 0,
  presencePenalty: 0,
  reasoningEffort: "maximum",
  verbosity: "high",
  serviceTier: null,
  strictRoleFormatting: true,
  singleUserMessage: false,
  assistantPrefill: "",
  assistantReasoningPrefill: "",
  customThinkingTags: [],
  customParameters: {},
  managedCustomParameters: {},
  enabledParameters: LEGACY_PARAMETER_SEND_DEFAULTS,
};

export const ROLEPLAY_PARAMETER_DEFAULTS: EditableGenerationParameters = {
  temperature: 1,
  // What is sent when nothing is customized: showing more here would promise output the request never asks for.
  maxTokens: DEFAULT_GENERATION_PARAMS.maxTokens,
  topP: 1,
  topK: 0,
  minP: 0,
  frequencyPenalty: 0,
  presencePenalty: 0,
  reasoningEffort: "maximum",
  verbosity: "high",
  serviceTier: null,
  strictRoleFormatting: true,
  singleUserMessage: false,
  assistantPrefill: "",
  assistantReasoningPrefill: "",
  customThinkingTags: [],
  customParameters: {},
  managedCustomParameters: {},
  enabledParameters: LEGACY_PARAMETER_SEND_DEFAULTS,
};

export const CONNECTION_PARAMETER_DEFAULTS: EditableGenerationParameters = {
  ...ROLEPLAY_PARAMETER_DEFAULTS,
  enabledParameters: STRICT_CONNECTION_PARAMETER_SEND_DEFAULTS,
};

function normalizeEnabledParameters(source: unknown): GenerationParameterSendMap | undefined {
  if (!source || typeof source !== "object" || Array.isArray(source)) return undefined;
  const record = source as Record<string, unknown>;
  const result: GenerationParameterSendMap = {};
  for (const key of GENERATION_PARAMETER_SEND_KEYS) {
    if (typeof record[key] === "boolean") result[key] = record[key] as boolean;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function mergeEnabledParameters(
  defaults: GenerationParameterSendMap | undefined,
  overrides: GenerationParameterSendMap | undefined,
): GenerationParameterSendMap | undefined {
  if (!defaults && !overrides) return undefined;
  return { ...(defaults ?? {}), ...(overrides ?? {}) };
}

export function parseEditableGenerationParameters(raw: unknown): EditableGenerationParameterOverrides | null {
  let parsed = raw;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }

  if (!parsed || typeof parsed !== "object") return null;

  const source = parsed as Record<string, unknown>;
  const next: EditableGenerationParameterOverrides = {};

  if (typeof source.temperature === "number") next.temperature = source.temperature;
  if (typeof source.maxTokens === "number") next.maxTokens = source.maxTokens;
  if (typeof source.topP === "number") next.topP = source.topP;
  if (typeof source.topK === "number") next.topK = source.topK;
  if (typeof source.minP === "number") next.minP = source.minP;
  if (typeof source.frequencyPenalty === "number") next.frequencyPenalty = source.frequencyPenalty;
  if (typeof source.presencePenalty === "number") next.presencePenalty = source.presencePenalty;
  const effort = reasoningEffortSchema.safeParse(source.reasoningEffort);
  if (effort.success) next.reasoningEffort = effort.data;
  if (
    source.verbosity === null ||
    source.verbosity === "low" ||
    source.verbosity === "medium" ||
    source.verbosity === "high"
  ) {
    next.verbosity = source.verbosity;
  }
  if (source.serviceTier === null || source.serviceTier === "flex" || source.serviceTier === "priority") {
    next.serviceTier = source.serviceTier;
  }
  if (typeof source.strictRoleFormatting === "boolean") next.strictRoleFormatting = source.strictRoleFormatting;
  if (typeof source.singleUserMessage === "boolean") next.singleUserMessage = source.singleUserMessage;
  if (source.customHeaders !== undefined) {
    const headers = customRequestHeadersSchema.safeParse(source.customHeaders);
    if (headers.success) next.customHeaders = headers.data;
  }
  if (typeof source.assistantPrefill === "string") {
    next.assistantPrefill = source.assistantPrefill;
  }
  if (typeof source.assistantReasoningPrefill === "string") {
    next.assistantReasoningPrefill = source.assistantReasoningPrefill;
  }
  if (Array.isArray(source.customThinkingTags)) {
    next.customThinkingTags = normalizeThinkingTagPairs(source.customThinkingTags);
  }
  if (
    source.customParameters &&
    typeof source.customParameters === "object" &&
    !Array.isArray(source.customParameters) &&
    Object.keys(source.customParameters).length > 0
  ) {
    next.customParameters = source.customParameters as Record<string, unknown>;
  }
  if (
    source.managedCustomParameters &&
    typeof source.managedCustomParameters === "object" &&
    !Array.isArray(source.managedCustomParameters)
  ) {
    const managedValues = Object.fromEntries(
      Object.entries(source.managedCustomParameters as Record<string, unknown>).flatMap(([id, candidate]) => {
        if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return [];
        const record = candidate as Record<string, unknown>;
        if (typeof record.enabled !== "boolean" || typeof record.value !== "number" || !Number.isFinite(record.value)) {
          return [];
        }
        return [[id, { enabled: record.enabled, value: record.value }]];
      }),
    );
    if (Object.keys(managedValues).length > 0) next.managedCustomParameters = managedValues;
  }
  const enabledParameters = normalizeEnabledParameters(source.enabledParameters);
  if (enabledParameters) next.enabledParameters = enabledParameters;
  if (Array.isArray(source.stopSequences) && source.stopSequences.every((item) => typeof item === "string")) {
    next.stopSequences = source.stopSequences;
  }

  return Object.keys(next).length > 0 ? next : null;
}

/**
 * Only the settings these fields edit, picked from a full parameter set. A preset's stored parameters hold more
 * (Squash system messages, stop sequences, an imported Min P…), and the fields must never write defaults over them.
 */
export function pickEditableGenerationParameters(source: GenerationParameters): EditableGenerationParameters {
  const picked: Record<string, unknown> = {};
  for (const key of [...Object.keys(CHAT_PARAMETER_DEFAULTS), "customHeaders", "stopSequences"]) {
    const value = (source as unknown as Record<string, unknown>)[key];
    if (value !== undefined) picked[key] = value;
  }
  return picked as EditableGenerationParameters;
}

export function getEditableGenerationParameters(
  defaults: EditableGenerationParameters,
  overrides: unknown,
  provider?: string | null,
): EditableGenerationParameters {
  const parsed = parseEditableGenerationParameters(overrides) ?? {};
  return {
    ...defaults,
    // Codex keeps its own thinking level until one is picked, so its parameters start at Default.
    ...(provider === "openai_chatgpt" ? { reasoningEffort: null } : {}),
    ...parsed,
    // The request merges custom parameter values per parameter, so a chat's own map adds to the connection's.
    managedCustomParameters: { ...defaults.managedCustomParameters, ...parsed.managedCustomParameters },
    enabledParameters: mergeEnabledParameters(defaults.enabledParameters, parsed.enabledParameters),
  };
}

/** Sources a value is forced by: the "In use" line names them even while the field shows something else. */
const FORCED_SOURCES = new Set(["game", "scene", "provider", "outputCap"]);
/** Settings whose "In use" line follows the field while it has unsaved changes (one value each, compared as is). */
const FORM_FOLLOWED_KEYS = new Set([
  "temperature",
  "topP",
  "topK",
  "minP",
  "frequencyPenalty",
  "presencePenalty",
  "maxTokens",
  "verbosity",
]);

/** Samplers a request leaves out at 0 (top_k and min_p only above 0, the penalties only when not 0). */
const offAtZero = (key: string, raw: unknown) =>
  key === "topK" || key === "minP"
    ? typeof raw === "number" && raw <= 0
    : (key === "frequencyPenalty" || key === "presencePenalty") && raw === 0;

/** Settings the "not sent to this model" line can name, with their field labels, in the order the fields appear. */
const UNUSED_PARAMETER_LABELS: Array<[GenerationParameterKey, string]> = [
  ["temperature", "ui.ui.generationparametersfields.temperature"],
  ["maxTokens", "ui.agents.agenteditor.maxOutputTokens"],
  ["topP", "ui.ui.generationparametersfields.topP"],
  ["topK", "ui.ui.generationparametersfields.topK"],
  ["minP", "ui.ui.generationparametersfields.minP"],
  ["frequencyPenalty", "ui.ui.generationparametersfields.frequency"],
  ["presencePenalty", "ui.ui.generationparametersfields.presence"],
  ["assistantPrefill", "ui.ui.generationparametersfields.assistantPrefill"],
  ["assistantReasoningPrefill", "ui.ui.generationparametersfields.assistantReasoningPrefill"],
  ["reasoningEffort", "ui.ui.generationparametersfields.reasoningEffort"],
  ["verbosity", "ui.ui.generationparametersfields.verbosity"],
];

/**
 * The custom parameter values a chat keeps as its own: those it already had and those that now differ from what it
 * inherits. The rest are left out, so they keep following the connection.
 */
export function managedParameterOverrides(
  own: EditableGenerationParameters["managedCustomParameters"] | undefined,
  inherited: EditableGenerationParameters["managedCustomParameters"],
  next: EditableGenerationParameters["managedCustomParameters"],
): EditableGenerationParameters["managedCustomParameters"] {
  return Object.fromEntries(
    Object.entries(next).filter(
      ([id, entry]) => own?.[id] !== undefined || JSON.stringify(entry) !== JSON.stringify(inherited[id]),
    ),
  );
}

export function GenerationParametersFields({
  value,
  onChange,
  showServiceTier = false,
  showOpenRouterServiceTier = showServiceTier,
  showCustomHeaders = false,
  showTokenLimits = true,
  effectiveParameters,
  provider,
  model,
  baseUrl,
  treatAsLocalEndpoint,
  modelCapabilities,
  enabledParametersFallback = LEGACY_PARAMETER_SEND_DEFAULTS,
  modelNote,
  ownKeys,
  onResetKey,
  compact = false,
}: {
  value: EditableGenerationParameters;
  onChange: (next: EditableGenerationParameters) => void;
  showServiceTier?: boolean;
  showCustomHeaders?: boolean;
  showTokenLimits?: boolean;
  effectiveParameters?: EffectiveGenerationParameters;
  /** Used only when no provider is given. */
  showOpenRouterServiceTier?: boolean;
  provider?: string | null;
  model?: string | null;
  baseUrl?: string | null;
  /** The connection's "Treat as local/custom endpoint" switch: a server of your own gets its samplers wherever it is. */
  treatAsLocalEndpoint?: unknown;
  modelCapabilities?: ModelParameterCapabilities | null;
  enabledParametersFallback?: GenerationParameterSendMap;
  /** One short line on which model these settings are for (Chat settings: "Uses your Main model, …"). */
  modelNote?: string;
  /** Chat settings: the settings this chat sets itself (a value or a send switch), each with a Reset. */
  ownKeys?: ReadonlySet<string>;
  onResetKey?: (key: GenerationParameterSendKey) => void;
  /** Small fields, for chat settings and the setup windows. */
  compact?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  // An "In use" value in words: an empty text, list or map reads "none", a list or map its items, never raw JSON.
  const describeValue = (raw: unknown): string => {
    if (raw === null || raw === undefined) return localizeUi("generationParameters.effective.providerDefault");
    if (typeof raw === "string") return raw.trim() ? raw : localizeUi("generationParameters.effective.empty");
    if (Array.isArray(raw))
      return raw.length
        ? raw.map((item) => (typeof item === "string" ? JSON.stringify(item) : String(item))).join(", ")
        : localizeUi("generationParameters.effective.empty");
    if (typeof raw === "object") {
      const entries = Object.entries(raw as Record<string, unknown>).filter(([, item]) => item != null);
      return entries.length
        ? entries
            .map(([name, item]) => `${name}: ${typeof item === "object" ? JSON.stringify(item) : String(item)}`)
            .join(", ")
        : localizeUi("generationParameters.effective.empty");
    }
    return String(raw);
  };
  const effectiveHint = (key: string, displayValue?: string) => {
    const entry = effectiveParameters?.[key];
    if (!entry) return undefined;
    // A setting changed here and not saved yet: the line follows the field and its Send switch, so it never says
    // "provider default" or "not sent" beside a switch that is on (QC panel 5, p4-04). A value Game mode, a scene,
    // the provider or the output cap forces still names what forced it.
    // Only a value from this form's own layer (or the built-in default under it) follows the field: a value a preset
    // or another layer sends is shown as sent, not as the field's own default.
    const ownLayer = entry.source === (ownKeys ? "chat" : "connection") || entry.source === "defaults";
    if (!FORCED_SOURCES.has(entry.source) && ownLayer && FORM_FOLLOWED_KEYS.has(key)) {
      const form = (value as unknown as Record<string, unknown>)[key];
      const sendOn = isSendEnabled(key as GenerationParameterSendKey);
      const saved = entry.enabled === sendOn && (entry.value ?? null) === (form ?? null);
      if (!saved) {
        const source = localizeUi(`generationParameters.source.${ownKeys ? "chat" : "connection"}`);
        // A sampler at 0 is left out of the request: it reads as off, not as "not sent" under an on switch
        // (QC panel 8, V-71).
        if (sendOn && offAtZero(key, form)) return localizeUi("generationParameters.effective.zeroOffLine", { source });
        const shown = !sendOn
          ? localizeUi("generationParameters.effective.notSent")
          : typeof form === "string" && (key === "verbosity" || key === "reasoningEffort")
            ? levelLabel(form)
            : describeValue(form);
        return localizeUi("generationParameters.effective.value", { value: shown, source });
      }
    }
    if (displayValue === undefined && entry.enabled && offAtZero(key, entry.value))
      return localizeUi("generationParameters.effective.zeroOffLine", {
        source: localizeUi(`generationParameters.source.${entry.source}`),
      });
    // Max output tokens below the field's value because the connection sets a lower one: say it
    // is capped, so "4096" in the field and "400" in use don't read as a contradiction (QC panel 8, V-71).
    const formValue = (value as unknown as Record<string, unknown>)[key];
    if (
      key === "maxTokens" &&
      displayValue === undefined &&
      entry.enabled &&
      entry.source === "connection" &&
      typeof entry.value === "number" &&
      typeof formValue === "number" &&
      entry.value < formValue
    )
      return localizeUi("generationParameters.effective.cappedByConnection", { value: entry.value });
    const shown =
      displayValue ??
      (!entry.enabled
        ? localizeUi("generationParameters.effective.notSent")
        : entry.value === null
          ? localizeUi("generationParameters.effective.providerDefault")
          : describeValue(entry.value));
    return localizeUi("generationParameters.effective.value", {
      value: shown,
      source: localizeUi(`generationParameters.source.${entry.source}`),
    });
  };
  const levelLabel = (level: string) => generationLevelLabel(level, localizeUi);
  // Levels read "Low", "High"; the saved and sent values stay as they are.
  const effectiveLevelHint = (key: "reasoningEffort" | "verbosity") => {
    const entry = effectiveParameters?.[key];
    return effectiveHint(key, entry?.enabled && typeof entry.value === "string" ? levelLabel(entry.value) : undefined);
  };
  const effectiveLine = (key: string, displayValue?: string) =>
    effectiveParameters?.[key] ? (
      <p className="mt-1 break-words text-[0.625rem] text-[var(--muted-foreground)]" data-effective-parameter={key}>
        {effectiveHint(key, displayValue)}
      </p>
    ) : null;
  const { data: ownDefinitions = [] } = useCustomGenerationParameters();
  // A server of your own (not a known online service) also gets the self-hosted samplers, each off until turned on.
  const managedDefinitions = definitionsForConnection(
    ownDefinitions,
    !!provider && takesSelfHostedParameters({ provider, baseUrl, treatAsLocalEndpoint }),
  );
  const context = {
    provider,
    model,
    baseUrl,
    capabilities: modelCapabilities ?? null,
    reasoningEffort: value.reasoningEffort,
  };
  const sent = provider === undefined ? null : relevantGenerationParameters(context);
  // A custom endpoint sends some settings the model behind it ignores (Gemini 3 sampling): those count as unsupported.
  const ignored = sent ? modelIgnoredGenerationParameters(context) : null;
  const relevant = sent && ignored ? new Set([...sent].filter((key) => !ignored.has(key))) : sent;
  // Settings this model never receives stay hidden, but the line below names them and can show them anyway.
  const [showUnused, setShowUnused] = useState(false);
  const unused = relevant
    ? UNUSED_PARAMETER_LABELS.filter(([key]) => !relevant.has(key) && (showTokenLimits || key !== "maxTokens"))
    : [];
  const isUnused = (key: GenerationParameterKey) => unused.some(([unusedKey]) => unusedKey === key);
  const show = (key: GenerationParameterKey) =>
    (showTokenLimits || key !== "maxTokens") &&
    (relevant
      ? relevant.has(key) || (showUnused && isUnused(key))
      : key !== "serviceTier" || showOpenRouterServiceTier);
  // A shown-anyway setting says it is not sent, in place of its effective value.
  const unusedNote = (key: GenerationParameterKey) =>
    showUnused && isUnused(key)
      ? localizeUi(
          ignored?.has(key) ? "generationParameters.unused.ignoredNote" : "generationParameters.unused.fieldNote",
        )
      : undefined;
  // One Min P control (#9816). With no Model picked the request can go to any connection, and every one that takes
  // custom parameters sends a custom min_p, so it stands in for the built-in field, which only two kinds of connection
  // send. Elsewhere the built-in field, where it shows, takes the custom one's place. Only the exact key overrides it.
  const customMinP = managedDefinitions.find((definition) => definition.requestKey === "min_p");
  const showMinP = show("minP") && !(customMinP && relevant && !provider);
  const managedControls = (
    showMinP ? managedDefinitions.filter((definition) => definition !== customMinP) : managedDefinitions
  ).filter((definition) => !isSelfHostedDefinition(definition));
  const selfHostedControls = managedDefinitions.filter(isSelfHostedDefinition);
  // Custom parameters are merged over the built-in field, so while a Model's custom min_p is on, the field edits it
  // and it stays on. A preset's custom values are never sent, so its field always edits its own Min P.
  const sentCustomMinP =
    showMinP && customMinP && provider && value.managedCustomParameters[customMinP.id]?.enabled ? customMinP : null;
  const effortChoices = reasoningEffortChoices({ ...context, selected: value.reasoningEffort });
  const verbosityOptions = verbosityChoices(context);
  const set = <K extends keyof EditableGenerationParameters>(key: K, nextValue: EditableGenerationParameters[K]) => {
    onChange({ ...value, [key]: nextValue });
  };
  const setSend = (key: GenerationParameterSendKey, enabled: boolean) => {
    onChange({
      ...value,
      enabledParameters: { ...enabledParametersFallback, ...(value.enabledParameters ?? {}), [key]: enabled },
    });
  };
  const isSendEnabled = (key: GenerationParameterSendKey) =>
    (value.enabledParameters ?? enabledParametersFallback)[key] !== false;
  // The line beside a field: why it is not sent, what is in use, or (switch off) nothing, so the field says "Not sent".
  const fieldHint = (key: GenerationParameterSendKey, sendOn = isSendEnabled(key)) =>
    unusedNote(key) ?? (sendOn ? effectiveHint(key) : undefined);
  const resetFor = (key: GenerationParameterSendKey) =>
    onResetKey && ownKeys?.has(key) ? () => onResetKey(key) : undefined;
  // A server you run yourself falls back to its own, often short, limit when no max_tokens is sent.
  const maxTokensOffNote =
    provider && takesSelfHostedParameters({ provider, baseUrl, treatAsLocalEndpoint })
      ? localizeUi("generationParameters.maxTokens.notSentLocal")
      : undefined;
  const showSamplingGrid = show("temperature") || show("maxTokens") || show("topP") || show("topK") || showMinP;
  const showPenaltyGrid = show("frequencyPenalty") || show("presencePenalty");
  const setManagedParameter = (
    definition: ManagedGenerationParameterDefinition,
    patch: Partial<{ enabled: boolean; value: number }>,
  ) => {
    const current = value.managedCustomParameters[definition.id] ?? {
      enabled: false,
      value: definition.initial ?? definition.min,
    };
    set("managedCustomParameters", {
      ...value.managedCustomParameters,
      [definition.id]: { ...current, ...patch },
    });
  };

  const managedControl = (definition: ManagedGenerationParameterDefinition) => {
    const stored = value.managedCustomParameters[definition.id];
    const builtIn = isSelfHostedDefinition(definition);
    return (
      <ParamInput
        key={definition.id}
        compact={compact}
        label={builtIn ? localizeUi(`generationParameters.selfHosted.${definition.requestKey}`) : definition.name}
        help={
          builtIn
            ? localizeUi("generationParameters.selfHosted.fieldHelp", { key: definition.requestKey })
            : definition.tooltip
        }
        value={stored?.value ?? definition.initial ?? definition.min}
        onChange={(nextValue) => setManagedParameter(definition, { value: nextValue })}
        sendEnabled={stored?.enabled === true}
        onSendChange={(enabled) => setManagedParameter(definition, { enabled })}
        // On, a sampler says what it sends like the fields above (DRY and XTC had no line, QC panel 5, p4-04).
        effective={
          effectiveParameters && stored?.enabled
            ? localizeUi("generationParameters.effective.value", {
                value: String(stored.value),
                source: localizeUi(`generationParameters.source.${ownKeys ? "chat" : "connection"}`),
              })
            : undefined
        }
        min={definition.min}
        max={definition.max}
        step={definition.step ?? Math.max(0.001, Math.min(1, (definition.max - definition.min) / 100))}
      />
    );
  };

  return (
    // A container: the sampler grids go to one column when the panel is narrow (a phone), so labels such as
    // "Max Output Tokens" and their "In use" lines read in full (QC panel p4-08). A wide editor (a full-bleed model
    // editor on ultrawide) gets more, shorter cells so a switch stays near its label (panel 4 #3).
    <div className="@container space-y-3">
      {(unused.length > 0 || modelNote) && (
        // Which model these are for, and a way to show the settings it ignores.
        <div className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]" data-unused-parameters="">
          {modelNote && <p>{modelNote}</p>}
          {unused.length > 0 && (
            <button
              type="button"
              className="font-medium text-[var(--primary)] underline-offset-2 hover:underline"
              aria-expanded={showUnused}
              onClick={() => setShowUnused((current) => !current)}
            >
              {localizeUi(showUnused ? "generationParameters.unused.hide" : "generationParameters.unused.show")}
            </button>
          )}
        </div>
      )}
      {showSamplingGrid && (
        <div className="grid grid-cols-1 gap-2 @[20rem]:grid-cols-2 @[64rem]:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
          {show("temperature") && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.ui.generationparametersfields.temperature")}
              help={localizeUi(
                "ui.ui.generationparametersfields.controlsRandomnessLowerValuesMakeOutputMoreFocusedAnd",
              )}
              value={value.temperature}
              onChange={(nextValue) => set("temperature", nextValue)}
              effective={fieldHint("temperature")}
              onReset={resetFor("temperature")}
              sendEnabled={isSendEnabled("temperature")}
              onSendChange={(enabled) => setSend("temperature", enabled)}
              min={0}
              max={2}
              step={0.05}
            />
          )}
          {show("maxTokens") && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.agents.agenteditor.maxOutputTokens")}
              help={localizeUi("ui.ui.generationparametersfields.theMaximumNumberOfTokensTheModelCanGenerate")}
              value={value.maxTokens}
              onChange={(nextValue) => set("maxTokens", nextValue)}
              effective={fieldHint("maxTokens")}
              onReset={resetFor("maxTokens")}
              offNote={maxTokensOffNote}
              sendEnabled={isSendEnabled("maxTokens")}
              onSendChange={(enabled) => setSend("maxTokens", enabled)}
              min={1}
              step={256}
            />
          )}
          {show("topP") && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.ui.generationparametersfields.topP")}
              help={localizeUi(
                "ui.ui.generationparametersfields.nucleusSamplingOnlyConsidersTokensWhoseCumulativeProbabilityReaches",
              )}
              value={value.topP}
              onChange={(nextValue) => set("topP", nextValue)}
              effective={fieldHint("topP")}
              onReset={resetFor("topP")}
              sendEnabled={isSendEnabled("topP")}
              onSendChange={(enabled) => setSend("topP", enabled)}
              min={0}
              max={1}
              step={0.05}
            />
          )}
          {show("topK") && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.ui.generationparametersfields.topK")}
              help={localizeUi("ui.ui.generationparametersfields.limitsTheModelToOnlyConsiderTheTopK")}
              value={value.topK}
              onChange={(nextValue) => set("topK", nextValue)}
              effective={fieldHint("topK")}
              onReset={resetFor("topK")}
              sendEnabled={isSendEnabled("topK")}
              onSendChange={(enabled) => setSend("topK", enabled)}
              min={0}
              max={500}
              step={1}
            />
          )}
          {/* 0 sends nothing, even with its switch on. */}
          {showMinP && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.ui.generationparametersfields.minP")}
              help={localizeUi("ui.ui.generationparametersfields.minPHelp")}
              value={
                sentCustomMinP
                  ? (value.managedCustomParameters[sentCustomMinP.id]?.value ?? sentCustomMinP.min)
                  : (value.minP ?? 0)
              }
              onChange={(nextValue) =>
                sentCustomMinP ? setManagedParameter(sentCustomMinP, { value: nextValue }) : set("minP", nextValue)
              }
              effective={fieldHint("minP", sentCustomMinP ? true : isSendEnabled("minP"))}
              onReset={sentCustomMinP ? undefined : resetFor("minP")}
              // The custom parameter's own switch; turned off, the field edits the built-in Min P, with its own switch.
              sendEnabled={sentCustomMinP ? true : isSendEnabled("minP")}
              onSendChange={(enabled) =>
                sentCustomMinP ? setManagedParameter(sentCustomMinP, { enabled }) : setSend("minP", enabled)
              }
              min={sentCustomMinP?.min ?? 0}
              max={sentCustomMinP?.max ?? 1}
              step={0.01}
            />
          )}
        </div>
      )}
      {showPenaltyGrid && (
        <div className="grid grid-cols-1 gap-2 @[20rem]:grid-cols-2 @[64rem]:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
          {show("frequencyPenalty") && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.ui.generationparametersfields.frequency")}
              help={localizeUi("ui.ui.generationparametersfields.penalizesTokensBasedOnHowOftenTheyVeAlready")}
              value={value.frequencyPenalty}
              onChange={(nextValue) => set("frequencyPenalty", nextValue)}
              effective={fieldHint("frequencyPenalty")}
              onReset={resetFor("frequencyPenalty")}
              sendEnabled={isSendEnabled("frequencyPenalty")}
              onSendChange={(enabled) => setSend("frequencyPenalty", enabled)}
              min={-2}
              max={2}
              step={0.05}
            />
          )}
          {show("presencePenalty") && (
            <ParamInput
              compact={compact}
              label={localizeUi("ui.ui.generationparametersfields.presence")}
              help={localizeUi("ui.ui.generationparametersfields.penalizesTokensThatHaveAppearedAtAllRegardlessOf")}
              value={value.presencePenalty}
              onChange={(nextValue) => set("presencePenalty", nextValue)}
              effective={fieldHint("presencePenalty")}
              onReset={resetFor("presencePenalty")}
              sendEnabled={isSendEnabled("presencePenalty")}
              onSendChange={(enabled) => setSend("presencePenalty", enabled)}
              min={-2}
              max={2}
              step={0.05}
            />
          )}
        </div>
      )}
      {show("customParameters") && managedControls.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 @[64rem]:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
          {managedControls.map(managedControl)}
        </div>
      )}
      {show("customParameters") && selfHostedControls.length > 0 && (
        <div data-self-hosted-parameters="">
          <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("generationParameters.selfHosted.label")}
            <HelpTooltip text={localizeUi("generationParameters.selfHosted.help")} size="0.625rem" />
          </span>
          {/* Which backend uses them was only in the docs (QC panel 2, p4-07). */}
          {isOllamaAddress(baseUrl) && (
            <p data-self-hosted-backend-note="" className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("generationParameters.selfHosted.ollamaNote")}
            </p>
          )}
          {/* Room for the switches' taller touch target, which otherwise reaches over the help button above. One
              column in a narrow panel (a phone, or Chat settings beside the chat), where two cut the names to
              "Repetition p…" twice (QC panel 2, p4-08). */}
          <div className="mt-3 grid grid-cols-1 gap-2 @[26rem]:grid-cols-2 @[64rem]:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]">
            {selfHostedControls.map(managedControl)}
          </div>
        </div>
      )}
      <div className="space-y-2">
        <div className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          <span className="inline-flex items-center gap-1">
            {localizeUi("settings.generation.postProcessing.label")}
            <HelpTooltip text={localizeUi("settings.generation.postProcessing.help")} size="0.625rem" />
          </span>
          <Select
            label={localizeUi("settings.generation.postProcessing.label")}
            className={cn("mari-chrome-field mt-1 w-full", compact && "mari-chrome-field--compact")}
            value={value.singleUserMessage ? "single" : value.strictRoleFormatting ? "apply" : "none"}
            onChange={(next) =>
              onChange({
                ...value,
                strictRoleFormatting: next === "apply",
                singleUserMessage: next === "single",
              })
            }
            options={[
              { value: "apply", label: localizeUi("settings.generation.postProcessing.apply") },
              { value: "none", label: localizeUi("settings.generation.postProcessing.none") },
              { value: "single", label: localizeUi("settings.generation.postProcessing.single") },
            ]}
          />
          {effectiveLine(
            effectiveParameters?.singleUserMessage?.value ? "singleUserMessage" : "strictRoleFormatting",
            localizeUi(
              effectiveParameters?.singleUserMessage?.value
                ? "settings.generation.postProcessing.single"
                : effectiveParameters?.strictRoleFormatting?.value
                  ? "settings.generation.postProcessing.apply"
                  : "settings.generation.postProcessing.none",
            ),
          )}
        </div>
        {show("assistantPrefill") && (
          <div>
            <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.ui.generationparametersfields.assistantPrefill")}
              <HelpTooltip
                text={localizeUi("ui.ui.generationparametersfields.optionalAssistantRoleTextAppendedAfterTheFinalUser")}
                size="0.625rem"
              />
            </span>
            <DraftMacroTextarea
              compact={compact}
              value={value.assistantPrefill ?? ""}
              onCommit={(nextValue) => set("assistantPrefill", nextValue)}
              rows={3}
              title={localizeUi("ui.ui.generationparametersfields.assistantPrefill")}
              className={PARAM_TEXTAREA_CLASS}
              placeholder={localizeUi("ui.ui.generationparametersfields.thinking", {
                value1: "<",
                value2: ">",
              }).trimStart()}
            />
            {effectiveLine("assistantPrefill")}
          </div>
        )}
        {show("assistantReasoningPrefill") && (
          <div>
            <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.ui.generationparametersfields.assistantReasoningPrefill")}
              <HelpTooltip
                text={localizeUi("ui.ui.generationparametersfields.optionalReasoningContentOnTheFinalAssistantMessage")}
                size="0.625rem"
              />
            </span>
            <DraftMacroTextarea
              compact={compact}
              value={value.assistantReasoningPrefill ?? ""}
              onCommit={(nextValue) => set("assistantReasoningPrefill", nextValue)}
              rows={3}
              title={localizeUi("ui.ui.generationparametersfields.assistantReasoningPrefill")}
              className={PARAM_TEXTAREA_CLASS}
              placeholder={localizeUi("generationParameters.assistantReasoningPrefill.placeholder")}
            />
            {effectiveLine("assistantReasoningPrefill")}
          </div>
        )}
        {show("customThinkingTags") && (
          <ThinkingTagsInput
            compact={compact}
            value={value.customThinkingTags}
            onChange={(nextValue) => set("customThinkingTags", nextValue)}
          />
        )}
        {show("customThinkingTags") && effectiveLine("customThinkingTags")}
        {show("customParameters") && (
          <StopSequencesInput
            value={value.stopSequences ?? []}
            onChange={(nextValue) => set("stopSequences", nextValue)}
          />
        )}
        {show("customParameters") && (
          <CustomParametersInput
            compact={compact}
            value={value.customParameters}
            onChange={(nextValue) => set("customParameters", nextValue)}
          />
        )}
        {show("customParameters") && effectiveLine("customParameters")}
        {showCustomHeaders && (
          <CustomParametersInput
            compact={compact}
            headers
            value={value.customHeaders ?? {}}
            onChange={(nextValue) => set("customHeaders", nextValue as Record<string, string>)}
          />
        )}
        {show("serviceTier") && (
          <div>
            <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("settings.generation.serviceTier.label")}
              <HelpTooltip text={localizeUi("settings.generation.serviceTier.help")} size="0.625rem" />
            </span>
            <div className="mt-1">
              <OvSeg
                label={localizeUi("settings.generation.serviceTier.label")}
                value={value.serviceTier ?? UNSET_CHOICE}
                onChange={(next) =>
                  set("serviceTier", next === UNSET_CHOICE ? null : (next as GenerationParameters["serviceTier"]))
                }
                options={SERVICE_TIERS.map((tier) => ({
                  value: tier ?? UNSET_CHOICE,
                  label: tier
                    ? tier.charAt(0).toUpperCase() + tier.slice(1)
                    : localizeUi("ui.noodle.noodlehome.default"),
                }))}
              />
            </div>
            {effectiveLine("serviceTier")}
          </div>
        )}
        {show("reasoningEffort") && (
          <div>
            <ParameterHeader
              label={localizeUi("ui.ui.generationparametersfields.reasoningEffort")}
              help={localizeUi(
                provider === "openai_chatgpt"
                  ? "generationParameters.reasoningEffort.codexHelp"
                  : "ui.ui.generationparametersfields.howMuchReasoningWorkTheProviderShouldSpendBefore",
              )}
              effective={
                isSendEnabled("reasoningEffort")
                  ? effectiveLevelHint("reasoningEffort")
                  : localizeUi("generationParameters.effective.notSentField")
              }
              onReset={resetFor("reasoningEffort")}
              sendEnabled={isSendEnabled("reasoningEffort")}
              onSendChange={(enabled) => setSend("reasoningEffort", enabled)}
            />
            <Select
              label={localizeUi("ui.ui.generationparametersfields.reasoningEffort")}
              // Not sent while its switch is off, so it reads as off (it can still be set first).
              className={cn(
                "mari-chrome-field mt-1 w-full rounded-md px-3 py-2 text-xs",
                !isSendEnabled("reasoningEffort") && "opacity-50",
              )}
              value={value.reasoningEffort ?? UNSET_CHOICE}
              onChange={(next) =>
                set("reasoningEffort", next === UNSET_CHOICE ? null : (next as GenerationParameters["reasoningEffort"]))
              }
              options={generationLevelOptions(
                effortChoices,
                localizeUi,
                (choice) =>
                  localizeUi(
                    choice.kind === "default"
                      ? "ui.noodle.noodlehome.default"
                      : "ui.ui.generationparametersfields.reasoningOff",
                  ),
                UNSET_CHOICE,
              )}
            />
          </div>
        )}
        {show("verbosity") && (
          <div>
            <ParameterHeader
              label={localizeUi("ui.ui.generationparametersfields.verbosity")}
              help={localizeUi("ui.ui.generationparametersfields.controlsHowLongAndDetailedResponsesShouldBeLow")}
              effective={
                isSendEnabled("verbosity")
                  ? effectiveLevelHint("verbosity")
                  : localizeUi("generationParameters.effective.notSentField")
              }
              onReset={resetFor("verbosity")}
              sendEnabled={isSendEnabled("verbosity")}
              onSendChange={(enabled) => setSend("verbosity", enabled)}
            />
            <Select
              label={localizeUi("ui.ui.generationparametersfields.verbosity")}
              // Not sent while its switch is off, so it reads as off (it can still be set first).
              className={cn(
                "mari-chrome-field mt-1 w-full rounded-md px-3 py-2 text-xs",
                !isSendEnabled("verbosity") && "opacity-50",
              )}
              value={value.verbosity ?? UNSET_CHOICE}
              onChange={(next) =>
                set("verbosity", next === UNSET_CHOICE ? null : (next as GenerationParameters["verbosity"]))
              }
              options={generationLevelOptions(
                verbosityOptions,
                localizeUi,
                () => localizeUi("ui.game.gamesurfacecomponent.none"),
                UNSET_CHOICE,
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function DraftMacroTextarea({
  value,
  onCommit,
  onFocus,
  onBlur,
  onExpandedClose,
  ...props
}: Omit<MacroTextareaProps, "value" | "onChange"> & {
  value: string;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const draftRef = useRef(draft);
  const valueRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  draftRef.current = draft;
  valueRef.current = value;
  onCommitRef.current = onCommit;

  useEffect(() => {
    if (!focused) setDraft(value);
  }, [focused, value]);

  const commit = () => {
    if (draftRef.current !== valueRef.current) onCommitRef.current(draftRef.current);
  };

  useEffect(
    () => () => {
      if (draftRef.current !== valueRef.current) onCommitRef.current(draftRef.current);
    },
    [],
  );

  return (
    <MacroTextarea
      {...props}
      value={draft}
      onChange={setDraft}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => {
        commit();
        setFocused(false);
        onBlur?.();
      }}
      onExpandedClose={() => {
        commit();
        onExpandedClose?.();
      }}
    />
  );
}

function ThinkingTagsInput({
  value,
  compact,
  onChange,
}: {
  value: ThinkingTagPair[];
  compact: boolean;
  onChange: (next: ThinkingTagPair[]) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const serialized = stringifyThinkingTags(value);
  const [draft, setDraft] = useState(serialized);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(serialized);
      setError(null);
    }
  }, [focused, serialized]);

  const commit = () => {
    const parsed = parseThinkingTagsDraft(draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onChange(parsed.value);
    setDraft(stringifyThinkingTags(parsed.value));
  };

  return (
    <div>
      <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
        {localizeUi("ui.ui.thinkingtagsinput.thinkingTags")}
        <HelpTooltip
          text={localizeUi("ui.ui.thinkingtagsinput.thinkingMarksTheHiddenReasoningSlotAndWillBe")}
          size="0.625rem"
        />
      </span>
      <MacroTextarea
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(nextValue) => {
          setDraft(nextValue);
          setError(null);
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onExpandedClose={commit}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
        rows={2}
        spellCheck={false}
        title={localizeUi("ui.ui.thinkingtagsinput.thinkingTags")}
        ariaLabel={localizeUi("ui.ui.thinkingtagsinput.thinkingTags")}
        compact={compact}
        className={PARAM_TEXTAREA_CLASS}
        placeholder={
          focused
            ? ""
            : localizeUi("ui.ui.thinkingtagsinput.thinkingValue1Thinking", { value1: THINKING_TAG_CONTENT_PLACEHOLDER })
        }
      />
      {error ? (
        <p className="mt-1 text-[0.5625rem] text-amber-500">{error}</p>
      ) : (
        <p className="mt-1 text-[0.5625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.ui.thinkingtagsinput.oneWrapperPerLine")} {THINKING_TAG_CONTENT_PLACEHOLDER}{" "}
          {localizeUi("ui.ui.thinkingtagsinput.willBeReplacedByAnyContentBetweenTheSpecified")}
        </p>
      )}
    </div>
  );
}

function stringifyThinkingTags(value: ThinkingTagPair[] | null | undefined): string {
  const normalized = normalizeThinkingTagPairs(value);
  return normalized.map((pair) => `${pair.open}${THINKING_TAG_CONTENT_PLACEHOLDER}${pair.close}`).join("\n");
}

function parseThinkingTagsDraft(draft: string): { ok: true; value: ThinkingTagPair[] } | { ok: false; error: string } {
  const lines = draft
    .split(/\r?\n/g)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return { ok: true, value: [] };

  const pairs: ThinkingTagPair[] = [];
  for (const line of lines) {
    const separatorIndex = line.indexOf(THINKING_TAG_CONTENT_PLACEHOLDER);
    if (separatorIndex < 0) {
      return {
        ok: false,
        error: translate("ui.ui.generationparameterseditor.thinkingTagsBetween", {
          marker: THINKING_TAG_CONTENT_PLACEHOLDER,
        }),
      };
    }
    if (line.indexOf(THINKING_TAG_CONTENT_PLACEHOLDER, separatorIndex + THINKING_TAG_CONTENT_PLACEHOLDER.length) >= 0) {
      return {
        ok: false,
        error: translate("ui.ui.generationparameterseditor.thinkingTagsOnce", {
          marker: THINKING_TAG_CONTENT_PLACEHOLDER,
        }),
      };
    }
    const open = line.slice(0, separatorIndex).trim();
    const close = line.slice(separatorIndex + THINKING_TAG_CONTENT_PLACEHOLDER.length).trim();
    if (!open || !close) {
      return {
        ok: false,
        error: translate("ui.ui.generationparameterseditor.thinkingTagsBoth", {
          marker: THINKING_TAG_CONTENT_PLACEHOLDER,
        }),
      };
    }
    pairs.push({ open, close });
  }

  return { ok: true, value: normalizeThinkingTagPairs(pairs) };
}

export function CustomParametersInput({
  value,
  onChange,
  headers = false,
  help,
  placeholder,
  compact = false,
}: {
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  headers?: boolean;
  help?: string;
  placeholder?: string;
  compact?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const serialized = stringifyCustomParameters(value);
  const [draft, setDraft] = useState(serialized);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const label = localizeUi(
    headers ? "settings.connection.customHeaders.label" : "ui.ui.customparametersinput.customParameters",
  );

  useEffect(() => {
    if (!focused && error === null) {
      setDraft(serialized);
    }
  }, [error, focused, serialized]);

  const commit = () => {
    const parsed = parseCustomParametersDraft(draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (headers && !customRequestHeadersSchema.safeParse(parsed.value).success) {
      setError(localizeUi("settings.connection.customHeaders.invalid"));
      return;
    }
    setError(null);
    onChange(parsed.value);
    setDraft(stringifyCustomParameters(parsed.value));
  };

  return (
    <div>
      <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
        {label}
        <HelpTooltip
          text={
            help ??
            localizeUi(
              headers
                ? "settings.connection.customHeaders.help"
                : "ui.ui.customparametersinput.optionalRawJsonObjectMergedIntoTheProviderRequest",
            )
          }
          size="0.625rem"
        />
      </span>
      <MacroTextarea
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(nextValue) => {
          setDraft(nextValue);
          setError(null);
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onExpandedClose={commit}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
        rows={5}
        spellCheck={false}
        ariaInvalid={Boolean(error)}
        title={label}
        ariaLabel={label}
        compact={compact}
        className={cn(PARAM_TEXTAREA_CLASS, "font-mono")}
        placeholder={
          focused
            ? ""
            : (placeholder ??
              localizeUi(
                headers
                  ? "settings.connection.customHeaders.example"
                  : "ui.ui.customparametersinput.reasoningEffortHigh",
              ))
        }
      />
      {error ? (
        <p className="mt-1 text-[0.5625rem] text-amber-500">{error}</p>
      ) : (
        <p className="mt-1 text-[0.5625rem] text-[var(--muted-foreground)]">
          {help ??
            localizeUi(
              headers
                ? "settings.connection.customHeaders.help"
                : "ui.ui.customparametersinput.acceptsStringsNumbersBooleansNullArraysAndNestedObjects",
            )}
        </p>
      )}
    </div>
  );
}

const isSelfHostedDefinition = (definition: ManagedGenerationParameterDefinition) =>
  definition.id.startsWith(SELF_HOSTED_PARAMETER_ID_PREFIX);

/** One stop string per line; "\n" stands for a line break, so "\nUser:" stops before a new "User:" line. */
export function parseStopSequencesDraft(draft: string): string[] {
  return draft
    .split("\n")
    .map((line) => line.replace(/\\n/g, "\n"))
    .filter((line) => line.trim().length > 0);
}

export function stringifyStopSequences(value: readonly string[]): string {
  return value.map((item) => item.replace(/\n/g, "\\n")).join("\n");
}

function StopSequencesInput({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const serialized = stringifyStopSequences(value);
  const [draft, setDraft] = useState(serialized);
  const [focused, setFocused] = useState(false);
  const label = localizeUi("generationParameters.stopSequences.label");
  useEffect(() => {
    if (!focused) setDraft(serialized);
  }, [focused, serialized]);
  const commit = () => {
    const next = parseStopSequencesDraft(draft);
    if (JSON.stringify(next) !== JSON.stringify(value)) onChange(next);
    setDraft(stringifyStopSequences(next));
  };
  return (
    <div data-stop-sequences="">
      <span className="inline-flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
        {label}
        <HelpTooltip text={localizeUi("generationParameters.stopSequences.help")} size="0.625rem" />
      </span>
      <MacroTextarea
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={setDraft}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onExpandedClose={commit}
        rows={2}
        spellCheck={false}
        title={label}
        ariaLabel={label}
        className={PARAM_TEXTAREA_CLASS}
        placeholder={focused ? "" : localizeUi("generationParameters.stopSequences.placeholder")}
      />
    </div>
  );
}

function stringifyCustomParameters(value: Record<string, unknown> | null | undefined): string {
  if (!value || Object.keys(value).length === 0) return "";
  return JSON.stringify(value, null, 2);
}

function ParamInput({
  label,
  value,
  onChange,
  sendEnabled,
  onSendChange,
  min,
  max,
  step,
  help,
  effective,
  offNote,
  onReset,
  compact,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  /** Left out for a setting with no send switch. */
  sendEnabled?: boolean;
  onSendChange?: (enabled: boolean) => void;
  min: number;
  max?: number;
  step: number;
  help?: string;
  effective?: string;
  /** One more muted line while the send switch is off (what happens instead). */
  offNote?: string;
  /** Chat settings: clears this chat's own value and switch for the setting. */
  onReset?: () => void;
  compact: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const noteId = useId();
  // Its switch off, the value is not sent: the field dims and its line says so in place of a number (QC panel 4, #4).
  const off = !!onSendChange && sendEnabled === false;
  const shownEffective = off ? (effective ?? localizeUi("generationParameters.effective.notSentField")) : effective;
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(String(value));
    setError(null);
  }, [value]);

  const commit = () => {
    const nextValue = parseGenerationParameterDraft(draft);
    if (nextValue !== null && nextValue >= min && (max === undefined || nextValue <= max)) {
      onChange(nextValue);
      setDraft(String(nextValue));
      setError(null);
      return;
    }
    setError(
      max === undefined
        ? translate("ui.ui.generationparameterseditor.valueAtLeast", { min: formatNumber(min) })
        : translate("ui.ui.generationparameterseditor.valueBetween", {
            min: formatNumber(min),
            max: formatNumber(max),
          }),
    );
    setDraft(String(value));
  };

  return (
    // The header takes the spare height, so a caption that wraps keeps this input in line with its neighbour's.
    <div className="flex flex-col">
      <div className="flex-1">
        <ParameterHeader
          label={label}
          help={help}
          effective={shownEffective}
          effectiveId={off ? noteId : undefined}
          sendEnabled={sendEnabled}
          onSendChange={onSendChange}
          onReset={onReset}
        />
      </div>
      <Input
        type="text"
        inputMode="decimal"
        aria-label={label}
        aria-describedby={off && shownEffective ? noteId : undefined}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(null);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
        min={min}
        {...(max === undefined ? {} : { max })}
        step={step}
        compact={compact}
        className={cn("mt-0.5 w-full", off && "opacity-50")}
      />
      {off && offNote && (
        <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]" data-parameter-off-note="">
          {offNote}
        </p>
      )}
      {error && <p className="mt-1 text-[0.5625rem] text-amber-500">{error}</p>}
    </div>
  );
}

function ParameterHeader({
  label,
  help,
  effective,
  effectiveId,
  sendEnabled,
  onSendChange,
  onReset,
}: {
  label: string;
  help?: string;
  effective?: string;
  effectiveId?: string;
  sendEnabled?: boolean;
  onSendChange?: (enabled: boolean) => void;
  onReset?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <>
      {/* min-h-5: the send switch's height, so a field without one (Min P) lines up with its neighbours. */}
      <div className="flex min-h-5 min-w-0 items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          {/* Wraps rather than cutting the name ("Temperatu…") when a wide editor makes its column narrow
              (QC panel 8, V-82). */}
          <span className="min-w-0 break-words">{label}</span>
          {help && <HelpTooltip text={help} size="0.625rem" />}
        </span>
        {onSendChange ? (
          <SettingsSwitch
            ariaLabel={localizeUi("ui.ui.generationparameterseditor.sendParameter", { label })}
            checked={sendEnabled !== false}
            onChange={onSendChange}
            labelPosition="start"
            className="!gap-0 !rounded-md !p-0 hover:!bg-transparent"
            title={
              sendEnabled
                ? localizeUi("ui.ui.parameterheader.thisParameterIsSentToTheModel")
                : localizeUi("ui.ui.parameterheader.thisParameterIsNotSentToTheModel")
            }
          />
        ) : null}
      </div>
      {(effective || onReset) && (
        // Wraps rather than cuts the source off ("from conne…"); ParamInput keeps the inputs in line (QC panel 6 p4-05).
        <div className="mt-1 flex min-w-0 items-start gap-2 text-[0.625rem] text-[var(--muted-foreground)]">
          {effective && (
            <p id={effectiveId} className="min-w-0 break-words" data-effective-parameter={label}>
              {effective}
            </p>
          )}
          {onReset && (
            <button
              type="button"
              className="shrink-0 font-medium text-[var(--primary)] underline-offset-2 hover:underline"
              aria-label={localizeUi("generationParameters.reset.label", { setting: label })}
              data-parameter-reset=""
              onClick={onReset}
            >
              {localizeUi("generationParameters.reset.button")}
            </button>
          )}
        </div>
      )}
    </>
  );
}

/** Ollama's own address (port 11434, or a host named for it): its OpenAI endpoint ignores the extra samplers. */
function isOllamaAddress(baseUrl: string | null | undefined): boolean {
  try {
    const url = new URL(baseUrl ?? "");
    return url.port === "11434" || /(^|\.)ollama(\.|$)/i.test(url.hostname);
  } catch {
    return false;
  }
}
