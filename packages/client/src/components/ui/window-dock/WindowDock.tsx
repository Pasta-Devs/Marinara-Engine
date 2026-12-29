// ──────────────────────────────────────────────
// Docked windows: the columns beside the chat, their tabs, and the drop hint
//
// AppShell wraps the chat in a row (`DockRow`): left columns, the chat, right columns. Each column is a stack of
// panes; each pane has a row of tabs and a body the docked windows draw into (FloatingWindow portals itself there).
// The Chats | Library sidebar is outside this row, so it keeps its place and job.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  PictureInPicture2,
  Rows2,
  X,
} from "lucide-react";
import { cn } from "../../../lib/utils";
import { useEngineTranslation } from "../../../localization/use-engine-translation";
import {
  DOCK_COLUMN_MAX_WIDTH,
  DOCK_COLUMN_MIN_WIDTH,
  dockChatMinWidth,
  findDockPane,
  setDockActiveTab,
  setDockColumnWidth,
  setDockPaneSizes,
  type DockColumn,
  type DockPane,
  type DockSide,
} from "../../../lib/window-dock-layout";
import {
  readDockChatWidth,
  selectShownDockLayout,
  useShownDockLayout,
  useWindowDockStore,
  type DockDropTarget,
} from "../../../stores/window-dock.store";
import { ContextMenu, type ContextMenuItem } from "../ContextMenu";
import { CHAT_SETTINGS_WINDOW_ID } from "../../../stores/floating-window.store";
import {
  describeSideDock,
  dockToSide,
  dockWindowName,
  dropOnTarget,
  floatDockedWindow,
  syncChatSettingsDock,
  undoDock,
} from "./dock-actions";
import { useOverhaulStore } from "../../../stores/overhaul.store";
import { cancelDockDrag, endDockDrag, moveDockDrag } from "./dock-drag";

const DRAG_START_PX = 6;
/** A finger holds a tab this long before it drags, so a swipe along the row never pulls a window out. */
const TOUCH_HOLD_MS = 300;
const LONG_PRESS_MS = 550;
const DOUBLE_CLICK_MS = 450;
const KEYBOARD_STEP_PX = 16;

type MenuState = { x: number; y: number; items: ContextMenuItem[]; autoFocus: boolean } | null;

/** The menu every docked or floating window offers: dock on a side, stack or tab with a docked window, float, close. */
export function useDockMenuItems() {
  const { t } = useEngineTranslation();
  return useCallback(
    (windowId: string): ContextMenuItem[] => {
      const state = useWindowDockStore.getState();
      const items: ContextMenuItem[] = [
        {
          label: t("window.dock.dockLeft"),
          icon: <PanelLeft size="0.9rem" />,
          onSelect: () => dockToSide(windowId, "left"),
        },
        {
          label: t("window.dock.dockRight"),
          icon: <PanelRight size="0.9rem" />,
          onSelect: () => dockToSide(windowId, "right"),
        },
      ];
      for (const column of state.layout.columns) {
        for (const pane of column.panes) {
          const open = pane.tabs.filter((tab) => state.windows[tab]);
          if (!open.length || (open.length === 1 && open[0] === windowId)) continue;
          const shownActive = open.includes(pane.active) ? pane.active : open[0]!;
          const name = dockWindowName(shownActive);
          if (!pane.tabs.includes(windowId) || pane.tabs.length > 1) {
            items.push({
              label: t("window.dock.stackBelow", { name }),
              icon: <Rows2 size="0.9rem" />,
              onSelect: () => dropOnTarget(windowId, { kind: "stack", paneId: pane.id, where: "below" }),
            });
          }
          if (!pane.tabs.includes(windowId)) {
            items.push({
              label: t("window.dock.addTab", { name }),
              icon: <PanelRight size="0.9rem" />,
              onSelect: () => dropOnTarget(windowId, { kind: "tab", paneId: pane.id }),
            });
          }
        }
      }
      if (state.layout.columns.some((column) => column.panes.some((pane) => pane.tabs.includes(windowId)))) {
        items.push({
          label: t("window.dock.float"),
          icon: <PictureInPicture2 size="0.9rem" />,
          onSelect: () => floatDockedWindow(windowId),
        });
      }
      items.push({
        label: t("window.dock.close"),
        icon: <X size="0.9rem" />,
        onSelect: () => state.windows[windowId]?.close(),
      });
      return items;
    },
    [t],
  );
}

/** Keeps the dock's idea of the room current and says whether docking is on. Called by AppShell. */
export function useDockRow(enabled: boolean) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const setAvailable = useWindowDockStore((state) => state.setAvailable);
  const setMainWidth = useWindowDockStore((state) => state.setMainWidth);
  useLayoutEffect(() => {
    setAvailable(enabled);
    if (!enabled) return;
    const row = rowRef.current;
    if (!row) return;
    const measure = () => setMainWidth(row.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [enabled, setAvailable, setMainWidth]);
  useEffect(() => () => setAvailable(false), [setAvailable]);
  useDockRowBleed(rowRef, enabled);
  return rowRef;
}

/**
 * From wide up the chat and its docked columns sit as a centred group (ultrawide-settings-home.css, V-82), which
 * leaves empty bands at the row's ends. The chat's picture and the layers over it reach out under the whole row
 * then, so the bands show the picture instead of a plain strip (tester, Dec 29). The row gets how far the chat cell
 * sits from each end (--mari-dock-bleed-left/right) and data-dock-bleed while there is a band; the docked columns
 * stay on top of the picture (overhaul.css).
 */
function useDockRowBleed(rowRef: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!enabled || !row) return;
    let frame = 0;
    const write = (left: number, right: number, bleed: boolean) => {
      const nextLeft = `${left}px`;
      const nextRight = `${right}px`;
      if (row.style.getPropertyValue("--mari-dock-bleed-left") !== nextLeft)
        row.style.setProperty("--mari-dock-bleed-left", nextLeft);
      if (row.style.getPropertyValue("--mari-dock-bleed-right") !== nextRight)
        row.style.setProperty("--mari-dock-bleed-right", nextRight);
      if (bleed !== row.hasAttribute("data-dock-bleed")) row.toggleAttribute("data-dock-bleed", bleed);
    };
    const measure = () => {
      frame = 0;
      const cell = row.querySelector<HTMLElement>(":scope > .mari-dock-row__chat");
      if (!cell) return;
      const rowBox = row.getBoundingClientRect();
      const cellBox = cell.getBoundingClientRect();
      let used = cellBox.width;
      for (const column of row.querySelectorAll<HTMLElement>(":scope > .mari-dock-column"))
        used += column.getBoundingClientRect().width;
      // Only an empty band counts: columns against the row's ends already fill it (the picture stays in the chat).
      if (rowBox.width - used < 2) {
        write(0, 0, false);
        return;
      }
      write(
        Math.max(0, Math.round(cellBox.left - rowBox.left)),
        Math.max(0, Math.round(rowBox.right - cellBox.right)),
        true,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule);
    const watch = () => {
      resize.disconnect();
      resize.observe(row);
      for (const child of row.children) resize.observe(child);
      schedule();
    };
    // Columns come and go as windows dock and undock.
    const children = new MutationObserver(watch);
    children.observe(row, { childList: true });
    watch();
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      children.disconnect();
      row.style.removeProperty("--mari-dock-bleed-left");
      row.style.removeProperty("--mari-dock-bleed-right");
      row.removeAttribute("data-dock-bleed");
    };
  }, [rowRef, enabled]);
}

/** Ctrl+Z (⌘Z) undoes the last docking change while focus is not in a text field. */
function useDockUndoKey(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z")
        return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")
      )
        return;
      // From the dock, a window, or nowhere in particular: elsewhere Ctrl+Z is that control's own.
      const fromDock =
        target instanceof Element && target.closest("[data-dock-pane], [data-dock-column], .mari-window__header");
      if (!fromDock && !(target === document.body || target === document.documentElement)) return;
      if (!useWindowDockStore.getState().history.length) return;
      event.preventDefault();
      undoDock();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}

/** A toast when columns had to fold together for now, once per change. */
/** Longer than the sidebar's slide (SHELL_PANEL_SLIDE_MS in AppShell, 220 ms). */
const FOLD_NOTICE_DELAY_MS = 400;

function useFoldNotice(folded: string[]) {
  const { t } = useEngineTranslation();
  const last = useRef<string>("");
  useEffect(() => {
    const key = folded.join("|");
    if (key === last.current) return;
    const grew = folded.some((id) => !last.current.split("|").includes(id));
    last.current = key;
    if (!grew || !folded.length) return;
    // Said only if it lasts: docked Chat settings can make the sidebar step aside a moment later (sidebar-step-aside),
    // and then every column fits again.
    const timer = window.setTimeout(() => {
      const still = selectShownDockLayout(useWindowDockStore.getState()).folded.filter((id) => folded.includes(id));
      if (!still.length) return;
      const names = still.map((id) => dockWindowName(id)).join(", ");
      toast(t("window.dock.folded", { names }), { id: "window-dock-fold" });
    }, FOLD_NOTICE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [folded, t]);
}

export function DockColumns({ side }: { side: DockSide }) {
  const shown = useShownDockLayout();
  const columns = shown.columns.filter((column) => column.side === side);
  // Left: screen edge → chat in array order. Right: the array runs sidebar → chat, drawn chat → sidebar.
  const ordered = side === "left" ? columns : [...columns].reverse();
  if (!ordered.length) return null;
  return (
    <>
      {ordered.map((column) => (
        <DockColumnView key={column.id} column={column} />
      ))}
    </>
  );
}

function DockColumnView({ column }: { column: DockColumn }) {
  const { t } = useEngineTranslation();
  const ref = useRef<HTMLDivElement | null>(null);
  const resize = useRef<{ x: number; width: number; pointerId: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const setWidth = (width: number, undoable: boolean) => {
    const state = useWindowDockStore.getState();
    const room = readDockChatWidth(state) + column.width - dockChatMinWidth(window.innerWidth);
    const next = Math.max(DOCK_COLUMN_MIN_WIDTH, Math.min(DOCK_COLUMN_MAX_WIDTH, room, width));
    state.setLayout(setDockColumnWidth(state.layout, column.id, next), { undoable });
  };

  const onGripDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    useWindowDockStore.getState().checkpoint();
    resize.current = { x: event.clientX, width: column.width, pointerId: event.pointerId };
    setDragging(true);
  };
  const onGripMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = resize.current;
    if (!session || session.pointerId !== event.pointerId) return;
    const dx = event.clientX - session.x;
    setWidth(column.side === "left" ? session.width + dx : session.width - dx, false);
  };
  const onGripUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (resize.current?.pointerId !== event.pointerId) return;
    resize.current = null;
    setDragging(false);
  };
  const onGripKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const grow = column.side === "left" ? "ArrowRight" : "ArrowLeft";
    const shrink = column.side === "left" ? "ArrowLeft" : "ArrowRight";
    if (event.key !== grow && event.key !== shrink) return;
    event.preventDefault();
    const step = (event.shiftKey ? 4 : 1) * KEYBOARD_STEP_PX;
    useWindowDockStore.getState().checkpoint();
    setWidth(column.width + (event.key === grow ? step : -step), false);
  };

  return (
    <div
      ref={ref}
      data-dock-column={column.id}
      data-dock-side={column.side}
      className={cn("mari-dock-column", column.side === "left" ? "mari-dock-column--left" : "mari-dock-column--right")}
      style={{ width: column.width }}
    >
      {column.panes.map((pane, index) => (
        <DockPaneSlot key={pane.id} column={column} pane={pane} index={index} />
      ))}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("window.dock.resizeColumn")}
        aria-valuenow={column.width}
        aria-valuemin={DOCK_COLUMN_MIN_WIDTH}
        aria-valuemax={DOCK_COLUMN_MAX_WIDTH}
        tabIndex={0}
        // The Library sidebar's grip (globals.css .mari-sidebar-resize), so every width handle looks the same.
        className="mari-dock-column__grip mari-sidebar-resize"
        data-dragging={dragging ? "" : undefined}
        onPointerDown={onGripDown}
        onPointerMove={onGripMove}
        onPointerUp={onGripUp}
        onPointerCancel={onGripUp}
        onKeyDown={onGripKey}
      />
    </div>
  );
}

function DockPaneSlot({ column, pane, index }: { column: DockColumn; pane: DockPane; index: number }) {
  const { t } = useEngineTranslation();
  const registerHost = useWindowDockStore((state) => state.registerHost);
  const setBody = useCallback(
    (element: HTMLDivElement | null) => registerHost(pane.id, element),
    [pane.id, registerHost],
  );
  const headHost = useWindowDockStore((state) => state.hosts[`head:${pane.id}`]);
  const split = useRef<{ y: number; sizes: number[]; heights: number[]; pointerId: number } | null>(null);
  const paneRef = useRef<HTMLDivElement | null>(null);

  const onSplitDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const columnElement = paneRef.current?.parentElement;
    if (!columnElement) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const heights = [...columnElement.querySelectorAll<HTMLElement>(":scope > [data-dock-pane]")].map(
      (element) => element.getBoundingClientRect().height,
    );
    useWindowDockStore.getState().checkpoint();
    split.current = {
      y: event.clientY,
      sizes: column.panes.map((entry) => entry.size),
      heights,
      pointerId: event.pointerId,
    };
  };
  const applySplit = (dy: number, heights: number[]) => {
    const above = index - 1;
    const next = [...heights];
    const min = 96;
    const moved = Math.max(min - next[above]!, Math.min(next[index]! - min, dy));
    next[above] = next[above]! + moved;
    next[index] = next[index]! - moved;
    const state = useWindowDockStore.getState();
    state.setLayout(setDockPaneSizes(state.layout, column.id, next), { undoable: false });
  };
  const onSplitMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = split.current;
    if (!session || session.pointerId !== event.pointerId) return;
    applySplit(event.clientY - session.y, session.heights);
  };
  const onSplitUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (split.current?.pointerId === event.pointerId) split.current = null;
  };
  const onSplitKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const columnElement = paneRef.current?.parentElement;
    if (!columnElement) return;
    const heights = [...columnElement.querySelectorAll<HTMLElement>(":scope > [data-dock-pane]")].map(
      (element) => element.getBoundingClientRect().height,
    );
    useWindowDockStore.getState().checkpoint();
    applySplit((event.key === "ArrowDown" ? 1 : -1) * (event.shiftKey ? 4 : 1) * KEYBOARD_STEP_PX, heights);
  };

  return (
    <div
      ref={paneRef}
      data-dock-pane={pane.id}
      className="mari-dock-pane"
      style={{ flex: `${pane.size} 1 0px` } as CSSProperties}
    >
      {index > 0 ? (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={t("window.dock.resizePanes")}
          tabIndex={0}
          className="mari-dock-pane__split"
          onPointerDown={onSplitDown}
          onPointerMove={onSplitMove}
          onPointerUp={onSplitUp}
          onPointerCancel={onSplitUp}
          onKeyDown={onSplitKey}
        />
      ) : null}
      {headHost ? createPortal(<DockTabRow pane={pane} />, headHost) : <DockTabRow pane={pane} />}
      <div ref={setBody} className="mari-dock-pane__body" />
    </div>
  );
}

function DockTabRow({ pane }: { pane: DockPane }) {
  const { t } = useEngineTranslation();
  const windows = useWindowDockStore((state) => state.windows);
  const menuItems = useDockMenuItems();
  const [menu, setMenu] = useState<MenuState>(null);
  const registerHost = useWindowDockStore((state) => state.registerHost);
  const toolsRef = useCallback(
    (element: HTMLDivElement | null) => registerHost(`tools:${pane.id}`, element),
    [pane.id, registerHost],
  );
  const press = useRef<{
    windowId: string;
    x: number;
    y: number;
    pointerId: number;
    touch: boolean;
    start: number;
    dragging: boolean;
    held: boolean;
    timer: number;
  } | null>(null);
  const lastClick = useRef<{ id: string; at: number } | null>(null);

  const openMenu = (windowId: string, x: number, y: number, autoFocus: boolean) =>
    setMenu({ x, y, items: menuItems(windowId), autoFocus });

  const activate = (windowId: string) => {
    const state = useWindowDockStore.getState();
    state.setLayout(setDockActiveTab(state.layout, windowId), { undoable: false });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>, windowId: string) => {
    if (event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("[data-dock-tab-close]")) return;
    const touch = event.pointerType === "touch" || event.pointerType === "pen";
    const session = {
      windowId,
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      touch,
      start: performance.now(),
      dragging: false,
      held: false,
      timer: 0,
    };
    if (touch) {
      session.timer = window.setTimeout(() => {
        if (press.current !== session || session.dragging) return;
        session.held = true;
        // Held without moving: the menu, as a right-click would open it.
        session.timer = window.setTimeout(() => {
          if (press.current !== session || session.dragging) return;
          press.current = null;
          openMenu(windowId, session.x, session.y + 12, false);
        }, LONG_PRESS_MS - TOUCH_HOLD_MS);
      }, TOUCH_HOLD_MS);
    }
    press.current = session;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const session = press.current;
    if (!session || session.pointerId !== event.pointerId) return;
    // A mouse moving with no button held let go where this row never heard it (the tab left the page or lost its
    // pointer capture): the press is over. Taking the move as a drag lit the dock targets under a free pointer
    // (tester, Dec 17).
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      onPointerCancel();
      return;
    }
    if (!session.dragging) {
      if (Math.hypot(event.clientX - session.x, event.clientY - session.y) < DRAG_START_PX) return;
      // A finger that moves before holding is scrolling the row, not dragging a window out.
      if (session.touch && !session.held) {
        window.clearTimeout(session.timer);
        press.current = null;
        return;
      }
      window.clearTimeout(session.timer);
      session.dragging = true;
    }
    event.preventDefault();
    moveDockDrag(session.windowId, { x: event.clientX, y: event.clientY }, true);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const session = press.current;
    if (!session || session.pointerId !== event.pointerId) return;
    window.clearTimeout(session.timer);
    press.current = null;
    if (!session.dragging) {
      const now = performance.now();
      const last = lastClick.current;
      if (last && last.id === session.windowId && now - last.at < DOUBLE_CLICK_MS) {
        lastClick.current = null;
        floatDockedWindow(session.windowId, { x: event.clientX, y: event.clientY });
        return;
      }
      lastClick.current = { id: session.windowId, at: now };
      activate(session.windowId);
      return;
    }
    const target = endDockDrag();
    if (target) dropOnTarget(session.windowId, target);
    else floatDockedWindow(session.windowId, { x: event.clientX, y: event.clientY });
  };

  const onPointerCancel = () => {
    const session = press.current;
    if (session) window.clearTimeout(session.timer);
    press.current = null;
    if (session?.dragging) cancelDockDrag();
  };
  // A tab that loses its pointer mid-press (its window closed, the row moved into another window's frame) ends the
  // press; after a normal release the press is already gone and this does nothing.
  const onLostPointerCapture = (event: ReactPointerEvent<HTMLElement>) => {
    if (press.current?.pointerId === event.pointerId) onPointerCancel();
  };
  // The row going away mid-drag (its last window closed) takes the dock targets with it.
  useEffect(
    () => () => {
      const session = press.current;
      if (!session) return;
      window.clearTimeout(session.timer);
      press.current = null;
      if (session.dragging) cancelDockDrag();
    },
    [],
  );

  // Once a finger has held a tab, the browser must not take the move as a scroll
  // (that would cancel the pointer). Only a non-passive touchmove can stop it.
  const tabListRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const list = tabListRef.current;
    if (!list) return;
    const onTouchMove = (event: TouchEvent) => {
      const session = press.current;
      if (session && (session.held || session.dragging) && event.cancelable) event.preventDefault();
    };
    list.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => list.removeEventListener("touchmove", onTouchMove);
  }, []);

  // A crowded row first drops the names of the tabs in the back (icon only, name on hover), then, when even those
  // icons don't fit, keeps only the shown tab and lists every tab in a menu (owner, Dec 8). Each step remembers how
  // wide the row had to be, so it steps back once there is room again.
  const [fit, setFit] = useState<"names" | "icons" | "menu">("names");
  const needed = useRef<{ names?: number; icons?: number }>({});
  // Switching tabs keeps the current step (resetting to names made the row scroll sideways and hide a tab).
  const tabsKey = pane.tabs.filter((tab) => windows[tab]).join("\n");
  useLayoutEffect(() => {
    needed.current = {};
    setFit("names");
  }, [tabsKey]);
  useLayoutEffect(() => {
    const list = tabListRef.current;
    if (!list) return;
    const check = () => {
      const room = list.clientWidth;
      const content = list.scrollWidth;
      // A row that fits never stays scrolled; one that doesn't (yet) keeps the shown tab in view.
      if (content <= room + 1) list.scrollLeft = 0;
      else
        list
          .querySelector<HTMLElement>('[data-dock-tab][data-active="true"]')
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      setFit((current) => {
        if (current === "names") {
          if (content <= room + 1) return current;
          needed.current.names = content;
          return "icons";
        }
        if (current === "icons") {
          if (content > room + 1) {
            needed.current.icons = content;
            return "menu";
          }
          return needed.current.names !== undefined && room >= needed.current.names ? "names" : current;
        }
        return needed.current.icons !== undefined && room >= needed.current.icons ? "icons" : current;
      });
    };
    check();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(check);
    observer.observe(list);
    // A tab can grow on its own (a theme's font loading, a name changing): that must step the row down too.
    for (const tab of list.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [fit, tabsKey, pane.active]);

  const openTabList = (x: number, y: number, autoFocus: boolean) =>
    setMenu({
      x,
      y,
      autoFocus,
      items: pane.tabs.flatMap((tabId) => {
        const info = windows[tabId];
        return info
          ? [
              {
                label: info.name,
                icon: info.icon ?? undefined,
                checked: tabId === pane.active,
                onSelect: () => activate(tabId),
              },
            ]
          : [];
      }),
    });

  // Escape while dragging a tab: it stays where it was.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !press.current?.dragging) return;
      event.preventDefault();
      press.current = null;
      cancelDockDrag();
      toast(t("window.dock.cancelled"), { id: "window-dock" });
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [t]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>, windowId: string) => {
    const tabs = pane.tabs;
    const position = tabs.indexOf(windowId);
    if (event.key === "ArrowRight" || event.key === "ArrowLeft" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? tabs.length - 1
            : (position + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      const id = tabs[next]!;
      activate(id);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(`[data-dock-tabs="${pane.id}"] [data-dock-tab="${CSS.escape(id)}"] [role="tab"]`)
          ?.focus(),
      );
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(windowId);
      return;
    }
    if ((event.key === "F10" && event.shiftKey) || event.key === "ContextMenu") {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      openMenu(windowId, rect.left, rect.bottom + 4, true);
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      windows[windowId]?.close();
    }
  };

  const activeName = dockWindowName(pane.active);
  return (
    <div className="mari-dock-pane__head">
      <div
        ref={tabListRef}
        role="tablist"
        aria-label={t("window.dock.tabList")}
        data-dock-tabs={pane.id}
        data-fit={fit}
        className="mari-dock-tabs"
      >
        {pane.tabs.map((windowId) => {
          const info = windows[windowId];
          if (!info) return null;
          const active = windowId === pane.active;
          if (fit === "menu" && !active) return null;
          return (
            // The chip holds the tab and, beside it, its ✕: a button inside role="tab" is lost to screen readers
            // (QC panel 6 p7-06, axe nested-interactive), and a tab list may hold only tabs. So the ✕ is the
            // pointer's shortcut and stays out of the accessibility tree; the tab says Delete closes it, and the
            // window's ⋯ menu has Close.
            <div
              key={windowId}
              role="presentation"
              title={info.name}
              data-dock-tab={windowId}
              data-active={active ? "true" : undefined}
              className="mari-dock-tab"
              onPointerDown={(event) => onPointerDown(event, windowId)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onLostPointerCapture={onLostPointerCapture}
              onContextMenu={(event) => {
                event.preventDefault();
                openMenu(windowId, event.clientX, event.clientY, false);
              }}
            >
              <span
                role="tab"
                aria-selected={active}
                aria-keyshortcuts="Delete"
                tabIndex={active ? 0 : -1}
                className="mari-dock-tab__tab"
                onKeyDown={(event) => onKeyDown(event, windowId)}
              >
                {info.icon ? (
                  <span className="mari-dock-tab__icon">{info.icon}</span>
                ) : fit !== "names" && !active ? (
                  <span className="mari-dock-tab__letter" aria-hidden="true">
                    {Array.from(info.name.trim())[0]?.toUpperCase() ?? "?"}
                  </span>
                ) : null}
                <span className="mari-dock-tab__label">{info.title}</span>
              </span>
              {active ? (
                <button
                  type="button"
                  data-dock-tab-close
                  tabIndex={-1}
                  aria-hidden="true"
                  aria-label={t("window.dock.closeTab", { name: info.name })}
                  title={t("window.dock.closeTab", { name: info.name })}
                  className="mari-dock-tab__close"
                  onClick={(event) => {
                    event.stopPropagation();
                    info.close();
                  }}
                >
                  <X size="0.8rem" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      {fit === "menu" ? (
        <button
          type="button"
          className="mari-dock-pane__tablist"
          aria-haspopup="menu"
          aria-label={t("window.dock.allTabs", { count: pane.tabs.filter((tab) => windows[tab]).length })}
          title={t("window.dock.allTabs", { count: pane.tabs.filter((tab) => windows[tab]).length })}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            openTabList(rect.left, rect.bottom + 4, event.detail === 0);
          }}
        >
          <span className="mari-dock-pane__tablist-count">{pane.tabs.filter((tab) => windows[tab]).length}</span>
          <ChevronDown size="0.8rem" />
        </button>
      ) : null}
      <div ref={toolsRef} className="mari-dock-pane__tools" data-dock-tools={pane.id} />
      <button
        type="button"
        className="mari-dock-pane__more"
        aria-label={t("window.dock.more", { name: activeName })}
        title={t("window.dock.more", { name: activeName })}
        aria-haspopup="menu"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          openMenu(pane.active, rect.right, rect.bottom + 4, event.detail === 0);
        }}
      >
        <MoreHorizontal size="1rem" />
      </button>
      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menu.items}
          autoFocus={menu.autoFocus}
          align="end"
          onClose={() => setMenu(null)}
        />
      ) : null}
    </div>
  );
}

/** The dock's title bar button on a floating window: the same menu, for keyboard and touch. */

function targetRect(target: DockDropTarget): { rect: DOMRect | null; label: string } {
  const row = document.querySelector<HTMLElement>("[data-dock-row]");
  const chat = row?.querySelector<HTMLElement>("[data-dock-chat]");
  if (target.kind === "side") {
    const hint = describeSideDock(target.side);
    if (!chat) return { rect: null, label: hint.label };
    const chatRect = chat.getBoundingClientRect();
    if (hint.width === null) {
      // Stacked with the last window on that side: show that pane's lower half.
      // The column next to the chat on that side (or any column), its bottom window.
      const columns = [...document.querySelectorAll<HTMLElement>(`[data-dock-side="${target.side}"]`)];
      const column =
        (target.side === "left" ? columns.at(-1) : columns[0]) ??
        document.querySelector<HTMLElement>("[data-dock-column]") ??
        undefined;
      const pane = column ? [...column.querySelectorAll<HTMLElement>(":scope > [data-dock-pane]")].at(-1) : undefined;
      const rect = pane?.getBoundingClientRect() ?? null;
      return {
        rect: rect ? new DOMRect(rect.left, rect.top + rect.height / 2, rect.width, rect.height / 2) : null,
        label: hint.label,
      };
    }
    const width = Math.min(hint.width, chatRect.width);
    const left = target.side === "left" ? chatRect.left : chatRect.right - width;
    return { rect: new DOMRect(left, chatRect.top, width, chatRect.height), label: `${hint.label} · ${hint.width} px` };
  }
  const pane = document.querySelector<HTMLElement>(`[data-dock-pane="${target.paneId}"]`);
  const rect = pane?.getBoundingClientRect() ?? null;
  const shown = useWindowDockStore.getState();
  const found = findDockPane(shown.layout, target.paneId);
  const name = found ? dockWindowName(found.pane.active) : "";
  if (!rect) return { rect: null, label: "" };
  if (target.kind === "stack") {
    const top = target.where === "above" ? rect.top : rect.top + rect.height / 2;
    return {
      rect: new DOMRect(rect.left, top, rect.width, rect.height / 2),
      label: (target.where === "above" ? "above" : "below") + "\u0000" + name,
    };
  }
  return { rect, label: "tab\u0000" + name };
}

/** The hint while a window is dragged: where it would land, and what happens there. */
export function DockDragOverlay() {
  const { t } = useEngineTranslation();
  const drag = useWindowDockStore((state) => state.drag);
  const dragging = drag !== null;
  // Last line of defence: a mouse moving with no button held is never dragging a window, so hints that outlived
  // their drag (its release went unheard) go away at the next move instead of following the pointer (tester, Dec 17).
  useEffect(() => {
    if (!dragging) return;
    const settle = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && (event.buttons & 1) === 0) cancelDockDrag();
    };
    window.addEventListener("pointermove", settle, true);
    return () => window.removeEventListener("pointermove", settle, true);
  }, [dragging]);
  if (!drag) return null;
  const ghost = drag.fromTab ? (
    <div className="mari-dock-ghost" style={{ left: drag.x + 12, top: drag.y + 10 }} aria-hidden="true">
      {dockWindowName(drag.windowId)}
    </div>
  ) : null;
  if (!drag.target) return createPortal(ghost, document.body);
  const { rect, label } = targetRect(drag.target);
  const [kind, name] = label.split("\u0000");
  const text =
    name === undefined
      ? label
      : kind === "above"
        ? t("window.dock.hintStackAbove", { name })
        : kind === "below"
          ? t("window.dock.hintStackBelow", { name })
          : t("window.dock.hintTab", { name });
  return createPortal(
    <>
      {rect ? (
        <div
          className="mari-dock-hint"
          style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
          aria-hidden="true"
        >
          <span className="mari-dock-hint__label">
            {drag.target.kind === "stack" ? (
              drag.target.where === "above" ? (
                <ChevronUp size="0.9rem" />
              ) : (
                <ChevronDown size="0.9rem" />
              )
            ) : drag.target.kind === "side" && drag.target.side === "left" ? (
              <PanelLeft size="0.9rem" />
            ) : (
              <PanelRight size="0.9rem" />
            )}
            {text}
          </span>
        </div>
      ) : null}
      <div role="status" aria-live="polite" className="sr-only">
        {text}
      </div>
      {ghost}
    </>,
    document.body,
  );
}

/** The row AppShell puts the chat in. */
export function DockRow({
  enabled,
  className,
  children,
}: {
  enabled: boolean;
  className?: string;
  children: ReactNode;
}) {
  const rowRef = useDockRow(enabled);
  useDockUndoKey(enabled);
  // Chat settings follows its Docked / Floating setting into and out of the dock.
  const chatSettingsOpen = useWindowDockStore((state) => !!state.windows[CHAT_SETTINGS_WINDOW_ID]);
  const chatSettingsFloating = useOverhaulStore((state) => state.chatSettingsFloating);
  useLayoutEffect(() => {
    if (enabled) syncChatSettingsDock();
  }, [enabled, chatSettingsOpen, chatSettingsFloating]);
  const shown = useShownDockLayout();
  useFoldNotice(enabled ? shown.folded : []);
  const hasColumns = enabled && shown.columns.length > 0;
  return (
    <div
      ref={rowRef}
      data-dock-row={enabled ? "" : undefined}
      data-dock-columns={hasColumns ? "true" : undefined}
      className={cn("mari-dock-row", className)}
    >
      {enabled ? <DockColumns side="left" /> : null}
      <div data-dock-chat className="mari-dock-row__chat">
        {children}
      </div>
      {enabled ? <DockColumns side="right" /> : null}
      {enabled ? <DockDragOverlay /> : null}
    </div>
  );
}
