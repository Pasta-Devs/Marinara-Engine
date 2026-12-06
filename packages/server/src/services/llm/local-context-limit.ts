import { chatRequestBaseUrl } from "@marinara-engine/shared";
import { isProviderLocalUrlsEnabled } from "../../config/runtime-config.js";
import { isLocalInferenceBaseUrl } from "../../middleware/ip-allowlist.js";
import { safeFetch } from "../../utils/security.js";
import { logger } from "../../lib/logger.js";

type LocalConnection = { provider: string; baseUrl?: string | null; treatAsLocalEndpoint?: unknown };

/** Local inference servers and Grok CLI can use their currently loaded/default model. */
export function allowsDefaultChatModel(connection: LocalConnection): boolean {
  return connection.provider === "grok_subscription" || canRefreshLocalContext(connection);
}

/** Ollama's own address (port 11434, or a host named for it). */
export function isOllamaAddress(baseUrl: string | null | undefined): boolean {
  try {
    const url = new URL(baseUrl ?? "");
    return url.port === "11434" || /(^|\.)ollama(\.|$)/i.test(url.hostname);
  } catch {
    return false;
  }
}

export function canRefreshLocalContext(connection: LocalConnection): boolean {
  return (
    (connection.provider === "custom" || connection.provider === "openai") &&
    !!connection.baseUrl &&
    (isLocalInferenceBaseUrl(connection.baseUrl) ||
      connection.treatAsLocalEndpoint === true ||
      connection.treatAsLocalEndpoint === "true")
  );
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Read configured runtime capacity, never the model's training window or shared cache size. */
export function readLocalContextLimit(value: unknown, endpoint: string, model = ""): number | null {
  const data = record(value);
  const raw =
    endpoint === "/api/extra/true_max_context_length"
      ? data.value
      : endpoint === "/props"
        ? record(data.default_generation_settings).n_ctx
        : endpoint === "/v1/model"
          ? record(data.parameters).max_seq_len
          : endpoint === "/api/ps"
            ? // Ollama: the context the running model was loaded with.
              record(pickLoadedModel(data.models, model, (row) => [row.name, row.model])).context_length
            : endpoint === "/api/v0/models"
              ? // LM Studio: only a loaded model reports the context it runs with.
                record(
                  pickLoadedModel(
                    (Array.isArray(data.data) ? data.data : []).filter((row) => record(row).state === "loaded"),
                    model,
                    (row) => [row.id],
                  ),
                ).loaded_context_length
              : endpoint === "/api/show"
                ? // Ollama: a num_ctx set in the Modelfile (the model's own window is not what Ollama runs with).
                  /(?:^|\n)\s*num_ctx\s+(\d+)/u.exec(typeof data.parameters === "string" ? data.parameters : "")?.[1]
                : endpoint === "/v1/models"
                  ? // The OpenAI-style list: vLLM's max_model_len, or a context_length a server or proxy reports for
                    // the model it serves. Not llama.cpp's meta.n_ctx_train, the window it was trained with.
                    ((row) => row.max_model_len ?? row.context_length)(
                      record(pickLoadedModel(data.data, model, (row) => [row.id])),
                    )
                  : (record(data.model_info).truncation_length ?? record(data.settings).truncation_length);
  const limit = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  return Number.isSafeInteger(limit) && limit > 0 ? limit : null;
}

/** The listed model the connection names (Ollama also takes "name" for "name:latest"), or the first one for Default. */
function pickLoadedModel(
  rows: unknown,
  model: string,
  names: (row: Record<string, unknown>) => unknown[],
): Record<string, unknown> | null {
  const list = (Array.isArray(rows) ? rows : []).map(record);
  const wanted = model.trim();
  if (!wanted) return list[0] ?? null;
  return list.find((row) => names(row).some((name) => name === wanted || name === `${wanted}:latest`)) ?? null;
}

/** The server root of an OpenAI-compatible base address ("http://host:11434/v1" -> "http://host:11434"). */
function localServerRoot(baseUrl: string): string | null {
  let root: URL;
  try {
    root = new URL(baseUrl);
  } catch {
    return null;
  }
  root.pathname = root.pathname.replace(/\/(?:api\/)?v1\/?$/, "").replace(/\/+$/, "");
  root.search = "";
  root.hash = "";
  return root.href.replace(/\/+$/, "");
}

/** A request to the connection's own server, through the same address checks as provider requests. */
function localServerFetch(root: string, endpoint: string, apiKey: string, init: RequestInit = {}) {
  return safeFetch(`${root}${endpoint}`, {
    ...init,
    // Authenticated HTTP is normal for configured local providers. Every redirect stays on this exact origin.
    headers: { ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}), ...(init.body ? JSON_HEADERS : {}) },
    signal: init.signal ?? AbortSignal.timeout(3000),
    maxResponseBytes: 128 * 1024,
    decodeCompressedResponse: true,
    policy: {
      allowLocal: isProviderLocalUrlsEnabled(),
      allowLoopback: true,
      allowMdns: true,
      allowedOrigins: [new URL(root).origin],
      allowedProtocols: ["http:", "https:"],
      flagName: "PROVIDER_LOCAL_URLS_ENABLED",
    },
  });
}

const JSON_HEADERS = { "Content-Type": "application/json" };

async function localServerJson(root: string, endpoint: string, apiKey: string, init?: RequestInit): Promise<unknown> {
  try {
    const response = await localServerFetch(root, endpoint, apiKey, init);
    return response.ok ? await response.json() : null;
  } catch (error) {
    logger.debug(error, "[connections] Local server metadata unavailable at %s", endpoint);
    return null;
  }
}

export async function fetchLocalContextLimit(
  connection: LocalConnection & { apiKey: string; model?: string | null },
): Promise<number | null> {
  if (!canRefreshLocalContext(connection)) return null;
  const root = localServerRoot(chatRequestBaseUrl(connection.provider, connection.baseUrl!));
  if (!root) return null;
  const model = connection.model?.trim() ?? "";
  // llama.cpp, KoboldCpp, TabbyAPI, text-generation-webui, then Ollama and LM Studio; each answers only its own.
  // Last, the OpenAI-style model list, for a server whose own endpoints said nothing (vLLM, a proxy).
  const endpoints = [
    "/props",
    "/api/extra/true_max_context_length",
    "/v1/model",
    "/v1/internal/model/info",
    "/api/ps",
    "/api/v0/models",
    "/v1/models",
  ];
  const answers = await Promise.all(endpoints.map((endpoint) => localServerJson(root, endpoint, connection.apiKey)));
  const limit = endpoints
    .map((endpoint, index) => (answers[index] === null ? null : readLocalContextLimit(answers[index], endpoint, model)))
    .find((value) => value !== null);
  if (limit) return limit;
  // Ollama without the model running: a num_ctx the model sets for itself.
  const ollama = answers[endpoints.indexOf("/api/ps")];
  const name = model || String(record(pickLoadedModel(record(ollama).models, "", (row) => [row.name])).name ?? "");
  if (ollama === null || !name) return null;
  const shown = await localServerJson(root, "/api/show", connection.apiKey, {
    method: "POST",
    body: JSON.stringify({ model: name }),
  });
  return shown === null ? null : readLocalContextLimit(shown, "/api/show");
}

const loadedModelCache = new Map<string, { at: number; name: string | null }>();
const LOADED_MODEL_TTL_MS = 15_000;

/**
 * The model a self-hosted server has loaded, for a Default model (no model id). llama.cpp and KoboldCpp answer with
 * their one model whatever the request names, so they keep getting an empty id; Ollama and LM Studio need a name.
 * Throws when Ollama answers but runs no model, since an empty id would fail there anyway.
 */
export async function resolveLoadedLocalModel(
  connection: LocalConnection & { apiKey: string },
): Promise<string | null> {
  if (!canRefreshLocalContext(connection)) return null;
  const root = localServerRoot(chatRequestBaseUrl(connection.provider, connection.baseUrl!));
  if (!root) return null;
  const cached = loadedModelCache.get(root);
  if (cached && Date.now() - cached.at < LOADED_MODEL_TTL_MS) return cached.name;
  const [ollama, lmStudio] = await Promise.all([
    localServerJson(root, "/api/ps", connection.apiKey),
    localServerJson(root, "/api/v0/models", connection.apiKey),
  ]);
  const ollamaRow = ollama === null ? null : pickLoadedModel(record(ollama).models, "", (row) => [row.name]);
  const lmStudioRows = (Array.isArray(record(lmStudio).data) ? (record(lmStudio).data as unknown[]) : []).filter(
    (row) => record(row).state === "loaded",
  );
  const name = ollamaRow
    ? String(ollamaRow.model ?? ollamaRow.name ?? "")
    : String(record(pickLoadedModel(lmStudioRows, "", (row) => [row.id])).id ?? "");
  if (ollama !== null && !name) {
    throw new Error(
      "Ollama has no model running, so the Default model has nothing to use. Pick a model in Connections, or start one with `ollama run <model>`.",
    );
  }
  // Ollama needs a model name: when it does not say which model runs, sending none would fail without saying why.
  if (ollama === null && !name && isOllamaAddress(root)) {
    throw new Error(
      "Ollama did not say which model is running (its /api/ps did not answer), so the Default model has nothing to use. Pick a model in Connections, or check that Ollama is running and start a model with `ollama run <model>`.",
    );
  }
  loadedModelCache.set(root, { at: Date.now(), name: name || null });
  if (loadedModelCache.size > 64) loadedModelCache.delete(loadedModelCache.keys().next().value!);
  return name || null;
}

/**
 * The address Stop also asks to end the reply at (KoboldCpp's /api/extra/abort), for a self-hosted server only:
 * a cloud service never gets this request.
 */
export function localAbortAddress(connection: LocalConnection): string | null {
  if (!canRefreshLocalContext(connection)) return null;
  const root = localServerRoot(chatRequestBaseUrl(connection.provider, connection.baseUrl!));
  return root ? `${root}/api/extra/abort` : null;
}

/** Ask a self-hosted server to stop generating, through the same address checks as its other requests. */
export async function sendLocalAbort(address: string): Promise<boolean> {
  const url = new URL(address);
  const root = `${url.origin}${url.pathname.replace(/\/api\/extra\/abort$/, "")}`.replace(/\/+$/, "");
  const response = await localServerFetch(root, "/api/extra/abort", "", {
    method: "POST",
    signal: AbortSignal.timeout(5000),
  });
  return response.ok;
}
