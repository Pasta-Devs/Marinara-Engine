import { announce } from "../../lib/live-announcer";
import { useScrollEdgeFade } from "../../hooks/use-scroll-edge-fade";
import { WindowTitle } from "../../lib/theme-slots";
import { isTouchDevice } from "../../lib/touch-device";
import { PHONE_BRANCH, PHONE_CHANNEL, RUNS_ON_PHONE } from "../../lib/build-flags";
import { canReportProblem } from "../../lib/problem-report";
import {
  Children,
  isValidElement,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  GraduationCap,
  Pencil,
  Heart,
  LibraryBig,
  MessageCircle,
  NotebookPen,
  PackagePlus,
  Plug,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import {
  APP_VERSION,
  isInstalledCapabilityReady,
  normalizeAvatarCrop,
  type AchievementEvent,
  type HomeCustomWidget,
  type SceneFullPlan,
} from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { useCoveredSurfaceFlag } from "../../hooks/use-covered-surface-flag";
import { useOffscreenFlag } from "../../hooks/use-offscreen-flag";
import { useAgentConfigs } from "../../hooks/use-agents";
import { useMatchMedia } from "../../hooks/use-match-media";
import { useDismiss } from "../../hooks/use-dismiss";
import { useSeasonalTheme } from "../../hooks/use-seasonal-theme";
import { useMariAppearancePack } from "../../hooks/use-mari-appearance-pack";
import { MARI_ASSET_TIER, mariImgLoading } from "../../lib/mari-work-animations";
import { MariHold } from "./mari/MariHold";
import { useConnections } from "../../hooks/use-connections";
import { openAddConnection } from "../../lib/add-connection";
import { isChatProvider } from "@marinara-engine/shared";
import { useAllCharacterCatalog } from "../../hooks/use-characters";
import {
  selectHomeBrowserPackages,
  useCapabilityCatalog,
  useInstalledCapabilityPackages,
} from "../../hooks/use-capability-packages";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import { useUpdateChannel } from "../../hooks/use-update-channel";
import { useDesktopChannel } from "../../hooks/use-desktop-channel";
import { achievementKeys, trackAchievementEvent } from "../../hooks/use-achievements";
import { api } from "../../lib/api-client";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import {
  resolveCapabilityCatalogEntryDisplay,
  resolveCapabilityPackageDisplay,
} from "../../lib/capability-package-localization";
import { BrowserPackageTabIcon } from "./BrowserPackageTabIcon";
import { isApplePlatform } from "../../lib/command-center";
import { buttonShortcut, formatShortcutKey } from "../../lib/keyboard-shortcuts";
import { executeStateNavigation } from "../../lib/state-navigation";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { MarinaraWordmark } from "../ui/MarinaraWordmark";
import { useMobileShellMediaQuery, useUIStore } from "../../stores/ui.store";
import { startSceneWithPromptPreferences } from "../../lib/scene-generation";
import { useChatStore } from "../../stores/chat.store";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";
import { Select } from "../ui/Select";
import { Input, Textarea } from "../ui/Input";
import { ToggleSetting } from "../panels/settings/SettingControls";
import { HomeAchievements } from "./HomeAchievements";
import { ChatModeIcon } from "./ChatModeIcon";
import { HomeClockCalendar } from "./HomeClockCalendar";
import { HomeFaq } from "./HomeFaq";
import { HomeNewChatLauncher } from "./HomeNewChatLauncher";
import { isOverhaulLook, useOverhaulLook, useOverhaulStore } from "../../stores/overhaul.store";
import { RecentChats } from "./RecentChats";
import { useHomeWidgetCatalog } from "./use-home-widget-catalog";
import {
  customHomeWidgetId,
  HOME_WIDGET_IDS,
  isHomeWidgetId,
  readHomeWidgetVisibility,
  useHomeWidgetsStore,
  HOME_WIDGET_MANAGER_LABEL_KEYS,
  type AgentHomeWidget,
  type BuiltInHomeWidgetId,
  type HomeWidgetId,
} from "../../stores/home-widgets.store";
import { HomeCharacterLibrary } from "./HomeCharacterLibrary";
import { HomeIntroductionReminder } from "./HomeIntroductionReminder";
import { startIntroduction } from "../../lib/ai-introduction";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { ThingsToTryList, ThingsToTrySeeAll, ThingsToTryWidget } from "./HomeThingsToTry";
import { fitHomeModesRow } from "./home-modes-fit";
import { useMainAreaLevel } from "../overhaul/ultrawide/main-area-level";
import { UwShowPanel, useUwPanelHidden } from "../overhaul/ultrawide/UwPanel";
import { HOME_CONTINUE_PAGE_KEY } from "../overhaul/ultrawide/settings-home-layout";
import { homeBrowserKeys } from "../../lib/query-keys";
import { readStoredJson, readStoredText, writeStoredJson, writeStoredText } from "../../lib/stored-settings";

const HOME_BROWSER_PANEL_ID = "marinara-home-browser-panel";
// Ultrawide only: loaded the first time a wide main area shows it, so phones and tablets never fetch it.
const HomeContinuePanel = lazy(() =>
  import("../overhaul/ultrawide/HomeContinuePanel").then((m) => ({ default: m.HomeContinuePanel })),
);
// Outside homeBrowserTabId's `marinara-home-tab-` namespace, so no package id can produce them.
const HOME_BROWSER_TAB_MENU_ID = "marinara-home-browser-tab-menu";
const HOME_BROWSER_TAB_MENU_ACTIVITY_ID = "marinara-home-browser-tab-menu-activity";

function homeBrowserTabId(tabId: string) {
  return `marinara-home-tab-${tabId.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}
const HOME_CARD_ART_CLASS = "-right-5 -top-5 h-36 w-44 object-contain object-right-top opacity-30 sm:h-40 sm:w-48";
const NOODLE_REFRESH_SEEN_STORAGE_KEY = "marinara:home:noodle-refresh-seen:v1";
const HOME_WIDGET_ORDER_STORAGE_KEY = "marinara:home:widget-order:v1";
const HOME_WIDGET_LAYOUT_STORAGE_KEY = "marinara:home:widget-layout:v2";
const HOME_CUSTOM_WIDGET_KNOWN_STORAGE_KEY = "marinara:home:custom-widget-known:v1";

function CustomAgentHomeWidget({
  agentId,
  widgetId,
  label,
  ownerName,
  accent,
  description,
  active,
  onOpenAgent,
}: {
  agentId: string;
  widgetId: string;
  label: string;
  ownerName: string;
  accent?: AgentHomeWidget["accent"];
  description: string;
  active: boolean;
  onOpenAgent: () => void;
}) {
  const { t } = useTranslation();
  const state = useQuery({
    queryKey: homeBrowserKeys.agentWidget(agentId, widgetId),
    queryFn: () =>
      api.get<{ text: string; updatedAt: string | null }>(
        `/agents/${encodeURIComponent(agentId)}/home-widgets/${encodeURIComponent(widgetId)}/state`,
      ),
    enabled: active,
    refetchInterval: active ? 30_000 : false,
    refetchOnWindowFocus: true,
  });
  const updatedAt = state.data?.updatedAt ? Date.parse(state.data.updatedAt) : NaN;
  const stale = Number.isFinite(updatedAt) && Date.now() - updatedAt > 24 * 60 * 60_000;
  return (
    <FeedModule
      eyebrow={ownerName}
      title={label}
      accent={
        accent
          ? (HOME_MODULE_ACCENTS[accent as keyof typeof HOME_MODULE_ACCENTS] ?? HOME_MODULE_ACCENTS.cyan)
          : undefined
      }
      className="h-full"
    >
      <div className="flex h-full min-h-0 flex-col gap-2 text-sm">
        <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
          {state.isPending
            ? t("home.widgets.agentLoading")
            : state.isError
              ? t("home.widgets.agentUnavailable")
              : state.data?.text || (
                  <>
                    <p>{t("home.widgets.agentEmpty")}</p>
                    {description && <p className="mt-1 text-xs text-[var(--muted-foreground)]">{description}</p>}
                  </>
                )}
        </div>
        <div className="flex items-center justify-between gap-2">
          {stale && <span className="text-xs text-[var(--muted-foreground)]">{t("home.widgets.agentStale")}</span>}
          <button
            type="button"
            onClick={onOpenAgent}
            className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs"
          >
            {t("home.widgets.openAgent")}
          </button>
          <button
            type="button"
            onClick={() => state.refetch()}
            aria-label={t("home.widgets.refreshAgent")}
            className="rounded-lg border border-[var(--border)] p-1"
          >
            <RefreshCw size="0.875rem" />
          </button>
        </div>
      </div>
    </FeedModule>
  );
}

function readSeenNoodleRefreshMarker(): string | null {
  return readStoredText(NOODLE_REFRESH_SEEN_STORAGE_KEY);
}

/** Where storage is unavailable, the badge still clears for the current mount. */
function rememberSeenNoodleRefreshMarker(marker: string) {
  writeStoredText(NOODLE_REFRESH_SEEN_STORAGE_KEY, marker);
}

const DEFAULT_HOME_WIDGET_ORDER = [
  "recent",
  "character-library",
  "professor",
  "learn",
  "whats-new",
  "community",
  "discovery",
  "character",
  "clock",
  "achievements",
] as const satisfies readonly BuiltInHomeWidgetId[];
type HomeGridColumns = 1 | 2 | 3 | 4;
type HomeWidgetSlot = HomeWidgetId | null;
type HomeWidgetLayouts = Record<HomeGridColumns, HomeWidgetSlot[]>;
const HOME_WIDGET_MIN_ROW_HEIGHT = 208;
const HOME_WIDGET_MAX_ROW_HEIGHT = 640;
/** Home's page area at least this tall (ultrawide 3440x1440, a 1440p monitor): rows are sized for the shown widgets. */
const HOME_TALL_PAGE_MIN_HEIGHT = 1200;
const ENGINE_RELEASE_URL = `https://github.com/Pasta-Devs/Marinara-Engine/releases/tag/v${encodeURIComponent(APP_VERSION)}`;
const HOME_MODULE_ACCENTS = {
  cyan: "var(--mari-mode-conversation)",
  orange: "var(--mari-mode-roleplay)",
  // Explicit custom-widget palette choice; built-in interface accents follow the theme.
  pink: "var(--mari-home-pink)",
  accent: "var(--marinara-chat-chrome-accent)",
  violet: "var(--mari-home-violet)",
} as const;

// The folded tab menu's dots and rows wear the three chat-mode colors in turn.
const HOME_TAB_MENU_TONES = [
  HOME_CHAT_MODE_ACCENTS.conversation,
  HOME_CHAT_MODE_ACCENTS.roleplay,
  HOME_CHAT_MODE_ACCENTS.game,
] as const;

const HOME_CUSTOM_WIDGET_ICONS = {
  sparkles: Sparkles,
  note: NotebookPen,
  heart: Heart,
  star: Star,
  book: BookOpen,
  compass: Compass,
} as const;

const HOME_STARS = Array.from({ length: 42 }, (_, index) => ({
  x: (index * 37 + 7) % 100,
  y: (index * 53 + 11) % 100,
  size: 1 + ((index * 13) % 4),
  delay: -((index * 0.71) % 8),
  duration: 4.8 + ((index * 0.43) % 5),
  color: [HOME_MODULE_ACCENTS.cyan, HOME_MODULE_ACCENTS.orange, HOME_MODULE_ACCENTS.accent, "var(--mari-home-star-4)"][
    index % 4
  ],
}));

type HomeBrowserHubProps = {
  pageActive: boolean;
  onOpenCredits: () => void;
};

function readHomeWidgetOrder(): HomeWidgetId[] {
  const parsed = readStoredJson(HOME_WIDGET_ORDER_STORAGE_KEY);
  if (!Array.isArray(parsed)) return [...DEFAULT_HOME_WIDGET_ORDER];
  const valid = parsed.filter(
    (value, index): value is HomeWidgetId => isHomeWidgetId(value) && parsed.indexOf(value) === index,
  );
  return valid.length > 0 ? valid : [...DEFAULT_HOME_WIDGET_ORDER];
}

function homeWidgetSpotCount(
  columns: HomeGridColumns,
  visibleWidgets: readonly HomeWidgetId[],
  largeWidgetIds: ReadonlySet<HomeWidgetId> = new Set(),
) {
  return visibleWidgets.reduce(
    (total, id) =>
      total + (id === "recent" || id === "character-library" || largeWidgetIds.has(id) ? (columns === 1 ? 2 : 4) : 1),
    0,
  );
}

function homeEmptySlotCount(
  columns: HomeGridColumns,
  visibleWidgets: readonly HomeWidgetId[],
  largeWidgetIds?: ReadonlySet<HomeWidgetId>,
) {
  const spotCount = homeWidgetSpotCount(columns, visibleWidgets, largeWidgetIds);
  return spotCount === 0 ? 0 : (columns - (spotCount % columns)) % columns;
}

function normalizeHomeWidgetSlots(
  value: unknown,
  columns: HomeGridColumns,
  fallbackOrder: readonly HomeWidgetId[],
  visibleWidgets: readonly HomeWidgetId[],
  largeWidgetIds?: ReadonlySet<HomeWidgetId>,
): HomeWidgetSlot[] {
  const supplied = Array.isArray(value) ? value : [];
  const visible = new Set(visibleWidgets);
  const seen = new Set<HomeWidgetId>();
  const slots: HomeWidgetSlot[] = [];

  for (const item of supplied) {
    if (item === null) {
      slots.push(null);
      continue;
    }
    if (!isHomeWidgetId(item) || !visible.has(item as HomeWidgetId) || seen.has(item as HomeWidgetId)) continue;
    seen.add(item as HomeWidgetId);
    slots.push(item as HomeWidgetId);
  }

  for (const id of [...fallbackOrder, ...DEFAULT_HOME_WIDGET_ORDER, ...visibleWidgets] as HomeWidgetId[]) {
    if (!visible.has(id)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    slots.push(id);
  }

  const emptyCount = homeEmptySlotCount(columns, visibleWidgets, largeWidgetIds);
  let keptEmpty = 0;
  const normalized = slots.filter((item) => {
    if (item !== null) return true;
    if (keptEmpty >= emptyCount) return false;
    keptEmpty += 1;
    return true;
  });
  while (keptEmpty < emptyCount) {
    normalized.push(null);
    keptEmpty += 1;
  }
  return normalized;
}

function widgetOrderFromSlots(slots: readonly HomeWidgetSlot[]) {
  return slots.filter((slot): slot is HomeWidgetId => slot !== null);
}

type HomeWidgetPlacement = { column: number; row: number; columnSpan: number; rowSpan: number };

function homeWidgetSpan(id: HomeWidgetId, columns: HomeGridColumns, largeWidgetIds: ReadonlySet<HomeWidgetId>) {
  const large = id === "recent" || id === "character-library" || largeWidgetIds.has(id);
  return { columnSpan: large && columns > 1 ? 2 : 1, rowSpan: large ? 2 : 1 };
}

/** Where each slot lands on the coarse grid (the grid you drag on), the way CSS dense auto-flow would place it.
 *  Home then packs each column upward (packHomeFeed), so the coarse grid only decides columns and reading order. */
function placeHomeWidgetSlots(
  slots: readonly HomeWidgetSlot[],
  columns: HomeGridColumns,
  largeWidgetIds: ReadonlySet<HomeWidgetId>,
): HomeWidgetPlacement[] {
  const taken: boolean[][] = [];
  const free = (row: number, column: number, rowSpan: number, columnSpan: number) => {
    for (let r = row; r < row + rowSpan; r += 1)
      for (let c = column; c < column + columnSpan; c += 1) if (taken[r]?.[c]) return false;
    return true;
  };
  return slots.map((slot) => {
    const { columnSpan, rowSpan } =
      slot === null ? { columnSpan: 1, rowSpan: 1 } : homeWidgetSpan(slot, columns, largeWidgetIds);
    for (let row = 0; ; row += 1) {
      for (let column = 0; column + columnSpan <= columns; column += 1) {
        if (!free(row, column, rowSpan, columnSpan)) continue;
        for (let r = row; r < row + rowSpan; r += 1) {
          taken[r] ??= [];
          for (let c = column; c < column + columnSpan; c += 1) taken[r]![c] = true;
        }
        return { column, row, columnSpan, rowSpan };
      }
    }
  });
}

/** Masonry packing: every widget keeps its column(s) and its order within them, but starts right under the
 *  widget above it instead of waiting for the tallest widget of the row, so a taller theme font or a short
 *  card never leaves a hole. Heights come from the widgets themselves (at least their standard size), read
 *  when a ResizeObserver reports them. Cards whose bottoms end within a few pixels of each other are
 *  stretched to one line, so the packed edges stay tidy instead of ragged. */
const HOME_FEED_ALIGN_SLACK = 40;
/** What the last packs of a feed measured and applied, so a pack can tell a real change from its own echo. */
type HomeFeedPackMemory = {
  width: number;
  measured: WeakMap<HTMLElement, { natural: number; fills: boolean; stretchedTo: string }>;
  recent: { layout: string; at: number }[];
};
const homeFeedPackMemory = new WeakMap<HTMLElement, HomeFeedPackMemory>();
/** A layout that comes back within this long, with nothing moved or added, is a ping-pong, not a change. */
const HOME_FEED_ECHO_WINDOW_MS = 1000;
/** cause "resize": a ResizeObserver report (which the pack itself can trigger). "layout": slots moved, widgets were
 *  added or removed, or a reflow animation needs the end state; those always pack. */
function packHomeFeed(feed: HTMLElement | null, cause: "resize" | "layout" = "layout") {
  if (!feed) return;
  const columns = Math.max(1, Number(feed.dataset.homeGridColumns) || 1);
  const rowGap = Number.parseFloat(getComputedStyle(feed).rowGap) || 0;
  let memory = homeFeedPackMemory.get(feed);
  if (!memory) {
    memory = { width: -1, measured: new WeakMap(), recent: [] };
    homeFeedPackMemory.set(feed, memory);
  }
  const width = feed.clientWidth;
  if (cause === "layout" || width !== memory.width) memory.recent = [];
  memory.width = width;
  const items = Array.from(feed.children)
    .filter((child): child is HTMLElement => child instanceof HTMLElement && child.dataset.homePlaceRow !== undefined)
    .map((element) => ({
      element,
      row: Number(element.dataset.homePlaceRow),
      column: Number(element.dataset.homePlaceColumn),
      span: Math.max(1, Number(element.dataset.homePlaceSpan) || 1),
      stretchedTo: element.style.minHeight,
      natural: 0,
      fills: true,
      height: 0,
      top: 0,
    }))
    .sort((a, b) => a.row - b.row || a.column - b.column);
  // Measure without the stretch from the last pack (only costs a layout when something was stretched).
  for (const item of items) if (item.stretchedTo) item.element.style.minHeight = "";
  // What each widget really needs, with every card sized by its content instead of filling its box (see
  // .mari-home-feed-grid[data-home-measuring] in globals.css). A card that fills its box with height: 100% can
  // keep a stretch it no longer has: Vivaldi still laid What's new and Around the table out at their stretched
  // height after the stretch came off, each pack stretched them again from there, and they grew to several
  // screens tall (Nov 19). Content-sized, nothing is left to remember the stretch.
  feed.setAttribute("data-home-measuring", "");
  const needs = items.map((item) => item.element.offsetHeight);
  feed.removeAttribute("data-home-measuring");
  items.forEach((item, index) => {
    const visible = homeWidgetVisibleHeight(item.element);
    item.fills = visible >= item.element.offsetHeight - 1;
    // A theme can end a card above its box (visible is smaller); otherwise the widget is never taller than it needs.
    item.natural = Math.min(visible, needs[index] ?? visible);
  });
  for (const item of items) {
    // Some Chromium builds (Vivaldi's, at least) still report a card whose content fills its height (Learn the
    // engine, What's new) at its stretched size right after the stretch is taken off. Packing that stale height
    // un-stretches the card, the next report shows it short again, it is stretched again: the card shook every
    // frame. A widget that measures exactly the size this pack stretched it to keeps the size it had unstretched.
    // If it really grew to that size the stretch would be the same, so the layout comes out the same either way.
    const previous = memory.measured.get(item.element);
    if (
      previous &&
      item.stretchedTo &&
      Math.abs(Number.parseFloat(previous.stretchedTo) - Number.parseFloat(item.stretchedTo)) < 0.5 &&
      Math.abs(item.natural - Number.parseFloat(item.stretchedTo)) <= 1 &&
      item.natural > previous.natural + 1
    ) {
      item.natural = previous.natural;
      item.fills = previous.fills;
    }
    item.height = item.natural;
  }
  const place = () => {
    const bottoms = new Array<number>(columns).fill(0);
    for (const item of items) {
      if (item.height === 0) continue;
      const covered = bottoms.slice(item.column, item.column + item.span);
      item.top = covered.length ? Math.max(...covered) : 0;
      for (let c = item.column; c < Math.min(columns, item.column + item.span); c += 1)
        bottoms[c] = item.top + item.height + rowGap;
    }
    return Math.max(0, ...bottoms);
  };
  let tallest = place();
  for (let pass = 0; pass < 3; pass += 1) {
    const shown = items
      .filter((item) => item.height > 0 && item.fills)
      .sort((a, b) => b.top + b.height - (a.top + a.height));
    let changed = false;
    let lineBottom = Number.POSITIVE_INFINITY;
    for (const item of shown) {
      const bottom = item.top + item.height;
      // A stretch never adds more than the slack to what the card needs, over all the passes together.
      if (lineBottom - bottom > HOME_FEED_ALIGN_SLACK || lineBottom - item.top > item.natural + HOME_FEED_ALIGN_SLACK)
        lineBottom = bottom;
      else if (lineBottom > bottom) {
        item.height = lineBottom - item.top;
        changed = true;
      }
    }
    if (!changed) break;
    tallest = place();
  }
  const stretchOf = (item: (typeof items)[number]) => (item.height > item.natural + 0.5 ? `${item.height}px` : "");
  const height = `${tallest > 0 ? tallest - rowGap : 0}px`;
  // Last guard: a resize report that only flips the feed back to a layout it just left is the pack answering
  // itself (a browser measuring differently in the two states). Keep what is on screen instead of shaking.
  const layout = `${height}|${items.map((item) => `${item.top},${stretchOf(item)}`).join(";")}`;
  const now = performance.now();
  memory.recent = memory.recent.filter((entry) => now - entry.at < HOME_FEED_ECHO_WINDOW_MS);
  const current = memory.recent.at(-1)?.layout;
  if (cause === "resize" && layout !== current && memory.recent.some((entry) => entry.layout === layout)) {
    for (const item of items) if (item.stretchedTo) item.element.style.minHeight = item.stretchedTo;
    return;
  }
  if (layout !== current) memory.recent.push({ layout, at: now });
  for (const item of items) {
    memory.measured.set(item.element, { natural: item.natural, fills: item.fills, stretchedTo: stretchOf(item) });
    if (item.height === 0) continue;
    const top = `${item.top}px`;
    if (item.element.style.top !== top) item.element.style.top = top;
    const stretch = stretchOf(item);
    if (stretch) item.element.style.minHeight = stretch;
  }
  if (feed.style.height !== height) feed.style.height = height;
}

/** How far down a widget's card reaches. A theme can let a card end above its standard size (MARI to the Moon
 *  keeps Recent chats short to show the room); the next widget then starts under the card, not the empty spot. */
function homeWidgetVisibleHeight(widget: HTMLElement) {
  if (!widget.dataset.homeWidgetId) return widget.offsetHeight;
  let bottom = 0;
  for (const child of Array.from(widget.children)) {
    if (!(child instanceof HTMLElement) || child.hasAttribute("data-home-drag-handle")) continue;
    bottom = Math.max(bottom, child.offsetTop + child.offsetHeight);
  }
  return bottom || widget.offsetHeight;
}

function homeFeedObservedElements(feed: HTMLElement) {
  return Array.from(feed.children).flatMap((child) => [
    child,
    ...Array.from(child.children).filter((inner) => !inner.hasAttribute("data-home-drag-handle")),
  ]);
}

/**
 * The widgets are packed with absolute positions, so their order in the page was the code's, not the one you
 * see: Tab and a screen reader went Professor, Recent, ... wherever they sat. Rendered by placement (row, then
 * column), the page order follows the screen (QC Nov 22 K16). Hidden widgets (no placement) go last.
 */
function HomeWidgetsInPlacementOrder({ children }: { children: ReactNode }) {
  const placed = Children.toArray(children).map((child, index) => {
    const placement = isValidElement<{ placement?: HomeWidgetPlacement }>(child) ? child.props.placement : undefined;
    return { child, index, placement };
  });
  placed.sort((a, b) => {
    if (!a.placement || !b.placement) return a.placement ? -1 : b.placement ? 1 : a.index - b.index;
    return a.placement.row - b.placement.row || a.placement.column - b.placement.column || a.index - b.index;
  });
  return <>{placed.map((item) => item.child)}</>;
}

function homePlacementProps(placement: HomeWidgetPlacement | undefined) {
  if (!placement) return { style: { display: "none" } as CSSProperties };
  return {
    "data-home-place-row": placement.row,
    "data-home-place-column": placement.column,
    "data-home-place-span": placement.columnSpan,
    style: {
      // Inline so a theme rule can't take a widget out of the packing: Crepuscular's Recent sets position: relative
      // (to anchor its cat), which put it back in the grid's flow, stretched to the feed's height, and every pack
      // then grew the feed under it without end.
      position: "absolute",
      gridColumn: `${placement.column + 1} / span ${placement.columnSpan}`,
      "--home-widget-rows": placement.rowSpan,
    } as CSSProperties,
  };
}

function readHomeWidgetLayouts(visibleWidgets = readHomeWidgetVisibility()): HomeWidgetLayouts {
  const legacyOrder = readHomeWidgetOrder();
  const stored = readStoredJson(HOME_WIDGET_LAYOUT_STORAGE_KEY);
  // A malformed preference falls back to the stable legacy order.
  const parsed: Partial<Record<HomeGridColumns, unknown>> =
    stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  return {
    1: normalizeHomeWidgetSlots(parsed[1], 1, legacyOrder, visibleWidgets),
    2: normalizeHomeWidgetSlots(parsed[2], 2, legacyOrder, visibleWidgets),
    3: normalizeHomeWidgetSlots(parsed[3], 3, legacyOrder, visibleWidgets),
    4: normalizeHomeWidgetSlots(parsed[4], 4, legacyOrder, visibleWidgets),
  };
}

function gridColumnsForWidth(width: number): HomeGridColumns {
  if (width >= 1792) return 4;
  if (width >= 1248) return 3;
  if (width >= 672) return 2;
  return 1;
}

function readHomeWidgetRects() {
  const feed = document.querySelector('[data-component="HomeBrowserHub.Feed"]');
  return new Map(
    Array.from(feed?.querySelectorAll<HTMLElement>("[data-home-widget-id]") ?? []).map((element) => [
      element.dataset.homeWidgetId,
      element.getBoundingClientRect(),
    ]),
  );
}

function animateHomeWidgetReflow(previousRects: Map<string | undefined, DOMRect> | null) {
  if (!previousRects) return;
  const feed = document.querySelector<HTMLElement>('[data-component="HomeBrowserHub.Feed"]');
  // The new slots are rendered but not packed yet (the observers run later), so pack now to read the end state.
  packHomeFeed(feed);
  for (const element of Array.from(feed?.querySelectorAll<HTMLElement>("[data-home-widget-id]") ?? [])) {
    const previous = previousRects.get(element.dataset.homeWidgetId);
    if (!previous) continue;
    const next = element.getBoundingClientRect();
    const deltaX = previous.left - next.left;
    const deltaY = previous.top - next.top;
    if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;
    for (const animation of element.getAnimations()) animation.cancel();
    element.animate(
      [{ transform: `translate3d(${deltaX}px, ${deltaY}px, 0)` }, { transform: "translate3d(0, 0, 0)" }],
      { duration: 280, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
  }
}

function HomeWidgetFrame({
  id,
  order,
  placement,
  visible,
  size,
  dragging,
  onPointerDragStart,
  onPointerDragMove,
  onPointerDragEnd,
  onKeyboardMove,
  dragLabel,
  dragHint,
  children,
}: {
  id: HomeWidgetId;
  order: number;
  placement: HomeWidgetPlacement | undefined;
  visible: boolean;
  size?: "compact" | "large";
  dragging: boolean;
  onPointerDragStart: (id: HomeWidgetId, event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerDragMove: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerDragEnd: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onKeyboardMove: (id: HomeWidgetId, direction: -1 | 1) => void;
  dragLabel: string;
  /** How to move it from the keyboard, read after its name. */
  dragHint: string;
  children: ReactNode;
}) {
  if (!visible) return null;
  const { style: placementStyle, ...placementData } = homePlacementProps(placement);
  return (
    <div
      {...placementData}
      data-home-widget-id={id}
      className={cn(
        "mari-home-widget group relative min-h-0",
        `mari-home-widget--${id}`,
        dragging && "mari-home-widget--dragging",
      )}
      style={{ order, ...placementStyle }}
      data-home-widget-size={size}
      data-home-widget-kind={id.startsWith("agent:package:") ? "package" : undefined}
      // No grip icon (audit D14, kolache's no-grip rule): with a mouse, drag a widget by its header strip.
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        const target = event.target as HTMLElement;
        if (target.closest("button, a, input, select, textarea, label, [role='button'], [contenteditable='true']"))
          return;
        // Professor Mari is held and dragged on her own; on a short card her hat reaches the header strip.
        if (target.closest("[data-mari-hold]")) return;
        if (event.clientY - event.currentTarget.getBoundingClientRect().top > 44) return;
        onPointerDragStart(id, event as unknown as ReactPointerEvent<HTMLSpanElement>);
      }}
      onPointerMove={(event) => onPointerDragMove(event as unknown as ReactPointerEvent<HTMLSpanElement>)}
      onPointerUp={(event) => onPointerDragEnd(event as unknown as ReactPointerEvent<HTMLSpanElement>)}
      onPointerCancel={(event) => onPointerDragEnd(event as unknown as ReactPointerEvent<HTMLSpanElement>)}
    >
      <span
        role="button"
        tabIndex={0}
        data-home-drag-handle
        aria-label={dragLabel}
        aria-description={dragHint}
        title={dragLabel}
        className={cn(
          "mari-home-widget__drag-handle mari-chrome-accent-text-muted absolute right-2 top-2 z-20 flex h-7 w-5 cursor-grab touch:right-0.5 touch:top-0.5 touch:h-9 touch:w-9 touch-none select-none items-center justify-center opacity-100 transition-[opacity,color,transform] hover:text-[var(--foreground)] active:cursor-grabbing active:scale-95 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)] [@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:group-focus-within:opacity-100 [@media(pointer:fine)]:group-hover:opacity-100",
          dragging && "!cursor-grabbing !text-[var(--marinara-app-accent-solid)]",
        )}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (["ArrowLeft", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            onKeyboardMove(id, -1);
          } else if (["ArrowRight", "ArrowDown"].includes(event.key)) {
            event.preventDefault();
            onKeyboardMove(id, 1);
          }
        }}
        onPointerDown={(event) => onPointerDragStart(id, event)}
        onPointerMove={onPointerDragMove}
        onPointerUp={onPointerDragEnd}
        onPointerCancel={onPointerDragEnd}
        onLostPointerCapture={onPointerDragEnd}
      ></span>
      {children}
    </div>
  );
}

function BrowserBookmark({
  href,
  onClick,
  icon,
  tone,
  tourTarget,
  children,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  tone: string;
  tourTarget?: string;
  children: ReactNode;
}) {
  const style = { "--bookmark-tone": tone } as CSSProperties;
  const className =
    "group inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md px-2 text-[0.6875rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bookmark-tone)] sm:min-h-8";
  const content = (
    <>
      <span className="flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-[0.3rem] bg-[color-mix(in_srgb,var(--bookmark-tone)_18%,var(--card))] text-[var(--bookmark-tone)] ring-1 ring-[color-mix(in_srgb,var(--bookmark-tone)_30%,transparent)] transition-transform duration-200 group-hover:-translate-y-px motion-reduce:transform-none">
        {icon}
      </span>
      <span>{children}</span>
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        style={style}
        onClick={onClick}
        data-tour={tourTarget}
      >
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className} style={style} data-tour={tourTarget}>
      {content}
    </button>
  );
}

// A header menu closes on Escape or on a press outside it and its trigger. Escape from inside the menu hands
// focus back to the trigger, or to the Home tab if the trigger has gone.
function useHeaderMenuDismiss(
  open: boolean,
  setOpen: (open: boolean) => void,
  menuRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLElement | null>,
) {
  useDismiss(
    menuRef,
    open,
    () => {
      const focusWasInside = Boolean(menuRef.current?.contains(menuRef.current.ownerDocument.activeElement));
      setOpen(false);
      if (focusWasInside) {
        (triggerRef.current ?? menuRef.current?.ownerDocument.getElementById(homeBrowserTabId("home")))?.focus();
      }
    },
    { openerRef: triggerRef },
  );
}

function MobileBrowserBookmark({
  href,
  onClick,
  icon,
  tone,
  current = false,
  children,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  tone: string;
  /** The tab already open, in the folded tab menu. */
  current?: boolean;
  children: ReactNode;
}) {
  const style = { "--bookmark-tone": tone } as CSSProperties;
  const className = cn(
    "group flex min-h-9 w-full items-center gap-2 rounded-lg border border-[color-mix(in_srgb,var(--bookmark-tone)_24%,var(--border))] bg-[color-mix(in_srgb,var(--bookmark-tone)_7%,var(--card))] px-2.5 py-1 text-left text-xs font-semibold text-[var(--foreground)] transition-[background-color,border-color,transform] hover:border-[color-mix(in_srgb,var(--bookmark-tone)_46%,var(--border))] hover:bg-[color-mix(in_srgb,var(--bookmark-tone)_13%,var(--card))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bookmark-tone)] active:scale-[0.985]",
    current &&
      "border-[color-mix(in_srgb,var(--bookmark-tone)_58%,var(--border))] bg-[color-mix(in_srgb,var(--bookmark-tone)_16%,var(--card))]",
  );
  const content = (
    <>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--bookmark-tone)_16%,var(--card))] ring-1 ring-[color-mix(in_srgb,var(--bookmark-tone)_30%,transparent)]">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </>
  );

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className} style={style}>
        {content}
      </a>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={className}
      style={style}
      aria-current={current ? "page" : undefined}
    >
      {content}
    </button>
  );
}

function HomeWidgetShortcut({
  href,
  onClick,
  icon,
  title,
  description,
}: {
  href?: string;
  onClick?: () => void;
  icon: string;
  title: string;
  description: string;
}) {
  const className =
    "mari-home-widget-shortcut flex min-h-0 w-full items-center gap-2.5 rounded-xl px-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--home-module-accent)_10%,var(--accent))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]";
  const content = (
    <>
      <img src={icon} alt="" className="mari-home-widget-shortcut__icon h-7 w-7 shrink-0 object-contain" />
      <span className="min-w-0">
        <span className="mari-home-widget-shortcut__title block truncate text-xs font-bold">{title}</span>
        <span className="mari-home-widget-shortcut__description line-clamp-1 text-[0.65rem] text-[var(--muted-foreground)]">
          {description}
        </span>
      </span>
    </>
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function FeedModule({
  eyebrow,
  title,
  subtitle,
  description,
  accent = HOME_MODULE_ACCENTS.cyan,
  action,
  footer,
  art,
  artClassName,
  className,
  onOpen,
  openLabel,
  children,
}: {
  eyebrow: string;
  title: string;
  /** A small line under the title (the version under What's new), so the title itself stays one line (QC panel 8, V-88). */
  subtitle?: string;
  description?: string;
  accent?: string;
  action?: ReactNode;
  /** Pinned under the content (Things to try's See all), where it no longer squeezes the title (QC panel 8, V-88). */
  footer?: ReactNode;
  art?: string;
  artClassName?: string;
  className?: string;
  onOpen?: () => void;
  openLabel?: string;
  children: ReactNode;
}) {
  const style = { "--home-module-accent": accent } as CSSProperties;
  return (
    <section
      style={style}
      data-mari-part="home-widget"
      className={cn(
        // Theme tokens (v1.1): --mari-home-widget-border/-border-width/-radius/-bg/-font. Each falls back
        // to the stock look, so nothing changes until a theme sets one.
        "relative flex min-w-0 flex-col overflow-hidden rounded-[var(--mari-home-widget-radius,1rem)] border [border-width:var(--mari-home-widget-border-width,1px)] border-[color:var(--mari-home-widget-border,color-mix(in_srgb,var(--home-module-accent)_30%,var(--border)))] bg-[var(--mari-home-widget-bg,color-mix(in_srgb,var(--home-module-accent)_6%,var(--card)))] p-[clamp(0.8rem,0.9vw,1.1rem)] [font-family:var(--mari-home-widget-font,inherit)] shadow-[0_20px_50px_-38px_color-mix(in_srgb,var(--home-module-accent)_70%,transparent)]",
        className,
      )}
    >
      {onOpen && (
        <button
          type="button"
          data-home-widget-open
          aria-label={openLabel ?? title}
          onClick={onOpen}
          className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-app-accent-solid)]"
        />
      )}
      <WindowTitle title={title} where="home-widget" />
      <span className="mari-home-module-glow" data-mari-part="home-widget-glow" aria-hidden="true" />
      {art ? (
        <img
          src={art}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          data-mari-part="home-art"
          className={cn("pointer-events-none absolute select-none object-contain", artClassName)}
        />
      ) : null}
      <header
        className={cn(
          "relative z-[1] flex min-w-0 shrink-0 items-end justify-between gap-3 pr-8",
          description ? "mb-1.5" : "mb-3",
          onOpen && "pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto",
        )}
      >
        {/* With art in the corner the title keeps to the text's 68% column, so big text wraps before the art (QC p7-15). */}
        <div className={cn("min-w-0", art && "max-w-[68%]")}>
          <p
            data-mari-part="home-widget-eyebrow"
            className="text-[length:var(--mari-home-widget-eyebrow-size,0.625rem)] font-extrabold uppercase tracking-[0.16em] text-[var(--home-module-accent-text,var(--home-module-accent))]"
          >
            {eyebrow}
          </p>
          <h2
            data-mari-part="home-widget-title"
            className="mt-0.5 line-clamp-2 text-[length:var(--mari-home-widget-title-size,1rem)] font-bold [overflow-wrap:anywhere] text-[var(--mari-home-widget-title-color,var(--foreground))] [font-family:var(--mari-home-widget-title-font,inherit)] xl:text-[length:var(--mari-home-widget-title-size,1.05rem)]"
          >
            {title}
          </h2>
          {subtitle ? (
            <p
              data-mari-part="home-widget-subtitle"
              className="mt-0.5 text-[length:var(--mari-home-widget-text-size,0.75rem)] text-[var(--mari-home-widget-muted,var(--muted-foreground))]"
            >
              {subtitle}
            </p>
          ) : null}
          {description ? (
            <p
              data-mari-part="home-widget-text"
              className="mt-1 text-[length:var(--mari-home-widget-text-size,0.75rem)] leading-relaxed text-[var(--mari-home-widget-muted,var(--muted-foreground))]"
            >
              {description}
            </p>
          ) : null}
        </div>
        {action}
      </header>
      <div
        className={cn(
          "relative z-[1] min-h-0 flex-1",
          onOpen && "pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto",
        )}
      >
        {children}
      </div>
      {footer ? (
        <div
          className={cn(
            "relative z-[1] mt-2 flex shrink-0 justify-end",
            onOpen && "pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto",
          )}
        >
          {footer}
        </div>
      ) : null}
    </section>
  );
}

function HomeStarfield() {
  return (
    <div className="mari-home-browser-starfield" aria-hidden="true">
      {HOME_STARS.map((star, index) => (
        <span
          key={index}
          className="mari-home-browser-star"
          style={
            {
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              color: star.color,
              animationDelay: `${star.delay}s`,
              animationDuration: `${star.duration}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function ShortcutIcon({ tone, children }: { tone: string; children: ReactNode }) {
  const style = { "--shortcut-tone": tone } as CSSProperties;
  return (
    <span
      style={style}
      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--shortcut-tone)_42%,var(--border))] bg-[color-mix(in_srgb,var(--shortcut-tone)_16%,var(--card))] text-[var(--shortcut-tone)] shadow-[0_12px_24px_-20px_color-mix(in_srgb,var(--shortcut-tone)_82%,transparent)] transition-[transform,box-shadow,background-color] duration-200 group-hover:-translate-y-0.5 group-hover:bg-[color-mix(in_srgb,var(--shortcut-tone)_23%,var(--card))] group-hover:shadow-[0_16px_28px_-18px_color-mix(in_srgb,var(--shortcut-tone)_86%,transparent)] group-focus-visible:-translate-y-0.5 motion-reduce:transform-none"
    >
      {children}
    </span>
  );
}

export function HomeBrowserHub({ pageActive, onOpenCredits }: HomeBrowserHubProps) {
  const heroActionsRef = useScrollEdgeFade<HTMLDivElement>();
  const {
    id: mariPackId,
    season: mariPackSeason,
    poses: mariPoses,
    portraits: mariPortraits,
  } = useMariAppearancePack();
  const { themeId } = useSeasonalTheme();
  const guideHoliday = mariPackSeason === themeId ? mariPackSeason : undefined;
  const { t, i18n } = useTranslation();
  // The white logo vanishes on a light card, so Light gets Discord's own blurple one (QC Nov 28 p3-L1).
  const discordIcon =
    useUIStore((s) => s.theme) === "light" ? "/home/tab-icons/discord-light.svg" : "/home/tab-icons/discord.svg";
  const connectionsQuery = useConnections();
  // Hidden while loading, so a returning user never sees it flash.
  const noChatModel =
    connectionsQuery.data !== undefined &&
    !(connectionsQuery.data as Array<{ provider: string; model?: string | null }>).some(
      (c) => isChatProvider(c.provider) && !!c.model,
    );
  const installedChannel = useUpdateChannel();
  // The desktop app's Engine can run a release channel's copy, which the install itself does not know of.
  const desktopChannel = useDesktopChannel();
  const desktopRunning = desktopChannel?.running ? desktopChannel.channel : null;
  // A phone's page says which channel CI built it for (an Android bundle or a TestFlight build); its core is not asked.
  const installedChannelId = desktopRunning?.id ?? (RUNS_ON_PHONE ? PHONE_CHANNEL : installedChannel.data?.channel);
  // A channel other than the built-in two (release-channels.json) shows its own name: on a phone, its branch's.
  const listedChannel =
    installedChannelId && installedChannelId !== "stable" && installedChannelId !== "staging"
      ? (desktopRunning ??
        (RUNS_ON_PHONE
          ? PHONE_BRANCH
            ? { label: PHONE_BRANCH }
            : undefined
          : installedChannel.data?.channels?.find((channel) => channel.id === installedChannelId)))
      : undefined;
  const versionLabel = listedChannel
    ? t("home.browser.channelVersion", { version: APP_VERSION, channel: listedChannel.label })
    : t(installedChannelId === "staging" ? "home.browser.stagingVersion" : "home.browser.version", {
        version: APP_VERSION,
      });
  const queryClient = useQueryClient();
  const homeWidgetCatalog = useHomeWidgetCatalog();
  const installed = useInstalledCapabilityPackages();
  const catalog = useCapabilityCatalog();
  const characterCatalog = useAllCharacterCatalog();
  const agents = useAgentConfigs();
  const reduceMotion = useReducedAmbientEffects();
  const debugMode = useUIStore((state) => state.debugMode);
  const reviewImagePromptsBeforeSend = useUIStore((state) => state.reviewImagePromptsBeforeSend);
  const conversationTimeZone = useUIStore((state) => state.conversationTimeZone);
  const sceneOriginFocus = useUIStore((state) => state.sceneOriginFocus);
  const setSceneOriginFocus = useUIStore((state) => state.setSceneOriginFocus);
  const achievementsEnabled = useUIStore((state) => state.achievementsEnabled);
  const showHomeBrowserAddressBar = useUIStore((state) => state.showHomeBrowserAddressBar);
  // The phone shell's own signal, not a width breakpoint: a landscape phone is wider than `sm`
  // but still gets compact tabs, with the URL bar and bookmark strip kept desktop-only.
  const mobileShell = useMatchMedia(useMobileShellMediaQuery());
  const browserPackages = useMemo(() => selectHomeBrowserPackages(installed.data), [installed.data]);
  const {
    customWidgetsQuery,
    customWidgets,
    customWidgetIds,
    customWidgetsById,
    deleteCustomWidgetMutation,
    updateCustomWidgetMutation,
    agentWidgetGroups,
  } = homeWidgetCatalog;
  const agentWidgets = useMemo(() => agentWidgetGroups.flatMap((group) => group.widgets), [agentWidgetGroups]);
  const agentWidgetsById = useMemo(() => new Map(agentWidgets.map((widget) => [widget.id, widget])), [agentWidgets]);
  const largeAgentWidgetIds = useMemo(
    () => new Set(agentWidgets.filter((widget) => widget.size === "large").map((widget) => widget.id)),
    [agentWidgets],
  );
  const localizedBrowserPackages = useMemo(
    () =>
      browserPackages.map((item) => ({
        item,
        display: resolveCapabilityPackageDisplay(item.manifest, i18n.resolvedLanguage ?? i18n.language),
      })),
    [browserPackages, i18n.language, i18n.resolvedLanguage],
  );
  const noodleBrowserPackage = useMemo(
    () => browserPackages.find((item) => item.id === "noodle") ?? null,
    [browserPackages],
  );
  // Kept in the store: the desktop shell unmounts Home under every editor, and Back must find the tab left behind.
  const localActiveTab = useUIStore((state) => state.homeTab);
  const setLocalActiveTab = useUIStore((state) => state.setHomeTab);
  const overhaulActive = useOverhaulLook();
  // UI overhaul: each installed app gets its own tab in the top bar instead of Home's tab strip.
  const overhaulApp = useOverhaulStore((state) => state.activeApp);
  const activeTab = overhaulActive ? (overhaulApp ?? "home") : localActiveTab;
  const [fullscreenPackageId, setFullscreenPackageId] = useState<string | null>(null);
  // Ultrawide (main area 120rem and up, new layout on a computer): the Continue panel beside the widgets, only
  // while Home is the page on screen (the desktop shell keeps Home mounted under the Library pages).
  const libraryPageOpen = useOverhaulStore((state) => state.libraryPage !== null);
  const uwLevel = useMainAreaLevel(
    overhaulActive && !mobileShell && activeTab === "home" && pageActive && !libraryPageOpen,
  );
  const [continueHidden] = useUwPanelHidden(HOME_CONTINUE_PAGE_KEY);
  const continueShown = uwLevel !== "base" && !continueHidden;
  const activeBrowserPackageId = pageActive && browserPackages.some((item) => item.id === activeTab) ? activeTab : null;
  const activeBrowserPackageIdRef = useRef(activeBrowserPackageId);
  const browserFullscreen = activeBrowserPackageId !== null && fullscreenPackageId === activeBrowserPackageId;
  // CapabilityElement delivers props in a child layout effect. Publish the committed identity
  // before that delivery, while leaving abandoned renders unable to change the request guard.
  useInsertionEffect(() => {
    activeBrowserPackageIdRef.current = activeBrowserPackageId;
    return () => {
      activeBrowserPackageIdRef.current = null;
    };
  }, [activeBrowserPackageId]);
  useLayoutEffect(() => {
    setFullscreenPackageId((current) => (current === activeBrowserPackageId ? current : null));
  }, [activeBrowserPackageId]);
  // A package's fullscreen takes the whole screen: the top bar hides
  // (homeBrowserFullscreen) and the page goes into the browser's own fullscreen where it has one. iPhone Safari offers
  // that only for video, so there the top bar alone hides. Leaving the browser's fullscreen (Escape, Back) leaves the
  // package's too; the browser's is left only when this entered it.
  const setHomeBrowserFullscreen = useUIStore((state) => state.setHomeBrowserFullscreen);
  const enteredDocumentFullscreen = useRef(false);
  const setBrowserFullscreen = useCallback(
    (active: boolean) => {
      // A retained callback cannot change the presentation of a different active package.
      if (typeof active !== "boolean" || activeBrowserPackageIdRef.current !== activeTab) return;
      setFullscreenPackageId(active ? activeTab : null);
      // Asked for here, inside the package's own click: a browser allows fullscreen only from a user gesture.
      const root = document.documentElement;
      if (active && !document.fullscreenElement && typeof root.requestFullscreen === "function") {
        enteredDocumentFullscreen.current = true;
        root
          .requestFullscreen({ navigationUI: "hide" })
          // The package may have left its fullscreen while the browser was still granting this one.
          .then(() => {
            if (!enteredDocumentFullscreen.current && document.fullscreenElement) void document.exitFullscreen();
          })
          .catch(() => {
            enteredDocumentFullscreen.current = false;
          });
      }
    },
    [activeTab],
  );
  useLayoutEffect(() => {
    setHomeBrowserFullscreen(browserFullscreen);
    return () => setHomeBrowserFullscreen(false);
  }, [browserFullscreen, setHomeBrowserFullscreen]);
  useEffect(() => {
    // However the package's fullscreen ends (its button, another tab, a host error), the browser's ends with it.
    const leaveDocumentFullscreen = () => {
      if (!enteredDocumentFullscreen.current) return;
      enteredDocumentFullscreen.current = false;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
    if (!browserFullscreen) {
      leaveDocumentFullscreen();
      return;
    }
    const onFullscreenChange = () => {
      if (document.fullscreenElement || !enteredDocumentFullscreen.current) return;
      enteredDocumentFullscreen.current = false;
      setFullscreenPackageId(null);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [browserFullscreen]);
  // Home unmounting (the desktop shell does so under every editor) ends the browser's fullscreen too.
  useEffect(
    () => () => {
      if (!enteredDocumentFullscreen.current) return;
      enteredDocumentFullscreen.current = false;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );
  const setActiveTab = useCallback(
    (tab: string) => {
      if (!isOverhaulLook()) setLocalActiveTab(tab);
      else if (tab === "home") useOverhaulStore.setState({ activeApp: null });
      else useOverhaulStore.getState().openApp(tab);
    },
    [setLocalActiveTab],
  );
  const homeLauncherClass = overhaulActive
    ? "group ov-home-mode !h-8 !gap-1.5 !rounded-full !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_45%,var(--border))] !bg-transparent !px-3"
    : "group !h-auto !min-h-11 !w-full !gap-1.5 !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] !px-2 !py-1 !text-center sm:!min-h-9";
  const [seenNoodleRefreshMarker, setSeenNoodleRefreshMarker] = useState(readSeenNoodleRefreshMarker);
  const [faqOpen, setFaqOpen] = useState(false);
  const [thingsToTryOpen, setThingsToTryOpen] = useState(false);
  const featureTipsEnabled = useUIStore((state) => state.featureTipsEnabled);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  // Things to try's guide links: the widget's rows once Things to try is done or tips are off, and See all's links.
  const learnLinks = [
    {
      icon: "/home/tab-icons/documentation.png",
      title: t("home.learn.docsTitle"),
      description: t("home.learn.docsDescription"),
      action: () => useUIStore.getState().openModal("docs-viewer"),
    },
    {
      icon: "/home/tab-icons/tutorial.png",
      title: t("home.learn.tutorialTitle"),
      description: t("home.learn.tutorialDescription"),
      action: () => useUIStore.getState().setHasCompletedOnboarding(false),
    },
    // Its cards point at the new layout's Library and pages.
    ...(overhaulActive
      ? [
          {
            icon: "/home/tab-icons/introduction.svg",
            title: t("onboarding.introduction.entry"),
            description: t("onboarding.introduction.home.description"),
            action: startIntroduction,
          },
        ]
      : []),
    {
      icon: "/home/tab-icons/faq.png",
      title: t("home.learn.faqTitle"),
      description: t("home.learn.faqDescription"),
      action: () => setFaqOpen(true),
    },
  ];
  const learnShortcuts = (
    <div className="mari-home-widget-shortcut-list grid h-full auto-rows-fr gap-1">
      {learnLinks.map((item) => (
        <HomeWidgetShortcut
          key={item.title}
          onClick={item.action}
          icon={item.icon}
          title={item.title}
          description={item.description}
        />
      ))}
    </div>
  );
  const [widgetManagerOpen, setWidgetManagerOpen] = useState(false);
  const [editingCustomWidget, setEditingCustomWidget] = useState<HomeCustomWidget | null>(null);
  const [widgetManagerAgentId, setWidgetManagerAgentId] = useState<string | null>(null);
  const [focusedPackagePost, setFocusedPackagePost] = useState<{ packageId: string; postId: string } | null>(null);
  const [mobileBookmarksOpen, setMobileBookmarksOpen] = useState(false);
  // Shared with Settings › General › Home, so a switch there changes Home at once.
  const visibleWidgets = useHomeWidgetsStore((state) => state.visible);
  const setVisibleWidgets = useHomeWidgetsStore((state) => state.setVisible);
  const [widgetLayouts, setWidgetLayouts] = useState<HomeWidgetLayouts>(() =>
    readHomeWidgetLayouts(readHomeWidgetVisibility()),
  );
  const [gridColumns, setGridColumns] = useState<HomeGridColumns>(1);
  const [gridRowHeight, setGridRowHeight] = useState(HOME_WIDGET_MIN_ROW_HEIGHT);
  const [gridFillsPage, setGridFillsPage] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  // Phone Home keeps Conversation / Roleplay / Game on one row. When a theme's font or the phone
  // is too narrow for icon + label, data-compact drops the icons; when even the labels alone are cut
  // (Extra large text), data-wrap puts the icons back and lets the pills wrap onto more rows, each
  // name whole (QC panel 3 p7-04). Styles in overhaul-mobile.css.
  const homeModesRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const row = homeModesRef.current;
    if (!overhaulActive || !row || typeof ResizeObserver === "undefined") return;
    const check = () => fitHomeModesRow(row);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(row);
    Array.from(row.children).forEach((pill) => observer.observe(pill));
    void document.fonts?.ready.then(check);
    return () => observer.disconnect();
  }, [overhaulActive]);
  const heroRef = useRef<HTMLElement | null>(null);
  const homePageRef = useRef<HTMLDivElement | null>(null);
  // Freeze Home's ambient animations while Professor Mari, an editor or a panel covers it (phone battery).
  useCoveredSurfaceFlag(homePageRef, "marinaraHomeCovered");
  const professorArtRef = useOffscreenFlag<HTMLDivElement>();
  const feedShellRef = useRef<HTMLDivElement | null>(null);
  const mobileBookmarksRef = useRef<HTMLDivElement | null>(null);
  const mobileBookmarksTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const [tabStripWidth, setTabStripWidth] = useState(0);
  const [collapsedTabsFor, setCollapsedTabsFor] = useState<string | null>(null);
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabMenuRef = useRef<HTMLDivElement | null>(null);
  const tabMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [draggedWidgetId, setDraggedWidgetId] = useState<HomeWidgetId | null>(null);
  const draggedWidgetIdRef = useRef<HomeWidgetId | null>(null);
  const lastDragTargetRef = useRef<string | null>(null);
  const dragPreviewRef = useRef<{
    element: HTMLElement;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const dragPreviewRemovalTimerRef = useRef<number | null>(null);
  const [discoveryIndex, setDiscoveryIndex] = useState(0);
  const noodleRefreshIndicator = useQuery({
    queryKey: homeBrowserKeys.noodleRefreshIndicator(noodleBrowserPackage?.version ?? "unavailable"),
    queryFn: () => api.get<{ marker: string | null }>("/noodle/refresh-indicator"),
    enabled: pageActive && Boolean(noodleBrowserPackage),
    staleTime: 10_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });
  const latestNoodleRefreshMarker = noodleRefreshIndicator.data?.marker ?? null;
  // A disabled query keeps its last data, so an uninstalled Noodle must not leave its badge on the tab menu.
  const noodleRefreshUnread = Boolean(
    noodleBrowserPackage &&
    latestNoodleRefreshMarker &&
    latestNoodleRefreshMarker !== seenNoodleRefreshMarker &&
    activeTab !== "noodle",
  );
  const activeWidgetSlots = widgetLayouts[gridColumns];
  const activeWidgetPlacements = useMemo(
    () => placeHomeWidgetSlots(activeWidgetSlots, gridColumns, largeAgentWidgetIds),
    [activeWidgetSlots, gridColumns, largeAgentWidgetIds],
  );
  // Packs the feed whenever a widget changes size (content, theme fonts, column width) or the slots move.
  const feedPackCleanupRef = useRef<(() => void) | null>(null);
  const feedGridRef = useCallback((feed: HTMLDivElement | null) => {
    feedPackCleanupRef.current?.();
    feedPackCleanupRef.current = null;
    if (!feed) return;
    if (typeof ResizeObserver === "undefined") {
      packHomeFeed(feed);
      return;
    }
    const resizeObserver = new ResizeObserver(() => packHomeFeed(feed, "resize"));
    const observeChildren = () => {
      for (const element of homeFeedObservedElements(feed)) resizeObserver.observe(element);
    };
    observeChildren();
    // New or moved widgets: observe newcomers (their first report packs) and repack moves of equal-sized widgets.
    const mutationObserver = new MutationObserver((records) => {
      const relevant = records.filter((record) => record.target === feed || record.target.parentNode === feed);
      if (!relevant.length) return;
      if (relevant.some((record) => record.type === "childList")) observeChildren();
      packHomeFeed(feed);
    });
    mutationObserver.observe(feed, {
      childList: true,
      subtree: true,
      attributeFilter: ["data-home-place-row", "data-home-place-column", "data-home-place-span"],
    });
    feedPackCleanupRef.current = () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, []);
  const allWidgetIds = useMemo<HomeWidgetId[]>(
    () => [...HOME_WIDGET_IDS, ...customWidgetIds, ...agentWidgets.map((widget) => widget.id)],
    [agentWidgets, customWidgetIds],
  );
  const availableWidgetIds = useMemo<HomeWidgetId[]>(
    () => (achievementsEnabled ? allWidgetIds : allWidgetIds.filter((id) => id !== "achievements")),
    [achievementsEnabled, allWidgetIds],
  );
  const availableVisibleWidgets = useMemo(
    () => (achievementsEnabled ? visibleWidgets : visibleWidgets.filter((id) => id !== "achievements")),
    [achievementsEnabled, visibleWidgets],
  );

  // Size rows from the full built-in/personal catalog so hiding a widget does not stretch the rest;
  // agent widgets count only while shown because installs can contribute many optional widgets.
  const rowHeightReferenceWidgets = useMemo<HomeWidgetId[]>(
    () => [
      ...availableWidgetIds.filter((id) => !id.startsWith("agent:")),
      ...availableVisibleWidgets.filter((id) => id.startsWith("agent:")),
    ],
    [availableWidgetIds, availableVisibleWidgets],
  );

  useEffect(() => {
    if (!customWidgetsQuery.isSuccess) return;
    // A malformed marker simply makes the current catalog visible once.
    const parsed = readStoredJson(HOME_CUSTOM_WIDGET_KNOWN_STORAGE_KEY);
    const knownIds = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    const catalogIds = customWidgets.map((widget) => widget.id);
    const catalogWidgetIds = new Set(catalogIds.map(customHomeWidgetId));
    const newlyCreated = catalogIds.filter((id) => !knownIds.includes(id)).map(customHomeWidgetId);
    setVisibleWidgets((current) => [
      ...current.filter((id) => !id.startsWith("custom:") || catalogWidgetIds.has(id)),
      ...newlyCreated.filter((id) => !current.includes(id)),
    ]);
    writeStoredJson(HOME_CUSTOM_WIDGET_KNOWN_STORAGE_KEY, catalogIds);
  }, [customWidgets, customWidgetsQuery.isSuccess, setVisibleWidgets]);

  useEffect(() => {
    if (!installed.isSuccess || !agents.isSuccess) return;
    const available = new Set(agentWidgets.map((widget) => widget.id));
    // Keep widgets of a temporarily unavailable package; a ready package that stopped declaring one drops it.
    const unavailablePackageIds = new Set(
      (installed.data ?? []).filter((pkg) => !isInstalledCapabilityReady(pkg)).map((pkg) => pkg.id),
    );
    setVisibleWidgets((current) => {
      const next = current.filter((id) => {
        if (!id.startsWith("agent:") || available.has(id)) return true;
        const match = /^agent:package:([^:]+):/.exec(id);
        return Boolean(match && unavailablePackageIds.has(match[1]!));
      });
      return next.length === current.length ? current : next;
    });
  }, [agentWidgets, installed.data, installed.isSuccess, agents.isSuccess, setVisibleWidgets]);

  useEffect(() => {
    if (!achievementsEnabled) setAchievementsOpen(false);
    setWidgetLayouts((current) => {
      const next = {} as HomeWidgetLayouts;
      for (const columns of [1, 2, 3, 4] as const) {
        next[columns] = normalizeHomeWidgetSlots(
          current[columns],
          columns,
          widgetOrderFromSlots(current[columns]),
          availableVisibleWidgets,
          largeAgentWidgetIds,
        );
      }
      return next;
    });
  }, [achievementsEnabled, availableVisibleWidgets, largeAgentWidgetIds]);

  useLayoutEffect(() => {
    const feedShell = feedShellRef.current;
    const content = contentRef.current;
    const hero = heroRef.current;
    if (!feedShell || !content || !hero) return;
    const measure = () => {
      // Beside the Continue panel the widgets keep three columns (ultrawide B).
      const columns = Math.min(
        gridColumnsForWidth(feedShell.getBoundingClientRect().width),
        continueShown ? 3 : 4,
      ) as HomeGridColumns;
      const grid = feedShell.firstElementChild;
      const pagePadding = feedShell.parentElement ? getComputedStyle(feedShell.parentElement) : null;
      const rowGap = grid instanceof HTMLElement ? Number.parseFloat(getComputedStyle(grid).rowGap) || 0 : 0;
      const paddingBlock = pagePadding
        ? (Number.parseFloat(pagePadding.paddingTop) || 0) + (Number.parseFloat(pagePadding.paddingBottom) || 0)
        : 0;
      const pageHeight = content.clientHeight - hero.getBoundingClientRect().height - paddingBlock - 2;
      // A tall page sizes its rows for the widgets on it, so they fill the page instead of ending in its top half
      // with the rest empty (QC panel 6, p1-14, p6-09; owner's call 15). A normal desktop keeps the catalog's rows.
      const fillsPage = content.clientHeight >= HOME_TALL_PAGE_MIN_HEIGHT && availableVisibleWidgets.length > 0;
      const referenceWidgets = fillsPage ? availableVisibleWidgets : rowHeightReferenceWidgets;
      const referenceRowCount = Math.max(
        1,
        Math.ceil(homeWidgetSpotCount(columns, referenceWidgets, largeAgentWidgetIds) / columns),
      );
      const referenceRowHeight = Math.min(
        HOME_WIDGET_MAX_ROW_HEIGHT,
        Math.max(HOME_WIDGET_MIN_ROW_HEIGHT, (pageHeight - rowGap * (referenceRowCount - 1)) / referenceRowCount),
      );
      setGridColumns(columns);
      setGridRowHeight(Math.floor(referenceRowHeight * 2) / 2);
      setGridFillsPage(fillsPage);
    };
    // With ResizeObserver, its first report (after layout, before paint) measures for free; reading
    // sizes here made Safari lay out the whole page again on every Home visit (Nov 15).
    if (typeof ResizeObserver === "undefined") measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(feedShell);
    observer?.observe(content);
    observer?.observe(hero);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeTab, rowHeightReferenceWidgets, availableVisibleWidgets, largeAgentWidgetIds, continueShown]);

  useEffect(
    () => () => {
      if (dragPreviewRemovalTimerRef.current !== null) {
        window.clearTimeout(dragPreviewRemovalTimerRef.current);
      }
      dragPreviewRef.current?.element.remove();
      document.documentElement.classList.remove("mari-home-widget-drag-active");
    },
    [],
  );

  useHeaderMenuDismiss(
    mobileShell && activeTab === "home" && mobileBookmarksOpen,
    setMobileBookmarksOpen,
    mobileBookmarksRef,
    mobileBookmarksTriggerRef,
  );
  useHeaderMenuDismiss(tabMenuOpen, setTabMenuOpen, tabMenuRef, tabMenuTriggerRef);

  // Tabs that do not fit fold into one menu instead of scrolling; Home always stays a tab. Any change to the
  // strip's width or to its tabs tries the full row again, and the layout effect folds it before paint.
  const tabFitKey = [
    tabStripWidth,
    mobileShell,
    activeTab,
    t("home.browser.homeTab"),
    t("home.browser.professorTab"),
    ...localizedBrowserPackages.map(
      ({ item, display }) => `${item.id}:${display.homeBrowserTab?.label ?? display.name}`,
    ),
  ].join("|");
  const tabsCollapsed = collapsedTabsFor === tabFitKey;
  // Keep the focused trigger and menu mounted while measuring a new font or width. The trigger
  // leaves the flex layout for that pass so the full row has all the space it would get without a menu.
  const showTabMenu = collapsedTabsFor !== null;
  useLayoutEffect(() => {
    const strip = tabStripRef.current;
    if (!strip) return;
    let width = strip.clientWidth;
    setTabStripWidth(width);
    if (typeof ResizeObserver === "undefined") return;
    // Observers run after layout and before paint. Rendering here, not later, keeps a rotation or a header
    // that reappears (fullscreen exit, keyboard closing) from painting the unfolded row for a frame. flushSync
    // also commits every other render the app has waiting; when one of them starts another observer, WebKit
    // reports a "ResizeObserver loop" (as in Tabs, #10105). Opening the Card browser from Home did that: Home's
    // grid observer restarted inside this callback. So only a drawn strip whose width changed commits here: the
    // first callback after observe() changes nothing, and a hidden strip (width 0) has no frame to keep.
    const observer = new ResizeObserver(() => {
      if (strip.clientWidth === width) return;
      width = strip.clientWidth;
      if (width) flushSync(() => setTabStripWidth(width));
      else setTabStripWidth(0);
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const list = tabListRef.current;
    if (!list || collapsedTabsFor === tabFitKey) return;
    if (list.scrollWidth > list.clientWidth + 1) {
      setCollapsedTabsFor(tabFitKey);
      return;
    }
    // The trigger is going away: hand focus to the active tab (or Home's panel) instead of losing it.
    const focused = document.activeElement;
    if (focused && (focused === tabMenuTriggerRef.current || tabMenuRef.current?.contains(focused))) {
      (document.getElementById(homeBrowserTabId(activeTab)) ?? contentRef.current)?.focus({ preventScroll: true });
    }
    setCollapsedTabsFor(null);
    setTabMenuOpen(false);
  }, [tabFitKey, collapsedTabsFor, activeTab]);

  useEffect(() => {
    if (activeTab === "home" || activeTab === "professor") return;
    // A remount before the installed list arrives must not mistake the remembered package for an uninstalled one.
    if (installed.isPending) return;
    if (!browserPackages.some((item) => item.id === activeTab)) setActiveTab("home");
  }, [activeTab, browserPackages, installed.isPending, setActiveTab]);

  // A scene that ended, or its Back button, asks for the package thread it started in.
  useEffect(() => {
    if (sceneOriginFocus && browserPackages.some((item) => item.id === sceneOriginFocus.packageId)) {
      setActiveTab(sceneOriginFocus.packageId);
    }
  }, [browserPackages, sceneOriginFocus, setActiveTab]);

  useEffect(() => {
    if (activeTab !== "noodle" || !latestNoodleRefreshMarker) return;
    setSeenNoodleRefreshMarker((current) => {
      if (current === latestNoodleRefreshMarker) return current;
      rememberSeenNoodleRefreshMarker(latestNoodleRefreshMarker);
      return latestNoodleRefreshMarker;
    });
  }, [activeTab, latestNoodleRefreshMarker]);

  useEffect(() => {
    writeStoredJson(HOME_WIDGET_LAYOUT_STORAGE_KEY, widgetLayouts);
    writeStoredJson(HOME_WIDGET_ORDER_STORAGE_KEY, widgetOrderFromSlots(activeWidgetSlots));
  }, [activeWidgetSlots, visibleWidgets, widgetLayouts]);

  const installedIds = useMemo(() => new Set((installed.data ?? []).map((item) => item.id)), [installed.data]);
  const recommendations = useMemo(
    () => (catalog.data?.packages ?? []).filter((entry) => !installedIds.has(entry.manifest.id)),
    [catalog.data?.packages, installedIds],
  );
  const activeRecommendation =
    recommendations.length > 0 ? recommendations[discoveryIndex % recommendations.length] : null;
  const activeRecommendationDisplay = activeRecommendation
    ? resolveCapabilityCatalogEntryDisplay(activeRecommendation, i18n.resolvedLanguage ?? i18n.language)
    : null;

  const discoveryRotationActive =
    pageActive && activeTab === "home" && visibleWidgets.includes("discovery") && recommendations.length >= 2;

  useEffect(() => {
    if (!discoveryRotationActive || reduceMotion) return;
    const timer = window.setInterval(
      () => setDiscoveryIndex((current) => (current + 1) % recommendations.length),
      6_500,
    );
    return () => window.clearInterval(timer);
  }, [discoveryRotationActive, recommendations.length, reduceMotion]);

  const moveDiscovery = (direction: -1 | 1) => {
    if (recommendations.length < 2) return;
    setDiscoveryIndex((current) => (current + direction + recommendations.length) % recommendations.length);
  };
  const characterOfDay = useMemo(() => {
    const rows = (characterCatalog.data ?? []).filter((row) => row.name.trim().length > 0);
    if (rows.length === 0) return null;
    const day = new Date().toISOString().slice(0, 10);
    const hash = Array.from(day).reduce((total, character) => total + character.charCodeAt(0), 0);
    const row = rows[hash % rows.length];
    if (!row || typeof row.id !== "string") return null;
    return {
      id: row.id,
      avatarPath: row.avatarPath,
      avatarCrop: normalizeAvatarCrop(row.avatarCrop),
      comment: row.comment,
      name: row.name,
      summary: row.summary,
      description: row.summary,
    };
  }, [characterCatalog.data]);

  const address = `marinara/${activeTab}`;
  const selectTab = useCallback(
    (tab: string) => {
      setMobileBookmarksOpen(false);
      setTabMenuOpen(false);
      setFocusedPackagePost((current) => (current?.packageId === tab ? current : null));
      if (sceneOriginFocus && sceneOriginFocus.packageId !== tab) setSceneOriginFocus(null);
      if (tab === "professor") {
        if (isOverhaulLook()) useOverhaulStore.getState().openMari();
        else requestProfessorMariOpen();
        return;
      }
      setActiveTab(tab);
    },
    [sceneOriginFocus, setActiveTab, setSceneOriginFocus],
  );
  // The picked entry leaves with the menu, so focus moves on to the tab it opened (Professor opens a panel,
  // not a tab: back to the trigger), unless the opened view has already taken focus.
  const pickFromTabMenu = (tab: string) => {
    if (tab === "professor") {
      setTabMenuOpen(false);
      openProfessor();
    } else {
      selectTab(tab);
    }
    requestAnimationFrame(() => {
      const focused = document.activeElement;
      // The closing menu stays mounted while it animates out, still holding focus on the picked entry.
      if (focused && focused !== document.body && !tabMenuRef.current?.contains(focused)) return;
      const target =
        tab === "professor"
          ? (tabMenuTriggerRef.current ?? document.getElementById(homeBrowserTabId("home")))
          : document.getElementById(homeBrowserTabId(tab));
      target?.focus();
    });
  };
  // UI overhaul: Home opens her in her own tab, as ⌘J does.
  const openProfessor = () => {
    if (isOverhaulLook()) useOverhaulStore.getState().openMari();
    else requestProfessorMariOpen();
  };
  // New layout: the widgets are chosen in Settings › General › Home; the classic layout keeps its window.
  const openWidgetSettings = useCallback(() => {
    if (overhaulActive) executeStateNavigation({ kind: "settings", tab: "general", sectionId: "home" });
    else setWidgetManagerOpen(true);
  }, [overhaulActive]);
  // The omnibar and Command Center ask Home for a surface through `requestHome`; Home opens it here.
  const homeRequest = useUIStore((state) => state.homeRequest);
  useEffect(() => {
    if (!homeRequest) return;
    useUIStore.getState().consumeHomeRequest();
    if (homeRequest.kind === "tab") selectTab(homeRequest.tab);
    else if (homeRequest.kind === "faq") setFaqOpen(true);
    else if (homeRequest.kind === "widgets") openWidgetSettings();
    else onOpenCredits();
  }, [homeRequest, onOpenCredits, openWidgetSettings, selectTab]);
  const moveDraggedWidget = useCallback(
    (target: { kind: "widget"; id: HomeWidgetId } | { kind: "empty"; index: number }) => {
      const source = draggedWidgetIdRef.current;
      const targetKey = target.kind === "widget" ? `widget:${target.id}` : `empty:${target.index}`;
      if (!source || (target.kind === "widget" && source === target.id) || lastDragTargetRef.current === targetKey)
        return;
      lastDragTargetRef.current = targetKey;
      const previousRects = reduceMotion ? null : readHomeWidgetRects();
      flushSync(() => {
        setWidgetLayouts((current) => {
          const slots = current[gridColumns];
          const next = [...slots];
          const from = next.indexOf(source);
          const to = target.kind === "widget" ? next.indexOf(target.id) : target.index;
          if (from < 0 || to < 0) return current;
          if (target.kind === "empty") {
            if (next[to] !== null) return current;
            next[from] = null;
            next[to] = source;
          } else {
            next.splice(from, 1);
            next.splice(to, 0, source);
          }
          return { ...current, [gridColumns]: next };
        });
      });
      animateHomeWidgetReflow(previousRects);
    },
    [gridColumns, reduceMotion],
  );
  const beginWidgetDrag = (id: HomeWidgetId) => {
    draggedWidgetIdRef.current = id;
    setDraggedWidgetId(id);
  };
  const nudgeWidget = useCallback(
    (id: HomeWidgetId, direction: -1 | 1) => {
      setWidgetLayouts((current) => {
        const next = [...current[gridColumns]];
        const from = next.indexOf(id);
        const to = Math.max(0, Math.min(next.length - 1, from + direction));
        if (from < 0 || from === to) return current;
        [next[from], next[to]] = [next[to], next[from]];
        return { ...current, [gridColumns]: next };
      });
    },
    [gridColumns],
  );
  const toggleWidgetVisibility = (id: HomeWidgetId) => {
    const enabling = !visibleWidgets.includes(id);
    const nextVisible = enabling ? [...visibleWidgets, id] : visibleWidgets.filter((widgetId) => widgetId !== id);
    const previousRects = reduceMotion ? null : readHomeWidgetRects();
    flushSync(() => {
      setVisibleWidgets(nextVisible);
      setWidgetLayouts((current) => {
        const next = {} as HomeWidgetLayouts;
        for (const columns of [1, 2, 3, 4] as const) {
          const slots = current[columns].filter((slot) => slot !== id);
          if (enabling) {
            if (id === "recent") slots.unshift(id);
            else {
              const firstAvailable = slots.indexOf(null);
              if (firstAvailable >= 0) slots[firstAvailable] = id;
              else slots.push(id);
            }
          }
          next[columns] = normalizeHomeWidgetSlots(
            slots,
            columns,
            widgetOrderFromSlots(slots),
            nextVisible,
            largeAgentWidgetIds,
          );
        }
        return next;
      });
    });
    animateHomeWidgetReflow(previousRects);
  };
  const deleteCustomWidget = async (widget: HomeCustomWidget) => {
    const confirmed = await showConfirmDialog({
      title: t("home.widgets.deleteTitle", { widget: widget.title }),
      message: t("home.widgets.deleteDescription"),
      confirmLabel: t("home.widgets.delete"),
      cancelLabel: t("chat.delete.dialog.cancel"),
      tone: "destructive",
    });
    if (!confirmed) return;
    await deleteCustomWidgetMutation.mutateAsync(widget.id);
  };
  const beginPointerWidgetDrag = (id: HomeWidgetId, event: ReactPointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (dragPreviewRemovalTimerRef.current !== null) {
      window.clearTimeout(dragPreviewRemovalTimerRef.current);
      dragPreviewRemovalTimerRef.current = null;
    }
    dragPreviewRef.current?.element.remove();
    dragPreviewRef.current = null;
    const widget = event.currentTarget.closest<HTMLElement>("[data-home-widget-id]");
    if (widget) {
      const bounds = widget.getBoundingClientRect();
      const preview = widget.cloneNode(true) as HTMLElement;
      preview.removeAttribute("data-home-widget-id");
      preview.removeAttribute("style");
      preview.querySelector("[data-home-drag-handle]")?.remove();
      for (const element of preview.querySelectorAll<HTMLElement>("[id]")) element.removeAttribute("id");
      preview.setAttribute("aria-hidden", "true");
      preview.setAttribute("inert", "");
      preview.className = "mari-chrome-token-scope mari-home-widget-drag-preview";
      preview.style.width = `${bounds.width}px`;
      preview.style.height = `${bounds.height}px`;
      preview.style.transform = `translate3d(${bounds.left}px, ${bounds.top}px, 0) rotate(0deg) scale(1)`;
      document.body.append(preview);
      dragPreviewRef.current = {
        element: preview,
        offsetX: event.clientX - bounds.left,
        offsetY: event.clientY - bounds.top,
      };
    }
    lastDragTargetRef.current = null;
    document.documentElement.classList.add("mari-home-widget-drag-active");
    beginWidgetDrag(id);
  };
  const movePointerWidgetDrag = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!draggedWidgetIdRef.current) return;
    const preview = dragPreviewRef.current;
    if (preview) {
      const left = event.clientX - preview.offsetX;
      const top = event.clientY - preview.offsetY;
      preview.element.style.transform = `translate3d(${left}px, ${top}px, 0) rotate(0.75deg) scale(1.015)`;
    }
    const scrollContainer = event.currentTarget.closest<HTMLElement>('[data-component="HomeBrowserHub.Content"]');
    if (scrollContainer) {
      const bounds = scrollContainer.getBoundingClientRect();
      if (event.clientY < bounds.top + 48) scrollContainer.scrollBy({ top: -18 });
      if (event.clientY > bounds.bottom - 48) scrollContainer.scrollBy({ top: 18 });
    }
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const widgetTarget = element?.closest<HTMLElement>("[data-home-widget-id]")?.dataset.homeWidgetId as
      HomeWidgetId | undefined;
    if (widgetTarget) {
      moveDraggedWidget({ kind: "widget", id: widgetTarget });
      return;
    }
    const emptyIndex = Number(element?.closest<HTMLElement>("[data-home-empty-slot]")?.dataset.homeEmptySlot);
    if (Number.isInteger(emptyIndex)) moveDraggedWidget({ kind: "empty", index: emptyIndex });
  };
  const endPointerWidgetDrag = (event: ReactPointerEvent<HTMLSpanElement>) => {
    const draggedId = draggedWidgetIdRef.current;
    const preview = dragPreviewRef.current;
    if (!draggedId && !preview) return;
    draggedWidgetIdRef.current = null;
    setDraggedWidgetId(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (preview) {
      const target = draggedId ? document.querySelector<HTMLElement>(`[data-home-widget-id="${draggedId}"]`) : null;
      const bounds = target?.getBoundingClientRect();
      preview.element.style.transition = "transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 150ms ease";
      preview.element.style.opacity = "0";
      if (bounds)
        preview.element.style.transform = `translate3d(${bounds.left}px, ${bounds.top}px, 0) rotate(0deg) scale(1)`;
      dragPreviewRemovalTimerRef.current = window.setTimeout(() => {
        preview.element.remove();
        if (dragPreviewRef.current === preview) dragPreviewRef.current = null;
        dragPreviewRemovalTimerRef.current = null;
      }, 190);
    }
    lastDragTargetRef.current = null;
    document.documentElement.classList.remove("mari-home-widget-drag-active");
  };
  const widgetLabel = (id: HomeWidgetId) => {
    const agentWidget = agentWidgetsById.get(id);
    if (agentWidget) return agentWidget.label;
    const customWidget = customWidgetsById.get(id);
    return customWidget?.title ?? t(HOME_WIDGET_MANAGER_LABEL_KEYS[id as BuiltInHomeWidgetId].name);
  };
  // Keyboard moves say where the widget went (QC panel 7, p7-15): the arrows moved it without a word.
  const nudgeWidgetAloud = (id: HomeWidgetId, direction: -1 | 1) => {
    const slots = widgetLayouts[gridColumns];
    const from = slots.indexOf(id);
    const to = Math.max(0, Math.min(slots.length - 1, from + direction));
    nudgeWidget(id, direction);
    const next = [...slots];
    if (from >= 0 && from !== to) [next[from], next[to]] = [next[to], next[from]];
    const shown = next.filter(
      (slot): slot is HomeWidgetId => !!slot && availableWidgetIds.includes(slot) && visibleWidgets.includes(slot),
    );
    const position = shown.indexOf(id) + 1;
    if (position > 0) announce(t("home.widgets.moved", { widget: widgetLabel(id), position, total: shown.length }));
  };
  const widgetManagerLabel = (id: HomeWidgetId) => {
    const agentWidget = agentWidgetsById.get(id);
    if (agentWidget) return t("home.widgets.managerLabel", { name: agentWidget.ownerName, purpose: agentWidget.label });
    const customWidget = customWidgetsById.get(id);
    if (customWidget) {
      return t("home.widgets.managerLabel", {
        name: t("home.widgets.customEyebrow"),
        purpose: customWidget.title,
      });
    }
    const labelKeys = HOME_WIDGET_MANAGER_LABEL_KEYS[id as BuiltInHomeWidgetId];
    return t("home.widgets.managerLabel", {
      name: t(labelKeys.name),
      purpose: t(labelKeys.purpose),
    });
  };
  const widgetFrameProps = (id: HomeWidgetId) => ({
    id,
    size: agentWidgetsById.get(id)?.size,
    accent: agentWidgetsById.get(id)?.accent,
    surface: agentWidgetsById.get(id)?.surface,
    order: activeWidgetSlots.indexOf(id),
    placement: activeWidgetPlacements[activeWidgetSlots.indexOf(id)],
    visible: availableWidgetIds.includes(id) && visibleWidgets.includes(id),
    dragging: draggedWidgetId === id,
    onPointerDragStart: beginPointerWidgetDrag,
    onPointerDragMove: movePointerWidgetDrag,
    onPointerDragEnd: endPointerWidgetDrag,
    onKeyboardMove: nudgeWidgetAloud,
    dragLabel: t("home.widgets.drag", { widget: widgetLabel(id) }),
    dragHint: t("home.widgets.dragKeys"),
  });
  const renderWidgetManagerRow = (id: HomeWidgetId, index: number) => {
    const enabled = visibleWidgets.includes(id);
    const label = widgetManagerLabel(id);
    const customWidget = customWidgetsById.get(id);
    const tones = [
      HOME_MODULE_ACCENTS.accent,
      HOME_MODULE_ACCENTS.cyan,
      HOME_MODULE_ACCENTS.orange,
      HOME_MODULE_ACCENTS.violet,
    ] as const;
    const tone = tones[index % tones.length];
    return (
      <div
        key={id}
        className="flex min-h-12 items-center gap-3 rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--card)_90%,var(--accent))] px-3 py-2"
      >
        <span
          className="grid h-8 w-8 shrink-0 grid-cols-2 gap-0.5 rounded-lg border border-[color-mix(in_srgb,var(--widget-tone)_42%,var(--border))] bg-[color-mix(in_srgb,var(--widget-tone)_13%,var(--card))] p-1.5"
          style={{ "--widget-tone": tone } as CSSProperties}
          aria-hidden="true"
        >
          <i className="rounded-[0.12rem] bg-[var(--mari-mode-conversation)]" />
          <i className="rounded-[0.12rem] bg-[var(--mari-mode-roleplay)]" />
          <i className="rounded-[0.12rem] bg-[var(--mari-home-pink)]" />
          <i className="rounded-[0.12rem] bg-[var(--widget-tone)]" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-[var(--foreground)]">{label}</span>
        {customWidget ? (
          <button
            type="button"
            onClick={() => {
              updateCustomWidgetMutation.reset();
              setEditingCustomWidget(customWidget);
            }}
            aria-label={t("home.widgets.editLabel", { widget: customWidget.title })}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
          >
            <Pencil size="1rem" />
          </button>
        ) : null}
        {customWidget ? (
          <button
            type="button"
            onClick={() => void deleteCustomWidget(customWidget)}
            disabled={deleteCustomWidgetMutation.isPending}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--secondary)] text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--destructive)] disabled:opacity-50"
            aria-label={t("home.widgets.deleteLabel", { widget: label })}
            title={t("home.widgets.deleteLabel", { widget: label })}
          >
            <Trash2 size="1rem" />
          </button>
        ) : null}
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={t(enabled ? "home.widgets.hide" : "home.widgets.show", { widget: label })}
          onClick={() => toggleWidgetVisibility(id)}
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-[background-color,color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)] active:scale-95",
            enabled
              ? "border-[color-mix(in_srgb,var(--marinara-app-accent-solid)_48%,var(--border))] bg-[color-mix(in_srgb,var(--marinara-app-accent-solid)_16%,var(--card))] text-[var(--marinara-app-accent-solid)]"
              : "border-[var(--border)] bg-[var(--secondary)] text-[var(--muted-foreground)]",
          )}
        >
          {enabled ? <Eye size="1rem" /> : <EyeOff size="1rem" />}
        </button>
      </div>
    );
  };
  const trackHomeAction = (event: AchievementEvent) => {
    void trackAchievementEvent(event, { keepalive: true })
      .catch(() => undefined)
      .finally(() => void queryClient.invalidateQueries({ queryKey: achievementKeys.all }));
  };
  return (
    <div
      data-mari-part="home"
      className="mari-chrome-token-scope relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--background)]"
      data-component="HomeBrowserHub"
      data-home-tab={activeTab}
    >
      <div
        className={cn(
          "mari-home-page flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--marinara-home-page-wash)]",
          !browserFullscreen && "border border-[var(--border)]/75 shadow-2xl shadow-black/25 sm:rounded-xl",
        )}
        data-uw-continue={continueShown ? "" : undefined}
        data-browser-fullscreen={browserFullscreen ? "" : undefined}
      >
        {/* UI overhaul: the browser chrome (brand, address bar, Home tab strip, bookmarks) is replaced by the top tab bar. */}
        {overhaulActive ? null : (
          <header
            hidden={browserFullscreen}
            className="mari-home-browser-chrome relative z-40 shrink-0 border-b border-[var(--marinara-topbar-border)] bg-[var(--marinara-topbar-surface)] shadow-[0_8px_28px_-26px_rgba(0,0,0,0.8)] backdrop-blur-sm"
          >
            <div className="mari-home-browser-tab-row relative flex h-10 min-w-0 items-end gap-1 border-b border-[var(--border)]/45 px-2 sm:gap-2 sm:px-3">
              <div
                className="relative z-10 flex shrink-0 self-center items-center gap-2 pr-1 sm:pr-3"
                data-component="HomeBrowserHub.Brand"
              >
                <img
                  src="/logo-splash.gif"
                  alt=""
                  data-component="HomeBrowserHub.AnimatedLogo"
                  className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_0_10px_color-mix(in_srgb,var(--marinara-app-accent-solid)_28%,transparent)]"
                />
                <div className="hidden min-w-0 sm:block">
                  <MarinaraWordmark className="block text-xs leading-none" />
                  <span className="mt-0.5 block text-[0.5rem] font-semibold tracking-[0.14em] text-[var(--muted-foreground)]">
                    {versionLabel}
                  </span>
                </div>
              </div>
              {/* #5743: a SIBLING of the tab list, never a child - a tablist may
only contain tabs, and two independent reviews flagged the
nesting. In the phone shell (portrait or landscape) this is the
only way to the bookmarks, and only on the Home tab. */}
              {mobileShell && activeTab === "home" ? (
                <button
                  ref={mobileBookmarksTriggerRef}
                  type="button"
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-t-lg border border-b-0 border-transparent text-[var(--primary)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-app-accent-solid)]",
                    mobileBookmarksOpen && "bg-[var(--accent)]",
                  )}
                  aria-label={t("home.browser.bookmarksCompact")}
                  title={t("home.browser.bookmarksCompact")}
                  aria-expanded={mobileBookmarksOpen}
                  aria-controls="marinara-mobile-bookmarks"
                  onClick={() => {
                    setTabMenuOpen(false);
                    setMobileBookmarksOpen((open) => !open);
                  }}
                  data-component="HomeBrowserHub.MobileBookmarksTrigger"
                >
                  <Bookmark size="1rem" aria-hidden="true" />
                </button>
              ) : null}
              <div
                ref={tabStripRef}
                className={cn("flex min-w-0 flex-1 items-end gap-0.5", !mobileShell && "sm:gap-1")}
                data-component="HomeBrowserHub.TabStrip"
                data-tabs-collapsed={tabsCollapsed ? "" : undefined}
              >
                <div
                  ref={tabListRef}
                  className={cn(
                    "flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto overflow-y-hidden",
                    !mobileShell && "sm:gap-1",
                  )}
                  role="tablist"
                  aria-label={t("home.browser.tabsLabel")}
                  data-component="HomeBrowserHub.TabList"
                >
                  <button
                    id={homeBrowserTabId("home")}
                    type="button"
                    role="tab"
                    aria-controls={HOME_BROWSER_PANEL_ID}
                    aria-label={t("home.browser.homeTab")}
                    aria-selected={activeTab === "home"}
                    onClick={() => selectTab("home")}
                    className={cn(
                      "flex min-h-9 min-w-0 items-center justify-center rounded-t-lg border border-b-0 text-[0.65rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mari-mode-conversation)]",
                      !mobileShell && "sm:min-w-[6.5rem] sm:w-auto sm:flex-none sm:gap-1.5 sm:px-3 sm:text-xs",
                      activeTab === "home" ? "min-w-[6.5rem] flex-1 gap-1 px-2" : "w-9 flex-none gap-0 px-0",
                      activeTab === "home"
                        ? "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]"
                        : "border-transparent text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                    )}
                  >
                    <img src="/home/tab-icons/home.png" alt="" className="h-[1.125rem] w-[1.125rem] object-contain" />
                    <span className={cn("min-w-0 truncate", activeTab === "home" || !mobileShell ? "block" : "hidden")}>
                      {t("home.browser.homeTab")}
                    </span>
                  </button>
                  {/* Folded, the row keeps Home and the open tab; the menu holds the rest. */}
                  {!tabsCollapsed || activeTab === "professor" ? (
                    <button
                      id={homeBrowserTabId("professor")}
                      type="button"
                      role="tab"
                      aria-controls={HOME_BROWSER_PANEL_ID}
                      aria-label={t("home.browser.professorTab")}
                      aria-selected={activeTab === "professor"}
                      onClick={openProfessor}
                      className={cn(
                        "flex min-h-9 min-w-0 items-center justify-center rounded-t-lg border border-b-0 text-[0.65rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
                        !mobileShell && "sm:min-w-[6.5rem] sm:w-auto sm:flex-none sm:gap-1.5 sm:px-3 sm:text-xs",
                        activeTab === "professor" ? "min-w-[6.5rem] flex-1 gap-1 px-2" : "w-9 flex-none gap-0 px-0",
                        activeTab === "professor"
                          ? "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]"
                          : "border-transparent text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                      )}
                    >
                      <img
                        src={mariPoses.head}
                        {...mariImgLoading(MARI_ASSET_TIER.poses.head)}
                        width={16}
                        height={16}
                        alt=""
                        className="h-4 w-4 rounded-sm object-cover"
                      />
                      <span
                        className={cn(
                          "min-w-0 truncate",
                          activeTab === "professor" || !mobileShell ? "block" : "hidden",
                        )}
                      >
                        {t("home.browser.professorTab")}
                      </span>
                    </button>
                  ) : null}
                  {localizedBrowserPackages.map(({ item, display }) => {
                    const tab = display.homeBrowserTab;
                    const tabActive = activeTab === item.id;
                    if (tabsCollapsed && !tabActive) return null;
                    const hasUnreadRefresh = item.id === "noodle" && noodleRefreshUnread;
                    const activityDescriptionId = `${homeBrowserTabId(item.id)}-activity`;
                    return (
                      <button
                        key={item.id}
                        id={homeBrowserTabId(item.id)}
                        type="button"
                        role="tab"
                        aria-controls={HOME_BROWSER_PANEL_ID}
                        aria-label={tab?.ariaLabel ?? tab?.label ?? display.name}
                        aria-describedby={hasUnreadRefresh ? activityDescriptionId : undefined}
                        aria-selected={tabActive}
                        onClick={() => selectTab(item.id)}
                        className={cn(
                          "relative flex min-h-9 min-w-0 items-center justify-center rounded-t-lg border border-b-0 text-[0.65rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
                          !mobileShell && "sm:min-w-[6.5rem] sm:w-auto sm:flex-none sm:gap-1.5 sm:px-3 sm:text-xs",
                          tabActive ? "min-w-[6.5rem] flex-1 gap-1 px-2" : "w-9 flex-none gap-0 px-0",
                          tabActive
                            ? "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)]"
                            : "border-transparent text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                        )}
                      >
                        <BrowserPackageTabIcon packageId={item.id} version={item.version} iconPaths={tab?.iconPaths} />
                        <span className={cn("min-w-0 truncate", tabActive || !mobileShell ? "block" : "hidden")}>
                          {tab?.label ?? display.name}
                        </span>
                        {hasUnreadRefresh ? (
                          <span
                            id={activityDescriptionId}
                            aria-label={t("home.browser.newTimelineRefresh")}
                            data-component="HomeBrowserHub.NoodleRefreshBadge"
                            className="mari-chrome-accent-tile mari-accent-animated absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.58rem] font-black leading-none ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]"
                          >
                            <span aria-hidden="true">1</span>
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                {/* A sibling of the tab list, like the bookmarks button: a tablist may only contain tabs. */}
                {showTabMenu ? (
                  <button
                    ref={tabMenuTriggerRef}
                    type="button"
                    className={cn(
                      tabsCollapsed ? "relative" : "absolute",
                      "flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-t-lg border border-b-0 border-transparent transition-colors hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-app-accent-solid)]",
                      tabMenuOpen && "bg-[var(--accent)]",
                    )}
                    aria-label={t("home.browser.tabMenu")}
                    title={t("home.browser.tabMenu")}
                    aria-expanded={tabMenuOpen}
                    aria-controls={HOME_BROWSER_TAB_MENU_ID}
                    aria-describedby={noodleRefreshUnread ? HOME_BROWSER_TAB_MENU_ACTIVITY_ID : undefined}
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      setTabMenuOpen((open) => !open);
                    }}
                    data-component="HomeBrowserHub.TabMenuTrigger"
                  >
                    <span aria-hidden="true" className="flex items-center gap-[3px]">
                      {HOME_TAB_MENU_TONES.map((color) => (
                        <span key={color} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                      ))}
                    </span>
                    {noodleRefreshUnread ? (
                      <span
                        id={HOME_BROWSER_TAB_MENU_ACTIVITY_ID}
                        aria-label={t("home.browser.newTimelineRefresh")}
                        className="mari-chrome-accent-tile mari-accent-animated absolute right-0 top-0 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-[0.5rem] font-black leading-none ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]"
                      >
                        <span aria-hidden="true">1</span>
                      </span>
                    ) : null}
                  </button>
                ) : null}
                {/* Right after its trigger, so the keyboard reaches the entries next. */}
                <AnimatePresence initial={false}>
                  {showTabMenu && tabMenuOpen ? (
                    <motion.div
                      ref={tabMenuRef}
                      id={HOME_BROWSER_TAB_MENU_ID}
                      initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute z-50 left-2 right-2 top-[calc(100%+0.35rem)] grid max-h-[calc(100dvh-8rem)] gap-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--card)_96%,var(--background))] p-1.5 shadow-[0_22px_60px_-24px_rgba(0,0,0,0.72)] ring-1 ring-[color-mix(in_srgb,var(--foreground)_7%,transparent)] sm:left-auto sm:w-72"
                      data-component="HomeBrowserHub.TabMenu"
                    >
                      <MobileBrowserBookmark
                        onClick={() => pickFromTabMenu("professor")}
                        icon={
                          <img
                            src={mariPoses.head}
                            {...mariImgLoading(MARI_ASSET_TIER.poses.head)}
                            width={16}
                            height={16}
                            alt=""
                            className="h-4 w-4 rounded-sm object-cover"
                          />
                        }
                        tone={HOME_TAB_MENU_TONES[0]}
                        current={activeTab === "professor"}
                      >
                        {t("home.browser.professorTab")}
                      </MobileBrowserBookmark>
                      {localizedBrowserPackages.map(({ item, display }, index) => {
                        const tab = display.homeBrowserTab;
                        return (
                          <MobileBrowserBookmark
                            key={item.id}
                            onClick={() => pickFromTabMenu(item.id)}
                            icon={
                              <BrowserPackageTabIcon
                                packageId={item.id}
                                version={item.version}
                                iconPaths={tab?.iconPaths}
                              />
                            }
                            tone={HOME_TAB_MENU_TONES[(index + 1) % HOME_TAB_MENU_TONES.length]!}
                            current={activeTab === item.id}
                          >
                            {tab?.label ?? display.name}
                            {item.id === "noodle" && noodleRefreshUnread ? (
                              <span className="mari-chrome-accent-tile mari-accent-animated ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 align-middle text-[0.58rem] font-black leading-none ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]">
                                <span aria-hidden="true">1</span>
                                <span className="sr-only">{t("home.browser.newTimelineRefresh")}</span>
                              </span>
                            ) : null}
                          </MobileBrowserBookmark>
                        );
                      })}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>

            {showHomeBrowserAddressBar && !mobileShell ? (
              <div
                className="mari-home-browser-address-row flex h-8 shrink-0 items-center gap-1.5 px-2 py-0.5 sm:h-10 sm:gap-2 sm:px-3"
                data-component="HomeBrowserHub.AddressRow"
              >
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => selectTab("home")}
                    disabled={activeTab === "home"}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mari-mode-conversation)] disabled:opacity-30"
                    aria-label={t("home.browser.back")}
                  >
                    <ArrowLeft size="0.9rem" />
                  </button>
                  <button
                    type="button"
                    disabled
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] opacity-30"
                    aria-label={t("home.browser.forward")}
                  >
                    <ArrowRight size="0.9rem" />
                  </button>
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] opacity-70"
                    data-component="HomeBrowserHub.DecorativeRefresh"
                  >
                    <RefreshCw size="0.88rem" />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => useUIStore.getState().setOmnibarOpen(true)}
                  className="mari-home-browser-address flex h-7 min-w-0 flex-1 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--marinara-app-accent-solid)_44%,var(--border))] px-2.5 text-left shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent),0_0_18px_-14px_var(--marinara-app-accent-solid)] sm:h-9 sm:px-3"
                  aria-label={t("home.browser.searchLabel", { mod: formatShortcutKey("Mod") })}
                  title={t("home.browser.addressLabel", { address })}
                  data-component="HomeBrowserHub.Address"
                  data-tour="home-address"
                >
                  <img
                    src="/favicon.png"
                    alt=""
                    className="h-[0.9rem] w-[0.9rem] shrink-0 object-contain sm:h-[1.05rem] sm:w-[1.05rem]"
                  />
                  <span className="truncate font-mono text-[0.67rem] text-[var(--foreground)] sm:text-[0.72rem]">
                    {address}
                  </span>
                  <kbd
                    className="ml-auto shrink-0 rounded border border-[var(--border)] bg-[var(--secondary)]/60 px-1 py-0.5 font-sans text-[0.6rem] text-[var(--muted-foreground)]"
                    aria-hidden="true"
                  >
                    {formatShortcutKey("Mod", isApplePlatform())}
                    {isApplePlatform() ? null : "+"}
                    {formatShortcutKey("K", isApplePlatform())}
                  </kbd>
                </button>
              </div>
            ) : null}

            {activeTab === "home" && !mobileShell ? (
              <nav
                className="flex min-h-8 items-center border-t border-[var(--border)]/45 px-2 sm:min-h-9 sm:px-3"
                aria-label={t("home.browser.bookmarksLabel")}
              >
                <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
                  <BrowserBookmark
                    href="https://discord.com/invite/KdAkTg94ME"
                    onClick={() => trackHomeAction("discord_clicked")}
                    icon={<img src={discordIcon} alt="" className="h-4 w-4 object-contain" />}
                    tone="#5865F2"
                  >
                    {t("home.browser.bookmarks.discord")}
                  </BrowserBookmark>
                  {RUNS_ON_PHONE ? null : (
                    <BrowserBookmark
                      href="https://ko-fi.com/marinara_spaghetti"
                      onClick={() => trackHomeAction("kofi_clicked")}
                      icon={<img src="/home/tab-icons/kofi.png" alt="" className="h-4 w-4 object-contain" />}
                      tone="#ff6433"
                    >
                      {t("home.actions.support")}
                    </BrowserBookmark>
                  )}
                  <BrowserBookmark
                    onClick={() => {
                      trackHomeAction("credits_viewed");
                      onOpenCredits();
                    }}
                    icon={<img src="/home/tab-icons/credits.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.orange}
                  >
                    {t("home.actions.credits")}
                  </BrowserBookmark>
                  <BrowserBookmark
                    onClick={() => useUIStore.getState().openModal("docs-viewer")}
                    icon={<img src="/home/tab-icons/documentation.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.cyan}
                    tourTarget="home-documentation"
                  >
                    {t("home.actions.documentation")}
                  </BrowserBookmark>
                  <BrowserBookmark
                    onClick={() => useUIStore.getState().setHasCompletedOnboarding(false)}
                    icon={<img src="/home/tab-icons/tutorial.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.orange}
                    tourTarget="home-tutorial"
                  >
                    {t("home.browser.bookmarks.tutorial")}
                  </BrowserBookmark>
                  <BrowserBookmark
                    onClick={() => setFaqOpen(true)}
                    icon={<img src="/home/tab-icons/faq.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.accent}
                    tourTarget="home-faq"
                  >
                    {t("home.browser.faqTab")}
                  </BrowserBookmark>
                  {canReportProblem() ? (
                    <BrowserBookmark
                      onClick={() => useUIStore.getState().openModal("report-problem")}
                      icon={<img src="/home/tab-icons/report.svg" alt="" className="h-4 w-4 object-contain" />}
                      tone={HOME_MODULE_ACCENTS.pink}
                    >
                      {t("reportProblem.title")}
                    </BrowserBookmark>
                  ) : null}
                  {achievementsEnabled ? (
                    <BrowserBookmark
                      onClick={() => setAchievementsOpen(true)}
                      icon={<img src="/home/tab-icons/achievements.png" alt="" className="h-4 w-4 object-contain" />}
                      tone={HOME_MODULE_ACCENTS.orange}
                    >
                      {t("home.browser.achievements")}
                    </BrowserBookmark>
                  ) : null}
                  <BrowserBookmark
                    onClick={openWidgetSettings}
                    icon={<img src="/home/tab-icons/widgets.svg" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.violet}
                    tourTarget="home-widgets"
                  >
                    {t("home.browser.widgets")}
                  </BrowserBookmark>
                </div>
              </nav>
            ) : null}

            <AnimatePresence initial={false}>
              {mobileShell && mobileBookmarksOpen && activeTab === "home" ? (
                <motion.div
                  ref={mobileBookmarksRef}
                  id="marinara-mobile-bookmarks"
                  initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-2 right-2 top-[calc(100%+0.35rem)] grid max-h-[calc(100dvh-8rem)] gap-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--card)_96%,var(--background))] p-1.5 shadow-[0_22px_60px_-24px_rgba(0,0,0,0.72)] ring-1 ring-[color-mix(in_srgb,var(--foreground)_7%,transparent)] sm:right-auto sm:w-72"
                  data-component="HomeBrowserHub.MobileBookmarksMenu"
                  data-bookmarks-motion="slide"
                >
                  <MobileBrowserBookmark
                    href="https://discord.com/invite/KdAkTg94ME"
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      trackHomeAction("discord_clicked");
                    }}
                    icon={<img src={discordIcon} alt="" className="h-4 w-4 object-contain" />}
                    tone="#5865F2"
                  >
                    {t("home.browser.bookmarks.discord")}
                  </MobileBrowserBookmark>
                  {RUNS_ON_PHONE ? null : (
                    <MobileBrowserBookmark
                      href="https://ko-fi.com/marinara_spaghetti"
                      onClick={() => {
                        setMobileBookmarksOpen(false);
                        trackHomeAction("kofi_clicked");
                      }}
                      icon={<img src="/home/tab-icons/kofi.png" alt="" className="h-4 w-4 object-contain" />}
                      tone="#ff6433"
                    >
                      {t("home.actions.support")}
                    </MobileBrowserBookmark>
                  )}
                  <MobileBrowserBookmark
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      trackHomeAction("credits_viewed");
                      onOpenCredits();
                    }}
                    icon={<img src="/home/tab-icons/credits.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.orange}
                  >
                    {t("home.actions.credits")}
                  </MobileBrowserBookmark>
                  <MobileBrowserBookmark
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      useUIStore.getState().openModal("docs-viewer");
                    }}
                    icon={<img src="/home/tab-icons/documentation.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.cyan}
                  >
                    {t("home.actions.documentation")}
                  </MobileBrowserBookmark>
                  <MobileBrowserBookmark
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      useUIStore.getState().setHasCompletedOnboarding(false);
                    }}
                    icon={<img src="/home/tab-icons/tutorial.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.orange}
                  >
                    {t("home.browser.bookmarks.tutorial")}
                  </MobileBrowserBookmark>
                  <MobileBrowserBookmark
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      setFaqOpen(true);
                    }}
                    icon={<img src="/home/tab-icons/faq.png" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.accent}
                  >
                    {t("home.browser.faqTab")}
                  </MobileBrowserBookmark>
                  {canReportProblem() ? (
                    <MobileBrowserBookmark
                      onClick={() => {
                        setMobileBookmarksOpen(false);
                        useUIStore.getState().openModal("report-problem");
                      }}
                      icon={<img src="/home/tab-icons/report.svg" alt="" className="h-4 w-4 object-contain" />}
                      tone={HOME_MODULE_ACCENTS.pink}
                    >
                      {t("reportProblem.title")}
                    </MobileBrowserBookmark>
                  ) : null}
                  {achievementsEnabled ? (
                    <MobileBrowserBookmark
                      onClick={() => {
                        setMobileBookmarksOpen(false);
                        setAchievementsOpen(true);
                      }}
                      icon={<img src="/home/tab-icons/achievements.png" alt="" className="h-4 w-4 object-contain" />}
                      tone={HOME_MODULE_ACCENTS.orange}
                    >
                      {t("home.browser.achievements")}
                    </MobileBrowserBookmark>
                  ) : null}
                  <MobileBrowserBookmark
                    onClick={() => {
                      setMobileBookmarksOpen(false);
                      openWidgetSettings();
                    }}
                    icon={<img src="/home/tab-icons/widgets.svg" alt="" className="h-4 w-4 object-contain" />}
                    tone={HOME_MODULE_ACCENTS.violet}
                  >
                    {t("home.browser.widgets")}
                  </MobileBrowserBookmark>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </header>
        )}

        {/* One <main> per page: the app's own; this is its tab panel (QC Nov 22 K16). */}
        <div
          id={HOME_BROWSER_PANEL_ID}
          ref={contentRef}
          role="tabpanel"
          aria-labelledby={homeBrowserTabId(activeTab)}
          tabIndex={0}
          className={cn("min-h-0 flex-1", activeTab === "professor" ? "overflow-hidden" : "overflow-y-auto")}
          data-component="HomeBrowserHub.Content"
          data-home-package-view={activeTab !== "home" && activeTab !== "professor" ? "" : undefined}
        >
          {activeTab !== "home" && activeTab !== "professor" ? (
            <CapabilityElement
              key={activeTab}
              packageId={activeTab}
              view="browser"
              className="block h-full min-h-0 w-full"
              onHostError={() => setFullscreenPackageId(null)}
              capabilityProps={{
                style: { display: "block", width: "100%", height: "100%" },
                browserFullscreen: {
                  active: browserFullscreen,
                  setActive: setBrowserFullscreen,
                  enterLabel: t("home.browser.enterFullscreen"),
                  exitLabel: t("home.browser.exitFullscreen"),
                },
                conversationTimeZone,
                debugMode,
                onClose: () => selectTab("home"),
                reviewImagePromptsBeforeSend,
                focusPostId: focusedPackagePost?.packageId === activeTab ? focusedPackagePost.postId : null,
                onFocusPostHandled: () =>
                  setFocusedPackagePost((current) => (current === focusedPackagePost ? null : current)),
                // Capability API 1.66: a package with the `scenes` permission starts scenes from its own
                // threads and is shown the thread a scene came back to. The host binds the package id.
                focusSceneOriginId: sceneOriginFocus?.packageId === activeTab ? sceneOriginFocus.originId : null,
                onFocusSceneOriginHandled: () => {
                  if (useUIStore.getState().sceneOriginFocus === sceneOriginFocus) setSceneOriginFocus(null);
                },
                startScene: (options: {
                  originId: string;
                  prompt?: string;
                  planHint?: string | null;
                  plan?: SceneFullPlan | null;
                  data?: Record<string, unknown> | null;
                  initiatorCharacterId?: string | null;
                  initiatorName?: string | null;
                }) =>
                  startSceneWithPromptPreferences({
                    packageOrigin: { packageId: activeTab, originId: String(options?.originId ?? "") },
                    prompt: typeof options?.prompt === "string" ? options.prompt : "",
                    planHint: typeof options?.planHint === "string" ? options.planHint : null,
                    plan: options?.plan && typeof options.plan === "object" ? options.plan : null,
                    packageData: options?.data && typeof options.data === "object" ? options.data : null,
                    initiatorCharId:
                      typeof options?.initiatorCharacterId === "string" ? options.initiatorCharacterId : null,
                    initiatorCharName: typeof options?.initiatorName === "string" ? options.initiatorName : null,
                  }).then((response) => (response ? { chatId: response.chatId } : null)),
                // Go to a chat, such as the scene a package thread is waiting on.
                openChat: (chatId: string) => {
                  if (typeof chatId === "string" && chatId) useChatStore.getState().setActiveChatId(chatId);
                },
                // Capability API 1.67: open a character in the editor, such as on the tab with a field
                // the package reads.
                openCharacter: (characterId: string, options?: { tab?: string }) => {
                  if (typeof characterId !== "string" || !characterId) return;
                  useUIStore.getState().openCharacterDetail(characterId, {
                    initialTab: typeof options?.tab === "string" ? options.tab : undefined,
                  });
                },
                // Capability API 1.386: open a connection in the editor. Back returns to this tab, which the
                // store remembers while the desktop shell unmounts Home.
                openConnection: (connectionId: string) => {
                  if (typeof connectionId !== "string" || !connectionId) return;
                  // A retained callback cannot act for a package that is no longer the active tab.
                  if (activeBrowserPackageIdRef.current !== activeTab) return;
                  useUIStore.getState().openConnectionDetail(connectionId);
                },
              }}
            />
          ) : activeTab === "professor" ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--muted-foreground)]">
              {t("home.browser.professorOpening", "Opening Professor Mari...")}
            </div>
          ) : (
            <div
              ref={homePageRef}
              className="relative min-h-full overflow-hidden bg-[radial-gradient(circle_at_12%_8%,color-mix(in_srgb,var(--mari-mode-conversation)_14%,transparent),transparent_27%),radial-gradient(circle_at_87%_12%,color-mix(in_srgb,var(--mari-home-pink)_14%,transparent),transparent_29%),radial-gradient(circle_at_72%_76%,color-mix(in_srgb,var(--mari-mode-roleplay)_8%,transparent),transparent_28%),var(--background)]"
              data-component="HomeBrowserHub.HomePage"
            >
              <HomeStarfield />
              <div className="relative z-[1] w-full p-[clamp(0.65rem,1vw,1.25rem)] pb-[calc(clamp(0.65rem,1vw,1.25rem)+var(--mari-bottom-clearance))]">
                <section
                  ref={heroRef}
                  className="mari-home-hero relative flex min-w-0 flex-col items-center gap-2 px-[clamp(0.35rem,0.8vw,0.9rem)] pb-[clamp(0.7rem,1.1vw,1rem)] pt-[clamp(0.4rem,0.7vw,0.7rem)] text-center"
                  data-tour="home-hub"
                >
                  {/* Painted only while a seasonal theme is on (styles/themes/seasonal-*.css). */}
                  <div className="mari-seasonal-home" aria-hidden="true">
                    <span className="mari-seasonal-home__sky" />
                    <span className="mari-seasonal-home__sky" />
                    <span className="mari-seasonal-home__sky" />
                    <span className="mari-seasonal-home__ground" />
                  </div>
                  <div className="min-w-0 max-w-5xl">
                    <div className="flex min-w-0 flex-col items-center">
                      <img
                        src="/logo-home.webp"
                        width={160}
                        height={128}
                        alt=""
                        aria-hidden="true"
                        className="mb-1 h-[clamp(1.8rem,2.4vw,2.35rem)] w-auto object-contain"
                      />
                      <MarinaraWordmark className="block truncate text-[clamp(1.35rem,1.9vw,2.15rem)] leading-none" />
                      <span className="mt-1 block text-[0.5625rem] font-semibold tracking-[0.14em] text-[var(--muted-foreground)]">
                        {versionLabel}
                      </span>
                    </div>
                    <h1 className="mt-1.5 text-[clamp(1.15rem,1.6vw,1.7rem)] font-black tracking-tight text-[var(--foreground)]">
                      {t("home.hero.title")}
                    </h1>
                    <p className="mx-auto mt-1 text-[clamp(0.75rem,0.8vw,0.875rem)] leading-snug text-[var(--muted-foreground)]">
                      {t("home.hero.description")}
                    </p>
                  </div>
                  {/* New layout: the five hero buttons wrap as one group, never three on one row and two on
the next (audit T14). The classic layout keeps its own structure (display: contents). */}
                  <div className={overhaulActive ? "ov-home-hero-buttons" : "contents"}>
                    <div
                      ref={homeModesRef}
                      className={overhaulActive ? "ov-home-modes" : "grid w-full max-w-md grid-cols-3 gap-2"}
                      aria-label={t("home.shortcuts.label")}
                    >
                      <HomeNewChatLauncher
                        mode="conversation"
                        className={homeLauncherClass}
                        ariaLabel={t("home.shortcuts.newConversation")}
                      >
                        <ShortcutIcon tone={HOME_CHAT_MODE_ACCENTS.conversation}>
                          <ChatModeIcon mode="conversation" size="1rem" className="mari-rgb-static-icon" />
                        </ShortcutIcon>
                        <span className="text-[0.65rem] font-bold text-[var(--foreground)] sm:text-xs">
                          {t("home.recentChats.mode.conversation")}
                        </span>
                      </HomeNewChatLauncher>
                      <HomeNewChatLauncher
                        mode="roleplay"
                        className={homeLauncherClass}
                        ariaLabel={t("home.shortcuts.newRoleplay")}
                      >
                        <ShortcutIcon tone={HOME_CHAT_MODE_ACCENTS.roleplay}>
                          <ChatModeIcon mode="roleplay" size="1rem" className="mari-rgb-static-icon" />
                        </ShortcutIcon>
                        <span className="text-[0.65rem] font-bold text-[var(--foreground)] sm:text-xs">
                          {t("home.recentChats.mode.roleplay")}
                        </span>
                      </HomeNewChatLauncher>
                      <HomeNewChatLauncher
                        mode="game"
                        className={homeLauncherClass}
                        ariaLabel={t("home.shortcuts.newGame")}
                      >
                        <ShortcutIcon tone={HOME_CHAT_MODE_ACCENTS.game}>
                          <ChatModeIcon mode="game" size="1rem" className="mari-rgb-static-icon" />
                        </ShortcutIcon>
                        <span className="text-[0.65rem] font-bold text-[var(--foreground)] sm:text-xs">
                          {t("home.recentChats.mode.game")}
                        </span>
                      </HomeNewChatLauncher>
                    </div>
                    {/* Outside the launchers: a button can't sit inside another, and it would cover the Game button. */}
                    {noChatModel && !overhaulActive && (
                      <button
                        type="button"
                        onClick={() => openAddConnection()}
                        className="mari-chrome-control mt-2 flex min-h-11 w-fit items-center justify-center gap-2 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-4 py-2 text-xs font-semibold text-[var(--foreground)] sm:min-h-9"
                      >
                        <Plug size="0.875rem" aria-hidden="true" />
                        {t("home.connectModel.cta")}
                      </button>
                    )}
                    {overhaulActive ? (
                      <div className="ov-home-hero-actions" ref={heroActionsRef}>
                        {/* Same button as its siblings (height, shape, type), so it lines up in the row in every theme. */}
                        {noChatModel && (
                          <button type="button" className="ov-btn ov-home-connect" onClick={() => openAddConnection()}>
                            <Plug size={14} aria-hidden="true" />
                            {t("home.connectModel.cta")}
                          </button>
                        )}
                        <HomeIntroductionReminder />
                        {/* Where characters come from, for someone with none yet (new-user panel CA-1). */}
                        <button type="button" className="ov-btn" onClick={() => useUIStore.getState().openBotBrowser()}>
                          <Globe size={14} aria-hidden="true" />
                          {t("home.findCharacters")}
                        </button>
                        {/* Her symbol from her tab, like the icons on its siblings (mobile QC m3 P1). */}
                        <button type="button" className="ov-btn" onClick={openProfessor}>
                          <GraduationCap size={14} aria-hidden="true" />
                          {t("home.browser.professorTab")}
                        </button>
                        {localizedBrowserPackages.map(({ item, display }) => (
                          <button
                            key={item.id}
                            type="button"
                            className="ov-btn"
                            onClick={() => useOverhaulStore.getState().openApp(item.id)}
                          >
                            <BrowserPackageTabIcon
                              packageId={item.id}
                              version={item.version}
                              iconPaths={display.homeBrowserTab?.iconPaths}
                            />
                            {display.homeBrowserTab?.label ?? display.name}
                          </button>
                        ))}
                        <button type="button" className="ov-btn" onClick={openWidgetSettings}>
                          <SlidersHorizontal size={14} aria-hidden="true" />
                          {t("home.browser.widgets")}
                        </button>
                        <UwShowPanel pageKey={HOME_CONTINUE_PAGE_KEY} />
                      </div>
                    ) : null}
                  </div>
                </section>
                <div ref={feedShellRef} className="mari-home-feed-shell">
                  <div
                    ref={feedGridRef}
                    className="mari-home-feed-grid"
                    data-component="HomeBrowserHub.Feed"
                    data-home-grid-columns={gridColumns}
                    // Rows sized to fill a tall page: Recent keeps its standard size instead of ending under its
                    // last chat, so the widgets reach the bottom (RecentChats reads this).
                    data-home-fill-page={gridFillsPage ? "" : undefined}
                    style={
                      {
                        gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
                        "--home-grid-row-height": `${gridRowHeight}px`,
                      } as CSSProperties
                    }
                  >
                    <HomeWidgetsInPlacementOrder>
                      <HomeWidgetFrame {...widgetFrameProps("professor")}>
                        <section
                          className="mari-chrome-accent-frame mari-chrome-accent-panel mari-accent-animated mari-home-professor-widget relative grid h-full min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)] gap-x-[min(0.75rem,12px)] rounded-[var(--mari-home-widget-radius,1rem)] border [border-width:var(--mari-home-widget-border-width,1px)] p-(--mari-home-professor-pad) [font-family:var(--mari-home-widget-font,inherit)] [--mari-home-professor-pad:0.75rem] sm:[--mari-home-professor-pad:clamp(0.85rem,1vw,1.2rem)]"
                          data-component="HomeBrowserHub.ProfessorWidget"
                          data-mari-part="home-widget"
                          data-guide-holiday={guideHoliday}
                        >
                          {/* At the widget's top edge like the other widgets' titles (theme-tokens.css). */}
                          <WindowTitle title={t("home.shortcuts.professorMari")} where="home-widget" />
                          {/* The card does not clip, so Mari can stand in its bottom padding (#7032). The text column
clips instead, reaching into the card's vertical padding so a large UI font is cut at
the card's padding edge, as before, rather than further in. */}
                          <div
                            className="relative z-[2] -my-(--mari-home-professor-pad) flex min-h-0 min-w-0 flex-col items-start justify-center overflow-y-clip py-(--mari-home-professor-pad)"
                            data-home-professor-content
                          >
                            <p
                              data-mari-part="home-widget-eyebrow"
                              className="mari-chrome-accent-icon mari-accent-animated text-[length:var(--mari-home-widget-eyebrow-size,0.625rem)] font-extrabold uppercase tracking-[0.16em]"
                            >
                              {t("home.professorMari.eyebrow")}
                            </p>
                            <h2
                              data-mari-part="home-widget-title"
                              className="mt-0.5 text-[length:var(--mari-home-widget-title-size,0.875rem)] font-bold text-[var(--mari-home-widget-title-color,var(--foreground))] [font-family:var(--mari-home-widget-title-font,inherit)] sm:text-[length:var(--mari-home-widget-title-size,1rem)]"
                            >
                              {t("home.widgets.professor")}
                            </h2>
                            <p
                              className="mt-1 line-clamp-6 min-w-0 text-[length:var(--mari-home-widget-text-size,0.75rem)] leading-[1.3] text-[var(--mari-home-widget-muted,var(--muted-foreground))] sm:mt-1.5 sm:line-clamp-7"
                              data-mari-part="home-widget-text"
                              data-home-professor-description
                            >
                              {(() => {
                                // Phones and tablets have no Ctrl+K: their copy says to tap the title (audit C22).
                                // A tablet sideways (computer layout) taps the search button instead (QC panel 2).
                                // A seasonal pack without its own touch copy uses the plain touch copy, never ⌘K.
                                const key = mariPackSeason
                                  ? `home.professorMari.${mariPackId}.widgetDescription`
                                  : "home.professorMari.widgetDescription";
                                const plain = "home.professorMari.widgetDescription";
                                // The phone's own core does less, so she says what she can do there.
                                if (RUNS_ON_PHONE) return t("home.professorMari.widgetPhoneDescription");
                                const touchSuffix = mobileShell ? "Touch" : isTouchDevice() ? "TouchSearch" : null;
                                const pick = touchSuffix
                                  ? i18n.exists(`${key}${touchSuffix}`)
                                    ? `${key}${touchSuffix}`
                                    : `${plain}${touchSuffix}`
                                  : key;
                                const mod = formatShortcutKey("Mod");
                                return t(pick, { mod: mariPackId === "golden" ? mod.toUpperCase() : mod });
                              })()}
                            </p>
                            <button
                              type="button"
                              onClick={openProfessor}
                              // Its key, Ctrl+J (⌘J), in the tooltip (QC panel 7 p7-12).
                              title={t("shortcuts.withKeys", {
                                label: t("home.professorMari.ask"),
                                keys: buttonShortcut(["Mod", "J"]).label,
                              })}
                              aria-keyshortcuts={buttonShortcut(["Mod", "J"]).aria}
                              className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected mari-accent-animated mt-2 h-auto min-h-8 max-w-full px-2 py-1 text-center text-[0.75rem] font-bold leading-tight sm:gap-1.5 sm:px-2.5"
                              data-home-professor-action
                            >
                              <MessageCircle size="0.8rem" className="mari-rgb-static-icon text-current" />{" "}
                              {t("home.professorMari.ask")}
                            </button>
                            {guideHoliday && (
                              <p className="mari-home-professor-greeting">
                                {(i18n.resolvedLanguage ?? i18n.language).startsWith("en") ? (
                                  <img
                                    src={`/seasonal/${guideHoliday}/guide-greeting.webp`}
                                    alt={t(`home.professorMari.${mariPackId}.greeting`)}
                                  />
                                ) : (
                                  t(`home.professorMari.${mariPackId}.greeting`)
                                )}
                              </p>
                            )}
                          </div>
                          {guideHoliday && (
                            <div className="mari-guide-decor" aria-hidden="true">
                              <img src={`/seasonal/${guideHoliday}/guide-decor.webp`} alt="" />
                            </div>
                          )}
                          {/* Slice 85: the navigator's idle portrait with its blink on top, scaled to 192 px tall
and standing on the card's bottom border. */}
                          <MariHold heldSrc={mariPortraits.drag} onTap={openProfessor}>
                            <div
                              className="relative z-[1] -mb-(--mari-home-professor-pad) h-[192px] w-[128px] self-end"
                              data-home-professor-art
                              ref={professorArtRef}
                              aria-hidden="true"
                            >
                              <img
                                src={mariPortraits.idle}
                                {...mariImgLoading(MARI_ASSET_TIER.portraits.idle)}
                                width={128}
                                height={192}
                                alt=""
                                data-part="sprite"
                                draggable={false}
                                className="mari-home-professor-idle block h-[192px] w-[128px] max-w-none select-none"
                              />
                              <img
                                src={mariPortraits.blink}
                                {...mariImgLoading(MARI_ASSET_TIER.portraits.blink)}
                                width={128}
                                height={192}
                                alt=""
                                draggable={false}
                                className="mari-home-professor-blink absolute inset-0 block h-[192px] w-[128px] max-w-none select-none"
                              />
                              {/* Slice 85 hover: mouse only, over the idle and blink layers; the same box, so nothing moves.
globals.css shows it and hides the other layers on hover, keyed to these class names: without
mari-home-professor-hover every layer was hidden and Mari vanished under the mouse. */}
                              <img
                                src={mariPortraits.hover}
                                {...mariImgLoading(MARI_ASSET_TIER.portraits.hover)}
                                width={128}
                                height={192}
                                alt=""
                                draggable={false}
                                className="mari-home-professor-hover absolute inset-0 block h-[192px] w-[128px] max-w-none select-none"
                              />
                            </div>
                          </MariHold>
                        </section>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("recent")}>
                        <FeedModule
                          eyebrow={t("home.recentChats.eyebrow")}
                          title={t("home.widgets.recent")}
                          accent={HOME_MODULE_ACCENTS.cyan}
                          art="/home/story-comet.webp"
                          artClassName={HOME_CARD_ART_CLASS}
                          className="h-full"
                          onOpen={() => executeStateNavigation({ kind: "chats" })}
                          openLabel={t("home.recentChats.open")}
                        >
                          <RecentChats />
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("character-library")}>
                        <FeedModule
                          eyebrow={t("home.characterLibrary.eyebrow")}
                          title={t("home.widgets.characterLibrary")}
                          accent={HOME_MODULE_ACCENTS.cyan}
                          className="h-full"
                          onOpen={() => useUIStore.getState().openCharacterLibrary()}
                          openLabel={t("home.characterLibrary.open")}
                        >
                          <HomeCharacterLibrary
                            characters={characterCatalog.data ?? []}
                            loading={characterCatalog.isLoading}
                            error={characterCatalog.isError}
                            onRetry={() => void characterCatalog.refetch()}
                          />
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("whats-new")}>
                        <FeedModule
                          eyebrow={t("home.whatsNew.eyebrow")}
                          title={t("home.whatsNew.title")}
                          subtitle={t("home.whatsNew.version", { version: APP_VERSION })}
                          accent={HOME_MODULE_ACCENTS.orange}
                          art="/home/kitchen-orbit.webp"
                          artClassName={HOME_CARD_ART_CLASS}
                          className="h-full"
                        >
                          {/* Text at the top, links pinned to the bottom, so a taller row (big theme text in the
next card) leaves its space between them instead of under the links. */}
                          <div className="flex h-full min-h-0 flex-col">
                            <div className="max-w-[68%]">
                              <p
                                data-mari-part="home-widget-text"
                                className="text-[length:var(--mari-home-widget-text-size,0.75rem)] leading-relaxed text-[var(--mari-home-widget-muted,var(--muted-foreground))]"
                              >
                                {t("home.whatsNew.description")}
                              </p>
                            </div>
                            {/* Full card width: on phones the 68% text column is too narrow for both actions on one line. */}
                            <div className="mt-auto flex items-center gap-x-3">
                              <button
                                type="button"
                                onClick={() => useUIStore.getState().requestWhatsNew()}
                                className="ov-hit-y mt-2 inline-flex min-h-8 items-center text-xs font-bold text-[var(--home-module-accent-text,var(--home-module-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                              >
                                {t("home.whatsNew.open")}
                              </button>
                              <a
                                href={ENGINE_RELEASE_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ov-hit-y mt-2 inline-flex min-h-8 items-center gap-1.5 text-xs font-bold text-[var(--home-module-accent-text,var(--home-module-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                              >
                                {t("home.whatsNew.releaseNotes")} <ExternalLink size="0.7rem" />
                              </a>
                            </div>
                          </div>
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("discovery")}>
                        <FeedModule
                          eyebrow={t("home.discovery.eyebrow")}
                          title={t("home.widgets.discovery")}
                          accent={HOME_MODULE_ACCENTS.violet}
                          className="h-full"
                          action={
                            <button
                              type="button"
                              onClick={() => useUIStore.getState().openAgentCatalog()}
                              className="min-h-8 shrink-0 text-xs font-bold text-[var(--home-module-accent-text,var(--home-module-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                            >
                              {t("home.discovery.browse")}
                            </button>
                          }
                        >
                          {activeRecommendation ? (
                            <div className="relative flex h-full min-h-24 items-center px-6">
                              {recommendations.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => moveDiscovery(-1)}
                                  className="absolute -left-1 top-1/2 z-[2] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--home-module-accent-text,var(--home-module-accent))] transition-[background-color,transform] hover:bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--accent))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                                  aria-label={t("home.discovery.previous")}
                                >
                                  <ChevronLeft size="1rem" />
                                </button>
                              ) : null}
                              <button
                                key={activeRecommendation.manifest.id}
                                type="button"
                                onClick={() => useUIStore.getState().openAgentCatalog(activeRecommendation.manifest.id)}
                                className="mari-home-discovery-card flex min-h-24 w-full items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--home-module-accent)_20%,var(--border))] bg-[color-mix(in_srgb,var(--home-module-accent)_5%,var(--secondary))] p-3 text-left transition-colors hover:border-[color-mix(in_srgb,var(--home-module-accent)_48%,var(--border))] hover:bg-[color-mix(in_srgb,var(--home-module-accent)_10%,var(--secondary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                              >
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[color-mix(in_srgb,var(--home-module-accent)_14%,var(--accent))] text-[var(--home-module-accent-text,var(--home-module-accent))]">
                                  {activeRecommendation.iconUrl ? (
                                    <img
                                      src={activeRecommendation.iconUrl}
                                      alt=""
                                      className="h-full w-full object-cover"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <PackagePlus size="1rem" />
                                  )}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-bold text-[var(--foreground)]">
                                    {activeRecommendationDisplay?.name ?? activeRecommendation.manifest.name}
                                  </span>
                                  <span className="mt-0.5 line-clamp-2 text-[0.68rem] leading-relaxed text-[var(--muted-foreground)]">
                                    {activeRecommendationDisplay?.description ??
                                      activeRecommendation.manifest.description}
                                  </span>
                                  {recommendations.length > 1 ? (
                                    <span className="mt-1.5 block text-[0.58rem] font-bold uppercase tracking-[0.12em] text-[var(--home-module-accent-text,var(--home-module-accent))]">
                                      {t("home.discovery.position", {
                                        current: (discoveryIndex % recommendations.length) + 1,
                                        total: recommendations.length,
                                      })}
                                    </span>
                                  ) : null}
                                </span>
                              </button>
                              {recommendations.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => moveDiscovery(1)}
                                  className="absolute -right-1 top-1/2 z-[2] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--home-module-accent-text,var(--home-module-accent))] transition-[background-color,transform] hover:bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--accent))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                                  aria-label={t("home.discovery.next")}
                                >
                                  <ChevronRight size="1rem" />
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <div className="flex h-full min-h-20 items-center gap-3 rounded-xl border border-dashed border-[var(--border)]/70 p-3 text-xs text-[var(--muted-foreground)]">
                              <Compass
                                size="1rem"
                                className="text-[var(--home-module-accent-text,var(--home-module-accent))]"
                              />{" "}
                              {t("home.discovery.empty")}
                            </div>
                          )}
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("character")}>
                        <FeedModule
                          eyebrow={t("home.characterOfDay.eyebrow")}
                          title={t("home.widgets.character")}
                          accent={HOME_MODULE_ACCENTS.accent}
                          className="h-full"
                        >
                          {characterOfDay ? (
                            <div
                              className="flex h-full min-h-0 items-center gap-3"
                              data-component="HomeBrowserHub.CharacterOfDayContent"
                            >
                              <div
                                className="relative h-24 w-24 shrink-0 sm:h-32 sm:w-32"
                                data-component="HomeBrowserHub.CharacterOfDayAvatar"
                              >
                                <span className="absolute inset-[15%] flex items-center justify-center overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--secondary))] text-2xl font-black text-[var(--home-module-accent-text,var(--home-module-accent))]">
                                  {characterOfDay.avatarPath ? (
                                    <img
                                      src={avatarPreviewSrc(characterOfDay.avatarPath, "icon")}
                                      alt=""
                                      className="h-full w-full rounded-full object-cover"
                                      style={getAvatarCropStyle(characterOfDay.avatarCrop)}
                                      loading="lazy"
                                    />
                                  ) : (
                                    characterOfDay.name.slice(0, 1)
                                  )}
                                </span>
                                <img
                                  src="/home/character-portal.webp"
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  data-mari-part="home-art"
                                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                                  aria-hidden="true"
                                />
                              </div>
                              <div className="min-w-0 flex-1" data-component="HomeBrowserHub.CharacterOfDayDetails">
                                <h3 className="truncate text-base font-bold text-[var(--foreground)]">
                                  {characterOfDay.name}
                                </h3>
                                <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-[var(--muted-foreground)] sm:line-clamp-3">
                                  {characterOfDay.summary ||
                                    characterOfDay.comment ||
                                    characterOfDay.description?.trim() ||
                                    t("home.characterOfDay.fallback")}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:mt-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      useUIStore.getState().openModal("start-character-chat", {
                                        characterId: characterOfDay.id,
                                        characterName: characterOfDay.name,
                                      })
                                    }
                                    className="inline-flex min-h-8 items-center rounded-md bg-[var(--home-module-accent)] px-2.5 text-xs font-bold text-[var(--primary-foreground)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                                  >
                                    {t("home.characterOfDay.startChat")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => useUIStore.getState().openCharacterDetail(characterOfDay.id)}
                                    className="inline-flex min-h-8 items-center text-xs font-bold text-[var(--home-module-accent-text,var(--home-module-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                                  >
                                    {t("home.characterOfDay.open")}
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            // Reaches up into the header's mb-3 gap so a large UI font still fits. mt-auto, not
                            // justify-end, bottom-aligns it: when nothing fits, it overflows below the title, never over it.
                            <div className="-mt-3 flex h-[calc(100%+0.75rem)] min-h-0 flex-col">
                              <LibraryBig
                                className="mb-2 mt-auto min-h-0 text-[var(--home-module-accent-text,var(--home-module-accent))]"
                                size="1.1rem"
                              />
                              <p className="text-sm font-bold text-[var(--foreground)]">
                                {t("home.characterOfDay.emptyTitle")}
                              </p>
                              <button
                                type="button"
                                onClick={() => useUIStore.getState().openCharacterLibrary()}
                                className="mt-1 self-start text-xs font-bold text-[var(--home-module-accent-text,var(--home-module-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                              >
                                {t("home.characterOfDay.emptyAction")}
                              </button>
                            </div>
                          )}
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("learn")}>
                        <FeedModule
                          eyebrow={t("thingsToTry.eyebrow")}
                          title={t("home.widgets.learn")}
                          accent={HOME_MODULE_ACCENTS.cyan}
                          className="h-full"
                          footer={
                            featureTipsEnabled ? (
                              <ThingsToTrySeeAll onOpen={() => setThingsToTryOpen(true)} />
                            ) : undefined
                          }
                        >
                          {featureTipsEnabled ? <ThingsToTryWidget fallback={learnShortcuts} /> : learnShortcuts}
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("community")}>
                        <FeedModule
                          eyebrow={t("home.community.eyebrow")}
                          title={t("home.widgets.community")}
                          accent={HOME_MODULE_ACCENTS.accent}
                          className="h-full"
                        >
                          <div
                            className={cn(
                              "mari-home-widget-shortcut-list grid h-full gap-1",
                              RUNS_ON_PHONE ? "grid-rows-2" : "grid-rows-3",
                            )}
                          >
                            <HomeWidgetShortcut
                              href="https://discord.com/invite/KdAkTg94ME"
                              onClick={() => trackHomeAction("discord_clicked")}
                              icon={discordIcon}
                              title={t("home.community.discordTitle")}
                              description={t("home.community.discordDescription")}
                            />
                            {RUNS_ON_PHONE ? null : (
                              <HomeWidgetShortcut
                                href="https://ko-fi.com/marinara_spaghetti"
                                onClick={() => trackHomeAction("kofi_clicked")}
                                icon="/home/tab-icons/kofi.png"
                                title={t("home.community.supportTitle")}
                                description={t("home.community.supportDescription")}
                              />
                            )}
                            <HomeWidgetShortcut
                              onClick={() => {
                                trackHomeAction("credits_viewed");
                                onOpenCredits();
                              }}
                              icon="/home/tab-icons/credits.png"
                              title={t("home.community.creditsTitle")}
                              description={t("home.community.creditsDescription")}
                            />
                          </div>
                        </FeedModule>
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("clock")}>
                        <HomeClockCalendar />
                      </HomeWidgetFrame>

                      <HomeWidgetFrame {...widgetFrameProps("achievements")}>
                        <FeedModule
                          eyebrow={t("home.achievements.eyebrow")}
                          title={t("home.widgets.achievements")}
                          description={t("home.achievements.description")}
                          accent={HOME_MODULE_ACCENTS.orange}
                          art="/home/achievement-trophy.webp"
                          artClassName={HOME_CARD_ART_CLASS}
                          className="h-full min-h-0"
                        >
                          <HomeAchievements
                            compact
                            open={achievementsOpen}
                            onOpenChange={setAchievementsOpen}
                            showModal={false}
                            className="!h-auto !w-full !border-0 !px-2"
                          />
                        </FeedModule>
                      </HomeWidgetFrame>
                      {customWidgets.map((widget) => {
                        const id = customHomeWidgetId(widget.id);
                        const Icon = HOME_CUSTOM_WIDGET_ICONS[widget.icon];
                        return (
                          <HomeWidgetFrame key={id} {...widgetFrameProps(id)}>
                            <FeedModule
                              eyebrow={t("home.widgets.customEyebrow")}
                              title={widget.title}
                              accent={HOME_MODULE_ACCENTS[widget.accent]}
                              className="h-full"
                            >
                              <div className="flex h-full min-h-0 items-center gap-3">
                                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--home-module-accent)_38%,var(--border))] bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--card))] text-[var(--home-module-accent-text,var(--home-module-accent))]">
                                  <Icon size="1.25rem" aria-hidden="true" />
                                </span>
                                <p className="line-clamp-6 min-w-0 text-xs leading-relaxed text-[var(--muted-foreground)]">
                                  {widget.description}
                                </p>
                              </div>
                            </FeedModule>
                          </HomeWidgetFrame>
                        );
                      })}
                      {agentWidgets.map((widget) => (
                        <HomeWidgetFrame key={widget.id} {...widgetFrameProps(widget.id)}>
                          {widget.kind === "package" && widget.packageId ? (
                            <CapabilityElement
                              packageId={widget.packageId}
                              view="widget"
                              className="block h-full min-h-0 w-full"
                              capabilityProps={{
                                widgetId: widget.widgetId,
                                widgetLabel: widget.label,
                                widgetDescription: widget.description,
                                widgetIcon: widget.icon,
                                widgetIconPath: widget.iconPath,
                                widgetAccent: widget.accent,
                                widgetSurface: widget.surface,
                                widgetHeader: widget.header,
                                active: pageActive && activeTab === "home" && visibleWidgets.includes(widget.id),
                                onOpenPost: (postId: unknown) => {
                                  if (typeof postId !== "string" || postId.length > 128) return;
                                  if (!browserPackages.some((item) => item.id === widget.packageId)) return;
                                  setFocusedPackagePost({ packageId: widget.packageId!, postId });
                                  selectTab(widget.packageId!);
                                },
                                onOpenNoodle: () => {
                                  if (browserPackages.some((item) => item.id === widget.packageId))
                                    selectTab(widget.packageId!);
                                },
                              }}
                            />
                          ) : widget.agentId ? (
                            <CustomAgentHomeWidget
                              agentId={widget.agentId}
                              widgetId={widget.widgetId}
                              label={widget.label}
                              ownerName={widget.ownerName}
                              accent={widget.accent}
                              description={widget.description}
                              active={pageActive && activeTab === "home" && visibleWidgets.includes(widget.id)}
                              onOpenAgent={() => useUIStore.getState().openAgentDetail(widget.agentId!)}
                            />
                          ) : null}
                        </HomeWidgetFrame>
                      ))}
                    </HomeWidgetsInPlacementOrder>
                    {activeWidgetSlots.map((slot, index) =>
                      slot === null ? (
                        <div
                          key={`empty-${index}`}
                          {...homePlacementProps(activeWidgetPlacements[index])}
                          data-home-empty-slot={index}
                          className="mari-home-empty-slot"
                          style={{ order: index, ...homePlacementProps(activeWidgetPlacements[index]).style }}
                          aria-hidden="true"
                        />
                      ) : null,
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        {continueShown ? (
          <Suspense fallback={null}>
            <HomeContinuePanel />
          </Suspense>
        ) : null}
      </div>
      {achievementsEnabled ? (
        <HomeAchievements open={achievementsOpen} onOpenChange={setAchievementsOpen} showLauncher={false} />
      ) : null}
      <Modal
        open={faqOpen}
        onClose={() => setFaqOpen(false)}
        title={t("home.browser.faqWindowTitle")}
        width="max-w-5xl"
      >
        <HomeFaq onAskMari={() => setFaqOpen(false)} />
      </Modal>
      <Modal
        open={thingsToTryOpen}
        onClose={() => setThingsToTryOpen(false)}
        title={t("thingsToTry.windowTitle")}
        width="max-w-2xl"
      >
        <ThingsToTryList
          onClose={() => setThingsToTryOpen(false)}
          links={learnLinks.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => {
                setThingsToTryOpen(false);
                item.action();
              }}
              className="flex min-h-9 items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
            >
              <img src={item.icon} alt="" className="h-4 w-4 object-contain" />
              {item.title}
            </button>
          ))}
        />
      </Modal>
      <Modal
        open={widgetManagerOpen}
        onClose={() => setWidgetManagerOpen(false)}
        title={t("home.browser.widgetsWindowTitle")}
        width="max-w-lg"
      >
        <div className="space-y-3" data-component="HomeBrowserHub.WidgetManager">
          <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
            {t("home.browser.widgetsWindowDescription")}
          </p>
          {widgetManagerAgentId ? (
            <div className="grid gap-2">
              <button
                type="button"
                onClick={() => setWidgetManagerAgentId(null)}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
              >
                <ArrowLeft size="1rem" /> {t("home.widgets.backToAgents")}
              </button>
              {agentWidgetGroups
                .find((group) => group.id === widgetManagerAgentId)
                ?.widgets.map((widget, index) => renderWidgetManagerRow(widget.id, index))}
            </div>
          ) : (
            <div className="space-y-4">
              <section className="grid gap-2" aria-label={t("home.widgets.builtInGroup")}>
                <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
                  {t("home.widgets.builtInGroup")}
                </h3>
                {availableWidgetIds
                  .filter((id) => HOME_WIDGET_IDS.includes(id as BuiltInHomeWidgetId))
                  .map(renderWidgetManagerRow)}
              </section>
              {agentWidgetGroups.length > 0 ? (
                <section className="grid gap-2" aria-label={t("home.widgets.agentsGroup")}>
                  <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
                    {t("home.widgets.agentsGroup")}
                  </h3>
                  {agentWidgetGroups.map((group, index) =>
                    group.widgets.length === 1 ? (
                      renderWidgetManagerRow(group.widgets[0].id, index)
                    ) : (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() => setWidgetManagerAgentId(group.id)}
                        className="flex min-h-12 items-center gap-3 rounded-xl border border-[var(--border)] bg-[color-mix(in_srgb,var(--card)_90%,var(--accent))] px-3 py-2 text-left text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
                      >
                        <Bot size="1rem" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{group.name}</span>
                        <span className="text-xs text-[var(--muted-foreground)]">{group.widgets.length}</span>
                        <ChevronRight size="1rem" aria-hidden="true" />
                      </button>
                    ),
                  )}
                </section>
              ) : null}
              {customWidgetIds.length > 0 ? (
                <section className="grid gap-2" aria-label={t("home.widgets.personalGroup")}>
                  <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
                    {t("home.widgets.personalGroup")}
                  </h3>
                  {customWidgetIds.map(renderWidgetManagerRow)}
                </section>
              ) : null}
            </div>
          )}
          <div className="border-t border-[var(--border)] pt-3">
            <p className="mb-1 px-1 text-[0.7rem] font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
              {t("home.browser.chromeSettings")}
            </p>
            {/* The overhaul has no URL bar, so this would do nothing there. */}
            {overhaulActive ? null : (
              <ToggleSetting
                label={t("home.browser.showAddressBar")}
                checked={showHomeBrowserAddressBar}
                onChange={(visible) => useUIStore.getState().setShowHomeBrowserAddressBar(visible)}
                help={t("home.browser.showAddressBarHelp")}
              />
            )}
          </div>
        </div>
      </Modal>
      <Modal
        open={editingCustomWidget !== null}
        onClose={() => {
          updateCustomWidgetMutation.reset();
          setEditingCustomWidget(null);
        }}
        title={t("home.widgets.editTitle")}
        footer={
          <button
            type="submit"
            form="home-widget-edit-form"
            disabled={updateCustomWidgetMutation.isPending}
            className={SHEET_BUTTON_PRIMARY}
          >
            {t("home.widgets.save")}
          </button>
        }
        width="max-w-md"
      >
        {editingCustomWidget && (
          <form
            id="home-widget-edit-form"
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void updateCustomWidgetMutation
                .mutateAsync(editingCustomWidget)
                .then(() => setEditingCustomWidget(null))
                .catch(() => {
                  // The form shows the failure (isError) and stays open.
                });
            }}
          >
            <label className="grid gap-1 text-sm">
              {t("home.widgets.editName")}
              <Input
                required
                maxLength={80}
                value={editingCustomWidget.title}
                onChange={(event) => setEditingCustomWidget({ ...editingCustomWidget, title: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm">
              {t("home.widgets.editDescription")}
              <Textarea
                required
                maxLength={500}
                value={editingCustomWidget.description}
                onChange={(event) =>
                  setEditingCustomWidget({ ...editingCustomWidget, description: event.target.value })
                }
                className="min-h-24"
              />
            </label>
            <div className="grid gap-1 text-sm">
              {t("home.widgets.editAccent")}
              <Select<HomeCustomWidget["accent"]>
                label={t("home.widgets.editAccent")}
                value={editingCustomWidget.accent}
                options={(["cyan", "orange", "pink", "violet"] as const).map((accent) => ({
                  value: accent,
                  label: t(`home.widgets.accent.${accent}`),
                }))}
                onChange={(accent) => setEditingCustomWidget({ ...editingCustomWidget, accent })}
                className="mari-chrome-field"
              />
            </div>
            <div className="grid gap-1 text-sm">
              {t("home.widgets.editIcon")}
              <Select<HomeCustomWidget["icon"]>
                label={t("home.widgets.editIcon")}
                value={editingCustomWidget.icon}
                options={(["sparkles", "note", "heart", "star", "book", "compass"] as const).map((icon) => ({
                  value: icon,
                  label: t(`home.widgets.icon.${icon}`),
                }))}
                onChange={(icon) => setEditingCustomWidget({ ...editingCustomWidget, icon })}
                className="mari-chrome-field"
              />
            </div>
            {updateCustomWidgetMutation.isError && (
              <p role="alert" className="text-xs text-[var(--destructive)]">
                {t("home.widgets.editFailed")}
              </p>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
