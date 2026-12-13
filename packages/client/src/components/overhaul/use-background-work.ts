// What the Engine is doing that nobody is waiting on (reading pictures, downloads, memory upkeep...), for the top
// bar's "Working" chip. One long poll for the whole page: the server answers when the list changes, or every 25 s.
import { useSyncExternalStore } from "react";
import { api } from "../../lib/api-client";

export type BackgroundWorkKind =
  | "background-pictures"
  | "sticker-pictures"
  | "asset-pictures"
  | "file-pages"
  | "lorebook-vectors"
  | "memory-upkeep"
  | "download";

export interface BackgroundWorkItem {
  id: string;
  kind: BackgroundWorkKind;
  label?: string;
  using?: string;
  done?: number;
  total?: number;
  startedAt: number;
  canPause: boolean;
  chatId?: string;
}

type Snapshot = { version: number; items: BackgroundWorkItem[] };

const EMPTY: Snapshot = { version: -1, items: [] };
let snapshot = EMPTY;
const listeners = new Set<() => void>();
let running = false;

async function poll() {
  if (running) return;
  running = true;
  try {
    while (listeners.size > 0) {
      // A hidden tab stops asking; it asks at once when it shows again.
      if (document.visibilityState === "hidden") {
        await new Promise<void>((resolve) =>
          document.addEventListener("visibilitychange", () => resolve(), { once: true }),
        );
        continue;
      }
      try {
        const next = await api.get<Snapshot>(`/background-work?after=${snapshot.version}`);
        if (next.version !== snapshot.version) {
          snapshot = next;
          for (const listener of listeners) listener();
        }
      } catch {
        // The server restarting or offline: try again shortly.
        await new Promise((resolve) => window.setTimeout(resolve, 5000));
      }
    }
  } finally {
    running = false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void poll();
  return () => listeners.delete(listener);
}

/** The jobs running now, oldest first. */
export function useBackgroundWork(): BackgroundWorkItem[] {
  return useSyncExternalStore(
    subscribe,
    () => snapshot.items,
    () => EMPTY.items,
  );
}

export async function pauseBackgroundWork(id: string) {
  await api.post(`/background-work/${encodeURIComponent(id)}/pause`, {});
}
