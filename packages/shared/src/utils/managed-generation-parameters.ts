import {
  managedGenerationParameterDefinitionSchema,
  MAX_MANAGED_GENERATION_PARAMETER_DEFINITIONS,
} from "../schemas/app-settings.schema.js";
import type { ManagedGenerationParameterDefinition, ManagedGenerationParameterValueMap } from "../types/prompt.js";
import { isLocalServerAddress } from "./local-server-address.js";

const RESERVED_REQUEST_KEYS = new Set(
  [
    "frequency_penalty",
    "max_tokens",
    "messages",
    "model",
    "__proto__",
    "constructor",
    "presence_penalty",
    "prototype",
    "reasoning_effort",
    "service_tier",
    "stop",
    "stream",
    "temperature",
    "tool_choice",
    "tools",
    "top_k",
    "top_p",
    "verbosity",
  ].map((key) => key.toLowerCase()),
);

export function isReservedManagedGenerationParameterKey(requestKey: string): boolean {
  return RESERVED_REQUEST_KEYS.has(requestKey.trim().toLowerCase());
}

export function parseManagedGenerationParameterDefinitions(raw: unknown): ManagedGenerationParameterDefinition[] {
  let parsed = raw;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];

  const definitions: ManagedGenerationParameterDefinition[] = [];
  const usedIds = new Set<string>();
  const usedKeys = new Set<string>();
  for (const candidate of parsed.slice(0, MAX_MANAGED_GENERATION_PARAMETER_DEFINITIONS)) {
    const result = managedGenerationParameterDefinitionSchema.safeParse(candidate);
    if (!result.success) continue;
    const definition = result.data;
    const normalizedKey = definition.requestKey.toLowerCase();
    if (
      definition.min > definition.max ||
      usedIds.has(definition.id) ||
      usedKeys.has(normalizedKey) ||
      isReservedManagedGenerationParameterKey(definition.requestKey)
    ) {
      continue;
    }
    usedIds.add(definition.id);
    usedKeys.add(normalizedKey);
    definitions.push({
      ...definition,
      ...(definition.tooltip ? { tooltip: definition.tooltip } : {}),
    });
  }
  return definitions;
}

function clampManagedValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Resolve connection/chat managed values into provider request parameters.
 * Later value maps take precedence, so an explicit chat disable overrides an
 * enabled connection default. Definitions are the authority: deleted or
 * invalid definitions can never leak stale stored values into a request.
 */
export function resolveManagedGenerationParameters(
  definitions: ManagedGenerationParameterDefinition[],
  ...valueMaps: Array<ManagedGenerationParameterValueMap | null | undefined>
): Record<string, number> {
  const resolved: Record<string, number> = {};
  for (const definition of definitions) {
    let selected: { enabled: boolean; value: number } | undefined;
    for (const valueMap of valueMaps) {
      if (valueMap && Object.prototype.hasOwnProperty.call(valueMap, definition.id)) {
        selected = valueMap[definition.id];
      }
    }
    if (!selected?.enabled || !Number.isFinite(selected.value)) continue;
    resolved[definition.requestKey] = clampManagedValue(selected.value, definition.min, definition.max);
  }
  return resolved;
}

/** Id prefix of the built-in definitions below; a user's own definition never has it. */
export const SELF_HOSTED_PARAMETER_ID_PREFIX = "builtin:";

const selfHosted = (
  requestKey: string,
  name: string,
  min: number,
  max: number,
  step: number,
  initial: number,
): ManagedGenerationParameterDefinition => ({
  id: `${SELF_HOSTED_PARAMETER_ID_PREFIX}${requestKey}`,
  name,
  requestKey,
  min,
  max,
  step,
  initial,
});

/**
 * Samplers that servers you run yourself (llama.cpp, KoboldCpp, TabbyAPI, text-generation-webui, vLLM) take beside
 * the OpenAI ones. They show only for a server on this computer or network (or one marked "Treat as local/custom
 * endpoint"), never for a hosted service, and each is off
 * (not sent) until it is turned on. The English names are the fallback; the editor shows localized ones.
 */
export const SELF_HOSTED_PARAMETER_DEFINITIONS: readonly ManagedGenerationParameterDefinition[] = [
  selfHosted("repetition_penalty", "Repetition penalty", 1, 2, 0.01, 1.05),
  selfHosted("repetition_penalty_range", "Repetition penalty range", 0, 32768, 64, 1024),
  selfHosted("dry_multiplier", "DRY multiplier", 0, 5, 0.05, 0.8),
  selfHosted("dry_base", "DRY base", 1, 4, 0.05, 1.75),
  selfHosted("dry_allowed_length", "DRY allowed length", 1, 20, 1, 2),
  selfHosted("xtc_threshold", "XTC threshold", 0, 0.5, 0.01, 0.1),
  selfHosted("xtc_probability", "XTC probability", 0, 1, 0.05, 0.5),
  selfHosted("typical_p", "Typical P", 0, 1, 0.01, 1),
  selfHosted("mirostat", "Mirostat mode", 0, 2, 1, 2),
  selfHosted("mirostat_tau", "Mirostat tau", 0, 10, 0.1, 5),
  selfHosted("mirostat_eta", "Mirostat eta", 0, 1, 0.01, 0.1),
  selfHosted("smoothing_factor", "Smoothing factor", 0, 10, 0.05, 0.3),
];

/**
 * Whether a connection gets the self-hosted samplers: a custom or OpenAI-compatible connection pointed at a server on
 * this computer or network, or marked "Treat as local/custom endpoint" (a server of your own somewhere else). A hosted
 * custom endpoint does not: its long list of samplers it mostly ignores hid the settings that matter (Dec 5).
 */
export function takesSelfHostedParameters(connection: {
  provider?: string | null;
  baseUrl?: string | null;
  treatAsLocalEndpoint?: unknown;
}): boolean {
  return (
    (connection.provider === "custom" || connection.provider === "openai") &&
    (isLocalServerAddress(connection.baseUrl) ||
      connection.treatAsLocalEndpoint === true ||
      connection.treatAsLocalEndpoint === "true")
  );
}

/**
 * The definitions a connection's request uses: the user's own, then the self-hosted samplers where they apply. A
 * user's definition with the same request key wins, so nothing is sent twice.
 */
export function definitionsForConnection(
  definitions: readonly ManagedGenerationParameterDefinition[],
  selfHostedApplies: boolean,
): ManagedGenerationParameterDefinition[] {
  if (!selfHostedApplies) return [...definitions];
  const ownKeys = new Set(definitions.map((definition) => definition.requestKey.toLowerCase()));
  return [
    ...definitions,
    ...SELF_HOSTED_PARAMETER_DEFINITIONS.filter((definition) => !ownKeys.has(definition.requestKey.toLowerCase())),
  ];
}
