import {
  managedGenerationParameterDefinitionSchema,
  MAX_MANAGED_GENERATION_PARAMETER_DEFINITIONS,
} from "../schemas/app-settings.schema.js";
import type { ManagedGenerationParameterDefinition, ManagedGenerationParameterValueMap } from "../types/prompt.js";
import { PROVIDERS } from "../constants/providers.js";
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
 * the OpenAI ones. They show only for a server of your own (on this computer, your network or the internet), never
 * for a known online service, and each is off (not sent) until it is turned on. The English names are the fallback; the editor shows localized ones.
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
 * Online services that speak the OpenAI API but are not a server of your own: the built-in providers' addresses, the
 * hosted services offered when adding a connection (LinkAPI, AI Horde, BeaverNet), and other common ones people enter
 * as a custom address. A name matches itself and its subdomains.
 * ponytail: a hand list; a hosted service missing here shows the samplers (each off until turned on), which is harmless.
 */
const HOSTED_API_HOSTS: readonly string[] = [
  ...Object.values(PROVIDERS).flatMap((definition) => {
    try {
      return definition.defaultBaseUrl ? [new URL(definition.defaultBaseUrl).hostname.toLowerCase()] : [];
    } catch {
      return [];
    }
  }),
  "openai.com",
  "openai.azure.com",
  "googleapis.com",
  "linkapi.ai",
  "aihorde.net",
  "beaverai.org",
  "together.xyz",
  "together.ai",
  "groq.com",
  "fireworks.ai",
  "chutes.ai",
  "novita.ai",
  "moonshot.ai",
  "moonshot.cn",
  "bigmodel.cn",
  "siliconflow.cn",
  "siliconflow.com",
  "aliyuncs.com",
  "perplexity.ai",
  "cerebras.ai",
  "hyperbolic.xyz",
  "nvidia.com",
  "github.ai",
  "azure.com",
  "deepinfra.com",
  "featherless.ai",
  "infermatic.ai",
  "sambanova.ai",
  "minimax.io",
  "minimaxi.com",
  "volces.com",
  "electronhub.ai",
  "electronhub.top",
  "pollinations.ai",
  "kluster.ai",
  "nebius.com",
  "studio.nebius.ai",
  "lambda.ai",
  "lambdalabs.com",
  "requesty.ai",
  "huggingface.co",
];

/** Whether an address belongs to one of the online services above. */
function isHostedApiAddress(address: string | null | undefined): boolean {
  const trimmed = address?.trim();
  if (!trimmed) return false;
  let host: string;
  try {
    host = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`).hostname.toLowerCase().replace(/\.$/u, "");
  } catch {
    return false;
  }
  return HOSTED_API_HOSTS.some((hosted) => host === hosted || host.endsWith(`.${hosted}`));
}

/**
 * Whether a connection gets the self-hosted samplers: a custom or OpenAI-compatible connection pointed at a server of
 * your own, on this computer, your network or the internet (a rented GPU, a tunnel), or marked "Treat as local/custom
 * endpoint". A known online service does not: its long list of samplers it mostly ignores hid the settings that
 * matter (Dec 5). OpenAI with no address of its own is OpenAI's service.
 */
export function takesSelfHostedParameters(connection: {
  provider?: string | null;
  baseUrl?: string | null;
  treatAsLocalEndpoint?: unknown;
}): boolean {
  if (connection.provider !== "custom" && connection.provider !== "openai") return false;
  if (connection.treatAsLocalEndpoint === true || connection.treatAsLocalEndpoint === "true") return true;
  if (!connection.baseUrl?.trim()) return false;
  return isLocalServerAddress(connection.baseUrl) || !isHostedApiAddress(connection.baseUrl);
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
