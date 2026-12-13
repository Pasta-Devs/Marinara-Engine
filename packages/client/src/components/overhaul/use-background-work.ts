// What the Engine is doing that nobody is waiting on (reading pictures, downloads, memory upkeep...), for the top
// bar's "Working" chip. One long poll for the whole page: the server answers when the list changes, or every 25 s.
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "../../lib/api-client";

export type BackgroundWorkKind =
  | "background-pictures"
  | "sticker-pictures"
  | "asset-pictures"
  | "file-pages"
  | "lorebook-vectors"
  | "memory-upkeep"
  | "download"
  | "image-generation"
  | "video-generation"
  | "addon"
  | "local-model"
  | "autonomous-message"
  | "conversation-summaries"
  | "backup"
  | "engine-update"
  | "package-install";

export interface BackgroundWorkItem {
  id: string;
  kind: BackgroundWorkKind;
  label?: string;
  using?: string;
  done?: number;
  total?: number;
  startedAt: number;
  canPause: boolean;
  /** Pause ends the job for good (a picture or video being made): the list says Stop. */
  stops?: boolean;
  chatId?: string;
  /** "waiting": not started yet, waiting for its turn. "reply-waiting": a reply waits behind this work. */
  state?: "waiting" | "reply-waiting";
  running?: number;
  queued?: number;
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

/** Work shorter than this never shows: the chip must not blink for a quick call. Counted from when this page first
 *  heard of the job, so a server clock that differs from the device's does not matter. */
const SHOW_AFTER_MS = 2_000;
const firstSeen = new Map<string, number>();

/** The jobs running now, oldest first, once each has run for a moment. */
export function useBackgroundWork(): BackgroundWorkItem[] {
  const items = useSyncExternalStore(
    subscribe,
    () => snapshot.items,
    () => EMPTY.items,
  );
  const [, setTick] = useState(0);
  const now = Date.now();
  for (const id of firstSeen.keys()) if (!items.some((item) => item.id === id)) firstSeen.delete(id);
  for (const item of items) if (!firstSeen.has(item.id)) firstSeen.set(item.id, now);
  const youngest = Math.max(0, ...items.map((item) => firstSeen.get(item.id)! + SHOW_AFTER_MS - now));
  useEffect(() => {
    if (youngest <= 0) return;
    const timer = window.setTimeout(() => setTick((tick) => tick + 1), youngest + 50);
    return () => window.clearTimeout(timer);
  }, [youngest, items]);
  return items.filter((item) => now - firstSeen.get(item.id)! >= SHOW_AFTER_MS);
}

export async function pauseBackgroundWork(id: string) {
  await api.post(`/background-work/${encodeURIComponent(id)}/pause`, {});
}
