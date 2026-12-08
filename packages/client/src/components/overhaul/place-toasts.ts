// ──────────────────────────────────────────────
// UI overhaul: a page change clears the last page's toasts
//
// "Duplicated Default" or "Updated 1 chat" stayed up on the next page, where they read as being about it (QC panel
// 5, L6). When the page on screen changes (a tab, Home, a Library section, the Docs; the same places Back steps
// through), toasts from before it are dismissed. Kept: a toast shown in the last moment (the change it reports may be
// what opened this page, like a new character's editor), one still working (loading), and lasting ones (an update
// ready to install), which stay until they are dealt with.
// ──────────────────────────────────────────────
import { toast } from "sonner";
import { useChatStore } from "../../stores/chat.store";
import { useOverhaulStore } from "../../stores/overhaul.store";
import { useUIStore } from "../../stores/ui.store";
import { placeKey } from "../../lib/navigation-keys";
import { historyPlaceNow } from "./place-history";
import { toastsLeftBehind } from "../../lib/page-toasts";

/** Starts watching page changes. Returns the cleanup. */
export function watchPlaceToasts(): () => void {
  const firstSeen = new Map<string | number, number>();
  let lastKey = placeKey(historyPlaceNow());
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    // One tap can change several stores (close the editor, then open the chat): judge where it settles.
    queueMicrotask(() => {
      queued = false;
      const now = performance.now();
      const toasts = toast.getToasts();
      const live = new Set<string | number>();
      for (const entry of toasts) {
        live.add(entry.id);
        if (!firstSeen.has(entry.id)) firstSeen.set(entry.id, now);
      }
      for (const id of firstSeen.keys()) if (!live.has(id)) firstSeen.delete(id);
      const key = placeKey(historyPlaceNow());
      if (key === lastKey) return;
      lastKey = key;
      for (const entry of toastsLeftBehind(toasts, firstSeen, now)) toast.dismiss(entry.id);
    });
  };
  const unsubscribers = [useUIStore.subscribe(check), useOverhaulStore.subscribe(check), useChatStore.subscribe(check)];
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
