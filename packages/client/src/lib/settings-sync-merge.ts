// ──────────────────────────────────────────────
// Settings sync: a push sends only what this device changed
// ──────────────────────────────────────────────
// QC panel 6 p9-01: a device pushed its whole settings blob, so a phone that changed its Visual style also sent back
// the Dark scheme it still had, over the Light the computer had just chosen. Each device now remembers the copy it
// last agreed with the server (its base). A push takes the server's current copy and lays over it only the settings
// this device changed since that base; the server's newer values for everything else come back to this device.
// Changes to different settings on two devices both survive, and the same setting ends with the latest change.

/** Same value, whatever order an object's keys were written in. */
export function sameSettingValue(a: unknown, b: unknown): boolean {
  return stableJson(a) === stableJson(b);
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  );
}

/**
 * `merged`: what to send (the server's copy with this device's changes on top). `incoming`: the server's values
 * for settings this device did not change and has differently, to apply here.
 */
export function mergeSyncedChanges<T extends Record<string, unknown>>(
  server: Record<string, unknown>,
  local: T,
  base: Record<string, unknown>,
): { merged: T; incoming: Partial<T> } {
  const merged: Record<string, unknown> = { ...server };
  const incoming: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(local)) {
    const changedHere = !(key in base) || !sameSettingValue(value, base[key]);
    if (changedHere || !(key in server)) {
      merged[key] = value;
    } else if (!sameSettingValue(server[key], value)) {
      incoming[key] = server[key];
    }
  }
  return { merged: merged as T, incoming: incoming as Partial<T> };
}

const SYNC_BASE_KEY = "marinara-engine-ui-sync-base";

export function readSyncBase(): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SYNC_BASE_KEY) ?? "null") as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function writeSyncBase(settings: Record<string, unknown>): void {
  try {
    window.localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(settings));
  } catch {
    // Full or blocked storage: the next push sends the whole copy, as before.
  }
}
