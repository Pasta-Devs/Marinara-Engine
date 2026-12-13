// ──────────────────────────────────────────────
// Docked windows: what drags, drops and menus do
//
// Every way of docking (dragging a window or a tab, the menus, Chat settings) goes through `dockToSide` or
// `dropOnTarget`, so one room check decides between a new column and stacking. Each change offers Undo.
// ──────────────────────────────────────────────
import { toast } from "sonner";
import { translate } from "../../../localization/i18n";
import {
  defaultDockColumnWidth,
  dockAsTab,
  dockBySide,
  dockChatMinWidth,
  dockInNewColumn,
  dockRoom,
  dockStacked,
  findDockPane,
  findDockPlacement,
  removeDockedWindow,
  sideColumns,
  type DockSide,
} from "../../../lib/window-dock-layout";
import {
  readDockChatWidth,
  selectShownDockLayout,
  useWindowDockStore,
  type DockDropTarget,
} from "../../../stores/window-dock.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../../stores/floating-window.store";
import { useOverhaulStore } from "../../../stores/overhaul.store";
import { OV_CHAT_MIN_WIDTH } from "../../../hooks/use-chat-settings-reflow";

/** Chat settings remembers docked vs floating in its own setting (Chat settings → Edit), which the dock follows. */
function rememberChatSettingsPlace(windowId: string, floating: boolean) {
  if (windowId !== CHAT_SETTINGS_WINDOW_ID) return;
  const overhaul = useOverhaulStore.getState();
  if (overhaul.chatSettingsFloating !== floating) overhaul.setChatSettingsFloating(floating);
}

export function dockWindowName(windowId: string): string {
  return useWindowDockStore.getState().windows[windowId]?.name ?? windowId;
}

function paneName(paneId: string): string {
  const state = useWindowDockStore.getState();
  const pane = findDockPane(selectShownDockLayout(state), paneId)?.pane;
  return pane ? dockWindowName(pane.active) : "";
}

export function undoDock() {
  if (useWindowDockStore.getState().undo()) toast(translate("window.dock.undone"));
  else toast(translate("window.dock.nothingToUndo"));
}

function announce(message: string) {
  toast(message, {
    id: "window-dock",
    action: { label: translate("window.dock.undo"), onClick: () => void useWindowDockStore.getState().undo() },
  });
}

/** What docking on `side` would do now: a column of some width, or stacking with a docked window. */
export function describeSideDock(side: DockSide): { label: string; width: number | null } {
  const state = useWindowDockStore.getState();
  const shown = selectShownDockLayout(state);
  const room = dockRoom(shown, side, readDockChatWidth(state), dockChatMinWidth(window.innerWidth));
  if (room.newColumnWidth !== null) {
    return {
      label: translate(side === "left" ? "window.dock.hintLeft" : "window.dock.hintRight"),
      width: room.newColumnWidth,
    };
  }
  const name = room.fallback ? paneName(room.fallback.paneId) : "";
  return {
    label: translate(room.fallback?.how === "tab" ? "window.dock.hintNoRoomTab" : "window.dock.hintNoRoomStack", {
      name,
    }),
    width: null,
  };
}

/** Docks a window on a side: a new column when the chat keeps its room, else stacked with the last window there. */
export function dockToSide(windowId: string, side: DockSide, options?: { quiet?: boolean }) {
  const state = useWindowDockStore.getState();
  const shown = selectShownDockLayout(state);
  const room = dockRoom(shown, side, readDockChatWidth(state), dockChatMinWidth(window.innerWidth));
  const name = dockWindowName(windowId);
  const fallbackName = room.fallback ? paneName(room.fallback.paneId) : "";
  state.setLayout(dockBySide(state.layout, windowId, side, room), { undoable: !options?.quiet });
  state.setFloated(windowId, false);
  rememberChatSettingsPlace(windowId, false);
  if (options?.quiet) return;
  if (room.newColumnWidth !== null) announce(translate("window.dock.docked", { name }));
  else if (room.fallback?.how === "tab") announce(translate("window.dock.noRoomTabbed", { name, other: fallbackName }));
  else announce(translate("window.dock.noRoomStacked", { name, other: fallbackName }));
}

export function dropOnTarget(windowId: string, target: DockDropTarget) {
  rememberChatSettingsPlace(windowId, false);
  useWindowDockStore.getState().setFloated(windowId, false);
  if (target.kind === "side") {
    dockToSide(windowId, target.side);
    return;
  }
  const state = useWindowDockStore.getState();
  const name = dockWindowName(windowId);
  const other = paneName(target.paneId);
  if (target.kind === "stack") {
    state.setLayout(dockStacked(state.layout, windowId, target.paneId, target.where));
    announce(
      translate(target.where === "above" ? "window.dock.stackedAbove" : "window.dock.stackedBelow", { name, other }),
    );
    return;
  }
  const before = findDockPlacement(state.layout, windowId);
  state.setLayout(dockAsTab(state.layout, windowId, target.paneId, target.index));
  // Reordering tabs in their own row needs no message.
  if (before?.pane.id !== target.paneId) announce(translate("window.dock.tabbed", { name, other }));
}

/** Makes a docked window float again, its title bar under the pointer when there is one. */
export function floatDockedWindow(windowId: string, point?: { x: number; y: number }) {
  const state = useWindowDockStore.getState();
  if (!findDockPlacement(state.layout, windowId)) return;
  const windows = useFloatingWindowStore.getState();
  const saved = windows.layouts[windowId];
  if (point) {
    const width = saved?.width ?? 420;
    const height = saved?.height ?? 480;
    windows.saveLayout(windowId, {
      ...saved,
      pinned: saved?.pinned ?? false,
      locked: false,
      width,
      height,
      x: Math.max(8, Math.min(window.innerWidth - width - 8, point.x - Math.min(120, width / 2))),
      y: Math.max(8, point.y - 16),
      minimized: false,
    });
  }
  // Floated from its menu or from inside it, focus stays with the window: it used to drop to the page's hidden
  // title as the window moved out of the dock (QC panel 6 p6-04).
  const active = document.activeElement;
  const focusWasHere =
    active instanceof Element && active.closest(`[data-window="${CSS.escape(windowId)}"], [role="menu"]`) !== null;
  state.setLayout(removeDockedWindow(state.layout, windowId));
  state.setFloated(windowId, true);
  rememberChatSettingsPlace(windowId, true);
  announce(translate("window.dock.floating", { name: dockWindowName(windowId) }));
  if (focusWasHere) keepFocusInWindow(windowId);
}

/** Puts focus on the window once it is drawn again, unless focus already went into it. */
function keepFocusInWindow(windowId: string) {
  let frames = 10;
  const step = () => {
    const element = document.querySelector<HTMLElement>(`[data-window="${CSS.escape(windowId)}"]:not([hidden])`);
    if (element?.contains(document.activeElement)) return;
    if (element && element.getClientRects().length > 0) {
      element.focus({ preventScroll: true });
      return;
    }
    if (frames-- > 0) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function isDocked(windowId: string): boolean {
  return findDockPlacement(useWindowDockStore.getState().layout, windowId) !== null;
}

/**
 * Where docked Chat settings goes on a computer: a column on the right when there is room for one (or into the right
 * column already there), else the side pane it has always had, which takes the Library's place.
 */
export function chatSettingsUsesDock(state: WindowDockStateLike = useWindowDockStore.getState()): boolean {
  if (!state.available) {
    openDecision = null;
    return false;
  }
  if (findDockPlacement(state.layout, CHAT_SETTINGS_WINDOW_ID)) return true;
  if (useOverhaulStore.getState().chatSettingsFloating) return false;
  // Decided once as it opens: the room the Library leaves when the side pane closes it must not flip it over.
  const open = useFloatingWindowStore.getState().open[CHAT_SETTINGS_WINDOW_ID] === true;
  if (!open) openDecision = null;
  else if (openDecision !== null) return openDecision;
  const shown = selectShownDockLayout(state);
  const fits =
    sideColumns(shown, "right").length > 0 ||
    dockRoom(shown, "right", readDockChatWidth(state), dockChatMinWidth(window.innerWidth)).newColumnWidth !== null;
  if (open) openDecision = fits;
  return fits;
}
let openDecision: boolean | null = null;

/**
 * Chat settings set to docked (its default) opens in the dock when `chatSettingsUsesDock` says so; switched to
 * floating in its Edit view it leaves the dock, and switched back it returns.
 */
export function syncChatSettingsDock() {
  const id = CHAT_SETTINGS_WINDOW_ID;
  const state = useWindowDockStore.getState();
  if (!state.available || !state.windows[id]) return;
  const floating = useOverhaulStore.getState().chatSettingsFloating;
  const placed = findDockPlacement(state.layout, id) !== null;
  if (floating && placed) {
    state.setLayout(removeDockedWindow(state.layout, id), { undoable: false });
    return;
  }
  // It opened in its side pane (no room here then): it stays there until it closes.
  if (floating || placed || !chatSettingsUsesDock(state)) return;
  const shown = selectShownDockLayout(state);
  const room = dockRoom(shown, "right", readDockChatWidth(state), dockChatMinWidth(window.innerWidth));
  const right = sideColumns(shown, "right");
  // No room for a column of its own: with the right column already there (never across on the left).
  const target =
    room.newColumnWidth === null && right.length
      ? { newColumnWidth: null, fallback: { paneId: right[right.length - 1]!.panes.at(-1)!.id, how: "stack" as const } }
      : room;
  state.setLayout(dockBySide(state.layout, id, "right", target), { undoable: false });
}

type WindowDockStateLike = ReturnType<typeof useWindowDockStore.getState>;

/**
 * The width a window that docks by default (Trackers) would get as a new column on its side, or null when docking it
 * would leave the chat under its 560 px minimum (OV_CHAT_MIN_WIDTH), the person floated it themselves, or docking is
 * off. A column narrower than the dock's minimum doesn't count as room.
 */
export function defaultDockWidth(windowId: string, preferredWidth: number): number | null {
  const state = useWindowDockStore.getState();
  if (!state.available || state.floated.includes(windowId)) return null;
  return defaultDockColumnWidth(readDockChatWidth(state), preferredWidth, OV_CHAT_MIN_WIDTH);
}

/**
 * Docks a window that docks by default as it opens (QC panel 8, V-87): beside the chat on `side` while the chat still
 * gets at least 560 px; otherwise it floats as before. A window already in the dock's layout keeps its place, and one
 * the person floated stays floating. Returns whether the window is docked now.
 */
export function dockByDefault(windowId: string, side: DockSide, preferredWidth: number): boolean {
  const state = useWindowDockStore.getState();
  if (!state.available) return false;
  if (findDockPlacement(state.layout, windowId)) return true;
  const width = defaultDockWidth(windowId, preferredWidth);
  if (width === null) return false;
  state.setLayout(dockInNewColumn(state.layout, windowId, side, width), { undoable: false });
  return true;
}

/** Whether a window that docks by default would open docked now: it has its place in the dock, or there is room. */
export function opensDocked(windowId: string, preferredWidth: number): boolean {
  const state = useWindowDockStore.getState();
  if (!state.available) return false;
  return findDockPlacement(state.layout, windowId) !== null || defaultDockWidth(windowId, preferredWidth) !== null;
}
