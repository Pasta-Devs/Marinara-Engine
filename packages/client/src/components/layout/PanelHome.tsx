import {
  Activity,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { findScrollParent } from "../../lib/panel-virtual-list";
import { FLOAT_PANEL_IDS, selectPanelShown, useUIStore, type FloatPanelId } from "../../stores/ui.store";
import { ChatSidebar } from "./ChatSidebar";
import { PanelInWindowContext, PanelLayoutContext, type PanelLayout } from "./panel-layout";
import { PanelFallback } from "./panel-fallback";
import { RIGHT_PANELS } from "./right-panel-panels";

/**
 * A panel that can float renders once (#10004, #10024). Its `PanelHome` keeps the one instance in a DOM node of its
 * own, and that node moves into whichever `PanelSlot` holds the panel now: the sidebar or its floating window. Float,
 * Dock back and crossing 1024px only move the node, so unsaved drafts (Settings: a theme's CSS, an extension being
 * edited), a search, the open folders and the scroll position survive.
 *
 * React events bubble through the React tree, not the DOM: a key pressed in the panel reaches `PanelHome`'s
 * ancestors, never the slot's. So each slot hands over its own key handler (Escape closes the panel it sits in), and
 * the wrapper inside the portal calls the current one.
 */

/**
 * Chats keeps one instance the same way (#10065): its list moves between the sidebar, the phone's sheet and its
 * floating window. Unlike the other panels it mounts at once and runs whenever it has a slot, so on a computer it stays
 * ready behind a panel that holds the sidebar; with no slot (the phone's sheet closed, its window
 * closed) it pauses.
 */
type HomePanelId = FloatPanelId;

type KeyHandler = (event: ReactKeyboardEvent<HTMLElement>) => void;
type HomeSlot = {
  element: HTMLElement;
  layout: PanelLayout;
  inWindow: boolean;
  /** Holds the panel over any slot that mounts after it (the full screen library). */
  front: boolean;
  onKeyDown?: KeyHandler;
};

/** One panel's home: its node, the slots on screen (newest last; it sits in the newest, or a front one) and its kept place. */
interface Home {
  content: HTMLDivElement | null;
  /** A second slot only overlaps for one commit. */
  slots: HomeSlot[];
  current: HomeSlot | null;
  listeners: Set<() => void>;
  /**
   * A moved or detached node forgets its scroll positions and its focus, so they are kept here until it shows again
   * (PanelHome restores them once its slot is visible: a hidden one would ignore them).
   */
  savedScroll: Array<[Element, number]>;
  /**
   * The offset of the container the node sits in. A list panel scrolls there (the sidebar's panel, the window's
   * body), outside the node that moves; Settings scrolls inside it, so this stays 0 for Settings.
   */
  savedOuterScroll: number;
  savedFocus: HTMLElement | null;
  /** A snapshot waits to be restored: until then a later save (hidden, or just re-attached) would only read zeros. */
  restorePending: boolean;
  subscribe: (listener: () => void) => () => void;
  read: () => HomeSlot | null;
}

const homes = new Map<HomePanelId, Home>();

function homeOf(id: HomePanelId): Home {
  let home = homes.get(id);
  if (!home) {
    const created: Home = {
      content: null,
      slots: [],
      current: null,
      listeners: new Set(),
      savedScroll: [],
      savedOuterScroll: 0,
      savedFocus: null,
      restorePending: false,
      subscribe: (listener) => {
        created.listeners.add(listener);
        return () => {
          created.listeners.delete(listener);
        };
      },
      read: () => created.current,
    };
    homes.set(id, created);
    home = created;
  }
  return home;
}

function contentOf(id: HomePanelId): HTMLDivElement {
  const home = homeOf(id);
  if (!home.content) {
    home.content = document.createElement("div");
    home.content.className = "h-full min-h-0";
    home.content.dataset.component = "PanelHome";
    home.content.dataset.panelHome = id;
  }
  return home.content;
}

/**
 * Keeps the scroll offsets and the focus of a node about to move. Activity hides its child, not this node, so a hidden
 * panel is told by its child; hidden, every offset reads 0 and the snapshot taken while it showed stays.
 */
function savePlace(id: HomePanelId, node: HTMLElement) {
  const home = homeOf(id);
  if (home.restorePending || !node.firstElementChild?.getClientRects().length) return;
  home.savedScroll = [];
  for (const element of node.querySelectorAll("*")) {
    if (element.scrollTop > 0) home.savedScroll.push([element, element.scrollTop]);
  }
  home.savedOuterScroll = findScrollParent(node)?.scrollTop ?? 0;
  const focused = document.activeElement;
  // Only while the panel stays shown, so it moves between hosts: a closed panel never pulls focus back.
  home.savedFocus =
    focused instanceof HTMLElement && node.contains(focused) && selectPanelShown(useUIStore.getState(), id)
      ? focused
      : null;
  home.restorePending = true;
}

function restorePlace(id: HomePanelId, node: HTMLElement) {
  const home = homeOf(id);
  if (!home.restorePending) return;
  home.restorePending = false;
  for (const [element, top] of home.savedScroll) if (node.contains(element)) element.scrollTop = top;
  home.savedScroll = [];
  const outer = findScrollParent(node);
  if (outer && home.savedOuterScroll > 0) outer.scrollTop = home.savedOuterScroll;
  home.savedOuterScroll = 0;
  if (home.savedFocus?.isConnected && node.contains(home.savedFocus)) home.savedFocus.focus({ preventScroll: true });
  home.savedFocus = null;
}

function settle(id: HomePanelId) {
  const home = homeOf(id);
  const node = contentOf(id);
  const next = home.slots.filter((slot) => slot.front).at(-1) ?? home.slots.at(-1) ?? null;
  if (next && node.parentElement !== next.element) {
    if (node.parentElement) savePlace(id, node);
    next.element.appendChild(node);
  } else if (!next && node.parentElement) {
    // A host change takes the old slot away before the new one arrives, so a move passes through here too.
    savePlace(id, node);
    node.remove();
  }
  home.current = next;
  for (const listener of home.listeners) listener();
}

/** Where a panel with one instance shows: the sidebar's panel (or the phone's sheet) or its floating window's body. */
export function PanelSlot({
  id,
  layout,
  inWindow = false,
  front = false,
  onKeyDown,
}: {
  id: HomePanelId;
  layout: PanelLayout;
  /** A floating window's body, not the sidebar or the phone's sheet. */
  inWindow?: boolean;
  /** Keeps the panel while slots mount after it. */
  front?: boolean;
  onKeyDown?: KeyHandler;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HomeSlot | null>(null);
  // The hosts pass a new handler every render (a drag renders every frame); a stable forwarder keeps the panel still.
  const keyHandlerRef = useRef(onKeyDown);
  useLayoutEffect(() => {
    keyHandlerRef.current = onKeyDown;
  });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const home = homeOf(id);
    const slot: HomeSlot = { element, layout, inWindow, front, onKeyDown: (event) => keyHandlerRef.current?.(event) };
    slotRef.current = slot;
    home.slots = [...home.slots, slot];
    settle(id);
    return () => {
      // By element: a layout change replaced the entry object.
      home.slots = home.slots.filter((entry) => entry.element !== element);
      slotRef.current = null;
      settle(id);
    };
    // The slot registers once per panel; its layout is updated in place below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot || slot.layout === layout) return;
    const home = homeOf(id);
    const next = { ...slot, layout };
    home.slots = home.slots.map((entry) => (entry === slot ? next : entry));
    slotRef.current = next;
    settle(id);
  }, [id, layout]);

  return <div ref={ref} className="h-full min-h-0" />;
}

/** One panel's single instance, mounted once it first shows, then kept. */
function PanelHome({ id }: { id: HomePanelId }) {
  const home = homeOf(id);
  const shown = useUIStore((s) => selectPanelShown(s, id));
  const slot = useSyncExternalStore(home.subscribe, home.read, () => null);
  const eager = id === "chats";
  const [mounted, setMounted] = useState(eager);
  if (shown && !mounted) setMounted(true);
  // PanelSlot unregisters when its host hides. Keep the content drawn until then, including the exit
  // transition after the panel has logically closed in either the sidebar or a floating window.
  const visible = slot !== null;
  // Runs after Activity has shown it, in the same commit: no frame at the top of the page.
  useLayoutEffect(() => {
    if (visible) restorePlace(id, contentOf(id));
  }, [id, visible, slot]);
  if (!mounted) return null;
  const Panel = id === "chats" ? ChatSidebar : RIGHT_PANELS[id];
  return createPortal(
    // Hidden, it pauses its effects like the sidebar's other panels do.
    <Activity mode={visible ? "visible" : "hidden"}>
      <div className="h-full min-h-0" onKeyDown={(event) => slot?.onKeyDown?.(event)}>
        <PanelLayoutContext.Provider value={slot?.layout ?? "narrow"}>
          <PanelInWindowContext.Provider value={slot?.inWindow ?? false}>
            <Suspense fallback={visible ? <PanelFallback /> : null}>
              <Panel />
            </Suspense>
          </PanelInWindowContext.Provider>
        </PanelLayoutContext.Provider>
      </div>
    </Activity>,
    contentOf(id),
  );
}

/** Every single-instance panel (the floating-capable ones, Chats among them), mounted at AppShell level. */
export function PanelHomes() {
  return (
    <>
      {FLOAT_PANEL_IDS.map((id) => (
        <PanelHome key={id} id={id} />
      ))}
    </>
  );
}
