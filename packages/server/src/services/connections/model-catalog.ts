// Model catalogs: the provider model list parse, per-model metadata and the background refresh
// A chat Connection keeps one catalog per row provider (`connection_accounts.model_catalogs`, or a standalone
// Model's own `saved_models`). The parse reads only fields the existing list fetch already receives. The refresh
// keeps the catalogs warm so the picker answers from cache; it never runs in regressions (only `index.ts` starts it)
// and `MODEL_CATALOG_REFRESH=false` switches it off.
import {
  isLocalAuthProvider,
  REASONING_LIST_PROVIDERS,
  type AcceptedReasoning,
  type GenerationParameterKey,
  type ModelCatalogPricing,
  type ModelParameterCapabilities,
  recordOrNull,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { apiConnections, connectionAccounts } from "../../db/schema/index.js";
import { logger } from "../../lib/logger.js";
import { isLocalInferenceBaseUrl } from "../../middleware/ip-allowlist.js";
import {
  accountBlocksRows,
  credentialEndpoint,
  requestEndpoint,
  type ConnectionAccountRow,
  type ConnectionRow,
} from "../storage/connection-accounts.storage.js";
import { isProviderRefused } from "./provider-permission.js";
import { catalogOf, connectionSavesModelList } from "../storage/connections.storage.js";
import { isModelCatalogRefreshDisabled } from "../../config/runtime-config.js";
import { readNanoGptModelSubscriptionMetadata } from "../nanogpt/subscription-usage.js";

// Metadata parse

export interface CatalogModelMetadata {
  pricing?: ModelCatalogPricing;
  inputModalities?: string[];
  outputModalities?: string[];
  free?: true;
  deprecated?: true;
  retiresAt?: string;
}

function price(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  // OpenRouter marks variable-price routers with -1: that is "unknown", not a price.
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function strings(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list = value.filter((entry): entry is string => typeof entry === "string" && !!entry.trim());
  return list.length ? list : undefined;
}

function date(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() && Number.isFinite(Date.parse(value)) ? value.trim() : undefined;
}

/**
 * Prices in USD per million tokens. OpenRouter sends USD per token as strings (cache prices as
 * `input_cache_read`/`input_cache_write`); NanoGPT sends USD per million (`unit`, `currency`); Together sends
 * `input`/`output` per million. A non-USD price is left out rather than shown wrong.
 */
function readPricing(provider: string, model: Record<string, unknown>): ModelCatalogPricing | undefined {
  const pricing = recordOrNull(model.pricing);
  if (!pricing) return undefined;
  if (typeof pricing.currency === "string" && pricing.currency.trim().toUpperCase() !== "USD") return undefined;
  const unit = typeof pricing.unit === "string" ? pricing.unit : "";
  const together = pricing.prompt === undefined && pricing.input !== undefined;
  const perMillion = together || /million|mtok|\b1m\b/i.test(unit) || (!/token/i.test(unit) && provider === "nanogpt");
  const scale = (value: number | undefined) =>
    value === undefined ? undefined : perMillion ? value : Math.round(value * 1e6 * 1e6) / 1e6;
  const prompt = scale(price(together ? pricing.input : pricing.prompt));
  const completion = scale(price(together ? pricing.output : pricing.completion));
  if (prompt === undefined && completion === undefined) return undefined;
  const cacheRead = scale(price(pricing.input_cache_read));
  const cacheWrite = scale(price(pricing.input_cache_write));
  return {
    ...(prompt !== undefined ? { prompt } : {}),
    ...(completion !== undefined ? { completion } : {}),
    ...(cacheRead !== undefined ? { cacheRead } : {}),
    ...(cacheWrite !== undefined ? { cacheWrite } : {}),
  };
}

/** Pricing, modalities, the free flag and deprecation, from whichever of these fields the provider sends. */
export function readCatalogModelMetadata(provider: string, model: Record<string, unknown>): CatalogModelMetadata {
  const id = typeof model.id === "string" ? model.id : "";
  const pricing = readPricing(provider, model);
  const architecture = recordOrNull(model.architecture);
  const capabilities = recordOrNull(model.capabilities);
  const inputModalities =
    strings(architecture?.input_modalities) ??
    strings(model.input_modalities) ??
    // NanoGPT's detailed list says vision in `capabilities` instead.
    (capabilities?.vision === true ? ["text", "image"] : undefined);
  const outputModalities =
    strings(architecture?.output_modalities) ??
    strings(model.output_modalities) ??
    // Mistral marks its voice models in `capabilities` instead.
    (capabilities?.audio_speech === true ? ["speech"] : undefined);
  const free =
    /:free$/i.test(id) || (!!pricing && pricing.prompt === 0 && (pricing.completion ?? 0) === 0) ? true : undefined;

  // Anthropic `lifecycle`, Mistral `deprecation`, OpenRouter `expiration_date`, Venice `model_spec.deprecation`.
  const lifecycle = recordOrNull(model.lifecycle);
  const status = String((typeof model.lifecycle === "string" ? model.lifecycle : lifecycle?.status) ?? "");
  const veniceDeprecation = recordOrNull(recordOrNull(model.model_spec)?.deprecation);
  const retiresAt =
    date(lifecycle?.retires_at) ??
    date(model.retires_at) ??
    date(model.expiration_date) ??
    date(model.deprecation) ??
    date(recordOrNull(model.deprecation)?.date) ??
    date(veniceDeprecation?.date);
  const deprecated =
    !!retiresAt ||
    /^(deprecated|retired)$/i.test(status) ||
    !!date(lifecycle?.deprecated_at ?? model.deprecated_at) ||
    model.deprecated === true ||
    !!veniceDeprecation;

  return {
    ...(pricing ? { pricing } : {}),
    ...(inputModalities ? { inputModalities } : {}),
    ...(outputModalities ? { outputModalities } : {}),
    ...(free ? { free } : {}),
    ...(deprecated ? { deprecated: true as const } : {}),
    ...(retiresAt ? { retiresAt } : {}),
  };
}

// Normalize models response from different providers
interface RemoteModel extends CatalogModelMetadata {
  id: string;
  name: string;
  context?: number;
  maxOutput?: number;
  capabilities?: ModelParameterCapabilities;
  /** Aggregator subscription metadata (NanoGPT `detailed=true`). */
  subscriptionIncluded?: boolean;
  /** How many input tokens this model consumes per token of quota. */
  inputTokenMultiplier?: number;
  /** AI Horde: how many volunteers run the model now, and the work waiting for them. */
  workers?: number;
  queued?: number;
}

type EffortLevels = NonNullable<AcceptedReasoning["effortLevels"]>;

/** The services' names of the effort levels, lightest first. */
const EFFORT_BY_SERVICE_NAME = new Map<unknown, EffortLevels[number]>([
  ["minimal", "minimal"],
  ["low", "low"],
  ["medium", "medium"],
  ["high", "high"],
  ["xhigh", "xhigh"],
  ["max", "maximum"],
]);

/**
 * Which Reasoning Effort settings a service's model list reports for a model. Undefined when it reports nothing, so the
 * built-in rules stay in charge.
 * - OpenRouter: `reasoning.supported_efforts` (null: every level; left out: no level to choose) and `mandatory` (true:
 *   the thinking cannot be turned off). https://openrouter.ai/docs/guides/best-practices/reasoning-tokens
 * - NanoGPT: `reasoning.supported_efforts` and `toggleable`. A switch without levels takes any level as "on".
 *   https://docs.nano-gpt.com/api-reference/endpoint/chat-completion
 * - Mistral: `reasoning_efforts` (null: unknown; empty: it thinks without taking a level). https://docs.mistral.ai/api
 */
export function readListedReasoning(provider: string, model: Record<string, unknown>): AcceptedReasoning | undefined {
  if (!REASONING_LIST_PROVIDERS.has(provider)) return undefined;
  const reasoning = recordOrNull(model.reasoning);
  const listed = provider === "mistral" ? model.reasoning_efforts : reasoning?.supported_efforts;
  const names: unknown[] | undefined = Array.isArray(listed)
    ? listed
    : provider === "openrouter" && listed === null
      ? [...EFFORT_BY_SERVICE_NAME.keys()]
      : undefined;
  // NanoGPT leaves `toggleable` out for some models that can stop thinking, so there a list without "none" settles
  // nothing about Off.
  const canStop =
    provider === "openrouter"
      ? typeof reasoning?.mandatory === "boolean"
        ? !reasoning.mandatory
        : undefined
      : provider === "nanogpt"
        ? reasoning?.toggleable
        : names && false;
  const effortOff = names?.includes("none") ? true : typeof canStop === "boolean" ? canStop : undefined;
  // Lightest first whatever the service's order: the panel shows them so, and a tie between two levels goes upwards.
  const effortLevels: EffortLevels | undefined = names
    ? [...EFFORT_BY_SERVICE_NAME].flatMap(([name, level]) => (names.includes(name) ? level : []))
    : effortOff === false
      ? []
      : effortOff && provider === "nanogpt"
        ? ["high"]
        : undefined;
  if (!effortLevels && effortOff === undefined) return undefined;
  return { ...(effortLevels ? { effortLevels } : {}), ...(effortOff === undefined ? {} : { effortOff }) };
}

/** OpenRouter names each model's accepted request fields; map the ones the parameter panel controls. */
const OPENROUTER_PARAMETER_FIELDS: Record<string, GenerationParameterKey> = {
  temperature: "temperature",
  top_p: "topP",
  top_k: "topK",
  frequency_penalty: "frequencyPenalty",
  presence_penalty: "presencePenalty",
  max_tokens: "maxTokens",
  max_completion_tokens: "maxTokens",
  reasoning: "reasoningEffort",
  reasoning_effort: "reasoningEffort",
  verbosity: "verbosity",
};

export function readOpenRouterModelCapabilities(
  model: Record<string, unknown>,
): ModelParameterCapabilities | undefined {
  const fields = Array.isArray(model.supported_parameters) ? model.supported_parameters : [];
  const keys = new Set<GenerationParameterKey>();
  for (const field of fields) {
    const key = typeof field === "string" ? OPENROUTER_PARAMETER_FIELDS[field] : undefined;
    if (key) keys.add(key);
  }
  // An empty or missing list says nothing; it must not hide every control.
  // `logprobs` is no generation setting, so it is read from the same list on its own.
  const logprobs = fields.includes("logprobs");
  return keys.size > 0 || logprobs ? { supportedParameters: [...keys], ...(logprobs ? { logprobs } : {}) } : undefined;
}

/**
 * Read NanoGPT's `subscription` block from a detailed model record.
 * See `readNanoGptModelSubscriptionMetadata` for the parsing rules.
 */
function readSubscriptionMetadata(
  model: Record<string, unknown>,
): Pick<RemoteModel, "subscriptionIncluded" | "inputTokenMultiplier"> {
  return readNanoGptModelSubscriptionMetadata(model);
}

function readPositiveInteger(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

function readOpenAICompatibleModelLimits(model: Record<string, unknown>): Pick<RemoteModel, "context" | "maxOutput"> {
  const topProvider = recordOrNull(model.top_provider);
  const context =
    readPositiveInteger(model.context_length) ??
    readPositiveInteger(model.context_window) ??
    readPositiveInteger(model.contextWindow) ??
    readPositiveInteger(model.max_input_tokens) ??
    readPositiveInteger(model.input_token_limit) ??
    readPositiveInteger(model.inputTokenLimit) ??
    readPositiveInteger(topProvider?.context_length) ??
    // Mistral's /models
    readPositiveInteger(model.max_context_length);
  const maxOutput =
    readPositiveInteger(topProvider?.max_completion_tokens) ??
    readPositiveInteger(model.max_completion_tokens) ??
    readPositiveInteger(model.max_output_tokens) ??
    readPositiveInteger(model.max_tokens) ??
    readPositiveInteger(model.maxOutputTokens) ??
    readPositiveInteger(model.output_token_limit) ??
    readPositiveInteger(model.outputTokenLimit);

  return {
    ...(context ? { context } : {}),
    ...(maxOutput ? { maxOutput } : {}),
  };
}

/** AI Horde's `x_horde`: the volunteers behind a model and their queue. A new account starts on a model by these. */
function readVolunteers(model: Record<string, unknown>): Pick<RemoteModel, "workers" | "queued"> {
  const horde = recordOrNull(model.x_horde);
  const workers = readPositiveInteger(horde?.workers);
  return workers ? { workers, queued: readPositiveInteger(horde?.queued) ?? 0 } : {};
}

/**
 * Some AI Horde volunteers offer a model under its name with a blank before it, which AI Horde takes for another model.
 * Marinara sends every ID without blanks around it, so a request never reaches them.
 */
const isOutOfReach = (model: Record<string, unknown>) =>
  !!model.x_horde && typeof model.id === "string" && model.id !== model.id.trim();

/**
 * Models none of the app's jobs can use, so no list offers them. Lyria only makes music, yet the chat API serves it, and
 * Morph Prism answers one fixed question (https://openrouter.ai/docs/guides/community/multimodal-decisions).
 */
const UNUSABLE_MODEL = /(?:^|\/)lyria-|^morph\/prism$/i;

export function normalizeModelsResponse(provider: string, json: Record<string, unknown>): RemoteModel[] {
  switch (provider) {
    case "google": {
      // Google returns { models: [{ name: "models/gemini-...", displayName: "..." }] }
      const models = (json.models ?? []) as Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
        inputTokenLimit?: number;
        outputTokenLimit?: number;
      }>;
      // Gemini's own decision models (`createDecision`) are kept as decision models: output `decisions`, like
      // NanoGPT's and OpenRouter's, so the Decision picker lists them and chat lists skip them.
      const isDecision = (m: { supportedGenerationMethods?: string[] }) =>
        !!m.supportedGenerationMethods?.includes("createDecision");
      return models
        .filter(
          // Keep chat-capable models. Some catalog entries only advertise the
          // streaming method, and a missing field should not hide a model.
          (m) =>
            !m.supportedGenerationMethods ||
            isDecision(m) ||
            m.supportedGenerationMethods.includes("generateContent") ||
            m.supportedGenerationMethods.includes("streamGenerateContent"),
        )
        .map((m) => ({
          id: (m.name ?? "").replace(/^models\//, ""),
          name: m.displayName ?? (m.name ?? "").replace(/^models\//, ""),
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
          ...(isDecision(m) ? { outputModalities: ["decisions"] } : {}),
        }))
        .filter((m) => m.id && !UNUSABLE_MODEL.test(m.id));
    }

    case "google_vertex": {
      // Vertex AI returns { publisherModels: [{ name: "publishers/google/models/gemini-...", ... }] }
      const models = (json.publisherModels ?? []) as Array<{
        name?: string;
        displayName?: string;
        supportedActions?: { viewRestApi?: unknown };
        inputTokenLimit?: number;
        outputTokenLimit?: number;
      }>;
      return models
        .filter((m) => m.name?.includes("/models/"))
        .map((m) => ({
          id: (m.name ?? "").replace(/^.*\/models\//, ""),
          name: m.displayName ?? (m.name ?? "").replace(/^.*\/models\//, ""),
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
        }))
        .filter((m) => m.id && !UNUSABLE_MODEL.test(m.id));
    }

    case "anthropic": {
      // Anthropic returns { data: [{ id: "claude-...", display_name: "..." }] }
      const data = (json.data ?? []) as Array<{
        id?: string;
        display_name?: string;
        type?: string;
        context_window?: number;
        max_output_tokens?: number;
      }>;
      return data
        .filter((m) => m.type === "model" || m.id)
        .map((m) => ({
          id: m.id ?? "",
          name: m.display_name ?? m.id ?? "",
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
          ...readCatalogModelMetadata(provider, m as Record<string, unknown>),
        }))
        .filter((m) => m.id);
    }

    case "cohere": {
      // Cohere native v2 returns { models: [{ name: "command-r-plus", ... }] }.
      // The OpenAI compatibility endpoint returns { data: [{ id: "command-r-plus", ... }] }.
      const data = (json.data ?? []) as Array<{
        id?: string;
        name?: string;
        context_length?: number;
        max_output_tokens?: number;
        max_completion_tokens?: number;
      }>;
      if (data.length > 0) {
        return data
          .map((m) => ({
            id: m.id ?? "",
            name: m.name ?? m.id ?? "",
            ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
          }))
          .filter((m) => m.id);
      }

      const models = (json.models ?? []) as Array<{
        name?: string;
        endpoints?: string[];
        context_length?: number;
        max_output_tokens?: number;
        max_completion_tokens?: number;
      }>;
      return models
        .filter((m) => m.endpoints?.includes("chat"))
        .map((m) => ({
          id: m.name ?? "",
          name: m.name ?? "",
          ...readOpenAICompatibleModelLimits(m as Record<string, unknown>),
        }))
        .filter((m) => m.id);
    }

    default: {
      // OpenAI-compatible: { data: [{ id: "gpt-4o", ... }] }
      // This covers openai, mistral, openrouter, custom, nanogpt
      const data = (json.data ?? []) as Array<Record<string, unknown> & { id?: string; name?: string }>;
      return data
        .filter((m) => !isOutOfReach(m))
        .map((m) => {
          const capabilities = {
            ...(provider === "openrouter" ? readOpenRouterModelCapabilities(m) : {}),
            ...readListedReasoning(provider, m),
          };
          return {
            id: m.id ?? "",
            name: m.name ?? m.id ?? "",
            ...readOpenAICompatibleModelLimits(m),
            ...readSubscriptionMetadata(m),
            ...readVolunteers(m),
            ...readCatalogModelMetadata(provider, m),
            ...(Object.keys(capabilities).length ? { capabilities } : {}),
          };
        })
        .filter((m) => m.id && !UNUSABLE_MODEL.test(m.id));
    }
  }
}

// Background refresh

export const CATALOG_REFRESH_START_DELAY_MS = 60_000;
export const CATALOG_REFRESH_INTERVAL_MS = 24 * 60 * 60_000;
export const CATALOG_FRESH_MS = 12 * 60 * 60_000;
const CATALOG_REFRESH_SPACING_MS = 5_000;
const MAX_BACKOFF_MS = 7 * 24 * 60 * 60_000;

export type CatalogRefreshOutcome = { ok: true } | { ok: false; status?: number; error: string };
type CatalogRefresher = (connectionId: string) => Promise<CatalogRefreshOutcome>;

let refresher: CatalogRefresher | null = null;

/** The connections routes hand over the same fetch-and-save path `GET /:id/models?refresh=true` uses. */
export function registerModelCatalogRefresher(fn: CatalogRefresher) {
  refresher = fn;
}

/** Linked Models of one provider share one catalog, so they are refreshed once. */
export function catalogRefreshKey(row: Pick<ConnectionRow, "id" | "accountId" | "provider">): string {
  return row.accountId ? `${row.accountId}\u0000${row.provider}` : row.id;
}

/** Why the refresh leaves a Model's catalog alone, or null when it is due. */
export function catalogRefreshSkipReason(
  row: ConnectionRow,
  account: ConnectionAccountRow | null,
  nowMs: number,
  backoffUntil = 0,
): "no_list" | "local" | "blocked" | "fresh" | "backoff" | null {
  if (!connectionSavesModelList(row.provider) || isLocalAuthProvider(row.provider)) return "no_list";
  if (row.treatAsLocalEndpoint === "true" || isLocalInferenceBaseUrl(credentialEndpoint(row))) return "local";
  if (row.profileImportReviewRequired === "true" || accountBlocksRows(account)) return "blocked";
  if (isProviderRefused(requestEndpoint(row))) return "blocked";
  const fetchedAt = Date.parse(catalogOf(row, account)?.fetchedAt ?? "");
  if (Number.isFinite(fetchedAt) && nowMs - fetchedAt < CATALOG_FRESH_MS) return "fresh";
  if (backoffUntil > nowMs) return "backoff";
  return null;
}

/** 24 h after the first failure, doubling per failure, at most a week. */
export function catalogBackoffMs(failures: number): number {
  return Math.min(MAX_BACKOFF_MS, CATALOG_REFRESH_INTERVAL_MS * 2 ** Math.max(0, failures - 1));
}

/** One Model per catalog that is due, newest first within a catalog. */
export function dueCatalogRows(
  rows: ConnectionRow[],
  accounts: ConnectionAccountRow[],
  nowMs: number,
  backoff: ReadonlyMap<string, { until: number }> = new Map(),
): ConnectionRow[] {
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const seen = new Set<string>();
  const due: ConnectionRow[] = [];
  for (const row of [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const key = catalogRefreshKey(row);
    if (seen.has(key)) continue;
    const account = row.accountId ? (accountById.get(row.accountId) ?? null) : null;
    const reason = catalogRefreshSkipReason(row, account, nowMs, backoff.get(key)?.until);
    // A row that cannot refresh does not speak for its catalog; a later row of it may.
    if (reason === "no_list" || reason === "local" || reason === "blocked") continue;
    seen.add(key);
    if (!reason) due.push(row);
  }
  return due;
}

/** Start the refresh: once after a delay, then daily, one Model at a time. Returns the stop function. */
export function startModelCatalogRefresh(db: DB): () => void {
  if (isModelCatalogRefreshDisabled()) {
    logger.info("[connections] Background model list refresh is off (MODEL_CATALOG_REFRESH=false)");
    return () => {};
  }
  const backoff = new Map<string, { failures: number; until: number }>();
  let stopped = false;
  let running = false;

  const pass = async () => {
    if (running || stopped || !refresher) return;
    running = true;
    let refreshed = 0;
    let failed = 0;
    try {
      const rows = (await db.select().from(apiConnections)) as ConnectionRow[];
      const accounts = (await db.select().from(connectionAccounts)) as ConnectionAccountRow[];
      for (const row of dueCatalogRows(rows, accounts, Date.now(), backoff)) {
        if (stopped) break;
        const key = catalogRefreshKey(row);
        const outcome = await refresher(row.id).catch((err: unknown): CatalogRefreshOutcome => ({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        }));
        if (outcome.ok) {
          backoff.delete(key);
          refreshed++;
        } else {
          // 429/5xx and every other failure wait: the next try is a day or more away.
          const failures = (backoff.get(key)?.failures ?? 0) + 1;
          backoff.set(key, { failures, until: Date.now() + catalogBackoffMs(failures) });
          failed++;
          logger.debug(
            "[connections] Model list refresh failed for %s (%s): %s",
            row.id,
            outcome.status ?? "-",
            outcome.error,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, CATALOG_REFRESH_SPACING_MS).unref());
      }
      if (refreshed || failed) {
        logger.info("[connections] Refreshed %d model list(s) in the background, %d failed", refreshed, failed);
      }
    } catch (err) {
      logger.warn(err, "[connections] Background model list refresh stopped");
    } finally {
      running = false;
    }
  };

  const first = setTimeout(() => void pass(), CATALOG_REFRESH_START_DELAY_MS);
  const daily = setInterval(() => void pass(), CATALOG_REFRESH_INTERVAL_MS);
  first.unref();
  daily.unref();
  return () => {
    stopped = true;
    clearTimeout(first);
    clearInterval(daily);
  };
}
