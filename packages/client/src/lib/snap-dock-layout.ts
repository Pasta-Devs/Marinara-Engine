/**
 * Snap zones and side docks for floating windows (#10004), first built for Prof. Mari (#9818). Pure, so the
 * regressions can drive it without a DOM.
 *
 * A float has a free rectangle (dragged and resized by hand) and, optionally, a snap zone. While a zone is set,
 * the zone decides the drawn rectangle and the free one is kept for when the window is dragged out of it.
 * The side zones dock a window like a sidebar: full height, flush with the screen edge (or with the docks outside
 * it), and the app makes room for it (AppShell reads the dock registry). The top zone fills the screen below the
 * app's top bar, which stays in view.
 */

import type { ResizeEdge } from "./floating-window-layout";

export type SnapZone = "left" | "right" | "max";
export type DockSide = "left" | "right";

/** Where a window is docked right now, for the app shell to make room: published while it shows in a side zone. */
export interface FloatDock {
  side: DockSide;
  width: number;
  /** Its narrowest (FloatLimits.minWidth): what the app's middle may squeeze it to (middleDockCap, #10024). */
  min?: number;
}

/** Every window docked right now, by id (`ui.store` `floatDocks`). */
export type FloatDocks = Readonly<Record<string, FloatDock>>;

export interface FloatRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FloatView {
  width: number;
  height: number;
  /** The bottom of the app's top bar: the top zone starts below it. */
  top?: number;
}

/** The smallest size a window can be dragged or docked to. */
export interface FloatLimits {
  minWidth: number;
  minHeight: number;
}

/** Room kept between a window and the screen edge in the top zone. */
export const SNAP_GAP_PX = 12;
/**
 * How close to an edge the pointer has to be for that edge's zone. Windows snaps when the cursor hits the screen
 * edge, where it stops; in a browser the pointer runs on past the page, so the band is wider (about 1cm at 96dpi,
 * a little over GTK's 20px Aero Snap edge region).
 */
export const SNAP_EDGE_PX = 36;
/** A side dock's width until it is resized there: about the Chats sidebar's. */
export const DOCK_DEFAULT_REM = 28;
/** The top zone's distance below the top bar. */
const MAX_TOP_GAP_PX = 6;
/**
 * Docks listed here sit outside the others on their side, in this order. Prof. Mari keeps the screen edge: she is
 * the one you talk to. Windows not listed follow, by id, so the order never depends on which docked first.
 */
export const FLOAT_DOCK_ORDER: readonly string[] = ["mari"];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

export function isSnapZone(value: unknown): value is SnapZone {
  return value === "left" || value === "right" || value === "max";
}

export function isDockSide(value: unknown): value is DockSide {
  return value === "left" || value === "right";
}

export function normalizeFloatRect(value: unknown): FloatRect | null {
  if (!value || typeof value !== "object") return null;
  const { left, top, width, height } = value as Record<string, unknown>;
  const numbers = [left, top, width, height];
  if (!numbers.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return { left: left as number, top: top as number, width: width as number, height: height as number };
}

/** Keeps a free window on screen and at least the minimum size, shrinking it when the screen got smaller. */
export function clampFloatRect(rect: FloatRect, view: FloatView, limits: FloatLimits): FloatRect {
  const width = clamp(rect.width, Math.min(limits.minWidth, view.width), view.width);
  const height = clamp(rect.height, Math.min(limits.minHeight, view.height), view.height);
  return {
    left: Math.round(clamp(rect.left, 0, view.width - width)),
    top: Math.round(clamp(rect.top, 0, view.height - height)),
    width: Math.round(width),
    height: Math.round(height),
  };
}

/**
 * Where a window that would open over `other` goes instead (#10124: the connection editor over the Connections
 * window): beside it, on a side where it fits at its own width (the right first), else the side with more room,
 * narrowed to that room. Null when it does not cover `other` (it stays where it is) or neither side has room for its
 * minimum width (it opens on top).
 */
export function placeBeside(
  rect: FloatRect,
  other: FloatRect,
  view: FloatView,
  limits: FloatLimits,
  gap = SNAP_GAP_PX,
): FloatRect | null {
  const overlapX = Math.min(rect.left + rect.width, other.left + other.width) - Math.max(rect.left, other.left);
  const overlapY = Math.min(rect.top + rect.height, other.top + other.height) - Math.max(rect.top, other.top);
  if (overlapX <= 0 || overlapY <= 0) return null;
  // Room on each side: a gap from `other` and a gap from the screen edge.
  const right = view.width - (other.left + other.width) - 2 * gap;
  const left = other.left - 2 * gap;
  const toRight = right >= rect.width || (left < rect.width && right >= left);
  const room = toRight ? right : left;
  if (room < limits.minWidth) return null;
  const width = Math.min(rect.width, room);
  const x = toRight ? other.left + other.width + gap : other.left - gap - width;
  return clampFloatRect({ ...rect, left: x, width }, view, limits);
}

/**
 * A dock's widest: half of what the docks ranked before it leave (#10004), on either side (earlierDocksWidth).
 * Prof. Mari, first, always keeps half the screen; a second dock gets half of the rest, so the app keeps room. By
 * rank, not by "every other dock", so two docks never shrink each other back and forth.
 */
function maxDockWidth(view: FloatView, taken: number, cap = Infinity): number {
  return Math.min(Math.floor(Math.max(0, view.width - taken) / 2), cap);
}

/**
 * A side dock's width: the saved one (or the default), at least the minimum and at most maxDockWidth. `cap` is what
 * the app's middle leaves it (middleDockCap).
 */
export function floatDockWidth(
  saved: number | null,
  view: FloatView,
  remPx: number,
  limits: FloatLimits,
  taken = 0,
  cap = Infinity,
): number {
  const width = saved ?? DOCK_DEFAULT_REM * remPx;
  const max = maxDockWidth(view, taken, cap);
  return Math.round(clamp(width, Math.min(limits.minWidth, max), max));
}

/**
 * A zone's rectangle. `dockWidth` is the side dock's width (floatDockWidth); `outside` is the width of the docks
 * that sit between this one and the screen edge (outsideDockWidth).
 */
export function snapZoneRect(zone: SnapZone, view: FloatView, dockWidth: number, outside = 0): FloatRect {
  if (zone === "max") {
    const gap = SNAP_GAP_PX;
    const top = view.top ? Math.round(view.top + MAX_TOP_GAP_PX) : gap;
    return { left: gap, top, width: view.width - 2 * gap, height: Math.max(0, view.height - top - gap) };
  }
  return {
    left: zone === "left" ? outside : view.width - outside - dockWidth,
    top: 0,
    width: dockWidth,
    height: view.height,
  };
}

/** Dragging a side dock's inner edge by dx: the left dock grows to the right, the right one to the left. */
export function resizeFloatDock(
  start: number,
  side: DockSide,
  dx: number,
  view: FloatView,
  limits: FloatLimits,
  taken = 0,
  cap = Infinity,
): number {
  const max = maxDockWidth(view, taken, cap);
  return Math.round(clamp(side === "left" ? start + dx : start - dx, Math.min(limits.minWidth, max), max));
}

/**
 * The zone a drag would land in with the pointer here; the top edge wins in the corners. `allowTop` is false until
 * the pointer has been below the top band during this drag: a header can start inside it (docked, or full screen),
 * and a sideways pull must not fill the screen.
 */
export function snapZoneAt(x: number, y: number, view: FloatView, allowTop = true): SnapZone | null {
  if (allowTop && y <= SNAP_EDGE_PX) return "max";
  if (x <= SNAP_EDGE_PX) return "left";
  if (x >= view.width - 1 - SNAP_EDGE_PX) return "right";
  return null;
}

/**
 * Whether the pointer is within `reach` of a home beacon's button (#10047), counted from its edges so the target is
 * generous, not a needle's eye. A button that is not laid out (hidden, or folded into a menu: a 0×0 box at the screen
 * corner) is never near.
 */
export function nearBeacon(
  x: number,
  y: number,
  button: { left: number; top: number; width: number; height: number },
  reach: number,
): boolean {
  if (!(button.width > 0 && button.height > 0)) return false;
  const dx = Math.max(button.left - x, 0, x - (button.left + button.width));
  const dy = Math.max(button.top - y, 0, y - (button.top + button.height));
  return Math.hypot(dx, dy) <= reach;
}

/**
 * Dragging a snapped window out of its zone gives it back its free size, under the pointer at the same share of
 * its width it was grabbed at, like a snapped window in Windows.
 */
export function unsnapFloatRect(free: FloatRect, snapped: FloatRect, pointer: { x: number; y: number }): FloatRect {
  const share = snapped.width > 0 ? (pointer.x - snapped.left) / snapped.width : 0.5;
  return {
    ...free,
    left: pointer.x - share * free.width,
    // The header stays under the pointer: same distance from the top as when it was grabbed.
    top: snapped.top,
  };
}

/** A resize from `edge` by (dx, dy), never smaller than the minimum and never past the screen. */
export function resizeFloatRect(
  start: FloatRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  view: FloatView,
  limits: FloatLimits,
): FloatRect {
  let { left, top, width, height } = start;
  const right = left + width;
  const bottom = top + height;
  if (edge.includes("e")) {
    width = clamp(width + dx, Math.min(limits.minWidth, view.width - left), view.width - left);
  }
  if (edge.includes("s")) {
    height = clamp(height + dy, Math.min(limits.minHeight, view.height - top), view.height - top);
  }
  if (edge.includes("w")) {
    left = clamp(left + dx, 0, right - limits.minWidth);
    width = right - left;
  }
  if (edge.includes("n")) {
    top = clamp(top + dy, 0, bottom - limits.minHeight);
    height = bottom - top;
  }
  return { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) };
}

const dockRank = (id: string) => {
  const index = FLOAT_DOCK_ORDER.indexOf(id);
  return index === -1 ? FLOAT_DOCK_ORDER.length : index;
};

/** The docks on one side, outermost first (FLOAT_DOCK_ORDER, then by id). */
export function docksOnSide(docks: FloatDocks, side: DockSide): { id: string; width: number }[] {
  return Object.entries(docks)
    .filter(([, dock]) => dock.side === side)
    .map(([id, dock]) => ({ id, width: dock.width }))
    .sort((a, b) => dockRank(a.id) - dockRank(b.id) || a.id.localeCompare(b.id));
}

/** How much room the docks take on each side. */
export function floatDockInsets(docks: FloatDocks): { left: number; right: number } {
  const sum = (side: DockSide) => docksOnSide(docks, side).reduce((total, dock) => total + dock.width, 0);
  return { left: sum("left"), right: sum("right") };
}

/**
 * The width of the docks between window `id` and the screen edge on `side`, whether or not `id` is docked there
 * yet: where its side zone starts.
 */
export function outsideDockWidth(docks: FloatDocks, id: string, side: DockSide): number {
  const others = docksOnSide(Object.fromEntries(Object.entries(docks).filter(([other]) => other !== id)), side);
  const rank = dockRank(id);
  return others
    .filter((dock) => dockRank(dock.id) < rank || (dockRank(dock.id) === rank && dock.id.localeCompare(id) < 0))
    .reduce((total, dock) => total + dock.width, 0);
}

/**
 * The flex `order` of a dock's room in the AppShell row: left docks before the sidebar (order -1), right docks
 * after everything; the outermost furthest out.
 */
export function floatDockOrder(docks: FloatDocks, id: string): number | undefined {
  const dock = docks[id];
  if (!dock) return undefined;
  const position = docksOnSide(docks, dock.side).findIndex((entry) => entry.id === id);
  return dock.side === "left" ? -10 + position : 10 - position;
}

const before = (a: string, b: string) =>
  dockRank(a) < dockRank(b) || (dockRank(a) === dockRank(b) && a.localeCompare(b) < 0);

/** The width of the docks ranked before window `id`, on both sides: what its dock may not take (maxDockWidth). */
export function earlierDocksWidth(docks: FloatDocks, id: string): number {
  return Object.entries(docks)
    .filter(([other]) => other !== id && before(other, id))
    .reduce((total, [, dock]) => total + dock.width, 0);
}

/** The room the other windows' docks take on each side: the space window `id` lives in is what is left. */
export interface DockRoom {
  left: number;
  right: number;
}

export function otherDocksRoom(docks: FloatDocks, id: string): DockRoom {
  const others = Object.fromEntries(Object.entries(docks).filter(([other]) => other !== id));
  return floatDockInsets(others);
}

/** The view between the other windows' docks, never narrower than 1px. */
function areaView(view: FloatView, room: DockRoom): FloatView {
  return { ...view, width: Math.max(1, view.width - room.left - room.right) };
}

const shift = (rect: FloatRect, dx: number): FloatRect => ({ ...rect, left: rect.left + dx });

/**
 * The zone under the pointer, with the other windows' docks taken into account (#10004): the side zones start at
 * their inner edge, not behind them at the screen edge.
 */
export function areaZoneAt(x: number, y: number, view: FloatView, room: DockRoom, allowTop = true): SnapZone | null {
  return snapZoneAt(x - room.left, y, areaView(view, room), allowTop);
}

/** A free window stays out of the other windows' docks: it can no longer slide behind a docked Prof. Mari. */
export function clampFloatRectIn(rect: FloatRect, view: FloatView, room: DockRoom, limits: FloatLimits): FloatRect {
  return shift(clampFloatRect(shift(rect, -room.left), areaView(view, room), limits), room.left);
}

/** A free window's resize, kept out of the other windows' docks. */
export function resizeFloatRectIn(
  start: FloatRect,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  view: FloatView,
  room: DockRoom,
  limits: FloatLimits,
): FloatRect {
  return shift(resizeFloatRect(shift(start, -room.left), edge, dx, dy, areaView(view, room), limits), room.left);
}

/**
 * The room the full-screen zone leaves (#10021): the other windows' docks plus the one sidebar while it shows, on
 * its side. A window can still be stretched over the sidebar by hand; only the snap stops at it.
 */
export function withSidebarRoom(room: DockRoom, sidebar: { side: DockSide; width: number }): DockRoom {
  return sidebar.width > 0 ? { ...room, [sidebar.side]: room[sidebar.side] + sidebar.width } : room;
}

/** The top zone fills the space between the other windows' docks, below the top bar. */
export function areaMaxRect(view: FloatView, room: DockRoom): FloatRect {
  return shift(snapZoneRect("max", areaView(view, room), 0), room.left);
}

/*
 * The app's middle (#10024): the docks and the open sidebar leave it at least the top bar's whole row, so its buttons
 * never get cut off. Docks give way in the order they docked: Prof. Mari (FLOAT_DOCK_ORDER) first, then the registry's
 * own order, in which a dock that leaves and comes back goes last. The first ones keep their width, the later ones
 * shrink to their minimum, and when even that does not fit, the last one docked leaves (dockToLeave).
 */

/**
 * What the docks may take between them: the screen less the open sidebar and what the middle needs. `need` 0 (the top
 * bar is hidden or not measured yet) turns the guard off.
 */
export function middleSpare(viewWidth: number, sidebarWidth: number, need: number): number {
  return need > 0 ? Math.max(0, viewWidth - sidebarWidth - need) : Infinity;
}

const listed = (id: string) => dockRank(id) < FLOAT_DOCK_ORDER.length;

/** The docks in the order they keep their room, window `id` added last when it is not docked yet. */
function dockKeepOrder(docks: FloatDocks, id?: string): string[] {
  const ids = Object.keys(docks);
  const order = [
    ...ids.filter(listed).sort((a, b) => dockRank(a) - dockRank(b)),
    ...ids.filter((other) => !listed(other)),
  ];
  if (id !== undefined && !order.includes(id)) order.push(id);
  return order;
}

const minOf = (docks: FloatDocks, id: string, own: number) => (docks[id] ? (docks[id].min ?? 0) : own);

/**
 * Window `id`'s widest as a side dock, so the middle keeps its room: the docks before it at their width, the ones after
 * it at their minimum. Never under its own minimum `min` (it leaves instead, dockToLeave), except Prof. Mari, who
 * never leaves: she gets narrower instead.
 */
export function middleDockCap(docks: FloatDocks, id: string, min: number, spare: number): number {
  if (spare === Infinity) return Infinity;
  const order = dockKeepOrder(docks, id);
  const mine = order.indexOf(id);
  const before = order.slice(0, mine).reduce((total, other) => total + docks[other]!.width, 0);
  const after = order.slice(mine + 1).reduce((total, other) => total + minOf(docks, other, 0), 0);
  return Math.max(listed(id) ? 0 : min, Math.floor(spare - before - after));
}

/** Its widest while its inner edge is dragged: what every other dock leaves as it is now, so nothing else moves. */
export function middleResizeCap(docks: FloatDocks, id: string, min: number, spare: number): number {
  if (spare === Infinity) return Infinity;
  const others = Object.entries(docks).reduce((total, [other, dock]) => (other === id ? total : total + dock.width), 0);
  // Prof. Mari, squeezed under her minimum (middleDockCap), stays there while resized.
  return Math.max(listed(id) ? 0 : min, Math.floor(spare - others));
}

/**
 * The docks a drop at `side` would leave: a panel takes its side from another panel (one panel per side, Prof. Mari
 * excepted), so that one is not counted.
 */
export function docksAfterDrop(docks: FloatDocks, id: string, side: DockSide): FloatDocks {
  if (listed(id)) return docks;
  return Object.fromEntries(
    Object.entries(docks).filter(([other, dock]) => other !== id && (listed(other) || dock.side !== side)),
  );
}

/**
 * The docks at `side` that window `id` would squeeze in outside of instead of replacing (#10047): Prof. Mari keeps
 * the screen edge, so the panels there move in for her. A panel replaces the panel there (docksAfterDrop) and squeezes
 * no one.
 */
export function docksSqueezedBy(docks: FloatDocks, id: string, side: DockSide): string[] {
  if (!listed(id)) return [];
  return docksOnSide(docks, side)
    .map((dock) => dock.id)
    .filter((other) => other !== id && !listed(other));
}

/** Whether window `id` fits as a side dock at `side` with every other dock at its minimum: else that edge stays dark. */
export function dockDropFits(docks: FloatDocks, id: string, side: DockSide, min: number, spare: number): boolean {
  const others = docksAfterDrop(docks, id, side);
  const taken = Object.entries(others).reduce(
    (total, [other, dock]) => (other === id ? total : total + (dock.min ?? 0)),
    0,
  );
  return taken + min <= spare;
}

/** The dock that leaves when the docks no longer fit at their minimum: the last one docked, never Prof. Mari. */
export function dockToLeave(docks: FloatDocks, spare: number): string | null {
  const order = dockKeepOrder(docks);
  const needed = order.reduce((total, id) => total + (docks[id]!.min ?? 0), 0);
  if (needed <= spare) return null;
  for (let index = order.length - 1; index >= 0; index--) if (!listed(order[index]!)) return order[index]!;
  return null;
}
