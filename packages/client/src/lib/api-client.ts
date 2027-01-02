import { CSRF_HEADER, CSRF_HEADER_VALUE, isJsonRecord } from "@marinara-engine/shared";
import { toast } from "sonner";
import { i18n } from "../localization/i18n";
import {
  exportRequestHeaders,
  savedByApp,
  saveExportFile,
  showExportError,
  type ExportSaveStatus,
} from "./file-download";
import {
  readGenerationFallbackHeader,
  showGenerationFallbackHeader,
  showGenerationFallbackToast,
} from "./generation-fallback-notice";
import { trackRequest } from "./network-activity";

const BASE = "/api";
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/**
 * Fired on the window after a request that changed something on the server succeeds. The event is a
 * CustomEvent whose detail says what was written ({ path, method }), so the split view's other side refreshes
 * only that (components/overhaul/split-sync.ts). Bookkeeping writes pass `sync: false` and fire nothing.
 */
export const SERVER_SAVED_EVENT = "marinara:server-saved";
export type ServerSavedDetail = { path: string; method: string };
/** Request options: `sync: false` marks a bookkeeping write (last opened, achievement counters) that changes
 * nothing another window shows, so it doesn't refresh the split view's other side. */
export type ApiRequestInit = RequestInit & { sync?: boolean };
const LEGACY_ADMIN_SECRET_KEY = "marinara_admin_secret";
const ADMIN_BROWSER_PATH = "/access/admin-browser";
let adminAccessMigration: Promise<void> | undefined;
let migrationFinished = false;
let migrationAttempts = 0;
let migrationRetryAt = 0;

export async function isAdminBrowserAccessSaved(signal = requestTimeoutSignal(5_000)): Promise<boolean> {
  const response = await fetch(`${BASE}${ADMIN_BROWSER_PATH}`, {
    headers: { [CSRF_HEADER]: CSRF_HEADER_VALUE },
    cache: "no-store",
    redirect: "error",
    signal,
  });
  const state = response.ok ? await response.json().catch(() => null) : null;
  if (typeof state?.saved !== "boolean") throw new Error(i18n.t("settings.sections.adminAccess.saveFailed"));
  return state.saved;
}

async function migrateAdminBrowserAccess(): Promise<boolean> {
  try {
    const saved = window.localStorage.getItem(LEGACY_ADMIN_SECRET_KEY);
    if (!saved?.trim()) return true;
    const signal = requestTimeoutSignal(5_000);
    const response = await fetch(`${BASE}${ADMIN_BROWSER_PATH}`, {
      method: "PUT",
      headers: { [CSRF_HEADER]: CSRF_HEADER_VALUE, "X-Admin-Secret": saved.trim() },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    const invalid =
      response.status === 403 &&
      (await response.json().catch(() => null))?.error === "Invalid or missing X-Admin-Secret header";
    if (!invalid && (!response.ok || !(await isAdminBrowserAccessSaved(signal)))) return false;
    if (window.localStorage.getItem(LEGACY_ADMIN_SECRET_KEY) === saved) {
      window.localStorage.removeItem(LEGACY_ADMIN_SECRET_KEY);
    }
    return true;
  } catch {
    // A blocked store or unavailable server must not stop ordinary API calls.
    return false;
  }
}

function removeLegacyAdminSecret() {
  migrationFinished = true;
  try {
    window.localStorage.removeItem(LEGACY_ADMIN_SECRET_KEY);
  } catch {
    // A browser that blocks local storage can still use the cookie.
  }
}

export async function saveAdminBrowserAccess(secret: string) {
  const trimmed = secret.trim();
  if (trimmed) {
    await request<void>(ADMIN_BROWSER_PATH, {
      method: "PUT",
      headers: { "X-Admin-Secret": trimmed },
      redirect: "error",
    });
  } else {
    // Clearing access also cancels future migration, even if verification fails.
    removeLegacyAdminSecret();
    await request<void>(ADMIN_BROWSER_PATH, { method: "DELETE" });
  }
  if ((await isAdminBrowserAccessSaved()) !== Boolean(trimmed)) {
    throw new Error(i18n.t("settings.sections.adminAccess.saveFailed"));
  }
  if (trimmed) removeLegacyAdminSecret();
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public payload?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Thrown by `streamEvents({ disconnectOnResume })` when an SSE reader makes no
 * progress for a grace period after the tab resumes. The socket is likely
 * half-open, so the caller should fall back to a refetch of the server-persisted
 * result rather than treating it as a real failure.
 */
export class StreamResumeDisconnectError extends Error {
  constructor() {
    super("Stream disconnected while the tab was in the background");
    this.name = "StreamResumeDisconnectError";
  }
}

/**
 * True when a stream error is best explained by the browser tearing down a
 * backgrounded tab's connection rather than by a real failure: the resume
 * watchdog tripped, or the page was hidden at some point during the stream and
 * the error is a plain transport error (Firefox's "NetworkError when
 * attempting to fetch resource", Chrome's "Failed to fetch") rather than a
 * caller abort or an HTTP-level ApiError. The server-side run keeps going in
 * that case, so the caller should wait for it to settle and refetch the
 * persisted result instead of surfacing an error.
 */
export function isPassiveStreamDisconnect(
  error: unknown,
  pageWasHiddenDuringStream: boolean,
  signal: AbortSignal,
): boolean {
  if (error instanceof StreamResumeDisconnectError) return true;
  if (!pageWasHiddenDuringStream || signal.aborted) return false;
  if (error instanceof DOMException && error.name === "AbortError") return false;
  if (error instanceof ApiError) return false;
  return error instanceof Error;
}

/**
 * Compose an AbortSignal that fires after `timeoutMs` — with a "TimeoutError"
 * DOMException reason so callers can tell "server never answered" from a real
 * failure — while still honouring an upstream signal (e.g. React Query's
 * unmount cancellation). Hand-rolled because the native way to combine an
 * upstream signal with a deadline is AbortSignal.any + AbortSignal.timeout,
 * and AbortSignal.any has a meaningfully higher engine floor; one code path
 * for both the composed and the standalone case also keeps the TimeoutError
 * reason contract in a single place (#5657).
 */
export function requestTimeoutSignal(timeoutMs: number, upstream?: AbortSignal | null): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException(`The server did not respond within ${timeoutMs}ms`, "TimeoutError"));
  }, timeoutMs);
  const clear = () => clearTimeout(timer);
  controller.signal.addEventListener("abort", clear, { once: true });
  if (upstream) {
    if (upstream.aborted) {
      clear();
      controller.abort(upstream.reason);
    } else {
      upstream.addEventListener("abort", () => controller.abort(upstream.reason), { once: true });
    }
  }
  return controller.signal;
}

/**
 * True when a request failed because the server never answered inside the
 * deadline — the frozen-host state (#5657/#5658) — as opposed to a refusal,
 * network error, or deliberate cancellation.
 */
export function isRequestTimeoutError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError";
}

/**
 * Build a user-facing message for a privileged-gated action (theme install,
 * Professor Mari workspace mutation, etc.). The privileged gate replies 403 with a
 * terse server message that doesn't tell the user how to recover, so surface the
 * admin-secret hint for 403s; otherwise pass through the server/error message.
 */
export function getPrivilegedActionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status === 403) {
    const hint = i18n.t("settings.access.privilegedActionHint");
    return error.message ? `${hint} (${error.message})` : hint;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export type JsonRepairKind = "game_setup" | "session_conclusion" | "campaign_progression" | "lorebook_keeper";

export type JsonRepairRequest = {
  kind: JsonRepairKind;
  title: string;
  rawJson: string;
  applyEndpoint: string;
  applyBody?: Record<string, unknown>;
};

function findNestedApiErrorMessage(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const message = findNestedApiErrorMessage(item);
      if (message) return message;
    }
  } else if (isJsonRecord(value)) {
    for (const nested of Object.values(value)) {
      const message = findNestedApiErrorMessage(nested);
      if (message) return message;
    }
  }
  return "";
}

export function getApiErrorMessage(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const message = getApiErrorMessage(item, "");
      if (message) return message;
    }
    return fallback;
  }
  if (isJsonRecord(value)) {
    for (const key of ["message", "formErrors", "fieldErrors", "issues"] as const) {
      if (!(key in value)) continue;
      const message = findNestedApiErrorMessage(value[key]);
      if (message) return message;
    }
  }
  return fallback;
}

/**
 * Format the first usable Zod validation issue in an API error payload: `issues`, or the server error handler's
 * `details` (packages/server/src/middleware/error-handler.ts), so the message names the field that failed.
 */
export function formatFirstApiValidationIssue(error: unknown, fallback: string): string {
  const issues =
    error instanceof ApiError && isJsonRecord(error.payload)
      ? (error.payload.issues ?? error.payload.details)
      : undefined;
  if (Array.isArray(issues)) {
    for (const issue of issues) {
      if (!isJsonRecord(issue) || typeof issue.message !== "string" || !issue.message.trim()) continue;
      const path = Array.isArray(issue.path)
        ? issue.path.filter((segment) => typeof segment === "string" || typeof segment === "number").join(".")
        : typeof issue.path === "string"
          ? issue.path
          : "";
      return path ? `${path}: ${issue.message.trim()}` : issue.message.trim();
    }
  }
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

function getSseDataPayload(line: string): string | null {
  const normalized = line.endsWith("\r") ? line.slice(0, -1) : line;
  if (!normalized.startsWith("data:")) return null;
  const data = normalized.slice(5);
  return (data.startsWith(" ") ? data.slice(1) : data).trimEnd();
}

function readSseDataPayloads(buffer: string, final = false): { payloads: string[]; rest: string } {
  const lines = buffer.split(/\r?\n/);
  const rest = final ? "" : (lines.pop() ?? "");
  const payloads = lines.map(getSseDataPayload).filter((payload): payload is string => payload !== null);
  return { payloads, rest };
}

function parseSseJsonPayload(data: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(data);
    return isJsonRecord(parsed) ? parsed : null;
  } catch (error) {
    console.warn("[api] Skipping malformed SSE frame", { error, data: data.slice(0, 200) });
    return null;
  }
}

async function releaseSseReader(reader: ReadableStreamDefaultReader<Uint8Array>, completed: boolean) {
  if (!completed) {
    try {
      await reader.cancel();
    } catch {
      /* stream may already be closed or aborted */
    }
  }
  try {
    reader.releaseLock();
  } catch {
    /* lock may already be released */
  }
}

export function getJsonRepairRequest(error: unknown): JsonRepairRequest | null {
  if (!(error instanceof ApiError) || !isJsonRecord(error.payload)) return null;
  const repair = error.payload.jsonRepair;
  if (!isJsonRecord(repair)) return null;

  const kind = repair.kind;
  const title = repair.title;
  const rawJson = repair.rawJson;
  const applyEndpoint = repair.applyEndpoint;
  if (
    (kind !== "game_setup" &&
      kind !== "session_conclusion" &&
      kind !== "campaign_progression" &&
      kind !== "lorebook_keeper") ||
    typeof title !== "string" ||
    typeof rawJson !== "string" ||
    typeof applyEndpoint !== "string"
  ) {
    return null;
  }

  return {
    kind,
    title,
    rawJson,
    applyEndpoint,
    applyBody: isJsonRecord(repair.applyBody) ? repair.applyBody : undefined,
  };
}

export function isJsonRepairApiError(error: unknown): boolean {
  return getJsonRepairRequest(error) !== null;
}

/** How many times a read waits out "Too many requests" before it gives up. */
const RATE_LIMIT_RETRIES = 3;
/** The longest one wait, whatever Retry-After says: the rest of a one-minute window can pass in a few waits. */
const RATE_LIMIT_MAX_WAIT_MS = 15_000;
const RATE_LIMIT_NOTICE_ID = "api-rate-limited";
let rateLimitNoticeShown = false;

/** Milliseconds to wait before asking again, from a 429's Retry-After (seconds), with a little spread. */
export function rateLimitRetryDelayMs(retryAfter: string | null): number {
  const seconds = Number(retryAfter);
  const base = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000;
  return Math.min(RATE_LIMIT_MAX_WAIT_MS, base) + Math.floor(Math.random() * 250);
}

function waitUnlessAborted(ms: number, signal?: AbortSignal | null): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * A read the server turned away for too many requests (one cold load of a lived-in install makes ~60 calls, and
 * several tabs or a reload loop can pass 600 a minute) waits as the server asks and tries again, with one notice,
 * instead of leaving endless placeholders and "Untitled" tabs with nothing said (QC panel 6, p10-09/p11-10). Writes
 * are not repeated: the caller decides.
 */
async function fetchWaitingOutRateLimit(path: string, init: RequestInit): Promise<Response> {
  let res = await apiFetch(path, init);
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return res;
  for (let attempt = 0; res.status === 429 && attempt < RATE_LIMIT_RETRIES; attempt++) {
    rateLimitNoticeShown = true;
    toast.info(i18n.t("api.rateLimited"), { id: RATE_LIMIT_NOTICE_ID, duration: 8000 });
    if (!(await waitUnlessAborted(rateLimitRetryDelayMs(res.headers.get("Retry-After")), init.signal))) return res;
    res = await apiFetch(path, init);
  }
  if (res.ok && rateLimitNoticeShown) {
    rateLimitNoticeShown = false;
    toast.dismiss(RATE_LIMIT_NOTICE_ID);
  }
  return res;
}

async function request<T>(path: string, apiInit?: ApiRequestInit): Promise<T> {
  const { sync = true, ...init } = apiInit ?? {};
  const res = await fetchWaitingOutRateLimit(path, init);
  showGenerationFallbackHeader(res);

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiError(res.status, getApiErrorMessage(body.error, res.statusText), body);
  }

  const ltmRefresh = res.headers.get("X-Marinara-LTM-Refresh");
  if (ltmRefresh === "refreshed") {
    toast.success(i18n.t("agents.longTermMemory.embeddingRefresh.refreshed"));
  } else if (ltmRefresh && ["deferred", "failed", "timeout", "unavailable"].includes(ltmRefresh)) {
    toast.warning(i18n.t(`agents.longTermMemory.embeddingRefresh.${ltmRefresh}`));
  }

  const method = (init.method ?? "GET").toUpperCase();
  if (sync && UNSAFE_METHODS.has(method) && !path.startsWith("/csrf") && typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent<ServerSavedDetail>(SERVER_SAVED_EVENT, { detail: { path, method } }));

  // 204 No Content
  if (res.status === 204) return undefined as T;

  return res.json() as Promise<T>;
}

async function isPackageStarting(res: Response): Promise<boolean> {
  const body = await res
    .clone()
    .json()
    .catch(() => null);
  return body?.code === "CAPABILITY_PACKAGE_STARTING";
}

/** Ends early when `signal` aborts. */
function retryDelay(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    if (signal?.aborted) done();
    else signal?.addEventListener("abort", done);
  });
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  if (typeof window !== "undefined") {
    if (!migrationFinished && !adminAccessMigration && migrationAttempts < 3 && Date.now() >= migrationRetryAt) {
      migrationAttempts += 1;
      adminAccessMigration = migrateAdminBrowserAccess().then((complete) => {
        if (complete) migrationFinished = true;
        else migrationRetryAt = Date.now() + 2_000;
        adminAccessMigration = undefined;
      });
    }
    await adminAccessMigration;
  }
  const headers = new Headers(init?.headers);
  headers.set(CSRF_HEADER, CSRF_HEADER_VALUE);
  const method = (init?.method ?? "GET").toUpperCase();
  if (UNSAFE_METHODS.has(method)) {
    if (init?.body instanceof FormData) {
      // Check the same unsafe-request gate before a proxy buffers a large upload.
      await request<void>("/csrf/upload-preflight", {
        method: "POST",
        signal: requestTimeoutSignal(10_000, init.signal),
      });
    }
  }

  // Only default string bodies to JSON; FormData/Blob/etc. need browser-managed headers.
  if (typeof init?.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const send = () =>
    trackRequest(
      fetch(`${BASE}${path}`, {
        ...init,
        headers,
        // A caller may opt into revalidation ("no-cache") for a large read the server tags with an ETag.
        cache: init?.cache ?? "no-store",
      }),
    );
  let res = await send();
  // A package's routes answer this while it starts. A read waits it out, so no screen ends in an error.
  while (method === "GET" && res.status === 503 && (await isPackageStarting(res))) {
    await retryDelay((Number(res.headers.get("Retry-After")) || 2) * 1_000, init?.signal);
    init?.signal?.throwIfAborted();
    res = await send();
  }
  return res;
}

async function readDownloadFilename(res: Response, fallbackFilename: string) {
  const disposition = res.headers.get("Content-Disposition");
  if (!disposition) return fallbackFilename;

  const utf8Match = disposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) return decodeURIComponent(utf8Match[1]);

  const match = disposition.match(/filename="?([^";\n]+)"?/);
  return match?.[1] ? decodeURIComponent(match[1]) : fallbackFilename;
}

/**
 * Fetch and save an export. A failed request or body read shows one error toast and rejects; otherwise the
 * save's status says whether the file was saved, left for the person to finish on iOS, cancelled or failed.
 */
async function saveDownload(
  fetchResponse: (headers: Record<string, string>) => Promise<Response>,
  fallbackFilename: string,
): Promise<ExportSaveStatus> {
  let blob: Blob;
  let filename: string;
  try {
    const res = await fetchResponse(exportRequestHeaders(fallbackFilename));
    if (!res.ok) {
      const payload = await res.json().catch(() => ({ error: res.statusText }));
      throw new ApiError(res.status, payload.error ?? "Download failed", payload);
    }
    if (await savedByApp(res)) return "prompted";
    filename = await readDownloadFilename(res, fallbackFilename);
    blob = await res.blob();
  } catch (error) {
    await showExportError(error);
    throw error;
  }
  return saveExportFile(blob, filename, { savePicker: true });
}

export const api = {
  /** Read local media through the same authentication and error boundary as API calls. */
  blob: async (path: string, init?: RequestInit): Promise<Blob> => {
    const response = await apiFetch(path, init);
    if (!response.ok) throw new ApiError(response.status, `HTTP ${response.status}`);
    return response.blob();
  },
  /** Return the raw response while still applying shared auth, CSRF, and cache policy. */
  raw: (path: string, init?: RequestInit) => apiFetch(path, init),

  get: <T>(path: string, init?: RequestInit) => request<T>(path, init),

  post: <T>(path: string, body?: unknown, init?: ApiRequestInit) =>
    request<T>(path, {
      ...init,
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  put: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, {
      ...init,
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  patch: <T>(path: string, body?: unknown, init?: ApiRequestInit) =>
    request<T>(path, {
      ...init,
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(path: string, body?: unknown, init?: ApiRequestInit) =>
    request<T>(path, { ...init, method: "DELETE", body: body !== undefined ? JSON.stringify(body) : undefined }),

  /** Download a JSON endpoint as a file (triggers browser save-as). */
  download: (path: string, fallbackFilename = "export.json", init?: RequestInit) =>
    saveDownload((headers) => apiFetch(path, { headers, ...init }), fallbackFilename),

  /** Download a POST endpoint as a file (useful for bulk exports). */
  downloadPost: (path: string, body: unknown, fallbackFilename = "export.bin") =>
    saveDownload(async (headers) => {
      const res = await apiFetch(path, { method: "POST", body: JSON.stringify(body), headers });
      showGenerationFallbackHeader(res);
      return res;
    }, fallbackFilename),

  /**
   * Stream an SSE endpoint. Returns an async iterable of all typed events. With `readFailureMessage`, a connection
   * that drops after the stream opened throws an Error with that message instead of the transport's own error; one
   * `signal` aborted still throws its AbortError.
   */
  streamEvents: async function* (
    path: string,
    body?: unknown,
    signal?: AbortSignal,
    options?: { disconnectOnResume?: boolean; resumeDisconnectGraceMs?: number; readFailureMessage?: string },
  ): AsyncGenerator<{ type: string; data: unknown } & Record<string, unknown>> {
    const res = await apiFetch(path, {
      method: "POST",
      // A route that also answers with plain JSON (Game's End session) streams only for this.
      headers: { Accept: "text/event-stream" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
    showGenerationFallbackHeader(res);

    if (!res.ok || !res.body) {
      let detail = `HTTP ${res.status}`;
      let payload: unknown;
      try {
        const text = await res.text();
        try {
          const json = JSON.parse(text) as Record<string, unknown>;
          payload = json;
          detail =
            (typeof json.error === "string" && json.error) ||
            (typeof json.message === "string" && json.message) ||
            text.slice(0, 200);
        } catch {
          detail = text.slice(0, 200) || detail;
        }
      } catch {
        /* couldn't read body */
      }
      // Carry the parsed body: pre-stream rejections (e.g. a spatial owner-turn
      // 409) put their machine-readable `code` there, and the generate catch
      // path forwards it into the synthesized capability event.
      throw new ApiError(res.status, detail, payload);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let completed = false;

    // A half-open socket can leave reader.read() pending forever, either after a
    // backgrounded tab resumes or while the page remains visible. Give a healthy
    // stream enough time to deliver content or the server's 15-second keepalive.
    const watchPendingRead = options?.disconnectOnResume === true && typeof document !== "undefined";
    const resumeDisconnectGraceMs = Math.max(0, options?.resumeDisconnectGraceMs ?? 20_000);
    let readPending = false;
    let rejectOnResume: ((error: Error) => void) | null = null;
    let resumeDisconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const resumeDisconnect = watchPendingRead
      ? new Promise<never>((_, reject) => {
          rejectOnResume = reject;
        })
      : null;
    const clearResumeDisconnectTimer = () => {
      if (resumeDisconnectTimer === null) return;
      clearTimeout(resumeDisconnectTimer);
      resumeDisconnectTimer = null;
    };
    const startResumeDisconnectTimer = () => {
      if (!readPending || document.visibilityState !== "visible" || resumeDisconnectTimer !== null) return;
      resumeDisconnectTimer = setTimeout(() => {
        resumeDisconnectTimer = null;
        rejectOnResume?.(new StreamResumeDisconnectError());
      }, resumeDisconnectGraceMs);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        clearResumeDisconnectTimer();
      } else {
        startResumeDisconnectTimer();
      }
    };
    if (watchPendingRead) document.addEventListener("visibilitychange", onVisibility);

    try {
      // A fallback chosen before the stream began is in the header; the reader gets it as the event a later one sends.
      const headerNotice = readGenerationFallbackHeader(res);
      if (headerNotice !== undefined) yield { type: "fallback_used", data: headerNotice };

      while (true) {
        const read = reader.read();
        readPending = true;
        if (watchPendingRead) startResumeDisconnectTimer();
        let result: ReadableStreamReadResult<Uint8Array>;
        try {
          result = resumeDisconnect ? await Promise.race([read, resumeDisconnect]) : await read;
        } catch (error) {
          if (options?.readFailureMessage && !signal?.aborted && !(error instanceof StreamResumeDisconnectError)) {
            throw new Error(options.readFailureMessage, { cause: error });
          }
          throw error;
        } finally {
          readPending = false;
          clearResumeDisconnectTimer();
        }
        const { done, value } = result;
        if (done) {
          completed = true;
          buffer += decoder.decode();
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const parsedBuffer = readSseDataPayloads(buffer);
        buffer = parsedBuffer.rest;

        for (const data of parsedBuffer.payloads) {
          if (data === "[DONE]") return;
          const parsed = parseSseJsonPayload(data);
          if (!parsed || typeof parsed.type !== "string") continue;
          if (parsed.type === "fallback_used") showGenerationFallbackToast(parsed.data);
          yield parsed as { type: string; data: unknown } & Record<string, unknown>;
          if (parsed.type === "error") return;
        }
      }

      for (const data of readSseDataPayloads(buffer, true).payloads) {
        if (data === "[DONE]") return;
        const parsed = parseSseJsonPayload(data);
        if (!parsed || typeof parsed.type !== "string") continue;
        if (parsed.type === "fallback_used") showGenerationFallbackToast(parsed.data);
        yield parsed as { type: string; data: unknown } & Record<string, unknown>;
        if (parsed.type === "error") return;
      }
    } finally {
      if (watchPendingRead) document.removeEventListener("visibilitychange", onVisibility);
      clearResumeDisconnectTimer();
      await releaseSseReader(reader, completed);
    }
  },

  /** Upload a file via multipart/form-data */
  upload: async <T>(path: string, formData: FormData): Promise<T> => {
    const res = await apiFetch(path, {
      method: "POST",
      body: formData,
    });
    showGenerationFallbackHeader(res);

    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: res.statusText }));
      throw new ApiError(res.status, getApiErrorMessage(body.error, res.statusText), body);
    }

    return res.json() as Promise<T>;
  },
};

/**
 * Posts to a long Game route as an event stream the server keeps alive (#10901, #10917, #10939): a reverse proxy that
 * closes a request with no answer, such as a Cloudflare Tunnel after 100 s, no longer cuts a long model call short. The
 * result is the last event; an error event throws the ApiError the plain JSON answer would have, its body (a refusal's
 * `issues`, say) as the payload. A stream that ends or drops without either throws `connectionClosed`; one `signal`
 * aborts throws the AbortError.
 */
export async function postGameStream<T>(
  path: string,
  body: unknown,
  connectionClosed: string,
  signal?: AbortSignal,
): Promise<T> {
  for await (const event of api.streamEvents(path, body, signal, { readFailureMessage: connectionClosed })) {
    if (event.type === "done") return event.data as T;
    if (event.type === "error") {
      const data = isJsonRecord(event.data) ? event.data : {};
      throw new ApiError(
        typeof event.status === "number" ? event.status : 500,
        getApiErrorMessage(data.error, ""),
        data,
      );
    }
  }
  throw new Error(connectionClosed);
}
