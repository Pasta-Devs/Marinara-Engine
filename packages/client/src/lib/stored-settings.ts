// Settings this browser keeps for itself in localStorage. Storage can be missing, blocked (private windows, strict
// privacy settings) or full, so a read that fails gives "nothing saved" and a write that fails is dropped: callers
// only choose what to show instead. With the calls in one place, a native shell that keeps settings its own way has
// one module to replace.

/** The text saved under `key`, or null when nothing is saved or storage cannot be read. */
export function readStoredText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The value saved as JSON under `key`, or undefined when nothing is saved, it is not JSON or storage cannot be read. */
export function readStoredJson(key: string): unknown {
  const raw = readStoredText(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Saves `value` under `key`; nothing happens when storage refuses it. */
export function writeStoredText(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Blocked or full: the setting lasts for this visit only.
  }
}

/** Saves `value` as JSON under `key`; nothing happens when storage refuses it. */
export function writeStoredJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Blocked or full: the setting lasts for this visit only.
  }
}

/** Forgets what is saved under `key`. */
export function removeStoredValue(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Blocked: there is nothing this browser can forget.
  }
}
