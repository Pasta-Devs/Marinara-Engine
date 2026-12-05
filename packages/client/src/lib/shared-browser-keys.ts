// ──────────────────────────────────────────────
// Browser-saved preferences that follow you to every device
//
// Most settings live in the UI store and reach the server through Settings sync (hooks/use-settings-sync.ts). A few
// preferences and "already seen" marks are saved by their own code straight into this browser's storage: the Home
// widgets, the Agents page's Gallery/List choice, recent colours, the AIO viewer's options, which tours and tips you
// have seen... A tester using one Engine from two PCs found those stayed behind (Dec 5). They now travel in the same
// settings save as `browserKeys`: what this browser has under these keys, exactly as saved.
//
// Left out on purpose (they belong to the device): window and pane sizes, drafts, where you were reading, sound and
// haptics, troubleshooting switches, search history, and anything a device works out for itself.
// ──────────────────────────────────────────────

/** Saved under exactly these names. */
const SHARED_KEYS = new Set([
  // Home: which widgets show, their order and their places on the grid.
  "marinara:home:widget-visibility:v2",
  "marinara:home:widget-order:v1",
  "marinara:home:widget-layout:v2",
  // Library pages' own view choices.
  "ov-org-view",
  "marinara.library.backgrounds.showVersions",
  // Game Mode: choose spends yourself.
  "marinara.combat.chooseSpends",
  // The colour picker's recent colours.
  "marinara:recent-colors",
  // The AIO prompt viewer's options.
  "kaio-settings",
  "kaio-pi-view",
  "kaio-pi-breaks",
  // The lorebook editor's Vectorize model.
  "marinara:lorebook-vectorize-connection-id",
  // Seen once, seen everywhere: What's new, the tours and walkthroughs, tips and one-time notices.
  "marinara:whats-new:seen-version",
  "marinara:guide-quests:v1",
  "marinara-walkthroughs-seen",
  "marinara:feature-tips:v1",
  "marinara:chibi-professor-mari-toast-seen",
  "marinara:advanced-memory-notified",
  "marinara_sidecar_prompted",
]);

/** Saved under a name that starts with one of these (one entry per preset). */
const SHARED_PREFIXES = ["marinara-setup-rating-remembered:", "marinara-setup-last-rating:"];

/** Bigger than any of these preferences needs: a corrupt or runaway value stays on its device. */
const MAX_VALUE_LENGTH = 200_000;

export function isSharedBrowserKey(key: string | null | undefined): key is string {
  return !!key && (SHARED_KEYS.has(key) || SHARED_PREFIXES.some((prefix) => key.startsWith(prefix)));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** What this browser has under the shared names. */
export function readSharedBrowserKeys(): Record<string, string> {
  const store = storage();
  const values: Record<string, string> = {};
  if (!store) return values;
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (!isSharedBrowserKey(key)) continue;
    const value = store.getItem(key);
    if (value !== null && value.length <= MAX_VALUE_LENGTH) values[key] = value;
  }
  return values;
}

let applying = false;

/**
 * Takes another device's values: each shared name gets its value, and a shared name it doesn't have is removed here
 * (it was switched off there). Other windows of the Engine and this window's listeners hear it as a storage change.
 * Returns whether anything changed.
 */
export function applySharedBrowserKeys(incoming: unknown): boolean {
  const store = storage();
  if (!store || !incoming || typeof incoming !== "object" || Array.isArray(incoming)) return false;
  const values = Object.fromEntries(
    Object.entries(incoming as Record<string, unknown>).filter(
      (entry): entry is [string, string] =>
        isSharedBrowserKey(entry[0]) && typeof entry[1] === "string" && entry[1].length <= MAX_VALUE_LENGTH,
    ),
  );
  const current = readSharedBrowserKeys();
  const changes: Array<[string, string | null, string | null]> = [];
  for (const [key, value] of Object.entries(values)) {
    if (current[key] !== value) changes.push([key, current[key] ?? null, value]);
  }
  for (const key of Object.keys(current)) {
    if (!(key in values)) changes.push([key, current[key]!, null]);
  }
  if (!changes.length) return false;
  applying = true;
  try {
    for (const [key, , value] of changes) {
      try {
        if (value === null) store.removeItem(key);
        else store.setItem(key, value);
      } catch {
        // Full storage: this one stays as it was.
      }
    }
  } finally {
    applying = false;
  }
  for (const [key, oldValue, newValue] of changes) {
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue, storageArea: store }));
  }
  return true;
}

let watching = false;
const listeners = new Set<() => void>();

/**
 * Calls `onChange` whenever this window (or another window of the Engine on this device) saves under a shared name,
 * except while another device's values are being taken.
 */
export function watchSharedBrowserKeys(onChange: () => void): () => void {
  listeners.add(onChange);
  if (!watching && typeof window !== "undefined" && typeof Storage !== "undefined") {
    watching = true;
    const notify = (key: string | null) => {
      if (!applying && isSharedBrowserKey(key)) for (const listener of listeners) listener();
    };
    // Each place that saves these calls localStorage itself; one wrapper hears them all without touching each one.
    const prototype = Storage.prototype;
    const setItem = prototype.setItem;
    const removeItem = prototype.removeItem;
    prototype.setItem = function (this: Storage, key: string, value: string) {
      setItem.call(this, key, value);
      if (this === storage()) notify(key);
    };
    prototype.removeItem = function (this: Storage, key: string) {
      removeItem.call(this, key);
      if (this === storage()) notify(key);
    };
    window.addEventListener("storage", (event) => {
      // Our own announcements are synthetic (isTrusted false); only another window's real saves count.
      if (event.isTrusted && event.storageArea === storage()) notify(event.key);
    });
  }
  return () => {
    listeners.delete(onChange);
  };
}

const LOCAL_UPDATED_AT_KEY = "marinara-engine-ui-updated-at";
const MERGED_ONCE_KEY = "marinara:shared-browser-keys:merged";

/**
 * Before the first paint: takes the shared values when the server's settings are newer than this browser's, so a
 * tour or What's new you already saw on another device doesn't open here first. Gives up after `timeoutMs` (the app
 * then starts with what this browser has; Settings sync takes them a moment later).
 */
/**
 * The server's shared keys, applied. Until this browser's own keys have reached the server once, it keeps the ones
 * only it has (and says so, so they are sent); after that it follows the server, removals included.
 */
export function applyServerBrowserKeys(incoming: unknown): { keptLocal: boolean } {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return { keptLocal: false };
  const server = incoming as Record<string, unknown>;
  if (storage()?.getItem(MERGED_ONCE_KEY) === "1") {
    applySharedBrowserKeys(server);
    return { keptLocal: false };
  }
  const local = readSharedBrowserKeys();
  const keptLocal = Object.keys(local).some((key) => !(key in server));
  applySharedBrowserKeys({ ...local, ...server });
  return { keptLocal };
}

/** This browser's keys are on the server now: from here on it follows the server. */
export function markSharedBrowserKeysMerged(): void {
  try {
    storage()?.setItem(MERGED_ONCE_KEY, "1");
  } catch {
    // Full storage: the next start merges again, which loses nothing.
  }
}

export async function preloadSharedBrowserKeys(timeoutMs = 1_200): Promise<void> {
  try {
    const { api } = await import("./api-client");
    const data = await Promise.race([
      api.get<{ value?: string | null }>("/app-settings/ui"),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (!data?.value) return;
    const parsed = JSON.parse(data.value) as { __updatedAt?: unknown; browserKeys?: unknown };
    const serverAt = typeof parsed.__updatedAt === "number" ? parsed.__updatedAt : null;
    const localAt = Number.parseInt(storage()?.getItem(LOCAL_UPDATED_AT_KEY) ?? "", 10);
    if (serverAt === null || (Number.isFinite(localAt) && localAt >= serverAt)) return;
    const incoming = parsed.browserKeys;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return;
    applyServerBrowserKeys(incoming);
  } catch {
    // Offline, slow or an older server: start with this browser's values.
  }
}
