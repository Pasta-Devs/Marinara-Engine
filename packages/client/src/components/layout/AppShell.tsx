import { useQueryClient } from "@tanstack/react-query";
import { preloadedLazy } from "../../lib/preloaded-lazy";
import { DelayedFallback } from "../ui/DelayedFallback";
import { TopBar } from "./TopBar";
import { FLOAT_VIEW_CHANGE_EVENT } from "../ui/use-snap-float";
import { GlobalOmnibar } from "./GlobalOmnibarHost";
import { EditorFloatHost } from "./EditorFloatHost";
import { PanelFloatHosts } from "./PanelFloatHosts";
import { LibraryFullscreen } from "./LibraryFullscreen";
import { usePanelFloatAvailable } from "./PanelFloatHost";
import { PanelHomes, PanelSlot } from "./PanelHome";
import { SpotifyMobileWidget } from "../spotify/SpotifyMiniPlayer";
import { YouTubeMobileWidget } from "../chat/YouTubePlayer";
import { LocalMusicMobileWidget } from "../chat/LocalMusicPlayer";
import { PackageMusicMobileWidget, usePackageMusicLifecycle } from "../music/PackageMusicPlayer";
import {
  availableMusicSources,
  getPackageMusicSource,
  musicSourcesVersion,
  subscribeMusicSources,
} from "../../lib/music-sources";
import { ChatResourceMobileDropDock } from "../chat/ChatResourceMobileDropDock";
import {
  getTrackerPanelWidthForProfile,
  isFloatableEditorOpen,
  isMobileShellViewport,
  MOBILE_SHELL_MEDIA_QUERY,
  isFloatPanel,
  selectPanelFloat,
  selectSharedSidebarWidth,
  selectSidebarShown,
  SHARED_SIDEBAR_WIDTH_MAX,
  SHARED_SIDEBAR_WIDTH_MIN,
  TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
  useUIStore,
} from "../../stores/ui.store";
import { useDiscardNewChatSetup } from "../../hooks/use-discard-new-chat-setup";
import { useChatStore } from "../../stores/chat.store";
import { observeAddedElements } from "../../lib/observe-added-elements";
import { useDialogStore } from "../../stores/dialog.store";
import { useBackgroundAutonomousPolling } from "../../hooks/use-background-autonomous";
import { useChatUnreadHydration } from "../../hooks/use-chat-unread-hydration";
import { usePanelAsideReturn } from "../../hooks/use-panel-aside";
import { useChat, useClearAutonomousUnread, useUpdateChatMetadata } from "../../hooks/use-chats";
import { lorebookKeys } from "../../hooks/use-lorebooks";
import { useIdleDetection } from "../../hooks/use-idle-detection";
import { dispatchChatVisualViewportChange } from "../../hooks/use-visual-viewport-chat-bottom";
import { useKeepFocusedFieldAboveKeyboard } from "../../hooks/use-keep-focused-field-above-keyboard";
import { usePageActivity } from "../../hooks/use-page-activity";
import {
  isInstalledCapabilityStarting,
  useCapabilityAgentRegistry,
  useCapabilityClientModules,
} from "../../hooks/use-capability-packages";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import { FeatureAgentDetailHost } from "../agents/FeatureAgentDetailHost";
import { getCssBackgroundStyle, isOpaqueCssPaint } from "../../lib/css-colors";
import { resolveFeatureAgentPackage } from "../../lib/feature-agent-package";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { isIosWebKitBrowser } from "../../lib/generation-stream-policy";
import { deepActiveElement, isTypingTarget } from "../../lib/keyboard-shortcuts";
import { isIntroductionOpen } from "../../lib/ai-introduction-state";
import { cn } from "../../lib/utils";
import { floatDockInsets, floatDockOrder, type FloatDocks } from "../../lib/snap-dock-layout";
import { MARI_DOCK_ID } from "../../lib/mari-float-layout";
import { parseChatMetadata } from "../../lib/chat-display";
import { openGlobalSearch } from "../../lib/chat-insights";
import { isInPhoneApp } from "../../lib/phone-app";
import { requestChatSummaryOpen } from "../../lib/chat-floating-ui-events";
import { resolveTrackerPanelContentScale, resolveTrackerPanelDesktopWidth } from "../../lib/tracker-panel-layout";
import {
  canOpenDetachedWindow,
  closeDetachedWindow,
  openDetachedWindow,
  DetachedWindow,
  type DetachedWindowTarget,
} from "../ui/DetachedWindow";
import { TrackerWindowProvider } from "../../features/tracker-panel/components/TrackerWindowContext";
import { usePersonaPortraitSaveCoordinator } from "../../features/tracker-panel/hooks/use-persona-portrait-save";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { createPortal } from "react-dom";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { TRACKER_PANEL_BUBBLE_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { closeTrackerPanel } from "../../lib/tracker-panel-surface";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { useCardEditorLibraryRouting } from "../../hooks/use-card-editor-library-routing";
import { REDUCED_MOTION_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";

const ChatArea = preloadedLazy(() => import("../chat/ChatArea").then((module) => module.ChatArea));
const CardEditorScreen = preloadedLazy(() =>
  import("../cards/CardEditorScreen").then((module) => module.CardEditorScreen),
);
const AgentCatalogView = preloadedLazy(() =>
  import("../agents/AgentCatalogView").then((module) => module.AgentCatalogView),
);
const LorebookEditor = preloadedLazy(() =>
  import("../lorebooks/LorebookEditor").then((module) => module.LorebookEditor),
);
const PresetEditor = preloadedLazy(() => import("../presets/PresetEditor").then((module) => module.PresetEditor));
const ProfileEditor = preloadedLazy(() => import("../presets/ProfileEditor").then((module) => module.ProfileEditor));
const ConnectionEditor = preloadedLazy(() =>
  import("../connections/ConnectionEditor").then((module) => module.ConnectionEditor),
);
const AgentEditor = preloadedLazy(() => import("../agents/AgentEditor").then((module) => module.AgentEditor));
const ToolEditor = preloadedLazy(() => import("../agents/ToolEditor").then((module) => module.ToolEditor));
const RegexScriptEditor = preloadedLazy(() =>
  import("../agents/RegexScriptEditor").then((module) => module.RegexScriptEditor),
);
const BotBrowserView = lazy(() =>
  import("../bot-browser/BotBrowserView").then((module) => ({ default: module.BotBrowserView })),
);
const GameAssetsBrowserView = lazy(() =>
  import("../game-assets/GameAssetsBrowserView").then((module) => ({ default: module.GameAssetsBrowserView })),
);
const RightPanel = preloadedLazy(() => import("./RightPanel").then((module) => module.RightPanel));
const TrackerDataSidebar = lazy(() =>
  import("./TrackerDataSidebar").then((module) => ({ default: module.TrackerDataSidebar })),
);
const ChatNotificationBubbles = lazy(() =>
  import("../chat/ChatNotificationBubbles").then((module) => ({ default: module.ChatNotificationBubbles })),
);
const AiIntroduction = lazy(() =>
  import("../onboarding/AiIntroduction").then((module) => ({ default: module.AiIntroduction })),
);
const OnboardingTutorial = lazy(() =>
  import("../onboarding/OnboardingTutorial").then((module) => ({ default: module.OnboardingTutorial })),
);

function clampWidth(width: number, min: number, max: number) {
  return Math.max(min, Math.min(max, width));
}

/**
 * The rooms the app keeps for docked windows (#10080). A dock that just closed keeps its room for one slide, at width 0
 * and in its old place in the row, so the room slides shut with its window instead of vanishing (a new room slides
 * open by itself: @starting-style in globals.css). Its order is worked out together with the live docks, so a room
 * sliding shut never ties with one that stays.
 */
function useDockSpaces(floatDocks: FloatDocks): { id: string; width: number; order: number | undefined }[] {
  const [seen, setSeen] = useState(floatDocks);
  const [closing, setClosing] = useState<FloatDocks>({});
  // Adjusted while rendering, not in an effect: the closing room must never miss a commit, or it would mount again
  // at width 0 and have nothing to slide from.
  if (seen !== floatDocks) {
    const next: Record<string, FloatDocks[string]> = { ...closing };
    // Not Prof. Mari's: her window leaves at once, so her room does too (no empty strip beside nothing).
    for (const [id, dock] of Object.entries(seen)) if (!(id in floatDocks) && id !== MARI_DOCK_ID) next[id] = dock;
    for (const id of Object.keys(floatDocks)) delete next[id];
    setSeen(floatDocks);
    setClosing(next);
  }
  useEffect(() => {
    const ids = Object.keys(closing);
    if (ids.length === 0) return;
    const timer = window.setTimeout(
      () =>
        setClosing((current) => {
          const next = { ...current };
          for (const id of ids) delete next[id];
          return next;
        }),
      SHELL_PANEL_SLIDE_MS + 50,
    );
    return () => window.clearTimeout(timer);
  }, [closing]);
  return useMemo(() => {
    const all: FloatDocks = { ...closing, ...floatDocks };
    // In a fixed order (CSS `order` places them): a room React moved in the DOM would slide open from 0 again.
    return Object.keys(all)
      .sort()
      .map((id) => ({
        id,
        width: id in floatDocks ? floatDocks[id]!.width : 0,
        order: floatDockOrder(all, id),
      }));
  }, [closing, floatDocks]);
}

const PANEL_RESIZE_STEP = 16;
const PANEL_RESIZE_LARGE_STEP = 48;
const TRACKER_PANEL_EDGE_OFFSET = 8;
const TRACKER_PANEL_HUD_GAP = 6;
const TRACKER_PANEL_CHAT_GAP = 8;
// The narrowest docked Tracker Panel: its close, settings and help buttons still fit side by side (#7188).
const TRACKER_PANEL_MIN_DOCKED_WIDTH = 96;
// Matches the .mari-shell-panel-slot width transition in globals.css.
const SHELL_PANEL_SLIDE_MS = 220;
const TRACKER_PANEL_DESKTOP_MOTION_MS = 260;
const TRACKER_PANEL_DESKTOP_EXIT_MS = 240;
const TRACKER_PANEL_DESKTOP_EASE = [0.16, 1, 0.3, 1] as const;
const TRACKER_PANEL_DESKTOP_EXIT_EASE = [0.4, 0, 1, 1] as const;
const TRACKER_PANEL_TOGGLE_SELECTOR = '[data-tracker-panel-toggle="bubble"]';
const TRACKER_PANEL_ANCHOR_SELECTOR = '[data-tracker-panel-anchor="roleplay-hud"]';
const ROLEPLAY_CHAT_COLUMN_SELECTOR = '[data-roleplay-chat-column="true"]';
const TOP_BAR_SELECTOR = '[data-component="TopBar"]';
// Below the TopBar, whose height a sideways phone shortens (--mari-topbar-height in globals.css).
const MOBILE_SHELL_PANEL_TOP_CLASS = "top-[calc(env(safe-area-inset-top)_+_var(--mari-topbar-height,3rem))]";
// Phone sheets fill the width the shell has: a phone turned sideways keeps its camera insets clear.
// Overlay sheets keep out of the camera side and of docked floating windows (#9818, #10004: they dock from 1024px,
// where a wide sidebar setting already switches the shell to this layout). AppShell sets --mari-dock-left/right
// while a window is docked.
const MOBILE_SHELL_INSET_LEFT = "calc(var(--mari-shell-inset-left) + var(--mari-dock-left, 0px))";
const MOBILE_SHELL_INSET_RIGHT = "calc(var(--mari-shell-inset-right) + var(--mari-dock-right, 0px))";
const MOBILE_SHELL_PANEL_X_CLASS =
  "left-[calc(var(--mari-shell-inset-left)+var(--mari-dock-left,0px))] right-[calc(var(--mari-shell-inset-right)+var(--mari-dock-right,0px))]";
const MOBILE_SHELL_PANEL_BOTTOM_PADDING_CLASS = "pb-[min(max(var(--mari-bottom-clearance),0.5rem),3.75rem)]";
const CENTER_COMPACT_WIDTH = 768;
const CENTER_COMPACT_HYSTERESIS = 80;
const CENTER_COMPACT_SCAN_DEPTH = 6;

function TrackerPanelHostSlot({ host }: { host: HTMLElement }) {
  const slotRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    slotRef.current?.appendChild(host);
  }, [host]);

  return <div ref={slotRef} className="contents" />;
}
const CENTER_COMPACT_OVERFLOW_TOLERANCE = 2;

function hasHorizontalOverflow(root: Element) {
  let overflows = false;
  const scan = (node: Element, depth: number) => {
    if (overflows || depth > CENTER_COMPACT_SCAN_DEPTH) return;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (node.scrollWidth > node.clientWidth + CENTER_COMPACT_OVERFLOW_TOLERANCE) {
      overflows = true;
      return;
    }
    for (let i = 0; i < node.children.length; i++) {
      scan(node.children[i]!, depth + 1);
    }
  };
  scan(root, 0);
  return overflows;
}

function readVisibleElementRect(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || window.getComputedStyle(element).display === "none") return null;
  return rect;
}

function getViewportWidth() {
  return typeof window === "undefined" ? 0 : window.innerWidth;
}

function MainPaneFallback() {
  const { t: localizeUi } = useUiTranslation();
  return (
    <DelayedFallback>
      <div className="mari-chrome-text-muted flex flex-1 items-center justify-center text-sm">
        {localizeUi("ui.characters.characterlibraryview.loading")}
      </div>
    </DelayedFallback>
  );
}
/** Mounts children once `open` becomes true, then keeps them mounted so state persists.
 *  `overlay` mode uses framer-motion slide-in and never unmounts. */
function MountOnceWhenOpened({
  open,
  children,
  overlay,
}: {
  open: boolean;
  children: React.ReactNode;
  overlay?: boolean;
}) {
  const [everOpened, setEverOpened] = useState(false);
  useEffect(() => {
    if (open && !everOpened) setEverOpened(true);
  }, [open, everOpened]);
  if (!everOpened) return null;
  if (overlay) {
    return (
      <motion.div
        initial={{ opacity: 0, x: 30 }}
        animate={open ? { opacity: 1, x: 0 } : { opacity: 0, x: 30 }}
        transition={{ duration: 0.2 }}
        className={cn(
          "mari-app-background-paint absolute inset-0 flex flex-col overflow-hidden",
          open ? "z-20" : "z-10 pointer-events-none",
        )}
      >
        <Suspense fallback={<MainPaneFallback />}>{children}</Suspense>
      </motion.div>
    );
  }
  return (
    <div className={open ? "flex flex-1 flex-col overflow-hidden" : "hidden"}>
      <Suspense fallback={<MainPaneFallback />}>{children}</Suspense>
    </div>
  );
}

function SidePanelFallback() {
  const { t: localizeUi } = useUiTranslation();
  return (
    <DelayedFallback>
      <div className="mari-chrome-text-muted flex h-full items-center justify-center text-sm">
        {localizeUi("ui.characters.characterlibraryview.loading")}
      </div>
    </DelayedFallback>
  );
}

export function AppShell({
  chatWindowIntroAllowed = false,
  onChatWindowIntroOpenChange,
}: {
  chatWindowIntroAllowed?: boolean;
  onChatWindowIntroOpenChange?: (open: boolean) => void;
}) {
  // Load the chat view and right panel while idle, so the first chat or panel open does not wait for code.
  useEffect(() => {
    const preload = () => {
      // A failed preload only means the click loads the code; the lazy import reports real failures.
      ChatArea.preload().catch(() => undefined);
      RightPanel.preload().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(preload, { timeout: 5_000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(preload, 2_000);
    return () => window.clearTimeout(timer);
  }, []);
  const { t: localizeUi } = useUiTranslation();
  const chatWindowIntroNavigationBlocked = useUIStore((state) => state.hasAnyDetailOpen());
  const queryClient = useQueryClient();
  const capabilityAgents = useCapabilityAgentRegistry();
  const installedCapabilities = useCapabilityClientModules();
  const updateChatMetadata = useUpdateChatMetadata();
  const musicDjInstalled = (installedCapabilities.data ?? []).some(
    (capability) => capability.id === "spotify" && capability.status === "active",
  );
  // ponytail: any starting package holds the fallback; a saved source does not say which package registers it.
  const packagesStarting = (installedCapabilities.data ?? []).some(isInstalledCapabilityStarting);
  const activeMusicSource = useUIStore((state) => state.musicPlayerSource);
  const musicPlayerEnabled = useUIStore((state) => state.musicPlayerEnabled);
  const musicSourcesRevision = useSyncExternalStore(subscribeMusicSources, musicSourcesVersion, musicSourcesVersion);
  // A package that was uninstalled leaves its `package:` source saved. Let its client module load first, then fall back
  // to a player that mounts so the music surface never sits on a source that cannot play. Without Music DJ only another
  // package's source mounts; with none, the saved source waits for its package or Music DJ.
  useEffect(() => {
    if (packagesStarting || !musicPlayerEnabled || !activeMusicSource.startsWith("package:")) return;
    if (getPackageMusicSource(activeMusicSource)) return;
    const timer = window.setTimeout(() => {
      const current = useUIStore.getState().musicPlayerSource;
      if (current !== activeMusicSource || getPackageMusicSource(current)) return;
      const fallback = availableMusicSources(musicDjInstalled)[0];
      if (fallback) useUIStore.getState().setMusicPlayerSource(fallback);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [activeMusicSource, musicPlayerEnabled, musicSourcesRevision, musicDjInstalled, packagesStarting]);
  // The package source's one lifecycle owner: the desktop and phone players only draw its controls.
  usePackageMusicLifecycle();

  // Background autonomous polling for inactive conversation chats
  useBackgroundAutonomousPolling();
  useChatUnreadHydration();
  usePanelAsideReturn();
  // Chats set to float shows in its window, not in the sidebar (#10065), like the panels in RightPanel.
  const panelFloatAvailable = usePanelFloatAvailable();
  const chatsFloating = useUIStore((s) => panelFloatAvailable && selectPanelFloat(s, "chats").presentation === "float");
  const rightPanelFloating = useUIStore(
    (s) =>
      panelFloatAvailable && isFloatPanel(s.rightPanel) && selectPanelFloat(s, s.rightPanel).presentation === "float",
  );

  // Auto idle detection (10 min inactivity → idle, activity → active)
  useIdleDetection();
  useKeepFocusedFieldAboveKeyboard();

  useEffect(() => {
    const handleGlobalSearchShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        !event.shiftKey ||
        event.altKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "f"
      ) {
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement && target.isContentEditable) return;
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (
        target instanceof HTMLInputElement &&
        !["button", "checkbox", "color", "file", "hidden", "radio", "range", "reset", "submit"].includes(target.type)
      ) {
        return;
      }
      // Not over another layer: a dialog, a modal window or Search (Ctrl+K) keeps the keyboard.
      const ui = useUIStore.getState();
      if (ui.modal || ui.omnibarOpen || useDialogStore.getState().dialog || isModalOverlayOpen()) return;

      event.preventDefault();
      openGlobalSearch();
    };

    document.addEventListener("keydown", handleGlobalSearchShortcut);
    return () => document.removeEventListener("keydown", handleGlobalSearchShortcut);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const root = document.documentElement;
    let frame = 0;
    let focusTimers: number[] = [];
    let orientationTimers: number[] = [];
    let largestViewportHeight = 0;
    let viewportWidth = window.innerWidth;
    let previousLayoutHeight = root.clientHeight || window.innerHeight;
    // Set once focus has left every text field while the keyboard is still up (Search closed, a field
    // blurred): the app takes its full height in one step instead of following the closing keyboard
    // step by step, which moved the chat behind in 5-8 jumps.
    let keyboardDismissed = false;
    let dismissTimer = 0;
    // Set once an iPhone or iPad is turned with its keyboard up, until no text field has the focus any more.
    let turnedWhileTyping = false;
    const supportsVirtualKeyboard = navigator.maxTouchPoints > 0 || matchesMediaQuery("(any-pointer: coarse)");
    const isIosWebKit = isIosWebKitBrowser(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
    // An iPhone Home Screen app: no browser toolbars, so the layout viewport is the whole screen the app may use.
    const isIosHomeScreenApp =
      isIosWebKit &&
      (matchesMediaQuery("(display-mode: standalone)") ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true);
    // That app and the iPhone app have the window to themselves. Safari's outerHeight has its toolbars in it.
    const ownsIosWindow = isIosHomeScreenApp || (isIosWebKit && isInPhoneApp());
    root.toggleAttribute("data-mari-ios-webkit", isIosWebKit);
    const updateVisualViewportGeometry = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        // iPhone safe areas are symmetric in landscape, although the camera is on one edge.
        // Prefer its legacy angle: older Safari inverted ScreenOrientation.angle.
        const angle = window.orientation ?? window.screen.orientation?.angle;
        const cameraSide = /iPhone|iPod/iu.test(navigator.userAgent)
          ? angle === 90
            ? "left"
            : angle === -90 || angle === 270
              ? "right"
              : null
          : null;
        if (cameraSide) root.setAttribute("data-mari-camera-side", cameraSide);
        else root.removeAttribute("data-mari-camera-side");
        const viewport = window.visualViewport;
        const scale = viewport && Number.isFinite(viewport.scale) && viewport.scale > 0 ? viewport.scale : 1;
        // Compare heights at the same zoom level so pinch zoom alone does not
        // look like a keyboard. Keyboard changes must still update a zoomed chat.
        const heightCandidates = [
          viewport ? viewport.height * scale : undefined,
          window.innerHeight,
          root.clientHeight,
        ].filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
        const unzoomedHeight = heightCandidates.length > 0 ? Math.min(...heightCandidates) : window.innerHeight;
        const currentLayoutHeight = root.clientHeight || window.innerHeight;
        // Account for split-view resizing without losing an already-open
        // keyboard's height. Height-only keyboard changes retain the baseline.
        // ponytail: with resizes-content, a keyboard change in the same sample
        // as a width change shifts the baseline too; the page has no signal to
        // split them. Upgrade path: keyboard geometry from the VirtualKeyboard API.
        if (window.innerWidth !== viewportWidth) {
          viewportWidth = window.innerWidth;
          largestViewportHeight += currentLayoutHeight - previousLayoutHeight;
        }
        previousLayoutHeight = currentLayoutHeight;
        largestViewportHeight = Math.max(largestViewportHeight, unzoomedHeight);
        // The keyboard stays up through a turn, and iOS 27 leaves it out of innerHeight and clientHeight too. Only
        // outerHeight, the whole window, still tells the keyboard from a lower screen.
        turnedWhileTyping &&= isTypingTarget(deepActiveElement());
        if (turnedWhileTyping) largestViewportHeight = window.outerHeight;
        const keyboardReported = supportsVirtualKeyboard && largestViewportHeight - unzoomedHeight >= 80;
        // Stays set until the keyboard is fully down, so its last steps do not move the app either.
        if (largestViewportHeight - unzoomedHeight < 2 || isTypingTarget(deepActiveElement())) {
          keyboardDismissed = false;
        }
        const keyboardOpen = keyboardReported && !keyboardDismissed;
        // An iPhone Home Screen app with its keyboard closed has nothing to fit, yet iOS can go on reporting a visual
        // viewport a status bar short (or with a stale offsetTop), and leave the page scrolled where the keyboard put
        // it, until the app is restarted. Sized from that, the whole app stopped short with the page backing in a grey
        // band below it. There, size it from the layout viewport alone, at the top, and undo the leftover scroll.
        // A focused field keeps the fit: an iPad's hardware-keyboard shortcut bar is shorter than the 80 px above.
        // ponytail: a layout viewport (innerHeight) that iOS reports short as well still leaves the band; nothing on
        // the page measures the screen any better. Upgrade path: size from screen geometry once a device shows it.
        const settledHomeScreen = isIosHomeScreenApp && !keyboardOpen && !isTypingTarget(deepActiveElement());
        // Preserve normal pinch magnification, but fit the visible area while
        // the keyboard is open. Closing it restores the layout even while zoomed.
        const height =
          keyboardOpen && viewport && viewport.height > 0
            ? Math.min(unzoomedHeight, viewport.height)
            : settledHomeScreen || keyboardDismissed
              ? Math.min(window.innerHeight, root.clientHeight || window.innerHeight)
              : unzoomedHeight;
        const layoutViewportHeight = isIosWebKit ? largestViewportHeight : window.innerHeight;
        const maxOffsetTop = Math.max(0, layoutViewportHeight - height);
        const visualViewportTop = Math.max(0, viewport?.offsetTop ?? 0, viewport?.pageTop ?? 0);
        const offsetTop = settledHomeScreen ? 0 : Math.min(maxOffsetTop, visualViewportTop);
        // Only at normal zoom: a pinch-zoomed page pans on purpose.
        if (settledHomeScreen && Math.abs(scale - 1) < 0.01 && window.scrollY !== 0) window.scrollTo(0, 0);
        root.style.setProperty("--mari-visual-viewport-height", `${Math.max(0, Math.round(height))}px`);
        root.style.setProperty("--mari-visual-viewport-offset-top", `${Math.round(offsetTop)}px`);
        root.toggleAttribute("data-mari-software-keyboard-open", keyboardOpen);
        dispatchChatVisualViewportChange({
          height,
          offsetTop,
          keyboardOpen,
        });
      });
    };
    const noteKeyboardDismissal = (event: FocusEvent) => {
      window.clearTimeout(dismissTimer);
      // Focus landing on a button (Search hands focus back to what opened it) still closes the keyboard.
      // A field inside a shadow root retargets the event to its host, so look along the whole path.
      if (event.type === "focusin" && event.composedPath().some((target) => isTypingTarget(target as Element))) return;
      const dismiss = () => {
        if (!root.hasAttribute("data-mari-software-keyboard-open") || isTypingTarget(deepActiveElement())) return;
        keyboardDismissed = true;
        updateVisualViewportGeometry();
      };
      // Focus landing on something else is certain at once, so the page closing with it (Search) and the
      // full-height app show in the same frame.
      if (event.type === "focusin") dismiss();
      // Moving between two fields blurs one before focusing the next; only a blur that stays counts.
      else dismissTimer = window.setTimeout(dismiss, 0);
    };
    const refreshAfterFocusChange = () => {
      focusTimers.forEach((timer) => window.clearTimeout(timer));
      focusTimers = [];
      updateVisualViewportGeometry();
      // Android browsers can publish the keyboard-adjusted viewport after the
      // focus event. Re-sample both the early animation and settled geometry.
      focusTimers.push(window.setTimeout(updateVisualViewportGeometry, 80));
      focusTimers.push(window.setTimeout(updateVisualViewportGeometry, 320));
    };
    const refreshAfterOrientationChange = () => {
      orientationTimers.forEach((timer) => window.clearTimeout(timer));
      orientationTimers = [];
      turnedWhileTyping ||= ownsIosWindow && root.hasAttribute("data-mari-software-keyboard-open");
      const resetViewportBaseline = () => {
        // A shorter landscape viewport is not necessarily a software keyboard.
        // Re-establish the baseline while browser chrome and safe areas settle.
        largestViewportHeight = 0;
        updateVisualViewportGeometry();
      };
      resetViewportBaseline();
      orientationTimers.push(window.setTimeout(resetViewportBaseline, 80));
      orientationTimers.push(window.setTimeout(resetViewportBaseline, 320));
    };

    updateVisualViewportGeometry();
    window.visualViewport?.addEventListener("resize", updateVisualViewportGeometry);
    window.visualViewport?.addEventListener("scroll", updateVisualViewportGeometry);
    window.addEventListener("resize", updateVisualViewportGeometry);
    window.addEventListener("orientationchange", refreshAfterOrientationChange);
    window.screen.orientation?.addEventListener("change", refreshAfterOrientationChange);
    // Entering or leaving the browser's fullscreen (a Home package's, HomeBrowserHub) changes the viewport by the
    // browser's own bars, which is no software keyboard either.
    document.addEventListener("fullscreenchange", refreshAfterOrientationChange);
    document.addEventListener("focusin", refreshAfterFocusChange);
    document.addEventListener("focusout", refreshAfterFocusChange);
    document.addEventListener("focusin", noteKeyboardDismissal);
    document.addEventListener("focusout", noteKeyboardDismissal);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(dismissTimer);
      document.removeEventListener("focusin", noteKeyboardDismissal);
      document.removeEventListener("focusout", noteKeyboardDismissal);
      focusTimers.forEach((timer) => window.clearTimeout(timer));
      orientationTimers.forEach((timer) => window.clearTimeout(timer));
      window.visualViewport?.removeEventListener("resize", updateVisualViewportGeometry);
      window.visualViewport?.removeEventListener("scroll", updateVisualViewportGeometry);
      window.removeEventListener("resize", updateVisualViewportGeometry);
      window.removeEventListener("orientationchange", refreshAfterOrientationChange);
      window.screen.orientation?.removeEventListener("change", refreshAfterOrientationChange);
      document.removeEventListener("fullscreenchange", refreshAfterOrientationChange);
      document.removeEventListener("focusin", refreshAfterFocusChange);
      document.removeEventListener("focusout", refreshAfterFocusChange);
      root.style.removeProperty("--mari-visual-viewport-height");
      root.style.removeProperty("--mari-visual-viewport-offset-top");
      root.removeAttribute("data-mari-ios-webkit");
      root.removeAttribute("data-mari-camera-side");
      root.removeAttribute("data-mari-software-keyboard-open");
    };
  }, []);

  const sidebarOpen = useUIStore(selectSidebarShown);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const setSidebarWidth = useUIStore((s) => s.setSidebarWidth);
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const sidebarSide = useUIStore((s) => s.sidebarSide);
  const floatDocks = useUIStore((s) => s.floatDocks);
  const dockSpaces = useDockSpaces(floatDocks);
  const sharedSidebarWidth = useUIStore(selectSharedSidebarWidth);
  const setRightPanelWidth = useUIStore((s) => s.setRightPanelWidth);
  const closeRightPanel = useUIStore((s) => s.closeRightPanel);
  const trackerPanelEnabled = useUIStore((s) => s.trackerPanelEnabled);
  const trackerPanelOpen = useUIStore((s) => s.trackerPanelOpen);
  const trackerPanelSide = useUIStore((s) => s.trackerPanelSide);
  const trackerPanelHideHudWidgets = useUIStore((s) => s.trackerPanelHideHudWidgets);
  const trackerPanelSizeProfile = useUIStore((s) => s.trackerPanelSizeProfile);
  const trackerPanelBackgroundColor = useUIStore((s) => s.trackerPanelBackgroundColor);
  const spatialMapDetailChatId = useUIStore((s) => s.spatialMapDetailChatId);
  const pendingSpatialMapDraftReview = useUIStore((s) => s.pendingSpatialMapDraftReview);
  const clearPendingSpatialMapDraftReview = useUIStore((s) => s.clearPendingSpatialMapDraftReview);
  const closeSpatialMapDetail = useUIStore((s) => s.closeSpatialMapDetail);
  const debugMode = useUIStore((s) => s.debugMode);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  const openCharacterDetail = useUIStore((s) => s.openCharacterDetail);
  const openPersonaDetail = useUIStore((s) => s.openPersonaDetail);
  const openLorebookDetail = useUIStore((s) => s.openLorebookDetail);
  const closeAgentDetail = useUIStore((s) => s.closeAgentDetail);
  const closeAllDetails = useUIStore((s) => s.closeAllDetails);
  const openPresetDetail = useUIStore((s) => s.openPresetDetail);
  const openRightPanel = useUIStore((s) => s.openRightPanel);
  const openAgentCatalog = useUIStore((s) => s.openAgentCatalog);
  const setTrackerPanelOpen = useUIStore((s) => s.setTrackerPanelOpen);
  const restoreTrackerPanelOpenForChat = useUIStore((s) => s.restoreTrackerPanelOpenForChat);
  const trackerPanelSurfaceOpen = useFloatingWindowStore((s) => s.open[TRACKER_PANEL_BUBBLE_ID] === true);
  const refreshLorebooks = useCallback(
    () => queryClient.invalidateQueries({ queryKey: lorebookKeys.all }),
    [queryClient],
  );
  const openSpatialLorebook = useCallback(
    (lorebookId: string, entryId?: string) => {
      void refreshLorebooks();
      openLorebookDetail(lorebookId, entryId ? { initialTab: "entries", entryId } : undefined);
    },
    [openLorebookDetail, refreshLorebooks],
  );
  const openCapabilityCharacter = useCallback(
    (characterId: string) => {
      openCharacterDetail(characterId);
    },
    [openCharacterDetail],
  );
  const openCapabilityPersona = useCallback(
    (personaId: string) => {
      openPersonaDetail(personaId);
    },
    [openPersonaDetail],
  );
  const closeFeatureDetail = useCallback(() => {
    // Popping back to another surface leaves the agents panel out of sight, so it only opens when nothing was popped.
    const returnsToSurface = useUIStore.getState().mainSurfaceHistory.length > 0;
    closeAgentDetail();
    if (!returnsToSurface) openRightPanel("agents");
  }, [closeAgentDetail, openRightPanel]);
  const [sidebarDragWidth, setSidebarDragWidth] = useState<number | null>(null);
  const sidebarDragWidthRef = useRef<number | null>(null);
  const liveSidebarWidth = sidebarDragWidth ?? sharedSidebarWidth;
  const trackerPanelWidth = getTrackerPanelWidthForProfile(trackerPanelSizeProfile);
  const [trackerPanelResolvedWidth, setTrackerPanelResolvedWidth] = useState(trackerPanelWidth);
  const [trackerPanelWidthMeasured, setTrackerPanelWidthMeasured] = useState(false);
  const [trackerPanelWindowTarget, setDetachedWindowTarget] = useState<DetachedWindowTarget | null>(null);
  const trackerPanelWindowTargetRef = useRef<DetachedWindowTarget | null>(null);
  const trackerPanelDockingPopupRef = useRef<DetachedWindowTarget["popup"] | null>(null);
  const detachTrackerPanelPendingRef = useRef(false);
  const [trackerPanelHost] = useState(() => {
    const host = document.createElement("div");
    host.style.display = "contents";
    return host;
  });
  const { queuePersonaPortraitSave, flushPersonaPortraitSave } = usePersonaPortraitSaveCoordinator();
  const trackerPanelHasCustomBackground =
    trackerPanelBackgroundColor.trim().toLowerCase() !== TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR;
  const trackerPanelBackgroundStyle = trackerPanelHasCustomBackground
    ? getCssBackgroundStyle(trackerPanelBackgroundColor)
    : undefined;
  // A blur nobody can see: the GPU still worked it out again for every frame the scene under the panel changed.
  const trackerPanelShowsScene = !isOpaqueCssPaint(trackerPanelBackgroundColor);

  // Use the same available-width decision as navigation and back dismissal.
  const [isMobile, setIsMobile] = useState(isMobileShellViewport);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_SHELL_MEDIA_QUERY);
    const handler = () => setIsMobile(isMobileShellViewport());
    handler();
    mq.addEventListener("change", handler);
    window.addEventListener("resize", handler);
    return () => {
      mq.removeEventListener("change", handler);
      window.removeEventListener("resize", handler);
    };
  }, [sharedSidebarWidth]);

  const [viewportWidth, setViewportWidth] = useState(getViewportWidth);
  useEffect(() => {
    let rafId = 0;
    const updateViewportWidth = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        setViewportWidth(getViewportWidth());
      });
    };

    updateViewportWidth();
    window.addEventListener("resize", updateViewportWidth);
    return () => {
      window.removeEventListener("resize", updateViewportWidth);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  const shellOverlayMode = isMobile;
  // Desktop only: the top bar spans the window above the sidebar and the docks. Phones keep their own shell. The bar
  // stays where it is in the tree and is only drawn across the top (fixed), so turning this on or off never remounts
  // it: its music and YouTube players keep playing as they were.
  const fullWidthTopBar = useUIStore((s) => s.fullWidthTopBar) && !shellOverlayMode;
  const fullWidthTopBarRef = useRef<HTMLDivElement>(null);
  const [fullWidthTopBarHeight, setFullWidthTopBarHeight] = useState(0);
  // The shell makes room for the bar's height, and the docked windows start below it (readFloatView): both follow it
  // when it comes, goes or changes height (hidden for a fullscreen Home app), without waiting for a window resize.
  useLayoutEffect(() => {
    const bar = fullWidthTopBarRef.current;
    const update = () => {
      setFullWidthTopBarHeight(fullWidthTopBar && bar ? bar.offsetHeight : 0);
      window.dispatchEvent(new Event(FLOAT_VIEW_CHANGE_EVENT));
    };
    update();
    if (!fullWidthTopBar || !bar || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [fullWidthTopBar]);
  const editorPresentation = useUIStore((s) => s.editorFloat.presentation);
  // Chats and the panels share one sidebar (one sheet on a phone or tablet). An open panel takes Chats' place.
  const oneSidebarPanel = rightPanelOpen ? "right" : sidebarOpen ? "chats" : null;
  const mobileNavigationPanel = shellOverlayMode ? oneSidebarPanel : null;
  const desktopSidebarOpen = !shellOverlayMode && oneSidebarPanel !== null;
  // Desktop only: Appearance can dock the sidebar on the left; phones and tablets keep their sheet.
  const sidebarOnLeft = !shellOverlayMode && sidebarSide === "left";
  // What the closed sidebar keeps drawn while it slides away, and opens on again without a swap.
  const [lastOneSidebarPanel, setLastOneSidebarPanel] = useState<"chats" | "right">(oneSidebarPanel ?? "chats");
  useEffect(() => {
    if (oneSidebarPanel) setLastOneSidebarPanel(oneSidebarPanel);
  }, [oneSidebarPanel]);
  const desktopSidebarPanel = oneSidebarPanel ?? lastOneSidebarPanel;
  const [rightPanelEverOpened, setRightPanelEverOpened] = useState(rightPanelOpen);
  useEffect(() => {
    if (rightPanelOpen) setRightPanelEverOpened(true);
  }, [rightPanelOpen]);
  // The editors and library views open from the right panel: a moment after it first opens (not during
  // its own render), fetch their code while idle, so opening one renders at once without "Loading…".
  useEffect(() => {
    if (!rightPanelEverOpened) return;
    const preload = () => {
      for (const view of [
        CardEditorScreen,
        LorebookEditor,
        PresetEditor,
        ProfileEditor,
        ConnectionEditor,
        RegexScriptEditor,
        AgentEditor,
        ToolEditor,
        AgentCatalogView,
      ]) {
        view.preload().catch(() => undefined);
      }
    };
    let idleId = 0;
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function")
        idleId = window.requestIdleCallback(preload, { timeout: 2_000 });
      else preload();
    }, 1_000);
    return () => {
      window.clearTimeout(timer);
      if (idleId) window.cancelIdleCallback(idleId);
    };
  }, [rightPanelEverOpened]);

  const desktopReservedSidebarWidth = desktopSidebarOpen ? liveSidebarWidth : 0;
  // #9818, #10004: a floating window docked at a side (Prof. Mari) is another sidebar, outside the real one: the app
  // makes room for it. Reserved in the overlay shell too: windows dock from 1024px, where a wide sidebar setting
  // already switches the shell to its phone layout.
  const { left: floatDockLeft, right: floatDockRight } = floatDockInsets(floatDocks);
  /** Docks outside the sidebar on its side: the sidebar and its resize handle start after them. */
  const floatDockSameSide = sidebarOnLeft ? floatDockLeft : floatDockRight;
  const desktopCenterWidth = Math.max(0, viewportWidth - desktopReservedSidebarWidth - floatDockLeft - floatDockRight);
  const centerSqueezedByPanels =
    !isMobile &&
    (desktopSidebarOpen || floatDockLeft + floatDockRight > 0) &&
    viewportWidth > 0 &&
    desktopCenterWidth < CENTER_COMPACT_WIDTH;
  const chatUiInsetLeft = (sidebarOnLeft ? Math.round(desktopReservedSidebarWidth) : 0) + floatDockLeft;
  const chatUiInsetRight = (sidebarOnLeft ? 0 : Math.round(desktopReservedSidebarWidth)) + floatDockRight;

  const chatUiInsetPublishedRef = useRef(false);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const publish = () => {
      chatUiInsetPublishedRef.current = true;
      root.style.setProperty("--mari-chat-ui-inset-left", `${chatUiInsetLeft}px`);
      root.style.setProperty("--mari-chat-ui-inset-right", `${chatUiInsetRight}px`);
    };
    // Matches the globals.css rule that turns the slide off (reduced motion): nothing to wait for.
    const noSlide = matchesMediaQuery(REDUCED_MOTION_QUERY);
    if (!chatUiInsetPublishedRef.current || noSlide) return publish();
    // A root style write restyles the whole app. Publish once a sidebar has slid or a resize drag has
    // paused, not in the frame that starts the slide or on every drag move. Only floating chat UI reads it.
    const timer = window.setTimeout(publish, SHELL_PANEL_SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [chatUiInsetLeft, chatUiInsetRight]);
  useLayoutEffect(
    () => () => {
      chatUiInsetPublishedRef.current = false;
      document.documentElement.style.removeProperty("--mari-chat-ui-inset-left");
      document.documentElement.style.removeProperty("--mari-chat-ui-inset-right");
    },
    [],
  );

  // Center-area compact detection
  // Side panels can shrink the center pane below the chat chrome's usable desktop
  // width even when the viewport itself is desktop-sized. Switch that pane to the
  // compact chat layout before toolbar controls begin colliding.
  const mainRef = useRef<HTMLElement>(null);
  const overlayTrackerPanelRef = useRef<HTMLElement>(null);
  const compactWidthRef = useRef(0); // width when we last switched to compact
  const centerCompact = useUIStore((s) => s.centerCompact);
  const setCenterCompact = useUIStore((s) => s.setCenterCompact);

  useEffect(() => {
    if (centerSqueezedByPanels && !useUIStore.getState().centerCompact) {
      compactWidthRef.current = desktopCenterWidth;
      setCenterCompact(true);
    }
  }, [centerSqueezedByPanels, desktopCenterWidth, setCenterCompact]);

  const checkOverflow = useCallback(() => {
    const el = mainRef.current;
    if (!el) return;
    const compact = useUIStore.getState().centerCompact;
    const width = el.clientWidth;
    const tooNarrowForDesktopChatChrome = width > 0 && width < CENTER_COMPACT_WIDTH;
    const shouldCompact =
      centerSqueezedByPanels || tooNarrowForDesktopChatChrome || (!compact && hasHorizontalOverflow(el));

    if (shouldCompact) {
      compactWidthRef.current = width;
      if (!compact) setCenterCompact(true);
      return;
    }

    const releaseWidth = Math.max(
      CENTER_COMPACT_WIDTH + CENTER_COMPACT_HYSTERESIS,
      compactWidthRef.current + CENTER_COMPACT_HYSTERESIS,
    );
    if (compact && width > releaseWidth) {
      setCenterCompact(false);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const nextEl = mainRef.current;
          if (!nextEl || useUIStore.getState().centerCompact) return;
          const nextWidth = nextEl.clientWidth;
          if (nextWidth > 0 && (nextWidth < CENTER_COMPACT_WIDTH || hasHorizontalOverflow(nextEl))) {
            compactWidthRef.current = nextWidth;
            setCenterCompact(true);
          }
        });
      });
    }
  }, [centerSqueezedByPanels, setCenterCompact]);

  // Debounce the overflow check so ResizeObserver doesn't cause layout thrashing
  const overflowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedCheckOverflow = useCallback(() => {
    if (overflowTimerRef.current) clearTimeout(overflowTimerRef.current);
    // Measured at the start of a frame, where the browser lays the page out anyway; a bare timer
    // would force an extra full restyle between React's commits.
    overflowTimerRef.current = setTimeout(() => window.requestAnimationFrame(checkOverflow), 100);
  }, [checkOverflow]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const ro = new ResizeObserver(debouncedCheckOverflow);
    const mo = new MutationObserver(debouncedCheckOverflow);
    ro.observe(el);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener("resize", debouncedCheckOverflow);
    debouncedCheckOverflow();
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", debouncedCheckOverflow);
      if (overflowTimerRef.current) clearTimeout(overflowTimerRef.current);
    };
  }, [debouncedCheckOverflow]);

  const characterDetailId = useUIStore((s) => s.characterDetailId);
  const agentCatalogOpen = useUIStore((s) => s.agentCatalogOpen);
  const lorebookDetailId = useUIStore((s) => s.lorebookDetailId);
  const presetDetailId = useUIStore((s) => s.presetDetailId);
  const profileDetailId = useUIStore((s) => s.profileDetailId);
  const connectionDetailId = useUIStore((s) => s.connectionDetailId);
  const agentDetailId = useUIStore((s) => s.agentDetailId);
  const toolDetailId = useUIStore((s) => s.toolDetailId);
  const personaDetailId = useUIStore((s) => s.personaDetailId);
  useCardEditorLibraryRouting();
  const regexDetailId = useUIStore((s) => s.regexDetailId);
  const botBrowserOpen = useUIStore((s) => s.botBrowserOpen);
  const gameAssetsBrowserOpen = useUIStore((s) => s.gameAssetsBrowserOpen);
  const hasCompletedOnboarding = useUIStore((s) => s.hasCompletedOnboarding);
  // The first-run tour opens over Home (OnboardingTutorial). On a phone or tablet Chats is a sheet over Home and open by
  // default, so it closes here before the first paint, while the tour's code still loads, and never shows behind it.
  useLayoutEffect(() => {
    if (hasCompletedOnboarding || !isMobileShellViewport()) return;
    setSidebarOpen(false);
    closeRightPanel();
  }, [closeRightPanel, hasCompletedOnboarding, setSidebarOpen]);
  // #11696: its code loads only for a new install that is asked, and while it runs.
  const introductionOpen = useUIStore((s) => s.settingsSyncReady && isIntroductionOpen(s));
  const activeChatId = useChatStore((s) => s.activeChatId);
  // Home remembers its tab for Back from an editor; opening a chat starts it over on the first tab, as leaving Home did.
  useEffect(() => {
    if (activeChatId) useUIStore.getState().setHomeTab("home");
  }, [activeChatId]);
  // Chat Settings reopens only for the chat it was opened from.
  useEffect(() => {
    const ui = useUIStore.getState();
    if (ui.chatSettingsReturn && ui.chatSettingsReturn.chatId !== activeChatId) ui.setChatSettingsReturn(null);
    if (ui.chatSettingsRequest && ui.chatSettingsRequest.chatId !== activeChatId) ui.consumeChatSettingsRequest();
  }, [activeChatId]);
  const discardNewChatSetup = useDiscardNewChatSetup();
  useEffect(
    () => () => {
      // Watch above the lazy wizard: navigation may happen before its first mount.
      // StrictMode probes and editor remounts leave the active id unchanged.
      if (activeChatId && useChatStore.getState().activeChatId !== activeChatId) {
        void discardNewChatSetup(activeChatId).catch(() => toast.error(localizeUi("chat.wizard.cancelFailed")));
      }
    },
    [activeChatId, discardNewChatSetup, localizeUi],
  );
  // The store follows the open chat here, not in ChatArea: on desktop an editor or agent page replaces ChatArea, and a
  // page opened before its lazy chunk mounted, or restored by a reload, would otherwise never get the chat (#9968).
  const { data: activeChatDetail } = useChat(activeChatId);
  useEffect(() => {
    if (activeChatDetail) useChatStore.getState().setActiveChat(activeChatDetail);
  }, [activeChatDetail]);
  const activeChat = useChatStore((s) => s.activeChat);
  const clearUnread = useChatStore((s) => s.clearUnread);
  const { mutate: clearAutonomousUnread, isPending: isClearingAutonomousUnread } = useClearAutonomousUnread();
  const isPageActive = usePageActivity();
  const [trackerPanelTop, setTrackerPanelTop] = useState(TRACKER_PANEL_EDGE_OFFSET);
  const [trackerPanelExitLayoutHold, setTrackerPanelExitLayoutHold] = useState(false);
  const [trackerPanelToggleAnchorY, setTrackerPanelToggleAnchorY] = useState<number | null>(null);
  const trackerPanelWasActiveRef = useRef(false);
  const lastAutonomousUnreadClearRef = useRef<string | null>(null);

  const selectedFeatureAgent = useMemo(
    () =>
      agentDetailId
        ? ((capabilityAgents.data ?? []).find((agent) => agent.id === agentDetailId && agent.execution === "feature") ??
          null)
        : null,
    [agentDetailId, capabilityAgents.data],
  );
  const selectedFeaturePackage = useMemo(
    () =>
      selectedFeatureAgent ? resolveFeatureAgentPackage(selectedFeatureAgent, installedCapabilities.data ?? []) : null,
    [installedCapabilities.data, selectedFeatureAgent],
  );
  const activeChatMetadata = parseChatMetadata(activeChat?.metadata);
  const activeChatAgentIds = Array.isArray(activeChatMetadata.activeAgentIds)
    ? activeChatMetadata.activeAgentIds.filter((id): id is string => typeof id === "string")
    : [];
  const selectedFeatureSupportsActiveChat = Boolean(
    selectedFeatureAgent &&
    activeChat &&
    (!selectedFeatureAgent.modeAllowlist || selectedFeatureAgent.modeAllowlist.includes(activeChat.mode)),
  );
  const selectedFeatureEnabledForChat = Boolean(
    selectedFeatureAgent &&
    activeChatMetadata.enableAgents === true &&
    activeChatAgentIds.includes(selectedFeatureAgent.id),
  );
  const setSelectedFeatureEnabledForChat = useCallback(
    async (enabled: boolean) => {
      if (!selectedFeatureAgent || !activeChatId || !selectedFeatureSupportsActiveChat) return;
      const latestChat = useChatStore.getState().activeChat;
      const latestMetadata = parseChatMetadata(
        latestChat?.id === activeChatId ? latestChat.metadata : activeChat?.metadata,
      );
      const latestAgentIds = Array.isArray(latestMetadata.activeAgentIds)
        ? latestMetadata.activeAgentIds.filter((id): id is string => typeof id === "string")
        : [];
      const activeAgentIds = enabled
        ? Array.from(new Set([...latestAgentIds, selectedFeatureAgent.id]))
        : latestAgentIds.filter((id) => id !== selectedFeatureAgent.id);
      await updateChatMetadata.mutateAsync({
        id: activeChatId,
        ...(enabled ? { enableAgents: true } : {}),
        activeAgentIds,
      });
    },
    [activeChat?.metadata, activeChatId, selectedFeatureAgent, selectedFeatureSupportsActiveChat, updateChatMetadata],
  );
  const openChatSummarySettings = useCallback(() => {
    if (!activeChatId || activeChat?.mode !== "roleplay") return;
    const chatId = activeChatId;
    closeAllDetails();
    closeRightPanel();
    window.requestAnimationFrame(() => requestChatSummaryOpen(chatId));
  }, [activeChat?.mode, activeChatId, closeAllDetails, closeRightPanel]);
  const openActivePromptPresetEditor = useCallback(() => {
    const presetId = activeChat?.promptPresetId;
    if (!activeChat || !presetId) return;
    openPresetDetail(presetId, { initialTab: "sections" });
  }, [activeChat, openPresetDetail]);

  useEffect(() => {
    if (!activeChatId || isClearingAutonomousUnread) return;
    const metadata = parseChatMetadata(activeChat?.metadata);
    const unreadCount = typeof metadata.autonomousUnreadCount === "number" ? metadata.autonomousUnreadCount : 0;
    // Paused Character Exchanges also wait for the chat to be opened (#10835).
    const exchangesUnseen =
      typeof metadata.autonomousExchangeRunsUnseen === "number" ? metadata.autonomousExchangeRunsUnseen : 0;
    const persistedUnread = unreadCount > 0 || exchangesUnseen > 0;
    // Once the cleared state shows up, forget the last key: the next exchange in this open chat can bring back the
    // same count, and it must be cleared again.
    if (!persistedUnread) lastAutonomousUnreadClearRef.current = null;
    if (!persistedUnread && !useChatStore.getState().unreadCounts.has(activeChatId)) return;
    const clearKey = `${activeChatId}:${unreadCount}:${exchangesUnseen}:${metadata.autonomousUnreadAt ?? ""}`;
    if (lastAutonomousUnreadClearRef.current === clearKey) return;
    clearUnread(activeChatId);
    clearAutonomousUnread(activeChatId, {
      onSuccess: () => {
        lastAutonomousUnreadClearRef.current = clearKey;
      },
    });
  }, [activeChat?.metadata, activeChatId, clearAutonomousUnread, clearUnread, isClearingAutonomousUnread]);

  const startSidebarResize = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (shellOverlayMode) return;
      event.preventDefault();
      const originalUserSelect = document.body.style.userSelect;
      // The drag leaves the thin handle; the page keeps the resize cursor until it ends (globals.css, #8621).
      document.documentElement.dataset.marinaraResizing = "col";
      document.body.style.userSelect = "none";
      sidebarDragWidthRef.current = sharedSidebarWidth;
      setSidebarDragWidth(sharedSidebarWidth);

      const onMove = (moveEvent: MouseEvent) => {
        const nextWidth = clampWidth(
          (sidebarOnLeft ? moveEvent.clientX : window.innerWidth - moveEvent.clientX) - floatDockSameSide,
          SHARED_SIDEBAR_WIDTH_MIN,
          SHARED_SIDEBAR_WIDTH_MAX,
        );
        sidebarDragWidthRef.current = nextWidth;
        setSidebarDragWidth(nextWidth);
      };
      let finished = false;
      const finishResize = () => {
        if (finished) return;
        finished = true;
        const nextWidth = sidebarDragWidthRef.current ?? sharedSidebarWidth;
        setSidebarWidth(nextWidth);
        setRightPanelWidth(nextWidth);
        sidebarDragWidthRef.current = null;
        setSidebarDragWidth(null);
        delete document.documentElement.dataset.marinaraResizing;
        document.body.style.userSelect = originalUserSelect;
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", finishResize);
        window.removeEventListener("blur", finishResize);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", finishResize);
      window.addEventListener("blur", finishResize);
    },
    [floatDockSameSide, setRightPanelWidth, setSidebarWidth, sharedSidebarWidth, shellOverlayMode, sidebarOnLeft],
  );

  const adjustSidebarWidth = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? PANEL_RESIZE_LARGE_STEP : PANEL_RESIZE_STEP;
      // The arrow toward the chat widens the sidebar, on either side.
      const grow = sidebarOnLeft ? "ArrowRight" : "ArrowLeft";
      const shrink = sidebarOnLeft ? "ArrowLeft" : "ArrowRight";
      let nextWidth: number;

      if (event.key === grow) nextWidth = sharedSidebarWidth + step;
      else if (event.key === shrink) nextWidth = sharedSidebarWidth - step;
      else if (event.key === "Home") nextWidth = SHARED_SIDEBAR_WIDTH_MIN;
      else if (event.key === "End") nextWidth = SHARED_SIDEBAR_WIDTH_MAX;
      else return;

      event.preventDefault();
      const clampedWidth = clampWidth(nextWidth, SHARED_SIDEBAR_WIDTH_MIN, SHARED_SIDEBAR_WIDTH_MAX);
      setSidebarWidth(clampedWidth);
      setRightPanelWidth(clampedWidth);
    },
    [setRightPanelWidth, setSidebarWidth, sharedSidebarWidth, sidebarOnLeft],
  );

  const detailView = regexDetailId ? (
    <RegexScriptEditor />
  ) : personaDetailId ? (
    <CardEditorScreen key={`persona:${personaDetailId}`} library="persona" id={personaDetailId} />
  ) : toolDetailId ? (
    <ToolEditor />
  ) : agentDetailId ? (
    capabilityAgents.isLoading ? (
      <MainPaneFallback />
    ) : selectedFeatureAgent ? (
      <FeatureAgentDetailHost
        agent={selectedFeatureAgent}
        installedPackage={selectedFeaturePackage}
        activeChat={activeChat ? { id: activeChat.id, name: activeChat.name, mode: activeChat.mode } : null}
        activeChatSupported={selectedFeatureSupportsActiveChat}
        enabledForChat={selectedFeatureEnabledForChat}
        onEnabledForChatChange={setSelectedFeatureEnabledForChat}
        onClose={closeFeatureDetail}
        onManagePackage={() => openAgentCatalog(selectedFeaturePackage?.id)}
        capabilityProps={{
          debugMode,
          confirmAction: showConfirmDialog,
          onDirtyChange: setEditorDirty,
          onOpenLorebook: openSpatialLorebook,
          onOpenCharacter: openCapabilityCharacter,
          onOpenPersona: openCapabilityPersona,
          onLorebooksChanged: refreshLorebooks,
          onOpenChatSummarySettings: activeChat?.mode === "roleplay" ? openChatSummarySettings : undefined,
          onOpenActivePromptPresetEditor: activeChat?.promptPresetId ? openActivePromptPresetEditor : undefined,
        }}
      />
    ) : (
      <AgentEditor />
    )
  ) : presetDetailId ? (
    <PresetEditor />
  ) : profileDetailId ? (
    <ProfileEditor />
  ) : characterDetailId ? (
    <CardEditorScreen key={`character:${characterDetailId}`} library="character" id={characterDetailId} />
  ) : agentCatalogOpen ? (
    <AgentCatalogView />
  ) : lorebookDetailId ? (
    <LorebookEditor />
  ) : null;

  const hasDetailView = detailView != null;
  // A section editor can float over the chat (#10447). It sits in its float host on the full page too, chosen by the
  // editor and not the viewport, so floating it, docking it back or crossing the phone breakpoint never remounts it.
  const floatableEditorOpen = useUIStore(isFloatableEditorOpen) && hasDetailView;
  const editorFloating = floatableEditorOpen && !shellOverlayMode && editorPresentation === "float";
  // What the detail view hides: everything but a floating editor, which leaves the chat live and visible under it.
  const detailCoversChat = hasDetailView && !editorFloating;
  const showAmbientDecor =
    isPageActive && !activeChatId && !detailCoversChat && !botBrowserOpen && !gameAssetsBrowserOpen;
  const trackerPanelModeAvailable = activeChat?.mode === "roleplay";
  const trackerPanelActive = trackerPanelEnabled && trackerPanelOpen && trackerPanelSurfaceOpen;
  const trackerPanelDetached = trackerPanelWindowTarget !== null;
  const trackerPanelSurfaceAvailable =
    trackerPanelModeAvailable && !botBrowserOpen && !gameAssetsBrowserOpen && !detailCoversChat;
  // The chat preference chooses the surface; its Trackers button controls visibility.
  const trackerPanelVisible = trackerPanelActive && trackerPanelSurfaceAvailable && !trackerPanelDetached;
  const chatSurfaceActive =
    !botBrowserOpen &&
    !gameAssetsBrowserOpen &&
    !detailCoversChat &&
    (!shellOverlayMode || (!sidebarOpen && !rightPanelOpen && !trackerPanelVisible));
  const trackerWindowHost = trackerPanelWindowTarget?.popup ?? window;

  const dockTrackerPanel = useCallback(() => {
    const target = trackerPanelWindowTargetRef.current;
    if (target) {
      trackerPanelDockingPopupRef.current = target.popup;
      closeDetachedWindow(target);
      trackerPanelWindowTargetRef.current = null;
    }
    setDetachedWindowTarget(null);
  }, []);

  const detachTrackerPanel = useCallback(async () => {
    if (detachTrackerPanelPendingRef.current) return;
    trackerPanelDockingPopupRef.current = null;
    detachTrackerPanelPendingRef.current = true;

    try {
      const target = await openDetachedWindow({
        title: localizeUi("ui.layout.appshell.detachedTrackerPanelTitle"),
        width: trackerPanelWidth,
      });
      if (!target) {
        toast.error(localizeUi("ui.layout.appshell.trackerPanelPopupBlocked"));
        return;
      }
      trackerPanelWindowTargetRef.current = target;
      setDetachedWindowTarget(target);
    } catch {
      toast.error(localizeUi("ui.layout.appshell.trackerPanelWindowFailed"));
    } finally {
      detachTrackerPanelPendingRef.current = false;
    }
  }, [localizeUi, trackerPanelWidth]);

  const handleTrackerPanelWindowClosed = useCallback((closedTarget: DetachedWindowTarget) => {
    if (trackerPanelDockingPopupRef.current === closedTarget.popup) {
      trackerPanelDockingPopupRef.current = null;
      return;
    }
    if (trackerPanelWindowTargetRef.current?.popup !== closedTarget.popup) return;
    trackerPanelWindowTargetRef.current = null;
    setDetachedWindowTarget(null);
    closeTrackerPanel();
  }, []);

  // The overlay Tracker Panel hides the chat control that opened it (globals.css), so keyboard focus moves into the panel.
  useEffect(() => {
    if (!shellOverlayMode || !trackerPanelVisible) return;
    if (document.activeElement?.closest('[data-chat-covered="true"]')) {
      overlayTrackerPanelRef.current?.focus({ preventScroll: true });
    }
  }, [shellOverlayMode, trackerPanelVisible]);

  useEffect(() => {
    restoreTrackerPanelOpenForChat(activeChatId);
  }, [activeChatId, restoreTrackerPanelOpenForChat, trackerPanelEnabled]);
  useEffect(() => {
    if (!trackerPanelOpen || !activeChat?.mode || trackerPanelModeAvailable) return;
    setTrackerPanelOpen(false, activeChatId);
  }, [activeChat?.mode, activeChatId, setTrackerPanelOpen, trackerPanelModeAvailable, trackerPanelOpen]);
  useEffect(() => {
    if (!trackerPanelWindowTarget || (trackerPanelActive && trackerPanelModeAvailable)) return;
    closeDetachedWindow(trackerPanelWindowTarget);
    trackerPanelWindowTargetRef.current = null;
    setDetachedWindowTarget(null);
  }, [trackerPanelActive, trackerPanelModeAvailable, trackerPanelWindowTarget]);
  useEffect(() => {
    if (trackerPanelVisible) {
      trackerPanelWasActiveRef.current = true;
      setTrackerPanelExitLayoutHold(false);
      return;
    }
    if (!trackerPanelWasActiveRef.current) return;

    trackerPanelWasActiveRef.current = false;
    setTrackerPanelExitLayoutHold(true);
    const timeout = window.setTimeout(() => setTrackerPanelExitLayoutHold(false), TRACKER_PANEL_DESKTOP_EXIT_MS);
    return () => window.clearTimeout(timeout);
  }, [trackerPanelVisible]);

  const trackerPanelPendingExit = !trackerPanelVisible && trackerPanelWasActiveRef.current;
  const trackerPanelAnchoredForMotion = trackerPanelVisible || trackerPanelExitLayoutHold || trackerPanelPendingExit;
  const trackerPanelDockToEdge = trackerPanelAnchoredForMotion && trackerPanelHideHudWidgets;
  const updateTrackerPanelToggleAnchor = useCallback(() => {
    const root = mainRef.current;
    const toggle =
      root?.querySelector<HTMLElement>(TRACKER_PANEL_TOGGLE_SELECTOR) ??
      document.querySelector<HTMLElement>(TRACKER_PANEL_TOGGLE_SELECTOR);
    if (!toggle) return;
    const rect = readVisibleElementRect(toggle);
    if (!rect) return;

    const nextCenterY = rect.top + rect.height / 2;
    setTrackerPanelToggleAnchorY((current) =>
      current !== null && Math.abs(current - nextCenterY) < 0.5 ? current : nextCenterY,
    );
  }, []);
  const updateTrackerPanelTop = useCallback(() => {
    const root = mainRef.current;
    const topCandidates = [TRACKER_PANEL_EDGE_OFFSET];
    const topBar =
      root?.querySelector<HTMLElement>(TOP_BAR_SELECTOR) ?? document.querySelector<HTMLElement>(TOP_BAR_SELECTOR);
    const topBarRect = topBar ? readVisibleElementRect(topBar) : null;
    if (topBarRect) topCandidates.push(Math.ceil(topBarRect.bottom + TRACKER_PANEL_HUD_GAP));

    if (!trackerPanelDockToEdge) {
      const anchors = Array.from(document.querySelectorAll<HTMLElement>(TRACKER_PANEL_ANCHOR_SELECTOR));
      anchors.forEach((anchor) => {
        const rect = readVisibleElementRect(anchor);
        if (rect) topCandidates.push(Math.ceil(rect.bottom + TRACKER_PANEL_HUD_GAP));
      });
    }

    const nextTop = Math.max(...topCandidates);
    setTrackerPanelTop((current) => (current === nextTop ? current : nextTop));
  }, [trackerPanelDockToEdge]);

  useLayoutEffect(() => {
    if (
      shellOverlayMode ||
      trackerPanelVisible ||
      !trackerPanelSurfaceAvailable ||
      !trackerPanelEnabled ||
      !trackerPanelOpen
    )
      return;

    let frame = 0;
    let discoveryObserver: MutationObserver | null = null;
    let observedToggle: HTMLElement | null = null;
    const observer = new ResizeObserver(() => scheduleUpdate());
    const observeToggle = () => {
      const root = mainRef.current;
      const toggle =
        root?.querySelector<HTMLElement>(TRACKER_PANEL_TOGGLE_SELECTOR) ??
        document.querySelector<HTMLElement>(TRACKER_PANEL_TOGGLE_SELECTOR);
      if (!toggle) return false;
      if (observedToggle !== toggle) {
        if (observedToggle) observer.unobserve(observedToggle);
        observer.observe(toggle);
        observedToggle = toggle;
      }
      return true;
    };
    function scheduleUpdate() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const foundToggle = observeToggle();
        updateTrackerPanelToggleAnchor();
        if (foundToggle) {
          discoveryObserver?.disconnect();
          discoveryObserver = null;
        }
      });
    }

    scheduleUpdate();
    if (mainRef.current) {
      discoveryObserver = observeAddedElements(mainRef.current, TRACKER_PANEL_TOGGLE_SELECTOR, scheduleUpdate);
    }
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      discoveryObserver?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [
    activeChat?.mode,
    activeChatId,
    botBrowserOpen,
    gameAssetsBrowserOpen,
    centerCompact,
    shellOverlayMode,
    trackerPanelSurfaceAvailable,
    trackerPanelVisible,
    trackerPanelEnabled,
    trackerPanelOpen,
    updateTrackerPanelToggleAnchor,
  ]);

  useLayoutEffect(() => {
    if (shellOverlayMode || !trackerPanelAnchoredForMotion || !trackerPanelSurfaceAvailable) {
      setTrackerPanelTop(TRACKER_PANEL_EDGE_OFFSET);
      return;
    }

    let frame = 0;
    let discoveryObserver: MutationObserver | null = null;
    const observedTargets = new Set<HTMLElement>();
    const observer = new ResizeObserver(() => {
      scheduleUpdate();
    });
    const observeTargets = () => {
      const topBarTargets = Array.from(document.querySelectorAll<HTMLElement>(TOP_BAR_SELECTOR));
      const anchorTargets = Array.from(document.querySelectorAll<HTMLElement>(TRACKER_PANEL_ANCHOR_SELECTOR));
      const targets = [...topBarTargets, ...anchorTargets];
      targets.forEach((target) => {
        if (observedTargets.has(target)) return;
        observer.observe(target);
        observedTargets.add(target);
      });
      return anchorTargets.length > 0;
    };
    function scheduleUpdate() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const foundTargets = observeTargets();
        updateTrackerPanelTop();
        if (foundTargets) {
          discoveryObserver?.disconnect();
          discoveryObserver = null;
        }
      });
    }

    scheduleUpdate();
    if (mainRef.current) {
      discoveryObserver = observeAddedElements(
        mainRef.current,
        `${TOP_BAR_SELECTOR}, ${TRACKER_PANEL_ANCHOR_SELECTOR}`,
        scheduleUpdate,
      );
    }
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      discoveryObserver?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [
    activeChat?.mode,
    activeChatId,
    botBrowserOpen,
    gameAssetsBrowserOpen,
    centerCompact,
    shellOverlayMode,
    trackerPanelAnchoredForMotion,
    trackerPanelDockToEdge,
    trackerPanelSurfaceAvailable,
    updateTrackerPanelTop,
  ]);

  useLayoutEffect(() => {
    if (shellOverlayMode || !trackerPanelSurfaceAvailable || !trackerPanelAnchoredForMotion) {
      setTrackerPanelResolvedWidth(trackerPanelWidth);
      setTrackerPanelWidthMeasured(false);
      return;
    }

    setTrackerPanelWidthMeasured(false);
    let frame = 0;
    let discoveryObserver: MutationObserver | null = null;
    let observedChatColumn: HTMLElement | null = null;
    const observer = new ResizeObserver(() => scheduleUpdate());
    const update = () => {
      const main = mainRef.current;
      const chatColumn = main?.querySelector<HTMLElement>(ROLEPLAY_CHAT_COLUMN_SELECTOR) ?? null;
      const mainRect = main ? readVisibleElementRect(main) : null;
      const chatColumnRect = chatColumn ? readVisibleElementRect(chatColumn) : null;

      if (!mainRect || !chatColumn || !chatColumnRect) {
        setTrackerPanelWidthMeasured(false);
        return false;
      }

      const nextWidth = resolveTrackerPanelDesktopWidth({
        preferredWidth: trackerPanelWidth,
        mainLeft: mainRect.left,
        mainRight: mainRect.right,
        chatColumnLeft: chatColumnRect.left,
        chatColumnRight: chatColumnRect.right,
        side: trackerPanelSide,
        gap: TRACKER_PANEL_CHAT_GAP,
        minWidth: TRACKER_PANEL_MIN_DOCKED_WIDTH,
      });
      setTrackerPanelResolvedWidth((current) => (current === nextWidth ? current : nextWidth));
      setTrackerPanelWidthMeasured(true);

      if (observedChatColumn !== chatColumn) {
        if (observedChatColumn) observer.unobserve(observedChatColumn);
        observer.observe(chatColumn);
        observedChatColumn = chatColumn;
      }
      return true;
    };
    // Watches for a chat column while there is none. A chat switch unmounts the column after the first
    // measure, so a miss re-arms it; otherwise the panel would stay unmeasured and hidden (#7188).
    const discoverChatColumn = () => {
      if (discoveryObserver || !mainRef.current) return;
      discoveryObserver = observeAddedElements(mainRef.current, ROLEPLAY_CHAT_COLUMN_SELECTOR, scheduleUpdate);
    };
    function scheduleUpdate() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const foundChatColumn = update();
        if (foundChatColumn) {
          discoveryObserver?.disconnect();
          discoveryObserver = null;
        } else {
          discoverChatColumn();
        }
      });
    }

    if (mainRef.current) observer.observe(mainRef.current);
    scheduleUpdate();
    discoverChatColumn();
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      discoveryObserver?.disconnect();
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [
    shellOverlayMode,
    trackerPanelAnchoredForMotion,
    trackerPanelSide,
    trackerPanelSurfaceAvailable,
    trackerPanelWidth,
  ]);

  const trackerPanelOverlayClearance =
    !shellOverlayMode && trackerPanelAnchoredForMotion && trackerPanelSurfaceAvailable
      ? trackerPanelResolvedWidth + TRACKER_PANEL_HUD_GAP
      : 0;
  const trackerPanelHudClearance = trackerPanelHideHudWidgets ? trackerPanelOverlayClearance : 0;
  // Room a Roleplay column placed on the panel's side (Chat position) leaves for it. It uses the chosen
  // width, not the width measured beside that column, so the two never resize each other.
  const trackerPanelChatClearance = trackerPanelOverlayClearance > 0 ? trackerPanelWidth + TRACKER_PANEL_CHAT_GAP : 0;
  // Room every Roleplay column leaves on each side for the docked panel's minimum width. A fixed amount,
  // so a column only narrows when the window is too small for both, and the two never resize each other.
  const trackerPanelColumnRoom =
    trackerPanelOverlayClearance > 0 ? TRACKER_PANEL_MIN_DOCKED_WIDTH + TRACKER_PANEL_CHAT_GAP : 0;
  const trackerPanelContentScale = resolveTrackerPanelContentScale(trackerPanelWidth, trackerPanelResolvedWidth);
  const trackerPanelPortal =
    trackerPanelActive &&
    trackerPanelModeAvailable &&
    (trackerPanelDetached || trackerPanelSurfaceAvailable) &&
    createPortal(
      <TrackerWindowProvider host={trackerWindowHost}>
        <div
          data-component={trackerPanelDetached ? "TrackerDataSidebarDetached" : undefined}
          aria-label={trackerPanelDetached ? localizeUi("ui.layout.appshell.trackerDataPanel") : undefined}
          className={
            trackerPanelDetached ? "mari-tracker-panel h-screen w-screen overflow-hidden bg-zinc-950/95" : "contents"
          }
          style={trackerPanelDetached ? trackerPanelBackgroundStyle : undefined}
        >
          <Suspense fallback={<SidePanelFallback />}>
            <TrackerDataSidebar
              detached={trackerPanelDetached}
              fillHeight={trackerPanelDetached || shellOverlayMode}
              queuePersonaPortraitSave={queuePersonaPortraitSave}
              flushPersonaPortraitSave={flushPersonaPortraitSave}
              onToggleDetached={
                trackerPanelDetached
                  ? dockTrackerPanel
                  : shellOverlayMode || !canOpenDetachedWindow()
                    ? undefined
                    : detachTrackerPanel
              }
            />
          </Suspense>
        </div>
      </TrackerWindowProvider>,
      trackerPanelHost,
    );

  const trackerPanelDesktop = (side: "left" | "right") =>
    trackerPanelVisible && trackerPanelWidthMeasured && trackerPanelSide === side ? (
      <motion.aside
        key={`tracker-${side}`}
        initial={{
          x: side === "left" ? -22 : 22,
          y: Math.max(-18, Math.min(10, ((trackerPanelToggleAnchorY ?? trackerPanelTop) - trackerPanelTop) * 0.25)),
          scaleX: 0.86,
          scaleY: 0.12,
          opacity: 0,
        }}
        animate={{
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          opacity: 1,
          transition: { duration: TRACKER_PANEL_DESKTOP_MOTION_MS / 1000, ease: TRACKER_PANEL_DESKTOP_EASE },
        }}
        exit={{
          x: side === "left" ? -14 : 14,
          y: Math.max(-16, Math.min(8, ((trackerPanelToggleAnchorY ?? trackerPanelTop) - trackerPanelTop) * 0.2)),
          scaleX: 0.9,
          scaleY: 0.14,
          opacity: 0,
          transition: {
            duration: TRACKER_PANEL_DESKTOP_EXIT_MS / 1000,
            ease: TRACKER_PANEL_DESKTOP_EXIT_EASE,
            opacity: { duration: 0.08, delay: TRACKER_PANEL_DESKTOP_EXIT_MS / 1000 - 0.08, ease: "linear" },
          },
        }}
        data-component={`TrackerDataSidebarDesktop.${side}`}
        data-tracker-size-profile={trackerPanelSizeProfile}
        aria-label={localizeUi("ui.layout.appshell.trackerDataPanel")}
        className={cn(
          "mari-tracker-panel fixed z-30 hidden overflow-hidden bg-zinc-950/95 shadow-2xl ring-1 ring-[var(--marinara-app-accent-solid)] transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] md:block",
          trackerPanelShowsScene && "backdrop-blur-2xl",
          side === "left" ? "rounded-r-xl" : "rounded-l-xl",
        )}
        style={{
          top: trackerPanelTop,
          maxHeight: `calc(100vh - ${trackerPanelTop + TRACKER_PANEL_EDGE_OFFSET}px)`,
          width: trackerPanelResolvedWidth,
          transformOrigin: `${side === "left" ? "left" : "right"} ${Math.max(
            -56,
            Math.min(56, (trackerPanelToggleAnchorY ?? trackerPanelTop) - trackerPanelTop),
          )}px`,
          ...(side === "left" ? { left: chatUiInsetLeft } : { right: chatUiInsetRight }),
          ...(trackerPanelBackgroundStyle ?? {}),
        }}
      >
        <div
          data-tracker-content-scale={trackerPanelContentScale.toFixed(4)}
          data-tracker-content-constrained={trackerPanelContentScale < 1 ? "true" : undefined}
          className="mari-tracker-panel-scroll max-h-[inherit] overflow-x-hidden overflow-y-auto"
          style={{ "--tracker-panel-font-scale": trackerPanelContentScale } as CSSProperties}
        >
          <TrackerPanelHostSlot host={trackerPanelHost} />
        </div>
      </motion.aside>
    ) : null;

  return (
    <div
      data-component="AppShell"
      data-chat-surface-active={chatSurfaceActive ? "true" : undefined}
      className={cn(
        "mari-app mari-app-background-paint fixed inset-0 flex overflow-hidden",
        showAmbientDecor && "retro-scanlines noise-bg geometric-grid",
      )}
      style={
        floatDockLeft || floatDockRight || fullWidthTopBar
          ? ({
              ...(floatDockLeft || floatDockRight
                ? { "--mari-dock-left": `${floatDockLeft}px`, "--mari-dock-right": `${floatDockRight}px` }
                : {}),
              // The full-width bar is drawn over the shell's top: the shell's row starts below it.
              ...(fullWidthTopBar ? { paddingTop: fullWidthTopBarHeight } : {}),
            } as CSSProperties)
          : undefined
      }
    >
      {showAmbientDecor && (
        <>
          <div className="y2k-star hidden md:block" style={{ top: "10%", left: "5%", animationDelay: "0s" }} />
          <div className="y2k-star-md hidden md:block" style={{ top: "25%", right: "8%", animationDelay: "1.5s" }} />
          <div className="y2k-star-lg hidden md:block" style={{ top: "60%", left: "3%", animationDelay: "3s" }} />
          <div className="y2k-star hidden md:block" style={{ top: "80%", right: "12%", animationDelay: "0.8s" }} />
          <div className="y2k-star-md hidden md:block" style={{ top: "45%", left: "50%", animationDelay: "2.2s" }} />
        </>
      )}

      {mobileNavigationPanel && (
        <div
          className={cn(
            "fixed bottom-0 z-[45] bg-black/50 backdrop-blur-sm",
            MOBILE_SHELL_PANEL_TOP_CLASS,
            MOBILE_SHELL_PANEL_X_CLASS,
          )}
          onClick={() => {
            setSidebarOpen(false);
            closeRightPanel();
          }}
        />
      )}

      <main
        ref={mainRef}
        data-tour="chat-area"
        data-component="CenterContent"
        data-center-compact={centerCompact ? "true" : undefined}
        data-shell-overlay-mode={shellOverlayMode ? "true" : undefined}
        aria-label={localizeUi("ui.layout.appshell.mainContent")}
        className={cn(
          "@container mari-main mari-app-background-paint relative flex min-w-0 flex-1 flex-col overflow-hidden",
          shellOverlayMode && hasDetailView && "z-50",
        )}
      >
        {/* Not drawn (contents) unless the bar is full width; always here, so the bar never remounts. */}
        <div
          ref={fullWidthTopBarRef}
          data-full-width-top-bar={fullWidthTopBar ? "" : undefined}
          className={fullWidthTopBar ? "fixed inset-x-0 top-0 z-20" : "contents"}
        >
          <TopBar mobileTopbarNavigation={shellOverlayMode} />
        </div>
        <div className="mari-app-background-paint relative flex flex-1 flex-col overflow-hidden">
          {/* Browser — kept mounted once opened so state persists across close/reopen */}
          <MountOnceWhenOpened open={botBrowserOpen} overlay>
            <BotBrowserView />
          </MountOnceWhenOpened>
          {/* Game Assets Browser — kept mounted once opened so state persists across close/reopen */}
          <MountOnceWhenOpened open={gameAssetsBrowserOpen} overlay>
            <GameAssetsBrowserView />
          </MountOnceWhenOpened>
          {/* Overlay mode keeps the chat mounted under panels and editors; globals.css hides its windows then. */}
          <div
            data-chat-covered={chatSurfaceActive ? undefined : "true"}
            className={cn(
              "mari-app-background-paint flex flex-1 flex-col overflow-hidden",
              (botBrowserOpen || gameAssetsBrowserOpen || (!shellOverlayMode && detailCoversChat)) && "hidden",
            )}
            style={
              {
                "--tracker-panel-hud-clear-left": `${trackerPanelSide === "left" ? trackerPanelHudClearance : 0}px`,
                "--tracker-panel-hud-clear-right": `${trackerPanelSide === "right" ? trackerPanelHudClearance : 0}px`,
                "--tracker-panel-overlay-clearance": `${trackerPanelOverlayClearance}px`,
                "--tracker-panel-chat-clearance": `${trackerPanelChatClearance}px`,
                "--tracker-panel-column-room": `${trackerPanelColumnRoom}px`,
              } as CSSProperties
            }
          >
            <Suspense
              fallback={
                activeChatId ? (
                  <MainPaneFallback />
                ) : (
                  <div
                    className="flex flex-1 flex-col bg-[var(--marinara-home-page-wash)]"
                    data-component="Home.Loading"
                  >
                    <MainPaneFallback />
                  </div>
                )
              }
            >
              {(shellOverlayMode || !detailCoversChat) && (
                <ChatArea
                  chatWindowIntroAllowed={
                    chatWindowIntroAllowed &&
                    !chatWindowIntroNavigationBlocked &&
                    (!shellOverlayMode || (!mobileNavigationPanel && !trackerPanelVisible))
                  }
                  onChatWindowIntroOpenChange={onChatWindowIntroOpenChange}
                />
              )}
            </Suspense>
          </div>
          {/* Keep the detail host at one React tree position across the mobile breakpoint.
              Moving an editor between separate desktop/mobile branches remounts it and
              discards component-local unsaved form state. */}
          <AnimatePresence mode="wait">
            {detailView && (
              <motion.aside
                key="detail-editor"
                // A fade, not a slide: the sheet sits between the camera strips, and any sideways travel crosses one.
                initial={shellOverlayMode ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                exit={shellOverlayMode ? { opacity: 0 } : undefined}
                transition={{ type: "spring", damping: 30, stiffness: 360 }}
                data-component={shellOverlayMode ? "MobileDetailSheet" : "DetailEditor"}
                aria-label={localizeUi("ui.layout.appshell.detailEditor")}
                tabIndex={-1}
                className={cn(
                  // Floating, it takes no room beside the chat: its window is fixed over it.
                  editorFloating
                    ? "contents"
                    : "mari-detail-editor-surface mari-app-background-paint flex min-h-0 flex-1 flex-col overflow-hidden",
                  shellOverlayMode &&
                    cn(
                      "mari-mobile-detail-sheet !fixed bottom-0 z-50 bg-[var(--background)]/95 shadow-2xl backdrop-blur-xl",
                      MOBILE_SHELL_PANEL_TOP_CLASS,
                      MOBILE_SHELL_PANEL_X_CLASS,
                      MOBILE_SHELL_PANEL_BOTTOM_PADDING_CLASS,
                    ),
                )}
              >
                {floatableEditorOpen ? (
                  <EditorFloatHost floating={editorFloating} canFloat={!shellOverlayMode}>
                    <Suspense fallback={<MainPaneFallback />}>{detailView}</Suspense>
                  </EditorFloatHost>
                ) : (
                  <Suspense fallback={<MainPaneFallback />}>{detailView}</Suspense>
                )}
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
        {/* Floating avatar notification bubbles (right edge) */}
        <Suspense fallback={null}>
          <ChatNotificationBubbles />
        </Suspense>
      </main>

      <AnimatePresence initial={false} mode="wait">
        {!shellOverlayMode && trackerPanelSurfaceAvailable && trackerPanelDesktop(trackerPanelSide)}
      </AnimatePresence>

      {trackerPanelWindowTarget && trackerPanelActive && trackerPanelModeAvailable && (
        <DetachedWindow
          host={trackerPanelHost}
          target={trackerPanelWindowTarget}
          onClosed={handleTrackerPanelWindowClosed}
        />
      )}

      {trackerPanelPortal}

      {trackerPanelVisible && shellOverlayMode && (
        <div
          className={cn(
            "fixed bottom-0 z-[45] bg-black/50 backdrop-blur-sm",
            MOBILE_SHELL_PANEL_TOP_CLASS,
            MOBILE_SHELL_PANEL_X_CLASS,
          )}
          onClick={closeTrackerPanel}
        />
      )}

      {shellOverlayMode && (
        <AnimatePresence mode="wait">
          {trackerPanelVisible && (
            <motion.aside
              ref={overlayTrackerPanelRef}
              tabIndex={-1}
              key="mobile-tracker"
              // A whole screen, not the sheet's width: an inset sheet would leave a slice in the camera strip.
              initial={{ x: trackerPanelSide === "left" ? "-100vw" : "100vw" }}
              animate={{ x: 0 }}
              exit={{ x: trackerPanelSide === "left" ? "-100vw" : "100vw" }}
              transition={{ type: "spring", damping: 28, stiffness: 350 }}
              data-component="TrackerDataSidebarMobile"
              aria-label={localizeUi("ui.layout.appshell.trackerDataPanel")}
              className={cn(
                // contain: layout keeps the sheet the frame for fixed content in it, as its blur does when it has one.
                "mari-tracker-panel !fixed bottom-0 z-50 max-w-none overflow-hidden bg-zinc-950/95 shadow-2xl outline-none ring-1 ring-[var(--marinara-app-accent-solid)] [contain:layout]",
                trackerPanelShowsScene && "backdrop-blur-xl",
                MOBILE_SHELL_PANEL_TOP_CLASS,
                MOBILE_SHELL_PANEL_BOTTOM_PADDING_CLASS,
                MOBILE_SHELL_PANEL_X_CLASS,
              )}
              style={trackerPanelBackgroundStyle}
            >
              <TrackerPanelHostSlot host={trackerPanelHost} />
            </motion.aside>
          )}
        </AnimatePresence>
      )}

      {shellOverlayMode && <ChatResourceMobileDropDock />}

      {/* Chats and the panels share one sidebar: a sheet from the right on a phone or tablet, docked on desktop. */}
      {shellOverlayMode ? (
        <AnimatePresence mode="wait">
          {mobileNavigationPanel && (
            <motion.aside
              key="mobile-navigation"
              initial={{ x: "100vw" }}
              animate={{ x: 0 }}
              exit={{ x: "100vw" }}
              transition={{ type: "spring", damping: 28, stiffness: 350 }}
              data-tour={mobileNavigationPanel === "chats" ? "sidebar" : undefined}
              data-component={mobileNavigationPanel === "chats" ? "ChatSidebarPanel" : "RightPanelMobile"}
              aria-label={localizeUi(
                mobileNavigationPanel === "chats"
                  ? "ui.layout.appshell.chatList"
                  : "ui.layout.appshell.settingsAndToolsPanel",
              )}
              className={cn(
                // contain: layout makes the sheet the frame for its fixed selection bar on every engine; its blur
                // already does that except on iOS, where the blur is switched off for this sheet.
                "!fixed bottom-0 z-50 overflow-hidden shadow-2xl backdrop-blur-xl [contain:layout]",
                MOBILE_SHELL_PANEL_TOP_CLASS,
                MOBILE_SHELL_PANEL_X_CLASS,
                MOBILE_SHELL_PANEL_BOTTOM_PADDING_CLASS,
                mobileNavigationPanel === "chats"
                  ? "mari-sidebar bg-[var(--background)]/95"
                  : "mari-right-panel bg-[var(--background)]/80",
              )}
              style={
                {
                  "--mari-right-panel-width": `calc(100vw - ${MOBILE_SHELL_INSET_LEFT} - ${MOBILE_SHELL_INSET_RIGHT})`,
                } as CSSProperties
              }
            >
              {mobileNavigationPanel === "chats" ? (
                <PanelSlot id="chats" layout="narrow" />
              ) : (
                <Suspense fallback={<SidePanelFallback />}>
                  <RightPanel />
                </Suspense>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      ) : (
        // The one desktop sidebar: Chats or a panel, swapped in place. It keeps its place in the tree and moves to
        // the left with CSS order, so changing sides never remounts a panel and loses what it holds.
        <aside
          data-component="SidebarSlot"
          data-sidebar-side={sidebarOnLeft ? "left" : "right"}
          data-tour={desktopSidebarPanel === "chats" ? "sidebar" : undefined}
          aria-label={localizeUi(
            desktopSidebarPanel === "chats"
              ? "ui.layout.appshell.chatList"
              : "ui.layout.appshell.settingsAndToolsPanel",
          )}
          aria-hidden={!desktopSidebarOpen}
          inert={!desktopSidebarOpen}
          // Closed because its panel left for a window (a tear-off or Float): it waits for the window to grow out of
          // it before it closes (CSS), so the two don't reflow the app in the same frames.
          data-left-for-window={
            !desktopSidebarOpen && (desktopSidebarPanel === "chats" ? chatsFloating : rightPanelFloating)
              ? "true"
              : undefined
          }
          className={cn(
            "mari-shell-panel-slot relative flex-shrink-0 overflow-hidden",
            sidebarDragWidth != null && "!transition-none",
            !desktopSidebarOpen && "pointer-events-none",
          )}
          style={
            {
              order: sidebarOnLeft ? -1 : undefined,
              width: desktopSidebarOpen ? liveSidebarWidth : 0,
              "--mari-right-panel-width": `${liveSidebarWidth}px`,
            } as CSSProperties
          }
        >
          <div
            data-component="SidebarSlotPanel"
            className={cn(
              "mari-shell-panel-motion mari-shell-panel-edge absolute inset-y-0 overflow-hidden",
              sidebarOnLeft
                ? cn(
                    "mari-shell-panel-edge--right left-0",
                    desktopSidebarOpen ? "mari-shell-panel-enter-left" : "mari-shell-panel-exit-left",
                  )
                : cn(
                    "mari-shell-panel-edge--left right-0",
                    desktopSidebarOpen ? "mari-shell-panel-enter-right" : "mari-shell-panel-exit-right",
                  ),
            )}
            style={{ width: liveSidebarWidth }}
          >
            {/* Chats' one instance (PanelHome, #10065) sits here and keeps running behind a panel. */}
            <div
              data-component="ChatSidebarPanel"
              aria-hidden={desktopSidebarPanel !== "chats"}
              inert={desktopSidebarPanel !== "chats"}
              className={cn(
                "mari-sidebar absolute inset-0 overflow-hidden bg-[var(--background)]/95",
                desktopSidebarPanel !== "chats" && "pointer-events-none invisible",
              )}
            >
              {!chatsFloating && <PanelSlot id="chats" layout="narrow" />}
            </div>
            {(rightPanelOpen || rightPanelEverOpened) && (
              <div
                data-component="RightPanelDesktop"
                aria-hidden={desktopSidebarPanel !== "right"}
                inert={desktopSidebarPanel !== "right"}
                className={cn(
                  "mari-right-panel absolute inset-0 overflow-hidden bg-[var(--background)]/95",
                  desktopSidebarPanel !== "right" && "pointer-events-none invisible",
                )}
              >
                <Suspense fallback={<SidePanelFallback />}>
                  <RightPanel />
                </Suspense>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Stay mounted and hide: adding a sibling to the shell row restyles the whole chat column. */}
      {!shellOverlayMode && (
        <div
          role="separator"
          hidden={!desktopSidebarOpen}
          aria-orientation="vertical"
          aria-label={localizeUi("ui.layout.appshell.resizeSidebar")}
          aria-valuemin={SHARED_SIDEBAR_WIDTH_MIN}
          aria-valuemax={SHARED_SIDEBAR_WIDTH_MAX}
          aria-valuenow={Math.round(liveSidebarWidth)}
          tabIndex={0}
          onMouseDown={startSidebarResize}
          onKeyDown={adjustSidebarWidth}
          className="absolute inset-y-0 z-40 hidden w-1 cursor-col-resize bg-transparent transition-colors hover:bg-[var(--primary)]/30 focus-visible:bg-[var(--primary)]/40 focus-visible:outline-none md:block"
          style={{
            ...(fullWidthTopBar ? { top: fullWidthTopBarHeight } : {}),
            ...(sidebarOnLeft
              ? { left: floatDockSameSide + (desktopSidebarOpen ? liveSidebarWidth : 0) }
              : { right: floatDockSameSide + (desktopSidebarOpen ? Math.max(0, liveSidebarWidth - 4) : 0) }),
          }}
        />
      )}

      {spatialMapDetailChatId ? (
        <CapabilityElement
          packageId="hierarchical-maps"
          view="workspace"
          capabilityProps={{
            chatId: spatialMapDetailChatId,
            chatName: activeChat?.id === spatialMapDetailChatId ? activeChat.name : null,
            chatMode: activeChat?.id === spatialMapDetailChatId ? activeChat.mode : null,
            debugMode,
            pendingDraftReview: pendingSpatialMapDraftReview,
            confirmAction: showConfirmDialog,
            onClearPendingDraftReview: clearPendingSpatialMapDraftReview,
            onDirtyChange: setEditorDirty,
            onOpenLorebook: openSpatialLorebook,
            onLorebooksChanged: refreshLorebooks,
            onClose: closeSpatialMapDetail,
          }}
        />
      ) : null}

      {/* The Starred model window opens over the page the user is on. */}
      {connectionDetailId && (
        <Suspense fallback={null}>
          <ConnectionEditor />
        </Suspense>
      )}
      {/* First-time onboarding tutorial */}
      {!hasCompletedOnboarding && (
        <Suspense fallback={null}>
          <OnboardingTutorial />
        </Suspense>
      )}
      {introductionOpen && (
        <Suspense fallback={null}>
          <AiIntroduction />
        </Suspense>
      )}
      {/* Room for each floating window docked at a side (#9818, #10004); the window is drawn over it (Prof. Mari by
          the omnibar). Outside the sidebar, outermost first (FLOAT_DOCK_ORDER), so where a dock sits never depends
          on the sidebar. The window's own drag resizes its room by hand (floatDockSpace). Its width is a variable,
          so a new room can start at 0 and slide open (#10080). */}
      {dockSpaces.map(({ id, width, order }) => (
        <div
          key={id}
          aria-hidden="true"
          data-component="FloatDockSpace"
          data-dock-id={id}
          data-dock-instant={id === MARI_DOCK_ID ? "true" : undefined}
          className="mari-dock-space shrink-0"
          style={{ "--mari-dock-space-width": `${width}px`, order } as CSSProperties}
        />
      ))}
      <PanelFloatHosts />
      <LibraryFullscreen />
      <PanelHomes />
      <GlobalOmnibar />
      <div data-component="MobileMusicWidgetLayer" className="contents">
        {isMobile && musicDjInstalled ? (
          <>
            <SpotifyMobileWidget />
            <YouTubeMobileWidget />
            <LocalMusicMobileWidget />
          </>
        ) : null}
        <PackageMusicMobileWidget />
      </div>
    </div>
  );
}
