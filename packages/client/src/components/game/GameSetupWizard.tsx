import { askLeaveSetup, gameSetupDraftKey, registerSetupInputProbe } from "../../hooks/use-setup-drafts";
import { chosenGameSetting, filledInGameSetting } from "../../lib/game-setting";
import { withChatPersona } from "../../lib/chat-cards";
import { GameStoryBoundariesFields } from "./GameStoryBoundariesFields";
import { useDialogStore } from "../../stores/dialog.store";
import { GameDmFields, gameDmConfigFields, gameDmFieldsFromConfig, type GameDmFieldsValue } from "./GameDmFields";
import {
  audioConnectionSupportsGeneration,
  defaultGameRatingGuidelines,
  defaultGameViolenceLevel,
  mergeGameContentBoundaries,
  parseGamePresetStorySettings,
  GAME_RATING_GUIDELINES_MAX_CHARS,
  type GameStoryStyle,
  type GameViolenceLevel,
  storedGameRatingGuidelines,
  compileGameWorld,
  LOCAL_SIDECAR_CONNECTION_ID,
  gameWorldFromSnapshot,
  normalizeGameDifficulty,
  parseWorldKit,
  WORLD_STARTER_KITS,
  type GameStyle,
  worldSpatialDraft,
  type GenerateSpatialMapDraftResponse,
  type WorldKitInput,
} from "@marinara-engine/shared";
// Game: Setup Wizard (initial game setup modal)
// ──────────────────────────────────────────────
import { lazy, Suspense, useState, useMemo, useCallback, useEffect, useRef, useId, type ChangeEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { Search,
  Wand2,
  ArrowRight,
  ArrowLeft,
  Plus,
  X,
  Sparkles,
  User,
  Plug,
  Image,
  Film,
  Music,
  BookOpen,
  Music2,
  Volume2,
  VolumeX,
  Feather,
  Map as MapIcon,
  RotateCcw,
  FolderOpen,
  Globe2,
  FileDown,
  Upload,
  CheckCircle2,
  ChevronDown,
  Timer,
} from "lucide-react";
import { useOverhaulLook, useOverhaulStore } from "../../stores/overhaul.store";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { SetupBlock, SetupMoreOptions, SetupPage, SetupSection, SetupTitleField } from "../chat/ChatSetupPage";
import { OvRow } from "../overhaul/EditorChrome";
import { OvIdeasMenu, OvMultiPick, type IdeaItem } from "../overhaul/OvMultiPick";
import { Select } from "../ui/Select";
import {
  ANIME_GAME_PROMPT_TEMPLATE_ID,
  ANIME_GAME_SYSTEM_PROMPT,
  DEFAULT_GAME_SYSTEM_PROMPT,
  type CharacterGroup,
  type GameInitialSetupLabels,
  type GameSetupConfig,
  type GameGmMode,
  type GameIntroChoice,
  type GameSpotifySourceType,
  normalizeSpotifySourceType,
  resolveGameSpatialMapDraftOptions,
  gamePlaysCya,
  rulesetCombatStyle,
  rulesetCombatStyles,
  type GenerationParameters,
  type SpatialMapGroundingMode,
  type SpatialMapDraftSize,
  type GameCombatStyle,
  type AvatarCrop,
  type MultiplayerPlayer,
  type InstalledCapabilityPackage,
} from "@marinara-engine/shared";
import { MultiplayerPrepareButton } from "../../features/multiplayer/MultiplayerPrepareButton";
import { api } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import {
  GenerationParametersFields,
  getEditableGenerationParameters,
  parseEditableGenerationParameters,
  ROLEPLAY_PARAMETER_DEFAULTS,
  type EditableGenerationParameters,
} from "../ui/GenerationParametersEditor";
import {
  NEUTRAL_PANEL_HEADER,
  NEUTRAL_PANEL_SCROLL_AREA,
  NEUTRAL_PANEL_SHELL,
  NEUTRAL_PANEL_SUBTITLE,
  NEUTRAL_PANEL_TITLE,
} from "../ui/neutral-surface-styles";
import {
  createDefaultGameHudWidget,
  GameWidgetFileControls,
  GameWidgetSetupEditor,
  normalizeGameHudWidgets,
} from "./GameWidgetSetupEditor";
import { useConnections, useModelParameterCapabilities } from "../../hooks/use-connections";
import { NeedsModelChip } from "../connections/NeedsModelChip";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { CharacterSelect } from "../characters/CharacterSelect";
import { useDefaultPreset, usePresets } from "../../hooks/use-presets";
import { useCharacterGroups, usePersona, usePersonas } from "../../hooks/use-characters";
import { useChat, useChats } from "../../hooks/use-chats";
import { gameSetupStartPersonaId } from "../../lib/new-chat-persona";
import { GameRulesetUpdate } from "./GameRulesetUpdate";
import { GameSetupRulesChooser, GameSetupRulesetSheetStatus } from "./GameSetupRulesChooser";
import { getCombatStyle, isBuiltInCombatStyle, listCombatStyles, resolveCombatStyle } from "./combat-styles";
import { GameSetupWorldKitChooser, MapPackLock } from "./GameSetupWorldKitChooser";
import { useExperienceMapPack } from "../../hooks/use-map-pack";
import { useOverworldGamesEnabled } from "../../hooks/use-world-library";
import {
  GameSetupWorldChooser,
  newWorldDraft,
  worldDraftConfig,
  worldDraftFromWorld,
  type WorldDraft,
} from "./GameSetupWorldChooser";
import { GameSetupStyleChooser } from "./GameSetupStyleChooser";
import { GameSetupGmIntro, gameIntroForSetup, gameIntroProblem } from "./GameSetupGmIntro";
import {
  GAME_SETUP_FIELD_LABEL,
  GAME_SETUP_GHOST_BUTTON_CLASS,
  GAME_SETUP_INPUT_CLASS,
  GAME_SETUP_PRIMARY_BUTTON_CLASS,
} from "./game-setup-classes";
import { SettingsSwitch, SettingsSwitchTrack } from "../panels/settings/SettingControls";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useEligibleLorebookEntries, useLorebooks, type EligibleLorebookEntry } from "../../hooks/use-lorebooks";
import { GameVoicePicker } from "./GameVoicePicker";
import { GameSetupLoreEntryPicker, SETUP_LORE_ENTRY_LIMIT } from "./GameSetupLoreEntryPicker";
import {
  selectGameExperiencePackages,
  useInstalledCapabilityPackages,
  useInstalledRulesets,
  useCapabilityAgentRegistry,
} from "../../hooks/use-capability-packages";
import { useAgentImportPolicy } from "../../hooks/use-agents";
import { useGameAssetStore } from "../../stores/game-asset.store";
import { useUIStore } from "../../stores/ui.store";
import {
  GAME_SETUP_SHARE_FORMAT,
  GAME_SETUP_SHARE_VERSION,
  type GameSetupShareFile,
  buildGameSetupShareFile,
  parseGameSetupShareFileJson,
  resolveGameSetupImport,
  setupGmVoice,
} from "../../lib/game-setup-share";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { openAddConnection } from "../../lib/add-connection";
import {
  filterAudioGenerationConnections,
  matchesAudioGenerationConnectionId,
  filterLanguageGenerationConnections,
  isConnectionFlagTrue,
} from "../../lib/connection-filters";
import { useTranslation as useUiTranslation } from "react-i18next";
import { translate } from "../../localization/i18n";
import { CapabilityElement } from "../capabilities/CapabilityElement";

import { NewGameExperienceChooser } from "./NewGameExperienceChooser";
import { LegacyExperienceSetupDialog } from "./LegacyExperienceSetupDialog";
import { PresetPickerField } from "../ui/LibraryPickers";
import { MAX_EXPERIENCE_SEED, buildExperienceSetup, parseExperienceSeed } from "../../lib/game-experience-setup";
import {
  SETTING_GENRE,
  SUGGESTION_SETTINGS,
  allSetupSuggestionKeys,
  setupSuggestionKeys,
  setupSuggestionKitForGenres,
  SURPRISE_SETUP_TEXT,
} from "../../lib/game-setup-suggestions";
import { restoredRulesetLayers, rulesetLayerOptions, toggleRulesetLayer } from "../../lib/ruleset-layers";
import { Spinner } from "../ui/Spinner";
import { Checkbox } from "../ui/Checkbox";
import { folderMoveOptions, withFolderDescendants } from "../../lib/folder-tree";
import { spotifyKeys } from "../../lib/query-keys";
import { SPOTIFY_SOURCE_OPTIONS } from "../../lib/spotify-source-options";

/** The "Surprise me!" chip, told apart from the localized ideas by this value, never by its text. */
const SURPRISE_SUGGESTION = "__surprise__";

const GameAssetsBrowserView = lazy(() =>
  import("../game-assets/GameAssetsBrowserView").then((module) => ({ default: module.GameAssetsBrowserView })),
);

interface CapabilitySetupSelection {
  kind: "template" | "shared-world";
  id: string;
  label: string;
  payload: unknown;
}

function normalizeCapabilitySetupSelectionKind(
  candidate: Record<string, unknown> | null,
): CapabilitySetupSelection["kind"] | null {
  if (candidate?.kind === "shared-world") return "shared-world";
  if (candidate?.kind === undefined || candidate.kind === "template") return "template";
  return null;
}

export interface GameSetupWizardProps {
  activeChatId: string;
  isNewGame: boolean;
  chatMetadata?: Record<string, unknown>;
  /** The game's current name, restored with its saved setup when setup is reopened. */
  savedGameName?: string;
  onSetupError: (error: unknown) => boolean;
  onComplete: (
    config: GameSetupConfig,
    preferences: string,
    connections: { gmConnectionId?: string; shareLabels?: GameInitialSetupLabels; gmVoiceEdited: boolean },
    gameName?: string,
    mapPlan?:
      | { mode: "manual" }
      | { mode: "template"; selection: CapabilitySetupSelection }
      | { mode: "shared-world"; selection: CapabilitySetupSelection }
      /** The atlas made from the game's world, reviewed and saved like a drafted map. */
      | { mode: "world"; draft: GenerateSpatialMapDraftResponse }
      | {
          mode: "ai";
          size: SpatialMapDraftSize;
          targetLocationCount: number;
          groundingMode: SpatialMapGroundingMode;
          sourceLorebookIds: string[];
          instructions?: string;
        },
  ) => void;
  /** `confirmed`: the player already agreed to discard what they chose, so closing doesn't ask again. */
  /** true: discard confirmed; "later": keep the draft as "Setup not finished". */
  onCancel: (confirmed?: boolean | "later") => void;
  /** The last Create world failed: the wizard returns to its last step, where Create world is, with the choices kept. */
  setupFailed?: boolean;
  /** New layout: why the last Create world failed, shown on the page above the Start bar. */
  setupFailureMessage?: string | null;
  onDismissSetupFailure?: () => void;
  /** Stops the world being generated, while it is. Absent when nothing can be stopped. */
  onStopGeneration?: () => void;
  isLoading: boolean;
  isDraftingMap: boolean;
  isLinkingSharedWorld: boolean;
  characters: Array<{
    id: string;
    name: string;
    comment?: string | null;
    avatarUrl?: string | null;
    avatarCrop?: AvatarCrop | null;
  }>;
  initialPartyCharacterIds?: string[];
  /** Host preparation only. Human ownership comes from the approved room roster. */
  multiplayerPlayers?: MultiplayerPlayer[];
}

interface WizardConnection {
  id: string;
  name: string;
  model?: string;
  provider?: string;
  baseUrl?: string | null;
  treatAsLocalEndpoint?: boolean | string;
  imageService?: string | null;
  videoService?: string | null;
  audioSource?: string | null;
  audioGenerationSource?: string | null;
  audioGenerationLegacyConnectionId?: string | null;
  audioSoundEffects?: boolean | string;
  audioMusic?: boolean | string;
  audioMusicEndpoint?: string | null;
  audioSoundEffectsEndpoint?: string | null;
  defaultParameters?: string | null;
  isDefault?: boolean | string;
  defaultForAgents?: boolean | string;
  fallbackForAgents?: boolean | string;
  profileImportReviewRequired?: boolean | string;
}

// The names are saved with the game and read by the Game Master, so they stay English; only the labels are translated.
const GENRE_LABEL_KEYS: Record<string, string> = {
  Fantasy: "ui.game.gamesetupwizard.genres.fantasy",
  "Sci-Fi": "ui.game.gamesetupwizard.genres.sciFi",
  Horror: "ui.game.gamesetupwizard.genres.horror",
  Modern: "ui.game.gamesetupwizard.genres.modern",
  "Post-Apocalyptic": "ui.game.gamesetupwizard.genres.postApocalyptic",
  Cyberpunk: "ui.game.gamesetupwizard.genres.cyberpunk",
  Steampunk: "ui.game.gamesetupwizard.genres.steampunk",
  Historical: "ui.game.gamesetupwizard.genres.historical",
  Wuxia: "ui.game.gamesetupwizard.genres.wuxia",
};
const TONE_LABEL_KEYS: Record<string, string> = {
  Heroic: "ui.game.gamesetupwizard.tones.heroic",
  Dark: "ui.game.gamesetupwizard.tones.dark",
  Comedic: "ui.game.gamesetupwizard.tones.comedic",
  Gritty: "ui.game.gamesetupwizard.tones.gritty",
  Whimsical: "ui.game.gamesetupwizard.tones.whimsical",
  Serious: "ui.game.gamesetupwizard.tones.serious",
  Campy: "ui.game.gamesetupwizard.tones.campy",
};
const DIFFICULTY_LABEL_KEYS: Record<string, string> = {
  Casual: "ui.game.gamesetupwizard.difficulties.casual",
  Normal: "ui.game.gamesetupwizard.difficulties.normal",
  Hard: "ui.game.gamesetupwizard.difficulties.hard",
  Brutal: "ui.game.gamesetupwizard.difficulties.brutal",
};
const GENRES = Object.keys(GENRE_LABEL_KEYS);
const TONES = Object.keys(TONE_LABEL_KEYS);
const DIFFICULTIES = Object.keys(DIFFICULTY_LABEL_KEYS);
const LEARNED_OPTION_PREVIEW_LIMIT = 8;
const GAME_SETUP_IMPORT_MAX_BYTES = 1_000_000;

const PREFERENCE_SUGGESTION_KEYS = [
  "ui.game.gamesetupwizard.includeRomanceSubplot",
  "ui.game.gamesetupwizard.focusOnExploration",
  "ui.game.gamesetupwizard.makeNpcsMemorable",
  "ui.game.gamesetupwizard.keepItShort",
];

const SPATIAL_MAP_DRAFT_SIZE_OPTIONS: Array<{
  value: SpatialMapDraftSize;
  targetLocationCount: number;
  label: string;
  detail: string;
}> = [
  {
    value: "small",
    targetLocationCount: 8,
    label: "ui.game.gamesetupwizard.small",
    detail: "ui.game.gamesetupwizard.about8Places",
  },
  {
    value: "medium",
    targetLocationCount: 16,
    label: "ui.game.gamesetupwizard.sizeMedium",
    detail: "ui.game.gamesetupwizard.about16Places",
  },
  {
    value: "large",
    targetLocationCount: 28,
    label: "ui.game.gamesetupwizard.sizeLarge",
    detail: "ui.game.gamesetupwizard.about28Places",
  },
];
const SPATIAL_CUSTOM_TARGET_LOCATION_LIMIT = 40;
function normalizeSpatialMapTargetLocationCount(value: string): number | null {
  const parsed = Number(value);
  if (!value.trim() || !Number.isInteger(parsed) || !Number.isFinite(parsed)) return null;
  return Math.max(1, Math.min(SPATIAL_CUSTOM_TARGET_LOCATION_LIMIT, parsed));
}

const GAME_SETUP_WIZARD_PANEL_CLASS = cn(
  NEUTRAL_PANEL_SHELL,
  "pointer-events-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden sm:max-h-[min(90dvh,44rem)]",
);

const GAME_SETUP_STEPS = [
  {
    key: "connection",
    title: "ui.game.gamesetupwizard.stepConnection",
    body: "ui.game.gamesetupwizard.stepConnectionBody",
  },
  {
    key: "world",
    title: "ui.game.gamesetupwizard.stepWorld",
    body: "ui.game.gamesetupwizard.stepWorldBody",
  },
  {
    key: "party",
    title: "ui.game.gamesetupwizard.stepParty",
    body: "ui.game.gamesetupwizard.stepPartyBody",
  },
  {
    key: "goals",
    title: "ui.game.gamesetupwizard.stepGoals",
    body: "ui.game.gamesetupwizard.stepGoalsBody",
  },
  {
    key: "lorebooks",
    title: "ui.game.gamesetupwizard.stepLorebooks",
    body: "ui.game.gamesetupwizard.stepLorebooksBody",
  },
  {
    key: "features",
    title: "ui.game.gamesetupwizard.stepFeatures",
    body: "ui.game.gamesetupwizard.stepFeaturesBody",
  },
  {
    key: "gm",
    title: "ui.game.gamesetupwizard.stepGm",
    body: "ui.game.gamesetupwizard.stepGmBody",
  },
] as const;

function parseCharacterFolderIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
  }
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

type LearnedOptionGroup = "genres" | "tones" | "settings" | "goals" | "preferences";

function getPreferredConnectionId(connections: WizardConnection[]): string | null {
  return (
    connections.find((connection) => connection.isDefault === true || connection.isDefault === "true")?.id ??
    connections[0]?.id ??
    null
  );
}

function optionKey(value: string) {
  return value.trim().toLowerCase();
}

function filterLearnedOptions(options: string[] | undefined, excluded: string[]) {
  const excludedKeys = new Set(excluded.map(optionKey));
  const seen = new Set<string>();
  return (options ?? []).filter((option) => {
    const trimmed = option.trim();
    const key = optionKey(trimmed);
    if (!trimmed || excludedKeys.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function filterCustomLearnedValues(values: string[], builtIns: string[]) {
  const excluded = new Set(
    [...builtIns, SURPRISE_SETUP_TEXT, translate("ui.game.gamesetupwizard.surpriseMeText")].map(optionKey),
  );
  return values.map((value) => value.trim()).filter((value) => value && !excluded.has(optionKey(value)));
}

/** Says a field still holds the text kept from the last game set up, with a way to empty it. */
function RememberedTextNote({ onClear }: { onClear: () => void }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="mt-1 flex items-center gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
      <span>{localizeUi("ui.game.gamesetupwizard.fromYourLastGame")}</span>
      {/* A button that reads as one, under each field it empties. */}
      <button
        type="button"
        onClick={onClear}
        className="flex items-center gap-1 rounded-md bg-[var(--secondary)] px-2 py-0.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]"
      >
        <X size={10} />
        {localizeUi("ui.game.gamesetupwizard.clearRememberedText")}
      </button>
    </div>
  );
}

function LearnedOptionChips({
  options,
  expanded,
  onToggleExpanded,
  onSelect,
  onForget,
  selected,
}: {
  options: string[];
  expanded: boolean;
  onToggleExpanded: () => void;
  onSelect: (value: string) => void;
  onForget?: (value: string) => void;
  selected?: (value: string) => boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  if (options.length === 0) return null;

  const visible = expanded ? options : options.slice(0, LEARNED_OPTION_PREVIEW_LIMIT);
  const hiddenCount = Math.max(0, options.length - visible.length);

  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {visible.map((option) => {
        const isSelected = selected?.(option) ?? false;
        return (
          <span
            key={option}
            className={cn(
              "group/learned inline-flex items-center rounded-full text-[0.625rem] transition-colors",
              isSelected
                ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/35"
                : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]",
            )}
          >
            <button type="button" onClick={() => onSelect(option)} className="px-2 py-0.5">
              {option}
            </button>
            {onForget && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onForget(option);
                }}
                aria-label={localizeUi("ui.game.learnedoptionchips.forgetValue1", { value1: option })}
                title={localizeUi("ui.game.learnedoptionchips.forgetThisOption")}
                className="ml-0.5 mr-1 inline-flex rounded-full p-0.5 opacity-40 transition-opacity hover:bg-[var(--destructive)]/20 hover:text-[var(--destructive)] hover:opacity-100 focus-visible:opacity-100 group-hover/learned:opacity-100"
              >
                <X size={9} />
              </button>
            )}
          </span>
        );
      })}
      {(hiddenCount > 0 || expanded) && (
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
        >
          {expanded
            ? localizeUi("ui.game.learnedoptionchips.showLess")
            : localizeUi("ui.game.learnedoptionchips.value1More", { value1: hiddenCount })}
        </button>
      )}
    </div>
  );
}

type GameLanguageOption = {
  label: string;
  value: string;
  aliases?: string[];
};

const GAME_LANGUAGE_OPTIONS: readonly GameLanguageOption[] = [
  { label: "English", value: "English" },
  { label: "日本語", value: "Japanese" },
  { label: "한국어", value: "Korean" },
  { label: "中文", value: "Chinese" },
  { label: "Español", value: "Spanish", aliases: ["Espanol"] },
  { label: "Français", value: "French", aliases: ["Francais"] },
  { label: "Deutsch", value: "German" },
  { label: "Polski", value: "Polish" },
  { label: "Português", value: "Portuguese", aliases: ["Portugues"] },
  { label: "Русский", value: "Russian" },
];

const GAME_LANGUAGE_LOOKUP = new Map(
  GAME_LANGUAGE_OPTIONS.flatMap((option) => {
    const entries: Array<[string, string]> = [
      [option.label.toLowerCase(), option.value],
      [option.value.toLowerCase(), option.value],
    ];
    for (const alias of option.aliases ?? []) {
      entries.push([alias.toLowerCase(), option.value]);
    }
    return entries;
  }),
);

function normalizeGameLanguage(language: string): string {
  const trimmed = language.trim();
  if (!trimmed) return "";
  return GAME_LANGUAGE_LOOKUP.get(trimmed.toLowerCase()) ?? trimmed;
}

/** The setup a player saved with "Save as default": new games start from it (this browser only, like the draft). */
const GAME_SETUP_DEFAULTS_KEY = "marinara-game-setup-defaults";

function readGameSetupDefaults(): unknown {
  try {
    const stored = JSON.parse(localStorage.getItem(GAME_SETUP_DEFAULTS_KEY) ?? "null") as { file?: unknown } | null;
    return stored?.file ?? null;
  } catch {
    return null;
  }
}

/** "Reset defaults" opens the page again from scratch, so every field goes back to the built-in start. */
export function GameSetupWizard(props: GameSetupWizardProps) {
  const [revision, setRevision] = useState(0);
  return <GameSetupWizardInner key={revision} {...props} onDefaultsReset={() => setRevision((value) => value + 1)} />;
}

function GameSetupWizardInner({
  onDefaultsReset,
  activeChatId,
  isNewGame,
  chatMetadata,
  savedGameName,
  onSetupError,
  onComplete,
  onCancel,
  setupFailed = false,
  setupFailureMessage,
  onDismissSetupFailure,
  onStopGeneration,
  isLoading,
  isDraftingMap,
  isLinkingSharedWorld,
  characters,
  initialPartyCharacterIds = [],
  multiplayerPlayers,
}: GameSetupWizardProps & { onDefaultsReset: () => void }) {
  // The older sheet's field labels point at their inputs (and name their button groups) by these ids.
  const sheetFieldId = useId();
  const { t: localizeUi } = useUiTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const { data: installedPackages, isLoading: experiencesLoading } = useInstalledCapabilityPackages(true);
  const experiences = useMemo(
    () => (multiplayerPlayers ? [] : selectGameExperiencePackages(installedPackages)),
    [installedPackages, multiplayerPlayers],
  );
  const [experienceId, setExperienceId] = useState<string | null>(null);
  const activeExperience = (isNewGame ? experiences.find((item) => item.id === experienceId) : null) ?? null;
  const experienceSetup = activeExperience?.manifest.contributions?.gameSurface?.setup;
  const [experienceSeed, setExperienceSeed] = useState(() => String(crypto.getRandomValues(new Uint32Array(1))[0]));
  // Rules are chosen once, for a new game only, and stay independent of combat presentation.
  const { data: installedRulesets, isLoading: rulesetsLoading } = useInstalledRulesets(isNewGame);
  const { data: agentImportPolicy, isLoading: agentImportPolicyLoading } = useAgentImportPolicy();
  // With custom imports off the server refuses a new game on an imported ruleset, so it is not
  // offered here either, and it is only offered once the policy is KNOWN to be on. Games that
  // already pinned one keep playing: nothing else consults this.
  const rulesets = useMemo(() => {
    if (!isNewGame) return [];
    const installed = installedRulesets ?? [];
    return agentImportPolicy?.enabled === true ? installed : installed.filter((entry) => !entry.source);
  }, [agentImportPolicy, installedRulesets, isNewGame]);
  const [rulesetId, setRulesetId] = useState<string | null>(null);
  // The layers checked on the chosen ruleset, by id. They belong to THAT ruleset, so choosing a
  // different one clears them rather than carrying a name the new rules do not have.
  const [rulesetLayerIds, setRulesetLayerIds] = useState<string[]>([]);
  const activeRuleset = rulesets.find((entry) => entry.definition.id === rulesetId) ?? null;
  // The checked ids the CURRENT definition still declares, read through the same resolution the pin
  // gets. An installed package that updates under an open wizard can drop a layer, and a choice the
  // chooser can no longer show must not be sent to a create call that would refuse it.
  const activeLayerIds = activeRuleset
    ? restoredRulesetLayers(activeRuleset.definition, rulesetLayerOptions(rulesetLayerIds))
    : [];
  const [rulesetImportNotice, setRulesetImportNotice] = useState<string | null>(null);
  // Classic Game Mode or the Overworld RPG, chosen once for a new game; new games start on the Overworld.
  const [gameStyle, setGameStyle] = useState<GameStyle>("overworld");
  // The setting kit: only for a new game on the Overworld, where it is needed for its world.
  const [worldKit, setWorldKit] = useState<WorldKitInput | null>(null);
  // Whether the player picked the kit: until they do, the Overworld's kit follows the chosen genre.
  const kitChosenRef = useRef(false);
  // An Experience's map pack owns the kit, and the world when it ships maps, while the
  // Experience is on. The player's own choices stay untouched underneath and come back once it is off.
  const mapPackQuery = useExperienceMapPack(
    activeExperience?.manifest.contributions?.gameSurface?.mapPack ? activeExperience.id : null,
  );
  const mapPack = mapPackQuery.data ?? null;
  const mapPackUnreadable = mapPackQuery.isError;
  // While the pack is read, neither the player's own kit nor a start goes ahead: the server would refuse it.
  const mapPackPending = mapPackQuery.isLoading;
  // The map picked, for the Experience it was picked for: another Experience starts on its own first map.
  const [mapPackPick, setMapPackPick] = useState<{ experienceId: string; path: string } | null>(null);
  const mapPackWorldPath = mapPackPick && mapPackPick.experienceId === activeExperience?.id ? mapPackPick.path : null;
  const mapPackWorld = mapPack
    ? (mapPack.worlds.find((world) => world.path === mapPackWorldPath) ?? mapPack.worlds[0] ?? null)
    : null;
  // An Experience's map pack is always played on the Overworld; Classic has no kit or world at all. Overworld
  // games locked on this server (MARINARA_OVERWORLD_GAMES) leave every new game Classic.
  const overworldEnabled = useOverworldGamesEnabled();
  const overworldChosen = overworldEnabled && (Boolean(mapPack) || gameStyle === "overworld");
  const effectiveWorldKit: WorldKitInput | null = mapPack ? mapPack.kit : worldKit;
  const checkedWorldKit = isNewGame && overworldChosen && effectiveWorldKit ? parseWorldKit(effectiveWorldKit) : null;
  // The world made in that kit's words: off unless the player asks for one.
  const [worldDraft, setWorldDraft] = useState<WorldDraft | null>(null);
  const mapPackDraft = useMemo(
    () => (mapPackWorld ? worldDraftFromWorld(mapPackWorld.world, mapPackWorld.story, mapPackWorld.snapshot) : null),
    [mapPackWorld],
  );
  const effectiveWorldDraft = mapPackDraft ?? worldDraft;
  const checkedWorld =
    checkedWorldKit?.ok && effectiveWorldDraft ? worldDraftConfig(checkedWorldKit.kit, effectiveWorldDraft) : null;
  const experienceSeedInvalid = Boolean(experienceSetup?.seed && parseExperienceSeed(experienceSeed) === null);
  const [experienceImportNotice, setExperienceImportNotice] = useState<string | null>(null);
  const [generationElapsedSeconds, setGenerationElapsedSeconds] = useState(0);
  const [gameName, setGameName] = useState("");
  const [genres, setGenres] = useState<string[]>(["Fantasy"]);
  // Whether the player chose the genres: until they do, a picked setting kit sets its own.
  const genresChosenRef = useRef(false);
  // The suggestions' rotation, drawn once each time the wizard opens.
  const [suggestionOffset] = useState(() => Math.floor(Math.random() * SUGGESTION_SETTINGS.length * 2));
  const [customGenre, setCustomGenre] = useState("");
  const [setting, setSetting] = useState("");
  const [tones, setTones] = useState<string[]>(["Heroic"]);
  const [customTone, setCustomTone] = useState("");
  const [difficulty, setDifficulty] = useState("Normal");
  const [pickedCombatStyle, setCombatStyle] = useState<GameCombatStyle>("classic");
  // The chosen ruleset may name the styles its games play (1.379): only those are offered, and a pick it
  // leaves out is shown and sent as the first it lists. The pick itself is kept for another ruleset.
  const combatStyles = rulesetCombatStyles(activeRuleset?.definition);
  const [gmBossControl, setGmBossControl] = useState(true);
  // The named and the brilliant opponents too.
  const [gmNamedControl, setGmNamedControl] = useState(true);
  // A cruel opponent may strike the fallen: off unless asked for.
  const [cruelOpponents, setCruelOpponents] = useState(false);
  const [marinaraClasses, setMarinaraClasses] = useState(false);
  // Every new game is on MRPG classes, an Experience too.
  const classicClasses = isNewGame || marinaraClasses;
  // A game under way stays on the ruleset it began with, which may be one this Engine no longer has.
  const cyaOptions = {
    marinara: !activeRuleset?.definition && classicClasses && (isNewGame || chatMetadata?.gameRuleset == null),
  };
  const combatStyle = rulesetCombatStyle(activeRuleset?.definition, pickedCombatStyle, listCombatStyles(), cyaOptions);
  const [permadeath, setPermadeath] = useState(false);
  // Companions fight on their own unless the player plays them: on unless asked.
  const [companionsOnTheirOwn, setCompanionsOnTheirOwn] = useState(true);
  const [gmMode, setGmMode] = useState<GameGmMode>("standalone");
  // The GM intro message (1.339): null follows the Experience's own.
  const [gameIntro, setGameIntro] = useState<GameIntroChoice | null>(null);
  // Who runs the game (constants/game-dm-mode.ts) and the story the human wrote.
  const [dmFields, setDmFields] = useState<GameDmFieldsValue>(() => gameDmFieldsFromConfig(null));
  const changeDmFields = (patch: Partial<GameDmFieldsValue>) => {
    setDmFields((current) => ({ ...current, ...patch }));
    // A Dungeon Master opens the game with their own first scene, unless they pick an intro.
    if (patch.dmMode === "player") setGameIntro((current) => current ?? { mode: "none" });
  };
  const dmWrites = dmFields.dmMode === "player";
  // The picked Experience's art style (1.372); a setup file's own art style settings come first.
  const [experienceArtStylePrompt, setExperienceArtStylePrompt] = useState<string | null>(null);
  const [gmCharacterId, setGmCharacterId] = useState<string | null>(null);
  const [gmVoice, setGmVoice] = useState(() => (isNewGame ? null : setupGmVoice(chatMetadata?.gameGmVoice)));
  const gmVoiceEdited = useRef(false);
  const [partyCharacterIds, setPartyCharacterIds] = useState<string[]>(() =>
    Array.from(new Set(initialPartyCharacterIds.filter((id) => characters.some((character) => character.id === id)))),
  );
  // Somebody added to the chat while the wizard is open (from Characters) joins the party it starts
  // with.
  const seenPartyIds = useRef(new Set(partyCharacterIds));
  const offeredPartyIds = initialPartyCharacterIds.join("\n");
  useEffect(() => {
    const added = initialPartyCharacterIds.filter(
      (id) => !seenPartyIds.current.has(id) && characters.some((character) => character.id === id),
    );
    if (added.length === 0) return;
    for (const id of added) seenPartyIds.current.add(id);
    setPartyCharacterIds((ids) => Array.from(new Set([...ids, ...added])));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the ids, not the array's identity
  }, [offeredPartyIds, characters]);
  // Goals and preferences start as the last game's; a note says so while the text is unchanged.
  const [rememberedSetupText] = useState(() => ({
    playerGoals: useUIStore.getState().rememberedGameSetupText?.playerGoals ?? "",
    preferences: useUIStore.getState().rememberedGameSetupText?.preferences ?? "",
  }));
  const [playerGoals, setPlayerGoals] = useState(rememberedSetupText.playerGoals);
  const [preferences, setPreferences] = useState(rememberedSetupText.preferences);
  const [partyFolderId, setPartyFolderId] = useState("");
  const [personaId, setPersonaId] = useState<string | null>(null);
  const [gmConnectionId, setGmConnectionId] = useState<string | null>(null);
  const [customizeParameters, setCustomizeParameters] = useState(false);
  const [generationParameters, setGenerationParameters] =
    useState<EditableGenerationParameters>(ROLEPLAY_PARAMETER_DEFAULTS);
  const [rating, setRating] = useState<"sfw" | "nsfw">("sfw");
  // The player's own rating guidelines; null follows the built-in text for the rating.
  const [ratingGuidelinesDraft, setRatingGuidelinesDraft] = useState<string | null>(null);
  // Gentle storytelling (game-story-style.ts). A null violence follows the rating.
  const [storyStyle, setStoryStyle] = useState<GameStoryStyle>("standard");
  const [violence, setViolence] = useState<GameViolenceLevel | null>(null);
  const [contentBoundaries, setContentBoundaries] = useState("");
  const ratingOptions = { violence: violence ?? defaultGameViolenceLevel(rating), storyStyle };
  const [useLocalScene, setUseLocalScene] = useState(true);
  const [enableSpriteGeneration, setEnableSpriteGeneration] = useState(false);
  const [gameImageDynamicPromptEnabled, setGameImageDynamicPromptEnabled] = useState(false);
  const [enableAgents, setEnableAgents] = useState(false);
  const [enableQuickTimeEvents, setEnableQuickTimeEvents] = useState(true);
  const [enableSpotifyDj, setEnableSpotifyDj] = useState(false);
  const [gameSpotifySourceType, setGameSpotifySourceType] = useState<GameSpotifySourceType>("liked");
  const [gameSpotifyPlaylistId, setGameSpotifyPlaylistId] = useState("");
  const [gameSpotifyPlaylistName, setGameSpotifyPlaylistName] = useState("");
  const [gameSpotifyArtist, setGameSpotifyArtist] = useState("");
  const [enableLorebookKeeper, setEnableLorebookKeeper] = useState(false);
  const [imageConnectionId, setImageConnectionId] = useState<string | null>(null);
  const [videoConnectionId, setVideoConnectionId] = useState<string | null>(null);
  const [audioConnectionId, setAudioConnectionId] = useState<string | null>(null);
  const [enableGameSoundEffects, setEnableGameSoundEffects] = useState(true);
  const [enableGameMusic, setEnableGameMusic] = useState(true);
  const [sceneConnectionId, setSceneConnectionId] = useState<string | null>(null);
  const [activeLorebookIds, setActiveLorebookIds] = useState<string[]>([]);
  const [lbSearch, setLbSearch] = useState("");
  // A big library draws a page of books at a time (#9645); searching or "Show more" reaches the rest.
  const [lbShown, setLbShown] = useState(40);
  const [activeLorebookEntryIds, setActiveLorebookEntryIds] = useState<string[]>([]);
  const [importedLorebookEntryIds, setImportedLorebookEntryIds] = useState<string[] | null>(null);
  const [entryPickerOpened, setEntryPickerOpened] = useState(false);
  const [customWidgetsChoice, setEnableCustomWidgets] = useState(true);
  // A declaring Experience owns this control while it is active. The player's own choice stays
  // untouched underneath and comes back on its own once the Experience is turned off.
  const requiredCustomWidgets = experienceSetup?.requires?.enableCustomWidgets;
  const customWidgetsLocked = requiredCustomWidgets !== undefined;
  const enableCustomWidgets = requiredCustomWidgets ?? customWidgetsChoice;
  const [manualWidgetSetupEnabled, setManualWidgetSetupEnabled] = useState(false);
  const [customHudWidgets, setCustomHudWidgets] = useState(() =>
    normalizeGameHudWidgets([createDefaultGameHudWidget("progress_bar", [])]),
  );
  const [gameSpecialInstructions, setGameSpecialInstructions] = useState("");
  const [promptPresetId, setPromptPresetId] = useState<string | null>(null);
  const [promptPresetTouched, setPromptPresetTouched] = useState(false);
  const [gamePresentation, setGamePresentation] = useState<"standard" | "anime">("standard");
  const [customGamePromptEnabled, setCustomGamePromptEnabled] = useState(false);
  const [gameSystemPromptDraft, setGameSystemPromptDraft] = useState(DEFAULT_GAME_SYSTEM_PROMPT);
  const [gameSystemPromptEdited, setGameSystemPromptEdited] = useState(false);
  const [language, setLanguage] = useState("English");
  const [autoTranslate, setAutoTranslate] = useState(chatMetadata?.autoTranslate === true);
  const [translationLanguage, setTranslationLanguage] = useState(() =>
    typeof chatMetadata?.translationOutputTargetLang === "string"
      ? chatMetadata.translationOutputTargetLang
      : typeof chatMetadata?.translationTargetLang === "string"
        ? chatMetadata.translationTargetLang
        : "en",
  );
  const [startMuted, setStartMuted] = useState(false);
  const [adjustGameAssetsOpen, setAdjustGameAssetsOpen] = useState(false);
  const [draftSpatialMap, setDraftSpatialMap] = useState(false);
  const [manualSpatialMap, setManualSpatialMap] = useState(false);
  const [templateSpatialMap, setTemplateSpatialMap] = useState(false);
  const [worldSpatialMap, setWorldSpatialMap] = useState(false);
  const [spatialTemplatePickerOpen, setSpatialTemplatePickerOpen] = useState(false);
  const [spatialTemplateSelection, setSpatialTemplateSelection] = useState<CapabilitySetupSelection | null>(null);
  const [spatialMapDraftSize, setSpatialMapDraftSize] = useState<SpatialMapDraftSize>("medium");
  const [spatialMapTargetLocationCount, setSpatialMapTargetLocationCount] = useState(16);
  const [spatialMapTargetLocationCountInput, setSpatialMapTargetLocationCountInput] = useState("16");
  const [spatialMapGroundingMode, setSpatialMapGroundingMode] = useState<SpatialMapGroundingMode>("setup");
  const [spatialMapInstructions, setSpatialMapInstructions] = useState("");
  const [expandedLearnedOptions, setExpandedLearnedOptions] = useState<Record<LearnedOptionGroup, boolean>>({
    genres: false,
    tones: false,
    settings: false,
    goals: false,
    preferences: false,
  });
  const [importedSetupNotice, setImportedSetupNotice] = useState<string | null>(null);
  // Whether this page started from the saved "Save as default" setup: the button then offers "Reset defaults".
  const [defaultsApplied, setDefaultsApplied] = useState(false);
  const setupImportInputRef = useRef<HTMLInputElement>(null);
  const ovImportInputRef = useRef<HTMLInputElement>(null);
  // New layout: setup is the page in the game's own tab, not a stepper window.
  const pageMode = useOverhaulLook();
  const pendingImportedGenerationParametersRef = useRef<Partial<EditableGenerationParameters> | null>(null);
  const importedGenerationParametersRef = useRef<Partial<GenerationParameters> | null>(null);
  const importedArtStyleSettingsRef = useRef<Pick<
    GameSetupConfig,
    "artStylePrompt" | "generatedArtStylePrompt" | "useCampaignArtStyle" | "imageStyleProfileId"
  > | null>(null);

  const sidecarStatus = useSidecarStore((s) => s.status);
  const sidecarConfig = useSidecarStore((s) => s.config);
  const learnedGameSetupOptions = useUIStore((s) => s.learnedGameSetupOptions);
  const rememberGameSetupOptions = useUIStore((s) => s.rememberGameSetupOptions);
  const forgetGameSetupOption = useUIStore((s) => s.forgetGameSetupOption);
  const openRightPanel = useUIStore((s) => s.openRightPanel);
  const openAgentCatalog = useUIStore((s) => s.openAgentCatalog);
  const openModal = useUIStore((s) => s.openModal);
  const sidecarAvailable = !!sidecarConfig.modelPath && sidecarStatus !== "not_downloaded";

  // Fetch sidecar status on mount so the dropdown is populated without visiting Connections first
  useEffect(() => {
    useSidecarStore.getState().fetchStatus();
  }, []);

  useEffect(() => {
    if (!isLoading) {
      setGenerationElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const updateElapsed = () => setGenerationElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    updateElapsed();
    const interval = window.setInterval(updateElapsed, 1_000);
    return () => window.clearInterval(interval);
  }, [isLoading]);

  // Once status loads, sync the local toggle with the persisted config
  useEffect(() => {
    if (sidecarAvailable) {
      setUseLocalScene(sidecarConfig.useForGameScene);
    }
  }, [sidecarAvailable, sidecarConfig.useForGameScene]);

  // "local" = sidecar, a connection id = API connection, null = skip
  const sceneModelValue = useLocalScene && sidecarAvailable ? "local" : sceneConnectionId;

  const { data: connectionsList, isLoading: connectionsLoading } = useConnections();
  const { data: promptPresetsList, isLoading: promptPresetsLoading } = usePresets();
  const { data: defaultPreset } = useDefaultPreset();
  const { data: personasList, isLoading: personasLoading } = usePersonas();
  const { data: selectedPersona } = usePersona(personaId, { inChat: true });
  const { data: characterGroupsList } = useCharacterGroups();
  const { data: lorebooksList, isLoading: lorebooksLoading } = useLorebooks();
  const { data: installedAgentManifests = [], isLoading: installedAgentsLoading } = useCapabilityAgentRegistry();
  const installedAgentIds = useMemo(
    () => new Set(installedAgentManifests.map((agent) => agent.id)),
    [installedAgentManifests],
  );
  const eligibleBooks = useMemo(
    () =>
      (lorebooksList ?? []).filter(
        (book) =>
          book.enabled &&
          !(Array.isArray(chatMetadata?.excludedLorebookIds) && chatMetadata.excludedLorebookIds.includes(book.id)) &&
          !(
            chatMetadata?.gameLorebookKeeperEnabled !== true &&
            (book.sourceAgentId === "game-lorebook-keeper" || book.id === chatMetadata?.gameLorebookKeeperLorebookId)
          ),
      ),
    [lorebooksList, chatMetadata],
  );
  const eligibleBookIds = useMemo(() => new Set(eligibleBooks.map((book) => book.id)), [eligibleBooks]);
  const entryOverrides = (chatMetadata?.entryStateOverrides ?? chatMetadata?.lorebookEntryStateOverrides) as
    Record<string, { enabled?: boolean }> | undefined;
  const isUsableSetupEntry = useCallback(
    (entry: EligibleLorebookEntry) =>
      entry.enabled && eligibleBookIds.has(entry.lorebookId) && entryOverrides?.[entry.id]?.enabled !== false,
    [eligibleBookIds, entryOverrides],
  );
  // Picks are checked by id (#9645): no book is read just because an entry might be in it. Entries picked
  // here from an opened book count at once; picks from a file or an earlier setup wait for the check.
  const [pickedSetupEntries, setPickedSetupEntries] = useState<Record<string, EligibleLorebookEntry>>({});
  const entryQuery = useEligibleLorebookEntries(activeLorebookEntryIds);
  const importedEntryQuery = useEligibleLorebookEntries(importedLorebookEntryIds ?? []);
  // Once the check for exactly these picks has answered, its answer alone decides: an entry it left out
  // (an off folder, say) is not brought back from an opened book. Until then, picks made here stand in.
  const entryCheckAnswered = entryQuery.isSuccess && !entryQuery.isPlaceholderData;
  // An entry the answered check left out is forgotten as a local pick too, so a later pick (whose check is
  // still pending) can't bring it back from the opened book's copy.
  useEffect(() => {
    if (!entryCheckAnswered) return;
    const asked = new Set(activeLorebookEntryIds);
    const allowed = new Set((entryQuery.data ?? []).map((entry) => entry.id));
    setPickedSetupEntries((known) => {
      const rejected = Object.keys(known).filter((id) => asked.has(id) && !allowed.has(id));
      if (rejected.length === 0) return known;
      const next = { ...known };
      for (const id of rejected) delete next[id];
      return next;
    });
  }, [entryCheckAnswered, entryQuery.data, activeLorebookEntryIds]);
  const usableSetupEntries = useMemo(() => {
    const byId = new Map<string, EligibleLorebookEntry>();
    const known = entryCheckAnswered
      ? (entryQuery.data ?? [])
      : [...(entryQuery.data ?? []), ...Object.values(pickedSetupEntries)];
    for (const entry of known) {
      if (isUsableSetupEntry(entry)) byId.set(entry.id, entry);
    }
    return byId;
  }, [entryCheckAnswered, entryQuery.data, pickedSetupEntries, isUsableSetupEntry]);
  const selectedSetupEntries = useMemo(
    () =>
      [...new Set(activeLorebookEntryIds)]
        .map((id) => usableSetupEntries.get(id))
        .filter((entry): entry is EligibleLorebookEntry => Boolean(entry))
        .slice(0, SETUP_LORE_ENTRY_LIMIT),
    [activeLorebookEntryIds, usableSetupEntries],
  );
  const selectedEntryIds = selectedSetupEntries.map((entry) => entry.id);
  // Known when every pick was picked here, or the check for exactly these picks has answered. A book
  // list still loading would read every pick as gone, so it waits for that too.
  const eligibleEntries =
    lorebooksList !== undefined && (activeLorebookEntryIds.every((id) => pickedSetupEntries[id]) || entryCheckAnswered)
      ? selectedSetupEntries
      : undefined;
  // Imported picks are dropped silently when the entry no longer exists on this machine. The count is
  // taken only once the check for them has answered, so a pending or failed check never reports them gone.
  const missingImportedEntryCount =
    importedLorebookEntryIds?.length &&
    importedEntryQuery.isSuccess &&
    !importedEntryQuery.isPlaceholderData &&
    lorebooksList !== undefined
      ? new Set(
          importedLorebookEntryIds.filter((id) => {
            const entry = importedEntryQuery.data?.find((candidate) => candidate.id === id);
            return !entry || !isUsableSetupEntry(entry);
          }),
        ).size
      : 0;
  const pickSetupEntry = useCallback((entry: EligibleLorebookEntry) => {
    setPickedSetupEntries((known) => ({ ...known, [entry.id]: entry }));
    setActiveLorebookEntryIds((ids) => (ids.includes(entry.id) ? ids : [...ids, entry.id]));
  }, []);
  const unpickSetupEntry = useCallback((entryId: string) => {
    setActiveLorebookEntryIds((ids) => ids.filter((id) => id !== entryId));
  }, []);
  const hasInstalledAgents = installedAgentIds.size > 0;
  const hierarchicalMapsInstalled =
    installedAgentIds.has("hierarchical-maps") && !experienceSetup && !multiplayerPlayers;
  const musicDjInstalled = installedAgentIds.has("spotify");
  const lorebookKeeperInstalled = installedAgentIds.has("lorebook-keeper");
  const illustratorInstalled = installedAgentIds.has("illustrator");
  const spotifyPlaylistsQuery = useQuery({
    queryKey: spotifyKeys.playlists(50),
    queryFn: () =>
      api.get<{
        playlists: Array<{
          id: string;
          name: string;
          uri: string;
          trackCount: number | null;
          owned: boolean | null;
        }>;
      }>("/spotify/playlists?limit=50"),
    enabled: musicDjInstalled && enableSpotifyDj && gameSpotifySourceType === "playlist",
    staleTime: 60_000,
    retry: false,
  });

  const connections = useMemo(() => (connectionsList as WizardConnection[]) ?? [], [connectionsList]);
  // GM and scene-helper pickers offer language connections only; media
  // connections have their own dedicated pickers further into the wizard.
  const languageConnections = useMemo(() => filterLanguageGenerationConnections(connections), [connections]);
  const selectedGmConnection = useMemo(
    () => connections.find((connection) => connection.id === gmConnectionId) ?? null,
    [connections, gmConnectionId],
  );
  const gmModelCapabilities = useModelParameterCapabilities(customizeParameters ? selectedGmConnection : null);
  const gmParameterDefaults = useMemo(
    () =>
      getEditableGenerationParameters(
        ROLEPLAY_PARAMETER_DEFAULTS,
        selectedGmConnection?.defaultParameters,
        selectedGmConnection?.provider,
      ),
    [selectedGmConnection?.defaultParameters, selectedGmConnection?.provider],
  );
  const imageConnections = useMemo(() => connections.filter((c) => c.provider === "image_generation"), [connections]);
  const videoConnections = useMemo(() => connections.filter((c) => c.provider === "video_generation"), [connections]);
  // Quarantined (review-required) imports are refused by the server's
  // resolution, so they must not be offered or previewed here either.
  const audioConnections = useMemo(() => filterAudioGenerationConnections(connections), [connections]);
  const preferredImageConnectionId = useMemo(() => getPreferredConnectionId(imageConnections), [imageConnections]);
  // "Use default" previews the runtime resolution (category default, else its
  // fallback), extended by a first-connection convenience step. When the
  // preview relied on that extra step, buildSetupConfig PINS the previewed
  // row's id into the game so runtime resolution agrees with what this screen
  // showed — the server and GameSurface never pick "first audio row" on
  // their own.
  const audioCategoryDefaultId = useMemo(
    () =>
      audioConnections.find((connection) => isConnectionFlagTrue(connection.defaultForAgents))?.id ??
      audioConnections.find((connection) => isConnectionFlagTrue(connection.fallbackForAgents))?.id ??
      null,
    [audioConnections],
  );
  const preferredAudioConnectionId = audioCategoryDefaultId ?? audioConnections[0]?.id ?? null;
  const resolvedAudioConnection = useMemo(
    () =>
      audioConnections.find((connection) =>
        matchesAudioGenerationConnectionId(connection, audioConnectionId ?? preferredAudioConnectionId),
      ) ?? null,
    [audioConnections, audioConnectionId, preferredAudioConnectionId],
  );
  const audioConnectionSupportsSfx =
    resolvedAudioConnection != null && audioConnectionSupportsGeneration(resolvedAudioConnection, "sfx");
  const audioConnectionSupportsMusic =
    resolvedAudioConnection != null && audioConnectionSupportsGeneration(resolvedAudioConnection, "music");
  const promptPresets = useMemo(
    () =>
      (promptPresetsList as Array<{
        id: string;
        name: string;
        gamePrompt?: string;
        gameStorySettings?: string;
        isDefault?: boolean | string;
      }>) ?? [],
    [promptPresetsList],
  );
  const selectedPromptPreset = useMemo(
    () => promptPresets.find((preset) => preset.id === promptPresetId) ?? null,
    [promptPresetId, promptPresets],
  );
  const selectedPromptPresetName = useMemo(() => selectedPromptPreset?.name ?? null, [selectedPromptPreset]);
  const effectiveGameSystemPrompt = useMemo(
    () =>
      gamePresentation === "anime"
        ? ANIME_GAME_SYSTEM_PROMPT
        : selectedPromptPreset?.gamePrompt?.trim() || DEFAULT_GAME_SYSTEM_PROMPT,
    [gamePresentation, selectedPromptPreset?.gamePrompt],
  );
  const personas = useMemo(() => withChatPersona(personasList, selectedPersona), [personasList, selectedPersona]);
  const characterFolders = useMemo(
    () =>
      ((characterGroupsList ?? []) as CharacterGroup[]).map((group) => ({
        ...group,
        characterIds: parseCharacterFolderIds(group.characterIds),
      })),
    [characterGroupsList],
  );
  // A folder adds what it and its subfolders hold (#10402); the choice lists them in tree order, named by their path.
  const characterFolderChoices = useMemo(() => {
    const byId = new Map(characterFolders.map((folder) => [folder.id, folder]));
    return folderMoveOptions(characterFolders).map((option) => ({
      ...option,
      characterIds: [
        ...new Set(
          [...withFolderDescendants(characterFolders, [option.id])].flatMap((id) => byId.get(id)?.characterIds ?? []),
        ),
      ],
    }));
  }, [characterFolders]);
  const validCharacterIds = useMemo(() => new Set(characters.map((character) => character.id)), [characters]);

  const lorebooks = useMemo(
    () => (lorebooksList as Array<{ id: string; name: string; enabled?: boolean }>) ?? [],
    [lorebooksList],
  );
  // An import resolves its ruleset against what is installed, so a list that is still loading must
  // not read as "nothing installed" and drop a ruleset this install does have.
  const setupImportResourcesReady =
    !connectionsLoading &&
    !promptPresetsLoading &&
    !personasLoading &&
    !lorebooksLoading &&
    !experiencesLoading &&
    !rulesetsLoading &&
    // The policy decides whether an imported ruleset is on the list the import resolves against.
    !agentImportPolicyLoading;

  const availableLorebooks = useMemo(
    () =>
      lorebooks
        .filter((lb) => !activeLorebookIds.includes(lb.id))
        .filter((lb) => lb.name.toLowerCase().includes(lbSearch.toLowerCase())),
    [lorebooks, activeLorebookIds, lbSearch],
  );

  const toggleLorebook = useCallback((lbId: string) => {
    setActiveLorebookIds((prev) => (prev.includes(lbId) ? prev.filter((id) => id !== lbId) : [...prev, lbId]));
  }, []);

  useEffect(() => {
    if (activeLorebookIds.length > 0 || spatialMapGroundingMode === "setup") return;
    setSpatialMapGroundingMode("setup");
  }, [activeLorebookIds.length, spatialMapGroundingMode]);

  const steps = GAME_SETUP_STEPS;
  const currentStep = steps[step] ?? steps[0]!;
  // Cancel or Esc on a new game the player already typed or stepped into asks first, the same way
  // every time (user panel 2, N5: Esc dropped a typed name without asking while Cancel asked).
  const gameNameRef = useRef(gameName);
  gameNameRef.current = gameName;
  /** Set once the draft is discarded, so leaving doesn't write it back. */
  const skipDraftSaveRef = useRef(false);
  const stepRef = useRef(step);
  stepRef.current = step;
  // The page has no steps: it counts what was typed or picked instead.
  const draftHasInput = () =>
    isNewGame &&
    (gameNameRef.current.trim().length > 0 ||
      (pageMode
        ? setting.trim().length > 0 ||
          genresChosenRef.current ||
          tones.join("\n") !== "Heroic" ||
          partyCharacterIds.length > initialPartyCharacterIds.length ||
          (playerGoals.trim().length > 0 && playerGoals !== rememberedSetupText.playerGoals) ||
          activeLorebookIds.length > 0
        : stepRef.current > 0));
  const draftHasInputRef = useRef(draftHasInput);
  draftHasInputRef.current = draftHasInput;
  // Leaving by any other route (Ctrl+K, a tab, Home) asks this wizard whether there is work to keep.
  useEffect(() => registerSetupInputProbe(activeChatId, () => draftHasInputRef.current()), [activeChatId]);
  // The page picks the Main model, as a new Conversation or Roleplay does, or the only text model there is, so a
  // setup can start at once (QC panel 6, p11-07). Still `required`: with several models and no Main, nothing is
  // picked for the player (a weak model makes a poor world).
  const gmPreselectedRef = useRef(false);
  useEffect(() => {
    if (!pageMode || !isNewGame || gmPreselectedRef.current || connectionsLoading) return;
    gmPreselectedRef.current = true;
    if (gmConnectionId) return;
    const main = languageConnections.find(
      (connection) => connection.isDefault === true || connection.isDefault === "true",
    );
    const only = languageConnections.length === 1 ? languageConnections[0] : undefined;
    if (main ?? only) setGmConnectionId((main ?? only)!.id);
  }, [pageMode, isNewGame, connectionsLoading, gmConnectionId, languageConnections]);
  const cancelSetup = useCallback(async () => {
    if (draftHasInputRef.current()) {
      // One question for every way out (user panel 3, PG4/PN1): dismissing it keeps setting up.
      const choice = await askLeaveSetup("game");
      if (choice === "continue") return;
      if (choice === "later") {
        saveSetupDraftRef.current();
        onCancel("later");
        return;
      }
      skipDraftSaveRef.current = true;
      try {
        localStorage.removeItem(gameSetupDraftKey(activeChatId));
      } catch {
        /* nothing kept */
      }
      onCancel(true);
      return;
    }
    onCancel();
  }, [activeChatId, onCancel]);
  // Phone and tablet in portrait: Safari's back and the edge swipe leave the page the way × does, through the
  // same "Leave game setup?" question; "Keep setting up" stays (the back entry is put back).
  const mobileShell = useOverhaulStore((state) => state.enabled && !state.desktop);
  useBackDismiss(pageMode && mobileShell && !isLoading, () => void cancelSetup());
  // Esc leaves like Cancel. A picker, menu or dialog open on top handles Esc itself.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || isLoading) return;
      // A question already open over the wizard (the leave question itself) answers its own Esc.
      if (useDialogStore.getState().dialog) return;
      // The same Esc may have just closed that question (its own listener runs first): only a key pressed
      // in the wizard, or with nothing focused, leaves it.
      const target = event.target as Element | null;
      if (
        target &&
        target !== document.body &&
        target !== document.documentElement &&
        !target.closest?.('[data-component="GameSetupWizard"]')
      )
        return;
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"], [role="menu"], [role="listbox"]');
      if (dialogs.length > 1 || (dialogs.length === 1 && !dialogs[0]?.matches('[data-component="GameSetupWizard"]')))
        return;
      event.preventDefault();
      void cancelSetup();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLoading, cancelSetup]);

  // A failed Create world brings the player back to the GM step with their choices, not to step 1.
  // On the page, Create world is in the Start bar: it takes the focus, with the reason shown above the bar.
  useEffect(() => {
    if (!setupFailed) return;
    if (!pageMode) {
      setStep(steps.length - 1);
      return;
    }
    const start = document.querySelector<HTMLElement>('[data-setup-page="game"] [data-setup-start]');
    start?.scrollIntoView?.({ block: "nearest" });
    start?.focus({ preventScroll: true });
  }, [setupFailed, steps.length, pageMode]);
  const learnedGenres = useMemo(
    () => filterLearnedOptions(learnedGameSetupOptions?.genres, [...GENRES, ...genres]),
    [genres, learnedGameSetupOptions?.genres],
  );
  const learnedTones = useMemo(
    () => filterLearnedOptions(learnedGameSetupOptions?.tones, [...TONES, ...tones]),
    [learnedGameSetupOptions?.tones, tones],
  );
  const suggestionText = useCallback(
    (keys: string[]) => [SURPRISE_SUGGESTION, ...keys.map((key) => localizeUi(key))],
    [localizeUi],
  );
  // The ideas follow the picked setting kit, else the first chosen genre that has starter ideas: Fantasy offered
  // cyberpunk and sci-fi settings (QC panel 6, p8-07).
  const suggestionKitId = overworldChosen ? effectiveWorldKit?.id : setupSuggestionKitForGenres(genres);
  const settingSuggestions = suggestionText(setupSuggestionKeys("setting", suggestionKitId, suggestionOffset));
  const goalSuggestions = suggestionText(setupSuggestionKeys("goal", suggestionKitId, suggestionOffset));
  const allSettingSuggestions = useMemo(() => suggestionText(allSetupSuggestionKeys("setting")), [suggestionText]);
  const allGoalSuggestions = useMemo(() => suggestionText(allSetupSuggestionKeys("goal")), [suggestionText]);
  const learnedSettings = useMemo(
    () => filterLearnedOptions(learnedGameSetupOptions?.settings, [...allSettingSuggestions, setting]),
    [learnedGameSetupOptions?.settings, setting, allSettingSuggestions],
  );
  const learnedGoals = useMemo(
    () => filterLearnedOptions(learnedGameSetupOptions?.goals, [...allGoalSuggestions, playerGoals]),
    [learnedGameSetupOptions?.goals, playerGoals, allGoalSuggestions],
  );
  const preferenceSuggestions = useMemo(() => PREFERENCE_SUGGESTION_KEYS.map((key) => localizeUi(key)), [localizeUi]);
  const learnedPreferences = useMemo(
    () => filterLearnedOptions(learnedGameSetupOptions?.preferences, [...preferenceSuggestions, preferences]),
    [learnedGameSetupOptions?.preferences, preferenceSuggestions, preferences],
  );

  const toggleLearnedOptions = (group: LearnedOptionGroup) => {
    setExpandedLearnedOptions((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const toggleGenre = (g: string) => {
    genresChosenRef.current = true;
    setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  // A picked starter kit brings its genre while the player has not chosen one.
  const chooseWorldKit = (kit: WorldKitInput | null) => {
    kitChosenRef.current = true;
    setWorldKit(kit);
    const genre = kit ? SETTING_GENRE[kit.id] : undefined;
    if (genre && !genresChosenRef.current) setGenres([genre]);
  };

  // On the Overworld a world needs a kit: until the player picks one, the starter kit of the first chosen
  // genre that has one (High Fantasy otherwise), and a world rolled for it, so the game always has one.
  const genreKitId = useMemo(() => {
    const genre = genres.find((each) => Object.values(SETTING_GENRE).includes(each));
    return Object.entries(SETTING_GENRE).find(([, each]) => each === genre)?.[0] ?? WORLD_STARTER_KITS[0]?.id;
  }, [genres]);
  useEffect(() => {
    if (!isNewGame || mapPack || gameStyle !== "overworld" || kitChosenRef.current) return;
    if (worldKit?.id === genreKitId) return;
    setWorldKit(WORLD_STARTER_KITS.find((kit) => kit.id === genreKitId) ?? null);
  }, [isNewGame, mapPack, gameStyle, genreKitId, worldKit?.id]);
  useEffect(() => {
    if (isNewGame && !mapPack && gameStyle === "overworld" && checkedWorldKit?.ok && !worldDraft) {
      setWorldDraft(newWorldDraft());
    }
  }, [isNewGame, mapPack, gameStyle, checkedWorldKit?.ok, worldDraft]);

  const addCustomGenre = () => {
    const trimmed = customGenre.trim();
    if (trimmed && !genres.includes(trimmed)) {
      genresChosenRef.current = true;
      setGenres((prev) => [...prev, trimmed]);
    }
    setCustomGenre("");
  };

  const toggleTone = (t: string) => {
    setTones((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const addCustomTone = () => {
    const trimmed = customTone.trim();
    if (trimmed && !tones.includes(trimmed)) {
      setTones((prev) => [...prev, trimmed]);
    }
    setCustomTone("");
  };

  const addPartyMembersFromFolder = useCallback(
    (folderId: string) => {
      const folder = characterFolderChoices.find((entry) => entry.id === folderId);
      if (!folder) return;
      const folderCharacterIds = folder.characterIds.filter((id) => validCharacterIds.has(id) && id !== gmCharacterId);
      setPartyCharacterIds((prev) => {
        const next = [...prev];
        for (const id of folderCharacterIds) {
          if (!next.includes(id)) next.push(id);
        }
        return next;
      });
      setPartyFolderId("");
    },
    [characterFolderChoices, gmCharacterId, validCharacterIds],
  );

  const applySuggestion = useCallback((setter: (v: string) => void, value: string) => {
    if (value === SURPRISE_SUGGESTION) {
      setter(SURPRISE_SETUP_TEXT);
    } else {
      setter(value);
    }
  }, []);

  useEffect(() => {
    const importedParameters = pendingImportedGenerationParametersRef.current;
    if (importedParameters) {
      if (!gmConnectionId) return;
      pendingImportedGenerationParametersRef.current = null;
      setGenerationParameters(getEditableGenerationParameters(gmParameterDefaults, importedParameters));
      return;
    }
    setGenerationParameters(gmParameterDefaults);
  }, [gmConnectionId, gmParameterDefaults]);

  useEffect(() => {
    if (enableSpriteGeneration && !imageConnectionId && preferredImageConnectionId) {
      setImageConnectionId(preferredImageConnectionId);
    }
  }, [enableSpriteGeneration, imageConnectionId, preferredImageConnectionId]);

  // A preset that carries story settings brings its style and violence, and adds its boundaries to
  // the ones already written here.
  const applyPresetStorySettings = useCallback((stored: unknown) => {
    const carried = parseGamePresetStorySettings(stored);
    if (!carried) return;
    setStoryStyle(carried.storyStyle);
    setViolence(carried.violence);
    setContentBoundaries((current) => mergeGameContentBoundaries(current, carried.contentBoundaries));
  }, []);

  useEffect(() => {
    if (!promptPresetTouched && !promptPresetId && defaultPreset?.id) {
      setPromptPresetId(defaultPreset.id);
      applyPresetStorySettings((defaultPreset as { gameStorySettings?: unknown }).gameStorySettings);
    }
  }, [applyPresetStorySettings, defaultPreset, promptPresetId, promptPresetTouched]);

  useEffect(() => {
    if (!gameSystemPromptEdited) {
      setGameSystemPromptDraft(effectiveGameSystemPrompt);
    }
  }, [effectiveGameSystemPrompt, gameSystemPromptEdited]);

  useEffect(() => {
    if (installedAgentsLoading) return;
    if (!hierarchicalMapsInstalled) {
      setDraftSpatialMap(false);
      setManualSpatialMap(false);
      setTemplateSpatialMap(false);
      setWorldSpatialMap(false);
      setSpatialTemplateSelection(null);
      setSpatialTemplatePickerOpen(false);
    }
    if (!musicDjInstalled) setEnableSpotifyDj(false);
    if (!lorebookKeeperInstalled) setEnableLorebookKeeper(false);
    if (!illustratorInstalled) {
      setEnableSpriteGeneration(false);
    }
  }, [
    hierarchicalMapsInstalled,
    illustratorInstalled,
    installedAgentsLoading,
    lorebookKeeperInstalled,
    musicDjInstalled,
  ]);

  const handleSpatialTemplateSelected = useCallback((selection: unknown) => {
    const candidate =
      selection && typeof selection === "object" && !Array.isArray(selection)
        ? (selection as Record<string, unknown>)
        : null;
    const kind = normalizeCapabilitySetupSelectionKind(candidate);
    if (
      !candidate ||
      !kind ||
      typeof candidate.id !== "string" ||
      !candidate.id.trim() ||
      typeof candidate.label !== "string" ||
      !candidate.label.trim() ||
      !("payload" in candidate)
    ) {
      toast.error(localizeUi("ui.game.gamesetupwizard.theSelectedSavedMapCouldNotBeRead"));
      return;
    }
    setSpatialTemplateSelection({
      kind,
      id: candidate.id,
      label: candidate.label,
      payload: candidate.payload,
    });
    setTemplateSpatialMap(true);
    setDraftSpatialMap(false);
    setManualSpatialMap(false);
    setWorldSpatialMap(false);
    setSpatialTemplatePickerOpen(false);
  }, []);

  const handlePromptPresetChange = useCallback(
    (presetId: string | null) => {
      setPromptPresetTouched(true);
      setPromptPresetId(presetId);
      if (presetId) {
        applyPresetStorySettings(promptPresets.find((preset) => preset.id === presetId)?.gameStorySettings);
      }
    },
    [applyPresetStorySettings, promptPresets],
  );

  const spatialMapTargetLocationCountValid =
    normalizeSpatialMapTargetLocationCount(spatialMapTargetLocationCountInput) !== null;
  // A kit or a world that does not hold together is never quietly left out of a downloaded setup.
  // An intro the server would refuse (1.339): fixed before the game starts or its setup is saved.
  const introProblem = gameIntroProblem(gameIntro);
  // Picked lore entries are checked first too, so a pending or failed check never drops them from the file.
  const setupDownloadBlocked =
    Boolean(checkedWorldKit && !checkedWorldKit.ok) ||
    Boolean(checkedWorld && !checkedWorld.ok) ||
    !!introProblem ||
    (activeLorebookEntryIds.length > 0 && !eligibleEntries);
  const canStart =
    (!multiplayerPlayers || multiplayerPlayers.every((player) => player.personaName?.trim())) &&
    !experienceSeedInvalid &&
    !introProblem &&
    !mapPackUnreadable &&
    !mapPackPending &&
    !(checkedWorldKit && !checkedWorldKit.ok) &&
    !(checkedWorld && !checkedWorld.ok) &&
    (!activeLorebookEntryIds.length || Boolean(eligibleEntries)) &&
    !!gmConnectionId &&
    (!enableAgents || !hierarchicalMapsInstalled || !draftSpatialMap || spatialMapTargetLocationCountValid);
  const canStartMessage = multiplayerPlayers?.some((player) => !player.personaName?.trim())
    ? localizeUi("multiplayer.game.missingPersona")
    : experienceSeedInvalid
      ? localizeUi("game.experienceSetup.invalidSeed", { max: MAX_EXPERIENCE_SEED })
      : introProblem
        ? localizeUi(`game.intro.${introProblem}`)
        : mapPackUnreadable
          ? localizeUi("game.mapPack.fixBeforeStart")
          : mapPackPending
            ? localizeUi("game.mapPack.loading")
            : checkedWorldKit && !checkedWorldKit.ok
              ? localizeUi("game.worldKit.setup.fixBeforeStart")
              : checkedWorld && !checkedWorld.ok
                ? localizeUi("game.world.setup.fixBeforeStart")
                : activeLorebookEntryIds.length && !eligibleEntries
                  ? localizeUi(
                      entryQuery.isError && !entryQuery.isFetching ? "game.setupLore.error" : "game.setupLore.loading",
                    )
                  : !gmConnectionId
                    ? localizeUi("ui.game.gamesetupwizard.selectAConnectionOnTheFirstStepBeforeStarting")
                    : !spatialMapTargetLocationCountValid &&
                        enableAgents &&
                        hierarchicalMapsInstalled &&
                        draftSpatialMap
                      ? localizeUi("ui.game.gamesetupwizard.chooseAnyWholeNumberFrom1ToValue1Places", {
                          value1: SPATIAL_CUSTOM_TARGET_LOCATION_LIMIT,
                        })
                      : null;
  const normalizedLanguage = normalizeGameLanguage(language);
  // What the model writes a setting kit or a world's brief for: the World step's own choices.
  const worldWriteRequest = gmConnectionId
    ? {
        connectionId: gmConnectionId,
        genre: genres.join(", ") || "Fantasy",
        setting: setting || filledInGameSetting(genres),
        tone: tones.join(", ") || "Heroic",
        language: normalizedLanguage || undefined,
        // The world is written with the reasoning effort chosen here, as the game is.
        ...(customizeParameters
          ? { generationParameters: { ...(importedGenerationParametersRef.current ?? {}), ...generationParameters } }
          : {}),
      }
    : null;
  const illustratorEnabled = enableAgents && illustratorInstalled && enableSpriteGeneration;
  const musicDjEnabled = enableAgents && musicDjInstalled && enableSpotifyDj;
  const lorebookKeeperEnabled = enableAgents && lorebookKeeperInstalled && enableLorebookKeeper;

  const openDownloadAgents = useCallback(() => {
    onCancel();
    openRightPanel("agents");
    openAgentCatalog();
  }, [onCancel, openAgentCatalog, openRightPanel]);

  const toggleVisualGeneration = () => {
    const nextEnabled = !enableSpriteGeneration;
    setEnableSpriteGeneration(nextEnabled);
    if (nextEnabled && !imageConnectionId && preferredImageConnectionId) {
      setImageConnectionId(preferredImageConnectionId);
    }
  };

  const handleImportSetupFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || isLoading) return;

    try {
      if (!setupImportResourcesReady) {
        throw new Error(localizeUi("ui.game.gamesetupwizard.setupResourcesAreStillLoadingTryTheImport"));
      }
      if (file.size > GAME_SETUP_IMPORT_MAX_BYTES) {
        throw new Error(localizeUi("ui.game.gamesetupwizard.setupFileTooLarge"));
      }

      const shareFile = parseGameSetupShareFileJson(await file.text());
      const warnings = applySetupShareFile(shareFile, "import");
      const warningCount = warnings.length;
      setImportedSetupNotice(
        warningCount > 0
          ? localizeUi("ui.game.gamesetupwizard.setupLoadedWithWarnings", { name: file.name, count: warningCount })
          : localizeUi("ui.game.gamesetupwizard.setupLoaded", { name: file.name }),
      );
      toast.success(localizeUi("ui.game.gamesetupwizard.gameModeSetupImported"));
      if (warningCount > 0) {
        toast.warning(localizeUi("ui.game.gamesetupwizard.someLocalSelectionsCouldNotBeRestored"), {
          description: warnings.join(" "),
        });
      }
    } catch (error) {
      setImportedSetupNotice(null);
      toastError(error, localizeUi("ui.game.gamesetupwizard.couldNotImportThisGameModeSetupFile"));
    }
  };

  /** Fills every step from a setup snapshot (a shared file, or this game's own saved setup) and
   *  returns the selections this install could not restore. */
  const applySetupShareFile = (shareFile: GameSetupShareFile, source: "import" | "restore") => {
    const imported = resolveGameSetupImport(shareFile, {
      characters,
      connections,
      lorebooks,
      personas,
      promptPresets,
      experiencePackages: experiences,
      installedRulesets: rulesets,
      isNewGame,
    });
    const config = imported.config;
    setRulesetId(config.ruleset?.id ?? null);
    // A file with a kit is an Overworld game's; one without is Classic unless it says otherwise.
    setGameStyle(config.worldKit ? "overworld" : (config.gameStyle ?? "classic"));
    kitChosenRef.current = Boolean(config.worldKit);
    setWorldKit(config.worldKit ?? null);
    setWorldDraft(config.world ? worldDraftFromWorld(config.world, config.story, config.worldSnapshot) : null);
    // The layers the file chose, against the definition installed HERE: an id this version of the
    // ruleset no longer has is dropped rather than sent to a create call that would refuse it.
    const importedRuleset = rulesets.find((entry) => entry.definition.id === config.ruleset?.id);
    setRulesetLayerIds(
      importedRuleset ? restoredRulesetLayers(importedRuleset.definition, config.ruleset?.options) : [],
    );
    const sharedRuleset = shareFile.setup.config.ruleset;
    // Installed but left off the list means the import switch hid it, which needs a different
    // fix from the user than installing something. Only an answer that says "off" counts as off:
    // a policy that could not be read gets its own notice, not a wrong diagnosis.
    const hiddenFromList =
      sharedRuleset &&
      !rulesets.some((entry) => entry.definition.id === sharedRuleset.id) &&
      (installedRulesets ?? []).some((entry) => entry.definition.id === sharedRuleset.id);
    const droppedRulesetNotice = !hiddenFromList
      ? "game.ruleset.setup.unavailableImport"
      : agentImportPolicy?.enabled === false
        ? "game.ruleset.setup.importsOffImport"
        : "game.ruleset.setup.importPolicyUnknownImport";
    setRulesetImportNotice(
      sharedRuleset && !config.ruleset
        ? !isNewGame
          ? localizeUi("game.ruleset.setup.existingImport")
          : localizeUi(droppedRulesetNotice, { name: shareFile.setup.labels?.rulesetName ?? sharedRuleset.id })
        : null,
    );
    const importedExperience = experiences.find((item) => item.id === config.gameExperienceId);
    const importedSetup = importedExperience?.manifest.contributions?.gameSurface?.setup;
    const importedSeed = importedSetup?.seed
      ? parseExperienceSeed(config.experienceConfig?.[importedSetup.seed.key])
      : null;
    setExperienceId(isNewGame && importedExperience ? importedExperience.id : null);
    // A setup file without a usable Experience seed leaves the prefilled seed alone instead of blanking it.
    if (importedSeed !== null) setExperienceSeed(String(importedSeed));
    setExperienceImportNotice(
      shareFile.setup.config.gameExperienceId
        ? !isNewGame
          ? localizeUi("game.experienceSetup.existingImport")
          : !importedExperience
            ? localizeUi("game.experienceSetup.unavailableImport")
            : null
        : null,
    );
    const importedGenres = config.genre
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const importedTones = config.tone
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const importedStoryboardGamePrompt = config.gameGmPromptTemplateId === ANIME_GAME_PROMPT_TEMPLATE_ID;
    const importedPromptPreset = promptPresets.find((preset) => preset.id === config.promptPresetId) ?? null;
    const importedCustomPrompt = config.gameSystemPrompt?.trim() ?? "";
    const importedBasePrompt = importedStoryboardGamePrompt
      ? ANIME_GAME_SYSTEM_PROMPT
      : importedPromptPreset?.gamePrompt?.trim() || DEFAULT_GAME_SYSTEM_PROMPT;
    const importedWidgets = normalizeGameHudWidgets(config.customHudWidgets ?? []);
    const importedGenerationParameters = imported.effectiveGenerationParameters ?? config.generationParameters ?? null;
    const importedParameterOverrides = parseEditableGenerationParameters(importedGenerationParameters);
    const hasImportedGenerationParameters =
      importedGenerationParameters !== null && Object.keys(importedGenerationParameters).length > 0;
    const importedGmConnection = connections.find((connection) => connection.id === imported.gmConnectionId) ?? null;
    const importedGmDefaults = getEditableGenerationParameters(
      ROLEPLAY_PARAMETER_DEFAULTS,
      importedGmConnection?.defaultParameters,
      importedGmConnection?.provider,
    );

    setStep(0);
    setGameName(imported.gameName);
    genresChosenRef.current = true;
    setGenres(importedGenres.length > 0 ? importedGenres : ["Fantasy"]);
    setCustomGenre("");
    // A shared game whose Setting box was left empty carries only the stand-in: the box stays empty.
    setSetting(chosenGameSetting(config) ?? "");
    setTones(importedTones.length > 0 ? importedTones : ["Heroic"]);
    setCustomTone("");
    setDifficulty(
      DIFFICULTIES.find((d) => normalizeGameDifficulty(d) === normalizeGameDifficulty(config.difficulty)) ?? "Normal",
    );
    setCombatStyle(resolveCombatStyle(config.combatStyle));
    setGmBossControl(config.gmBossControl ?? true);
    setGmNamedControl(config.gmNamedControl ?? false);
    setCruelOpponents(config.cruelOpponents === true);
    setMarinaraClasses(config.marinaraClasses === true);
    setPermadeath(config.permadeath === true);
    setCompanionsOnTheirOwn(config.playerRunsCompanions !== true);
    setRating(config.rating);
    setRatingGuidelinesDraft(config.ratingGuidelines?.trim() ? config.ratingGuidelines : null);
    setStoryStyle(config.storyStyle === "gentle" ? "gentle" : "standard");
    setViolence(config.violence ?? null);
    setContentBoundaries(config.contentBoundaries ?? "");
    setLanguage(config.language?.trim() || "English");
    setAutoTranslate(config.autoTranslate === true);
    setTranslationLanguage(config.translationOutputTargetLang?.trim() || "en");
    setGmMode(config.gmMode);
    setDmFields(gameDmFieldsFromConfig(config as unknown as Record<string, unknown>));
    setGameIntro(config.gameIntro ?? null);
    setDmFields(gameDmFieldsFromConfig(config as unknown as Record<string, unknown>));
    setGmCharacterId(config.gmCharacterId ?? null);
    // Only this game's own snapshot can restore a voice. A pick or reset while the lists loaded wins.
    if (source === "restore" && !gmVoiceEdited.current) {
      setGmVoice(setupGmVoice(chatMetadata?.gameGmVoice, shareFile.setup.config.gmVoice));
    }
    setPartyCharacterIds(config.partyCharacterIds);
    setPersonaId(config.personaId ?? null);
    setPlayerGoals(config.playerGoals);
    setPreferences(imported.preferences);
    setPartyFolderId("");
    setGmConnectionId(imported.gmConnectionId);
    setCustomizeParameters(hasImportedGenerationParameters);
    setGenerationParameters(getEditableGenerationParameters(importedGmDefaults, importedParameterOverrides));
    importedGenerationParametersRef.current = importedGenerationParameters;
    pendingImportedGenerationParametersRef.current =
      importedParameterOverrides && (imported.gmConnectionId === null || imported.gmConnectionId !== gmConnectionId)
        ? importedParameterOverrides
        : null;
    importedArtStyleSettingsRef.current = {
      artStylePrompt: config.artStylePrompt,
      generatedArtStylePrompt: config.generatedArtStylePrompt,
      useCampaignArtStyle: config.useCampaignArtStyle,
      imageStyleProfileId: config.imageStyleProfileId,
    };
    setUseLocalScene(
      sidecarAvailable && !config.sceneConnectionId && shareFile.setup.connections?.scene?.provider === "local",
    );
    setSceneConnectionId(config.sceneConnectionId ?? null);

    const visualGenerationEnabled =
      config.enableSpriteGeneration === true ||
      config.gameStoryboardAutoIllustrationsEnabled === true ||
      config.gameStoryboardAutoGenerationEnabled === true;
    setEnableAgents(
      config.enableAgents === true ||
        visualGenerationEnabled ||
        config.enableSpotifyDj === true ||
        config.enableLorebookKeeper === true ||
        config.gameWorldMapMode === "hierarchical" ||
        Boolean(config.spatialMapInstructions?.trim()),
    );
    setEnableQuickTimeEvents(config.enableQuickTimeEvents !== false);
    setEnableSpriteGeneration(visualGenerationEnabled);
    setGameImageDynamicPromptEnabled(config.gameImageDynamicPromptEnabled === true);
    setImageConnectionId(config.imageConnectionId ?? null);
    setVideoConnectionId(config.videoConnectionId ?? null);
    setAudioConnectionId(config.audioConnectionId ?? null);
    setEnableGameSoundEffects(config.enableGameSoundEffects !== false);
    setEnableGameMusic(config.enableGameMusic !== false);
    setActiveLorebookIds(config.activeLorebookIds ?? []);
    setActiveLorebookEntryIds(config.activeLorebookEntryIds ?? []);
    setImportedLorebookEntryIds(config.activeLorebookEntryIds?.length ? config.activeLorebookEntryIds : null);
    setLbSearch("");
    setEnableCustomWidgets(config.enableCustomWidgets !== false);
    setManualWidgetSetupEnabled(importedWidgets.length > 0);
    setCustomHudWidgets(
      importedWidgets.length > 0
        ? importedWidgets
        : normalizeGameHudWidgets([createDefaultGameHudWidget("progress_bar", [])]),
    );
    setEnableSpotifyDj(config.enableSpotifyDj === true);
    setGameSpotifySourceType(normalizeSpotifySourceType(config.spotifySourceType));
    setGameSpotifyPlaylistId(config.spotifyPlaylistId?.trim() || "");
    setGameSpotifyPlaylistName(config.spotifyPlaylistName?.trim() || "");
    setGameSpotifyArtist(config.spotifyArtist?.trim() || "");
    setEnableLorebookKeeper(config.enableLorebookKeeper === true);
    setPromptPresetTouched(true);
    setPromptPresetId(config.promptPresetId ?? null);
    setGamePresentation(importedStoryboardGamePrompt ? "anime" : "standard");
    setCustomGamePromptEnabled(Boolean(importedCustomPrompt));
    setGameSystemPromptDraft(importedCustomPrompt || importedBasePrompt);
    setGameSystemPromptEdited(Boolean(importedCustomPrompt));
    setGameSpecialInstructions(config.gameSpecialInstructions?.trim() || "");
    const importedSpatialMapInstructions = config.spatialMapInstructions?.trim() || "";
    const importedSpatialMapDraftOptions = resolveGameSpatialMapDraftOptions(
      config.spatialMapDraftSize,
      config.spatialMapTargetLocationCount,
    );
    setDraftSpatialMap(
      hierarchicalMapsInstalled &&
        (config.gameWorldMapMode === "hierarchical" || Boolean(importedSpatialMapInstructions)),
    );
    setManualSpatialMap(false);
    setTemplateSpatialMap(false);
    setWorldSpatialMap(false);
    setSpatialTemplateSelection(null);
    setSpatialTemplatePickerOpen(false);
    setSpatialMapDraftSize(importedSpatialMapDraftOptions.size);
    setSpatialMapTargetLocationCount(importedSpatialMapDraftOptions.targetLocationCount);
    setSpatialMapTargetLocationCountInput(String(importedSpatialMapDraftOptions.targetLocationCount));
    setSpatialMapGroundingMode(config.spatialMapGroundingMode ?? "setup");
    setSpatialMapInstructions(importedSpatialMapInstructions);
    return imported.warnings;
  };

  // Reopening setup on a game whose setup never finished starts from what was chosen last time,
  // not a blank wizard. Once per open, after the lists the snapshot resolves against have loaded.
  const savedSetupRestoredRef = useRef(false);
  useEffect(() => {
    if (isNewGame || savedSetupRestoredRef.current || !setupImportResourcesReady) return;
    const saved = chatMetadata?.gameInitialSetup;
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return;
    savedSetupRestoredRef.current = true;
    try {
      const shareFile = parseGameSetupShareFileJson(
        JSON.stringify({
          format: GAME_SETUP_SHARE_FORMAT,
          version: GAME_SETUP_SHARE_VERSION,
          exportedAt: new Date().toISOString(),
          gameName: (savedGameName ?? "").trim().slice(0, 200) || "Game",
          setup: saved,
        }),
      );
      const warnings = applySetupShareFile(shareFile, "restore");
      // The game was made and only building its world failed (or setup was closed after Create world):
      // reopen on the last step, where Create world tries again, not six Next presses back at step 1.
      if (chatMetadata?.gameSessionStatus === "setup") setStep(GAME_SETUP_STEPS.length - 1);
      // This game's own ruleset and Experience are already fixed: no notice about importing them.
      setRulesetImportNotice(null);
      setExperienceImportNotice(null);
      setImportedSetupNotice(
        warnings.length > 0
          ? localizeUi("ui.game.gamesetupwizard.savedSetupRestoredReview", { count: warnings.length })
          : localizeUi("ui.game.gamesetupwizard.savedSetupRestored"),
      );
    } catch {
      /* an unreadable snapshot leaves the wizard as it was */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the lists are ready
  }, [isNewGame, setupImportResourcesReady]);

  // A new game's choices survive a reload or a closed tab (user panel 2, N7): they are kept per chat in
  // this browser while setup is open and offered back when the same draft opens again.
  const setupDraftKey = gameSetupDraftKey(activeChatId);
  const saveSetupDraftRef = useRef<() => void>(() => undefined);
  saveSetupDraftRef.current = () => {
    if (!isNewGame || !setupImportResourcesReady || skipDraftSaveRef.current) return;
    try {
      const config = buildSetupConfig();
      const file = buildGameSetupShareFile({
        gameName: gameName.trim() || "Game",
        config,
        effectiveGenerationParameters: config.generationParameters,
        preferences,
        fallbackGmConnectionId: gmConnectionId,
        labels: buildSetupShareLabels(),
        connections: {},
      });
      // `hasInput` lets the draft janitor tell a typed world from an untouched one after this page is gone,
      // since the page never leaves step 0 (QC panel 3, S3).
      localStorage.setItem(
        setupDraftKey,
        JSON.stringify({ step, gameName, file, hasInput: draftHasInputRef.current(), savedAt: Date.now() }),
      );
    } catch {
      /* storage full or blocked: the draft just isn't kept */
    }
  };
  useEffect(() => {
    if (!isNewGame) return;
    const save = () => saveSetupDraftRef.current();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
    };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(save, 3000);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
      // Leaving the wizard keeps its latest choices, so a draft kept for later opens where it was left.
      save();
    };
  }, [isNewGame]);
  // A Create world that failed leaves the page open as a draft again, so its choices are kept again.
  useEffect(() => {
    if (setupFailureMessage && !isLoading) skipDraftSaveRef.current = false;
  }, [setupFailureMessage, isLoading]);
  const setupDraftRestoredRef = useRef(false);
  const { data: setupChat, isLoading: setupChatLoading } = useChat(isNewGame ? activeChatId : null);
  const { data: allChats, isLoading: allChatsLoading } = useChats({ enabled: isNewGame });
  useEffect(() => {
    if (
      !isNewGame ||
      setupDraftRestoredRef.current ||
      !setupImportResourcesReady ||
      setupChatLoading ||
      allChatsLoading
    )
      return;
    setupDraftRestoredRef.current = true;
    let stored: { step?: number; gameName?: string; file?: unknown } | null;
    try {
      stored = JSON.parse(localStorage.getItem(setupDraftKey) ?? "null");
    } catch {
      stored = null;
    }
    const defaultsFile = stored?.file ? null : readGameSetupDefaults();
    if (defaultsFile) {
      // No draft: a new game starts from the saved defaults, as a new Conversation or Roleplay does. The name stays
      // the game's own.
      try {
        const typedName = gameName;
        applySetupShareFile(parseGameSetupShareFileJson(JSON.stringify(defaultsFile)), "restore");
        setGameName(typedName);
        setDefaultsApplied(true);
        const startPersona = gameSetupStartPersonaId(setupChat?.personaId, allChats, personas);
        if (startPersona) setPersonaId((current) => current ?? startPersona);
        return;
      } catch {
        /* unreadable defaults: start blank */
      }
    }
    if (!stored?.file) {
      // Your persona starts as in a new Conversation or Roleplay: the one this game was made with (the persona
      // used last), else the last chat's, else the only one, instead of None (panel p8-03).
      const startPersona = gameSetupStartPersonaId(setupChat?.personaId, allChats, personas);
      if (startPersona) setPersonaId((current) => current ?? startPersona);
      return;
    }
    try {
      // The lists can load after the player has started: a draft fills only what is still empty, and the party it
      // had joins the one already picked (QC panel 6, p11-07: a typed goal was replaced; p10-11: a member was lost).
      const typed = { gameName, setting, playerGoals, preferences, party: partyCharacterIds };
      applySetupShareFile(parseGameSetupShareFileJson(JSON.stringify(stored.file)), "restore");
      setGameName(typed.gameName.trim() ? typed.gameName : typeof stored.gameName === "string" ? stored.gameName : "");
      if (typed.setting.trim()) setSetting(typed.setting);
      if (typed.playerGoals.trim() && typed.playerGoals !== rememberedSetupText.playerGoals) {
        setPlayerGoals(typed.playerGoals);
      }
      if (typed.preferences.trim() && typed.preferences !== rememberedSetupText.preferences) {
        setPreferences(typed.preferences);
      }
      if (typed.party.length > 0) setPartyCharacterIds((ids) => Array.from(new Set([...ids, ...typed.party])));
      if (typeof stored.step === "number") setStep(Math.max(0, Math.min(GAME_SETUP_STEPS.length - 1, stored.step)));
      setImportedSetupNotice(
        localizeUi("ui.game.gamesetupwizard.draftRestored", {
          defaultValue: "Your choices from before the reload are back.",
        }),
      );
    } catch {
      /* an unreadable draft leaves the wizard blank */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the lists are ready
  }, [isNewGame, setupImportResourcesReady, setupChatLoading, allChatsLoading]);

  const buildSetupConfig = (): GameSetupConfig => {
    const trimmedGameSystemPrompt = gameSystemPromptDraft.trim();
    const customGameSystemPrompt =
      customGamePromptEnabled && trimmedGameSystemPrompt && trimmedGameSystemPrompt !== effectiveGameSystemPrompt.trim()
        ? trimmedGameSystemPrompt
        : null;
    const trimmedGameSpecialInstructions = gameSpecialInstructions.trim();

    return {
      ...buildExperienceSetup(activeExperience, experienceSeed, isNewGame),
      genre: genres.join(", ") || "Fantasy",
      setting: setting || filledInGameSetting(genres),
      tone: tones.join(", ") || "Heroic",
      difficulty: normalizeGameDifficulty(difficulty),
      ...(isNewGame ? { gameStyle: overworldChosen ? ("overworld" as const) : ("classic" as const) } : {}),
      combatStyle,
      ...(activeRuleset
        ? {
            ruleset: {
              id: activeRuleset.definition.id,
              version: activeRuleset.definition.version,
              packageId: activeRuleset.packageId,
              // Only the checked layers, so a ruleset with none sends the empty record it always did.
              options: rulesetLayerOptions(activeLayerIds),
            },
          }
        : {}),
      ...(checkedWorldKit?.ok ? { worldKit: checkedWorldKit.kit } : {}),
      ...(checkedWorld?.ok ? { world: checkedWorld.world } : {}),
      ...(checkedWorld?.ok && checkedWorld.story ? { story: checkedWorld.story } : {}),
      // A world another generator made goes with its snapshot, played as it was made.
      ...(checkedWorld?.ok && checkedWorld.snapshot ? { worldSnapshot: checkedWorld.snapshot } : {}),
      combatDirector: true,
      // New Overworld games take tactical turns one unit at a time in a rolled order; Classic
      // keeps the party's phase then the enemies'.
      ...(overworldChosen ? { tacticalTurnOrder: "initiative" as const } : {}),
      gmBossControl,
      ...(gmBossControl ? { gmNamedControl } : {}),
      ...(cruelOpponents ? { cruelOpponents } : {}),
      // Every new game fights with Classic classes: Legacy sheets stay only in games
      // made before, which can upgrade from their Journal. A game set up again keeps what it had.
      ...(classicClasses ? { marinaraClasses: true } : {}),
      ...(classicClasses && permadeath ? { permadeath } : {}),
      ...(companionsOnTheirOwn ? {} : { playerRunsCompanions: true }),
      // The board's size is the Game Master's to choose, by the place.
      spatialMapInstructions:
        enableAgents && hierarchicalMapsInstalled && draftSpatialMap
          ? spatialMapInstructions.trim() || undefined
          : undefined,
      gameWorldMapMode:
        enableAgents &&
        hierarchicalMapsInstalled &&
        (draftSpatialMap || manualSpatialMap || templateSpatialMap || (worldSpatialMap && checkedWorld?.ok))
          ? "hierarchical"
          : "standard",
      spatialMapDraftSize:
        enableAgents && hierarchicalMapsInstalled && draftSpatialMap ? spatialMapDraftSize : undefined,
      spatialMapTargetLocationCount:
        enableAgents && hierarchicalMapsInstalled && draftSpatialMap ? spatialMapTargetLocationCount : undefined,
      spatialMapGroundingMode:
        enableAgents && hierarchicalMapsInstalled && draftSpatialMap ? spatialMapGroundingMode : undefined,
      rating,
      ratingGuidelines:
        ratingGuidelinesDraft === null
          ? undefined
          : (storedGameRatingGuidelines(ratingGuidelinesDraft, rating, ratingOptions) ?? undefined),
      ...(storyStyle === "gentle" ? { storyStyle } : {}),
      ...(violence ? { violence } : {}),
      ...(contentBoundaries.trim() ? { contentBoundaries: contentBoundaries.trim() } : {}),
      gmMode,
      ...gameDmConfigFields(dmFields),
      ...(gmVoice ? { gmVoice } : {}),
      gmCharacterId: gmMode === "character" && gmCharacterId ? gmCharacterId : undefined,
      ...(gameIntroForSetup(gameIntro) ? { gameIntro: gameIntroForSetup(gameIntro) } : {}),
      partyCharacterIds,
      playerGoals: playerGoals || "Have an adventure",
      // A Dungeon Master is no character in the story.
      personaId: multiplayerPlayers || dmWrites ? undefined : (personaId ?? undefined),
      sceneConnectionId: sceneModelValue && sceneModelValue !== "local" ? sceneModelValue : undefined,
      enableAgents: enableAgents || undefined,
      enableQuickTimeEvents: enableQuickTimeEvents ? undefined : false,
      enableSpriteGeneration: illustratorEnabled,
      gameImageDynamicPromptEnabled: illustratorEnabled && gameImageDynamicPromptEnabled,
      imageConnectionId: illustratorEnabled && imageConnectionId ? imageConnectionId : undefined,
      videoConnectionId: illustratorEnabled && videoConnectionId ? videoConnectionId : undefined,
      // With no category default/fallback set, "Use default" previewed the
      // first audio row — pin it so runtime resolution matches this screen.
      audioConnectionId:
        audioConnectionId ||
        (!audioCategoryDefaultId && resolvedAudioConnection ? resolvedAudioConnection.id : undefined),
      // Persist the DISPLAYED toggle state: a toggle grayed out by a
      // non-capable connection reads OFF, so OFF is what the game records.
      enableGameSoundEffects: enableGameSoundEffects && audioConnectionSupportsSfx ? undefined : false,
      enableGameMusic: enableGameMusic && audioConnectionSupportsMusic ? undefined : false,
      ...(importedArtStyleSettingsRef.current ?? {}),
      ...(experienceArtStylePrompt && !importedArtStyleSettingsRef.current?.artStylePrompt
        ? { artStylePrompt: experienceArtStylePrompt }
        : {}),
      activeLorebookIds: activeLorebookIds.length > 0 ? activeLorebookIds : undefined,
      ...(selectedEntryIds.length ? { activeLorebookEntryIds: selectedEntryIds } : {}),
      enableCustomWidgets,
      customHudWidgets:
        enableCustomWidgets && manualWidgetSetupEnabled ? normalizeGameHudWidgets(customHudWidgets) : undefined,
      enableSpotifyDj: musicDjEnabled || undefined,
      spotifySourceType: musicDjEnabled ? gameSpotifySourceType : undefined,
      spotifyPlaylistId:
        musicDjEnabled && gameSpotifySourceType === "playlist" ? gameSpotifyPlaylistId.trim() || undefined : undefined,
      spotifyPlaylistName:
        musicDjEnabled && gameSpotifySourceType === "playlist"
          ? gameSpotifyPlaylistName.trim() || undefined
          : undefined,
      spotifyArtist:
        musicDjEnabled && gameSpotifySourceType === "artist" ? gameSpotifyArtist.trim() || undefined : undefined,
      enableLorebookKeeper: lorebookKeeperEnabled || undefined,
      language: normalizedLanguage || undefined,
      autoTranslate,
      translationOutputTargetLang: translationLanguage.trim() || "en",
      generationParameters: customizeParameters
        ? { ...(importedGenerationParametersRef.current ?? {}), ...generationParameters }
        : undefined,
      promptPresetId,
      gameGmPromptTemplateId: gamePresentation === "anime" ? ANIME_GAME_PROMPT_TEMPLATE_ID : null,
      gameSystemPrompt: customGameSystemPrompt,
      gameSpecialInstructions: trimmedGameSpecialInstructions || null,
    };
  };

  const buildSetupShareLabels = (): GameInitialSetupLabels => ({
    experienceName: activeExperience?.manifest.name,
    rulesetName: activeRuleset?.definition.name,
    experienceSeedKey: experienceSetup?.seed?.key,
    characterNames: Object.fromEntries(
      characters
        .filter((character) => [...partyCharacterIds, ...(gmCharacterId ? [gmCharacterId] : [])].includes(character.id))
        .map((character) => [character.id, character.name]),
    ),
    lorebookNames: Object.fromEntries(
      lorebooks
        .filter((lorebook) => activeLorebookIds.includes(lorebook.id))
        .map((lorebook) => [lorebook.id, lorebook.name]),
    ),
    promptPresetNames: selectedPromptPreset ? { [selectedPromptPreset.id]: selectedPromptPreset.name } : undefined,
    personaName: personas.find((persona) => persona.id === personaId)?.name ?? null,
  });

  const snapshotConnection = (id: string | null | undefined, service: "image" | "video" | "audio" | null = null) => {
    if (!id) return null;
    const connection = connections.find((candidate) =>
      service === "audio"
        ? candidate.provider === "audio_generation" && matchesAudioGenerationConnectionId(candidate, id)
        : candidate.id === id,
    );
    if (!connection) return null;
    return {
      name: connection.name,
      provider: connection.provider ?? null,
      model: connection.model ?? null,
      service:
        service === "image"
          ? connection.imageService
          : service === "video"
            ? connection.videoService
            : service === "audio"
              ? (connection.audioGenerationSource ?? null)
              : null,
    };
  };

  // "Save as default" / "Reset defaults", as on the Conversation and Roleplay setup pages (owner call 14). Saved like
  // the draft is, so it reads back with the same import checks.
  const handleDefaultsAction = () => {
    try {
      if (defaultsApplied) {
        localStorage.removeItem(GAME_SETUP_DEFAULTS_KEY);
        // Start over without the defaults: the draft is dropped too, so the page opens blank.
        skipDraftSaveRef.current = true;
        localStorage.removeItem(setupDraftKey);
        onDefaultsReset();
        return;
      }
      const config = buildSetupConfig();
      const file = buildGameSetupShareFile({
        gameName: "Game",
        config,
        effectiveGenerationParameters: config.generationParameters,
        preferences,
        fallbackGmConnectionId: gmConnectionId,
        labels: buildSetupShareLabels(),
        connections: {},
      });
      localStorage.setItem(GAME_SETUP_DEFAULTS_KEY, JSON.stringify({ file, savedAt: Date.now() }));
      setDefaultsApplied(true);
      toast.success(localizeUi("chat.wizard.defaults.saved"));
    } catch {
      toast.error(localizeUi("chat.wizard.defaults.failed"));
    }
  };

  const handleExportSetup = () => {
    const config = buildSetupConfig();
    const exportName = gameName.trim() || "game";
    downloadJsonFile(
      buildGameSetupShareFile({
        gameName: exportName,
        config,
        effectiveGenerationParameters: config.generationParameters,
        preferences,
        fallbackGmConnectionId: gmConnectionId,
        labels: buildSetupShareLabels(),
        connections: {
          gm: snapshotConnection(gmConnectionId),
          scene:
            sceneModelValue === "local"
              ? { name: "Local scene helper", provider: "local" }
              : snapshotConnection(sceneModelValue),
          image: snapshotConnection(config.imageConnectionId, "image"),
          video: snapshotConnection(config.videoConnectionId, "video"),
          audio: snapshotConnection(config.audioConnectionId, "audio"),
        },
      }),
      `${sanitizeExportFilenamePart(exportName, "game")}.marinara-game-setup.json`,
    );
    toast.success(localizeUi("ui.game.gamesetupsummary.reusableGameModeSetupDownloaded"));
  };

  const handleComplete = () => {
    if (isLoading || !canStart) return;
    // Started: the kept choices are done with, and leaving the page must not write them back.
    skipDraftSaveRef.current = true;
    try {
      localStorage.removeItem(setupDraftKey);
    } catch {
      /* nothing kept */
    }
    if (startMuted) {
      useGameAssetStore.getState().setAudioMuted(true);
    }
    // Sync the wizard's local-scene toggle to the global sidecar config
    if (sidecarAvailable) {
      useSidecarStore.getState().updateConfig({ useForGameScene: sceneModelValue === "local" });
    }
    rememberGameSetupOptions(
      {
        genres: filterCustomLearnedValues(genres, GENRES),
        tones: filterCustomLearnedValues(tones, TONES),
        settings: filterCustomLearnedValues(setting ? [setting] : [], allSettingSuggestions),
        goals: filterCustomLearnedValues(playerGoals ? [playerGoals] : [], allGoalSuggestions),
        preferences: filterCustomLearnedValues(preferences ? [preferences] : [], preferenceSuggestions),
      },
      {
        playerGoals,
        preferences,
      },
    );
    onComplete(
      buildSetupConfig(),
      preferences,
      {
        gmConnectionId: gmConnectionId ?? undefined,
        shareLabels: buildSetupShareLabels(),
        gmVoiceEdited: gmVoiceEdited.current,
      },
      gameName.trim() || undefined,
      enableAgents && hierarchicalMapsInstalled && worldSpatialMap && checkedWorld?.ok && checkedWorldKit?.ok
        ? {
            mode: "world" as const,
            draft: worldSpatialDraft({
              kit: checkedWorldKit.kit,
              ...checkedWorld.world,
              world: checkedWorld.snapshot
                ? gameWorldFromSnapshot(checkedWorld.snapshot).world
                : compileGameWorld({ kit: checkedWorldKit.kit, ...checkedWorld.world }),
            }),
          }
        : enableAgents && hierarchicalMapsInstalled && draftSpatialMap
          ? {
              mode: "ai" as const,
              size: spatialMapDraftSize,
              targetLocationCount: spatialMapTargetLocationCount,
              groundingMode: spatialMapGroundingMode,
              sourceLorebookIds: spatialMapGroundingMode === "setup" ? [] : activeLorebookIds,
              instructions: spatialMapInstructions.trim() || undefined,
            }
          : enableAgents && hierarchicalMapsInstalled && manualSpatialMap
            ? { mode: "manual" as const }
            : enableAgents && hierarchicalMapsInstalled && templateSpatialMap
              ? spatialTemplateSelection
                ? spatialTemplateSelection.kind === "shared-world"
                  ? { mode: "shared-world" as const, selection: spatialTemplateSelection }
                  : { mode: "template" as const, selection: spatialTemplateSelection }
                : undefined
              : undefined,
    );
  };

  // Picking an Experience fills in its GM setup values (1.372); the player may still change any of them
  // but a locked intro, which the intro field shows read-only. Turning it off leaves them as they are.
  // A just-imported Experience comes with its package, since the list has not refetched it yet.
  const selectExperience = (id: string | null, picked?: InstalledCapabilityPackage) => {
    setExperienceId(id);
    const experience = picked?.id === id ? picked : experiences.find((item) => item.id === id);
    const defaults = experience?.manifest.contributions?.gameSurface?.setup?.defaults;
    setExperienceArtStylePrompt(defaults?.artStylePrompt ?? null);
    if (!defaults) return;
    if (defaults.name) setGameName(defaults.name);
    if (defaults.genre) {
      genresChosenRef.current = true;
      setGenres(defaults.genre);
      setCustomGenre("");
    }
    if (defaults.setting) setSetting(defaults.setting);
    if (defaults.tone) {
      setTones(defaults.tone);
      setCustomTone("");
    }
    if (defaults.difficulty) setDifficulty(defaults.difficulty);
    if (defaults.rating) setRating(defaults.rating);
    if (defaults.language) setLanguage(defaults.language);
    if (defaults.combatStyle) setCombatStyle(defaults.combatStyle);
    if (defaults.playerGoals) setPlayerGoals(defaults.playerGoals);
    if (defaults.preferences) setPreferences(defaults.preferences);
    if (defaults.gameSpecialInstructions) setGameSpecialInstructions(defaults.gameSpecialInstructions);
    // The intro field then shows the Experience's own.
    if (defaults.intro) setGameIntro(null);
  };
  const experienceIntro = experienceSetup?.defaults?.intro ?? worldDraft?.story?.intro;

  // An Experience without setup values keeps its own one-off window; on the page it opens over the page.
  const legacyExperienceDialog =
    activeExperience && !experienceSetup ? (
      <LegacyExperienceSetupDialog
        activeChatId={activeChatId}
        experience={activeExperience}
        onCancelSetup={onCancel}
        onSetupError={onSetupError}
        onBack={() => setExperienceId(null)}
        restoreFocusRef={panelRef}
      />
    ) : null;
  if (legacyExperienceDialog && !pageMode) return legacyExperienceDialog;
  const spatialTemplatePicker = spatialTemplatePickerOpen ? (
    <CapabilityElement
      packageId="hierarchical-maps"
      view="setup"
      capabilityProps={{
        supportedSelectionKinds: ["template", "shared-world"],
        onSelect: handleSpatialTemplateSelected,
        onClose: () => setSpatialTemplatePickerOpen(false),
      }}
    />
  ) : null;

  const multiplayerRoster = multiplayerPlayers ? (
    <section className="space-y-2" aria-label={localizeUi("multiplayer.game.players")}>
      <h4 className="text-xs font-semibold text-[var(--foreground)]">{localizeUi("multiplayer.game.players")}</h4>
      <ul className="divide-y divide-[var(--border)]">
        {multiplayerPlayers.map((player) => (
          <li
            key={player.id}
            className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-xs"
          >
            <div className="min-w-0 break-words">
              <span className="font-medium">{player.displayName}</span>
              {player.isHost && (
                <span className="ml-1 text-[var(--muted-foreground)]">({localizeUi("multiplayer.guest.host")})</span>
              )}
              <p className="text-[var(--muted-foreground)]">
                {player.personaName
                  ? localizeUi("multiplayer.guest.playing", { name: player.personaName })
                  : localizeUi("multiplayer.guest.noPersona")}
              </p>
            </div>
            <span className="shrink-0 text-[var(--muted-foreground)]">
              {localizeUi(player.connected ? "multiplayer.guest.connected" : "multiplayer.guest.waiting")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

  // Each step's fields, by step number: the classic stepper shows one at a time.
  const renderStep = (step: number) => (
    <>
      {step === 0 && (
        <>
          {multiplayerPlayers ? (
            <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("multiplayer.game.preparationHelp")}
            </p>
          ) : (
            <MultiplayerPrepareButton chatId={activeChatId} />
          )}
          <div className={cn("rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-3")}>
            <input
              ref={setupImportInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(event) => void handleImportSetupFile(event)}
              className="sr-only"
              aria-label={localizeUi("ui.game.gamesetupwizard.importGameModeSetupFile")}
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <FileDown size={16} className="mt-0.5 shrink-0 text-[var(--primary)]" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.reuseAGameSetup")}
                  </p>
                  <p className="mt-0.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.importASetupDownloadedFromAnotherCampaignYouCan")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setupImportInputRef.current?.click()}
                disabled={isLoading || !setupImportResourcesReady}
                className="flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 disabled:cursor-wait disabled:opacity-50"
              >
                <FileDown size={13} />
                {setupImportResourcesReady
                  ? localizeUi("ui.game.gamesetupwizard.importSetup")
                  : localizeUi("ui.panels.ttsconfigcard.loading")}
              </button>
            </div>
            {importedSetupNotice && (
              <p
                className="mt-3 flex items-start gap-2 border-t border-[var(--border)] pt-3 text-[0.6875rem] leading-relaxed text-[var(--foreground)]"
                role="status"
                aria-live="polite"
              >
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-[var(--primary)]" />
                <span>{importedSetupNotice}</span>
              </p>
            )}
          </div>

          {isNewGame && !mapPack && (
            <GameSetupStyleChooser
              value={overworldEnabled ? gameStyle : "classic"}
              onChange={setGameStyle}
              disabled={isLoading}
              overworldLocked={!overworldEnabled}
            />
          )}

          {/* Absent when nothing provides an experience, leaving this step exactly as it was. */}
          {isNewGame && !multiplayerPlayers && (
            <NewGameExperienceChooser
              experiences={experiences}
              activeId={activeExperience?.id ?? null}
              onSelect={selectExperience}
              seed={experienceSeed}
              onSeedChange={setExperienceSeed}
              onRandomize={() => setExperienceSeed(String(crypto.getRandomValues(new Uint32Array(1))[0]))}
              seedInvalid={experienceSeedInvalid}
              launching={isLoading}
            />
          )}
          {experienceImportNotice && (
            <p role="status" className="text-xs text-[var(--muted-foreground)]">
              {experienceImportNotice}
            </p>
          )}
          {missingImportedEntryCount > 0 && (
            <p role="status" className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("game.setupLore.missingImport", { count: missingImportedEntryCount })}
            </p>
          )}

          <div>
            <label className={GAME_SETUP_FIELD_LABEL}>{localizeUi("ui.game.gamesetupwizard.gameName")}</label>
            <input
              type="text"
              value={gameName}
              onChange={(e) => setGameName(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.nameYourAdventure")}
              className={GAME_SETUP_INPUT_CLASS}
            />
          </div>

          <div>
            <label className={GAME_SETUP_FIELD_LABEL}>
              <Plug size={12} className="mr-1 inline" />
              {localizeUi("ui.game.gamesetupwizard.connection")}
            </label>
            {/* `required`: an empty GM Model means "not picked yet" (Start stays off), never
                          "follow Main", so picking the Main Model must set it rather than count as "Now". */}
            <ConnectionSelect
              required
              job={localizeUi("connections.picker.job.gameMaster")}
              value={gmConnectionId}
              onChange={setGmConnectionId}
              defaultLabel={localizeUi("ui.game.gamesetupwizard.selectAConnection")}
              className={GAME_SETUP_INPUT_CLASS}
            />
            <p className="mt-2 rounded-lg border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-3 py-2 text-[0.6875rem] leading-relaxed text-[var(--primary)]">
              {localizeUi("ui.game.gamesetupwizard.useAStrongModelForTheInitialWorldGeneration")}
            </p>
            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
              <button
                onClick={() => setCustomizeParameters((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <div>
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.customizeParameters")}
                  </span>
                  <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.leaveThisOffToUseTheSelectedConnectionS")}
                  </span>
                </div>
                <div
                  className={cn(
                    "h-5 w-9 rounded-full p-0.5 transition-colors",
                    customizeParameters ? "bg-[var(--primary)]" : "bg-[var(--muted-foreground)]/50",
                  )}
                >
                  <div
                    className={cn(
                      "h-4 w-4 rounded-full bg-white transition-transform",
                      customizeParameters && "translate-x-3.5",
                    )}
                  />
                </div>
              </button>
              {customizeParameters && (
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  <GenerationParametersFields
                    value={generationParameters}
                    provider={selectedGmConnection?.provider ?? null}
                    model={selectedGmConnection?.model ?? null}
                    baseUrl={typeof selectedGmConnection?.baseUrl === "string" ? selectedGmConnection.baseUrl : null}
                    treatAsLocalEndpoint={selectedGmConnection?.treatAsLocalEndpoint}
                    modelCapabilities={gmModelCapabilities}
                    onChange={setGenerationParameters}
                  />
                </div>
              )}
            </div>
            {languageConnections.length === 0 && <NeedsModelChip kind="chat" className="mt-1" />}
          </div>

          <div>
            <label className={GAME_SETUP_FIELD_LABEL}>
              {localizeUi("ui.game.gamesetupwizard.sceneEffectsConnection")}
              <span className="ml-1 text-[0.575rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.game.gamesetupwizard.optional")}
              </span>
            </label>
            <ConnectionSelect
              job={localizeUi("connections.picker.job.sceneEffects")}
              value={sceneModelValue === "local" ? LOCAL_SIDECAR_CONNECTION_ID : sceneConnectionId}
              onChange={(id) => {
                if (id === LOCAL_SIDECAR_CONNECTION_ID) {
                  setUseLocalScene(true);
                  setSceneConnectionId(null);
                } else {
                  setUseLocalScene(false);
                  setSceneConnectionId(id);
                }
              }}
              defaultLabel={localizeUi("ui.game.gamesetupwizard.skipUseInlineTagsFromGm")}
              includeLocalSidecar={sidecarAvailable}
              className={GAME_SETUP_INPUT_CLASS}
            />
            <p className="mt-1 text-[0.575rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.game.gamesetupwizard.handlesBackgroundsMusicWeatherAndCinematicEffectsAfterEach")}
            </p>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          {/* Genre — multi-select */}
          <div>
            <label id={`${sheetFieldId}-genre`} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.game.gamesetupwizard.genreSelected", { count: genres.length })}
            </label>
            <div role="group" aria-labelledby={`${sheetFieldId}-genre`} className="flex flex-wrap gap-1.5">
              {GENRES.map((g) => (
                <button
                  key={g}
                  onClick={() => toggleGenre(g)}
                  aria-pressed={genres.includes(g)}
                  className={cn(
                    "rounded-md px-3 py-1 text-xs transition-colors",
                    genres.includes(g)
                      ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                  )}
                >
                  {localizeUi(GENRE_LABEL_KEYS[g]!)}
                </button>
              ))}
              {/* Custom genres */}
              {genres
                .filter((g) => !GENRES.includes(g))
                .map((g) => (
                  <button
                    key={g}
                    onClick={() => toggleGenre(g)}
                    aria-pressed={genres.includes(g)}
                    className="flex items-center gap-1 rounded-md bg-[var(--primary)]/20 px-3 py-1 text-xs text-[var(--primary)] ring-1 ring-[var(--primary)]/40 transition-colors"
                  >
                    {g}
                    <X size={10} />
                  </button>
                ))}
            </div>
            <LearnedOptionChips
              options={learnedGenres}
              expanded={expandedLearnedOptions.genres}
              onToggleExpanded={() => toggleLearnedOptions("genres")}
              onSelect={toggleGenre}
              onForget={(value) => forgetGameSetupOption("genres", value)}
              selected={(value) => genres.includes(value)}
            />
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={customGenre}
                onChange={(e) => setCustomGenre(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustomGenre()}
                placeholder={localizeUi("ui.game.gamesetupwizard.addCustomGenre")}
                className="flex-1 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
              />
              <button
                onClick={addCustomGenre}
                disabled={!customGenre.trim()}
                className="rounded-lg bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--primary)] disabled:opacity-40"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          {/* Setting */}
          <div>
            <label
              htmlFor={`${sheetFieldId}-setting`}
              className="mb-1.5 block text-xs font-medium text-[var(--foreground)]"
            >
              {localizeUi("ui.game.gamesetupwizard.setting")}
            </label>
            <input
              id={`${sheetFieldId}-setting`}
              type="text"
              value={setting}
              onChange={(e) => setSetting(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.describeYourWorld")}
              className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {settingSuggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => applySuggestion(setSetting, s)}
                  className="flex items-center gap-1 rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:text-[var(--primary)] hover:bg-[var(--primary)]/10"
                >
                  {s === SURPRISE_SUGGESTION && <Sparkles size={9} />}
                  {s === SURPRISE_SUGGESTION ? localizeUi("game.setup.suggestions.surprise") : s}
                </button>
              ))}
            </div>
            <LearnedOptionChips
              options={learnedSettings}
              expanded={expandedLearnedOptions.settings}
              onToggleExpanded={() => toggleLearnedOptions("settings")}
              onSelect={setSetting}
              onForget={(value) => forgetGameSetupOption("settings", value)}
            />
          </div>

          {/* Tone — multi-select */}
          <div>
            <label id={`${sheetFieldId}-tone`} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.game.gamesetupwizard.toneSelected", { count: tones.length })}
            </label>
            <div role="group" aria-labelledby={`${sheetFieldId}-tone`} className="flex flex-wrap gap-1.5">
              {TONES.map((t) => (
                <button
                  key={t}
                  onClick={() => toggleTone(t)}
                  aria-pressed={tones.includes(t)}
                  className={cn(
                    "rounded-md px-3 py-1 text-xs transition-colors",
                    tones.includes(t)
                      ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                  )}
                >
                  {localizeUi(TONE_LABEL_KEYS[t]!)}
                </button>
              ))}
              {/* Custom tones */}
              {tones
                .filter((t) => !TONES.includes(t))
                .map((t) => (
                  <button
                    key={t}
                    onClick={() => toggleTone(t)}
                    aria-pressed={tones.includes(t)}
                    className="flex items-center gap-1 rounded-md bg-[var(--primary)]/20 px-3 py-1 text-xs text-[var(--primary)] ring-1 ring-[var(--primary)]/40 transition-colors"
                  >
                    {t}
                    <X size={10} />
                  </button>
                ))}
            </div>
            <LearnedOptionChips
              options={learnedTones}
              expanded={expandedLearnedOptions.tones}
              onToggleExpanded={() => toggleLearnedOptions("tones")}
              onSelect={toggleTone}
              onForget={(value) => forgetGameSetupOption("tones", value)}
              selected={(value) => tones.includes(value)}
            />
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="text"
                value={customTone}
                onChange={(e) => setCustomTone(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustomTone()}
                placeholder={localizeUi("ui.game.gamesetupwizard.addCustomTone")}
                className="flex-1 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
              />
              <button
                onClick={addCustomTone}
                disabled={!customTone.trim()}
                className="rounded-lg bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--primary)] disabled:opacity-40"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>

          {/* Difficulty — single-select */}
          <div>
            <label
              id={`${sheetFieldId}-difficulty`}
              className="mb-1.5 block text-xs font-medium text-[var(--foreground)]"
            >
              {localizeUi("ui.game.gamesetupwizard.difficulty")}
            </label>
            <div role="group" aria-labelledby={`${sheetFieldId}-difficulty`} className="flex gap-1.5">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  aria-pressed={difficulty === d}
                  className={cn(
                    "rounded-md px-3 py-1 text-xs transition-colors",
                    difficulty === d
                      ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                  )}
                >
                  {localizeUi(DIFFICULTY_LABEL_KEYS[d]!)}
                </button>
              ))}
            </div>
          </div>

          {/* Combat Preference — single-select */}
          <div>
            <label id={`${sheetFieldId}-combat`} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.game.gamesetupwizard.combatPreference")}
            </label>
            <div role="group" aria-labelledby={`${sheetFieldId}-combat`} className="flex flex-wrap gap-2">
              {(!combatStyles || combatStyles.includes("classic")) && (
                <button
                  onClick={() => setCombatStyle("classic")}
                  aria-pressed={combatStyle === "classic"}
                  className={cn(
                    "min-w-0 flex-1 basis-36 rounded-lg p-3 text-left text-xs break-words transition-colors ring-1",
                    combatStyle === "classic"
                      ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                  )}
                >
                  <div className="font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.classic")}
                  </div>
                  <div className="mt-1 text-[var(--muted-foreground)]">
                    {localizeUi("game.combat.preference.classicDescription")}
                  </div>
                </button>
              )}
              {(!combatStyles || combatStyles.includes("tactical")) && (
                <button
                  onClick={() => setCombatStyle("tactical")}
                  aria-pressed={combatStyle === "tactical"}
                  className={cn(
                    "min-w-0 flex-1 basis-36 rounded-lg p-3 text-left text-xs break-words transition-colors ring-1",
                    combatStyle === "tactical"
                      ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                  )}
                >
                  <div className="font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.tactical")}
                  </div>
                  <div className="mt-1 text-[var(--muted-foreground)]">
                    {localizeUi("game.combat.preference.tacticalDescription")}
                  </div>
                </button>
              )}
              {gamePlaysCya(activeRuleset?.definition, cyaOptions) && (
                <button
                  type="button"
                  onClick={() => setCombatStyle("cya")}
                  aria-pressed={combatStyle === "cya"}
                  className={cn(
                    "min-w-0 flex-1 basis-36 rounded-lg p-3 text-left text-xs break-words transition-colors ring-1",
                    combatStyle === "cya"
                      ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                  )}
                >
                  <div className="font-medium text-[var(--foreground)]">{localizeUi("game.combat.preference.cya")}</div>
                  <div className="mt-1 text-[var(--muted-foreground)]">
                    {localizeUi("game.combat.preference.cyaDescription")}
                  </div>
                </button>
              )}
              {(!combatStyles || combatStyles.includes("narrated")) && (
                <button
                  type="button"
                  onClick={() => setCombatStyle("narrated")}
                  aria-pressed={combatStyle === "narrated"}
                  className={cn(
                    "min-w-0 flex-1 basis-36 rounded-lg p-3 text-left text-xs break-words transition-colors ring-1",
                    combatStyle === "narrated"
                      ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                  )}
                >
                  <div className="font-medium text-[var(--foreground)]">
                    {localizeUi("game.combat.preference.narrated")}
                  </div>
                  <div className="mt-1 text-[var(--muted-foreground)]">
                    {localizeUi("game.combat.preference.narratedDescription")}
                  </div>
                </button>
              )}
              {listCombatStyles()
                .filter((id) => !isBuiltInCombatStyle(id) && (!combatStyles || combatStyles.includes(id)))
                .map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCombatStyle(id)}
                    aria-pressed={combatStyle === id}
                    className={cn(
                      "min-w-0 flex-1 basis-36 rounded-lg p-3 text-left text-xs break-words transition-colors ring-1",
                      combatStyle === id
                        ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                        : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                    )}
                  >
                    <span className="font-medium text-[var(--foreground)]">{getCombatStyle(id).label ?? id}</span>
                  </button>
                ))}
            </div>
            {combatStyles && activeRuleset && (
              <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                {localizeUi("game.ruleset.setup.combatStylesLimited", {
                  name: activeRuleset.definition.name,
                })}
              </p>
            )}
            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
              <Checkbox
                checked={gmBossControl}
                onChange={(e) => setGmBossControl(e.target.checked)}
                className="mt-1 size-4 accent-[var(--primary)]"
              />
              <span>
                {localizeUi("game.combat.director.setupLabel")}
                <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                  {localizeUi("game.combat.director.setupHelp")}
                </span>
              </span>
            </label>
            {gmBossControl && (
              <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
                <Checkbox
                  checked={gmNamedControl}
                  onChange={(e) => setGmNamedControl(e.target.checked)}
                  className="mt-1 size-4 accent-[var(--primary)]"
                />
                <span>
                  {localizeUi("game.combat.director.namedLabel")}
                  <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                    {localizeUi("game.combat.director.namedHelp")}
                  </span>
                </span>
              </label>
            )}
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
              <Checkbox
                checked={companionsOnTheirOwn}
                onChange={(e) => setCompanionsOnTheirOwn(e.target.checked)}
                className="mt-1 size-4 accent-[var(--primary)]"
              />
              <span>
                {localizeUi("game.combat.director.companionsLabel")}
                <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                  {localizeUi("game.combat.director.companionsHelp")}
                </span>
              </span>
            </label>
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
              <Checkbox
                checked={cruelOpponents}
                onChange={(e) => setCruelOpponents(e.target.checked)}
                className="mt-1 size-4 accent-[var(--primary)]"
              />
              <span>
                {localizeUi("game.combat.director.cruelLabel")}
                <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                  {localizeUi("game.combat.director.cruelHelp")}
                </span>
              </span>
            </label>
            {classicClasses && (
              <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
                <Checkbox
                  checked={permadeath}
                  onChange={(e) => setPermadeath(e.target.checked)}
                  className="mt-1 size-4 accent-[var(--primary)]"
                />
                <span>
                  {localizeUi("game.combat.director.permadeathLabel")}
                  <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                    {localizeUi("game.combat.director.permadeathHelp")}
                  </span>
                </span>
              </label>
            )}
          </div>

          {!isNewGame && chatMetadata?.gameRuleset != null && (
            <GameRulesetUpdate chatId={activeChatId} pin={chatMetadata.gameRuleset} variant="wizard" />
          )}
          {/* Always shown: with no ruleset installed it says the game plays Marinara's own rules and
              where to make or import one, so a new player learns rulesets exist. */}
          <GameSetupRulesChooser
            rulesets={rulesets}
            activeId={activeRuleset?.definition.id ?? null}
            combatStyle={combatStyle}
            layerIds={activeLayerIds}
            onSelect={(id) => {
              setRulesetId(id);
              setRulesetLayerIds([]);
              setRulesetImportNotice(null);
            }}
            onToggleLayer={(layerId) =>
              setRulesetLayerIds((current) =>
                activeRuleset ? toggleRulesetLayer(activeRuleset.definition, current, layerId) : current,
              )
            }
          />
          {rulesetImportNotice && (
            <p role="status" className="text-xs text-[var(--muted-foreground)]">
              {rulesetImportNotice}
            </p>
          )}
          {isNewGame && (mapPack || mapPackUnreadable) && (
            <MapPackLock
              name={activeExperience?.manifest.name ?? ""}
              pack={mapPack}
              error={mapPackQuery.error instanceof Error ? mapPackQuery.error.message : null}
              worldPath={mapPackWorld?.path ?? null}
              onPickWorld={(path) => activeExperience && setMapPackPick({ experienceId: activeExperience.id, path })}
            />
          )}
          {isNewGame && overworldChosen && !mapPack && !mapPackUnreadable && !mapPackPending && (
            <GameSetupWorldKitChooser
              required
              kit={worldKit}
              onChange={chooseWorldKit}
              onImportWorld={(kit, world, story, snapshot) => {
                chooseWorldKit(kit);
                setWorldDraft(worldDraftFromWorld(world, story, snapshot));
              }}
              writeRequest={worldWriteRequest}
            />
          )}
          {checkedWorldKit?.ok && !mapPackWorld && !mapPackUnreadable && !mapPackPending && (
            <GameSetupWorldChooser
              required
              kit={checkedWorldKit.kit}
              draft={worldDraft}
              onChange={setWorldDraft}
              lorebooks={lorebooks}
              request={worldWriteRequest && { ...worldWriteRequest, playerGoals: playerGoals || undefined }}
            />
          )}

          {/* Content Rating */}
          <div>
            <label id={`${sheetFieldId}-rating`} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.game.gamesetupwizard.sexualContentRating")}
            </label>
            <div role="group" aria-labelledby={`${sheetFieldId}-rating`} className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setRating("sfw")}
                aria-pressed={rating === "sfw"}
                className={cn(
                  "rounded-md px-3 py-1 text-xs transition-colors",
                  rating === "sfw"
                    ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                    : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                {localizeUi("ui.game.gamesetupwizard.sfw")}
              </button>
              <button
                type="button"
                onClick={() => setRating("nsfw")}
                aria-pressed={rating === "nsfw"}
                className={cn(
                  "rounded-md px-3 py-1 text-xs transition-colors",
                  rating === "nsfw"
                    ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                    : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                )}
              >
                {localizeUi("ui.game.gamesetupwizard.nsfw")}
              </button>
            </div>
            <p className="mt-1 text-[0.575rem] text-[var(--muted-foreground)]">
              {rating === "nsfw"
                ? localizeUi("ui.game.gamesetupwizard.nsfwSexualContentOnlyHelp")
                : localizeUi("ui.game.gamesetupwizard.sfwSexualContentOnlyHelp")}
            </p>
            <details className="mt-1.5">
              <summary className="cursor-pointer text-[0.625rem] text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
                {localizeUi("ui.game.gamesetupwizard.editRatingGuidelines")}
              </summary>
              <textarea
                value={ratingGuidelinesDraft ?? defaultGameRatingGuidelines(rating, ratingOptions)}
                onChange={(e) =>
                  // Text that matches the built-in guidelines stays unset, so it keeps
                  // following the rating, violence and story style if they change later.
                  setRatingGuidelinesDraft(
                    e.target.value === defaultGameRatingGuidelines(rating, ratingOptions) ? null : e.target.value,
                  )
                }
                aria-label={localizeUi("ui.game.gamesetupwizard.editRatingGuidelines")}
                maxLength={GAME_RATING_GUIDELINES_MAX_CHARS}
                rows={7}
                spellCheck={false}
                className="mt-1.5 w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 font-mono text-[0.6875rem] leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all focus:ring-[var(--primary)]/40"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-[0.575rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.ratingGuidelinesHelp")}
                </span>
                {ratingGuidelinesDraft !== null && (
                  <button
                    type="button"
                    onClick={() => setRatingGuidelinesDraft(null)}
                    className="shrink-0 rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                  >
                    {localizeUi("ui.game.gamesetupwizard.resetRatingGuidelines")}
                  </button>
                )}
              </div>
            </details>
          </div>

          {/* Story style, violence and content boundaries */}
          <GameStoryBoundariesFields
            compact
            value={{ storyStyle, violence: ratingOptions.violence, contentBoundaries }}
            onChange={(patch) => {
              if (patch.storyStyle) setStoryStyle(patch.storyStyle);
              if (patch.violence) setViolence(patch.violence);
              if (patch.contentBoundaries !== undefined) setContentBoundaries(patch.contentBoundaries);
            }}
          />

          {/* Language */}
          <div>
            <label className="mb-2 flex items-center gap-2 text-xs">
              <Checkbox checked={autoTranslate} onChange={(event) => setAutoTranslate(event.target.checked)} />
              {localizeUi("ui.chatSettings.translationsection.autoTranslateResponses")}
            </label>
            {autoTranslate && (
              <label className="mb-3 flex flex-col gap-1.5 text-xs">
                {localizeUi("ui.chatSettings.translationsection.myLanguage")}
                <input
                  value={translationLanguage}
                  onChange={(event) => setTranslationLanguage(event.target.value)}
                  maxLength={100}
                  className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 ring-1 ring-[var(--border)]"
                />
                <span className="text-[var(--muted-foreground)]">{localizeUi("game.setup.translation.help")}</span>
              </label>
            )}
            <label
              htmlFor={`${sheetFieldId}-language`}
              className="mb-1.5 block text-xs font-medium text-[var(--foreground)]"
            >
              {localizeUi("settings.application.language.label")}
            </label>
            <input
              id={`${sheetFieldId}-language`}
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.english")}
              className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {GAME_LANGUAGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setLanguage(option.label)}
                  aria-pressed={normalizedLanguage === option.value}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[0.625rem] transition-colors",
                    normalizedLanguage === option.value
                      ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[0.575rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.game.gamesetupwizard.allNarrationAndDialogueWillBeWrittenInThis")}
            </p>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {multiplayerRoster}
          {/* GM Mode */}
          <div>
            <label id={`${sheetFieldId}-gm-mode`} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.game.gamesetupwizard.gameMasterMode")}
            </label>
            <div role="group" aria-labelledby={`${sheetFieldId}-gm-mode`} className="flex gap-2">
              <button
                onClick={() => setGmMode("standalone")}
                aria-pressed={gmMode === "standalone"}
                className={cn(
                  "flex-1 rounded-lg p-3 text-left text-xs transition-colors ring-1",
                  gmMode === "standalone"
                    ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                    : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                )}
              >
                <div className="font-medium text-[var(--foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.standaloneGm")}
                </div>
                <div className="mt-1 text-[var(--muted-foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.aSnarkyNarratorRunningTheShow")}
                </div>
              </button>
              <button
                onClick={() => setGmMode("character")}
                aria-pressed={gmMode === "character"}
                className={cn(
                  "flex-1 rounded-lg p-3 text-left text-xs transition-colors ring-1",
                  gmMode === "character"
                    ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                    : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                )}
              >
                <div className="font-medium text-[var(--foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.characterGm")}
                </div>
                <div className="mt-1 text-[var(--muted-foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.useAnExistingCharacterAsGm")}
                </div>
              </button>
            </div>
          </div>

          {/* Who runs the game: the AI Game Master, a Co-DM, or the player as Dungeon Master */}
          <GameDmFields value={dmFields} onChange={changeDmFields} multiplayer={!!multiplayerPlayers} hideStory />

          {/* The GM intro message (1.339) */}
          <GameSetupGmIntro
            value={gameIntro}
            onChange={setGameIntro}
            {...(experienceIntro ? { experience: experienceIntro } : {})}
          />

          {/* GM Character selector */}
          {gmMode === "character" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.game.gamesetupwizard.gmCharacter")}
              </label>
              <CharacterSelect kind="character" allowNone value={gmCharacterId} onChange={setGmCharacterId} />
            </div>
          )}

          <GameVoicePicker
            gmVoice={gmVoice}
            onChange={(voice) => {
              gmVoiceEdited.current = true;
              setGmVoice(voice);
            }}
          />

          {/* Party Members */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-[var(--foreground)]">
                {multiplayerPlayers ? (
                  localizeUi("multiplayer.game.aiCompanions", { count: partyCharacterIds.length })
                ) : (
                  <>
                    {localizeUi("ui.game.gamesetupwizard.partyMembersSelected", {
                      count: partyCharacterIds.length,
                    })}
                  </>
                )}
              </label>
              {/* A card the game needs may not be in the library yet. The import window opens over the
                  wizard, which keeps everything entered, and the card joins these pickers (#9868). */}
              <button
                type="button"
                onClick={() => openModal("import-character")}
                disabled={isLoading}
                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[0.6875rem] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 disabled:cursor-wait disabled:opacity-50 max-sm:min-h-11"
              >
                <FileDown size="0.75rem" />
                {localizeUi("ui.modals.importcharactermodal.importCharacter")}
              </button>
            </div>
            <CharacterSelect
              kind="character"
              multiple
              value={partyCharacterIds}
              onChange={setPartyCharacterIds}
              exclude={gmCharacterId ? [gmCharacterId] : undefined}
              getCharactersFor={`${activeChatId}:party`}
            />
            {characterFolders.length > 0 && (
              <div className="mt-1.5 overflow-hidden rounded-lg bg-[var(--card)] ring-1 ring-[var(--border)]">
                <div className="flex items-center gap-2 px-3 py-2 focus-within:ring-1 focus-within:ring-inset focus-within:ring-[var(--primary)]/40">
                  <FolderOpen size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
                  <span className="min-w-0 flex-1">
                    <Select
                      label={localizeUi("ui.game.gamesetupwizard.addPartyMembersFromFolder")}
                      placeholder={localizeUi("ui.noodle.noodlehome.addFromFolder")}
                      value={partyFolderId || null}
                      onChange={setPartyFolderId}
                      className="w-full bg-transparent text-xs text-[var(--foreground)] outline-none"
                      options={characterFolderChoices.map((folder) => {
                        const newCount = folder.characterIds.filter(
                          (id) => validCharacterIds.has(id) && id !== gmCharacterId && !partyCharacterIds.includes(id),
                        ).length;
                        return {
                          value: folder.id,
                          label: folder.name,
                          description:
                            newCount > 0
                              ? localizeUi("ui.game.gamesetupwizard.value1New", { value1: newCount })
                              : localizeUi("ui.game.gamesetupwizard.allAdded"),
                        };
                      })}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => addPartyMembersFromFolder(partyFolderId)}
                    disabled={!partyFolderId}
                    className="rounded-lg bg-[var(--primary)]/15 px-2.5 py-1 text-[0.625rem] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/25 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {localizeUi("ui.characters.metadatatab.add")}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Persona */}
          {!multiplayerPlayers && !dmWrites && (
            <div>
              <label className={GAME_SETUP_FIELD_LABEL}>
                <User size={12} className="mr-1 inline" />
                {localizeUi("ui.game.gamesetupwizard.playerSPersona")}
              </label>
              <CharacterSelect
                kind="persona"
                allowNone
                withCharacters={false}
                value={personaId ? { persona: personaId } : null}
                onChange={(next) => setPersonaId(next && "persona" in next ? next.persona : null)}
              />
            </div>
          )}

          {/* Shown here, after the persona and the party are picked, not beside the
                        Rules choice on the earlier step where neither is known yet. */}
          {activeRuleset && (
            <GameSetupRulesetSheetStatus
              ruleset={activeRuleset}
              partyCharacterIds={partyCharacterIds}
              personaId={personaId}
            />
          )}
        </>
      )}

      {step === 5 && (
        <>
          {/* Game Features. On the page its block is already titled Features, so no second label. */}
          <div>
            {!pageMode && (
              <label
                id={`${sheetFieldId}-features`}
                className="mb-1.5 block text-xs font-medium text-[var(--foreground)]"
              >
                {localizeUi("ui.game.gamesetupwizard.gameFeatures")}
              </label>
            )}
            <div
              role="group"
              aria-labelledby={pageMode ? undefined : `${sheetFieldId}-features`}
              aria-label={pageMode ? localizeUi("ui.game.gamesetupwizard.gameFeatures") : undefined}
              className="space-y-2"
            >
              {pageMode ? (
                pageSwitch({
                  label: localizeUi("ui.game.gamesetupwizard.quickTimeEvents"),
                  description: localizeUi("ui.game.gamesetupwizard.quickTimeEventsDescription"),
                  checked: enableQuickTimeEvents,
                  onChange: () => setEnableQuickTimeEvents((enabled) => !enabled),
                })
              ) : (
                <button
                  type="button"
                  aria-pressed={enableQuickTimeEvents}
                  onClick={() => setEnableQuickTimeEvents((enabled) => !enabled)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                    enableQuickTimeEvents
                      ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                      : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
                  )}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Timer
                      size={14}
                      className={enableQuickTimeEvents ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.game.gamesetupwizard.quickTimeEvents")}
                      </span>
                      <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.game.gamesetupwizard.quickTimeEventsDescription")}
                      </span>
                    </span>
                  </span>
                  <SettingsSwitchTrack checked={enableQuickTimeEvents} />
                </button>
              )}

              {installedAgentsLoading ? (
                <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border)] px-4 py-4 text-xs text-[var(--muted-foreground)]">
                  <Spinner size="sm" />
                  {localizeUi("ui.game.gamesetupwizard.loadingInstalledAgents")}
                </div>
              ) : (
                !hasInstalledAgents &&
                (pageMode ? (
                  // New layout: one muted line with a text button, not an empty box.
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.noAgentsDownloadedYet")}{" "}
                    <button type="button" onClick={openDownloadAgents} className="ov-linkbtn">
                      {localizeUi("ui.agents.agentcatalogview.downloadAgents")}
                    </button>
                  </p>
                ) : (
                  <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--secondary)]/35 px-4 py-4 text-center">
                    <p className="text-xs font-medium text-[var(--foreground)]">
                      {localizeUi("ui.game.gamesetupwizard.noAgentsDownloadedYet")}
                    </p>
                    <p className="mx-auto mt-1 max-w-sm text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                      {localizeUi("ui.game.gamesetupwizard.downloadAgentsToAddMapsIllustratorMusicDjLorebook")}
                    </p>
                    <button
                      type="button"
                      onClick={openDownloadAgents}
                      className={cn(GAME_SETUP_PRIMARY_BUTTON_CLASS, "mx-auto mt-3 gap-2")}
                    >
                      <Sparkles size={13} />
                      {localizeUi("ui.agents.agentcatalogview.downloadAgents")}
                    </button>
                  </div>
                ))
              )}

              {!installedAgentsLoading &&
                hasInstalledAgents &&
                (pageMode ? (
                  pageSwitch({
                    label: localizeUi("ui.chat.chatsettingsdrawer.enableAgents"),
                    description: localizeUi("ui.game.gamesetupwizard.enableAgentsDescription"),
                    checked: enableAgents,
                    onChange: () => setEnableAgents((enabled) => !enabled),
                  })
                ) : (
                  <button
                    type="button"
                    aria-pressed={enableAgents}
                    onClick={() => setEnableAgents((enabled) => !enabled)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                      enableAgents
                        ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                        : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
                    )}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Sparkles
                        size={14}
                        className={enableAgents ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--foreground)]">
                          {localizeUi("ui.chat.chatsettingsdrawer.enableAgents")}
                        </span>
                        <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                          {localizeUi("ui.game.gamesetupwizard.enableAgentsDescription")}
                        </span>
                      </span>
                    </span>
                    <SettingsSwitchTrack checked={enableAgents} />
                  </button>
                ))}

              {enableAgents && musicDjInstalled && (
                <div>
                  {pageMode ? (
                    pageSwitch({
                      label: localizeUi("ui.game.gamesetupwizard.musicDj"),
                      description: localizeUi("ui.game.gamesetupwizard.useTheMusicDjForThisGameInsteadOf"),
                      checked: enableSpotifyDj,
                      onChange: () => setEnableSpotifyDj((prev) => !prev),
                    })
                  ) : (
                    <button
                      type="button"
                      aria-pressed={enableSpotifyDj}
                      onClick={() => setEnableSpotifyDj((prev) => !prev)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                        enableSpotifyDj
                          ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                          : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <Music2
                          size={14}
                          className={enableSpotifyDj ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                        />
                        <div className="min-w-0">
                          <span className="block text-xs font-medium text-[var(--foreground)]">
                            {localizeUi("ui.game.gamesetupwizard.musicDj")}
                          </span>
                          <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                            {localizeUi("ui.game.gamesetupwizard.useTheMusicDjForThisGameInsteadOf")}
                          </span>
                        </div>
                      </div>
                      <SettingsSwitchTrack checked={enableSpotifyDj} />
                    </button>
                  )}

                  {enableSpotifyDj && (
                    <div className="mt-2 space-y-2 rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)]">
                      <label className="flex flex-col gap-1">
                        <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                          {localizeUi("ui.game.gamesetupwizard.musicSource")}
                        </span>
                        <Select
                          label={localizeUi("ui.game.gamesetupwizard.musicSource")}
                          value={gameSpotifySourceType}
                          onChange={(next) => {
                            setGameSpotifySourceType(next);
                            if (next !== "playlist") {
                              setGameSpotifyPlaylistId("");
                              setGameSpotifyPlaylistName("");
                            }
                            if (next !== "artist") {
                              setGameSpotifyArtist("");
                            }
                          }}
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1.5 text-xs text-[var(--foreground)]"
                          options={SPOTIFY_SOURCE_OPTIONS.map((option) => ({
                            value: option.id,
                            label: localizeUi(option.labelKey),
                            description: localizeUi(option.descriptionKey),
                          }))}
                        />
                        <span className="text-[0.5625rem] text-[var(--muted-foreground)]">
                          {localizeUi(
                            SPOTIFY_SOURCE_OPTIONS.find((option) => option.id === gameSpotifySourceType)!
                              .descriptionKey,
                          )}
                        </span>
                      </label>

                      {gameSpotifySourceType === "playlist" && (
                        <label className="flex flex-col gap-1">
                          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                            {localizeUi("ui.game.gamesetupwizard.playlist")}
                          </span>
                          {spotifyPlaylistsQuery.data?.playlists.length ? (
                            <Select
                              label={localizeUi("ui.game.gamesetupwizard.playlist")}
                              placeholder={localizeUi("ui.game.gamesetupwizard.choosePlaylist")}
                              value={gameSpotifyPlaylistId || null}
                              onChange={(id) => {
                                const playlist = spotifyPlaylistsQuery.data?.playlists.find((entry) => entry.id === id);
                                setGameSpotifyPlaylistId(id);
                                setGameSpotifyPlaylistName(playlist?.name ?? "");
                              }}
                              className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1.5 text-xs text-[var(--foreground)]"
                              options={[
                                // A saved playlist outside the fetched page still shows as the pick.
                                ...(gameSpotifyPlaylistId &&
                                !spotifyPlaylistsQuery.data.playlists.some(
                                  (entry) => entry.id === gameSpotifyPlaylistId,
                                )
                                  ? [
                                      {
                                        value: gameSpotifyPlaylistId,
                                        label: gameSpotifyPlaylistName || gameSpotifyPlaylistId,
                                      },
                                    ]
                                  : []),
                                ...spotifyPlaylistsQuery.data.playlists.map((playlist) => ({
                                  value: playlist.id,
                                  label: playlist.name,
                                  description:
                                    typeof playlist.trackCount === "number"
                                      ? String(playlist.trackCount)
                                      : playlist.owned === false
                                        ? "followed — unavailable"
                                        : undefined,
                                })),
                              ]}
                            />
                          ) : (
                            <input
                              value={gameSpotifyPlaylistId}
                              onChange={(event) => {
                                setGameSpotifyPlaylistId(event.target.value);
                                setGameSpotifyPlaylistName("");
                              }}
                              placeholder={
                                spotifyPlaylistsQuery.isFetching
                                  ? localizeUi("ui.game.gamesetupwizard.loadingPlaylists")
                                  : localizeUi("ui.game.gamesetupwizard.pastePlaylistId")
                              }
                              className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/50"
                            />
                          )}
                          {spotifyPlaylistsQuery.isError && (
                            <span className="text-[0.5625rem] text-[var(--primary)]">
                              {localizeUi("ui.game.gamesetupwizard.connectSpotifyInTheMusicDjAgentToLoad")}
                            </span>
                          )}
                        </label>
                      )}

                      {gameSpotifySourceType === "artist" && (
                        <label className="flex flex-col gap-1">
                          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                            {localizeUi("ui.game.gamesetupwizard.artist")}
                          </span>
                          <input
                            value={gameSpotifyArtist}
                            onChange={(event) => setGameSpotifyArtist(event.target.value)}
                            placeholder={localizeUi("ui.game.gamesetupwizard.hoyoMix")}
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/50"
                          />
                        </label>
                      )}
                    </div>
                  )}
                </div>
              )}

              {enableAgents &&
                lorebookKeeperInstalled &&
                (pageMode ? (
                  pageSwitch({
                    label: localizeUi("ui.game.gamesetupwizard.lorebookKeeper"),
                    description: localizeUi("ui.game.gamesetupwizard.keepAGameLorebookUpdatedAsTheAdventureDevelops"),
                    checked: enableLorebookKeeper,
                    onChange: () => setEnableLorebookKeeper((prev) => !prev),
                  })
                ) : (
                  <button
                    type="button"
                    aria-pressed={enableLorebookKeeper}
                    onClick={() => setEnableLorebookKeeper((prev) => !prev)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                      enableLorebookKeeper
                        ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                        : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <BookOpen
                        size={14}
                        className={enableLorebookKeeper ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                      />
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--foreground)]">
                          {localizeUi("ui.game.gamesetupwizard.lorebookKeeper")}
                        </span>
                        <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                          {localizeUi("ui.game.gamesetupwizard.keepAGameLorebookUpdatedAsTheAdventureDevelops")}
                        </span>
                      </div>
                    </div>
                    <SettingsSwitchTrack checked={enableLorebookKeeper} />
                  </button>
                ))}

              {enableAgents && illustratorInstalled && (
                <div>
                  {pageMode ? (
                    pageSwitch({
                      label: localizeUi("ui.game.gamesetupwizard.illustrator"),
                      description: localizeUi(
                        "ui.game.gamesetupwizard.generateNpcPortraitsLocationBackgroundsSceneImagesAndOptional",
                      ),
                      checked: enableSpriteGeneration,
                      onChange: () => toggleVisualGeneration(),
                    })
                  ) : (
                    <button
                      type="button"
                      aria-pressed={enableSpriteGeneration}
                      onClick={toggleVisualGeneration}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-all",
                        enableSpriteGeneration
                          ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                          : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
                      )}
                    >
                      <Image
                        size={14}
                        className={enableSpriteGeneration ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                      />
                      <div className="flex-1">
                        <span className="block text-xs font-medium text-[var(--foreground)]">
                          {localizeUi("ui.game.gamesetupwizard.illustrator")}
                        </span>
                        <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                          {localizeUi(
                            "ui.game.gamesetupwizard.generateNpcPortraitsLocationBackgroundsSceneImagesAndOptional",
                          )}
                        </span>
                      </div>
                      <SettingsSwitchTrack checked={enableSpriteGeneration} />
                    </button>
                  )}

                  {/* Image Connection Picker — shown when sprite gen is enabled */}
                  {enableSpriteGeneration && (
                    <div className="mt-2">
                      <label className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                        {localizeUi("ui.agents.agenteditor.imageGenerationConnection")}
                      </label>
                      <ConnectionSelect
                        job={localizeUi("connections.picker.job.gameImages")}
                        kind="image"
                        value={imageConnectionId}
                        onChange={setImageConnectionId}
                        defaultLabel={localizeUi("ui.game.gamesetupwizard.selectImageConnection")}
                        inherits="main"
                      />
                      {imageConnections.length === 0 && <NeedsModelChip kind="image" className="mt-1" />}
                      <p className="mt-1 text-[0.55rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.game.gamesetupwizard.powersAutomaticPortraitsBackgroundsAndSceneIllustrations")}
                      </p>
                      {pageMode ? (
                        pageSwitch({
                          label: localizeUi("ui.chat.chatsettingsdrawer.dynamicLlmPromptGenerationForGmModeAssets"),
                          description: localizeUi(
                            "ui.chat.chatsettingsdrawer.askThePromptModelToRewriteGameNpcPortrait",
                          ),
                          checked: gameImageDynamicPromptEnabled,
                          onChange: () => setGameImageDynamicPromptEnabled((enabled) => !enabled),
                        })
                      ) : (
                        <button
                          type="button"
                          aria-pressed={gameImageDynamicPromptEnabled}
                          onClick={() => setGameImageDynamicPromptEnabled((enabled) => !enabled)}
                          className="mt-3 flex w-full items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-left"
                        >
                          <span className="min-w-0">
                            <span className="block text-[0.625rem] font-medium text-[var(--foreground)]">
                              {localizeUi("ui.chat.chatsettingsdrawer.dynamicLlmPromptGenerationForGmModeAssets")}
                            </span>
                            <span className="mt-0.5 block text-[0.55rem] leading-snug text-[var(--muted-foreground)]">
                              {localizeUi("ui.chat.chatsettingsdrawer.askThePromptModelToRewriteGameNpcPortrait")}
                            </span>
                          </span>
                          <SettingsSwitchTrack checked={gameImageDynamicPromptEnabled} />
                        </button>
                      )}
                      <div className="mt-3 border-t border-[var(--border)] pt-3">
                        <label className="mb-1 flex items-center gap-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                          <Film size={11} />
                          {localizeUi("ui.game.gamesetupwizard.videoGenerationConnection")}
                        </label>
                        <ConnectionSelect
                          job={localizeUi("connections.picker.job.gameVideo")}
                          kind="video"
                          value={videoConnectionId}
                          onChange={setVideoConnectionId}
                          defaultLabel={localizeUi("ui.chat.chatsettingsdrawer.defaultVideoConnection")}
                          inherits="main"
                        />
                        {videoConnections.length === 0 && <NeedsModelChip kind="video" className="mt-1" />}
                        <p className="mt-1 text-[0.55rem] text-[var(--muted-foreground)]">
                          {localizeUi("ui.game.gamesetupwizard.usedForManualSceneVideos")}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Game Audio */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
            <div className="flex items-center gap-2.5">
              <Music size={14} className="text-[var(--muted-foreground)]" />
              <div className="flex-1">
                <span className="block text-xs font-medium text-[var(--foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.gameAudio")}
                </span>
                <span className="block text-[0.575rem] text-[var(--muted-foreground)]">
                  {localizeUi("connections.audioGeneration.setupHelp")}
                </span>
              </div>
            </div>
            <div className="mt-2">
              <label
                htmlFor={`${activeChatId}:game-audio-connection`}
                className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]"
              >
                {localizeUi("connections.audioGeneration.connection")}
              </label>
              <ConnectionSelect
                job={localizeUi("connections.picker.job.gameAudio")}
                id={`${activeChatId}:game-audio-connection`}
                value={audioConnectionId ? (resolvedAudioConnection?.id ?? audioConnectionId) : null}
                onChange={setAudioConnectionId}
                // Music & Sound Effects Models: kind "audio" lists the speech (TTS) ones.
                kind="all"
                rowFilter={(row) => audioConnections.some((connection) => connection.id === row.id)}
                defaultLabel={localizeUi("connections.audioGeneration.defaultChoice")}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1.5 text-xs text-[var(--foreground)]"
              />
              {audioConnections.length === 0 && (
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[0.55rem] text-amber-700 dark:text-amber-400/80">
                  {localizeUi("connections.audioGeneration.setupEmpty")}
                  {/* Add account opens over the wizard on its Music filter, like the import button above. */}
                  <button
                    type="button"
                    onClick={() => openAddConnection({ kind: "music" })}
                    className="font-medium text-[var(--primary)] hover:underline focus-visible:underline focus-visible:outline-none max-sm:min-h-11"
                  >
                    {localizeUi("connections.add.title")}
                  </button>
                </p>
              )}
            </div>
            {pageMode ? (
              pageSwitch({
                label: localizeUi("ui.game.gamesetupwizard.soundEffects"),
                description: localizeUi("ui.game.gamesetupwizard.generateShortSceneSoundEffectsAfterGmTurns"),
                checked: enableGameSoundEffects && audioConnectionSupportsSfx,
                onChange: () => setEnableGameSoundEffects((enabled) => !enabled),
                disabled: !audioConnectionSupportsSfx,
              })
            ) : (
              <button
                type="button"
                aria-pressed={enableGameSoundEffects && audioConnectionSupportsSfx}
                disabled={!audioConnectionSupportsSfx}
                onClick={() => setEnableGameSoundEffects((enabled) => !enabled)}
                className={cn(
                  "mt-3 flex w-full items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-left",
                  !audioConnectionSupportsSfx && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="min-w-0">
                  <span className="block text-[0.625rem] font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.soundEffects")}
                  </span>
                  <span className="mt-0.5 block text-[0.55rem] leading-snug text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.generateShortSceneSoundEffectsAfterGmTurns")}
                  </span>
                </span>
                <SettingsSwitchTrack checked={enableGameSoundEffects && audioConnectionSupportsSfx} />
              </button>
            )}
            {pageMode ? (
              pageSwitch({
                label: localizeUi("game.toolbar.volume.music"),
                description: localizeUi("ui.game.gamesetupwizard.generateBackgroundMusicForScenes"),
                checked: enableGameMusic && audioConnectionSupportsMusic,
                onChange: () => setEnableGameMusic((enabled) => !enabled),
                disabled: !audioConnectionSupportsMusic,
              })
            ) : (
              <button
                type="button"
                aria-pressed={enableGameMusic && audioConnectionSupportsMusic}
                disabled={!audioConnectionSupportsMusic}
                onClick={() => setEnableGameMusic((enabled) => !enabled)}
                className={cn(
                  "mt-2 flex w-full items-center justify-between gap-3 text-left",
                  !audioConnectionSupportsMusic && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="min-w-0">
                  <span className="block text-[0.625rem] font-medium text-[var(--foreground)]">
                    {localizeUi("game.toolbar.volume.music")}
                  </span>
                  <span className="mt-0.5 block text-[0.55rem] leading-snug text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.generateBackgroundMusicForScenes")}
                  </span>
                </span>
                <SettingsSwitchTrack checked={enableGameMusic && audioConnectionSupportsMusic} />
              </button>
            )}
            {resolvedAudioConnection != null && (!audioConnectionSupportsSfx || !audioConnectionSupportsMusic) && (
              <p className="mt-2 text-[0.55rem] text-amber-700 dark:text-amber-400/80">
                {localizeUi("connections.gameAudio.unavailable")}
              </p>
            )}
          </div>

          {/* Custom Widgets Toggle */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
            {pageMode ? (
              pageSwitch({
                label: localizeUi("ui.game.gamesetupwizard.customHudWidgets"),
                description: localizeUi("ui.game.gamesetupwizard.modelDesignsCustomWidgetsHealthBarsInventoriesEtcFor"),
                checked: enableCustomWidgets,
                onChange: () => {
                  const nextEnabled = !enableCustomWidgets;
                  setEnableCustomWidgets(nextEnabled);
                  if (!nextEnabled) setManualWidgetSetupEnabled(false);
                },
                disabled: customWidgetsLocked,
              })
            ) : (
              <button
                type="button"
                aria-pressed={enableCustomWidgets}
                disabled={customWidgetsLocked}
                onClick={() => {
                  const nextEnabled = !enableCustomWidgets;
                  setEnableCustomWidgets(nextEnabled);
                  if (!nextEnabled) setManualWidgetSetupEnabled(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 text-left",
                  customWidgetsLocked && "cursor-not-allowed opacity-50",
                )}
              >
                <div className="flex items-center gap-2">
                  <Sparkles
                    size={14}
                    className={enableCustomWidgets ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                  />
                  <div>
                    <p className="text-xs font-medium text-[var(--foreground)]">
                      {localizeUi("ui.game.gamesetupwizard.customHudWidgets")}
                    </p>
                    <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.game.gamesetupwizard.modelDesignsCustomWidgetsHealthBarsInventoriesEtcFor")}
                    </p>
                  </div>
                </div>
                <SettingsSwitchTrack checked={enableCustomWidgets} />
              </button>
            )}
            {customWidgetsLocked && (
              <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                {localizeUi(
                  requiredCustomWidgets
                    ? "game.experienceSetup.widgetRequirementOn"
                    : "game.experienceSetup.widgetRequirementOff",
                  { name: activeExperience?.manifest.name },
                )}
              </p>
            )}
            {enableCustomWidgets && (
              <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
                <GameWidgetFileControls
                  widgets={customHudWidgets}
                  onImport={(widgets) => {
                    setCustomHudWidgets(normalizeGameHudWidgets(widgets));
                    setManualWidgetSetupEnabled(true);
                  }}
                  exportFilename="game-setup-widgets"
                  importSuccessMessage={(count) => localizeUi("ui.game.gamesetupwizard.importedWidgets", { count })}
                />
                {pageMode ? (
                  pageSwitch({
                    label: localizeUi("ui.game.gamesetupwizard.buildWidgetSetup"),
                    description: localizeUi("ui.game.gamesetupwizard.chooseTheStartingHudWidgetsYourself"),
                    checked: manualWidgetSetupEnabled,
                    onChange: () => setManualWidgetSetupEnabled((enabled) => !enabled),
                  })
                ) : (
                  <button
                    type="button"
                    aria-pressed={manualWidgetSetupEnabled}
                    onClick={() => setManualWidgetSetupEnabled((enabled) => !enabled)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-all",
                      manualWidgetSetupEnabled
                        ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                        : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
                    )}
                  >
                    <div>
                      <p className="text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.game.gamesetupwizard.buildWidgetSetup")}
                      </p>
                      <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.game.gamesetupwizard.chooseTheStartingHudWidgetsYourself")}
                      </p>
                    </div>
                    <SettingsSwitchTrack checked={manualWidgetSetupEnabled} />
                  </button>
                )}

                {manualWidgetSetupEnabled && (
                  <GameWidgetSetupEditor widgets={customHudWidgets} onChange={setCustomHudWidgets} />
                )}
              </div>
            )}
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {/* The story the player or DM wrote for the campaign */}
          <GameDmFields value={dmFields} onChange={changeDmFields} storyOnly />

          {/* Player Goals */}
          <div>
            <label
              htmlFor={`${sheetFieldId}-goals`}
              className="mb-1.5 block text-xs font-medium text-[var(--foreground)]"
            >
              {localizeUi("ui.game.gamesetupwizard.playerGoals")}
            </label>
            <textarea
              id={`${sheetFieldId}-goals`}
              value={playerGoals}
              onChange={(e) => setPlayerGoals(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.whatDoYouWantToAchieve")}
              rows={3}
              className="w-full resize-none rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
            />
            {rememberedSetupText.playerGoals && playerGoals === rememberedSetupText.playerGoals && (
              <RememberedTextNote onClear={() => setPlayerGoals("")} />
            )}
            <div className="mt-1.5 flex flex-wrap gap-1">
              {goalSuggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => applySuggestion(setPlayerGoals, s)}
                  className="flex items-center gap-1 rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:text-[var(--primary)] hover:bg-[var(--primary)]/10"
                >
                  {s === SURPRISE_SUGGESTION && <Sparkles size={9} />}
                  {s === SURPRISE_SUGGESTION ? localizeUi("game.setup.suggestions.surprise") : s}
                </button>
              ))}
            </div>
            <LearnedOptionChips
              options={learnedGoals}
              expanded={expandedLearnedOptions.goals}
              onToggleExpanded={() => toggleLearnedOptions("goals")}
              onSelect={setPlayerGoals}
              onForget={(value) => forgetGameSetupOption("goals", value)}
            />
          </div>

          {/* Preferences */}
          <div>
            <label
              htmlFor={`${sheetFieldId}-preferences`}
              className="mb-1.5 block text-xs font-medium text-[var(--foreground)]"
            >
              {localizeUi("ui.game.gamesetupwizard.additionalPreferencesOptional")}
            </label>
            <textarea
              id={`${sheetFieldId}-preferences`}
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.anyExtraDetailsForTheGm")}
              rows={3}
              className="w-full resize-none rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
            />
            {rememberedSetupText.preferences && preferences === rememberedSetupText.preferences && (
              <RememberedTextNote onClear={() => setPreferences("")} />
            )}
            <div className="mt-1.5 flex flex-wrap gap-1">
              {preferenceSuggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => setPreferences((prev) => (prev ? `${prev}, ${s.toLowerCase()}` : s))}
                  className="rounded-md bg-[var(--secondary)] px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:text-[var(--primary)] hover:bg-[var(--primary)]/10"
                >
                  {s}
                </button>
              ))}
            </div>
            <LearnedOptionChips
              options={learnedPreferences}
              expanded={expandedLearnedOptions.preferences}
              onToggleExpanded={() => toggleLearnedOptions("preferences")}
              onSelect={setPreferences}
              onForget={(value) => forgetGameSetupOption("preferences", value)}
            />
          </div>
        </>
      )}

      {step === 4 && (
        <>
          {/* Lorebooks. On the page its block is already titled Lorebooks, so no second label. */}
          <div>
            {!pageMode && (
              <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                <BookOpen size={12} className="mr-1 inline" />
                {localizeUi("navigation.topbar.lorebooks")}
              </label>
            )}
            <p className="mb-2 text-[0.55rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.game.gamesetupwizard.attachLorebooksToInjectWorldLoreCharacterInfoAnd")}
            </p>

            {/* Active lorebooks */}
            {activeLorebookIds.length > 0 && (
              <div className="mb-2 flex flex-col gap-1">
                {activeLorebookIds.map((lbId) => {
                  const lb = lorebooks.find((l) => l.id === lbId);
                  if (!lb) return null;
                  return (
                    <div
                      key={lb.id}
                      className="flex items-center gap-2.5 rounded-lg bg-[var(--primary)]/10 px-3 py-1.5 ring-1 ring-[var(--primary)]/30"
                    >
                      <BookOpen size={12} className="text-[var(--primary)]" />
                      <span className="flex-1 truncate text-xs">{lb.name}</span>
                      <button
                        onClick={() => toggleLorebook(lb.id)}
                        className="flex h-5 w-5 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)]"
                        title={localizeUi("settings.notifications.customSound.actions.remove")}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Search + add */}
            <div className="overflow-hidden rounded-lg ring-1 ring-[var(--border)] bg-[var(--card)]">
              <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-1.5">
                <Search size={12} className="text-[var(--muted-foreground)]" />
                <input
                  value={lbSearch}
                  onChange={(e) => {
                    setLbSearch(e.target.value);
                    setLbShown(40);
                  }}
                  placeholder={localizeUi("ui.game.gamesetupwizard.searchLorebooks")}
                  aria-label={localizeUi("ui.game.gamesetupwizard.searchLorebooks")}
                  className="flex-1 bg-transparent text-xs outline-none placeholder:text-[var(--muted-foreground)]"
                />
              </div>
              <div className="max-h-28 overflow-y-auto">
                {availableLorebooks.slice(0, lbShown).map((lb) => (
                  <button
                    key={lb.id}
                    onClick={() => toggleLorebook(lb.id)}
                    className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-all hover:bg-[var(--accent)]"
                  >
                    <BookOpen size={12} className="text-[var(--muted-foreground)]" />
                    <span className="flex-1 truncate text-xs">{lb.name}</span>
                    <Plus size={12} className="text-[var(--muted-foreground)]" />
                  </button>
                ))}
                {availableLorebooks.length > lbShown && (
                  <button
                    type="button"
                    onClick={() => setLbShown((count) => count + 40)}
                    className="flex w-full items-center justify-center px-3 py-1.5 text-xs text-[var(--primary)] transition-all hover:bg-[var(--accent)]"
                  >
                    {localizeUi("game.setupLore.showMoreBooks", {
                      count: Math.min(availableLorebooks.length - lbShown, 40),
                    })}
                  </button>
                )}
                {availableLorebooks.length === 0 && lorebooksList !== undefined && (
                  <p className="px-3 py-2 text-[0.625rem] text-[var(--muted-foreground)]">
                    {lorebooks.length === 0
                      ? localizeUi("ui.panels.lorebookspanel.noLorebooksYet")
                      : lorebooks.filter((lb) => !activeLorebookIds.includes(lb.id)).length === 0
                        ? localizeUi("ui.game.gamesetupwizard.allLorebooksAlreadyAdded")
                        : localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {step === 4 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setEntryPickerOpened((open) => !open)}
            aria-expanded={entryPickerOpened}
            className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-xs font-medium text-[var(--foreground)]"
          >
            {localizeUi("game.setupLore.entries")}
            <ChevronDown size={14} className={cn("transition-transform", entryPickerOpened && "rotate-180")} />
          </button>
          {entryPickerOpened && (
            <>
              <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("game.setupLore.description")}</p>
              {entryQuery.isError && (
                <div className="space-y-2">
                  <p role="alert" className="text-xs text-[var(--marinara-app-accent-static)]">
                    {localizeUi("game.setupLore.error")}
                  </p>
                  <button
                    type="button"
                    onClick={() => void entryQuery.refetch()}
                    disabled={entryQuery.isFetching}
                    className="flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 disabled:cursor-wait disabled:opacity-50"
                  >
                    {localizeUi("ui.game.gamesurfacecomponent.retry")}
                  </button>
                </div>
              )}
              {!eligibleEntries && !entryQuery.isError && (
                <p role="status" className="text-xs">
                  {localizeUi("game.setupLore.loading")}
                </p>
              )}
              <GameSetupLoreEntryPicker
                books={eligibleBooks}
                selectedEntries={selectedSetupEntries}
                isUsable={isUsableSetupEntry}
                // Picks from a file still being checked hold their places, so no new pick is
                // taken until the check answers (it could push one past the limit unseen).
                disabled={isLoading || !eligibleEntries}
                onPick={pickSetupEntry}
                onUnpick={unpickSetupEntry}
              />
            </>
          )}
        </div>
      )}

      {step === 5 && enableAgents && hierarchicalMapsInstalled && (
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
            <MapIcon size={12} className="mr-1 inline" />
            {localizeUi("ui.game.gamesetupwizard.hierarchicalWorldMap")}
          </label>
          {checkedWorld?.ok &&
            (pageMode ? (
              pageSwitch({
                label: localizeUi("game.world.atlas.fromTheWorld"),
                description: localizeUi("game.world.atlas.fromTheWorldHelp"),
                checked: worldSpatialMap,
                onChange: () => {
                  setWorldSpatialMap((enabled) => !enabled);
                  setDraftSpatialMap(false);
                  setManualSpatialMap(false);
                  setTemplateSpatialMap(false);
                  setSpatialTemplateSelection(null);
                },
              })
            ) : (
              <button
                type="button"
                aria-pressed={worldSpatialMap}
                onClick={() => {
                  setWorldSpatialMap((enabled) => !enabled);
                  setDraftSpatialMap(false);
                  setManualSpatialMap(false);
                  setTemplateSpatialMap(false);
                  setSpatialTemplateSelection(null);
                }}
                className={cn(
                  "mb-2 flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                  worldSpatialMap
                    ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                    : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
                )}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Globe2
                    size={14}
                    className={worldSpatialMap ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-[var(--foreground)]">
                      {localizeUi("game.world.atlas.fromTheWorld")}
                    </span>
                    <span className="block text-[0.575rem] leading-relaxed text-[var(--muted-foreground)]">
                      {localizeUi("game.world.atlas.fromTheWorldHelp")}
                    </span>
                  </span>
                </span>
                <SettingsSwitchTrack checked={worldSpatialMap} />
              </button>
            ))}
          {pageMode ? (
            pageSwitch({
              label: localizeUi("ui.game.gamesetupwizard.draftWithAi"),
              description: localizeUi("ui.game.gamesetupwizard.afterSetupAiBuildsNestedRegionsAndPlacesFor"),
              checked: draftSpatialMap,
              onChange: () => {
                setDraftSpatialMap((enabled) => !enabled);
                setManualSpatialMap(false);
                setTemplateSpatialMap(false);
                setWorldSpatialMap(false);
                setSpatialTemplateSelection(null);
              },
            })
          ) : (
            <button
              type="button"
              aria-pressed={draftSpatialMap}
              onClick={() => {
                setDraftSpatialMap((enabled) => !enabled);
                setManualSpatialMap(false);
                setTemplateSpatialMap(false);
                setWorldSpatialMap(false);
                setSpatialTemplateSelection(null);
              }}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                draftSpatialMap
                  ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                  : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <MapIcon
                  size={14}
                  className={draftSpatialMap ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.draftWithAi")}
                  </span>
                  <span className="block text-[0.575rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.afterSetupAiBuildsNestedRegionsAndPlacesFor")}
                  </span>
                </span>
              </span>
              <SettingsSwitchTrack checked={draftSpatialMap} />
            </button>
          )}

          {pageMode ? (
            pageSwitch({
              label: localizeUi("ui.game.gamesetupwizard.createManually"),
              description: localizeUi("ui.game.gamesetupwizard.openTheBlankMapDesignerAfterSetupWithoutGeneratingAMap"),
              checked: manualSpatialMap,
              onChange: () => {
                setManualSpatialMap((enabled) => !enabled);
                setDraftSpatialMap(false);
                setTemplateSpatialMap(false);
                setWorldSpatialMap(false);
                setSpatialTemplateSelection(null);
              },
            })
          ) : (
            <button
              type="button"
              aria-pressed={manualSpatialMap}
              onClick={() => {
                setManualSpatialMap((enabled) => !enabled);
                setDraftSpatialMap(false);
                setTemplateSpatialMap(false);
                setWorldSpatialMap(false);
                setSpatialTemplateSelection(null);
              }}
              className={cn(
                "mt-2 flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                manualSpatialMap
                  ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                  : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <Plus
                  size={14}
                  className={manualSpatialMap ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.createManually")}
                  </span>
                  <span className="block text-[0.575rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.openTheBlankMapDesignerAfterSetupWithoutGeneratingAMap")}
                  </span>
                </span>
              </span>
              <SettingsSwitchTrack checked={manualSpatialMap} />
            </button>
          )}

          {pageMode ? (
            pageSwitch({
              label: localizeUi("ui.game.gamesetupwizard.useATemplateOrSharedWorld"),
              description: spatialTemplateSelection
                ? localizeUi(
                    spatialTemplateSelection.kind === "shared-world"
                      ? "ui.game.gamesetupwizard.selectedSharedWorldValue1"
                      : "ui.game.gamesetupwizard.selectedMapTemplateValue1",
                    { value1: spatialTemplateSelection.label },
                  )
                : localizeUi("ui.game.gamesetupwizard.chooseASavedMapTemplateOrSharedWorld"),
              checked: templateSpatialMap,
              onChange: () => setSpatialTemplatePickerOpen(true),
            })
          ) : (
            <button
              type="button"
              aria-pressed={templateSpatialMap}
              onClick={() => {
                setSpatialTemplatePickerOpen(true);
              }}
              className={cn(
                "mt-2 flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-all",
                templateSpatialMap
                  ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                  : "bg-[var(--secondary)] ring-1 ring-transparent hover:ring-[var(--border)]",
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <FolderOpen
                  size={14}
                  className={templateSpatialMap ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.useATemplateOrSharedWorld")}
                  </span>
                  <span className="block text-[0.575rem] leading-relaxed text-[var(--muted-foreground)]">
                    {spatialTemplateSelection
                      ? localizeUi(
                          spatialTemplateSelection.kind === "shared-world"
                            ? "ui.game.gamesetupwizard.selectedSharedWorldValue1"
                            : "ui.game.gamesetupwizard.selectedMapTemplateValue1",
                          { value1: spatialTemplateSelection.label },
                        )
                      : localizeUi("ui.game.gamesetupwizard.chooseASavedMapTemplateOrSharedWorld")}
                  </span>
                </span>
              </span>
              <SettingsSwitchTrack checked={templateSpatialMap} />
            </button>
          )}

          {draftSpatialMap && (
            <div className="mt-2 space-y-3 rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)]">
              <div>
                <label
                  htmlFor="game-setup-spatial-map-instructions"
                  className="text-[0.625rem] font-medium text-[var(--foreground)]"
                >
                  {localizeUi("ui.game.gamesetupwizard.whatShouldThisWorldInclude")}
                </label>
                <textarea
                  id="game-setup-spatial-map-instructions"
                  value={spatialMapInstructions}
                  onChange={(event) => setSpatialMapInstructions(event.target.value)}
                  maxLength={4_000}
                  rows={3}
                  placeholder={localizeUi("ui.game.gamesetupwizard.aMistyCoastalCityWithAHarborMarketHaunted")}
                  className="mt-2 w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
                />
                <p className="mt-1 text-[0.5625rem] leading-relaxed text-[var(--muted-foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.optionalIfLeftBlankMarinaraBuildsFromTheExisting")}
                </p>
              </div>

              <fieldset>
                <legend className="text-[0.625rem] font-medium text-[var(--foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.mapSize")}
                </legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {SPATIAL_MAP_DRAFT_SIZE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={spatialMapTargetLocationCount === option.targetLocationCount}
                      onClick={() => {
                        setSpatialMapDraftSize(option.value);
                        setSpatialMapTargetLocationCount(option.targetLocationCount);
                        setSpatialMapTargetLocationCountInput(String(option.targetLocationCount));
                      }}
                      className={cn(
                        "min-h-12 rounded-lg px-2 py-2 text-left transition-colors",
                        spatialMapTargetLocationCount === option.targetLocationCount
                          ? "bg-[var(--primary)]/12 text-[var(--foreground)] ring-1 ring-[var(--primary)]/35"
                          : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)]",
                      )}
                    >
                      <span className="block text-[0.6875rem] font-semibold">{localizeUi(option.label)}</span>
                      <span className="mt-0.5 block text-[0.55rem] leading-tight">{localizeUi(option.detail)}</span>
                    </button>
                  ))}
                </div>
                <label
                  className="mt-3 block text-[0.625rem] font-medium text-[var(--foreground)]"
                  htmlFor="game-setup-spatial-map-target-count"
                >
                  {localizeUi("ui.game.gamesetupwizard.customPlaceTarget")}
                  <input
                    id="game-setup-spatial-map-target-count"
                    type="number"
                    min={1}
                    max={SPATIAL_CUSTOM_TARGET_LOCATION_LIMIT}
                    step={1}
                    value={spatialMapTargetLocationCountInput}
                    aria-invalid={!spatialMapTargetLocationCountValid}
                    aria-describedby="game-setup-spatial-map-target-count-help"
                    onChange={(event) => {
                      const raw = event.target.value;
                      setSpatialMapTargetLocationCountInput(raw);
                      const normalized = normalizeSpatialMapTargetLocationCount(raw);
                      if (normalized !== null) {
                        setSpatialMapTargetLocationCount(normalized);
                        setSpatialMapDraftSize(resolveGameSpatialMapDraftOptions(undefined, normalized).size);
                      }
                    }}
                    onBlur={() => {
                      const normalized = normalizeSpatialMapTargetLocationCount(spatialMapTargetLocationCountInput);
                      if (normalized !== null) {
                        setSpatialMapTargetLocationCount(normalized);
                        setSpatialMapTargetLocationCountInput(String(normalized));
                        setSpatialMapDraftSize(resolveGameSpatialMapDraftOptions(undefined, normalized).size);
                      }
                    }}
                    className={cn(
                      "mt-1 min-h-11 w-full rounded-lg bg-[var(--secondary)] px-3 text-xs text-[var(--foreground)] outline-none ring-1 transition-all",
                      spatialMapTargetLocationCountValid
                        ? "ring-[var(--border)] focus:ring-[var(--primary)]/40"
                        : "ring-[var(--destructive)] focus:ring-[var(--destructive)]",
                    )}
                  />
                  <span
                    id="game-setup-spatial-map-target-count-help"
                    className={cn(
                      "mt-1 block text-[0.5625rem] leading-relaxed",
                      spatialMapTargetLocationCountValid
                        ? "text-[var(--muted-foreground)]"
                        : "text-[var(--destructive)]",
                    )}
                  >
                    {localizeUi("ui.game.gamesetupwizard.chooseAnyWholeNumberFrom1ToValue1Places", {
                      value1: SPATIAL_CUSTOM_TARGET_LOCATION_LIMIT,
                    })}
                  </span>
                </label>
              </fieldset>

              <fieldset>
                <legend className="text-[0.625rem] font-medium text-[var(--foreground)]">
                  {localizeUi("ui.game.gamesetupwizard.buildFrom")}
                </legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: "setup", label: localizeUi("ui.game.gamesetupwizard.buildFromSetup") },
                      {
                        value: "lore_strict",
                        label: localizeUi("ui.game.gamesetupwizard.buildFromLoreStrict"),
                      },
                      {
                        value: "lore_expand",
                        label: localizeUi("ui.game.gamesetupwizard.buildFromLoreExpand"),
                      },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={spatialMapGroundingMode === option.value}
                      disabled={option.value !== "setup" && activeLorebookIds.length === 0}
                      onClick={() => setSpatialMapGroundingMode(option.value)}
                      className={cn(
                        "min-h-11 rounded-lg px-2 py-2 text-left text-[0.625rem] font-semibold ring-1 transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                        spatialMapGroundingMode === option.value
                          ? "bg-[var(--primary)]/12 text-[var(--foreground)] ring-[var(--primary)]/35"
                          : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)]",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[0.5625rem] leading-relaxed text-[var(--muted-foreground)]">
                  {spatialMapGroundingMode === "setup"
                    ? localizeUi("ui.game.gamesetupwizard.usesTheGeneratedGameWorldAndParty")
                    : spatialMapGroundingMode === "lore_strict"
                      ? localizeUi("ui.game.gamesetupwizard.mapFollowsOnlySelectedLorebooks", {
                          count: activeLorebookIds.length,
                        })
                      : localizeUi("ui.game.gamesetupwizard.mapExtendsSelectedLorebooks", {
                          count: activeLorebookIds.length,
                        })}
                </p>
              </fieldset>

              <p className="text-[0.5625rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.game.gamesetupwizard.theDraftStaysDisabledUntilYouReviewApplyEnable")}
              </p>
            </div>
          )}
        </div>
      )}

      {step === 5 && (
        <>
          {/* Start Muted */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
            {pageMode ? (
              pageSwitch({
                label: localizeUi("ui.game.gamesetupwizard.startMuted"),
                description: localizeUi("ui.game.gamesetupwizard.beginTheGameWithAllAudioMuted"),
                checked: startMuted,
                onChange: () => setStartMuted(!startMuted),
              })
            ) : (
              <button
                type="button"
                aria-pressed={startMuted}
                onClick={() => setStartMuted(!startMuted)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2">
                  {startMuted ? (
                    <VolumeX size={14} className="text-[var(--muted-foreground)]" />
                  ) : (
                    <Volume2 size={14} className="text-[var(--primary)]" />
                  )}
                  <div>
                    <p className="text-xs font-medium text-[var(--foreground)]">
                      {localizeUi("ui.game.gamesetupwizard.startMuted")}
                    </p>
                    <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.game.gamesetupwizard.beginTheGameWithAllAudioMuted")}
                    </p>
                  </div>
                </div>
                <SettingsSwitchTrack checked={startMuted} />
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
            <button
              type="button"
              onClick={() => setAdjustGameAssetsOpen((open) => !open)}
              aria-expanded={adjustGameAssetsOpen}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FolderOpen size={14} className="shrink-0 text-[var(--primary)]" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.adjustGameAssetsForThisGame")}
                  </p>
                  <p className="text-[0.55rem] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.chooseWhichAssetFoldersThisGameMayUseAll")}
                  </p>
                </div>
              </div>
              <ChevronDown
                size={14}
                className={cn(
                  "shrink-0 text-[var(--muted-foreground)] transition-transform",
                  adjustGameAssetsOpen && "rotate-180",
                )}
              />
            </button>
            {adjustGameAssetsOpen && (
              <div className="mt-3 h-[min(60dvh,30rem)] min-h-80 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)]">
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center gap-2 text-xs text-[var(--muted-foreground)]">
                      <Spinner size="sm" />
                      {localizeUi("ui.game.gamesetupwizard.loadingAssets")}
                    </div>
                  }
                >
                  <GameAssetsBrowserView
                    embedded
                    selectFoldersByDefault
                    onClose={() => setAdjustGameAssetsOpen(false)}
                  />
                </Suspense>
              </div>
            )}
          </div>
        </>
      )}

      {step === 6 && (
        <>
          {!pageMode && multiplayerRoster}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--foreground)]">
              <Sparkles size={12} />
              {localizeUi("settings.sections.gamePresentation.title")}
            </label>
            <Select
              label={localizeUi("settings.sections.gamePresentation.title")}
              value={gamePresentation === "anime" ? "anime" : "standard"}
              onChange={setGamePresentation}
              className={GAME_SETUP_INPUT_CLASS}
              options={[
                { value: "standard", label: localizeUi("ui.game.gamesetupwizard.standard") },
                { value: "anime", label: localizeUi("ui.game.gamesetupwizard.storyboardOptimized") },
              ]}
            />
            <p className="mt-1 text-[0.575rem] leading-relaxed text-[var(--muted-foreground)]">
              {gamePresentation === "anime"
                ? localizeUi("ui.game.gamesetupwizard.storyboardOptimizedNarrationDescription")
                : localizeUi("ui.game.gamesetupwizard.usesTheStandardFlexibleGameModeNarrationAndMedia")}
            </p>
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--foreground)]">
              <Feather size={12} />
              {localizeUi("ui.game.gamesetupwizard.basePromptPreset")}
            </label>
            <PresetPickerField
              value={promptPresetId ?? ""}
              presets={promptPresets}
              ariaLabel={localizeUi("ui.game.gamesetupwizard.basePromptPreset")}
              triggerClassName={GAME_SETUP_INPUT_CLASS}
              onChange={(id) => handlePromptPresetChange(id || null)}
            />
            <p className="mt-1 text-[0.575rem] leading-relaxed text-[var(--muted-foreground)]">
              {gamePresentation === "anime"
                ? localizeUi("ui.game.gamesetupwizard.theStoryboardGamePromptReplacesTheSelectedPresetS")
                : localizeUi("ui.game.gamesetupwizard.usesTheGameModePromptFromTheSelectedPreset")}
            </p>
          </div>

          <div>
            <label
              htmlFor={`${sheetFieldId}-instructions`}
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--foreground)]"
            >
              <Feather size={12} />
              {localizeUi("ui.game.gamesetupwizard.extraInstructions")}
            </label>
            <textarea
              id={`${sheetFieldId}-instructions`}
              value={gameSpecialInstructions}
              onChange={(event) => setGameSpecialInstructions(event.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.writeInTheStyleOfTerryPratchett")}
              rows={4}
              maxLength={2000}
              className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-all placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)]/40"
            />
            <div className="mt-1 flex justify-end text-[0.5625rem] text-[var(--muted-foreground)]">
              {gameSpecialInstructions.length}/2000
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
            <button
              type="button"
              onClick={() => setCustomGamePromptEnabled((enabled) => !enabled)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Feather
                  size={14}
                  className={customGamePromptEnabled ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.gmPrompt")}
                  </p>
                  <p className="text-[0.55rem] text-[var(--muted-foreground)]">
                    {customGamePromptEnabled
                      ? gameSystemPromptEdited
                        ? localizeUi("ui.game.gamesetupwizard.customPromptWillOverrideTheSelectedPrompt")
                        : localizeUi("ui.game.gamesetupwizard.previewingTheSelectedPromptEditItToOverride")
                      : gamePresentation === "anime"
                        ? localizeUi("ui.game.gamesetupwizard.usingStoryboardGamePrompt")
                        : selectedPromptPresetName
                          ? localizeUi("ui.game.gamesetupwizard.usingValue1", {
                              value1: selectedPromptPresetName,
                            })
                          : localizeUi("ui.game.gamesetupwizard.usingDefaultGamePrompt")}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[0.5625rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                  {customGamePromptEnabled
                    ? gameSystemPromptEdited
                      ? localizeUi("settings.notifications.customSound.status.custom")
                      : localizeUi("settings.notifications.customSound.actions.preview")
                    : gamePresentation === "anime"
                      ? localizeUi("ui.game.gamesurfacecomponent.storyboard")
                      : selectedPromptPresetName
                        ? localizeUi("chat.toolbar.preset")
                        : localizeUi("ui.noodle.noodlehome.default")}
                </span>
                <div
                  className={cn(
                    "flex h-5 w-8 items-center rounded-full px-0.5 transition-colors",
                    customGamePromptEnabled ? "bg-[var(--primary)]" : "bg-[var(--secondary)]",
                  )}
                >
                  <div
                    className={cn(
                      "h-4 w-4 rounded-full bg-white transition-transform",
                      customGamePromptEnabled && "translate-x-3.5",
                    )}
                  />
                </div>
              </div>
            </button>

            {customGamePromptEnabled && (
              <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                <textarea
                  value={gameSystemPromptDraft}
                  onChange={(event) => {
                    setGameSystemPromptDraft(event.target.value);
                    setGameSystemPromptEdited(true);
                  }}
                  rows={10}
                  maxLength={16000}
                  className="max-h-72 min-h-48 w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-all placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)]/40"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[0.5625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamesetupwizard.leavingThisUnchangedKeepsTheSelectedPresentationOrPreset")}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setGameSystemPromptDraft(effectiveGameSystemPrompt);
                      setGameSystemPromptEdited(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                  >
                    <RotateCcw size={11} />
                    {localizeUi("ui.game.gamesetupwizard.resetToSelected")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );

  // ── New layout: setup is the page in the game's own tab, like chat setup (owner 2026-11-22) ──
  const pageInput = GAME_SETUP_INPUT_CLASS;
  const learnedIdeas = (
    group: "settings" | "goals" | "preferences",
    values: string[],
    apply: (value: string) => void,
  ): IdeaItem[] =>
    values.map((value) => ({
      value,
      label: value,
      group: localizeUi("game.setupPage.fromEarlierGames"),
      onForget: () => forgetGameSetupOption(group, value),
      forgetLabel: localizeUi("ui.game.learnedoptionchips.forgetValue1", { value1: value }),
      onPick: () => apply(value),
    }));
  const suggestionIdeas = (values: string[]): IdeaItem[] =>
    values.map((value) => ({
      value,
      label: value === SURPRISE_SUGGESTION ? localizeUi("game.setup.suggestions.surprise") : value,
      icon: value === SURPRISE_SUGGESTION ? <Sparkles size={13} aria-hidden="true" /> : undefined,
      group: localizeUi("game.setupPage.suggestions"),
    }));
  const playsCya = gamePlaysCya(activeRuleset?.definition, cyaOptions);
  const combatStyleOptions = listCombatStyles()
    .filter((id) => (id === "cya" ? playsCya : !combatStyles || combatStyles.includes(id)))
    .map((id) => ({
      value: id,
      label:
        id === "classic"
          ? localizeUi("ui.game.gamesetupwizard.classic")
          : id === "tactical"
            ? localizeUi("ui.game.gamesetupwizard.tactical")
            : id === "cya"
              ? localizeUi("game.combat.preference.cya")
              : id === "narrated"
                ? localizeUi("game.combat.preference.narrated")
                : (getCombatStyle(id).label ?? id),
    }));
  const combatHint =
    combatStyle === "classic"
      ? localizeUi("game.combat.preference.classicDescription")
      : combatStyle === "tactical"
        ? localizeUi("game.combat.preference.tacticalDescription")
        : combatStyle === "cya"
          ? localizeUi("game.combat.preference.cyaDescription")
          : combatStyle === "narrated"
            ? localizeUi("game.combat.preference.narratedDescription")
            : undefined;
  const pageSwitch = (props: {
    label: string;
    description?: string;
    checked: boolean;
    onChange: (value: boolean) => void;
    disabled?: boolean;
  }) => <SettingsSwitch className="ov-gsp__switch" labelPosition="start" labelClassName="flex-1" {...props} />;

  const renderPageGame = () => (
    <SetupSection title={localizeUi("game.setupPage.game")}>
      <OvRow
        label={localizeUi("ui.game.gamesetupwizard.sceneEffectsConnection")}
        hint={localizeUi("ui.game.gamesetupwizard.handlesBackgroundsMusicWeatherAndCinematicEffectsAfterEach")}
        top
      >
        <div className="ov-grow ov-setup__field">
          <ConnectionSelect
            job={localizeUi("connections.picker.job.sceneEffects")}
            value={sceneModelValue === "local" ? LOCAL_SIDECAR_CONNECTION_ID : sceneConnectionId}
            onChange={(id) => {
              if (id === LOCAL_SIDECAR_CONNECTION_ID) {
                setUseLocalScene(true);
                setSceneConnectionId(null);
              } else {
                setUseLocalScene(false);
                setSceneConnectionId(id);
              }
            }}
            defaultLabel={localizeUi("ui.game.gamesetupwizard.skipUseInlineTagsFromGm")}
            includeLocalSidecar={sidecarAvailable}
            className={pageInput}
          />
        </div>
      </OvRow>
      {pageSwitch({
        label: localizeUi("game.setupPage.customParameters"),
        description: localizeUi("ui.game.gamesetupwizard.leaveThisOffToUseTheSelectedConnectionS"),
        checked: customizeParameters,
        onChange: setCustomizeParameters,
      })}
      {customizeParameters && (
        <div className="ov-gsp__nested">
          <GenerationParametersFields
            value={generationParameters}
            provider={selectedGmConnection?.provider ?? null}
            model={selectedGmConnection?.model ?? null}
            baseUrl={typeof selectedGmConnection?.baseUrl === "string" ? selectedGmConnection.baseUrl : null}
            treatAsLocalEndpoint={selectedGmConnection?.treatAsLocalEndpoint}
            modelCapabilities={gmModelCapabilities}
            onChange={setGenerationParameters}
          />
        </div>
      )}
      {isNewGame && !mapPack && (
        <OvRow
          label={localizeUi("game.style.label")}
          hint={localizeUi(
            !overworldEnabled
              ? "game.style.classic.description"
              : gameStyle === "overworld"
                ? "game.style.overworld.description"
                : "game.style.classic.description",
          )}
          top
        >
          {/* With Overworld not ready there is one mode: say which, instead of a picker with one choice (p8-20). */}
          {!overworldEnabled ? (
            <div className="ov-grow ov-setup__field" data-testid="game-style-chooser">
              {/* Plain text in the row's description size, so it does not read as a control (panel p8-15). */}
              <p className="ov-setup__sub m-0">{localizeUi("game.style.classic.title")}</p>
            </div>
          ) : (
            <div className="ov-grow ov-setup__field" data-testid="game-style-chooser">
              <Select
                label={localizeUi("game.style.label")}
                value={gameStyle}
                options={[
                  { value: "overworld", label: localizeUi("game.style.overworld.title") },
                  { value: "classic", label: localizeUi("game.style.classic.title") },
                ]}
                onChange={(style) => setGameStyle(style === "overworld" ? "overworld" : "classic")}
                disabled={isLoading}
                className={pageInput}
              />
            </div>
          )}
        </OvRow>
      )}
      {isNewGame && !multiplayerPlayers && (
        <NewGameExperienceChooser
          experiences={experiences}
          activeId={activeExperience?.id ?? null}
          onSelect={selectExperience}
          seed={experienceSeed}
          onSeedChange={setExperienceSeed}
          onRandomize={() => setExperienceSeed(String(crypto.getRandomValues(new Uint32Array(1))[0]))}
          seedInvalid={experienceSeedInvalid}
          launching={isLoading}
        />
      )}
      {experienceImportNotice && (
        <p role="status" className="ov-setup__sub">
          {experienceImportNotice}
        </p>
      )}
    </SetupSection>
  );

  const renderPageWorld = () => (
    <SetupSection title={localizeUi("game.setupPage.world")}>
      <OvRow label={localizeUi("game.setupPage.genre")}>
        <div className="ov-grow ov-setup__field">
          <OvMultiPick
            label={localizeUi("game.setupPage.genre")}
            options={GENRES}
            learned={learnedGameSetupOptions?.genres ?? []}
            value={genres}
            onChange={(next) => {
              genresChosenRef.current = true;
              setGenres(next);
            }}
            onForget={(value) => forgetGameSetupOption("genres", value)}
            placeholder={localizeUi("game.setupPage.pickGenres")}
            addLabel={localizeUi("game.setupPage.addYourOwn")}
            className={pageInput}
          />
        </div>
      </OvRow>
      <OvRow label={<label htmlFor={`${activeChatId}:setting`}>{localizeUi("ui.game.gamesetupwizard.setting")}</label>}>
        <div className="ov-grow ov-setup__field ov-gsp__withideas">
          <input
            id={`${activeChatId}:setting`}
            type="text"
            value={setting}
            onChange={(e) => setSetting(e.target.value)}
            placeholder={localizeUi("ui.game.gamesetupwizard.describeYourWorld")}
            className={pageInput}
          />
          <OvIdeasMenu
            title={localizeUi("game.setupPage.settingIdeas")}
            buttonLabel={localizeUi("game.setupPage.ideas")}
            items={[...suggestionIdeas(settingSuggestions), ...learnedIdeas("settings", learnedSettings, setSetting)]}
            onPick={(value) => applySuggestion(setSetting, value)}
          />
        </div>
      </OvRow>
      <OvRow label={localizeUi("game.setupPage.tone")}>
        <div className="ov-grow ov-setup__field">
          <OvMultiPick
            label={localizeUi("game.setupPage.tone")}
            options={TONES}
            learned={learnedGameSetupOptions?.tones ?? []}
            value={tones}
            onChange={setTones}
            onForget={(value) => forgetGameSetupOption("tones", value)}
            placeholder={localizeUi("game.setupPage.pickTones")}
            addLabel={localizeUi("game.setupPage.addYourOwn")}
            className={pageInput}
          />
        </div>
      </OvRow>
      <OvRow label={localizeUi("ui.game.gamesetupwizard.difficulty")}>
        <div className="ov-grow ov-setup__field">
          <Select
            label={localizeUi("ui.game.gamesetupwizard.difficulty")}
            value={difficulty}
            options={DIFFICULTIES.map((value) => ({ value, label: value }))}
            onChange={setDifficulty}
            className={pageInput}
          />
        </div>
      </OvRow>
      <OvRow
        label={localizeUi("game.setupPage.combat")}
        hint={
          combatStyles && activeRuleset
            ? localizeUi("game.ruleset.setup.combatStylesLimited", { name: activeRuleset.definition.name })
            : combatHint
        }
        top
      >
        <div className="ov-grow ov-setup__field">
          <Select
            label={localizeUi("game.setupPage.combat")}
            value={combatStyle}
            options={combatStyleOptions}
            onChange={(id) => setCombatStyle(id as GameCombatStyle)}
            className={pageInput}
          />
        </div>
      </OvRow>
      {/* All of these are for the battle screens, which Narrated and Choose Your Action never open. */}
      {combatStyle !== "narrated" && combatStyle !== "cya" && (
        <div className="ov-gsp__nested">
          {pageSwitch({
            label: localizeUi("game.combat.director.setupLabel"),
            description: localizeUi("game.combat.director.setupHelp"),
            checked: gmBossControl,
            onChange: setGmBossControl,
          })}
          {gmBossControl &&
            pageSwitch({
              label: localizeUi("game.combat.director.namedLabel"),
              description: localizeUi("game.combat.director.namedHelp"),
              checked: gmNamedControl,
              onChange: setGmNamedControl,
            })}
          {pageSwitch({
            label: localizeUi("game.combat.director.companionsLabel"),
            description: localizeUi("game.combat.director.companionsHelp"),
            checked: companionsOnTheirOwn,
            onChange: setCompanionsOnTheirOwn,
          })}
          {pageSwitch({
            label: localizeUi("game.combat.director.cruelLabel"),
            description: localizeUi("game.combat.director.cruelHelp"),
            checked: cruelOpponents,
            onChange: setCruelOpponents,
          })}
          {classicClasses &&
            pageSwitch({
              label: localizeUi("game.combat.director.permadeathLabel"),
              description: localizeUi("game.combat.director.permadeathHelp"),
              checked: permadeath,
              onChange: setPermadeath,
            })}
        </div>
      )}
      {!isNewGame && chatMetadata?.gameRuleset != null && (
        <GameRulesetUpdate chatId={activeChatId} pin={chatMetadata.gameRuleset} variant="wizard" />
      )}
      {/* Always shown: with no ruleset installed it says the game plays Marinara's own rules and
          where to make or import one, so a new player learns rulesets exist. */}
      <GameSetupRulesChooser
        rulesets={rulesets}
        activeId={activeRuleset?.definition.id ?? null}
        combatStyle={combatStyle}
        layerIds={activeLayerIds}
        onSelect={(id) => {
          setRulesetId(id);
          setRulesetLayerIds([]);
          setRulesetImportNotice(null);
        }}
        onToggleLayer={(layerId) =>
          setRulesetLayerIds((current) =>
            activeRuleset ? toggleRulesetLayer(activeRuleset.definition, current, layerId) : current,
          )
        }
      />
      {rulesetImportNotice && (
        <p role="status" className="ov-setup__sub">
          {rulesetImportNotice}
        </p>
      )}
      {isNewGame && (mapPack || mapPackUnreadable) && (
        <MapPackLock
          name={activeExperience?.manifest.name ?? ""}
          pack={mapPack}
          error={mapPackQuery.error instanceof Error ? mapPackQuery.error.message : null}
          worldPath={mapPackWorld?.path ?? null}
          onPickWorld={(path) => activeExperience && setMapPackPick({ experienceId: activeExperience.id, path })}
        />
      )}
      {isNewGame && overworldChosen && !mapPack && !mapPackUnreadable && !mapPackPending && (
        <GameSetupWorldKitChooser
          required
          kit={worldKit}
          onChange={chooseWorldKit}
          onImportWorld={(kit, world, story, snapshot) => {
            chooseWorldKit(kit);
            setWorldDraft(worldDraftFromWorld(world, story, snapshot));
          }}
          writeRequest={worldWriteRequest}
        />
      )}
      {checkedWorldKit?.ok && !mapPackWorld && !mapPackUnreadable && !mapPackPending && (
        <GameSetupWorldChooser
          required
          kit={checkedWorldKit.kit}
          draft={worldDraft}
          onChange={setWorldDraft}
          lorebooks={lorebooks}
          request={worldWriteRequest && { ...worldWriteRequest, playerGoals: playerGoals || undefined }}
        />
      )}
      <OvRow
        label={localizeUi("game.setupPage.rating")}
        hint={
          rating === "nsfw"
            ? localizeUi("ui.game.gamesetupwizard.nsfwSexualContentOnlyHelp")
            : localizeUi("ui.game.gamesetupwizard.sfwSexualContentOnlyHelp")
        }
        top
      >
        <div className="ov-grow ov-setup__field">
          <Select
            label={localizeUi("game.setupPage.rating")}
            value={rating}
            options={[
              { value: "sfw", label: localizeUi("ui.game.gamesetupwizard.sfw") },
              { value: "nsfw", label: localizeUi("ui.game.gamesetupwizard.nsfw") },
            ]}
            onChange={(value) => setRating(value === "nsfw" ? "nsfw" : "sfw")}
            className={pageInput}
          />
          <details className="ov-gsp__details">
            <summary>{localizeUi("ui.game.gamesetupwizard.editRatingGuidelines")}</summary>
            <textarea
              value={ratingGuidelinesDraft ?? defaultGameRatingGuidelines(rating, ratingOptions)}
              onChange={(e) =>
                // Text that matches the built-in guidelines stays unset, so it keeps following the rating.
                setRatingGuidelinesDraft(
                  e.target.value === defaultGameRatingGuidelines(rating, ratingOptions) ? null : e.target.value,
                )
              }
              aria-label={localizeUi("ui.game.gamesetupwizard.editRatingGuidelines")}
              maxLength={GAME_RATING_GUIDELINES_MAX_CHARS}
              rows={7}
              spellCheck={false}
              className={cn(pageInput, "resize-y font-mono")}
            />
            <div className="ov-gsp__detailsfoot">
              <span>{localizeUi("ui.game.gamesetupwizard.ratingGuidelinesHelp")}</span>
              {ratingGuidelinesDraft !== null && (
                <button type="button" className="ov-setup__btn" onClick={() => setRatingGuidelinesDraft(null)}>
                  {localizeUi("ui.game.gamesetupwizard.resetRatingGuidelines")}
                </button>
              )}
            </div>
          </details>
        </div>
      </OvRow>
      <div className="ov-gsp space-y-4">
        <GameStoryBoundariesFields
          compact
          value={{ storyStyle, violence: ratingOptions.violence, contentBoundaries }}
          onChange={(patch) => {
            if (patch.storyStyle) setStoryStyle(patch.storyStyle);
            if (patch.violence) setViolence(patch.violence);
            if (patch.contentBoundaries !== undefined) setContentBoundaries(patch.contentBoundaries);
          }}
        />
      </div>
      <OvRow
        label={<label htmlFor={`${activeChatId}:language`}>{localizeUi("settings.application.language.label")}</label>}
        hint={localizeUi("ui.game.gamesetupwizard.allNarrationAndDialogueWillBeWrittenInThis")}
        top
      >
        <div className="ov-grow ov-setup__field ov-gsp__withideas">
          <input
            id={`${activeChatId}:language`}
            type="text"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder={localizeUi("ui.game.gamesetupwizard.english")}
            className={pageInput}
          />
          <OvIdeasMenu
            title={localizeUi("game.setupPage.languages")}
            buttonLabel={localizeUi("game.setupPage.pick")}
            icon={<Globe2 size={13} aria-hidden="true" />}
            items={GAME_LANGUAGE_OPTIONS.map((option) => ({
              value: option.label,
              label: option.label === option.value ? option.label : `${option.label} (${option.value})`,
            }))}
            onPick={setLanguage}
          />
        </div>
      </OvRow>
      {pageSwitch({
        label: localizeUi("ui.chatSettings.translationsection.autoTranslateResponses"),
        description: autoTranslate ? undefined : localizeUi("game.setup.translation.help"),
        checked: autoTranslate,
        onChange: setAutoTranslate,
      })}
      {autoTranslate && (
        <OvRow
          label={
            <label htmlFor={`${activeChatId}:my-language`}>
              {localizeUi("ui.chatSettings.translationsection.myLanguage")}
            </label>
          }
          hint={localizeUi("game.setup.translation.help")}
          top
        >
          <div className="ov-grow ov-setup__field">
            <input
              id={`${activeChatId}:my-language`}
              value={translationLanguage}
              onChange={(event) => setTranslationLanguage(event.target.value)}
              maxLength={100}
              className={pageInput}
            />
          </div>
        </OvRow>
      )}
    </SetupSection>
  );

  const renderPageParty = () => (
    <SetupSection title={localizeUi("game.setupPage.gameMaster")}>
      <OvRow
        label={localizeUi("game.setupPage.gameMaster")}
        hint={
          gmMode === "standalone"
            ? localizeUi("ui.game.gamesetupwizard.aSnarkyNarratorRunningTheShow")
            : localizeUi("ui.game.gamesetupwizard.useAnExistingCharacterAsGm")
        }
        top
      >
        <div className="ov-grow ov-setup__field">
          <Select
            label={localizeUi("game.setupPage.gameMaster")}
            value={gmMode}
            options={[
              { value: "standalone", label: localizeUi("ui.game.gamesetupwizard.standaloneGm") },
              { value: "character", label: localizeUi("ui.game.gamesetupwizard.characterGm") },
            ]}
            onChange={(mode) => setGmMode(mode as GameGmMode)}
            className={pageInput}
          />
          {/* The Game Master's voice, under who runs the game; shown only once a voice is set up. */}
          <GameVoicePicker
            gmVoice={gmVoice}
            onChange={(voice) => {
              gmVoiceEdited.current = true;
              setGmVoice(voice);
            }}
          />
        </div>
      </OvRow>
      {gmMode === "character" && (
        <OvRow label={localizeUi("game.setupPage.gmCharacter")} top>
          <div className="ov-grow ov-setup__field">
            <CharacterSelect kind="character" allowNone value={gmCharacterId} onChange={setGmCharacterId} />
          </div>
        </OvRow>
      )}
      {activeRuleset && (
        <GameSetupRulesetSheetStatus
          ruleset={activeRuleset}
          partyCharacterIds={partyCharacterIds}
          personaId={personaId}
        />
      )}
      <div className="ov-gsp space-y-4">
        <GameDmFields value={dmFields} onChange={changeDmFields} multiplayer={!!multiplayerPlayers} hideStory />
        <GameSetupGmIntro
          value={gameIntro}
          onChange={setGameIntro}
          {...(experienceIntro ? { experience: experienceIntro } : {})}
        />
      </div>
      <OvRow
        label={<label htmlFor={`${activeChatId}:preferences`}>{localizeUi("game.setupPage.preferences")}</label>}
        hint={localizeUi("ui.game.gamesetupwizard.optional")}
        top
      >
        <div className="ov-grow ov-setup__field">
          <div className="ov-gsp__withideas is-top">
            <textarea
              id={`${activeChatId}:preferences`}
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.anyExtraDetailsForTheGm")}
              rows={3}
              className={cn(pageInput, "resize-y")}
            />
            <OvIdeasMenu
              title={localizeUi("game.setupPage.preferenceIdeas")}
              buttonLabel={localizeUi("game.setupPage.ideas")}
              items={[
                ...preferenceSuggestions.map((value) => ({
                  value,
                  label: value,
                  group: localizeUi("game.setupPage.suggestions"),
                })),
                ...learnedIdeas("preferences", learnedPreferences, setPreferences),
              ]}
              onPick={(value) => setPreferences((prev) => (prev ? `${prev}, ${value.toLowerCase()}` : value))}
            />
          </div>
          {rememberedSetupText.preferences && preferences === rememberedSetupText.preferences && (
            <RememberedTextNote onClear={() => setPreferences("")} />
          )}
        </div>
      </OvRow>
      {multiplayerRoster}
    </SetupSection>
  );

  /**
   * The quick path (panel p8-03): the party, who's playing, the goal and the Game Master's model, then Start. The
   * game, world, Game Master and content settings sit folded under More options on the same page.
   */
  const renderPageQuick = () => (
    <SetupSection title={localizeUi("game.setupPage.whosPlaying")}>
      {multiplayerPlayers ? <p className="ov-setup__sub">{localizeUi("multiplayer.game.preparationHelp")}</p> : null}
      <OvRow
        label={
          multiplayerPlayers
            ? localizeUi("multiplayer.game.aiCompanions", { count: partyCharacterIds.length })
            : localizeUi("game.setupPage.partyMembers")
        }
        top
      >
        <div className="ov-grow ov-setup__field">
          <CharacterSelect
            kind="character"
            multiple
            value={partyCharacterIds}
            onChange={setPartyCharacterIds}
            exclude={gmCharacterId ? [gmCharacterId] : undefined}
            getCharactersFor={`${activeChatId}:party`}
          />
          {characterFolders.length > 0 && (
            <div className="ov-gsp__folderadd">
              <Select
                label={localizeUi("ui.game.gamesetupwizard.addPartyMembersFromFolder")}
                placeholder={localizeUi("ui.noodle.noodlehome.addFromFolder")}
                value={null}
                options={characterFolderChoices.map((folder) => {
                  const newCount = folder.characterIds.filter(
                    (id) => validCharacterIds.has(id) && id !== gmCharacterId && !partyCharacterIds.includes(id),
                  ).length;
                  return {
                    value: folder.id,
                    label: folder.name,
                    description:
                      newCount > 0
                        ? localizeUi("ui.game.gamesetupwizard.value1New", { value1: newCount })
                        : localizeUi("ui.game.gamesetupwizard.allAdded"),
                  };
                })}
                onChange={addPartyMembersFromFolder}
                className={pageInput}
              />
            </div>
          )}
          {/* A card the game needs may not be in the library yet. The import window opens over the page,
              which keeps everything entered, and the card joins the picker above (#9868). */}
          <p className="ov-gsp__import">
            <button
              type="button"
              className="ov-setup__link"
              onClick={() => openModal("import-character")}
              disabled={isLoading}
            >
              <FileDown size={13} aria-hidden="true" />
              {localizeUi("ui.modals.importcharactermodal.importCharacter")}
            </button>
          </p>
        </div>
      </OvRow>
      {/* Who you play with, then who you are: the order of the Conversation and Roleplay setup pages (QC panel 7, p1-07). */}
      {!multiplayerPlayers && !dmWrites && (
        <OvRow label={localizeUi("chat.setupPage.yourPersona")} top>
          <div className="ov-grow ov-setup__field">
            <CharacterSelect
              kind="persona"
              allowNone
              withCharacters={false}
              value={personaId ? { persona: personaId } : null}
              onChange={(next) => setPersonaId(next && "persona" in next ? next.persona : null)}
            />
          </div>
        </OvRow>
      )}
      <div className="ov-gsp">
        <GameDmFields value={dmFields} onChange={changeDmFields} storyOnly />
      </div>
      <OvRow label={<label htmlFor={`${activeChatId}:goals`}>{localizeUi("game.setupPage.playerGoals")}</label>} top>
        <div className="ov-grow ov-setup__field">
          <div className="ov-gsp__withideas is-top">
            <textarea
              id={`${activeChatId}:goals`}
              value={playerGoals}
              onChange={(e) => setPlayerGoals(e.target.value)}
              placeholder={localizeUi("ui.game.gamesetupwizard.whatDoYouWantToAchieve")}
              rows={3}
              className={cn(pageInput, "resize-y")}
            />
            <OvIdeasMenu
              title={localizeUi("game.setupPage.goalIdeas")}
              buttonLabel={localizeUi("game.setupPage.ideas")}
              items={[...suggestionIdeas(goalSuggestions), ...learnedIdeas("goals", learnedGoals, setPlayerGoals)]}
              onPick={(value) => applySuggestion(setPlayerGoals, value)}
            />
          </div>
          {rememberedSetupText.playerGoals && playerGoals === rememberedSetupText.playerGoals && (
            <RememberedTextNote onClear={() => setPlayerGoals("")} />
          )}
        </div>
      </OvRow>
      <OvRow
        // "Model", as on the other setup pages; the hint says it is the Game Master's (QC panel 7, p1-07).
        label={<label htmlFor={`${activeChatId}:gm-model`}>{localizeUi("chat.settings.connectionModel.label")}</label>}
        hint={localizeUi("ui.game.gamesetupwizard.gmModelHint")}
        top
      >
        <div className="ov-grow ov-setup__field">
          {/* `required`: an empty GM Model means "not picked yet" (Create world stays off), never "follow Main". */}
          <ConnectionSelect
            required
            id={`${activeChatId}:gm-model`}
            job={localizeUi("connections.picker.job.gameMaster")}
            value={gmConnectionId}
            onChange={setGmConnectionId}
            defaultLabel={localizeUi("ui.game.gamesetupwizard.selectAConnection")}
            className={pageInput}
          />
          {languageConnections.length === 0 && <NeedsModelChip kind="chat" className="mt-1" />}
        </div>
      </OvRow>
    </SetupSection>
  );

  const pageMissing = !gmConnectionId ? localizeUi("game.setupPage.needsModel") : canStartMessage;
  /** Something under More options must be fixed before Start works, so that part unfolds to show it. */
  const foldedFieldNeedsFix =
    experienceSeedInvalid ||
    !!introProblem ||
    mapPackUnreadable ||
    !!(checkedWorldKit && !checkedWorldKit.ok) ||
    !!(checkedWorld && !checkedWorld.ok) ||
    (enableAgents && hierarchicalMapsInstalled && !!draftSpatialMap && !spatialMapTargetLocationCountValid);
  const pageFailure = setupFailureMessage ? (
    <div role="alert" className="ov-gsp__failure">
      <p>{setupFailureMessage}</p>
      {onDismissSetupFailure && (
        <button
          type="button"
          onClick={onDismissSetupFailure}
          aria-label={localizeUi("ui.game.gamesurfacecomponent.setupFailureDismiss")}
          className="ov-setup__close"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  ) : null;

  if (pageMode) {
    return (
      <>
        <SetupPage
          kind="game"
          eyebrow={localizeUi("navigation.chatSidebar.new.game")}
          title={
            <SetupTitleField
              name={gameName}
              placeholder={localizeUi("ui.game.gamesetupwizard.nameYourAdventure")}
              onRename={setGameName}
            />
          }
          subtitle={localizeUi("game.setupPage.intro")}
          onClose={() => void cancelSetup()}
          inert={isLoading}
          footer={pageFailure}
          bar={
            <>
              {isLoading && onStopGeneration ? (
                <button type="button" className="ov-setup__btn" onClick={onStopGeneration}>
                  {localizeUi("game.setup.stopGeneration")}
                </button>
              ) : (
                <button
                  type="button"
                  className="ov-setup__btn"
                  onClick={() => ovImportInputRef.current?.click()}
                  disabled={isLoading || !setupImportResourcesReady}
                  aria-label={localizeUi("ui.game.gamesetupwizard.importSetup")}
                  title={localizeUi("ui.game.gamesetupwizard.importASetupDownloadedFromAnotherCampaignYouCan")}
                >
                  <FileDown size={14} aria-hidden="true" />
                  {/* One label on every width (QC panel 5, X14); on a phone the icon alone, like Export beside it, so
                      Save as default and Start keep one row as on the other setup pages (owner call 14). */}
                  <span className="ov-setup__wide">{localizeUi("ui.game.gamesetupwizard.importSetup")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportSetup}
                disabled={isLoading || setupDownloadBlocked}
                className="ov-setup__btn"
                aria-label={localizeUi("ui.game.gamesetupsummary.exportSetup")}
                title={localizeUi("ui.game.gamesetupsummary.exportSetupHint")}
              >
                {/* Export uses the out-arrow, as in every Library ⋯ menu; Import the in-arrow (QC panel 7, p6-10). The
                    word shows where the bar has room and stays the button's name on a phone. */}
                <Upload size={14} aria-hidden="true" />
                <span className="ov-setup__wide">{localizeUi("ui.game.gamesetupsummary.exportSetup")}</span>
              </button>
              <span className="ov-setup__status" role="status">
                {isLoading ? (
                  <>
                    <span>
                      {isDraftingMap
                        ? localizeUi("ui.game.gamesetupwizard.draftingMap")
                        : isLinkingSharedWorld
                          ? localizeUi("ui.game.gamesetupwizard.linkingWorld")
                          : generationElapsedSeconds >= 60
                            ? localizeUi("game.setup.stillWaiting")
                            : localizeUi("game.setupPage.creating")}
                    </span>
                    <span className="tabular-nums">
                      {localizeUi("game.timer.seconds", { seconds: generationElapsedSeconds })}
                    </span>
                  </>
                ) : (
                  pageMissing
                )}
              </span>
              {isNewGame && !multiplayerPlayers && (
                <span className="ov-setup__defaults">
                  <button
                    type="button"
                    className="ov-hit-y rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                    onClick={handleDefaultsAction}
                    disabled={isLoading || !setupImportResourcesReady}
                  >
                    {localizeUi(defaultsApplied ? "chat.wizard.defaults.reset" : "chat.wizard.defaults.save")}
                  </button>
                </span>
              )}
              <button
                type="button"
                data-setup-start
                onClick={handleComplete}
                disabled={isLoading}
                aria-disabled={!canStart || undefined}
                className={cn("ov-setup__btn is-primary", !canStart && "is-waiting")}
              >
                {isLoading ? <Spinner size="sm" /> : <Wand2 size={14} aria-hidden="true" />}
                {/* Just "Start" on every width and in every mode (owner call); a shared game is reviewed before it starts. */}
                {multiplayerPlayers ? localizeUi("multiplayer.game.review") : localizeUi("chat.setupPage.start")}
              </button>
            </>
          }
        >
          {/* Import setup's file picker sits on the page, not in the bar, where it took a gap of the phone row. */}
          <input
            ref={ovImportInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(event) => void handleImportSetupFile(event)}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />
          {importedSetupNotice && (
            <p className="ov-gsp__notice" role="status" aria-live="polite">
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>{importedSetupNotice}</span>
            </p>
          )}
          {missingImportedEntryCount > 0 && (
            <p role="status" className="ov-setup__sub">
              {localizeUi("game.setupLore.missingImport", { count: missingImportedEntryCount })}
            </p>
          )}
          {renderPageQuick()}
          {/* Opens by itself when what holds Start back is one of its fields (a world kit or map to fix). */}
          <SetupMoreOptions summary={localizeUi("game.setupPage.more")} openWhen={foldedFieldNeedsFix}>
            {!multiplayerPlayers && <MultiplayerPrepareButton chatId={activeChatId} />}
            {renderPageGame()}
            {renderPageWorld()}
            {renderPageParty()}
            <SetupBlock title={localizeUi("chat.setupPage.lorebooks")}>
              <div className="ov-gsp space-y-4">{renderStep(4)}</div>
            </SetupBlock>
            <SetupBlock title={localizeUi("game.setupPage.features")}>
              <div className="ov-gsp space-y-4">{renderStep(5)}</div>
            </SetupBlock>
            <SetupBlock title={localizeUi("game.setupPage.gmInstructions")}>
              <div className="ov-gsp space-y-4">{renderStep(6)}</div>
            </SetupBlock>
          </SetupMoreOptions>
        </SetupPage>
        {legacyExperienceDialog}
        {spatialTemplatePicker}
      </>
    );
  }

  return (
    <>
      {/* Just under the body-level pickers it opens (Modal, z-[10000]). On iPhone WebKit the app shell is no
          stacking context, so a higher layer here would cover the "Model for …" and character pickers.
          The new layout shows the setup page instead. */}
      <div
        className="fixed inset-0 z-[9998] bg-black/45 backdrop-blur-[2px]"
        onClick={isLoading ? undefined : () => void cancelSetup()}
      />
      <div
        className={cn(
          "fixed inset-0 z-[9999] flex items-center justify-center p-3 pointer-events-none max-md:pt-[max(0.75rem,env(safe-area-inset-top))] max-md:pb-[max(0.75rem,var(--mari-bottom-clearance))] sm:p-4",
        )}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep.key}
            ref={panelRef}
            tabIndex={-1}
            data-component="GameSetupWizard"
            data-game-setup-step={localizeUi(currentStep.title)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="game-setup-wizard-title"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className={cn(GAME_SETUP_WIZARD_PANEL_CLASS, adjustGameAssetsOpen && "max-w-5xl")}
          >
            <div className={cn(NEUTRAL_PANEL_HEADER, "flex shrink-0 items-center justify-between")}>
              <h3 id="game-setup-wizard-title" className={NEUTRAL_PANEL_TITLE}>
                {localizeUi("navigation.chatSidebar.new.game")}
              </h3>

              <button
                type="button"
                onClick={() => void cancelSetup()}
                disabled={isLoading}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-wait disabled:opacity-40"
                aria-label={localizeUi("ui.game.gamesetupwizard.closeSetup")}
              >
                <X size="0.875rem" />
              </button>
            </div>

            <div
              className={cn(NEUTRAL_PANEL_SCROLL_AREA, "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4")}
            >
              <h4 className="text-sm font-semibold text-[var(--foreground)]">{localizeUi(currentStep.title)}</h4>
              <p className={cn(NEUTRAL_PANEL_SUBTITLE, "mb-4")}>{localizeUi(currentStep.body)}</p>
              <div className="space-y-4">{renderStep(step)}</div>
            </div>

            <div className="shrink-0 border-t border-[var(--border)]/70 px-5 py-3">
              {isLoading && (
                <div className="mb-3">
                  <div className="flex items-center justify-between gap-3 text-[0.6875rem]">
                    <span className="font-medium text-[var(--foreground)]" role="status" aria-live="polite">
                      {isDraftingMap
                        ? localizeUi("ui.game.gamesetupwizard.theWorldIsReadyNowDraftingItsMapFor")
                        : isLinkingSharedWorld
                          ? localizeUi("ui.game.gamesetupwizard.theGameIsReadyNowLinkingItsSharedWorld")
                          : localizeUi("ui.game.gamesetupwizard.holdOnTightTheGameIsBeingGeneratedRight")}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span aria-hidden="true" className="tabular-nums text-[var(--muted-foreground)]">
                        {localizeUi("game.timer.seconds", { seconds: generationElapsedSeconds })}
                      </span>
                      {onStopGeneration && (
                        <button
                          type="button"
                          onClick={onStopGeneration}
                          className="rounded-md border border-[var(--border)] px-2 py-0.5 text-[0.6875rem] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/10 hover:text-[var(--destructive)]"
                        >
                          {localizeUi("game.setup.stopGeneration")}
                        </button>
                      )}
                    </span>
                  </div>
                  {/* A reasoning model can think for many minutes with nothing to show: say it is still waiting. */}
                  {generationElapsedSeconds >= 60 && !isDraftingMap && !isLinkingSharedWorld && (
                    <p className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]">
                      {localizeUi("game.setup.stillWaiting")}
                    </p>
                  )}
                  <div
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--muted)]/60"
                    role="progressbar"
                    aria-label={
                      isDraftingMap
                        ? localizeUi("ui.game.gamesetupwizard.draftingHierarchicalWorldMap")
                        : isLinkingSharedWorld
                          ? localizeUi("ui.game.gamesetupwizard.linkingSharedWorld")
                          : localizeUi("ui.game.gamesetupwizard.generatingGameWorld")
                    }
                  >
                    <motion.div
                      className="h-full w-2/5 rounded-full bg-[var(--primary)]"
                      animate={prefersReducedMotion ? { x: 0 } : { x: ["-110%", "260%"] }}
                      transition={
                        prefersReducedMotion ? undefined : { duration: 1.35, ease: [0.16, 1, 0.3, 1], repeat: Infinity }
                      }
                    />
                  </div>
                </div>
              )}
              <div className={"mb-3 flex items-center justify-center gap-1.5"}>
                {steps.map((item, i) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-label={localizeUi("ui.game.gamesetupwizard.goToValue1", { value1: localizeUi(item.title) })}
                    aria-current={i === step ? "step" : undefined}
                    disabled={isLoading || i >= step}
                    onClick={() => {
                      if (i < step) setStep(i);
                    }}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300 disabled:cursor-default",
                      i === step
                        ? "w-5 bg-[var(--primary)]"
                        : i < step
                          ? "w-3 bg-[var(--primary)]/45 hover:bg-[var(--primary)]/70"
                          : "w-1.5 bg-[var(--muted-foreground)]/25",
                    )}
                  />
                ))}
              </div>

              {step === steps.length - 1 && canStartMessage && (
                <p className="mb-3 text-center text-[0.6875rem] text-[var(--destructive)]">{canStartMessage}</p>
              )}

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={step === 0 ? () => void cancelSetup() : () => setStep(step - 1)}
                  disabled={isLoading}
                  className={cn(GAME_SETUP_GHOST_BUTTON_CLASS, "disabled:cursor-wait disabled:opacity-40")}
                >
                  <ArrowLeft size={14} />
                  {step === 0 ? localizeUi("chat.delete.dialog.cancel") : localizeUi("ui.noodle.noodlerframe.back")}
                </button>

                {step < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep(step + 1)}
                    disabled={isLoading}
                    className={GAME_SETUP_PRIMARY_BUTTON_CLASS}
                  >
                    {localizeUi("onboarding.actions.next")}

                    <ArrowRight size={14} />
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleExportSetup}
                      disabled={isLoading || setupDownloadBlocked}
                      className={cn(GAME_SETUP_GHOST_BUTTON_CLASS, "disabled:cursor-wait disabled:opacity-40")}
                    >
                      <Upload size={14} />
                      {localizeUi("ui.game.gamesetupsummary.exportSetup")}
                    </button>
                    <button
                      type="button"
                      onClick={handleComplete}
                      disabled={isLoading || !canStart}
                      className={GAME_SETUP_PRIMARY_BUTTON_CLASS}
                      title={canStartMessage ?? undefined}
                    >
                      {isLoading ? (
                        <>
                          <Spinner size="sm" />
                          {isDraftingMap
                            ? localizeUi("ui.game.gamesetupwizard.draftingMap")
                            : isLinkingSharedWorld
                              ? localizeUi("ui.game.gamesetupwizard.linkingWorld")
                              : localizeUi("ui.game.gamesetupwizard.generatingWorld")}
                        </>
                      ) : (
                        <>
                          <Wand2 size={14} />
                          {localizeUi(
                            multiplayerPlayers ? "multiplayer.game.review" : "ui.game.gamesetupwizard.createWorld",
                          )}
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      {spatialTemplatePicker}
    </>
  );
}
