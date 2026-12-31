import { matchesMediaQuery } from "../hooks/use-match-media";

const STORAGE_KEY = "marinara-client-runtime-events";
const MAX_EVENTS = 16;
const EVENT_KINDS = [
  "page-start",
  "page-show",
  "page-hide",
  "visible",
  "hidden",
  "reload-requested",
  "chunk-error",
  "javascript-error",
  "promise-error",
  "render-error",
  "message-edited",
  "image-arrived",
] as const;
const RELOAD_REASONS = [
  "chunk-recovery",
  "version-update",
  "update-fallback",
  "settings-refresh",
  "render-recovery",
  "reset-ui",
  "capability-refresh",
  "server-restart",
] as const;
const ERROR_NAMES = [
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "EvalError",
  // What a thrown value is when it is no error and has no error's name.
  "Object",
  "Promise",
  "String",
  "Undefined",
  "Null",
  "Unknown",
] as const;
/** Names that only code gives: those of DOMExceptions and error classes, and Firefox's own exceptions. */
const ERROR_NAME = /^(?:[A-Z][A-Za-z0-9]{0,60}(?:Error|Exception)|NS_ERROR_[A-Z0-9_]{1,60})$/;
const COMPONENT = /^[\w$.]{1,60}$/;
export type ClientReloadReason = (typeof RELOAD_REASONS)[number];
type EventKind = (typeof EVENT_KINDS)[number];
type RuntimeEvent = {
  at: number;
  page: string;
  build: string;
  kind: EventKind;
  reason?: ClientReloadReason;
  error?: string;
  code?: number;
  reactCode?: number;
  component?: string;
  asset?: string;
  view?: [number, number, number, number];
};
let events: RuntimeEvent[] = [];
let page = "";
let build = "unavailable";
let storageAvailable = true;
let stopListening: (() => void) | null = null;
const seenErrors = new Set<string>();
// While the page is being torn down (a reload, leaving), Firefox fails the code still loading and the renders still
// running: those are not the app's errors, so they aren't kept (Firefox reviewer, FF2).
let unloading = false;
let unloadingTimer: ReturnType<typeof setTimeout> | undefined;
/** True while the page is being torn down (after pagehide or beforeunload): errors then are the teardown's. */
export function isPageUnloading() {
  return unloading;
}
function markUnloading(clearAfterMs?: number) {
  unloading = true;
  clearTimeout(unloadingTimer);
  // "Leave page?" can be answered with Stay: then the page goes on, and so does recording.
  if (clearAfterMs !== undefined) unloadingTimer = setTimeout(() => (unloading = false), clearAfterMs);
}

function isOneOf<T extends string>(value: unknown, choices: readonly T[]): value is T {
  return typeof value === "string" && choices.includes(value as T);
}

function isErrorName(value: unknown): value is string {
  return isOneOf(value, ERROR_NAMES) || (typeof value === "string" && ERROR_NAME.test(value));
}

/**
 * What a thrown value says about itself, and where React was (`componentStack`). The value need not be an Error: Firefox
 * throws exceptions of its own that are not one, and their JSON is `{}`. Reading a property can throw too.
 */
function readError(error: unknown, componentStack?: string | null) {
  const read = (get: () => unknown): unknown => {
    try {
      return get();
    } catch {
      return undefined;
    }
  };
  const readText = (key: string) => {
    const value = read(() => (error as Record<string, unknown>)[key]);
    return typeof value === "string" ? value : "";
  };
  const findAsset = (stack: string) => stack.match(/\/assets\/([a-zA-Z0-9_-]{1,100}\.js:\d{1,8}:\d{1,8})(?:\D|$)/)?.[1];
  const components = componentStack?.trim() ?? "";
  return {
    name: readText("name"),
    type: String(read(() => Object.prototype.toString.call(error).slice("[object ".length, -1)) ?? "Unknown"),
    message: typeof error === "string" ? error : readText("message"),
    code: read(() => (error as { code?: unknown }).code),
    // The first line is what failed. A production build shortens its name, but not the position of its code.
    component: /^(?:at )?([\w$.]+)(?:@| \(|$)/.exec(components.split("\n", 1)[0]!)?.[1],
    asset: findAsset(readText("stack")) ?? findAsset(components),
  };
}

/** The text of the error window: what was thrown, and in which component. */
export function describeRenderError(error: unknown, componentStack?: string | null): string {
  const { name, type, message, code, component, asset } = readError(error, componentStack);
  const isPlain = message && (error instanceof Error || typeof error === "string");
  const what = isPlain ? message : [name || type, message].filter(Boolean).join(": ");
  const codeText = code && /^(?:number|string)$/.test(typeof code) ? ` (${String(code)})` : "";
  const place = component ? `\nat ${component}${asset ? ` (${asset})` : ""}` : "";
  return `${what}${codeText}${place}`;
}

function parseEvent(value: unknown): RuntimeEvent | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Record<string, unknown>;
  if (
    typeof entry.at !== "number" ||
    !Number.isInteger(entry.at) ||
    entry.at < 0 ||
    entry.at > 8_640_000_000_000_000 ||
    typeof entry.page !== "string" ||
    !/^[a-z0-9-]{1,40}$/.test(entry.page) ||
    typeof entry.build !== "string" ||
    !/^[a-zA-Z0-9.+-]{1,80}$/.test(entry.build) ||
    !isOneOf(entry.kind, EVENT_KINDS)
  )
    return null;
  // Rebuild the object: never pass stored unknown fields through to the report.
  const result: RuntimeEvent = { at: entry.at, page: entry.page, build: entry.build, kind: entry.kind };
  if (isOneOf(entry.reason, RELOAD_REASONS)) result.reason = entry.reason;
  if (isErrorName(entry.error)) result.error = entry.error;
  if (typeof entry.code === "number" && Number.isInteger(entry.code) && Math.abs(entry.code) <= 0xffffffff)
    result.code = entry.code;
  if (typeof entry.component === "string" && COMPONENT.test(entry.component)) result.component = entry.component;
  if (
    typeof entry.reactCode === "number" &&
    Number.isInteger(entry.reactCode) &&
    entry.reactCode >= 0 &&
    entry.reactCode <= 100_000
  )
    result.reactCode = entry.reactCode;
  // Asset basenames/positions only: no URLs, query strings, raw messages or stacks.
  if (typeof entry.asset === "string" && /^[a-zA-Z0-9_-]{1,100}\.js:\d{1,8}:\d{1,8}$/.test(entry.asset))
    result.asset = entry.asset;
  if (
    Array.isArray(entry.view) &&
    entry.view.length === 4 &&
    entry.view.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1_000_000)
  )
    result.view = [...entry.view] as RuntimeEvent["view"];
  return result;
}

function readEvents(): RuntimeEvent[] {
  if (!storageAvailable) return events;
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    storageAvailable = false;
    return events;
  }
  try {
    // Ignore malformed/oversized records. Reconstruct through the allowlist so
    // unknown fields in storage can never leak into a copied support report.
    const parsed: unknown = raw && raw.length <= 16_384 ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(-MAX_EVENTS).flatMap((entry) => {
      const result = parseEvent(entry);
      return result ? [result] : [];
    });
  } catch {
    return [];
  }
}

function viewport(): RuntimeEvent["view"] {
  // Sample only on diagnostic events, never on a scroll/animation timer.
  const root = document.getElementById("root")?.getBoundingClientRect();
  return [
    Math.round(window.visualViewport?.height ?? window.innerHeight),
    Math.round(window.visualViewport?.offsetTop ?? 0),
    Math.round(root?.height ?? 0),
    Math.round(root?.top ?? 0),
  ];
}

function append(kind: EventKind, details: Partial<RuntimeEvent> = {}) {
  if (!page) return;
  try {
    const result = parseEvent({ ...details, at: Date.now(), page, build, kind, view: viewport() });
    if (!result) return;
    events = [...readEvents(), result].slice(-MAX_EVENTS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
    } catch {
      storageAvailable = false;
    }
  } catch {
    // Diagnostics must never break rendering, editing or an intentional reload.
  }
}

export function recordClientRuntimeEvent(kind: "message-edited" | "image-arrived") {
  append(kind);
}

export function recordClientReload(reason: ClientReloadReason) {
  append("reload-requested", { reason });
}

export function recordClientError(
  kind: "javascript-error" | "promise-error" | "render-error" | "chunk-error",
  error: unknown,
  componentStack?: string | null,
) {
  if (unloading) return;
  try {
    const { name, type, message, code, component, asset } = readError(error, componentStack);
    const reactCode = message.match(/Minified React error #(\d+)/)?.[1];
    const details = {
      error: [name, type].find(isErrorName) ?? "Unknown",
      ...(typeof code === "number" && code ? { code } : {}),
      ...(reactCode ? { reactCode: Number(reactCode) } : {}),
      ...(component ? { component } : {}),
      ...(asset ? { asset } : {}),
    };
    const signature = JSON.stringify([kind, details]);
    // A render/rejection loop must not become a synchronous storage-write loop.
    if (seenErrors.has(signature) || seenErrors.size >= MAX_EVENTS) return;
    seenErrors.add(signature);
    append(kind, details);
  } catch {
    // Error objects can have throwing custom properties; ignore them safely.
  }
}

/**
 * Bounded, local-only observations, not crash detection. Page IDs keep different
 * tabs distinguishable. A new page without a reload marker has an UNKNOWN cause.
 * ponytail: event-only history cannot identify an OS/GPU process kill or record
 * an already-dead renderer. Use a physical-device crash trace if events are silent.
 */
export function registerClientRuntimeDiagnostics(clientBuild: string) {
  if (stopListening) return stopListening;
  page = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  build = /^[a-zA-Z0-9.+-]{1,80}$/.test(clientBuild) ? clientBuild : "unavailable";
  storageAvailable = true;
  events = [];
  seenErrors.clear();
  const onError = (event: ErrorEvent) => recordClientError("javascript-error", event.error);
  const onRejection = (event: PromiseRejectionEvent) => recordClientError("promise-error", event.reason);
  const onPreloadError = (event: Event) =>
    recordClientError("chunk-error", (event as Event & { payload?: unknown }).payload);
  const onPageShow = () => {
    unloading = false;
    append("page-show");
  };
  const onPageHide = () => {
    markUnloading();
    append("page-hide");
  };
  const onBeforeUnload = () => markUnloading(3000);
  const onVisibility = () => append(document.visibilityState === "visible" ? "visible" : "hidden");
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  window.addEventListener("vite:preloadError", onPreloadError);
  window.addEventListener("pageshow", onPageShow);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("beforeunload", onBeforeUnload);
  document.addEventListener("visibilitychange", onVisibility);
  append("page-start");
  stopListening = () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("vite:preloadError", onPreloadError);
    window.removeEventListener("pageshow", onPageShow);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("beforeunload", onBeforeUnload);
    document.removeEventListener("visibilitychange", onVisibility);
    stopListening = null;
    page = "";
  };
  return stopListening;
}

export function getClientRuntimeDiagnostics() {
  const history = readEvents();
  const navigation = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  return {
    build,
    page,
    persistence: storageAvailable ? "local" : "unavailable",
    navigation: navigation ?? "unknown",
    standalone:
      matchesMediaQuery("(display-mode: standalone)") ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    // view = visual viewport height/offsetTop, root height/top, all in CSS px.
    view: viewport(),
    events: history,
  };
}

export type ClientRuntimeDiagnostics = ReturnType<typeof getClientRuntimeDiagnostics>;
