// Search (Ctrl+K) opens a background by name (QC panel 7 p2-14): the Backgrounds page may not be mounted yet, so the
// picture to open waits here until the page has loaded its list and takes it.

let pendingId: string | null = null;
const listeners = new Set<() => void>();

export function requestBackgroundOpen(id: string) {
  pendingId = id;
  for (const listener of listeners) listener();
}

/** The waiting picture's id, left in place until the page that found it calls `clearBackgroundOpenRequest`. */
export function pendingBackgroundOpen(): string | null {
  return pendingId;
}

export function clearBackgroundOpenRequest() {
  pendingId = null;
}

export function subscribeBackgroundOpenRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
