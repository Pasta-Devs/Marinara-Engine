import {
  DEFAULT_CONVO_GRADIENT,
  TRACKER_DATA_PANEL_SECTIONS,
  TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
  QUICK_REPLIES_SETTINGS_CONTROL_ID,
  selectSettingsShown,
  useUIStore,
  SHARED_SIDEBAR_WIDTH_MIN,
  SHARED_SIDEBAR_WIDTH_MAX,
  normalizeSidebarSide,
  selectSharedSidebarWidth,
  getDefaultAppAccentColor,
  getDefaultChatChromeTextColor,
  getDefaultChatTextColor,
  getTrackerPanelWidthForProfile,
  type ChatWidgetPreset,
  type ChatWidgetShape,
  type ConversationAvatarShape,
  type ConversationMessageStyle,
  type GameDialogueDisplayMode,
  type ChatListBackgroundMode,
  type RoleplayAvatarStyle,
  type RoleplayChatPosition,
  type SidebarSide,
  type TrackerDataPanelSection,
  type TrackerPanelSizeProfile,
  type TrackerStatDisplayMode,
  type TrackerThoughtBubbleDisplay,
  type VisualTheme,
} from "../../stores/ui.store";
import { UILanguageSetting } from "./settings/UILanguageSetting";
import { LanguagePicker } from "../ui/LanguagePicker";
import { Select } from "../ui/Select";
import { CHAT_PICTURE_SIZES, CHAT_PICTURE_SIZE_LABEL_KEYS, resolveChatPictureSize } from "../../lib/chat-picture-size";
import { Slider } from "../ui/Slider";
import { Tabs } from "../ui/Tabs";
import { MultiplayerSettings } from "../../features/multiplayer/MultiplayerSettings";
import { translate } from "../../localization/i18n";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import {
  SETTINGS_SEARCHABLE_CONTROLS,
  SETTINGS_SECTION_BY_ID,
  SETTINGS_SECTIONS,
  hasSetting,
  searchSettings,
  settingsControlDescription,
  settingsSectionDescription,
  settingsLocationPath,
  settingsControlLabel,
  type SettingsSearchResult,
  type SettingsSectionId,
  type SettingsTabId,
} from "../../lib/settings-registry";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { canReportProblem } from "../../lib/problem-report";
import { APP_CHANGE_ENGINE_URL, PHONE_PROFILE_JSON_LIMIT_BYTES } from "../../lib/phone-app";
import { pickFiles } from "../../lib/pick-files";
import { cn, copyToClipboard } from "../../lib/utils";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ApiError,
  api,
  getPrivilegedActionErrorMessage,
  isRequestTimeoutError,
  requestTimeoutSignal,
  saveAdminBrowserAccess,
} from "../../lib/api-client";
import {
  SERVER_CONSOLE_WINDOW_ID,
  isPhoneWindowLayout,
  useFloatingWindowStore,
} from "../../stores/floating-window.store";
import { ANDROID_BRIDGE_READY_EVENT, getAndroidBridgeToken, getMarinaraAndroidBridge } from "../../lib/android-bridge";
import { chatBackgroundUrlToMetadata } from "../../lib/backgrounds";
import { normalizeThemeCss, sanitizeAppCss } from "../../lib/theme-css";
import { getChatWidgetFontFamily } from "../../lib/font-family";
import { HARDWARE_ACCELERATION } from "../../lib/hardware-acceleration";
import { availableMusicSources, musicSourcesVersion, subscribeMusicSources } from "../../lib/music-sources";
import { areSeasonalThemesOn } from "../../lib/seasonal-themes";
import { useUIStoreAtMinute } from "../../hooks/use-seasonal-theme";
import { forceRefreshSpa } from "@/lib/browser-runtime";
import {
  formatProfileImportWarningDetails,
  formatProfileImportWarningSummary,
  normalizeProfileImportWarnings,
  type ProfileImportWarningCopy,
  type ProfileImportWarning,
} from "@/lib/profile-import-warnings";
import React, {
  Activity,
  useContext,
  useRef,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { SettingsLayoutContext } from "./settings/settings-layout";
import { useCardPacking } from "../ui/card-packing";
import type { TFunction } from "i18next";
import { Trans, useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  APP_VERSION,
  CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS,
  VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX,
  VIDEO_PER_REPLY_MAX,
  VIDEO_PER_REPLY_MIN,
  VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MIN,
  VIDEO_CALL_CLIP_DURATION_MAX,
  VIDEO_CALL_CLIP_DURATION_MIN,
  VIDEO_GENERATION_SETTINGS_KEY,
  VIDEO_SCENE_DURATION_MAX,
  VIDEO_SCENE_DURATION_MIN,
  normalizeVideoGenerationUserSettings,
  createFolderEntry,
  getFolderImportEntries,
  getFolderManifestConfig,
  isJsonRecord,
  type AppSettingsResponse,
  type APIConnection,
  type ConversationCallCharacterVideoClipKind,
  type QuoteFormat,
  type SidecarHealthSection,
  type Theme,
  type VideoGenerationUserSettings,
  BACKGROUND_CHOICE_NOTE_KEY,
} from "@marinara-engine/shared";
import {
  findDuplicateTheme,
  useCreateTheme,
  useDeleteTheme,
  useSetActiveTheme,
  useThemes,
  useUpdateTheme,
} from "../../hooks/use-themes";
import {
  ArrowDown,
  ArrowUp,
  Upload,
  X,
  Image,
  Trash2,
  Check,
  ChevronDown,
  ChevronLeft,
  Bug,
  ChevronRight,
  Search,
  Palette,
  Puzzle,
  CloudRain,
  FileCode2,
  FileText,
  Power,
  Paintbrush,
  AlertTriangle,
  ShieldAlert,
  Code,
  Plus,
  Save,
  Eye,
  EyeOff,
  Download,
  Dock,
  FolderOpen,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  ExternalLink,
  ScrollText,
  Smartphone,
  UserCheck,
  WandSparkles,
  Terminal,
  Film,
  Settings2,
  Bell,
  Copy,
  BookOpen,
  BarChart3,
  Gauge,
  HardDrive,
  LifeBuoy,
  SlidersHorizontal,
  ToggleRight,
  Wrench,
} from "lucide-react";
import {
  useChat,
  useClearAllData,
  useExpungeData,
  useExpungeStatus,
  useUpdateChatMetadata,
  type ExpungeScope,
} from "../../hooks/use-chats";
import { useConnections, useDefaultEmbeddingConnection } from "../../hooks/use-connections";
import { useSmallModelsRun } from "../../hooks/use-local-models";
import { useChatStore } from "../../stores/chat.store";
import { parseChatMetadata } from "../../lib/chat-display";
import { useAssetMeaningMatch, useOpenGameAssetsFolder, useRescanGameAssets } from "../../hooks/use-game-assets";
import { chatKeys } from "../../hooks/use-chats";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { useDocsLanguage, useFixDocsLanguage, useSetDocsLanguage } from "../../hooks/use-docs-language";
import { HelpTooltip } from "../ui/HelpTooltip";
import { ColorField, ColorPicker } from "../ui/ColorPicker";
import { getChatWidgetColorRoles, getChatWidgetColorStyle, type ChatWidgetColors } from "../../lib/chat-widget-colors";
import { EmojiPicker } from "../ui/EmojiPicker";
import { TrackerPanelIcon } from "../ui/TrackerPanelIcon";
import { TrackerSizeTierIcon } from "../ui/TrackerSizeTierIcon";
import {
  ConversationSoundSetting,
  SETTINGS_BUTTON_CLASS,
  SETTINGS_HINT_CLASS,
  SETTINGS_PRIMARY_FULL_BUTTON_CLASS,
  SettingsFocusContext,
  SettingsTopic,
  SettingsSection,
  SettingsSwitch,
  ToggleSetting,
  SettingsButton,
  SettingsPrimaryButton,
} from "./settings/SettingControls";
import { TrackerCardColorSettings } from "./settings/TrackerCardColorSettings";
import { PushNotificationSettings } from "./settings/PushNotificationSettings";
import { UiStyleSettings } from "./settings/UiStyleSettings";
import { AppIconSetting } from "./settings/AppIconSetting";
import { ImageStyleProfilesEditor } from "./settings/ImageStyleProfilesEditor";
import { PromptOverridesEditor } from "./settings/PromptOverridesEditor";
import { BackgroundPicker } from "./settings/BackgroundPicker";
import { AccessStatusSettings, AdminAccessHeading, AdminSecretMaker } from "./settings/AccessStatusSettings";
import { PhoneSwitchesSettings } from "./settings/PhoneSwitchesSettings";
import { RequestTimeoutSettings } from "./settings/RequestTimeoutSettings";
import { SourceModeSettings } from "./settings/SourceModeSettings";
import { DesktopChannelSettings } from "./settings/DesktopChannelSettings";
import { PhoneChannelSettings } from "./settings/PhoneChannelSettings";
import { FEATURE_SWITCHES_CONTROL_ID, FeatureSwitchesSettings } from "./settings/FeatureSwitchesSettings";
import { CustomGenerationParametersSettings } from "./settings/CustomGenerationParametersSettings";
import {
  ExtensionRevisionHistorySettings,
  ExternalExtensionsPhoneNote,
  PersonalExtensionsSettings,
} from "./settings/PersonalExtensionsSettings";
import { usePersonalExtensionPolicy, useSetExternalExtensionsEnabled } from "../../hooks/use-personal-extensions";
import { useAgentImportPolicy, useSetAgentImportsEnabled } from "../../hooks/use-agents";
import { useCanRestartServer, useRestartServer } from "../../hooks/use-server-restart";
import { professorMariWorkspaceStatusKeys } from "../../hooks/use-professor-mari-workspace-status";
import { useHiddenSettings, useSourceMode } from "../../hooks/use-source-mode";
import { useServerIsDesktopApp, useUpdateChannel } from "../../hooks/use-update-channel";
import { OldInstallLinks } from "../layout/use-old-install-banner";
import {
  askProfileImportUndoOffer,
  findLostProfileImport,
  useProfileImportUndoOffer,
  type ProfileImportUndoOffer,
} from "../../hooks/use-profile-import-undo";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { getClientRuntimeDiagnostics } from "../../lib/client-runtime-diagnostics";
import {
  detectBrowserGpu,
  formatSupportDiagnostics,
  resolveClientOs,
  type SupportDiagnostics,
} from "../../lib/support-diagnostics";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { describeChatImportNotes, type STChatImportNote } from "../../lib/st-import-report";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { savePreparedFile } from "../../lib/file-download";
import { prepareDownload, type PreparedDownload } from "../../lib/prepared-download";
import { updateChannelLabel } from "../../lib/update-channel-label";
import {
  hostDeviceFileManagerMessage,
  HostDeviceFileManagerError,
  isHostDeviceBrowser,
  isPrivateConnection,
} from "../../lib/host-device";
import { setTapTimingsEnabled, useTapTimingsEnabled } from "../layout/TapTimings";
import { LocalModelUnavailable } from "../connections/LocalModelUnavailable";
import { Spinner } from "@/components/ui/Spinner";
import { Checkbox } from "@/components/ui/Checkbox";
import { REDUCED_MOTION_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";
import { Input } from "../ui/Input";
import { Button, IconButton } from "../ui/Button";
import {
  accessKeys,
  appUpdateKeys,
  backupKeys,
  customFontKeys,
  healthKeys,
  professorMariKeys,
} from "../../lib/query-keys";
import { formatNumber, uiLocale } from "../../lib/format";

type CustomFontFace = {
  filename: string;
  family: string;
  url: string;
  weight?: string;
  style?: string;
  unicodeRange?: string;
};

const TABS = [
  {
    id: "general",
    labelKey: "settings.tabs.general.label",
    icon: Settings2,
    descriptionKey: "settings.tabs.general.description",
  },
  {
    id: "appearance",
    labelKey: "settings.tabs.appearance.label",
    icon: Palette,
    descriptionKey: "settings.tabs.appearance.description",
  },
  {
    id: "generations",
    labelKey: "settings.tabs.generations.label",
    icon: WandSparkles,
    descriptionKey: "settings.tabs.generations.description",
  },
  {
    id: "addons",
    labelKey: "settings.tabs.addons.label",
    icon: Puzzle,
    descriptionKey: "settings.tabs.addons.description",
  },
  {
    id: "import",
    labelKey: "settings.tabs.imports.label",
    icon: Download,
    descriptionKey: "settings.tabs.imports.description",
  },
  {
    id: "advanced",
    labelKey: "settings.tabs.advanced.label",
    icon: Terminal,
    descriptionKey: RUNS_ON_PHONE ? "settings.tabs.advanced.phoneDescription" : "settings.tabs.advanced.description",
  },
] as const satisfies readonly { id: SettingsTabId; [key: string]: unknown }[];
// `satisfies` above rejects an unknown tab id; this rejects a missing one.
// Operand order matters: the rendered ids must cover the registry, not the other
// way round, or deleting a tab from TABS still type-checks.
type _EveryTabIsRendered =
  Record<(typeof TABS)[number]["id"], true> extends Record<SettingsTabId, true>
    ? true
    : ["TABS is missing a settings tab", Exclude<SettingsTabId, (typeof TABS)[number]["id"]>];
const _everyTabIsRendered: _EveryTabIsRendered = true;
void _everyTabIsRendered;

function readAndroidStatusBarVisibility(): boolean | null {
  const bridge = getMarinaraAndroidBridge();
  if (typeof bridge?.isStatusBarVisible !== "function") return null;
  try {
    const token = getAndroidBridgeToken();
    return token ? bridge.isStatusBarVisible(token) : bridge.isStatusBarVisible();
  } catch {
    return null;
  }
}

function updateAndroidStatusBarVisibility(visible: boolean): boolean {
  const bridge = getMarinaraAndroidBridge();
  if (typeof bridge?.setStatusBarVisible !== "function") return false;
  try {
    const token = getAndroidBridgeToken();
    if (token) bridge.setStatusBarVisible(token, visible);
    else bridge.setStatusBarVisible(visible);
    return true;
  } catch {
    return false;
  }
}

function AndroidStatusBarSetting() {
  const { t } = useTranslation();
  const initialVisibility = readAndroidStatusBarVisibility();
  const [visible, setVisible] = useState(initialVisibility ?? false);
  const [supported, setSupported] = useState(initialVisibility !== null);

  useEffect(() => {
    const refreshBridge = () => {
      const nextVisibility = readAndroidStatusBarVisibility();
      if (nextVisibility === null) return;
      setVisible(nextVisibility);
      setSupported(true);
    };
    window.addEventListener(ANDROID_BRIDGE_READY_EVENT, refreshBridge);
    refreshBridge();
    return () => window.removeEventListener(ANDROID_BRIDGE_READY_EVENT, refreshBridge);
  }, []);

  const handleChange = useCallback(
    (nextVisible: boolean) => {
      if (!updateAndroidStatusBarVisibility(nextVisible)) {
        toast.error(t("settings.application.androidStatusBar.error"));
        return;
      }
      setVisible(nextVisible);
    },
    [t],
  );

  return (
    <>
      <ToggleSetting
        anchorId={getSettingsControlAnchorId("android-status-bar")}
        label={t("settings.application.androidStatusBar.label")}
        checked={visible}
        onChange={handleChange}
        help={t(
          supported
            ? "settings.application.androidStatusBar.help"
            : "settings.application.androidStatusBar.updateRequired",
        )}
        disabled={!supported}
      />
      {typeof getMarinaraAndroidBridge()?.openLauncher === "function" && (
        <SettingsPrimaryButton
          className="w-full"
          onClick={() => getMarinaraAndroidBridge()?.openLauncher?.(getAndroidBridgeToken() ?? undefined)}
        >
          <ExternalLink size="0.8125rem" />
          {t("settings.application.androidLauncher")}
        </SettingsPrimaryButton>
      )}
    </>
  );
}

const SETTINGS_COMPONENTS: Record<(typeof TABS)[number]["id"], React.FC> = {
  general: React.memo(GeneralSettings),
  appearance: React.memo(AppearanceSettings),
  generations: React.memo(GenerationsSettings),
  addons: React.memo(AddonsSettings),
  import: React.memo(ImportSettings),
  advanced: React.memo(AdvancedSettings),
};

function normalizeSettingsTab(tab: string): (typeof TABS)[number]["id"] {
  if (tab === "themes") return "addons";
  if (tab === "extensions") return "addons";
  if (tab === "import") return "import";
  return TABS.some((entry) => entry.id === tab) ? (tab as (typeof TABS)[number]["id"]) : "general";
}

function getSettingsSectionAnchorId(sectionId: SettingsSectionId) {
  return `settings-section-${sectionId}`;
}

function getSettingsControlAnchorId(controlId: string) {
  return `settings-control-${controlId}`;
}

function SearchableSettingTarget({
  controlId,
  className,
  children,
}: {
  controlId: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div id={getSettingsControlAnchorId(controlId)} className={cn("scroll-mt-3", className)}>
      {children}
    </div>
  );
}

function getSettingsSectionAnchorProps(sectionId: SettingsSectionId) {
  return {
    anchorId: getSettingsSectionAnchorId(sectionId),
  };
}

type SettingsArtPreviewSize = { width: number; height: number };

const SETTINGS_ART_PREVIEW_FRAME = {
  width: 6,
  height: 4,
  gap: 0.75,
} as const;

function fitSettingsArtPreviewSizes(sizes: SettingsArtPreviewSize[]): SettingsArtPreviewSize[] {
  const visibleSizes = sizes.filter((size) => size.width > 0 && size.height > 0);
  if (!visibleSizes.length) return sizes;

  const totalWidth =
    visibleSizes.reduce((sum, size) => sum + size.width, 0) +
    SETTINGS_ART_PREVIEW_FRAME.gap * Math.max(0, visibleSizes.length - 1);
  const maxHeight = Math.max(...visibleSizes.map((size) => size.height));
  const fit = Math.min(1, SETTINGS_ART_PREVIEW_FRAME.width / totalWidth, SETTINGS_ART_PREVIEW_FRAME.height / maxHeight);

  return sizes.map((size) => ({
    width: size.width * fit,
    height: size.height * fit,
  }));
}

function toPreviewRem(value: number) {
  return `${Number(value.toFixed(3))}rem`;
}

const EXPUNGE_SCOPE_OPTIONS: Array<{ id: ExpungeScope; label: string; description: string }> = [
  {
    id: "chats",
    label: "ui.panels.advancedsettings.expungeScope.chats.label",
    description: "ui.panels.advancedsettings.expungeScope.chats.description",
  },
  {
    id: "characters",
    label: "ui.chat.panelshell.characters",
    description: "ui.panels.advancedsettings.expungeScope.characters.description",
  },
  {
    id: "personas",
    label: "ui.panels.advancedsettings.expungeScope.personas.label",
    description: "ui.panels.advancedsettings.expungeScope.personas.description",
  },
  {
    id: "lorebooks",
    label: "ui.panels.advancedsettings.expungeScope.lorebooks.label",
    description: "ui.panels.advancedsettings.expungeScope.lorebooks.description",
  },
  {
    id: "presets",
    label: "ui.panels.advancedsettings.expungeScope.presets.label",
    description: "ui.panels.advancedsettings.expungeScope.presets.description",
  },
  {
    id: "connections",
    label: "ui.panels.advancedsettings.expungeScope.connections.label",
    description: "ui.panels.advancedsettings.expungeScope.connections.description",
  },
  {
    id: "automation",
    label: "ui.panels.advancedsettings.expungeScope.automation.label",
    description: "ui.panels.advancedsettings.expungeScope.automation.description",
  },
  {
    id: "media",
    label: "ui.panels.advancedsettings.expungeScope.media.label",
    description: "ui.panels.advancedsettings.expungeScope.media.description",
  },
];

function formatStorageBytes(bytes: number): string {
  const safeBytes = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safeBytes < 1_000) {
    return new Intl.NumberFormat(uiLocale(), { style: "unit", unit: "byte", unitDisplay: "short" }).format(safeBytes);
  }
  if (safeBytes < 1_000_000) {
    return new Intl.NumberFormat(uiLocale(), {
      style: "unit",
      unit: "kilobyte",
      unitDisplay: "short",
      maximumFractionDigits: 1,
    }).format(safeBytes / 1_000);
  }
  if (safeBytes < 1_000_000_000) {
    return new Intl.NumberFormat(uiLocale(), {
      style: "unit",
      unit: "megabyte",
      unitDisplay: "short",
      maximumFractionDigits: 1,
    }).format(safeBytes / 1_000_000);
  }
  return new Intl.NumberFormat(uiLocale(), {
    style: "unit",
    unit: "gigabyte",
    unitDisplay: "short",
    maximumFractionDigits: 1,
  }).format(safeBytes / 1_000_000_000);
}

const ROLEPLAY_CHAT_POSITIONS: RoleplayChatPosition[] = ["left", "center", "right"];
const SIDEBAR_SIDES: SidebarSide[] = ["left", "right"];

const ROLEPLAY_AVATAR_STYLE_OPTIONS: Array<{ id: RoleplayAvatarStyle; label: string }> = [
  {
    id: "none",
    label: "ui.panels.appearancesettings.avatarNone",
  },
  {
    id: "circles",
    label: "ui.panels.appearancesettings.avatarSmallCircles",
  },
  {
    id: "rectangles",
    label: "ui.panels.appearancesettings.avatarSmallRectangles",
  },
  {
    id: "panel",
    label: "ui.panels.appearancesettings.avatarGluedSidePanel",
  },
];

const CHAT_LIST_BACKGROUND_OPTIONS: Array<{ id: ChatListBackgroundMode; label: string }> = [
  {
    id: "hover",
    label: "ui.panels.appearancesettings.chatListActiveAndHovered",
  },
  {
    id: "always",
    label: "ui.panels.appearancesettings.chatListEveryRow",
  },
  { id: "off", label: "ui.panels.appearancesettings.chatListOff" },
];

const GAME_DIALOGUE_DISPLAY_OPTIONS: Array<{ id: GameDialogueDisplayMode; label: string }> = [
  {
    id: "classic",
    label: "ui.panels.appearancesettings.classicDialogueBox",
  },
  {
    id: "stacked",
    label: "ui.panels.appearancesettings.historyAboveDialogueBox",
  },
];

const TRACKER_THOUGHT_BUBBLE_DISPLAY_OPTIONS: Array<{
  id: TrackerThoughtBubbleDisplay;
  label: string;
}> = [
  {
    id: "inline",
    label: "ui.panels.appearancesettings.thoughtBubblesDocked",
  },
  {
    id: "floating",
    label: "ui.panels.appearancesettings.thoughtBubblesFloating",
  },
];

const TRACKER_STAT_DISPLAY_OPTIONS: TrackerStatDisplayMode[] = ["bars", "gauges"];

const TRACKER_PANEL_SIZE_PROFILE_OPTIONS: Array<{
  id: TrackerPanelSizeProfile;
  label: string;
}> = [
  {
    id: "compact",
    label: "ui.panels.appearancesettings.trackerSizeCompact",
  },
  {
    id: "standard",
    label: "ui.panels.appearancesettings.trackerSizeStandard",
  },
  {
    id: "expanded",
    label: "ui.panels.appearancesettings.trackerSizeExpanded",
  },
];

const TRACKER_PANEL_CARD_OPTIONS: Record<TrackerDataPanelSection, { label: string; desc: string }> = {
  world: {
    label: "ui.panels.appearancesettings.worldState",
    desc: "ui.panels.appearancesettings.trackerWorldDescription",
  },
  persona: {
    label: "ui.panels.backgroundpicker.persona",
    desc: "ui.panels.appearancesettings.trackerPersonaHelp",
  },
  characters: {
    label: "ui.panels.backgroundpicker.characters",
    desc: "ui.panels.appearancesettings.trackerCharactersDescription",
  },
  inventory: {
    label: "ui.panels.trackerOrder.inventoryTracker",
    desc: "ui.panels.trackerOrder.inventoryTrackerDescription",
  },
  quests: {
    label: "ui.agents.agenteditor.trackerDataSection.quests",
    desc: "ui.panels.appearancesettings.trackerQuestsDescription",
  },
  custom: {
    label: "ui.panels.appearancesettings.trackerCustom",
    desc: "ui.panels.appearancesettings.trackerCustomDescription",
  },
};

const QUOTE_FORMAT_OPTIONS: Array<{ id: QuoteFormat; label: string; sample: string }> = [
  { id: "straight", label: "ui.panels.appearancesettings.quotesStraight", sample: '"Hello," it\'s me.' },
  {
    id: "typographic",
    label: "ui.panels.appearancesettings.quotesTypographic",
    sample: "\u201cHello,\u201d it\u2019s me.",
  },
];

const GAME_ASSET_CATEGORIES = [
  {
    id: "music",
    label: "connections.add.type.music",
    defaultFolder: "exploration/fantasy/calm",
    accept: "audio/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.webm",
    formatsKey: "settings.gameAssets.formats.audio",
  },
  {
    id: "ambient",
    label: "game.toolbar.volume.ambient",
    defaultFolder: "nature",
    accept: "audio/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.webm",
    formatsKey: "settings.gameAssets.formats.audio",
  },
  {
    id: "sfx",
    label: "game.toolbar.volume.sfx",
    defaultFolder: "exploration",
    accept: "audio/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.webm",
    formatsKey: "settings.gameAssets.formats.audio",
  },
  {
    id: "sprites",
    label: "connections.picker.job.sprites",
    defaultFolder: "generic-fantasy",
    accept: "image/*,.svg",
    formatsKey: "settings.gameAssets.formats.sprites",
  },
  {
    id: "backgrounds",
    label: "settings.controls.backgroundGeneration.label",
    defaultFolder: "custom",
    accept: "image/*",
    formatsKey: "settings.gameAssets.formats.backgrounds",
  },
] as const;

const VIDEO_PROMPT_TEMPLATE_KEYS = [
  "game.video",
  "roleplay.galleryVideoDirector",
  "roleplay.clipDirector",
  "conversation.video",
  "conversation.callVideo.idle",
  "conversation.callVideo.talking",
  "conversation.callVideo.laughing",
  "conversation.callVideo.angry",
  "conversation.callVideo.crying",
  "conversation.callVideo.sighing",
  "conversation.callVideo.custom",
  "sprites.animatedPortrait",
] as const;

const CONVERSATION_CALL_VIDEO_CLIP_LABELS: Record<ConversationCallCharacterVideoClipKind, string> = {
  idle: "ui.panels.videogenerationsettings.clipIdle",
  talking: "ui.panels.videogenerationsettings.clipTalking",
  laughing: "ui.ui.callclipgenerationmodal.kindLaughing",
  angry: "ui.ui.callclipgenerationmodal.kindAngry",
  crying: "ui.ui.callclipgenerationmodal.kindCrying",
  sighing: "ui.ui.callclipgenerationmodal.kindSighing",
};

type GameAssetCategoryId = (typeof GAME_ASSET_CATEGORIES)[number]["id"];
const GAME_ASSET_CATEGORY_BY_ID = new Map(GAME_ASSET_CATEGORIES.map((category) => [category.id, category]));

function ImageDimensionRow({
  label,
  help,
  width,
  height,
  onCommit,
  controlId,
}: {
  label: string;
  help?: string;
  width: number;
  height: number;
  onCommit: (width: number, height: number) => void;
  controlId?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div
      id={controlId ? getSettingsControlAnchorId(controlId) : undefined}
      className="grid scroll-mt-3 gap-2 rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
    >
      <div className="min-w-0">
        <div className="inline-flex items-center gap-1 text-xs font-medium text-[var(--foreground)]">
          {label}
          {help && <HelpTooltip text={help} />}
        </div>
        <div className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.imagedimensionrow.pixelsClampedFrom64To4096")}
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:w-40">
        <DraftNumberInput
          value={width}
          ariaLabel={localizeUi("settings.imageDimensions.width", { label })}
          min={64}
          max={4096}
          commitOnValidChange
          onCommit={(nextWidth) => onCommit(nextWidth, height)}
          className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs"
        />
        <span className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.imagedimensionrow.x")}
        </span>
        <DraftNumberInput
          value={height}
          ariaLabel={localizeUi("settings.imageDimensions.height", { label })}
          min={64}
          max={4096}
          commitOnValidChange
          onCommit={(nextHeight) => onCommit(width, nextHeight)}
          className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs"
        />
      </div>
    </div>
  );
}

function TrackerPanelCardOrderSetting() {
  const { t: localizeUi } = useUiTranslation();
  const trackerPanelSectionOrder = useUIStore((s) => s.trackerPanelSectionOrder);
  const setTrackerPanelSectionOrder = useUIStore((s) => s.setTrackerPanelSectionOrder);
  const orderedSections = [
    ...trackerPanelSectionOrder.filter((section) => TRACKER_DATA_PANEL_SECTIONS.includes(section)),
    ...TRACKER_DATA_PANEL_SECTIONS.filter((section) => !trackerPanelSectionOrder.includes(section)),
  ];
  const isDefaultOrder = orderedSections.every((section, index) => section === TRACKER_DATA_PANEL_SECTIONS[index]);
  const [orderOpen, setOrderOpen] = useState(!isDefaultOrder);
  const orderId = React.useId();

  const moveCard = (section: TrackerDataPanelSection, direction: -1 | 1) => {
    const index = orderedSections.indexOf(section);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= orderedSections.length) return;

    const nextOrder = [...orderedSections];
    [nextOrder[index], nextOrder[nextIndex]] = [nextOrder[nextIndex]!, nextOrder[index]!];
    setTrackerPanelSectionOrder(nextOrder);
  };

  return (
    <div className="mt-1.5 flex flex-col gap-1.5 rounded-lg bg-[var(--background)]/36 p-1.5 ring-1 ring-[var(--border)]">
      <div className="flex min-h-5 items-center justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={() => setOrderOpen((open) => !open)}
          aria-expanded={orderOpen}
          aria-controls={orderId}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left text-[0.625rem] font-medium text-[var(--foreground)] transition-colors hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]"
        >
          <ChevronDown
            size="0.6875rem"
            className={cn("shrink-0 text-[var(--muted-foreground)] transition-transform", !orderOpen && "-rotate-90")}
          />
          <span className="truncate">{localizeUi("ui.panels.trackerpanelcardordersetting.cardOrder")}</span>
          <span className="shrink-0 rounded-full bg-[var(--secondary)] px-1.5 py-0.5 text-[0.5625rem] font-normal text-[var(--muted-foreground)]">
            {isDefaultOrder
              ? localizeUi("ui.noodle.noodlehome.default")
              : localizeUi("settings.notifications.customSound.status.custom")}
          </span>
        </button>
        <HelpTooltip
          text={localizeUi("ui.panels.trackerpanelcardordersetting.controlsTheTopToBottomOrderOfTrackerCards")}
        />
        <IconButton
          onClick={() => setTrackerPanelSectionOrder([...TRACKER_DATA_PANEL_SECTIONS])}
          disabled={isDefaultOrder}
          label={localizeUi("settings.actions.resetTrackerOrder")}
          size="icon"
        >
          <RotateCcw size="0.75rem" />
        </IconButton>
      </div>
      {orderOpen && (
        <div id={orderId} className="grid gap-0.5">
          {orderedSections.map((section, index) => {
            const option = TRACKER_PANEL_CARD_OPTIONS[section];
            return (
              <div
                key={section}
                className="grid min-h-7 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-sm bg-[var(--secondary)]/42 px-1.5 py-1 ring-1 ring-[var(--border)]/60"
                title={localizeUi(option.desc)}
              >
                <div className="min-w-0">
                  <div className="truncate text-[0.6875rem] font-medium leading-4 text-[var(--foreground)]">
                    {localizeUi(option.label)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    onClick={() => moveCard(section, -1)}
                    disabled={index === 0 || (section === "custom" && orderedSections[index - 1] === "inventory")}
                    label={localizeUi("ui.panels.trackerpanelcardordersetting.moveValue1Up", {
                      value1: localizeUi(option.label),
                    })}
                    size="icon"
                  >
                    <ArrowUp size="0.75rem" />
                  </IconButton>
                  <IconButton
                    onClick={() => moveCard(section, 1)}
                    disabled={
                      index === orderedSections.length - 1 ||
                      (section === "inventory" && orderedSections[index + 1] === "custom")
                    }
                    label={localizeUi("ui.panels.trackerpanelcardordersetting.moveValue1Down", {
                      value1: localizeUi(option.label),
                    })}
                    size="icon"
                  >
                    <ArrowDown size="0.75rem" />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TrackerPanelAppearanceDrawer() {
  const { t: localizeUi } = useUiTranslation();
  const focused = useContext(SettingsFocusContext);
  const trackerPanelEnabled = useUIStore((state) => state.trackerPanelEnabled);
  const setTrackerPanelEnabled = useUIStore((state) => state.setTrackerPanelEnabled);
  const trackerPanelHideHudWidgets = useUIStore((state) => state.trackerPanelHideHudWidgets);
  const setTrackerPanelHideHudWidgets = useUIStore((state) => state.setTrackerPanelHideHudWidgets);
  const trackerPanelUseExpressionSprites = useUIStore((state) => state.trackerPanelUseExpressionSprites);
  const worldStateInTopBar = useUIStore((state) => state.worldStateInTopBar);
  const setWorldStateInTopBar = useUIStore((state) => state.setWorldStateInTopBar);
  const setTrackerPanelUseExpressionSprites = useUIStore((state) => state.setTrackerPanelUseExpressionSprites);
  const trackerPanelThoughtBubbleDisplay = useUIStore((state) => state.trackerPanelThoughtBubbleDisplay);
  const setTrackerPanelThoughtBubbleDisplay = useUIStore((state) => state.setTrackerPanelThoughtBubbleDisplay);
  const trackerPanelDockedThoughtsAlwaysVisible = useUIStore((state) => state.trackerPanelDockedThoughtsAlwaysVisible);
  const setTrackerPanelDockedThoughtsAlwaysVisible = useUIStore(
    (state) => state.setTrackerPanelDockedThoughtsAlwaysVisible,
  );
  const trackerPanelSizeProfile = useUIStore((state) => state.trackerPanelSizeProfile);
  const setTrackerPanelSizeProfile = useUIStore((state) => state.setTrackerPanelSizeProfile);
  const trackerPanelBackgroundColor = useUIStore((state) => state.trackerPanelBackgroundColor);
  const setTrackerPanelBackgroundColor = useUIStore((state) => state.setTrackerPanelBackgroundColor);
  const trackerTemperatureUnit = useUIStore((state) => state.trackerTemperatureUnit);
  const setTrackerTemperatureUnit = useUIStore((state) => state.setTrackerTemperatureUnit);
  const trackerStatDisplayMode = useUIStore((state) => state.trackerStatDisplayMode);
  const setTrackerStatDisplayMode = useUIStore((state) => state.setTrackerStatDisplayMode);

  return (
    <section className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)]/34 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {focused !== "roleplay-tracker" && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--secondary)]/70 text-[var(--primary)] ring-1 ring-[var(--border)]">
              <TrackerPanelIcon size="0.9rem" />
            </span>
          )}
          <span className="min-w-0">
            {focused !== "roleplay-tracker" && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
                {localizeUi("ui.panels.trackerpanelappearancedrawer.trackerPanel")}
              </span>
            )}
            <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
              {trackerPanelEnabled
                ? localizeUi("ui.panels.trackerpanelappearancedrawer.shownInTheRoleplayHud")
                : localizeUi("ui.panels.trackerpanelappearancedrawer.inATrackerWindow")}
            </span>
          </span>
        </div>

        <SettingsSwitch
          anchorId={getSettingsControlAnchorId("tracker-panel")}
          checked={trackerPanelEnabled}
          onChange={setTrackerPanelEnabled}
          ariaLabel={localizeUi("ui.panels.trackerpanelappearancedrawer.trackerPanel")}
          className="p-0 hover:bg-transparent"
        />
      </div>

      {/* Phones only, where the Tracker panel never shows, so it stays outside the fieldset the switch disables. */}
      <div className="border-t border-[var(--border)] px-3 py-1">
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("world-state-in-top-bar")}
          label={localizeUi("settings.appearance.worldStateInTopBar")}
          help={localizeUi("settings.appearance.worldStateInTopBarHelp")}
          checked={worldStateInTopBar}
          onChange={setWorldStateInTopBar}
        />
      </div>

      <fieldset
        disabled={!trackerPanelEnabled}
        className={cn(
          "border-t border-[var(--border)] px-3 pb-3 pt-2 transition-opacity",
          trackerPanelEnabled ? "" : "opacity-45",
        )}
      >
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("tracker-replace-hud-icons")}
          label={localizeUi("settings.controls.replaceTrackerIcons.label")}
          checked={trackerPanelHideHudWidgets}
          onChange={setTrackerPanelHideHudWidgets}
          help={localizeUi("settings.controls.replaceTrackerIcons.help")}
        />
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("tracker-expression-sprites")}
          label={localizeUi("settings.controls.useExpressionSprites.label")}
          checked={trackerPanelUseExpressionSprites}
          onChange={setTrackerPanelUseExpressionSprites}
          help={localizeUi("settings.controls.useExpressionSprites.help")}
        />
        <div id={getSettingsControlAnchorId("tracker-panel-background")} className="mt-2 scroll-mt-3">
          <ColorPicker
            value={trackerPanelBackgroundColor}
            onChange={setTrackerPanelBackgroundColor}
            gradient
            compact
            label={localizeUi("settings.controls.panelBackground.label")}
            helpText={localizeUi("settings.help.panelBackground")}
            emptyText={localizeUi("ui.panels.trackerpanelappearancedrawer.defaultValue1", {
              value1: TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
            })}
            clearLabel={localizeUi("ui.panels.imagestyleprofileseditor.reset")}
          />
        </div>
        <div id={getSettingsControlAnchorId("tracker-desktop-size")} className="mt-2 grid scroll-mt-3 gap-1.5">
          <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
            {localizeUi("ui.panels.trackerpanelappearancedrawer.desktopSize")}
            <HelpTooltip
              text={localizeUi(
                "ui.panels.trackerpanelappearancedrawer.chooseTheDesignedDesktopWidthForTheTrackerPanel",
              )}
            />
          </span>
          <div className="flex flex-wrap gap-1">
            {TRACKER_PANEL_SIZE_PROFILE_OPTIONS.map((opt) => {
              const selected = trackerPanelSizeProfile === opt.id;
              return (
                <SettingsButton
                  key={opt.id}
                  onClick={() => setTrackerPanelSizeProfile(opt.id)}
                  aria-pressed={selected}
                  title={localizeUi("ui.panels.appearancesettings.value1Px", {
                    value1: getTrackerPanelWidthForProfile(opt.id),
                  })}
                  className="flex-auto"
                >
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-flex">
                      <TrackerSizeTierIcon sizeProfile={opt.id} />
                    </span>
                    {localizeUi(opt.label)}
                  </span>
                </SettingsButton>
              );
            })}
          </div>
        </div>
        <div id={getSettingsControlAnchorId("tracker-thought-display-mode")} className="mt-2 grid scroll-mt-3 gap-1.5">
          <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
            {localizeUi("ui.panels.trackerpanelappearancedrawer.thoughtDisplayMode")}
            <HelpTooltip
              text={localizeUi(
                "ui.panels.trackerpanelappearancedrawer.chooseWhetherFeaturedCharacterThoughtsOpenInsideTheTracker",
              )}
            />
          </span>
          <div className="grid grid-cols-2 gap-1">
            {TRACKER_THOUGHT_BUBBLE_DISPLAY_OPTIONS.map((opt) => {
              const selected = trackerPanelThoughtBubbleDisplay === opt.id;
              const Icon = opt.id === "inline" ? Dock : MessageCircle;
              return (
                <SettingsButton
                  key={opt.id}
                  onClick={() => setTrackerPanelThoughtBubbleDisplay(opt.id)}
                  aria-pressed={selected}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Icon size="0.75rem" />
                    {localizeUi(opt.label)}
                  </span>
                </SettingsButton>
              );
            })}
          </div>
        </div>
        <div id={getSettingsControlAnchorId("tracker-stat-display-mode")} className="mt-2 grid scroll-mt-3 gap-1.5">
          <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
            {localizeUi("ui.panels.trackerpanelappearancedrawer.statDisplayMode")}
          </span>
          <div className="grid grid-cols-2 gap-1">
            {TRACKER_STAT_DISPLAY_OPTIONS.map((option) => {
              const selected = trackerStatDisplayMode === option;
              const Icon = option === "bars" ? BarChart3 : Gauge;
              const label = localizeUi(
                option === "bars"
                  ? "ui.panels.trackerpanelappearancedrawer.bars"
                  : "ui.panels.trackerpanelappearancedrawer.gauges",
              );
              const description = localizeUi(
                option === "bars"
                  ? "ui.panels.trackerpanelappearancedrawer.barsDescription"
                  : "ui.panels.trackerpanelappearancedrawer.gaugesDescription",
              );
              return (
                <SettingsButton
                  key={option}
                  onClick={() => setTrackerStatDisplayMode(option)}
                  aria-pressed={selected}
                  title={description}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Icon size="0.75rem" />
                    {label}
                  </span>
                </SettingsButton>
              );
            })}
          </div>
        </div>
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("tracker-docked-thoughts")}
          label={localizeUi("settings.controls.alwaysShowDockedThoughts.label")}
          checked={trackerPanelDockedThoughtsAlwaysVisible}
          onChange={setTrackerPanelDockedThoughtsAlwaysVisible}
          help={localizeUi("settings.controls.alwaysShowDockedThoughts.help")}
        />
        <div
          id={getSettingsControlAnchorId("tracker-temperature-unit")}
          className="mt-2 flex scroll-mt-3 min-h-8 items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
            {localizeUi("ui.panels.trackerpanelappearancedrawer.temperatureUnit")}
            <HelpTooltip
              text={localizeUi(
                "ui.panels.trackerpanelappearancedrawer.changesTrackerPanelAndRoleplayHudTemperatureDisplaysWithout",
              )}
            />
          </span>
          <div
            role="group"
            aria-label={localizeUi("ui.panels.trackerpanelappearancedrawer.temperatureUnit")}
            className="grid shrink-0 grid-cols-2 gap-1"
          >
            {(
              [
                {
                  unit: "celsius",
                  label: localizeUi("ui.panels.trackerpanelappearancedrawer.c"),
                  title: localizeUi("ui.panels.trackerpanelappearancedrawer.celsius"),
                },
                {
                  unit: "fahrenheit",
                  label: localizeUi("ui.panels.trackerpanelappearancedrawer.f"),
                  title: localizeUi("ui.panels.trackerpanelappearancedrawer.fahrenheit"),
                },
              ] as const
            ).map((option) => (
              <SettingsButton
                key={option.unit}
                aria-pressed={trackerTemperatureUnit === option.unit}
                title={option.title}
                onClick={() => setTrackerTemperatureUnit(option.unit)}
              >
                {option.label}
              </SettingsButton>
            ))}
          </div>
        </div>
        <TrackerPanelCardOrderSetting />
        <TrackerCardColorSettings />
      </fieldset>
    </section>
  );
}

export function SettingsPanel() {
  // #10004: the floating window says how much room there is; the sidebar is always narrow.
  const settingsLayout = useContext(SettingsLayoutContext);
  const settingsRootRef = useRef<HTMLDivElement>(null);
  const [mountedSettingsTabs] = useState(() => new Set<string>());
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const rawSettingsTab = useUIStore((s) => s.settingsTab);
  const setSettingsTab = useUIStore((s) => s.setSettingsTab);
  const settingsTargetControlId = useUIStore((s) => s.settingsTargetControlId);
  const setSettingsTargetControlId = useUIStore((s) => s.setSettingsTargetControlId);
  const settingsTargetSectionId = useUIStore((s) => s.settingsTargetSectionId);
  const setSettingsTargetSectionId = useUIStore((s) => s.setSettingsTargetSectionId);
  const settingsTab = normalizeSettingsTab(rawSettingsTab);
  const [settingsSearch, setSettingsSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchJump, setSearchJump] = useState<SettingsSearchResult | null>(null);
  const [returnToResults, setReturnToResults] = useState(false);
  const [focusedSectionId, setFocusedSectionId] = useState<SettingsSectionId | null>(null);
  const settingsShowAll = useUIStore((s) => s.settingsShowAll);
  const setShowAll = useUIStore((s) => s.setSettingsShowAll);
  const activePanelRef = useRef<HTMLDivElement | null>(null);
  const searchResultsRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeSection = focusedSectionId ? SETTINGS_SECTION_BY_ID.get(focusedSectionId) : undefined;
  const hiddenSettings = useHiddenSettings();
  const focusedSection =
    activeSection?.tab === settingsTab && !hiddenSettings.has(activeSection.id) ? activeSection : undefined;
  const showAll = settingsShowAll && !focusedSection;
  const backToResults = !!focusedSection && returnToResults && !!settingsSearch.trim();
  const activeTab = TABS.find((tab) => tab.id === settingsTab)!;
  const activeSections = SETTINGS_SECTIONS.filter(
    (section) => section.tab === settingsTab && !hiddenSettings.has(section.id),
  );
  const searchResults = searchSettings(settingsSearch, localize, t).filter(
    (result) => !hiddenSettings.has(result.type === "control" ? result.control.id : result.section.id),
  );
  const searching = searchOpen && !!settingsSearch.trim();
  const browsing = !focusedSection && !showAll;
  useCardPacking(settingsRootRef, settingsLayout === "medium" && showAll && !searching);

  useEffect(() => {
    if (rawSettingsTab !== settingsTab) setSettingsTab(settingsTab);
  }, [rawSettingsTab, setSettingsTab, settingsTab]);
  mountedSettingsTabs.add(settingsTab);

  const browseCategory = (tab: SettingsTabId) => {
    setSettingsTab(tab);
    setFocusedSectionId(null);
    setSearchOpen(false);
  };

  const jumpToSearchResult = useCallback(
    (result: SettingsSearchResult, fromSearch = false) => {
      const section = result.section;
      if (section.id === "omnibar") {
        useUIStore.getState().openOmnibarSettings(result.type === "control" ? result.control.id : null, true);
        return;
      }
      if (result.type === "control" && result.control.home) {
        setFocusedSectionId(null);
        setReturnToResults(false);
        useUIStore.getState().openModal("job-settings", { job: "voice" });
        return;
      }
      setSearchOpen(false);
      setSettingsTab(section.tab);
      setFocusedSectionId(section.id);
      setReturnToResults(fromSearch);
      setSearchJump(result);
    },
    [setSettingsTab],
  );

  useEffect(() => {
    if (!searchJump || searchJump.section.id !== focusedSection?.id || searching) return;
    let observer: MutationObserver | undefined;
    let frame = 0;
    const stopWatching = () => {
      // Here and not only when the effect is cleaned up: a frame can come before React gets to that.
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener("focusin", cancelOutsideFocus);
      document.removeEventListener("focusin", cancelForEarlierFocus);
    };
    const cancel = () => {
      stopWatching();
      setSearchJump(null);
    };
    const cancelOutsideFocus = (event: FocusEvent) => {
      if (!(event.target instanceof Node) || settingsRootRef.current?.contains(event.target)) return;
      cancel();
    };
    // What takes focus before the jump lands keeps it: a dialog, or a field of the section that someone is typing in
    // already, whose next keys the jump would lose (#11727). WebKit can hold the frames below back until the section
    // has loaded, past the loading check further down, so this listens from the start.
    const cancelForEarlierFocus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      if (activePanelRef.current?.contains(event.target)) cancel();
      else if (event.target.closest('[aria-modal="true"]')) cancelOutsideFocus(event);
    };
    document.addEventListener("focusin", cancelForEarlierFocus);
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        const panel = activePanelRef.current;
        if (!panel) return;
        const section = panel.querySelector<HTMLElement>(`#${getSettingsSectionAnchorId(searchJump.section.id)}`);
        const focus = () => {
          const control =
            searchJump.type === "control"
              ? panel.querySelector<HTMLElement>(`#${getSettingsControlAnchorId(searchJump.control.id)}`)
              : null;
          if (searchJump.type === "control" && !control && section?.querySelector('[aria-busy="true"]')) return;
          stopWatching();
          const target = control ?? section;
          if (!target) return;
          panel
            .querySelectorAll("[data-settings-search-target]")
            .forEach((previous) => previous.removeAttribute("data-settings-search-target"));
          if (control) control.setAttribute("data-settings-search-target", "true");
          const reducedMotion = matchesMediaQuery(REDUCED_MOTION_QUERY);
          const top = target.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
          panel.scrollTo({ top: Math.max(0, top - 12), behavior: reducedMotion ? "instant" : "smooth" });
          const fieldSelector =
            'input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled)';
          const focusableSelector =
            fieldSelector + ', button:not(:disabled):not(.cursor-help), a[href], [tabindex]:not([tabindex="-1"])';
          const focusTarget = control
            ? ((target.matches(focusableSelector) ? target : null) ??
              target.querySelector<HTMLElement>("[data-settings-focus]") ??
              target.querySelector<HTMLElement>(fieldSelector) ??
              target.querySelector<HTMLElement>(focusableSelector) ??
              target)
            : target;
          if (focusTarget === target && !target.matches(focusableSelector)) target.tabIndex = -1;
          focusTarget.focus({ preventScroll: true });
          setSearchJump(null);
        };
        if (searchJump.type === "control" && section?.querySelector('[aria-busy="true"]')) {
          const active = document.activeElement;
          if (active?.closest('[aria-modal="true"]') && !settingsRootRef.current?.contains(active)) {
            setSearchJump(null);
            return;
          }
          document.addEventListener("focusin", cancelOutsideFocus);
          observer = new MutationObserver(focus);
          observer.observe(section, { childList: true, subtree: true, attributeFilter: ["aria-busy"] });
        }
        focus();
      });
    });
    return stopWatching;
  }, [focusedSection, searchJump, searching]);

  useEffect(() => {
    if (!settingsTargetControlId && !settingsTargetSectionId) return;
    const control = SETTINGS_SEARCHABLE_CONTROLS.find((entry) => entry.id === settingsTargetControlId);
    const controlSection = control && SETTINGS_SECTION_BY_ID.get(control.sectionId);
    if (control && controlSection) {
      jumpToSearchResult({ type: "control", control, section: controlSection });
    } else if (settingsTargetSectionId) {
      const section = SETTINGS_SECTION_BY_ID.get(settingsTargetSectionId);
      if (section) jumpToSearchResult({ type: "section", section });
    }
    setSettingsTargetControlId(null);
    setSettingsTargetSectionId(null);
  }, [
    jumpToSearchResult,
    setSettingsTargetControlId,
    setSettingsTargetSectionId,
    settingsTargetControlId,
    settingsTargetSectionId,
  ]);

  return (
    <div
      ref={settingsRootRef}
      data-settings-layout={settingsLayout}
      data-settings-view={showAll ? "all" : "topic"}
      data-settings-topic={focusedSection?.id}
      className="mari-settings-panel-chrome flex h-full flex-col overflow-hidden"
    >
      <div className="mari-editor-header mari-settings-search-header">
        <label className="relative block w-full">
          <Search
            size="0.875rem"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
          />
          <Input
            ref={searchInputRef}
            type="search"
            value={settingsSearch}
            onChange={(event) => {
              setSettingsSearch(event.target.value);
              setSearchJump(null);
              setSearchOpen(true);
            }}
            onFocus={() => {
              setSearchJump(null);
              setSearchOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Escape") {
                event.preventDefault();
                setSearchOpen(false);
              }
              if (searching && event.key === "Enter" && searchResults[0]) {
                event.preventDefault();
                jumpToSearchResult(searchResults[0], true);
              }
              if (searching && event.key === "ArrowDown") {
                event.preventDefault();
                searchResultsRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
              }
            }}
            aria-label={t("settings.navigation.searchAll")}
            aria-controls={searching ? "settings-search-results" : undefined}
            placeholder={t("settings.navigation.searchAll")}
            className="h-10 w-full rounded-lg pl-9 pr-9 text-xs"
          />
          {settingsSearch && (
            <Button
              onClick={() => {
                setSettingsSearch("");
                searchInputRef.current?.focus();
                setSearchOpen(false);
              }}
              aria-label={localize("Clear settings search")}
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2"
            >
              <X size="0.75rem" />
            </Button>
          )}
        </label>
      </div>

      <div className="mari-settings-category-bar flex shrink-0 flex-col gap-1.5 border-b border-[var(--border)]/70 px-2.5 py-1.5">
        <Tabs
          items={TABS.map((tab) => ({
            id: tab.id,
            label: t(tab.labelKey),
            title: t(tab.descriptionKey),
            icon: <tab.icon size="0.875rem" />,
          }))}
          value={settingsTab}
          onChange={browseCategory}
          variant="pill"
          columns={settingsLayout === "medium" ? TABS.length : 3}
          idPrefix="settings"
          label={localize("Settings categories")}
        />
      </div>

      {searching ? (
        <div
          ref={searchResultsRef}
          id="settings-search-results"
          className="mari-settings-content min-h-0 flex-1 overflow-y-auto p-3"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              searchInputRef.current?.focus();
              setSearchOpen(false);
            }
          }}
        >
          <p role="status" className="mb-3 text-xs text-[var(--muted-foreground)]">
            {t("settings.navigation.results", { count: searchResults.length })}
          </p>
          {searchResults.length ? (
            <div className="divide-y divide-[var(--border)]/60">
              {searchResults.map((result) => {
                const label =
                  result.type === "control" ? settingsControlLabel(result.control, t) : localize(result.section.label);
                const description =
                  result.type === "control"
                    ? settingsControlDescription(result.control, t)
                    : settingsSectionDescription(result.section, localize, t);
                return (
                  <button
                    key={`${result.type}-${result.type === "control" ? result.control.id : result.section.id}`}
                    type="button"
                    onClick={() => jumpToSearchResult(result, true)}
                    className="group flex w-full items-center gap-2 rounded-md px-2 py-3 text-left hover:bg-[var(--accent)]/60 focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                        {settingsLocationPath(
                          result.section.id,
                          localize,
                          result.type === "control" ? result.control.id : undefined,
                        )}
                      </span>
                      <span className="mt-1 block text-sm font-semibold text-[var(--foreground)]">
                        <SettingsSearchHighlight text={label} query={settingsSearch} />
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-[var(--muted-foreground)]">
                        {description}
                      </span>
                    </span>
                    <ChevronRight size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-6 text-center">
              <Search size="1.25rem" className="mx-auto mb-3 text-[var(--muted-foreground)]" />
              <p className="text-sm font-semibold">{localize("No matching settings.")}</p>
              <p className="mt-2 text-xs text-[var(--muted-foreground)]">{t("settings.navigation.searchHint")}</p>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mari-settings-view-bar flex shrink-0 items-center gap-2 border-b border-[var(--border)]/60 px-3 py-2">
            {focusedSection && (
              <Button
                aria-label={t(
                  backToResults
                    ? "settings.navigation.backToResults"
                    : settingsShowAll
                      ? "settings.navigation.backToAll"
                      : "settings.navigation.backToTopics",
                )}
                onClick={() => {
                  if (backToResults) setSearchOpen(true);
                  else setFocusedSectionId(null);
                  window.requestAnimationFrame(() => {
                    const target = backToResults
                      ? searchInputRef.current
                      : document.getElementById(
                          settingsShowAll ? `settings-tab-${settingsTab}` : `settings-topic-${focusedSection.id}`,
                        );
                    target?.focus();
                  });
                }}
                size="icon"
                className="min-h-9 min-w-9"
              >
                <ChevronLeft size="0.875rem" />
              </Button>
            )}
            <div className="min-w-0 flex-1">
              <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">{t(activeTab.labelKey)}</span>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                {focusedSection
                  ? localize(focusedSection.label)
                  : t(showAll ? "settings.navigation.allInView" : "settings.navigation.topics")}
              </h2>
            </div>
            <div
              role="group"
              aria-label={t("settings.navigation.view")}
              className="mari-chrome-segmented mari-chrome-segmented--two !min-h-0 w-20 max-sm:w-[5.625rem]"
            >
              {[
                { all: false, label: t("settings.navigation.topics") },
                { all: true, label: t("settings.navigation.allInView") },
              ].map(({ all, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  aria-pressed={showAll === all}
                  title={label}
                  className="mari-chrome-segmented__button !min-h-[2.125rem] focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ring)] max-sm:!min-h-11"
                  onClick={() => {
                    setFocusedSectionId(null);
                    setShowAll(all);
                  }}
                >
                  <svg width="0.875rem" height="0.875rem" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    {all ? (
                      <path
                        d="M3 5h18M3 12h18M3 19h18"
                        stroke="currentColor"
                        strokeWidth="1.65"
                        strokeLinecap="round"
                      />
                    ) : (
                      <>
                        <path
                          d="M3 4v8h5.5v8M7.5 4h14M12.75 12h8.75M12.75 20h8.75"
                          stroke="currentColor"
                          strokeWidth="1.65"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <circle cx="3" cy="4" r="1.85" fill="currentColor" />
                        <circle cx="8.5" cy="12" r="1.85" fill="currentColor" />
                        <circle cx="8.5" cy="20" r="1.85" fill="currentColor" />
                      </>
                    )}
                  </svg>
                </button>
              ))}
            </div>
          </div>

          {browsing && (
            <div
              id={`settings-panel-${settingsTab}`}
              role="tabpanel"
              aria-labelledby={`settings-tab-${settingsTab}`}
              className="mari-settings-content min-h-0 flex-1 overflow-y-auto p-3"
            >
              <nav
                aria-label={t("settings.navigation.topicNavigation")}
                className="mari-edit divide-y divide-[var(--mari-divider)]"
              >
                {activeSections.map((section) => (
                  <button
                    key={section.id}
                    id={`settings-topic-${section.id}`}
                    type="button"
                    onClick={() => jumpToSearchResult({ type: "section", section })}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-[var(--mari-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-[var(--foreground)]">
                        {localize(section.label)}
                      </span>
                    </span>
                    <ChevronRight size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />
                  </button>
                ))}
              </nav>
            </div>
          )}
        </>
      )}

      <div className={cn("relative min-h-0 flex-1", (searching || browsing) && "hidden")}>
        {TABS.map((tab) => {
          if (!mountedSettingsTabs.has(tab.id)) return null;
          const Comp = SETTINGS_COMPONENTS[tab.id];
          const active = settingsTab === tab.id && !searching && !browsing;
          return (
            <Activity key={tab.id} mode={active ? "visible" : "hidden"}>
              <div
                id={browsing && settingsTab === tab.id ? undefined : `settings-panel-${tab.id}`}
                role="tabpanel"
                aria-labelledby={`settings-tab-${tab.id}`}
                hidden={!active}
                ref={active ? activePanelRef : undefined}
                className="mari-settings-content absolute inset-0 overflow-y-auto p-3"
              >
                <SettingsFocusContext value={focusedSection?.id ?? null}>
                  <Comp />
                </SettingsFocusContext>
              </div>
            </Activity>
          );
        })}
      </div>

      {canReportProblem() && (
        <div className="shrink-0 border-t border-[var(--border)]/60 px-3 py-2">
          <SettingsButton
            className="min-h-11 w-full text-xs"
            onClick={() => useUIStore.getState().openModal("report-problem")}
          >
            <Bug size="0.875rem" />
            {t("reportProblem.title")}
          </SettingsButton>
        </div>
      )}
    </div>
  );
}

function SettingsSearchHighlight({ text, query }: { text: string; query: string }) {
  const tokens = query
    .trim()
    .split(/\s+/u)
    .filter(Boolean)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!tokens.length) return text;
  return text.split(new RegExp(`(${tokens.join("|")})`, "giu")).map((part, index) =>
    index % 2 ? (
      <mark key={index} className="rounded-sm bg-[var(--primary)]/20 text-inherit">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

function QuickRepliesSetting() {
  const { t: localizeUi } = useUiTranslation();
  const showQuickRepliesMenu = useUIStore((s) => s.showQuickRepliesMenu);
  const setShowQuickRepliesMenu = useUIStore((s) => s.setShowQuickRepliesMenu);
  const showQuickReplyPostOnly = useUIStore((s) => s.showQuickReplyPostOnly);
  const setShowQuickReplyPostOnly = useUIStore((s) => s.setShowQuickReplyPostOnly);
  const showQuickReplyGuide = useUIStore((s) => s.showQuickReplyGuide);
  const setShowQuickReplyGuide = useUIStore((s) => s.setShowQuickReplyGuide);
  const showQuickReplyImpersonate = useUIStore((s) => s.showQuickReplyImpersonate);
  const setShowQuickReplyImpersonate = useUIStore((s) => s.setShowQuickReplyImpersonate);

  return (
    <div className="min-w-0 divide-y divide-[var(--mari-divider)]">
      <ToggleSetting
        anchorId={getSettingsControlAnchorId(QUICK_REPLIES_SETTINGS_CONTROL_ID)}
        label={localizeUi("settings.quickReplies.label")}
        checked={showQuickRepliesMenu}
        onChange={setShowQuickRepliesMenu}
        help={localizeUi("settings.help.quickReplies")}
      />
      {showQuickRepliesMenu && (
        <div className="min-w-0" role="group" aria-label={localizeUi("settings.quickReplies.roleGroup")}>
          <div className="divide-y divide-[var(--mari-divider)]">
            <ToggleSetting
              label={localizeUi("settings.quickReplies.postOnly.label")}
              checked={showQuickReplyPostOnly}
              onChange={setShowQuickReplyPostOnly}
              help={localizeUi("settings.quickReplies.postOnly.description")}
            />
            <ToggleSetting
              label={localizeUi("settings.quickReplies.guide.label")}
              checked={showQuickReplyGuide}
              onChange={setShowQuickReplyGuide}
              help={localizeUi("settings.quickReplies.guide.description")}
            />
            <ToggleSetting
              label={localizeUi("settings.quickReplies.impersonate.label")}
              checked={showQuickReplyImpersonate}
              onChange={setShowQuickReplyImpersonate}
              help={localizeUi("settings.quickReplies.impersonate.description")}
            />
          </div>
          <CustomQuickRepliesManager />
        </div>
      )}
    </div>
  );
}

function CustomQuickReplyIconButton({
  icon,
  onSelect,
}: {
  icon: string | undefined;
  onSelect: (icon: string) => void;
}) {
  const localize = useLocalizedUiText();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        ref={buttonRef}
        onClick={() => setOpen((current) => !current)}
        size="icon"
        className="text-xs"
        title={localize("Choose quick reply icon")}
        aria-label={localize("Choose quick reply icon")}
        aria-expanded={open}
      >
        {icon?.trim() || "✨"}
      </Button>
      <EmojiPicker
        open={open}
        onClose={() => setOpen(false)}
        onSelect={(emoji) => {
          onSelect(emoji);
          setOpen(false);
        }}
        anchorRef={buttonRef}
      />
    </>
  );
}

function CustomQuickRepliesManager() {
  const localize = useLocalizedUiText();
  const customQuickReplies = useUIStore((s) => s.customQuickReplies);
  const addCustomQuickReply = useUIStore((s) => s.addCustomQuickReply);
  const updateCustomQuickReply = useUIStore((s) => s.updateCustomQuickReply);
  const removeCustomQuickReply = useUIStore((s) => s.removeCustomQuickReply);

  return (
    <div className="mt-1 min-w-0 max-w-full overflow-hidden border-t border-[var(--border)]/60 pt-2">
      <div className="mb-1 flex min-w-0 items-center justify-between gap-2 px-1">
        <span className="min-w-0 truncate text-[0.65rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          {localize("Custom quick replies")}
        </span>
        <SettingsButton onClick={() => addCustomQuickReply("", "")} title={localize("Add a custom quick reply")}>
          <Plus size="0.75rem" aria-hidden="true" />
          {localize("Add")}
        </SettingsButton>
      </div>
      {customQuickReplies.length > 0 && (
        <div className="grid min-w-0 max-w-full gap-1.5">
          {customQuickReplies.map((entry) => (
            <div
              key={entry.id}
              className="grid min-w-0 max-w-full gap-1 overflow-hidden rounded-md border border-[var(--border)]/60 bg-[var(--background)]/30 p-1.5"
            >
              <div className="flex min-w-0 max-w-full items-center gap-1.5">
                <CustomQuickReplyIconButton
                  icon={entry.icon}
                  onSelect={(icon) => updateCustomQuickReply(entry.id, { icon })}
                />
                <input
                  value={entry.label}
                  onChange={(event) => updateCustomQuickReply(entry.id, { label: event.target.value })}
                  placeholder={localize("Button label")}
                  className="min-w-0 flex-1 rounded bg-[var(--secondary)]/60 px-2 py-1 text-xs outline-none ring-1 ring-transparent focus:ring-[var(--primary)]/40"
                />
                <IconButton
                  onClick={() => removeCustomQuickReply(entry.id)}
                  variant="danger"
                  size="icon"
                  label={localize("Remove quick reply")}
                >
                  <Trash2 size="0.75rem" aria-hidden="true" />
                </IconButton>
              </div>
              <textarea
                value={entry.content}
                onChange={(event) => updateCustomQuickReply(entry.id, { content: event.target.value })}
                placeholder={localize("Message, macro, or /slash command to send")}
                rows={2}
                className="min-w-0 max-w-full resize-y rounded bg-[var(--secondary)]/60 px-2 py-1 text-xs outline-none ring-1 ring-transparent focus:ring-[var(--primary)]/40"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Documentation language row (Settings › General › App behavior). Separate from
 * the UI-language selector above it: this controls which docs/i18n/<code> tree
 * the in-app guides are served from. The choice is server-authoritative (a
 * data-dir app-setting), so it survives updates and applies to every device.
 */
function DocsLanguageSetting() {
  const { t: localizeUi } = useUiTranslation();
  const { data: status, isLoading: statusLoading } = useDocsLanguage();
  const setDocsLanguage = useSetDocsLanguage();
  const fixDocsLanguage = useFixDocsLanguage();
  // null = "no pending pick"; the select then mirrors the server-active language.
  const [pickedLanguage, setPickedLanguage] = useState<string | null>(null);

  const active = status?.active ?? "en";
  const options = status?.available ?? [];
  const selection = pickedLanguage ?? active;
  const pendingSwitch = selection !== active;
  const selectionInfo = options.find((option) => option.code === selection);
  const activeInfo = options.find((option) => option.code === active);
  const integrityOk = status ? status.integrity.ok : true;
  // A language without a downloaded pack needs a download first — the button
  // becomes "Download & replace" and the switch may take a short while.
  const needsDownload = pendingSwitch && selection !== "en" && !(selectionInfo?.installed ?? false);
  const installProgress = status?.install ?? null;

  const handleSwitch = async () => {
    try {
      const result = await setDocsLanguage.mutateAsync(selection);
      setPickedLanguage(null);
      const label = result.available.find((option) => option.code === result.active)?.label ?? result.active;
      toast.success(localizeUi("settings.application.docsLanguage.switched", { language: label }));
    } catch (err) {
      const reason =
        err instanceof ApiError && err.status === 409
          ? localizeUi("settings.application.docsLanguage.installInProgress")
          : err instanceof Error
            ? err.message
            : String(err);
      toast.error(localizeUi("settings.application.docsLanguage.switchFailed", { reason }));
    }
  };

  const handleFix = async () => {
    try {
      const result = await fixDocsLanguage.mutateAsync();
      setPickedLanguage(null);
      // Say what the fix actually did: re-downloaded the pack, reset to
      // English, or just swept leftovers — the outcomes are very different.
      const message = !result.repaired
        ? "settings.application.docsLanguage.healthy"
        : result.actions.includes("reinstalled-pack")
          ? "settings.application.docsLanguage.fixedReinstalled"
          : result.actions.some((action) => action.startsWith("reset"))
            ? "settings.application.docsLanguage.fixed"
            : "settings.application.docsLanguage.fixedCleaned";
      toast.success(localizeUi(message));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div id={getSettingsControlAnchorId("docs-language")} className="flex scroll-mt-3 flex-col gap-1">
      <div className="inline-flex items-center gap-1 text-xs font-medium">
        <label htmlFor="settings-docs-language-select">{localizeUi("settings.application.docsLanguage.label")}</label>
        <HelpTooltip
          text={localizeUi("settings.application.docsLanguage.help")}
          ariaLabel={localizeUi("settings.application.docsLanguage.helpLabel")}
        />
      </div>
      <LanguagePicker
        id="settings-docs-language-select"
        label={localizeUi("settings.application.docsLanguage.label")}
        value={selection}
        onChange={setPickedLanguage}
        disabled={statusLoading || setDocsLanguage.isPending}
        options={options.length > 0 ? options : [{ code: "en", label: "English" }]}
      />
      {activeInfo && active !== "en" ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("settings.application.docsLanguage.active", {
            count: activeInfo.total,
            language: activeInfo.label,
            translated: activeInfo.translated,
            total: activeInfo.total,
          })}
        </p>
      ) : null}
      {((pendingSwitch && selection !== "en") || active !== "en") && (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("settings.application.docsLanguage.fallbackNote")}
        </p>
      )}
      {needsDownload ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("settings.application.docsLanguage.downloadNote")}
        </p>
      ) : null}
      {pendingSwitch ? (
        <SettingsPrimaryButton
          onClick={() => void handleSwitch()}
          disabled={setDocsLanguage.isPending}
          className="w-full"
        >
          {setDocsLanguage.isPending ? (
            <>
              <Spinner size="sm" />
              {installProgress && installProgress.filesTotal > 0
                ? localizeUi("settings.application.docsLanguage.downloading", {
                    done: installProgress.filesDone,
                    total: installProgress.filesTotal,
                  })
                : localizeUi("settings.application.docsLanguage.switching")}
            </>
          ) : (
            <>
              <BookOpen size="0.8125rem" />
              {needsDownload
                ? localizeUi("settings.application.docsLanguage.downloadAndReplace")
                : localizeUi("settings.application.docsLanguage.switch", {
                    language: selectionInfo?.label ?? selection,
                  })}
            </>
          )}
        </SettingsPrimaryButton>
      ) : null}
      {!integrityOk ? (
        <div className="flex flex-col gap-1.5 rounded-lg bg-[var(--background)]/60 p-2 ring-1 ring-[var(--border)]">
          <div className="flex items-start gap-1.5">
            <AlertTriangle size="0.8125rem" className="mt-0.5 shrink-0 text-amber-500" />
            <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("settings.application.docsLanguage.fixNeeded")}
            </span>
          </div>
          <SettingsPrimaryButton
            onClick={() => void handleFix()}
            disabled={fixDocsLanguage.isPending}
            className="w-full"
          >
            {fixDocsLanguage.isPending ? (
              <>
                <Spinner size="sm" />
                {localizeUi("settings.application.docsLanguage.fixing")}
              </>
            ) : (
              <>
                <Wrench size="0.8125rem" />
                {localizeUi("settings.application.docsLanguage.fix")}
              </>
            )}
          </SettingsPrimaryButton>
        </div>
      ) : null}
    </div>
  );
}

function SearchAndMariSettingsTopic() {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  return (
    <SettingsSection
      title={localize(SETTINGS_SECTION_BY_ID.get("omnibar")!.label)}
      anchorId={getSettingsSectionAnchorId("omnibar")}
    >
      <SettingsPrimaryButton onClick={() => useUIStore.getState().openOmnibarSettings(null, true)} className="w-full">
        {t("settings.navigation.openSearchAndMari")}
        <ChevronRight size="0.875rem" />
      </SettingsPrimaryButton>
    </SettingsSection>
  );
}

function GeneralSettings() {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const musicDjInstalled = installedCapabilities.some(
    (capability) => capability.id === "spotify" && capability.status === "active",
  );
  const enableStreaming = useUIStore((s) => s.enableStreaming);
  const notificationPosition = useUIStore((s) => s.notificationPosition);
  const setNotificationPosition = useUIStore((s) => s.setNotificationPosition);
  const showPaidAgentConnectionWarning = useUIStore((s) => s.showPaidAgentConnectionWarning);
  const setShowPaidAgentConnectionWarning = useUIStore((s) => s.setShowPaidAgentConnectionWarning);
  const showIllustratorReasonToasts = useUIStore((s) => s.showIllustratorReasonToasts);
  const setShowIllustratorReasonToasts = useUIStore((s) => s.setShowIllustratorReasonToasts);
  const setEnableStreaming = useUIStore((s) => s.setEnableStreaming);
  const streamingSpeed = useUIStore((s) => s.streamingSpeed);
  const setStreamingSpeed = useUIStore((s) => s.setStreamingSpeed);

  const gameMiddleMouseNav = useUIStore((s) => s.gameMiddleMouseNav);
  const setGameMiddleMouseNav = useUIStore((s) => s.setGameMiddleMouseNav);

  const enterToSendRP = useUIStore((s) => s.enterToSendRP);
  const setEnterToSendRP = useUIStore((s) => s.setEnterToSendRP);
  const enterToSendConvo = useUIStore((s) => s.enterToSendConvo);
  const setEnterToSendConvo = useUIStore((s) => s.setEnterToSendConvo);
  const enterToSendGame = useUIStore((s) => s.enterToSendGame);
  const setEnterToSendGame = useUIStore((s) => s.setEnterToSendGame);
  const guideGenerations = useUIStore((s) => s.guideGenerations);
  const setGuideGenerations = useUIStore((s) => s.setGuideGenerations);
  const keepGuidanceAfterRegenerate = useUIStore((s) => s.keepGuidanceAfterRegenerate);
  const setKeepGuidanceAfterRegenerate = useUIStore((s) => s.setKeepGuidanceAfterRegenerate);
  const addCyoaChoicesToMessage = useUIStore((s) => s.addCyoaChoicesToMessage);
  const setAddCyoaChoicesToMessage = useUIStore((s) => s.setAddCyoaChoicesToMessage);
  const chatHelpButtonHidden = useUIStore((s) => s.chatHelpButtonHidden ?? false);
  const setChatHelpButtonHidden = useUIStore((s) => s.setChatHelpButtonHidden);
  const achievementsEnabled = useUIStore((s) => s.achievementsEnabled);
  const setAchievementsEnabled = useUIStore((s) => s.setAchievementsEnabled);
  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const setMessagesPerPage = useUIStore((s) => s.setMessagesPerPage);

  const loadRemoteMessageImages = useUIStore((s) => s.loadRemoteMessageImages);
  const setLoadRemoteMessageImages = useUIStore((s) => s.setLoadRemoteMessageImages);
  const trimIncompleteModelOutput = useUIStore((s) => s.trimIncompleteModelOutput);
  const setTrimIncompleteModelOutput = useUIStore((s) => s.setTrimIncompleteModelOutput);
  const continueAddsNewline = useUIStore((s) => s.continueAddsNewline);
  const setContinueAddsNewline = useUIStore((s) => s.setContinueAddsNewline);
  const speechToTextEnabled = useUIStore((s) => s.speechToTextEnabled);
  const setSpeechToTextEnabled = useUIStore((s) => s.setSpeechToTextEnabled);
  const musicPlayerEnabled = useUIStore((s) => s.musicPlayerEnabled);
  const setMusicPlayerEnabled = useUIStore((s) => s.setMusicPlayerEnabled);
  const musicPlayerSource = useUIStore((s) => s.musicPlayerSource);
  const setMusicPlayerSource = useUIStore((s) => s.setMusicPlayerSource);
  useSyncExternalStore(subscribeMusicSources, musicSourcesVersion, musicSourcesVersion);
  // The players that can show: Music DJ's own, and any an installed music package adds.
  const musicSources = availableMusicSources(musicDjInstalled);
  const musicPlayerShows = musicPlayerEnabled && musicSources.includes(musicPlayerSource);
  const intuitiveSwipeNavigation = useUIStore((s) => s.intuitiveSwipeNavigation);
  const setIntuitiveSwipeNavigation = useUIStore((s) => s.setIntuitiveSwipeNavigation);
  const intuitiveSwipeRerollLatest = useUIStore((s) => s.intuitiveSwipeRerollLatest);
  const setIntuitiveSwipeRerollLatest = useUIStore((s) => s.setIntuitiveSwipeRerollLatest);
  const editLastMessageOnArrowUp = useUIStore((s) => s.editLastMessageOnArrowUp);
  const setEditLastMessageOnArrowUp = useUIStore((s) => s.setEditLastMessageOnArrowUp);
  const editMessageOnDoubleClick = useUIStore((s) => s.editMessageOnDoubleClick);
  const setEditMessageOnDoubleClick = useUIStore((s) => s.setEditMessageOnDoubleClick);
  const contextMenusEnabled = useUIStore((s) => s.contextMenusEnabled);
  const setContextMenusEnabled = useUIStore((s) => s.setContextMenusEnabled);
  const contextMenuSurfaces = useUIStore((s) => s.contextMenuSurfaces);
  const setContextMenuSurfaceEnabled = useUIStore((s) => s.setContextMenuSurfaceEnabled);

  return (
    <div className="flex flex-col gap-3">
      <SettingsSection
        title={t("settings.application.title")}

        icon={<Power size="0.875rem" />}
        {...getSettingsSectionAnchorProps("application")}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-2.5">
            <UILanguageSetting anchorId={getSettingsControlAnchorId("language")} />
            <DocsLanguageSetting />
          </div>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("hide-chat-help-button")}
            label={localizeUi("settings.controls.chatHelpButton.label")}
            checked={!chatHelpButtonHidden}
            onChange={(shown) => setChatHelpButtonHidden(!shown)}
            help={localizeUi("settings.controls.chatHelpButton.help")}
          />
          {hasSetting("android-status-bar") && <AndroidStatusBarSetting />}
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("achievements")}
            label={localizeUi("home.achievements.title")}
            checked={achievementsEnabled}
            onChange={setAchievementsEnabled}
            help={localizeUi("settings.controls.achievements.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("music-player")}
            label={localizeUi("settings.controls.musicPlayer.label")}
            checked={musicPlayerShows}
            onChange={(on) => {
              // A saved player that no installed agent has gives way to one that can show.
              if (on && !musicSources.includes(musicPlayerSource)) setMusicPlayerSource(musicSources[0]!);
              else setMusicPlayerEnabled(on);
            }}
            help={localizeUi(
              musicSources.length
                ? "settings.controls.musicPlayer.help"
                : "settings.controls.musicPlayer.requiresMusicAgent",
            )}
            disabled={!musicSources.length}
          />
        </div>

        <ToggleSetting
          anchorId={getSettingsControlAnchorId("load-remote-message-images")}
          label={localizeUi("settings.controls.loadRemoteMessageImages.label")}
          checked={loadRemoteMessageImages}
          onChange={setLoadRemoteMessageImages}
          help={localizeUi("settings.controls.loadRemoteMessageImages.help")}
        />
      </SettingsSection>

      <SearchAndMariSettingsTopic />
      <SettingsSection
        title={localizeUi("settings.sections.notifications.title")}

        icon={<Bell size="0.875rem" />}
        {...getSettingsSectionAnchorProps("notifications")}
      >
        {/* A div, not a label: a label would open the list on a tap on the help text. */}
        <div
          id={getSettingsControlAnchorId("notification-position")}
          className="mb-3 flex scroll-mt-3 flex-col gap-1.5 text-xs"
        >
          <div className="flex items-center gap-1.5">
            <span>{localizeUi("settings.notifications.position.label")}</span>
            <HelpTooltip text={localizeUi("settings.notifications.position.help")} />
          </div>
          <Select
            value={notificationPosition}
            options={[
              { value: "top", label: localizeUi("settings.notifications.position.top") },
              { value: "bottom", label: localizeUi("settings.notifications.position.bottom") },
            ]}
            onChange={setNotificationPosition}
            label={localizeUi("settings.notifications.position.label")}
            className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 ring-1 ring-[var(--border)]"
          />
        </div>
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("paid-agent-connection-warning")}
          label={localizeUi("connections.defaults.paidWarning")}
          checked={showPaidAgentConnectionWarning}
          onChange={setShowPaidAgentConnectionWarning}
          help={localizeUi("settings.notifications.paidAgentWarning.help")}
        />
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("illustrator-reason-toasts")}
          label={localizeUi("settings.notifications.illustratorReasonToasts.label")}
          checked={showIllustratorReasonToasts}
          onChange={setShowIllustratorReasonToasts}
          help={localizeUi("settings.notifications.illustratorReasonToasts.help")}
        />
        <ConversationSoundSetting />
        <PushNotificationSettings />
      </SettingsSection>

      <SettingsSection
        title={localizeUi("settings.sections.responses.title")}

        icon={<MessageCircle size="0.875rem" />}
        {...getSettingsSectionAnchorProps("responses")}
      >
        <div className="flex flex-col gap-2.5">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("enable-streaming")}
            label={localizeUi("settings.controls.enableStreaming.label")}
            checked={enableStreaming}
            onChange={setEnableStreaming}
            help={localizeUi("settings.controls.enableStreaming.help")}
          />

          <label
            id={getSettingsControlAnchorId("streaming-speed")}
            className={cn(
              "flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1 transition-colors",
              enableStreaming ? "hover:bg-[var(--accent)]/50" : "opacity-40 pointer-events-none",
            )}
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{localize("Streaming speed")}</span>
              <span className="text-xs tabular-nums text-[var(--muted-foreground)]">{streamingSpeed}</span>
              <HelpTooltip text={localizeUi("settings.help.streamingSpeed")} />
            </div>
            <Slider min={1} max={100} step={1} value={streamingSpeed} onChange={setStreamingSpeed} className="w-full" />
            <div className="flex justify-between text-[0.625rem] text-[var(--muted-foreground)]">
              <span>{localize("Slow")}</span>
              <span>{localize("Fast")}</span>
            </div>
          </label>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("trim-incomplete-output")}
            label={localizeUi("settings.controls.trimIncomplete.label")}
            checked={trimIncompleteModelOutput}
            onChange={setTrimIncompleteModelOutput}
            help={localizeUi("settings.controls.trimIncomplete.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("continue-adds-newline")}
            label={localizeUi("settings.controls.continueAddsNewline.label")}
            checked={continueAddsNewline}
            onChange={setContinueAddsNewline}
            help={localizeUi("settings.controls.continueAddsNewline.help")}
          />

          <label
            id={getSettingsControlAnchorId("messages-per-page")}
            className="flex scroll-mt-3 flex-wrap items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-[var(--accent)]/50"
          >
            <span className="text-xs">{localize("Messages per page")}</span>
            <HelpTooltip text={localizeUi("settings.help.messagesPerPage")} />
            <DraftNumberInput
              value={messagesPerPage}
              min={0}
              max={500}
              onCommit={(nextValue) => setMessagesPerPage(Math.max(0, Math.min(500, nextValue)))}
              className="w-16 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs"
            />
          </label>
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("settings.sections.inputEditing.title")}

        icon={<UserCheck size="0.875rem" />}
        {...getSettingsSectionAnchorProps("input-editing")}
      >
        <div className="flex flex-col gap-2.5">
          <div
            id={getSettingsControlAnchorId("send-on-enter")}
            className="flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1 transition-colors hover:bg-[var(--accent)]/50"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{localizeUi("settings.controls.sendOnEnter.label")}</span>
              <HelpTooltip text={localizeUi("settings.controls.sendOnEnter.help")} />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <SettingsButton onClick={() => setEnterToSendRP(!enterToSendRP)} aria-pressed={enterToSendRP}>
                {localizeUi("settings.modes.roleplay")}
              </SettingsButton>
              <SettingsButton onClick={() => setEnterToSendConvo(!enterToSendConvo)} aria-pressed={enterToSendConvo}>
                {localizeUi("settings.modes.conversations")}
              </SettingsButton>
              <SettingsButton onClick={() => setEnterToSendGame(!enterToSendGame)} aria-pressed={enterToSendGame}>
                {localizeUi("settings.modes.game")}
              </SettingsButton>
            </div>
          </div>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("guide-generations")}
            label={localizeUi("settings.controls.guideGenerations.label")}
            checked={guideGenerations}
            onChange={setGuideGenerations}
            help={localizeUi("settings.controls.guideGenerations.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("keep-guidance-after-regenerating")}
            label={localizeUi("settings.controls.keepGuidanceAfterRegenerate.label")}
            checked={keepGuidanceAfterRegenerate}
            onChange={setKeepGuidanceAfterRegenerate}
            help={localizeUi("settings.controls.keepGuidanceAfterRegenerate.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("add-cyoa-choices-to-message")}
            label={localizeUi("settings.controls.addCyoaChoicesToMessage.label")}
            checked={addCyoaChoicesToMessage}
            onChange={setAddCyoaChoicesToMessage}
            help={localizeUi("settings.search.addCyoaChoicesToMessage.description")}
          />

          <QuickRepliesSetting />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("speech-to-text")}
            label={localizeUi("settings.controls.speechToText.label")}
            checked={speechToTextEnabled}
            onChange={setSpeechToTextEnabled}
            help={localizeUi("settings.controls.speechToText.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("intuitive-swipe-navigation")}
            label={localizeUi("settings.controls.intuitiveSwipes.label")}
            checked={intuitiveSwipeNavigation}
            onChange={setIntuitiveSwipeNavigation}
            help={localizeUi("settings.controls.intuitiveSwipes.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("reroll-past-newest-swipe")}
            label={localizeUi("settings.controls.rerollLatest.label")}
            checked={intuitiveSwipeRerollLatest}
            onChange={setIntuitiveSwipeRerollLatest}
            disabled={!intuitiveSwipeNavigation}
            help={localizeUi("settings.controls.rerollLatest.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("up-arrow-edits-last-message")}
            label={localizeUi("settings.controls.upArrowEdit.label")}
            checked={editLastMessageOnArrowUp}
            onChange={setEditLastMessageOnArrowUp}
            help={localizeUi("settings.controls.upArrowEdit.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("double-click-edits-messages")}
            label={localizeUi("settings.controls.doubleClickEdit.label")}
            checked={editMessageOnDoubleClick}
            onChange={setEditMessageOnDoubleClick}
            help={localizeUi("settings.controls.doubleClickEdit.help")}
          />

          <div className="flex flex-col gap-1.5">
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("context-menus")}
              label={localizeUi("settings.controls.contextMenus.label")}
              checked={contextMenusEnabled}
              onChange={setContextMenusEnabled}
              help={localizeUi("settings.controls.contextMenus.help")}
            />
            <div className="flex flex-wrap items-center gap-1 px-1">
              <SettingsButton
                disabled={!contextMenusEnabled}
                onClick={() => setContextMenuSurfaceEnabled("library", !contextMenuSurfaces.library)}
                aria-pressed={contextMenusEnabled && contextMenuSurfaces.library}
              >
                {localizeUi("settings.controls.contextMenus.surface.library")}
              </SettingsButton>
              <SettingsButton
                disabled={!contextMenusEnabled}
                onClick={() => setContextMenuSurfaceEnabled("chat", !contextMenuSurfaces.chat)}
                aria-pressed={contextMenusEnabled && contextMenuSurfaces.chat}
              >
                {localizeUi("settings.controls.contextMenus.surface.chat")}
              </SettingsButton>
              <SettingsButton
                disabled={!contextMenusEnabled}
                onClick={() => setContextMenuSurfaceEnabled("chatBackground", !contextMenuSurfaces.chatBackground)}
                aria-pressed={contextMenusEnabled && contextMenuSurfaces.chatBackground}
              >
                {localizeUi("settings.controls.contextMenus.surface.chatBackground")}
              </SettingsButton>
            </div>
          </div>
        </div>

        <ToggleSetting
          anchorId={getSettingsControlAnchorId("game-middle-mouse-navigation")}
          label={localizeUi("settings.controls.gameMouseNavigation.label")}
          checked={gameMiddleMouseNav}
          onChange={setGameMiddleMouseNav}
          help={localizeUi("settings.controls.gameMouseNavigation.help")}
        />
      </SettingsSection>
    </div>
  );
}

function OverallGenerationSettings() {
  const { t: localizeUi } = useUiTranslation();
  const { data: installedCapabilities = [], isLoading } = useInstalledCapabilityPackages();
  const openRightPanel = useUIStore((state) => state.openRightPanel);
  const openAgentCatalog = useUIStore((state) => state.openAgentCatalog);
  const illustratorInstalled = installedCapabilities.some(
    (capability) => capability.id === "illustrator" && capability.status === "active",
  );
  const openDownloadAgents = useCallback(() => {
    openRightPanel("agents");
    openAgentCatalog("illustrator");
  }, [openAgentCatalog, openRightPanel]);
  const autoSaveToGalleries = useUIStore((s) => s.autoSaveGeneratedImagesToGalleries);
  const setAutoSaveToGalleries = useUIStore((s) => s.setAutoSaveGeneratedImagesToGalleries);
  const queueImageGenerationRequests = useUIStore((s) => s.queueImageGenerationRequests);
  const setQueueImageGenerationRequests = useUIStore((s) => s.setQueueImageGenerationRequests);
  const reviewImagePromptsBeforeSend = useUIStore((s) => s.reviewImagePromptsBeforeSend);
  const setReviewImagePromptsBeforeSend = useUIStore((s) => s.setReviewImagePromptsBeforeSend);
  const saveGeneratedImagesAsWebp = useUIStore((s) => s.saveGeneratedImagesAsWebp);
  const setSaveGeneratedImagesAsWebp = useUIStore((s) => s.setSaveGeneratedImagesAsWebp);
  const generatedImageWebpQuality = useUIStore((s) => s.generatedImageWebpQuality);
  const setGeneratedImageWebpQuality = useUIStore((s) => s.setGeneratedImageWebpQuality);

  return (
    <SettingsSection
      title={localizeUi("settings.sections.overallGenerations.title")}
      icon={<WandSparkles size="0.875rem" />}
      {...getSettingsSectionAnchorProps("overall-generations")}
    >
      <div className="flex flex-col gap-2.5">
        {!isLoading && !illustratorInstalled && (
          <SettingsButton onClick={openDownloadAgents}>
            <Download size="0.75rem" />
            {localizeUi("ui.panels.generationssettings.downloadIllustratorAgent")}
          </SettingsButton>
        )}
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("queue-media-generation")}
          label={localizeUi("settings.controls.queueMedia.label")}
          checked={queueImageGenerationRequests}
          onChange={setQueueImageGenerationRequests}
          help={localizeUi("settings.controls.queueMedia.help")}
        />
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("image-prompt-review")}
          label={localizeUi("settings.controls.reviewMediaPrompts.label")}
          checked={reviewImagePromptsBeforeSend}
          onChange={setReviewImagePromptsBeforeSend}
          help={localizeUi("settings.controls.reviewMediaPrompts.help")}
        />
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("auto-save-generated-images")}
          label={localizeUi("settings.controls.autoSaveGeneratedImagesToGalleries.label")}
          help={localizeUi("settings.controls.autoSaveGeneratedImagesToGalleries.help")}
          checked={autoSaveToGalleries}
          onChange={setAutoSaveToGalleries}
        />
        {hasSetting("generated-image-webp") && (
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("generated-image-webp")}
            label={localizeUi("settings.controls.generatedImageWebp.label")}
            checked={saveGeneratedImagesAsWebp}
            onChange={setSaveGeneratedImagesAsWebp}
            help={localizeUi("settings.controls.generatedImageWebp.help")}
          />
        )}
        {hasSetting("generated-image-webp-quality") && saveGeneratedImagesAsWebp && (
          <label
            id={getSettingsControlAnchorId("generated-image-webp-quality")}
            className="flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{localizeUi("settings.controls.generatedImageWebpQuality.label")}</span>
              <span className="text-xs tabular-nums text-[var(--muted-foreground)]">{generatedImageWebpQuality}</span>
              <HelpTooltip text={localizeUi("settings.controls.generatedImageWebpQuality.help")} />
            </div>
            <Slider
              min={1}
              max={100}
              step={1}
              aria-label={localizeUi("settings.controls.generatedImageWebpQuality.label")}
              value={generatedImageWebpQuality}
              onChange={setGeneratedImageWebpQuality}
              className="w-full"
            />
          </label>
        )}
      </div>
    </SettingsSection>
  );
}

function StyleProfilesSettings() {
  const { t: localizeUi } = useUiTranslation();
  const imageStyleProfiles = useUIStore((s) => s.imageStyleProfiles);
  const setImageStyleProfiles = useUIStore((s) => s.setImageStyleProfiles);

  return (
    <SettingsSection
      title={localizeUi("settings.sections.styleProfiles.title")}
      icon={<Palette size="0.875rem" />}
      {...getSettingsSectionAnchorProps("style-profiles")}
    >
      <SearchableSettingTarget controlId="image-style-profiles">
        <ImageStyleProfilesEditor value={imageStyleProfiles} onChange={setImageStyleProfiles} />
      </SearchableSettingTarget>
    </SettingsSection>
  );
}

function ImageCanvasSettings() {
  const { t: localizeUi } = useUiTranslation();
  const imageBackgroundWidth = useUIStore((s) => s.imageBackgroundWidth);
  const imageBackgroundHeight = useUIStore((s) => s.imageBackgroundHeight);
  const setImageBackgroundDimensions = useUIStore((s) => s.setImageBackgroundDimensions);
  const imageIllustrationWidth = useUIStore((s) => s.imageIllustrationWidth);
  const imageIllustrationHeight = useUIStore((s) => s.imageIllustrationHeight);
  const setImageIllustrationDimensions = useUIStore((s) => s.setImageIllustrationDimensions);
  const imageGameWidth = useUIStore((s) => s.imageGameWidth);
  const imageGameHeight = useUIStore((s) => s.imageGameHeight);
  const setImageGameDimensions = useUIStore((s) => s.setImageGameDimensions);
  const imagePortraitWidth = useUIStore((s) => s.imagePortraitWidth);
  const imagePortraitHeight = useUIStore((s) => s.imagePortraitHeight);
  const setImagePortraitDimensions = useUIStore((s) => s.setImagePortraitDimensions);
  const imageCharacterSheetWidth = useUIStore((s) => s.imageCharacterSheetWidth);
  const imageCharacterSheetHeight = useUIStore((s) => s.imageCharacterSheetHeight);
  const setImageCharacterSheetDimensions = useUIStore((s) => s.setImageCharacterSheetDimensions);
  const imageSelfieWidth = useUIStore((s) => s.imageSelfieWidth);
  const imageSelfieHeight = useUIStore((s) => s.imageSelfieHeight);
  const setImageSelfieDimensions = useUIStore((s) => s.setImageSelfieDimensions);

  return (
    <SettingsSection
      title={localizeUi("settings.sections.imageCanvases.title")}
      icon={<Image size="0.875rem" />}
      {...getSettingsSectionAnchorProps("image-canvases")}
    >
      <div className="flex flex-col gap-2.5">
        <ImageDimensionRow
          controlId="image-background-size"
          label={localizeUi("settings.controls.backgroundGeneration.label")}
          help={localizeUi("settings.controls.backgroundGeneration.help")}
          width={imageBackgroundWidth}
          height={imageBackgroundHeight}
          onCommit={setImageBackgroundDimensions}
        />
        <ImageDimensionRow
          controlId="image-illustration-size"
          label={localizeUi("settings.controls.illustrations.label")}
          help={localizeUi("settings.controls.illustrations.help")}
          width={imageIllustrationWidth}
          height={imageIllustrationHeight}
          onCommit={setImageIllustrationDimensions}
        />
        <ImageDimensionRow
          controlId="image-game-size"
          label={localizeUi("settings.controls.gameGeneration.label")}
          help={localizeUi("settings.controls.gameGeneration.help")}
          width={imageGameWidth}
          height={imageGameHeight}
          onCommit={setImageGameDimensions}
        />
        <ImageDimensionRow
          controlId="image-portrait-size"
          label={localizeUi("settings.controls.portraits.label")}
          help={localizeUi("settings.controls.portraits.help")}
          width={imagePortraitWidth}
          height={imagePortraitHeight}
          onCommit={setImagePortraitDimensions}
        />
        <ImageDimensionRow
          controlId="image-character-sheet-size"
          label={localizeUi("settings.controls.characterSheets.label")}
          help={localizeUi("settings.controls.characterSheets.help")}
          width={imageCharacterSheetWidth}
          height={imageCharacterSheetHeight}
          onCommit={setImageCharacterSheetDimensions}
        />
        <ImageDimensionRow
          controlId="image-selfie-size"
          label={localizeUi("settings.controls.selfies.label")}
          help={localizeUi("settings.controls.selfies.help")}
          width={imageSelfieWidth}
          height={imageSelfieHeight}
          onCommit={setImageSelfieDimensions}
        />
      </div>
    </SettingsSection>
  );
}

const VIDEO_GENERATION_SETTINGS_QUERY_KEY = ["app-settings", VIDEO_GENERATION_SETTINGS_KEY] as const;

function serializeVideoGenerationSettings(settings: VideoGenerationUserSettings): string {
  return JSON.stringify(normalizeVideoGenerationUserSettings(settings));
}

function VideoGenerationSettings() {
  const { t: localizeUi } = useUiTranslation();
  const qc = useQueryClient();
  const videoSettingsQuery = useQuery<AppSettingsResponse>({
    queryKey: VIDEO_GENERATION_SETTINGS_QUERY_KEY,
    queryFn: () => api.get(`/app-settings/${VIDEO_GENERATION_SETTINGS_KEY}`),
    staleTime: 60_000,
  });
  const savedSettings = useMemo(
    () => normalizeVideoGenerationUserSettings(videoSettingsQuery.data?.value ?? null),
    [videoSettingsQuery.data?.value],
  );
  const [draft, setDraft] = useState<VideoGenerationUserSettings>(savedSettings);

  useEffect(() => {
    setDraft(savedSettings);
  }, [savedSettings]);

  const saveVideoSettings = useMutation<AppSettingsResponse, Error, VideoGenerationUserSettings>({
    mutationFn: (next) =>
      api.put<AppSettingsResponse>(`/app-settings/${VIDEO_GENERATION_SETTINGS_KEY}`, {
        value: serializeVideoGenerationSettings(next),
      }),
    onSuccess: (data) => {
      qc.setQueryData(VIDEO_GENERATION_SETTINGS_QUERY_KEY, data);
    },
    onError: (err) => {
      setDraft(savedSettings);
      toast.error(err.message || localizeUi("ui.panels.videogenerationsettings.failedToSaveVideoGenerationSettings"));
    },
  });

  const commitSettings = useCallback(
    (next: VideoGenerationUserSettings) => {
      const normalized = normalizeVideoGenerationUserSettings(next);
      setDraft(normalized);
      saveVideoSettings.mutate(normalized);
    },
    [saveVideoSettings],
  );

  const handleSceneDurationChange = (duration: number) => {
    commitSettings({ ...draft, sceneVideoDurationSeconds: duration });
  };

  const handleCallClipDurationChange = (kind: ConversationCallCharacterVideoClipKind, duration: number) => {
    commitSettings({
      ...draft,
      callClipDurations: {
        ...draft.callClipDurations,
        [kind]: duration,
      },
    });
  };

  const handleCustomClipDurationChange = (duration: number) => {
    commitSettings({ ...draft, callCustomClipDurationSeconds: duration });
  };

  const handleAnimatedExpressionDurationChange = (duration: number) => {
    commitSettings({ ...draft, animatedExpressionClipDurationSeconds: duration });
  };

  const handleVideosPerReplyChange = (count: number) => {
    commitSettings({ ...draft, maxCharacterVideosPerReply: count });
  };

  return (
    <SettingsSection
      title={localizeUi("settings.sections.videoGeneration.title")}

      icon={<Film size="0.875rem" />}
      {...getSettingsSectionAnchorProps("video-generation")}
    >
      {videoSettingsQuery.isLoading ? (
        <div
          aria-busy="true"
          className="flex items-center gap-2 rounded-lg bg-[var(--background)]/55 px-3 py-2 text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)]"
        >
          <Spinner size="sm" />
          {localizeUi("ui.panels.videogenerationsettings.loadingVideoSettings")}
        </div>
      ) : videoSettingsQuery.isError ? (
        <div className="flex items-center gap-1.5 rounded-lg bg-[var(--destructive)]/10 px-2.5 py-2 text-xs text-[var(--destructive)] ring-1 ring-[var(--destructive)]/20">
          <AlertTriangle size="0.8125rem" className="shrink-0" />
          {localizeUi("ui.panels.videogenerationsettings.couldNotLoadVideoSettings")}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div
            id={getSettingsControlAnchorId("video-scene-duration")}
            className="grid scroll-mt-3 gap-2 rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.panels.videogenerationsettings.sceneVideoFallbackLength")}
                <HelpTooltip
                  text={localizeUi("ui.panels.videogenerationsettings.usedByGameAndGallerySceneVideosWhenThe")}
                />
              </div>
              <div className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.videogenerationsettings.durationRange", {
                  min: VIDEO_SCENE_DURATION_MIN,
                  max: VIDEO_SCENE_DURATION_MAX,
                  count: VIDEO_SCENE_DURATION_MAX,
                })}
              </div>
            </div>
            <div className="grid grid-cols-[minmax(0,4rem)_auto] items-center gap-1.5 sm:w-28">
              <DraftNumberInput
                value={draft.sceneVideoDurationSeconds}
                min={VIDEO_SCENE_DURATION_MIN}
                max={VIDEO_SCENE_DURATION_MAX}
                onCommit={handleSceneDurationChange}
                className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs"
                ariaLabel={localizeUi("ui.panels.videogenerationsettings.sceneVideoLengthLabel")}
              />
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("settings.units.secondsAfterField")}
              </span>
            </div>
          </div>

          {hasSetting("video-call-clips") && (
            <div
              id={getSettingsControlAnchorId("video-call-clips")}
              className="rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)]"
            >
              <div className="mb-2 flex items-center gap-1 text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.panels.videogenerationsettings.conversationCallClips")}
                <HelpTooltip
                  text={localizeUi(
                    "ui.panels.videogenerationsettings.lengthsForGeneratedCharacterVideoCallPresenceClipsIdle",
                  )}
                />
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2">
                {CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS.map((kind) => (
                  <label
                    key={kind}
                    className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md bg-[var(--secondary)]/60 px-2.5 py-2 ring-1 ring-[var(--border)]/80"
                  >
                    <span className="truncate text-xs text-[var(--foreground)]">
                      {localizeUi(CONVERSATION_CALL_VIDEO_CLIP_LABELS[kind])}
                    </span>
                    <span className="grid w-[3.75rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
                      <DraftNumberInput
                        value={draft.callClipDurations[kind]}
                        min={VIDEO_CALL_CLIP_DURATION_MIN}
                        max={VIDEO_CALL_CLIP_DURATION_MAX}
                        onCommit={(duration) => handleCallClipDurationChange(kind, duration)}
                        className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-1.5 py-1 text-xs"
                        ariaLabel={localizeUi("ui.panels.videogenerationsettings.clipLengthInSeconds", {
                          clip: localizeUi(CONVERSATION_CALL_VIDEO_CLIP_LABELS[kind]),
                        })}
                      />
                      <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("settings.units.secondsAfterField")}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <label className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md bg-[var(--secondary)]/60 px-2.5 py-2 ring-1 ring-[var(--border)]/80">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-xs text-[var(--foreground)]">
                    {localizeUi("ui.panels.videogenerationsettings.customRequest")}
                  </span>
                  <span className="text-[0.55rem] leading-snug text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.videogenerationsettings.usedForOneOffClipsCharactersGenerateFromExplicit")}
                  </span>
                </span>
                <span className="grid w-[3.75rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
                  <DraftNumberInput
                    value={draft.callCustomClipDurationSeconds}
                    min={VIDEO_CALL_CLIP_DURATION_MIN}
                    max={VIDEO_CALL_CLIP_DURATION_MAX}
                    onCommit={handleCustomClipDurationChange}
                    className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-1.5 py-1 text-xs"
                    ariaLabel={localizeUi("ui.panels.videogenerationsettings.customClipLengthInSeconds")}
                  />
                  <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("settings.units.secondsAfterField")}
                  </span>
                </span>
              </label>
              <div className="mt-2 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.videogenerationsettings.durationRange", {
                  min: VIDEO_CALL_CLIP_DURATION_MIN,
                  max: VIDEO_CALL_CLIP_DURATION_MAX,
                  count: VIDEO_CALL_CLIP_DURATION_MAX,
                })}
                {saveVideoSettings.isPending && <> · {localizeUi("chat.settings.inlineEditor.saving")}</>}
              </div>
            </div>
          )}

          {hasSetting("video-animated-expression-duration") && (
            <div
              id={getSettingsControlAnchorId("video-animated-expression-duration")}
              className="grid scroll-mt-3 gap-2 rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 text-xs font-medium text-[var(--foreground)]">
                  {localizeUi("ui.panels.videogenerationsettings.animatedExpressionLength")}
                  <HelpTooltip
                    text={localizeUi(
                      "ui.panels.videogenerationsettings.usedByExpressionEngineAnimatedPortraitGenerationBeforeThe",
                    )}
                  />
                </div>
                <div className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.videogenerationsettings.durationRange", {
                    min: VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MIN,
                    max: VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX,
                    count: VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX,
                  })}
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,4rem)_auto] items-center gap-1.5 sm:w-28">
                <DraftNumberInput
                  value={draft.animatedExpressionClipDurationSeconds}
                  min={VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MIN}
                  max={VIDEO_ANIMATED_EXPRESSION_CLIP_DURATION_MAX}
                  onCommit={handleAnimatedExpressionDurationChange}
                  className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs"
                  ariaLabel={localizeUi("ui.panels.videogenerationsettings.animatedExpressionLengthInSeconds")}
                />
                <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("settings.units.secondsAfterField")}
                </span>
              </div>
            </div>
          )}

          <div
            id={getSettingsControlAnchorId("video-per-reply")}
            className="grid scroll-mt-3 gap-2 rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.panels.videogenerationsettings.videosPerReply")}
                <HelpTooltip text={localizeUi("ui.panels.videogenerationsettings.videosPerReplyHelp")} />
              </div>
              <div className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.videogenerationsettings.videosPerReplyRange", {
                  min: VIDEO_PER_REPLY_MIN,
                  max: VIDEO_PER_REPLY_MAX,
                })}
              </div>
            </div>
            <div className="sm:w-28">
              <DraftNumberInput
                value={draft.maxCharacterVideosPerReply}
                min={VIDEO_PER_REPLY_MIN}
                max={VIDEO_PER_REPLY_MAX}
                onCommit={handleVideosPerReplyChange}
                className="w-16 min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs"
                ariaLabel={localizeUi("ui.panels.videogenerationsettings.videosPerReply")}
              />
            </div>
          </div>
        </div>
      )}
    </SettingsSection>
  );
}

function GameAssetsSettings() {
  const { t: localizeUi } = useUiTranslation();
  const rescanGameAssets = useRescanGameAssets();
  const openGameAssetsFolder = useOpenGameAssetsFolder();
  const openGameAssetsBrowser = useUIStore((s) => s.openGameAssetsBrowser);
  const meaningMatch = useAssetMeaningMatch();
  const ownSearchRuns = useSmallModelsRun();
  const embeddingDefault = useDefaultEmbeddingConnection();
  const folderId = React.useId();
  const formatsId = React.useId();
  const [assetCategory, setAssetCategory] = useState<GameAssetCategoryId>("backgrounds");
  const [assetSubcategory, setAssetSubcategory] = useState<string>(
    GAME_ASSET_CATEGORY_BY_ID.get("backgrounds")?.defaultFolder ?? "custom",
  );
  const [assetFiles, setAssetFiles] = useState<File[]>([]);
  const [assetUploading, setAssetUploading] = useState(false);
  const assetCategoryMeta = GAME_ASSET_CATEGORY_BY_ID.get(assetCategory) ?? GAME_ASSET_CATEGORIES[0];

  const handleAssetCategoryChange = (nextCategory: GameAssetCategoryId) => {
    setAssetCategory(nextCategory);
    setAssetSubcategory(GAME_ASSET_CATEGORY_BY_ID.get(nextCategory)?.defaultFolder ?? "custom");
    setAssetFiles([]);
  };

  const handleOpenGameAssetFolder = (subfolder: string) => {
    openGameAssetsFolder.mutate(subfolder, {
      onError: (error) => {
        if (error instanceof HostDeviceFileManagerError) return;
        toast.error(
          getPrivilegedActionErrorMessage(
            error,
            localizeUi("ui.panels.gameassetssettings.failedToOpenGameAssetsFolder"),
          ),
        );
      },
    });
  };

  const handleGameAssetUpload = async () => {
    if (assetUploading) return;
    if (assetFiles.length === 0) {
      toast.error(localizeUi("ui.panels.gameassetssettings.chooseAtLeastOneAssetFileFirst"));
      return;
    }
    const folder = assetSubcategory.trim().replace(/^\/+|\/+$/g, "") || assetCategoryMeta.defaultFolder;
    if (folder.includes("..") || folder.includes("\\") || folder.startsWith("/")) {
      toast.error(localizeUi("ui.panels.gameassetssettings.folderNamesCannotContainPathTraversal"));
      return;
    }

    const tooLarge = assetFiles.find((file) => file.size > 50 * 1024 * 1024);
    if (tooLarge) {
      toast.error(
        localizeUi("ui.panels.gameassetssettings.value1IsTooLargeGameAssetsAreLimitedTo", { value1: tooLarge.name }),
      );
      return;
    }

    setAssetUploading(true);
    try {
      const uploads = await Promise.allSettled(
        assetFiles.map((file) => {
          const form = new FormData();
          form.append("category", assetCategory);
          form.append("subcategory", folder);
          form.append("file", file, file.name);
          return api.upload<{ tag: string; path: string; manifestCount: number }>("/game-assets/upload", form);
        }),
      );
      const succeeded = uploads.filter((result) => result.status === "fulfilled").length;
      const failed = uploads.length - succeeded;
      await rescanGameAssets.mutateAsync();
      if (succeeded > 0) {
        toast.success(localizeUi("ui.panels.gameassetssettings.uploadedGameAssets", { count: succeeded }));
      }
      if (failed > 0) {
        const reason = uploads.find((result) => result.status === "rejected");
        toastError(
          reason?.status === "rejected" ? reason.reason : null,
          localizeUi("ui.panels.gameassetssettings.assetUploadsFailed", { count: failed }),
        );
      }
      setAssetFiles([]);
    } finally {
      setAssetUploading(false);
    }
  };

  return (
    <SettingsSection
      title={localizeUi("settings.sections.gameAssets.title")}

      icon={<FolderOpen size="0.875rem" />}
      {...getSettingsSectionAnchorProps("game-assets")}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <SettingsPrimaryButton
            onClick={openGameAssetsBrowser}
            className="w-full"
            title={localizeUi("settings.actions.openAssetBrowser")}
          >
            <Image size="0.8125rem" />
            {localizeUi("ui.panels.gameassetssettings.assetBrowser")}
          </SettingsPrimaryButton>
          <SettingsButton
            onClick={() => {
              rescanGameAssets
                .mutateAsync()
                .then(() => toast.success(localizeUi("ui.panels.gameassetssettings.gameAssetsRescanned")))
                .catch(() => toast.error(localizeUi("ui.panels.gameassetssettings.failedToRescanGameAssets")));
            }}
            className="w-full"
          >
            <RefreshCw size="0.75rem" />
            {localizeUi("ui.panels.gameassetssettings.rescan")}
          </SettingsButton>
        </div>

        <SettingsSwitch
          anchorId={getSettingsControlAnchorId("game-assets-meaning-match")}
          label={localizeUi("settings.gameAssets.meaningMatch.label")}
          help={localizeUi("settings.gameAssets.meaningMatch.description")}
          checked={meaningMatch.enabled}
          disabled={!meaningMatch.loaded || meaningMatch.save.isPending}
          onChange={(enabled) =>
            meaningMatch.save.mutate(enabled, {
              onError: () => toast.error(localizeUi("settings.gameAssets.meaningMatch.saveFailed")),
            })
          }
          labelPosition="start"
          className="justify-between gap-3 p-1.5"
          labelClassName="text-xs"
        />
        {!ownSearchRuns && embeddingDefault.data?.connectionId === null && <LocalModelUnavailable use="gameAssets" />}

        <div className="flex flex-wrap items-center gap-2">
          {GAME_ASSET_CATEGORIES.map((folder) => (
            <SettingsButton key={folder.id} onClick={() => handleOpenGameAssetFolder(folder.id)} className="capitalize">
              <FolderOpen size="0.75rem" />
              {folder.id}
            </SettingsButton>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.gameassetssettings.type")}
            </span>
            <Select
              value={assetCategory}
              options={GAME_ASSET_CATEGORIES.map((category) => ({
                value: category.id,
                label: localizeUi(category.label),
              }))}
              onChange={handleAssetCategoryChange}
              label={localizeUi("ui.panels.gameassetssettings.type")}
              aria-describedby={formatsId}
              className="w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
            />
            <p id={formatsId} className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi(assetCategoryMeta.formatsKey)}
            </p>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor={folderId} className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.gameassetssettings.folder")}
            </label>
            <input
              id={folderId}
              aria-describedby={assetCategory === "music" ? folderId + "-hint" : undefined}
              value={assetSubcategory}
              onChange={(e) => setAssetSubcategory(e.target.value)}
              placeholder={assetCategoryMeta.defaultFolder}
              className="w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
            />
            {assetCategory === "music" && (
              <p id={folderId + "-hint"} className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("settings.gameAssets.musicFolderExample", { example: assetCategoryMeta.defaultFolder })}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SettingsButton
            onClick={() =>
              pickFiles({
                accept: assetCategoryMeta.accept,
                multiple: true,
                onSelect: (files) => setAssetFiles(Array.from(files)),
              })
            }
          >
            <Upload size="0.75rem" />
            {localizeUi("ui.panels.gameassetssettings.chooseFiles")}
          </SettingsButton>
          <SettingsButton onClick={handleGameAssetUpload} disabled={assetUploading || assetFiles.length === 0}>
            {assetUploading ? <Spinner size="sm" /> : <Upload size="0.75rem" />}
            {localizeUi("ui.panels.gameassetssettings.uploadToServer")}
          </SettingsButton>
          {assetFiles.length > 0 && (
            <span className="truncate text-[0.625rem] text-[var(--muted-foreground)]">
              {assetFiles.length === 1
                ? assetFiles[0]?.name
                : localizeUi("ui.gameAssets.gameassetsbrowserview.selectedFiles", { count: assetFiles.length })}
            </span>
          )}
        </div>
      </div>
    </SettingsSection>
  );
}

function ChatWidgetStylePreview({
  preset,
  font,
  shape,
  colors,
}: {
  preset: ChatWidgetPreset;
  font: string;
  shape: ChatWidgetShape;
  colors?: ChatWidgetColors;
}) {
  const { t } = useUiTranslation();
  const colorStyle = getChatWidgetColorStyle(colors);
  const presetIconClassName =
    preset !== "default" || colorStyle["--mari-widget-custom-border"] ? "mari-rgb-static-icon" : undefined;
  return (
    <span
      aria-hidden="true"
      data-chat-widget-preview
      data-chat-widget-colors={getChatWidgetColorRoles(colorStyle) || undefined}
      data-chat-widget-preset={preset}
      data-chat-widget-font={font}
      data-chat-widget-shape={shape}
      className="mari-widget-style-preview pointer-events-none block min-w-0 w-full"
      style={
        {
          "--mari-widget-font-override": getChatWidgetFontFamily(font) ?? "initial",
          ...colorStyle,
        } as React.CSSProperties
      }
    >
      <span className="mari-window mari-widget-style-preview__window relative flex min-w-0 flex-col">
        <span className="mari-window__header flex min-w-0 items-center justify-between gap-1">
          <span className="mari-window__title min-w-0 truncate">{t("chat.help.targets.settings.title")}</span>
          <X
            size="0.625rem"
            className={cn(
              "shrink-0",
              presetIconClassName,
              presetIconClassName &&
                "text-[var(--mari-window-control-color,var(--mari-widget-custom-border-solid,var(--mari-widget-accent,var(--marinara-chat-chrome-panel-muted))))]",
            )}
          />
        </span>
        <span className="mari-window__body block p-1.5">
          <span className="mari-drawer block">
            <span className="mari-drawer__header flex min-w-0 items-center gap-1">
              <FileText size="0.625rem" className={cn("mari-drawer__icon shrink-0", presetIconClassName)} />
              <span className="mari-drawer__title min-w-0 flex-1 truncate">{t("settings.common.section")}</span>
              <ChevronDown size="0.625rem" className={cn("mari-drawer__arrow shrink-0", presetIconClassName)} />
            </span>
          </span>
        </span>
      </span>
      <span className="flex justify-center pt-3">
        <span className="mari-window-bubble relative">
          <span className="mari-window-bubble__paint pointer-events-none" aria-hidden="true" />
          <span className="mari-window-bubble__icon">
            <SlidersHorizontal size="0.875rem" className={presetIconClassName} />
          </span>
        </span>
      </span>
    </span>
  );
}

function AppearanceSettings() {
  const { t: localizeUi, i18n: localization } = useUiTranslation();
  const localize = useLocalizedUiText();
  const compactAppHeader = useUIStore((s) => s.compactAppHeader);
  const setCompactAppHeader = useUIStore((s) => s.setCompactAppHeader);
  const fullWidthTopBar = useUIStore((s) => s.fullWidthTopBar);
  const setFullWidthTopBar = useUIStore((s) => s.setFullWidthTopBar);
  const chatSettingsInTopBar = useUIStore((s) => s.chatSettingsInTopBar);
  const setChatSettingsInTopBar = useUIStore((s) => s.setChatSettingsInTopBar);
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const sharedSidebarWidth = useUIStore(selectSharedSidebarWidth);
  const setSidebarWidth = useUIStore((state) => state.setSidebarWidth);
  const setRightPanelWidth = useUIStore((state) => state.setRightPanelWidth);
  const sidebarSide = useUIStore((state) => state.sidebarSide);
  const setSidebarSide = useUIStore((state) => state.setSidebarSide);
  const appAccentColor = useUIStore((s) => s.appAccentColor);
  const setAppAccentColor = useUIStore((s) => s.setAppAccentColor);
  const appAccentPulseMode = useUIStore((s) => s.appAccentPulseMode);
  const setAppAccentPulseMode = useUIStore((s) => s.setAppAccentPulseMode);
  const appAccentRgbMode = useUIStore((s) => s.appAccentRgbMode);
  const tintMenus = useUIStore((s) => s.tintMenus);
  const setTintMenus = useUIStore((s) => s.setTintMenus);
  const setAppAccentRgbMode = useUIStore((s) => s.setAppAccentRgbMode);
  const customCursorEnabled = useUIStore((s) => s.customCursorEnabled);
  const setCustomCursorEnabled = useUIStore((s) => s.setCustomCursorEnabled);
  const reduceAmbientEffects = useUIStore((s) => s.reduceAmbientEffects);
  const reduceAmbientEffectsSetBy = useUIStore((s) => s.reduceAmbientEffectsSetBy);
  const setReduceAmbientEffects = useUIStore((s) => s.setReduceAmbientEffects);
  const diceRollsAsText = useUIStore((s) => s.diceRollsAsText);
  const setDiceRollsAsText = useUIStore((s) => s.setDiceRollsAsText);
  const defaultAppAccentColor = getDefaultAppAccentColor();
  const displayedAppAccentColor =
    appAccentColor.trim().toLowerCase() === defaultAppAccentColor.toLowerCase() ? "" : appAccentColor;
  const visualTheme = useUIStore((s) => s.visualTheme);
  const setVisualTheme = useUIStore((s) => s.setVisualTheme);
  const chatWidgetPreset = useUIStore((s) => s.chatWidgetPreset);
  const setChatWidgetPreset = useUIStore((s) => s.setChatWidgetPreset);
  const chatWidgetFont = useUIStore((s) => s.chatWidgetFont);
  const setChatWidgetFont = useUIStore((s) => s.setChatWidgetFont);
  const chatWidgetShape = useUIStore((s) => s.chatWidgetShape);
  const chatWidgetButtonSize = useUIStore((s) => s.chatWidgetButtonSize);
  const setChatWidgetButtonSize = useUIStore((s) => s.setChatWidgetButtonSize);
  const setChatWidgetShape = useUIStore((s) => s.setChatWidgetShape);
  const chatWidgetBorderColor = useUIStore((s) => s.chatWidgetBorderColor);
  const setChatWidgetBorderColor = useUIStore((s) => s.setChatWidgetBorderColor);
  const chatWidgetBackgroundColor = useUIStore((s) => s.chatWidgetBackgroundColor);
  const setChatWidgetBackgroundColor = useUIStore((s) => s.setChatWidgetBackgroundColor);
  const chatWidgetTextColor = useUIStore((s) => s.chatWidgetTextColor);
  const setChatWidgetTextColor = useUIStore((s) => s.setChatWidgetTextColor);
  const chatWidgetApplyFont = useUIStore((s) => s.chatWidgetApplyFont);
  const setChatWidgetApplyFont = useUIStore((s) => s.setChatWidgetApplyFont);
  const chatWidgetApplyShape = useUIStore((s) => s.chatWidgetApplyShape);
  const setChatWidgetApplyShape = useUIStore((s) => s.setChatWidgetApplyShape);
  const chatWidgetApplyColors = useUIStore((s) => s.chatWidgetApplyColors);
  const setChatWidgetApplyColors = useUIStore((s) => s.setChatWidgetApplyColors);
  const chatBackground = useUIStore((s) => s.chatBackground);
  const setChatBackgroundRaw = useUIStore((s) => s.setChatBackground);
  const defaultRoleplayBackground = useUIStore((s) => s.defaultRoleplayBackground);
  const setDefaultRoleplayBackground = useUIStore((s) => s.setDefaultRoleplayBackground);
  const chatBackgroundBlur = useUIStore((s) => s.chatBackgroundBlur);
  const setChatBackgroundBlur = useUIStore((s) => s.setChatBackgroundBlur);
  const conversationBackgroundImageOpacity = useUIStore((s) => s.conversationBackgroundImageOpacity);
  const setConversationBackgroundImageOpacity = useUIStore((s) => s.setConversationBackgroundImageOpacity);
  const resetAppearanceSettings = useUIStore((s) => s.resetAppearanceSettings);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const { data: appearanceChat } = useChat(activeChatId);
  const updateMeta = useUpdateChatMetadata();
  const setActiveSyncedTheme = useSetActiveTheme();
  const handleOpenFontsFolder = async () => {
    if (!isHostDeviceBrowser()) {
      toast.info(hostDeviceFileManagerMessage());
      return;
    }
    try {
      await api.post("/fonts/open-folder");
    } catch (error) {
      toast.error(
        getPrivilegedActionErrorMessage(error, localizeUi("ui.panels.appearancesettings.couldNotOpenFontsFolder")),
      );
    }
  };
  const handleAppAccentColorChange = useCallback(
    (color: string) => {
      const normalized = color.trim();
      const normalizedAccent = normalized.toLowerCase() === defaultAppAccentColor.toLowerCase() ? "" : normalized;

      setAppAccentColor(normalizedAccent);
    },
    [defaultAppAccentColor, setAppAccentColor],
  );
  const handleAppAccentRgbModeChange = useCallback(
    (enabled: boolean) => {
      if (enabled && appAccentPulseMode) {
        setAppAccentPulseMode(false);
      }
      setAppAccentRgbMode(enabled);
    },
    [appAccentPulseMode, setAppAccentPulseMode, setAppAccentRgbMode],
  );
  const handleAppAccentPulseModeChange = useCallback(
    (enabled: boolean) => {
      if (enabled && appAccentRgbMode) {
        setAppAccentRgbMode(false);
      }
      setAppAccentPulseMode(enabled);
    },
    [appAccentRgbMode, setAppAccentPulseMode, setAppAccentRgbMode],
  );
  const setChatBackground = useCallback(
    (url: string | null) => {
      setChatBackgroundRaw(url);
      if (!activeChatId) return;
      // A pick by hand: the agent's "why" line no longer applies.
      updateMeta.mutate({
        id: activeChatId,
        background: chatBackgroundUrlToMetadata(url),
        [BACKGROUND_CHOICE_NOTE_KEY]: null,
      });
    },
    [setChatBackgroundRaw, activeChatId, updateMeta],
  );
  const fontFamily = useUIStore((s) => s.fontFamily);
  const setFontFamily = useUIStore((s) => s.setFontFamily);
  const convoGradient = useUIStore((s) => s.convoGradient);
  const setConvoGradientField = useUIStore((s) => s.setConvoGradientField);
  const [activeGradientScheme, setActiveGradientScheme] = useState<"dark" | "light">(theme);
  const currentGradient = convoGradient[activeGradientScheme];
  const pendingGradientChangeRef = useRef<{
    scheme: "dark" | "light";
    field: "from" | "to";
    value: string;
  } | null>(null);
  const pendingGradientFrameRef = useRef<number | null>(null);
  const flushPendingGradientChange = useCallback(() => {
    if (pendingGradientFrameRef.current !== null) {
      window.cancelAnimationFrame(pendingGradientFrameRef.current);
      pendingGradientFrameRef.current = null;
    }

    const pending = pendingGradientChangeRef.current;
    pendingGradientChangeRef.current = null;
    if (pending) {
      setConvoGradientField(pending.scheme, pending.field, pending.value);
    }
  }, [setConvoGradientField]);
  const cancelPendingGradientChange = useCallback(() => {
    if (pendingGradientFrameRef.current !== null) {
      window.cancelAnimationFrame(pendingGradientFrameRef.current);
      pendingGradientFrameRef.current = null;
    }
    pendingGradientChangeRef.current = null;
  }, []);
  useEffect(
    () => () => {
      flushPendingGradientChange();
    },
    [flushPendingGradientChange],
  );
  const commitConvoGradientField = useCallback(
    (scheme: "dark" | "light", field: "from" | "to", value: string, defer = false) => {
      if (!defer) {
        cancelPendingGradientChange();
        setConvoGradientField(scheme, field, value);
        return;
      }

      pendingGradientChangeRef.current = { scheme, field, value };
      if (pendingGradientFrameRef.current !== null) return;
      pendingGradientFrameRef.current = window.requestAnimationFrame(() => {
        pendingGradientFrameRef.current = null;
        const pending = pendingGradientChangeRef.current;
        pendingGradientChangeRef.current = null;
        if (pending) {
          setConvoGradientField(pending.scheme, pending.field, pending.value);
        }
      });
    },
    [cancelPendingGradientChange, setConvoGradientField],
  );
  const handleGradientColorInput = useCallback(
    (field: "from" | "to", value: string) => {
      commitConvoGradientField(activeGradientScheme, field, value, true);
    },
    [activeGradientScheme, commitConvoGradientField],
  );
  const handleResetAppearance = useCallback(() => {
    resetAppearanceSettings();
    setActiveGradientScheme("dark");
    document.getElementById("marinara-css-editor-preview")?.remove();
    if (activeChatId) {
      updateMeta.mutate({
        id: activeChatId,
        background: chatBackgroundUrlToMetadata(null),
        [BACKGROUND_CHOICE_NOTE_KEY]: null,
      });
    }
    void setActiveSyncedTheme
      .mutateAsync(null)
      .then(() => {
        toast.success(localizeUi("ui.panels.appearancesettings.appearanceResetToMarinaraDefaults"));
      })
      .catch((err) => {
        console.error("[AppearanceSettings] Failed to clear active synced theme:", err);
        toast.warning(localizeUi("ui.panels.appearancesettings.appearanceResetLocallyButTheActiveSyncedThemeCould"));
      });
  }, [activeChatId, resetAppearanceSettings, setActiveSyncedTheme, updateMeta, localizeUi]);
  const fontSize = useUIStore((s) => s.fontSize);
  const setFontSize = useUIStore((s) => s.setFontSize);
  const chatFontSize = useUIStore((s) => s.chatFontSize);
  const chatPictureSize = useUIStore((s) => s.chatPictureSize);
  const setChatPictureSize = useUIStore((s) => s.setChatPictureSize);
  const setChatFontSize = useUIStore((s) => s.setChatFontSize);
  const conversationMessageStyle = useUIStore((s) => s.conversationMessageStyle);
  const setConversationMessageStyle = useUIStore((s) => s.setConversationMessageStyle);
  const alwaysDisplayConversationSwipeMenu = useUIStore((s) => s.alwaysDisplayConversationSwipeMenu);
  const setAlwaysDisplayConversationSwipeMenu = useUIStore((s) => s.setAlwaysDisplayConversationSwipeMenu);
  const alwaysDisplayRoleplaySwipeMenu = useUIStore((s) => s.alwaysDisplayRoleplaySwipeMenu);
  const setAlwaysDisplayRoleplaySwipeMenu = useUIStore((s) => s.setAlwaysDisplayRoleplaySwipeMenu);
  const conversationAvatarShape = useUIStore((s) => s.conversationAvatarShape);
  const setConversationAvatarShape = useUIStore((s) => s.setConversationAvatarShape);
  const conversationBubbleWidthPercent = useUIStore((s) => s.conversationBubbleWidthPercent);
  const setConversationBubbleWidthPercent = useUIStore((s) => s.setConversationBubbleWidthPercent);
  const conversationMessageBoxWidthPercent = useUIStore((s) => s.conversationMessageBoxWidthPercent);
  const setConversationMessageBoxWidthPercent = useUIStore((s) => s.setConversationMessageBoxWidthPercent);
  const weatherEffects = useUIStore((s) => s.weatherEffects);
  const setWeatherEffects = useUIStore((s) => s.setWeatherEffects);
  const chatFontColor = useUIStore((s) => s.chatFontColor);
  const setChatFontColor = useUIStore((s) => s.setChatFontColor);
  const defaultDialogueColor = useUIStore((s) => s.defaultDialogueColor);
  const setDefaultDialogueColor = useUIStore((s) => s.setDefaultDialogueColor);
  const chatChromeTextColor = useUIStore((s) => s.chatChromeTextColor);
  const setChatChromeTextColor = useUIStore((s) => s.setChatChromeTextColor);
  const chatFontOpacity = useUIStore((s) => s.chatFontOpacity);
  const setChatFontOpacity = useUIStore((s) => s.setChatFontOpacity);
  const roleplayReducedPaintEffects = useUIStore((s) => s.roleplayReducedPaintEffects);
  const setRoleplayReducedPaintEffects = useUIStore((s) => s.setRoleplayReducedPaintEffects);
  const showRoleplayThinkingInMessages = useUIStore((s) => s.showRoleplayThinkingInMessages);
  const setShowRoleplayThinkingInMessages = useUIStore((s) => s.setShowRoleplayThinkingInMessages);
  const keepRoleplayThinkingExpanded = useUIStore((s) => s.keepRoleplayThinkingExpanded);
  const setKeepRoleplayThinkingExpanded = useUIStore((s) => s.setKeepRoleplayThinkingExpanded);
  const roleplayAvatarStyle = useUIStore((s) => s.roleplayAvatarStyle);
  const setRoleplayAvatarStyle = useUIStore((s) => s.setRoleplayAvatarStyle);
  const roleplayAvatarScale = useUIStore((s) => s.roleplayAvatarScale);
  const setRoleplayAvatarScale = useUIStore((s) => s.setRoleplayAvatarScale);
  const roleplayAvatarsScrollable = useUIStore((s) => s.roleplayAvatarsScrollable);
  const setRoleplayAvatarsScrollable = useUIStore((s) => s.setRoleplayAvatarsScrollable);
  const roleplayNarratorAvatarCycling = useUIStore((s) => s.roleplayNarratorAvatarCycling);
  const setRoleplayNarratorAvatarCycling = useUIStore((s) => s.setRoleplayNarratorAvatarCycling);
  const roleplayNarratorAvatarBorders = useUIStore((s) => s.roleplayNarratorAvatarBorders);
  const setRoleplayNarratorAvatarBorders = useUIStore((s) => s.setRoleplayNarratorAvatarBorders);
  const roleplaySpriteScale = useUIStore((s) => s.roleplaySpriteScale);
  const setRoleplaySpriteScale = useUIStore((s) => s.setRoleplaySpriteScale);
  const roleplayDisplayStyle = useUIStore((s) => s.roleplayDisplayStyle);
  const setRoleplayDisplayStyle = useUIStore((s) => s.setRoleplayDisplayStyle);
  const roleplayChatPosition = useUIStore((s) => s.roleplayChatPosition);
  const roleplayChatWidthPercent = useUIStore((s) => s.roleplayChatWidthPercent);
  const setRoleplayChatWidthPercent = useUIStore((s) => s.setRoleplayChatWidthPercent);
  const setRoleplayChatPosition = useUIStore((s) => s.setRoleplayChatPosition);
  const roleplayVnPortraitScale = useUIStore((s) => s.roleplayVnPortraitScale);
  const setRoleplayVnPortraitScale = useUIStore((s) => s.setRoleplayVnPortraitScale);
  const roleplayVnSpriteScale = useUIStore((s) => s.roleplayVnSpriteScale);
  const setRoleplayVnSpriteScale = useUIStore((s) => s.setRoleplayVnSpriteScale);
  const roleplayVnAutoPlay = useUIStore((s) => s.roleplayVnAutoPlay);
  const setRoleplayVnAutoPlay = useUIStore((s) => s.setRoleplayVnAutoPlay);
  const roleplayVnAutoPlayDelay = useUIStore((s) => s.roleplayVnAutoPlayDelay);
  const setRoleplayVnAutoPlayDelay = useUIStore((s) => s.setRoleplayVnAutoPlayDelay);
  const activeRoleplayStyle =
    appearanceChat?.mode === "roleplay"
      ? (parseChatMetadata(appearanceChat.metadata).roleplayDisplayStyle ?? roleplayDisplayStyle)
      : roleplayDisplayStyle;
  const gameDialogueDisplayMode = useUIStore((s) => s.gameDialogueDisplayMode);
  const setGameDialogueDisplayMode = useUIStore((s) => s.setGameDialogueDisplayMode);
  const chatListBackgrounds = useUIStore((s) => s.chatListBackgrounds);
  const setChatListBackgrounds = useUIStore((s) => s.setChatListBackgrounds);
  const gameTextEffectsEnabled = useUIStore((s) => s.gameTextEffectsEnabled);
  const setGameTextEffectsEnabled = useUIStore((s) => s.setGameTextEffectsEnabled);
  const gameAvatarScale = useUIStore((s) => s.gameAvatarScale);
  const setGameAvatarScale = useUIStore((s) => s.setGameAvatarScale);
  const gameFullBodySpriteScale = useUIStore((s) => s.gameFullBodySpriteScale);
  const setGameFullBodySpriteScale = useUIStore((s) => s.setGameFullBodySpriteScale);
  const textStrokeWidth = useUIStore((s) => s.textStrokeWidth);
  const setTextStrokeWidth = useUIStore((s) => s.setTextStrokeWidth);
  const textStrokeColor = useUIStore((s) => s.textStrokeColor);
  const setTextStrokeColor = useUIStore((s) => s.setTextStrokeColor);
  const { data: customFonts, refetch: refetchCustomFonts } = useQuery<CustomFontFace[]>({
    queryKey: customFontKeys.all,
    queryFn: () => api.get("/fonts"),
    staleTime: Infinity,
  });
  const customFontOptions = React.useMemo(() => {
    const seen = new Set<string>();
    return (customFonts ?? []).filter((font) => {
      const family = font.family.trim();
      if (!family || seen.has(family)) return false;
      seen.add(family);
      return true;
    });
  }, [customFonts]);
  const unavailableWidgetFont =
    chatWidgetFont.startsWith("custom:") &&
    !customFontOptions.some((font) => `custom:${font.family}` === chatWidgetFont)
      ? chatWidgetFont.slice("custom:".length)
      : null;
  const [googleFontName, setGoogleFontName] = useState("");
  const queryClient = useQueryClient();
  const googleFontMutation = useMutation({
    mutationFn: (family: string) =>
      api.post<{ filename: string; family: string; url: string; files?: CustomFontFace[] }>("/fonts/google/download", {
        family,
      }),
    onSuccess: (data) => {
      toast.success(localizeUi("ui.panels.appearancesettings.installedValue1", { value1: data.family }));
      setGoogleFontName("");
      queryClient.invalidateQueries({ queryKey: customFontKeys.all });
    },
    onError: (err: Error) => {
      toast.error(err.message || localizeUi("ui.panels.appearancesettings.failedToDownloadFont"));
    },
  });
  const roleplayAvatarPreviewBase: SettingsArtPreviewSize =
    roleplayAvatarStyle === "none"
      ? { width: 5, height: 2.5 }
      : roleplayAvatarStyle === "panel"
        ? { width: 2.6 * roleplayAvatarScale, height: 2 * roleplayAvatarScale }
        : {
            width: (roleplayAvatarStyle === "rectangles" ? 2.15 : 2) * roleplayAvatarScale,
            height: (roleplayAvatarStyle === "rectangles" ? 2.7 : 3.4) * roleplayAvatarScale,
          };
  const roleplaySpritePreviewBase: SettingsArtPreviewSize = {
    width: 0.85 * roleplaySpriteScale,
    height: 3.2 * roleplaySpriteScale,
  };
  const [roleplayAvatarPreviewSize, roleplaySpritePreviewSize] = fitSettingsArtPreviewSizes([
    roleplayAvatarPreviewBase,
    roleplaySpritePreviewBase,
  ]);
  const roleplayAvatarPreview = roleplayAvatarPreviewSize ?? roleplayAvatarPreviewBase;
  const roleplaySpritePreview = roleplaySpritePreviewSize ?? roleplaySpritePreviewBase;
  const gameAvatarPreviewBase: SettingsArtPreviewSize = {
    width: 2.25 * gameAvatarScale,
    height: 2.6 * gameAvatarScale,
  };
  const gameFullBodyPreviewBase: SettingsArtPreviewSize = {
    width: 0.9 * gameFullBodySpriteScale,
    height: 3.4 * gameFullBodySpriteScale,
  };
  const [gameAvatarPreviewSize, gameFullBodyPreviewSize] = fitSettingsArtPreviewSizes([
    gameAvatarPreviewBase,
    gameFullBodyPreviewBase,
  ]);
  const gameAvatarPreview = gameAvatarPreviewSize ?? gameAvatarPreviewBase;
  const gameFullBodyPreview = gameFullBodyPreviewSize ?? gameFullBodyPreviewBase;
  const setGameAutoPlayDelay = useUIStore((s) => s.setGameAutoPlayDelay);
  const gameAutoPlayDelay = useUIStore((s) => s.gameAutoPlayDelay);
  const setGameTextSpeed = useUIStore((s) => s.setGameTextSpeed);
  const gameTextSpeed = useUIStore((s) => s.gameTextSpeed);
  const setGameInstantTextReveal = useUIStore((s) => s.setGameInstantTextReveal);
  const gameInstantTextReveal = useUIStore((s) => s.gameInstantTextReveal);
  const setConvertLatexSymbols = useUIStore((s) => s.setConvertLatexSymbols);
  const convertLatexSymbols = useUIStore((s) => s.convertLatexSymbols);
  const setQuoteFormat = useUIStore((s) => s.setQuoteFormat);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const setDisableInlineNameGradients = useUIStore((s) => s.setDisableInlineNameGradients);
  const disableInlineNameGradients = useUIStore((s) => s.disableInlineNameGradients);
  const setBoldDialogue = useUIStore((s) => s.setBoldDialogue);
  const boldDialogue = useUIStore((s) => s.boldDialogue);
  const seasonalThemesOn = useUIStoreAtMinute(areSeasonalThemesOn);
  const setSeasonalThemesDisabled = useUIStore((s) => s.setSeasonalThemesDisabled);
  return (
    <div className="flex flex-col gap-3">
      <SettingsSection
        title={localizeUi("settings.sections.appStyle.title")}
        icon={<Paintbrush size="0.875rem" />}
        {...getSettingsSectionAnchorProps("app-style")}
      >
        <div className="flex flex-col gap-3">
          <div className="flex justify-start">
            <SettingsButton
              onClick={handleResetAppearance}
              disabled={setActiveSyncedTheme.isPending}
              title={localizeUi("settings.actions.resetAppearance")}
            >
              {setActiveSyncedTheme.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
              {localizeUi("ui.panels.appearancesettings.resetAppearance")}
            </SettingsButton>
          </div>
          {/* Visual style */}
          <div className="flex min-w-0 flex-col gap-2" id={getSettingsControlAnchorId("desktop-sidebar-width")}>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <label htmlFor="desktop-sidebar-width">{localizeUi("settings.appearance.sidebarWidth")}</label>
              <HelpTooltip text={localizeUi("settings.appearance.oneSidebarWidthHelp")} />
            </span>
            <span className="flex min-w-0 items-center gap-2">
              <Slider
                id="desktop-sidebar-width"
                min={SHARED_SIDEBAR_WIDTH_MIN}
                max={SHARED_SIDEBAR_WIDTH_MAX}
                step={8}
                value={sharedSidebarWidth}
                onChange={(width) => {
                  setSidebarWidth(width);
                  setRightPanelWidth(width);
                }}
                className="min-w-0 flex-1"
              />
              <output className="shrink-0 text-xs tabular-nums">
                {localizeUi("ui.panels.appearancesettings.value1Px", { value1: sharedSidebarWidth })}
              </output>
              <SettingsButton
                onClick={() => {
                  setSidebarWidth(320);
                  setRightPanelWidth(320);
                }}
              >
                {localizeUi("settings.appearance.resetSidebarWidth")}
              </SettingsButton>
            </span>
          </div>
          <div className="flex min-w-0 flex-col gap-2" id={getSettingsControlAnchorId("desktop-sidebar-side")}>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              {localizeUi("settings.appearance.sidebarSide")}
              <HelpTooltip text={localizeUi("settings.appearance.sidebarSideHelp")} />
            </span>
            <div
              role="group"
              aria-label={localizeUi("settings.appearance.sidebarSide")}
              className="grid grid-cols-2 gap-1"
            >
              {SIDEBAR_SIDES.map((side) => (
                <SettingsButton
                  key={side}
                  onClick={() => setSidebarSide(side)}
                  // An unknown synced value shows as Right, which is how the shell treats it.
                  aria-pressed={normalizeSidebarSide(sidebarSide) === side}
                >
                  {localizeUi(
                    side === "left" ? "settings.appearance.sidebarSideLeft" : "settings.appearance.sidebarSideRight",
                  )}
                </SettingsButton>
              ))}
            </div>
          </div>
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("compact-app-header")}
            label={localizeUi("settings.appearance.compactAppHeader")}
            help={localizeUi("settings.appearance.compactAppHeaderHelp")}
            checked={compactAppHeader}
            onChange={setCompactAppHeader}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("full-width-top-bar")}
            label={localizeUi("settings.appearance.fullWidthTopBar")}
            help={localizeUi("settings.appearance.fullWidthTopBarHelp")}
            checked={fullWidthTopBar}
            onChange={setFullWidthTopBar}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("chat-settings-in-top-bar")}
            label={localizeUi("settings.appearance.chatSettingsInTopBar")}
            help={localizeUi("settings.appearance.chatSettingsInTopBarHelp")}
            checked={chatSettingsInTopBar}
            onChange={setChatSettingsInTopBar}
          />
          <div id={getSettingsControlAnchorId("visual-theme")} className="flex scroll-mt-3 flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <Paintbrush size="0.75rem" className="text-[var(--marinara-chat-chrome-button-text-active)]" />
              <span className="text-xs font-medium">{localizeUi("ui.panels.appearancesettings.visualStyle")}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: "default" as VisualTheme,
                    label: localizeUi("ui.panels.appearancesettings.defaultMarinara"),
                    descriptionKey: "settings.appearance.visualStyle.marinaraDescription",
                  },
                  {
                    id: "sillytavern" as VisualTheme,
                    label: "SillyTavern",
                    descriptionKey: "settings.appearance.visualStyle.sillyTavernDescription",
                  },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.id}
                  aria-pressed={visualTheme === opt.id}
                  onClick={() => setVisualTheme(opt.id)}
                  variant="card"
                  className="text-xs"
                >
                  <span className="font-semibold">{opt.label}</span>
                  <span className="text-[0.625rem] text-[var(--muted-foreground)] leading-tight">
                    {localizeUi(opt.descriptionKey)}
                  </span>
                </Button>
              ))}
            </div>
          </div>

          <div id={getSettingsControlAnchorId("theme-mode")} className="flex scroll-mt-3 flex-col gap-1">
            <span className="text-xs font-medium inline-flex items-center gap-1">
              {localizeUi("ui.panels.appearancesettings.colorScheme")}{" "}
              <HelpTooltip text={localizeUi("ui.panels.appearancesettings.switchBetweenDarkAndLightModeDarkModeIs")} />
            </span>
            <Select
              value={theme}
              options={[
                { value: "dark", label: localizeUi("ui.panels.appearancesettings.dark") },
                { value: "light", label: localizeUi("ui.panels.appearancesettings.light") },
              ]}
              onChange={setTheme}
              label={localizeUi("ui.panels.appearancesettings.colorScheme")}
              className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
            />
          </div>

          <AppIconSetting anchorId={getSettingsControlAnchorId("app-icon")} />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("disable-seasonal-themes")}
            label={localizeUi("settings.controls.seasonalThemes.label")}
            checked={seasonalThemesOn}
            onChange={(on) => setSeasonalThemesDisabled(!on)}
            help={localizeUi("settings.controls.seasonalThemes.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("custom-cursor")}
            label={localizeUi("settings.controls.customPointer.label")}
            checked={customCursorEnabled}
            onChange={setCustomCursorEnabled}
            help={localizeUi("settings.controls.customPointer.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("reduce-ambient-effects")}
            label={localizeUi("settings.controls.reduceAmbientEffects.label")}
            checked={reduceAmbientEffects}
            onChange={setReduceAmbientEffects}
            description={
              HARDWARE_ACCELERATION === false && reduceAmbientEffects && reduceAmbientEffectsSetBy === "app"
                ? localizeUi("settings.controls.reduceAmbientEffects.hardwareAccelerationOff")
                : undefined
            }
            help={localizeUi("settings.controls.reduceAmbientEffects.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("dice-rolls-as-text")}
            label={localizeUi("settings.controls.diceRollsAsText.label")}
            checked={diceRollsAsText}
            onChange={setDiceRollsAsText}
            help={localizeUi("settings.controls.diceRollsAsText.help")}
          />

          <SearchableSettingTarget controlId="ui-element-styles">
            <UiStyleSettings />
          </SearchableSettingTarget>

          <SearchableSettingTarget controlId="app-accent-color">
            <ColorPicker
              opacity={false}
              value={displayedAppAccentColor}
              onChange={handleAppAccentColorChange}
              gradient
              compact
              label={localizeUi("settings.controls.accentColor.label")}
              helpText={localizeUi("settings.controls.accentColor.help")}
              emptyText={localizeUi("ui.panels.trackerpanelappearancedrawer.defaultValue1", {
                value1: localizeUi("ui.ui.colorpicker.marinaraGradient"),
              })}
              emptyPreviewValue={defaultAppAccentColor}
              clearLabel={localizeUi("ui.panels.appearancesettings.resetToDefault")}
            />
          </SearchableSettingTarget>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("accent-pulse")}
            label={localizeUi("settings.controls.accentPulse.label")}
            checked={appAccentPulseMode}
            onChange={handleAppAccentPulseModeChange}
            help={localizeUi("settings.controls.accentPulse.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("rgb-mode")}
            label={
              <span className={cn(appAccentRgbMode && "mari-logo-gradient-text mari-logo-gradient-text--active")}>
                {localizeUi("ui.panels.appearancesettings.rgbMode")}
              </span>
            }
            checked={appAccentRgbMode}
            onChange={handleAppAccentRgbModeChange}
            switchClassName={appAccentRgbMode ? "mari-rgb-toggle-track" : undefined}
            help={localizeUi("settings.controls.rainbowAccent.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("menu-tint")}
            label={localizeUi("settings.controls.menuTint.label")}
            checked={tintMenus}
            onChange={setTintMenus}
            help={localizeUi("settings.controls.menuTint.help")}
          />

          <fieldset
            id={getSettingsControlAnchorId("chat-widget-style")}
            data-chat-widget-style-controls
            className="@container min-w-0 scroll-mt-3 pt-4"
          >
            <legend className="px-0 text-xs font-medium">
              {localizeUi("settings.controls.chatWidgetStyle.label")}
            </legend>
            <p className="mb-3 text-xs leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("settings.controls.chatWidgetStyle.help")}
            </p>
            <div
              className={cn(
                "grid grid-cols-1 gap-2",
                RUNS_ON_PHONE ? "@min-[34rem]:grid-cols-2" : "@min-[34rem]:grid-cols-3",
              )}
            >
              {(
                [
                  {
                    id: "default",
                    labelKey: "settings.controls.chatWidgetStyle.default",
                    descriptionKey: "settings.controls.chatWidgetStyle.defaultDescription",
                  },
                  {
                    id: "dottore",
                    labelKey: "settings.controls.chatWidgetStyle.dottore",
                    descriptionKey: "settings.controls.chatWidgetStyle.dottoreDescription",
                  },
                  {
                    id: "mari",
                    labelKey: "settings.controls.chatWidgetStyle.mari",
                    descriptionKey: "settings.controls.chatWidgetStyle.mariDescription",
                  },
                ] as const
              ).map((preset) => {
                // A phone's app comes without his pictures.
                if (RUNS_ON_PHONE && preset.id === "dottore") return null;
                const selected = chatWidgetPreset === preset.id;
                const descriptionId = `chat-widget-preset-${preset.id}-description`;
                return (
                  <Button
                    key={preset.id}
                    data-chat-widget-preset-option={preset.id}
                    aria-label={localizeUi(preset.labelKey)}
                    aria-describedby={descriptionId}
                    aria-pressed={selected}
                    onClick={() => setChatWidgetPreset(preset.id)}
                    variant="card"
                    className="text-xs"
                  >
                    <span className="font-semibold">{localizeUi(preset.labelKey)}</span>
                    <ChatWidgetStylePreview
                      preset={preset.id}
                      font={selected ? chatWidgetFont : ""}
                      shape={selected ? chatWidgetShape : "preset"}
                      colors={
                        selected
                          ? {
                              border: chatWidgetBorderColor,
                              background: chatWidgetBackgroundColor,
                              text: chatWidgetTextColor,
                            }
                          : undefined
                      }
                    />
                    <span
                      id={descriptionId}
                      className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]"
                    >
                      {localizeUi(preset.descriptionKey)}
                    </span>
                  </Button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div
                id={getSettingsControlAnchorId("chat-widget-font")}
                className="flex min-w-0 scroll-mt-3 flex-col gap-1"
              >
                <span className="text-xs font-medium">{localizeUi("settings.controls.chatWidgetFont.label")}</span>
                <Select
                  id="chat-widget-font"
                  value={chatWidgetFont}
                  options={[
                    { value: "", label: localizeUi("settings.controls.chatWidgetFont.preset") },
                    { value: "@app", label: localizeUi("settings.controls.chatWidgetFont.app") },
                    { value: "@sans", label: localizeUi("settings.controls.chatWidgetFont.sans") },
                    { value: "@serif", label: localizeUi("settings.controls.chatWidgetFont.serif") },
                    { value: "@mono", label: localizeUi("settings.controls.chatWidgetFont.mono") },
                    ...customFontOptions.map((font) => ({
                      value: `custom:${font.family}`,
                      label: font.family,
                    })),
                    ...(unavailableWidgetFont
                      ? [
                          {
                            value: chatWidgetFont,
                            label: localizeUi("settings.controls.chatWidgetFont.unavailable", {
                              font: unavailableWidgetFont,
                            }),
                          },
                        ]
                      : []),
                  ]}
                  onChange={setChatWidgetFont}
                  onOpen={refetchCustomFonts}
                  label={localizeUi("settings.controls.chatWidgetFont.label")}
                  className="min-w-0 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
                />
              </div>
              <div
                id={getSettingsControlAnchorId("chat-widget-shape")}
                className="flex min-w-0 scroll-mt-3 flex-col gap-1"
              >
                <span className="text-xs font-medium">{localizeUi("settings.controls.chatWidgetShape.label")}</span>
                <Select
                  id="chat-widget-shape"
                  value={chatWidgetShape}
                  options={[
                    { value: "preset", label: localizeUi("settings.controls.chatWidgetShape.preset") },
                    { value: "rounded", label: localizeUi("settings.controls.chatWidgetShape.rounded") },
                    { value: "square", label: localizeUi("settings.controls.chatWidgetShape.square") },
                    { value: "cut-corner", label: localizeUi("settings.controls.chatWidgetShape.cutCorner") },
                    { value: "arched", label: localizeUi("settings.controls.chatWidgetShape.arched") },
                  ]}
                  onChange={setChatWidgetShape}
                  label={localizeUi("settings.controls.chatWidgetShape.label")}
                  className="min-w-0 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
                />
              </div>
            </div>
            <div id={getSettingsControlAnchorId("chat-widget-button-size")} className="mt-4 scroll-mt-3">
              <label htmlFor="chat-widget-button-size" className="inline-flex items-center gap-1 text-xs font-medium">
                {localizeUi("settings.controls.chatWidgetButtonSize.label")}
                <HelpTooltip text={localizeUi("settings.controls.chatWidgetButtonSize.help")} />
              </label>
              <div className="mt-1 flex items-center gap-2">
                <DraftNumberInput
                  id="chat-widget-button-size"
                  allowEmpty
                  value={chatWidgetButtonSize}
                  min={32}
                  max={96}
                  onCommit={setChatWidgetButtonSize}
                  placeholder={localizeUi("settings.controls.chatWidgetButtonSize.default")}
                  className="min-w-0 flex-1 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent focus:ring-[var(--primary)]"
                />
                <IconButton
                  onClick={() => setChatWidgetButtonSize(null)}
                  label={localizeUi("settings.controls.chatWidgetButtonSize.reset")}
                  size="icon"
                >
                  <RotateCcw size="0.75rem" />
                </IconButton>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-4">
              <SearchableSettingTarget controlId="chat-widget-border-color">
                <div data-chat-widget-color="border">
                  <ColorPicker
                    value={chatWidgetBorderColor}
                    onChange={setChatWidgetBorderColor}
                    gradient
                    compact
                    label={localizeUi("settings.controls.chatWidgetBorderColor.label")}
                    helpText={localizeUi("settings.controls.chatWidgetBorderColor.help")}
                    emptyText={localizeUi("settings.controls.chatWidgetColors.preset")}
                    emptyPreviewValue="var(--mari-widget-accent, var(--marinara-chat-chrome-button-text))"
                    clearLabel={localizeUi("settings.controls.chatWidgetColors.reset")}
                  />
                </div>
              </SearchableSettingTarget>
              <SearchableSettingTarget controlId="chat-widget-background-color">
                <div data-chat-widget-color="background">
                  <ColorPicker
                    value={chatWidgetBackgroundColor}
                    onChange={setChatWidgetBackgroundColor}
                    gradient
                    compact
                    label={localizeUi("settings.controls.chatWidgetBackgroundColor.label")}
                    helpText={localizeUi("settings.controls.chatWidgetBackgroundColor.help")}
                    emptyText={localizeUi("settings.controls.chatWidgetColors.preset")}
                    emptyPreviewValue="var(--mari-widget-bg, var(--marinara-chat-chrome-panel-bg))"
                    clearLabel={localizeUi("settings.controls.chatWidgetColors.reset")}
                  />
                </div>
              </SearchableSettingTarget>
              <SearchableSettingTarget controlId="chat-widget-text-color">
                <div data-chat-widget-color="text">
                  <ColorPicker
                    value={chatWidgetTextColor}
                    onChange={setChatWidgetTextColor}
                    gradient
                    compact
                    label={localizeUi("settings.controls.chatWidgetTextColor.label")}
                    helpText={localizeUi("settings.controls.chatWidgetTextColor.help")}
                    emptyText={localizeUi("settings.controls.chatWidgetColors.preset")}
                    emptyPreviewValue="var(--mari-widget-text, var(--marinara-chat-chrome-panel-text))"
                    clearLabel={localizeUi("settings.controls.chatWidgetColors.reset")}
                  />
                </div>
              </SearchableSettingTarget>
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("chat-widget-apply-font")}
                label={localizeUi("settings.controls.chatWidgetApplyFont.label")}
                checked={chatWidgetApplyFont}
                onChange={setChatWidgetApplyFont}
                help={localizeUi("settings.controls.chatWidgetApplyFont.help")}
              />
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("chat-widget-apply-shape")}
                label={localizeUi("settings.controls.chatWidgetApplyShape.label")}
                checked={chatWidgetApplyShape}
                onChange={setChatWidgetApplyShape}
                help={localizeUi("settings.controls.chatWidgetApplyShape.help")}
              />
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("chat-widget-apply-colors")}
                label={localizeUi("settings.controls.chatWidgetApplyColors.label")}
                checked={chatWidgetApplyColors}
                onChange={setChatWidgetApplyColors}
                help={localizeUi("settings.controls.chatWidgetApplyColors.help")}
              />
            </div>
          </fieldset>
        </div>
      </SettingsSection>
      <ThemesSettings />
      <SettingsSection
        title={localizeUi("settings.sections.textScale.title")}
        icon={<FileText size="0.875rem" />}
        {...getSettingsSectionAnchorProps("text-scale")}
      >
        <div className="flex flex-col gap-3">
          <div id={getSettingsControlAnchorId("font-family")} className="flex scroll-mt-3 flex-col gap-1">
            <span className="text-xs font-medium inline-flex items-center gap-1">
              {localizeUi("ui.panels.appearancesettings.font")}{" "}
              <HelpTooltip
                text={localizeUi("ui.panels.appearancesettings.chooseTheFontUsedAcrossTheAppDefaultInter")}
              />
            </span>
            <Select
              value={fontFamily}
              options={[
                { value: "", label: localizeUi("ui.panels.appearancesettings.defaultInter") },
                ...customFontOptions.map((f) => ({ value: f.family, label: f.family })),
              ]}
              onChange={setFontFamily}
              // Also finds a file copied into the fonts folder since.
              onOpen={refetchCustomFonts}
              label={localizeUi("ui.panels.appearancesettings.font")}
              className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
            />
            {!RUNS_ON_PHONE && (
              <SettingsButton onClick={handleOpenFontsFolder} className="mt-1 self-start">
                <FolderOpen size="0.75rem" />
                {localizeUi("ui.panels.appearancesettings.openFontsFolder")}
              </SettingsButton>
            )}
          </div>

          <div id={getSettingsControlAnchorId("google-fonts")} className="flex scroll-mt-3 flex-col gap-1.5">
            <span className="text-xs font-medium inline-flex items-center gap-1">
              {localizeUi("ui.panels.appearancesettings.googleFonts")}{" "}
              <HelpTooltip
                text={localizeUi("ui.panels.appearancesettings.downloadAFontDirectlyFromGoogleFontsByName")}
              />
            </span>
            {/* Keep this field out of the browser's inferred login form when Admin access is mounted. */}
            <form
              className="flex gap-1.5"
              autoComplete="off"
              onSubmit={(event) => {
                event.preventDefault();
                const family = googleFontName.trim();
                if (family && !googleFontMutation.isPending) googleFontMutation.mutate(family);
              }}
            >
              <input
                type="text"
                name="google-font-query"
                aria-label={localizeUi("ui.panels.appearancesettings.googleFonts")}
                autoComplete="off"
                value={googleFontName}
                onChange={(e) => setGoogleFontName(e.target.value)}
                placeholder={localizeUi("settings.placeholders.fontFamily")}
                className="flex-1 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-xs outline-none ring-1 ring-transparent transition-shadow placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)] autofill:inset-shadow-[0_0_0_1000px_var(--secondary)] autofill:caret-[var(--foreground)] autofill:[-webkit-text-fill-color:var(--foreground)]"
              />
              <SettingsButton type="submit" disabled={!googleFontName.trim() || googleFontMutation.isPending}>
                {googleFontMutation.isPending ? <Spinner size="sm" /> : <Download size="0.75rem" />}
                {googleFontMutation.isPending
                  ? localizeUi("ui.panels.appearancesettings.downloading")
                  : localizeUi("ui.panels.appearancesettings.add")}
              </SettingsButton>
            </form>
            <a
              href="https://fonts.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[0.625rem] text-[var(--muted-foreground)] hover:text-[var(--primary)] transition-colors inline-flex items-center gap-1"
            >
              {localizeUi("ui.panels.appearancesettings.browseFontsAtFontsGoogleCom")}
            </a>
          </div>

          <div id={getSettingsControlAnchorId("display-size")} className="flex scroll-mt-3 flex-col gap-1">
            <span className="text-xs font-medium inline-flex items-center gap-1">
              {localizeUi("ui.panels.appearancesettings.displaySize")}{" "}
              <HelpTooltip text={localizeUi("ui.panels.appearancesettings.adjustsTheBaseFontSizeAcrossTheWholeApp")} />
            </span>
            <Select
              value={String(fontSize)}
              options={[
                { value: "12", label: localizeUi("ui.panels.appearancesettings.tiny") },
                { value: "14", label: localizeUi("ui.panels.appearancesettings.small") },
                { value: "16", label: localizeUi("ui.panels.appearancesettings.medium") },
                { value: "17", label: localizeUi("ui.noodle.noodlehome.default") },
                { value: "19", label: localizeUi("ui.panels.appearancesettings.large") },
                { value: "22", label: localizeUi("ui.panels.appearancesettings.huge") },
                { value: "26", label: localizeUi("settings.appearance.displaySize.extraLarge") },
                { value: "30", label: localizeUi("settings.appearance.displaySize.extraExtraLarge") },
                { value: "34", label: localizeUi("settings.appearance.displaySize.maximum") },
              ]}
              onChange={(value) => setFontSize(Number(value) as Parameters<typeof setFontSize>[0])}
              label={localizeUi("ui.panels.appearancesettings.displaySize")}
              className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
            />
          </div>

          <label id={getSettingsControlAnchorId("chat-font-size")} className="flex scroll-mt-3 flex-col gap-1">
            <span className="text-xs font-medium inline-flex items-center gap-1">
              {localizeUi("ui.panels.appearancesettings.chatFontSize")}{" "}
              <HelpTooltip text={localizeUi("ui.panels.appearancesettings.adjustsTheFontSizeOfChatMessagesOnThis")} />
            </span>
            <Slider
              min={12}
              max={72}
              step={1}
              value={chatFontSize}
              onChange={setChatFontSize}
              className="min-w-0 flex-1"
              rowClassName="gap-3"
              readoutClassName="w-8"
              readout={
                <>
                  {chatFontSize}
                  {localizeUi("ui.panels.appearancesettings.px")}
                </>
              }
            />
          </label>

          <div id={getSettingsControlAnchorId("chat-picture-size")} className="flex scroll-mt-3 flex-col gap-1">
            <span className="text-xs font-medium inline-flex items-center gap-1">
              {localizeUi("chat.pictureSize.setting")} <HelpTooltip text={localizeUi("chat.pictureSize.help")} />
            </span>
            <Select
              value={chatPictureSize}
              options={CHAT_PICTURE_SIZES.map((value) => ({
                value,
                label: localizeUi(CHAT_PICTURE_SIZE_LABEL_KEYS[value]),
              }))}
              onChange={(value) => setChatPictureSize(resolveChatPictureSize(value, "l"))}
              label={localizeUi("chat.pictureSize.setting")}
              className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
            />
          </div>

          <SearchableSettingTarget controlId="chat-text-color">
            <ColorPicker
              value={chatFontColor}
              onChange={setChatFontColor}
              gradient
              compact
              label={localizeUi("settings.colors.chatText")}
              helpText={localizeUi("settings.colors.chatTextHelp")}
              emptyText={localizeUi("ui.panels.appearancesettings.schemeDefaultValue1", {
                value1: getDefaultChatTextColor(theme),
              })}
              emptyPreviewValue={getDefaultChatTextColor(theme)}
              clearLabel={localizeUi("ui.panels.appearancesettings.resetToDefault")}
            />
          </SearchableSettingTarget>

          <SearchableSettingTarget controlId="default-dialogue-color">
            <ColorPicker
              value={defaultDialogueColor}
              onChange={setDefaultDialogueColor}
              compact
              label={localizeUi("settings.colors.defaultDialogue")}
              helpText={localizeUi("settings.colors.defaultDialogueHelp")}
              emptyText={localizeUi("ui.panels.appearancesettings.schemeDefaultValue1", {
                value1: getDefaultChatTextColor(theme),
              })}
              emptyPreviewValue={getDefaultChatTextColor(theme)}
              clearLabel={localizeUi("ui.panels.appearancesettings.resetToSchemeDefault")}
            />
          </SearchableSettingTarget>

          <SearchableSettingTarget controlId="chat-chrome-text-color">
            <ColorPicker
              value={chatChromeTextColor}
              onChange={setChatChromeTextColor}
              gradient
              compact
              label={localizeUi("settings.colors.chatChrome")}
              helpText={localizeUi("settings.colors.chatChromeHelp")}
              emptyText={localizeUi("ui.panels.appearancesettings.schemeDefaultValue1", {
                value1: getDefaultChatChromeTextColor(theme),
              })}
              emptyPreviewValue={getDefaultChatChromeTextColor(theme)}
              clearLabel={localizeUi("ui.panels.appearancesettings.resetToDefault")}
            />
          </SearchableSettingTarget>

          <div id={getSettingsControlAnchorId("text-outline-width")} className="flex scroll-mt-3 flex-col gap-1.5">
            <span className="text-[0.6875rem] font-medium inline-flex items-center gap-1">
              {localizeUi("ui.panels.appearancesettings.textOutlineStroke")}
              <HelpTooltip
                text={localizeUi("ui.panels.appearancesettings.addsAnOutlineAroundChatTextForBetterReadability")}
              />
            </span>
            <ColorPicker
              value={textStrokeColor || "#000000"}
              onChange={(value) => setTextStrokeColor(value || "#000000")}
              compact
              label={localizeUi("settings.colors.textOutline")}
              helpText={localizeUi("settings.colors.textStrokeHelp")}
              // No clear button of its own: the outline's Reset under the width slider puts back the color and the width.
              hideClear
            />
            <label className="flex flex-col gap-1">
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.appearancesettings.width")}
              </span>
              <Slider
                min={0}
                max={5}
                step={0.5}
                value={textStrokeWidth}
                onChange={setTextStrokeWidth}
                className="flex-1"
                readoutClassName="w-10"
                readout={
                  <>
                    {textStrokeWidth}
                    {localizeUi("ui.panels.appearancesettings.px")}
                  </>
                }
              />
            </label>
            <SettingsButton
              onClick={() => {
                setTextStrokeWidth(0.5);
                setTextStrokeColor("#000000");
              }}
              className="self-start"
            >
              {localizeUi("ui.panels.appearancesettings.resetToDefault")}
            </SettingsButton>
          </div>
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("bold-dialogue")}
            label={localizeUi("settings.controls.boldDialogue.label")}
            checked={boldDialogue ?? true}
            onChange={setBoldDialogue}
            help={localizeUi("settings.controls.boldDialogue.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("convert-latex-symbols")}
            label={localizeUi("settings.controls.convertLatex.label")}
            checked={convertLatexSymbols}
            onChange={setConvertLatexSymbols}
            help={localizeUi("ui.panels.generalsettings.turnsCommonModelWrittenLatexCommandsLikeRightarrowNeq")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("disable-inline-name-gradients")}
            label={localizeUi("settings.controls.disableInlineNameGradients.label")}
            checked={disableInlineNameGradients ?? false}
            onChange={setDisableInlineNameGradients}
            help={localizeUi("settings.controls.disableInlineNameGradients.help")}
          />
          <div
            id={getSettingsControlAnchorId("quote-style")}
            className="flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1 transition-colors hover:bg-[var(--accent)]/50"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{localize("Quote style")}</span>
              <HelpTooltip text={localizeUi("settings.help.quoteStyle")} />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUOTE_FORMAT_OPTIONS.map((option) => {
                const active = quoteFormat === option.id;
                return (
                  <Button
                    key={option.id}
                    aria-pressed={active}
                    onClick={() => setQuoteFormat(option.id)}
                    variant="card"
                    className="text-xs"
                  >
                    <span className="font-semibold">{localizeUi(option.label)}</span>
                    <span className="text-[0.625rem] opacity-80">{option.sample}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
      </SettingsSection>
      <SettingsSection
        title={localizeUi("settings.sections.atmosphere.title")}

        icon={<CloudRain size="0.875rem" />}
        {...getSettingsSectionAnchorProps("motion-backgrounds")}
      >
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("weather-effects")}
          label={localizeUi("settings.controls.weatherEffects.label")}
          help={localizeUi("settings.controls.weatherEffects.help")}
          checked={weatherEffects}
          onChange={setWeatherEffects}
        />
      </SettingsSection>
      <SettingsSection
        title={localizeUi("settings.controls.backgroundGeneration.label")}
        icon={<Image size="0.875rem" />}
        {...getSettingsSectionAnchorProps("chat-backgrounds")}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <label
              id={getSettingsControlAnchorId("background-blur")}
              className="flex flex-col gap-1 rounded-lg bg-[var(--secondary)]/45 p-3 ring-1 ring-[var(--border)]/70 scroll-mt-3"
            >
              <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
                {localizeUi("ui.panels.appearancesettings.backgroundBlur")}
                <HelpTooltip
                  text={localizeUi(
                    "ui.panels.appearancesettings.softensSelectedRoleplayAndGameModeBackgroundImagesBehind",
                  )}
                />
              </span>
              <Slider
                min={0}
                max={24}
                step={1}
                value={chatBackgroundBlur}
                onChange={setChatBackgroundBlur}
                className="min-w-0 flex-1"
                rowClassName="gap-3"
                readout={
                  chatBackgroundBlur === 0
                    ? localizeUi("ui.panels.appearancesettings.off")
                    : localizeUi("ui.panels.appearancesettings.value1Px", { value1: chatBackgroundBlur })
                }
              />
            </label>
            <div className="flex items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 text-[0.6875rem] font-medium">
                {localizeUi("ui.panels.appearancesettings.chatListBackgrounds")}
                <HelpTooltip
                  text={localizeUi("ui.panels.appearancesettings.showsEachChatsOwnBackgroundAsAMutedBanner")}
                />
              </span>
              <Select
                id={getSettingsControlAnchorId("chat-list-backgrounds")}
                value={chatListBackgrounds}
                options={CHAT_LIST_BACKGROUND_OPTIONS.map((opt) => ({ value: opt.id, label: localizeUi(opt.label) }))}
                onChange={setChatListBackgrounds}
                label={localizeUi("ui.panels.appearancesettings.chatListBackgrounds")}
                className="h-7 min-w-0 flex-1 scroll-mt-3 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 text-xs"
              />
            </div>
            <SearchableSettingTarget controlId="chat-background-picker">
              <BackgroundPicker
                selected={chatBackground}
                onSelect={setChatBackground}
                defaultRoleplayBackground={defaultRoleplayBackground}
                onDefaultChange={setDefaultRoleplayBackground}
              />
            </SearchableSettingTarget>
          </div>
        </div>
      </SettingsSection>
      <SettingsTopic sectionId="roleplay-tracker" className="flex scroll-mt-3 flex-col gap-3">
        <TrackerPanelAppearanceDrawer />
      </SettingsTopic>
      <SettingsSection
        title={localizeUi("settings.sections.conversationDisplay.title")}
        icon={<MessageCircle size="0.875rem" />}
        {...getSettingsSectionAnchorProps("chat-display")}
      >
        <div className="flex flex-col gap-3">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("conversation-always-display-swipe-menu")}
            label={localizeUi("settings.controls.alwaysDisplaySwipeMenu.label")}
            checked={alwaysDisplayConversationSwipeMenu}
            onChange={setAlwaysDisplayConversationSwipeMenu}
            help={localizeUi("settings.controls.alwaysDisplaySwipeMenu.help")}
          />
          <div
            id={getSettingsControlAnchorId("conversation-layout")}
            className="flex scroll-mt-3 flex-col gap-2 rounded-lg border border-[var(--border)]/70 bg-[var(--secondary)]/25 p-3"
          >
            <div className="flex items-center gap-1.5">
              <MessageCircle size="0.75rem" className="text-[var(--muted-foreground)]" />
              <span className="text-xs font-medium">{localizeUi("ui.panels.appearancesettings.chatLayout")}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: "classic" as ConversationMessageStyle,
                    label: localizeUi("ui.panels.appearancesettings.layoutLinear"),
                    desc: localizeUi("ui.panels.appearancesettings.layoutLinearDescription"),
                  },
                  {
                    id: "bubble" as ConversationMessageStyle,
                    label: localizeUi("ui.panels.appearancesettings.layoutBubbles"),
                    desc: localizeUi("ui.panels.appearancesettings.layoutBubblesDescription"),
                  },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.id}
                  onClick={() => setConversationMessageStyle(opt.id)}
                  variant="card"
                  className="text-xs"
                  aria-pressed={conversationMessageStyle === opt.id}
                >
                  <span className="font-semibold">{opt.label}</span>
                  <span className="text-[0.625rem] leading-tight text-[var(--muted-foreground)]">{opt.desc}</span>
                </Button>
              ))}
            </div>
            <div className="rounded-lg border border-[var(--border)]/60 bg-[var(--background)]/35 p-2.5 text-[0.6875rem]">
              {conversationMessageStyle === "bubble" ? (
                <div className="space-y-1.5">
                  <div className="flex justify-end">
                    <div className="mari-message-bubble texting-bubble texting-bubble-user max-w-[78%] rounded-2xl px-3 py-1.5 text-xs shadow-sm">
                      {localizeUi("ui.panels.appearancesettings.heyHowSItGoing")}
                    </div>
                  </div>
                  <div className="flex items-end gap-1.5 justify-start">
                    <div
                      className={cn(
                        "h-5 w-5 shrink-0 bg-[var(--accent)]",
                        conversationAvatarShape === "square" ? "rounded-[0.2rem]" : "rounded-full",
                      )}
                    />
                    <div className="mari-message-bubble texting-bubble texting-bubble-other max-w-[78%] rounded-2xl px-3 py-1.5 text-xs shadow-sm">
                      {localizeUi("ui.panels.appearancesettings.prettyGoodThanks")}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2 text-xs">
                  <div
                    className={cn(
                      "h-6 w-6 shrink-0 bg-[var(--accent)]",
                      conversationAvatarShape === "square" ? "rounded-[0.2rem]" : "rounded-full",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="mb-0.5 flex items-baseline gap-2">
                      <span className="font-semibold">{localizeUi("ui.panels.appearancesettings.character")}</span>
                      <span className="text-[0.625rem] text-[var(--muted-foreground)]">12:45</span>
                    </div>
                    <div className="space-y-0.5 text-[var(--foreground)]/90">
                      <div>{localizeUi("ui.panels.appearancesettings.messagesAppearAsRows")}</div>
                      <div>{localizeUi("ui.panels.appearancesettings.groupedBySender")}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-2">
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("conversation-bubble-width")}
              label={localizeUi("settings.controls.conversationBubbleWidth.enabled")}
              help={localizeUi("settings.controls.conversationBubbleWidth.help")}
              checked={conversationBubbleWidthPercent !== null}
              onChange={(enabled) => setConversationBubbleWidthPercent(enabled ? 75 : null)}
            />
            {conversationBubbleWidthPercent !== null && (
              <div className="grid gap-1 text-xs">
                <label htmlFor="conversation-bubble-width-percent">
                  {localizeUi("settings.controls.conversationBubbleWidth.label")}
                </label>
                <div className="flex items-center gap-2">
                  <Slider
                    id="conversation-bubble-width-percent"
                    min={40}
                    max={100}
                    step={1}
                    value={conversationBubbleWidthPercent}
                    onChange={setConversationBubbleWidthPercent}
                    className="min-w-0 flex-1"
                  />
                  <output
                    htmlFor="conversation-bubble-width-percent"
                    className="w-12 text-right tabular-nums text-[var(--muted-foreground)]"
                  >
                    {conversationBubbleWidthPercent}%
                  </output>
                </div>
              </div>
            )}
          </div>
          <div className="grid gap-2">
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("conversation-message-box-width")}
              label={localizeUi("settings.controls.conversationMessageBoxWidth.enabled")}
              help={localizeUi("settings.controls.conversationMessageBoxWidth.help")}
              checked={conversationMessageBoxWidthPercent !== null}
              onChange={(enabled) => setConversationMessageBoxWidthPercent(enabled ? 75 : null)}
            />
            {conversationMessageBoxWidthPercent !== null && (
              <div className="grid gap-1 text-xs">
                <label htmlFor="conversation-message-box-width-percent">
                  {localizeUi("settings.controls.conversationMessageBoxWidth.label")}
                </label>
                <div className="flex items-center gap-2">
                  <Slider
                    id="conversation-message-box-width-percent"
                    min={40}
                    max={100}
                    step={1}
                    value={conversationMessageBoxWidthPercent}
                    onChange={setConversationMessageBoxWidthPercent}
                    className="min-w-0 flex-1"
                  />
                  <output
                    htmlFor="conversation-message-box-width-percent"
                    className="w-12 text-right tabular-nums text-[var(--muted-foreground)]"
                  >
                    {conversationMessageBoxWidthPercent}%
                  </output>
                </div>
              </div>
            )}
          </div>
          <div
            id={getSettingsControlAnchorId("conversation-avatar-shape")}
            className="flex scroll-mt-3 flex-col gap-2 rounded-lg border border-[var(--border)]/70 bg-[var(--secondary)]/25 p-3"
          >
            <div className="text-xs font-medium">
              {localizeUi("ui.panels.appearancesettings.conversationAvatarShape")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: "circle" as ConversationAvatarShape,
                    label: localizeUi("ui.panels.appearancesettings.circularAvatars"),
                    cornerClass: "rounded-full",
                  },
                  {
                    id: "square" as ConversationAvatarShape,
                    label: localizeUi("ui.panels.appearancesettings.squareAvatars"),
                    cornerClass: "rounded-[0.2rem]",
                  },
                ] as const
              ).map((option) => (
                <SettingsButton
                  key={option.id}
                  onClick={() => setConversationAvatarShape(option.id)}
                  aria-pressed={conversationAvatarShape === option.id}
                >
                  <span
                    className={cn("h-5 w-5 shrink-0 border border-current bg-[var(--accent)]", option.cornerClass)}
                    data-avatar-shape-preview={option.id}
                  />
                  {option.label}
                </SettingsButton>
              ))}
            </div>
          </div>
          <label
            id={getSettingsControlAnchorId("conversation-background-image-opacity")}
            className="flex flex-col gap-1 rounded-lg bg-[var(--secondary)]/45 p-3 ring-1 ring-[var(--border)]/70 scroll-mt-3"
          >
            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
              {localizeUi("settings.controls.conversationBackgroundImageOpacity.label")}
              <HelpTooltip text={localizeUi("settings.controls.conversationBackgroundImageOpacity.help")} />
            </span>
            <Slider
              aria-label={localizeUi("settings.controls.conversationBackgroundImageOpacity.label")}
              min={0}
              max={100}
              step={5}
              value={conversationBackgroundImageOpacity}
              onChange={setConversationBackgroundImageOpacity}
              className="min-w-0 flex-1"
              rowClassName="gap-3"
              readout={`${conversationBackgroundImageOpacity}%`}
            />
          </label>
          <SearchableSettingTarget
            controlId="conversation-gradient"
            className="flex flex-col gap-2 rounded-lg bg-[var(--secondary)]/45 p-3 ring-1 ring-[var(--border)]/70"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium">
                  {localizeUi("settings.controls.conversationGradient.label")}
                </span>
                <HelpTooltip text={localizeUi("settings.controls.conversationGradient.help")} />
              </div>
              {/* Scheme tabs */}
              <div className="flex gap-1">
                <SettingsButton
                  onClick={() => setActiveGradientScheme("dark")}
                  aria-pressed={activeGradientScheme === "dark"}
                >
                  {localizeUi("ui.panels.appearancesettings.dark")}
                </SettingsButton>
                <SettingsButton
                  onClick={() => setActiveGradientScheme("light")}
                  aria-pressed={activeGradientScheme === "light"}
                >
                  {localizeUi("ui.panels.appearancesettings.light")}
                </SettingsButton>
              </div>
            </div>
            {/* Preview */}
            <div
              className="h-16 rounded-lg ring-1 ring-[var(--border)]"
              style={{ background: `linear-gradient(135deg, ${currentGradient.from}, ${currentGradient.to})` }}
            />
            <div className="grid grid-cols-2 gap-3">
              <ColorField
                value={currentGradient.from}
                onChange={(color) => handleGradientColorInput("from", color)}
                label={localizeUi("ui.ui.colorpicker.editColorStop", { index: 1 })}
              />
              <ColorField
                value={currentGradient.to}
                onChange={(color) => handleGradientColorInput("to", color)}
                label={localizeUi("ui.ui.colorpicker.editColorStop", { index: 2 })}
              />
            </div>
            <SettingsButton
              onClick={() => {
                const defaults = DEFAULT_CONVO_GRADIENT[activeGradientScheme];
                commitConvoGradientField(activeGradientScheme, "from", defaults.from);
                commitConvoGradientField(activeGradientScheme, "to", defaults.to);
              }}
              className="self-start"
            >
              {localizeUi("ui.panels.imagestyleprofileseditor.reset")}{" "}
              {activeGradientScheme === "dark"
                ? localizeUi("ui.panels.appearancesettings.dark")
                : localizeUi("ui.panels.appearancesettings.light")}{" "}
              {localizeUi("ui.panels.appearancesettings.toDefault")}
            </SettingsButton>
          </SearchableSettingTarget>
        </div>
      </SettingsSection>
      <SettingsSection
        title={localizeUi("settings.sections.roleplayMessages.title")}
        icon={<Image size="0.875rem" />}
        {...getSettingsSectionAnchorProps("roleplay-messages")}
      >
        <div className="flex flex-col gap-3">
          <div id={getSettingsControlAnchorId("roleplay-chat-position")} className="grid scroll-mt-3 gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium">
              {localizeUi("settings.controls.roleplayChatPosition.label")}
              <HelpTooltip text={localizeUi("settings.controls.roleplayChatPosition.help")} />
            </span>
            <div
              role="group"
              aria-label={localizeUi("settings.controls.roleplayChatPosition.label")}
              className="grid grid-cols-3 gap-1"
            >
              {ROLEPLAY_CHAT_POSITIONS.map((position) => {
                // An unknown synced value shows as Center, which is how the chat treats it.
                const selected =
                  position ===
                  (ROLEPLAY_CHAT_POSITIONS.includes(roleplayChatPosition) ? roleplayChatPosition : "center");
                return (
                  <SettingsButton
                    key={position}
                    onClick={() => setRoleplayChatPosition(position)}
                    aria-pressed={selected}
                  >
                    {localizeUi(`settings.controls.roleplayChatPosition.${position}`)}
                  </SettingsButton>
                );
              })}
            </div>
          </div>
          <div id={getSettingsControlAnchorId("roleplay-chat-width")} className="grid scroll-mt-3 gap-2">
            <ToggleSetting
              label={localizeUi("settings.controls.roleplayChatWidth.enabled")}
              help={localizeUi("settings.controls.roleplayChatWidth.help")}
              checked={roleplayChatWidthPercent !== null}
              onChange={(enabled) => setRoleplayChatWidthPercent(enabled ? 75 : null)}
            />
            {roleplayChatWidthPercent !== null && (
              <div className="grid gap-1 text-xs">
                <label htmlFor="roleplay-chat-width-percent">
                  {localizeUi("settings.controls.roleplayChatWidth.label")}
                </label>
                <div className="flex items-center gap-2">
                  <Slider
                    id="roleplay-chat-width-percent"
                    min={40}
                    max={100}
                    step={1}
                    value={roleplayChatWidthPercent}
                    onChange={setRoleplayChatWidthPercent}
                    className="min-w-0 flex-1"
                  />
                  <output
                    htmlFor="roleplay-chat-width-percent"
                    className="w-12 text-right tabular-nums text-[var(--muted-foreground)]"
                  >
                    {roleplayChatWidthPercent}%
                  </output>
                </div>
              </div>
            )}
          </div>
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("roleplay-vn-display")}
            label={localizeUi("settings.roleplayVn.enabled")}
            help={localizeUi("settings.roleplayVn.help")}
            checked={activeRoleplayStyle === "visual-novel"}
            onChange={(enabled) => {
              const style = enabled ? "visual-novel" : "classic";
              setRoleplayDisplayStyle(style);
              if (appearanceChat?.mode === "roleplay")
                updateMeta.mutate({ id: appearanceChat.id, roleplayDisplayStyle: style });
            }}
          />
          {activeRoleplayStyle !== "visual-novel" && (
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("settings.inert.needsVisualNovel")}
            </p>
          )}
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("roleplay-vn-autoplay")}
            label={localizeUi("settings.roleplayVn.autoPlay")}
            help={localizeUi("settings.roleplayVn.autoPlayHelp")}
            checked={roleplayVnAutoPlay}
            onChange={setRoleplayVnAutoPlay}
          />
          <label
            id={getSettingsControlAnchorId("roleplay-vn-autoplay-delay")}
            className="flex scroll-mt-3 flex-col gap-2 text-xs"
          >
            <span>
              {localizeUi("settings.roleplayVn.autoPlayDelay")}{" "}
              {localizeUi("settings.units.secondsShort", { value: roleplayVnAutoPlayDelay / 1000 })}
            </span>
            <Slider
              min={200}
              max={10000}
              step={100}
              value={roleplayVnAutoPlayDelay}
              disabled={!roleplayVnAutoPlay}
              onChange={setRoleplayVnAutoPlayDelay}
              className="w-full disabled:cursor-not-allowed disabled:opacity-50"
            />
          </label>
          <div className="grid gap-3 rounded-lg border border-[var(--border)] p-3 sm:grid-cols-2">
            <label
              id={getSettingsControlAnchorId("roleplay-vn-portrait-scale")}
              className="flex scroll-mt-3 min-w-0 flex-col gap-2 text-xs"
            >
              <span>{localizeUi("ui.panels.appearancesettings.dialoguePortraitScale")}</span>
              <div className="flex min-h-11 items-center gap-2">
                <Slider
                  min={0.75}
                  max={1.75}
                  step={0.05}
                  value={roleplayVnPortraitScale}
                  onChange={setRoleplayVnPortraitScale}
                  className="min-w-0 flex-1"
                />
                <span className="w-10 text-right tabular-nums">{Math.round(roleplayVnPortraitScale * 100)}%</span>
              </div>
            </label>
            <label
              id={getSettingsControlAnchorId("roleplay-vn-sprite-scale")}
              className="flex scroll-mt-3 min-w-0 flex-col gap-2 text-xs"
            >
              <span>{localizeUi("ui.panels.appearancesettings.fullBodySpriteScale")}</span>
              <div className="flex min-h-11 items-center gap-2">
                <Slider
                  min={0.75}
                  max={2.75}
                  step={0.05}
                  value={roleplayVnSpriteScale}
                  onChange={setRoleplayVnSpriteScale}
                  className="min-w-0 flex-1"
                />
                <span className="w-10 text-right tabular-nums">{Math.round(roleplayVnSpriteScale * 100)}%</span>
              </div>
            </label>
          </div>
          <label
            id={getSettingsControlAnchorId("roleplay-message-opacity")}
            className="flex scroll-mt-3 flex-col gap-1"
          >
            <span className="text-[0.6875rem] font-medium">
              {localizeUi("ui.panels.appearancesettings.roleplayMessagesBackgroundOpacity")}
            </span>
            <Slider
              min={0}
              max={100}
              step={5}
              value={chatFontOpacity}
              onChange={setChatFontOpacity}
              className="flex-1"
              rowClassName="gap-3"
              readoutClassName="w-8"
              readout={`${chatFontOpacity}%`}
            />
            <SettingsButton
              onClick={() => setChatFontOpacity(90)}
              disabled={chatFontOpacity === 90}
              className="self-start"
            >
              {localizeUi("ui.panels.appearancesettings.resetOpacityToDefault")}
            </SettingsButton>
            <span className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("settings.controls.roleplayMessageOpacity.help")}
            </span>
          </label>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("roleplay-always-display-swipe-menu")}
            label={localizeUi("settings.controls.alwaysDisplaySwipeMenu.label")}
            checked={alwaysDisplayRoleplaySwipeMenu}
            onChange={setAlwaysDisplayRoleplaySwipeMenu}
            help={localizeUi("settings.controls.alwaysDisplaySwipeMenu.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("roleplay-reduced-paint-effects")}
            label={localizeUi("settings.controls.reducedPaintEffects.label")}
            checked={roleplayReducedPaintEffects}
            onChange={setRoleplayReducedPaintEffects}
            help={localizeUi("settings.controls.reducedPaintEffects.help")}
          />

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-roleplay-thinking-in-messages")}
            label={localizeUi("settings.controls.showRoleplayThinkingInMessages.label")}
            checked={showRoleplayThinkingInMessages}
            onChange={setShowRoleplayThinkingInMessages}
            help={localizeUi("settings.controls.showRoleplayThinkingInMessages.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("keep-roleplay-thinking-expanded")}
            label={localizeUi("settings.controls.keepRoleplayThinkingExpanded.label")}
            checked={keepRoleplayThinkingExpanded}
            onChange={setKeepRoleplayThinkingExpanded}
            disabled={!showRoleplayThinkingInMessages}
            help={localizeUi("settings.controls.keepRoleplayThinkingExpanded.help")}
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <Image size="0.75rem" className="text-[var(--muted-foreground)]" />
              <span className="text-xs font-medium">{localizeUi("ui.panels.appearancesettings.roleplayAvatars")}</span>
              <HelpTooltip
                text={localizeUi("ui.panels.appearancesettings.chooseHowAvatarsSitNextToRoleplayMessagesNone")}
              />
            </div>
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("scrollable-avatars")}
              label={localizeUi("settings.controls.scrollableAvatars.label")}
              checked={roleplayAvatarsScrollable}
              onChange={setRoleplayAvatarsScrollable}
              help={localizeUi("settings.controls.scrollableAvatars.help")}
            />
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("narrator-cycling-avatars")}
              label={localizeUi("settings.controls.narratorCyclingAvatars.label")}
              checked={roleplayNarratorAvatarCycling}
              onChange={setRoleplayNarratorAvatarCycling}
              help={localizeUi("settings.controls.narratorCyclingAvatars.help")}
            />
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("narrator-avatar-borders")}
              label={localizeUi("settings.controls.narratorAvatarBorders.label")}
              checked={roleplayNarratorAvatarBorders}
              onChange={setRoleplayNarratorAvatarBorders}
              help={localizeUi("settings.controls.narratorAvatarBorders.help")}
            />
            <div
              id={getSettingsControlAnchorId("roleplay-avatar-style")}
              className="grid scroll-mt-3 grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {ROLEPLAY_AVATAR_STYLE_OPTIONS.map((opt) => (
                <Button
                  key={opt.id}
                  aria-pressed={roleplayAvatarStyle === opt.id}
                  onClick={() => setRoleplayAvatarStyle(opt.id)}
                  variant="card"
                  className="text-xs"
                >
                  <div className="w-full overflow-hidden rounded-md bg-[var(--secondary)]/80 ring-1 ring-[var(--border)]/70">
                    {opt.id === "none" ? (
                      <div className="flex h-14 items-center px-3">
                        <div className="flex-1 rounded-2xl bg-black/25 px-3 py-2">
                          <div className="h-1.5 w-16 rounded-full bg-white/20" />
                          <div className="mt-1.5 h-1.5 w-24 rounded-full bg-white/12" />
                        </div>
                      </div>
                    ) : opt.id === "circles" ? (
                      <div className="flex h-14 items-center px-3">
                        <div className="relative flex-1 rounded-2xl rounded-tl-sm bg-black/25 px-3 py-2">
                          <div className="mari-settings-accent-dot absolute left-2 top-2 h-2.5 w-2.5 rounded-full shadow-[0_0_0_2px_rgba(255,255,255,0.16)]" />
                          <div className="ml-4 h-1.5 w-14 rounded-full bg-white/20" />
                          <div className="mt-1.5 ml-4 h-1.5 w-20 rounded-full bg-white/12" />
                        </div>
                      </div>
                    ) : opt.id === "rectangles" ? (
                      <div className="flex h-14 items-center px-3">
                        <div className="relative flex-1 rounded-2xl rounded-tl-sm bg-black/25 py-2 pl-8 pr-3">
                          <div className="mari-settings-portrait-preview absolute left-2 top-2 h-4 w-4 overflow-hidden rounded ring-1 ring-white/20">
                            <div className="h-full w-full bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.24),transparent_58%)]" />
                          </div>
                          <div className="h-1.5 w-14 rounded-full bg-white/20" />
                          <div className="mt-1.5 h-1.5 w-20 rounded-full bg-white/12" />
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-14 items-stretch overflow-hidden bg-black/25">
                        <div className="mari-settings-scene-preview relative flex w-[42%] shrink-0 items-end justify-center overflow-hidden">
                          <div className="absolute left-1/2 top-2 h-4 w-4 -translate-x-1/2 rounded-full bg-[var(--foreground)]/45 shadow-[0_0_12px_var(--foreground)]" />
                          <div className="h-8 w-8 rounded-t-full bg-[var(--background)]/35" />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[32%] backdrop-blur-[4px] [mask-image:linear-gradient(to_bottom,transparent_0%,rgba(0,0,0,0.25)_28%,rgba(0,0,0,0.8)_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,rgba(0,0,0,0.25)_28%,rgba(0,0,0,0.8)_100%)]" />
                          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,transparent_72%,var(--background)_100%)]" />
                        </div>
                        <div className="flex-1 px-3 py-2">
                          <div className="h-1.5 w-14 rounded-full bg-white/20" />
                          <div className="mt-1.5 h-1.5 w-20 rounded-full bg-white/12" />
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="font-semibold">{localizeUi(opt.label)}</span>
                </Button>
              ))}
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/45 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex h-20 w-full shrink-0 items-end justify-center gap-3 overflow-hidden rounded-md bg-black/30 p-2 ring-1 ring-[var(--border)]/70 sm:w-28">
                  {roleplayAvatarStyle === "none" ? (
                    <div
                      className="flex shrink-0 items-center justify-center rounded-md border border-dashed border-white/20 px-2 text-[0.625rem] font-medium text-white/35"
                      style={{
                        width: toPreviewRem(roleplayAvatarPreview.width),
                        height: toPreviewRem(roleplayAvatarPreview.height),
                      }}
                    >
                      {localizeUi("ui.panels.appearancesettings.noAvatars")}
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "mari-settings-portrait-preview shrink-0 border border-white/20 shadow-lg transition-all",
                        roleplayAvatarStyle === "circles"
                          ? "rounded-full"
                          : roleplayAvatarStyle === "rectangles"
                            ? "rounded-xl"
                            : "rounded-md",
                      )}
                      style={{
                        width: toPreviewRem(roleplayAvatarPreview.width),
                        height: toPreviewRem(roleplayAvatarPreview.height),
                      }}
                    />
                  )}
                  <div
                    className="mari-settings-scene-preview shrink-0 rounded-full border border-white/20 shadow-lg transition-all"
                    style={{
                      width: toPreviewRem(roleplaySpritePreview.width),
                      height: toPreviewRem(roleplaySpritePreview.height),
                    }}
                  />
                </div>
                <div className="grid min-w-0 flex-1 gap-3 sm:min-w-[9rem]">
                  <label
                    id={getSettingsControlAnchorId("roleplay-avatar-scale")}
                    className="flex scroll-mt-3 min-w-0 flex-col gap-1"
                  >
                    <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
                      {localizeUi("ui.panels.appearancesettings.messageAvatarScale")}
                    </span>
                    <Slider
                      min={0.75}
                      max={2.5}
                      step={0.05}
                      value={roleplayAvatarScale}
                      onChange={setRoleplayAvatarScale}
                      className="min-w-0 flex-1"
                      readout={`${Math.round(roleplayAvatarScale * 100)}%`}
                    />
                  </label>
                  <div
                    id={getSettingsControlAnchorId("roleplay-sprite-scale")}
                    className="flex scroll-mt-3 min-w-0 flex-col gap-1"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[var(--foreground)]">
                      <label htmlFor="roleplay-sprite-scale">
                        {localizeUi("ui.panels.appearancesettings.defaultSpriteScale")}
                      </label>
                      <HelpTooltip text={localizeUi("settings.controls.defaultSpriteScale.help")} />
                    </span>
                    <Slider
                      id="roleplay-sprite-scale"
                      min={0.5}
                      max={1.75}
                      step={0.05}
                      value={roleplaySpriteScale}
                      onChange={setRoleplaySpriteScale}
                      className="min-w-0 flex-1"
                      readout={`${Math.round(roleplaySpriteScale * 100)}%`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </SettingsSection>
      <SettingsSection
        title={localizeUi("settings.sections.gamePresentation.title")}
        icon={<ScrollText size="0.875rem" />}
        {...getSettingsSectionAnchorProps("game-presentation")}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <Image size="0.75rem" className="text-[var(--muted-foreground)]" />
              <span className="text-xs font-medium">{localizeUi("ui.panels.appearancesettings.gameVnArt")}</span>
              <HelpTooltip
                text={localizeUi("ui.panels.appearancesettings.scalesGameModeDialoguePortraitsSeparatelyFromTheCenter")}
              />
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/45 p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex h-20 w-full shrink-0 items-end justify-center gap-3 overflow-hidden rounded-md bg-black/30 p-2 ring-1 ring-[var(--border)]/70 sm:w-28">
                  <div
                    className="mari-settings-scene-preview shrink-0 rounded-lg border border-[var(--border)] shadow-lg transition-all"
                    style={{
                      width: toPreviewRem(gameAvatarPreview.width),
                      height: toPreviewRem(gameAvatarPreview.height),
                    }}
                  />
                  <div
                    className="mari-settings-portrait-preview shrink-0 rounded-full border border-white/20 shadow-lg transition-all"
                    style={{
                      width: toPreviewRem(gameFullBodyPreview.width),
                      height: toPreviewRem(gameFullBodyPreview.height),
                    }}
                  />
                </div>
                <div className="grid min-w-0 flex-1 gap-3 sm:min-w-[9rem]">
                  <label
                    id={getSettingsControlAnchorId("game-dialogue-portrait-scale")}
                    className="flex scroll-mt-3 min-w-0 flex-col gap-1"
                  >
                    <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
                      {localizeUi("ui.panels.appearancesettings.dialoguePortraitScale")}
                    </span>
                    <Slider
                      min={0.75}
                      max={1.75}
                      step={0.05}
                      value={gameAvatarScale}
                      onChange={setGameAvatarScale}
                      className="min-w-0 flex-1"
                      readout={`${Math.round(gameAvatarScale * 100)}%`}
                    />
                  </label>
                  <label
                    id={getSettingsControlAnchorId("game-full-body-sprite-scale")}
                    className="flex scroll-mt-3 min-w-0 flex-col gap-1"
                  >
                    <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
                      {localizeUi("ui.panels.appearancesettings.fullBodySpriteScale")}
                    </span>
                    <Slider
                      min={0.75}
                      max={2.75}
                      step={0.05}
                      value={gameFullBodySpriteScale}
                      onChange={setGameFullBodySpriteScale}
                      className="min-w-0 flex-1"
                      readout={`${Math.round(gameFullBodySpriteScale * 100)}%`}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <ScrollText size="0.75rem" className="text-[var(--muted-foreground)]" />
              <span className="text-xs font-medium">
                {localizeUi("ui.panels.appearancesettings.gameDialogueDisplay")}
              </span>
              <HelpTooltip
                text={localizeUi("ui.panels.appearancesettings.chooseWhetherGameModeUsesAClassicDialogueBox")}
              />
            </div>
            <div
              id={getSettingsControlAnchorId("game-dialogue-display")}
              className="grid scroll-mt-3 grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {GAME_DIALOGUE_DISPLAY_OPTIONS.map((opt) => (
                <Button
                  key={opt.id}
                  aria-pressed={gameDialogueDisplayMode === opt.id}
                  onClick={() => setGameDialogueDisplayMode(opt.id)}
                  variant="card"
                  className="text-xs"
                >
                  <span className="font-semibold">{localizeUi(opt.label)}</span>
                </Button>
              ))}
            </div>
          </div>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("game-text-effects")}
            label={localizeUi("settings.controls.gameTextEffects.label")}
            checked={gameTextEffectsEnabled}
            onChange={setGameTextEffectsEnabled}
            help={localizeUi("settings.controls.gameTextEffects.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("game-instant-text-reveal")}
            label={localizeUi("settings.controls.gameInstantText.label")}
            checked={gameInstantTextReveal}
            onChange={setGameInstantTextReveal}
            help={localizeUi("settings.controls.gameInstantText.help")}
          />

          {!gameInstantTextReveal && (
            <label
              id={getSettingsControlAnchorId("game-narration-speed")}
              className="flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1 transition-colors hover:bg-[var(--accent)]/50"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs">{localize("Game narration speed")}</span>
                <span className="text-xs tabular-nums text-[var(--muted-foreground)]">{gameTextSpeed}</span>
                <HelpTooltip text={localizeUi("settings.help.gameNarrationSpeed")} />
              </div>
              <Slider min={1} max={100} step={1} value={gameTextSpeed} onChange={setGameTextSpeed} className="w-full" />
              <div className="flex justify-between text-[0.625rem] text-[var(--muted-foreground)]">
                <span>{localize("Slow")}</span>
                <span>{localize("Fast")}</span>
              </div>
            </label>
          )}

          <label
            id={getSettingsControlAnchorId("game-auto-play-delay")}
            className="flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1 transition-colors hover:bg-[var(--accent)]/50"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{localize("Game auto-play segment delay")}</span>
              <span className="text-xs tabular-nums text-[var(--muted-foreground)]">
                {localizeUi("settings.units.secondsShort", {
                  value: new Intl.NumberFormat(localization.resolvedLanguage ?? localization.language, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(gameAutoPlayDelay / 1000),
                })}
              </span>
              <HelpTooltip text={localizeUi("settings.help.gameAutoPlaySegmentDelay")} />
            </div>
            <Slider
              min={200}
              max={5000}
              step={100}
              value={gameAutoPlayDelay}
              onChange={setGameAutoPlayDelay}
              className="w-full"
            />
            <div className="flex justify-between text-[0.625rem] text-[var(--muted-foreground)]">
              <span>{localizeUi("settings.common.short")}</span>
              <span>{localizeUi("settings.common.long")}</span>
            </div>
          </label>
        </div>
      </SettingsSection>
    </div>
  );
}

function GenerationsSettings() {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="flex flex-col gap-3">
      <OverallGenerationSettings />
      <StyleProfilesSettings />
      <ImageCanvasSettings />
      <VideoGenerationSettings />
      <SettingsSection
        title={localizeUi("settings.sections.promptOverrides.title")}
        icon={<ScrollText size="0.875rem" />}
        {...getSettingsSectionAnchorProps("prompt-overrides")}
      >
        <PromptOverridesEditor
          title={localizeUi("settings.prompts.video.title")}
          help={localizeUi("settings.prompts.video.help")}
          keys={VIDEO_PROMPT_TEMPLATE_KEYS}
          preferredKey="game.video"
        />
        <PromptOverridesEditor
          title={localizeUi("settings.prompts.image.title")}
          help={localizeUi("settings.prompts.image.help")}
          excludeKeys={VIDEO_PROMPT_TEMPLATE_KEYS}
          preferredKey="game.npcPortrait"
        />
      </SettingsSection>
    </div>
  );
}

function AddonsSettings() {
  const { data: extensionPolicy } = usePersonalExtensionPolicy();
  return (
    <div className="flex flex-col gap-3">
      <ExtensionRevisionHistorySettings {...getSettingsSectionAnchorProps("extension-history")} />
      <PersonalExtensionsSettings showExternal={extensionPolicy?.externalExtensionsEnabled === true} />
    </div>
  );
}

const THEME_PREVIEW_DEBOUNCE_MS = 300;

function ThemesSettings() {
  const { t: localizeUi } = useUiTranslation();
  const focusedSection = useContext(SettingsFocusContext);
  const { data: syncedThemes = [], isLoading } = useThemes();
  const createTheme = useCreateTheme();
  const updateTheme = useUpdateTheme();
  const deleteTheme = useDeleteTheme();
  const setActiveTheme = useSetActiveTheme();
  const activeCustomTheme = syncedThemes.find((theme) => theme.isActive) ?? null;
  const isSavingTheme = createTheme.isPending || updateTheme.isPending || setActiveTheme.isPending;

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null); // null = creating new
  const [themeName, setThemeName] = useState("");
  const [themeCss, setThemeCss] = useState("");
  const [livePreview, setLivePreview] = useState(true);

  // Replacing a dense app-level stylesheet invalidates styles across the full
  // document. Keep typing immediate and apply only the settled preview instead
  // of forcing that work for every character entered.
  useEffect(() => {
    const previewStyleId = "marinara-css-editor-preview";
    const existingStyle = document.getElementById(previewStyleId) as HTMLStyleElement | null;

    if (!editorOpen || !livePreview || (focusedSection && focusedSection !== "theme-library")) {
      existingStyle?.remove();
      return;
    }

    const style = existingStyle ?? document.createElement("style");
    if (!existingStyle) {
      style.id = previewStyleId;
      document.head.appendChild(style);
    }

    const previewTimeout = window.setTimeout(() => {
      style.textContent = sanitizeAppCss(themeCss);
      // Keep the preview after the active-theme injector's saved CSS.
      document.head.appendChild(style);
    }, THEME_PREVIEW_DEBOUNCE_MS);

    return () => window.clearTimeout(previewTimeout);
  }, [editorOpen, focusedSection, livePreview, themeCss]);

  useEffect(
    () => () => {
      document.getElementById("marinara-css-editor-preview")?.remove();
    },
    [],
  );

  const openNewTheme = useCallback(() => {
    setEditingId(null);
    setThemeName("");
    setThemeCss(CSS_TEMPLATE);
    setEditorOpen(true);
  }, []);

  const openEditTheme = useCallback((theme: Theme) => {
    setEditingId(theme.id);
    setThemeName(theme.name);
    setThemeCss(normalizeThemeCss(theme.css));
    setEditorOpen(true);
  }, []);

  const handleSave = useCallback(async () => {
    try {
      const name = themeName.trim() || localizeUi("ui.panels.themessettings.untitledTheme");
      const css = normalizeThemeCss(themeCss);
      if (editingId) {
        await updateTheme.mutateAsync({ id: editingId, name, css });
        toast.success(localizeUi("ui.panels.themessettings.themeValue1Updated", { value1: name }));
      } else {
        const theme = await createTheme.mutateAsync({
          name,
          css,
          installedAt: new Date().toISOString(),
        });
        await setActiveTheme.mutateAsync(theme.id);
        toast.success(localizeUi("ui.panels.themessettings.themeValue1SavedAndActivated", { value1: name }));
      }
      setEditorOpen(false);
    } catch (err) {
      console.error("[ThemesSettings] Failed to save theme:", err);
      toast.error(localizeUi("ui.panels.themessettings.failedToSaveThemeCheckTheBrowserConsoleFor"));
    }
  }, [createTheme, editingId, setActiveTheme, themeCss, themeName, updateTheme, localizeUi]);

  const handleImportThemeFile = async (file: File) => {
    try {
      const text = await file.text();
      const latestThemes = await api.get<Theme[]>("/themes");
      let workingThemes = [...latestThemes];
      let imported = 0;
      let skipped = 0;
      let failed = 0;
      const skipMessages: string[] = [];
      const failureMessages: string[] = [];

      const recordSkippedTheme = (message: string) => {
        skipped++;
        skipMessages.push(message);
      };

      if (file.name.endsWith(".json")) {
        const parsed = parseThemeJsonWithControlCharFallback(text);
        const entries = getFolderImportEntries(parsed, ["themes"]);
        for (const [index, entry] of entries.entries()) {
          const source = getFolderManifestConfig(entry);
          if (!source || typeof source !== "object" || Array.isArray(source)) {
            recordSkippedTheme(localizeUi("ui.panels.themessettings.entryNotATheme", { number: index + 1 }));
            continue;
          }
          const record = source as Record<string, unknown>;
          const importedThemeName =
            typeof record.name === "string" && record.name.trim()
              ? record.name.trim()
              : file.name.replace(/\.json$/i, "");
          if (typeof record.css !== "string") {
            recordSkippedTheme(localizeUi("ui.panels.themessettings.themeMissingCss", { name: importedThemeName }));
            continue;
          }
          const importedThemeCss = normalizeThemeCss(record.css);
          if (!importedThemeCss.trim()) {
            recordSkippedTheme(localizeUi("ui.panels.themessettings.themeEmptyCss", { name: importedThemeName }));
            continue;
          }
          const duplicate = findDuplicateTheme(workingThemes, importedThemeName, importedThemeCss);
          if (duplicate) {
            recordSkippedTheme(localizeUi("ui.panels.themessettings.themeAlreadyAdded", { name: importedThemeName }));
            continue;
          }
          try {
            const created = await createTheme.mutateAsync({
              name: importedThemeName,
              css: importedThemeCss,
              installedAt: new Date().toISOString(),
            });
            workingThemes = [created, ...workingThemes];
            imported++;
          } catch (err) {
            failed++;
            failureMessages.push(
              err instanceof Error
                ? localizeUi("ui.panels.themessettings.themeFailedWithReason", {
                    name: importedThemeName,
                    reason: err.message,
                  })
                : localizeUi("ui.panels.themessettings.themeFailed", { name: importedThemeName }),
            );
            console.warn("[ThemesSettings] Failed to import theme entry:", importedThemeName, err);
          }
        }
      } else {
        const importedThemeName = file.name.replace(/\.css$/, "");
        const importedThemeCss = normalizeThemeCss(text);
        const duplicate = findDuplicateTheme(workingThemes, importedThemeName, importedThemeCss);
        if (duplicate) {
          recordSkippedTheme(localizeUi("ui.panels.themessettings.themeAlreadyAdded", { name: importedThemeName }));
        } else {
          await createTheme.mutateAsync({
            name: importedThemeName,
            css: importedThemeCss,
            installedAt: new Date().toISOString(),
          });
          imported++;
        }
      }

      if (imported > 0 || skipped > 0 || failed > 0) {
        const summary = [
          imported > 0 ? localizeUi("ui.panels.themessettings.importedCount", { count: imported }) : null,
          skipped > 0 ? localizeUi("ui.panels.themessettings.skippedCount", { count: skipped }) : null,
          failed > 0 ? localizeUi("ui.panels.themessettings.failedCount", { count: failed }) : null,
        ].filter(Boolean);
        const message = localizeUi("ui.panels.themessettings.themeImportSummary", { summary: summary.join(", ") });
        const description = [...failureMessages, ...skipMessages].slice(0, 3).join(" ");
        if (failed > 0) toast.warning(message, { description, duration: 12_000 });
        else if (skipped > 0) toast.warning(message, { description, duration: 12_000 });
        else toast.success(message);
      } else {
        toast.error(localizeUi("ui.panels.themessettings.noValidThemesFoundInFile"));
      }
    } catch (err) {
      console.error("[ThemesSettings] Failed to import theme:", err);
      toast.error(
        err instanceof SyntaxError
          ? localizeUi("ui.panels.themessettings.failedToImportThemeTheJsonCouldNotBe")
          : getPrivilegedActionErrorMessage(
              err,
              localizeUi("ui.panels.themessettings.failedToImportThemeEnsureValidFile"),
            ),
      );
    }
  };
  // CSS Editor View
  if (editorOpen) {
    return (
      <SettingsTopic sectionId="theme-library" className="flex flex-col gap-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <IconButton
              onClick={() => setEditorOpen(false)}
              label={localizeUi("settings.actions.closeThemeEditor")}
              size="icon"
            >
              <X size="0.75rem" />
            </IconButton>
            <span className="text-xs font-semibold">
              {editingId
                ? localizeUi("ui.panels.themessettings.editTheme")
                : localizeUi("ui.panels.themessettings.newTheme")}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <SettingsButton
              onClick={() => setLivePreview(!livePreview)}
              aria-pressed={livePreview}
              title={
                livePreview
                  ? localizeUi("ui.panels.themessettings.disableLivePreview")
                  : localizeUi("ui.panels.themessettings.enableLivePreview")
              }
            >
              {livePreview ? <Eye size="0.75rem" /> : <EyeOff size="0.75rem" />}
              {localizeUi("settings.notifications.customSound.actions.preview")}
            </SettingsButton>
            <SettingsButton onClick={handleSave} disabled={isSavingTheme} variant="primary">
              {isSavingTheme ? <Spinner size="sm" /> : <Save size="0.75rem" />}
              {isSavingTheme
                ? localizeUi("ui.noodle.stageprofileform.saving")
                : localizeUi("ui.noodle.noodlehome.save")}
            </SettingsButton>
          </div>
        </div>

        {/* Theme name */}
        <input
          type="text"
          value={themeName}
          onChange={(e) => setThemeName(e.target.value)}
          placeholder={localizeUi("settings.placeholders.themeName")}
          className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]/50"
        />

        {/* CSS textarea */}
        <textarea
          value={themeCss}
          onChange={(e) => setThemeCss(e.target.value)}
          spellCheck={false}
          className="min-h-[22.5rem] resize-y rounded-lg border border-[var(--border)] bg-[var(--marinara-editor-control-bg)] p-3 font-mono text-[0.6875rem] leading-relaxed text-[var(--marinara-editor-text)] outline-none transition-colors focus:border-[var(--primary)]/50 placeholder:text-[var(--marinara-editor-muted)]"
          placeholder={localizeUi("settings.placeholders.themeCss")}
        />

        {/* Quick reference */}
        <details className="group rounded-lg bg-[var(--secondary)]/50 ring-1 ring-[var(--border)]">
          <summary className="cursor-pointer px-3 py-2 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]">
            {localizeUi("ui.panels.themessettings.cssVariableReference")}
          </summary>
          <div className="border-t border-[var(--border)] px-3 py-2 font-mono text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            <p className="mb-2">
              <Trans
                i18nKey="ui.panels.themessettings.cssAndJsonThemes"
                components={{
                  variables: (
                    <>
                      {[
                        "--background",
                        "--primary",
                        "--marinara-app-accent-solid",
                        "--marinara-theme-accent-pulse",
                        "--marinara-chat-chrome-accent",
                        "--marinara-chat-chrome-accent-gradient",
                        "--marinara-chat-chrome-surface-bg",
                      ].map((name, index) => (
                        <React.Fragment key={name}>
                          {index > 0 && ", "}
                          <code className="rounded bg-[var(--secondary)] px-1">{name}</code>
                        </React.Fragment>
                      ))}
                    </>
                  ),
                  json: <code className="rounded bg-[var(--secondary)] px-1">{'{ "name": "...", "css": "..." }'}</code>,
                }}
              />
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              <span>{localizeUi("ui.panels.themessettings.background")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.pageBackground")}</span>
              <span>{localizeUi("ui.panels.themessettings.foreground")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.mainText")}</span>
              <span>{localizeUi("ui.panels.themessettings.primary")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.accentButtons")}</span>
              <span>{localizeUi("ui.panels.themessettings.primaryForeground")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.textOnPrimary")}</span>
              <span>{localizeUi("ui.panels.themessettings.secondary")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.cardsInputs")}</span>
              <span>{localizeUi("ui.panels.themessettings.card")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.cardBackground")}</span>
              <span>{localizeUi("ui.panels.themessettings.border")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.borders")}</span>
              <span>{localizeUi("ui.panels.themessettings.mutedForeground")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.dimmedText")}</span>
              <span>{localizeUi("ui.panels.themessettings.sidebar")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.sidebarBg")}</span>
              <span>{localizeUi("ui.panels.themessettings.sidebarBorder")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.sidebarBorder_26eaad1")}</span>
              <span>{localizeUi("ui.panels.themessettings.marinaraShellEdgeBorder")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.leftRightShellEdge")}</span>
              <span>{localizeUi("ui.panels.themessettings.destructive")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.errorDelete")}</span>
              <span>{localizeUi("ui.panels.themessettings.popover")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.dropdownBg")}</span>
              <span>{localizeUi("ui.panels.themessettings.accent")}</span>
              <span className="text-white/40">{localizeUi("ui.panels.themessettings.hoverHighlights")}</span>
            </div>
          </div>
        </details>
      </SettingsTopic>
    );
  }

  // Theme List View
  return (
    <SettingsSection
      title={localizeUi("settings.sections.themeLibrary.title")}
      icon={<Palette size="0.875rem" />}
      {...getSettingsSectionAnchorProps("theme-library")}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <SettingsButton onClick={openNewTheme} className="flex-1">
            <Plus size="0.75rem" />
            {localizeUi("ui.panels.themessettings.createTheme")}
          </SettingsButton>
          <SettingsButton
            onClick={() => {
              pickFiles({
                accept: ".css,.json",
                onSelect: (files) => {
                  const file = files[0];
                  if (file) void handleImportThemeFile(file);
                },
              });
            }}
            className="flex-1"
          >
            <Download size="0.75rem" />
            {localizeUi("ui.panels.themessettings.importFile")}
          </SettingsButton>
        </div>

        {/* Active theme: None option */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium">{localizeUi("ui.panels.themessettings.installedThemes")}</span>
            <HelpTooltip text={localizeUi("ui.panels.themessettings.createOrImportCustomCssThemesThemesSyncAcross")} />
          </div>
          <button
            onClick={() =>
              setActiveTheme.mutate(null, {
                onError: (err) => {
                  console.error("[ThemesSettings] Failed to reset active theme:", err);
                  toast.error(localizeUi("ui.panels.themessettings.failedToResetTheActiveTheme"));
                },
              })
            }
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-xs transition-all",
              activeCustomTheme === null
                ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/30"
                : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
            )}
          >
            <Palette size="0.75rem" className="mari-chrome-accent-icon" />
            {localizeUi("ui.panels.themessettings.defaultTheme")}
            {activeCustomTheme === null && <Check size="0.75rem" className="mari-chrome-accent-icon ml-auto" />}
          </button>

          {/* Custom theme list */}
          {syncedThemes.map((t) => (
            <div
              key={t.id}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-2 text-xs transition-all",
                activeCustomTheme?.id === t.id
                  ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/30"
                  : "bg-[var(--secondary)] text-[var(--secondary-foreground)] hover:bg-[var(--accent)]",
              )}
            >
              <button
                onClick={() =>
                  setActiveTheme.mutate(t.id, {
                    onError: (err) => {
                      console.error("[ThemesSettings] Failed to activate theme:", err);
                      toast.error(localizeUi("ui.panels.themessettings.failedToActivateTheme"));
                    },
                  })
                }
                className="flex flex-1 items-center gap-2 min-w-0"
              >
                <FileCode2 size="0.75rem" className="mari-chrome-accent-icon shrink-0" />
                <span className="mari-chrome-text truncate">{t.name}</span>
                {activeCustomTheme?.id === t.id && (
                  <Check size="0.75rem" className="mari-chrome-accent-icon shrink-0" />
                )}
              </button>
              <IconButton
                onClick={() => openEditTheme(t)}
                size="icon"
                label={localizeUi("settings.actions.editThemeCss")}
              >
                <Code size="0.75rem" />
              </IconButton>
              <IconButton
                onClick={() => {
                  downloadJsonFile(
                    {
                      kind: "marinara.theme-folder",
                      version: 1,
                      exportedAt: new Date().toISOString(),
                      folderName: "Themes",
                      themes: [
                        createFolderEntry({
                          folderName: "Themes",
                          itemName: t.name,
                          itemKind: "marinara.theme",
                          config: { name: t.name, css: t.css },
                          fallbackName: "theme",
                        }),
                      ],
                    },
                    `${sanitizeExportFilenamePart(t.name, "theme")}.json`,
                  );
                }}
                size="icon"
                label={localizeUi("settings.actions.exportTheme")}
              >
                <Upload size="0.75rem" />
              </IconButton>
              <IconButton
                onClick={() => {
                  void (async () => {
                    const confirmed = await showConfirmDialog({
                      title: localizeUi("ui.panels.themessettings.deleteTheme"),
                      message: localizeUi(
                        "ui.panels.themessettings.deleteValue1ThisPermanentlyRemovesTheSavedThemeCss",
                        { value1: t.name },
                      ),
                      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                      tone: "destructive",
                    });
                    if (!confirmed) return;
                    try {
                      await deleteTheme.mutateAsync(t.id);
                      toast.success(localizeUi("ui.panels.themessettings.themeValue1Removed", { value1: t.name }));
                    } catch (err) {
                      console.error("[ThemesSettings] Failed to remove theme:", err);
                      toast.error(localizeUi("ui.panels.themessettings.failedToRemoveTheme"));
                    }
                  })();
                }}
                variant="danger"
                size="icon"
                label={localizeUi("settings.actions.removeTheme")}
              >
                <Trash2 size="0.75rem" />
              </IconButton>
            </div>
          ))}

          {isLoading && syncedThemes.length === 0 && (
            <p className="mari-chrome-text-muted py-2 text-center text-[0.625rem]">
              {localizeUi("ui.panels.themessettings.loadingSyncedThemes")}
            </p>
          )}

          {!isLoading && syncedThemes.length === 0 && (
            <p className="mari-chrome-text-muted py-2 text-center text-[0.625rem]">
              {localizeUi("ui.panels.themessettings.noSyncedCustomThemesYetCreateOneOrImport")}
            </p>
          )}
        </div>

        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("settings.themes.importedInactive")}
        </p>
      </div>
    </SettingsSection>
  );
}

const CSS_TEMPLATE = `/* ═══════════════════════════════════════
   My Custom Theme
   ═══════════════════════════════════════ */

:root {
  /* ── Core Colors ── */
  /* --background: #0a0a0f; */
  /* --foreground: #e4e4e7; */
  /* --primary: #a78bfa; */
  /* --primary-foreground: #fff; */
  /* --marinara-app-accent-solid: var(--primary); */
  /* --marinara-app-accent-gradient: linear-gradient(90deg, var(--marinara-app-accent-solid), color-mix(in srgb, var(--marinara-app-accent-solid) 76%, var(--foreground) 24%), var(--marinara-app-accent-solid)); */
  /* --marinara-theme-accent-pulse: enabled; */
  /* --marinara-theme-accent-pulse-source: #a78bfa; */

  /* ── Surface Colors ── */
  /* --card: #111118; */
  /* --secondary: #1a1a24; */
  /* --accent: #252534; */
  /* --popover: #111118; */

  /* ── Borders ── */
  /* --border: #27272a; */
  /* --sidebar-border: #27272a; */
  /* --marinara-shell-edge-border: color-mix(in srgb, var(--primary) 14%, var(--background) 86%); */

  /* ── Text ── */
  /* --muted-foreground: #71717a; */

  /* ── Sidebar ── */
  /* --sidebar: #0c0c12; */

  /* ── Shared Chat / Roleplay / Game Chrome ── */
  /* --marinara-chat-chrome-accent: var(--marinara-app-accent-solid); */
  /* --marinara-chat-chrome-accent-gradient: var(--marinara-app-accent-gradient); */
  /* --marinara-chat-chrome-text: var(--foreground); Non-action chrome copy. */
  /* --marinara-chat-chrome-button-text-base: var(--marinara-chat-chrome-accent); */
  /* --marinara-chat-chrome-highlight-text-base: var(--marinara-chat-chrome-accent); */
  /* --marinara-chat-chrome-surface-bg: var(--card); */
  /* --marinara-chat-chrome-surface-bg-hover: color-mix(in srgb, var(--marinara-chat-chrome-surface-bg) 92%, var(--foreground) 8%); */
  /* --marinara-chat-chrome-surface-bg-active: color-mix(in srgb, var(--marinara-chat-chrome-surface-bg) 88%, var(--foreground) 12%); */
  /* --marinara-chat-chrome-button-bg: var(--marinara-chat-chrome-surface-bg); */
  /* --marinara-chat-chrome-button-bg-hover: color-mix(in srgb, var(--marinara-chat-chrome-surface-bg-hover) 90%, var(--marinara-chat-chrome-accent) 10%); */
  /* --marinara-chat-chrome-button-bg-active: color-mix(in srgb, var(--marinara-chat-chrome-surface-bg-active) 84%, var(--marinara-chat-chrome-accent) 16%); */
  /* --marinara-chat-chrome-button-border: color-mix(in srgb, var(--marinara-chat-chrome-accent) 12%, transparent); */
  /* --marinara-chat-chrome-button-border-hover: color-mix(in srgb, var(--marinara-chat-chrome-accent) 20%, transparent); */
  /* --marinara-chat-chrome-button-border-active: color-mix(in srgb, var(--marinara-chat-chrome-accent) 24%, transparent); */
  /* --marinara-chat-chrome-button-text: color-mix(in srgb, var(--marinara-chat-chrome-button-text-base) 64%, transparent); */
  /* --marinara-chat-chrome-button-text-hover: color-mix(in srgb, var(--marinara-chat-chrome-button-text-base) 92%, transparent); */
  /* --marinara-chat-chrome-button-text-active: color-mix(in srgb, var(--marinara-chat-chrome-button-text-base) 96%, transparent); */
  /* --marinara-chat-chrome-panel-bg: var(--marinara-chat-chrome-button-bg); */
  /* --marinara-chat-chrome-panel-border: color-mix(in srgb, var(--marinara-chat-chrome-accent) 16%, transparent); */
  /* --marinara-chat-chrome-panel-divider: color-mix(in srgb, var(--marinara-chat-chrome-accent) 13%, transparent); */
  /* --marinara-chat-chrome-panel-text: color-mix(in srgb, var(--marinara-chat-chrome-text) 90%, transparent); */
  /* --marinara-chat-chrome-panel-title: color-mix(in srgb, var(--marinara-chat-chrome-text) 96%, transparent); */
  /* --marinara-chat-chrome-panel-muted: color-mix(in srgb, var(--marinara-chat-chrome-text) 58%, transparent); */
  /* --marinara-chat-chrome-highlight-bg: color-mix(in srgb, var(--marinara-chat-chrome-accent) 9%, transparent); */
  /* --marinara-chat-chrome-highlight-bg-hover: color-mix(in srgb, var(--marinara-chat-chrome-accent) 13%, transparent); */
  /* --marinara-chat-chrome-highlight-text: color-mix(in srgb, var(--marinara-chat-chrome-highlight-text-base) 94%, transparent); */
  /* --marinara-chat-chrome-input-bg: var(--marinara-chat-chrome-surface-bg); */

  /* ── Chat windows and drawers (Chat Settings and its sections) ── */
  /* --mari-window-bg: var(--marinara-chat-chrome-panel-bg); */
  /* --mari-window-border: var(--marinara-chat-chrome-panel-border); */
  /* --mari-window-radius: calc(var(--radius) + 0.25rem); */
  /* --mari-window-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.4); */
  /* --mari-window-header-bg: transparent; */
  /* --mari-drawer-border: var(--border); */
  /* --mari-drawer-header-bg-hover: color-mix(in oklab, var(--accent) 50%, transparent); */

  /* ── Menus, pickers, pop-ups and help bubbles (unset, they use --mari-window-*, then these) ── */
  /* --mari-menu-bg: var(--marinara-chat-chrome-panel-bg); */
  /* --mari-menu-text: var(--foreground); */
  /* --mari-menu-border: var(--marinara-chat-chrome-panel-border); */
  /* --mari-menu-radius: calc(var(--radius) + 0.25rem); */
  /* --mari-menu-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.4); */
  /* --mari-menu-backdrop-filter: blur(12px); */
  /* --mari-menu-tint: var(--primary); */ /* with Tint menus with the accent color on */
}

/* Uncomment and edit the variables above.
   You can also target shared chrome directly:
   .marinara-chat-toolbar-button { border-radius: 0.5rem; }
   .marinara-chat-popover { box-shadow: 0 1rem 3rem rgba(0, 0, 0, 0.4); }
   [data-window="chat-settings"] .mari-window__header { background: rgb(0 0 0 / 0.2); }

   You can also add any custom CSS below: */
`;

function parseThemeJsonWithControlCharFallback(text: string) {
  try {
    return JSON.parse(text) as unknown;
  } catch (parseErr) {
    try {
      const sanitized = text.replace(/"([^"\\]|\\.)*"/g, (match) =>
        match.replace(/\r/g, "").replace(/\n/g, "\\n").replace(/\t/g, "\\t"),
      );
      return JSON.parse(sanitized) as unknown;
    } catch {
      throw parseErr;
    }
  }
}

type ProfileImportStats = {
  characters?: number;
  personas?: number;
  lorebooks?: number;
  presets?: number;
  agents?: number;
  themes?: number;
  chats?: number;
  messages?: number;
  connections?: number;
  customTools?: number;
  mariInstructions?: number;
  personalExtensions?: number;
  files?: number;
};

type ProfileImportProgressData = {
  phase: string;
  label: string;
  completedItems: number;
  totalItems: number;
  imported?: ProfileImportStats;
};

type ProfileImportProgressState = {
  status: "reading" | "preview" | "starting" | "running" | "success" | "error";
  label: string;
  completedItems: number;
  totalItems: number;
  startedAt: number;
  elapsedSeconds: number;
  imported?: ProfileImportStats;
  warnings?: ProfileImportWarning[];
  /** Said in place of the summary when that did not arrive. */
  note?: string;
  error?: string;
};

type ProfileImportStreamEvent =
  | { type: "started"; data?: { label?: string; totalItems?: number } }
  | { type: "progress"; data?: ProfileImportProgressData }
  | {
      type: "done";
      data?: {
        success?: boolean;
        imported?: ProfileImportStats;
        warnings?: ProfileImportWarning[];
        error?: string;
        message?: string;
      };
    }
  | { type: "error"; data?: string | { error?: string; message?: string } };

type ProfileImportPreviewResult = {
  success?: boolean;
  preview?: boolean;
  imported?: ProfileImportStats;
  warnings?: ProfileImportWarning[];
  previewToken?: string;
  /** False for profiles from much older versions, which only add items and save no safety copy. */
  undoable?: boolean;
  /** True when "Keep my current versions" applies; older profiles always add next to existing items. */
  keepsExisting?: boolean;
  error?: string;
  message?: string;
};

function formatProfileImportDuration(seconds: number) {
  const safeSeconds = Math.max(0, Math.round(seconds));
  if (safeSeconds < 60) return `${safeSeconds}s`;
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return remainingSeconds ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
}

function estimateProfileImportRemainingSeconds(progress: ProfileImportProgressState) {
  if (progress.status !== "running" || progress.completedItems <= 0 || progress.totalItems <= progress.completedItems) {
    return null;
  }
  const secondsPerItem = progress.elapsedSeconds / progress.completedItems;
  return Math.max(1, Math.round(secondsPerItem * (progress.totalItems - progress.completedItems)));
}

function getProfileImportPercent(progress: ProfileImportProgressState) {
  if (progress.status === "success") return 100;
  if (progress.status === "preview") return 0;
  if (progress.totalItems <= 0) return progress.status === "running" ? 8 : 0;
  const percent = Math.round((progress.completedItems / progress.totalItems) * 100);
  return Math.min(99, Math.max(progress.status === "running" ? 8 : 0, percent));
}

function formatProfileImportStats(stats: ProfileImportStats | undefined, localizeUi: TFunction) {
  if (!stats) return "";
  const entries: Array<[number | undefined, string]> = [
    [stats.characters, "ui.panels.importsettings.count.characters"],
    [stats.personas, "ui.panels.importsettings.count.personas"],
    [stats.lorebooks, "ui.panels.importsettings.count.lorebooks"],
    [stats.presets, "ui.panels.importsettings.count.presets"],
    [stats.agents, "ui.panels.importsettings.count.agents"],
    [stats.themes, "ui.panels.importsettings.count.themes"],
    [stats.chats, "ui.panels.importsettings.count.chats"],
    [stats.messages, "ui.panels.importsettings.count.messages"],
    [stats.connections, "ui.panels.importsettings.count.connections"],
    [stats.customTools, "ui.panels.importsettings.count.customTools"],
    [stats.mariInstructions, "ui.panels.importsettings.count.mariMemories"],
    [stats.personalExtensions, "ui.panels.importsettings.count.personalExtensions"],
    [stats.files, "ui.panels.importsettings.count.files"],
  ];
  return entries
    .filter(([count]) => typeof count === "number" && count > 0)
    .map(([count, countKey]) => localizeUi(countKey, { count }))
    .join(", ");
}

function getProfileImportItemCount(stats?: ProfileImportStats) {
  if (!stats) return 0;
  const counts: Array<number | undefined> = [
    stats.characters,
    stats.personas,
    stats.lorebooks,
    stats.presets,
    stats.agents,
    stats.themes,
    stats.chats,
    stats.messages,
    stats.connections,
    stats.customTools,
    stats.mariInstructions,
    stats.personalExtensions,
    stats.files,
  ];
  return counts.reduce<number>((total, count) => total + (typeof count === "number" && count > 0 ? count : 0), 0);
}

function getProfileImportWarningCopy(localizeUi: TFunction): ProfileImportWarningCopy {
  return {
    missingAssetSummary: (count) => localizeUi("ui.panels.importsettings.profileImportMissingAssets", { count }),
    skippedAssetSummary: (count) => localizeUi("ui.panels.importsettings.profileImportSkippedAssets", { count }),
    securityWarningSummary: (count) => localizeUi("ui.panels.importsettings.profileImportSecurityWarnings", { count }),
    missingLabel: localizeUi("ui.panels.importsettings.profileImportMissingLabel"),
    skippedLabel: localizeUi("ui.panels.importsettings.profileImportSkippedLabel"),
    additionalPaths: (count) => localizeUi("ui.panels.importsettings.profileImportAdditionalPaths", { count }),
    additionalMessages: (count) => localizeUi("ui.panels.importsettings.profileImportAdditionalMessages", { count }),
  };
}

/** The Engine's own word that an import or undo failed. After any other error, it may still have finished. */
class ProfileImportAnswerError extends Error {}

/**
 * The error for an import or undo that got a failure in place of its stream. The Engine refuses in JSON. Something else,
 * or a 502 to 504, is from what stands before it, a proxy or the phone app, and leaves open what the Engine did.
 */
async function profileImportRefusal(res: Response, refusal?: (reply: unknown) => string | null) {
  const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
  const message =
    refusal?.(data) ??
    data?.message ??
    data?.error ??
    res.statusText ??
    translate("ui.panels.importbutton.unknownError");
  const fromEngine = data && ![502, 503, 504].includes(res.status);
  return fromEngine ? new ProfileImportAnswerError(message) : new Error(message);
}

function getProfileImportErrorMessage(data: unknown) {
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    const record = data as { message?: unknown; error?: unknown };
    if (typeof record.message === "string") return record.message;
    if (typeof record.error === "string") return record.error;
  }
  return translate("ui.panels.importbutton.unknownError");
}

function formatProfileImportConfirmationMessage(preview: ProfileImportPreviewResult, localizeUi: TFunction) {
  const warnings = normalizeProfileImportWarnings(preview.warnings);
  const found = formatProfileImportStats(preview.imported, localizeUi);
  const warningCopy = getProfileImportWarningCopy(localizeUi);
  const warningDetail =
    warnings.length > 0
      ? `${formatProfileImportWarningSummary(warnings, warningCopy)} ${formatProfileImportWarningDetails(warnings, warningCopy)}`
      : "";
  const effect = preview.keepsExisting
    ? localizeUi("ui.panels.importsettings.profileImportKeepWarning")
    : preview.undoable === false
      ? localizeUi("ui.panels.importsettings.profileImportAddOnlyWarning")
      : localizeUi("ui.panels.importsettings.profileImportReplaceWarning");
  const foundLine = found
    ? localizeUi("ui.panels.importsettings.profileImportFound", { found })
    : localizeUi("ui.panels.importsettings.profileImportFoundNothing");
  return [foundLine, warningDetail, effect].filter(Boolean).join("\n");
}

async function isZipFile(file: File) {
  if (file.size < 2) return false;
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b;
}

async function* readProfileImportStream(res: Response): AsyncGenerator<ProfileImportStreamEvent> {
  if (!res.body) throw new Error(translate("ui.panels.importsettings.profileImportNoStream"));
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      try {
        yield JSON.parse(line.slice(6)) as ProfileImportStreamEvent;
      } catch {
        /* ignore malformed progress chunks */
      }
    }
  }
}

function ProfileImportSettings() {
  const { t: localizeUi } = useUiTranslation();
  const profileImportWarningCopy = getProfileImportWarningCopy(localizeUi);
  const qc = useQueryClient();
  const [profileImportProgress, setProfileImportProgress] = useState<ProfileImportProgressState | null>(null);
  const [profileUndoRunning, setProfileUndoRunning] = useState(false);
  const [profileKeepExisting, setProfileKeepExisting] = useState(false);
  const profileImportBusy =
    profileImportProgress?.status === "reading" ||
    profileImportProgress?.status === "preview" ||
    profileImportProgress?.status === "starting" ||
    profileImportProgress?.status === "running";

  useEffect(() => {
    if (!profileImportBusy) return;
    const timer = window.setInterval(() => {
      setProfileImportProgress((current) =>
        current &&
        (current.status === "reading" ||
          current.status === "preview" ||
          current.status === "starting" ||
          current.status === "running")
          ? { ...current, elapsedSeconds: Math.floor((Date.now() - current.startedAt) / 1000) }
          : current,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [profileImportBusy]);

  const handleProfileImport = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    // Read once, so the preview and the import use the same mode.
    const keepQuery = profileKeepExisting ? "keepExisting=true" : "";
    let previewToken: string | undefined;
    let sent = false;
    let undoOfferBefore: ProfileImportUndoOffer | null = null;
    const releaseProfilePreview = async () => {
      if (!previewToken) return;
      const token = previewToken;
      previewToken = undefined;
      await api.raw(`/backup/import-profile-preview/${encodeURIComponent(token)}`, { method: "DELETE" }).catch(() => {
        // The server drops kept previews when it shuts down.
      });
    };
    const startedAt = Date.now();
    const makeImportBody = (isZip: boolean, text: string): BodyInit => {
      if (!isZip) return text;
      const form = new FormData();
      form.append("file", file, file.name);
      return form;
    };
    setProfileImportProgress({
      status: "reading",
      label: localizeUi("ui.panels.importsettings.readingProfileFile"),
      completedItems: 0,
      totalItems: 1,
      startedAt,
      elapsedSeconds: 0,
    });
    try {
      if (!isPrivateConnection()) {
        throw new Error(localizeUi("ui.panels.importsettings.profileImportRequiresHttps"));
      }
      const isZip = await isZipFile(file);
      if (RUNS_ON_PHONE && !isZip && file.size > PHONE_PROFILE_JSON_LIMIT_BYTES) {
        throw new Error(
          localizeUi("ui.panels.importsettings.profileImportJsonTooLargeForPhone", {
            limit: PHONE_PROFILE_JSON_LIMIT_BYTES / 1024 / 1024,
          }),
        );
      }
      let profileText = "";
      if (!isZip) {
        profileText = await file.text();
        const envelope = JSON.parse(profileText) as { type?: string };
        if (envelope.type !== "marinara_profile") {
          setProfileImportProgress({
            status: "error",
            label: localizeUi("ui.panels.importsettings.profileImportFailed"),
            completedItems: 0,
            totalItems: 1,
            startedAt,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            error: localizeUi("ui.panels.importsettings.notAValidProfileExportFile"),
          });
          toast.error(localizeUi("ui.panels.importsettings.notAValidProfileExportFile"));
          return;
        }
      }

      setProfileImportProgress((current) =>
        current
          ? {
              ...current,
              status: "preview",
              label: isZip
                ? localizeUi("ui.panels.importsettings.scanningProfileArchive")
                : localizeUi("ui.panels.importsettings.scanningProfileFile"),
              elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            }
          : current,
      );
      const previewRes = await api.raw(`/backup/import-profile?preview=true${keepQuery ? `&${keepQuery}` : ""}`, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: makeImportBody(isZip, profileText),
      });
      if (!previewRes.ok) {
        const data = (await previewRes.json().catch(() => ({}))) as { error?: string; message?: string };
        throw new Error(
          data.message ?? data.error ?? previewRes.statusText ?? localizeUi("ui.panels.importbutton.unknownError"),
        );
      }
      const preview = (await previewRes.json()) as ProfileImportPreviewResult;
      if (preview.success === false) {
        throw new Error(preview.message ?? preview.error ?? localizeUi("ui.panels.importbutton.unknownError"));
      }
      previewToken = preview.previewToken;
      const previewWarnings = normalizeProfileImportWarnings(preview.warnings);
      const previewTotalItems = Math.max(1, getProfileImportItemCount(preview.imported));
      setProfileImportProgress({
        status: "preview",
        label: localizeUi("ui.panels.importsettings.reviewProfileImport"),
        completedItems: 0,
        totalItems: previewTotalItems,
        startedAt,
        elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
        imported: preview.imported,
        warnings: previewWarnings,
      });

      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.panels.importsettings.importProfile"),
        message: formatProfileImportConfirmationMessage(preview, localizeUi),
        confirmLabel: localizeUi("ui.chat.chatbranchselector.import"),
        cancelLabel: localizeUi("ui.dialogs.cancel"),
        tone: "destructive",
      });
      if (!confirmed) {
        await releaseProfilePreview();
        setProfileImportProgress(null);
        return;
      }

      if (!isZip) {
        // Re-parse the cached text after the confirmation boundary so malformed
        // JSON still reports as a profile-file error before we start streaming.
        const envelope = JSON.parse(profileText) as { type?: string };
        if (envelope.type !== "marinara_profile") {
          setProfileImportProgress({
            status: "error",
            label: localizeUi("ui.panels.importsettings.profileImportFailed"),
            completedItems: 0,
            totalItems: 1,
            startedAt,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            error: localizeUi("ui.panels.importsettings.notAValidProfileExportFile"),
          });
          toast.error(localizeUi("ui.panels.importsettings.notAValidProfileExportFile"));
          return;
        }
      }
      setProfileImportProgress((current) =>
        current
          ? {
              ...current,
              status: "starting",
              label: previewToken
                ? localizeUi("ui.panels.importsettings.startingProfileImport")
                : isZip
                  ? localizeUi("ui.panels.importsettings.uploadingProfileArchive")
                  : localizeUi("ui.panels.importsettings.startingProfileImport"),
              elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            }
          : current,
      );
      // An import that only adds items saves no safety copy, so there is nothing to tell it by later.
      if (preview.undoable !== false) undoOfferBefore = await askProfileImportUndoOffer(qc);
      sent = true;
      const res = await api.raw(`/backup/import-profile${keepQuery ? `?${keepQuery}` : ""}`, {
        method: "POST",
        headers: {
          Accept: "text/event-stream",
          ...(previewToken ? { "X-Profile-Preview-Token": previewToken } : {}),
        },
        body: previewToken ? undefined : makeImportBody(isZip, profileText),
      });
      if (!res.ok) throw await profileImportRefusal(res);
      await followProfileImportStream(res, startedAt, false);
      previewToken = undefined;
    } catch (err) {
      await releaseProfilePreview();
      const lost = sent ? await askAboutLostProfileImport(err, undoOfferBefore, false) : null;
      if (lost === "finished") return showProfileImportFinished(startedAt, false);
      const reason =
        err instanceof SyntaxError
          ? localizeUi("ui.panels.importsettings.profileImportNotValidFile")
          : withLostProfileImportAdvice(
              err instanceof Error ? err.message : localizeUi("ui.panels.importsettings.networkOrServerError"),
              lost,
            );
      setProfileImportProgress({
        status: "error",
        label: localizeUi("ui.panels.importsettings.profileImportFailed"),
        completedItems: 0,
        totalItems: 1,
        startedAt,
        elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
        error: reason,
      });
      toast.error(localizeUi("ui.panels.importsettings.profileImportFailedValue", { value: reason }));
      refreshAfterFailedImport(lost);
    }
  };

  /**
   * For an error without the Engine's word: the page waits and asks what became of the import or undo. Null when the
   * Engine did answer.
   */
  const askAboutLostProfileImport = async (err: unknown, before: ProfileImportUndoOffer | null, undo: boolean) => {
    if (err instanceof ProfileImportAnswerError) return null;
    setProfileImportProgress(
      (current) =>
        current && {
          ...current,
          status: "running",
          label: localizeUi("ui.panels.importsettings.profileImportConnectionLost"),
        },
    );
    return findLostProfileImport(qc, before, undo);
  };
  const withLostProfileImportAdvice = (message: string, lost: "failed" | "unknown" | null) =>
    lost === "unknown"
      ? `${message.replace(/[.\s]+$/u, "")}. ${localizeUi("ui.panels.importsettings.profileImportMayHaveFinished")}`
      : message;

  /**
   * A failed import can still have replaced or cleared the safety copy. One that may have finished asks the person to
   * check their data, so the page shows what is there now.
   */
  const refreshAfterFailedImport = (lost: "failed" | "unknown" | null) => {
    void qc.invalidateQueries(lost === "unknown" ? undefined : { queryKey: backupKeys.importProfileUndo() });
  };

  /** Shows an import or undo as finished; without `result` when its summary did not arrive. */
  const showProfileImportFinished = (
    startedAt: number,
    undo: boolean,
    result?: { imported?: ProfileImportStats; warnings?: ProfileImportWarning[] },
  ) => {
    qc.invalidateQueries();
    const imported = result?.imported;
    const warnings = normalizeProfileImportWarnings(result?.warnings);
    const summary = formatProfileImportStats(imported, localizeUi);
    // Undo's confirmation already said what stays switched off.
    const note = result || undo ? undefined : localizeUi("ui.panels.importsettings.profileImportSummaryLost");
    setProfileImportProgress((current) => {
      const totalItems = Math.max(1, current?.totalItems ?? 1);
      return {
        status: "success",
        label: undo
          ? localizeUi("ui.panels.importsettings.undoLastImportComplete")
          : warnings.length > 0
            ? localizeUi("ui.panels.importsettings.profileImportCompleteWithWarnings")
            : localizeUi("ui.panels.importsettings.profileImportComplete"),
        completedItems: totalItems,
        totalItems,
        startedAt,
        elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
        imported,
        warnings,
        note,
      };
    });
    if (note) {
      toast.warning(note);
      return;
    }
    // Undo's warnings repeat what its confirmation said stays switched off; they stay listed below.
    if (warnings.length > 0 && !undo) {
      const warningSummary = formatProfileImportWarningSummary(warnings, profileImportWarningCopy);
      toast.warning(
        summary
          ? localizeUi("ui.panels.importsettings.importedValue1Value2", {
              value1: summary,
              value2: warningSummary,
            })
          : warningSummary,
      );
    } else {
      toast.success(
        undo
          ? localizeUi("ui.panels.importsettings.undoLastImportComplete")
          : summary
            ? localizeUi("ui.panels.importsettings.importedValue1", { value1: summary })
            : localizeUi("ui.panels.importsettings.profileImported"),
      );
    }
  };

  /** Follows an import's progress stream until the Engine says it finished or failed; throws when it does not say so. */
  const followProfileImportStream = async (res: Response, startedAt: number, undo: boolean) => {
    for await (const event of readProfileImportStream(res)) {
      if (event.type === "started") {
        setProfileImportProgress((current) => ({
          status: "running",
          label: undo
            ? localizeUi("ui.panels.importsettings.undoingLastImport")
            : (event.data?.label ?? localizeUi("ui.panels.importsettings.profileImportStarted")),
          completedItems: 0,
          totalItems: Math.max(1, event.data?.totalItems ?? current?.totalItems ?? 1),
          startedAt,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
        }));
        continue;
      }
      if (event.type === "progress" && event.data) {
        setProfileImportProgress((current) => ({
          status: "running",
          label: undo
            ? localizeUi("ui.panels.importsettings.undoingLastImport")
            : event.data?.phase === "safety-copy"
              ? localizeUi("ui.panels.importsettings.savingSafetyCopy")
              : (event.data?.label ?? localizeUi("ui.panels.importsettings.importingProfile")),
          completedItems: event.data?.completedItems ?? current?.completedItems ?? 0,
          totalItems: Math.max(1, event.data?.totalItems ?? current?.totalItems ?? 1),
          startedAt,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
          imported: event.data?.imported,
        }));
        continue;
      }
      if (event.type === "error") {
        throw new ProfileImportAnswerError(getProfileImportErrorMessage(event.data));
      }
      if (event.type === "done") {
        if (event.data?.success === false) {
          throw new ProfileImportAnswerError(
            event.data.error ?? event.data.message ?? localizeUi("ui.panels.importbutton.unknownError"),
          );
        }
        // Nothing follows, so a connection that breaks now takes nothing away.
        return showProfileImportFinished(startedAt, undo, event.data ?? {});
      }
    }
    throw new Error(localizeUi("ui.panels.importsettings.profileImportStreamClosed"));
  };

  const undoOffer = useProfileImportUndoOffer().data;
  // A copy can exist without the record Undo needs; it can still be deleted to free its space.
  const safetyCopySavedAt = undoOffer?.savedAt;
  const undoSavedAt = undoOffer?.available ? safetyCopySavedAt : undefined;
  const lastImportUnfinished = undoOffer?.unfinished === true;
  /** Undo and Delete name the copy their dialog showed; the server refuses when it is no longer the newest. */
  const undoUrl = `/backup/import-profile/undo?copy=${encodeURIComponent(undoOffer?.copy ?? "")}`;
  /** Why the server refused Undo or Delete, in the person's language; null for any other failure. */
  const safetyCopyRefusal = (reply: unknown) => {
    const code = isJsonRecord(reply) ? reply.code : undefined;
    if (code === "PROFILE_IMPORT_RUNNING") return localizeUi("ui.panels.importsettings.profileImportStillRunning");
    if (code === "SAFETY_COPY_CHANGED") return localizeUi("ui.panels.importsettings.safetyCopyChanged");
    return null;
  };
  const handleUndoProfileImport = async () => {
    if (!undoSavedAt) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.panels.importsettings.undoLastImport"),
      message: localizeUi("ui.panels.importsettings.undoLastImportConfirm", {
        savedAt: new Date(undoSavedAt).toLocaleString(uiLocale()),
      }),
      confirmLabel: localizeUi("ui.panels.importsettings.undoLastImport"),
      cancelLabel: localizeUi("ui.panels.importsettings.cancel"),
      tone: "destructive",
    });
    if (!confirmed) return;
    const startedAt = Date.now();
    setProfileUndoRunning(true);
    setProfileImportProgress({
      status: "starting",
      label: localizeUi("ui.panels.importsettings.undoingLastImport"),
      completedItems: 0,
      totalItems: 1,
      startedAt,
      elapsedSeconds: 0,
    });
    // The copy the person confirmed must still be the one on offer, or its absence later says nothing about this undo.
    const offered = await askProfileImportUndoOffer(qc);
    const undoOfferBefore = offered?.copy === undoOffer?.copy ? offered : null;
    try {
      const res = await api.raw(undoUrl, {
        method: "POST",
        headers: { Accept: "text/event-stream" },
      });
      if (!res.ok) throw await profileImportRefusal(res, safetyCopyRefusal);
      await followProfileImportStream(res, startedAt, true);
    } catch (err) {
      const lost = await askAboutLostProfileImport(err, undoOfferBefore, true);
      if (lost === "finished") return showProfileImportFinished(startedAt, true);
      const message = withLostProfileImportAdvice(
        err instanceof Error ? err.message : localizeUi("ui.panels.importsettings.networkOrServerError"),
        lost,
      );
      setProfileImportProgress({
        status: "error",
        label: localizeUi("ui.panels.importsettings.undoLastImportFailed"),
        completedItems: 0,
        totalItems: 1,
        startedAt,
        elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
        error: message,
      });
      toast.error(localizeUi("ui.panels.importsettings.undoLastImportFailedValue", { value: message }));
      refreshAfterFailedImport(lost);
    } finally {
      setProfileUndoRunning(false);
    }
  };
  const handleDeleteSafetyCopy = async () => {
    if (!safetyCopySavedAt) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.panels.importsettings.deleteSafetyCopy"),
      message: localizeUi(
        lastImportUnfinished
          ? "ui.panels.importsettings.deleteUnfinishedSafetyCopyConfirm"
          : "ui.panels.importsettings.deleteSafetyCopyConfirm",
        { savedAt: new Date(safetyCopySavedAt).toLocaleString(uiLocale()) },
      ),
      confirmLabel: localizeUi("ui.panels.importsettings.deleteSafetyCopy"),
      cancelLabel: localizeUi("ui.panels.importsettings.cancel"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      // The dialog above said what an import that did not finish loses; the server deletes that copy only if it did.
      await api.delete(lastImportUnfinished ? `${undoUrl}&unfinished=true` : undoUrl);
      toast.success(localizeUi("ui.panels.importsettings.deleteSafetyCopyComplete"));
    } catch (err) {
      const refusal = err instanceof ApiError ? safetyCopyRefusal(err.payload) : null;
      const message =
        refusal ?? (err instanceof Error ? err.message : localizeUi("ui.panels.importsettings.networkOrServerError"));
      toast.error(localizeUi("ui.panels.importsettings.deleteSafetyCopyFailedValue", { value: message }));
    } finally {
      void qc.invalidateQueries({ queryKey: backupKeys.importProfileUndo() });
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <ToggleSetting
        label={localizeUi("ui.panels.importsettings.keepCurrentVersions")}
        checked={profileKeepExisting}
        onChange={setProfileKeepExisting}
        help={localizeUi("ui.panels.importsettings.keepCurrentVersionsHelp")}
        disabled={profileImportBusy}
      />
      <SettingsPrimaryButton
        onClick={() =>
          pickFiles({
            accept: ".json,.zip,application/json,application/zip",
            onSelect: (files) => void handleProfileImport(files),
          })
        }
        disabled={profileImportBusy}
        className="w-full"
      >
        {profileImportBusy && !profileUndoRunning ? <Spinner size="sm" /> : <Download size="0.8125rem" />}
        {profileImportBusy && !profileUndoRunning
          ? profileImportProgress?.status === "reading" || profileImportProgress?.status === "preview"
            ? localizeUi("ui.panels.importsettings.scanningProfile")
            : localizeUi("ui.panels.importsettings.importingProfile")
          : localizeUi("ui.panels.importsettings.importProfileJsonZip")}
      </SettingsPrimaryButton>
      {safetyCopySavedAt && (
        <div className="flex flex-col gap-1">
          {lastImportUnfinished && (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--marinara-app-accent-solid)]/30 bg-[var(--marinara-app-accent-solid)]/10 px-3 py-2 text-xs text-[var(--marinara-app-accent-solid)]">
              <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{localizeUi("ui.panels.importsettings.lastImportUnfinished")}</span>
            </div>
          )}
          {undoSavedAt && (
            <SettingsButton
              onClick={() => void handleUndoProfileImport()}
              disabled={profileImportBusy}
              className="w-full"
            >
              {profileUndoRunning ? <Spinner size="sm" /> : <RotateCcw size="0.8125rem" />}
              {profileUndoRunning
                ? localizeUi("ui.panels.importsettings.undoingLastImport")
                : localizeUi("ui.panels.importsettings.undoLastImport")}
            </SettingsButton>
          )}
          <SettingsButton
            onClick={() => void handleDeleteSafetyCopy()}
            disabled={profileImportBusy}
            variant="danger"
            className="w-full"
          >
            <Trash2 size="0.8125rem" />
            {localizeUi("ui.panels.importsettings.deleteSafetyCopy")}
          </SettingsButton>
          <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.importsettings.undoLastImportSavedAt", {
              savedAt: new Date(safetyCopySavedAt).toLocaleString(uiLocale()),
            })}
          </span>
        </div>
      )}

      {profileImportProgress && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex flex-col gap-2 rounded-lg border px-3 py-2 text-xs",
            profileImportProgress.status === "error" ||
              (profileImportProgress.status === "success" && profileImportProgress.warnings?.length)
              ? "border-[var(--marinara-app-accent-solid)]/30 bg-[var(--marinara-app-accent-solid)]/10 text-[var(--marinara-app-accent-solid)]"
              : "border-[var(--border)] bg-[var(--secondary)] text-[var(--foreground)]",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {profileImportProgress.status === "success" && profileImportProgress.warnings?.length ? (
                <AlertTriangle size="0.875rem" className="shrink-0" />
              ) : profileImportProgress.status === "success" ? (
                <Check size="0.875rem" className="shrink-0" />
              ) : profileImportProgress.status === "error" ? (
                <AlertTriangle size="0.875rem" className="shrink-0" />
              ) : (
                <Spinner size="sm" className="shrink-0 text-[var(--primary)]" />
              )}
              <span className="truncate font-medium">{profileImportProgress.label}</span>
            </div>
            <span className="shrink-0 text-[0.6875rem] text-[var(--muted-foreground)]">
              {formatProfileImportDuration(profileImportProgress.elapsedSeconds)}
            </span>
          </div>

          {profileImportProgress.status !== "error" && (
            <>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                <div
                  className="h-full rounded-full bg-[var(--marinara-app-accent-solid)] transition-all duration-300"
                  style={{ width: `${getProfileImportPercent(profileImportProgress)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
                <span>
                  {localizeUi("ui.panels.importsettings.itemsDone", {
                    completed: profileImportProgress.completedItems,
                    count: profileImportProgress.totalItems,
                  })}
                </span>
                {estimateProfileImportRemainingSeconds(profileImportProgress) !== null && (
                  <span>
                    {localizeUi("ui.panels.importsettings.eta")}{" "}
                    {formatProfileImportDuration(estimateProfileImportRemainingSeconds(profileImportProgress) ?? 0)}
                  </span>
                )}
              </div>
              {formatProfileImportStats(profileImportProgress.imported, localizeUi) && (
                <div className="text-[0.6875rem] text-[var(--muted-foreground)]">
                  {profileImportProgress.status === "preview"
                    ? localizeUi("ui.panels.importsettings.found")
                    : localizeUi("ui.panels.importsettings.importedSoFar")}
                  : {formatProfileImportStats(profileImportProgress.imported, localizeUi)}
                </div>
              )}
              {profileImportProgress.warnings?.length ? (
                <div className="rounded-md border border-[var(--marinara-app-accent-solid)]/30 bg-[var(--marinara-app-accent-solid)]/10 px-2 py-1.5 text-[0.6875rem] text-[var(--marinara-app-accent-solid)]">
                  <div className="font-medium">
                    {formatProfileImportWarningSummary(profileImportProgress.warnings, profileImportWarningCopy)}
                  </div>
                  {formatProfileImportWarningDetails(profileImportProgress.warnings, profileImportWarningCopy) && (
                    <div className="mt-0.5 break-words">
                      {formatProfileImportWarningDetails(profileImportProgress.warnings, profileImportWarningCopy)}
                    </div>
                  )}
                </div>
              ) : null}
              {profileImportProgress.note && <div className="text-[0.6875rem]">{profileImportProgress.note}</div>}
            </>
          )}

          {profileImportProgress.status === "error" && profileImportProgress.error && (
            <div className="text-[0.6875rem]">{profileImportProgress.error}</div>
          )}
        </div>
      )}
    </div>
  );
}

function ImportSettings() {
  const { t: localizeUi } = useUiTranslation();
  const openModal = useUIStore((s) => s.openModal);
  const qc = useQueryClient();
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);

  return (
    <div className="flex flex-col gap-3">
      <BackupRestoreSettings />
      <GameAssetsSettings />

      <SettingsSection
        title={localizeUi("settings.sections.sillyTavernImport.title")}

        icon={<FolderOpen size="0.875rem" />}
        {...getSettingsSectionAnchorProps("sillytavern-import")}
      >
        <div className="flex flex-col gap-2.5">
          {!RUNS_ON_PHONE && (
            <SettingsPrimaryButton onClick={() => openModal("st-bulk-import")} className="w-full">
              <Download size="0.8125rem" />
              {localizeUi("ui.panels.importsettings.importFromSillytavernFolder")}
            </SettingsPrimaryButton>
          )}

          <div className="flex flex-col gap-2">
            {/* Character, preset and lorebook open the same windows as their own Import buttons, with the same
                choices, report and list refresh. The chat file imports here and opens. */}
            <SettingsButton onClick={() => openModal("import-character")}>
              {localizeUi("settings.transfer.importCharacter")}
            </SettingsButton>
            <ImportButton
              label={localizeUi("settings.transfer.importChat")}
              accept=".jsonl"
              endpoint="/import/st-chat"
              onImported={(data: { chatId?: string; messagesImported?: number; importNotes?: STChatImportNote[] }) => {
                // The same toast as the chat list's import: what came along (Author's Note, persona, hidden
                // messages) and what didn't.
                const notes = describeChatImportNotes(data.importNotes, localizeUi);
                toast.success(
                  localizeUi("ui.layout.chatsidebar.importedMessages", { count: data.messagesImported ?? 0 }),
                  notes.length > 0 ? { description: notes.join(" "), duration: 8000 } : undefined,
                );
                qc.invalidateQueries({ queryKey: chatKeys.list() });
                if (data.chatId) setActiveChatId(data.chatId);
              }}
            />
            <SettingsButton onClick={() => openModal("import-preset")}>
              {localizeUi("settings.transfer.importPreset")}
            </SettingsButton>
            <SettingsButton onClick={() => openModal("import-lorebook")}>
              {localizeUi("settings.transfer.importLorebook")}
            </SettingsButton>
          </div>
        </div>
      </SettingsSection>

      <StorageOptimizationSettings />
    </div>
  );
}

/** A file picker that posts one SillyTavern chat file (multipart) and hands the reply to `onImported`. */
function ImportButton({
  label,
  accept,
  endpoint,
  onImported,
}: {
  label: string;
  accept: string;
  endpoint: string;
  onImported?: (data: any) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const formData = new FormData();
      formData.append("file", file);
      const data = await api.upload<{ success?: boolean; error?: string }>(endpoint, formData);
      if (data.success) {
        if (onImported) {
          onImported(data);
        } else {
          toast.success(localizeUi("ui.panels.importbutton.importedSuccessfully"));
        }
      } else {
        toast.error(
          localizeUi("ui.panels.importbutton.importFailedValue1", {
            value1: data.error ?? localizeUi("ui.panels.importbutton.unknownError"),
          }),
        );
      }
    } catch (error) {
      toast.error(
        error instanceof ApiError && error.message
          ? localizeUi("ui.panels.importbutton.importFailedValue1", { value1: error.message })
          : localizeUi("chat.branches.importFailed"),
      );
    }
    e.target.value = "";
  };

  return (
    <label className={cn(SETTINGS_BUTTON_CLASS, "cursor-pointer")}>
      {label}
      <input type="file" accept={accept} onChange={handleImport} className="hidden" />
    </label>
  );
}

function ManualUpdateCommand({ command }: { command: string }) {
  const { t: localizeUi } = useUiTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    const didCopy = await copyToClipboard(command);
    setCopied(didCopy);
    if (!didCopy) toast.error(localizeUi("ui.panels.manualupdatecommand.couldNotCopyTheUpdateCommand"));
  }, [command, localizeUi]);

  return (
    <div
      data-component="SettingsPanel.ManualUpdateCommand"
      className="min-w-0 rounded-md bg-[var(--background)]/70 p-2 ring-1 ring-[var(--border)]"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.manualupdatecommand.manualUpdate")}
        </span>
        <SettingsButton onClick={() => void handleCopy()} aria-label={localizeUi("settings.actions.copyUpdateCommand")}>
          {copied ? <Check size="0.75rem" /> : <Copy size="0.75rem" />}
          {copied ? localizeUi("ui.panels.manualupdatecommand.copied") : localizeUi("lorebook.editor.batch.copy")}
        </SettingsButton>
      </div>
      <code className="block max-w-full overflow-x-auto whitespace-pre rounded bg-[var(--background)] px-2 py-1.5 font-mono text-[0.625rem] leading-relaxed text-[var(--foreground)]">
        {command}
      </code>
    </div>
  );
}

function BackupRestoreSettings() {
  const { t: localizeUi } = useUiTranslation();
  const [exportProfileDialogOpen, setExportProfileDialogOpen] = useState(false);
  type ProfileExportFormat = "native" | "compatible" | "zip";
  const prepareProfileExport = async (format: ProfileExportFormat): Promise<PreparedDownload | null> => {
    const file = await prepareDownload(`/backup/export-profile/start?format=${format}`);
    if (!file) throw new Error(localizeUi("settings.transfer.exportProfile.timedOut"));
    if (format === "native" && file.code === "PROFILE_EXPORT_JSON_TOO_LARGE" && file.fallbackFormat === "zip") {
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.panels.advancedsettings.exportProfileAsZip"),
        message: file.error ?? "",
        confirmLabel: localizeUi("ui.panels.advancedsettings.exportZip"),
        cancelLabel: localizeUi("ui.dialogs.cancel"),
      });
      return confirmed ? prepareProfileExport("zip") : null;
    }
    if (file.code === "PROFILE_EXPORT_TOO_LARGE") {
      throw new Error(localizeUi("settings.transfer.exportProfile.tooManyFiles"));
    }
    if (file.status === "handed-over") {
      toast.info(localizeUi("settings.transfer.downloadStartedElsewhere"));
      return null;
    }
    if (!file.downloadUrl) {
      throw new Error(file.error || localizeUi("ui.panels.advancedsettings.failedToExportProfile"));
    }
    return file;
  };
  const exportProfile = useMutation({
    mutationKey: backupKeys.exportProfile(),
    // The Engine may run on this device, where it answers without a network.
    networkMode: "always",
    mutationFn: async (format: ProfileExportFormat) => {
      const file = await prepareProfileExport(format);
      if (!file?.downloadUrl) return;
      await savePreparedFile(file.downloadUrl, file.filename);
      toast.success(localizeUi("settings.transfer.exportProfile.downloadStarted"));
    },
    onError: (error) => toastError(error, localizeUi("ui.panels.advancedsettings.failedToExportProfile")),
  });
  // The export goes on when the panel closes, and the button still says so when it opens again.
  const exportingProfile = useIsMutating({ mutationKey: backupKeys.exportProfile() }) > 0;
  const handleExportProfileChoice = (format: ExportFormatChoice) => {
    if (format === "compatible-png") return;
    setExportProfileDialogOpen(false);
    exportProfile.mutate(format);
  };
  const qc = useQueryClient();
  const [creatingBackup, setCreatingBackup] = useState(false);
  /**
   * Prepare a full backup, then hand its finished stream directly to the browser.
   * Keeping the archive out of a page-held Blob lets Safari and memory-limited
   * mobile browsers save large backups through their normal download handling.
   */
  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const status = await prepareDownload("/backup/download/start");
      if (!status) throw new Error(localizeUi("ui.panels.advancedsettings.backupPreparationTimedOut"));
      if (status.status === "failed") {
        throw new Error(status.error || localizeUi("ui.panels.advancedsettings.failedToCreateBackup"));
      }
      if (status.status === "handed-over") {
        toast.info(localizeUi("settings.transfer.downloadStartedElsewhere"));
        return;
      }
      if (!status.downloadUrl) {
        throw new Error(localizeUi("ui.panels.advancedsettings.failedToCreateBackup"));
      }
      await savePreparedFile(status.downloadUrl, status.filename);
      toast.success(localizeUi("ui.panels.advancedsettings.backupDownloadStarted"));
      qc.invalidateQueries({ queryKey: backupKeys.all });
    } catch (err) {
      toastError(err, localizeUi("ui.panels.advancedsettings.failedToCreateBackup"));
    } finally {
      setCreatingBackup(false);
    }
  };
  const { data: backups } = useQuery<{ name: string; createdAt: string; path: string }[]>({
    queryKey: backupKeys.all,
    queryFn: () => api.get("/backup"),
  });
  type AutomaticBackupFrequency = "daily" | "weekly" | "monthly";
  type AutomaticBackupSettings = {
    enabled: boolean;
    frequency: AutomaticBackupFrequency;
    retentionCount: number;
    lastBackupAt: string | null;
    lastError: string | null;
    nextBackupAt: string | null;
    backupExists: boolean;
  };
  const automaticBackupQuery = useQuery<AutomaticBackupSettings>({
    queryKey: backupKeys.automatic(),
    queryFn: () => api.get("/backup/automatic"),
    refetchInterval: (query) => (query.state.data?.enabled ? 30_000 : false),
  });
  const automaticBackupMutation = useMutation({
    mutationFn: (settings: Pick<AutomaticBackupSettings, "enabled" | "frequency" | "retentionCount">) =>
      api.put<AutomaticBackupSettings>("/backup/automatic", settings),
    onSuccess: (settings) => {
      qc.setQueryData(backupKeys.automatic(), settings);
      toast.success(localizeUi("ui.panels.advancedsettings.automaticBackupSettingsSaved"));
    },
    onError: (error) => {
      toastError(error, localizeUi("ui.panels.advancedsettings.failedToSaveAutomaticBackupSettings"));
    },
  });
  const updateAutomaticBackup = (
    patch: Partial<Pick<AutomaticBackupSettings, "enabled" | "frequency" | "retentionCount">>,
  ) => {
    const current = automaticBackupQuery.data;
    if (!current) return;
    automaticBackupMutation.mutate({
      enabled: patch.enabled ?? current.enabled,
      frequency: patch.frequency ?? current.frequency,
      retentionCount: patch.retentionCount ?? current.retentionCount,
    });
  };
  const deleteBackupMutation = useMutation({
    mutationFn: (name: string) => api.delete(`/backup/${name}`),
    onSuccess: () => {
      toast.success(localizeUi("ui.panels.advancedsettings.backupDeleted"));
      qc.invalidateQueries({ queryKey: backupKeys.all });
    },
  });
  return (
    <>
      <ExportFormatDialog
        open={exportProfileDialogOpen}
        title={localizeUi("settings.transfer.exportProfile.title")}
        description={localizeUi("settings.transfer.exportProfile.description")}
        nativeDescription={localizeUi("ui.panels.advancedsettings.exportNativeDescription")}
        compatibleDescription={localizeUi("ui.panels.advancedsettings.exportCompatibleDescription")}
        onClose={() => setExportProfileDialogOpen(false)}
        onSelect={handleExportProfileChoice}
      />
      <SettingsSection
        title={localizeUi("settings.sections.backupExport.title")}
        icon={<Download size="0.875rem" />}
        {...getSettingsSectionAnchorProps("backup-export")}
      >
        <div className="flex flex-col gap-2">
          <SettingsPrimaryButton onClick={handleCreateBackup} disabled={creatingBackup} className="w-full">
            {creatingBackup ? (
              <>
                <Spinner size="sm" />
                {localizeUi("ui.panels.advancedsettings.creatingBackup")}
              </>
            ) : (
              <>
                <Download size="0.8125rem" />
                {localizeUi("ui.panels.advancedsettings.downloadBackup")}
              </>
            )}
          </SettingsPrimaryButton>
          <SettingsPrimaryButton
            onClick={() => setExportProfileDialogOpen(true)}
            disabled={exportingProfile}
            className="w-full"
          >
            {exportingProfile ? (
              <>
                <Spinner size="sm" />
                {localizeUi("ui.panels.advancedsettings.exporting")}
              </>
            ) : (
              <>
                <Upload size="0.8125rem" />
                {localizeUi("settings.transfer.exportProfile.title")}
              </>
            )}
          </SettingsPrimaryButton>
          <ProfileImportSettings />
          {automaticBackupQuery.data && (
            <div className="rounded-lg border border-[var(--border)]/70 bg-[var(--secondary)]/35 p-2.5">
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("automatic-backups")}
                label={localizeUi("ui.panels.advancedsettings.automaticBackups")}
                checked={automaticBackupQuery.data.enabled}
                onChange={(enabled) => updateAutomaticBackup({ enabled })}
                disabled={automaticBackupMutation.isPending}
              />
              <div className="mt-2 grid grid-cols-3 gap-1">
                {(["daily", "weekly", "monthly"] as const).map((frequency) => (
                  <SettingsButton
                    key={frequency}
                    onClick={() => updateAutomaticBackup({ frequency })}
                    disabled={automaticBackupMutation.isPending}
                    aria-pressed={automaticBackupQuery.data.frequency === frequency}
                  >
                    {localizeUi(`ui.panels.advancedsettings.automaticBackupFrequency.${frequency}`)}
                  </SettingsButton>
                ))}
              </div>
              <div
                id={getSettingsControlAnchorId("automatic-backups-kept")}
                className="mt-2 grid scroll-mt-3 gap-2 border-t border-[var(--border)]/60 pt-2 sm:grid-cols-[minmax(0,1fr)_5.5rem] sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-1">
                  <label
                    htmlFor="automatic-backup-retention-count"
                    className="text-[0.6875rem] font-medium text-[var(--foreground)]"
                  >
                    {localizeUi("ui.panels.advancedsettings.automaticBackupsKept")}
                  </label>
                  <HelpTooltip text={localizeUi("ui.panels.advancedsettings.automaticBackupsKeptDescription")} />
                </div>
                <DraftNumberInput
                  id="automatic-backup-retention-count"
                  value={automaticBackupQuery.data.retentionCount}
                  min={1}
                  max={9999}
                  selectOnFocus
                  disabled={automaticBackupMutation.isPending}
                  onCommit={(retentionCount) => updateAutomaticBackup({ retentionCount })}
                  ariaLabel={localizeUi("ui.panels.advancedsettings.automaticBackupsKeptAriaLabel")}
                  className="mari-chrome-field h-9 w-full px-2 text-right text-xs tabular-nums"
                />
              </div>
              {(automaticBackupQuery.data.lastError ||
                automaticBackupQuery.data.lastBackupAt ||
                automaticBackupQuery.data.enabled) && (
                <p className="mt-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                  {automaticBackupQuery.data.lastError
                    ? localizeUi("ui.panels.advancedsettings.automaticBackupErrorValue1", {
                        value1: automaticBackupQuery.data.lastError,
                      })
                    : automaticBackupQuery.data.lastBackupAt
                      ? localizeUi("ui.panels.advancedsettings.lastAutomaticBackupValue1", {
                          value1: new Date(automaticBackupQuery.data.lastBackupAt).toLocaleString(uiLocale()),
                        })
                      : localizeUi("ui.panels.advancedsettings.automaticBackupWillBeCreatedShortly")}
                </p>
              )}
              <div className="mt-2 flex items-start gap-1.5 rounded-md bg-[var(--background)]/45 px-2 py-1.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]/60">
                <FolderOpen size="0.75rem" className="mt-0.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <p>
                  {localizeUi(
                    RUNS_ON_PHONE
                      ? "settings.transfer.automaticBackup.phoneLocation"
                      : "settings.transfer.automaticBackup.location",
                  )}
                </p>
              </div>
            </div>
          )}
          {backups && backups.length > 0 && (
            <div className="flex flex-col gap-1 mt-1">
              <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.advancedsettings.existingBackups")}
              </span>
              {backups.map((b) => (
                <div
                  key={b.name}
                  className="flex items-center justify-between rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 ring-1 ring-[var(--border)]"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-[0.6875rem] font-medium truncate">{b.name}</span>
                    <span className="text-[0.5625rem] text-[var(--muted-foreground)]">
                      {new Date(b.createdAt).toLocaleString(uiLocale())}
                    </span>
                  </div>
                  <IconButton
                    disabled={deleteBackupMutation.isPending}
                    onClick={async () => {
                      if (
                        await showConfirmDialog({
                          title: localizeUi("settings.actions.deleteBackup"),
                          message: localizeUi("settings.actions.deleteBackupConfirm", { name: b.name }),
                          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                          tone: "destructive",
                        })
                      ) {
                        deleteBackupMutation.mutate(b.name);
                      }
                    }}
                    label={localizeUi("settings.actions.deleteBackup")}
                    variant="danger"
                    size="icon"
                    className="ml-2"
                  >
                    <Trash2 size="0.75rem" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingsSection>
    </>
  );
}

function StorageOptimizationSettings() {
  const { t: localizeUi } = useUiTranslation();
  type AvatarStorageSummary = { files: number; bytes: number; minimumAgeMinutes: number };
  const [avatarStorageSummary, setAvatarStorageSummary] = useState<AvatarStorageSummary | null>(null);
  const scanAvatarStorage = useMutation({
    mutationFn: () => api.get<AvatarStorageSummary>("/admin/avatar-storage/abandoned"),
    onSuccess: setAvatarStorageSummary,
    onError: (error) => {
      toast.error(getPrivilegedActionErrorMessage(error, localizeUi("settings.storageOptimization.error")));
    },
  });
  const cleanAvatarStorage = useMutation({
    mutationFn: () => api.post<AvatarStorageSummary>("/admin/avatar-storage/cleanup", { confirm: true }),
    onSuccess: (result) => {
      setAvatarStorageSummary({ ...result, files: 0, bytes: 0 });
      toast.success(
        localizeUi("settings.storageOptimization.deleted", {
          count: result.files,
          size: formatStorageBytes(result.bytes),
        }),
      );
    },
    onError: (error) => {
      toast.error(getPrivilegedActionErrorMessage(error, localizeUi("settings.storageOptimization.error")));
    },
  });
  const handleDeleteAbandonedAvatars = useCallback(async () => {
    if (!avatarStorageSummary || avatarStorageSummary.files < 1) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("settings.storageOptimization.confirm.title", {
        count: avatarStorageSummary.files,
      }),
      message: localizeUi("settings.storageOptimization.confirm.message", {
        count: avatarStorageSummary.files,
        minutes: avatarStorageSummary.minimumAgeMinutes,
        size: formatStorageBytes(avatarStorageSummary.bytes),
      }),
      confirmLabel: localizeUi("settings.storageOptimization.action.delete"),
      cancelLabel: localizeUi("chat.delete.dialog.cancel"),
      tone: "destructive",
    });
    if (confirmed) cleanAvatarStorage.mutate();
  }, [avatarStorageSummary, cleanAvatarStorage, localizeUi]);
  return (
    <>
      <SettingsSection
        title={localizeUi("settings.sections.storageOptimization.title")}
        icon={<HardDrive size="0.875rem" />}
        {...getSettingsSectionAnchorProps("storage-optimization")}
      >
        <SearchableSettingTarget controlId="avatar-storage-optimization" className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <SettingsPrimaryButton
              onClick={() => scanAvatarStorage.mutate()}
              disabled={scanAvatarStorage.isPending || cleanAvatarStorage.isPending}
              className="min-w-0 flex-1"
            >
              {scanAvatarStorage.isPending ? <Spinner size="sm" /> : <Search size="0.8125rem" />}
              {scanAvatarStorage.isPending
                ? localizeUi("settings.storageOptimization.scanning")
                : localizeUi("settings.storageOptimization.action.check")}
            </SettingsPrimaryButton>
            <HelpTooltip text={localizeUi("settings.storageOptimization.description")} />
          </div>
          {avatarStorageSummary && (
            <div className="rounded-lg bg-[var(--background)]/55 p-2.5 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
              {avatarStorageSummary.files > 0
                ? localizeUi("settings.storageOptimization.found", {
                    count: avatarStorageSummary.files,
                    minutes: avatarStorageSummary.minimumAgeMinutes,
                    size: formatStorageBytes(avatarStorageSummary.bytes),
                  })
                : localizeUi("settings.storageOptimization.clean")}
            </div>
          )}
          {avatarStorageSummary && avatarStorageSummary.files > 0 && (
            <button
              type="button"
              onClick={() => void handleDeleteAbandonedAvatars()}
              disabled={cleanAvatarStorage.isPending || scanAvatarStorage.isPending}
              className={cn(SETTINGS_PRIMARY_FULL_BUTTON_CLASS, "mari-chrome-control--danger")}
            >
              {cleanAvatarStorage.isPending ? <Spinner size="sm" /> : <Trash2 size="0.8125rem" />}
              {cleanAvatarStorage.isPending
                ? localizeUi("settings.storageOptimization.deleting")
                : localizeUi("settings.storageOptimization.action.delete")}
            </button>
          )}
        </SearchableSettingTarget>
      </SettingsSection>
    </>
  );
}

function AdvancedSettings() {
  const localize = useLocalizedUiText();
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const activeChatId = useChatStore((state) => state.activeChatId);
  const { data: activeChat, isLoading: isActiveChatLoading } = useChat(activeChatId);
  const { data: rawConnections, isLoading: isConnectionsLoading } = useConnections();
  const showTimestamps = useUIStore((s) => s.showTimestamps);
  const setShowTimestamps = useUIStore((s) => s.setShowTimestamps);
  const showModelName = useUIStore((s) => s.showModelName);
  const setShowModelName = useUIStore((s) => s.setShowModelName);
  const showTokenUsage = useUIStore((s) => s.showTokenUsage);
  const setShowTokenUsage = useUIStore((s) => s.setShowTokenUsage);
  const showContextUsage = useUIStore((s) => s.showContextUsage);
  const setShowContextUsage = useUIStore((s) => s.setShowContextUsage);
  const showMessageNumbers = useUIStore((s) => s.showMessageNumbers);
  const setShowMessageNumbers = useUIStore((s) => s.setShowMessageNumbers);
  const showHistoryTrimNotice = useUIStore((s) => s.showHistoryTrimNotice);
  const setShowHistoryTrimNotice = useUIStore((s) => s.setShowHistoryTrimNotice);
  const showCharactersInPersonaPickers = useUIStore((s) => s.showCharactersInPersonaPickers);
  const setShowCharactersInPersonaPickers = useUIStore((s) => s.setShowCharactersInPersonaPickers);
  const includeReasoningInExports = useUIStore((s) => s.includeReasoningInExports);
  const setIncludeReasoningInExports = useUIStore((s) => s.setIncludeReasoningInExports);
  const includePrivateNotesInExports = useUIStore((s) => s.includePrivateNotesInExports);
  const setIncludePrivateNotesInExports = useUIStore((s) => s.setIncludePrivateNotesInExports);
  const debugMode = useUIStore((s) => s.debugMode);
  const tapTimings = useTapTimingsEnabled();
  const setDebugMode = useUIStore((s) => s.setDebugMode);
  const clearAllData = useClearAllData();
  const expungeData = useExpungeData();
  const expungeStatus = useExpungeStatus();
  const [selectedScopes, setSelectedScopes] = useState<ExpungeScope[]>([]);
  const [confirmAction, setConfirmAction] = useState<"selected" | "all" | null>(null);
  const [backupBeforeExpunge, setBackupBeforeExpunge] = useState(true);
  const [backingUpBeforeExpunge, setBackingUpBeforeExpunge] = useState(false);
  const [refreshingSpa, setRefreshingSpa] = useState(false);
  const [adminSecret, setAdminSecret] = useState("");
  const qc = useQueryClient();
  const restartServer = useRestartServer();
  const canRestartServer = useCanRestartServer();
  const { data: extensionPolicy, isLoading: extensionPolicyLoading } = usePersonalExtensionPolicy();
  const setExternalExtensionsEnabled = useSetExternalExtensionsEnabled();
  const externalExtensionsNoteId = React.useId();
  const { data: agentImportPolicy, isLoading: agentImportPolicyLoading } = useAgentImportPolicy();
  const setAgentImportsEnabled = useSetAgentImportsEnabled();
  const consoleHelp = localizeUi("serverConsole.settingsHelp");

  const handleOpenConsole = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    // On a phone the Settings panel covers the console's sheet, so it steps aside first.
    if (isPhoneWindowLayout()) useUIStore.getState().closeRightPanel();
    useFloatingWindowStore.getState().openWindow(SERVER_CONSOLE_WINDOW_ID, event.currentTarget);
  }, []);

  const handleExternalExtensionsToggle = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const confirmed = await showConfirmDialog({
          title: t("settings.externalExtensions.confirm.title"),
          message: t("settings.externalExtensions.warning"),
          confirmLabel: t("settings.externalExtensions.confirm.action"),
          cancelLabel: t("settings.externalExtensions.confirm.cancel"),
          tone: "destructive",
        });
        if (!confirmed) return;
      }
      try {
        await setExternalExtensionsEnabled.mutateAsync(enabled);
        toast.success(enabled ? t("settings.externalExtensions.enabled") : t("settings.externalExtensions.disabled"));
      } catch (toggleError) {
        toast.error(getPrivilegedActionErrorMessage(toggleError, t("settings.externalExtensions.error")));
      }
    },
    [setExternalExtensionsEnabled, t],
  );

  const handleAgentImportsToggle = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const confirmed = await showConfirmDialog({
          title: t("settings.agentImports.confirm.title"),
          message: t("settings.agentImports.warning"),
          confirmLabel: t("settings.agentImports.confirm.action"),
          cancelLabel: t("settings.agentImports.confirm.cancel"),
          tone: "destructive",
        });
        if (!confirmed) return;
      }
      try {
        await setAgentImportsEnabled.mutateAsync(enabled);
        toast.success(enabled ? t("settings.agentImports.enabled") : t("settings.agentImports.disabled"));
      } catch (toggleError) {
        toast.error(getPrivilegedActionErrorMessage(toggleError, t("settings.agentImports.error")));
      }
    },
    [setAgentImportsEnabled, t],
  );

  const handleForceRefreshSpa = async () => {
    if (refreshingSpa) {
      return;
    }

    setRefreshingSpa(true);

    try {
      toast.info(localizeUi("ui.panels.advancedsettings.clearingCachesAndRefreshingApp"));
      await forceRefreshSpa();
    } catch (err) {
      setRefreshingSpa(false);
      toastError(err, localizeUi("ui.panels.advancedsettings.failedToRefreshTheApp"));
    }
  };

  /**
   * Prepare a full backup, then hand its finished stream directly to the browser.
   * Keeping the archive out of a page-held Blob lets Safari and memory-limited
   * mobile browsers save large backups through their normal download handling.
   */

  const health = useQuery<{
    status: string;
    timestamp: string;
    version: string;
    commit: string | null;
    build: string;
    serverOs: string;
    memory: {
      heapUsedMiB: number;
      heapLimitMiB: number;
      rssMiB: number;
    };
    wakeLock?: string | null;
    lastFreeze?: { detectedAt: string; gapMs: number; suspendedMs: number } | null;
    previousSession?:
      | { status: "unknown"; reason: string }
      | { status: "ended"; exitKind: "clean" | "crash" | "restart"; exitedAt: string | null; exitCode: number | null }
      | {
          status: "unclean";
          record: {
            startedAt: string;
            lastSeenAt: string;
            uptimeMs: number;
            rssMiB: number;
            heapUsedMiB: number;
            pid: number;
            rebootedSince: boolean | null;
            detectedAt: string;
          };
        };
    uncleanExitCount?: number;
    sidecars?: SidecarHealthSection;
  }>({
    queryKey: healthKeys.all,
    // Against a frozen host this fetch would otherwise pend forever, leaving
    // supportDiagnosticsPending true and the copy button disabled with no
    // explanation (#5657). A deadline turns that into a distinguishable error.
    queryFn: ({ signal }) => api.get("/health", { signal: requestTimeoutSignal(10_000, signal) }),
    staleTime: 60_000,
    // failureCount < 1 preserves the app-wide default of one retry (main.tsx);
    // only the timeout carve-out is new.
    retry: (failureCount, error) => !isRequestTimeoutError(error) && failureCount < 1,
  });
  // #5740: the report includes what Mari last reported acting on. Safari only
  // lets a tap write to the clipboard while the tap is handled, so this cannot
  // be fetched after the tap; it reloads whenever Settings opens instead. The
  // deadline keeps a frozen host from disabling the copy button (#5657).
  const settingsOpen = useUIStore(selectSettingsShown);
  const mariStatus = useQuery<{ latestUnderstoodRequest?: SupportDiagnostics["mariActingOn"] }>({
    queryKey: professorMariKeys.settingsStatus,
    queryFn: ({ signal }) =>
      api.get("/professor-mari/workspace/status", { signal: requestTimeoutSignal(5_000, signal) }),
    enabled: settingsOpen,
    staleTime: 0,
    retry: false,
  });
  const connections = (rawConnections ?? []) as APIConnection[];
  const activeConnection = activeChat?.connectionId
    ? (connections.find((connection) => connection.id === activeChat.connectionId) ?? null)
    : (connections.find((connection) => connection.isDefault) ?? null);
  // Health is included so a copy taken before the query settles cannot label
  // pending wake-lock/freeze telemetry as genuinely absent (#5656 review).
  const supportDiagnosticsPending =
    isConnectionsLoading || (!!activeChatId && isActiveChatLoading) || health.isPending || mariStatus.isPending;

  const handleCopySupportDiagnostics = useCallback(async () => {
    // Best-effort: a failed status request reads as unavailable, never blocks the copy.
    const mariActingOn = mariStatus.isError ? undefined : (mariStatus.data?.latestUnderstoodRequest ?? null);
    const report = formatSupportDiagnostics({
      clientRuntime: getClientRuntimeDiagnostics(),
      mariActingOn,
      // Distinguish "the server never answered" (frozen host) from ordinary
      // missing fields so support reports carry the signal (#5657): the
      // formatter renders every server telemetry line as unreachable.
      serverUnreachable: isRequestTimeoutError(health.error),
      version: health.data?.version ?? APP_VERSION,
      build: health.data?.build ?? APP_VERSION,
      commit: health.data?.commit ?? null,
      serverOs: health.data?.serverOs ?? "",
      serverMemory: health.data?.memory,
      wakeLock: health.data?.wakeLock ?? null,
      lastFreeze: health.data?.lastFreeze ?? null,
      // undefined (fetch failed) stays undefined so the report says
      // Unavailable instead of asserting a fate it never observed.
      previousSession: health.data?.previousSession,
      uncleanExitCount: health.data?.uncleanExitCount,
      // The server's own GPU and local model slots. Useful on its own for
      // "my local model won't load" reports, whether or not the user has
      // ever touched an activation question.
      sidecars: health.data?.sidecars,
      clientOs: resolveClientOs(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
      browser: navigator.userAgent,
      gpu: detectBrowserGpu(),
      connectionName: activeConnection?.name ?? null,
      connectionProvider: activeConnection?.provider ?? null,
      model: activeConnection?.model ?? null,
    });
    // Fenced so Discord and GitHub render the report as a code block (#6668). Discord only knows
    // ``` fences, so a backtick run inside the report (a connection name, Mari's phrase) is split
    // with a zero-width space instead of lengthening the fence.
    const copied = await copyToClipboard(
      `\`\`\`\n${report.replace(/``+/gu, (run) => run.split("").join("\u200b"))}\n\`\`\``,
    );
    if (copied) {
      toast.success(localizeUi("ui.panels.advancedsettings.supportDiagnosticsCopied"));
    } else {
      toast.error(localizeUi("ui.panels.advancedsettings.supportDiagnosticsCopyFailed"));
    }
  }, [activeConnection, health.data, health.error, localizeUi, mariStatus.data, mariStatus.isError]);

  const saveAdminSecret = useMutation({
    mutationFn: saveAdminBrowserAccess,
    onSuccess: (_, secret) => {
      setAdminSecret("");
      if (secret.trim()) {
        toast.success(localizeUi("ui.panels.advancedsettings.adminSecretSavedForThisBrowser"));
      } else {
        toast.info(localizeUi("ui.panels.advancedsettings.adminSecretCleared"));
      }
      void qc.invalidateQueries({ queryKey: accessKeys.status });
      // A refusal stopped the heartbeat, and her open window follows it.
      void qc.invalidateQueries({ queryKey: professorMariWorkspaceStatusKeys.all });
      // Only the owner is told which start script runs the server.
      void qc.invalidateQueries({ queryKey: appUpdateKeys.channel });
    },
  });

  const handleRestartServer = useCallback(async () => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("settings.serverRestart.confirm.title"),
      message: localizeUi("settings.serverRestart.confirm.message"),
      confirmLabel: localizeUi("settings.serverRestart.action"),
      cancelLabel: localizeUi("chat.delete.dialog.cancel"),
    });
    if (confirmed) restartServer.mutate();
  }, [localizeUi, restartServer]);

  // "stable", "staging" or another channel the repository's release-channels.json lists.
  type UpdateChannelId = string;
  const [updateChannel, setUpdateChannel] = useState<UpdateChannelId | null>(null);
  const installedChannel = useUpdateChannel();
  const updateCheck = useQuery<{
    currentVersion: string;
    currentCommit: string | null;
    currentBuild: string;
    channel: UpdateChannelId;
    channelLabel: string;
    currentBranch?: string | null;
    // The checkout is on a branch that release-channels.json no longer lists.
    channelDelisted?: boolean;
    channels: Array<{
      id: UpdateChannelId;
      label: string;
      branch: string;
      targetRef: string;
      warning?: string | null;
    }>;
    targetCommit: string | null;
    updateAvailable: boolean;
    versionUpdate?: boolean;
    commitsBehind?: number;
    // The installed desktop app's server looks up no release and has no channel to follow, so it leaves these out.
    targetRef?: string;
    latestVersion?: string;
    releaseUrl?: string;
    releaseNotes?: string;
    publishedAt?: string;
    releaseTag?: string;
    dockerImage?: string;
    dockerImageTag?: string | null;
    dockerLiteImageTag?: string | null;
    installType: "git" | "docker" | "standalone" | "desktop-app";
    serverPlatform?: "windows" | "macos" | "linux" | "android-termux" | "unknown";
    clientPlatform?: "ios" | "android" | "desktop" | "unknown";
    applyAvailable?: boolean;
    channelSwitch?: boolean;
    updatesApplyEnabled?: boolean;
    applyUnavailableReason?:
      | "disabled"
      | "hard-disabled"
      | "dev-branch"
      | "unsupported-install"
      | "container-install"
      | "launcher-retired"
      | null;
    manualUpdateCommand?: string | null;
    manualUpdateHint?: string | null;
  }>({
    queryKey: appUpdateKeys.check(updateChannel ?? "current"),
    queryFn: () =>
      api.get(updateChannel ? `/updates/check?channel=${encodeURIComponent(updateChannel)}` : "/updates/check"),
    enabled: false,
    retry: false,
  });

  const selectedUpdateChannelId = updateChannel ?? updateCheck.data?.channel ?? installedChannel.data?.channel;

  const applyUpdate = useMutation({
    mutationFn: () =>
      api.post<{ status: string; message: string }>("/updates/apply", {
        confirm: true,
        channel: selectedUpdateChannelId,
        currentVersion: updateCheck.data?.currentVersion ?? health.data?.version ?? APP_VERSION,
        currentCommit: updateCheck.data?.currentCommit ?? health.data?.commit ?? null,
        targetRef: updateCheck.data?.targetRef,
        targetCommit: updateCheck.data?.targetCommit,
      }),
    onSuccess: (data) => {
      if (data.status === "already_up_to_date") {
        toast.info(data.message);
        // A move off a dropped branch at the same commit needs no restart, so the check shows where it is now.
        void updateCheck.refetch();
      } else {
        toast.success(data.message);
      }
    },
    onError: (err: unknown) => {
      const message =
        err instanceof ApiError &&
        err.payload &&
        typeof err.payload === "object" &&
        "message" in err.payload &&
        typeof err.payload.message === "string"
          ? err.payload.message
          : err instanceof Error
            ? err.message
            : t("ui.panels.advancedsettings.updateFailed");
      toast.error(message);
    },
  });

  // A check for another channel starts with no answer: the list the last check gave stays until it has one, so a channel
  // only that list had stays picked.
  const [lastCheckedChannels, setLastCheckedChannels] = useState<
    NonNullable<typeof updateCheck.data>["channels"] | null
  >(null);
  useEffect(() => {
    if (updateCheck.data?.channels) setLastCheckedChannels(updateCheck.data.channels);
  }, [updateCheck.data?.channels]);
  const updateChannelOptions = updateCheck.data?.channels ??
    lastCheckedChannels ??
    installedChannel.data?.channels ?? [
      { id: "stable", label: "Latest Stable", branch: "main", targetRef: "origin/main", warning: null },
      {
        id: "staging",
        label: "Staging/UAT",
        branch: "staging",
        targetRef: "origin/staging",
        warning: "Staging builds are pre-release tester builds. Back up your app data before applying them.",
      },
    ];
  const selectedUpdateChannel = updateChannelOptions.find((channel) => channel.id === selectedUpdateChannelId);
  const checkedChannelLabel = updateCheck.data
    ? updateChannelLabel({ id: updateCheck.data.channel, label: updateCheck.data.channelLabel }, localizeUi, localize)
    : "";
  const currentReleaseLabel = `v${health.data?.version ?? updateCheck.data?.currentVersion ?? APP_VERSION}`;
  const currentCommit = health.data?.commit ?? updateCheck.data?.currentCommit ?? null;
  const currentBuildLabel = currentCommit
    ? t("ui.panels.advancedsettings.buildCommit", { commit: currentCommit.slice(0, 7) })
    : t("ui.panels.advancedsettings.buildUnavailable");
  const commitsBehind = updateCheck.data?.commitsBehind ?? 0;
  const installType = updateCheck.data?.installType ?? "standalone";
  // The check names the app too, for when the channel could not be read.
  const serverIsDesktopApp = useServerIsDesktopApp() || installType === "desktop-app";
  const hasSourceMode = useSourceMode() !== undefined;
  const isIosClient = updateCheck.data?.clientPlatform === "ios";
  const applyUnavailableReason = updateCheck.data?.applyUnavailableReason ?? null;
  const serverLauncher = installedChannel.data?.launcher;
  const launcherRetired = applyUnavailableReason === "launcher-retired";
  const manualUpdateCommand = updateCheck.data?.manualUpdateCommand ?? null;
  const manualUpdateHint = updateCheck.data?.manualUpdateHint ?? null;
  const applyUnavailableCopy =
    applyUnavailableReason === "container-install"
      ? localizeUi("settings.updates.containerHelp")
      : applyUnavailableReason === "hard-disabled"
        ? localizeUi("settings.updates.blockedHelp")
        : applyUnavailableReason === "dev-branch"
          ? localizeUi("settings.updates.branchHelp")
          : applyUnavailableReason === "disabled"
            ? localizeUi("settings.updates.manualGitHelp")
            : launcherRetired
              ? localizeUi("settings.updates.oldInstall.ended", { version: updateCheck.data?.currentVersion })
              : localizeUi("settings.updates.manualHelp");
  const expungeJob = expungeStatus.job;
  const expungeRunning = expungeJob?.state === "running";
  const isClearing = clearAllData.isPending || expungeData.isPending || backingUpBeforeExpunge || expungeRunning;
  const isAllScopesSelected = selectedScopes.length === EXPUNGE_SCOPE_OPTIONS.length;
  const interruptedExpunge = expungeStatus.status?.interrupted ?? null;
  const expungeStepLabel = (step: ExpungeScope | "finishing") =>
    localizeUi(
      EXPUNGE_SCOPE_OPTIONS.find((scope) => scope.id === step)?.label ??
        "ui.panels.advancedsettings.expungeStepFinishing",
    );

  const toggleScope = (scope: ExpungeScope) => {
    setSelectedScopes((current) =>
      current.includes(scope) ? current.filter((entry) => entry !== scope) : [...current, scope],
    );
  };

  // The clear runs on the server; this page only watches it. Report the end once.
  const finishedExpunge = expungeStatus.finished;
  const clearFinishedExpunge = expungeStatus.clearFinished;
  useEffect(() => {
    if (!finishedExpunge) return;
    if (finishedExpunge.state === "done") {
      toast.success(localizeUi("ui.panels.advancedsettings.selectedDataWasClearedRuntimeCachesWereResetImmediately"));
    } else {
      toast.error(
        localizeUi("ui.panels.advancedsettings.expungeFailedPartway", {
          error: finishedExpunge.error ?? "",
        }),
      );
    }
    setConfirmAction(null);
    clearFinishedExpunge();
  }, [finishedExpunge, clearFinishedExpunge, localizeUi]);

  const runExpunge = async (mode: "selected" | "all") => {
    if (backupBeforeExpunge) {
      setBackingUpBeforeExpunge(true);
      try {
        await api.post("/backup", {});
        toast.success(localizeUi("ui.panels.advancedsettings.expungeBackupSaved"));
      } catch (error) {
        // Never delete without the backup the person asked for.
        toast.error(
          localizeUi("ui.panels.advancedsettings.expungeBackupFailed", {
            error: error instanceof Error ? error.message : String(error),
          }),
        );
        return;
      } finally {
        setBackingUpBeforeExpunge(false);
      }
    }
    const onError = () =>
      toast.error(
        localizeUi(
          mode === "all"
            ? "ui.panels.advancedsettings.failedToClearAllData"
            : "ui.panels.advancedsettings.failedToClearSelectedData",
        ),
      );
    if (mode === "all") clearAllData.mutate(undefined, { onError });
    else expungeData.mutate(selectedScopes, { onError });
  };

  return (
    <div className="flex flex-col gap-3">
      {hasSetting("app-engine") && (
        <SettingsSection
          title={localizeUi("settings.sections.appEngine.title")}
          icon={<Smartphone size="0.875rem" />}
          {...getSettingsSectionAnchorProps("app-engine")}
        >
          <div className="flex flex-col">
            <p className={SETTINGS_HINT_CLASS}>
              {localizeUi(
                RUNS_ON_PHONE ? "settings.sections.appEngine.onPhone" : "settings.sections.appEngine.elsewhere",
              )}
            </p>
            {/* The app takes this link and shows its first screen (lib/phone-app.ts). */}
            <a href={APP_CHANGE_ENGINE_URL} className={cn(SETTINGS_PRIMARY_FULL_BUTTON_CLASS, "mt-2.5")}>
              {localizeUi(RUNS_ON_PHONE ? "settings.sections.appEngine.connect" : "settings.sections.appEngine.switch")}
            </a>
          </div>
        </SettingsSection>
      )}

      {hasSetting("multiplayer") && <MultiplayerSettings />}

      {hasSetting("access-status") && <AccessStatusSettings {...getSettingsSectionAnchorProps("access-status")} />}

      <SettingsSection
        title={localizeUi("settings.sections.features.title")}
        icon={<ToggleRight size="0.875rem" />}
        {...getSettingsSectionAnchorProps("features")}
      >
        <FeatureSwitchesSettings anchorId={getSettingsControlAnchorId(FEATURE_SWITCHES_CONTROL_ID)} />
      </SettingsSection>

      <SettingsSection
        title={localizeUi(RUNS_ON_PHONE ? "settings.sections.updates.phoneTitle" : "settings.sections.updates.title")}

        icon={<RefreshCw size="0.875rem" />}
        {...getSettingsSectionAnchorProps("updates")}
      >
        <div className="flex flex-col gap-2">
          {/* The admin secret lets another browser in; only the app itself reaches a phone's core. */}
          {!RUNS_ON_PHONE && (
            <div className="flex min-w-0 flex-col gap-2">
              <AdminAccessHeading />
              <input
                type="password"
                aria-label={localizeUi("settings.sections.adminAccess.title")}
                autoComplete="off"
                value={adminSecret}
                disabled={saveAdminSecret.isPending}
                onChange={(e) => {
                  if (saveAdminSecret.isError) saveAdminSecret.reset();
                  setAdminSecret(e.target.value);
                }}
                placeholder={localizeUi("ui.panels.advancedsettings.adminSecret")}
                className="w-full min-w-0 rounded-lg bg-[var(--background)] px-3 py-2 text-xs outline-none ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)] autofill:inset-shadow-[0_0_0_1000px_var(--background)] autofill:caret-[var(--foreground)] autofill:[-webkit-text-fill-color:var(--foreground)]"
              />
              <SettingsPrimaryButton
                onClick={() => saveAdminSecret.mutate(adminSecret)}
                disabled={saveAdminSecret.isPending}
                className="w-full whitespace-nowrap"
              >
                <Save size="0.8125rem" />
                {localizeUi("ui.noodle.noodlehome.save")}
              </SettingsPrimaryButton>
              {saveAdminSecret.isError && (
                <p role="alert" className="text-[0.625rem] leading-relaxed text-[var(--marinara-chat-chrome-accent)]">
                  {saveAdminSecret.error instanceof ApiError
                    ? saveAdminSecret.error.message
                    : localizeUi("settings.sections.adminAccess.saveFailed")}
                </p>
              )}
              <AdminSecretMaker
                onSaved={() => {
                  if (saveAdminSecret.isError) saveAdminSecret.reset();
                  setAdminSecret("");
                }}
              />
            </div>
          )}
          <div className="flex flex-col gap-2">
            {hasSetting("release-channel") && serverIsDesktopApp && (
              <DesktopChannelSettings anchorId={getSettingsControlAnchorId("release-channel")} />
            )}
            {hasSetting("release-channel") && RUNS_ON_PHONE && (
              <PhoneChannelSettings anchorId={getSettingsControlAnchorId("release-channel")} />
            )}
            {hasSetting("release-channel") && !serverIsDesktopApp && !RUNS_ON_PHONE && (
              <>
                <div
                  id={getSettingsControlAnchorId("release-channel")}
                  className="flex scroll-mt-3 min-w-0 flex-col gap-1 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]"
                >
                  {localizeUi("ui.panels.advancedsettings.releaseChannel")}
                  <Select
                    value={selectedUpdateChannelId ?? null}
                    options={updateChannelOptions.map((channel) => ({
                      value: channel.id,
                      label: updateChannelLabel(channel, localizeUi, localize),
                    }))}
                    onChange={setUpdateChannel}
                    label={localizeUi("ui.panels.advancedsettings.releaseChannel")}
                    placeholder={localizeUi("settings.updates.channelPending")}
                    className="w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs font-medium normal-case tracking-normal text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
                  />
                </div>
                <SettingsPrimaryButton
                  onClick={() => updateCheck.refetch()}
                  disabled={updateCheck.isFetching}
                  className="w-full"
                >
                  {updateCheck.isFetching ? (
                    <>
                      <Spinner size="sm" />
                      {localizeUi("settings.notifications.customSound.status.loading")}
                    </>
                  ) : (
                    <>
                      <RefreshCw size="0.8125rem" />
                      {localizeUi("ui.panels.advancedsettings.checkForUpdates")}
                    </>
                  )}
                </SettingsPrimaryButton>
              </>
            )}
            <div className="flex flex-col px-1 text-[0.6875rem] text-[var(--muted-foreground)]">
              <span>
                {localizeUi("ui.panels.advancedsettings.release")} {currentReleaseLabel}
              </span>
              <span>{currentBuildLabel}</span>
              {!serverIsDesktopApp && updateCheck.data?.currentBranch && (
                <span>
                  {localizeUi("ui.panels.advancedsettings.branch")} {updateCheck.data.currentBranch}
                </span>
              )}
              {!serverIsDesktopApp && updateCheck.data?.channelDelisted && updateCheck.data.currentBranch && (
                <span>{localizeUi("settings.updates.delisted", { branch: updateCheck.data.currentBranch })}</span>
              )}
              <a
                href="https://marinaraengine.net/privacy-policy/"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 self-start text-[var(--primary)] hover:underline max-md:min-h-11"
              >
                {localizeUi("settings.updates.privacyPolicy")} <ExternalLink size="0.6875rem" />
              </a>
            </div>
          </div>

          {serverIsDesktopApp && (
            <div className="flex flex-col gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-2 text-[0.6875rem] leading-relaxed ring-1 ring-[var(--border)]">
              <p>{localizeUi("settings.updates.desktopApp.automatic")}</p>
              <p>
                <Trans
                  i18nKey="settings.updates.desktopApp.checkNow"
                  values={{ entry: localizeUi("desktop.tray.checkNow") }}
                  components={{ b: <b /> }}
                />
              </p>
              <p>
                <Trans
                  i18nKey="settings.updates.desktopApp.turnOff"
                  values={{ entry: localizeUi("desktop.tray.checkForUpdates") }}
                  components={{ b: <b /> }}
                />
              </p>
            </div>
          )}

          {serverLauncher && (
            <div className="flex flex-col gap-2 rounded-lg bg-[var(--secondary)] px-2.5 py-2 text-[0.6875rem] leading-relaxed ring-1 ring-[var(--border)]">
              <p>
                {localizeUi("settings.updates.oldInstall.notice")} {localizeUi("ui.app.oldInstall.headless")}
              </p>
              <div className="flex flex-wrap gap-2">
                <OldInstallLinks launcher={serverLauncher} />
              </div>
            </div>
          )}

          {!serverIsDesktopApp && !RUNS_ON_PHONE && selectedUpdateChannel?.warning && (
            <div className="flex items-start gap-1.5 rounded-lg bg-[var(--primary)]/10 px-2.5 py-2 text-[0.6875rem] text-[var(--primary)] ring-1 ring-[var(--primary)]/30">
              <AlertTriangle size="0.8125rem" className="mt-0.5 shrink-0" />
              <span>{localize(selectedUpdateChannel.warning)}</span>
            </div>
          )}

          {!serverIsDesktopApp && updateCheck.data && !updateCheck.data.updateAvailable && (
            <div className="flex items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-2 ring-1 ring-[var(--border)]">
              <Check size="0.8125rem" className="text-green-500 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs">
                  {localizeUi("ui.panels.advancedsettings.latestTarget", {
                    channel: checkedChannelLabel,
                    release: currentReleaseLabel,
                  })}
                </span>
                <span className="text-[0.6875rem] text-[var(--muted-foreground)]">{currentBuildLabel}</span>
              </div>
            </div>
          )}

          {updateCheck.data?.updateAvailable && (
            <div className="flex flex-col gap-2 rounded-lg bg-[var(--secondary)] p-2.5 ring-1 ring-[var(--border)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">
                  {updateCheck.data.channelSwitch
                    ? localizeUi("ui.panels.advancedsettings.switchToValue1", {
                        value1: checkedChannelLabel,
                      })
                    : updateCheck.data.versionUpdate
                      ? localizeUi("ui.panels.advancedsettings.vValue1Available", {
                          value1: updateCheck.data.latestVersion,
                        })
                      : localizeUi("ui.panels.advancedsettings.commitsBehind", {
                          count: commitsBehind,
                          target: updateCheck.data.targetRef ?? localizeUi("ui.panels.advancedsettings.originMain"),
                        })}
                </span>
                {updateCheck.data.versionUpdate && (
                  <a
                    href={updateCheck.data.releaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[0.625rem] text-[var(--primary)] hover:underline"
                  >
                    {localizeUi("ui.panels.advancedsettings.releaseNotes")} <ExternalLink size="0.625rem" />
                  </a>
                )}
              </div>
              {updateCheck.data.versionUpdate && updateCheck.data.releaseNotes && (
                <p className="text-[0.625rem] text-[var(--muted-foreground)] line-clamp-4 whitespace-pre-wrap">
                  {updateCheck.data.releaseNotes}
                </p>
              )}
              {commitsBehind > 0 && (
                <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.advancedsettings.commitCountsNote", {
                    target: updateCheck.data.targetRef ?? localizeUi("ui.panels.advancedsettings.originMain"),
                  })}
                </p>
              )}
              {isIosClient && (
                <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.advancedsettings.onIphoneOrIpadThisUpdatesTheMarinaraServer")}
                </p>
              )}
              {updateCheck.data.applyAvailable ? (
                <SettingsPrimaryButton
                  onClick={() => applyUpdate.mutate()}
                  disabled={applyUpdate.isPending}
                  className="w-full"
                >
                  {applyUpdate.isPending ? (
                    <>
                      <Spinner size="sm" />
                      {updateCheck.data.channelSwitch
                        ? localizeUi("ui.panels.advancedsettings.switching")
                        : localizeUi("ui.panels.advancedsettings.updating")}
                    </>
                  ) : (
                    <>
                      <Download size="0.8125rem" />
                      {updateCheck.data.channelSwitch
                        ? localizeUi("ui.panels.advancedsettings.switchToValue1", {
                            value1: checkedChannelLabel,
                          })
                        : localizeUi("ui.panels.advancedsettings.applyUpdate")}
                    </>
                  )}
                </SettingsPrimaryButton>
              ) : (
                <div className="flex flex-col gap-1.5 rounded-lg bg-[var(--background)]/60 p-2 ring-1 ring-[var(--border)]">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle size="0.8125rem" className="mt-0.5 shrink-0 text-amber-500" />
                    <span className="text-[0.6875rem] text-[var(--muted-foreground)]">{applyUnavailableCopy}</span>
                  </div>
                  {updateCheck.data.versionUpdate && !launcherRetired && (
                    <a
                      href={updateCheck.data.releaseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
                    >
                      <Download size="0.8125rem" />
                      {localizeUi("ui.panels.advancedsettings.downloadVersion", {
                        version: updateCheck.data.latestVersion,
                      })}
                    </a>
                  )}
                  {updateCheck.data.versionUpdate && !launcherRetired && (
                    <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.advancedsettings.termuxApkNeedsServer")}
                    </span>
                  )}
                  {manualUpdateHint && (
                    <span className="text-[0.625rem] text-[var(--muted-foreground)]">{manualUpdateHint}</span>
                  )}
                  {installType === "docker" && updateCheck.data.dockerImageTag && (
                    <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.advancedsettings.containerTag")}{" "}
                      <code className="break-all rounded bg-[var(--background)] px-1 py-0.5">
                        {updateCheck.data.dockerImageTag}
                      </code>
                      {updateCheck.data.dockerLiteImageTag ? (
                        <>
                          {" "}
                          {localizeUi("ui.panels.advancedsettings.lite")}{" "}
                          <code className="break-all rounded bg-[var(--background)] px-1 py-0.5">
                            {updateCheck.data.dockerLiteImageTag}
                          </code>
                        </>
                      ) : null}
                    </span>
                  )}
                  {manualUpdateCommand && <ManualUpdateCommand command={manualUpdateCommand} />}
                </div>
              )}
            </div>
          )}

          {!serverIsDesktopApp && updateCheck.isError && (
            <div className="flex items-center gap-1.5 rounded-lg bg-[var(--destructive)]/10 px-2.5 py-2 text-xs text-[var(--destructive)]">
              <AlertTriangle size="0.8125rem" className="shrink-0" />
              {localizeUi("ui.panels.advancedsettings.couldNotCheckForUpdatesTryAgainLater")}
            </div>
          )}

          <div className="flex items-center gap-2">
            <SettingsPrimaryButton
              onClick={() => void handleForceRefreshSpa()}
              disabled={refreshingSpa}
              className="flex-1"
            >
              {refreshingSpa ? (
                <>
                  <Spinner size="sm" />
                  {localizeUi("ui.panels.advancedsettings.refreshing")}
                </>
              ) : (
                <>
                  <RefreshCw size="0.8125rem" />
                  {localizeUi("ui.panels.advancedsettings.refreshApp")}
                </>
              )}
            </SettingsPrimaryButton>
            <HelpTooltip
              side="bottom"
              text={localizeUi("ui.panels.advancedsettings.manualRefreshUnregistersTheActiveServiceWorkerAndClears")}
            />
          </div>
          {hasSetting("restart-server") && (
            <SearchableSettingTarget controlId="restart-server" className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <SettingsPrimaryButton
                  onClick={() => void handleRestartServer()}
                  disabled={restartServer.isPending || !canRestartServer}
                  className="min-w-0 flex-1"
                >
                  {restartServer.isPending ? <Spinner size="sm" /> : <Power size="0.8125rem" />}
                  {restartServer.isPending
                    ? localizeUi("settings.serverRestart.restarting")
                    : localizeUi("settings.serverRestart.action")}
                </SettingsPrimaryButton>
                {canRestartServer && <HelpTooltip text={localizeUi("settings.serverRestart.description")} />}
              </div>
              {!canRestartServer && (
                <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("settings.serverRestart.unavailable")}
                </p>
              )}
            </SearchableSettingTarget>
          )}
        </div>
      </SettingsSection>

      {hasSourceMode && (
        <SettingsSection
          title={localizeUi("settings.sourceMode.title")}
          icon={<FileCode2 size="0.875rem" />}
          {...getSettingsSectionAnchorProps("source-mode")}
        >
          <SourceModeSettings />
        </SettingsSection>
      )}

      <SettingsSection
        title={localizeUi("ui.panels.advancedsettings.supportDiagnostics")}
        icon={<LifeBuoy size="0.875rem" />}
        {...getSettingsSectionAnchorProps("support-diagnostics")}
      >
        <div className="flex flex-col gap-2.5">
          <SearchableSettingTarget controlId="copy-support-diagnostics" className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <SettingsPrimaryButton
                onClick={() => void handleCopySupportDiagnostics()}
                disabled={supportDiagnosticsPending}
                className="w-full"
              >
                <Copy size="0.8125rem" />
                {localizeUi("ui.panels.advancedsettings.copySupportDiagnostics")}
              </SettingsPrimaryButton>
            </div>
            <HelpTooltip text={localizeUi("ui.panels.advancedsettings.supportDiagnosticsDescription")} />
          </SearchableSettingTarget>
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("debug-mode")}
            label={localizeUi("settings.controls.debugMode.label")}
            checked={debugMode}
            onChange={setDebugMode}
            help={localizeUi("settings.controls.debugMode.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("tap-timings")}
            label={localizeUi("settings.controls.tapTimings.label")}
            checked={tapTimings}
            onChange={setTapTimingsEnabled}
            help={localizeUi("settings.controls.tapTimings.help")}
          />
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <SettingsPrimaryButton
                data-window-opener={SERVER_CONSOLE_WINDOW_ID}
                onClick={handleOpenConsole}
                className="w-full"
              >
                <Terminal size="0.8125rem" className="shrink-0" />
                <span>{localizeUi("ui.panels.advancedsettings.openConsole")}</span>
              </SettingsPrimaryButton>
            </div>
            <HelpTooltip side="bottom" text={consoleHelp} />
          </div>
        </div>
      </SettingsSection>

      {hasSetting("background-requests") && (
        <SettingsSection
          title={localizeUi("settings.backgroundRequests.title")}
          icon={<Download size="0.875rem" />}
          {...getSettingsSectionAnchorProps("background-requests")}
        >
          <PhoneSwitchesSettings section="backgroundRequests" />
        </SettingsSection>
      )}

      {hasSetting("custom-script-tools") && (
        <SettingsSection
          title={localizeUi("settings.customScriptTools.title")}
          icon={<Wrench size="0.875rem" />}
          {...getSettingsSectionAnchorProps("custom-script-tools")}
        >
          <PhoneSwitchesSettings section="customScriptTools" />
        </SettingsSection>
      )}

      {hasSetting("request-timeouts") && (
        <SettingsSection
          title={localizeUi("settings.timeouts.title")}
          icon={<Gauge size="0.875rem" />}
          {...getSettingsSectionAnchorProps("request-timeouts")}
        >
          <RequestTimeoutSettings />
        </SettingsSection>
      )}

      <SettingsSection
        title={localizeUi("settings.customGenerationParameters.title")}

        icon={<SlidersHorizontal size="0.875rem" />}
        {...getSettingsSectionAnchorProps("parameters")}
      >
        <SearchableSettingTarget controlId="custom-generation-parameters">
          <CustomGenerationParametersSettings />
        </SearchableSettingTarget>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("settings.sections.messageTools.title")}

        icon={<MessageCircle size="0.875rem" />}
        {...getSettingsSectionAnchorProps("message-tools")}
      >
        <div className="flex flex-col gap-2.5">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-message-timestamps")}
            label={localizeUi("settings.controls.showTimestamps.label")}
            checked={showTimestamps}
            onChange={setShowTimestamps}
            help={localizeUi("settings.controls.showTimestamps.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-characters-in-persona-pickers")}
            label={localizeUi("settings.controls.showCharactersInPersonaPickers.label")}
            checked={showCharactersInPersonaPickers}
            onChange={setShowCharactersInPersonaPickers}
            help={localizeUi("settings.controls.showCharactersInPersonaPickers.description")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-model-name")}
            label={localizeUi("settings.controls.showModelName.label")}
            checked={showModelName}
            onChange={setShowModelName}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-token-usage")}
            label={localizeUi("settings.controls.showTokenUsage.label")}
            checked={showTokenUsage}
            onChange={setShowTokenUsage}
            help={localizeUi("settings.controls.showTokenUsage.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-context-usage")}
            label={localizeUi("settings.controls.showContextUsage.label")}
            checked={showContextUsage}
            onChange={setShowContextUsage}
            help={localizeUi("settings.controls.showContextUsage.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-message-numbers")}
            label={localizeUi("settings.controls.showMessageNumbers.label")}
            checked={showMessageNumbers}
            onChange={setShowMessageNumbers}
            help={localizeUi("settings.controls.showMessageNumbers.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("show-history-trim-notice")}
            label={localizeUi("settings.controls.showHistoryTrimNotice.label")}
            checked={showHistoryTrimNotice}
            onChange={setShowHistoryTrimNotice}
            help={localizeUi("settings.controls.showHistoryTrimNotice.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("include-reasoning-in-exports")}
            label={localizeUi("settings.controls.includeReasoning.label")}
            checked={includeReasoningInExports}
            onChange={setIncludeReasoningInExports}
            help={localizeUi("settings.controls.includeReasoning.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("include-private-notes-in-exports")}
            label={localizeUi("settings.controls.includePrivateNotes.label")}
            checked={includePrivateNotesInExports}
            onChange={setIncludePrivateNotesInExports}
            help={localizeUi("settings.controls.includePrivateNotes.help")}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("settings.sections.dangerZone.title")}
        description={localizeUi("settings.sections.dangerZone.componentDescription")}
        icon={<AlertTriangle size="0.875rem" />}
        {...getSettingsSectionAnchorProps("danger-zone")}
      >
        <div className="flex flex-col gap-2">
          <div className="grid gap-2">
            {EXPUNGE_SCOPE_OPTIONS.map((scope) => {
              const checked = selectedScopes.includes(scope.id);
              return (
                <label
                  key={scope.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 ring-1 transition-colors",
                    checked
                      ? "bg-[var(--primary)]/10 ring-[var(--primary)]/30"
                      : "bg-[var(--background)]/40 ring-[var(--border)] hover:bg-[var(--accent)]/70",
                  )}
                >
                  <Checkbox
                    checked={checked}
                    disabled={isClearing}
                    onChange={() => toggleScope(scope.id)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-[var(--border)] accent-[var(--primary)]"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-[var(--marinara-chat-chrome-panel-text)]">
                      {localizeUi(scope.label)}
                    </span>
                    <span className="block text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi(scope.description)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="flex flex-col gap-2">
            <SettingsButton
              onClick={() =>
                setSelectedScopes(isAllScopesSelected ? [] : EXPUNGE_SCOPE_OPTIONS.map((scope) => scope.id))
              }
              disabled={isClearing}
              className="w-full"
            >
              {isAllScopesSelected
                ? localizeUi("ui.panels.advancedsettings.clearSelection")
                : localizeUi("ui.panels.advancedsettings.selectAll")}
            </SettingsButton>
            <SettingsButton
              onClick={() => setConfirmAction("selected")}
              disabled={selectedScopes.length === 0 || isClearing}
              // Accent, not red: these only open the confirm step below, whose Confirm delete stays red.
              variant="primary"
              className="w-full"
            >
              <Trash2 size="0.75rem" />
              {localizeUi("ui.panels.advancedsettings.clearSelectedData")}
            </SettingsButton>
            <SettingsButton
              onClick={() => setConfirmAction("all")}
              disabled={isClearing}
              variant="primary"
              className="w-full"
            >
              <Trash2 size="0.75rem" />
              {localizeUi("ui.panels.advancedsettings.clearAllData")}
            </SettingsButton>
          </div>
          {confirmAction && !isClearing && (
            <div className="flex flex-col gap-2 rounded-lg bg-[var(--background)]/55 p-2.5 ring-1 ring-[var(--border)]">
              <div className="flex items-start gap-2 text-[0.6875rem] font-medium text-[var(--marinara-chat-chrome-panel-text)]">
                <AlertTriangle
                  size="0.875rem"
                  className="mt-0.5 shrink-0 text-[var(--marinara-chat-chrome-button-text-active)]"
                />
                {confirmAction === "all"
                  ? localizeUi("ui.panels.advancedsettings.deleteAllSupportedDataCategoriesExceptProfessorMariThere")
                  : localizeUi("ui.panels.advancedsettings.deleteSelectedDataCategories", {
                      count: selectedScopes.length,
                    })}
              </div>
              <div className="flex flex-col gap-2">
                <SettingsButton onClick={() => setConfirmAction(null)} disabled={isClearing} className="w-full">
                  {localizeUi("chat.delete.dialog.cancel")}
                </SettingsButton>
                <SettingsButton
                  onClick={() => void runExpunge(confirmAction)}
                  disabled={isClearing}
                  variant="danger"
                  className="w-full"
                >
                  {isClearing ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
                  {localizeUi("ui.panels.advancedsettings.confirmDelete")}
                </SettingsButton>
              </div>
              <label className="flex cursor-pointer items-start gap-2 text-[0.6875rem] text-[var(--marinara-chat-chrome-panel-text)]">
                <Checkbox
                  checked={backupBeforeExpunge}
                  disabled={isClearing}
                  onChange={() => setBackupBeforeExpunge((current) => !current)}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-[var(--border)] accent-[var(--primary)]"
                />
                <span className="min-w-0">
                  <span className="block font-medium">
                    {localizeUi("ui.panels.advancedsettings.expungeBackupFirst")}
                  </span>
                  <span className="block text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.advancedsettings.expungeBackupFirstDescription")}
                  </span>
                </span>
              </label>
            </div>
          )}
          {(backingUpBeforeExpunge || expungeRunning) && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col gap-1.5 rounded-lg bg-[var(--background)]/55 p-2.5 ring-1 ring-[var(--border)]"
            >
              <div className="flex items-center gap-2 text-[0.6875rem] font-medium text-[var(--marinara-chat-chrome-panel-text)]">
                <Spinner size="sm" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {backingUpBeforeExpunge || !expungeJob
                    ? localizeUi("ui.panels.advancedsettings.expungeBackingUp")
                    : expungeJob.step === "finishing"
                      ? expungeStepLabel(expungeJob.step)
                      : expungeJob.total > 0
                        ? localizeUi("ui.panels.advancedsettings.expungeProgressCounted", {
                            step: expungeStepLabel(expungeJob.step),
                            done: formatNumber(expungeJob.done),
                            total: formatNumber(expungeJob.total),
                          })
                        : localizeUi("ui.panels.advancedsettings.expungeProgress", {
                            step: expungeStepLabel(expungeJob.step),
                          })}
                </span>
              </div>
              {expungeJob && !backingUpBeforeExpunge && (
                <div className="h-1 overflow-hidden rounded-full bg-[var(--border)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300"
                    style={{
                      width: `${Math.round(
                        ((expungeJob.stepIndex +
                          (expungeJob.total > 0 ? Math.min(1, expungeJob.done / expungeJob.total) : 0)) /
                          Math.max(1, expungeJob.stepCount)) *
                          100,
                      )}%`,
                    }}
                  />
                </div>
              )}
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.advancedsettings.expungeKeepsRunning")}
              </span>
            </div>
          )}
          {!isClearing && interruptedExpunge && (
            <div className="flex flex-col gap-2 rounded-lg bg-[var(--background)]/55 p-2.5 ring-1 ring-[var(--border)]">
              <div className="flex items-start gap-2 text-[0.6875rem] font-medium text-[var(--marinara-chat-chrome-panel-text)]">
                <AlertTriangle
                  size="0.875rem"
                  className="mt-0.5 shrink-0 text-[var(--marinara-chat-chrome-button-text-active)]"
                />
                {localizeUi("ui.panels.advancedsettings.expungeInterrupted", {
                  scopes: interruptedExpunge.scopes.map((scope) => expungeStepLabel(scope)).join(", "),
                })}
              </div>
              <SettingsButton
                onClick={() => {
                  setSelectedScopes(interruptedExpunge.scopes);
                  setConfirmAction("selected");
                }}
                variant="danger"
                className="w-full"
              >
                <Trash2 size="0.75rem" />
                {localizeUi("ui.panels.advancedsettings.expungeFinishClearing")}
              </SettingsButton>
            </div>
          )}
          <div className="mt-2 flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/45 p-2.5">
            <ToggleSetting
              label={t("settings.agentImports.toggle.label")}
              checked={agentImportPolicy?.enabled ?? false}
              onChange={(enabled) => void handleAgentImportsToggle(enabled)}
              disabled={agentImportPolicyLoading || setAgentImportsEnabled.isPending}
              help={t("settings.agentImports.toggle.help")}
            />
            <div className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-[var(--primary)]">
              <ShieldAlert size="0.875rem" className="mt-0.5 shrink-0" />
              <p>{t("settings.agentImports.warning")}</p>
            </div>
            <div className="my-1 border-t border-[var(--border)]" />
            <ToggleSetting
              label={t("settings.externalExtensions.toggle.label")}
              checked={extensionPolicy?.externalExtensionsEnabled ?? false}
              onChange={(enabled) => void handleExternalExtensionsToggle(enabled)}
              disabled={
                RUNS_ON_PHONE ||
                extensionPolicyLoading ||
                setExternalExtensionsEnabled.isPending ||
                !extensionPolicy?.externalExtensionsEnvEnabled
              }
              describedBy={RUNS_ON_PHONE ? externalExtensionsNoteId : undefined}
              help={
                // A phone has no .env file to change, so the note under the switch says why it is locked.
                RUNS_ON_PHONE
                  ? undefined
                  : extensionPolicy?.externalExtensionsEnvEnabled
                    ? t("settings.externalExtensions.toggle.help")
                    : t("settings.externalExtensions.toggle.locked")
              }
            />
            {RUNS_ON_PHONE ? (
              <ExternalExtensionsPhoneNote id={externalExtensionsNoteId} />
            ) : (
              <div className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-[var(--primary)]">
                <ShieldAlert size="0.875rem" className="mt-0.5 shrink-0" />
                <p>{t("settings.externalExtensions.warning")}</p>
              </div>
            )}
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}
