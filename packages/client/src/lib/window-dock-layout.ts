// ──────────────────────────────────────────────
// Docked windows: the layout of the columns beside the chat (pure functions)
//
// On a computer a floating window (Trackers, an Agent's window, a popped-out Chat settings section) can be dragged
// to either side of the chat, where it becomes a column the chat makes room for. Windows dropped on the top or
// bottom of a docked window stack with it in that column; dropped on its middle they share it as tabs. The Chats |
// Library sidebar is never part of this: it stays at the screen edge with its own job.
//
// `DockLayout` is what the user built ("wanted"). It remembers windows that are closed right now, so a window
// reopens where it was docked. What is drawn is `fitDockLayout(visibleDockLayout(...))`: only open windows, and
// narrowed or folded together when the window is too small. Folding never changes the wanted layout, so the
// columns come back by themselves once there is room again.
// ──────────────────────────────────────────────

export type DockSide = "left" | "right";

export interface DockPane {
  id: string;
  /** Window ids in tab order. */
  tabs: string[];
  active: string;
  /** Flex weight of the pane in its column. */
  size: number;
}

export interface DockColumn {
  id: string;
  side: DockSide;
  width: number;
  /** Top to bottom. */
  panes: DockPane[];
}

export interface DockLayout {
  version: 1;
  /** Per side, the first column is the outermost one (at the screen edge or the sidebar); new ones go next to the chat. */
  columns: DockColumn[];
}

export const DOCK_LAYOUT_VERSION = 1 as const;
export const DOCK_COLUMN_MIN_WIDTH = 300;
export const DOCK_COLUMN_DEFAULT_WIDTH = 380;
export const DOCK_COLUMN_MAX_WIDTH = 720;
export const DOCK_MAX_COLUMNS_PER_SIDE = 3;
/** A column holds at most this many stacked windows; more join the last one as tabs. */
export const DOCK_MAX_PANES_PER_COLUMN = 3;
/** The chat never gets narrower than this to make room for docked windows (22rem). */
export const DOCK_CHAT_MIN_WIDTH = 352;
/** On wider screens long roleplay needs more: 352 px was about 30 characters a line (panel round 2). */
export const DOCK_CHAT_MIN_WIDTH_WIDE = 480;
export const DOCK_WIDE_SCREEN_MIN = 1280;

export const EMPTY_DOCK_LAYOUT: DockLayout = { version: DOCK_LAYOUT_VERSION, columns: [] };

export function dockChatMinWidth(viewportWidth: number): number {
  return viewportWidth >= DOCK_WIDE_SCREEN_MIN ? DOCK_CHAT_MIN_WIDTH_WIDE : DOCK_CHAT_MIN_WIDTH;
}

let idCounter = 0;
export function newDockId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function clampWidth(width: number): number {
  if (!Number.isFinite(width)) return DOCK_COLUMN_DEFAULT_WIDTH;
  return Math.round(Math.min(DOCK_COLUMN_MAX_WIDTH, Math.max(DOCK_COLUMN_MIN_WIDTH, width)));
}

/** Reads a stored layout, dropping anything malformed. */
export function parseDockLayout(value: unknown): DockLayout {
  if (!value || typeof value !== "object") return EMPTY_DOCK_LAYOUT;
  const columns = (value as { columns?: unknown }).columns;
  if (!Array.isArray(columns)) return EMPTY_DOCK_LAYOUT;
  const seen = new Set<string>();
  const parsed: DockColumn[] = [];
  for (const raw of columns) {
    if (!raw || typeof raw !== "object") continue;
    const column = raw as Partial<DockColumn>;
    if (column.side !== "left" && column.side !== "right") continue;
    if (!Array.isArray(column.panes)) continue;
    const panes: DockPane[] = [];
    for (const rawPane of column.panes) {
      if (!rawPane || typeof rawPane !== "object" || !Array.isArray(rawPane.tabs)) continue;
      const tabs = rawPane.tabs.filter((tab): tab is string => typeof tab === "string" && !seen.has(tab));
      tabs.forEach((tab) => seen.add(tab));
      if (!tabs.length) continue;
      panes.push({
        id: typeof rawPane.id === "string" ? rawPane.id : newDockId("pane"),
        tabs,
        active: typeof rawPane.active === "string" && tabs.includes(rawPane.active) ? rawPane.active : tabs[0]!,
        size: typeof rawPane.size === "number" && rawPane.size > 0 ? rawPane.size : 1,
      });
    }
    if (!panes.length) continue;
    parsed.push({
      id: typeof column.id === "string" ? column.id : newDockId("col"),
      side: column.side,
      width: clampWidth(typeof column.width === "number" ? column.width : DOCK_COLUMN_DEFAULT_WIDTH),
      panes,
    });
  }
  return { version: DOCK_LAYOUT_VERSION, columns: parsed };
}

export interface DockPlacement {
  column: DockColumn;
  pane: DockPane;
  columnIndex: number;
  paneIndex: number;
}

export function findDockPlacement(layout: DockLayout, windowId: string): DockPlacement | null {
  for (let columnIndex = 0; columnIndex < layout.columns.length; columnIndex += 1) {
    const column = layout.columns[columnIndex]!;
    for (let paneIndex = 0; paneIndex < column.panes.length; paneIndex += 1) {
      const pane = column.panes[paneIndex]!;
      if (pane.tabs.includes(windowId)) return { column, pane, columnIndex, paneIndex };
    }
  }
  return null;
}

export function findDockPane(layout: DockLayout, paneId: string): DockPlacement | null {
  for (let columnIndex = 0; columnIndex < layout.columns.length; columnIndex += 1) {
    const column = layout.columns[columnIndex]!;
    const paneIndex = column.panes.findIndex((pane) => pane.id === paneId);
    if (paneIndex >= 0) return { column, pane: column.panes[paneIndex]!, columnIndex, paneIndex };
  }
  return null;
}

export function sideColumns(layout: DockLayout, side: DockSide): DockColumn[] {
  return layout.columns.filter((column) => column.side === side);
}

/** Takes a window out of the layout; empty panes and columns go with it. */
export function removeDockedWindow(layout: DockLayout, windowId: string): DockLayout {
  if (!findDockPlacement(layout, windowId)) return layout;
  const columns: DockColumn[] = [];
  for (const column of layout.columns) {
    const panes: DockPane[] = [];
    for (const pane of column.panes) {
      if (!pane.tabs.includes(windowId)) {
        panes.push(pane);
        continue;
      }
      const index = pane.tabs.indexOf(windowId);
      const tabs = pane.tabs.filter((tab) => tab !== windowId);
      if (!tabs.length) continue;
      const active = pane.active === windowId ? (tabs[Math.min(index, tabs.length - 1)] ?? tabs[0]!) : pane.active;
      panes.push({ ...pane, tabs, active });
    }
    if (panes.length) columns.push(panes === column.panes ? column : { ...column, panes });
  }
  return { ...layout, columns };
}

/** A new column for the window, next to the chat on `side`. */
export function dockInNewColumn(layout: DockLayout, windowId: string, side: DockSide, width: number): DockLayout {
  const without = removeDockedWindow(layout, windowId);
  const column: DockColumn = {
    id: newDockId("col"),
    side,
    width: clampWidth(width),
    panes: [{ id: newDockId("pane"), tabs: [windowId], active: windowId, size: 1 }],
  };
  // Left columns run screen edge → chat, right ones sidebar → chat; either way the chat end is the last one.
  return { ...without, columns: [...without.columns, column] };
}

/** Stacks the window above or below a docked pane, in its own pane. */
export function dockStacked(
  layout: DockLayout,
  windowId: string,
  paneId: string,
  where: "above" | "below",
): DockLayout {
  if (findDockPane(layout, paneId)?.pane.tabs.length === 1 && findDockPane(layout, paneId)?.pane.tabs[0] === windowId)
    return layout;
  const without = removeDockedWindow(layout, windowId);
  const target = findDockPane(without, paneId);
  if (!target) return layout;
  const panes = [...target.column.panes];
  const pane: DockPane = { id: newDockId("pane"), tabs: [windowId], active: windowId, size: 1 };
  panes.splice(where === "above" ? target.paneIndex : target.paneIndex + 1, 0, pane);
  // A new stack shares the column evenly.
  const even = panes.map((entry) => ({ ...entry, size: 1 }));
  return replaceColumn(without, target.column.id, { ...target.column, panes: even });
}

/** Adds the window to a docked pane as a tab (at `index`, else last) and shows it. */
export function dockAsTab(layout: DockLayout, windowId: string, paneId: string, index?: number): DockLayout {
  const current = findDockPlacement(layout, windowId);
  let without = layout;
  let insertAt = index;
  if (current) {
    if (current.pane.id === paneId && insertAt !== undefined) {
      const from = current.pane.tabs.indexOf(windowId);
      if (from < insertAt) insertAt -= 1;
    }
    without = removeDockedWindow(layout, windowId);
  }
  const target = findDockPane(without, paneId);
  if (!target) return layout;
  const tabs = [...target.pane.tabs];
  tabs.splice(Math.max(0, Math.min(insertAt ?? tabs.length, tabs.length)), 0, windowId);
  return replacePane(without, paneId, { ...target.pane, tabs, active: windowId });
}

export function setDockActiveTab(layout: DockLayout, windowId: string): DockLayout {
  const placement = findDockPlacement(layout, windowId);
  if (!placement || placement.pane.active === windowId) return layout;
  return replacePane(layout, placement.pane.id, { ...placement.pane, active: windowId });
}

export function setDockColumnWidth(layout: DockLayout, columnId: string, width: number): DockLayout {
  const column = layout.columns.find((entry) => entry.id === columnId);
  if (!column) return layout;
  const next = clampWidth(width);
  if (next === column.width) return layout;
  return replaceColumn(layout, columnId, { ...column, width: next });
}

export function setDockPaneSizes(layout: DockLayout, columnId: string, sizes: number[]): DockLayout {
  const column = layout.columns.find((entry) => entry.id === columnId);
  if (!column || sizes.length !== column.panes.length) return layout;
  return replaceColumn(layout, columnId, {
    ...column,
    panes: column.panes.map((pane, index) => ({ ...pane, size: Math.max(0.05, sizes[index] ?? pane.size) })),
  });
}

function replaceColumn(layout: DockLayout, columnId: string, next: DockColumn): DockLayout {
  return { ...layout, columns: layout.columns.map((column) => (column.id === columnId ? next : column)) };
}

function replacePane(layout: DockLayout, paneId: string, next: DockPane): DockLayout {
  return {
    ...layout,
    columns: layout.columns.map((column) =>
      column.panes.some((pane) => pane.id === paneId)
        ? { ...column, panes: column.panes.map((pane) => (pane.id === paneId ? next : pane)) }
        : column,
    ),
  };
}

/**
 * Only the windows that are open right now: closed ones keep their place in the wanted layout but take no room.
 * A pane whose shown tab is closed shows its next open one.
 */
export function visibleDockLayout(layout: DockLayout, open: ReadonlySet<string>): DockLayout {
  const columns: DockColumn[] = [];
  for (const column of layout.columns) {
    const panes: DockPane[] = [];
    for (const pane of column.panes) {
      const tabs = pane.tabs.filter((tab) => open.has(tab));
      if (!tabs.length) continue;
      panes.push({ ...pane, tabs, active: tabs.includes(pane.active) ? pane.active : tabs[0]! });
    }
    if (panes.length) columns.push({ ...column, panes });
  }
  return { ...layout, columns };
}

export interface FittedDockLayout extends DockLayout {
  /** Windows shown in another column than the one they belong to, because there was no room. */
  folded: string[];
}

/**
 * What fits beside the chat in `mainWidth` (the room between the sidebars): columns first narrow to their minimum,
 * then the innermost column of the fuller side joins its neighbour (stacked while the neighbour has room for another
 * pane, else as tabs). The input is never changed.
 */
export function fitDockLayout(layout: DockLayout, mainWidth: number, chatMinWidth: number): FittedDockLayout {
  let columns = layout.columns.map((column) => ({ ...column, panes: column.panes.map((pane) => ({ ...pane })) }));
  const folded: string[] = [];
  const total = () => columns.reduce((sum, column) => sum + column.width, 0);
  const room = () => mainWidth - chatMinWidth;
  if (total() > room()) {
    // Narrow proportionally down to the minimum.
    const over = total() - room();
    const slack = columns.reduce((sum, column) => sum + Math.max(0, column.width - DOCK_COLUMN_MIN_WIDTH), 0);
    if (slack > 0) {
      const share = Math.min(1, over / slack);
      columns = columns.map((column) => ({
        ...column,
        width: Math.round(column.width - Math.max(0, column.width - DOCK_COLUMN_MIN_WIDTH) * share),
      }));
    }
  }
  while (columns.length > 1 && total() > room()) {
    const left = columns.filter((column) => column.side === "left");
    const right = columns.filter((column) => column.side === "right");
    const side = right.length >= left.length ? "right" : "left";
    const same = side === "right" ? right : left;
    const victim = same[same.length - 1]!;
    const host = same.length > 1 ? same[same.length - 2]! : columns.find((column) => column !== victim)!;
    const moving = victim.panes;
    for (const pane of moving) folded.push(...pane.tabs);
    let panes = [...host.panes];
    for (const pane of moving) {
      if (panes.length < DOCK_MAX_PANES_PER_COLUMN) panes.push(pane);
      else {
        const last = panes[panes.length - 1]!;
        panes = [...panes.slice(0, -1), { ...last, tabs: [...last.tabs, ...pane.tabs] }];
      }
    }
    columns = columns
      .filter((column) => column !== victim)
      .map((column) => (column === host ? { ...host, panes } : column));
  }
  return { version: DOCK_LAYOUT_VERSION, columns, folded };
}

export interface DockRoom {
  /** Width a new column would get on this side, or null when there is no room for one. */
  newColumnWidth: number | null;
  /** Where the window goes instead when there is no room for a column. */
  fallback: { paneId: string; how: "stack" | "tab" } | null;
}

/**
 * One room check for every way of docking (drag, the menus, Chat settings): a new column when the chat keeps its
 * minimum beside it, else stacked below the last window on that side (as a tab once that column is full).
 * `shown` is the fitted layout on screen; `chatWidth` is the chat's width now.
 */
export function dockRoom(shown: DockLayout, side: DockSide, chatWidth: number, chatMinWidth: number): DockRoom {
  const same = sideColumns(shown, side);
  const width = Math.min(DOCK_COLUMN_DEFAULT_WIDTH, chatWidth - chatMinWidth);
  if (width >= DOCK_COLUMN_MIN_WIDTH && same.length < DOCK_MAX_COLUMNS_PER_SIDE) {
    return { newColumnWidth: Math.round(width), fallback: null };
  }
  const column = same[same.length - 1] ?? shown.columns[shown.columns.length - 1];
  if (!column) {
    // Nothing docked yet and no room either: a minimum-width column, which the fit then folds or the chat yields.
    return { newColumnWidth: DOCK_COLUMN_MIN_WIDTH, fallback: null };
  }
  const pane = column.panes[column.panes.length - 1]!;
  return {
    newColumnWidth: null,
    fallback: { paneId: pane.id, how: column.panes.length < DOCK_MAX_PANES_PER_COLUMN ? "stack" : "tab" },
  };
}

/** Applies a room check's answer. */
export function dockBySide(layout: DockLayout, windowId: string, side: DockSide, room: DockRoom): DockLayout {
  if (room.newColumnWidth !== null) return dockInNewColumn(layout, windowId, side, room.newColumnWidth);
  if (!room.fallback) return layout;
  return room.fallback.how === "stack"
    ? dockStacked(layout, windowId, room.fallback.paneId, "below")
    : dockAsTab(layout, windowId, room.fallback.paneId);
}

/**
 * The width a window that docks by default (Trackers, QC panel 8 V-87) gets as a new column: its own width, or less
 * down to the column minimum, as long as the chat keeps `chatMinWidth` beside it. Null when there is no such room.
 */
export function defaultDockColumnWidth(chatWidth: number, preferredWidth: number, chatMinWidth: number): number | null {
  const width = Math.min(preferredWidth, DOCK_COLUMN_MAX_WIDTH, chatWidth - chatMinWidth);
  return width >= DOCK_COLUMN_MIN_WIDTH ? Math.round(width) : null;
}

/** Room the chat must have beyond its minimum before the sidebar comes back, so a resize doesn't flip it to and fro. */
const SIDEBAR_RETURN_SLACK = 16;

export interface SidebarStepAsideInput {
  /** Chat settings is open in a dock column beside the chat. */
  chatSettingsDocked: boolean;
  sidebarOpen: boolean;
  /** The chat's width now, beside the docked columns as wanted (before any fold). */
  chatWidth: number;
  /** The sidebar's width, which the chat loses again when it comes back. */
  sidebarWidth: number;
  /** The sidebar is away because of this rule. */
  steppedAside: boolean;
  /** The person brought the sidebar back while Chat settings was docked: it stays until Chat settings closes. */
  kept: boolean;
  /** The app's chat minimum (560 px, OV_CHAT_MIN_WIDTH). */
  chatMinWidth: number;
}

/**
 * Docked Chat settings and the sidebar (QC panel 8, V-83): the sidebar steps aside only while the docked column would
 * leave the chat under its minimum, and comes back when Chat settings closes or floats or the chat has room for it.
 */
export function sidebarStepAside(input: SidebarStepAsideInput): "hide" | "restore" | null {
  const min = input.chatMinWidth;
  if (input.steppedAside) {
    if (input.sidebarOpen) return null;
    if (!input.chatSettingsDocked) return "restore";
    return input.chatWidth - input.sidebarWidth >= min + SIDEBAR_RETURN_SLACK ? "restore" : null;
  }
  if (input.chatSettingsDocked && input.sidebarOpen && !input.kept && input.chatWidth < min) return "hide";
  return null;
}
