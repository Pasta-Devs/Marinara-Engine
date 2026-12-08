// ──────────────────────────────────────────────
// Docked windows: where a dragged window would land
//
// Read from the page itself: the dock row (chat + columns), the chat, and each docked pane with its tab row.
//   • over a tab row: a tab there, before the tab under the pointer
//   • over a docked window: its top part stacks above, its bottom part below, its middle adds a tab
//   • the screen edge, the chat's edge or the sidebar beyond it: dock on that side
// ──────────────────────────────────────────────
import { useWindowDockStore, type DockDropTarget } from "../../../stores/window-dock.store";

const EDGE_PX = 48;
const STACK_BAND = 0.28;

function inside(rect: DOMRect, x: number, y: number, slack = 0) {
  return x >= rect.left - slack && x <= rect.right + slack && y >= rect.top - slack && y <= rect.bottom + slack;
}

function soleWindow(pane: Element, windowId: string) {
  const tabs = pane.querySelectorAll("[data-dock-tab]");
  return tabs.length === 1 && tabs[0]?.getAttribute("data-dock-tab") === windowId;
}

export function computeDockTarget(x: number, y: number, windowId: string): DockDropTarget | null {
  const row = document.querySelector<HTMLElement>("[data-dock-row]");
  const chat = row?.querySelector<HTMLElement>("[data-dock-chat]");
  if (!row || !chat) return null;
  const rowRect = row.getBoundingClientRect();
  if (y < rowRect.top || y > rowRect.bottom) return null;

  for (const strip of row.querySelectorAll<HTMLElement>("[data-dock-tabs]")) {
    const rect = strip.getBoundingClientRect();
    if (!inside(rect, x, y, 4)) continue;
    const paneId = strip.dataset.dockTabs!;
    let index = 0;
    for (const tab of strip.querySelectorAll<HTMLElement>("[data-dock-tab]")) {
      const tabRect = tab.getBoundingClientRect();
      if (x > tabRect.left + tabRect.width / 2) index += 1;
    }
    return { kind: "tab", paneId, index };
  }

  for (const pane of row.querySelectorAll<HTMLElement>("[data-dock-pane]")) {
    const rect = pane.getBoundingClientRect();
    if (!inside(rect, x, y)) continue;
    if (soleWindow(pane, windowId)) return null;
    const paneId = pane.dataset.dockPane!;
    const rel = (y - rect.top) / Math.max(1, rect.height);
    if (rel < STACK_BAND) return { kind: "stack", paneId, where: "above" };
    if (rel > 1 - STACK_BAND) return { kind: "stack", paneId, where: "below" };
    return { kind: "tab", paneId };
  }

  const chatRect = chat.getBoundingClientRect();
  if (x <= rowRect.left + EDGE_PX || (x >= chatRect.left && x <= chatRect.left + EDGE_PX))
    return { kind: "side", side: "left" };
  if (x >= rowRect.right - EDGE_PX || (x <= chatRect.right && x >= chatRect.right - EDGE_PX))
    return { kind: "side", side: "right" };
  // Beyond the row: over the Chats | Library sidebar, which means that side.
  if (x > rowRect.right) return { kind: "side", side: "right" };
  if (x < rowRect.left) return { kind: "side", side: "left" };
  return null;
}

function sameTarget(a: DockDropTarget | null, b: DockDropTarget | null) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function moveDockDrag(windowId: string, point: { x: number; y: number }, fromTab: boolean) {
  const store = useWindowDockStore.getState();
  if (!store.available) return;
  const target = computeDockTarget(point.x, point.y, windowId);
  const current = store.drag;
  if (current && current.windowId === windowId && sameTarget(current.target, target) && !fromTab) {
    return;
  }
  store.setDrag({ windowId, fromTab, x: point.x, y: point.y, target });
}

/** Ends the drag and says where it landed (null: nowhere to dock). */
export function endDockDrag(): DockDropTarget | null {
  const store = useWindowDockStore.getState();
  const target = store.drag?.target ?? null;
  if (store.drag) store.setDrag(null);
  return target;
}

export function cancelDockDrag() {
  const store = useWindowDockStore.getState();
  if (store.drag) store.setDrag(null);
}
