// ──────────────────────────────────────────────
// UI overhaul (desktop): split view, the second side and the drop targets
//
// The second side is the app itself in a frame (lib/split-view-env.ts), so a
// chat, an editor or a Library page there works on its own while the main
// side keeps going. The two talk by messages: the frame says which page it is
// on (its tab is marked in the tab bar), and the main window tells it what to
// show when something is dropped on it. Saves in either one refresh the other.
// ──────────────────────────────────────────────
import { toggleChatSettings } from "../../lib/chat-settings-close";
import { isApplePlatform, isAskMariShortcut } from "../../lib/command-center";
import { askMariKeyStaysInField, isTypingTarget } from "../../lib/keyboard-shortcuts";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { placeTakesTyping, splitPaneForwardsKey } from "../../lib/navigation-keys";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Columns2, Home, Maximize2, Settings2, X } from "lucide-react";
import {
  SPLIT_PANE,
  SPLIT_PANE_MAIN,
  nextSplitRegion,
  splitRegionStep,
  type SplitPage,
  type SplitRegion,
} from "../../lib/split-view-env";
import { SERVER_SAVED_EVENT, type ServerSavedDetail } from "../../lib/api-client";
import { EVERYTHING, familyOfPath, noteUnknownFamily, queryRootsFor, type SyncFamily } from "./split-sync";
import { queryClient } from "../../lib/query-client";
import { claimSoundOnPress, setSplitSideQuiet, splitSideHasSound } from "../../lib/split-sound-gate";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { overhaulTabKey, useOverhaulStore, type OverhaulSplit, type OverhaulTab } from "../../stores/overhaul.store";
import { useChats } from "../../hooks/use-chats";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";
import { CrumbTrail, useSplitBarTrail } from "./EditorRail";
import { preloadChatSettingsDrawer } from "../chat/ChatCommonOverlays";
import {
  ChatSettingsSummary,
  currentTabNow,
  GamePaneToggle,
  useGamePaneToggleShown,
  TabIcon,
  TabLabel,
  useCurrentTab,
  usePublishTopBarHeight,
} from "./OverhaulTopBar";
import {
  HOME_PAGE,
  SPLIT_DIVIDER,
  clampSplitSize,
  closeSplit,
  endSplitDrag,
  isTabPage,
  openInMain,
  openInSplit,
  pageOfTab,
  setSplitDropHandler,
  showPage,
  splitPageKey,
  setSplitMainFrameWindow,
  useSplitMainFrameStore,
} from "./split-view";

type SplitMessage =
  | { type: "ov-split"; current: SplitPage }
  | { type: "ov-split"; open: SplitPage }
  | { type: "ov-split"; action: "swap" | "only" | "close" }
  /** From the main window to the main side's frame: the top bar's Chat settings button was pressed. */
  | { type: "ov-split"; action: "chat-settings" }
  /**
   * "mine": the sender was clicked, it plays sound now and the receiver goes quiet. "yours": from the main window
   * to the main side's frame, the main side has the sound again.
   */
  | { type: "ov-split"; sound: "mine" | "yours" }
  /**
   * From the main side's frame: whether it must stay for now (unsaved edits, a reply streaming, Chat settings open),
   * and whether Chat settings is open in it.
   */
  | { type: "ov-split"; busy: boolean; chatSettingsOpen: boolean }
  /** From the main window to a frame: F6 landed on that side, so focus its bar. */
  | { type: "ov-split"; action: "focus-bar" }
  /** From a frame: F6 (1) or Shift+F6 (-1) was pressed in it, so the main window moves focus on. */
  | { type: "ov-split"; focus: 1 | -1 }
  /** From a frame: a window key (Ctrl+K, Ctrl+J, Back, the tab keys) pressed in it, for the main window to act on. */
  | { type: "ov-split"; key: ForwardedKey };

type ForwardedKey = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** A key a side passed up, pressed again in the main window, as if the side were part of it (QC panel 5 p6-02). */
function replayForwardedKey(key: ForwardedKey) {
  document.body.dispatchEvent(new KeyboardEvent("keydown", { ...key, bubbles: true, cancelable: true }));
}

const origin = () => window.location.origin;

// ── Saves in one window refresh the other ──
// Both windows read the same server; a save in one (a renamed chat, an edited card) refreshes what the
// other shows, and only that: the broadcast names the families written (split-sync.ts). Other browser tabs
// of the app get the same nudge.
let querySyncUsers = 0;
let stopQuerySync: (() => void) | null = null;

/** Both frames of a split (and the main window) need it once per window, however many sides use it. */
function startQuerySync() {
  querySyncUsers += 1;
  if (querySyncUsers === 1) stopQuerySync = runQuerySync();
  return () => {
    querySyncUsers -= 1;
    if (querySyncUsers === 0) {
      stopQuerySync?.();
      stopQuerySync = null;
    }
  };
}

function runQuerySync() {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel("marinara-split-sync");
  const self = Math.random().toString(36).slice(2);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const families = new Set<SyncFamily>();
  let lastSavedAt = -Infinity;
  const nudge = (family: SyncFamily) => {
    families.add(family);
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      channel.postMessage({ from: self, families: [...families] });
      families.clear();
    }, 250);
  };
  const onSaved = (event: Event) => {
    lastSavedAt = performance.now();
    const path = (event as CustomEvent<ServerSavedDetail | undefined>).detail?.path ?? "";
    const family = familyOfPath(path);
    if (family === EVERYTHING) noteUnknownFamily(path);
    nudge(family);
  };
  // A mutation that saved through the API already announced what it wrote (onSaved). One that didn't (an
  // upload, a stream) can't say what it touched: the other side refreshes everything, as before.
  const unsubscribe = queryClient.getMutationCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "success" && performance.now() - lastSavedAt > 1500)
      nudge(EVERYTHING);
  });
  window.addEventListener(SERVER_SAVED_EVENT, onSaved);
  channel.onmessage = (event: MessageEvent<{ from?: string; families?: SyncFamily[] }>) => {
    if (!event.data?.from || event.data.from === self) return;
    const roots = Array.isArray(event.data.families) ? queryRootsFor(event.data.families) : null;
    if (!roots) {
      void queryClient.invalidateQueries();
      return;
    }
    if (roots.size)
      void queryClient.invalidateQueries({
        predicate: (query) => typeof query.queryKey[0] === "string" && roots.has(query.queryKey[0]),
      });
  };
  return () => {
    unsubscribe();
    window.removeEventListener(SERVER_SAVED_EVENT, onSaved);
    channel.close();
    if (timer) clearTimeout(timer);
  };
}

// ── Main window: the second side ──

/** The two frames' windows, so each side's sound news reaches the other. */
let secondFrameWindow: Window | null = null;
let mainFrameWindow: Window | null = null;
const postTo = (target: Window | null, message: SplitMessage) => target?.postMessage(message, origin());

// ── F6: top bar, main side, second side ──
// The two sides are frames with their own focus, so Tab alone never jumped from one to the other. F6 and Shift+F6 go
// round the three parts; inside a frame the key is passed up, and a side gets focus on its bar's first button.

/** The second side's frame element, while it is there. */
let secondFrameElement: HTMLIFrameElement | null = null;

function firstControl(root: Element | null): HTMLElement | null {
  return (
    root?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
    ) ?? null
  );
}

function splitRegionOf(active: Element | null): SplitRegion {
  if (active && active === secondFrameElement) return "second";
  const main = document.getElementById("mari-main");
  return active && main?.contains(active) ? "main" : "top";
}

/**
 * The side F6 moved to gets an accent frame, as long as focus stays in it (QC panel 6 p6-02: nothing showed which side
 * had focus). A click anywhere, or focus moving to another part, takes the frame off.
 */
function markSplitRegion(region: SplitRegion | null) {
  const root = document.documentElement;
  if (region && region !== "top") root.dataset.ovSplitFocus = region;
  else delete root.dataset.ovSplitFocus;
}

/** The control last focused on the main side (when it is not in its own frame), for F6 to come back to. */
let lastMainFocus: HTMLElement | null = null;

/** A control focused earlier that is still there to go back to. */
function stillFocusable(element: HTMLElement | null): element is HTMLElement {
  return (
    !!element &&
    element.isConnected &&
    element !== element.ownerDocument.body &&
    element.getClientRects().length > 0 &&
    !element.closest("[inert], [hidden], [aria-hidden='true']")
  );
}

function focusSplitRegion(region: SplitRegion) {
  markSplitRegion(region);
  if (region === "second") {
    if (!secondFrameElement) return;
    secondFrameElement.focus();
    postTo(secondFrameElement.contentWindow, { type: "ov-split", action: "focus-bar" });
    return;
  }
  if (region === "main") {
    const frame = document.querySelector<HTMLIFrameElement>(".ov-split-main__frame");
    if (frame && mainFrameWindow) {
      frame.focus();
      postTo(mainFrameWindow, { type: "ov-split", action: "focus-bar" });
      return;
    }
    const main = document.getElementById("mari-main");
    // Back to where the person was on this side, else its title.
    if (stillFocusable(lastMainFocus) && main?.contains(lastMainFocus)) {
      lastMainFocus.focus({ preventScroll: true });
      return;
    }
    const heading = main?.querySelector<HTMLElement>("h1") ?? main;
    if (!heading) return;
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
    return;
  }
  firstControl(document.querySelector(".ov-topbar"))?.focus();
}

/**
 * The divider and the second side's frame. Rendered by AppShell beside the main page. `hidden`: the split
 * doesn't fit for now; the frame stays loaded, out of the way at its last width, and comes back as it was.
 */
export function SplitSide({ split, size, hidden = false }: { split: OverhaulSplit; size: number; hidden?: boolean }) {
  const localize = useLocalizedUiText();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const paneRef = useRef<HTMLElement | null>(null);
  const [src] = useState(
    () => `${window.location.pathname}?ovSplitPane=${encodeURIComponent(JSON.stringify(split.page))}`,
  );
  const [ready, setReady] = useState(false);
  const [resizing, setResizing] = useState(false);
  /** What the frame was last told to open, until it says it's there. */
  const pending = useRef<SplitPage | null>(split.page);
  /** The page the frame says it is on. */
  const frameKey = useRef<string | null>(null);

  useEffect(startQuerySync, []);

  // Only the side clicked last plays sound. Grabbing the divider isn't a click on the main side.
  // Closing the split gives the main window its sound back.
  // F6 / Shift+F6 in the main window (a frame passes its own up, below).
  useEffect(() => {
    secondFrameElement = frameRef.current;
    const onKey = (event: KeyboardEvent) => {
      const step = splitRegionStep(event);
      if (!step) return;
      event.preventDefault();
      focusSplitRegion(nextSplitRegion(splitRegionOf(document.activeElement), step));
    };
    // Focus leaving the framed side (into a frame, the top bar or nowhere) takes its frame off; so does a click.
    let check = 0;
    const onFocusMoved = (event: Event) => {
      if (event.type === "focusin" && event.target instanceof HTMLElement) {
        const main = document.getElementById("mari-main");
        if (main?.contains(event.target) && event.target !== main) lastMainFocus = event.target;
      }
      window.clearTimeout(check);
      check = window.setTimeout(() => {
        const marked = document.documentElement.dataset.ovSplitFocus;
        if (marked && splitRegionOf(document.activeElement) !== marked) markSplitRegion(null);
      });
    };
    const onPointer = () => markSplitRegion(null);
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocusMoved);
    window.addEventListener("blur", onFocusMoved);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocusMoved);
      window.removeEventListener("blur", onFocusMoved);
      window.removeEventListener("pointerdown", onPointer, true);
      window.clearTimeout(check);
      markSplitRegion(null);
      lastMainFocus = null;
      secondFrameElement = null;
    };
  }, []);

  useEffect(() => {
    secondFrameWindow = frameRef.current?.contentWindow ?? null;
    const stop = claimSoundOnPress(
      () => {
        post({ type: "ov-split", sound: "mine" });
        // The main side in its own frame (a narrow main side) is the main side too.
        postTo(mainFrameWindow, { type: "ov-split", sound: "yours" });
      },
      (target) => target instanceof Element && target.closest(".ov-split-divider") !== null,
    );
    return () => {
      stop();
      secondFrameWindow = null;
      setSplitSideQuiet(false);
      postTo(mainFrameWindow, { type: "ov-split", sound: "yours" });
    };
  }, []);

  const post = (message: SplitMessage) => frameRef.current?.contentWindow?.postMessage(message, origin());

  // Hidden, the second side goes quiet and the main window plays sound. Its last width stays, so the app in
  // the frame keeps its layout instead of laying itself out again for an empty box.
  const [hiddenWidth, setHiddenWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!hidden) return;
    setSplitSideQuiet(false);
    post({ type: "ov-split", sound: "mine" });
    postTo(mainFrameWindow, { type: "ov-split", sound: "yours" });
  }, [hidden]);
  useLayoutEffect(() => {
    if (hidden) return;
    const width = paneRef.current?.getBoundingClientRect().width;
    if (width) setHiddenWidth(width);
  }, [hidden, size]);

  // The frame's news: the page it is on, and its bar's buttons.
  useEffect(() => {
    const onMessage = (event: MessageEvent<SplitMessage>) => {
      if (event.origin !== origin() || event.source !== frameRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== "ov-split") return;
      if ("sound" in data) {
        setSplitSideQuiet(true);
        postTo(mainFrameWindow, { type: "ov-split", sound: "mine" });
        return;
      }
      if ("focus" in data) return focusSplitRegion(nextSplitRegion("second", data.focus));
      if ("key" in data) return replayForwardedKey(data.key);
      if ("busy" in data) return;
      const store = useOverhaulStore.getState();
      const current = store.split;
      if (!current) return;
      if ("current" in data) {
        setReady(true);
        frameKey.current = splitPageKey(data.current);
        if (pending.current) {
          // Still on the way to the page it was sent to: news from before that is stale.
          if (splitPageKey(pending.current) !== frameKey.current)
            return post({ type: "ov-split", open: pending.current });
          pending.current = null;
        }
        if (splitPageKey(current.page) === frameKey.current) return;
        if (isTabPage(data.current)) store.touchTab(data.current as OverhaulTab);
        store.setSplit({ ...current, page: data.current });
      } else if ("action" in data) {
        if (data.action === "swap") store.setSplit({ ...current, side: current.side === "left" ? "right" : "left" });
        else if (data.action === "close") closeSplit();
        else if (data.action === "only") {
          closeSplit();
          openInMain(current.page);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // A page dropped on the second side (or traded with the main side): tell the frame.
  useEffect(() => {
    if (splitPageKey(split.page) === frameKey.current) return;
    pending.current = split.page;
    if (ready) post({ type: "ov-split", open: split.page });
  }, [ready, split.page]);

  // The main side opens the page that is on the second side: the two sides trade pages.
  // Closing the tab that was on either side gives the other side the whole room.
  const mainTab = useCurrentTab();
  const tabs = useOverhaulStore((s) => s.tabs);
  const previousMain = useRef<SplitPage>(pageOfTab(mainTab));
  useEffect(() => {
    const main = pageOfTab(mainTab);
    const before = previousMain.current;
    previousMain.current = main;
    const store = useOverhaulStore.getState();
    const current = store.split;
    if (!current || splitPageKey(main) !== splitPageKey(current.page)) return;
    const stillOpen = !isTabPage(before) || store.tabs.some((tab) => overhaulTabKey(tab) === splitPageKey(before));
    if (stillOpen && splitPageKey(before) !== splitPageKey(main)) store.setSplit({ ...current, page: before });
    else closeSplit();
  }, [mainTab]);
  useEffect(() => {
    if (isTabPage(split.page) && !tabs.some((tab) => overhaulTabKey(tab) === splitPageKey(split.page))) closeSplit();
  }, [split.page, tabs]);

  // Drag the divider to give one side more room; double-click evens them out.
  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const main = document.getElementById("mari-main");
    const pane = paneRef.current;
    if (!main || !pane) return;
    event.preventDefault();
    const a = main.getBoundingClientRect();
    const b = pane.getBoundingClientRect();
    const left = Math.min(a.left, b.left);
    const width = Math.max(a.right, b.right) - left;
    // Where the second page sits on screen (a right-to-left page puts the "left" side on the right).
    const paneOnLeft = b.left < a.left;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    setResizing(true);
    // The main side's own frame (a narrow main side) must not swallow the pointer either.
    document.documentElement.setAttribute("data-ov-split-resizing", "");
    let frame = 0;
    const apply = (clientX: number) => {
      const x = clientX - left;
      const share = paneOnLeft ? x / width : 1 - x / width;
      const current = useOverhaulStore.getState().split;
      if (current) useOverhaulStore.getState().setSplit({ ...current, size: clampSplitSize(share, width) });
    };
    const move = (moveEvent: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => apply(moveEvent.clientX));
    };
    const stop = (stopEvent: PointerEvent) => {
      cancelAnimationFrame(frame);
      // A quick flick lets go before the last queued move ran: land where the pointer let go (Firefox QC, FF4).
      if (stopEvent.type === "pointerup") apply(stopEvent.clientX);
      setResizing(false);
      document.documentElement.removeAttribute("data-ov-split-resizing");
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };
  const nudge = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.1 : 0.03;
    // The arrows move the divider the way they point, wherever the second page sits on screen (right to left too).
    const main = document.getElementById("mari-main")?.getBoundingClientRect();
    const pane = paneRef.current?.getBoundingClientRect();
    const paneOnLeft = main && pane ? pane.left < main.left : split.side === "left";
    const towardSecond = paneOnLeft ? "ArrowLeft" : "ArrowRight";
    const towardMain = paneOnLeft ? "ArrowRight" : "ArrowLeft";
    let next: number | null = null;
    if (event.key === towardMain) next = split.size + step;
    else if (event.key === towardSecond) next = split.size - step;
    if (next === null) return;
    event.preventDefault();
    const room = main && pane ? Math.max(main.right, pane.right) - Math.min(main.left, pane.left) : window.innerWidth;
    useOverhaulStore.getState().setSplit({ ...split, size: clampSplitSize(next, room) });
  };
  // A split that closes mid-drag never gets its pointerup: don't leave the page marked as resizing.
  useEffect(() => () => document.documentElement.removeAttribute("data-ov-split-resizing"), []);
  const sizeRange = (() => {
    const main = typeof document === "undefined" ? null : document.getElementById("mari-main");
    const room = main ? main.getBoundingClientRect().width + (paneRef.current?.getBoundingClientRect().width ?? 0) : 0;
    return room > 0 ? [clampSplitSize(0, room), clampSplitSize(1, room)] : [0, 1];
  })();

  const left = split.side === "left";
  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={localize("Resize split view")}
        aria-valuemin={Math.round(sizeRange[0]! * 100)}
        aria-valuemax={Math.round(sizeRange[1]! * 100)}
        aria-valuenow={Math.round(size * 100)}
        tabIndex={0}
        className={cn("ov-split-divider", resizing && "is-resizing")}
        hidden={hidden}
        style={{ order: left ? -1 : 0, flexBasis: SPLIT_DIVIDER, ...(hidden ? { display: "none" } : null) }}
        onPointerDown={startResize}
        onDoubleClick={() => useOverhaulStore.getState().setSplit({ ...split, size: 0.5 })}
        onKeyDown={nudge}
      />
      <section
        ref={paneRef}
        data-component="SplitViewSide"
        data-side={split.side}
        aria-label={localize("Second page")}
        className={cn("ov-split-pane", resizing && "is-resizing")}
        aria-hidden={hidden || undefined}
        inert={hidden || undefined}
        style={
          (hidden
            ? {
                // Under the main side, so it never widens the page.
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: hiddenWidth ?? 480,
                maxWidth: "100%",
                zIndex: -1,
                visibility: "hidden",
                pointerEvents: "none",
              }
            : { order: left ? -2 : 0, flex: `${size} 1 0px` }) as CSSProperties
        }
      >
        <iframe ref={frameRef} src={src} title={localize("Second page")} className="ov-split-pane__frame" />
        {/* The app in the frame takes a moment to start: a spinner, not a blank side (QC panel 3, p6-01). */}
        {ready ? null : (
          <div className="ov-split-pane__loading">
            <Spinner size="lg" label={localize("Loading")} />
          </div>
        )}
      </section>
    </>
  );
}

// ── Main window: the main side in its own frame ──

/**
 * A narrow main side (below SPLIT_PANE_PHONE_WIDTH): its page in a frame, so it takes the tablet or phone
 * layout from its own width like the second side (owner decision #8). Rendered by AppShell inside #mari-main
 * while useSplitMainFramed says so. The main window still decides what the main side shows (top bar tabs, the
 * Chats list, the Library pane): it tells the frame, and the frame says where it went. `shown` is false until
 * the frame has loaded; the page in the window stays up until then.
 */
export function SplitMainFrame({ shown }: { shown: boolean }) {
  const localize = useLocalizedUiText();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const mainTab = useCurrentTab();
  const docsTabs = useOverhaulStore((s) => s.docsTabs);
  const page = useMemo(() => pageOfTab(mainTab), [mainTab, docsTabs]);
  const [src] = useState(
    () => `${window.location.pathname}?ovSplitPane=${encodeURIComponent(JSON.stringify(page))}&ovSplitMain=1`,
  );
  const ready = useSplitMainFrameStore((s) => s.ready);
  /** What the frame was last told to open, until it says it's there. */
  const pending = useRef<SplitPage | null>(page);
  /** The page the frame says it is on. */
  const frameKey = useRef<string | null>(null);

  useEffect(startQuerySync, []);

  const post = (message: SplitMessage) => postTo(frameRef.current?.contentWindow ?? null, message);

  useEffect(() => {
    mainFrameWindow = frameRef.current?.contentWindow ?? null;
    setSplitMainFrameWindow(mainFrameWindow);
    return () => {
      mainFrameWindow = null;
      setSplitMainFrameWindow(null);
      useSplitMainFrameStore.setState({ ready: false, busy: false, chatSettingsOpen: false });
    };
  }, []);

  // The frame's news: where it is, its bar's buttons, a click (sound), and whether it may go away.
  useEffect(() => {
    const onMessage = (event: MessageEvent<SplitMessage>) => {
      if (event.origin !== origin() || event.source !== frameRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== "ov-split") return;
      if ("sound" in data) {
        // Clicked: the main side (this window and its frame) plays sound, the second side goes quiet.
        setSplitSideQuiet(false);
        postTo(secondFrameWindow, { type: "ov-split", sound: "mine" });
        return;
      }
      if ("focus" in data) return focusSplitRegion(nextSplitRegion("main", data.focus));
      if ("key" in data) return replayForwardedKey(data.key);
      if ("busy" in data) {
        useSplitMainFrameStore.setState({ busy: data.busy, chatSettingsOpen: data.chatSettingsOpen });
        return;
      }
      if ("current" in data) {
        if (!useSplitMainFrameStore.getState().ready) {
          useSplitMainFrameStore.setState({ ready: true });
          // The second side had the sound when this frame came: it starts quiet.
          if (!splitSideHasSound()) post({ type: "ov-split", sound: "mine" });
        }
        frameKey.current = splitPageKey(data.current);
        if (pending.current) {
          if (splitPageKey(pending.current) !== frameKey.current)
            return post({ type: "ov-split", open: pending.current });
          pending.current = null;
        }
        // The frame went somewhere on its own: the main side is there now.
        if (splitPageKey(pageOfTab(currentTabNow())) !== frameKey.current) showPage(data.current);
        return;
      }
      if ("action" in data) {
        const store = useOverhaulStore.getState();
        const current = store.split;
        if (data.action === "swap" && current)
          store.setSplit({ ...current, side: current.side === "left" ? "right" : "left" });
        else if (data.action === "close" || data.action === "only") closeSplit();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The top bar, the Chats list or the Library pane opened something on the main side: tell the frame.
  const pageKey = splitPageKey(page);
  useEffect(() => {
    if (pageKey === frameKey.current) return;
    pending.current = page;
    if (ready) post({ type: "ov-split", open: page });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pageKey]);

  return (
    <div
      data-component="SplitViewMain"
      aria-hidden={shown ? undefined : true}
      inert={!shown || undefined}
      className={cn("ov-split-main", !shown && "is-loading")}
    >
      <iframe ref={frameRef} src={src} title={localize("Main page")} className="ov-split-main__frame" />
    </div>
  );
}

// ── Main window: where a drag can land ──

type Target = { where: "left" | "right" | "main" | "second"; box: DOMRect };

/**
 * Shown while a tab (or Home, a Library section, a chat, the Docs button) is dragged. With one page, the
 * outer quarter of each side splits the page; with two, a drop on a side shows it there.
 */
export function SplitDropOverlay() {
  const localize = useLocalizedUiText();
  const drag = useOverhaulStore((s) => s.splitDrag);
  const split = useOverhaulStore((s) => s.split);
  const [area, setArea] = useState<DOMRect | null>(null);
  const [target, setTarget] = useState<Target | null>(null);

  useLayoutEffect(() => {
    const main = document.getElementById("mari-main");
    const pane = document.querySelector<HTMLElement>('[data-component="SplitViewSide"]');
    if (!main) return;
    const a = main.getBoundingClientRect();
    const b = pane?.getBoundingClientRect() ?? a;
    const left = Math.min(a.left, b.left);
    const right = Math.max(a.right, b.right);
    setArea(new DOMRect(left, a.top, right - left, a.height));
  }, [split]);

  /** The target under x, y: an outer quarter (one page) or a side (two pages). */
  const pick = (x: number, y: number): Target | null => {
    if (!area || y < area.top || y > area.bottom || x < area.left || x > area.right) return null;
    if (split) {
      const pane = document.querySelector<HTMLElement>('[data-component="SplitViewSide"]')?.getBoundingClientRect();
      const main = document.getElementById("mari-main")?.getBoundingClientRect();
      if (pane && x >= pane.left && x <= pane.right) return { where: "second", box: pane };
      if (main) return { where: "main", box: main };
      return null;
    }
    const edge = Math.max(120, area.width * 0.25);
    const half = (area.width - SPLIT_DIVIDER) / 2;
    if (x <= area.left + edge) return { where: "left", box: new DOMRect(area.left, area.top, half, area.height) };
    if (x >= area.right - edge)
      return { where: "right", box: new DOMRect(area.right - half, area.top, half, area.height) };
    return null;
  };
  const show = (next: Target | null) =>
    setTarget((before) =>
      before?.where === next?.where && before?.box.width === next?.box.width && before?.box.left === next?.box.left
        ? before
        : next,
    );
  const land = (x: number, y: number) => {
    const spot = pick(x, y);
    const page = useOverhaulStore.getState().splitDrag;
    setTarget(null);
    if (!spot || !page) return false;
    if (spot.where === "left" || spot.where === "right") openInSplit(page, spot.where);
    else if (spot.where === "second") openInSplit(page);
    else openInMain(page);
    return true;
  };
  const latest = useRef({ pick, show, land });
  latest.current = { pick, show, land };

  useEffect(() => {
    // A drag that ends anywhere else (Escape, a drop on the tab bar) clears it.
    const clear = () => endSplitDrag();
    // The chat list drags rows its own way: follow the pointer here, and land where it lets go.
    const follow = (event: MouseEvent | TouchEvent) => {
      // The browser sends no mouse moves during its own drag, and the chat list's drag holds a button down. A move
      // with no button held means the drag is over and its end never reached us (its source left the page
      // mid-drag, say): drop the targets instead of leaving them lit under a free pointer (tester, Dec 17).
      if (!("touches" in event) && (event.buttons & 1) === 0) {
        if (useOverhaulStore.getState().splitDrag) {
          setTarget(null);
          endSplitDrag();
        }
        return;
      }
      const point = "touches" in event ? event.touches[0] : event;
      if (point) latest.current.show(latest.current.pick(point.clientX, point.clientY));
    };
    setSplitDropHandler((x, y) => latest.current.land(x, y));
    window.addEventListener("dragend", clear, true);
    window.addEventListener("drop", clear);
    window.addEventListener("mousemove", follow);
    window.addEventListener("touchmove", follow, { passive: true });
    return () => {
      setSplitDropHandler(null);
      window.removeEventListener("dragend", clear, true);
      window.removeEventListener("drop", clear);
      window.removeEventListener("mousemove", follow);
      window.removeEventListener("touchmove", follow);
    };
  }, []);

  if (!area || !drag) return null;

  const over = (event: React.DragEvent) => {
    const next = pick(event.clientX, event.clientY);
    if (next) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    }
    show(next);
  };
  const drop = (event: React.DragEvent) => {
    event.preventDefault();
    land(event.clientX, event.clientY);
    endSplitDrag();
  };

  const label =
    target?.where === "left"
      ? localize("Open on the left")
      : target?.where === "right"
        ? localize("Open on the right")
        : target
          ? localize("Show here")
          : null;

  return (
    <div
      className="ov-split-drop"
      data-component="SplitViewDropTargets"
      style={{ left: area.left, top: area.top, width: area.width, height: area.height }}
      onDragOver={over}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null);
      }}
      onDrop={drop}
    >
      {split ? null : (
        <>
          <span className="ov-split-drop__edge is-left" aria-hidden="true" />
          <span className="ov-split-drop__edge is-right" aria-hidden="true" />
        </>
      )}
      {target ? (
        <div
          className="ov-split-drop__preview"
          style={{
            left: target.box.left - area.left,
            top: 0,
            width: target.box.width,
            height: area.height,
          }}
        >
          <span className="ov-split-drop__label">
            <Columns2 size={14} aria-hidden="true" />
            {label}
          </span>
        </div>
      ) : null}
    </div>
  );
}

// ── Inside the frame: the second side ──

/** Runs in the frame before its first paint: open the page it was made for, without the side panes. */
export function startSplitPane() {
  if (!SPLIT_PANE) return;
  useUIStore.setState({ sidebarOpen: false, rightPanelOpen: false });
  showPage(SPLIT_PANE);
  startQuerySync();

  // The control last focused in this side, for F6 to come back to.
  let lastPaneFocus: HTMLElement | null = null;
  document.addEventListener("focusin", (event) => {
    if (event.target instanceof HTMLElement && event.target !== document.body) lastPaneFocus = event.target;
  });
  // The main window tells the frame what to show.
  window.addEventListener("message", (event: MessageEvent<SplitMessage>) => {
    if (event.origin !== origin() || event.source !== window.parent) return;
    const data = event.data;
    if (data?.type === "ov-split" && "open" in data) showPage(data.open);
    if (data?.type === "ov-split" && "action" in data && data.action === "chat-settings") {
      void preloadChatSettingsDrawer();
      toggleChatSettings(null);
    }
    if (data?.type === "ov-split" && "action" in data && data.action === "focus-bar") {
      // F6 lands in the side's page itself, like the main side: a chat's message box, else the page's title
      // (QC panel 5 p6-02: it stopped on the frame, and only a further Tab went in). The frame's window takes
      // focus first, or the browser keeps it on the frame element.
      window.focus();
      const main = document.getElementById("mari-main");
      // Back to the control last used on this side, when it is still there (QC panel 6 p6-02).
      const target =
        (stillFocusable(lastPaneFocus) ? lastPaneFocus : null) ??
        (placeTakesTyping(currentTabNow()) ? main?.querySelector<HTMLElement>("textarea:not([disabled])") : null) ??
        main?.querySelector<HTMLElement>("h1") ??
        firstControl(main) ??
        firstControl(document.querySelector("[data-split-bar]"));
      if (target && !target.matches("textarea, button, a[href], input, select, [tabindex]"))
        target.setAttribute("tabindex", "-1");
      target?.focus({ preventScroll: true });
    }
    // The other side was clicked: it has the sound now ("yours": this side has it again).
    if (data?.type === "ov-split" && "sound" in data) setSplitSideQuiet(data.sound !== "yours");
  });
  // The main side's frame tells the main window while it must stay (unsaved edits, a reply streaming), so a
  // wider main side waits for them before it takes the page back.
  if (SPLIT_PANE_MAIN) {
    let last = "";
    const report = () => {
      const chatSettingsOpen = useFloatingWindowStore.getState().open[CHAT_SETTINGS_WINDOW_ID] === true;
      const busy = useUIStore.getState().editorDirty || useChatStore.getState().isStreaming || chatSettingsOpen;
      const key = `${busy}:${chatSettingsOpen}`;
      if (key === last) return;
      last = key;
      window.parent.postMessage({ type: "ov-split", busy, chatSettingsOpen } satisfies SplitMessage, origin());
    };
    useUIStore.subscribe(report);
    useChatStore.subscribe(report);
    useFloatingWindowStore.subscribe(report);
    report();
  }
  // F6 here: the main window moves focus to the next part of the split.
  // Ctrl+K, Ctrl+J, Back / Forward and the tab keys belong to the window too: the side passes them up, so Search and
  // Professor Mari open over the whole window and the tab keys move its tabs (QC panel 5 p6-02).
  const apple = isApplePlatform();
  window.addEventListener(
    "keydown",
    (event) => {
      const step = splitRegionStep(event);
      if (step) {
        event.preventDefault();
        window.parent.postMessage({ type: "ov-split", focus: step } satisfies SplitMessage, origin());
        return;
      }
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      // A dialog or Search open in this side keeps its own keys (Escape, Ctrl+K to close it).
      if (useUIStore.getState().omnibarOpen || isModalOverlayOpen()) return;
      if (!splitPaneForwardsKey(event, { apple, typing: isTypingTarget(event.target) })) return;
      // Ctrl+J in a text box off a Mac stays the box's (a Japanese IME's key, #9129), as in the window.
      if (isAskMariShortcut(event, apple) && askMariKeyStaysInField(event, apple)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const { key, code, ctrlKey, metaKey, altKey, shiftKey } = event;
      window.parent.postMessage(
        { type: "ov-split", key: { key, code, ctrlKey, metaKey, altKey, shiftKey } } satisfies SplitMessage,
        origin(),
      );
    },
    true,
  );
  // This side was clicked: take the sound (it starts quiet, see split-sound-gate).
  claimSoundOnPress(() =>
    window.parent.postMessage({ type: "ov-split", sound: "mine" } satisfies SplitMessage, origin()),
  );
}

/** The second side's own bar: what it shows, Chat settings for a chat, and swap / only this / close. */
export function SplitPaneBar({ phone = false }: { phone?: boolean }) {
  const localize = useLocalizedUiText();
  const barRef = useRef<HTMLElement | null>(null);
  // In the phone layout the phone top bar under this one publishes the height.
  usePublishTopBarHeight(phone ? NO_BAR : barRef);
  // Phone layout: the app starts below this bar (index.html's guard rules hold the app's position).
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-ov-split-phone", phone);
    return () => document.documentElement.removeAttribute("data-ov-split-phone");
  }, [phone]);
  const { data: chats = [] } = useChats();
  const current = useCurrentTab();
  const docsTabs = useOverhaulStore((s) => s.docsTabs);
  const page = useMemo<SplitPage>(
    () =>
      current?.kind === "docs"
        ? { kind: "docs", id: current.id, path: docsTabs[current.id] ?? null }
        : current
          ? { kind: current.kind, id: current.id }
          : HOME_PAGE,
    [current, docsTabs],
  );
  const pageKey = splitPageKey(page);
  useEffect(() => {
    window.parent.postMessage({ type: "ov-split", current: page } satisfies SplitMessage, origin());
    // The key is what matters: a new Docs path on the same tab is the frame's own business.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);

  // An open Library item (or a page inside one) puts its crumb trail here instead of in the page.
  // "Library" is left out: the section's icon leads the trail, and the side has no Library pane to open.
  const fullTrail = useSplitBarTrail();
  const trail = fullTrail && fullTrail.length > 2 && !fullTrail[0]?.onClick ? fullTrail.slice(1) : fullTrail;
  const activeChatId = useChatStore((s) => s.activeChatId);
  const chatSettingsOpen = useFloatingWindowStore((s) => s.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const activeChat = current?.kind === "chat" ? chats.find((chat) => chat.id === activeChatId) : undefined;
  const gamePaneToggleShown = useGamePaneToggleShown(activeChat);
  const send = (action: "swap" | "only" | "close") =>
    window.parent.postMessage({ type: "ov-split", action } satisfies SplitMessage, origin());

  const bar = (
    <header
      ref={barRef}
      className={cn("ov-splitbar", phone && "ov-splitbar--phone")}
      // The second side's top bar: themes style it with the same hooks as the main one (theme nitpick
      // audit SV11), so it takes the TopBar component name too. data-split-bar tells the two apart.
      data-component="TopBar"
      data-split-bar=""
      data-mari-part="top-bar"
      data-overhaul-topbar="true"
    >
      <span className={cn("ov-splitbar__page ov-tab", trail && "has-trail")}>
        {current && trail ? (
          <>
            <TabIcon tab={current} chats={chats} />
            <CrumbTrail items={trail} className="ov-splitbar__crumbs" />
          </>
        ) : current ? (
          <>
            <TabIcon tab={current} chats={chats} />
            <TabLabel tab={current} chats={chats} />
          </>
        ) : (
          <>
            <Home size={14} aria-hidden="true" className="ov-tab__icon" />
            <span className="ov-tab__label">{localize("Home")}</span>
          </>
        )}
      </span>
      {activeChat ? (
        <button
          type="button"
          className={cn(phone ? "ov-icon-btn ov-icon-btn--sm" : "ov-text-btn", chatSettingsOpen && "is-on")}
          title={phone ? localize("Chat settings") : undefined}
          aria-label={phone ? localize("Chat settings") : undefined}
          aria-expanded={chatSettingsOpen}
          data-window-opener={CHAT_SETTINGS_WINDOW_ID}
          onClick={(event) => {
            void preloadChatSettingsDrawer();
            toggleChatSettings(event.currentTarget);
          }}
        >
          <Settings2 size={phone ? 14 : 15} aria-hidden="true" />
          {phone ? null : (
            <>
              <span>{localize("Chat settings")}</span>
              <ChatSettingsSummary chat={activeChat} fallback="" />
            </>
          )}
        </button>
      ) : null}
      {gamePaneToggleShown && !phone ? <GamePaneToggle /> : null}
      <span className="ov-splitbar__fill" />
      <button
        type="button"
        className="ov-icon-btn ov-icon-btn--sm"
        title={localize("Swap sides")}
        aria-label={localize("Swap sides")}
        onClick={() => send("swap")}
      >
        <ArrowLeftRight size={14} />
      </button>
      {/* Both sides' bars show the same buttons (QC panel 4 #20); on the main side "only" closes the split. */}
      <button
        type="button"
        className="ov-icon-btn ov-icon-btn--sm"
        title={localize("Show only this page")}
        aria-label={localize("Show only this page")}
        onClick={() => send("only")}
      >
        <Maximize2 size={14} />
      </button>
      <button
        type="button"
        className="ov-icon-btn ov-icon-btn--sm"
        title={localize("Close split view")}
        aria-label={localize("Close split view")}
        onClick={() => send("close")}
      >
        <X size={14} />
      </button>
    </header>
  );
  // The phone shell's panels are placed against the window, so its bar goes above the app (before #root),
  // and the app starts below it (AppShell).
  return phone ? createPortal(bar, phoneBarHost()) : bar;
}

const NO_BAR = { current: null };

function phoneBarHost() {
  let host = document.getElementById("ov-split-phone-bar");
  if (!host) {
    host = document.createElement("div");
    host.id = "ov-split-phone-bar";
    const root = document.getElementById("root");
    if (root?.parentNode) root.parentNode.insertBefore(host, root);
    else document.body.prepend(host);
  }
  return host;
}
