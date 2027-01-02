import {
  audioConnectionSupportsGeneration,
  parseCombatIconChoice,
  resolveCombatIconUrl,
  RULESET_PARTY_KEY,
  assignCombatTactics,
  gameCardTemperament,
  partyTemperamentFallback,
  withKeptTemperament,
  combatTacticsSchema,
  findPersonaStatBar,
  gameWorldKitFromMetadata,
  worldAssetsForFamily,
  genreArtFamily,
  worldBattlefields,
  worldElementId,
  worldElementSet,
  worldKitArtFamily,
  worldSceneLike,
  type WorldElementSet,
  gameInventoryBags,
  gameInventoryBagKey,
  gameInventoryBearerStatus,
  gameInventoryOverLimit,
  gameInventoryFoldStandIn,
  gameInventoryFightEffects,
  gameFightOffers,
  gameInventoryNameKey,
  gameInventoryStackLabel,
  normalizeGameInventoryStacks,
  swapGameInventoryStacks,
  type GameInventoryOp,
  type GameInventoryOpResult,
  type GameInventoryWear,
  type RulesetItemBookSheets,
  type RulesetStartingGearSelection,
  type GameInventoryStack,
  type PlayerStats,
  type RulesetLiveStates,
  type RulesetRestRecovery,
  type RulesetUseRecover,
  type CreaturePack,
  type DirectedCombatView,
  rulesetCardHolder,
  rulesetCardItems,
  rulesetStartingGearTakenBy,
  rulesetReadsItems,
  narratedFightOn,
  gameRoomCombatStyle,
  marinaraPlaysCya,
  rulesetCombatStyle,
  gameDungeonMapFromMetadata,
  GAME_LOOT_GIVEN_LINE,
  GAME_REWARD_PROMPT_LINE,
  marinaraGameWorldKit,
  omitCharacterTrackerFields,
  escapeRegExp,
  gameDmSettingsFromMetadata,
  findGameDmAsides,
  hasGameDmTag,
  splitGameDmAsides,
  readGameDmTurn,
  writeGameDmTurn,
  readGameDmFight,
} from "@marinara-engine/shared";
// Game: Main Surface (rendered by ChatArea when mode === "game")
// ──────────────────────────────────────────────
import { chosenGameSetting } from "../../lib/game-setting";
import { CHAT_MODE_OPTIONS } from "../chat/ChatModeSelectorModal";
import { readBlobAsDataUrl } from "../../lib/read-file";
import { pickFiles } from "../../lib/pick-files";
import { readStoredText, writeStoredJson, writeStoredText } from "../../lib/stored-settings";
import { useExperienceMapPack } from "../../hooks/use-map-pack";
import { ExperiencePeopleSpritesContext } from "../../hooks/use-overworld-view";
import { closeCyaFight, useCyaFightStore } from "../../stores/cya-fight.store";
import { cyaResultTold } from "../../hooks/use-cya-fight";
import {
  getCombatStyle,
  isBattleStyle,
  listCombatStyles,
  offerCombatStart,
  resolveCombatStyle,
  styleOwnedFightFromSnapshot,
  type CombatSurfaceContext,
} from "./combat-styles";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  lazy,
  memo,
  Suspense,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { getMapId, useGameModeStore } from "../../stores/game-mode.store";
import { useGameAssetStore } from "../../stores/game-asset.store";
import {
  gameAssetKeys,
  useGameAssetManifest,
  type GameAssetEntry,
  type GameAssetManifest,
} from "../../hooks/use-game-assets";
import { cleanNpcAvatarDisplayName, normalizeNpcAvatarName } from "../../lib/game-npc-avatar";
import { useDiscardNewChatSetup } from "../../hooks/use-discard-new-chat-setup";
import { useChatStore } from "../../stores/chat.store";
import { RateLimitPause } from "../chat/RateLimitPause";
import { useUIStore } from "../../stores/ui.store";
import { getActivePackageMusicSource, musicSourcesVersion, subscribeMusicSources } from "../../lib/music-sources";
import { useCombatScreenStore } from "../../stores/combat-screen.store";
import {
  CHAT_SETTINGS_WINDOW_ID,
  isPhoneWindowLayout,
  selectWindowRestored,
  useFloatingWindowStore,
} from "../../stores/floating-window.store";
import { useProvideChatGalleryActions } from "../../hooks/use-chat-gallery-actions";
import {
  CHAT_CONTROL_WINDOW_IDS,
  ChatConnectedChatWindow,
  ChatControlWindow,
  closeChatControlSheet,
} from "../chat/ChatControlWindow";
import { galleryKeys, type ChatImage } from "../../hooks/use-gallery";
import { useGameStateStore } from "../../stores/game-state.store";
import { useGalleryStore } from "../../stores/gallery.store";
import { useAgentStore } from "../../stores/agent.store";
import { invalidateTranslation } from "../../hooks/use-translate";
import {
  useSyncGameState,
  useCreateGame,
  useGameSetup,
  useStartGame,
  useRollDice,
  useSkillCheck,
  useMoveOnMap,
  useConcludeSession,
  useRegenerateSessionConclusion,
  useRegenerateSessionLorebook,
  useUpdateCampaignProgression,
  useStartSession,
  useGenerateMap,
  useAdvanceTime,
  useUpdateWeather,
  useUpdateReputation,
  useTransitionGameState,
  useRecruitPartyMember,
  useRegenerateCharacterSheet,
  useRemovePartyMember,
  gameKeys,
  isRequestCancelled,
  patchChatMetadata,
  useGameWorld,
} from "../../hooks/use-game";
import {
  gameStoryboardKeys,
  isGameTurnStoryboardRendering,
  useGameTurnStoryboards,
  useGenerateGameTurnStoryboard,
  usePreviewGameTurnStoryboardPrompts,
  type GenerateGameTurnStoryboardInput,
} from "../../hooks/use-game-storyboards";
import {
  chatKeys,
  claimChatMetadataFields,
  guardServerChatSnapshot,
  syncCachedChat,
  useBranchChat,
  useCreateMessage,
  useUpdateChat,
  useUpdateChatMetadata,
  useUpdateMessage,
  getShownCachedMessages,
} from "../../hooks/use-chats";
import { useSavedMessageRegex } from "../../hooks/use-saved-message-regex";
import { useConnections } from "../../hooks/use-connections";
import { useAgentConfigs } from "../../hooks/use-agents";
import { useCharacterTrackerFieldsOff } from "../../features/tracker-panel/hooks/use-character-tracker-fields-off";
import { usePersonaCardBars } from "../../features/tracker-panel/hooks/use-persona-card-bars";
import { getStatEditBounds, getStatRange } from "../../features/tracker-panel/lib/tracker-stat-layout";
import {
  capabilityPackageKeys,
  rulesetCatalogQuery,
  capabilityPackageDrawsOwnSurface,
  selectGameExperiencePackages,
  useCapabilityClientModuleState,
  useCapabilityAgentRegistry,
  useInstalledCapabilityPackages,
  isInstalledCapabilityStarting,
} from "../../hooks/use-capability-packages";
import {
  dispatchCombatResult,
  HostGameTurn,
  type HostSheetBase,
  useHostSheetWrites,
} from "../../features/multiplayer/host-game-turn";
import { useGenerate } from "../../hooks/use-generate";
import { useStableCallback } from "../../hooks/use-stable-callback";
import { isVisibleGameMessage } from "../../lib/chat-message-visibility";
import { useBackdropDismiss } from "../../hooks/use-backdrop-dismiss";
import { useGenerateSpatialMapDraft, useSpatialContext } from "../../hooks/use-spatial-context";
import {
  backgroundFileName,
  backgroundShowsTimeOfDay,
  backgroundShowsWeather,
  useSceneShelter,
} from "../../hooks/use-scene-shelter";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  characterKeys,
  ensureCharacterAndPersonaLists,
  spriteKeys,
  useUploadAvatar,
  useUploadPersonaAvatar,
  type SpriteInfo,
} from "../../hooks/use-characters";
import { createInputMacroResolverForChat, expandMessageIncludes, VARIABLE_WRITE_MACRO_RE } from "../../lib/chat-macros";
import { parseChatMetadata } from "../../lib/chat-display";
import { trackChatMetadataSave } from "../../lib/chat-metadata-save-barrier";
import { lorebookKeys } from "../../hooks/use-lorebooks";
import { api, ApiError, getJsonRepairRequest, type JsonRepairRequest } from "../../lib/api-client";
import { describeError, toastError, type DescribedError } from "../../lib/error-text";
import {
  asSentence,
  combatSetupFailureKey,
  forgetCombatSetupFailure,
  isDroppedRequest,
  recalledCombatSetupFailure,
  rememberCombatSetupFailure,
} from "../../lib/combat-setup-failures";
import { useRenderTimer } from "../../lib/perf-diagnostics";
import { isGenerationSendBlocked } from "../../lib/generation-stream-policy";
import { showChoiceDialog, showConfirmDialog } from "../../lib/app-dialogs";
import {
  askLeaveSetup,
  discardUnfinishedSetup,
  isSetupKeptForLater,
  isUnfinishedSetup,
  keepSetupForLater,
  setupDraftHasInput,
} from "../../hooks/use-setup-drafts";
import { CHAT_FLOATING_UI_DISMISS_EVENT } from "../../lib/chat-floating-ui-events";
import {
  gameAssetsIllustratorHintKey,
  gameImageGenerationOn,
  openGameIllustratorSettings,
} from "./game-illustrator-hint";
import { cn, generateClientId } from "../../lib/utils";
import { GAME_DIALOG_CLASS, GAME_SECTION_CLASS } from "../../lib/chat-widget-colors";
import { describeGameInventoryRefusal, gameInventoryRefusalKeys } from "../../lib/game-inventory-refusal";
import { StoryClockStrip, useStoryJournal } from "./StoryClockDial";
import { ExperienceCreaturePacksContext } from "./CreatureArt";
import { CampaignIconPackContext, iconPackChoice } from "../../lib/art-pack";
import {
  filterAudioGenerationConnections,
  matchesAudioGenerationConnectionId,
  isConnectionFlagTrue,
} from "../../lib/connection-filters";
import type { ConnectionModelRow } from "../../lib/connection-groups";
import { hasVideoModel } from "../../lib/connection-jobs";
import { gameAssetFileUrl } from "../../lib/game-asset-urls";
import { audioManager } from "../../lib/game-audio";
import {
  parseGmTags,
  resolveMessageWeatherAction,
  parseSegmentInventoryUpdates,
  type CombatEncounterTag,
  type ElementAttackTag,
  type CombatStatusTag,
  type InventoryTag,
  type PartyChangeTag,
} from "../../lib/game-tag-parser";
import { assetMatchRequests, prefetchAssetMatches, resolveAssetTag } from "../../lib/asset-fuzzy-match";
import { filterGameAssetMap, parseGameAssetExcludedFolders } from "../../lib/game-asset-selection";
import {
  linkNpcsToCards,
  resolveCombatFullBodyPose,
  resolveDialogueFullBodyPose,
  resolveFullBodySprite,
} from "../../lib/game-full-body-pose";
import { characterNamesMatch, findNamedEntry, hasExactNamedEntry } from "../../lib/game-character-name-match";
import { normalizeGameSegmentEdit, serializeGameSegmentEdit, type GameSegmentEdit } from "../../lib/game-segment-edits";
import { findReplayStoryboardKeyframe } from "../../lib/game-storyboard-keyframes";
import {
  applyRulesetBattleResult,
  isRulesetCombatFight,
  rulesetBattleCatalogIds,
  rulesetCombatRecapLines,
  seedRulesetBattleParty,
  type RulesetCombatSeeds,
} from "../../lib/ruleset-combat-bridge";
import { useSceneAnalysis } from "../../hooks/use-scene-analysis";
import { useSidecarStore } from "../../stores/sidecar.store";
import { parsePartyDialogue } from "../../lib/party-dialogue-parser";
import { dispatchSpotifySceneTrackChange } from "../../lib/spotify-playback-events";
import { ttsService } from "../../lib/tts-service";
import type {
  PartyDialogueLine,
  CombatSummary,
  GameActiveState,
  GeneratedSceneVideo,
  GameTurnStoryboard,
  CombatInitState,
  CombatPartyMember,
  CombatEnemy,
  CombatDialogueCue,
  CombatItemEffect,
  CombatMechanic,
  DiceRollResult,
  EncounterInitResponse,
  EncounterSettings,
  GameInitialSetupSnapshot,
  GameSetupConfig,
  HudWidget,
  SceneSpotifyTrackCandidate,
  SceneSpotifyTrackSelection,
  SceneAnalysis,
  SpatialMapGroundingMode,
  SpatialMapDraftSize,
  GenerateSpatialMapDraftResponse,
  PendingSpatialTransition,
} from "@marinara-engine/shared";
import {
  marinaraClass,
  marinaraGameItemPlace,
  marinaraPartyFighter,
  readMarinaraCardProgression,
} from "@marinara-engine/shared";
import type { AvatarCrop, CombatIconChoice, Persona, SceneSegmentEffect } from "@marinara-engine/shared";
import { GAME_LIGHT_HOURS, type GameLightHold } from "@marinara-engine/shared";
import { pickFallbackGameBackgroundTag } from "@marinara-engine/shared";
import {
  PROFESSOR_MARI_ID,
  SPOTIFY_RECENT_TRACK_HISTORY_LIMIT,
  STORYBOARD_AGENT_ID,
  formatTextQuotes,
  mergeBuiltInAgentSettings,
  parseAgentSettingsRecord,
  normalizeAvatarCrop,
  normalizeStoryboardAgentSettings,
  normalizeRpgStatPools,
  normalizeTextForMatch,
  resolveGameSetupArtStylePrompt,
  scoreMusic,
  musicAreaSlug,
  normalizeMusicEnemyTier,
  isContextMusicTag,
  isEngineRollableSkillCheckTag,
  validateTacticalBattlefieldBrief,
  type MusicEnemyTier,
  scoreAmbient,
  normalizeCharacterLookupName,
  findNpcByName,
  resolveReputationModifier,
  uniqueCharacterKeyFor,
  partyHealthWidgetUpdates,
  readRulesetSheetEnvelope,
  readRulesetLive,
  rulesetLateBuys,
  rulesetHealthWords,
  rulesetSheetBuildsByName,
  rulesetSheetHealth,
  defaultRulesetSheetBuild,
  type RulesetSheetBuild,
  type RulesetCatalogEntriesById,
  type RulesetCatalogPayload,
  type RulesetLiveState,
  type RulesetSheetEnvelope,
} from "@marinara-engine/shared";
import { GameNarration } from "./GameNarration";
import { formatNarration } from "./game-narration-format";
import { GameInput } from "./GameInput";
import type { GameDmAssist } from "./GameDmTools";
import { GameDmPanel, askGameDmSettings } from "./GameDmPanel";
import { GameDmScreen, type GameDmFight, type GameDmScreenData } from "./GameDmScreen";
import { GameMapPanel, MobileMapButton } from "./GameMap";
import { GameProgressClocks } from "./GameProgressClocks";
import { GamePartyBar } from "./GamePartyBar";
import type { GameCharacterSheetGameCard, GameCharacterSheetRuleset } from "@/components/game/GameCharacterSheet";
import { describeRefusedSheetCommands, describeSheetWounds } from "../../lib/game-sheet-refusals";
import { useGameRuleset } from "../../hooks/use-game-ruleset";
import { useRulesetItemBook } from "../../hooks/use-ruleset-item-book";
import { createEmptyGameState, flushGameStatePatch, useGameStatePatcher } from "../../hooks/use-game-state-patcher";
import { GameDiceResult } from "./GameDiceResult";
import { GameSkillCheckResult } from "./GameSkillCheckResult";
import { GameElementReaction } from "./GameElementReaction";
import { GameTravelView } from "./GameTravelView";
import type { WorldOverworldHandle } from "./WorldOverworld";
import type { CurrentSessionSecrets } from "./GameSessionHistory";
import { GameTransitionManager } from "./GameTransitionManager";
import { GameChoiceCards } from "./GameChoiceCards";
import { GameQteOverlay } from "./GameQteOverlay";
import type { DirectedFightOrigin } from "./DirectedCombatUI";
import { GameJsonRepairModal } from "./GameJsonRepairModal";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import {
  GameImagePromptReviewModal,
  type GameImagePromptOverride,
  type GameImagePromptReviewItem,
} from "./GameImagePromptReviewModal";
import { CHAT_HELP_CLOSE_EVENT, CHAT_HELP_OPEN_REQUEST_EVENT, readChatHelpEventMode } from "../../lib/chat-help-events";
import { readSetupDismissed, writeSetupDismissed } from "../../lib/game-setup-dismissed";
import { reopenedGameSetupMetadata } from "../../lib/game-setup-share";
import { GameStoryboardBackgroundVisual, GameStoryboardInlineViewer } from "./GameStoryboardViewer";
import { GameVolumeMixer } from "./GameVolumeMixer";
import { useOverhaulLook, useOverhaulStore } from "../../stores/overhaul.store";
import { openLibrarySection } from "../overhaul/library-navigation";
import { OvGamePane } from "../overhaul/GamePane";
import { ChatSettingsSection } from "../../features/chat-settings/ChatSettingsSection";
import {
  buildStoryboardSectionsFromMessage,
  buildStoryboardVisibleNarration,
  clampStoryboardViewerPosition,
  clampStoryboardViewerWidth,
  formatStoryboardSectionLabel,
  getInitialStoryboardViewerPosition,
  getStoryboardViewerPresetWidth,
  nextStoryboardViewerSize,
  normalizeGameStoryboardAnimationDuration,
  normalizeGameStoryboardKeyframeCount,
  shouldIgnoreStoryboardViewerDragTarget,
  type StoryboardViewerSize,
} from "./game-storyboard-ui";
import { DirectionEngine } from "./DirectionEngine";
import { GameWidgetPanel, GameWidgetSessionPrepModal, MobileWidgetPanel } from "./GameWidgetPanel";
import type { StartingGearTaken } from "./StartingGearPicker";
import { GameReadableDisplay } from "./GameReadableDisplay";
import {
  buildMissingSceneAssetGenerationPayload,
  normalizeSceneAssetNameForGeneration,
  type SceneAssetNpcAvatarCandidate,
} from "./game-asset-generation-payload";
import { PinnedImageOverlay } from "../chat/PinnedImageOverlay";
import { CHAT_TOOLBAR_ICON_GAP_CLASS } from "../chat/ChatToolbarControls";
import { HISTORY_PAGER_BUTTON_CLASS } from "../chat/TranscriptWindowControls";
import {
  NEUTRAL_PANEL_SCROLL_AREA,
  NEUTRAL_PANEL_SUBTITLE,
  SHEET_BUTTON_QUIET,
  SHEET_BUTTON_DESTRUCTIVE,
  SHEET_BUTTON_PRIMARY,
  SHEET_BUTTON_SECONDARY,
  SHEET_CHOICE_GROUP_CLASS,
  SHEET_CHOICE_ROW_CLASS,
} from "../ui/neutral-surface-styles";
import type { ReadableTag } from "../../lib/game-tag-parser";
import type { DirectionCommand, GameNpc, GameNpcVoice, GameStoryboardViewerDisplayMode } from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "../../lib/chat-message-extra";
import { GAME_CHECKPOINT_LOADED_EVENT } from "../../lib/game-checkpoint-events";
import { spotifyKeys } from "../../lib/query-keys";
import { videoPreview } from "../../lib/video-preview";

type JournalReadable = ReadableTag & {
  sourceMessageId?: string | null;
  sourceSegmentIndex?: number | null;
};

type GameAssetGenerationPayload = {
  chatId: string;
  backgroundTag?: string;
  backgroundDescription?: string;
  forceBackground?: boolean;
  npcsNeedingAvatars?: Array<{ name: string; description: string; gender?: string | null; pronouns?: string | null }>;
  forceNpcAvatarNames?: string[];
  illustration?: import("@marinara-engine/shared").SceneIllustrationRequest;
  illustrationNarration?: string;
  useAvatarReferences?: boolean;
  includeCharacterAppearance?: boolean;
  forceIllustration?: boolean;
  debugMode?: boolean;
  queueImageGenerationRequests?: boolean;
  imageSizes?: {
    background?: { width: number; height: number };
    portrait?: { width: number; height: number };
    selfie?: { width: number; height: number };
  };
  promptOverrides?: GameImagePromptOverride[];
  npcStoryProfiles?: GameNpcStoryProfile[];
};

type GameNpcStoryProfile = { name: string; description: string; gender: string | null; pronouns: string | null };

type GameAssetGenerationPreview = {
  items: GameImagePromptReviewItem[];
  resolvedIllustration?: {
    prompt: string;
    characters?: string[];
  };
  npcStoryProfiles?: GameNpcStoryProfile[];
};

type GameSceneVideoPayload = {
  chatId: string;
  illustrationTag?: string;
  galleryImageId?: string;
  promptOverride?: string;
  previewOnly?: boolean;
  queueMediaGenerationRequests: boolean;
  debugMode: boolean;
};

type GameSceneVideoPromptPreview = {
  prompt: string;
  durationSeconds: number;
  aspectRatio: "16:9" | "9:16";
  resolution: string | null;
  maxPromptLength: number | null;
};

type GameAssetGenerationResult = {
  generatedBackground: string | null;
  fallbackBackground?: string | null;
  generatedIllustration: { tag: string; segment?: number } | null;
  generatedNpcAvatars: Array<{ name: string; avatarUrl: string }>;
};

function persistReplayPresentationCue(
  chatId: string,
  message: { id: string; content?: string | null },
  cue: import("../../lib/game-session-replay").GameReplayPresentationCue,
): void {
  void import("../../lib/game-session-replay")
    .then(({ persistGameReplayPresentationCue }) => {
      persistGameReplayPresentationCue(chatId, message, cue);
    })
    .catch((error) => {
      console.warn("[game-replay] Failed to load presentation-cue persistence", error);
    });
}

/** A short key for a stored world recipe, so a query is not keyed by the whole recipe. */
function recipeKey(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return `${text.length}:${hash.toString(36)}`;
}

// A phone shows two choices whole, not the first and a sliver of the second (QC panel 8, p11-21).
const GAME_MOBILE_CHOICE_STAGE_HEIGHT = "max-h-[clamp(8rem,36svh,17rem)] sm:max-h-[clamp(9rem,36svh,20rem)]";
const EXPERIENCE_UNDERLAY_LAYER = "underlay" as const;
const EXPERIENCE_STARTUP_CONTEXT_MAX_LENGTH = 8_000;
const EMPTY_SPEAKER_AVATARS: ReadonlyMap<string, { url: string }> = new Map();
/** Classic chrome an experience declares it replaces; anything left undeclared stays Classic. */
type ExperienceChromeDeclaration = {
  providesInventory?: boolean;
  providesCombat?: boolean;
  /** Hides the narration's text input: the experience drives turns through its own menus. */
  providesPlayerInput?: boolean;
  /** The experience offers the turn's choices itself, so Classic choice cards stay out of its way and the
   *  in-flow anchor it portals into stays mounted even on a turn the narration emitted choices for. */
  providesChoices?: boolean;
  /**
   * Asks the narration box to fold down to its handle for as long as the request stands (a
   * cutscene, a full-screen beat). A TRANSIENT REQUEST: it never touches the player's stored
   * `gameNarrationCollapsed` setting, and it is read off `activeExperienceChrome`, so it clears
   * when the experience stops being the live surface.
   *
   * The engine's own rules still win: the box expands whenever the player's input is on screen, and
   * the handle raises its attention indicator, so a package cannot lock the player out of their own
   * turn.
   */
  requestsCollapsedNarration?: boolean;
};
const GAME_ACTION_MENU_ITEM =
  "marinara-chat-popover__item flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent";
type PreparedCombatState = {
  messageId: string;
  party: Combatant[];
  enemies: Combatant[];
  itemEffects: CombatItemEffect[];
  mechanics: CombatMechanic[];
  dialogueCues: CombatDialogueCue[];
  /** Raw blueprint scene fields (tactical combat: palette + auto background). */
  environment: string;
  styleNotes: CombatStyleNotes | null;
  formation: string | null;
  battlefield: TacticalBattlefieldBrief | null;
  battlefieldError: string | null;
};

type GameAssetGenerationOptions = {
  /** Show the image prompt review modal before sending prompts. */
  allowPromptReview?: boolean;
  /** Keep narration / queued interactions waiting for this asset job. */
  blocksScene?: boolean;
  showSuccessToast?: boolean;
  /** #5094: called after generation resolves; if it returns false the caller's request was superseded
   *  (chat switch, turn retry, or a newer combat request), so the result is discarded instead of being
   *  applied. Keeps a stale combat visual job from overwriting the current chat's background/avatars or
   *  clobbering the current asset-generation state. */
  isCurrent?: () => boolean;
};

type ApplyGeneratedAssetsOptions = {
  /** Manual gallery requests should never replace the active scene background. */
  applyBackgroundToScene?: boolean;
  /** Manual gallery illustrations should be saved to the gallery without replacing the active scene background. */
  applyIllustrationToScene?: boolean;
};

type GameSpotifyCandidatesResponse = {
  enabled: boolean;
  tracks: SceneSpotifyTrackCandidate[];
  reason?: string;
};

type GameSpotifyPlayResponse = {
  success: true;
  track: SceneSpotifyTrackSelection;
  repeatState: "off" | "track" | "context" | null;
  device: string | null;
};

type SpotifyPlayerSnapshot = {
  device?: {
    id: string | null;
    name?: string | null;
    type?: string | null;
    isActive?: boolean;
  } | null;
};

type SpotifyDevicesSnapshot = {
  devices?: Array<{
    id: string | null;
    name?: string | null;
    type?: string | null;
    isActive?: boolean;
  }>;
};

type GameDirectAddressMode = "party" | "gm";

function isBrowserSpotifyDeviceName(name: string | null | undefined): boolean {
  return name === "Marinara Engine";
}

function isPersonalMobileSpotifyDeviceType(type: string | null | undefined): boolean {
  const normalized = type?.toLowerCase() ?? "";
  return normalized === "smartphone" || normalized === "tablet";
}

/** A chat's saved metadata as the server has it now, for appending to it. A failed read fails the save: writing from
 *  an old copy would drop what another tab added. */
async function readFreshDmMeta(chatId: string): Promise<Record<string, unknown>> {
  return parseChatMetadata((await api.get<Chat>(`/chats/${encodeURIComponent(chatId)}`)).metadata);
}

/** A player message that carries a DM part, as the game shows it: the player's action, and the DM's directions as a
 *  note. The DM's scene itself is shown by the Game Master's staged reply, so a scene alone shows nothing. */
function gameDmDisplayText(content: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  const parts = readGameDmTurn(content);
  return [parts.action, ...parts.directions.map((direction: string) => t("game.dm.log.direction", { text: direction }))]
    .filter(Boolean)
    .join("\n");
}

function getGameDirectAddressMode(content: string | null | undefined): GameDirectAddressMode | null {
  const normalized = content?.trimStart().toLowerCase() ?? "";
  if (normalized.startsWith("[to the party]")) return "party";
  if (normalized.startsWith("[to the gm]")) return "gm";
  return null;
}

function getConfiguredGameAssetImageSizes(): NonNullable<GameAssetGenerationPayload["imageSizes"]> {
  const settings = useUIStore.getState();
  return {
    background: { width: settings.imageBackgroundWidth, height: settings.imageBackgroundHeight },
    portrait: { width: settings.imagePortraitWidth, height: settings.imagePortraitHeight },
    selfie: { width: settings.imageSelfieWidth, height: settings.imageSelfieHeight },
  };
}

const GAME_ASSET_GENERATION_TIMEOUT_MS = 240_000;
const GAME_ASSET_PREVIEW_TIMEOUT_MS = 180_000;
const GAME_ASSET_PROMPT_REVIEW_TIMEOUT_MS = 180_000;
const GAME_AUDIO_GENERATION_TIMEOUT_MS = 190_000;
// Context tracks are longer compositions (server allows up to 300s of render time).
const CONTEXT_MUSIC_GENERATION_TIMEOUT_MS = 310_000;

function buildAreaMusicPrompt(
  location: string,
  opts: { genre?: string | null; setting?: string | null; timeOfDay?: string | null },
): string {
  return [
    `Looping instrumental background theme for ${location}.`,
    opts.genre ? `Genre: ${opts.genre}.` : "",
    opts.setting ? `Setting: ${opts.setting}.` : "",
    opts.timeOfDay ? `Time of day: ${opts.timeOfDay}.` : "",
    "Seamless loop, no vocals, a consistent mood that can play for minutes without wearing out.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** On-screen names for the built-in elements; a setting kit names its own in the game's language. */
const CLASSIC_ELEMENT_NAME_KEYS: Record<string, string> = {
  fire: "ui.game.gamesurfacecomponent.elements.fire",
  ice: "ui.game.gamesurfacecomponent.elements.ice",
  lightning: "ui.game.gamesurfacecomponent.elements.lightning",
  poison: "ui.game.gamesurfacecomponent.elements.poison",
  holy: "ui.game.gamesurfacecomponent.elements.holy",
  shadow: "ui.game.gamesurfacecomponent.elements.shadow",
};

const TIER_MUSIC_MOODS: Record<MusicEnemyTier, string> = {
  common: "Driving but steady battle theme for an ordinary encounter — energetic, loopable, not overwhelming.",
  miniboss: "Elevated-stakes battle theme for a dangerous named foe — urgent percussion, rising tension.",
  boss: "Epic boss battle theme — full intensity, dramatic motifs, triumphant and threatening in equal measure.",
  special: "Unusual, otherworldly encounter theme — unsettling or wondrous, memorable and distinct from normal combat.",
};

function buildTierMusicPrompt(tier: MusicEnemyTier, genre: string | null): string {
  return [
    `Looping instrumental combat music. ${TIER_MUSIC_MOODS[tier]}`,
    genre ? `Genre: ${genre}.` : "",
    "Seamless loop, no vocals.",
  ]
    .filter(Boolean)
    .join(" ");
}
const SCENE_VIDEO_GENERATION_TIMEOUT_MS = 1_800_000;
const IMAGE_PROMPT_REVIEW_TIMED_OUT = Symbol("IMAGE_PROMPT_REVIEW_TIMED_OUT");

class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Operation timed out after ${ms / 1000} seconds`);
    this.name = "TimeoutError";
  }
}

function isTimeoutError(error: unknown): error is TimeoutError {
  return error instanceof TimeoutError;
}

function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number, onTimeout?: () => void): Promise<T> {
  const controller = new AbortController();
  return new Promise<T>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      controller.abort();
      onTimeout?.();
      reject(new TimeoutError(ms));
    }, ms);

    run(controller.signal)
      .then((value) => {
        window.clearTimeout(timeoutId);
        resolve(value);
      })
      .catch((error) => {
        window.clearTimeout(timeoutId);
        reject(error);
      });
  });
}

type GameTimeMeta = {
  day?: number;
  hour?: number;
  minute?: number;
};

type EditableGameTimePhase = "dawn" | "morning" | "afternoon" | "evening" | "night" | "midnight";

const GAME_TIME_PHASE_HOURS: Record<EditableGameTimePhase, number> = {
  dawn: 6,
  morning: 8,
  afternoon: 14,
  evening: 18,
  night: 21,
  midnight: 0,
};

function normalizeGameDay(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.min(9999, Math.floor(parsed)));
}

function normalizeGameHour(value: unknown, fallback = 8): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(23, Math.floor(parsed)));
}

function normalizeGameMinute(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(59, Math.floor(parsed)));
}

function getGameTimeOfDayLabel(hour: number): string {
  if (hour >= 5 && hour < 7) return "dawn";
  if (hour >= 7 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 20) return "evening";
  if (hour >= 20) return "night";
  return "midnight";
}

function formatGameTimeForHud(time: Required<GameTimeMeta>): string {
  const h = String(time.hour).padStart(2, "0");
  const m = String(time.minute).padStart(2, "0");
  return `Day ${time.day}, ${h}:${m} (${getGameTimeOfDayLabel(time.hour)})`;
}

function parseGameDayFromTimeLabel(value?: string | null): number | null {
  if (!value) return null;
  const match = value.match(/\bday\s+(\d{1,4})\b/i);
  if (!match) return null;
  return normalizeGameDay(match[1]);
}

function parseHourMinuteFromTimeLabel(value?: string | null): { hour: number; minute: number } | null {
  if (!value) return null;
  const match = value.match(/\b(\d{1,2})[:.](\d{2})\b/);
  if (!match) return null;
  return {
    hour: normalizeGameHour(match[1]),
    minute: normalizeGameMinute(match[2]),
  };
}

type SceneAssetPresentCharacter = {
  characterId?: string | null;
  name?: string | null;
  appearance?: string | null;
  avatarPath?: string | null;
  avatarCrop?: AvatarCrop | null;
};

type GamePartyMemberInfo = {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarCrop?: AvatarCrop | null;
  /** The card's Game Mode Icon choice; missing means the avatar. */
  combatIcon?: CombatIconChoice | null;
  nameColor?: string;
  dialogueColor?: string;
  canRemove?: boolean;
};

const NARRATION_NPC_SPEECH_VERB_PATTERN =
  "(?:said|says|whispered|whispers|muttered|mutters|replied|replies|called|calls|shouted|shouts|asked|asks|warned|warns|growled|growls|hissed|hisses|exclaimed|exclaims|murmured|murmurs|sighed|sighs|snapped|snaps|barked|barks|declared|declares|continued|continues|added|adds|spoke|speaks|began|begins|remarked|remarks|chuckled|chuckles|laughed|laughs|cried|cries)";

const GENERIC_NPC_NAME_LABELS = new Set([
  "one",
  "someone",
  "somebody",
  "anyone",
  "anybody",
  "everyone",
  "everybody",
  "no one",
  "nobody",
  "other",
  "another",
  "figure",
  "soldier",
  "guard",
  "bandit",
  "thug",
  "villager",
  "merchant",
  "clerk",
  "waiter",
  "waitress",
  "servant",
  "attendant",
  "messenger",
  "driver",
  "worker",
  "crowd",
  "voice",
  "stranger",
  "man",
  "woman",
  "boy",
  "girl",
]);

const NARRATION_NPC_REJECT_TOKENS = new Set([
  "accidentally",
  "word",
  "words",
  "line",
  "lines",
  "met",
  "not",
  "neutral",
  "acquired",
  "used",
  "lost",
  "removed",
]);

const GENERIC_COMBAT_ENEMY_PATTERNS = [
  /^(?:enemy|foe|monster|creature|beast|minion|summon|shadow|construct|automaton|drone|specter|slime)(?:\s+\d+|\s+[ivx]+)?$/i,
  /^(?:guard|soldier|bandit|thug|raider|cultist|mercenary|assassin|archer|mage|warrior)(?:\s+\d+|\s+[ivx]+)?$/i,
  /^(?:hilichurl|mitachurl|samachurl|treasure hoarder|fatui agent|ruin guard|ruin hunter|ruin sentinel)(?:\s+\d+|\s+[ivx]+)?$/i,
];

const GAME_COMBAT_GENERATION_SETTINGS = {
  combatNarrative: {
    tense: "present",
    person: "third",
    narration: "omniscient",
    pov: "narrator",
  },
  summaryNarrative: {
    tense: "past",
    person: "third",
    narration: "omniscient",
    pov: "narrator",
  },
  historyDepth: 10,
} satisfies EncounterSettings;

type StoredNarrationProgress = {
  index: number;
  messageId: string | null;
};

type NarrationTurnMessage = {
  id?: string | null;
  activeSwipeIndex?: number | null;
};

function narrationTurnKey(message: NarrationTurnMessage | null | undefined): string | null {
  return message?.id ? `${message.id}:${message.activeSwipeIndex ?? 0}` : null;
}

function narrationProgressMatchesTurn(
  storedMessageId: string | null,
  message: NarrationTurnMessage | null | undefined,
): boolean {
  if (!storedMessageId || !message?.id) return false;
  if (storedMessageId === narrationTurnKey(message)) return true;
  // Read old id-only progress once for the original swipe, then persist the new key.
  return (message.activeSwipeIndex ?? 0) === 0 && storedMessageId === message.id;
}

function parseStoredNarrationProgress(raw: string | null): StoredNarrationProgress | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as {
      index?: unknown;
      messageId?: unknown;
    };
    if (typeof parsed.index === "number" && Number.isFinite(parsed.index) && parsed.index >= 0) {
      return {
        index: parsed.index,
        messageId: typeof parsed.messageId === "string" ? parsed.messageId : null,
      };
    }
  } catch {
    const legacyIndex = Number(raw);
    if (Number.isFinite(legacyIndex) && legacyIndex >= 0) {
      return { index: legacyIndex, messageId: null };
    }
  }

  return null;
}

function readIntroPresentedFlag(storageKey: string): boolean {
  return readStoredText(storageKey) === "1";
}

function readStoredNarrationProgress(chatId: string): StoredNarrationProgress | null {
  return parseStoredNarrationProgress(readStoredText(`narration-idx:${chatId}`));
}

function normalizeSceneAssetName(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function isLikelyNarrationNpcName(rawName: string): boolean {
  const name = rawName.trim();
  if (!name || name.length > 48) return false;
  if (!/^\p{Lu}/u.test(name)) return false;
  if (/[<>{}"“”]/u.test(name) || name.includes("[") || name.includes("]")) return false;

  const normalized = normalizeSceneAssetName(name);
  if (!normalized || GENERIC_NPC_NAME_LABELS.has(normalized)) return false;

  const tokens = normalized.split(/\s+/);
  if (tokens.some((token) => NARRATION_NPC_REJECT_TOKENS.has(token))) return false;
  return true;
}

function isLikelyNamedCombatEnemy(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const normalized = normalizeSceneAssetName(trimmed)
    .replace(/\b(?:\d+|[ivx]+)\b/gi, "")
    .trim();
  if (!normalized || GENERIC_NPC_NAME_LABELS.has(normalized)) return false;
  return !GENERIC_COMBAT_ENEMY_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function slugifyCombatantId(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "unknown"
  );
}

function combatLevelFromHp(maxHp: number, fallbackLevel: number): number {
  if (!Number.isFinite(maxHp) || maxHp <= 0) return fallbackLevel;
  return Math.max(1, Math.round(maxHp / 20));
}

type StoredGameCombatCard = {
  name?: unknown;
  temperament?: unknown;
  abilities?: unknown;
  rpgStats?: {
    attributes?: Array<{ name?: unknown; value?: unknown }>;
    hp?: { value?: unknown; max?: unknown };
    pools?: Array<{ name?: unknown; value?: unknown; max?: unknown }>;
  } | null;
};

function readCombatNumber(value: unknown): number | null {
  if (value == null || (typeof value !== "number" && typeof value !== "string")) return null;
  if (typeof value === "string" && !value.trim()) return null;
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function normalizeCombatMovementMode(value: unknown): Combatant["movementMode"] | undefined {
  return value === "walk" || value === "fly" || value === "teleport" ? value : undefined;
}

function normalizeCombatStatName(value: unknown): string {
  return typeof value === "string"
    ? value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
    : "";
}

function readGameCardAttribute(card: StoredGameCombatCard | undefined, ...aliases: string[]): number | null {
  const accepted = new Set(aliases.map(normalizeCombatStatName));
  for (const attribute of card?.rpgStats?.attributes ?? []) {
    if (!accepted.has(normalizeCombatStatName(attribute?.name))) continue;
    const value = readCombatNumber(attribute?.value);
    if (value != null) return value;
  }
  return null;
}

function readGameCardPool(
  card: StoredGameCombatCard | undefined,
  ...aliases: string[]
): { value: number; max: number } | null {
  const accepted = new Set(aliases.map(normalizeCombatStatName));
  for (const pool of card?.rpgStats?.pools ?? []) {
    if (!accepted.has(normalizeCombatStatName(pool?.name))) continue;
    const value = readCombatNumber(pool?.value);
    const max = readCombatNumber(pool?.max);
    if (value == null && max == null) continue;
    const safeMax = Math.max(1, max ?? value ?? 1);
    return { value: Math.max(0, Math.min(safeMax, value ?? safeMax)), max: safeMax };
  }
  return null;
}

function inferCombatSkillType(value: string): NonNullable<Combatant["skills"]>[number]["type"] {
  if (/(?:^|\W)(heal|healing|cure|mend|recover|restore|regen(?:eration)?|revive)(?:\W|$)/i.test(value)) {
    return "heal";
  }
  if (/(?:^|\W)(debuff|weaken|poison|stun|slow|curse|blind|silence|drain|cripple)(?:\W|$)/i.test(value)) {
    return "debuff";
  }
  if (/(?:^|\W)(buff|boost|empower|inspire|shield|guard|haste|strengthen|enhance)(?:\W|$)/i.test(value)) {
    return "buff";
  }
  return "attack";
}

export function combatSkillsFromSheet(value: unknown): Combatant["skills"] {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const skills: NonNullable<Combatant["skills"]> = [];

  for (const [index, entry] of value.entries()) {
    if (typeof entry !== "string") continue;
    const raw = entry.trim();
    if (!raw) continue;
    const declaredType = raw.match(/^\s*\[?(attack|heal(?:ing)?|buff|debuff)\]?/i)?.[1]?.toLowerCase();
    const withoutTypePrefix = raw
      .replace(/^\s*\[(?:attack|heal|healing|buff|debuff)]\s*/i, "")
      .replace(/^\s*(?:attack|heal|healing|buff|debuff)\s*[:|-]\s*/i, "");
    const separator = withoutTypePrefix.match(/\s*(?::|\s[—–-]\s)\s*/);
    const name = (separator ? withoutTypePrefix.slice(0, separator.index) : withoutTypePrefix).trim() || raw;
    const description = separator
      ? withoutTypePrefix.slice((separator.index ?? 0) + separator[0].length).trim()
      : withoutTypePrefix;
    const id = slugifyCombatantId(`${name}-${index}`);
    const dedupeKey = slugifyCombatantId(name);
    if (!id || !dedupeKey || seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const type =
      declaredType === "heal" || declaredType === "healing"
        ? "heal"
        : declaredType === "buff" || declaredType === "debuff" || declaredType === "attack"
          ? declaredType
          : inferCombatSkillType(withoutTypePrefix);
    skills.push({
      id,
      name,
      type,
      mpCost: type === "heal" ? 10 : 8,
      power: type === "attack" ? 1.35 : type === "heal" ? 1.15 : 1,
      description,
    });
  }

  return skills.length > 0 ? skills : undefined;
}

export function findGameCombatCard(
  cards: StoredGameCombatCard[],
  targetName: string,
): StoredGameCombatCard | undefined {
  return findNamedEntry(cards, targetName, (card) => (typeof card.name === "string" ? card.name : null));
}

function combatStatusEffectsFromGenerated(
  statuses: CombatPartyMember["statuses"] | CombatEnemy["statuses"] | undefined,
): Combatant["statusEffects"] {
  if (!Array.isArray(statuses)) return undefined;
  const mapped = statuses
    .filter((status) => status?.name)
    .map((status) => ({
      name: typeof status.name === "string" ? status.name : String(status.name),
      modifier: typeof status.modifier === "number" ? status.modifier : 0,
      stat: status.stat ?? ("hp" as const),
      turnsLeft: Math.max(1, Number(status.duration) || 1),
    }));
  return mapped.length > 0 ? mapped : undefined;
}

function combatSkillsFromGeneratedAttacks(
  attacks: CombatPartyMember["attacks"] | CombatEnemy["attacks"] | undefined,
  level: number,
): Combatant["skills"] {
  if (!Array.isArray(attacks)) return undefined;
  const seen = new Set<string>();
  const skills: NonNullable<Combatant["skills"]> = [];
  for (const [index, attack] of attacks.entries()) {
    const name = typeof attack?.name === "string" ? attack.name.trim() : "";
    if (!name || /^(attack|basic attack|strike)$/i.test(name)) continue;
    const id = slugifyCombatantId(`${name}-${index}`);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const description = attack.description || (attack.type === "AoE" ? "Area combat ability" : "Combat ability");
    const type = attack.kind ?? inferCombatSkillType(`${name} ${description} ${attack.statusEffect ?? ""}`);
    skills.push({
      id,
      name,
      type,
      areaRadius: attack.areaRadius,
      friendlyFire: attack.friendlyFire,
      targetScope: attack.targetScope,
      spell: attack.spell,
      projectile: attack.projectile,
      requiresSight: attack.requiresSight,
      reaction: attack.reaction,
      range: attack.range,
      slotLevel: attack.slotLevel,
      legendaryCost: attack.legendaryCost,
      mpCost: attack.mpCost ?? Math.max(4, Math.min(18, 5 + level)),
      power:
        typeof attack.power === "number" && Number.isFinite(attack.power)
          ? Math.max(0.5, Math.min(3, attack.power))
          : type !== "attack"
            ? type === "heal"
              ? 1.15
              : 1
            : attack.type === "AoE"
              ? 1.15
              : 1.35,
      description,
      cooldown: typeof attack.cooldown === "number" ? attack.cooldown : undefined,
      element: typeof attack.element === "string" ? attack.element : undefined,
      statusEffect: typeof attack.statusEffect === "string" ? attack.statusEffect : undefined,
    });
  }
  return skills.length > 0 ? skills : undefined;
}

/**
 * Runtime guard for a `Combatant` restored from chat metadata. The metadata is JSON and crosses
 * versions, so a snapshot from an older client (a field missing or renamed) would pass the
 * `as Combatant[]` cast and crash the render code later.
 *
 * Validates the required scalar fields only. Optional fields (mp, sprite, skills, statusEffects,
 * element, elementAura) are allowed to be absent.
 */
function isValidCombatant(value: unknown): value is Combatant {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.hp === "number" &&
    typeof v.maxHp === "number" &&
    typeof v.attack === "number" &&
    typeof v.defense === "number" &&
    typeof v.speed === "number" &&
    typeof v.level === "number" &&
    (v.side === "player" || v.side === "enemy") &&
    (v.tactics === undefined || combatTacticsSchema.safeParse(v.tactics).success)
  );
}

export function generatedPartyMemberToCombatant(
  member: CombatPartyMember,
  index: number,
  avatarCandidates: GamePartyMemberInfo[],
  fallbackLevel: number,
  gameCard?: StoredGameCombatCard,
): Combatant {
  const matchedAvatar = findNamedEntry(avatarCandidates, member.name, (entry) => entry.name);
  const cardHp = gameCard?.rpgStats?.hp;
  const generatedMaxHp = readCombatNumber(member.maxHp) ?? readCombatNumber(member.hp) ?? 1;
  const maxHp = Math.max(1, readCombatNumber(cardHp?.max) ?? generatedMaxHp);
  const generatedHp = readCombatNumber(member.hp) ?? maxHp;
  const hp = Math.max(0, Math.min(maxHp, readCombatNumber(cardHp?.value) ?? generatedHp));
  const level = Math.max(
    1,
    Math.round(readGameCardAttribute(gameCard, "level", "lvl") ?? combatLevelFromHp(maxHp, fallbackLevel)),
  );
  const mana = readGameCardPool(gameCard, "mp", "mana", "magic points", "energy");
  const element = member.attacks?.find((attack) => attack.element)?.element;
  const combatClass = typeof member.class === "string" && member.class.trim() ? member.class.trim() : undefined;
  const movementMode = normalizeCombatMovementMode(member.movementMode);
  return {
    aiHints: member.aiHints,
    projectile: member.projectile,
    requiresSight: member.requiresSight,
    spellSlots: member.spellSlots,
    id: matchedAvatar?.id ?? `generated-party-${index}-${slugifyCombatantId(member.name)}`,
    name: member.name || `Ally ${index + 1}`,
    hp,
    maxHp,
    mp: mana?.value ?? 20 + level * 3,
    maxMp: mana?.max ?? 20 + level * 3,
    attack: readGameCardAttribute(gameCard, "attack", "atk", "strength", "str") ?? 8 + level * 2,
    defense: readGameCardAttribute(gameCard, "defense", "def", "constitution", "con") ?? 5 + level,
    speed: readGameCardAttribute(gameCard, "speed", "spd", "dexterity", "dex", "agility") ?? 6 + level,
    level,
    side: "player",
    sprite: combatTokenSprite(matchedAvatar),
    statusEffects: combatStatusEffectsFromGenerated(member.statuses),
    skills:
      combatSkillsFromSheet(gameCard?.abilities)?.map((skill) => ({
        ...skill,
        ...combatSkillsFromGeneratedAttacks(member.attacks, level)?.find(
          (generated) => generated.name.trim().toLowerCase() === skill.name.trim().toLowerCase(),
        ),
      })) ?? combatSkillsFromGeneratedAttacks(member.attacks, level),
    element,
    combatClass,
    movementMode,
    // Caught unaware as the scene set it (1.237), read by a ruleset fight only.
    ...(member.surprised === true ? { surprised: true } : {}),
    // Where the story put them, read by a ruleset fight only.
    ...(member.start ? { start: member.start } : {}),
    // What they set up before it (1.462), read by a ruleset fight only.
    ...(Array.isArray(member.standing) && member.standing.length ? { standing: member.standing } : {}),
  };
}

/** The picture a party member's fight token draws (their Game Mode Icon), or undefined for initials. */
function combatTokenSprite(member: GamePartyMemberInfo | null | undefined): string | undefined {
  return member ? (resolveCombatIconUrl(member.combatIcon, member.avatarUrl) ?? undefined) : undefined;
}

function hydrateCombatPartyAvatars(party: Combatant[], avatarCandidates: GamePartyMemberInfo[]): Combatant[] {
  if (avatarCandidates.length === 0) return party;

  let changed = false;
  const nextParty = party.map((combatant) => {
    if (combatant.side !== "player") return combatant;
    const matchedAvatar = findNamedEntry(avatarCandidates, combatant.name, (entry) => entry.name);
    // A card set to its initials drops whatever picture an older snapshot gave the token.
    if (parseCombatIconChoice(matchedAvatar?.combatIcon)?.source === "initials") {
      if (!combatant.sprite) return combatant;
      changed = true;
      return { ...combatant, sprite: undefined };
    }
    const avatarUrl = combatTokenSprite(matchedAvatar);
    if (!avatarUrl || combatant.sprite === avatarUrl) return combatant;
    changed = true;
    return { ...combatant, sprite: avatarUrl };
  });

  return changed ? nextParty : party;
}

export function generatedEnemyToCombatant(enemy: CombatEnemy, index: number, fallbackLevel: number): Combatant {
  const maxHp = Math.max(1, readCombatNumber(enemy.maxHp) ?? readCombatNumber(enemy.hp) ?? 1);
  const hp = Math.max(0, Math.min(maxHp, readCombatNumber(enemy.hp) ?? maxHp));
  const level = combatLevelFromHp(maxHp, fallbackLevel);
  const element = enemy.attacks?.find((attack) => attack.element)?.element;
  const combatClass = typeof enemy.class === "string" && enemy.class.trim() ? enemy.class.trim() : undefined;
  const movementMode = normalizeCombatMovementMode(enemy.movementMode);
  return {
    aiHints: enemy.aiHints,
    projectile: enemy.projectile,
    requiresSight: enemy.requiresSight,
    boss: enemy.boss,
    spellSlots: enemy.spellSlots,
    mp: enemy.mp ?? enemy.maxMp ?? 20 + level * 3,
    maxMp: enemy.maxMp ?? enemy.mp ?? 20 + level * 3,
    id: `generated-enemy-${index}-${slugifyCombatantId(enemy.name)}`,
    name: enemy.name || `Enemy ${index + 1}`,
    hp,
    maxHp,
    attack: 9 + level * 2,
    defense: 4 + level,
    speed: 5 + level,
    level,
    side: "enemy",
    sprite: enemy.sprite || undefined,
    statusEffects: combatStatusEffectsFromGenerated(enemy.statuses),
    skills: combatSkillsFromGeneratedAttacks(enemy.attacks, level),
    element,
    combatClass,
    movementMode,
    // The ruleset's own terms for this opponent, carried as the blueprint wrote them. The server is
    // what looks a creature up, clamps a proposal onto a tier and decides which of the three it
    // uses; a fight on any other style never reads them.
    ...(typeof enemy.creature === "string" && enemy.creature.trim() ? { creature: enemy.creature.trim() } : {}),
    ...(typeof enemy.tier === "string" && enemy.tier.trim() ? { tier: enemy.tier.trim() } : {}),
    // What an invented one is, which says what works on it (Turn Undead).
    ...(typeof enemy.creatureType === "string" && enemy.creatureType.trim()
      ? { creatureType: enemy.creatureType.trim() }
      : {}),
    ...(enemy.proposed !== undefined ? { proposed: enemy.proposed } : {}),
    // Classic Marinara classes: the bestiary family and tier the setup gave it (read only by such a game).
    // Until the fight starts this is the setup's word on the foe, not the screen's view of it.
    ...(enemy.marinara && typeof enemy.marinara === "object"
      ? { marinara: enemy.marinara as unknown as Combatant["marinara"] }
      : {}),
    ...(enemy.surprised === true ? { surprised: true } : {}),
    ...(enemy.inLair === true ? { inLair: true } : {}),
    ...(enemy.start ? { start: enemy.start } : {}),
    ...(Array.isArray(enemy.carrying) ? { carrying: enemy.carrying } : {}),
    ...(Array.isArray(enemy.standing) && enemy.standing.length ? { standing: enemy.standing } : {}),
  };
}

function cleanGameNpcDisplayName(value: string): string {
  return cleanNpcAvatarDisplayName(value);
}

function normalizeGameNpcJournalName(value: string): string {
  return normalizeSceneAssetName(cleanGameNpcDisplayName(value));
}

function pruneGameJournalNpc(rawJournal: unknown, npcName: string): unknown {
  if (!rawJournal || typeof rawJournal !== "object" || Array.isArray(rawJournal)) {
    return rawJournal;
  }

  const journal = rawJournal as Record<string, unknown>;
  const target = normalizeGameNpcJournalName(npcName);
  if (!target) return rawJournal;

  const npcLog = Array.isArray(journal.npcLog)
    ? journal.npcLog.filter((entry) => {
        if (!entry || typeof entry !== "object") return true;
        const name = (entry as { npcName?: unknown }).npcName;
        return typeof name !== "string" || normalizeGameNpcJournalName(name) !== target;
      })
    : journal.npcLog;

  const entries = Array.isArray(journal.entries)
    ? journal.entries.filter((entry) => {
        if (!entry || typeof entry !== "object") return true;
        const record = entry as { type?: unknown; title?: unknown };
        if (record.type !== "npc" || typeof record.title !== "string") return true;
        const title = record.title.replace(/^[^\p{L}\p{N}]+/u, "").trim();
        return normalizeGameNpcJournalName(title) !== target;
      })
    : journal.entries;

  return {
    ...journal,
    npcLog,
    entries,
  };
}

function normalizePartyLookupName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildPartyNpcId(name: string): string {
  const slug = normalizePartyLookupName(name).replace(/\s+/g, "-");
  const encodedSlug = encodeURIComponent(name.trim().toLowerCase())
    .replace(/%/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `npc:${slug || encodedSlug || "unknown"}`;
}

function buildPartyNpcLookup(npcs: GameNpc[], metadataNpcs: unknown): Map<string, GameNpc> {
  const lookup = new Map<string, GameNpc>();
  const add = (npc: GameNpc) => {
    if (!npc.name) return;
    lookup.set(buildPartyNpcId(npc.name), npc);
  };
  if (Array.isArray(metadataNpcs)) {
    for (const npc of metadataNpcs) {
      if (npc && typeof npc === "object" && typeof (npc as GameNpc).name === "string") {
        add(npc as GameNpc);
      }
    }
  }
  for (const npc of npcs) add(npc);
  return lookup;
}

function getActivePartyIds(chatMeta: Record<string, unknown>): string[] {
  if (Array.isArray(chatMeta.gamePartyCharacterIds)) {
    return (chatMeta.gamePartyCharacterIds as string[]).filter((id) => typeof id === "string" && id.trim().length > 0);
  }
  const config = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
  return Array.isArray(config?.partyCharacterIds)
    ? (config.partyCharacterIds as string[]).filter((id) => typeof id === "string" && id.trim().length > 0)
    : [];
}

function mergeUniqueIds(...groups: string[][]): string[] {
  return Array.from(new Set(groups.flat().filter((id) => typeof id === "string" && id.trim().length > 0)));
}

function getChatCharacterIds(value: unknown): string[] {
  try {
    const rawIds = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(rawIds) ? rawIds.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  } catch {
    return [];
  }
}

function extractGameDialogueSpeakerNames(content: string): string[] {
  const names = new Set<string>();
  const patterns = [
    /^\s*\[([^\]]+)]\s*\[(?:main|side|extra|action|thought|whisper(?::[^\]]+)?)\]/gim,
    /^\s*\[([^\]]+)]\s*(?:\[[^\]]+])?\s*:/gim,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      const name = match[1]?.trim();
      if (name && !name.includes(":")) names.add(name);
    }
  }

  return [...names];
}

function extractNarrationSnippetForName(narration: string, name: string): string {
  const cleaned = narration
    .replace(/<[^>]+>/g, " ")
    .replace(/\[[^\]]+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return `${name} appears in the current scene.`;

  const nameRe = new RegExp(`\\b${escapeRegExp(name)}\\b`, "i");
  const sentenceMatches = cleaned.match(/[^.!?\n]+[.!?]?/g) ?? [];
  for (const rawSentence of sentenceMatches) {
    const sentence = rawSentence.trim();
    if (sentence && nameRe.test(sentence)) {
      return sentence.slice(0, 280);
    }
  }

  const matchIndex = cleaned.search(nameRe);
  if (matchIndex === -1) return `${name} appears in the current scene.`;

  const start = Math.max(0, matchIndex - 100);
  const end = Math.min(cleaned.length, matchIndex + 220);
  return cleaned.slice(start, end).trim();
}

function extractNarrationNpcCandidates(
  narration: string,
  excludedNames: string[],
): Array<{ name: string; description: string }> {
  const candidates = new Map<string, { name: string; description: string }>();
  const excluded = new Set(excludedNames.map(normalizeSceneAssetName));
  const addCandidate = (rawName: string) => {
    const name = rawName.trim();
    if (!isLikelyNarrationNpcName(name)) return;

    const normalizedName = normalizeSceneAssetNameForGeneration(name);
    if (
      !normalizedName ||
      excluded.has(normalizedName) ||
      GENERIC_NPC_NAME_LABELS.has(normalizedName) ||
      candidates.has(normalizedName)
    ) {
      return;
    }

    candidates.set(normalizedName, {
      name,
      description: extractNarrationSnippetForName(narration, name),
    });
  };

  for (const speakerName of extractGameDialogueSpeakerNames(narration)) {
    addCandidate(speakerName);
  }

  const patterns = [
    /<speaker="([^"]+)">/gi,
    new RegExp(`(?:^|\\n)\\s*([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+)?)\\s*:\\s*["“«「]`, "gm"),
    new RegExp(
      `"[^"]+"[,.]?\\s+([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+)?)\\s+${NARRATION_NPC_SPEECH_VERB_PATTERN}\\b`,
      "gi",
    ),
    new RegExp(`\\b([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+)?)\\b\\s+${NARRATION_NPC_SPEECH_VERB_PATTERN}\\b`, "gi"),
    /\b(?:named|called)\s+([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+)?)\b/gi,
    /\b([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+)?),\s+(?:a|an|the)\b/g,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(narration)) !== null) {
      const rawName = match[1]?.trim();
      if (rawName) addCandidate(rawName);
    }
  }

  return [...candidates.values()];
}

function mergeSceneAssetNpcCandidates(
  trackedNpcs: GameNpc[],
  metadataNpcs: unknown,
  presentCharacters: SceneAssetPresentCharacter[],
  excludedNames: string[],
  currentLocation: string | null | undefined,
  narration: string,
): GameNpc[] {
  const excluded = new Set(excludedNames.map(normalizeSceneAssetName));
  const candidates = new Map<string, GameNpc>();
  const descriptionPriority = (source: GameNpc["descriptionSource"] | undefined) => {
    switch (source) {
      case "user":
        return 4;
      case "model":
      case "world":
        return 3;
      case "library":
        return 2;
      case "narration":
        return 1;
      default:
        return 0;
    }
  };
  const chooseDescription = (existing: GameNpc, incoming: GameNpc) => {
    const existingDescription = typeof existing.description === "string" ? existing.description.trim() : "";
    const incomingDescription = typeof incoming.description === "string" ? incoming.description.trim() : "";
    if (!incomingDescription) {
      return {
        description: existingDescription,
        descriptionSource: existing.descriptionSource || incoming.descriptionSource,
      };
    }
    if (!existingDescription) {
      return {
        description: incomingDescription,
        descriptionSource: incoming.descriptionSource || existing.descriptionSource,
      };
    }

    const existingPriority = descriptionPriority(existing.descriptionSource);
    const incomingPriority = descriptionPriority(incoming.descriptionSource);
    if (incomingPriority > existingPriority) {
      return {
        description: incomingDescription,
        descriptionSource: incoming.descriptionSource || existing.descriptionSource,
      };
    }

    return {
      description: existingDescription,
      descriptionSource: existing.descriptionSource || incoming.descriptionSource,
    };
  };

  const addNpcCandidate = (npc: GameNpc) => {
    const name = typeof npc.name === "string" ? npc.name.trim() : "";
    const normalizedName = normalizeSceneAssetName(name);
    if (!normalizedName) return;
    const existing = candidates.get(normalizedName);
    if (!existing) {
      candidates.set(normalizedName, { ...npc, name });
      return;
    }
    const chosenDescription = chooseDescription(existing, npc);
    candidates.set(normalizedName, {
      ...existing,
      description: chosenDescription.description,
      descriptionSource: chosenDescription.descriptionSource,
      gender: existing.gender ?? npc.gender ?? null,
      pronouns: existing.pronouns ?? npc.pronouns ?? null,
      location: existing.location || npc.location,
      avatarUrl: existing.avatarUrl || npc.avatarUrl,
    });
  };

  for (const npc of trackedNpcs) {
    addNpcCandidate(npc);
  }

  if (Array.isArray(metadataNpcs)) {
    for (const rawNpc of metadataNpcs) {
      if (!rawNpc || typeof rawNpc !== "object") continue;
      addNpcCandidate(rawNpc as GameNpc);
    }
  }

  for (const presentCharacter of presentCharacters) {
    const name = typeof presentCharacter.name === "string" ? presentCharacter.name.trim() : "";
    if (!name) continue;

    const normalizedName = normalizeSceneAssetName(name);
    if (!normalizedName || excluded.has(normalizedName)) continue;

    const description = typeof presentCharacter.appearance === "string" ? presentCharacter.appearance.trim() : "";
    const avatarUrl =
      typeof presentCharacter.avatarPath === "string" && presentCharacter.avatarPath.trim()
        ? presentCharacter.avatarPath.trim()
        : null;
    const existing = candidates.get(normalizedName);

    if (!existing) continue;

    candidates.set(normalizedName, {
      ...existing,
      description: existing.description || description,
      descriptionSource: existing.description
        ? existing.descriptionSource
        : description
          ? (existing.descriptionSource ?? "narration")
          : existing.descriptionSource,
      location: existing.location || currentLocation || "",
      avatarUrl: existing.avatarUrl || avatarUrl,
    });
  }

  for (const candidate of extractNarrationNpcCandidates(narration, excludedNames)) {
    const normalizedName = normalizeSceneAssetName(candidate.name);
    if (!normalizedName) continue;

    const existing = candidates.get(normalizedName);
    if (!existing) continue;

    candidates.set(normalizedName, {
      ...existing,
      description: existing.description || candidate.description,
      descriptionSource: existing.description
        ? existing.descriptionSource
        : candidate.description
          ? (existing.descriptionSource ?? "narration")
          : existing.descriptionSource,
    });
  }

  return [...candidates.values()];
}

function buildNpcAvatarLookup(
  trackedNpcs: GameNpc[],
  presentCharacters: SceneAssetPresentCharacter[],
  metadataNpcs: unknown,
): Map<string, string> {
  const lookup = new Map<string, string>();
  const add = (name: unknown, avatarUrl: unknown) => {
    if (typeof name !== "string" || typeof avatarUrl !== "string") return;
    const normalizedName = normalizeSceneAssetName(name);
    const normalizedAvatarUrl = avatarUrl.trim();
    if (!normalizedName || !normalizedAvatarUrl) return;
    lookup.set(normalizedName, normalizedAvatarUrl);
  };

  for (const npc of trackedNpcs) add(npc.name, npc.avatarUrl);
  for (const presentCharacter of presentCharacters) add(presentCharacter.name, presentCharacter.avatarPath);
  if (Array.isArray(metadataNpcs)) {
    for (const npc of metadataNpcs) {
      if (!npc || typeof npc !== "object") continue;
      const record = npc as Record<string, unknown>;
      add(record.name, record.avatarUrl);
    }
  }

  return lookup;
}

function buildNpcAvatarRequests(
  sceneAssetNpcs: SceneAssetNpcAvatarCandidate[],
  npcAvatarLookup: Map<string, string>,
  failedNpcAvatarNames?: Iterable<string>,
): SceneAssetNpcAvatarCandidate[] {
  const failedNpcAvatarNameSet = new Set(
    [...(failedNpcAvatarNames ?? [])].map(normalizeSceneAssetName).filter(Boolean),
  );

  return sceneAssetNpcs
    .filter((npc) => {
      const normalizedName = normalizeSceneAssetName(npc.name);
      if (!normalizedName || !npc.description) return false;
      if (failedNpcAvatarNameSet.has(normalizedName)) return true;
      return !npc.avatarUrl && !npcAvatarLookup.has(normalizedName);
    })
    .map((npc) => ({
      name: npc.name,
      description: npc.description,
      gender: npc.gender ?? null,
      pronouns: npc.pronouns ?? null,
    }))
    .slice(0, 10);
}

const SpriteOverlay = lazy(async () => {
  const module = await import("../chat/SpriteOverlay");
  return { default: module.SpriteOverlay };
});

// 2D and 3D Avatars: loads only in games where an avatar agent is on.
const AvatarStage = lazy(async () => {
  const module = await import("../../features/avatars/stage/AvatarStage");
  return { default: module.AvatarStage };
});

const GameSessionHistory = lazy(async () => {
  const module = await import("./GameSessionHistory");
  return { default: module.GameSessionHistory };
});

const GameSetupWizard = lazy(async () => {
  const module = await import("./GameSetupWizard");
  return { default: module.GameSetupWizard };
});

const GameJournal = lazy(async () => {
  const module = await import("./GameJournal");
  return { default: module.GameJournal };
});

const WorldOverworld = lazy(async () => {
  const module = await import("./WorldOverworld");
  return { default: module.WorldOverworld };
});

const DungeonMapView = lazy(async () => {
  const module = await import("./DungeonMapView");
  return { default: module.DungeonMapView };
});

const TownView = lazy(async () => {
  const module = await import("./TownView");
  return { default: module.TownView };
});

const GameSessionReplay = lazy(async () => {
  const module = await import("./GameSessionReplay");
  return { default: module.GameSessionReplay };
});

const GameAssetsBrowserView = lazy(async () => {
  const module = await import("../game-assets/GameAssetsBrowserView");
  return { default: module.GameAssetsBrowserView };
});

const DirectedCombatUI = lazy(() => import("./DirectedCombatUI").then((m) => ({ default: m.DirectedCombatUI })));

// Panels that show on demand load with it, not with the surface: opening a Game chat downloaded the character
// sheet, the party sheet with the ruleset sheet editor, the inventory and the weather, about 220 KB (panel 4 #12).
const GameCharacterSheet = lazy(() =>
  import("./GameCharacterSheet").then((module) => ({ default: module.GameCharacterSheet })),
);
const GameRulesetPartySheet = lazy(() =>
  import("./GameRulesetSheet").then((module) => ({ default: module.GameRulesetPartySheet })),
);
const GameInventory = lazy(() => import("./GameInventory").then((module) => ({ default: module.GameInventory })));
const WeatherEffects = lazy(() =>
  import("../chat/WeatherEffects").then((module) => ({ default: module.WeatherEffects })),
);

/** For a combat style without its own state: nothing to listen to. */
const subscribeNever = () => () => {};

const StoryboardBackgroundControls = lazy(async () => {
  const module = await import("./StoryboardBackgroundControls");
  return { default: module.StoryboardBackgroundControls };
});

import { Modal } from "../ui/Modal";
import { Textarea } from "../ui/Input";
import type {
  Chat,
  SessionSummary,
  Combatant,
  Message,
  GameCombatStateSnapshot,
  GameCombatStyle,
  TacticalCombatState,
  TacticalBattlefieldBrief,
  CombatStyleNotes,
} from "@marinara-engine/shared";
import type { CharacterMap, PersonaInfo } from "../chat/chat-area.types";
import { chatAvatarParticipants } from "../../features/avatars/stage/avatar-stage-logic";
import { useChatAvatarAgentIds } from "../../features/avatars/stage/use-chat-avatar-agents";
import { ConnectionSelect } from "../connections/ConnectionSelect";

/** Typewriter component for the intro screen — reveals text character-by-character. */
/** How long the world overview takes to type out at most, however long it is. */
const INTRO_TYPEWRITER_MAX_MS = 20_000;

/** A chat name the player chose, or null for the launcher's placeholder ("New Game"). */
function namedGame(
  name: string | null | undefined,
  localize: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  // Home names a new game "New {{mode}}" and the Chats list "New Game"; in some languages the two differ.
  const gameLabel = localize(CHAT_MODE_OPTIONS.find((option) => option.mode === "game")?.labelKey ?? "game");
  const placeholders = [
    localize("navigation.chatSidebar.new.game"),
    localize("home.newChat.defaultName", { mode: gameLabel }),
    "New Game",
  ];
  return placeholders.includes(trimmed) ? null : trimmed;
}

/**
 * A game left unnamed is named after its world (its setting, else its genre) instead of "New Game", so two games
 * are not "New Game" and "New Game · 2" beside a "New Game" button (panel p8-15).
 */
function defaultGameName(
  config: { setting?: string | null; genre?: string | null },
  localize: (key: string, options?: Record<string, unknown>) => string,
): string {
  // An empty Setting box's stand-in ("A fantasy world") is not a name either: the genre names it (p11-21).
  const setting = chosenGameSetting(config) ?? "";
  // "Surprise me, go wild!" is an instruction to the Game Master, not a name (QC panel 6, p8-08).
  if (setting && setting !== SURPRISE_SETUP_TEXT)
    return setting.length > 48 ? `${setting.slice(0, 47).trimEnd()}…` : setting;
  const genre = config.genre?.trim();
  return genre ? localize("game.defaultName", { genre }) : localize("navigation.chatSidebar.new.game");
}

function IntroTypewriter({ text, onComplete }: { text: string; onComplete?: () => void }) {
  const [visible, setVisible] = useState(0);
  const endRef = useRef<HTMLSpanElement>(null);
  const firedRef = useRef(false);
  // The latest callback, so a parent re-rendering with a new one never restarts the clock.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  // Use elapsed time so a re-render or a throttled background tab cannot stall Continue.
  // Speed up long overviews to keep the reveal within 20 seconds.
  const startedAtRef = useRef<number | null>(null);
  useEffect(() => {
    if (visible >= text.length) {
      if (!firedRef.current) {
        firedRef.current = true;
        onCompleteRef.current?.();
      }
      return;
    }
    startedAtRef.current ??= performance.now();
    const msPerChar = Math.min(28, INTRO_TYPEWRITER_MAX_MS / Math.max(1, text.length));
    const t = window.setTimeout(() => {
      const byClock = Math.floor((performance.now() - startedAtRef.current!) / msPerChar);
      setVisible((v) => Math.min(text.length, Math.max(v + 1, byClock)));
    }, 28);
    return () => window.clearTimeout(t);
  }, [visible, text.length]);
  // Keep the reveal edge in view by scrolling the nearest scrollable ancestor.
  // A nested overflow-y-auto here blocks Android touch-scroll from reaching the
  // parent scroll container, so we don't create our own overflow on this div.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [visible]);
  return (
    <div>
      <p className="text-sm leading-relaxed text-[var(--foreground)]/70 dark:text-white/70 whitespace-pre-line">
        {text.slice(0, visible)}
        {visible < text.length && (
          <span className="animate-pulse text-[var(--foreground)]/40 dark:text-white/40">▌</span>
        )}
        <span ref={endRef} />
      </p>
    </div>
  );
}

function normalizeInventoryName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function interactiveCommandKey(chatId: string, messageId: string): string {
  return `${chatId}:${messageId}`;
}

function backgroundAssetUrl(entry: { path: string }): string {
  return gameAssetFileUrl(entry.path) ?? "";
}

/** A missing background's stand-in: a library background naming the same place, or none (the neutral backdrop). */
function pickFallbackBackgroundTag(
  requested: string | undefined | null,
  manifest: Record<string, { path: string }> | null,
): string | null {
  return pickFallbackGameBackgroundTag(requested, Object.keys(manifest ?? {}));
}

const DEFAULT_GAME_AUDIO_SETTINGS = {
  masterVolume: 50,
  musicVolume: 60,
  sfxVolume: 80,
  ttsVolume: 100,
  ambientVolume: 50,
  audioMuted: false,
};
const GAME_AUDIO_SETTINGS_STORAGE_KEY = "marinara-engine-game-audio";

type GameAudioSettings = typeof DEFAULT_GAME_AUDIO_SETTINGS;

function normalizeVolume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : fallback;
}

function getEffectiveVolume(masterVolume: number, channelVolume: number): number {
  return (Math.max(0, Math.min(100, masterVolume)) / 100) * (Math.max(0, Math.min(100, channelVolume)) / 100);
}

function readPersistedGameAudioSettings(): GameAudioSettings {
  const defaults = { ...DEFAULT_GAME_AUDIO_SETTINGS, audioMuted: readStoredText("game-audio-muted") === "true" };

  try {
    const raw = readStoredText(GAME_AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw) as Partial<GameAudioSettings>;
    const masterVolume = normalizeVolume(parsed.masterVolume, defaults.masterVolume);
    const audioMuted = typeof parsed.audioMuted === "boolean" ? parsed.audioMuted : masterVolume === 0;

    return {
      masterVolume,
      musicVolume: normalizeVolume(parsed.musicVolume, defaults.musicVolume),
      sfxVolume: normalizeVolume(parsed.sfxVolume, defaults.sfxVolume),
      ttsVolume: normalizeVolume(parsed.ttsVolume, defaults.ttsVolume),
      ambientVolume: normalizeVolume(parsed.ambientVolume, defaults.ambientVolume),
      audioMuted: audioMuted || masterVolume === 0,
    };
  } catch {
    return defaults;
  }
}

type CombatStatusEffectLike = NonNullable<Combatant["statusEffects"]>[number];

type CombatStatusTemplate = {
  aliases: string[];
  name: string;
  stat: CombatStatusEffectLike["stat"];
  modifier: number;
  turnsLeft: number;
};

const COMBAT_STATUS_TEMPLATES: CombatStatusTemplate[] = [
  { aliases: ["bleed", "bleeding", "hemorrhage"], name: "Bleed", stat: "hp", modifier: -6, turnsLeft: 3 },
  { aliases: ["poison", "poisoned", "venom", "toxin"], name: "Poison", stat: "hp", modifier: -8, turnsLeft: 3 },
  { aliases: ["burn", "burning", "ignite", "scorch"], name: "Burn", stat: "hp", modifier: -7, turnsLeft: 3 },
  { aliases: ["blessing", "blessed", "bless"], name: "Blessing", stat: "attack", modifier: 4, turnsLeft: 3 },
  { aliases: ["regen", "regeneration", "regenerate"], name: "Regeneration", stat: "hp", modifier: 6, turnsLeft: 3 },
  { aliases: ["shield", "barrier", "ward", "guard"], name: "Barrier", stat: "defense", modifier: 4, turnsLeft: 2 },
  { aliases: ["haste", "quick", "swift"], name: "Haste", stat: "speed", modifier: 4, turnsLeft: 2 },
  { aliases: ["slow", "slowed", "chill", "chilled"], name: "Slow", stat: "speed", modifier: -4, turnsLeft: 2 },
  { aliases: ["stun", "stunned", "paralyze", "paralyzed"], name: "Stunned", stat: "speed", modifier: -6, turnsLeft: 1 },
  { aliases: ["weaken", "weakened", "curse", "cursed"], name: "Weakened", stat: "attack", modifier: -4, turnsLeft: 2 },
];

const COMBAT_STATUS_PARTY_TARGETS = new Set([
  "party",
  "all party",
  "whole party",
  "all allies",
  "allied party",
  "all players",
  "players",
  "all party members",
]);

const COMBAT_STATUS_ENEMY_TARGETS = new Set([
  "enemy",
  "enemies",
  "all enemies",
  "all foes",
  "foes",
  "monsters",
  "all monsters",
]);

function normalizeCombatStatusKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleizeCombatStatusName(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function findCombatStatusTemplate(effectName: string): CombatStatusTemplate | null {
  const normalized = normalizeCombatStatusKey(effectName);
  return (
    COMBAT_STATUS_TEMPLATES.find((template) =>
      template.aliases.some((alias) => normalizeCombatStatusKey(alias) === normalized),
    ) ?? null
  );
}

function inferCombatStatusFallback(effectName: string): Omit<CombatStatusEffectLike, "name"> {
  const normalized = normalizeCombatStatusKey(effectName);

  if (/(bleed|poison|venom|burn|toxin|curse|corrode|rot|decay)/.test(normalized)) {
    return { stat: "hp", modifier: -5, turnsLeft: 3 };
  }
  if (/(regen|recovery|recover|mend|heal|restoration)/.test(normalized)) {
    return { stat: "hp", modifier: 5, turnsLeft: 3 };
  }
  if (/(bless|fury|rage|focus|strength|empower)/.test(normalized)) {
    return { stat: "attack", modifier: 4, turnsLeft: 3 };
  }
  if (/(shield|barrier|ward|guard|protect|fortify|stone)/.test(normalized)) {
    return { stat: "defense", modifier: 4, turnsLeft: 2 };
  }
  if (/(haste|quick|swift|accelerat)/.test(normalized)) {
    return { stat: "speed", modifier: 4, turnsLeft: 2 };
  }
  if (/(slow|freeze|stun|chill|paraly)/.test(normalized)) {
    return { stat: "speed", modifier: -4, turnsLeft: 2 };
  }
  if (/(weak|blind|fear|hex)/.test(normalized)) {
    return { stat: "attack", modifier: -4, turnsLeft: 2 };
  }

  return { stat: "hp", modifier: -4, turnsLeft: 2 };
}

function buildCombatStatusEffect(tag: CombatStatusTag): CombatStatusEffectLike {
  const template = findCombatStatusTemplate(tag.effect);
  const fallback = template
    ? { stat: template.stat, modifier: template.modifier, turnsLeft: template.turnsLeft }
    : inferCombatStatusFallback(tag.effect);

  return {
    name: template?.name ?? (titleizeCombatStatusName(tag.effect) || "Status"),
    stat: tag.stat ?? fallback.stat,
    modifier: tag.modifier ?? fallback.modifier,
    turnsLeft: Math.max(1, Math.trunc(tag.turns ?? fallback.turnsLeft)),
  };
}

function matchesCombatStatusTarget(target: string, combatant: Combatant): boolean {
  const normalizedTarget = normalizeCombatStatusKey(target);
  const normalizedName = normalizeCombatStatusKey(combatant.name);
  const normalizedId = normalizeCombatStatusKey(combatant.id);

  return (
    normalizedName === normalizedTarget ||
    normalizedId === normalizedTarget ||
    normalizedName.includes(normalizedTarget) ||
    normalizedTarget.includes(normalizedName)
  );
}

function upsertCombatStatusEffect(
  effects: CombatStatusEffectLike[] | undefined,
  nextEffect: CombatStatusEffectLike,
): CombatStatusEffectLike[] {
  const existingEffects = effects ?? [];
  const normalizedNextName = normalizeCombatStatusKey(nextEffect.name);
  const existingIndex = existingEffects.findIndex(
    (effect) => normalizeCombatStatusKey(effect.name) === normalizedNextName,
  );

  if (existingIndex === -1) {
    return [...existingEffects, nextEffect];
  }

  return existingEffects.map((effect, index) => {
    if (index !== existingIndex) return effect;
    return {
      ...effect,
      ...nextEffect,
      turnsLeft: Math.max(effect.turnsLeft, nextEffect.turnsLeft),
    };
  });
}

function applyCombatStatusTagsToCombatants(
  party: Combatant[],
  enemies: Combatant[],
  tags: CombatStatusTag[],
): { party: Combatant[]; enemies: Combatant[]; appliedCount: number } {
  let nextParty = party;
  let nextEnemies = enemies;
  let appliedCount = 0;

  for (const tag of tags) {
    const normalizedTarget = normalizeCombatStatusKey(tag.target);
    const applyToParty = COMBAT_STATUS_PARTY_TARGETS.has(normalizedTarget);
    const applyToEnemies = COMBAT_STATUS_ENEMY_TARGETS.has(normalizedTarget);
    const effect = buildCombatStatusEffect(tag);

    if (applyToParty) {
      nextParty = nextParty.map((combatant) => ({
        ...combatant,
        statusEffects: upsertCombatStatusEffect(combatant.statusEffects, effect),
      }));
      appliedCount += nextParty.length;
      continue;
    }

    if (applyToEnemies) {
      nextEnemies = nextEnemies.map((combatant) => ({
        ...combatant,
        statusEffects: upsertCombatStatusEffect(combatant.statusEffects, effect),
      }));
      appliedCount += nextEnemies.length;
      continue;
    }

    let matched = false;
    nextParty = nextParty.map((combatant) => {
      if (!matchesCombatStatusTarget(tag.target, combatant)) return combatant;
      matched = true;
      return {
        ...combatant,
        statusEffects: upsertCombatStatusEffect(combatant.statusEffects, effect),
      };
    });
    nextEnemies = nextEnemies.map((combatant) => {
      if (!matchesCombatStatusTarget(tag.target, combatant)) return combatant;
      matched = true;
      return {
        ...combatant,
        statusEffects: upsertCombatStatusEffect(combatant.statusEffects, effect),
      };
    });
    if (matched) appliedCount += 1;
  }

  return { party: nextParty, enemies: nextEnemies, appliedCount };
}

/** An element word as the game's own element: one of its set by id, label or a classic
 *  alias ("pyro" is fire), so the screen and the fight read one element; another word keeps the
 *  older aliases it always had. */
function normalizeCombatElement(value: string, elements: WorldElementSet): string {
  const own = worldElementId(elements, value);
  if (own) return own;
  const normalized = value.trim().toLowerCase();
  const aliases: Record<string, string> = {
    water: "hydro",
    wind: "anemo",
    earth: "geo",
    stone: "geo",
    nature: "dendro",
    plant: "dendro",
  };
  return aliases[normalized] ?? normalized;
}

function applyElementAttackTagsToCombatants(
  party: Combatant[],
  enemies: Combatant[],
  tags: ElementAttackTag[],
  elements: WorldElementSet,
): { party: Combatant[]; enemies: Combatant[]; appliedCount: number } {
  let appliedCount = 0;
  const applyTag = (combatant: Combatant, tag: ElementAttackTag): Combatant => ({
    ...combatant,
    elementAura: {
      element: normalizeCombatElement(tag.element, elements),
      gauge: 1,
      sourceId: `gm:${normalizeCombatStatusKey(tag.target)}:${normalizeCombatElement(tag.element, elements)}`,
    },
  });

  const nextParty = party.map((combatant) => {
    const tag = tags.find((candidate) => matchesCombatStatusTarget(candidate.target, combatant));
    if (!tag) return combatant;
    appliedCount += 1;
    return applyTag(combatant, tag);
  });

  const nextEnemies = enemies.map((combatant) => {
    const tag = tags.find((candidate) => matchesCombatStatusTarget(candidate.target, combatant));
    if (!tag) return combatant;
    appliedCount += 1;
    return applyTag(combatant, tag);
  });

  return { party: nextParty, enemies: nextEnemies, appliedCount };
}

import {
  AlertTriangle,
  BookOpen,
  Braces,
  History,
  Feather,
  Folder,
  Film,
  Image,
  ImagePlus,
  Map as MapIcon,
  PanelsTopLeft,
  Pencil,
  Play,
  Plug,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Crown,
  Settings2,
  Square,
  Volume2,
  VolumeX,
  X,
  Gamepad2,
  SlidersHorizontal,
} from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { ReplyWritingStatus } from "@/components/chat/ReplyWritingStatus";
import { CombatNarrationFrame } from "../../lib/combat-narration";
import { readCombatNarrationMode } from "@marinara-engine/shared";
import { SURPRISE_SETUP_TEXT, generatedWorldName } from "../../lib/game-setup-suggestions";

/** Randomly sample up to `max` items from an array (Fisher-Yates shuffle). */
function sampleTags(tags: string[], max: number): string[] {
  if (tags.length <= max) return tags;
  const shuffled = [...tags];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  return shuffled.slice(0, max);
}

function backgroundOptionKey(tag: string): string {
  let slug = tag
    .trim()
    .toLowerCase()
    .replace(/:/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const prefixPattern = /^(?:backgrounds|fantasy|modern|scifi|user|generated|illustrations|q-[a-z0-9]{6,})-+/;
  while (prefixPattern.test(slug)) {
    slug = slug.replace(prefixPattern, "");
  }
  return slug || tag.trim().toLowerCase();
}

function getSceneBackgroundTags(assetKeys: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const key of assetKeys) {
    if (!key.startsWith("backgrounds:") || key.startsWith("backgrounds:illustrations:")) continue;
    const dedupeKey = backgroundOptionKey(key);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    result.push(key);
  }
  return result;
}

const RECENT_MUSIC_HISTORY_LIMIT = 8;
const GAME_START_GENERATION_GUIDE =
  "Begin the game now with the first visible GM VN narration/dialogue segment. This is an invisible startup trigger, not a player action. Do not mention a start command.";
const SYNTHETIC_GAME_START_MESSAGE_RE = /^\s*\[start(?:\s+the)?\s+game\]\s*$/i;

function normalizeRecentMusicHistory(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string" && tag.length > 0) : [];
}

function appendRecentMusic(history: string[], tag: string | null | undefined): string[] {
  // Context tracks (#5161) are deliberately KEPT for long stretches; letting
  // them into the anti-repeat window would fill it with one repeated tag and
  // disable the legacy pool's rotation memory.
  if (!tag || isContextMusicTag(tag)) return history.slice(0, RECENT_MUSIC_HISTORY_LIMIT);
  return [tag, ...history.filter((entry) => entry !== tag)].slice(0, RECENT_MUSIC_HISTORY_LIMIT);
}

function normalizeRecentSpotifyTrackHistory(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((uri): uri is string => typeof uri === "string" && uri.startsWith("spotify:track:"))
        .slice(0, SPOTIFY_RECENT_TRACK_HISTORY_LIMIT)
    : [];
}

function appendRecentSpotifyTrack(history: string[], uri: string | null | undefined): string[] {
  if (!uri?.startsWith("spotify:track:")) return history.slice(0, SPOTIFY_RECENT_TRACK_HISTORY_LIMIT);
  return [uri, ...history.filter((entry) => entry !== uri)].slice(0, SPOTIFY_RECENT_TRACK_HISTORY_LIMIT);
}

function formatCombatLogContent(message: Message): string {
  const content = message.content.trim();
  if (!content) return "";
  if (message.role === "user" && SYNTHETIC_GAME_START_MESSAGE_RE.test(content)) return "";
  if (message.role === "assistant" || message.role === "narrator") {
    return parseGmTags(content).cleanContent || content;
  }
  return content.replace(/^\[(?:To the party|To the GM)]\s*/i, "").trim();
}

function buildSegmentEditMap(chatMeta: Record<string, unknown>): Map<string, GameSegmentEdit> {
  const map = new Map<string, GameSegmentEdit>();
  for (const [key, value] of Object.entries(chatMeta)) {
    if (!key.startsWith("segmentEdit:")) continue;
    const edit = normalizeGameSegmentEdit(value);
    if (edit) {
      map.set(key.slice("segmentEdit:".length), edit);
    }
  }
  return map;
}

function buildSegmentDeleteSet(chatMeta: Record<string, unknown>): Set<string> {
  const deleted = new Set<string>();
  for (const [key, value] of Object.entries(chatMeta)) {
    if (key.startsWith("segmentDelete:") && (value === true || value === "true")) {
      deleted.add(key.slice("segmentDelete:".length));
    }
  }
  return deleted;
}

function sameSegmentEditMap(a: Map<string, GameSegmentEdit>, b: Map<string, GameSegmentEdit>): boolean {
  if (a.size !== b.size) return false;
  for (const [key, edit] of a) {
    const other = b.get(key);
    if (!other) return false;
    const fields = new Set([...Object.keys(edit), ...Object.keys(other)]) as Set<keyof GameSegmentEdit>;
    for (const field of fields) if (edit[field] !== other[field]) return false;
  }
  return true;
}

function sameStringSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

function hasGeneratedGameSetupWorld(chatMeta: Record<string, unknown>): boolean {
  if (chatMeta.gameSessionStatus === "ready" || chatMeta.gameSessionStatus === "active") return true;
  if (typeof chatMeta.gameWorldOverview === "string" && chatMeta.gameWorldOverview.trim()) return true;
  if (typeof chatMeta.gameStoryArc === "string" && chatMeta.gameStoryArc.trim()) return true;
  if (chatMeta.gameBlueprint && typeof chatMeta.gameBlueprint === "object") return true;
  if (chatMeta.gameMap && typeof chatMeta.gameMap === "object") return true;
  return Array.isArray(chatMeta.gameNpcs) && chatMeta.gameNpcs.length > 0;
}

interface GameSurfaceProps {
  activeChatId: string;
  chat: Chat;
  chatMeta: Record<string, unknown>;
  messages: Message[];
  isStreaming: boolean;
  isMessagesLoading: boolean;
  characterMap: CharacterMap;
  characters: Array<{
    id: string;
    name: string;
    comment?: string | null;
    avatarUrl?: string;
    description?: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    tags?: string[];
    avatarCrop?: AvatarCrop | null;
    combatIcon?: CombatIconChoice | null;
    nameColor?: string;
    dialogueColor?: string;
    rpgStats?: import("@marinara-engine/shared").RPGStatsConfig;
  }>;
  personaInfo?: PersonaInfo;
  chatBackground?: string | null;
  connectedChatName?: string;
  onCloseSettings: () => void;
  onSwitchChat?: () => void;
  onDeleteMessage: (messageId: string) => void;
  onPeekPrompt?: (messageId: string) => void;
  multiSelectMode?: boolean;
  selectedMessageIds?: Set<string>;
  /** Where avatars stand, their size and framing, and Arrange mode: the chat's layout, which Chat Settings edits. */
  avatarStage: Pick<
    ComponentProps<typeof AvatarStage>,
    "placements" | "characterVisualSettings" | "scale" | "framings" | "editing" | "onPlacementChange" | "onShownChange"
  >;
}

/** The players of a room this Engine hosts, from the room stored on the chat: the host's own room
 *  persona and every other player already in play. Null for any other chat. */
function readHostedRoomHumans(value: unknown): {
  host: { name: string; description: string } | null;
  guests: Array<{ id: string; name: string }>;
} | null {
  const room = value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  if (!room || room.version !== 1 || room.role !== "host" || room.status === "ended") return null;
  const humans = (Array.isArray(room.participants) ? room.participants : []).flatMap((entry) => {
    const participant = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    const persona = participant.persona as { name?: unknown; description?: unknown } | undefined;
    const name = typeof persona?.name === "string" ? persona.name.trim() : "";
    if (!name || typeof participant.id !== "string" || participant.joinsNextRound === true) return [];
    const description = typeof persona?.description === "string" ? persona.description : "";
    return [{ id: participant.id, name, description, isHost: participant.isHost === true }];
  });
  const own = humans.find((human) => human.isHost);
  return {
    host: own ? { name: own.name, description: own.description } : null,
    guests: humans.filter((human) => !human.isHost).map(({ id, name }) => ({ id, name })),
  };
}

/** A Game Mode sheet as party-pane stats: HP and pools as bars, then the attributes. */
function rpgSheetStats(
  sheet:
    | {
        attributes?: Array<{ name: string; value: number }>;
        hp?: { value: number; max: number };
        pools?: Array<{ name: string; value: number; max: number; color?: string }>;
      }
    | null
    | undefined,
) {
  if (!sheet) return [];
  const stats: Array<{ name: string; value: number; max?: number; color?: string }> = [];
  const pools = sheet.pools ?? [];
  if (sheet.hp && !pools.some((pool) => /^(hp|health|hit points?)$/i.test(pool.name.trim()))) {
    stats.push({ name: "HP", value: sheet.hp.value, max: sheet.hp.max });
  }
  for (const pool of pools) stats.push({ name: pool.name, value: pool.value, max: pool.max, color: pool.color });
  for (const attribute of sheet.attributes ?? []) stats.push({ name: attribute.name, value: attribute.value });
  return stats;
}

function GameSurfaceComponent({
  activeChatId,
  chat,
  chatMeta,
  messages,
  isStreaming,
  characterMap,
  characters: libraryCharacters,
  personaInfo: libraryPersonaInfo,
  chatBackground,
  connectedChatName,
  onCloseSettings,
  onSwitchChat,
  onDeleteMessage,
  onPeekPrompt,
  multiSelectMode = false,
  selectedMessageIds,
  isMessagesLoading,
  avatarStage,
}: GameSurfaceProps) {
  // The new layout's game (the game pane, the game tools in Chat settings > Game) on phones and tablets too:
  // the old floating game buttons have nowhere to show in the phone top bar, so Journal, Sessions and the
  // party's HP/MP could not be reached there (game panel 6, H1).
  const overhaulActive = useOverhaulLook();
  // New layout: New Game setup is the page in the game's own tab (owner 2026-11-22), not a window.
  const setupAsPage = useOverhaulLook();
  const ovGameSettingsSlot = useOverhaulStore((state) => state.gameSettingsSlot);
  // A shared room this Engine hosts and has not ended.
  const hostedRoom = (() => {
    const room = chatMeta.multiplayer;
    if (!room || typeof room !== "object") return false;
    const { role, status } = room as { role?: unknown; status?: unknown };
    return role === "host" && status !== "ended";
  })();
  const submitRoomTurn = useContext(HostGameTurn);
  const roomTurnBlocked = hostedRoom && !submitRoomTurn;
  // A human runs this game with the Game Master: a Co-DM, or the Dungeon Master (in a room, the host).
  const gameDm = useMemo(() => gameDmSettingsFromMetadata(chatMeta), [chatMeta]);
  const dmInputMode = gameDm.mode === "ai" ? undefined : gameDm.mode;
  const room = chat.metadata?.multiplayer;
  const sheetBase =
    hostedRoom && room?.role === "host"
      ? { roomId: room.roomId, expected: { gameCharacterCards: chatMeta.gameCharacterCards ?? null } }
      : undefined;
  const roomRevision = hostedRoom && room?.role === "host" ? room.revision : undefined;
  const roomRoundId = hostedRoom && room?.role === "host" ? room.round?.id : undefined;
  // List each player's room persona on their own card, including the host.
  const roomHumans = useMemo(() => readHostedRoomHumans(chatMeta.multiplayer), [chatMeta.multiplayer]);
  const personaInfo = useMemo<PersonaInfo | undefined>(() => {
    const own = roomHumans?.host;
    if (!own) return libraryPersonaInfo;
    return libraryPersonaInfo?.name === own.name
      ? libraryPersonaInfo
      : { name: own.name, ...(own.description ? { description: own.description } : {}) };
  }, [libraryPersonaInfo, roomHumans]);
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const handleDmAssist = useCallback<GameDmAssist>(
    async (kind, text) => {
      try {
        const result = await api.post<{ text: string }>("/game/dm-assist", {
          chatId: activeChatId,
          kind,
          text,
          debugMode: useUIStore.getState().debugMode || undefined,
        });
        return result.text?.trim() || null;
      } catch (error) {
        const message =
          error instanceof ApiError && error.payload && typeof error.payload === "object"
            ? String((error.payload as { error?: unknown }).error ?? "")
            : "";
        toast.error(message || t("game.dm.tools.failed"));
        return null;
      }
    },
    [activeChatId, t],
  );
  useRenderTimer("game-surface"); // [#3104 diagnostic]
  const backgroundIllustration = useChatStore((state) => state.backgroundIllustrationChatIds.has(activeChatId));
  const agentsProcessing = useAgentStore((state) => state.processingChatIds.includes(activeChatId));
  const gameSequentialAgents = chatMeta.gameSequentialAgents === true;
  // The setting kit the game was made with, and the elements its fights use.
  const gameKit = useMemo(
    () => gameWorldKitFromMetadata({ gameWorldKit: chatMeta.gameWorldKit }),
    [chatMeta.gameWorldKit],
  );
  const gameElements = useMemo(() => worldElementSet(gameKit), [gameKit]);
  // The game's world, drawn as the overworld, and the real time the overworld has passed.
  // The server's world, as its snapshot keeps it, read again when its recipe is saved anew.
  const gameWorldRecipe = useMemo(
    () => (chatMeta.gameWorld == null ? null : recipeKey(JSON.stringify(chatMeta.gameWorld))),
    [chatMeta.gameWorld],
  );
  const gameWorldQuery = useGameWorld(activeChatId, gameWorldRecipe);
  const gameWorld = gameWorldQuery.data ?? null;
  // A game with a world waits for it rather than showing the scene for a moment first.
  const gameWorldPending = gameWorldRecipe !== null && gameWorldQuery.isPending;
  const overworldClockRef = useRef<WorldOverworldHandle | null>(null);
  // The setting's art family (worldgen W6f): another family's art, music and sounds are left out.
  // A game made without a kit family takes the one its genre and setting name (QC7 p11-05).
  const artFamily =
    worldKitArtFamily(gameKit) ??
    genreArtFamily(
      (chatMeta.gameSetupConfig as { genre?: string } | null | undefined)?.genre,
      (chatMeta.gameSetupConfig as { setting?: string } | null | undefined)?.setting,
    );
  // A game started with an Experience's map pack (worldgen W9e) draws with the pack's tiles while the
  // Experience is installed; otherwise with its setting family's.
  const mapPackId =
    chatMeta.gameMapPack && typeof (chatMeta.gameMapPack as { packageId?: unknown }).packageId === "string"
      ? (chatMeta.gameMapPack as { packageId: string }).packageId
      : null;
  const mapPackQuery = useExperienceMapPack(mapPackId);
  const mapPackTiles = mapPackId && mapPackQuery.isLoading ? ("loading" as const) : (mapPackQuery.data?.tiles ?? null);
  // Its creature packs (Capability API 1.344): the game's fights draw from them before the library's.
  const mapPackCreatures = useMemo(() => mapPackQuery.data?.creatures ?? [], [mapPackQuery.data]);
  // Its people's walking looks (1.346), by person id, for the maps to dress them in.
  const mapPackPeopleSprites = useMemo(
    () =>
      new Map(
        (mapPackQuery.data?.people?.people ?? []).flatMap((person) =>
          person.sprite ? [[person.person, person.sprite] as const] : [],
        ),
      ),
    [mapPackQuery.data],
  );
  const artFamilyRef = useRef(artFamily);
  artFamilyRef.current = artFamily;
  useEffect(() => {
    audioManager.setArtFamily(artFamily);
    return () => audioManager.setArtFamily(undefined);
  }, [artFamily]);
  const gameInputGenerationBlocked = isGenerationSendBlocked({
    streamActive: isStreaming,
    agentsProcessing,
    backgroundIllustration: backgroundIllustration && !gameSequentialAgents,
  });
  useSyncGameState(activeChatId, chatMeta);
  const hierarchicalMapsActive =
    chatMeta.enableAgents === true &&
    Array.isArray(chatMeta.activeAgentIds) &&
    (chatMeta.activeAgentIds as string[]).includes("hierarchical-maps");
  const spatialContext = useSpatialContext(activeChatId, hierarchicalMapsActive);
  const activeSpatialContext = hierarchicalMapsActive ? spatialContext.data : null;
  const activeSpatialContextLoading = hierarchicalMapsActive && spatialContext.isLoading;
  const storyboardAgentChosen =
    chatMeta.enableAgents === true &&
    Array.isArray(chatMeta.activeAgentIds) &&
    (chatMeta.activeAgentIds as string[]).includes(STORYBOARD_AGENT_ID);
  // A game set up with the Storyboard Agent that is no longer installed makes no storyboards and shows none (the
  // server refused every turn with 409, QC Dec 8 p10-10).
  const { data: agentRegistry } = useCapabilityAgentRegistry(storyboardAgentChosen);
  const storyboardAgentActive =
    storyboardAgentChosen && !!agentRegistry?.some((agent) => agent.id === STORYBOARD_AGENT_ID);
  // A package contributing the `game-surface` slot provides this game's mode: its own HUD, menus and
  // combat over the shared narration. Picked at creation and fixed for the game's lifetime, since an
  // experience owns the whole run. Resolved from the MANIFEST, so no package id appears here.
  const gameExperienceId = typeof chatMeta.gameExperienceId === "string" ? chatMeta.gameExperienceId : null;
  const { data: installedCapabilityPackages, isPending: installedCapabilityPackagesPending } =
    useInstalledCapabilityPackages(gameExperienceId !== null);
  const experienceSurfacePackage = useMemo(() => {
    if (!gameExperienceId) return null;
    return selectGameExperiencePackages(installedCapabilityPackages).find((pkg) => pkg.id === gameExperienceId) ?? null;
  }, [gameExperienceId, installedCapabilityPackages]);
  // A starting Experience still owns its game, so it counts as pending and not as missing.
  const experienceStarting = (installedCapabilityPackages ?? []).some(
    (pkg) => pkg.id === gameExperienceId && isInstalledCapabilityStarting(pkg) && capabilityPackageDrawsOwnSurface(pkg),
  );
  const experienceSurfaceId = experienceSurfacePackage?.id ?? null;
  const experienceClientModule = useCapabilityClientModuleState(experienceSurfaceId ?? "");
  /** Class the manifest asks the host to stamp on the game area, so the package can restyle the shared
   *  chrome that renders outside its element. Declared rather than pushed, so it applies on first paint. */
  const experienceSurfaceClass = experienceSurfacePackage?.manifest.contributions?.gameSurface?.surfaceClass ?? null;
  const experienceSurfaceActive = experienceSurfaceId !== null;
  /** Whether the Experience draws a view of its own over Game Mode's; a data-only one (1.373) never does,
   *  so nothing is mounted for it and Game Mode's own view plays it. */
  const experienceDrawsOwnView = capabilityPackageDrawsOwnSurface(experienceSurfacePackage);
  /** Whether an experience owns this game, which is what every built-in-chrome gate tests. Broader than
   *  `experienceSurfaceActive`, but only while the installed-packages query is in flight: on a cold cache
   *  that is false for a moment even though the chat already says an experience owns the run, and the
   *  built-in HUD would flash before the surface replaces it. Once the query settles this follows the
   *  surface, so a game whose package was uninstalled gets the built-in chrome back instead of losing
   *  both. Mounting the capability element stays on `experienceSurfaceActive` — that one needs the
   *  package to actually be there. A data-only Experience (1.373) draws nothing, so once it is known it
   *  owns nothing either, and Game Mode's own view and chrome play it. */
  const experienceOwnsGame =
    (experienceSurfaceActive && experienceDrawsOwnView) ||
    (gameExperienceId !== null && installedCapabilityPackagesPending) ||
    experienceStarting;
  // A game made without a world may be given one from the journal, written for its own
  // setting with its own connection; never one an Experience decides, nor one made as Classic Game Mode.
  const canMakeWorld =
    chatMeta.gameWorld == null &&
    gameExperienceId === null &&
    chatMeta.gameStyle !== "classic" &&
    chatMeta.gameSessionStatus !== "concluded";
  const makeWorldRequest = useMemo(() => {
    const setup = chatMeta.gameSetupConfig as GameSetupConfig | undefined;
    return {
      connectionId: chat.connectionId ?? undefined,
      genre: setup?.genre || "Fantasy",
      setting: setup?.setting || "A world of its own",
      tone: setup?.tone || "Heroic",
      ...(setup?.playerGoals ? { playerGoals: setup.playerGoals } : {}),
      ...(setup?.language ? { language: setup.language } : {}),
      // Written with the game's own reasoning effort, not the connection's.
      ...((chatMeta.chatParameters ?? setup?.generationParameters)
        ? { generationParameters: chatMeta.chatParameters ?? setup?.generationParameters }
        : {}),
    };
  }, [chat.connectionId, chatMeta.gameSetupConfig, chatMeta.chatParameters]);
  const { data: agentConfigs } = useAgentConfigs(storyboardAgentActive || chatMeta.enableSpriteGeneration === true);
  const storyboardAgentConfig = useMemo(
    () => agentConfigs?.find((config) => config.type === STORYBOARD_AGENT_ID) ?? null,
    [agentConfigs],
  );
  const storyboardAgentSettings = useMemo(
    () =>
      normalizeStoryboardAgentSettings(mergeBuiltInAgentSettings(STORYBOARD_AGENT_ID, storyboardAgentConfig?.settings)),
    [storyboardAgentConfig?.settings],
  );
  const illustratorImageConnectionId = useMemo(() => {
    const illustrator = agentConfigs?.find((config) => config.type === "illustrator");
    const connectionId = parseAgentSettingsRecord(illustrator?.settings).imageConnectionId;
    return typeof connectionId === "string" ? connectionId.trim() : "";
  }, [agentConfigs]);

  useEffect(() => {
    return () => {
      ttsService.stop();
    };
  }, [activeChatId]);

  const {
    gameState,
    currentMap,
    maps,
    activeMapId,
    sessionNumber,
    isSetupActive,
    diceRollResult,
    npcs,
    hudWidgets,
    blueprint,
    characterSheetOpen,
    characterSheetCharId,
  } = useGameModeStore(
    useShallow((s) => ({
      gameState: s.gameState,
      currentMap: s.currentMap,
      maps: s.maps,
      activeMapId: s.activeMapId,
      sessionNumber: s.sessionNumber,
      isSetupActive: s.isSetupActive,
      diceRollResult: s.diceRollResults[0] ?? null,
      npcs: s.npcs,
      hudWidgets: s.hudWidgets,
      blueprint: s.blueprint,
      characterSheetOpen: s.characterSheetOpen,
      characterSheetCharId: s.characterSheetCharId,
    })),
  );

  const closeCharacterSheet = useGameModeStore((s) => s.closeCharacterSheet);
  const applyWidgetUpdate = useGameModeStore((s) => s.applyWidgetUpdate);
  const dismissDiceRollResult = useGameModeStore((s) => s.dismissDiceRollResult);
  const weatherEffectsEnabled = useUIStore((s) => s.weatherEffects);
  const gameFullBodySpriteScale = useUIStore((s) => s.gameFullBodySpriteScale);
  const chatBackgroundBlur = useUIStore((s) => s.chatBackgroundBlur);
  const gameMiddleMouseNav = useUIStore((s) => s.gameMiddleMouseNav);
  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const musicPlayerSource = useUIStore((s) => s.musicPlayerSource);
  const generationPhase = useChatStore((s) => (typeof s.generationPhase === "string" ? s.generationPhase : null));
  const gameSnapshot = useGameStateStore((s) => (s.current?.chatId === activeChatId ? s.current : null));
  const gameSceneShelter = useSceneShelter(activeChatId, chatMeta, gameSnapshot?.location ?? null);
  const chatCharacterIds = useMemo(
    () => getChatCharacterIds(chat.characterIds).filter((id) => id !== PROFESSOR_MARI_ID),
    [chat.characterIds],
  );
  // Joined so that a metadata write that leaves the cast alone keeps the same list downstream.
  const gameCharacterIdsKey = useMemo(() => {
    const config = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
    const ids = new Set([...chatCharacterIds, ...getActivePartyIds(chatMeta)]);
    if (typeof config?.gmCharacterId === "string") ids.add(config.gmCharacterId);
    return [...ids].filter((id) => characterMap.has(id)).join("\u0000");
  }, [characterMap, chatCharacterIds, chatMeta]);
  const gameCharacterIds = useMemo(
    () => (gameCharacterIdsKey ? gameCharacterIdsKey.split("\u0000") : []),
    [gameCharacterIdsKey],
  );
  // An unrelated library card with the same name is not a character in this game.
  const characters = useMemo(
    () => libraryCharacters.filter((character) => gameCharacterIds.includes(character.id)),
    [gameCharacterIds, libraryCharacters],
  );
  const gameMusicDjEnabled =
    chatMeta.gameUseMusicDj === true ||
    chatMeta.gameUseSpotifyMusic === true ||
    (Array.isArray(chatMeta.activeAgentIds) && (chatMeta.activeAgentIds as string[]).includes("youtube"));
  const useSpotifyGameMusic = gameMusicDjEnabled && musicPlayerSource === "spotify";
  const useYoutubeGameMusic = gameMusicDjEnabled && musicPlayerSource === "youtube";
  const useCustomGameMusic = gameMusicDjEnabled && musicPlayerSource === "custom";
  const usePackageGameMusic = gameMusicDjEnabled && musicPlayerSource.startsWith("package:");
  const useJsonMusicDjGameMusic = useYoutubeGameMusic || useCustomGameMusic || usePackageGameMusic;
  const useMusicDjPlayerMusic = useSpotifyGameMusic || useJsonMusicDjGameMusic;
  const packageMusicRevision = useSyncExternalStore(subscribeMusicSources, musicSourcesVersion, musicSourcesVersion);
  const activeGameMetaId = typeof chatMeta.gameId === "string" ? chatMeta.gameId : "";
  const sceneRuntimeScopeKey = `${activeChatId}:${activeGameMetaId}`;
  const { data: connectionsList } = useConnections();
  // Music/SFX resolve independently of speech, including explicit legacy picks migrated by the host.
  const gameAudioConnection = useMemo(() => {
    const rows = filterAudioGenerationConnections((connectionsList ?? []) as Record<string, unknown>[]);
    const explicitId = typeof chatMeta.gameAudioConnectionId === "string" ? chatMeta.gameAudioConnectionId : "";
    if (explicitId)
      return rows.find((connection) => matchesAudioGenerationConnectionId(connection, explicitId)) ?? null;
    return (
      rows.find((connection) => isConnectionFlagTrue(connection.defaultForAgents)) ??
      rows.find((connection) => isConnectionFlagTrue(connection.fallbackForAgents)) ??
      null
    );
  }, [connectionsList, chatMeta.gameAudioConnectionId]);
  const generateGameSoundEffects =
    !!gameAudioConnection &&
    audioConnectionSupportsGeneration(gameAudioConnection, "sfx") &&
    chatMeta.gameAudioSoundEffectsEnabled !== false;
  const generateGameMusic =
    !!gameAudioConnection &&
    audioConnectionSupportsGeneration(gameAudioConnection, "music") &&
    chatMeta.gameAudioMusicEnabled !== false &&
    !useMusicDjPlayerMusic;
  const sceneVideosQuery = useQuery({
    queryKey: gameKeys.sceneVideos(activeChatId),
    queryFn: () => api.get<{ videos: GeneratedSceneVideo[] }>(`/game/scene-videos/${activeChatId}`),
    enabled: !!activeChatId,
    staleTime: 30_000,
  });
  const latestSceneVideo = sceneVideosQuery.data?.videos?.[0] ?? null;
  const updateChat = useUpdateChat();
  const branchChat = useBranchChat();
  const [replaySessionNumber, setReplaySessionNumber] = useState<number | null>(null);
  const [replayBackgroundTag, setReplayBackgroundTag] = useState<string | null>(null);
  const [replaySpriteMessages, setReplaySpriteMessages] = useState<Message[]>([]);
  const replayActive = replaySessionNumber != null;
  const handleStartScreenConnectionChange = useCallback(
    (connectionId: string) => {
      updateChat.mutate({ id: activeChatId, connectionId: connectionId || null });
    },
    [activeChatId, updateChat],
  );

  const sceneWrapCharacterNames = useMemo(() => {
    const partyIds = mergeUniqueIds(getActivePartyIds(chatMeta), chatCharacterIds);
    const npcByPartyId = buildPartyNpcLookup(npcs, chatMeta.gameNpcs);
    const names = partyIds
      .map(
        (id) =>
          characters.find((character) => character.id === id)?.name ??
          characterMap.get(id)?.name ??
          npcByPartyId.get(id)?.name ??
          null,
      )
      .filter((name): name is string => typeof name === "string" && name.trim().length > 0)
      .map((name) => name.trim());

    if (personaInfo?.name?.trim()) {
      names.unshift(personaInfo.name.trim());
    } else {
      names.unshift("Player");
    }

    return [...new Set(names)].slice(0, 100);
  }, [characterMap, characters, chatCharacterIds, chatMeta, npcs, personaInfo?.name]);

  /** Build weather string from chatMeta.gameWeather if available. */
  const metaWeather = (chatMeta.gameWeather as { type?: string; temperature?: number } | undefined)?.type ?? null;
  // A place the Game Master holds at night, dusk or day (environment.ts) shows that sky whatever the clock.
  const lightHold = (chatMeta.gameWeather as { light?: GameLightHold } | undefined)?.light;
  const heldHour = lightHold && Object.hasOwn(GAME_LIGHT_HOURS, lightHold) ? GAME_LIGHT_HOURS[lightHold] : null;
  const gameTimeMeta = chatMeta.gameTime as GameTimeMeta | undefined;
  const currentGameDay = useMemo(
    () => normalizeGameDay(gameTimeMeta?.day ?? parseGameDayFromTimeLabel(gameSnapshot?.time) ?? 1),
    [gameSnapshot?.time, gameTimeMeta?.day],
  );
  const metaTime = useMemo(() => {
    const gt = gameTimeMeta;
    if (!gt || gt.hour == null) return null;
    return formatGameTimeForHud({
      day: normalizeGameDay(gt.day),
      hour: normalizeGameHour(gt.hour),
      minute: normalizeGameMinute(gt.minute),
    });
  }, [gameTimeMeta]);

  // A guest can change a pool with an item before the round ends, without a local generation stream.
  const { currentRead, writeSheet } = useHostSheetWrites(hostedRoom);
  useEffect(() => {
    if (!currentRead()) return;
    const existing = useGameStateStore.getState().current;
    // The one made from the clock and weather of the chat (below) has no id, and no sheets, place or items either.
    if (roomRevision === undefined && existing?.chatId === activeChatId && existing.id) return;
    const controller = new AbortController();
    // What the store holds once the effects below have made one from the chat's clock and weather.
    let before = existing;
    queueMicrotask(() => (before = useGameStateStore.getState().current));
    api
      .get<import("@marinara-engine/shared").GameState | null>(`/chats/${activeChatId}/game-state`, {
        signal: controller.signal,
      })
      .then((gs) => {
        if (!gs || controller.signal.aborted || !currentRead()) return;
        const now = useGameStateStore.getState().current;
        if (roomRevision !== undefined || now?.chatId !== activeChatId) {
          useGameStateStore.getState().setGameState(gs);
          return;
        }
        // What a rest, a reply or the player's own change of the time wrote while this was under way is newer than what
        // it read.
        if (now.id) return;
        const was: Partial<typeof now> = before?.chatId === activeChatId ? before : now;
        const changed = Object.entries(now).filter(([field, value]) => value !== was[field as keyof typeof now]);
        useGameStateStore.getState().setGameState({ ...gs, ...Object.fromEntries(changed) });
      })
      .catch(() => {
        // Aborted or offline: keep the state the store already holds.
      });
    return () => controller.abort();
  }, [activeChatId, roomRevision, roomRoundId, currentRead]);

  // Patch game state snapshot with chatMeta weather/time when the snapshot is missing them
  // This handles: (a) server snapshot has no weather/time, (b) chatMeta loaded after the fetch,
  // (c) no server snapshot at all (creates a minimal one from chatMeta).
  useEffect(() => {
    if (!metaWeather && !metaTime) return;
    const current = useGameStateStore.getState().current;

    if (current?.chatId === activeChatId) {
      // Snapshot exists — enrich missing fields
      if ((!current.weather && metaWeather) || (!current.time && metaTime)) {
        useGameStateStore.getState().setGameState({
          ...current,
          ...(!current.weather && metaWeather ? { weather: metaWeather } : {}),
          ...(!current.time && metaTime ? { time: metaTime } : {}),
        });
      }
    } else {
      // No snapshot at all — create minimal from chatMeta so WeatherEffects renders
      useGameStateStore.getState().setGameState({
        id: "",
        chatId: activeChatId,
        messageId: "",
        swipeIndex: 0,
        date: null,
        time: metaTime,
        location: null,
        weather: metaWeather,
        temperature: null,
        presentCharacters: [],
        recentEvents: [],
        playerStats: null,
        personaStats: null,
        createdAt: "",
      });
    }
  }, [activeChatId, metaWeather, metaTime]);

  // Client-side backup: ensure location is added to journal when game state reports one
  const lastJournaledLocationRef = useRef<string | null>(null);
  useEffect(() => {
    const loc = gameSnapshot?.location;
    if (!loc || loc === lastJournaledLocationRef.current) return;
    lastJournaledLocationRef.current = loc;
    // Fire-and-forget: addLocationEntry on the server dedupes, so this is safe to call redundantly
    api
      .post("/game/journal/entry", {
        chatId: activeChatId,
        type: "location",
        data: { location: loc, description: `The party is at ${loc}.` },
      })
      .catch(() => {
        // A missed note only leaves a gap in the journal.
      });
  }, [activeChatId, gameSnapshot?.location]);

  const queryClient = useQueryClient();
  const syncHudWidgetsToChatCache = useCallback(
    (widgets: HudWidget[]) => {
      const detailKey = chatKeys.detail(activeChatId);
      const patchedChat = patchChatMetadata(queryClient.getQueryData<Chat>(detailKey), { gameWidgetState: widgets });
      if (patchedChat) {
        queryClient.setQueryData(detailKey, patchedChat);
      }

      const chatStore = useChatStore.getState();
      if (chatStore.activeChatId === activeChatId) {
        const patchedActiveChat = patchChatMetadata(chatStore.activeChat, { gameWidgetState: widgets });
        if (patchedActiveChat) {
          chatStore.setActiveChat(patchedActiveChat);
        }
      }
    },
    [activeChatId, queryClient],
  );
  const { data: assetManifest, refetch: fetchManifest } = useGameAssetManifest();
  const generatedAudioAssetsRef = useRef<Record<string, GameAssetEntry>>({});
  // Session dedup for context-track generation requests (#5161), keyed `${axis}\0${key}`.
  const contextMusicRequestRef = useRef<Set<string>>(new Set());
  // Render-fresh mirrors for async music callbacks (#5161): a tier-track
  // generation resolves minutes after the closure captured state.
  const combatMusicTierRef = useRef<MusicEnemyTier | null>(null);
  const musicDjSuppressedRef = useRef(false);
  musicDjSuppressedRef.current = useMusicDjPlayerMusic;
  // Unmount latch: audioManager and the asset store are module singletons, so
  // a generation resolving after the surface unmounted must never play into
  // whatever view the user is in now.
  const gameSurfaceMountedRef = useRef(true);
  useEffect(() => {
    gameSurfaceMountedRef.current = true;
    return () => {
      gameSurfaceMountedRef.current = false;
    };
  }, []);
  const experiencePreparesBeforeStart =
    experienceSurfacePackage?.manifest.contributions?.gameSurface?.prepareBeforeStart === true;
  const experienceStartupScope = useMemo(
    () => ({
      chat: sceneRuntimeScopeKey,
      packageId: experienceSurfaceId,
      version: experienceSurfacePackage?.version,
      attempt: experienceClientModule.attempt,
    }),
    [sceneRuntimeScopeKey, experienceSurfaceId, experienceSurfacePackage?.version, experienceClientModule.attempt],
  );
  const experienceStartupScopeRef = useRef(experienceStartupScope);
  experienceStartupScopeRef.current = experienceStartupScope;
  const [experienceStartup, setExperienceStartup] = useState<{
    scope: typeof experienceStartupScope;
    context: string | null;
    invalid: boolean;
  } | null>(null);
  const setStartupReady = useCallback(
    (context: string | null) => {
      if (!gameSurfaceMountedRef.current || experienceStartupScopeRef.current !== experienceStartupScope) return;
      const invalid =
        context !== null && (typeof context !== "string" || context.length > EXPERIENCE_STARTUP_CONTEXT_MAX_LENGTH);
      const nextContext = invalid ? null : context;
      setExperienceStartup((previous) =>
        previous?.scope === experienceStartupScope && previous.context === nextContext && previous.invalid === invalid
          ? previous
          : { scope: experienceStartupScope, context: nextContext, invalid },
      );
    },
    [experienceStartupScope],
  );
  const handleStartupHostError = useCallback(() => setStartupReady(null), [setStartupReady]);
  const startupContext = experienceStartup?.scope === experienceStartupScope ? experienceStartup.context : null;
  const experienceStartupInvalid = experienceStartup?.scope === experienceStartupScope && experienceStartup.invalid;
  const experienceStartupBlocked =
    (gameExperienceId !== null && installedCapabilityPackagesPending) ||
    experienceStarting ||
    (experiencePreparesBeforeStart && startupContext === null);
  const experienceStartupRef = useRef({ blocked: experienceStartupBlocked, context: startupContext });
  experienceStartupRef.current = { blocked: experienceStartupBlocked, context: startupContext };
  const currentBackground = useGameAssetStore((s) => s.currentBackground);
  const gameAssetExcludedFolders = useMemo(
    () => parseGameAssetExcludedFolders(chatMeta.gameAssetSelection),
    [chatMeta.gameAssetSelection],
  );
  // Session-generated entries obey the same per-chat folder exclusions as the
  // manifest — merging them unfiltered re-injected excluded context tracks
  // ahead of the blacklist.
  const scopedAssetMap = useMemo(
    () =>
      worldAssetsForFamily(
        {
          ...(filterGameAssetMap(assetManifest?.assets ?? null, gameAssetExcludedFolders) ?? {}),
          ...(filterGameAssetMap(generatedAudioAssetsRef.current, gameAssetExcludedFolders) ?? {}),
        },
        artFamily,
      )!,
    [assetManifest?.assets, gameAssetExcludedFolders, artFamily],
  );
  const getScopedAssetMap = useCallback(() => {
    const manifest = queryClient.getQueryData<GameAssetManifest>(gameAssetKeys.manifest());
    return worldAssetsForFamily(
      {
        ...(filterGameAssetMap(manifest?.assets ?? null, gameAssetExcludedFolders) ?? {}),
        ...(filterGameAssetMap(generatedAudioAssetsRef.current, gameAssetExcludedFolders) ?? {}),
      },
      artFamilyRef.current,
    )!;
  }, [gameAssetExcludedFolders, queryClient]);
  // Once the served manifest carries a session-generated tag, the manifest is
  // authoritative — dropping our shadow copy lets later renames/deletes in
  // the Game Assets panel take effect instead of a dead tag staying
  // selectable all session.
  useEffect(() => {
    const manifestAssets = assetManifest?.assets;
    if (!manifestAssets) return;
    for (const tag of Object.keys(generatedAudioAssetsRef.current)) {
      if (manifestAssets[tag]) delete generatedAudioAssetsRef.current[tag];
    }
  }, [assetManifest?.assets]);
  const gameAudioConnectionId = gameAudioConnection ? (gameAudioConnection.id as string) : undefined;
  const generateGameAudioAsset = useCallback(
    async (kind: "sfx" | "music", prompt: string): Promise<string | null> => {
      const category = kind === "sfx" ? "sfx" : "music";
      if (prompt.startsWith(`${category}:generated:`)) return prompt;
      try {
        const generated = await withTimeout(
          (signal) =>
            api.post<{ tag: string; path: string }>(
              "/tts/game-audio",
              {
                kind,
                prompt,
                debugMode: useUIStore.getState().debugMode,
                ...(gameAudioConnectionId ? { audioConnectionId: gameAudioConnectionId } : {}),
              },
              { signal },
            ),
          GAME_AUDIO_GENERATION_TIMEOUT_MS,
        );
        generatedAudioAssetsRef.current[generated.tag] = {
          tag: generated.tag,
          category,
          subcategory: "generated",
          name: generated.tag.split(":").at(-1) ?? generated.tag,
          path: generated.path,
          ext: ".mp3",
        };
        return generated.tag;
      } catch (error) {
        console.warn(`[game-audio] Failed to generate ${kind}:`, error);
        return null;
      }
    },
    [gameAudioConnectionId],
  );
  // SFX only (#5161): music is never a per-turn generation prompt —
  // scoring picks from the library (context tracks included), and the library
  // fills lazily via ensureContextMusicTrack.
  const materializeGeneratedGameAudio = useCallback(
    async (input: SceneAnalysis): Promise<SceneAnalysis> => {
      if (!generateGameSoundEffects) return input;
      const result: SceneAnalysis = {
        ...input,
        segmentEffects: input.segmentEffects?.map((effect) => ({
          ...effect,
          sfx: effect.sfx ? [...effect.sfx] : undefined,
        })),
      };
      if (result.segmentEffects?.length) {
        result.segmentEffects = await Promise.all(
          result.segmentEffects.map(async (effect) => {
            const next = { ...effect };
            if (next.sfx?.length) {
              const generated = await Promise.all(next.sfx.map((prompt) => generateGameAudioAsset("sfx", prompt)));
              next.sfx = generated.filter((tag): tag is string => !!tag);
            }
            return next;
          }),
        );
      }
      return result;
    },
    [generateGameAudioAsset, generateGameSoundEffects],
  );

  /** Direct scoring+play for combat (#5161): no scene-analysis pass runs
   *  while the combat overlay is up, so tier music must be applied the moment
   *  the tier becomes known or its track lands — otherwise tier tracks are
   *  generated but never audible. Falls back to the legacy
   *  combat pool while the tier track is still rendering. */
  const playContextCombatMusic = useCallback(
    (tier: MusicEnemyTier) => {
      if (musicDjSuppressedRef.current) return;
      const assetMap = getScopedAssetMap();
      const scored = scoreMusic({
        state: "combat",
        musicIntensity: "intense",
        enemyTier: tier,
        currentMusic: useGameAssetStore.getState().currentMusic,
        recentMusic: recentMusicHistoryRef.current,
        availableMusic: Object.keys(assetMap ?? {}).filter((tag) => tag.startsWith("music:")),
        family: artFamilyRef.current,
      });
      if (scored) {
        audioManager.playMusic(scored, assetMap);
        useGameAssetStore.getState().setCurrentMusic(scored);
      }
    },
    [getScopedAssetMap],
  );

  /** Lazily fill the context-music library (#5161): one composition per area
   *  slug / encounter tier, generated once server-side into the scoreable
   *  library. A library fill first — playback stays with the deterministic
   *  scoring pass for areas (picked up on the next transition, so music never
   *  lurches mid-narration); tier tracks additionally crossfade in on arrival
   *  because combat has no further scoring passes. Failures clear the dedup
   *  key and retry on a later turn. */
  const ensureContextMusicTrack = useCallback(
    (axis: "area" | "tier", key: string, prompt: string) => {
      if (!generateGameMusic || !key || !prompt) return;
      const prefix = `music:${axis}:${key}:`;
      if (Object.keys(getScopedAssetMap()).some((tag) => tag.startsWith(prefix))) return;
      const requestKey = `${axis}\0${key}`;
      if (contextMusicRequestRef.current.has(requestKey)) return;
      contextMusicRequestRef.current.add(requestKey);
      // Scope the continuation like generateCombatStateForMessage does: the
      // request belongs to THIS chat on THIS mounted surface.
      const requestChatId = activeChatIdRef.current;
      void (async () => {
        try {
          const generated = await withTimeout(
            (signal) =>
              api.post<{ tag: string; path: string }>(
                "/tts/game-audio",
                {
                  kind: "music",
                  prompt,
                  debugMode: useUIStore.getState().debugMode,
                  context: { axis, key },
                  ...(gameAudioConnectionId ? { audioConnectionId: gameAudioConnectionId } : {}),
                },
                { signal },
              ),
            CONTEXT_MUSIC_GENERATION_TIMEOUT_MS,
          );
          if (!gameSurfaceMountedRef.current || activeChatIdRef.current !== requestChatId) {
            // The file exists server-side either way; the new scope's own
            // manifest pass will surface it. Just never PLAY into it.
            contextMusicRequestRef.current.delete(requestKey);
            return;
          }
          generatedAudioAssetsRef.current[generated.tag] = {
            tag: generated.tag,
            category: "music",
            subcategory: axis,
            name: generated.tag.split(":").at(-1) ?? generated.tag,
            path: generated.path,
            ext: ".mp3",
          };
          // Combat has no later scoring pass to adopt the track; crossfade in
          // now if the fight this was generated for is still running.
          if (axis === "tier" && combatMusicTierRef.current === key) {
            playContextCombatMusic(key as MusicEnemyTier);
          }
        } catch (error) {
          contextMusicRequestRef.current.delete(requestKey);
          console.warn(`[game-audio] Failed to generate ${axis} music for "${key}":`, error);
        }
      })();
    },
    [generateGameMusic, getScopedAssetMap, gameAudioConnectionId, playContextCombatMusic],
  );
  const audioMuted = useGameAssetStore((s) => s.audioMuted);

  useEffect(() => {
    if (!useMusicDjPlayerMusic) return;
    audioManager.stopMusic();
    useGameAssetStore.getState().setCurrentMusic(null);
  }, [useMusicDjPlayerMusic]);

  const [sessionPanelTab, setSessionPanelTab] = useState<"history" | "journal" | "dm">("history");
  // The Gallery drawer in an open Chat Settings window counts as an open game panel.
  const chatSettingsOpen = useFloatingWindowStore((state) => state.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const galleryDrawerExpanded = useUIStore((state) => state.chatSettingsExpandedSections["game-gallery"] === true);
  const galleryDrawerOpen = chatSettingsOpen && galleryDrawerExpanded;
  const [combatLogsOpen, setCombatLogsOpen] = useState(false);
  const closeCombatLogs = useCallback(() => setCombatLogsOpen(false), []);
  const combatLogsBackdropDismiss = useBackdropDismiss(closeCombatLogs);
  const [spotifyRetryPending, setSpotifyRetryPending] = useState(false);
  const [youtubeRetryPending, setYoutubeRetryPending] = useState(false);
  const combatLogScrolledRef = useRef(false);
  const [confirmEndSessionOpen, setConfirmEndSessionOpen] = useState(false);
  const [nextSessionRequest, setNextSessionRequest] = useState("");
  const [jsonRepairRequest, setJsonRepairRequest] = useState<JsonRepairRequest | null>(null);
  // Runs the same request again; the repair window offers it before the hand-fix editor (p8-04).
  const [jsonRepairRetry, setJsonRepairRetry] = useState<{ run: () => void } | null>(null);
  const [prepareSessionWidgetsOpen, setPrepareSessionWidgetsOpen] = useState(false);
  const [prepareInitialWidgetsOpen, setPrepareInitialWidgetsOpen] = useState(false);
  const [savingSessionSummary, setSavingSessionSummary] = useState<number | null>(null);
  const [savingCurrentSessionSecrets, setSavingCurrentSessionSecrets] = useState(false);
  useEffect(() => {
    const handleHelpOpen = (event: Event) => {
      // Help opens from Chat Settings, which stays open under the overlay on a computer.
      if (readChatHelpEventMode(event) === "game") setChatHelpOpen(true);
    };
    const handleHelpClose = (event: Event) => {
      if (readChatHelpEventMode(event) === "game") setChatHelpOpen(false);
    };
    window.addEventListener(CHAT_HELP_OPEN_REQUEST_EVENT, handleHelpOpen);
    window.addEventListener(CHAT_HELP_CLOSE_EVENT, handleHelpClose);
    return () => {
      window.removeEventListener(CHAT_HELP_OPEN_REQUEST_EVENT, handleHelpOpen);
      window.removeEventListener(CHAT_HELP_CLOSE_EVENT, handleHelpClose);
    };
  }, []);
  const handleSwitchConnectedChat = useCallback(() => {
    onCloseSettings();
    onSwitchChat?.();
  }, [onCloseSettings, onSwitchChat]);
  const [activeChoices, setActiveChoices] = useState<string[] | null>(null);
  const [experienceChoiceSlotEl, setExperienceChoiceSlotEl] = useState<HTMLDivElement | null>(null);
  const [activeQte, setActiveQte] = useState<{
    actions: string[];
    timer: number;
    deadline: number;
    answer?: { message: string; label: string };
  } | null>(null);
  const [queuedQte, setQueuedQte] = useState<{ qte: { actions: string[]; timer: number }; messageId: string } | null>(
    null,
  );
  const [combatParty, setCombatParty] = useState<Combatant[] | null>(null);
  const [combatEnemies, setCombatEnemies] = useState<Combatant[] | null>(null);
  const [pendingEncounter, setPendingEncounter] = useState<CombatEncounterTag | null>(null);
  const [queuedEncounter, setQueuedEncounter] = useState<{ encounter: CombatEncounterTag; messageId: string } | null>(
    null,
  );
  /** `asked`: the player (or an Experience) asked for this fight, so it opens the moment it is ready
   *  instead of waiting for the narration to be stepped through. */
  const [queuedCombatGeneration, setQueuedCombatGeneration] = useState<{
    messageId: string;
    notify: boolean;
    asked?: boolean;
  } | null>(null);
  const [preparedCombatState, setPreparedCombatState] = useState<PreparedCombatState | null>(null);
  const preparedCombatStateRef = useRef(preparedCombatState);
  preparedCombatStateRef.current = preparedCombatState;
  const queuedCombatGenerationRef = useRef(queuedCombatGeneration);
  queuedCombatGenerationRef.current = queuedCombatGeneration;
  const [combatGenerationPending, setCombatGenerationPending] = useState(false);
  const [combatGenerationError, setCombatGenerationError] = useState<string | null>(null);
  /** The last failed setup stopped part way: the model ran out of room to answer. */
  const [combatGenerationCutOff, setCombatGenerationCutOff] = useState(false);
  /** Synchronous in-flight flag beside the async combatGenerationPending state: same-frame double
   *  requests all read the stale state, the ref does not. Declared early so the turn-retry handler,
   *  which must abandon an in-flight generation, can reach it. #5094. */
  const combatGenerationInFlightRef = useRef(false);
  // The message whose fight a registered combat style took over (#8109), so it is started once.
  const combatStyleStartedMessageIdRef = useRef<string | null>(null);
  /** The directed fight (chat and starting message) this screen last ended, so a fight already over
   *  is never ended twice, and the one directed fight just looked up and found not over yet, so the
   *  setup after the look goes ahead. */
  const endedDirectedFightRef = useRef<string | null>(null);
  const directedFightLookedUpRef = useRef<string | null>(null);
  const handleCombatEndRef = useRef<
    (outcome: "victory" | "defeat" | "flee", summary: CombatSummary, fight?: DirectedFightOrigin) => void
  >(() => {});
  /** Monotonic id for the CURRENT combat request; a stale completion whose id no longer matches bails.
   *  Bumped on every new request, on chat switch, and when a turn retry abandons a generation. #5094. */
  const combatGenerationRequestIdRef = useRef(0);
  const [combatItemEffects, setCombatItemEffects] = useState<CombatItemEffect[]>([]);
  const [combatMechanics, setCombatMechanics] = useState<CombatMechanic[]>([]);
  const [combatDialogueCues, setCombatDialogueCues] = useState<CombatDialogueCue[]>([]);
  const [combatPinnedStyle, setCombatPinnedStyle] = useState<GameCombatStyle | null>(null);
  // A narrated fight may start and end in one reply, so there the reply's last [state:] counts.
  const fightsNarratedRef = useRef(false);
  const parseTurnTags = useCallback(
    (content: string) => parseGmTags(content, { lastState: fightsNarratedRef.current }),
    [],
  );
  // Scene fields captured from the /encounter/init blueprint. Threaded into the
  // tactical combat UI (environment palette + formation) and used to auto-generate
  // a battlefield background. Set alongside combatParty; cleared with it.
  const [combatSceneMeta, setCombatSceneMeta] = useState<{
    environment: string;
    environmentType: string | null;
    formation: string | null;
    battlefield: TacticalBattlefieldBrief | null;
    battlefieldError: string | null;
    styleNotes: CombatStyleNotes | null;
  } | null>(null);
  // Encounter tier for context-bound combat music (#5161): set from the
  // /encounter/init blueprint (falling back from isBossFight), cleared with
  // the rest of the combat state. Drives music:tier:<tier> selection.
  const [combatMusicTier, setCombatMusicTier] = useState<MusicEnemyTier | null>(null);
  combatMusicTierRef.current = combatMusicTier;
  // A package source follows the game's own scene. The Engine still owns scene analysis; the package only hears the
  // state and the fight's tier, so it can move its music without the Music DJ speaking every turn.
  useEffect(() => {
    if (!usePackageGameMusic) return;
    getActivePackageMusicSource(musicPlayerSource)?.setScene?.({
      state: gameState ?? null,
      tier: gameState === "combat" ? (combatMusicTier ?? null) : null,
    });
  }, [usePackageGameMusic, musicPlayerSource, packageMusicRevision, gameState, combatMusicTier]);
  // Guards the fire-once-per-battle auto background generation for tactical combat,
  // keyed by combatStartMessageId so a subsequent battle fires again.
  const tacticalAutoBackgroundFiredRef = useRef<string | null>(null);
  const [queuedCombatStatuses, setQueuedCombatStatuses] = useState<{
    statuses: CombatStatusTag[];
    messageId: string;
  } | null>(null);
  const [pendingSkillChecks, setPendingSkillChecks] = useState<import("@marinara-engine/shared").SkillCheckResult[]>(
    [],
  );
  const [pendingReaction, setPendingReaction] = useState<{
    reaction: string;
    description: string;
    damageMultiplier: number;
    attackerName: string;
    defenderName: string;
    element?: string;
  } | null>(null);
  const [activeSpeaker, setActiveSpeaker] = useState<{ name: string; avatarUrl: string; expression?: string } | null>(
    null,
  );
  const [combatSpriteSuggestion, setCombatSpriteSuggestion] = useState<{ name: string; pose: string } | null>(null);
  const [combatStartMessageId, setCombatStartMessageId] = useState<string | null>(null);
  const [activeDirections, setActiveDirections] = useState<DirectionCommand[]>([]);
  const [partyDialogue, setPartyDialogue] = useState<PartyDialogueLine[]>([]);
  // Populated only from legacy `[party-chat]` history messages so existing saves
  // still render party overlay boxes. Never set by a new-turn pipeline — the GM
  // now voices party members inline via the `[Name] [main] ...` format.
  const [partyChatMessageId, setPartyChatMessageId] = useState<string | null>(null);
  // The active assistant turn key whose typewriter is currently complete, or null if
  // either no message is finished typing or it's the *previous* turn's completion.
  // We track message ID and swipe rather than a boolean so a stale completion from the
  // previous turn cannot unlock interactions on the new turn — the derived
  // `narrationDone` flag below recomputes each render against the latest assistant
  // message, so encounter gates, choice rendering, map movement, inventory, etc. all
  // get the same scope-correct view of completion.
  const [narrationDoneTurnKey, setNarrationDoneTurnKey] = useState<string | null>(null);
  const handleNarrationComplete = useCallback((complete: boolean, turnKey: string | null) => {
    setNarrationDoneTurnKey(complete ? turnKey : null);
  }, []);
  const [directionsPlaying, setDirectionsPlaying] = useState(false);
  const [pendingSegmentEffects, setPendingSegmentEffects] = useState<SceneSegmentEffect[]>([]);
  const [pendingInventorySegmentUpdates, setPendingInventorySegmentUpdates] = useState<
    Array<{ segment: number; update: InventoryTag }>
  >([]);
  const [inventoryOpenState, setInventoryOpenState] = useState(false);
  // In the new layout the inventory and its item editor live in the game pane's Inventory tab (owner rule:
  // no pop-up editors; game panel 6, M5): opening it shows the pane on that tab, over the scene where there
  // is no room beside it. Closing it after Use or Inspect folds a pane that floats over the scene, so the
  // turn that follows can be read.
  const setInventoryOpen = useCallback(
    (next: boolean) => {
      if (!overhaulActive) {
        setInventoryOpenState(next);
        return;
      }
      const pane = useOverhaulStore.getState();
      if (next) {
        pane.setGamePaneTab("inventory");
        if (!pane.gamePaneOpen || pane.gamePaneMadeRoom) pane.setGamePaneForced(true);
        pane.setGamePaneOpen(true);
      } else if (pane.gamePaneForced) pane.setGamePaneForced(false);
    },
    [overhaulActive],
  );
  const inventoryOpen = inventoryOpenState && !overhaulActive;
  // The game tools (GameNarration) open the game pane on its Map, Party or Journal tab, as the header's gamepad
  // button and the pane's tabs would.
  const gamePaneShowsMap = useOverhaulStore(
    (state) => state.gamePaneTab === "map" && state.gamePaneOpen && (!state.gamePaneMadeRoom || state.gamePaneForced),
  );
  const openGamePaneTab = useCallback((tab: "map" | "party" | "journal") => {
    const pane = useOverhaulStore.getState();
    pane.setGamePaneTab(tab);
    // Like the inventory: shown over the scene where there is no room beside it (a phone), also when it was
    // folded away to give the scene room.
    if (!pane.gamePaneOpen || pane.gamePaneMadeRoom) pane.setGamePaneForced(true);
    pane.setGamePaneOpen(true);
  }, []);
  const [inventoryItems, setInventoryItems] = useState<GameInventoryStack[]>(() =>
    normalizeGameInventoryStacks(chatMeta.gameInventory),
  );
  const inventoryItemsRef = useRef(inventoryItems);
  /** The screen's inventory saves: how many were sent, the newest whose answer is on screen, and
   *  whether the chat changed while one was on its way (and so was not read then). */
  const inventoryCommitSeq = useRef({ sent: 0, applied: 0, sheetApplied: 0, skippedResync: false });
  // What a fight offers: one line per item, however the player split its stacks.
  // What a fight lists: one line per item, each under a name no other line has, with each item's
  // effect found under that line's name.
  const gameRuleset = useGameRuleset(chatMeta);
  // In a game with ruleset items, one of the ruleset's items is offered only when the fight's effects
  // (worked out by the server from its `use`, #6905) say what it does, one that holds charges counted in
  // uses while any is left (#6909), and the rest only while the ruleset leaves Game Mode's own items on,
  // as the server offers them.
  const rulesetItems = gameRuleset.status === "ok" ? gameRuleset.definition.items : undefined;
  const fightInventoryLines = useMemo(
    () =>
      gameFightOffers(
        inventoryItems,
        combatItemEffects,
        rulesetItems ? { native: rulesetItems.native !== false } : undefined,
      ),
    [inventoryItems, rulesetItems, combatItemEffects],
  );
  const fightItemEffects = useMemo(
    () => gameInventoryFightEffects(fightInventoryLines, combatItemEffects),
    [fightInventoryLines, combatItemEffects],
  );
  // A party health widget follows the sheets (the Game Master may write no widget tag in a turn).
  // Whenever a sheet's health or the widgets change, a row that belongs to a member is brought to
  // what the sheet says.
  const healthDefinition = gameRuleset.status === "ok" ? gameRuleset.definition : null;
  const healthCards = chatMeta.gameCharacterCards;
  const healthLive = gameSnapshot?.rulesetLive;
  const healthPlayer = personaInfo?.name;
  useEffect(() => {
    // A game whose sheets have taken nothing yet has no live state: their health is the sheet's own.
    if (!healthDefinition?.battle || replaySessionNumber !== null || hudWidgets.length === 0) return;
    const builds = rulesetSheetBuildsByName(healthDefinition, healthCards, healthPlayer);
    if (builds.size === 0) return;
    const rows = (Array.isArray(healthCards) ? (healthCards as Array<{ name?: unknown }>) : []).flatMap((card) => {
      const name = typeof card?.name === "string" ? card.name.trim() : "";
      const key = name ? normalizeCharacterLookupName(name) : "";
      const build = key ? builds.get(key) : undefined;
      const health = build ? rulesetSheetHealth(healthDefinition, build, healthLive?.[key]) : undefined;
      return health ? [{ name, ...health }] : [];
    });
    // The ruleset's own name for what a fight damages ("Grit") names a row as well as "HP" does.
    const updates = partyHealthWidgetUpdates(hudWidgets, rows, rulesetHealthWords(healthDefinition));
    if (updates.length === 0) return;
    let next = hudWidgets;
    for (const update of updates) next = applyWidgetUpdate(update);
    syncHudWidgetsToChatCache(next);
  }, [
    healthDefinition,
    healthCards,
    healthLive,
    healthPlayer,
    hudWidgets,
    replaySessionNumber,
    applyWidgetUpdate,
    syncHudWidgetsToChatCache,
  ]);
  /** What the inventory just did, shown for a moment: gains in green, everything else in red. */
  const [inventoryNotifications, setInventoryNotifications] = useState<Array<{ text: string; gain: boolean }>>([]);
  const [removingPartyMemberId, setRemovingPartyMemberId] = useState<string | null>(null);
  const [pendingMapMove, setPendingMapMove] = useState<{
    position: { x: number; y: number } | string;
    label: string;
  } | null>(null);
  const [viewedMapId, setViewedMapId] = useState<string | null>(null);
  const [startGameRequested, setStartGameRequested] = useState(false);
  const [startSessionRequested, setStartSessionRequested] = useState(false);
  const [dismissedSetupWizardChatId, setDismissedSetupWizardChatId] = useState<string | null>(null);
  const [activeReadable, setActiveReadable] = useState<JournalReadable | null>(null);
  const readableQueueRef = useRef<JournalReadable[]>([]);
  const recentMusicHistoryRef = useRef<string[]>(normalizeRecentMusicHistory(chatMeta.gameRecentMusic));
  const recentSpotifyTrackHistoryRef = useRef<string[]>(
    normalizeRecentSpotifyTrackHistory(chatMeta.gameRecentSpotifyTracks),
  );
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startGameGuardRef = useRef(false);
  /** The game whose setup page Start was pressed in this tab: it starts by itself once its world is built. */
  const startAfterSetupChatIdRef = useRef<string | null>(null);
  const startSessionGuardRef = useRef(false);
  const processedPartyChangeCommandsRef = useRef<Set<string>>(new Set());
  // One party card choice at a time: opening a second app dialog would close the first unanswered.
  const partyCardChoiceQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const appliedCombatStatusMessageIdsRef = useRef<Set<string>>(new Set());
  const appliedCombatElementMessageIdsRef = useRef<Set<string>>(new Set());
  const interruptedInteractiveCommandKeysRef = useRef<Set<string>>(new Set());
  const recruitPartyMember = useRecruitPartyMember();
  const regenerateCharacterSheet = useRegenerateCharacterSheet();
  const removePartyMember = useRemovePartyMember();
  const availableMaps = useMemo(() => (maps.length > 0 ? maps : currentMap ? [currentMap] : []), [currentMap, maps]);
  const viewedMap = useMemo(() => {
    const findById = (mapId: string | null | undefined) =>
      mapId ? (availableMaps.find((map, index) => getMapId(map, index) === mapId) ?? null) : null;
    return findById(viewedMapId) ?? findById(activeMapId) ?? currentMap ?? availableMaps[0] ?? null;
  }, [activeMapId, availableMaps, currentMap, viewedMapId]);
  const effectiveViewedMapId = useMemo(() => {
    if (!viewedMap) return null;
    const index = availableMaps.findIndex((map) => map === viewedMap || getMapId(map) === getMapId(viewedMap));
    return getMapId(viewedMap, index >= 0 ? index : 0);
  }, [availableMaps, viewedMap]);
  const viewedMapIsActive = !effectiveViewedMapId || !activeMapId || effectiveViewedMapId === activeMapId;
  const handleViewedMapChange = useCallback(
    (mapId: string) => setViewedMapId(mapId === activeMapId ? null : mapId),
    [activeMapId],
  );

  useEffect(() => {
    interruptedInteractiveCommandKeysRef.current.clear();
    processedPartyChangeCommandsRef.current.clear();
    appliedCombatStatusMessageIdsRef.current.clear();
    appliedCombatElementMessageIdsRef.current.clear();
    setQueuedCombatStatuses(null);
    setQueuedCombatGeneration(null);
    setCombatGenerationPending(false);
    setPendingAssetGeneration(null);
    setAssetGenerationBlocksScene(false);
    setAssetGenerationFailed(false);
    // A wizard closed on a game whose setup never finished stays closed after a reload.
    setDismissedSetupWizardChatId(activeChatId && readSetupDismissed(activeChatId) ? activeChatId : null);
    {
      const resolve = imagePromptReviewResolveRef.current;
      imagePromptReviewResolveRef.current = null;
      setImagePromptReviewSubmitting(false);
      setImagePromptReviewItems([]);
      resolve?.(null);
    }
    setCombatItemEffects([]);
    setCombatMechanics([]);
    setCombatDialogueCues([]);
  }, [activeChatId]);

  const handlePartyChangeCommands = useCallback(
    (messageId: string, changes: PartyChangeTag[]) => {
      if (!activeChatId || changes.length === 0) return;
      for (const partyChange of changes) {
        const characterName = partyChange.characterName.trim();
        if (!characterName) continue;
        const commandKey = `${messageId}:${partyChange.change}:${normalizeTextForMatch(characterName)}`;
        if (processedPartyChangeCommandsRef.current.has(commandKey)) continue;
        processedPartyChangeCommandsRef.current.add(commandKey);
        const variables = {
          chatId: activeChatId,
          characterName,
          ...(partyChange.copyOf ? { copyOf: partyChange.copyOf } : {}),
          ...(partyChange.condition ? { condition: partyChange.condition } : {}),
          ...(partyChange.level || partyChange.growths || partyChange.stats
            ? {
                mrpg: {
                  ...(partyChange.level ? { level: partyChange.level } : {}),
                  ...(partyChange.growths ? { growths: partyChange.growths } : {}),
                  ...(partyChange.stats ? { stats: partyChange.stats } : {}),
                },
              }
            : {}),
        };
        const forgetCommand = () => processedPartyChangeCommandsRef.current.delete(commandKey);
        if (partyChange.change !== "add") {
          // The player says whether one leaves for good: the Game Master may take the player's
          // fallen heroes out of the party as it tells them dead.
          void showConfirmDialog({
            title: localizeUi("game.partyLeave.title", { name: characterName }),
            message: localizeUi("game.partyLeave.message", { name: characterName }),
            confirmLabel: localizeUi("game.partyLeave.remove"),
            cancelLabel: localizeUi("game.partyLeave.keep"),
            tone: "destructive",
          }).then((confirmed) => {
            if (confirmed) removePartyMember.mutate(variables, { onError: forgetCommand });
          });
          continue;
        }
        // mutateAsync: the callbacks passed to mutate() only fire for the last of several calls.
        recruitPartyMember
          .mutateAsync(variables)
          .then(({ characterName: displayName, cardChoices }) => {
            if (!cardChoices?.length) return;
            // Several characters share this name (#7324). The player picks a card or keeps the game's
            // own character, which is also what closing the window does, so the party is never stuck.
            // Only the windows wait for each other. The next one opens as soon as this one is answered,
            // not after this pick's party card is written, while the player is still looking at this chat.
            const choice = partyCardChoiceQueueRef.current.then(() =>
              showChoiceDialog({
                title: localizeUi("game.partyCardChoice.title", { name: displayName }),
                message: localizeUi("game.partyCardChoice.message", { name: displayName }),
                cancelLabel: localizeUi("game.partyCardChoice.keepGameCharacter", { name: displayName }),
                choices: cardChoices.map((card) => ({
                  key: card.id,
                  label: card.name,
                  description: card.title ?? card.summary,
                  avatar: { url: card.avatarPath, crop: normalizeAvatarCrop(card.avatarCrop) },
                })),
                chatStyle: true,
              }),
            );
            partyCardChoiceQueueRef.current = choice.catch(() => {
              // The queue only waits for the choice; the chain returned below gets the rejection.
            });
            return choice.then((characterId) => recruitPartyMember.mutateAsync({ ...variables, characterId }));
          })
          .catch(forgetCommand);
      }
    },
    [activeChatId, localizeUi, recruitPartyMember, removePartyMember],
  );

  const upsertReadableJournalEntry = useCallback(
    (readable: JournalReadable) => {
      if (!activeChatId) return;

      api
        .post("/game/journal/entry", {
          chatId: activeChatId,
          type: "note",
          data: {
            title: readable.type === "book" ? "Book" : "Note",
            content: readable.content,
            readableType: readable.type,
            sourceMessageId: readable.sourceMessageId,
            sourceSegmentIndex: readable.sourceSegmentIndex,
          },
        })
        .catch(() => {
          // The journal copy is a convenience; the note still shows in the story.
        });
    },
    [activeChatId],
  );

  // Handle readable segments from GameNarration: queue them and show one at a time
  const handleReadable = useCallback(
    (readable: JournalReadable) => {
      upsertReadableJournalEntry(readable);

      if (activeReadable) {
        // Another readable is already open — queue this one
        readableQueueRef.current.push(readable);
      } else {
        setActiveReadable(readable);
      }
    },
    [activeReadable, upsertReadableJournalEntry],
  );

  // Derive segment edit overlays from chatMeta, with local state for optimistic updates
  const [segmentEdits, setSegmentEdits] = useState(() => buildSegmentEditMap(chatMeta));
  const [segmentDeletes, setSegmentDeletes] = useState(() => buildSegmentDeleteSet(chatMeta));
  // Re-sync from chatMeta when it changes (e.g. page refresh loads new metadata)
  // Most metadata writes leave the overlays as they were. Keeping the same Map and Set then spares
  // the narration from parsing every message again on an unrelated settings toggle.
  useEffect(() => {
    const nextEdits = buildSegmentEditMap(chatMeta);
    const nextDeletes = buildSegmentDeleteSet(chatMeta);
    setSegmentEdits((current) => (sameSegmentEditMap(current, nextEdits) ? current : nextEdits));
    setSegmentDeletes((current) => (sameStringSet(current, nextDeletes) ? current : nextDeletes));
  }, [chatMeta]);

  const appliedSegmentsRef = useRef<Set<number>>(new Set());
  const appliedInventorySegmentsRef = useRef<Set<number>>(new Set());
  const introPlayedRef = useRef(false);
  const [introCinematicActive, setIntroCinematicActive] = useState(false);
  const [introTypewriterDone, setIntroTypewriterDone] = useState(false);
  const [sceneAnalysisFailed, setSceneAnalysisFailed] = useState(false);
  const [sceneStuckVisible, setSceneStuckVisible] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  /** The chat whose last typed turn failed before the server saved it, so the input holds it again. */
  const [unsentTurnChatId, setUnsentTurnChatId] = useState<string | null>(null);
  const [gameInputSendToken, setGameInputSendToken] = useState(0);
  const [pendingAssetGeneration, setPendingAssetGeneration] = useState<GameAssetGenerationPayload | null>(null);
  const [assetGenerationBlocksScene, setAssetGenerationBlocksScene] = useState(false);
  const [assetGenerationFailed, setAssetGenerationFailed] = useState(false);
  // Why the last asset generation failed, for the Retry banner (#10587). Set wherever the failure is.
  const [assetGenerationFailure, setAssetGenerationFailure] = useState<DescribedError | null>(null);
  const [manualBackgroundGenerating, setManualBackgroundGenerating] = useState(false);
  const [sceneVideoGenerating, setSceneVideoGenerating] = useState(false);
  const [sceneVideoFailed, setSceneVideoFailed] = useState(false);
  const [activeStoryboardSegmentIndex, setActiveStoryboardSegmentIndex] = useState<number | null>(null);
  const [storyboardViewerSize, setStoryboardViewerSize] = useState<StoryboardViewerSize>("medium");
  const [storyboardViewerWidth, setStoryboardViewerWidth] = useState(() => getStoryboardViewerPresetWidth("medium"));
  const [storyboardViewerPosition, setStoryboardViewerPosition] = useState(() =>
    getInitialStoryboardViewerPosition(getStoryboardViewerPresetWidth("medium")),
  );
  const [storyboardViewerMuted, setStoryboardViewerMuted] = useState(true);
  const [storyboardViewerPlayingVideoId, setStoryboardViewerPlayingVideoId] = useState<string | null>(null);
  const [storyboardViewerDismissedKey, setStoryboardViewerDismissedKey] = useState<string | null>(null);
  const [failedNpcAvatarNames, setFailedNpcAvatarNames] = useState<Set<string>>(() => new Set());
  const [imagePromptReviewItems, setImagePromptReviewItems] = useState<GameImagePromptReviewItem[]>([]);
  const [imagePromptReviewSubmitting, setImagePromptReviewSubmitting] = useState(false);
  const [manualStoryboardReviewActive, setManualStoryboardReviewActive] = useState(false);
  const [imagePromptReviewMediaType, setImagePromptReviewMediaType] = useState<"image" | "video">("image");
  const imagePromptReviewResolveRef = useRef<((overrides: GameImagePromptOverride[] | null) => void) | null>(null);
  const [persistedGameAudioSettings] = useState(readPersistedGameAudioSettings);
  const [masterVolume, setMasterVolume] = useState(persistedGameAudioSettings.masterVolume);
  const [musicVolume, setMusicVolume] = useState(persistedGameAudioSettings.musicVolume);
  const [sfxVolume, setSfxVolume] = useState(persistedGameAudioSettings.sfxVolume);
  const [ttsVolume, setTtsVolume] = useState(persistedGameAudioSettings.ttsVolume);
  const [ambientVolume, setAmbientVolume] = useState(persistedGameAudioSettings.ambientVolume);
  const [audioSettingsHydrated, setAudioSettingsHydrated] = useState(false);
  const [chatHelpOpen, setChatHelpOpen] = useState(false);
  useEffect(() => {
    setChatHelpOpen(false);
  }, [activeChatId]);
  const [compactHudWidgets, setCompactHudWidgets] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );
  const hudSurfaceRef = useRef<HTMLDivElement>(null);
  // The surface is also tracked in state so the widget-layout effect below can
  // depend on it. GameSurface renders a messages-loading branch that mounts no
  // surface at all, and the widget state hydrates from chat metadata while that
  // branch is up — measuring then finds no element, attaches no ResizeObserver,
  // and nothing re-measures once the real surface arrives.
  const [hudSurfaceEl, setHudSurfaceEl] = useState<HTMLDivElement | null>(null);
  const attachHudSurface = useCallback((node: HTMLDivElement | null) => {
    hudSurfaceRef.current = node;
    setHudSurfaceEl(node);
  }, []);
  const compactHudWidgetsRef = useRef(compactHudWidgets);
  const compactHudReleaseWidthRef = useRef<number | null>(null);
  const lastProcessedMsgRef = useRef<string | null>(null);
  const weatherMsgRef = useRef<string | null>(null);
  const sceneAnalysisTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoAssetGenerationKeyRef = useRef<string | null>(null);
  const autoStoryboardGenerationKeyRef = useRef<string | null>(null);
  const storyboardViewerVideoRef = useRef<HTMLVideoElement | null>(null);
  const storyboardViewerDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const storyboardViewerResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const closeGameFloatingPanels = useCallback(() => {
    setCombatLogsOpen(false);
    setInventoryOpen(false);
  }, [setInventoryOpen]);

  useEffect(() => {
    window.addEventListener(CHAT_FLOATING_UI_DISMISS_EVENT, closeGameFloatingPanels);
    return () => window.removeEventListener(CHAT_FLOATING_UI_DISMISS_EVENT, closeGameFloatingPanels);
  }, [closeGameFloatingPanels]);

  const introPresentationStorageKey = `game-intro-presented:${activeChatId}`;
  const assistantTurnCount = useMemo(
    () => messages.filter((m) => (m.role === "assistant" || m.role === "narrator") && isVisibleGameMessage(m)).length,
    [messages],
  );
  const latestAssistantTurnForIntro = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i]!;
      if ((message.role === "assistant" || message.role === "narrator") && isVisibleGameMessage(message))
        return message;
    }
    return null;
  }, [messages]);
  const [introPresented, setIntroPresented] = useState(() => readIntroPresentedFlag(introPresentationStorageKey));
  const [generatingNpcPortraitNames, setGeneratingNpcPortraitNames] = useState<Set<string>>(() => new Set());

  // Visible Session or Assets content pauses narration; collapsed docked sections leave it playing.
  const sessionSectionExpanded = useUIStore(
    (state) => state.chatSettingsExpandedSections[CHAT_CONTROL_WINDOW_IDS.session] !== false,
  );
  const assetsSectionExpanded = useUIStore(
    (state) => state.chatSettingsExpandedSections[CHAT_CONTROL_WINDOW_IDS.assets] !== false,
  );
  const sessionWindowRestored = useFloatingWindowStore((state) =>
    selectWindowRestored(state, CHAT_CONTROL_WINDOW_IDS.session, sessionSectionExpanded),
  );
  const assetsWindowRestored = useFloatingWindowStore((state) =>
    selectWindowRestored(state, CHAT_CONTROL_WINDOW_IDS.assets, assetsSectionExpanded),
  );
  // The full DM screen covers the game, so the story waits behind it (declared here for the pause flags).
  const [dmScreenOpen, setDmScreenOpen] = useState(false);
  const narrationAutoPlayBlocked =
    dmScreenOpen ||
    !!activeReadable ||
    (!!activeQte && !roomTurnBlocked) ||
    sessionWindowRestored ||
    assetsWindowRestored ||
    galleryDrawerOpen ||
    combatLogsOpen ||
    inventoryOpen ||
    chatHelpOpen ||
    confirmEndSessionOpen;
  const narrationVoicePlaybackBlocked =
    dmScreenOpen ||
    !!activeReadable ||
    sessionWindowRestored ||
    assetsWindowRestored ||
    galleryDrawerOpen ||
    combatLogsOpen ||
    inventoryOpen ||
    chatHelpOpen ||
    confirmEndSessionOpen;
  const effectiveGameVoiceVolume = audioMuted || masterVolume === 0 ? 0 : getEffectiveVolume(masterVolume, ttsVolume);

  useEffect(() => {
    let hasAdvancedNarrationProgress = false;
    if (latestAssistantTurnForIntro) {
      const saved = readStoredNarrationProgress(activeChatId);
      const savedAdvanced =
        !!saved && narrationProgressMatchesTurn(saved.messageId, latestAssistantTurnForIntro) && saved.index > 0;
      const serverIdx = chatMeta.gameNarrationIndex;
      const serverMessageId =
        typeof chatMeta.gameNarrationMessageId === "string" ? chatMeta.gameNarrationMessageId : null;
      const serverAdvanced =
        narrationProgressMatchesTurn(serverMessageId, latestAssistantTurnForIntro) &&
        typeof serverIdx === "number" &&
        Number.isFinite(serverIdx) &&
        serverIdx > 0;
      hasAdvancedNarrationProgress = savedAdvanced || serverAdvanced;
    }
    setIntroPresented(
      !!roomRoundId ||
        chatMeta.gameIntroPresented === true ||
        readIntroPresentedFlag(introPresentationStorageKey) ||
        hasAdvancedNarrationProgress ||
        assistantTurnCount > 1,
    );
  }, [
    activeChatId,
    assistantTurnCount,
    roomRoundId,
    chatMeta.gameIntroPresented,
    chatMeta.gameNarrationIndex,
    chatMeta.gameNarrationMessageId,
    introPresentationStorageKey,
    latestAssistantTurnForIntro,
  ]);

  useEffect(() => {
    useGameAssetStore
      .getState()
      .setAudioMuted(persistedGameAudioSettings.audioMuted || persistedGameAudioSettings.masterVolume === 0);
    setAudioSettingsHydrated(true);
  }, [persistedGameAudioSettings]);

  // Clear stale runtime state when switching chats or replacing the game in the same chat.
  const prevSceneRuntimeScopeRef = useRef(sceneRuntimeScopeKey);
  useEffect(() => {
    inventoryItemsRef.current = inventoryItems;
  }, [inventoryItems]);

  // The stacks as the chat has them. A reply whose inventory tags the server applied, or a change
  // made elsewhere, reaches the screen with the chat; the screen's own changes are already there.
  const savedInventory = chatMeta.gameInventory;
  useEffect(() => {
    // A save of the screen's own still on its way answers with the stacks it made; a chat read in the
    // meantime would show them as they were before it.
    if (inventoryCommitSeq.current.sent > inventoryCommitSeq.current.applied) {
      inventoryCommitSeq.current.skippedResync = true;
      return;
    }
    const saved = normalizeGameInventoryStacks(savedInventory);
    if (JSON.stringify(saved) === JSON.stringify(inventoryItemsRef.current)) return;
    inventoryItemsRef.current = saved;
    setInventoryItems(saved);
  }, [savedInventory]);

  useEffect(() => {
    if (prevSceneRuntimeScopeRef.current === sceneRuntimeScopeKey) return; // skip initial mount
    prevSceneRuntimeScopeRef.current = sceneRuntimeScopeKey;
    setReplaySessionNumber(null);
    setReplayBackgroundTag(null);
    setReplaySpriteMessages([]);
    recentMusicHistoryRef.current = normalizeRecentMusicHistory(chatMeta.gameRecentMusic);
    recentSpotifyTrackHistoryRef.current = normalizeRecentSpotifyTrackHistory(chatMeta.gameRecentSpotifyTracks);
    setPartyDialogue([]);
    setPartyChatMessageId(null);
    // Choices belong to the turn that offered them, and nothing else clears them on a scope change, so
    // they survived into the next game — answerable there, against a GM that never asked.
    setActiveChoices(null);
    setActiveQte(null);
    setQueuedQte(null);
    setQueuedEncounter(null);
    setQueuedCombatGeneration(null);
    // #5094: abandon any in-flight combat generation here — clear the lock so a fresh request isn't
    // blocked by it, and bump the request id so the old generation's stale completion can't re-queue
    // combat, apply state, or set an error against the reset combat state.
    combatGenerationInFlightRef.current = false;
    combatGenerationRequestIdRef.current += 1;
    combatStyleStartedMessageIdRef.current = null;
    setCombatGenerationPending(false);
    setCombatItemEffects([]);
    setCombatMechanics([]);
    setCombatDialogueCues([]);
    setPendingEncounter(null);
    setCombatParty(null);
    setCombatEnemies(null);
    setCombatSceneMeta(null);
    setCombatPinnedStyle(null);
    setCombatMusicTier(null);
    contextMusicRequestRef.current.clear();
    setCombatSpriteSuggestion(null);
    setNarrationDoneTurnKey(null);
    lastProcessedMsgRef.current = null;
    // Reset inventory/readables for the new chat or game.
    setInventoryItems(normalizeGameInventoryStacks(chatMeta.gameInventory));
    setInventoryNotifications([]);
    setPendingInventorySegmentUpdates([]);
    setActiveReadable(null);
    readableQueueRef.current = [];
    appliedInventorySegmentsRef.current = new Set();
    startGameGuardRef.current = false;
    startSessionGuardRef.current = false;
    setStartGameRequested(false);
    setStartSessionRequested(false);
    setPrepareInitialWidgetsOpen(false);
    setPrepareSessionWidgetsOpen(false);
  }, [sceneRuntimeScopeKey, chatMeta.gameInventory, chatMeta.gameRecentMusic, chatMeta.gameRecentSpotifyTracks]);

  const clearPendingInteractiveCommands = useCallback(() => {
    setActiveChoices(null);
    setActiveQte(null);
    setQueuedQte(null);
    setPendingEncounter(null);
    setQueuedEncounter(null);
    setQueuedCombatGeneration(null);
    setQueuedCombatStatuses(null);
  }, []);

  const handleActiveSpeakerChange = useCallback(
    (speaker: { name: string; avatarUrl: string; expression?: string } | null) => {
      setActiveSpeaker(speaker);
    },
    [],
  );

  /** One line for a notification: the item, with how many when it is more than one. */
  const inventoryLabel = useCallback(
    (item: string, count: number) =>
      count > 1 ? `${item} ${localizeUi("ui.panels.imagedimensionrow.x")}${count}` : item,
    [localizeUi],
  );

  /**
   * What the Game Master's inventory tags did, announced as the player reaches them. The server
   * already applied every tag when it saved the reply, so nothing here changes the inventory: the
   * screen picks up the new stacks with the chat. A refused buy or sale is told, since the narration
   * may already have said it happened; any other refused tag is not announced.
   */
  const announceInventoryUpdates = useCallback(
    (updates: InventoryTag[]) => {
      const describe = (update: InventoryTag, item: string) => {
        // A fake found out (Capability API 1.79): by a reveal or a use, or by an honest buyer.
        if (update.revealed) {
          const truly = update.revealed;
          if (update.action === "sell") {
            if (!update.ok) return localizeUi("ui.game.gamesurfacecomponent.inventorySaleSawThrough", { truly });
            const price = update.price ?? "";
            return update.who
              ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoSoldSeenThrough", {
                  who: update.who,
                  truly,
                  price,
                })
              : localizeUi("ui.game.gamesurfacecomponent.inventoryYouSoldSeenThrough", { truly, price });
          }
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoRevealed", { who: update.who, item, truly })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouRevealed", { item, truly });
        }
        if (update.action === "give") {
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoGave", {
                who: update.who,
                item,
                to: update.to ?? "",
              })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouGave", { item, to: update.to ?? "" });
        }
        if (update.action === "remove") {
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoLost", { who: update.who, item })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouLost", { item });
        }
        if (update.action === "use") {
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoUsed", { who: update.who, item })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouUsed", { item });
        }
        if (update.action === "pay") {
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoPaid", { who: update.who, item })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouPaid", { item });
        }
        if (update.action === "sell") {
          const price = update.price ?? "";
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoSold", { who: update.who, item, price })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouSold", { item, price });
        }
        if (update.action === "buy") {
          const price = update.price ?? "";
          return update.who
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoBought", { who: update.who, item, price })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouBought", { item, price });
        }
        if (
          update.action === "equip" ||
          update.action === "unequip" ||
          update.action === "bind" ||
          update.action === "unbind"
        ) {
          const key = { equip: "Equipped", unequip: "Unequipped", bind: "Bound", unbind: "Unbound" }[update.action];
          return update.who
            ? localizeUi(`ui.game.gamesurfacecomponent.inventoryWho${key}`, { who: update.who, item })
            : localizeUi(`ui.game.gamesurfacecomponent.inventoryYou${key}`, { item });
        }
        return update.who
          ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoGained", { who: update.who, item })
          : localizeUi("ui.game.gamesurfacecomponent.inventoryYouGained", { item });
      };
      // Putting something on or binding it is shown like a gain; nothing is lost by either.
      const notifications = updates.flatMap((update) => {
        const refused = gameInventoryRefusalKeys(update);
        if (refused) {
          return [
            {
              gain: false,
              text: localizeUi(refused.message, {
                item: inventoryLabel(update.item, update.count),
                why: localizeUi(refused.reason),
              }),
            },
          ];
        }
        return (update.ok && update.count > 0) || (update.revealed && update.action === "sell")
          ? [
              {
                gain:
                  update.action === "add" ||
                  update.action === "earn" ||
                  update.action === "buy" ||
                  update.action === "sell" ||
                  update.action === "equip" ||
                  update.action === "bind",
                text: describe(update, inventoryLabel(update.item, update.count)),
              },
            ]
          : [];
      });
      if (notifications.length > 0) {
        setInventoryNotifications(notifications);
        if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
        notificationTimerRef.current = setTimeout(() => setInventoryNotifications([]), 4000);
      }
    },
    [inventoryLabel, localizeUi],
  );

  const playDirections = useCallback((directions: DirectionCommand[]) => {
    if (directions.length === 0) return;
    setDirectionsPlaying(true);
    setActiveDirections([]);
    window.setTimeout(() => setActiveDirections(directions), 0);
  }, []);

  // Apply segment-tied effects when the user progresses to a new segment
  const handleSegmentEnter = useCallback(
    (segmentIndex: number) => {
      setActiveStoryboardSegmentIndex(Number.isFinite(segmentIndex) ? segmentIndex : null);
      const sceneEffectsApplied = appliedSegmentsRef.current.has(segmentIndex);
      const inventoryApplied = appliedInventorySegmentsRef.current.has(segmentIndex);
      const effects = sceneEffectsApplied ? [] : pendingSegmentEffects.filter((e) => e.segment === segmentIndex);
      const inventoryUpdates = (inventoryApplied ? [] : pendingInventorySegmentUpdates)
        .filter((entry) => entry.segment === segmentIndex)
        .map((entry) => entry.update);
      if (effects.length === 0 && inventoryUpdates.length === 0) return;

      const assetMap = getScopedAssetMap();
      if (effects.length > 0) {
        appliedSegmentsRef.current.add(segmentIndex);
        for (const fx of effects) {
          if (fx.background) {
            const resolved = resolveAssetTag(fx.background, "backgrounds", assetMap);
            useGameAssetStore.getState().setCurrentBackground(resolved);
          }
          if (fx.music && !useMusicDjPlayerMusic) {
            const resolved = resolveAssetTag(fx.music, "music", assetMap);
            audioManager.playMusic(resolved, assetMap);
            useGameAssetStore.getState().setCurrentMusic(resolved);
          }
          if (fx.sfx?.length) {
            for (const sfx of fx.sfx) {
              const resolved = resolveAssetTag(sfx, "sfx", assetMap);
              audioManager.playSfx(resolved, assetMap, fx.sfxLoopCount);
            }
          }
          if (fx.ambient) {
            const resolved = resolveAssetTag(fx.ambient, "ambient", assetMap);
            audioManager.playAmbient(resolved, assetMap);
            useGameAssetStore.getState().setCurrentAmbient(resolved);
          }
          if (fx.directions?.length) {
            playDirections(fx.directions);
          }
          // Widget updates handled by GM model via inline [widget:] tags
        }
      }

      if (inventoryUpdates.length > 0) {
        appliedInventorySegmentsRef.current.add(segmentIndex);
        announceInventoryUpdates(inventoryUpdates);
      }
    },
    [
      pendingSegmentEffects,
      pendingInventorySegmentUpdates,
      getScopedAssetMap,
      announceInventoryUpdates,
      playDirections,
      useMusicDjPlayerMusic,
    ],
  );

  const handleExitSessionReplay = useCallback(() => {
    setReplaySessionNumber(null);
    setReplayBackgroundTag(null);
    setReplaySpriteMessages([]);
    setActiveSpeaker(null);
    setActiveDirections([]);
  }, []);

  const handleReplaySession = useCallback((sessionNumberToReplay: number) => {
    audioManager.unlock();
    setReplayBackgroundTag(null);
    setReplaySessionNumber(sessionNumberToReplay);
    setActiveSpeaker(null);
  }, []);

  // Clean up audio + reset playback state when switching chats or replacing the game in the same chat.
  // On unmount, only dispose audio (stop sounds) but keep store state intact so that
  // same-chat remount (e.g. returning from persona editor) can read it immediately
  // without waiting for the scene restore effect.
  const prevSceneMediaScopeRef = useRef(sceneRuntimeScopeKey);
  useEffect(() => {
    if (prevSceneMediaScopeRef.current !== sceneRuntimeScopeKey) {
      audioManager.dispose();
      useGameAssetStore.getState().resetPlaybackState();
      prevSceneMediaScopeRef.current = sceneRuntimeScopeKey;
    }
    return () => {
      audioManager.dispose();
    };
  }, [sceneRuntimeScopeKey]);

  // Reconnect audio and background on mount if the store was disposed
  // (e.g. user left to home and returned to the same game).
  // Only reconnect for restored sessions — new games should not replay stale store state.
  useEffect(() => {
    if (!assetManifest || !isRestoredRef.current) return;
    const { currentMusic, currentAmbient, currentBackground: storeBg } = useGameAssetStore.getState();
    const assetMap = scopedAssetMap;
    // Restore background from metadata if the store was reset
    if (!storeBg) {
      const savedBg = chatMeta.gameSceneBackground as string | undefined;
      if (savedBg) {
        useGameAssetStore.getState().setCurrentBackground(savedBg);
      }
    }
    if (!useMusicDjPlayerMusic && currentMusic && assetMap?.[currentMusic] && !audioManager.getState().musicTag) {
      audioManager.playMusic(currentMusic, assetMap);
    }
    if (currentAmbient && assetMap?.[currentAmbient] && !audioManager.getState().ambientTag) {
      audioManager.playAmbient(currentAmbient, assetMap);
    }
  }, [assetManifest, chatMeta.gameSceneBackground, scopedAssetMap, useMusicDjPlayerMusic]);

  // Fetch sprites for active game characters, and for the cards tracked NPCs are linked to by their exact name
  // (#10909), so such an NPC shows its card's sprites without joining the party. No other library card is used: a
  // same-named card could masquerade as the player, so a name the player, the party or the game's cards answer to
  // links none.
  const characterIds = gameCharacterIds;
  // Joined so that a metadata write that leaves these names alone keeps the same links downstream.
  const npcNamesKey = useMemo(() => npcs.map((npc) => npc.name).join("\u0000"), [npcs]);
  const takenNamesKey = useMemo(
    () => [...sceneWrapCharacterNames, ...characterIds.map((id) => characterMap.get(id)?.name ?? "")].join("\u0000"),
    [characterIds, characterMap, sceneWrapCharacterNames],
  );
  const linkedNpcCards = useMemo(
    () => linkNpcsToCards(npcNamesKey.split("\u0000"), libraryCharacters, takenNamesKey.split("\u0000")),
    [libraryCharacters, npcNamesKey, takenNamesKey],
  );
  const spriteCardIds = useMemo(
    () => [...new Set([...characterIds, ...linkedNpcCards.map((card) => card.id)])],
    [characterIds, linkedNpcCards],
  );

  const personaSpriteId = useMemo(() => {
    const config = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
    const configuredPersonaId = typeof config?.personaId === "string" ? config.personaId.trim() : "";
    return personaInfo?.id ?? (configuredPersonaId || null);
  }, [chatMeta.gameSetupConfig, personaInfo?.id]);

  const spriteQueries = useQueries({
    queries: spriteCardIds.map((id) => ({
      queryKey: spriteKeys.list(id),
      queryFn: () => api.get<SpriteInfo[]>(`/sprites/${id}`),
      enabled: !!id,
      staleTime: 5 * 60 * 1000,
    })),
  });

  useEffect(() => {
    const avatarPatches: Array<{ name: string; avatarUrl: string }> = [];
    for (const npc of npcs) {
      if (!npc.name) continue;
      const libraryCharacter = findNamedEntry(characters, npc.name, (character) => character.name);
      if (libraryCharacter?.avatarUrl && !npc.avatarUrl) {
        avatarPatches.push({ name: npc.name, avatarUrl: libraryCharacter.avatarUrl });
      }
    }
    if (avatarPatches.length > 0) {
      useGameModeStore.getState().patchNpcAvatars(avatarPatches);
    }
  }, [characters, npcs]);

  const personaSpriteQuery = useQuery({
    queryKey: spriteKeys.list(personaSpriteId ?? ""),
    queryFn: () => api.get<SpriteInfo[]>(`/sprites/${personaSpriteId}`),
    enabled: !!personaSpriteId,
    staleTime: 5 * 60 * 1000,
  });

  // Map: lowercase character name → SpriteInfo[]
  const spriteMap = useMemo(() => {
    const map = new Map<string, SpriteInfo[]>();
    characterIds.forEach((id, i) => {
      const data = spriteQueries[i]?.data;
      const charInfo = characterMap.get(id);
      if (data?.length && charInfo) {
        map.set(normalizeTextForMatch(charInfo.name), data);
      }
    });
    if (personaInfo?.name && personaSpriteQuery.data?.length) {
      map.set(normalizeTextForMatch(personaInfo.name), personaSpriteQuery.data);
    }
    // An Experience's people (1.346) speak with their own expressions, once the game has met them.
    const people = mapPackQuery.data?.people;
    if (people) {
      const byPerson = new Map(people.people.map((each) => [each.person, each]));
      for (const npc of npcs) {
        const entry = npc.worldId ? byPerson.get(npc.worldId) : undefined;
        if (!npc.name || !entry?.expressions || map.has(normalizeTextForMatch(npc.name))) continue;
        const sprites: SpriteInfo[] = Object.entries(entry.expressions).flatMap(([expression, path]) =>
          path && people.urls[path] ? [{ expression, filename: path, url: people.urls[path]! }] : [],
        );
        if (entry.portrait && people.urls[entry.portrait] && !entry.expressions.neutral) {
          sprites.push({ expression: "neutral", filename: entry.portrait, url: people.urls[entry.portrait]! });
        }
        if (sprites.length) map.set(normalizeTextForMatch(npc.name), sprites);
      }
    }
    return map;
  }, [characterIds, characterMap, personaInfo, personaSpriteQuery.data, spriteQueries, mapPackQuery.data, npcs]);
  // The cards tracked NPCs are linked to, under names nothing above answers to. Kept out of spriteMap, where a variant
  // of a name matches too: a linked card answers to its exact name only, so a speaker called "Kael" gets no sprites
  // from a linked "Kael Stormborn" card (#10909).
  const linkedSpriteMap = useMemo(() => {
    const map = new Map<string, SpriteInfo[]>();
    for (const card of linkedNpcCards) {
      const data = spriteQueries[spriteCardIds.indexOf(card.id)]?.data;
      if (data?.length && !hasExactNamedEntry(spriteMap.keys(), card.name, (key) => key)) {
        map.set(normalizeCharacterLookupName(card.name), data);
      }
    }
    return map;
  }, [linkedNpcCards, spriteCardIds, spriteMap, spriteQueries]);

  // Speaker-avatar seam: an experience whose cast has no engine character cards pushes a name→url map
  // here, so its speakers still get an avatar in the narration.
  const [experienceAvatars, setExperienceAvatars] = useState<{
    speakerAvatars: ReadonlyMap<string, { url: string }>;
    playerAvatarUrl?: string;
  } | null>(null);
  /** Seam setter: replaces the pushed portrait map, or clears it when the map is empty or null. */
  const setExperienceSpeakerAvatars = useCallback(
    (value: { speakerAvatars: ReadonlyMap<string, { url: string }>; playerAvatarUrl?: string } | null) => {
      // NORMALIZED on the way in, because the value comes from the package and is iterated during render:
      // a `size` check alone would accept any object carrying that property and then throw mid-render.
      // Storing a real Map (empty when the push has none) keeps the consumer from having to re-check.
      // A player avatar on its own is a valid push: an experience may have nothing to say about its
      // speakers and still want the player's own dialogue to carry a face.
      const speakers = value?.speakerAvatars;
      const validSpeakers = speakers instanceof Map && speakers.size > 0 ? speakers : null;
      const playerAvatarUrl =
        typeof value?.playerAvatarUrl === "string" && value.playerAvatarUrl.trim() !== ""
          ? value.playerAvatarUrl
          : undefined;
      setExperienceAvatars(
        validSpeakers || playerAvatarUrl
          ? { speakerAvatars: validSpeakers ?? EMPTY_SPEAKER_AVATARS, playerAvatarUrl }
          : null,
      );
    },
    [],
  );
  // Honored only while the surface is mounted, so a stale map can't leak into a Classic chat.
  const activeExperienceAvatars = experienceSurfaceActive ? experienceAvatars : null;

  // Chrome the experience DECLARES it replaces; nothing is inferred from which package is running.
  // `providesPlayerInput` changes DURING play, so this is a live declaration, not a one-shot at mount.
  const [experienceChrome, setExperienceChromeState] = useState<ExperienceChromeDeclaration | null>(null);
  /** Seam setter: records the chrome declaration, keeping the previous object when nothing changed. */
  const setExperienceChrome = useCallback((value: ExperienceChromeDeclaration | null) => {
    setExperienceChromeState((previous) => {
      const next = value && typeof value === "object" ? value : null;
      // Same declaration → keep the previous object so the props memo doesn't churn every turn.
      if (
        previous?.providesInventory === next?.providesInventory &&
        previous?.providesCombat === next?.providesCombat &&
        previous?.providesPlayerInput === next?.providesPlayerInput &&
        previous?.providesChoices === next?.providesChoices &&
        // Every declared field belongs in this comparison. A package that toggles ONLY the
        // narration-collapse request would otherwise be handed back the previous object and
        // its cutscene would never fold the box away.
        previous?.requestsCollapsedNarration === next?.requestsCollapsedNarration
      ) {
        return previous;
      }
      return next;
    });
  }, []);
  const activeExperienceChrome = experienceSurfaceActive ? experienceChrome : null;

  const librarySpeakerAvatars = useMemo(() => {
    const map = new Map<
      string,
      {
        url: string;
        crop?: AvatarCrop | null;
        nameColor?: string;
        dialogueColor?: string;
      }
    >();
    // Selected cards are resolved by characterIds; never borrow an unrelated card by name.
    // Experiences can still supply their own cast portraits, excluding the player persona.
    const extra = activeExperienceAvatars?.speakerAvatars;
    if (extra?.size) {
      const playerKey = personaInfo?.name ? normalizeTextForMatch(personaInfo.name) : "";
      for (const [key, info] of extra) {
        if (!key || key === playerKey || map.has(key)) continue;
        map.set(key, info);
      }
    }
    return map;
  }, [activeExperienceAvatars, personaInfo?.name]);

  // Fallback avatar for the player persona when it has none, so the player's dialogue shows one too.
  const effectivePersonaInfo = useMemo(() => {
    const url = activeExperienceAvatars?.playerAvatarUrl;
    if (url && personaInfo && !personaInfo.avatarUrl) return { ...personaInfo, avatarUrl: url };
    return personaInfo;
  }, [activeExperienceAvatars, personaInfo]);

  const fullBodyTarget = useMemo(() => {
    if (gameState === "combat" && combatSpriteSuggestion) {
      return { mode: "combat" as const, name: combatSpriteSuggestion.name, token: combatSpriteSuggestion.pose };
    }
    if (activeSpeaker) {
      return { mode: "dialogue" as const, name: activeSpeaker.name, token: activeSpeaker.expression ?? null };
    }
    return null;
  }, [activeSpeaker, combatSpriteSuggestion, gameState]);

  const activeFullBodySprite = useMemo(() => {
    if (!fullBodyTarget) return null;
    const targetName = normalizeSceneAssetName(fullBodyTarget.name);
    const personaName = personaInfo?.name ? normalizeSceneAssetName(personaInfo.name) : "";
    if (personaSpriteId && personaName && targetName === personaName) {
      const pose =
        fullBodyTarget.mode === "combat"
          ? resolveCombatFullBodyPose(fullBodyTarget.token, personaSpriteQuery.data)
          : resolveDialogueFullBodyPose(fullBodyTarget.token, personaSpriteQuery.data);
      return pose ? { characterId: personaSpriteId, pose: `full_${pose}` } : null;
    }
    const cards = [
      ...characterIds.flatMap((id) => {
        const character = characterMap.get(id);
        return character ? [{ id, name: character.name }] : [];
      }),
      ...linkedNpcCards.map(({ id, name }) => ({ id, name, linked: true })),
    ].map((card) => ({ ...card, sprites: spriteQueries[spriteCardIds.indexOf(card.id)]?.data }));
    return resolveFullBodySprite(fullBodyTarget, cards);
  }, [
    characterIds,
    characterMap,
    fullBodyTarget,
    linkedNpcCards,
    personaInfo?.name,
    personaSpriteId,
    personaSpriteQuery.data,
    spriteCardIds,
    spriteQueries,
  ]);

  // Build sprite expression map for the full-body SpriteOverlay.
  const gameSpriteExpressions = useMemo(
    () => (activeFullBodySprite ? { [activeFullBodySprite.characterId]: activeFullBodySprite.pose } : undefined),
    [activeFullBodySprite],
  );

  // Only show the currently focused sprite (dialogue speaker or combat actor).
  const activeSpriteIds = useMemo(
    () => (activeFullBodySprite ? [activeFullBodySprite.characterId] : []),
    [activeFullBodySprite],
  );

  // Keep previous sprite IDs around during fade-out so the component stays mounted
  const prevSpriteIdsRef = useRef<string[]>([]);
  const spriteVisible = activeSpriteIds.length > 0;
  const displaySpriteIds = spriteVisible ? activeSpriteIds : prevSpriteIdsRef.current;
  useEffect(() => {
    if (spriteVisible) prevSpriteIdsRef.current = activeSpriteIds;
  }, [spriteVisible, activeSpriteIds]);

  // Avatars of the game's characters and the player; the Game Master's lines drive their faces.
  const avatarAgentIds = useChatAvatarAgentIds(chatMeta);
  const avatarParticipants = useMemo(
    () => chatAvatarParticipants(gameCharacterIds, characterMap, personaInfo),
    [characterMap, gameCharacterIds, personaInfo],
  );

  // Game mechanics hooks
  const _advanceTime = useAdvanceTime();
  const updateWeather = useUpdateWeather();
  const _updateReputation = useUpdateReputation();
  const transitionGameState = useTransitionGameState();
  const sceneAnalysis = useSceneAnalysis();
  const sidecarConfig = useSidecarStore((s) => s.config);
  const sidecarReady = useSidecarStore((s) => s.inferenceReady);
  const sidecarStatus = useSidecarStore((s) => s.status);
  const sidecarStartupError = useSidecarStore((s) => s.startupError);
  const sidecarFailedRuntimeVariant = useSidecarStore((s) => s.failedRuntimeVariant);
  const openSidecarModal = useSidecarStore((s) => s.setShowDownloadModal);
  const refreshSidecarStatus = useSidecarStore((s) => s.fetchStatus);
  // Scene analysis is part of the agent feature set, but an experience is the game's mode, not an
  // enabled agent — without this it would silently lose the per-segment scenery it supplies.
  const sceneAnalysisEnabled =
    chatMeta.enableAgents === true || chatMeta.enableAgents === "true" || experienceSurfaceActive;

  // Process GM tags from the latest assistant message
  const latestAssistantMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i]!;
      if ((message.role === "assistant" || message.role === "narrator") && isVisibleGameMessage(message))
        return message;
    }
    return null;
  }, [messages]);
  const latestAssistantSwipeIndex = latestAssistantMsg?.activeSwipeIndex ?? 0;
  const latestAssistantTurnKey = narrationTurnKey(latestAssistantMsg);
  const storyJournalQuery = useStoryJournal(
    chatMeta.gameStory != null || mapPackQuery.data?.music ? activeChatId : null,
    latestAssistantTurnKey,
  );
  const storyClocks = storyJournalQuery.data?.clocks ?? [];
  const storyEnding = storyJournalQuery.data?.ending ?? null;
  // The story's ending (Capability API 1.343), shown once per game until the player closes it. The close
  // is kept in this browser too, so reopening the game doesn't bring the ending back.
  const [storyEndingClosed, setStoryEndingClosed] = useState<string | null>(null);
  const storyEndingKey = storyEnding ? `${activeChatId}:${storyEnding.id}` : null;
  const storyEndingClosedBefore = useMemo(
    () => (storyEndingKey ? readIntroPresentedFlag(`story-ending-closed:${storyEndingKey}`) : false),
    [storyEndingKey],
  );
  const closeStoryEnding = useCallback(() => {
    if (!storyEndingKey) return;
    setStoryEndingClosed(storyEndingKey);
    // Storage can be unavailable (private mode); the close still holds for this visit.
    writeStoredText(`story-ending-closed:${storyEndingKey}`, "1");
  }, [storyEndingKey]);
  const turnStoryboardsQuery = useGameTurnStoryboards(
    activeChatId,
    latestAssistantMsg?.id,
    latestAssistantSwipeIndex,
    !!latestAssistantMsg,
  );
  const turnStoryboardRows = turnStoryboardsQuery.data;
  const turnStoryboardsLoading = turnStoryboardsQuery.isLoading;
  const turnStoryboardsFetching = turnStoryboardsQuery.isFetching;
  const latestTurnStoryboard = turnStoryboardRows?.[0] ?? null;
  const generateTurnStoryboard = useGenerateGameTurnStoryboard();
  const previewTurnStoryboardPrompts = usePreviewGameTurnStoryboardPrompts();
  const storyboardGenerating = generateTurnStoryboard.isPending || previewTurnStoryboardPrompts.isPending;
  const latestTurnStoryboardRendering = isGameTurnStoryboardRendering(latestTurnStoryboard);
  const sequentialGameMediaPending =
    gameSequentialAgents &&
    (storyboardGenerating ||
      latestTurnStoryboardRendering ||
      manualBackgroundGenerating ||
      sceneVideoGenerating ||
      (!!pendingAssetGeneration && !assetGenerationFailed));

  const latestAssistantDirectAddressMode = useMemo(() => {
    if (!latestAssistantMsg) return null;
    const assistantIndex = messages.findIndex((message) => message.id === latestAssistantMsg.id);
    if (assistantIndex < 0) return null;
    for (let i = assistantIndex - 1; i >= 0; i--) {
      const message = messages[i]!;
      if (message.role === "user") return getGameDirectAddressMode(message.content);
      if (message.role === "assistant" || message.role === "narrator") return null;
    }
    return null;
  }, [latestAssistantMsg, messages]);

  // Keep latest assistant message in a ref so the Zustand subscription can read it
  const latestAssistantMsgRef = useRef(latestAssistantMsg);
  latestAssistantMsgRef.current = latestAssistantMsg;
  /** The player's last turn has no reply yet: the Game Master failed, or the page was reloaded before one came. */
  const lastTurnUnanswered = messages.findLast(isVisibleGameMessage)?.role === "user";

  // Derived per-render: completion is only "done" for the *current* assistant message.
  // A stale completion ID from the previous turn falls through to false because
  // `latestAssistantMsg.id` has already advanced. The `typeof === "string"` guards
  // also defeat the undefined-vs-undefined edge case where both sides could otherwise
  // compare equal (Message.id is typed as optional) and silently unlock UI gates.
  const narrationDone =
    typeof narrationDoneTurnKey === "string" &&
    typeof latestAssistantTurnKey === "string" &&
    narrationDoneTurnKey === latestAssistantTurnKey;

  const latestNarrationText = useMemo(() => {
    return buildStoryboardVisibleNarration(latestAssistantMsg, segmentEdits, segmentDeletes);
  }, [latestAssistantMsg, segmentDeletes, segmentEdits]);
  const latestAssistantStoryboardSections = useMemo(
    () => buildStoryboardSectionsFromMessage(latestAssistantMsg, segmentEdits, segmentDeletes),
    [latestAssistantMsg, segmentDeletes, segmentEdits],
  );
  const activeStoryboardKeyframe = useMemo(
    () => findReplayStoryboardKeyframe(latestTurnStoryboard?.keyframes ?? [], activeStoryboardSegmentIndex),
    [activeStoryboardSegmentIndex, latestTurnStoryboard?.keyframes],
  );
  const gameStoryboardViewerDisplayMode: GameStoryboardViewerDisplayMode =
    chatMeta.gameStoryboardViewerDisplayMode === "background" ||
    (chatMeta.gameStoryboardViewerDisplayMode == null && storyboardAgentSettings.viewerDisplayMode === "background")
      ? "background"
      : "floating";
  const storyboardViewerPlaying =
    !!activeStoryboardKeyframe?.video?.id && storyboardViewerPlayingVideoId === activeStoryboardKeyframe.video.id;
  const storyboardBackgroundAnimationPlaying =
    gameStoryboardViewerDisplayMode === "background" && !!activeStoryboardKeyframe?.video && storyboardViewerPlaying;
  const latestStoryboardViewerTurnKey = useMemo(() => {
    if (!latestAssistantMsg?.id) return null;
    return activeChatId
      ? `${activeChatId}:${latestAssistantMsg.id}:${latestAssistantSwipeIndex}`
      : latestAssistantMsg.id;
  }, [activeChatId, latestAssistantMsg?.id, latestAssistantSwipeIndex]);
  const storyboardViewerDismissed =
    !!latestStoryboardViewerTurnKey && storyboardViewerDismissedKey === latestStoryboardViewerTurnKey;
  const handleReopenStoryboardViewer = useCallback(() => {
    setStoryboardViewerDismissedKey(null);
    setStoryboardViewerPosition((pos) => clampStoryboardViewerPosition(pos, storyboardViewerWidth));
  }, [storyboardViewerWidth]);
  const handleViewStoryboardFromGallery = useCallback(() => {
    handleReopenStoryboardViewer();
    onCloseSettings();
  }, [handleReopenStoryboardViewer, onCloseSettings]);
  useEffect(() => {
    if (!activeStoryboardKeyframe?.video?.id) {
      setStoryboardViewerPlayingVideoId(null);
      return;
    }
    if (gameStoryboardViewerDisplayMode === "background") {
      setStoryboardViewerMuted(false);
      setStoryboardViewerPlayingVideoId(activeStoryboardKeyframe.video.id);
      return;
    }
    setStoryboardViewerPlayingVideoId(activeStoryboardKeyframe.video.id);
  }, [activeStoryboardKeyframe?.video?.id, gameStoryboardViewerDisplayMode]);
  useEffect(() => {
    const video = storyboardViewerVideoRef.current;
    if (!video) return;
    video.muted = storyboardViewerMuted;
    video.defaultPlaybackRate = 1;
    video.playbackRate = 1;
    if (storyboardViewerPlaying) {
      if (video.ended) video.currentTime = 0;
      void video.play().catch(() => setStoryboardViewerPlayingVideoId(null));
    } else {
      video.pause();
    }
  }, [activeStoryboardKeyframe?.video?.id, storyboardViewerMuted, storyboardViewerPlaying]);
  const handleStoryboardViewerPlaybackToggle = useCallback(() => {
    const video = storyboardViewerVideoRef.current;
    const videoId = activeStoryboardKeyframe?.video?.id;
    if (!video || !videoId) return;
    if (!video.paused && !video.ended) {
      setStoryboardViewerPlayingVideoId(null);
      video.pause();
      return;
    }
    if (video.ended || video.currentTime >= video.duration - 0.05) video.currentTime = 0;
    video.defaultPlaybackRate = 1;
    video.playbackRate = 1;
    setStoryboardViewerPlayingVideoId(videoId);
    void video.play().catch(() => setStoryboardViewerPlayingVideoId(null));
  }, [activeStoryboardKeyframe?.video?.id]);
  const handleStoryboardViewerReplay = useCallback(() => {
    const video = storyboardViewerVideoRef.current;
    const videoId = activeStoryboardKeyframe?.video?.id;
    if (!video || !videoId) return;
    video.currentTime = 0;
    video.defaultPlaybackRate = 1;
    video.playbackRate = 1;
    setStoryboardViewerPlayingVideoId(videoId);
    void video.play().catch(() => setStoryboardViewerPlayingVideoId(null));
  }, [activeStoryboardKeyframe?.video?.id]);
  useEffect(() => {
    const handleResize = () => {
      setStoryboardViewerWidth((width) => clampStoryboardViewerWidth(width));
      setStoryboardViewerPosition((pos) => clampStoryboardViewerPosition(pos, storyboardViewerWidth));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [storyboardViewerWidth]);
  useEffect(() => {
    setStoryboardViewerPosition((pos) => clampStoryboardViewerPosition(pos, storyboardViewerWidth));
  }, [storyboardViewerWidth]);
  const handleStoryboardViewerDragStart = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (shouldIgnoreStoryboardViewerDragTarget(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      storyboardViewerDragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        origX: storyboardViewerPosition.x,
        origY: storyboardViewerPosition.y,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [storyboardViewerPosition],
  );
  const handleStoryboardViewerDragMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!storyboardViewerDragRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      const dx = event.clientX - storyboardViewerDragRef.current.startX;
      const dy = event.clientY - storyboardViewerDragRef.current.startY;
      setStoryboardViewerPosition(
        clampStoryboardViewerPosition(
          {
            x: storyboardViewerDragRef.current.origX + dx,
            y: storyboardViewerDragRef.current.origY + dy,
          },
          storyboardViewerWidth,
        ),
      );
    },
    [storyboardViewerWidth],
  );
  const handleStoryboardViewerDragEnd = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    storyboardViewerDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);
  const handleStoryboardViewerResizeStart = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      storyboardViewerResizeRef.current = { startX: event.clientX, startWidth: storyboardViewerWidth };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [storyboardViewerWidth],
  );
  const handleStoryboardViewerResizeMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!storyboardViewerResizeRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const dx = event.clientX - storyboardViewerResizeRef.current.startX;
    const nextWidth = clampStoryboardViewerWidth(storyboardViewerResizeRef.current.startWidth + dx);
    setStoryboardViewerWidth(nextWidth);
    setStoryboardViewerPosition((pos) => clampStoryboardViewerPosition(pos, nextWidth));
  }, []);
  const handleStoryboardViewerResizeByKeyboard = useCallback(
    (delta: number) => {
      const nextWidth = clampStoryboardViewerWidth(storyboardViewerWidth + delta);
      setStoryboardViewerWidth(nextWidth);
      setStoryboardViewerPosition((position) => clampStoryboardViewerPosition(position, nextWidth));
    },
    [storyboardViewerWidth],
  );
  const handleStoryboardViewerResizeEnd = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    storyboardViewerResizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  const combatLogEntries = useMemo(
    () =>
      messages
        .filter(isVisibleGameMessage)
        .map((message) => ({
          id: message.id,
          role: message.role,
          content: formatCombatLogContent(message),
        }))
        .filter((entry) => entry.content.length > 0),
    [messages],
  );
  const combatLogPageSize = Math.max(1, messagesPerPage > 0 ? messagesPerPage : combatLogEntries.length || 20);
  const [combatLogVisibleCount, setCombatLogVisibleCount] = useState(combatLogPageSize);
  useEffect(() => {
    if (!combatLogsOpen) return;
    setCombatLogVisibleCount(combatLogPageSize);
    combatLogScrolledRef.current = false;
  }, [combatLogPageSize, combatLogsOpen]);
  const visibleCombatLogEntries = useMemo(
    () => combatLogEntries.slice(Math.max(0, combatLogEntries.length - combatLogVisibleCount)),
    [combatLogEntries, combatLogVisibleCount],
  );
  const hiddenCombatLogCount = Math.max(0, combatLogEntries.length - visibleCombatLogEntries.length);

  const sceneAssetNpcs = useMemo(
    () =>
      mergeSceneAssetNpcCandidates(
        npcs,
        chatMeta.gameNpcs,
        (gameSnapshot?.presentCharacters as SceneAssetPresentCharacter[] | undefined) ?? [],
        sceneWrapCharacterNames,
        gameSnapshot?.location ?? null,
        latestNarrationText,
      ),
    [
      chatMeta.gameNpcs,
      gameSnapshot?.location,
      gameSnapshot?.presentCharacters,
      latestNarrationText,
      npcs,
      sceneWrapCharacterNames,
    ],
  );

  const npcAvatarLookup = useMemo(
    () =>
      buildNpcAvatarLookup(
        npcs,
        (gameSnapshot?.presentCharacters as SceneAssetPresentCharacter[] | undefined) ?? [],
        chatMeta.gameNpcs,
      ),
    [chatMeta.gameNpcs, gameSnapshot?.presentCharacters, npcs],
  );

  const npcsNeedingAvatars = useMemo(() => {
    return buildNpcAvatarRequests(sceneAssetNpcs, npcAvatarLookup, failedNpcAvatarNames);
  }, [failedNpcAvatarNames, npcAvatarLookup, sceneAssetNpcs]);

  const gameImageGenerationEnabled = gameImageGenerationOn(chatMeta, illustratorImageConnectionId);
  const gameAssetsIllustratorHint = gameAssetsIllustratorHintKey(chatMeta, illustratorImageConnectionId);
  const storyboardImageGenerationEnabled =
    storyboardAgentActive && (gameImageGenerationEnabled || Boolean(storyboardAgentSettings.imageConnectionId));
  const gameSceneVideosEnabled = chatMeta.gameSceneVideosEnabled !== false;
  // For the video buttons only: nothing here starts a clip by itself. A list that did not load leaves it to the server.
  const gameVideoGenerationEnabled =
    gameSceneVideosEnabled &&
    (!connectionsList || hasVideoModel(chatMeta.gameVideoConnectionId, connectionsList as ConnectionModelRow[]));
  const gameImageAutoGenerationEnabled =
    gameImageGenerationEnabled && chatMeta.gameImageAutoGenerationEnabled !== false;
  const gameStoryboardBackgroundVisualEnabled = gameStoryboardViewerDisplayMode === "background";
  const gameBackgroundGenerationEnabled = gameImageGenerationEnabled && !gameStoryboardBackgroundVisualEnabled;
  const gameBackgroundAutoGenerationEnabled = gameImageAutoGenerationEnabled && !gameStoryboardBackgroundVisualEnabled;
  const gameStoryboardAutoIllustrationsEnabled =
    typeof chatMeta.gameStoryboardAutoIllustrationsEnabled === "boolean"
      ? chatMeta.gameStoryboardAutoIllustrationsEnabled
      : storyboardAgentSettings.autoGenerateMode !== "manual";
  const gameStoryboardAutoAnimationsEnabled =
    typeof chatMeta.gameStoryboardAutoGenerationEnabled === "boolean"
      ? chatMeta.gameStoryboardAutoGenerationEnabled
      : storyboardAgentSettings.autoGenerateMode === "animation";
  const gameStoryboardsEnabled = storyboardAgentActive;
  const gameStoryboardAutoGenerationEnabled =
    gameStoryboardAutoIllustrationsEnabled || gameStoryboardAutoAnimationsEnabled;
  const gameStoryboardKeyframeCount = normalizeGameStoryboardKeyframeCount(
    chatMeta.gameStoryboardKeyframeCount ?? storyboardAgentSettings.keyframeCount,
  );
  const gameStoryboardAnimationDurationSeconds = normalizeGameStoryboardAnimationDuration(
    chatMeta.gameStoryboardAnimationDurationSeconds ?? storyboardAgentSettings.animationDurationSeconds,
  );
  const gameImageUseAvatarReferences = chatMeta.gameImageUseAvatarReferences !== false;
  const gameImageIncludeCharacterAppearance = chatMeta.gameImageIncludeCharacterAppearance !== false;

  const missingSceneAssetGeneration = useMemo(() => {
    return buildMissingSceneAssetGenerationPayload({
      gameImageGenerationEnabled: gameImageAutoGenerationEnabled,
      gameBackgroundGenerationEnabled: gameBackgroundAutoGenerationEnabled,
      activeChatId,
      currentBackground,
      savedSceneBackground: chatMeta.gameSceneBackground as string | undefined,
      assetMap: scopedAssetMap,
      sceneAssetNpcs,
      npcAvatarLookup,
      npcsNeedingAvatars,
      failedNpcAvatarNames,
    });
  }, [
    activeChatId,
    scopedAssetMap,
    chatMeta.gameSceneBackground,
    currentBackground,
    gameBackgroundAutoGenerationEnabled,
    gameImageAutoGenerationEnabled,
    failedNpcAvatarNames,
    npcAvatarLookup,
    npcsNeedingAvatars,
    sceneAssetNpcs,
  ]);

  const retryableAssetGeneration = pendingAssetGeneration ?? missingSceneAssetGeneration;

  useEffect(() => {
    autoAssetGenerationKeyRef.current = null;
  }, [activeChatId]);

  const clearFailedNpcAvatars = useCallback((names: Iterable<string>) => {
    const normalizedNames = new Set([...names].map(normalizeSceneAssetName).filter(Boolean));
    if (normalizedNames.size === 0) return;
    setFailedNpcAvatarNames((current) => {
      let modified = false;
      const next = new Set(current);
      for (const name of normalizedNames) {
        if (next.delete(name)) modified = true;
      }
      return modified ? next : current;
    });
  }, []);

  const handleNpcPortraitLoadError = useCallback((npcName: string) => {
    const normalizedName = normalizeSceneAssetName(npcName);
    if (!normalizedName) return;
    setFailedNpcAvatarNames((current) => {
      if (current.has(normalizedName)) return current;
      return new Set(current).add(normalizedName);
    });
  }, []);

  const canRetryTurn = !hostedRoom && !!latestAssistantMsg?.id && !isStreaming;
  const canRetryScene =
    sceneAnalysisEnabled && !!latestAssistantMsg?.content && !isStreaming && !sceneAnalysis.isPending;
  const canRetryAssets = !!retryableAssetGeneration && (assetGenerationFailed || !pendingAssetGeneration);
  const canRetrySpotifyMusic =
    useSpotifyGameMusic && !!activeChatId && !isStreaming && !sceneAnalysis.isPending && !spotifyRetryPending;
  const canRetryYoutubeMusic =
    useJsonMusicDjGameMusic && !!activeChatId && !isStreaming && !sceneAnalysis.isPending && !youtubeRetryPending;

  const fetchSpotifySceneCandidates = useCallback(
    async (
      narration: string,
      context: Record<string, unknown>,
      playerAction?: string | null,
    ): Promise<SceneSpotifyTrackCandidate[]> => {
      if (!useSpotifyGameMusic || !activeChatId) return [];
      setSpotifyRetryPending(true);
      try {
        if (chatMeta.gameUseSpotifyMusic !== true) {
          await api.patch(`/chats/${activeChatId}/metadata`, { gameUseSpotifyMusic: true }).catch(() => undefined);
        }
        const result = await api.post<GameSpotifyCandidatesResponse>(
          "/game/spotify/candidates",
          {
            chatId: activeChatId,
            narration,
            playerAction: playerAction ?? undefined,
            context,
            limit: 50,
          },
          { signal: AbortSignal.timeout(8_000) },
        );
        return result.enabled ? (result.tracks ?? []) : [];
      } catch (error) {
        console.warn("[spotify/game] Failed to prepare scene music candidates:", error);
        return [];
      } finally {
        setSpotifyRetryPending(false);
      }
    },
    [activeChatId, chatMeta.gameUseSpotifyMusic, useSpotifyGameMusic],
  );

  const playSpotifySceneTrack = useCallback(
    async (track?: SceneSpotifyTrackSelection | null) => {
      if (!activeChatId || !useSpotifyGameMusic || !track?.uri) return;
      setSpotifyRetryPending(true);
      try {
        const cachedPlayer = queryClient.getQueryData<SpotifyPlayerSnapshot>(spotifyKeys.player) ?? null;
        let spotifyPlayer = cachedPlayer;
        if (!spotifyPlayer?.device?.id) {
          spotifyPlayer = await api.get<SpotifyPlayerSnapshot>("/spotify/player").catch(() => cachedPlayer);
        }

        const mobileViewport = isPhoneWindowLayout();
        const currentDevice = spotifyPlayer?.device ?? null;
        let spotifyDeviceId = currentDevice?.id ?? null;
        const currentDeviceIsMobile = isPersonalMobileSpotifyDeviceType(currentDevice?.type);
        const shouldPreferMobileDevice =
          mobileViewport &&
          (!spotifyDeviceId || !currentDeviceIsMobile || isBrowserSpotifyDeviceName(currentDevice?.name));

        if (shouldPreferMobileDevice) {
          const devices = await api.get<SpotifyDevicesSnapshot>("/spotify/devices").catch(() => null);
          const mobileDevices = (devices?.devices ?? []).filter(
            (device) =>
              !!device.id && !isBrowserSpotifyDeviceName(device.name) && isPersonalMobileSpotifyDeviceType(device.type),
          );
          const preferredDevice = mobileDevices.find((device) => device.isActive) ?? mobileDevices[0] ?? null;
          if (preferredDevice?.id) {
            spotifyDeviceId = preferredDevice.id;
          } else if (!currentDeviceIsMobile) {
            spotifyDeviceId = null;
          }
        }

        dispatchSpotifySceneTrackChange(track.uri);
        await api.post<GameSpotifyPlayResponse>(
          "/game/spotify/play",
          { chatId: activeChatId, track, deviceId: spotifyDeviceId ?? undefined, mobileDeviceOnly: mobileViewport },
          { signal: AbortSignal.timeout(20_000) },
        );
        recentSpotifyTrackHistoryRef.current = appendRecentSpotifyTrack(
          recentSpotifyTrackHistoryRef.current,
          track.uri,
        );
        api
          .patch(`/chats/${activeChatId}/metadata`, {
            gameRecentSpotifyTracks: recentSpotifyTrackHistoryRef.current,
          })
          .catch(() => {
            // The history only steers away from repeats; one lost write is harmless.
          });
        await queryClient.invalidateQueries({ queryKey: spotifyKeys.player });
      } catch (error) {
        console.warn("[spotify/game] Failed to play scene track:", error);
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.spotifySceneMusicFailed"));
      } finally {
        setSpotifyRetryPending(false);
      }
    },
    [activeChatId, queryClient, useSpotifyGameMusic, localizeUi],
  );

  const hasCombatResultAfterMessage = useCallback(
    (messageId: string) => {
      const messageIndex = messages.findIndex((m) => m.id === messageId);
      if (messageIndex < 0) return false;
      for (let i = messageIndex + 1; i < messages.length; i++) {
        const msg = messages[i]!;
        if (msg.role === "user" && msg.content.includes("[combat_result]")) {
          return true;
        }
      }
      return false;
    },
    [messages],
  );

  const hasQteResponseAfterMessage = useCallback(
    (messageId: string) => {
      const messageIndex = messages.findIndex((m) => m.id === messageId);
      if (messageIndex < 0) return false;
      for (let i = messageIndex + 1; i < messages.length; i++) {
        const msg = messages[i]!;
        if (msg.role === "user" && (msg.content.includes("[qte_result:") || msg.content.includes("[qte_bonus:"))) {
          return true;
        }
      }
      return false;
    },
    [messages],
  );

  // Scene preparation gating
  // Track which message has had its scene effects prepared so narration
  // isn't displayed until backgrounds/music/etc. are ready.
  const sceneReadyMsgIdRef = useRef<string | undefined>(undefined);
  const applySceneResultRef = useRef<
    ((result: import("@marinara-engine/shared").SceneAnalysis) => void | Promise<void>) | null
  >(null);
  const [sceneReadyTick, setSceneReadyTick] = useState(0);
  void sceneReadyTick; // used only to trigger re-renders

  const markSceneReady = useCallback((messageId: string) => {
    sceneReadyMsgIdRef.current = messageId;
    setSceneReadyTick((t) => t + 1);
  }, []);

  // On first render, mark existing messages as scene-ready (avoid false loading).
  // Only pre-seed sceneReadyMsgIdRef (narration gating) and weatherMsgRef.
  // NEVER pre-seed lastProcessedMsgRef here — let the processing effect decide.
  const isRestoredRef = useRef(false);

  // Restore scene assets (background/music/ambient) from chat metadata on page load
  const sceneRestoredRef = useRef(false);
  const partyDialogueRestoredRef = useRef(false);
  const restoredSceneScopeRef = useRef(sceneRuntimeScopeKey);

  useEffect(() => {
    if (restoredSceneScopeRef.current === sceneRuntimeScopeKey) return;
    restoredSceneScopeRef.current = sceneRuntimeScopeKey;
    sceneRestoredRef.current = false;
    partyDialogueRestoredRef.current = false;
    isRestoredRef.current = false;
    sceneReadyMsgIdRef.current = undefined;
    weatherMsgRef.current = null;
    lastProcessedMsgRef.current = null;
    setPendingSkillChecks([]);
  }, [sceneRuntimeScopeKey]);

  if (sceneReadyMsgIdRef.current === undefined && !isMessagesLoading) {
    if (latestAssistantMsg && !isStreaming) {
      // Returning to an existing game — mark scene as ready and skip weather/intro
      isRestoredRef.current = true;
      sceneReadyMsgIdRef.current = latestAssistantMsg.id;
      weatherMsgRef.current = latestAssistantMsg.id;
    } else {
      sceneReadyMsgIdRef.current = "__none__";
      weatherMsgRef.current = null;
    }
  }

  useEffect(() => {
    if (sceneRestoredRef.current || isMessagesLoading || !latestAssistantMsg?.content) return;
    // Wait for asset manifest before restoring audio (avoids invalid URI errors)
    if (!assetManifest) return;
    sceneRestoredRef.current = true;

    const savedBg = chatMeta.gameSceneBackground as string | undefined;
    const savedMusic = chatMeta.gameSceneMusic as string | undefined;
    const savedAmbient = chatMeta.gameSceneAmbient as string | undefined;
    const assetMap = scopedAssetMap;
    recentMusicHistoryRef.current = appendRecentMusic(
      normalizeRecentMusicHistory(chatMeta.gameRecentMusic),
      savedMusic,
    );
    recentSpotifyTrackHistoryRef.current = normalizeRecentSpotifyTrackHistory(chatMeta.gameRecentSpotifyTracks);

    // Always overwrite from chatMeta (source of truth on mount) — handles both
    // same-chat remount (store may already match) and different-chat mount.
    useGameAssetStore.getState().setCurrentBackground(savedBg ?? null);

    if (savedMusic && !useMusicDjPlayerMusic && assetMap?.[savedMusic]) {
      useGameAssetStore.getState().setCurrentMusic(savedMusic);
      // Play music — may be blocked by autoplay, audioManager queues retry on gesture
      if (audioManager.getState().musicTag !== savedMusic) {
        audioManager.playMusic(savedMusic, assetMap);
      }
    } else {
      useGameAssetStore.getState().setCurrentMusic(null);
    }

    if (savedAmbient && assetMap?.[savedAmbient]) {
      useGameAssetStore.getState().setCurrentAmbient(savedAmbient);
      if (audioManager.getState().ambientTag !== savedAmbient) {
        audioManager.playAmbient(savedAmbient, assetMap);
      }
    } else {
      useGameAssetStore.getState().setCurrentAmbient(null);
    }

    // Re-extract interactive tags (choices, QTE, encounters) from the latest message
    // so they survive unmount/remount and page refresh.
    if (isRestoredRef.current) {
      const tags = parseTurnTags(latestAssistantMsg.content);
      const suppressInteractiveCommands = interruptedInteractiveCommandKeysRef.current.has(
        interactiveCommandKey(activeChatId, latestAssistantMsg.id),
      );
      setActiveChoices(!suppressInteractiveCommands && tags.choices ? tags.choices : null);
      if (!suppressInteractiveCommands) {
        if (tags.qte && !hasQteResponseAfterMessage(latestAssistantMsg.id)) {
          setQueuedQte({ qte: tags.qte, messageId: latestAssistantMsg.id });
        }
        if (tags.combatEncounter && !hasCombatResultAfterMessage(latestAssistantMsg.id)) {
          setQueuedEncounter({ encounter: tags.combatEncounter, messageId: latestAssistantMsg.id });
        } else if (tags.stateChange === "combat" && !hasCombatResultAfterMessage(latestAssistantMsg.id)) {
          setQueuedCombatGeneration({ messageId: latestAssistantMsg.id, notify: true });
        }
      }
      lastProcessedMsgRef.current = latestAssistantTurnKey;
      // Clear restored flag so subsequent new messages are processed normally
      // by processSceneRef.current (which skips when isRestoredRef.current is true).
      isRestoredRef.current = false;
    }
  }, [
    activeChatId,
    isMessagesLoading,
    latestAssistantMsg?.content,
    latestAssistantMsg?.id,
    latestAssistantTurnKey,
    assetManifest,
    scopedAssetMap,
    chatMeta.gameSceneBackground,
    chatMeta.gameSceneMusic,
    chatMeta.gameRecentMusic,
    chatMeta.gameRecentSpotifyTracks,
    chatMeta.gameSceneAmbient,
    hasQteResponseAfterMessage,
    hasCombatResultAfterMessage,
    handlePartyChangeCommands,
    useMusicDjPlayerMusic,
    parseTurnTags,
  ]);

  // Restore party dialogue from the last [party-chat] message on page load
  useEffect(() => {
    if (partyDialogueRestoredRef.current || isMessagesLoading) return;
    partyDialogueRestoredRef.current = true;
    // Find the last assistant message that contains [party-chat] content
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]!;
      if ((msg.role === "assistant" || msg.role === "narrator") && msg.content.startsWith("[party-chat]")) {
        const raw = msg.content.replace(/^\[party-chat\]\n?/, "");
        const lines = parsePartyDialogue(raw);
        if (lines.length > 0) {
          setPartyDialogue(lines);
          setPartyChatMessageId(msg.id);
        }
        break;
      }
    }
  }, [isMessagesLoading, messages]);

  // Persist scene assets to chat metadata (debounced)
  const scenePersistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    // Subscribe to asset store changes and persist to chat metadata
    const unsub = useGameAssetStore.subscribe((state, prev) => {
      if (!sceneRestoredRef.current) return;
      if (
        state.currentBackground === prev.currentBackground &&
        state.currentMusic === prev.currentMusic &&
        state.currentAmbient === prev.currentAmbient
      )
        return;
      if (scenePersistTimer.current) clearTimeout(scenePersistTimer.current);
      scenePersistTimer.current = setTimeout(() => {
        const patch: Record<string, unknown> = {
          gameSceneBackground: state.currentBackground,
          gameSceneMusic: state.currentMusic,
          gameSceneAmbient: state.currentAmbient,
        };
        if (state.currentMusic !== prev.currentMusic) {
          recentMusicHistoryRef.current = appendRecentMusic(recentMusicHistoryRef.current, state.currentMusic);
          patch.gameRecentMusic = recentMusicHistoryRef.current;
        }
        api.patch(`/chats/${activeChatId}/metadata`, patch).catch(() => {
          // Best-effort: the next scene change saves again.
        });
      }, 1500);
    });
    return () => {
      unsub();
      // Flush any pending scene persist immediately on unmount
      if (scenePersistTimer.current) {
        clearTimeout(scenePersistTimer.current);
        const { currentBackground, currentMusic, currentAmbient } = useGameAssetStore.getState();
        api
          .patch(`/chats/${activeChatId}/metadata`, {
            gameSceneBackground: currentBackground,
            gameSceneMusic: currentMusic,
            gameSceneAmbient: currentAmbient,
            gameRecentMusic: recentMusicHistoryRef.current,
          })
          .catch(() => {
            // Unmounting: there is no screen left to tell.
          });
      }
    };
  }, [activeChatId]);

  const combatPersistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Latest snapshot stored in a ref so the cleanup path can flush it synchronously
  // when the effect re-runs (chat switch / unmount) — without this, a refresh inside
  // the 800 ms debounce window would silently drop the most recent state.
  const combatPendingSnapshotRef = useRef<{ chatId: string; snapshot: GameCombatStateSnapshot } | null>(null);
  // Shared helper used by restore validation, combat-end, and return-to-pre-combat-turn
  // so every path clears pending persistence before wiping stored combat state.
  const clearCombatSnapshot = useCallback((chatId: string | null) => {
    if (!chatId) return;
    closeCyaFight(chatId);
    if (combatPersistTimer.current) {
      clearTimeout(combatPersistTimer.current);
      combatPersistTimer.current = null;
    }
    combatPendingSnapshotRef.current = null;
    api.patch(`/chats/${chatId}/metadata`, { gameCombatState: null, gameTacticalCombatSnapshot: null }).catch(() => {
      // Best-effort, like the other combat saves here.
    });
  }, []);

  const combatRestoredChatIdRef = useRef<string | null>(null);
  // Reset before restoration: resetting afterward erased the restored encounter anchor and mechanics.
  useEffect(() => {
    setPendingMapMove(null);
    setViewedMapId(null);
    combatRestoredChatIdRef.current = null;
    setCombatStartMessageId(null);
    setQueuedCombatGeneration(null);
    // #5094: abandon any in-flight combat generation here — clear the lock so a fresh request isn't
    // blocked by it, and bump the request id so the old generation's stale completion can't re-queue
    // combat, apply state, or set an error against the reset combat state.
    combatGenerationInFlightRef.current = false;
    combatGenerationRequestIdRef.current += 1;
    combatStyleStartedMessageIdRef.current = null;
    setCombatGenerationPending(false);
    setCombatItemEffects([]);
    setCombatMechanics([]);
    setCombatDialogueCues([]);
  }, [activeChatId]);

  // Restore in-progress combat state from chat metadata on page load
  // Without this, refreshing during a fight drops the user back into prose narration even
  // though gameActiveState is still "combat", because the live party/enemy snapshot only
  // lived in component-local React state.
  // Scoped per-chat so switching to another chat in the same mounted GameSurface still
  // gets a chance to restore that chat's snapshot — a single boolean would permanently
  // skip restore after the first chat opened.
  useEffect(() => {
    if (isMessagesLoading) return;
    if (combatRestoredChatIdRef.current === activeChatId) return;
    const snapshot = chatMeta.gameCombatState as GameCombatStateSnapshot | null | undefined;
    combatRestoredChatIdRef.current = activeChatId;
    // A fight a registered style took over (#8109) saves only its pin and anchor; the style keeps
    // the rest itself.
    const styleOwnedFight = styleOwnedFightFromSnapshot(snapshot, activeChatId);
    if (styleOwnedFight) {
      // A style this client can no longer play leaves nothing to draw, so its save is stale.
      if (styleOwnedFight.style === null || chatMeta.gameActiveState !== "combat") {
        clearCombatSnapshot(activeChatId);
        return;
      }
      setCombatPinnedStyle(styleOwnedFight.style);
      setCombatStartMessageId(styleOwnedFight.startMessageId);
      useGameModeStore.getState().setGameState("combat");
      return;
    }
    if (!snapshot || !snapshot.party?.length || !snapshot.enemies?.length) return;
    if (chatMeta.gameActiveState !== "combat") {
      // Stale snapshot — combat ended but the metadata write didn't land. Clear it.
      clearCombatSnapshot(activeChatId);
      return;
    }
    // Runtime validation: the snapshot is JSON-deserialized from chat metadata that
    // may have been written by an older client whose `Combatant` schema differed.
    // The TypeScript `as Combatant[]` cast is erased at runtime, so without this
    // guard a stale snapshot with missing required fields would be accepted and
    // crash later in the render path. On invalid data, drop the snapshot entirely.
    const rawParty = Array.isArray(snapshot.party) ? snapshot.party : [];
    const rawEnemies = Array.isArray(snapshot.enemies) ? snapshot.enemies : [];
    if (!rawParty.every(isValidCombatant) || !rawEnemies.every(isValidCombatant)) {
      console.warn(
        "[game-surface] Discarding combat snapshot — failed Combatant schema validation. " +
          "Likely written by an older client version.",
      );
      clearCombatSnapshot(activeChatId);
      return;
    }
    setCombatParty(rawParty);
    setCombatEnemies(rawEnemies);
    setCombatItemEffects(Array.isArray(snapshot.itemEffects) ? snapshot.itemEffects : []);
    setCombatMechanics(Array.isArray(snapshot.mechanics) ? snapshot.mechanics : []);
    setCombatDialogueCues(Array.isArray(snapshot.dialogueCues) ? snapshot.dialogueCues : []);
    // Older saves did not pin a style per battle. Preserve an existing tactical
    // board before consulting the setting for the next encounter.
    const setup = chatMeta.gameSetupConfig as GameSetupConfig | undefined;
    const restoredCombatStyle: GameCombatStyle =
      // A pinned style this client no longer knows plays as classic, as it does live.
      snapshot.combatStyle
        ? resolveCombatStyle(snapshot.combatStyle)
        : chatMeta.gameTacticalCombatSnapshot
          ? "tactical"
          : resolveCombatStyle((chatMeta.gameCombatStyle as GameCombatStyle | undefined) ?? setup?.combatStyle);
    setCombatPinnedStyle(restoredCombatStyle);
    const restoredEnvironmentType =
      snapshot.sceneEnvironmentType ?? snapshot.styleNotes?.environmentType?.trim() ?? null;
    const restoredBattlefield = validateTacticalBattlefieldBrief(snapshot.battlefield ?? undefined);
    setCombatSceneMeta({
      environment: snapshot.sceneEnvironment ?? "",
      environmentType: restoredEnvironmentType || null,
      formation: snapshot.formation ?? null,
      battlefield: restoredBattlefield.ok ? (restoredBattlefield.brief ?? null) : null,
      // Invalid saved terrain must stop for explicit recovery, just like a bad GM brief.
      battlefieldError: restoredBattlefield.ok ? (snapshot.battlefieldError ?? null) : restoredBattlefield.error,
      styleNotes: snapshot.styleNotes ?? null,
    });
    if (snapshot.startMessageId) setCombatStartMessageId(snapshot.startMessageId);
    // #5161: restore the encounter tier so a mid-fight refresh doesn't swap
    // the boss theme for generic combat music. Older snapshots (no field)
    // fall back to the tier baked into the persisted current track, else
    // "common" — the tier branch must stay engaged during a live fight.
    setCombatMusicTier(
      normalizeMusicEnemyTier(snapshot.musicTier ?? null) ??
        normalizeMusicEnemyTier(
          typeof chatMeta.gameSceneMusic === "string"
            ? /^music:tier:([a-z]+):/.exec(chatMeta.gameSceneMusic)?.[1]
            : null,
        ) ??
        "common",
    );
    useGameModeStore.getState().setGameState("combat");
  }, [
    activeChatId,
    chatMeta.gameCombatState,
    chatMeta.gameActiveState,
    chatMeta.gameSceneMusic,
    chatMeta.gameCombatStyle,
    chatMeta.gameSetupConfig,
    chatMeta.gameTacticalCombatSnapshot,
    clearCombatSnapshot,
    isMessagesLoading,
  ]);

  // A loaded checkpoint puts another Choose Your Action fight on the screen, or none.
  useEffect(() => {
    const chatId = activeChatId;
    if (!chatId) return;
    let gone = false;
    let loads = 0;
    let was = false;
    const loaded = () => {
      const load = ++loads;
      // Kept over a second load that comes before the first was read.
      was ||= useCyaFightStore.getState().open?.chatId === chatId;
      closeCyaFight(chatId);
      combatStyleStartedMessageIdRef.current = null;
      // Only the last load counts, and a read that failed is tried again: nothing else opens the fight.
      const read = async (tries: number): Promise<{ metadata: unknown } | null> => {
        try {
          return await api.get<{ metadata: unknown }>(`/chats/${encodeURIComponent(chatId)}`);
        } catch (error) {
          if (gone || load !== loads) return null;
          if (tries <= 1) throw error;
          await new Promise((resolve) => setTimeout(resolve, 1500));
          return read(tries - 1);
        }
      };
      void read(5)
        .then((chat) => {
          if (!chat || gone || load !== loads) return;
          const meta = parseMessageExtraRecord(chat.metadata);
          const snapshot = meta.gameCombatState as GameCombatStateSnapshot | null | undefined;
          if (meta.gameActiveState === "combat" && snapshot?.combatStyle === "cya") {
            // The battle that was on before is over, and is not saved over this one.
            if (combatPersistTimer.current) clearTimeout(combatPersistTimer.current);
            combatPersistTimer.current = null;
            combatPendingSnapshotRef.current = null;
            setCombatParty(null);
            setCombatEnemies(null);
            was = false;
            styleOwnedFightFromSnapshot(snapshot, chatId);
            setCombatPinnedStyle("cya");
            setCombatStartMessageId(snapshot.startMessageId);
            useGameModeStore.getState().setGameState("combat");
          } else if (was) {
            was = false;
            setCombatPinnedStyle(null);
            setCombatStartMessageId(null);
            useGameModeStore
              .getState()
              .setGameState((meta.gameActiveState as GameActiveState | undefined) ?? "exploration");
          }
        })
        .catch((error) => console.error("[game-surface] the loaded checkpoint could not be read", error));
    };
    window.addEventListener(GAME_CHECKPOINT_LOADED_EVENT, loaded);
    return () => {
      gone = true;
      window.removeEventListener(GAME_CHECKPOINT_LOADED_EVENT, loaded);
    };
  }, [activeChatId]);

  // Persist live combat snapshot to chat metadata (debounced)
  // Mirrors the scene-asset persistence above but only fires while combat is active.
  // The snapshot doesn't include per-round transient state (animations, log entries) —
  // those reset on restore and combat resumes from the start of the round.
  useEffect(() => {
    if (combatRestoredChatIdRef.current !== activeChatId) return;
    if (!combatParty || !combatEnemies || gameState !== "combat") return;
    if (combatPersistTimer.current) clearTimeout(combatPersistTimer.current);
    const snapshot: GameCombatStateSnapshot = {
      party: combatParty,
      enemies: combatEnemies,
      itemEffects: combatItemEffects,
      mechanics: combatMechanics,
      dialogueCues: combatDialogueCues,
      startMessageId: combatStartMessageId,
      musicTier: combatMusicTier,
      combatStyle: combatPinnedStyle,
      sceneEnvironment: combatSceneMeta?.environment ?? null,
      sceneEnvironmentType: combatSceneMeta?.environmentType ?? null,
      formation: combatSceneMeta?.formation ?? null,
      battlefield: combatSceneMeta?.battlefield ?? null,
      battlefieldError: combatSceneMeta?.battlefieldError ?? null,
      styleNotes: combatSceneMeta?.styleNotes ?? null,
    };
    combatPendingSnapshotRef.current = { chatId: activeChatId, snapshot };
    combatPersistTimer.current = setTimeout(() => {
      // Log on failure: this is the active-gameplay persist path, NOT the unmount
      // keepalive flush below or the lifecycle wipes in `clearCombatSnapshot`. A
      // silent failure here means the user keeps fighting believing state is saved,
      // then loses progress on refresh — the operator needs to see this in console.
      api
        .patch(`/chats/${activeChatId}/metadata`, { gameCombatState: snapshot })
        .catch((err) => console.error("[game-surface] combat snapshot persist failed", err));
      combatPendingSnapshotRef.current = null;
      combatPersistTimer.current = null;
    }, 800);
    return () => {
      if (combatPersistTimer.current) {
        clearTimeout(combatPersistTimer.current);
        combatPersistTimer.current = null;
      }
      // Flush the latest pending snapshot synchronously so an unmount or chat switch
      // during the 800 ms debounce window doesn't lose the most recent combat state.
      // `keepalive` lets the request survive a hard refresh / tab close — without it,
      // browsers will cancel an in-flight PATCH the moment the page begins unloading,
      // which is exactly the scenario this feature is meant to protect.
      const pending = combatPendingSnapshotRef.current;
      if (pending) {
        api
          .patch(`/chats/${pending.chatId}/metadata`, { gameCombatState: pending.snapshot }, { keepalive: true })
          .catch(() => {
            // Unmounting or unloading: there is no screen left to tell.
          });
        combatPendingSnapshotRef.current = null;
      }
    };
  }, [
    activeChatId,
    combatMusicTier,
    combatPinnedStyle,
    combatParty,
    combatEnemies,
    combatItemEffects,
    combatMechanics,
    combatDialogueCues,
    combatSceneMeta,
    combatStartMessageId,
    gameState,
  ]);

  // Self-heal stale "user" persona name in restored combat state
  //
  // A snapshot from an older version can hold the player combatant's name as the literal fallback
  // "user" / "User". Rename the combatant in place: the existing persist effect then writes the
  // corrected snapshot back, so this runs once per stale battle.
  useEffect(() => {
    if (!combatParty || !personaInfo?.name) return;
    let changed = false;
    const corrected = combatParty.map((combatant) => {
      if (
        combatant.side === "player" &&
        combatant.id.startsWith("generated-party-") &&
        /^user$/i.test(combatant.name)
      ) {
        changed = true;
        return {
          ...combatant,
          name: personaInfo.name,
          sprite: combatant.sprite ?? resolveCombatIconUrl(personaInfo.combatIcon, personaInfo.avatarUrl) ?? undefined,
        };
      }
      return combatant;
    });
    if (changed) setCombatParty(corrected);
  }, [combatParty, personaInfo?.name, personaInfo?.avatarUrl, personaInfo?.combatIcon]);

  // Persist narration segment index (localStorage for instant reads + server for durability)
  const segmentStorageKey = `narration-idx:${activeChatId}`;
  const segmentPersistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const narrationProgressMessageId = latestAssistantTurnKey;
  const handleSegmentChange = useCallback(
    (index: number) => {
      writeStoredJson(segmentStorageKey, {
        index,
        messageId: narrationProgressMessageId,
      } satisfies StoredNarrationProgress);
      if (segmentPersistTimer.current) clearTimeout(segmentPersistTimer.current);
      segmentPersistTimer.current = setTimeout(() => {
        api
          .patch(`/chats/${activeChatId}/metadata`, {
            gameNarrationIndex: index,
            gameNarrationMessageId: narrationProgressMessageId,
          })
          .catch(() => {
            // This browser keeps the place too (segmentStorageKey).
          });
      }, 500);
    },
    [activeChatId, narrationProgressMessageId, segmentStorageKey],
  );
  useEffect(() => {
    return () => {
      // Flush any pending segment index persist immediately on unmount
      if (segmentPersistTimer.current) {
        clearTimeout(segmentPersistTimer.current);
        const saved = parseStoredNarrationProgress(readStoredText(segmentStorageKey));
        if (saved) {
          api
            .patch(`/chats/${activeChatId}/metadata`, {
              gameNarrationIndex: saved.index,
              gameNarrationMessageId: saved.messageId,
            })
            .catch(() => {
              // This browser keeps the place too (segmentStorageKey).
            });
        }
      }
    };
  }, [activeChatId, segmentStorageKey]);

  // Read the saved narration index for restore — prefer localStorage (fast, survives
  // browser restarts) for instant restore, fall back to server metadata.
  const restoredNarrationState = useMemo(() => {
    const saved = parseStoredNarrationProgress(readStoredText(segmentStorageKey));
    if (saved && narrationProgressMatchesTurn(saved.messageId, latestAssistantMsg)) {
      return { index: saved.index, hasStoredPosition: true };
    }
    // Fall back to server-persisted metadata (survives browser restarts)
    const serverIdx = chatMeta.gameNarrationIndex;
    const serverMessageId =
      typeof chatMeta.gameNarrationMessageId === "string" ? chatMeta.gameNarrationMessageId : null;
    if (
      narrationProgressMatchesTurn(serverMessageId, latestAssistantMsg) &&
      typeof serverIdx === "number" &&
      Number.isFinite(serverIdx) &&
      serverIdx >= 0
    ) {
      return { index: serverIdx, hasStoredPosition: true };
    }
    return { index: 0, hasStoredPosition: false };
  }, [segmentStorageKey, latestAssistantMsg, chatMeta.gameNarrationIndex, chatMeta.gameNarrationMessageId]);

  const restoredSegmentIndex = restoredNarrationState.index;
  useEffect(() => {
    setActiveStoryboardSegmentIndex(latestAssistantMsg?.id ? restoredSegmentIndex : null);
    autoStoryboardGenerationKeyRef.current = null;
  }, [latestAssistantMsg?.id, latestAssistantSwipeIndex, restoredSegmentIndex]);

  // Check if async scene preparation exists (sidecar or connection-based scene model)
  const hasAsyncScenePrep = useMemo(() => {
    if (!sceneAnalysisEnabled) return false;
    const useSidecar = sidecarConfig.useForGameScene && sidecarReady;
    const setupCfg = chatMeta.gameSetupConfig as Record<string, unknown> | null;
    const sceneConnId = (chatMeta.gameSceneConnectionId as string) || (setupCfg?.sceneConnectionId as string) || null;
    return useSidecar || !!sceneConnId;
  }, [
    sceneAnalysisEnabled,
    sidecarConfig.useForGameScene,
    sidecarReady,
    chatMeta.gameSetupConfig,
    chatMeta.gameSceneConnectionId,
  ]);

  // True when latest message needs scene effects that haven't been applied yet
  const scenePreparing =
    hasAsyncScenePrep &&
    !isStreaming &&
    latestAssistantMsg != null &&
    !latestAssistantDirectAddressMode &&
    sceneReadyMsgIdRef.current !== latestAssistantMsg.id &&
    !sceneAnalysisFailed;

  // Show retry/skip buttons only after being stuck for 15 seconds (avoid showing during normal processing)
  const sceneProcessed = latestAssistantMsg == null || sceneReadyMsgIdRef.current === latestAssistantMsg?.id;
  useEffect(() => {
    // Reset whenever scene processing completes or streaming starts
    if (sceneProcessed || isStreaming) {
      setSceneStuckVisible(false);
      return;
    }
    // Only start timer when content is present and streaming is done
    if (!latestAssistantMsg?.content) return;
    const timer = setTimeout(() => setSceneStuckVisible(true), 15_000);
    return () => clearTimeout(timer);
  }, [sceneProcessed, isStreaming, latestAssistantMsg?.content]);

  useEffect(() => {
    if (!latestAssistantMsg?.content || isStreaming) return;
    if (latestAssistantDirectAddressMode) return;
    if (hostedRoom || weatherMsgRef.current === latestAssistantMsg.id) return;
    const action = resolveMessageWeatherAction(gameState, latestAssistantMsg.content);
    if (!action) return;
    weatherMsgRef.current = latestAssistantMsg.id;
    updateWeather.mutate({ chatId: activeChatId, action, location: gameSnapshot?.location ?? "" });
  }, [
    latestAssistantMsg?.content,
    latestAssistantMsg?.id,
    latestAssistantDirectAddressMode,
    isStreaming,
    activeChatId,
    hostedRoom,
    updateWeather,
    gameState,
    gameSnapshot?.location,
  ]);

  // Scene processing: fires once when streaming ends for a new message
  // Uses a Zustand subscription to detect isStreaming going false, which is
  // immune to React effect timing / dependency issues.
  const processSceneRef = useRef<(() => void) | null>(null);
  // Render-fresh handle for the skip button (#5161): the memoized skipSceneAnalysis would otherwise
  // keep the first render's applyInlineTags and score context music with no location or tier.
  const applyInlineTagsRef = useRef<typeof applyInlineTags | null>(null);

  // Keep the processing function fresh on every render so it captures current closure values
  processSceneRef.current = () => {
    // Read from ref, NOT closure — the Zustand subscription fires before React re-renders
    const msg = latestAssistantMsgRef.current;
    if (!msg?.content) {
      console.warn("[scene-process] No message content yet, skipping");
      return;
    }
    const turnKey = narrationTurnKey(msg);
    if (lastProcessedMsgRef.current === turnKey) return;
    if (isRestoredRef.current) {
      lastProcessedMsgRef.current = turnKey;
      return;
    }

    const assets = getScopedAssetMap();
    // With Match assets by meaning on, the server matches this turn's asset requests before they apply (#10013).
    const assetMatches = prefetchAssetMatches(assetMatchRequests([parseGmTags(msg.content)]), assets);
    if (assetMatches) {
      void assetMatches.finally(() => processSceneRef.current?.());
      return;
    }

    console.warn("[scene-process] FIRING for message:", msg.id, "| assets:", !!assets);
    lastProcessedMsgRef.current = turnKey;
    setNarrationDoneTurnKey(null);
    setActiveChoices(null);
    setSceneAnalysisFailed(false);
    setPartyDialogue([]);
    setPartyChatMessageId(null);
    if (hostedRoom) setActiveQte(null);
    setQueuedQte(null);
    setQueuedEncounter(null);
    setQueuedCombatGeneration(null);
    setPreparedCombatState(null);
    setCombatGenerationError(null);
    setCombatItemEffects([]);
    setCombatMechanics([]);
    setCombatDialogueCues([]);
    setPendingSegmentEffects([]);
    setPendingInventorySegmentUpdates([]);
    appliedSegmentsRef.current = new Set();
    // A new turn's inventory is announced afresh: a segment told last turn would otherwise keep this
    // turn's buys and refusals at the same segment silent.
    appliedInventorySegmentsRef.current = new Set();
    // Cancel any pending segment persist timer to prevent it from overwriting our reset
    if (segmentPersistTimer.current) {
      clearTimeout(segmentPersistTimer.current);
      segmentPersistTimer.current = null;
    }
    // Reset persisted narration progress for the new message so reloads cannot
    // inherit the previous turn's saved segment index.
    writeStoredJson(segmentStorageKey, { index: 0, messageId: turnKey } satisfies StoredNarrationProgress);
    api
      .patch(`/chats/${activeChatId}/metadata`, { gameNarrationIndex: 0, gameNarrationMessageId: turnKey })
      .catch(() => {
        // This browser keeps the reset too (segmentStorageKey).
      });

    const tags = parseTurnTags(msg.content);
    const directAddressMode = latestAssistantDirectAddressMode;
    const suppressInteractiveCommands = interruptedInteractiveCommandKeysRef.current.has(
      interactiveCommandKey(activeChatId, msg.id),
    );
    const sceneAnalysisState: GameActiveState =
      tags.combatEncounter || tags.stateChange === "combat"
        ? "combat"
        : tags.stateChange === "exploration" || tags.stateChange === "dialogue" || tags.stateChange === "travel_rest"
          ? tags.stateChange
          : gameState;
    const useSidecar = sceneAnalysisEnabled && sidecarConfig.useForGameScene && sidecarReady;
    const setupConfig = chatMeta.gameSetupConfig as Record<string, unknown> | null;
    const sceneConnId = sceneAnalysisEnabled
      ? (chatMeta.gameSceneConnectionId as string) || (setupConfig?.sceneConnectionId as string) || null
      : null;

    // Inline directions can come from the GM model; sidecar scene analysis can
    // also return cinematic directions for the fully generated turn.
    if (tags.directions.length > 0) {
      playDirections(tags.directions);
    }

    // Combat starts are declared by the GM with [state: combat]. Legacy
    // [combat: ...] payloads still seed directly for old saves/presets; new
    // turns call the combat JSON generator after the narrated turn is read.
    if (!suppressInteractiveCommands) {
      if (tags.combatEncounter) {
        setQueuedEncounter({ encounter: tags.combatEncounter, messageId: msg.id });
      } else if (tags.stateChange === "combat") {
        setQueuedCombatGeneration({ messageId: msg.id, notify: true });
      }
    }

    // Preserve reading order, including the legacy endpoint fallback. A late
    // fallback from another chat or swipe must never append to the new queue.
    setPendingSkillChecks([]);
    // One-request dice: the sighted pool's client gate (#6215)
    //
    // This fallback rolls a fresh d20 through POST /game/skill-check for every check tag a freshly
    // read turn still owes. With the pool on it must not: rolling an overflowed check live would
    // bypass the pool's ordering and never-reuse rules, and overflowing the allotment would become
    // a way for the Game Master to get a roll the pool did not contain. The sparse tag stays as it
    // is, and the outcome is narrated at the start of the next turn.
    const poolModeActive = chatMeta.gameOneRequestDice !== false && chatMeta.gameDicePoolMode === true;
    void (async () => {
      for (const sc of tags.skillChecks) {
        try {
          const result =
            sc.resolvedResult ??
            // A check the Engine settled as not attempted untrained is owed nothing, and one with no
            // difficulty (a push that found nothing to push, 1.826) has nothing to be rolled against.
            (!hostedRoom &&
            isEngineRollableSkillCheckTag(sc) &&
            !sc.reason &&
            !poolModeActive &&
            !sc.push &&
            (sc.dc !== undefined || !!sc.difficulty)
              ? (
                  await skillCheck.mutateAsync({
                    chatId: activeChatId,
                    skill: sc.skill,
                    dc: sc.dc,
                    advantage: sc.advantage,
                    disadvantage: sc.disadvantage,
                    preRolledD20: sc.preRolledD20,
                    who: sc.who,
                    withAbility: sc.withAbility,
                    ...(sc.purpose ? { purpose: sc.purpose } : {}),
                    // Only a whole number in the endpoint's range is worth sending: anything else
                    // means "use the ruleset's own", which is what leaving it out says.
                    threshold:
                      Number.isInteger(sc.threshold) && sc.threshold! >= 1 && sc.threshold! <= 1000
                        ? sc.threshold
                        : undefined,
                    bonusDice:
                      Number.isInteger(sc.bonusDice) && Math.abs(sc.bonusDice!) <= 20 ? sc.bonusDice : undefined,
                    // A step named in place of dc, and the faces a pool check moved, on the same terms.
                    difficulty: sc.difficulty,
                    explode:
                      Number.isInteger(sc.explode) && sc.explode! >= 2 && sc.explode! <= 1000 ? sc.explode : undefined,
                    double:
                      Number.isInteger(sc.double) && sc.double! >= 2 && sc.double! <= 1000 ? sc.double : undefined,
                    reroll: sc.reroll,
                    ...(sc.plot ? { plot: true } : {}),
                    shift: sc.shift,
                    hunger: Number.isInteger(sc.hunger) && sc.hunger! >= 0 && sc.hunger! <= 100 ? sc.hunger : undefined,
                    gear: Number.isInteger(sc.gear) && sc.gear! >= 0 && sc.gear! <= 100 ? sc.gear : undefined,
                    messageId: msg.id,
                  })
                ).result
              : null);
          if (lastProcessedMsgRef.current !== turnKey || useChatStore.getState().activeChatId !== activeChatId) return;
          if (result) setPendingSkillChecks((pending) => [...pending, result]);
        } catch (err) {
          console.error("[game/skill-check] Could not resolve check", err);
        }
      }
    })();

    // Element attacks — show reaction popup for first element_attack tag
    if (tags.elementAttacks.length > 0) {
      const ea = tags.elementAttacks[0]!;
      // Only the names on this popup; the id itself goes to the fight below and stays as the model wrote it.
      const element =
        !gameKit?.elements && Object.hasOwn(CLASSIC_ELEMENT_NAME_KEYS, ea.element)
          ? t(CLASSIC_ELEMENT_NAME_KEYS[ea.element]!)
          : ea.element;
      setPendingReaction({
        reaction: t("ui.game.gamesurfacecomponent.elementStrike", {
          element: element.charAt(0).toUpperCase() + element.slice(1),
        }),
        description: t("ui.game.gamesurfacecomponent.elementStrikeDescription", {
          element,
          target: ea.target,
        }),
        damageMultiplier: 1,
        attackerName: t("ui.game.gamesurfacecomponent.playerName"),
        defenderName: ea.target,
        element: ea.element,
      });
      const canApplyToActiveCombat = gameState === "combat" && !!combatParty && !!combatEnemies;
      if (canApplyToActiveCombat && !appliedCombatElementMessageIdsRef.current.has(msg.id)) {
        const applied = applyElementAttackTagsToCombatants(
          combatParty,
          combatEnemies,
          tags.elementAttacks,
          gameElements,
        );
        if (applied.appliedCount > 0) {
          setCombatParty(applied.party);
          setCombatEnemies(applied.enemies);
        }
        appliedCombatElementMessageIdsRef.current.add(msg.id);
      }
    }

    if (tags.combatStatuses.length > 0) {
      const canApplyToActiveCombat = gameState === "combat" && !!combatParty && !!combatEnemies;
      if (canApplyToActiveCombat) {
        if (!appliedCombatStatusMessageIdsRef.current.has(msg.id)) {
          const applied = applyCombatStatusTagsToCombatants(combatParty, combatEnemies, tags.combatStatuses);
          if (applied.appliedCount > 0) {
            setCombatParty(applied.party);
            setCombatEnemies(applied.enemies);
          }
          appliedCombatStatusMessageIdsRef.current.add(msg.id);
        }
      } else if (
        !suppressInteractiveCommands &&
        (tags.combatEncounter || tags.stateChange === "combat" || gameState === "combat")
      ) {
        setQueuedCombatStatuses({ statuses: tags.combatStatuses, messageId: msg.id });
      }
    }

    // QTE tags always from the main model
    if (!suppressInteractiveCommands && tags.qte && !hasQteResponseAfterMessage(msg.id)) {
      setQueuedQte({ qte: tags.qte, messageId: msg.id });
    }

    // Choice tags always from the main model (must be set before scene branching
    // so they appear regardless of sidecar / connection / inline path)
    if (!suppressInteractiveCommands && tags.choices) {
      setActiveChoices(tags.choices);
    }

    // Scene wrap-up: handle bg, music, sfx, ambient, widgets, state changes
    // In a room the server committed widgets, state, reputation and party changes once for the round.
    // Replaying them on each host tab would award the same effects again.
    let nextWidgetState: HudWidget[] | null = null;
    for (const wu of hostedRoom ? [] : tags.widgetUpdates) {
      nextWidgetState = applyWidgetUpdate(wu);
    }
    if (nextWidgetState) {
      syncHudWidgetsToChatCache(nextWidgetState);
    }

    // State change tags always come from the GM model — transition via server so
    // the new state is validated, persisted to chatMeta (survives refetch/refresh),
    // and triggers side effects (combat checkpoint, OOC influence).
    if (!hostedRoom && tags.stateChange) {
      const next = sceneAnalysisState;
      const deferCombatTransition = next === "combat";
      if (deferCombatTransition) {
        // Combat starts after the narrated turn is fully read; either the
        // legacy queued encounter or the generated combat JSON effect performs
        // the transition when it can mount a ready combat UI.
      } else {
        // Optimistic local update so the map icon flips immediately
        useGameModeStore.getState().setGameState(next);
        transitionGameState.mutate({ chatId: activeChatId, newState: next });
      }
    }

    // Sheet changes the Engine refused. The narration can still read as though the spend
    // happened, so the player is told once per turn what did not take effect.
    const refusedSheetCommands = describeRefusedSheetCommands(msg.content, localizeUi);
    if (refusedSheetCommands) toast.warning(refusedSheetCommands);
    // One message for all of them, dismissed on time even with a pointer resting on it.
    const wounds = describeSheetWounds(msg.content, localizeUi).slice(0, 6);
    if (wounds.length) {
      const shown = toast.info(wounds.join("\n"), { duration: 9000, className: "whitespace-pre-line" });
      window.setTimeout(() => toast.dismiss(shown), 10_000);
    }

    // NPC reputation actions from inline [reputation:] tags
    if (!hostedRoom && tags.reputationActions.length > 0) {
      const repActions = tags.reputationActions.map((ra) => ({
        npcId: ra.id ?? ra.npcName,
        npcName: ra.npcName,
        action: ra.action,
        impact: ra.impact,
        reason: ra.reason,
      }));
      _updateReputation.mutate({ chatId: activeChatId, actions: repActions });
    }

    // Inventory updates — announced when the relevant segment is reached, not at turn start. The
    // server applied them when it saved the reply.
    if (tags.inventoryUpdates.length > 0) {
      const timedInventoryUpdates = parseSegmentInventoryUpdates(msg.content);
      if (timedInventoryUpdates.length > 0) {
        setPendingInventorySegmentUpdates(timedInventoryUpdates);
      } else if (!tags.cleanContent.trim()) {
        announceInventoryUpdates(tags.inventoryUpdates);
      } else {
        setPendingInventorySegmentUpdates(tags.inventoryUpdates.map((update) => ({ segment: 0, update })));
      }
    }

    if (!hostedRoom && tags.partyChanges.length > 0) {
      handlePartyChangeCommands(msg.id, tags.partyChanges);
    }

    // A room player brought into an MRPG game under way at the level the Game Master gave them.
    for (const join of hostedRoom ? [] : tags.mrpgJoins) {
      const name = join.characterName.trim();
      const commandKey = `${msg.id}:mrpg_join:${normalizeTextForMatch(name)}`;
      if (!name || processedPartyChangeCommandsRef.current.has(commandKey)) continue;
      processedPartyChangeCommandsRef.current.add(commandKey);
      void api
        .post("/game/marinara/join", {
          chatId: activeChatId,
          name,
          ...(join.level ? { level: join.level } : {}),
          ...(join.growths ? { growths: join.growths } : {}),
          ...(join.stats ? { stats: join.stats } : {}),
          ...(join.sister ? { sister: join.sister } : {}),
        })
        .then(() => queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) }))
        .catch((error: unknown) => {
          console.warn("[mrpg_join] not applied:", error);
          // A refusal (409: they already have their level, no such member, not an MRPG game) is the answer.
          if (error instanceof ApiError && error.status === 409) return;
          // A failure: let a later pass over this message try again, and tell the player.
          processedPartyChangeCommandsRef.current.delete(commandKey);
          toast.error(localizeUi("ui.game.gamesurfacecomponent.mrpgJoinFailed", { name }));
        });
    }

    if (directAddressMode) {
      console.warn("[scene-wrapup] skipping scene analysis for direct %s address", directAddressMode);
      markSceneReady(msg.id);
      return;
    }

    console.warn("[scene-wrapup] path:", useSidecar ? "sidecar" : sceneConnId ? "connection" : "inline-only");
    // Only send assets the LLM actually picks from: backgrounds (capped 50) and SFX (capped 50).
    // Music and ambient are handled by deterministic server-side scoring — not sent.
    const assetKeys = Object.keys(assets ?? {});
    const bgTags = sampleTags(getSceneBackgroundTags(assetKeys), 50);
    const sfxTags = sampleTags(
      assetKeys.filter((k) => k.startsWith("sfx:")),
      50,
    );
    const sceneContext = {
      currentState: sceneAnalysisState,
      turnNumber: Math.max(1, assistantTurnCount),
      availableBackgrounds: bgTags,
      availableSfx: generateGameSoundEffects ? [] : sfxTags,
      generateSoundEffects: generateGameSoundEffects,
      generateMusic: generateGameMusic,
      activeWidgets: hudWidgets,
      trackedNpcs: npcs,
      characterNames: sceneWrapCharacterNames,
      currentBackground: currentBackground,
      currentMusic: useGameAssetStore.getState().currentMusic,
      recentMusic: recentMusicHistoryRef.current,
      useSpotifyMusic: useSpotifyGameMusic,
      availableSpotifyTracks: [] as SceneSpotifyTrackCandidate[],
      currentSpotifyTrack: recentSpotifyTrackHistoryRef.current[0] ?? null,
      recentSpotifyTracks: recentSpotifyTrackHistoryRef.current,
      currentAmbient: useGameAssetStore.getState().currentAmbient,
      currentLocation: gameSnapshot?.location ?? null,
      enemyTier: combatMusicTier,
      currentWeather: gameSnapshot?.weather ?? null,
      currentTimeOfDay: gameSnapshot?.time ?? metaTime ?? null,
      genre: ((chatMeta.gameSetupConfig as Record<string, unknown> | undefined)?.genre as string | undefined) ?? null,
      artFamily: artFamilyRef.current ?? null,
      setting:
        ((chatMeta.gameSetupConfig as Record<string, unknown> | undefined)?.setting as string | undefined) ?? null,
      worldOverview: (chatMeta.gameWorldOverview as string | undefined) ?? null,
      canGenerateBackgrounds: gameBackgroundAutoGenerationEnabled,
      canGenerateIllustrations: gameImageAutoGenerationEnabled,
      artStylePrompt:
        resolveGameSetupArtStylePrompt(chatMeta.gameSetupConfig as Record<string, unknown> | undefined) || null,
      imagePromptInstructions:
        typeof chatMeta.gameImagePromptInstructions === "string" ? chatMeta.gameImagePromptInstructions : null,
    };

    const runSceneAnalysis = (analysisContext: typeof sceneContext) => {
      if (sceneAnalysisTimeoutRef.current) {
        clearTimeout(sceneAnalysisTimeoutRef.current);
        sceneAnalysisTimeoutRef.current = null;
      }

      const onComplete = () => {
        if (sceneAnalysisTimeoutRef.current) {
          clearTimeout(sceneAnalysisTimeoutRef.current);
          sceneAnalysisTimeoutRef.current = null;
        }
      };

      if (useSidecar) {
        sceneAnalysis.mutate(
          {
            ownerChatId: activeChatId,
            narration: tags.cleanContent,
            context: analysisContext,
          },
          {
            onSuccess: (r) => {
              onComplete();
              applySceneResult(r, msg);
            },
            onError: () => {
              onComplete();
              setSceneAnalysisFailed(true);
              applyInlineTags(tags, assets, msg);
              if (sceneReadyMsgIdRef.current !== msg.id) {
                sceneReadyMsgIdRef.current = msg.id;
                setSceneReadyTick((t) => t + 1);
              }
            },
          },
        );
      } else if (sceneConnId) {
        sceneAnalysis.mutate(
          {
            chatId: activeChatId,
            connectionId: sceneConnId || undefined,
            narration: tags.cleanContent,
            context: analysisContext,
          },
          {
            onSuccess: (r) => {
              onComplete();
              applySceneResult(r, msg);
            },
            onError: (err) => {
              onComplete();
              console.warn("[scene-wrapup] scene-wrap failed:", err);
              setSceneAnalysisFailed(true);
              applyInlineTags(tags, assets, msg);
              if (sceneReadyMsgIdRef.current !== msg.id) {
                sceneReadyMsgIdRef.current = msg.id;
                setSceneReadyTick((t) => t + 1);
              }
            },
          },
        );
      } else {
        // No scene model at all: parse inline tags from the main model
        if (useSpotifyGameMusic) {
          void fetchSpotifySceneCandidates(tags.cleanContent, analysisContext).then((availableSpotifyTracks) => {
            const fallback = availableSpotifyTracks[0];
            if (!fallback) return;
            void playSpotifySceneTrack({
              uri: fallback.uri,
              name: fallback.name,
              artist: fallback.artist,
              album: fallback.album ?? null,
            });
          });
        }
        applyInlineTags(tags, assets, msg);
        return;
      }

      // Safety timeout: if neither onSuccess nor onError fires within 120s, auto-fail.
      // Generous because scene-wrap may still generate a background image inline.
      sceneAnalysisTimeoutRef.current = setTimeout(() => {
        sceneAnalysisTimeoutRef.current = null;
        if (sceneReadyMsgIdRef.current !== msg.id) {
          console.warn("[scene-wrapup] Scene analysis timed out after 120s, falling back to inline tags");
          setSceneAnalysisFailed(true);
          applyInlineTags(tags, assets, msg);
          if (sceneReadyMsgIdRef.current !== msg.id) {
            sceneReadyMsgIdRef.current = msg.id;
            setSceneReadyTick((t) => t + 1);
          }
        }
      }, 120_000);
    };

    if (useSpotifyGameMusic && (useSidecar || sceneConnId)) {
      void fetchSpotifySceneCandidates(tags.cleanContent, sceneContext).then((availableSpotifyTracks) => {
        const fallback = availableSpotifyTracks[0];
        if (!fallback) return;
        void playSpotifySceneTrack({
          uri: fallback.uri,
          name: fallback.name,
          artist: fallback.artist,
          album: fallback.album ?? null,
        });
      });
    }

    // #5161: make sure this area has its persistent theme in the library. Every scene route passes
    // here (sidecar, scene connection, inline-only and the error/timeout fallbacks), so the area's
    // theme does not depend on the route. The next scoring pass picks the track up.
    if (!useMusicDjPlayerMusic && gameSnapshot?.location) {
      const areaSlug = musicAreaSlug(gameSnapshot.location);
      if (areaSlug) {
        const setup = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
        ensureContextMusicTrack(
          "area",
          areaSlug,
          buildAreaMusicPrompt(gameSnapshot.location, {
            genre: (setup?.genre as string | undefined) ?? null,
            setting: (setup?.setting as string | undefined) ?? null,
            timeOfDay: gameSnapshot?.time ?? metaTime ?? null,
          }),
        );
      }
    }

    runSceneAnalysis(sceneContext);
  };

  function applyInlineTags(
    gmTags: ReturnType<typeof parseGmTags>,
    assetMap: any,
    msg: { id: string; content?: string | null },
  ) {
    const sceneAnalysisState: GameActiveState =
      gmTags.combatEncounter || gmTags.stateChange === "combat"
        ? "combat"
        : gmTags.stateChange === "exploration" ||
            gmTags.stateChange === "dialogue" ||
            gmTags.stateChange === "travel_rest"
          ? gmTags.stateChange
          : gameState;
    // Music is handled by the rule engine, not the GM's inline [music:] tag
    const musicTags = Object.keys(assetMap ?? {}).filter((k) => k.startsWith("music:"));
    const scoredMusic = scoreMusic({
      state: sceneAnalysisState,
      weather: gameSnapshot?.weather ?? null,
      timeOfDay: gameSnapshot?.time ?? metaTime ?? null,
      musicIntensity:
        sceneAnalysisState === "combat" ? "intense" : sceneAnalysisState === "travel_rest" ? "calm" : null,
      locationSlug: musicAreaSlug(gameSnapshot?.location ?? null),
      enemyTier: sceneAnalysisState === "combat" ? combatMusicTier : null,
      currentMusic: useGameAssetStore.getState().currentMusic,
      recentMusic: recentMusicHistoryRef.current,
      availableMusic: musicTags,
      family: artFamilyRef.current,
    });
    if (scoredMusic && !useMusicDjPlayerMusic) {
      audioManager.playMusic(scoredMusic, assetMap);
      useGameAssetStore.getState().setCurrentMusic(scoredMusic);
    }
    for (const sfx of gmTags.sfx) {
      const resolved = resolveAssetTag(sfx, "sfx", assetMap);
      audioManager.playSfx(resolved, assetMap);
    }
    // Ambient is handled by the rule engine, not the GM's inline [ambient:] tag
    const ambientTags = Object.keys(assetMap ?? {}).filter((k) => k.startsWith("ambient:"));
    const scoredAmbient = scoreAmbient({
      state: sceneAnalysisState,
      weather: gameSnapshot?.weather ?? null,
      timeOfDay: gameSnapshot?.time ?? metaTime ?? null,
      currentAmbient: useGameAssetStore.getState().currentAmbient,
      availableAmbient: ambientTags,
      background: useGameAssetStore.getState().currentBackground,
    });
    if (scoredAmbient) {
      audioManager.playAmbient(scoredAmbient, assetMap);
      useGameAssetStore.getState().setCurrentAmbient(scoredAmbient);
    }
    if (gmTags.background) {
      const resolved = resolveAssetTag(gmTags.background, "backgrounds", assetMap);
      useGameAssetStore.getState().setCurrentBackground(resolved);
    } else if (!useGameAssetStore.getState().currentBackground) {
      const bgKeys = Object.keys(assetMap ?? {}).filter((k) => k.startsWith("backgrounds:"));
      if (bgKeys.length > 0) {
        const pick = bgKeys.find((k) => /town|village|forest|field|default|start/i.test(k)) ?? bgKeys[0]!;
        useGameAssetStore.getState().setCurrentBackground(pick);
      }
    }
    const appliedPresentation = useGameAssetStore.getState();
    persistReplayPresentationCue(activeChatId, msg, {
      background: appliedPresentation.currentBackground ?? gmTags.background,
      music: appliedPresentation.currentMusic ?? scoredMusic ?? gmTags.music,
      ambient: appliedPresentation.currentAmbient ?? scoredAmbient ?? gmTags.ambient,
      sfx: gmTags.sfx.map((tag) => resolveAssetTag(tag, "sfx", assetMap)),
      directions: gmTags.directions,
      segmentEffects: [],
    });
    // Scene effects are applied — ungate narration
    markSceneReady(msg.id);
  }

  const installGeneratedIllustration = useCallback(
    async (illustration: { tag: string; segment?: number }, options?: ApplyGeneratedAssetsOptions) => {
      void queryClient.invalidateQueries({ queryKey: galleryKeys.chat(activeChatId) });
      await fetchManifest();
      if (options?.applyIllustrationToScene === false) {
        return;
      }
      if (illustration.segment !== undefined && illustration.segment > 0) {
        setPendingSegmentEffects((previous) => {
          const existingIndex = previous.findIndex((effect) => effect.segment === illustration.segment);
          if (existingIndex >= 0) {
            return previous.map((effect, index) =>
              index === existingIndex ? { ...effect, background: illustration.tag } : effect,
            );
          }
          return [...previous, { segment: illustration.segment!, background: illustration.tag }];
        });
        return;
      }
      useGameAssetStore.getState().setCurrentBackground(illustration.tag);
    },
    [activeChatId, fetchManifest, queryClient],
  );

  const openImagePromptReview = useCallback(
    (items: GameImagePromptReviewItem[], mediaType: "image" | "video" = "image") => {
      if (imagePromptReviewResolveRef.current) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.finishOrCancelTheCurrentMediaPromptReviewFirst"));
        return Promise.resolve(null);
      }
      return new Promise<GameImagePromptOverride[] | null>((resolve) => {
        imagePromptReviewResolveRef.current = resolve;
        setImagePromptReviewSubmitting(false);
        setImagePromptReviewMediaType(mediaType);
        setImagePromptReviewItems(items);
      });
    },
    [localizeUi],
  );

  const closeImagePromptReview = useCallback((overrides: GameImagePromptOverride[] | null) => {
    const resolve = imagePromptReviewResolveRef.current;
    imagePromptReviewResolveRef.current = null;
    setImagePromptReviewSubmitting(false);
    setImagePromptReviewMediaType("image");
    setImagePromptReviewItems([]);
    resolve?.(overrides);
  }, []);

  useEffect(() => {
    return () => {
      const resolve = imagePromptReviewResolveRef.current;
      imagePromptReviewResolveRef.current = null;
      resolve?.(null);
    };
  }, []);

  const imagePromptReviewModal = (
    <GameImagePromptReviewModal
      open={imagePromptReviewItems.length > 0}
      items={imagePromptReviewItems}
      isSubmitting={imagePromptReviewSubmitting}
      mediaType={imagePromptReviewMediaType}
      onCancel={() => closeImagePromptReview(null)}
      onConfirm={(overrides) => closeImagePromptReview(overrides)}
    />
  );

  const runGameAssetGeneration = useCallback(
    async (
      assetPayload: GameAssetGenerationPayload,
      options?: Pick<GameAssetGenerationOptions, "allowPromptReview">,
    ): Promise<GameAssetGenerationResult | null> => {
      const requestedBackground = !!assetPayload.backgroundTag?.trim();
      const backgroundSafePayload =
        gameStoryboardBackgroundVisualEnabled && requestedBackground
          ? {
              ...assetPayload,
              backgroundTag: undefined,
              backgroundDescription: undefined,
              forceBackground: undefined,
            }
          : assetPayload;
      if (
        requestedBackground &&
        gameStoryboardBackgroundVisualEnabled &&
        !backgroundSafePayload.illustration &&
        !backgroundSafePayload.npcsNeedingAvatars?.length
      ) {
        return null;
      }

      const payload: GameAssetGenerationPayload = {
        ...backgroundSafePayload,
        useAvatarReferences: backgroundSafePayload.useAvatarReferences ?? gameImageUseAvatarReferences,
        includeCharacterAppearance:
          backgroundSafePayload.includeCharacterAppearance ?? gameImageIncludeCharacterAppearance,
        debugMode: useUIStore.getState().debugMode,
        queueImageGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
        imageSizes: getConfiguredGameAssetImageSizes(),
      };

      if (options?.allowPromptReview !== false && useUIStore.getState().reviewImagePromptsBeforeSend) {
        let preview: GameAssetGenerationPreview | undefined;
        try {
          preview = await withTimeout(
            (signal) => api.post<GameAssetGenerationPreview>("/game/generate-assets/preview", payload, { signal }),
            GAME_ASSET_PREVIEW_TIMEOUT_MS,
            () => {
              toast.error(
                localizeUi("ui.game.gamesurfacecomponent.imagePromptPreviewTimedOutContinuingWithTheDefault"),
              );
            },
          );
        } catch (error) {
          if (isTimeoutError(error)) {
            preview = { items: [] };
          } else {
            throw error;
          }
        }

        if (preview.resolvedIllustration && payload.illustration) {
          payload.illustration = {
            ...payload.illustration,
            prompt: preview.resolvedIllustration.prompt,
            characters: preview.resolvedIllustration.characters,
          };
          payload.illustrationNarration = undefined;
        }
        // The NPC profiles the reviewed portrait prompts were built from, so the Journal saves the same ones.
        if (preview.npcStoryProfiles?.length) payload.npcStoryProfiles = preview.npcStoryProfiles;

        if (preview.items.length > 0) {
          let overrides: GameImagePromptOverride[] | null | typeof IMAGE_PROMPT_REVIEW_TIMED_OUT | undefined;
          try {
            overrides = await withTimeout(
              () => openImagePromptReview(preview.items),
              GAME_ASSET_PROMPT_REVIEW_TIMEOUT_MS,
              () => {
                closeImagePromptReview(null);
                toast.error(
                  localizeUi("ui.game.gamesurfacecomponent.imagePromptReviewTimedOutContinuingWithTheDefault"),
                );
              },
            );
          } catch (error) {
            if (isTimeoutError(error)) {
              overrides = IMAGE_PROMPT_REVIEW_TIMED_OUT;
            } else {
              throw error;
            }
          }

          if (overrides === null || overrides === undefined) return null;
          if (overrides !== IMAGE_PROMPT_REVIEW_TIMED_OUT) {
            setImagePromptReviewSubmitting(true);
            payload.promptOverrides = overrides;
          }
        }
      }

      return await withTimeout(
        (signal) => api.post<GameAssetGenerationResult>("/game/generate-assets", payload, { signal }),
        GAME_ASSET_GENERATION_TIMEOUT_MS,
        () => {
          toast.error(localizeUi("ui.game.gamesurfacecomponent.imageGenerationTimedOutTheSceneWillContinueWithout"));
        },
      );
    },
    [
      closeImagePromptReview,
      gameImageIncludeCharacterAppearance,
      gameImageUseAvatarReferences,
      gameStoryboardBackgroundVisualEnabled,
      openImagePromptReview,
      localizeUi,
    ],
  );

  const applyGeneratedAssets = useCallback(
    async (res: GameAssetGenerationResult, options?: ApplyGeneratedAssetsOptions) => {
      const nextBackground = res.generatedBackground ?? res.fallbackBackground;
      if (nextBackground && options?.applyBackgroundToScene !== false) {
        await fetchManifest();
        useGameAssetStore.getState().setCurrentBackground(nextBackground);
      }
      if (res.generatedIllustration) {
        await installGeneratedIllustration(res.generatedIllustration, options);
      }
      if (res.generatedNpcAvatars?.length) {
        useGameModeStore.getState().patchNpcAvatars(res.generatedNpcAvatars);
        clearFailedNpcAvatars(res.generatedNpcAvatars.map((avatar) => avatar.name));
        // The server saved who each NPC is with the portrait (#10307): reload the NPC list it wrote.
        if (activeChatId) void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
      }
    },
    [activeChatId, clearFailedNpcAvatars, fetchManifest, installGeneratedIllustration, queryClient],
  );

  async function applySceneResult(incomingResult: SceneAnalysis, msg: { id: string; content?: string | null }) {
    const result = await materializeGeneratedGameAudio(incomingResult);
    const assetMatches = prefetchAssetMatches(
      assetMatchRequests([result, ...(result.segmentEffects ?? [])]),
      getScopedAssetMap(),
    );
    if (assetMatches) await assetMatches;
    // A chat switch or unmount during the waits above makes this result another chat's: never apply it there.
    if (!gameSurfaceMountedRef.current || activeChatIdRef.current !== activeChatId) return;
    setSceneAnalysisFailed(false);
    // NOTE: Game state transitions are owned exclusively by the GM model via [state: ...] tags.
    // The scene model emits no stateChange, to avoid conflicting state flips.

    // Eagerly patch the game state snapshot so WeatherEffects renders immediately.
    // The mutations below also persist to DB, but may race with snapshot creation.
    // If no snapshot exists yet (first turn), create a minimal one.
    const currentGS = useGameStateStore.getState().current;
    if (!hostedRoom && (result.weather || result.timeOfDay)) {
      const base = currentGS ?? {
        id: "",
        chatId: activeChatId,
        messageId: "",
        swipeIndex: 0,
        date: null,
        time: null,
        location: null,
        weather: null,
        temperature: null,
        presentCharacters: [],
        recentEvents: [],
        playerStats: null,
        personaStats: null,
        createdAt: "",
      };
      useGameStateStore.getState().setGameState({
        ...base,
        ...(result.weather ? { weather: result.weather } : {}),
        ...(result.timeOfDay ? { time: result.timeOfDay } : {}),
      });
    }

    if (!hostedRoom && result.weather) {
      updateWeather.mutate({
        chatId: activeChatId,
        action: "set",
        type: result.weather,
        location: gameSnapshot?.location ?? "",
      });
    }

    if (!hostedRoom && result.timeOfDay) {
      // The reply's turn may have put its own minutes on the clock already: the server does not count them twice.
      _advanceTime.mutate({ chatId: activeChatId, action: result.timeOfDay, afterMessageId: msg.id });
    }
    if (!hostedRoom && result.reputationChanges?.length) {
      // The GM's own [reputation:] tags speak for the people they name this turn; the Scene Analyzer only fills in
      // for people the GM left untagged, so one beat never counts twice.
      // Only the tags the inline path applied and that moved someone count. Names are read as the server reads
      // them: "Bram" is the tracked "Elder Bram", while tracked "Ann" and "Ann Smith" stay two people.
      const trackedNpcs = useGameModeStore.getState().npcs ?? [];
      const personKey = (name: string) => {
        const npc = findNpcByName(trackedNpcs, name);
        return normalizeCharacterLookupName(npc && npc !== "ambiguous" ? (npc.name ?? name) : name);
      };
      const tagged = new Set(
        parseTurnTags(msg.content ?? "")
          .reputationActions.filter((tag) => resolveReputationModifier(tag) !== 0)
          .map((tag) => personKey(tag.npcName)),
      );
      const counted = new Set<string>();
      const repActions = result.reputationChanges.flatMap((rc) => {
        const name = typeof rc?.npcName === "string" ? rc.npcName.trim() : "";
        const key = personKey(name);
        if (!key || counted.has(key) || tagged.has(key)) return [];
        const impact = typeof rc.impact === "string" ? rc.impact : undefined;
        const reason = typeof rc.reason === "string" ? rc.reason.slice(0, 200) : undefined;
        const action = typeof rc.action === "string" ? rc.action.slice(0, 200) : undefined;
        if (!impact && !action) return [];
        counted.add(key);
        return [{ npcId: name, npcName: name, impact, reason, action }];
      });
      if (repActions.length) _updateReputation.mutate({ chatId: activeChatId, actions: repActions });
    }
    const assetMap = getScopedAssetMap();
    if (result.background) {
      const resolved = resolveAssetTag(result.background, "backgrounds", assetMap);
      useGameAssetStore.getState().setCurrentBackground(resolved);
    } else if (!useGameAssetStore.getState().currentBackground) {
      const bgKeys = Object.keys(assetMap ?? {}).filter((k) => k.startsWith("backgrounds:"));
      if (bgKeys.length > 0) {
        const pick = bgKeys.find((k) => /town|village|forest|field|default|start/i.test(k)) ?? bgKeys[0]!;
        useGameAssetStore.getState().setCurrentBackground(pick);
      }
    }
    if (result.music && !useMusicDjPlayerMusic) {
      const resolved = resolveAssetTag(result.music, "music", assetMap);
      audioManager.playMusic(resolved, assetMap);
      useGameAssetStore.getState().setCurrentMusic(resolved);
    }
    if (useSpotifyGameMusic && result.spotifyTrack) {
      void playSpotifySceneTrack(result.spotifyTrack);
    }
    if (result.ambient) {
      const resolved = resolveAssetTag(result.ambient, "ambient", assetMap);
      audioManager.playAmbient(resolved, assetMap);
      useGameAssetStore.getState().setCurrentAmbient(resolved);
    }
    if (result.directions?.length) {
      playDirections(result.directions);
    }

    if (result.segmentEffects?.length) {
      setPendingSegmentEffects(result.segmentEffects);
      appliedSegmentsRef.current = new Set();
      const seg0 = result.segmentEffects.filter((e) => e.segment === 0);
      if (seg0.length > 0) {
        appliedSegmentsRef.current.add(0);
        for (const fx of seg0) {
          if (fx.background) {
            const resolved = resolveAssetTag(fx.background, "backgrounds", assetMap);
            useGameAssetStore.getState().setCurrentBackground(resolved);
          }
          if (fx.music && !useMusicDjPlayerMusic) {
            const resolved = resolveAssetTag(fx.music, "music", assetMap);
            audioManager.playMusic(resolved, assetMap);
            useGameAssetStore.getState().setCurrentMusic(resolved);
          }
          if (fx.sfx?.length)
            for (const s of fx.sfx)
              audioManager.playSfx(resolveAssetTag(s, "sfx", assetMap), assetMap, fx.sfxLoopCount);
          if (fx.ambient) {
            const resolved = resolveAssetTag(fx.ambient, "ambient", assetMap);
            audioManager.playAmbient(resolved, assetMap);
            useGameAssetStore.getState().setCurrentAmbient(resolved);
          }
          if (fx.directions?.length) {
            playDirections(fx.directions);
          }
        }
      }
    }

    const hasGeneratedBg =
      result.segmentEffects?.some((fx) => fx.background?.startsWith("backgrounds:generated:")) ||
      result.background?.startsWith("backgrounds:generated:");
    if (hasGeneratedBg) {
      await fetchManifest();
    }
    if (result.generatedIllustration) {
      await installGeneratedIllustration(result.generatedIllustration);
    }
    if (result.generatedNpcAvatars?.length) {
      useGameModeStore.getState().patchNpcAvatars(result.generatedNpcAvatars);
      clearFailedNpcAvatars(result.generatedNpcAvatars.map((avatar) => avatar.name));
      if (activeChatId) void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
    }

    const inlinePresentation = parseGmTags(msg.content || "");
    const replaySegmentEffects: SceneSegmentEffect[] = (result.segmentEffects ?? []).map((effect) => ({
      ...effect,
      sfx: effect.sfx ? [...effect.sfx] : undefined,
      directions: effect.directions ? [...effect.directions] : undefined,
    }));
    const generatedIllustration = result.generatedIllustration;
    if (generatedIllustration?.segment !== undefined && generatedIllustration.segment > 0) {
      const existingIndex = replaySegmentEffects.findIndex(
        (effect) => effect.segment === generatedIllustration.segment,
      );
      if (existingIndex >= 0) {
        replaySegmentEffects[existingIndex] = {
          ...replaySegmentEffects[existingIndex]!,
          background: generatedIllustration.tag,
        };
      } else {
        replaySegmentEffects.push({ segment: generatedIllustration.segment, background: generatedIllustration.tag });
      }
    } else if (generatedIllustration) {
      const segmentZeroIndex = replaySegmentEffects.findIndex((effect) => effect.segment === 0);
      if (segmentZeroIndex >= 0) {
        replaySegmentEffects[segmentZeroIndex] = {
          ...replaySegmentEffects[segmentZeroIndex]!,
          background: generatedIllustration.tag,
        };
      }
    }
    const appliedPresentation = useGameAssetStore.getState();
    persistReplayPresentationCue(activeChatId, msg, {
      background: appliedPresentation.currentBackground ?? result.background ?? inlinePresentation.background,
      music: appliedPresentation.currentMusic ?? result.music ?? inlinePresentation.music,
      ambient: appliedPresentation.currentAmbient ?? result.ambient ?? inlinePresentation.ambient,
      sfx: inlinePresentation.sfx.map((tag) => resolveAssetTag(tag, "sfx", getScopedAssetMap())),
      directions: [...inlinePresentation.directions, ...(result.directions ?? [])],
      segmentEffects: replaySegmentEffects,
    });

    const latestAssetMap = getScopedAssetMap();
    if (latestAssetMap) {
      const allBgTags = [
        result.background,
        ...(result.segmentEffects?.map((fx) => fx.background).filter(Boolean) ?? []),
      ].filter((t): t is string => !!t && t !== "black" && t !== "none");

      const generatedIllustrationTag = result.generatedIllustration?.tag;
      const unresolvedBg = gameBackgroundAutoGenerationEnabled
        ? allBgTags.find((t) => {
            if (t === generatedIllustrationTag || latestAssetMap[t]) return false;
            const resolved = resolveAssetTag(t, "backgrounds", latestAssetMap);
            return !latestAssetMap[resolved];
          })
        : undefined;
      // Pre-cache portraits for any tracked named NPC with a description, even if not
      // met yet — by the time the party encounters them their avatar is ready, and the
      // /generate-assets schema already caps this at 10 per turn so cost stays bounded.
      const pendingIllustration = result.generatedIllustration ? null : result.illustration;
      const currentGameStateSnapshot = useGameStateStore.getState().current;
      const currentPresentCharacters =
        currentGameStateSnapshot?.chatId === activeChatId
          ? ((currentGameStateSnapshot.presentCharacters as SceneAssetPresentCharacter[] | undefined) ?? [])
          : ((gameSnapshot?.presentCharacters as SceneAssetPresentCharacter[] | undefined) ?? []);
      const currentSceneAssetNpcs = mergeSceneAssetNpcCandidates(
        useGameModeStore.getState().npcs,
        chatMeta.gameNpcs,
        currentPresentCharacters,
        sceneWrapCharacterNames,
        currentGameStateSnapshot?.chatId === activeChatId
          ? currentGameStateSnapshot.location
          : (gameSnapshot?.location ?? null),
        latestNarrationText,
      );
      const currentNpcAvatarLookup = buildNpcAvatarLookup(
        useGameModeStore.getState().npcs,
        currentPresentCharacters,
        chatMeta.gameNpcs,
      );
      const currentNpcsNeedingAvatars = buildNpcAvatarRequests(
        currentSceneAssetNpcs,
        currentNpcAvatarLookup,
        failedNpcAvatarNames,
      );

      if (
        gameImageAutoGenerationEnabled &&
        (unresolvedBg || pendingIllustration || currentNpcsNeedingAvatars.length > 0)
      ) {
        const messageTags = "content" in msg && typeof msg.content === "string" ? parseGmTags(msg.content) : null;
        const combatTransitionTurn = !!(messageTags?.combatEncounter || messageTags?.stateChange === "combat");
        const assetPayload = {
          chatId: activeChatId,
          backgroundTag: unresolvedBg || undefined,
          illustration: pendingIllustration ?? undefined,
          illustrationNarration: pendingIllustration && messageTags ? messageTags.cleanContent : undefined,
          npcsNeedingAvatars: currentNpcsNeedingAvatars.length > 0 ? currentNpcsNeedingAvatars : undefined,
          debugMode: useUIStore.getState().debugMode,
        };
        const blocksScene = introPresented && !combatTransitionTurn;
        const markSceneReady = () => {
          sceneReadyMsgIdRef.current = msg.id;
          setSceneReadyTick((t) => t + 1);
        };
        setPendingAssetGeneration(assetPayload);
        setAssetGenerationBlocksScene(blocksScene);
        setAssetGenerationFailed(false);

        // During first-start setup, image work should never hold the Continue button hostage.
        // Prompt review can still open, then assets install whenever the user sends them.
        if (!blocksScene) markSceneReady();

        runGameAssetGeneration(assetPayload, { allowPromptReview: true })
          .then(async (res) => {
            if (res) {
              await applyGeneratedAssets(res);
              setPendingAssetGeneration(null);
            } else {
              setPendingAssetGeneration(null);
            }
            setAssetGenerationBlocksScene(false);
            if (blocksScene) markSceneReady();
          })
          .catch((error: unknown) => {
            setAssetGenerationFailure(
              describeError(error, localizeUi("ui.game.gamesurfacecomponent.imageGenerationFailed")),
            );
            setAssetGenerationFailed(true);
            setAssetGenerationBlocksScene(false);
            // Keep pendingAssetGeneration so retry UI/button remain visible
            if (blocksScene) markSceneReady();
          });
        // Don't fall through — this async branch owns scene readiness.
        return;
      }
    }

    // Scene effects are applied — ungate narration (no pending assets)
    markSceneReady(msg.id);
  }

  // Keep ref up-to-date so retry button can call it
  applySceneResultRef.current = (r) => applySceneResult(r, latestAssistantMsg!);
  applyInlineTagsRef.current = applyInlineTags;

  /** Retry scene analysis: re-run the full processing pipeline for the current message. */
  const retrySceneAnalysis = useCallback(() => {
    const msg = latestAssistantMsgRef.current;
    if (!msg?.content) return;
    // Allow processSceneRef.current to run for this message again
    lastProcessedMsgRef.current = null;
    processSceneRef.current?.();
  }, []);

  /** Skip scene analysis and fall back to inline GM tags only. */
  const skipSceneAnalysis = useCallback(() => {
    const msg = latestAssistantMsgRef.current;
    if (!msg?.content) return;
    const tags = parseTurnTags(msg.content);
    setSceneAnalysisFailed(false);
    applyInlineTagsRef.current?.(tags, getScopedAssetMap(), msg);
  }, [getScopedAssetMap, parseTurnTags]);

  /** Retry failed image/NPC avatar generation. */
  const requestAssetGeneration = useCallback(
    async (assetPayload: GameAssetGenerationPayload, options?: GameAssetGenerationOptions) => {
      if (!gameImageGenerationEnabled) {
        setPendingAssetGeneration(null);
        setAssetGenerationBlocksScene(false);
        setAssetGenerationFailed(false);
        return null;
      }

      setPendingAssetGeneration(assetPayload);
      setAssetGenerationBlocksScene(options?.blocksScene === true);
      setAssetGenerationFailed(false);

      try {
        const res = await runGameAssetGeneration(assetPayload, { allowPromptReview: options?.allowPromptReview });

        // #5094: the caller's request may have been superseded (chat switch, turn retry, or a newer combat
        // request) while generation was in flight. Bail before touching asset state or applying assets so a
        // stale job can't overwrite the current chat's background/avatars or clear the live request's state.
        if (options?.isCurrent && !options.isCurrent()) {
          return null;
        }

        setPendingAssetGeneration(null);
        setAssetGenerationBlocksScene(false);
        if (!res) return null;
        await applyGeneratedAssets(res);
        if (
          options?.showSuccessToast &&
          (res.generatedBackground || res.generatedIllustration || res.generatedNpcAvatars?.length)
        ) {
          toast.success(localizeUi("ui.game.gamesurfacecomponent.missingAssetsRegenerated"), { duration: 1800 });
        }

        return res;
      } catch (error) {
        // #5094: don't surface a superseded request's failure on the current chat's asset state.
        if (options?.isCurrent && !options.isCurrent()) {
          return null;
        }
        setAssetGenerationFailure(
          describeError(error, localizeUi("ui.game.gamesurfacecomponent.imageGenerationFailed")),
        );
        setAssetGenerationFailed(true);
        setAssetGenerationBlocksScene(false);
        return null;
      }
    },
    [applyGeneratedAssets, gameImageGenerationEnabled, runGameAssetGeneration, localizeUi],
  );

  const retryAssetGeneration = useCallback(
    (options?: { showSuccessToast?: boolean }) => {
      const assetPayload = pendingAssetGeneration ?? missingSceneAssetGeneration;
      if (!assetPayload) return;
      void requestAssetGeneration(assetPayload, options);
    },
    [pendingAssetGeneration, missingSceneAssetGeneration, requestAssetGeneration],
  );

  const handleManualSceneBackground = useCallback(async () => {
    if (!activeChatId || manualBackgroundGenerating) return;
    if (gameStoryboardBackgroundVisualEnabled) {
      toast.error(
        localizeUi("ui.game.gamesurfacecomponent.sceneBackgroundGenerationIsDisabledWhileStoryboardVisualsAre"),
      );
      return;
    }
    if (!gameBackgroundGenerationEnabled) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.enableGameIllustratorAndChooseAnImageConnectionFirst"));
      return;
    }

    const msg = latestAssistantMsgRef.current;
    const narration = msg?.content ? parseGmTags(msg.content).cleanContent.trim() : "";
    const setupConfig = chatMeta.gameSetupConfig as Record<string, unknown> | null;
    const sceneDescription = [
      gameSnapshot?.location ? `Location: ${gameSnapshot.location}` : "Current game scene",
      gameSnapshot?.weather ? `Weather: ${gameSnapshot.weather}` : null,
      (gameSnapshot?.time ?? metaTime) ? `Time: ${gameSnapshot?.time ?? metaTime}` : null,
      setupConfig?.genre ? `Genre: ${String(setupConfig.genre)}` : null,
      setupConfig?.setting ? `Setting: ${String(setupConfig.setting)}` : null,
      chatMeta.gameWorldOverview ? `World: ${String(chatMeta.gameWorldOverview).slice(0, 220)}` : null,
      narration ? `Narration: ${narration}` : null,
    ]
      .filter(Boolean)
      .join(". ")
      .slice(0, 500);

    if (!sceneDescription.trim()) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.theGmNeedsACurrentSceneBeforeIllustratorCan"));
      return;
    }

    const slugBase = backgroundOptionKey(
      [gameSnapshot?.location || chat.name, msg?.id, Date.now().toString(36)].filter(Boolean).join("-"),
    ).slice(0, 72);
    const assetPayload: GameAssetGenerationPayload = {
      chatId: activeChatId,
      backgroundTag: slugBase || `manual-background-${Date.now().toString(36)}`,
      backgroundDescription: sceneDescription,
      forceBackground: true,
      debugMode: useUIStore.getState().debugMode,
    };

    setManualBackgroundGenerating(true);
    setPendingAssetGeneration(assetPayload);
    setAssetGenerationBlocksScene(false);
    setAssetGenerationFailed(false);
    try {
      const result = await runGameAssetGeneration(assetPayload, { allowPromptReview: true });
      setPendingAssetGeneration(null);
      if (!result?.generatedBackground) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.illustratorDidNotReturnABackgroundForThisScene"));
        return;
      }
      await applyGeneratedAssets(result);
      toast.success(localizeUi("ui.game.gamesurfacecomponent.backgroundGenerated"), { duration: 1800 });
    } catch (error) {
      setAssetGenerationFailure(
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.backgroundGenerationFailed")),
      );
      setAssetGenerationFailed(true);
    } finally {
      setManualBackgroundGenerating(false);
      setAssetGenerationBlocksScene(false);
    }
  }, [
    activeChatId,
    applyGeneratedAssets,
    chatMeta.gameSetupConfig,
    chatMeta.gameWorldOverview,
    chat.name,
    gameBackgroundGenerationEnabled,
    gameStoryboardBackgroundVisualEnabled,
    gameSnapshot?.location,
    gameSnapshot?.time,
    gameSnapshot?.weather,
    manualBackgroundGenerating,
    metaTime,
    runGameAssetGeneration,
    localizeUi,
  ]);

  /**
   * Resolves false when no picture was made, after a toast said why or its prompt review was cancelled, so a typed
   * /illustrate comes back.
   */
  const handleManualSceneIllustration = useCallback(async () => {
    if (!activeChatId) return;
    if (!gameImageGenerationEnabled) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.enableGameIllustratorAndChooseAnImageConnectionFirst"));
      return false;
    }

    const msg = latestAssistantMsgRef.current;
    const fullNarration = msg?.content ? parseGmTags(msg.content).cleanContent.trim() : "";
    if (!fullNarration) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.theGmNeedsToWriteASceneBeforeIllustrator"));
      return false;
    }
    const promptNarration = fullNarration.slice(0, 5000);

    const setupConfig = chatMeta.gameSetupConfig as Record<string, unknown> | null;
    const location = gameSnapshot?.location ? `Location: ${gameSnapshot.location}` : null;
    const weather = gameSnapshot?.weather ? `Weather: ${gameSnapshot.weather}` : null;
    const time = (gameSnapshot?.time ?? metaTime) ? `Time: ${gameSnapshot?.time ?? metaTime}` : null;
    const visibleCharacters = sceneWrapCharacterNames.slice(0, 6);
    const trackedNpcNames = npcs
      .map((npc) => (typeof npc.name === "string" ? npc.name.trim() : ""))
      .filter(Boolean)
      .slice(0, 6);
    const characters = visibleCharacters.length > 0 ? visibleCharacters : trackedNpcNames;
    const prompt = [
      "Create a cinematic game scene illustration for the current moment.",
      `Narration: ${promptNarration}`,
      location,
      weather,
      time,
      gameState ? `Mode: ${gameState}` : null,
      setupConfig?.genre ? `Genre: ${String(setupConfig.genre)}` : null,
      setupConfig?.setting ? `Setting: ${String(setupConfig.setting)}` : null,
      chatMeta.gameWorldOverview ? `World: ${String(chatMeta.gameWorldOverview).slice(0, 300)}` : null,
      characters.length > 0 ? `Visible characters: ${characters.join(", ")}` : null,
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 5000);
    const slugBase = backgroundOptionKey(
      [gameSnapshot?.location, msg?.id, Date.now().toString(36)].filter(Boolean).join("-"),
    ).slice(0, 72);
    const assetPayload: GameAssetGenerationPayload = {
      chatId: activeChatId,
      illustration: {
        title: "Manual scene illustration",
        prompt,
        characters,
        // No request label: the prompt review then titles it "Scene illustration" (game panel 6, L8).
        slug: slugBase || undefined,
      },
      illustrationNarration: fullNarration,
      forceIllustration: true,
      debugMode: useUIStore.getState().debugMode,
    };

    setPendingAssetGeneration(assetPayload);
    setAssetGenerationBlocksScene(false);
    setAssetGenerationFailed(false);
    try {
      const result = await runGameAssetGeneration(assetPayload, { allowPromptReview: true });
      setPendingAssetGeneration(null);
      if (!result) return false;
      await applyGeneratedAssets(result, { applyBackgroundToScene: false, applyIllustrationToScene: false });
      if (result.generatedIllustration) {
        // It goes to the Gallery, not the scene: say so and offer the way there (game panel 6, L11).
        toast.success(localizeUi("game.illustrate.savedToGallery"), {
          duration: 6000,
          action: {
            label: localizeUi("game.illustrate.showGallery"),
            onClick: () => {
              useUIStore.getState().setChatSettingsSectionExpanded("game-gallery", true);
              useFloatingWindowStore.getState().openWindow(CHAT_SETTINGS_WINDOW_ID);
            },
          },
        });
      } else {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.illustratorDidNotReturnAnImageForThisScene"));
        return false;
      }
    } catch (error) {
      setAssetGenerationFailure(toastError(error, localizeUi("ui.game.gamesurfacecomponent.sceneIllustrationFailed")));
      setAssetGenerationFailed(true);
      return false;
    } finally {
      setAssetGenerationBlocksScene(false);
    }
  }, [
    activeChatId,
    applyGeneratedAssets,
    chatMeta.gameSetupConfig,
    chatMeta.gameWorldOverview,
    gameImageGenerationEnabled,
    gameSnapshot?.location,
    gameSnapshot?.time,
    gameSnapshot?.weather,
    gameState,
    metaTime,
    npcs,
    runGameAssetGeneration,
    sceneWrapCharacterNames,
    localizeUi,
  ]);

  const handleGenerateSceneVideo = useCallback(
    async (source?: { galleryImageId?: string }) => {
      if (!activeChatId || sceneVideoGenerating) return;
      if (!gameVideoGenerationEnabled) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.chooseAVideoGenerationConnectionInGameSettingsFirst"));
        return;
      }
      const galleryImageId = source?.galleryImageId?.trim();
      const illustrationTag =
        typeof chatMeta.gameLastIllustrationTag === "string" ? chatMeta.gameLastIllustrationTag.trim() : "";
      if (!galleryImageId && !illustrationTag) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.generateASceneIllustrationBeforeGeneratingASceneVideo"));
        return;
      }

      setSceneVideoGenerating(true);
      setSceneVideoFailed(false);
      try {
        const payload: GameSceneVideoPayload = {
          chatId: activeChatId,
          ...(galleryImageId ? { galleryImageId } : { illustrationTag }),
          queueMediaGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
          debugMode: useUIStore.getState().debugMode,
        };
        if (useUIStore.getState().reviewImagePromptsBeforeSend) {
          let preview: GameSceneVideoPromptPreview | undefined;
          try {
            preview = await withTimeout(
              (signal) =>
                api.post<GameSceneVideoPromptPreview>(
                  "/game/generate-scene-video",
                  { ...payload, previewOnly: true },
                  { signal },
                ),
              GAME_ASSET_PREVIEW_TIMEOUT_MS,
              () => {
                toast.error(
                  localizeUi("ui.game.gamesurfacecomponent.videoPromptPreviewTimedOutContinuingWithTheDefault"),
                );
              },
            );
          } catch (error) {
            if (!isTimeoutError(error)) throw error;
          }
          if (preview) {
            const details = [`${preview.durationSeconds}s`, preview.aspectRatio, preview.resolution].filter(
              (value): value is string => Boolean(value),
            );
            let overrides: GameImagePromptOverride[] | null | typeof IMAGE_PROMPT_REVIEW_TIMED_OUT | undefined;
            try {
              overrides = await withTimeout(
                () =>
                  openImagePromptReview(
                    [
                      {
                        id: "game-scene-video",
                        kind: "video",
                        title: galleryImageId
                          ? t("ui.chat.chatarea.animateSelectedIllustration")
                          : t("ui.chat.chatarea.animateLatestIllustration"),
                        prompt: preview.prompt,
                        details: details.join(" | "),
                        maxLength: preview.maxPromptLength ?? undefined,
                      },
                    ],
                    "video",
                  ),
                GAME_ASSET_PROMPT_REVIEW_TIMEOUT_MS,
                () => {
                  closeImagePromptReview(null);
                  toast.error(
                    localizeUi("ui.game.gamesurfacecomponent.videoPromptReviewTimedOutContinuingWithTheDefault"),
                  );
                },
              );
            } catch (error) {
              if (isTimeoutError(error)) {
                overrides = IMAGE_PROMPT_REVIEW_TIMED_OUT;
              } else {
                throw error;
              }
            }
            if (overrides === null || overrides === undefined) return;
            if (overrides !== IMAGE_PROMPT_REVIEW_TIMED_OUT) {
              const reviewedPrompt = overrides[0]?.prompt.trim();
              if (!reviewedPrompt) return;
              setImagePromptReviewSubmitting(true);
              payload.promptOverride = reviewedPrompt;
            }
          }
        }

        const result = await withTimeout(
          (signal) => api.post<{ video: GeneratedSceneVideo }>("/game/generate-scene-video", payload, { signal }),
          SCENE_VIDEO_GENERATION_TIMEOUT_MS,
        );
        useGalleryStore.getState().pinVideo(result.video);
        void queryClient.invalidateQueries({ queryKey: galleryKeys.sceneVideos(activeChatId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.sceneVideos(activeChatId) });
        await sceneVideosQuery.refetch();
        toast.success(localizeUi("ui.game.gamesurfacecomponent.sceneVideoGenerated"), { duration: 1800 });
      } catch (error) {
        setSceneVideoFailed(true);
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.sceneVideoGenerationFailed"));
      } finally {
        setImagePromptReviewSubmitting(false);
        setSceneVideoGenerating(false);
      }
    },
    [
      activeChatId,
      chatMeta.gameLastIllustrationTag,
      closeImagePromptReview,
      gameVideoGenerationEnabled,
      openImagePromptReview,
      queryClient,
      sceneVideoGenerating,
      sceneVideosQuery,
      localizeUi,
      t,
    ],
  );

  const applyGeneratedStoryboardToCache = useCallback(
    (storyboard: GameTurnStoryboard, options: { refetchTurnStoryboards?: boolean } = {}) => {
      if (!activeChatId || !latestAssistantMsg?.id) return;

      queryClient.setQueryData(
        gameStoryboardKeys.turn(activeChatId, latestAssistantMsg.id, latestAssistantSwipeIndex),
        (existing: GameTurnStoryboard[] | undefined) => [
          storyboard,
          ...(existing ?? []).filter((entry) => entry.id !== storyboard.id),
        ],
      );
      void queryClient.invalidateQueries({ queryKey: galleryKeys.chat(activeChatId) });
      void queryClient.invalidateQueries({ queryKey: galleryKeys.assets(activeChatId) });
      void queryClient.invalidateQueries({ queryKey: galleryKeys.sceneVideos(activeChatId) });
      void queryClient.invalidateQueries({ queryKey: gameKeys.sceneVideos(activeChatId) });
      if (options.refetchTurnStoryboards) void turnStoryboardsQuery.refetch();
      void sceneVideosQuery.refetch();
    },
    [
      activeChatId,
      latestAssistantMsg?.id,
      latestAssistantSwipeIndex,
      queryClient,
      sceneVideosQuery,
      turnStoryboardsQuery,
    ],
  );

  const handleGenerateTurnStoryboard = useCallback(async () => {
    if (!activeChatId || storyboardGenerating || latestTurnStoryboardRendering || manualStoryboardReviewActive) return;
    if (!latestAssistantMsg?.id) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.noGmNarrationTurnIsAvailableToStoryboard"));
      return;
    }
    if (isStreaming) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.waitForTheCurrentGmNarrationToFinishBefore"));
      return;
    }
    if (!storyboardImageGenerationEnabled) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.chooseAStoryboardImageConnectionFirst"));
      return;
    }

    const payload: GenerateGameTurnStoryboardInput = {
      chatId: activeChatId,
      messageId: latestAssistantMsg.id,
      swipeIndex: latestAssistantSwipeIndex,
      sections: latestAssistantStoryboardSections,
      keyframeCount: gameStoryboardKeyframeCount,
      durationSeconds: gameStoryboardAutoAnimationsEnabled ? gameStoryboardAnimationDurationSeconds : undefined,
      generateVideos: gameStoryboardAutoAnimationsEnabled,
      debugMode: useUIStore.getState().debugMode,
    };

    setManualStoryboardReviewActive(true);
    try {
      let promptOverrides: GameImagePromptOverride[] | undefined;
      let plannedStoryboard: unknown;
      if (useUIStore.getState().reviewImagePromptsBeforeSend) {
        let preview: Awaited<ReturnType<typeof previewTurnStoryboardPrompts.mutateAsync>> | null = null;
        try {
          preview = await withTimeout(
            () => previewTurnStoryboardPrompts.mutateAsync(payload),
            GAME_ASSET_PREVIEW_TIMEOUT_MS,
            () => {
              toast.error(
                localizeUi("ui.game.gamesurfacecomponent.storyboardPromptPreviewTimedOutContinuingWithTheDefault"),
              );
            },
          );
        } catch (error) {
          if (!isTimeoutError(error)) throw error;
        }

        if (preview) {
          plannedStoryboard = preview.plannedStoryboard;
          if (preview.plannerWarning) {
            toast.warning(localizeUi("ui.game.gamesurfacecomponent.storyboardDegradedResult"), {
              description: preview.plannerWarning,
              duration: 12_000,
            });
          }
          if (preview.items.length > 0) {
            let overrides: GameImagePromptOverride[] | null | typeof IMAGE_PROMPT_REVIEW_TIMED_OUT | undefined;
            try {
              overrides = await withTimeout(
                () => openImagePromptReview(preview.items),
                GAME_ASSET_PROMPT_REVIEW_TIMEOUT_MS,
                () => {
                  closeImagePromptReview(null);
                  toast.error(
                    localizeUi("ui.game.gamesurfacecomponent.storyboardPromptReviewTimedOutContinuingWithTheDefault"),
                  );
                },
              );
            } catch (error) {
              if (isTimeoutError(error)) {
                overrides = IMAGE_PROMPT_REVIEW_TIMED_OUT;
              } else {
                throw error;
              }
            }

            if (overrides === null || overrides === undefined) return;
            if (overrides !== IMAGE_PROMPT_REVIEW_TIMED_OUT) promptOverrides = overrides;
          }
        }
      }

      const result = await generateTurnStoryboard.mutateAsync({
        ...payload,
        plannedStoryboard,
        promptOverrides,
      });
      if (!("storyboard" in result)) return;
      applyGeneratedStoryboardToCache(result.storyboard, { refetchTurnStoryboards: true });
      const frameCount = result.storyboard.keyframes.length;
      if (result.storyboard.error) {
        toast.warning(localizeUi("ui.game.gamesurfacecomponent.storyboardDegradedResult"), {
          description: result.storyboard.error,
          duration: 12_000,
        });
      } else {
        toast.success(
          isGameTurnStoryboardRendering(result.storyboard)
            ? localizeUi("ui.game.gamesurfacecomponent.storyboardPlanned", {
                count: frameCount,
              })
            : result.storyboard.status === "partial"
              ? localizeUi("ui.game.gamesurfacecomponent.storyboardSavedMediaFailed", {
                  count: frameCount,
                })
              : localizeUi("ui.game.gamesurfacecomponent.storyboardSaved", { count: frameCount }),
          { duration: 2200 },
        );
      }
    } catch (error) {
      toastError(error, localizeUi("ui.game.gamesurfacecomponent.storyboardGenerationFailed"));
    } finally {
      setManualStoryboardReviewActive(false);
    }
  }, [
    activeChatId,
    gameStoryboardAnimationDurationSeconds,
    storyboardImageGenerationEnabled,
    gameStoryboardAutoAnimationsEnabled,
    gameStoryboardKeyframeCount,
    generateTurnStoryboard,
    isStreaming,
    latestAssistantMsg?.id,
    latestAssistantStoryboardSections,
    latestAssistantSwipeIndex,
    latestTurnStoryboardRendering,
    manualStoryboardReviewActive,
    closeImagePromptReview,
    openImagePromptReview,
    previewTurnStoryboardPrompts,
    applyGeneratedStoryboardToCache,
    storyboardGenerating,
    localizeUi,
  ]);

  useEffect(() => {
    if (!activeChatId || !latestAssistantMsg?.id || !latestAssistantMsg.content) return;
    if (!gameStoryboardAutoGenerationEnabled || !storyboardImageGenerationEnabled) {
      autoStoryboardGenerationKeyRef.current = null;
      return;
    }
    if (isStreaming || storyboardGenerating || latestTurnStoryboardRendering || manualStoryboardReviewActive) return;
    if (
      gameSequentialAgents &&
      (scenePreparing ||
        sceneAnalysis.isPending ||
        agentsProcessing ||
        manualBackgroundGenerating ||
        sceneVideoGenerating ||
        (!!pendingAssetGeneration && !assetGenerationFailed))
    )
      return;
    if (turnStoryboardsLoading || turnStoryboardsFetching) return;
    if (latestAssistantStoryboardSections.length === 0) return;
    if ((turnStoryboardRows?.length ?? 0) > 0) return;

    const lastSection = latestAssistantStoryboardSections[latestAssistantStoryboardSections.length - 1];
    const payloadKey = [
      activeChatId,
      latestAssistantMsg.id,
      latestAssistantSwipeIndex,
      latestAssistantMsg.content.length,
      latestAssistantStoryboardSections.length,
      gameStoryboardKeyframeCount,
      gameStoryboardAutoAnimationsEnabled ? gameStoryboardAnimationDurationSeconds : "default",
      lastSection?.index ?? 0,
      lastSection?.content.length ?? 0,
    ].join(":");
    if (autoStoryboardGenerationKeyRef.current === payloadKey) return;
    autoStoryboardGenerationKeyRef.current = payloadKey;

    void generateTurnStoryboard
      .mutateAsync({
        chatId: activeChatId,
        messageId: latestAssistantMsg.id,
        swipeIndex: latestAssistantSwipeIndex,
        sections: latestAssistantStoryboardSections,
        keyframeCount: gameStoryboardKeyframeCount,
        durationSeconds: gameStoryboardAutoAnimationsEnabled ? gameStoryboardAnimationDurationSeconds : undefined,
        generateVideos: gameStoryboardAutoAnimationsEnabled,
        debugMode: useUIStore.getState().debugMode,
      })
      .then((result) => {
        if (!("storyboard" in result)) return;
        applyGeneratedStoryboardToCache(result.storyboard);
        if (result.storyboard.error) {
          toast.warning(localizeUi("ui.game.gamesurfacecomponent.storyboardDegradedResult"), {
            description: result.storyboard.error,
            duration: 12_000,
          });
        }
      })
      .catch((error) => {
        console.warn("[game/storyboard] auto storyboard generation failed", error);
      });
  }, [
    activeChatId,
    gameStoryboardAnimationDurationSeconds,
    storyboardImageGenerationEnabled,
    gameStoryboardAutoAnimationsEnabled,
    gameStoryboardAutoGenerationEnabled,
    gameStoryboardKeyframeCount,
    generateTurnStoryboard,
    gameSequentialAgents,
    scenePreparing,
    sceneAnalysis.isPending,
    agentsProcessing,
    manualBackgroundGenerating,
    sceneVideoGenerating,
    pendingAssetGeneration,
    assetGenerationFailed,
    isStreaming,
    latestAssistantMsg?.content,
    latestAssistantMsg?.id,
    latestAssistantStoryboardSections,
    latestAssistantSwipeIndex,
    latestTurnStoryboardRendering,
    localizeUi,
    manualStoryboardReviewActive,
    applyGeneratedStoryboardToCache,
    storyboardGenerating,
    turnStoryboardRows,
    turnStoryboardsFetching,
    turnStoryboardsLoading,
  ]);

  useEffect(() => {
    if (!assetManifest) return;
    const sessionStatus = chatMeta.gameSessionStatus as string;
    if (sessionStatus !== "ready" && sessionStatus !== "active") return;
    if (isStreaming || scenePreparing || pendingAssetGeneration) return;

    if (!missingSceneAssetGeneration) {
      autoAssetGenerationKeyRef.current = null;
      return;
    }

    const payloadKey = JSON.stringify(missingSceneAssetGeneration);
    if (autoAssetGenerationKeyRef.current === payloadKey) return;

    autoAssetGenerationKeyRef.current = payloadKey;
    void requestAssetGeneration(missingSceneAssetGeneration);
  }, [
    assetManifest,
    chatMeta.gameSessionStatus,
    isStreaming,
    missingSceneAssetGeneration,
    pendingAssetGeneration,
    requestAssetGeneration,
    scenePreparing,
  ]);

  // Listen for generation-complete DOM event dispatched by use-generate.ts.
  // This is more reliable than Zustand subscriptions which suffer from
  // subscribeWithSelector middleware timing issues + React 19 batching.
  useEffect(() => {
    const handler = (e: Event) => {
      const chatId = (e as CustomEvent).detail?.chatId;
      if (chatId !== activeChatId) return;
      console.warn("[scene-process] generation-complete event received for chat:", chatId);
      // Wait one animation frame so React commits the new messages → ref is fresh
      requestAnimationFrame(() => {
        const tryProcess = (attempt: number) => {
          const msg = latestAssistantMsgRef.current;
          if (msg?.content && lastProcessedMsgRef.current !== narrationTurnKey(msg)) {
            processSceneRef.current?.();
          } else if (attempt < 10) {
            setTimeout(() => tryProcess(attempt + 1), 200);
          } else {
            console.warn("[scene-process] Gave up waiting for message after generation-complete");
          }
        };
        tryProcess(0);
      });
    };
    window.addEventListener("marinara:generation-complete", handler);
    return () => window.removeEventListener("marinara:generation-complete", handler);
  }, [activeChatId]);

  // Handle assistant/narrator messages that arrive by refetch instead of live streaming,
  // such as session-start recaps and session-conclude summary messages.
  useEffect(() => {
    if (isMessagesLoading || isStreaming) return;
    if (!latestAssistantMsg?.content) return;
    if (lastProcessedMsgRef.current === latestAssistantTurnKey) return;
    processSceneRef.current?.();
  }, [isMessagesLoading, isStreaming, latestAssistantMsg?.content, latestAssistantTurnKey]);

  // Listen for generation-error event to show retry button.
  useEffect(() => {
    const handler = (e: Event) => {
      const chatId = (e as CustomEvent).detail?.chatId;
      if (chatId !== activeChatId) return;
      startGameGuardRef.current = false;
      setStartGameRequested(false);
      setGenerationFailed(true);
    };
    window.addEventListener("marinara:generation-error", handler);
    return () => window.removeEventListener("marinara:generation-error", handler);
  }, [activeChatId]);

  // Clear generationFailed when a new generation starts (streaming begins).
  useEffect(() => {
    if (!isStreaming) return;
    setGenerationFailed(false);
    setUnsentTurnChatId(null);
  }, [isStreaming]);

  // Play blueprint intro sequence only on first-ever load (not on re-navigation)
  useEffect(() => {
    if (introPlayedRef.current || !blueprint?.introSequence?.length) return;
    if (!latestAssistantMsg?.content) return;
    // Skip intro if this is a restored session (user returning to an existing game), or one the player has already
    // spoken in: the intro belongs to the opening alone (a Game screen mounted later would play it after a Continue
    // story).
    if (isRestoredRef.current || messages.some((message) => message.role === "user")) {
      introPlayedRef.current = true;
      return;
    }
    introPlayedRef.current = true;
    setIntroCinematicActive(true);
    setDirectionsPlaying(true);
    setActiveDirections(blueprint.introSequence);
  }, [blueprint, latestAssistantMsg?.content, messages]);

  const applyGameAudioSettings = useCallback(
    (overrides: Partial<GameAudioSettings> = {}, options: { unlock?: boolean } = {}) => {
      const nextMasterVolume = overrides.masterVolume ?? masterVolume;
      const nextMusicVolume = overrides.musicVolume ?? musicVolume;
      const nextSfxVolume = overrides.sfxVolume ?? sfxVolume;
      const nextAmbientVolume = overrides.ambientVolume ?? ambientVolume;
      const nextAudioMuted = overrides.audioMuted ?? audioMuted;

      if (options.unlock) {
        audioManager.unlock();
      }

      audioManager.setMuted(nextAudioMuted || nextMasterVolume === 0);
      audioManager.setVolumes(
        getEffectiveVolume(nextMasterVolume, nextMusicVolume),
        getEffectiveVolume(nextMasterVolume, nextSfxVolume),
        getEffectiveVolume(nextMasterVolume, nextAmbientVolume),
      );
    },
    [ambientVolume, audioMuted, masterVolume, musicVolume, sfxVolume],
  );

  useEffect(() => {
    if (!audioSettingsHydrated) return;

    applyGameAudioSettings();

    writeStoredJson(GAME_AUDIO_SETTINGS_STORAGE_KEY, {
      masterVolume,
      musicVolume,
      sfxVolume,
      ttsVolume,
      ambientVolume,
      audioMuted: audioMuted || masterVolume === 0,
    });
  }, [
    ambientVolume,
    applyGameAudioSettings,
    audioMuted,
    audioSettingsHydrated,
    masterVolume,
    musicVolume,
    sfxVolume,
    ttsVolume,
  ]);

  const { generate, retryAgents } = useGenerate();
  const handleIllustrateWithAgent = useCallback(
    async (agentType: string) => {
      await retryAgents(activeChatId, [agentType], { forceImageGeneration: true });
    },
    [activeChatId, retryAgents],
  );
  const handleAnimateGalleryImage = useCallback(
    (image: ChatImage) => handleGenerateSceneVideo({ galleryImageId: image.id }),
    [handleGenerateSceneVideo],
  );
  const showStoryboardViewerAction = !!latestTurnStoryboard || storyboardGenerating;
  const galleryActions = useMemo(
    () => ({
      onIllustrate: async () => void (await handleManualSceneIllustration()),
      onIllustrateWithAgent: handleIllustrateWithAgent,
      onGenerateStoryboard: handleGenerateTurnStoryboard,
      onViewStoryboard: showStoryboardViewerAction ? handleViewStoryboardFromGallery : undefined,
      onGenerateVideo: gameSceneVideosEnabled ? () => handleGenerateSceneVideo() : undefined,
      onAnimateImage: gameSceneVideosEnabled ? handleAnimateGalleryImage : undefined,
      onGenerateBackground: handleManualSceneBackground,
    }),
    [
      gameSceneVideosEnabled,
      handleAnimateGalleryImage,
      handleGenerateSceneVideo,
      handleGenerateTurnStoryboard,
      handleIllustrateWithAgent,
      handleManualSceneBackground,
      handleManualSceneIllustration,
      handleViewStoryboardFromGallery,
      showStoryboardViewerAction,
    ],
  );
  useProvideChatGalleryActions(activeChatId, galleryActions);

  const chatMetaRef = useRef(chatMeta);
  chatMetaRef.current = chatMeta;
  /**
   * Goes on from the player's unanswered turn. The page can lose sight of a reply that the server still writes or has
   * saved by now: asking for another one played a round of the fight that nobody asked for.
   */
  const continueUnansweredTurn = useCallback(async () => {
    const chatId = activeChatId;
    const status = await api
      .get<{ active: boolean }>(`/generate/status/${encodeURIComponent(chatId)}`)
      .catch(() => null);
    // (a server that cannot be asked may still be writing it, so nothing new is asked for)
    if (!status || status.active) {
      toast.info(localizeUi("generation.stillFinishing"));
      return;
    }
    const read = await queryClient
      .refetchQueries({ queryKey: chatKeys.messages(chatId) }, { throwOnError: true })
      .then(() => true)
      .catch(() => false);
    if (activeChatIdRef.current !== chatId) return;
    if (!read) {
      toast.info(localizeUi("generation.stillFinishing"));
      return;
    }
    const newest = getShownCachedMessages(queryClient, chatId)
      .filter(isVisibleGameMessage)
      .reduce<Message | null>((last, one) => (last && last.createdAt > one.createdAt ? last : one), null);
    setGenerationFailed(false);
    if (newest && newest.role !== "user") return;
    generate({ chatId, connectionId: null });
  }, [activeChatId, generate, localizeUi, queryClient]);

  /** The reply that was being written again when the Game Master failed. */
  const rewritingMsgRef = useRef<string | null>(null);
  const retryGeneration = useCallback(() => {
    if (!chatMetaRef.current.gameId) return;
    // A turn that failed before the server saved it is back in the input (an interrupted or refused send): Retry sends
    // it again rather than asking the Game Master to go on without it. The failure banner clears once streaming starts.
    if (unsentTurnChatId && unsentTurnChatId === activeChatId) {
      setGameInputSendToken((token) => token + 1);
      return;
    }
    // A reply that failed to be written again is still there: trying once more writes it again. A second reply was put
    // after it, and everything in the turn was applied twice.
    const rewriting = lastTurnUnanswered ? null : rewritingMsgRef.current;
    if (rewriting && rewriting === latestAssistantMsgRef.current?.id) {
      setGenerationFailed(false);
      generate({ chatId: activeChatId, connectionId: null, regenerateMessageId: rewriting })
        .then((received) => {
          if (received) rewritingMsgRef.current = null;
        })
        .catch(() => undefined);
      return;
    }
    if (lastTurnUnanswered) {
      void continueUnansweredTurn();
      return;
    }
    setGenerationFailed(false);
    generate({ chatId: activeChatId, connectionId: null });
  }, [activeChatId, continueUnansweredTurn, generate, lastTurnUnanswered, unsentTurnChatId]);

  // The input no longer holds a turn it can send (cleared, or disabled): Retry asks the Game Master to go on instead.
  const retryWithoutUnsentTurn = useCallback(() => {
    if (!chatMetaRef.current.gameId) return;
    setUnsentTurnChatId(null);
    setGenerationFailed(false);
    generate({ chatId: activeChatId, connectionId: null });
  }, [activeChatId, generate]);

  const generateInitialGameTurn = useCallback(() => {
    if (experienceStartupScopeRef.current !== experienceStartupScope || experienceStartupRef.current.blocked) return;
    // A game that was never made has no world to open on: its setup comes first (user panel 3, PG2).
    if (!chatMetaRef.current.gameId) return;
    const context = experienceStartupRef.current.context;
    const base =
      experiencePreparesBeforeStart && context
        ? `${GAME_START_GENERATION_GUIDE}\n\nGround the opening in this prepared Experience world. Keep its established places and characters consistent:\n${context}`
        : GAME_START_GENERATION_GUIDE;
    // With a human DM the opening is theirs: the scene they wrote, staged as written, or only the setting of their
    // story's first step, stopping where the DM takes over.
    const dm = gameDm;
    const dmGuide =
      dm.mode !== "player"
        ? ""
        : dm.opening
          ? `\n\nThe DM wrote the opening scene below. Stage it as the first scene, keeping the DM's sentences and dialogue nearly word for word. Add no events of your own, and stop where the DM takes over:\n${dm.opening}`
          : `\n\nA human DM runs this game. Open on the first step of the DM's story only: set the scene and where the party is in a few lines, then stop. Leave every event, NPC action and choice for the DM.`;
    generate({
      chatId: activeChatId,
      connectionId: null,
      generationGuide: base + dmGuide,
      generationGuideSource: "game_start",
    });
  }, [activeChatId, experiencePreparesBeforeStart, experienceStartupScope, gameDm, generate]);

  const handleRetryTurn = useCallback(async () => {
    const msg = latestAssistantMsgRef.current;
    if (!msg?.id || isStreaming) return;
    // The turn to retry is the unanswered one. The reply before it was written again to the later turn's words, and what
    // it had done was undone.
    if (lastTurnUnanswered) {
      retryGeneration();
      return;
    }

    setGenerationFailed(false);
    setSceneAnalysisFailed(false);
    setAssetGenerationFailed(false);
    setPendingAssetGeneration(null);
    setAssetGenerationBlocksScene(false);
    setActiveChoices(null);
    setActiveQte(null);
    setQueuedQte(null);
    setPendingEncounter(null);
    setQueuedEncounter(null);
    setQueuedCombatGeneration(null);
    // #5094: abandon any in-flight combat generation here — clear the lock so a fresh request isn't
    // blocked by it, and bump the request id so the old generation's stale completion can't re-queue
    // combat, apply state, or set an error against the reset combat state.
    combatGenerationInFlightRef.current = false;
    combatGenerationRequestIdRef.current += 1;
    combatStyleStartedMessageIdRef.current = null;
    setCombatGenerationPending(false);
    setCombatItemEffects([]);
    setCombatMechanics([]);
    setCombatDialogueCues([]);
    setActiveReadable(null);
    readableQueueRef.current = [];
    setPendingSegmentEffects([]);
    setPendingInventorySegmentUpdates([]);
    appliedSegmentsRef.current = new Set();
    appliedInventorySegmentsRef.current = new Set();
    setNarrationDoneTurnKey(null);
    interruptedInteractiveCommandKeysRef.current.delete(interactiveCommandKey(activeChatId, msg.id));
    sceneReadyMsgIdRef.current = "__retry_turn__";
    setSceneReadyTick((tick) => tick + 1);
    lastProcessedMsgRef.current = null;

    rewritingMsgRef.current = msg.id;
    try {
      const receivedContent = await generate({
        chatId: activeChatId,
        connectionId: null,
        regenerateMessageId: msg.id,
      });
      if (receivedContent) {
        rewritingMsgRef.current = null;
        toast.success(localizeUi("ui.game.gamesurfacecomponent.turnRegenerated"), { duration: 1800 });
      }
    } catch {
      /* generate handles its own error toast */
    }
  }, [activeChatId, generate, isStreaming, lastTurnUnanswered, localizeUi, retryGeneration]);

  const handleRetryYoutubeMusic = useCallback(async () => {
    if (!activeChatId || !useJsonMusicDjGameMusic || isStreaming || sceneAnalysis.isPending) return;
    setYoutubeRetryPending(true);
    try {
      // Music DJ YouTube/Custom modes need no scene-candidate flow — re-running the agent (with the
      // manualRetry constraint the server injects) emits a fresh play intent that
      // the in-app player swaps in.
      await retryAgents(activeChatId, ["spotify"]);
      toast.success(
        musicPlayerSource === "custom"
          ? localizeUi("ui.game.gamesurfacecomponent.musicDjPickingAFreshLocalTrack")
          : musicPlayerSource.startsWith("package:")
            ? localizeUi("ui.game.gamesurfacecomponent.musicDjPickingAFreshTrack")
            : localizeUi("ui.game.gamesurfacecomponent.musicDjPickingAFreshYoutubeTrack"),
        { duration: 1800 },
      );
    } catch (error) {
      console.warn("[youtube/game] Retry failed:", error);
      toast.error(localizeUi("ui.game.gamesurfacecomponent.musicDjRetryFailed"));
    } finally {
      setYoutubeRetryPending(false);
    }
  }, [
    activeChatId,
    isStreaming,
    musicPlayerSource,
    retryAgents,
    sceneAnalysis.isPending,
    useJsonMusicDjGameMusic,
    localizeUi,
  ]);

  const handleRetrySpotifyMusic = useCallback(async () => {
    if (!activeChatId || !useSpotifyGameMusic || isStreaming || sceneAnalysis.isPending) return;
    const msg = latestAssistantMsgRef.current;
    if (!msg?.content) return;

    const assets = getScopedAssetMap();
    const tags = parseTurnTags(msg.content);
    const sceneAnalysisState: GameActiveState =
      tags.combatEncounter || tags.stateChange === "combat"
        ? "combat"
        : tags.stateChange === "exploration" || tags.stateChange === "dialogue" || tags.stateChange === "travel_rest"
          ? tags.stateChange
          : gameState;
    const useSidecar = sidecarConfig.useForGameScene && sidecarReady;
    const setupConfig = chatMeta.gameSetupConfig as Record<string, unknown> | null;
    const sceneConnId =
      (chatMeta.gameSceneConnectionId as string) || (setupConfig?.sceneConnectionId as string) || null;
    const assetKeys = Object.keys(assets ?? {});
    const sceneContext = {
      currentState: sceneAnalysisState,
      turnNumber: Math.max(1, assistantTurnCount),
      availableBackgrounds: sampleTags(getSceneBackgroundTags(assetKeys), 50),
      availableSfx: sampleTags(
        assetKeys.filter((key) => key.startsWith("sfx:")),
        50,
      ),
      activeWidgets: hudWidgets,
      trackedNpcs: npcs,
      characterNames: sceneWrapCharacterNames,
      currentBackground: currentBackground,
      currentMusic: useGameAssetStore.getState().currentMusic,
      recentMusic: recentMusicHistoryRef.current,
      useSpotifyMusic: useSpotifyGameMusic,
      availableSpotifyTracks: [] as SceneSpotifyTrackCandidate[],
      currentSpotifyTrack: recentSpotifyTrackHistoryRef.current[0] ?? null,
      recentSpotifyTracks: recentSpotifyTrackHistoryRef.current,
      currentAmbient: useGameAssetStore.getState().currentAmbient,
      currentLocation: gameSnapshot?.location ?? null,
      enemyTier: combatMusicTier,
      currentWeather: gameSnapshot?.weather ?? null,
      currentTimeOfDay: gameSnapshot?.time ?? metaTime ?? null,
      genre: (setupConfig?.genre as string | undefined) ?? null,
      setting: (setupConfig?.setting as string | undefined) ?? null,
      artFamily: artFamilyRef.current ?? null,
      worldOverview: (chatMeta.gameWorldOverview as string | undefined) ?? null,
      canGenerateBackgrounds: gameBackgroundAutoGenerationEnabled,
      canGenerateIllustrations: gameImageAutoGenerationEnabled,
      artStylePrompt: resolveGameSetupArtStylePrompt(setupConfig) || null,
      imagePromptInstructions:
        typeof chatMeta.gameImagePromptInstructions === "string" ? chatMeta.gameImagePromptInstructions : null,
    };

    try {
      const availableSpotifyTracks = await fetchSpotifySceneCandidates(tags.cleanContent, sceneContext);
      if (availableSpotifyTracks.length === 0) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.noSpotifyTracksWereAvailableForThisScene"));
        return;
      }

      let selectedTrack: SceneSpotifyTrackSelection | null = null;
      if (useSidecar) {
        const result = await sceneAnalysis.mutateAsync({
          ownerChatId: activeChatId,
          narration: tags.cleanContent,
          context: { ...sceneContext, availableSpotifyTracks },
        });
        selectedTrack = result.spotifyTrack ?? null;
      } else if (sceneConnId) {
        const result = await sceneAnalysis.mutateAsync({
          chatId: activeChatId,
          connectionId: sceneConnId || undefined,
          narration: tags.cleanContent,
          context: { ...sceneContext, availableSpotifyTracks },
        });
        selectedTrack = result.spotifyTrack ?? null;
      }

      if (!selectedTrack) {
        const fallback = availableSpotifyTracks[0]!;
        selectedTrack = {
          uri: fallback.uri,
          name: fallback.name,
          artist: fallback.artist,
          album: fallback.album ?? null,
        };
      }

      await playSpotifySceneTrack(selectedTrack);
      toast.success(localizeUi("ui.game.gamesurfacecomponent.spotifySceneMusicRefreshed"), { duration: 1800 });
    } catch (error) {
      console.warn("[spotify/game] Retry failed:", error);
      toast.error(localizeUi("ui.game.gamesurfacecomponent.spotifySceneMusicRetryFailed"));
    } finally {
      setSpotifyRetryPending(false);
    }
  }, [
    activeChatId,
    assistantTurnCount,
    combatMusicTier,
    chatMeta.gameImagePromptInstructions,
    chatMeta.gameSceneConnectionId,
    chatMeta.gameSetupConfig,
    chatMeta.gameWorldOverview,
    currentBackground,
    fetchSpotifySceneCandidates,
    gameBackgroundAutoGenerationEnabled,
    gameImageAutoGenerationEnabled,
    gameSnapshot?.location,
    gameSnapshot?.time,
    gameSnapshot?.weather,
    gameState,
    getScopedAssetMap,
    hudWidgets,
    isStreaming,
    metaTime,
    npcs,
    playSpotifySceneTrack,
    sceneAnalysis,
    sceneWrapCharacterNames,
    sidecarConfig.useForGameScene,
    sidecarReady,
    useSpotifyGameMusic,
    localizeUi,
    parseTurnTags,
  ]);

  const sendMessage = useCallback(
    async (
      message: string,
      attachments?: Array<{ type: string; data: string }>,
      pendingSpatialTransition?: PendingSpatialTransition,
    ) => {
      if ((chatMeta.gameSessionStatus as string) === "concluded") return false;
      if (hostedRoom) {
        if (!submitRoomTurn || attachments?.length || pendingSpatialTransition) return false;
        return submitRoomTurn(message);
      }
      let userMessage = formatTextQuotes(message, quoteFormat);
      // A turn is stored with its macros filled in, as a Roleplay or Conversation send is (#7585), so the Game
      // log and the model read the same {{random}} pick. Macros only: a turn skips user-input regex and
      // translation, and carries engine tags ([choice: …], [dice: …]) those could rewrite.
      // It reads the chat's variables, as the server did when it filled in a raw turn.
      // ponytail: a turn that changes a chat variable ({{setvar}}, {{incvar}} …) is still sent raw, so the
      // server saves the new value; only that turn can still show the log one {{random}} pick and
      // the model another. Upgrade: send the turn's variable changes with it and resolve it here too.
      if (userMessage.includes("{{") && !VARIABLE_WRITE_MACRO_RE.test(userMessage)) {
        const submittingChat = useChatStore.getState().activeChat;
        // Waits only while a list is still loading after the page opens, so a turn otherwise stays
        // synchronous up to the generation (see handleSendGameTurn).
        if (!queryClient.getQueryData(characterKeys.list()) || !queryClient.getQueryData(characterKeys.personas)) {
          await ensureCharacterAndPersonaLists(queryClient);
        }
        const characters = queryClient.getQueryData<Array<{ id: string; data: unknown }>>(characterKeys.list());
        const personas = queryClient.getQueryData<Persona[]>(characterKeys.personas);
        // A list that failed to load leaves the turn raw for the server to fill in, not with "User".
        if (characters && personas) {
          // Lorebook includes go in first, as a Roleplay or Conversation send puts them in (#7607). Only a turn
          // that uses {{include::…}} waits for the server here.
          const withIncludes = await expandMessageIncludes(userMessage, submittingChat?.id);
          // An included entry that changes a chat variable leaves the turn raw too.
          if (!VARIABLE_WRITE_MACRO_RE.test(withIncludes)) {
            userMessage = createInputMacroResolverForChat(submittingChat, characters, personas, userMessage, {
              ...parseChatMetadata(submittingChat?.metadata).macroVariables,
            })(withIncludes);
          }
        }
      }
      return await generate({
        chatId: activeChatId,
        connectionId: null,
        userMessage,
        ...(attachments?.length ? { attachments } : {}),
        ...(pendingSpatialTransition ? { pendingSpatialTransition } : {}),
      });
    },
    [activeChatId, chatMeta.gameSessionStatus, generate, hostedRoom, submitRoomTurn, queryClient, quoteFormat],
  );

  // Only a completed fight can close a round on the party's behalf. Text typed into the composer
  // (even a pasted combat tag) always goes through the host's own participant action.
  const roomId = sheetBase?.roomId;
  const sendCombatResult = useCallback(
    function submitRecap(result: string, fight?: DirectedFightOrigin) {
      return dispatchCombatResult(result, {
        hostedRoom,
        concluded: chatMeta.gameSessionStatus === "concluded",
        sendMessage,
        post: api.post,
        origin:
          fight?.roomTurn && fight.instanceId
            ? { ...fight.roomTurn, anchor: fight.anchor, instanceId: fight.instanceId }
            : undefined,
        // Retry only the prepared recap, never the loot, sheet changes or journal entry.
        onFailure: () =>
          toast.error(localizeUi("game.room.fightResultFailed"), {
            duration: Number.POSITIVE_INFINITY,
            action: { label: localizeUi("game.toolbar.retryTurn"), onClick: () => void submitRecap(result, fight) },
          }),
      });
    },
    [chatMeta.gameSessionStatus, hostedRoom, localizeUi, sendMessage],
  );

  // Background seam: the experience pushes a background and we render it behind the narration, so it
  // doesn't have to draw an opaque layer of its own.
  const [experienceBackgroundUrl, setExperienceBackgroundUrl] = useState<string | null>(null);
  /** Seam setter: resolves a pushed tag or asset path to a URL, or clears the override when given null. */
  const pushExperienceBackground = useCallback(
    (value: string | null) => {
      // A package pushes a ready asset path (it knows its own bundled art); a tag is looked up as well.
      setExperienceBackgroundUrl(value ? (scopedAssetMap?.[value]?.path ?? value) : null);
    },
    [scopedAssetMap],
  );

  // Seam state belongs to the game that pushed it, and this component stays mounted across chat
  // switches. Without this the previous game's background, avatars and chrome survive into the next
  // one — including `providesPlayerInput`, which would leave the player with no way to send a turn.
  const experienceSeamScopeKey = `${sceneRuntimeScopeKey}:${experienceSurfaceId ?? ""}`;
  const experienceSeamScopeRef = useRef(experienceSeamScopeKey);
  useEffect(() => {
    if (experienceSeamScopeRef.current === experienceSeamScopeKey) return;
    experienceSeamScopeRef.current = experienceSeamScopeKey;
    setExperienceAvatars(null);
    setExperienceChromeState(null);
    setExperienceBackgroundUrl(null);
  }, [experienceSeamScopeKey]);

  /** The send handed to the experience. Wrapped so a turn it drives leaves the same state behind as one
   *  the player types: pending choices, QTEs and queued encounters belong to the turn that offered them,
   *  and the built-in send clears them through this same helper. */
  const sendExperienceMessage = useCallback(
    (...args: Parameters<typeof sendMessage>) => {
      clearPendingInteractiveCommands();
      return sendMessage(...args);
    },
    [clearPendingInteractiveCommands, sendMessage],
  );

  // experienceSurfaceProps (the engine state handed to the surface slot) is declared further down,
  // after the combat seam it now carries — see the memo next to classicCombatStarter.

  // Game mutations
  const createGame = useCreateGame();
  // The wizard shows a failed setup in its own banner, so the hook doesn't toast it a second time.
  const gameSetup = useGameSetup({ quietFailure: true });
  const generateSetupMapDraft = useGenerateSpatialMapDraft();
  const startGame = useStartGame();
  const rollDice = useRollDice();
  const skillCheck = useSkillCheck();
  const moveOnMap = useMoveOnMap();
  const concludeSession = useConcludeSession();
  const regenerateSessionConclusion = useRegenerateSessionConclusion();
  const regenerateSessionLorebook = useRegenerateSessionLorebook();
  const updateCampaignProgression = useUpdateCampaignProgression();
  const startSession = useStartSession();
  const generateMap = useGenerateMap();
  const discardNewChatSetup = useDiscardNewChatSetup();
  const updateChatMetadata = useUpdateChatMetadata();
  const uploadCharacterAvatar = useUploadAvatar();
  const uploadPersonaAvatar = useUploadPersonaAvatar();
  const updateSessionHistoryMetadata = useUpdateChatMetadata();
  const updateMessage = useUpdateMessage(activeChatId);
  const startSessionLocked = startSession.isPending || startSessionRequested;
  const gameId = (chatMeta.gameId as string) || null;
  const createGameResetRef = useRef(createGame.reset);
  const gameSetupResetRef = useRef(gameSetup.reset);
  const startGameResetRef = useRef(startGame.reset);
  const startSessionResetRef = useRef(startSession.reset);
  type PendingSharedWorldSetupApply = {
    chatId: string;
    selection: unknown;
    attempt: number;
  };
  const [pendingSharedWorldSetupApply, setPendingSharedWorldSetupApply] = useState<PendingSharedWorldSetupApply | null>(
    null,
  );
  const pendingSharedWorldSetupApplyRef = useRef<PendingSharedWorldSetupApply | null>(null);
  const updatePendingSharedWorldSetupApply = useCallback((pending: PendingSharedWorldSetupApply | null) => {
    pendingSharedWorldSetupApplyRef.current = pending;
    setPendingSharedWorldSetupApply(pending);
  }, []);
  const activeChatIdRef = useRef(activeChatId);
  activeChatIdRef.current = activeChatId;
  const clearPendingSharedWorldSetupApply = useCallback((chatId: string, attempt: number) => {
    const pending = pendingSharedWorldSetupApplyRef.current;
    if (activeChatIdRef.current !== chatId || !pending || pending.chatId !== chatId || pending.attempt !== attempt) {
      return false;
    }
    pendingSharedWorldSetupApplyRef.current = null;
    setPendingSharedWorldSetupApply((current) =>
      current?.chatId === chatId && current.attempt === attempt ? null : current,
    );
    return true;
  }, []);
  useEffect(() => {
    const pending = pendingSharedWorldSetupApplyRef.current;
    if (pending && pending.chatId !== activeChatId) {
      updatePendingSharedWorldSetupApply(null);
    }
  }, [activeChatId, updatePendingSharedWorldSetupApply]);
  const activePendingSharedWorldSetupApply =
    pendingSharedWorldSetupApply?.chatId === activeChatId ? pendingSharedWorldSetupApply : null;
  type PostSetupMapPlan =
    | { mode: "manual" }
    | { mode: "template"; selection: unknown }
    | { mode: "shared-world"; selection: unknown }
    | { mode: "world"; draft: GenerateSpatialMapDraftResponse }
    | {
        mode: "ai";
        size: SpatialMapDraftSize;
        targetLocationCount: number;
        groundingMode: SpatialMapGroundingMode;
        sourceLorebookIds: string[];
        instructions?: string;
        connectionId?: string;
      };
  const pendingSetupMapPlanRef = useRef<{ chatId: string; plan: PostSetupMapPlan } | null>(null);
  const clearPendingSetupMapPlan = useCallback((chatId: string) => {
    const pending = pendingSetupMapPlanRef.current;
    if (activeChatIdRef.current !== chatId || pending?.chatId !== chatId) return false;
    pendingSetupMapPlanRef.current = null;
    return true;
  }, []);
  useEffect(() => {
    const pending = pendingSetupMapPlanRef.current;
    if (pending && pending.chatId !== activeChatId) {
      pendingSetupMapPlanRef.current = null;
    }
  }, [activeChatId]);
  createGameResetRef.current = createGame.reset;
  gameSetupResetRef.current = gameSetup.reset;
  startGameResetRef.current = startGame.reset;
  startSessionResetRef.current = startSession.reset;

  useEffect(() => {
    createGameResetRef.current();
    gameSetupResetRef.current();
    startGameResetRef.current();
    startSessionResetRef.current();
  }, [activeChatId]);

  const completePostSetupMapPlan = useCallback(
    async (chatId: string) => {
      const pending = pendingSetupMapPlanRef.current;
      if (!pending || pending.chatId !== chatId || activeChatIdRef.current !== chatId) return;
      pendingSetupMapPlanRef.current = null;
      const { plan } = pending;
      if (plan.mode === "manual") {
        useGameModeStore.getState().setSetupActive(false);
        useUIStore.getState().openSpatialMapDetail(chatId);
        return;
      }
      if (plan.mode === "template") {
        useGameModeStore.getState().setSetupActive(false);
        useUIStore.getState().openSpatialMapDraftReview({
          chatId,
          source: "game_setup",
          mode: "template",
          selection: plan.selection,
        });
        toast.info(localizeUi("ui.game.gamesurfacecomponent.chooseAMapTemplateThenReviewItBeforeSaving"));
        return;
      }
      // The atlas made from the game's world: reviewed and saved like a drafted map.
      if (plan.mode === "world") {
        useGameModeStore.getState().setSetupActive(false);
        useUIStore.getState().openSpatialMapDraftReview({ chatId, result: plan.draft, source: "game_setup" });
        toast.success(localizeUi("game.world.atlas.review"));
        return;
      }
      if (plan.mode === "shared-world") {
        updatePendingSharedWorldSetupApply({
          chatId,
          selection: plan.selection,
          attempt: Date.now(),
        });
        return;
      }

      try {
        const result = await generateSetupMapDraft.mutateAsync({
          chatId,
          operation: "create",
          size: plan.size,
          targetLocationCount: plan.targetLocationCount,
          groundingMode: plan.groundingMode,
          sourceLorebookIds: plan.sourceLorebookIds,
          instructions: plan.instructions,
          connectionId: plan.connectionId,
          debugMode: useUIStore.getState().debugMode,
        });
        if (activeChatIdRef.current !== chatId) return;
        useGameModeStore.getState().setSetupActive(false);
        useUIStore.getState().openSpatialMapDraftReview({
          chatId,
          result,
          source: "game_setup",
        });
        toast.success(localizeUi("ui.game.gamesurfacecomponent.worldCreatedReviewTheHierarchicalMapBeforeSavingIt"));
      } catch (error) {
        if (activeChatIdRef.current !== chatId) return;
        useGameModeStore.getState().setSetupActive(false);
        toast.error(
          error instanceof Error
            ? localizeUi("ui.game.gamesurfacecomponent.theGameWasCreatedButItsMapDraftFailed_7b65e53", {
                value1: error.message,
              })
            : localizeUi("ui.game.gamesurfacecomponent.theGameWasCreatedButItsMapDraftFailed"),
          { duration: 10000 },
        );
      }
    },
    [generateSetupMapDraft, localizeUi, updatePendingSharedWorldSetupApply],
  );

  const handleSharedWorldSetupApplyError = useCallback(
    (chatId: string, attempt: number, message: unknown) => {
      if (!clearPendingSharedWorldSetupApply(chatId, attempt)) return;
      const detail = typeof message === "string" && message.trim() ? message.trim() : null;
      toast.error(
        detail
          ? localizeUi("ui.game.gamesurfacecomponent.theGameWasCreatedButItsSharedWorldCouldNotBeLinkedValue1", {
              value1: detail,
            })
          : localizeUi("ui.game.gamesurfacecomponent.theGameWasCreatedButItsSharedWorldCouldNotBeLinked"),
        { duration: 10000 },
      );
    },
    [clearPendingSharedWorldSetupApply, localizeUi],
  );

  const handleStartGameNow = useCallback(() => {
    if (experienceStartupBlocked || startGame.isPending || startGameRequested || startGameGuardRef.current) return;
    startGameGuardRef.current = true;
    setStartGameRequested(true);
    startGame.mutate(
      { chatId: activeChatId },
      {
        onSuccess: (res) => {
          // Race recovery (#821): if the server detected an existing GM turn,
          // it has already restored status to "active" — skip the duplicate
          // generation and let the UI move past the Start Game screen on the
          // next chat refetch.
          if (res?.alreadyStarted) {
            return;
          }
          generateInitialGameTurn();
        },
        onError: (err) => {
          startGameGuardRef.current = false;
          setStartGameRequested(false);
          toastError(err, localizeUi("ui.game.gamesurfacecomponent.failedToStartGame"));
          console.error("[GameSurface] startGame failed:", err);
        },
      },
    );
  }, [activeChatId, experienceStartupBlocked, generateInitialGameTurn, startGame, startGameRequested, localizeUi]);

  const handleJsonRepairError = useCallback((error: unknown, retry?: () => void) => {
    const request = getJsonRepairRequest(error);
    if (!request) return false;
    setJsonRepairRequest(request);
    setJsonRepairRetry(retry ? { run: retry } : null);
    return true;
  }, []);
  const closeJsonRepair = useCallback(() => {
    setJsonRepairRequest(null);
    setJsonRepairRetry(null);
  }, []);
  const retryJsonRepair = useMemo(
    () =>
      jsonRepairRetry
        ? () => {
            setJsonRepairRequest(null);
            setJsonRepairRetry(null);
            jsonRepairRetry.run();
          }
        : undefined,
    [jsonRepairRetry],
  );

  const handleGameDayChange = useCallback(
    async (day: number) => {
      if (!activeChatId) return;

      const snapshot = useGameStateStore.getState().current;
      const parsedSnapshotTime = parseHourMinuteFromTimeLabel(snapshot?.chatId === activeChatId ? snapshot.time : null);
      const nextTime = {
        day: normalizeGameDay(day),
        hour: normalizeGameHour(gameTimeMeta?.hour, parsedSnapshotTime?.hour ?? 8),
        minute: normalizeGameMinute(gameTimeMeta?.minute, parsedSnapshotTime?.minute ?? 0),
      };
      const formattedTime = formatGameTimeForHud(nextTime);

      try {
        await updateChatMetadata.mutateAsync({
          id: activeChatId,
          gameTime: nextTime,
        });

        if (snapshot?.chatId === activeChatId) {
          useGameStateStore.getState().setGameState({
            ...snapshot,
            time: formattedTime,
          });
        }
        api.patch(`/chats/${activeChatId}/game-state`, { time: formattedTime }).catch(() => {
          // The chat metadata above holds the time; this only mirrors it for the HUD.
        });
        toast.success(localizeUi("ui.game.gamesurfacecomponent.setGameDayToValue1", { value1: nextTime.day }));
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToUpdateGameDay"));
      }
    },
    [activeChatId, gameTimeMeta?.hour, gameTimeMeta?.minute, updateChatMetadata, localizeUi],
  );

  const handleGameTimeChange = useCallback(
    async (timeOfDay: EditableGameTimePhase) => {
      if (!activeChatId) return;

      const snapshot = useGameStateStore.getState().current;
      const nextTime = {
        day: currentGameDay,
        hour: GAME_TIME_PHASE_HOURS[timeOfDay],
        minute: 0,
      };
      const formattedTime = formatGameTimeForHud(nextTime);

      try {
        await updateChatMetadata.mutateAsync({
          id: activeChatId,
          gameTime: nextTime,
        });

        if (snapshot?.chatId === activeChatId) {
          useGameStateStore.getState().setGameState({
            ...snapshot,
            time: formattedTime,
          });
        } else {
          useGameStateStore.getState().setGameState({
            id: "",
            chatId: activeChatId,
            messageId: "",
            swipeIndex: 0,
            date: null,
            time: formattedTime,
            location: null,
            weather: metaWeather,
            temperature: null,
            presentCharacters: [],
            recentEvents: [],
            playerStats: null,
            personaStats: null,
            createdAt: "",
          });
        }
        api.patch(`/chats/${activeChatId}/game-state`, { time: formattedTime }).catch(() => {
          // The chat metadata above holds the time; this only mirrors it for the HUD.
        });
        toast.success(
          localizeUi("ui.game.gamesurfacecomponent.setGameTimeToValue1", {
            value1: getGameTimeOfDayLabel(nextTime.hour),
          }),
        );
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToUpdateGameTime"));
      }
    },
    [activeChatId, currentGameDay, metaWeather, updateChatMetadata, localizeUi],
  );

  const handleJsonRepairApplied = useCallback(
    (result: unknown, request: JsonRepairRequest) => {
      const response = result && typeof result === "object" ? (result as Record<string, unknown>) : {};
      const responseChat =
        response.sessionChat && typeof response.sessionChat === "object" ? (response.sessionChat as Chat) : null;
      const responseGameId = typeof response.gameId === "string" ? response.gameId : gameId;
      const bodyChatId =
        request.applyBody && typeof request.applyBody.chatId === "string" ? request.applyBody.chatId : activeChatId;
      const targetChatId = responseChat?.id ?? bodyChatId;

      if (responseChat) {
        // Version 0 = maximally conservative (#5641): this callback consumes
        // a response whose request was issued by the shared JSON-repair flow,
        // so there is no pre-request version snapshot to compare against.
        // Locally-edited metadata fields keep their cached values here; the
        // detail invalidation just below reconciles everything to server
        // truth immediately after.
        const guardedChat = guardServerChatSnapshot(queryClient, responseChat, 0);
        queryClient.setQueryData(chatKeys.detail(responseChat.id), guardedChat);
        if (useChatStore.getState().activeChatId === responseChat.id) {
          useChatStore.getState().setActiveChat(guardedChat);
        }
      }
      if (targetChatId) {
        queryClient.invalidateQueries({ queryKey: chatKeys.detail(targetChatId) });
        queryClient.invalidateQueries({ queryKey: chatKeys.messages(targetChatId) });
      }
      queryClient.invalidateQueries({ queryKey: chatKeys.list() });
      if (responseGameId) {
        queryClient.invalidateQueries({ queryKey: gameKeys.sessions(responseGameId) });
      }
      if (typeof response.lorebookId === "string") {
        queryClient.invalidateQueries({ queryKey: lorebookKeys.all });
        queryClient.invalidateQueries({ queryKey: lorebookKeys.entries(response.lorebookId) });
      }

      if (request.kind === "game_setup") {
        if (targetChatId && activeChatIdRef.current === targetChatId) {
          const pendingPlan = pendingSetupMapPlanRef.current;
          if (pendingPlan?.chatId === targetChatId) {
            void completePostSetupMapPlan(targetChatId);
          } else if (!pendingPlan) {
            useGameModeStore.getState().setSetupActive(false);
          }
        }
      }
      if (request.kind === "session_conclusion") {
        setConfirmEndSessionOpen(false);
      }
      setJsonRepairRequest(null);
      setJsonRepairRetry(null);
    },
    [activeChatId, completePostSetupMapPlan, gameId, queryClient],
  );

  /**
   * One change to a game's NPC list, saved after the game's earlier metadata saves and made to the list as it is when
   * it is sent, so it never sends a list from before one of them: two looks saved at once both stay, and an NPC
   * removed while a look saves stays removed (#10910). The list on screen gets the same change, only while that game
   * is still open.
   */
  const saveGameNpcsChange = useCallback(
    (chatId: string, change: (npcs: GameNpc[]) => GameNpc[], changeJournal?: (journal: unknown) => unknown) =>
      trackChatMetadataSave(chatId, async () => {
        const cached = queryClient.getQueryData<Chat>(chatKeys.detail(chatId));
        // Without the game's chat there is no list to change, and sending one would empty it.
        if (!cached) throw new Error();
        const metadata = parseChatMetadata(cached.metadata);
        const gameStore = useGameModeStore.getState();
        // The open game's list keeps portraits its cached chat may not have yet.
        const npcs = gameStore.activeSessionChatId === chatId ? gameStore.npcs : metadata.gameNpcs;
        if (!Array.isArray(npcs)) throw new Error();
        await updateChatMetadata.mutateAsync({
          id: chatId,
          gameNpcs: change(npcs),
          ...(changeJournal ? { gameJournal: changeJournal(metadata.gameJournal) } : {}),
        });
        const latest = useGameModeStore.getState();
        if (latest.activeSessionChatId === chatId) latest.setNpcs(change(latest.npcs));
      }),
    [queryClient, updateChatMetadata],
  );

  const handleNpcPortraitUpload = useCallback(
    async (npcName: string, file: File) => {
      const chatId = activeChatId;
      if (!chatId) return;

      const displayName = cleanGameNpcDisplayName(npcName).trim();
      const normalizedName = normalizeNpcAvatarName(displayName);
      if (!normalizedName) return;

      const isTarget = (npc: GameNpc) => normalizeNpcAvatarName(npc.name) === normalizedName;
      const existingNpc = useGameModeStore.getState().npcs.find(isTarget);
      const targetNpc =
        existingNpc ??
        ({
          id: buildPartyNpcId(displayName),
          name: displayName,
          emoji: "👤",
          description: "",
          descriptionSource: "user",
          gender: null,
          pronouns: null,
          location: "",
          reputation: 0,
          notes: [],
        } satisfies GameNpc);

      try {
        const avatar = await readBlobAsDataUrl(file).catch(() => {
          throw new Error(t("ui.game.gamesurfacecomponent.selectedImageUnreadable"));
        });
        const { avatarPath: avatarUrl } = await api.post<{ avatarPath: string }>(`/avatars/npc/${chatId}`, {
          name: targetNpc.name,
          avatar,
        });

        // Made to the game's list as it is when it saves, and shown only while that game is open (#10924). The path
        // changes with every upload, so the new picture shows without a revision of its own.
        await saveGameNpcsChange(chatId, (npcs) => {
          if (npcs.some(isTarget)) return npcs.map((npc) => (isTarget(npc) ? { ...npc, avatarUrl } : npc));
          // A party member without an NPC entry gets one; an NPC removed during the upload stays removed.
          return existingNpc ? npcs : [...npcs, { ...targetNpc, avatarUrl }];
        });

        clearFailedNpcAvatars([targetNpc.name]);
        toast.success(localizeUi("ui.game.gamesurfacecomponent.value1PortraitUpdated", { value1: targetNpc.name }));
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToUpdateValue1Portrait", { value1: npcName }));
      }
    },
    [activeChatId, clearFailedNpcAvatars, saveGameNpcsChange, localizeUi, t],
  );

  const handleNpcPortraitClick = useCallback(
    (npcName: string) => {
      if (!activeChatId) return;

      const displayName = cleanGameNpcDisplayName(npcName).trim();
      const normalizedName = normalizeNpcAvatarName(displayName);
      if (!normalizedName) return;

      const targetNpc = useGameModeStore
        .getState()
        .npcs.find((npc) => normalizeNpcAvatarName(npc.name) === normalizedName);

      const targetName = targetNpc?.name ?? displayName;
      pickFiles({ accept: "image/*", onSelect: (files) => void handleNpcPortraitUpload(targetName, files[0]!) });
    },
    [activeChatId, handleNpcPortraitUpload],
  );

  const handlePartyPortraitUpload = useCallback(
    async (memberId: string, memberName: string, file: File) => {
      try {
        const character = characters.find((candidate) => candidate.id === memberId);
        if (!character && !memberId.startsWith("persona:")) {
          await handleNpcPortraitUpload(memberName, file);
          return;
        }
        const avatar = await readBlobAsDataUrl(file).catch(() => {
          throw new Error(t("ui.game.gamesurfacecomponent.selectedImageUnreadable"));
        });
        if (character) {
          await uploadCharacterAvatar.mutateAsync({ id: memberId, avatar });
        } else {
          const encodedId = memberId.slice("persona:".length);
          const personaId = !["active", "default"].includes(encodedId) ? encodedId : personaInfo?.id;
          if (!personaId) throw new Error(localizeUi("ui.game.gamesurfacecomponent.noPersonaAvailableForPortrait"));
          await uploadPersonaAvatar.mutateAsync({ id: personaId, avatar, filename: file.name });
        }
        toast.success(localizeUi("ui.game.gamesurfacecomponent.value1PortraitUpdated", { value1: memberName }));
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToUpdateValue1Portrait", { value1: memberName }),
        );
      }
    },
    [characters, handleNpcPortraitUpload, localizeUi, personaInfo?.id, uploadCharacterAvatar, uploadPersonaAvatar, t],
  );

  const handleNpcPortraitGenerate = useCallback(
    async (npcName: string) => {
      if (!activeChatId) return;

      const displayName = cleanGameNpcDisplayName(npcName).trim();
      const normalizedName = normalizeNpcAvatarName(displayName);
      if (!normalizedName) return;

      if (!gameImageGenerationEnabled) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.enableGameImageGenerationAndChooseAnImageConnection"));
        return;
      }

      const currentNpcs = useGameModeStore.getState().npcs;
      const metadataNpc = Array.isArray(chatMeta.gameNpcs)
        ? (chatMeta.gameNpcs as GameNpc[]).find((npc) => normalizeNpcAvatarName(npc.name) === normalizedName)
        : null;
      const targetNpc =
        currentNpcs.find((npc) => normalizeNpcAvatarName(npc.name) === normalizedName) ??
        metadataNpc ??
        ({
          id: buildPartyNpcId(displayName),
          name: displayName,
          emoji: "👤",
          description: "",
          descriptionSource: "user",
          gender: null,
          pronouns: null,
          location: "",
          reputation: 0,
          notes: [],
        } satisfies GameNpc);

      setGeneratingNpcPortraitNames((current) => new Set(current).add(normalizedName));
      try {
        const result = await runGameAssetGeneration(
          {
            chatId: activeChatId,
            npcsNeedingAvatars: [
              {
                name: targetNpc.name,
                description: targetNpc.description ?? "",
                gender: targetNpc.gender ?? null,
                pronouns: targetNpc.pronouns ?? null,
              },
            ],
            forceNpcAvatarNames: [targetNpc.name],
            debugMode: useUIStore.getState().debugMode,
          },
          { allowPromptReview: true },
        );
        if (!result) return;
        await applyGeneratedAssets(result);
        const generated = result.generatedNpcAvatars.find(
          (avatar) => normalizeNpcAvatarName(avatar.name) === normalizeNpcAvatarName(targetNpc.name),
        );
        if (generated) {
          clearFailedNpcAvatars([targetNpc.name]);
          toast.success(localizeUi("ui.game.gamesurfacecomponent.value1PortraitGenerated", { value1: targetNpc.name }));
        } else {
          toast.error(
            localizeUi("ui.game.gamesurfacecomponent.noPortraitWasGeneratedForValue1", { value1: targetNpc.name }),
          );
        }
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToGenerateValue1Portrait", { value1: displayName }),
        );
      } finally {
        setGeneratingNpcPortraitNames((current) => {
          const next = new Set(current);
          next.delete(normalizedName);
          return next;
        });
      }
    },
    [
      activeChatId,
      applyGeneratedAssets,
      chatMeta.gameNpcs,
      clearFailedNpcAvatars,
      gameImageGenerationEnabled,
      runGameAssetGeneration,
      localizeUi,
    ],
  );

  /** The player's own look for an NPC (#10908). Empty text clears it, so pictures use the description again. */
  const handleNpcImageAppearanceSave = useCallback(
    async (npcName: string, imageAppearance: string) => {
      const chatId = activeChatId;
      if (!chatId) return;

      const target = normalizeGameNpcJournalName(npcName);
      if (!target) return;

      const look = imageAppearance.trim();
      try {
        await saveGameNpcsChange(chatId, (npcs) =>
          npcs.map((npc) => {
            if (normalizeGameNpcJournalName(npc.name) !== target) return npc;
            const { imageAppearance: _previous, ...rest } = npc;
            return look ? { ...rest, imageAppearance: look } : rest;
          }),
        );
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.npcImageAppearanceSaveFailed", {
            value1: cleanGameNpcDisplayName(npcName),
          }),
        );
        throw error;
      }
    },
    [activeChatId, saveGameNpcsChange, localizeUi],
  );

  const handleRemoveNpcFromJournal = useCallback(
    async (npcName: string) => {
      const chatId = activeChatId;
      if (!chatId) return;

      const target = normalizeGameNpcJournalName(npcName);
      if (!target) return;

      try {
        // In the same queue as look saves, so a look saving meanwhile cannot bring the NPC back.
        await saveGameNpcsChange(
          chatId,
          (npcs) => npcs.filter((npc) => normalizeGameNpcJournalName(npc.name) !== target),
          (journal) => pruneGameJournalNpc(journal, npcName),
        );
        toast.success(
          localizeUi("ui.game.gamesurfacecomponent.value1RemovedFromTheNpcJournal", {
            value1: cleanGameNpcDisplayName(npcName),
          }),
        );
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToRemoveValue1FromTheNpcJournal", { value1: npcName }),
        );
        throw error;
      }
    },
    [activeChatId, saveGameNpcsChange, localizeUi],
  );

  // Each NPC's newest voice pick, by chat, and the voice last saved for it: only that pick's failed save may undo it,
  // and it goes back to that voice, never to an earlier pick still saving or failed.
  const npcVoiceSavesRef = useRef(new Map<string, { save: symbol; saved: GameNpcVoice | null | undefined }>());

  const handleNpcVoiceChange = useCallback(
    async (npcName: string, voice: GameNpcVoice | null) => {
      const chatId = activeChatId;
      if (!chatId) return;

      const target = normalizeGameNpcJournalName(npcName);
      if (!target) return;

      // Only this NPC's voice changes: no voice is the automatic one, as in games from before #10907.
      const withVoice = (npcs: GameNpc[], nextVoice: GameNpcVoice | null | undefined) =>
        npcs.map((npc) => {
          if (normalizeGameNpcJournalName(npc.name) !== target) return npc;
          const { ttsVoice: _previous, ...rest } = npc;
          return nextVoice ? { ...rest, ttsVoice: nextVoice } : rest;
        });
      // The list on screen follows the cached chat, so the pick, and its undo, show in both at once. Answers to saves
      // sent before then leave it alone.
      const showVoice = (shown: GameNpcVoice | null | undefined) => {
        claimChatMetadataFields(chatId, ["gameNpcs"]);
        const cached = queryClient.getQueryData<Chat>(chatKeys.detail(chatId));
        const cachedNpcs = cached ? parseChatMetadata(cached.metadata).gameNpcs : null;
        const patched = Array.isArray(cachedNpcs)
          ? patchChatMetadata(cached, { gameNpcs: withVoice(cachedNpcs, shown) })
          : null;
        if (patched) syncCachedChat(queryClient, patched);
        const gameStore = useGameModeStore.getState();
        if (gameStore.activeSessionChatId === chatId) gameStore.setNpcs(withVoice(gameStore.npcs, shown));
      };
      const saveKey = `${chatId}\n${target}`;
      const save = Symbol(saveKey);
      const earlier = npcVoiceSavesRef.current.get(saveKey);
      const saved = earlier
        ? earlier.saved
        : useGameModeStore.getState().npcs.find((npc) => normalizeGameNpcJournalName(npc.name) === target)?.ttsVoice;
      npcVoiceSavesRef.current.set(saveKey, { save, saved });
      showVoice(voice);

      try {
        // Saved in order after the game's other NPC saves and to its newest list, so a removal or look saving meanwhile
        // stays (#10924).
        await saveGameNpcsChange(chatId, (npcs) => withVoice(npcs, voice));
        const pending = npcVoiceSavesRef.current.get(saveKey);
        if (pending) pending.saved = voice;
      } catch (error) {
        // Undo the pick only while no newer pick for this NPC has replaced it, and on screen only in its own game.
        const pending = npcVoiceSavesRef.current.get(saveKey);
        if (pending?.save === save) showVoice(pending.saved);
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToSaveValue1Voice", {
            value1: cleanGameNpcDisplayName(npcName),
          }),
        );
      } finally {
        if (npcVoiceSavesRef.current.get(saveKey)?.save === save) npcVoiceSavesRef.current.delete(saveKey);
      }
    },
    [activeChatId, queryClient, saveGameNpcsChange, localizeUi],
  );

  /** The chat's cached metadata follows every saved inventory, so a sync from it reads the same stacks. */
  const syncInventoryToChatCache = useCallback(
    (inventory: GameInventoryStack[]) => {
      if (!activeChatId) return;
      const detailKey = chatKeys.detail(activeChatId);
      const patchedChat = patchChatMetadata(queryClient.getQueryData<Chat>(detailKey), { gameInventory: inventory });
      if (patchedChat) queryClient.setQueryData(detailKey, patchedChat);
      const chatStore = useChatStore.getState();
      if (chatStore.activeChatId === activeChatId) {
        const patchedActiveChat = patchChatMetadata(chatStore.activeChat, { gameInventory: inventory });
        if (patchedActiveChat) chatStore.setActiveChat(patchedActiveChat);
      }
    },
    [activeChatId, queryClient],
  );

  /**
   * Every change the player makes goes to the server, which applies it to the stacks as saved and
   * writes the stacks, the detailed inventory and the journal together. Resolves to one result per
   * operation; throws when the request itself fails, and then nothing changed.
   */
  const sendInventory = useCallback(
    async <T extends { inventory: GameInventoryStack[]; playerStats?: PlayerStats; rulesetLive?: RulesetLiveStates }>(
      send: (chatId: string) => Promise<T>,
    ): Promise<T | null> => {
      if (!activeChatId) return null;
      // Anything read of the chat before this save holds older stacks. A metadata save already on its
      // way would write them back into the chat when it answers, so the fields this route writes
      // are claimed as newer, as a metadata save claims its own; a plain read still on its way is
      // called off. The save counts as on its way only once that is done.
      claimChatMetadataFields(activeChatId, ["gameInventory", "gameJournal"]);
      await queryClient.cancelQueries({ queryKey: chatKeys.detail(activeChatId) });
      const seq = ++inventoryCommitSeq.current.sent;
      let response: T;
      try {
        response = await send(activeChatId);
      } catch (error) {
        // A save that failed changed nothing and is settled, so the chat is read again: a change the
        // resync skipped while this save was on its way reaches the screen now.
        inventoryCommitSeq.current.applied = Math.max(inventoryCommitSeq.current.applied, seq);
        inventoryCommitSeq.current.skippedResync = false;
        void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
        throw error;
      }
      // Once the last save on its way has answered, a chat change skipped meanwhile is read again.
      const settle = () => {
        const state = inventoryCommitSeq.current;
        if (state.applied >= state.sent && state.skippedResync) {
          state.skippedResync = false;
          void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
        }
      };
      // The sheet a route wrote with the bag (a use, a rest) is ordered on its own: an answer older than one
      // whose sheet is already shown never puts that sheet back, while one overtaken only by a plain
      // inventory save, which carries no sheet, still has the newest.
      if (response.rulesetLive && seq > inventoryCommitSeq.current.sheetApplied) {
        inventoryCommitSeq.current.sheetApplied = seq;
        const shown = useGameStateStore.getState().current;
        // A game with no state before this (its first turn not taken) has one now, made by the route.
        if (shown?.chatId === activeChatId || !shown) {
          useGameStateStore
            .getState()
            .setGameState({ ...(shown ?? createEmptyGameState(activeChatId)), rulesetLive: response.rulesetLive });
        }
      }
      // The server applies requests in order, so an answer to an older one that arrives after a
      // newer one describes stacks that are already out of date: its results still count, but it
      // must not put an older inventory back on screen.
      if (seq < inventoryCommitSeq.current.applied) {
        settle();
        return response;
      }
      inventoryCommitSeq.current.applied = seq;
      const inventory = normalizeGameInventoryStacks(response.inventory);
      inventoryItemsRef.current = inventory;
      setInventoryItems(inventory);
      await queryClient.cancelQueries({ queryKey: chatKeys.detail(activeChatId) });
      syncInventoryToChatCache(inventory);
      const currentGameState = useGameStateStore.getState().current;
      if (response.playerStats && currentGameState?.chatId === activeChatId) {
        useGameStateStore.getState().setGameState({ ...currentGameState, playerStats: response.playerStats });
      }
      settle();
      return response;
    },
    [activeChatId, queryClient, syncInventoryToChatCache],
  );
  const commitInventory = useCallback(
    async (ops: GameInventoryOp[]): Promise<GameInventoryOpResult[]> => {
      const response = await sendInventory((chatId) =>
        api.post<{
          inventory: GameInventoryStack[];
          results: GameInventoryOpResult[];
          playerStats?: PlayerStats;
          foundOut?: string[];
        }>("/game/inventory", { chatId, ops }),
      );
      // A fake the sheet now shows for what it is was found out with this change (1.79).
      for (const line of response?.foundOut ?? []) toast.info(line);
      return response?.results ?? [];
    },
    [sendInventory],
  );

  const showInventoryNotification = useCallback((text: string, gain: boolean) => {
    setInventoryNotifications([{ text, gain }]);
    if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
    notificationTimerRef.current = setTimeout(() => setInventoryNotifications([]), 4000);
  }, []);

  /** What a refused inventory change says (see describeGameInventoryRefusal). */
  const inventoryRefusal = useCallback(
    (reason: string | undefined, value1: string, fallbackKey: string, who?: string) =>
      describeGameInventoryRefusal(localizeUi, reason, value1, fallbackKey, who),
    [localizeUi],
  );

  /** Who additions went to, one line per bag each went into (a ruleset that says what everyone
   *  carries may have shared them out), and in one message, what nobody could carry. */
  const announceAdditions = useCallback(
    (
      additions: ReadonlyArray<{
        name: string;
        result: { count?: number; placed?: Array<{ holder?: string; count: number }>; left?: number };
      }>,
      holder?: string,
    ) => {
      setInventoryNotifications(
        additions.flatMap(({ name, result }) =>
          (result.placed ?? [{ ...(holder ? { holder } : {}), count: result.count ?? 1 }]).map((share) => {
            const item = inventoryLabel(name, share.count);
            return {
              gain: true,
              text: share.holder
                ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoGained", { who: share.holder, item })
                : localizeUi("ui.game.gamesurfacecomponent.inventoryYouGained", { item }),
            };
          }),
        ),
      );
      if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
      notificationTimerRef.current = setTimeout(() => setInventoryNotifications([]), 4000);
      const left = additions.flatMap(({ name, result }) => (result.left ? [inventoryLabel(name, result.left)] : []));
      if (left.length > 0) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.leftBehindValue1", { value1: left.join(", ") }));
      }
    },
    [inventoryLabel, localizeUi],
  );

  /** An item added by name into one party member's bag (the player's without `holder`): onto that
   *  bag's stack of it, or a new stack. Resolves to the stack's id, so the screen can select it. */
  const handleAddInventoryItem = useCallback(
    async (addedItemName: string, holder?: string, among?: readonly string[]) => {
      if (!activeChatId) return null;
      try {
        const [result] = await commitInventory([
          among
            ? { op: "add", name: addedItemName, count: 1, among: [...among] }
            : { op: "add", name: addedItemName, count: 1, holder },
        ]);
        if (!result?.ok)
          throw new Error(
            inventoryRefusal(
              result?.reason,
              addedItemName,
              "ui.game.gamesurfacecomponent.failedToAddValue1ToInventory",
              among ? undefined : (holder ?? ""),
            ),
          );
        // Said by the name the stack it went onto is shown by, which may be a nickname.
        const landed = result.id ? inventoryItemsRef.current.find((stack) => stack.id === result.id) : undefined;
        const shownName = landed ? gameInventoryStackLabel(landed) : addedItemName;
        announceAdditions([{ name: shownName, result }], holder);
        toast.success(localizeUi("ui.game.gamesurfacecomponent.addedValue1ToInventory", { value1: shownName }));
        return result.id ?? null;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToAddValue1ToInventory", { value1: addedItemName }),
        );
        return null;
      }
    },
    [activeChatId, announceAdditions, commitInventory, inventoryRefusal, localizeUi],
  );

  /** Items picked from the ruleset, one of each, into one party member's bag (the player's without
   *  `holder`), in one change. Resolves to the stack the last one went onto, so the screen can select
   *  it. */
  const handleAddRulesetItems = useCallback(
    async (picks: ReadonlyArray<{ item: string; name: string }>, holder?: string, among?: readonly string[]) => {
      if (!activeChatId || picks.length === 0) return null;
      const names = picks.map((pick) => pick.name).join(", ");
      try {
        const results = await commitInventory(
          picks.map((pick) =>
            among
              ? { op: "add" as const, name: pick.name, item: pick.item, count: 1, among: [...among] }
              : { op: "add" as const, name: pick.name, item: pick.item, count: 1, holder },
          ),
        );
        const added = picks.filter((_, index) => results[index]?.ok);
        // A pick the ruleset no longer offers (a layer hides it, or its catalog changed since the
        // picker loaded) says so; anything else failed for another reason.
        const failedFor = (unoffered: boolean) =>
          picks
            .filter((_, index) => {
              const result = results[index];
              return !result?.ok && (result?.reason === "not-ruleset-item") === unoffered;
            })
            .map((pick) => pick.name)
            .join(", ");
        const unoffered = failedFor(true);
        const failed = failedFor(false);
        if (unoffered)
          toast.error(localizeUi("ui.game.gamesurfacecomponent.noLongerRulesetItemValue1", { value1: unoffered }));
        if (failed) {
          // One refusal says why when every other pick went in; several are named together.
          const refusedAt = results.findIndex((result) => result && !result.ok && result.reason !== "not-ruleset-item");
          const only = results.filter((result) => result && !result.ok && result.reason !== "not-ruleset-item");
          const refused = results[refusedAt];
          toast.error(
            only.length === 1 && refused && !refused.ok
              ? inventoryRefusal(
                  refused.reason,
                  failed,
                  "ui.game.gamesurfacecomponent.failedToAddValue1ToInventory",
                  among ? undefined : (holder ?? ""),
                )
              : localizeUi("ui.game.gamesurfacecomponent.failedToAddValue1ToInventory", { value1: failed }),
          );
        }
        if (added.length === 0) return null;
        const shown = added.map((pick) => pick.name).join(", ");
        // Each pick said where it went, when the party shared them out.
        const landed = picks.flatMap((pick, index) => {
          const result = results[index];
          return result?.ok ? [{ pick, result }] : [];
        });
        if (
          landed.some(
            ({ result }) =>
              result.placed &&
              result.placed.some((share) => gameInventoryBagKey(share.holder) !== gameInventoryBagKey(holder)),
          )
        ) {
          announceAdditions(
            landed.map(({ pick, result }) => ({ name: pick.name, result })),
            holder,
          );
        } else {
          showInventoryNotification(
            holder
              ? localizeUi("ui.game.gamesurfacecomponent.inventoryWhoGained", { who: holder, item: shown })
              : localizeUi("ui.game.gamesurfacecomponent.inventoryYouGained", { item: shown }),
            true,
          );
        }
        toast.success(localizeUi("ui.game.gamesurfacecomponent.addedValue1ToInventory", { value1: shown }));
        const last = [...results].reverse().find((result) => result?.ok);
        return last?.ok ? (last.id ?? null) : null;
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToAddValue1ToInventory", { value1: names }));
        return null;
      }
    },
    [activeChatId, announceAdditions, commitInventory, inventoryRefusal, showInventoryNotification, localizeUi],
  );

  /** One stack put on or taken off, bound or unbound, by whoever carries it. Resolves to the stack it
   *  is in afterwards, which is a new one when one item of a larger stack was taken into its own. */
  const handleWearInventoryStack = useCallback(
    async (stackId: string, wear: GameInventoryWear) => {
      if (!activeChatId) return null;
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
        return null;
      }
      try {
        const [result] = await commitInventory([{ op: wear, id: stackId }]);
        if (!result?.ok) {
          toast.error(
            inventoryRefusal(
              result?.reason,
              gameInventoryStackLabel(stack),
              "ui.game.gamesurfacecomponent.failedToChangeValue1",
            ),
          );
          return null;
        }
        return result.id ?? stackId;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToChangeValue1", {
            value1: gameInventoryStackLabel(stack),
          }),
        );
        return null;
      }
    },
    [activeChatId, commitInventory, inventoryRefusal, localizeUi],
  );

  /** An item's switch turned on or off (1.170): the flame of a flame tongue, out of a fight. */
  const handleSwitchInventoryStack = useCallback(
    async (stackId: string, on: boolean) => {
      if (!activeChatId) return null;
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
        return null;
      }
      try {
        const [result] = await commitInventory([{ op: "switch", id: stackId, on }]);
        if (!result?.ok) {
          toast.error(
            inventoryRefusal(
              result?.reason,
              gameInventoryStackLabel(stack),
              "ui.game.gamesurfacecomponent.failedToChangeValue1",
            ),
          );
          return null;
        }
        return result.id ?? stackId;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToChangeValue1", {
            value1: gameInventoryStackLabel(stack),
          }),
        );
        return null;
      }
    },
    [activeChatId, commitInventory, inventoryRefusal, localizeUi],
  );

  /** One stack turned into another of its forms (1.575), 0 as it was made. */
  const handleFormInventoryStack = useCallback(
    async (stackId: string, form: number) => {
      if (!activeChatId) return null;
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
        return null;
      }
      try {
        const [result] = await commitInventory([{ op: "form", id: stackId, form }]);
        if (!result?.ok) {
          toast.error(
            inventoryRefusal(
              result?.reason,
              gameInventoryStackLabel(stack),
              "ui.game.gamesurfacecomponent.failedToChangeValue1",
            ),
          );
          return null;
        }
        return result.id ?? stackId;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToChangeValue1", {
            value1: gameInventoryStackLabel(stack),
          }),
        );
        return null;
      }
    },
    [activeChatId, commitInventory, inventoryRefusal, localizeUi],
  );

  /** One stack set to a count: the +1 and -1 buttons, and whatever the player typed. Zero removes it. */
  const handleSetInventoryStackQuantity = useCallback(
    async (stackId: string, quantity: number) => {
      if (!activeChatId) return;
      // The latest saved inventory, not this render's: a second quick action builds on the first.
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
        return;
      }
      if (quantity === stack.quantity) return;
      try {
        const [result] = await commitInventory([{ op: "set", id: stackId, quantity }]);
        if (!result?.ok) {
          toast.error(
            inventoryRefusal(
              result?.reason,
              gameInventoryStackLabel(stack),
              "ui.game.gamesurfacecomponent.failedToChangeValue1",
              stack.holder ?? "",
            ),
          );
          return;
        }
        const after = result.now ?? 0;
        // What moved, which is more than this stack's own change when a count past one stack's worth
        // started new stacks after it.
        const moved = result.count ?? Math.abs(after - stack.quantity);
        const difference = quantity > stack.quantity ? moved : -moved;
        if (difference === 0) return;
        const item = inventoryLabel(gameInventoryStackLabel(stack), Math.abs(difference));
        if (difference > 0) {
          showInventoryNotification(localizeUi("ui.game.gamesurfacecomponent.inventoryYouGained", { item }), true);
          toast.success(
            localizeUi("ui.game.gamesurfacecomponent.addedCountValue1", {
              count: difference,
              value1: gameInventoryStackLabel(stack),
            }),
          );
          return;
        }
        showInventoryNotification(localizeUi("ui.game.gamesurfacecomponent.inventoryYouRemoved", { item }), false);
        toast.success(
          after === 0
            ? localizeUi("ui.game.gamesurfacecomponent.removedValue1FromInventory", {
                value1: gameInventoryStackLabel(stack),
              })
            : localizeUi("ui.game.gamesurfacecomponent.removedCountValue1", {
                count: -difference,
                value1: gameInventoryStackLabel(stack),
              }),
        );
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToChangeValue1", {
            value1: gameInventoryStackLabel(stack),
          }),
        );
      }
    },
    [activeChatId, commitInventory, showInventoryNotification, inventoryLabel, inventoryRefusal, localizeUi],
  );

  /** Part of a stack into a new stack beside it. Nothing about the item changes, only how it is piled. */
  const handleSplitInventoryStack = useCallback(
    async (stackId: string, size: number) => {
      if (!activeChatId) return null;
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) return null;
      try {
        const [result] = await commitInventory([{ op: "split", id: stackId, size }]);
        if (!result?.ok) return null;
        toast.success(
          localizeUi("ui.game.gamesurfacecomponent.splitCountValue1", {
            count: size,
            value1: gameInventoryStackLabel(stack),
          }),
        );
        return result.id ?? null;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToSplitValue1", {
            value1: gameInventoryStackLabel(stack),
          }),
        );
        return null;
      }
    },
    [activeChatId, commitInventory, localizeUi],
  );

  /** One stack poured into another stack of the same item, which keeps its place and its bag. */
  const handleMergeInventoryStacks = useCallback(
    async (fromId: string, intoId: string) => {
      if (!activeChatId) return;
      const into = inventoryItemsRef.current.find((entry) => entry.id === intoId);
      if (!into) return;
      try {
        const [result] = await commitInventory([{ op: "merge", from: fromId, into: intoId }]);
        if (result?.ok) toast.success(localizeUi("ui.game.gamesurfacecomponent.mergedValue1", { value1: into.name }));
        else {
          toast.error(
            inventoryRefusal(
              result?.reason,
              into.name,
              "ui.game.gamesurfacecomponent.failedToMergeValue1",
              into.holder ?? "",
            ),
          );
        }
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToMergeValue1", { value1: into.name }));
      }
    },
    [activeChatId, commitInventory, inventoryRefusal, localizeUi],
  );

  /** Some or all of one stack handed to another party member (the player without `to`). Resolves to
   *  the stack that received it. */
  const handleGiveInventoryStack = useCallback(
    async (stackId: string, to: string | undefined, count?: number) => {
      if (!activeChatId) return null;
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
        return null;
      }
      try {
        const [result] = await commitInventory([
          { op: "give", id: stackId, ...(to ? { to } : {}), ...(count ? { count } : {}) },
        ]);
        if (!result?.ok) {
          toast.error(
            inventoryRefusal(
              result?.reason,
              gameInventoryStackLabel(stack),
              "ui.game.gamesurfacecomponent.failedToGiveValue1",
              to ?? "",
            ),
          );
          return null;
        }
        const given = inventoryLabel(gameInventoryStackLabel(stack), result.count ?? stack.quantity);
        toast.success(
          to
            ? localizeUi("ui.game.gamesurfacecomponent.gaveValue1ToValue2", { value1: given, value2: to })
            : localizeUi("ui.game.gamesurfacecomponent.gaveValue1ToYou", { value1: given }),
        );
        return result.id ?? null;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToGiveValue1", { value1: gameInventoryStackLabel(stack) }),
        );
        return null;
      }
    },
    [activeChatId, commitInventory, inventoryLabel, inventoryRefusal, localizeUi],
  );

  /** A fight used one of an item: taken by name, the player's own bag first, since a fight sees one
   *  total per item. A line shown by a nickname is taken by the item's own name, which only ever finds
   *  that item. */
  const handleUseCombatInventoryItem = useCallback(
    async (itemName: string) => {
      if (!activeChatId) return;
      const normalizedItemName = normalizeInventoryName(itemName) || itemName;
      const spentName =
        fightInventoryLines.find((line) => gameInventoryNameKey(line.name) === gameInventoryNameKey(itemName))
          ?.ownName ?? normalizedItemName;
      // One of the ruleset's items that holds charges spends a use of them, not the item (#6909).
      const charged = combatItemEffects.some(
        (effect) => effect.charges && gameInventoryNameKey(effect.name) === gameInventoryNameKey(itemName),
      );
      try {
        const [result] = await commitInventory([
          charged
            ? { op: "charge", name: spentName, count: 1 }
            : { op: "take", name: spentName, count: 1, as: "used", worn: true },
        ]);
        if (!result?.ok) {
          toast.error(
            localizeUi("ui.game.gamesurfacecomponent.value1IsNoLongerInYourInventory", {
              value1: normalizedItemName,
            }),
          );
          return;
        }
        // One that came out of a fake is found out as it is used (1.79).
        const truly = result.revealed?.[0];
        showInventoryNotification(
          truly
            ? localizeUi("ui.game.gamesurfacecomponent.inventoryYouRevealed", { item: normalizedItemName, truly })
            : localizeUi("ui.game.gamesurfacecomponent.inventoryYouUsed", { item: normalizedItemName }),
          false,
        );
        toast.success(localizeUi("ui.game.gamesurfacecomponent.usedValue1", { value1: normalizedItemName }));
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToUseValue1", { value1: normalizedItemName }));
      }
    },
    [activeChatId, commitInventory, fightInventoryLines, combatItemEffects, showInventoryNotification, localizeUi],
  );

  /**
   * One stack given a nickname, or its own name back. It stays the same item, so it never merges into
   * anything; the detailed inventory follows on the server.
   */
  const handleRenameInventoryItem = useCallback(
    async (stackId: string, nextName: string) => {
      if (!activeChatId) return null;
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      if (!stack) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
        return null;
      }
      try {
        const [result] = await commitInventory([{ op: "rename", id: stackId, name: nextName }]);
        if (!result?.ok || !result.id) {
          toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStackIsNoLongerInYourInventory"));
          return null;
        }
        const renamed = inventoryItemsRef.current.find((entry) => entry.id === result.id);
        const resolvedName = renamed ? gameInventoryStackLabel(renamed) : nextName;
        if (resolvedName !== gameInventoryStackLabel(stack)) {
          toast.success(
            localizeUi("ui.game.gamesurfacecomponent.renamedValue1ToValue2", {
              value1: gameInventoryStackLabel(stack),
              value2: resolvedName,
            }),
          );
        }
        return result.id;
      } catch (error) {
        toastError(
          error,
          localizeUi("ui.game.gamesurfacecomponent.failedToRenameValue1ToValue2", {
            value1: gameInventoryStackLabel(stack),
            value2: nextName,
          }),
        );
        return null;
      }
    },
    [activeChatId, commitInventory, localizeUi],
  );

  /** Two stacks trade places. Swapped on screen at once and rolled back if the save fails. */
  const handleSwapInventoryStacks = useCallback(
    async (firstId: string, secondId: string) => {
      if (!activeChatId || firstId === secondId) return;
      const previousInventory = inventoryItemsRef.current;
      const swapped = swapGameInventoryStacks(previousInventory, firstId, secondId);
      if (swapped === previousInventory) return;
      inventoryItemsRef.current = swapped;
      setInventoryItems(swapped);
      try {
        await commitInventory([{ op: "swap", first: firstId, second: secondId }]);
      } catch (error) {
        // Rolled back only if no newer change superseded this one.
        if (inventoryItemsRef.current === swapped) {
          inventoryItemsRef.current = previousInventory;
          setInventoryItems(previousInventory);
        }
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToReorderInventory"));
      }
    },
    [activeChatId, commitInventory, localizeUi],
  );

  const handleEditSegment = useCallback(
    (messageId: string, segmentIndex: number, edit: GameSegmentEdit) => {
      if (!messageId) return;
      const payload = serializeGameSegmentEdit(edit);
      if (!payload) return;
      invalidateTranslation(messageId);
      const key = `segmentEdit:${messageId}:${segmentIndex}`;
      setSegmentEdits((prev) => {
        const next = new Map(prev);
        next.set(`${messageId}:${segmentIndex}`, payload);
        return next;
      });
      api
        .patch(`/chats/${activeChatId}/metadata`, { [key]: payload })
        .catch((error) => toastError(error, localizeUi("ui.game.gamesurfacecomponent.segmentChangeSaveFailed")));

      if (payload.readableContent) {
        upsertReadableJournalEntry({
          type: payload.readableType ?? "note",
          content: payload.readableContent,
          sourceMessageId: messageId,
          sourceSegmentIndex: segmentIndex,
        });
      }
    },
    [activeChatId, localizeUi, upsertReadableJournalEntry],
  );

  const handleDeleteSegment = useCallback(
    (messageId: string, segmentIndex: number) => {
      if (!messageId) return;
      invalidateTranslation(messageId);
      const key = `segmentDelete:${messageId}:${segmentIndex}`;
      setSegmentDeletes((prev) => {
        const next = new Set(prev);
        next.add(`${messageId}:${segmentIndex}`);
        return next;
      });
      api
        .patch(`/chats/${activeChatId}/metadata`, { [key]: true })
        .catch((error) => toastError(error, localizeUi("ui.game.gamesurfacecomponent.segmentChangeSaveFailed")));
    },
    [activeChatId, localizeUi],
  );

  const applySavedMessageRegex = useSavedMessageRegex(activeChatId);
  const handleEditMessage = useCallback(
    (messageId: string, content: string) => {
      invalidateTranslation(messageId);
      // A DM turn's editor holds only its action: the edit changes the action, and the DM's scene and directions are
      // written back unchanged.
      const edited = messages.find((m) => m.id === messageId);
      const original = edited?.content;
      if (original && hasGameDmTag(original)) {
        const parts = readGameDmTurn(original);
        // The editor starts from the action alone (editContent), so the edited text is the whole new action. A
        // ((note)) typed into it joins the DM's notes.
        // A turn with no action (only the DM's scene or notes) can't be edited, so nothing typed here is ever
        // mistaken for public words over a private note.
        const { text: action, asides } = splitGameDmAsides(content);
        content = writeGameDmTurn({
          action,
          narration: parts.narration,
          directions: [...parts.directions, ...asides],
        });
      } else if (dmInputMode && edited?.role === "user" && findGameDmAsides(content).length) {
        // A ((note)) the DM adds while editing a plain message is a secret note too, the same as in the composer:
        // written as a direction, so the story's readers and the guests never see it.
        const { text, asides } = splitGameDmAsides(content);
        content = writeGameDmTurn({ action: text, directions: asides });
      }
      updateMessage.mutate({ messageId, content: applySavedMessageRegex(edited, content) });
    },
    [applySavedMessageRegex, dmInputMode, messages, t, updateMessage],
  );

  const [gameInputFocusToken, setGameInputFocusToken] = useState(0);

  // Wheel-nav state. `messageOffset` is how many assistant turns back the player is
  // currently reviewing (0 = present). `nextActionToken` is bumped each time a
  // background click should fire the Next/Return action inside GameNarration.
  const [messageOffset, setMessageOffset] = useState(0);
  const [nextActionToken, setNextActionToken] = useState(0);
  // Reset offset on chat switch so we never review the wrong chat's history.
  useEffect(() => {
    setMessageOffset(0);
    setNextActionToken(0);
  }, [activeChatId]);

  // The actual wheel-nav clamp comes from GameNarration — it knows how many flat
  // log entries exist. Until it reports, we conservatively cap at 0 (wheel-up no-op).
  const [wheelNavMaxOffset, setWheelNavMaxOffset] = useState(0);
  const handleMaxNavOffsetChange = useCallback((max: number) => setWheelNavMaxOffset(max), []);

  // Click / Next while reviewing past: step ONE entry forward. Symmetric with
  // wheel-down. The dedicated Return button (rendered separately) jumps home in one shot.
  const handleStepForward = useCallback(() => {
    setMessageOffset((curr) => Math.max(0, curr - 1));
  }, []);
  const handleReturnToLatest = useCallback(() => {
    setMessageOffset(0);
  }, []);

  // Document-level wheel + click listener for game-mode wheel navigation.
  // Window-level wheel + click listener for game-mode wheel navigation. Capture phase
  // so nothing can stopPropagation us out of the loop. We skip events that originate
  // inside any interactive UI element or overlay panel — buttons, links, inputs, ARIA
  // roles, and any container marked `[data-game-skip-bg-nav="true"]`. Everything else
  // (the chat card body, sprites, the bg image, empty space) navs.
  const lastWheelAtRef = useRef(0);
  useEffect(() => {
    if (!gameMiddleMouseNav) return;
    const max = wheelNavMaxOffset;

    const SKIP_SELECTOR = [
      "button",
      "a",
      "input",
      "textarea",
      "select",
      "label",
      '[role="button"]',
      '[role="link"]',
      '[role="dialog"]',
      '[role="menu"]',
      '[role="menuitem"]',
      '[role="tab"]',
      '[role="tablist"]',
      '[role="slider"]',
      '[role="checkbox"]',
      '[role="switch"]',
      '[role="combobox"]',
      '[role="listbox"]',
      '[role="option"]',
      "[data-radix-popper-content-wrapper]",
      '[data-game-skip-bg-nav="true"]',
    ].join(",");
    const inSkipUi = (target: EventTarget | null): Element | null => {
      if (!(target instanceof Element)) return null;
      return target.closest(SKIP_SELECTOR);
    };

    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      if (event.ctrlKey) return;
      if (inSkipUi(event.target)) return;
      const now = Date.now();
      // Throttle ~60ms so a single physical scroll-tick doesn't fire many times on touchpads.
      if (now - lastWheelAtRef.current < 60) return;
      lastWheelAtRef.current = now;
      if (event.deltaY < 0) {
        setMessageOffset((curr) => Math.min(curr + 1, max));
      } else {
        setMessageOffset((curr) => (curr > 0 ? curr - 1 : 0));
      }
    };

    const onClick = (event: MouseEvent) => {
      if (event.button !== 0) return;
      if (inSkipUi(event.target)) return;
      setNextActionToken((t) => t + 1);
    };

    window.addEventListener("wheel", onWheel, { capture: true, passive: true });
    window.addEventListener("click", onClick, { capture: true });
    return () => {
      window.removeEventListener("wheel", onWheel, { capture: true } as EventListenerOptions);
      window.removeEventListener("click", onClick, { capture: true } as EventListenerOptions);
    };
  }, [gameMiddleMouseNav, wheelNavMaxOffset]);

  // Two-stage interrupt:
  //   1. Player clicks Interrupt → narration pauses (modal pre-empts further reading)
  //      and we stash a *candidate* with the truncation we'd apply on commit.
  //   2. Modal confirms via Yes ("risky") or Force Interrupt ("force"). On commit
  //      we move the candidate into `pendingInterrupt` with a mode tag. Risky mode
  //      tells the GM (system message) about the interrupt; force mode does not.
  // Nothing is mutated server-side until the player presses Send.
  const [interruptCandidate, setInterruptCandidate] = useState<{
    chatId: string | null;
    messageId: string | null;
    truncatedContent: string | null;
  } | null>(null);
  const [interruptModalOpen, setInterruptModalOpen] = useState(false);
  const [pendingInterrupt, setPendingInterrupt] = useState<{
    chatId: string | null;
    messageId: string | null;
    truncatedContent: string | null;
    mode: "risky" | "force";
  } | null>(null);

  const createMessage = useCreateMessage(activeChatId);

  const handleInterruptRequest = useCallback(
    ({ messageId, truncatedContent }: { messageId: string | null; truncatedContent: string | null }) => {
      setInterruptCandidate({ chatId: activeChatId, messageId, truncatedContent });
      setInterruptModalOpen(true);
    },
    [activeChatId],
  );

  const handleInterruptCancel = useCallback(() => {
    setPendingInterrupt(null);
    setInterruptCandidate(null);
    setInterruptModalOpen(false);
  }, []);

  const closeInterruptModal = useCallback(() => {
    // Player declined ("No"): clear candidate so narration can resume.
    setInterruptModalOpen(false);
    setInterruptCandidate(null);
  }, []);

  const confirmInterrupt = useCallback(
    (mode: "risky" | "force") => {
      if (!interruptCandidate) {
        setInterruptModalOpen(false);
        return;
      }
      useChatStore.getState().stopGeneration(activeChatId ?? undefined);
      setPendingInterrupt({ ...interruptCandidate, mode });
      setInterruptModalOpen(false);
      setInterruptCandidate(null);
      setGameInputFocusToken((t) => t + 1);
    },
    [activeChatId, interruptCandidate],
  );

  // If the assistant message changes (new GM turn arrived) or the player switches chats,
  // any pending anchor is stale — drop it.
  const pendingInterruptMessageId = pendingInterrupt?.messageId ?? null;
  const pendingInterruptChatId = pendingInterrupt?.chatId ?? null;
  useEffect(() => {
    if (!pendingInterrupt) return;
    if (pendingInterruptChatId !== activeChatId) {
      setPendingInterrupt(null);
      return;
    }
    const latestAssistantId = latestAssistantMsg?.id ?? null;
    if (pendingInterruptMessageId && latestAssistantId && pendingInterruptMessageId !== latestAssistantId) {
      setPendingInterrupt(null);
      return;
    }
    if (pendingInterruptMessageId) {
      const stillExists = messages.some((m) => m.id === pendingInterruptMessageId);
      if (!stillExists) setPendingInterrupt(null);
    }
  }, [
    activeChatId,
    latestAssistantMsg?.id,
    messages,
    pendingInterrupt,
    pendingInterruptChatId,
    pendingInterruptMessageId,
  ]);

  // Same staleness rules apply to the unconfirmed candidate.
  useEffect(() => {
    if (!interruptCandidate) return;
    if (interruptCandidate.chatId !== activeChatId) {
      setInterruptCandidate(null);
      setInterruptModalOpen(false);
      return;
    }
    const latestAssistantId = latestAssistantMsg?.id ?? null;
    if (interruptCandidate.messageId && latestAssistantId && interruptCandidate.messageId !== latestAssistantId) {
      setInterruptCandidate(null);
      setInterruptModalOpen(false);
    }
  }, [activeChatId, interruptCandidate, latestAssistantMsg?.id]);

  // The narration pauses while the modal is open (pre-confirm) OR while a
  // pending interrupt is in flight (post-confirm, awaiting send/Resume).
  // `interruptCommitted` is the post-confirm subset — it gates the Resume button
  // and the early input reveal so neither shows behind the confirmation modal.
  const interruptPending =
    (interruptModalOpen || !!pendingInterrupt) && (pendingInterrupt?.chatId ?? activeChatId) === activeChatId;
  const interruptCommitted = !!pendingInterrupt && pendingInterrupt.chatId === activeChatId;
  const pendingInterruptMode = pendingInterrupt?.mode ?? null;

  const partyMembers = useMemo(() => {
    const config = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
    const ids = mergeUniqueIds(getActivePartyIds(chatMeta), chatCharacterIds);
    const npcByPartyId = buildPartyNpcLookup(npcs, chatMeta.gameNpcs);
    const baseMembers = ids
      .map((id) => {
        const c = characters.find((ch) => ch.id === id);
        if (c) {
          const fromMap = characterMap.get(c.id);
          return {
            id: c.id,
            name: c.name,
            avatarUrl: c.avatarUrl ?? null,
            avatarCrop: c.avatarCrop ?? fromMap?.avatarCrop ?? null,
            combatIcon: c.combatIcon ?? null,
            nameColor: fromMap?.nameColor,
            dialogueColor: fromMap?.dialogueColor,
            canRemove: true,
          };
        }

        const npc = npcByPartyId.get(id);
        if (!npc) return null;
        return {
          id,
          name: npc.name,
          avatarUrl: npc.avatarUrl ?? null,
          canRemove: true,
        };
      })
      .filter(Boolean) as GamePartyMemberInfo[];

    // A Dungeon Master plays no character in the story (constants/game-dm-mode.ts).
    if (gameDm.mode === "player") {
      // No player entry.
    } else if (personaInfo?.name) {
      const configPersonaId = (config?.personaId as string | undefined) ?? null;
      const personaId = configPersonaId ? `persona:${configPersonaId}` : "persona:active";
      if (!baseMembers.some((m) => m.id === personaId)) {
        baseMembers.unshift({
          id: personaId,
          name: personaInfo.name,
          avatarUrl: personaInfo.avatarUrl ?? null,
          avatarCrop: personaInfo.avatarCrop ?? null,
          combatIcon: personaInfo.combatIcon ?? null,
          nameColor: personaInfo.nameColor,
          dialogueColor: personaInfo.dialogueColor,
          canRemove: false,
        });
      }
    } else {
      // No persona selected — add a default "Player" entry
      if (!baseMembers.some((m) => m.id === "persona:default")) {
        baseMembers.unshift({
          id: "persona:default",
          name: "Player",
          avatarUrl: null,
          canRemove: false,
        });
      }
    }

    // The room's other players, each right after the host.
    for (const guest of roomHumans?.guests ?? []) {
      if (baseMembers.some((m) => m.id === guest.id)) continue;
      baseMembers.splice(1, 0, { id: guest.id, name: guest.name, avatarUrl: null, canRemove: false });
    }

    return baseMembers;
  }, [chatCharacterIds, chatMeta, characters, characterMap, npcs, personaInfo, roomHumans, gameDm.mode]);

  // The names a DM move can pick (GameDmTools): the party, and in a room the other players' characters.
  // The DM tools add to the DM's private notes and open the DM screen in the Session window.
  const handleDmNote = useCallback(
    // True once saved, so the tools keep the answer when the save fails.
    async (text: string): Promise<boolean> => {
      if (!activeChatId || !text.trim()) return false;
      try {
        // Added to what is saved now, not to what this screen last saw: another open tab may have added notes.
        const meta = await readFreshDmMeta(activeChatId);
        const current = typeof meta.gameDmNotes === "string" ? meta.gameDmNotes.trim() : "";
        await updateChatMetadata.mutateAsync({
          id: activeChatId,
          gameDmNotes: current ? `${current}\n\n${text.trim()}` : text.trim(),
        });
        toast.success(t("game.dm.tools.noted"));
        return true;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("game.dm.panel.saveFailed"));
        return false;
      }
    },
    [activeChatId, t, updateChatMetadata],
  );
  // The DM screen opens over the whole game; Shift+D opens it and Esc closes it.
  const dmPaneWide = useOverhaulStore((state) => state.gamePaneWide);
  const openDmScreen = useCallback(() => setDmScreenOpen(true), []);
  const openDmSettings = useCallback(() => {
    setDmScreenOpen(false);
    askGameDmSettings();
    setSessionPanelTab("dm");
    // The Session window may be a bubble that was never opened, or tucked into Chat Settings: open it the way its
    // own bubble or section would, so the DM settings always show.
    const windows = useFloatingWindowStore.getState();
    const id = CHAT_CONTROL_WINDOW_IDS.session;
    const layout = windows.layouts[id];
    if (layout?.docked) {
      useUIStore.getState().setChatSettingsSectionExpanded(id, true);
      windows.openWindow(CHAT_SETTINGS_WINDOW_ID);
      return;
    }
    const bubble = document.querySelector<HTMLButtonElement>(
      `button[data-window="${CSS.escape(id)}"][data-minimized="true"], button[data-window-opener="${CSS.escape(id)}"][aria-expanded="false"]`,
    );
    if (bubble) bubble.click();
    else windows.openWindow(id);
  }, []);
  const handleKeepDmFight = useCallback(
    async (text: string): Promise<boolean> => {
      if (!activeChatId || !text.trim()) return false;
      const fight = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: text.trim() };
      try {
        const meta = await readFreshDmMeta(activeChatId);
        const current = Array.isArray(meta.gameDmFights) ? (meta.gameDmFights as GameDmFight[]) : [];
        await updateChatMetadata.mutateAsync({ id: activeChatId, gameDmFights: [...current, fight].slice(-12) });
        toast.success(t("game.dm.tools.fightKept"));
        return true;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("game.dm.panel.saveFailed"));
        return false;
      }
    },
    [activeChatId, t, updateChatMetadata],
  );
  useEffect(() => {
    if (gameDm.mode === "ai") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      // Shift+D, so D stays free for walking (WASD) where the game has it.
      const target = event.target as HTMLElement | null;
      // Esc closes the screen from anywhere, its own fields included; Shift+D never fires while typing.
      if (event.key === "Escape" && dmScreenOpen) {
        event.preventDefault();
        setDmScreenOpen(false);
        return;
      }
      if (
        target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']")
      )
        return;
      if (event.key === "Escape" && dmScreenOpen) {
        event.preventDefault();
        setDmScreenOpen(false);
      } else if (event.shiftKey && (event.key === "d" || event.key === "D") && !dmScreenOpen) {
        event.preventDefault();
        setDmScreenOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dmScreenOpen, gameDm.mode]);
  // Another game never opens with this one's DM screen over it.
  useEffect(() => setDmScreenOpen(false), [activeChatId]);
  // Focus moves into the DM screen when it opens and back where it was when it closes.
  const dmScreenRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!dmScreenOpen) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dmScreenRef.current?.focus();
    return () => before?.focus();
  }, [dmScreenOpen]);
  const dmPartyNames = useMemo(() => [...new Set(partyMembers.map((member) => member.name))], [partyMembers]);

  /** Whose bags the inventory screen shows: the player first (no holder), then the party in order,
   *  then anybody who has left the party but still carries something. */
  // A ruleset game with no persona plays its first character card as the player, as the server
  // and the fight do, so the player's own bag is that character's and is named after them rather
  // than standing beside their bag as a second one called "Player".
  const inventoryStandIn = useMemo(() => {
    const player = partyMembers.find((member) => member.id.startsWith("persona:"));
    if (gameRuleset.status !== "ok" || player?.id !== "persona:default") return undefined;
    const first = (Array.isArray(chatMeta.gameCharacterCards) ? chatMeta.gameCharacterCards : [])[0] as
      { name?: unknown } | undefined;
    return typeof first?.name === "string" && first.name.trim() ? first.name.trim() : undefined;
  }, [partyMembers, gameRuleset.status, chatMeta.gameCharacterCards]);
  // What a Game Master put in that card's own name before it was read as the player's is the
  // player's bag too, so the window shows one bag for them.
  const inventoryShown = useMemo(() => {
    if (!inventoryStandIn) return inventoryItems;
    return gameInventoryFoldStandIn(inventoryItems, inventoryStandIn);
  }, [inventoryItems, inventoryStandIn]);

  const inventoryBags = useMemo(() => {
    const player = partyMembers.find((member) => member.id.startsWith("persona:"));
    const firstCardName = inventoryStandIn;
    const bags: Array<{ holder?: string; name: string }> = [
      { name: firstCardName ?? player?.name ?? localizeUi("ui.game.gameinventory.you") },
    ];
    const seen = new Set<string>([""]);
    const addBag = (name: string) => {
      const key = gameInventoryBagKey(name);
      if (!key || seen.has(key)) return;
      seen.add(key);
      bags.push({ holder: name, name });
    };
    const playsAs = firstCardName ? gameInventoryBagKey(firstCardName) : "";
    for (const member of partyMembers)
      if (!member.id.startsWith("persona:") && gameInventoryBagKey(member.name) !== playsAs) addBag(member.name);
    for (const stack of inventoryShown) if (stack.holder) addBag(stack.holder);
    return bags;
  }, [partyMembers, inventoryShown, localizeUi, inventoryStandIn]);

  const combatAvatarCandidates = useMemo(() => {
    const candidatesByName = new Map<string, GamePartyMemberInfo>();
    const addCandidate = (candidate: GamePartyMemberInfo) => {
      const normalizedName = normalizeSceneAssetName(candidate.name);
      if (!normalizedName) return;
      const existing = candidatesByName.get(normalizedName);
      if (!existing || (!existing.avatarUrl && candidate.avatarUrl) || (!existing.combatIcon && candidate.combatIcon)) {
        candidatesByName.set(normalizedName, candidate);
      }
    };

    for (const member of partyMembers) addCandidate(member);
    if (Array.isArray(chatMeta.gameNpcs)) {
      for (const rawNpc of chatMeta.gameNpcs) {
        if (!rawNpc || typeof rawNpc !== "object") continue;
        const npc = rawNpc as Partial<GameNpc>;
        if (typeof npc.name !== "string" || !npc.name.trim()) continue;
        addCandidate({
          id: typeof npc.id === "string" && npc.id.trim() ? npc.id : `npc:${normalizeSceneAssetName(npc.name)}`,
          name: npc.name,
          avatarUrl: typeof npc.avatarUrl === "string" ? npc.avatarUrl : null,
          canRemove: false,
        });
      }
    }
    for (const character of characters) {
      addCandidate({
        id: character.id,
        name: character.name,
        avatarUrl: character.avatarUrl ?? null,
        avatarCrop: character.avatarCrop ?? null,
        combatIcon: character.combatIcon ?? null,
        nameColor: character.nameColor,
        dialogueColor: character.dialogueColor,
        canRemove: false,
      });
    }
    for (const npc of npcs) {
      addCandidate({
        id: npc.id,
        name: npc.name,
        avatarUrl: npc.avatarUrl ?? null,
        canRemove: false,
      });
    }
    for (const presentCharacter of (gameSnapshot?.presentCharacters as SceneAssetPresentCharacter[] | undefined) ??
      []) {
      const name = typeof presentCharacter.name === "string" ? presentCharacter.name.trim() : "";
      if (!name) continue;
      addCandidate({
        id: `present:${normalizeSceneAssetName(name)}`,
        name,
        avatarUrl:
          typeof presentCharacter.avatarPath === "string" && presentCharacter.avatarPath.trim()
            ? presentCharacter.avatarPath
            : null,
        avatarCrop: normalizeAvatarCrop(presentCharacter.avatarCrop),
        canRemove: false,
      });
    }
    if (personaInfo?.name) {
      addCandidate({
        id: "persona:active",
        name: personaInfo.name,
        avatarUrl: personaInfo.avatarUrl ?? null,
        avatarCrop: personaInfo.avatarCrop ?? null,
        combatIcon: personaInfo.combatIcon ?? null,
        nameColor: personaInfo.nameColor,
        dialogueColor: personaInfo.dialogueColor,
        canRemove: false,
      });
    }
    for (const [normalizedName, avatarUrl] of npcAvatarLookup.entries()) {
      const existing = candidatesByName.get(normalizedName);
      if (existing) {
        if (!existing.avatarUrl) {
          candidatesByName.set(normalizedName, { ...existing, avatarUrl });
        }
        continue;
      }
      candidatesByName.set(normalizedName, {
        id: `avatar:${normalizedName}`,
        name: normalizedName,
        avatarUrl,
        canRemove: false,
      });
    }

    return Array.from(candidatesByName.values());
  }, [
    characters,
    chatMeta.gameNpcs,
    gameSnapshot?.presentCharacters,
    npcAvatarLookup,
    npcs,
    partyMembers,
    personaInfo,
  ]);
  const partyFightPictures = useMemo(
    () =>
      Object.fromEntries(
        combatAvatarCandidates.flatMap((member) => {
          const picture = combatTokenSprite(member);
          return picture ? [[member.name, picture]] : [];
        }),
      ),
    [combatAvatarCandidates],
  );

  // Party-side combatants can be generated from story NPCs or restored from an
  // older snapshot before their avatar was known. Re-check the wider character,
  // NPC, present-character, and persona avatar pool whenever it changes so
  // allies do not fall back to initials while their cards already have images.
  useEffect(() => {
    if (!combatParty) return;
    const hydratedParty = hydrateCombatPartyAvatars(combatParty, combatAvatarCandidates);
    if (hydratedParty !== combatParty) setCombatParty(hydratedParty);
  }, [combatAvatarCandidates, combatParty]);

  const handleRemovePartyMemberFromBar = useCallback(
    async (member: { id: string; name: string; canRemove?: boolean }) => {
      if (!activeChatId || !member.canRemove) return;
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.game.gamesurfacecomponent.removePartyMember"),
        message: localizeUi("ui.game.gamesurfacecomponent.removeValue1FromTheActivePartyTheirGameCharacter", {
          value1: member.name,
        }),
        confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
        cancelLabel: localizeUi("game.partyLeave.keep"),
        tone: "destructive",
        chatStyle: true,
      });
      if (!confirmed) return;

      setRemovingPartyMemberId(member.id);
      try {
        await removePartyMember.mutateAsync({ chatId: activeChatId, characterName: member.name });
      } finally {
        setRemovingPartyMemberId(null);
      }
    },
    [activeChatId, removePartyMember, localizeUi],
  );

  // Effective combat style: active encounter pin ?? runtime metadata override
  // (settings drawer) ?? wizard setup choice ?? legacy default "classic". An id
  // this client has not registered plays as classic (#8109).
  const savedCombatSetup = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
  // Older rooms may predate shared fights. Keep the solo preference intact.
  const combatSetupConfig = useMemo<Record<string, unknown> | undefined>(
    () => (hostedRoom ? { ...savedCombatSetup, combatDirector: true } : savedCombatSetup),
    [hostedRoom, savedCombatSetup],
  );
  // A style the game's ruleset leaves out (`combat.styles`, 1.379) plays as the first it lists; a fight
  // already pinned keeps its own.
  // A narrated fight's save holds no party to restore, so its own pin is read off the metadata too: in a
  // room the server makes it.
  const savedNarratedFight = narratedFightOn(chatMeta);
  const effectiveCombatStyle: GameCombatStyle = resolveCombatStyle(
    combatPinnedStyle ??
      (savedNarratedFight ? "narrated" : null) ??
      gameRoomCombatStyle(
        rulesetCombatStyle(
          gameRuleset.status === "ok" ? gameRuleset.definition : null,
          (chatMeta.gameCombatStyle as GameCombatStyle | undefined) ??
            (combatSetupConfig?.combatStyle as GameCombatStyle | undefined),
          listCombatStyles(),
          { marinara: marinaraPlaysCya(chatMeta) },
        ),
        hostedRoom,
      ),
  );
  const combatStyleSurface = getCombatStyle(effectiveCombatStyle);
  // Narrated: the Game Master tells fights in the story. The scene's state says one is on; no battle
  // screen opens and nothing is generated for it.
  const fightsNarrated = effectiveCombatStyle === "narrated";
  fightsNarratedRef.current = fightsNarrated;
  const inNarratedFight = gameState === "combat" && (combatPinnedStyle === "narrated" || savedNarratedFight);
  // It is over when the state leaves combat, whoever changed it.
  useEffect(() => {
    if (combatPinnedStyle !== "narrated" || gameState === "combat") return;
    combatStyleStartedMessageIdRef.current = null;
    setCombatPinnedStyle(null);
    setCombatStartMessageId(null);
  }, [combatPinnedStyle, gameState]);
  // A style that keeps its own state (#8109) counts as an active fight while it says so.
  const combatStyleActive = useSyncExternalStore(
    combatStyleSurface.subscribe ?? subscribeNever,
    () => !!activeChatId && (combatStyleSurface.isActive?.(activeChatId) ?? false),
  );
  const combatUiActive = gameState === "combat" && ((!!combatParty && !!combatEnemies) || combatStyleActive);
  // The Experience's own music (Capability API 1.345): its fight track in a fight, else the track the
  // Engine picked for here (the story's cue, the place's, the pack's default), over the Engine's own
  // music. The player's own music source wins, and their volumes and mute apply as to any music.
  const experienceMusic = mapPackQuery.data?.music;
  const experienceTrack = experienceMusic
    ? (combatUiActive || inNarratedFight) && experienceMusic.combat
      ? experienceMusic.combat
      : (storyJournalQuery.data?.music ?? null)
    : null;
  const experienceTrackUrl = experienceTrack ? (experienceMusic?.urls[experienceTrack] ?? null) : null;
  useEffect(() => {
    if (useMusicDjPlayerMusic || replayActive) {
      audioManager.setExperienceMusic(null, { resume: false });
      return;
    }
    if (!mapPackId || !experienceTrack || !experienceTrackUrl) {
      audioManager.setExperienceMusic(null);
      return;
    }
    audioManager.setExperienceMusic({ tag: `experience:${mapPackId}:${experienceTrack}`, url: experienceTrackUrl });
  }, [experienceTrack, experienceTrackUrl, mapPackId, replayActive, useMusicDjPlayerMusic]);
  useEffect(() => () => audioManager.setExperienceMusic(null, { resume: false }), []);
  // The overworld: a game with a world opens on it, and the player can switch to the scene
  // view and back. A fight, a replay and a package that draws the game itself keep their own screens.
  // A dungeon, cave or station map the Game Master opened with [map:] is shown over everything else,
  // until the player switches to the scene or the party leaves by the way out.
  // Read as the Engine reads it, so a map that does not read is no map and never hides the scene.
  const dungeonMapOpen = useMemo(() => gameDungeonMapFromMetadata(chatMeta) !== null, [chatMeta]);
  const dungeonShown =
    dungeonMapOpen && chatMeta.gameDungeonView !== "scene" && !experienceOwnsGame && !combatUiActive && !replayActive;
  // The view switches live in Game controls; on a phone its sheet covers the new view, so a switch closes it.
  const handleToggleDungeonView = useCallback(() => {
    updateChatMetadata.mutate({ id: activeChatId, gameDungeonView: dungeonShown ? "scene" : "map" });
    closeChatControlSheet(CHAT_CONTROL_WINDOW_IDS.gameControls);
  }, [activeChatId, dungeonShown, updateChatMetadata]);
  const overworldShown =
    !dungeonShown &&
    (gameWorld !== null || gameWorldPending) &&
    chatMeta.gameWorldView !== "scene" &&
    !experienceOwnsGame &&
    !combatUiActive &&
    !replayActive;
  // The town the party is in is the overworld's other side: entered from it, left to it.
  const townShown = overworldShown && chatMeta.gameWorldView === "town";
  const setWorldView = useCallback(
    (view: "overworld" | "scene" | "town") => updateChatMetadata.mutate({ id: activeChatId, gameWorldView: view }),
    [activeChatId, updateChatMetadata],
  );
  // Back from the scene view to the side of the world the player left in this game: the overworld or the
  // town. Another game's side is never carried over.
  const worldSideRef = useRef<{ chatId: string; side: "overworld" | "town" } | null>(null);
  if (overworldShown) worldSideRef.current = { chatId: activeChatId, side: townShown ? "town" : "overworld" };
  const handleToggleWorldView = useCallback(() => {
    setWorldView(
      overworldShown
        ? "scene"
        : worldSideRef.current?.chatId === activeChatId
          ? worldSideRef.current.side
          : "overworld",
    );
    closeChatControlSheet(CHAT_CONTROL_WINDOW_IDS.gameControls);
  }, [activeChatId, overworldShown, setWorldView]);
  // Live snapshot for the identity-stable combat seam (#5094): a package may
  // cache requestCombat at mount, so the callback must read CURRENT values, not
  // its creation render's closure. messageId rides latestAssistantMsgRef.
  const combatSeamRef = useRef({ combatUiActive: false, concluded: false, replayActive: false });
  useEffect(() => {
    combatSeamRef.current.combatUiActive = combatUiActive || inNarratedFight;
    combatSeamRef.current.concluded = (chatMeta.gameSessionStatus as string) === "concluded";
    combatSeamRef.current.replayActive = replayActive;
  });
  // #5094: on chat switch, clear the in-flight lock AND the error (the [activeChatId] reset above only
  // clears the pending state) and invalidate any in-flight request (bump the request id), so a
  // generation left in flight by the previous chat can't keep the new chat stuck as "pending", leak its
  // error, or have a stale completion touch the new chat. (Both refs are declared with the combat state
  // above so the turn-retry handler can reach them too.) The requestId check is why a same-chat retry
  // is also covered; the requestChatId check is a synchronous belt (activeChatIdRef updates during
  // render, ahead of this effect's bump), so a chat switch is caught even before the bump lands.
  useEffect(() => {
    combatGenerationInFlightRef.current = false;
    combatGenerationRequestIdRef.current += 1;
    combatStyleStartedMessageIdRef.current = null;
    setCombatGenerationError(null);
  }, [activeChatId]);
  const combatOwnsTopChrome = combatUiActive && !!combatStyleSurface.ownsTopChrome;
  const topOverlayOffsetClass = "top-3";
  const queuedCombatMatchesLatest =
    !!queuedCombatGeneration?.messageId &&
    !!latestAssistantMsg?.id &&
    queuedCombatGeneration.messageId === latestAssistantMsg.id;
  const combatStartGateReached =
    queuedCombatMatchesLatest &&
    !isStreaming &&
    !scenePreparing &&
    (!latestNarrationText || narrationDone || !!queuedCombatGeneration?.asked);
  const combatStarting = combatStartGateReached && combatGenerationPending && !combatUiActive;
  const combatGenerationFailedAtGate = combatStartGateReached && !!combatGenerationError && !combatUiActive;

  const combatDialogueLines = useMemo(() => {
    if (!combatUiActive || !latestAssistantMsg?.content || isStreaming) return [];
    if (latestAssistantMsg.id === combatStartMessageId) return [];
    const tags = parseGmTags(latestAssistantMsg.content);
    if (!/^\s*\[[^\]]+]\s*\[/m.test(tags.cleanContent)) return [];
    return parsePartyDialogue(tags.cleanContent).filter((line) => line.type !== "action" && line.content.trim());
  }, [combatStartMessageId, combatUiActive, isStreaming, latestAssistantMsg?.content, latestAssistantMsg?.id]);

  const voicedCombatSpeakerNames = useMemo(() => {
    if (!combatParty || !combatEnemies) return [];
    return [
      ...combatParty.map((member) => member.name),
      ...combatEnemies.filter((enemy) => isLikelyNamedCombatEnemy(enemy.name)).map((enemy) => enemy.name),
    ];
  }, [combatEnemies, combatParty]);

  // Battles on a ruleset sheet
  // A ruleset that opted in with a `battle` block lends the fight the sheet's own health, energy
  // and slots, and turns the catalog rows the sheet carries into skills. Health travels as a share
  // of the maximum, because the damage is still Marinara's and the two scales are nothing alike,
  // which is what the notice says out loud. A game with no ruleset, or one whose ruleset has no
  // block, never reaches any of this. (`gameRuleset` is read further up, where the fight's items are.)
  // The ruleset's items, which the inventory shows and offers; undefined without an items block.
  // The party's sheets, which what each character carries and binds is read off, as the server reads
  // them: the player's is the card named for who the chat plays as (the first card when no card has
  // that name), the rest by the name their bag has, and a card with no readable sheet reads a blank one.
  const inventoryPlayerName = partyMembers.find((member) => member.id.startsWith("persona:"))?.name;
  const inventorySheets = useMemo<RulesetItemBookSheets | undefined>(() => {
    if (gameRuleset.status !== "ok" || !gameRuleset.definition.items) return undefined;
    const cards = (Array.isArray(chatMeta.gameCharacterCards) ? chatMeta.gameCharacterCards : []) as Array<
      Record<string, unknown>
    >;
    const named = cards.flatMap((card) => {
      const name = typeof card.name === "string" ? card.name.trim() : "";
      return name ? [{ name, card }] : [];
    });
    const playerKey = inventoryPlayerName ? gameInventoryBagKey(inventoryPlayerName) : "";
    const player =
      (playerKey ? named.find((entry) => gameInventoryBagKey(entry.name) === playerKey) : undefined) ?? named[0];
    const buildOf = (card: Record<string, unknown>) =>
      readRulesetSheetEnvelope(gameRuleset.definition, card.rulesetSheet)?.build;
    const playerBuild = player ? buildOf(player.card) : undefined;
    return {
      ...(playerBuild ? { player: playerBuild } : {}),
      // Every card by its name, as the server keeps them: the first card read for the player may also
      // be a companion's own.
      members: named.flatMap((entry) => {
        const build = buildOf(entry.card);
        return build ? [{ name: entry.name, build }] : [];
      }),
    };
  }, [chatMeta.gameCharacterCards, gameRuleset, inventoryPlayerName]);
  // The party's characters as a turn reads them, which the shared sheet's member fields follow (1.163).
  const partySheetMemberBuilds = useMemo<RulesetSheetBuild[] | undefined>(() => {
    if (gameRuleset.status !== "ok" || !gameRuleset.definition.party?.fromMembers?.length) return undefined;
    const definition = gameRuleset.definition;
    const cards = (Array.isArray(chatMeta.gameCharacterCards) ? chatMeta.gameCharacterCards : []) as Array<
      Record<string, unknown>
    >;
    return cards.flatMap((card) => {
      if (typeof card.name !== "string" || !card.name.trim()) return [];
      if (card.rulesetSheet == null) return [defaultRulesetSheetBuild(definition)];
      const build = readRulesetSheetEnvelope(definition, card.rulesetSheet)?.build;
      return build ? [build] : [];
    });
  }, [chatMeta.gameCharacterCards, gameRuleset]);
  // A game with no ruleset buys and pays in its setting kit's money.
  // A Classic Marinara game's shops also sell the item tables' wares for the party's tier.
  const inventoryKit = useMemo(
    () =>
      marinaraGameWorldKit({
        gameWorldKit: chatMeta.gameWorldKit,
        gameSetupConfig: chatMeta.gameSetupConfig,
        gameCharacterCards: chatMeta.gameCharacterCards,
      }),
    [chatMeta.gameWorldKit, chatMeta.gameSetupConfig, chatMeta.gameCharacterCards],
  );
  const inventoryItemBook = useRulesetItemBook(gameRuleset, inventorySheets, chatMeta.gameInventedItems, inventoryKit);
  /** The Use button. One of the ruleset's items with a `use` is used by the Engine first: what it does
   *  to whoever carries it lands on their sheet, it is spent, and the Game Master is told what happened
   *  in an `[item_used]` block. Anything else is simply said, and the Game Master decides. */
  // Looking an item over before trusting it (1.802): said, and the Game Master's inspect tag rolls it.
  const inventorySpotsFakes =
    gameRuleset.status === "ok" &&
    (!!gameRuleset.definition.items?.revealsFakes?.length ||
      !!inventoryItemBook?.entries.some((entry) => entry.entry.item?.tells?.length));
  const handleInspectInventoryStack = useCallback(
    (stackId: string, label: string) => {
      setInventoryOpen(false);
      const holder = inventoryItemsRef.current.find((entry) => entry.id === stackId)?.holder;
      sendMessage(
        holder
          ? `${holder} looks the ${label} over carefully before trusting it.`
          : `I look my ${label} over carefully before trusting it.`,
      );
    },
    [sendMessage, setInventoryOpen],
  );

  const handleUseInventoryStack = useCallback(
    async (stackId: string, label: string, more?: number, lasts?: number) => {
      setInventoryOpen(false);
      const stack = inventoryItemsRef.current.find((entry) => entry.id === stackId);
      const said = () => sendMessage(`I use my ${label}.`);
      // Only an item the screen already knows has no use is simply said. One it cannot tell about yet
      // (the ruleset or its catalogs still loading) goes to the Engine, which always knows.
      const known = stack?.item ? inventoryItemBook?.itemOf(stack.item) : undefined;
      // An item whose only uses are its further ones (a Necklace of Prayer Beads' beads) has them spent
      // by the Engine too.
      const engineUse = !!known?.entry.item?.use || (more !== undefined && !!known?.entry.item?.moreUsesRolled);
      if (!stack?.item || gameRuleset.status === "none" || (known && !engineUse)) {
        said();
        return;
      }
      const usedIn = activeChatId;
      let used: { rulesetLive: RulesetLiveStates; line: string; revealed?: string } | null;
      try {
        // A sheet edit still waiting to be saved lands first, so the use starts from it and is not
        // written over by it afterwards.
        if (usedIn) await flushGameStatePatch(usedIn);
        if (hostedRoom) {
          if (!(await submitRoomTurn?.({ stackId, more, lasts })))
            toast.error(localizeUi("ui.game.gamesurfacecomponent.itemUseFailed", { item: label }));
          return;
        }
        used = await sendInventory((chatId) =>
          api.post<{
            inventory: GameInventoryStack[];
            rulesetLive: RulesetLiveStates;
            line: string;
            revealed?: string;
            playerStats?: PlayerStats;
          }>("/game/inventory/use", {
            chatId,
            stackId,
            ...(more !== undefined ? { more } : {}),
            ...(lasts !== undefined ? { lasts } : {}),
          }),
        );
      } catch (error) {
        const reason =
          error instanceof ApiError && error.payload && typeof error.payload === "object"
            ? (error.payload as { reason?: unknown }).reason
            : undefined;
        // Drawn as it is used (1.808), with what holds the slots it needs named.
        const heldBy =
          error instanceof ApiError && error.payload && typeof error.payload === "object"
            ? (error.payload as { heldBy?: unknown }).heldBy
            : undefined;
        const held = Array.isArray(heldBy) ? heldBy.filter((name) => typeof name === "string").join(", ") : "";
        // Nothing the Engine uses: it is said as any other item is.
        if (reason === "no-use" || reason === "not-ruleset-item" || reason === "no-ruleset") {
          if (useChatStore.getState().activeChatId === usedIn) said();
          return;
        }
        toast.error(
          localizeUi(
            reason === "none-left"
              ? "ui.game.gamesurfacecomponent.itemUseNoneLeft"
              : reason === "not-worn"
                ? "ui.game.gamesurfacecomponent.itemUseNotWorn"
                : reason === "slots-full"
                  ? held
                    ? "ui.game.gamesurfacecomponent.itemUseSlotsFull"
                    : "ui.game.gamesurfacecomponent.itemUseNoSlots"
                  : reason === "forbidden"
                    ? "ui.game.gamesurfacecomponent.itemUseForbidden"
                    : reason === "needs-unmet"
                      ? "ui.game.gamesurfacecomponent.itemUseNeedsUnmet"
                      : reason === "dead"
                        ? "ui.game.gamesurfacecomponent.itemUseDead"
                        : "ui.game.gamesurfacecomponent.itemUseFailed",
            { item: label, held },
          ),
        );
        return;
      }
      if (!used) return;
      // A fake used shows itself for what it truly is (Capability API 1.79).
      if (used.revealed) {
        showInventoryNotification(
          localizeUi("ui.game.gamesurfacecomponent.inventoryYouRevealed", { item: label, truly: used.revealed }),
          false,
        );
      }
      // The item is used either way. When the Game Master cannot be told (the player moved to another
      // chat meanwhile, or the message did not go), the player is, so it is never spent in silence.
      const sent =
        useChatStore.getState().activeChatId === usedIn &&
        (await sendMessage(`I use my ${label}.\n\n[item_used]\n${used.line}\n[/item_used]`).catch(() => false)) !==
          false;
      if (!sent) toast.error(localizeUi("ui.game.gamesurfacecomponent.itemUsedNotSent", { item: label }));
    },
    [
      activeChatId,
      gameRuleset.status,
      hostedRoom,
      submitRoomTurn,
      inventoryItemBook,
      localizeUi,
      sendInventory,
      sendMessage,
      setInventoryOpen,
      showInventoryNotification,
    ],
  );

  // Starting gear (Capability API 1.78): what each bag has taken, kept in the chat's metadata.
  const startingGearTaken = useMemo<StartingGearTaken>(() => {
    const raw = chatMeta.gameStartingGearTaken;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).flatMap(([key, ids]) =>
        Array.isArray(ids) ? [[key, ids.filter((id): id is string => typeof id === "string")]] : [],
      ),
    );
  }, [chatMeta.gameStartingGearTaken]);
  const startingGearOffered = gameRuleset.status === "ok" && !!gameRuleset.definition.items?.startingGear?.length;
  const handleTakeStartingGear = useCallback(
    async (
      holder: string | undefined,
      selection: RulesetStartingGearSelection,
      again: boolean,
      pastLimit?: boolean,
    ) => {
      const gearLabel =
        gameRuleset.status === "ok"
          ? (gameRuleset.definition.items?.startingGear?.find((each) => each.id === selection.gear)?.label ??
            selection.gear)
          : selection.gear;
      if (activeChatId) claimChatMetadataFields(activeChatId, ["gameStartingGearTaken"]);
      let answer: { taken: StartingGearTaken; added: Array<{ name: string; count: number }>; dropped: string[] } | null;
      try {
        answer = await sendInventory((chatId) =>
          api.post<{
            inventory: GameInventoryStack[];
            added: Array<{ name: string; count: number }>;
            dropped: string[];
            taken: StartingGearTaken;
            playerStats?: PlayerStats;
          }>("/game/inventory/starting-gear", {
            chatId,
            ...(holder ? { holder } : {}),
            selection,
            ...(again ? { again: true } : {}),
            ...(pastLimit ? { pastLimit: true } : {}),
          }),
        );
      } catch (error) {
        const payload =
          error instanceof ApiError && error.payload && typeof error.payload === "object"
            ? (error.payload as { reason?: unknown; error?: unknown })
            : undefined;
        const reason = typeof payload?.reason === "string" ? payload.reason : undefined;
        toast.error(
          localizeUi(
            reason === "taken"
              ? "game.ruleset.startingGear.refusedTaken"
              : reason === "pick" || reason === "choice"
                ? "game.ruleset.startingGear.refusedChoice"
                : reason === "too-heavy"
                  ? "game.ruleset.startingGear.refusedHeavy"
                  : reason === "empty"
                    ? "game.ruleset.startingGear.refusedEmpty"
                    : "game.ruleset.startingGear.refused",
            { gear: gearLabel },
          ),
        );
        return false;
      }
      if (!answer) return false;
      // The marker follows the saved inventory into the chat's cached metadata, so the row and the
      // modal read what was just taken without waiting for the chat to be read again.
      if (activeChatId) {
        const detailKey = chatKeys.detail(activeChatId);
        const patchedChat = patchChatMetadata(queryClient.getQueryData<Chat>(detailKey), {
          gameStartingGearTaken: answer.taken,
        });
        if (patchedChat) queryClient.setQueryData(detailKey, patchedChat);
        const chatStore = useChatStore.getState();
        if (chatStore.activeChatId === activeChatId) {
          const patchedActiveChat = patchChatMetadata(chatStore.activeChat, { gameStartingGearTaken: answer.taken });
          if (patchedActiveChat) chatStore.setActiveChat(patchedActiveChat);
        }
      }
      const count = answer.added.reduce((total, add) => total + add.count, 0);
      showInventoryNotification(localizeUi("game.ruleset.startingGear.takenNotice", { gear: gearLabel, count }), true);
      if (answer.dropped.length > 0) {
        toast.info(localizeUi("game.ruleset.startingGear.dropped", { items: answer.dropped.join(", ") }));
      }
      return true;
    },
    [activeChatId, gameRuleset, localizeUi, queryClient, sendInventory, showInventoryNotification],
  );
  // Gear goes into the bag of a party member with a card, as the server checks.
  const startingGearHolders = useMemo(
    () =>
      new Set(
        (Array.isArray(chatMeta.gameCharacterCards) ? chatMeta.gameCharacterCards : []).flatMap((card) => {
          const name = card && typeof card === "object" ? (card as { name?: unknown }).name : undefined;
          return typeof name === "string" && name.trim() ? [gameInventoryBagKey(name.trim())] : [];
        }),
      ),
    [chatMeta.gameCharacterCards],
  );
  // A game whose ruleset offers starting gear, with none taken and an empty inventory, says so once,
  // with the way to it: never taken for the player. Once someone has taken gear, a party member who
  // can still take theirs is named once too.
  const startingGearNudged = useRef<string | null>(null);
  const startingGearWaiting = useMemo(
    () =>
      startingGearOffered
        ? inventoryBags
            .filter((bag) => !bag.holder || startingGearHolders.has(gameInventoryBagKey(bag.holder)))
            .filter(
              (bag) => rulesetStartingGearTakenBy(startingGearTaken, gameInventoryBagKey(bag.holder)).length === 0,
            )
            .map((bag) => bag.name)
        : [],
    [inventoryBags, startingGearHolders, startingGearOffered, startingGearTaken],
  );
  useEffect(() => {
    if (!startingGearOffered || startingGearNudged.current === chat.id) return;
    const noneTaken = Object.keys(startingGearTaken).length === 0;
    if (noneTaken ? inventoryItems.length > 0 : startingGearWaiting.length === 0) return;
    startingGearNudged.current = chat.id;
    toast.info(
      noneTaken
        ? localizeUi("game.ruleset.startingGear.nudge")
        : localizeUi("game.ruleset.startingGear.nudgeWaiting", { names: startingGearWaiting.join(", ") }),
      { action: { label: localizeUi("game.ruleset.startingGear.button"), onClick: () => setInventoryOpen(true) } },
    );
  }, [
    startingGearOffered,
    chat.id,
    startingGearTaken,
    startingGearWaiting,
    inventoryItems,
    localizeUi,
    setInventoryOpen,
  ]);
  // A Classic game's items show what they do when picked in the inventory (owner 2026-11-06).
  const inventoryMarinaraPlace = useMemo(
    () =>
      (chatMeta.gameSetupConfig as { marinaraClasses?: boolean } | undefined)?.marinaraClasses === true &&
      chatMeta.gameRuleset == null
        ? marinaraGameItemPlace(chatMeta)
        : undefined,
    [chatMeta],
  );
  const inventoryStartingGear = useMemo(
    () =>
      gameRuleset.status === "ok" && gameRuleset.definition.items?.startingGear?.length
        ? {
            taken: startingGearTaken,
            sheets: inventorySheets,
            layerOptions: gameRuleset.layerOptions,
            holders: startingGearHolders,
            onTake: handleTakeStartingGear,
          }
        : undefined,
    [gameRuleset, handleTakeStartingGear, inventorySheets, startingGearHolders, startingGearTaken],
  );

  // Who an item added in the shared view may go to, in order: the player, then the party.
  const inventoryPlaceAmong = useMemo(
    () => ["", ...partyMembers.filter((member) => !member.id.startsWith("persona:")).map((member) => member.name)],
    [partyMembers],
  );
  /** What each seeded member started this battle with, keyed the way live state is. Null while this
   *  session has not seeded a battle, which is what a battle restored after a reload looks like. */
  const rulesetBattleSeedsRef = useRef<RulesetCombatSeeds | null>(null);
  // A battle restored in another chat must never be measured against the seeds of the one left
  // behind: two games can field characters with the same name.
  useEffect(() => {
    rulesetBattleSeedsRef.current = null;
  }, [activeChatId]);

  /** The rules THIS fight is resolved by, or null when it is one of Marinara's own. Read from the
   *  blocks the ruleset declares rather than from what its coverage flag claims, because what
   *  resolves a fight has to be what the file really says. */
  const rulesetFightDefinition =
    gameRuleset.status === "ok" &&
    isRulesetCombatFight({
      combatDirector: combatSetupConfig?.combatDirector === true,
      definition: gameRuleset.definition,
      anchor: combatStartMessageId,
    })
      ? gameRuleset.definition
      : null;
  // A fight the ruleset resolves is fought on a board when the player asked for the Tactical
  // presentation AND the ruleset says what one cell of one is worth. The server still decides: it
  // draws no board for a ruleset with no `distance`, and the screen follows the view it sends.
  const rulesetFightPositioned = !!rulesetFightDefinition?.combat?.distance && effectiveCombatStyle === "tactical";
  // A directed fight in a game that pinned a ruleset waits for those rules: the server keeps the
  // style a fight opened with, so opening it while the ruleset is still loading, or missing here,
  // would quietly fight the whole battle by Marinara's own rules. A missing ruleset says so, and
  // fighting without it is the player's choice, for this one fight.
  const [plainFightChosen, setPlainFightChosen] = useState<string | null>(null);
  const fightKey = activeChatId && combatStartMessageId ? `${activeChatId}:${combatStartMessageId}` : null;
  const fightWaitsOnRules =
    !!combatSetupConfig?.combatDirector &&
    (gameRuleset.status === "loading" || (gameRuleset.status === "unavailable" && plainFightChosen !== fightKey))
      ? gameRuleset.status
      : null;
  // A fight on a board takes the whole chat area while its screen is up: the map, the party bar and the
  // Game toolbar's bubbles step aside, and the chat list folds away, coming back as it was after.
  const boardFightOnScreen = useCombatScreenStore((state) => state.round !== null);
  useEffect(() => {
    if (!boardFightOnScreen) return;
    useUIStore.getState().hideSidebarForFight(true);
    return () => useUIStore.getState().hideSidebarForFight(false);
  }, [boardFightOnScreen]);

  // The catalogs a bridged battle reads are fetched as soon as the game is open, so that starting a
  // battle finds them in the cache and seeds the party in the same tick a game without a ruleset
  // sets it. Nothing is fetched for a game whose ruleset has no `battle` block.
  const battleDefinition = gameRuleset.status === "ok" && gameRuleset.definition.battle ? gameRuleset.definition : null;
  useEffect(() => {
    if (!battleDefinition) return;
    for (const catalogId of rulesetBattleCatalogIds(battleDefinition)) {
      void queryClient.prefetchQuery(rulesetCatalogQuery(battleDefinition.id, catalogId, battleDefinition.version));
    }
  }, [battleDefinition, queryClient]);

  const startBattleParty = useCallback(
    (party: Combatant[], apply: (party: Combatant[]) => void, anchor: string | null) => {
      const definition = gameRuleset.status === "ok" ? gameRuleset.definition : null;
      // A fight the ruleset resolves reads the sheets on the server and writes every accepted step
      // to them as it goes, so lending it a share of the Engine's hit points would be a second,
      // disagreeing copy of the same numbers. The bridge stands aside for exactly that fight, and
      // for nothing else: a ruleset with only a `battle` block still seeds here.
      if (
        !definition?.battle ||
        isRulesetCombatFight({
          combatDirector: combatSetupConfig?.combatDirector === true,
          definition,
          anchor,
        })
      ) {
        apply(party);
        return;
      }
      const cards = chatMeta.gameCharacterCards;
      const chatId = activeChatIdRef.current;
      // Read at battle time, not at render time: a turn's own sheet commands may have landed since
      // this callback was built, and the fight has to start from what they left behind. A snapshot
      // that belongs to another chat is not this game's live state, and seeding from nothing would
      // start everybody at full, so the bridge simply stands aside for this fight.
      const snapshot = useGameStateStore.getState().current;
      if (snapshot?.chatId !== chatId) {
        console.warn("[game-ruleset] Game state was not ready, so this battle does not use the sheets");
        // An EMPTY record, not null: nobody was seeded, so nobody is written back. Null would send
        // the write-back down its reload path, which measures the end of the fight against the
        // sheet's share, and these fighters started at full instead.
        rulesetBattleSeedsRef.current = {};
        apply(party);
        return;
      }
      const live = snapshot.rulesetLive;
      const playerName = personaInfo?.name;
      const start = (catalogs: RulesetCatalogEntriesById) => {
        const seeded = seedRulesetBattleParty(definition, cards, live, catalogs, party, playerName);
        rulesetBattleSeedsRef.current = seeded.seeds;
        if (Object.keys(seeded.seeds).length > 0) {
          toast.info(localizeUi("game.ruleset.battle.sheetNotice", { ruleset: definition.name }));
        }
        apply(seeded.party);
      };
      // The usual case: the catalogs were fetched when the game opened, so the party is seeded and
      // set right here, in the same tick as the enemies and the scene around it.
      const catalogIds = rulesetBattleCatalogIds(definition);
      const cached: RulesetCatalogEntriesById = {};
      for (const catalogId of catalogIds) {
        const payload = queryClient.getQueryData<RulesetCatalogPayload>(
          rulesetCatalogQuery(definition.id, catalogId, definition.version).queryKey,
        );
        if (payload) cached[catalogId] = payload.entries;
      }
      if (Object.keys(cached).length === catalogIds.length) {
        start(cached);
        return;
      }
      // The slow path, for a battle that starts before the catalogs have arrived. The empty record
      // marks this battle as started by this session; every place that ends or abandons a battle
      // replaces it, which is how a late answer knows it has been overtaken.
      const pending: RulesetCombatSeeds = {};
      rulesetBattleSeedsRef.current = pending;
      // The wait is shown and gated the way a battle still being generated is: the same "starting"
      // state holds the narration and the input until the party is in place.
      setCombatGenerationPending(true);
      let applied = false;
      void (async () => {
        const catalogs: RulesetCatalogEntriesById = {};
        const missing: string[] = [];
        await Promise.all(
          rulesetBattleCatalogIds(definition).map(async (catalogId) => {
            try {
              const payload = await queryClient.fetchQuery(
                rulesetCatalogQuery(definition.id, catalogId, definition.version),
              );
              catalogs[catalogId] = payload.entries;
            } catch {
              missing.push(catalogId);
            }
          }),
        );
        // A catalog that will not load costs the skills it holds and nothing else: the fight still
        // starts on the sheet's own hit points and slots rather than not starting at all.
        if (missing.length > 0) {
          console.warn("[game-ruleset] Battle skills were skipped: these catalogs did not load", missing);
        }
        // A chat switch while the catalogs were in flight abandons this battle with them, and so
        // does a battle the player already backed out of: the party must not be set on a game
        // that is no longer fighting. The combat screen only mounts once the party is set, so
        // nothing was playable in the meantime.
        if (activeChatIdRef.current !== chatId) return;
        if (rulesetBattleSeedsRef.current !== pending) return;
        start(catalogs);
        applied = true;
      })().finally(() => {
        // Only the battle that raised the gate lowers it, and only while it is still that battle's:
        // a chat switch resets the gate by its own means, and a battle that replaced this one owns
        // the gate it raised.
        if (activeChatIdRef.current !== chatId) return;
        if (applied || rulesetBattleSeedsRef.current === pending) setCombatGenerationPending(false);
      });
    },
    [
      chatMeta.gameCharacterCards,
      combatSetupConfig?.combatDirector,
      gameRuleset,
      localizeUi,
      personaInfo?.name,
      queryClient,
    ],
  );

  const hydrateGeneratedCombatState = useCallback(
    (combatState: CombatInitState): { party: Combatant[]; enemies: Combatant[] } | null => {
      const fallbackLevel = sessionNumber ?? 5;
      const gameCharacterCards = Array.isArray(chatMeta.gameCharacterCards)
        ? (chatMeta.gameCharacterCards as StoredGameCombatCard[])
        : [];
      // Each member its own id: one matched to a name another already took gets its own (a rejoined guest not yet on
      // the party list would take the host's "persona:active", and no fight would open). Members named exactly as a
      // unit claim it first, so a name-variant match never takes the unit or its picture from them.
      const party = Array.isArray(combatState.party) ? combatState.party : [];
      const isExact = (member: CombatPartyMember) =>
        hasExactNamedEntry(combatAvatarCandidates, member.name, (entry) => entry.name);
      const exactFirst = party
        .map((member, index) => ({ member, index }))
        .sort((a, b) => Number(!isExact(a.member)) - Number(!isExact(b.member)));
      const takenIds = new Set<string>();
      const partyCombatants: Combatant[] = new Array(party.length);
      for (const { member, index } of exactFirst) {
        const combatant = generatedPartyMemberToCombatant(
          member,
          index,
          combatAvatarCandidates.filter((candidate) => !takenIds.has(candidate.id)),
          fallbackLevel,
          findGameCombatCard(gameCharacterCards, member.name),
        );
        if (takenIds.has(combatant.id)) {
          // Another member already holds that unit, so this one keeps neither its id nor its picture.
          combatant.id = `generated-party-${index}-${slugifyCombatantId(member.name)}`;
          combatant.sprite = undefined;
        }
        takenIds.add(combatant.id);
        partyCombatants[index] = combatant;
      }
      const enemyCombatants = Array.isArray(combatState.enemies)
        ? combatState.enemies.map((enemy, index) => generatedEnemyToCombatant(enemy, index, fallbackLevel))
        : [];

      if (partyCombatants.length === 0 || enemyCombatants.length === 0) return null;
      const seed = Math.floor(Math.random() * 0x100000000);
      return {
        party: partyCombatants.map((c) => ({ ...c, tactics: assignCombatTactics(c, seed) })),
        enemies: enemyCombatants.map((c) => ({ ...c, tactics: assignCombatTactics(c, seed) })),
      };
    },
    [chatMeta.gameCharacterCards, combatAvatarCandidates, sessionNumber],
  );

  useEffect(() => {
    // A narrated fight has nobody on a screen to put them on, and the next battle is another fight.
    if (fightsNarrated) {
      setQueuedCombatStatuses(null);
      return;
    }
    if (!queuedCombatStatuses || gameState !== "combat" || !combatParty || !combatEnemies) return;
    if (
      interruptedInteractiveCommandKeysRef.current.has(
        interactiveCommandKey(activeChatId, queuedCombatStatuses.messageId),
      )
    ) {
      setQueuedCombatStatuses(null);
      return;
    }

    if (appliedCombatStatusMessageIdsRef.current.has(queuedCombatStatuses.messageId)) {
      setQueuedCombatStatuses(null);
      return;
    }

    const applied = applyCombatStatusTagsToCombatants(combatParty, combatEnemies, queuedCombatStatuses.statuses);
    if (applied.appliedCount > 0) {
      setCombatParty(applied.party);
      setCombatEnemies(applied.enemies);
    }
    appliedCombatStatusMessageIdsRef.current.add(queuedCombatStatuses.messageId);
    setQueuedCombatStatuses(null);
  }, [activeChatId, queuedCombatStatuses, gameState, combatParty, combatEnemies, fightsNarrated]);

  useEffect(() => {
    if (!queuedEncounter || !latestAssistantMsg?.id) return;
    if (queuedEncounter.messageId !== latestAssistantMsg.id) return;
    if (
      interruptedInteractiveCommandKeysRef.current.has(interactiveCommandKey(activeChatId, queuedEncounter.messageId))
    ) {
      setQueuedEncounter(null);
      return;
    }
    // Narrated opens no battle for a legacy [combat:] tag either: it starts the fight as [state: combat] does.
    if (fightsNarrated) {
      setQueuedEncounter(null);
      setQueuedCombatGeneration({ messageId: queuedEncounter.messageId, notify: true });
      return;
    }
    if (pendingEncounter || combatUiActive) return;
    if (isStreaming || scenePreparing || assetGenerationBlocksScene || directionsPlaying) return;
    if (latestNarrationText && !narrationDone) return;

    useGameModeStore.getState().setGameState("combat");
    transitionGameState.mutate({ chatId: activeChatId, newState: "combat" });
    setCombatStartMessageId(queuedEncounter.messageId);
    setPendingEncounter(queuedEncounter.encounter);
    setQueuedEncounter(null);
  }, [
    activeChatId,
    queuedEncounter,
    latestAssistantMsg?.id,
    pendingEncounter,
    combatUiActive,
    fightsNarrated,
    isStreaming,
    scenePreparing,
    assetGenerationBlocksScene,
    directionsPlaying,
    latestNarrationText,
    narrationDone,
    transitionGameState,
  ]);

  const generateCombatStateForMessage = useCallback(
    (messageId: string, notify: boolean) => {
      // Both guards: the state flag drives rendering, but it is stale within a
      // frame — same-frame double calls (a package spamming requestCombat, #5094)
      // all read false. The ref flips synchronously and clears with the request.
      if (combatGenerationPending || combatGenerationInFlightRef.current) return;
      // A combat style that sets up its own encounter takes the fight here (#8109): the
      // generation pass below is skipped, and the style's isActive keeps the fight on screen.
      // One start per message, guarded like the pass below (#5094); see offerCombatStart.
      const styleStart = offerCombatStart(
        combatStyleSurface,
        { chatId: activeChatId, messageId },
        { inFlight: combatGenerationInFlightRef, startedMessageId: combatStyleStartedMessageIdRef },
      );
      if (styleStart === "already-taken") return;
      if (styleStart === "taken") {
        // Such a fight has no generated party, so the live snapshot writer never runs for it:
        // save its pin and anchor now, so a reload restores the fight and its end can name it.
        const snapshot: GameCombatStateSnapshot = {
          party: [],
          enemies: [],
          itemEffects: [],
          mechanics: [],
          dialogueCues: [],
          startMessageId: messageId,
          combatStyle: effectiveCombatStyle,
        };
        // The server enters combat only once the snapshot is saved, so a save that fails cannot
        // leave a game in combat with no fight to restore.
        const requestChatId = activeChatId;
        api
          .patch(`/chats/${requestChatId}/metadata`, { gameCombatState: snapshot })
          .then(() => transitionGameState.mutate({ chatId: requestChatId, newState: "combat" }))
          .catch((err) => console.error("[game-surface] combat snapshot persist failed", err));
        setQueuedCombatGeneration(null);
        setPreparedCombatState(null);
        setCombatPinnedStyle(effectiveCombatStyle);
        setCombatStartMessageId(messageId);
        useGameModeStore.getState().setGameState("combat");
        return;
      }
      // A directed fight is kept on the server under the message that started it, and it may already
      // be over there (the server restarted before "Continue story"). A fight already over goes
      // straight to its end, the fall notice and the recap, and the model is asked for nothing. One
      // this screen already ended is not ended again.
      const directedFight = `${activeChatId}:${messageId}`;
      const lookedUp = directedFightLookedUpRef.current === directedFight;
      directedFightLookedUpRef.current = null;
      if (combatSetupConfig?.combatDirector === true && !lookedUp) {
        if (endedDirectedFightRef.current === directedFight) {
          setQueuedCombatGeneration(null);
          setPreparedCombatState(null);
          return;
        }
        const requestChatId = activeChatId;
        const requestId = ++combatGenerationRequestIdRef.current;
        combatGenerationInFlightRef.current = true;
        const params = new URLSearchParams({ chatId: requestChatId, anchor: messageId });
        void api
          .get<{ session: DirectedCombatView }>(`/game/combat/director/state?${params}`)
          .then(
            (answer) => answer.session,
            () => null,
          )
          .then((session) => {
            if (combatGenerationRequestIdRef.current !== requestId || activeChatIdRef.current !== requestChatId) return; // superseded
            combatGenerationInFlightRef.current = false;
            if (session?.outcome && session.summary) {
              setQueuedCombatGeneration(null);
              setPreparedCombatState(null);
              const fought = session.ruleset?.summary;
              endedDirectedFightRef.current = directedFight;
              handleCombatEndRef.current(
                session.summary.outcome,
                fought ? { ...session.summary, ruleset: fought } : session.summary,
                { anchor: messageId, instanceId: session.instanceId, roomTurn: session.roomTurn },
              );
              return;
            }
            // No fight yet, or one still going, which the screen picks up again by its message.
            directedFightLookedUpRef.current = directedFight;
            generateCombatRef.current(messageId, notify);
          });
        return;
      }
      const debugMode = useUIStore.getState().debugMode;
      if (debugMode) {
        console.warn("[game-combat] Starting combat state generation", { chatId: activeChatId, messageId });
      }
      combatGenerationInFlightRef.current = true;
      setCombatGenerationError(null);
      setCombatGenerationPending(true);
      // #5094: scope the async completion to THIS request. requestId is bumped by any newer request, a
      // chat switch, or a turn retry that abandons this one; requestChatId is the synchronous belt for a
      // chat switch (activeChatIdRef updates during render, ahead of the effect that bumps requestId).
      // Every handler below bails unless BOTH still match, so a stale completion can't apply combat
      // state, set an error, or clear the lock for a different request, turn, or chat.
      const requestChatId = activeChatId;
      const requestId = ++combatGenerationRequestIdRef.current;
      api
        .post<EncounterInitResponse>("/encounter/init", {
          chatId: activeChatId,
          connectionId: null,
          settings: GAME_COMBAT_GENERATION_SETTINGS,
          spellbookId: null,
          debugMode,
        })
        .then(async (response) => {
          if (combatGenerationRequestIdRef.current !== requestId || activeChatIdRef.current !== requestChatId) return; // superseded
          const combatants = hydrateGeneratedCombatState(response.combatState);
          if (!combatants) {
            throw new Error(t("ui.game.gamesurfacecomponent.combatWithoutFighters"));
          }

          const visuals = response.combatState.visuals;
          // #5161: classify the encounter for context-bound combat music and
          // make sure the tier's persistent track exists in the library.
          const encounterTier =
            normalizeMusicEnemyTier(visuals?.encounterTier ?? null) ?? (visuals?.isBossFight ? "boss" : "common");
          setCombatMusicTier(encounterTier);
          // Sync the mirror NOW: the generation below may resolve before the
          // state commit re-renders, and its still-in-this-fight check reads
          // the ref.
          combatMusicTierRef.current = encounterTier;
          ensureContextMusicTrack(
            "tier",
            encounterTier,
            buildTierMusicPrompt(
              encounterTier,
              ((chatMeta.gameSetupConfig as Record<string, unknown> | undefined)?.genre as string | undefined) ?? null,
            ),
          );
          // Apply combat music immediately: no scene-analysis pass runs while
          // the overlay is up. Plays the tier track when it already exists,
          // else the legacy combat pool until the composition lands.
          playContextCombatMusic(encounterTier);
          const enemyAvatarRequests = (
            Array.isArray(visuals?.enemyImagePrompts) && visuals.enemyImagePrompts.length > 0
              ? visuals.enemyImagePrompts
              : response.combatState.enemies.map((enemy) => ({
                  name: enemy.name,
                  prompt: enemy.description || enemy.sprite || `${enemy.name} combat enemy portrait`,
                }))
          )
            .map((enemy) => ({
              name: String(enemy.name ?? "").trim(),
              description: String(enemy.prompt ?? "")
                .trim()
                .slice(0, 1000),
            }))
            .filter((enemy) => enemy.name && enemy.description)
            .slice(0, 10);
          const shouldGenerateBossVisuals = !!visuals?.isBossFight && gameImageAutoGenerationEnabled;
          const shouldGenerateBossBackground = shouldGenerateBossVisuals && gameBackgroundAutoGenerationEnabled;
          const shouldGenerateEnemyAvatars = gameImageAutoGenerationEnabled && enemyAvatarRequests.length > 0;
          if (
            (shouldGenerateBossVisuals &&
              ((shouldGenerateBossBackground && visuals?.backgroundPrompt) || visuals?.illustrationPrompt)) ||
            shouldGenerateEnemyAvatars
          ) {
            const illustrationPrompt = visuals?.illustrationPrompt?.trim() || "";
            const backgroundPrompt = visuals?.backgroundPrompt?.trim() || "";
            const sourceNarration =
              latestAssistantMsgRef.current?.id === messageId && latestAssistantMsgRef.current.content
                ? parseGmTags(latestAssistantMsgRef.current.content).cleanContent.trim()
                : "";
            const assetPayload = {
              chatId: activeChatId,
              backgroundTag:
                shouldGenerateBossBackground && backgroundPrompt ? `boss fight: ${backgroundPrompt}` : undefined,
              illustration:
                illustrationPrompt.length >= 40
                  ? {
                      prompt: illustrationPrompt,
                      reason: "Boss fight splash illustration",
                      slug: visuals?.slug || "boss-fight",
                      characters: [
                        ...combatants.party.map((member) => member.name),
                        ...combatants.enemies.map((enemy) => enemy.name),
                      ].slice(0, 6),
                    }
                  : undefined,
              illustrationNarration: illustrationPrompt.length >= 40 && sourceNarration ? sourceNarration : undefined,
              npcsNeedingAvatars: shouldGenerateEnemyAvatars ? enemyAvatarRequests : undefined,
              debugMode: useUIStore.getState().debugMode,
            };
            void requestAssetGeneration(assetPayload, {
              allowPromptReview: false,
              // #5094: gate the internal asset apply (background + avatars + asset state) on this combat
              // request still being current, since requestAssetGeneration applies before the .then below runs.
              isCurrent: () =>
                combatGenerationRequestIdRef.current === requestId && activeChatIdRef.current === requestChatId,
            })
              .then((assetResult) => {
                if (combatGenerationRequestIdRef.current !== requestId || activeChatIdRef.current !== requestChatId)
                  return; // superseded; don't apply avatars to a different request/turn/chat
                if (!assetResult?.generatedNpcAvatars?.length) return;
                const avatarByName = new Map(
                  assetResult.generatedNpcAvatars.map(
                    (entry) => [normalizeSceneAssetName(entry.name), entry.avatarUrl] as const,
                  ),
                );
                const applyAvatars = (enemies: Combatant[]) =>
                  enemies.map((enemy) => {
                    const avatarUrl = avatarByName.get(normalizeSceneAssetName(enemy.name));
                    return avatarUrl ? { ...enemy, sprite: avatarUrl } : enemy;
                  });
                setPreparedCombatState((current) =>
                  current?.messageId === messageId ? { ...current, enemies: applyAvatars(current.enemies) } : current,
                );
                setCombatEnemies((currentEnemies) => (currentEnemies ? applyAvatars(currentEnemies) : currentEnemies));
              })
              .catch((err) => {
                console.warn("[game-combat] Failed to generate combat visuals", err);
              });
          }

          const rawStyleNotes = response.combatState.styleNotes;
          const styleNotes: CombatStyleNotes | null =
            rawStyleNotes && typeof rawStyleNotes === "object"
              ? {
                  environmentType: String(rawStyleNotes.environmentType ?? "").trim(),
                  atmosphere: String(rawStyleNotes.atmosphere ?? "").trim(),
                  timeOfDay: String(rawStyleNotes.timeOfDay ?? "").trim(),
                  weather: String(rawStyleNotes.weather ?? "").trim(),
                }
              : null;
          // `battlefield` is an optional forward-compatible field the encounter blueprint
          // may add for tactical combat; read defensively in case the type lags the schema.
          const blueprintFormation = (response.combatState as { battlefield?: { formation?: unknown } }).battlefield
            ?.formation;
          const blueprintTerrain = validateTacticalBattlefieldBrief(
            (response.combatState as { battlefield?: { terrainBrief?: unknown } }).battlefield?.terrainBrief ??
              undefined,
          );
          const blueprintTerrainBrief = blueprintTerrain.ok ? (blueprintTerrain.brief ?? null) : null;
          const blueprintTerrainBriefError = (response.combatState as { battlefield?: { terrainBriefError?: unknown } })
            .battlefield?.terrainBriefError;

          forgetCombatSetupFailure(requestChatId, messageId);
          setPreparedCombatState({
            messageId,
            party: combatants.party,
            enemies: combatants.enemies,
            itemEffects: Array.isArray(response.combatState.itemEffects) ? response.combatState.itemEffects : [],
            mechanics: Array.isArray(response.combatState.mechanics) ? response.combatState.mechanics : [],
            dialogueCues: Array.isArray(response.combatState.dialogueCues) ? response.combatState.dialogueCues : [],
            environment: typeof response.combatState.environment === "string" ? response.combatState.environment : "",
            styleNotes,
            formation:
              typeof blueprintFormation === "string" && blueprintFormation.trim() ? blueprintFormation.trim() : null,
            battlefield: blueprintTerrainBrief,
            battlefieldError: !blueprintTerrain.ok
              ? blueprintTerrain.error
              : !blueprintTerrainBrief && typeof blueprintTerrainBriefError === "string"
                ? blueprintTerrainBriefError.trim() || null
                : null,
          });
        })
        .catch((err) => {
          if (combatGenerationRequestIdRef.current !== requestId || activeChatIdRef.current !== requestChatId) return; // superseded; don't set stale error
          const message =
            err instanceof Error ? err.message : localizeUi("ui.game.gamenarration.combatGenerationFailed");
          console.warn("[game-combat] Failed to generate combat state", err);
          const cutOff =
            err instanceof ApiError &&
            !!err.payload &&
            typeof err.payload === "object" &&
            (err.payload as { reason?: unknown }).reason === "cut-off";
          // Remembered, so opening this chat again waits for Retry Combat rather than asking again. A request
          // the browser dropped (a reload mid-setup) is not: the server may have finished it.
          if (!isDroppedRequest(err)) rememberCombatSetupFailure(requestChatId, messageId, { message, cutOff });
          setCombatGenerationCutOff(cutOff);
          setCombatGenerationError(message);
          // Only the Engine paths (manual button, retry, auto-queue) toast. An Experience/package
          // request passes notify=false and renders its own feedback from combatError, so a failed
          // package request must not surface an Engine toast over the package's UI. #5094.
          if (notify) {
            const plainKey = combatSetupFailureKey(message);
            toast.error(
              plainKey
                ? localizeUi(plainKey)
                : localizeUi("ui.game.gamesurfacecomponent.value1UseTheCombatButtonToRetry", {
                    value1: asSentence(message),
                  }),
            );
          }
        })
        .finally(() => {
          if (combatGenerationRequestIdRef.current !== requestId || activeChatIdRef.current !== requestChatId) return; // superseded; don't clear another request's lock
          combatGenerationInFlightRef.current = false;
          setCombatGenerationPending(false);
        });
    },
    [
      activeChatId,
      combatGenerationPending,
      gameBackgroundAutoGenerationEnabled,
      gameImageAutoGenerationEnabled,
      hydrateGeneratedCombatState,
      requestAssetGeneration,
      ensureContextMusicTrack,
      playContextCombatMusic,
      chatMeta.gameSetupConfig,
      combatSetupConfig?.combatDirector,
      localizeUi,
      combatStyleSurface,
      effectiveCombatStyle,
      transitionGameState,
      t,
    ],
  );

  useEffect(() => {
    if (!queuedCombatGeneration || !latestAssistantMsg?.id) return;
    if (queuedCombatGeneration.messageId !== latestAssistantMsg.id) return;
    if (
      interruptedInteractiveCommandKeysRef.current.has(
        interactiveCommandKey(activeChatId, queuedCombatGeneration.messageId),
      )
    ) {
      setQueuedCombatGeneration(null);
      setPreparedCombatState(null);
      setCombatGenerationError(null);
      return;
    }
    // Narrated: the fight starts as soon as the reply is in, over a battle's setup that was ready or
    // failed before the player chose it. One already on (a reload, a repeated tag) is not started again.
    if (fightsNarrated) {
      if (isStreaming || combatGenerationPending || gameRuleset.status === "loading") return;
      setCombatGenerationError(null);
      if (inNarratedFight) setQueuedCombatGeneration(null);
      else generateCombatStateForMessage(queuedCombatGeneration.messageId, queuedCombatGeneration.notify);
      return;
    }
    if (pendingEncounter || combatUiActive || combatGenerationPending || combatGenerationError) return;
    // Choose Your Action opens on the scene it grew out of: once the reply is read to its end.
    if (
      effectiveCombatStyle === "cya" &&
      (isStreaming || scenePreparing || directionsPlaying || (latestNarrationText && !narrationDone))
    )
      return;
    if (preparedCombatState?.messageId === queuedCombatGeneration.messageId) return;
    // Combat setup only needs the saved reply, so it can run while the scene and pictures load.
    // Wait for both before showing the fight.
    if (isStreaming) return;
    // This turn's setup already failed: it waits for Retry Combat instead of a new model call.
    const failed = activeChatId ? recalledCombatSetupFailure(activeChatId, queuedCombatGeneration.messageId) : null;
    if (failed) {
      setCombatGenerationCutOff(failed.cutOff);
      setCombatGenerationError(failed.message);
      return;
    }

    generateCombatStateForMessage(queuedCombatGeneration.messageId, queuedCombatGeneration.notify);
  }, [
    activeChatId,
    combatGenerationPending,
    combatGenerationError,
    combatUiActive,
    fightsNarrated,
    gameRuleset.status,
    generateCombatStateForMessage,
    inNarratedFight,
    isStreaming,
    latestAssistantMsg?.id,
    pendingEncounter,
    preparedCombatState?.messageId,
    queuedCombatGeneration,
  ]);

  useEffect(() => {
    if (!queuedCombatGeneration || !latestAssistantMsg?.id) return;
    if (queuedCombatGeneration.messageId !== latestAssistantMsg.id) return;
    if (!preparedCombatState || preparedCombatState.messageId !== queuedCombatGeneration.messageId) return;
    if (pendingEncounter || combatUiActive || fightsNarrated) return;
    if (isStreaming || scenePreparing || assetGenerationBlocksScene || directionsPlaying) return;
    if (latestNarrationText && !narrationDone) return;

    // The anchor this fight is about to hang off, set a few lines below: it is what decides whether
    // the fight is the ruleset's own, so the seeding has to be told it before the state catches up.
    startBattleParty(preparedCombatState.party, setCombatParty, preparedCombatState.messageId);
    setCombatEnemies(preparedCombatState.enemies);
    setCombatItemEffects(preparedCombatState.itemEffects);
    setCombatMechanics(preparedCombatState.mechanics);
    setCombatDialogueCues(preparedCombatState.dialogueCues);
    setCombatPinnedStyle(effectiveCombatStyle);
    setCombatSceneMeta({
      environment: preparedCombatState.environment,
      environmentType: preparedCombatState.styleNotes?.environmentType?.trim() || null,
      formation: preparedCombatState.formation,
      battlefield: preparedCombatState.battlefield,
      battlefieldError: preparedCombatState.battlefieldError,
      styleNotes: preparedCombatState.styleNotes,
    });
    setCombatStartMessageId(preparedCombatState.messageId);
    setQueuedCombatGeneration(null);
    setPreparedCombatState(null);
    setCombatGenerationError(null);
    useGameModeStore.getState().setGameState("combat");
    transitionGameState.mutate({ chatId: activeChatId, newState: "combat" });
  }, [
    activeChatId,
    assetGenerationBlocksScene,
    combatUiActive,
    directionsPlaying,
    effectiveCombatStyle,
    fightsNarrated,
    isStreaming,
    latestAssistantMsg?.id,
    latestNarrationText,
    narrationDone,
    pendingEncounter,
    preparedCombatState,
    queuedCombatGeneration,
    scenePreparing,
    startBattleParty,
    transitionGameState,
  ]);

  // Auto-generate a battlefield establishing-shot background when a TACTICAL battle
  // mounts fresh (i.e. not restored from an in-progress snapshot). Non-blocking:
  // combat starts immediately and the generated background crossfades into
  // `displayedBackground` when ready (TacticalCombatUI is translucent over it).
  useEffect(() => {
    if (!combatUiActive || !activeChatId || !combatStartMessageId) return;

    if (effectiveCombatStyle !== "tactical") return;

    // Only for a FRESH battle — a restored in-progress snapshot keeps its background.
    if (chatMeta.gameTacticalCombatSnapshot) return;

    // Respect the same asset-generation gating the manual scene-background path uses.
    if (gameStoryboardBackgroundVisualEnabled || !gameBackgroundGenerationEnabled) return;

    // Fire exactly once per battle (keyed by the message that started it).
    if (tacticalAutoBackgroundFiredRef.current === combatStartMessageId) return;
    tacticalAutoBackgroundFiredRef.current = combatStartMessageId;

    const styleNotes = combatSceneMeta?.styleNotes ?? null;
    const environmentText = combatSceneMeta?.environment?.trim() || "";
    const time = styleNotes?.timeOfDay || gameSnapshot?.time || metaTime || "";
    const weather = styleNotes?.weather || gameSnapshot?.weather || "";
    // Battle-flavored establishing shot: reads like a battlefield with no characters,
    // mirroring how handleManualSceneBackground assembles its scene description.
    const backgroundDescription = [
      "Tactical battlefield establishing shot: a wide empty battleground viewed from above, no characters or units present.",
      environmentText ? `Environment: ${environmentText}` : null,
      styleNotes?.environmentType ? `Terrain: ${styleNotes.environmentType}` : null,
      styleNotes?.atmosphere ? `Atmosphere: ${styleNotes.atmosphere}` : null,
      time ? `Time: ${time}` : null,
      weather ? `Weather: ${weather}` : null,
      gameSnapshot?.location ? `Location: ${gameSnapshot.location}` : null,
      combatSetupConfig?.genre ? `Genre: ${String(combatSetupConfig.genre)}` : null,
      combatSetupConfig?.setting ? `Setting: ${String(combatSetupConfig.setting)}` : null,
      chatMeta.gameWorldOverview ? `World: ${String(chatMeta.gameWorldOverview).slice(0, 220)}` : null,
    ]
      .filter(Boolean)
      .join(". ")
      .slice(0, 500);

    if (!backgroundDescription.trim()) return;

    const slugBase = backgroundOptionKey(
      ["tactical-battle", gameSnapshot?.location || chat.name, combatStartMessageId].filter(Boolean).join("-"),
    ).slice(0, 72);
    const assetPayload: GameAssetGenerationPayload = {
      chatId: activeChatId,
      backgroundTag: slugBase || `tactical-battle-${Date.now().toString(36)}`,
      backgroundDescription,
      forceBackground: true,
      debugMode: useUIStore.getState().debugMode,
    };

    // Non-interactive: bypass the prompt-review modal for this auto path.
    void runGameAssetGeneration(assetPayload, { allowPromptReview: false })
      .then((result) => {
        if (!result?.generatedBackground && !result?.fallbackBackground) return;
        return applyGeneratedAssets(result);
      })
      .catch((err) => {
        console.warn("[game-combat] Failed to auto-generate tactical battle background", err);
      });
  }, [
    combatUiActive,
    activeChatId,
    combatStartMessageId,
    combatSceneMeta,
    effectiveCombatStyle,
    combatSetupConfig?.genre,
    combatSetupConfig?.setting,
    chatMeta.gameTacticalCombatSnapshot,
    chatMeta.gameWorldOverview,
    chat.name,
    gameBackgroundGenerationEnabled,
    gameStoryboardBackgroundVisualEnabled,
    gameSnapshot?.location,
    gameSnapshot?.time,
    gameSnapshot?.weather,
    metaTime,
    runGameAssetGeneration,
    applyGeneratedAssets,
  ]);

  const retryCombatGeneration = useCallback(() => {
    const messageId = queuedCombatGeneration?.messageId ?? latestAssistantMsg?.id;
    if (!messageId) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.noCurrentTurnIsAvailableForCombatGeneration"));
      return;
    }
    if (activeChatId) forgetCombatSetupFailure(activeChatId, messageId);
    setQueuedCombatGeneration({ messageId, notify: true });
    setPreparedCombatState(null);
    setCombatGenerationError(null);
    generateCombatStateForMessage(messageId, true);
  }, [
    activeChatId,
    generateCombatStateForMessage,
    latestAssistantMsg?.id,
    queuedCombatGeneration?.messageId,
    localizeUi,
  ]);

  /** Keeps the identity-stable combat seam pointing at the CURRENT generator
   *  (whose own identity tracks its render-state deps). */
  const generateCombatRef = useRef(generateCombatStateForMessage);
  useEffect(() => {
    generateCombatRef.current = generateCombatStateForMessage;
  });

  /** Shared combat-start core (#5094): the manual button (after its confirm dialog) and an
   *  Experience's requestCombat both funnel through here — ONE path into the vanilla
   *  generation pass, so a package can never trigger side effects the button would not.
   *  The vanilla LLM pass still decides what the encounter is. Reads everything through
   *  refs so the identity-stable package callback can never act on a stale closure;
   *  `notify` keeps Engine toasts off the package path (the Experience renders its own
   *  feedback from the returned refusal code). */
  const startCombatGeneration = useCallback(
    (notify: boolean): "started" | "combat-active" | "pending" | "no-turn" | "unavailable" => {
      const seam = combatSeamRef.current;
      if (seam.concluded || seam.replayActive) return "unavailable";
      if (seam.combatUiActive) {
        if (notify) toast(t("ui.game.gamesurfacecomponent.combatAlreadyActive"));
        return "combat-active";
      }
      if (combatGenerationInFlightRef.current) {
        if (notify) toast(t("ui.game.gamesurfacecomponent.combatAlreadyPreparing"));
        return "pending";
      }
      const messageId = latestAssistantMsgRef.current?.id;
      if (!messageId) {
        if (notify) toast.error(localizeUi("ui.game.gamesurfacecomponent.theGmNeedsToWriteAtLeastOneTurn"));
        return "no-turn";
      }
      // A fight already made for this turn, waiting to open, is never made twice (a second Combat press generated a second encounter); asking again opens it now.
      if (preparedCombatStateRef.current && queuedCombatGenerationRef.current?.messageId === messageId) {
        setQueuedCombatGeneration((queued) => (queued ? { ...queued, asked: true } : queued));
        return "pending";
      }
      setQueuedCombatGeneration({ messageId, notify, asked: true });
      setPreparedCombatState(null);
      setCombatGenerationError(null);
      generateCombatRef.current(messageId, notify);
      return "started";
    },
    [localizeUi, t],
  );

  const handleRequestManualCombatStart = useCallback(async () => {
    // Pre-dialog guards so the player is never asked to confirm a request that
    // must fail — the core re-checks all of them (fresh, via refs) afterwards.
    if (combatUiActive) {
      toast(t("ui.game.gamesurfacecomponent.combatAlreadyActive"));
      return;
    }
    if (combatGenerationPending) {
      toast(t("ui.game.gamesurfacecomponent.combatAlreadyPreparing"));
      return;
    }
    if (!latestAssistantMsg?.id) {
      toast.error(localizeUi("ui.game.gamesurfacecomponent.theGmNeedsToWriteAtLeastOneTurn"));
      return;
    }
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.game.gamesurfacecomponent.startCombat"),
      message: localizeUi("ui.game.gamesurfacecomponent.generateATacticalCombatEncounterFromTheCurrentGame"),
      // The buttons say what they do, in the player's language ("No" was English only; game panel 6, L8).
      confirmLabel: localizeUi("ui.game.gamenarration.startCombat"),
      cancelLabel: localizeUi("game.combat.start.notNow"),
      chatStyle: true,
    });
    if (!confirmed) return;
    startCombatGeneration(true);
  }, [combatGenerationPending, combatUiActive, latestAssistantMsg?.id, startCombatGeneration, localizeUi, t]);

  /** Handed to Experience surfaces as requestCombat (#5094). Identity-stable (matching
   *  every other function in the surface props), silent (returns the refusal code
   *  instead of Engine toasts over the package's UI), and confirm-free — the
   *  Experience's own interface already expressed the intent. Deliberately takes no
   *  combatant data: startCombat(party, enemies) would let a package construct combat
   *  outside the vanilla generation path, and combat stays vanilla. */
  const requestExperienceCombat = useCallback(() => startCombatGeneration(false), [startCombatGeneration]);

  // The narration renders these buttons only when the props are supplied, so withholding them beats
  // hiding: no dead button, and no way to reach the Classic flow underneath the surface.
  const classicInventoryOpener = activeExperienceChrome?.providesInventory ? undefined : () => setInventoryOpen(true);
  // Narrated has no battle to set up either: the player starts one by writing it.
  const classicCombatStarter =
    activeExperienceChrome?.providesCombat || fightsNarrated ? undefined : handleRequestManualCombatStart;

  // Engine state handed to the surface slot, recomputed per turn so the surface tracks streaming and
  // new messages. Builds nothing unless the surface is mounted, so a Classic game never pays for it.
  // Declared here (not with the other seams) because it carries the combat seam computed above.
  const experienceSurfaceProps = useMemo(
    () =>
      !experienceSurfaceActive
        ? undefined
        : {
            chatId: activeChatId,
            chatMeta,
            startup: experiencePreparesBeforeStart && !introPresented,
            setStartupReady: experiencePreparesBeforeStart ? setStartupReady : undefined,
            messages,
            latestAssistant: latestAssistantMsg,
            isStreaming,
            scopedAssetMap,
            sendMessage: sendExperienceMessage,
            setExperienceBackgroundTag: pushExperienceBackground,
            setExperienceSpeakerAvatars,
            setExperienceChrome,
            // Who is speaking RIGHT NOW, as the narration plays. Deriving it from the turn text instead yields
            // only the LAST speaker of the turn, which leaves a VN sprite stuck on whoever spoke last.
            activeSpeaker: activeSpeaker
              ? { name: activeSpeaker.name, expression: activeSpeaker.expression ?? null }
              : null,
            experienceChoiceSlotEl,
            // Per-turn state, so the surface can hold its menu until the narration finishes.
            narrationDone,
            latestNarrationText,
            scenePreparing,
            directionsPlaying,
            assetGenerationBlocksScene,
            replayActive,
            sessionInteractive: (chatMeta.gameSessionStatus as string) !== "concluded",
            // The host's sprite-size setting, so the player's slider keeps working in this mode.
            spriteScale: gameFullBodySpriteScale,
            // Combat seam (#5094): the instant the combat UI actually mounts — unlike
            // chatMeta.gameActiveState, the GM's narrative scene state, which lags the
            // flip and can say "combat" without any combat UI existing.
            combatActive: combatUiActive,
            combatStyle: effectiveCombatStyle,
            requestCombat: requestExperienceCombat,
            // Generation progress/outcome mirrors, so a package that requested combat can
            // show its own feedback instead of waiting on combatActive forever.
            combatPending: combatGenerationPending,
            combatError: combatGenerationError,
          },
    [
      experienceSurfaceActive,
      experiencePreparesBeforeStart,
      introPresented,
      setStartupReady,
      activeChatId,
      chatMeta,
      messages,
      latestAssistantMsg,
      isStreaming,
      scopedAssetMap,
      sendExperienceMessage,
      pushExperienceBackground,
      setExperienceSpeakerAvatars,
      setExperienceChrome,
      activeSpeaker,
      experienceChoiceSlotEl,
      narrationDone,
      latestNarrationText,
      scenePreparing,
      directionsPlaying,
      assetGenerationBlocksScene,
      replayActive,
      gameFullBodySpriteScale,
      combatUiActive,
      effectiveCombatStyle,
      requestExperienceCombat,
      combatGenerationPending,
      combatGenerationError,
    ],
  );

  useEffect(() => {
    if (!queuedQte || !latestAssistantMsg?.id) return;
    if (queuedQte.messageId !== latestAssistantMsg.id) return;
    if (interruptedInteractiveCommandKeysRef.current.has(interactiveCommandKey(activeChatId, queuedQte.messageId))) {
      setQueuedQte(null);
      return;
    }
    if (activeQte || roomTurnBlocked) return;
    if (isStreaming || scenePreparing || assetGenerationBlocksScene || directionsPlaying) return;
    if (latestNarrationText && !narrationDone) return;

    setActiveQte({ ...queuedQte.qte, deadline: Date.now() + queuedQte.qte.timer * 1000 });
    setQueuedQte(null);
  }, [
    activeChatId,
    queuedQte,
    latestAssistantMsg?.id,
    activeQte,
    roomTurnBlocked,
    isStreaming,
    scenePreparing,
    assetGenerationBlocksScene,
    directionsPlaying,
    latestNarrationText,
    narrationDone,
  ]);

  // Build combat combatant arrays when a pending encounter arrives
  useEffect(() => {
    if (!pendingEncounter) return;
    const enc = pendingEncounter;
    setPendingEncounter(null);

    type CombatStatLike = { name: string; value: number; max?: number };

    const normalizeKey = (value: string) =>
      value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
    const aliasMatches = (value: string, aliases: string[]) => aliases.some((alias) => value === normalizeKey(alias));
    const findStat = (stats: CombatStatLike[], aliases: string[]) =>
      stats.find((stat) => aliasMatches(normalizeKey(stat.name), aliases));
    const readNumeric = (value: unknown) => {
      const numericValue = Number(value);
      return Number.isFinite(numericValue) ? numericValue : null;
    };
    const gameCharacterCards = Array.isArray(chatMeta.gameCharacterCards)
      ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
      : [];

    const playerBarStats = [
      ...((gameSnapshot?.playerStats?.stats ?? []) as CombatStatLike[]),
      ...((gameSnapshot?.personaStats ?? []) as CombatStatLike[]),
    ];
    const playerAttributes = {
      str: readNumeric(gameSnapshot?.playerStats?.attributes?.str) ?? null,
      dex: readNumeric(gameSnapshot?.playerStats?.attributes?.dex) ?? null,
      con: readNumeric(gameSnapshot?.playerStats?.attributes?.con) ?? null,
      int: readNumeric(gameSnapshot?.playerStats?.attributes?.int) ?? null,
      wis: readNumeric(gameSnapshot?.playerStats?.attributes?.wis) ?? null,
      cha: readNumeric(gameSnapshot?.playerStats?.attributes?.cha) ?? null,
    };

    const enemyCombatants: Combatant[] = enc.enemies.map((e, i) => ({
      id: `enemy-${i}-${e.name.toLowerCase().replace(/\s+/g, "-")}`,
      name: e.name,
      hp: e.hp,
      maxHp: e.hp,
      attack: e.attack,
      defense: e.defense,
      speed: e.speed,
      level: e.level,
      side: "enemy" as const,
      element: e.element,
    }));
    setCombatEnemies(
      enemyCombatants.map((c) => ({ ...c, tactics: assignCombatTactics(c, Math.floor(Math.random() * 0x100000000)) })),
    );

    const playerMembers = partyMembers.filter((member) => member.id.startsWith("persona:"));
    const npcByPartyId = buildPartyNpcLookup(npcs, chatMeta.gameNpcs);
    const resolveAllyMember = (allyName: string): GamePartyMemberInfo | null => {
      const partyMember = findNamedEntry(partyMembers, allyName, (member) => member.name);
      if (partyMember) return partyMember;

      const libraryCharacter = findNamedEntry(characters, allyName, (character) => character.name);
      if (libraryCharacter) {
        const fromMap = characterMap.get(libraryCharacter.id);
        return {
          id: libraryCharacter.id,
          name: libraryCharacter.name,
          avatarUrl: libraryCharacter.avatarUrl ?? null,
          avatarCrop: libraryCharacter.avatarCrop ?? fromMap?.avatarCrop ?? null,
          combatIcon: libraryCharacter.combatIcon ?? null,
          nameColor: fromMap?.nameColor,
          dialogueColor: fromMap?.dialogueColor,
          canRemove: false,
        };
      }

      const trackedNpc = findNamedEntry(Array.from(npcByPartyId.values()), allyName, (npc) => npc.name);
      if (trackedNpc) {
        return {
          id: buildPartyNpcId(trackedNpc.name),
          name: trackedNpc.name,
          avatarUrl: trackedNpc.avatarUrl ?? null,
          canRemove: false,
        };
      }

      const presentCharacter = gameSnapshot?.presentCharacters?.find((candidate) =>
        candidate.name ? characterNamesMatch(candidate.name, allyName) : false,
      );
      const presentName = presentCharacter?.name?.trim() || allyName.trim();
      return presentName
        ? {
            id: presentCharacter?.characterId ?? buildPartyNpcId(presentName),
            name: presentName,
            avatarUrl:
              typeof presentCharacter?.avatarPath === "string" && presentCharacter.avatarPath.trim()
                ? presentCharacter.avatarPath
                : null,
            avatarCrop: normalizeAvatarCrop(presentCharacter?.avatarCrop),
            canRemove: false,
          }
        : null;
    };

    const combatMembers: GamePartyMemberInfo[] =
      enc.allies === null
        ? playerMembers
        : Array.isArray(enc.allies)
          ? [
              ...playerMembers,
              ...enc.allies
                .map(resolveAllyMember)
                .filter((member): member is GamePartyMemberInfo => !!member && !member.id.startsWith("persona:")),
            ]
          : partyMembers;
    const uniqueCombatMembers = Array.from(
      new Map(
        combatMembers.filter((member) => !!member.id && !!member.name).map((member) => [member.id, member]),
      ).values(),
    );

    const partyCombatants: Combatant[] = uniqueCombatMembers
      .filter((m) => !!m.id && !!m.name)
      .map((m) => {
        const isPlayerMember = m.id.startsWith("persona:");
        const snap = isPlayerMember
          ? null
          : gameSnapshot?.presentCharacters?.find(
              (pc) => pc.characterId === m.id || normalizeTextForMatch(pc.name) === normalizeTextForMatch(m.name),
            );
        const stats = (isPlayerMember ? playerBarStats : (snap?.stats ?? [])) as CombatStatLike[];
        const gameCard = findGameCombatCard(gameCharacterCards as StoredGameCombatCard[], m.name);
        const cardRpgStats = gameCard?.rpgStats ?? null;
        const cardAttributes = new Map(
          Array.isArray(cardRpgStats?.attributes)
            ? cardRpgStats.attributes
                .map((attribute) => {
                  const name = typeof attribute?.name === "string" ? normalizeKey(attribute.name) : "";
                  const value = readNumeric(attribute?.value);
                  return name && value != null ? ([name, value] as const) : null;
                })
                .filter((entry): entry is readonly [string, number] => !!entry)
            : [],
        );
        const hpStat = findStat(stats, ["hp", "health", "hit points"]);
        const mpStat = findStat(stats, ["mp", "mana", "magic points", "energy"]);
        const hpFromCard = readNumeric(cardRpgStats?.hp?.value) ?? readNumeric(cardRpgStats?.hp?.max);
        const maxHpFromCard = readNumeric(cardRpgStats?.hp?.max) ?? hpFromCard;
        const attributeValue = (...aliases: string[]) => {
          for (const alias of aliases) {
            const normalizedAlias = normalizeKey(alias);
            if (cardAttributes.has(normalizedAlias)) return cardAttributes.get(normalizedAlias) ?? null;
            if (isPlayerMember && normalizedAlias in playerAttributes) {
              return playerAttributes[normalizedAlias as keyof typeof playerAttributes];
            }
          }
          return null;
        };
        const levelStat = findStat(stats, ["level", "lvl"]);
        const pLevel = Math.max(
          1,
          Math.round(attributeValue("level", "lvl") ?? levelStat?.value ?? sessionNumber ?? 5),
        );
        const manaFromCard = readGameCardPool(gameCard, "mp", "mana", "magic points", "energy");
        const attackStat = findStat(stats, ["attack", "atk", "power", "strength"]);
        const defenseStat = findStat(stats, ["defense", "def", "armor", "guard"]);
        const speedStat = findStat(stats, ["speed", "spd", "agility", "dexterity"]);
        const intelligenceValue = attributeValue("int", "intelligence", "wis", "wisdom");
        const derivedAttack = attributeValue("attack", "atk", "str", "strength") ?? 8 + pLevel * 2;
        const derivedDefense = attributeValue("defense", "def", "con", "constitution") ?? 5 + pLevel;
        const derivedSpeed = attributeValue("speed", "spd", "dex", "dexterity", "agility") ?? 5 + pLevel;
        const derivedMaxHp = maxHpFromCard ?? 50 + pLevel * 10;
        const derivedHp = hpFromCard ?? derivedMaxHp;
        const derivedMaxMp =
          manaFromCard?.max ?? (intelligenceValue != null ? 12 + intelligenceValue * 2 : 20 + pLevel * 3);
        const derivedMp = manaFromCard?.value ?? derivedMaxMp;

        return {
          id: m.id,
          name: m.name,
          hp: hpStat?.value ?? derivedHp,
          maxHp: hpStat?.max ?? hpStat?.value ?? derivedMaxHp,
          mp: mpStat?.value ?? derivedMp,
          maxMp: mpStat?.max ?? mpStat?.value ?? derivedMaxMp,
          attack: attackStat?.value ?? derivedAttack,
          defense: defenseStat?.value ?? derivedDefense,
          speed: speedStat?.value ?? derivedSpeed,
          level: pLevel,
          side: "player" as const,
          sprite: combatTokenSprite(m),
          skills: combatSkillsFromSheet(gameCard?.abilities),
          // Their own temperament, the same in every fight: the card's, or one
          // drawn once for this game until a fight's setup keeps one on the card.
          aiHints: withKeptTemperament(
            undefined,
            gameCardTemperament(gameCard as Record<string, unknown> | undefined)?.current ??
              partyTemperamentFallback(activeChatId, typeof gameCard?.name === "string" ? gameCard.name : m.name),
          ),
        };
      });

    if (partyCombatants.length === 0) {
      // partyMembers always includes at least a persona fallback, so this should not happen. If it
      // does, abort cleanly and roll back to exploration so the player isn't stranded in combat
      // state with no UI.
      console.warn("[game] Combat aborted: party is empty or malformed.", { partyMembers, allies: enc.allies });
      setCombatEnemies(null);
      useGameModeStore.getState().setGameState("exploration");
      if (activeChatId) {
        transitionGameState.mutate({ chatId: activeChatId, newState: "exploration" });
      }
      return;
    }

    // The `[combat:]` tag path set the anchor before it queued this encounter, so it is already in
    // hand here.
    startBattleParty(
      partyCombatants.map((c) => ({ ...c, tactics: assignCombatTactics(c, Math.floor(Math.random() * 0x100000000)) })),
      setCombatParty,
      combatStartMessageId,
    );
  }, [
    pendingEncounter,
    partyMembers,
    gameSnapshot,
    activeChatId,
    chatMeta.gameCharacterCards,
    chatMeta.gameNpcs,
    characters,
    characterMap,
    combatStartMessageId,
    npcs,
    startBattleParty,
    transitionGameState,
    sessionNumber,
  ]);

  // Fields switched off in the Character Tracker's settings stay off the party cards (#10266).
  const characterFieldsOff = useCharacterTrackerFieldsOff();
  const personaCardBars = usePersonaCardBars();
  const partyCards = useMemo(() => {
    const cards: Record<
      string,
      {
        title: string;
        subtitle?: string;
        mood?: string;
        status?: string;
        level?: number;
        avatarUrl?: string | null;
        avatarCrop?: AvatarCrop | null;
        stats?: Array<{ name: string; value: number; max?: number; color?: string }>;
        inventory?: Array<{ name: string; quantity?: number; location?: string }>;
        customFields?: Record<string, string>;
        gameCard?: {
          shortDescription: string;
          class: string;
          abilities: string[];
          strengths: string[];
          weaknesses: string[];
          extra: Record<string, string>;
          rpgStats?: {
            attributes: Array<{ name: string; value: number }>;
            hp: { value: number; max: number };
            pools?: import("@marinara-engine/shared").RPGStatPool[];
          };
        };
      }
    > = {};

    // Game character cards from setup, matched leniently so aliases still reuse saved sheets.
    const gameCharCards = Array.isArray(chatMeta.gameCharacterCards)
      ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
      : [];
    const findGameCard = (name: string) =>
      findNamedEntry(gameCharCards, name, (card) => (typeof card.name === "string" ? card.name : null));
    // What each member carries, read off their own bag: the player's is every stack with no holder.
    const bags = gameInventoryBags(inventoryItems);
    const bagInventory = (holder: string | undefined) =>
      (bags.find((bag) => gameInventoryBagKey(bag.holder) === gameInventoryBagKey(holder))?.items ?? []).map(
        (item) => ({ name: item.name, quantity: item.quantity }),
      );

    const personaStats = (gameSnapshot?.personaStats ?? []).map((stat) => {
      const bar = findPersonaStatBar(personaCardBars, stat.name);
      const range = getStatRange(stat, bar);
      return {
        name: stat.name,
        value: stat.value,
        max: stat.max,
        color: range?.color || stat.color,
        min: getStatEditBounds(stat, bar).min,
        label: range?.label.trim(),
      };
    });

    // Build base cards from character data — name and avatar only.
    // Subtitle, status, stats, etc. come exclusively from the game snapshot.
    const config = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
    const partyIds = mergeUniqueIds(getActivePartyIds(chatMeta), chatCharacterIds);
    const npcByPartyId = buildPartyNpcLookup(npcs, chatMeta.gameNpcs);
    for (const charId of partyIds) {
      const c = characters.find((ch) => ch.id === charId);
      const npc = c ? null : npcByPartyId.get(charId);
      const name = c?.name ?? npc?.name ?? "";
      if (!name) continue;
      const gc = findGameCard(name);
      const carried = bagInventory(name);
      cards[charId] = {
        title: name,
        ...(carried.length > 0 ? { inventory: carried } : {}),
        subtitle: npc?.location || undefined,
        status: npc?.description || undefined,
        avatarUrl: c?.avatarUrl ?? npc?.avatarUrl ?? null,
        avatarCrop: c?.avatarCrop ?? null,
        level: Math.max(
          1,
          Math.round(
            readGameCardAttribute(gc as StoredGameCombatCard | undefined, "level", "lvl") ?? sessionNumber ?? 1,
          ),
        ),
        gameCard: gc
          ? {
              shortDescription: (gc.shortDescription as string) || "",
              class: (gc.class as string) || "",
              abilities: (gc.abilities as string[]) || [],
              strengths: (gc.strengths as string[]) || [],
              weaknesses: (gc.weaknesses as string[]) || [],
              extra: (gc.extra as Record<string, string>) || {},
              rpgStats: gc.rpgStats as
                | {
                    attributes: Array<{ name: string; value: number }>;
                    hp: { value: number; max: number };
                    pools?: import("@marinara-engine/shared").RPGStatPool[];
                  }
                | undefined,
            }
          : undefined,
      };
    }

    // Overlay game-state data from snapshot (stats, mood, etc.)
    const presentCharacters = omitCharacterTrackerFields(gameSnapshot?.presentCharacters ?? [], [
      ...characterFieldsOff,
    ]);
    for (const pc of presentCharacters) {
      const existing = cards[pc.characterId];
      cards[pc.characterId] = {
        ...existing,
        title: pc.name || existing?.title || t("commandCenter.values.unknown"),
        subtitle: pc.outfit || pc.appearance || existing?.subtitle || undefined,
        mood: pc.mood || existing?.mood || undefined,
        status: pc.thoughts || existing?.status || undefined,
        avatarUrl: pc.avatarPath || existing?.avatarUrl || null,
        avatarCrop: normalizeAvatarCrop(pc.avatarCrop) ?? existing?.avatarCrop ?? null,
        stats:
          (pc.stats ?? []).length > 0
            ? (pc.stats ?? []).map((s) => ({ name: s.name, value: s.value, max: s.max, color: s.color }))
            : existing?.stats,
        customFields: pc.customFields || existing?.customFields,
        inventory: existing?.inventory,
        gameCard: existing?.gameCard,
      };
    }

    // Members the game hasn't given stats yet show their sheet: the one copied at setup, else the card's own.
    for (const charId of partyIds) {
      const card = cards[charId];
      if (!card || (card.stats?.length ?? 0) > 0) continue;
      const sheet = card.gameCard?.rpgStats ?? characters.find((ch) => ch.id === charId)?.rpgStats;
      const sheetStats = rpgSheetStats(sheet);
      if (sheetStats.length) card.stats = sheetStats;
    }

    // Player persona card. A Dungeon Master plays no character in the story, so none is shown.
    if (gameDm.mode === "player") {
      // No player card.
    } else if (personaInfo?.name) {
      const configPersonaId = (config?.personaId as string | undefined) ?? null;
      const personaId = configPersonaId ? `persona:${configPersonaId}` : "persona:active";
      const gc = findGameCard(personaInfo.name);
      cards[personaId] = {
        title: personaInfo.name,
        subtitle: t("ui.game.gamesurfacecomponent.playerCharacter"),
        avatarUrl: personaInfo.avatarUrl ?? null,
        avatarCrop: personaInfo.avatarCrop ?? null,
        level: Math.max(
          1,
          Math.round(
            readGameCardAttribute(gc as StoredGameCombatCard | undefined, "level", "lvl") ?? sessionNumber ?? 1,
          ),
        ),
        status: gameSnapshot?.playerStats?.status || undefined,
        stats: [
          ...personaStats,
          ...(gameSnapshot?.playerStats?.stats ?? []).map((s) => ({
            name: s.name,
            value: s.value,
            max: s.max,
            color: s.color,
          })),
        ],
        inventory: bagInventory(undefined),
        gameCard: gc
          ? {
              shortDescription: (gc.shortDescription as string) || "",
              class: (gc.class as string) || "",
              abilities: (gc.abilities as string[]) || [],
              strengths: (gc.strengths as string[]) || [],
              weaknesses: (gc.weaknesses as string[]) || [],
              extra: (gc.extra as Record<string, string>) || {},
              rpgStats: gc.rpgStats as
                { attributes: Array<{ name: string; value: number }>; hp: { value: number; max: number } } | undefined,
            }
          : undefined,
      };
    } else {
      // No persona selected — default player card
      cards["persona:default"] = {
        title: t("ui.game.gamesurfacecomponent.playerName"),
        subtitle: t("ui.game.gamesurfacecomponent.playerCharacter"),
        avatarUrl: null,
        level: sessionNumber,
        status: gameSnapshot?.playerStats?.status || undefined,
        stats: [
          ...personaStats,
          ...(gameSnapshot?.playerStats?.stats ?? []).map((s) => ({
            name: s.name,
            value: s.value,
            max: s.max,
            color: s.color,
          })),
        ],
        inventory: bagInventory(undefined),
      };
    }

    // The room's other players, on the cards the room made for them.
    for (const guest of roomHumans?.guests ?? []) {
      const gc = findGameCard(guest.name);
      const existing = cards[guest.id];
      const carried = bagInventory(guest.name);
      cards[guest.id] = {
        ...existing,
        title: guest.name,
        subtitle: existing?.subtitle ?? t("ui.game.gamesurfacecomponent.playerCharacter"),
        avatarUrl: existing?.avatarUrl ?? null,
        level: Math.max(
          1,
          Math.round(
            readGameCardAttribute(gc as StoredGameCombatCard | undefined, "level", "lvl") ?? sessionNumber ?? 1,
          ),
        ),
        ...(carried.length > 0 ? { inventory: carried } : {}),
        gameCard: gc
          ? {
              shortDescription: (gc.shortDescription as string) || "",
              class: (gc.class as string) || "",
              abilities: (gc.abilities as string[]) || [],
              strengths: (gc.strengths as string[]) || [],
              weaknesses: (gc.weaknesses as string[]) || [],
              extra: (gc.extra as Record<string, string>) || {},
              rpgStats: gc.rpgStats as
                { attributes: Array<{ name: string; value: number }>; hp: { value: number; max: number } } | undefined,
            }
          : existing?.gameCard,
      };
    }

    // Classic: the level, class and fight HP/MP come from the character's progression, so the party list
    // agrees with the sheet instead of the story's own label and tracker numbers.
    if (
      (config as { marinaraClasses?: boolean } | undefined)?.marinaraClasses === true &&
      gameRuleset.status === "none"
    ) {
      for (const [id, card] of Object.entries(cards)) {
        const progression = readMarinaraCardProgression(findGameCard(card.title)?.marinara);
        if (!progression) continue;
        const fighter = marinaraPartyFighter(card.title, card.title, progression);
        const others = (card.stats ?? []).filter((stat) => !/^(hp|health|mp|mana)$/i.test(stat.name.trim()));
        cards[id] = {
          ...card,
          subtitle: marinaraClass(progression.activeClass)?.label ?? card.subtitle,
          level: progression.level,
          stats: [
            { name: "HP", value: fighter.maxHp, max: fighter.maxHp },
            { name: "MP", value: fighter.maxMp, max: fighter.maxMp },
            ...others,
          ],
        };
      }
    }

    return cards;
  }, [
    chatCharacterIds,
    chatMeta,
    gameSnapshot,
    characterFieldsOff,
    personaInfo,
    personaCardBars,
    characters,
    npcs,
    sessionNumber,
    inventoryItems,
    roomHumans,
    gameRuleset.status,
    gameDm.mode,
    t,
  ]);

  // An Experience's prepared fights and the map's places, for a human DM's screen.
  const dmModuleFights = useMemo(() => {
    if (gameDm.mode === "ai") return [];
    const story = chatMeta.gameStory as
      | {
          fights?: Array<{
            id?: string;
            name?: string;
            note?: string;
            creatures?: Array<{ creature?: string; name?: string; count?: number }>;
          }>;
        }
      | null
      | undefined;
    return (Array.isArray(story?.fights) ? story.fights : []).flatMap((fight, index) => {
      if (!fight?.name) return [];
      const foes = (fight.creatures ?? [])
        .map((foe) => `${(foe.count ?? 1) > 1 ? `${foe.count} × ` : ""}${foe.name || foe.creature || ""}`.trim())
        .filter(Boolean)
        .join(", ");
      return [
        { id: fight.id || `fight-${index}`, name: fight.name, text: [foes, fight.note].filter(Boolean).join(". ") },
      ];
    });
  }, [chatMeta.gameStory, gameDm.mode]);
  const dmPlaces = useMemo(() => {
    if (gameDm.mode === "ai") return [];
    const map = chatMeta.gameMap as
      | { nodes?: Array<{ label?: string; emoji?: string; description?: string; discovered?: boolean }> }
      | null
      | undefined;
    const seen = new Set<string>();
    return (Array.isArray(map?.nodes) ? map.nodes : []).flatMap((node) => {
      const name = node?.label?.trim();
      if (!name || node.discovered === false || seen.has(name.toLowerCase())) return [];
      seen.add(name.toLowerCase());
      return [{ name, emoji: node.emoji, description: node.description }];
    });
  }, [chatMeta.gameMap, gameDm.mode]);

  // The DM screen's view of the running game (GameDmPanel), only in a game a person runs.
  const dmScreen = useMemo<GameDmScreenData | undefined>(() => {
    if (gameDm.mode === "ai") return undefined;
    return {
      party: partyMembers.map((member) => {
        const card = partyCards[member.id];
        const sheetHp = card?.gameCard?.rpgStats?.hp;
        const statHp = card?.stats?.find((stat) => /^(hp|health|hit points)$/iu.test(stat.name.trim()));
        // During a fight the combat screen holds the live health; the sheet catches up afterwards.
        const fighter =
          gameState === "combat"
            ? combatParty?.find((combatant) => combatant.name.trim().toLowerCase() === member.name.trim().toLowerCase())
            : undefined;
        const hp = fighter
          ? { value: fighter.hp, max: fighter.maxHp }
          : (sheetHp ?? (statHp && statHp.max != null ? { value: statHp.value, max: statHp.max } : null));
        const role = [
          card?.gameCard?.class,
          card?.level != null ? t("game.dm.screen.level", { level: card.level }) : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          name: member.name,
          role: role || undefined,
          hp,
          status: card?.status || undefined,
          stats: card?.stats,
          inventory: card?.inventory,
        };
      }),
      people: npcs.map((npc) => ({
        name: npc.name,
        emoji: npc.emoji,
        location: npc.location,
        reputation: npc.reputation,
      })),
      place: gameSnapshot?.location || storyJournalQuery.data?.where?.[0] || null,
      time: gameSnapshot?.time ?? null,
      weather: gameSnapshot?.weather ?? null,
      story: gameDm.story,
      objectives: storyJournalQuery.data?.objectives ?? [],
      moduleFights: dmModuleFights,
      places: dmPlaces,
      beat: typeof chatMeta.gameDmBeat === "number" ? chatMeta.gameDmBeat : null,
      fights: Array.isArray(chatMeta.gameDmFights) ? (chatMeta.gameDmFights as GameDmFight[]) : [],
      narratedFights: fightsNarrated,
      fightOn: inNarratedFight,
      tracker: readGameDmFight(chatMeta.gameDmFight),
    };
  }, [
    combatParty,
    gameState,
    fightsNarrated,
    inNarratedFight,
    chatMeta.gameDmFight,
    gameDm.mode,
    gameDm.story,
    partyMembers,
    partyCards,
    npcs,
    gameSnapshot?.location,
    gameSnapshot?.time,
    gameSnapshot?.weather,
    chatMeta.gameDmBeat,
    chatMeta.gameDmFights,
    storyJournalQuery.data?.where,
    storyJournalQuery.data?.objectives,
    dmModuleFights,
    dmPlaces,
    t,
  ]);

  const handleSaveCharacterSheet = useCallback(
    async (
      cardTitle: string,
      gameCard: GameCharacterSheetGameCard | undefined,
      multiplayerSheetBase?: HostSheetBase,
    ) => {
      if (!activeChatId) return;

      const normalizedTitle = cardTitle.trim();
      if (!normalizedTitle) return;

      const currentCards = Array.isArray(chatMeta.gameCharacterCards)
        ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
        : [];
      const currentIndex = currentCards.findIndex(
        (entry) => typeof entry.name === "string" && entry.name.toLowerCase() === normalizedTitle.toLowerCase(),
      );

      const sanitizedGameCard = gameCard
        ? {
            name: normalizedTitle,
            shortDescription: gameCard.shortDescription.trim(),
            class: gameCard.class.trim(),
            abilities: gameCard.abilities.map((value: string) => value.trim()).filter(Boolean),
            strengths: gameCard.strengths.map((value: string) => value.trim()).filter(Boolean),
            weaknesses: gameCard.weaknesses.map((value: string) => value.trim()).filter(Boolean),
            extra: Object.fromEntries(
              Object.entries(gameCard.extra as Record<string, string>)
                .map(([key, value]) => [key.trim(), String(value).trim()] as const)
                .filter(([key, value]) => key && value),
            ),
            ...(gameCard.rpgStats
              ? {
                  rpgStats: {
                    attributes: gameCard.rpgStats.attributes
                      .map((attr: { name: string; value: number }) => ({
                        name: attr.name.trim(),
                        value: Number(attr.value) || 0,
                      }))
                      .filter((attr: { name: string; value: number }) => attr.name),
                    hp: {
                      value: Math.max(0, Number(gameCard.rpgStats.hp.value) || 0),
                      max: Math.max(1, Number(gameCard.rpgStats.hp.max) || 1),
                    },
                    pools: normalizeRpgStatPools(gameCard.rpgStats),
                  },
                }
              : {}),
          }
        : null;

      const updatedCards = [...currentCards];
      if (sanitizedGameCard) {
        if (currentIndex >= 0) {
          // This editor only knows the fields above. What the game owns on the same card and edits
          // elsewhere rides along instead of being dropped: the ruleset sheet, the Classic progression
          // (class levels, gear, tamed beasts), the temperament and the multiplayer seat.
          const existing = currentCards[currentIndex] ?? {};
          const kept = Object.fromEntries(
            (
              ["rulesetSheet", "marinara", "temperament", "temperamentInitial", "multiplayerParticipantId"] as const
            ).flatMap((field) => (existing[field] != null ? [[field, existing[field]] as const] : [])),
          );
          updatedCards[currentIndex] = { ...sanitizedGameCard, ...kept };
        } else {
          updatedCards.push(sanitizedGameCard);
        }
      } else if (currentIndex >= 0) {
        updatedCards.splice(currentIndex, 1);
      } else {
        return;
      }

      try {
        await updateChatMetadata.mutateAsync({
          id: activeChatId,
          gameCharacterCards: updatedCards,
          multiplayerSheetBase,
        });
        toast.success(localizeUi("ui.game.gamesurfacecomponent.value1SheetUpdated", { value1: normalizedTitle }));
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.failedToSaveCharacterSheet"));
        throw error;
      }
    },
    [activeChatId, chatMeta.gameCharacterCards, updateChatMetadata, localizeUi],
  );

  // Ruleset sheets
  // A game that pinned a ruleset carries a per-card BUILD on `gameCharacterCards[].rulesetSheet`
  // and LIVE state in the game-state snapshot, so a swipe rewinds what was spent. The resolution
  // itself (`gameRuleset`) is read further up, where battles start.
  const { patchField: patchGameStateField } = useGameStatePatcher(activeChatId, "game-ruleset-sheet");

  /** The stored card for a party card's title, matched exactly as `handleSaveCharacterSheet` does. */
  const findStoredGameCard = useCallback(
    (cardTitle: string) => {
      const cards = Array.isArray(chatMeta.gameCharacterCards)
        ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
        : [];
      const wanted = cardTitle.trim().toLowerCase();
      return {
        cards,
        index: cards.findIndex((entry) => typeof entry.name === "string" && entry.name.toLowerCase() === wanted),
      };
    },
    [chatMeta.gameCharacterCards],
  );

  const handleSaveRulesetSheet = useCallback(
    async (cardTitle: string, envelope: RulesetSheetEnvelope, multiplayerSheetBase?: HostSheetBase) => {
      // Every path that does not save REJECTS, so the sheet keeps the draft instead of closing the
      // editor on edits that went nowhere.
      if (!activeChatId) {
        const message = localizeUi("game.ruleset.sheet.saveFailed", { name: cardTitle });
        toast.error(message);
        throw new Error(message);
      }
      const { cards, index } = findStoredGameCard(cardTitle);
      // Sheets belong to cards the game already made. Creating one here would invent a party
      // member, so an unmatched name is reported instead.
      if (index < 0) {
        const message = localizeUi("game.ruleset.sheet.noCard", { name: cardTitle });
        toast.error(message);
        throw new Error(message);
      }
      // Only `rulesetSheet` is touched: every other field on the card is the legacy editor's.
      const updatedCards = cards.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, rulesetSheet: envelope } : entry,
      );
      try {
        await updateChatMetadata.mutateAsync({
          id: activeChatId,
          gameCharacterCards: updatedCards,
          multiplayerSheetBase,
        });
        toast.success(localizeUi("game.ruleset.sheet.saved", { name: cardTitle }));
      } catch (error) {
        toastError(error, localizeUi("game.ruleset.sheet.saveFailed", { name: cardTitle }));
        throw error;
      }
    },
    [activeChatId, findStoredGameCard, localizeUi, updateChatMetadata],
  );

  const liveRoomId = sheetBase?.roomId;
  const handleRulesetLiveChange = useCallback(
    (cardTitle: string, next: RulesetLiveState, expected?: RulesetLiveState) => {
      if (!activeChatId) return;
      const key = normalizeCharacterLookupName(cardTitle);
      if (!key) return;
      // Read the snapshot at click time, not at render time: a turn's own sheet commands may have
      // landed since this sheet was rendered, and they must not be written back out.
      const current = useGameStateStore.getState().current;
      // Other players can change their pools between any two polls. Merge this character into
      // the server's live sheets under the same queue as guest item use, even with a local snapshot.
      if (hostedRoom || current?.chatId !== activeChatId) {
        const chatId = activeChatId;
        return writeSheet(async () => {
          try {
            const saved = await api.post<{ rulesetLive: RulesetLiveStates }>("/game/inventory/live", {
              chatId,
              character: cardTitle,
              live: Object.keys(next).length > 0 ? next : null,
              ...(hostedRoom ? { room: { roomId: liveRoomId, expected: expected ?? null } } : {}),
            });
            const shown = useGameStateStore.getState().current;
            if (shown && shown.chatId !== chatId) return;
            useGameStateStore
              .getState()
              .setGameState({ ...(shown ?? createEmptyGameState(chatId)), rulesetLive: saved.rulesetLive });
          } catch (error) {
            toast.error(localizeUi("game.ruleset.sheet.stateNotReady"));
            throw error;
          }
        });
      }
      const { [key]: _previous, ...others } = current.rulesetLive ?? {};
      // The shared op normalises an untouched sheet back to `{}`; storing that would keep an empty
      // entry per character forever.
      patchGameStateField("rulesetLive", Object.keys(next).length > 0 ? { ...others, [key]: next } : others);
    },
    [activeChatId, hostedRoom, liveRoomId, localizeUi, patchGameStateField, writeSheet],
  );

  /** A rest from the in-game sheet, in a game whose ruleset has items: the server takes it, so the
   *  charges it brings back to what the character carries are written with the sheet. Answers with
   *  what the sheet shows after it, or null when it was not taken. */
  const handleRulesetRest = useCallback(
    async (
      cardTitle: string,
      rest: string,
      diceFrom?: Record<string, number>,
      recover?: Array<{ name: string; recover: RulesetUseRecover[] }>,
    ): Promise<string | null> => {
      if (!activeChatId) return null;
      try {
        // A sheet edit still waiting to be saved lands first, so the rest starts from it.
        await flushGameStatePatch(activeChatId);
        const rested = await writeSheet(() =>
          sendInventory((chatId) =>
            api.post<{
              inventory: GameInventoryStack[];
              rulesetLive: RulesetLiveStates;
              now: string;
              recharged: Array<{ item: string; now: number; max: number }>;
              playerStats?: PlayerStats;
            }>("/game/inventory/rest", {
              chatId,
              character: cardTitle,
              rest,
              ...(diceFrom ? { diceFrom } : {}),
              ...(recover ? { recover } : {}),
            }),
          ),
        );
        if (!rested) return null;
        return [
          rested.now,
          ...rested.recharged.map((entry) =>
            localizeUi("game.ruleset.sheet.restRecharged", {
              count: entry.max,
              item: entry.item,
              now: entry.now,
              max: entry.max,
            }),
          ),
        ].join("; ");
      } catch {
        toast.error(localizeUi("game.ruleset.sheet.restFailed"));
        return null;
      }
    },
    [activeChatId, localizeUi, sendInventory, writeSheet],
  );

  const characterSheetRuleset = useMemo<GameCharacterSheetRuleset | undefined>(() => {
    if (gameRuleset.status === "none" || gameRuleset.status === "loading") return undefined;
    if (gameRuleset.status === "unavailable") return { status: "unavailable" };
    const cardTitle = characterSheetCharId ? partyCards[characterSheetCharId]?.title : undefined;
    if (!cardTitle) return undefined;
    const { cards, index } = findStoredGameCard(cardTitle);
    // A stored sheet this version cannot read is kept as it is. Showing the ruleset's defaults in
    // its place would invite a Save that overwrites it, so the block says so and offers nothing.
    // Read on this version's layout, migrated where the ruleset says how (Capability API 1.77).
    const envelope = index >= 0 ? readRulesetSheetEnvelope(gameRuleset.definition, cards[index]?.rulesetSheet) : null;
    if (index >= 0 && !envelope && cards[index]?.rulesetSheet != null) return { status: "unreadable" };
    // What this card holds, as the server reads it for checks and fights: the player's card the
    // player's bag, every other card its own.
    const items =
      inventoryItemBook && rulesetReadsItems(gameRuleset.definition)
        ? rulesetCardItems(
            inventoryItemBook,
            inventoryItems,
            cards.flatMap((card) => (typeof card.name === "string" && card.name.trim() ? [card.name.trim()] : [])),
            inventoryPlayerName,
          )(cardTitle)
        : undefined;
    // Whether they carry more than they should, for a chip on the sheet: their bag against what they
    // can carry, as the inventory reads it.
    const cardNames = cards.flatMap((card) =>
      typeof card.name === "string" && card.name.trim() ? [card.name.trim()] : [],
    );
    const bearer =
      inventoryItemBook?.bearer && gameRuleset.definition.items?.carry
        ? gameInventoryBearerStatus(
            inventoryItems,
            rulesetCardHolder(cardNames, inventoryPlayerName)(cardTitle) ?? undefined,
            inventoryItemBook,
          )
        : undefined;
    const carrying =
      bearer && bearer.encumberedAbove !== undefined
        ? { encumbered: bearer.encumbered, over: gameInventoryOverLimit(bearer) }
        : undefined;
    return {
      status: "ok",
      definition: gameRuleset.definition,
      ...(carrying ? { carrying } : {}),
      // What the pin turned on: the names the sheet heads itself with, and the record the catalog
      // picker leaves hidden entries out by.
      layers: gameRuleset.layers,
      layerOptions: gameRuleset.layerOptions,
      envelope: envelope ?? undefined,
      live: gameSnapshot?.rulesetLive?.[normalizeCharacterLookupName(cardTitle)],
      onLiveChange: (next) =>
        handleRulesetLiveChange(cardTitle, next, gameSnapshot?.rulesetLive?.[normalizeCharacterLookupName(cardTitle)]),
      // Where the ruleset has items, a rest may bring charges back to what is carried.
      ...(inventoryItemBook
        ? {
            onRest: (
              rest: string,
              diceFrom?: Record<string, number>,
              recover?: Array<{ name: string; recover: RulesetUseRecover[] }>,
            ) => handleRulesetRest(cardTitle, rest, diceFrom, recover),
            // What a rest offers to use as it ends (1.789), read off the server's sheet.
            onRestOffers: async (rest: string) =>
              activeChatId
                ? (
                    await api.post<{ offers: RulesetRestRecovery[] }>("/game/inventory/rest-offers", {
                      chatId: activeChatId,
                      character: cardTitle,
                      rest,
                    })
                  ).offers
                : [],
          }
        : {}),
      onEnvelopeSave: (next, base) => handleSaveRulesetSheet(cardTitle, next, base),
      ...(items ? { items } : {}),
      // Mid-fight the fight keeps the sheet's pools and tracks: a slot pressed back with + would be
      // a free spell, so the sheet is shown and not edited until the fight is over.
      ...(combatUiActive ? { readOnly: true } : {}),
    };
  }, [
    activeChatId,
    combatUiActive,
    characterSheetCharId,
    findStoredGameCard,
    gameRuleset,
    gameSnapshot?.rulesetLive,
    handleRulesetLiveChange,
    handleRulesetRest,
    handleSaveRulesetSheet,
    inventoryItemBook,
    inventoryItems,
    inventoryPlayerName,
    partyCards,
  ]);

  // Keep the last settled transcript visible until generation and its scene/agent
  // pipeline are finished. Query refreshes may expose the durable assistant row
  // before those later stages settle, which otherwise previews the next segment.
  const narrationUpdatesBlocked =
    gameInputGenerationBlocked ||
    sequentialGameMediaPending ||
    scenePreparing ||
    sceneAnalysis.isPending ||
    assetGenerationBlocksScene;
  // A transcript that is still loading has not settled. Kept as one, its empty list showed a reloaded game as an
  // empty scene, composer included, until the next tick replaced it with the loaded narration.
  const [settledNarrationSource, setSettledNarrationSource] = useState<{ chatId: string | null; messages: Message[] }>(
    () => ({ chatId: isMessagesLoading ? null : activeChatId, messages }),
  );
  useEffect(() => {
    if (narrationUpdatesBlocked || isMessagesLoading) return;
    const timer = window.setTimeout(() => setSettledNarrationSource({ chatId: activeChatId, messages }), 0);
    return () => window.clearTimeout(timer);
  }, [activeChatId, messages, narrationUpdatesBlocked, isMessagesLoading]);
  const visibleNarrationMessages =
    settledNarrationSource.chatId === activeChatId ? settledNarrationSource.messages : messages;

  const narrationMessages = useMemo(
    () =>
      visibleNarrationMessages.map((m) => ({
        ...m,
        // A DM's scene shows as the Game Master's staged reply; their directions show as a short note.
        // Editing it changes only the action, so the editor starts from the action alone.
        ...(m.role === "user" && hasGameDmTag(m.content)
          ? { content: gameDmDisplayText(m.content, t), editContent: readGameDmTurn(m.content).action }
          : {}),
        characterName: m.characterId ? characterMap.get(m.characterId)?.name : undefined,
      })),
    [visibleNarrationMessages, characterMap, t],
  );

  const sessionStatus = (chatMeta.gameSessionStatus as string) || "active";
  const sessionInteractive = sessionStatus !== "concluded";
  const handleCombatCustomInstruction = useCallback(
    (instruction: string) => {
      // With a human DM, ((notes)) in the maneuver are the DM's secret, the same as in the composer.
      const { text: maneuver, asides } = dmInputMode
        ? splitGameDmAsides(instruction)
        : { text: instruction, asides: [] as string[] };
      const cleanInstruction = maneuver.trim();
      // A note on its own still goes to the GM, so the fight never waits on a turn that was not sent.
      if (!cleanInstruction && asides.length === 0) return;
      if (!sessionInteractive || isStreaming) {
        toast.error(localizeUi("ui.game.gamesurfacecomponent.waitForTheCurrentGmResponseBeforeAttemptingA"));
        return;
      }

      const formatCombatant = (combatant: Combatant) => {
        const effects =
          combatant.statusEffects && combatant.statusEffects.length > 0
            ? `, effects: ${combatant.statusEffects.map((effect) => effect.name).join(", ")}`
            : "";
        const aura = combatant.elementAura ? `, aura: ${combatant.elementAura.element}` : "";
        return `${combatant.name} ${combatant.hp}/${combatant.maxHp} HP${effects}${aura}`;
      };
      const partySnapshot = combatParty?.map(formatCombatant).join("; ") || "unknown";
      const enemySnapshot = combatEnemies?.map(formatCombatant).join("; ") || "unknown";

      const request = [
        cleanInstruction
          ? `I attempt a special combat maneuver: ${cleanInstruction}`
          : `The DM directs this combat turn (see the DM directions).`,
        ``,
        `GM combat adjudication: Resolve this in your GM role using the current fiction and tactical state. If the maneuver creates a real combat condition, emit [status: target="Exact Name" effect="Effect Name" turns=1-3 stat="hp|attack|defense|speed" modifier="+/-N"]. ${gameElements.elements.length ? `If it applies an element, emit [element_attack: element="${gameElements.elements.map((element) => element.id).join("|")}" target="Exact Name"]. ` : ""}Keep [state: combat] unless this action truly ends the fight.`,
        ``,
        `Current combat snapshot: Party: ${partySnapshot}. Enemies: ${enemySnapshot}.`,
      ].join("\n");
      sendMessage(dmInputMode ? writeGameDmTurn({ action: request, directions: asides }) : request);
    },
    [combatEnemies, combatParty, dmInputMode, gameElements, isStreaming, sendMessage, sessionInteractive, localizeUi],
  );
  const sessionSummaries = Array.isArray(chatMeta.gamePreviousSessionSummaries)
    ? (chatMeta.gamePreviousSessionSummaries as SessionSummary[])
    : [];
  const displaySessionNumber =
    sessionStatus === "concluded" ? Math.max(sessionSummaries.length, 1) : sessionSummaries.length + 1;
  const currentSessionSecrets = useMemo<CurrentSessionSecrets>(
    () => ({
      worldOverview: (chatMeta.gameWorldOverview as string) || "",
      storyArc: (chatMeta.gameStoryArc as string) || "",
      plotTwists: Array.isArray(chatMeta.gamePlotTwists) ? (chatMeta.gamePlotTwists as string[]) : [],
      partyArcs: Array.isArray(chatMeta.gamePartyArcs)
        ? (chatMeta.gamePartyArcs as CurrentSessionSecrets["partyArcs"])
        : [],
      maps: availableMaps,
      npcs: Array.isArray(chatMeta.gameNpcs) ? (chatMeta.gameNpcs as GameNpc[]) : [],
      characterCards: Array.isArray(chatMeta.gameCharacterCards)
        ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
        : [],
    }),
    [
      availableMaps,
      chatMeta.gameCharacterCards,
      chatMeta.gameNpcs,
      chatMeta.gamePartyArcs,
      chatMeta.gamePlotTwists,
      chatMeta.gameStoryArc,
      chatMeta.gameWorldOverview,
    ],
  );

  const handleSaveSessionDetails = useCallback(
    async (sessionNumber: number, nextSummary: SessionSummary) => {
      if (!activeChatId) return;

      const trimmedSummary = nextSummary.summary.trim();
      if (!trimmedSummary) {
        const error = new Error(t("ui.game.gamesurfacecomponent.sessionSummaryEmpty"));
        toast.error(error.message);
        throw error;
      }

      const rawSummaries = Array.isArray(chatMeta.gamePreviousSessionSummaries)
        ? (chatMeta.gamePreviousSessionSummaries as unknown[])
        : [];
      const targetIndex = sessionNumber - 1;
      if (targetIndex < 0 || targetIndex >= rawSummaries.length) {
        const error = new Error(t("ui.game.gamesurfacecomponent.sessionSummaryNotFound"));
        toast.error(error.message);
        throw error;
      }

      const updatedSummaries = rawSummaries.map((entry, index) => {
        if (index !== targetIndex) return entry;

        const currentEntry = entry && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
        const currentRecord = currentEntry as Record<string, unknown>;

        return {
          ...currentRecord,
          ...nextSummary,
          sessionNumber,
          summary: trimmedSummary,
          timestamp:
            typeof nextSummary.timestamp === "string" && nextSummary.timestamp.trim()
              ? nextSummary.timestamp
              : typeof currentRecord.timestamp === "string" && currentRecord.timestamp.trim()
                ? currentRecord.timestamp
                : new Date().toISOString(),
        };
      });

      setSavingSessionSummary(sessionNumber);
      try {
        await updateSessionHistoryMetadata.mutateAsync({
          id: activeChatId,
          gamePreviousSessionSummaries: updatedSummaries,
        });
        toast.success(
          localizeUi("ui.game.gamesurfacecomponent.sessionValue1DetailsUpdated", { value1: sessionNumber }),
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("ui.game.gamesurfacecomponent.failedToUpdateSessionDetails");
        toast.error(message);
        throw error instanceof Error ? error : new Error(message);
      } finally {
        setSavingSessionSummary(null);
      }
    },
    [activeChatId, chatMeta.gamePreviousSessionSummaries, updateSessionHistoryMetadata, localizeUi, t],
  );

  const handleSaveCurrentSessionSecrets = useCallback(
    async (nextSecrets: CurrentSessionSecrets, multiplayerSheetBase?: HostSheetBase) => {
      if (!activeChatId) return;

      const nextActiveMap =
        nextSecrets.maps.find((map, index) => getMapId(map, index) === activeMapId) ?? nextSecrets.maps[0] ?? null;
      const nextActiveMapId = nextActiveMap ? getMapId(nextActiveMap) : null;

      setSavingCurrentSessionSecrets(true);
      try {
        await updateChatMetadata.mutateAsync({
          id: activeChatId,
          gameWorldOverview: nextSecrets.worldOverview,
          gameStoryArc: nextSecrets.storyArc,
          gamePlotTwists: nextSecrets.plotTwists,
          gamePartyArcs: nextSecrets.partyArcs,
          gameMaps: nextSecrets.maps,
          gameMap: nextActiveMap,
          activeGameMapId: nextActiveMapId,
          gameNpcs: nextSecrets.npcs,
          gameCharacterCards: nextSecrets.characterCards,
          multiplayerSheetBase,
        });
        useGameModeStore.getState().setNpcs(nextSecrets.npcs);
        useGameModeStore.getState().setMaps(nextSecrets.maps, nextActiveMapId);
        toast.success(localizeUi("ui.game.gamesurfacecomponent.currentSessionSpoilersUpdated"));
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : t("ui.game.gamesurfacecomponent.failedToUpdateCurrentSessionSpoilers");
        toast.error(message);
        throw error instanceof Error ? error : new Error(message);
      } finally {
        setSavingCurrentSessionSecrets(false);
      }
    },
    [activeChatId, activeMapId, updateChatMetadata, localizeUi, t],
  );

  const handleRegenerateSessionConclusion = useCallback(
    async (sessionNumber: number) => {
      if (!activeChatId) return;
      try {
        await regenerateSessionConclusion.mutateAsync({ chatId: activeChatId, sessionNumber });
      } catch (error) {
        if (handleJsonRepairError(error)) return;
        throw error;
      }
    },
    [activeChatId, handleJsonRepairError, regenerateSessionConclusion],
  );

  const handleRegenerateSessionLorebook = useCallback(
    async (sessionNumber: number) => {
      if (!activeChatId) return;
      try {
        await regenerateSessionLorebook.mutateAsync({ chatId: activeChatId, sessionNumber });
      } catch (error) {
        if (handleJsonRepairError(error)) return;
        throw error;
      }
    },
    [activeChatId, handleJsonRepairError, regenerateSessionLorebook],
  );

  const handleUpdateCampaignProgression = useCallback(
    async (sessionNumber: number) => {
      if (!activeChatId) return;
      try {
        await updateCampaignProgression.mutateAsync({ chatId: activeChatId, sessionNumber });
      } catch (error) {
        if (handleJsonRepairError(error)) return;
        throw error;
      }
    },
    [activeChatId, handleJsonRepairError, updateCampaignProgression],
  );

  const handleRollDice = useCallback(
    async (notation: string): Promise<DiceRollResult | null> => {
      try {
        const response = await rollDice.mutateAsync({ chatId: activeChatId, notation });
        return response.result;
      } catch (err) {
        toastError(err, localizeUi("ui.game.gamesurfacecomponent.failedToRollDice"));
        return null;
      }
    },
    [activeChatId, rollDice, localizeUi],
  );

  const handleDismissDice = useCallback(() => {
    dismissDiceRollResult();
  }, [dismissDiceRollResult]);

  const handleChoiceSelect = useCallback(
    (choice: string) => {
      if (!sessionInteractive) return;
      const selectedChoice = choice.trim().replace(/\s+/g, " ");
      if (!selectedChoice) return;
      if (hostedRoom) {
        void sendMessage(`[choice: ${selectedChoice}]`).then((accepted) => {
          if (accepted) setActiveChoices(null);
        });
        return;
      }
      setActiveChoices(null);
      const pendingSpatialTransition = useChatStore.getState().pendingSpatialTransitions.get(activeChatId);
      sendMessage(
        `[choice: ${selectedChoice}]`,
        undefined,
        pendingSpatialTransition?.status === "ready" ? pendingSpatialTransition.transition : undefined,
      );
    },
    [activeChatId, hostedRoom, sendMessage, sessionInteractive],
  );

  // A failed roll the player can still pay for (Luck, an aspect invoked) is one more choice under the reply that told it.
  const lateBuyChoices = useMemo(() => {
    if (gameRuleset.status !== "ok" || !gameRuleset.definition.resolution.buys || !latestAssistantMsg?.content)
      return [];
    const { definition } = gameRuleset;
    const cards = (Array.isArray(chatMeta.gameCharacterCards) ? chatMeta.gameCharacterCards : []) as Array<
      Record<string, unknown>
    >;
    const keyOf = (name: unknown) => (typeof name === "string" ? normalizeCharacterLookupName(name) : "");
    const card =
      cards.find((one) => !!inventoryPlayerName && keyOf(one.name) === keyOf(inventoryPlayerName)) ?? cards[0];
    const build = card && readRulesetSheetEnvelope(definition, card.rulesetSheet)?.build;
    if (!card || !build) return [];
    const { tracks, pools } = readRulesetLive(definition, build, gameSnapshot?.rulesetLive?.[keyOf(card.name)]);
    const names = cards.map((one) => keyOf(one.name));
    const last = new Map(
      parseGmTags(latestAssistantMsg.content).skillChecks.flatMap(({ skill, who, resolvedResult }) =>
        resolvedResult && (!who || uniqueCharacterKeyFor(names, who) === keyOf(card.name))
          ? [[skill.toLowerCase(), resolvedResult] as const]
          : [],
      ),
    );
    return [...last.values()].slice(-2).flatMap((result) =>
      rulesetLateBuys(definition, result, { tracks, pools }).map(({ buy, cost }) => {
        const counter =
          tracks.find((one) => one.id === buy.track)?.label ?? pools.find((one) => one.key === buy.pool)?.label ?? "";
        return localizeUi(buy.reroll ? "game.choices.payForNewRoll" : "game.choices.payForSuccess", {
          cost,
          counter,
          buy: buy.label,
          skill: result.skill,
        });
      }),
    );
  }, [
    chatMeta.gameCharacterCards,
    gameRuleset,
    gameSnapshot?.rulesetLive,
    inventoryPlayerName,
    latestAssistantMsg?.content,
    localizeUi,
  ]);

  // A reply that offers nothing else still offers these, until it is answered or they are put away.
  const [lateChoicesPutAway, setLateChoicesPutAway] = useState<string | null>(null);
  const lateChoices =
    lateBuyChoices.length > 0 &&
    !isStreaming &&
    lateChoicesPutAway !== latestAssistantTurnKey &&
    messages.findLast(isVisibleGameMessage)?.id === latestAssistantMsg?.id
      ? lateBuyChoices
      : null;

  const handleDismissChoices = useCallback(() => {
    setActiveChoices(null);
    setLateChoicesPutAway(latestAssistantTurnKey);
  }, [latestAssistantTurnKey]);

  const handleGenerateMap = useCallback(() => {
    if (isStreaming || !sessionInteractive) return;
    const locationType = gameSnapshot?.location?.trim() || "current location";
    const context = [
      `Location: ${gameSnapshot?.location ?? "Unknown"}`,
      (gameSnapshot?.time ?? metaTime) ? `Time: ${gameSnapshot?.time ?? metaTime}` : null,
      gameSnapshot?.weather ? `Weather: ${gameSnapshot.weather}` : null,
      latestNarrationText ? `Scene: ${latestNarrationText}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    generateMap.mutate({
      chatId: activeChatId,
      locationType,
      context: context || locationType,
    });
    setViewedMapId(null);
  }, [
    activeChatId,
    gameSnapshot?.location,
    gameSnapshot?.time,
    gameSnapshot?.weather,
    generateMap,
    isStreaming,
    latestNarrationText,
    metaTime,
    sessionInteractive,
  ]);

  const isSameMapPosition = useCallback(
    (left: { x: number; y: number } | string | null | undefined, right: { x: number; y: number } | string) => {
      if (!left) return false;
      if (typeof left === "string" || typeof right === "string") {
        return typeof left === "string" && typeof right === "string" && left === right;
      }
      return left.x === right.x && left.y === right.y;
    },
    [],
  );

  const describeMapPosition = useCallback(
    (position: { x: number; y: number } | string) => {
      if (typeof position === "string") {
        return currentMap?.nodes?.find((node) => node.id === position)?.label ?? position;
      }
      return (
        currentMap?.cells?.find((cell) => cell.x === position.x && cell.y === position.y)?.label ??
        `(${position.x}, ${position.y})`
      );
    },
    [currentMap],
  );

  const handleMapMove = useCallback(
    (position: { x: number; y: number } | string) => {
      if (!viewedMapIsActive) {
        setPendingMapMove(null);
        return;
      }
      if (!sessionInteractive) {
        setPendingMapMove(null);
        return;
      }
      const boundSpatialLocationId =
        typeof position === "string"
          ? viewedMap?.nodes?.find((node) => node.id === position)?.spatialLocationId
          : viewedMap?.cells?.find((cell) => cell.x === position.x && cell.y === position.y)?.spatialLocationId;
      // In a room even a bound destination is a proposed move in the party's round.
      if (!hostedRoom && boundSpatialLocationId && activeSpatialContextLoading) {
        toast.info(localizeUi("ui.game.gamesurfacecomponent.storyLocationsAreStillLoadingTryThatMapPosition"));
        setPendingMapMove(null);
        return;
      }
      if (!hostedRoom && boundSpatialLocationId && activeSpatialContext?.definition?.enabled) {
        const spatial = activeSpatialContext;
        const definition = spatial.definition;
        if (!definition) return;
        if (!spatial.currentLocationId) {
          toast.error(
            localizeUi("ui.game.gamesurfacecomponent.theCurrentStoryLocationIsUnavailableRepairTheHierarchy"),
          );
          setPendingMapMove(null);
          return;
        }
        if (spatial.currentLocationId === boundSpatialLocationId) {
          toast.info(localizeUi("ui.game.gamesurfacecomponent.thePartyIsAlreadyAtThatStoryLocation"));
          setPendingMapMove(null);
          return;
        }
        const destination = spatial.destinations.find((candidate) => candidate.id === boundSpatialLocationId);
        if (!destination) {
          toast.error(localizeUi("ui.game.gamesurfacecomponent.thatStoryLocationIsNotReachableFromTheParty"));
          setPendingMapMove(null);
          return;
        }
        useChatStore.getState().setPendingSpatialTransition(activeChatId, {
          transition: {
            destinationId: destination.id,
            expectedDefinitionRevision: definition.revision,
            expectedCurrentLocationId: spatial.currentLocationId,
            commandId: generateClientId(),
          },
          destinationName: destination.name,
          relation: destination.relation,
          ...(destination.label ? { label: destination.label } : {}),
          status: "ready",
        });
        setPendingMapMove(null);
        return;
      }
      if (isSameMapPosition(currentMap?.partyPosition, position)) {
        setPendingMapMove(null);
        return;
      }
      setPendingMapMove({ position, label: describeMapPosition(position) });
    },
    [
      activeChatId,
      currentMap?.partyPosition,
      hostedRoom,
      describeMapPosition,
      isSameMapPosition,
      sessionInteractive,
      activeSpatialContext,
      activeSpatialContextLoading,
      viewedMap,
      viewedMapIsActive,
      localizeUi,
    ],
  );

  const handleSendGameTurn = useCallback(
    async (
      message: string,
      attachments?: Array<{ type: string; data: string }>,
      options?: { commitPendingMove?: boolean; pendingSpatialTransition?: PendingSpatialTransition },
    ) => {
      if (!sessionInteractive) return false;
      audioManager.unlock();
      // A shared move is a proposal until all players have acted. Do not edit the transcript,
      // advance the map or add a system message as a side effect of submitting it.
      if (hostedRoom) {
        const accepted = await sendMessage(message, attachments, options?.pendingSpatialTransition);
        if (accepted) {
          setActiveChoices(null);
          if (options?.commitPendingMove) setPendingMapMove(null);
        }
        return accepted;
      }
      // The overworld's real time so far goes on the clock with the turn. Not awaited: the send must stay
      // synchronous up to the generation (a yield here breaks the native dice turn), and the few minutes it
      // carries need not land before the Game Master reads the clock.
      void overworldClockRef.current?.flush();
      // Commit a pending interrupt: persist the truncated GM message before generating
      // so the server-side prompt build doesn't see segments the player never read. We
      // await so the PATCH (and the optional risky-mode system message) land before
      // /generate reads from the DB.
      const activeInterrupt = pendingInterrupt && pendingInterrupt.chatId === activeChatId ? pendingInterrupt : null;
      const interruptedCommandKey = activeInterrupt?.messageId
        ? interactiveCommandKey(activeChatId, activeInterrupt.messageId)
        : null;
      if (interruptedCommandKey) {
        interruptedInteractiveCommandKeysRef.current.add(interruptedCommandKey);
      }
      if (activeInterrupt && activeInterrupt.messageId && activeInterrupt.truncatedContent !== null) {
        try {
          await updateMessage.mutateAsync({
            messageId: activeInterrupt.messageId,
            content: activeInterrupt.truncatedContent,
          });
        } catch {
          if (interruptedCommandKey) interruptedInteractiveCommandKeysRef.current.delete(interruptedCommandKey);
          toast.error(localizeUi("ui.game.gamesurfacecomponent.failedToCommitTheInterruptPleaseTryAgain"));
          return false;
        }
      }
      // Risky mode tells the GM about the interrupt via a one-line system message.
      // Force mode skips this on purpose — the GM only sees a shorter prior turn and
      // the player's new input, so it has no idea anything was cut.
      if (activeInterrupt && activeInterrupt.mode === "risky") {
        try {
          await createMessage.mutateAsync({
            role: "system",
            content:
              "[Interrupt] The player attempts to interrupt the Game Master mid-action. Their following turn cuts in before the GM's planned events could occur. Treat their interjection as an in-fiction interruption — the situation may resist them, and the attempt can fail depending on context. If the player includes a dice roll, let the result determine whether the interruption succeeds or how it lands.",
          });
        } catch {
          if (interruptedCommandKey) interruptedInteractiveCommandKeysRef.current.delete(interruptedCommandKey);
          toast.error(localizeUi("ui.game.gamesurfacecomponent.failedToMarkTheRiskyInterruptPleaseTryAgain"));
          return false;
        }
      }
      if (interruptedCommandKey) {
        clearPendingInteractiveCommands();
      }
      setPendingInterrupt(null);
      if (options?.commitPendingMove && pendingMapMove) {
        try {
          await moveOnMap.mutateAsync({ chatId: activeChatId, position: pendingMapMove.position, mapId: activeMapId });
        } catch {
          toast.error(localizeUi("ui.game.gamesurfacecomponent.failedToUpdateTheMapPositionPleaseTryAgain"));
          return false;
        }
      }
      setActiveChoices(null);
      const succeeded = await sendMessage(message, attachments, options?.pendingSpatialTransition);
      setUnsentTurnChatId(succeeded === false ? activeChatId : null);
      if (succeeded !== false && options?.commitPendingMove && pendingMapMove) {
        setPendingMapMove(null);
      }
      return succeeded;
    },
    [
      activeChatId,
      activeMapId,
      clearPendingInteractiveCommands,
      createMessage,
      hostedRoom,
      moveOnMap,
      pendingInterrupt,
      pendingMapMove,
      sendMessage,
      sessionInteractive,
      updateMessage,
      localizeUi,
    ],
  );

  useEffect(() => {
    if (!viewedMapId) return;
    const exists = availableMaps.some((map, index) => getMapId(map, index) === viewedMapId);
    if (!exists) setViewedMapId(null);
  }, [availableMaps, viewedMapId]);

  useEffect(() => {
    if (sessionInteractive) return;
    setPendingMapMove(null);
    setActiveChoices(null);
    setActiveQte(null);
    setQueuedQte(null);
  }, [sessionInteractive]);

  useEffect(() => {
    if (sessionStatus !== "concluded") return;
    setConfirmEndSessionOpen(false);
    setNextSessionRequest("");
  }, [sessionStatus]);

  useEffect(() => {
    if (!pendingMapMove) return;
    if (isSameMapPosition(currentMap?.partyPosition, pendingMapMove.position)) {
      setPendingMapMove(null);
    }
  }, [currentMap?.partyPosition, isSameMapPosition, pendingMapMove]);

  const handleConcludeSession = useCallback(() => {
    if (concludeSession.isPending) return;
    const trimmedRequest = nextSessionRequest.trim();
    const run = () =>
      concludeSession.mutate(
        { chatId: activeChatId, ...(trimmedRequest ? { nextSessionRequest: trimmedRequest } : {}) },
        { onError: (error) => handleJsonRepairError(error, run) },
      );
    run();
  }, [activeChatId, concludeSession, handleJsonRepairError, nextSessionRequest]);

  const handleRequestEndSession = useCallback(() => {
    if (concludeSession.isPending) return;
    setNextSessionRequest("");
    setConfirmEndSessionOpen(true);
  }, [concludeSession.isPending]);

  const handleConfirmEndSession = useCallback(() => {
    if (concludeSession.isPending) return;
    handleConcludeSession();
  }, [concludeSession.isPending, handleConcludeSession]);

  const handleCloseEndSessionDialog = useCallback(() => {
    if (concludeSession.isPending) return;
    setConfirmEndSessionOpen(false);
  }, [concludeSession.isPending]);

  const handleStartNewSessionNow = useCallback(() => {
    if (!gameId || startSessionLocked || startSessionGuardRef.current) return;
    startSessionGuardRef.current = true;
    setStartSessionRequested(true);
    startSession.mutate(
      { gameId, sourceChatId: activeChatId },
      {
        onSettled: () => {
          startSessionGuardRef.current = false;
          setStartSessionRequested(false);
        },
      },
    );
  }, [activeChatId, gameId, startSession, startSessionLocked]);

  const handleStartNewSession = useCallback(() => {
    if (!gameId || startSessionLocked || startSessionGuardRef.current) return;
    if (sessionStatus === "concluded" && hudWidgets.length > 0) {
      setPrepareSessionWidgetsOpen(true);
      return;
    }
    handleStartNewSessionNow();
  }, [gameId, handleStartNewSessionNow, hudWidgets.length, sessionStatus, startSessionLocked]);

  useEffect(() => {
    if (sessionStatus !== "concluded") {
      setPrepareSessionWidgetsOpen(false);
    }
  }, [sessionStatus]);

  useEffect(() => {
    if (sessionStatus !== "ready") {
      setPrepareInitialWidgetsOpen(false);
    }
  }, [sessionStatus]);

  const sendQteResult = useCallback(
    async (answer = activeQte?.answer) => {
      if (!sessionInteractive || roomTurnBlocked || !activeQte || !answer) return;
      // The overlay unmounts while the room acknowledges the turn. Retain the answer and original bonus.
      const pending = { ...activeQte, answer };
      setActiveQte(hostedRoom ? pending : null);
      const accepted = await sendMessage(answer.message);
      if (hostedRoom && accepted) setActiveQte((current) => (current === pending ? null : current));
    },
    [activeQte, hostedRoom, roomTurnBlocked, sendMessage, sessionInteractive],
  );

  const handleQteSelect = useCallback(
    (action: string, timeRemaining: number) => {
      const bonus = Math.min(5, Math.ceil(timeRemaining));
      void sendQteResult({
        message: `*${action}* [qte_result: status="success" modifier="+${bonus}"]`,
        label: localizeUi("multiplayer.guest.gameQteBonus", { action, bonus }),
      });
    },
    [sendQteResult, localizeUi],
  );

  // Room polling replaces the turn sender. Keep the timer running across those refreshes.
  const handleQteTimeout = useStableCallback(() => {
    void sendQteResult({
      message: '*hesitates too long* [qte_result: status="fail" modifier="-5"]',
      label: localizeUi("multiplayer.guest.gameQteTimedOut"),
    });
  });

  const handleDismissQte = useCallback(() => {
    setActiveQte(null);
    setQueuedQte(null);
  }, []);

  const handleReturnToPreCombatTurn = useCallback(async () => {
    if (!latestAssistantMsg?.id) return;
    const confirmed = await showConfirmDialog({
      message: localizeUi("ui.game.gamesurfacecomponent.exitCombatAndRemoveTheGmTurnThatStarted"),
      title: localizeUi("ui.game.gamesurfacecomponent.exitCombat"),
      confirmLabel: localizeUi("ui.game.gamesurfacecomponent.exitCombat"),
      cancelLabel: localizeUi("chat.delete.dialog.cancel"),
      tone: "destructive",
    });
    if (!confirmed) return;

    setCombatParty(null);
    setCombatEnemies(null);
    setCombatSceneMeta(null);
    setCombatPinnedStyle(null);
    setCombatMusicTier(null);
    setPendingEncounter(null);
    setQueuedEncounter(null);
    setQueuedCombatGeneration(null);
    // #5094: abandon any in-flight combat generation here — clear the lock so a fresh request isn't
    // blocked by it, and bump the request id so the old generation's stale completion can't re-queue
    // combat, apply state, or set an error against the reset combat state.
    combatGenerationInFlightRef.current = false;
    combatGenerationRequestIdRef.current += 1;
    combatStyleStartedMessageIdRef.current = null;
    setCombatGenerationPending(false);
    setCombatItemEffects([]);
    setCombatMechanics([]);
    setCombatDialogueCues([]);
    setQueuedCombatStatuses(null);
    setCombatStartMessageId(null);
    appliedCombatStatusMessageIdsRef.current.clear();
    appliedCombatElementMessageIdsRef.current.clear();
    // The fight is being undone, so nothing is written to the sheets and nothing is remembered.
    rulesetBattleSeedsRef.current = null;
    useGameModeStore.getState().setGameState("exploration");
    if (activeChatId) {
      transitionGameState.mutate({ chatId: activeChatId, newState: "exploration" });
      clearCombatSnapshot(activeChatId);
    }
    onDeleteMessage(latestAssistantMsg.id);
  }, [activeChatId, clearCombatSnapshot, latestAssistantMsg?.id, onDeleteMessage, transitionGameState, localizeUi]);

  const handleCombatantsChange = useCallback((nextParty: Combatant[], nextEnemies: Combatant[]) => {
    setCombatParty(nextParty);
    setCombatEnemies(nextEnemies);
  }, []);

  const handleTacticalBattlefieldReady = useCallback((accepted: TacticalCombatState) => {
    setCombatSceneMeta((current) => ({
      environment: current?.environment ?? "",
      environmentType: accepted.environment ?? null,
      formation: accepted.formation ?? null,
      battlefield: accepted.battlefield?.kind === "generated" ? (accepted.battlefield.brief ?? null) : null,
      battlefieldError: null,
      styleNotes: current?.styleNotes ?? null,
    }));
  }, []);

  // Combat end handler — clear combat state and notify GM
  const handleCombatEnd = useCallback(
    async (outcome: "victory" | "defeat" | "flee", summary: CombatSummary, fight?: DirectedFightOrigin) => {
      const retreat = hostedRoom && fight?.failedStart;
      if (retreat) {
        // Keep Retry available if the director actually saved this battle or the room moved on.
        try {
          if (!fight.roomTurn) throw new Error("Missing room turn");
          await api.post("/multiplayer/host/actions", {
            type: "fight-retreat",
            origin: { ...fight.roomTurn, anchor: fight.anchor },
          });
        } catch {
          toast.error(localizeUi("game.room.fightResultFailed"));
          return;
        }
        if (activeChatIdRef.current !== activeChatId) return;
      }
      // The message that started the fight names it, so a win reported twice drops its loot once.
      const fightKey = fight?.anchor ?? combatStartMessageId;
      if (activeChatId && fightKey) endedDirectedFightRef.current = `${activeChatId}:${fightKey}`;
      // A fight a registered style took over has ended, so its message may start one again.
      combatStyleStartedMessageIdRef.current = null;
      setCombatParty(null);
      setCombatEnemies(null);
      setCombatSceneMeta(null);
      setCombatPinnedStyle(null);
      setCombatMusicTier(null);
      setQueuedCombatGeneration(null);
      setCombatGenerationPending(false);
      setCombatItemEffects([]);
      setCombatMechanics([]);
      setCombatDialogueCues([]);
      setQueuedCombatStatuses(null);
      setCombatStartMessageId(null);
      appliedCombatStatusMessageIdsRef.current.clear();
      appliedCombatElementMessageIdsRef.current.clear();

      // Only the room's accepted recap clears the saved board, so a failed send or a
      // reload while waiting for Play on still has the original battle to recover.
      useGameModeStore.getState().setGameState("exploration");
      if (retreat) return; // The room already closed the turn. No battle was fought or rewards earned.
      if (activeChatId && !hostedRoom) {
        transitionGameState.mutate({ chatId: activeChatId, newState: "exploration" });
        // Clear the persisted combat snapshot so a future page refresh doesn't try to
        // re-enter the fight that just ended.
        clearCombatSnapshot(activeChatId);
      }

      // Tell the sheets what the fight cost, before the recap goes out, so the Game Master's next
      // turn and the sheet on screen agree about what is left. A battle abandoned without ending
      // (the empty-party guard, deleting the turn that started it) never reaches here and writes
      // nothing back, because that fight did not happen.
      const rulesetDefinition = gameRuleset.status === "ok" ? gameRuleset.definition : null;
      // A fight the ruleset resolved already wrote every accepted step to the sheets as it happened,
      // so there is nothing to write back here and nothing to measure against a seed: its own lines
      // below say what it ended on, in its own pool and its own condition names.
      const fought =
        rulesetDefinition && summary.ruleset ? { definition: rulesetDefinition, ruleset: summary.ruleset } : null;
      // Plain English, like every other line of the recap: it is a prompt, not UI copy.
      let sheetRecapLine: string | null = null;
      if (rulesetDefinition?.battle && !fought && !summary.cya) {
        const current = useGameStateStore.getState().current;
        // The patch replaces the WHOLE live object, so a snapshot that is missing or belongs to
        // another chat would wipe every character's state. `handleRulesetLiveChange` refuses on
        // exactly the same test; here the fight is already over, so it is said to the console.
        if (current?.chatId !== activeChatId) {
          console.warn("[game-ruleset] Game state was not ready, so the battle was not written to the sheets");
        } else {
          const written = applyRulesetBattleResult(
            rulesetDefinition,
            chatMeta.gameCharacterCards,
            current.rulesetLive,
            rulesetBattleSeedsRef.current,
            summary.party,
            personaInfo?.name,
          );
          for (const refusal of written.refused) {
            console.warn("[game-ruleset] A sheet refused part of the battle result", refusal);
          }
          // The battle already showed the change, so a sheet that did not take it has to be said
          // out loud, the way a refused sheet command from the Game Master is.
          if (written.refused.length > 0) {
            const names = [...new Set(written.refused.map((refusal) => refusal.name))];
            toast.warning(localizeUi("game.ruleset.battle.writeBackRefused", { names: names.join(", ") }));
          }
          if (written.live) patchGameStateField("rulesetLive", written.live);
          if (written.updated.length > 0) {
            sheetRecapLine = `Sheets: the ${rulesetDefinition.name} sheets for ${written.updated.join(", ")} were updated with what this battle cost. Do not change those numbers again.`;
          }
        }
      }
      rulesetBattleSeedsRef.current = null;

      // A won fight drops its loot into the bags before the recap goes out, so the Game Master is told
      // what is already there. A directed fight dropped its own on the step that won it, and its
      // summary says so even when that was nothing; one played on the screen alone asks for it now,
      // known by the message that started it. Without that message it cannot be dropped only once, so
      // it is not asked for, and the Game Master decides the reward.
      const endedIn = activeChatId;
      const fallen = summary.enemies.filter((enemy) => enemy.defeated).length;
      const looted: Promise<CombatSummary["loot"]> =
        outcome !== "victory" || summary.cya || summary.loot !== undefined || fallen === 0 || !endedIn || !fightKey
          ? Promise.resolve(summary.loot)
          : sendInventory((chatId) =>
              api.post<{ loot: NonNullable<CombatSummary["loot"]>; inventory: GameInventoryStack[] }>(
                "/game/inventory/loot",
                { chatId, fight: fightKey, defeated: Math.min(20, fallen) },
              ),
            )
              .then((answer) => answer?.loot)
              .catch(() => undefined);
      const tellCombatEnd = (loot: CombatSummary["loot"]) => {
        // Build a compact, model-friendly recap so the GM can narrate the aftermath.
        const defeatedEnemies = summary.enemies.filter((e) => e.defeated).map((e) => e.name);
        const survivingEnemies = summary.enemies.filter((e) => !e.defeated && !e.left);
        // Out of it alive, their heart gone: the story goes on with them.
        const fledEnemies = summary.enemies.filter((e) => e.left === "fled");
        const yieldedEnemies = summary.enemies.filter((e) => e.left === "surrendered");
        const tamedEnemies = summary.enemies.filter((e) => e.left === "tamed");
        const partyStatus = summary.party.map((p) => {
          const hpPct = p.maxHp > 0 ? Math.round((p.hp / p.maxHp) * 100) : 0;
          const effects = p.statusEffects.length > 0 ? ` [${p.statusEffects.join(", ")}]` : "";
          const ko = p.ko ? " KO" : "";
          const resources = [
            p.mp !== undefined ? `${p.mp}/${p.maxMp ?? p.mp} MP` : "",
            p.spellSlots ? `remaining spell slots ${JSON.stringify(p.spellSlots)}` : "",
          ]
            .filter(Boolean)
            .join(", ");
          return `${p.name}: ${p.hp}/${p.maxHp} HP (${hpPct}%)${resources ? `; ${resources}` : ""}${effects}${ko}`;
        });
        const count = (name: string, quantity?: number) => (quantity && quantity > 1 ? `${name} ×${quantity}` : name);
        const lootText = (loot ?? [])
          .filter((drop) => (drop.quantity ?? 1) > 0)
          .map((drop) => count(drop.name, drop.quantity))
          .join(", ");
        const leftText = (loot ?? [])
          .filter((drop) => (drop.left ?? 0) > 0)
          .map((drop) => count(drop.name, drop.left))
          .join(", ");
        // Only a player still looking at this chat is shown what dropped.
        if (lootText && useChatStore.getState().activeChatId === endedIn) {
          showInventoryNotification(localizeUi("ui.game.gamesurfacecomponent.lootDropped", { items: lootText }), true);
        }

        // Flee on round 1 means no round actually resolved — phrase it accordingly. A ruleset fight
        // left during its first round after somebody else had a turn was fought, and its costs stand.
        const rounds = fought ? fought.ruleset.rounds : summary.rounds;
        const begun = fought ? (fought.ruleset.turns ?? 0) > 1 : false;
        const roundsPhrase =
          outcome === "flee" && rounds <= 1
            ? begun
              ? "during round 1"
              : "before combat began"
            : `after ${rounds} round${rounds === 1 ? "" : "s"}`;

        const recapLines: string[] = [];
        const { cya } = summary;
        // Given up on its own terms, or settled in words: no defeat to be captured or killed by.
        const onTerms = cya?.kind === "conceded";
        // Its screen never opened: no outcome at all, and the story plays the fight out.
        const unplayed = !!cya && summary.rounds === 0;
        recapLines.push(
          unplayed
            ? "OUTCOME: NOT PLAYED"
            : `OUTCOME: ${onTerms ? "CONCEDED" : outcome.toUpperCase()} (${roundsPhrase})`,
        );
        // What a Choose Your Action fight dropped is in the bags too: named so, and no second reward asked for.
        const cyaLoot = !!cya?.lines.some((line) => line.startsWith("Loot: "));
        if (cya) recapLines.push(...cya.lines.map((line) => line.replace(/^Loot: /u, GAME_LOOT_GIVEN_LINE)));
        // Given up to honourable opponents: beaten, but taken alive.
        if (summary.yielded)
          recapLines.push(
            "The party surrendered to its honourable opponents, who accepted and take them alive as prisoners.",
          );
        // Called off after rounds in which nothing changed: nobody got away, nobody won.
        if (summary.stalled)
          recapLines.push(
            "Neither side could hurt or reach the other any more, and the fight broke off with both still standing.",
          );
        if (defeatedEnemies.length > 0 && !cya) recapLines.push(`Defeated: ${defeatedEnemies.join(", ")}`);
        if (survivingEnemies.length > 0 && !fought && !cya) {
          recapLines.push(`Survived: ${survivingEnemies.map((e) => `${e.name} (${e.hp}/${e.maxHp} HP)`).join(", ")}`);
        }
        if (fledEnemies.length > 0 && !fought && !cya) {
          recapLines.push(`Fled the fight: ${fledEnemies.map((e) => `${e.name} (${e.hp}/${e.maxHp} HP)`).join(", ")}`);
        }
        if (yieldedEnemies.length > 0 && !fought && !cya) {
          recapLines.push(`Surrendered to the party, alive: ${yieldedEnemies.map((e) => e.name).join(", ")}`);
        }
        if (tamedEnemies.length > 0 && !cya)
          recapLines.push(
            `Tamed by the party, now a companion that follows them: ${tamedEnemies.map((e) => e.name).join(", ")}`,
          );
        // The ruleset's own numbers in place of the percentage lines: the fight was not fought on a
        // share of a maximum, so the Game Master is never shown one.
        if (fought) recapLines.push(...rulesetCombatRecapLines(fought.definition, fought.ruleset));
        else if (!cya) recapLines.push(`Party: ${partyStatus.join("; ")}`);
        if (sheetRecapLine) recapLines.push(sheetRecapLine);
        if (summary.battlefieldSummary?.trim()) recapLines.push(`Battlefield: ${summary.battlefieldSummary.trim()}`);
        // What dropped is already in the bags, so the Game Master narrates it and never adds it again.
        if (lootText) recapLines.push(`${GAME_LOOT_GIVEN_LINE}${lootText}`);
        if (leftText) recapLines.push(`Left behind (nobody could carry it): ${leftText}`);
        // The Game Master's alone: the Combat Result card leaves it out.
        if (!lootText && !leftText && !cyaLoot && !unplayed) recapLines.push(GAME_REWARD_PROMPT_LINE);

        const recap = recapLines.join("\n");
        let prefix: string;
        if (unplayed) prefix = "*The fight goes on in the story.*";
        else if (cya?.kind === "talked") prefix = "*The fight ends in words.*";
        else if (onTerms) prefix = "*The party gives way, on its own terms.*";
        else if (outcome === "victory") prefix = "*The battle is won.*";
        else if (outcome === "defeat")
          prefix = summary.yielded ? "*The party lays down its arms...*" : "*The party has been defeated...*";
        else
          prefix =
            summary.stalled || cya?.kind === "ended" ? "*The fight breaks off...*" : "*The party flees from battle!*";

        // Wrap the recap in a clearly-labelled block so the GM treats it as canonical combat
        // context (the core prompt rule teaches how to narrate it). The block is stripped from
        // the user-visible bubble by stripGmTagsKeepReadables, leaving only the cosmetic italic
        // prefix. Solo play and the room each handle the state transition.
        const result = `${prefix}\n\n[combat_result]\n${recap}\n[/combat_result]`;
        const tell = async () => {
          let undone = false;
          const loadedSince = () => void (undone = true);
          window.addEventListener(GAME_CHECKPOINT_LOADED_EVENT, loadedSince);
          // The same fight may have been ended in another tab: its result is told once.
          const told = !!cya && !!fightKey && !!activeChatId && (await cyaResultTold(activeChatId, fightKey));
          window.removeEventListener(GAME_CHECKPOINT_LOADED_EVENT, loadedSince);
          // A checkpoint loaded meanwhile took the fight back.
          if (undone) return;
          if (told) await queryClient.invalidateQueries({ queryKey: chatKeys.messages(activeChatId) });
          else sendCombatResult(result, fight);
        };
        // The whole party fallen: both ways on offer, a checkpoint or the story, and the story told
        // only once the player has picked it. Closing the notice is playing on; a checkpoint loaded
        // puts it away with nothing sent.
        if (outcome === "defeat" && !summary.yielded && !onTerms) {
          let settled = false;
          const playOn = () => {
            if (settled) return;
            settled = true;
            window.removeEventListener(GAME_CHECKPOINT_LOADED_EVENT, loaded);
            void tell();
          };
          const loaded = () => {
            settled = true;
            window.removeEventListener(GAME_CHECKPOINT_LOADED_EVENT, loaded);
            toast.dismiss(notice);
          };
          window.addEventListener(GAME_CHECKPOINT_LOADED_EVENT, loaded);
          const notice = toast.info(localizeUi("game.combat.partyFallen"), {
            action: {
              label: localizeUi("game.combat.partyFallenCheckpoint"),
              onClick: (event) => {
                // Kept up while the list is open, so playing on is still there if none is loaded.
                event.preventDefault();
                useUIStore
                  .getState()
                  .openModal("game-checkpoints", { chatId: activeChatId, highlight: "combat_start" });
              },
            },
            cancel: { label: localizeUi("game.combat.partyFallenPlayOn"), onClick: playOn },
            // The message on its own line, the two choices under it: beside them it wrapped in a column
            // about 85 px wide (game panel 6, polish).
            className: "mari-toast-stacked",
            onDismiss: playOn,
            duration: Number.POSITIVE_INFINITY,
          });
        } else void tell();

        // Journal: record combat outcome. The server's addCombatEntry only persists
        // (description, outcome) into JournalEntry.content, so fold the structured recap
        // into the description itself to preserve rounds / party status for players.
        const journalDescLines: string[] = [];
        if (outcome === "victory") journalDescLines.push(`Victory (${roundsPhrase})`);
        else if (outcome === "defeat") journalDescLines.push(`The party was defeated (${roundsPhrase})`);
        else journalDescLines.push(`The party fled from battle (${roundsPhrase})`);
        if (defeatedEnemies.length > 0) journalDescLines.push(`Defeated: ${defeatedEnemies.join(", ")}`);
        journalDescLines.push(`Party status: ${partyStatus.join("; ")}`);
        if (lootText) journalDescLines.push(`Loot: ${lootText}`);

        // A fight that could not be set up has no outcome to write down.
        if (unplayed) return;
        api
          .post("/game/journal/entry", {
            chatId: activeChatId,
            type: "combat",
            data: {
              description: journalDescLines.join(" — "),
              outcome: outcome === "flee" ? "fled" : outcome,
            },
          })
          .catch(() => {
            // The journal copy is a convenience; the combat still shows in the story.
          });
      };
      // The recap belongs to the chat the fight ended in, whichever one is open by then (`sendCombatResult`
      // keeps that chat): without it the Game Master never learns the outcome, and reopening the chat
      // would start the same fight again.
      void looted.then(tellCombatEnd);
    },
    [
      sendCombatResult,
      hostedRoom,
      activeChatId,
      combatStartMessageId,
      sendInventory,
      showInventoryNotification,
      chatMeta.gameCharacterCards,
      clearCombatSnapshot,
      gameRuleset,
      localizeUi,
      patchGameStateField,
      personaInfo?.name,
      queryClient,
      transitionGameState,
    ],
  );
  useEffect(() => {
    handleCombatEndRef.current = handleCombatEnd;
  });

  const handleToggleMute = useCallback(() => {
    const nextAudioMuted = !audioMuted;
    useGameAssetStore.getState().setAudioMuted(nextAudioMuted);
    applyGameAudioSettings({ audioMuted: nextAudioMuted }, { unlock: true });
  }, [applyGameAudioSettings, audioMuted]);

  const handleAudioInteract = useCallback(() => {
    audioManager.unlock();
    audioManager.retryPending();
  }, []);

  // Handle master volume change from slider (0–100)
  const handleMasterVolumeChange = useCallback(
    (value: number) => {
      const nextValue = normalizeVolume(value, masterVolume);
      setMasterVolume(nextValue);
      let nextAudioMuted = audioMuted;
      if (nextValue === 0 && !audioMuted) {
        nextAudioMuted = true;
        useGameAssetStore.getState().setAudioMuted(true);
      } else if (nextValue > 0 && audioMuted) {
        nextAudioMuted = false;
        useGameAssetStore.getState().setAudioMuted(false);
      }
      applyGameAudioSettings({ masterVolume: nextValue, audioMuted: nextAudioMuted }, { unlock: true });
    },
    [applyGameAudioSettings, audioMuted, masterVolume],
  );

  const handleChannelVolumeChange = useCallback(
    (
      channel: "musicVolume" | "sfxVolume" | "ttsVolume" | "ambientVolume",
      setter: (value: number) => void,
      value: number,
    ) => {
      const nextValue = normalizeVolume(value, 0);
      setter(nextValue);
      applyGameAudioSettings({ [channel]: nextValue } as Partial<GameAudioSettings>, { unlock: true });
    },
    [applyGameAudioSettings],
  );

  // Apply saved volume on mount so audioManager matches the persisted level
  useEffect(() => {
    audioManager.setVolumes(
      getEffectiveVolume(masterVolume, musicVolume),
      getEffectiveVolume(masterVolume, sfxVolume),
      getEffectiveVolume(masterVolume, ambientVolume),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBranchMessage = useCallback(
    (messageId: string) => {
      if (!activeChatId || branchChat.isPending) return;
      const branchToastId = toast.loading(t("ui.chat.chatarea.creatingBranch"));
      branchChat.mutate(
        { chatId: activeChatId, upToMessageId: messageId },
        {
          onSuccess: (newChat) => {
            if (newChat) useChatStore.getState().setActiveChatId(newChat.id);
            toast.success(localizeUi("ui.game.gamesurfacecomponent.branchCreated"));
          },
          onError: (error) => {
            toast.error(
              error instanceof Error
                ? localizeUi("ui.game.gamesurfacecomponent.branchFailedValue1", { value1: error.message })
                : localizeUi("ui.game.gamesurfacecomponent.branchFailed"),
            );
          },
          onSettled: () => {
            toast.dismiss(branchToastId);
          },
        },
      );
    },
    [activeChatId, branchChat, localizeUi, t],
  );

  const handleRetryScene = useCallback(() => {
    if (!sceneAnalysisEnabled || !latestAssistantMsg?.content) return;
    const onSuccess = applySceneResultRef.current;
    if (!onSuccess) return;

    // Reset segment state so fresh effects can apply
    setPendingSegmentEffects([]);
    setPendingInventorySegmentUpdates([]);
    appliedSegmentsRef.current = new Set();
    appliedInventorySegmentsRef.current = new Set();

    const tags = parseGmTags(latestAssistantMsg.content);
    const assets = scopedAssetMap;
    const assetKeys = Object.keys(assets ?? {});
    const bgTags = sampleTags(getSceneBackgroundTags(assetKeys), 50);
    const sfxTags = sampleTags(
      assetKeys.filter((k) => k.startsWith("sfx:")),
      50,
    );
    const setupConfig = chatMeta.gameSetupConfig as Record<string, unknown> | null;
    const sceneConnId =
      (chatMeta.gameSceneConnectionId as string) || (setupConfig?.sceneConnectionId as string) || null;

    const context = {
      currentState: gameState,
      turnNumber: Math.max(1, assistantTurnCount),
      availableBackgrounds: bgTags,
      availableSfx: generateGameSoundEffects ? [] : sfxTags,
      generateSoundEffects: generateGameSoundEffects,
      generateMusic: generateGameMusic,
      activeWidgets: hudWidgets,
      trackedNpcs: npcs,
      characterNames: sceneWrapCharacterNames,
      currentBackground: currentBackground,
      currentMusic: useGameAssetStore.getState().currentMusic,
      recentMusic: recentMusicHistoryRef.current,
      currentAmbient: useGameAssetStore.getState().currentAmbient,
      currentLocation: gameSnapshot?.location ?? null,
      enemyTier: combatMusicTier,
      currentWeather: gameSnapshot?.weather ?? null,
      currentTimeOfDay: gameSnapshot?.time ?? metaTime ?? null,
      genre: (setupConfig?.genre as string | undefined) ?? null,
      setting: (setupConfig?.setting as string | undefined) ?? null,
      artFamily: artFamilyRef.current ?? null,
      worldOverview: (chatMeta.gameWorldOverview as string | undefined) ?? null,
      canGenerateBackgrounds: gameBackgroundAutoGenerationEnabled,
      canGenerateIllustrations: gameImageAutoGenerationEnabled,
      artStylePrompt: resolveGameSetupArtStylePrompt(setupConfig) || null,
      imagePromptInstructions:
        typeof chatMeta.gameImagePromptInstructions === "string" ? chatMeta.gameImagePromptInstructions : null,
    };

    if (sceneConnId) {
      sceneAnalysis.mutate(
        { chatId: activeChatId, connectionId: sceneConnId, narration: tags.cleanContent, context },
        {
          onSuccess: (result) => {
            onSuccess(result);
            toast.success(localizeUi("ui.game.gamesurfacecomponent.sceneAnalysisRetried"), { duration: 1800 });
          },
          onError: (err) => console.error("[retry-scene] Failed:", err),
        },
      );
    } else {
      sceneAnalysis.mutate(
        { ownerChatId: activeChatId, narration: tags.cleanContent, context },
        {
          onSuccess: (result) => {
            onSuccess(result);
            toast.success(localizeUi("ui.game.gamesurfacecomponent.sceneAnalysisRetried"), { duration: 1800 });
          },
          onError: (err) => console.error("[retry-scene] Failed:", err),
        },
      );
    }
  }, [
    assistantTurnCount,
    combatMusicTier,
    latestAssistantMsg,
    scopedAssetMap,
    gameState,
    hudWidgets,
    npcs,
    currentBackground,
    gameBackgroundAutoGenerationEnabled,
    gameImageAutoGenerationEnabled,
    generateGameSoundEffects,
    generateGameMusic,
    gameSnapshot,
    chatMeta,
    activeChatId,
    sceneAnalysis,
    sceneWrapCharacterNames,
    sceneAnalysisEnabled,
    metaTime,
    localizeUi,
  ]);

  // Remap legacy hud_bottom widgets to left/right (hud_bottom was removed)
  const normalizedWidgets = useMemo(() => {
    let leftCount = 0;
    return hudWidgets.map((w) => {
      if ((w.position as string) === "hud_bottom") {
        const side = leftCount % 2 === 0 ? "hud_left" : "hud_right";
        leftCount++;
        return { ...w, position: side } as typeof w;
      }
      return w;
    });
  }, [hudWidgets]);

  useEffect(() => {
    if (combatUiActive || normalizedWidgets.length === 0) {
      // Reset to the same width heuristic the state initializes with, NOT a
      // flat false: widgets arrive after the queries resolve, and a false
      // reset here mounts the (CSS-hidden) desktop widget rail on mobile for
      // the frames until updateWidgetLayout measures — long enough on a slow
      // device for both the mobile and desktop copies of a widget to coexist
      // in the DOM (#5618).
      const compactByWidth = typeof window !== "undefined" && window.innerWidth < 768;
      compactHudWidgetsRef.current = compactByWidth;
      compactHudReleaseWidthRef.current = null;
      setCompactHudWidgets(compactByWidth);
      return;
    }

    const setCompactLayout = (nextCompact: boolean) => {
      if (compactHudWidgetsRef.current === nextCompact) return;
      compactHudWidgetsRef.current = nextCompact;
      setCompactHudWidgets(nextCompact);
    };

    const updateWidgetLayout = () => {
      const surface = hudSurfaceRef.current;
      if (!surface) return;

      const surfaceRect = surface.getBoundingClientRect();
      const dialogue = surface.querySelector<HTMLElement>('[data-tour="game-dialogue"]');
      const dialogueRect = dialogue?.getBoundingClientRect();
      const leftRail = surface.querySelector<HTMLElement>('[data-game-widget-rail="left"]');
      const rightRail = surface.querySelector<HTMLElement>('[data-game-widget-rail="right"]');
      const buffer = 8;
      const currentCompact = compactHudWidgetsRef.current;

      const measuredOverlap =
        !!dialogueRect &&
        ((leftRail && leftRail.getBoundingClientRect().right > dialogueRect.left - buffer) ||
          (rightRail && rightRail.getBoundingClientRect().left < dialogueRect.right + buffer));

      const estimatedDialogueWidth = dialogueRect?.width ?? Math.min(surfaceRect.width - 48, 896);
      const widgetRailWidth = 176;
      const sideInsets = 24;
      const estimatedOverlap = surfaceRect.width < estimatedDialogueWidth + widgetRailWidth * 2 + sideInsets + buffer;
      const measuredOverlapWidth = measuredOverlap ? Math.ceil(surfaceRect.width + 80) : null;
      if (measuredOverlapWidth) {
        compactHudReleaseWidthRef.current = Math.max(compactHudReleaseWidthRef.current ?? 0, measuredOverlapWidth);
      }

      const heldByPreviousOverlap =
        currentCompact &&
        compactHudReleaseWidthRef.current != null &&
        surfaceRect.width < compactHudReleaseWidthRef.current;
      if (!measuredOverlap && !heldByPreviousOverlap && !estimatedOverlap) {
        compactHudReleaseWidthRef.current = null;
      }

      const nextCompact = surfaceRect.width < 768 || estimatedOverlap || measuredOverlap || heldByPreviousOverlap;

      setCompactLayout(nextCompact);
    };

    let frame: number | null = null;
    const scheduleWidgetLayoutUpdate = () => {
      if (frame != null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        updateWidgetLayout();
      });
    };

    scheduleWidgetLayoutUpdate();
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleWidgetLayoutUpdate) : null;
    const surface = hudSurfaceRef.current;
    if (resizeObserver && surface instanceof Element) {
      resizeObserver.observe(surface);
      const dialogue = surface.querySelector<HTMLElement>('[data-tour="game-dialogue"]');
      if (dialogue instanceof Element) resizeObserver.observe(dialogue);
    }
    window.addEventListener("resize", scheduleWidgetLayoutUpdate);

    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", scheduleWidgetLayoutUpdate);
    };
    // hudSurfaceEl is a dependency so the measurement and the ResizeObserver are
    // re-established when the surface mounts. Without it, widgets that hydrate
    // while the messages-loading branch is showing leave the layout unmeasured
    // with no observer attached, so every compact decision that depends on the
    // overlap estimate rather than the width shortcut above stays wrong until a
    // window resize happens to run the measurement again (#5654).
  }, [combatUiActive, hudSurfaceEl, normalizedWidgets.length]);

  // The minimap (and party sheet) float over the top left. Where it reaches over the narration column (tablets
  // sideways, a computer with side panes open), the narration and its choices start below it instead of under it
  // (QC panel 6, p11-08): GameNarration pads its top by --game-top-float-reserve.
  useEffect(() => {
    const surface = hudSurfaceEl;
    if (!surface) return;
    const float = surface.querySelector<HTMLElement>('[data-game-float="map-and-party"]');
    // Set on the layer around the surface, so "No scene picture yet" beside it can keep below the minimap too.
    const layer = surface.parentElement;
    if (!float || !layer) return;
    let frame: number | null = null;
    const update = () => {
      frame = null;
      const box = float.getBoundingClientRect();
      const dialogueElement = surface.querySelector<HTMLElement>('[data-tour="game-dialogue"]');
      // The game pane floating over the scene narrows the narration without resizing the surface.
      if (dialogueElement) observer?.observe(dialogueElement);
      const dialogue = dialogueElement?.getBoundingClientRect();
      const top = layer.getBoundingClientRect().top;
      const overlaps = !!dialogue && box.height > 0 && box.right > dialogue.left && box.left < dialogue.right;
      layer.style.setProperty("--game-top-float-reserve", overlaps ? `${Math.ceil(box.bottom - top + 8)}px` : "0px");
    };
    const schedule = () => {
      if (frame == null) frame = requestAnimationFrame(update);
    };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    observer?.observe(surface);
    observer?.observe(float);
    schedule();
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [hudSurfaceEl, activeChoices, narrationDone]);

  const effectiveBackgroundTag = replayActive ? replayBackgroundTag : currentBackground;

  // Resolve background image URL — supports exact tag match, partial/fuzzy match, and "black" override
  const resolvedBackground = useMemo(() => {
    if (chatBackground && (!replayActive || !effectiveBackgroundTag)) {
      return chatBackground;
    }

    if (!sceneAnalysisEnabled && !replayActive) {
      return undefined;
    }

    if (effectiveBackgroundTag && scopedAssetMap) {
      // Special value: "black" means no background (e.g. character waking up)
      if (effectiveBackgroundTag === "black" || effectiveBackgroundTag === "none") {
        return "black";
      }
      // 1. Exact tag match
      let entry = scopedAssetMap[effectiveBackgroundTag];
      // 2. Fuzzy match: try to find a tag that ends with or contains the given value
      if (!entry) {
        const lowerTag = effectiveBackgroundTag.toLowerCase();
        const keys = Object.keys(scopedAssetMap);
        // Try suffix match first (e.g. "forest-night" matches "backgrounds:fantasy:forest-night")
        const suffixMatch = keys.find((k) => k.toLowerCase().endsWith(`:${lowerTag}`) || k.toLowerCase() === lowerTag);
        if (suffixMatch) entry = scopedAssetMap[suffixMatch];
        // Try contains match (e.g. "forest" matches "backgrounds:fantasy:forest-night")
        if (!entry) {
          const containsMatch = keys.find((k) => k.startsWith("backgrounds:") && k.toLowerCase().includes(lowerTag));
          if (containsMatch) entry = scopedAssetMap[containsMatch];
        }
      }
      if (entry) {
        return backgroundAssetUrl(entry);
      }
      const fallbackTag = pickFallbackBackgroundTag(effectiveBackgroundTag, scopedAssetMap);
      const fallbackEntry = fallbackTag ? scopedAssetMap[fallbackTag] : undefined;
      if (fallbackEntry) {
        console.warn(
          "[bg-resolve] No asset match for background tag; using fallback:",
          effectiveBackgroundTag,
          fallbackTag,
        );
        return backgroundAssetUrl(fallbackEntry);
      }
      console.warn("[bg-resolve] No asset match for background tag:", effectiveBackgroundTag);
    }
    return undefined;
  }, [chatBackground, effectiveBackgroundTag, replayActive, sceneAnalysisEnabled, scopedAssetMap]);

  const lastResolvedBackgroundRef = useRef<{ scopeKey: string; url?: string }>({ scopeKey: sceneRuntimeScopeKey });
  useEffect(() => {
    if (lastResolvedBackgroundRef.current.scopeKey !== sceneRuntimeScopeKey) {
      lastResolvedBackgroundRef.current = { scopeKey: sceneRuntimeScopeKey };
    }
  }, [sceneRuntimeScopeKey]);
  useEffect(() => {
    if (resolvedBackground !== undefined) {
      lastResolvedBackgroundRef.current = { scopeKey: sceneRuntimeScopeKey, url: resolvedBackground };
    } else if (!scenePreparing && lastResolvedBackgroundRef.current.scopeKey === sceneRuntimeScopeKey) {
      lastResolvedBackgroundRef.current = { scopeKey: sceneRuntimeScopeKey };
    }
  }, [sceneRuntimeScopeKey, resolvedBackground, scenePreparing]);

  const displayedBackground =
    // A pushed background wins over the Classic resolution, but only while the surface is mounted, so
    // the last one pushed can't stay stuck on screen afterwards.
    (experienceSurfaceActive ? experienceBackgroundUrl : null) ??
    resolvedBackground ??
    (scenePreparing && lastResolvedBackgroundRef.current.scopeKey === sceneRuntimeScopeKey
      ? lastResolvedBackgroundRef.current.url
      : undefined);

  // A weather or time of day version of a library background already shows the weather or the sky,
  // so the drawn weather steps back (indoors: falls only on the window stencil), as in Roleplay.
  const gameShownLibraryFile =
    typeof displayedBackground === "string" && displayedBackground.startsWith("/api/backgrounds/file/")
      ? backgroundFileName(displayedBackground)
      : null;
  const gamePaintedWeather = backgroundShowsWeather(gameShownLibraryFile, gameSnapshot?.weather);
  const gamePaintedTime = backgroundShowsTimeOfDay(gameShownLibraryFile, gameSnapshot?.time ?? metaTime);
  const gameWindowMask = useMemo(
    () =>
      gamePaintedWeather && gameShownLibraryFile
        ? { url: `/api/backgrounds/weather-mask/${encodeURIComponent(gameShownLibraryFile)}` }
        : null,
    [gamePaintedWeather, gameShownLibraryFile],
  );

  // Carries the RESOLVED background so an experience can post-process the scene it draws over. It cannot
  // derive this itself — the host's scene analysis may have chosen the background rather than the seam.
  const experienceUnderlayProps = useMemo(
    () => ({ layer: EXPERIENCE_UNDERLAY_LAYER, backgroundUrl: displayedBackground ?? null }),
    [displayedBackground],
  );

  // ONLY gate on the first turn — once a playable GM turn has been received,
  // the game is in-progress and the "adventure begins" screen should never reappear.
  const hasEverHadPlayableContent = useMemo(
    () => messages.some((m) => m.role === "assistant" && m.content),
    [messages],
  );

  useEffect(() => {
    if (!startGameRequested) return;
    if (sessionStatus !== "active" || !hasEverHadPlayableContent) return;
    startGameGuardRef.current = false;
    setStartGameRequested(false);
  }, [hasEverHadPlayableContent, sessionStatus, startGameRequested]);

  // One Start for a new game (owner call 14): the setup page's Start already chose the Game Master's model, so once
  // the world is built the game starts by itself instead of showing a second Start Game with the model asked again.
  useEffect(() => {
    if (startAfterSetupChatIdRef.current !== activeChatId) return;
    if (sessionStatus !== "ready" || introPresented || isSetupActive) return;
    if (experienceStartupBlocked || !chat.connectionId) return;
    startAfterSetupChatIdRef.current = null;
    handleStartGameNow();
  }, [
    activeChatId,
    chat.connectionId,
    experienceStartupBlocked,
    handleStartGameNow,
    introPresented,
    isSetupActive,
    sessionStatus,
  ]);

  const widgetSessionPrepModal = (
    <GameWidgetSessionPrepModal
      open={prepareSessionWidgetsOpen}
      widgets={normalizedWidgets}
      chatId={activeChatId}
      mode="next"
      onClose={() => setPrepareSessionWidgetsOpen(false)}
      onStartSession={handleStartNewSessionNow}
      isStartingSession={startSessionLocked}
    />
  );

  const needsCreation = !chatMeta.gameId;
  const hasExistingGameWorld = !needsCreation && hasGeneratedGameSetupWorld(chatMeta);
  const initialSetupPartyCharacterIds = useMemo(
    () => getChatCharacterIds(chat.characterIds).filter((id) => id !== PROFESSOR_MARI_ID),
    [chat.characterIds],
  );
  const setupWizardDismissed = dismissedSetupWizardChatId === activeChatId;
  // Once its setup has finished, a game forgets that its wizard was ever closed.
  useEffect(() => {
    if (!needsCreation && sessionStatus !== "setup") writeSetupDismissed(activeChatId, false);
  }, [activeChatId, needsCreation, sessionStatus]);
  // The chat read can lag behind Start Game: once a game was made here (a failed setup still made
  // it), the chat holds a campaign the server keeps, so closing setup keeps it too.
  const setupMadeGame = createGame.data?.sessionChat.id === activeChatId;
  // Leaving an unfinished game is handled once, by the setup-draft janitor (use-setup-drafts): it only
  // removes chats a New chat launcher made and the player never got into. A game that existed before
  // (seeded, imported, or set up elsewhere) is never dropped just because its world isn't built yet
  // (user panel 2, N1: leaving "Reach Campaign" deleted it right after "The campaign was kept").
  // Why the last Start Game did not finish, kept on screen over the wizard until the next try:
  // the game is already made by then, and a toast that fades leaves a player looking at a wizard
  // that seems to have done nothing.
  const [setupFailure, setSetupFailure] = useState<{
    chatId: string;
    message: string;
    /** Refused because a setup for this game is still running (409), so trying again or another
     *  connection is no help: only its own reason is shown. */
    running?: boolean;
  } | null>(null);
  // Refused because another tab is creating this game's world: this tab reads the game again until
  // that setup is done, then leaves the wizard for the game it made.
  const waitingOnOtherSetup = setupFailure?.running === true && setupFailure.chatId === activeChatId;
  useEffect(() => {
    if (!waitingOnOtherSetup) return;
    if (sessionStatus !== "setup") {
      useGameModeStore.getState().setSetupActive(false);
      setSetupFailure(null);
      return;
    }
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeChatId, queryClient, sessionStatus, waitingOnOtherSetup]);
  // A tab that only sits on the wizard reads the game again now and then, and whenever it is looked
  // at again, so a setup another tab finished takes it to that game too.
  const unmade = needsCreation || sessionStatus === "setup";
  const onSetupWizard = isSetupActive || (!setupWizardDismissed && unmade);
  const setupBusy = createGame.isPending || gameSetup.isPending;
  const sawUnmade = useRef(false);
  useEffect(() => {
    if (!onSetupWizard || setupBusy) {
      sawUnmade.current = false;
      return;
    }
    if (unmade) sawUnmade.current = true;
    else if (sawUnmade.current) {
      // Made elsewhere while this tab looked on: its wizard closes for the game.
      sawUnmade.current = false;
      useGameModeStore.getState().setSetupActive(false);
      return;
    }
    if (waitingOnOtherSetup) return;
    const reread = () => {
      if (document.visibilityState === "visible")
        void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
    };
    const timer = window.setInterval(reread, 5000);
    window.addEventListener("focus", reread);
    document.addEventListener("visibilitychange", reread);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", reread);
      document.removeEventListener("visibilitychange", reread);
    };
  }, [activeChatId, onSetupWizard, queryClient, setupBusy, unmade, waitingOnOtherSetup]);
  const shouldShowSetupWizard =
    isSetupActive || (!setupWizardDismissed && (needsCreation || sessionStatus === "setup"));

  // While messages are still loading for an existing active game, show a loading
  // indicator instead of flashing the setup/start screens.
  if (experienceStarting && gameExperienceId) {
    return <CapabilityElement packageId={gameExperienceId} view="browser" className="h-full w-full" />;
  }

  if (isMessagesLoading && !needsCreation && sessionStatus !== "setup" && !isSetupActive) {
    return (
      <>
        <div
          data-component="GameSurface.MessagesLoading"
          className="flex h-full items-center justify-center bg-[var(--background)] dark:bg-black/80"
        >
          <Spinner size="lg" className="text-[var(--foreground)]/70 dark:text-white/70" />
        </div>
        {imagePromptReviewModal}
      </>
    );
  }

  // Setup wizard — show when explicitly active, when game needs creation, or when status is still "setup" (e.g. previous setup failed)
  if (shouldShowSetupWizard) {
    // Shared with an experience's own setup, so closing either one behaves identically.
    /** Closes setup from either wizard: no-op while a launch is pending, and drops an empty chat. */
    const dismissSetupWizard = async (confirmed?: boolean | "later") => {
      if (
        createGame.isPending ||
        gameSetup.isPending ||
        generateSetupMapDraft.isPending ||
        updateChat.isPending ||
        updateChatMetadata.isPending ||
        activePendingSharedWorldSetupApply
      )
        return;
      useGameModeStore.getState().setSetupActive(false);
      try {
        if (confirmed !== "later" && (await discardNewChatSetup(activeChatId))) return;
      } catch {
        toast.error(localizeUi("chat.wizard.cancelFailed"));
        return;
      }
      // A new game whose world was never built (never made, or Create world failed) is a draft. Untouched,
      // closing setup just removes it. With choices in it, closing asks one question, and dismissing that
      // question keeps setting up (user panel 3, PG4/PN1/PN5).
      let keepForLater = confirmed === "later";
      const draft = isUnfinishedSetup(chat) || isSetupKeptForLater(chat);
      if (draft && !keepForLater) {
        const decision =
          confirmed === true ? "discard" : setupDraftHasInput(chat) ? await askLeaveSetup("game") : "discard";
        if (decision === "continue") {
          useGameModeStore.getState().setSetupActive(true);
          return;
        }
        if (decision === "later") keepForLater = true;
        else if (await discardUnfinishedSetup(queryClient, activeChatId, { explicit: true })) {
          toast.info(localizeUi("game.setupDraft.discarded", { defaultValue: "Game discarded." }));
          return;
        }
      }
      if (keepForLater && !isSetupKeptForLater(chat) && !(await keepSetupForLater(queryClient, activeChatId))) {
        // Not saved: setup stays open rather than saying it was kept.
        toast.error(localizeUi("setupDraft.keepFailed"));
        useGameModeStore.getState().setSetupActive(true);
        return;
      }
      setDismissedSetupWizardChatId(activeChatId);
      writeSetupDismissed(activeChatId, true);
      // A Start Game that failed made the game without this page reading it yet: read it now, so
      // the closed setup shows as unfinished at once rather than only after a reload.
      if (setupMadeGame) void queryClient.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
      if (keepForLater) {
        toast.info(
          localizeUi("game.setupDraft.keptForLater", {
            defaultValue: 'Game setup kept for later. It\'s in your chats as "Setup not finished".',
          }),
        );
      } else if (needsCreation || sessionStatus === "setup") {
        toast.info(localizeUi("ui.game.gamesurfacecomponent.gameSetupDismissedTheCampaignWasKept"));
      }
    };

    const setupFailureText =
      setupFailure?.chatId === activeChatId && !gameSetup.isPending
        ? setupFailure.running && setupFailure.message
          ? setupFailure.message
          : localizeUi("ui.game.gamesurfacecomponent.setupDidNotFinish", {
              reason: setupFailure.message || localizeUi("ui.game.gamesurfacecomponent.setupNoReason"),
            })
        : null;
    const classicSetup = (
      <>
        <Suspense
          fallback={
            setupAsPage ? (
              <div className="flex h-full items-center justify-center">
                <Spinner size="lg" className="text-[var(--primary)]" />
              </div>
            ) : (
              <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-[var(--background)]/90">
                <Spinner size="lg" className="text-[var(--primary)]" />
              </div>
            )
          }
        >
          <GameSetupWizard
            key={activeChatId}
            activeChatId={activeChatId}
            isNewGame={needsCreation}
            chatMetadata={chatMeta}
            savedGameName={chat.name}
            onSetupError={handleJsonRepairError}
            onComplete={(config, preferences, conns, wizardGameName, mapPlan) => {
              const queueSetupMapPlan = (chatId: string) => {
                if (activeChatIdRef.current !== chatId) return false;
                const plan: PostSetupMapPlan | null =
                  mapPlan?.mode === "ai"
                    ? {
                        ...mapPlan,
                        connectionId: conns.gmConnectionId,
                      }
                    : (mapPlan ?? null);
                if (plan) {
                  pendingSetupMapPlanRef.current = { chatId, plan };
                } else if (pendingSetupMapPlanRef.current?.chatId === chatId) {
                  pendingSetupMapPlanRef.current = null;
                }
                return true;
              };
              const runSetup = (chatId: string) => {
                if (!queueSetupMapPlan(chatId)) return;
                setSetupFailure(null);
                gameSetup.mutate(
                  {
                    chatId,
                    connectionId: conns.gmConnectionId,
                    preferences,
                    promptPresetId: config.promptPresetId ?? null,
                    keepSetupActive: Boolean(mapPlan),
                  },
                  {
                    onSuccess: (res) => {
                      startAfterSetupChatIdRef.current = chatId;
                      // A game the player left unnamed takes its new world's name instead of the setting's words or
                      // "Surprise me, go wild!" (QC panel 6, p8-08).
                      const worldName = generatedWorldName(res.setup);
                      if (worldName && !wizardGameName && !namedGame(chat?.name, localizeUi)) {
                        updateChat.mutate({ id: chatId, name: worldName });
                      }
                      if (mapPlan) void completePostSetupMapPlan(chatId);
                    },
                    onError: (error) => {
                      if (activeChatIdRef.current !== chatId) return;
                      if (handleJsonRepairError(error, () => runSetup(chatId))) return;
                      clearPendingSetupMapPlan(chatId);
                      // Stopped by the player: the wizard stays open with their choices, and nothing failed.
                      if (isRequestCancelled(error)) return;
                      setSetupFailure({
                        chatId,
                        message: error instanceof Error && error.message.trim() ? error.message.trim() : "",
                        ...(error instanceof ApiError &&
                        (error.status === 409 ||
                          (error.payload as { code?: unknown } | undefined)?.code === "setup_running")
                          ? { running: true }
                          : {}),
                      });
                    },
                  },
                );
              };
              const continueExistingSetup = async (chatId: string) => {
                if (!queueSetupMapPlan(chatId)) return;
                const storedSetupConfig =
                  chatMeta.gameSetupConfig &&
                  typeof chatMeta.gameSetupConfig === "object" &&
                  !Array.isArray(chatMeta.gameSetupConfig)
                    ? (chatMeta.gameSetupConfig as Partial<GameSetupConfig>)
                    : {};
                const setupMetadata = reopenedGameSetupMetadata(
                  storedSetupConfig,
                  config,
                  hasExistingGameWorld,
                  conns.gmVoiceEdited,
                );
                try {
                  if (!hasExistingGameWorld) {
                    await updateChatMetadata.mutateAsync({ id: chatId, ...setupMetadata });
                    runSetup(chatId);
                    return;
                  }
                  await Promise.all([
                    updateChat.mutateAsync({
                      id: chatId,
                      connectionId: conns.gmConnectionId ?? null,
                      promptPresetId: config.promptPresetId ?? null,
                    }),
                    updateChatMetadata.mutateAsync({ id: chatId, ...setupMetadata }),
                  ]);
                  if (mapPlan) {
                    await completePostSetupMapPlan(chatId);
                  } else if (activeChatIdRef.current === chatId) {
                    useGameModeStore.getState().setSetupActive(false);
                  }
                } catch (error) {
                  if (activeChatIdRef.current !== chatId) return;
                  clearPendingSetupMapPlan(chatId);
                  toast.error(
                    error instanceof Error && error.message.trim()
                      ? error.message
                      : localizeUi("ui.game.gamesurfacecomponent.couldNotUpdateTheExistingGameSetup"),
                    { duration: 10000 },
                  );
                }
              };

              if (needsCreation) {
                // Create game structure first, then run setup
                createGame.mutate(
                  {
                    name: wizardGameName || namedGame(chat?.name, localizeUi) || defaultGameName(config, localizeUi),
                    setupConfig: config,
                    preferences,
                    shareLabels: conns.shareLabels,
                    chatId: activeChatId,
                    connectionId: conns.gmConnectionId,
                    promptPresetId: config.promptPresetId ?? undefined,
                  },
                  {
                    onSuccess: (res) => {
                      runSetup(res.sessionChat.id);
                    },
                  },
                );
              } else {
                void continueExistingSetup(activeChatId);
              }
            }}
            onCancel={dismissSetupWizard}
            setupFailed={setupFailure?.chatId === activeChatId && !setupFailure.running}
            setupFailureMessage={setupAsPage ? setupFailureText : null}
            onDismissSetupFailure={() => setSetupFailure(null)}
            onStopGeneration={gameSetup.isPending ? gameSetup.cancel : undefined}
            isLoading={
              createGame.isPending ||
              gameSetup.isPending ||
              generateSetupMapDraft.isPending ||
              updateChat.isPending ||
              updateChatMetadata.isPending ||
              Boolean(activePendingSharedWorldSetupApply)
            }
            isDraftingMap={generateSetupMapDraft.isPending}
            isLinkingSharedWorld={Boolean(activePendingSharedWorldSetupApply)}
            characters={libraryCharacters}
            initialPartyCharacterIds={initialSetupPartyCharacterIds}
          />
          {!setupAsPage && setupFailureText && (
            <div
              role="alert"
              className="fixed left-1/2 top-3 z-[calc(var(--mari-layer-dialog)+2)] flex w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-lg border border-red-400/40 bg-red-950/90 px-4 py-3 text-sm text-red-100 shadow-xl backdrop-blur"
            >
              <p className="flex-1">{setupFailureText}</p>
              <button
                type="button"
                onClick={() => setSetupFailure(null)}
                aria-label={localizeUi("ui.game.gamesurfacecomponent.setupFailureDismiss")}
                className="rounded p-0.5 text-red-200 hover:bg-red-500/20"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {activePendingSharedWorldSetupApply ? (
            <CapabilityElement
              key={`${activePendingSharedWorldSetupApply.chatId}:${activePendingSharedWorldSetupApply.attempt}`}
              packageId="hierarchical-maps"
              view="setup-apply"
              className="hidden"
              onHostError={(message) =>
                handleSharedWorldSetupApplyError(
                  activePendingSharedWorldSetupApply.chatId,
                  activePendingSharedWorldSetupApply.attempt,
                  message,
                )
              }
              capabilityProps={{
                chatId: activePendingSharedWorldSetupApply.chatId,
                selection: activePendingSharedWorldSetupApply.selection,
                onApplied: (result: unknown) => {
                  if (
                    !clearPendingSharedWorldSetupApply(
                      activePendingSharedWorldSetupApply.chatId,
                      activePendingSharedWorldSetupApply.attempt,
                    )
                  )
                    return;
                  const applied = result && typeof result === "object" ? (result as Record<string, unknown>) : null;
                  const worldName =
                    typeof applied?.worldName === "string" && applied.worldName.trim()
                      ? applied.worldName.trim()
                      : localizeUi("ui.game.gamesurfacecomponent.theSelectedSharedWorld");
                  useGameModeStore.getState().setSetupActive(false);
                  void queryClient.invalidateQueries({
                    queryKey: chatKeys.detail(activePendingSharedWorldSetupApply.chatId),
                  });
                  void queryClient.invalidateQueries({ queryKey: chatKeys.list() });
                  toast.success(
                    localizeUi("ui.game.gamesurfacecomponent.linkedToSharedWorldValue1", { value1: worldName }),
                  );
                },
                onError: (message: unknown) =>
                  handleSharedWorldSetupApplyError(
                    activePendingSharedWorldSetupApply.chatId,
                    activePendingSharedWorldSetupApply.attempt,
                    message,
                  ),
              }}
            />
          ) : null}
        </Suspense>
        {imagePromptReviewModal}
      </>
    );
    return (
      <>
        {/* New layout: the setup page fills the game's own tab, under the top bar. */}
        {setupAsPage ? <div className="relative h-full min-h-0 w-full flex-1">{classicSetup}</div> : classicSetup}
        {/* Shared by the normal wizard and legacy Experience setup. */}
        <GameJsonRepairModal
          request={jsonRepairRequest}
          onClose={closeJsonRepair}
          onApplied={handleJsonRepairApplied}
          onRetry={retryJsonRepair}
        />
      </>
    );
  }

  // Setup was closed before it finished: nothing is loading or playable yet, so say so and offer it again.
  // That includes a game that was never made at all (no world): it never falls through to the first-turn spinner,
  // whose Retry would play a GM turn into a game with no world (user panel 3, PG2).
  if (setupWizardDismissed && unmade && !gameSetup.isPending && !createGame.isPending && !isStreaming) {
    return (
      <>
        <div
          data-component="GameSurface.SetupNotFinished"
          className="flex h-full items-center justify-center bg-[var(--background)] p-6 dark:bg-black/80"
        >
          <div className="flex max-w-sm flex-col items-center gap-3 text-center text-sm text-[var(--muted-foreground)] dark:text-white/60">
            <span>{localizeUi("ui.game.gamesurfacecomponent.setupNotFinished")}</span>
            <button
              onClick={() => {
                writeSetupDismissed(activeChatId, false);
                setDismissedSetupWizardChatId(null);
              }}
              className="flex items-center gap-2 rounded-lg bg-[var(--muted)]/30 px-4 py-2 text-xs text-[var(--foreground)]/70 transition-colors hover:bg-[var(--muted)]/50 hover:text-[var(--foreground)] dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/20 dark:hover:text-white"
            >
              {localizeUi("ui.game.gamesurfacecomponent.openSetup")}
            </button>
          </div>
        </div>
        {imagePromptReviewModal}
      </>
    );
  }

  // World is built but the game hasn't started yet -- show "Start Game" screen.
  // Keep it visible until: (1) assistant content exists, (2) streaming is done,
  // (3) scene preparation (sidecar / connection scene model) has finished,
  // (4) any in-flight image / NPC portrait generation has completed.
  // Once ALL conditions are met for the first time the screen never returns.
  // sceneProcessed is computed above (near scenePreparing).
  const firstTurnFullyReady =
    hasEverHadPlayableContent && !isStreaming && sceneProcessed && !assetGenerationBlocksScene;
  const sidecarStartupFailed = sidecarConfig.useForGameScene && sidecarStatus === "server_error" && !sidecarReady;
  // Don't auto-dismiss: wait for user to click Continue after typewriter finishes.

  const awaitingFirstTurn = sessionStatus === "active" && !introPresented;
  const initialTurnFailed =
    !hostedRoom && generationFailed && !hasEverHadPlayableContent && !isStreaming && !startGame.isPending;
  if (
    (sessionStatus === "ready" && !introPresented) ||
    startGame.isPending ||
    startGameRequested ||
    awaitingFirstTurn ||
    initialTurnFailed
  ) {
    const worldOverview = (chatMeta.gameWorldOverview as string) || null;
    const setupConfig = chatMeta.gameSetupConfig as Record<string, unknown> | undefined;
    // Phase: "idle" = show Start button over overview, "intro" = typewriter reveal after clicking Start
    const startScreenHasModel =
      chat.connectionId === "random" ||
      (!!chat.connectionId &&
        ((connectionsList ?? []) as Array<{ id: string }>).some((connection) => connection.id === chat.connectionId));
    const introPhase = startGame.isPending || startGameRequested || awaitingFirstTurn ? "intro" : "idle";
    const SURFACE_BTN =
      "flex items-center gap-2 rounded-lg bg-[var(--muted)]/30 px-4 py-2 text-xs text-[var(--foreground)]/70 transition-colors hover:bg-[var(--muted)]/50 hover:text-[var(--foreground)] dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/20 dark:hover:text-white";
    return (
      <>
        <div className="relative flex h-full items-center justify-center overflow-hidden bg-[var(--background)] dark:bg-black/80 p-6">
          {experiencePreparesBeforeStart && experienceSurfaceId && (
            // ponytail: reuse the package's idempotent mount when Continue opens the normal surface;
            // a shared persistent slot is only needed if an Experience cannot retain its prepared world.
            <div className={cn("absolute inset-0 z-30", !experienceStartupBlocked && "hidden")}>
              <CapabilityElement
                packageId={experienceSurfaceId}
                view="surface"
                capabilityProps={experienceSurfaceProps}
                className={cn("block h-full w-full", experienceSurfaceClass)}
                onHostError={handleStartupHostError}
              />
              {experienceStartupInvalid && (
                <p
                  role="alert"
                  className="absolute inset-x-3 bottom-[max(0.75rem,var(--mari-bottom-clearance))] z-50 rounded-lg border border-[var(--destructive)] bg-[var(--card)] p-3 text-sm text-[var(--card-foreground)]"
                >
                  {localizeUi("game.experienceStartup.invalidContext", {
                    count: EXPERIENCE_STARTUP_CONTEXT_MAX_LENGTH,
                  })}
                </p>
              )}
            </div>
          )}
          {/* w-full: sized by the screen, not by the model select's one-line label, which pushed it past both
              phone edges (phone panel p8-01). */}
          <div className="flex max-h-full w-full min-w-0 max-w-lg flex-col items-center gap-6 text-center">
            {/* Genre / Setting tag */}
            {setupConfig && (
              <div className="flex flex-shrink-0 flex-wrap items-center justify-center gap-2 text-xs text-[var(--muted-foreground)] dark:text-white/40">
                <span>{setupConfig.genre as string}</span>
                <span className="text-[var(--muted-foreground)]/50 dark:text-white/20">|</span>
                {/* Left out when it is only the empty Setting box's stand-in, "A fantasy world" (p11-21). */}
                {chosenGameSetting(setupConfig) ? (
                  <>
                    <span>{chosenGameSetting(setupConfig)}</span>
                    <span className="text-[var(--muted-foreground)]/50 dark:text-white/20">|</span>
                  </>
                ) : null}
                <span>{setupConfig.tone as string}</span>
              </div>
            )}

            {/* World overview — only revealed via typewriter after pressing Start Game */}
            {worldOverview && introPhase === "intro" && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <IntroTypewriter text={worldOverview} onComplete={() => setIntroTypewriterDone(true)} />
              </div>
            )}

            {/* Start button or generating indicator */}
            <div className="flex w-full flex-shrink-0 flex-col items-center gap-4">
              {experienceStartupBlocked && (
                <p role="status" className="text-sm text-[var(--foreground)]">
                  {localizeUi("game.experienceStartup.preparing")}
                </p>
              )}
              {/* Asked here only when no setup page chose it (owner call 14): a game made elsewhere, or whose model
                  was deleted since. */}
              {!startScreenHasModel && (
                <label className="flex w-full max-w-sm flex-col gap-1.5 text-left">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] dark:text-white/50">
                    <Plug size={12} />
                    {localizeUi("ui.game.gamesurfacecomponent.gmPartyModel")}
                  </span>
                  <ConnectionSelect
                    job={t("connections.picker.job.gameMaster")}
                    value={chat.connectionId || null}
                    disabled={isStreaming || startGame.isPending || updateChat.isPending}
                    onChange={(id) => handleStartScreenConnectionChange(id ?? "")}
                    defaultLabel={localizeUi("ui.game.gamesurfacecomponent.none")}
                    inherits="main"
                    extraOptions={[{ value: "random", label: localizeUi("connections.switcher.shuffle") }]}
                  />
                </label>
              )}
              {introPhase === "intro" ? (
                <div className="flex flex-col items-center gap-3">
                  {firstTurnFullyReady && introTypewriterDone ? (
                    <button
                      onClick={() => {
                        audioManager.unlock();
                        setIntroPresented(true);
                        writeStoredText(introPresentationStorageKey, "1");
                        api.patch(`/chats/${activeChatId}/metadata`, { gameIntroPresented: true }).catch(() => {
                          // This browser keeps the flag too (introPresentationStorageKey).
                        });
                        setIntroTypewriterDone(false);
                        // Retry any autoplay-blocked audio now that we have a user gesture
                        audioManager.retryPending();
                      }}
                      className="group flex items-center gap-2 rounded-lg bg-zinc-900 px-6 py-3 text-sm font-semibold text-zinc-100 ring-1 ring-zinc-700/80 transition-all hover:scale-105 hover:bg-zinc-800 hover:shadow-lg hover:shadow-black/25"
                    >
                      {localizeUi("ui.noodle.wizardfooter.continue")}
                    </button>
                  ) : (
                    <>
                      {initialTurnFailed ? (
                        <div className="max-w-sm text-sm text-[var(--muted-foreground)] dark:text-white/60">
                          {localizeUi("ui.game.gamesurfacecomponent.gameGenerationFailedChooseAnotherGmPartyModelOr")}
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 text-sm text-[var(--muted-foreground)] dark:text-white/60">
                          <Spinner size="lg" className="text-[var(--foreground)]/70 dark:text-white/70" />
                          <span>
                            <RateLimitPause>
                              {generationPhase ??
                                (hasEverHadPlayableContent && !sceneProcessed
                                  ? t("ui.game.gamesurfacecomponent.preparingTheScene")
                                  : hasEverHadPlayableContent && pendingAssetGeneration && !assetGenerationFailed
                                    ? t("ui.game.gamesurfacecomponent.generatingImages")
                                    : hasEverHadPlayableContent && isStreaming
                                      ? t("ui.game.gamesurfacecomponent.theGmIsNarrating")
                                      : t("ui.game.gamesurfacecomponent.theAdventureBegins"))}
                            </RateLimitPause>
                          </span>
                        </div>
                      )}
                      {/* Retry only when scene analysis actually failed */}
                      {hasEverHadPlayableContent && !isStreaming && sceneAnalysisFailed && (
                        <div className="flex items-center gap-2">
                          <button onClick={() => retrySceneAnalysis()} className={SURFACE_BTN}>
                            <RefreshCw size={14} />
                            {localizeUi("ui.game.gamesurfacecomponent.retrySceneAnalysis")}
                          </button>
                          <button onClick={() => skipSceneAnalysis()} className={SURFACE_BTN}>
                            {localizeUi("onboarding.actions.skip")}
                          </button>
                        </div>
                      )}
                      {/* Show skip only after stuck timeout — scene processing hung, not failed */}
                      {hasEverHadPlayableContent &&
                        !isStreaming &&
                        !sceneProcessed &&
                        sceneStuckVisible &&
                        !sceneAnalysisFailed && (
                          <button onClick={() => skipSceneAnalysis()} className={cn("mt-1", SURFACE_BTN)}>
                            {localizeUi("onboarding.actions.skip")}
                          </button>
                        )}
                    </>
                  )}
                  {/* Show retry when generation stopped but no content arrived. */}
                  {!isStreaming && !hasEverHadPlayableContent && !startGame.isPending && (
                    <button
                      onClick={generateInitialGameTurn}
                      disabled={experienceStartupBlocked}
                      className={SURFACE_BTN}
                    >
                      <RefreshCw size={14} />
                      {localizeUi("ui.game.gamesurfacecomponent.retry")}
                    </button>
                  )}
                </div>
              ) : prepareInitialWidgetsOpen ? null : (
                // Start Game starts the game: the setup wizard already asked once. The starting widgets
                // sheet is there for whoever wants it, and has its own Start Game, so this one waits.
                <div className="flex flex-col items-center gap-2">
                  <button
                    onClick={() => {
                      audioManager.unlock();
                      handleStartGameNow();
                    }}
                    disabled={experienceStartupBlocked || startGame.isPending || startGameRequested}
                    className="group flex items-center gap-2 rounded-lg bg-zinc-900 px-6 py-3 text-sm font-semibold text-zinc-100 ring-1 ring-zinc-700/80 transition-all hover:scale-105 hover:bg-zinc-800 hover:shadow-lg hover:shadow-black/25 disabled:opacity-50 disabled:hover:scale-100"
                  >
                    <Play size={18} className="transition-transform group-hover:scale-110" />
                    {localizeUi("ui.game.gamesurfacecomponent.startGame")}
                  </button>
                  {normalizedWidgets.length > 0 && (
                    <button
                      onClick={() => setPrepareInitialWidgetsOpen(true)}
                      disabled={experienceStartupBlocked || startGame.isPending || startGameRequested}
                      className={cn(SURFACE_BTN, "disabled:opacity-50")}
                    >
                      <Pencil size={12} />
                      {localizeUi("ui.game.gamesurfacecomponent.reviewStartingWidgets")}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        <GameWidgetSessionPrepModal
          open={prepareInitialWidgetsOpen}
          widgets={normalizedWidgets}
          chatId={activeChatId}
          mode="initial"
          onClose={() => setPrepareInitialWidgetsOpen(false)}
          onStartSession={() => {
            setPrepareInitialWidgetsOpen(false);
            handleStartGameNow();
          }}
          isStartingSession={experienceStartupBlocked || startGame.isPending || startGameRequested}
        />
        {imagePromptReviewModal}
        {widgetSessionPrepModal}
      </>
    );
  }

  const sessionActionLabel =
    sessionStatus !== "concluded" ? t("ui.game.gamesurfacecomponent.endSession") : t("game.input.startNewSession");
  const sessionActionIcon =
    sessionStatus !== "concluded" ? (
      <Square size={12} />
    ) : startSessionLocked ? (
      <Spinner size="sm" />
    ) : (
      <Play size={12} />
    );
  const sessionActionDisabled = sessionStatus === "concluded" && startSessionLocked;
  const handleSessionAction = () => {
    if (sessionStatus !== "concluded") {
      handleRequestEndSession();
      return;
    }
    handleStartNewSession();
  };

  const closeSessionPanel = () => useFloatingWindowStore.getState().minimizeWindow(CHAT_CONTROL_WINDOW_IDS.session);
  const renderSessionHistory = () => (
    <div
      className={cn(
        NEUTRAL_PANEL_SCROLL_AREA,
        "min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-2 [-webkit-overflow-scrolling:touch]",
      )}
    >
      <Suspense fallback={null}>
        <GameSessionHistory
          summaries={sessionSummaries}
          currentSessionNumber={displaySessionNumber}
          currentSessionDate={
            (chatMeta.gameCurrentSessionStartedAt as string | undefined) || chat.createdAt || chat.updatedAt
          }
          currentSecrets={currentSessionSecrets}
          sheetBase={
            sheetBase && {
              roomId: sheetBase.roomId,
              expected: {
                ...sheetBase.expected,
                gameWorldOverview: chatMeta.gameWorldOverview ?? null,
                gameStoryArc: chatMeta.gameStoryArc ?? null,
                gamePlotTwists: chatMeta.gamePlotTwists ?? null,
                gamePartyArcs: chatMeta.gamePartyArcs ?? null,
                gameMaps: chatMeta.gameMaps ?? null,
                gameMap: chatMeta.gameMap ?? null,
                activeGameMapId: chatMeta.activeGameMapId ?? null,
                gameNpcs: chatMeta.gameNpcs ?? null,
              },
            }
          }
          savingSessionNumber={savingSessionSummary}
          savingCurrentSecrets={savingCurrentSessionSecrets}
          regeneratingSessionNumber={
            regenerateSessionConclusion.isPending
              ? (regenerateSessionConclusion.variables?.sessionNumber ?? null)
              : null
          }
          lorebookKeeperEnabled={chatMeta.gameLorebookKeeperEnabled === true}
          lorebookKeeperLastRun={
            chatMeta.gameLorebookKeeperLastRun &&
            typeof chatMeta.gameLorebookKeeperLastRun === "object" &&
            !Array.isArray(chatMeta.gameLorebookKeeperLastRun)
              ? (chatMeta.gameLorebookKeeperLastRun as {
                  sessionNumber: number;
                  status: "running" | "success" | "failed";
                  updatedAt: string;
                  entryCount?: number;
                  error?: string;
                })
              : null
          }
          regeneratingLorebookSessionNumber={
            regenerateSessionLorebook.isPending ? (regenerateSessionLorebook.variables?.sessionNumber ?? null) : null
          }
          updatingPlotArcsSessionNumber={
            updateCampaignProgression.isPending ? (updateCampaignProgression.variables?.sessionNumber ?? null) : null
          }
          onSaveCurrentSecrets={handleSaveCurrentSessionSecrets}
          onSaveSession={handleSaveSessionDetails}
          onRegenerateSession={handleRegenerateSessionConclusion}
          onRegenerateLorebook={handleRegenerateSessionLorebook}
          onUpdatePlotArcs={handleUpdateCampaignProgression}
          currentSessionActionLabel={sessionActionLabel}
          currentSessionActionIcon={sessionActionIcon}
          currentSessionActionDisabled={sessionActionDisabled}
          onCurrentSessionAction={handleSessionAction}
          onReplaySession={handleReplaySession}
          initialSetupGameName={chat.name}
          initialSetupSnapshot={(chatMeta.gameInitialSetup as GameInitialSetupSnapshot | null | undefined) ?? null}
          onClose={closeSessionPanel}
          embedded
        />
      </Suspense>
    </div>
  );

  /** Session history and journal: the Session window's content. */
  const renderSessionPanel = () => {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          className={cn(
            NEUTRAL_PANEL_SUBTITLE,
            "border-b border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-2",
          )}
        >
          {localizeUi("game.toolbar.session")} {displaySessionNumber} · {sessionStatus}
        </div>

        <div className="flex gap-1 border-b border-[var(--marinara-chat-chrome-panel-divider)] p-2">
          {(["history", "journal", "dm"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSessionPanelTab(tab)}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[0.6875rem] font-medium transition-colors",
                sessionPanelTab === tab
                  ? "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-highlight-text)]"
                  : "text-[var(--marinara-chat-chrome-panel-muted)] hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)]",
              )}
            >
              {tab === "history" ? (
                <ScrollText size={12} />
              ) : tab === "dm" ? (
                <Crown size={12} />
              ) : (
                <BookOpen size={12} />
              )}
              {tab === "history"
                ? localizeUi("ui.game.gamesurfacecomponent.sessionHistory")
                : tab === "dm"
                  ? t("game.dm.panel.tab")
                  : localizeUi("ui.game.gamesurfacecomponent.journal")}
            </button>
          ))}
        </div>

        {sessionPanelTab === "history" ? (
          renderSessionHistory()
        ) : sessionPanelTab === "dm" ? (
          <div className={cn(NEUTRAL_PANEL_SCROLL_AREA, "min-h-0 flex-1 overflow-y-auto overscroll-contain")}>
            <GameDmPanel
              key={activeChatId}
              chatId={activeChatId}
              setupConfig={chatMeta.gameSetupConfig as Record<string, unknown> | undefined}
              multiplayer={hostedRoom}
              screen={dmScreen}
              notes={typeof chatMeta.gameDmNotes === "string" ? chatMeta.gameDmNotes : ""}
              wide
              onOpenFull={openDmScreen}
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <Suspense fallback={null}>
              <GameJournal
                // Another game opens a fresh Journal, so nothing half-written follows the player there.
                key={activeChatId}
                chatId={activeChatId}
                rulesetPin={chatMeta.gameRuleset}
                hasWorld={Boolean(chatMeta.gameWorld)}
                canMakeWorld={canMakeWorld}
                worldRequest={makeWorldRequest}
                worldKit={gameKit}
                worldTurnKey={narrationTurnKey(latestAssistantMsg)}
                npcs={npcs}
                onClose={closeSessionPanel}
                onNpcPortraitClick={handleNpcPortraitClick}
                onNpcPortraitGenerate={handleNpcPortraitGenerate}
                npcPortraitGenerationEnabled={gameImageGenerationEnabled}
                generatingNpcPortraitNames={generatingNpcPortraitNames}
                onNpcImageAppearanceSave={handleNpcImageAppearanceSave}
                onNpcRemove={handleRemoveNpcFromJournal}
                gmVoice={chatMeta.gameGmVoice as GameNpcVoice | null | undefined}
                onNpcVoiceChange={handleNpcVoiceChange}
                embedded
              />
            </Suspense>
          </div>
        )}
      </div>
    );
  };

  const handleStoryboardViewerSizeChange = () => {
    const nextSize = nextStoryboardViewerSize(storyboardViewerSize);
    const nextWidth = getStoryboardViewerPresetWidth(nextSize);
    setStoryboardViewerSize(nextSize);
    setStoryboardViewerWidth(nextWidth);
    setStoryboardViewerPosition((position) => clampStoryboardViewerPosition(position, nextWidth));
  };

  const handleStoryboardVideoPlayingChange = (videoId: string, playing: boolean) => {
    setStoryboardViewerPlayingVideoId((current) => (playing ? videoId : current === videoId ? null : current));
  };

  const renderStoryboardInlineViewer = () => {
    if (gameStoryboardViewerDisplayMode !== "floating") return null;
    if (!latestAssistantMsg?.id || (!latestTurnStoryboard && !storyboardGenerating) || storyboardViewerDismissed) {
      return null;
    }
    return (
      <GameStoryboardInlineViewer
        storyboard={latestTurnStoryboard ?? null}
        frame={activeStoryboardKeyframe ?? null}
        frameSectionLabel={activeStoryboardKeyframe ? formatStoryboardSectionLabel(activeStoryboardKeyframe) : null}
        generating={storyboardGenerating || latestTurnStoryboardRendering}
        position={storyboardViewerPosition}
        width={storyboardViewerWidth}
        size={storyboardViewerSize}
        playing={storyboardViewerPlaying}
        muted={storyboardViewerMuted}
        videoRef={storyboardViewerVideoRef}
        dragHandlers={{
          onPointerDown: handleStoryboardViewerDragStart,
          onPointerMove: handleStoryboardViewerDragMove,
          onPointerUp: handleStoryboardViewerDragEnd,
          onPointerCancel: handleStoryboardViewerDragEnd,
        }}
        resizeHandlers={{
          onPointerDown: handleStoryboardViewerResizeStart,
          onPointerMove: handleStoryboardViewerResizeMove,
          onPointerUp: handleStoryboardViewerResizeEnd,
          onPointerCancel: handleStoryboardViewerResizeEnd,
        }}
        onClose={() => setStoryboardViewerDismissedKey(latestStoryboardViewerTurnKey)}
        onReplay={handleStoryboardViewerReplay}
        onTogglePlayback={handleStoryboardViewerPlaybackToggle}
        onToggleMute={() => setStoryboardViewerMuted((muted) => !muted)}
        onChangeSize={handleStoryboardViewerSizeChange}
        onResizeByKeyboard={handleStoryboardViewerResizeByKeyboard}
        onVideoPlayingChange={handleStoryboardVideoPlayingChange}
      />
    );
  };

  /** The Retry actions: in the Game controls window on a computer, the Retry menu on phones. */
  const renderRetryItems = (onDone?: () => void) => (
    <>
      <button
        onClick={() => {
          onDone?.();
          void handleRetryTurn();
        }}
        disabled={!canRetryTurn}
        className={GAME_ACTION_MENU_ITEM}
      >
        <RotateCcw size={13} />
        <span>{t("game.toolbar.retryTurn")}</span>
      </button>
      <button
        onClick={() => {
          handleRetryScene();
          onDone?.();
        }}
        disabled={!canRetryScene}
        className={GAME_ACTION_MENU_ITEM}
      >
        <RefreshCw size={13} className={sceneAnalysis.isPending ? "animate-spin" : ""} />
        <span>{t("game.toolbar.retrySceneAnalysis")}</span>
      </button>
      {useSpotifyGameMusic && (
        <button onClick={handleRetrySpotifyMusic} disabled={!canRetrySpotifyMusic} className={GAME_ACTION_MENU_ITEM}>
          {spotifyRetryPending ? <RefreshCw size={13} className="animate-spin" /> : <Volume2 size={13} />}
          <span>{t("game.toolbar.retryMusicDj")}</span>
        </button>
      )}
      {useJsonMusicDjGameMusic && (
        <button onClick={handleRetryYoutubeMusic} disabled={!canRetryYoutubeMusic} className={GAME_ACTION_MENU_ITEM}>
          {youtubeRetryPending ? <RefreshCw size={13} className="animate-spin" /> : <Volume2 size={13} />}
          <span>{t("game.toolbar.retryMusicDj")}</span>
        </button>
      )}
      <button
        onClick={() => {
          onDone?.();
          retryAssetGeneration({ showSuccessToast: true });
        }}
        disabled={!canRetryAssets}
        className={GAME_ACTION_MENU_ITEM}
      >
        <Image size={13} />
        <span>{t("game.toolbar.retryAssets")}</span>
      </button>
    </>
  );

  const renderStoryboardBackgroundControls = () => {
    if (gameStoryboardViewerDisplayMode !== "background" || !activeStoryboardKeyframe?.video) return null;

    return (
      <span data-chat-help="scene-media" className="contents">
        <Suspense fallback={null}>
          <StoryboardBackgroundControls
            playing={storyboardViewerPlaying}
            muted={storyboardViewerMuted}
            onReplay={handleStoryboardViewerReplay}
            onTogglePlayback={handleStoryboardViewerPlaybackToggle}
            onToggleMute={() => setStoryboardViewerMuted((muted) => !muted)}
          />
        </Suspense>
      </span>
    );
  };

  const renderStoryboardBackgroundVisual = () => {
    if (gameStoryboardViewerDisplayMode !== "background") return null;
    if (!latestAssistantMsg?.id || (!latestTurnStoryboard && !storyboardGenerating) || storyboardViewerDismissed) {
      return null;
    }
    const frame = activeStoryboardKeyframe;
    if (!frame?.video && !frame?.image) return null;
    return (
      <GameStoryboardBackgroundVisual
        frame={frame}
        playing={storyboardViewerPlaying}
        muted={storyboardViewerMuted}
        videoRef={storyboardViewerVideoRef}
        onVideoPlayingChange={handleStoryboardVideoPlayingChange}
      />
    );
  };

  /** Scene media and the game's asset browser: the Assets window's content. */
  const renderGameAssetsPanel = () => {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--marinara-chat-chrome-panel-divider)] p-2">
          <button
            type="button"
            onClick={handleManualSceneBackground}
            disabled={manualBackgroundGenerating || !gameBackgroundGenerationEnabled}
            className="marinara-chat-popover__item flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            title={
              gameStoryboardBackgroundVisualEnabled
                ? localizeUi(
                    "ui.game.gamesurfacecomponent.storyboardBackgroundDisplayIsActiveSoSceneBackgroundGeneration",
                  )
                : localizeUi("ui.game.gamesurfacecomponent.generateABackgroundForTheCurrentScene")
            }
          >
            {manualBackgroundGenerating ? <Spinner size="sm" /> : <ImagePlus size={14} />}
            {localizeUi("ui.game.gamesurfacecomponent.generateBackground")}
          </button>
          {gameSceneVideosEnabled && (
            <button
              type="button"
              onClick={() => void handleGenerateSceneVideo()}
              disabled={
                sceneVideoGenerating ||
                !gameVideoGenerationEnabled ||
                typeof chatMeta.gameLastIllustrationTag !== "string" ||
                chatMeta.gameLastIllustrationTag.trim().length === 0
              }
              className="marinara-chat-popover__item flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
              title={localizeUi("ui.game.gamesurfacecomponent.generateASceneVideoFromTheLatestIllustration")}
            >
              {sceneVideoGenerating ? <Spinner size="sm" /> : <Film size={14} />}
              {localizeUi("ui.game.gamesurfacecomponent.generateVideo")}
            </button>
          )}
          {gameStoryboardsEnabled && (
            <button
              type="button"
              onClick={() => void handleGenerateTurnStoryboard()}
              disabled={
                storyboardGenerating ||
                latestTurnStoryboardRendering ||
                manualStoryboardReviewActive ||
                isStreaming ||
                !storyboardImageGenerationEnabled ||
                !latestAssistantMsg?.id
              }
              className="marinara-chat-popover__item flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
              title={localizeUi("ui.game.gamesurfacecomponent.createStoryboardKeyframesFromTheCurrentGmNarration")}
            >
              {storyboardGenerating || latestTurnStoryboardRendering ? (
                <Spinner size="sm" />
              ) : (
                <PanelsTopLeft size={14} />
              )}
              {localizeUi("ui.game.gamesurfacecomponent.storyboardTurn")}
            </button>
          )}
        </div>
        {gameAssetsIllustratorHint && (
          // A greyed-out button alone gives no reason: say what is missing and open the Illustrator card.
          <p
            data-game-assets-illustrator-hint
            className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-2 text-[0.6875rem] text-[var(--marinara-chat-chrome-panel-muted)]"
          >
            <span>{localizeUi(gameAssetsIllustratorHint)}</span>
            <button
              type="button"
              onClick={() => openGameIllustratorSettings(activeChatId)}
              className="rounded font-medium text-[var(--primary)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/60"
            >
              {localizeUi("ui.game.gamesurfacecomponent.openIllustratorSettings")}
            </button>
          </p>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {(latestTurnStoryboard || storyboardGenerating) && (
            <div className="border-b border-[var(--marinara-chat-chrome-panel-divider)] p-3">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-[var(--marinara-chat-chrome-panel-text)]">
                    {latestTurnStoryboard?.title || localizeUi("ui.game.gamesurfacecomponent.storyboardTurn")}
                  </h3>
                  <p className="mt-0.5 text-[0.6875rem] uppercase tracking-wide text-[var(--marinara-chat-chrome-panel-muted)]">
                    {storyboardGenerating || latestTurnStoryboardRendering
                      ? localizeUi("ui.characters.charactercallclipsgallery.generating")
                      : (latestTurnStoryboard?.status ?? "ready").replace("_", " ")}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {storyboardViewerDismissed && latestTurnStoryboard ? (
                    <button
                      type="button"
                      onClick={handleReopenStoryboardViewer}
                      className="marinara-chat-popover__item flex items-center gap-1.5 rounded-md border border-[var(--marinara-chat-chrome-panel-divider)] px-2 py-1 text-[0.6875rem] font-medium text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)]"
                      title={
                        gameStoryboardViewerDisplayMode === "background"
                          ? localizeUi("ui.game.gamesurfacecomponent.showStoryboardBackground")
                          : localizeUi("ui.game.gamesurfacecomponent.showTheFloatingStoryboardViewer")
                      }
                    >
                      <PanelsTopLeft size={12} />
                      {localizeUi("ui.game.gamesurfacecomponent.showViewer")}
                    </button>
                  ) : null}
                  {latestTurnStoryboard?.turnNumber ? (
                    <span className="rounded-md border border-[var(--marinara-chat-chrome-panel-divider)] px-2 py-1 text-[0.6875rem] text-[var(--marinara-chat-chrome-panel-muted)]">
                      {localizeUi("ui.game.gamesurfacecomponent.turn")} {latestTurnStoryboard.turnNumber}
                    </span>
                  ) : null}
                </div>
              </div>
              {storyboardGenerating && !latestTurnStoryboard ? (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-4 text-xs text-[var(--marinara-chat-chrome-panel-muted)]">
                  <Spinner size="sm" />
                  {localizeUi("ui.game.gamesurfacecomponent.creatingStoryboardKeyframes")}
                </div>
              ) : null}
              {latestTurnStoryboard?.error ? (
                <p className="mb-3 rounded-lg border border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-2 text-[0.6875rem] text-[var(--destructive)]">
                  {latestTurnStoryboard.error}
                </p>
              ) : null}
            </div>
          )}
          {(latestSceneVideo || sceneVideoFailed) && (
            <div className="border-b border-[var(--marinara-chat-chrome-panel-divider)] p-3">
              {latestSceneVideo ? (
                <video
                  {...videoPreview(latestSceneVideo.url)}
                  controls
                  muted
                  playsInline
                  className="aspect-video w-full rounded-lg bg-black object-contain ring-1 ring-[var(--marinara-chat-chrome-panel-divider)]"
                />
              ) : null}
              {sceneVideoFailed && (
                <p className="mt-2 text-[0.6875rem] text-[var(--destructive)]">
                  {localizeUi("ui.game.gamesurfacecomponent.sceneVideoGenerationFailed")}
                </p>
              )}
            </div>
          )}
          <Suspense fallback={null}>
            <GameAssetsBrowserView embedded />
          </Suspense>
        </div>
      </div>
    );
  };

  /** Overhaul (Game B): the rare game tools, shown as sections inside Chat settings. */
  const renderOvGameSettings = () => (
    <>
      <ChatSettingsSection
        id="game-session"
        label={localizeUi("game.toolbar.session")}
        icon={<Feather size="0.875rem" />}
        style={{ order: -1250 }}
      >
        <div className="ov-gset">
          <p className="ov-gset__meta">
            {localizeUi("game.toolbar.session")} {displaySessionNumber} · {sessionStatus}
          </p>
          {dungeonMapOpen || gameWorld || renderStoryboardBackgroundControls() ? (
            <div className="ov-gset__row">
              {dungeonMapOpen && (
                <button type="button" onClick={handleToggleDungeonView}>
                  {dungeonShown ? <Film size={13} /> : <MapIcon size={13} />}
                  {dungeonShown ? t("game.dungeon.showScene") : t("game.dungeon.show")}
                </button>
              )}
              {gameWorld && !dungeonShown && (
                <button type="button" onClick={handleToggleWorldView}>
                  {overworldShown ? <Film size={13} /> : <MapIcon size={13} />}
                  {overworldShown ? t("game.overworld.showScene") : t("game.overworld.show")}
                </button>
              )}
              {renderStoryboardBackgroundControls()}
            </div>
          ) : null}
          <div className="ov-gset__row">
            <button
              type="button"
              onClick={() => useUIStore.getState().openModal("game-checkpoints", { chatId: activeChatId })}
            >
              <History size={13} />
              {t("game.toolbar.checkpoints")}
            </button>
            <button
              type="button"
              className={sessionStatus !== "concluded" ? "is-danger" : undefined}
              onClick={handleSessionAction}
              disabled={sessionActionDisabled}
            >
              {sessionActionIcon}
              {sessionActionLabel}
            </button>
          </div>
        </div>
      </ChatSettingsSection>
      <ChatSettingsSection
        id="game-volume"
        label={localizeUi("game.toolbar.volume")}
        icon={audioMuted || masterVolume === 0 ? <VolumeX size="0.875rem" /> : <Volume2 size="0.875rem" />}
        style={{ order: -1249 }}
      >
        <div className="ov-gset ov-gset--volume">
          <GameVolumeMixer
            audioMuted={audioMuted || masterVolume === 0}
            masterVolume={masterVolume}
            musicVolume={musicVolume}
            sfxVolume={sfxVolume}
            ttsVolume={ttsVolume}
            ambientVolume={ambientVolume}
            onMasterVolumeChange={handleMasterVolumeChange}
            onMusicVolumeChange={(value) => handleChannelVolumeChange("musicVolume", setMusicVolume, value)}
            onSfxVolumeChange={(value) => handleChannelVolumeChange("sfxVolume", setSfxVolume, value)}
            onTtsVolumeChange={(value) => handleChannelVolumeChange("ttsVolume", setTtsVolume, value)}
            onAmbientVolumeChange={(value) => handleChannelVolumeChange("ambientVolume", setAmbientVolume, value)}
            onToggleMute={handleToggleMute}
            onAudioInteract={handleAudioInteract}
          />
        </div>
      </ChatSettingsSection>
      <ChatSettingsSection
        id="game-tools"
        label={localizeUi("ui.game.gamesurfacecomponent.gameTools")}
        icon={<Gamepad2 size="0.875rem" />}
        style={{ order: -1248 }}
      >
        <div className="ov-gset ov-gset--tools">
          <button
            type="button"
            onClick={() => useFloatingWindowStore.getState().openWindow(CHAT_CONTROL_WINDOW_IDS.assets)}
          >
            <Folder size={13} />
            {t("game.toolbar.assets")}
          </button>
          <button
            type="button"
            onClick={() => useUIStore.getState().openModal("game-data-editor", { chatId: activeChatId })}
          >
            <Braces size={13} />
            {t("game.toolbar.editGameData")}
          </button>
          <button
            type="button"
            onClick={() => {
              // Narration speed, auto-play and dialogue display live in Settings > Game.
              useOverhaulStore.getState().setSettingsTab("game");
              openLibrarySection("settings");
            }}
          >
            <SlidersHorizontal size={13} />
            {localizeUi("ui.game.gamesurfacecomponent.playbackSettings")}
          </button>
          {renderRetryItems()}
        </div>
      </ChatSettingsSection>
    </>
  );

  /** The inventory: a window over the scene in the old layout, the game pane's Inventory tab in the new one. */
  const renderInventory = (embedded: boolean) => (
    <Suspense fallback={null}>
      <GameInventory
        items={inventoryShown}
        bags={inventoryBags}
        open={embedded || inventoryOpen}
        embedded={embedded}
        onClose={() => setInventoryOpen(false)}
        onAddItem={handleAddInventoryItem}
        itemBook={inventoryItemBook}
        rulesetDefinition={gameRuleset.status === "ok" ? gameRuleset.definition : undefined}
        marinaraPlace={inventoryMarinaraPlace}
        onAddRulesetItems={handleAddRulesetItems}
        placeAmong={inventoryPlaceAmong}
        onWearItem={handleWearInventoryStack}
        onSwitchItem={handleSwitchInventoryStack}
        onFormItem={handleFormInventoryStack}
        onRenameItem={handleRenameInventoryItem}
        onSetItemQuantity={handleSetInventoryStackQuantity}
        onSplitItem={handleSplitInventoryStack}
        onMergeItems={handleMergeInventoryStacks}
        onGiveItem={handleGiveInventoryStack}
        onSwapItems={handleSwapInventoryStacks}
        canInteract={sessionInteractive && narrationDone && !isStreaming && !roomTurnBlocked}
        onUseItem={handleUseInventoryStack}
        onInspectItem={inventorySpotsFakes ? handleInspectInventoryStack : undefined}
        startingGear={inventoryStartingGear}
      />
    </Suspense>
  );

  // During a fight the Party tab reads HP and MP off the fighters, as the battle shows them; the cards'
  // own stats often have none, and the tab said "—" beside a battle at 17/30 (game panel 6, M4).
  // Not a hook: this part of the surface renders after its early returns.
  const paneCards = (() => {
    if (gameState !== "combat" || !combatParty?.length) return partyCards;
    const fighters = new Map(combatParty.map((fighter) => [fighter.name.trim().toLowerCase(), fighter]));
    const next = { ...partyCards };
    for (const member of partyMembers) {
      const fighter = fighters.get(member.name.trim().toLowerCase());
      const card = next[member.id] ?? { title: member.name };
      if (!fighter) continue;
      const kept = (card.stats ?? []).filter((stat) => !/^(hp|health|mp|mana)$/i.test(stat.name.trim()));
      next[member.id] = {
        ...card,
        stats: [
          { name: "HP", value: fighter.hp, max: fighter.maxHp },
          ...(fighter.maxMp ? [{ name: "MP", value: fighter.mp ?? 0, max: fighter.maxMp }] : []),
          ...kept,
        ],
      };
    }
    return next;
  })();

  const ovHeading = (
    <>
      <span>
        {localizeUi("ui.game.daytimeindicator.day")} {currentGameDay}
        {gameSnapshot?.time || metaTime
          ? localizeUi("ui.characters.characterversionhistorypanel.value1", { value1: gameSnapshot?.time ?? metaTime })
          : ""}
      </span>
      {gameSnapshot?.location ? <b>{gameSnapshot.location}</b> : null}
      <small>
        {localizeUi("game.toolbar.session")} {displaySessionNumber}
      </small>
    </>
  );

  const ovGamePane =
    overhaulActive && !introCinematicActive && !replayActive && !experienceOwnsGame ? (
      <OvGamePane
        members={partyMembers}
        cards={paneCards}
        inventory={inventoryItems}
        playerName={personaInfo?.name ?? "You"}
        inventoryPanel={activeExperienceChrome?.providesInventory ? undefined : renderInventory(true)}
        onEditSheet={(memberId) =>
          characters.some((character) => character.id === memberId)
            ? () => useUIStore.getState().openCharacterDetail(memberId, { initialTab: "stats" })
            : undefined
        }
        heading={ovHeading}
        journal={
          <Suspense fallback={null}>
            <GameJournal
              chatId={activeChatId}
              hasWorld={Boolean(chatMeta.gameWorld)}
              canMakeWorld={canMakeWorld}
              worldRequest={makeWorldRequest}
              worldKit={gameKit}
              worldTurnKey={narrationTurnKey(latestAssistantMsg)}
              npcs={npcs}
              onClose={() => useOverhaulStore.getState().setGamePaneTab("party")}
              onNpcPortraitClick={handleNpcPortraitClick}
              onNpcPortraitGenerate={handleNpcPortraitGenerate}
              npcPortraitGenerationEnabled={gameImageGenerationEnabled}
              generatingNpcPortraitNames={generatingNpcPortraitNames}
              onNpcRemove={handleRemoveNpcFromJournal}
              embedded
            />
          </Suspense>
        }
        map={
          <GameMapPanel
            map={viewedMap}
            maps={availableMaps}
            activeMapId={activeMapId}
            viewedMapId={effectiveViewedMapId}
            onViewedMapChange={handleViewedMapChange}
            onMove={handleMapMove}
            selectedPosition={viewedMapIsActive ? (pendingMapMove?.position ?? null) : null}
            onGenerateMap={handleGenerateMap}
            generateMapDisabled={isStreaming || !sessionInteractive}
            disabled={isStreaming || !narrationDone || !sessionInteractive}
            gameState={gameState}
            timeOfDay={gameSnapshot?.time ?? metaTime ?? null}
            day={currentGameDay}
            onDayChange={handleGameDayChange}
            onTimeChange={handleGameTimeChange}
            spatialContext={activeSpatialContext}
            spatialContextLoading={activeSpatialContextLoading}
            chatId={activeChatId}
            docked
          />
        }
        sessions={renderSessionHistory()}
        {...(gameDm.mode !== "ai"
          ? {
              dm: (
                <GameDmPanel
                  chatId={activeChatId}
                  setupConfig={chatMeta.gameSetupConfig as Record<string, unknown> | undefined}
                  multiplayer={hostedRoom}
                  screen={dmScreen}
                  notes={typeof chatMeta.gameDmNotes === "string" ? chatMeta.gameDmNotes : ""}
                  wide={dmPaneWide}
                  onToggleWide={() => useOverhaulStore.getState().setGamePaneWide(!dmPaneWide)}
                  onOpenFull={openDmScreen}
                />
              ),
            }
          : {})}
      />
    ) : null;

  const ovWrap = (surface: React.ReactElement) =>
    overhaulActive ? (
      <div className={cn("ov-gwrap", ovGamePane && "has-pane")}>
        {surface}
        {ovGamePane}
      </div>
    ) : (
      surface
    );

  const storyboardBackdrop = replayActive ? null : renderStoryboardBackgroundVisual();
  // No scene picture yet: a themed backdrop and a quiet prompt to make one, instead of a black screen (panel 4, #14).
  const sceneHasNoPicture =
    !displayedBackground && !storyboardBackdrop && !(experienceSurfaceActive && experienceDrawsOwnView);
  const showNoPictureNotice =
    sceneHasNoPicture &&
    !scenePreparing &&
    !introCinematicActive &&
    !overworldShown &&
    !dungeonShown &&
    !combatUiActive &&
    !boardFightOnScreen &&
    !replayActive;

  return ovWrap(
    <ExperienceMapPackProviders
      creatures={mapPackCreatures}
      peopleSprites={mapPackPeopleSprites}
      iconPack={iconPackChoice(chatMeta.gameIconPack)}
    >
      <div
        className={cn(
          "relative flex h-full overflow-hidden mari-card-css",
          sceneHasNoPicture ? "mari-game-surface--no-bg" : "bg-black",
          (isStreaming || scenePreparing || sceneAnalysis.isPending || agentsProcessing) &&
            "mari-generation-render-paused",
        )}
        data-chat-mode="game"
      >
        {/* QC Nov 22 AX1: screen readers hear "Writing a reply…" on a long turn, then "… replied" from the announcer. */}
        <ReplyWritingStatus streaming={isStreaming} name={null} />
        <GameTransitionManager gameState={gameState} location={gameSnapshot?.location ?? null}>
          <DirectionEngine
            directions={activeDirections}
            backgroundUrl={displayedBackground ?? undefined}
            backgroundBlurPx={chatBackgroundBlur}
            onPlayingChange={(playing) => {
              setDirectionsPlaying(playing);
              if (!playing && introCinematicActive) setIntroCinematicActive(false);
              // Played out: a remounted engine must never play them again.
              if (!playing) setActiveDirections((current) => (current.length ? [] : current));
            }}
          >
            {storyboardBackdrop}

            {/* Underlay mount — the part of the surface that belongs BEHIND the narration, such as a
              standing sprite. The main layer is stacked above it, where a sprite would cover the box. */}
            {experienceSurfaceActive && experienceDrawsOwnView ? (
              <CapabilityElement
                packageId={experienceSurfaceId}
                view="surface"
                capabilityProps={experienceUnderlayProps}
                className="pointer-events-none absolute inset-0"
              />
            ) : null}

            {/* Full-body VN sprite — active speaker only */}
            <div
              className="transition-opacity duration-700 ease-in-out"
              style={{
                opacity: spriteVisible && !overworldShown && !dungeonShown ? 1 : 0,
                pointerEvents: spriteVisible && !overworldShown && !dungeonShown ? "auto" : "none",
              }}
            >
              {displaySpriteIds.length > 0 && (
                <Suspense fallback={null}>
                  <SpriteOverlay
                    characterIds={displaySpriteIds}
                    messages={replayActive ? replaySpriteMessages : narrationMessages}
                    side={displaySpriteIds.length === 1 ? "center" : "right"}
                    spriteExpressions={gameSpriteExpressions}
                    fullBodyOnly
                    spriteScale={gameFullBodySpriteScale}
                  />
                </Suspense>
              )}
            </div>
            {avatarAgentIds.length > 0 && avatarParticipants.length > 0 && !overworldShown && !dungeonShown && (
              <Suspense fallback={null}>
                <AvatarStage
                  chatId={activeChatId}
                  mode="game"
                  participants={avatarParticipants}
                  enabledAgentIds={avatarAgentIds}
                  side="center"
                  {...avatarStage}
                />
              </Suspense>
            )}

            <div className="relative flex min-w-0 h-full flex-col overflow-hidden">
              {/* Fade in all UI chrome after intro cinematic finishes */}
              <div
                className={`absolute inset-0 z-10 flex flex-col transition-opacity duration-1000 ease-out ${
                  introCinematicActive ? "pointer-events-none opacity-0" : "opacity-100"
                }`}
              >
                {showNoPictureNotice ? (
                  <div
                    className="mari-game-no-picture pointer-events-none absolute inset-x-0 top-0 flex h-[55%] items-center justify-center px-4"
                    data-game-skip-bg-nav="true"
                  >
                    <div className="pointer-events-auto flex flex-col items-center gap-2 text-center">
                      <p className="text-sm text-[var(--muted-foreground)]">
                        {localizeUi("game.scene.noPicture.title")}
                      </p>
                      {gameBackgroundGenerationEnabled ? (
                        <button
                          type="button"
                          onClick={() => void handleManualSceneBackground()}
                          disabled={manualBackgroundGenerating}
                          className="mari-chat-style-control inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)]/80 px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:opacity-60 touch:min-h-11"
                        >
                          {manualBackgroundGenerating ? (
                            <Spinner size="sm" />
                          ) : (
                            <ImagePlus size={14} aria-hidden="true" />
                          )}
                          {localizeUi("game.scene.noPicture.generate")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Top-right action controls */}
                <div
                  data-tour="game-controls"
                  data-game-float="controls"
                  data-tracker-panel-anchor="roleplay-hud"
                  className={cn(
                    "pointer-events-none absolute right-3 z-50",
                    combatOwnsTopChrome
                      ? "top-[calc(var(--tactical-chrome-height,3rem)+0.5rem)]"
                      : topOverlayOffsetClass,
                    (replayActive || boardFightOnScreen) && "hidden",
                  )}
                >
                  {/* These controls are windows that minimize to bubbles (rendered below). */}
                </div>

                {!replayActive && pendingReaction && (
                  <GameElementReaction
                    reaction={pendingReaction}
                    elements={gameKit ? gameElements : undefined}
                    onDismiss={() => setPendingReaction(null)}
                  />
                )}

                {/* Main content area */}
                <div
                  ref={attachHudSurface}
                  data-chat-resource-drop-surface
                  className={cn("relative flex min-h-0 flex-1 flex-col overflow-hidden", experienceSurfaceClass)}
                >
                  {dungeonShown && (
                    <Suspense fallback={null}>
                      <DungeonMapView
                        chatId={activeChatId}
                        turnKey={narrationTurnKey(latestAssistantMsg)}
                        canWalk={!isStreaming && narrationDone && sessionInteractive}
                        onLeft={() => undefined}
                        hour={typeof gameTimeMeta?.hour === "number" ? normalizeGameHour(gameTimeMeta.hour) : undefined}
                        dungeonLooks={mapPackQuery.data?.dungeons}
                        onCaught={() => startCombatGeneration(true)}
                      />
                    </Suspense>
                  )}
                  {overworldShown &&
                    gameWorld &&
                    (() => {
                      const view = {
                        chatId: activeChatId,
                        game: gameWorld,
                        turnKey: narrationTurnKey(latestAssistantMsg),
                        time: gameTimeMeta
                          ? {
                              day: normalizeGameDay(gameTimeMeta.day),
                              hour: normalizeGameHour(gameTimeMeta.hour),
                              minute: normalizeGameMinute(gameTimeMeta.minute),
                            }
                          : null,
                        clockRunning: !isStreaming && narrationDone && sessionInteractive,
                        canWalk: !isStreaming && narrationDone && sessionInteractive,
                        family: artFamily,
                        tilePack: mapPackTiles,
                        handleRef: overworldClockRef,
                      };
                      return (
                        <Suspense fallback={null}>
                          {townShown ? (
                            <TownView {...view} onLeave={() => setWorldView("overworld")} />
                          ) : (
                            <WorldOverworld {...view} onEnterTown={() => setWorldView("town")} />
                          )}
                        </Suspense>
                      );
                    })()}
                  {/* Main mount. pointer-events-none lets clicks fall through empty regions to the
                    narration underneath; the package sets pointer-events-auto on its own chrome. */}
                  {experienceSurfaceActive && experienceDrawsOwnView ? (
                    <CapabilityElement
                      packageId={experienceSurfaceId}
                      view="surface"
                      capabilityProps={experienceSurfaceProps}
                      className="pointer-events-none absolute inset-0 z-30"
                    />
                  ) : null}

                  {/* Top-left: Map + Party portraits side by side, clear of a phone's row of control bubbles */}
                  <div
                    data-game-float="map-and-party"
                    data-mari-part="game-hud"
                    className={cn(
                      // On a phone it stops short of the control-button rows in the right half of the chat. On an
                      // ultrawide screen it keeps to a 90rem play area around the narration, as the widget rails do,
                      // instead of the far corner (QC panel 6, p11-08, p8-13).
                      "pointer-events-auto absolute left-[max(0.75rem,calc(50%-45rem))] right-[calc(50%+1.625rem)] z-20 flex min-w-0 items-start gap-2 md:right-auto",
                      gameRuleset?.status === "ok" &&
                        gameRuleset.definition.clocks &&
                        Boolean(gameSnapshot?.rulesetClocks?.length) &&
                        "flex-wrap md:flex-nowrap",
                      combatOwnsTopChrome
                        ? "top-[calc(var(--tactical-chrome-height,3rem)+0.5rem)]"
                        : topOverlayOffsetClass,
                      replayActive && "hidden",
                      // The package draws its own header and party bar, so the built-in ones would collide.
                      // Gated on ownership rather than the mount, so they do not flash while the package
                      // is still being resolved.
                      experienceOwnsGame && "hidden",
                    )}
                  >
                    {/* Inline minimap from a tablet held upright up (720px): there the stage is tall and was left
                        empty, with the map only in landscape (tablet panel p8-14). Phones keep it in the Map tab. */}
                    {/* Not while the game pane shows its Map tab: the same map twice (panel p10-11). */}
                    <div className={cn("hidden", !(overhaulActive && gamePaneShowsMap) && "min-[720px]:block")}>
                      <GameMapPanel
                        map={viewedMap}
                        maps={availableMaps}
                        activeMapId={activeMapId}
                        viewedMapId={effectiveViewedMapId}
                        onViewedMapChange={handleViewedMapChange}
                        onMove={handleMapMove}
                        selectedPosition={viewedMapIsActive ? (pendingMapMove?.position ?? null) : null}
                        onGenerateMap={handleGenerateMap}
                        generateMapDisabled={isStreaming || !sessionInteractive}
                        disabled={isStreaming || !narrationDone || !sessionInteractive}
                        gameState={gameState}
                        timeOfDay={gameSnapshot?.time ?? metaTime ?? null}
                        day={currentGameDay}
                        onDayChange={handleGameDayChange}
                        onTimeChange={handleGameTimeChange}
                        spatialContext={activeSpatialContext}
                        spatialContextLoading={activeSpatialContextLoading}
                        chatId={activeChatId}
                        constraintsRef={hudSurfaceRef}
                        inFight={combatUiActive}
                      />
                    </div>

                    {gameRuleset?.status === "ok" &&
                      gameRuleset.definition.clocks &&
                      Boolean(gameSnapshot?.rulesetClocks?.length) && (
                        <div className="order-last w-full md:order-none md:w-48">
                          <GameProgressClocks clocks={gameSnapshot?.rulesetClocks ?? []} />
                        </div>
                      )}

                    {gameRuleset?.status === "ok" && gameRuleset.definition.party && (
                      <div className="order-last w-full md:order-none md:w-64">
                        <Suspense fallback={null}>
                          <GameRulesetPartySheet
                            definition={gameRuleset.definition}
                            stored={chatMeta.gamePartySheet}
                            live={gameSnapshot?.rulesetLive?.[RULESET_PARTY_KEY]}
                            chatId={activeChatId}
                            revision={
                              typeof chatMeta.gamePartySheetRevision === "number" ? chatMeta.gamePartySheetRevision : 0
                            }
                            memberBuilds={partySheetMemberBuilds}
                          />
                        </Suspense>
                      </div>
                    )}
                  </div>

                  {/* Dynamic weather effects from tracked game state */}
                  {!replayActive &&
                    weatherEffectsEnabled &&
                    (gameSnapshot?.weather || gameSnapshot?.time || metaTime) && (
                      <div className="pointer-events-none absolute inset-0 z-[1]">
                        <Suspense fallback={null}>
                          <WeatherEffects
                            weather={gameSnapshot?.weather ?? null}
                            timeOfDay={heldHour ?? gameSnapshot?.time ?? metaTime ?? null}
                            showCelestial={false}
                            shelter={gameSceneShelter}
                            paintedWeather={gamePaintedWeather}
                            paintedTime={gamePaintedTime}
                            windowMask={gameWindowMask}
                            paused={isStreaming || scenePreparing || sceneAnalysis.isPending || agentsProcessing}
                          />
                        </Suspense>
                      </div>
                    )}

                  {!replayActive && sidecarStartupFailed && (
                    <div className="pointer-events-auto absolute top-4 left-1/2 z-30 w-[min(92vw,42rem)] -translate-x-1/2">
                      <div
                        data-game-section="scene-alert"
                        className={cn(
                          GAME_SECTION_CLASS,
                          "rounded-xl border border-amber-500/20 bg-black/80 px-4 py-3 shadow-lg backdrop-blur-sm",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-400" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-amber-200">
                              {localizeUi("ui.game.gamesurfacecomponent.localSceneHelperFailedToStart")}
                            </div>
                            <div className="mt-1 text-[0.6875rem] leading-relaxed text-white/70">
                              {localizeUi("ui.game.gamesurfacecomponent.marinaraWillKeepTheGameRunningWithoutTheLocal")}
                              {sidecarFailedRuntimeVariant &&
                                ` Runtime: ${sidecarFailedRuntimeVariant.replace(/-/g, " ")}.`}
                              {sidecarStartupError
                                ? localizeUi("ui.game.gamesurfacecomponent.value1", { value1: sidecarStartupError })
                                : ""}
                            </div>
                            <div className="mt-1 text-[0.6875rem] leading-relaxed text-white/55">
                              {localizeUi("ui.game.gamesurfacecomponent.openLocalAiModelToRetryStartupSwitchModels")}
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              void refreshSidecarStatus();
                              openSidecarModal(true);
                            }}
                            className="rounded-lg bg-white/10 px-3 py-1.5 text-[0.6875rem] font-medium text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                          >
                            {localizeUi("ui.game.gamesurfacecomponent.openLocalAiModel")}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Image generation failed — retry banner */}
                  {!replayActive && assetGenerationFailed && pendingAssetGeneration && (
                    <div className="pointer-events-auto absolute bottom-32 left-1/2 z-30 w-max max-w-[calc(100%-2rem)] -translate-x-1/2">
                      <div
                        data-game-section="scene-retry"
                        className={cn(
                          GAME_SECTION_CLASS,
                          "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-black/80 px-4 py-2.5 shadow-lg backdrop-blur-sm",
                        )}
                      >
                        <AlertTriangle size={14} className="shrink-0 text-amber-400" />
                        <span className="min-w-[12rem] max-w-xs flex-1 text-xs text-white/70">
                          {assetGenerationFailure?.message ??
                            localizeUi("ui.game.gamesurfacecomponent.imageGenerationFailed")}
                        </span>
                        {assetGenerationFailure?.openSetting && (
                          <button
                            onClick={assetGenerationFailure.openSetting}
                            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                          >
                            <Settings2 size={12} />
                            {assetGenerationFailure.openLabel ?? localizeUi("errors.openSetting")}
                          </button>
                        )}
                        <button
                          onClick={() => retryAssetGeneration()}
                          className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                        >
                          <RefreshCw size={12} />
                          {localizeUi("ui.game.gamesurfacecomponent.retry")}
                        </button>
                        <button
                          onClick={() => {
                            setAssetGenerationFailed(false);
                            setPendingAssetGeneration(null);
                            setAssetGenerationBlocksScene(false);
                          }}
                          className="text-white/40 transition-colors hover:text-white/70"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Scene analysis failed — retry banner (only when narration is still blocked) */}
                  {!replayActive && sceneAnalysisFailed && introPresented && (
                    <div className="pointer-events-auto absolute bottom-32 left-1/2 z-30 -translate-x-1/2">
                      <div
                        data-game-section="scene-retry"
                        className={cn(
                          GAME_SECTION_CLASS,
                          "flex items-center gap-3 rounded-xl bg-black/80 px-4 py-2.5 shadow-lg backdrop-blur-sm",
                        )}
                      >
                        <AlertTriangle size={14} className="shrink-0 text-amber-400" />
                        <span className="text-xs text-white/70">
                          {localizeUi("ui.game.gamesurfacecomponent.sceneAnalysisFailed")}
                        </span>
                        <button
                          onClick={() => retrySceneAnalysis()}
                          className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                        >
                          <RefreshCw size={12} />
                          {localizeUi("ui.game.gamesurfacecomponent.retry")}
                        </button>
                        <button
                          onClick={() => setSceneAnalysisFailed(false)}
                          className="text-white/40 transition-colors hover:text-white/70"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Game content — Combat UI / GameTravelView / Narration */}
                  {(() => {
                    const visibleChoices =
                      narrationDone && !roomTurnBlocked && !activeExperienceChrome?.providesChoices
                        ? activeChoices || lateChoices
                          ? [...(activeChoices ?? []), ...(lateChoices ?? [])]
                          : null
                        : null;

                    // Mobile widget slot — rendered inside GameNarration to sit above the narration box
                    const mobileWidgetSlot =
                      !combatUiActive &&
                      !experienceOwnsGame &&
                      hudWidgets.length > 0 &&
                      !(compactHudWidgets && visibleChoices) ? (
                        <div
                          data-component="GameSurface.MobileWidgetTray"
                          className={cn(
                            "pointer-events-auto mb-2 flex items-end justify-between",
                            !compactHudWidgets && "md:hidden",
                          )}
                        >
                          <MobileWidgetPanel widgets={normalizedWidgets} position="hud_left" chatId={activeChatId} />
                          <MobileWidgetPanel widgets={normalizedWidgets} position="hud_right" chatId={activeChatId} />
                        </div>
                      ) : undefined;

                    // Choice cards slot — rendered inside GameNarration above the narration box.
                    // An experience that declares `providesChoices` is checked FIRST: it offers the turn's
                    // choices through its own menu, so the Classic cards would double up, and letting them
                    // win would unmount the anchor its menu is portaled into.
                    const choicesSlot = visibleChoices ? (
                      compactHudWidgets && !combatUiActive && !experienceOwnsGame && hudWidgets.length > 0 ? (
                        <div
                          data-component="GameSurface.MobileChoiceStage"
                          className={cn(
                            "pointer-events-auto mb-2 flex min-h-0 w-full shrink items-stretch gap-1.5 overflow-hidden",
                            GAME_MOBILE_CHOICE_STAGE_HEIGHT,
                          )}
                        >
                          <div
                            data-component="GameSurface.MobileWidgetRailLeft"
                            className="relative z-10 flex shrink-0 items-center"
                          >
                            <MobileWidgetPanel widgets={normalizedWidgets} position="hud_left" chatId={activeChatId} />
                          </div>
                          <div
                            data-component="GameSurface.MobileChoiceStack"
                            className="flex min-h-0 min-w-0 flex-1 overflow-hidden"
                          >
                            <GameChoiceCards
                              choices={visibleChoices}
                              onSelect={handleChoiceSelect}
                              onDismiss={handleDismissChoices}
                              disabled={isStreaming || !sessionInteractive}
                            />
                          </div>
                          <div
                            data-component="GameSurface.MobileWidgetRailRight"
                            className="relative z-10 flex shrink-0 items-center"
                          >
                            <MobileWidgetPanel widgets={normalizedWidgets} position="hud_right" chatId={activeChatId} />
                          </div>
                        </div>
                      ) : (
                        <div
                          data-component="GameSurface.MobileChoiceStack"
                          className={cn(
                            "pointer-events-auto mb-2 flex min-h-0 w-full shrink justify-center overflow-hidden md:max-h-[min(52dvh,32rem)]",
                            GAME_MOBILE_CHOICE_STAGE_HEIGHT,
                          )}
                        >
                          <GameChoiceCards
                            choices={visibleChoices}
                            onSelect={handleChoiceSelect}
                            onDismiss={handleDismissChoices}
                            disabled={isStreaming || !sessionInteractive}
                          />
                        </div>
                      )
                    ) : // An in-flow anchor the experience portals its own choice menu into, so it lands
                    // where the Classic cards go instead of floating over the narration. Collapses to zero
                    // height when empty; Classic never takes this branch.
                    experienceSurfaceActive && narrationDone ? (
                      <div
                        data-component="GameSurface.ExperienceChoiceSlot"
                        ref={setExperienceChoiceSlotEl}
                        className={cn(
                          // Mirrors the Classic choice wrapper, so a tall menu scrolls instead of overflowing.
                          "pointer-events-auto mb-2 flex min-h-0 w-full shrink justify-center overflow-hidden md:max-h-[min(52dvh,32rem)]",
                          GAME_MOBILE_CHOICE_STAGE_HEIGHT,
                        )}
                      />
                    ) : undefined;

                    const skillCheckSlot =
                      !diceRollResult && pendingSkillChecks[0] ? (
                        <GameSkillCheckResult
                          result={pendingSkillChecks[0]}
                          onDismiss={() => setPendingSkillChecks((pending) => pending.slice(1))}
                        />
                      ) : undefined;

                    const diceResultSlot = diceRollResult ? (
                      <GameDiceResult result={diceRollResult} onDismiss={handleDismissDice} />
                    ) : undefined;

                    if (replaySessionNumber != null) {
                      return (
                        <Suspense
                          fallback={
                            <div className="flex h-full flex-1 items-center justify-center text-sm text-white/70">
                              <Spinner size="md" className="mr-2" />
                              {localizeUi("ui.game.gamesurfacecomponent.loadingReplay")}
                            </div>
                          }
                        >
                          <GameSessionReplay
                            gameId={activeGameMetaId}
                            sessionNumber={replaySessionNumber}
                            characterMap={characterMap}
                            activeCharacterIds={characterIds}
                            personaInfo={effectivePersonaInfo}
                            spriteMap={spriteMap}
                            linkedSpriteMap={linkedSpriteMap}
                            speakerAvatarMap={librarySpeakerAvatars}
                            gameVoiceVolume={effectiveGameVoiceVolume}
                            directionsActive={directionsPlaying}
                            assetMap={scopedAssetMap}
                            useMusicDjPlayerMusic={useMusicDjPlayerMusic}
                            onActiveSpeakerChange={handleActiveSpeakerChange}
                            onBackgroundChange={setReplayBackgroundTag}
                            onPlayDirections={playDirections}
                            onMessagesLoaded={setReplaySpriteMessages}
                            onExit={handleExitSessionReplay}
                          />
                        </Suspense>
                      );
                    }

                    if (combatUiActive) {
                      const combatControlsSlot = (
                        <>
                          <button
                            type="button"
                            onClick={() => setCombatLogsOpen(true)}
                            className="mari-chat-style-control mari-game-scene-control flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/65 px-3 py-1.5 text-xs font-semibold text-white/80 shadow-lg backdrop-blur-md transition-colors hover:bg-black/80 hover:text-white"
                            title={localizeUi("ui.game.gamesurfacecomponent.openCombatLogs")}
                          >
                            <ScrollText size={13} />
                            {localizeUi("ui.game.gamesurfacecomponent.logs")}
                          </button>
                          <button
                            type="button"
                            onClick={handleReturnToPreCombatTurn}
                            disabled={hostedRoom || !latestAssistantMsg?.id}
                            className="mari-chat-style-control mari-game-scene-control mari-game-scene-control--amber flex items-center gap-1.5 rounded-lg border border-[var(--marinara-app-accent-static)]/25 bg-[var(--marinara-app-accent-static)]/20 px-3 py-1.5 text-xs font-semibold text-[var(--marinara-app-accent-static)] shadow-lg backdrop-blur-md transition-colors hover:bg-[var(--marinara-app-accent-static)]/30 disabled:opacity-50"
                            title={localizeUi("ui.game.gamesurfacecomponent.exitCombatAndRemoveTheTurnThatStartedIt")}
                          >
                            <RotateCcw size={13} />
                            {localizeUi("ui.game.gamesurfacecomponent.previousTurn")}
                          </button>
                        </>
                      );

                      const directedCombatStyle = rulesetFightDefinition
                        ? ("ruleset" as const)
                        : isBattleStyle(effectiveCombatStyle)
                          ? effectiveCombatStyle
                          : null;
                      const combatSurfaceContext: CombatSurfaceContext = {
                        chatId: activeChatId,
                        anchorMessageId: combatStartMessageId,
                        party: combatParty,
                        enemies: combatEnemies,
                        setupConfig: combatSetupConfig,
                        chatMeta,
                        scene: {
                          environment: combatSceneMeta?.environmentType ?? null,
                          formation: combatSceneMeta?.formation ?? null,
                          battlefield: combatSceneMeta?.battlefield ?? null,
                          battlefieldError: combatSceneMeta?.battlefieldError ?? null,
                          tileWords: gameKit?.tiles,
                        },
                        elements: gameKit ? gameElements : undefined,
                        inventoryItems: fightInventoryLines,
                        itemEffects: fightItemEffects,
                        mechanics: combatMechanics,
                        dialogue: {
                          lines: combatDialogueLines,
                          cues: combatDialogueCues,
                          voicedSpeakerNames: voicedCombatSpeakerNames,
                          voiceVolume: effectiveGameVoiceVolume,
                        },
                        portraits: partyFightPictures,
                        story: latestNarrationText,
                        isStreaming,
                        controlsSlot: combatControlsSlot,
                        onCombatEnd: handleCombatEnd,
                        onInventoryItemUsed: handleUseCombatInventoryItem,
                        onCombatantsChange: handleCombatantsChange,
                        onOpenInventory: () => setInventoryOpen(true),
                        onCustomInstruction: handleCombatCustomInstruction,
                        onSpriteSuggestionChange: setCombatSpriteSuggestion,
                        onBattlefieldReady: handleTacticalBattlefieldReady,
                      };

                      return (
                        <CombatNarrationFrame
                          chatId={activeChatId}
                          mode={readCombatNarrationMode(chatMeta.gameCombatNarration)}
                          className="relative h-full min-h-0"
                        >
                          <Suspense
                            fallback={
                              <div className="flex h-full items-center justify-center text-sm text-white/70">
                                {localizeUi("ui.game.gamesurfacecomponent.loadingCombat")}
                              </div>
                            }
                          >
                            {/* The director runs the built-in styles and a ruleset's own fights; a registered
                                style draws its battle itself. */}
                            {combatSetupConfig?.combatDirector && combatStartMessageId && fightWaitsOnRules ? (
                              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/80">
                                {fightWaitsOnRules === "loading" ? (
                                  <p>{localizeUi("ui.game.gamesurfacecomponent.combatRulesLoading")}</p>
                                ) : (
                                  <>
                                    <p className="max-w-md">
                                      {/* Why, in words: a read that failed is not a ruleset that is missing,
                                          and the ruleset is named by its own name where one is installed. */}
                                      {localizeUi(
                                        gameRuleset.status === "unavailable" && gameRuleset.reason === "unreadable"
                                          ? "ui.game.gamesurfacecomponent.combatRulesUnreadable"
                                          : gameRuleset.status === "unavailable" && gameRuleset.reason === "older"
                                            ? "ui.game.gamesurfacecomponent.combatRulesOlder"
                                            : gameRuleset.status === "unavailable" && gameRuleset.name
                                              ? "ui.game.gamesurfacecomponent.combatRulesUnavailable"
                                              : "ui.game.gamesurfacecomponent.combatRulesMissing",
                                        {
                                          name: gameRuleset.status === "unavailable" ? (gameRuleset.name ?? "") : "",
                                          version:
                                            gameRuleset.status === "unavailable" ? (gameRuleset.ref?.version ?? 1) : 1,
                                        },
                                      )}
                                    </p>
                                    <div className="flex flex-wrap justify-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void queryClient.invalidateQueries({
                                            queryKey: capabilityPackageKeys.rulesets(),
                                          })
                                        }
                                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-amber-400"
                                      >
                                        {localizeUi("ui.game.gamesurfacecomponent.combatRulesRetry")}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setPlainFightChosen(fightKey)}
                                        className="rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/70 hover:bg-white/15"
                                      >
                                        {localizeUi("ui.game.gamesurfacecomponent.combatRulesWithout")}
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            ) : combatSetupConfig?.combatDirector &&
                              combatStartMessageId &&
                              combatParty &&
                              combatEnemies &&
                              directedCombatStyle ? (
                              <DirectedCombatUI
                                key={`${activeChatId}:${combatStartMessageId}`}
                                chatId={activeChatId}
                                anchor={combatStartMessageId}
                                roomTurn={roomId && roomRoundId ? { roomId, roundId: roomRoundId } : undefined}
                                style={directedCombatStyle}
                                rulesetDefinition={rulesetFightDefinition ?? undefined}
                                positioned={rulesetFightPositioned}
                                battlefield={combatSceneMeta?.battlefield ?? undefined}
                                party={combatParty}
                                enemies={combatEnemies}
                                inventoryItems={fightInventoryLines}
                                combatItemEffects={fightItemEffects}
                                combatMechanics={combatMechanics}
                                environment={combatSceneMeta?.environmentType ?? undefined}
                                environmentLike={
                                  gameKit?.scenes
                                    ? worldSceneLike(worldBattlefields(gameKit), combatSceneMeta?.environmentType)
                                    : undefined
                                }
                                tileWords={gameKit?.tiles}
                                formation={combatSceneMeta?.formation ?? undefined}
                                onCombatEnd={handleCombatEnd}
                                onInventoryItemUsed={handleUseCombatInventoryItem}
                                onCombatantsChange={handleCombatantsChange}
                              />
                            ) : (
                              combatStyleSurface.render(combatSurfaceContext)
                            )}
                          </Suspense>
                        </CombatNarrationFrame>
                      );
                    }
                    if (gameState === "travel_rest") {
                      return (
                        <GameTravelView>
                          <GameNarration
                            passThrough={overworldShown || dungeonShown}
                            messages={narrationMessages}
                            isStreaming={isStreaming}
                            characterMap={characterMap}
                            activeCharacterIds={characterIds}
                            personaInfo={effectivePersonaInfo}
                            spriteMap={spriteMap}
                            linkedSpriteMap={linkedSpriteMap}
                            speakerAvatarMap={librarySpeakerAvatars}
                            onActiveSpeakerChange={handleActiveSpeakerChange}
                            onSegmentEnter={handleSegmentEnter}
                            showUserMessages
                            partyDialogue={partyDialogue}
                            partyChatMessageId={partyChatMessageId}
                            scenePreparing={scenePreparing}
                            assetsGenerating={!!pendingAssetGeneration}
                            sceneAnalysisFailed={sceneAnalysisFailed}
                            onRetryScene={retrySceneAnalysis}
                            onSkipScene={skipSceneAnalysis}
                            generationFailed={generationFailed}
                            onRetryGeneration={hostedRoom ? undefined : retryGeneration}
                            onRetryTurn={hostedRoom ? undefined : handleRetryTurn}
                            hasStoredNarrationPosition={restoredNarrationState.hasStoredPosition}
                            restoredSegmentIndex={restoredSegmentIndex}
                            onSegmentChange={handleSegmentChange}
                            onNarrationComplete={handleNarrationComplete}
                            onReadable={handleReadable}
                            onNpcPortraitClick={handleNpcPortraitClick}
                            onNpcPortraitGenerate={handleNpcPortraitGenerate}
                            onNpcPortraitLoadError={handleNpcPortraitLoadError}
                            npcPortraitGenerationEnabled={gameImageGenerationEnabled}
                            generatingNpcPortraitNames={generatingNpcPortraitNames}
                            autoPlayBlocked={narrationAutoPlayBlocked || storyboardBackgroundAnimationPlaying}
                            voicePlaybackBlocked={narrationVoicePlaybackBlocked}
                            gameVoiceVolume={effectiveGameVoiceVolume}
                            directionsActive={directionsPlaying}
                            widgetSlot={mobileWidgetSlot}
                            choicesSlot={choicesSlot}
                            diceResultSlot={diceResultSlot}
                            skillCheckSlot={skillCheckSlot}
                            onOpenInventory={classicInventoryOpener}
                            inventoryCount={inventoryItems.length}
                            onOpenGamePaneTab={overhaulActive ? openGamePaneTab : undefined}
                            onRequestCombatStart={classicCombatStarter}
                            combatStarting={combatStarting}
                            combatGenerationFailed={combatGenerationFailedAtGate}
                            combatGenerationCutOff={combatGenerationCutOff}
                            combatGenerationReason={combatGenerationError}
                            onRetryCombatGeneration={retryCombatGeneration}
                            onDeleteMessage={onDeleteMessage}
                            onPeekPrompt={onPeekPrompt}
                            onBranchMessage={handleBranchMessage}
                            multiSelectMode={multiSelectMode}
                            selectedMessageIds={selectedMessageIds}
                            onDeleteSegment={handleDeleteSegment}
                            onEditMessage={handleEditMessage}
                            segmentEdits={segmentEdits}
                            segmentDeletes={segmentDeletes}
                            onEditSegment={handleEditSegment}
                            onInterruptRequest={hostedRoom ? undefined : handleInterruptRequest}
                            onInterruptCancel={handleInterruptCancel}
                            interruptPending={interruptPending}
                            interruptCommitted={interruptCommitted}
                            messageOffset={messageOffset}
                            onStepForward={handleStepForward}
                            onJumpToLatest={handleReturnToLatest}
                            onSetReviewOffset={setMessageOffset}
                            nextActionToken={nextActionToken}
                            onMaxNavOffsetChange={handleMaxNavOffsetChange}
                            // Read off activeExperienceChrome, never raw experienceChrome: the request
                            // has to evaporate when the experience is no longer the live surface.
                            requestsCollapsedNarration={activeExperienceChrome?.requestsCollapsedNarration}
                            inputSlot={
                              activeExperienceChrome?.providesPlayerInput ? undefined : (
                                <GameInput
                                  onSend={handleSendGameTurn}
                                  onRollDice={handleRollDice}
                                  hasPartyMembers={partyMembers.length > 0}
                                  pendingMoveLabel={pendingMapMove?.label ?? null}
                                  onClearPendingMove={() => setPendingMapMove(null)}
                                  disabled={
                                    gameInputGenerationBlocked ||
                                    sequentialGameMediaPending ||
                                    !sessionInteractive ||
                                    roomTurnBlocked
                                  }
                                  draftDisabled={!sessionInteractive}
                                  isStreaming={gameInputGenerationBlocked}
                                  inline
                                  draftKey={activeChatId}
                                  focusToken={gameInputFocusToken}
                                  sendToken={gameInputSendToken}
                                  onSendTokenUnsent={retryWithoutUnsentTurn}
                                  hostedRoom={hostedRoom}
                                  roomRoundId={roomRoundId}
                                  onIllustrate={hostedRoom ? undefined : handleManualSceneIllustration}
                                  spatialCapabilityEnabled={hierarchicalMapsActive}
                                  interruptMode={pendingInterruptMode}
                                  sessionConcluded={!sessionInteractive}
                                  onStartNewSession={handleStartNewSession}
                                  startNewSessionPending={startSessionLocked}
                                  dmMode={dmInputMode}
                                  onDmAssist={handleDmAssist}
                                  dmPartyNames={dmPartyNames}
                                  onDmNote={handleDmNote}
                                  onKeepDmFight={handleKeepDmFight}
                                  onOpenDmScreen={openDmScreen}
                                />
                              )
                            }
                          />
                        </GameTravelView>
                      );
                    }
                    return (
                      <GameNarration
                        passThrough={overworldShown || dungeonShown}
                        messages={narrationMessages}
                        isStreaming={isStreaming}
                        characterMap={characterMap}
                        activeCharacterIds={characterIds}
                        personaInfo={effectivePersonaInfo}
                        spriteMap={spriteMap}
                        linkedSpriteMap={linkedSpriteMap}
                        speakerAvatarMap={librarySpeakerAvatars}
                        onActiveSpeakerChange={handleActiveSpeakerChange}
                        onSegmentEnter={handleSegmentEnter}
                        showUserMessages
                        partyDialogue={partyDialogue}
                        partyChatMessageId={partyChatMessageId}
                        scenePreparing={scenePreparing}
                        assetsGenerating={!!pendingAssetGeneration}
                        sceneAnalysisFailed={sceneAnalysisFailed}
                        onRetryScene={retrySceneAnalysis}
                        onSkipScene={skipSceneAnalysis}
                        generationFailed={generationFailed}
                        onRetryGeneration={hostedRoom ? undefined : retryGeneration}
                        onRetryTurn={hostedRoom ? undefined : handleRetryTurn}
                        hasStoredNarrationPosition={restoredNarrationState.hasStoredPosition}
                        restoredSegmentIndex={restoredSegmentIndex}
                        onSegmentChange={handleSegmentChange}
                        onNarrationComplete={handleNarrationComplete}
                        onReadable={handleReadable}
                        onNpcPortraitClick={handleNpcPortraitClick}
                        onNpcPortraitGenerate={handleNpcPortraitGenerate}
                        onNpcPortraitLoadError={handleNpcPortraitLoadError}
                        npcPortraitGenerationEnabled={gameImageGenerationEnabled}
                        generatingNpcPortraitNames={generatingNpcPortraitNames}
                        autoPlayBlocked={narrationAutoPlayBlocked || storyboardBackgroundAnimationPlaying}
                        voicePlaybackBlocked={narrationVoicePlaybackBlocked}
                        gameVoiceVolume={effectiveGameVoiceVolume}
                        directionsActive={directionsPlaying}
                        widgetSlot={mobileWidgetSlot}
                        choicesSlot={choicesSlot}
                        diceResultSlot={diceResultSlot}
                        skillCheckSlot={skillCheckSlot}
                        onOpenInventory={classicInventoryOpener}
                        inventoryCount={inventoryItems.length}
                        onOpenGamePaneTab={overhaulActive ? openGamePaneTab : undefined}
                        onRequestCombatStart={classicCombatStarter}
                        combatStarting={combatStarting}
                        combatGenerationFailed={combatGenerationFailedAtGate}
                        combatGenerationCutOff={combatGenerationCutOff}
                        combatGenerationReason={combatGenerationError}
                        onRetryCombatGeneration={retryCombatGeneration}
                        onDeleteMessage={onDeleteMessage}
                        onPeekPrompt={onPeekPrompt}
                        onBranchMessage={handleBranchMessage}
                        multiSelectMode={multiSelectMode}
                        selectedMessageIds={selectedMessageIds}
                        onDeleteSegment={handleDeleteSegment}
                        onEditMessage={handleEditMessage}
                        segmentEdits={segmentEdits}
                        segmentDeletes={segmentDeletes}
                        onEditSegment={handleEditSegment}
                        onInterruptRequest={hostedRoom ? undefined : handleInterruptRequest}
                        onInterruptCancel={handleInterruptCancel}
                        interruptPending={interruptPending}
                        interruptCommitted={interruptCommitted}
                        messageOffset={messageOffset}
                        onStepForward={handleStepForward}
                        onJumpToLatest={handleReturnToLatest}
                        onSetReviewOffset={setMessageOffset}
                        nextActionToken={nextActionToken}
                        onMaxNavOffsetChange={handleMaxNavOffsetChange}
                        // Read off activeExperienceChrome, never raw experienceChrome: the request
                        // has to evaporate when the experience is no longer the live surface.
                        requestsCollapsedNarration={activeExperienceChrome?.requestsCollapsedNarration}
                        // Withheld while the experience drives the turn through its own menus. The
                        // declaration is dynamic, so the input returns when it has no action to offer.
                        inputSlot={
                          activeExperienceChrome?.providesPlayerInput ? undefined : (
                            <GameInput
                              onSend={handleSendGameTurn}
                              onRollDice={handleRollDice}
                              hasPartyMembers={partyMembers.length > 0}
                              pendingMoveLabel={pendingMapMove?.label ?? null}
                              onClearPendingMove={() => setPendingMapMove(null)}
                              disabled={
                                gameInputGenerationBlocked ||
                                sequentialGameMediaPending ||
                                !sessionInteractive ||
                                roomTurnBlocked
                              }
                              draftDisabled={!sessionInteractive}
                              isStreaming={gameInputGenerationBlocked}
                              inline
                              draftKey={activeChatId}
                              focusToken={gameInputFocusToken}
                              sendToken={gameInputSendToken}
                              onSendTokenUnsent={retryWithoutUnsentTurn}
                              hostedRoom={hostedRoom}
                              roomRoundId={roomRoundId}
                              onIllustrate={hostedRoom ? undefined : handleManualSceneIllustration}
                              spatialCapabilityEnabled={hierarchicalMapsActive}
                              interruptMode={pendingInterruptMode}
                              sessionConcluded={!sessionInteractive}
                              onStartNewSession={handleStartNewSession}
                              startNewSessionPending={startSessionLocked}
                              dmMode={dmInputMode}
                              onDmAssist={handleDmAssist}
                              dmPartyNames={dmPartyNames}
                              onDmNote={handleDmNote}
                              onKeepDmFight={handleKeepDmFight}
                              onOpenDmScreen={openDmScreen}
                            />
                          )
                        }
                      />
                    );
                  })()}

                  {!replayActive && renderStoryboardInlineViewer()}

                  {/* QTE overlay — absolute, centered */}
                  {!replayActive && activeQte && sessionInteractive && !roomTurnBlocked && (
                    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center">
                      {activeQte.answer ? (
                        <div
                          data-game-section="qte"
                          className={cn(
                            GAME_SECTION_CLASS,
                            "flex max-w-full flex-wrap items-center justify-center gap-3 rounded-lg bg-[var(--card)] p-4 text-[var(--foreground)]",
                          )}
                        >
                          <span className="break-words text-sm">{activeQte.answer.label}</span>
                          <button
                            type="button"
                            onClick={() => void sendQteResult()}
                            className="rounded-xl border border-[var(--marinara-app-accent-static)]/50 bg-[var(--marinara-app-accent-static)]/15 px-6 py-3 text-sm font-bold hover:bg-[var(--marinara-app-accent-static)]/25"
                          >
                            {t("game.toolbar.retryTurn")}
                          </button>
                          <button
                            type="button"
                            className="p-2"
                            onClick={handleDismissQte}
                            aria-label={localizeUi("ui.game.gameqteoverlay.closeQuickTimeEvent")}
                          >
                            <X size="1rem" />
                          </button>
                        </div>
                      ) : (
                        <GameQteOverlay
                          immediate={hostedRoom}
                          actions={activeQte.actions.map((a) => ({ label: a }))}
                          timerSeconds={activeQte.timer}
                          deadline={activeQte.deadline}
                          onSelect={handleQteSelect}
                          onTimeout={handleQteTimeout}
                          onDismiss={handleDismissQte}
                        />
                      )}
                    </div>
                  )}

                  {combatLogsOpen && (
                    <div
                      className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
                      {...combatLogsBackdropDismiss}
                    >
                      <div
                        data-game-section="combat-logs"
                        className={cn(
                          GAME_SECTION_CLASS,
                          "flex max-h-[82vh] w-full max-w-2xl flex-col rounded-xl border border-white/15 bg-[var(--card)] shadow-2xl",
                        )}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <ScrollText size={16} className="text-[var(--muted-foreground)]" />
                            <span className="text-sm font-semibold text-[var(--foreground)]">
                              {localizeUi("ui.game.gamesurfacecomponent.combatLogs")}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setCombatLogsOpen(false)}
                            className="flex items-center justify-center rounded-lg p-1 touch:h-11 touch:w-11 text-[var(--muted-foreground)] transition-colors hover:bg-zinc-800/80 hover:text-[var(--foreground)]"
                            title={localizeUi("ui.game.gamesurfacecomponent.closeLogs")}
                          >
                            <X size={16} />
                          </button>
                        </div>
                        <div
                          className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
                          ref={(el) => {
                            if (el && !combatLogScrolledRef.current) {
                              combatLogScrolledRef.current = true;
                              requestAnimationFrame(() => {
                                el.scrollTop = el.scrollHeight;
                              });
                            }
                          }}
                        >
                          {combatLogEntries.length === 0 ? (
                            <p className="text-sm text-[var(--muted-foreground)]">
                              {localizeUi("ui.game.gamesurfacecomponent.noLogsYet")}
                            </p>
                          ) : (
                            <>
                              {hiddenCombatLogCount > 0 && (
                                <div className="flex justify-center pb-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      combatLogScrolledRef.current = true;
                                      setCombatLogVisibleCount((current) =>
                                        Math.min(combatLogEntries.length, current + combatLogPageSize),
                                      );
                                    }}
                                    className={HISTORY_PAGER_BUTTON_CLASS}
                                  >
                                    {localizeUi("ui.game.gamesurfacecomponent.showMoreOlderLogs")}
                                    {hiddenCombatLogCount})
                                  </button>
                                </div>
                              )}
                              {visibleCombatLogEntries.map((entry) => {
                                const label =
                                  entry.role === "user"
                                    ? personaInfo?.name || t("ui.game.gamesurfacecomponent.speakerYou")
                                    : entry.role === "assistant" || entry.role === "narrator"
                                      ? t("ui.modes.gameMasterShort")
                                      : t("ui.game.gamesurfacecomponent.speakerSystem");
                                return (
                                  <div
                                    key={entry.id}
                                    className="rounded-lg border border-white/10 bg-black/25 px-3 py-2"
                                  >
                                    <div className="mb-1 text-[0.65rem] font-semibold uppercase tracking-wide text-white/45">
                                      {label}
                                    </div>
                                    <div
                                      className="whitespace-pre-wrap break-words text-xs leading-relaxed text-white/80"
                                      dangerouslySetInnerHTML={{ __html: formatNarration(entry.content, false) }}
                                    />
                                  </div>
                                );
                              })}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <PinnedImageOverlay activeChatId={activeChatId} />

                {/* Inventory overlay (the old layout; the new one shows it in the game pane) */}
                {overhaulActive ? null : renderInventory(false)}

                {/* Readable document display (Notes / Books) */}
                {activeReadable && (
                  <GameReadableDisplay
                    type={activeReadable.type}
                    content={activeReadable.content}
                    onClose={() => {
                      const next = readableQueueRef.current.shift();
                      setActiveReadable(next ?? null);
                    }}
                  />
                )}

                {inventoryNotifications.length > 0 && (
                  <div className="pointer-events-none absolute left-1/2 top-20 z-40 -translate-x-1/2 flex flex-col gap-1">
                    {inventoryNotifications.map((n, i) => (
                      <div
                        key={i}
                        className={cn(
                          "animate-in fade-in-0 slide-in-from-bottom-2 rounded-lg border px-4 py-2 text-sm font-semibold shadow-lg backdrop-blur-sm",
                          n.gain
                            ? "border-emerald-400/30 bg-emerald-900/80 text-emerald-200"
                            : "border-red-400/30 bg-red-900/80 text-red-200",
                        )}
                      >
                        {n.text}
                      </div>
                    ))}
                  </div>
                )}

                {/* The story's clocks (Capability API 1.342): small dials the player watches fill. */}
                {!replayActive && !combatUiActive && !experienceOwnsGame && storyClocks.length > 0 && (
                  <div className="pointer-events-none absolute left-3 top-14 z-30 max-w-[70%]">
                    <StoryClockStrip clocks={storyClocks} />
                  </div>
                )}

                {/* HUD Widgets - Left & Right, tops aligned */}
                {/* Hidden while the package owns the game — it draws its own HUD. */}
                {!replayActive &&
                  !combatUiActive &&
                  !experienceOwnsGame &&
                  hudWidgets.length > 0 &&
                  !compactHudWidgets && (
                    <>
                      {/* Desktop: full widget cards */}
                      {/* Within a 90rem play area: on an ultrawide screen they sat ~2400 px apart in its far corners. */}
                      <div className="pointer-events-none absolute inset-x-[max(0.75rem,calc(50%-45rem))] bottom-24 z-30 hidden items-end justify-between md:flex">
                        <div className="w-44" data-game-widget-rail="left">
                          <GameWidgetPanel
                            widgets={normalizedWidgets}
                            position="hud_left"
                            chatId={activeChatId}
                            constraintsRef={hudSurfaceRef}
                          />
                        </div>
                        <div className="w-44" data-game-widget-rail="right">
                          <GameWidgetPanel
                            widgets={normalizedWidgets}
                            position="hud_right"
                            chatId={activeChatId}
                            constraintsRef={hudSurfaceRef}
                          />
                        </div>
                      </div>
                    </>
                  )}
              </div>
            </div>
          </DirectionEngine>
        </GameTransitionManager>

        {characterSheetOpen && characterSheetCharId && partyCards[characterSheetCharId] && (
          <Suspense fallback={null}>
            <GameCharacterSheet
              key={`${activeChatId}:${characterSheetCharId}`}
              sheetBase={sheetBase}
              card={partyCards[characterSheetCharId]}
              onClose={closeCharacterSheet}
              onRegenerate={async () => {
                const result = await regenerateCharacterSheet.mutateAsync({
                  chatId: activeChatId,
                  characterId: characterSheetCharId,
                  characterName: partyCards[characterSheetCharId].title,
                  debugMode: useUIStore.getState().debugMode,
                });
                return result.gameCard;
              }}
              isRegenerating={regenerateCharacterSheet.isPending}
              onSave={(gameCard, base) =>
                handleSaveCharacterSheet(partyCards[characterSheetCharId].title, gameCard, base)
              }
              onAvatarSelect={(file) =>
                handlePartyPortraitUpload(characterSheetCharId, partyCards[characterSheetCharId].title, file)
              }
              ruleset={characterSheetRuleset}
              rulesetPinned={gameRuleset.status !== "none"}
              {...((chatMeta.gameSetupConfig as { marinaraClasses?: boolean } | undefined)?.marinaraClasses === true &&
              gameRuleset.status === "none" &&
              activeChatId
                ? {
                    marinara: {
                      chatId: activeChatId,
                      stored: findStoredGameCard(partyCards[characterSheetCharId].title).cards[
                        findStoredGameCard(partyCards[characterSheetCharId].title).index
                      ]?.marinara,
                    },
                  }
                : {})}
            />
          </Suspense>
        )}

        {imagePromptReviewModal}

        <Modal
          footer={
            <button onClick={closeInterruptModal} className={SHEET_BUTTON_SECONDARY}>
              {localizeUi("chat.delete.dialog.cancel")}
            </button>
          }
          closeButtonClassName="max-sm:hidden"
          open={interruptModalOpen}
          pullToClose={false}
          onClose={closeInterruptModal}
          title={localizeUi("ui.game.gamesurfacecomponent.attemptToInterrupt")}
          width="max-w-md"
          panelClassName={GAME_DIALOG_CLASS}
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15">
                <AlertTriangle size="1.125rem" className="text-red-300" />
              </div>
              <p className="text-sm text-[var(--muted-foreground)]">
                {localizeUi("ui.game.gamesurfacecomponent.interruptChoices")}
              </p>
            </div>

            <div className={SHEET_CHOICE_GROUP_CLASS}>
              <button
                onClick={() => confirmInterrupt("force")}
                className={`${SHEET_CHOICE_ROW_CLASS} font-semibold`}
                style={{ color: "#20C20E" }}
                title={localizeUi("ui.game.gamesurfacecomponent.cutInWithoutTellingTheGmItWasAn")}
              >
                {localizeUi("ui.game.gamesurfacecomponent.forceInterrupt")}
              </button>
              <button
                onClick={() => confirmInterrupt("risky")}
                className={`${SHEET_CHOICE_ROW_CLASS} font-semibold text-[var(--marinara-app-accent-static)]`}
                title={localizeUi("ui.game.gamesurfacecomponent.attemptAnInFictionInterruptionOutcomesCanFail")}
              >
                {localizeUi("ui.game.gamesurfacecomponent.tryToInterrupt")}
              </button>
            </div>
          </div>
        </Modal>

        <Modal
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  closeStoryEnding();
                  handleRequestEndSession();
                }}
                className={SHEET_BUTTON_PRIMARY}
              >
                {localizeUi("ui.game.storyEnding.endSession")}
              </button>
              <button type="button" onClick={closeStoryEnding} className={SHEET_BUTTON_QUIET}>
                {localizeUi("ui.game.storyEnding.keepReading")}
              </button>
            </>
          }
          closeButtonClassName="max-sm:hidden"
          open={
            storyEnding !== null &&
            storyEndingKey !== storyEndingClosed &&
            !storyEndingClosedBefore &&
            sessionStatus !== "concluded" &&
            !replayActive &&
            !confirmEndSessionOpen
          }
          onClose={closeStoryEnding}
          title={storyEnding?.title ?? ""}
          width="max-w-lg"
        >
          <div className="flex flex-col gap-4" data-story-ending="">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {localizeUi("ui.game.storyEnding.theEnd")}
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed">{storyEnding?.epilogue}</p>
          </div>
        </Modal>

        <Modal
          footer={
            <>
              <button
                onClick={handleConfirmEndSession}
                disabled={concludeSession.isPending}
                className={SHEET_BUTTON_DESTRUCTIVE}
              >
                {concludeSession.isPending
                  ? localizeUi("ui.game.gamesurfacecomponent.endingSession_06ef62f")
                  : localizeUi("ui.game.gamesurfacecomponent.endSession")}
              </button>
              <button
                onClick={handleCloseEndSessionDialog}
                disabled={concludeSession.isPending}
                className={SHEET_BUTTON_QUIET}
              >
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
            </>
          }
          closeButtonClassName="max-sm:hidden"
          closeDisabled={concludeSession.isPending}
          open={confirmEndSessionOpen}
          pullToClose={false}
          onClose={handleCloseEndSessionDialog}
          title={
            concludeSession.isPending
              ? localizeUi("ui.game.gamesurfacecomponent.endingSession")
              : localizeUi("ui.game.gamesurfacecomponent.endSession")
          }
          width="max-w-md"
          panelClassName={GAME_DIALOG_CLASS}
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--destructive)]/10">
                <AlertTriangle size="1.125rem" className="text-[var(--destructive)]" />
              </div>
              <p className="text-sm text-[var(--muted-foreground)]">
                {concludeSession.isPending
                  ? localizeUi("ui.game.gamesurfacecomponent.endingThisSessionAndGeneratingItsSummaryPleaseWait")
                  : localizeUi("ui.game.gamesurfacecomponent.areYouSureYouWantToEndThisSession")}
              </p>
            </div>

            {concludeSession.isError && !concludeSession.isPending && (
              <p className="rounded-lg border border-[var(--destructive)]/25 bg-[var(--destructive)]/10 px-3 py-2 text-xs text-[var(--destructive)]">
                {concludeSession.error.message || t("ui.game.gamesurfacecomponent.failedToEndTheSessionYouCanTry")}
              </p>
            )}

            {!concludeSession.isPending && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--foreground)]">
                  {localizeUi("ui.game.gamesurfacecomponent.whatDoYouWantToHappenInTheNext")}
                </span>
                <Textarea
                  value={nextSessionRequest}
                  onChange={(event) => setNextSessionRequest(event.target.value)}
                  rows={4}
                  maxLength={5000}
                  placeholder={localizeUi("ui.game.gamesurfacecomponent.leaveEmptyToLetTheGmSteerNaturally")}
                  className="resize-none"
                />
              </label>
            )}
          </div>
        </Modal>

        {widgetSessionPrepModal}

        <GameJsonRepairModal
          request={jsonRepairRequest}
          onClose={closeJsonRepair}
          onApplied={handleJsonRepairApplied}
          onRetry={retryJsonRepair}
        />

        {!introCinematicActive && !replayActive && !experienceOwnsGame && !boardFightOnScreen && !overhaulActive && (
          <MobileMapButton
            chatId={activeChatId}
            map={viewedMap}
            maps={availableMaps}
            activeMapId={activeMapId}
            viewedMapId={effectiveViewedMapId}
            onViewedMapChange={handleViewedMapChange}
            onMove={handleMapMove}
            selectedPosition={viewedMapIsActive ? (pendingMapMove?.position ?? null) : null}
            onGenerateMap={handleGenerateMap}
            generateMapDisabled={isStreaming || !sessionInteractive}
            disabled={isStreaming || !narrationDone || !sessionInteractive}
            gameState={gameState}
            timeOfDay={gameSnapshot?.time ?? metaTime ?? null}
            day={currentGameDay}
            onDayChange={handleGameDayChange}
            onTimeChange={handleGameTimeChange}
            spatialContext={activeSpatialContext}
            spatialContextLoading={activeSpatialContextLoading}
          />
        )}

        {!introCinematicActive && !replayActive && !experienceOwnsGame && !boardFightOnScreen && !overhaulActive && (
          <GamePartyBar
            key={activeChatId}
            partyMembers={partyMembers}
            partyCards={partyCards}
            onRemovePartyMember={handleRemovePartyMemberFromBar}
            removingPartyMemberId={removingPartyMemberId}
          />
        )}

        {overhaulActive && ovGameSettingsSlot && createPortal(renderOvGameSettings(), ovGameSettingsSlot)}

        {/* The top controls are windows that minimize to bubbles in a row at the top right (below the tactical
          combat bar while it shows). */}
        {!introCinematicActive && !replayActive && !boardFightOnScreen && (
          <>
            {!overhaulActive && (
              <>
                <ChatControlWindow
                  id={CHAT_CONTROL_WINDOW_IDS.gameControls}
                  title={t("chat.controls.gameControls")}
                  icon={
                    <Gamepad2
                      size={14}
                      className={sceneAnalysis.isPending || spotifyRetryPending ? "animate-pulse" : ""}
                    />
                  }
                  slot={4}
                  width={288}
                  height={220}
                  helpTarget="game-controls"
                >
                  <div className="flex flex-col gap-1 p-1.5">
                    {/* The overworld and the scene (worldgen W8): a game with a world switches between them. */}
                    {/* A dungeon, cave or station map the Game Master opened, and the scene. */}
                    {dungeonMapOpen && (
                      <button onClick={handleToggleDungeonView} className={GAME_ACTION_MENU_ITEM}>
                        {dungeonShown ? <Film size={13} /> : <MapIcon size={13} />}
                        <span>{dungeonShown ? t("game.dungeon.showScene") : t("game.dungeon.show")}</span>
                      </button>
                    )}
                    {gameWorld && !dungeonShown && (
                      <button onClick={handleToggleWorldView} className={GAME_ACTION_MENU_ITEM}>
                        {overworldShown ? <Film size={13} /> : <MapIcon size={13} />}
                        <span>{overworldShown ? t("game.overworld.showScene") : t("game.overworld.show")}</span>
                      </button>
                    )}
                    {renderStoryboardBackgroundControls() && (
                      <div className={cn("flex items-center gap-0.5 px-1 pb-1", CHAT_TOOLBAR_ICON_GAP_CLASS)}>
                        {renderStoryboardBackgroundControls()}
                      </div>
                    )}
                    {renderRetryItems()}
                    <button
                      onClick={() => useUIStore.getState().openModal("game-data-editor", { chatId: activeChatId })}
                      className={GAME_ACTION_MENU_ITEM}
                    >
                      <Braces size={13} />
                      <span>{t("game.toolbar.editGameData")}</span>
                    </button>
                    <button
                      onClick={() => useUIStore.getState().openModal("game-checkpoints", { chatId: activeChatId })}
                      className={GAME_ACTION_MENU_ITEM}
                    >
                      <History size={13} />
                      <span>{t("game.toolbar.checkpoints")}</span>
                    </button>
                  </div>
                </ChatControlWindow>
                <ChatControlWindow
                  id={CHAT_CONTROL_WINDOW_IDS.session}
                  title={t("game.toolbar.session")}
                  icon={<Feather size={14} />}
                  slot={3}
                  width={672}
                  height={640}
                  helpTarget="session"
                  scroll={false}
                >
                  {renderSessionPanel()}
                </ChatControlWindow>
                <ChatControlWindow
                  id={CHAT_CONTROL_WINDOW_IDS.volume}
                  title={t("game.toolbar.volume")}
                  icon={audioMuted || masterVolume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  slot={2}
                  width={280}
                  height={270}
                  helpTarget="volume"
                >
                  <GameVolumeMixer
                    audioMuted={audioMuted || masterVolume === 0}
                    masterVolume={masterVolume}
                    musicVolume={musicVolume}
                    sfxVolume={sfxVolume}
                    ttsVolume={ttsVolume}
                    ambientVolume={ambientVolume}
                    onMasterVolumeChange={handleMasterVolumeChange}
                    onMusicVolumeChange={(value) => handleChannelVolumeChange("musicVolume", setMusicVolume, value)}
                    onSfxVolumeChange={(value) => handleChannelVolumeChange("sfxVolume", setSfxVolume, value)}
                    onTtsVolumeChange={(value) => handleChannelVolumeChange("ttsVolume", setTtsVolume, value)}
                    onAmbientVolumeChange={(value) =>
                      handleChannelVolumeChange("ambientVolume", setAmbientVolume, value)
                    }
                    onToggleMute={handleToggleMute}
                    onAudioInteract={handleAudioInteract}
                  />
                </ChatControlWindow>
              </>
            )}
            <ChatControlWindow
              id={CHAT_CONTROL_WINDOW_IDS.assets}
              title={t("game.toolbar.assets")}
              icon={<Folder size={14} />}
              slot={1}
              width={864}
              height={640}
              helpTarget="assets"
              scroll={false}
            >
              {renderGameAssetsPanel()}
            </ChatControlWindow>
            {onSwitchChat ? (
              <ChatConnectedChatWindow name={connectedChatName} onSwitch={handleSwitchConnectedChat} />
            ) : null}
          </>
        )}
      </div>
      {dmScreenOpen &&
        dmScreen &&
        activeChatId &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex bg-black/60 p-0 backdrop-blur-sm sm:p-4 lg:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setDmScreenOpen(false);
            }}
          >
            <div
              ref={dmScreenRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={t("game.dm.screen.title")}
              className="mx-auto flex h-full w-full max-w-[1500px] flex-col overflow-hidden bg-[var(--background)] shadow-2xl outline-none ring-1 ring-[var(--border)] sm:rounded-2xl"
            >
              <GameDmScreen
                key={activeChatId}
                chatId={activeChatId}
                layout="full"
                screen={dmScreen}
                notes={typeof chatMeta.gameDmNotes === "string" ? chatMeta.gameDmNotes : ""}
                onClose={() => setDmScreenOpen(false)}
                onOpenSettings={openDmSettings}
              />
            </div>
          </div>,
          document.body,
        )}
    </ExperienceMapPackProviders>,
  );
}

export const GameSurface = memo(GameSurfaceComponent);

/** What an Experience's map pack brings the game's views: its creature art (1.344) and its people's
 *  walking looks (1.346). */
function ExperienceMapPackProviders({
  creatures,
  peopleSprites,
  iconPack,
  children,
}: {
  creatures: CreaturePack[];
  peopleSprites: ReadonlyMap<string, string>;
  iconPack: string | null;
  children: ReactNode;
}) {
  return (
    <ExperienceCreaturePacksContext.Provider value={creatures}>
      <ExperiencePeopleSpritesContext.Provider value={peopleSprites}>
        <CampaignIconPackContext.Provider value={iconPack}>{children}</CampaignIconPackContext.Provider>
      </ExperiencePeopleSpritesContext.Provider>
    </ExperienceCreaturePacksContext.Provider>
  );
}
