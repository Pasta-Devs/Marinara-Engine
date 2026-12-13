// The web-standard part of the local models' downloads: telling an abort apart, reading JSON and retrying with a
// growing delay. It imports no Node module itself; sidecar-download.ts writes downloads to disk and re-exports these.
import { sleep } from "../../utils/sleep.js";
import { sanitizeApiError } from "../llm/base-provider.js";

export const USER_AGENT = "MarinaraEngine";

export function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") {
    return true;
  }

  const message = error instanceof Error ? error.message : String(error);
  return /abort/i.test(message);
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const raw = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status}: ${sanitizeApiError(raw || response.statusText)}`);
  }

  return (await response.json()) as T;
}

export async function retry<T>(
  fn: () => Promise<T>,
  options: {
    retries: number;
    baseDelayMs: number;
    shouldRetry?: (error: unknown) => boolean;
  },
): Promise<T> {
  const shouldRetry = options.shouldRetry ?? (() => true);
  let attempt = 0;
  let lastError: unknown;

  while (attempt < options.retries) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      attempt += 1;
      if (attempt >= options.retries || !shouldRetry(error)) {
        throw error;
      }
      const delayMs = options.baseDelayMs * 2 ** (attempt - 1);
      await sleep(delayMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Retry failed");
}
