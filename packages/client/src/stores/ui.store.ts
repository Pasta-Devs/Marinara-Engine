// ──────────────────────────────────────────────
// Zustand Store: UI Slice
// ──────────────────────────────────────────────
import { HAS_LOCAL_MODELS } from "../lib/build-flags";
import {
  markAllModeWalkthroughsSeen,
  markDeviceWalkthroughSeen,
  markModeWalkthroughSeen,
  resetDeviceWalkthrough,
  type WalkthroughDevice,
} from "../lib/walkthroughs";
import { create } from "zustand";
import { openChatSettingsSubpage } from "../features/chat-settings/subpage";
import { isOverhaulLook, useOverhaulStore } from "./overhaul.store";
import type { NamedPictureSize } from "../lib/chat-picture-size";
import { createJSONStorage, persist } from "zustand/middleware";
import { useModalSizesStore } from "./modal-sizes.store";
import { generateClientId } from "../lib/utils";
import { SPLIT_PANE, SPLIT_PANE_PHONE_WIDTH } from "../lib/split-view-env";
import {
  DEFAULT_COMPOSER_MENU_PINS,
  normalizeComposerMenuPins,
  type ComposerMenuMode,
  type ComposerMenuModePins,
  type ComposerMenuPins,
} from "../lib/composer-menu-pins";
import {
  getMariAppearancePack,
  isMariPackReleased,
  MARI_APPEARANCE_PACKS,
  resolveMariAppearancePack,
} from "../lib/mari-work-animations";
import {
  IMAGE_STYLE_PROFILES_STORAGE_KEY,
  normalizeImageStyleProfileSettings,
  normalizeQuoteFormat,
  SAFE_CSS_PAINT,
  type ImageStyleProfileSettings,
  type GenerateSpatialMapDraftResponse,
  type LorebookCategory,
  type QuoteFormat,
  type ScenePromptPreferences,
  type ScenePackageOrigin,
  isJsonRecord,
  normalizeMusicPlayerSource,
  type MusicPlayerSource as SharedMusicPlayerSource,
  trimmedStringOrEmpty,
  trimmedStringOrEmpty as normalizeChatWidgetColor,
  stringOrEmpty,
} from "@marinara-engine/shared";
import type { LegacyNoodleNavigationState as NoodleNavigationState } from "../lib/legacy-noodle-navigation";
import { isCssGradient, MARINARA_GRADIENT_PRESET, RAINBOW_GRADIENT_PRESET } from "../lib/css-colors";
import { announceChatFloatingUiDismiss } from "../lib/chat-floating-ui-events";
import { detectConversationTimeZone, normalizeConversationTimeZone } from "../lib/conversation-time-zone";
import {
  normalizeBasicPanelSort,
  normalizeLibrarySort,
  type BasicPanelSort,
  type LibrarySort,
} from "../lib/panel-sort";
import { DEFAULT_APP_LANGUAGE, type AppLanguage } from "../localization/locale-types";
import { deferEditorLeave } from "../lib/editor-leave";
import { readFirstStartLanguage, type FirstStartLanguage } from "../lib/first-start-language";
import { OMNIBAR_ASIDE_DELAY_MS } from "../lib/omnibar-aside-text";
import { stageLegacyFeatureModels } from "../lib/legacy-feature-models";
import { markOmnibarOpenStart } from "../lib/omnibar-open-timing";
import { readUIPersistence, UI_PERSISTENCE, UI_PERSISTENCE_HOST_COPY } from "../lib/ui-persistence";
import type { IntroductionState } from "../lib/ai-introduction-state";
import { addApprovedRemoteImageUrl, normalizeApprovedRemoteImageUrls } from "../lib/remote-images";
import { normalizeChatWidgetFont } from "../lib/font-family";
import { reducedEffectsByHand, type ReducedEffectsSetBy } from "../lib/hardware-acceleration";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { explainBrowserUnavailable } from "../lib/card-browser";
import {
  normalizeUiStyleOverride,
  normalizeUiStyleOverrides,
  normalizeUiStylePresets,
  type UiStyleOverride,
  type UiStyleOverrides,
  type UiStylePreset,
  type UiStyleTargetId,
} from "../lib/ui-style-overrides";
import type { ChatWizardDefaults, ChatWizardMode } from "../lib/chat-wizard-defaults";
import type { MariFieldReview } from "../lib/mari-editor-fields";
import { a11yReduceMotionFromPersisted } from "../lib/reduced-motion";
import {
  readSeasonalPreview,
  seasonalThemeFor,
  seasonYear,
  withSeasonalYear,
  type SeasonalPreview,
  type SeasonalThemeId,
  type SeasonalYears,
} from "../lib/seasonal-themes";

/** UI overhaul: "?" and Search's "Keyboard shortcuts" ask AppShell to open Settings › Shortcuts. */
export const OPEN_SHORTCUTS_PAGE_EVENT = "marinara:open-shortcuts-page";

export type Panel =
  | "chat"
  | "characters"
  | "lorebooks"
  | "presets"
  | "connections"
  | "agents"
  | "personas"
  | "settings"
  | "bot-browser"
  | "extensions";
export type ChatModeShortcut = "conversation" | "roleplay" | "game";
/** Where an impersonate's result goes: posted as your message, or written into the message box as a draft. */
export type ImpersonateResult = "post" | "draft";
/** Settings > Appearance > Chat backgrounds > Theme overlays. */
export type ChatBackgroundOverlays = "full" | "light" | "off";
export function normalizeChatBackgroundOverlays(value: unknown): ChatBackgroundOverlays {
  return value === "light" || value === "off" ? value : "full";
}

/** Not saved: a Home surface the omnibar or a Command Center row asks Home to open. */
export type HomeRequest = { kind: "faq" | "widgets" | "credits" } | { kind: "tab"; tab: string };
export const CHARACTER_LIBRARY_SORT_OPTIONS = [
  "name-asc",
  "name-desc",
  "newest",
  "oldest",
  "favorites",
  "tokens-desc",
  "tokens-asc",
] as const;
export type CharacterLibrarySort = (typeof CHARACTER_LIBRARY_SORT_OPTIONS)[number];
export type CardLibraryKind = "characters" | "personas" | "lorebooks";
export type BotBrowserKind = "cards" | "lorebooks";
/** A Card Browser card to open: `source` is the provider id ("chub"), `id` its card id there, `name` for a search. */
export type BotBrowserCardLookup = { source: string; id: string; name: string };
// Split view: the second side takes the touch (tablet/phone) layout only when its side is narrow (not because of touch).
const SPLIT_PANE_PHONE_QUERY = `(max-width: ${SPLIT_PANE_PHONE_WIDTH - 1}px)`;
export const MOBILE_SHELL_MEDIA_QUERY = SPLIT_PANE
  ? SPLIT_PANE_PHONE_QUERY
  : "(max-width: 767px), (max-width: 1440px) and (hover: none) and (any-pointer: coarse)";
/** UI overhaul: touch tablets held sideways (1024px+ wide) get the desktop shell; portrait keeps the phone shell. */
export const OVERHAUL_MOBILE_SHELL_MEDIA_QUERY = SPLIT_PANE
  ? SPLIT_PANE_PHONE_QUERY
  : "(max-width: 767px), (max-width: 1023px) and (hover: none) and (any-pointer: coarse), (max-width: 1440px) and (hover: none) and (any-pointer: coarse) and (orientation: portrait)";

/** The phone-shell media query in effect (the overhaul lets touch tablets in landscape use the desktop shell). */
export function mobileShellMediaQuery(): string {
  return isOverhaulLook() ? OVERHAUL_MOBILE_SHELL_MEDIA_QUERY : MOBILE_SHELL_MEDIA_QUERY;
}

export function useMobileShellMediaQuery(): string {
  return useOverhaulStore((state) => (state.enabled ? OVERHAUL_MOBILE_SHELL_MEDIA_QUERY : MOBILE_SHELL_MEDIA_QUERY));
}
export const CHARACTER_PANEL_FAVORITE_FILTER_OPTIONS = ["all", "favorites", "non-favorites"] as const;
export type CharacterPanelFavoriteFilter = (typeof CHARACTER_PANEL_FAVORITE_FILTER_OPTIONS)[number];
export const LOREBOOK_PANEL_CATEGORY_OPTIONS = [
  "all",
  "active",
  "world",
  "character",
  "npc",
  "spellbook",
  "uncategorized",
] as const satisfies readonly (LorebookCategory | "all" | "active")[];
export type LorebookPanelCategory = (typeof LOREBOOK_PANEL_CATEGORY_OPTIONS)[number];
export const LOREBOOK_PANEL_SORT_OPTIONS = [
  "name-asc",
  "name-desc",
  "newest",
  "oldest",
  "tokens-desc",
  "tokens-asc",
] as const;
export type LorebookPanelSort = (typeof LOREBOOK_PANEL_SORT_OPTIONS)[number];
export type ResourcePanelSort = BasicPanelSort;
export type ConnectionPanelSort = BasicPanelSort | "custom";
type FontSize = 12 | 14 | 16 | 17 | 19 | 22 | 26 | 30 | 34;
export type VisualTheme = "default" | "sillytavern" | "stage";
export type ChatWidgetPreset = "default" | "dottore" | "mari";
export type ChatWidgetShape = "preset" | "rounded" | "square" | "cut-corner" | "arched";

export function normalizeChatWidgetPreset(value: unknown): ChatWidgetPreset {
  // A phone's app has no Dottore style: a saved one shows the default.
  return value === "mari" || (value === "dottore" && !RUNS_ON_PHONE) ? value : "default";
}

export function normalizeChatWidgetShape(value: unknown): ChatWidgetShape {
  return value === "rounded" || value === "square" || value === "cut-corner" || value === "arched" ? value : "preset";
}

/** No override preserves the existing desktop, phone and custom-theme sizes. */
export function normalizeChatWidgetButtonSize(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(32, Math.min(96, Math.round(value))) : null;
}

export { normalizeChatWidgetColor };
export type ConversationMessageStyle = "classic" | "bubble";
export type ConversationAvatarShape = "circle" | "square";
/** Chat profile pictures on phones: a small one by the name, the full column, or none. */
export type PhoneChatAvatars = "mini" | "full" | "off";
export type TrackerPanelSide = "left" | "right";
/** Which edge of a desktop window the one sidebar (Chats and the panels) docks to; phones and tablets ignore it. */
export type SidebarSide = "left" | "right";

/** Stale or unknown synced values keep the sidebar on the right. */
export function normalizeSidebarSide(value: unknown): SidebarSide {
  return value === "left" ? "left" : "right";
}
export type TrackerThoughtBubbleDisplay = "inline" | "floating";
export type TrackerStatDisplayMode = "bars" | "gauges";
/** The Engine's own music players, or `package:<id>` for a source an installed package registered (Capability API
 *  1.857). */
export type MusicPlayerSource = SharedMusicPlayerSource;
export const TRACKER_TEMPERATURE_UNITS = ["celsius", "fahrenheit"] as const;
export type TrackerTemperatureUnit = (typeof TRACKER_TEMPERATURE_UNITS)[number];
/** The Image settings page's sections. */
export type ImageSettingsTab = "defaults" | "styles" | "canvases" | "prompts";
/** Library > Settings profiles: the row (and `profileDetailId`) that opens Image settings. */
export const IMAGE_SETTINGS_PROFILE_ID = "image-settings";

export { QUICK_REPLIES_SETTINGS_CONTROL_ID } from "../lib/settings-registry";
export const TRACKER_PANEL_SIZE_PROFILES = ["compact", "standard", "expanded"] as const;
export type TrackerPanelSizeProfile = (typeof TRACKER_PANEL_SIZE_PROFILES)[number];
export type TrackerDataPanelSection = "world" | "persona" | "characters" | "inventory" | "quests" | "custom";
export type TrackerPanelCollapsedSections = Partial<Record<TrackerDataPanelSection, boolean>>;
export type TrackerPanelSectionOrder = TrackerDataPanelSection[];
export type EchoChamberSide = "top-left" | "top-right" | "bottom-left" | "bottom-right";
export interface EchoChamberSize {
  width: number;
  height: number;
}
export type UserStatus = "active" | "idle" | "dnd" | "invisible";
export type RoleplayAvatarStyle = "none" | "circles" | "rectangles" | "panel" | "faded";
export const ROLEPLAY_AVATAR_STYLES: readonly RoleplayAvatarStyle[] = [
  "none",
  "circles",
  "rectangles",
  "panel",
  "faded",
];

/** The avatar display in effect: the open chat's own choice, else the global one. */
export function selectRoleplayAvatarStyle(state: {
  chatAvatarStyleOverride: RoleplayAvatarStyle | null;
  roleplayAvatarStyle: RoleplayAvatarStyle;
}) {
  return state.chatAvatarStyleOverride ?? state.roleplayAvatarStyle;
}
export type RoleplayChatPosition = "left" | "center" | "right";

/** Stale or unknown synced values fall back to the centred layout. */
export function normalizeRoleplayChatPosition(value: unknown): RoleplayChatPosition {
  return value === "left" || value === "right" ? value : "center";
}
/** Null retains the automatic column width used before custom sizing was introduced. */
export function normalizeRoleplayChatWidthPercent(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(40, Math.min(100, Math.round(value))) : null;
}
/** Conversation's bubble and message box widths share Roleplay's 40–100% range; null keeps the default width. */
export const normalizeConversationWidthPercent = normalizeRoleplayChatWidthPercent;
export type GameDialogueDisplayMode = "classic" | "stacked";
/** How much of the chat list shows each chat's background as a row banner. */
export type ChatListBackgroundMode = "hover" | "always" | "off";
export type SummaryPopoverSourceMode = "last" | "range";
export const DEFAULT_ROLEPLAY_BACKGROUND_URL = "/api/backgrounds/file/Black.jpg";
const DEFAULT_CONVERSATION_BACKGROUND_IMAGE_OPACITY = 45;
export const MARI_WINDOW_HEIGHT_MIN_REM = 44;
export const MARI_WINDOW_HEIGHT_DEFAULT_REM = 48;
export const MARI_WINDOW_HEIGHT_MAX_REM = 120;
export const MARI_WINDOW_WIDTH_MIN_REM = 44;
export const MARI_WINDOW_WIDTH_DEFAULT_REM = 44;
export const MARI_WINDOW_WIDTH_MAX_REM = 96;

export function normalizeMariWindowHeightRem(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(MARI_WINDOW_HEIGHT_MIN_REM, Math.min(MARI_WINDOW_HEIGHT_MAX_REM, Math.round(value)))
    : MARI_WINDOW_HEIGHT_DEFAULT_REM;
}

export const DEFAULT_CONVO_GRADIENT = {
  defaultsVersion: 2,
  dark: { from: "#121114", to: "#201f22" },
  light: { from: "#f2eff7", to: "#eae6f0" },
} as const;
export const OMNIBAR_WINDOW_WIDTH_MIN_REM = 44;
export const OMNIBAR_WINDOW_WIDTH_DEFAULT_REM = 44;
export const OMNIBAR_WINDOW_WIDTH_MAX_REM = 96;
export const OMNIBAR_WINDOW_HEIGHT_MIN_REM = 36;
export const OMNIBAR_WINDOW_HEIGHT_MAX_REM = 96;

export function normalizeOmnibarWindowWidthRem(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(OMNIBAR_WINDOW_WIDTH_MIN_REM, Math.min(OMNIBAR_WINDOW_WIDTH_MAX_REM, Math.round(value)))
    : OMNIBAR_WINDOW_WIDTH_DEFAULT_REM;
}

export function normalizeOmnibarWindowHeightRem(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(OMNIBAR_WINDOW_HEIGHT_MIN_REM, Math.min(OMNIBAR_WINDOW_HEIGHT_MAX_REM, Math.round(value)))
    : null;
}

export function normalizeMariWindowWidthRem(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(MARI_WINDOW_WIDTH_MIN_REM, Math.min(MARI_WINDOW_WIDTH_MAX_REM, Math.round(value)))
    : MARI_WINDOW_WIDTH_DEFAULT_REM;
}

/** Companion panel width. The minimum lets her dock at 1440px with both sidebars open; her tabs still fit. */
export const MARI_COMPANION_WIDTH_MIN_REM = 20;
export const MARI_COMPANION_WIDTH_DEFAULT_REM = 24;
export const MARI_COMPANION_WIDTH_MAX_REM = 32;

export function normalizeMariCompanionWidthRem(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(MARI_COMPANION_WIDTH_MIN_REM, Math.min(MARI_COMPANION_WIDTH_MAX_REM, Math.round(value * 2) / 2))
    : MARI_COMPANION_WIDTH_DEFAULT_REM;
}

/** Read both local and synced settings. Keep both stops if the user changed either one. */
export function migrateConvoGradient(settings: Record<string, unknown>): boolean {
  const legacy = { from: "#0a0a0e", to: "#1c2133" };
  const flat = "convoGradientFrom" in settings || "convoGradientTo" in settings;
  if (flat) {
    // Before v11 only the dark gradient was stored.
    const { convoGradientFrom: from, convoGradientTo: to } = settings;
    settings.convoGradient ??= {
      dark: { from: typeof from === "string" ? from : legacy.from, to: typeof to === "string" ? to : legacy.to },
      light: DEFAULT_CONVO_GRADIENT.light,
    };
    delete settings.convoGradientFrom;
    delete settings.convoGradientTo;
  }
  const gradient = settings.convoGradient as UIState["convoGradient"] | undefined;
  // The marker travels with the colors through both storage and sync. A later choice of the same
  // two stops belongs to the user, even on a different device.
  if (!gradient || (gradient.defaultsVersion ?? 1) >= DEFAULT_CONVO_GRADIENT.defaultsVersion) return flat;
  const stock = gradient.dark?.from === legacy.from && gradient.dark.to === legacy.to;
  // Start with the default key order. Sync compares JSON fingerprints to recognize an untouched profile.
  settings.convoGradient = {
    ...DEFAULT_CONVO_GRADIENT,
    ...gradient,
    defaultsVersion: DEFAULT_CONVO_GRADIENT.defaultsVersion,
    dark: stock ? DEFAULT_CONVO_GRADIENT.dark : gradient.dark,
  };
  return true;
}

export function normalizeConversationBackgroundImageOpacity(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(100, Math.round(value)))
    : DEFAULT_CONVERSATION_BACKGROUND_IMAGE_OPACITY;
}
export interface FloatingWidgetPosition {
  x: number;
  y: number;
}
export const DEFAULT_MOBILE_MUSIC_WIDGET_POSITION = { x: 16, y: 144 } as const;
export interface SummaryPopoverSettings {
  sourceMode: SummaryPopoverSourceMode;
  contextSize: number | null;
  rangeStart: number | null;
  rangeEnd: number | null;
  hideSummarisedMessages: boolean;
  collapseHiddenMessages: boolean;
}
export interface PendingSpatialMapDraftReview {
  chatId: string;
  result?: GenerateSpatialMapDraftResponse;
  source: "game_setup";
  mode?: "ai" | "template";
  /** Opaque package-owned selection handed from a capability setup surface to its review surface. */
  selection?: unknown;
}

export interface GameSetupLearnedOptions {
  genres: string[];
  tones: string[];
  settings: string[];
  goals: string[];
  preferences: string[];
}

export interface GameSetupRememberedText {
  playerGoals: string;
  preferences: string;
}

/** The chat list's sort (Chats sidebar): Recent, Newest, Oldest, A to Z, Z to A, Most / Fewest messages. */
export type ChatListSort = "recent" | "newest" | "oldest" | "name-asc" | "name-desc" | "messages-desc" | "messages-asc";
const CHAT_LIST_SORTS: readonly ChatListSort[] = [
  "recent",
  "newest",
  "oldest",
  "name-asc",
  "name-desc",
  "messages-desc",
  "messages-asc",
];
export function normalizeChatListSort(value: unknown): ChatListSort {
  return CHAT_LIST_SORTS.includes(value as ChatListSort) ? (value as ChatListSort) : "recent";
}

export const SIDEBAR_WIDTH_MIN = 240;
/** Room for a wide Library or Chat settings on a big screen; the window share below still keeps the page usable. */
export const SIDEBAR_WIDTH_MAX = 640;
export const RIGHT_PANEL_WIDTH_MIN = 280;
export const RIGHT_PANEL_WIDTH_MAX = 640;
/** The one desktop sidebar's width range: both stored widths are kept equal inside it. */
export const SHARED_SIDEBAR_WIDTH_MIN = Math.max(SIDEBAR_WIDTH_MIN, RIGHT_PANEL_WIDTH_MIN);
export const SHARED_SIDEBAR_WIDTH_MAX = Math.min(SIDEBAR_WIDTH_MAX, RIGHT_PANEL_WIDTH_MAX);
/**
 * Measured with docked Chat settings fully expanded in every chat mode (Nov 29): from 380 px nothing overflows, no
 * button row takes an extra line that 459 px (the old docked width) didn't, and the whole list is at most 3.5% taller
 * than at 459. At 320 it was up to 9.6% taller.
 */
export const SHARED_SIDEBAR_WIDTH_DEFAULT = 380;
/** The default before Nov 29: a sidebar still at it was never resized, so it moves to the new default. */
const PREVIOUS_SHARED_SIDEBAR_WIDTH_DEFAULT = 320;

/** The side panes grow with Display Size: the stored width is the one at the default size, times this on screen. */
/** The Display size every other size is drawn against (Default). */
export const DEFAULT_DISPLAY_SIZE_PX = 17;

/**
 * Message text size as CSS: the Chat font size at the Default display size, scaled with Display size like the rest
 * of the app (QC panel 7, p7-07: at Extra extra large everything grew except the story text). A theme's
 * --mari-chat-font-size still wins.
 */
export function chatFontSizeCss(chatFontSize: number): string {
  return `var(--mari-chat-font-size, ${+(chatFontSize / DEFAULT_DISPLAY_SIZE_PX).toFixed(4)}rem)`;
}

export function sidebarScaleForFontSize(fontSize: number) {
  return Math.max(0.7, fontSize / 17);
}

/**
 * The most of the window the side panel may take: 38%, or 30% below 1200px, so a 1024px window keeps about 700px
 * for the page and a Library table keeps its main columns (QC panel 3, p9-13).
 */
export function sidebarWindowShare(viewportWidth: number) {
  return viewportWidth < 1200 ? 0.3 : 0.38;
}

/** Sets the one sidebar's width from a width on screen (docked Chat settings is that sidebar too). */
export function setSharedSidebarDisplayWidth(displayWidth: number) {
  const ui = useUIStore.getState();
  const stored = Math.round(displayWidth / sidebarScaleForFontSize(ui.fontSize));
  const width = Math.max(SHARED_SIDEBAR_WIDTH_MIN, Math.min(SHARED_SIDEBAR_WIDTH_MAX, stored));
  ui.setSidebarWidth(width);
  ui.setRightPanelWidth(width);
}
export const TRACKER_PANEL_SIZE_PROFILE_WIDTHS: Record<TrackerPanelSizeProfile, number> = {
  compact: 280,
  standard: 340,
  expanded: 420,
};

function normalizeEchoChamberSize(value: unknown): EchoChamberSize | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as { width?: unknown; height?: unknown };
  const width = Number(candidate.width);
  const height = Number(candidate.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return {
    width: Math.min(10_000, Math.round(width)),
    height: Math.min(10_000, Math.round(height)),
  };
}

function normalizeEchoChamberSizes(value: unknown): Record<string, EchoChamberSize> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const normalized: Record<string, EchoChamberSize> = {};
  for (const [chatId, size] of Object.entries(value)) {
    if (!chatId.trim()) continue;
    const nextSize = normalizeEchoChamberSize(size);
    if (nextSize) normalized[chatId] = nextSize;
  }
  return normalized;
}

function normalizeEchoChamberSides(value: unknown): Record<string, EchoChamberSide> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const normalized: Record<string, EchoChamberSide> = {};
  for (const [chatId, side] of Object.entries(value)) {
    const normalizedChatId = chatId.trim();
    if (
      !normalizedChatId ||
      typeof side !== "string" ||
      !["top-left", "top-right", "bottom-left", "bottom-right"].includes(side)
    ) {
      continue;
    }
    normalized[normalizedChatId] = side as EchoChamberSide;
  }
  return normalized;
}

interface ImmediateUiStorageSnapshot {
  customCursorEnabled: boolean | undefined;
  chatSettingsMoveTipDismissed: boolean | undefined;
  chatWindowIntroDismissed: boolean | undefined;
  echoChamberSides: string;
  echoChamberSizes: string;
}

function readImmediateUiStorageSnapshot(value: string | null): ImmediateUiStorageSnapshot {
  if (!value) {
    return {
      customCursorEnabled: undefined,
      chatSettingsMoveTipDismissed: undefined,
      chatWindowIntroDismissed: undefined,
      echoChamberSides: "{}",
      echoChamberSizes: "{}",
    };
  }

  try {
    const parsed = JSON.parse(value) as {
      state?: {
        customCursorEnabled?: unknown;
        chatSettingsMoveTipDismissed?: unknown;
        chatWindowIntroDismissed?: unknown;
        echoChamberSideByChatId?: unknown;
        echoChamberSizeByChatId?: unknown;
      };
    };
    return {
      customCursorEnabled:
        typeof parsed.state?.customCursorEnabled === "boolean" ? parsed.state.customCursorEnabled : undefined,
      chatSettingsMoveTipDismissed:
        typeof parsed.state?.chatSettingsMoveTipDismissed === "boolean"
          ? parsed.state.chatSettingsMoveTipDismissed
          : undefined,
      chatWindowIntroDismissed:
        typeof parsed.state?.chatWindowIntroDismissed === "boolean" ? parsed.state.chatWindowIntroDismissed : undefined,
      echoChamberSides: JSON.stringify(normalizeEchoChamberSides(parsed.state?.echoChamberSideByChatId)),
      echoChamberSizes: JSON.stringify(normalizeEchoChamberSizes(parsed.state?.echoChamberSizeByChatId)),
    };
  } catch {
    return {
      customCursorEnabled: undefined,
      chatSettingsMoveTipDismissed: undefined,
      chatWindowIntroDismissed: undefined,
      echoChamberSides: "{}",
      echoChamberSizes: "{}",
    };
  }
}

function shouldFlushUiStorageImmediately(previousValue: string | null, nextValue: string): boolean {
  const previous = readImmediateUiStorageSnapshot(previousValue);
  const next = readImmediateUiStorageSnapshot(nextValue);
  return (
    previousValue === null ||
    previous.customCursorEnabled !== next.customCursorEnabled ||
    previous.chatSettingsMoveTipDismissed !== next.chatSettingsMoveTipDismissed ||
    previous.chatWindowIntroDismissed !== next.chatWindowIntroDismissed ||
    previous.echoChamberSides !== next.echoChamberSides ||
    previous.echoChamberSizes !== next.echoChamberSizes
  );
}
export const TRACKER_PANEL_WIDTH_DEFAULT = TRACKER_PANEL_SIZE_PROFILE_WIDTHS.standard;
export const TRACKER_PANEL_WIDTH_MIN = TRACKER_PANEL_SIZE_PROFILE_WIDTHS.compact;
export const TRACKER_PANEL_WIDTH_MAX = TRACKER_PANEL_SIZE_PROFILE_WIDTHS.expanded;
export const TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR = "#09090b";
export const DEFAULT_APP_BACKGROUND_DARK = "#121114";
export const DEFAULT_APP_BACKGROUND_LIGHT = "#faf8ff";
const DEFAULT_APP_BACKGROUNDS = new Set(["#050312", DEFAULT_APP_BACKGROUND_DARK, DEFAULT_APP_BACKGROUND_LIGHT]);
const LEGACY_DEFAULT_APP_ACCENTS = new Set(["#d4d4d4", "#1a1025"]);
export const DEFAULT_CHAT_TEXT_DARK = "#d4d4d4";
export const DEFAULT_CHAT_TEXT_LIGHT = "#1a1025";
export const DEFAULT_CHAT_CHROME_TEXT_DARK = "#d4d4d4";
export const DEFAULT_CHAT_CHROME_TEXT_LIGHT = "#1a1025";
const IMAGE_DIMENSION_MIN = 64;
const IMAGE_DIMENSION_MAX = 4096;
const GAME_SETUP_LEARNED_LIMIT = 60;
const USER_ACTIVITY_MAX_LENGTH = 120;
const RECENT_USER_ACTIVITY_LIMIT = 8;
export const TRACKER_DATA_PANEL_SECTIONS: TrackerDataPanelSection[] = [
  "world",
  "persona",
  "characters",
  "quests",
  "inventory",
  "custom",
];
const LEGACY_TRACKER_DATA_PANEL_SECTIONS: TrackerDataPanelSection[] = [
  "world",
  "persona",
  "characters",
  "inventory",
  "quests",
  "custom",
];
const ROLEPLAY_AVATAR_SCALE_MIN = 0.75;
const ROLEPLAY_AVATAR_SCALE_MAX = 2.5;
const ROLEPLAY_SPRITE_SCALE_MIN = 0.5;
const ROLEPLAY_SPRITE_SCALE_MAX = 1.75;

const DEFAULT_GAME_SETUP_LEARNED_OPTIONS: GameSetupLearnedOptions = {
  genres: [],
  tones: [],
  settings: [],
  goals: [],
  preferences: [],
};

const DEFAULT_GAME_SETUP_REMEMBERED_TEXT: GameSetupRememberedText = {
  playerGoals: "",
  preferences: "",
};
const DEFAULT_SUMMARY_POPOVER_SETTINGS: SummaryPopoverSettings = {
  sourceMode: "last",
  contextSize: null,
  rangeStart: null,
  rangeEnd: null,
  hideSummarisedMessages: false,
  collapseHiddenMessages: false,
};
const DEFAULT_SCENE_PROMPT_PREFERENCES: ScenePromptPreferences = {
  pov: "third_person",
  tense: "present",
  extraInstructions: "",
};

function normalizeUserActivity(activity: string): string {
  return activity.replace(/\s+/g, " ").trim().slice(0, USER_ACTIVITY_MAX_LENGTH);
}

export function getDefaultAppAccentColor() {
  return MARINARA_GRADIENT_PRESET;
}

/**
 * The accent the visual style shows while the Accent picker is empty: Stage and SillyTavern bring their own
 * (`--primary` in styles/themes/stage.css and sillytavern.css), Marinara its gradient. `nameKey` names it in the
 * picker ("Default Stage brass"), so the picker matches the buttons on screen.
 */
export function getVisualStyleDefaultAccent(visualTheme: VisualTheme, theme: "dark" | "light") {
  if (visualTheme === "stage")
    return theme === "light"
      ? { color: "#a8322f", nameKey: "theming.pickers.defaultAccent.stageCrimson" }
      : { color: "#d9a441", nameKey: "theming.pickers.defaultAccent.stageBrass" };
  if (visualTheme === "sillytavern")
    return {
      color: theme === "light" ? "#3a609a" : "#4a72b0",
      nameKey: "theming.pickers.defaultAccent.sillytavernBlue",
    };
  return { color: getDefaultAppAccentColor(), nameKey: "ui.ui.colorpicker.marinaraGradient" };
}

export type ThemeAutoMode = "off" | "system" | "time";

/** "H:MM" or "HH:MM" (24 h) to "HH:MM"; anything else is the fallback. */
export function normalizeClock(value: unknown, fallback: string): string {
  const match = typeof value === "string" ? /^(\d{1,2}):(\d{2})$/.exec(value.trim()) : null;
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return fallback;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** The scheme "Follow time of day" wants at `now`: Light between the day and night starts. */
export function schemeForTime(now: Date, dayStart: string, nightStart: string): "dark" | "light" {
  const toMinutes = (clock: string) => {
    const [hours, minutes] = clock.split(":").map(Number);
    return (hours ?? 0) * 60 + (minutes ?? 0);
  };
  const minute = now.getHours() * 60 + now.getMinutes();
  const day = toMinutes(dayStart);
  const night = toMinutes(nightStart);
  if (day === night) return "dark";
  const isDay = day < night ? minute >= day && minute < night : minute >= day || minute < night;
  return isDay ? "light" : "dark";
}

export function getDefaultAppAccentPulseMode() {
  // Off everywhere (theming round 2, batch 6): motion is opt-in. Appearance > Accent Pulse turns it on.
  return false;
}

export function getDefaultAppBackgroundColor(theme: "dark" | "light") {
  return theme === "light" ? DEFAULT_APP_BACKGROUND_LIGHT : DEFAULT_APP_BACKGROUND_DARK;
}

export function getDefaultChatTextColor(theme: "dark" | "light") {
  return theme === "light" ? DEFAULT_CHAT_TEXT_LIGHT : DEFAULT_CHAT_TEXT_DARK;
}

export function getDefaultChatChromeTextColor(theme: "dark" | "light") {
  return theme === "light" ? DEFAULT_CHAT_CHROME_TEXT_LIGHT : DEFAULT_CHAT_CHROME_TEXT_DARK;
}

export function normalizeCharacterLibrarySort(value: unknown): CharacterLibrarySort {
  return CHARACTER_LIBRARY_SORT_OPTIONS.includes(value as CharacterLibrarySort)
    ? (value as CharacterLibrarySort)
    : "name-asc";
}

function normalizeCharacterPanelFavoriteFilter(value: unknown): CharacterPanelFavoriteFilter {
  return CHARACTER_PANEL_FAVORITE_FILTER_OPTIONS.includes(value as CharacterPanelFavoriteFilter)
    ? (value as CharacterPanelFavoriteFilter)
    : "all";
}

function normalizeLorebookPanelCategory(value: unknown): LorebookPanelCategory {
  return LOREBOOK_PANEL_CATEGORY_OPTIONS.includes(value as LorebookPanelCategory)
    ? (value as LorebookPanelCategory)
    : "all";
}

export function normalizeLorebookPanelSort(value: unknown): LorebookPanelSort {
  // The old Token Budget sort ("tokens") lands on the size sort that replaced it.
  if (value === "tokens") return "tokens-desc";
  return LOREBOOK_PANEL_SORT_OPTIONS.includes(value as LorebookPanelSort) ? (value as LorebookPanelSort) : "name-asc";
}

function normalizePanelStringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function normalizeScrollTop(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

const mobileShellQueries = new Map<string, MediaQueryList>();

export function isMobileShellViewport(): boolean {
  if (typeof window === "undefined") return false;
  // Split view's second side: the phone layout when its side is narrow, the computer layout otherwise.
  if (SPLIT_PANE) return window.innerWidth < SPLIT_PANE_PHONE_WIDTH;
  const query = mobileShellMediaQuery();
  let mobileShellQuery = mobileShellQueries.get(query);
  if (!mobileShellQuery) {
    mobileShellQuery = window.matchMedia(query);
    mobileShellQueries.set(query, mobileShellQuery);
  }
  if (mobileShellQuery.matches) return true;
  // Consistency audit T4: the new layout has one sidebar, and its switch points are the fixed widths in
  // the media query. A sidebar width setting must never flip the whole app to the phone layout.
  if (isOverhaulLook()) return false;
  const { sidebarWidth, rightPanelWidth } = useUIStore.getState();
  // Reserve twice the sidebar width plus room for the topbar controls. Twice is the room two docked sidebars
  // needed; it stays so that the switch to the phone layout does not move. Checking capacity, not open panels,
  // avoids layout flips while switching panels.
  return window.innerWidth < 2 * (rightPanelWidth || sidebarWidth) + 384;
}

function dismissChatFloatingUiForMobilePanel(open: boolean) {
  if (open && isMobileShellViewport()) announceChatFloatingUiDismiss();
}

/** Security audit: a colour setting that would load something (url(), image-set()) or break out of
 *  its value is dropped; these values go straight into style properties. */
function safePaint(value: unknown) {
  const normalized = typeof value === "string" ? value.trim() : "";
  return SAFE_CSS_PAINT.test(normalized) ? normalized : "";
}

function normalizeAppAccentColor(value: unknown) {
  const normalized = safePaint(value);
  return LEGACY_DEFAULT_APP_ACCENTS.has(normalized.toLowerCase()) ? "" : normalized;
}

export function normalizeAppBackgroundColor(value: unknown) {
  const normalized = safePaint(value);
  return DEFAULT_APP_BACKGROUNDS.has(normalized.toLowerCase()) ? "" : normalized;
}

function clampImageDimension(value: number) {
  const rounded = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(IMAGE_DIMENSION_MIN, Math.min(IMAGE_DIMENSION_MAX, rounded));
}

function clampTrackerPanelWidth(value: unknown) {
  const width = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : TRACKER_PANEL_WIDTH_DEFAULT;
  return Math.max(TRACKER_PANEL_WIDTH_MIN, Math.min(TRACKER_PANEL_WIDTH_MAX, width));
}

export function getTrackerPanelWidthForProfile(profile: TrackerPanelSizeProfile) {
  return TRACKER_PANEL_SIZE_PROFILE_WIDTHS[profile] ?? TRACKER_PANEL_SIZE_PROFILE_WIDTHS.standard;
}

export function normalizeTrackerPanelSizeProfile(value: unknown, legacyWidth?: unknown): TrackerPanelSizeProfile {
  if (TRACKER_PANEL_SIZE_PROFILES.includes(value as TrackerPanelSizeProfile)) {
    return value as TrackerPanelSizeProfile;
  }

  const width =
    typeof legacyWidth === "number" && Number.isFinite(legacyWidth) ? clampTrackerPanelWidth(legacyWidth) : null;
  if (width !== null) {
    if (width <= 300) return "compact";
    if (width >= 380) return "expanded";
  }

  return "standard";
}

export function normalizeTrackerPanelCollapsedSections(value: unknown): TrackerPanelCollapsedSections {
  const raw = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const collapsed: TrackerPanelCollapsedSections = {};
  for (const section of TRACKER_DATA_PANEL_SECTIONS) {
    if (raw[section] === true) collapsed[section] = true;
  }
  return collapsed;
}

export function normalizeTrackerPanelSectionOrder(value: unknown): TrackerPanelSectionOrder {
  const order: TrackerPanelSectionOrder = [];
  const seen = new Set<TrackerDataPanelSection>();
  const raw = Array.isArray(value) ? value : [];

  for (const section of raw) {
    if (!TRACKER_DATA_PANEL_SECTIONS.includes(section as TrackerDataPanelSection)) continue;
    const validSection = section as TrackerDataPanelSection;
    if (seen.has(validSection)) continue;
    seen.add(validSection);
    order.push(validSection);
  }

  for (const section of TRACKER_DATA_PANEL_SECTIONS) {
    if (!seen.has(section)) order.push(section);
  }

  if (order.every((section, index) => section === LEGACY_TRACKER_DATA_PANEL_SECTIONS[index])) {
    return [...TRACKER_DATA_PANEL_SECTIONS];
  }

  const inventoryIndex = order.indexOf("inventory");
  const customIndex = order.indexOf("custom");
  if (inventoryIndex >= 0 && customIndex >= 0 && inventoryIndex > customIndex) {
    order.splice(inventoryIndex, 1);
    order.splice(customIndex, 0, "inventory");
  }

  return order;
}

function normalizeSummaryPopoverSettings(value: unknown): SummaryPopoverSettings {
  const raw = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const numberOrNull = (next: unknown) => (typeof next === "number" && Number.isFinite(next) ? Math.round(next) : null);

  return {
    sourceMode: raw.sourceMode === "range" ? "range" : "last",
    contextSize: numberOrNull(raw.contextSize),
    rangeStart: numberOrNull(raw.rangeStart),
    rangeEnd: numberOrNull(raw.rangeEnd),
    hideSummarisedMessages: raw.hideSummarisedMessages === true,
    collapseHiddenMessages: raw.collapseHiddenMessages === true,
  };
}

export function normalizeScenePromptPreferences(value: unknown): ScenePromptPreferences {
  const raw = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const pov =
    raw.pov === "first_person" || raw.pov === "second_person" || raw.pov === "third_person"
      ? raw.pov
      : DEFAULT_SCENE_PROMPT_PREFERENCES.pov;
  const tense =
    raw.tense === "past" || raw.tense === "present" || raw.tense === "future"
      ? raw.tense
      : DEFAULT_SCENE_PROMPT_PREFERENCES.tense;
  const extraInstructions =
    typeof raw.extraInstructions === "string" ? raw.extraInstructions.trim().slice(0, 2000) : "";
  const promptPresetId = typeof raw.promptPresetId === "string" ? raw.promptPresetId.trim() || null : null;
  return { pov, tense, extraInstructions, promptPresetId };
}

export function normalizeConversationMessageStyle(value: unknown): ConversationMessageStyle {
  return value === "bubble" || value === "classic" ? value : "classic";
}

export function normalizeConversationAvatarShape(value: unknown): ConversationAvatarShape {
  return value === "square" ? "square" : "circle";
}

export function normalizePhoneChatAvatars(value: unknown): PhoneChatAvatars {
  return value === "full" || value === "off" ? value : "mini";
}

export function normalizeTrackerThoughtBubbleDisplay(value: unknown): TrackerThoughtBubbleDisplay {
  return value === "inline" || value === "floating" ? value : "inline";
}

export function normalizeTrackerStatDisplayMode(value: unknown): TrackerStatDisplayMode {
  return value === "gauges" ? "gauges" : "bars";
}

export function normalizeTrackerTemperatureUnit(value: unknown): TrackerTemperatureUnit {
  return TRACKER_TEMPERATURE_UNITS.includes(value as TrackerTemperatureUnit)
    ? (value as TrackerTemperatureUnit)
    : "celsius";
}

function normalizeTrackerPanelBackgroundColor(value: unknown) {
  if (typeof value !== "string") return TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR;
  return value.trim() || TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR;
}

function normalizeDefaultRoleplayBackground(value: unknown) {
  if (typeof value !== "string") return DEFAULT_ROLEPLAY_BACKGROUND_URL;
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_ROLEPLAY_BACKGROUND_URL;
  if (trimmed.startsWith("/api/backgrounds/file/")) return trimmed;
  if (trimmed.startsWith("/") || /^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  return `/api/backgrounds/file/${encodeURIComponent(trimmed)}`;
}

function normalizeLearnedGameSetupOption(value: unknown) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 160);
}

function normalizeRememberedGameSetupText(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 2000);
}

function mergeLearnedGameSetupOptions(existing: string[] | undefined, incoming: unknown[]) {
  const byKey = new Map<string, string>();

  for (const value of existing ?? []) {
    const normalized = normalizeLearnedGameSetupOption(value);
    if (normalized) byKey.set(normalized.toLowerCase(), normalized);
  }

  for (const value of [...incoming].reverse()) {
    const normalized = normalizeLearnedGameSetupOption(value);
    if (!normalized) continue;
    byKey.delete(normalized.toLowerCase());
    byKey.set(normalized.toLowerCase(), normalized);
  }

  return [...byKey.values()].reverse().slice(0, GAME_SETUP_LEARNED_LIMIT);
}

/** Legacy browser-local custom theme preserved for one-time migration. */
export interface CustomTheme {
  id: string;
  name: string;
  /** Raw CSS that gets injected as a <style> tag */
  css: string;
  /** When this theme was installed */
  installedAt: string;
}

/** A user-defined quick reply that sends a fixed prompt, macro, or slash command. */
export interface CustomQuickReply {
  id: string;
  label: string;
  content: string;
  /** Emoji shown on the compact Roleplay quick-reply rail. */
  icon?: string;
}

export type MariPanelSortMode = "az" | "za" | "newest" | "oldest";
export type MariEditViewMode = "easy" | "raw";

export type ContextMenuSurface = "library" | "chat" | "chatBackground";
export type ContextMenuSurfaces = Record<ContextMenuSurface, boolean>;

export const DEFAULT_CONTEXT_MENU_SURFACES: ContextMenuSurfaces = {
  library: true,
  chat: true,
  chatBackground: true,
};

function normalizeContextMenuSurfaces(value: unknown): ContextMenuSurfaces {
  if (!value || typeof value !== "object") return { ...DEFAULT_CONTEXT_MENU_SURFACES };
  const record = value as Record<string, unknown>;
  return {
    library: record.library !== false,
    chat: record.chat !== false,
    chatBackground: record.chatBackground !== false,
  };
}

export interface UIState {
  /** Transient: the initial cross-device settings fetch has settled. */
  settingsSyncReady: boolean;
  showHomeBrowserAddressBar: boolean;
  sidebarOpen: boolean;
  /** Transient: a fight on a board hides the chat list while its screen is up. `sidebarOpen` stays the
   *  player's own choice; what is drawn is `selectSidebarShown`. Opening or closing the list clears it. */
  sidebarHiddenForFight: boolean;
  sidebarWidth: number;
  rightPanelOpen: boolean;
  rightPanelWidth: number;
  rightPanel: Panel;
  sidebarSide: SidebarSide;
  trackerPanelEnabled: boolean;
  /** This chat uses the Tracker Panel; its runtime visibility lives in the floating-window store. */
  trackerPanelOpen: boolean;
  trackerPanelOpenByChatId: Record<string, boolean>;
  trackerPanelSide: TrackerPanelSide;
  trackerPanelHideHudWidgets: boolean;
  trackerPanelUseExpressionSprites: boolean;
  trackerPanelThoughtBubbleDisplay: TrackerThoughtBubbleDisplay;
  trackerStatDisplayMode: TrackerStatDisplayMode;
  trackerPanelDockedThoughtsAlwaysVisible: boolean;
  trackerPanelSizeProfile: TrackerPanelSizeProfile;
  trackerPanelBackgroundColor: string;
  trackerTemperatureUnit: TrackerTemperatureUnit;
  trackerPanelCollapsedSections: TrackerPanelCollapsedSections;
  trackerPanelSectionOrder: TrackerPanelSectionOrder;
  settingsTab: string;
  /** Transient control id that the Settings panel should reveal and focus. */
  settingsTargetControlId: string | null;
  /** A settings section to scroll to, when the jump names a section rather than one control. */
  settingsTargetSectionId: string | null;
  /** Not saved: the Image settings page's open section (Library > Settings profiles); null is its hub on phones. */
  imageSettingsTab: ImageSettingsTab | null;
  /** Not saved: a Home surface to open once Home mounts (see `requestHome`). */
  homeRequest: HomeRequest | null;
  /**
   * Not saved: the Home tab being shown (`"home"` or an installed package's id). It lives here because the desktop
   * shell unmounts Home under every full-page surface, so Back must find the tab the user left. Opening a chat
   * resets it (AppShell); `closeAllDetails` leaves it alone.
   */
  homeTab: string;
  /**
   * Not saved: a Home browser package is in fullscreen (HomeBrowserHub). The top bar hides while it is, so the
   * package takes the whole screen.
   */
  homeBrowserFullscreen: boolean;
  /**
   * Not saved: the chat (and Chat Settings section) whose drawer opened the full-page surface now showing. The drawer
   * closes first, so nothing else remembers it: popping the last surface turns this into `chatSettingsRequest`.
   */
  chatSettingsReturn: ChatSettingsReturn | null;
  /** Not saved: reopen Chat Settings once the chat shows again (ChatArea consumes it; the desktop shell remounts it). */
  chatSettingsRequest: ChatSettingsReturn | null;
  /** One-shot: the Chat Summary entry Active Context's Open asked for (#11136); the Chat Summary panel opens it. */
  chatSummaryEntryRequest: { chatId: string; entryId: string } | null;
  /** Not saved: the What's New window should open again (see `requestWhatsNew`). */
  whatsNewRequested: boolean;
  modal: { type: string; props?: Record<string, unknown> } | null;
  /** Not saved: an Advanced Memory scene to open, or a Fix to start, once its Chat Settings section shows. */
  advancedMemoryRequest: { chatId: string; sceneId?: string; fix?: boolean } | null;
  theme: "dark" | "light";
  /** Switch the colour scheme by itself: "system" follows the OS, "time" uses the day hours below. */
  themeAuto: ThemeAutoMode;
  /** "HH:MM" when Light mode starts while themeAuto is "time". */
  themeDayStart: string;
  /** "HH:MM" when Dark mode starts while themeAuto is "time". */
  themeNightStart: string;
  /** Background for Dark mode (and, from before the split, for both schemes). */
  appBackgroundColor: string;
  /** Accent for Dark mode, and Light mode's too while appAccentColorLight is empty. */
  appAccentColor: string;
  /** Light mode's own background ("" = the Light scheme default). */
  appBackgroundColorLight: string;
  /** Light mode's own accent ("" = use appAccentColor). */
  appAccentColorLight: string;
  /** The person's own Appearance values for the settings the picked theme changed, so switching the
   *  theme off (or to another theme) puts them back. Null while no theme has changed anything. */
  themeOwnLook: { settings: Record<string, unknown>; keys: string[] } | null;
  /** A character's default custom theme for its chats (character id → theme id, "" = Default). */
  characterThemeDefaults: Record<string, string>;
  /** Show a chat's background behind the side panels too (they turn translucent). */
  chatArtBehindPanels: boolean;
  /** Accessibility: line height multiplier for reading text (1 = the app's own). */
  a11yLineHeight: number;
  /** Accessibility: extra letter spacing in em (0 = none). */
  a11yLetterSpacing: number;
  /** Accessibility: thick, high-contrast focus rings on every control. */
  a11yStrongFocus: boolean;
  /** Accessibility: high-contrast colours. "system" follows the OS (prefers-contrast: more). */
  a11yContrast: "system" | "on" | "off";
  /** Accessibility: blue/orange instead of green/red for status, gauges and danger. */
  a11yColorBlindSafe: boolean;
  /** Appearance > Accessibility > Backdrop strength: how strongly a theme's art shows, 0-100. */
  a11yBackdropStrength: number;
  appAccentPulseMode: boolean;
  appAccentRgbMode: boolean;
  /** Lays a see-through wash of the accent color over every floating menu (`data-menu-tint`, globals.css 4a3). */
  tintMenus: boolean;
  customCursorEnabled: boolean;
  /** Effects › Reduce ambient effects: particles, rotating previews, text reveal, accent animation. */
  reduceAmbientEffects: boolean;
  /** Accessibility › Reduce motion: transitions and animations everywhere; it turns ambient effects down too. */
  a11yReduceMotion: boolean;
  reduceAmbientEffectsSetBy: ReducedEffectsSetBy;
  /** Dice rolls show as a short line of text instead of animated dice (Settings → Appearance → App). */
  diceRollsAsText: boolean;
  /** User restyling of curated interface regions (Settings → Appearance); persisted and synced. */
  uiStyleOverrides: UiStyleOverrides;
  /** The user's saved style presets (a library that "Reset appearance" keeps); persisted and synced. */
  uiStylePresets: UiStylePreset[];
  /** Transient: the full-screen element picker is open. */
  uiStylePickMode: boolean;
  /** Transient: the region the style editor is editing. */
  uiStyleSelectedTarget: UiStyleTargetId | null;
  /** Transient: the unsaved draft layered over `uiStyleOverrides` while editing. */
  uiStylePreview: { target: UiStyleTargetId; override: UiStyleOverride | null } | null;
  mariPanelSortMode: MariPanelSortMode;
  /** The omnibar aside may answer a dead-end query without being asked. */
  omnibarAsideEnabled: boolean;
  /** False until the aside has answered once and explained itself in place. */
  omnibarAsideDisclosed: boolean;
  /** Idle time after a dead-end query before the aside calls a model. */
  omnibarAsideDelayMs: number;
  mariEditViewMode: MariEditViewMode;
  /** Desktop window height, capped to the available viewport. */
  mariWindowHeightRem: number;
  /** Desktop window width, in rem. Only Professor Mari's window uses it. */
  mariWindowWidthRem: number;
  /** Desktop: Prof. Mari docks as a companion panel beside an open editor (header toggle). */
  mariCompanionDocked: boolean;
  /** Companion panel width in rem. */
  mariCompanionWidthRem: number;
  /** Scroll root of the open editor that offers the companion panel. Not persisted. */
  mariCompanionRoot: HTMLElement | null;
  omnibarWindowWidthRem: number;
  /** Search window height in rem; null sizes it to its results, as before. */
  omnibarWindowHeightRem: number | null;
  /** The user's usual look and voice, kept through temporary holiday switches. */
  mariAppearancePackId: string;
  /** A manual choice lasts for this occurrence of the event, including the party's hours past midnight. */
  mariSeasonChoices: Partial<Record<SeasonalThemeId, { year: number; packId: string }>>;
  /** Permanent play-time unlocks and official event debuts. */
  mariUnlockedPackIds: string[];
  chatBackground: string | null;
  /** Last picked background URLs, newest first; kept on this device only. */
  recentChatBackgrounds: string[];
  /** Default background applied when a Roleplay chat has no saved background yet. */
  defaultRoleplayBackground: string;
  /** Native blur applied to selected chat/game background images, in px. */
  chatBackgroundBlur: number;
  /**
   * How strongly a theme's layers over the chat background show (the tint, grid and edge shading
   * over a Roleplay picture, the colour veil over a Conversation picture): "full" as the theme drew
   * them, "light" at under half strength, "off" for the picture as it is. Message panels stay.
   */
  chatBackgroundOverlays: ChatBackgroundOverlays;
  /** Persisted opacity applied to conversation background images, as a percentage. */
  conversationBackgroundImageOpacity: number;
  /** When set, the main area shows the full-page character editor instead of chat */
  characterDetailId: string | null;
  /** When set, the main area shows the full-page lorebook editor instead of chat */
  lorebookDetailId: string | null;
  /** In-app clipboard, intentionally not persisted or synced between devices. */
  lorebookLinkClipboard: { characterIds: string[]; personaIds: string[] } | null;
  /** When set, the main area shows the full-page preset editor instead of chat */
  presetDetailId: string | null;
  /** One-shot tab the preset editor should open to. */
  presetDetailInitialTab: string | null;
  /**
   * When set, the main area shows the settings profile editor: a profile id, or `new:<mode>` for a profile that
   * isn't saved yet.
   */
  profileDetailId: string | null;
  /** When set, the main area shows the full-page connection editor instead of chat */
  connectionDetailId: string | null;
  /** When set, the main area shows the full-page agent editor. Value is the agent *type* id (e.g. "world-state") */
  agentDetailId: string | null;
  /** When set, the main area shows the full-page tool editor */
  toolDetailId: string | null;
  /** When set, the main area shows the full-page persona editor */
  personaDetailId: string | null;
  /** When set, the main area shows the full-page regex script editor */
  regexDetailId: string | null;
  /** The primary field currently focused in an open editor, for Mari omnibar handoff. Transient, never persisted. */
  activeEditorField: { id: string; label: string } | null;
  /** Last failed account Test in this browser; only a successful Test clears it. */
  connectionTestFailures: Record<string, string>;
  setConnectionTestFailure: (accountId: string, message: string | null) => void;
  /** Typed reason from the latest completed saved-account Test. Transient, never persisted or synced. */
  connectionTestErrorCodes: Record<string, "AUTH_REJECTED">;
  setConnectionTestErrorCode: (accountId: string, code: "AUTH_REJECTED" | null) => void;
  /** Current text of the field that had focus when the omnibar opened. Transient, never persisted. */
  mariFieldDraft: { fieldId: string; value: string; selection?: string } | null;
  /** Prof. Mari asks the open editor to show this field: scroll to it and pulse it once. Transient. */
  /** `scroll: false` pulses the field in place (companion hover). */
  mariRevealField: { entityId: string; path: string; scroll?: boolean } | null;
  /** The editor field a running Prof. Mari step is writing, for its working glow. Transient. */
  mariWorkingField: { entityId: string; path: string } | null;
  /** Chat Settings › Wardrobe asks the card editor that opens next to unfold this item (#10155). Transient. */
  wardrobeRevealItem: { entityId: string; itemId: string } | null;
  revealWardrobeItem: (item: { entityId: string; itemId: string } | null) => void;
  /** Her text so far while she writes character fields: character id → editor field id → text. Transient. */
  mariFieldStream: Record<string, Record<string, string>> | null;
  /** Her change to a character as the editor shows it in the fields: waiting for Keep, or kept
   * with Undo. Published by her open chat, which owns the replies. Transient. */
  mariFieldReview: MariFieldReview | null;
  /** The open editor's plain save, which her chat runs before a send whose writes skip review. Transient. */
  mariEditorSave: (() => Promise<"saved" | "clean" | "failed">) | null;
  /** Fields of her held change that wait in the open character editor. Transient. */
  mariFieldWaitingCount: number;
  /** Fields of the held change (by its message id) the user declined; every Accept sends them. Transient. */
  mariFieldDeclined: { key: string; fields: Array<{ entityId: string; fieldId: string }> };
  /**
   * The most recent recoverable app failure, so the omnibar can answer "fix this".
   * `retry` is a serializable target the omnibar maps to a real action, never a
   * captured callback. Transient, never persisted.
   */
  lastAppError: {
    message: string;
    code?: string;
    action?: string;
    /** The chat the error belongs to, when the error is chat-scoped (e.g. a failed reply). */
    chatId?: string;
    retry?: { kind: "open-connection"; id: string } | { kind: "open-agent"; id: string };
  } | null;
  /** When set, the main area shows the hierarchical map editor for this chat */
  spatialMapDetailChatId: string | null;
  /** One-shot generated map preview handed from Game setup into the spatial editor. Never persisted. */
  pendingSpatialMapDraftReview: PendingSpatialMapDraftReview | null;
  /** Pre-selected target characters for a NEW regex script opened via openRegexDetail("__new__") */
  regexDetailDefaultCharacterIds: string[] | null;
  /**
   * New layout: what a New character / persona / lorebook / preset draft starts with (a name, a lorebook's category
   * or the character it is linked to), from the create request it replaced. Never persisted.
   */
  newDraftProps: Record<string, unknown> | null;
  /** Pre-selected preset targets when adding a script from a preset's Regex tab. */
  regexDetailDefaultPresetIds: string[] | null;
  /** Where to return when the regex editor closes — e.g. back to a character's Advanced tab */
  regexDetailReturn: ({ characterId: string; tab?: string } | { presetId: string }) | null;
  /** One-shot tab the character editor should open to (set by the regex-editor return path) */
  characterDetailInitialTab: string | null;
  /** One-shot tab the lorebook editor should open to. */
  lorebookDetailInitialTab: string | null;
  /** One-shot entry the lorebook editor should open expanded. */
  lorebookDetailInitialEntryId: string | null;
  /** One-shot field on the lorebook's Overview tab to scroll into view (e.g. the checkup's budget link). */
  lorebookDetailInitialField: string | null;
  /** One-shot tab the persona editor should open to. */
  personaDetailInitialTab: string | null;
  /** When true, the main area shows the browser */
  botBrowserOpen: boolean;
  /** What the browser shows: character/persona cards, or lorebooks. */
  botBrowserKind: BotBrowserKind;
  /** A card for the browser to show when it opens ("Check for update" in a character's editor); it clears it. */
  botBrowserCardLookup: BotBrowserCardLookup | null;
  /** When true, the main area shows the game assets browser */
  gameAssetsBrowserOpen: boolean;
  /** When true, the main area shows the Noodle social timeline */
  noodleOpen: boolean;
  /** Last persona selected inside Noodle, persisted per browser. */
  noodleSelectedPersonaId: string | null;
  /** Last stable surface viewed inside Noodle or NoodleR, persisted per browser. */
  noodleNavigation: NoodleNavigationState;
  /** When true, the main area shows the full-page character library */
  characterLibraryOpen: boolean;
  /** Which resource collection the shared full-page card library displays */
  cardLibraryKind: CardLibraryKind;
  /** When true, the main area shows the full-page downloadable agent catalog */
  agentCatalogOpen: boolean;
  /**
   * The agent page the catalog shows, or null for its front page. Set when the catalog opens and kept current by
   * the catalog while it is mounted, so Back from an agent's Settings returns to the page that was being viewed.
   */
  agentCatalogInitialPackageId: string | null;
  /** Last selected character card inside the full-page character library */
  characterLibrarySelectedId: string | null;
  /** Optional card to reveal when opening from a library shortcut; not persisted. */
  characterLibraryInitialId: string | null;
  /** Last selected persona card inside the full-page card library */
  personaLibrarySelectedId: string | null;
  /** Last selected lorebook inside the full-page card library */
  lorebookLibrarySelectedId: string | null;
  /** Last selected sort order for character lists and the full-page character library */
  characterLibrarySort: CharacterLibrarySort;
  /** Last selected sort order for the full-page persona library */
  personaLibrarySort: LibrarySort;
  /** Last selected sort order for the full-page lorebook library */
  lorebookLibrarySort: LibrarySort;
  /** Search text for the compact Characters panel */
  characterPanelSearch: string;
  /** Included tag filters for the compact Characters panel */
  characterPanelIncludedTags: string[];
  /** Excluded tag filters for the compact Characters panel */
  characterPanelExcludedTags: string[];
  /** Tag match mode ("all" = AND, "any" = OR) for the compact Characters panel */
  characterPanelTagMode: "all" | "any";
  /** Whether the compact Characters panel tag filter shelf is expanded */
  characterPanelTagsExpanded: boolean;
  /** Favorite filter for the compact Characters panel */
  characterPanelFavoriteFilter: CharacterPanelFavoriteFilter;
  /** Last scroll offset for the compact Characters panel */
  characterPanelScrollTop: number;
  /** Last scroll offset for the full-page Character Library list */
  characterLibraryScrollTop: number;
  /** Last scroll offset for the full-page Persona Library list */
  personaLibraryScrollTop: number;
  /** Last scroll offset for the full-page Lorebook Library list */
  lorebookLibraryScrollTop: number;
  /** The library filling the window, if any. Not saved. */
  /** Selected category for the compact Lorebooks panel */
  lorebookPanelCategory: LorebookPanelCategory;
  /** Search text for the compact Lorebooks panel */
  lorebookPanelSearch: string;
  /** Sort order for the compact Lorebooks panel */
  lorebookPanelSort: LorebookPanelSort;
  /** Selected tag filter for the compact Lorebooks panel (legacy single tag) */
  lorebookPanelActiveTag: string | null;
  /** Included tag filters for the compact Lorebooks panel */
  lorebookPanelIncludedTags: string[];
  /** Excluded tag filters for the compact Lorebooks panel */
  lorebookPanelExcludedTags: string[];
  /** Tag match mode ("all" = AND, "any" = OR) for the compact Lorebooks panel */
  lorebookPanelTagMode: "all" | "any";
  /** Whether the compact Lorebooks panel tag/category shelf is expanded */
  lorebookPanelTagsExpanded: boolean;
  /** Sort order for imported characters in the Browser panel */
  botBrowserPanelSort: ResourcePanelSort;
  /** Sort order for the compact Presets panel */
  presetPanelSort: LibrarySort;
  /** Sort order of the Chats list (every mode) */
  chatListSort: ChatListSort;
  /** Sort order for the compact Connections panel */
  /** Sort order for the compact Agents panel */
  agentPanelSort: ResourcePanelSort;
  libraryManualOrders: Record<string, { active: boolean; ids: string[] }>;
  /** True when any open detail editor has unsaved changes */
  editorDirty: boolean;
  /** True while a Connections editor saves; job settings windows stay open until it ends */
  connectionSaving: boolean;
  /** Mobile-only return target for detail editors opened from a right panel */
  detailReturnRightPanel: Panel | null;
  /** Surfaces Back returns to, oldest first. In memory only: never persisted or synced. */
  mainSurfaceHistory: MainSurfaceSnapshot[];

  // Settings (persisted)
  fontSize: FontSize;
  language: AppLanguage;
  /** Font size for chat messages (px) */
  chatFontSize: number;
  /** Default picture size for chats without their own */
  chatPictureSize: NamedPictureSize;
  /** Custom font family name (empty = default Inter) */
  fontFamily: string;
  chatWidgetPreset: ChatWidgetPreset;
  chatWidgetFont: string;
  chatWidgetShape: ChatWidgetShape;
  chatWidgetButtonSize: number | null;
  chatWidgetBorderColor: string;
  chatWidgetBackgroundColor: string;
  chatWidgetTextColor: string;
  chatWidgetApplyFont: boolean;
  chatWidgetApplyShape: boolean;
  chatWidgetApplyColors: boolean;
  enableStreaming: boolean;
  debugMode: boolean;
  /** When true, warn when an agent uses the configured default connection. */
  showPaidAgentConnectionWarning: boolean;
  /** When true, a chat's own model pick says so in a toast with Undo and Make it my Main model (#10474). */
  showChatModelPickNotice: boolean;
  /** Typewriter speed: 1 (very slow) to 100 (instant). Controls how fast streaming tokens appear. */
  streamingSpeed: number;
  /** When true, Game mode narration segments are revealed in full as soon as they become active. */
  gameInstantTextReveal: boolean;
  /**
   * When true, the mouse wheel skips through past assistant turns in Game mode (up = back,
   * down = forward) and clicking the scene background acts like the Next button. While
   * scrolled into the past, the Next button changes to "Return" so the player can jump back
   * to where they were reading.
   */
  gameMiddleMouseNav: boolean;
  /** Game mode dialogue layout: classic VN box or a VN box with a scrollable segment history above it. */
  gameDialogueDisplayMode: GameDialogueDisplayMode;
  /**
   * Game mode narration box collapsed to its handle, so the scene, map or Experience behind it
   * is visible. The player's standing preference — the box still opens itself whenever it holds
   * something they must act on (a turn to type, a segment to advance).
   */
  gameNarrationCollapsed: boolean;
  /**
   * Chat-list row banners. "hover" (default) paints the active and hovered rows; touch
   * devices have no hover, so there it means the active row only. "always" paints every
   * row — more images decoded at once, though the sidebar requests downscaled copies.
   */
  chatListBackgrounds: ChatListBackgroundMode;
  /** Chats list: the time a chat was last used, at the row's end (shown by default). */
  chatListShowTime: boolean;
  /** Chats list: each chat's message count at the row's end (shown by default). */
  chatListShowMessages: boolean;
  /** Game narration text speed: 1 (very slow) to 100 (instant). Controls the typewriter in game mode. */
  gameTextSpeed: number;
  /** Delay in ms between auto-advancing narration segments when auto-play is enabled. */
  gameAutoPlayDelay: number;
  /** When true, image generation requests are sent one at a time for providers that reject concurrent jobs. */
  queueImageGenerationRequests: boolean;
  /** When true, generated image prompts are shown for review before supported provider calls are sent. */
  reviewImagePromptsBeforeSend: boolean;
  /** When true, the composer's Generate a picture form has the chat's Prompt Model write the image prompt. */
  composerPictureWritesPrompt: boolean;
  saveGeneratedImagesAsWebp: boolean;
  generatedImageWebpQuality: number;
  autoSaveGeneratedImagesToGalleries: boolean;
  imageBackgroundWidth: number;
  imageBackgroundHeight: number;
  imageIllustrationWidth: number;
  imageIllustrationHeight: number;
  imageGameWidth: number;
  imageGameHeight: number;
  imagePortraitWidth: number;
  imagePortraitHeight: number;
  imageCharacterSheetWidth: number;
  imageCharacterSheetHeight: number;
  imageSelfieWidth: number;
  imageSelfieHeight: number;
  imageStyleProfiles: ImageStyleProfileSettings;

  conversationMessageStyle: ConversationMessageStyle;
  alwaysDisplayConversationSwipeMenu: boolean;
  alwaysDisplayRoleplaySwipeMenu: boolean;
  /** Touch screens ask before Regenerate makes a new reply (a stray tap costs a model call). */
  confirmTouchRegenerate: boolean;
  conversationAvatarShape: ConversationAvatarShape;
  phoneChatAvatars: PhoneChatAvatars;
  /** Widest a Conversation bubble may get on wide screens, as a % of the chat area. Null keeps the 32rem cap. */
  conversationBubbleWidthPercent: number | null;
  /** Width of Conversation's message box on wide screens, as a % of the chat area. Null keeps the full width. */
  conversationMessageBoxWidthPercent: number | null;
  showTimestamps: boolean;
  showModelName: boolean;
  showTokenUsage: boolean;
  showContextUsage: boolean;
  showMessageNumbers: boolean;
  /** When false, the "older messages not sent" note is left out of the reply line (the checkup still lists it). */
  showHistoryTrimNotice: boolean;
  /** When true, character cards are available in Persona pickers. */
  showCharactersInPersonaPickers: boolean;
  guideGenerations: boolean;
  /** When true, guided regeneration leaves its guidance in the composer instead of clearing it. */
  keepGuidanceAfterRegenerate: boolean;
  showQuickRepliesMenu: boolean;
  showQuickReplyPostOnly: boolean;
  showQuickReplyGuide: boolean;
  showQuickReplyImpersonate: boolean;
  /** User-defined quick replies that send a fixed prompt, macro, or slash command. */
  customQuickReplies: CustomQuickReply[];
  /** Remembered expand/collapse state of Chat Settings sections, keyed by section id. */
  chatSettingsExpandedSections: Record<string, boolean>;
  /**
   * Ultrawide side panels the person hid with "Hide panel", keyed by page type ("library-characters", ...). Synced, so
   * a hidden panel stays hidden on every device and browser (components/overhaul/ultrawide/UwPanel.tsx).
   */
  ultrawideHiddenPanels: Record<string, boolean>;
  /**
   * Ask before a delete that can be undone (it goes to Recently deleted, with Undo). Off by default (owner call, QC
   * panel 8 O-02): Undo and the 30-day Recently deleted already protect it. Deleting for good always asks. Read it
   * through `softDeleteConfirmEnabled`, which ignores the old default (on) that every install stored.
   */

  /** Set once the person flips "Confirm before deleting" themselves; until then the stored value is the old default. */
  confirmBeforeDelete: boolean;
  confirmBeforeDeleteChosen: boolean;
  /** When true, chat exports include saved thinking/reasoning metadata. */
  includeReasoningInExports: boolean;
  /** When true, chat exports include private message notes. */
  includePrivateNotesInExports: boolean;
  /** Number of messages to load per page (0 = load all) */
  messagesPerPage: number;
  /** Bold quoted dialogue in chat messages; color highlighting can still remain when this is off */
  boldDialogue: boolean;
  /**
   * Retired global switch for inline name colors, now a per-chat setting (chat metadata `colorInlineNames`).
   * Nothing writes it any more; it stays persisted so a chat that never set its own value falls back to it.
   */
  colorInlineNames: boolean;
  /** When true, inline name coloring uses the first solid color from gradients instead of rendering the gradient. */
  disableInlineNameGradients: boolean;
  /** Preferred quote style applied to AI output and user input. */
  quoteFormat: QuoteFormat;
  /** When true, common LaTeX symbol commands render as plain Unicode symbols in chat text. */
  convertLatexSymbols: boolean;
  /** When true, images from other websites in messages load right away instead of waiting for a click. */
  loadRemoteMessageImages: boolean;
  /** Images from other websites the user chose to load (absolute URLs, newest first). */
  approvedRemoteImageUrls: string[];
  /** When true, model responses are trimmed back to the last complete sentence before saving. */
  trimIncompleteModelOutput: boolean;
  /** When true, /continue separates appended text with a blank line. */
  continueAddsNewline: boolean;
  /** When true, chat inputs show a microphone button for browser speech-to-text dictation. */
  speechToTextEnabled: boolean;
  /** User-set TTS line playback volume (0-100). */
  ttsLineVolume: number;
  /** When true, allow the rare Chibi Professor Mari scroll toast. */
  chibiProfessorMariEnabled: boolean;
  /** When true, Professor Mari shows generated suggestion chips and guided-plan options. */
  professorMariSuggestionsEnabled: boolean;
  /** When true, Professor Mari's suggestions box above her composer is folded to one line. */
  professorMariSuggestionsCollapsed: boolean;
  /** When true, the omnibar adds proactive context and edit suggestions. */
  omnibarSuggestionsEnabled: boolean;
  /** When true, achievements appear on Home and announce unlocks. Backend tracking stays silent either way. */
  achievementsEnabled: boolean;
  /** When true, holiday looks such as Halloween never switch on by themselves (lib/seasonal-themes.ts). */
  seasonalThemesDisabled: boolean;
  /** Per seasonal theme, the year its greeting was last shown. */
  seasonalGreetingYears: SeasonalYears;
  /** Per seasonal theme, the year it was turned off from its greeting. */
  seasonalThemeOffYears: SeasonalYears;
  /** `?seasonalPreview=` on this page load, with its own greeting and "Turn it off" records; never saved or synced. */
  seasonalPreview: SeasonalPreview | null;
  /** When true, show the global Music Player surface. */
  musicPlayerEnabled: boolean;
  /** Which Music Player surface to show. */
  musicPlayerSource: MusicPlayerSource;
  /** User-set YouTube player volume (0–100). The DJ can also steer this. */
  youtubePlayerVolume: number;
  /** User-set local Custom music player volume (0–100). The DJ can also steer this. */
  localMusicPlayerVolume: number;
  /** User-set volume (0–100) for a package's registered music source. */
  packageMusicPlayerVolume: number;
  /** User-set Conversation Call character voice volume (0–100). */
  conversationCallVoiceVolume: number;
  /** When true, mute character voices in Conversation Calls. */
  conversationCallVoiceMuted: boolean;
  /** Mobile floating-widget collapsed state, shared by the Spotify, YouTube, and local-music players despite the spotify-prefixed name. */
  spotifyMobileWidgetCollapsed: boolean;
  /** Mobile floating-widget position in viewport pixels, shared by the Spotify, YouTube, and local-music players despite the spotify-prefixed name. */
  spotifyMobileWidgetPosition: FloatingWidgetPosition;
  /** When true, Roleplay and Conversation modes support arrow-key and touch-swipe navigation between message swipes. */
  intuitiveSwipeNavigation: boolean;
  /** When true, moving past the newest swipe on the latest assistant message creates a new reroll. */
  intuitiveSwipeRerollLatest: boolean;
  /** New layout on phones: swipe the latest reply, the top-bar title and chat rows. Kept per device. */
  swipeGestures: boolean;
  /** When true, pressing Up Arrow with an empty chat input opens the last user message for editing (Conversation/Roleplay). */
  editLastMessageOnArrowUp: boolean;
  /** When true, double-clicking or double-tapping a Roleplay message opens it for editing. */
  editMessageOnDoubleClick: boolean;
  /** Master switch for desktop right-click context menus. */
  contextMenusEnabled: boolean;
  /** Per-surface toggles for desktop right-click context menus. */
  contextMenuSurfaces: ContextMenuSurfaces;
  /** Persisted controls shown in the Chat Summary popover settings window. */
  summaryPopoverSettings: SummaryPopoverSettings;
  /** Last-used preferences for generating character/user-initiated roleplay scenes. */
  scenePromptPreferences: ScenePromptPreferences;
  /** A package thread the Home browser should open once: where a scene came from. Not persisted. */
  sceneOriginFocus: ScenePackageOrigin | null;

  // Text Appearance
  /** Color for chat message text (empty = theme default) */
  chatFontColor: string;
  /** Default dialogue highlight color for cards without one (empty = theme default) */
  defaultDialogueColor: string;
  /** Color for non-action chrome copy in tracker widgets, folder labels, settings descriptors, and popovers (empty = scheme default) */
  chatChromeTextColor: string;
  /** Light mode's own chat text colour ("" = use chatFontColor). */
  chatFontColorLight: string;
  /** Light mode's own dialogue colour ("" = use defaultDialogueColor). */
  defaultDialogueColorLight: string;
  /** Light mode's own chrome text colour ("" = use chatChromeTextColor). */
  chatChromeTextColorLight: string;
  /** Hide the line under character and persona names in messages. */
  hideMessageNameRule: boolean;
  /** Themes may carry HTML (message templates). Off by default: the user accepts the risk. */
  allowThemeHtml: boolean;
  /** Opacity for roleplay message backgrounds (0–100) */
  chatFontOpacity: number;
  /** When true, flatten expensive Roleplay paint effects for smoother navigation. */
  roleplayReducedPaintEffects: boolean;
  /** When true, show saved and streaming model reasoning inside Roleplay message bubbles. */
  showRoleplayThinkingInMessages: boolean;
  /** When true, inline Roleplay reasoning stays expanded until the user collapses it. */
  keepRoleplayThinkingExpanded: boolean;
  /** Whether Game mode applies animated emphasis to narration and dialogue text. */
  gameTextEffectsEnabled: boolean;
  /** Layout style for roleplay message avatars */
  roleplayAvatarStyle: RoleplayAvatarStyle;
  /** The open chat's own avatar display (Chat settings > Characters); null follows `roleplayAvatarStyle`. Not saved here. */
  chatAvatarStyleOverride: RoleplayAvatarStyle | null;
  /** Scale multiplier for Roleplay message avatars. */
  roleplayAvatarScale: number;
  /** When true, Roleplay message avatars stay visible while scrolling through long messages. */
  roleplayAvatarsScrollable: boolean;
  roleplayStretchMessages: boolean;
  /** When true, merged-group Narrator avatars cycle instead of appearing together. */
  roleplayNarratorAvatarCycling: boolean;
  /** When true, each merged-group Narrator avatar has a border in that character's name color. */
  roleplayNarratorAvatarBorders: boolean;
  /** Default scale multiplier for Roleplay full-body sprites. */
  roleplaySpriteScale: number;
  /** Default presentation for Roleplay chats without a saved choice. */
  roleplayDisplayStyle: "classic" | "visual-novel";
  /** Where the Roleplay messages and input sit on wide screens. Phones always use the full width. */
  roleplayChatPosition: RoleplayChatPosition;
  /** Null preserves the automatic Roleplay column width. */
  roleplayChatWidthPercent: number | null;
  roleplayVnAutoPlay: boolean;
  roleplayVnAutoPlayDelay: number;
  roleplayVnPortraitScale: number;
  roleplayVnSpriteScale: number;
  /** Scale multiplier for Game mode VN dialogue portraits. */
  gameAvatarScale: number;
  /** Scale multiplier for Game mode center full-body sprites. */
  gameFullBodySpriteScale: number;
  /** Text outline/stroke width in px (0 = off) */
  textStrokeWidth: number;
  /** Text outline/stroke color */
  textStrokeColor: string;
  /** Light mode's own text outline color; "" uses textStrokeColor. */
  textStrokeColorLight: string;

  visualTheme: VisualTheme;

  // Conversation Gradient (per color-scheme)
  convoGradient: {
    defaultsVersion?: number;
    dark: { from: string; to: string };
    light: { from: string; to: string };
  };

  // Sound
  convoNotificationSound: boolean;
  rpNotificationSound: boolean;
  gameNotificationSound: boolean;
  notificationSoundsOnlyWhenUnfocused: boolean;
  /**
   * Where toasts show: "bottom" (the default since Dec 2026) is the bottom-right corner on a computer or tablet and the
   * bottom edge above the composer on a phone; "top" is top-centre under the header rows. Saved under a new name, so
   * the old "notificationPosition" (top by default) does not carry over and everyone starts at the bottom.
   */
  toastPosition: "top" | "bottom";
  showIllustratorReasonToasts: boolean;
  chatWizardDefaults: Partial<Record<ChatWizardMode, ChatWizardDefaults>>;
  conversationBrowserNotifications: boolean;
  conversationMobileNotifications: boolean;
  generationBrowserNotifications: boolean;
  generationMobileNotifications: boolean;
  notificationsWhenFocused: boolean;

  // Custom Conversation Prompt
  /** User's custom default system prompt for new conversations (null = built-in default). */
  customConversationPrompt: string | null;

  // Schedule Generation Preferences
  /** Free-form user guidance injected into the conversation-mode schedule generation prompt (empty = unset). */
  scheduleGenerationPreferences: string;
  /** IANA timezone used by every Conversation schedule. Defaults to the browser-detected timezone. */
  conversationTimeZone: string;
  /** Custom Game setup chips learned from previous games. Synced so they follow the user. */
  learnedGameSetupOptions: GameSetupLearnedOptions;
  /**
   * Last submitted free-text Game setup fields, so a new game can start from this browser's previous setup. Kept in
   * this browser only: the synced settings are one copy for the whole server, and a New Game wizard opened with goals
   * typed in another browser.
   */
  rememberedGameSetupText: GameSetupRememberedText;

  // Input
  enterToSendRP: boolean;
  enterToSendConvo: boolean;
  enterToSendGame: boolean;
  enterToSendProfessorMari: boolean;

  // Roleplay Effects
  weatherEffects: boolean;

  // Legacy Custom Themes
  /** Legacy active custom theme id (null = built-in default). Migration only. */
  activeCustomTheme: string | null;
  /** Legacy browser-local custom themes. Migration only. */
  customThemes: CustomTheme[];
  /** True once legacy browser-local themes have been migrated to the server. */
  hasMigratedCustomThemesToServer: boolean;

  // Onboarding
  hasCompletedOnboarding: boolean;
  /** Whether the language screen before the tour is still due (lib/first-start-language.ts). */
  firstStartLanguage: FirstStartLanguage;
  /** Chat modes whose first-chat help overlay has already been dismissed. */
  chatHelpSeenModes: ChatModeShortcut[];
  /** Kinds of device (computer, tablet, phone) whose walkthrough was finished in any browser, so a new
   *  browser on the same kind of device does not show it again. */
  walkthroughDevicesSeen: WalkthroughDevice[];
  /** "New to AI chat?" was answered (or the welcome tour skipped) in some browser: no other browser asks again. */
  aiBasicsOfferAnswered: boolean;
  /** Removes the chat Help button and suppresses automatic help overlays. */
  chatHelpButtonHidden: boolean;
  /** One-line tips that name a feature where it lives, once each (lib/feature-tips.ts). */
  featureTipsEnabled: boolean;
  /** The introduction to AI roleplay (#11696). Read it with `readIntroduction`: a saved value can be damaged. */
  aiIntroduction: IntroductionState | null;

  // Dismissals
  linkApiBannerDismissed: boolean;
  /** The one-time Connections upgrade note (accounts, per-chat picks, stars) was dismissed. */
  connectionsUpgradeNoteDismissed: boolean;
  /** Ids of Connections folded shut in the Connections panel list; every other Connection shows its Models. */
  connectionsCollapsed: string[];
  /** The plus menu's rows kept on its top level per chat mode, in order; the rest sit under More. Synced. */
  composerMenuPins: ComposerMenuPins;
  /** Model rows show what a model costs ("Included", "2x", "Free"). */
  showCostBadges: boolean;
  /** The Connections list and quick picker group Models by Connection or by the user's folders. */
  connectionsGroupBy: "connection" | "folder";
  connectionPanelSort: ConnectionPanelSort;
  setConnectionPanelSort: (sort: ConnectionPanelSort) => void;
  /** The Chat Settings "drag to place it" tip was dismissed on this device. */
  chatSettingsMoveTipDismissed: boolean;
  /** The once-only chat window introduction was dismissed across chats and devices. */
  chatWindowIntroDismissed: boolean;

  // EchoChamber
  echoChamberOpen: boolean;
  echoChamberSide: EchoChamberSide;
  echoChamberSideByChatId: Record<string, EchoChamberSide>;
  echoChamberSizeByChatId: Record<string, EchoChamberSize>;

  // User Status
  /** The user's manually chosen status. Persisted. */
  userStatusManual: UserStatus;
  /** Effective status: matches manual, but auto-flips to "idle" on inactivity */
  userStatus: UserStatus;
  /** Optional short activity shown with the user's status in Conversation mode. */
  userActivity: string;
  /** Recent user activity strings shown under the chat sidebar status editor. */
  recentUserActivities: string[];

  // Impersonate Settings
  /** Custom prompt template for /impersonate (empty = use server default). Persisted. */
  impersonatePromptTemplate: string;
  /** Saved template loaded into the working impersonate prompt, or null for the built-in default. Persisted. */
  activeImpersonatePromptTemplateId: string | null;
  /** When true, CYOA choices generate impersonate requests instead of normal user messages. Persisted. */
  impersonateCyoaChoices: boolean;
  /** When true, clicking a CYOA choice adds its text to the message box instead of sending it. Persisted. */
  addCyoaChoicesToMessage: boolean;
  /** Override preset used when impersonating (null = use chat default). Persisted. */
  impersonatePresetId: string | null;
  /** When true, suppress agent pipeline during impersonate. Persisted. */
  impersonateBlockAgents: boolean;
  /** When true, Roleplay impersonates send each character's Public Face in place of its card (#9427). Persisted. */
  impersonatePublicFaces: boolean;
  /** Where an impersonate's result goes: posted as your message, or into the message box as a draft. Synced. */
  impersonateResult: ImpersonateResult;

  /** Transient: true when center content area is too narrow (overflow detected) */
  centerCompact: boolean;
  /** Transient request for the chat sidebar to focus a fixed mode shortcut. */
  chatModeShortcutRequest: { mode: ChatModeShortcut; token: number } | null;
  omnibarOpen: boolean;
  /**
   * Transient: the omnibar's settings view is open; `controlId` names the setting to scroll
   * to and focus. Main Settings, search rows and Mari's links open it through `openOmnibarSettings`.
   */
  omnibarSettings: { controlId: string | null } | null;
  /** Transient: Mari's pane in the omnibar is open and showing her, so her result counts as seen (P3). */
  mariPaneVisible: boolean;
  /** Transient: her full chat (the Mari page or tab) is the page on screen; her result counts as seen there too. */
  mariPageVisible: boolean;

  // Actions
  setShowHomeBrowserAddressBar: (visible: boolean) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  hideSidebarForFight: (hidden: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setRightPanelWidth: (width: number) => void;
  setSidebarSide: (side: SidebarSide) => void;
  toggleTrackerPanel: (chatId?: string | null) => void;
  setTrackerPanelEnabled: (enabled: boolean) => void;
  setTrackerPanelOpen: (open: boolean, chatId?: string | null) => void;
  restoreTrackerPanelOpenForChat: (chatId: string | null) => void;
  setTrackerPanelSide: (side: TrackerPanelSide) => void;
  setTrackerPanelHideHudWidgets: (hidden: boolean) => void;
  setTrackerPanelUseExpressionSprites: (enabled: boolean) => void;
  setTrackerPanelThoughtBubbleDisplay: (display: TrackerThoughtBubbleDisplay) => void;
  setTrackerStatDisplayMode: (display: TrackerStatDisplayMode) => void;
  setTrackerPanelDockedThoughtsAlwaysVisible: (visible: boolean) => void;
  setTrackerPanelSizeProfile: (profile: TrackerPanelSizeProfile) => void;
  setTrackerPanelBackgroundColor: (color: string) => void;
  setTrackerTemperatureUnit: (unit: TrackerTemperatureUnit) => void;
  setTrackerPanelSectionOrder: (order: TrackerPanelSectionOrder) => void;
  toggleTrackerPanelSectionCollapsed: (section: TrackerDataPanelSection) => void;
  openRightPanel: (panel: Panel) => void;
  closeRightPanel: () => void;
  toggleRightPanel: (panel: Panel) => void;
  setSettingsTab: (tab: string) => void;
  setActiveEditorField: (field: { id: string; label: string } | null) => void;
  setMariFieldDraft: (draft: UIState["mariFieldDraft"]) => void;
  revealMariField: (entityId: string, path: string, options?: { scroll?: boolean }) => void;
  clearMariRevealField: () => void;
  setMariWorkingField: (field: { entityId: string; path: string } | null) => void;
  setMariFieldStream: (fields: Record<string, Record<string, string>> | null) => void;
  setMariFieldReview: (review: MariFieldReview | null) => void;
  setMariEditorSave: (save: (() => Promise<"saved" | "clean" | "failed">) | null) => void;
  setMariFieldWaitingCount: (count: number) => void;
  setMariFieldDeclined: (declined: { key: string; fields: Array<{ entityId: string; fieldId: string }> }) => void;
  setLastAppError: (error: UIState["lastAppError"]) => void;
  setSettingsTargetControlId: (controlId: string | null) => void;
  requestHome: (request: HomeRequest) => void;
  consumeHomeRequest: () => void;
  setChatSettingsReturn: (back: ChatSettingsReturn | null) => void;
  consumeChatSettingsRequest: () => void;
  requestChatSummaryEntry: (chatId: string, entryId: string) => void;
  consumeChatSummaryEntryRequest: () => void;
  setHomeTab: (tab: string) => void;
  setHomeBrowserFullscreen: (active: boolean) => void;
  requestWhatsNew: () => void;
  consumeWhatsNewRequest: () => void;
  setSettingsTargetSectionId: (sectionId: string | null) => void;
  openModal: (type: string, props?: Record<string, unknown>) => void;
  closeModal: () => void;
  setAdvancedMemoryRequest: (request: UIState["advancedMemoryRequest"]) => void;
  setTheme: (theme: "dark" | "light") => void;
  setThemeAuto: (mode: ThemeAutoMode) => void;
  setThemeDayHours: (dayStart: string, nightStart: string) => void;
  setAppBackgroundColor: (color: string) => void;
  saveUiStyleOverride: (target: UiStyleTargetId, override: UiStyleOverride | null) => void;
  resetUiStyleOverrides: () => void;
  saveUiStylePreset: (name: string) => void;
  applyUiStylePreset: (id: string) => void;
  deleteUiStylePreset: (id: string) => void;
  setUiStylePickMode: (enabled: boolean) => void;
  setUiStyleSelectedTarget: (target: UiStyleTargetId | null) => void;
  setUiStylePreview: (preview: UIState["uiStylePreview"]) => void;
  setAppAccentColor: (color: string) => void;
  setAppBackgroundColorLight: (color: string) => void;
  setAppAccentColorLight: (color: string) => void;
  setThemeOwnLook: (look: { settings: Record<string, unknown>; keys: string[] } | null) => void;
  setCharacterThemeDefault: (characterId: string, themeId: string | null) => void;
  setChatArtBehindPanels: (enabled: boolean) => void;
  setA11yLineHeight: (value: number) => void;
  setA11yLetterSpacing: (value: number) => void;
  setA11yStrongFocus: (enabled: boolean) => void;
  setA11yContrast: (value: "system" | "on" | "off") => void;
  setA11yColorBlindSafe: (enabled: boolean) => void;
  setA11yBackdropStrength: (strength: number) => void;
  setAppAccentPulseMode: (enabled: boolean) => void;
  setAppAccentRgbMode: (enabled: boolean) => void;
  setTintMenus: (enabled: boolean) => void;
  setCustomCursorEnabled: (enabled: boolean) => void;
  setReduceAmbientEffects: (enabled: boolean) => void;
  setA11yReduceMotion: (enabled: boolean) => void;
  setDiceRollsAsText: (enabled: boolean) => void;
  setMariPanelSortMode: (mode: MariPanelSortMode) => void;
  setOmnibarAsideEnabled: (enabled: boolean) => void;
  setOmnibarAsideDisclosed: (disclosed: boolean) => void;
  setOmnibarAsideDelayMs: (delayMs: number) => void;
  setMariEditViewMode: (mode: MariEditViewMode) => void;
  setMariWindowHeightRem: (height: number) => void;
  setMariWindowWidthRem: (width: number) => void;
  setMariCompanionDocked: (docked: boolean) => void;
  setMariCompanionWidthRem: (width: number) => void;
  setMariCompanionRoot: (root: HTMLElement | null) => void;
  setOmnibarWindowWidthRem: (width: number) => void;
  setOmnibarWindowHeightRem: (height: number | null) => void;
  setMariAppearancePack: (packId: string) => void;
  markMariPackUnlocked: (packId: string) => void;
  setChatBackground: (url: string | null) => void;
  setDefaultRoleplayBackground: (url: string) => void;
  setChatBackgroundBlur: (v: number) => void;
  setChatBackgroundOverlays: (v: ChatBackgroundOverlays) => void;
  setConversationBackgroundImageOpacity: (v: number) => void;
  setCharacterLibrarySelectedId: (id: string | null) => void;
  setPersonaLibrarySelectedId: (id: string | null) => void;
  setLorebookLibrarySelectedId: (id: string | null) => void;
  setCharacterLibrarySort: (sort: CharacterLibrarySort) => void;
  setPersonaLibrarySort: (sort: LibrarySort) => void;
  setLorebookLibrarySort: (sort: LibrarySort) => void;
  setCharacterPanelSearch: (search: string) => void;
  setCharacterPanelIncludedTags: (tags: string[]) => void;
  setCharacterPanelExcludedTags: (tags: string[]) => void;
  setCharacterPanelTagMode: (mode: "all" | "any") => void;
  setCharacterPanelTagsExpanded: (expanded: boolean) => void;
  setCharacterPanelFavoriteFilter: (filter: CharacterPanelFavoriteFilter) => void;
  setCharacterPanelScrollTop: (scrollTop: number) => void;
  setCharacterLibraryScrollTop: (scrollTop: number) => void;
  setPersonaLibraryScrollTop: (scrollTop: number) => void;
  setLorebookLibraryScrollTop: (scrollTop: number) => void;
  setLorebookPanelCategory: (category: LorebookPanelCategory) => void;
  setLorebookPanelSearch: (search: string) => void;
  setLorebookPanelSort: (sort: LorebookPanelSort) => void;
  setLorebookPanelActiveTag: (tag: string | null) => void;
  setLorebookPanelIncludedTags: (tags: string[]) => void;
  setLorebookPanelExcludedTags: (tags: string[]) => void;
  setLorebookPanelTagMode: (mode: "all" | "any") => void;
  setLorebookPanelTagsExpanded: (expanded: boolean) => void;
  setBotBrowserPanelSort: (sort: ResourcePanelSort) => void;
  setPresetPanelSort: (sort: LibrarySort) => void;
  setChatListSort: (sort: ChatListSort) => void;
  setAgentPanelSort: (sort: ResourcePanelSort) => void;
  setLibraryManualOrder: (kind: string, order: { active: boolean; ids: string[] }) => void;
  openCharacterDetail: (
    id: string,
    options?: { preserveCharacterLibrary?: boolean; initialTab?: string; revealField?: string },
  ) => void;
  closeCharacterDetail: () => void;
  openLorebookDetail: (id: string, options?: { initialTab?: string; entryId?: string; field?: string }) => void;
  closeLorebookDetail: () => void;
  /** The lorebook editor opened the entry it was asked for (QC Nov 22 AX3). */
  consumeLorebookInitialEntry: () => void;
  setLorebookLinkClipboard: (links: NonNullable<UIState["lorebookLinkClipboard"]>) => void;
  openPresetDetail: (id: string, options?: { initialTab?: string }) => void;
  closePresetDetail: () => void;
  openProfileDetail: (id: string) => void;
  closeProfileDetail: () => void;
  /** Library > Settings profiles > Image settings, on a section (or its first one; the hub on phones). */
  openImageSettings: (tab?: ImageSettingsTab) => void;
  setImageSettingsTab: (tab: ImageSettingsTab | null) => void;
  openConnectionDetail: (id: string) => void;
  closeConnectionDetail: () => void;
  openAgentDetail: (agentType: string) => void;
  closeAgentDetail: () => void;
  openToolDetail: (id: string) => void;
  closeToolDetail: () => void;
  openPersonaDetail: (id: string, options?: { preservePersonaLibrary?: boolean; initialTab?: string }) => void;
  closePersonaDetail: () => void;
  /**
   * The open card editor follows the card's library (#10015): a card filed in the other library swaps to that
   * library's editor in place, with no history entry, so Back doesn't return to an editor that can't hold it.
   */
  routeCardEditorToLibrary: (id: string, library: "character" | "persona") => void;
  openRegexDetail: (
    id: string,
    options?: {
      defaultCharacterIds?: string[];
      defaultPresetIds?: string[];
      returnTo?: { characterId: string; tab?: string } | { presetId: string };
    },
  ) => void;
  closeRegexDetail: () => void;
  openSpatialMapDetail: (chatId: string) => void;
  openSpatialMapDraftReview: (review: PendingSpatialMapDraftReview) => void;
  clearPendingSpatialMapDraftReview: () => void;
  closeSpatialMapDetail: () => void;
  openCharacterLibrary: (characterId?: string) => void;
  openPersonaLibrary: () => void;
  openLorebookLibrary: () => void;
  closeCharacterLibrary: () => void;
  openAgentCatalog: (packageId?: string) => void;
  /** An open agent page whose package is not installed becomes that package's install page, in place (Back skips it). */
  replaceAgentDetailWithInstallPage: (packageId: string) => void;
  closeAgentCatalog: () => void;
  setAgentCatalogPage: (packageId: string | null) => void;
  openBotBrowser: () => void;
  /** The card browser on one card's page (its source and id, as `extensions.botBrowserSource` stores them). */
  openBotBrowserCard: (lookup: BotBrowserCardLookup) => void;
  /** The card browser on one source, such as PlotLight Personas from the Personas page. */
  openBotBrowserSource: (source: string) => void;
  clearBotBrowserCardLookup: () => void;
  /** The browser in lorebook mode (Chub lorebooks); a separate action because callers pass openBotBrowser to onClick. */
  openLorebookBrowser: () => void;
  closeBotBrowser: () => void;
  openGameAssetsBrowser: () => void;
  closeGameAssetsBrowser: () => void;
  openNoodle: () => void;
  closeNoodle: () => void;
  setNoodleSelectedPersonaId: (id: string | null) => void;
  setNoodleNavigation: (navigation: NoodleNavigationState) => void;

  /** Returns true if any full-page detail editor is currently open */
  hasAnyDetailOpen: () => boolean;
  /** Close all detail editors at once */
  closeAllDetails: () => void;
  /**
   * Shows the chat on opening one: closes the main surface as closeAllDetails does.
   */
  revealChat: () => void;
  /** Close the surface in front, returning to the one opened before it (what Back does) */
  closeTopMainSurface: () => void;
  /** Update the editor dirty flag (called by detail editors when their dirty state changes) */
  setEditorDirty: (dirty: boolean) => void;
  setConnectionSaving: (saving: boolean) => void;

  // Settings actions
  setFontSize: (size: FontSize) => void;
  setLanguage: (language: AppLanguage) => void;
  setChatFontSize: (size: number) => void;
  setChatPictureSize: (size: NamedPictureSize) => void;
  setFontFamily: (family: string) => void;
  setChatWidgetPreset: (preset: ChatWidgetPreset) => void;
  setChatWidgetFont: (font: string) => void;
  setChatWidgetShape: (shape: ChatWidgetShape) => void;
  setChatWidgetButtonSize: (size: number | null) => void;
  setChatWidgetBorderColor: (color: string) => void;
  setChatWidgetBackgroundColor: (color: string) => void;
  setChatWidgetTextColor: (color: string) => void;
  setChatWidgetApplyFont: (enabled: boolean) => void;
  setChatWidgetApplyShape: (enabled: boolean) => void;
  setChatWidgetApplyColors: (enabled: boolean) => void;
  setEnableStreaming: (v: boolean) => void;
  setDebugMode: (v: boolean) => void;
  setShowPaidAgentConnectionWarning: (v: boolean) => void;
  setShowChatModelPickNotice: (v: boolean) => void;
  setStreamingSpeed: (v: number) => void;
  setGameInstantTextReveal: (v: boolean) => void;
  setGameMiddleMouseNav: (v: boolean) => void;
  setGameDialogueDisplayMode: (v: GameDialogueDisplayMode) => void;
  setGameNarrationCollapsed: (v: boolean) => void;
  setChatListBackgrounds: (v: ChatListBackgroundMode) => void;
  setChatListShowTime: (v: boolean) => void;
  setChatListShowMessages: (v: boolean) => void;
  setGameTextSpeed: (v: number) => void;
  setGameAutoPlayDelay: (v: number) => void;
  setQueueImageGenerationRequests: (v: boolean) => void;
  setReviewImagePromptsBeforeSend: (v: boolean) => void;
  setComposerPictureWritesPrompt: (v: boolean) => void;
  setSaveGeneratedImagesAsWebp: (v: boolean) => void;
  setGeneratedImageWebpQuality: (v: number) => void;
  setAutoSaveGeneratedImagesToGalleries: (v: boolean) => void;
  setImageBackgroundDimensions: (width: number, height: number) => void;
  setImageIllustrationDimensions: (width: number, height: number) => void;
  setImageGameDimensions: (width: number, height: number) => void;
  setImagePortraitDimensions: (width: number, height: number) => void;
  setImageCharacterSheetDimensions: (width: number, height: number) => void;
  setImageSelfieDimensions: (width: number, height: number) => void;
  setImageStyleProfiles: (settings: ImageStyleProfileSettings) => void;

  setConversationMessageStyle: (v: ConversationMessageStyle) => void;
  setAlwaysDisplayConversationSwipeMenu: (v: boolean) => void;
  setAlwaysDisplayRoleplaySwipeMenu: (v: boolean) => void;
  setConfirmTouchRegenerate: (v: boolean) => void;
  setConfirmBeforeDelete: (v: boolean) => void;
  setConversationAvatarShape: (v: ConversationAvatarShape) => void;
  setPhoneChatAvatars: (v: PhoneChatAvatars) => void;
  setConversationBubbleWidthPercent: (v: number | null) => void;
  setConversationMessageBoxWidthPercent: (v: number | null) => void;
  setShowTimestamps: (v: boolean) => void;
  setShowModelName: (v: boolean) => void;
  setShowTokenUsage: (v: boolean) => void;
  setShowContextUsage: (v: boolean) => void;
  setShowMessageNumbers: (v: boolean) => void;
  setShowHistoryTrimNotice: (v: boolean) => void;
  setShowCharactersInPersonaPickers: (v: boolean) => void;
  setGuideGenerations: (v: boolean) => void;
  setKeepGuidanceAfterRegenerate: (v: boolean) => void;
  setShowQuickRepliesMenu: (v: boolean) => void;
  setShowQuickReplyPostOnly: (v: boolean) => void;
  setShowQuickReplyGuide: (v: boolean) => void;
  setShowQuickReplyImpersonate: (v: boolean) => void;
  addCustomQuickReply: (label: string, content: string) => void;
  updateCustomQuickReply: (id: string, patch: Partial<Omit<CustomQuickReply, "id">>) => void;
  removeCustomQuickReply: (id: string) => void;
  setChatSettingsSectionExpanded: (id: string, open: boolean) => void;
  setUltrawidePanelHidden: (pageKey: string, hidden: boolean) => void;
  setIncludeReasoningInExports: (v: boolean) => void;
  setIncludePrivateNotesInExports: (v: boolean) => void;
  setMessagesPerPage: (n: number) => void;
  setBoldDialogue: (v: boolean) => void;
  setDisableInlineNameGradients: (v: boolean) => void;
  setQuoteFormat: (v: QuoteFormat) => void;
  setConvertLatexSymbols: (v: boolean) => void;
  setLoadRemoteMessageImages: (v: boolean) => void;
  approveRemoteImageUrl: (href: string) => void;
  setTrimIncompleteModelOutput: (v: boolean) => void;
  setContinueAddsNewline: (v: boolean) => void;
  setSpeechToTextEnabled: (v: boolean) => void;
  setTTSLineVolume: (v: number) => void;
  setChibiProfessorMariEnabled: (v: boolean) => void;
  setProfessorMariSuggestionsEnabled: (v: boolean) => void;
  setProfessorMariSuggestionsCollapsed: (v: boolean) => void;
  setOmnibarSuggestionsEnabled: (v: boolean) => void;
  setAchievementsEnabled: (v: boolean) => void;
  setSeasonalThemesDisabled: (v: boolean) => void;
  markSeasonalGreetingShown: (id: SeasonalThemeId, year: number) => void;
  turnOffSeasonalTheme: (id: SeasonalThemeId, year: number) => void;
  setMusicPlayerEnabled: (v: boolean) => void;
  setMusicPlayerSource: (v: MusicPlayerSource) => void;
  setYoutubePlayerVolume: (v: number) => void;
  setLocalMusicPlayerVolume: (v: number) => void;
  setPackageMusicPlayerVolume: (v: number) => void;
  setConversationCallVoiceVolume: (v: number) => void;
  setConversationCallVoiceMuted: (v: boolean) => void;
  setSpotifyMobileWidgetCollapsed: (v: boolean) => void;
  setSpotifyMobileWidgetPosition: (position: FloatingWidgetPosition) => void;
  setIntuitiveSwipeNavigation: (v: boolean) => void;
  setIntuitiveSwipeRerollLatest: (v: boolean) => void;
  setSwipeGestures: (v: boolean) => void;
  setFeatureTipsEnabled: (v: boolean) => void;
  setEditLastMessageOnArrowUp: (v: boolean) => void;
  setEditMessageOnDoubleClick: (v: boolean) => void;
  setContextMenusEnabled: (v: boolean) => void;
  setContextMenuSurfaceEnabled: (surface: ContextMenuSurface, enabled: boolean) => void;
  setSummaryPopoverSettings: (settings: Partial<SummaryPopoverSettings>) => void;
  setScenePromptPreferences: (preferences: ScenePromptPreferences) => void;
  setSceneOriginFocus: (origin: ScenePackageOrigin | null) => void;
  setChatFontColor: (v: string) => void;
  setDefaultDialogueColor: (v: string) => void;
  setChatChromeTextColor: (v: string) => void;
  setChatFontColorLight: (v: string) => void;
  setDefaultDialogueColorLight: (v: string) => void;
  setChatChromeTextColorLight: (v: string) => void;
  setHideMessageNameRule: (v: boolean) => void;
  setAllowThemeHtml: (v: boolean) => void;
  setChatFontOpacity: (v: number) => void;
  setRoleplayReducedPaintEffects: (v: boolean) => void;
  setShowRoleplayThinkingInMessages: (v: boolean) => void;
  setKeepRoleplayThinkingExpanded: (v: boolean) => void;
  setGameTextEffectsEnabled: (v: boolean) => void;
  setRoleplayAvatarStyle: (v: RoleplayAvatarStyle) => void;
  setChatAvatarStyleOverride: (v: RoleplayAvatarStyle | null) => void;
  setRoleplayAvatarScale: (v: number) => void;
  setRoleplayAvatarsScrollable: (v: boolean) => void;
  setRoleplayStretchMessages: (v: boolean) => void;
  setRoleplayNarratorAvatarCycling: (v: boolean) => void;
  setRoleplayNarratorAvatarBorders: (v: boolean) => void;
  setRoleplaySpriteScale: (v: number) => void;
  setRoleplayDisplayStyle: (v: "classic" | "visual-novel") => void;
  setRoleplayChatPosition: (v: RoleplayChatPosition) => void;
  setRoleplayChatWidthPercent: (v: number | null) => void;
  setRoleplayVnAutoPlay: (v: boolean) => void;
  setRoleplayVnAutoPlayDelay: (v: number) => void;
  setRoleplayVnPortraitScale: (v: number) => void;
  setRoleplayVnSpriteScale: (v: number) => void;
  setGameAvatarScale: (v: number) => void;
  setGameFullBodySpriteScale: (v: number) => void;
  setTextStrokeWidth: (v: number) => void;
  setTextStrokeColor: (v: string) => void;
  setTextStrokeColorLight: (v: string) => void;
  setCenterCompact: (v: boolean) => void;
  requestChatModeShortcut: (mode: ChatModeShortcut) => void;
  setOmnibarOpen: (open: boolean) => void;
  /** Close the omnibar for a top-bar place (Library, Home, All tabs), keeping what was typed to Mari. */
  closeOmnibarKeepingDraft: () => void;
  openOmnibarSettings: (controlId?: string | null) => void;
  closeOmnibarSettings: () => void;
  setMariPaneVisible: (visible: boolean) => void;
  setMariPageVisible: (visible: boolean) => void;
  setVisualTheme: (v: VisualTheme) => void;
  setConvoGradientField: (scheme: "dark" | "light", field: "from" | "to", value: string) => void;
  resetAppearanceSettings: () => void;
  setConvoNotificationSound: (v: boolean) => void;
  setRpNotificationSound: (v: boolean) => void;
  setGameNotificationSound: (v: boolean) => void;
  setNotificationSoundsOnlyWhenUnfocused: (v: boolean) => void;
  setToastPosition: (v: "top" | "bottom") => void;
  setShowIllustratorReasonToasts: (enabled: boolean) => void;
  setChatWizardDefaults: (mode: ChatWizardMode, defaults: ChatWizardDefaults | null) => void;
  setConversationBrowserNotifications: (v: boolean) => void;
  setConversationMobileNotifications: (v: boolean) => void;
  setGenerationBrowserNotifications: (v: boolean) => void;
  setGenerationMobileNotifications: (v: boolean) => void;
  setNotificationsWhenFocused: (v: boolean) => void;
  setCustomConversationPrompt: (v: string | null) => void;
  setScheduleGenerationPreferences: (v: string) => void;
  setConversationTimeZone: (v: string) => void;
  rememberGameSetupOptions: (
    options: Partial<GameSetupLearnedOptions>,
    text?: Partial<GameSetupRememberedText>,
  ) => void;
  forgetGameSetupOption: (group: keyof GameSetupLearnedOptions, value: string) => void;
  setEnterToSendRP: (v: boolean) => void;
  setEnterToSendConvo: (v: boolean) => void;
  setEnterToSendGame: (v: boolean) => void;
  setEnterToSendProfessorMari: (v: boolean) => void;
  setWeatherEffects: (v: boolean) => void;
  // Impersonate settings actions
  setImpersonatePromptTemplate: (v: string) => void;
  selectImpersonatePromptTemplate: (template: { id: string; prompt: string } | null) => void;
  clearActiveImpersonatePromptTemplate: () => void;
  setImpersonateCyoaChoices: (v: boolean) => void;
  setAddCyoaChoicesToMessage: (v: boolean) => void;
  setImpersonatePresetId: (id: string | null) => void;
  setImpersonateBlockAgents: (v: boolean) => void;
  setImpersonateResult: (v: ImpersonateResult) => void;
  setImpersonatePublicFaces: (v: boolean) => void;

  /** Legacy migration helpers for browser-local custom themes. */
  setHasMigratedCustomThemesToServer: (v: boolean) => void;
  clearLegacyCustomThemes: () => void;
  setHasCompletedOnboarding: (v: boolean) => void;
  finishFirstStartLanguage: () => void;
  markChatHelpSeen: (mode: ChatModeShortcut) => void;
  /** This kind of device finished its walkthrough: in this browser and in the synced settings. */
  markWalkthroughDeviceSeen: (device: WalkthroughDevice) => void;
  /** Settings > Replay: show this kind of device's walkthrough again (in every browser). */
  resetWalkthroughDevice: (device: WalkthroughDevice) => void;
  setChatHelpButtonHidden: (v: boolean) => void;
  dismissLinkApiBanner: () => void;
  dismissConnectionsUpgradeNote: () => void;
  toggleConnectionCollapsed: (id: string) => void;
  setComposerMenuPins: (mode: ComposerMenuMode, pins: ComposerMenuModePins) => void;
  setShowCostBadges: (v: boolean) => void;
  setConnectionsGroupBy: (v: "connection" | "folder") => void;
  dismissChatSettingsMoveTip: () => void;
  dismissChatWindowIntro: () => void;
  toggleEchoChamber: () => void;
  setEchoChamberSide: (side: EchoChamberSide) => void;
  setEchoChamberSideForChat: (chatId: string, side: EchoChamberSide) => void;
  setEchoChamberSizeForChat: (chatId: string, size: EchoChamberSize) => void;
  setUserStatus: (status: UserStatus) => void;
  setUserStatusManual: (status: UserStatus) => void;
  setUserActivity: (activity: string) => void;
  rememberUserActivity: (activity: string) => void;
  forgetUserActivity: (activity: string) => void;
}

function getMobileDetailReturnState(state: UIState) {
  const useOverlayDetailReturn = isMobileShellViewport();
  return {
    detailReturnRightPanel: useOverlayDetailReturn && state.rightPanelOpen ? state.rightPanel : null,
    ...(useOverlayDetailReturn && { rightPanelOpen: false }),
  };
}

function restoreMobileDetailReturnPanel(panel: Panel | null) {
  return {
    detailReturnRightPanel: null,
    ...(panel && { rightPanelOpen: true, rightPanel: panel }),
  };
}

/**
 * The full-page surfaces that replace the chat, in `AppShell`'s `detailView` precedence order (the map, Bot Browser,
 * game assets and Noodle render outside that chain, after it).
 */
const MAIN_SURFACE_KEYS = [
  "regexDetailId",
  "personaDetailId",
  "toolDetailId",
  "agentDetailId",
  "connectionDetailId",
  "presetDetailId",
  "profileDetailId",
  "characterDetailId",
  "characterLibraryOpen",
  "agentCatalogOpen",
  "lorebookDetailId",
  "spatialMapDetailChatId",
  "botBrowserOpen",
  "gameAssetsBrowserOpen",
  "noodleOpen",
] as const;
export type MainSurfaceKey = (typeof MAIN_SURFACE_KEYS)[number];

/** The Chat Settings drawer a surface was opened from; `section` is the drawer's `initialSection`. */
export type ChatSettingsReturn = {
  chatId: string;
  section: string | null;
  /** Phones and tablets upright: the sheet's page to reopen on (see MobileChatSettingsPlace). */
  mobileNav?: { view: "off" | "quick" | "all" | "page"; page: string | null; back: "quick" | "all" };
  /** A link to a section ("Set up trackers"): an open drawer goes there too, instead of staying as it is. */
  focus?: boolean;
};

/** The create requests that open a draft editor in the new layout, and the editor each one opens. */
const NEW_DRAFT_OPENERS: Record<string, ((s: UIState, id: string) => void) | undefined> = {
  "create-character": (s, id) => s.openCharacterDetail(id),
  "create-persona": (s, id) => s.openPersonaDetail(id),
  "create-lorebook": (s, id) => s.openLorebookDetail(id),
  "create-preset": (s, id) => s.openPresetDetail(id),
};

const CLOSED_MAIN_SURFACE = {
  regexDetailId: null,
  personaDetailId: null,
  toolDetailId: null,
  agentDetailId: null,
  connectionDetailId: null,
  presetDetailId: null,
  profileDetailId: null,
  characterDetailId: null,
  characterLibraryOpen: false,
  agentCatalogOpen: false,
  lorebookDetailId: null,
  spatialMapDetailChatId: null,
  botBrowserOpen: false,
  gameAssetsBrowserOpen: false,
  noodleOpen: false,
  // A draft review belongs to the map; no other surface may inherit it.
  pendingSpatialMapDraftReview: null,
} satisfies Partial<UIState>;

/**
 * What returning to a surface needs; one-shot fields (`*InitialTab`, reveal targets) are consumed on mount. The map's
 * pending draft review is not: it stays set until applied or skipped, so it returns with the map.
 */
type MainSurfaceSnapshot = Pick<
  UIState,
  MainSurfaceKey | "cardLibraryKind" | "detailReturnRightPanel" | "pendingSpatialMapDraftReview"
>;

const MAIN_SURFACE_HISTORY_LIMIT = 10;

type MainSurfaceFields = Pick<UIState, MainSurfaceKey | "cardLibraryKind">;

function mainSurfaceKind(state: MainSurfaceFields): MainSurfaceKey | null {
  return MAIN_SURFACE_KEYS.find((key) => !!state[key]) ?? null;
}

/** Identifies the open surface; the two card libraries are distinct surfaces. */
function mainSurfaceKey(state: MainSurfaceFields): string | null {
  const kind = mainSurfaceKind(state);
  if (!kind) return null;
  return kind === "characterLibraryOpen" ? `${kind}:${state.cardLibraryKind}` : `${kind}:${String(state[kind])}`;
}

function snapshotMainSurface(state: UIState): MainSurfaceSnapshot {
  const snapshot = {
    cardLibraryKind: state.cardLibraryKind,
    detailReturnRightPanel: state.detailReturnRightPanel,
    pendingSpatialMapDraftReview: state.pendingSpatialMapDraftReview,
  } as MainSurfaceSnapshot;
  for (const key of MAIN_SURFACE_KEYS) (snapshot as Record<string, unknown>)[key] = state[key];
  return snapshot;
}

/**
 * Opens `target` as the main surface and records the surface it replaces, so Back can return to it. A surface of the
 * same kind replaces the top instead of stacking (browsing ten lorebooks stays one Back from the chat), and
 * revisiting a surface already in the stack drops everything above it. Reopening the surface already showing records
 * nothing.
 *
 * ponytail: the stack cannot know an entity was deleted while hidden; popping to it shows that editor's existing
 * not-found state. The oldest snapshot also carries the mobile panel the first surface was opened from, so the
 * 10-entry cap drops that panel memory first. Upgrade path: validate entities on pop.
 */
function enterMainSurface(s: UIState, target: Partial<UIState>): Partial<UIState> {
  // An editor opens on the main surface, so a library filling the window steps out of its way.
  const next = { ...CLOSED_MAIN_SURFACE, ...target };
  const nextFields = { ...next, cardLibraryKind: next.cardLibraryKind ?? s.cardLibraryKind } as MainSurfaceFields;
  const currentKey = mainSurfaceKey(s);
  const targetKey = mainSurfaceKey(nextFields);
  if (!currentKey) return { ...next, mainSurfaceHistory: [] };
  if (currentKey === targetKey) return next;
  const revisited = s.mainSurfaceHistory.findIndex((entry) => mainSurfaceKey(entry) === targetKey);
  if (revisited >= 0) return { ...next, mainSurfaceHistory: s.mainSurfaceHistory.slice(0, revisited) };
  if (mainSurfaceKind(s) === mainSurfaceKind(nextFields)) return next;
  return {
    ...next,
    mainSurfaceHistory: [...s.mainSurfaceHistory, snapshotMainSurface(s)].slice(-MAIN_SURFACE_HISTORY_LIMIT),
  };
}

/** Closes the surface `own` describes: back to the one opened before it, else to the chat (or the mobile panel). */
function leaveMainSurface(s: UIState, own: Partial<UIState>): Partial<UIState> {
  const top = s.mainSurfaceHistory[s.mainSurfaceHistory.length - 1];
  if (top) return { ...own, ...top, mainSurfaceHistory: s.mainSurfaceHistory.slice(0, -1), editorDirty: false };
  // A mobile panel the surface came from wins; otherwise a surface opened from Chat Settings reopens the drawer.
  const reopenSettings = !s.detailReturnRightPanel && s.chatSettingsReturn;
  return {
    ...own,
    editorDirty: false,
    ...restoreMobileDetailReturnPanel(s.detailReturnRightPanel),
    chatSettingsReturn: null,
    ...(reopenSettings && { chatSettingsRequest: reopenSettings }),
  };
}

/** Where the Back button of the open surface lands; `null` means the chat (or Home), which the caller resolves. */
export type BackDestination =
  { surface: MainSurfaceKey; cardLibraryKind: CardLibraryKind } | { panel: Panel } | { chatSettings: true } | null;

/**
 * Names the destination `closeTopMainSurface` reaches from `state`, mirroring `leaveMainSurface` and the close that
 * overrides it: the regex editor's return target.
 */
export function selectBackDestination(state: UIState): BackDestination {
  if (state.regexDetailId && state.regexDetailReturn) {
    const ret = state.regexDetailReturn;
    return { surface: "presetId" in ret ? "presetDetailId" : "characterDetailId", cardLibraryKind: "characters" };
  }
  const top = state.mainSurfaceHistory[state.mainSurfaceHistory.length - 1];
  if (top) {
    const surface = mainSurfaceKind(top);
    if (surface) return { surface, cardLibraryKind: top.cardLibraryKind };
  }
  if (state.detailReturnRightPanel) return { panel: state.detailReturnRightPanel };
  return state.chatSettingsReturn ? { chatSettings: true } : null;
}

function normalizePersistedMainSurface(persisted: Record<string, unknown>) {
  let found = false;
  for (const key of MAIN_SURFACE_KEYS) {
    const value = persisted[key];
    const isOpen = typeof value === "string" ? value.trim().length > 0 : value === true;
    if (!isOpen) {
      if (typeof value === "string") persisted[key] = null;
      if (typeof value === "boolean") persisted[key] = false;
      continue;
    }
    if (!found) {
      found = true;
      continue;
    }
    persisted[key] = typeof value === "string" ? null : false;
  }
  persisted.editorDirty = false;
  persisted.detailReturnRightPanel = null;
}

function activeMariSeason(state: UIState, now: Date) {
  // The decoration preview never changes which Mari the user is talking to.
  if (state.seasonalPreview) return null;
  const { themeId } = seasonalThemeFor(state, now);
  if (!themeId) return null;
  const pack = MARI_APPEARANCE_PACKS.find((candidate) => candidate.season === themeId);
  if (!pack || !isMariPackReleased(pack, state.mariUnlockedPackIds, now.getTime())) return null;
  return { themeId, year: seasonYear(themeId, now), pack };
}

export function shownMariAppearancePack(state: UIState, playHours: number | null = null, now = new Date()) {
  const season = activeMariSeason(state, now);
  let id = state.mariAppearancePackId;
  if (season) {
    const choice = state.mariSeasonChoices?.[season.themeId];
    id = choice?.year === season.year ? choice.packId : season.pack.id;
  }
  return resolveMariAppearancePack(id, state.mariUnlockedPackIds, playHours, now.getTime());
}

/** A synced value from an older or broken copy can be anything; only a plain object of flags is a map. */
export function isUltrawideHiddenMap(value: unknown): value is Record<string, boolean> {
  return isJsonRecord(value);
}

function clampA11y(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/**
 * Returns the subset of UI state that is synced to the server so it persists
 * across devices and browsers. Excludes device-local sizing and Send on Enter preferences,
 * legacy migration flags, auto-computed fields (userStatus), and items tracked
 * via their own server resources (custom themes).
 */
/**
 * Whether a delete that can be undone asks first. Every install stored the old default (on), so the stored value
 * counts only once the person has chosen it themselves; until then it is off, the new default (QC panel 8, O-02).
 */
export function softDeleteConfirmEnabled(
  state: Pick<UIState, "confirmBeforeDelete" | "confirmBeforeDeleteChosen">,
): boolean {
  return state.confirmBeforeDeleteChosen === true && state.confirmBeforeDelete === true;
}

export function pickSyncedSettings(state: UIState) {
  return {
    libraryManualOrders: state.libraryManualOrders,
    // How lists are sorted is a preference like any other: the same on every device (tester, Dec 5).
    chatListSort: state.chatListSort,
    characterLibrarySort: state.characterLibrarySort,
    personaLibrarySort: state.personaLibrarySort,
    lorebookLibrarySort: state.lorebookLibrarySort,
    lorebookPanelSort: state.lorebookPanelSort,
    presetPanelSort: state.presetPanelSort,
    agentPanelSort: state.agentPanelSort,
    botBrowserPanelSort: state.botBrowserPanelSort,
    customCursorEnabled: state.customCursorEnabled,
    sidebarSide: state.sidebarSide,
    recentChatBackgrounds: state.recentChatBackgrounds,
    showHomeBrowserAddressBar: state.showHomeBrowserAddressBar,
    // sidebarOpen and the pane widths stay on each device (see LOCAL_ONLY_SETTING_KEYS in use-settings-sync).
    trackerPanelEnabled: state.trackerPanelEnabled,
    trackerPanelSide: state.trackerPanelSide,
    trackerPanelHideHudWidgets: state.trackerPanelHideHudWidgets,
    trackerPanelUseExpressionSprites: state.trackerPanelUseExpressionSprites,
    trackerPanelThoughtBubbleDisplay: state.trackerPanelThoughtBubbleDisplay,
    trackerStatDisplayMode: state.trackerStatDisplayMode,
    trackerPanelDockedThoughtsAlwaysVisible: state.trackerPanelDockedThoughtsAlwaysVisible,
    trackerPanelSizeProfile: state.trackerPanelSizeProfile,
    trackerPanelBackgroundColor: state.trackerPanelBackgroundColor,
    trackerTemperatureUnit: state.trackerTemperatureUnit,
    trackerPanelCollapsedSections: state.trackerPanelCollapsedSections,
    trackerPanelSectionOrder: state.trackerPanelSectionOrder,
    theme: state.theme,
    themeAuto: state.themeAuto,
    themeDayStart: state.themeDayStart,
    themeNightStart: state.themeNightStart,
    appBackgroundColor: state.appBackgroundColor,
    appAccentColor: state.appAccentColor,
    appBackgroundColorLight: state.appBackgroundColorLight,
    appAccentColorLight: state.appAccentColorLight,
    themeOwnLook: state.themeOwnLook,
    characterThemeDefaults: state.characterThemeDefaults,
    chatArtBehindPanels: state.chatArtBehindPanels,
    a11yLineHeight: state.a11yLineHeight,
    a11yLetterSpacing: state.a11yLetterSpacing,
    a11yStrongFocus: state.a11yStrongFocus,
    a11yContrast: state.a11yContrast,
    a11yColorBlindSafe: state.a11yColorBlindSafe,
    a11yBackdropStrength: state.a11yBackdropStrength,
    reduceAmbientEffects: state.reduceAmbientEffects,
    a11yReduceMotion: state.a11yReduceMotion,
    reduceAmbientEffectsSetBy: state.reduceAmbientEffectsSetBy,
    diceRollsAsText: state.diceRollsAsText,
    uiStyleOverrides: state.uiStyleOverrides,
    uiStylePresets: state.uiStylePresets,
    // chatBackground is not here: it is the open chat's, and stays on each device (use-settings-sync).
    defaultRoleplayBackground: state.defaultRoleplayBackground,
    chatBackgroundBlur: state.chatBackgroundBlur,
    chatBackgroundOverlays: state.chatBackgroundOverlays,
    conversationBackgroundImageOpacity: state.conversationBackgroundImageOpacity,
    language: state.language,
    fontFamily: state.fontFamily,
    chatWidgetPreset: state.chatWidgetPreset,
    chatWidgetFont: state.chatWidgetFont,
    chatWidgetShape: state.chatWidgetShape,
    chatWidgetButtonSize: state.chatWidgetButtonSize,
    chatWidgetBorderColor: state.chatWidgetBorderColor,
    chatWidgetBackgroundColor: state.chatWidgetBackgroundColor,
    chatWidgetTextColor: state.chatWidgetTextColor,
    chatWidgetApplyFont: state.chatWidgetApplyFont,
    chatWidgetApplyShape: state.chatWidgetApplyShape,
    chatWidgetApplyColors: state.chatWidgetApplyColors,
    enableStreaming: state.enableStreaming,
    streamingSpeed: state.streamingSpeed,
    showPaidAgentConnectionWarning: state.showPaidAgentConnectionWarning,
    showChatModelPickNotice: state.showChatModelPickNotice,
    gameInstantTextReveal: state.gameInstantTextReveal,
    gameMiddleMouseNav: state.gameMiddleMouseNav,
    gameDialogueDisplayMode: state.gameDialogueDisplayMode,
    gameNarrationCollapsed: state.gameNarrationCollapsed,
    chatListBackgrounds: state.chatListBackgrounds,
    chatListShowTime: state.chatListShowTime,
    chatListShowMessages: state.chatListShowMessages,
    gameTextSpeed: state.gameTextSpeed,
    gameAutoPlayDelay: state.gameAutoPlayDelay,
    queueImageGenerationRequests: state.queueImageGenerationRequests,
    reviewImagePromptsBeforeSend: state.reviewImagePromptsBeforeSend,
    composerPictureWritesPrompt: state.composerPictureWritesPrompt,
    saveGeneratedImagesAsWebp: state.saveGeneratedImagesAsWebp,
    generatedImageWebpQuality: state.generatedImageWebpQuality,
    autoSaveGeneratedImagesToGalleries: state.autoSaveGeneratedImagesToGalleries,
    imageBackgroundWidth: state.imageBackgroundWidth,
    imageBackgroundHeight: state.imageBackgroundHeight,
    imageIllustrationWidth: state.imageIllustrationWidth,
    imageIllustrationHeight: state.imageIllustrationHeight,
    imageGameWidth: state.imageGameWidth,
    imageGameHeight: state.imageGameHeight,
    imagePortraitWidth: state.imagePortraitWidth,
    imagePortraitHeight: state.imagePortraitHeight,
    imageCharacterSheetWidth: state.imageCharacterSheetWidth,
    imageCharacterSheetHeight: state.imageCharacterSheetHeight,
    imageSelfieWidth: state.imageSelfieWidth,
    imageSelfieHeight: state.imageSelfieHeight,
    [IMAGE_STYLE_PROFILES_STORAGE_KEY]: state.imageStyleProfiles,

    conversationMessageStyle: state.conversationMessageStyle,
    alwaysDisplayConversationSwipeMenu: state.alwaysDisplayConversationSwipeMenu,
    alwaysDisplayRoleplaySwipeMenu: state.alwaysDisplayRoleplaySwipeMenu,
    confirmTouchRegenerate: state.confirmTouchRegenerate,
    conversationAvatarShape: state.conversationAvatarShape,
    phoneChatAvatars: state.phoneChatAvatars,
    conversationBubbleWidthPercent: normalizeConversationWidthPercent(state.conversationBubbleWidthPercent),
    conversationMessageBoxWidthPercent: normalizeConversationWidthPercent(state.conversationMessageBoxWidthPercent),
    showTimestamps: state.showTimestamps,
    showModelName: state.showModelName,
    showTokenUsage: state.showTokenUsage,
    showContextUsage: state.showContextUsage,
    showMessageNumbers: state.showMessageNumbers,
    showHistoryTrimNotice: state.showHistoryTrimNotice,
    showCharactersInPersonaPickers: state.showCharactersInPersonaPickers,
    guideGenerations: state.guideGenerations,
    keepGuidanceAfterRegenerate: state.keepGuidanceAfterRegenerate,
    showQuickRepliesMenu: state.showQuickRepliesMenu,
    showQuickReplyPostOnly: state.showQuickReplyPostOnly,
    showQuickReplyGuide: state.showQuickReplyGuide,
    showQuickReplyImpersonate: state.showQuickReplyImpersonate,
    customQuickReplies: state.customQuickReplies,
    chatSettingsExpandedSections: state.chatSettingsExpandedSections,
    ultrawideHiddenPanels: state.ultrawideHiddenPanels,
    confirmBeforeDelete: state.confirmBeforeDelete,
    confirmBeforeDeleteChosen: state.confirmBeforeDeleteChosen,
    includeReasoningInExports: state.includeReasoningInExports,
    includePrivateNotesInExports: state.includePrivateNotesInExports,
    messagesPerPage: state.messagesPerPage,
    boldDialogue: state.boldDialogue,
    colorInlineNames: state.colorInlineNames,
    disableInlineNameGradients: state.disableInlineNameGradients,
    quoteFormat: state.quoteFormat,
    convertLatexSymbols: state.convertLatexSymbols,
    loadRemoteMessageImages: state.loadRemoteMessageImages,
    approvedRemoteImageUrls: state.approvedRemoteImageUrls,
    trimIncompleteModelOutput: state.trimIncompleteModelOutput,
    continueAddsNewline: state.continueAddsNewline,
    speechToTextEnabled: state.speechToTextEnabled,
    ttsLineVolume: state.ttsLineVolume,
    chibiProfessorMariEnabled: state.chibiProfessorMariEnabled,
    professorMariSuggestionsEnabled: state.professorMariSuggestionsEnabled,
    professorMariSuggestionsCollapsed: state.professorMariSuggestionsCollapsed,
    omnibarSuggestionsEnabled: state.omnibarSuggestionsEnabled,
    mariPanelSortMode: state.mariPanelSortMode,
    omnibarAsideEnabled: state.omnibarAsideEnabled,
    omnibarAsideDisclosed: state.omnibarAsideDisclosed,
    omnibarAsideDelayMs: state.omnibarAsideDelayMs,
    mariEditViewMode: state.mariEditViewMode,
    mariWindowHeightRem: normalizeMariWindowHeightRem(state.mariWindowHeightRem),
    mariWindowWidthRem: normalizeMariWindowWidthRem(state.mariWindowWidthRem),
    mariCompanionDocked: state.mariCompanionDocked,
    mariCompanionWidthRem: normalizeMariCompanionWidthRem(state.mariCompanionWidthRem),
    omnibarWindowWidthRem: normalizeOmnibarWindowWidthRem(state.omnibarWindowWidthRem),
    omnibarWindowHeightRem: normalizeOmnibarWindowHeightRem(state.omnibarWindowHeightRem),
    mariAppearancePackId: getMariAppearancePack(state.mariAppearancePackId).id,
    mariUnlockedPackIds: state.mariUnlockedPackIds,
    achievementsEnabled: state.achievementsEnabled,
    seasonalThemesDisabled: state.seasonalThemesDisabled,
    seasonalGreetingYears: state.seasonalGreetingYears,
    seasonalThemeOffYears: state.seasonalThemeOffYears,
    musicPlayerEnabled: state.musicPlayerEnabled,
    musicPlayerSource: state.musicPlayerSource,
    youtubePlayerVolume: state.youtubePlayerVolume,
    localMusicPlayerVolume: state.localMusicPlayerVolume,
    packageMusicPlayerVolume: state.packageMusicPlayerVolume,
    conversationCallVoiceVolume: state.conversationCallVoiceVolume,
    conversationCallVoiceMuted: state.conversationCallVoiceMuted,
    spotifyMobileWidgetCollapsed: state.spotifyMobileWidgetCollapsed,
    spotifyMobileWidgetPosition: state.spotifyMobileWidgetPosition,
    intuitiveSwipeNavigation: state.intuitiveSwipeNavigation,
    intuitiveSwipeRerollLatest: state.intuitiveSwipeRerollLatest,
    swipeGestures: state.swipeGestures,
    editLastMessageOnArrowUp: state.editLastMessageOnArrowUp,
    editMessageOnDoubleClick: state.editMessageOnDoubleClick,
    contextMenusEnabled: state.contextMenusEnabled,
    contextMenuSurfaces: state.contextMenuSurfaces,
    summaryPopoverSettings: state.summaryPopoverSettings,
    scenePromptPreferences: state.scenePromptPreferences,
    chatFontColor: state.chatFontColor,
    defaultDialogueColor: state.defaultDialogueColor,
    chatChromeTextColor: state.chatChromeTextColor,
    chatFontColorLight: state.chatFontColorLight,
    defaultDialogueColorLight: state.defaultDialogueColorLight,
    chatChromeTextColorLight: state.chatChromeTextColorLight,
    hideMessageNameRule: state.hideMessageNameRule,
    allowThemeHtml: state.allowThemeHtml,
    chatFontOpacity: state.chatFontOpacity,
    showRoleplayThinkingInMessages: state.showRoleplayThinkingInMessages,
    keepRoleplayThinkingExpanded: state.keepRoleplayThinkingExpanded,
    gameTextEffectsEnabled: state.gameTextEffectsEnabled,
    // roleplayAvatarStyle and roleplayAvatarScale are device-only (screen width): omitted here, kept in partialize.
    roleplayAvatarsScrollable: state.roleplayAvatarsScrollable,
    roleplayStretchMessages: state.roleplayStretchMessages,
    roleplayNarratorAvatarCycling: state.roleplayNarratorAvatarCycling,
    roleplayNarratorAvatarBorders: state.roleplayNarratorAvatarBorders,
    roleplaySpriteScale: state.roleplaySpriteScale,
    roleplayDisplayStyle: state.roleplayDisplayStyle,
    roleplayChatPosition: state.roleplayChatPosition,
    roleplayChatWidthPercent: normalizeRoleplayChatWidthPercent(state.roleplayChatWidthPercent),
    roleplayVnAutoPlay: state.roleplayVnAutoPlay,
    roleplayVnAutoPlayDelay: state.roleplayVnAutoPlayDelay,
    roleplayVnPortraitScale: state.roleplayVnPortraitScale,
    roleplayVnSpriteScale: state.roleplayVnSpriteScale,
    gameAvatarScale: state.gameAvatarScale,
    gameFullBodySpriteScale: state.gameFullBodySpriteScale,
    textStrokeWidth: state.textStrokeWidth,
    textStrokeColor: state.textStrokeColor,
    textStrokeColorLight: state.textStrokeColorLight,
    visualTheme: state.visualTheme,
    convoGradient: state.convoGradient,
    weatherEffects: state.weatherEffects,
    hasCompletedOnboarding: state.hasCompletedOnboarding,
    firstStartLanguage: state.firstStartLanguage,
    chatHelpSeenModes: state.chatHelpSeenModes,
    walkthroughDevicesSeen: state.walkthroughDevicesSeen,
    aiBasicsOfferAnswered: state.aiBasicsOfferAnswered,
    chatHelpButtonHidden: state.chatHelpButtonHidden,
    featureTipsEnabled: state.featureTipsEnabled,
    aiIntroduction: state.aiIntroduction,
    linkApiBannerDismissed: state.linkApiBannerDismissed,
    connectionsUpgradeNoteDismissed: state.connectionsUpgradeNoteDismissed,
    connectionsCollapsed: state.connectionsCollapsed,
    composerMenuPins: state.composerMenuPins,
    showCostBadges: state.showCostBadges,
    connectionsGroupBy: state.connectionsGroupBy,
    connectionPanelSort: state.connectionPanelSort,
    chatSettingsMoveTipDismissed: state.chatSettingsMoveTipDismissed,
    chatWindowIntroDismissed: state.chatWindowIntroDismissed,
    echoChamberOpen: state.echoChamberOpen,
    echoChamberSide: state.echoChamberSide,
    userStatusManual: state.userStatusManual,
    userActivity: state.userActivity,
    recentUserActivities: state.recentUserActivities,
    convoNotificationSound: state.convoNotificationSound,
    rpNotificationSound: state.rpNotificationSound,
    gameNotificationSound: state.gameNotificationSound,
    notificationSoundsOnlyWhenUnfocused: state.notificationSoundsOnlyWhenUnfocused,
    toastPosition: state.toastPosition,
    showIllustratorReasonToasts: state.showIllustratorReasonToasts,
    chatWizardDefaults: state.chatWizardDefaults,
    conversationBrowserNotifications: state.conversationBrowserNotifications,
    conversationMobileNotifications: state.conversationMobileNotifications,
    generationBrowserNotifications: state.generationBrowserNotifications,
    generationMobileNotifications: state.generationMobileNotifications,
    notificationsWhenFocused: state.notificationsWhenFocused,
    customConversationPrompt: state.customConversationPrompt,
    scheduleGenerationPreferences: state.scheduleGenerationPreferences,
    conversationTimeZone: state.conversationTimeZone,
    impersonateCyoaChoices: state.impersonateCyoaChoices,
    addCyoaChoicesToMessage: state.addCyoaChoicesToMessage,
    impersonatePresetId: state.impersonatePresetId,
    impersonateBlockAgents: state.impersonateBlockAgents,
    impersonatePublicFaces: state.impersonatePublicFaces,
    impersonateResult: state.impersonateResult,
    learnedGameSetupOptions: state.learnedGameSetupOptions,
  };
}

/**
 * Whether the chat list is drawn: the player's choice, unless a fight on a board has it hidden. This build keeps the
 * classic layout's two sidebars (the new layout has its own one sidebar), so an open panel doesn't hide it.
 */
export function selectSidebarShown(state: Pick<UIState, "sidebarOpen" | "sidebarHiddenForFight">) {
  return state.sidebarOpen && !state.sidebarHiddenForFight;
}

/** Whether the one sidebar is open, on Chats or on a panel. */
export function selectOneSidebarOpen(state: Pick<UIState, "sidebarOpen" | "sidebarHiddenForFight" | "rightPanelOpen">) {
  return state.rightPanelOpen || selectSidebarShown(state);
}

/** The one sidebar's width: both stored widths are kept equal, the panel's first as it always was. */
export function selectSharedSidebarWidth(state: Pick<UIState, "sidebarWidth" | "rightPanelWidth">) {
  return Math.max(
    SHARED_SIDEBAR_WIDTH_MIN,
    Math.min(SHARED_SIDEBAR_WIDTH_MAX, state.rightPanelWidth || state.sidebarWidth),
  );
}

export function pickPersistedUIState(state: UIState) {
  return {
    connectionTestFailures: state.connectionTestFailures,
    showHomeBrowserAddressBar: state.showHomeBrowserAddressBar,
    sidebarOpen: state.sidebarOpen,
    sidebarWidth: state.sidebarWidth,
    rightPanelOpen: state.rightPanelOpen,
    rightPanelWidth: state.rightPanelWidth,
    rightPanel: state.rightPanel,
    sidebarSide: state.sidebarSide,
    settingsTab: state.settingsTab,
    // A New draft ("__new__") is not restored after a reload, like the other new-item drafts below.
    characterDetailId: state.characterDetailId === "__new__" ? null : state.characterDetailId,
    lorebookDetailId: state.lorebookDetailId === "__new__" ? null : state.lorebookDetailId,
    presetDetailId: state.presetDetailId === "__new__" ? null : state.presetDetailId,
    // An unsaved `new:<mode>` profile has no draft behind it after a reload; only saved ids restore.
    profileDetailId: state.profileDetailId?.startsWith("new:") ? null : state.profileDetailId,
    connectionDetailId: state.connectionDetailId,
    // An unsaved "__new__" draft is not restored after a reload; it would reopen as an empty form.
    agentDetailId: state.agentDetailId === "__new__" ? null : state.agentDetailId,
    toolDetailId: state.toolDetailId === "__new__" ? null : state.toolDetailId,
    personaDetailId: state.personaDetailId === "__new__" ? null : state.personaDetailId,
    regexDetailId: state.regexDetailId === "__new__" ? null : state.regexDetailId,
    spatialMapDetailChatId: state.spatialMapDetailChatId,
    botBrowserOpen: state.botBrowserOpen,
    botBrowserKind: state.botBrowserKind,
    gameAssetsBrowserOpen: state.gameAssetsBrowserOpen,
    noodleOpen: state.noodleOpen,
    noodleSelectedPersonaId: state.noodleSelectedPersonaId,
    noodleNavigation: state.noodleNavigation,
    characterLibraryOpen: state.characterLibraryOpen,
    cardLibraryKind: state.cardLibraryKind,
    agentCatalogOpen: state.agentCatalogOpen,
    characterLibrarySelectedId: state.characterLibrarySelectedId,
    personaLibrarySelectedId: state.personaLibrarySelectedId,
    lorebookLibrarySelectedId: state.lorebookLibrarySelectedId,
    characterLibrarySort: state.characterLibrarySort,
    personaLibrarySort: state.personaLibrarySort,
    lorebookLibrarySort: state.lorebookLibrarySort,
    characterLibraryScrollTop: state.characterLibraryScrollTop,
    personaLibraryScrollTop: state.personaLibraryScrollTop,
    lorebookLibraryScrollTop: state.lorebookLibraryScrollTop,
    lorebookPanelCategory: state.lorebookPanelCategory,
    lorebookPanelSearch: state.lorebookPanelSearch,
    lorebookPanelSort: state.lorebookPanelSort,
    lorebookPanelActiveTag: state.lorebookPanelActiveTag,
    lorebookPanelIncludedTags: state.lorebookPanelIncludedTags,
    lorebookPanelExcludedTags: state.lorebookPanelExcludedTags,
    lorebookPanelTagMode: state.lorebookPanelTagMode,
    lorebookPanelTagsExpanded: state.lorebookPanelTagsExpanded,
    botBrowserPanelSort: state.botBrowserPanelSort,
    presetPanelSort: state.presetPanelSort,
    chatListSort: state.chatListSort,
    agentPanelSort: state.agentPanelSort,
    libraryManualOrders: state.libraryManualOrders,
    trackerPanelEnabled: state.trackerPanelEnabled,
    trackerPanelOpen: state.trackerPanelOpen,
    trackerPanelOpenByChatId: state.trackerPanelOpenByChatId,
    trackerPanelSide: state.trackerPanelSide,
    trackerPanelHideHudWidgets: state.trackerPanelHideHudWidgets,
    trackerPanelUseExpressionSprites: state.trackerPanelUseExpressionSprites,
    trackerPanelThoughtBubbleDisplay: state.trackerPanelThoughtBubbleDisplay,
    trackerStatDisplayMode: state.trackerStatDisplayMode,
    trackerPanelDockedThoughtsAlwaysVisible: state.trackerPanelDockedThoughtsAlwaysVisible,
    trackerPanelSizeProfile: state.trackerPanelSizeProfile,
    trackerPanelBackgroundColor: state.trackerPanelBackgroundColor,
    trackerTemperatureUnit: state.trackerTemperatureUnit,
    trackerPanelCollapsedSections: state.trackerPanelCollapsedSections,
    trackerPanelSectionOrder: state.trackerPanelSectionOrder,
    theme: state.theme,
    themeAuto: state.themeAuto,
    themeDayStart: state.themeDayStart,
    themeNightStart: state.themeNightStart,
    appBackgroundColor: state.appBackgroundColor,
    appAccentColor: state.appAccentColor,
    appBackgroundColorLight: state.appBackgroundColorLight,
    appAccentColorLight: state.appAccentColorLight,
    themeOwnLook: state.themeOwnLook,
    characterThemeDefaults: state.characterThemeDefaults,
    chatArtBehindPanels: state.chatArtBehindPanels,
    a11yLineHeight: state.a11yLineHeight,
    a11yLetterSpacing: state.a11yLetterSpacing,
    a11yStrongFocus: state.a11yStrongFocus,
    a11yContrast: state.a11yContrast,
    a11yColorBlindSafe: state.a11yColorBlindSafe,
    a11yBackdropStrength: state.a11yBackdropStrength,
    appAccentPulseMode: state.appAccentPulseMode,
    appAccentRgbMode: state.appAccentRgbMode,
    tintMenus: state.tintMenus,
    customCursorEnabled: state.customCursorEnabled,
    reduceAmbientEffects: state.reduceAmbientEffects,
    a11yReduceMotion: state.a11yReduceMotion,
    reduceAmbientEffectsSetBy: state.reduceAmbientEffectsSetBy,
    diceRollsAsText: state.diceRollsAsText,
    uiStyleOverrides: state.uiStyleOverrides,
    uiStylePresets: state.uiStylePresets,
    mariPanelSortMode: state.mariPanelSortMode,
    omnibarAsideEnabled: state.omnibarAsideEnabled,
    omnibarAsideDisclosed: state.omnibarAsideDisclosed,
    omnibarAsideDelayMs: state.omnibarAsideDelayMs,
    mariEditViewMode: state.mariEditViewMode,
    mariWindowHeightRem: normalizeMariWindowHeightRem(state.mariWindowHeightRem),
    mariWindowWidthRem: normalizeMariWindowWidthRem(state.mariWindowWidthRem),
    mariCompanionDocked: state.mariCompanionDocked,
    mariCompanionWidthRem: state.mariCompanionWidthRem,
    omnibarWindowWidthRem: normalizeOmnibarWindowWidthRem(state.omnibarWindowWidthRem),
    omnibarWindowHeightRem: normalizeOmnibarWindowHeightRem(state.omnibarWindowHeightRem),
    mariAppearancePackId: getMariAppearancePack(state.mariAppearancePackId).id,
    mariSeasonChoices: state.mariSeasonChoices,
    mariUnlockedPackIds: state.mariUnlockedPackIds,
    chatBackground: state.chatBackground,
    recentChatBackgrounds: state.recentChatBackgrounds,
    defaultRoleplayBackground: state.defaultRoleplayBackground,
    chatBackgroundBlur: state.chatBackgroundBlur,
    chatBackgroundOverlays: state.chatBackgroundOverlays,
    conversationBackgroundImageOpacity: state.conversationBackgroundImageOpacity,
    fontSize: state.fontSize,
    language: state.language,
    chatFontSize: state.chatFontSize,
    chatPictureSize: state.chatPictureSize,
    fontFamily: state.fontFamily,
    chatWidgetPreset: state.chatWidgetPreset,
    chatWidgetFont: state.chatWidgetFont,
    chatWidgetShape: state.chatWidgetShape,
    chatWidgetButtonSize: state.chatWidgetButtonSize,
    chatWidgetBorderColor: state.chatWidgetBorderColor,
    chatWidgetBackgroundColor: state.chatWidgetBackgroundColor,
    chatWidgetTextColor: state.chatWidgetTextColor,
    chatWidgetApplyFont: state.chatWidgetApplyFont,
    chatWidgetApplyShape: state.chatWidgetApplyShape,
    chatWidgetApplyColors: state.chatWidgetApplyColors,
    enableStreaming: state.enableStreaming,
    debugMode: state.debugMode,
    showPaidAgentConnectionWarning: state.showPaidAgentConnectionWarning,
    showChatModelPickNotice: state.showChatModelPickNotice,
    streamingSpeed: state.streamingSpeed,
    gameInstantTextReveal: state.gameInstantTextReveal,
    gameMiddleMouseNav: state.gameMiddleMouseNav,
    gameDialogueDisplayMode: state.gameDialogueDisplayMode,
    gameNarrationCollapsed: state.gameNarrationCollapsed,
    chatListBackgrounds: state.chatListBackgrounds,
    chatListShowTime: state.chatListShowTime,
    chatListShowMessages: state.chatListShowMessages,
    gameTextSpeed: state.gameTextSpeed,
    gameAutoPlayDelay: state.gameAutoPlayDelay,
    queueImageGenerationRequests: state.queueImageGenerationRequests,
    reviewImagePromptsBeforeSend: state.reviewImagePromptsBeforeSend,
    composerPictureWritesPrompt: state.composerPictureWritesPrompt,
    saveGeneratedImagesAsWebp: state.saveGeneratedImagesAsWebp,
    generatedImageWebpQuality: state.generatedImageWebpQuality,
    autoSaveGeneratedImagesToGalleries: state.autoSaveGeneratedImagesToGalleries,
    imageBackgroundWidth: state.imageBackgroundWidth,
    imageBackgroundHeight: state.imageBackgroundHeight,
    imageIllustrationWidth: state.imageIllustrationWidth,
    imageIllustrationHeight: state.imageIllustrationHeight,
    imageGameWidth: state.imageGameWidth,
    imageGameHeight: state.imageGameHeight,
    imagePortraitWidth: state.imagePortraitWidth,
    imagePortraitHeight: state.imagePortraitHeight,
    imageCharacterSheetWidth: state.imageCharacterSheetWidth,
    imageCharacterSheetHeight: state.imageCharacterSheetHeight,
    imageSelfieWidth: state.imageSelfieWidth,
    imageSelfieHeight: state.imageSelfieHeight,
    imageStyleProfiles: state.imageStyleProfiles,

    conversationMessageStyle: state.conversationMessageStyle,
    alwaysDisplayConversationSwipeMenu: state.alwaysDisplayConversationSwipeMenu,
    alwaysDisplayRoleplaySwipeMenu: state.alwaysDisplayRoleplaySwipeMenu,
    confirmTouchRegenerate: state.confirmTouchRegenerate,
    conversationAvatarShape: state.conversationAvatarShape,
    phoneChatAvatars: state.phoneChatAvatars,
    conversationBubbleWidthPercent: normalizeConversationWidthPercent(state.conversationBubbleWidthPercent),
    conversationMessageBoxWidthPercent: normalizeConversationWidthPercent(state.conversationMessageBoxWidthPercent),
    showTimestamps: state.showTimestamps,
    showModelName: state.showModelName,
    showTokenUsage: state.showTokenUsage,
    showContextUsage: state.showContextUsage,
    showMessageNumbers: state.showMessageNumbers,
    showHistoryTrimNotice: state.showHistoryTrimNotice,
    showCharactersInPersonaPickers: state.showCharactersInPersonaPickers,
    guideGenerations: state.guideGenerations,
    keepGuidanceAfterRegenerate: state.keepGuidanceAfterRegenerate,
    showQuickRepliesMenu: state.showQuickRepliesMenu,
    showQuickReplyPostOnly: state.showQuickReplyPostOnly,
    showQuickReplyGuide: state.showQuickReplyGuide,
    showQuickReplyImpersonate: state.showQuickReplyImpersonate,
    customQuickReplies: state.customQuickReplies,
    chatSettingsExpandedSections: state.chatSettingsExpandedSections,
    ultrawideHiddenPanels: state.ultrawideHiddenPanels,
    confirmBeforeDelete: state.confirmBeforeDelete,
    confirmBeforeDeleteChosen: state.confirmBeforeDeleteChosen,
    includeReasoningInExports: state.includeReasoningInExports,
    includePrivateNotesInExports: state.includePrivateNotesInExports,
    messagesPerPage: state.messagesPerPage,
    boldDialogue: state.boldDialogue,
    colorInlineNames: state.colorInlineNames,
    disableInlineNameGradients: state.disableInlineNameGradients,
    quoteFormat: state.quoteFormat,
    convertLatexSymbols: state.convertLatexSymbols,
    loadRemoteMessageImages: state.loadRemoteMessageImages,
    approvedRemoteImageUrls: state.approvedRemoteImageUrls,
    trimIncompleteModelOutput: state.trimIncompleteModelOutput,
    continueAddsNewline: state.continueAddsNewline,
    speechToTextEnabled: state.speechToTextEnabled,
    ttsLineVolume: state.ttsLineVolume,
    chibiProfessorMariEnabled: state.chibiProfessorMariEnabled,
    professorMariSuggestionsEnabled: state.professorMariSuggestionsEnabled,
    professorMariSuggestionsCollapsed: state.professorMariSuggestionsCollapsed,
    omnibarSuggestionsEnabled: state.omnibarSuggestionsEnabled,
    achievementsEnabled: state.achievementsEnabled,
    seasonalThemesDisabled: state.seasonalThemesDisabled,
    seasonalGreetingYears: state.seasonalGreetingYears,
    seasonalThemeOffYears: state.seasonalThemeOffYears,
    musicPlayerEnabled: state.musicPlayerEnabled,
    musicPlayerSource: state.musicPlayerSource,
    youtubePlayerVolume: state.youtubePlayerVolume,
    localMusicPlayerVolume: state.localMusicPlayerVolume,
    packageMusicPlayerVolume: state.packageMusicPlayerVolume,
    conversationCallVoiceVolume: state.conversationCallVoiceVolume,
    conversationCallVoiceMuted: state.conversationCallVoiceMuted,
    spotifyMobileWidgetCollapsed: state.spotifyMobileWidgetCollapsed,
    spotifyMobileWidgetPosition: state.spotifyMobileWidgetPosition,
    intuitiveSwipeNavigation: state.intuitiveSwipeNavigation,
    intuitiveSwipeRerollLatest: state.intuitiveSwipeRerollLatest,
    swipeGestures: state.swipeGestures,
    editLastMessageOnArrowUp: state.editLastMessageOnArrowUp,
    editMessageOnDoubleClick: state.editMessageOnDoubleClick,
    contextMenusEnabled: state.contextMenusEnabled,
    contextMenuSurfaces: state.contextMenuSurfaces,
    summaryPopoverSettings: state.summaryPopoverSettings,
    scenePromptPreferences: state.scenePromptPreferences,
    chatFontColor: state.chatFontColor,
    defaultDialogueColor: state.defaultDialogueColor,
    chatChromeTextColor: state.chatChromeTextColor,
    chatFontColorLight: state.chatFontColorLight,
    defaultDialogueColorLight: state.defaultDialogueColorLight,
    chatChromeTextColorLight: state.chatChromeTextColorLight,
    hideMessageNameRule: state.hideMessageNameRule,
    allowThemeHtml: state.allowThemeHtml,
    chatFontOpacity: state.chatFontOpacity,
    roleplayReducedPaintEffects: state.roleplayReducedPaintEffects,
    showRoleplayThinkingInMessages: state.showRoleplayThinkingInMessages,
    keepRoleplayThinkingExpanded: state.keepRoleplayThinkingExpanded,
    gameTextEffectsEnabled: state.gameTextEffectsEnabled,
    // This device only: pickSyncedSettings leaves them out.
    roleplayAvatarStyle: state.roleplayAvatarStyle,
    roleplayAvatarScale: state.roleplayAvatarScale,
    roleplayAvatarsScrollable: state.roleplayAvatarsScrollable,
    roleplayStretchMessages: state.roleplayStretchMessages,
    roleplayNarratorAvatarCycling: state.roleplayNarratorAvatarCycling,
    roleplayNarratorAvatarBorders: state.roleplayNarratorAvatarBorders,
    roleplaySpriteScale: state.roleplaySpriteScale,
    roleplayDisplayStyle: state.roleplayDisplayStyle,
    roleplayChatPosition: state.roleplayChatPosition,
    roleplayChatWidthPercent: normalizeRoleplayChatWidthPercent(state.roleplayChatWidthPercent),
    roleplayVnAutoPlay: state.roleplayVnAutoPlay,
    roleplayVnAutoPlayDelay: state.roleplayVnAutoPlayDelay,
    roleplayVnPortraitScale: state.roleplayVnPortraitScale,
    roleplayVnSpriteScale: state.roleplayVnSpriteScale,
    gameAvatarScale: state.gameAvatarScale,
    gameFullBodySpriteScale: state.gameFullBodySpriteScale,
    textStrokeWidth: state.textStrokeWidth,
    textStrokeColor: state.textStrokeColor,
    textStrokeColorLight: state.textStrokeColorLight,
    visualTheme: state.visualTheme,
    convoGradient: state.convoGradient,
    enterToSendRP: state.enterToSendRP,
    enterToSendConvo: state.enterToSendConvo,
    enterToSendGame: state.enterToSendGame,
    enterToSendProfessorMari: state.enterToSendProfessorMari,
    weatherEffects: state.weatherEffects,
    hasMigratedCustomThemesToServer: state.hasMigratedCustomThemesToServer,
    activeCustomTheme: state.activeCustomTheme,
    customThemes: state.customThemes,
    hasCompletedOnboarding: state.hasCompletedOnboarding,
    firstStartLanguage: state.firstStartLanguage,
    chatHelpSeenModes: state.chatHelpSeenModes,
    walkthroughDevicesSeen: state.walkthroughDevicesSeen,
    aiBasicsOfferAnswered: state.aiBasicsOfferAnswered,
    chatHelpButtonHidden: state.chatHelpButtonHidden,
    featureTipsEnabled: state.featureTipsEnabled,
    aiIntroduction: state.aiIntroduction,
    linkApiBannerDismissed: state.linkApiBannerDismissed,
    connectionsUpgradeNoteDismissed: state.connectionsUpgradeNoteDismissed,
    connectionsCollapsed: state.connectionsCollapsed,
    composerMenuPins: state.composerMenuPins,
    showCostBadges: state.showCostBadges,
    connectionsGroupBy: state.connectionsGroupBy,
    connectionPanelSort: state.connectionPanelSort,
    chatSettingsMoveTipDismissed: state.chatSettingsMoveTipDismissed,
    chatWindowIntroDismissed: state.chatWindowIntroDismissed,
    echoChamberOpen: state.echoChamberOpen,
    echoChamberSide: state.echoChamberSide,
    echoChamberSideByChatId: state.echoChamberSideByChatId,
    echoChamberSizeByChatId: state.echoChamberSizeByChatId,
    userStatusManual: state.userStatusManual,
    userStatus: state.userStatus,
    userActivity: state.userActivity,
    recentUserActivities: state.recentUserActivities,
    convoNotificationSound: state.convoNotificationSound,
    rpNotificationSound: state.rpNotificationSound,
    gameNotificationSound: state.gameNotificationSound,
    notificationSoundsOnlyWhenUnfocused: state.notificationSoundsOnlyWhenUnfocused,
    toastPosition: state.toastPosition,
    showIllustratorReasonToasts: state.showIllustratorReasonToasts,
    chatWizardDefaults: state.chatWizardDefaults,
    conversationBrowserNotifications: state.conversationBrowserNotifications,
    conversationMobileNotifications: state.conversationMobileNotifications,
    generationBrowserNotifications: state.generationBrowserNotifications,
    generationMobileNotifications: state.generationMobileNotifications,
    notificationsWhenFocused: state.notificationsWhenFocused,
    customConversationPrompt: state.customConversationPrompt,
    scheduleGenerationPreferences: state.scheduleGenerationPreferences,
    conversationTimeZone: state.conversationTimeZone,
    impersonatePromptTemplate: state.impersonatePromptTemplate,
    activeImpersonatePromptTemplateId: state.activeImpersonatePromptTemplateId,
    impersonateCyoaChoices: state.impersonateCyoaChoices,
    addCyoaChoicesToMessage: state.addCyoaChoicesToMessage,
    impersonatePresetId: state.impersonatePresetId,
    impersonateBlockAgents: state.impersonateBlockAgents,
    impersonatePublicFaces: state.impersonatePublicFaces,
    impersonateResult: state.impersonateResult,
    learnedGameSetupOptions: state.learnedGameSetupOptions,
    rememberedGameSetupText: state.rememberedGameSetupText,
  };
}

/** `?seasonalPreview=` on this page load, read once when the store is made. */
const pageSeasonalPreviewId = readSeasonalPreview(globalThis.location?.search ?? "");

export const useUIStore = create<UIState>()(
  persist(
    (setState, get) => {
      const set = (next: Partial<UIState> | ((state: UIState) => Partial<UIState>)) => {
        const state = get();
        const patch = typeof next === "function" ? next(state) : next;
        const apply = () => setState(patch);
        if (!deferEditorLeave(state, patch, apply)) apply();
      };
      return {
        settingsSyncReady: false,
        showHomeBrowserAddressBar: true,
        sidebarOpen: true,
        sidebarHiddenForFight: false,
        sidebarWidth: SHARED_SIDEBAR_WIDTH_DEFAULT,
        rightPanelOpen: false,
        rightPanelWidth: SHARED_SIDEBAR_WIDTH_DEFAULT,
        rightPanel: "chat" as Panel,
        sidebarSide: "right" as SidebarSide,
        trackerPanelEnabled: true,
        trackerPanelOpen: false,
        trackerPanelOpenByChatId: {},
        trackerPanelSide: "right" as TrackerPanelSide,
        trackerPanelHideHudWidgets: false,
        trackerPanelUseExpressionSprites: false,
        trackerPanelThoughtBubbleDisplay: "inline" as TrackerThoughtBubbleDisplay,
        trackerStatDisplayMode: "bars" as TrackerStatDisplayMode,
        trackerPanelDockedThoughtsAlwaysVisible: false,
        trackerPanelSizeProfile: "standard" as TrackerPanelSizeProfile,
        trackerPanelBackgroundColor: TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
        trackerTemperatureUnit: "celsius" as TrackerTemperatureUnit,
        trackerPanelCollapsedSections: {},
        trackerPanelSectionOrder: [...TRACKER_DATA_PANEL_SECTIONS],
        settingsTab: "general",
        activeEditorField: null,
        connectionTestFailures: {},
        connectionTestErrorCodes: {},
        setConnectionTestFailure: (accountId, message) =>
          set((state) => {
            const failures = { ...state.connectionTestFailures };
            const errorCodes = { ...state.connectionTestErrorCodes };
            if (message === null) delete failures[accountId];
            else failures[accountId] = message;
            if (message === null) delete errorCodes[accountId];
            return { connectionTestFailures: failures, connectionTestErrorCodes: errorCodes };
          }),
        setConnectionTestErrorCode: (accountId, code) =>
          set((state) => {
            const codes = { ...state.connectionTestErrorCodes };
            if (code === null) delete codes[accountId];
            else codes[accountId] = code;
            return { connectionTestErrorCodes: codes };
          }),
        mariFieldDraft: null,
        mariRevealField: null,
        mariWorkingField: null,
        wardrobeRevealItem: null,
        revealWardrobeItem: (item) => set({ wardrobeRevealItem: item }),
        mariFieldStream: null,
        mariFieldReview: null,
        mariEditorSave: null,
        mariFieldWaitingCount: 0,
        mariFieldDeclined: { key: "", fields: [] },
        lastAppError: null,
        settingsTargetControlId: null,
        homeRequest: null,
        chatSettingsReturn: null,
        chatSettingsRequest: null,
        chatSummaryEntryRequest: null,
        homeTab: "home",
        homeBrowserFullscreen: false,
        whatsNewRequested: false,
        settingsTargetSectionId: null,
        imageSettingsTab: null,
        modal: null,
        advancedMemoryRequest: null,
        theme: "dark" as const,
        themeAuto: "off" as ThemeAutoMode,
        themeDayStart: "07:00",
        themeNightStart: "19:00",
        appBackgroundColor: "",
        appAccentColor: "",
        appBackgroundColorLight: "",
        appAccentColorLight: "",
        themeOwnLook: null,
        characterThemeDefaults: {},
        chatArtBehindPanels: false,
        a11yLineHeight: 1,
        a11yLetterSpacing: 0,
        a11yStrongFocus: false,
        a11yContrast: "system" as const,
        a11yColorBlindSafe: false,
        a11yBackdropStrength: 100,
        appAccentPulseMode: getDefaultAppAccentPulseMode(),
        appAccentRgbMode: false,
        tintMenus: false,
        customCursorEnabled: true,
        reduceAmbientEffects: false,
        a11yReduceMotion: false,
        reduceAmbientEffectsSetBy: null,
        diceRollsAsText: false,
        uiStyleOverrides: {},
        uiStylePresets: [],
        uiStylePickMode: false,
        uiStyleSelectedTarget: null,
        uiStylePreview: null,
        mariPanelSortMode: "az",
        // Quick answers send a model request from Search, so they are opt-in.
        omnibarAsideEnabled: false,
        omnibarAsideDisclosed: false,
        omnibarAsideDelayMs: OMNIBAR_ASIDE_DELAY_MS,
        mariEditViewMode: "easy",
        mariWindowHeightRem: MARI_WINDOW_HEIGHT_DEFAULT_REM,
        mariWindowWidthRem: MARI_WINDOW_WIDTH_DEFAULT_REM,
        mariCompanionDocked: true,
        mariCompanionWidthRem: MARI_COMPANION_WIDTH_DEFAULT_REM,
        mariCompanionRoot: null,
        omnibarWindowWidthRem: OMNIBAR_WINDOW_WIDTH_DEFAULT_REM,
        omnibarWindowHeightRem: null,
        mariAppearancePackId: "basic",
        mariSeasonChoices: {},
        mariUnlockedPackIds: [],
        chatBackground: null,
        recentChatBackgrounds: [],
        defaultRoleplayBackground: DEFAULT_ROLEPLAY_BACKGROUND_URL,
        chatBackgroundBlur: 0,
        chatBackgroundOverlays: "full" as ChatBackgroundOverlays,
        conversationBackgroundImageOpacity: DEFAULT_CONVERSATION_BACKGROUND_IMAGE_OPACITY,
        characterDetailId: null,
        lorebookDetailId: null,
        lorebookLinkClipboard: null,
        presetDetailId: null,
        presetDetailInitialTab: null,
        profileDetailId: null,
        connectionDetailId: null,
        agentDetailId: null,
        toolDetailId: null,
        personaDetailId: null,
        regexDetailId: null,
        spatialMapDetailChatId: null,
        pendingSpatialMapDraftReview: null,
        regexDetailDefaultCharacterIds: null,
        newDraftProps: null,
        regexDetailDefaultPresetIds: null,
        regexDetailReturn: null,
        characterDetailInitialTab: null,
        lorebookDetailInitialTab: null,
        lorebookDetailInitialEntryId: null,
        lorebookDetailInitialField: null,
        personaDetailInitialTab: null,
        botBrowserOpen: false,
        botBrowserKind: "cards" as BotBrowserKind,
        botBrowserCardLookup: null as BotBrowserCardLookup | null,
        gameAssetsBrowserOpen: false,
        noodleOpen: false,
        noodleSelectedPersonaId: null,
        noodleNavigation: { mode: "public", view: "home" },
        characterLibraryOpen: false,
        cardLibraryKind: "characters" as CardLibraryKind,
        agentCatalogOpen: false,
        agentCatalogInitialPackageId: null,
        characterLibrarySelectedId: null,
        characterLibraryInitialId: null,
        personaLibrarySelectedId: null,
        lorebookLibrarySelectedId: null,
        characterLibrarySort: "name-asc" as CharacterLibrarySort,
        personaLibrarySort: "name-asc" as LibrarySort,
        lorebookLibrarySort: "name-asc" as LibrarySort,
        characterPanelSearch: "",
        characterPanelIncludedTags: [],
        characterPanelExcludedTags: [],
        characterPanelTagMode: "all" as "all" | "any",
        characterPanelTagsExpanded: false,
        characterPanelFavoriteFilter: "all" as CharacterPanelFavoriteFilter,
        characterPanelScrollTop: 0,
        characterLibraryScrollTop: 0,
        personaLibraryScrollTop: 0,
        lorebookLibraryScrollTop: 0,
        lorebookPanelCategory: "all" as LorebookPanelCategory,
        lorebookPanelSearch: "",
        lorebookPanelSort: "name-asc" as LorebookPanelSort,
        lorebookPanelActiveTag: null,
        lorebookPanelIncludedTags: [],
        lorebookPanelExcludedTags: [],
        lorebookPanelTagMode: "all" as "all" | "any",
        lorebookPanelTagsExpanded: false,
        botBrowserPanelSort: "name-asc" as ResourcePanelSort,
        presetPanelSort: "name-asc" as LibrarySort,
        chatListSort: "recent" as ChatListSort,
        agentPanelSort: "name-asc" as ResourcePanelSort,
        libraryManualOrders: {},
        editorDirty: false,
        connectionSaving: false,
        detailReturnRightPanel: null,
        mainSurfaceHistory: [],

        // Settings defaults
        fontSize: 17 as FontSize,
        language: DEFAULT_APP_LANGUAGE as AppLanguage,
        chatFontSize: 16,
        chatPictureSize: "l" as NamedPictureSize,
        fontFamily: "",
        chatWidgetPreset: "default" as ChatWidgetPreset,
        chatWidgetFont: "",
        chatWidgetShape: "preset" as ChatWidgetShape,
        chatWidgetButtonSize: null,
        chatWidgetBorderColor: "",
        chatWidgetBackgroundColor: "",
        chatWidgetTextColor: "",
        chatWidgetApplyFont: false,
        chatWidgetApplyShape: false,
        chatWidgetApplyColors: false,
        enableStreaming: true,
        debugMode: false,
        showPaidAgentConnectionWarning: true,
        showChatModelPickNotice: true,
        streamingSpeed: 50,
        gameInstantTextReveal: false,
        gameMiddleMouseNav: false,
        gameDialogueDisplayMode: "classic" as GameDialogueDisplayMode,
        gameNarrationCollapsed: false,
        chatListBackgrounds: "hover" as ChatListBackgroundMode,
        chatListShowTime: true,
        chatListShowMessages: true,
        gameTextSpeed: 50,
        gameAutoPlayDelay: 3000,
        queueImageGenerationRequests: true,
        reviewImagePromptsBeforeSend: false,
        composerPictureWritesPrompt: false,
        saveGeneratedImagesAsWebp: false,
        generatedImageWebpQuality: 95,
        autoSaveGeneratedImagesToGalleries: true,
        imageBackgroundWidth: 1280,
        imageBackgroundHeight: 720,
        imageIllustrationWidth: 896,
        imageIllustrationHeight: 1280,
        imageGameWidth: 1280,
        imageGameHeight: 720,
        imagePortraitWidth: 1024,
        imagePortraitHeight: 1024,
        imageCharacterSheetWidth: 1280,
        imageCharacterSheetHeight: 720,
        imageSelfieWidth: 896,
        imageSelfieHeight: 1152,
        imageStyleProfiles: normalizeImageStyleProfileSettings(null),

        conversationMessageStyle: "classic" as ConversationMessageStyle,
        alwaysDisplayConversationSwipeMenu: true,
        alwaysDisplayRoleplaySwipeMenu: true,
        confirmTouchRegenerate: true,
        conversationAvatarShape: "circle" as ConversationAvatarShape,
        phoneChatAvatars: "mini" as PhoneChatAvatars,
        conversationBubbleWidthPercent: null,
        conversationMessageBoxWidthPercent: null,
        showTimestamps: false,
        showModelName: false,
        showTokenUsage: false,
        showContextUsage: true,
        showMessageNumbers: false,
        showHistoryTrimNotice: true,
        showCharactersInPersonaPickers: false,
        guideGenerations: false,
        keepGuidanceAfterRegenerate: true,
        showQuickRepliesMenu: true,
        showQuickReplyPostOnly: true,
        showQuickReplyGuide: true,
        showQuickReplyImpersonate: true,
        customQuickReplies: [],
        chatSettingsExpandedSections: {},
        ultrawideHiddenPanels: {},
        confirmBeforeDelete: false,
        confirmBeforeDeleteChosen: false,
        includeReasoningInExports: false,
        includePrivateNotesInExports: false,
        messagesPerPage: 20,
        boldDialogue: true,
        colorInlineNames: false,
        disableInlineNameGradients: false,
        quoteFormat: "straight" as QuoteFormat,
        convertLatexSymbols: true,
        loadRemoteMessageImages: false,
        approvedRemoteImageUrls: [],
        trimIncompleteModelOutput: false,
        continueAddsNewline: true,
        speechToTextEnabled: false,
        ttsLineVolume: 50,
        chibiProfessorMariEnabled: true,
        professorMariSuggestionsEnabled: true,
        professorMariSuggestionsCollapsed: false,
        omnibarSuggestionsEnabled: true,
        achievementsEnabled: true,
        seasonalThemesDisabled: false,
        seasonalGreetingYears: {},
        seasonalThemeOffYears: {},
        seasonalPreview: pageSeasonalPreviewId ? { themeId: pageSeasonalPreviewId, greeted: {}, turnedOff: {} } : null,
        musicPlayerEnabled: true,
        musicPlayerSource: "youtube" as MusicPlayerSource,
        youtubePlayerVolume: 70,
        localMusicPlayerVolume: 70,
        packageMusicPlayerVolume: 70,
        conversationCallVoiceVolume: 100,
        conversationCallVoiceMuted: false,
        spotifyMobileWidgetCollapsed: true,
        spotifyMobileWidgetPosition: { ...DEFAULT_MOBILE_MUSIC_WIDGET_POSITION },
        intuitiveSwipeNavigation: false,
        intuitiveSwipeRerollLatest: false,
        swipeGestures: true,
        editLastMessageOnArrowUp: true,
        editMessageOnDoubleClick: true,
        contextMenusEnabled: true,
        contextMenuSurfaces: { ...DEFAULT_CONTEXT_MENU_SURFACES },
        summaryPopoverSettings: DEFAULT_SUMMARY_POPOVER_SETTINGS,
        scenePromptPreferences: DEFAULT_SCENE_PROMPT_PREFERENCES,
        sceneOriginFocus: null,
        chatFontColor: "",
        defaultDialogueColor: "",
        chatChromeTextColor: "",
        chatFontColorLight: "",
        defaultDialogueColorLight: "",
        chatChromeTextColorLight: "",
        hideMessageNameRule: false,
        allowThemeHtml: false,
        chatFontOpacity: 90,
        roleplayReducedPaintEffects: false,
        showRoleplayThinkingInMessages: false,
        keepRoleplayThinkingExpanded: false,
        gameTextEffectsEnabled: true,
        roleplayAvatarStyle: "circles" as RoleplayAvatarStyle,
        chatAvatarStyleOverride: null,
        roleplayAvatarScale: 1,
        roleplayAvatarsScrollable: false,
        roleplayStretchMessages: false,
        roleplayNarratorAvatarCycling: true,
        roleplayNarratorAvatarBorders: false,
        roleplaySpriteScale: 1,
        roleplayDisplayStyle: "classic",
        roleplayChatPosition: "center",
        roleplayChatWidthPercent: null,
        roleplayVnAutoPlay: false,
        roleplayVnAutoPlayDelay: 3000,
        roleplayVnPortraitScale: 1,
        roleplayVnSpriteScale: 1.35,
        gameAvatarScale: 1,
        gameFullBodySpriteScale: 1.35,
        textStrokeWidth: 0.5,
        textStrokeColor: "#000000",
        textStrokeColorLight: "",
        visualTheme: "default" as VisualTheme,
        convoGradient: DEFAULT_CONVO_GRADIENT,
        convoNotificationSound: true,
        rpNotificationSound: true,
        gameNotificationSound: true,
        notificationSoundsOnlyWhenUnfocused: false,
        toastPosition: "bottom",
        showIllustratorReasonToasts: false,
        chatWizardDefaults: {},
        conversationBrowserNotifications: false,
        conversationMobileNotifications: false,
        generationBrowserNotifications: false,
        generationMobileNotifications: false,
        notificationsWhenFocused: false,
        customConversationPrompt: null,
        scheduleGenerationPreferences: "",
        conversationTimeZone: detectConversationTimeZone(),
        learnedGameSetupOptions: DEFAULT_GAME_SETUP_LEARNED_OPTIONS,
        rememberedGameSetupText: DEFAULT_GAME_SETUP_REMEMBERED_TEXT,
        enterToSendRP: false,
        enterToSendConvo: true,
        enterToSendGame: true,
        enterToSendProfessorMari: true,
        weatherEffects: true,
        activeCustomTheme: null,
        customThemes: [],
        hasMigratedCustomThemesToServer: false,
        hasCompletedOnboarding: false,
        firstStartLanguage: "unknown",
        chatHelpSeenModes: [],
        walkthroughDevicesSeen: [],
        aiBasicsOfferAnswered: false,
        chatHelpButtonHidden: false,
        featureTipsEnabled: true,
        aiIntroduction: null,
        linkApiBannerDismissed: false,
        connectionsUpgradeNoteDismissed: false,
        connectionsCollapsed: [],
        composerMenuPins: normalizeComposerMenuPins(DEFAULT_COMPOSER_MENU_PINS),
        showCostBadges: true,
        connectionsGroupBy: "connection",
        connectionPanelSort: "name-asc",
        chatSettingsMoveTipDismissed: false,
        chatWindowIntroDismissed: false,
        echoChamberOpen: true,
        echoChamberSide: "bottom-right" as EchoChamberSide,
        echoChamberSideByChatId: {},
        echoChamberSizeByChatId: {},
        userStatusManual: "active" as const,
        userStatus: "active" as UserStatus,
        userActivity: "",
        recentUserActivities: [],
        centerCompact: false,
        chatModeShortcutRequest: null,
        omnibarOpen: false,
        omnibarSettings: null,
        mariPaneVisible: false,
        mariPageVisible: false,

        // Impersonate settings defaults
        impersonatePromptTemplate: "",
        activeImpersonatePromptTemplateId: null,
        impersonateCyoaChoices: false,
        addCyoaChoicesToMessage: false,
        impersonatePresetId: null,
        impersonateBlockAgents: false,
        impersonatePublicFaces: false,
        impersonateResult: "post",

        toggleSidebar: () =>
          set((s) => {
            const mobile = isMobileShellViewport();
            const sidebarOpen = !selectSidebarShown(s) || (mobile && s.rightPanelOpen);
            dismissChatFloatingUiForMobilePanel(sidebarOpen);
            return {
              sidebarOpen,
              sidebarHiddenForFight: false,
              ...(mobile && sidebarOpen ? { rightPanelOpen: false } : {}),
            };
          }),
        setSidebarOpen: (open) => {
          dismissChatFloatingUiForMobilePanel(open);
          set({ sidebarOpen: open, sidebarHiddenForFight: false });
        },
        hideSidebarForFight: (hidden) => set({ sidebarHiddenForFight: hidden }),
        setSidebarWidth: (width) =>
          set({ sidebarWidth: Math.max(SIDEBAR_WIDTH_MIN, Math.min(SIDEBAR_WIDTH_MAX, width)) }),
        setRightPanelWidth: (width) =>
          set({ rightPanelWidth: Math.max(RIGHT_PANEL_WIDTH_MIN, Math.min(RIGHT_PANEL_WIDTH_MAX, width)) }),
        setSidebarSide: (side) => set({ sidebarSide: normalizeSidebarSide(side) }),
        toggleTrackerPanel: (chatId) =>
          set((s) => {
            const trackerPanelOpen = s.trackerPanelEnabled ? !s.trackerPanelOpen : false;
            return {
              trackerPanelOpen,
              ...(chatId
                ? { trackerPanelOpenByChatId: { ...s.trackerPanelOpenByChatId, [chatId]: trackerPanelOpen } }
                : {}),
            };
          }),
        setTrackerPanelEnabled: (enabled) =>
          set({
            trackerPanelEnabled: enabled,
            trackerPanelOpen: enabled ? get().trackerPanelOpen : false,
          }),
        setTrackerPanelOpen: (open, chatId) =>
          set((s) => {
            const trackerPanelOpen = s.trackerPanelEnabled ? open : false;
            return {
              trackerPanelOpen,
              ...(chatId
                ? { trackerPanelOpenByChatId: { ...s.trackerPanelOpenByChatId, [chatId]: trackerPanelOpen } }
                : {}),
            };
          }),
        restoreTrackerPanelOpenForChat: (chatId) => {
          if (!chatId) return;
          set((s) => {
            const hasRememberedState = Object.prototype.hasOwnProperty.call(s.trackerPanelOpenByChatId, chatId);
            const legacyOpen = Object.keys(s.trackerPanelOpenByChatId).length === 0 && s.trackerPanelOpen;
            const rememberedOpen = hasRememberedState ? s.trackerPanelOpenByChatId[chatId] === true : legacyOpen;
            return {
              trackerPanelOpen: s.trackerPanelEnabled && rememberedOpen,
              ...(hasRememberedState
                ? {}
                : { trackerPanelOpenByChatId: { ...s.trackerPanelOpenByChatId, [chatId]: rememberedOpen } }),
            };
          });
        },
        setTrackerPanelSide: (side) => set({ trackerPanelSide: side }),
        setTrackerPanelHideHudWidgets: (hidden) => set({ trackerPanelHideHudWidgets: hidden }),
        setTrackerPanelUseExpressionSprites: (enabled) => set({ trackerPanelUseExpressionSprites: enabled }),
        setTrackerPanelThoughtBubbleDisplay: (display) =>
          set({ trackerPanelThoughtBubbleDisplay: normalizeTrackerThoughtBubbleDisplay(display) }),
        setTrackerStatDisplayMode: (display) =>
          set({ trackerStatDisplayMode: normalizeTrackerStatDisplayMode(display) }),
        setTrackerPanelDockedThoughtsAlwaysVisible: (visible) =>
          set({ trackerPanelDockedThoughtsAlwaysVisible: visible }),
        setTrackerPanelSizeProfile: (profile) =>
          set({ trackerPanelSizeProfile: normalizeTrackerPanelSizeProfile(profile) }),
        setTrackerPanelBackgroundColor: (color) =>
          set({ trackerPanelBackgroundColor: normalizeTrackerPanelBackgroundColor(color) }),
        setTrackerTemperatureUnit: (unit) => set({ trackerTemperatureUnit: normalizeTrackerTemperatureUnit(unit) }),
        setTrackerPanelSectionOrder: (order) =>
          set({ trackerPanelSectionOrder: normalizeTrackerPanelSectionOrder(order) }),
        toggleTrackerPanelSectionCollapsed: (section) =>
          set((s) => {
            const next = { ...s.trackerPanelCollapsedSections };
            if (next[section]) {
              delete next[section];
            } else {
              next[section] = true;
            }
            return { trackerPanelCollapsedSections: next };
          }),

        openRightPanel: (panel) =>
          set(() => {
            dismissChatFloatingUiForMobilePanel(true);
            const mobile = isMobileShellViewport();
            return {
              rightPanelOpen: true,
              rightPanel: panel,
              ...(mobile ? { sidebarOpen: false, sidebarHiddenForFight: false } : {}),
            };
          }),
        closeRightPanel: () => set({ rightPanelOpen: false }),
        toggleRightPanel: (panel) =>
          set((s) => {
            if (s.rightPanelOpen && s.rightPanel === panel) return { rightPanelOpen: false };
            dismissChatFloatingUiForMobilePanel(true);
            const mobile = isMobileShellViewport();
            return {
              rightPanelOpen: true,
              rightPanel: panel,
              ...(mobile ? { sidebarOpen: false, sidebarHiddenForFight: false } : {}),
            };
          }),

        setSettingsTab: (tab) => set({ settingsTab: tab }),
        setActiveEditorField: (field) => set({ activeEditorField: field }),
        setMariFieldDraft: (draft) => set({ mariFieldDraft: draft }),
        revealMariField: (entityId, path, options) => set({ mariRevealField: { entityId, path, ...options } }),
        clearMariRevealField: () => set({ mariRevealField: null }),
        setMariWorkingField: (field) => set({ mariWorkingField: field }),
        setMariFieldStream: (fields) => set({ mariFieldStream: fields }),
        setMariFieldReview: (review) => set({ mariFieldReview: review }),
        setMariEditorSave: (save) => set({ mariEditorSave: save }),
        setMariFieldWaitingCount: (count) => set({ mariFieldWaitingCount: count }),
        setMariFieldDeclined: (declined) => set({ mariFieldDeclined: declined }),
        setLastAppError: (error) => set({ lastAppError: error }),
        setSettingsTargetControlId: (controlId) => set({ settingsTargetControlId: controlId }),
        requestHome: (homeRequest) => set({ homeRequest }),
        consumeHomeRequest: () => set({ homeRequest: null }),
        setChatSettingsReturn: (chatSettingsReturn) => set({ chatSettingsReturn }),
        consumeChatSettingsRequest: () => set({ chatSettingsRequest: null }),
        requestChatSummaryEntry: (chatId, entryId) => set({ chatSummaryEntryRequest: { chatId, entryId } }),
        consumeChatSummaryEntryRequest: () => set({ chatSummaryEntryRequest: null }),
        setHomeTab: (homeTab) => set({ homeTab }),
        setHomeBrowserFullscreen: (homeBrowserFullscreen) => set({ homeBrowserFullscreen }),
        requestWhatsNew: () => set({ whatsNewRequested: true }),
        consumeWhatsNewRequest: () => set({ whatsNewRequested: false }),
        setSettingsTargetSectionId: (sectionId) => set({ settingsTargetSectionId: sectionId }),
        openImageSettings: (tab) => {
          set({ imageSettingsTab: tab ?? null });
          get().openProfileDetail(IMAGE_SETTINGS_PROFILE_ID);
        },
        setImageSettingsTab: (imageSettingsTab) => set({ imageSettingsTab }),
        openModal: (type, props) => {
          // UI overhaul: New character, persona, lorebook and preset open a draft editor (NewItemDraft.tsx), not a
          // create window; nothing is saved until Save (owner's call, QC panel 7 p2-04). A persona made from a chat's
          // persona picker keeps its quick window, since it becomes that chat's persona without leaving the chat.
          const draftOpen = NEW_DRAFT_OPENERS[type];
          if (draftOpen && isOverhaulLook() && !props?.forChatId) {
            const s = get();
            const keep = {
              characterLibrarySelectedId: s.characterLibrarySelectedId,
              personaLibrarySelectedId: s.personaLibrarySelectedId,
            };
            draftOpen(s, "__new__");
            set({ ...keep, modal: null, newDraftProps: { ...props, openedAt: Date.now() } });
            return;
          }
          // UI overhaul: Docs open as a tab (the Docs page on phones) instead of a modal.
          if (type === "docs-viewer" && isOverhaulLook()) {
            // A downloadable agent's help reads its package's guides on the Docs page ("pkg:<id>/<guide>").
            const initialDoc =
              typeof props?.packageId === "string"
                ? `pkg:${props.packageId}/overview`
                : typeof props?.initialDoc === "string"
                  ? props.initialDoc
                  : null;
            get().closeAllDetails();
            useOverhaulStore.getState().openDocs(initialDoc, { newTab: Boolean(props?.newTab) });
            return;
          }
          // UI overhaul: the shortcut list is Settings › Shortcuts (AppShell opens it), not a window.
          if (type === "keyboard-shortcuts" && isOverhaulLook()) {
            window.dispatchEvent(new Event(OPEN_SHORTCUTS_PAGE_EVENT));
            return;
          }
          // UI overhaul: Chat Variables' State editor is a page inside that chat's Chat settings.
          if (type === "chat-variables-editor" && typeof props?.chatId === "string" && isOverhaulLook()) {
            openChatSettingsSubpage(props.chatId, "variables");
            return;
          }
          // UI overhaul: a job's settings and the built-in model are Connections pages, not windows.
          if (type === "job-settings" && typeof props?.job === "string" && isOverhaulLook()) {
            get().openConnectionDetail(`job-settings:${props.job}`);
            return;
          }
          if (type === "device-detail" && isOverhaulLook()) {
            get().openConnectionDetail(!HAS_LOCAL_MODELS ? "device:decision" : "device:local-model");
            return;
          }
          // UI overhaul: an account is a page (desktop: in the Connections viewer, beside its models).
          if (type === "connection-account" && typeof props?.accountId === "string") {
            const overhaul = useOverhaulStore.getState();
            if (overhaul.enabled) {
              get().openConnectionDetail(
                `${props.replaceKey === true ? "account-key:" : "account:"}${props.accountId}`,
              );
              return;
            }
          }
          set({ modal: { type, props } });
        },
        closeModal: () => set({ modal: null }),
        setAdvancedMemoryRequest: (advancedMemoryRequest) => set({ advancedMemoryRequest }),
        // Picking Dark or Light by hand stops the automatic switch.
        setTheme: (theme) => set({ theme, themeAuto: "off" }),
        setThemeAuto: (mode) => set({ themeAuto: mode }),
        setThemeDayHours: (dayStart, nightStart) =>
          set({
            themeDayStart: normalizeClock(dayStart, "07:00"),
            themeNightStart: normalizeClock(nightStart, "19:00"),
          }),
        setAppBackgroundColor: (color) => set({ appBackgroundColor: normalizeAppBackgroundColor(color) }),
        saveUiStyleOverride: (target, override) =>
          set((state) => {
            const next = { ...state.uiStyleOverrides };
            const clean = normalizeUiStyleOverride(override);
            if (clean) next[target] = clean;
            else delete next[target];
            // The overhaul keeps Background color (per scheme) as its own setting; the UI Editor's Whole app
            // background paints over it while set and never clears it.
            return { uiStyleOverrides: next };
          }),
        resetUiStyleOverrides: () => set({ uiStyleOverrides: {}, uiStylePreview: null }),
        saveUiStylePreset: (name) =>
          set((state) => {
            const [fresh] = normalizeUiStylePresets([{ id: "new", name, overrides: state.uiStyleOverrides }]);
            if (!fresh) return {};
            const same = state.uiStylePresets.find((preset) => preset.name.toLowerCase() === fresh.name.toLowerCase());
            if (same) {
              return {
                uiStylePresets: state.uiStylePresets.map((preset) =>
                  preset === same ? { ...preset, overrides: fresh.overrides } : preset,
                ),
              };
            }
            const id =
              globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
            return { uiStylePresets: normalizeUiStylePresets([...state.uiStylePresets, { ...fresh, id }]) };
          }),
        applyUiStylePreset: (id) =>
          set((state) => {
            const preset = state.uiStylePresets.find((candidate) => candidate.id === id);
            return preset ? { uiStyleOverrides: { ...preset.overrides }, uiStylePreview: null } : {};
          }),
        deleteUiStylePreset: (id) =>
          set((state) => ({ uiStylePresets: state.uiStylePresets.filter((preset) => preset.id !== id) })),
        setUiStylePickMode: (uiStylePickMode) => set({ uiStylePickMode }),
        setUiStyleSelectedTarget: (uiStyleSelectedTarget) => set({ uiStyleSelectedTarget }),
        setUiStylePreview: (uiStylePreview) => set({ uiStylePreview }),
        setAppAccentColor: (color) => set({ appAccentColor: normalizeAppAccentColor(color) }),
        setAppBackgroundColorLight: (color) => set({ appBackgroundColorLight: normalizeAppBackgroundColor(color) }),
        setAppAccentColorLight: (color) => set({ appAccentColorLight: normalizeAppAccentColor(color) }),
        setThemeOwnLook: (look) => set({ themeOwnLook: look }),
        setCharacterThemeDefault: (characterId, themeId) =>
          set((state) => {
            const next = { ...state.characterThemeDefaults };
            if (themeId === null) delete next[characterId];
            else next[characterId] = themeId;
            return { characterThemeDefaults: next };
          }),
        setChatArtBehindPanels: (enabled) => set({ chatArtBehindPanels: enabled }),
        setA11yLineHeight: (value) => set({ a11yLineHeight: clampA11y(value, 1, 2, 1) }),
        setA11yLetterSpacing: (value) => set({ a11yLetterSpacing: clampA11y(value, 0, 0.2, 0) }),
        setA11yStrongFocus: (enabled) => set({ a11yStrongFocus: enabled }),
        setA11yContrast: (value) => set({ a11yContrast: value }),
        setA11yColorBlindSafe: (enabled) => set({ a11yColorBlindSafe: enabled }),
        setA11yBackdropStrength: (strength) =>
          set({ a11yBackdropStrength: Math.max(0, Math.min(100, Math.round(Number(strength) || 0))) }),
        setAppAccentPulseMode: (enabled) => set({ appAccentPulseMode: enabled }),
        setAppAccentRgbMode: (enabled) => set({ appAccentRgbMode: enabled }),
        setTintMenus: (enabled) => set({ tintMenus: enabled }),
        setCustomCursorEnabled: (enabled) => set({ customCursorEnabled: enabled }),
        setReduceAmbientEffects: (enabled) => set((state) => reducedEffectsByHand(state, enabled)),
        setA11yReduceMotion: (enabled) => set({ a11yReduceMotion: enabled }),
        setDiceRollsAsText: (enabled) => set({ diceRollsAsText: enabled }),
        setMariPanelSortMode: (mode) => set({ mariPanelSortMode: mode }),
        setOmnibarAsideEnabled: (enabled) => set({ omnibarAsideEnabled: enabled }),
        setOmnibarAsideDisclosed: (disclosed) => set({ omnibarAsideDisclosed: disclosed }),
        setOmnibarAsideDelayMs: (delayMs) => set({ omnibarAsideDelayMs: delayMs }),
        setMariEditViewMode: (mode) => set({ mariEditViewMode: mode }),
        setMariWindowHeightRem: (height) => set({ mariWindowHeightRem: normalizeMariWindowHeightRem(height) }),
        setMariWindowWidthRem: (width) => set({ mariWindowWidthRem: normalizeMariWindowWidthRem(width) }),
        setMariCompanionDocked: (docked) => set({ mariCompanionDocked: docked }),
        setMariCompanionWidthRem: (width) => set({ mariCompanionWidthRem: normalizeMariCompanionWidthRem(width) }),
        setMariCompanionRoot: (root) => set({ mariCompanionRoot: root }),
        setOmnibarWindowWidthRem: (width) => set({ omnibarWindowWidthRem: normalizeOmnibarWindowWidthRem(width) }),
        setOmnibarWindowHeightRem: (height) => set({ omnibarWindowHeightRem: normalizeOmnibarWindowHeightRem(height) }),
        setMariAppearancePack: (packId) =>
          set((state) => {
            const season = activeMariSeason(state, new Date());
            const id = getMariAppearancePack(packId).id;
            if (!season) return { mariAppearancePackId: id };
            return {
              mariSeasonChoices: {
                ...state.mariSeasonChoices,
                [season.themeId]: { year: season.year, packId: id },
              },
            };
          }),
        markMariPackUnlocked: (packId) =>
          set((state) =>
            state.mariUnlockedPackIds.includes(packId)
              ? state
              : { mariUnlockedPackIds: [...state.mariUnlockedPackIds, packId] },
          ),
        setChatBackground: (url) =>
          set((state) => ({
            chatBackground: url,
            // Keep the one being replaced too, so the picker can offer it back right away.
            recentChatBackgrounds: [
              ...new Set([url, state.chatBackground, ...state.recentChatBackgrounds].filter((recent) => !!recent)),
            ].slice(0, 4) as string[],
          })),
        setDefaultRoleplayBackground: (url) =>
          set({ defaultRoleplayBackground: normalizeDefaultRoleplayBackground(url) }),
        setChatBackgroundBlur: (v) => set({ chatBackgroundBlur: Math.max(0, Math.min(24, Math.round(v))) }),
        setChatBackgroundOverlays: (v) => set({ chatBackgroundOverlays: normalizeChatBackgroundOverlays(v) }),
        setConversationBackgroundImageOpacity: (v) =>
          set({ conversationBackgroundImageOpacity: normalizeConversationBackgroundImageOpacity(v) }),
        setCharacterLibrarySelectedId: (id) => set({ characterLibrarySelectedId: id }),
        setPersonaLibrarySelectedId: (id) => set({ personaLibrarySelectedId: id }),
        setLorebookLibrarySelectedId: (id) => set({ lorebookLibrarySelectedId: id }),
        setCharacterLibrarySort: (sort) => set({ characterLibrarySort: normalizeCharacterLibrarySort(sort) }),
        setPersonaLibrarySort: (sort) => set({ personaLibrarySort: normalizeLibrarySort(sort) }),
        setLorebookLibrarySort: (sort) => set({ lorebookLibrarySort: normalizeLibrarySort(sort) }),
        setCharacterPanelSearch: (search) => set({ characterPanelSearch: stringOrEmpty(search) }),
        setCharacterPanelIncludedTags: (tags) => set({ characterPanelIncludedTags: normalizePanelStringArray(tags) }),
        setCharacterPanelExcludedTags: (tags) => set({ characterPanelExcludedTags: normalizePanelStringArray(tags) }),
        setCharacterPanelTagMode: (mode) => set({ characterPanelTagMode: mode === "any" ? "any" : "all" }),
        setCharacterPanelTagsExpanded: (expanded) => set({ characterPanelTagsExpanded: expanded }),
        setCharacterPanelFavoriteFilter: (filter) =>
          set({ characterPanelFavoriteFilter: normalizeCharacterPanelFavoriteFilter(filter) }),
        setCharacterPanelScrollTop: (scrollTop) => set({ characterPanelScrollTop: normalizeScrollTop(scrollTop) }),
        setCharacterLibraryScrollTop: (scrollTop) => set({ characterLibraryScrollTop: normalizeScrollTop(scrollTop) }),
        setPersonaLibraryScrollTop: (scrollTop) => set({ personaLibraryScrollTop: normalizeScrollTop(scrollTop) }),
        setLorebookLibraryScrollTop: (scrollTop) => set({ lorebookLibraryScrollTop: normalizeScrollTop(scrollTop) }),
        setLorebookPanelCategory: (category) =>
          set({ lorebookPanelCategory: normalizeLorebookPanelCategory(category) }),
        setLorebookPanelSearch: (search) => set({ lorebookPanelSearch: stringOrEmpty(search) }),
        setLorebookPanelSort: (sort) => set({ lorebookPanelSort: normalizeLorebookPanelSort(sort) }),
        setLorebookPanelActiveTag: (tag) => set({ lorebookPanelActiveTag: tag ? tag.trim() || null : null }),
        setLorebookPanelIncludedTags: (tags) =>
          set({ lorebookPanelIncludedTags: normalizePanelStringArray(tags), lorebookPanelActiveTag: null }),
        setLorebookPanelExcludedTags: (tags) => set({ lorebookPanelExcludedTags: normalizePanelStringArray(tags) }),
        setLorebookPanelTagMode: (mode) => set({ lorebookPanelTagMode: mode === "any" ? "any" : "all" }),
        setLorebookPanelTagsExpanded: (expanded) => set({ lorebookPanelTagsExpanded: expanded }),
        setBotBrowserPanelSort: (sort) => set({ botBrowserPanelSort: normalizeBasicPanelSort(sort) }),
        setPresetPanelSort: (sort) => set({ presetPanelSort: normalizeLibrarySort(sort) }),
        setChatListSort: (sort) => set({ chatListSort: normalizeChatListSort(sort) }),
        setAgentPanelSort: (sort) => set({ agentPanelSort: normalizeBasicPanelSort(sort) }),
        setLibraryManualOrder: (kind, order) =>
          set((state) => ({ libraryManualOrders: { ...state.libraryManualOrders, [kind]: order } })),
        openCharacterDetail: (id, options) =>
          set((s) => {
            const preserveCharacterLibrary =
              options?.preserveCharacterLibrary ?? (s.characterLibraryOpen && s.cardLibraryKind === "characters");
            return {
              ...enterMainSurface(s, {
                characterDetailId: id,
                characterLibraryOpen: preserveCharacterLibrary ? s.characterLibraryOpen : false,
              }),
              characterDetailInitialTab: options?.initialTab ?? null,
              // In the same patch as the navigation, so a refused editor leave drops it too.
              mariRevealField: options?.revealField ? { entityId: id, path: options.revealField } : null,
              characterLibrarySelectedId: preserveCharacterLibrary ? id : s.characterLibrarySelectedId,
              ...getMobileDetailReturnState(s),
            };
          }),
        closeCharacterDetail: () => set((s) => leaveMainSurface(s, { characterDetailId: null })),
        setLorebookLinkClipboard: (links) => set({ lorebookLinkClipboard: links }),
        openLorebookDetail: (id, options) =>
          set((s) => ({
            ...enterMainSurface(s, { lorebookDetailId: id }),
            lorebookDetailInitialTab: options?.initialTab ?? null,
            lorebookDetailInitialEntryId: options?.entryId ?? null,
            lorebookDetailInitialField: options?.field ?? null,
            ...getMobileDetailReturnState(s),
          })),
        closeLorebookDetail: () => set((s) => leaveMainSurface(s, { lorebookDetailId: null })),
        consumeLorebookInitialEntry: () => set({ lorebookDetailInitialEntryId: null }),
        openPresetDetail: (id, options) =>
          set((s) => ({
            ...enterMainSurface(s, { presetDetailId: id }),
            presetDetailInitialTab: options?.initialTab ?? null,
            ...getMobileDetailReturnState(s),
          })),
        closePresetDetail: () =>
          set((s) => leaveMainSurface(s, { presetDetailId: null, presetDetailInitialTab: null })),
        openProfileDetail: (id) =>
          set((s) => ({
            ...enterMainSurface(s, { profileDetailId: id }),
            ...getMobileDetailReturnState(s),
          })),
        closeProfileDetail: () => set((s) => leaveMainSurface(s, { profileDetailId: null })),
        openConnectionDetail: (id) =>
          set((s) => ({
            ...enterMainSurface(s, { connectionDetailId: id }),
            ...getMobileDetailReturnState(s),
          })),
        closeConnectionDetail: () => set((s) => leaveMainSurface(s, { connectionDetailId: null })),
        openAgentDetail: (agentType) =>
          set((s) => ({
            ...enterMainSurface(s, { agentDetailId: agentType }),
            ...getMobileDetailReturnState(s),
          })),
        closeAgentDetail: () => set((s) => leaveMainSurface(s, { agentDetailId: null })),
        openToolDetail: (id) =>
          set((s) => ({
            ...enterMainSurface(s, { toolDetailId: id }),
            ...getMobileDetailReturnState(s),
          })),
        closeToolDetail: () => set((s) => leaveMainSurface(s, { toolDetailId: null })),
        openPersonaDetail: (id, options) =>
          set((s) => {
            const preservePersonaLibrary =
              options?.preservePersonaLibrary ?? (s.characterLibraryOpen && s.cardLibraryKind === "personas");
            return {
              ...enterMainSurface(s, {
                personaDetailId: id,
                characterLibraryOpen: preservePersonaLibrary ? s.characterLibraryOpen : false,
              }),
              personaDetailInitialTab: options?.initialTab ?? null,
              personaLibrarySelectedId: preservePersonaLibrary ? id : s.personaLibrarySelectedId,
              ...getMobileDetailReturnState(s),
            };
          }),
        closePersonaDetail: () => set((s) => leaveMainSurface(s, { personaDetailId: null })),
        routeCardEditorToLibrary: (id, library) =>
          set((s) => {
            const open = library === "persona" ? s.characterDetailId : s.personaDetailId;
            if (open !== id) return {};
            const libraryFollows = s.characterLibraryOpen;
            return library === "persona"
              ? {
                  characterDetailId: null,
                  characterDetailInitialTab: null,
                  personaDetailId: id,
                  personaDetailInitialTab: null,
                  ...(libraryFollows ? { cardLibraryKind: "personas" as const, personaLibrarySelectedId: id } : {}),
                }
              : {
                  personaDetailId: null,
                  personaDetailInitialTab: null,
                  characterDetailId: id,
                  characterDetailInitialTab: null,
                  ...(libraryFollows ? { cardLibraryKind: "characters" as const, characterLibrarySelectedId: id } : {}),
                };
          }),
        openRegexDetail: (id, options) =>
          set((s) => ({
            ...enterMainSurface(s, { regexDetailId: id }),
            regexDetailDefaultCharacterIds: options?.defaultCharacterIds ?? null,
            regexDetailDefaultPresetIds: options?.defaultPresetIds ?? null,
            regexDetailReturn: options?.returnTo ?? null,
            ...getMobileDetailReturnState(s),
          })),
        closeRegexDetail: () =>
          set((s) => {
            const own = {
              regexDetailId: null,
              regexDetailReturn: null,
              regexDetailDefaultCharacterIds: null,
              regexDetailDefaultPresetIds: null,
            };
            const ret = s.regexDetailReturn;
            if (!ret) return leaveMainSurface(s, own);
            // Return to the character/preset manager that opened the existing editor.
            const returnPatch = {
              ...own,
              ...("presetId" in ret
                ? { presetDetailId: ret.presetId, presetDetailInitialTab: "regex" }
                : { characterDetailId: ret.characterId, characterDetailInitialTab: ret.tab ?? null }),
              editorDirty: false,
            };
            // The return carries the tab a snapshot never has, so it wins over the pop.
            return s.mainSurfaceHistory.length > 0 ? { ...leaveMainSurface(s, own), ...returnPatch } : returnPatch;
          }),
        openSpatialMapDetail: (chatId) =>
          set((s) => ({
            ...enterMainSurface(s, { spatialMapDetailChatId: chatId }),
            ...getMobileDetailReturnState(s),
          })),
        openSpatialMapDraftReview: (review) =>
          set((s) => ({
            ...enterMainSurface(s, { pendingSpatialMapDraftReview: review, spatialMapDetailChatId: review.chatId }),
            ...getMobileDetailReturnState(s),
          })),
        clearPendingSpatialMapDraftReview: () => set({ pendingSpatialMapDraftReview: null }),
        closeSpatialMapDetail: () =>
          set((s) => leaveMainSurface(s, { spatialMapDetailChatId: null, pendingSpatialMapDraftReview: null })),
        openCharacterLibrary: (characterId) =>
          set((state) => ({
            ...enterMainSurface(state, { characterLibraryOpen: true, cardLibraryKind: "characters" }),
            characterLibraryInitialId: characterId ?? null,
            characterLibrarySelectedId: characterId ?? state.characterLibrarySelectedId,
            editorDirty: false,
            ...getMobileDetailReturnState(state),
          })),
        openPersonaLibrary: () =>
          set((state) => ({
            ...enterMainSurface(state, { characterLibraryOpen: true, cardLibraryKind: "personas" }),
            editorDirty: false,
            ...getMobileDetailReturnState(state),
          })),
        openLorebookLibrary: () =>
          set((state) => ({
            ...enterMainSurface(state, { characterLibraryOpen: true, cardLibraryKind: "lorebooks" }),
            editorDirty: false,
            ...getMobileDetailReturnState(state),
          })),
        closeCharacterLibrary: () =>
          set((s) => leaveMainSurface(s, { characterLibraryOpen: false, characterLibraryInitialId: null })),
        openAgentCatalog: (packageId) =>
          set((state) => ({
            ...enterMainSurface(state, { agentCatalogOpen: true }),
            agentCatalogInitialPackageId: packageId ?? null,
            editorDirty: false,
            ...getMobileDetailReturnState(state),
          })),
        replaceAgentDetailWithInstallPage: (packageId) =>
          set((s) =>
            s.agentDetailId
              ? {
                  ...CLOSED_MAIN_SURFACE,
                  agentCatalogOpen: true,
                  agentCatalogInitialPackageId: packageId,
                  editorDirty: false,
                }
              : {},
          ),
        closeAgentCatalog: () =>
          set((s) => leaveMainSurface(s, { agentCatalogOpen: false, agentCatalogInitialPackageId: null })),
        setAgentCatalogPage: (agentCatalogInitialPackageId) => set({ agentCatalogInitialPackageId }),
        // ponytail: the kind is not part of the surface history, so the two browsers replace each other like two
        // editors of one kind do, and Back to a browser shows the kind opened last. Upgrade path: key it like cardLibraryKind.
        openBotBrowser: () => {
          if (RUNS_ON_PHONE) return explainBrowserUnavailable("cards");
          set((s) => ({
            ...enterMainSurface(s, { botBrowserOpen: true }),
            botBrowserKind: "cards",
            ...getMobileDetailReturnState(s),
          }));
        },
        openBotBrowserCard: (botBrowserCardLookup) => {
          if (RUNS_ON_PHONE) return explainBrowserUnavailable("cards");
          set((s) => ({
            ...enterMainSurface(s, { botBrowserOpen: true }),
            botBrowserKind: "cards",
            botBrowserCardLookup,
            ...getMobileDetailReturnState(s),
          }));
        },
        // A lookup without a card id only switches the source (the browser opens a card only by its id).
        openBotBrowserSource: (source) => {
          if (RUNS_ON_PHONE) return explainBrowserUnavailable("cards");
          set((s) => ({
            ...enterMainSurface(s, { botBrowserOpen: true }),
            botBrowserKind: "cards",
            botBrowserCardLookup: { source, id: "", name: "" },
            ...getMobileDetailReturnState(s),
          }));
        },
        clearBotBrowserCardLookup: () => set({ botBrowserCardLookup: null }),
        openLorebookBrowser: () => {
          if (RUNS_ON_PHONE) return explainBrowserUnavailable("lorebooks");
          set((s) => ({
            ...enterMainSurface(s, { botBrowserOpen: true }),
            botBrowserKind: "lorebooks",
            ...getMobileDetailReturnState(s),
          }));
        },
        closeBotBrowser: () => set((s) => leaveMainSurface(s, { botBrowserOpen: false })),
        openGameAssetsBrowser: () =>
          set((s) => ({ ...enterMainSurface(s, { gameAssetsBrowserOpen: true }), ...getMobileDetailReturnState(s) })),
        closeGameAssetsBrowser: () => set((s) => leaveMainSurface(s, { gameAssetsBrowserOpen: false })),
        openNoodle: () =>
          set((s) => ({
            ...enterMainSurface(s, { noodleOpen: true }),
            editorDirty: false,
            ...getMobileDetailReturnState(s),
          })),
        closeNoodle: () => set((s) => leaveMainSurface(s, { noodleOpen: false })),
        setNoodleSelectedPersonaId: (id) => set({ noodleSelectedPersonaId: id }),
        setNoodleNavigation: (navigation) => set({ noodleNavigation: navigation }),

        hasAnyDetailOpen: () => mainSurfaceKey(get()) !== null,
        closeAllDetails: () =>
          set({
            ...CLOSED_MAIN_SURFACE,
            mainSurfaceHistory: [],
            editorDirty: false,
            detailReturnRightPanel: null,
            chatSettingsReturn: null,
          }),
        revealChat: () => get().closeAllDetails(),
        closeTopMainSurface: () => {
          const actions = get();
          const closeTop: Record<MainSurfaceKey, () => void> = {
            regexDetailId: actions.closeRegexDetail,
            personaDetailId: actions.closePersonaDetail,
            toolDetailId: actions.closeToolDetail,
            agentDetailId: actions.closeAgentDetail,
            connectionDetailId: actions.closeConnectionDetail,
            presetDetailId: actions.closePresetDetail,
            profileDetailId: actions.closeProfileDetail,
            characterDetailId: actions.closeCharacterDetail,
            characterLibraryOpen: actions.closeCharacterLibrary,
            agentCatalogOpen: actions.closeAgentCatalog,
            lorebookDetailId: actions.closeLorebookDetail,
            spatialMapDetailChatId: actions.closeSpatialMapDetail,
            botBrowserOpen: actions.closeBotBrowser,
            gameAssetsBrowserOpen: actions.closeGameAssetsBrowser,
            noodleOpen: actions.closeNoodle,
          };
          const kind = mainSurfaceKind(actions);
          if (kind) closeTop[kind]();
          else actions.closeAllDetails();
        },
        setEditorDirty: (dirty) => set({ editorDirty: dirty }),
        setConnectionSaving: (connectionSaving) => set({ connectionSaving }),
        requestChatModeShortcut: (mode) =>
          set((state) => ({
            ...CLOSED_MAIN_SURFACE,
            mainSurfaceHistory: [],
            sidebarOpen: true,
            rightPanelOpen: isMobileShellViewport() ? false : state.rightPanelOpen,
            editorDirty: false,
            detailReturnRightPanel: null,
            chatSettingsReturn: null,
            chatModeShortcutRequest: {
              mode,
              token: (state.chatModeShortcutRequest?.token ?? 0) + 1,
            },
          })),
        setOmnibarOpen: (open) => {
          // Mark the start of every real open (any trigger routes through
          // here) so the first-result-paint effect can measure against it.
          if (open && !get().omnibarOpen && get().debugMode) markOmnibarOpenStart();
          set(open ? { omnibarOpen: true } : { omnibarOpen: false, omnibarSettings: null, mariFieldDraft: null });
        },
        closeOmnibarKeepingDraft: () => {
          if (get().omnibarOpen) set({ omnibarOpen: false, omnibarSettings: null });
        },
        openOmnibarSettings: (controlId = null) => {
          // New layout: Search and Professor Mari settings are rows in Settings › General, so every way in
          // (the omnibar's gear, a search result, Mari's link) closes the omnibar and goes there instead.
          if (isOverhaulLook()) {
            set({ omnibarOpen: false, omnibarSettings: null, mariFieldDraft: null });
            void import("../lib/state-navigation").then(({ executeStateNavigation }) =>
              executeStateNavigation(
                controlId
                  ? { kind: "settings", tab: "general", controlId }
                  : { kind: "settings", tab: "general", sectionId: "omnibar" },
              ),
            );
            return;
          }
          if (!get().omnibarOpen && get().debugMode) markOmnibarOpenStart();
          set({ omnibarOpen: true, omnibarSettings: { controlId } });
        },
        closeOmnibarSettings: () => set({ omnibarSettings: null }),
        setMariPaneVisible: (visible) => set({ mariPaneVisible: visible }),
        setMariPageVisible: (visible) => set({ mariPageVisible: visible }),

        // Settings actions
        setFontSize: (size) => set({ fontSize: size }),
        setLanguage: (language) => set({ language }),
        setChatFontSize: (size) => set({ chatFontSize: size }),
        setChatPictureSize: (size) => set({ chatPictureSize: size }),
        setFontFamily: (family) => set({ fontFamily: family }),
        setChatWidgetPreset: (preset) =>
          set({
            chatWidgetPreset: normalizeChatWidgetPreset(preset),
            chatWidgetFont: "",
            chatWidgetShape: "preset",
            chatWidgetBorderColor: "",
            chatWidgetBackgroundColor: "",
            chatWidgetTextColor: "",
          }),
        setChatWidgetFont: (font) => set({ chatWidgetFont: normalizeChatWidgetFont(font) }),
        setChatWidgetShape: (shape) => set({ chatWidgetShape: normalizeChatWidgetShape(shape) }),
        setChatWidgetButtonSize: (size) => set({ chatWidgetButtonSize: normalizeChatWidgetButtonSize(size) }),
        setChatWidgetBorderColor: (color) => set({ chatWidgetBorderColor: normalizeChatWidgetColor(color) }),
        setChatWidgetBackgroundColor: (color) => set({ chatWidgetBackgroundColor: normalizeChatWidgetColor(color) }),
        setChatWidgetTextColor: (color) => set({ chatWidgetTextColor: normalizeChatWidgetColor(color) }),
        setChatWidgetApplyFont: (enabled) => set({ chatWidgetApplyFont: enabled }),
        setChatWidgetApplyShape: (enabled) => set({ chatWidgetApplyShape: enabled }),
        setChatWidgetApplyColors: (enabled) => set({ chatWidgetApplyColors: enabled }),
        setEnableStreaming: (v) => set({ enableStreaming: v }),
        setDebugMode: (v) => set({ debugMode: v }),
        setShowPaidAgentConnectionWarning: (v) => set({ showPaidAgentConnectionWarning: v }),
        setShowChatModelPickNotice: (v) => set({ showChatModelPickNotice: v }),
        setStreamingSpeed: (v) => set({ streamingSpeed: Math.max(1, Math.min(100, v)) }),
        setGameInstantTextReveal: (v) => set({ gameInstantTextReveal: v }),
        setGameMiddleMouseNav: (v) => set({ gameMiddleMouseNav: v }),
        setGameDialogueDisplayMode: (v) => set({ gameDialogueDisplayMode: v }),
        setGameNarrationCollapsed: (v) => set({ gameNarrationCollapsed: v }),
        setChatListBackgrounds: (v) => set({ chatListBackgrounds: v }),
        setChatListShowTime: (v) => set({ chatListShowTime: v }),
        setChatListShowMessages: (v) => set({ chatListShowMessages: v }),
        setGameTextSpeed: (v) => set({ gameTextSpeed: Math.max(1, Math.min(100, v)) }),
        setGameAutoPlayDelay: (v) => set({ gameAutoPlayDelay: Math.max(200, Math.min(10000, Math.round(v))) }),
        setQueueImageGenerationRequests: (v) => set({ queueImageGenerationRequests: v }),
        setReviewImagePromptsBeforeSend: (v) => set({ reviewImagePromptsBeforeSend: v }),
        setComposerPictureWritesPrompt: (v) => set({ composerPictureWritesPrompt: v }),
        setSaveGeneratedImagesAsWebp: (v) => set({ saveGeneratedImagesAsWebp: v }),
        setGeneratedImageWebpQuality: (v) =>
          set({ generatedImageWebpQuality: Number.isFinite(v) ? Math.max(1, Math.min(100, Math.round(v))) : 95 }),
        setAutoSaveGeneratedImagesToGalleries: (v) => set({ autoSaveGeneratedImagesToGalleries: v }),
        setImageBackgroundDimensions: (width, height) =>
          set({
            imageBackgroundWidth: clampImageDimension(width),
            imageBackgroundHeight: clampImageDimension(height),
          }),
        setImageIllustrationDimensions: (width, height) =>
          set({
            imageIllustrationWidth: clampImageDimension(width),
            imageIllustrationHeight: clampImageDimension(height),
          }),
        setImageGameDimensions: (width, height) =>
          set({
            imageGameWidth: clampImageDimension(width),
            imageGameHeight: clampImageDimension(height),
          }),
        setImagePortraitDimensions: (width, height) =>
          set({
            imagePortraitWidth: clampImageDimension(width),
            imagePortraitHeight: clampImageDimension(height),
          }),
        setImageCharacterSheetDimensions: (width, height) =>
          set({
            imageCharacterSheetWidth: clampImageDimension(width),
            imageCharacterSheetHeight: clampImageDimension(height),
          }),
        setImageSelfieDimensions: (width, height) =>
          set({
            imageSelfieWidth: clampImageDimension(width),
            imageSelfieHeight: clampImageDimension(height),
          }),
        setImageStyleProfiles: (settings) => set({ imageStyleProfiles: normalizeImageStyleProfileSettings(settings) }),

        setConversationMessageStyle: (v) => set({ conversationMessageStyle: normalizeConversationMessageStyle(v) }),
        setAlwaysDisplayConversationSwipeMenu: (v) => set({ alwaysDisplayConversationSwipeMenu: v }),
        setAlwaysDisplayRoleplaySwipeMenu: (v) => set({ alwaysDisplayRoleplaySwipeMenu: v }),
        setConfirmTouchRegenerate: (v) => set({ confirmTouchRegenerate: v }),
        setConversationAvatarShape: (v) => set({ conversationAvatarShape: normalizeConversationAvatarShape(v) }),
        setPhoneChatAvatars: (v) => set({ phoneChatAvatars: normalizePhoneChatAvatars(v) }),
        setConversationBubbleWidthPercent: (v) =>
          set({ conversationBubbleWidthPercent: normalizeConversationWidthPercent(v) }),
        setConversationMessageBoxWidthPercent: (v) =>
          set({ conversationMessageBoxWidthPercent: normalizeConversationWidthPercent(v) }),
        setShowTimestamps: (v) => set({ showTimestamps: v }),
        setShowModelName: (v) => set({ showModelName: v }),
        setShowTokenUsage: (v) => set({ showTokenUsage: v }),
        setShowContextUsage: (v) => set({ showContextUsage: v }),
        setShowMessageNumbers: (v) => set({ showMessageNumbers: v }),
        setShowHistoryTrimNotice: (v) => set({ showHistoryTrimNotice: v }),
        setShowCharactersInPersonaPickers: (v) => set({ showCharactersInPersonaPickers: v }),
        setGuideGenerations: (v) => set({ guideGenerations: v }),
        setKeepGuidanceAfterRegenerate: (v) => set({ keepGuidanceAfterRegenerate: v }),
        setShowQuickRepliesMenu: (v) => set({ showQuickRepliesMenu: v }),
        setShowQuickReplyPostOnly: (v) => set({ showQuickReplyPostOnly: v }),
        setShowQuickReplyGuide: (v) => set({ showQuickReplyGuide: v }),
        setShowQuickReplyImpersonate: (v) => set({ showQuickReplyImpersonate: v }),
        addCustomQuickReply: (label, content) =>
          set((state) => ({
            customQuickReplies: [
              ...state.customQuickReplies,
              { id: generateClientId(), label: label.trim(), content, icon: "✨" },
            ],
          })),
        updateCustomQuickReply: (id, patch) =>
          set((state) => ({
            customQuickReplies: state.customQuickReplies.map((entry) =>
              entry.id === id
                ? {
                    ...entry,
                    ...(patch.label !== undefined ? { label: patch.label } : {}),
                    ...(patch.content !== undefined ? { content: patch.content } : {}),
                    ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
                  }
                : entry,
            ),
          })),
        removeCustomQuickReply: (id) =>
          set((state) => ({ customQuickReplies: state.customQuickReplies.filter((entry) => entry.id !== id) })),
        setChatSettingsSectionExpanded: (id, open) =>
          set((state) => ({
            chatSettingsExpandedSections: { ...state.chatSettingsExpandedSections, [id]: open },
          })),
        setUltrawidePanelHidden: (pageKey, hidden) =>
          set((state) => {
            const current = isUltrawideHiddenMap(state.ultrawideHiddenPanels) ? state.ultrawideHiddenPanels : {};
            if (!!current[pageKey] === hidden) return {};
            const next = { ...current };
            if (hidden) next[pageKey] = true;
            else delete next[pageKey];
            return { ultrawideHiddenPanels: next };
          }),
        setConfirmBeforeDelete: (v) => set({ confirmBeforeDelete: v, confirmBeforeDeleteChosen: true }),
        setIncludeReasoningInExports: (v) => set({ includeReasoningInExports: v }),
        setIncludePrivateNotesInExports: (v) => set({ includePrivateNotesInExports: v }),
        setMessagesPerPage: (n) => set({ messagesPerPage: n }),
        setBoldDialogue: (v) => set({ boldDialogue: v }),
        setDisableInlineNameGradients: (v) => set({ disableInlineNameGradients: v }),
        setQuoteFormat: (v) => set({ quoteFormat: normalizeQuoteFormat(v) }),
        setConvertLatexSymbols: (v) => set({ convertLatexSymbols: v }),
        setLoadRemoteMessageImages: (v) => set({ loadRemoteMessageImages: v }),
        approveRemoteImageUrl: (href) =>
          set((state) => ({ approvedRemoteImageUrls: addApprovedRemoteImageUrl(state.approvedRemoteImageUrls, href) })),
        setTrimIncompleteModelOutput: (v) => set({ trimIncompleteModelOutput: v }),
        setShowHomeBrowserAddressBar: (visible) => set({ showHomeBrowserAddressBar: visible }),
        setContinueAddsNewline: (v) => set({ continueAddsNewline: v }),
        setSpeechToTextEnabled: (v) => set({ speechToTextEnabled: v }),
        setTTSLineVolume: (v) => set({ ttsLineVolume: Math.max(0, Math.min(100, Math.round(v))) }),
        setChibiProfessorMariEnabled: (v) => set({ chibiProfessorMariEnabled: v }),
        setProfessorMariSuggestionsEnabled: (v) => set({ professorMariSuggestionsEnabled: v }),
        setProfessorMariSuggestionsCollapsed: (v) => set({ professorMariSuggestionsCollapsed: v }),
        setOmnibarSuggestionsEnabled: (v) => set({ omnibarSuggestionsEnabled: v }),
        setAchievementsEnabled: (v) => set({ achievementsEnabled: v }),
        // Switching seasonal themes back on also undoes a "Turn it off" from this year's greeting.
        setSeasonalThemesDisabled: (v) =>
          set(v ? { seasonalThemesDisabled: true } : { seasonalThemesDisabled: false, seasonalThemeOffYears: {} }),
        // A preview page records its greeting and "Turn it off" in its own unsaved preview only.
        markSeasonalGreetingShown: (id, year) =>
          set(({ seasonalPreview: preview, seasonalGreetingYears }) =>
            preview
              ? { seasonalPreview: { ...preview, greeted: withSeasonalYear(preview.greeted, id, year) } }
              : { seasonalGreetingYears: withSeasonalYear(seasonalGreetingYears, id, year) },
          ),
        turnOffSeasonalTheme: (id, year) =>
          set(({ seasonalPreview: preview, seasonalThemeOffYears }) =>
            preview
              ? { seasonalPreview: { ...preview, turnedOff: withSeasonalYear(preview.turnedOff, id, year) } }
              : { seasonalThemeOffYears: withSeasonalYear(seasonalThemeOffYears, id, year) },
          ),
        setMusicPlayerEnabled: (v) => set({ musicPlayerEnabled: v }),
        setMusicPlayerSource: (v) =>
          set({
            musicPlayerEnabled: true,
            musicPlayerSource: v,
          }),
        setYoutubePlayerVolume: (v) => set({ youtubePlayerVolume: Math.max(0, Math.min(100, Math.round(v))) }),
        setLocalMusicPlayerVolume: (v) => set({ localMusicPlayerVolume: Math.max(0, Math.min(100, Math.round(v))) }),
        setPackageMusicPlayerVolume: (v) =>
          set({ packageMusicPlayerVolume: Math.max(0, Math.min(100, Math.round(v))) }),
        setConversationCallVoiceVolume: (v) =>
          set({ conversationCallVoiceVolume: Math.max(0, Math.min(100, Math.round(v))) }),
        setConversationCallVoiceMuted: (v) => set({ conversationCallVoiceMuted: v }),
        setSpotifyMobileWidgetCollapsed: (v) => set({ spotifyMobileWidgetCollapsed: v }),
        setSpotifyMobileWidgetPosition: (position) =>
          set({
            spotifyMobileWidgetPosition: {
              x: Number.isFinite(position.x)
                ? Math.max(8, Math.round(position.x))
                : DEFAULT_MOBILE_MUSIC_WIDGET_POSITION.x,
              y: Number.isFinite(position.y)
                ? Math.max(8, Math.round(position.y))
                : DEFAULT_MOBILE_MUSIC_WIDGET_POSITION.y,
            },
          }),
        setIntuitiveSwipeNavigation: (v) => set({ intuitiveSwipeNavigation: v }),
        setIntuitiveSwipeRerollLatest: (v) => set({ intuitiveSwipeRerollLatest: v }),
        setSwipeGestures: (v) => set({ swipeGestures: v }),
        setFeatureTipsEnabled: (v) => set({ featureTipsEnabled: v }),
        setEditLastMessageOnArrowUp: (v) => set({ editLastMessageOnArrowUp: v }),
        setEditMessageOnDoubleClick: (v) => set({ editMessageOnDoubleClick: v }),
        setContextMenusEnabled: (v) => set({ contextMenusEnabled: v }),
        setContextMenuSurfaceEnabled: (surface, enabled) =>
          set((state) => ({
            contextMenuSurfaces: { ...state.contextMenuSurfaces, [surface]: enabled },
          })),
        setSummaryPopoverSettings: (settings) =>
          set((state) => ({
            summaryPopoverSettings: normalizeSummaryPopoverSettings({
              ...state.summaryPopoverSettings,
              ...settings,
            }),
          })),
        setScenePromptPreferences: (preferences) =>
          set({ scenePromptPreferences: normalizeScenePromptPreferences(preferences) }),
        setSceneOriginFocus: (origin) => set({ sceneOriginFocus: origin }),
        setChatFontColor: (v) => set({ chatFontColor: v }),
        setDefaultDialogueColor: (v) => set({ defaultDialogueColor: v }),
        setChatChromeTextColor: (v) => set({ chatChromeTextColor: trimmedStringOrEmpty(v) }),
        setChatFontColorLight: (v) => set({ chatFontColorLight: v }),
        setDefaultDialogueColorLight: (v) => set({ defaultDialogueColorLight: v }),
        setChatChromeTextColorLight: (v) => set({ chatChromeTextColorLight: trimmedStringOrEmpty(v) }),
        setHideMessageNameRule: (v) => set({ hideMessageNameRule: v }),
        setAllowThemeHtml: (v) => set({ allowThemeHtml: v }),
        setChatFontOpacity: (v) => set({ chatFontOpacity: Math.max(0, Math.min(100, v)) }),
        setRoleplayReducedPaintEffects: (v) => set({ roleplayReducedPaintEffects: v }),
        setShowRoleplayThinkingInMessages: (v) =>
          set({
            showRoleplayThinkingInMessages: v,
            ...(!v ? { keepRoleplayThinkingExpanded: false } : {}),
          }),
        setKeepRoleplayThinkingExpanded: (v) =>
          set((state) => ({ keepRoleplayThinkingExpanded: state.showRoleplayThinkingInMessages && v })),
        setGameTextEffectsEnabled: (v) => set({ gameTextEffectsEnabled: v }),
        setRoleplayAvatarStyle: (v) => set({ roleplayAvatarStyle: v }),
        setChatAvatarStyleOverride: (v) => set({ chatAvatarStyleOverride: v }),
        setRoleplayAvatarScale: (v) =>
          set({ roleplayAvatarScale: Math.max(ROLEPLAY_AVATAR_SCALE_MIN, Math.min(ROLEPLAY_AVATAR_SCALE_MAX, v)) }),
        setRoleplayAvatarsScrollable: (v) => set({ roleplayAvatarsScrollable: v }),
        setRoleplayStretchMessages: (v) => set({ roleplayStretchMessages: v }),
        setRoleplayNarratorAvatarCycling: (v) => set({ roleplayNarratorAvatarCycling: v }),
        setRoleplayNarratorAvatarBorders: (v) => set({ roleplayNarratorAvatarBorders: v }),
        setRoleplaySpriteScale: (v) =>
          set({ roleplaySpriteScale: Math.max(ROLEPLAY_SPRITE_SCALE_MIN, Math.min(ROLEPLAY_SPRITE_SCALE_MAX, v)) }),
        setGameAvatarScale: (v) => set({ gameAvatarScale: Math.max(0.75, Math.min(1.75, v)) }),
        setRoleplayDisplayStyle: (v) => set({ roleplayDisplayStyle: v }),
        setRoleplayChatPosition: (v) => set({ roleplayChatPosition: normalizeRoleplayChatPosition(v) }),
        setRoleplayChatWidthPercent: (v) => set({ roleplayChatWidthPercent: normalizeRoleplayChatWidthPercent(v) }),
        setRoleplayVnAutoPlay: (v) => set({ roleplayVnAutoPlay: v }),
        setRoleplayVnAutoPlayDelay: (v) =>
          set({ roleplayVnAutoPlayDelay: Math.max(200, Math.min(10000, Math.round(v))) }),
        setRoleplayVnPortraitScale: (v) =>
          set({ roleplayVnPortraitScale: Number.isFinite(v) ? Math.max(0.75, Math.min(1.75, v)) : 1 }),
        setRoleplayVnSpriteScale: (v) =>
          set({ roleplayVnSpriteScale: Number.isFinite(v) ? Math.max(0.75, Math.min(2.75, v)) : 1.35 }),
        setGameFullBodySpriteScale: (v) => set({ gameFullBodySpriteScale: Math.max(0.75, Math.min(2.75, v)) }),
        setTextStrokeWidth: (v) => set({ textStrokeWidth: Math.max(0, Math.min(5, v)) }),
        setTextStrokeColor: (v) => set({ textStrokeColor: v }),
        setTextStrokeColorLight: (v) => set({ textStrokeColorLight: v }),
        setCenterCompact: (v) => set({ centerCompact: v }),
        setVisualTheme: (v) => set({ visualTheme: v }),
        setConvoGradientField: (scheme, field, value) =>
          set((s) => ({
            convoGradient: {
              ...s.convoGradient,
              [scheme]: { ...s.convoGradient[scheme], [field]: value },
            },
          })),
        // Swipe-menu choices intentionally survive appearance resets; only their toggles change them.
        resetAppearanceSettings: () => {
          // Dialog sizes live in their own store (#10904).
          useModalSizesStore.getState().clearModalSizes();
          set({
            sidebarSide: "right" as SidebarSide,
            sidebarWidth: SHARED_SIDEBAR_WIDTH_DEFAULT,
            rightPanelWidth: SHARED_SIDEBAR_WIDTH_DEFAULT,
            trackerPanelEnabled: true,
            trackerPanelOpen: false,
            trackerPanelOpenByChatId: {},
            trackerPanelSide: "right" as TrackerPanelSide,
            trackerPanelHideHudWidgets: false,
            trackerPanelUseExpressionSprites: false,
            trackerPanelThoughtBubbleDisplay: "inline" as TrackerThoughtBubbleDisplay,
            trackerStatDisplayMode: "bars" as TrackerStatDisplayMode,
            trackerPanelDockedThoughtsAlwaysVisible: false,
            trackerPanelSizeProfile: "standard" as TrackerPanelSizeProfile,
            trackerPanelBackgroundColor: TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
            trackerTemperatureUnit: "celsius" as TrackerTemperatureUnit,
            trackerPanelCollapsedSections: {},
            trackerPanelSectionOrder: [...TRACKER_DATA_PANEL_SECTIONS],
            theme: "dark" as const,
            themeAuto: "off" as ThemeAutoMode,
            themeDayStart: "07:00",
            themeNightStart: "19:00",
            appBackgroundColor: "",
            appAccentColor: "",
            appBackgroundColorLight: "",
            appAccentColorLight: "",
            themeOwnLook: null,
            chatArtBehindPanels: false,
            a11yLineHeight: 1,
            a11yLetterSpacing: 0,
            a11yStrongFocus: false,
            a11yContrast: "system" as const,
            a11yColorBlindSafe: false,
            a11yBackdropStrength: 100,
            appAccentPulseMode: getDefaultAppAccentPulseMode(),
            appAccentRgbMode: false,
            tintMenus: false,
            customCursorEnabled: true,
            ...reducedEffectsByHand(get(), false),
            a11yReduceMotion: false,
            diceRollsAsText: false,
            uiStyleOverrides: {},
            uiStylePreview: null,
            uiStyleSelectedTarget: null,
            uiStylePickMode: false,
            mariPanelSortMode: "az",
            mariEditViewMode: "easy",
            mariWindowHeightRem: MARI_WINDOW_HEIGHT_DEFAULT_REM,
            mariWindowWidthRem: MARI_WINDOW_WIDTH_DEFAULT_REM,
            omnibarWindowWidthRem: OMNIBAR_WINDOW_WIDTH_DEFAULT_REM,
            omnibarWindowHeightRem: null,
            mariAppearancePackId: "basic",
            mariSeasonChoices: {},
            chatBackground: null,
            defaultRoleplayBackground: DEFAULT_ROLEPLAY_BACKGROUND_URL,
            chatBackgroundBlur: 0,
            chatBackgroundOverlays: "full" as ChatBackgroundOverlays,
            conversationBackgroundImageOpacity: DEFAULT_CONVERSATION_BACKGROUND_IMAGE_OPACITY,
            fontSize: 17 as FontSize,
            chatFontSize: 16,
            chatPictureSize: "l" as NamedPictureSize,
            fontFamily: "",
            chatWidgetPreset: "default" as ChatWidgetPreset,
            chatWidgetFont: "",
            chatWidgetShape: "preset" as ChatWidgetShape,
            chatWidgetButtonSize: null,
            chatWidgetBorderColor: "",
            chatWidgetBackgroundColor: "",
            chatWidgetTextColor: "",
            chatWidgetApplyFont: false,
            chatWidgetApplyShape: false,
            chatWidgetApplyColors: false,
            conversationMessageStyle: "classic" as ConversationMessageStyle,
            conversationAvatarShape: "circle" as ConversationAvatarShape,
            phoneChatAvatars: "mini" as PhoneChatAvatars,
            conversationBubbleWidthPercent: null,
            conversationMessageBoxWidthPercent: null,
            chatFontColor: "",
            defaultDialogueColor: "",
            chatChromeTextColor: "",
            chatFontColorLight: "",
            defaultDialogueColorLight: "",
            chatChromeTextColorLight: "",
            hideMessageNameRule: false,
            allowThemeHtml: false,
            chatFontOpacity: 90,
            roleplayReducedPaintEffects: false,
            showRoleplayThinkingInMessages: false,
            keepRoleplayThinkingExpanded: false,
            gameTextEffectsEnabled: true,
            roleplayAvatarStyle: "circles" as RoleplayAvatarStyle,
            roleplayAvatarScale: 1,
            roleplayAvatarsScrollable: false,
            roleplayStretchMessages: false,
            roleplayNarratorAvatarCycling: true,
            roleplayNarratorAvatarBorders: false,
            roleplaySpriteScale: 1,
            roleplayDisplayStyle: "classic",
            roleplayChatPosition: "center",
            roleplayChatWidthPercent: null,
            roleplayVnAutoPlay: false,
            roleplayVnAutoPlayDelay: 3000,
            roleplayVnPortraitScale: 1,
            roleplayVnSpriteScale: 1.35,
            gameDialogueDisplayMode: "classic" as GameDialogueDisplayMode,
            gameNarrationCollapsed: false,
            chatListBackgrounds: "hover" as ChatListBackgroundMode,
            chatListShowTime: true,
            chatListShowMessages: true,
            gameAvatarScale: 1,
            gameFullBodySpriteScale: 1.35,
            textStrokeWidth: 0.5,
            textStrokeColor: "#000000",
            textStrokeColorLight: "",
            visualTheme: "default" as VisualTheme,
            convoGradient: DEFAULT_CONVO_GRADIENT,
            weatherEffects: true,
            // Both, as the switch does: a holiday turned off in its greeting also reads as off.
            seasonalThemesDisabled: false,
            seasonalThemeOffYears: {},
            boldDialogue: true,
            disableInlineNameGradients: false,
            quoteFormat: "straight" as QuoteFormat,
            convertLatexSymbols: true,
            gameInstantTextReveal: false,
            gameTextSpeed: 50,
            gameAutoPlayDelay: 3000,
          });
        },
        setConvoNotificationSound: (v) => set({ convoNotificationSound: v }),
        setRpNotificationSound: (v) => set({ rpNotificationSound: v }),
        setGameNotificationSound: (v) => set({ gameNotificationSound: v }),
        setNotificationSoundsOnlyWhenUnfocused: (v) => set({ notificationSoundsOnlyWhenUnfocused: v }),
        setToastPosition: (v) => set({ toastPosition: v === "top" ? "top" : "bottom" }),
        setShowIllustratorReasonToasts: (enabled) => set({ showIllustratorReasonToasts: enabled }),
        setChatWizardDefaults: (mode, defaults) =>
          set((state) => {
            const next = { ...state.chatWizardDefaults };
            if (defaults) next[mode] = defaults;
            else delete next[mode];
            return { chatWizardDefaults: next };
          }),
        setConversationBrowserNotifications: (v) => set({ conversationBrowserNotifications: v }),
        setConversationMobileNotifications: (v) => set({ conversationMobileNotifications: v }),
        setGenerationBrowserNotifications: (v) => set({ generationBrowserNotifications: v }),
        setGenerationMobileNotifications: (v) => set({ generationMobileNotifications: v }),
        setNotificationsWhenFocused: (v) => set({ notificationsWhenFocused: v }),
        setCustomConversationPrompt: (v) => set({ customConversationPrompt: v }),
        setScheduleGenerationPreferences: (v) => set({ scheduleGenerationPreferences: v }),
        setConversationTimeZone: (v) => set({ conversationTimeZone: normalizeConversationTimeZone(v) }),
        rememberGameSetupOptions: (options, text) =>
          set((state) => {
            const learned = state.learnedGameSetupOptions ?? DEFAULT_GAME_SETUP_LEARNED_OPTIONS;
            const remembered = state.rememberedGameSetupText ?? DEFAULT_GAME_SETUP_REMEMBERED_TEXT;
            return {
              learnedGameSetupOptions: {
                genres: mergeLearnedGameSetupOptions(learned.genres, options.genres ?? []),
                tones: mergeLearnedGameSetupOptions(learned.tones, options.tones ?? []),
                settings: mergeLearnedGameSetupOptions(learned.settings, options.settings ?? []),
                goals: mergeLearnedGameSetupOptions(learned.goals, options.goals ?? []),
                preferences: mergeLearnedGameSetupOptions(learned.preferences, options.preferences ?? []),
              },
              rememberedGameSetupText: {
                playerGoals:
                  text?.playerGoals !== undefined
                    ? normalizeRememberedGameSetupText(text.playerGoals)
                    : remembered.playerGoals,
                preferences:
                  text?.preferences !== undefined
                    ? normalizeRememberedGameSetupText(text.preferences)
                    : remembered.preferences,
              },
            };
          }),
        forgetGameSetupOption: (group, value) =>
          set((state) => {
            const learned = state.learnedGameSetupOptions ?? DEFAULT_GAME_SETUP_LEARNED_OPTIONS;
            const targetKey = normalizeLearnedGameSetupOption(value).toLowerCase();
            if (!targetKey) return state;
            const next = learned[group].filter(
              (entry) => normalizeLearnedGameSetupOption(entry).toLowerCase() !== targetKey,
            );
            if (next.length === learned[group].length) return state;
            return {
              learnedGameSetupOptions: { ...learned, [group]: next },
            };
          }),
        setEnterToSendRP: (v) => set({ enterToSendRP: v }),
        setEnterToSendConvo: (v) => set({ enterToSendConvo: v }),
        setEnterToSendGame: (v) => set({ enterToSendGame: v }),
        setEnterToSendProfessorMari: (v) => set({ enterToSendProfessorMari: v }),
        setWeatherEffects: (v) => set({ weatherEffects: v }),
        setImpersonatePromptTemplate: (v) => set({ impersonatePromptTemplate: v }),
        selectImpersonatePromptTemplate: (template) =>
          set({
            activeImpersonatePromptTemplateId: template?.id ?? null,
            impersonatePromptTemplate: template?.prompt ?? "",
          }),
        clearActiveImpersonatePromptTemplate: () => set({ activeImpersonatePromptTemplateId: null }),
        setImpersonateCyoaChoices: (v) => set({ impersonateCyoaChoices: v }),
        setAddCyoaChoicesToMessage: (v) => set({ addCyoaChoicesToMessage: v }),
        setImpersonatePresetId: (id) => set({ impersonatePresetId: id }),
        setImpersonateBlockAgents: (v) => set({ impersonateBlockAgents: v }),
        setImpersonatePublicFaces: (v) => set({ impersonatePublicFaces: v }),
        setImpersonateResult: (v) => set({ impersonateResult: v === "draft" ? "draft" : "post" }),
        setHasMigratedCustomThemesToServer: (v) => set({ hasMigratedCustomThemesToServer: v }),
        clearLegacyCustomThemes: () => set({ customThemes: [], activeCustomTheme: null }),
        // A tour that has ended means the first start is over, also when its language screen never came.
        setHasCompletedOnboarding: (v) =>
          set({ hasCompletedOnboarding: v, ...(v && { firstStartLanguage: "done" as const }) }),
        finishFirstStartLanguage: () => set({ firstStartLanguage: "done" }),
        markWalkthroughDeviceSeen: (device) => {
          markDeviceWalkthroughSeen(device);
          set((state) => {
            const seen = state.walkthroughDevicesSeen ?? [];
            return seen.includes(device) ? state : { walkthroughDevicesSeen: [...seen, device] };
          });
        },
        resetWalkthroughDevice: (device) => {
          resetDeviceWalkthrough(device);
          set((state) => ({
            walkthroughDevicesSeen: (state.walkthroughDevicesSeen ?? []).filter((d) => d !== device),
          }));
        },
        markChatHelpSeen: (mode) =>
          set((state) => {
            // Also per device kind, so the same mode's help still opens once on a phone or tablet.
            markModeWalkthroughSeen(mode);
            const seenModes = state.chatHelpSeenModes ?? [];
            return seenModes.includes(mode) ? state : { chatHelpSeenModes: [...seenModes, mode] };
          }),
        setChatHelpButtonHidden: (v) =>
          set((state) => {
            if (v) markAllModeWalkthroughsSeen();
            return {
              chatHelpButtonHidden: v,
              chatHelpSeenModes: v ? ["conversation", "roleplay", "game"] : state.chatHelpSeenModes,
            };
          }),
        dismissLinkApiBanner: () => set({ linkApiBannerDismissed: true }),
        dismissConnectionsUpgradeNote: () => set({ connectionsUpgradeNoteDismissed: true }),
        toggleConnectionCollapsed: (id) =>
          set((state) => ({
            connectionsCollapsed: state.connectionsCollapsed.includes(id)
              ? state.connectionsCollapsed.filter((other) => other !== id)
              : [...state.connectionsCollapsed, id],
          })),
        setComposerMenuPins: (mode, pins) =>
          set((state) => ({
            composerMenuPins: normalizeComposerMenuPins({ ...state.composerMenuPins, [mode]: pins }),
          })),
        setShowCostBadges: (v) => set({ showCostBadges: v }),
        setConnectionsGroupBy: (v) => set({ connectionsGroupBy: v }),
        setConnectionPanelSort: (sort) =>
          set({ connectionPanelSort: sort === "custom" ? sort : normalizeBasicPanelSort(sort) }),
        dismissChatSettingsMoveTip: () => set({ chatSettingsMoveTipDismissed: true }),
        dismissChatWindowIntro: () => set({ chatWindowIntroDismissed: true }),
        toggleEchoChamber: () => set((s) => ({ echoChamberOpen: !s.echoChamberOpen })),
        setEchoChamberSide: (side) => set({ echoChamberSide: side }),
        setEchoChamberSideForChat: (chatId, side) => {
          const normalizedChatId = chatId.trim();
          if (!normalizedChatId) return;
          set((state) => ({
            echoChamberSide: side,
            echoChamberSideByChatId: {
              ...state.echoChamberSideByChatId,
              [normalizedChatId]: side,
            },
          }));
        },
        setEchoChamberSizeForChat: (chatId, size) => {
          const normalizedChatId = chatId.trim();
          const normalizedSize = normalizeEchoChamberSize(size);
          if (!normalizedChatId || !normalizedSize) return;
          set((state) => ({
            echoChamberSizeByChatId: {
              ...state.echoChamberSizeByChatId,
              [normalizedChatId]: normalizedSize,
            },
          }));
        },
        setUserStatus: (status) => set({ userStatus: status }),
        setUserStatusManual: (status) => set({ userStatusManual: status, userStatus: status }),
        setUserActivity: (activity) => set({ userActivity: activity.slice(0, USER_ACTIVITY_MAX_LENGTH) }),
        rememberUserActivity: (activity) =>
          set((state) => {
            const normalized = normalizeUserActivity(activity);
            if (!normalized) return { recentUserActivities: state.recentUserActivities };
            return {
              recentUserActivities: [
                normalized,
                ...state.recentUserActivities.filter((item) => item.toLowerCase() !== normalized.toLowerCase()),
              ].slice(0, RECENT_USER_ACTIVITY_LIMIT),
            };
          }),
        forgetUserActivity: (activity) =>
          set((state) => ({
            recentUserActivities: state.recentUserActivities.filter(
              (item) => item.toLowerCase() !== activity.toLowerCase(),
            ),
          })),
      };
    },
    {
      name: UI_PERSISTENCE.name,
      // v99 -> v100: separate character-sheet dimensions from backgrounds.
      version: UI_PERSISTENCE.version,
      // Debounce localStorage writes to avoid sync I/O on every state change
      storage: createJSONStorage(() => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        let pendingName: string | null = null;
        let pendingValue: string | null = null;

        const flush = () => {
          if (pendingName !== null && pendingValue !== null) {
            localStorage.setItem(pendingName, pendingValue);
            try {
              localStorage.setItem(UI_PERSISTENCE_HOST_COPY, pendingValue);
            } catch {
              // A full quota must not undo the real save, and a stale copy must never be loaded over it.
              localStorage.removeItem(UI_PERSISTENCE_HOST_COPY);
            }
            pendingName = null;
            pendingValue = null;
          }
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
        };

        // Flush pending writes before the tab closes
        if (typeof window !== "undefined") {
          window.addEventListener("beforeunload", flush);
          window.addEventListener("pagehide", flush);
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") flush();
          });
        }

        return {
          getItem: (name: string) => {
            const stored = localStorage.getItem(name);
            const value = readUIPersistence(stored, localStorage.getItem(UI_PERSISTENCE_HOST_COPY));
            if (value !== stored && value !== null) {
              try {
                // Put the Engine's own save back, so the older blob's leftovers leave the key as well.
                localStorage.setItem(name, value);
              } catch {
                // Loading the copy is what matters; a failed write here must not fail hydration.
              }
            }
            return value;
          },
          setItem: (name: string, value: string) => {
            const previousValue = pendingValue ?? localStorage.getItem(name);
            pendingName = name;
            pendingValue = value;
            if (shouldFlushUiStorageImmediately(previousValue, value)) {
              flush();
              return;
            }
            if (timer) clearTimeout(timer);
            timer = setTimeout(flush, 1000);
          },
          removeItem: (name: string) => {
            localStorage.removeItem(name);
            localStorage.removeItem(UI_PERSISTENCE_HOST_COPY);
          },
        };
      }),
      migrate: (persisted: any, version: number) => {
        if (
          version <= 105 &&
          persisted.sidebarWidth === PREVIOUS_SHARED_SIDEBAR_WIDTH_DEFAULT &&
          (persisted.rightPanelWidth ?? PREVIOUS_SHARED_SIDEBAR_WIDTH_DEFAULT) === PREVIOUS_SHARED_SIDEBAR_WIDTH_DEFAULT
        ) {
          persisted.sidebarWidth = SHARED_SIDEBAR_WIDTH_DEFAULT;
          persisted.rightPanelWidth = SHARED_SIDEBAR_WIDTH_DEFAULT;
        }
        if (version <= 99) {
          persisted.imageCharacterSheetWidth ??= persisted.imageBackgroundWidth ?? 1280;
          persisted.imageCharacterSheetHeight ??= persisted.imageBackgroundHeight ?? 720;
        }
        if (version <= 98 && (persisted.imageNoodleWidth !== undefined || persisted.imageNoodleHeight !== undefined)) {
          try {
            localStorage.setItem(
              "marinara:noodle:legacy-image-size",
              JSON.stringify({
                width: persisted.imageNoodleWidth,
                height: persisted.imageNoodleHeight,
              }),
            );
          } catch {
            // Package settings use their defaults if browser storage is unavailable.
          }
        }
        if (version <= 97 && persisted.showHomeBrowserAddressBar === undefined) {
          persisted.showHomeBrowserAddressBar = true;
        }
        if (version <= 96 && persisted.showCharactersInPersonaPickers === undefined) {
          persisted.showCharactersInPersonaPickers = false;
        }
        if (version <= 95 && !Array.isArray(persisted.chatHelpSeenModes)) {
          persisted.chatHelpSeenModes = persisted.gameTutorialDisabled === true ? ["game"] : [];
        }
        delete persisted.gameTutorialDisabled;
        if (version <= 91 && persisted.rightPanel === "bot-browser") {
          persisted.rightPanel = "characters";
          persisted.rightPanelOpen = false;
        }
        if (version === 0 && persisted.fontSize === 14) {
          persisted.fontSize = 17;
        }
        // v1 → v2: replace streamingFps (30|60) with streamingSpeed (1–100)
        if (version <= 1) {
          delete persisted.streamingFps;
          if (persisted.streamingSpeed === undefined) {
            persisted.streamingSpeed = 50;
          }
        }
        // v2 → v3: split enterToSend into per-mode toggles
        if (version <= 2) {
          const old = persisted.enterToSend;
          delete persisted.enterToSend;
          // Keep conversation default true; respect old value for RP
          if (persisted.enterToSendRP === undefined) {
            persisted.enterToSendRP = old === true ? true : false;
          }
          if (persisted.enterToSendConvo === undefined) {
            persisted.enterToSendConvo = true;
          }
        }
        // v3 → v4: add conversation notification sound default
        if (version <= 3) {
          if (persisted.convoNotificationSound === undefined) {
            persisted.convoNotificationSound = true;
          }
        }
        // v4 → v5: add RP notification sound default
        if (version <= 4) {
          if (persisted.rpNotificationSound === undefined) {
            persisted.rpNotificationSound = true;
          }
        }
        // v5 → v6: add text appearance settings
        if (version <= 5) {
          if (persisted.chatFontColor === undefined) persisted.chatFontColor = "";
          if (persisted.chatFontOpacity === undefined) persisted.chatFontOpacity = 90;
          if (persisted.textStrokeWidth === undefined) persisted.textStrokeWidth = 0.5;
          if (persisted.textStrokeColor === undefined) persisted.textStrokeColor = "#000000";
        }
        // v6 → v7: add legacy theme migration completion flag
        if (version <= 6) {
          if (persisted.hasMigratedCustomThemesToServer === undefined) {
            persisted.hasMigratedCustomThemesToServer = false;
          }
        }
        // v7 → v8: persist right panel width
        if (version <= 7) {
          // The old defaults then; the v106 step above has already run, so they go straight to today's default.
          if (persisted.rightPanelWidth === undefined) {
            persisted.rightPanelWidth = SHARED_SIDEBAR_WIDTH_DEFAULT;
          }
          if (persisted.sidebarWidth === 280) {
            persisted.sidebarWidth = SHARED_SIDEBAR_WIDTH_DEFAULT;
          }
        }
        // v8 → v9: add roleplay avatar layout setting
        if (version <= 8) {
          if (persisted.roleplayAvatarStyle === undefined) {
            persisted.roleplayAvatarStyle = "circles";
          }
        }
        // v9 → v10: add Game mode avatar/sprite scale.
        if (version <= 9) {
          if (persisted.gameAvatarScale === undefined) {
            persisted.gameAvatarScale = 1;
          }
        }
        // v11 -> v12: add Game mode dialogue display layout.
        if (version <= 11) {
          if (persisted.gameDialogueDisplayMode === undefined) {
            persisted.gameDialogueDisplayMode = "classic";
          }
        }
        // v12 -> v13: image generation prompt review and default canvas sizes.
        if (version <= 12) {
          if (persisted.reviewImagePromptsBeforeSend === undefined) {
            persisted.reviewImagePromptsBeforeSend = false;
          }
          if (persisted.imageBackgroundWidth === undefined) persisted.imageBackgroundWidth = 1280;
          if (persisted.imageBackgroundHeight === undefined) persisted.imageBackgroundHeight = 720;
          if (persisted.imageIllustrationWidth === undefined) persisted.imageIllustrationWidth = 896;
          if (persisted.imageIllustrationHeight === undefined) persisted.imageIllustrationHeight = 1280;
          if (persisted.imagePortraitWidth === undefined) persisted.imagePortraitWidth = 1024;
          if (persisted.imagePortraitHeight === undefined) persisted.imagePortraitHeight = 1024;
          if (persisted.imageSelfieWidth === undefined) persisted.imageSelfieWidth = 896;
          if (persisted.imageSelfieHeight === undefined) persisted.imageSelfieHeight = 1152;
        }
        // v13 -> v14: add optional custom user activity text for Conversation status.
        if (version <= 13) {
          if (persisted.userActivity === undefined) {
            persisted.userActivity = "";
          }
        }
        // v14 -> v15: remember reusable custom Game setup options.
        if (version <= 14) {
          if (persisted.learnedGameSetupOptions === undefined) {
            persisted.learnedGameSetupOptions = DEFAULT_GAME_SETUP_LEARNED_OPTIONS;
          }
        }
        // v15 -> v16: add impersonate settings and opt-in output cleanup for incomplete final sentences.
        if (version <= 15) {
          if (persisted.impersonatePromptTemplate === undefined) persisted.impersonatePromptTemplate = "";
          if (persisted.impersonatePresetId === undefined) persisted.impersonatePresetId = null;
          if (persisted.impersonateBlockAgents === undefined) persisted.impersonateBlockAgents = false;
          if (persisted.impersonatePublicFaces === undefined) persisted.impersonatePublicFaces = false;
          if (persisted.trimIncompleteModelOutput === undefined) {
            persisted.trimIncompleteModelOutput = false;
          }
        }
        // v16 -> v17: opt-in intuitive swipe/reroll shortcuts.
        if (version <= 16) {
          if (persisted.intuitiveSwipeNavigation === undefined) {
            persisted.intuitiveSwipeNavigation = false;
          }
          if (persisted.intuitiveSwipeRerollLatest === undefined) {
            persisted.intuitiveSwipeRerollLatest = false;
          }
        }
        // v18 -> v19: add impersonate CYOA opt-in and split full-body sprite scale from portrait scale.
        if (version <= 18) {
          if (persisted.impersonateCyoaChoices === undefined) persisted.impersonateCyoaChoices = false;
          if (persisted.gameFullBodySpriteScale === undefined) {
            persisted.gameFullBodySpriteScale = 1.35;
          }
        }
        // v19 -> v20: add global Spotify mini player controls.
        if (version <= 19) {
          if (persisted.spotifyMobileWidgetCollapsed === undefined) persisted.spotifyMobileWidgetCollapsed = true;
          if (persisted.spotifyMobileWidgetPosition === undefined) {
            persisted.spotifyMobileWidgetPosition = { ...DEFAULT_MOBILE_MUSIC_WIDGET_POSITION };
          }
        }
        // v20 -> v21: remember Game setup free-text fields and learned preference chips.
        if (version <= 20) {
          const learned =
            persisted.learnedGameSetupOptions && typeof persisted.learnedGameSetupOptions === "object"
              ? persisted.learnedGameSetupOptions
              : {};
          persisted.learnedGameSetupOptions = {
            ...DEFAULT_GAME_SETUP_LEARNED_OPTIONS,
            ...learned,
            preferences: Array.isArray(learned.preferences) ? learned.preferences : [],
          };
          if (persisted.rememberedGameSetupText === undefined) {
            persisted.rememberedGameSetupText = DEFAULT_GAME_SETUP_REMEMBERED_TEXT;
          } else {
            persisted.rememberedGameSetupText = {
              playerGoals: normalizeRememberedGameSetupText(persisted.rememberedGameSetupText.playerGoals),
              preferences: normalizeRememberedGameSetupText(persisted.rememberedGameSetupText.preferences),
            };
          }
        }
        // v21 -> v22: add the optional centralized tracker sidebar.
        if (version <= 21) {
          if (persisted.trackerPanelOpen === undefined) persisted.trackerPanelOpen = false;
          if (persisted.trackerPanelSide === undefined) persisted.trackerPanelSide = "right";
          if (persisted.trackerPanelEnabled === undefined) persisted.trackerPanelEnabled = true;
          if (persisted.trackerPanelHideHudWidgets === undefined) persisted.trackerPanelHideHudWidgets = false;
        }
        // v22 -> v23: persist the desktop tracker sidebar width.
        if (version <= 22) {
          persisted.trackerPanelWidth = clampTrackerPanelWidth(persisted.trackerPanelWidth);
        }
        persisted.trackerPanelCollapsedSections = normalizeTrackerPanelCollapsedSections(
          persisted.trackerPanelCollapsedSections,
        );
        if (persisted.trackerPanelUseExpressionSprites === undefined) {
          persisted.trackerPanelUseExpressionSprites = false;
        }
        persisted.trackerPanelSectionOrder = normalizeTrackerPanelSectionOrder(persisted.trackerPanelSectionOrder);
        // v26 -> v27: add Roleplay avatar and default sprite scale controls.
        if (version <= 26) {
          if (persisted.roleplayAvatarScale === undefined) {
            persisted.roleplayAvatarScale = 1;
          }
          if (persisted.roleplaySpriteScale === undefined) {
            persisted.roleplaySpriteScale = 1;
          }
        }
        if (persisted.roleplayAvatarsScrollable === undefined) {
          persisted.roleplayAvatarsScrollable = false;
        }
        if (persisted.roleplayStretchMessages === undefined) {
          persisted.roleplayStretchMessages = false;
        }
        // v27 -> v28: enable Up-Arrow recall of the last user message by default.
        if (version <= 27 && persisted.editLastMessageOnArrowUp === undefined) {
          persisted.editLastMessageOnArrowUp = true;
        }
        // v28 -> v29: preserve existing Impersonate quick-button users by moving them into Quick replies.
        if (
          version <= 28 &&
          persisted.showQuickRepliesMenu === undefined &&
          persisted.impersonateShowQuickButton === true
        ) {
          persisted.showQuickRepliesMenu = true;
          persisted.showQuickReplyPostOnly = false;
          persisted.showQuickReplyGuide = false;
          persisted.showQuickReplyImpersonate = true;
        }
        // v29 -> v30: allow users to disable the rare Chibi Professor Mari toast.
        if (version <= 29 && persisted.chibiProfessorMariEnabled === undefined) {
          persisted.chibiProfessorMariEnabled = true;
        }
        persisted.summaryPopoverSettings = normalizeSummaryPopoverSettings(persisted.summaryPopoverSettings);
        // v31 -> v32: add native chat/game background blur.
        if (version <= 31 && persisted.chatBackgroundBlur === undefined) {
          persisted.chatBackgroundBlur = 0;
        }
        if (persisted.conversationBackgroundImageOpacity === undefined) {
          persisted.conversationBackgroundImageOpacity = DEFAULT_CONVERSATION_BACKGROUND_IMAGE_OPACITY;
        }
        persisted.conversationBackgroundImageOpacity = normalizeConversationBackgroundImageOpacity(
          persisted.conversationBackgroundImageOpacity,
        );
        persisted.trackerPanelThoughtBubbleDisplay = normalizeTrackerThoughtBubbleDisplay(
          persisted.trackerPanelThoughtBubbleDisplay,
        );
        persisted.trackerPanelSizeProfile = normalizeTrackerPanelSizeProfile(
          persisted.trackerPanelSizeProfile,
          persisted.trackerPanelWidth,
        );
        persisted.trackerTemperatureUnit = normalizeTrackerTemperatureUnit(persisted.trackerTemperatureUnit);
        if (persisted.trackerPanelDockedThoughtsAlwaysVisible === undefined) {
          persisted.trackerPanelDockedThoughtsAlwaysVisible = false;
        }
        persisted.quoteFormat = normalizeQuoteFormat(persisted.quoteFormat);
        // v37 -> v38: customizable image style profiles.
        if (version <= 37) {
          persisted.imageStyleProfiles = normalizeImageStyleProfileSettings(
            persisted[IMAGE_STYLE_PROFILES_STORAGE_KEY] ?? persisted.imageStyleProfiles,
          );
        }
        persisted.imageStyleProfiles = normalizeImageStyleProfileSettings(persisted.imageStyleProfiles);
        // v38 -> v39: opt-in browser notifications for background replies.
        if (version <= 38 && persisted.conversationBrowserNotifications === undefined) {
          persisted.conversationBrowserNotifications = false;
        }
        if (version <= 71 && persisted.conversationMobileNotifications === undefined) {
          persisted.conversationMobileNotifications = false;
        }
        // v72 -> v73: separate manual-generation completion notifications from autonomous messages.
        if (version <= 72) {
          if (persisted.generationBrowserNotifications === undefined) {
            persisted.generationBrowserNotifications = false;
          }
          if (persisted.generationMobileNotifications === undefined) {
            persisted.generationMobileNotifications = false;
          }
        }
        // v39 -> v40: selectable Conversation message layout.
        persisted.conversationMessageStyle = normalizeConversationMessageStyle(persisted.conversationMessageStyle);
        // v82 -> v83: selectable Conversation avatar corners, circular by default.
        persisted.conversationAvatarShape = normalizeConversationAvatarShape(persisted.conversationAvatarShape);
        // v40 -> v41: reconcile parallel v40 UI preference additions.
        if (persisted.editMessageOnDoubleClick === undefined) {
          persisted.editMessageOnDoubleClick = true;
        }
        // v40 -> v41: separate Illustrator/scene illustration canvas from backgrounds.
        if (version <= 40) {
          if (persisted.imageIllustrationWidth === undefined) persisted.imageIllustrationWidth = 896;
          if (persisted.imageIllustrationHeight === undefined) persisted.imageIllustrationHeight = 1280;
        }
        // v41 -> v42: Game mode gets its own turn-loaded notification sound setting.
        if (version <= 41 && persisted.gameNotificationSound === undefined) {
          persisted.gameNotificationSound = true;
        }
        // v62 -> v63: optional focus-aware notification sounds.
        if (version <= 62 && persisted.notificationSoundsOnlyWhenUnfocused === undefined) {
          persisted.notificationSoundsOnlyWhenUnfocused = false;
        }
        // v63 -> v64: add the offline Custom music player volume.
        if (version <= 63 && typeof persisted.localMusicPlayerVolume !== "number") {
          persisted.localMusicPlayerVolume = 70;
        }
        // v64 -> v65: queue image generation requests by default for provider compatibility.
        if (version <= 64 && persisted.queueImageGenerationRequests === undefined) {
          persisted.queueImageGenerationRequests = true;
        }

        if (version <= 65 && persisted.includeReasoningInExports === undefined) {
          persisted.includeReasoningInExports = false;
        }
        if (typeof persisted.conversationCallVoiceVolume !== "number") {
          persisted.conversationCallVoiceVolume = 100;
        }
        persisted.conversationCallVoiceVolume = Math.max(
          0,
          Math.min(100, Math.round(persisted.conversationCallVoiceVolume)),
        );
        if (typeof persisted.conversationCallVoiceMuted !== "boolean") {
          persisted.conversationCallVoiceMuted = false;
        }
        // v68 -> v69: persist message TTS line playback volume.
        if (typeof persisted.ttsLineVolume !== "number") {
          persisted.ttsLineVolume = 50;
        }
        persisted.ttsLineVolume = Math.max(0, Math.min(100, Math.round(persisted.ttsLineVolume)));
        // v69 -> v70: remember scene prompt setup choices.
        persisted.scenePromptPreferences = normalizeScenePromptPreferences(persisted.scenePromptPreferences);
        persisted.trackerPanelBackgroundColor = normalizeTrackerPanelBackgroundColor(
          persisted.trackerPanelBackgroundColor,
        );
        if (version <= 44) {
          const spotifyEnabled = persisted.spotifyPlayerEnabled === true;
          const youtubeEnabled = persisted.youtubePlayerEnabled !== false;
          if (normalizeMusicPlayerSource(persisted.musicPlayerSource) !== persisted.musicPlayerSource) {
            persisted.musicPlayerSource = spotifyEnabled ? "spotify" : "youtube";
          }
          if (persisted.musicPlayerEnabled === undefined) {
            persisted.musicPlayerEnabled = spotifyEnabled || youtubeEnabled;
          }
        }
        if (version <= 45) {
          persisted.appAccentColor = normalizeAppAccentColor(persisted.appAccentColor);
        }
        if (version <= 46 && typeof persisted.youtubePlayerVolume !== "number") {
          persisted.youtubePlayerVolume = 70;
        }
        if (version <= 47 && persisted.chatChromeTextColor === undefined) {
          persisted.chatChromeTextColor = "";
        }
        if (version <= 48 && !Array.isArray(persisted.recentUserActivities)) {
          persisted.recentUserActivities = [];
        }
        if (version <= 49 && persisted.defaultRoleplayBackground === undefined) {
          persisted.defaultRoleplayBackground = DEFAULT_ROLEPLAY_BACKGROUND_URL;
        }
        if (version <= 50 && persisted.achievementsEnabled === undefined) {
          persisted.achievementsEnabled = true;
        }
        if (version <= 52 && persisted.convertLatexSymbols === undefined) {
          persisted.convertLatexSymbols = true;
        }
        if (version <= 57 && persisted.appAccentRgbMode === undefined) {
          persisted.appAccentRgbMode = false;
        }
        if (version <= 58 && persisted.appBackgroundColor === undefined) {
          persisted.appBackgroundColor = "";
        }
        if (version <= 59 && persisted.appAccentRgbMode === undefined) {
          persisted.appAccentRgbMode = false;
        }
        const legacyAccentBeforeRgb = persisted.appAccentColorBeforeRgbMode;
        if (
          version <= 61 &&
          persisted.appAccentRgbMode === true &&
          persisted.appAccentColor === RAINBOW_GRADIENT_PRESET &&
          legacyAccentBeforeRgb !== null &&
          legacyAccentBeforeRgb !== undefined
        ) {
          persisted.appAccentColor = legacyAccentBeforeRgb;
        }
        delete persisted.appAccentColorBeforeRgbMode;
        persisted.characterLibrarySort = normalizeCharacterLibrarySort(persisted.characterLibrarySort);
        persisted.cardLibraryKind =
          persisted.cardLibraryKind === "personas" || persisted.cardLibraryKind === "lorebooks"
            ? persisted.cardLibraryKind
            : "characters";
        persisted.botBrowserKind = persisted.botBrowserKind === "lorebooks" ? "lorebooks" : "cards";
        persisted.personaLibrarySort = normalizeLibrarySort(persisted.personaLibrarySort);
        persisted.lorebookLibrarySort = normalizeLibrarySort(persisted.lorebookLibrarySort);
        persisted.characterPanelSearch = stringOrEmpty(persisted.characterPanelSearch);
        persisted.characterPanelIncludedTags = normalizePanelStringArray(persisted.characterPanelIncludedTags);
        persisted.characterPanelExcludedTags = normalizePanelStringArray(persisted.characterPanelExcludedTags);
        persisted.characterPanelTagMode = persisted.characterPanelTagMode === "any" ? "any" : "all";
        persisted.characterPanelTagsExpanded = persisted.characterPanelTagsExpanded === true;
        persisted.characterPanelFavoriteFilter = normalizeCharacterPanelFavoriteFilter(
          persisted.characterPanelFavoriteFilter,
        );
        persisted.characterPanelScrollTop = normalizeScrollTop(persisted.characterPanelScrollTop);
        persisted.characterLibraryScrollTop = normalizeScrollTop(persisted.characterLibraryScrollTop);
        persisted.personaLibraryScrollTop = normalizeScrollTop(persisted.personaLibraryScrollTop);
        persisted.lorebookLibraryScrollTop = normalizeScrollTop(persisted.lorebookLibraryScrollTop);
        persisted.lorebookPanelCategory = normalizeLorebookPanelCategory(persisted.lorebookPanelCategory);
        persisted.lorebookPanelSearch = stringOrEmpty(persisted.lorebookPanelSearch);
        persisted.lorebookPanelSort = normalizeLorebookPanelSort(persisted.lorebookPanelSort);
        persisted.lorebookPanelActiveTag =
          typeof persisted.lorebookPanelActiveTag === "string" && persisted.lorebookPanelActiveTag.trim()
            ? persisted.lorebookPanelActiveTag.trim()
            : null;
        const normalizedLorebookIncluded = normalizePanelStringArray(persisted.lorebookPanelIncludedTags);
        persisted.lorebookPanelIncludedTags =
          normalizedLorebookIncluded.length > 0
            ? normalizedLorebookIncluded
            : persisted.lorebookPanelActiveTag
              ? [persisted.lorebookPanelActiveTag]
              : [];
        persisted.lorebookPanelExcludedTags = normalizePanelStringArray(persisted.lorebookPanelExcludedTags);
        persisted.lorebookPanelTagMode = persisted.lorebookPanelTagMode === "any" ? "any" : "all";
        persisted.lorebookPanelTagsExpanded = persisted.lorebookPanelTagsExpanded === true;
        persisted.botBrowserPanelSort = normalizeBasicPanelSort(persisted.botBrowserPanelSort);
        persisted.presetPanelSort = normalizeLibrarySort(persisted.presetPanelSort);
        persisted.chatListSort = normalizeChatListSort(persisted.chatListSort);
        persisted.agentPanelSort = normalizeBasicPanelSort(persisted.agentPanelSort);
        persisted.connectionPanelSort =
          persisted.connectionPanelSort === "custom"
            ? "custom"
            : normalizeBasicPanelSort(persisted.connectionPanelSort);
        normalizePersistedMainSurface(persisted);
        if (Array.isArray(persisted.recentUserActivities)) {
          persisted.recentUserActivities = persisted.recentUserActivities
            .filter((activity: unknown): activity is string => typeof activity === "string")
            .map((activity: string) => normalizeUserActivity(activity))
            .filter(Boolean)
            .slice(0, RECENT_USER_ACTIVITY_LIMIT);
        } else {
          persisted.recentUserActivities = [];
        }
        persisted.appAccentColor = normalizeAppAccentColor(persisted.appAccentColor);
        persisted.appBackgroundColor = normalizeAppBackgroundColor(persisted.appBackgroundColor);
        // Staging folds Background color into the UI Editor's Whole app part here (its v105); the overhaul keeps
        // Background color as its own per-scheme setting, so nothing is folded.
        // The plus menu's pins. A blob without them starts with every row pinned (the default is empty).
        persisted.composerMenuPins = normalizeComposerMenuPins(persisted.composerMenuPins);
        if (typeof persisted.appAccentPulseMode !== "boolean") {
          persisted.appAccentPulseMode = persisted.appAccentRgbMode !== true && getDefaultAppAccentPulseMode();
        }
        if (version <= 60 && persisted.appAccentRgbMode === true) {
          // The old scheme default was solid, even though today's default is a gradient.
          if (!persisted.appAccentColor || !isCssGradient(persisted.appAccentColor)) {
            persisted.appAccentPulseMode = true;
            persisted.appAccentRgbMode = false;
          }
        }
        if (version <= 66 && persisted.customCursorEnabled === undefined) {
          persisted.customCursorEnabled = true;
        }
        if (version <= 70 && persisted.professorMariSuggestionsEnabled === undefined) {
          persisted.professorMariSuggestionsEnabled = true;
        }
        if (version <= 74) {
          persisted.conversationTimeZone = normalizeConversationTimeZone(persisted.conversationTimeZone);
        }
        if (version <= 75) {
          delete persisted.characterPanelSearch;
          delete persisted.characterPanelIncludedTags;
          delete persisted.characterPanelExcludedTags;
          delete persisted.characterPanelTagsExpanded;
          delete persisted.characterPanelFavoriteFilter;
          delete persisted.characterPanelScrollTop;
        }
        if (version <= 76 && persisted.roleplayReducedPaintEffects === undefined) {
          persisted.roleplayReducedPaintEffects = false;
        }
        if (version <= 77 && persisted.gameTextEffectsEnabled === undefined) {
          persisted.gameTextEffectsEnabled = true;
        }
        if (version <= 78) {
          persisted.trackerPanelOpenByChatId = {};
        }
        if (
          !persisted.trackerPanelOpenByChatId ||
          typeof persisted.trackerPanelOpenByChatId !== "object" ||
          Array.isArray(persisted.trackerPanelOpenByChatId)
        ) {
          persisted.trackerPanelOpenByChatId = {};
        } else {
          persisted.trackerPanelOpenByChatId = Object.fromEntries(
            Object.entries(persisted.trackerPanelOpenByChatId).filter(
              ([chatId, open]) => chatId.trim().length > 0 && typeof open === "boolean",
            ),
          );
        }
        if (version <= 79) {
          if (persisted.defaultDialogueColor === undefined) {
            persisted.defaultDialogueColor = "";
          }
        }
        if (version <= 80) {
          delete persisted.installedExtensions;
          delete persisted.hasMigratedExtensionsToServer;
        }
        // v81 -> v82: the global dialogue fallback is now always active.
        if (version <= 81) {
          delete persisted.defaultDialogueColorEnabled;
        }
        if (version <= 83) {
          if (persisted.imageGameWidth === undefined) persisted.imageGameWidth = 1280;
          if (persisted.imageGameHeight === undefined) persisted.imageGameHeight = 720;
        }
        // v85 → v86: navigation mode "private" became "noodler". A user who was on a NoodleR
        // screen at upgrade time rehydrates the old mode, which no longer matches the union —
        // it falls through to NoodleHome and breaks the Noodle screen. Every old variant has a
        // structurally equivalent renamed state, so translate rather than reset to the hub.
        if (version <= 85 && persisted.noodleNavigation?.mode === "private") {
          const nav = persisted.noodleNavigation;
          if (nav.view === "profiles") {
            persisted.noodleNavigation = { mode: "noodler", view: "profiles" };
          } else if (nav.view === "profile" && typeof nav.accountId === "string") {
            persisted.noodleNavigation = { mode: "noodler", view: "profile", accountId: nav.accountId };
          } else if (nav.view === "create-profile" && typeof nav.publicAccountId === "string") {
            persisted.noodleNavigation = {
              mode: "noodler",
              view: "create-profile",
              noodleAccountId: nav.publicAccountId,
            };
          } else {
            persisted.noodleNavigation = { mode: "noodler", view: "hub" };
          }
        }
        // v86 -> v87: remember Echo Chamber dimensions independently for each chat.
        if (version <= 86) {
          persisted.echoChamberSizeByChatId = {};
        }
        persisted.echoChamberSizeByChatId = normalizeEchoChamberSizes(persisted.echoChamberSizeByChatId);
        // v92 -> v93: remember the Echo Chamber corner independently for each chat.
        if (version <= 92) {
          persisted.echoChamberSideByChatId = {};
        }
        persisted.echoChamberSideByChatId = normalizeEchoChamberSides(persisted.echoChamberSideByChatId);
        // v87 -> v88: enable Narrator avatar cycling by default for older stores.
        if (version <= 87 && persisted.roleplayNarratorAvatarCycling === undefined) {
          persisted.roleplayNarratorAvatarCycling = true;
        }
        // v88 -> v89: add the manual ambient-effects preference. The system
        // reduced-motion preference is evaluated live and is not persisted.
        if (version <= 88 && persisted.reduceAmbientEffects === undefined) {
          persisted.reduceAmbientEffects = false;
        }
        // v94 -> v95: existing custom positions stay untouched; the exact legacy
        // default is the only reliable indication that the widget was never moved.
        if (
          version <= 94 &&
          persisted.spotifyMobileWidgetPosition?.x === 16 &&
          persisted.spotifyMobileWidgetPosition?.y === 96
        ) {
          persisted.spotifyMobileWidgetPosition = { ...DEFAULT_MOBILE_MUSIC_WIDGET_POSITION };
        }
        if (version <= 95) {
          persisted.showRoleplayThinkingInMessages = false;
          persisted.keepRoleplayThinkingExpanded = false;
        }
        // v84 -> v85: keep the historical blank-line behavior for /continue by default.
        if (version <= 84 && persisted.continueAddsNewline === undefined) {
          persisted.continueAddsNewline = true;
        }
        // v101 -> v102: the Home navigator and its setting are gone; its commands moved to the omnibar.
        delete persisted.professorMariNavigationEnabled;
        delete persisted.commandCenterMariEnabled;
        persisted.appAccentRgbMode = persisted.appAccentRgbMode === true;
        persisted.tintMenus = persisted.tintMenus === true;
        persisted.customCursorEnabled = persisted.customCursorEnabled !== false;
        persisted.reduceAmbientEffects = persisted.reduceAmbientEffects === true;
        persisted.professorMariSuggestionsEnabled = persisted.professorMariSuggestionsEnabled !== false;
        persisted.omnibarSuggestionsEnabled = persisted.omnibarSuggestionsEnabled !== false;
        persisted.includeReasoningInExports = persisted.includeReasoningInExports === true;
        persisted.includePrivateNotesInExports = persisted.includePrivateNotesInExports === true;
        persisted.roleplayReducedPaintEffects = persisted.roleplayReducedPaintEffects === true;
        persisted.showRoleplayThinkingInMessages = persisted.showRoleplayThinkingInMessages === true;
        persisted.keepRoleplayThinkingExpanded =
          persisted.showRoleplayThinkingInMessages && persisted.keepRoleplayThinkingExpanded === true;
        persisted.roleplayNarratorAvatarCycling = persisted.roleplayNarratorAvatarCycling !== false;
        persisted.roleplayNarratorAvatarBorders = persisted.roleplayNarratorAvatarBorders === true;
        persisted.composerPictureWritesPrompt = persisted.composerPictureWritesPrompt === true;
        persisted.gameTextEffectsEnabled = persisted.gameTextEffectsEnabled !== false;
        persisted.defaultDialogueColor =
          typeof persisted.defaultDialogueColor === "string" ? persisted.defaultDialogueColor : "";
        persisted.chatChromeTextColor = trimmedStringOrEmpty(persisted.chatChromeTextColor);
        persisted.chatFontColorLight =
          typeof persisted.chatFontColorLight === "string" ? persisted.chatFontColorLight : "";
        persisted.defaultDialogueColorLight =
          typeof persisted.defaultDialogueColorLight === "string" ? persisted.defaultDialogueColorLight : "";
        persisted.chatChromeTextColorLight = trimmedStringOrEmpty(persisted.chatChromeTextColorLight);
        persisted.textStrokeColorLight =
          typeof persisted.textStrokeColorLight === "string" ? persisted.textStrokeColorLight : "";
        persisted.hideMessageNameRule = persisted.hideMessageNameRule === true;
        persisted.allowThemeHtml = persisted.allowThemeHtml === true;
        persisted.themeAuto =
          persisted.themeAuto === "system" || persisted.themeAuto === "time" ? persisted.themeAuto : "off";
        persisted.themeDayStart = normalizeClock(persisted.themeDayStart, "07:00");
        persisted.themeNightStart = normalizeClock(persisted.themeNightStart, "19:00");
        persisted.defaultRoleplayBackground = normalizeDefaultRoleplayBackground(persisted.defaultRoleplayBackground);
        delete persisted.trackerPanelWidth;
        // v106 -> v107: the Quick replies menu (Impersonate, Guide reply, Post only) is on by default; it was off, so
        // turn it on once for everyone (QC panel 5: Impersonate had no visible button). It can be turned off again.
        if (version <= 106) persisted.showQuickRepliesMenu = true;
        // v103 -> v104: the three feature Model picks moved to the server; stage them for useMigrateFeatureModels.
        if (version <= 103) stageLegacyFeatureModels(persisted, version);
        if (version <= 104) {
          // Background and accent got a value per scheme (theming panel batch 2). Someone who set a
          // background while in Light mode set it for Light mode.
          persisted.appBackgroundColorLight =
            persisted.theme === "light" && typeof persisted.appBackgroundColor === "string"
              ? persisted.appBackgroundColor
              : "";
          persisted.appAccentColorLight = "";
        }
        persisted.appBackgroundColorLight = normalizeAppBackgroundColor(persisted.appBackgroundColorLight);
        persisted.appAccentColorLight = normalizeAppAccentColor(persisted.appAccentColorLight);
        persisted.characterThemeDefaults =
          persisted.characterThemeDefaults && typeof persisted.characterThemeDefaults === "object"
            ? Object.fromEntries(
                Object.entries(persisted.characterThemeDefaults as Record<string, unknown>).filter(
                  (entry): entry is [string, string] => typeof entry[1] === "string",
                ),
              )
            : {};
        persisted.a11yLineHeight = clampA11y(persisted.a11yLineHeight, 1, 2, 1);
        persisted.a11yLetterSpacing = clampA11y(persisted.a11yLetterSpacing, 0, 0.2, 0);
        if (!["system", "on", "off"].includes(persisted.a11yContrast as string)) persisted.a11yContrast = "system";
        return persisted;
      },
      merge: (persistedState: unknown, currentState) => {
        const persisted =
          persistedState && typeof persistedState === "object" ? (persistedState as Record<string, unknown>) : {};
        migrateConvoGradient(persisted);
        const legacyLorebookTag =
          typeof persisted.lorebookPanelActiveTag === "string" && persisted.lorebookPanelActiveTag.trim()
            ? persisted.lorebookPanelActiveTag.trim()
            : null;
        const hydratedLorebookIncluded = normalizePanelStringArray(persisted.lorebookPanelIncludedTags);
        return {
          ...currentState,
          ...persisted,
          a11yReduceMotion: a11yReduceMotionFromPersisted(persisted),
          mariWindowHeightRem: normalizeMariWindowHeightRem(persisted.mariWindowHeightRem),
          mariWindowWidthRem: normalizeMariWindowWidthRem(persisted.mariWindowWidthRem),
          firstStartLanguage: readFirstStartLanguage(persistedState as object | null | undefined),
          characterPanelTagMode: persisted.characterPanelTagMode === "any" ? "any" : "all",
          lorebookPanelActiveTag: legacyLorebookTag,
          lorebookPanelIncludedTags:
            hydratedLorebookIncluded.length > 0
              ? hydratedLorebookIncluded
              : legacyLorebookTag
                ? [legacyLorebookTag]
                : [],
          lorebookPanelExcludedTags: normalizePanelStringArray(persisted.lorebookPanelExcludedTags),
          lorebookPanelTagMode: persisted.lorebookPanelTagMode === "any" ? "any" : "all",
          mariCompanionDocked: persisted.mariCompanionDocked !== false,
          mariCompanionWidthRem: normalizeMariCompanionWidthRem(persisted.mariCompanionWidthRem),
          omnibarWindowWidthRem: normalizeOmnibarWindowWidthRem(persisted.omnibarWindowWidthRem),
          omnibarWindowHeightRem: normalizeOmnibarWindowHeightRem(persisted.omnibarWindowHeightRem),
          mariAppearancePackId: getMariAppearancePack(persisted.mariAppearancePackId).id,
          mariUnlockedPackIds: Array.isArray(persisted.mariUnlockedPackIds)
            ? persisted.mariUnlockedPackIds.filter((id): id is string => typeof id === "string")
            : [],
          recentChatBackgrounds: Array.isArray(persisted.recentChatBackgrounds)
            ? persisted.recentChatBackgrounds.filter((url): url is string => typeof url === "string").slice(0, 4)
            : [],
          composerMenuPins: normalizeComposerMenuPins(persisted.composerMenuPins),
          connectionTestFailures:
            persisted.connectionTestFailures && typeof persisted.connectionTestFailures === "object"
              ? Object.fromEntries(
                  Object.entries(persisted.connectionTestFailures).filter(
                    (entry): entry is [string, string] => typeof entry[1] === "string",
                  ),
                )
              : {},
          loadRemoteMessageImages: persisted.loadRemoteMessageImages === true,
          approvedRemoteImageUrls: normalizeApprovedRemoteImageUrls(persisted.approvedRemoteImageUrls),
          uiStyleOverrides: normalizeUiStyleOverrides(persisted.uiStyleOverrides),
          uiStylePresets: normalizeUiStylePresets(persisted.uiStylePresets),
          conversationBackgroundImageOpacity: normalizeConversationBackgroundImageOpacity(
            persisted.conversationBackgroundImageOpacity,
          ),
          chatWidgetPreset: normalizeChatWidgetPreset(persisted.chatWidgetPreset),
          // Left open by a version of the phone app that still had it.
          ...(RUNS_ON_PHONE ? { botBrowserOpen: false } : {}),
          roleplayChatPosition: normalizeRoleplayChatPosition(persisted.roleplayChatPosition),
          sidebarSide: normalizeSidebarSide(persisted.sidebarSide),
          roleplayChatWidthPercent: normalizeRoleplayChatWidthPercent(persisted.roleplayChatWidthPercent),
          conversationBubbleWidthPercent: normalizeConversationWidthPercent(persisted.conversationBubbleWidthPercent),
          conversationMessageBoxWidthPercent: normalizeConversationWidthPercent(
            persisted.conversationMessageBoxWidthPercent,
          ),
          chatWidgetFont: normalizeChatWidgetFont(persisted.chatWidgetFont),
          chatWidgetShape: normalizeChatWidgetShape(persisted.chatWidgetShape),
          chatWidgetButtonSize: normalizeChatWidgetButtonSize(persisted.chatWidgetButtonSize),
          chatWidgetBorderColor: normalizeChatWidgetColor(persisted.chatWidgetBorderColor),
          chatWidgetBackgroundColor: normalizeChatWidgetColor(persisted.chatWidgetBackgroundColor),
          chatWidgetTextColor: normalizeChatWidgetColor(persisted.chatWidgetTextColor),
          chatWidgetApplyFont: persisted.chatWidgetApplyFont === true,
          chatWidgetApplyShape: persisted.chatWidgetApplyShape === true,
          chatWidgetApplyColors: persisted.chatWidgetApplyColors === true,
          contextMenusEnabled: persisted.contextMenusEnabled !== false,
          contextMenuSurfaces: normalizeContextMenuSurfaces(persisted.contextMenuSurfaces),
        };
      },
      partialize: pickPersistedUIState,
    },
  ),
);

/** A text colour for the scheme on screen: Light mode's own value when it has one, else the shared one. */
export function schemeTextColor(theme: "dark" | "light", shared: string, light: string): string {
  return theme === "light" && light ? light : shared;
}
export const selectChatFontColor = (state: UIState) =>
  schemeTextColor(state.theme, state.chatFontColor, state.chatFontColorLight);
export const selectDefaultDialogueColor = (state: UIState) =>
  schemeTextColor(state.theme, state.defaultDialogueColor, state.defaultDialogueColorLight);
export const selectChatChromeTextColor = (state: UIState) =>
  schemeTextColor(state.theme, state.chatChromeTextColor, state.chatChromeTextColorLight);
export const selectTextStrokeColor = (state: UIState) =>
  schemeTextColor(state.theme, state.textStrokeColor, state.textStrokeColorLight);
/** The outline width messages draw with. In Light the default black outline is not drawn (it made dark text over a
 *  light page look faux-bold, QC panel 9 p9-23); a Light outline colour of its own, or a non-black shared one, turns
 *  it back on. Dark keeps the setting as it is. */
export const selectTextStrokeWidth = (state: UIState) =>
  state.theme === "light" &&
  !state.textStrokeColorLight &&
  (!state.textStrokeColor || state.textStrokeColor.toLowerCase() === "#000000")
    ? 0
    : state.textStrokeWidth;
