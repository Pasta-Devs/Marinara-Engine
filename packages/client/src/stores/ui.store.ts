import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useModalSizesStore } from "./modal-sizes.store";
import { generateClientId } from "../lib/utils";
import {
  DEFAULT_COMPOSER_MENU_PINS,
  normalizeComposerMenuPins,
  type ComposerMenuMode,
  type ComposerMenuModePins,
  type ComposerMenuPins,
} from "../lib/composer-menu-pins";
import {
  DEFAULT_MESSAGE_ACTION_PINS,
  normalizeMessageActionPins,
  type MessageActionMode,
  type MessageActionPins,
} from "../lib/message-action-pins";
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
  type ImageStyleProfileSettings,
  type GenerateSpatialMapDraftResponse,
  type LorebookCategory,
  type QuoteFormat,
  type ScenePromptPreferences,
  type ScenePackageOrigin,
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
import {
  MARI_COMPANION_WIDTH_DEFAULT_REM,
  MARI_COMPANION_WIDTH_MAX_REM,
  MARI_COMPANION_WIDTH_MIN_REM,
} from "../lib/mari-companion-layout";
import { readUIPersistence, UI_PERSISTENCE, UI_PERSISTENCE_HOST_COPY } from "../lib/ui-persistence";
import type { IntroductionState } from "../lib/ai-introduction-state";
import { addApprovedRemoteImageUrl, normalizeApprovedRemoteImageUrls } from "../lib/remote-images";
import { normalizeChatWidgetFont } from "../lib/font-family";
import { reducedEffectsByHand, type ReducedEffectsSetBy } from "../lib/hardware-acceleration";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { explainBrowserUnavailable } from "../lib/card-browser";
import {
  foldAppBackgroundColor,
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
import {
  isMariFloatZone,
  normalizeMariFloatRect,
  type MariFloatRect,
  type MariFloatZone,
} from "../lib/mari-float-layout";
import {
  isSnapZone,
  normalizeFloatRect,
  type FloatDock,
  type FloatDocks,
  type FloatRect,
  type SnapZone,
} from "../lib/snap-dock-layout";
import {
  readSeasonalPreview,
  seasonalThemeFor,
  seasonYear,
  withSeasonalYear,
  type SeasonalPreview,
  type SeasonalThemeId,
  type SeasonalYears,
} from "../lib/seasonal-themes";
import { LG_UP_QUERY, matchesMediaQuery } from "../hooks/use-match-media";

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
export type ConnectionsPanelTab = "accounts" | "jobs" | "builtin";
export type CardLibraryKind = "characters" | "personas" | "lorebooks";
export type BotBrowserKind = "cards" | "lorebooks";
/** A Card Browser card to open: `source` is the provider id ("chub"), `id` its card id there, `name` for a search. */
export type BotBrowserCardLookup = { source: string; id: string; name: string };
export const MOBILE_SHELL_MEDIA_QUERY =
  "(max-width: 767px), (max-width: 1440px) and (hover: none) and (any-pointer: coarse)";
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
export type VisualTheme = "default" | "sillytavern";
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
export type RoleplayAvatarStyle = "none" | "circles" | "rectangles" | "panel";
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

export const SIDEBAR_WIDTH_MIN = 240;
export const SIDEBAR_WIDTH_MAX = 480;
export const RIGHT_PANEL_WIDTH_MIN = 280;
export const RIGHT_PANEL_WIDTH_MAX = 520;
/** The one desktop sidebar's width range: both stored widths are kept equal inside it. */
export const SHARED_SIDEBAR_WIDTH_MIN = Math.max(SIDEBAR_WIDTH_MIN, RIGHT_PANEL_WIDTH_MIN);
export const SHARED_SIDEBAR_WIDTH_MAX = Math.min(SIDEBAR_WIDTH_MAX, RIGHT_PANEL_WIDTH_MAX);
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

/** A model picked in the model chooser: the account it runs on and the model id. */
/** A recent pick: the account and model id, and the saved Model's row when the pick was one. */
export type RecentModelPick = { accountId: string; model: string; rowId?: string };
const RECENT_MODEL_PICK_LIMIT = 8;

/** The picks with `pick` first: one line per account and model, at most eight. Also cleans a saved list. */
export function addRecentModelPick(picks: readonly unknown[], pick?: RecentModelPick): RecentModelPick[] {
  const out: RecentModelPick[] = [];
  const seen = new Set<string>();
  for (const item of pick ? [pick, ...picks] : picks) {
    const { accountId, model, rowId } = (item ?? {}) as Partial<RecentModelPick>;
    if (typeof accountId !== "string" || typeof model !== "string" || !accountId || !model) continue;
    const row = typeof rowId === "string" && rowId ? rowId : undefined;
    const key = `${accountId}\n${model}\n${row ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ accountId, model, ...(row ? { rowId: row } : {}) });
    if (out.length === RECENT_MODEL_PICK_LIMIT) break;
  }
  return out;
}

export function getDefaultAppAccentColor() {
  return MARINARA_GRADIENT_PRESET;
}

export function getDefaultAppAccentPulseMode() {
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

export type SwitcherPaneMemory = { pane: string; drilled: boolean };

/** Starred order keys hold a newline between account and model, which the panel-array trim would keep anyway. */
function normalizeStarredModelOrder(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && item.includes("\n")))];
}

function normalizeSwitcherPanes(value: unknown): Record<string, SwitcherPaneMemory> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).flatMap(([place, memory]) => {
      const { pane, drilled } = (memory ?? {}) as Partial<SwitcherPaneMemory>;
      return typeof pane === "string" && pane ? [[place, { pane, drilled: drilled !== false }]] : [];
    }),
  );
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

let mobileShellQuery: MediaQueryList | null = null;

export function isMobileShellViewport(): boolean {
  if (typeof window === "undefined") return false;
  mobileShellQuery ??= window.matchMedia(MOBILE_SHELL_MEDIA_QUERY);
  if (mobileShellQuery.matches) return true;
  const { sidebarWidth, rightPanelWidth } = useUIStore.getState();
  // Reserve twice the sidebar width plus room for the topbar controls. Twice is the room two docked sidebars
  // needed; it stays so that the switch to the phone layout does not move. Checking capacity, not open panels,
  // avoids layout flips while switching panels.
  return window.innerWidth < 2 * (rightPanelWidth || sidebarWidth) + 384;
}

function dismissChatFloatingUiForMobilePanel(open: boolean) {
  if (open && isMobileShellViewport()) announceChatFloatingUiDismiss();
}

function normalizeAppAccentColor(value: unknown) {
  const normalized = typeof value === "string" ? value.trim() : "";
  return LEGACY_DEFAULT_APP_ACCENTS.has(normalized.toLowerCase()) ? "" : normalized;
}

/** The retired Background Color, minus the stock scheme backgrounds; only migrations read it now. */
export function normalizeAppBackgroundColor(value: unknown) {
  const normalized = typeof value === "string" ? value.trim() : "";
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
  compactAppHeader: boolean;
  /** Desktop: the top bar spans the whole window above the sidebar and docked windows, which start below it. */
  fullWidthTopBar: boolean;
  /** Phones: the Chat Settings button sits in the top bar instead of floating over the chat. */
  chatSettingsInTopBar: boolean;
  /** Phones, Roleplay: the World State icons sit in the top bar instead of the strip over the chat. */
  worldStateInTopBar: boolean;
  /** All installed apps start pinned; only explicit hides need to be saved. */
  hiddenHomeTabIds: string[];
  homeTabOrder: string[];
  setHomeTabOrder: (ids: string[]) => void;
  toggleHomeTabPin: (id: string) => void;
  setCompactAppHeader: (compact: boolean) => void;
  setFullWidthTopBar: (fullWidth: boolean) => void;
  setChatSettingsInTopBar: (inTopBar: boolean) => void;
  setWorldStateInTopBar: (inTopBar: boolean) => void;
  sidebarOpen: boolean;
  /** Transient: a fight on a board hides the chat list while its screen is up. `sidebarOpen` stays the
   *  player's own choice; what is drawn is `selectSidebarShown`. Opening or closing the list clears it. */
  sidebarHiddenForFight: boolean;
  sidebarWidth: number;
  characterListView: "grid" | "list";
  rowSwipeTipDismissed: boolean;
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
  settingsShowAll: boolean;
  /** A page of the Connections panel ("device:local-model", ...) that a button elsewhere asked to open. Not saved. */
  connectionsPanelPage: string | null;
  /** Transient control id that the Settings panel should reveal and focus. */
  settingsTargetControlId: string | null;
  /** A settings section to scroll to, when the jump names a section rather than one control. */
  settingsTargetSectionId: string | null;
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
  /** Retired Background Color: "" once folded into the Whole app part; keeps only values that part cannot hold. */
  appBackgroundColor: string;
  appAccentColor: string;
  appAccentPulseMode: boolean;
  appAccentRgbMode: boolean;
  /** Lays a see-through wash of the accent color over every floating menu (`data-menu-tint`, globals.css 4a3). */
  tintMenus: boolean;
  customCursorEnabled: boolean;
  reduceAmbientEffects: boolean;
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
  /** Desktop: Prof. Mari floats as a movable window with no backdrop instead of the centred one (#9818). */
  mariFloating: boolean;
  /** Her free floating window, in CSS px; null until first moved or resized. This device only. */
  mariFloatRect: MariFloatRect | null;
  /** The snap zone she floats in, if any; it wins over the free rectangle. This device only. */
  mariFloatZone: MariFloatZone | null;
  /** A side dock's width in CSS px, once resized there; null is the default. This device only. */
  mariFloatDockWidth: number | null;
  /**
   * The connection editor's floating window on a computer (#10124): one place for every connection, like Prof. Mari's.
   * Null rect until first moved or resized. This device only.
   */
  connectionEditorFloat: ConnectionEditorFloat;
  /**
   * The section editors on EditorShell (#10447): full page, or one floating window over the chat on a computer, for
   * every one of them. Remembered with its place. This device only.
   */
  editorFloat: EditorFloat;
  /**
   * Floating windows docked at a side right now, by id (Prof. Mari is "mari"), so the app shell makes room
   * (#9818, #10004). Each window publishes its own dock while it shows docked. Not persisted.
   */
  floatDocks: FloatDocks;
  /**
   * Transient: the width the top bar needs for its whole row (Home and the panel buttons), measured by TopBar; 0 while
   * it is hidden or not measured. The docks leave the app's middle at least this much (middleSpare, #10024).
   */
  topbarNeed: number;
  /**
   * Desktop: where each panel opens, in the one sidebar or as a floating window like Prof. Mari's, and where that
   * window was left (#10004, #10021). A panel's Float button sets it; Dock back resets it. Narrower than 1024px a
   * panel always opens in the sidebar. A panel with no entry opens in the sidebar. This device only.
   */
  panelFloats: Partial<Record<FloatPanelId, PanelFloat>>;
  /** Transient: which floating panel windows are open. */
  panelFloatOpen: Partial<Record<FloatPanelId, boolean>>;
  /**
   * Transient (#10122): a library window that floated free or full screen, moved into the sidebar while an editor
   * opened from it is open. `depth` is that editor's place in the main-surface stack; `before` is what the sidebar
   * showed, restored when the editor closes (selectPanelAsideDone, returnPanelAside).
   */
  panelAside: PanelAside | null;
  /**
   * Transient: the floating panel that was the last part of the app pressed or focused. Prof. Mari takes it for where
   * you are, and it sits in front of an open editor (selectFloatInFront, #10004). Set by PanelFloatHost.
   */
  floatInUse: FloatPanelId | null;
  /**
   * Transient: the floating panels' stacking order, the last in front (#10024). A window comes to the front when it
   * opens, is pressed or takes focus (setFloatInUse). The floating section editor's window takes part too (#10447).
   */
  floatStack: FloatStackId[];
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
  conversationAvatarShape: ConversationAvatarShape;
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
  /** Chat Settings sections pinned to Quick Access, by section id, in the order they show. */
  chatSettingsQuickAccess: string[];
  confirmBeforeDelete: boolean;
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
  /** Scale multiplier for Roleplay message avatars. */
  roleplayAvatarScale: number;
  /** When true, Roleplay message avatars stay visible while scrolling through long messages. */
  roleplayAvatarsScrollable: boolean;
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
  notificationPosition: "top" | "bottom";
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
  /** Removes the chat Help button and suppresses automatic help overlays. */
  chatHelpButtonHidden: boolean;
  /** The introduction to AI roleplay (#11696). Read it with `readIntroduction`: a saved value can be damaged. */
  aiIntroduction: IntroductionState | null;

  // Dismissals
  linkApiBannerDismissed: boolean;
  /** The one-time Connections upgrade note (accounts, per-chat picks, stars) was dismissed. */
  connectionsUpgradeNoteDismissed: boolean;
  /** Ids of Connections folded shut in the Connections panel list; every other Connection shows its Models. */
  connectionsCollapsed: string[];
  /** Account models picked in the model chooser on this device, newest first, for its Recent list. */
  recentModelPicks: RecentModelPick[];
  /** The Quick Switcher's Starred order across accounts (`starOrderKey`s, #10468); synced, so every device agrees. */
  starredModelOrder: string[];
  /** Message actions shown on the bar per chat mode, in order; the rest sit under More. Synced. */
  messageActionPins: MessageActionPins;
  /** The plus menu's rows kept on its top level per chat mode, in order; the rest sit under More. Synced. */
  composerMenuPins: ComposerMenuPins;
  /** The pane each model picker last showed on this device, by place (#10468): Starred, an account or a folder. */
  switcherPanes: Record<string, SwitcherPaneMemory>;
  /** Model rows show what a model costs ("Included", "2x", "Free"). */
  showCostBadges: boolean;
  /** The Connections list and quick picker group Models by Connection or by the user's folders. */
  connectionsGroupBy: "connection" | "folder";
  connectionsPanelTab: ConnectionsPanelTab;
  setConnectionsPanelTab: (tab: ConnectionsPanelTab) => void;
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
  omnibarSettings: { controlId: string | null; returnToSettings: boolean } | null;
  /** Transient: Mari's pane in the omnibar is open and showing her, so her result counts as seen. */
  mariPaneVisible: boolean;

  // Actions
  setShowHomeBrowserAddressBar: (visible: boolean) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  hideSidebarForFight: (hidden: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setCharacterListView: (view: "grid" | "list") => void;
  dismissRowSwipeTip: () => void;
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
  /** Opens the Connections panel on one of its own pages, such as a built-in model under On this device. */
  openConnectionsPanelPage: (key: string) => void;
  clearConnectionsPanelPage: () => void;
  closeRightPanel: () => void;
  toggleRightPanel: (panel: Panel) => void;
  setSettingsTab: (tab: string) => void;
  setSettingsShowAll: (showAll: boolean) => void;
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
  saveUiStyleOverride: (target: UiStyleTargetId, override: UiStyleOverride | null) => void;
  resetUiStyleOverrides: () => void;
  saveUiStylePreset: (name: string) => void;
  applyUiStylePreset: (id: string) => void;
  deleteUiStylePreset: (id: string) => void;
  setUiStylePickMode: (enabled: boolean) => void;
  setUiStyleSelectedTarget: (target: UiStyleTargetId | null) => void;
  setUiStylePreview: (preview: UIState["uiStylePreview"]) => void;
  setAppAccentColor: (color: string) => void;
  setAppAccentPulseMode: (enabled: boolean) => void;
  setAppAccentRgbMode: (enabled: boolean) => void;
  setTintMenus: (enabled: boolean) => void;
  setCustomCursorEnabled: (enabled: boolean) => void;
  setReduceAmbientEffects: (enabled: boolean) => void;
  setDiceRollsAsText: (enabled: boolean) => void;
  setMariPanelSortMode: (mode: MariPanelSortMode) => void;
  setOmnibarAsideEnabled: (enabled: boolean) => void;
  setOmnibarAsideDisclosed: (disclosed: boolean) => void;
  setOmnibarAsideDelayMs: (delayMs: number) => void;
  setMariEditViewMode: (mode: MariEditViewMode) => void;
  setMariFloating: (floating: boolean) => void;
  setMariFloatPlace: (rect: MariFloatRect | null, zone: MariFloatZone | null) => void;
  setMariFloatDockWidth: (width: number | null) => void;
  setConnectionEditorFloatPlace: (rect: FloatRect | null, zone: SnapZone | null) => void;
  setConnectionEditorFloatDockWidth: (width: number | null) => void;
  setEditorPresentation: (presentation: EditorPresentation) => void;
  setEditorFloatPlace: (rect: FloatRect | null, zone: SnapZone | null) => void;
  setEditorFloatDockWidth: (width: number | null) => void;
  /** Publishes (or clears, with null) where window `id` is docked, for AppShell to make room (#10004). */
  setFloatDock: (id: string, dock: FloatDock | null) => void;
  setTopbarNeed: (width: number) => void;
  /** "float" lifts a panel out of the sidebar into its window, free (not docked at a side). */
  setPanelPresentation: (id: FloatPanelId, presentation: PanelPresentation) => void;
  setPanelFloatOpen: (id: FloatPanelId, open: boolean) => void;
  /**
   * Home (#10447): every free-floating panel window closes; docked ones (left, right, full) stay, like the sidebar. A
   * library stepped aside for an editor goes back to being its own window. `aside`, the library that was in the sidebar
   * for an editor Home closed, comes back where it was, open: Home keeps the sidebar, and it was part of it.
   */
  closeFloatingPanels: (aside?: FloatPanelId | null) => void;
  setPanelFloatPlace: (id: FloatPanelId, rect: FloatRect | null, zone: SnapZone | null) => void;
  setPanelFloatDockWidth: (id: FloatPanelId, width: number | null) => void;
  /**
   * Puts a panel away on its top-bar button (#10065): back to the sidebar presentation with its window closed, and not
   * shown in the sidebar either; the sidebar keeps what it shows. Click the button to open it again.
   */
  putPanelAway: (id: FloatPanelId) => void;
  /**
   * #10122: an item was opened from inside panel `id` while its window floats free or full screen, so the window steps
   * into the sidebar for as long as that editor is open. Call it after opening the editor; a docked window, the
   * sidebar or an editor that did not open change nothing.
   */
  stepPanelAside: (id: AsidePanelId) => void;
  /**
   * #10122: the editor closed. The panel goes back to its floating window, open where it was if it was still in the
   * sidebar (#10141), and the sidebar shows what it showed before, unless it was changed meanwhile.
   */
  returnPanelAside: () => void;
  /** Settings' setPanelPresentation. */
  setSettingsPresentation: (presentation: PanelPresentation) => void;
  /** Settings' setPanelFloatOpen. */
  setSettingsFloatOpen: (open: boolean) => void;
  /** Window `id` was (or stopped being) the last part of the app pressed or focused; in use, it comes to the front. */
  setFloatInUse: (id: FloatPanelId, inUse: boolean) => void;
  /** The floating section editor was opened or pressed: its window comes in front of the panels' windows (#10447). */
  raiseEditorFloat: () => void;
  /**
   * One panel per snap zone (#10024): any other open floating panel in `zone` leaves it for its free place. Prof. Mari
   * is not a panel here, so she keeps her dock beside them.
   */
  vacatePanelFloatZone: (keep: FloatPanelId, zone: SnapZone) => void;
  /** Settings' setFloatInUse. */
  setSettingsFloatInUse: (inUse: boolean) => void;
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
  setAgentPanelSort: (sort: ResourcePanelSort) => void;
  setLibraryManualOrder: (kind: string, order: { active: boolean; ids: string[] }) => void;
  openCharacterDetail: (
    id: string,
    options?: { preserveCharacterLibrary?: boolean; initialTab?: string; revealField?: string },
  ) => void;
  closeCharacterDetail: () => void;
  openLorebookDetail: (id: string, options?: { initialTab?: string; entryId?: string; field?: string }) => void;
  closeLorebookDetail: () => void;
  setLorebookLinkClipboard: (links: NonNullable<UIState["lorebookLinkClipboard"]>) => void;
  openPresetDetail: (id: string, options?: { initialTab?: string }) => void;
  closePresetDetail: () => void;
  openProfileDetail: (id: string) => void;
  closeProfileDetail: () => void;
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
  closeAgentCatalog: () => void;
  setAgentCatalogPage: (packageId: string | null) => void;
  openBotBrowser: () => void;
  /** The card browser on one card's page (its source and id, as `extensions.botBrowserSource` stores them). */
  openBotBrowserCard: (lookup: BotBrowserCardLookup) => void;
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
   * Shows the chat on opening one: closes the main surface as closeAllDetails does, except a section editor floating
   * over the chat (#10447), which stays and forgets where it would go back to, so closing it shows the new chat.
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
  setConversationAvatarShape: (v: ConversationAvatarShape) => void;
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
  /** Pins a Chat Settings section to Quick Access, or unpins it. */
  toggleChatSettingsQuickAccess: (id: string) => void;
  /** Swaps two pinned sections in Quick Access (a chip and the one beside it on screen). */
  swapChatSettingsQuickAccess: (id: string, otherId: string) => void;
  setConfirmBeforeDelete: (v: boolean) => void;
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
  setChatFontOpacity: (v: number) => void;
  setRoleplayReducedPaintEffects: (v: boolean) => void;
  setShowRoleplayThinkingInMessages: (v: boolean) => void;
  setKeepRoleplayThinkingExpanded: (v: boolean) => void;
  setGameTextEffectsEnabled: (v: boolean) => void;
  setRoleplayAvatarStyle: (v: RoleplayAvatarStyle) => void;
  setRoleplayAvatarScale: (v: number) => void;
  setRoleplayAvatarsScrollable: (v: boolean) => void;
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
  setCenterCompact: (v: boolean) => void;
  requestChatModeShortcut: (mode: ChatModeShortcut) => void;
  setOmnibarOpen: (open: boolean) => void;
  openOmnibarSettings: (controlId?: string | null, returnToSettings?: boolean) => void;
  closeOmnibarSettings: () => void;
  setMariPaneVisible: (visible: boolean) => void;
  setVisualTheme: (v: VisualTheme) => void;
  setConvoGradientField: (scheme: "dark" | "light", field: "from" | "to", value: string) => void;
  resetAppearanceSettings: () => void;
  setConvoNotificationSound: (v: boolean) => void;
  setRpNotificationSound: (v: boolean) => void;
  setGameNotificationSound: (v: boolean) => void;
  setNotificationSoundsOnlyWhenUnfocused: (v: boolean) => void;
  setNotificationPosition: (v: "top" | "bottom") => void;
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
  setChatHelpButtonHidden: (v: boolean) => void;
  dismissLinkApiBanner: () => void;
  dismissConnectionsUpgradeNote: () => void;
  toggleConnectionCollapsed: (id: string) => void;
  rememberModelPick: (pick: RecentModelPick) => void;
  setStarredModelOrder: (keys: string[]) => void;
  setMessageActionPins: (mode: MessageActionMode, ids: string[]) => void;
  setComposerMenuPins: (mode: ComposerMenuMode, pins: ComposerMenuModePins) => void;
  rememberSwitcherPane: (place: string, memory: SwitcherPaneMemory) => void;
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
    ...(panel && { rightPanelOpen: true, rightPanel: panel, sidebarOpen: false }),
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
export type ChatSettingsReturn = { chatId: string; section: string | null };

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

/**
 * The editors that can float over the chat: the section editors on EditorShell (#10447), and the Agent editor and the
 * feature agents' pages on their own header (#10454).
 */
const FLOATABLE_EDITOR_KEYS: readonly MainSurfaceKey[] = [
  "regexDetailId",
  "personaDetailId",
  "toolDetailId",
  "presetDetailId",
  "characterDetailId",
  "lorebookDetailId",
  "agentDetailId",
];

/** The surface in front is an editor that can float (#10447). */
export function isFloatableEditorOpen(state: MainSurfaceFields): boolean {
  const kind = mainSurfaceKind(state);
  return kind !== null && FLOATABLE_EDITOR_KEYS.includes(kind);
}

/**
 * A section editor floats over the chat (#10447): one is in front and floating is on, outside the phone layout
 * (`overlayShell`), where the editors stay a sheet.
 */
export function isEditorFloating(state: MainSurfaceFields & Pick<UIState, "editorFloat">, overlayShell: boolean) {
  return !overlayShell && state.editorFloat.presentation === "float" && isFloatableEditorOpen(state);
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

/**
 * Returns the subset of UI state that is synced to the server so it persists
 * across devices and browsers. Excludes device-local sizing and Send on Enter preferences,
 * legacy migration flags, auto-computed fields (userStatus), and items tracked
 * via their own server resources (custom themes).
 */
export function pickSyncedSettings(state: UIState) {
  return {
    libraryManualOrders: state.libraryManualOrders,
    showHomeBrowserAddressBar: state.showHomeBrowserAddressBar,
    compactAppHeader: state.compactAppHeader,
    fullWidthTopBar: state.fullWidthTopBar,
    chatSettingsInTopBar: state.chatSettingsInTopBar,
    worldStateInTopBar: state.worldStateInTopBar,
    hiddenHomeTabIds: state.hiddenHomeTabIds,
    homeTabOrder: state.homeTabOrder,
    sidebarOpen: state.sidebarOpen,
    sidebarWidth: state.sidebarWidth,
    characterListView: state.characterListView,
    rowSwipeTipDismissed: state.rowSwipeTipDismissed,
    rightPanelWidth: state.rightPanelWidth,
    sidebarSide: state.sidebarSide,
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
    appBackgroundColor: state.appBackgroundColor,
    appAccentColor: state.appAccentColor,
    reduceAmbientEffects: state.reduceAmbientEffects,
    reduceAmbientEffectsSetBy: state.reduceAmbientEffectsSetBy,
    diceRollsAsText: state.diceRollsAsText,
    uiStyleOverrides: state.uiStyleOverrides,
    uiStylePresets: state.uiStylePresets,
    chatBackground: state.chatBackground,
    defaultRoleplayBackground: state.defaultRoleplayBackground,
    chatBackgroundBlur: state.chatBackgroundBlur,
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
    conversationAvatarShape: state.conversationAvatarShape,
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
    chatSettingsQuickAccess: state.chatSettingsQuickAccess,
    confirmBeforeDelete: state.confirmBeforeDelete,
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
    omnibarSuggestionsEnabled: state.omnibarSuggestionsEnabled,
    mariPanelSortMode: state.mariPanelSortMode,
    omnibarAsideEnabled: state.omnibarAsideEnabled,
    omnibarAsideDisclosed: state.omnibarAsideDisclosed,
    omnibarAsideDelayMs: state.omnibarAsideDelayMs,
    mariEditViewMode: state.mariEditViewMode,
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
    editLastMessageOnArrowUp: state.editLastMessageOnArrowUp,
    editMessageOnDoubleClick: state.editMessageOnDoubleClick,
    contextMenusEnabled: state.contextMenusEnabled,
    contextMenuSurfaces: state.contextMenuSurfaces,
    summaryPopoverSettings: state.summaryPopoverSettings,
    scenePromptPreferences: state.scenePromptPreferences,
    chatFontColor: state.chatFontColor,
    defaultDialogueColor: state.defaultDialogueColor,
    chatChromeTextColor: state.chatChromeTextColor,
    chatFontOpacity: state.chatFontOpacity,
    showRoleplayThinkingInMessages: state.showRoleplayThinkingInMessages,
    keepRoleplayThinkingExpanded: state.keepRoleplayThinkingExpanded,
    gameTextEffectsEnabled: state.gameTextEffectsEnabled,
    // roleplayAvatarStyle and roleplayAvatarScale are device-only (screen width): omitted here, kept in partialize.
    roleplayAvatarsScrollable: state.roleplayAvatarsScrollable,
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
    visualTheme: state.visualTheme,
    convoGradient: state.convoGradient,
    weatherEffects: state.weatherEffects,
    hasCompletedOnboarding: state.hasCompletedOnboarding,
    firstStartLanguage: state.firstStartLanguage,
    chatHelpSeenModes: state.chatHelpSeenModes,
    chatHelpButtonHidden: state.chatHelpButtonHidden,
    aiIntroduction: state.aiIntroduction,
    linkApiBannerDismissed: state.linkApiBannerDismissed,
    connectionsUpgradeNoteDismissed: state.connectionsUpgradeNoteDismissed,
    connectionsCollapsed: state.connectionsCollapsed,
    starredModelOrder: state.starredModelOrder,
    messageActionPins: state.messageActionPins,
    composerMenuPins: state.composerMenuPins,
    showCostBadges: state.showCostBadges,
    connectionsGroupBy: state.connectionsGroupBy,
    connectionsPanelTab: state.connectionsPanelTab,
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
    notificationPosition: state.notificationPosition,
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

/** Where a panel opens on a computer: in the one sidebar, or as a floating window (#10004, #10021). */
export type PanelPresentation = "sidebar" | "float";

/**
 * The panels that can float (#10021, #10024, #10065). New ones go at the end: the order is each panel's step in the
 * first-float cascade, so a panel's first window keeps its place. Chats is not a `Panel` (it has the sidebar's own
 * state, `sidebarOpen`), so "in the sidebar" is asked through selectPanelInSidebar.
 */
export const FLOAT_PANEL_IDS = [
  "settings",
  "presets",
  "characters",
  "personas",
  "lorebooks",
  "connections",
  "agents",
  "chats",
] as const satisfies readonly (Panel | "chats")[];
export type FloatPanelId = (typeof FLOAT_PANEL_IDS)[number];
/** The section editors' one floating window, in the panels' stacking order (#10447). */
export const EDITOR_FLOAT_ID = "section-editor";
export type FloatStackId = FloatPanelId | typeof EDITOR_FLOAT_ID;

/** The connection editor's floating place (#10124): a snap float's place, saved on this device. */
export interface ConnectionEditorFloat {
  rect: FloatRect | null;
  zone: SnapZone | null;
  dockWidth: number | null;
}

const NO_CONNECTION_EDITOR_FLOAT: ConnectionEditorFloat = { rect: null, zone: null, dockWidth: null };

/** A saved place as it was stored, or no place: anything malformed opens where a first window does. */
export function normalizeConnectionEditorFloat(value: unknown): ConnectionEditorFloat {
  if (!value || typeof value !== "object") return NO_CONNECTION_EDITOR_FLOAT;
  const saved = value as Partial<Record<keyof ConnectionEditorFloat, unknown>>;
  return {
    rect: normalizeFloatRect(saved.rect),
    zone: isSnapZone(saved.zone) ? saved.zone : null,
    dockWidth:
      typeof saved.dockWidth === "number" && Number.isFinite(saved.dockWidth) && saved.dockWidth > 0
        ? Math.round(saved.dockWidth)
        : null,
  };
}

/** A section editor shows as a full page in the main pane or floats over the chat (#10447). */
export type EditorPresentation = "page" | "float";

/** The section editors' presentation and their one floating window's place (#10447). */
export interface EditorFloat extends ConnectionEditorFloat {
  presentation: EditorPresentation;
}

const NO_EDITOR_FLOAT: EditorFloat = { presentation: "page", ...NO_CONNECTION_EDITOR_FLOAT };

/** As stored, or a full page with no place: anything malformed opens the way a first editor does. */
export function normalizeEditorFloat(value: unknown): EditorFloat {
  const place = normalizeConnectionEditorFloat(value);
  const presentation = (value as { presentation?: unknown } | null | undefined)?.presentation;
  return { presentation: presentation === "float" ? "float" : "page", ...place };
}

export function isFloatPanel(panel: unknown): panel is FloatPanelId {
  return (FLOAT_PANEL_IDS as readonly unknown[]).includes(panel);
}

/** A floating panel's presentation and place on this device. */
export interface PanelFloat {
  presentation: PanelPresentation;
  /** Its free rectangle, in CSS px; null until first moved or resized. */
  rect: FloatRect | null;
  /** The snap zone it floats in, if any; it wins over the free rectangle. */
  zone: SnapZone | null;
  /** Its side dock's width in CSS px, once resized there; null is the default. */
  dockWidth: number | null;
}

/** A panel with no saved entry: in the sidebar, never placed. One object, so selectors stay stable. */
export const SIDEBAR_PANEL_FLOAT: PanelFloat = Object.freeze({
  presentation: "sidebar",
  rect: null,
  zone: null,
  dockWidth: null,
});

/** Floating panels need a computer-sized screen, like Prof. Mari's (#10004). */
export const PANEL_FLOAT_MEDIA = LG_UP_QUERY;

/**
 * Panels float on a computer-wide screen that is not in the phone shell: there the sidebar is a full-screen sheet,
 * and the panels stay in it (the same decision AppShell makes, isMobileShellViewport).
 */
export function isPanelFloatAvailable(): boolean {
  return matchesMediaQuery(PANEL_FLOAT_MEDIA) && !isMobileShellViewport();
}

export function selectPanelFloat(state: Pick<UIState, "panelFloats">, id: FloatPanelId): PanelFloat {
  return state.panelFloats[id] ?? SIDEBAR_PANEL_FLOAT;
}

export function selectPanelFloatOpen(state: Pick<UIState, "panelFloatOpen">, id: FloatPanelId): boolean {
  return state.panelFloatOpen[id] === true;
}

/**
 * The panels whose windows step aside while an editor opened from them is open: the libraries (#10122), Connections
 * for a model's editor (#10124) and Agents for an agent's editor or the agent catalog (#10141).
 */
export type AsidePanelId = "characters" | "personas" | "lorebooks" | "presets" | "connections" | "agents";

export interface PanelAside {
  id: AsidePanelId;
  /** The main-surface stack's length when the editor opened: going Back past it closes the editor. */
  depth: number;
  /** What the sidebar showed before the window stepped in. */
  before: { rightPanelOpen: boolean; rightPanel: Panel; sidebarOpen: boolean };
  /**
   * The sidebar showed something else at some point while it was aside (another panel, Chats, closed), even if it is
   * back on this panel now. A second library stepping aside then remembers the sidebar as it is, not `before`.
   */
  sidebarChanged?: boolean;
}

/** A store change that takes the sidebar from the panel aside marks it changed for good. Applied to every `set`. */
function markAsideSidebarChange(state: UIState, patch: Partial<UIState>): Partial<UIState> {
  const aside = "panelAside" in patch ? patch.panelAside : state.panelAside;
  if (!aside || aside.sidebarChanged) return patch;
  if (selectPanelInSidebar({ ...state, ...patch }, aside.id)) return patch;
  return { ...patch, panelAside: { ...aside, sidebarChanged: true } };
}

/** #10122: the editor a panel stepped aside for has closed (Back past it, or no editor left). */
export function selectPanelAsideDone(
  state: Pick<UIState, "panelAside" | "mainSurfaceHistory" | MainSurfaceKey | "cardLibraryKind">,
): boolean {
  const aside = state.panelAside;
  return !!aside && (!mainSurfaceKind(state) || state.mainSurfaceHistory.length < aside.depth);
}

/** True when the panel opens as its floating window on this screen. */
function panelFloats(state: Pick<UIState, "panelFloats">, id: FloatPanelId): boolean {
  return selectPanelFloat(state, id).presentation === "float" && isPanelFloatAvailable();
}

type SidebarPick = Pick<UIState, "rightPanelOpen" | "rightPanel" | "sidebarOpen" | "sidebarHiddenForFight">;

/** The panel shows in the one sidebar: Chats while the chat list is drawn there, any other panel as its panel. */
export function selectPanelInSidebar(state: SidebarPick, id: FloatPanelId): boolean {
  return id === "chats" ? selectSidebarShown(state) : state.rightPanelOpen && state.rightPanel === id;
}

/** The panel is showing, in the sidebar or in its floating window. */
export function selectPanelShown(state: SidebarPick & Pick<UIState, "panelFloatOpen">, id: FloatPanelId): boolean {
  return selectPanelInSidebar(state, id) || selectPanelFloatOpen(state, id);
}

/** Settings is showing, in the sidebar or in its floating window (#10004). */
export function selectSettingsShown(state: SidebarPick & Pick<UIState, "panelFloatOpen">): boolean {
  return selectPanelShown(state, "settings");
}

/**
 * The floating panel you are using, while its window is open (#10004, #10021). A floating window stays open beside
 * your work, so it counts only while it was the last thing you pressed or focused: click into the chat and Prof.
 * Mari follows you there. It sits in front of an open editor; the sidebar's panels do not.
 */
/**
 * A floating panel's z-index (#10024): the one in front at `base`, each one behind it a step lower. The panels stay
 * under the app's other floating windows (they start one above `base`) and under Prof. Mari's window. A panel docked
 * at a side sits below every free one, so a free window can float over it like over the sidebar (#10047); with one
 * panel per side, docked ones never overlap each other.
 */
export function selectFloatZIndex(
  state: Pick<UIState, "floatStack" | "panelFloats">,
  id: FloatPanelId,
  base: number,
): number {
  const zone = selectPanelFloat(state, id).zone;
  if (zone === "left" || zone === "right") return base - FLOAT_PANEL_IDS.length - 1;
  const index = state.floatStack.indexOf(id);
  return index < 0 ? base - FLOAT_PANEL_IDS.length : base - (state.floatStack.length - 1 - index);
}

/** The floating section editor's z-index: in the panels' stack like a free panel window, last pressed in front. */
export function selectEditorFloatZIndex(state: Pick<UIState, "floatStack">, base: number): number {
  const index = state.floatStack.indexOf(EDITOR_FLOAT_ID);
  return index < 0 ? base : base - (state.floatStack.length - 1 - index);
}

export function selectFloatInFront(state: Pick<UIState, "floatInUse" | "panelFloatOpen">): FloatPanelId | null {
  return state.floatInUse && selectPanelFloatOpen(state, state.floatInUse) ? state.floatInUse : null;
}

/**
 * The panel is where you are, for Prof. Mari's sense of the screen: shown in the sidebar, like every sidebar panel,
 * or its floating window is the one you are using (selectFloatInFront).
 */
export function selectPanelInView(
  state: SidebarPick & Pick<UIState, "panelFloatOpen" | "floatInUse">,
  id: FloatPanelId,
): boolean {
  return selectPanelInSidebar(state, id) || selectFloatInFront(state) === id;
}

/** Settings is where you are (selectPanelInView). */
export function selectSettingsInView(state: SidebarPick & Pick<UIState, "panelFloatOpen" | "floatInUse">): boolean {
  return selectPanelInView(state, "settings");
}

/**
 * Whether the chat list is drawn: the player's choice, unless a fight on a board has it hidden. Chats shares the one
 * sidebar with the other panels, so an open panel is drawn in its place.
 */
export function selectSidebarShown(state: Pick<UIState, "sidebarOpen" | "sidebarHiddenForFight" | "rightPanelOpen">) {
  return state.sidebarOpen && !state.sidebarHiddenForFight && !state.rightPanelOpen;
}

/** Whether the one sidebar is open, on Chats or on a panel. */
export function selectOneSidebarOpen(state: Pick<UIState, "sidebarOpen" | "sidebarHiddenForFight" | "rightPanelOpen">) {
  return state.rightPanelOpen || selectSidebarShown(state);
}

/**
 * Whether the Home surface (Home page or an open Home browser experience) is visible and uncovered.
 * Shared by TopBar and HomeBrowserHub so the compact header host and its app menu stay in lockstep.
 */
export function selectIsHomeSurfaceVisible(
  state: Pick<
    UIState,
    | "sidebarOpen"
    | "sidebarHiddenForFight"
    | "rightPanelOpen"
    | "characterDetailId"
    | "lorebookDetailId"
    | "presetDetailId"
    | "profileDetailId"
    | "connectionDetailId"
    | "agentDetailId"
    | "toolDetailId"
    | "personaDetailId"
    | "regexDetailId"
    | "botBrowserOpen"
    | "gameAssetsBrowserOpen"
    | "characterLibraryOpen"
    | "agentCatalogOpen"
    | "noodleOpen"
    | "spatialMapDetailChatId"
  >,
  activeChatId: string | null,
  mobileOverlayMode: boolean,
): boolean {
  const isMobileOverlayActive = mobileOverlayMode && (selectSidebarShown(state) || state.rightPanelOpen);
  return (
    !activeChatId &&
    !isMobileOverlayActive &&
    !state.characterDetailId &&
    !state.lorebookDetailId &&
    !state.presetDetailId &&
    !state.profileDetailId &&
    !state.connectionDetailId &&
    !state.agentDetailId &&
    !state.toolDetailId &&
    !state.personaDetailId &&
    !state.regexDetailId &&
    !state.botBrowserOpen &&
    !state.gameAssetsBrowserOpen &&
    !state.characterLibraryOpen &&
    !state.agentCatalogOpen &&
    !state.noodleOpen &&
    !state.spatialMapDetailChatId
  );
}

/** The one sidebar's width: both stored widths are kept equal, the panel's first as it always was. */
export function selectSharedSidebarWidth(state: Pick<UIState, "sidebarWidth" | "rightPanelWidth">) {
  return Math.max(
    SHARED_SIDEBAR_WIDTH_MIN,
    Math.min(SHARED_SIDEBAR_WIDTH_MAX, state.rightPanelWidth || state.sidebarWidth),
  );
}

/** A copy of the panels' places with one panel's entry changed. */
function patchPanelFloat(
  state: Pick<UIState, "panelFloats">,
  id: FloatPanelId,
  patch: Partial<PanelFloat>,
): Pick<UIState, "panelFloats"> {
  return { panelFloats: { ...state.panelFloats, [id]: { ...selectPanelFloat(state, id), ...patch } } };
}

/** Settings' place before #10021, one flat key each; read once into its entry, then dropped. */
const LEGACY_SETTINGS_FLOAT_KEYS = [
  "settingsPresentation",
  "settingsFloatRect",
  "settingsFloatZone",
  "settingsFloatDockWidth",
] as const;

/** The saved panel places, checked field by field; Settings' older flat keys fill its entry if it has none. */
function normalizePanelFloats(persisted: Record<string, unknown>): Partial<Record<FloatPanelId, PanelFloat>> {
  const saved =
    persisted.panelFloats && typeof persisted.panelFloats === "object"
      ? (persisted.panelFloats as Record<string, unknown>)
      : {};
  const legacySettings =
    persisted.settingsPresentation === undefined
      ? undefined
      : {
          presentation: persisted.settingsPresentation,
          rect: persisted.settingsFloatRect,
          zone: persisted.settingsFloatZone,
          dockWidth: persisted.settingsFloatDockWidth,
        };
  const result: Partial<Record<FloatPanelId, PanelFloat>> = {};
  for (const id of FLOAT_PANEL_IDS) {
    const raw = saved[id] ?? (id === "settings" ? legacySettings : undefined);
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as Record<string, unknown>;
    result[id] = {
      presentation: entry.presentation === "float" ? "float" : "sidebar",
      rect: normalizeFloatRect(entry.rect),
      zone: isSnapZone(entry.zone) ? entry.zone : null,
      dockWidth: typeof entry.dockWidth === "number" && Number.isFinite(entry.dockWidth) ? entry.dockWidth : null,
    };
  }
  return result;
}

/**
 * #10122: the store as returnPanelAside leaves it. The panel that stepped aside goes back to its floating window at its
 * place, open again while it was still in the sidebar (#10141), and the sidebar shows what it showed before, unless it
 * was changed meanwhile.
 */
function asideReturned(s: UIState): Partial<UIState> {
  const aside = s.panelAside;
  if (!aside) return {};
  // Floated again meanwhile (its Float button or a pull): it is already a window.
  if (selectPanelFloat(s, aside.id).presentation !== "sidebar") return { panelAside: null };
  // Still on the list, it comes back where you had it, open (#10141: no closing it for you). Put away meanwhile
  // (another panel, Chats or a closed sidebar in its place), it stays a closed window: you put it away yourself.
  const inSidebar = selectPanelInSidebar(s, aside.id);
  const back = {
    ...patchPanelFloat(s, aside.id, { presentation: "float" }),
    panelFloatOpen: { ...s.panelFloatOpen, [aside.id]: inSidebar },
    panelAside: null,
  };
  // The sidebar shows something else now: it stays as it is. Still on the list, even after a switch away and back,
  // the sidebar is cleaned up: it shows what it showed before, or closes (#10122).
  if (!inSidebar) return back;
  const { before } = aside;
  // What it showed may float by now; then the sidebar closes instead of showing it twice.
  const panelBack =
    before.rightPanelOpen &&
    !(isFloatPanel(before.rightPanel) && selectPanelFloat(s, before.rightPanel).presentation === "float");
  const chatsBack = before.sidebarOpen && selectPanelFloat(s, "chats").presentation !== "float";
  return { ...back, rightPanelOpen: panelBack, rightPanel: before.rightPanel, sidebarOpen: chatsBack };
}

export function pickPersistedUIState(current: UIState) {
  // A library stepped aside for an editor is saved as it will be once that editor closes, so a reload meanwhile does
  // not turn its window into a sidebar panel.
  const state: UIState = current.panelAside ? { ...current, ...asideReturned(current) } : current;
  return {
    connectionTestFailures: state.connectionTestFailures,
    showHomeBrowserAddressBar: state.showHomeBrowserAddressBar,
    compactAppHeader: state.compactAppHeader,
    fullWidthTopBar: state.fullWidthTopBar,
    chatSettingsInTopBar: state.chatSettingsInTopBar,
    worldStateInTopBar: state.worldStateInTopBar,
    hiddenHomeTabIds: state.hiddenHomeTabIds,
    homeTabOrder: state.homeTabOrder,
    sidebarOpen: state.sidebarOpen,
    sidebarWidth: state.sidebarWidth,
    characterListView: state.characterListView,
    rowSwipeTipDismissed: state.rowSwipeTipDismissed,
    // A floating panel never reopens as the sidebar: after a narrow-screen fallback it would come back docked.
    rightPanelOpen:
      state.rightPanelOpen &&
      !(isFloatPanel(state.rightPanel) && selectPanelFloat(state, state.rightPanel).presentation === "float"),
    rightPanelWidth: state.rightPanelWidth,
    rightPanel: state.rightPanel,
    sidebarSide: state.sidebarSide,
    settingsTab: state.settingsTab,
    settingsShowAll: state.settingsShowAll,
    characterDetailId: state.characterDetailId,
    lorebookDetailId: state.lorebookDetailId,
    presetDetailId: state.presetDetailId,
    // An unsaved `new:<mode>` profile has no draft behind it after a reload; only saved ids restore.
    profileDetailId: state.profileDetailId?.startsWith("new:") ? null : state.profileDetailId,
    connectionDetailId: state.connectionDetailId,
    agentDetailId: state.agentDetailId,
    toolDetailId: state.toolDetailId,
    personaDetailId: state.personaDetailId,
    regexDetailId: state.regexDetailId,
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
    appBackgroundColor: state.appBackgroundColor,
    appAccentColor: state.appAccentColor,
    appAccentPulseMode: state.appAccentPulseMode,
    appAccentRgbMode: state.appAccentRgbMode,
    tintMenus: state.tintMenus,
    customCursorEnabled: state.customCursorEnabled,
    reduceAmbientEffects: state.reduceAmbientEffects,
    reduceAmbientEffectsSetBy: state.reduceAmbientEffectsSetBy,
    diceRollsAsText: state.diceRollsAsText,
    uiStyleOverrides: state.uiStyleOverrides,
    uiStylePresets: state.uiStylePresets,
    mariPanelSortMode: state.mariPanelSortMode,
    omnibarAsideEnabled: state.omnibarAsideEnabled,
    omnibarAsideDisclosed: state.omnibarAsideDisclosed,
    omnibarAsideDelayMs: state.omnibarAsideDelayMs,
    mariEditViewMode: state.mariEditViewMode,
    mariFloating: state.mariFloating,
    mariFloatRect: state.mariFloatRect,
    mariFloatZone: state.mariFloatZone,
    mariFloatDockWidth: state.mariFloatDockWidth,
    connectionEditorFloat: state.connectionEditorFloat,
    editorFloat: state.editorFloat,
    panelFloats: state.panelFloats,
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
    conversationBackgroundImageOpacity: state.conversationBackgroundImageOpacity,
    fontSize: state.fontSize,
    language: state.language,
    chatFontSize: state.chatFontSize,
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
    conversationAvatarShape: state.conversationAvatarShape,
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
    chatSettingsQuickAccess: state.chatSettingsQuickAccess,
    confirmBeforeDelete: state.confirmBeforeDelete,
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
    editLastMessageOnArrowUp: state.editLastMessageOnArrowUp,
    editMessageOnDoubleClick: state.editMessageOnDoubleClick,
    contextMenusEnabled: state.contextMenusEnabled,
    contextMenuSurfaces: state.contextMenuSurfaces,
    summaryPopoverSettings: state.summaryPopoverSettings,
    scenePromptPreferences: state.scenePromptPreferences,
    chatFontColor: state.chatFontColor,
    defaultDialogueColor: state.defaultDialogueColor,
    chatChromeTextColor: state.chatChromeTextColor,
    chatFontOpacity: state.chatFontOpacity,
    roleplayReducedPaintEffects: state.roleplayReducedPaintEffects,
    showRoleplayThinkingInMessages: state.showRoleplayThinkingInMessages,
    keepRoleplayThinkingExpanded: state.keepRoleplayThinkingExpanded,
    gameTextEffectsEnabled: state.gameTextEffectsEnabled,
    // This device only: pickSyncedSettings leaves them out.
    roleplayAvatarStyle: state.roleplayAvatarStyle,
    roleplayAvatarScale: state.roleplayAvatarScale,
    roleplayAvatarsScrollable: state.roleplayAvatarsScrollable,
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
    chatHelpButtonHidden: state.chatHelpButtonHidden,
    aiIntroduction: state.aiIntroduction,
    linkApiBannerDismissed: state.linkApiBannerDismissed,
    connectionsUpgradeNoteDismissed: state.connectionsUpgradeNoteDismissed,
    connectionsCollapsed: state.connectionsCollapsed,
    starredModelOrder: state.starredModelOrder,
    messageActionPins: state.messageActionPins,
    composerMenuPins: state.composerMenuPins,
    // This device only: pickSyncedSettings leaves them out.
    recentModelPicks: state.recentModelPicks,
    switcherPanes: state.switcherPanes,
    showCostBadges: state.showCostBadges,
    connectionsGroupBy: state.connectionsGroupBy,
    connectionsPanelTab: state.connectionsPanelTab,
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
    notificationPosition: state.notificationPosition,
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
        const apply = () => setState(markAsideSidebarChange(get(), patch));
        if (!deferEditorLeave(state, patch, apply)) apply();
      };
      return {
        settingsSyncReady: false,
        showHomeBrowserAddressBar: true,
        compactAppHeader: false,
        fullWidthTopBar: false,
        chatSettingsInTopBar: false,
        worldStateInTopBar: false,
        hiddenHomeTabIds: [],
        homeTabOrder: [],
        setHomeTabOrder: (ids) => set({ homeTabOrder: normalizePanelStringArray(ids) }),
        toggleHomeTabPin: (id) =>
          set((state) => ({
            hiddenHomeTabIds: state.hiddenHomeTabIds.includes(id)
              ? state.hiddenHomeTabIds.filter((hiddenId) => hiddenId !== id)
              : normalizePanelStringArray([...state.hiddenHomeTabIds, id]),
          })),
        setCompactAppHeader: (compactAppHeader) => set({ compactAppHeader }),
        setFullWidthTopBar: (fullWidthTopBar) => set({ fullWidthTopBar }),
        setChatSettingsInTopBar: (chatSettingsInTopBar) => set({ chatSettingsInTopBar }),
        setWorldStateInTopBar: (worldStateInTopBar) => set({ worldStateInTopBar }),
        sidebarOpen: true,
        sidebarHiddenForFight: false,
        sidebarWidth: 320,
        characterListView: "list",
        rowSwipeTipDismissed: false,
        rightPanelOpen: false,
        rightPanelWidth: 320,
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
        settingsShowAll: false,
        connectionsPanelPage: null,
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
        modal: null,
        advancedMemoryRequest: null,
        theme: "dark" as const,
        appBackgroundColor: "",
        appAccentColor: "",
        appAccentPulseMode: getDefaultAppAccentPulseMode(),
        appAccentRgbMode: false,
        tintMenus: false,
        customCursorEnabled: true,
        reduceAmbientEffects: false,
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
        mariFloating: false,
        mariFloatRect: null,
        mariFloatZone: null,
        mariFloatDockWidth: null,
        connectionEditorFloat: NO_CONNECTION_EDITOR_FLOAT,
        editorFloat: NO_EDITOR_FLOAT,
        floatDocks: {},
        topbarNeed: 0,
        panelFloats: {},
        panelFloatOpen: {},
        panelAside: null,
        floatInUse: null,
        floatStack: [],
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
        conversationAvatarShape: "circle" as ConversationAvatarShape,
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
        showQuickRepliesMenu: false,
        showQuickReplyPostOnly: true,
        showQuickReplyGuide: true,
        showQuickReplyImpersonate: true,
        customQuickReplies: [],
        chatSettingsExpandedSections: {},
        chatSettingsQuickAccess: [],
        confirmBeforeDelete: true,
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
        chatFontOpacity: 90,
        roleplayReducedPaintEffects: false,
        showRoleplayThinkingInMessages: false,
        keepRoleplayThinkingExpanded: false,
        gameTextEffectsEnabled: true,
        roleplayAvatarStyle: "circles" as RoleplayAvatarStyle,
        roleplayAvatarScale: 1,
        roleplayAvatarsScrollable: false,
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
        visualTheme: "default" as VisualTheme,
        convoGradient: DEFAULT_CONVO_GRADIENT,
        convoNotificationSound: true,
        rpNotificationSound: true,
        gameNotificationSound: true,
        notificationSoundsOnlyWhenUnfocused: false,
        notificationPosition: "top",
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
        chatHelpButtonHidden: false,
        aiIntroduction: null,
        linkApiBannerDismissed: false,
        connectionsUpgradeNoteDismissed: false,
        connectionsCollapsed: [],
        recentModelPicks: [],
        starredModelOrder: [],
        messageActionPins: normalizeMessageActionPins(DEFAULT_MESSAGE_ACTION_PINS),
        composerMenuPins: normalizeComposerMenuPins(DEFAULT_COMPOSER_MENU_PINS),
        switcherPanes: {},
        showCostBadges: true,
        connectionsGroupBy: "connection",
        connectionsPanelTab: "accounts" as ConnectionsPanelTab,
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

        // Impersonate settings defaults
        impersonatePromptTemplate: "",
        activeImpersonatePromptTemplateId: null,
        impersonateCyoaChoices: false,
        addCyoaChoicesToMessage: false,
        impersonatePresetId: null,
        impersonateBlockAgents: false,
        impersonatePublicFaces: false,
        impersonateResult: "post",

        // Chats and the panels share one sidebar: opening Chats takes the place of an open panel.
        toggleSidebar: () =>
          set((s) => {
            // Chats set to float opens and closes its window instead, like a floating panel's button (#10065).
            if (panelFloats(s, "chats"))
              return { panelFloatOpen: { ...s.panelFloatOpen, chats: !selectPanelFloatOpen(s, "chats") } };
            const sidebarOpen = !selectSidebarShown(s);
            dismissChatFloatingUiForMobilePanel(sidebarOpen);
            return {
              sidebarOpen,
              sidebarHiddenForFight: false,
              ...(sidebarOpen ? { rightPanelOpen: false } : {}),
            };
          }),
        setSidebarOpen: (open) => {
          // Opening Chats while it floats opens its window (#10065); closing only closes the sidebar's list, as
          // closeRightPanel leaves a floating panel's window alone.
          if (open && panelFloats(get(), "chats")) {
            get().setPanelFloatOpen("chats", true);
            return;
          }
          dismissChatFloatingUiForMobilePanel(open);
          set({ sidebarOpen: open, sidebarHiddenForFight: false, ...(open ? { rightPanelOpen: false } : {}) });
        },
        hideSidebarForFight: (hidden) => set({ sidebarHiddenForFight: hidden }),
        setCharacterListView: (characterListView) => set({ characterListView }),
        dismissRowSwipeTip: () => set({ rowSwipeTipDismissed: true }),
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

        // A panel takes the place of Chats in the one sidebar.
        openRightPanel: (panel) =>
          set((s) => {
            // A panel set to float opens its window instead; the sidebar keeps whatever it shows (#10004).
            if (isFloatPanel(panel) && panelFloats(s, panel))
              return { panelFloatOpen: { ...s.panelFloatOpen, [panel]: true } };
            dismissChatFloatingUiForMobilePanel(true);
            return { rightPanelOpen: true, rightPanel: panel, sidebarOpen: false, sidebarHiddenForFight: false };
          }),
        // Device pages live inside the Connections panel, not on the connection editor surface, so they open here.
        openConnectionsPanelPage: (key) =>
          set((state) => {
            dismissChatFloatingUiForMobilePanel(true);
            const baseKey = key.split("#")[0];
            const nextTab: ConnectionsPanelTab =
              baseKey === "jobs"
                ? "jobs"
                : baseKey?.startsWith("device:")
                  ? "builtin"
                  : baseKey === "other"
                    ? "accounts"
                    : state.connectionsPanelTab;
            return {
              rightPanelOpen: true,
              rightPanel: "connections" as Panel,
              sidebarOpen: false,
              sidebarHiddenForFight: false,
              connectionsPanelTab: nextTab,
              connectionsPanelPage: key,
            };
          }),
        clearConnectionsPanelPage: () => set({ connectionsPanelPage: null }),
        // Chats and a panel share the sidebar, so closing the panel closes it, even when a synced sidebarOpen from an
        // older client or another device arrived beside the panel.
        closeRightPanel: () => set((s) => (s.rightPanelOpen ? { rightPanelOpen: false, sidebarOpen: false } : {})),
        toggleRightPanel: (panel) =>
          set((s) => {
            if (isFloatPanel(panel) && panelFloats(s, panel))
              return { panelFloatOpen: { ...s.panelFloatOpen, [panel]: !selectPanelFloatOpen(s, panel) } };
            if (s.rightPanelOpen && s.rightPanel === panel) return { rightPanelOpen: false, sidebarOpen: false };
            dismissChatFloatingUiForMobilePanel(true);
            return { rightPanelOpen: true, rightPanel: panel, sidebarOpen: false, sidebarHiddenForFight: false };
          }),

        setSettingsTab: (tab) => set({ settingsTab: tab }),
        setSettingsShowAll: (showAll) => set({ settingsShowAll: showAll }),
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
        openModal: (type, props) => set({ modal: { type, props } }),
        closeModal: () => set({ modal: null }),
        setAdvancedMemoryRequest: (advancedMemoryRequest) => set({ advancedMemoryRequest }),
        setTheme: (theme) => set({ theme }),
        saveUiStyleOverride: (target, override) =>
          set((state) => {
            const next = { ...state.uiStyleOverrides };
            const clean = normalizeUiStyleOverride(override);
            if (clean) next[target] = clean;
            else delete next[target];
            // A legacy Background Color the Whole app part could not hold goes once that part is reset or
            // gets a background of its own; nothing else can clear it now that its setting is gone.
            const dropLegacy = target === "app" && (!clean || clean.background);
            return dropLegacy ? { uiStyleOverrides: next, appBackgroundColor: "" } : { uiStyleOverrides: next };
          }),
        resetUiStyleOverrides: () => set({ uiStyleOverrides: {}, uiStylePreview: null, appBackgroundColor: "" }),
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
            return preset
              ? { uiStyleOverrides: { ...preset.overrides }, uiStylePreview: null, appBackgroundColor: "" }
              : {};
          }),
        deleteUiStylePreset: (id) =>
          set((state) => ({ uiStylePresets: state.uiStylePresets.filter((preset) => preset.id !== id) })),
        setUiStylePickMode: (uiStylePickMode) => set({ uiStylePickMode }),
        setUiStyleSelectedTarget: (uiStyleSelectedTarget) => set({ uiStyleSelectedTarget }),
        setUiStylePreview: (uiStylePreview) => set({ uiStylePreview }),
        setAppAccentColor: (color) => set({ appAccentColor: normalizeAppAccentColor(color) }),
        setAppAccentPulseMode: (enabled) => set({ appAccentPulseMode: enabled }),
        setAppAccentRgbMode: (enabled) => set({ appAccentRgbMode: enabled }),
        setTintMenus: (enabled) => set({ tintMenus: enabled }),
        setCustomCursorEnabled: (enabled) => set({ customCursorEnabled: enabled }),
        setReduceAmbientEffects: (enabled) => set((state) => reducedEffectsByHand(state, enabled)),
        setDiceRollsAsText: (enabled) => set({ diceRollsAsText: enabled }),
        setMariPanelSortMode: (mode) => set({ mariPanelSortMode: mode }),
        setOmnibarAsideEnabled: (enabled) => set({ omnibarAsideEnabled: enabled }),
        setOmnibarAsideDisclosed: (disclosed) => set({ omnibarAsideDisclosed: disclosed }),
        setOmnibarAsideDelayMs: (delayMs) => set({ omnibarAsideDelayMs: delayMs }),
        setMariEditViewMode: (mode) => set({ mariEditViewMode: mode }),
        setMariFloating: (floating) => set({ mariFloating: floating }),
        setMariFloatPlace: (rect, zone) => set({ mariFloatRect: rect, mariFloatZone: zone }),
        setMariFloatDockWidth: (width) =>
          set({ mariFloatDockWidth: typeof width === "number" && Number.isFinite(width) ? Math.round(width) : null }),
        setConnectionEditorFloatPlace: (rect, zone) =>
          set((s) => ({ connectionEditorFloat: { ...s.connectionEditorFloat, rect, zone } })),
        setConnectionEditorFloatDockWidth: (width) =>
          set((s) => ({
            connectionEditorFloat: {
              ...s.connectionEditorFloat,
              dockWidth: typeof width === "number" && Number.isFinite(width) ? Math.round(width) : null,
            },
          })),
        setEditorPresentation: (presentation) => set((s) => ({ editorFloat: { ...s.editorFloat, presentation } })),
        setEditorFloatPlace: (rect, zone) => set((s) => ({ editorFloat: { ...s.editorFloat, rect, zone } })),
        setEditorFloatDockWidth: (width) =>
          set((s) => ({
            editorFloat: {
              ...s.editorFloat,
              dockWidth: typeof width === "number" && Number.isFinite(width) ? Math.round(width) : null,
            },
          })),
        setPanelPresentation: (id, presentation) =>
          set((s) => {
            if (presentation === "float") {
              const fromSidebar = selectPanelInSidebar(s, id);
              return {
                // #10224: it pops out as a free window, where it was last left free or at its start place
                // (PanelFloatHosts). Docked at a side, where the sidebar was, it would look as if nothing happened.
                ...patchPanelFloat(s, id, { presentation: "float", zone: null }),
                panelFloatOpen: { ...s.panelFloatOpen, [id]: true },
                ...(fromSidebar &&
                  (id === "chats" ? { sidebarOpen: false } : { rightPanelOpen: false, sidebarOpen: false })),
              };
            }
            dismissChatFloatingUiForMobilePanel(true);
            return {
              ...patchPanelFloat(s, id, { presentation: "sidebar" }),
              panelFloatOpen: { ...s.panelFloatOpen, [id]: false },
              // Chats goes back to the sidebar as the chat list, which an open panel would cover.
              ...(id === "chats"
                ? { rightPanelOpen: false, sidebarOpen: true }
                : { rightPanelOpen: true, rightPanel: id as Panel, sidebarOpen: false }),
              sidebarHiddenForFight: false,
            };
          }),
        setPanelFloatOpen: (id, open) =>
          set((s) =>
            selectPanelFloatOpen(s, id) === open ? s : { panelFloatOpen: { ...s.panelFloatOpen, [id]: open } },
          ),
        closeFloatingPanels: (aside) =>
          set((s) => {
            // A docked editor stays through Home, and the library that stepped aside for it stays in the sidebar.
            const returned = mainSurfaceKey(s) === null ? asideReturned(s) : {};
            const next = { ...s, ...returned };
            // Docked windows (left, right, full) are part of the layout, like the sidebar: Home keeps them, and the
            // library that was in the sidebar for the editor Home closed. Closing it under its flight back left a
            // window drawn that took no clicks.
            const panelFloatOpen: UIState["panelFloatOpen"] = {};
            for (const id of FLOAT_PANEL_IDS) {
              const float = selectPanelFloat(next, id);
              if (!selectPanelFloatOpen(next, id) || float.presentation !== "float") continue;
              if (float.zone !== null || id === aside) panelFloatOpen[id] = true;
            }
            return { ...returned, panelFloatOpen };
          }),
        setPanelFloatPlace: (id, rect, zone) => set((s) => patchPanelFloat(s, id, { rect, zone })),
        setPanelFloatDockWidth: (id, width) =>
          set((s) =>
            patchPanelFloat(s, id, {
              dockWidth: typeof width === "number" && Number.isFinite(width) ? Math.round(width) : null,
            }),
          ),
        putPanelAway: (id) =>
          set((s) => ({
            ...patchPanelFloat(s, id, { presentation: "sidebar" }),
            panelFloatOpen: { ...s.panelFloatOpen, [id]: false },
          })),
        stepPanelAside: (id) =>
          set((s) => {
            const { zone } = selectPanelFloat(s, id);
            const docked = zone === "left" || zone === "right";
            if (!panelFloats(s, id) || !selectPanelFloatOpen(s, id) || docked || !mainSurfaceKind(s)) return s;
            const previous = s.panelAside;
            // A library already aside for an earlier editor goes back to being a closed window, in the same map.
            const floats =
              previous && previous.id !== id ? patchPanelFloat(s, previous.id, { presentation: "float" }) : s;
            return {
              ...patchPanelFloat(floats, id, { presentation: "sidebar" }),
              panelFloatOpen: { ...s.panelFloatOpen, [id]: false },
              rightPanelOpen: true,
              rightPanel: id as Panel,
              sidebarOpen: false,
              sidebarHiddenForFight: false,
              panelAside: {
                id,
                depth: s.mainSurfaceHistory.length,
                // The sidebar from before the first library stepped aside, unless it was changed since: then the one now.
                before:
                  previous && !previous.sidebarChanged
                    ? previous.before
                    : { rightPanelOpen: s.rightPanelOpen, rightPanel: s.rightPanel, sidebarOpen: s.sidebarOpen },
              },
            };
          }),
        returnPanelAside: () => set((s) => (s.panelAside ? asideReturned(s) : s)),
        setSettingsPresentation: (presentation) => get().setPanelPresentation("settings", presentation),
        setSettingsFloatOpen: (open) => get().setPanelFloatOpen("settings", open),
        setFloatInUse: (id, inUse) =>
          set((s) => {
            if (!inUse) return s.floatInUse === id ? { floatInUse: null } : s;
            const front = s.floatStack.at(-1) === id;
            if (s.floatInUse === id && front) return s;
            return {
              floatInUse: id,
              floatStack: front ? s.floatStack : [...s.floatStack.filter((entry) => entry !== id), id],
            };
          }),
        raiseEditorFloat: () =>
          set((s) =>
            s.floatStack.at(-1) === EDITOR_FLOAT_ID
              ? s
              : { floatStack: [...s.floatStack.filter((entry) => entry !== EDITOR_FLOAT_ID), EDITOR_FLOAT_ID] },
          ),
        vacatePanelFloatZone: (keep, zone) =>
          set((s) => {
            let next: Pick<UIState, "panelFloats"> | null = null;
            for (const id of FLOAT_PANEL_IDS) {
              if (id === keep || !selectPanelFloatOpen(s, id)) continue;
              const float = selectPanelFloat(next ?? s, id);
              if (float.presentation !== "float" || float.zone !== zone) continue;
              next = patchPanelFloat(next ?? s, id, { zone: null });
            }
            return next ?? s;
          }),
        setSettingsFloatInUse: (inUse) => get().setFloatInUse("settings", inUse),
        setFloatDock: (id, dock) =>
          set((state) => {
            const current = state.floatDocks[id];
            if (
              dock ? current?.side === dock.side && current.width === dock.width && current.min === dock.min : !current
            )
              return state;
            const floatDocks = { ...state.floatDocks };
            if (dock) floatDocks[id] = dock;
            else delete floatDocks[id];
            return { floatDocks };
          }),
        setTopbarNeed: (width) => set((state) => (state.topbarNeed === width ? state : { topbarNeed: width })),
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
        revealChat: () => {
          if (!isEditorFloating(get(), isMobileShellViewport())) return get().closeAllDetails();
          // Where the editor would go back to goes too: the regex editor's own return (to the character or preset
          // that opened it) and a full-page library kept beside a card editor, so closing it shows this chat.
          // A library stepped aside stays aside until the editor that stays closes: with the history gone, its depth
          // would read as already closed and bring the library back over the chat.
          set((s) => ({
            characterLibraryOpen: false,
            mainSurfaceHistory: [],
            detailReturnRightPanel: null,
            chatSettingsReturn: null,
            regexDetailReturn: null,
            panelAside: s.panelAside ? { ...s.panelAside, depth: 0 } : null,
          }));
        },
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
            rightPanelOpen: false,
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
        openOmnibarSettings: (controlId = null, returnToSettings = false) => {
          if (!get().omnibarOpen && get().debugMode) markOmnibarOpenStart();
          set({ omnibarOpen: true, omnibarSettings: { controlId, returnToSettings } });
        },
        closeOmnibarSettings: () => {
          if (get().omnibarSettings?.returnToSettings) get().setOmnibarOpen(false);
          else set({ omnibarSettings: null });
        },
        setMariPaneVisible: (visible) => set({ mariPaneVisible: visible }),

        // Settings actions
        setFontSize: (size) => set({ fontSize: size }),
        setLanguage: (language) => set({ language }),
        setChatFontSize: (size) => set({ chatFontSize: size }),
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
        setConversationAvatarShape: (v) => set({ conversationAvatarShape: normalizeConversationAvatarShape(v) }),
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
        toggleChatSettingsQuickAccess: (id) =>
          set((state) => ({
            chatSettingsQuickAccess: state.chatSettingsQuickAccess.includes(id)
              ? state.chatSettingsQuickAccess.filter((entry) => entry !== id)
              : [...state.chatSettingsQuickAccess, id],
          })),
        swapChatSettingsQuickAccess: (id, otherId) =>
          set((state) => {
            const list = [...state.chatSettingsQuickAccess];
            const from = list.indexOf(id);
            const to = list.indexOf(otherId);
            if (from < 0 || to < 0 || from === to) return state;
            [list[from], list[to]] = [list[to]!, list[from]!];
            return { chatSettingsQuickAccess: list };
          }),
        setConfirmBeforeDelete: (v) => set({ confirmBeforeDelete: v }),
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
        setRoleplayAvatarScale: (v) =>
          set({ roleplayAvatarScale: Math.max(ROLEPLAY_AVATAR_SCALE_MIN, Math.min(ROLEPLAY_AVATAR_SCALE_MAX, v)) }),
        setRoleplayAvatarsScrollable: (v) => set({ roleplayAvatarsScrollable: v }),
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
          // #10004: like Mari, a floating panel goes back into the sidebar; an open one stays on screen there.
          const openFloats = FLOAT_PANEL_IDS.filter(
            (id) => selectPanelFloat(get(), id).presentation === "float" && selectPanelFloatOpen(get(), id),
          );
          set({
            sidebarSide: "right" as SidebarSide,
            compactAppHeader: false,
            fullWidthTopBar: false,
            chatSettingsInTopBar: false,
            worldStateInTopBar: false,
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
            appBackgroundColor: "",
            appAccentColor: "",
            appAccentPulseMode: getDefaultAppAccentPulseMode(),
            appAccentRgbMode: false,
            tintMenus: false,
            customCursorEnabled: true,
            ...reducedEffectsByHand(get(), false),
            diceRollsAsText: false,
            uiStyleOverrides: {},
            uiStylePreview: null,
            uiStyleSelectedTarget: null,
            uiStylePickMode: false,
            mariPanelSortMode: "az",
            mariEditViewMode: "easy",
            mariFloating: false,
            mariFloatRect: null,
            mariFloatZone: null,
            mariFloatDockWidth: null,
            connectionEditorFloat: NO_CONNECTION_EDITOR_FLOAT,
            editorFloat: NO_EDITOR_FLOAT,
            panelFloats: {},
            // A library aside would put its window back after the reset (#10123).
            panelAside: null,
            omnibarWindowWidthRem: OMNIBAR_WINDOW_WIDTH_DEFAULT_REM,
            omnibarWindowHeightRem: null,
            mariAppearancePackId: "basic",
            mariSeasonChoices: {},
            chatBackground: null,
            defaultRoleplayBackground: DEFAULT_ROLEPLAY_BACKGROUND_URL,
            chatBackgroundBlur: 0,
            conversationBackgroundImageOpacity: DEFAULT_CONVERSATION_BACKGROUND_IMAGE_OPACITY,
            fontSize: 17 as FontSize,
            chatFontSize: 16,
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
            conversationBubbleWidthPercent: null,
            conversationMessageBoxWidthPercent: null,
            chatFontColor: "",
            defaultDialogueColor: "",
            chatChromeTextColor: "",
            chatFontOpacity: 90,
            roleplayReducedPaintEffects: false,
            showRoleplayThinkingInMessages: false,
            keepRoleplayThinkingExpanded: false,
            gameTextEffectsEnabled: true,
            roleplayAvatarStyle: "circles" as RoleplayAvatarStyle,
            roleplayAvatarScale: 1,
            roleplayAvatarsScrollable: false,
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
            gameAvatarScale: 1,
            gameFullBodySpriteScale: 1.35,
            textStrokeWidth: 0.5,
            textStrokeColor: "#000000",
            visualTheme: "default" as VisualTheme,
            convoGradient: DEFAULT_CONVO_GRADIENT,
            weatherEffects: true,
          });
          for (const id of openFloats) get().setPanelPresentation(id, "sidebar");
        },
        setConvoNotificationSound: (v) => set({ convoNotificationSound: v }),
        setRpNotificationSound: (v) => set({ rpNotificationSound: v }),
        setGameNotificationSound: (v) => set({ gameNotificationSound: v }),
        setNotificationSoundsOnlyWhenUnfocused: (v) => set({ notificationSoundsOnlyWhenUnfocused: v }),
        setNotificationPosition: (v) => set({ notificationPosition: v === "bottom" ? "bottom" : "top" }),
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
        markChatHelpSeen: (mode) =>
          set((state) => {
            const seenModes = state.chatHelpSeenModes ?? [];
            return seenModes.includes(mode) ? state : { chatHelpSeenModes: [...seenModes, mode] };
          }),
        setChatHelpButtonHidden: (v) =>
          set((state) => ({
            chatHelpButtonHidden: v,
            chatHelpSeenModes: v ? ["conversation", "roleplay", "game"] : state.chatHelpSeenModes,
          })),
        dismissLinkApiBanner: () => set({ linkApiBannerDismissed: true }),
        dismissConnectionsUpgradeNote: () => set({ connectionsUpgradeNoteDismissed: true }),
        toggleConnectionCollapsed: (id) =>
          set((state) => ({
            connectionsCollapsed: state.connectionsCollapsed.includes(id)
              ? state.connectionsCollapsed.filter((other) => other !== id)
              : [...state.connectionsCollapsed, id],
          })),
        rememberModelPick: (pick) =>
          set((state) => ({ recentModelPicks: addRecentModelPick(state.recentModelPicks, pick) })),
        setStarredModelOrder: (keys) => set({ starredModelOrder: normalizeStarredModelOrder(keys) }),
        setMessageActionPins: (mode, ids) =>
          set((state) => ({
            messageActionPins: normalizeMessageActionPins({ ...state.messageActionPins, [mode]: ids }),
          })),
        setComposerMenuPins: (mode, pins) =>
          set((state) => ({
            composerMenuPins: normalizeComposerMenuPins({ ...state.composerMenuPins, [mode]: pins }),
          })),
        rememberSwitcherPane: (place, memory) =>
          set((state) => ({ switcherPanes: { ...state.switcherPanes, [place]: memory } })),
        setShowCostBadges: (v) => set({ showCostBadges: v }),
        setConnectionsGroupBy: (v) => set({ connectionsGroupBy: v }),
        setConnectionsPanelTab: (tab) =>
          set({ connectionsPanelTab: tab === "jobs" || tab === "builtin" ? tab : "accounts" }),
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
          if (persisted.rightPanelWidth === undefined) {
            persisted.rightPanelWidth = 320;
          }
          if (persisted.sidebarWidth === 280) {
            persisted.sidebarWidth = 320;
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
        persisted.agentPanelSort = normalizeBasicPanelSort(persisted.agentPanelSort);
        persisted.connectionPanelSort =
          persisted.connectionPanelSort === "custom"
            ? "custom"
            : normalizeBasicPanelSort(persisted.connectionPanelSort);
        persisted.connectionsPanelTab =
          persisted.connectionsPanelTab === "jobs" || persisted.connectionsPanelTab === "builtin"
            ? persisted.connectionsPanelTab
            : "accounts";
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
        // v104 -> v105: Background Color became the Whole app part's background (use-settings-sync folds server copies).
        if (version <= 104) {
          Object.assign(persisted, foldAppBackgroundColor(persisted.appBackgroundColor, persisted.uiStyleOverrides));
        }
        // v105 -> v106: the plus menu's pins. A blob without them starts with every row pinned (the default is empty).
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
        persisted.defaultRoleplayBackground = normalizeDefaultRoleplayBackground(persisted.defaultRoleplayBackground);
        delete persisted.trackerPanelWidth;
        // v103 -> v104: the three feature Model picks moved to the server; stage them for useMigrateFeatureModels.
        if (version <= 103) stageLegacyFeatureModels(persisted, version);
        return persisted;
      },
      merge: (persistedState: unknown, currentState) => {
        const persisted =
          persistedState && typeof persistedState === "object" ? (persistedState as Record<string, unknown>) : {};
        migrateConvoGradient(persisted);
        const savedPanelFloats = normalizePanelFloats(persisted);
        for (const key of LEGACY_SETTINGS_FLOAT_KEYS) delete persisted[key];
        const legacyLorebookTag =
          typeof persisted.lorebookPanelActiveTag === "string" && persisted.lorebookPanelActiveTag.trim()
            ? persisted.lorebookPanelActiveTag.trim()
            : null;
        const hydratedLorebookIncluded = normalizePanelStringArray(persisted.lorebookPanelIncludedTags);
        return {
          ...currentState,
          ...persisted,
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
          settingsShowAll: persisted.settingsShowAll === true,
          mariFloating: persisted.mariFloating === true,
          mariFloatRect: normalizeMariFloatRect(persisted.mariFloatRect),
          mariFloatZone: isMariFloatZone(persisted.mariFloatZone) ? persisted.mariFloatZone : null,
          mariFloatDockWidth:
            typeof persisted.mariFloatDockWidth === "number" && Number.isFinite(persisted.mariFloatDockWidth)
              ? persisted.mariFloatDockWidth
              : null,
          connectionEditorFloat: normalizeConnectionEditorFloat(persisted.connectionEditorFloat),
          editorFloat: normalizeEditorFloat(persisted.editorFloat),
          floatDocks: {},
          panelFloats: savedPanelFloats,
          panelFloatOpen: {},
          panelAside: null,
          mariCompanionDocked: persisted.mariCompanionDocked !== false,
          mariCompanionWidthRem: normalizeMariCompanionWidthRem(persisted.mariCompanionWidthRem),
          omnibarWindowWidthRem: normalizeOmnibarWindowWidthRem(persisted.omnibarWindowWidthRem),
          omnibarWindowHeightRem: normalizeOmnibarWindowHeightRem(persisted.omnibarWindowHeightRem),
          mariAppearancePackId: getMariAppearancePack(persisted.mariAppearancePackId).id,
          mariUnlockedPackIds: Array.isArray(persisted.mariUnlockedPackIds)
            ? persisted.mariUnlockedPackIds.filter((id): id is string => typeof id === "string")
            : [],
          chatSettingsQuickAccess: Array.isArray(persisted.chatSettingsQuickAccess)
            ? persisted.chatSettingsQuickAccess.filter((id): id is string => typeof id === "string")
            : [],
          recentChatBackgrounds: Array.isArray(persisted.recentChatBackgrounds)
            ? persisted.recentChatBackgrounds.filter((url): url is string => typeof url === "string").slice(0, 4)
            : [],
          recentModelPicks: Array.isArray(persisted.recentModelPicks)
            ? addRecentModelPick(persisted.recentModelPicks)
            : [],
          starredModelOrder: normalizeStarredModelOrder(persisted.starredModelOrder),
          messageActionPins: normalizeMessageActionPins(persisted.messageActionPins),
          composerMenuPins: normalizeComposerMenuPins(persisted.composerMenuPins),
          switcherPanes: normalizeSwitcherPanes(persisted.switcherPanes),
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
          hiddenHomeTabIds: normalizePanelStringArray(persisted.hiddenHomeTabIds),
          homeTabOrder: normalizePanelStringArray(persisted.homeTabOrder),
          // One sidebar: a chat list saved open beside a panel (the old two-sidebar layout) gives the panel its place.
          ...(persisted.rightPanelOpen === true && persisted.sidebarOpen === true ? { sidebarOpen: false } : {}),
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
