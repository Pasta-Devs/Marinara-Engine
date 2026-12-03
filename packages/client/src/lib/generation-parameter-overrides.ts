import {
  GENERATION_PARAMETER_SEND_KEYS,
  type GenerationParameterSendKey,
  type GenerationParameterSendMap,
} from "@marinara-engine/shared";

/** What the parameter preview returns per setting: its value, where it comes from, and whether it is sent. */
export type EffectiveParameterEntry = { value: unknown; source: string; enabled: boolean };

const REASONING_LEVELS = new Set(["low", "medium", "high", "xhigh", "maximum"]);
const VERBOSITY_LEVELS = new Set(["low", "medium", "high"]);
const NUMBER_KEYS = new Set<GenerationParameterSendKey>([
  "temperature",
  "maxTokens",
  "topP",
  "topK",
  "minP",
  "frequencyPenalty",
  "presencePenalty",
]);

/**
 * "Use custom defaults" turned on for a Model with none saved: each setting starts as it is sent now, its switch on
 * at its current value, or off when it is not sent. Turning the switch on changes nothing on the wire (QC panel 4, #4).
 * Without the preview, Temperature 1 and Max output 4096 (the built-in values) stay on and the rest start off.
 */
export function seedConnectionDefaults<
  T extends { enabledParameters?: GenerationParameterSendMap } & Partial<Record<GenerationParameterSendKey, unknown>>,
>(current: T, effective: Record<string, EffectiveParameterEntry> | null | undefined): T {
  const next: Record<string, unknown> = { ...current };
  const enabled: GenerationParameterSendMap = {};
  for (const key of GENERATION_PARAMETER_SEND_KEYS) {
    const entry = effective?.[key];
    if (!effective) {
      enabled[key] = key === "temperature" || key === "maxTokens";
      if (key === "temperature") next.temperature = 1;
      if (key === "maxTokens") next.maxTokens = 4096;
      continue;
    }
    enabled[key] = entry?.enabled === true;
    if (!entry?.enabled) continue;
    const value = entry.value;
    if (NUMBER_KEYS.has(key) && typeof value === "number" && Number.isFinite(value)) next[key] = value;
    if (key === "reasoningEffort") {
      // "none" (or nothing) is the level's Off/Default choice, which the field stores as null.
      if (value === null || value === "none") next[key] = null;
      else if (typeof value === "string" && REASONING_LEVELS.has(value)) next[key] = value;
    }
    if (key === "verbosity" && typeof value === "string" && VERBOSITY_LEVELS.has(value)) next[key] = value;
  }
  next.enabledParameters = enabled;
  return next as T;
}

/** The settings a chat sets itself: a value of its own or its own send switch. */
export function chatOwnParameterKeys(chatParameters: Record<string, unknown> | null | undefined): Set<string> {
  const own = new Set<string>();
  if (!chatParameters) return own;
  const send = chatParameters.enabledParameters;
  const sendMap = send && typeof send === "object" && !Array.isArray(send) ? (send as Record<string, unknown>) : {};
  for (const key of GENERATION_PARAMETER_SEND_KEYS) {
    const hasValue = chatParameters[key] !== undefined;
    if (hasValue || typeof sendMap[key] === "boolean") own.add(key);
  }
  return own;
}

/** The chat's parameters without its own value and send switch for one setting, so it follows the Model again. */
export function withoutChatParameter(
  chatParameters: Record<string, unknown>,
  key: GenerationParameterSendKey,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...chatParameters };
  delete next[key];
  const send = next.enabledParameters;
  if (send && typeof send === "object" && !Array.isArray(send)) {
    const rest = { ...(send as Record<string, unknown>) };
    delete rest[key];
    if (Object.keys(rest).length > 0) next.enabledParameters = rest;
    else delete next.enabledParameters;
  }
  return next;
}
