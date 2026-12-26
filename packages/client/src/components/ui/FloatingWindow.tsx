// Shared floating window: move, resize, pin, lock, close
//
// Every chat window (Chat Settings, popped-out drawers, the Trackers window, the
// chat's control windows) renders through this component so they behave and theme
// alike. A window that opts in (`poppable`) can pop out into a separate browser window (DetachedWindow).
// A minimizable window shrinks to a small button (its bubble) the user can
// place anywhere; on a phone it shows as its bubble and opens as a sheet. Custom
// themes style the stable `mari-window…` classes, the data attributes and the
// `--mari-window-*` variables documented in globals.css.
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { inertOutside } from "../../lib/inert-outside";
import { holdRootFlag } from "../../lib/root-flags";
import { Lock, PictureInPicture2, Pin, Unlock, X } from "lucide-react";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { toast } from "sonner";
import { cn } from "../../lib/utils";
import {
  PHONE_BUBBLE_SIZE_PX,
  RESIZE_EDGES,
  WINDOW_KEYBOARD_LARGE_STEP_PX,
  WINDOW_KEYBOARD_STEP_PX,
  WINDOW_BUBBLE_SIZE_PX,
  WINDOW_MARGIN_PX,
  anchorWindowBubble,
  clampWindowBubble,
  clampWindowGeometry,
  getPhoneBubbleSlot,
  moveWindowGeometry,
  placeWindowBesideBubble,
  readSavedWindowBubble,
  readSavedWindowLayoutBubble,
  resizeWindowGeometry,
  resolveWindowBubble,
  type FloatingWindowId,
  type WindowPoint,
  type ResizeEdge,
  type WindowBounds,
  type WindowGeometry,
  type WindowLayout,
} from "../../lib/floating-window-layout";
import { isInsideOpenLayer, isModalOverlayOpen } from "../../lib/layer-stack";
import { isBrowserExtensionUi } from "../../lib/chat-floating-ui-events";
import { CHAT_VISUAL_VIEWPORT_CHANGE_EVENT } from "../../hooks/use-visual-viewport-chat-bottom";
import { BUBBLE_SNAP_GAP_PX } from "../../lib/window-bubble-snap";
import { DrawerHostContext, type DrawerHost } from "./drawer-host";
import {
  DetachedWindow,
  canOpenDetachedWindow,
  closeDetachedWindow,
  openDetachedWindow,
  type DetachedWindowTarget,
} from "./DetachedWindow";
import { WindowBubble } from "./WindowBubble";
import { useChatToolsMenuStore } from "../../stores/chat-tools-menu.store";
import {
  FLOATING_WINDOW_Z_BASE,
  PHONE_BUBBLE_Z_INDEX,
  TOP_LAYER_WINDOW_Z_INDEX,
  isPhoneWindowLayout,
  takeFloatingWindowFocusRequest,
  takeFloatingWindowFocusHandover,
  noteFloatingWindowFocusHandover,
  takeFloatingWindowOpener,
  useFloatingWindowStore,
} from "../../stores/floating-window.store";
import { WindowTitle } from "../../lib/theme-slots";
import { isOpaqueColor } from "../../lib/opaque-color";
import { afterNextPaint } from "../../lib/after-paint";
import { useDockedPane, useWindowDockStore, type DockWindowInfo } from "../../stores/window-dock.store";
import { cancelDockDrag, endDockDrag, moveDockDrag } from "./window-dock/dock-drag";
import { dropOnTarget } from "./window-dock/dock-actions";
import { WindowMoreMenu } from "./window-dock/WindowMoreMenu";

export type FloatingWindowCloseReason = "close-button" | "escape" | "outside-pointer";

export interface FloatingWindowProps {
  id: FloatingWindowId;
  title: ReactNode;
  titleIcon?: ReactNode;
  /** Rendered after the title, outside the heading (a help button, for example). */
  titleAccessory?: ReactNode;
  /** The window's own buttons in the title bar, before minimize, pin, lock and close (`mari-window__control`). */
  headerControls?: ReactNode;
  /** A title bar button just before close (a popped-out drawer's Put back). */
  closeAccessory?: ReactNode;
  closeLabel: string;
  /** Where the window opens before the user moves it, and where Reset View puts it back. */
  getDefaultLayout: (bounds: WindowBounds, bubbleSize: number) => WindowLayout;
  /** Changing this re-reads the default once the page has updated (a panel the default avoids opened, say). */
  defaultLayoutKey?: string;
  minWidth?: number;
  minHeight?: number;
  /** "sheet" is today's phone panel: no move, resize, pin or lock, and it closes on an outside press. */
  presentation?: "window" | "sheet";
  /**
   * "top": above every overlay, Professor Mari's included, and free to move over the whole viewport below the
   * topbar. For a tool the user opens to watch the app (the server console), never for chat furniture.
   */
  layer?: "chat" | "top";
  /** False: the window takes focus only when the user opens it, never just because focus is free. */
  autoFocus?: boolean;
  /**
   * Keeps a closed window mounted but out of sight, so drawers popped out of it (rendered from inside
   * it) stay open. Showing it again counts as opening it.
   */
  hidden?: boolean;
  /**
   * Drawers inside can pop out into their own windows, which copy this window's look. `title` names
   * this window on their close buttons; `scrollClassName` styles their scrolling body.
   */
  /** windowClassName: classes for popped-out section windows when they should differ from this window's. */
  drawerHost?: { title: string; scrollClassName?: string; windowClassName?: string };
  /**
   * The window can pop out into a separate browser window beside the app (`[data-popped-out="true"]`),
   * where it fills that window: no move, resize, pin or lock, and Escape leaves it be. The same button
   * puts it back; closing the browser window counts as its close button. `title` names it in the
   * browser's frame. Not offered on phones, in the apps (`canOpenDetachedWindow()`) or with `minimizable`.
   */
  poppable?: { title: string };
  /**
   * The window can shrink to a small button you place anywhere (its bubble), showing `icon`; `label`
   * names it. Closing it, Escape and, while unpinned, a press elsewhere shrink it back too.
   * `getDefaultLayout` says whether it starts minimized and where its bubble starts. On a phone
   * ("sheet") it shows as its bubble until tapped and its sheet closes back to the bubble;
   * `getPhoneBubble` says where that bubble starts (the top of the right-edge column otherwise).
   * `bubbleBadge` is drawn on the bubble.
   */
  minimizable?: {
    icon: ReactNode;
    /** A live summary the bubble shows instead of `icon`, as wide as it needs (World State's date and time). */
    banner?: ReactNode;
    label: string;
    getPhoneBubble?: (bounds: WindowBounds, bubbleSize: number) => WindowPoint;
    bubbleBadge?: ReactNode;
    /** Collect this phone launcher in Chat tools; the window and its contents stay here. */
    phoneMenu?: boolean;
    /** A phone shows no bubble: a launcher elsewhere opens the sheet (the tracker strip under the top bar). */
    phoneLauncherElsewhere?: boolean;
  };
  className?: string;
  sheetClassName?: string;
  sheetStyle?: CSSProperties;
  /** As a sheet, the window is modal: the page behind it is inert and it says aria-modal (QC panel 3 AX12). */
  modalSheet?: boolean;
  headerClassName?: string;
  titleClassName?: string;
  bodyClassName?: string;
  bodyRef?: Ref<HTMLDivElement>;
  rootAttributes?: Record<`data-${string}`, string | boolean | undefined>;
  /**
   * An attribute set on <html> while this window is on the page (not popped out), for a page-wide style that
   * follows it (lib/root-flags.ts), e.g. "data-ov-cs-docked" for the docked Chat settings pane.
   */
  rootFlag?: string;
  /** Presses on these targets do not count as "outside" (portalled menus, related dialogs…). */
  ignoreOutsidePointer?: (target: Element) => boolean;
  /**
   * May resolve to `false` when a guard keeps the window open; focus then stays where it is. A
   * minimizable window minimizes instead and does not call it.
   */
  onRequestClose?: (reason: FloatingWindowCloseReason) => void | Promise<boolean>;
  /** Follows the pointer while the title bar is dragged; returning true at "end" keeps the window where it was. */
  onDragMove?: (point: { x: number; y: number }, phase: "move" | "end" | "cancel") => boolean | void;
  children: ReactNode;
}

/**
 * A phone sheet below the topbar, as tall as its content up to the screen. Content that scrolls itself
 * adds PHONE_FULL_SHEET_CLASS, which pins the bottom too, so it gets a bounded height to scroll in.
 */
export const PHONE_SHEET_CLASS =
  "fixed inset-x-2 top-[calc(var(--mari-visual-viewport-offset-top,0px)+3.5rem+env(safe-area-inset-top))] z-[70] max-h-[calc(var(--mari-visual-viewport-height,100dvh)-4.25rem-env(safe-area-inset-top)-var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))] overflow-hidden";
export const PHONE_FULL_SHEET_CLASS =
  "bottom-[calc(0.75rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))]";

/**
 * The first free place for a new bubble: in the row of bubbles along the top, just left of the
 * rightmost run of them (the chat's control bubbles), a snapping gap away; otherwise the first free
 * spot along the top rows from the right edge. `except` is the bubble being placed.
 */
export function findFreeBubble(
  bounds: WindowBounds,
  { size, except }: { size: number; except?: FloatingWindowId },
): WindowPoint {
  const gap = BUBBLE_SNAP_GAP_PX;
  const placements = isPhoneWindowLayout()
    ? useFloatingWindowStore.getState().phoneBubbles
    : useFloatingWindowStore.getState().bubbles;
  const taken = Array.from(document.querySelectorAll<HTMLElement>(".mari-window-bubble"))
    .filter((element) => element.dataset.window !== except && element.getClientRects().length > 0)
    .map((element) => {
      const rect = element.getBoundingClientRect();
      const saved = readSavedWindowBubble(placements[element.dataset.window ?? ""]);
      if (!saved) return rect;
      // Earlier siblings may have reserved a slot in this layout effect before React paints it.
      const point = clampWindowBubble(resolveWindowBubble(saved, bounds), bounds, {
        width: rect.width,
        height: rect.height,
      });
      return { left: point.x, top: point.y, right: point.x + rect.width, bottom: point.y + rect.height };
    });
  const free = (x: number, y: number) =>
    x >= bounds.left &&
    taken.every((rect) => rect.right <= x || rect.left >= x + size || rect.bottom <= y || rect.top >= y + size);
  const topRow = taken.filter((rect) => Math.abs(rect.top - bounds.top) <= 1);
  if (topRow.length > 0) {
    let x = Math.max(...topRow.map((rect) => rect.left)) - gap - size;
    while (x >= bounds.left && !free(x, bounds.top)) {
      const blocking = topRow.find((rect) => rect.left < x + size && rect.right > x);
      if (!blocking) break;
      x = blocking.left - gap - size;
    }
    if (free(x, bounds.top)) return { x, y: bounds.top };
  }
  for (let y = bounds.top; y + size <= bounds.bottom; y += size + gap) {
    for (let x = bounds.right - size; x >= bounds.left; x -= size + gap) {
      if (free(x, y)) return { x, y };
    }
  }
  return { x: bounds.right - size, y: bounds.top };
}

const DEFAULT_MIN_WIDTH = 320;
const DEFAULT_MIN_HEIGHT = 240;
const NO_DRAG_SELECTOR = "button, a, input, select, textarea, [contenteditable='true'], [data-window-no-drag]";
// Escape in a text field belongs to the field (many cancel an edit with it); anywhere else in the
// window it closes an unpinned window. Controls that use Escape themselves call preventDefault.
const KEEPS_ESCAPE_SELECTOR =
  "textarea, [contenteditable='true'], input:not([type='checkbox'], [type='radio'], [type='range'], [type='button'], [type='submit'], [type='reset'], [type='color'], [type='file'])";

const CENTER_CONTENT_SELECTOR = '[data-component="CenterContent"]';
// A shared room's header sits above the host's Game screen, outside its chat mode, and keeps its
// buttons clear of the bubbles too.
const CHAT_WINDOW_TOP_OBSTACLE_SELECTOR =
  "[data-chat-mode] [data-chat-window-top-obstacle], [data-multiplayer-room-header][data-chat-window-top-obstacle]";

/** A closed host may no longer have an opener; keep keyboard users in the active chat. */
export function focusWindowOpener(id: FloatingWindowId) {
  const candidates = [
    takeFloatingWindowOpener(id),
    document.querySelector<HTMLElement>(`[data-window-opener="${CSS.escape(id)}"]`),
    document.querySelector<HTMLElement>("[data-chat-settings-button]"),
    document.querySelector<HTMLElement>("textarea[data-chat-composer]"),
  ];
  candidates
    .find(
      (element) => element?.isConnected && element.getClientRects().length > 0 && !element.closest("[hidden], [inert]"),
    )
    ?.focus({ preventScroll: true });
}

/** The bottom of the top bar, or of a tab group's row under it (that row takes the TopBar name too). */
function topBarBottom(): number | null {
  const bars = document.querySelectorAll<HTMLElement>('[data-component="TopBar"]');
  let bottom: number | null = null;
  for (const bar of bars) {
    const rect = bar.getBoundingClientRect();
    if (rect.height > 0) bottom = Math.max(bottom ?? 0, rect.bottom);
  }
  return bottom;
}

/** The whole viewport below the topbar, minus the window margin: a `layer="top"` window may cover sidebars too. */
export function readTopLayerWindowBounds(): WindowBounds {
  if (typeof window === "undefined") return { left: 0, top: 0, right: 1024, bottom: 768 };
  return {
    left: WINDOW_MARGIN_PX,
    top: Math.max(0, topBarBottom() ?? 0) + WINDOW_MARGIN_PX,
    right: window.innerWidth - WINDOW_MARGIN_PX,
    bottom: window.innerHeight - WINDOW_MARGIN_PX,
  };
}

/**
 * The chat area below the topbar, inside the viewport, minus the window margin. Windows stay over
 * the chat: they never cover their own topbar toggle or a docked sidebar, and follow the chat area
 * when a sidebar opens or the browser resizes.
 */
export function readFloatingWindowBounds(): WindowBounds {
  if (typeof window === "undefined") return { left: 0, top: 0, right: 1024, bottom: 768 };
  const area = document.querySelector<HTMLElement>(CENTER_CONTENT_SELECTOR)?.getBoundingClientRect();
  const topObstacles = Array.from(document.querySelectorAll<HTMLElement>(CHAT_WINDOW_TOP_OBSTACLE_SELECTOR))
    .filter((element) => getComputedStyle(element).visibility === "visible")
    .map((element) => element.getBoundingClientRect())
    .filter(
      (rect) =>
        rect.width > 1 &&
        rect.height > 1 &&
        rect.right > 0 &&
        rect.left < window.innerWidth &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight,
    );
  const composer = Array.from(document.querySelectorAll("[data-chat-mode] [data-chat-composer]"))
    .map((element) =>
      (
        element.closest(".chat-input-container") ??
        element.closest("[data-chat-resource-drop-exclude]") ??
        element
      ).getBoundingClientRect(),
    )
    .find((rect) => rect.width > 1 && rect.height > 1);
  const bottom = Math.min(window.innerHeight, area?.bottom ?? window.innerHeight) - WINDOW_MARGIN_PX;
  // A window may sit flush against its side of the chat area, a sidebar or the screen's own edge: no strip of
  // chat beside it either way (owner, Dec 5 and Dec 6). Only the top and bottom keep the margin.
  const areaLeft = Math.max(0, area?.left ?? 0);
  const areaRight = Math.min(window.innerWidth, area?.right ?? window.innerWidth);
  return {
    left: areaLeft,
    top:
      Math.max(0, topBarBottom() ?? 0, area?.top ?? 0, ...topObstacles.map((rect) => rect.bottom)) + WINDOW_MARGIN_PX,
    right: areaRight,
    bottom: Math.min(bottom, (composer?.top ?? Infinity) - WINDOW_MARGIN_PX),
    ...(composer && {
      besideComposer: { left: composer.left - WINDOW_MARGIN_PX, right: composer.right + WINDOW_MARGIN_PX, bottom },
    }),
  };
}

let safeAreaProbe: HTMLElement | null = null;

/** The device's safe-area insets (notch, home indicator), read through a hidden probe. */
function readSafeAreaInsets() {
  if (!safeAreaProbe?.isConnected) {
    safeAreaProbe = document.createElement("div");
    safeAreaProbe.setAttribute("aria-hidden", "true");
    safeAreaProbe.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
      "padding:env(safe-area-inset-top) var(--mari-safe-area-inset-right) " +
      "var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)) var(--mari-safe-area-inset-left)";
    document.body.appendChild(safeAreaProbe);
  }
  const style = window.getComputedStyle(safeAreaProbe);
  const read = (value: string) => Number.parseFloat(value) || 0;
  return { right: read(style.paddingRight), bottom: read(style.paddingBottom), left: read(style.paddingLeft) };
}

/**
 * Where phone bubbles may sit: the chat below the topbar, inside the safe area, above the on-screen
 * keyboard and above the open chat's message box, so a bubble never covers it. Unlike a computer's,
 * they never reach down beside the box.
 */
export function readPhoneBubbleBounds(): WindowBounds {
  const base = readFloatingWindowBounds();
  const insets = readSafeAreaInsets();
  const viewport = window.visualViewport;
  const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  const composer = Array.from(document.querySelectorAll("[data-chat-mode] [data-chat-composer]"))
    .map((element) =>
      (
        element.closest(".chat-input-container") ??
        element.closest("[data-chat-resource-drop-exclude]") ??
        element
      ).getBoundingClientRect(),
    )
    .find((rect) => rect.width > 1 && rect.height > 1);
  return {
    left: Math.max(base.left, insets.left + WINDOW_MARGIN_PX),
    top: base.top,
    right: Math.min(base.right, window.innerWidth - insets.right - WINDOW_MARGIN_PX),
    bottom: Math.min(
      base.bottom,
      visibleBottom - insets.bottom - WINDOW_MARGIN_PX,
      composer ? composer.top - WINDOW_MARGIN_PX : Infinity,
    ),
  };
}

function sameBounds(left: WindowBounds, right: WindowBounds) {
  const [a, b] = [left.besideComposer, right.besideComposer];
  return (
    left.left === right.left &&
    left.top === right.top &&
    left.right === right.right &&
    left.bottom === right.bottom &&
    a?.left === b?.left &&
    a?.right === b?.right &&
    a?.bottom === b?.bottom
  );
}

/** Phone bubble bounds, kept current through rotation, the keyboard and the message box growing. */
export function usePhoneBubbleBounds(active: boolean): WindowBounds {
  return useLiveBounds(readPhoneBubbleBounds, active);
}

/** A minimized window's button stays over the chat itself: with windows docked beside the chat, a button kept
    over a docked column would cover that column's tabs and buttons (iPad check, Dec 8). Windows still float over
    the columns, so they can be dragged onto them. */
function readWindowBubbleBounds(): WindowBounds {
  const base = readFloatingWindowBounds();
  const chat = document.querySelector<HTMLElement>("[data-dock-chat]")?.getBoundingClientRect();
  if (!chat || chat.width < 1) return base;
  const left = Math.max(base.left, chat.left);
  const right = Math.min(base.right, chat.right);
  return right - left >= 120 ? { ...base, left, right } : base;
}

/** Where a computer's buttons may sit (the chat area below the topbar), kept current. */
export function useWindowBubbleBounds(active: boolean): WindowBounds {
  return useLiveBounds(readWindowBubbleBounds, active);
}

// Input and top chrome can appear after Game controls or be replaced when the active chat changes.
// Observe those mounts only; streaming text and animated style attributes do not matter here.
function observeWindowBounds(update: () => void) {
  const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
  const observed = new Set<Element>();
  const refresh = () => {
    for (const element of observed) {
      if (!element.isConnected) {
        resize?.unobserve(element);
        observed.delete(element);
      }
    }
    for (const element of document.querySelectorAll(
      `${CENTER_CONTENT_SELECTOR}, [data-dock-chat], [data-component="TopBar"], [data-chat-mode] .chat-input-container, [data-chat-input-container], ${CHAT_WINDOW_TOP_OBSTACLE_SELECTOR}`,
    )) {
      if (observed.has(element)) continue;
      observed.add(element);
      resize?.observe(element);
    }
    update();
  };
  const containsBoundsElement = (node: Node) =>
    node instanceof Element &&
    (node.matches("[data-chat-composer], [data-chat-window-top-obstacle]") ||
      node.querySelector("[data-chat-composer], [data-chat-window-top-obstacle]") !== null);
  const mounts = new MutationObserver((records) => {
    if (records.some((record) => [...record.addedNodes, ...record.removedNodes].some(containsBoundsElement))) refresh();
  });
  const area = document.querySelector(CENTER_CONTENT_SELECTOR);
  if (area) mounts.observe(area, { childList: true, subtree: true });
  refresh();
  return () => {
    mounts.disconnect();
    resize?.disconnect();
  };
}

function useLiveBounds(read: () => WindowBounds, active: boolean): WindowBounds {
  const [bounds, setBounds] = useState(() =>
    typeof window === "undefined" ? { left: 0, top: 0, right: 390, bottom: 844 } : read(),
  );
  const readRef = useRef(read);
  readRef.current = read;
  // Layout effect: bounds stop updating while inactive, so catch up before the window paints again.
  useLayoutEffect(() => {
    if (!active) return;
    let frame = 0;
    const apply = () => {
      const next = readRef.current();
      setBounds((current) => (sameBounds(current, next) ? current : next));
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    };
    apply();
    const viewport = window.visualViewport;
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.addEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, update);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    const stopObserving = observeWindowBounds(update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.removeEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, update);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      stopObserving();
    };
  }, [active]);
  return bounds;
}

function sameGeometry(left: WindowGeometry, right: WindowGeometry) {
  return left.x === right.x && left.y === right.y && left.width === right.width && left.height === right.height;
}

type PointerSession = {
  pointerId: number;
  startX: number;
  startY: number;
  start: WindowGeometry;
  edge: ResizeEdge | null;
};

export function FloatingWindow({
  id,
  title,
  titleIcon,
  titleAccessory,
  headerControls,
  closeAccessory,
  closeLabel,
  getDefaultLayout,
  defaultLayoutKey,
  minWidth = DEFAULT_MIN_WIDTH,
  minHeight = DEFAULT_MIN_HEIGHT,
  presentation = "window",
  layer = "chat",
  autoFocus = true,
  hidden = false,
  drawerHost,
  poppable,
  minimizable,
  className,
  sheetClassName,
  sheetStyle,
  modalSheet: modalWhenSheet = false,
  headerClassName,
  titleClassName,
  bodyClassName,
  bodyRef,
  rootAttributes,
  rootFlag,
  ignoreOutsidePointer,
  onRequestClose,
  onDragMove,
  children,
}: FloatingWindowProps) {
  const { t } = useEngineTranslation();
  const titleId = `mari-window-title-${useId().replace(/:/gu, "")}`;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [poppedOut, setPoppedOut] = useState<{ target: DetachedWindowTarget; host: HTMLElement } | null>(null);
  const poppedOutRef = useRef(poppedOut);
  const popOutPendingRef = useRef(false);
  const mountedRef = useRef(false);
  // Popped out, it is a window in its own right, whatever the app's layout does meanwhile.
  const sheet = presentation === "sheet" && !poppedOut;
  // On a computer (the new UI, chat showing) a chat window can dock beside the chat (lib/window-dock-layout.ts).
  const dockAvailable = useWindowDockStore((state) => state.available);
  const dockOn = dockAvailable && presentation === "window" && layer === "chat" && !poppedOut;
  const dockedPane = useDockedPane(id);
  const dockHost = useWindowDockStore((state) => (dockedPane ? state.hosts[dockedPane.paneId] : undefined));
  // A docked window has no header of its own: its tab carries the title and close, and the pane's tab row carries
  // its other buttons (Run trackers, State editor, Put back...), so no strip is left above its contents.
  const dockToolsHost = useWindowDockStore((state) =>
    dockedPane?.active ? state.hosts[`tools:${dockedPane.paneId}`] : undefined,
  );
  const docked = dockOn && !!dockedPane && !!dockHost;
  // A docked window's tab row is drawn in its own frame, where its title bar was, so the chat widget skin (Dottore,
  // Professor Mari, a theme's --mari-window-* hooks) dresses the tabs too. The pane shows its tab row here.
  const [dockHead, setDockHead] = useState<HTMLDivElement | null>(null);
  const dockHeadPaneId = docked && dockedPane?.active ? dockedPane.paneId : null;
  useEffect(() => {
    if (!dockHeadPaneId || !dockHead) return;
    const { registerHost } = useWindowDockStore.getState();
    registerHost(`head:${dockHeadPaneId}`, dockHead);
    return () => {
      if (useWindowDockStore.getState().hosts[`head:${dockHeadPaneId}`] === dockHead) {
        useWindowDockStore.getState().registerHost(`head:${dockHeadPaneId}`, null);
      }
    };
  }, [dockHead, dockHeadPaneId]);
  const savedLayout = useFloatingWindowStore((state) => state.layouts[id]);
  const savedDesktopBubble = useFloatingWindowStore((state) => readSavedWindowBubble(state.bubbles[id]));
  const resetRevision = useFloatingWindowStore((state) => state.resetRevision);
  const stackIndex = useFloatingWindowStore((state) => state.stack.indexOf(id));
  const saveLayout = useFloatingWindowStore((state) => state.saveLayout);
  const bringToFront = useFloatingWindowStore((state) => state.bringToFront);
  const readBounds = () =>
    window.innerWidth < 768
      ? readPhoneBubbleBounds()
      : layer === "top"
        ? readTopLayerWindowBounds()
        : readFloatingWindowBounds();
  const bounds = useLiveBounds(
    readBounds,
    // A hidden window kept mounted must not re-measure the page on every sidebar slide frame.
    !sheet && !hidden,
  );
  const [liveGeometry, setLiveGeometry] = useState<WindowGeometry | null>(null);
  const pointerSessionRef = useRef<PointerSession | null>(null);
  const frameRef = useRef(0);
  const restoreFocusOnUnmountRef = useRef(false);
  /** Focus is (or was last) inside this window: a placeholder that had it hands it over to the real window. */
  const hadFocusRef = useRef(false);
  const getDefaultLayoutRef = useRef(getDefaultLayout);
  getDefaultLayoutRef.current = getDefaultLayout;
  const onRequestCloseRef = useRef(onRequestClose);
  onRequestCloseRef.current = onRequestClose;
  const ignoreOutsidePointerRef = useRef(ignoreOutsidePointer);
  ignoreOutsidePointerRef.current = ignoreOutsidePointer;
  const onDragMoveRef = useRef(onDragMove);
  onDragMoveRef.current = onDragMove;
  const bubbleRef = useRef<HTMLButtonElement | null>(null);
  const focusBubbleRef = useRef(false);
  // A phone shows a minimizable window as its bubble, and as a sheet while it is open.
  const phoneBubble = sheet && !!minimizable;
  // A launcher in Chat tools or elsewhere: no bubble, and closing hands focus back to that launcher.
  const phoneLauncherElsewhere = phoneBubble && minimizable?.phoneLauncherElsewhere === true;
  const phoneMenu = phoneBubble && (minimizable?.phoneMenu === true || phoneLauncherElsewhere);
  // A sheet never moves; its lock only holds a phone bubble in place. With no bubble (opened from a menu or the
  // tracker strip) the lock did nothing and read as a second lock beside a tracker's own (Dec 12).
  const positionLockShown = !sheet || (phoneBubble && !phoneMenu);
  const openInStore = useFloatingWindowStore((state) => state.open[id] === true);
  const savedPhoneBubble = useFloatingWindowStore((state) => readSavedWindowBubble(state.phoneBubbles[id]));
  const phoneBounds = usePhoneBubbleBounds(phoneBubble);
  const [bubbleSize, setBubbleSize] = useState(phoneBubble ? PHONE_BUBBLE_SIZE_PX : WINDOW_BUBBLE_SIZE_PX);
  const menuIcon = minimizable?.icon;
  const menuLabel = minimizable?.label;
  const menuBadge = minimizable?.bubbleBadge;
  // The Help target the window stands for travels with its menu entry, since a phone shows no bubble for it.
  const helpTarget = rootAttributes?.["data-chat-help"];
  const menuHelpTarget = typeof helpTarget === "string" ? helpTarget : undefined;
  useLayoutEffect(() => {
    if (!phoneMenu || phoneLauncherElsewhere || hidden || !menuLabel) return;
    return useChatToolsMenuStore
      .getState()
      .register({ id, label: menuLabel, icon: menuIcon, badge: menuBadge, helpTarget: menuHelpTarget });
  }, [hidden, id, menuBadge, menuHelpTarget, menuIcon, menuLabel, phoneLauncherElsewhere, phoneMenu]);

  const limits = useMemo(() => ({ minWidth, minHeight }), [minHeight, minWidth]);
  // On a phone a popped-out drawer becomes a bubble, so sheets host drawers too.
  const hostTitle = drawerHost?.title;
  const hostScrollClassName = drawerHost?.scrollClassName;
  const hostWindowClassName = drawerHost?.windowClassName ?? className;
  const drawerHostValue = useMemo<DrawerHost | null>(
    () =>
      hostTitle === undefined
        ? null
        : {
            id,
            title: hostTitle,
            windowClassName: hostWindowClassName,
            headerClassName,
            titleClassName,
            scrollClassName: hostScrollClassName,
            rootAttributes,
            ignoreOutsidePointer,
          },
    [
      hostWindowClassName,
      headerClassName,
      hostScrollClassName,
      hostTitle,
      id,
      ignoreOutsidePointer,
      rootAttributes,
      titleClassName,
    ],
  );
  // Bumped a frame after a defaultLayoutKey change has rendered, so the default reads the updated page,
  // including bubbles that move with the same change (they settle in a follow-up render, #7188).
  const [defaultRevision, setDefaultRevision] = useState(0);
  const defaultLayoutKeyRef = useRef(defaultLayoutKey);
  useEffect(() => {
    if (defaultLayoutKeyRef.current === defaultLayoutKey) return;
    defaultLayoutKeyRef.current = defaultLayoutKey;
    const frame = window.requestAnimationFrame(() => setDefaultRevision((revision) => revision + 1));
    return () => window.cancelAnimationFrame(frame);
  }, [defaultLayoutKey]);
  // The default follows the viewport and Reset View until the user changes the window.
  const defaultLayout = useMemo(
    () => getDefaultLayoutRef.current(bounds, bubbleSize),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the revisions recompute the default on purpose
    [bounds, bubbleSize, resetRevision, defaultRevision, openInStore],
  );
  const layout = savedLayout ?? defaultLayout;
  // Popped out it stays up like a pinned window: presses in the app and Escape never close it.
  const pinned = !!poppedOut || docked || (!sheet && layout.pinned);
  const frameControls = !sheet && !poppedOut && !docked;
  const locked = layout.locked;
  const geometry = clampWindowGeometry(liveGeometry ?? layout, bounds, limits);
  // The visible resize corner faces the open screen: a window on the right half (Chat settings beside
  // the right sidebar) resizes from its bottom-left corner, one on the left half from its bottom-right.
  const gripEdge: ResizeEdge = geometry.x + geometry.width / 2 > (bounds.left + bounds.right) / 2 ? "sw" : "se";
  const canMinimize = !!minimizable && !sheet;
  const minimized = canMinimize ? layout.minimized === true : phoneBubble && !openInStore;
  /** Not on screen: hidden, minimized, or docked behind another tab of its pane. */
  const concealed = hidden || minimized || (docked && !dockedPane?.active);
  const chatBubbleBounds = useLiveBounds(readWindowBubbleBounds, minimized && !phoneBubble && layer === "chat");
  const desktopBubbleBounds = layer === "chat" && minimized && !phoneBubble ? chatBubbleBounds : bounds;
  // A window's own bubble place (one the app picked when it was minimized) counts only once it remembers its side.
  const savedLayoutBubble = readSavedWindowLayoutBubble(savedLayout?.bubble);
  const bubblePoint = savedDesktopBubble ??
    savedLayoutBubble ?? {
      ...(defaultLayout.bubble ?? { x: desktopBubbleBounds.right - bubbleSize, y: desktopBubbleBounds.top }),
      automatic: true as const,
    };

  // An open window offers itself to the dock: its name and icon for the tab, and its own close.
  const dockName =
    typeof title === "string" ? title : (minimizable?.label ?? poppable?.title ?? drawerHost?.title ?? closeLabel);
  const dockLookRef = useRef({ name: dockName, title, icon: titleIcon ?? minimizable?.icon });
  dockLookRef.current = { name: dockName, title, icon: titleIcon ?? minimizable?.icon };
  useEffect(() => {
    if (!dockOn || hidden || minimized) return;
    const look = dockLookRef;
    const info: DockWindowInfo = {
      get name() {
        return look.current.name;
      },
      get title() {
        return look.current.title;
      },
      get icon() {
        return look.current.icon;
      },
      close: () => requestCloseRef.current("close-button"),
    };
    return useWindowDockStore.getState().registerWindow(id, info);
  }, [dockOn, hidden, id, minimized]);

  // A phone bubble with no saved place and no default (a popped-out drawer) takes the first free spot.
  const needsPhonePlace =
    phoneBubble && !phoneMenu && minimized && !hidden && !savedPhoneBubble && !minimizable?.getPhoneBubble;
  useLayoutEffect(() => {
    if (!needsPhonePlace) return;
    const phoneBubbleBounds = readPhoneBubbleBounds();
    useFloatingWindowStore
      .getState()
      .savePhoneBubble(
        id,
        anchorWindowBubble(
          { ...findFreeBubble(phoneBubbleBounds, { size: bubbleSize, except: id }), automatic: true },
          phoneBubbleBounds,
          bubbleSize,
        ),
      );
  }, [bubbleSize, id, needsPhonePlace]);

  // Drawers migrated from old toolbar buttons have no saved window geometry yet.
  const needsDesktopPlace =
    canMinimize &&
    minimized &&
    !hidden &&
    !savedDesktopBubble &&
    !(savedLayout ? savedLayoutBubble : defaultLayout.bubble);
  useLayoutEffect(() => {
    if (!needsDesktopPlace) return;
    // Remembered against the bounds its button is drawn in, so it keeps that side of the chat on any screen.
    const place = { ...findFreeBubble(readBounds(), { size: bubbleSize, except: id }), automatic: true as const };
    const drawnIn = layer === "chat" ? readWindowBubbleBounds() : readBounds();
    useFloatingWindowStore.getState().saveBubble(id, anchorWindowBubble(place, drawnIn, bubbleSize));
    // Read live, not `bounds`: those are still from before the window was shown in this same commit. readBounds is a
    // fresh function each render and only reads the DOM, so it is not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubbleSize, id, needsDesktopPlace]);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const minimizeRef = useRef<(focusBubble: boolean) => void>(() => {});
  minimizeRef.current = (focusBubble) => {
    restoreFocusOnUnmountRef.current = false;
    focusBubbleRef.current = focusBubble;
    const { bubble: _bubble, ...current } = layoutRef.current;
    // A window with no bubble place of its own (a popped-out drawer) gets one beside the other bubbles.
    const bubble =
      savedLayoutBubble ??
      (defaultLayout.bubble
        ? undefined
        : anchorWindowBubble(
            { ...findFreeBubble(bounds, { size: bubbleSize, except: id }), automatic: true },
            desktopBubbleBounds,
            bubbleSize,
          ));
    saveLayout(id, { ...current, minimized: true, ...(bubble ? { bubble } : {}) });
    useFloatingWindowStore.getState().closeWindow(id);
  };

  const requestClose = useCallback(
    (reason: FloatingWindowCloseReason) => {
      // A minimizable window goes back to its bubble; focus follows it unless the user pressed elsewhere.
      if (canMinimize) {
        minimizeRef.current(reason !== "outside-pointer");
        return;
      }
      if (phoneBubble) {
        focusBubbleRef.current = reason !== "outside-pointer";
        useFloatingWindowStore.getState().closeWindow(id);
        return;
      }
      restoreFocusOnUnmountRef.current = reason !== "outside-pointer";
      const result = onRequestCloseRef.current?.(reason);
      void result?.then((closed) => {
        // A guard kept the window open, so a later unmount must not move focus.
        if (!closed) restoreFocusOnUnmountRef.current = false;
      });
    },
    [canMinimize, id, phoneBubble],
  );
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  // Escape right after opening, while focus is still on the button that opened the window (the top bar's Chat
  // settings), closes it too, as it would from inside the window (phone panel p8-11).
  useEffect(() => {
    if (hidden || minimized || pinned) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || isModalOverlayOpen()) return;
      const active = document.activeElement;
      if (
        !(active instanceof Element) ||
        active.closest("[data-window-opener]")?.getAttribute("data-window-opener") !== id
      )
        return;
      requestCloseRef.current("escape");
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hidden, id, minimized, pinned]);

  // Pop out: the window moves into a separate browser window and back. Opening it must run straight
  // from the click (Picture-in-Picture needs its user activation), so nothing awaits before it.
  const popOut = async () => {
    if (!poppable || popOutPendingRef.current || poppedOutRef.current) return;
    popOutPendingRef.current = true;
    try {
      const target = await openDetachedWindow({
        title: poppable.title,
        width: geometry.width,
        height: geometry.height,
      });
      if (!target) {
        toast.error(t("window.controls.popOutBlocked"));
        return;
      }
      // The window closed while its browser window was opening: nothing would ever close that one.
      if (!mountedRef.current) {
        closeDetachedWindow(target);
        return;
      }
      const host = target.popup.document.createElement("div");
      host.style.display = "contents";
      const next = { target, host };
      poppedOutRef.current = next;
      setPoppedOut(next);
    } catch {
      toast.error(t("window.controls.popOutFailed"));
    } finally {
      popOutPendingRef.current = false;
    }
  };

  const putBack = () => {
    const current = poppedOutRef.current;
    if (!current) return;
    // Cleared first, so the browser window's own close event reads as a put-back, not a close.
    poppedOutRef.current = null;
    setPoppedOut(null);
    closeDetachedWindow(current.target);
    requestAnimationFrame(() => rootRef.current?.focus({ preventScroll: true }));
  };

  // Closing the browser window counts as the window's close button; a put-back or an older window does not.
  const handlePopOutClosed = useCallback((closed: DetachedWindowTarget) => {
    if (poppedOutRef.current?.target !== closed) return;
    poppedOutRef.current = null;
    setPoppedOut(null);
    requestCloseRef.current("close-button");
  }, []);

  // The window closing (or the app leaving it) takes its browser window along.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const current = poppedOutRef.current;
      if (!current) return;
      poppedOutRef.current = null;
      closeDetachedWindow(current.target);
    };
  }, []);

  // The window opens where it was last left; its bubble's place is its own.
  const restoreFromBubble = (bubble: HTMLButtonElement) => {
    const rect = bubble.getBoundingClientRect();
    const initialGeometry = savedLayout
      ? savedLayout
      : placeWindowBesideBubble(layoutRef.current, { x: rect.left, y: rect.top }, readBounds(), limits, rect.height);
    saveLayout(id, { ...layoutRef.current, ...initialGeometry, minimized: false });
    useFloatingWindowStore.getState().openWindow(id, bubble);
  };

  // QC panel 3 AX12: a sheet (phones, iPad portrait) covers the page, so it is modal: what is behind it is
  // inert for VoiceOver and Tab. The desktop window stays non-modal (owner decision). A layout effect, so the
  // page is live again before the focus effect below hands focus back to the opener on close.
  const modalSheet = modalWhenSheet && sheet && !hidden && !minimized;
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!modalSheet || !root) return;
    return inertOutside(root);
  }, [modalSheet]);

  // Page-wide styles that follow this window read flags on <html> (lib/root-flags.ts), not :has() rules on the
  // page. A sheet that shows hides the composer behind it (overhaul-mobile.css).
  const sheetShowing = presentation === "sheet" && !poppedOut && !hidden && !minimized;
  useLayoutEffect(() => (sheetShowing ? holdRootFlag("data-mari-sheet-open") : undefined), [sheetShowing]);
  const heldRootFlag = poppedOut ? undefined : rootFlag;
  useLayoutEffect(() => (heldRootFlag ? holdRootFlag(heldRootFlag) : undefined), [heldRootFlag]);

  // Focus moves into the window when it opens and back to its opener when it closes. A remount (a
  // chat switch, or the loading placeholder giving way) only takes focus if nothing else has it.
  // Hiding and showing a kept-mounted window count as closing and opening it.
  useEffect(() => {
    if (concealed) return;
    restoreFocusOnUnmountRef.current = false;
    let focusFrame = 0;
    const requested = takeFloatingWindowFocusRequest(id);
    const focusIsFree = !document.activeElement || document.activeElement === document.body;
    // The loading placeholder took the open's focus and went away with it: the window that replaces it takes it on.
    const handedOver = takeFloatingWindowFocusHandover(id) && focusIsFree;
    // A modal sheet takes focus on its root too (QC panel 3 AX12), never an input, so the iOS keyboard stays down.
    // Everything behind a modal sheet is inert, so focus left on the page (the loading placeholder it replaced
    // went away with it) belongs in the sheet.
    if (
      (requested && (!sheet || phoneMenu || modalWhenSheet)) ||
      (handedOver && (!sheet || phoneMenu || modalWhenSheet)) ||
      (!sheet && autoFocus && focusIsFree) ||
      (sheet && modalWhenSheet && focusIsFree)
    ) {
      // A docked pane shows a frame or two after it opens (its place in the sidebar comes first), and a hidden root
      // can't take focus: try again for a few frames (QC panel 7, p7-01: focus stayed on the button or the chat).
      let tries = 20;
      const attempt = () => {
        const root = rootRef.current;
        if (!root?.isConnected) return;
        // Something the person started typing in meanwhile keeps the keyboard.
        if (document.activeElement?.matches("input, textarea, select, [contenteditable='true']")) return;
        root.focus({ preventScroll: true });
        if (!root.contains(document.activeElement) && tries-- > 0) focusFrame = requestAnimationFrame(attempt);
      };
      attempt();
    }
    return () => {
      cancelAnimationFrame(focusFrame);
      if (!restoreFocusOnUnmountRef.current) return;
      focusWindowOpener(id);
    };
    // Mount and unmount only; switching presentation keeps focus where it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, concealed]);

  // Docking moves the window into its pane, so the browser drops focus it had to the page. It keeps it (QC panel 7,
  // p7-01: Chat settings opened docked left focus on the chat's heading, where the page's focus rescue put it).
  const dockTarget = docked ? dockHost : null;
  useLayoutEffect(() => {
    const root = rootRef.current;
    const active = document.activeElement;
    if (!root || concealed || !hadFocusRef.current) return;
    if (!active || active === document.body) root.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dockTarget]);

  // A placeholder swapped for the real window unmounts without a close request and keeps the opener. Focus inside it
  // goes with it, so the real window takes it on (QC panel 7, p7-01: the docked Chat settings left focus on the
  // chat's heading, where the page's focus rescue put it). A layout cleanup still sees the old root in the page.
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => {
      if (restoreFocusOnUnmountRef.current) return;
      const active = document.activeElement;
      if (hadFocusRef.current && (!active || active === document.body || root?.contains(active)))
        noteFloatingWindowFocusHandover(id);
    };
  }, [id]);

  // A restored minimizable window stacks with the others; a minimized one hands focus to its bubble.
  useEffect(() => {
    if ((!canMinimize && !phoneBubble) || hidden) return;
    if (!minimized) {
      const windows = useFloatingWindowStore.getState();
      // Read the store, not this render: a window that mounts as its chat opens rendered from its default before
      // the chat's saved layout loaded (in a parent's layout effect), and a window that layout closed stays closed.
      if (canMinimize && !windows.stack.includes(id) && windows.layouts[id]?.minimized !== true) {
        windows.openWindow(id, null, { focus: false });
      }
      return;
    }
    if (!focusBubbleRef.current) return;
    focusBubbleRef.current = false;
    if (phoneMenu) focusWindowOpener(id);
    else bubbleRef.current?.focus({ preventScroll: true });
  }, [canMinimize, hidden, id, minimized, phoneBubble, phoneMenu]);

  // An unpinned window closes when the user presses anywhere else.
  useEffect(() => {
    if (pinned || hidden || minimized) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (rootRef.current?.contains(target)) return;
      // A docked pane the chat makes room for is a sidebar: typing in the chat beside it keeps it open
      // until its own close or the top-bar toggle (user panel 2, N10: tablets lost it on every tap).
      const docked = rootRef.current?.parentElement?.dataset.csDocked;
      if (docked === "reflow") return;
      // Floating over the chat, the composer is still the chat's: typing or Send there keeps it open (PR2).
      if (docked === "overlay" && target.closest(".mari-chat-input, .chat-input-container")) return;
      // A browser extension's own UI, such as a Grammarly suggestion card, is not a press elsewhere in the app.
      if (isBrowserExtensionUi(target)) return;
      // The window's own toggle closes it on click; closing here too would let that click reopen it.
      if (target.closest(`[data-window-opener="${id}"]`)) return;
      // A menu opened from a window (its dock menu, say) is part of using it, not a press elsewhere.
      if (target.closest(".mari-window, [data-chat-help-overlay], [role='dialog'][aria-modal='true'], [role='menu']"))
        return;
      // A menu or popover it opened renders in a portal; a press there (or on its backdrop) is not elsewhere.
      if (isInsideOpenLayer(target)) return;
      if (ignoreOutsidePointerRef.current?.(target)) return;
      requestClose("outside-pointer");
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [id, pinned, hidden, minimized, requestClose]);

  // Closed or unmounted while being moved: its dock targets go with it.
  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      const session = pointerSessionRef.current;
      if (!session) return;
      pointerSessionRef.current = null;
      if (!session.edge) onDragMoveRef.current?.({ x: session.startX, y: session.startY }, "cancel");
      if (useWindowDockStore.getState().drag?.windowId === id) cancelDockDrag();
    },
    [id],
  );

  // Escape while moving or resizing: the window goes back to where it was, and nothing docks.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = pointerSessionRef.current;
      if (event.key !== "Escape" || !session) return;
      event.preventDefault();
      event.stopPropagation();
      pointerSessionRef.current = null;
      cancelAnimationFrame(frameRef.current);
      setLiveGeometry(null);
      // The home it was held over stops showing "drop here" too.
      if (!session.edge) onDragMoveRef.current?.({ x: session.startX, y: session.startY }, "cancel");
      cancelDockDrag();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // Drag and keyboard pass geometry that is already clamped. Pin and lock keep the saved geometry, so a
  // window squeezed by a small viewport still returns to its place when the viewport grows again.
  const commitLayout = useCallback(
    (patch: Partial<WindowLayout>) => saveLayout(id, { ...layout, ...patch }),
    [id, layout, saveLayout],
  );

  const beginPointerSession = (event: ReactPointerEvent<HTMLElement>, edge: ResizeEdge | null) => {
    if (!frameControls || locked || event.button !== 0 || pointerSessionRef.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointerSessionRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      start: geometry,
      edge,
    };
  };

  /** A move or resize that stops without a release here: the window stays where it was, and nothing docks. */
  const abandonPointerSession = (event: ReactPointerEvent<HTMLElement>) => {
    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    pointerSessionRef.current = null;
    cancelAnimationFrame(frameRef.current);
    setLiveGeometry(null);
    if (!session.edge) onDragMoveRef.current?.({ x: event.clientX, y: event.clientY }, "cancel");
    if (useWindowDockStore.getState().drag?.windowId === id) cancelDockDrag();
  };

  const updatePointerSession = (event: ReactPointerEvent<HTMLElement>) => {
    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    // A mouse that moves with no button held let go somewhere this window never heard (its pointer capture was
    // lost): the drag is over. Following on would light the dock targets under a free pointer (tester, Dec 17).
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      abandonPointerSession(event);
      return;
    }
    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    const next = session.edge
      ? resizeWindowGeometry(session.start, session.edge, dx, dy, bounds, limits)
      : moveWindowGeometry(session.start, dx, dy, bounds, limits);
    if (!session.edge) {
      onDragMoveRef.current?.({ x: event.clientX, y: event.clientY }, "move");
      if (dockOn) moveDockDrag(id, { x: event.clientX, y: event.clientY }, false);
    }
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => setLiveGeometry(next));
  };

  const endPointerSession = (event: ReactPointerEvent<HTMLElement>) => {
    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    pointerSessionRef.current = null;
    cancelAnimationFrame(frameRef.current);
    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    const next = session.edge
      ? resizeWindowGeometry(session.start, session.edge, dx, dy, bounds, limits)
      : moveWindowGeometry(session.start, dx, dy, bounds, limits);
    setLiveGeometry(null);
    if (!session.edge && onDragMoveRef.current?.({ x: event.clientX, y: event.clientY }, "end") === true) {
      cancelDockDrag();
      return;
    }
    // Dropped where it docks: the window keeps its floating place for when it floats again.
    const dockTarget = !session.edge && dockOn ? endDockDrag() : null;
    if (dockTarget) {
      dropOnTarget(id, dockTarget);
      return;
    }
    if (!sameGeometry(next, session.start)) commitLayout(session.edge ? { ...next, sizedByHand: true } : next);
  };

  const handleHeaderPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest(NO_DRAG_SELECTOR)) return;
    beginPointerSession(event, null);
  };

  const readArrowDelta = (event: ReactKeyboardEvent<HTMLElement>) => {
    const step = event.shiftKey ? WINDOW_KEYBOARD_LARGE_STEP_PX : WINDOW_KEYBOARD_STEP_PX;
    if (event.key === "ArrowLeft") return { dx: -step, dy: 0 };
    if (event.key === "ArrowRight") return { dx: step, dy: 0 };
    if (event.key === "ArrowUp") return { dx: 0, dy: -step };
    if (event.key === "ArrowDown") return { dx: 0, dy: step };
    return null;
  };

  const handleHeaderKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || locked || !frameControls) return;
    const delta = readArrowDelta(event);
    if (!delta) return;
    // Handled keys stop here, so chat-wide arrow shortcuts (swipes, history) skip them.
    event.preventDefault();
    commitLayout(moveWindowGeometry(geometry, delta.dx, delta.dy, bounds, limits));
  };

  const handleResizeKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (locked || !frameControls) return;
    const delta = readArrowDelta(event);
    if (!delta) return;
    event.preventDefault();
    commitLayout({
      ...resizeWindowGeometry(geometry, gripEdge, delta.dx, delta.dy, bounds, limits),
      sizedByHand: true,
    });
  };

  const handleRootKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    const target = event.target;
    // Portalled dialogs bubble through this component in React; only presses inside the window count.
    if (!(target instanceof Element) || !rootRef.current?.contains(target)) return;
    // An empty field has no edit for Escape to cancel, so there it closes the window like anywhere else (Chat
    // settings' search, which has focus when the pane opens, kept it from closing: phone panel p8-11).
    const field = target.closest(KEEPS_ESCAPE_SELECTOR);
    const emptyField = field instanceof HTMLInputElement && field.value === "";
    // A docked pane counts as pinned for presses elsewhere, but Escape from inside it closes it, as Escape closes
    // every other window (QC panel 7, p7-02). A window the user pinned stays: its Pin button says so.
    const keepsOpen = poppedOut || (pinned && !docked);
    if (keepsOpen || (field && !emptyField) || isModalOverlayOpen()) return;
    // Menus inside the window close on Escape through document listeners, which run after this one.
    // Wait until the press has reached them all, and close only if none of them claimed it.
    const pressed = event.nativeEvent;
    window.setTimeout(() => {
      if (!pressed.defaultPrevented) requestClose("escape");
    }, 0);
  };

  // An opaque background hides the backdrop blur, which still costs a repaint of everything behind it per frame
  // (an upright iPad's first Chat settings open took 1.3-2.7 s with it in the light scheme, about 0.7 s without).
  // A theme or appearance change while the window is open measures again.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || hidden || minimized) return;
    const measure = () => root.toggleAttribute("data-opaque-bg", isOpaqueColor(getComputedStyle(root).backgroundColor));
    measure();
    // <html>'s style also changes for layout (the chat's insets, the keyboard), several times while a window opens.
    // Reading the colour right then made WebKit work out the whole page's style again each time (about 250 ms per
    // read at iPad size). Read it once the next frame is out, when the style is already current.
    let cancelRead: (() => void) | null = null;
    const themeObserver = new MutationObserver(() => {
      cancelRead ??= afterNextPaint(() => {
        cancelRead = null;
        measure();
      });
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    return () => {
      themeObserver.disconnect();
      cancelRead?.();
    };
  }, [className, hidden, minimized, poppedOut]);

  const minimizedBubble =
    minimized && minimizable && !hidden && !phoneMenu ? (
      phoneBubble ? (
        <WindowBubble
          buttonRef={bubbleRef}
          id={id}
          point={
            savedPhoneBubble ?? {
              ...(minimizable.getPhoneBubble?.(phoneBounds, bubbleSize) ??
                getPhoneBubbleSlot(phoneBounds, 0, bubbleSize)),
              automatic: true,
            }
          }
          bounds={phoneBounds}
          size={PHONE_BUBBLE_SIZE_PX}
          onSizeChange={setBubbleSize}
          icon={minimizable.icon}
          banner={minimizable.banner}
          label={minimizable.label}
          locked={layout.locked}
          zIndex={PHONE_BUBBLE_Z_INDEX}
          attributes={{ ...rootAttributes, "data-presentation": "sheet" }}
          onMove={(point) => useFloatingWindowStore.getState().savePhoneBubble(id, point)}
          onOpen={(bubble) => useFloatingWindowStore.getState().openWindow(id, bubble)}
        >
          {minimizable.bubbleBadge}
        </WindowBubble>
      ) : (
        <WindowBubble
          buttonRef={bubbleRef}
          id={id}
          point={bubblePoint}
          bounds={desktopBubbleBounds}
          onSizeChange={setBubbleSize}
          icon={minimizable.icon}
          banner={minimizable.banner}
          label={minimizable.label}
          locked={layout.locked}
          zIndex={FLOATING_WINDOW_Z_BASE}
          attributes={rootAttributes}
          onMove={(point) => useFloatingWindowStore.getState().saveBubble(id, point)}
          onOpen={restoreFromBubble}
        >
          {minimizable.bubbleBadge}
        </WindowBubble>
      )
    ) : null;
  if (minimized && minimizable && !hidden && !drawerHost) return minimizedBubble;

  const rootStyle: CSSProperties | undefined =
    poppedOut || docked
      ? undefined
      : sheet
        ? sheetStyle
        : {
            left: geometry.x,
            top: geometry.y,
            width: geometry.width,
            height: geometry.height,
            zIndex: layer === "top" ? TOP_LAYER_WINDOW_Z_INDEX : FLOATING_WINDOW_Z_BASE + 1 + Math.max(0, stackIndex),
          };

  const movable = frameControls && !locked;
  const popOutButton = poppable && !minimizable && !sheet && canOpenDetachedWindow() && (
    <button
      type="button"
      data-window-control="pop-out"
      aria-pressed={!!poppedOut}
      aria-label={t(poppedOut ? "window.controls.putBack" : "window.controls.popOut")}
      title={t(poppedOut ? "window.controls.putBack" : "window.controls.popOutHint")}
      className="mari-window__control"
      onClick={poppedOut ? putBack : () => void popOut()}
    >
      <PictureInPicture2 size="0.875rem" />
    </button>
  );
  // On a computer (docking on) the title bar keeps only the name, ⋯ and X: every other button is in the ⋯ menu.
  const compactControls = dockOn;
  const windowName =
    typeof title === "string" ? title : (minimizable?.label ?? poppable?.title ?? drawerHost?.title ?? closeLabel);
  const moreTools =
    headerControls || popOutButton || closeAccessory ? (
      <>
        {headerControls}
        {popOutButton}
        {closeAccessory}
      </>
    ) : undefined;
  const frameMenu = frameControls
    ? {
        pinned,
        locked,
        onTogglePin: () => commitLayout({ pinned: !pinned }),
        onToggleLock: () => commitLayout({ locked: !locked }),
      }
    : undefined;
  const windowElement = (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal={modalSheet ? "true" : "false"}
      aria-labelledby={titleId}
      tabIndex={-1}
      hidden={concealed}
      data-window={id}
      data-docked={docked ? "true" : undefined}
      data-pinned={pinned ? "true" : "false"}
      data-locked={locked ? "true" : "false"}
      data-detached="false"
      data-popped-out={poppedOut ? "true" : "false"}
      data-presentation={presentation}
      data-no-intuitive-swipe
      {...rootAttributes}
      className={cn(
        "mari-window flex min-h-0 flex-col outline-none",
        className,
        sheet ? sheetClassName : poppedOut ? "fixed inset-0" : docked ? "mari-window--docked" : "fixed",
      )}
      style={rootStyle}
      onPointerDownCapture={() => bringToFront(id)}
      onFocusCapture={() => {
        hadFocusRef.current = true;
        bringToFront(id);
      }}
      onBlurCapture={(event) => {
        if (event.relatedTarget instanceof Node && !rootRef.current?.contains(event.relatedTarget))
          hadFocusRef.current = false;
      }}
      onKeyDown={handleRootKeyDown}
    >
      <WindowTitle title={title} where="window" />
      {dockHeadPaneId ? (
        <div ref={setDockHead} data-dock-head="" className="mari-window__header mari-window__header--dock" />
      ) : null}
      <div
        className={cn(
          "mari-window__header flex shrink-0 items-center justify-between gap-2",
          movable && "cursor-grab touch-none select-none active:cursor-grabbing",
          headerClassName,
        )}
        role={movable ? "group" : undefined}
        tabIndex={movable ? 0 : undefined}
        aria-label={movable ? t("window.controls.move") : undefined}
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={updatePointerSession}
        onPointerUp={endPointerSession}
        onPointerCancel={abandonPointerSession}
        onLostPointerCapture={abandonPointerSession}
        onKeyDown={handleHeaderKeyDown}
      >
        <span className="mari-window__title-row flex min-w-0 items-center gap-1.5">
          {titleIcon}
          <h2 id={titleId} className={cn("mari-window__title truncate", titleClassName)}>
            {title}
          </h2>
          {titleAccessory}
        </span>
        <div className="mari-window__controls flex shrink-0 items-center">
          {compactControls ? (
            docked ? null : (
              <WindowMoreMenu
                windowId={id}
                windowName={windowName}
                tools={moreTools}
                frame={frameMenu}
                docked={false}
                dockable
              />
            )
          ) : (
            <>
              {headerControls}
              {popOutButton}
              {frameControls && (
                <button
                  type="button"
                  data-window-control="pin"
                  aria-pressed={pinned}
                  aria-label={t("window.controls.pin")}
                  title={t(pinned ? "window.controls.unpinHint" : "window.controls.pinHint")}
                  className="mari-window__control"
                  onClick={() => commitLayout({ pinned: !pinned })}
                >
                  <Pin size="0.875rem" fill={pinned ? "currentColor" : "none"} />
                </button>
              )}
              {!poppedOut && positionLockShown && (
                <button
                  type="button"
                  data-window-control="lock"
                  aria-pressed={locked}
                  aria-label={t("window.controls.lock")}
                  title={t(locked ? "window.controls.unlockHint" : "window.controls.lockHint")}
                  className="mari-window__control"
                  onClick={() => commitLayout({ locked: !locked })}
                >
                  {locked ? <Lock size="0.875rem" /> : <Unlock size="0.875rem" />}
                </button>
              )}
              {closeAccessory}
            </>
          )}
          <button
            type="button"
            data-window-control="close"
            aria-label={closeLabel}
            title={closeLabel}
            className="mari-window__control"
            onClick={() => requestClose("close-button")}
          >
            <X size="1rem" />
          </button>
        </div>
      </div>
      <div ref={bodyRef} className={cn("mari-window__body flex min-h-0 flex-1 flex-col", bodyClassName)}>
        {drawerHost ? (
          <DrawerHostContext.Provider value={drawerHostValue}>{children}</DrawerHostContext.Provider>
        ) : (
          children
        )}
      </div>
      {movable &&
        RESIZE_EDGES.map((edge) =>
          edge === gripEdge ? (
            <button
              key={edge}
              type="button"
              data-edge={edge}
              aria-label={t("window.controls.resize")}
              className="mari-window__resize-handle"
              onPointerDown={(event) => beginPointerSession(event, edge)}
              onPointerMove={updatePointerSession}
              onPointerUp={endPointerSession}
              onPointerCancel={abandonPointerSession}
              onLostPointerCapture={abandonPointerSession}
              onKeyDown={handleResizeKeyDown}
            >
              {/* Shown while the pointer or focus is in the window: a cue that it resizes from here. */}
              <span aria-hidden="true" className="mari-window__resize-grip" />
            </button>
          ) : (
            <div
              key={edge}
              data-edge={edge}
              aria-hidden="true"
              className="mari-window__resize-handle"
              onPointerDown={(event) => beginPointerSession(event, edge)}
              onPointerMove={updatePointerSession}
              onPointerUp={endPointerSession}
              onPointerCancel={abandonPointerSession}
              onLostPointerCapture={abandonPointerSession}
            />
          ),
        )}
    </div>
  );

  if (docked && dockHost) {
    const tools = dockToolsHost
      ? createPortal(
          <div className="mari-window__controls mari-dock-pane__window-tools flex shrink-0 items-center">
            {titleAccessory}
            <WindowMoreMenu windowId={id} windowName={windowName} tools={moreTools} docked dockable />
          </div>,
          dockToolsHost,
        )
      : null;
    return (
      <>
        {createPortal(windowElement, dockHost)}
        {tools}
      </>
    );
  }

  if (poppedOut) {
    return (
      <>
        <DetachedWindow host={poppedOut.host} target={poppedOut.target} onClosed={handlePopOutClosed} />
        {createPortal(windowElement, poppedOut.host)}
      </>
    );
  }

  return (
    <>
      {minimizedBubble}
      {windowElement}
    </>
  );
}
