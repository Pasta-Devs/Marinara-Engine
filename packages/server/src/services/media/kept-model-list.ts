import { recordOrEmpty as asRecord } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";

const LIST_TTL_MS = 6 * 60 * 60_000;
const LIST_RETRY_MS = 5 * 60_000;
export const MODEL_LIST_TIMEOUT_MS = 15_000;
export const MODEL_LIST_MAX_BYTES = 5 * 1024 * 1024;

type ModelList<T> = Map<string, T> | null;
type ListRequest = (url: string) => Promise<Response>;
interface KeptList<T> {
  expires: number;
  loading: boolean;
  pending: Promise<ModelList<T>>;
  models: ModelList<T>;
}

/** The entries of a provider's model list, whichever of the usual shapes it has; null when it is no list. */
export function modelListEntries(json: unknown): Record<string, unknown>[] | null {
  const list = Array.isArray(json) ? json : (asRecord(json).data ?? asRecord(json).models);
  return Array.isArray(list) ? list.map(asRecord) : null;
}

/**
 * What a provider's own model list says each model takes, by lower-case model ID. A list is read once per address and
 * kept for six hours. One that can't be read leaves the last one that could, or null, and is tried again after five
 * minutes, so requests then go out with the built-in values.
 */
export function keptModelList<T>(label: string, readEntry: (entry: Record<string, unknown>) => T | null) {
  const lists = new Map<string, KeptList<T>>();

  const fetchList = async (url: string, request: ListRequest): Promise<ModelList<T>> => {
    try {
      const response = await request(url);
      if (!response.ok) throw new Error(`status ${response.status}`);
      const entries = modelListEntries((await response.json()) as unknown);
      if (!entries) throw new Error("no model list in the response");
      const models = new Map<string, T>();
      for (const entry of entries) {
        const model = typeof entry.id === "string" ? readEntry(entry) : null;
        if (model) models.set((entry.id as string).trim().toLowerCase(), model);
      }
      return models;
    } catch (err) {
      logger.warn(err, "[%s] Could not read the model list; using built-in values", label);
      return null;
    }
  };

  return {
    /** Reads the list, or waits for the kept one. `refresh` reads it anew, unless it is being read already. */
    load(url: string, request: ListRequest, refresh = false): Promise<ModelList<T>> {
      const kept = lists.get(url);
      if (kept && (kept.loading || (!refresh && kept.expires > Date.now()))) return kept.pending;
      const entry: KeptList<T> = {
        expires: Date.now() + LIST_TTL_MS,
        loading: true,
        models: kept?.models ?? null,
        pending: fetchList(url, request).then((models) => {
          entry.loading = false;
          if (models) entry.models = models;
          else entry.expires = Date.now() + LIST_RETRY_MS;
          return entry.models;
        }),
      };
      lists.set(url, entry);
      return entry.pending;
    },
    /** The list if it has been read, for callers that can't wait. */
    kept: (url: string): ModelList<T> => lists.get(url)?.models ?? null,
  };
}

/** Waits for a promise other requests share, until this request is cancelled; the promise keeps running for them. */
export function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason instanceof Error ? signal.reason : new Error("Generation aborted"));
    if (signal.aborted) return onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    void promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}
