// ──────────────────────────────────────────────
// Panel: Settings (polished)
// ──────────────────────────────────────────────
import { CHAT_PICTURE_SIZES, CHAT_PICTURE_SIZE_LABEL_KEYS, type NamedPictureSize } from "../../lib/chat-picture-size";
import { scrollBehavior } from "../../lib/reduced-motion";
import { resetFeatureTips } from "../../lib/feature-tips";
import { setSillyTavernKeys, sillyTavernKeysOn } from "../../lib/sillytavern-keys";
import { useDeviceTourPutOff } from "../../lib/first-run-queue";
import {
  TRACKER_DATA_PANEL_SECTIONS,
  TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
  QUICK_REPLIES_SETTINGS_CONTROL_ID,
  useUIStore,
  SHARED_SIDEBAR_WIDTH_MIN,
  SHARED_SIDEBAR_WIDTH_MAX,
  SHARED_SIDEBAR_WIDTH_DEFAULT,
  selectSharedSidebarWidth,
  getDefaultAppAccentColor,
  getVisualStyleDefaultAccent,
  getDefaultAppBackgroundColor,
  getDefaultChatChromeTextColor,
  getDefaultChatTextColor,
  getTrackerPanelWidthForProfile,
  type ChatWidgetPreset,
  type ChatWidgetShape,
  type ConversationAvatarShape,
  type PhoneChatAvatars,
  type ConversationMessageStyle,
  type GameDialogueDisplayMode,
  type ChatListBackgroundMode,
  type RoleplayAvatarStyle,
  type RoleplayChatPosition,
  type ChatBackgroundOverlays,
  type TrackerDataPanelSection,
  type TrackerPanelSizeProfile,
  type TrackerStatDisplayMode,
  type TrackerThoughtBubbleDisplay,
  type ImageSettingsTab,
  type VisualTheme,
  selectChatChromeTextColor,
  selectTextStrokeColor,
  selectChatFontColor,
  selectDefaultDialogueColor,
  softDeleteConfirmEnabled,
  DEFAULT_CONVO_GRADIENT,
} from "../../stores/ui.store";
import { useOverhaulActive, useOverhaulLook, useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { HomeWidgetsSettings } from "./settings/HomeWidgetsSettings";
import { OmnibarSettingsInline } from "../layout/omnibar/OmnibarSettingsMenu";
import { openDeletedChatsPage, openLibrarySection } from "../overhaul/library-navigation";
import { RecentlyDeletedIcon } from "../ui/RecentlyDeletedIcon";
import { MessageButtonsSettings } from "../overhaul/MessageButtonsSettings";
import { KeyboardShortcutsSection, TouchGesturesSection } from "../overhaul/ShortcutsSettings";
import { goHome } from "../overhaul/OverhaulTopBar";
import { UILanguageSetting } from "./settings/UILanguageSetting";
import { LanguagePicker } from "../ui/LanguagePicker";
import { Select } from "../ui/Select";
import { Tabs } from "../ui/Tabs";
import { MultiplayerSettings } from "../../features/multiplayer/MultiplayerSettings";
import { translate } from "../../localization/i18n";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import {
  SETTINGS_SEARCHABLE_CONTROLS,
  SETTINGS_SECTION_BY_ID,
  SETTINGS_SECTIONS,
  hasSetting,
  isOmnibarSettingsTarget,
  searchSettings,
  settingsControlDescription,
  settingsControlLabel,
  settingsSectionDescription,
  type SettingsSearchResult,
  type SettingsSectionId,
  type SettingsSectionMeta,
  type SettingsTabId,
} from "../../lib/settings-registry";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { canReportProblem } from "../../lib/problem-report";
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
import {
  extractImportantThemeCss,
  normalizeThemeCss,
  sanitizeAppCss,
  themeSetsVariable,
  themeShowsInScheme,
} from "../../lib/theme-css";
import { cssContrast, fixContrast } from "../../lib/color-contrast";
import { checkProtectedChrome, checkThemeCssReady } from "../../lib/theme-guard";
import { contentProblemsAsGuard } from "../../lib/theme-content-check";
import { dataUrlByteSize, prepareThemeCss, shrinkThemeImage, themeImageName } from "../../lib/theme-images";
import { ThemeEditorChecks } from "./settings/ThemeEditorChecks";
import { useThemeSafetyStore, type ThemeGuardProblem } from "../../lib/theme-safety";
import { takeThemeEditRequest, useThemeEditRequest } from "../../lib/theme-edit-request";
import {
  applyThemeSettings,
  putBackOwnLook,
  buildThemeFile,
  currentThemeSettings,
  dataUrlToFile,
  snapshotThemeSettings,
  themeSettingKeys,
  readFontFamily,
  shrinkImageDataUrl,
  fileToDataUrl,
  formatKiB,
  readThemeFile,
  themeFontFaceCss,
  type ThemePackage,
} from "../../lib/theme-package";
import { ThemeImportPreview, type ThemeInstallChoice } from "./settings/ThemeImportPreview";
import { ThemeCreditsButton, ThemeLabels } from "./settings/ThemeCredits";
import { ThemeGallery } from "./settings/ThemeGallery";
import {
  buildInitialProfileImportChoice,
  buildProfileImportSelection,
  countProfileImportChoice,
  ProfileImportChoices,
  type ProfileImportChoice,
  type ProfileImportChoiceUpdate,
  type ProfileImportContents,
} from "./settings/ProfileImportChoices";
import { AccessibilitySettings } from "./settings/AccessibilitySettings";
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
  Fragment,
  useRef,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { TFunction } from "i18next";
import { Trans, useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  rememberTourStartView,
  resetModeWalkthroughs,
  startDeviceWalkthroughReplay,
  useWalkthroughDevice,
} from "../../lib/walkthroughs";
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
  normalizeImageStyleProfileSettings,
  normalizeVideoGenerationUserSettings,
  isJsonRecord,
  type AppSettingsResponse,
  type APIConnection,
  type ConversationCallCharacterVideoClipKind,
  type QuoteFormat,
  type SidecarHealthSection,
  type Theme,
  type ThemeMeta,
  type VideoGenerationUserSettings,
  BACKGROUND_CHOICE_NOTE_KEY,
} from "@marinara-engine/shared";
import {
  findDuplicateTheme,
  useActivateTheme,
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
  Bug,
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
  Tag,
  Code,
  Plus,
  Save,
  Eye,
  EyeOff,
  Download,
  Dock,
  FolderOpen,
  MessageCircle,
  MousePointerClick,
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
  AppWindow,
  Brain,
  CircleUserRound,
  FileDown,
  GraduationCap,
  Languages,
  PanelsTopLeft,
  Repeat,
  ShieldCheck,
  Sparkles,
  Wrench,
  Square,
  CheckSquare,
  Loader2,
  LayoutGrid,
  CalendarClock,
  ChevronRight,
} from "lucide-react";
import { ConversationTimeZoneSelect } from "../chat/ConversationTimeZoneSelect";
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
import { isInstalledCapabilityStarting, useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { useDocsLanguage, useFixDocsLanguage, useSetDocsLanguage } from "../../hooks/use-docs-language";
import { HelpTooltip } from "../ui/HelpTooltip";
import { ColorField, ColorPicker } from "../ui/ColorPicker";
import { getChatWidgetColorRoles, getChatWidgetColorStyle, type ChatWidgetColors } from "../../lib/chat-widget-colors";
import { holdChatWidgetTextLeaves } from "../../lib/chat-widget-text-leaves";
import { EmojiPicker } from "../ui/EmojiPicker";
import { TrackerPanelIcon } from "../ui/TrackerPanelIcon";
import { TrackerSizeTierIcon } from "../ui/TrackerSizeTierIcon";
import {
  ConversationSoundSetting,
  SETTINGS_BUTTON_CLASS,
  SETTINGS_HINT_CLASS,
  SETTINGS_PRIMARY_FULL_BUTTON_CLASS,
  DeviceScopeTag,
  SettingsChoiceRow,
  SettingsIntro,
  SettingsSection,
  SettingsSwitch,
  SettingsVisibleSectionsContext,
  ToggleSetting,
  SettingsButton,
  SettingsPrimaryButton,
} from "./settings/SettingControls";
import { TrackerCardColorSettings } from "./settings/TrackerCardColorSettings";
import { OvSeg } from "../overhaul/LoreEntryParts";
import { TrackerPanelPreview } from "./settings/TrackerPanelPreview";
import { PushNotificationSettings } from "./settings/PushNotificationSettings";
import { UiStyleSettings } from "./settings/UiStyleSettings";
import { AppIconSetting } from "./settings/AppIconSetting";
import { PromptOverridesEditor } from "./settings/PromptOverridesEditor";
import { useImageCanvases, VIDEO_PROMPT_TEMPLATE_KEYS } from "../image-settings/image-canvases";
import { BackgroundPicker } from "./settings/BackgroundPicker";
import { AccessStatusSettings, AdminSecretMaker } from "./settings/AccessStatusSettings";
import { PhoneSwitchesSettings } from "./settings/PhoneSwitchesSettings";
import { RequestTimeoutSettings } from "./settings/RequestTimeoutSettings";
import { SourceModeSettings } from "./settings/SourceModeSettings";
import { FeatureSwitchesSettings } from "./settings/FeatureSwitchesSettings";
import { DesktopChannelSettings } from "./settings/DesktopChannelSettings";
import { PhoneChannelSettings } from "./settings/PhoneChannelSettings";
import { CustomGenerationParametersSettings } from "./settings/CustomGenerationParametersSettings";
import {
  ExternalExtensionsPhoneNote,
  ExternalExtensionsSettings,
  ExtensionRevisionHistorySettings,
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
import type { STChatImportNote } from "../../lib/st-import-report";
import { showChatImportReport } from "../../lib/show-chat-import-report";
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
import { DeviceLookSetting } from "./DeviceLookSetting";
import { themeHasHtml } from "../../lib/theme-template";
import {
  appendImportTags,
  DEFAULT_IMPORT_TAGS,
  ImportTagChecks,
  useImportTagChoice,
  type ImportTagChoice,
} from "../modals/ImportTagChecks";
import { setTapTimingsEnabled, useTapTimingsEnabled } from "../layout/TapTimings";
import { LocalModelUnavailable } from "../connections/LocalModelUnavailable";
import { Spinner } from "@/components/ui/Spinner";
import { Checkbox } from "@/components/ui/Checkbox";
import { Switch } from "@/components/ui/Switch";
import { Input, Textarea } from "../ui/Input";
import { Button, IconButton } from "../ui/Button";
import {
  SETTINGS_CHOICE_CARD_CLASS,
  SETTINGS_COMPACT_PRIMARY_BUTTON_CLASS,
  SETTINGS_ICON_BUTTON_CLASS,
  SETTINGS_PRIMARY_BUTTON_CLASS,
} from "./settings/SettingControls";
import {
  accessKeys,
  appUpdateKeys,
  backupKeys,
  customFontKeys,
  healthKeys,
  professorMariKeys,
} from "../../lib/query-keys";
import { formatNumber, uiLocale } from "../../lib/format";
import { APP_CHANGE_ENGINE_URL, PHONE_PROFILE_JSON_LIMIT_BYTES } from "../../lib/phone-app";
import { pickFiles } from "../../lib/pick-files";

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
    description: "Personal extensions and custom themes.",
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

// Labels and descriptions are en.json keys under ui.panels.advancedsettings.expungeScope.
const EXPUNGE_SCOPE_OPTIONS: Array<{ id: ExpungeScope; label: string; description: string }> = [
  {
    id: "chats",
    label: "ui.panels.advancedsettings.expungeScope.chats",
    description: "ui.panels.advancedsettings.expungeScope.chatsHelp",
  },
  {
    id: "characters",
    label: "ui.panels.advancedsettings.expungeScope.characters",
    description: "ui.panels.advancedsettings.expungeScope.charactersHelp",
  },
  {
    id: "personas",
    label: "ui.panels.advancedsettings.expungeScope.personas",
    description: "ui.panels.advancedsettings.expungeScope.personasHelp",
  },
  {
    id: "lorebooks",
    label: "ui.panels.advancedsettings.expungeScope.lorebooks",
    description: "ui.panels.advancedsettings.expungeScope.lorebooksHelp",
  },
  {
    id: "presets",
    label: "ui.panels.advancedsettings.expungeScope.presets",
    description: "ui.panels.advancedsettings.expungeScope.presetsHelp",
  },
  {
    id: "connections",
    label: "ui.panels.advancedsettings.expungeScope.connections",
    description: "ui.panels.advancedsettings.expungeScope.connectionsHelp",
  },
  {
    id: "automation",
    label: "ui.panels.advancedsettings.expungeScope.automation",
    description: "ui.panels.advancedsettings.expungeScope.automationHelp",
  },
  {
    id: "media",
    label: "ui.panels.advancedsettings.expungeScope.media",
    description: "ui.panels.advancedsettings.expungeScope.mediaHelp",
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
const CHAT_BACKGROUND_OVERLAY_CHOICES: ChatBackgroundOverlays[] = ["full", "light", "off"];

const ROLEPLAY_AVATAR_STYLE_OPTIONS: Array<{ id: RoleplayAvatarStyle; label: string; desc: string }> = [
  {
    id: "none",
    label: "ui.panels.appearancesettings.avatarNone",
    desc: "ui.panels.appearancesettings.avatarNoneDesc",
  },
  {
    id: "circles",
    label: "ui.panels.appearancesettings.avatarSmallCircles",
    desc: "ui.panels.appearancesettings.avatarSmallCirclesDesc",
  },
  {
    id: "rectangles",
    label: "ui.panels.appearancesettings.avatarSmallRectangles",
    desc: "ui.panels.appearancesettings.avatarSmallRectanglesDesc",
  },
  {
    id: "panel",
    label: "ui.panels.appearancesettings.avatarGluedSidePanel",
    desc: "ui.panels.appearancesettings.avatarGluedSidePanelDesc",
  },
  {
    id: "faded",
    label: "ui.panels.appearancesettings.avatarFadedSidePanel",
    desc: "ui.panels.appearancesettings.avatarFadedSidePanelDesc",
  },
];

const CHAT_LIST_BACKGROUND_OPTIONS: Array<{ id: ChatListBackgroundMode; label: string; desc: string }> = [
  {
    id: "hover",
    label: "ui.panels.appearancesettings.chatListActiveAndHovered",
    desc: "ui.panels.appearancesettings.chatListActiveAndHoveredDesc",
  },
  {
    id: "always",
    label: "ui.panels.appearancesettings.chatListEveryRow",
    desc: "ui.panels.appearancesettings.chatListEveryRowDesc",
  },
  {
    id: "off",
    label: "ui.panels.appearancesettings.chatListOff",
    desc: "ui.panels.appearancesettings.chatListOffDesc",
  },
];

// What each style looks like, said plainly and translated (panel 4 #52: Default was captioned "Y2K / retro").
const VISUAL_STYLE_OPTIONS = [
  {
    id: "default" as VisualTheme,
    label: "ui.panels.appearancesettings.defaultMarinara",
    descKey: "ui.panels.appearancesettings.visualStyleDesc.default",
  },
  {
    id: "sillytavern" as VisualTheme,
    label: "SillyTavern",
    descKey: "ui.panels.appearancesettings.visualStyleDesc.sillytavern",
  },
  {
    id: "stage" as VisualTheme,
    label: "Stage",
    descKey: "ui.panels.appearancesettings.visualStyleDesc.stage",
  },
] as const;

const GAME_DIALOGUE_DISPLAY_OPTIONS: Array<{ id: GameDialogueDisplayMode; label: string; desc: string }> = [
  {
    id: "classic",
    label: "ui.panels.appearancesettings.classicDialogueBox",
    desc: "ui.panels.appearancesettings.classicDialogueBoxDesc",
  },
  {
    id: "stacked",
    label: "ui.panels.appearancesettings.historyAboveDialogueBox",
    desc: "ui.panels.appearancesettings.historyAboveDialogueBoxDesc",
  },
];

const TRACKER_THOUGHT_BUBBLE_DISPLAY_OPTIONS: Array<{
  id: TrackerThoughtBubbleDisplay;
  label: string;
  desc: string;
}> = [
  {
    id: "inline",
    label: "ui.panels.appearancesettings.thoughtBubblesDocked",
    desc: "ui.panels.appearancesettings.thoughtBubblesDockedDesc",
  },
  {
    id: "floating",
    label: "ui.panels.appearancesettings.thoughtBubblesFloating",
    desc: "ui.panels.appearancesettings.thoughtBubblesFloatingDesc",
  },
];

const TRACKER_STAT_DISPLAY_OPTIONS: TrackerStatDisplayMode[] = ["bars", "gauges"];

const TRACKER_PANEL_SIZE_PROFILE_OPTIONS: Array<{
  id: TrackerPanelSizeProfile;
  label: string;
  desc: string;
}> = [
  {
    id: "compact",
    label: "ui.panels.appearancesettings.trackerSizeCompact",
    desc: "ui.panels.appearancesettings.trackerSizeCompactDesc",
  },
  {
    id: "standard",
    label: "ui.panels.appearancesettings.trackerSizeStandard",
    desc: "ui.panels.appearancesettings.trackerSizeStandardDesc",
  },
  {
    id: "expanded",
    label: "ui.panels.appearancesettings.trackerSizeExpanded",
    desc: "ui.panels.appearancesettings.trackerSizeExpandedDesc",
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
  },
  {
    id: "ambient",
    label: "game.toolbar.volume.ambient",
    defaultFolder: "nature",
    accept: "audio/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.webm",
  },
  {
    id: "sfx",
    label: "game.toolbar.volume.sfx",
    defaultFolder: "exploration",
    accept: "audio/*,.mp3,.ogg,.wav,.flac,.m4a,.aac,.webm",
  },
  {
    id: "sprites",
    label: "connections.picker.job.sprites",
    defaultFolder: "generic-fantasy",
    accept: "image/*,.svg",
  },
  {
    id: "backgrounds",
    label: "settings.controls.backgroundGeneration.label",
    defaultFolder: "custom",
    accept: "image/*",
  },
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
    <div
      data-tracker-card-order=""
      className="mt-1.5 flex flex-col gap-1.5 rounded-lg bg-[var(--background)]/36 p-1.5 ring-1 ring-[var(--border)]"
    >
      <div className="ov-help-row flex min-h-5 items-center justify-between gap-2 px-0.5">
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
        <button
          type="button"
          onClick={() => setTrackerPanelSectionOrder([...TRACKER_DATA_PANEL_SECTIONS])}
          disabled={isDefaultOrder}
          title={localizeUi("settings.actions.resetTrackerOrder")}
          aria-label={localizeUi("settings.actions.resetTrackerOrder")}
          className={SETTINGS_BUTTON_CLASS}
        >
          {/* One Reset look in Settings: ↺ and the word (QC panel 7, p2-12). */}
          <RotateCcw size="0.75rem" aria-hidden="true" />
          {localizeUi("settings.actions.reset")}
        </button>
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
  const trackerPanelEnabled = useUIStore((state) => state.trackerPanelEnabled);
  const setTrackerPanelEnabled = useUIStore((state) => state.setTrackerPanelEnabled);
  const trackerPanelHideHudWidgets = useUIStore((state) => state.trackerPanelHideHudWidgets);
  const setTrackerPanelHideHudWidgets = useUIStore((state) => state.setTrackerPanelHideHudWidgets);
  const trackerPanelUseExpressionSprites = useUIStore((state) => state.trackerPanelUseExpressionSprites);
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
  const overhaulLook = useOverhaulLook();

  // New layout: a plain Settings section of rows (the boxed card with an icon tile is the classic look).
  if (overhaulLook) {
    return (
      <SettingsSection
        title={localizeUi("ui.panels.trackerpanelappearancedrawer.trackerPanel")}
        description={localizeUi("ui.panels.trackerpanelappearancedrawer.shownInTheRoleplayHud")}
        help={localizeUi("ui.panels.trackerpanelappearancedrawer.controlsTheRoleplayHudSidePanelForTheFixed")}
        {...getSettingsSectionAnchorProps("roleplay-tracker")}
      >
        <div className="flex flex-col">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("tracker-panel")}
            label={localizeUi("ui.panels.trackerpanelappearancedrawer.showTrackerPanel")}
            checked={trackerPanelEnabled}
            onChange={setTrackerPanelEnabled}
          />
        </div>
        <fieldset
          disabled={!trackerPanelEnabled}
          data-off={trackerPanelEnabled ? undefined : ""}
          className="ov-trk-fieldset flex flex-col"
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
          <div id={getSettingsControlAnchorId("tracker-panel-background")} className="scroll-mt-3">
            <ColorPicker
              value={trackerPanelBackgroundColor}
              onChange={setTrackerPanelBackgroundColor}
              gradient
              compact
              label={localizeUi("settings.controls.panelBackground.label")}
              helpText="Pick the Tracker panel and tracker section background. CSS colors and gradients are accepted."
              emptyText={localizeUi("ui.panels.trackerpanelappearancedrawer.defaultValue1", {
                value1: TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
              })}
              clearLabel="Reset"
              clearIsReset
            />
          </div>
          <SettingsChoiceRow
            kind="select"
            anchorId={getSettingsControlAnchorId("tracker-desktop-size")}
            label={localizeUi("ui.panels.trackerpanelappearancedrawer.desktopSize")}
            help={localizeUi("ui.panels.trackerpanelappearancedrawer.chooseTheDesignedDesktopWidthForTheTrackerPanel")}
            value={trackerPanelSizeProfile}
            onChange={setTrackerPanelSizeProfile}
            disabled={!trackerPanelEnabled}
            options={TRACKER_PANEL_SIZE_PROFILE_OPTIONS.map((opt) => ({
              value: opt.id,
              label: localizeUi(opt.label),
              description: localizeUi("ui.panels.trackerpanelappearancedrawer.sizePxDescription", {
                px: getTrackerPanelWidthForProfile(opt.id),
                description: localizeUi(opt.desc),
              }),
            }))}
          />
          <SettingsChoiceRow
            anchorId={getSettingsControlAnchorId("tracker-thought-display-mode")}
            label={localizeUi("ui.panels.trackerpanelappearancedrawer.thoughtDisplayMode")}
            help={localizeUi(
              "ui.panels.trackerpanelappearancedrawer.chooseWhetherFeaturedCharacterThoughtsOpenInsideTheTracker",
            )}
            value={trackerPanelThoughtBubbleDisplay}
            onChange={setTrackerPanelThoughtBubbleDisplay}
            disabled={!trackerPanelEnabled}
            options={TRACKER_THOUGHT_BUBBLE_DISPLAY_OPTIONS.map((opt) => ({
              value: opt.id,
              label: localizeUi(opt.label),
              description: localizeUi(opt.desc),
            }))}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("tracker-docked-thoughts")}
            label={localizeUi("settings.controls.alwaysShowDockedThoughts.label")}
            checked={trackerPanelDockedThoughtsAlwaysVisible}
            onChange={setTrackerPanelDockedThoughtsAlwaysVisible}
            help={localizeUi("settings.controls.alwaysShowDockedThoughts.help")}
          />
          <SettingsChoiceRow
            anchorId={getSettingsControlAnchorId("tracker-stat-display-mode")}
            label={localizeUi("ui.panels.trackerpanelappearancedrawer.statDisplayMode")}
            help={localizeUi("ui.panels.trackerpanelappearancedrawer.chooseBarsOrGaugesForTrackerStats")}
            value={trackerStatDisplayMode}
            onChange={setTrackerStatDisplayMode}
            disabled={!trackerPanelEnabled}
            options={TRACKER_STAT_DISPLAY_OPTIONS.map((option) => ({
              value: option,
              label: localizeUi(
                option === "bars"
                  ? "ui.panels.trackerpanelappearancedrawer.bars"
                  : "ui.panels.trackerpanelappearancedrawer.gauges",
              ),
              description: localizeUi(
                option === "bars"
                  ? "ui.panels.trackerpanelappearancedrawer.barsDescription"
                  : "ui.panels.trackerpanelappearancedrawer.gaugesDescription",
              ),
            }))}
          />
          <SettingsChoiceRow
            anchorId={getSettingsControlAnchorId("tracker-temperature-unit")}
            label={localizeUi("ui.panels.trackerpanelappearancedrawer.temperatureUnit")}
            help={localizeUi(
              "ui.panels.trackerpanelappearancedrawer.changesTrackerPanelAndRoleplayHudTemperatureDisplaysWithout",
            )}
            value={trackerTemperatureUnit}
            onChange={setTrackerTemperatureUnit}
            disabled={!trackerPanelEnabled}
            options={[
              {
                value: "celsius",
                label: localizeUi("ui.panels.trackerpanelappearancedrawer.c"),
                title: localizeUi("ui.panels.trackerpanelappearancedrawer.celsius"),
              },
              {
                value: "fahrenheit",
                label: localizeUi("ui.panels.trackerpanelappearancedrawer.f"),
                title: localizeUi("ui.panels.trackerpanelappearancedrawer.fahrenheit"),
              },
            ]}
          />
          <TrackerPanelCardOrderSetting />
          <TrackerCardColorSettings />
        </fieldset>
      </SettingsSection>
    );
  }

  return (
    <section className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)]/34 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--secondary)]/70 text-[var(--primary)] ring-1 ring-[var(--border)]">
            <TrackerPanelIcon size="0.9rem" />
          </span>
          <span className="min-w-0">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
              {localizeUi("ui.panels.trackerpanelappearancedrawer.trackerPanel")}
              <HelpTooltip
                text={localizeUi("ui.panels.trackerpanelappearancedrawer.controlsTheRoleplayHudSidePanelForTheFixed")}
              />
            </span>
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
            helpText="Pick the Tracker panel and tracker section background. CSS colors and gradients are accepted."
            emptyText={localizeUi("ui.panels.trackerpanelappearancedrawer.defaultValue1", {
              value1: TRACKER_PANEL_DEFAULT_BACKGROUND_COLOR,
            })}
            clearLabel={localizeUi("ui.panels.imagestyleprofileseditor.reset")}
            clearIsReset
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
                  title={localizeUi("ui.panels.trackerpanelappearancedrawer.value1Value2PxValue3", {
                    value1: localizeUi(opt.label),
                    value2: getTrackerPanelWidthForProfile(opt.id),
                    value3: localizeUi(opt.desc),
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
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setTrackerPanelThoughtBubbleDisplay(opt.id)}
                  aria-pressed={selected}
                  title={localizeUi(opt.desc)}
                  className={SETTINGS_BUTTON_CLASS}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Icon size="0.75rem" />
                    {localizeUi(opt.label)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div id={getSettingsControlAnchorId("tracker-stat-display-mode")} className="mt-2 grid scroll-mt-3 gap-1.5">
          <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
            {localizeUi("ui.panels.trackerpanelappearancedrawer.statDisplayMode")}
            <HelpTooltip
              text={localizeUi("ui.panels.trackerpanelappearancedrawer.chooseBarsOrGaugesForTrackerStats")}
            />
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

type AppearanceGroup = "app" | "conversation" | "roleplay" | "game";

function appearanceGroupForSection(id: SettingsSectionId): AppearanceGroup {
  if (id === "chat-display" || id === "conversation-schedules" || id === "conversation-theme") return "conversation";
  if (id === "roleplay-tracker" || id === "roleplay-messages" || id === "roleplay-avatars" || id === "visual-novel")
    return "roleplay";
  if (id === "game-presentation") return "game";
  return "app";
}

export function SettingsPanel() {
  const [mountedSettingsTabs] = useState(() => new Set<string>());
  const { t: localizeUi } = useUiTranslation();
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
  const [quickAccessOpen, setQuickAccessOpen] = useState(false);
  const [appearanceGroup, setAppearanceGroup] = useState<AppearanceGroup>("app");
  const activePanelRef = useRef<HTMLDivElement | null>(null);
  const hiddenSettings = useHiddenSettings();

  useEffect(() => {
    if (rawSettingsTab !== settingsTab) {
      setSettingsTab(settingsTab);
    }
  }, [rawSettingsTab, setSettingsTab, settingsTab]);

  mountedSettingsTabs.add(settingsTab);

  const activeSections = SETTINGS_SECTIONS.filter(
    (section) => section.tab === settingsTab && !hiddenSettings.has(section.id),
  );
  const searchResults = searchSettings(settingsSearch, localize, t).filter(
    (result) => !hiddenSettings.has(result.type === "control" ? result.control.id : result.section.id),
  );

  const jumpToSection = useCallback(
    (section: SettingsSectionMeta) => {
      if (isOmnibarSettingsTarget({ sectionId: section.id })) {
        useUIStore.getState().openOmnibarSettings();
        return;
      }
      setSettingsTab(section.tab);
      if (section.tab === "appearance") setAppearanceGroup(appearanceGroupForSection(section.id));
      mountedSettingsTabs.add(section.tab);
      window.requestAnimationFrame(() => {
        const panel = activePanelRef.current;
        const target = document.getElementById(getSettingsSectionAnchorId(section.id));
        if (!panel || !target) return;
        panel.scrollTo({ top: Math.max(0, target.offsetTop - 12), behavior: scrollBehavior() });
      });
    },
    [setSettingsTab, mountedSettingsTabs],
  );

  const jumpToSearchResult = useCallback(
    (result: SettingsSearchResult) => {
      setSettingsSearch("");
      const section = result.section;
      // Q2: the omnibar's settings live in the omnibar; open them there, at the control.
      if (isOmnibarSettingsTarget({ sectionId: section.id })) {
        useUIStore.getState().openOmnibarSettings(result.type === "control" ? result.control.id : null);
        return;
      }
      if (section.tab === "appearance") setAppearanceGroup(appearanceGroupForSection(section.id));
      const targetId =
        result.type === "control"
          ? getSettingsControlAnchorId(result.control.id)
          : getSettingsSectionAnchorId(section.id);
      setSettingsTab(section.tab);
      mountedSettingsTabs.add(section.tab);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const panel = activePanelRef.current;
          const target =
            document.getElementById(targetId) ?? document.getElementById(getSettingsSectionAnchorId(section.id));
          if (!panel || !target) return;
          panel.scrollTo({ top: Math.max(0, target.offsetTop - 12), behavior: scrollBehavior() });
          const focusTarget =
            result.type === "control"
              ? target.querySelector<HTMLElement>(
                  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                )
              : target;
          if (focusTarget === target) target.tabIndex = -1;
          focusTarget?.focus({ preventScroll: true });
        });
      });
    },
    [setSettingsTab, mountedSettingsTabs],
  );

  useEffect(() => {
    if (!settingsTargetControlId) return;
    const control = SETTINGS_SEARCHABLE_CONTROLS.find((entry) => entry.id === settingsTargetControlId);
    const section = control ? SETTINGS_SECTION_BY_ID.get(control.sectionId) : null;
    if (control && section) {
      jumpToSearchResult({ type: "control", control, section });
    }
    setSettingsTargetControlId(null);
  }, [jumpToSearchResult, setSettingsTargetControlId, settingsTargetControlId]);

  // A jump that names a section rather than one control, which is what the
  // omnibar's section rows ask for. It goes through `jumpToSearchResult` rather
  // than `jumpToSection` because it can arrive from another tab with the panel
  // freshly mounted: that path waits two frames and falls back to the section
  // anchor, where `jumpToSection`'s single frame can still see the old panel.
  useEffect(() => {
    if (!settingsTargetSectionId) return;
    const section = SETTINGS_SECTION_BY_ID.get(settingsTargetSectionId);
    if (section) jumpToSearchResult({ type: "section", section });
    setSettingsTargetSectionId(null);
  }, [jumpToSearchResult, setSettingsTargetSectionId, settingsTargetSectionId]);

  return (
    <div className="mari-settings-panel-chrome flex h-full flex-col overflow-hidden">
      <div className="mari-editor-header mari-settings-search-header">
        <div className="flex w-full items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <Search
              size="0.875rem"
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
            />
            <input
              value={settingsSearch}
              onChange={(event) => setSettingsSearch(event.target.value)}
              placeholder={localize("Search settings")}
              className="mari-chrome-field h-9 w-full rounded-lg pl-8 pr-8 text-xs"
            />
            {settingsSearch && (
              <button
                type="button"
                onClick={() => setSettingsSearch("")}
                aria-label={localize("Clear settings search")}
                className={cn(SETTINGS_ICON_BUTTON_CLASS, "absolute right-1 top-1/2 -translate-y-1/2")}
              >
                <X size="0.75rem" />
              </button>
            )}
          </label>
        </div>
        {settingsSearch.trim() && (
          <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-[var(--border)]/70 bg-[var(--background)]/40 p-1.5">
            {searchResults.length ? (
              <div className="grid gap-1">
                {searchResults.map((result) => {
                  const section = result.section;
                  const tab = TABS.find((entry) => entry.id === section.tab);
                  const label =
                    result.type === "control" ? settingsControlLabel(result.control, t) : localize(section.label);
                  const description =
                    result.type === "control"
                      ? settingsControlDescription(result.control, t)
                      : settingsSectionDescription(section, localize, t);
                  return (
                    <button
                      key={`${result.type}-${result.type === "control" ? result.control.id : section.id}`}
                      type="button"
                      onClick={() => jumpToSearchResult(result)}
                      className="grid min-w-0 gap-0.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--accent)]/70"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-[var(--foreground)]">{label}</span>
                        <span className="shrink-0 rounded-full border border-[var(--border)]/70 px-1.5 py-px text-[0.5625rem] font-medium text-[var(--muted-foreground)]">
                          {localize(result.type === "control" ? result.control.kind : "Section")}
                        </span>
                      </span>
                      <span className="truncate text-[0.625rem] text-[var(--muted-foreground)]">
                        {tab ? t(tab.labelKey) : localize("Settings")} / {localize(section.label)} / {description}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="px-2 py-2 text-[0.625rem] text-[var(--muted-foreground)]">
                {localize("No matching settings.")}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-1.5 border-b border-[var(--border)]/70 px-2.5 py-1.5">
        <Tabs
          items={TABS.map((tab) => ({
            id: tab.id,
            label: t(tab.labelKey),
            title: t(tab.descriptionKey),
            icon: <tab.icon size="0.875rem" />,
          }))}
          value={settingsTab}
          onChange={setSettingsTab}
          variant="pill"
          columns={3}
          idPrefix="settings"
          label={localize("Settings categories")}
        />

        {activeSections.length > 1 && (
          <div className="min-w-0 rounded-xl border border-[var(--border)]/60 bg-[var(--background)]/24 p-0.5 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_6%,transparent)]">
            <div className="flex max-w-full flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setQuickAccessOpen((open) => !open)}
                aria-expanded={quickAccessOpen}
                className={cn(SETTINGS_BUTTON_CLASS, "max-w-full")}
                title={localize(quickAccessOpen ? "Collapse quick access" : "Expand quick access")}
              >
                <Tag size="0.75rem" className="shrink-0" />
                <span>
                  {localize("Quick access")} ({activeSections.length})
                </span>
                <ChevronDown
                  size="0.75rem"
                  className={cn("shrink-0 transition-transform", quickAccessOpen ? "rotate-180" : "")}
                />
              </button>
              {quickAccessOpen &&
                activeSections.map((section) => (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => jumpToSection(section)}
                    className={cn(SETTINGS_BUTTON_CLASS, "max-w-full")}
                    title={localizeUi("ui.panels.settingspanel.value1Value2", {
                      value1: localize(section.label),
                      value2: settingsSectionDescription(section, localize, t),
                    })}
                  >
                    <span>{localize(section.label)}</span>
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1">
        {TABS.map((tab) => {
          if (!mountedSettingsTabs.has(tab.id)) return null;
          const Comp = SETTINGS_COMPONENTS[tab.id];
          const active = settingsTab === tab.id;
          return (
            <Activity key={tab.id} mode={active ? "visible" : "hidden"}>
              <div
                id={`settings-panel-${tab.id}`}
                role="tabpanel"
                aria-labelledby={`settings-tab-${tab.id}`}
                hidden={!active}
                ref={active ? activePanelRef : undefined}
                className="absolute inset-0 overflow-y-auto p-3"
                style={active ? undefined : { clipPath: "inset(100%)", pointerEvents: "none" }}
              >
                {tab.id === "appearance" ? (
                  <>
                    <div
                      role="group"
                      aria-label={localizeUi("settings.appearance.modeNavigation")}
                      className="@container mb-3 grid grid-cols-4 divide-x divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40"
                    >
                      {(["app", "conversation", "roleplay", "game"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={appearanceGroup === mode}
                          onClick={() => {
                            setAppearanceGroup(mode);
                            activePanelRef.current?.scrollTo({ top: 0 });
                          }}
                          className={cn(
                            "min-h-11 min-w-0 whitespace-nowrap px-0.5 py-2 font-semibold transition-colors",
                            appearanceGroup === mode
                              ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                              : "text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                          )}
                          style={{ fontSize: "clamp(0.5rem, 3.5cqi, 0.625rem)" }}
                        >
                          {localizeUi(`settings.appearance.modes.${mode}`)}
                        </button>
                      ))}
                    </div>
                    <AppearanceSettings group={appearanceGroup} />
                  </>
                ) : (
                  <Comp />
                )}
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

function QuickRepliesSetting() {
  const localize = useLocalizedUiText();
  const showQuickRepliesMenu = useUIStore((s) => s.showQuickRepliesMenu);
  const setShowQuickRepliesMenu = useUIStore((s) => s.setShowQuickRepliesMenu);
  const showQuickReplyPostOnly = useUIStore((s) => s.showQuickReplyPostOnly);
  const setShowQuickReplyPostOnly = useUIStore((s) => s.setShowQuickReplyPostOnly);
  const showQuickReplyGuide = useUIStore((s) => s.showQuickReplyGuide);
  const setShowQuickReplyGuide = useUIStore((s) => s.setShowQuickReplyGuide);
  const showQuickReplyImpersonate = useUIStore((s) => s.showQuickReplyImpersonate);
  const setShowQuickReplyImpersonate = useUIStore((s) => s.setShowQuickReplyImpersonate);
  const [drawerOpen, setDrawerOpen] = useState(true);

  const handleEnabledChange = (enabled: boolean) => {
    setShowQuickRepliesMenu(enabled);
    if (enabled) setDrawerOpen(true);
  };

  return (
    <div
      id={getSettingsControlAnchorId(QUICK_REPLIES_SETTINGS_CONTROL_ID)}
      className={cn(
        "scroll-mt-3 overflow-hidden rounded-xl border transition-colors",
        showQuickRepliesMenu
          ? "border-[var(--primary)]/30 bg-[var(--secondary)]/15"
          : "border-transparent bg-transparent hover:bg-[var(--accent)]/30",
      )}
    >
      <div className="flex min-h-9 items-stretch">
        <div className="flex min-w-0 items-center gap-1.5 py-2 pl-1.5 pr-2">
          <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
            {/* A switch: it takes effect at once, like the other settings; checkboxes pick items (QC panel 7, p2-13). */}
            <Switch
              checked={showQuickRepliesMenu}
              onCheckedChange={handleEnabledChange}
              aria-label={localize("Quick replies")}
            />
            <span className="min-w-0 text-xs">{localize("Quick replies")}</span>
          </label>
          <span className="shrink-0" onClick={(event) => event.preventDefault()}>
            <HelpTooltip
              text={localize(
                "Adds alternate draft actions beside Send. One action appears directly; multiple actions open from the ellipsis.",
              )}
            />
          </span>
        </div>
        <button
          type="button"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            if (!showQuickRepliesMenu) return;
            setDrawerOpen((open) => !open);
          }}
          aria-disabled={!showQuickRepliesMenu}
          aria-controls="quick-replies-actions-drawer"
          aria-expanded={showQuickRepliesMenu && drawerOpen}
          aria-label={localize(
            !showQuickRepliesMenu
              ? "Quick replies options disabled"
              : drawerOpen
                ? "Collapse quick replies options"
                : "Expand quick replies options",
          )}
          title={localize(
            !showQuickRepliesMenu
              ? "Enable Quick replies to configure options"
              : drawerOpen
                ? "Collapse options"
                : "Expand options",
          )}
          className={cn(
            "flex min-w-10 flex-1 items-center justify-end py-2 pl-2 pr-2 text-[var(--muted-foreground)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
            showQuickRepliesMenu && drawerOpen ? "rounded-tr-xl" : "rounded-r-xl",
            showQuickRepliesMenu
              ? "cursor-pointer hover:bg-[var(--accent)]/35 hover:text-[var(--foreground)] active:scale-[0.99]"
              : "cursor-not-allowed opacity-35",
          )}
          tabIndex={showQuickRepliesMenu ? 0 : -1}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg">
            <ChevronDown
              size="0.875rem"
              aria-hidden="true"
              className={cn("transition-transform", showQuickRepliesMenu && drawerOpen ? "" : "-rotate-90")}
            />
          </span>
        </button>
      </div>
      {showQuickRepliesMenu && drawerOpen && (
        <div
          id="quick-replies-actions-drawer"
          className="grid min-w-0 max-w-full gap-1 overflow-hidden border-t border-[var(--border)]/60 bg-[var(--background)]/25 p-1"
          role="group"
          aria-label={localize("Quick replies actions to include")}
        >
          {[
            {
              label: "Post only",
              checked: showQuickReplyPostOnly,
              onChange: setShowQuickReplyPostOnly,
              description: "Add persona message without triggering a reply.",
              icon: FileText,
            },
            {
              label: "Guide reply",
              checked: showQuickReplyGuide,
              onChange: setShowQuickReplyGuide,
              description: "Use draft as /guided direction.",
              icon: WandSparkles,
            },
            {
              label: "Impersonate",
              checked: showQuickReplyImpersonate,
              onChange: setShowQuickReplyImpersonate,
              description: "Write your next message for you, as your persona.",
              icon: UserCheck,
            },
          ].map((option) => {
            const Icon = option.icon;
            return (
              <button
                type="button"
                key={option.label}
                aria-pressed={option.checked}
                onClick={() => option.onChange(!option.checked)}
                className={SETTINGS_CHOICE_CARD_CLASS}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--secondary)]/35 ring-1 ring-[var(--border)]/60">
                    <Icon size="0.8125rem" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold">{localize(option.label)}</span>
                    <span className="block text-[0.65rem] leading-tight text-[var(--muted-foreground)]">
                      {localize(option.description)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full ring-1 ring-[var(--border)]/70",
                      !option.checked && "text-transparent",
                    )}
                    aria-hidden="true"
                  >
                    <Check size="0.625rem" strokeWidth={3} />
                  </span>
                </div>
              </button>
            );
          })}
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
      {customQuickReplies.length === 0 ? (
        <p className="px-1 pb-1 text-[0.65rem] leading-tight text-[var(--muted-foreground)]">
          {localize(
            "Add buttons that send a fixed message, macro, or slash command from the quick replies menu beside Send.",
          )}
        </p>
      ) : (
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
                <Input
                  compact
                  value={entry.label}
                  onChange={(event) => updateCustomQuickReply(entry.id, { label: event.target.value })}
                  placeholder={localize("Button label")}
                  className="min-w-0 flex-1"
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
              <Textarea
                compact
                value={entry.content}
                onChange={(event) => updateCustomQuickReply(entry.id, { content: event.target.value })}
                placeholder={localize("Message, macro, or /slash command to send")}
                rows={2}
                className="min-w-0 max-w-full resize-y"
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
/** Settings › Conversation › Schedules & time zone: the Character schedules page, as the Chats footer opens it. */
function openCharacterSchedules() {
  useUIStore.getState().closeAllDetails();
  const overhaul = useOverhaulStore.getState();
  overhaul.openSchedules();
  // On a phone or tablet the Settings page is a side page over the main area; it gives way like the Library's.
  overhaul.setMobileSidePageOpen(false);
}

/** A replayed tour starts from Home, not over Settings (phones kept Settings open under it, Nov 14). */
function leaveSettingsForTour() {
  const overhaul = useOverhaulStore.getState();
  if (overhaul.enabled) {
    // The tour puts this page back when it ends (QC panel 8, V-63).
    rememberTourStartView({ libraryPage: overhaul.libraryPage, sidePane: overhaul.sidePane });
    // The sidebar stays as it was; only the Settings page closes.
    overhaul.setMobileSidePageOpen(false);
    goHome();
    return;
  }
  // Classic layout: Settings is the right panel itself.
  useUIStore.getState().closeRightPanel();
}

/**
 * Replay the walkthroughs. The welcome tour is synced; the device walkthrough and each mode's chat help are
 * remembered per kind of device (computer, tablet, phone), so these buttons act on this device only.
 */
function WalkthroughSettings() {
  const { t: localizeUi } = useUiTranslation();
  const device = useWalkthroughDevice();
  const overhaulEnabled = useOverhaulStore((s) => s.enabled);
  const deviceLabel = localizeUi(`settings.walkthroughs.device.${device}`);
  return (
    <div id={getSettingsControlAnchorId("replay-walkthroughs")} className="flex scroll-mt-3 flex-col gap-1.5">
      <div className="text-xs font-medium">{localizeUi("settings.controls.replayWalkthroughs.label")}</div>
      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
        {localizeUi("settings.controls.replayWalkthroughs.help", { device: deviceLabel })}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={SETTINGS_BUTTON_CLASS}
          data-walkthrough-replay="welcome"
          onClick={() => {
            leaveSettingsForTour();
            useUIStore.getState().setHasCompletedOnboarding(false);
          }}
        >
          {localizeUi("settings.walkthroughs.replayWelcome")}
        </button>
        {overhaulEnabled ? (
          <button
            type="button"
            className={SETTINGS_BUTTON_CLASS}
            data-walkthrough-replay="device"
            onClick={() => {
              leaveSettingsForTour();
              startDeviceWalkthroughReplay();
              useDeviceTourPutOff.setState({ putOff: false });
              useUIStore.getState().resetWalkthroughDevice(device);
            }}
          >
            {localizeUi("settings.walkthroughs.replayDevice", { device: deviceLabel })}
          </button>
        ) : null}
        <button
          type="button"
          className={SETTINGS_BUTTON_CLASS}
          data-walkthrough-replay="modes"
          onClick={() => {
            // The one-time chat tips (a computer's Enter tip in Roleplay, a touch screen's "Hold a message" tip) and
            // chat help's way in from Chat settings, if it was hidden. Chat help itself opens only when asked
            // (QC panel 8, V-01).
            resetModeWalkthroughs(device);
            useUIStore.setState({ chatHelpSeenModes: [], chatHelpButtonHidden: false });
            toast.success(
              localizeUi(
                device === "desktop" ? "settings.walkthroughs.modesResetDesktop" : "settings.walkthroughs.modesReset",
              ),
            );
          }}
        >
          {localizeUi("settings.walkthroughs.replayModes")}
        </button>
      </div>
    </div>
  );
}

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
        <HelpTooltip text={localizeUi("settings.application.docsLanguage.help")} />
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
      {(pendingSwitch && selection !== "en") || active !== "en" ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("settings.application.docsLanguage.fallbackNote")}
        </p>
      ) : null}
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

function GeneralSettings() {
  const { t: localizeUi } = useUiTranslation();
  const overhaulLook = useOverhaulLook();
  const { t, i18n: localization } = useTranslation();
  const localize = useLocalizedUiText();
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const musicDjInstalled = installedCapabilities.some(
    (capability) => capability.id === "spotify" && capability.status === "active",
  );
  const enableStreaming = useUIStore((s) => s.enableStreaming);
  const toastPosition = useUIStore((s) => s.toastPosition);
  const setToastPosition = useUIStore((s) => s.setToastPosition);
  const showPaidAgentConnectionWarning = useUIStore((s) => s.showPaidAgentConnectionWarning);
  const setShowPaidAgentConnectionWarning = useUIStore((s) => s.setShowPaidAgentConnectionWarning);
  const showIllustratorReasonToasts = useUIStore((s) => s.showIllustratorReasonToasts);
  const setShowIllustratorReasonToasts = useUIStore((s) => s.setShowIllustratorReasonToasts);
  const setEnableStreaming = useUIStore((s) => s.setEnableStreaming);
  const streamingSpeed = useUIStore((s) => s.streamingSpeed);
  const setStreamingSpeed = useUIStore((s) => s.setStreamingSpeed);
  const gameInstantTextReveal = useUIStore((s) => s.gameInstantTextReveal);
  const setGameInstantTextReveal = useUIStore((s) => s.setGameInstantTextReveal);
  const gameMiddleMouseNav = useUIStore((s) => s.gameMiddleMouseNav);
  const setGameMiddleMouseNav = useUIStore((s) => s.setGameMiddleMouseNav);
  const gameTextSpeed = useUIStore((s) => s.gameTextSpeed);
  const setGameTextSpeed = useUIStore((s) => s.setGameTextSpeed);
  const gameAutoPlayDelay = useUIStore((s) => s.gameAutoPlayDelay);
  const setGameAutoPlayDelay = useUIStore((s) => s.setGameAutoPlayDelay);
  const enterToSendRP = useUIStore((s) => s.enterToSendRP);
  const setEnterToSendRP = useUIStore((s) => s.setEnterToSendRP);
  const enterToSendConvo = useUIStore((s) => s.enterToSendConvo);
  const setEnterToSendConvo = useUIStore((s) => s.setEnterToSendConvo);
  const enterToSendGame = useUIStore((s) => s.enterToSendGame);
  const setEnterToSendGame = useUIStore((s) => s.setEnterToSendGame);
  const keepGuidanceAfterRegenerate = useUIStore((s) => s.keepGuidanceAfterRegenerate);
  const setKeepGuidanceAfterRegenerate = useUIStore((s) => s.setKeepGuidanceAfterRegenerate);
  const addCyoaChoicesToMessage = useUIStore((s) => s.addCyoaChoicesToMessage);
  const setAddCyoaChoicesToMessage = useUIStore((s) => s.setAddCyoaChoicesToMessage);
  const confirmBeforeDelete = useUIStore(softDeleteConfirmEnabled);
  const setConfirmBeforeDelete = useUIStore((s) => s.setConfirmBeforeDelete);
  const chatHelpButtonHidden = useUIStore((s) => s.chatHelpButtonHidden ?? false);
  const setChatHelpButtonHidden = useUIStore((s) => s.setChatHelpButtonHidden);
  const featureTipsEnabled = useUIStore((s) => s.featureTipsEnabled);
  const setFeatureTipsEnabled = useUIStore((s) => s.setFeatureTipsEnabled);
  const achievementsEnabled = useUIStore((s) => s.achievementsEnabled);
  const setAchievementsEnabled = useUIStore((s) => s.setAchievementsEnabled);
  const seasonalThemesOn = useUIStoreAtMinute(areSeasonalThemesOn);
  const setSeasonalThemesDisabled = useUIStore((s) => s.setSeasonalThemesDisabled);
  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const setMessagesPerPage = useUIStore((s) => s.setMessagesPerPage);
  const boldDialogue = useUIStore((s) => s.boldDialogue);
  const setBoldDialogue = useUIStore((s) => s.setBoldDialogue);
  const disableInlineNameGradients = useUIStore((s) => s.disableInlineNameGradients);
  const setDisableInlineNameGradients = useUIStore((s) => s.setDisableInlineNameGradients);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const setQuoteFormat = useUIStore((s) => s.setQuoteFormat);
  const convertLatexSymbols = useUIStore((s) => s.convertLatexSymbols);
  const setConvertLatexSymbols = useUIStore((s) => s.setConvertLatexSymbols);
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
  const musicPlayerStarting =
    musicPlayerSource.startsWith("package:") && installedCapabilities.some(isInstalledCapabilityStarting);
  const musicPlayerShows = musicPlayerEnabled && (musicPlayerStarting || musicSources.includes(musicPlayerSource));
  const intuitiveSwipeNavigation = useUIStore((s) => s.intuitiveSwipeNavigation);
  const setIntuitiveSwipeNavigation = useUIStore((s) => s.setIntuitiveSwipeNavigation);
  const intuitiveSwipeRerollLatest = useUIStore((s) => s.intuitiveSwipeRerollLatest);
  const setIntuitiveSwipeRerollLatest = useUIStore((s) => s.setIntuitiveSwipeRerollLatest);
  // Phones in the new layout have no keyboard arrows or double-click: those rows only confused (panel 3, PP11).
  const keyboardRowsHidden = useOverhaulMobile();
  const editLastMessageOnArrowUp = useUIStore((s) => s.editLastMessageOnArrowUp);
  const setEditLastMessageOnArrowUp = useUIStore((s) => s.setEditLastMessageOnArrowUp);
  const editMessageOnDoubleClick = useUIStore((s) => s.editMessageOnDoubleClick);
  const setEditMessageOnDoubleClick = useUIStore((s) => s.setEditMessageOnDoubleClick);
  const alwaysDisplayConversationSwipeMenu = useUIStore((s) => s.alwaysDisplayConversationSwipeMenu);
  const setAlwaysDisplayConversationSwipeMenu = useUIStore((s) => s.setAlwaysDisplayConversationSwipeMenu);
  const alwaysDisplayRoleplaySwipeMenu = useUIStore((s) => s.alwaysDisplayRoleplaySwipeMenu);
  const setAlwaysDisplayRoleplaySwipeMenu = useUIStore((s) => s.setAlwaysDisplayRoleplaySwipeMenu);
  const confirmTouchRegenerate = useUIStore((s) => s.confirmTouchRegenerate);
  const setConfirmTouchRegenerate = useUIStore((s) => s.setConfirmTouchRegenerate);
  const showRoleplayThinkingInMessages = useUIStore((s) => s.showRoleplayThinkingInMessages);
  const setShowRoleplayThinkingInMessages = useUIStore((s) => s.setShowRoleplayThinkingInMessages);
  const keepRoleplayThinkingExpanded = useUIStore((s) => s.keepRoleplayThinkingExpanded);
  const setKeepRoleplayThinkingExpanded = useUIStore((s) => s.setKeepRoleplayThinkingExpanded);
  const gameDialogueDisplayMode = useUIStore((s) => s.gameDialogueDisplayMode);
  const setGameDialogueDisplayMode = useUIStore((s) => s.setGameDialogueDisplayMode);
  const gameTextEffectsEnabled = useUIStore((s) => s.gameTextEffectsEnabled);
  const setGameTextEffectsEnabled = useUIStore((s) => s.setGameTextEffectsEnabled);
  const showCharactersInPersonaPickers = useUIStore((s) => s.showCharactersInPersonaPickers);
  const setShowCharactersInPersonaPickers = useUIStore((s) => s.setShowCharactersInPersonaPickers);
  const guideGenerations = useUIStore((s) => s.guideGenerations);
  const setGuideGenerations = useUIStore((s) => s.setGuideGenerations);
  const contextMenusEnabled = useUIStore((s) => s.contextMenusEnabled);
  const setContextMenusEnabled = useUIStore((s) => s.setContextMenusEnabled);
  const contextMenuSurfaces = useUIStore((s) => s.contextMenuSurfaces);
  const setContextMenuSurfaceEnabled = useUIStore((s) => s.setContextMenuSurfaceEnabled);

  return (
    <div className="flex flex-col gap-3">
      <SettingsIntro>{t("settings.application.intro")}</SettingsIntro>

      <SettingsSection
        title={localizeUi("connections.speechToText.language")}
        description={localizeUi("ui.panels.generalsettings.theAppSLanguageAndTheDocumentationSLanguage")}
        icon={<Languages size="0.875rem" />}
        {...getSettingsSectionAnchorProps("application")}
      >
        <div className="flex flex-col gap-2.5">
          <UILanguageSetting anchorId={getSettingsControlAnchorId("language")} />

          <DocsLanguageSetting />
        </div>
      </SettingsSection>

      {/* New layout: Home's widgets are chosen here (the classic layout keeps Home's Widgets window). */}
      {overhaulLook ? (
        <SettingsSection
          title={localizeUi("settings.sections.home.title")}
          description={localizeUi("settings.sections.home.description")}
          icon={<LayoutGrid size="0.875rem" />}
          {...getSettingsSectionAnchorProps("home")}
        >
          <HomeWidgetsSettings anchorId={getSettingsControlAnchorId("home-widgets")} />
        </SettingsSection>
      ) : null}

      <SettingsSection
        title={localizeUi("ui.panels.generalsettings.confirmationsHelp")}
        description={localizeUi("ui.panels.generalsettings.deleteConfirmationsAndTheChatHelpButton")}
        icon={<ShieldCheck size="0.875rem" />}
        {...getSettingsSectionAnchorProps("confirmations-help")}
      >
        <div className="flex flex-col gap-2.5">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("confirm-before-delete")}
            label={localizeUi("settings.controls.confirmBeforeDelete.label")}
            checked={confirmBeforeDelete}
            onChange={setConfirmBeforeDelete}
            help={localizeUi("settings.controls.confirmBeforeDelete.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("hide-chat-help-button")}
            // Named for what on does (QC panel 7, p3-23): on shows the button; the stored setting still hides it.
            // New layout: chat help has no "?" there; the switch shows or hides its menu item (QC panel 8, V-01).
            label={localizeUi("settings.controls.hideChatHelpButton.label")}
            checked={!chatHelpButtonHidden}
            onChange={(show) => setChatHelpButtonHidden(!show)}
            help={localizeUi(
              overhaulLook
                ? "settings.controls.hideChatHelpButton.overhaulHelp"
                : "settings.controls.hideChatHelpButton.help",
            )}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("feature-tips")}
            label={localizeUi("settings.controls.featureTips.label")}
            checked={featureTipsEnabled}
            onChange={setFeatureTipsEnabled}
            help={localizeUi("settings.controls.featureTips.help")}
          />
          {featureTipsEnabled ? (
            <div className="flex justify-start pl-1.5">
              <button
                type="button"
                className={SETTINGS_BUTTON_CLASS}
                onClick={() => {
                  resetFeatureTips();
                  toast.success(localizeUi("settings.featureTips.reset"));
                }}
              >
                {localizeUi("settings.featureTips.showAgain")}
              </button>
            </div>
          ) : null}
          <WalkthroughSettings />
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("ui.panels.generalsettings.extras")}
        description={localizeUi("ui.panels.generalsettings.achievementsSeasonalThemesAndTheMusicPlayer")}
        icon={<Sparkles size="0.875rem" />}
        {...getSettingsSectionAnchorProps("extras")}
      >
        <div className="flex flex-col gap-2.5">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("achievements")}
            label={localizeUi("home.achievements.title")}
            checked={achievementsEnabled}
            onChange={setAchievementsEnabled}
            help={localizeUi("settings.controls.achievements.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("disable-seasonal-themes")}
            // On means the themes come by themselves (QC panel 7, p3-23); the stored setting still disables them.
            label={localizeUi("settings.controls.disableSeasonalThemes.label")}
            checked={seasonalThemesOn}
            onChange={(on) => setSeasonalThemesDisabled(!on)}
            help={localizeUi("settings.controls.disableSeasonalThemes.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("music-player")}
            label={localizeUi("settings.controls.musicPlayer.label")}
            checked={musicPlayerShows}
            onChange={(on) => {
              // A saved player that no installed agent has gives way to one that can show.
              if (on && !musicPlayerStarting && !musicSources.includes(musicPlayerSource))
                setMusicPlayerSource(musicSources[0]!);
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
      </SettingsSection>

      <SettingsSection
        title={localizeUi("commandCenter.workTitle")}
        description={localizeUi(
          overhaulLook
            ? "settings.sections.omnibar.descriptionInline"
            : "ui.panels.generalsettings.searchQuickAnswersAndProfessorMariTheyOpenIn",
        )}
        icon={<GraduationCap size="0.875rem" />}
        {...getSettingsSectionAnchorProps("omnibar")}
      >
        <div className="flex flex-col gap-2.5">
          {/* New layout: every Search and Professor Mari setting is a row right here. */}
          {overhaulLook ? (
            <OmnibarSettingsInline />
          ) : (
            <>
              {/* Q2: every omnibar and Professor Mari setting lives in the omnibar; this row opens it. */}
              <div className="flex scroll-mt-3 items-center justify-between gap-3 p-1.5">
                <span className="flex min-w-0 items-center gap-1.5 text-xs">
                  <span id="settings-omnibar-row-label">{localizeUi("settings.controls.omnibarSettings.label")}</span>
                  <HelpTooltip text={localizeUi("settings.controls.omnibarSettings.help")} />
                </span>
                <button
                  type="button"
                  id="settings-omnibar-row-open"
                  aria-labelledby="settings-omnibar-row-open settings-omnibar-row-label"
                  className={SETTINGS_BUTTON_CLASS}
                  onClick={() => useUIStore.getState().openOmnibarSettings()}
                >
                  {localizeUi("settings.controls.omnibarSettings.open")}
                </button>
              </div>
            </>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("settings.sections.notifications.title")}
        description={localizeUi("settings.sections.notifications.description")}
        icon={<Bell size="0.875rem" />}
        {...getSettingsSectionAnchorProps("notifications")}
      >
        {/* A div, not a label: a label would open the list on a tap on the help text. */}
        <div
          id={getSettingsControlAnchorId("notification-position")}
          className="mb-3 flex scroll-mt-3 flex-col gap-1.5 text-xs"
        >
          <span>{localizeUi("settings.notifications.position.label")}</span>
          <Select
            value={toastPosition}
            options={[
              { value: "top", label: localizeUi("settings.notifications.position.top") },
              { value: "bottom", label: localizeUi("settings.notifications.position.bottom") },
            ]}
            onChange={setToastPosition}
            label={localizeUi("settings.notifications.position.label")}
            // The same box as the Language picker above it (QC panel 2, G).
            className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] transition-colors hover:border-[var(--primary)]/60"
          />
          <span className="text-[var(--muted-foreground)]">{localizeUi("settings.notifications.position.help")}</span>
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
        description={localizeUi("settings.sections.responses.description")}
        icon={<MessageCircle size="0.875rem" />}
        {...getSettingsSectionAnchorProps("responses")}
      >
        <div className="flex flex-col gap-2.5">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("enable-streaming")}
            label={localize("Type out replies as they arrive (streaming)")}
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
              {/* No bare number: the scale has no unit, so the Slow–Fast ends say it (QC panel 7, p3-09). */}
              <HelpTooltip
                text={localize(
                  "How fast streaming tokens appear on screen. Lower values give a slower typewriter effect so you can read along. Higher values show text almost instantly.",
                )}
              />
            </div>
            <input
              aria-label={localize("Streaming speed")}
              type="range"
              min={1}
              max={100}
              step={1}
              value={streamingSpeed}
              onChange={(e) => setStreamingSpeed(Number(e.target.value))}
              className="w-full accent-[var(--primary)]"
            />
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
            <HelpTooltip
              text={localize(
                "How many messages to load at a time. Click Load more in the chat to see older messages. Set to 0 to load all messages at once.",
              )}
            />
            <DraftNumberInput
              value={messagesPerPage}
              min={0}
              max={500}
              onCommit={(nextValue) => setMessagesPerPage(Math.max(0, Math.min(500, nextValue)))}
              className="mari-chrome-field mari-chrome-field--compact w-16"
            />
          </label>
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("ui.panels.generalsettings.messageBox")}
        description={localizeUi("ui.panels.generalsettings.sendingMessagesQuickRepliesAndTheMicrophone")}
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
              <DeviceScopeTag />
              <HelpTooltip text={localizeUi("settings.controls.sendOnEnter.help")} />
            </div>
            {/* A tick marks each mode where Enter sends, besides the filled chip (panel 4 #18: which were on was unclear). */}
            <div className="flex flex-wrap items-center gap-1" data-send-on-enter-modes="">
              <button
                type="button"
                onClick={() => setEnterToSendRP(!enterToSendRP)}
                aria-pressed={enterToSendRP}
                className={SETTINGS_BUTTON_CLASS}
              >
                {enterToSendRP ? <Check size="0.75rem" aria-hidden="true" /> : null}
                {localizeUi("settings.modes.roleplay")}
              </button>
              <button
                type="button"
                onClick={() => setEnterToSendConvo(!enterToSendConvo)}
                aria-pressed={enterToSendConvo}
                className={SETTINGS_BUTTON_CLASS}
              >
                {enterToSendConvo ? <Check size="0.75rem" aria-hidden="true" /> : null}
                {localizeUi("settings.modes.conversations")}
              </button>
              <button
                type="button"
                onClick={() => setEnterToSendGame(!enterToSendGame)}
                aria-pressed={enterToSendGame}
                className={SETTINGS_BUTTON_CLASS}
              >
                {enterToSendGame ? <Check size="0.75rem" aria-hidden="true" /> : null}
                {localizeUi("settings.modes.game")}
              </button>
            </div>
          </div>

          {/* One click for the SillyTavern key habits (QC p3-06): on when all are already set; off restores the defaults. */}
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("sillytavern-keys")}
            label={localizeUi("settings.controls.sillyTavernKeys.label")}
            checked={sillyTavernKeysOn({ enterToSendRP, intuitiveSwipeNavigation, intuitiveSwipeRerollLatest })}
            onChange={setSillyTavernKeys}
            help={localizeUi("settings.controls.sillyTavernKeys.help")}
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
            anchorId={getSettingsControlAnchorId("show-characters-in-persona-pickers")}
            label={localizeUi("settings.controls.showCharactersInPersonaPickers.label")}
            checked={showCharactersInPersonaPickers}
            onChange={setShowCharactersInPersonaPickers}
            help={localizeUi("settings.controls.showCharactersInPersonaPickers.description")}
          />

          <div className="flex flex-col gap-1.5">
            <ToggleSetting
              anchorId={getSettingsControlAnchorId("context-menus")}
              label={localizeUi("settings.controls.contextMenus.label")}
              checked={contextMenusEnabled}
              onChange={setContextMenusEnabled}
              help={localizeUi("settings.controls.contextMenus.help")}
            />
            <fieldset
              disabled={!contextMenusEnabled}
              data-off={contextMenusEnabled ? undefined : ""}
              className="ov-trk-fieldset flex flex-col"
            >
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("context-menus-library")}
                label={localizeUi("settings.controls.contextMenus.surface.library")}
                checked={contextMenuSurfaces.library}
                onChange={(on) => setContextMenuSurfaceEnabled("library", on)}
              />
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("context-menus-chat")}
                label={localizeUi("settings.controls.contextMenus.surface.chat")}
                checked={contextMenuSurfaces.chat}
                onChange={(on) => setContextMenuSurfaceEnabled("chat", on)}
              />
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("context-menus-chatBackground")}
                label={localizeUi("settings.controls.contextMenus.surface.chatBackground")}
                checked={contextMenuSurfaces.chatBackground}
                onChange={(on) => setContextMenuSurfaceEnabled("chatBackground", on)}
              />
            </fieldset>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("ui.panels.generalsettings.editingSwipes")}
        description={localizeUi("ui.panels.generalsettings.editingMessagesSwipingBetweenRepliesAndTheSwipeMenu")}
        icon={<Repeat size="0.875rem" />}
        {...getSettingsSectionAnchorProps("editing-swipes")}
      >
        <div className="flex flex-col gap-2.5">
          {keyboardRowsHidden ? null : (
            <>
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
            </>
          )}
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("guide-generations")}
            label={localizeUi("settings.controls.guideGenerations.label")}
            checked={guideGenerations}
            onChange={setGuideGenerations}
            help={localizeUi("settings.controls.guideGenerations.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("conversation-always-display-swipe-menu")}
            label={localize("Show swipe arrows from the first reply (Conversation)")}
            checked={alwaysDisplayConversationSwipeMenu}
            onChange={setAlwaysDisplayConversationSwipeMenu}
            help={localizeUi("settings.controls.alwaysDisplaySwipeMenu.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("roleplay-always-display-swipe-menu")}
            label={localize("Show swipe arrows from the first reply (Roleplay)")}
            checked={alwaysDisplayRoleplaySwipeMenu}
            onChange={setAlwaysDisplayRoleplaySwipeMenu}
            help={localizeUi("settings.controls.alwaysDisplaySwipeMenu.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("confirm-touch-regenerate")}
            label={localizeUi("settings.controls.confirmTouchRegenerate.label")}
            checked={confirmTouchRegenerate}
            onChange={setConfirmTouchRegenerate}
            help={localizeUi("settings.controls.confirmTouchRegenerate.helpOnce")}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("connections.decision.thinkingLabel")}
        description={localizeUi("ui.panels.generalsettings.howTheAiSReasoningShowsInRoleplayMessages")}
        icon={<Brain size="0.875rem" />}
        {...getSettingsSectionAnchorProps("thinking")}
      >
        <div className="flex flex-col gap-2.5">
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
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("ui.panels.generalsettings.textFormatting")}
        description={localizeUi("settings.sections.textRules.description")}
        icon={<FileText size="0.875rem" />}
        {...getSettingsSectionAnchorProps("text-rules")}
      >
        <div className="flex flex-col gap-2.5">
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
              <HelpTooltip
                text={localize(
                  "Choose how straight and smart quotation marks are unified in chat inputs and displayed AI output.",
                )}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUOTE_FORMAT_OPTIONS.map((option) => {
                const active = quoteFormat === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuoteFormat(option.id)}
                    className={SETTINGS_CHOICE_CARD_CLASS}
                  >
                    <span className="font-semibold">{localizeUi(option.label)}</span>
                    <span className="text-[0.625rem] opacity-80">{option.sample}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("ui.panels.generalsettings.gameText")}
        description={localizeUi("ui.panels.generalsettings.howGameModeTextAppearsPlaysAndMovesOn")}
        icon={<ScrollText size="0.875rem" />}
        {...getSettingsSectionAnchorProps("game-playback")}
      >
        <div className="flex flex-col gap-2.5">
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("game-instant-text-reveal")}
            label={localizeUi("settings.controls.gameInstantText.label")}
            checked={gameInstantTextReveal}
            onChange={setGameInstantTextReveal}
            help={localizeUi("settings.controls.gameInstantText.help")}
          />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("game-middle-mouse-navigation")}
            label={localizeUi("settings.controls.gameMouseNavigation.label")}
            checked={gameMiddleMouseNav}
            onChange={setGameMiddleMouseNav}
            help={localizeUi("settings.controls.gameMouseNavigation.help")}
          />

          {!gameInstantTextReveal && (
            <label
              id={getSettingsControlAnchorId("game-narration-speed")}
              className="flex scroll-mt-3 flex-col gap-1.5 rounded-lg p-1 transition-colors hover:bg-[var(--accent)]/50"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs">{localize("Game narration speed")}</span>
                {/* No bare number: the scale has no unit, so the Slow–Fast ends say it (QC panel 7, p3-09). */}
                <HelpTooltip
                  text={localize(
                    "How fast the typewriter effect displays narration text in Game mode. Lower values give a slower cinematic reveal. Higher values show text almost instantly.",
                  )}
                />
              </div>
              <input
                aria-label={localize("Game narration speed")}
                type="range"
                min={1}
                max={100}
                step={1}
                value={gameTextSpeed}
                onChange={(e) => setGameTextSpeed(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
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
                {t("settings.units.secondsShort", {
                  value: new Intl.NumberFormat(localization.resolvedLanguage ?? localization.language, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(gameAutoPlayDelay / 1000),
                })}
              </span>
              <HelpTooltip
                text={localize(
                  "Pause between each narration segment when auto-play is enabled in Game mode. Enable auto-play via the ▶ button next to Next.",
                )}
              />
            </div>
            <input
              aria-label={localize("Game auto-play segment delay")}
              type="range"
              min={200}
              max={5000}
              step={100}
              value={gameAutoPlayDelay}
              onChange={(e) => setGameAutoPlayDelay(Number(e.target.value))}
              className="w-full accent-[var(--primary)]"
            />
            <div className="flex justify-between text-[0.625rem] text-[var(--muted-foreground)]">
              <span>{t("settings.common.short")}</span>
              <span>{t("settings.common.long")}</span>
            </div>
          </label>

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
            {/* New layout: a dropdown; the picked option's description is the hint under it. */}
            {overhaulLook ? (
              <div
                id={getSettingsControlAnchorId("game-dialogue-display")}
                className="flex scroll-mt-3 flex-col gap-1.5 text-xs"
              >
                <Select
                  value={gameDialogueDisplayMode}
                  options={GAME_DIALOGUE_DISPLAY_OPTIONS.map((opt) => ({
                    value: opt.id,
                    label: localizeUi(opt.label),
                  }))}
                  onChange={setGameDialogueDisplayMode}
                  label={localizeUi("ui.panels.appearancesettings.gameDialogueDisplay")}
                  className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 ring-1 ring-[var(--border)]"
                />
                <span className="text-[var(--muted-foreground)]">
                  {localizeUi(
                    GAME_DIALOGUE_DISPLAY_OPTIONS.find((opt) => opt.id === gameDialogueDisplayMode)?.desc ??
                      GAME_DIALOGUE_DISPLAY_OPTIONS[0]!.desc,
                  )}
                </span>
              </div>
            ) : (
              <div
                id={getSettingsControlAnchorId("game-dialogue-display")}
                className="grid scroll-mt-3 grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {GAME_DIALOGUE_DISPLAY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={gameDialogueDisplayMode === opt.id}
                    onClick={() => setGameDialogueDisplayMode(opt.id)}
                    className={SETTINGS_CHOICE_CARD_CLASS}
                  >
                    <span className="font-semibold">{localizeUi(opt.label)}</span>
                    <span className="text-[0.625rem] leading-tight text-[var(--muted-foreground)]">
                      {localizeUi(opt.desc)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("game-text-effects")}
            label={localizeUi("settings.controls.gameTextEffects.label")}
            checked={gameTextEffectsEnabled}
            onChange={setGameTextEffectsEnabled}
            help={localizeUi("settings.controls.gameTextEffects.help")}
          />
        </div>
      </SettingsSection>
    </div>
  );
}

function OverallGenerationSettings() {
  const { t: localizeUi } = useUiTranslation();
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
      title={localizeUi("ui.panels.overallgenerationsettings.generationDefaults")}
      description={localizeUi("ui.panels.overallgenerationsettings.behaviourSharedByImageAndVideoGeneration")}
      icon={<WandSparkles size="0.875rem" />}
      {...getSettingsSectionAnchorProps("overall-generations")}
    >
      <div className="flex flex-col gap-2.5">
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("queue-media-generation")}
          label={localizeUi("settings.controls.queueMedia.label")}
          checked={queueImageGenerationRequests}
          onChange={setQueueImageGenerationRequests}
          help={localizeUi("settings.controls.queueMedia.help")}
        />
        <ToggleSetting
          anchorId={getSettingsControlAnchorId("image-prompt-review")}
          label={localizeUi("ui.panels.overallgenerationsettings.reviewPromptsBeforeSending")}
          checked={reviewImagePromptsBeforeSend}
          onChange={setReviewImagePromptsBeforeSend}
          help={localizeUi("settings.controls.reviewMediaPrompts.help")}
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
            <input
              type="range"
              min={1}
              max={100}
              step={1}
              aria-label={localizeUi("settings.controls.generatedImageWebpQuality.label")}
              value={generatedImageWebpQuality}
              onChange={(event) => setGeneratedImageWebpQuality(Number(event.target.value))}
              className="w-full accent-[var(--primary)]"
            />
          </label>
        )}
      </div>
    </SettingsSection>
  );
}

/**
 * Image generation lives in the Image settings window; this section says what is set and opens it on the right tab.
 * Each line keeps its settings search id, so a search for a size or for style profiles still lands here.
 */
function ImageGenerationSettings() {
  const { t: localizeUi } = useUiTranslation();
  const openImageSettings = useUIStore((s) => s.openImageSettings);
  const imageStyleProfiles = useUIStore((s) => s.imageStyleProfiles);
  const canvases = useImageCanvases();
  const styles = normalizeImageStyleProfileSettings(imageStyleProfiles);
  const defaultStyle = styles.profiles.find((profile) => profile.id === styles.defaultProfileId)?.name ?? "";
  const line = (id: string | null, label: string, value: string, tab: ImageSettingsTab) => (
    <button
      key={id ?? label}
      type="button"
      id={id ? getSettingsControlAnchorId(id) : undefined}
      onClick={() => openImageSettings(tab)}
      title={localizeUi("imageSettings.generations.open")}
      className="grid min-h-8 scroll-mt-3 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-md px-2 text-start text-xs transition-colors hover:bg-[var(--secondary)]"
    >
      <span className="min-w-0 truncate text-[var(--foreground)]">{label}</span>
      <span className="truncate text-[var(--muted-foreground)]">{value}</span>
      {/* Read-only here: the chevron says the line opens Image settings, where the value is changed. */}
      <ChevronRight size="0.8125rem" aria-hidden="true" className="text-[var(--muted-foreground)]" />
    </button>
  );

  return (
    <SettingsSection
      title={localizeUi("settings.sections.imageGeneration.title")}
      description={localizeUi("settings.sections.imageGeneration.componentDescription")}
      icon={<Image size="0.875rem" />}
      {...getSettingsSectionAnchorProps("image-generation")}
    >
      <div className="flex flex-col gap-2.5">
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("imageSettings.generations.intro")}
        </p>
        <div className="flex flex-col">
          {line(
            "image-style-profiles",
            localizeUi("ui.panels.imagestyleprofileseditor.defaultStyle"),
            defaultStyle,
            "styles",
          )}
          {canvases.map((canvas) =>
            line(canvas.id, localizeUi(canvas.labelKey), `${canvas.width} × ${canvas.height}`, "canvases"),
          )}
          {line(
            null,
            localizeUi("imageSettings.tabs.prompts"),
            localizeUi("imageSettings.generations.templates"),
            "prompts",
          )}
        </div>
        <button type="button" onClick={() => openImageSettings()} className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}>
          <SlidersHorizontal size="0.8125rem" />
          {localizeUi("imageSettings.generations.open")}
        </button>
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
      description={localizeUi("settings.sections.videoGeneration.componentDescription")}
      icon={<Film size="0.875rem" />}
      {...getSettingsSectionAnchorProps("video-generation")}
    >
      {videoSettingsQuery.isLoading ? (
        <div className="flex items-center gap-2 rounded-lg bg-[var(--background)]/55 px-3 py-2 text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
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
                className="mari-chrome-field mari-chrome-field--compact min-w-0"
                ariaLabel="Scene video fallback length in seconds"
              />
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("settings.units.secondsAfterField")}
              </span>
            </div>
          </div>

          {hasSetting("video-call-clips") && (
            <div className="rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)]">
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
                        className="mari-chrome-field mari-chrome-field--compact min-w-0"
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
                    className="mari-chrome-field mari-chrome-field--compact min-w-0"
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
                })}{" "}
                {saveVideoSettings.isPending ? localizeUi("chat.settings.inlineEditor.saving") : ""}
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
                  className="mari-chrome-field mari-chrome-field--compact min-w-0"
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
                className="mari-chrome-field mari-chrome-field--compact w-16 min-w-0"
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
  const overhaulLook = useOverhaulLook();
  const rescanGameAssets = useRescanGameAssets();
  const openGameAssetsFolder = useOpenGameAssetsFolder();
  const openGameAssetsBrowser = useUIStore((s) => s.openGameAssetsBrowser);
  const meaningMatch = useAssetMeaningMatch();
  const ownSearchRuns = useSmallModelsRun();
  const embeddingDefault = useDefaultEmbeddingConnection();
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
        toast.error(
          reason?.status === "rejected" && reason.reason instanceof Error
            ? reason.reason.message
            : localizeUi("ui.panels.gameassetssettings.assetUploadsFailed", { count: failed }),
        );
      }
      setAssetFiles([]);
    } finally {
      setAssetUploading(false);
    }
  };

  // New layout: the browser, uploads, rescan and folder shortcuts live on Library > Assets > Game assets, so this
  // section only points there instead of repeating them (QC panel 2, E2).
  if (overhaulLook)
    return (
      <SettingsSection
        title={localizeUi("settings.sections.gameAssets.title")}
        description={localizeUi("settings.sections.gameAssets.libraryDescription")}
        icon={<FolderOpen size="0.875rem" />}
        {...getSettingsSectionAnchorProps("game-assets")}
      >
        <div className="ov-set-linkrow">
          <span>{localizeUi("library.sections.gameAssets")}</span>
          <button type="button" className="ov-btn" onClick={() => openLibrarySection("game-assets")}>
            <FolderOpen size={14} aria-hidden="true" />
            {localizeUi("settings.gameAssets.openLibrary")}
          </button>
        </div>
      </SettingsSection>
    );

  return (
    <SettingsSection
      title={localizeUi("settings.sections.gameAssets.title")}
      description={localizeUi("settings.sections.gameAssets.componentDescription")}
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
          description={localizeUi("settings.gameAssets.meaningMatch.description")}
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
              className="mari-chrome-field mari-chrome-field--compact w-full pointer-coarse:min-h-9"
            />
          </div>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.gameassetssettings.folder")}
            </span>
            <input
              value={assetSubcategory}
              onChange={(e) => setAssetSubcategory(e.target.value)}
              placeholder={assetCategoryMeta.defaultFolder}
              className="w-full pointer-coarse:min-h-9"
            />
          </label>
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

        <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.gameassetssettings.audioSupportsMp3OggWavFlacM4aAacAnd")}
        </p>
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
  const colorRoles = getChatWidgetColorRoles(colorStyle);
  const showsTextColor = colorRoles.split(" ").includes("text");
  useEffect(() => (showsTextColor ? holdChatWidgetTextLeaves() : undefined), [showsTextColor]);
  const presetIconClassName =
    preset !== "default" || colorStyle["--mari-widget-custom-border"] ? "mari-rgb-static-icon" : undefined;
  return (
    <span
      aria-hidden="true"
      data-chat-widget-preview
      data-chat-widget-colors={colorRoles || undefined}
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

/**
 * A custom theme made for the other colour scheme is off until the app is back in its scheme (lib/theme-css.ts
 * themeShowsInScheme). This says so where it would otherwise look broken: under Color scheme and on the theme's row.
 */
function ThemeSchemeNote({ theme, className }: { theme: Pick<Theme, "name" | "meta"> | null; className?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const scheme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const madeFor = theme?.meta?.colorScheme;
  if (!theme || (madeFor !== "dark" && madeFor !== "light") || themeShowsInScheme(madeFor, scheme)) return null;
  const schemeName = (value: "dark" | "light") =>
    localizeUi(value === "light" ? "ui.panels.appearancesettings.light" : "ui.panels.appearancesettings.dark");
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.625rem] text-[var(--muted-foreground)]",
        className,
      )}
      data-theme-scheme-note=""
    >
      <span>
        {localizeUi("theming.scheme.madeForOther", {
          name: theme.name,
          madeFor: schemeName(madeFor),
          scheme: schemeName(scheme),
        })}
      </span>
      <button type="button" className={SETTINGS_BUTTON_CLASS} onClick={() => setTheme(madeFor)}>
        {localizeUi("theming.scheme.switchTo", { scheme: schemeName(madeFor) })}
      </button>
    </p>
  );
}

/**
 * Under the Background and Accent pickers: a live contrast check with "Fix for me", and a note when
 * the active custom theme sets the same colour (the theme wins over the picker).
 */
function ThemeColorNotes({
  kind,
  value,
  background,
  themeCss,
  themeName,
  onFix,
}: {
  kind: "background" | "accent" | "text";
  value: string;
  background: string;
  themeCss: string | null;
  themeName: string | null;
  onFix: (color: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const theme = useUIStore((s) => s.theme);
  const themeOverrides =
    kind !== "text" &&
    !!themeCss &&
    (kind === "background"
      ? themeSetsVariable(themeCss, "--background")
      : themeSetsVariable(themeCss, "--primary") || themeSetsVariable(themeCss, "--marinara-app-accent-solid"));
  // Text colour of the scheme on screen; the background check compares against it.
  const [foreground, setForeground] = useState("");
  // A text colour is checked against the background on screen.
  const [pageBackground, setPageBackground] = useState("");
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const root = getComputedStyle(document.documentElement);
      setForeground(root.getPropertyValue("--foreground").trim());
      setPageBackground(root.getPropertyValue("--background").trim());
    });
    return () => cancelAnimationFrame(frame);
  }, [theme, themeCss, value]);
  const against = kind === "text" ? pageBackground : background;
  const target = kind === "accent" ? 3 : 4.5;
  const ratio =
    kind === "background"
      ? foreground
        ? cssContrast(foreground, value)
        : null
      : against
        ? cssContrast(value, against)
        : null;
  const low = ratio !== null && ratio < target;
  const fix = () => {
    // A background is fixed past the minimum, to comfortable reading (7:1); accents and text to the minimum.
    const fixed = kind === "background" ? fixContrast(value, foreground, 7) : fixContrast(value, against, target);
    if (fixed) onFix(fixed);
  };
  if (!low && !themeOverrides) return null;
  return (
    <div className="mt-1 flex flex-col gap-1 text-[0.625rem]">
      {low ? (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--destructive)]">
          <span>
            {localizeUi(
              kind === "background"
                ? "theming.pickers.lowContrastBackground"
                : kind === "text"
                  ? "theming.pickers.lowContrastText"
                  : "theming.pickers.lowContrastAccent",
              {
                ratio: ratio!.toFixed(1),
                target: target.toFixed(1).replace(/\.0$/, ""),
              },
            )}
          </span>
          <button type="button" className={SETTINGS_BUTTON_CLASS} onClick={fix}>
            {localizeUi("theming.pickers.fixForMe")}
          </button>
        </p>
      ) : null}
      {themeOverrides ? (
        <p className="text-[var(--muted-foreground)]">
          {localizeUi("theming.pickers.themeOverrides", { name: themeName ?? "" })}
        </p>
      ) : null}
    </div>
  );
}

function AppearanceSettings({
  group = "app",
  afterTheme,
}: {
  group?: AppearanceGroup;
  /** New layout: a section shown right after Theme (CSS themes sits there, beside the theme it restyles). */
  afterTheme?: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const overhaulLook = useOverhaulLook();
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const themeAuto = useUIStore((s) => s.themeAuto);
  const setThemeAuto = useUIStore((s) => s.setThemeAuto);
  const themeDayStart = useUIStore((s) => s.themeDayStart);
  const themeNightStart = useUIStore((s) => s.themeNightStart);
  const setThemeDayHours = useUIStore((s) => s.setThemeDayHours);
  const sharedSidebarWidth = useUIStore(selectSharedSidebarWidth);
  const setSidebarWidth = useUIStore((state) => state.setSidebarWidth);
  const setRightPanelWidth = useUIStore((state) => state.setRightPanelWidth);
  // The accent picker edits the scheme on screen; each scheme keeps its own (batch 2). Background color has
  // no picker any more (retired upstream); a theme can still set one per scheme, and the accent notes check
  // contrast against it.
  const appBackgroundColor = useUIStore((s) =>
    s.theme === "light" ? s.appBackgroundColorLight : s.appBackgroundColor,
  );
  const darkAccentColor = useUIStore((s) => s.appAccentColor);
  const appAccentColor = useUIStore((s) =>
    s.theme === "light" && s.appAccentColorLight.trim() ? s.appAccentColorLight : s.appAccentColor,
  );
  const setAppAccentColor = useUIStore((s) => (s.theme === "light" ? s.setAppAccentColorLight : s.setAppAccentColor));
  const { data: appearanceThemes = [] } = useThemes();
  const appearanceCustomTheme = appearanceThemes.find((item) => item.isActive) ?? null;
  // Only a theme that is on in this scheme sets the picker colours (a Dark-only theme is off in Light).
  const appearanceThemeShowing =
    appearanceCustomTheme && themeShowsInScheme(appearanceCustomTheme.meta?.colorScheme, theme)
      ? appearanceCustomTheme
      : null;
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
  // Accessibility › Reduce motion turns ambient effects down too, so this switch shows on and locked meanwhile.
  const a11yReduceMotion = useUIStore((s) => s.a11yReduceMotion);
  const chatListShowTime = useUIStore((s) => s.chatListShowTime);
  const setChatListShowTime = useUIStore((s) => s.setChatListShowTime);
  const chatListShowMessages = useUIStore((s) => s.chatListShowMessages);
  const sidebarSide = useUIStore((s) => s.sidebarSide);
  const setSidebarSide = useUIStore((s) => s.setSidebarSide);
  const setChatListShowMessages = useUIStore((s) => s.setChatListShowMessages);
  const diceRollsAsText = useUIStore((s) => s.diceRollsAsText);
  const setDiceRollsAsText = useUIStore((s) => s.setDiceRollsAsText);
  const defaultAppBackgroundColor = getDefaultAppBackgroundColor(theme);
  const displayedAppBackgroundColor =
    appBackgroundColor.trim().toLowerCase() === defaultAppBackgroundColor.toLowerCase() ? "" : appBackgroundColor;
  const defaultAppAccentColor = getDefaultAppAccentColor();
  const displayedAppAccentColor =
    appAccentColor.trim().toLowerCase() === defaultAppAccentColor.toLowerCase() ? "" : appAccentColor;
  const visualTheme = useUIStore((s) => s.visualTheme);
  // What the empty Accent picker shows: the visual style's own accent, as the buttons on screen show it.
  const styleDefaultAccent = getVisualStyleDefaultAccent(visualTheme, theme);
  const setVisualTheme = useUIStore((s) => s.setVisualTheme);
  const localize = useLocalizedUiText();
  const overhaulDesktop = useOverhaulActive();
  const overhaulLayoutEnabled = useOverhaulStore((s) => s.enabled);
  const setOverhaulLayoutEnabled = useOverhaulStore((s) => s.setEnabled);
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
  const chatArtBehindPanels = useUIStore((s) => s.chatArtBehindPanels);
  const setChatArtBehindPanels = useUIStore((s) => s.setChatArtBehindPanels);
  const setChatBackgroundBlur = useUIStore((s) => s.setChatBackgroundBlur);
  const chatBackgroundOverlays = useUIStore((s) => s.chatBackgroundOverlays);
  const setChatBackgroundOverlays = useUIStore((s) => s.setChatBackgroundOverlays);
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
  // Persist background changes to the active chat's metadata immediately so
  // a clear (or pick) survives chat switches and page reloads. The effect-based
  // persist in ChatArea covers other sources (agents/scene/slash commands), but
  // for the Settings UI we wire the mutation directly to the click to remove
  // any timing ambiguity around clearing.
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
  const conversationAvatarShape = useUIStore((s) => s.conversationAvatarShape);
  const setConversationAvatarShape = useUIStore((s) => s.setConversationAvatarShape);
  const phoneChatAvatars = useUIStore((s) => s.phoneChatAvatars);
  const setPhoneChatAvatars = useUIStore((s) => s.setPhoneChatAvatars);
  const weatherEffects = useUIStore((s) => s.weatherEffects);
  const setWeatherEffects = useUIStore((s) => s.setWeatherEffects);
  // Text appearance
  // Text pickers edit the scheme on screen; Light mode follows Dark until it has its own value.
  const lightTextScheme = theme === "light";
  const chatFontColor = useUIStore(selectChatFontColor);
  const setChatFontColor = useUIStore((s) => (lightTextScheme ? s.setChatFontColorLight : s.setChatFontColor));
  const defaultDialogueColor = useUIStore(selectDefaultDialogueColor);
  const setDefaultDialogueColor = useUIStore((s) =>
    lightTextScheme ? s.setDefaultDialogueColorLight : s.setDefaultDialogueColor,
  );
  const chatChromeTextColor = useUIStore(selectChatChromeTextColor);
  const setChatChromeTextColor = useUIStore((s) =>
    lightTextScheme ? s.setChatChromeTextColorLight : s.setChatChromeTextColor,
  );
  const textFollowsDark = useUIStore(
    (s) =>
      s.theme === "light" &&
      ((!s.chatFontColorLight && !!s.chatFontColor) ||
        (!s.defaultDialogueColorLight && !!s.defaultDialogueColor) ||
        (!s.chatChromeTextColorLight && !!s.chatChromeTextColor) ||
        (!s.textStrokeColorLight && s.textStrokeWidth > 0 && s.textStrokeColor !== "#000000")),
  );
  const schemeSuffix = ` (${localizeUi(lightTextScheme ? "ui.panels.appearancesettings.light" : "ui.panels.appearancesettings.dark")})`;
  const chatFontOpacity = useUIStore((s) => s.chatFontOpacity);
  const setChatFontOpacity = useUIStore((s) => s.setChatFontOpacity);
  const roleplayReducedPaintEffects = useUIStore((s) => s.roleplayReducedPaintEffects);
  const setRoleplayReducedPaintEffects = useUIStore((s) => s.setRoleplayReducedPaintEffects);
  const roleplayAvatarStyle = useUIStore((s) => s.roleplayAvatarStyle);
  const setRoleplayAvatarStyle = useUIStore((s) => s.setRoleplayAvatarStyle);
  const roleplayAvatarScale = useUIStore((s) => s.roleplayAvatarScale);
  const setRoleplayAvatarScale = useUIStore((s) => s.setRoleplayAvatarScale);
  const roleplayStretchMessages = useUIStore((s) => s.roleplayStretchMessages);
  const hideMessageNameRule = useUIStore((s) => s.hideMessageNameRule);
  const setHideMessageNameRule = useUIStore((s) => s.setHideMessageNameRule);
  const setRoleplayStretchMessages = useUIStore((s) => s.setRoleplayStretchMessages);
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
  const conversationBubbleWidthPercent = useUIStore((s) => s.conversationBubbleWidthPercent);
  const setConversationBubbleWidthPercent = useUIStore((s) => s.setConversationBubbleWidthPercent);
  const conversationMessageBoxWidthPercent = useUIStore((s) => s.conversationMessageBoxWidthPercent);
  const setConversationMessageBoxWidthPercent = useUIStore((s) => s.setConversationMessageBoxWidthPercent);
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
  const chatListBackgrounds = useUIStore((s) => s.chatListBackgrounds);
  const setChatListBackgrounds = useUIStore((s) => s.setChatListBackgrounds);
  const gameAvatarScale = useUIStore((s) => s.gameAvatarScale);
  const setGameAvatarScale = useUIStore((s) => s.setGameAvatarScale);
  const gameFullBodySpriteScale = useUIStore((s) => s.gameFullBodySpriteScale);
  const setGameFullBodySpriteScale = useUIStore((s) => s.setGameFullBodySpriteScale);
  const textStrokeWidth = useUIStore((s) => s.textStrokeWidth);
  const setTextStrokeWidth = useUIStore((s) => s.setTextStrokeWidth);
  const textStrokeColor = useUIStore(selectTextStrokeColor);
  const setTextStrokeColor = useUIStore((s) => (lightTextScheme ? s.setTextStrokeColorLight : s.setTextStrokeColor));

  // Custom fonts — query is pre-warmed in App.tsx, no fetch here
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
  // Fonts the active custom theme brings, so a font a theme picked can be seen and changed here.
  const themeFontOptions = React.useMemo(() => {
    const active = appearanceThemes.find((theme) => theme.isActive);
    const seen = new Set(customFontOptions.map((font) => font.family));
    const fonts: Array<{ family: string; theme: string }> = [];
    for (const font of active?.meta?.fonts ?? []) {
      if (!font.family || seen.has(font.family)) continue;
      seen.add(font.family);
      fonts.push({ family: font.family, theme: active!.name });
    }
    return fonts;
  }, [appearanceThemes, customFontOptions]);
  const missingFontFamily =
    fontFamily &&
    !customFontOptions.some((font) => font.family === fontFamily) &&
    !themeFontOptions.some((font) => font.family === fontFamily)
      ? fontFamily
      : null;
  const unavailableWidgetFont =
    chatWidgetFont.startsWith("custom:") &&
    !customFontOptions.some((font) => `custom:${font.family}` === chatWidgetFont)
      ? chatWidgetFont.slice("custom:".length)
      : null;

  // Google Fonts download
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
      : roleplayAvatarStyle === "panel" || roleplayAvatarStyle === "faded"
        ? {
            width: (roleplayAvatarStyle === "faded" ? 3.4 : 2.6) * roleplayAvatarScale,
            height: 2 * roleplayAvatarScale,
          }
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

  // Conversation layout preview: rows or bubbles with the picked avatar shape (a picture, kept in both layouts).
  const conversationWidthControls = (
    <>
      <div id={getSettingsControlAnchorId("conversation-bubble-width")} className="grid scroll-mt-3 gap-2">
        <ToggleSetting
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
              <input
                id="conversation-bubble-width-percent"
                type="range"
                min={40}
                max={100}
                step={1}
                value={conversationBubbleWidthPercent}
                onChange={(event) => setConversationBubbleWidthPercent(Number(event.target.value))}
                className="min-w-0 flex-1 accent-[var(--primary)]"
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
      <div id={getSettingsControlAnchorId("conversation-message-box-width")} className="grid scroll-mt-3 gap-2">
        <ToggleSetting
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
              <input
                id="conversation-message-box-width-percent"
                type="range"
                min={40}
                max={100}
                step={1}
                value={conversationMessageBoxWidthPercent}
                onChange={(event) => setConversationMessageBoxWidthPercent(Number(event.target.value))}
                className="min-w-0 flex-1 accent-[var(--primary)]"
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
    </>
  );
  const conversationLayoutPreview = (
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
  );

  return (
    <div className="flex flex-col gap-3">
      <SettingsIntro>
        {localizeUi("ui.panels.appearancesettings.visualPreferencesGroupedByGlobalChromeTextConversationRoleplay")}
      </SettingsIntro>

      {group === "app" && (
        <>
          <h2 className="text-sm font-semibold" data-appearance-group="general">
            {localizeUi("settings.appearance.groups.general")}
          </h2>
          <SettingsSection
            title={localizeUi("commandCenter.controls.theme")}
            // One sentence that says which of the four look pickers does what (QC panel 8, V-91).
            description={localizeUi("settings.appearance.lookPickers")}
            icon={<Paintbrush size="0.875rem" />}
            {...getSettingsSectionAnchorProps("app-style")}
          >
            <div className="flex flex-col gap-3">
              {/* Last in Theme on every device, as on a phone: a reset sits after the settings it resets. */}
              <div className="ovm-risky--last order-last flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    void showConfirmDialog({
                      title: localizeUi("ui.panels.appearancesettings.resetAppearance"),
                      message: localizeUi("settings.actions.resetAppearance"),
                      confirmLabel: localizeUi("ui.panels.appearancesettings.resetAppearance"),
                      cancelLabel: localizeUi("chat.delete.dialog.cancel"),
                    }).then((confirmed) => {
                      if (confirmed) handleResetAppearance();
                    });
                  }}
                  disabled={setActiveSyncedTheme.isPending}
                  className={SETTINGS_BUTTON_CLASS}
                  title={localizeUi("settings.actions.resetAppearance")}
                >
                  {setActiveSyncedTheme.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                  {localizeUi("ui.panels.appearancesettings.resetAppearance")}
                </button>
              </div>
              <div id={getSettingsControlAnchorId("visual-theme")} className="flex scroll-mt-3 flex-col gap-2">
                <div className="flex items-center gap-1.5">
                  {/* The new layout's labels have no icon before them; this was the only one (QC panel 8, p9-13). */}
                  {overhaulLook ? null : (
                    <Paintbrush size="0.75rem" className="text-[var(--marinara-chat-chrome-button-text-active)]" />
                  )}
                  <span className="text-xs font-medium">{localizeUi("ui.panels.appearancesettings.visualStyle")}</span>
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.chooseHowTheEntireAppLooksMarinaraUsesA")}
                  />
                </div>
                {/* New layout: a dropdown; the picked style's description is the hint under it. */}
                {overhaulLook ? (
                  <>
                    <Select
                      value={visualTheme}
                      options={VISUAL_STYLE_OPTIONS.map((opt) => ({ value: opt.id, label: localizeUi(opt.label) }))}
                      onChange={setVisualTheme}
                      label={localizeUi("ui.panels.appearancesettings.visualStyle")}
                      className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs ring-1 ring-[var(--border)]"
                    />
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {localizeUi(
                        VISUAL_STYLE_OPTIONS.find((opt) => opt.id === visualTheme)?.descKey ??
                          VISUAL_STYLE_OPTIONS[0].descKey,
                      )}
                    </span>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {VISUAL_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={visualTheme === opt.id}
                        onClick={() => setVisualTheme(opt.id)}
                        className={SETTINGS_CHOICE_CARD_CLASS}
                      >
                        <span className="font-semibold">{localizeUi(opt.label)}</span>
                        <span className="text-[0.625rem] text-[var(--muted-foreground)] leading-tight">
                          {localizeUi(opt.descKey)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <ToggleSetting
                scope="device"
                anchorId={getSettingsControlAnchorId("overhaul-layout")}
                label={localize("New layout")}
                checked={overhaulLayoutEnabled}
                onChange={setOverhaulLayoutEnabled}
                help={localize(
                  "One tab bar on top, the Library on the right and Library pages in the middle, with a touch layout on phones and tablets. Turn it off for the classic layout.",
                )}
              />

              <DeviceLookSetting anchorId={getSettingsControlAnchorId("device-look")} />

              <div id={getSettingsControlAnchorId("theme-mode")} className="flex scroll-mt-3 flex-col gap-1">
                <span className="text-xs font-medium inline-flex items-center gap-1">
                  {localizeUi("ui.panels.appearancesettings.colorScheme")}{" "}
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.switchBetweenDarkAndLightModeDarkModeIs")}
                  />
                </span>
                <Select
                  label={localizeUi("ui.panels.appearancesettings.colorScheme")}
                  value={themeAuto === "off" ? theme : themeAuto}
                  onChange={(value) => {
                    if (value === "system" || value === "time") setThemeAuto(value);
                    else setTheme(value);
                  }}
                  options={[
                    { value: "dark" as const, label: localizeUi("ui.panels.appearancesettings.dark") },
                    { value: "light" as const, label: localizeUi("ui.panels.appearancesettings.light") },
                    {
                      value: "system" as const,
                      label: localizeUi("theming.scheme.system", { defaultValue: "Follow system" }),
                    },
                    {
                      value: "time" as const,
                      label: localizeUi("theming.scheme.time", { defaultValue: "Follow time of day" }),
                    },
                  ]}
                  className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs ring-1 ring-[var(--border)]"
                />
              </div>
              <ThemeSchemeNote theme={appearanceCustomTheme} />
              {themeAuto === "time" ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs" data-theme-day-hours>
                  <label className="inline-flex items-center gap-1.5">
                    {localizeUi("theming.scheme.lightFrom", { defaultValue: "Light from" })}
                    <input
                      type="time"
                      value={themeDayStart}
                      onChange={(e) => e.target.value && setThemeDayHours(e.target.value, themeNightStart)}
                      className="rounded-md bg-[var(--secondary)] px-2 py-1 text-xs outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    {localizeUi("theming.scheme.darkFrom", { defaultValue: "Dark from" })}
                    <input
                      type="time"
                      value={themeNightStart}
                      onChange={(e) => e.target.value && setThemeDayHours(themeDayStart, e.target.value)}
                      className="rounded-md bg-[var(--secondary)] px-2 py-1 text-xs outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
                    />
                  </label>
                  <span className="basis-full text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("theming.scheme.timeHelp", {
                      defaultValue:
                        "Switches by this device's clock. Themes that style Dark and Light switch with it. Picking Dark or Light stops it.",
                    })}
                  </span>
                </div>
              ) : null}

              <AppIconSetting anchorId={getSettingsControlAnchorId("app-icon")} />

              <ToggleSetting
                anchorId={getSettingsControlAnchorId("custom-cursor")}
                label={localizeUi("settings.controls.customPointer.label")}
                checked={customCursorEnabled}
                onChange={setCustomCursorEnabled}
                help={localizeUi("settings.controls.customPointer.help")}
              />

              <SearchableSettingTarget controlId="app-accent-color">
                <ColorPicker
                  value={displayedAppAccentColor}
                  onChange={handleAppAccentColorChange}
                  gradient
                  compact
                  label={localizeUi("ui.panels.ttsconfigcard.value1Value2", {
                    value1: localizeUi("settings.controls.accentColor.label"),
                    value2: localizeUi(
                      theme === "light" ? "ui.panels.appearancesettings.light" : "ui.panels.appearancesettings.dark",
                    ),
                  })}
                  helpText={localizeUi("settings.controls.accentColor.help")}
                  emptyText={localizeUi("ui.panels.trackerpanelappearancedrawer.defaultValue1", {
                    value1: localizeUi(styleDefaultAccent.nameKey),
                  })}
                  emptyPreviewValue={styleDefaultAccent.color}
                  clearLabel={localizeUi("ui.panels.appearancesettings.resetToDefault")}
                />
                {theme === "light" && !useUIStore.getState().appAccentColorLight.trim() && darkAccentColor.trim() ? (
                  <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("theming.pickers.accentFollowsDark")}
                  </p>
                ) : null}
                <ThemeColorNotes
                  kind="accent"
                  value={displayedAppAccentColor || styleDefaultAccent.color}
                  background={displayedAppBackgroundColor || defaultAppBackgroundColor}
                  themeCss={appearanceThemeShowing?.css ?? null}
                  themeName={appearanceThemeShowing?.name ?? null}
                  onFix={handleAppAccentColorChange}
                />
              </SearchableSettingTarget>

              {/* The UI Editor is a classic-layout tool; the new layout styles the app through themes. */}
              {!overhaulLayoutEnabled && (
                <SearchableSettingTarget controlId="ui-element-styles">
                  <UiStyleSettings />
                </SearchableSettingTarget>
              )}

              <ToggleSetting
                scope="device"
                anchorId={getSettingsControlAnchorId("accent-pulse")}
                label={localizeUi("settings.controls.accentPulse.label")}
                checked={appAccentPulseMode}
                onChange={handleAppAccentPulseModeChange}
                help={
                  overhaulLayoutEnabled
                    ? localizeUi("theming.pickers.accentFxNewLayout")
                    : localizeUi("settings.controls.accentPulse.help")
                }
              />

              <ToggleSetting
                scope="device"
                anchorId={getSettingsControlAnchorId("rgb-mode")}
                label={
                  <span className={cn(appAccentRgbMode && "mari-logo-gradient-text mari-logo-gradient-text--active")}>
                    {localizeUi("ui.panels.appearancesettings.rgbMode")}
                  </span>
                }
                checked={appAccentRgbMode}
                onChange={handleAppAccentRgbModeChange}
                switchClassName={appAccentRgbMode ? "mari-rgb-toggle-track" : undefined}
                help={
                  overhaulLayoutEnabled
                    ? localizeUi("theming.pickers.accentFxNewLayout")
                    : localizeUi("settings.controls.rainbowAccent.help")
                }
              />

              <ToggleSetting
                anchorId={getSettingsControlAnchorId("menu-tint")}
                label={localizeUi("settings.controls.menuTint.label")}
                checked={tintMenus}
                onChange={setTintMenus}
                help={localizeUi("settings.controls.menuTint.help")}
              />
            </div>
          </SettingsSection>

          {afterTheme}

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.fontsTextSize")}
            description={localizeUi("ui.panels.appearancesettings.fontDisplaySizeAndChatFontSize")}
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
                  label={localizeUi("ui.panels.appearancesettings.font")}
                  value={fontFamily}
                  onChange={setFontFamily}
                  onOpen={refetchCustomFonts}
                  options={[
                    { value: "", label: localizeUi("ui.panels.appearancesettings.defaultInter") },
                    ...customFontOptions.map((f) => ({ value: f.family, label: f.family })),
                    ...themeFontOptions.map((font) => ({
                      value: font.family,
                      label: localizeUi("theming.fonts.fromTheme", {
                        family: font.family,
                        theme: font.theme,
                        defaultValue: "{{family}} · from {{theme}}",
                      }),
                    })),
                    ...(missingFontFamily
                      ? [
                          {
                            value: missingFontFamily,
                            label: localizeUi("theming.fonts.missing", {
                              family: missingFontFamily,
                              defaultValue: "{{family}} (not installed)",
                            }),
                          },
                        ]
                      : []),
                  ]}
                  className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs ring-1 ring-[var(--border)]"
                />
                {/* A phone that isn't the server can't put files in that folder, so it only gets Google Fonts. */}
                {(!customFonts || customFonts.length === 0) && (isHostDeviceBrowser() || !isPhoneWindowLayout()) && (
                  <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.appearancesettings.dropFontFilesTtfOtfWoffWoff2IntoThe")}{" "}
                    <span className="font-medium">{localizeUi("ui.panels.appearancesettings.dataFonts")}</span>{" "}
                    {/* A phone or another computer can't reach that folder: say whose folder it is, and offer Google
                        Fonts instead (QC panel 7 p1-18). */}
                    {isHostDeviceBrowser()
                      ? localizeUi("ui.panels.appearancesettings.folderToAddCustomFonts")
                      : localizeUi("ui.panels.appearancesettings.folderOnServerToAddCustomFonts")}
                  </p>
                )}
                {/* Android: the server runs in Termux, where "data/fonts" can't be reached from a file manager. */}
                {typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) ? (
                  <p className="text-[0.625rem] text-[var(--muted-foreground)]" data-fonts-termux-hint>
                    {localizeUi("ui.panels.appearancesettings.termuxFontsHint")}
                  </p>
                ) : null}
                {!RUNS_ON_PHONE && (
                  <button
                    type="button"
                    onClick={handleOpenFontsFolder}
                    data-fonts-folder
                    className={cn(SETTINGS_BUTTON_CLASS, "mt-1 self-start")}
                  >
                    <FolderOpen size="0.75rem" />
                    {localizeUi("ui.panels.appearancesettings.openFontsFolder")}
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium inline-flex items-center gap-1">
                  {localizeUi("ui.panels.appearancesettings.googleFonts")}{" "}
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.downloadAFontDirectlyFromGoogleFontsByName")}
                  />
                </span>
                {/* Keep this field out of the browser's inferred login form when Admin Access is mounted. */}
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
                    className="min-w-0 flex-1 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-xs outline-none ring-1 ring-transparent transition-shadow placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)]"
                  />
                  <button
                    type="submit"
                    data-google-font-add
                    disabled={!googleFontName.trim() || googleFontMutation.isPending}
                    className={SETTINGS_BUTTON_CLASS}
                  >
                    {googleFontMutation.isPending ? <Spinner size="sm" /> : <Download size="0.75rem" />}
                    {googleFontMutation.isPending
                      ? localizeUi("ui.panels.appearancesettings.downloading")
                      : localizeUi("ui.panels.appearancesettings.add")}
                  </button>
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
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.adjustsTheBaseFontSizeAcrossTheWholeApp")}
                  />
                  <DeviceScopeTag />
                </span>
                <Select
                  value={String(fontSize)}
                  // Nine sizes need no search box; each shows an "Aa" at its own size (QC panel 6, p1-16).
                  searchable={false}
                  options={(
                    [
                      ["12", localizeUi("settings.appearance.displaySize.tiny")],
                      ["14", localizeUi("settings.appearance.displaySize.small")],
                      ["16", localizeUi("settings.appearance.displaySize.medium")],
                      ["17", localizeUi("settings.appearance.displaySize.default")],
                      ["19", localizeUi("settings.appearance.displaySize.large")],
                      ["22", localizeUi("settings.appearance.displaySize.huge")],
                      ["26", localizeUi("settings.appearance.displaySize.extraLarge")],
                      ["30", localizeUi("settings.appearance.displaySize.extraExtraLarge")],
                      ["34", localizeUi("settings.appearance.displaySize.maximum")],
                    ] as const
                  ).map(([value, label]) => ({
                    value,
                    label,
                    icon: (
                      <span
                        aria-hidden="true"
                        className="w-9 text-center leading-none"
                        style={{ fontSize: `${value}px` }}
                      >
                        {localizeUi("settings.appearance.displaySize.sample")}
                      </span>
                    ),
                  }))}
                  onChange={(value) => setFontSize(Number(value) as Parameters<typeof setFontSize>[0])}
                  label={localizeUi("ui.panels.appearancesettings.displaySize")}
                  className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
                />
              </div>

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
                  onChange={(value) => setChatPictureSize(value as NamedPictureSize)}
                  label={localizeUi("chat.pictureSize.setting")}
                  className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]"
                />
              </div>

              <label id={getSettingsControlAnchorId("chat-font-size")} className="flex scroll-mt-3 flex-col gap-1">
                <span className="text-xs font-medium inline-flex items-center gap-1">
                  {localizeUi("ui.panels.appearancesettings.chatFontSize")}{" "}
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.adjustsTheFontSizeOfChatMessagesOnThis")}
                  />
                  <DeviceScopeTag />
                </span>
                <div className="flex items-center gap-3">
                  <input
                    aria-label={localizeUi("ui.panels.appearancesettings.chatFontSize")}
                    type="range"
                    min={12}
                    max={72}
                    step={1}
                    value={chatFontSize}
                    onChange={(e) => setChatFontSize(Number(e.target.value))}
                    className="min-w-0 flex-1 accent-[var(--primary)]"
                  />
                  <span className="text-xs tabular-nums text-[var(--muted-foreground)] w-8 text-right">
                    {chatFontSize}
                    {localizeUi("ui.panels.appearancesettings.px")}
                  </span>
                </div>
              </label>
            </div>
          </SettingsSection>

          <AccessibilitySettings anchorId={getSettingsSectionAnchorId("accessibility")} />

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.textColors")}
            description={localizeUi("ui.panels.appearancesettings.chatTextDialogueAndChromeTextColorsAndText")}
            icon={<Palette size="0.875rem" />}
            {...getSettingsSectionAnchorProps("text-colors")}
          >
            <div className="flex flex-col gap-3">
              <SearchableSettingTarget controlId="chat-text-color">
                <ColorPicker
                  value={chatFontColor}
                  onChange={setChatFontColor}
                  gradient
                  compact
                  label={localizeUi("settings.colors.chatText") + schemeSuffix}
                  helpText="Controls the main chat message text color. Leave it on the scheme default to keep dark and light mode readable. Gradients are accepted for layouts that support them."
                  emptyText={localizeUi("ui.panels.appearancesettings.schemeDefaultValue1", {
                    value1: getDefaultChatTextColor(theme),
                  })}
                  emptyPreviewValue={getDefaultChatTextColor(theme)}
                  clearLabel={localizeUi("ui.panels.appearancesettings.resetToDefault")}
                />
                <ThemeColorNotes
                  kind="text"
                  value={chatFontColor || getDefaultChatTextColor(theme)}
                  background=""
                  themeCss={null}
                  themeName={null}
                  onFix={setChatFontColor}
                />
              </SearchableSettingTarget>

              <SearchableSettingTarget controlId="default-dialogue-color">
                <ColorPicker
                  value={defaultDialogueColor}
                  onChange={setDefaultDialogueColor}
                  compact
                  label={localizeUi("settings.colors.defaultDialogue") + schemeSuffix}
                  helpText="Colors dialogue for character and persona cards that do not have their own Dialogue Highlight Color. A card's own dialogue color always overrides it."
                  emptyText={localizeUi("ui.panels.appearancesettings.schemeDefaultValue1", {
                    value1: getDefaultChatTextColor(theme),
                  })}
                  emptyPreviewValue={getDefaultChatTextColor(theme)}
                  clearLabel={localizeUi("ui.panels.appearancesettings.resetToSchemeDefault")}
                />
                <ThemeColorNotes
                  kind="text"
                  value={defaultDialogueColor || getDefaultChatTextColor(theme)}
                  background=""
                  themeCss={null}
                  themeName={null}
                  onFix={setDefaultDialogueColor}
                />
              </SearchableSettingTarget>

              <SearchableSettingTarget controlId="chat-chrome-text-color">
                <ColorPicker
                  value={chatChromeTextColor}
                  onChange={setChatChromeTextColor}
                  gradient
                  compact
                  label={localizeUi("settings.colors.chatChrome") + schemeSuffix}
                  helpText="Controls ordinary chrome copy in tracker widgets, folder labels, settings descriptors, and windows opened from chat buttons. Accent-colored button text and active icons follow Accent Color instead. Gradients use a compatible fallback where plain CSS color is required."
                  emptyText={localizeUi("ui.panels.appearancesettings.schemeDefaultValue1", {
                    value1: getDefaultChatChromeTextColor(theme),
                  })}
                  emptyPreviewValue={getDefaultChatChromeTextColor(theme)}
                  clearLabel={localizeUi("ui.panels.appearancesettings.resetToDefault")}
                />
                <ThemeColorNotes
                  kind="text"
                  value={chatChromeTextColor || getDefaultChatChromeTextColor(theme)}
                  background=""
                  themeCss={null}
                  themeName={null}
                  onFix={setChatChromeTextColor}
                />
              </SearchableSettingTarget>

              {textFollowsDark ? (
                <p className="text-[0.625rem] text-[var(--muted-foreground)]" data-text-follows-dark>
                  {localizeUi(
                    "theming.pickers.textFollowsDark",
                    "Light mode uses your Dark text colors until you pick its own.",
                  )}
                </p>
              ) : null}

              <div id={getSettingsControlAnchorId("text-outline-width")} className="flex scroll-mt-3 flex-col gap-1.5">
                <span className="text-xs font-medium inline-flex items-center gap-1">
                  {localizeUi("ui.panels.appearancesettings.textOutlineStroke")}
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.addsAnOutlineAroundChatTextForBetterReadability")}
                  />
                </span>
                <ColorPicker
                  value={textStrokeColor || "#000000"}
                  onChange={(value) => setTextStrokeColor(value || (lightTextScheme ? "" : "#000000"))}
                  compact
                  label={localizeUi("settings.colors.textOutline") + schemeSuffix}
                  helpText="Controls the outline color used when text stroke width is above 0."
                  // One Reset for the outline, under it, puts back the color and the width (QC panel 8, p9-13).
                  hideClear
                />
                <label className="flex flex-col gap-1">
                  <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.appearancesettings.width")}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={0.5}
                      value={textStrokeWidth}
                      onChange={(e) => setTextStrokeWidth(Number(e.target.value))}
                      className="flex-1 accent-[var(--primary)]"
                    />
                    <span className="w-10 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                      {textStrokeWidth}
                      {localizeUi("ui.panels.appearancesettings.px")}
                    </span>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTextStrokeWidth(0.5);
                    setTextStrokeColor(lightTextScheme ? "" : "#000000");
                  }}
                  className={cn(SETTINGS_BUTTON_CLASS, "self-start")}
                >
                  <RotateCcw size="0.75rem" />
                  {localizeUi("ui.panels.appearancesettings.resetToDefault")}
                </button>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.layout")}
            description={localizeUi("ui.panels.appearancesettings.layoutChatListAndroid")}
            icon={<PanelsTopLeft size="0.875rem" />}
            {...getSettingsSectionAnchorProps("layout")}
          >
            <div className="flex flex-col gap-3">
              <div className="flex min-w-0 flex-col gap-2" id={getSettingsControlAnchorId("desktop-sidebar-width")}>
                <span className="flex items-center gap-1.5">
                  <label htmlFor="desktop-sidebar-width" className="text-xs font-medium">
                    {localizeUi("settings.appearance.sidebarWidth")}
                  </label>
                  <DeviceScopeTag />
                </span>
                <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("settings.appearance.sidebarWidthHelp")}
                </span>
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    id="desktop-sidebar-width"
                    type="range"
                    min={SHARED_SIDEBAR_WIDTH_MIN}
                    max={SHARED_SIDEBAR_WIDTH_MAX}
                    // Every width: the default (380) and a width dragged at the sidebar's edge are not on an 8 px
                    // step from 280, so the thumb stood at 384 while the label said 380 (QC panel 7, p9-08).
                    step={1}
                    value={sharedSidebarWidth}
                    onChange={(event) => {
                      const width = Number(event.target.value);
                      setSidebarWidth(width);
                      setRightPanelWidth(width);
                    }}
                    className="min-w-0 flex-1 accent-[var(--primary)]"
                  />
                  <output className="shrink-0 text-xs tabular-nums">
                    {localizeUi("ui.panels.appearancesettings.value1Px", { value1: sharedSidebarWidth })}
                  </output>
                  <button
                    type="button"
                    className={SETTINGS_BUTTON_CLASS}
                    onClick={() => {
                      setSidebarWidth(SHARED_SIDEBAR_WIDTH_DEFAULT);
                      setRightPanelWidth(SHARED_SIDEBAR_WIDTH_DEFAULT);
                    }}
                  >
                    <RotateCcw size="0.75rem" aria-hidden="true" />
                    {localizeUi("settings.appearance.resetSidebarWidth")}
                  </button>
                </span>
              </div>
              {/* The one sidebar (Chats and Library) docks right or left, its top bar button with it; on phones and upright
                  tablets the Library button and its slide-in page follow (owner, Dec 6). The new layout only: the
                  classic one keeps its own sidebars. */}
              {/* The shared choice row, so its Left | Right sits at the row's end like every other choice (QC panel 8,
                  p9-13: it wrapped under its text on the left). */}
              {overhaulLook ? (
                <SettingsChoiceRow
                  anchorId={getSettingsControlAnchorId("desktop-sidebar-side")}
                  label={localizeUi("settings.controls.sidebarSide.label")}
                  hint={localizeUi("settings.controls.sidebarSide.help")}
                  value={sidebarSide}
                  onChange={setSidebarSide}
                  options={[
                    { value: "left", label: localizeUi("settings.controls.roleplayChatPosition.left") },
                    { value: "right", label: localizeUi("settings.controls.roleplayChatPosition.right") },
                  ]}
                />
              ) : null}
              {/* What each chat list row shows at its end (owner, Dec 6): both on by default. */}
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("chat-list-show-time")}
                label={localizeUi("settings.controls.chatListShowTime.label")}
                checked={chatListShowTime}
                onChange={setChatListShowTime}
                help={localizeUi("settings.controls.chatListShowTime.help")}
              />
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("chat-list-show-messages")}
                label={localizeUi("settings.controls.chatListShowMessages.label")}
                checked={chatListShowMessages}
                onChange={setChatListShowMessages}
                help={localizeUi("settings.controls.chatListShowMessages.help")}
              />
              {hasSetting("android-status-bar") && <AndroidStatusBarSetting />}
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.effects")}
            description={localizeUi("ui.panels.appearancesettings.weatherAndAnimationEffects")}
            icon={<CloudRain size="0.875rem" />}
            {...getSettingsSectionAnchorProps("motion-backgrounds")}
          >
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-2">
                <ToggleSetting
                  anchorId={getSettingsControlAnchorId("weather-effects")}
                  label={localizeUi("settings.controls.weatherEffects.label")}
                  checked={weatherEffects}
                  onChange={setWeatherEffects}
                />
                <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.appearancesettings.showsAnimatedWeatherParticlesBasedOnInStoryWeather")}{" "}
                  <span className="font-medium">{localizeUi("ui.panels.appearancesettings.worldState")}</span>{" "}
                  {localizeUi("ui.panels.appearancesettings.agentToBeEnabledSoWeatherDataIsExtracted")}
                </p>
              </div>
              <div>
                <ToggleSetting
                  anchorId={getSettingsControlAnchorId("reduce-ambient-effects")}
                  label={localizeUi("settings.controls.reduceAmbientEffects.label")}
                  checked={reduceAmbientEffects || a11yReduceMotion}
                  onChange={setReduceAmbientEffects}
                  disabled={a11yReduceMotion}
                  help={localizeUi("settings.controls.reduceAmbientEffects.help")}
                />
                {a11yReduceMotion ? (
                  <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("settings.controls.reduceAmbientEffects.lockedByReduceMotion")}
                  </p>
                ) : HARDWARE_ACCELERATION === false && reduceAmbientEffects && reduceAmbientEffectsSetBy === "app" ? (
                  <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("settings.controls.reduceAmbientEffects.hardwareAccelerationOff")}
                  </p>
                ) : null}
              </div>
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("dice-rolls-as-text")}
                label={localizeUi("settings.controls.diceRollsAsText.label")}
                checked={diceRollsAsText}
                onChange={setDiceRollsAsText}
                help={localizeUi("settings.controls.diceRollsAsText.help")}
              />
              <ToggleSetting
                scope="device"
                anchorId={getSettingsControlAnchorId("roleplay-reduced-paint-effects")}
                label={localizeUi("settings.controls.reducedPaintEffects.label")}
                checked={roleplayReducedPaintEffects}
                onChange={setRoleplayReducedPaintEffects}
                help={localizeUi("settings.controls.reducedPaintEffects.help")}
              />
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("settings.controls.backgroundGeneration.label")}
            description={localizeUi("settings.sections.backgrounds.componentDescription")}
            icon={<Image size="0.875rem" />}
            {...getSettingsSectionAnchorProps("chat-backgrounds")}
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium inline-flex items-center gap-1">
                  {localizeUi("ui.panels.appearancesettings.chatBackground")}{" "}
                  <HelpTooltip
                    text={localizeUi("ui.panels.appearancesettings.importOneOrMoreCustomImagesOrChooseFrom")}
                  />
                </span>
                <label className="mari-settings-boxed-slider flex flex-col gap-1 rounded-lg bg-[var(--secondary)]/45 p-3 ring-1 ring-[var(--border)]/70">
                  <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
                    {localizeUi("ui.panels.appearancesettings.backgroundBlur")}
                    <HelpTooltip
                      text={localizeUi(
                        "ui.panels.appearancesettings.softensSelectedRoleplayAndGameModeBackgroundImagesBehind",
                      )}
                    />
                  </span>
                  <div className="flex items-center gap-3">
                    <input
                      aria-label={localizeUi("ui.panels.appearancesettings.backgroundBlur")}
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={chatBackgroundBlur}
                      onChange={(e) => setChatBackgroundBlur(Number(e.target.value))}
                      className="min-w-0 flex-1 accent-[var(--primary)]"
                    />
                    <span className="w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                      {chatBackgroundBlur === 0
                        ? localizeUi("ui.panels.appearancesettings.off")
                        : localizeUi("ui.panels.appearancesettings.value1Px", { value1: chatBackgroundBlur })}
                    </span>
                  </div>
                </label>
                {overhaulLook ? (
                  <SettingsChoiceRow
                    anchorId={getSettingsControlAnchorId("chat-background-overlays")}
                    label={localizeUi("settings.controls.chatBackgroundOverlays.label")}
                    help={localizeUi("settings.controls.chatBackgroundOverlays.help")}
                    value={chatBackgroundOverlays}
                    onChange={setChatBackgroundOverlays}
                    options={CHAT_BACKGROUND_OVERLAY_CHOICES.map((choice) => ({
                      value: choice,
                      label: localizeUi(`settings.controls.chatBackgroundOverlays.${choice}`),
                    }))}
                  />
                ) : (
                  <div id={getSettingsControlAnchorId("chat-background-overlays")} className="grid scroll-mt-3 gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium">
                      {localizeUi("settings.controls.chatBackgroundOverlays.label")}
                      <HelpTooltip text={localizeUi("settings.controls.chatBackgroundOverlays.help")} />
                    </span>
                    <div
                      role="group"
                      aria-label={localizeUi("settings.controls.chatBackgroundOverlays.label")}
                      className="grid grid-cols-3 gap-1"
                    >
                      {CHAT_BACKGROUND_OVERLAY_CHOICES.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => setChatBackgroundOverlays(choice)}
                          aria-pressed={chatBackgroundOverlays === choice}
                          className={SETTINGS_BUTTON_CLASS}
                        >
                          {localizeUi(`settings.controls.chatBackgroundOverlays.${choice}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <label className="mari-settings-boxed-slider flex flex-col gap-1 rounded-lg bg-[var(--secondary)]/45 p-3 ring-1 ring-[var(--border)]/70">
                  <span className="text-[0.6875rem] font-medium">
                    {localizeUi("settings.controls.conversationBackgroundImageOpacity.label")}
                    <HelpTooltip
                      text={localizeUi("settings.controls.conversationBackgroundImageOpacity.help")}
                      className="ml-1 whitespace-nowrap align-[-0.125em]"
                    />
                  </span>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      aria-label={localizeUi("settings.controls.conversationBackgroundImageOpacity.label")}
                      min={0}
                      max={100}
                      step={5}
                      value={conversationBackgroundImageOpacity}
                      onChange={(event) => setConversationBackgroundImageOpacity(Number(event.target.value))}
                      className="min-w-0 flex-1 accent-[var(--primary)]"
                    />
                    <span className="w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                      {conversationBackgroundImageOpacity}%
                    </span>
                  </div>
                </label>
                <ToggleSetting
                  anchorId={getSettingsControlAnchorId("chat-art-behind-panels")}
                  label={localizeUi("theming.chat.artBehindPanels")}
                  checked={chatArtBehindPanels}
                  onChange={setChatArtBehindPanels}
                  help={localizeUi("theming.chat.artBehindPanelsHelp")}
                />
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
                    options={CHAT_LIST_BACKGROUND_OPTIONS.map((opt) => ({
                      value: opt.id,
                      // Touch screens have no hover, so that choice is just the active chat there (QC panel 2, G).
                      label:
                        opt.id === "hover" &&
                        typeof window !== "undefined" &&
                        window.matchMedia?.("(hover: none) and (any-pointer: coarse)").matches
                          ? localizeUi("ui.panels.appearancesettings.chatListActive")
                          : localizeUi(opt.label),
                    }))}
                    onChange={setChatListBackgrounds}
                    label={localizeUi("ui.panels.appearancesettings.chatListBackgrounds")}
                    className="h-7 min-w-0 flex-1 scroll-mt-3 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 text-xs"
                  />
                </div>
                <BackgroundPicker
                  selected={chatBackground}
                  onSelect={setChatBackground}
                  defaultRoleplayBackground={defaultRoleplayBackground}
                  onDefaultChange={setDefaultRoleplayBackground}
                />
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.chatButtonsWindows")}
            description={localizeUi("ui.panels.appearancesettings.theLookOfTheChatSMovableButtonsWindows")}
            icon={<AppWindow size="0.875rem" />}
            {...getSettingsSectionAnchorProps("chat-widgets")}
          >
            <div className="flex flex-col gap-3">
              <fieldset
                id={getSettingsControlAnchorId("chat-widget-style")}
                data-chat-widget-style-controls
                className="@container min-w-0 scroll-mt-3"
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
                      <button
                        key={preset.id}
                        type="button"
                        data-chat-widget-preset-option={preset.id}
                        aria-label={localizeUi(preset.labelKey)}
                        aria-describedby={descriptionId}
                        aria-pressed={selected}
                        onClick={() => setChatWidgetPreset(preset.id)}
                        className={SETTINGS_CHOICE_CARD_CLASS}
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
                      </button>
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
                  <label
                    htmlFor="chat-widget-button-size"
                    className="inline-flex items-center gap-1 text-xs font-medium"
                  >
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
                    <button
                      type="button"
                      onClick={() => setChatWidgetButtonSize(null)}
                      aria-label={localizeUi("settings.controls.chatWidgetButtonSize.reset")}
                      title={localizeUi("settings.controls.chatWidgetButtonSize.reset")}
                      className={SETTINGS_ICON_BUTTON_CLASS}
                    >
                      <RotateCcw size="0.75rem" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-4">
                  <p className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("settings.controls.chatWidgetColors.help")}
                  </p>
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
        </>
      )}

      {group === "conversation" && (
        <>
          <h2 className="text-sm font-semibold" data-appearance-group="conversation">
            {localizeUi("settings.appearance.groups.conversation")}
          </h2>
          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.conversationLayout")}
            description={localizeUi("ui.panels.appearancesettings.rowsOrBubblesAndAvatarShapeForConversationChats")}
            icon={<MessageCircle size="0.875rem" />}
            {...getSettingsSectionAnchorProps("chat-display")}
          >
            {overhaulLook ? (
              <div className="flex flex-col gap-3">
                <SettingsChoiceRow
                  anchorId={getSettingsControlAnchorId("conversation-layout")}
                  label={localizeUi("ui.panels.appearancesettings.chatLayout")}
                  value={conversationMessageStyle}
                  onChange={setConversationMessageStyle}
                  options={[
                    { value: "classic", label: "Linear", description: "Chat-style rows" },
                    { value: "bubble", label: "Bubbles", description: "Messenger-style bubbles" },
                  ]}
                />
                <div className="ov-convo-preview">{conversationLayoutPreview}</div>
                <SettingsChoiceRow
                  anchorId={getSettingsControlAnchorId("conversation-avatar-shape")}
                  label={localizeUi("ui.panels.appearancesettings.conversationAvatarShape")}
                  hint={localizeUi("ui.panels.appearancesettings.conversationAvatarShapeDescription")}
                  value={conversationAvatarShape}
                  onChange={setConversationAvatarShape}
                  options={[
                    { value: "circle", label: localizeUi("ui.panels.appearancesettings.circularAvatars") },
                    { value: "square", label: localizeUi("ui.panels.appearancesettings.squareAvatars") },
                  ]}
                />
                {conversationWidthControls}
                <SettingsChoiceRow
                  anchorId={getSettingsControlAnchorId("phone-chat-avatars")}
                  label={localizeUi("ui.panels.appearancesettings.phoneChatAvatars")}
                  hint={localizeUi("ui.panels.appearancesettings.phoneChatAvatarsDescription")}
                  value={phoneChatAvatars}
                  onChange={setPhoneChatAvatars}
                  options={[
                    { value: "mini", label: localizeUi("ui.panels.appearancesettings.phoneChatAvatarsMini") },
                    { value: "full", label: localizeUi("ui.panels.appearancesettings.phoneChatAvatarsFull") },
                    { value: "off", label: localizeUi("ui.panels.appearancesettings.phoneChatAvatarsOff") },
                  ]}
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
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
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setConversationMessageStyle(opt.id)}
                        className={SETTINGS_CHOICE_CARD_CLASS}
                        aria-pressed={conversationMessageStyle === opt.id}
                      >
                        <span className="font-semibold">{localizeUi(opt.label)}</span>
                        <span className="text-[0.625rem] leading-tight text-[var(--muted-foreground)]">{opt.desc}</span>
                      </button>
                    ))}
                  </div>
                  {conversationLayoutPreview}
                </div>
                <div
                  id={getSettingsControlAnchorId("conversation-avatar-shape")}
                  className="flex scroll-mt-3 flex-col gap-2 rounded-lg border border-[var(--border)]/70 bg-[var(--secondary)]/25 p-3"
                >
                  <div>
                    <div className="text-xs font-medium">
                      {localizeUi("ui.panels.appearancesettings.conversationAvatarShape")}
                    </div>
                    <p className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.appearancesettings.conversationAvatarShapeDescription")}
                    </p>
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
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setConversationAvatarShape(option.id)}
                        className={SETTINGS_BUTTON_CLASS}
                        aria-pressed={conversationAvatarShape === option.id}
                      >
                        <span
                          className={cn(
                            "h-5 w-5 shrink-0 border border-current bg-[var(--accent)]",
                            option.cornerClass,
                          )}
                          data-avatar-shape-preview={option.id}
                        />
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                {conversationWidthControls}
                <div
                  id={getSettingsControlAnchorId("phone-chat-avatars")}
                  className="flex scroll-mt-3 flex-col gap-2 rounded-lg border border-[var(--border)]/70 bg-[var(--secondary)]/25 p-3"
                >
                  <div>
                    <div className="text-xs font-medium">
                      {localizeUi("ui.panels.appearancesettings.phoneChatAvatars")}
                    </div>
                    <p className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.appearancesettings.phoneChatAvatarsDescription")}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: "mini" as PhoneChatAvatars,
                          label: localizeUi("ui.panels.appearancesettings.phoneChatAvatarsMini"),
                        },
                        {
                          id: "full" as PhoneChatAvatars,
                          label: localizeUi("ui.panels.appearancesettings.phoneChatAvatarsFull"),
                        },
                        {
                          id: "off" as PhoneChatAvatars,
                          label: localizeUi("ui.panels.appearancesettings.phoneChatAvatarsOff"),
                        },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setPhoneChatAvatars(option.id)}
                        className={SETTINGS_BUTTON_CLASS}
                        aria-pressed={phoneChatAvatars === option.id}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </SettingsSection>

          {/* The time zone every character's schedule follows was only in a chat's own settings, and the
              schedules page only behind a footer icon: both belong to all Conversation chats (phone panel p8-06). */}
          <SettingsSection
            title={localizeUi("settings.sections.conversationSchedules.title")}
            description={localizeUi("settings.sections.conversationSchedules.description")}
            icon={<CalendarClock size="0.875rem" />}
            {...getSettingsSectionAnchorProps("conversation-schedules")}
          >
            <div className="flex flex-col gap-3">
              <ConversationTimeZoneSelect />
              {overhaulLook && (
                <button
                  type="button"
                  className={cn(SETTINGS_BUTTON_CLASS, "inline-flex items-center gap-1.5 self-start")}
                  onClick={openCharacterSchedules}
                >
                  <CalendarClock size="0.75rem" aria-hidden="true" />
                  {localizeUi("settings.sections.conversationSchedules.open")}
                </button>
              )}
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.conversationBackground")}
            description={localizeUi(
              "ui.panels.appearancesettings.backgroundGradientForConversationChatsPerColorScheme",
            )}
            icon={<Palette size="0.875rem" />}
            {...getSettingsSectionAnchorProps("conversation-theme")}
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                {/* Wraps in a narrow column, so the Dark / Light switch never runs past the column's edge. */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Palette size="0.75rem" className="text-[var(--muted-foreground)]" />
                    <span className="text-xs font-medium">
                      {localizeUi("settings.sections.conversationTheme.title")}
                    </span>
                    <HelpTooltip
                      text={localizeUi(
                        "ui.panels.appearancesettings.setABackgroundGradientForAllConversationModeChats",
                      )}
                    />
                  </div>
                  {/* Scheme tabs */}
                  {overhaulLook ? (
                    // A grid, not a flex row: touch layouts give .ov-seg width 100%, which in a flex row resolved to
                    // the row's own width and pushed Light past the page edge beside "Editing" (tablet portrait).
                    <span className="inline-grid grid-cols-[auto_auto] items-center gap-2 text-xs text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.imagestyleprofileseditor.editing")}
                      <OvSeg
                        value={activeGradientScheme}
                        onChange={setActiveGradientScheme}
                        label={localizeUi("ui.panels.appearancesettings.colorSchemeToEdit")}
                        options={[
                          { value: "dark", label: localizeUi("ui.panels.appearancesettings.dark") },
                          { value: "light", label: localizeUi("ui.panels.appearancesettings.light") },
                        ]}
                      />
                    </span>
                  ) : (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveGradientScheme("dark")}
                        aria-pressed={activeGradientScheme === "dark"}
                        className={SETTINGS_BUTTON_CLASS}
                      >
                        {localizeUi("ui.panels.appearancesettings.dark")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveGradientScheme("light")}
                        aria-pressed={activeGradientScheme === "light"}
                        className={SETTINGS_BUTTON_CLASS}
                      >
                        {localizeUi("ui.panels.appearancesettings.light")}
                      </button>
                    </div>
                  )}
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
                <button
                  type="button"
                  onClick={() => {
                    const defaults = DEFAULT_CONVO_GRADIENT[activeGradientScheme];
                    commitConvoGradientField(activeGradientScheme, "from", defaults.from);
                    commitConvoGradientField(activeGradientScheme, "to", defaults.to);
                  }}
                  className={overhaulLook ? "ov-linkbtn self-start text-xs" : cn(SETTINGS_BUTTON_CLASS, "self-start")}
                >
                  {localizeUi("ui.panels.imagestyleprofileseditor.reset")}{" "}
                  {activeGradientScheme === "dark"
                    ? localizeUi("ui.panels.appearancesettings.dark")
                    : localizeUi("ui.panels.appearancesettings.light")}{" "}
                  {localizeUi("ui.panels.appearancesettings.toDefault")}
                </button>
              </div>
            </div>
          </SettingsSection>
        </>
      )}

      {group === "roleplay" && (
        <>
          <h2 className="text-sm font-semibold" data-appearance-group="roleplay">
            {localizeUi("settings.appearance.groups.roleplay")}
          </h2>

          {overhaulLook ? (
            // Not a div: Settings flattens divs that hold a section, and this one lays the section out beside
            // its preview. The section itself carries the anchor.
            <article className="ov-trk-settings">
              <TrackerPanelAppearanceDrawer />
              {overhaulDesktop ? <TrackerPanelPreview /> : null}
            </article>
          ) : (
            <div
              id={getSettingsSectionAnchorId("roleplay-tracker")}
              className="ov-trk-settings flex scroll-mt-3 flex-col gap-3"
            >
              <TrackerPanelAppearanceDrawer />
            </div>
          )}

          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.roleplayMessages")}
            description={localizeUi("ui.panels.appearancesettings.chatPositionAndWidthMessageOpacityAndStretching")}
            icon={<Image size="0.875rem" />}
            {...getSettingsSectionAnchorProps("roleplay-messages")}
          >
            <div className="flex flex-col gap-3">
              {overhaulLook ? (
                <SettingsChoiceRow
                  anchorId={getSettingsControlAnchorId("roleplay-chat-position")}
                  label={localizeUi("settings.controls.roleplayChatPosition.label")}
                  help={localizeUi("settings.controls.roleplayChatPosition.help")}
                  // An unknown synced value shows as Center, which is how the chat treats it.
                  value={ROLEPLAY_CHAT_POSITIONS.includes(roleplayChatPosition) ? roleplayChatPosition : "center"}
                  onChange={setRoleplayChatPosition}
                  options={ROLEPLAY_CHAT_POSITIONS.map((position) => ({
                    value: position,
                    label: localizeUi(`settings.controls.roleplayChatPosition.${position}`),
                  }))}
                />
              ) : (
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
                        <button
                          key={position}
                          type="button"
                          onClick={() => setRoleplayChatPosition(position)}
                          aria-pressed={selected}
                          className={SETTINGS_BUTTON_CLASS}
                        >
                          {localizeUi(`settings.controls.roleplayChatPosition.${position}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
                      <input
                        id="roleplay-chat-width-percent"
                        type="range"
                        min={40}
                        max={100}
                        step={1}
                        value={roleplayChatWidthPercent}
                        onChange={(event) => setRoleplayChatWidthPercent(Number(event.target.value))}
                        className="min-w-0 flex-1 accent-[var(--primary)]"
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
              <label
                id={getSettingsControlAnchorId("roleplay-message-opacity")}
                className="flex scroll-mt-3 flex-col gap-1"
              >
                <span className="text-xs font-medium">
                  {localizeUi("ui.panels.appearancesettings.roleplayMessagesBackgroundOpacity")}
                </span>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={chatFontOpacity}
                    onChange={(e) => setChatFontOpacity(Number(e.target.value))}
                    className="flex-1 accent-[var(--primary)]"
                  />
                  <span className="text-xs tabular-nums text-[var(--muted-foreground)] w-8 text-right">
                    {chatFontOpacity}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setChatFontOpacity(90)}
                  disabled={chatFontOpacity === 90}
                  className={overhaulLook ? "ov-linkbtn self-start text-xs" : cn(SETTINGS_BUTTON_CLASS, "self-start")}
                >
                  {localizeUi("ui.panels.appearancesettings.resetOpacityToDefault")}
                </button>
                <span className="text-xs text-[var(--muted-foreground)]">
                  {localizeUi("settings.controls.roleplayMessageOpacity.help")}
                </span>
              </label>

              <ToggleSetting
                anchorId={getSettingsControlAnchorId("stretch-roleplay-messages")}
                label={localizeUi("settings.controls.stretchRoleplayMessages.label")}
                checked={roleplayStretchMessages}
                onChange={setRoleplayStretchMessages}
                help={localizeUi("settings.controls.stretchRoleplayMessages.help")}
              />
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("hide-name-line")}
                label={localizeUi("settings.controls.hideNameLine.label")}
                checked={!hideMessageNameRule}
                onChange={(on) => setHideMessageNameRule(!on)}
                help={localizeUi("settings.controls.hideNameLine.help")}
              />
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("avatars.setup.title")}
            description={localizeUi("ui.panels.appearancesettings.howPortraitsSitBesideRoleplayMessagesAndTheirSize")}
            icon={<CircleUserRound size="0.875rem" />}
            {...getSettingsSectionAnchorProps("roleplay-avatars")}
          >
            <div className="flex flex-col gap-3">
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
              {/* Avatar style and scale stay on this device: a PC fits a side panel, a phone needs room for text. */}
              <p className="flex items-baseline gap-1 text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.panels.appearancesettings.roleplayAvatars")}
                <DeviceScopeTag />
              </p>
              <div
                id={getSettingsControlAnchorId("roleplay-avatar-style")}
                className="grid scroll-mt-3 grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {ROLEPLAY_AVATAR_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={roleplayAvatarStyle === opt.id}
                    onClick={() => setRoleplayAvatarStyle(opt.id)}
                    className={SETTINGS_CHOICE_CARD_CLASS}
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
                      ) : opt.id === "faded" ? (
                        <div className="relative flex h-14 items-stretch overflow-hidden bg-black/25">
                          <div className="mari-settings-scene-preview relative w-[55%] shrink-0 overflow-hidden [mask-image:linear-gradient(to_right,#000_40%,transparent)] [-webkit-mask-image:linear-gradient(to_right,#000_40%,transparent)]">
                            <div className="absolute left-[38%] top-2 h-4 w-4 -translate-x-1/2 rounded-full bg-orange-50/45" />
                            <div className="absolute bottom-0 left-[38%] h-8 w-8 -translate-x-1/2 rounded-t-full bg-zinc-950/35" />
                          </div>
                          <div className="-ml-6 flex-1 px-3 py-2">
                            <div className="h-1.5 w-14 rounded-full bg-white/20" />
                            <div className="mt-1.5 h-1.5 w-20 rounded-full bg-white/12" />
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-14 items-stretch overflow-hidden bg-black/25">
                          <div className="mari-settings-scene-preview relative flex w-[42%] shrink-0 items-end justify-center overflow-hidden">
                            <div className="absolute left-1/2 top-2 h-4 w-4 -translate-x-1/2 rounded-full bg-orange-50/45 shadow-[0_0_12px_rgba(255,237,213,0.35)]" />
                            <div className="h-8 w-8 rounded-t-full bg-zinc-950/35" />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[32%] backdrop-blur-[4px] [mask-image:linear-gradient(to_bottom,transparent_0%,rgba(0,0,0,0.25)_28%,rgba(0,0,0,0.8)_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,rgba(0,0,0,0.25)_28%,rgba(0,0,0,0.8)_100%)]" />
                            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(255,255,255,0)_0%,rgba(255,255,255,0)_72%,rgba(113,113,122,0.84)_92%,rgba(113,113,122,1)_100%)]" />
                          </div>
                          <div className="flex-1 px-3 py-2">
                            <div className="h-1.5 w-14 rounded-full bg-white/20" />
                            <div className="mt-1.5 h-1.5 w-20 rounded-full bg-white/12" />
                          </div>
                        </div>
                      )}
                    </div>
                    <span className="font-semibold">{localizeUi(opt.label)}</span>
                    <span className="text-[0.625rem] leading-tight text-[var(--muted-foreground)]">
                      {localizeUi(opt.desc)}
                    </span>
                  </button>
                ))}
              </div>
              <div className="ov-flat-box rounded-lg border border-[var(--border)] bg-[var(--secondary)]/45 p-3">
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
                      <span className="flex items-baseline gap-1 text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.panels.appearancesettings.messageAvatarScale")}
                        <DeviceScopeTag />
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.75}
                          max={2.5}
                          step={0.05}
                          value={roleplayAvatarScale}
                          onChange={(e) => setRoleplayAvatarScale(Number(e.target.value))}
                          className="min-w-0 flex-1 accent-[var(--primary)]"
                        />
                        <span className="w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                          {Math.round(roleplayAvatarScale * 100)}%
                        </span>
                      </div>
                    </label>
                    <label
                      id={getSettingsControlAnchorId("roleplay-sprite-scale")}
                      className="flex scroll-mt-3 min-w-0 flex-col gap-1"
                    >
                      <span className="text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.panels.appearancesettings.defaultSpriteScale")}
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.5}
                          max={1.75}
                          step={0.05}
                          value={roleplaySpriteScale}
                          onChange={(e) => setRoleplaySpriteScale(Number(e.target.value))}
                          className="min-w-0 flex-1 accent-[var(--primary)]"
                        />
                        <span className="w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                          {Math.round(roleplaySpriteScale * 100)}%
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.appearancesettings.rectanglesKeepTheCompactSideSlotButGivePortraits")}
              </p>
            </div>
          </SettingsSection>

          <SettingsSection
            title={localizeUi("chat.roleplayVn.visualNovel")}
            description={localizeUi("ui.panels.appearancesettings.visualNovelDisplayAutoPlayAndArtSizeFor")}
            icon={<BookOpen size="0.875rem" />}
            {...getSettingsSectionAnchorProps("visual-novel")}
          >
            <div className="flex flex-col gap-3">
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("roleplay-vn-display")}
                label={localizeUi("settings.roleplayVn.enabled")}
                help={localizeUi("settings.roleplayVn.help")}
                checked={activeRoleplayStyle === "visual-novel"}
                onChange={(enabled) => {
                  const style = enabled ? "visual-novel" : "classic";
                  // An open Roleplay switches alone (theming round 6); the default for chats without
                  // their own style only changes with no Roleplay open.
                  if (appearanceChat?.mode === "roleplay")
                    updateMeta.mutate({ id: appearanceChat.id, roleplayDisplayStyle: style });
                  else setRoleplayDisplayStyle(style);
                }}
              />
              <p className="text-xs text-[var(--muted-foreground)]">
                {localizeUi(
                  appearanceChat?.mode === "roleplay"
                    ? "settings.roleplayVn.scope"
                    : "settings.roleplayVn.scopeDefault",
                )}
              </p>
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
                <input
                  type="range"
                  min={200}
                  max={10000}
                  step={100}
                  value={roleplayVnAutoPlayDelay}
                  disabled={!roleplayVnAutoPlay}
                  onChange={(event) => setRoleplayVnAutoPlayDelay(Number(event.target.value))}
                  className="w-full accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
              <div className="ov-flat-box ov-flat-box--rows grid gap-3 rounded-lg border border-[var(--border)] p-3 sm:grid-cols-2">
                <label
                  id={getSettingsControlAnchorId("roleplay-vn-portrait-scale")}
                  className="flex scroll-mt-3 min-w-0 flex-col gap-2 text-xs"
                >
                  <span>{localizeUi("ui.panels.appearancesettings.dialoguePortraitScale")}</span>
                  <div className="flex min-h-11 items-center gap-2">
                    <input
                      type="range"
                      min={0.75}
                      max={1.75}
                      step={0.05}
                      value={roleplayVnPortraitScale}
                      onChange={(event) => setRoleplayVnPortraitScale(Number(event.target.value))}
                      className="min-w-0 flex-1 accent-[var(--primary)]"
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
                    <input
                      type="range"
                      min={0.75}
                      max={2.75}
                      step={0.05}
                      value={roleplayVnSpriteScale}
                      onChange={(event) => setRoleplayVnSpriteScale(Number(event.target.value))}
                      className="min-w-0 flex-1 accent-[var(--primary)]"
                    />
                    <span className="w-10 text-right tabular-nums">{Math.round(roleplayVnSpriteScale * 100)}%</span>
                  </div>
                </label>
              </div>
            </div>
          </SettingsSection>
        </>
      )}

      {group === "game" && (
        <>
          <h2 className="text-sm font-semibold" data-appearance-group="game">
            {localizeUi("settings.appearance.groups.game")}
          </h2>
          <SettingsSection
            title={localizeUi("ui.panels.appearancesettings.gameArt")}
            description={localizeUi("ui.panels.appearancesettings.portraitAndSpriteSizeInGameMode")}
            icon={<ScrollText size="0.875rem" />}
            {...getSettingsSectionAnchorProps("game-presentation")}
          >
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5">
                  <Image size="0.75rem" className="text-[var(--muted-foreground)]" />
                  <span className="text-xs font-medium">{localizeUi("ui.panels.appearancesettings.gameVnArt")}</span>
                  <HelpTooltip
                    text={localizeUi(
                      "ui.panels.appearancesettings.scalesGameModeDialoguePortraitsSeparatelyFromTheCenter",
                    )}
                  />
                </div>
                <div className="mari-settings-boxed-group ov-flat-box rounded-lg border border-[var(--border)] bg-[var(--secondary)]/45 p-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="flex h-20 w-full shrink-0 items-end justify-center gap-3 overflow-hidden rounded-md bg-black/30 p-2 ring-1 ring-[var(--border)]/70 sm:w-28">
                      <div
                        className="shrink-0 rounded-lg border border-white/20 bg-gradient-to-b from-sky-300/80 via-cyan-200/65 to-slate-800/90 shadow-lg transition-all"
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
                        <span className="text-xs font-medium text-[var(--foreground)]">
                          {localizeUi("ui.panels.appearancesettings.dialoguePortraitScale")}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.75}
                            max={1.75}
                            step={0.05}
                            value={gameAvatarScale}
                            onChange={(e) => setGameAvatarScale(Number(e.target.value))}
                            className="min-w-0 flex-1 accent-[var(--primary)]"
                          />
                          <span className="w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                            {Math.round(gameAvatarScale * 100)}%
                          </span>
                        </div>
                      </label>
                      <label
                        id={getSettingsControlAnchorId("game-full-body-sprite-scale")}
                        className="flex scroll-mt-3 min-w-0 flex-col gap-1"
                      >
                        <span className="text-xs font-medium text-[var(--foreground)]">
                          {localizeUi("ui.panels.appearancesettings.fullBodySpriteScale")}
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.75}
                            max={2.75}
                            step={0.05}
                            value={gameFullBodySpriteScale}
                            onChange={(e) => setGameFullBodySpriteScale(Number(e.target.value))}
                            className="min-w-0 flex-1 accent-[var(--primary)]"
                          />
                          <span className="w-12 text-right text-xs tabular-nums text-[var(--muted-foreground)]">
                            {Math.round(gameFullBodySpriteScale * 100)}%
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </SettingsSection>
        </>
      )}
    </div>
  );
}

function GenerationsSettings() {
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

  return (
    <div className="flex flex-col gap-3">
      <SettingsIntro>
        {localizeUi("ui.panels.generationssettings.globalDefaultsForGeneratedImagesVideosAndReusablePrompt")}
      </SettingsIntro>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-4 py-8 text-xs text-[var(--marinara-chat-chrome-panel-muted)]">
          <Spinner size="md" />
          {localizeUi("ui.panels.generationssettings.checkingInstalledAgents")}
        </div>
      ) : !illustratorInstalled ? (
        <SettingsSection
          title={localizeUi("ui.panels.generationssettings.illustratorAgent")}
          description={localizeUi("ui.panels.generationssettings.neededForImageAndVideoGeneration")}
          icon={<WandSparkles size="0.875rem" />}
          {...getSettingsSectionAnchorProps("overall-generations")}
        >
          <div className="flex flex-col items-start gap-3">
            <p className="text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-text)]">
              {localizeUi("ui.panels.generationssettings.downloadIllustratorAgentFirstFromAgentsTabToEnable")}
            </p>
            <button type="button" onClick={openDownloadAgents} className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}>
              <Download size="0.8125rem" />
              {localizeUi("ui.panels.generationssettings.downloadIllustratorAgent")}
            </button>
          </div>
        </SettingsSection>
      ) : (
        <>
          <OverallGenerationSettings />
          <ImageGenerationSettings />
          <VideoGenerationSettings />
          <div id={getSettingsSectionAnchorId("prompt-overrides")} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)]/70 bg-[var(--background)]/35 px-3 py-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--foreground)]">
                  {localizeUi("settings.sections.promptOverrides.title")}
                </div>
                <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("imageSettings.generations.promptOverrides")}
                </div>
              </div>
            </div>
            <PromptOverridesEditor
              title={localizeUi("settings.prompts.video.title")}
              description={localizeUi("settings.prompts.video.description")}
              help={localizeUi("settings.prompts.video.help")}
              keys={VIDEO_PROMPT_TEMPLATE_KEYS}
              preferredKey="game.video"
            />
          </div>
        </>
      )}
    </div>
  );
}

function AddonsSettings() {
  const { t: localizeUi } = useUiTranslation();
  const { data: extensionPolicy } = usePersonalExtensionPolicy();
  return (
    <div className="flex flex-col gap-3">
      <SettingsIntro>
        {localizeUi("ui.panels.addonssettings.privateCustomBehaviorAndAppearanceSyncedByThisMarinara")}
      </SettingsIntro>
      <ExtensionRevisionHistorySettings />
      <PersonalExtensionsSettings showIntro={false} />
      {extensionPolicy?.externalExtensionsEnabled && <ExternalExtensionsSettings />}
      <ThemesSettings showIntro={false} />
    </div>
  );
}

const THEME_PREVIEW_DEBOUNCE_MS = 300;

function ThemesSettings({ showIntro = true }: { showIntro?: boolean } = {}) {
  const allowThemeHtml = useUIStore((s) => s.allowThemeHtml);
  const setAllowThemeHtml = useUIStore((s) => s.setAllowThemeHtml);
  const { t: localizeUi } = useUiTranslation();
  const { data: syncedThemes = [], isLoading } = useThemes();
  const createTheme = useCreateTheme();
  const updateTheme = useUpdateTheme();
  const deleteTheme = useDeleteTheme();
  const setActiveTheme = useSetActiveTheme();
  const activateTheme = useActivateTheme();
  const queryClient = useQueryClient();
  // A theme being tried shows as picked here, though only this tab has it until Keep.
  const trialThemeId = useThemeSafetyStore((s) => s.pendingKeep?.themeId ?? null);
  const activeCustomTheme =
    (trialThemeId ? syncedThemes.find((theme) => theme.id === trialThemeId) : null) ??
    syncedThemes.find((theme) => theme.isActive) ??
    null;
  const isSavingTheme = createTheme.isPending || updateTheme.isPending || setActiveTheme.isPending;
  const scheme = useUIStore((s) => s.theme);

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null); // null = creating new
  const [themeName, setThemeName] = useState("");
  const [themeCss, setThemeCss] = useState("");
  const [themeMeta, setThemeMeta] = useState<ThemeMeta>({});
  const [livePreview, setLivePreview] = useState(true);
  const [importQueue, setImportQueue] = useState<Array<ThemePackage & { metaProblems: string[] }>>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [previewProblems, setPreviewProblems] = useState<ThemeGuardProblem[]>([]);
  // What the chrome guard found when Save was pressed; cleared by the next edit.
  const [saveProblems, setSaveProblems] = useState<ThemeGuardProblem[]>([]);
  const cssBoxRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => setSaveProblems([]), [themeCss, themeMeta]);

  // Replacing a dense app-level stylesheet invalidates styles across the full
  // document. Keep typing immediate and apply only the settled preview instead
  // of forcing that work for every character entered.
  useEffect(() => {
    const previewStyleId = "marinara-css-editor-preview";
    const existingStyle = document.getElementById(previewStyleId) as HTMLStyleElement | null;

    // A theme made for the other scheme previews the way it will be: off (the checks below the CSS say why).
    if (!editorOpen || !livePreview || !themeShowsInScheme(themeMeta.colorScheme, scheme)) {
      existingStyle?.remove();
      document.getElementById(`${previewStyleId}-important`)?.remove();
      setPreviewProblems([]);
      return;
    }

    const style = existingStyle ?? document.createElement("style");
    if (!existingStyle) {
      style.id = previewStyleId;
      document.head.appendChild(style);
    }

    style.dataset.mariCustomCss = "preview";
    let guardTimeout: number | undefined;
    const previewTimeout = window.setTimeout(() => {
      const css = prepareThemeCss(sanitizeAppCss(`${themeFontFaceCss(themeMeta)}\n${themeCss}`), [
        ...(themeMeta.images ?? []),
        ...(themeMeta.backgrounds ?? []),
      ]).css;
      // Security audit: a preview that writes text pretending to be the app or points outside the
      // theme is never shown (lib/theme-content-check.ts).
      const contentProblems = contentProblemsAsGuard({ css, rawCss: themeCss, meta: themeMeta });
      if (contentProblems.length) {
        style.media = "not all";
        style.textContent = "";
        document.getElementById(`${previewStyleId}-important`)?.remove();
        setPreviewProblems(contentProblems);
        return;
      }
      style.media = "";
      style.textContent = css;
      // Keep the preview after the active-theme injector's saved CSS.
      document.head.appendChild(style);
      let important = document.getElementById(`${previewStyleId}-important`) as HTMLStyleElement | null;
      const importantCss = extractImportantThemeCss(css);
      if (importantCss) {
        important ??= document.createElement("style");
        important.id = `${previewStyleId}-important`;
        important.dataset.mariCustomCss = "preview";
        important.media = "";
        important.textContent = importantCss;
        document.head.appendChild(important);
      } else important?.remove();
      // The preview obeys the same rule as a saved theme: it may restyle the top bar and the
      // sidebars, never hide, move or cover them. A preview that does is paused, with the reason.
      guardTimeout = window.setTimeout(() => {
        const sheets = [style, important].filter((sheet): sheet is HTMLStyleElement => !!sheet?.isConnected);
        const problems = checkProtectedChrome(sheets);
        if (problems.length > 0) sheets.forEach((sheet) => (sheet.media = "not all"));
        setPreviewProblems(problems);
      }, 450);
    }, THEME_PREVIEW_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(previewTimeout);
      window.clearTimeout(guardTimeout);
    };
  }, [editorOpen, livePreview, themeCss, themeMeta, scheme]);

  useEffect(
    () => () => {
      document.getElementById("marinara-css-editor-preview")?.remove();
      document.getElementById("marinara-css-editor-preview-important")?.remove();
    },
    [],
  );

  const openNewTheme = useCallback(() => {
    setEditingId(null);
    setThemeName("");
    setThemeCss(CSS_TEMPLATE);
    setThemeMeta({});
    setEditorOpen(true);
  }, []);

  const openEditTheme = useCallback((theme: Theme) => {
    setEditingId(theme.id);
    setThemeName(theme.name);
    setThemeCss(normalizeThemeCss(theme.css));
    setThemeMeta(theme.meta ?? {});
    setEditorOpen(true);
  }, []);

  // Starter themes (round 6) are read-only, like the built-in preset: Clone + Edit makes the
  // person's own copy and opens the editor on it.
  const [cloningId, setCloningId] = useState<string | null>(null);
  const cloneAndEditTheme = useCallback(
    async (theme: Theme) => {
      setCloningId(theme.id);
      try {
        const taken = new Set(syncedThemes.map((item) => item.name));
        const base = localizeUi("theming.starter.copyName", { name: theme.name, defaultValue: "{{name}} (my copy)" });
        let name = base;
        for (let n = 2; taken.has(name); n += 1) name = `${base} ${n}`;
        const copy = await createTheme.mutateAsync({
          name,
          css: theme.css,
          meta: theme.meta ?? undefined,
          installedAt: new Date().toISOString(),
        });
        openEditTheme(copy);
        toast.success(localizeUi("theming.starter.copied", { name, defaultValue: "Made your own copy: {{name}}" }));
      } catch (err) {
        console.error("[ThemesSettings] Failed to copy theme:", err);
        toast.error(localizeUi("theming.starter.copyFailed", { defaultValue: "Couldn't make a copy of the theme." }));
      } finally {
        setCloningId(null);
      }
    },
    [createTheme, localizeUi, openEditTheme, syncedThemes],
  );

  const ownThemes = syncedThemes.filter((theme) => !theme.builtIn);
  const starterThemes = syncedThemes.filter((theme) => theme.builtIn).sort((a, b) => a.name.localeCompare(b.name));
  const renderThemeRow = (t: Theme) => (
    <div
      key={t.id}
      className={cn(
        // Consistency audit P4/T13: on a narrow screen the actions move to their own line, so the
        // name, author and tags keep the row's width.
        "flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs transition-all",
        activeCustomTheme?.id === t.id
          ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/30"
          : "bg-[var(--secondary)] text-[var(--secondary-foreground)] hover:bg-[var(--accent)]",
      )}
    >
      <button
        onClick={() => {
          // A starter theme was never installed, so switching to it is when its suggested
          // Appearance settings (day and night, fonts) apply; Go back puts them back.
          // Whatever the theme before it changed goes back first (useActivateTheme).
          const keys = t.builtIn ? themeSettingKeys(t.meta?.settings) : [];
          activateTheme(t, keys.length && t.meta?.settings ? { settings: t.meta.settings, keys } : null).catch(
            (err: unknown) => {
              console.error("[ThemesSettings] Failed to activate theme:", err);
              toast.error(localizeUi("ui.panels.themessettings.failedToActivateTheme"));
            },
          );
        }}
        className="flex min-w-0 flex-[1_1_12rem] items-center gap-2 text-left"
        data-theme-card={t.id}
      >
        {t.meta?.thumbnail ? (
          <img
            src={t.meta.thumbnail}
            alt=""
            className="h-7 w-11 shrink-0 rounded object-cover ring-1 ring-[var(--border)]"
          />
        ) : (
          <span className="flex h-7 w-11 shrink-0 items-center justify-center rounded bg-[var(--muted)]/60 ring-1 ring-[var(--border)]">
            <FileCode2 size="0.75rem" className="mari-chrome-accent-icon" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="mari-chrome-text truncate">{t.name}</span>
          {t.meta?.author || t.meta?.version ? (
            <span className="mari-chrome-text-muted truncate text-[0.625rem]">
              {[
                t.meta?.author ? localizeUi("theming.import.by", { author: t.meta.author }) : null,
                t.meta?.version ? `v${t.meta.version}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : null}
          <ThemeLabels meta={t.meta} className="mt-0.5 flex flex-wrap gap-1" />
        </span>
        {activeCustomTheme?.id === t.id && (
          <Check size="0.75rem" className="mari-chrome-accent-icon ml-auto shrink-0" />
        )}
      </button>
      <span className="ml-auto flex shrink-0 items-center gap-2">
        <ThemeCreditsButton name={t.name} meta={t.meta} />
        {t.builtIn ? (
          <button
            type="button"
            onClick={() => void cloneAndEditTheme(t)}
            disabled={cloningId === t.id}
            className={cn(SETTINGS_ICON_BUTTON_CLASS, "disabled:opacity-50")}
            title={localizeUi("theming.starter.clone", { defaultValue: "Clone + edit" })}
            aria-label={localizeUi("ui.panels.settingspanel.value1Value2", {
              value1: localizeUi("theming.starter.clone", { defaultValue: "Clone + edit" }),
              value2: t.name,
            })}
            data-theme-clone={t.id}
          >
            {cloningId === t.id ? <Loader2 size="0.75rem" className="animate-spin" /> : <Copy size="0.75rem" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openEditTheme(t)}
            className={SETTINGS_ICON_BUTTON_CLASS}
            title={localizeUi("settings.actions.editThemeCss")}
            aria-label={localizeUi("ui.panels.settingspanel.value1Value2", {
              value1: localizeUi("settings.actions.editThemeCss"),
              value2: t.name,
            })}
          >
            <Code size="0.75rem" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            downloadJsonFile(buildThemeFile(t), `${sanitizeExportFilenamePart(t.name, "theme")}.json`);
          }}
          className={SETTINGS_ICON_BUTTON_CLASS}
          title={localizeUi("settings.actions.exportTheme")}
          aria-label={localizeUi("ui.panels.settingspanel.value1Value2", {
            value1: localizeUi("settings.actions.exportTheme"),
            value2: t.name,
          })}
        >
          <Upload size="0.75rem" />
        </button>
        {
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const confirmed = await showConfirmDialog({
                  title: localizeUi("ui.panels.themessettings.deleteTheme"),
                  message: t.builtIn
                    ? localizeUi("theming.gallery.removeConfirm", {
                        name: t.name,
                        defaultValue:
                          "Remove {{name}} from this install? You can download it again from the theme gallery any time.",
                      })
                    : localizeUi("ui.panels.themessettings.deleteValue1ThisPermanentlyRemovesTheSavedThemeCss", {
                        value1: t.name,
                      }),
                  confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                  tone: "destructive",
                });
                if (!confirmed) return;
                try {
                  const wasActive = syncedThemes.find((item) => item.id === t.id)?.isActive === true;
                  await deleteTheme.mutateAsync(t.id);
                  if (wasActive) putBackOwnLook(t);
                  toast.success(localizeUi("ui.panels.themessettings.themeValue1Removed", { value1: t.name }));
                } catch (err) {
                  console.error("[ThemesSettings] Failed to remove theme:", err);
                  toast.error(localizeUi("ui.panels.themessettings.failedToRemoveTheme"));
                }
              })();
            }}
            className={cn(SETTINGS_ICON_BUTTON_CLASS, "mari-chrome-control--danger")}
            title={localizeUi("settings.actions.removeTheme")}
            aria-label={localizeUi("ui.panels.settingspanel.value1Value2", {
              value1: localizeUi("settings.actions.removeTheme"),
              value2: t.name,
            })}
          >
            <Trash2 size="0.75rem" />
          </button>
        }
      </span>
      {activeCustomTheme?.id === t.id ? <ThemeSchemeNote theme={t} className="basis-full" /> : null}
    </div>
  );

  // "Edit theme" from the safety bar or a theme preview opens the editor on that theme.
  const editRequestId = useThemeEditRequest((state) => state.themeId);
  useEffect(() => {
    if (!editRequestId) return;
    const theme = syncedThemes.find((item) => item.id === editRequestId);
    if (!theme) return;
    takeThemeEditRequest();
    if (theme.builtIn) void cloneAndEditTheme(theme);
    else openEditTheme(theme);
  }, [cloneAndEditTheme, editRequestId, openEditTheme, syncedThemes]);

  const handleSave = useCallback(
    async (force = false) => {
      try {
        const name = themeName.trim() || localizeUi("ui.panels.themessettings.untitledTheme");
        const css = normalizeThemeCss(themeCss);
        // Save runs the same guard as a live theme first, whether or not Preview is on, so a theme
        // that hides or covers the protected chrome is caught here and not on someone else's screen.
        if (!force) {
          const problems = await checkThemeCssReady(`${themeFontFaceCss(themeMeta)}\n${css}`, [
            ...(themeMeta.images ?? []),
            ...(themeMeta.backgrounds ?? []),
          ]);
          setSaveProblems(problems);
          if (problems.length > 0) return;
        }
        setSaveProblems([]);
        if (editingId) {
          await updateTheme.mutateAsync({ id: editingId, name, css, meta: themeMeta });
          // Edited CSS gets a fresh check from the chrome guard.
          if (useThemeSafetyStore.getState().blockedThemeId === editingId) {
            useThemeSafetyStore.getState().clearBlockedTheme();
          }
          toast.success(localizeUi("ui.panels.themessettings.themeValue1Updated", { value1: name }));
        } else {
          const theme = await createTheme.mutateAsync({
            name,
            css,
            meta: themeMeta,
            installedAt: new Date().toISOString(),
          });
          await activateTheme(theme);
          toast.success(localizeUi("ui.panels.themessettings.themeValue1SavedKeepIt", { value1: name }));
        }
        setEditorOpen(false);
      } catch (err) {
        console.error("[ThemesSettings] Failed to save theme:", err);
        toast.error(localizeUi("ui.panels.themessettings.failedToSaveThemeCheckTheBrowserConsoleFor"));
      }
    },
    [activateTheme, createTheme, editingId, themeCss, themeMeta, themeName, updateTheme, localizeUi],
  );

  const openThemeGuide = useCallback(() => {
    useUIStore.getState().openModal("docs-viewer", { initialDoc: "appearance/theme-author-guide.md", newTab: true });
  }, []);

  const jumpToCssLine = useCallback((line: number) => {
    const box = cssBoxRef.current;
    if (!box) return;
    const lines = box.value.split("\n");
    const start = lines.slice(0, Math.max(0, line - 1)).reduce((total, text) => total + text.length + 1, 0);
    const end = start + (lines[line - 1]?.length ?? 0);
    box.focus();
    box.setSelectionRange(start, end);
    const lineHeight = Number.parseFloat(getComputedStyle(box).lineHeight) || 16;
    box.scrollTop = Math.max(0, (line - 3) * lineHeight);
  }, []);

  // Importing reads the file, then shows a preview per theme before anything is installed.
  const handleImportThemeFile = async (file: File) => {
    try {
      const packages = await readThemeFile(file);
      const latestThemes = await api.get<Theme[]>("/themes");
      // Same CSS counts as already installed only when the details (version, thumbnail, fonts, …)
      // match too; a file that only bumps its version is offered as an update.
      const fresh = packages.filter((pkg) => {
        const twin = findDuplicateTheme(latestThemes, pkg.name, pkg.css);
        return !twin || JSON.stringify(twin.meta ?? {}) !== JSON.stringify(pkg.meta ?? {});
      });
      const alreadySynced = packages.length - fresh.length;
      if (packages.length === 0) {
        toast.error(localizeUi("ui.panels.themessettings.noValidThemesFoundInFile"));
        return;
      }
      if (alreadySynced > 0) {
        toast.message(localizeUi("theming.import.alreadyInstalled", { count: alreadySynced }));
      }
      setImportQueue(fresh);
    } catch (err) {
      console.error("[ThemesSettings] Failed to import theme:", err);
      toast.error(
        err instanceof SyntaxError
          ? localizeUi("ui.panels.themessettings.failedToImportThemeTheJsonCouldNotBe")
          : localizeUi("ui.panels.themessettings.failedToImportThemeEnsureValidFile"),
      );
    }
  };

  // All or nothing: the theme is saved first, then its backgrounds (each one may be skipped), and
  // only then are its settings applied and the theme switched on. Settings are snapshotted first,
  // so "Go back" (or no answer) puts them back too, and a failure part-way restores them.
  const handleInstallTheme = async (choice: ThemeInstallChoice) => {
    const { pkg } = choice;
    if (themeHasHtml(pkg.meta) && !useUIStore.getState().allowThemeHtml) {
      toast.error(
        localizeUi("theming.html.blocked", {
          defaultValue: "This theme has HTML. Turn on Allow themes with HTML in CSS Themes to install it.",
        }),
      );
      return;
    }
    setImportBusy(true);
    let created: Theme | null = null;
    let restore: ReturnType<typeof snapshotThemeSettings> | null = null;
    try {
      let theme: Theme;
      if (choice.replaceId) {
        theme = await updateTheme.mutateAsync({ id: choice.replaceId, name: pkg.name, css: pkg.css, meta: pkg.meta });
        if (useThemeSafetyStore.getState().blockedThemeId === choice.replaceId) {
          useThemeSafetyStore.getState().clearBlockedTheme();
        }
      } else {
        const taken = new Set(syncedThemes.map((item) => item.name));
        let name = pkg.name;
        for (let n = 2; taken.has(name); n += 1) name = `${pkg.name} (${n})`;
        theme = await createTheme.mutateAsync({
          name,
          css: pkg.css,
          meta: pkg.meta,
          installedAt: new Date().toISOString(),
        });
        created = theme;
      }
      let skipped = 0;
      if (choice.addBackgrounds && pkg.meta.backgrounds?.length) {
        for (const background of pkg.meta.backgrounds) {
          try {
            const formData = new FormData();
            formData.append("file", dataUrlToFile(background.src, background.name));
            // dedupe: an update (or Keep both) doesn't add the same picture to the gallery again.
            await api.upload("/backgrounds/upload?dedupe=1", formData);
          } catch (err) {
            skipped += 1;
            console.warn("[ThemesSettings] Couldn't add a theme background:", background.name, err);
          }
        }
        void queryClient.invalidateQueries({ queryKey: ["backgrounds"] });
      }
      const keys = pkg.meta.settings ? choice.settingsKeys : [];
      if (choice.activate && !choice.replaceId) {
        // Switching on: the theme before it comes off cleanly, and these settings come off with this one.
        await activateTheme(theme, pkg.meta.settings && keys.length > 0 ? { settings: pkg.meta.settings, keys } : null);
      } else if (pkg.meta.settings && keys.length > 0) {
        restore = snapshotThemeSettings(keys);
        applyThemeSettings(pkg.meta.settings, keys);
      }
      created = null;
      const done = choice.replaceId
        ? localizeUi("ui.panels.themessettings.themeValue1Updated", { value1: theme.name })
        : localizeUi("theming.import.installed", { name: theme.name });
      if (skipped > 0) {
        toast.warning(
          localizeUi("ui.chat.scheduletimeline.value1Value2", {
            value1: done,
            value2: localizeUi("theming.import.backgroundsSkipped", {
              count: skipped,
              defaultValue: "{{count}} background(s) couldn't be added.",
            }),
          }),
        );
      } else toast.success(done);
      setImportQueue((queue) => queue.slice(1));
    } catch (err) {
      console.error("[ThemesSettings] Failed to install theme:", err);
      // Undo what got done: settings back as they were, and a theme created by this install removed.
      if (restore) applyThemeSettings(restore.settings, restore.keys);
      if (created) await deleteTheme.mutateAsync(created.id).catch(() => undefined);
      toast.error(
        getPrivilegedActionErrorMessage(err, localizeUi("ui.panels.themessettings.failedToImportThemeEnsureValidFile")),
      );
    } finally {
      setImportBusy(false);
    }
  };

  const pickThemeAsset = (accept: string, onFile: (dataUrl: string, file: File) => void) =>
    triggerFilePicker({
      accept,
      onSelect: (files) => {
        const file = files[0];
        if (!file) return;
        fileToDataUrl(file)
          .then((dataUrl) => onFile(dataUrl, file))
          .catch(() => toast.error(localizeUi("theming.editor.assetFailed")));
      },
    });

  // ── CSS Editor View ──
  // Inside the same section as the list, so the new layout's Settings page (which shows only
  // settings sections) shows the editor too.
  if (editorOpen) {
    return (
      <SettingsSection
        title={localizeUi("ui.panels.themessettings.cssThemes")}
        description={localizeUi("settings.sections.themeLibrary.componentDescription")}
        icon={<Palette size="0.875rem" />}
        {...getSettingsSectionAnchorProps("theme-library")}
      >
        <div className="flex flex-col gap-3" data-theme-editor="true">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label={localizeUi("settings.actions.closeThemeEditor")}
                title={localizeUi("settings.actions.closeThemeEditor")}
                className={SETTINGS_ICON_BUTTON_CLASS}
              >
                <X size="0.75rem" />
              </button>
              <span className="text-xs font-semibold">
                {editingId
                  ? localizeUi("ui.panels.themessettings.editTheme")
                  : localizeUi("ui.panels.themessettings.newTheme")}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openThemeGuide}
                className={SETTINGS_ICON_BUTTON_CLASS}
                aria-label={localizeUi("theming.guide.open", { defaultValue: "Theme author guide" })}
                title={localizeUi("theming.guide.open", { defaultValue: "Theme author guide" })}
              >
                <BookOpen size="0.75rem" />
              </button>
              <button
                type="button"
                onClick={() => setLivePreview(!livePreview)}
                aria-pressed={livePreview}
                className={SETTINGS_BUTTON_CLASS}
                title={
                  livePreview
                    ? localizeUi("ui.panels.themessettings.disableLivePreview")
                    : localizeUi("ui.panels.themessettings.enableLivePreview")
                }
              >
                {livePreview ? <Eye size="0.75rem" /> : <EyeOff size="0.75rem" />}
                {localizeUi("settings.notifications.customSound.actions.preview")}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={isSavingTheme}
                className={SETTINGS_COMPACT_PRIMARY_BUTTON_CLASS}
              >
                {isSavingTheme ? <Spinner size="sm" /> : <Save size="0.75rem" />}
                {isSavingTheme
                  ? localizeUi("ui.noodle.stageprofileform.saving")
                  : localizeUi("ui.noodle.noodlehome.save")}
              </button>
            </div>
          </div>

          {/* Theme name */}
          <input
            type="text"
            value={themeName}
            onChange={(e) => setThemeName(e.target.value)}
            placeholder={localizeUi("settings.placeholders.themeName")}
            aria-label={localizeUi("theming.editor.themeName", { defaultValue: "Theme name" })}
            className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]/50"
          />

          <ThemePackageDetails
            meta={themeMeta}
            onChange={setThemeMeta}
            onPickThumbnail={() =>
              pickThemeAsset("image/png,image/jpeg,image/webp", (dataUrl) => {
                void shrinkImageDataUrl(dataUrl).then((thumbnail) => setThemeMeta((meta) => ({ ...meta, thumbnail })));
              })
            }
            onAddFont={() =>
              pickThemeAsset(".woff2,.woff,.ttf,.otf", (dataUrl, file) => {
                // The family name comes from the font itself when it can be read, so it matches the
                // name the theme's CSS uses; otherwise from the file name.
                void readFontFamily(dataUrl).then((name) =>
                  setThemeMeta((meta) => ({
                    ...meta,
                    fonts: [
                      ...(meta.fonts ?? []),
                      {
                        family: name ?? file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " "),
                        src: dataUrl,
                      },
                    ],
                  })),
                );
              })
            }
            onAddImages={() =>
              triggerFilePicker({
                accept: "image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml",
                multiple: true,
                onSelect: (files) => {
                  for (const file of Array.from(files)) {
                    // Still PNG and JPEG become WebP on the way in (lib/theme-images.ts).
                    void fileToDataUrl(file)
                      .then((dataUrl) => shrinkThemeImage(dataUrl))
                      .then((src) =>
                        setThemeMeta((meta) => {
                          const extension = /^data:image\/([a-z0-9.+-]+)/.exec(src)?.[1] ?? "png";
                          const base = file.name.replace(/\.[a-z0-9]+$/i, "");
                          const name = themeImageName(
                            `${base}.${extension.replace("svg+xml", "svg").replace("jpeg", "jpg")}`,
                            meta.images,
                          );
                          return { ...meta, images: [...(meta.images ?? []), { name, src }] };
                        }),
                      )
                      .catch(() => toast.error(localizeUi("theming.editor.assetFailed")));
                  }
                },
              })
            }
            onInsertImage={(name) => {
              const reference = `url("theme:${name}")`;
              const box = cssBoxRef.current;
              if (box) {
                const start = box.selectionStart ?? themeCss.length;
                const end = box.selectionEnd ?? start;
                setThemeCss(`${themeCss.slice(0, start)}${reference}${themeCss.slice(end)}`);
                window.setTimeout(() => {
                  box.focus();
                  box.setSelectionRange(start + reference.length, start + reference.length);
                }, 0);
              }
              void navigator.clipboard?.writeText(reference).catch(() => undefined);
            }}
            onAddBackground={() =>
              pickThemeAsset("image/png,image/jpeg,image/webp", (dataUrl, file) =>
                setThemeMeta((meta) => ({
                  ...meta,
                  backgrounds: [...(meta.backgrounds ?? []), { name: file.name, src: dataUrl }],
                })),
              )
            }
          />

          {/* CSS textarea */}
          <textarea
            ref={cssBoxRef}
            value={themeCss}
            onChange={(e) => setThemeCss(e.target.value)}
            spellCheck={false}
            aria-label={localizeUi("theming.editor.cssLabel", { defaultValue: "Theme CSS" })}
            className="min-h-[22.5rem] resize-y rounded-lg border border-[var(--border)] bg-[var(--marinara-editor-control-bg)] p-3 font-mono text-[0.6875rem] leading-relaxed text-[var(--marinara-editor-text)] outline-none transition-colors focus:border-[var(--primary)]/50 placeholder:text-[var(--marinara-editor-muted)]"
            placeholder={localizeUi("settings.placeholders.themeCss")}
          />

          <ThemeEditorChecks
            css={themeCss}
            madeFor={themeMeta.colorScheme}
            onMadeForChange={(colorScheme) => setThemeMeta((meta) => ({ ...meta, colorScheme }))}
            previewProblems={previewProblems}
            saveProblems={saveProblems}
            onSaveAnyway={() => void handleSave(true)}
            onJumpToLine={jumpToCssLine}
          />

          {/* Quick reference: the stable v1.1 tokens and hooks; the full list is in the guide. */}
          <details className="group rounded-lg bg-[var(--secondary)]/50 ring-1 ring-[var(--border)]">
            <summary className="cursor-pointer px-3 py-2 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]">
              {localizeUi("ui.panels.themessettings.cssVariableReference")}
            </summary>
            <div className="border-t border-[var(--border)] px-3 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
                {THEME_REFERENCE.map(([token, key, fallback]) => (
                  <Fragment key={token}>
                    <dt className="font-mono text-[var(--foreground)]">{token}</dt>
                    <dd>{localizeUi(key, { defaultValue: fallback })}</dd>
                  </Fragment>
                ))}
              </dl>
              <button
                type="button"
                onClick={openThemeGuide}
                className="mt-2 inline-flex items-center gap-1 font-medium text-[var(--primary)] underline-offset-2 hover:underline"
              >
                <BookOpen size="0.6875rem" />
                {localizeUi("theming.guide.link", {
                  defaultValue: "Theme author guide: every token, part hook and safety rule",
                })}
              </button>
            </div>
          </details>
        </div>
      </SettingsSection>
    );
  }

  // Theme List View
  return (
    <div className="flex flex-col gap-3">
      {showIntro && (
        <SettingsIntro>
          {localizeUi("ui.panels.themessettings.createOrImportCustomCssThemesThemesSyncAcross")}
        </SettingsIntro>
      )}

      <SettingsSection
        title={localizeUi("ui.panels.themessettings.cssThemes")}
        description={localizeUi("settings.sections.themeLibrary.componentDescription")}
        icon={<Palette size="0.875rem" />}
        {...getSettingsSectionAnchorProps("theme-library")}
      >
        <div className="flex flex-col gap-3">
          {/* Action buttons */}
          <div className="flex gap-2">
            <button type="button" onClick={openNewTheme} className={cn(SETTINGS_BUTTON_CLASS, "flex-1")}>
              <Plus size="0.75rem" />
              {localizeUi("ui.panels.themessettings.createTheme")}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerFilePicker({
                  accept: ".css,.json",
                  onSelect: (files) => {
                    const file = files[0];
                    if (file) void handleImportThemeFile(file);
                  },
                });
              }}
              className={cn(SETTINGS_BUTTON_CLASS, "flex-1")}
            >
              <Download size="0.75rem" />
              {localizeUi("ui.panels.themessettings.importFile")}
            </button>
          </div>

          <ToggleSetting
            anchorId={getSettingsControlAnchorId("allow-theme-html")}
            label={localizeUi("theming.html.allow", { defaultValue: "Allow themes with HTML (I accept the risk)" })}
            checked={allowThemeHtml}
            onChange={setAllowThemeHtml}
            help={localizeUi("theming.html.allowHelp", {
              defaultValue:
                "Some themes add HTML to every message (a message template). Marinara removes scripts, links, images, forms and inline styles, but HTML written by someone else can still mislead you. Off: themes with HTML can't be installed, and installed ones show without their HTML.",
            })}
          />

          {importQueue[0] ? (
            <ThemeImportPreview
              key={`${importQueue.length}-${importQueue[0].name}`}
              pkg={importQueue[0]}
              metaProblems={importQueue[0].metaProblems}
              installed={syncedThemes}
              remaining={importQueue.length - 1}
              busy={importBusy}
              onInstall={(choice) => void handleInstallTheme(choice)}
              onSkip={() => setImportQueue((queue) => queue.slice(1))}
            />
          ) : null}

          {/* Active theme: None option */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium">{localizeUi("ui.panels.themessettings.installedThemes")}</span>
            <button
              onClick={() =>
                activateTheme(null).catch((err: unknown) => {
                  console.error("[ThemesSettings] Failed to reset active theme:", err);
                  toast.error(localizeUi("ui.panels.themessettings.failedToResetTheActiveTheme"));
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

            {/* Custom theme list: the person's own themes, then the starter themes (round 6) */}
            {ownThemes.map((t) => renderThemeRow(t))}
            {starterThemes.length ? (
              <span className="mt-2 flex flex-col gap-0.5" data-starter-themes-heading="">
                <span className="text-xs font-medium">
                  {localizeUi("theming.starter.heading", { defaultValue: "Starter themes" })}
                </span>
                <span className="mari-chrome-text-muted text-[0.6875rem]">
                  {localizeUi("theming.starter.help", {
                    defaultValue:
                      "Downloaded from the theme gallery. Read-only: Clone + Edit makes your own copy to change.",
                  })}
                </span>
              </span>
            ) : null}
            {starterThemes.map((t) => renderThemeRow(t))}
            <ThemeGallery starterThemes={starterThemes} />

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

          {/* Info box */}
          <div
            data-settings-tip=""
            className="flex flex-col gap-1.5 rounded-lg bg-[var(--secondary)]/50 p-2.5 text-[0.625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]"
          >
            <p>
              <strong>{localizeUi("ui.panels.themessettings.tip")}</strong>{" "}
              {localizeUi("theming.tip.body", {
                defaultValue:
                  "New theme starts from a template built on the stable theme tokens, such as {{a}}, {{b}} and {{c}}. They keep their names between updates, so your theme keeps working. Themes sync to every device on this server.",
                a: "--primary",
                b: "--mari-font-ui",
                c: "--mari-app-backdrop",
              })}
            </p>
            <button
              type="button"
              onClick={openThemeGuide}
              data-settings-tip-link=""
              className="inline-flex items-start gap-1.5 self-start text-left font-medium text-[var(--primary)] underline-offset-2 hover:underline"
            >
              <BookOpen size="0.6875rem" className="mt-[0.2em] shrink-0" />
              <span>
                {localizeUi("theming.guide.link", {
                  defaultValue: "Theme author guide: every token, part hook and safety rule",
                })}
              </span>
            </button>
          </div>
        </div>
      </SettingsSection>
    </div>
  );
}

/** Author, version, schemes, thumbnail, bundled settings, fonts and backgrounds: what a theme file carries. */
function ThemePackageDetails({
  meta,
  onChange,
  onPickThumbnail,
  onAddFont,
  onAddImages,
  onInsertImage,
  onAddBackground,
}: {
  meta: ThemeMeta;
  onChange: (update: (meta: ThemeMeta) => ThemeMeta) => void;
  onPickThumbnail: () => void;
  onAddFont: () => void;
  onAddImages: () => void;
  onInsertImage: (name: string) => void;
  onAddBackground: () => void;
}) {
  const { t } = useUiTranslation();
  const field =
    "min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)] outline-none focus:border-[var(--primary)]/50";
  const set = (patch: Partial<ThemeMeta>) => onChange((current) => ({ ...current, ...patch }));
  const settingsCount = Object.keys(meta.settings ?? {}).length;
  return (
    <details className="rounded-lg bg-[var(--secondary)]/50 ring-1 ring-[var(--border)]" data-theme-package-details>
      <summary className="cursor-pointer px-3 py-2 text-[0.6875rem] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
        {t("theming.editor.packageDetails", "Pictures and sharing details (author, version, thumbnail, fonts)")}
      </summary>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 border-t border-[var(--border)] px-3 py-2.5 text-[0.6875rem]">
        <span>{t("theming.editor.author", "Author")}</span>
        <input
          className={field}
          aria-label={t("theming.editor.author", "Author")}
          value={meta.author ?? ""}
          onChange={(e) => set({ author: e.target.value || undefined })}
        />
        <span>{t("theming.editor.version", "Version")}</span>
        <input
          className={field}
          aria-label={t("theming.editor.version", "Version")}
          value={meta.version ?? ""}
          placeholder="1.0"
          onChange={(e) => set({ version: e.target.value || undefined })}
        />
        <span>{t("theming.editor.madeFor", "Made for")}</span>
        <Select
          className={cn(field, "w-full")}
          label={t("theming.editor.madeFor", "Made for")}
          value={meta.colorScheme ?? ""}
          onChange={(value) => set({ colorScheme: (value || undefined) as ThemeMeta["colorScheme"] })}
          options={[
            { value: "", label: t("theming.editor.madeForUnset", "Not set") },
            { value: "dark", label: t("theming.editor.madeForDark", "Dark") },
            { value: "light", label: t("theming.editor.madeForLight", "Light") },
            { value: "both", label: t("theming.editor.madeForBoth", "Dark and Light") },
          ]}
        />
        <span className="self-start pt-1">{t("theming.editor.description", "Description")}</span>
        <textarea
          className={cn(field, "min-h-12 resize-y")}
          aria-label={t("theming.editor.description", "Description")}
          value={meta.description ?? ""}
          onChange={(e) => set({ description: e.target.value || undefined })}
        />
        <span>{t("theming.editor.thumbnail", "Thumbnail")}</span>
        <div className="flex items-center gap-2">
          {meta.thumbnail ? (
            <img src={meta.thumbnail} alt="" className="h-8 w-12 rounded object-cover ring-1 ring-[var(--border)]" />
          ) : null}
          <button type="button" className={SETTINGS_BUTTON_CLASS} onClick={onPickThumbnail}>
            {meta.thumbnail ? t("theming.editor.change", "Change") : t("theming.editor.choose", "Choose image")}
          </button>
          {meta.thumbnail ? (
            <button type="button" className={SETTINGS_BUTTON_CLASS} onClick={() => set({ thumbnail: undefined })}>
              {t("theming.editor.remove", "Remove")}
            </button>
          ) : null}
        </div>
        <span>{t("theming.editor.settings", "Settings")}</span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="basis-full text-[var(--muted-foreground)]">
            {settingsCount
              ? t("theming.editor.settingsCount", "{{count}} Appearance settings included", { count: settingsCount })
              : t("theming.editor.settingsNone", "None")}
          </span>
          <button
            type="button"
            className={SETTINGS_BUTTON_CLASS}
            onClick={() => set({ settings: currentThemeSettings() })}
          >
            {t("theming.editor.useMySettings", "Use my current Appearance")}
          </button>
          {settingsCount ? (
            <button type="button" className={SETTINGS_BUTTON_CLASS} onClick={() => set({ settings: undefined })}>
              {t("theming.editor.remove", "Remove")}
            </button>
          ) : null}
        </div>
        <span className="self-start pt-1">{t("theming.editor.fonts", "Fonts")}</span>
        <div className="flex flex-col gap-1">
          {(meta.fonts ?? []).map((font, index) => (
            <div key={`${font.family}-${index}`} className="flex items-center gap-2">
              <input
                className={cn(field, "flex-1")}
                value={font.family}
                aria-label={t("theming.editor.fontFamily", "Font family name")}
                onChange={(e) =>
                  set({
                    fonts: (meta.fonts ?? []).map((item, i) =>
                      i === index ? { ...item, family: e.target.value } : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                className={SETTINGS_BUTTON_CLASS}
                onClick={() => set({ fonts: (meta.fonts ?? []).filter((_, i) => i !== index) })}
              >
                {t("theming.editor.remove", "Remove")}
              </button>
            </div>
          ))}
          <button type="button" className={cn(SETTINGS_BUTTON_CLASS, "self-start")} onClick={onAddFont}>
            <Plus size="0.75rem" />
            {t("theming.editor.addFont", "Add font file")}
          </button>
        </div>
        <span className="self-start pt-1">{t("theming.editor.images", "Pictures")}</span>
        <div className="flex flex-col gap-1" data-theme-editor-images>
          <span className="text-[var(--muted-foreground)]">
            {t(
              "theming.editor.imagesHelp",
              'Use one in the CSS as url("theme:name"). Click a name to put it at the cursor. They count in the 6 MiB package, not the CSS limit.',
            )}
          </span>
          {(meta.images ?? []).map((image, index) => (
            <div key={`${image.name}-${index}`} className="flex items-center gap-2">
              <img src={image.src} alt="" className="h-6 w-10 rounded object-cover ring-1 ring-[var(--border)]" />
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left font-mono text-[var(--foreground)] hover:underline"
                title={t("theming.editor.insertImage", 'Put url("theme:{{name}}") at the cursor', { name: image.name })}
                onClick={() => onInsertImage(image.name)}
              >
                {image.name}
              </button>
              <span className="tabular-nums text-[var(--muted-foreground)]">
                {formatKiB(dataUrlByteSize(image.src))}
              </span>
              <button
                type="button"
                className={SETTINGS_BUTTON_CLASS}
                onClick={() => set({ images: (meta.images ?? []).filter((_, i) => i !== index) })}
              >
                {t("theming.editor.remove", "Remove")}
              </button>
            </div>
          ))}
          <button type="button" className={cn(SETTINGS_BUTTON_CLASS, "self-start")} onClick={onAddImages}>
            <Plus size="0.75rem" />
            {t("theming.editor.addImages", "Add pictures")}
          </button>
        </div>
        <span className="self-start pt-1">{t("theming.editor.backgrounds", "Backgrounds")}</span>
        <div className="flex flex-col gap-1">
          {(meta.backgrounds ?? []).map((background, index) => (
            <div key={`${background.name}-${index}`} className="flex items-center gap-2">
              <img src={background.src} alt="" className="h-6 w-10 rounded object-cover ring-1 ring-[var(--border)]" />
              <span className="min-w-0 flex-1 truncate">{background.name}</span>
              <button
                type="button"
                className={SETTINGS_BUTTON_CLASS}
                onClick={() => set({ backgrounds: (meta.backgrounds ?? []).filter((_, i) => i !== index) })}
              >
                {t("theming.editor.remove", "Remove")}
              </button>
            </div>
          ))}
          <button type="button" className={cn(SETTINGS_BUTTON_CLASS, "self-start")} onClick={onAddBackground}>
            <Plus size="0.75rem" />
            {t("theming.editor.addBackground", "Add background")}
          </button>
        </div>
      </div>
    </details>
  );
}

/** The editor's quick reference: [token or hook, i18n key, English]. The guide has the rest. */
const THEME_REFERENCE: Array<[string, string, string]> = [
  ["--background / --foreground", "theming.ref.base", "Page background and text"],
  ["--primary", "theming.ref.primary", "Accent: buttons, links, focus"],
  ["--card / --sidebar / --border", "theming.ref.surfaces", "Panels, sidebars and lines"],
  ["--mari-font-ui / -heading / -chat", "theming.ref.fonts", "App, title and message fonts"],
  ["--mari-selected-tint", "theming.ref.selected", "Selected rows, tabs and pills"],
  ["--mari-app-backdrop", "theming.ref.backdrop", "Art behind the whole app, chats included"],
  ["--mari-page-veil", "theming.ref.veil", "Tint over Settings, Library and editors"],
  ["--mari-top-bar-bg", "theming.ref.topBar", "Top bar background (tabs and icons stay on top)"],
  ["--mari-home-widget-*", "theming.ref.homeWidgets", "Home widget borders, fonts, sizes and colors"],
  ["--mari-text-outline / --mari-dialogue-color", "theming.ref.chatText", "Message outline and dialogue color"],
  ["--mari-composer-placeholder", "theming.ref.placeholder", "Message box placeholder, as a quoted string"],
  [
    '[data-mari-part="message"]',
    "theming.ref.message",
    "One message row (full width): avatar, header, bubble, actions inside",
  ],
  [
    '[data-mari-part="bubble"]',
    "theming.ref.bubble",
    "The message bubble itself (roleplay and conversation): paint this, not the whole message row",
  ],
  ["data-character / data-message-index", "theming.ref.messageData", "Who wrote it and its number (also --mari-msg-*)"],
  [':root[data-chat-tags~="tag"]', "theming.ref.tags", "Style chats by their tags"],
];

const CSS_TEMPLATE = `/* ═══════════════════════════════════════
   My Custom Theme  ·  theme tokens v1
   Remove the comment marks around a line and set your own value.
   Every token is listed in the Theme Author Guide (book icon above).
   ═══════════════════════════════════════ */

:root {
  --mari-tokens-version: 1;

  /* ── Fonts ── */
  /* --mari-font-ui: "Inter", system-ui, sans-serif; */
  /* --mari-font-heading: Georgia, serif; */
  /* --mari-font-chat: Georgia, serif; */

  /* ── Accent and selection ── */
  /* --primary: #a78bfa; */
  /* --primary-foreground: #ffffff; */
  /* --mari-selected-tint: var(--primary); */
  /* --ring: var(--primary); */

  /* ── Chat modes ── */
  /* --mari-mode-conversation: #60a5fa; */
  /* --mari-mode-roleplay: #f472b6; */
  /* --mari-mode-game: #34d399; */

  /* ── Status and gauges (the colour-blind-safe setting still wins) ── */
  /* --mari-status-online: #22c55e; */
  /* --mari-gauge-ok: #22c55e; */
  /* --mari-gauge-warn: #eab308; */
  /* --mari-gauge-danger: #ef4444; */

  /* ── Art behind the whole app (make --card and --sidebar translucent to see it) ── */
  /* --mari-app-backdrop: url("data:image/webp;base64,…"); */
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

/* Page colours go here, one block per scheme: one set in :root above lands in Dark and Light alike.
   A theme for one scheme only: set Made for under Pictures and sharing details, and it stays off in the other.
   Colours are full CSS colours, never a bare "270 25% 8%". */
[data-theme="dark"] {
  /* --background: #0a0a0f; */
  /* --foreground: #e4e4e7; */
  /* --card: #111118; */
  /* --popover: #111118; */
  /* --secondary: #1a1a24; */
  /* --muted-foreground: #a1a1aa; */
  /* --border: #27272a; */
  /* --sidebar: #0c0c12; */
  /* --ov-line: color-mix(in srgb, var(--foreground) 10%, transparent); */
}

[data-theme="light"] {
  /* --background: #fafaf9; */
  /* --foreground: #1c1917; */
  /* --card: #ffffff; */
  /* --border: #e7e5e4; */
}

/* Part hooks, for example:
   [data-mari-part="message"][data-message-role="assistant"] [data-mari-part="bubble"] { border-radius: 1rem; }
   [data-mari-part="composer"] { border: 1px solid var(--primary); }
   :root[data-chat-tags~="horror"] { --primary: #b91c1c; }

   Add your own CSS below: */
`;

function triggerFilePicker(options: {
  accept?: string;
  multiple?: boolean;
  webkitdirectory?: boolean;
  onSelect: (files: FileList) => void;
}) {
  // Clean up any previously created/leaked inputs before spawning a new one.
  const existing = document.querySelectorAll(".marinara-programmatic-picker");
  existing.forEach((el) => el.parentNode?.removeChild(el));

  const el = document.createElement("input");
  el.type = "file";
  el.className = "marinara-programmatic-picker";
  el.style.position = "fixed";
  el.style.top = "10px";
  el.style.left = "10px";
  el.style.zIndex = "99999";
  el.style.opacity = "0";
  if (options.accept) el.accept = options.accept;
  if (options.multiple) el.multiple = true;
  if (options.webkitdirectory) {
    el.setAttribute("webkitdirectory", "");
  }

  el.addEventListener("change", (e) => {
    const files = (e.target as HTMLInputElement).files;
    if (files && files.length > 0) {
      try {
        options.onSelect(files);
      } catch (err) {
        console.error("[triggerFilePicker] Error in onSelect callback:", err);
      }
    }
    if (el.parentNode === document.body) {
      document.body.removeChild(el);
    }
  });

  document.body.appendChild(el);
  el.click();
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
  /** What the file holds, by kind and item, for "Choose what to import". */
  contents?: ProfileImportContents;
  /** With "Keep my current versions": what the whole file holds, before what is already here is left out. */
  fileContents?: Array<Omit<ProfileImportContents["kinds"][number], "items">>;
  error?: string;
  message?: string;
};

/** "12 characters, 3 chats, 40 files": what a file holds, for the "nothing to add" note. */
function summarizeProfileFileContents(
  kinds: NonNullable<ProfileImportPreviewResult["fileContents"]>,
  localizeUi: (key: string, values?: Record<string, unknown>) => string,
) {
  return kinds
    .map((kind) => {
      const name = localizeUi(`ui.panels.importsettings.profileChoose.kinds.${kind.key}`);
      const amounts = [
        kind.count > 0 ? String(kind.count) : null,
        kind.files > 0 ? localizeUi("ui.panels.importsettings.profileChoose.files", { count: kind.files }) : null,
      ].filter(Boolean);
      return amounts.length > 0 ? `${name} (${amounts.join(", ")})` : name;
    })
    .join(", ");
}

/** A scanned profile waiting on "Choose what to import". */
type ProfileImportReview = {
  file: File;
  isZip: boolean;
  profileText: string;
  keepQuery: string;
  previewToken?: string;
  preview: ProfileImportPreviewResult;
  contents: ProfileImportContents;
  choice: ProfileImportChoice;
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

function ProfileImportControl({
  leadingActions,
  children,
}: {
  /** Backup buttons that share the Import button's row (one wrapping row on desktop, stacked on touch), so the actions line up. */
  leadingActions?: React.ReactNode;
  /** Shown under the action row (the list of saved backups). */
  children?: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const profileImportWarningCopy = getProfileImportWarningCopy(localizeUi);
  const qc = useQueryClient();
  const [profileImportProgress, setProfileImportProgress] = useState<ProfileImportProgressState | null>(null);
  const [profileUndoRunning, setProfileUndoRunning] = useState(false);
  const [profileKeepExisting, setProfileKeepExisting] = useState(false);
  const [profileReview, setProfileReview] = useState<ProfileImportReview | null>(null);
  const profileReviewRef = useRef<HTMLDivElement>(null);
  const setProfileReviewChoice = useCallback(
    (update: ProfileImportChoiceUpdate) =>
      setProfileReview((current) =>
        current ? { ...current, choice: typeof update === "function" ? update(current.choice) : update } : current,
      ),
    [],
  );
  useEffect(() => {
    if (profileReview) profileReviewRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
  }, [Boolean(profileReview)]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const profileImportInputRef = useRef<HTMLInputElement>(null);
  const profileImportTags = useImportTagChoice();
  const handleProfileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Read once, so the preview and the import use the same mode.
    const keepQuery = profileKeepExisting ? "keepExisting=true" : "";
    let previewToken: string | undefined;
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
      const contents: ProfileImportContents = preview.contents ?? { kinds: [] };
      // The page below lists what the file holds; nothing is written until "Import selected".
      setProfileReview({
        file,
        isZip,
        profileText,
        keepQuery,
        previewToken,
        preview: { ...preview, warnings: normalizeProfileImportWarnings(preview.warnings) },
        contents,
        choice: buildInitialProfileImportChoice(contents),
      });
      previewToken = undefined;
      setProfileImportProgress(null);
    } catch (err) {
      await releaseProfilePreview();
      const reason =
        err instanceof SyntaxError
          ? localizeUi("ui.panels.importsettings.profileImportNotValidFile")
          : err instanceof Error
            ? err.message
            : localizeUi("ui.panels.importsettings.networkOrServerError");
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
    }
    e.target.value = "";
  };

  const cancelProfileReview = async () => {
    const review = profileReview;
    setProfileReview(null);
    if (!review?.previewToken) return;
    await api
      .raw(`/backup/import-profile-preview/${encodeURIComponent(review.previewToken)}`, { method: "DELETE" })
      .catch(() => {});
  };

  /** Imports what was ticked on "Choose what to import". The server checks the choice again. */
  const runReviewedProfileImport = async () => {
    const review = profileReview;
    if (!review) return;
    const selection = buildProfileImportSelection(review.contents, review.choice);
    if (selection.kinds.length === 0) {
      toast.error(localizeUi("ui.panels.importsettings.profileChoose.nothingChosen"));
      return;
    }
    setProfileReview(null);
    const startedAt = Date.now();
    const totalItems = Math.max(1, countProfileImportChoice(review.contents, review.choice).selected);
    setProfileImportProgress({
      status: "starting",
      label: review.previewToken
        ? localizeUi("ui.panels.importsettings.startingProfileImport")
        : review.isZip
          ? localizeUi("ui.panels.importsettings.uploadingProfileArchive")
          : localizeUi("ui.panels.importsettings.startingProfileImport"),
      completedItems: 0,
      totalItems,
      startedAt,
      elapsedSeconds: 0,
    });
    let sent = false;
    let undoOfferBefore: ProfileImportUndoOffer | null = null;
    try {
      const body: BodyInit = review.previewToken
        ? JSON.stringify({ selection })
        : review.isZip
          ? (() => {
              const form = new FormData();
              form.append("file", review.file, review.file.name);
              return form;
            })()
          : review.profileText;
      // An import that only adds items saves no safety copy, so there is nothing to tell it by later.
      if (review.preview.undoable !== false) undoOfferBefore = await askProfileImportUndoOffer(qc);
      sent = true;
      const res = await api.raw(`/backup/import-profile${review.keepQuery ? `?${review.keepQuery}` : ""}`, {
        method: "POST",
        headers: {
          Accept: "text/event-stream",
          // "Tag imported" / "Tag source": restored characters, personas, lorebooks, presets and chats get
          // the tags "Imported" and "Backup" unless unchecked.
          "X-Import-Tags": JSON.stringify(profileImportTags.choice),
          ...(review.previewToken
            ? { "X-Profile-Preview-Token": review.previewToken, "Content-Type": "application/json" }
            : {}),
        },
        body,
      });
      if (!res.ok) throw await profileImportRefusal(res);
      await followProfileImportStream(res, startedAt, false);
    } catch (err) {
      if (review.previewToken) {
        await api
          .raw(`/backup/import-profile-preview/${encodeURIComponent(review.previewToken)}`, { method: "DELETE" })
          .catch(() => {});
      }
      const lost = sent ? await askAboutLostProfileImport(err, undoOfferBefore, false) : null;
      if (lost === "finished") return showProfileImportFinished(startedAt, false);
      const reason = withLostProfileImportAdvice(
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
    <div id={getSettingsSectionAnchorId("profile-marinara")} className="scroll-mt-3">
      <div className="flex flex-col gap-2.5">
        <div className="mari-settings-action-row flex flex-col gap-2">
          {leadingActions}
          {/* While a scanned file is reviewed, its "Choose what to import" list below stands in for this button. */}
          {!profileReview && (
            <button
              type="button"
              onClick={() => profileImportInputRef.current?.click()}
              disabled={profileImportBusy}
              className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
            >
              {profileImportBusy && !profileUndoRunning ? <Spinner size="sm" /> : <Download size="0.8125rem" />}
              {profileImportBusy && !profileUndoRunning
                ? profileImportProgress?.status === "reading" || profileImportProgress?.status === "preview"
                  ? localizeUi("ui.panels.importsettings.scanningProfile")
                  : localizeUi("ui.panels.importsettings.importingProfile")
                : localizeUi("ui.panels.importsettings.importProfileJsonZip")}
            </button>
          )}
        </div>
        {children}
        <ToggleSetting
          label={localizeUi("ui.panels.importsettings.keepCurrentVersions")}
          checked={profileKeepExisting}
          onChange={setProfileKeepExisting}
          help={localizeUi("ui.panels.importsettings.keepCurrentVersionsHelp")}
          disabled={profileImportBusy || Boolean(profileReview)}
        />
        {profileReview && (
          <div ref={profileReviewRef} className="ov-pimp__review scroll-mt-3">
            {profileReview.contents.kinds.length > 0 ? (
              <ProfileImportChoices
                contents={profileReview.contents}
                choice={profileReview.choice}
                onChange={setProfileReviewChoice}
                fileName={profileReview.file.name}
              />
            ) : (
              <div className="ov-pimp__note">
                {(() => {
                  const fileKinds = profileReview.preview.fileContents;
                  if (!fileKinds) return localizeUi("ui.panels.importsettings.profileChoose.nothingNew");
                  if (fileKinds.length === 0) {
                    return localizeUi("ui.panels.importsettings.profileChoose.fileEmpty", {
                      file: profileReview.file.name,
                    });
                  }
                  return localizeUi("ui.panels.importsettings.profileChoose.nothingNewHolds", {
                    file: profileReview.file.name,
                    contents: summarizeProfileFileContents(fileKinds, localizeUi),
                  });
                })()}
              </div>
            )}
            {profileReview.preview.warnings?.length ? (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[0.6875rem] text-amber-700 dark:text-amber-200">
                <div className="font-medium">
                  {formatProfileImportWarningSummary(profileReview.preview.warnings, profileImportWarningCopy)}
                </div>
                {formatProfileImportWarningDetails(profileReview.preview.warnings, profileImportWarningCopy) && (
                  <div className="mt-0.5 break-words text-amber-700/80 dark:text-amber-100/80">
                    {formatProfileImportWarningDetails(profileReview.preview.warnings, profileImportWarningCopy)}
                  </div>
                )}
              </div>
            ) : null}
            {profileReview.contents.kinds.length > 0 && (
              <div className="ov-pimp__note">
                {profileReview.preview.keepsExisting
                  ? localizeUi("ui.panels.importsettings.profileChoose.keepNote")
                  : profileReview.preview.undoable === false
                    ? localizeUi("ui.panels.importsettings.profileChoose.addOnlyNote")
                    : localizeUi("ui.panels.importsettings.profileChoose.replaceNote")}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => void cancelProfileReview()} className={SETTINGS_BUTTON_CLASS}>
                {localizeUi("ui.panels.importsettings.cancel")}
              </button>
              {profileReview.contents.kinds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void runReviewedProfileImport()}
                  disabled={
                    buildProfileImportSelection(profileReview.contents, profileReview.choice).kinds.length === 0
                  }
                  className={SETTINGS_PRIMARY_BUTTON_CLASS}
                >
                  <Download size="0.8125rem" />
                  {localizeUi("ui.panels.importsettings.profileChoose.importSelected")}
                </button>
              )}
            </div>
          </div>
        )}
        <input
          ref={profileImportInputRef}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          onChange={handleProfileImport}
          disabled={profileImportBusy}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
        />
        <ImportTagChecks value={profileImportTags.choice} onChange={profileImportTags.setChoice} sources={["Backup"]} />
        {safetyCopySavedAt && (
          <div className="flex flex-col gap-1">
            {lastImportUnfinished && (
              <div className="flex items-start gap-2 rounded-lg bg-[var(--warning)]/10 px-2.5 py-2 text-xs text-[var(--warning)] ring-1 ring-[var(--warning)]/30">
                <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{localizeUi("ui.panels.importsettings.lastImportUnfinished")}</span>
              </div>
            )}
            {undoSavedAt && (
              <button
                type="button"
                onClick={() => void handleUndoProfileImport()}
                disabled={profileImportBusy || Boolean(profileReview)}
                className={cn(SETTINGS_BUTTON_CLASS, "w-full")}
              >
                {profileUndoRunning ? <Spinner size="sm" /> : <RotateCcw size="0.8125rem" />}
                {profileUndoRunning
                  ? localizeUi("ui.panels.importsettings.undoingLastImport")
                  : localizeUi("ui.panels.importsettings.undoLastImport")}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDeleteSafetyCopy()}
              disabled={profileImportBusy || Boolean(profileReview)}
              className={cn(SETTINGS_BUTTON_CLASS, "mari-chrome-control--danger w-full")}
            >
              <Trash2 size="0.8125rem" />
              {localizeUi("ui.panels.importsettings.deleteSafetyCopy")}
            </button>
            <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.importsettings.undoLastImportSavedAt", {
                savedAt: new Date(safetyCopySavedAt).toLocaleString(),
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
              profileImportProgress.status === "error"
                ? "border-[var(--destructive)]/40 bg-[var(--destructive)]/10 text-[var(--destructive)]"
                : profileImportProgress.status === "success" && profileImportProgress.warnings?.length
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200"
                  : profileImportProgress.status === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                    : "border-emerald-500/30 bg-emerald-500/10 text-[var(--foreground)]",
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
                  <Spinner size="sm" className="shrink-0 text-emerald-500" />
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
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      profileImportProgress.status === "success" && profileImportProgress.warnings?.length
                        ? "bg-amber-500"
                        : profileImportProgress.status === "success"
                          ? "bg-emerald-500"
                          : "bg-emerald-400",
                    )}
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
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[0.6875rem] text-amber-700 dark:text-amber-200">
                    <div className="font-medium">
                      {formatProfileImportWarningSummary(profileImportProgress.warnings, profileImportWarningCopy)}
                    </div>
                    {formatProfileImportWarningDetails(profileImportProgress.warnings, profileImportWarningCopy) && (
                      <div className="mt-0.5 break-words text-amber-700/80 dark:text-amber-100/80">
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
    </div>
  );
}

function ImportSettings() {
  const { t: localizeUi } = useUiTranslation();
  const openModal = useUIStore((s) => s.openModal);
  const importTags = useImportTagChoice();
  const qc = useQueryClient();
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);

  return (
    <div className="flex flex-col gap-3">
      <SettingsIntro>
        {localizeUi("ui.panels.importsettings.importDataFromMarinaraExportsSillytavernOrAssetFolders")}
      </SettingsIntro>

      <SettingsSection
        title={localizeUi("settings.sections.sillyTavernImport.title")}
        description={localizeUi("settings.sections.sillyTavernImport.componentDescription")}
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

          <ImportTagChecks value={importTags.choice} onChange={importTags.setChoice} sources={["ST"]} />
          {/* Character, preset and lorebook open the same windows as Library › Import, with the same
              choices, report and list refresh. The chat file imports here and opens. */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className={SETTINGS_BUTTON_CLASS}
              onClick={() => openModal("import-character", { importTags: importTags.choice })}
            >
              {localizeUi("settings.transfer.importCharacter")}
            </button>
            <ImportButton
              label={localizeUi("settings.transfer.importChat")}
              accept=".jsonl"
              endpoint="/import/st-chat"
              importTags={importTags.choice}
              onImported={(data: { chatId?: string; messagesImported?: number; importNotes?: STChatImportNote[] }) => {
                // The same report as the chat list's import: what came along (Author's Note, persona, hidden
                // messages) and what didn't.
                showChatImportReport(data);
                qc.invalidateQueries({ queryKey: chatKeys.list() });
                if (data.chatId) setActiveChatId(data.chatId);
              }}
            />
            <button
              type="button"
              className={SETTINGS_BUTTON_CLASS}
              onClick={() => openModal("import-preset", { importTags: importTags.choice })}
            >
              {localizeUi("settings.transfer.importPreset")}
            </button>
            <button
              type="button"
              className={SETTINGS_BUTTON_CLASS}
              onClick={() => openModal("import-lorebook", { importTags: importTags.choice })}
            >
              {localizeUi("settings.transfer.importLorebook")}
            </button>
          </div>
        </div>
      </SettingsSection>

      <GameAssetsSettings />
    </div>
  );
}

/** A file picker that posts one SillyTavern chat file (multipart) and hands the reply to `onImported`. */
function ImportButton({
  label,
  accept,
  endpoint,
  onImported,
  importTags = DEFAULT_IMPORT_TAGS,
}: {
  label: string;
  accept: string;
  endpoint: string;
  onImported?: (data: any) => void;
  importTags?: ImportTagChoice;
}) {
  const { t: localizeUi } = useUiTranslation();
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const formData = new FormData();
      appendImportTags(formData, importTags);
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

/**
 * Message info and Message buttons. In the classic layout they sit in Advanced; the new layout shows them in
 * Settings > Chatting on their own, so that tab no longer mounts the whole Advanced group (backups, multiplayer,
 * access...) and its requests just to show two switch lists.
 */
function MessageDisplaySettings() {
  const { t: localizeUi } = useUiTranslation();
  // Message buttons only exist in the new layout (Settings > Chatting there).
  const overhaulEnabled = useOverhaulStore((s) => s.enabled);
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
  const showChatModelPickNotice = useUIStore((s) => s.showChatModelPickNotice);
  const setShowChatModelPickNotice = useUIStore((s) => s.setShowChatModelPickNotice);
  const setShowHistoryTrimNotice = useUIStore((s) => s.setShowHistoryTrimNotice);
  return (
    <>
      <SettingsSection
        title={localizeUi("ui.panels.advancedsettings.messageInfo")}
        description={localizeUi("ui.panels.advancedsettings.whatEachMessageShowsTimeModelTokensAndNumbers")}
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
            anchorId={getSettingsControlAnchorId("show-model-name")}
            label={localizeUi("settings.controls.showModelName.label")}
            checked={showModelName}
            onChange={setShowModelName}
            help={localizeUi("settings.controls.showModelName.help")}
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
            anchorId={getSettingsControlAnchorId("show-model-switch-notice")}
            label={localizeUi("connections.defaults.pickNotice")}
            checked={showChatModelPickNotice}
            onChange={setShowChatModelPickNotice}
            help={localizeUi("connections.defaults.pickNoticeHelp")}
          />
        </div>
      </SettingsSection>

      {overhaulEnabled ? (
        <SettingsSection
          title={localizeUi("ui.overhaul.messagebuttons.title")}
          description={localizeUi("ui.overhaul.messagebuttons.description")}
          icon={<MousePointerClick size="0.875rem" />}
          {...getSettingsSectionAnchorProps("message-buttons")}
        >
          <MessageButtonsSettings />
        </SettingsSection>
      ) : null}
    </>
  );
}

function AdvancedSettings({ withMessageSections = true }: { withMessageSections?: boolean }) {
  const localize = useLocalizedUiText();
  const overhaulLook = useOverhaulLook();
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const activeChatId = useChatStore((state) => state.activeChatId);
  const { data: activeChat, isLoading: isActiveChatLoading } = useChat(activeChatId);
  const { data: rawConnections, isLoading: isConnectionsLoading } = useConnections();
  const loadRemoteMessageImages = useUIStore((s) => s.loadRemoteMessageImages);
  const setLoadRemoteMessageImages = useUIStore((s) => s.setLoadRemoteMessageImages);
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
  // The inline delete confirm: it opens with focus on Cancel, and Esc or Cancel puts focus back on the button that
  // opened it (QC panel 8, p7-16: Esc did nothing and Cancel sent focus to the page title).
  const confirmOpenerRef = useRef<HTMLElement | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement | null>(null);
  const openDeleteConfirm = (action: "selected" | "all", opener: HTMLElement) => {
    confirmOpenerRef.current = opener;
    setConfirmAction(action);
  };
  const cancelDeleteConfirm = () => {
    const opener = confirmOpenerRef.current;
    confirmOpenerRef.current = null;
    setConfirmAction(null);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (confirmAction && confirmOpenerRef.current) confirmCancelRef.current?.focus({ preventScroll: true });
  }, [confirmAction]);
  const [backupBeforeExpunge, setBackupBeforeExpunge] = useState(true);
  const [backingUpBeforeExpunge, setBackingUpBeforeExpunge] = useState(false);
  const [exportProfileDialogOpen, setExportProfileDialogOpen] = useState(false);
  const [refreshingSpa, setRefreshingSpa] = useState(false);
  // Admin access is remembered by the server for this browser (a cookie), never kept in local storage.
  const [adminSecret, setAdminSecret] = useState("");
  const restartServer = useRestartServer();
  const canRestartServer = useCanRestartServer();
  const { data: extensionPolicy, isLoading: extensionPolicyLoading } = usePersonalExtensionPolicy();
  const setExternalExtensionsEnabled = useSetExternalExtensionsEnabled();
  const { data: agentImportPolicy, isLoading: agentImportPolicyLoading } = useAgentImportPolicy();
  const setAgentImportsEnabled = useSetAgentImportsEnabled();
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
      qc.invalidateQueries({ queryKey: ["backups"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : localizeUi("ui.panels.advancedsettings.failedToCreateBackup"));
    } finally {
      setCreatingBackup(false);
    }
  };

  const { data: backups } = useQuery<{ name: string; createdAt: string; path: string }[]>({
    queryKey: ["backups"],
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
    /** The data folder this server is using (DATA_DIR). */
    dataDir?: string;
  };
  const automaticBackupQuery = useQuery<AutomaticBackupSettings>({
    queryKey: ["backups", "automatic"],
    queryFn: () => api.get("/backup/automatic"),
    refetchInterval: (query) => (query.state.data?.enabled ? 30_000 : false),
  });
  const automaticBackupMutation = useMutation({
    mutationFn: (settings: Pick<AutomaticBackupSettings, "enabled" | "frequency" | "retentionCount">) =>
      api.put<AutomaticBackupSettings>("/backup/automatic", settings),
    onSuccess: (settings) => {
      qc.setQueryData(["backups", "automatic"], settings);
      toast.success(localizeUi("ui.panels.advancedsettings.automaticBackupSettingsSaved"));
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : localizeUi("ui.panels.advancedsettings.failedToSaveAutomaticBackupSettings"),
      );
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
  const settingsOpen = useUIStore((s) => s.rightPanelOpen && s.rightPanel === "settings");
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

  const deleteBackupMutation = useMutation({
    mutationFn: (name: string) => api.delete(`/backup/${name}`),
    onSuccess: () => {
      toast.success(localizeUi("ui.panels.advancedsettings.backupDeleted"));
      qc.invalidateQueries({ queryKey: ["backups"] });
    },
  });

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
      ? "Container installs cannot replace themselves from inside the browser. Pull the release image tag or latest image on the host, then restart the container."
      : applyUnavailableReason === "hard-disabled"
        ? "Applying updates from the browser is blocked for this server instance (UPDATES_APPLY_DISABLED). The dev and e2e launchers set this so a browser tab cannot rewrite a development checkout."
        : applyUnavailableReason === "dev-branch"
          ? "This checkout is on a development branch, so applying updates from the browser is blocked to protect work in progress. Update the checkout manually if you really intend to."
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
    step === "finishing"
      ? localizeUi("ui.panels.advancedsettings.expungeStepFinishing")
      : localizeUi(EXPUNGE_SCOPE_OPTIONS.find((scope) => scope.id === step)?.label ?? step);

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
      <ExportFormatDialog
        open={exportProfileDialogOpen}
        title={localizeUi("settings.transfer.exportProfile.title")}
        description={localizeUi("settings.transfer.exportProfile.description")}
        nativeDescription={localizeUi("ui.panels.advancedsettings.exportNativeDescription")}
        compatibleDescription={localizeUi("ui.panels.advancedsettings.exportCompatibleDescription")}
        onClose={() => setExportProfileDialogOpen(false)}
        onSelect={handleExportProfileChoice}
      />

      <SettingsIntro>
        {localizeUi("ui.panels.advancedsettings.serverMaintenanceMessageUtilitiesBackupsAndDataRemoval")}
      </SettingsIntro>
      {hasSetting("app-engine") && (
        <SettingsSection
          title={localizeUi("settings.sections.appEngine.title")}
          description={localizeUi("settings.sections.appEngine.description")}
          icon={<Smartphone size="0.875rem" />}
          {...getSettingsSectionAnchorProps("app-engine")}
        >
          <div className="flex flex-col gap-2">
            <p className={SETTINGS_HINT_CLASS}>
              {localizeUi(
                RUNS_ON_PHONE ? "settings.sections.appEngine.onPhone" : "settings.sections.appEngine.elsewhere",
              )}
            </p>
            {/* The app takes this link and shows its first screen (lib/phone-app.ts). */}
            <a href={APP_CHANGE_ENGINE_URL} className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}>
              {localizeUi(RUNS_ON_PHONE ? "settings.sections.appEngine.connect" : "settings.sections.appEngine.switch")}
            </a>
          </div>
        </SettingsSection>
      )}
      <SettingsSection
        title={localizeUi(RUNS_ON_PHONE ? "settings.sections.updates.phoneTitle" : "commandCenter.system.updates")}
        description={localizeUi(
          RUNS_ON_PHONE
            ? "settings.sections.updates.phoneDescription"
            : "settings.sections.updates.componentDescription",
        )}
        icon={<RefreshCw size="0.875rem" />}
        {...getSettingsSectionAnchorProps("updates")}
      >
        <div className="flex flex-col gap-2">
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
                    className="mari-chrome-field mari-chrome-field--compact w-full normal-case tracking-normal"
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
            <div className="flex items-start gap-1.5 rounded-lg bg-[var(--warning)]/10 px-2.5 py-2 text-[0.6875rem] text-[var(--warning)] ring-1 ring-[var(--warning)]/30">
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

          <div className="ov-help-row flex items-center gap-2">
            <SettingsPrimaryButton onClick={() => void handleForceRefreshSpa()} disabled={refreshingSpa}>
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

      {hasSetting("server") && (
        <SettingsSection
          title={localizeUi("ui.panels.extensionsettings.server")}
          description={localizeUi("ui.panels.advancedsettings.restartMarinaraSServer")}
          icon={<Power size="0.875rem" />}
          {...getSettingsSectionAnchorProps("server")}
        >
          <div className="flex flex-col gap-2.5">
            <SearchableSettingTarget controlId="restart-server" className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => void handleRestartServer()}
                disabled={restartServer.isPending || !canRestartServer}
                className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
              >
                {restartServer.isPending ? <Spinner size="sm" /> : <Power size="0.8125rem" />}
                {restartServer.isPending
                  ? localizeUi("settings.serverRestart.restarting")
                  : localizeUi("settings.serverRestart.action")}
              </button>
              <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi(
                  canRestartServer ? "settings.serverRestart.description" : "settings.serverRestart.unavailable",
                )}
              </p>
            </SearchableSettingTarget>
          </div>
        </SettingsSection>
      )}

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
          title={localizeUi("ui.panels.advancedsettings.timeoutsRetries")}
          description={localizeUi("ui.panels.advancedsettings.howLongToWaitForSlowBackendsAndWhether")}
          icon={<Gauge size="0.875rem" />}
          {...getSettingsSectionAnchorProps("request-timeouts")}
        >
          <RequestTimeoutSettings />
          {/* Weighted Shuffle had no switch anywhere, though the guides sent people to it (QC panel 8, V-03). */}
          <FeatureSwitchesSettings switches={["providerRetry", "weightedShuffle"]} />
        </SettingsSection>
      )}

      <SettingsSection
        title={localizeUi("ui.panels.advancedsettings.customRequestParameters")}
        description={localizeUi("settings.customGenerationParameters.sectionDescription")}
        help={localizeUi("settings.customGenerationParameters.help")}
        icon={<SlidersHorizontal size="0.875rem" />}
        {...getSettingsSectionAnchorProps("parameters")}
      >
        <SearchableSettingTarget controlId="custom-generation-parameters">
          <CustomGenerationParametersSettings />
        </SearchableSettingTarget>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("chat.settingsProfile.builder.slot.lore")}
        description={localizeUi("ui.panels.advancedsettings.optionalLorebookBehavioursOffByDefault")}
        icon={<BookOpen size="0.875rem" />}
        {...getSettingsSectionAnchorProps("features")}
      >
        <FeatureSwitchesSettings
          switches={["stableLorebookGroupPicks", "usageAndActivationStats", "newLorebookVectors"]}
        />
      </SettingsSection>

      <SettingsSection
        title={localizeUi("settings.sections.adminAccess.title")}
        description={localizeUi("ui.panels.advancedsettings.adminSecretWhatMayBeImportedAndImagesFrom")}
        // Staging's ? popover ends in a "Learn more" link; the ? tip here is plain text, so that part is left off.
        help={localizeUi("settings.sections.adminAccess.help")
          .replace(/<(\w+)>.*?<\/\1>/g, "")
          .trim()}
        icon={<ShieldCheck size="0.875rem" />}
        {...getSettingsSectionAnchorProps("admin-access")}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <input
              type="password"
              value={adminSecret}
              disabled={saveAdminSecret.isPending}
              onChange={(e) => {
                if (saveAdminSecret.isError) saveAdminSecret.reset();
                setAdminSecret(e.target.value);
              }}
              placeholder={localizeUi("ui.panels.advancedsettings.adminSecret")}
              className="min-w-0 flex-1 rounded-lg bg-[var(--background)] px-3 py-2 text-xs outline-none ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)]"
            />
            <button
              type="button"
              onClick={() => saveAdminSecret.mutate(adminSecret)}
              disabled={saveAdminSecret.isPending}
              className={cn(SETTINGS_PRIMARY_BUTTON_CLASS, "shrink-0 whitespace-nowrap")}
            >
              <Save size="0.8125rem" />
              {localizeUi("ui.noodle.noodlehome.save")}
            </button>
          </div>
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
          <div className="my-1 border-t border-[var(--border)]" />
          <ToggleSetting
            label={t("settings.agentImports.toggle.label")}
            checked={agentImportPolicy?.enabled ?? false}
            onChange={(enabled) => void handleAgentImportsToggle(enabled)}
            disabled={agentImportPolicyLoading || setAgentImportsEnabled.isPending}
            help={t("settings.agentImports.toggle.help")}
          />
          <div
            data-settings-toggle-warning
            className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-[var(--warning)]"
          >
            <ShieldAlert size="0.875rem" className="mt-0.5 shrink-0" />
            <p>{t("settings.agentImports.warning")}</p>
          </div>
          {/* Needs a line in the .env file, which a phone does not have: there the note says where they work. */}
          {RUNS_ON_PHONE ? (
            <>
              <div className="my-1 border-t border-[var(--border)]" />
              <ExternalExtensionsPhoneNote />
            </>
          ) : (
            <>
              <div className="my-1 border-t border-[var(--border)]" />
              <ToggleSetting
                label={t("settings.externalExtensions.toggle.label")}
                checked={extensionPolicy?.externalExtensionsEnabled ?? false}
                onChange={(enabled) => void handleExternalExtensionsToggle(enabled)}
                disabled={
                  extensionPolicyLoading ||
                  setExternalExtensionsEnabled.isPending ||
                  !extensionPolicy?.externalExtensionsEnvEnabled
                }
                help={
                  extensionPolicy?.externalExtensionsEnvEnabled
                    ? t("settings.externalExtensions.toggle.help")
                    : t("settings.externalExtensions.toggle.locked")
                }
              />
              <div
                data-settings-toggle-warning
                className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-[var(--warning)]"
              >
                <ShieldAlert size="0.875rem" className="mt-0.5 shrink-0" />
                <p>{t("settings.externalExtensions.warning")}</p>
              </div>
            </>
          )}
          <div className="my-1 border-t border-[var(--border)]" />
          <ToggleSetting
            anchorId={getSettingsControlAnchorId("load-remote-message-images")}
            label={localizeUi("settings.controls.loadRemoteMessageImages.label")}
            checked={loadRemoteMessageImages}
            onChange={setLoadRemoteMessageImages}
            help={localizeUi("settings.controls.loadRemoteMessageImages.help")}
          />
        </div>
      </SettingsSection>

      {hasSetting("multiplayer") && <MultiplayerSettings />}

      {hasSetting("access-status") && <AccessStatusSettings {...getSettingsSectionAnchorProps("access-status")} />}

      <SettingsSection
        title={localizeUi("ui.panels.advancedsettings.troubleshooting")}
        description={localizeUi("ui.panels.advancedsettings.debugModeTheConsoleAndDiagnosticsForASupport")}
        icon={<LifeBuoy size="0.875rem" />}
        {...getSettingsSectionAnchorProps("support-diagnostics")}
      >
        <SearchableSettingTarget controlId="copy-support-diagnostics">
          <button
            type="button"
            onClick={() => void handleCopySupportDiagnostics()}
            disabled={supportDiagnosticsPending}
            className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
          >
            <Copy size="0.8125rem" />
            {localizeUi("ui.panels.advancedsettings.copySupportDiagnostics")}
          </button>
        </SearchableSettingTarget>
        <div className="mt-2 flex flex-col gap-2.5">
          <ToggleSetting
            scope="device"
            anchorId={getSettingsControlAnchorId("debug-mode")}
            label={localizeUi("settings.controls.debugMode.label")}
            checked={debugMode}
            onChange={setDebugMode}
            help={localizeUi("settings.controls.debugMode.help")}
          />
          <ToggleSetting
            scope="device"
            anchorId={getSettingsControlAnchorId("tap-timings")}
            label={localizeUi("settings.controls.tapTimings.label")}
            checked={tapTimings}
            onChange={setTapTimingsEnabled}
            help={localizeUi("settings.controls.tapTimings.help")}
          />
          <div className="ov-help-row flex items-center gap-2">
            <div className="min-w-0 flex-1" title={consoleHelp}>
              <button
                type="button"
                data-window-opener={SERVER_CONSOLE_WINDOW_ID}
                onClick={handleOpenConsole}
                className="w-full"
              >
                <Terminal size="0.8125rem" className="shrink-0" />
                <span>{localizeUi("ui.panels.advancedsettings.openConsole")}</span>
              </button>
            </div>
            <HelpTooltip side="bottom" text={consoleHelp} />
          </div>
        </div>
      </SettingsSection>

      {withMessageSections ? <MessageDisplaySettings /> : null}

      <SettingsSection
        title={localizeUi("ui.panels.advancedsettings.backupRestore")}
        description={localizeUi("ui.panels.advancedsettings.automaticAndManualBackupsProfileExportAndRestore")}
        help={localizeUi("settings.transfer.fullBackup.help")}
        icon={<Download size="0.875rem" />}
        {...getSettingsSectionAnchorProps("backup-export")}
      >
        <div className="flex flex-col gap-2">
          {automaticBackupQuery.data && (
            // The overhaul look has no box here, so its rows start on the same edge as the sections beside them
            // (panel 4 #47: they sat 2px in).
            <div
              className={
                overhaulLook ? undefined : "rounded-lg border border-[var(--border)]/70 bg-[var(--secondary)]/35 p-2.5"
              }
            >
              <ToggleSetting
                anchorId={getSettingsControlAnchorId("automatic-backups")}
                label={localizeUi("ui.panels.advancedsettings.automaticBackups")}
                help={localizeUi("ui.panels.advancedsettings.automaticBackupsDescription")}
                checked={automaticBackupQuery.data.enabled}
                onChange={(enabled) => updateAutomaticBackup({ enabled })}
                disabled={automaticBackupMutation.isPending}
              />
              {overhaulLook ? (
                // A labelled row, greyed out while automatic backups are off.
                <SettingsChoiceRow
                  anchorId={getSettingsControlAnchorId("automatic-backup-frequency")}
                  label={localizeUi("ui.panels.advancedsettings.automaticBackupFrequency.label")}
                  value={automaticBackupQuery.data.frequency}
                  onChange={(frequency) => updateAutomaticBackup({ frequency })}
                  disabled={automaticBackupMutation.isPending || !automaticBackupQuery.data.enabled}
                  options={(["daily", "weekly", "monthly"] as const).map((frequency) => ({
                    value: frequency,
                    label: localizeUi(`ui.panels.advancedsettings.automaticBackupFrequency.${frequency}`),
                  }))}
                />
              ) : (
                <div className="mt-2 grid grid-cols-3 gap-1">
                  {(["daily", "weekly", "monthly"] as const).map((frequency) => (
                    <button
                      key={frequency}
                      type="button"
                      onClick={() => updateAutomaticBackup({ frequency })}
                      disabled={automaticBackupMutation.isPending}
                      aria-pressed={automaticBackupQuery.data.frequency === frequency}
                      className={SETTINGS_BUTTON_CLASS}
                    >
                      {localizeUi(`ui.panels.advancedsettings.automaticBackupFrequency.${frequency}`)}
                    </button>
                  ))}
                </div>
              )}
              <div
                id={getSettingsControlAnchorId("automatic-backups-kept")}
                className="mt-2 grid scroll-mt-3 gap-2 border-t border-[var(--border)]/60 pt-2 sm:grid-cols-[minmax(0,1fr)_5.5rem] sm:items-center"
              >
                <div className="min-w-0">
                  <label htmlFor="automatic-backup-retention-count" className="text-xs text-[var(--foreground)]">
                    {localizeUi("ui.panels.advancedsettings.automaticBackupsKept")}
                  </label>
                  <p className="mt-0.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.advancedsettings.automaticBackupsKeptDescription")}
                  </p>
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
              <p className="mt-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                {automaticBackupQuery.data.lastError
                  ? localizeUi("ui.panels.advancedsettings.automaticBackupErrorValue1", {
                      value1: automaticBackupQuery.data.lastError,
                    })
                  : automaticBackupQuery.data.lastBackupAt
                    ? localizeUi("ui.panels.advancedsettings.lastAutomaticBackupValue1", {
                        value1: new Date(automaticBackupQuery.data.lastBackupAt).toLocaleString(),
                      })
                    : automaticBackupQuery.data.enabled
                      ? localizeUi("ui.panels.advancedsettings.automaticBackupWillBeCreatedShortly")
                      : localizeUi("ui.panels.advancedsettings.automaticBackupsAreOff")}
              </p>
              <div className="mt-2 flex items-start gap-1.5 rounded-md bg-[var(--background)]/45 px-2 py-1.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]/60">
                <FolderOpen size="0.75rem" className="mt-0.5 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <div className="min-w-0">
                  <p>
                    {localizeUi(
                      RUNS_ON_PHONE
                        ? "settings.transfer.automaticBackup.phoneLocation"
                        : "settings.transfer.automaticBackup.location",
                    )}
                  </p>
                  {automaticBackupQuery.data.dataDir && (
                    // Read-only (owner call O-06): the path to copy, no button.
                    <p
                      id={getSettingsControlAnchorId("data-folder")}
                      className="mt-1 scroll-mt-3 break-all text-[var(--foreground)]"
                    >
                      {localizeUi("settings.transfer.dataFolder", { path: automaticBackupQuery.data.dataDir })}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
          <ProfileImportControl
            leadingActions={
              <>
                <button
                  type="button"
                  onClick={handleCreateBackup}
                  disabled={creatingBackup}
                  className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
                >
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
                </button>
                <button
                  type="button"
                  onClick={() => setExportProfileDialogOpen(true)}
                  disabled={exportingProfile}
                  className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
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
                </button>
              </>
            }
          >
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
                        {new Date(b.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBackupMutation.mutate(b.name)}
                      aria-label={localizeUi("settings.actions.deleteBackup")}
                      title={localizeUi("settings.actions.deleteBackup")}
                      className={cn(SETTINGS_ICON_BUTTON_CLASS, "mari-chrome-control--danger ml-2")}
                    >
                      <Trash2 size="0.75rem" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </ProfileImportControl>
        </div>
      </SettingsSection>

      {/* Recently deleted: its own section, so it no longer hides inside Backup & restore (QC panel 8, V-89; deleted
          chats and Library items wait there, beside where deleted messages are kept, QC panel 4 #1). On a phone the
          page title names it, so the text is the section's description and the button sits full width under it.
          The classic layout has no Recently deleted page: there the section holds only the messages switch. */}
      <SettingsSection
        title={localizeUi("chat.trash.settingsLabel")}
        description={localizeUi("chat.trash.settingsHelp")}
        icon={<RecentlyDeletedIcon size="0.875rem" />}
        {...getSettingsSectionAnchorProps("recently-deleted")}
      >
        <div className="flex flex-col gap-2">
          {overhaulLook ? (
            <div
              id={getSettingsControlAnchorId("recently-deleted")}
              className="flex scroll-mt-3 items-center justify-between gap-3 p-1.5"
              data-deleted-chats-setting
            >
              <div className="flex min-w-0 flex-col gap-0.5" data-deleted-chats-setting-text>
                <span className="text-xs">{localizeUi("chat.trash.settingsLabel")}</span>
                <span className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                  {localizeUi("chat.trash.settingsRowHelp")}
                </span>
              </div>
              <button
                type="button"
                className={cn(SETTINGS_BUTTON_CLASS, "shrink-0")}
                onClick={() => openDeletedChatsPage()}
              >
                {localizeUi("chat.trash.settingsOpen")}
              </button>
            </div>
          ) : null}
          <FeatureSwitchesSettings switches={["messageTrash"]} />
        </div>
      </SettingsSection>

      <SettingsSection
        title={localizeUi("ui.panels.advancedsettings.chatExports")}
        description={localizeUi("ui.panels.advancedsettings.whatGoesIntoExportedChats")}
        icon={<FileDown size="0.875rem" />}
        {...getSettingsSectionAnchorProps("chat-exports")}
      >
        <div className="flex flex-col gap-2.5">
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
        title={localizeUi("ui.panels.advancedsettings.storageCleanup")}
        description={localizeUi("settings.sections.storageOptimization.componentDescription")}
        icon={<HardDrive size="0.875rem" />}
        {...getSettingsSectionAnchorProps("storage-optimization")}
      >
        <SearchableSettingTarget controlId="avatar-storage-optimization" className="flex flex-col gap-2">
          <p className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
            {localizeUi("settings.storageOptimization.description")}
          </p>
          <button
            type="button"
            onClick={() => scanAvatarStorage.mutate()}
            disabled={scanAvatarStorage.isPending || cleanAvatarStorage.isPending}
            className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
          >
            {scanAvatarStorage.isPending ? <Spinner size="sm" /> : <Search size="0.8125rem" />}
            {scanAvatarStorage.isPending
              ? localizeUi("settings.storageOptimization.scanning")
              : localizeUi("settings.storageOptimization.action.check")}
          </button>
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

      <SettingsSection
        title={localizeUi("settings.sections.dangerZone.title")}
        description={localizeUi("ui.panels.advancedsettings.permanentlyClearSelectedKindsOfDataProfessorMariIs")}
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
                    className="ov-expunge__check ovm-risky mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-[var(--border)] accent-[var(--primary)]"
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
            <button
              type="button"
              onClick={() =>
                setSelectedScopes(isAllScopesSelected ? [] : EXPUNGE_SCOPE_OPTIONS.map((scope) => scope.id))
              }
              disabled={isClearing}
              className={cn(SETTINGS_BUTTON_CLASS, "ovm-risky w-full")}
            >
              {isAllScopesSelected ? (
                <Square size="0.875rem" aria-hidden="true" />
              ) : (
                <CheckSquare size="0.875rem" aria-hidden="true" />
              )}
              {isAllScopesSelected
                ? localizeUi("ui.panels.advancedsettings.clearSelection")
                : localizeUi("ui.panels.advancedsettings.selectAll")}
            </button>
            <button
              type="button"
              onClick={(event) => openDeleteConfirm("selected", event.currentTarget)}
              disabled={selectedScopes.length === 0 || isClearing}
              className={cn(SETTINGS_BUTTON_CLASS, "mari-chrome-control--danger ovm-risky w-full")}
            >
              <Trash2 size="0.75rem" />
              {localizeUi("ui.panels.advancedsettings.clearSelectedData")}
            </button>
            <button
              type="button"
              onClick={(event) => openDeleteConfirm("all", event.currentTarget)}
              disabled={isClearing}
              // Phones: no one-tap wipe of everything; Select all, then Delete selected, asks first.
              className={cn(SETTINGS_BUTTON_CLASS, "mari-chrome-control--danger ovm-hide-phone w-full")}
            >
              <Trash2 size="0.75rem" />
              {localizeUi("ui.panels.advancedsettings.clearAllData")}
            </button>
          </div>
          {confirmAction && !isClearing && (
            <div
              className="flex flex-col gap-2 rounded-lg bg-[var(--background)]/55 p-2.5 ring-1 ring-[var(--border)]"
              onKeyDown={(event) => {
                if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                event.stopPropagation();
                cancelDeleteConfirm();
              }}
            >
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
                <button
                  ref={confirmCancelRef}
                  type="button"
                  onClick={cancelDeleteConfirm}
                  disabled={isClearing}
                  className={cn(SETTINGS_BUTTON_CLASS, "w-full")}
                >
                  {localizeUi("chat.delete.dialog.cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => void runExpunge(confirmAction)}
                  disabled={isClearing}
                  // Accent, not red: these only open the confirm step below, whose Confirm Delete stays red.
                  className={cn(SETTINGS_COMPACT_PRIMARY_BUTTON_CLASS, "w-full")}
                >
                  {isClearing ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
                  {localizeUi("ui.panels.advancedsettings.confirmDelete")}
                </button>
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
              <button
                type="button"
                onClick={(event) => {
                  setSelectedScopes(interruptedExpunge.scopes);
                  openDeleteConfirm("selected", event.currentTarget);
                }}
                className={cn(SETTINGS_BUTTON_CLASS, "mari-chrome-control--danger w-full")}
              >
                <Trash2 size="0.75rem" />
                {localizeUi("ui.panels.advancedsettings.expungeFinishClearing")}
              </button>
            </div>
          )}
        </div>
      </SettingsSection>
    </div>
  );
}

// ──────────────────────────────────────────────
// UI overhaul: the settings sections, regrouped
//
// Renders the existing section components that hold the requested sections
// and hides every other section, so each control keeps its real behaviour
// while the overhaul's Settings page arranges them into its own tabs.
// ──────────────────────────────────────────────
/** Shown by MessageDisplaySettings, not the Advanced group, in the new layout. */
const MESSAGE_DISPLAY_SECTIONS = new Set<SettingsSectionId>(["message-tools", "message-buttons"]);
/** New layout only: Settings › Shortcuts (components/overhaul/ShortcutsSettings.tsx). */
const SHORTCUT_SECTIONS = new Set<SettingsSectionId>(["keyboard-shortcuts", "touch-gestures"]);

export function OverhaulSettingsSections({ sectionIds }: { sectionIds: readonly SettingsSectionId[] }) {
  // Each part renders once, in the order its first section appears in the tab, so the
  // sections (and the jump buttons read from them) follow the tab's own order.
  // CSS themes listed straight after Theme renders inside the appearance part, right after Theme, instead of
  // with the add-ons at the end of the page.
  const cssThemesAfterTheme =
    sectionIds.indexOf("theme-library") > 0 && sectionIds[sectionIds.indexOf("theme-library") - 1] === "app-style";
  const parts: string[] = [];
  for (const id of sectionIds) {
    if (id === "theme-library" && cssThemesAfterTheme) continue;
    const meta = SETTINGS_SECTIONS.find((section) => section.id === id);
    if (!meta) continue;
    const part = SHORTCUT_SECTIONS.has(id)
      ? "shortcuts"
      : meta.tab === "appearance"
        ? `appearance:${appearanceGroupForSection(id)}`
        : MESSAGE_DISPLAY_SECTIONS.has(id)
          ? "messages"
          : meta.tab;
    if (!parts.includes(part)) parts.push(part);
  }
  const visible = sectionIds.map((id) => `#${getSettingsSectionAnchorId(id)}`).join(", ");
  // Sections outside this page render nothing (the CSS above still hides anything that isn't a SettingsSection).
  const sectionKey = sectionIds.join(",");
  const visibleAnchors = useMemo(
    () => new Set(sectionKey.split(",").map((id) => getSettingsSectionAnchorId(id as SettingsSectionId))),
    [sectionKey],
  );
  const renderPart = (part: string) => {
    switch (part) {
      case "general":
        return <GeneralSettings />;
      case "appearance:app":
        return (
          <AppearanceSettings
            group="app"
            afterTheme={cssThemesAfterTheme ? <ThemesSettings showIntro={false} /> : undefined}
          />
        );
      case "appearance:conversation":
        return <AppearanceSettings group="conversation" />;
      case "appearance:roleplay":
        return <AppearanceSettings group="roleplay" />;
      case "appearance:game":
        return <AppearanceSettings group="game" />;
      case "generations":
        return <GenerationsSettings />;
      case "addons":
        return <AddonsSettings />;
      case "import":
        return <ImportSettings />;
      case "advanced":
        return <AdvancedSettings withMessageSections={false} />;
      case "messages":
        return <MessageDisplaySettings />;
      case "shortcuts":
        return (
          <>
            <KeyboardShortcutsSection anchorId={getSettingsSectionAnchorId("keyboard-shortcuts")} />
            <TouchGesturesSection
              anchorId={getSettingsSectionAnchorId("touch-gestures")}
              toggleAnchorId={getSettingsControlAnchorId("phone-swipe-gestures")}
            />
          </>
        );
      default:
        return null;
    }
  };
  return (
    <SettingsVisibleSectionsContext.Provider value={visibleAnchors}>
      {/* Shortcuts: one section across the page, its tables in columns (QC panel 5 p6-16: a 470px column of wrapped rows). */}
      <div
        className={cn(
          "ov-settings__sections",
          parts.length === 1 && parts[0] === "shortcuts" && "ov-settings__sections--wide",
        )}
        data-ov-settings-sections
      >
        <style>{`[data-ov-settings-sections] [id^="settings-section-"]:not(${visible}) { display: none !important; }`}</style>
        {parts.map((part) => (
          <Fragment key={part}>{renderPart(part)}</Fragment>
        ))}
      </div>
    </SettingsVisibleSectionsContext.Provider>
  );
}
