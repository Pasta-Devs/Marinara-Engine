// ──────────────────────────────────────────────
// UI overhaul (desktop): split view, browser style
//
// Drag a tab (or Home, a Library section, a chat from the chat list, the Docs
// button) to the far left or right of the page and drop it there: the page
// splits, with what you dragged on that side and the page you were on beside
// it. The tab bar, chat list and Library pane keep working on the main side;
// the second side has a slim bar of its own (swap sides, show only it, close).
// Phones never split; the phone shell has no room for two pages.
//
// Each side takes its layout from its own width: below SPLIT_PANE_PHONE_WIDTH a
// side shows the tablet or phone layout. The second side is a frame, so it does
// that by itself; the main side becomes a frame too while it is that narrow
// (SplitMainFrame), with the top bar and the right sidebar still driving it.
//
// This file is the light part (state and actions). The second side, its frame
// and the drop targets are in SplitView.tsx, loaded when first needed.
// ──────────────────────────────────────────────
import { useEffect, useRef, useState, type RefObject } from "react";
import { create } from "zustand";
import { SPLIT_PANE_PHONE_WIDTH, nextSplitMainFramed, type SplitPage } from "../../lib/split-view-env";
import { overhaulTabKey, useOverhaulStore, type OverhaulTab } from "../../stores/overhaul.store";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { activateTab, currentTabNow, goHome } from "./OverhaulTopBar";

export const SPLIT_MIME = "application/x-marinara-split-page";
/** The main side never gets narrower than this. */
export const SPLIT_MIN_SIDE = 440;
/** The second side can go down to phone width: below SPLIT_PANE_PHONE_WIDTH it shows the tablet or phone layout. */
export const SPLIT_MIN_SECOND = 340;
/** Room needed for two pages; with less, the page shows one side only. */
export const SPLIT_MIN_ROOM = SPLIT_MIN_SIDE + SPLIT_MIN_SECOND + 6;
export const SPLIT_DIVIDER = 6;
export const HOME_PAGE: SplitPage = { kind: "home", id: "main" };

/** Pages that are not tabs (Home, Library sections, the Docs): they are one click away instead. */
const NOT_TABS = new Set(["home", "library", "docs"]);

export const splitPageKey = (page: SplitPage | null) => (page ? `${page.kind}:${page.id}` : "home:main");
export const isTabPage = (page: SplitPage) => !NOT_TABS.has(page.kind);

export function pageOfTab(tab: OverhaulTab | null): SplitPage {
  if (!tab) return HOME_PAGE;
  if (tab.kind === "docs")
    return { kind: "docs", id: tab.id, path: useOverhaulStore.getState().docsTabs[tab.id] ?? null };
  return { kind: tab.kind, id: tab.id };
}

/** Show a page on this window's main side (in the second side's frame, that frame's only side). */
export function showPage(page: SplitPage) {
  if (page.kind === "home") {
    goHome();
    return;
  }
  const store = useOverhaulStore.getState();
  if (page.kind === "docs" && page.path !== undefined) store.setDocsPath(page.id, page.path ?? null);
  if (isTabPage(page)) store.touchTab(page as OverhaulTab);
  activateTab(page as OverhaulTab);
}

/** Load the second side's code ahead of the first drop, so the drop targets show at once. */
export const loadSplitView = () => import("./SplitView");

export function beginSplitDrag(page: SplitPage) {
  void loadSplitView();
  if (useOverhaulStore.getState().splitDrag !== page) useOverhaulStore.getState().setSplitDrag(page);
}

export function endSplitDrag() {
  if (useOverhaulStore.getState().splitDrag) useOverhaulStore.getState().setSplitDrag(null);
}

let dropHandler: ((x: number, y: number) => boolean) | null = null;

/** Set by the drop targets while they're up: lands a drag at x, y, true when it hit one. */
export function setSplitDropHandler(handler: ((x: number, y: number) => boolean) | null) {
  dropHandler = handler;
}

/**
 * The chat list drags rows its own way (not the browser's drag and drop): where such a drag ends, a chat
 * dropped on a split target opens there. True when it did.
 */
export function dropSplitAt(x: number, y: number) {
  const landed = dropHandler ? dropHandler(x, y) : false;
  endSplitDrag();
  return landed;
}

/** Drag props for things that can be dropped at a side to split (Library sections, the Docs button). */
export function splitDragProps(page: () => SplitPage) {
  return {
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.effectAllowed = "copyMove";
      event.dataTransfer.setData(SPLIT_MIME, "1");
      beginSplitDrag(page());
    },
    onDragEnd: endSplitDrag,
  };
}

/**
 * Put a page on the second side. The page you were on stays on the main side; if you split the page
 * you were on, the main side shows what was on the second side (or the next tab, or Home).
 */
export function openInSplit(page: SplitPage, side?: "left" | "right") {
  const store = useOverhaulStore.getState();
  const before = store.split;
  const key = splitPageKey(page);
  const main = pageOfTab(currentTabNow());
  if (isTabPage(page)) store.touchTab(page as OverhaulTab);
  let mainNext: SplitPage | null = null;
  if (splitPageKey(main) === key) {
    if (before && splitPageKey(before.page) !== key) mainNext = before.page;
    else {
      const tabs = store.tabs;
      const at = tabs.findIndex((tab) => overhaulTabKey(tab) === key);
      const others = tabs.filter((tab) => overhaulTabKey(tab) !== key);
      const next = others[Math.max(0, Math.min(at, others.length - 1))];
      mainNext = next ? pageOfTab(next) : page.kind === "home" ? null : HOME_PAGE;
      // Home dragged off Home with no tabs open: there is nothing to show beside it.
      if (!mainNext) return false;
    }
  }
  store.setSplit({ page, side: side ?? before?.side ?? "right", size: before?.size ?? 0.5 });
  if (mainNext) showPage(mainNext);
  return true;
}

/** Show a page on the main side (a drop on it). If it was on the second side, the two sides trade pages. */
export function openInMain(page: SplitPage) {
  showPage(page);
}

export function closeSplit() {
  useOverhaulStore.getState().setSplit(null);
}

/** How long the second side stays loaded while it can't be shown (a narrower window, the tablet turned upright). */
export const SPLIT_KEEP_HIDDEN_MS = 3 * 60_000;

/**
 * Whether the second side's frame is there: while it shows, and for a while after it stops fitting. The
 * frame is a whole app; loading it again costs about 50 server calls, so a window that is snapped narrower
 * and back (or a tablet turned upright and back) finds the second side as it left it. A split that has not
 * shown yet is not loaded hidden.
 */
export function useSplitSideKept(open: boolean, shown: boolean) {
  const seen = useRef(false);
  const [expired, setExpired] = useState(false);
  if (!open) seen.current = false;
  else if (shown) seen.current = true;
  useEffect(() => {
    setExpired(false);
    if (!open || shown) return;
    const timer = setTimeout(() => setExpired(true), SPLIT_KEEP_HIDDEN_MS);
    return () => clearTimeout(timer);
  }, [open, shown]);
  if (open && !shown && expired) seen.current = false;
  return open && (shown || seen.current);
}

/** Room for the two pages: the window minus the chat list and the Library pane. */
export function useSplitRoom(leftWidth: number, rightWidth: number) {
  const [viewport, setViewport] = useState(() => (typeof window === "undefined" ? 1920 : window.innerWidth));
  useEffect(() => {
    const onResize = () => setViewport(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return Math.max(0, viewport - leftWidth - rightWidth);
}

/** The second side's share, kept between its phone-width minimum and the main side's minimum. */
export function clampSplitSize(size: number, room: number) {
  const usable = Math.max(1, room - SPLIT_DIVIDER);
  const min = SPLIT_MIN_SECOND / usable;
  const max = 1 - SPLIT_MIN_SIDE / usable;
  if (min >= max) return Math.min(0.5, Math.max(0, max));
  return Math.min(max, Math.max(min, size));
}

// ── The main side's layout ──

/** How long the main side's width holds still before it changes layout, so a divider drag settles first. */
const SPLIT_MAIN_SETTLE_MS = 200;

/**
 * Not kept: the main side's frame (see useSplitMainFramed). `ready`: it has loaded and shows the main side. `busy`:
 * it must not go away yet. `chatSettingsOpen`: Chat settings is open in it (the top bar's button shows that).
 */
export const useSplitMainFrameStore = create<{ ready: boolean; busy: boolean; chatSettingsOpen: boolean }>(() => ({
  ready: false,
  busy: false,
  chatSettingsOpen: false,
}));

let mainFrameTarget: Window | null = null;

/** SplitMainFrame registers its frame's window here (null when it goes). */
export function setSplitMainFrameWindow(target: Window | null) {
  mainFrameTarget = target;
}

/**
 * The top bar's Chat settings button while the main side is in its frame: Chat settings belongs to the chat on
 * screen, so it opens or closes there. False when the main side is in the window (open it here as usual).
 */
export function toggleChatSettingsInMainFrame() {
  if (!mainFrameTarget || !useSplitMainFrameStore.getState().ready) return false;
  mainFrameTarget.postMessage({ type: "ov-split", action: "chat-settings" }, window.location.origin);
  return true;
}

/** Whether the split's main side (#mari-main) is narrower than the touch layout's width, once it settles. */
function useSplitMainNarrow(main: RefObject<HTMLElement | null>, on: boolean) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const element = main.current;
    if (!on || !element) {
      setNarrow(false);
      return;
    }
    let timer = 0;
    const measure = () => setNarrow(element.getBoundingClientRect().width < SPLIT_PANE_PHONE_WIDTH);
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, SPLIT_MAIN_SETTLE_MS);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(settle);
    observer?.observe(element);
    window.addEventListener("resize", settle);
    settle();
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", settle);
      window.clearTimeout(timer);
    };
  }, [main, on]);
  return on && narrow;
}

/**
 * Whether the main side shows its page in a frame (owner decision #8: a narrow side of a split switches to the
 * tablet or phone layout, the main side too). The page's layout follows the window's width everywhere in the app
 * (media queries, the shell), so a narrow main side gets a window of its own, like the second side: the app in a
 * frame, on the page the main side is on. The top bar and the right sidebar stay in the main window and keep
 * opening things on the main side. A single page (no split) never uses it.
 *
 * The switch waits while the side that would go away has unsaved edits, a reply streaming or Chat settings open,
 * so it never takes any of them away: it happens once they are saved, done or closed. The page in the window stays up until the frame has
 * loaded (`ready` in useSplitMainFrameStore), so there is no blank side.
 */
export function useSplitMainFramed(main: RefObject<HTMLElement | null>, splitOn: boolean) {
  const narrow = useSplitMainNarrow(main, splitOn);
  const editorDirty = useUIStore((s) => s.editorDirty);
  const streaming = useChatStore((s) => s.isStreaming);
  const chatSettingsOpen = useFloatingWindowStore((s) => s.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const ready = useSplitMainFrameStore((s) => s.ready);
  const frameBusy = useSplitMainFrameStore((s) => s.busy);
  // Chat settings is part of the chat on screen (an editor page in it can hold unsaved edits): it stays put too.
  const busyHere = editorDirty || streaming || chatSettingsOpen;
  const [framed, setFramed] = useState(false);
  useEffect(() => {
    setFramed(nextSplitMainFramed({ framed, narrow, busyHere, frameBusy, ready }));
  }, [framed, narrow, busyHere, frameBusy, ready]);
  return { framed, pageHidden: framed && ready };
}
