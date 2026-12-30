import {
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
import { createPortal, flushSync } from "react-dom";
import { Popover, handleMenuKeyDown } from "../ui/Popover";
import { PHONE_BRANCH, PHONE_CHANNEL, RUNS_ON_PHONE } from "../../lib/build-flags";
import { canReportProblem } from "../../lib/problem-report";
import { fitHomeTabs } from "../../lib/home-tab-overflow";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { getTouchReorderDropIndex } from "../../lib/touch-reorder";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
  GripVertical,
  Pencil,
  Pin,
  Heart,
  LibraryBig,
  MessageCircle,
  NotebookPen,
  PackagePlus,
  Plug,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import {
  APP_VERSION,
  BUILT_IN_AGENTS,
  HOME_CUSTOM_WIDGETS_SETTINGS_KEY,
  isInstalledCapabilityReady,
  normalizeAvatarCrop,
  type AchievementEvent,
  type HomeCustomWidget,
  type HomeCustomWidgetCatalog,
  type SceneFullPlan,
  homeAgentWidgetsSchema,
} from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { useCoveredSurfaceFlag } from "../../hooks/use-covered-surface-flag";
import { useAgentConfigs } from "../../hooks/use-agents";
import { TOUCH_ONLY_QUERY, useMatchMedia } from "../../hooks/use-match-media";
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
  selectHomeWidgetPackages,
  useCapabilityCatalog,
  useInstalledCapabilityPackages,
} from "../../hooks/use-capability-packages";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import { useUpdateChannel } from "../../hooks/use-update-channel";
import { useDesktopChannel } from "../../hooks/use-desktop-channel";
import { achievementKeys, trackAchievementEvent } from "../../hooks/use-achievements";
import { api, ApiError } from "../../lib/api-client";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import {
  resolveCapabilityCatalogEntryDisplay,
  resolveCapabilityPackageDisplay,
} from "../../lib/capability-package-localization";
import { isApplePlatform } from "../../lib/command-center";
import { formatShortcutKey } from "../../lib/keyboard-shortcuts";
import { readStoredJson, readStoredText, writeStoredJson, writeStoredText } from "../../lib/stored-settings";
import { executeStateNavigation } from "../../lib/state-navigation";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { MarinaraWordmark } from "../ui/MarinaraWordmark";
import { MOBILE_SHELL_MEDIA_QUERY, selectIsHomeSurfaceVisible, useUIStore } from "../../stores/ui.store";
import { startSceneWithPromptPreferences } from "../../lib/scene-generation";
import { useChatStore } from "../../stores/chat.store";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";
import { Select } from "../ui/Select";
import { ToggleSetting } from "../panels/settings/SettingControls";
import { HomeAchievements } from "./HomeAchievements";
import { ChatModeIcon } from "./ChatModeIcon";
import { HomeClockCalendar } from "./HomeClockCalendar";
import { HomeFaq } from "./HomeFaq";
import { HomeNewChatLauncher } from "./HomeNewChatLauncher";
import { RecentChats } from "./RecentChats";
import { HomeCharacterLibrary } from "./HomeCharacterLibrary";
import { HomeIntroductionReminder } from "./HomeIntroductionReminder";
import { startIntroduction } from "../../lib/ai-introduction";
import { capabilityPackageAssetUrl } from "../../lib/capability-package-assets";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { homeBrowserKeys } from "../../lib/query-keys";

const HOME_BROWSER_PANEL_ID = "marinara-home-browser-panel";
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
const HOME_WIDGET_VISIBILITY_STORAGE_KEY = "marinara:home:widget-visibility:v2";
const LEGACY_HOME_WIDGET_VISIBILITY_STORAGE_KEY = "marinara:home:widget-visibility:v1";
const HOME_CUSTOM_WIDGET_KNOWN_STORAGE_KEY = "marinara:home:custom-widget-known:v1";
const HOME_WIDGET_IDS = [
  "character-library",
  "professor",
  "whats-new",
  "recent",
  "learn",
  "community",
  "discovery",
  "character",
  "clock",
  "achievements",
] as const;
type BuiltInHomeWidgetId = (typeof HOME_WIDGET_IDS)[number];
type HomeWidgetId = BuiltInHomeWidgetId | `custom:${string}` | `agent:${string}`;
type AgentHomeWidget = {
  id: HomeWidgetId;
  kind: "package" | "custom";
  packageId?: string;
  agentId?: string;
  widgetId: string;
  ownerName: string;
  label: string;
  description: string;
  size: "compact" | "large";
  icon?: string;
  iconPath?: string;
  accent?: "cyan" | "green" | "amber" | "orange" | "rose" | "violet";
  surface?: "soft" | "solid" | "quiet";
  header?: "standard" | "compact" | "banner";
};

function packageHomeWidgetId(packageId: string, widgetId: string): HomeWidgetId {
  return `agent:package:${packageId}:${widgetId}`;
}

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

function isHomeWidgetId(value: unknown): value is HomeWidgetId {
  return (
    typeof value === "string" &&
    (HOME_WIDGET_IDS.includes(value as BuiltInHomeWidgetId) ||
      /^custom:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ||
      /^agent:(?:package|custom):[A-Za-z0-9_-]+:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
  );
}

function readSeenNoodleRefreshMarker(): string | null {
  return readStoredText(NOODLE_REFRESH_SEEN_STORAGE_KEY);
}

/** Where storage is unavailable, the badge still clears for the current mount. */
function rememberSeenNoodleRefreshMarker(marker: string) {
  writeStoredText(NOODLE_REFRESH_SEEN_STORAGE_KEY, marker);
}

function BrowserPackageTabIcon({
  packageId,
  version,
  iconPaths,
}: {
  packageId: string;
  version: string;
  iconPaths: readonly string[] | undefined;
}) {
  if (!iconPaths?.length) return <Bot size="0.8rem" className="mari-chrome-accent-icon mari-accent-animated" />;
  if (iconPaths.length === 1) {
    return (
      <img
        src={capabilityPackageAssetUrl(packageId, version, iconPaths[0]!)}
        alt=""
        draggable={false}
        className="h-4 w-5 shrink-0 object-contain"
      />
    );
  }
  return (
    <span aria-hidden="true" className="relative h-4 w-5 shrink-0">
      {iconPaths.slice(0, 2).map((iconPath, index) => (
        <img
          key={iconPath}
          src={capabilityPackageAssetUrl(packageId, version, iconPath)}
          alt=""
          draggable={false}
          className={cn(
            "absolute h-2.5 w-4 object-contain drop-shadow-[0_1px_1px_oklch(0_0_0/0.18)]",
            index === 0 ? "left-0 top-0" : "bottom-0 right-0",
          )}
        />
      ))}
    </span>
  );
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
const DEFAULT_VISIBLE_HOME_WIDGETS = [
  "professor",
  "whats-new",
  "recent",
  "learn",
  "community",
] as const satisfies readonly BuiltInHomeWidgetId[];
const NEW_DEFAULT_HOME_WIDGET_IDS: readonly BuiltInHomeWidgetId[] = ["community", "clock"];
type HomeGridColumns = 1 | 2 | 3 | 4;
type HomeWidgetSlot = HomeWidgetId | null;
type HomeWidgetLayouts = Record<HomeGridColumns, HomeWidgetSlot[]>;
const HOME_WIDGET_LABEL_KEYS: Record<BuiltInHomeWidgetId, string> = {
  "character-library": "home.widgets.characterLibrary",
  professor: "home.widgets.professor",
  recent: "home.widgets.recent",
  "whats-new": "home.widgets.whatsNew",
  discovery: "home.widgets.discovery",
  character: "home.widgets.character",
  learn: "home.widgets.learn",
  community: "home.widgets.community",
  clock: "home.widgets.clock",
  achievements: "home.widgets.achievements",
};
const HOME_WIDGET_MANAGER_LABEL_KEYS: Record<BuiltInHomeWidgetId, { name: string; purpose: string }> = {
  "character-library": { name: "home.widgets.characterLibrary", purpose: "home.characterLibrary.description" },
  professor: { name: "home.professorMari.eyebrow", purpose: "home.widgets.professor" },
  recent: { name: "home.recentChats.eyebrow", purpose: "home.recentChats.title" },
  "whats-new": { name: "home.whatsNew.eyebrow", purpose: "home.widgets.whatsNew" },
  discovery: { name: "home.discovery.eyebrow", purpose: "home.discovery.title" },
  character: { name: "home.characterOfDay.eyebrow", purpose: "home.characterOfDay.title" },
  learn: { name: "home.learn.eyebrow", purpose: "home.learn.title" },
  community: { name: "home.community.eyebrow", purpose: "home.community.title" },
  clock: { name: "home.clock.eyebrow", purpose: "home.clock.title" },
  achievements: { name: "home.achievements.eyebrow", purpose: "home.achievements.title" },
};
const HOME_WIDGET_MIN_ROW_HEIGHT = 208;
const HOME_WIDGET_MAX_ROW_HEIGHT = 640;
const ENGINE_RELEASE_URL = `https://github.com/Pasta-Devs/Marinara-Engine/releases/tag/v${encodeURIComponent(APP_VERSION)}`;
const HOME_MODULE_ACCENTS = {
  cyan: "oklch(0.79 0.16 205)",
  orange: "oklch(0.76 0.19 52)",
  // For custom widgets that choose it, and the "Report a problem" bookmark.
  pink: "oklch(0.73 0.21 345)",
  accent: "var(--marinara-chat-chrome-accent)",
  violet: "oklch(0.72 0.17 303)",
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

function customHomeWidgetId(id: string): HomeWidgetId {
  return `custom:${id}`;
}

const HOME_STARS = Array.from({ length: 42 }, (_, index) => ({
  x: (index * 37 + 7) % 100,
  y: (index * 53 + 11) % 100,
  size: 1 + ((index * 13) % 4),
  delay: -((index * 0.71) % 8),
  duration: 4.8 + ((index * 0.43) % 5),
  color: [HOME_MODULE_ACCENTS.cyan, HOME_MODULE_ACCENTS.orange, HOME_MODULE_ACCENTS.accent, "oklch(0.92 0.04 303)"][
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

function readHomeWidgetVisibility(): HomeWidgetId[] {
  if (readStoredText(HOME_WIDGET_VISIBILITY_STORAGE_KEY) !== null) {
    const parsed = readStoredJson(HOME_WIDGET_VISIBILITY_STORAGE_KEY);
    if (!Array.isArray(parsed)) return [...DEFAULT_VISIBLE_HOME_WIDGETS];
    return parsed.filter((id, index): id is HomeWidgetId => isHomeWidgetId(id) && parsed.indexOf(id) === index);
  }
  const legacy = readStoredJson(LEGACY_HOME_WIDGET_VISIBILITY_STORAGE_KEY);
  if (!Array.isArray(legacy)) return [...DEFAULT_VISIBLE_HOME_WIDGETS];
  return HOME_WIDGET_IDS.filter((id) => legacy.includes(id) || NEW_DEFAULT_HOME_WIDGET_IDS.includes(id));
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
  const feed = document.querySelector('[data-component="HomeBrowserHub.Feed"]');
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
  visible,
  size,
  dragging,
  onPointerDragStart,
  onPointerDragMove,
  onPointerDragEnd,
  onKeyboardMove,
  dragLabel,
  children,
}: {
  id: HomeWidgetId;
  order: number;
  visible: boolean;
  size?: "compact" | "large";
  dragging: boolean;
  onPointerDragStart: (id: HomeWidgetId, event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerDragMove: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onPointerDragEnd: (event: ReactPointerEvent<HTMLSpanElement>) => void;
  onKeyboardMove: (id: HomeWidgetId, direction: -1 | 1) => void;
  dragLabel: string;
  children: ReactNode;
}) {
  if (!visible) return null;
  return (
    <div
      data-home-widget-id={id}
      className={cn(
        "mari-home-widget group relative min-h-0",
        `mari-home-widget--${id}`,
        dragging && "mari-home-widget--dragging",
      )}
      style={{ order }}
      data-home-widget-size={size}
      data-home-widget-kind={id.startsWith("agent:package:") ? "package" : undefined}
    >
      <span
        role="button"
        tabIndex={0}
        data-home-drag-handle
        aria-grabbed={dragging}
        aria-label={dragLabel}
        title={dragLabel}
        className={cn(
          "mari-home-widget__drag-handle mari-chrome-accent-text-muted absolute right-2 top-2 z-20 flex h-7 w-5 cursor-grab [@media(pointer:coarse)]:right-0.5 [@media(pointer:coarse)]:top-0.5 [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9 touch-none select-none items-center justify-center opacity-100 transition-[opacity,color,transform] hover:text-[var(--foreground)] active:cursor-grabbing active:scale-95 rounded-md focus-visible:outline-none focus-visible:text-[var(--marinara-app-accent-solid)] focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)] [@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:group-focus-within:opacity-100 [@media(pointer:fine)]:group-hover:opacity-100",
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
      >
        <GripVertical size="0.86rem" />
      </span>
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
// focus back to the trigger, or to the page under the tabs if the trigger has gone.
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
        (triggerRef.current ?? menuRef.current?.ownerDocument.getElementById(HOME_BROWSER_PANEL_ID))?.focus();
      }
    },
    { openerRef: triggerRef },
  );
}

function bookmarkRowSurface(current: boolean) {
  return cn(
    "border border-[color-mix(in_srgb,var(--bookmark-tone)_24%,var(--border))] bg-[color-mix(in_srgb,var(--bookmark-tone)_7%,var(--card))] hover:border-[color-mix(in_srgb,var(--bookmark-tone)_46%,var(--border))] hover:bg-[color-mix(in_srgb,var(--bookmark-tone)_13%,var(--card))]",
    current &&
      "border-[color-mix(in_srgb,var(--bookmark-tone)_58%,var(--border))] bg-[color-mix(in_srgb,var(--bookmark-tone)_16%,var(--card))]",
  );
}

function MobileBrowserBookmark({
  href,
  onClick,
  icon,
  tone,
  current = false,
  embedded = false,
  children,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  tone: string;
  /** The tab already open, in the folded tab menu. */
  current?: boolean;
  /** Compact app rows share their colored surface with the drag and pin controls. */
  embedded?: boolean;
  children: ReactNode;
}) {
  const style = { "--bookmark-tone": tone } as CSSProperties;
  const className = cn(
    "group flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-xs font-semibold text-[var(--foreground)] transition-[background-color,border-color,transform] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--bookmark-tone)] active:scale-[0.985]",
    embedded ? "hover:bg-[var(--accent)]" : bookmarkRowSurface(current),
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
  description,
  accent = HOME_MODULE_ACCENTS.cyan,
  action,
  art,
  artClassName,
  className,
  onOpen,
  openLabel,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  accent?: string;
  action?: ReactNode;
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
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[color-mix(in_srgb,var(--home-module-accent)_30%,var(--border))] bg-[color-mix(in_srgb,var(--home-module-accent)_6%,var(--card))] p-[clamp(0.8rem,0.9vw,1.1rem)] shadow-[0_20px_50px_-38px_color-mix(in_srgb,var(--home-module-accent)_70%,transparent)]",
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
      <span className="mari-home-module-glow" aria-hidden="true" />
      {art ? (
        <img
          src={art}
          alt=""
          aria-hidden="true"
          className={cn("pointer-events-none absolute select-none object-contain", artClassName)}
        />
      ) : null}
      <header
        className={cn(
          "relative z-[1] flex min-w-0 items-end justify-between gap-3 pr-8",
          description ? "mb-1.5" : "mb-3",
          onOpen && "pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto",
        )}
      >
        <div className="min-w-0">
          <p className="text-[0.625rem] font-extrabold uppercase tracking-[0.16em] text-[var(--home-module-accent)]">
            {eyebrow}
          </p>
          <h2 className="mt-0.5 truncate text-base font-bold text-[var(--foreground)] xl:text-[1.05rem]">{title}</h2>
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">{description}</p>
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
  const compactAppHeader = useUIStore((s) => s.compactAppHeader);
  const hiddenHomeTabIds = useUIStore((s) => s.hiddenHomeTabIds);
  const homeTabOrder = useUIStore((s) => s.homeTabOrder);
  const setHomeTabOrder = useUIStore((s) => s.setHomeTabOrder);
  const fontFamily = useUIStore((s) => s.fontFamily);
  const toggleHomeTabPin = useUIStore((s) => s.toggleHomeTabPin);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const [compactHeaderHost, setCompactHeaderHost] = useState<HTMLElement | null>(null);
  const {
    id: mariPackId,
    season: mariPackSeason,
    poses: mariPoses,
    portraits: mariPortraits,
  } = useMariAppearancePack();
  const { themeId } = useSeasonalTheme();
  const guideHoliday = mariPackSeason === themeId ? mariPackSeason : undefined;
  const { t, i18n } = useTranslation();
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
  const customWidgetsQuery = useQuery({
    queryKey: homeBrowserKeys.customWidgets,
    queryFn: () => api.get<HomeCustomWidgetCatalog>(`/app-settings/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`),
  });
  const customWidgets = useMemo(() => customWidgetsQuery.data?.widgets ?? [], [customWidgetsQuery.data?.widgets]);
  const customWidgetIds = useMemo(() => customWidgets.map((widget) => customHomeWidgetId(widget.id)), [customWidgets]);
  const customWidgetsById = useMemo(
    () => new Map(customWidgets.map((widget) => [customHomeWidgetId(widget.id), widget])),
    [customWidgets],
  );
  const deleteCustomWidgetMutation = useMutation({
    mutationFn: async (widgetId: string) => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const catalog = await api.get<HomeCustomWidgetCatalog>(`/app-settings/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`);
        if (!catalog.widgets.some((widget) => widget.id === widgetId)) return catalog;
        try {
          return await api.put<HomeCustomWidgetCatalog>(`/app-settings/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`, {
            ...catalog,
            widgets: catalog.widgets.filter((widget) => widget.id !== widgetId),
          });
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 409 || attempt > 0) throw error;
        }
      }
      throw new Error(t("ui.chat.homebrowserhub.widgetsChangedElsewhere"));
    },
    onSuccess: (catalog) => queryClient.setQueryData(homeBrowserKeys.customWidgets, catalog),
    onError: () => queryClient.invalidateQueries({ queryKey: homeBrowserKeys.customWidgets }),
  });
  const updateCustomWidgetMutation = useMutation({
    mutationFn: async (updated: HomeCustomWidget) => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const catalog = await api.get<HomeCustomWidgetCatalog>(`/app-settings/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`);
        if (!catalog.widgets.some((widget) => widget.id === updated.id))
          throw new Error(t("ui.chat.homebrowserhub.widgetNoLongerExists"));
        try {
          return await api.put<HomeCustomWidgetCatalog>(`/app-settings/${HOME_CUSTOM_WIDGETS_SETTINGS_KEY}`, {
            ...catalog,
            widgets: catalog.widgets.map((widget) =>
              widget.id === updated.id ? { ...updated, updatedAt: new Date().toISOString() } : widget,
            ),
          });
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 409 || attempt > 0) throw error;
        }
      }
      throw new Error(t("ui.chat.homebrowserhub.widgetsChangedElsewhere"));
    },
    onSuccess: (catalog) => queryClient.setQueryData(homeBrowserKeys.customWidgets, catalog),
    onError: () => queryClient.invalidateQueries({ queryKey: homeBrowserKeys.customWidgets }),
  });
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
  const mobileShell = useMatchMedia(MOBILE_SHELL_MEDIA_QUERY);
  // Where a finger pulls the top bar down, Professor Mari's card says so instead of naming keys.
  const pullsTopBar = useMatchMedia(TOUCH_ONLY_QUERY) && mobileShell;
  const browserPackages = useMemo(() => selectHomeBrowserPackages(installed.data), [installed.data]);
  const agentWidgetGroups = useMemo(() => {
    const packageGroups = selectHomeWidgetPackages(installed.data).map((pkg) => {
      const display = resolveCapabilityPackageDisplay(pkg.manifest, i18n.resolvedLanguage ?? i18n.language);
      return {
        id: pkg.id,
        name: display.name,
        widgets: (display.homeWidgets ?? []).map((widget): AgentHomeWidget => ({
          id: packageHomeWidgetId(pkg.id, widget.id),
          kind: "package",
          packageId: pkg.id,
          widgetId: widget.id,
          ownerName: display.name,
          label: widget.label,
          description: widget.description,
          size: widget.size,
          icon: widget.icon,
          iconPath: widget.iconPath,
          accent: widget.accent,
          surface: widget.surface,
          header: widget.header,
        })),
      };
    });
    const customGroups = (agents.data ?? []).flatMap((agent) => {
      if (BUILT_IN_AGENTS.some((builtIn) => builtIn.id === agent.type)) return [];
      const settings = (() => {
        try {
          return JSON.parse(agent.settings) as Record<string, unknown>;
        } catch {
          return {};
        }
      })();
      const parsed = homeAgentWidgetsSchema.safeParse(settings.homeWidgets ?? []);
      if (!parsed.success || parsed.data.length === 0) return [];
      return [
        {
          id: agent.id,
          name: agent.name,
          widgets: parsed.data.map((widget): AgentHomeWidget => ({
            id: `agent:custom:${agent.id}:${widget.id}`,
            kind: "custom",
            agentId: agent.id,
            widgetId: widget.id,
            ownerName: agent.name,
            label: widget.title,
            description: widget.description,
            size: widget.size,
            icon: widget.icon,
            accent: widget.accent,
            surface: widget.surface,
            header: widget.header,
          })),
        },
      ];
    });
    return [...packageGroups, ...customGroups];
  }, [installed.data, agents.data, i18n.language, i18n.resolvedLanguage]);
  const agentWidgets = useMemo(() => agentWidgetGroups.flatMap((group) => group.widgets), [agentWidgetGroups]);
  const agentWidgetsById = useMemo(() => new Map(agentWidgets.map((widget) => [widget.id, widget])), [agentWidgets]);
  const largeAgentWidgetIds = useMemo(
    () => new Set(agentWidgets.filter((widget) => widget.size === "large").map((widget) => widget.id)),
    [agentWidgets],
  );
  const localizedBrowserPackages = useMemo(
    () =>
      [...browserPackages]
        .sort((a, b) => {
          if (!compactAppHeader) return 0;
          const rank = (id: string) => {
            const index = homeTabOrder.indexOf(id);
            return index < 0 ? homeTabOrder.length : index;
          };
          return rank(a.id) - rank(b.id);
        })
        .map((item) => ({
          item,
          display: resolveCapabilityPackageDisplay(item.manifest, i18n.resolvedLanguage ?? i18n.language),
        })),
    [browserPackages, i18n.language, i18n.resolvedLanguage, compactAppHeader, homeTabOrder],
  );
  const noodleBrowserPackage = useMemo(
    () => browserPackages.find((item) => item.id === "noodle") ?? null,
    [browserPackages],
  );
  // Kept in the store: the desktop shell unmounts Home under every editor, and Back must find the tab left behind.
  const activeTab = useUIStore((state) => state.homeTab);
  const setActiveTab = useUIStore((state) => state.setHomeTab);
  const [fullscreenPackageId, setFullscreenPackageId] = useState<string | null>(null);
  const activeBrowserPackageId = pageActive && browserPackages.some((item) => item.id === activeTab) ? activeTab : null;
  const activeBrowserPackageIdRef = useRef(activeBrowserPackageId);
  const browserFullscreen = activeBrowserPackageId !== null && fullscreenPackageId === activeBrowserPackageId;
  const homeSurfaceVisible = useUIStore((s) => selectIsHomeSurfaceVisible(s, activeChatId, mobileShell));
  const compactHomeControlsVisible = compactAppHeader && pageActive && homeSurfaceVisible && !browserFullscreen;
  useLayoutEffect(() => {
    setCompactHeaderHost(compactHomeControlsVisible ? document.getElementById("compact-home-tabs") : null);
  }, [compactHomeControlsVisible]);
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
  const [seenNoodleRefreshMarker, setSeenNoodleRefreshMarker] = useState(readSeenNoodleRefreshMarker);
  const [faqOpen, setFaqOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [widgetManagerOpen, setWidgetManagerOpen] = useState(false);
  const [editingCustomWidget, setEditingCustomWidget] = useState<HomeCustomWidget | null>(null);
  const [widgetManagerAgentId, setWidgetManagerAgentId] = useState<string | null>(null);
  const [focusedPackagePost, setFocusedPackagePost] = useState<{ packageId: string; postId: string } | null>(null);
  const [mobileBookmarksOpen, setMobileBookmarksOpen] = useState(false);
  const [visibleWidgets, setVisibleWidgets] = useState<HomeWidgetId[]>(readHomeWidgetVisibility);
  const [widgetLayouts, setWidgetLayouts] = useState<HomeWidgetLayouts>(() =>
    readHomeWidgetLayouts(readHomeWidgetVisibility()),
  );
  const [gridColumns, setGridColumns] = useState<HomeGridColumns>(1);
  const [gridRowHeight, setGridRowHeight] = useState(HOME_WIDGET_MIN_ROW_HEIGHT);
  const contentRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const homePageRef = useRef<HTMLDivElement | null>(null);
  // Freeze Home's ambient animations while Professor Mari, an editor or a panel covers it (phone battery).
  useCoveredSurfaceFlag(homePageRef, "marinaraHomeCovered");
  const feedShellRef = useRef<HTMLDivElement | null>(null);
  const mobileBookmarksRef = useRef<HTMLDivElement | null>(null);
  const mobileBookmarksTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const [tabStripWidth, setTabStripWidth] = useState(0);
  const [collapsedTabsFor, setCollapsedTabsFor] = useState<string | null>(null);
  const [compactTabFit, setCompactTabFit] = useState<{ key: string; ids: string[] } | null>(null);
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const brandRef = useRef<HTMLDivElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabMenuRef = useRef<HTMLDivElement | null>(null);
  const tabMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [draggedHomeTabId, setDraggedHomeTabId] = useState<string | null>(null);
  const reorderHomeTab = (id: string, destination: number) => {
    const ids = localizedBrowserPackages.map(({ item }) => item.id);
    const source = ids.indexOf(id);
    if (source < 0) return;
    ids.splice(source, 1);
    ids.splice(Math.max(0, Math.min(destination, ids.length)), 0, id);
    setHomeTabOrder(ids);
  };
  const { startTouchDrag: startHomeTabTouchDrag, startMouseDrag: startHomeTabMouseDrag } = useTouchFolderDrag({
    onActivate: setDraggedHomeTabId,
    onCancel: () => setDraggedHomeTabId(null),
    onDrop: (id, x, y) => {
      setDraggedHomeTabId(null);
      const source = localizedBrowserPackages.findIndex(({ item }) => item.id === id);
      const destination = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: '[data-touch-reorder-item="home-tab"]',
        rootSelector: '[data-component="HomeBrowserHub.TabMenu"]',
        itemCount: localizedBrowserPackages.length,
      });
      if (destination !== null) reorderHomeTab(id, destination > source ? destination - 1 : destination);
    },
  });
  const [fontRevision, setFontRevision] = useState(0);
  useEffect(() => {
    const fonts = document.fonts;
    let active = true;
    const refresh = () => {
      if (active) setFontRevision((revision) => revision + 1);
    };
    const frame = requestAnimationFrame(refresh);
    void fonts.ready.then(refresh);
    fonts.addEventListener("loadingdone", refresh);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      fonts.removeEventListener("loadingdone", refresh);
    };
  }, [fontFamily]);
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
  }, [customWidgets, customWidgetsQuery.isSuccess]);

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
  }, [agentWidgets, installed.data, installed.isSuccess, agents.isSuccess]);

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
      const columns = gridColumnsForWidth(feedShell.getBoundingClientRect().width);
      const grid = feedShell.firstElementChild;
      const pagePadding = feedShell.parentElement ? getComputedStyle(feedShell.parentElement) : null;
      const rowGap = grid instanceof HTMLElement ? Number.parseFloat(getComputedStyle(grid).rowGap) || 0 : 0;
      const paddingBlock = pagePadding
        ? (Number.parseFloat(pagePadding.paddingTop) || 0) + (Number.parseFloat(pagePadding.paddingBottom) || 0)
        : 0;
      const pageHeight = content.clientHeight - hero.getBoundingClientRect().height - paddingBlock - 2;
      const referenceRowCount = Math.max(
        1,
        Math.ceil(homeWidgetSpotCount(columns, rowHeightReferenceWidgets, largeAgentWidgetIds) / columns),
      );
      const referenceRowHeight = Math.min(
        HOME_WIDGET_MAX_ROW_HEIGHT,
        Math.max(HOME_WIDGET_MIN_ROW_HEIGHT, (pageHeight - rowGap * (referenceRowCount - 1)) / referenceRowCount),
      );
      setGridColumns(columns);
      setGridRowHeight(Math.floor(referenceRowHeight * 2) / 2);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(feedShell);
    observer?.observe(content);
    observer?.observe(hero);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeTab, rowHeightReferenceWidgets, largeAgentWidgetIds]);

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
  useHeaderMenuDismiss(!compactAppHeader && tabMenuOpen, setTabMenuOpen, tabMenuRef, tabMenuTriggerRef);

  // Compact tabs fill the available room with pinned apps, keeping the active app first. The original
  // header folds as a group. A changed width or tab set is measured in full before paint.
  const tabFitKey = [
    compactAppHeader,
    tabStripWidth,
    fontFamily,
    fontRevision,
    browserFullscreen,
    hiddenHomeTabIds.join(","),
    mobileShell,
    activeTab,
    t("home.browser.professorTab"),
    ...localizedBrowserPackages.map(
      ({ item, display }) => `${item.id}:${display.homeBrowserTab?.label ?? display.name}`,
    ),
  ].join("|");
  const compactVisibleIds = compactAppHeader && compactTabFit?.key === tabFitKey ? new Set(compactTabFit.ids) : null;
  const tabsCollapsed = compactAppHeader
    ? compactVisibleIds !== null && compactVisibleIds.size < localizedBrowserPackages.length
    : collapsedTabsFor === tabFitKey;
  // Compact mode always offers the menu, so favorites can be pinned even in a wide window.
  // Keep the focused trigger and menu mounted while measuring a new font or width. The trigger
  // leaves the flex layout for that pass so the full row has all the space it would get without a menu.
  const showTabMenu = compactAppHeader ? localizedBrowserPackages.length > 0 : collapsedTabsFor !== null;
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
  }, [compactHeaderHost, compactAppHeader, pageActive, browserFullscreen]);
  // The pasta logo stands right under the top bar's Home button. The two bars size them apart (a phone's bar
  // spreads its buttons across the width), so the logo moves by the gap between their centres whenever the
  // button or this row resizes. Only while Home is above the logo: a hidden bar measures 0, and a desktop bar
  // mirrored for a sidebar docked left puts Home on the far side. A transform, so the move resizes nothing
  // (the tab strip's own observer would otherwise fire again inside this one).
  useLayoutEffect(() => {
    if (compactAppHeader) return;
    const brand = brandRef.current;
    const row = brand?.parentElement;
    const logo = brand?.querySelector("img");
    const home = document.querySelector('[data-component="TopBar"] [data-topbar-hover-key="home"]');
    if (!brand || !row || !logo || !home || typeof ResizeObserver === "undefined") return;
    const align = () => {
      brand.style.removeProperty("--mari-home-logo-shift");
      const homeBox = home.getBoundingClientRect();
      const logoBox = logo.getBoundingClientRect();
      const shift = homeBox.left + homeBox.width / 2 - (logoBox.left + logoBox.width / 2);
      if (homeBox.width && logoBox.width && Math.abs(shift) <= logoBox.width) {
        brand.style.setProperty("--mari-home-logo-shift", `${shift}px`);
      }
    };
    const observer = new ResizeObserver(align);
    observer.observe(home);
    observer.observe(row);
    return () => observer.disconnect();
  }, [compactAppHeader]);
  useLayoutEffect(() => {
    const list = tabListRef.current;
    const strip = tabStripRef.current;
    if (!list || !strip) return;
    if (!compactAppHeader) {
      if (collapsedTabsFor === tabFitKey) return;
      if (list.scrollWidth > list.clientWidth + 1) {
        setCollapsedTabsFor(tabFitKey);
      } else {
        // The trigger is going away. Home has no tab, so fall back to its focusable panel.
        const focused = document.activeElement;
        if (focused && (focused === tabMenuTriggerRef.current || tabMenuRef.current?.contains(focused))) {
          (document.getElementById(homeBrowserTabId(activeTab)) ?? contentRef.current)?.focus({ preventScroll: true });
        }
        setCollapsedTabsFor(null);
        setTabMenuOpen(false);
      }
      return;
    }
    setCollapsedTabsFor(null);
    const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
    const menuWidth = tabMenuTriggerRef.current?.getBoundingClientRect().width ?? 0;
    const stripGap = menuWidth ? Number.parseFloat(getComputedStyle(strip).columnGap) || 0 : 0;
    const tabs = Array.from(list.querySelectorAll<HTMLElement>("[data-home-package-id]")).map((tab) => ({
      id: tab.dataset.homePackageId!,
      width: tab.getBoundingClientRect().width,
    }));
    setCompactTabFit({
      key: tabFitKey,
      ids: fitHomeTabs(tabs, strip.clientWidth - menuWidth - stripGap, gap, activeTab, hiddenHomeTabIds),
    });
  }, [tabFitKey, compactAppHeader, compactHeaderHost, activeTab, hiddenHomeTabIds, collapsedTabsFor]);
  useEffect(() => {
    if (compactAppHeader && browserFullscreen) setTabMenuOpen(false);
  }, [compactAppHeader, browserFullscreen]);
  useEffect(() => setTabMenuOpen(false), [activeTab, compactAppHeader, browserFullscreen]);
  useEffect(() => {
    if (!homeSurfaceVisible || !pageActive) setTabMenuOpen(false);
  }, [homeSurfaceVisible, pageActive]);
  useEffect(() => {
    if (!compactAppHeader || !tabMenuOpen) return;
    const frame = requestAnimationFrame(() => tabMenuRef.current?.querySelector<HTMLButtonElement>("button")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [compactAppHeader, tabMenuOpen]);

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
    writeStoredJson(HOME_WIDGET_VISIBILITY_STORAGE_KEY, visibleWidgets);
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
        requestProfessorMariOpen();
        return;
      }
      setActiveTab(tab);
    },
    [sceneOriginFocus, setActiveTab, setSceneOriginFocus],
  );
  const openProfessor = () => requestProfessorMariOpen();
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
      if (
        focused &&
        focused !== document.body &&
        focused !== tabMenuTriggerRef.current &&
        !tabMenuRef.current?.contains(focused)
      )
        return;
      const target =
        tab === "professor"
          ? (tabMenuTriggerRef.current ?? document.getElementById(HOME_BROWSER_PANEL_ID))
          : document.getElementById(homeBrowserTabId(tab));
      target?.focus();
    });
  };
  // The omnibar and Command Center ask Home for a surface through `requestHome`; Home opens it here.
  const homeRequest = useUIStore((state) => state.homeRequest);
  useEffect(() => {
    if (!homeRequest) return;
    useUIStore.getState().consumeHomeRequest();
    if (homeRequest.kind === "tab") selectTab(homeRequest.tab);
    else if (homeRequest.kind === "faq") setFaqOpen(true);
    else if (homeRequest.kind === "widgets") setWidgetManagerOpen(true);
    else onOpenCredits();
  }, [homeRequest, onOpenCredits, selectTab]);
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
    return customWidget?.title ?? t(HOME_WIDGET_LABEL_KEYS[id as BuiltInHomeWidgetId]);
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
    visible: availableWidgetIds.includes(id) && visibleWidgets.includes(id),
    dragging: draggedWidgetId === id,
    onPointerDragStart: beginPointerWidgetDrag,
    onPointerDragMove: movePointerWidgetDrag,
    onPointerDragEnd: endPointerWidgetDrag,
    onKeyboardMove: nudgeWidget,
    dragLabel: t("home.widgets.drag", { widget: widgetLabel(id) }),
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
          <i className="rounded-[0.12rem] bg-[oklch(0.79_0.16_205)]" />
          <i className="rounded-[0.12rem] bg-[oklch(0.76_0.19_52)]" />
          <i className="rounded-[0.12rem] bg-[oklch(0.73_0.21_345)]" />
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
  const homeTabMenuItems = (
    <>
      {!compactAppHeader ? (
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
      ) : null}
      {localizedBrowserPackages.map(({ item, display }, index) => {
        const tab = display.homeBrowserTab;
        const destination = (
          <MobileBrowserBookmark
            key={item.id}
            onClick={() => pickFromTabMenu(item.id)}
            icon={<BrowserPackageTabIcon packageId={item.id} version={item.version} iconPaths={tab?.iconPaths} />}
            tone={HOME_TAB_MENU_TONES[(index + 1) % HOME_TAB_MENU_TONES.length]!}
            current={activeTab === item.id}
            embedded={compactAppHeader}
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
        return compactAppHeader ? (
          <div
            key={item.id}
            data-touch-reorder-item="home-tab"
            data-touch-reorder-index={index}
            style={
              { "--bookmark-tone": HOME_TAB_MENU_TONES[(index + 1) % HOME_TAB_MENU_TONES.length]! } as CSSProperties
            }
            className={cn(
              "flex items-center rounded-lg",
              bookmarkRowSurface(activeTab === item.id),
              draggedHomeTabId === item.id && "opacity-40",
            )}
          >
            <div className="min-w-0 flex-1">{destination}</div>
            <button
              type="button"
              aria-label={t("home.browser.reorderTab", { name: tab?.label ?? display.name })}
              title={t("home.browser.reorderTabHint")}
              className="flex h-11 w-11 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
              onMouseDown={(event) =>
                startHomeTabMouseDrag(event, item.id, {
                  allowInteractiveTarget: true,
                  sourceElement: event.currentTarget.parentElement,
                })
              }
              onTouchStart={(event) =>
                startHomeTabTouchDrag(event, item.id, {
                  allowInteractiveTarget: true,
                  sourceElement: event.currentTarget.parentElement,
                })
              }
              onKeyDown={(event) => {
                if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                reorderHomeTab(item.id, index + (event.key === "ArrowUp" ? -1 : 1));
              }}
            >
              <GripVertical size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={!hiddenHomeTabIds.includes(item.id)}
              aria-label={t("home.browser.pinTab", { name: tab?.label ?? display.name })}
              title={t(!hiddenHomeTabIds.includes(item.id) ? "home.browser.unpinTab" : "home.browser.pinTab", {
                name: tab?.label ?? display.name,
              })}
              onClick={() => toggleHomeTabPin(item.id)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] aria-pressed:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]"
            >
              <Pin
                size={16}
                aria-hidden="true"
                className={!hiddenHomeTabIds.includes(item.id) ? "fill-current" : undefined}
              />
            </button>
          </div>
        ) : (
          destination
        );
      })}
    </>
  );
  const activeBrowserDisplay = localizedBrowserPackages.find(({ item }) => item.id === activeTab)?.display;
  const activeBrowserLabel =
    activeBrowserDisplay?.homeBrowserTab?.ariaLabel ??
    activeBrowserDisplay?.homeBrowserTab?.label ??
    activeBrowserDisplay?.name;
  const homeTabMenuTrigger = showTabMenu ? (
    <button
      ref={tabMenuTriggerRef}
      type="button"
      className={cn(
        !compactAppHeader && !tabsCollapsed ? "absolute" : "relative",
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
      data-topbar-pull-control={compactAppHeader ? "" : undefined}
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
  ) : null;
  const homeTabRow = (
    <div
      className={cn(
        "mari-home-browser-tab-row relative flex min-w-0 items-end gap-1 sm:gap-2",
        compactAppHeader ? "h-11 w-full" : "h-10 border-b border-[var(--border)]/45 px-2 sm:px-3",
      )}
    >
      {!compactAppHeader ? (
        <div
          ref={brandRef}
          className="relative z-10 flex shrink-0 self-center items-center gap-2 pr-1 sm:pr-3"
          data-component="HomeBrowserHub.Brand"
        >
          <img
            src="/logo-splash.gif"
            alt=""
            data-component="HomeBrowserHub.AnimatedLogo"
            className="h-8 w-8 shrink-0 translate-x-[var(--mari-home-logo-shift,0px)] object-contain drop-shadow-[0_0_10px_color-mix(in_srgb,var(--marinara-app-accent-solid)_28%,transparent)]"
          />
          <div className="hidden min-w-0 sm:block">
            <MarinaraWordmark className="block text-xs leading-none" />
            <span className="mt-0.5 block text-[0.5rem] font-semibold tracking-[0.14em] text-[var(--muted-foreground)]">
              {versionLabel}
            </span>
          </div>
        </div>
      ) : null}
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
          data-topbar-pull-control={compactAppHeader ? "" : undefined}
          data-component="HomeBrowserHub.MobileBookmarksTrigger"
          data-tour="home-bookmarks"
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
        {compactAppHeader ? homeTabMenuTrigger : null}
        <div
          ref={tabListRef}
          className={cn(
            "flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto overflow-y-hidden",
            !mobileShell && "sm:gap-1",
          )}
          data-topbar-pull-control={compactAppHeader ? "" : undefined}
          role="tablist"
          aria-label={t("home.browser.tabsLabel")}
          data-component="HomeBrowserHub.TabList"
        >
          {/* Home is the top bar's Home button, so it has no tab here. Folded, the row keeps the open tab;
                    the menu holds the rest. */}
          {!compactAppHeader && (!tabsCollapsed || activeTab === "professor") ? (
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
              <span className={cn("min-w-0 truncate", activeTab === "professor" || !mobileShell ? "block" : "hidden")}>
                {t("home.browser.professorTab")}
              </span>
            </button>
          ) : null}
          {localizedBrowserPackages.map(({ item, display }) => {
            const tab = display.homeBrowserTab;
            const tabActive = activeTab === item.id;
            if (!tabActive && (compactAppHeader ? compactVisibleIds && !compactVisibleIds.has(item.id) : tabsCollapsed))
              return null;
            const hasUnreadRefresh = item.id === "noodle" && noodleRefreshUnread;
            const activityDescriptionId = `${homeBrowserTabId(item.id)}-activity`;
            return (
              <button
                key={item.id}
                data-home-package-id={item.id}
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
        {!compactAppHeader ? homeTabMenuTrigger : null}
        {compactAppHeader ? (
          <Popover
            open={tabMenuOpen && showTabMenu && compactHomeControlsVisible}
            onClose={() => setTabMenuOpen(false)}
            anchorRef={tabMenuTriggerRef}
            align="start"
            gap={6}
            className="mari-menu--solid mari-chrome-token-scope mari-compact-home-menu w-80 p-1.5"
          >
            <div
              ref={tabMenuRef}
              id={HOME_BROWSER_TAB_MENU_ID}
              data-component="HomeBrowserHub.TabMenu"
              // The rows tint the menu under them, not the app's card, so they go with the menu's text color.
              className="grid gap-1 [--card:transparent]"
              onKeyDown={handleMenuKeyDown}
            >
              {homeTabMenuItems}
            </div>
          </Popover>
        ) : null}
        {/* The original Home layout retains its existing menu and keyboard order. */}
        <AnimatePresence initial={false}>
          {!compactAppHeader && showTabMenu && tabMenuOpen ? (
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
              {homeTabMenuItems}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
  return (
    <div
      className="mari-chrome-token-scope relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--marinara-app-background-color,var(--background))]"
      data-component="HomeBrowserHub"
    >
      {compactHeaderHost && compactHomeControlsVisible ? createPortal(homeTabRow, compactHeaderHost) : null}
      <div
        className={cn(
          "mari-home-page flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--marinara-home-page-wash)]",
          !browserFullscreen && "border border-[var(--border)]/75 shadow-2xl shadow-black/25 sm:rounded-xl",
        )}
        data-browser-fullscreen={browserFullscreen ? "" : undefined}
      >
        <header
          hidden={browserFullscreen}
          className="mari-home-browser-chrome relative z-40 shrink-0 border-b border-[var(--marinara-topbar-border)] bg-[var(--marinara-topbar-surface)] shadow-[0_8px_28px_-26px_rgba(0,0,0,0.8)] backdrop-blur-sm"
        >
          {!compactAppHeader ? homeTabRow : null}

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
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[oklch(0.79_0.16_205)] disabled:opacity-30"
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
                className="mari-home-browser-address group/address flex h-7 min-w-0 flex-1 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--marinara-app-accent-solid)_44%,var(--border))] px-2.5 text-left shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent),0_0_18px_-14px_var(--marinara-app-accent-solid)] transition-colors hover:border-[var(--marinara-app-accent-solid)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[oklch(0.79_0.16_205)] sm:h-9 sm:px-3"
                aria-label={t("home.browser.omnibarLabel", { mod: formatShortcutKey("Mod") })}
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
                {/* It gets only the room the address and the shortcut leave, so in a narrow bar it is cut first. */}
                <span className="flex min-w-0 flex-1 basis-0 items-center justify-end gap-1.5 overflow-hidden text-[0.67rem] text-[color-mix(in_srgb,var(--foreground)_72%,transparent)] transition-colors group-hover/address:text-[var(--foreground)] group-focus-visible/address:text-[var(--foreground)] sm:text-[0.72rem]">
                  <Search size="0.8rem" className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{t("home.browser.omnibarHint")}</span>
                </span>
                <kbd
                  className="shrink-0 rounded border border-[var(--border)] bg-[var(--secondary)]/60 px-1 py-0.5 font-sans text-[0.6rem] text-[var(--muted-foreground)]"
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
                  icon={<img src="/home/tab-icons/discord.svg" alt="" className="h-4 w-4 object-contain" />}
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
                  onClick={startIntroduction}
                  icon={<img src="/home/tab-icons/tutorial.png" alt="" className="h-4 w-4 object-contain" />}
                  tone={HOME_MODULE_ACCENTS.orange}
                >
                  {t("onboarding.introduction.entry")}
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
                  onClick={() => setWidgetManagerOpen(true)}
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
                  icon={<img src="/home/tab-icons/discord.svg" alt="" className="h-4 w-4 object-contain" />}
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
                    startIntroduction();
                  }}
                  icon={<img src="/home/tab-icons/tutorial.png" alt="" className="h-4 w-4 object-contain" />}
                  tone={HOME_MODULE_ACCENTS.orange}
                >
                  {t("onboarding.introduction.entry")}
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
                    setWidgetManagerOpen(true);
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

        <main
          id={HOME_BROWSER_PANEL_ID}
          ref={contentRef}
          role="tabpanel"
          aria-labelledby={
            activeTab === "home" || (compactAppHeader && browserFullscreen) ? undefined : homeBrowserTabId(activeTab)
          }
          aria-label={
            activeTab === "home"
              ? t("home.browser.homeTab")
              : compactAppHeader && browserFullscreen
                ? activeBrowserLabel
                : undefined
          }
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
              className="relative min-h-full overflow-hidden bg-[radial-gradient(circle_at_12%_8%,oklch(0.79_0.16_205/0.14),transparent_27%),radial-gradient(circle_at_87%_12%,oklch(0.73_0.21_345/0.14),transparent_29%),radial-gradient(circle_at_72%_76%,oklch(0.76_0.19_52/0.08),transparent_28%),var(--background)]"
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
                        src="/logo.png"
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
                  <div className="grid w-full max-w-md grid-cols-3 gap-2" aria-label={t("home.shortcuts.label")}>
                    <HomeNewChatLauncher
                      mode="conversation"
                      className="group !h-auto !min-h-11 !w-full !gap-1.5 !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] !px-2 !py-1 !text-center sm:!min-h-9"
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
                      className="group !h-auto !min-h-11 !w-full !gap-1.5 !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] !px-2 !py-1 !text-center sm:!min-h-9"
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
                      className="group !h-auto !min-h-11 !w-full !gap-1.5 !border-[color-mix(in_srgb,var(--home-chat-mode-accent)_35%,var(--border))] !bg-[color-mix(in_srgb,var(--home-chat-mode-accent)_7%,var(--card))] !px-2 !py-1 !text-center sm:!min-h-9"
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
                  {noChatModel && (
                    <button
                      type="button"
                      onClick={() => openAddConnection()}
                      className="mari-chrome-control mx-auto mt-2 flex min-h-11 max-w-md items-center justify-center gap-2 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-4 py-2 text-xs font-semibold text-[var(--foreground)] sm:min-h-9"
                    >
                      <Plug size="0.875rem" aria-hidden="true" />
                      {t("home.connectModel.cta")}
                    </button>
                  )}
                  <HomeIntroductionReminder />
                </section>
                <div ref={feedShellRef} className="mari-home-feed-shell">
                  <div
                    className="mari-home-feed-grid"
                    data-component="HomeBrowserHub.Feed"
                    data-home-grid-columns={gridColumns}
                    style={
                      {
                        gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
                        "--home-grid-row-height": `${gridRowHeight}px`,
                      } as CSSProperties
                    }
                  >
                    <HomeWidgetFrame {...widgetFrameProps("professor")}>
                      <section
                        className="mari-chrome-accent-frame mari-chrome-accent-panel mari-accent-animated mari-home-professor-widget relative grid h-full min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)] gap-x-[min(0.75rem,12px)] rounded-2xl border p-(--mari-home-professor-pad) [--mari-home-professor-pad:0.75rem] sm:[--mari-home-professor-pad:clamp(0.85rem,1vw,1.2rem)]"
                        data-component="HomeBrowserHub.ProfessorWidget"
                        data-guide-holiday={guideHoliday}
                      >
                        {/* Keep the sprite at the card edge. Only the description scrolls when space is tight. */}
                        <div
                          className="relative z-[2] -my-(--mari-home-professor-pad) flex min-h-0 min-w-0 flex-col items-start"
                          data-home-professor-content
                        >
                          <p className="mari-chrome-accent-icon mari-accent-animated max-w-full shrink-0 truncate text-[0.625rem] font-extrabold uppercase tracking-[0.16em]">
                            {t("home.professorMari.eyebrow")}
                          </p>
                          <h2 className="mt-0.5 max-w-full shrink-0 truncate text-sm font-bold text-[var(--foreground)] sm:text-base">
                            {t("home.shortcuts.professorMari")}
                          </h2>
                          <p
                            className="mt-1 mb-1.5 min-h-0 min-w-0 overflow-y-auto text-[clamp(0.56rem,2.4cqw,0.75rem)] leading-[1.3] text-[var(--muted-foreground)] sm:mt-1.5"
                            data-home-professor-description
                          >
                            {t(
                              [
                                ...(pullsTopBar ? [`home.professorMari.${mariPackId}.widgetTouchDescription`] : []),
                                `home.professorMari.${mariPackId}.widgetDescription`,
                                ...(pullsTopBar ? ["home.professorMari.widgetTouchDescription"] : []),
                                RUNS_ON_PHONE
                                  ? "home.professorMari.widgetPhoneDescription"
                                  : "home.professorMari.widgetDescription",
                              ],
                              {
                                mod:
                                  mariPackId === "golden"
                                    ? formatShortcutKey("Mod").toUpperCase()
                                    : formatShortcutKey("Mod"),
                              },
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={openProfessor}
                            className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected mari-accent-animated mt-auto h-8 max-w-full px-2 text-center text-[clamp(0.56rem,2.2cqw,0.75rem)] font-bold leading-tight sm:gap-1.5 sm:px-2.5"
                            data-home-professor-action
                          >
                            <MessageCircle size="0.8rem" className="mari-rgb-static-icon text-current" />
                            <span>{t("home.professorMari.ask")}</span>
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
                        <MariHold heldSrc={mariPortraits.drag} onTap={openProfessor}>
                          <div
                            className="relative z-[1] -mb-(--mari-home-professor-pad) self-end"
                            data-home-professor-art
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
                              className="mari-home-professor-idle"
                            />
                            <img
                              src={mariPortraits.blink}
                              {...mariImgLoading(MARI_ASSET_TIER.portraits.blink)}
                              width={128}
                              height={192}
                              alt=""
                              draggable={false}
                              className="mari-home-professor-blink"
                            />
                            {/* Hover: mouse only, over the idle and blink layers; the same box, so nothing moves. */}
                            <img
                              src={mariPortraits.hover}
                              {...mariImgLoading(MARI_ASSET_TIER.portraits.hover)}
                              width={128}
                              height={192}
                              alt=""
                              draggable={false}
                              className="mari-home-professor-hover"
                            />
                          </div>
                        </MariHold>
                      </section>
                    </HomeWidgetFrame>

                    <HomeWidgetFrame {...widgetFrameProps("recent")}>
                      <FeedModule
                        eyebrow={t("home.recentChats.eyebrow")}
                        title={t("home.recentChats.title")}
                        accent={HOME_MODULE_ACCENTS.cyan}
                        art="/home/story-comet.png"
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
                        eyebrow={t("home.widgets.characterLibrary")}
                        title={t("home.characterLibrary.title")}
                        accent={HOME_MODULE_ACCENTS.cyan}
                        className="h-full"
                        onOpen={() => useUIStore.getState().openRightPanel("characters")}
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
                        title={t("home.whatsNew.title", { version: APP_VERSION })}
                        accent={HOME_MODULE_ACCENTS.orange}
                        art="/home/kitchen-orbit.png"
                        artClassName={HOME_CARD_ART_CLASS}
                        className="h-full"
                      >
                        <div className="max-w-[68%]">
                          <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
                            {t("home.whatsNew.description")}
                          </p>
                        </div>
                        {/* Full card width: on phones the 68% text column is too narrow for both actions on one line. */}
                        <div className="flex items-center gap-x-3">
                          <button
                            type="button"
                            onClick={() => useUIStore.getState().requestWhatsNew()}
                            className="mt-2 inline-flex min-h-8 items-center text-xs font-bold text-[var(--home-module-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                          >
                            {t("home.whatsNew.open")}
                          </button>
                          <a
                            href={ENGINE_RELEASE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex min-h-8 items-center gap-1.5 text-xs font-bold text-[var(--home-module-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                          >
                            {t("home.whatsNew.releaseNotes")} <ExternalLink size="0.7rem" />
                          </a>
                        </div>
                      </FeedModule>
                    </HomeWidgetFrame>

                    <HomeWidgetFrame {...widgetFrameProps("discovery")}>
                      <FeedModule
                        eyebrow={t("home.discovery.eyebrow")}
                        title={t("home.discovery.title")}
                        accent={HOME_MODULE_ACCENTS.violet}
                        className="h-full"
                        action={
                          <button
                            type="button"
                            onClick={() => useUIStore.getState().openAgentCatalog()}
                            className="min-h-8 shrink-0 text-xs font-bold text-[var(--home-module-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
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
                                className="absolute -left-1 top-1/2 z-[2] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--home-module-accent)] transition-[background-color,transform] hover:bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--accent))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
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
                              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[color-mix(in_srgb,var(--home-module-accent)_14%,var(--accent))] text-[var(--home-module-accent)]">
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
                                  <span className="mt-1.5 block text-[0.58rem] font-bold uppercase tracking-[0.12em] text-[var(--home-module-accent)]">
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
                                className="absolute -right-1 top-1/2 z-[2] flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[var(--home-module-accent)] transition-[background-color,transform] hover:bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--accent))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                                aria-label={t("home.discovery.next")}
                              >
                                <ChevronRight size="1rem" />
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <div className="flex h-full min-h-20 items-center gap-3 rounded-xl border border-dashed border-[var(--border)]/70 p-3 text-xs text-[var(--muted-foreground)]">
                            <Compass size="1rem" className="text-[var(--home-module-accent)]" />{" "}
                            {t("home.discovery.empty")}
                          </div>
                        )}
                      </FeedModule>
                    </HomeWidgetFrame>

                    <HomeWidgetFrame {...widgetFrameProps("character")}>
                      <FeedModule
                        eyebrow={t("home.characterOfDay.eyebrow")}
                        title={t("home.characterOfDay.title")}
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
                              <span className="absolute inset-[15%] flex items-center justify-center overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--secondary))] text-2xl font-black text-[var(--home-module-accent)]">
                                {characterOfDay.avatarPath ? (
                                  <img
                                    src={avatarPreviewSrc(characterOfDay.avatarPath)}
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
                                src="/home/character-portal.png"
                                alt=""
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
                                  className="inline-flex min-h-8 items-center text-xs font-bold text-[var(--home-module-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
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
                              className="mb-2 mt-auto min-h-0 text-[var(--home-module-accent)]"
                              size="1.1rem"
                            />
                            <p className="text-sm font-bold text-[var(--foreground)]">
                              {t("home.characterOfDay.emptyTitle")}
                            </p>
                            <button
                              type="button"
                              onClick={() => useUIStore.getState().openRightPanel("characters")}
                              className="mt-1 self-start text-xs font-bold text-[var(--home-module-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
                            >
                              {t("home.characterOfDay.emptyAction")}
                            </button>
                          </div>
                        )}
                      </FeedModule>
                    </HomeWidgetFrame>

                    <HomeWidgetFrame {...widgetFrameProps("learn")}>
                      <FeedModule
                        eyebrow={t("home.learn.eyebrow")}
                        title={t("home.learn.title")}
                        accent={HOME_MODULE_ACCENTS.cyan}
                        className="h-full"
                      >
                        <div className="mari-home-widget-shortcut-list grid h-full grid-rows-3 gap-1">
                          {[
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
                            {
                              icon: "/home/tab-icons/tutorial.png",
                              title: t("onboarding.introduction.entry"),
                              description: t("onboarding.introduction.home.description"),
                              action: startIntroduction,
                            },
                            {
                              icon: "/home/tab-icons/faq.png",
                              title: t("home.learn.faqTitle"),
                              description: t("home.learn.faqDescription"),
                              action: () => setFaqOpen(true),
                            },
                          ].map((item) => (
                            <HomeWidgetShortcut
                              key={item.title}
                              onClick={item.action}
                              icon={item.icon}
                              title={item.title}
                              description={item.description}
                            />
                          ))}
                        </div>
                      </FeedModule>
                    </HomeWidgetFrame>

                    <HomeWidgetFrame {...widgetFrameProps("community")}>
                      <FeedModule
                        eyebrow={t("home.community.eyebrow")}
                        title={t("home.community.title")}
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
                            icon="/home/tab-icons/discord.svg"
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
                        title={t("home.achievements.title")}
                        description={t("home.achievements.description")}
                        accent={HOME_MODULE_ACCENTS.orange}
                        art="/home/achievement-trophy.png"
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
                              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--home-module-accent)_38%,var(--border))] bg-[color-mix(in_srgb,var(--home-module-accent)_12%,var(--card))] text-[var(--home-module-accent)]">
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
                    {activeWidgetSlots.map((slot, index) =>
                      slot === null ? (
                        <div
                          key={`empty-${index}`}
                          data-home-empty-slot={index}
                          className="mari-home-empty-slot"
                          style={{ order: index }}
                          aria-hidden="true"
                        />
                      ) : null,
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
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
            <ToggleSetting
              label={t("home.browser.showAddressBar")}
              checked={showHomeBrowserAddressBar}
              onChange={(visible) => useUIStore.getState().setShowHomeBrowserAddressBar(visible)}
              help={t("home.browser.showAddressBarHelp")}
            />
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
              <input
                required
                maxLength={80}
                value={editingCustomWidget.title}
                onChange={(event) => setEditingCustomWidget({ ...editingCustomWidget, title: event.target.value })}
                className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 max-sm:text-base"
              />
            </label>
            <label className="grid gap-1 text-sm">
              {t("home.widgets.editDescription")}
              <textarea
                required
                maxLength={500}
                value={editingCustomWidget.description}
                onChange={(event) =>
                  setEditingCustomWidget({ ...editingCustomWidget, description: event.target.value })
                }
                className="min-h-24 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 max-sm:text-base"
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
                className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 max-sm:text-base"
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
                className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 max-sm:text-base"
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
