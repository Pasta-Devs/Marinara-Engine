import { requestTimeoutSignal } from "./api-client";
import { recordClientReload, type ClientReloadReason } from "./client-runtime-diagnostics";

type ForceRefreshSpaOptions = {
  queryParamKey?: string;
  queryParamValue?: string;
  reason?: ClientReloadReason;
};

export function reloadBrowser(reason: ClientReloadReason) {
  recordClientReload(reason);
  window.location.reload();
}

async function getServiceWorkerRegistrations() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return [] as ServiceWorkerRegistration[];
  }

  try {
    return await navigator.serviceWorker.getRegistrations();
  } catch {
    return [] as ServiceWorkerRegistration[];
  }
}

function replaceCurrentUrl(queryParamKey: string, queryParamValue: string) {
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set(queryParamKey, queryParamValue);
  window.location.replace(nextUrl.toString());
}

export async function clearBrowserRuntimeCaches() {
  if (typeof window === "undefined") {
    return;
  }

  const registrations = await getServiceWorkerRegistrations();
  await Promise.allSettled(registrations.map((registration) => registration.unregister()));

  if (!("caches" in window)) {
    return;
  }

  const cacheKeys = await caches.keys();
  await Promise.allSettled(cacheKeys.map((cacheKey) => caches.delete(cacheKey)));
}

export async function forceRefreshSpa({
  queryParamKey = "spa_refresh",
  queryParamValue = Date.now().toString(),
  reason = "settings-refresh",
}: ForceRefreshSpaOptions = {}) {
  await clearBrowserRuntimeCaches();
  recordClientReload(reason);
  replaceCurrentUrl(queryParamKey, queryParamValue);
}

const PRELOAD_RECOVERY_AT_KEY = "mari-preload-recovery-at";
const PRELOAD_RECOVERY_COOLDOWN_MS = 20_000;
/** How long the server has to answer before it counts as unreachable. */
const SERVER_ANSWER_LIMIT_MS = 5_000;
const SERVER_ASK_INTERVAL_MS = 3_000;
/** A page still here this long after its reload began was kept by the person (unsaved edits ask before leaving). */
const RELOAD_ABANDONED_MS = 10_000;

/**
 * Where the recovery from a script that failed to load stands: the server is being asked (or the page is about to
 * reload), or it gave no answer. Null: there is no recovery, so the error itself shows.
 */
type MissingScriptRecovery = "asking" | "unreachable" | null;
let missingScriptRecovery: MissingScriptRecovery = null;
const missingScriptErrors = new Set<unknown>();
const missingScriptListeners = new Set<() => void>();

function setMissingScriptRecovery(next: MissingScriptRecovery) {
  missingScriptRecovery = next;
  for (const listener of missingScriptListeners) listener();
}

export function subscribeMissingScriptRecovery(listener: () => void) {
  missingScriptListeners.add(listener);
  return () => void missingScriptListeners.delete(listener);
}

/** The recovery behind `error`; null for an error that is not a script that failed to load. */
export function getMissingScriptRecovery(error: unknown): MissingScriptRecovery {
  return missingScriptErrors.has(error) ? missingScriptRecovery : null;
}

/** Whether the server answers at all. A 401, a 503 or a redirect to a sign-in page is an answer too. */
async function serverAnswers(): Promise<boolean> {
  try {
    // /api/health needs no sign-in.
    await fetch("/api/health", {
      cache: "no-store",
      redirect: "manual",
      signal: requestTimeoutSignal(SERVER_ANSWER_LIMIT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

function reloadedForMissingScriptRecently(): boolean {
  try {
    const lastAt = Number(sessionStorage.getItem(PRELOAD_RECOVERY_AT_KEY) ?? "0");
    return Number.isFinite(lastAt) && Date.now() - lastAt < PRELOAD_RECOVERY_COOLDOWN_MS;
  } catch {
    return false;
  }
}

/** False when the browser keeps no session storage: nothing would then stop a broken build from reloading again. */
function rememberMissingScriptReload(): boolean {
  try {
    sessionStorage.setItem(PRELOAD_RECOVERY_AT_KEY, Date.now().toString());
    return true;
  } catch {
    return false;
  }
}

/** Resolves once the server answers again: asked every few seconds, and at once when the tab shows or is back online. */
function waitForServer(): Promise<void> {
  return new Promise((resolve) => {
    const waiting = new AbortController();
    const ask = async () => {
      // The cooldown holds here too, so a server that comes and goes cannot make the page reload in a loop.
      if (reloadedForMissingScriptRecently() || !(await serverAnswers())) return;
      clearInterval(timer);
      waiting.abort();
      resolve();
    };
    const timer = setInterval(() => void ask(), SERVER_ASK_INTERVAL_MS);
    window.addEventListener("online", () => void ask(), { signal: waiting.signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "visible") void ask();
      },
      { signal: waiting.signal },
    );
  });
}

async function recoverMissingScript() {
  setMissingScriptRecovery("asking");
  if (await serverAnswers()) {
    if (reloadedForMissingScriptRecently() || !rememberMissingScriptReload()) {
      setMissingScriptRecovery(null);
      return;
    }
  } else {
    setMissingScriptRecovery("unreachable");
    await waitForServer();
    rememberMissingScriptReload();
  }
  try {
    await forceRefreshSpa({ queryParamKey: "chunk_reload", reason: "chunk-recovery" });
  } catch {
    // Cache clearing failed; attempt a plain reload as a last resort.
    reloadBrowser("chunk-recovery");
  }
  // The page stays as it is until it is gone: scripts that the reload cuts off fail too, and are no news.
  await new Promise((resolve) => setTimeout(resolve, RELOAD_ABANDONED_MS));
  setMissingScriptRecovery(null);
}

/**
 * Recover from a failed dynamic import, a lazy screen whose script does not load. Vite dispatches a
 * `vite:preloadError` window event for it. Either a newer build replaced the hashed file the running page still
 * references, or the server cannot be reached, so the server is asked first:
 * - It answers: reload the way the version-skew path does, so the browser fetches the current build's assets. A short
 *   cooldown keeps a broken build, or a page that needs the same script right after the reload, from reloading in a
 *   loop: the error then stays on screen.
 * - It does not: a reload would replace Marinara with the browser's own error page. AppRecoveryBoundary says that the
 *   server can't be reached, and the page reloads once the server answers again.
 *
 * The event is never prevented, so the import fails with the error it had. AppRecoveryBoundary knows it by that error
 * and shows no error text while the server is asked.
 */
export function registerPreloadErrorRecovery() {
  if (typeof window === "undefined") {
    return;
  }

  let recovery: Promise<void> | null = null;
  window.addEventListener("vite:preloadError", (event: Event) => {
    missingScriptErrors.add((event as Event & { payload?: unknown }).payload);
    recovery ??= recoverMissingScript().finally(() => {
      recovery = null;
    });
  });
}
