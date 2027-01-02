// One generation from the request to its last event (#10605): the chat's checks, the prompt, the agents, the reply
// and the work after it. routes/generate.routes.ts registers the routes and passes in the registries it shares.
import {
  type FoeRoll,
  narratedFoeDefense,
  narratedFoesText,
  type NarratedSave,
  tellFoeRolls,
} from "../game/narrated-foes.service.js";
import { withAskedBuy, withPaidCheckOnce } from "../game/asked-buys.js";
import { type ToldRound, writeToldRound } from "../game/narrated-round.service.js";
import type { ToldFightAttacks } from "../game/ruleset-attack-check.service.js";
import { isDeepStrictEqual } from "../../platform/deep-equal.js";
import {
  characterDepthPeekBlocks,
  labelInjectedParts,
  peekBlocksForResponder,
  worldInfoPeekBlocks,
  type PeekInjectedBlock,
} from "../prompt/peek-injected-parts.js";
import { sleep } from "../../utils/sleep.js";
import { lowerLocalModelPriorityAfterReply, runWithLocalModelPriority } from "../sidecar/local-model-priority.js";
import {
  BACKGROUND_CHOICE_NOTE_KEY,
  applyClockCommandTags,
  findImageStyleProfile,
  rulesetChargesStart,
  normalizeVideoGenerationUserSettings,
  TTS_SETTINGS_KEY,
  isStockMarinaraUniversalPreset,
  isNarratorMessage,
  mergedReplyRoster,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
  VIDEO_GENERATION_SETTINGS_KEY,
  type RulesetClocks,
  marinaraGameWorldKit,
  marinaraStoryGearStacks,
  marinaraStoryGearNames,
  marinaraGamePartyTier,
  marinaraGameUsesMrpgGear,
  marinaraGameItemPlace,
  LOCATION_BACKGROUND_PIN_SHOWN_KEY,
  type LocationBackgroundPin,
  backgroundTimeOfDay,
  AUDIO_MIME_MAP,
  getRoleplaySoundSource,
  personaCustomFieldSeeds,
  resolvePersonaStatsFieldSettings,
  resolveShownTrackers,
  utf8ByteLength,
  bytesToBase64,
  collectGameDmTurn,
  gameDmPublicText,
  gameDmSettingsFromMetadata,
  hasGameDmTag,
  gameBondWeek,
} from "@marinara-engine/shared";
import { withFightLeftToStory } from "../game/cya-rules.js";
import { GAME_STARTING_GEAR_TAKEN_KEY, readGameStartingGearTaken } from "../game/game-starting-gear.service.js";
import {
  currentRoomGeneration,
  resolveRoomGenerationPolicy,
  roomAgentAllowed,
  roomConversationCommandAllowed,
  roomGenerationMetadata,
  roomRoleplayCommandAllowed,
  roomRosterPrompt,
  roomHostIdentity,
  runWithRoomGeneration,
  type GenerationRoomContext,
} from "../multiplayer/generation-policy.js";
import { roomMrpgRoster } from "../multiplayer/fight-players.js";
import {
  appendLorebookImageMessages,
  readLorebookReferenceImages,
  type LorebookImageNotice,
} from "./lorebook-image-prompt.js";
import {
  KNOWLEDGE_PAGE_PICTURES_MEMORY_KEY,
  IMAGE_MODEL_PICTURES_MEMORY_KEY,
  WRITER_REFERENCE_MEMORY_KEY,
  WRITER_REFERENCE_NAMES_MEMORY_KEY,
  collectIllustratorPictureMemory,
  imageConnectionTakesEntryPictures,
  illustratorReferencePictures,
  readWriterReferenceNames,
  resolveWriterImageConnection,
  writerRejectsPictures,
  writerVisionKey,
  writtenStyleApplies,
} from "../image/writer-reference-pictures.js";
import { withLorebookImageCompatibility } from "../llm/lorebook-image-provider.js";
import {
  buildConversationEmojiVisionLegend,
  createConversationAssetVisionCatalog,
  insertConversationEmojiVisionLegend,
  rewriteStickerNamesWrittenAsEmojis,
} from "./conversation-emoji-vision.js";
import { fixedTextProvider } from "../llm/fixed-text-provider.js";
import { DECISION_SETTINGS_KEYS, resolveDecisionBackend } from "../decision/decision-default.js";
import {
  DECISION_TIMERS_METADATA_KEY,
  decisionTurnFor,
  hasDecisionTimers,
  heldDecision,
  readDecisionTimers,
  type DecisionTimerState,
} from "../decision/decision-timers.js";
import {
  agentShapedDecisionContext,
  answerPromptDecisions,
  createLorebookDecisionResolver,
  collectDecisionTexts,
  collectTurnDecisionTexts,
  reachableDecisionStatements,
  type HeldDecisions,
  planPromptDecisions,
  latestTurnDecisionId,
  promptDecisionCacheKey,
  replyDecisionTurnId,
  type PromptDecisionPlan,
} from "../decision/prompt-decisions.js";
import {
  chooseSmartResponders,
  smartOrderQuestions,
  smartOrderState,
  type SmartOrderCandidate,
} from "./smart-group-decision.js";
import { SCENE_PRESENCE_TRANSCRIPT_DEPTH } from "./scene-presence-decision.js";
import { decideSceneCharacters } from "./scene-presence.service.js";
import {
  activationQuestionSettings,
  bypassActivationQuestion,
  evaluateActivationQuestions,
  type ActivationQuestionCandidate,
  type DecisionMessage,
} from "./agent-activation-questions.js";
import { queuedGameTaskStop } from "../game/sequential-tasks.js";
import { loadGameWorld } from "../game/game-world.service.js";
import { readMapPackPeople } from "../game/map-pack.service.js";
import {
  gameNoncombatants,
  gamePartySize,
  storyPartyNames,
  syncCompanionSheets,
} from "../game/experience-companions.service.js";
import {
  loadStoryExposureSheets,
  rollStoryExposureSavesWith,
  storyPartyCarriesShade,
} from "../game/story-exposure-saves.service.js";
import {
  dropHeldGroundPending,
  heldGroundFightUnfinished,
  heldGroundReleasedInFight,
  keepHeldGroundPending,
  pendingRelease,
  rollStoryOwingWith,
  settlePendingReleaseWith,
} from "../game/story-held-ground.service.js";
import { gameStorySpends } from "../game/story-item-uses.service.js";
import {
  createAdvancedMemoryService,
  effectiveAdvancedMemorySettings,
  GAME_MASTER_MEMORY_READER_ID,
  gameAdvancedMemorySource,
  sceneCheckTranscript,
  selectAdvancedMemoryMessages,
  selectAdvancedMemoryWhisperOnlyIds,
  type AdvancedMemorySceneCheck,
} from "../advanced-memory.js";
import { prepareAdvancedMemoryContext, type AdvancedMemorySnapshot } from "./advanced-memory-context.js";
import { ContextFitError, measureContextBudget } from "../llm/base-provider.js";
import { localAbortAddress, sendLocalAbort } from "../llm/local-context-limit.js";
import {
  resolveAdvancedMemoryPrompt,
  createAdvancedMemoryPlacement,
  ADVANCED_MEMORY_MARKER_TYPES,
  type AdvancedMemoryPlacement,
} from "../prompt/advanced-memory-prompt.js";
import { GenerationStreamOutput } from "../../routes/generate/generation-stream-output.js";
import { parseConversationReplyCommands, parseRoleplayDmReplyCommands } from "../../routes/generate/reply-commands.js";
import { cleanGeneratedReply } from "../../routes/generate/reply-text-cleanup.js";
import { saveHiddenCommandAnchor } from "../../routes/generate/hidden-command-anchor.js";
import { saveRoomGameReply } from "../multiplayer/pending-game-reply.js";
import { saveGeneratedReply } from "../../routes/generate/save-generated-reply.js";
import { buildGenerationInfoExtra } from "../../routes/generate/saved-message-extra.js";
import { addsVisibleText, runToolRounds } from "../../routes/generate/tool-rounds.js";
import type { input as SchemaInput } from "zod";
import { errorMessageWithCause } from "../../utils/error-reason.js";
import { readChatMetadataSecret } from "../../utils/stored-secrets.js";
import { translateGeneratedMessage } from "../translation.service.js";
import { outsidePersonAction } from "../llm/providers/claude-subscription/installed-cli.js";
import { listFolderSync, pathExists, readFileBytes } from "../../platform/files.js";
import { extname as hostExtname } from "../../platform/host-path.js";
import { extname } from "../../utils/posix-path.js";
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  parseDecisionPromptQuestionLimit,
  type MacroDecisionAnswers,
  generateRequestSchema,
  getChatTranslationConfig,
  normalizeAdvancedMemorySettings,
  type AdvancedMemoryReceipt,
  BUILT_IN_AGENTS,
  agentSupportsActivationGate,
  getDefaultBuiltInAgentSettings,
  isBuiltInAgentHostManaged,
  mergeBuiltInAgentSettings,
  normalizeStoryboardAgentSettings,
  STORYBOARD_AGENT_ID,
  resolveMacros,
  resolveDeferredCharacterMacros,
  hasDeferredCharacterMacros,
  hasDeferredRelocationConditionals,
  collectDeferredRelocationConditionOperands,
  DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE,
  appendChatSummaryEntryToMetadata,
  isAgentAvailableInChatMode,
  isAgentConfigDeleted,
  isExternallyImportedAgent,
  normalizeAgentPromptTemplateSelectionMap,
  normalizeManualTrackerAgentTypes,
  normalizeThinkingTagPairs,
  applyTrackerFieldLocksToGameStatePatch,
  normalizeWorldCustomFields,
  normalizeTrackerFieldLocksForState,
  customAgentHasCapability,
  parseLorebookWriterOrder,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  resolveEffectiveChatSummaryIncludeHeaders,
  resolveEffectiveChatSummaryPrivateNotes,
  resolveChatSummaryPrivateNotesPrompt,
  resolveEffectiveChatSummaryContextSources,
  resolveEffectiveChatSummaryPreviousCount,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  DEFAULT_AGENT_MAX_TOKENS,
  DEFAULT_CONVERSATION_PROMPT,
  DEFAULT_GENERATION_PARAMS,
  extractLeadingThinkingBlocks,
  unclosedThinking,
  formatSkillCheckResultSummary,
  unwrapConversationInstructions,
  findKnownModel,
  isGeminiModel,
  isOpenAIGpt6AlwaysReasoningModel,
  isOpenAIGpt6Model,
  LOCAL_SIDECAR_CONNECTION_ID,
  modelReadsImages,
  normalizeCustomEmojiSelection,
  normalizeVideoPromptInstructions,
  normalizeIllustratorVideoMode,
  normalizeMusicPlayerSource,
  isPackageMusicProvider,
  normalizeTextForMatch,
  stripLeadingMessageTimestamps,
  parseManagedGenerationParameterDefinitions,
  normalizeGameStoryboardKeyframeCount,
  estimateTextTokens,
  buildChatImageGenerationRecord,
  diffChatVariables,
  mergeChatVariableChanges,
  removeCopiedPromptGuidance,
  undoChatVariableChanges,
  readHeldCardUpdates,
  type APIProvider,
  type MacroContext,
  type RulesetCatalogEntriesById,
} from "@marinara-engine/shared";
import type {
  AgentContext,
  SourceMessageRef,
  AgentCallDebugEvent,
  AgentResult,
  HapticDeviceCommand,
  PlayerStats,
  ChatSummaryEntry,
  ChatMode,
  DiceRollResult,
  ResolvedSpatialTravel,
  ThinkingTagPair,
  GameWorld,
  WorldPerson,
} from "@marinara-engine/shared";
import {
  createChatsStorage,
  RoleplayInterruptionConflictError,
  withChatMetadataPatchQueue,
  withChatSwipeSelectionQueue,
} from "../storage/chats.storage.js";
import { updateInterruptedPromptHistory } from "./roleplay-interrupt-context.js";
import {
  HTML_ARTIFACT_LIMIT_ERROR,
  HTML_ARTIFACT_LIMIT_PER_REPLY,
  resolveHtmlArtifactMaxParallelJobs,
  runHtmlArtifactCommand,
} from "./html-artifact.js";
import {
  commitSpatialOwnerTurn,
  findAppliedSpatialOwnerTurn,
  SpatialOwnerTurnError,
} from "../spatial-context/owner-turn.js";
import { shouldSuppressIllustratorForegroundForStoryboard } from "../game/storyboard-agent-settings.js";
import {
  agentCurrentLocationFromProjection,
  formatOwnerSpatialBreadcrumb,
  injectOwnerSpatialPrompt,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../spatial-context/projection.js";
import { isHierarchicalMapsEnabledForChat } from "../spatial-context/activation.js";
import {
  createAssistantSpatialDirectiveStreamFilter,
  extractAssistantSpatialDirective,
  parseStoredSpatialDefinition,
  materializeAssistantSpatialState,
} from "../spatial-context/state-resolution.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { runManualIllustratorRequest, withCommandSourceReply } from "./illustrator-manual-prompt-generation.js";
import { CONTINUE_ASSISTANT_MESSAGE_MID_SENTENCE_PROMPT } from "./roleplay-summary-runtime.js";
import { addPictureDescribedBackgrounds } from "./background-picture-ranking.js";
import {
  agentRunsWithSummaries,
  applyHeldCardUpdates,
  automaticSummaryDueAfterReply,
  summariesPaceAgents,
  summaryTurnIsNext,
} from "../chat-summary/summary-paced-agents.js";
import { applyRegexScriptsToSavedMessage } from "../regex/regex-application.js";
import {
  combineSummaryEntries,
  normalizeSummaryAutoCombineAbove,
  selectEntriesToAutoCombine,
} from "../chat-summary/combine-entries.js";
import { connectionAccountNameFor } from "../connections/connection-account-name.js";
import {
  continuationStartsNewParagraph,
  normalizeChatSummaryEntries,
  proxyErrorFromReply,
  selfieFollowsImagesDefault,
} from "@marinara-engine/shared";
import {
  dungeonPlanContext,
  dungeonSiteHere,
  gameDay,
  gamePartyLevel,
  gameTrapSkills,
} from "../game/dungeon-spawns.service.js";
import {
  findExistingSceneBackground,
  matchLibraryBackgroundForLocation,
  readChatBackgroundLibrary,
} from "./location-background-pins.js";
import { injectAuthorsNote, isAuthorsNoteDue, readAuthorsNoteSettings } from "../prompt/authors-note.js";
import { longTermMemoryStoredThroughMessageId } from "./long-term-memory-runtime.js";
import { regionDangerLine, regionSpawnGame, regionWalkEncounterText } from "../game/region-spawns.service.js";
import { resolveImagePromptWriterInstructions } from "./image-prompt-instructions.js";
import {
  isRoleplayCommandEnabled,
  isRoleplayCommandAllowed,
  getRoleplayCommandActivity,
  settleRoleplayMasks,
  applyGameInventoryTags,
  rulesetCombatRoller,
  dropForgedStorySources,
  dropGameLootRepeats,
  applyGamePlaceTags,
  worldKitSize,
  worldPlaceByName,
  worldPlaceInForce,
  worldPlaceForTag,
  worldWhereYouAreText,
  worldPeopleNamed,
  worldPersonNpc,
  experienceDressedNpc,
  experienceCompanionsPromptText,
  applyWorldHistoryTags,
  worldHistoryAnswerText,
  applyWorldTags,
  applyStoryTags,
  gameStoryFromMetadata,
  readToldLedger,
  refuseStoryTags,
  storyGivesById,
  storyIsRef,
  type StoryItemLabel,
  readStoryLedger,
  storyFightBroken,
  storyFightOutcome,
  storyState,
  gameCombatStyleInPlay,
  storyTurn,
  storyTurnPromptText,
  gameIntroFor,
  gameIntroGuidanceText,
  readGameIntroChoice,
  readGameIntro,
  type GameIntro,
  type StoryScript,
  type StoryTurn,
  readWorldLedger,
  worldKitItems,
  gameWorldKitFromMetadata,
  worldPresent,
  worldAddedPlace,
  type WorldPresent,
  worldWalkFromMetadata,
  worldWalkSchema,
  worldWalkTags,
  worldWalkText,
  type WorldWalk,
  worldTown,
  worldTownVisitFromMetadata,
  worldTownVisitSchema,
  worldTownVisitTags,
  worldTownVisitText,
  dungeonSetFor,
  gameStyleFromMetadata,
  gameDungeonMapFromMetadata,
  dungeonSpawnPromptText,
  readGameDungeonSiteTags,
  readGameDungeonPlanTags,
  siteApplyTags,
  siteTrapPromptText,
  gameDungeonSiteKey,
  gameDungeonSitesFromMetadata,
  gameDungeonSitesWith,
  gameDungeonMapPromptText,
  gameDungeonSeed,
  dungeonBuildingSetForName,
  gameDungeonSiteMap,
  gameDungeonToldText,
  gameDungeonWalkFromMetadata,
  gameDungeonWalkSchema,
  readGameDungeonTags,
  type GameDungeonTag,
  worldSiteLocks,
  worldSiteLocksText,
  type GameDungeonMap,
  type GameDungeonWalk,
  worldInterior,
  worldInteriorWords,
  worldKitArtFamily,
  type WorldTownVisit,
  lastGamePlace,
  type GamePlace,
  rulesetMarketPlace,
  rulesetMarketPromptText,
  type GameInventoryMarket,
  createInventoryTagRegex,
  gameInventoryBags,
  gameInventoryFoldStandIn,
  gameInventoryTellingStart,
  readGameInventoryTurn,
  rulesetInventedItemsHeld,
  recordGameInventoryTelling,
  refuseGameInventoryTags,
  replaceTrailingInventoryTags,
  gameInventoryTotals,
  gameInventoryBagKey,
  rulesetStartingGearTakenBy,
  gameInventoryBearerStatus,
  normalizeGameInventoryStacks,
  normalizeCharacterLookupName,
  rulesetItemPromptFacts,
  rulesetLayerOptionKey,
  rulesetLayeredCurrencies,
  rulesetPurseText,
  leadingSceneBreak,
  splitAtSceneBreaks,
  sliceTextToLength,
  type RoleplayCommandActivity,
  type RulesetDefinition,
  type RulesetItemBook,
  type RulesetLiveStates,
  type RulesetFightItemChange,
  type RulesetMaterialTaken,
  applyRulesetFightItemChanges,
} from "@marinara-engine/shared";
import { isRoleplayRollEnabled, prepareRoleplayRoll, withRoleplayRollSchema } from "./roleplay-rolls.js";
import {
  appendRoleplayMessageNotes,
  appendRoleplayPromptTail,
  appendRoleplayWhispers,
  buildRoleplayCommandsReminder,
  buildRoleplayPersonalContext,
  parseRoleplayCommands,
  parseRoleplayUserCommands,
  placeAfterPrefix,
  placeRoleplayActivityInParts,
  roleplayAgentContinuation,
  roleplayAgentPrompt,
  roleplayAgentsSeeWhispers,
  roleplayAgentText,
  roleplayCommandKey,
  roleplayHiddenWhisperMessageIds,
  dropCutRoleplayMasks,
  latestRoleplayUserInput,
  resolveRoleplayMaskKnownBy,
  resolveRoleplayWhisperRecipient,
  resolveRoleplayNoteOwner,
  activeRoleplayNoteCharacters,
  RoleplayCommandStreamFilter,
  type RoleplayCommand,
  commandAgentIds,
  usesGameMusicDj,
} from "./roleplay-commands.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../chat-user-identity.js";
import { withAvatarFileLifecycleLock } from "../image/avatar-file-lifecycle.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import {
  createGameStateStorage,
  GameTrackerLockedError,
  parseStoredRulesetLive,
  parseStoredRulesetClocks,
} from "../storage/game-state.storage.js";
import {
  applyGameRulesetSheetTurn,
  rulesetAdvancementTurnStart,
  saveGameRulesetAdvancement,
  loadGameRulesetSheetContext,
  loadTurnRulesetCatalogs,
  renderGameRulesetSheetBlocks,
  gameRulesetCardsAway,
  sheetCommandCards,
  type GameRulesetSheetContext,
  type GameRulesetSheetTurn,
} from "../game/ruleset-sheet-turn.service.js";
import {
  gameInventoryItemUser,
  gameInventoryMaterialsTaken,
  gameInventoryRestRecharge,
} from "../game/game-item-use.service.js";
import { gameLootTagRoller } from "../game/game-loot.service.js";
import {
  gameMarketDayFor,
  gameMarketWorldPlace,
  gameRepliesBefore,
  loadGameKitMarket,
  loadGameMarket,
} from "../game/game-market.service.js";
import {
  applyGameInventoryChangeHeld,
  commitGameInventoryChange,
  followGameInventoryOnRow,
  gameRulesetLayerOptions,
  loadGameInventoryItemBook,
  passGameInventoryTime,
  elapsedGameInventory,
} from "../game/game-inventory.service.js";
import { createCustomToolsStorage } from "../storage/custom-tools.storage.js";
import { createLorebooksStorage, type ActiveEntriesRead } from "../storage/lorebooks.storage.js";
import { createRegexScriptsStorage } from "../storage/regex-scripts.storage.js";
import { createCustomEmojisStorage } from "../storage/custom-emojis.storage.js";
import { createCustomStickersStorage } from "../storage/custom-stickers.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { decisionMediaForMessage, hasRecentDecisionMedia } from "../decision/decision-media.js";
import {
  generateCheckedPicture,
  newestChatPicture,
  newestPictureAlreadyShows,
  normalizePictureCheckMode,
  parsePictureCheckLines,
  resolvePictureDecisionBackend,
  type PictureCheckLine,
} from "../decision/picture-decisions.js";
import { resolveGalleryImagePath } from "../image/gallery-image-path.js";
import { createPendingGalleryImages, generatedGalleryPictureDataUrl } from "../image/gallery-image-generation.js";
import { reuseLibraryBackgroundByLooking } from "./background-reuse-by-looking.js";
import { createPromptHistoryReader } from "./message-history.js";
import { isSentSelfieAttachment } from "./prompt-attachments.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { gameTtsEmotionIndicatorsEnabled } from "../tts-emotion-guidance.js";
import { createAgentConcurrencyLimiter } from "../agents/agent-concurrency.js";
import { getCustomAgentImportPolicy } from "../agents/custom-agent-import-policy.service.js";
import { buildLorebookSemanticEmbeddingsById, warmLorebookEntryEmbeddings } from "../lorebook/embeddings.js";
import { applyRegexScriptsToPromptMessages } from "../regex/regex-application.js";
import {
  filterRelevantLorebooks,
  processLorebooks,
  scopeLorebookScanResultToCharacter,
  withRestoredLorebookEntries,
  type LorebookScanResult,
} from "../lorebook/index.js";
import { filterGameInternalAgentIds, resolveLorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
import { lorebookEntryPassesContextFilters, type GameStateForScanning } from "../lorebook/keyword-scanner.js";
import { injectAtDepth } from "../lorebook/prompt-injector.js";
import { stripMemoryRecallSlot } from "../prompt/memory-recall-slot.js";
import { otherPublicFacesSlot } from "../prompt/prompt-slot.js";
import {
  resolveChatSummaryConnection,
  resolveChatSummaryTemperatureOptions,
} from "../chat-summary/connection-resolution.js";
import { summaryPicksReaching } from "../chat-summary/summary-active-context.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { generateIllustratorImageVariants } from "../image/illustrator-image-variants.js";
import {
  generateTrackerPortrait,
  trackerPortraitRewriteOption,
  trackerPortraitStyleProfileId,
} from "../image/tracker-portrait.js";
import { loadImageGenerationUserSettings, resolveIllustratorImageSize } from "../image/image-generation-settings.js";
import { storyScenesOf, textRewriteChangesEngineText, textRewriteDropsProtectedMarkup } from "./text-rewrite-safety.js";
import { compileImagePrompt } from "../image/image-prompt-compiler.js";
import {
  resolveSpatialLocationReferenceImage,
  SPATIAL_LOCATION_REFERENCE_PROMPT_LINE,
} from "../image/spatial-location-reference.js";
import {
  assembleReferencePictures,
  referenceRoleOf,
  lorebookPictures,
  recordedReferenceIds,
  referencePictureRoom,
} from "../image/reference-budget.js";
import { persistGeneratedImageToEntityGalleries } from "../image/generated-image-entity-gallery.js";
import { resolveImageConnectionFallback, resolveReferenceImageConnection } from "./media-connection-fallback.js";
import {
  buildIllustratorImageAppearanceOverrides,
  buildIllustratorImageNegativeTags,
  buildIllustratorAppearanceAppendix,
  IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY,
  IMAGE_NEGATIVE_TAGS_MEMORY_KEY,
  personaEntityId,
  readCharacterPrompts,
  readIllustratorImageAppearanceOverride,
  writtenCaptionLimit,
} from "../image/character-prompts.js";
import { resolveCustomAgentStyleProfileId } from "./custom-agent-image-settings.js";
import { buildSpotifyDjConstraints } from "../spotify/spotify-dj-constraints.js";
import {
  assemblePrompt,
  appendFallbackChatSummaryToSystemPrompt,
  buildPromptMacroContext,
  decodeDeferredPresetConditionals,
  loadLorebookIncludesFor,
  normalizeChatMacroVariables,
  mergeGeneratedChatMacroVariables,
  parsePresetVariableNames,
  collectCharacterAdvancedPromptEntries,
  resolveCharacterAdvancedPromptIds,
  resolveCharacterMacroData,
  resolveMacrosWithVariableSnapshot,
  resolveMacrosForPreview,
  cloneMacroContextForPreview,
  resolvePromptIdleDuration,
  resolvePromptLastGenerationType,
  resolvePromptMessageMacros,
  scopePromptMacroContextToCharacter,
  setLorebookEntryCounts,
  type AssemblerInput,
} from "../prompt/index.js";
import { parsePresetParameters } from "../prompt/assembler.js";
import { wrapContent } from "../prompt/format-engine.js";
import { withLlmRequestTimeout, type ChatMessage, type ChatOptions, type LLMUsage } from "../llm/base-provider.js";
import { userMessageFromParts } from "../llm/prompt-parts.js";
import { MAX_RATE_LIMIT_RETRIES } from "../llm/rate-limit-aware-provider.js";
import { executeToolCalls } from "../tools/tool-executor.js";
import { createAgentPipeline, type ResolvedAgent, type AgentInjection } from "../agents/agent-pipeline.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import {
  buildAgentReferenceContextBlock,
  agentTrackingNotes,
  effectiveAgentPromptTemplate,
  executeAgent,
  normalizeAgentContextSize,
  normalizeAuthorNotesDepth,
  renderAgentPromptTemplate,
  resolveAgentResultType,
  type AgentExecConfig,
} from "../agents/agent-executor.js";
import {
  configuredPersonaPools,
  configuredPersonaStatBars,
  personaTrackingNotes,
} from "../agents/persona-stat-bars.js";
import { matchCustomAgentActivation } from "../../routes/generate/agent-activation.js";
import { listCharacterSprites } from "../game/sprite.service.js";
import {
  generateIllustratorBackgroundWeatherVersion,
  generateIllustratorSceneBackground,
  illustratorBackgroundGenerationEnabled,
  illustratorTimeVersionsEnabled,
  illustratorWeatherVersionsEnabled,
  illustratorRequestedBackground,
  illustratorTrackerLocationChanged,
  resolveIllustratorImageConnectionId,
  illustratorAttachesCardAppearance,
  illustratorCaptionMemory,
  resolveIllustratorCharacterPromptInstruction,
  resolveIllustratorPromptStyle,
} from "./illustrator-background-generation.js";
import { saveDecisionPicksIfNewest, showBackgroundIfUnchanged } from "./illustrator-background-reply-guard.js";
import { askIllustratorDecisionChecks, illustratorDecisionChecks } from "./illustrator-decision-checks.js";
import {
  chatBackgroundPlainPicture,
  isChatBackgroundWeatherVersion,
  planChatBackgroundVersion,
} from "../game/game-asset-generation.js";
import { errorMessageWithCause as errorWithFallback } from "../../utils/error-cause.js";
import { readBackgroundMeta } from "../background-library-meta.js";
import {
  loadGalleryBackgroundPins,
  locationBackgroundPinsApply,
  pinnedSceneBackground,
} from "./location-background-pins.js";
import {
  backgroundAgentStoredValues,
  backgroundAgentGalleryOwners,
  backgroundAgentHandleFor,
  buildBackgroundAgentCandidates,
  loadGalleryBackgroundAgentCandidates,
  resolveBackgroundAgentChoice,
  type BackgroundAgentCandidate,
} from "./background-agent-candidates.js";
import {
  parseCharacterCommands,
  parseDirectMessageCommands,
  parseMergedSpeakerSegments,
  type CharacterCommand,
  type DirectMessageCommand,
} from "../conversation/character-commands.js";
import {
  buildIllustratorPromptSources,
  suppressesReferencePromptLine,
  mergeIllustratorNegativePrompt,
  illustratorPromptTemplateOwnsComposition,
  resolveIllustratorCharacterReferences,
} from "../../routes/generate/illustrator-references.js";
import {
  buildAutonomousDailyBudgetPatch,
  clearGenerationInProgress,
  isAutonomousDailyBudgetExhausted,
  markGenerationInProgress,
  recordAssistantActivity,
  buildExchangeOpenerPatch,
  recordAutonomousExchangeTurn,
  recordUserActivity,
  sharesAutonomousDailyBudget,
} from "../conversation/autonomous.service.js";
import {
  buildIntentCooldownPatch,
  isExchangeIntent,
  isExchangeReplyIntent,
  isMessageIntent,
} from "../conversation/intent.service.js";
import { buildImpersonateInstruction } from "../conversation/impersonate-prompt.js";
import {
  isRepeatedConversationResponse,
  stripConversationPromptTimestamps,
} from "../conversation/transcript-sanitize.js";
import { normalizePromptTimeZone, toZonedWallClockDate } from "../conversation/timezone.js";
import { resolveStoryClockSource } from "../conversation/story-clock.js";
import { shouldAttachSummariesToAgents } from "./roleplay-summary-retrieval.js";
import { withHistoryGapMarkers } from "./history-gaps.js";
import { executeKnowledgeRetrieval } from "../agents/knowledge-retrieval.js";
import { executeKnowledgeRouter } from "../agents/knowledge-router.js";
import { extractFileText, getFilePageSource, getSourceFilePath } from "../../routes/knowledge-sources.routes.js";
import {
  FILE_PAGES_TO_SEND,
  choosePagesToSend,
  resolveFilePageEmbedder,
  searchFilePages,
  type FilePageSource,
} from "../knowledge/file-pages.js";
import { messageReplySchema, PROFESSOR_MARI_ID, type GenerationParameterSendMap } from "@marinara-engine/shared";
import { chatMemoriesAreRead } from "../chats/chat-memory-recall.js";
import { chunkAndEmbedMessages } from "../memory-recall.js";
import { isMemoryRecallVectorizerAvailable, resolveMemoryRecallEmbeddingSource } from "../memory-recall-embedding.js";
import { postToDiscordWebhook } from "../discord-webhook.js";
import { publishReplyPushNotification } from "../push-notifications.js";
import {
  longTermMemoryRuntimeAvailable,
  recallLongTermMemory,
  recordLongTermMemoryPromptAccepted,
  type LongTermMemoryRecallReceipt,
} from "./long-term-memory-runtime.js";
import {
  isMemoryRecallOn,
  resolveMemoryRecallPolicy,
  splitCachedLongTermMemory,
} from "../../routes/generate/memory-recall-policy.js";
import {
  finalizeCapabilityAgentResults,
  prepareCapabilityAgentContexts,
  shouldDeferCapabilityAgentResult,
} from "../capability-packages/capability-agent-runtime.service.js";
import { newId } from "../../utils/id-generator.js";
import {
  appendGenerationTailMessages,
  canUseMessageForUserRegeneration,
  dedupeLastMessageWrappers,
  endPromptOnAssistantPrefill,
  findTrackerContextInsertIndex,
  formatConversationInstructionsForWrap,
  extractFileAttachmentInputs,
  buildGenerationGuideInstruction,
  buildUserMessageRegenerationPromptFromSource,
  canonicalizeGamePartySpeakerLabels,
  collectLatestTrackerCharacterHistory,
  createLocalSidecarGenerationConnection,
  extractImageAttachmentDataUrls,
  keepsHistoryCacheBoundary,
  postProcessMessages,
  appendSeparateAgentInjectionMessage,
  capSummarizedHistory,
  resolveRetireStoredTail,
  resolveStoredThroughIds,
  retireStoredHistory,
  claimReclaimedSummaryHiding,
  computeSummaryMessageRange,
  planSummaryEntryHiding,
  chatHistoryDropStep,
  selectAutomaticRoleplaySummary,
  groupSpeakerInstruction,
  injectIntoOutputFormatOrLastUser,
  getMessageConversationStartCharacterIds,
  getMessageHiddenFromAICharacterIds,
  isMessageHiddenFromAI,
  mergeCustomParameters,
  normalizePromptWrapFormat,
  parseExtra,
  parseJsonField,
  parseStoredGenerationParameters,
  parseGameStateRow,
  regeneratedSwipeTrackerBase,
  isRoleplaySummaryMode,
  prefixGroupIndividualHistorySpeakers,
  readPersonaSnapshotName,
  resolveActiveCharacterIds,
  resolveCharacterActivityUpdate,
  resolveBaseUrl,
  resolveGroupGenerationMode,
  promptHistorySpeaker,
  resolveGroupIndividualHistorySpeaker,
  resolveRoleplaySummaryTail,
  resolveCharacterIdentityMap,
  resolveCharacterNameMap,
  resolveChatSpeakerNames,
  resolvePromptCharacterIdsForTarget,
  resolveRegenerationGameStateFallbackMessageIds,
  resolveRegenerationGameStateAnchor,
  buildRoleplaySummaryHistoryContext,
  resolveRoleplayChatSummaryForPrompt,
  resolveRoleplayChatSummaryPromptSource,
  resolveSummaryHistoryBudgetTokens,
  resolveUserRegenerationPersistentAttachments,
  resolveVisibleGameStateAnchor,
  resolveKnowledgeSourceLorebookIds,
  rebaseTurnRulesetLive,
  mergeLiveTrackerPortraitChanges,
  mergedChatSummaryReaders,
  shouldPreferLatestVisibleGameState,
  shouldRunCharacterActivityAgents,
  shouldEnableAgentsForGeneration,
  shouldInjectIdentityFallback,
  shouldRestoreRegenerationCharacterTarget,
  stripSpeakerTagsExceptLastAssistant,
  type PromptAttachment,
  type SimpleMessage,
} from "../../routes/generate/generate-route-utils.js";
import {
  customAgentCanApplyResult,
  customAgentCanEmitResult,
  findResultAgent,
  isAbortLikeError,
  shouldAutomaticallyRetryAgentResult,
} from "../../routes/generate/agent-result-capabilities.js";
import { appendConversationCustomAssetAdvertisements } from "../../routes/generate/conversation-custom-assets.js";
import { injectConnectedConversationPromptBlocks } from "../../routes/generate/connected-conversation-injections.js";
import { resolveConversationConnectedChatContext } from "../../routes/generate/conversation-connected-context.js";
import { linkedTextBudget, newestLinesWithin } from "../conversation/prompt-window.js";
import { storyChatIdOf, storyLinkOf } from "../conversation/story-link.js";
import { isAnsweredOnStoryTime } from "../conversation/story-time.js";
import { carryStoryTexts } from "../conversation/story-texts.js";
import { characterNameLookup, describeRoleplayDmThread } from "../conversation/roleplay-dm-thread.js";
import {
  buildConversationCurrentContextBlock,
  replaceConversationContextBlockForTarget,
} from "../../routes/generate/conversation-context-block.js";
import { prepareConversationPromptHistory } from "../../routes/generate/conversation-history-runtime.js";
import {
  ConversationPresenceSkips,
  orderConversationRespondersByDelay,
  remainingConversationPresenceDelay,
  resolveConversationPresenceRuntime,
  type ConversationResponderDelay,
  waitForConversationPresenceDelay,
} from "../../routes/generate/conversation-presence-runtime.js";
import {
  fitMariFetchedItems,
  resolveProfessorMariPromptContext,
} from "../../routes/generate/professor-mari-prompt-context.js";
import {
  capabilityPromptLocation,
  claimedLorebookFallback,
  injectCapabilityContexts,
} from "./capability-prompt-runtime.js";
import {
  executeGmVerbCalls,
  parseAndStripGmVerbCalls,
  renderGmVerbInstructions,
  resolveGmVerbTable,
  type GmVerbCall,
  type ResolvedGmVerbTable,
} from "../capability-packages/capability-gm-verb-runtime.service.js";
import {
  appendToFirstSystemMessage,
  CONVERSATION_NO_REPEAT_INSTRUCTION,
  conversationPromptHistoryContent,
  formatConversationGroupOutputFormat,
  appendSentMediaNotes,
  appendUserMediaNotes,
  isSentVideoAttachment,
  resolvePresetModePrompt,
} from "../../routes/generate/conversation-prompt-formatting.js";
import {
  captionSentSelfies,
  normalizePromptAttachments,
  resolveImageCaptioningRuntime,
  resolveVisionCaptioningRuntime,
  withImageCaptionFallback,
  resolvePromptAttachmentInputs,
  type ImageCaptioningRuntime,
} from "./image-captioning-runtime.js";
import {
  emptyLorebookScanSnapshot,
  toLorebookScanSnapshot,
  withRestoredLorebookSnapshot,
  type LorebookScanSnapshot,
} from "../../routes/generate/lorebook-scan-snapshot.js";
import { recordLorebookActivations } from "../lorebook/activation-stats.js";
import {
  buildAvailableSpriteCharacter,
  completeRequiredSpriteExpressionEntries,
  normalizeRequiredSpriteExpressionIds,
  playerTurnAwaitsExpression,
  normalizeSpriteDisplayModes,
  validateSpriteExpressionEntries,
} from "../../routes/generate/expression-agent-utils.js";
import { ProviderPermissionError } from "../../lib/app-error.js";
import { debugJson, logger, logDebugOverride } from "../../lib/logger.js";
import {
  buildHistoricalLorebookKeeperContext,
  customAgentUsesLorebookReadBehind,
  customLorebookReadBehindRunKey,
  getCustomLorebookReadBehindMessages,
  getLorebookNamingScheme,
  getLorebookKeeperAutomaticTarget,
  getLorebookKeeperSettings,
  loadLorebookKeeperExistingEntries,
  resolveLorebookKeeperTarget,
  tryClaimCustomLorebookReadBehindRun,
} from "../../routes/generate/lorebook-keeper-utils.js";
import { describeEmptyModelResponse, sentOutputBudget, thinkingOnlyReplyPromotable } from "./empty-response-reason.js";
import type { ActiveAgentRun } from "./agent-retry/run-agent-retry.js";
import { fingerprintChatSummary } from "../prompt/chat-summary-fingerprint.js";
import {
  endGenerationOutput,
  generationOutputError,
  generationOutputSettled,
  isSseReplyWritable,
  onGenerationOutputClose,
  rejectGenerationOutput,
  sendSseEvent,
  startSseKeepalive,
  startSseReply,
  type GenerationOutput,
} from "../../routes/generate/sse.js";
import {
  resolveSpatialGenerationOrigin,
  shouldSaveHiddenGenerationAnchor,
  shouldSuppressAssistantSpatialMutation,
  validateSpatialGenerationRequest,
} from "../../routes/generate/spatial-transition-request.js";
import {
  addMinutes,
  createInitialTime,
  formatGameTime,
  gameClockMinutes,
  gameTimeFromLabel,
  gameTurnMinutes,
  type GameTime,
} from "../game/time.service.js";
import { GAME_DAY_EXTRA, GAME_TURN_EXTRA, GAME_TURN_MINUTES_EXTRA } from "../game/game-memories.service.js";
import { runTurnGameBotTurns } from "../turn-games/turn-game-bot-runner.service.js";
import { getTurnGameContextBuilder } from "../turn-games/turn-game-runner.service.js";
import { getCapabilityService } from "../capability-packages/capability-service-registry.service.js";
import { normalizeContextInjections } from "../../routes/generate/agent-normalizers.js";
import {
  buildGenerationPromptPresetCandidates,
  resolveGenerationPromptPresetChoices,
  type PromptPresetCandidateSource,
} from "../../routes/generate/prompt-preset-selection.js";
import {
  applyGenerationReplayToRegenerateInput,
  buildGenerationReplay,
  normalizeGenerationReplay,
} from "../../routes/generate/generation-replay.js";
import {
  MAX_AGENT_HAPTIC_COMMANDS,
  formatHapticSettingsForPrompt,
  getChatHapticIntifaceUrl,
  getChatHapticSettings,
  normalizeHapticAgentCommand,
  normalizeHapticAgentCommands,
} from "./haptic-runtime.js";
import { buildConversationCommandsReminder, isConversationCommandEnabled } from "./conversation-command-runtime.js";
import {
  DIRECTOR_SECRET_PLOT_LAST_MESSAGE_KEY,
  appendSecretPlotSystemMessage,
  buildDirectorSecretPlotAgent,
  buildSecretPlotStateFromMemory,
  formatSecretPlotSystemBlock,
  resolveDirectorSecretPlotEnabled,
  resolveDirectorSecretPlotRunInterval,
  secretPlotArcIsCompleted,
  shouldRunDirectorSecretPlotMaintenance,
} from "./director-secret-plot-runtime.js";
import { applyPromptPatchOperations } from "./prompt-patch-runtime.js";
import {
  applyAgentResultEffect,
  loadTrackerChatCards,
  personaWardrobeOwner,
  type BackgroundEffectTarget,
  type TrackerEffectTarget,
} from "./agent-result-effects/index.js";
import {
  resolveGenerationProviderRuntime,
  resolvePromptWindow,
  resolveReasoningMacroValue,
} from "./provider-generation-runtime.js";
import {
  applyContextMessageLimitWithPins,
  normalizeHistoryDropStep,
  steppedLimitFloor,
  supportsNativeToolCalls,
} from "@marinara-engine/shared";
import { planGameToolCalls } from "./game-tool-planning.js";
import { gameBrokenTurn } from "../game/game-broken-turn.js";
import { extractLeadingGmPlanning, stripStrayRuleLines } from "../game/gm-planning.js";
import { countProfessorMariCommands, handleProfessorMariCommand } from "./professor-mari-command-runtime.js";
import { handleTurnGameCommand } from "./turn-game-command-runtime.js";
import { dispatchCapabilityConversationAction } from "../capability-packages/capability-command-registry.service.js";
import { handleConversationSideEffectCommand } from "./conversation-side-effect-command-runtime.js";
import { cancelPendingInfluencesForRegeneratedMessage } from "../conversation/influence-lifecycle.js";
import { handleConversationCallCommand } from "./conversation-call-command-runtime.js";
import { handleConversationMusicCommand } from "./conversation-music-command-runtime.js";
import { handleConversationReactCommand } from "./conversation-react-command-runtime.js";
import { withLatestMessageReply } from "./message-reply.js";
import {
  handleRoleplayDmCommand,
  linkedChatForDmPrompt,
  syncPersonaDmReplyCard,
} from "./roleplay-dm-command-runtime.js";
import { handleConversationScheduleCommand } from "./conversation-schedule-command-runtime.js";
import { handleConversationCrossPostCommand } from "./conversation-cross-post-command-runtime.js";
import { handleHapticCommand } from "./haptic-command-runtime.js";
import {
  buildConversationSelfieAgentNotes,
  handleConversationSelfieCommand,
} from "./conversation-selfie-command-runtime.js";
import { handleGalleryPictureCommand, loadGalleryPictureOffers } from "./gallery-picture-command.js";
import { startConversationVideoCommand } from "./conversation-video-runtime.js";
import {
  createRoleplayClipTools,
  offeredClipSkipsPicture,
  resolveIllustratorVideoOffer,
} from "../video/roleplay-illustrator-clips.js";
import {
  animateGalleryImage,
  generateRoleplayClip,
  hasChatVideoConnection,
  roleplayVideoFirstFrame,
} from "../video/chat-video-generation.js";
import {
  attachVideoToMessage,
  buildChatVideoAttachment,
  resolveSceneVideoConnectionId,
} from "../video/chat-video-messages.js";
import {
  CONTINUE_ASSISTANT_MESSAGE_PROMPT,
  CONTINUE_ASSISTANT_MESSAGE_DIRECT_PROMPT,
  clampRoleplaySummaryInterval,
  clampRoleplaySummaryMaxTokens,
  formatRoleplaySummaryChatLog,
  formatSummaryEntryForPrompt,
  isAutomaticRoleplaySummaryEnabled,
  parseChatSummaryResult,
  resolveChatSummaryPrompt,
  resolveSummaryPromptWithMacros,
  selectPreviousSummaryEntries,
  withoutRetiredChatSummaryAgentIds,
} from "./roleplay-summary-runtime.js";
import { buildRoleplaySummaryPromptContext } from "./roleplay-summary-prompt.js";
import { formatRoleplaySummaryRequestContent } from "./summary-context-sources.js";
import {
  mapPrivateNotesToCharacters,
  privateNotesAsked,
  withPrivateNotesInstruction,
} from "./summary-private-notes.js";
import { fingerprintSummaryMessages } from "./summary-source-fingerprint.js";
import {
  GAME_TURN_MAX_TOOL_ROUNDS,
  getChatGenerationTimeoutMs,
  getMaxToolRounds,
  isDebugAgentsEnabled,
} from "../../config/runtime-config.js";
import {
  isReviewableWriterAgentType,
  buildRuntimeAgentSectionEligibleTypes,
  clearUnusedRuntimeAgentSections,
  formatAgentInjections,
  makeRuntimeAgentSectionTokens,
  replaceRuntimeAgentSection,
  splitRuntimeHandledAgentInjections,
  toRuntimeAgentSectionType,
  type RuntimeAgentSectionTokens,
  type RuntimeAgentSectionType,
} from "./runtime-agent-sections.js";
import { applySpotifyAgentPlaybackFallbacks } from "./spotify-agent-runtime.js";
import { cardPromptText, createPromptCardTexts, sendsPersonaPublicFace } from "../prompt/card-text.js";
import {
  prefixRoomSpeakers,
  getHiddenCompletionTokens,
  getVisibleCompletionTokens,
  addGenerationUsage,
  getRequestContextTokens,
  getRequestInputTokens,
  stripSpacesBeforeLineBreaks,
} from "./generation-text-utils.js";
import { formatSmartGroupCandidates, parsePromptPresetChoices } from "./conversation-context-utils.js";
import {
  buildLorebookScanMessagesWithGenerationGuide,
  createLorebookTurn,
  rememberKnowledgeRouterActivatedLorebookIds,
  resolveLorebookGenerationTriggers,
  resolveLorebookTokenBudget,
} from "./lorebook-generation-runtime.js";
import { createAgentLorebookTriggerResolver } from "./agent-lorebook-triggers.js";
import {
  buildGmFormatReminder,
  buildRulesetRoleplayReminder,
  buildGmSceneState,
  insertStableGmInstructions,
  rulesetRestAskedFor,
} from "../game/gm-prompts.js";
import { gmTurnNotices } from "../game/gm-turn-notices.js";
import { createGameRollTagRegex, parseRollDiceToolResult, resolveGameDiceRequests } from "../game/dice.service.js";
import {
  checkIssuedD20s,
  checkRecordsAsHistoryNotes,
  loadSkillCheckModifierContext,
  noteEndedTracks,
  type EndedTracks,
  type SkillCheckModifierContext,
  playerSubmittedD20Faces,
  submittedRoomTurn,
  resolveSkillCheckTagsInContent,
} from "../game/skill-check-resolution.service.js";
import {
  gameTellsFights,
  loadRulesetRegistry,
  resolveGameRuleset,
  type ResolvedGameRuleset,
} from "../game/ruleset-registry.service.js";
import { createGameChanceStreamFilter } from "../game/chance-stream-filter.js";
import {
  buildGameSkillModifierView,
  createGameTurnChanceSession,
  isOneRequestDiceEnabled,
  mergeGameDiceTurnNotices,
  resolveGameTurnBranches,
  resolveGameTurnPlaceholders,
  runGameTurnChancePass,
  shouldNarrateGameDiceOutcome,
  summarizeGameDiceTurn,
} from "../game/one-request-dice.js";
import { keepDraftCosts, rewriteKeptCommandsNote } from "../game/dice-rewrite-costs.js";
import {
  isGameDicePoolEnabled,
  loadGameDicePoolSession,
  readGameDicePoolSettings,
  renderGameDicePoolPromptBlock,
  serializeGameDicePoolTurn,
  type GameDicePoolSession,
  type GameDicePoolTarget,
} from "../game/dice-pool.service.js";
import { createGameDicePoolsStorage } from "../storage/game-dice-pools.storage.js";
import type {
  GameDiceTurnNotice,
  GameFightRound,
  GenerationFallbackNotice,
  GenerationInfo,
} from "@marinara-engine/shared";
import { applyMapUpdateCommand, parseMapUpdateCommands, withActiveGameMapMeta } from "../game/map-position.service.js";
import { applyAllSegmentEdits } from "../game/segment-edits.js";
import type { CharacterData, ChatMetadata, GameMap, GameNpc, Lorebook, LorebookEntry } from "@marinara-engine/shared";
import {
  buildConversationProfileBlocks,
  readCharacterConvoFields,
  type ConversationProfileParticipant,
} from "../conversation/conversation-profiles.js";
import {
  filterPromptMessagesForCharacterAudience,
  filterPromptHistoryByMessageIds,
  insertBeforeFirstTurn,
  scopeIndividualGroupMessagesForTarget,
  scopeLorebookPromptMessagesForCharacter,
  selectHistoryMessagesForRecall,
  toProviderMessages,
  type GenerationPromptMessage,
} from "./prompt-message-scope.js";
import {
  EMPTY_CONVERSATION_CONTEXT_MACRO_SLOTS,
  decodeDeferredRelocationConditionals,
  isRelocationConditionOperand,
  relocationKeyForOperand,
  replaceConversationContextMacro,
  resolveConversationContextMacroSlots,
  type ConversationContextMacroSlots,
  type ConversationRelocationMacroKey,
} from "./conversation-context-macros.js";
import {
  deferConversationOutlets,
  fillConversationOutletMessages,
  isOutletConditionOperand,
  markConversationOutletImagesUsed,
  type ConversationOutlets,
} from "./conversation-outlets.js";
import {
  collectPastReasoningMetadata,
  limitPastReasoningMetadata,
  readChatCompletionsReasoningMetadata,
  rejectsFinalAssistantMessage,
  resolveStoredChatOptions,
  resolveStoredMaxTokens,
} from "./generation-parameters.js";
import { clampGenerationMaxOutputTokens } from "./output-token-limits.js";
import { withAlwaysOnThinkingHeadroom } from "./agent-generation-parameters.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../llm/connection-fallback-provider.js";
import {
  fitMessagesForModelAccess,
  resolveModelAccessPolicy,
  withHistoryLeftOutEarlier,
} from "./model-access-policy.js";
import { promptPreviewForAgents, resolveCustomWritableLorebookIds } from "./agent-prompt-runtime.js";
import {
  isCharacterActivityAgent,
  resolveAgentPipelineAgents,
  resolveEffectiveAgentSettings,
} from "./agent-resolution.js";
import { createReplyFallbackNotifier } from "../../routes/generate/fallback-notification.js";
import {
  applyChatModelOverride,
  readChatDeletedModel,
  readChatFollowsMain,
  readChatModelOverride,
  resolveChatConnectionOrFallback,
} from "./connection-resolution.js";
import { readJobFallback, visionCaptionSettings } from "./job-fallback.js";
import { readFeatureModelConnections } from "../storage/feature-model-connections.js";
import {
  GAME_MODE_AUTO_ATTACH_TOOL_NAMES,
  isChatToolResolved,
  readChatActiveToolIds,
  resolveChatToolsEnabled,
  resolveGenerationTools,
  resolveMainGenerationToolChoice,
} from "./tool-resolution-runtime.js";
import { resolveIdentityCharacterScopes } from "./identity-context-runtime.js";
import {
  buildCharacterMacroProfilesById,
  buildOtherPublicFacesBlock,
  injectIdentityFallbackMessages,
  loadCharacterPromptInfo,
  normalizeCharacterRpgStats,
  placeOtherPublicFacesBlock,
} from "./character-prompt-context.js";
import { injectSceneContextMessages, resolveSceneBusyCharacterIds } from "./scene-context-runtime.js";
import {
  buildCommittedTrackerSections,
  injectCommittedTrackerContext,
  personaStatEffectReader,
  shownPersonaStatEffects,
} from "./committed-tracker-context.js";
import {
  loadCharacterTrackerFieldsOff,
  loadPersonaStatsFieldSettings,
  omitPersonaStatsFieldsFromAgentContext,
  omitCharacterTrackerFieldsFromAgentContext,
  resolveLivePromptPools,
} from "../agents/agent-tracker-context.js";
import { loadPriorBeholderState } from "../agents/beholder-state.js";
import { gameGmPromptDecisionTexts, injectGameGmPromptRuntime } from "./game-gm-prompt-runtime.js";
import { mergeConversationCharacterMemories } from "./conversation-memory-context.js";
import { injectMemoryRecallContext, type MemoryRecallPromptWindow } from "./memory-recall-context.js";
import {
  applyIllustratorChatRunInterval,
  automaticVideoAllowed,
  claimAutomaticVideoRun,
  type AutomaticVideoRunClaim,
  loadVideoRunInterval,
  shouldSkipAgentByMessageInterval,
} from "./agent-cadence.js";
import {
  appendTrackerLorebookBatchContextKey,
  applyTrackerLorebookContextPolicy,
  getTrackerAgentTypes,
} from "./tracker-agent-context.js";
import { createAgentEventDispatcher, shouldDeferExpressionAgentEvent } from "./agent-event-dispatcher.js";
import { findLastUserMessageIdBefore } from "./message-history.js";
import {
  activeTextRewriteRunAgents,
  explicitlyRequestsTextRewrite,
  getTextRewritePendingState,
  isBuiltInTextRewriteAgentType,
  mergePairedBuiltInRewriteAgents,
  PROSE_GUARDIAN_PENDING_MESSAGE,
  shouldHoldForTextRewrite,
} from "./prose-guardian-settings.js";
import {
  agentWriteApprovalRequired,
  buildLorebookWriteApprovalProposal,
  buildSummaryWriteApprovalProposal,
  isAgentWriteApprovalEnvelope,
  stampLorebookWriteApprovalSource,
} from "../../routes/generate/agent-write-approval.js";
import { pickFromRandomPool } from "../connections/random-pool.js";
import { errorMessage, rollDieSecurely } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import {
  holdGeneration,
  stopHeldGenerations,
  waitForChatPackages,
} from "../capability-packages/capability-package-gates.js";

const PROFESSOR_MARI_INTERNAL_CHAT_MARKER = "professor-mari";
const INDIVIDUAL_CONVERSATION_LOREBOOK_TOKEN = "__MARINARA_INDIVIDUAL_CONVERSATION_LOREBOOK__";
/** How long a new request for a chat waits for that chat's stopped generation to unwind before refusing. */
const STOPPED_GENERATION_RELEASE_WAIT_MS = 10_000;

/** Trusted callers construct the request; this runner does not authorize remote participants. */
export type GenerationRunner = (
  request: SchemaInput<typeof generateRequestSchema>,
  output: GenerationOutput,
  roomContext?: GenerationRoomContext,
) => Promise<unknown>;

const SENT_SELFIE_MIME_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

/** A saved request body longer than this (pictures, a huge history) is left out; Peek prompt still shows its messages. */
const MAX_CACHED_REQUEST_BODY_CHARS = 2_000_000;

/** Why a chat's last generation failed, for a client whose stream broke off before it could say so (#11882). */
export interface GenerationFailure {
  /** The id the request came with, so a client never takes another turn's failure for its own. */
  stopId: string;
  /** The text of the stream's "error" event. */
  message: string;
}

/** How long a failure is kept: as long as a client waits for a generation it lost sight of. */
const GENERATION_FAILURE_KEPT_MS = 30 * 60_000;

/** The registries a generation shares with the routes that report on it or stop it. */
export interface GenerationRegistries {
  activeGenerations: Map<string, ActiveAgentRun>;
  activeAgentRuns: Map<string, Set<ActiveAgentRun>>;
  activeCustomLorebookReadBehindRuns: Set<string>;
  pendingTranslations: Map<string, number>;
  lastFailures: Map<string, GenerationFailure>;
}

export function createGenerationRunner(
  db: DB,
  {
    activeGenerations,
    activeAgentRuns,
    activeCustomLorebookReadBehindRuns,
    pendingTranslations,
    lastFailures,
  }: GenerationRegistries,
): GenerationRunner {
  const isDebug = logger.isLevelEnabled("debug");

  const chats = createChatsStorage(db);
  const advancedMemory = createAdvancedMemoryService(db);
  const connections = createConnectionsStorage(db);
  const presets = createPromptsStorage(db);
  const chars = createCharactersStorage(db);
  const agentsStore = createAgentsStorage(db);
  const gameStateStore = createGameStateStorage(db);
  const customToolsStore = createCustomToolsStorage(db);
  const lorebooksStore = createLorebooksStorage(db);
  const regexScriptsStore = createRegexScriptsStorage(db);
  const customEmojisStore = createCustomEmojisStorage(db);
  const customStickersStore = createCustomStickersStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  const personaGallery = createPersonaGalleryStorage(db);
  const appSettings = createAppSettingsStorage(db);

  type ActiveGeneration = ActiveAgentRun;

  const executeGeneration = async (
    request: Parameters<GenerationRunner>[0],
    reply: GenerationOutput,
    held: ReturnType<typeof holdGeneration>,
  ) => {
    const input = generateRequestSchema.parse(request);
    const chatGenerationTimeoutMs = getChatGenerationTimeoutMs();
    const requestDebug = input.debugMode === true;
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(requestDebug, message, ...args);
    };
    const turnGameDebugLog = (message: string, ...args: any[]) => {
      logDebugOverride(requestDebug || isDebugAgentsEnabled(), message, ...args);
    };

    const chat = await chats.getById(input.chatId);
    if (!chat) {
      return rejectGenerationOutput(reply, 404, { error: "Chat not found" });
    }
    const roomPolicy = currentRoomGeneration();
    try {
      // Recheck after the wrapper's await: Stop or a new hosting epoch invalidates stale work.
      resolveRoomGenerationPolicy(input.chatId, parseExtra(chat.metadata), roomPolicy?.characterIds ?? [], roomPolicy);
    } catch (error) {
      return rejectGenerationOutput(reply, 409, { error: (error as Error).message, code: "room_generation_required" });
    }
    if (roomPolicy) {
      const storedMeta = parseExtra(chat.metadata);
      if (
        parseJsonField<string[]>(chat.characterIds, []).some((id) => !roomPolicy.characterIds.includes(id)) ||
        (typeof storedMeta.gameGmCharacterId === "string" &&
          !roomPolicy.characterIds.includes(storedMeta.gameGmCharacterId))
      ) {
        return rejectGenerationOutput(reply, 409, {
          error: "The chat includes a character that has not been approved for this room.",
        });
      }
    }
    if (
      roomPolicy &&
      (input.userMessage !== null ||
        input.attachments.length > 0 ||
        input.impersonate ||
        input.regenerateMessageId ||
        input.continueMessageId ||
        input.turnGameBots ||
        input.pendingSpatialTransition ||
        input.agentInjectionOverrides.length > 0 ||
        (input.forCharacterId && !roomPolicy.characterIds.includes(input.forCharacterId)))
    ) {
      return rejectGenerationOutput(reply, 400, {
        error: "Room messages and actions must be committed by their participant coordinator.",
        code: "room_action_required",
      });
    }
    const requestChatMode = (chat.mode as ChatMode) ?? "roleplay";
    const managedParameterDefinitions = parseManagedGenerationParameterDefinitions(
      await appSettings.get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
    );
    if (requestChatMode === "conversation" && input.impersonate) {
      return rejectGenerationOutput(reply, 400, { error: "Impersonate is not available in Conversation mode" });
    }
    if (input.impersonateDraft) {
      // A message-box draft is the user's own words until they send it: nothing is saved, nothing moves the
      // scene, and no agent runs.
      if (
        !input.impersonate ||
        input.regenerateMessageId ||
        input.continueMessageId ||
        input.pendingSpatialTransition
      ) {
        return rejectGenerationOutput(reply, 400, {
          error: "An impersonate draft cannot regenerate, continue or move the scene",
        });
      }
      input.impersonateBlockAgents = true;
    }
    // Only a new turn advances the lorebook's sticky, cooldown, delay and ephemeral counters. A draft is not a turn
    // yet, and a reroll is another take on the same reply: it scans from the timing before that reply and puts its own
    // in place once its swipe is saved (#10187, #10188). Every scan reads and saves through `lorebookTurn`.
    const lorebookTurn = createLorebookTurn({
      chats,
      chatId: input.chatId,
      regenerateMessageId: input.regenerateMessageId,
      continueMessageId: input.continueMessageId,
      impersonateDraft: input.impersonateDraft,
    });
    const persistLorebookState = lorebookTurn.persist;
    // A reroll saves its swipe and puts that swipe's timing in place under one hold of the chat's swipe-selection queue,
    // which every swipe switch and swipe delete takes too (#10188). Between the two the new swipe is shown while the
    // chat still holds another swipe's timing: a switch there would take back a record never applied.
    const saveRerollSwipe = async <T>(save: () => Promise<T>, saved: (result: T) => unknown): Promise<T> => {
      if (!input.regenerateMessageId) return save();
      const messageId = input.regenerateMessageId;
      return withChatSwipeSelectionQueue(input.chatId, async () => {
        // The timing in place now is the shown swipe's, whichever the user picked while the reroll ran.
        const replaced = parseExtra((await chats.getMessage(messageId))?.extra).lorebookTimingChanges;
        const result = await save();
        const message = saved(result) as { id?: unknown; activeSwipeIndex?: unknown } | null | undefined;
        // Only the rerolled message's new swipe: another message this request saves has no record of this reroll.
        if (message?.id === messageId)
          await saveRerollLorebookTiming(
            messageId,
            typeof message.activeSwipeIndex === "number" ? message.activeSwipeIndex : 0,
            replaced,
          );
        return result;
      });
    };
    // The record goes on the new swipe, and its timing in place of `replaced`'s. When the timing cannot go in, the
    // swipe drops its record: the chat still holds other timing, and a record never applied would make every later
    // swipe switch miss. Without one, it behaves like a reply saved before records were kept. A failure here never
    // fails the reroll: its swipe is saved.
    const saveRerollLorebookTiming = async (messageId: string, swipeIndex: number, replaced: unknown) => {
      let outcome: Awaited<ReturnType<typeof lorebookTurn.commit>>;
      try {
        const record = await lorebookTurn.record();
        if (!record) return;
        await chats.updateMessageExtraForSwipe(messageId, swipeIndex, { lorebookTimingChanges: record });
        outcome = await lorebookTurn.commit(record, { messageId, swipeIndex }, replaced);
      } catch (error) {
        logger.error(error, "[lorebook] Could not put a reroll's timing in place");
        outcome = "stale";
      }
      if (outcome !== "stale") return;
      await chats
        .updateMessageExtraForSwipe(messageId, swipeIndex, { lorebookTimingChanges: null })
        .catch((error) => logger.error(error, "[lorebook] Could not clear a reroll's timing record"));
    };
    const spatialRequestError = validateSpatialGenerationRequest({
      mode: requestChatMode,
      origin: resolveSpatialGenerationOrigin(input),
      pendingSpatialTransition: input.pendingSpatialTransition,
      impersonate: input.impersonate,
      regenerateMessageId: input.regenerateMessageId,
      continueMessageId: input.continueMessageId,
    });
    if (spatialRequestError) {
      return rejectGenerationOutput(reply, spatialRequestError.statusCode, {
        error: spatialRequestError.error,
        code: spatialRequestError.code,
      });
    }
    if (input.regenerateMessageId && input.continueMessageId) {
      return rejectGenerationOutput(reply, 400, {
        error: "Choose either regenerateMessageId or continueMessageId, not both",
      });
    }
    const earlyMeta = roomGenerationMetadata(parseExtra(chat.metadata));
    // One reading per request: the restored speaker, the identity and the context all follow it (#6959).
    const groupGenerationMode = resolveGroupGenerationMode(requestChatMode, earlyMeta.groupChatMode);
    // A Grouped Character Exchange opener (#10835) is one request in which several characters talk. Naming the opener
    // as forCharacterId would make the reply theirs alone, so it is kept apart and only goes first.
    const groupExchangeOpenerId =
      requestChatMode === "conversation" &&
      input.autonomous === true &&
      input.autonomousIntentKey === "exchange_opener" &&
      groupGenerationMode === "merged" &&
      typeof input.forCharacterId === "string"
        ? input.forCharacterId
        : null;
    if (groupExchangeOpenerId) input.forCharacterId = null;
    let continueTargetMessage: any = null;
    if (input.continueMessageId) {
      if (input.impersonate) {
        return rejectGenerationOutput(reply, 400, { error: "Cannot continue a message while impersonating" });
      }
      continueTargetMessage = await chats.getMessage(input.continueMessageId);
      if (!continueTargetMessage || continueTargetMessage.chatId !== input.chatId) {
        return rejectGenerationOutput(reply, 404, { error: "Continued message not found" });
      }
      if (continueTargetMessage.role !== "assistant") {
        return rejectGenerationOutput(reply, 400, { error: "Only assistant messages can be continued" });
      }
      // Continuing a Get reply now or story answer keeps its prompt, and the replay saved after it keeps the bypass.
      input.presenceBypass ??=
        normalizeGenerationReplay(parseExtra(continueTargetMessage.extra).generationReplay)?.presenceBypass ?? null;
      if (
        !input.forCharacterId &&
        continueTargetMessage.characterId &&
        shouldRestoreRegenerationCharacterTarget(
          requestChatMode,
          groupGenerationMode,
          parseJsonField<string[]>(chat.characterIds, []),
        )
      ) {
        input.forCharacterId = continueTargetMessage.characterId;
      }
    }
    let conversationGenerationStartedAt: number | null = null;
    let conversationAssistantSaved = false;
    const conversationCustomEmojiUrlByName = new Map<string, string>();
    const conversationAssetVision = createConversationAssetVisionCatalog();
    const shouldAccountAutonomousGeneration =
      requestChatMode === "conversation" &&
      input.autonomous === true &&
      earlyMeta.internalAssistant !== PROFESSOR_MARI_INTERNAL_CHAT_MARKER &&
      !input.impersonate &&
      !input.regenerateMessageId;

    // A browser retry can replay the same queued /impersonate movement while
    // the first request is still finishing after its atomic commit. Resolve an
    // applied command before the active-generation rejection so that retry is
    // idempotent; unapplied commands still follow the normal concurrency guard.
    if (input.impersonate && input.pendingSpatialTransition) {
      try {
        const applied = await findAppliedSpatialOwnerTurn({
          chatId: input.chatId,
          transition: input.pendingSpatialTransition,
        });
        if (applied) {
          const recoveredMessage = await chats.getMessage(applied.messageId);
          if (!recoveredMessage || recoveredMessage.chatId !== input.chatId || recoveredMessage.role !== "user") {
            return rejectGenerationOutput(reply, 409, {
              error: "This movement was already applied, but its saved message could not be recovered.",
              code: "spatial_transition_already_applied",
            });
          }

          startSseReply(reply, { "X-Accel-Buffering": "no" });
          sendSseEvent(reply, { type: "content_replace", data: recoveredMessage.content });
          sendSseEvent(reply, {
            type: "spatial_transition_committed",
            data: {
              chatId: input.chatId,
              commandId: input.pendingSpatialTransition.commandId,
              currentLocationId: applied.snapshot.currentLocationId,
              definitionRevision: applied.snapshot.definitionRevision,
              ...(applied.travel ? { travel: applied.travel } : {}),
            },
          });
          sendSseEvent(reply, { type: "message_saved", data: recoveredMessage });
          sendSseEvent(reply, { type: "done", data: "" });
          endGenerationOutput(reply);
          return;
        }
      } catch (error) {
        if (error instanceof SpatialOwnerTurnError) {
          return rejectGenerationOutput(reply, error.statusCode, {
            error: error.message,
            code: error.code,
            ...(error.details ?? {}),
          });
        }
        throw error;
      }
    }

    // A Stop or an interrupt aborts the previous run, but its entry stays until that run unwinds (see /abort), so a
    // turn sent right after it would be refused and lost. Give a stopped run a moment to let go first.
    const stoppedGeneration = activeGenerations.get(input.chatId);
    if (stoppedGeneration?.abortController.signal.aborted) {
      const deadline = performance.now() + STOPPED_GENERATION_RELEASE_WAIT_MS;
      while (activeGenerations.get(input.chatId) === stoppedGeneration && performance.now() < deadline) {
        await sleep(100);
      }
    }
    // #11942: no Stop ends the save of a tracker backfill, and the reply reads what it saves.
    await Promise.allSettled([...(activeAgentRuns.get(input.chatId) ?? [])].map((run) => run.saving));
    if (activeGenerations.has(input.chatId)) {
      return rejectGenerationOutput(reply, 409, { error: "A generation is already in progress for this chat" });
    }
    // Stop was pressed between the wait for packages and this point.
    if (held.signal.aborted) return rejectGenerationOutput(reply, 499, { error: "Stopped before it started." });
    // Register immediately after the concurrency check. The rest of setup
    // awaits DB/connection work, so delaying this left a small double-submit
    // window where two requests for the same chat could both pass the guard.
    const abortController = new AbortController();
    const roomSignal = currentRoomGeneration()?.signal;
    const generationSignal = roomSignal
      ? AbortSignal.any([abortController.signal, roomSignal])
      : abortController.signal;
    const agentAbortController = new AbortController();
    const agentSignal = AbortSignal.any([generationSignal, agentAbortController.signal]);
    const generationId = crypto.randomUUID();
    const customLorebookReadBehindRunKeys = new Set<string>();
    const presenceSkips = new ConversationPresenceSkips();
    const activeGenerationRecord: ActiveGeneration = {
      abortController,
      agentAbortController,
      backendUrl: null,
      messageId: null,
      swipeIndex: null,
      presenceSkips,
      stopId: input.stopId,
    };
    activeGenerations.set(input.chatId, activeGenerationRecord);
    held.release();
    lastFailures.delete(input.chatId);
    const releaseActiveGeneration = () => {
      if (activeGenerations.get(input.chatId)?.abortController === abortController) {
        activeGenerations.delete(input.chatId);
      }
    };
    const moveToActiveAgentRuns = (messageId: string, swipeIndex: number) => {
      activeGenerationRecord.messageId = messageId;
      activeGenerationRecord.swipeIndex = swipeIndex;
      releaseActiveGeneration();
      const runs = activeAgentRuns.get(input.chatId) ?? new Set<ActiveGeneration>();
      runs.add(activeGenerationRecord);
      activeAgentRuns.set(input.chatId, runs);
    };
    const releaseActiveAgentRun = () => {
      const runs = activeAgentRuns.get(input.chatId);
      if (!runs) return;
      runs.delete(activeGenerationRecord);
      if (runs.size === 0) activeAgentRuns.delete(input.chatId);
    };
    const releaseActiveGenerationAndRethrow = (err: unknown): never => {
      releaseActiveGeneration();
      throw err;
    };

    if (input.regenerateMessageId) {
      const regenCandidate = await chats.getMessage(input.regenerateMessageId).catch(releaseActiveGenerationAndRethrow);
      if (regenCandidate?.chatId === input.chatId) {
        const replay = normalizeGenerationReplay(parseExtra(regenCandidate.extra).generationReplay);
        applyGenerationReplayToRegenerateInput(input, replay);
        const regenerationCharacterIds = parseJsonField<string[]>(chat.characterIds, []);
        if (
          !input.forCharacterId &&
          regenCandidate.characterId &&
          shouldRestoreRegenerationCharacterTarget(requestChatMode, groupGenerationMode, regenerationCharacterIds)
        ) {
          input.forCharacterId = regenCandidate.characterId;
        }
      }
    }
    const requestedNarrativeDirectorMode =
      input.narrativeDirectorMode === "random" || input.narrativeDirectorMode === "natural"
        ? input.narrativeDirectorMode
        : null;

    // Discord webhook URL (parsed once, used for mirroring below)
    // Stored encrypted (plain from older versions); the server resolves it, the browser only sees a mask.
    const discordWebhookUrl = readChatMetadataSecret(earlyMeta, "discordWebhookUrl");
    let pendingUserDiscordMsg = "";
    let currentTurnUserMessageId: string | null = null;
    let currentTurnUserMessage: Awaited<ReturnType<typeof chats.createMessage>> | null = null;
    let resolvedUserIdentity: Awaited<ReturnType<typeof resolveChatUserIdentity>> = null;
    let committedSpatialTransition: {
      commandId: string;
      currentLocationId: string | null;
      definitionRevision: number;
      travel?: ResolvedSpatialTravel;
    } | null = null;

    // What was texted in the story's DM chats since the last turn joins its history first (#11157), so the player's
    // message and the reply come after it. Only for a new turn, and never in a scene or a hosted room.
    let carriedStoryTexts: Array<NonNullable<Awaited<ReturnType<typeof chats.createMessage>>>> = [];
    if (
      requestChatMode === "roleplay" &&
      !input.impersonate &&
      !input.regenerateMessageId &&
      !input.continueMessageId &&
      !roomPolicy &&
      earlyMeta.sceneStatus !== "active"
    ) {
      try {
        carriedStoryTexts = await carryStoryTexts({
          roleplayId: input.chatId,
          // Retrying a failed reply answers the message already there: cards would land below it, so they wait a turn.
          defer:
            !input.userMessage &&
            !input.attachments?.length &&
            !input.pendingSpatialTransition &&
            (await chats.listMessages(input.chatId)).at(-1)?.role === "user",
          chats,
          characterName: characterNameLookup(chars),
          personaName: async () =>
            (
              await resolveChatUserIdentity(chars, {
                id: input.chatId,
                personaId: chat.personaId,
                personaCharacterId: chat.personaCharacterId,
                mode: requestChatMode,
              })
            )?.name ?? "User",
        });
      } catch (error) {
        // The turn goes on without them; the cursor hasn't moved, so the next turn brings them.
        logger.warn(error, "[story-texts] Could not add new DM texts to Roleplay %s", input.chatId);
      }
    }

    // Save user message — skip for impersonate (no real user message to save)
    if (!input.impersonate && (input.userMessage || input.attachments?.length || input.pendingSpatialTransition)) {
      // Commit game state: lock in the game state the user was seeing
      // Find the last assistant message's active swipe and commit its game state.
      // This ensures swipes/regens always use the state from the user's accepted turn.
      let spatialGameStateSnapshotId: string | null = null;
      const preMessages = await chats.listMessages(input.chatId).catch(releaseActiveGenerationAndRethrow);
      if (requestChatMode === "roleplay") {
        const messagesById = new Map(preMessages.map((message) => [message.id, message]));
        for (const run of activeAgentRuns.get(input.chatId) ?? []) {
          if (!run.messageId || run.swipeIndex === null) continue;
          const anchor = messagesById.get(run.messageId);
          if (!anchor || (anchor.activeSwipeIndex ?? 0) !== run.swipeIndex) {
            logger.info(
              "[agents] Cancelling work for abandoned swipe %s:%d before committing the next turn",
              run.messageId,
              run.swipeIndex,
            );
            run.abortController.abort();
          }
        }
      }
      for (let i = preMessages.length - 1; i >= 0; i--) {
        if (preMessages[i]!.role === "assistant") {
          const lastAsstMsg = preMessages[i]!;
          const gs = await gameStateStore
            .getByChatAndMessage(input.chatId, lastAsstMsg.id, lastAsstMsg.activeSwipeIndex)
            .catch(releaseActiveGenerationAndRethrow);
          if (gs && input.pendingSpatialTransition && requestChatMode === "game") {
            spatialGameStateSnapshotId = gs.id;
          } else if (gs) {
            await gameStateStore.commit(gs.id, gs.chatId).catch(releaseActiveGenerationAndRethrow);
          }
          break;
        }
      }

      let userMsg: Awaited<ReturnType<typeof chats.createMessage>>;
      if (input.pendingSpatialTransition) {
        try {
          const committed = await commitSpatialOwnerTurn({
            chatId: input.chatId,
            content: input.userMessage ?? "",
            transition: input.pendingSpatialTransition,
            gameStateSnapshotId: spatialGameStateSnapshotId,
            attachments: input.attachments,
          });
          userMsg = committed.message;
          committedSpatialTransition = {
            commandId: input.pendingSpatialTransition.commandId,
            currentLocationId: committed.snapshot.currentLocationId,
            definitionRevision: committed.snapshot.definitionRevision,
            ...(committed.travel ? { travel: committed.travel } : {}),
          };
        } catch (error) {
          releaseActiveGeneration();
          if (error instanceof SpatialOwnerTurnError) {
            return rejectGenerationOutput(reply, error.statusCode, {
              error: error.message,
              code: error.code,
              ...(error.details ?? {}),
            });
          }
          throw error;
        }
      } else {
        userMsg = await chats
          .createMessage({
            chatId: input.chatId,
            role: "user",
            characterId: null,
            content: input.userMessage ?? "",
            extra: {
              ...(input.submissionId ? { submissionId: input.submissionId } : {}),
              ...(input.attachments.length ? { attachments: input.attachments } : {}),
              ...(input.replyTo ? { replyTo: input.replyTo } : {}),
            },
          })
          .catch(releaseActiveGenerationAndRethrow);
      }
      // Every later selector, macro, agent and Discord mirror must use the durable public body.
      if (requestChatMode === "roleplay") input.userMessage = userMsg?.content ?? "";
      currentTurnUserMessageId = userMsg?.id ?? null;
      if (requestChatMode === "conversation") {
        recordUserActivity(input.chatId);
      }

      // Spatial owner-turn packages own message creation, so merge the
      // Engine-owned correlation into their durable row before generation.
      if (
        input.pendingSpatialTransition &&
        userMsg?.id &&
        (input.attachments.length > 0 || input.submissionId || input.replyTo)
      ) {
        const updatedUserMsg = await chats
          .updateMessageExtra(userMsg.id, {
            ...(input.attachments.length ? { attachments: input.attachments } : {}),
            ...(input.submissionId ? { submissionId: input.submissionId } : {}),
            ...(input.replyTo ? { replyTo: input.replyTo } : {}),
          })
          .catch(releaseActiveGenerationAndRethrow);
        if (updatedUserMsg) userMsg = updatedUserMsg;
      }

      // Snapshot Persona info for per-message tracking. Only Conversation may
      // fall back to the active Persona; Roleplay and Game can stay Persona-less.
      if (userMsg?.id) {
        const personaMessageId = userMsg.id;
        await withAvatarFileLifecycleLock(async () => {
          resolvedUserIdentity = await resolveChatUserIdentity(chars, {
            id: input.chatId,
            personaId: chat.personaId,
            personaCharacterId: chat.personaCharacterId,
            mode: requestChatMode,
          }).catch(releaseActiveGenerationAndRethrow);
          if (resolvedUserIdentity) {
            const updatedUserMsg = await chats
              .updateMessageExtra(personaMessageId, {
                personaSnapshot: {
                  personaId: resolvedUserIdentity.id,
                  source: resolvedUserIdentity.source,
                  name: resolvedUserIdentity.name,
                  description: resolvedUserIdentity.description,
                  personality: resolvedUserIdentity.personality,
                  scenario: resolvedUserIdentity.scenario,
                  backstory: resolvedUserIdentity.backstory,
                  appearance: resolvedUserIdentity.appearance,
                  avatarUrl: resolvedUserIdentity.avatarPath,
                  avatarCrop: resolvedUserIdentity.avatarCrop ? JSON.stringify(resolvedUserIdentity.avatarCrop) : null,
                  nameColor: resolvedUserIdentity.nameColor,
                  dialogueColor: resolvedUserIdentity.dialogueColor,
                  boxColor: resolvedUserIdentity.boxColor,
                },
              })
              .catch(releaseActiveGenerationAndRethrow);
            if (updatedUserMsg) userMsg = updatedUserMsg;
          }
        });
      }
      currentTurnUserMessage = userMsg;

      // Mirror user message to Discord (deferred — personaName resolved later)
      // A DM's turn shows only its public action there: the scene comes as the Game Master's reply, and the DM's
      // notes are secret.
      pendingUserDiscordMsg =
        discordWebhookUrl && input.userMessage
          ? requestChatMode === "game" &&
            gameDmSettingsFromMetadata(earlyMeta).mode !== "ai" &&
            hasGameDmTag(input.userMessage)
            ? gameDmPublicText(input.userMessage)
            : input.userMessage
          : "";
    }

    const impersonateConnectionOverride = input.impersonate
      ? input.impersonateConnectionId ||
        (await readFeatureModelConnections(db).catch(releaseActiveGenerationAndRethrow)).impersonateConnectionId
      : null;
    const fallbackConnectionId = input.connectionId || chat.connectionId;
    let connId = impersonateConnectionOverride || fallbackConnectionId;
    // Only a selection of the chat's own Model runs its catalog pick: not a Random or impersonate pick.
    let runsChatModel = !impersonateConnectionOverride && fallbackConnectionId === chat.connectionId;
    let memoryRecallConnectionId = connId === "random" ? "random" : undefined;

    if (connId === "random") {
      const pool = await connections.listRandomPool().catch(releaseActiveGenerationAndRethrow);
      if (!pool.length) {
        releaseActiveGeneration();
        return rejectGenerationOutput(reply, 400, { error: "No connections are marked for the random pool" });
      }
      const picked = pickFromRandomPool(pool);
      connId = picked.id;
    }

    const resolveGenerationConnection = async (connectionId: string) =>
      connectionId === LOCAL_SIDECAR_CONNECTION_ID
        ? createLocalSidecarGenerationConnection()
        : await connections.getWithKey(connectionId).catch(releaseActiveGenerationAndRethrow);

    // A chat without a Model (deleted, or never set) answers through the Main default, with the notice below.
    let conn = connId ? await resolveGenerationConnection(connId) : null;
    let unavailableModelNotice: GenerationFallbackNotice | null = null;
    if (!conn && impersonateConnectionOverride && connId === impersonateConnectionOverride && fallbackConnectionId) {
      logger.warn(
        "[generate] Impersonate connection override %s was not found; falling back to chat/request connection",
        impersonateConnectionOverride,
      );
      connId = fallbackConnectionId;
      runsChatModel = fallbackConnectionId === chat.connectionId;
      memoryRecallConnectionId = connId === "random" ? "random" : undefined;
      if (connId === "random") {
        const pool = await connections.listRandomPool().catch(releaseActiveGenerationAndRethrow);
        if (!pool.length) {
          releaseActiveGeneration();
          return rejectGenerationOutput(reply, 400, { error: "No connections are marked for the random pool" });
        }
        const picked = pickFromRandomPool(pool);
        connId = picked.id;
      }
      conn = connId ? await resolveGenerationConnection(connId) : null;
    }
    if (!conn) {
      // The Model is gone, or its Connection is off or needs a key: use a fallback and tell the user why.
      // The stream has not started yet; the notice is sent as an event once it does.
      conn = await resolveChatConnectionOrFallback(
        connections,
        connId || null,
        (notice) => {
          unavailableModelNotice = notice;
        },
        null,
        !connId && readChatFollowsMain(chat),
        // #9126: a chat whose own Model was deleted says so; one that never had a Model stays silent.
        readChatDeletedModel(chat),
      ).catch(releaseActiveGenerationAndRethrow);
      if (conn) connId = conn.id;
    }
    if (!conn) {
      releaseActiveGeneration();
      return rejectGenerationOutput(
        reply,
        400,
        connId ? { error: "API connection not found" } : { error: "No API connection configured for this chat" },
      );
    }
    if (runsChatModel && connId === chat.connectionId) {
      conn = applyChatModelOverride(conn, readChatModelOverride(chat));
    }

    const baseUrl = resolveBaseUrl(conn);
    if (!baseUrl) {
      releaseActiveGeneration();
      return rejectGenerationOutput(reply, 400, { error: "No base URL configured for this connection" });
    }
    // Impersonate's own "If it fails" Model answers first; unset, the Main fallback does.
    const impersonateFallbackConnection = impersonateConnectionOverride
      ? await readJobFallback(
          connections,
          await readFeatureModelConnections(db).catch(releaseActiveGenerationAndRethrow),
          "impersonateFallbackConnectionId",
          impersonateConnectionOverride,
        ).catch(releaseActiveGenerationAndRethrow)
      : null;
    const mainFallbackConnection =
      impersonateFallbackConnection ??
      (await connections.getFallbackForMain().catch(releaseActiveGenerationAndRethrow));
    const mainFallbackBaseUrl = mainFallbackConnection ? resolveBaseUrl(mainFallbackConnection) : "";
    const mainAccountName = await connectionAccountNameFor(db, conn);
    const mainFallbackAccountName = await connectionAccountNameFor(db, mainFallbackConnection);
    // Summary entries live in their own table (#10629); the prompt reads them from chatMeta with the other settings.
    const withChatSummaryEntries = async (raw: unknown): Promise<Record<string, unknown>> => ({
      ...roomGenerationMetadata(parseExtra(raw)),
      summaryEntries: await chats.getSummaryEntries(input.chatId, raw),
    });
    let chatMeta = await withChatSummaryEntries(chat.metadata).catch(releaseActiveGenerationAndRethrow);
    const requestTimeZone = normalizePromptTimeZone(input.userTimeZone);
    const storedPromptTimeZone = normalizePromptTimeZone(chatMeta.promptTimeZone);
    const conversationTimeZone =
      chat.mode === "conversation" ? normalizePromptTimeZone(chatMeta.conversationTimeZone) : undefined;
    const promptTimeZone = conversationTimeZone ?? requestTimeZone ?? storedPromptTimeZone;
    if (!input.autonomous && !conversationTimeZone && requestTimeZone && requestTimeZone !== storedPromptTimeZone) {
      try {
        const updatedChat = await chats.patchMetadata(
          input.chatId,
          (current) => ({ ...current, promptTimeZone: requestTimeZone }),
          { touchUpdatedAt: false },
        );
        if (updatedChat) chatMeta = await withChatSummaryEntries(updatedChat.metadata);
      } catch (err) {
        logger.warn(err, "[generate] Failed to remember timezone for chat %s", input.chatId);
      }
    }
    const currentBackgroundSource =
      input.currentBackground !== undefined ? input.currentBackground : chatMeta.background;
    const currentBackground =
      typeof currentBackgroundSource === "string" && currentBackgroundSource.trim()
        ? currentBackgroundSource.trim()
        : null;
    const promptNow = toZonedWallClockDate(new Date(), promptTimeZone);
    const excludePastReasoning = chatMeta.excludePastReasoning !== false;
    let encryptedReasoningItems: unknown[] | undefined;
    const imageCaptioningArgs = {
      chatMeta,
      fallbackConnectionId: connId,
      connections,
      ...visionCaptionSettings(await readFeatureModelConnections(db).catch(() => null)),
    };
    const imageCaptioningRuntime: ImageCaptioningRuntime = await resolveImageCaptioningRuntime(imageCaptioningArgs);
    let memoryRecallEmbeddingSource: Awaited<ReturnType<typeof resolveMemoryRecallEmbeddingSource>> | null = null;
    try {
      memoryRecallEmbeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
        chatMetadata: chatMeta,
        connectionId: memoryRecallConnectionId,
        activeConnection: conn,
        activeBaseUrl: baseUrl,
      });
    } catch (err) {
      logger.warn(err, "[memory-recall] Embedding source resolution failed; using default embedding path");
    }
    let memoryRecallVectorizerAvailable = memoryRecallEmbeddingSource !== null;
    if (!memoryRecallVectorizerAvailable) {
      try {
        memoryRecallVectorizerAvailable = await isMemoryRecallVectorizerAvailable(db, {
          chatMetadata: chatMeta,
          connectionId: memoryRecallConnectionId,
          activeConnection: conn,
          activeBaseUrl: baseUrl,
        });
      } catch (err) {
        logger.warn(err, "[memory-recall] Embedding availability check failed; memory recall will stay disabled");
      }
    }

    const activeGeneration = activeGenerations.get(input.chatId);
    if (activeGeneration?.abortController !== abortController) {
      abortController.abort();
      return rejectGenerationOutput(reply, 409, { error: "Generation ownership changed during setup" });
    }
    // Stop also asks a self-hosted server to end the reply; no other service gets that request.
    activeGeneration.backendUrl = localAbortAddress({ ...conn, baseUrl });

    startSseReply(reply, { "X-Accel-Buffering": "no" });
    for (const row of carriedStoryTexts) sendSseEvent(reply, { type: "message_saved", data: row });
    if (currentTurnUserMessage) {
      // Let the client replace its optimistic row before the user can edit it.
      sendSseEvent(reply, { type: "message_saved", data: currentTurnUserMessage });
    }
    if (committedSpatialTransition) {
      sendSseEvent(reply, {
        type: "spatial_transition_committed",
        data: { chatId: input.chatId, ...committedSpatialTransition },
      });
    }
    const notifyFallback = createReplyFallbackNotifier(reply);
    // A chat with a Model of its own failed on that Model, not on Main: the notice says so and "Fix" opens this
    // chat's model picker (QC7 p11-02).
    const chatOwnModelFailed = runsChatModel && !!chat.connectionId;
    const onFallback = (notice: GenerationFallbackNotice) =>
      notifyFallback(
        chatOwnModelFailed && notice.category === "main" ? { ...notice, scope: "chat", chatId: input.chatId } : notice,
      );
    // Assigned inside a callback, which flow analysis cannot see.
    const pendingFallbackNotice = unavailableModelNotice as GenerationFallbackNotice | null;
    if (pendingFallbackNotice) await onFallback(pendingFallbackNotice);

    let generationComplete = false;
    let restoredRoleplayInterruption = false;
    let clientDisconnected = false;
    const stopSseKeepalive = startSseKeepalive(reply);

    // A closed stream is not a Stop: a backgrounded mobile app drops its socket mid-run. Every generation kind,
    // impersonate included, keeps running and saves its reply for the client to recover; only POST /abort cancels.
    const onClose = () => {
      clientDisconnected = true;
      if (generationComplete) return;
      logger.info(
        "[generate] Client disconnected; generation will continue for %s chat: %s",
        requestChatMode,
        input.chatId,
      );
    };
    const detachCloseListener = onGenerationOutputClose(reply, onClose);
    // A socket that closed before the listener was attached never emits "close" again.
    if (!isSseReplyWritable(reply)) onClose();
    if (requestChatMode === "conversation" && !input.impersonate) {
      conversationGenerationStartedAt = markGenerationInProgress(input.chatId);
    }

    const recordSavedAutonomousGeneration = async (characterId: string | null | undefined) => {
      if (!shouldAccountAutonomousGeneration || !characterId) return;
      // The chain after the user's own message (#10936) uses no daily limit, but its replies count toward the cap.
      if (input.autonomousIntentKey === "exchange_after_user") {
        recordAutonomousExchangeTurn(input.chatId, true);
        return;
      }
      try {
        const updatedChat = await chats.patchMetadata(
          input.chatId,
          (current) => ({
            ...buildAutonomousDailyBudgetPatch(current, characterId),
            ...(isMessageIntent(input.autonomousIntentKey)
              ? buildIntentCooldownPatch(current, characterId, input.autonomousIntentKey)
              : {}),
            ...(input.autonomousIntentKey === "exchange_opener" ? buildExchangeOpenerPatch(current) : {}),
          }),
          { touchUpdatedAt: false },
        );
        recordAutonomousExchangeTurn(input.chatId, isExchangeReplyIntent(input.autonomousIntentKey));
        if (updatedChat) {
          chatMeta = await withChatSummaryEntries(updatedChat.metadata);
        }
      } catch (err) {
        logger.warn(err, "[generate] Failed to record autonomous accounting for chat %s", input.chatId);
      }
    };

    const sendProgress = (phase: string) => {
      sendSseEvent(reply, { type: "progress", data: { phase } });
    };
    // A pause of up to a minute, six times over, looks like a hang unless the chat says what it waits for (#11883).
    const onRateLimitPause: ChatOptions["onRateLimitPause"] = ({ attempt, delayMs, reason }) => {
      const phase = reason === "throttle" ? "throttled" : "rate_limited";
      sendSseEvent(reply, {
        type: "progress",
        data: { phase, attempt, maxAttempts: MAX_RATE_LIMIT_RETRIES, delayMs },
      });
    };

    const translationMessages = new Map<string, number>();
    const outputTranslationConfig =
      chatMeta.autoTranslate === true ? getChatTranslationConfig(input.chatId, chatMeta) : null;
    let translationAfterFailure = false;
    const dispatchAutomaticTranslations = (afterGenerationFailure = false) => {
      // Translation survives a passive disconnect but owns no SSE or generation
      // lock: a slow translation must not prevent the user from sending again.
      if (
        !outputTranslationConfig ||
        (!afterGenerationFailure && generationSignal.aborted) ||
        translationMessages.size === 0
      )
        return;
      const messagesToTranslate = [...translationMessages];
      translationMessages.clear();
      pendingTranslations.set(input.chatId, (pendingTranslations.get(input.chatId) ?? 0) + 1);
      // It outlives the request, so it is not the person's own action and never downloads Claude Code.
      void outsidePersonAction(async () => {
        try {
          for (const [messageId, swipeIndex] of messagesToTranslate) {
            if (!afterGenerationFailure && generationSignal.aborted) break;
            try {
              await translateGeneratedMessage(db, {
                chatId: input.chatId,
                messageId,
                swipeIndex,
                mode: requestChatMode,
                config: outputTranslationConfig,
                debugMode: requestDebug,
              });
            } catch (error) {
              // On a phone it waits for the person's permission, without a line at each reply.
              if (error instanceof ProviderPermissionError) continue;
              logger.warn(error, "[translate] Automatic translation failed for message %s", messageId);
            }
          }
        } finally {
          const remaining = (pendingTranslations.get(input.chatId) ?? 1) - 1;
          if (remaining > 0) pendingTranslations.set(input.chatId, remaining);
          else pendingTranslations.delete(input.chatId);
        }
      });
    };

    try {
      // Turn-game bot seats (UNO, etc.): drive the active game's bot players and
      // short-circuit the normal conversation pipeline. Gated by an explicit
      // flag so it can never affect a regular chat/roleplay generation.
      if (input.turnGameBots && requestChatMode === "conversation") {
        await runTurnGameBotTurns({
          db,
          chatId: input.chatId,
          conn,
          baseUrl,
          reply,
          signal: generationSignal,
          debugLog: turnGameDebugLog,
        });
        generationComplete = true;
        sendSseEvent(reply, { type: "done", data: "" });
        return;
      }

      // A reroll must see the complete input, even when its old swipe interrupted it.
      if (requestChatMode === "roleplay" && !input.impersonate && input.regenerateMessageId) {
        const previous = await chats.getMessage(input.regenerateMessageId);
        if (previous?.chatId === input.chatId) {
          const activity = getRoleplayCommandActivity(parseExtra(previous.extra));
          try {
            const restored = await chats.restoreRoleplayInterruption(previous.id, { permanent: false });
            restoredRoleplayInterruption = restored.restoredMessages.length > 0;
            for (const message of restored.restoredMessages) {
              sendSseEvent(reply, {
                type: "roleplay_interrupted_message",
                data: {
                  message,
                  previousContent: activity.find((item) => item.interruption?.targetMessageId === message.id)
                    ?.interruption?.interruptedContent,
                },
              });
            }
          } catch (error) {
            if (!(error instanceof RoleplayInterruptionConflictError)) throw error;
            logger.debug("[interrupt] Preserving edited input during regeneration: %s", error.message);
          }
        }
      }

      const chatMode = requestChatMode;
      // #9427: Roleplay only, and only for this impersonated turn.
      const impersonatePublicFaces =
        chatMode === "roleplay" && input.impersonate === true && input.impersonatePublicFaces === true;
      // The stored replay records what this turn sent, not a switch a Game chat ignored.
      input.impersonatePublicFaces = impersonatePublicFaces;
      const advancedMemorySettings = effectiveAdvancedMemorySettings(
        chatMode,
        normalizeAdvancedMemorySettings(chatMeta.advancedMemory),
      );
      const advancedMemoryEnabled = (chatMode === "roleplay" || chatMode === "game") && advancedMemorySettings.enabled;
      // A character never replies before Advanced Memory has decided who sees earlier messages (#7192).
      const decidesMessageVisibility =
        advancedMemoryEnabled &&
        advancedMemorySettings.autoMessageVisibility &&
        groupGenerationMode === "individual" &&
        parseJsonField<string[]>(chat.characterIds, []).length > 1;
      // A message-box draft changes nothing until it is sent, so it reads the visibility already saved.
      if (decidesMessageVisibility && !input.impersonateDraft) {
        await advancedMemory.settleMessageVisibility(input.chatId, {
          signal: generationSignal,
          debugMode: requestDebug,
        });
        // Show the decision on your new message now, not after every character has replied (#7349).
        const decided = currentTurnUserMessageId ? await chats.getMessage(currentTurnUserMessageId) : null;
        if (decided) sendSseEvent(reply, { type: "message_saved", data: decided });
      }
      const allChatMessages = (await chats.listMessages(input.chatId)).map((message) =>
        chatMode === "roleplay" && message.role === "user"
          ? { ...message, content: parseRoleplayUserCommands(message.content).content }
          : message,
      );
      // Resolve historical time before user start markers: later resets must not hide an older swipe target.
      const advancedTargetIndex =
        advancedMemoryEnabled && (input.regenerateMessageId || input.continueMessageId)
          ? allChatMessages.findIndex(
              (message) => message.id === (input.regenerateMessageId ?? input.continueMessageId),
            )
          : -1;
      const operationMessages =
        advancedTargetIndex >= 0 ? allChatMessages.slice(0, advancedTargetIndex + 1) : allChatMessages;
      const advancedSourcePrefix =
        advancedTargetIndex >= 0
          ? allChatMessages.slice(0, advancedTargetIndex + (input.continueMessageId ? 1 : 0))
          : allChatMessages;
      // Game memory reads the history as the GM gets it; the memory service shapes its own copy the same way.
      const advancedSourceMessages =
        advancedMemoryEnabled && chatMode === "game"
          ? gameAdvancedMemorySource(advancedSourcePrefix, chatMeta as Record<string, unknown>)
          : advancedSourcePrefix;
      if (advancedMemoryEnabled) {
        const memoryStatus = await advancedMemory.status(input.chatId);
        if (memoryStatus.missingKnowledgeCharacterIds.length) {
          // Confirm access before any pre-generation agent can receive ambiguous history.
          await advancedMemory.initialize(input.chatId, {
            signal: generationSignal,
            blocking: true,
            onProgress: (job) =>
              sendSseEvent(reply, { type: "advanced_memory_status", data: { chatId: input.chatId, job } }),
          });
          throw new Error(
            "Advanced memory: confirm the missing character knowledge ranges in Chat settings before generating.",
          );
        }
      }
      // "Run with summaries": card edits approved after a summary turn are applied on the next one, before the
      // prompt reads the card. Held edits whose chat no longer holds them (switch or summaries off) apply now.
      if (chatMode === "roleplay" && !input.continueMessageId && readHeldCardUpdates(chatMeta).length > 0) {
        const holdStill = agentRunsWithSummaries("card-evolution-auditor", chatMeta, chatMode);
        const beforeThisReply = input.regenerateMessageId
          ? allChatMessages.filter((message) => message.id !== input.regenerateMessageId)
          : allChatMessages;
        if (!holdStill || summaryTurnIsNext(chatMeta, beforeThisReply, true)) {
          try {
            await applyHeldCardUpdates(chats, chars, input.chatId);
          } catch (err) {
            logger.warn(err, "[card-evolution-auditor] could not apply held card edits");
          }
        }
      }
      const startsNewAssistantBubble =
        chatMode === "roleplay" &&
        !input.autonomous &&
        !input.regenerateMessageId &&
        !input.continueMessageId &&
        !input.impersonate &&
        !input.turnGameBots &&
        !input.userMessage?.trim() &&
        (input.attachments?.length ?? 0) === 0;
      const lorebookGenerationTriggers = resolveLorebookGenerationTriggers(input, chatMode);
      const supportsHiddenFromAI = chatMode === "conversation" || chatMode === "roleplay";
      const preferLatestVisibleGameState = shouldPreferLatestVisibleGameState(input);

      // Conversation-start filter: find the latest "isConversationStart" marker
      const { historyExtra, promptRow } = createPromptHistoryReader();
      let startIdx = 0;
      for (let i = operationMessages.length - 1; i >= 0; i--) {
        const extra = historyExtra(operationMessages[i]!);
        if (extra.isConversationStart) {
          startIdx = i;
          break;
        }
      }
      const scopedMessages = startIdx > 0 ? operationMessages.slice(startIdx) : operationMessages;
      let chatMessages = supportsHiddenFromAI
        ? scopedMessages.filter((message: any) => !isMessageHiddenFromAI({ extra: historyExtra(message) }))
        : scopedMessages;
      let lorebookKeeperMessages = chatMessages;
      // Pictures and clips in the chat, for a built-in decision model that reads them.
      // References only: nothing is read unless such a model is the one answering.
      const decisionMediaGallery = createGalleryStorage(db);
      const decisionMediaContext = {
        chatId: input.chatId,
        galleryImagePath: async (galleryId: string) => {
          const image = await decisionMediaGallery.getById(galleryId, input.chatId);
          return image ? resolveGalleryImagePath(image) : null;
        },
      };
      let regenMsg: any;
      // The influences this turn's Roleplay reply used: saved on the first reply saved, then marked used.
      let connectedInfluenceUse: Awaited<ReturnType<typeof injectConnectedConversationPromptBlocks>> | null = null;
      let regenerateUserMessage: SimpleMessage | null = null;
      let regenerateUserSourceMessage: SimpleMessage | null = null;

      // Regeneration as swipe: exclude the target message from context
      if (input.regenerateMessageId) {
        regenMsg = scopedMessages.find((m: any) => m.id === input.regenerateMessageId);
        if (!regenMsg) {
          sendSseEvent(reply, { type: "error", data: "Regenerated message not found" });
          return;
        }
        if (!canUseMessageForUserRegeneration({ message: regenMsg, supportsHiddenFromAI })) {
          sendSseEvent(reply, { type: "error", data: "Cannot regenerate a message hidden from AI" });
          return;
        }
        if (regenMsg.role === "user") {
          const attachments = normalizePromptAttachments(historyExtra(regenMsg));
          const attachmentInputs = await resolvePromptAttachmentInputs({
            content: typeof regenMsg.content === "string" ? regenMsg.content : "",
            attachments,
            imageCaptioning: imageCaptioningRuntime,
            signal: generationSignal,
            debugMode: requestDebug,
          });
          if (typeof regenMsg.id === "string" && attachmentInputs.updatedAttachments) {
            try {
              await chats.updateMessageExtra(regenMsg.id, { attachments: attachmentInputs.updatedAttachments });
              regenMsg.extra = {
                ...historyExtra(regenMsg),
                attachments: attachmentInputs.updatedAttachments,
              };
            } catch (error) {
              logger.warn(error, "[image-captioning] Failed to cache image captions for message %s", regenMsg.id);
            }
          }
          regenerateUserSourceMessage = {
            role: "user",
            content: attachmentInputs.content,
            ...(attachmentInputs.images.length ? { images: attachmentInputs.images } : {}),
            ...(attachmentInputs.files.length ? { files: attachmentInputs.files } : {}),
          };
        }
        chatMessages = chatMessages.filter((m: any) => m.id !== input.regenerateMessageId);
        lorebookKeeperMessages = lorebookKeeperMessages.filter((m: any) => m.id !== input.regenerateMessageId);
      }
      // #9999: until its new swipe is saved, the reply being regenerated still sits on the swipe it replaces, so every
      // lore read in this request treats it as having none: lore that reply's agents wrote must not steer its
      // replacement, reach an agent as known, or be written back under the new swipe. Once the new swipe is saved it
      // is the one that holds (set where the reply is saved), even if the user swipes back while agents still run.
      const loreSwipeOverride = input.regenerateMessageId
        ? new Map<string, number>([[input.regenerateMessageId, -1]])
        : undefined;

      const regenerateContextCutoff =
        input.regenerateMessageId && typeof regenMsg?.createdAt === "string" ? regenMsg.createdAt : null;
      const roleplayTimelineEnd = input.regenerateMessageId ?? input.continueMessageId;
      const roleplayTimelineIndex = roleplayTimelineEnd
        ? scopedMessages.findIndex((message) => message.id === roleplayTimelineEnd)
        : -1;
      const roleplayTimeline = [
        ...(roleplayTimelineIndex < 0
          ? scopedMessages
          : scopedMessages.slice(0, roleplayTimelineIndex + (input.continueMessageId ? 1 : 0))),
      ];
      if (chatMode === "roleplay" && roleplayTimelineIndex >= 0) {
        // A swipe starts before its source; a continuation includes only the selected reply.
        // Public documents must use the same boundary as private notes and trackers.
        const timelineIds = new Set(roleplayTimeline.map((message) => message.id));
        chatMessages = chatMessages.filter((message) => timelineIds.has(message.id));
        lorebookKeeperMessages = lorebookKeeperMessages.filter((message) => timelineIds.has(message.id));
      }
      if (isRoleplaySummaryMode(chatMode) && !advancedMemoryEnabled) {
        chatMessages = capSummarizedHistory(chatMessages, chatMeta, {
          excludeMessageIds: input.regenerateMessageId ? [input.regenerateMessageId] : undefined,
          allMessages: allChatMessages,
        }).messages;
        chatMessages = retireStoredHistory(
          chatMessages,
          allChatMessages,
          await resolveStoredThroughIds({
            chatId: input.chatId,
            chatMeta,
            agentsStore,
            longTermMemoryStoredThrough: longTermMemoryStoredThroughMessageId,
          }),
          {
            tail: resolveRetireStoredTail(chatMeta.retireStoredTailMessages),
            step: normalizeHistoryDropStep(chatMeta.historyDropStep),
          },
        );
      }
      const promptLastGenerationType = resolvePromptLastGenerationType(input);
      const promptIdleDuration = resolvePromptIdleDuration(chatMessages, {
        excludeMessageId: currentTurnUserMessageId,
      });
      const visibleGameStateAnchor = input.regenerateMessageId
        ? resolveRegenerationGameStateAnchor(scopedMessages, input.regenerateMessageId)
        : resolveVisibleGameStateAnchor(allChatMessages);
      const gameStateGenerationOptions = {
        preferLatestVisible: preferLatestVisibleGameState,
        visibleAnchor: visibleGameStateAnchor,
        excludeMessageId: input.regenerateMessageId ?? null,
        fallbackMessageIds: resolveRegenerationGameStateFallbackMessageIds(scopedMessages, input.regenerateMessageId),
      };
      const hierarchicalMapsEnabledForChat = isHierarchicalMapsEnabledForChat(chatMeta);
      const acceptedSpatialTravel = committedSpatialTransition?.travel ?? null;
      const ownerSpatialProjectionPromise = resolveOwnerSpatialProjection(
        input.chatId,
        input.regenerateMessageId
          ? { beforeMessageId: input.regenerateMessageId, acceptedTravel: acceptedSpatialTravel }
          : input.continueMessageId
            ? { throughMessageId: input.continueMessageId, acceptedTravel: acceptedSpatialTravel }
            : { acceptedTravel: acceptedSpatialTravel },
        chatMeta,
      );
      // The walk this turn tells: a regeneration tells its reply's own again, else a new
      // turn tells the walk the game has pending. A continuation and the player's own turn tell none.
      const turnWalkPromise: Promise<WorldWalk | null> =
        chatMode === "game" && !input.impersonate && !input.continueMessageId
          ? (async () => {
              if (input.regenerateMessageId) {
                const replaced = await chats.getMessage(input.regenerateMessageId);
                const own = worldWalkSchema.safeParse(parseExtra(replaced?.extra).worldWalk);
                if (own.success) return own.data;
              }
              return worldWalkFromMetadata(chatMeta);
            })()
          : Promise.resolve(null);
      // The visit in town this turn tells, as the walk is told.
      const turnVisitPromise: Promise<WorldTownVisit | null> =
        chatMode === "game" && !input.impersonate && !input.continueMessageId
          ? (async () => {
              if (input.regenerateMessageId) {
                const replaced = await chats.getMessage(input.regenerateMessageId);
                const own = worldTownVisitSchema.safeParse(parseExtra(replaced?.extra).worldTownVisit);
                if (own.success) return own.data;
              }
              return worldTownVisitFromMetadata(chatMeta);
            })()
          : Promise.resolve(null);
      // A walk on a dungeon map and a leaving this turn tells, as the town visit is told. A regeneration
      // tells again what the reply it replaces told.
      const turnDungeonPromise: Promise<{
        walk: GameDungeonWalk | null;
        left: string | null;
        restore?: { map: GameDungeonMap | null; view: string | null };
      }> =
        chatMode === "game" && !input.impersonate && !input.continueMessageId
          ? (async () => {
              if (input.regenerateMessageId) {
                const replaced = parseExtra((await chats.getMessage(input.regenerateMessageId))?.extra);
                // The reply being replaced opened or left a map: this telling starts from the map as it
                // stood before it. Only in the prompt for now: it is kept once the new reply is saved, so a
                // regeneration that fails leaves the reply it would replace as it was.
                const before = replaced.dungeonBefore as { map?: unknown; view?: unknown } | undefined;
                let restore: { map: GameDungeonMap | null; view: string | null } | undefined;
                if (before && typeof before === "object") {
                  restore = {
                    map: gameDungeonMapFromMetadata({ gameDungeonMap: before.map }),
                    view: typeof before.view === "string" ? before.view : null,
                  };
                  chatMeta.gameDungeonMap = restore.map;
                  chatMeta.gameDungeonView = restore.view;
                  chatMeta.gameDungeonWalk = null;
                  chatMeta.gameDungeonLeft = null;
                }
                const walk = gameDungeonWalkSchema.safeParse(replaced.dungeonWalk);
                const left = typeof replaced.dungeonLeft === "string" ? replaced.dungeonLeft : null;
                if (walk.success || left) return { walk: walk.success ? walk.data : null, left, restore };
                if (restore) return { walk: null, left: null, restore };
              }
              return {
                walk: gameDungeonWalkFromMetadata(chatMeta),
                left: typeof chatMeta.gameDungeonLeft === "string" ? chatMeta.gameDungeonLeft : null,
              };
            })()
          : Promise.resolve({ walk: null, left: null });
      // The story's turn: what its script trips before this reply, read once (when the
      // prompt is built, the player named by then) for the Game Master's prompt and for the reply, so both
      // tell the same turn. A continuation trips nothing, as it tells no walk.
      // The Game Master's intro message (1.339), on the reply that opens the game: the Experience's when its
      // creator locked it, else what the setup chose, else the Experience's own. A new session of a game
      // already under way opens with none.
      let gameIntroRead: Promise<GameIntro | null> | undefined;
      const gameIntroNow = () =>
        (gameIntroRead ??=
          chatMode === "game" && !input.impersonate && !input.continueMessageId
            ? (async () => {
                const game = await loadGameWorld(db, input.chatId, chatMeta);
                // The Experience's own intro (1.372) first, then its story's (1.339).
                const intro = gameIntroFor(
                  readGameIntro(chatMeta.gameExperienceIntro) ??
                    (game ? gameStoryFromMetadata(chatMeta, game)?.intro : undefined),
                  readGameIntroChoice(chatMeta.gameIntro),
                );
                if (!intro) return null;
                const replies = await gameRepliesBefore(db, input.chatId, input.regenerateMessageId ?? null);
                return replies.carried || replies.all.some((reply) => reply.trim()) ? null : intro;
              })().catch((error) => {
                logger.warn(error, "[game/intro] Intro for chat %s could not be read", input.chatId);
                return null;
              })
            : Promise.resolve(null));
      let turnStoryRead:
        Promise<{ story: StoryScript; game: GameWorld; turn: StoryTurn; item?: StoryItemLabel } | null> | undefined;
      const turnStory = () =>
        (turnStoryRead ??=
          chatMode === "game" && !input.impersonate && !input.continueMessageId
            ? (async () => {
                const game = await loadGameWorld(db, input.chatId, chatMeta);
                const story = gameStoryFromMetadata(chatMeta, game);
                if (!game || !story) return null;
                const replies = await gameRepliesBefore(db, input.chatId, input.regenerateMessageId ?? null);
                const walk = await turnWalkPromise;
                const visit = await turnVisitPromise;
                const dungeonWalk = (await turnDungeonPromise).walk;
                const before = replies.ledger;
                const town = visit ? worldTown(game, visit.settlementId, worldPresent(game, before)) : null;
                // The walk and the visit this turn tells, as their tags will stand before the reply.
                const walkTags = walk ? worldWalkTags(game, walk) : "";
                const visitTags = visit && town ? worldTownVisitTags(town, visit) : "";
                const told =
                  walk && visit && visit.settlementId !== walk.to ? visitTags + walkTags : walkTags + visitTags;
                const toldEntries = readToldLedger(told);
                const present = worldPresent(game, [...before, ...toldEntries]);
                const own = replies.all.slice(replies.carried?.tags ? 1 : 0);
                // The ruleset's items the story gives by id (1.343), read only when it gives any.
                const givesById = storyGivesById(story);
                const book = givesById
                  ? await loadGameInventoryItemBook(db, { chatId: input.chatId }, "game-master")
                  : undefined;
                const item: StoryItemLabel | undefined = book
                  ? (ref) => {
                      // A bare entry id (1.370) is the first catalog's entry of that id the game offers.
                      const id = storyIsRef(ref)
                        ? ref
                        : book.entries.find((entry) => entry.item.endsWith(`/${ref}`) && book.offers(entry.item))?.item;
                      return id && book.offers(id) ? book.itemOf(id)?.name : undefined;
                    }
                  : undefined;
                // The party's sheets, read only for exposures that ask a save or are kept off by a shade.
                const exposureSheets = story.exposures.some((exposure) => exposure.save || exposure.sparedByShade)
                  ? await loadStoryExposureSheets(db, input.chatId, {
                      live: parseStoredRulesetLive((await turnStartRulesetSnapshot())?.rulesetLive),
                      regenerateMessageId: input.regenerateMessageId ?? null,
                    })
                  : null;
                const storyTold = storyTurn(story, {
                  item,
                  game,
                  replies: replies.all,
                  repliesBefore: (replies.carried?.replies ?? 0) + own.length,
                  latest: own.filter((reply) => reply.trim()).at(-1) ?? replies.carried?.last ?? null,
                  told: toldEntries,
                  added: present.places,
                  day: present.day,
                  fight: storyFightOutcome(replies.player),
                  narratedFights: await gameTellsFights(chatMeta),
                  broke: storyFightBroken(replies.player),
                  playerName: personaName,
                  // Who of the world travels with the party (its tracked people), and what the player
                  // says, for party conditions and what people know (1.348, 1.349).
                  party: storyPartyNames(chatMeta),
                  partySize: gamePartySize(chatMeta, await gameNoncombatants(db, input.chatId, chatMeta)),
                  // What items' uses spent of story numbers in fights (1.359), recorded this turn.
                  spends: gameStorySpends(chatMeta),
                  // The game's clock, for what being in a place does over time (1.362).
                  clock: gameClockMinutes(chatMeta.gameTime),
                  // A shade carried lit (1.365), for the exposures it keeps off.
                  shade: storyPartyCarriesShade(exposureSheets),
                  player: input.userMessage ?? null,
                  // The cells this turn's walks walked (map events): in town, and on a map made by hand.
                  steps: [
                    ...(visit?.steps ?? []).map((step) => ({ place: visit!.settlementId, ...step })),
                    ...(dungeonWalk?.place
                      ? (dungeonWalk.steps ?? []).map((step) => ({ place: dungeonWalk.place!, ...step }))
                      : []),
                  ],
                });
                // The saves its exposures owe (1.364), rolled off the sheets this turn starts from.
                let turn = rollStoryExposureSavesWith(exposureSheets, chatMeta, storyTold);
                // Held Ground let go (1.369): a fight that let it go has rolled what came due; one still
                // unfinished on it lets it go on its next step; otherwise the party's Owing is rolled here.
                // A release left for a fight that ended (or was left) before its next step is settled
                // here too, out of the fight.
                const released = turn.released;
                const unfinished = await heldGroundFightUnfinished(db, input.chatId);
                const owingSheets = async () =>
                  exposureSheets ??
                  (await loadStoryExposureSheets(db, input.chatId, {
                    live: parseStoredRulesetLive((await turnStartRulesetSnapshot())?.rulesetLive),
                    regenerateMessageId: input.regenerateMessageId ?? null,
                  }));
                const left = pendingRelease(chatMeta);
                if (left && unfinished !== "unknown" && left.fight !== unfinished) {
                  const { fight: _fight, ...owed } = left;
                  turn = settlePendingReleaseWith(owed.owing ? await owingSheets() : null, chatMeta, turn, owed);
                  await dropHeldGroundPending(db, input.chatId);
                }
                if (released) {
                  if (heldGroundReleasedInFight(chatMeta, released, replies.all.length)) {
                    turn = {
                      ...turn,
                      tells: [
                        ...turn.tells,
                        `${released.label ?? "Held Ground"} was let go in the fight, and what came due was rolled there.`,
                      ],
                    };
                  } else if (unfinished === "unknown") {
                    // The fight could not be read: nothing is rolled or parked on a guess, and the Game
                    // Master settles it by the ruleset's own rules.
                    turn = {
                      ...turn,
                      tells: [
                        ...turn.tells,
                        `${released.label ?? "Held Ground"} has let go, but the fight on it could not be read, so the Engine rolled nothing. Settle what comes due by the ruleset's own rules.`,
                      ],
                    };
                  } else if (unfinished) {
                    await keepHeldGroundPending(db, input.chatId, released, unfinished);
                    turn = {
                      ...turn,
                      tells: [
                        ...turn.tells,
                        `${released.label ?? "Held Ground"} lets go of the fight still being fought on it: the Engine settles what comes due on its next step.`,
                      ],
                    };
                  } else if (released.owing) {
                    turn = rollStoryOwingWith(await owingSheets(), chatMeta, turn);
                  }
                }
                return { story, game, item, turn };
              })()
            : Promise.resolve(null));
      const turnHour = Number((chatMeta.gameTime as { hour?: unknown } | undefined)?.hour ?? 8) || 0;
      // Taken before the tracker baseline below is read, so a pick between the two still counts as made since.
      const npcPortraitsAtStart = (chatMeta.trackerNpcPortraits ?? {}) as NonNullable<
        ChatMetadata["trackerNpcPortraits"]
      >;
      const rawSelectedGameStateSnapshotPromise = gameStateStore.getForGeneration(
        input.chatId,
        gameStateGenerationOptions,
      );
      const selectedGameStateSnapshotPromise = Promise.all([
        rawSelectedGameStateSnapshotPromise,
        ownerSpatialProjectionPromise,
      ]).then(([snapshot, projection]) => projectGameSnapshotLocation(snapshot, projection));
      const selectedGameStateForPrompt = async (): Promise<Record<string, unknown> | null> => {
        const row = await selectedGameStateSnapshotPromise;
        return row ? (parseGameStateRow(row as Record<string, unknown>) as unknown as Record<string, unknown>) : null;
      };

      // Context message limit (from chat metadata, off by default)
      const lorebookKeeperSettings = getLorebookKeeperSettings(chatMeta);
      const contextMessageLimit = chatMeta.contextMessageLimit as number | null;
      // Advanced Memory sizes the history itself and hides the step control, so a saved step must not cut its Max messages.
      const historyDropStep = advancedMemoryEnabled ? 1 : normalizeHistoryDropStep(chatMeta.historyDropStep);
      if (
        !advancedMemoryEnabled &&
        contextMessageLimit &&
        contextMessageLimit > 0 &&
        chatMessages.length > contextMessageLimit
      ) {
        chatMessages = applyContextMessageLimitWithPins(chatMessages, contextMessageLimit, undefined, historyDropStep);
      }
      const pastReasoning = collectPastReasoningMetadata(
        chatMessages,
        { ...chatMeta, pastReasoningLimit: 0 },
        conn.provider,
        conn.model,
      );

      // Ordinary reasoning stays on visible history messages. Only a generated
      // command-only anchor needs the legacy continuity slot when its text is hidden.
      if (!excludePastReasoning) {
        for (let i = scopedMessages.length - 1; i >= 0; i--) {
          const message = scopedMessages[i]!;
          if (message.role !== "assistant" || message.id === input.regenerateMessageId) continue;
          const extra = historyExtra(message);
          if (extra.hiddenFromAI === true && extra.commandOnly !== true) continue;
          if (
            extra.commandOnly === true &&
            Array.isArray(extra.encryptedReasoning) &&
            extra.encryptedReasoning.length
          ) {
            encryptedReasoningItems = extra.encryptedReasoning;
          }
          break;
        }
      }

      // Agent activation is request-scoped. Resolve the configured set once so
      // character routers can run before prompt assembly and every later pass
      // uses the same visible Agent list.
      logger.info("[generate] chatId=%s, chatMode=%s", input.chatId, chatMode);
      const activeMusicPlayerSource =
        input.musicPlayerEnabled === false ? null : normalizeMusicPlayerSource(input.musicPlayerSource);
      const chatEnableAgents = shouldEnableAgentsForGeneration({
        chatEnableAgents: chatMeta.enableAgents === true,
        impersonate: input.impersonate,
        impersonateBlockAgents: input.impersonateBlockAgents,
      });
      const personaFieldSettings = await loadPersonaStatsFieldSettings(agentsStore);
      const roleplayCommandAgentIds = new Set(
        chatMode === "roleplay" && !input.impersonate ? commandAgentIds(chatMode, chatMeta) : [],
      );
      if (!activeMusicPlayerSource) roleplayCommandAgentIds.delete("spotify");
      const persistedChatActiveAgentIds: string[] = Array.isArray(chatMeta.activeAgentIds)
        ? (chatMeta.activeAgentIds as string[])
        : [];
      const gameMusicDjEnabled = usesGameMusicDj(chatMode, chatMeta);
      const gameSpotifyMusicEnabled = gameMusicDjEnabled && activeMusicPlayerSource === "spotify";
      const normalizedPersistedChatActiveAgentIds = persistedChatActiveAgentIds.map((agentId) =>
        agentId === "youtube" ? "spotify" : agentId,
      );
      if (gameMusicDjEnabled && !normalizedPersistedChatActiveAgentIds.includes("spotify")) {
        normalizedPersistedChatActiveAgentIds.push("spotify");
      }
      const rawChatActiveAgentIds: string[] = filterGameInternalAgentIds(
        chatMode,
        normalizedPersistedChatActiveAgentIds,
      )
        .filter((agentId) => isAgentAvailableInChatMode(chatMode, agentId) && roomAgentAllowed(agentId))
        .filter((agentId) => !(gameSpotifyMusicEnabled && agentId === "spotify"));
      const customAgentImportsEnabled = (await getCustomAgentImportPolicy(db)).enabled;
      const allConfiguredPromptAgents =
        (chatEnableAgents && rawChatActiveAgentIds.length > 0) || roleplayCommandAgentIds.size > 0
          ? await agentsStore.list()
          : [];
      const skippedImportedPromptAgents = customAgentImportsEnabled
        ? []
        : allConfiguredPromptAgents.filter((agent) => isExternallyImportedAgent(agent.type, agent.settings));
      if (skippedImportedPromptAgents.length > 0) {
        logger.debug(
          "[agents] Skipping %d externally imported Agent configurations because custom imports are disabled",
          skippedImportedPromptAgents.length,
        );
      }
      const configuredPromptAgents = allConfiguredPromptAgents.filter(
        (agent) =>
          roomAgentAllowed(agent.type, parseExtra(agent.settings)) &&
          (!isExternallyImportedAgent(agent.type, agent.settings) || customAgentImportsEnabled),
      );
      const deletedBuiltInAgentTypes = new Set(
        configuredPromptAgents
          .filter((agent) => BUILT_IN_AGENTS.some((builtIn) => builtIn.id === agent.type))
          .filter((agent) => isAgentConfigDeleted(agent.settings))
          .map((agent) => agent.type as string),
      );
      const chatActiveAgentIds = rawChatActiveAgentIds.filter((agentId) => !deletedBuiltInAgentTypes.has(agentId));
      // The prompt shows a tracker's data for a custom agent that stands in for it too (#11762). The agents' own
      // context keeps going by the trackers that are on.
      const shownTrackers = resolveShownTrackers({
        chatMode,
        activeAgentIds: chatActiveAgentIds,
        configuredAgents: configuredPromptAgents,
        agentImportsEnabled: customAgentImportsEnabled,
        personaFieldSettings,
      });
      const livePromptPools = {
        agentsEnabled: chatEnableAgents,
        characterFieldsOff: await loadCharacterTrackerFieldsOff(agentsStore),
        readSnapshot: () => rawSelectedGameStateSnapshotPromise,
      };
      const { personaPoolsLive, liveCharacterPoolKeys } = await resolveLivePromptPools({
        ...livePromptPools,
        ...shownTrackers,
      });
      const agentLivePools = await resolveLivePromptPools({
        ...livePromptPools,
        activeAgentIds: chatActiveAgentIds,
        personaFieldSettings,
      });
      const agentPromptTemplateSelections = normalizeAgentPromptTemplateSelectionMap(chatMeta.agentPromptTemplateIds);
      const hasPerChatAgentList = chatActiveAgentIds.length > 0;
      const perChatAgentSet = new Set(chatActiveAgentIds);
      const effectiveAgentSettingsById = new Map<string, Record<string, unknown>>();
      const characterActivityAgentConfigs: typeof configuredPromptAgents = [];
      const pipelineConfiguredPromptAgents: typeof configuredPromptAgents = [];
      for (const agent of configuredPromptAgents) {
        const settings = resolveEffectiveAgentSettings({
          agentType: agent.type,
          settings: agent.settings,
          activeMusicPlayerSource,
          chatMetadata: chatMeta,
          chatCharacterIds: parseJsonField<string[]>(chat.characterIds, []),
        });
        effectiveAgentSettingsById.set(agent.id, settings);
        (isCharacterActivityAgent(agent.type, agent.phase, settings)
          ? characterActivityAgentConfigs
          : pipelineConfiguredPromptAgents
        ).push(agent);
      }
      const activeAgentOrder = new Map(chatActiveAgentIds.map((agentId, index) => [agentId, index]));
      characterActivityAgentConfigs.sort(
        (left, right) =>
          (activeAgentOrder.get(left.type) ?? Number.MAX_SAFE_INTEGER) -
          (activeAgentOrder.get(right.type) ?? Number.MAX_SAFE_INTEGER),
      );

      const isGoogleProvider = conn.provider === "google" || conn.provider === "google_vertex";
      const persistPromptAttachmentCaptions = async (
        messageId: string | null,
        updatedAttachments: PromptAttachment[] | null,
      ) => {
        if (!messageId || !updatedAttachments) return;
        try {
          // Captioning waits on the vision model. Merge only its caption fields into the message as it is now (read
          // inside the message's patch queue, which version selection also holds), and only where the attachment still
          // shows the same picture: another version picked meanwhile stays.
          let merged = false;
          await chats.updateMessageExtra(messageId, (existing) => {
            const currentAttachments = existing.attachments;
            if (!Array.isArray(currentAttachments)) return null;
            const pictureOf = (attachment: PromptAttachment | undefined) =>
              attachment?.galleryId ?? attachment?.url ?? attachment?.data ?? null;
            const attachments = currentAttachments.map((attachment: unknown, index: number) => {
              const captioned = updatedAttachments[index];
              if (!attachment || typeof attachment !== "object" || !captioned) return attachment;
              if (pictureOf(attachment as PromptAttachment) !== pictureOf(captioned)) return attachment;
              const captionFields = Object.fromEntries(
                Object.entries(captioned).filter(([key]) => key.startsWith("imageCaption")),
              );
              return { ...attachment, ...captionFields };
            });
            merged = true;
            return { attachments };
          });
          return merged;
        } catch (error) {
          logger.warn(error, "[image-captioning] Failed to cache image captions for message %s", messageId);
          return false;
        }
      };
      // Selfies live in the chat gallery, not inline, so captioning reads the file.
      const sentSelfieGallery = createGalleryStorage(db);
      const readSentSelfieDataUrl = async (attachment: PromptAttachment): Promise<string | null> => {
        if (!attachment.galleryId) return null;
        const image = await sentSelfieGallery.getById(attachment.galleryId, input.chatId);
        const filePath = image ? resolveGalleryImagePath(image) : null;
        if (!filePath) return null;
        const mimeType = SENT_SELFIE_MIME_TYPES[hostExtname(filePath).slice(1).toLowerCase()];
        if (!mimeType) return null;
        return `data:${mimeType};base64,${bytesToBase64(await readFileBytes(filePath))}`;
      };
      // ponytail: only the newest selfie messages are captioned, so a long chat (or a changed caption
      // model) never queues a caption call per old selfie before the reply; older selfies keep a saved
      // caption or use their image prompt. Raise the count or caption in the background if that falls short.
      const selfieCaptionMessageIds = new Set(
        chatMessages
          .filter(
            (message: any) =>
              // A selfie of the user's persona is the user's message (#10507).
              (message.role === "assistant" || message.role === "user") &&
              normalizePromptAttachments(historyExtra(message))?.some(isSentSelfieAttachment),
          )
          .slice(-2)
          .map((message: any) => message.id),
      );
      const initialLatestUserMessageId = [...chatMessages].reverse().find((message) => message.role === "user")?.id;
      // A fight left to the story does not open its screen again with the reply that goes on telling it, whatever writes
      // that reply's last words. What the player sent is read before the reply is saved.
      const sentBeforeReply =
        requestChatMode === "game" && !input.impersonate
          ? (await gameRepliesBefore(db, input.chatId, input.regenerateMessageId ?? input.continueMessageId ?? null))
              .player
          : null;
      const leftToStory = (text: string) => withFightLeftToStory(text, sentBeforeReply);
      // Names in a sent clip's prompt ("Alice: …") stay in its history note; read once, on the first note.
      let chatSpeakerNamesPromise: Promise<string[]> | null = null;
      const getChatSpeakerNames = () => (chatSpeakerNamesPromise ??= resolveChatSpeakerNames(chars, chat));
      const mapChatHistoryMessageForPrompt = async (
        m: any,
        latestUserMessageId = initialLatestUserMessageId,
      ): Promise<GenerationPromptMessage> => {
        const row = promptRow(m);
        const { extra } = row;
        const personaSnapshotName = m.role === "user" ? readPersonaSnapshotName(extra) : null;
        const attachments = normalizePromptAttachments(extra);
        const providerMetadata = pastReasoning.get(m.id);

        // Annotate assistant messages that have user-uploaded image attachments
        // so the model is aware it sent a photo in prior turns. Generated images
        // (type "image") stay invisible except the character's own selfies.
        const attachmentInputs = await resolvePromptAttachmentInputs({
          content: conversationPromptHistoryContent(row, chatMode),
          attachments,
          imageCaptioning: imageCaptioningRuntime,
          signal: generationSignal,
          debugMode: requestDebug,
        });
        const selfieCaptionedAttachments = selfieCaptionMessageIds.has(m.id)
          ? await captionSentSelfies({
              attachments: attachmentInputs.updatedAttachments ?? attachments,
              imageCaptioning: imageCaptioningRuntime,
              readImageDataUrl: readSentSelfieDataUrl,
              signal: generationSignal,
              debugMode: requestDebug,
            })
          : null;
        const updatedAttachments = selfieCaptionedAttachments ?? attachmentInputs.updatedAttachments;
        const captionsPersisted = await persistPromptAttachmentCaptions(
          typeof m.id === "string" ? m.id : null,
          updatedAttachments,
        );
        if (advancedMemoryEnabled && captionsPersisted) {
          // Keep our own cache write in the prepared source snapshot; unrelated edits still fail revision checks.
          m.extra = JSON.stringify({ ...extra, attachments: updatedAttachments });
        }
        let content = withLatestMessageReply(
          attachmentInputs.content,
          extra.replyTo,
          m.role === "user" && m.id === latestUserMessageId,
        );
        if (m.role === "assistant")
          content = appendSentMediaNotes(
            content,
            attachments,
            updatedAttachments ?? attachments,
            chatMode === "conversation" && attachments?.some(isSentVideoAttachment) ? await getChatSpeakerNames() : [],
          );
        else if (m.role === "user")
          content = appendUserMediaNotes(content, updatedAttachments ?? attachments, personaSnapshotName);
        const hiddenFromAICharacterIds = getMessageHiddenFromAICharacterIds(row);
        const conversationStartForCharacterIds = getMessageConversationStartCharacterIds(row);

        return {
          id: typeof m.id === "string" ? m.id : null,
          role: m.role === "narrator" ? ("system" as const) : (m.role as "user" | "assistant" | "system"),
          content,
          contextKind: "history" as const,
          ...promptHistorySpeaker({ role: m.role, characterId: m.characterId, extra }),
          ...(personaSnapshotName ? { personaSnapshotName } : {}),
          ...(hiddenFromAICharacterIds.length ? { hiddenFromAICharacterIds } : {}),
          ...(conversationStartForCharacterIds.length ? { conversationStartForCharacterIds } : {}),
          ...(attachmentInputs.images.length ? { images: attachmentInputs.images } : {}),
          ...(attachmentInputs.files.length ? { files: attachmentInputs.files } : {}),
          ...(providerMetadata ? { providerMetadata } : {}),
        };
      };

      const mappedMessages: GenerationPromptMessage[] = [];
      let latestRoomGameAction: string | undefined;
      for (const message of chatMessages) {
        mappedMessages.push(await mapChatHistoryMessageForPrompt(message, initialLatestUserMessageId));
      }

      // Attach current request's provider inputs to the last user message (they're already saved in extra,
      // but the message was just created and may be the last in mappedMessages)
      if (!imageCaptioningRuntime.enabled && input.attachments?.length && !input.impersonate) {
        const imageAttachments = extractImageAttachmentDataUrls(input.attachments);
        const fileAttachments = extractFileAttachmentInputs(input.attachments);
        if (imageAttachments.length || fileAttachments.length) {
          // Find the last user message and attach provider-native inputs.
          for (let i = mappedMessages.length - 1; i >= 0; i--) {
            if (mappedMessages[i]!.role === "user") {
              mappedMessages[i] = {
                ...mappedMessages[i]!,
                ...(imageAttachments.length ? { images: imageAttachments } : {}),
                ...(fileAttachments.length ? { files: fileAttachments } : {}),
              };
              break;
            }
          }
        }
      }

      // Always collapse 3+ consecutive blank lines into a double newline —
      // these waste tokens and produce messy logs regardless of user regex settings.
      // Matches pure newlines AND lines that contain only whitespace.
      for (const msg of mappedMessages) {
        msg.content = msg.content.replace(/\n([ \t]*\n){2,}/g, "\n\n");
      }

      const allCharacterIds: string[] = JSON.parse(chat.characterIds as string);
      let characterIds = resolveActiveCharacterIds(allCharacterIds, chatMeta, {
        mode: chatMode,
        allowEmpty: true,
      });
      const isHomeProfessorMariAssistantChat =
        chatMeta.internalAssistant === PROFESSOR_MARI_INTERNAL_CHAT_MARKER && characterIds.includes(PROFESSOR_MARI_ID);

      // Resolve only the Persona or character identity selected for this chat.
      let personaId: string | null = null;
      let personaName = "User";
      let personaPhoneticName = "";
      let personaDescription = "";
      let personaFields: {
        example?: string;
        phoneticName?: string;
        personality?: string;
        scenario?: string;
        backstory?: string;
        appearance?: string;
        publicFace?: string;
        outfit?: string;
        currentWardrobe?: string;
        wardrobeTriggers?: string;
      } = {};
      let persona: Awaited<ReturnType<typeof resolveChatUserIdentity>> = null;
      // Game mode: apply segment edit overlays to message content
      // Users can edit individual narration/dialogue segments in the VN UI.
      // Edits are stored as chat-metadata overlays; apply them so the model
      // sees the corrected text in its conversation history.
      if (chatMode === "game") {
        applyAllSegmentEdits(mappedMessages, chatMeta as Record<string, unknown>, chatMessages);
        // Settled checks read back as what they came to, never as records to copy (after the edits,
        // which find their segments by those records).
        for (const message of mappedMessages) {
          if (message.role !== "user") message.content = checkRecordsAsHistoryNotes(message.content);
        }
      } else if (chatMode === "roleplay" && chatMeta.gameRuleset != null && !chatMeta.multiplayer) {
        // A Roleplay chat that plays by a ruleset saves its checks the way a game does (never a room,
        // where the ruleset does not run).
        for (const message of mappedMessages) {
          if (message.role !== "user") message.content = checkRecordsAsHistoryNotes(message.content);
        }
      }

      // User-message regeneration removes the target turn from real chat history,
      // but prompt shaping still needs that original user input for macros,
      // lorebook matching, semantic embeddings, and memory recall. Keep this
      // separate from the final Gemini rewrite instruction appended near send time.
      const currentInputMessages = (): SimpleMessage[] =>
        regenerateUserSourceMessage ? [...mappedMessages, regenerateUserSourceMessage] : mappedMessages;
      const currentUserInputContent = (): string | undefined =>
        chatMode === "roleplay"
          ? latestRoleplayUserInput(currentInputMessages(), chatMessages)
          : [...currentInputMessages()].reverse().find((message) => message.role === "user")?.content;

      const identity =
        roomHostIdentity() ??
        resolvedUserIdentity ??
        (await resolveChatUserIdentity(chars, {
          id: input.chatId,
          personaId: chat.personaId,
          personaCharacterId: chat.personaCharacterId,
          mode: chatMode,
        }));
      if (identity) {
        persona = identity;
        personaId = identity.source === "persona" ? identity.id : null;
        personaName = identity.name;
        personaPhoneticName = identity.phoneticName;
        personaDescription = cardPromptText(identity.description);

        personaFields = personaPromptFields(identity);
      }
      const userIdentityId = identity?.id ?? null;
      const lorebookIdentityCharacterId = identity?.source === "character" ? identity.id : null;
      const withIdentityLorebookScope = (ids: string[]) =>
        resolveIdentityCharacterScopes(ids, {
          id: lorebookIdentityCharacterId,
          source: lorebookIdentityCharacterId ? "character" : null,
        }).lorebookCharacterIds;

      // Mirror user message to Discord now that personaName is resolved
      if (pendingUserDiscordMsg) {
        postToDiscordWebhook(discordWebhookUrl, { content: pendingUserDiscordMsg, username: personaName });
      }

      // Assembler path: use the highest-priority prompt preset for this generation
      const chatPromptPresetId = (chat.promptPresetId as string | null) ?? null;
      const presetCandidates = buildGenerationPromptPresetCandidates({
        chatMode,
        chatPromptPresetId,
        connectionPromptPresetId: conn.promptPresetId,
        impersonate: input.impersonate,
        impersonatePromptPresetId: input.impersonatePresetId,
      });
      let presetId: string | undefined;
      let resolvedPreset: Awaited<ReturnType<typeof presets.getById>> | null = null;
      let presetSource: PromptPresetCandidateSource | null = null;
      for (const candidate of presetCandidates) {
        const candidatePreset = await presets.getById(candidate.id);
        if (candidatePreset) {
          presetId = candidate.id;
          resolvedPreset = candidatePreset;
          presetSource = candidate.source;
          break;
        }
        if (candidate.source !== "chat") {
          logger.warn(
            "[generate] %s prompt preset override %s was not found; falling back to the next preset candidate",
            candidate.source,
            candidate.id,
          );
        }
      }
      const selectedPresetDiffersFromChat = !!resolvedPreset && !!presetId && presetId !== chatPromptPresetId;
      const resolvedPresetDefaultChoices = resolvedPreset
        ? (parsePromptPresetChoices((resolvedPreset as { defaultChoices?: unknown }).defaultChoices) ?? {})
        : {};
      const chatChoices: Record<string, string | string[]> = resolveGenerationPromptPresetChoices({
        presetSource,
        selectedPresetDiffersFromChat,
        presetDefaultChoices: resolvedPresetDefaultChoices,
        chatPresetChoices: (chatMeta.presetChoices ?? {}) as Record<string, string | string[]>,
      });

      let groupHistoryCharacterNamesByIdPromise: Promise<Map<string, string>> | null = null;
      const getGroupHistoryCharacterNamesById = () => {
        groupHistoryCharacterNamesByIdPromise ??= resolveCharacterNameMap(allCharacterIds, (id) =>
          chars.getById(id, input.chatId),
        );
        return groupHistoryCharacterNamesByIdPromise;
      };
      // Every agent reads Roleplay whispers, each with its recipient's name (#7430). Null where they don't.
      const agentWhisperNames = roleplayAgentsSeeWhispers(chatMode, chatMeta)
        ? new Map<string, string>([
            ...(await getGroupHistoryCharacterNamesById()),
            [userIdentityId ?? "user", personaName],
          ])
        : null;

      const eligibleCharacterActivityConfigs: typeof characterActivityAgentConfigs = [];
      if (
        shouldRunCharacterActivityAgents({
          mode: chatMode,
          impersonate: input.impersonate,
          regenerateMessageId: input.regenerateMessageId,
          continueMessageId: input.continueMessageId,
        })
      ) {
        for (const config of characterActivityAgentConfigs) {
          if (!perChatAgentSet.has(config.type)) continue;
          const settings = effectiveAgentSettingsById.get(config.id)!;
          const activation = matchCustomAgentActivation(settings, chatMessages);
          if (activation.configured && !activation.matched) continue;

          const runInterval = Number(settings.runInterval ?? 0);
          if (
            Number.isFinite(runInterval) &&
            runInterval > 1 &&
            (await shouldSkipAgentByMessageInterval({
              agentsStore,
              chatId: input.chatId,
              agentType: config.type,
              settings,
              fallbackInterval: runInterval,
              messages: allChatMessages,
              countUpcomingAssistantMessage: false,
            }))
          ) {
            continue;
          }
          eligibleCharacterActivityConfigs.push(config);
        }
      }

      if (eligibleCharacterActivityConfigs.length > 0) {
        sendProgress("agents");
        const storedParameters = parseStoredGenerationParameters(conn.defaultParameters);
        const routingModelPolicy = resolveModelAccessPolicy({
          provider: conn.provider,
          model: conn.model,
          maxContext: conn.maxContext,
        });
        const routingKnownModel = findKnownModel(conn.provider as APIProvider, conn.model.trim());
        // Unwrapped: agent resolution adds the reply's fallback (chatConnectionMainFallback) and the retry layer
        // once. A wrapped provider got them twice, so a failed routing prompt reached the fallback twice and each
        // 429 retry ran inside another one.
        const routingChatProvider = createLLMProvider(
          conn.provider,
          baseUrl,
          conn.apiKey,
          conn.maxContext,
          conn.openrouterProvider,
          conn.maxTokensOverride,
          conn.claudeFastMode === "true",
          conn.treatAsLocalEndpoint === "true",
          conn.defaultParameters,
        );
        const routingAgentTypes = new Set(eligibleCharacterActivityConfigs.map((config) => config.type));
        const { resolvedAgents: characterActivityAgents, agentConnectionWarnings } = await resolveAgentPipelineAgents({
          connections,
          configuredAgents: eligibleCharacterActivityConfigs,
          chatId: input.chatId,
          chatEnableAgents,
          hasPerChatAgentList: true,
          perChatAgentSet: routingAgentTypes,
          agentPromptTemplateSelections,
          chatProvider: routingChatProvider,
          chatConnectionId: connId ?? conn.id,
          chatModel: conn.model,
          chatConnectionProvider: conn.provider,
          chatDefaultParameters: conn.defaultParameters,
          managedParameterDefinitions,
          chatCustomParameters: storedParameters?.customParameters ?? {},
          chatTemperature: storedParameters?.temperature,
          chatEnabledParameters: storedParameters?.enabledParameters,
          chatSuppressModelParameters: routingModelPolicy.suppressModelParameters,
          chatMaxOutputTokens:
            routingKnownModel?.maxOutput && routingKnownModel.maxOutput > 0
              ? Math.floor(routingKnownModel.maxOutput)
              : null,
          chatMaxParallelJobs: Number(conn.maxParallelJobs) || 1,
          chatEnableCaching: conn.enableCaching === "true",
          chatAnthropicExtendedCacheTtl: conn.anthropicExtendedCacheTtl === "true",
          chatCachingAtDepth: conn.cachingAtDepth ?? 5,
          activeMusicPlayerSource,
          chatMetadata: chatMeta,
          chatCharacterIds: allCharacterIds,
          chatConnectionMainFallback: { connection: mainFallbackConnection, connectionName: conn.name },
          onFallback,
          resolveBaseUrl,
        });

        for (const warning of agentConnectionWarnings) {
          sendSseEvent(reply, { type: "agent_warning", data: warning });
        }

        if (characterActivityAgents.length > 0) {
          const routingCharacterInfo = await loadCharacterPromptInfo({
            chars,
            characterIds: allCharacterIds,
            chatMode,
            chatId: input.chatId,
          });
          const characterInfoById = new Map(routingCharacterInfo.map((character) => [character.id, character]));
          const activeCharacterSet = new Set(characterIds);
          const routingContextSize = Math.max(
            ...characterActivityAgents.map((agent) => normalizeAgentContextSize(agent.settings.contextSize)),
          );
          const routingContext: AgentContext = {
            sequentialExecution: chatMode === "game" && chatMeta.gameSequentialAgents === true,
            chatId: input.chatId,
            chatMacroVariables: normalizeChatMacroVariables(chatMeta.macroVariables),
            chatMode,
            wrapFormat: normalizePromptWrapFormat(resolvedPreset?.wrapFormat),
            recentMessages: chatMessages.slice(-routingContextSize).map((message: any) => ({
              id: typeof message.id === "string" ? message.id : undefined,
              role: message.role as string,
              content: roleplayAgentText(
                conversationPromptHistoryContent(message, chatMode),
                message,
                agentWhisperNames,
              ),
              characterId: isNarratorMessage(message) ? null : message.characterId || undefined,
            })),
            mainResponse: null,
            gameState: null,
            characters: routingCharacterInfo,
            chatCharacters: allCharacterIds.map((id) => ({
              id,
              name: characterInfoById.get(id)?.name ?? id,
              active: activeCharacterSet.has(id),
            })),
            // A resolved player, not its name: a persona named "User" is still the player (#10015).
            persona: persona
              ? {
                  name: personaName,
                  description: personaDescription,
                  personality: personaFields.personality,
                  backstory: personaFields.backstory,
                  appearance: personaFields.appearance,
                  outfit: personaFields.outfit,
                  wardrobeOutfitTags: persona?.wardrobeOutfitTags ?? null,
                  scenario: personaFields.scenario,
                  publicFace: personaFields.publicFace,
                }
              : null,
            memory: {},
            lorebookIncludes: await loadLorebookIncludesFor(
              db,
              input.chatId,
              characterActivityAgents.flatMap((agent) => [agent.promptTemplate, JSON.stringify(agent.settings)]),
              loreSwipeOverride,
            ),
            writableLorebookIds: null,
            chatSummary: null,
            authorNotes: typeof chatMeta.authorNotes === "string" ? chatMeta.authorNotes : null,
            authorNotesDepth: normalizeAuthorNotesDepth(chatMeta.authorNotesDepth),
            streaming: input.streaming,
            agentProgress: (event) => sendSseEvent(reply, { type: "agent_progress", data: event }),
            ...(requestDebug
              ? {
                  agentDebug: (event: AgentCallDebugEvent) => {
                    sendSseEvent(reply, { type: "agent_debug", data: event });
                  },
                }
              : {}),
            signal: agentSignal,
          };
          const latestUserMessage = [...allChatMessages].reverse().find((message: any) => message.role === "user");
          const routingEvents = createAgentEventDispatcher({
            resolvedAgents: characterActivityAgents,
            sendEvent: (payload) => sendSseEvent(reply, payload),
            getOwnership: () => ({
              chatId: input.chatId,
              messageId: typeof latestUserMessage?.id === "string" ? latestUserMessage.id : null,
              swipeIndex: null,
              generationId,
            }),
          });
          sendSseEvent(reply, { type: "agent_start", data: { phase: "pre_generation" } });
          const routingPipeline = createAgentPipeline(
            characterActivityAgents,
            routingContext,
            routingEvents.sendAgentEvent,
          );
          await routingPipeline.preGenerate();

          let selectedActivity: ReturnType<typeof resolveCharacterActivityUpdate> = null;
          let selectedByAgent: ResolvedAgent | null = null;
          for (const agent of characterActivityAgents) {
            const result = routingPipeline.results.find((candidate) => candidate.agentId === agent.id);
            if (!result?.success || result.type !== "character_activity_update") continue;
            if (!customAgentHasCapability(agent.settings, "manage_chat_characters")) continue;
            const activity = resolveCharacterActivityUpdate(result.data, allCharacterIds);
            if (!activity) {
              logger.warn("[custom-agent] Ignoring invalid character activity output from %s", agent.type);
              continue;
            }
            selectedActivity = activity;
            selectedByAgent = agent;
            break;
          }

          if (typeof latestUserMessage?.id === "string") {
            for (const result of routingPipeline.results) {
              try {
                await agentsStore.saveRun({
                  agentConfigId: result.agentId,
                  chatId: input.chatId,
                  messageId: latestUserMessage.id,
                  result,
                });
              } catch (error) {
                // Cadence bookkeeping must not block the main response.
                logger.debug(
                  error,
                  "[custom-agent] Could not save character activity cadence bookkeeping for %s",
                  result.agentType,
                );
              }
            }
          }

          if (selectedActivity) {
            characterIds = selectedActivity.activeCharacterIds;
            const updatedChat = await chats.patchMetadata(
              input.chatId,
              (current) => ({
                ...current,
                inactiveCharacterIds: selectedActivity!.inactiveCharacterIds,
              }),
              { touchUpdatedAt: false },
            );
            if (updatedChat) chatMeta = await withChatSummaryEntries(updatedChat.metadata);
            sendSseEvent(reply, {
              type: "metadata_patch",
              data: { inactiveCharacterIds: selectedActivity.inactiveCharacterIds },
            });
            logger.info(
              "[custom-agent] %s selected %d of %d active chat character(s)",
              selectedByAgent?.type ?? "character activity agent",
              selectedActivity.activeCharacterIds.length,
              allCharacterIds.length,
            );
          }
        }
      }

      // Automated active characters (Merged Roleplay groups)
      // Keeps the active list equal to who is in the scene. A custom "Choose active chat
      // characters" agent owns the choice when the chat has one. Every failure keeps the list.
      const autoActiveMode = chatMeta.autoActiveCharacters;
      if (
        (autoActiveMode === "decision" || autoActiveMode === "tracker") &&
        chatMode === "roleplay" &&
        groupGenerationMode === "merged" &&
        allCharacterIds.length > 1 &&
        // Any activity agent on this chat owns the list, even on a turn its cadence or keywords skip.
        !characterActivityAgentConfigs.some((config) => perChatAgentSet.has(config.type)) &&
        !input.continueMessageId &&
        !input.impersonate
      ) {
        try {
          const snapshot = (await rawSelectedGameStateSnapshotPromise) as Record<string, unknown> | null;
          const { inactiveIds: nextInactiveIds, source } = await decideSceneCharacters({
            mode: autoActiveMode,
            chatId: input.chatId,
            candidateIds: allCharacterIds,
            trackedPresentCharacters: parseJsonField<unknown[]>(snapshot?.presentCharacters, []),
            loadIdentities: async () =>
              [...(await resolveCharacterIdentityMap(allCharacterIds, (id) => chars.getById(id, input.chatId)))].map(
                ([id, identity]) => ({ id, ...identity }),
              ),
            currentInactiveIds: Array.isArray(chatMeta.inactiveCharacterIds) ? chatMeta.inactiveCharacterIds : [],
            pinnedIds: Array.isArray(chatMeta.autoActiveCharacterPins) ? chatMeta.autoActiveCharacterPins : [],
            narratorId:
              typeof chatMeta.roleplayCommandNarratorId === "string" &&
              allCharacterIds.includes(chatMeta.roleplayCommandNarratorId)
                ? chatMeta.roleplayCommandNarratorId
                : null,
            getBackend: () =>
              resolveDecisionBackend(
                {
                  getLocalDefault: () => appSettings.get(DECISION_SETTINGS_KEYS.localDefault),
                  getThinkingPreGeneration: async () =>
                    (await appSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
                  getDefaultConnection: () => connections.getDefaultForDecision(),
                  getConnectionWithKey: (id) => connections.getWithKey(id),
                  debugMode: requestDebug,
                },
                generationSignal,
              ),
            loadCandidates: async () =>
              (
                await loadCharacterPromptInfo({
                  chars,
                  characterIds: allCharacterIds,
                  chatMode,
                  chatId: input.chatId,
                })
              ).map((character) => ({
                id: character.id,
                name: character.name,
                about: character.description || character.personality || undefined,
              })),
            // Merged replies are saved under the first character's id, so naming them by that
            // id would tell the model that character spoke and is present. They're the narrator's.
            buildTranscript: () =>
              chatMessages
                .filter((message: any) => message.role === "user" || message.role === "assistant")
                .slice(-SCENE_PRESENCE_TRANSCRIPT_DEPTH)
                .map((message: any) => ({
                  role: message.role as string,
                  name: message.role === "user" ? personaName : "the narrator",
                  content: roleplayAgentText(
                    conversationPromptHistoryContent(message, chatMode),
                    message,
                    agentWhisperNames,
                  ),
                })),
          });
          if (generationSignal.aborted) throw new Error("Generation aborted");
          if (nextInactiveIds) {
            const updatedChat = await chats.patchMetadata(
              input.chatId,
              (current) => ({ ...current, inactiveCharacterIds: nextInactiveIds }),
              { touchUpdatedAt: false },
            );
            if (updatedChat) chatMeta = await withChatSummaryEntries(updatedChat.metadata);
            characterIds = resolveActiveCharacterIds(allCharacterIds, chatMeta, { mode: chatMode, allowEmpty: true });
            sendSseEvent(reply, { type: "metadata_patch", data: { inactiveCharacterIds: nextInactiveIds } });
            logger.info(
              "[auto-active] %s set %d of %d chat character(s) active",
              source,
              characterIds.length,
              allCharacterIds.length,
            );
          }
        } catch (error) {
          if (generationSignal.aborted) throw error;
          logger.warn({ err: error, chatId: input.chatId }, "[auto-active] Could not update active characters");
        }
      }

      if (allCharacterIds.length > 0 && characterIds.length === 0 && chatMode !== "game") {
        throw new Error("All characters in this chat are disabled. Enable at least one character before generating.");
      }

      // The trigger menu can ask Smart for one turn without mutating the saved group order.
      const savedGroupResponseOrder = (chatMeta.groupResponseOrder as string) ?? "sequential";
      const smartResponseRequested =
        input.smartResponse &&
        chatMode === "roleplay" &&
        allCharacterIds.length > 1 &&
        groupGenerationMode === "individual" &&
        (savedGroupResponseOrder === "smart" || savedGroupResponseOrder === "manual") &&
        !input.forCharacterId &&
        !input.regenerateMessageId &&
        !input.continueMessageId &&
        !input.impersonate;
      const effectiveGroupResponseOrder = smartResponseRequested ? "smart" : savedGroupResponseOrder;

      // Professor Mari fetch follow-up loop
      // After Mari executes a [fetch:], the fetched data is persisted to chatMeta.mariContext but
      // only injected into the prompt at the START of a generation pass. Without a follow-up turn
      // she goes silent (#898). The loop re-runs the generation up to MAX_FOLLOW_UP_ITERATIONS
      // additional times if a fetch fired in the previous pass, so Mari can speak to the data she
      // just pulled.
      let runningMessagesForFollowUp: GenerationPromptMessage[] = [...mappedMessages];
      let followUpIteration = 0;
      const MAX_FOLLOW_UP_ITERATIONS = 2;
      const savedMacroVariables = normalizeChatMacroVariables(chatMeta.macroVariables);
      // A swipe starts from the values in place before its reply: undo what the reply's swipes changed.
      const chatMacroVariables = input.regenerateMessageId
        ? undoChatVariableChanges(
            savedMacroVariables,
            (await chats.getSwipes(input.regenerateMessageId))
              .reverse()
              .map((swipe) => parseExtra(swipe.extra).macroVariableChanges),
          )
        : { ...savedMacroVariables };
      let persistedMacroVariables = JSON.stringify(savedMacroVariables);
      let persistedMacroVariableSnapshot = { ...savedMacroVariables };
      let recordedMacroVariables = { ...chatMacroVariables };
      const persistChatMacroVariables = async () => {
        const serialized = JSON.stringify(chatMacroVariables);
        if (serialized !== persistedMacroVariables) {
          await chats.patchMetadata(
            input.chatId,
            (current) => ({
              ...current,
              macroVariables: mergeGeneratedChatMacroVariables(
                current.macroVariables,
                persistedMacroVariableSnapshot,
                chatMacroVariables,
              ),
            }),
            { touchUpdatedAt: false },
          );
          persistedMacroVariables = serialized;
          persistedMacroVariableSnapshot = { ...chatMacroVariables };
        }
        // Keep the turn's changes on its reply, so a swipe or a delete can undo them.
        const changes = diffChatVariables(recordedMacroVariables, chatMacroVariables);
        const messageId = typeof lastSavedMsg?.id === "string" ? lastSavedMsg.id : null;
        if (!messageId || Object.keys(changes).length === 0) return;
        const swipeIndex = lastSavedSwipeIndex ?? lastSavedMsg.activeSwipeIndex ?? 0;
        const swipe = (await chats.getSwipes(messageId)).find((row) => row.index === swipeIndex);
        await chats.updateMessageExtraForSwipe(messageId, swipeIndex, {
          macroVariableChanges: mergeChatVariableChanges(parseExtra(swipe?.extra).macroVariableChanges, changes),
        });
        recordedMacroVariables = { ...chatMacroVariables };
      };

      // Hoisted out of the loop so the SSE flush, OOC posting, and
      // illustration await at the end see state from the latest iteration.
      let firstSavedMsg: any = null;
      let lastSavedMsg: any = null;
      let lastSavedSwipeIndex: number | null = null;
      let pendingIllustration: Promise<void> | null = null;
      let pendingAdvancedMemory: Promise<void> | null = null;
      const pendingRoleplayMedia: Promise<void>[] = [];
      let pendingIllustratorBackground: (() => Promise<void>) | null = null;
      // Shows a pinned place's background when this turn arrives there (runs before the Illustrator tail).
      let pendingLocationPin: (() => Promise<void>) | null = null;
      // Backgrounds this turn's own agents showed (Background agent, pinned place): the Illustrator tail
      // doesn't read them as the user changing the background by hand.
      const backgroundsShownThisTurn = new Set<string>();
      const collectedCommands: Array<{
        command: CharacterCommand;
        characterId: string | null;
        messageId: string;
        swipeIndex: number;
      }> = [];
      const collectedOocMessages: string[] = [];
      // Embed the Mari relevance-ranking query once per turn, not once per
      // follow-up iteration (the query is invariant across the turn's passes).
      const mariQueryEmbeddingCache = new Map<string, number[] | null>();
      // Package-declared GM verbs (#5798), resolved at most ONCE per turn and threaded to both the
      // prompt render and the post-save parse. Two resolutions could disagree — a package updated
      // mid-turn, a table that stops verifying — and the prompt would then advertise a verb the
      // parser no longer matches, leaving a raw bracket tag in the player's prose.
      let gmVerbTable: ResolvedGmVerbTable | null = null;
      let gmVerbTableResolved = false;
      // The pinned ruleset follows the same rule: the resolution the reminder was rendered with is
      // the one the turn's sheet commands are checked against. Undefined until a game turn resolves it.
      let turnGameRuleset: ResolvedGameRuleset | null | undefined;
      // A ruleset game with no persona plays its first character card as the player (as the sheet, the
      // fight and the inventory window do), so that card's own bag is the player's.
      let gameStandIn: string | undefined;
      let turnRulesetCatalogs: RulesetCatalogEntriesById | undefined;
      // The defense of the foe a told fight is against, as the prompt lists it, for an attack that names none.
      let toldFoeDefense: number | undefined;
      // The dying saves the Engine threw for a told fight, which go on the sheets with the reply.
      let narratedSaves: NarratedSave[] = [];
      /** Whether the story was already in a fight it tells itself when this turn began. */
      let toldFight = false;
      /** What that fight's prompt said of the party's attacks, for the checks of the reply. */
      let toldAttacks: ToldFightAttacks | undefined;
      /** The hits its foes were thrown, which the wounds of the reply are shown with. */
      let foeRolls: FoeRoll[] = [];
      /** The round of a told fight as the Engine threw it for this reply. */
      let toldRound: ToldRound | undefined;
      /** What a told round left in the charges and magazines of what the party carries. */
      let toldItems: RulesetFightItemChange[] = [];
      const withToldFight = async (load: Promise<SkillCheckModifierContext>) => {
        const context = await load;
        if (context.ruleset && toldFoeDefense !== undefined) context.ruleset.foeDefense = toldFoeDefense;
        if (context.ruleset && toldAttacks) context.ruleset.toldAttacks = toldAttacks;
        return context;
      };
      // The prompt and commands share one snapshot, including an older reply being continued.
      let turnStartSnapshotPromise: typeof selectedGameStateSnapshotPromise | null = null;
      const turnStartRulesetSnapshot = () => {
        // Until the turn's ruleset is read, nothing is cached: its clocks and party sheet decide the answer.
        if (turnGameRuleset === undefined) return selectedGameStateSnapshotPromise;
        turnStartSnapshotPromise ??= (async () => {
          const continuedRow = input.continueMessageId
            ? await gameStateStore.getByChatAndMessage(
                input.chatId,
                input.continueMessageId,
                Number.isInteger(continueTargetMessage?.activeSwipeIndex)
                  ? (continueTargetMessage.activeSwipeIndex as number)
                  : 0,
              )
            : null;
          if (
            !continuedRow &&
            input.continueMessageId &&
            turnGameRuleset?.status === "ok" &&
            (turnGameRuleset.definition.clocks || turnGameRuleset.definition.party)
          ) {
            const index = allChatMessages.findIndex((message) => message.id === input.continueMessageId);
            if (index < 0) return null;
            const before = allChatMessages.slice(0, index);
            if (!before.length) return null;
            return gameStateStore.getForGeneration(input.chatId, {
              preferLatestVisible: true,
              visibleAnchor: resolveVisibleGameStateAnchor(before),
              fallbackMessageIds: before.map((message) => message.id),
            });
          }
          return continuedRow ?? (await selectedGameStateSnapshotPromise);
        })();
        return turnStartSnapshotPromise;
      };

      const getGmVerbTable = async (): Promise<ResolvedGmVerbTable | null> => {
        if (gmVerbTableResolved) return gmVerbTable;
        gmVerbTableResolved = true;
        try {
          gmVerbTable = await resolveGmVerbTable(chatMeta);
        } catch (error) {
          // Nothing about a package's verb table may cost the player a turn.
          logger.warn(error, "[capability/gm-verbs] Verb table resolution failed for chat %s", input.chatId);
          gmVerbTable = null;
        }
        return gmVerbTable;
      };

      // eslint-disable-next-line no-constant-condition
      while (true) {
        // The main prompt can write variables before pre-generation agents run. Keep the values
        // this pass started with, after any swipe undo and before rendering the prompt.
        const preGenerationVariables = { ...chatMacroVariables };
        // Per-iteration flag: set when a Mari [fetch:] command actually returned
        // data AND persisted mariContext. The follow-up branch at the bottom of
        // the loop body gates on this so a fetch that found nothing or threw
        // doesn't burn an extra generation pass with no new context to read.
        let mariFetchSucceededThisIteration = false;
        let currentIterationSavedMsg: typeof lastSavedMsg = null;
        let recoveredAlreadyAppliedOwnerTurn = false;
        let finalMessages: GenerationPromptMessage[] = [...runningMessagesForFollowUp];
        let advancedMemoryPlacements: AdvancedMemoryPlacement[] = [];
        let longTermMemoryRecallReceipt: LongTermMemoryRecallReceipt | undefined;
        let longTermMemoryPromptRecorded = false;
        let conversationRecallHistory: GenerationPromptMessage[] | undefined;
        const ownerSpatialProjection = await ownerSpatialProjectionPromise;
        let conversationCommandsReminder: string | null = null;
        let conversationContextMacroSlots: ConversationContextMacroSlots = {
          ...EMPTY_CONVERSATION_CONTEXT_MACRO_SLOTS,
        };
        let conversationIsGroup = false;
        let conversationCharacterNames: string[] = [];
        let conversationRespondingCharacterIds: Set<string> | null = null;
        let conversationCharacterPresenceById = new Map<
          string,
          { displayName: string; status: string; activity: string; talkativeness: number }
        >();
        let conversationResponderDelays = new Map<string, ConversationResponderDelay>();
        let conversationMentionResponderDelays = new Map<string, ConversationResponderDelay>();
        let conversationPresenceDelayStartedAt = Date.now();
        let conversationImportantMemoryBlock: string | null = null;
        // Relocation-macro content captured for the deferred-{{#if}} decode pass
        // (#3448) — set where each is computed, read after all are known.
        let conversationContextBlockValue = "";
        let conversationContextBlocksByCharacterId = new Map<string, string>();
        let conversationStoryBlockValue = "";
        let conversationStoryBlocksByCharacterId: ReadonlyMap<string, string> = new Map();
        let conversationCrossChatAwarenessEnabled = false;
        let conversationScopesAwarenessToResponder = false;
        let conversationLorebookBlockValue = "";
        // The Conversation prompt's {{outlet::…}} placeholders, filled once its lorebook scan is known (#10934).
        let conversationOutlets: ConversationOutlets | null = null;
        let conversationOutletValues: Record<string, string> | undefined;
        let conversationMemoriesBlockValue = "";
        let conversationReplyRulesBlockValue = "";
        const buildConversationRelocationValues = (
          lorebook: string,
        ): Record<ConversationRelocationMacroKey, string> => ({
          context: conversationContextBlockValue,
          commands: !input.impersonate ? (conversationCommandsReminder ?? "") : "",
          reactRules: "",
          replyRules: conversationReplyRulesBlockValue,
          memories: conversationMemoriesBlockValue,
          lorebook,
        });
        const identityFallbackPromptTemplateSources: string[] = [];
        const conversationCommandsEnabled = chatMode === "conversation" && chatMeta.characterCommands !== false;
        let temperature: number | undefined = 1;
        let maxTokens = 4096;
        let topP: number | undefined = 1;
        let topK = 0;
        let minP = 0;
        let frequencyPenalty = 0;
        let presencePenalty = 0;
        let showThoughts = true;
        let reasoningEffort = DEFAULT_GENERATION_PARAMS.reasoningEffort;
        let verbosity: "low" | "medium" | "high" | null = null;
        let serviceTier: "flex" | "priority" | null = null;
        let assistantPrefill = "";
        let assistantReasoningPrefill = "";
        let customThinkingTags: ThinkingTagPair[] = [];
        let customParameters: Record<string, unknown> = {};
        let enabledParameters: GenerationParameterSendMap | undefined;
        let stopSequences: string[] = [];
        let wrapFormat: "xml" | "markdown" | "none" = "xml";
        if (chatMode === "conversation" && resolvedPreset) {
          wrapFormat = normalizePromptWrapFormat(resolvedPreset.wrapFormat);
        }
        const runtimeAgentSectionTypes = new Set<RuntimeAgentSectionType>();
        const runtimeAgentSectionTokens = new Map<RuntimeAgentSectionType, RuntimeAgentSectionTokens>();
        let presetOwnsAgentPlacement = false;
        const modelAccessPolicy = resolveModelAccessPolicy({
          provider: conn.provider,
          model: conn.model,
          maxContext: conn.maxContext,
        });
        const { suppressModelParameters, connectionMaxContext } = modelAccessPolicy;
        let effectiveMaxContext = modelAccessPolicy.effectiveMaxContext;

        const promptWindow = resolvePromptWindow({
          connection: conn,
          chatMode,
          chatParameters: chatMeta.chatParameters,
          maxTokens,
        });
        const summaryHistoryBudgetTokens = resolveSummaryHistoryBudgetTokens({
          policy: modelAccessPolicy,
          baseMaxTokens: maxTokens,
          parameterLayers: [
            resolvedPreset?.parameters ? parseStoredGenerationParameters(resolvedPreset.parameters) : null,
            parseStoredGenerationParameters(conn.defaultParameters),
            parseStoredGenerationParameters(chatMeta.chatParameters),
          ],
        });
        const summaryHistoryContext = buildRoleplaySummaryHistoryContext({
          allMessages: allChatMessages,
          visibleMessages: chatMessages,
          chatMetadata: chatMeta,
          contextBudgetTokens: summaryHistoryBudgetTokens,
        });
        const includeSummaryHeaders = resolveEffectiveChatSummaryIncludeHeaders(
          chatMeta,
          await appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY),
        );
        const activeChatSummarySource = advancedMemoryEnabled
          ? { text: null, layout: null, recalledSummaries: null, picks: [] }
          : await resolveRoleplayChatSummaryPromptSource({
              includeHeaders: includeSummaryHeaders,
              characterNames: await getGroupHistoryCharacterNamesById(),
              chatMode,
              chatMetadata: chatMeta,
              messages: currentInputMessages(),
              excludeMessageIds: input.regenerateMessageId ? [input.regenerateMessageId] : undefined,
              historyContext: summaryHistoryContext,
              vectorizerAvailable: memoryRecallVectorizerAvailable,
              embeddingOptions: {
                embeddingSource: memoryRecallEmbeddingSource,
                signal: generationSignal,
              },
              embeddingStore: input.impersonateDraft ? undefined : { db, chatId: input.chatId },
            });
        const activeChatSummary = activeChatSummarySource.text;
        // The summaries this reply got and why, for Active context (#11136). Advanced Memory keeps the enabled ones
        // as its own constant summaries, so nothing is recorded under it.
        const chatSummaryScanSnapshot =
          chatMode === "roleplay" && !advancedMemoryEnabled ? { entries: activeChatSummarySource.picks } : null;
        // Agents can run with narrower contextSize windows than the main prompt, so resolve their
        // attached summaries with full-chat messageOrder only (matching retry-agents-route.ts).
        const agentChatSummary =
          !advancedMemoryEnabled &&
          shouldAttachSummariesToAgents(chatMode, chatMeta) &&
          chatMeta.semanticSummaryRetrievalEnabled === true
            ? await resolveRoleplayChatSummaryForPrompt({
                chatMode,
                chatMetadata: chatMeta,
                messages: currentInputMessages(),
                excludeMessageIds: input.regenerateMessageId ? [input.regenerateMessageId] : undefined,
                historyContext: { messageOrder: summaryHistoryContext.messageOrder },
                vectorizerAvailable: memoryRecallVectorizerAvailable,
                embeddingOptions: {
                  embeddingSource: memoryRecallEmbeddingSource,
                  signal: generationSignal,
                },
                embeddingStore: input.impersonateDraft ? undefined : { db, chatId: input.chatId },
              })
            : activeChatSummary;
        const runtimeSectionEligibleAgentTypes = buildRuntimeAgentSectionEligibleTypes({
          enableAgents: chatEnableAgents,
          activeAgentIds: chatActiveAgentIds,
          customAgentTrackers: shownTrackers.customAgentTrackers,
          chatMode,
          configuredAgents: pipelineConfiguredPromptAgents.map((agent) => ({
            type: agent.type,
            phase: agent.phase,
            settings: agent.settings,
          })),
        });
        const longTermMemoryListed = chatEnableAgents && chatActiveAgentIds.includes("long-term-memory");
        if (longTermMemoryListed) {
          runtimeSectionEligibleAgentTypes.add("long-term-memory");
        }
        const longTermMemoryActive = longTermMemoryListed && longTermMemoryRuntimeAvailable();
        const chatActiveLorebookIds: string[] = Array.isArray(chatMeta.activeLorebookIds)
          ? (chatMeta.activeLorebookIds as string[])
          : [];
        const lorebookScopeExclusions = resolveLorebookScopeExclusions(chatMode, chatMeta, {
          chatId: input.chatId,
          regenerateMessageId: input.regenerateMessageId ?? null,
          currentLocation: capabilityPromptLocation(ownerSpatialProjection, chatMode),
        });
        let lorebookScanSnapshot: LorebookScanSnapshot = emptyLorebookScanSnapshot();
        let lorebookPromptScanResult: LorebookScanResult | null = null;
        // Blocks injected at a depth, so Peek prompt can name them inside the message post-processing put them in.
        const peekInjectedBlocks: PeekInjectedBlock[] = [];
        const scopedLorebookScansByCharacterId = new Map<string, Promise<LorebookScanResult>>();
        let presetHandledLorebooks = false;
        let characterAdvancedPromptsInjected = false;
        const resolvedCharacterPostHistory = new Map<string, string>();
        // What each character's card adds to the shared prompt, so an Individual turn drops exactly the others' (#9904).
        const promptCardTexts = createPromptCardTexts();
        const rememberCharacterPostHistory = (characterId: string, content: string) => {
          resolvedCharacterPostHistory.set(characterId, content);
        };
        const presetHasLorebookMarker = (sections: Array<{ isMarker: string; markerConfig: string | null }>) =>
          sections.some((section) => {
            if (section.isMarker !== "true" || !section.markerConfig) return false;
            try {
              const markerType = (JSON.parse(section.markerConfig) as { type?: unknown }).type;
              return (
                markerType === "lorebook" || markerType === "world_info_before" || markerType === "world_info_after"
              );
            } catch {
              return false;
            }
          });
        const promptGroupResponseOrder = effectiveGroupResponseOrder;
        const promptGroupChatMode = groupGenerationMode;
        // Each responder sees other characters as user input. Keep shared history
        // untouched until those roles are scoped, including replies within this turn.
        const deferGroupPromptRegex =
          chatMode === "roleplay" &&
          allCharacterIds.length > 1 &&
          promptGroupChatMode === "individual" &&
          !input.impersonate;
        const promptTargetCharacterId =
          typeof input.forCharacterId === "string" && characterIds.includes(input.forCharacterId)
            ? input.forCharacterId
            : null;
        const promptCharacterIds = resolvePromptCharacterIdsForTarget(characterIds, promptTargetCharacterId);
        // The GM reads a Game chat's memory alone, as its narrator.
        const advancedMemoryAudienceIds = chatMode === "game" ? [GAME_MASTER_MEMORY_READER_ID] : promptCharacterIds;
        const advancedAgentSourceIds = advancedMemoryEnabled
          ? new Set(
              selectAdvancedMemoryMessages(
                advancedSourceMessages,
                advancedMemorySettings,
                advancedMemoryAudienceIds,
                promptGroupChatMode === "individual",
              ).map((message) => message.id),
            )
          : null;
        const advancedAgentWhisperOnlyIds = advancedMemoryEnabled
          ? selectAdvancedMemoryWhisperOnlyIds(
              advancedSourceMessages,
              advancedMemorySettings,
              advancedMemoryAudienceIds,
              promptGroupChatMode === "individual",
            )
          : undefined;
        const sharedPromptForAgents = (promptMessages: GenerationPromptMessage[]) => {
          // Agents never see the empty Others' public faces slot; each responder fills its own (#10253).
          const messages = otherPublicFacesSlot.strip(promptMessages);
          return advancedAgentSourceIds
            ? filterPromptHistoryByMessageIds(
                resolveAdvancedMemoryPrompt(messages, advancedMemoryPlacements, {}),
                new Set([...advancedAgentSourceIds, ...advancedAgentWhisperOnlyIds!]),
                new Set(advancedSourceMessages.map((message) => message.id)),
              )
            : messages;
        };
        const deferConversationLorebookScanToResponder =
          chatMode === "conversation" &&
          characterIds.length > 1 &&
          promptGroupChatMode === "individual" &&
          !promptTargetCharacterId &&
          input.impersonate !== true;
        const characterAdvancedPromptIds = resolveCharacterAdvancedPromptIds(promptCharacterIds, chatMode, chatMeta);
        const deferCharacterMacros =
          characterIds.length > 1 &&
          promptGroupChatMode === "individual" &&
          (promptGroupResponseOrder !== "manual" || chatMode === "conversation") &&
          input.impersonate !== true;
        // A decoded {{#if}} branch keeps {{char}} and the character fields for the per-responder pass, as the prompt
        // render does, so an Individual responder never gets the shared context's character there (#10934).
        const conversationDecodeCharacterOptions = deferCharacterMacros
          ? { resolveOptions: { deferCharacterMacros: "all" as const } }
          : {};
        const shouldPrefixGroupHistorySpeakers =
          characterIds.length > 1 &&
          chatMode !== "game" &&
          promptGroupChatMode === "individual" &&
          (chatMode === "conversation" || chatMeta.groupSpeakerNamesInHistory === true);
        // The preset's level counts only where the preset assembles the prompt, matching the parameters sent below.
        const promptReasoning = resolveReasoningMacroValue({
          connection: conn,
          chatMode,
          chatParameters: chatMeta.chatParameters,
          baseReasoningEffort:
            presetId &&
            resolvedPreset &&
            !isStockMarinaraUniversalPreset(resolvedPreset) &&
            chatMode !== "conversation" &&
            chatMode !== "game"
              ? (parsePresetParameters(resolvedPreset.parameters).reasoningEffort ?? null)
              : reasoningEffort,
        });
        const personaStatBars = configuredPersonaStatBars(persona?.personaStats);
        const personaStatEffects = shownPersonaStatEffects({
          chatEnableAgents,
          ...shownTrackers,
          latestGameState: await selectedGameStateSnapshotPromise,
          personaStatBars,
        });
        const promptMacroContext = await buildPromptMacroContext({
          db,
          worldState: await selectedGameStateSnapshotPromise,
          characterIds: promptCharacterIds,
          groupCharacterIds: promptTargetCharacterId ? characterIds : undefined,
          personaName,
          personaPhoneticName,
          personaDescription,
          personaFields,
          variables: {
            gameStoryboardKeyframeCount: String(
              normalizeGameStoryboardKeyframeCount(chatMeta.gameStoryboardKeyframeCount),
            ),
          },
          localVariables: chatMacroVariables,
          groupScenarioOverrideText:
            typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
              ? (chatMeta.groupScenarioText as string).trim()
              : null,
          lastInput: currentUserInputContent(),
          chatId: input.chatId,
          model: conn.model,
          reasoning: promptReasoning,
          lastGenerationType: promptLastGenerationType,
          idleDuration: promptIdleDuration,
          timeZone: promptTimeZone,
          macroSources: [
            activeChatSummary ?? "",
            ...currentInputMessages().map((message) => message.content),
            // Agent prompts too, so `{{include::...}}` in them has lorebooks to read (#7212).
            ...pipelineConfiguredPromptAgents.flatMap((agent) => [
              agent.promptTemplate ?? "",
              JSON.stringify(agent.settings),
            ]),
            ...personaTrackingNotes(persona),
            // Author's notes, a chat's own system or Game prompt, and the preset's mode prompts.
            JSON.stringify(chatMeta),
            resolvedPreset ? JSON.stringify(resolvedPreset) : "",
            ...personaStatEffects,
          ],
          nameCharacterReferences: !(presetId && resolvedPreset && chatMode !== "conversation" && chatMode !== "game"),
          swipeOverride: loreSwipeOverride,
        });
        const referencedCharacterIds = new Set(Object.keys(promptMacroContext.characterReferences ?? {}));
        const conversationMacroFieldsByCharacterId = new Map<string, NonNullable<MacroContext["convoFields"]>>();
        const { profilesById: historyMacroProfilesById, unreadableIds } = await resolveCharacterMacroData(
          db,
          allCharacterIds,
          input.chatId,
        );
        const chatSummaryReaders = mergedChatSummaryReaders({
          characterIds,
          individual: promptGroupChatMode === "individual",
          impersonate: input.impersonate === true,
          narratorCharacterId: advancedMemorySettings.narratorCharacterId,
          profilesById: historyMacroProfilesById,
          unreadableIds,
        });
        // The record a reply keeps (#11136): an entry of private notes alone counts only for the readers its notes
        // name, as the prompt drops it for the others. A merged turn's readers are those above; otherwise the
        // responder's (a narrator reply with no character keeps every pick).
        const chatSummaryEntriesById = new Map(
          normalizeChatSummaryEntries(chatMeta.summaryEntries).map((entry) => [entry.id, entry]),
        );
        const chatSummaryScanFor = (targetCharId: string | null) =>
          chatSummaryScanSnapshot && !input.impersonate
            ? {
                entries: summaryPicksReaching(
                  chatSummaryScanSnapshot.entries,
                  chatSummaryEntriesById,
                  chatSummaryReaders
                    ? characterIds.filter(
                        (id) => id !== advancedMemorySettings.narratorCharacterId && historyMacroProfilesById.has(id),
                      )
                    : targetCharId
                      ? [targetCharId]
                      : null,
                ),
              }
            : null;

        // Decision statements in prompt conditionals (#6569). Asked once, before anything
        // below resolves a macro, so every place a condition is evaluated finds its answer.
        // The backend is only resolved when a statement exists: resolving it can start a
        // local model.
        let promptDecisionBackend: Awaited<ReturnType<typeof resolveDecisionBackend>> | undefined;
        const getPromptDecisionBackend = async () => {
          if (promptDecisionBackend === undefined)
            promptDecisionBackend = await resolveDecisionBackend(
              {
                getLocalDefault: () => appSettings.get(DECISION_SETTINGS_KEYS.localDefault),
                getThinkingPreGeneration: async () =>
                  (await appSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
                getDefaultConnection: () => connections.getDefaultForDecision(),
                getConnectionWithKey: (id) => connections.getWithKey(id),
                debugMode: requestDebug,
              },
              generationSignal,
            );
          return promptDecisionBackend;
        };
        const promptDecisionLimit = parseDecisionPromptQuestionLimit(
          await appSettings.get(DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY),
        );
        const decisionMessages = (): DecisionMessage[] =>
          chatMessages.map((message: any) => ({
            role: message.role,
            name:
              message.role === "user"
                ? personaName
                : (historyMacroProfilesById.get(messageSpeakerId(message) ?? "")?.name ?? NARRATOR_SPEAKER_NAME),
            content: typeof message.content === "string" ? message.content : "",
            media: decisionMediaForMessage({ extra: historyExtra(message) }, decisionMediaContext),
          }));
        // Sticky and cooldown (#6582): the chat's statement timers, moved on to this turn
        // once the turn is known below, and saved whenever they change.
        let decisionTiming: { state: DecisionTimerState; turn: number } | undefined;
        let savedDecisionTimers = JSON.stringify(readDecisionTimers(chatMeta[DECISION_TIMERS_METADATA_KEY]));
        const saveDecisionTimers = async () => {
          if (!decisionTiming) return;
          // A message-box draft is not a turn yet: its timer changes stay in this request.
          if (input.impersonateDraft) return;
          const next = JSON.stringify(decisionTiming.state);
          if (next === savedDecisionTimers) return;
          // The turn count only matters while a timer runs, so a chat without one is not written.
          if (!hasDecisionTimers(decisionTiming.state) && !chatMeta[DECISION_TIMERS_METADATA_KEY]) {
            savedDecisionTimers = next;
            return;
          }
          // A failed write never costs the turn its answers: it is logged, and the next
          // change tries again.
          try {
            await chats.patchMetadata(input.chatId, { [DECISION_TIMERS_METADATA_KEY]: decisionTiming.state });
            chatMeta[DECISION_TIMERS_METADATA_KEY] = decisionTiming.state;
            savedDecisionTimers = next;
          } catch (error) {
            logger.warn(error, "[decision] Could not save decision timers for chat %s", input.chatId);
          }
        };
        /** Answer a plan against these messages; undefined when there is nothing to ask or no model. */
        const answerDecisionPlan = async (
          plan: PromptDecisionPlan,
          messages: DecisionMessage[],
          latestMessageId: string | null,
          afterReply = false,
        ): Promise<MacroDecisionAnswers | undefined> => {
          if (plan.decisions.length === 0) return undefined;
          // A Decision model that cannot start or answer never fails the turn: its
          // statements read as no, like every other decision in this route.
          try {
            const backend = await getPromptDecisionBackend();
            if (!backend) {
              logger.debug(
                "[decision] Chat %s has %d decision statements but no decision model; they read as no",
                input.chatId,
                plan.decisions.length,
              );
              return undefined;
            }
            const answers = await answerPromptDecisions({
              plan,
              backend,
              chatId: input.chatId,
              messages,
              afterReply,
              timers: decisionTiming,
              cacheKey: promptDecisionCacheKey(
                input.chatId,
                latestMessageId,
                (await appSettings.get(DECISION_SETTINGS_KEYS.localDefault)) ??
                  (await connections.getDefaultForDecision())?.id ??
                  null,
              ),
            });
            await saveDecisionTimers();
            return answers;
          } catch (error) {
            if (generationSignal.aborted) throw error;
            logger.warn(error, "[decision] Prompt decisions failed for chat %s; they read as no", input.chatId);
            return undefined;
          }
        };
        const decisionPresetParts =
          presetId && resolvedPreset && chatMode !== "conversation" && chatMode !== "game"
            ? await Promise.all([
                presets.listSections(presetId),
                presets.listGroups(presetId),
                presets.listChoiceBlocksForPreset(presetId),
              ]).then(([sections, groups, choiceBlocks]) => ({ sections, groups, choiceBlocks, choices: chatChoices }))
            : undefined;
        // Reuse the prompt's scoped entries until a lorebook write invalidates the read.
        const activeEntriesRead: ActiveEntriesRead = {};
        const lorebookScopeFilters = {
          chatId: input.chatId,
          characterIds: withIdentityLorebookScope(promptCharacterIds),
          personaId,
          activeLorebookIds: chatActiveLorebookIds,
          excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
          excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
        };
        const decisionActiveLorebookEntries = await lorebooksStore.listActiveEntries(
          lorebookScopeFilters,
          activeEntriesRead,
        );
        const promptDecisionTexts = collectTurnDecisionTexts({
          preset: decisionPresetParts,
          ctx: promptMacroContext,
          extra: [
            personaDescription,
            activeChatSummary,
            chatMeta.groupScenarioText,
            // Resolved in the same macro pass as the prompt.
            chatMeta.authorNotes,
            ...personaStatEffects,
            // Conversation mode's system prompt replaces the preset sections: the chat's
            // own prompt when it has one, otherwise the preset's.
            ...(chatMode === "conversation"
              ? [
                  typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
                    ? chatMeta.customSystemPrompt
                    : resolvedPreset
                      ? resolvePresetModePrompt(resolvedPreset as Record<string, unknown>, "conversation")
                      : "",
                ]
              : []),
            ...(chatMode === "game"
              ? gameGmPromptDecisionTexts(
                  chatMeta,
                  resolvedPreset && presetId
                    ? resolvePresetModePrompt(resolvedPreset as Record<string, unknown>, "game")
                    : "",
                )
              : []),
          ],
        });
        // Every decision read before the reply is keyed to the newest message, id and text.
        const preReplyDecisionTurnId = latestTurnDecisionId(chatMessages);
        const decisionTimerState = readDecisionTimers(chatMeta[DECISION_TIMERS_METADATA_KEY]);
        decisionTiming = {
          state: decisionTimerState,
          turn: decisionTurnFor(decisionTimerState, preReplyDecisionTurnId),
        };
        const decisionTurn = decisionTiming.turn;
        const heldDecisions: HeldDecisions = (kind, key, modifiers) =>
          heldDecision(decisionTimerState, decisionTurn, kind, key, modifiers?.every, modifiers?.lasts);
        await saveDecisionTimers();
        // Worked out once: the agents' plan below includes the prompt's statements too.
        const promptDecisionReachable = reachableDecisionStatements(promptDecisionTexts, promptMacroContext);
        const promptDecisionPlan = planPromptDecisions(
          [{ texts: promptDecisionTexts, ctx: promptMacroContext, reachable: promptDecisionReachable }],
          promptDecisionLimit,
          { held: heldDecisions },
        );
        // Always an object: statements in activating lorebook entries are answered later
        // and merged into it, and the prompt builder and agents hold this same object.
        promptMacroContext.decisions =
          (promptDecisionPlan.decisions.length > 0
            ? await answerDecisionPlan(promptDecisionPlan, decisionMessages(), preReplyDecisionTurnId)
            : undefined) ?? {};
        // Lorebook entries activated by a decision (#6570), asked like the prompt's
        // statements and keyed to the same turn, within what the per-turn limit has left.
        const lorebookDecisions = createLorebookDecisionResolver({
          macroContext: promptMacroContext,
          // Held statements took no slot, so they leave the lorebook's share alone.
          limit: Math.max(0, promptDecisionLimit - promptDecisionPlan.decisions.filter((d) => !d.held).length),
          freeKeys: new Set(promptDecisionPlan.decisions.map((d) => d.key)),
          held: heldDecisions,
          answer: (plan) => answerDecisionPlan(plan, decisionMessages(), preReplyDecisionTurnId),
        });
        // Preset variables outrank chat variables, but their values only arrive
        // when the assembler runs — after history is resolved. Claim the names
        // now so a chat variable of the same name does not win by being early;
        // the claim is dropped once the real values are merged in below.
        if (presetId && resolvedPreset && chatMode !== "conversation" && chatMode !== "game") {
          const presetVariableNames = new Set<string>(parsePresetVariableNames(resolvedPreset.variableValues));
          for (const choiceBlock of decisionPresetParts
            ? decisionPresetParts.choiceBlocks
            : await presets.listChoiceBlocksForPreset(presetId)) {
            presetVariableNames.add(choiceBlock.variableName);
          }
          if (presetVariableNames.size > 0) promptMacroContext.deferredPresetVariableNames = presetVariableNames;
        }
        const resolveHistoryMessageMacros = <T extends { content: string; characterId?: string | null }>(
          messages: T[],
        ): T[] => resolvePromptMessageMacros(messages, promptMacroContext, historyMacroProfilesById);
        const resolvePromptMacros = (value: string) => resolveMacros(value, promptMacroContext);
        const resolvePersonaPromptMacros = (value: string) =>
          resolveMacros(value, promptMacroContext, deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined);
        // A regenerated user message is written as the persona too.
        const sendPersonaPublicFace = sendsPersonaPublicFace(chatMode, chatMeta, {
          impersonate: input.impersonate === true || regenMsg?.role === "user",
        });
        // #9425: each responder of an Individual Roleplay group chat sees the others' Public faces. Character turns
        // only: impersonate and a regenerated user message write as the persona.
        const sendOtherPublicFaces =
          chatMode === "roleplay" &&
          allCharacterIds.length > 1 &&
          groupGenerationMode === "individual" &&
          chatMeta.groupPublicFacesEnabled === true &&
          !input.impersonate &&
          regenMsg?.role !== "user";
        personaDescription = resolvePersonaPromptMacros(personaDescription);
        personaFields = {
          ...personaFields,
          example: resolvePersonaPromptMacros(personaFields.example ?? ""),
          personality: resolvePersonaPromptMacros(personaFields.personality ?? ""),
          scenario: resolvePersonaPromptMacros(personaFields.scenario ?? ""),
          backstory: resolvePersonaPromptMacros(personaFields.backstory ?? ""),
          appearance: resolvePersonaPromptMacros(personaFields.appearance ?? ""),
          // Only a face this turn sends resolves before the preset; otherwise its macros keep running with the
          // agent context, after assembly.
          ...(sendPersonaPublicFace ? { publicFace: resolvePersonaPromptMacros(personaFields.publicFace ?? "") } : {}),
        };
        const resolvePromptMacrosWithoutVariableWrites = (value: string) =>
          resolveMacrosForPreview(value, promptMacroContext, { trimResult: false });
        const resolvePromptMacrosForLorebook = (
          value: string,
          lorebookEntryCounts?: Readonly<Record<string, number>>,
        ) => {
          setLorebookEntryCounts(promptMacroContext, lorebookEntryCounts);
          return resolveMacrosWithVariableSnapshot(
            value,
            promptMacroContext,
            deferCharacterMacros ? { deferCharacterMacros: "names" } : undefined,
          );
        };
        let promptRegexScripts: Awaited<ReturnType<typeof regexScriptsStore.list>> | null = null;
        const getPromptRegexScripts = async () => {
          promptRegexScripts ??= await regexScriptsStore.list();
          return promptRegexScripts;
        };

        // Apply regex scripts to prompt message content
        // Macro context is available now, so regex find/replace/trim fields can use prompt macros.
        // Gated to iteration 0 because applyRegexScriptsToPromptMessages mutates
        // message.content in place — running it again on a Mari follow-up pass
        // would stack non-idempotent user regex scripts on already-rewritten text.
        // The newly appended Mari turn is run through the same transforms below
        // before it lands in runningMessagesForFollowUp, so each message still
        // gets exactly one pass.
        if (followUpIteration === 0) {
          if (!deferGroupPromptRegex) {
            const regexScripts = await getPromptRegexScripts();
            applyRegexScriptsToPromptMessages(mappedMessages, regexScripts, {
              resolveMacros: (value, randomSeed) =>
                resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
              targetCharacterId: promptTargetCharacterId,
              targetPromptPresetId: presetId ?? null,
            });
            if (regenerateUserSourceMessage) {
              const sourceMessages = [regenerateUserSourceMessage];
              applyRegexScriptsToPromptMessages(sourceMessages, regexScripts, {
                resolveMacros: (value, randomSeed) =>
                  resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
                targetCharacterId: promptTargetCharacterId,
                targetPromptPresetId: presetId ?? null,
              });
            }
          }

          // Always collapse 3+ consecutive blank lines into a double newline —
          // these waste tokens and produce messy logs regardless of user regex settings.
          // Matches pure newlines AND lines that contain only whitespace.
          for (const msg of mappedMessages) {
            msg.content = msg.content.replace(/\n([ \t]*\n){2,}/g, "\n\n");
          }
          if (regenerateUserSourceMessage) {
            regenerateUserSourceMessage.content = regenerateUserSourceMessage.content.replace(
              /\n([ \t]*\n){2,}/g,
              "\n\n",
            );
          }
          mappedMessages.splice(0, mappedMessages.length, ...resolveHistoryMessageMacros(mappedMessages));
          if (regenerateUserSourceMessage) {
            regenerateUserSourceMessage = resolveHistoryMessageMacros([regenerateUserSourceMessage])[0] ?? null;
          }
          const lorebookKeeperSources = lorebookKeeperMessages.map(promptRow);
          lorebookKeeperMessages = resolveHistoryMessageMacros(
            lorebookKeeperMessages.map((message: any, index) => ({
              ...message,
              content: conversationPromptHistoryContent(lorebookKeeperSources[index]!, chatMode),
              characterId: typeof message.characterId === "string" && message.characterId ? message.characterId : null,
            })),
          ).map((message, index) => ({
            ...message,
            content: roleplayAgentText(message.content, lorebookKeeperSources[index], agentWhisperNames),
          }));
          // A room stores each player's original words separately. Even with a single AI (or just
          // a GM), the model needs to know which human wrote each one. Keep Game address tags first.
          if (roomPolicy && chatMode !== "conversation" && !shouldPrefixGroupHistorySpeakers) {
            const action = prefixRoomSpeakers(mappedMessages, chatMode === "game");
            if (chatMode === "game") latestRoomGameAction = action;
          }
          if (shouldPrefixGroupHistorySpeakers && !deferGroupPromptRegex) {
            const characterNamesById = await getGroupHistoryCharacterNamesById();
            mappedMessages.splice(
              0,
              mappedMessages.length,
              ...prefixGroupIndividualHistorySpeakers(mappedMessages, {
                personaName,
                characterNamesById,
              }),
            );
          }
        }
        if (followUpIteration === 0) {
          runningMessagesForFollowUp = [...mappedMessages];
          finalMessages = [...runningMessagesForFollowUp];
        }
        const roleplayHistoryBodies = new Map(mappedMessages.map((message) => [message.id, message.content]));
        if (regenerateUserSourceMessage) {
          regenerateUserMessage = buildUserMessageRegenerationPromptFromSource(regenerateUserSourceMessage);
        }
        promptMacroContext.lastInput = currentUserInputContent();
        const toLorebookScanMessages = () =>
          buildLorebookScanMessagesWithGenerationGuide(
            currentInputMessages().map((m) => ({
              role: m.role,
              content: m.content,
            })),
            input,
            resolvePromptMacrosWithoutVariableWrites,
          );
        const deferredLorebookTimingBaseline = deferConversationLorebookScanToResponder
          ? await lorebookTurn.read(chatMeta)
          : undefined;
        const scanConversationLorebooks = async (
          targetCharacterIds: string[],
          options: { previewOnly?: boolean; recordSnapshot?: boolean } = {},
        ) => {
          sendProgress("lorebooks");
          const lorebookTiming = options.previewOnly
            ? deferredLorebookTimingBaseline
            : await lorebookTurn.read(chatMeta);
          const lorebookResult = await processLorebooks(db, toLorebookScanMessages(), null, {
            chatId: input.chatId,
            characterIds: withIdentityLorebookScope(targetCharacterIds),
            personaId,
            activeLorebookIds: chatActiveLorebookIds,
            excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
            excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
            capabilityProvider: lorebookScopeExclusions.capabilityProvider,
            wrapFormat,
            swipeOverride: loreSwipeOverride,
            activeEntriesRead,
            tokenBudget: resolveLorebookTokenBudget(chatMeta),
            chatEmbedding: chatContextEmbedding,
            semanticEmbeddingsByLorebookId: lorebookSemanticEmbeddingsById,
            semanticEmbeddingSpaceId: lorebookSemanticEmbeddingSpaceId,
            semanticSimilarityBaseline: lorebookSemanticSimilarityBaseline,
            entryStateOverrides: lorebookTiming?.entryStateOverrides,
            entryTimingStates: lorebookTiming?.entryTimingStates,
            previewOnly: options.previewOnly,
            generationTriggers: lorebookGenerationTriggers,
            resolveContent: resolvePromptMacrosForLorebook,
            resolveDecisions: lorebookDecisions,
          });
          if (options.recordSnapshot !== false) lorebookScanSnapshot = toLorebookScanSnapshot(lorebookResult);
          rememberKnowledgeRouterActivatedLorebookIds(
            knowledgeRouterActivatedLorebookEntryIds,
            knowledgeRouterExcludedLorebookEntryIds,
            lorebookResult,
          );
          knowledgeRouterActivationPassCompleted = true;

          if (!options.previewOnly) {
            Object.assign(
              chatMeta,
              await persistLorebookState({
                db,
                chats,
                chatId: input.chatId,
                fallbackMeta: chatMeta,
                entryStateOverrides: lorebookResult.updatedEntryStateOverrides,
                entryTimingStates: lorebookResult.updatedEntryTimingStates,
              }),
            );
          }
          return lorebookResult;
        };
        const injectCharacterAdvancedPrompts = async () => {
          if (characterAdvancedPromptsInjected) return;
          const entries = await collectCharacterAdvancedPromptEntries(
            db,
            characterAdvancedPromptIds,
            promptMacroContext,
            wrapFormat,
            rememberCharacterPostHistory,
            impersonatePublicFaces,
            promptCardTexts,
            resolveCharacterAdvancedPromptIds(characterIds, chatMode, chatMeta),
            toLorebookScanMessages(),
          );
          if (entries.length > 0) {
            finalMessages = injectAtDepth(finalMessages, entries);
          }
          characterAdvancedPromptsInjected = true;
        };
        const chatActiveLorebookSourceFilter = (excludedLorebookIds: string[]) => {
          let scopedIdsPromise: Promise<Set<string>> | null = null;
          return async (sourceIds: string[], source: "manual" | "chat_active" | "none") => {
            if (source !== "chat_active" || sourceIds.length === 0) return sourceIds;
            scopedIdsPromise ??= (async () => {
              const allLorebooks = (await lorebooksStore.list()) as unknown as Lorebook[];
              const relevantLorebooks = filterRelevantLorebooks(allLorebooks, {
                chatId: input.chatId,
                characterIds: withIdentityLorebookScope(promptCharacterIds),
                personaId,
                activeLorebookIds: chatActiveLorebookIds,
                excludedLorebookIds,
                excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
              });
              return new Set(relevantLorebooks.map((lorebook) => lorebook.id));
            })();
            const scopedIds = await scopedIdsPromise;
            return sourceIds.filter((id) => scopedIds.has(id));
          };
        };
        const filterChatActiveLorebookSourceIdsForPrompt = chatActiveLorebookSourceFilter(
          lorebookScopeExclusions.excludedLorebookIds,
        );
        // Package claims don't hide a book from agent lorebook triggers (as in the agent retry route).
        const filterChatActiveLorebookSourceIdsForAgentTriggers = chatActiveLorebookSourceFilter(
          lorebookScopeExclusions.unclaimedExcludedLorebookIds,
        );

        // Compute chat embedding for semantic lorebook matching (if any entries are vectorized)
        sendProgress("embedding");
        const _tEmbed = Date.now();
        let chatContextEmbedding: number[] | null = null;
        let lorebookSemanticEmbeddingsById: Map<string, number[] | number[][] | null> | undefined;
        let lorebookSemanticSimilarityBaseline = 0;
        let lorebookSemanticEmbeddingSpaceId: string | null = null;
        const knowledgeRouterActivatedLorebookEntryIds = new Set<string>();
        const knowledgeRouterExcludedLorebookEntryIds = new Set<string>();
        let knowledgeRouterActivationPassCompleted = false;
        try {
          const activeEntries = decisionActiveLorebookEntries as LorebookEntry[];
          const hasVectorizedEntries = activeEntries.some(
            (entry) => Array.isArray(entry.embedding) && entry.embedding.length > 0,
          );
          if (hasVectorizedEntries && memoryRecallVectorizerAvailable) {
            const allLorebooks = (await lorebooksStore.list()) as unknown as Lorebook[];
            const relevantLorebooks = filterRelevantLorebooks(allLorebooks, lorebookScopeFilters) as Lorebook[];
            const semanticEmbeddings = await buildLorebookSemanticEmbeddingsById({
              lorebooks: relevantLorebooks,
              entries: activeEntries,
              scanMessages: toLorebookScanMessages(),
              embeddingSource: memoryRecallEmbeddingSource,
              signal: generationSignal,
            });
            chatContextEmbedding = semanticEmbeddings.defaultEmbedding;
            lorebookSemanticEmbeddingsById = semanticEmbeddings.embeddingsByLorebookId;
            lorebookSemanticSimilarityBaseline = semanticEmbeddings.similarityBaseline;
            lorebookSemanticEmbeddingSpaceId = semanticEmbeddings.embeddingSpaceId;
          }
        } catch {
          // Embedding generation is optional — if it fails, fall back to keyword-only matching
        }
        logger.debug(`[timing] Embedding: ${Date.now() - _tEmbed}ms`);

        sendProgress("assembling");
        const _tAssemble = Date.now();
        if (presetId && resolvedPreset && chatMode !== "conversation" && chatMode !== "game") {
          const preset = resolvedPreset;
          wrapFormat = (preset.wrapFormat as "xml" | "markdown" | "none") || "xml";
          // Read once above, under the same condition, for decision statements.
          const [sections, groups, choiceBlocks] = decisionPresetParts
            ? [decisionPresetParts.sections, decisionPresetParts.groups, decisionPresetParts.choiceBlocks]
            : await Promise.all([
                presets.listSections(presetId),
                presets.listGroups(presetId),
                presets.listChoiceBlocksForPreset(presetId),
              ]);
          for (const section of sections) {
            if (section.enabled !== "true" || section.isMarker !== "true" || !section.markerConfig) continue;
            try {
              const markerConfig = JSON.parse(section.markerConfig) as { type?: unknown; agentType?: unknown };
              const runtimeType =
                markerConfig.type === "agent_data" && typeof markerConfig.agentType === "string"
                  ? toRuntimeAgentSectionType(markerConfig.agentType, runtimeSectionEligibleAgentTypes)
                  : null;
              if (runtimeType) runtimeAgentSectionTypes.add(runtimeType);
            } catch {
              /* ignore malformed marker config */
            }
          }
          const runtimeAgentNonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
          const runtimeAgentData = Object.fromEntries(
            Array.from(runtimeAgentSectionTypes).map((agentType) => {
              const tokens = makeRuntimeAgentSectionTokens(agentType, runtimeAgentNonce);
              runtimeAgentSectionTokens.set(agentType, tokens);
              return [
                agentType,
                {
                  text: tokens.placeholder,
                  startToken: tokens.start,
                  endToken: tokens.end,
                },
              ];
            }),
          );

          const assemblerInput: AssemblerInput = {
            deferMemoryRecall: true,
            sendOtherPublicFaces,
            worldState: promptMacroContext.worldState,
            model: conn.model,
            reasoning: promptReasoning,
            agentHistoryMessageId: input.regenerateMessageId ?? undefined,
            deferMessagePostProcessing: true,
            db,
            preset: preset as any,
            sections: sections as any,
            groups: groups as any,
            choiceBlocks: choiceBlocks as any,
            chatChoices,
            localVariables: chatMacroVariables,
            onCharacterPostHistoryResolved: rememberCharacterPostHistory,
            chatId: input.chatId,
            characterIds: promptCharacterIds,
            lorebookCharacterIds: withIdentityLorebookScope(promptCharacterIds),
            groupCharacterIds: characterIds,
            // Each responder's turn is scoped to its own card (see scopeIndividualGroupMessagesForTarget). An
            // impersonated turn writes as the persona and sees the cards as the Peek dry run does.
            individualGroupTurns: deferGroupPromptRegex,
            cardTexts: promptCardTexts,
            // Injected below, after assembly.
            sharedReferenceSources: [
              ...(typeof chatMeta.authorNotes === "string" ? [chatMeta.authorNotes] : []),
              ...personaStatEffects,
            ],
            personaId,
            personaName,
            personaPhoneticName,
            personaDescription,
            personaFields,
            sendPersonaPublicFace,
            personaPoolsLive,
            liveCharacterPoolKeys,
            personaStats: (() => {
              if (!persona?.personaStats) return undefined;
              if (typeof persona.personaStats !== "string") return persona.personaStats;
              try {
                return JSON.parse(persona.personaStats);
              } catch {
                return undefined;
              }
            })(),
            chatMessages: mappedMessages,
            historyDropStep,
            separateSummaryForCache: conn.enableCaching === "true",
            lorebookScanMessages: toLorebookScanMessages(),
            chatSummary: activeChatSummary,
            chatSummaryReaders,
            chatSummaryLayout: activeChatSummarySource.layout,
            recalledSummaries: activeChatSummarySource.recalledSummaries,
            ...(advancedMemoryEnabled ? { advancedMemory: {}, deferAdvancedMemory: true } : {}),
            enableAgents: chatEnableAgents,
            activeAgentIds: chatActiveAgentIds,
            activeLorebookIds: chatActiveLorebookIds,
            forcedLorebookEntryIds: ownerSpatialProjection?.lorebookEntryIds ?? [],
            excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
            excludedLorebookSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
            capabilityLorebookContext: lorebookScopeExclusions.capabilityProvider,
            swipeOverride: loreSwipeOverride,
            activeEntriesRead,
            lorebookTokenBudget: resolveLorebookTokenBudget(chatMeta),
            chatEmbedding: chatContextEmbedding,
            semanticEmbeddingsByLorebookId: lorebookSemanticEmbeddingsById,
            semanticEmbeddingSpaceId: lorebookSemanticEmbeddingSpaceId,
            semanticSimilarityBaseline: lorebookSemanticSimilarityBaseline,
            ...(await lorebookTurn.read(chatMeta)),
            gameState: null,
            generationTriggers: lorebookGenerationTriggers,
            groupScenarioOverrideText:
              typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
                ? (chatMeta.groupScenarioText as string).trim()
                : null,
            runtimeAgentData,
            lastGenerationType: promptLastGenerationType,
            idleDuration: promptIdleDuration,
            timeZone: promptTimeZone,
            impersonate: input.impersonate === true,
            preserveImpersonatePresetSections: input.impersonate === true && presetSource === "impersonate",
            impersonatePublicFaces,
            deferCharacterMacros,
            decisions: promptMacroContext.decisions,
            lorebookDecisions,
          };

          const assembled = await assemblePrompt(assemblerInput);
          for (const id of assembled.referencedCharacterIds) referencedCharacterIds.add(id);
          // The Author's Note is resolved after assembly, so its `{{<ID>}}` macros need the preset's references.
          Object.assign(promptMacroContext, assembled.referenceMacros);
          Object.assign(promptMacroContext.variables, assembled.macroVariables);
          // Preset values are available now, so deferred names resolve normally
          // (and preset-first) in the provider-boundary pass. Conditionals were
          // encoded rather than decided, so settle those here: the boundary pass
          // resolves macros but does not re-enter a stored block.
          delete promptMacroContext.deferredPresetVariableNames;
          decodeDeferredPresetConditionals(mappedMessages, promptMacroContext);
          if (regenerateUserSourceMessage) {
            decodeDeferredPresetConditionals([regenerateUserSourceMessage], promptMacroContext);
          }
          decodeDeferredPresetConditionals(lorebookKeeperMessages, promptMacroContext);
          promptMacroContext.agentData = {
            ...promptMacroContext.agentData,
            ...assembled.macroAgentData,
          };
          lorebookPromptScanResult = assembled.lorebookScanResult ?? null;
          peekInjectedBlocks.push(...worldInfoPeekBlocks(assembled.lorebookScanResult?.depthEntries));
          if (assembled.lorebookActivatedEntries || assembled.lorebookBudgetSkippedEntries) {
            lorebookScanSnapshot = {
              activatedEntries: assembled.lorebookActivatedEntries ?? [],
              budgetSkippedEntries: assembled.lorebookBudgetSkippedEntries ?? [],
              ...(assembled.lorebookScanResult?.chanceSkippedEntries?.length
                ? { chanceSkippedEntries: assembled.lorebookScanResult.chanceSkippedEntries }
                : {}),
              totalTokensEstimate:
                assembled.lorebookScanResult?.totalTokensEstimate ??
                estimateTextTokens((assembled.lorebookActivatedEntries ?? []).map((entry) => entry.content).join("")),
              totalEntries: (assembled.lorebookActivatedEntries ?? []).length,
            };
          }
          presetHandledLorebooks =
            presetHasLorebookMarker(sections) ||
            assembled.lorebookDepthEntriesCount > 0 ||
            !!assembled.updatedEntryStateOverrides ||
            assembled.updatedEntryTimingStates !== undefined;
          if (assembled.lorebookActivatedEntries || assembled.lorebookBudgetSkippedEntries) {
            rememberKnowledgeRouterActivatedLorebookIds(
              knowledgeRouterActivatedLorebookEntryIds,
              knowledgeRouterExcludedLorebookEntryIds,
              {
                activatedEntries: assembled.lorebookActivatedEntries ?? [],
                budgetSkippedEntries: assembled.lorebookBudgetSkippedEntries ?? [],
              },
            );
            knowledgeRouterActivationPassCompleted = true;
          } else if (presetHandledLorebooks) {
            knowledgeRouterActivationPassCompleted = true;
          }
          finalMessages = assembled.messages;
          // Agent previews are built before the provider-boundary pass.
          decodeDeferredPresetConditionals(finalMessages, promptMacroContext);
          advancedMemoryPlacements = assembled.advancedMemoryPlacements ?? [];
          presetOwnsAgentPlacement = true;
          characterAdvancedPromptsInjected = true;
          if (!isStockMarinaraUniversalPreset(resolvedPreset)) {
            temperature = assembled.parameters.temperature;
            topP = assembled.parameters.topP ?? 1;
            topK = assembled.parameters.topK ?? 0;
            minP = assembled.parameters.minP ?? 0;
            frequencyPenalty = assembled.parameters.frequencyPenalty ?? 0;
            presencePenalty = assembled.parameters.presencePenalty ?? 0;
            showThoughts = assembled.parameters.showThoughts ?? true;
            reasoningEffort = assembled.parameters.reasoningEffort ?? null;
            verbosity = assembled.parameters.verbosity ?? null;
            serviceTier = assembled.parameters.serviceTier ?? null;
            assistantPrefill = assembled.parameters.assistantPrefill ?? "";
            assistantReasoningPrefill = assembled.parameters.assistantReasoningPrefill ?? "";
            customThinkingTags = normalizeThinkingTagPairs(assembled.parameters.customThinkingTags);
            customParameters = mergeCustomParameters(customParameters, assembled.parameters.customParameters);
            if (assembled.parameters.enabledParameters) {
              enabledParameters = { ...(enabledParameters ?? {}), ...assembled.parameters.enabledParameters };
            }
            // Kept as written: a leading newline ("\nUser:") is part of a stop string.
            stopSequences = (assembled.parameters.stopSequences ?? []).filter((value) => value.trim().length > 0);
          }

          Object.assign(
            chatMeta,
            await persistLorebookState({
              db,
              chats,
              chatId: input.chatId,
              fallbackMeta: chatMeta,
              entryStateOverrides: assembled.updatedEntryStateOverrides,
              entryTimingStates: assembled.updatedEntryTimingStates,
            }),
          );
        }

        // Conversation mode: inject built-in DM-style system prompt
        let convoAwarenessBlock: string | null = null;
        if (chatMode === "conversation") {
          const deferPresenceDelayToResponders = characterIds.length > 1 && groupGenerationMode === "individual";
          const presenceRuntime = await resolveConversationPresenceRuntime({
            db,
            chatId: input.chatId,
            chatMeta,
            characterIds,
            chars,
            chats,
            actualNow: new Date(),
            promptNow,
            forCharacterId: input.forCharacterId,
            groupExchangeOpenerId,
            mentionedCharacterNames: input.mentionedCharacterNames,
            shouldAccountAutonomousGeneration,
            skipDailyBudget: input.autonomousIntentKey === "exchange_after_user",
            regenerateMessageId: input.regenerateMessageId,
            impersonate: input.impersonate,
            skipPresenceDelay: input.skipPresenceDelay,
            presenceBypass: input.presenceBypass,
            // A check-in of their own keeps to the real schedule.
            onStoryTime:
              !roomPolicy &&
              !shouldAccountAutonomousGeneration &&
              (await isAnsweredOnStoryTime({ chat, chatMeta, messages: allChatMessages, chats })),
            turnUserMessageId: currentTurnUserMessageId,
            presenceSkips,
            deferPresenceDelayToResponders,
            supportsHiddenFromAI,
            contextMessageLimit,
            historyDropStep,
            chatMessages,
            finalMessages,
            abortSignal: generationSignal,
            writeSse: (payload) => {
              sendSseEvent(reply, payload as Parameters<typeof sendSseEvent>[1]);
            },
            endSse: () => {
              endGenerationOutput(reply);
            },
            mapChatHistoryMessageForPrompt,
            resolveHistoryMessageMacros,
          });
          if (presenceRuntime.ended || presenceRuntime.aborted) {
            return;
          }
          chatMessages = presenceRuntime.chatMessages;
          finalMessages = presenceRuntime.finalMessages;
          const { convoCharInfo, convoCharNames, charNameList, isGroup } = presenceRuntime;
          conversationIsGroup = isGroup;
          conversationCharacterNames = convoCharNames;
          conversationRespondingCharacterIds = new Set(presenceRuntime.respondingCharacterIds);
          conversationResponderDelays = new Map(Object.entries(presenceRuntime.responderDelays));
          conversationMentionResponderDelays = new Map(Object.entries(presenceRuntime.mentionResponderDelays ?? {}));
          conversationPresenceDelayStartedAt = presenceRuntime.presenceDelayStartedAt;
          conversationCharacterPresenceById = new Map(
            convoCharInfo.map((character) => [
              character.charId,
              {
                displayName: character.displayName,
                status: character.status,
                activity: character.activity,
                talkativeness: character.talkativeness,
              },
            ]),
          );

          const nowInstant = new Date();
          const conversationSummaryFallback = await connections.getFallbackForAgents();
          const preparedHistory = await prepareConversationPromptHistory({
            finalMessages,
            chatMessages,
            scopedMessages,
            regenerateMessageId: input.regenerateMessageId,
            chatMeta,
            chatId: input.chatId,
            chats,
            chars,
            characterIds,
            allCharacterIds,
            convoCharInfo,
            convoCharNames,
            personaName,
            nowInstant,
            promptTimeZone,
            wrapFormat,
            connection: {
              provider: conn.provider,
              apiKey: conn.apiKey,
              model: conn.model,
              maxContext: conn.maxContext,
              openrouterProvider: conn.openrouterProvider,
              maxTokensOverride: conn.maxTokensOverride,
            },
            connectionId: conn.id,
            baseUrl,
            fallbackConnection: conversationSummaryFallback,
            fallbackBaseUrl: conversationSummaryFallback ? resolveBaseUrl(conversationSummaryFallback) : "",
            summaryEmbeddingOptions: {
              embeddingSource: memoryRecallEmbeddingSource,
              signal: generationSignal,
            },
            summaryVectorizerAvailable: memoryRecallVectorizerAvailable,
            includeRecallHistory: longTermMemoryListed && !input.regenerateMessageId,
          });
          finalMessages = preparedHistory.finalMessages;
          conversationRecallHistory = preparedHistory.recallHistoryMessages;

          // Conversation-mode profiles (Convo ONLY): display name, about-me, behavior
          // Built entirely inside this branch, so none of these fields can reach
          // RP/VN/Game prompts. `convoFields` is set on the shared macro context here
          // (never elsewhere), so {{char_about}}/{{convo_behavior}}/etc. resolve to ""
          // in every other mode even if placed in a shared card/lorebook surface.
          const aboutMeOverrides = (chatMeta.conversationAboutMeOverrides ?? {}) as Record<string, string>;
          const autoInjectAbout = chatMeta.conversationAboutMeInject !== false;
          const effectiveAbout = (id: string, fallback: string): string => {
            const override = aboutMeOverrides[id];
            return typeof override === "string" && override.trim() ? override : fallback;
          };
          const profileParticipants: ConversationProfileParticipant[] = [];
          for (const info of convoCharInfo) {
            const charRow = await chars.getById(info.charId, input.chatId);
            let cdata: CharacterData | null = null;
            if (charRow) {
              try {
                cdata = (typeof charRow.data === "string" ? JSON.parse(charRow.data) : charRow.data) as CharacterData;
              } catch {
                cdata = null;
              }
            }
            const cf = readCharacterConvoFields(cdata);
            profileParticipants.push({
              id: info.charId,
              name: info.name,
              displayName: cf.convoDisplayName || info.name,
              aboutMe: effectiveAbout(info.charId, cf.aboutMe),
              isPersona: false,
              behavior: cf.convoBehavior,
              postHistoryInstructions: cf.postHistoryInstructions,
            });
          }
          if (persona) {
            const personaAboutDefault = typeof persona.aboutMe === "string" ? persona.aboutMe : "";
            const personaConvoDisplay = typeof persona.convoDisplayName === "string" ? persona.convoDisplayName : "";
            profileParticipants.push({
              id: persona.id as string,
              name: persona.name,
              displayName: personaConvoDisplay || persona.name,
              aboutMe: effectiveAbout(persona.id as string, personaAboutDefault),
              isPersona: true,
              // Personas represent the user. Preserve legacy card data for
              // round-trips, but never use it to steer the user's behavior.
              behavior: null,
              postHistoryInstructions: "",
            });
          }
          const personaProfile = profileParticipants.find((participant) => participant.isPersona);
          for (const participant of profileParticipants) {
            if (participant.isPersona) continue;
            conversationMacroFieldsByCharacterId.set(participant.id, {
              charDisplayName: participant.displayName,
              charAbout: participant.aboutMe ?? "",
              personaAbout: personaProfile?.aboutMe ?? "",
              convoBehavior: participant.behavior?.instruction ?? "",
            });
          }
          const convoProfileBlocks = buildConversationProfileBlocks({
            participants: profileParticipants,
            primaryCharacterId: input.forCharacterId ?? convoCharInfo[0]?.charId ?? null,
            autoInjectAbout,
            isGroup,
            resolveMacros: resolvePromptMacros,
          });
          promptMacroContext.convoFields = convoProfileBlocks.convoFields;

          // Build the system prompt
          // Use custom system prompt if set, otherwise the built-in default
          const customPrompt =
            typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
              ? (chatMeta.customSystemPrompt as string)
              : null;
          const selectedConversationPrompt =
            resolvedPreset && chatMode === "conversation"
              ? resolvePresetModePrompt(resolvedPreset as Record<string, unknown>, "conversation")
              : "";

          const conversationPromptTemplate =
            customPrompt ?? (selectedConversationPrompt || DEFAULT_CONVERSATION_PROMPT);
          identityFallbackPromptTemplateSources.push(conversationPromptTemplate);
          conversationContextMacroSlots = resolveConversationContextMacroSlots(conversationPromptTemplate);
          const individualConversationGroup = isGroup && promptGroupChatMode === "individual";
          conversationScopesAwarenessToResponder = individualConversationGroup && !input.impersonate;
          const aliasedConversationPrompt = (
            individualConversationGroup
              ? conversationPromptTemplate
              : conversationPromptTemplate.replace(/\{\{charName\}\}/g, charNameList)
          ).replace(/\{\{userName\}\}/g, personaName);
          // The lorebook scan runs after this render (per responder in Individual groups), so Outlets render as
          // placeholders the lorebook injection below fills (#10934).
          conversationOutlets = deferConversationOutlets(aliasedConversationPrompt);
          const renderedConversationPrompt = resolveMacros(
            aliasedConversationPrompt,
            conversationOutlets.macroContext(promptMacroContext),
            // Defer {{#if}} blocks that test a relocation macro — their value is
            // filled in later; the decode pass below evaluates them (#3448). An Outlet's value comes from the
            // lorebook scan, so a block that tests one waits too (#10934).
            {
              deferConditionalOperand: (operand) =>
                isRelocationConditionOperand(operand) || isOutletConditionOperand(operand),
              ...(deferCharacterMacros ? { deferCharacterMacros: "all" as const } : {}),
            },
          );
          // Mark each relocation macro a deferred conditional actually references
          // as "used" so its retrieval runs and its value is captured for the
          // decode. Reads the real tokens (not a regex), so it agrees exactly
          // with what was deferred above — no over/under-match (#3449).
          for (const operand of collectDeferredRelocationConditionOperands(renderedConversationPrompt)) {
            const key = relocationKeyForOperand(operand);
            if (key) conversationContextMacroSlots[key] = true;
          }
          const conversationInstructionParts = [unwrapConversationInstructions(renderedConversationPrompt)];

          if (individualConversationGroup) {
            conversationInstructionParts.push("This is a group DM with other participants.");
          } else if (isGroup) {
            conversationInstructionParts.push(
              [
                `This is a group DM. Each character responds in their own voice and personality. Not every character needs to respond every time; only those who would naturally react.`,
                `IMPORTANT: Prefix each character's line with their name. Example:`,
                `${convoCharNames[0] ?? "Alice"}: hey whats up`,
                `${convoCharNames[1] ?? "Bob"}: not much lol`,
                `If a character sends multiple lines in a row, only prefix the first line:`,
                `${convoCharNames[0] ?? "Alice"}: so anyway`,
                `i was thinking about that`,
                `${convoCharNames[1] ?? "Bob"}: yeah?`,
              ].join("\n"),
            );
          }
          conversationInstructionParts.push(CONVERSATION_NO_REPEAT_INSTRUCTION);

          let conversationSystemPrompt = formatConversationInstructionsForWrap(
            conversationInstructionParts.filter((part) => part.trim().length > 0).join("\n"),
            wrapFormat,
          );

          // A reply thread to a Roleplay DM is texting; meeting in person continues in that Roleplay (#10825).
          const roleplayDmThread = roomPolicy
            ? null
            : await describeRoleplayDmThread({
                conversation: chat,
                messages: allChatMessages,
                getChat: (id) => chats.getById(id),
                characterName: characterNameLookup(chars),
              });
          // The story this chat belongs to: its link, or for a private Roleplay DM thread the Roleplay it came from.
          const storyLink = roomPolicy ? null : storyLinkOf({ ...chat, mode: "conversation", metadata: chatMeta });
          const { connectedChatBlock, commandStory, storyTime, connectedChatBlocksByCharacterId } =
            await resolveConversationConnectedChatContext({
              chatId: input.chatId,
              characterIds,
              repliesIndividually: promptGroupChatMode === "individual",
              connectedChatId: storyLink?.storyChatId ?? null,
              storyKind: storyLink?.kind,
              messages: allChatMessages,
              roleplayDmThread,
              sceneEnabled: conversationCommandsEnabled && isConversationCommandEnabled(chatMeta, "scene"),
              chatMeta,
              personaName,
              chats,
              chars,
              gameStateStore,
              agentsStore,
              impersonate: regenMsg?.role === "user",
              wrapFormat,
              messageBudget: linkedTextBudget(
                [{ role: "system", content: conversationSystemPrompt }, ...finalMessages],
                promptWindow,
              ),
            });

          conversationCommandsReminder = await buildConversationCommandsReminder({
            roleplayDmThread,
            story: commandStory,
            enabled: conversationCommandsEnabled,
            chatMode,
            chatMeta,
            characterIds,
            personaName,
            chatId: input.chatId,
            musicPlayerEnabled: input.musicPlayerEnabled,
            musicPlayerSource: input.musicPlayerSource,
            chats,
            chars,
            agentsStore,
            db,
            wrapFormat,
            resolvePromptMacros,
            // Counted over the whole chat, as the check before making the clip is, not the trimmed context. Without a
            // working video connection [video] isn't offered, as [selfie] isn't without an image connection.
            videoCommandAllowed:
              automaticVideoAllowed(
                allChatMessages.filter((message) => message.id !== input.regenerateMessageId),
                chatMeta,
                await loadVideoRunInterval(agentsStore, chatMeta),
                true,
                input.regenerateMessageId,
              ) &&
              (chatMode !== "conversation" || (await hasChatVideoConnection(db, chatMeta))),
          });

          // Home Professor Mari: inject assistant knowledge & commands
          // The instruction half (stablePrompt) rides the system message so it stays a static,
          // cacheable prefix; the volatile half (name lists + fetched data) is injected as a tail
          // user message below so a library change or a [fetch:] doesn't invalidate that prefix
          // (#4768).
          let professorMariVolatileContext = "";
          if (isHomeProfessorMariAssistantChat) {
            const { stablePrompt, volatileContext } = await resolveProfessorMariPromptContext({
              chatMeta,
              chars,
              lorebooksStore,
              chats,
              presets,
              // Rank the name lists by relevance to the current message (#4768);
              // degrades to the alphabetical list when the embedder is unavailable.
              // Use the effective current input so a regeneration (no input.userMessage)
              // still ranks against the preserved original text.
              db,
              queryText: currentUserInputContent() ?? "",
              embeddingSource: memoryRecallEmbeddingSource,
              vectorizerAvailable: memoryRecallVectorizerAvailable,
              queryEmbeddingCache: mariQueryEmbeddingCache,
            });
            conversationSystemPrompt += "\n\n" + stablePrompt;
            professorMariVolatileContext = volatileContext;
          }

          // Build the context injection (last user-role message before generation)
          // "Time together" (#10811), only while the link still resolves; a multiplayer room has none.
          const followsStoryTime = !roomPolicy && (await resolveStoryClockSource(chat, chatMeta, chats)) !== null;
          const contextBlock = buildConversationCurrentContextBlock({
            nowInstant,
            promptTimeZone,
            convoCharInfo,
            finalMessages,
            personaName,
            userMessage: input.userMessage,
            userStatus: input.userStatus,
            userActivity: input.userActivity,
            mentionedCharacterNames: input.mentionedCharacterNames,
            autonomousIntentKey: input.autonomousIntentKey,
            followsStoryTime,
            presenceBypass: input.presenceBypass,
            storyTime,
            respondingCharacterIds: presenceRuntime.respondingCharacterIds,
            wrapFormat,
          });
          conversationContextBlockValue = contextBlock ?? "";
          conversationStoryBlockValue = connectedChatBlock ?? "";
          conversationStoryBlocksByCharacterId = connectedChatBlocksByCharacterId;
          if (individualConversationGroup) {
            conversationContextBlocksByCharacterId = new Map(
              convoCharInfo.map((character) => [
                character.charId,
                buildConversationCurrentContextBlock({
                  nowInstant,
                  promptTimeZone,
                  convoCharInfo,
                  finalMessages,
                  personaName,
                  userMessage: input.userMessage,
                  userStatus: input.userStatus,
                  userActivity: input.userActivity,
                  mentionedCharacterNames: input.mentionedCharacterNames,
                  autonomousIntentKey: input.autonomousIntentKey,
                  followsStoryTime,
                  presenceBypass: input.presenceBypass,
                  storyTime,
                  respondingCharacterIds: presenceRuntime.respondingCharacterIds,
                  primaryCharacterId: character.charId,
                  wrapFormat,
                }),
              ]),
            );
          }

          // Cross-chat awareness: show messages from other chats this character is in
          // (awarenessBlock is injected later, after persona info)
          const crossChatEnabled = chatMeta.crossChatAwareness !== false; // on by default
          conversationCrossChatAwarenessEnabled = crossChatEnabled;
          if (crossChatEnabled && !input.regenerateMessageId && !conversationScopesAwarenessToResponder) {
            const { buildAwarenessBlock } = await import("../conversation/awareness.service.js");
            const charNameMap = new Map<string, string>();
            for (let ci = 0; ci < characterIds.length; ci++) {
              if (convoCharInfo[ci]) charNameMap.set(characterIds[ci]!, convoCharInfo[ci]!.name);
            }
            convoAwarenessBlock = await buildAwarenessBlock(
              db,
              input.chatId,
              characterIds,
              charNameMap,
              personaName,
              input.userMessage ?? "",
              linkedTextBudget(
                [
                  { role: "system", content: `${conversationSystemPrompt}${connectedChatBlock ?? ""}` },
                  ...finalMessages,
                ],
                promptWindow,
              ),
              promptTimeZone,
              wrapFormat,
            );
          }

          conversationImportantMemoryBlock = preparedHistory.importantMemoryBlock;
          if (conversationImportantMemoryBlock && !conversationContextMacroSlots.memories) {
            conversationSystemPrompt += "\n\n" + preparedHistory.importantMemoryBlock;
          }

          conversationSystemPrompt = resolvePromptMacros(conversationSystemPrompt);

          // Convo behavior + about-me are already macro-resolved in the helper, so
          // append them after the system prompt's own macro pass to avoid double resolution.
          if (convoProfileBlocks.behaviorConstantBefore) {
            conversationSystemPrompt = convoProfileBlocks.behaviorConstantBefore + "\n\n" + conversationSystemPrompt;
          }
          if (convoProfileBlocks.behaviorConstantAfter) {
            conversationSystemPrompt += "\n\n" + convoProfileBlocks.behaviorConstantAfter;
          }
          // Skip the automatic about-me block when the preset already places the
          // bios itself via {{char_about}}/{{persona_about}}, mirroring how the
          // other relocation macros suppress their auto insertion (#3436).
          if (convoProfileBlocks.aboutMeBlock && (!conversationContextMacroSlots.aboutMe || isGroup)) {
            conversationSystemPrompt += "\n\n" + convoProfileBlocks.aboutMeBlock;
          }

          finalMessages = [
            { role: "system" as const, content: conversationSystemPrompt },
            ...finalMessages,
            ...(connectedChatBlock ? [{ role: "user" as const, content: connectedChatBlock }] : []),
            // Post-history-strategy behavior stays near the generation tail; context remains last unless relocated.
            ...(convoProfileBlocks.behaviorPostHistoryBlock
              ? [{ role: "user" as const, content: convoProfileBlocks.behaviorPostHistoryBlock }]
              : []),
            // Home Professor Mari's name lists + fetched data, injected at the
            // tail rather than the system prefix (#4768). contextKind "injection"
            // means the normal history-trim pass leaves it alone (that pass only
            // targets contextKind "history"); it is preferentially retained and
            // only yields in the last-resort fitMessagesToContext passes once all
            // history is gone — matching the recentSocialMediaActivityBlock pattern.
            ...(professorMariVolatileContext.trim().length > 0
              ? [
                  {
                    role: "user" as const,
                    content: professorMariVolatileContext,
                    contextKind: "injection" as const,
                  },
                ]
              : []),
          ];
          if (conversationContextMacroSlots.context) {
            // The preset references {{context}} — as a literal placeholder or a
            // deferred {{#if context}} conditional. Rendering is owned by the
            // in-place replace or the later decode pass; don't ALSO push the tail
            // fallback, which would double-inject the context block (#3449). (A
            // deferred token has no literal to replace, so the replace() return
            // is not a reliable "inserted" signal — key on the slot instead.)
            replaceConversationContextMacro(finalMessages, "context", contextBlock);
          } else {
            finalMessages.push({ role: "user" as const, content: contextBlock });
          }
          if (conversationContextMacroSlots.reactRules) {
            replaceConversationContextMacro(finalMessages, "reactRules", null);
          }
          if (conversationContextMacroSlots.commands) {
            replaceConversationContextMacro(
              finalMessages,
              "commands",
              !input.impersonate ? conversationCommandsReminder : null,
            );
          }

          // Lorebook injection for conversation mode
          {
            if (deferConversationLorebookScanToResponder) {
              // No single responder's Outlets apply to the shared variables, so a {{setvar}} of one stays empty, as
              // before Outlets were filled here. Settled now, so no placeholder can be saved with the chat (#10934).
              conversationOutlets?.settleVariables(promptMacroContext, undefined);
              // Smart and Sequential Individual generations do not know the responder yet.
              // Preserve the requested prompt location and scan with only the target
              // character once each separate provider generation begins.
              if (conversationContextMacroSlots.lorebook) {
                replaceConversationContextMacro(finalMessages, "lorebook", INDIVIDUAL_CONVERSATION_LOREBOOK_TOKEN);
              }
            } else {
              const lorebookResult = await scanConversationLorebooks(promptCharacterIds);
              lorebookResult.imageEntries = markConversationOutletImagesUsed(lorebookResult.imageEntries);
              lorebookPromptScanResult = lorebookResult;
              conversationOutletValues = lorebookResult.outlets;
              conversationOutlets?.settleVariables(promptMacroContext, lorebookResult.outlets);
              finalMessages = fillConversationOutletMessages(
                finalMessages,
                conversationOutlets,
                lorebookResult.outlets,
              );
              // Outlet entries the prompt doesn't place join the Lore block instead of being lost.
              // ponytail: an Outlet that only a deferred {{#if lorebook}} block reaches through a macro (such as
              // {{personaDescription}}) is learnt after this, so it lands here and in that block; a dry render of the
              // deferred branches first would fix it if anyone hits it.
              const loreContent = [
                lorebookResult.worldInfoBefore,
                lorebookResult.worldInfoAfter,
                conversationOutlets?.unplaced(lorebookResult.outlets),
              ]
                .filter(Boolean)
                .join("\n");
              if (loreContent) {
                const loreBlock = wrapContent(loreContent, "Lore", wrapFormat);
                conversationLorebookBlockValue = loreBlock;
                if (conversationContextMacroSlots.lorebook) {
                  replaceConversationContextMacro(finalMessages, "lorebook", loreBlock);
                } else {
                  // Inject before the awareness block (or before first user/assistant message)
                  insertBeforeFirstTurn(finalMessages, { role: "system" as const, content: loreBlock });
                }
              } else if (conversationContextMacroSlots.lorebook) {
                replaceConversationContextMacro(finalMessages, "lorebook", "");
              }
              // Inject depth-based lorebook entries into the message array
              if (lorebookResult.depthEntries.length > 0) {
                finalMessages = injectAtDepth(finalMessages, lorebookResult.depthEntries);
                peekInjectedBlocks.push(...worldInfoPeekBlocks(lorebookResult.depthEntries));
              }
            }
          }
        }

        // Lorebook injection for preset-less Roleplay
        // Conversation mode handles this above; game mode handles it below;
        // preset-driven chats get lorebook content via the preset assembler.
        if (!presetId && chatMode === "roleplay") {
          sendProgress("lorebooks");
          const lorebookResult = await processLorebooks(db, toLorebookScanMessages(), null, {
            chatId: input.chatId,
            characterIds: withIdentityLorebookScope(promptCharacterIds),
            personaId,
            activeLorebookIds: chatActiveLorebookIds,
            forcedEntryIds:
              ownerSpatialProjection?.ownerMode === "roleplay" ? ownerSpatialProjection.lorebookEntryIds : [],
            excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
            excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
            capabilityProvider: lorebookScopeExclusions.capabilityProvider,
            wrapFormat,
            swipeOverride: loreSwipeOverride,
            activeEntriesRead,
            tokenBudget: resolveLorebookTokenBudget(chatMeta),
            chatEmbedding: chatContextEmbedding,
            semanticEmbeddingsByLorebookId: lorebookSemanticEmbeddingsById,
            semanticEmbeddingSpaceId: lorebookSemanticEmbeddingSpaceId,
            semanticSimilarityBaseline: lorebookSemanticSimilarityBaseline,
            ...(await lorebookTurn.read(chatMeta)),
            generationTriggers: lorebookGenerationTriggers,
            resolveContent: resolvePromptMacrosForLorebook,
            resolveDecisions: lorebookDecisions,
          });
          lorebookPromptScanResult = lorebookResult;
          lorebookScanSnapshot = toLorebookScanSnapshot(lorebookResult);
          peekInjectedBlocks.push(...worldInfoPeekBlocks(lorebookResult.depthEntries));
          rememberKnowledgeRouterActivatedLorebookIds(
            knowledgeRouterActivatedLorebookEntryIds,
            knowledgeRouterExcludedLorebookEntryIds,
            lorebookResult,
          );
          knowledgeRouterActivationPassCompleted = true;

          Object.assign(
            chatMeta,
            await persistLorebookState({
              db,
              chats,
              chatId: input.chatId,
              fallbackMeta: chatMeta,
              entryStateOverrides: lorebookResult.updatedEntryStateOverrides,
              entryTimingStates: lorebookResult.updatedEntryTimingStates,
            }),
          );
          const loreContent = [lorebookResult.worldInfoBefore, lorebookResult.worldInfoAfter]
            .filter(Boolean)
            .join("\n");
          if (loreContent) {
            const loreBlock = `<lore>\n${loreContent}\n</lore>`;
            insertBeforeFirstTurn(finalMessages, { role: "system" as const, content: loreBlock });
          }
          if (lorebookResult.depthEntries.length > 0) {
            finalMessages = injectAtDepth(finalMessages, lorebookResult.depthEntries);
          }
        }

        if (chatMode !== "game") {
          await injectCharacterAdvancedPrompts();
        }

        // ── Author's Notes injection ──
        // Sent every N of the person's messages (SillyTavern's frequency), merged into a message of its role.
        const authorsNoteSettings = readAuthorsNoteSettings(chatMeta);
        const authorNotes =
          authorsNoteSettings &&
          isAuthorsNoteDue(
            authorsNoteSettings.interval,
            allChatMessages.filter((message) => message.role === "user").length,
          )
            ? resolveMacros(
                authorsNoteSettings.text,
                promptMacroContext,
                deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined,
              ).trim()
            : "";
        if (authorsNoteSettings && authorNotes) {
          const placed = injectAuthorsNote(finalMessages, { ...authorsNoteSettings, content: authorNotes });
          finalMessages = placed.messages;
          peekInjectedBlocks.push({ label: "authorsNote", depth: placed.depth, content: authorNotes });
        }

        // Skip OOC injection entirely for scene chats — scenes are self-contained
        const isSceneChat = chatMeta.sceneStatus === "active";
        // The influences a Roleplay reply uses are saved on it and marked used once it is saved (#10825).
        connectedInfluenceUse = await injectConnectedConversationPromptBlocks({
          chatMode,
          connectedChatId: roomPolicy ? null : chat.connectedChatId,
          isSceneChat,
          chatId: input.chatId,
          chats,
          finalMessages,
          influenceMode:
            input.impersonate || input.continueMessageId ? "none" : input.regenerateMessageId ? "replay" : "queue",
          replayExtra: regenMsg ? historyExtra(regenMsg) : null,
          personaName,
          characterName: characterNameLookup(chars),
          inRoom: !!roomPolicy,
          regenerateMessageId: input.regenerateMessageId ?? null,
          window: promptWindow,
        });

        const noodlePromptContext = getCapabilityService<{
          build(input: {
            db: DB;
            chatMode: typeof chatMode;
            characterIds: string[];
            personaId: string | null;
            wrapFormat: typeof wrapFormat;
          }): Promise<string | null>;
        }>("noodle:prompt-context");
        let recentSocialMediaActivityBlock: string | null = null;
        if (noodlePromptContext) {
          try {
            recentSocialMediaActivityBlock = await noodlePromptContext.build({
              db,
              chatMode,
              characterIds: promptCharacterIds,
              personaId,
              wrapFormat,
            });
          } catch (err) {
            logger.warn(err, "Optional Noodle prompt context failed; continuing without social activity");
          }
        }
        if (recentSocialMediaActivityBlock) {
          insertBeforeFirstTurn(finalMessages, {
            role: "system" as const,
            content: recentSocialMediaActivityBlock,
            contextKind: "injection",
          });
        }

        let generationProviderOrigin: {
          model: string;
          provider: string;
          accountName?: string | null;
          fallback?: GenerationFallbackNotice;
        } = {
          model: conn.model,
          provider: conn.provider,
          accountName: mainAccountName,
        };
        // The reply keeps which connection failed before the fallback wrote it (#7697).
        let mainFallbackNotice: GenerationFallbackNotice | undefined;
        const lorebookReferenceImages = new Set<string>();
        // Emoji vision sheets: dropped (names stay as text) if the model refuses images, never captioned.
        const emojiVisionImages = new Set<string>();
        const emojiVisionPrefs = normalizeCustomEmojiSelection(chatMeta.customEmojiSelection);
        const emojiVisionEnabled =
          chatMode === "conversation" &&
          emojiVisionPrefs.visionMode !== "off" &&
          !imageCaptioningRuntime.enabled &&
          modelReadsImages({ id: connId, imageInput: (conn as { imageInput?: string | null }).imageInput }) !== false;
        const lorebookImageNotices = new Set<LorebookImageNotice>();
        const notifyLorebookImages = (code: LorebookImageNotice) => {
          if (lorebookImageNotices.has(code)) return;
          lorebookImageNotices.add(code);
          sendSseEvent(reply, { type: "lorebook_image_notice", data: { code } });
        };
        const providerRuntime = resolveGenerationProviderRuntime({
          wrapProvider: (provider) =>
            withImageCaptionFallback(
              withLorebookImageCompatibility(
                withLorebookImageCompatibility(
                  provider,
                  emojiVisionImages,
                  () => logger.info("[custom-emoji] The chat model refused images; sending emoji names only"),
                  new Set(finalMessages.flatMap((message) => message.images ?? [])),
                ),
                lorebookReferenceImages,
                () => notifyLorebookImages("unsupported"),
                new Set(finalMessages.flatMap((message) => message.images ?? [])),
              ),
              () => resolveVisionCaptioningRuntime(imageCaptioningArgs),
              requestDebug,
            ),
          connectionId: connId ?? "",
          connection: conn,
          baseUrl,
          fallbackConnection: mainFallbackConnection,
          fallbackBaseUrl: mainFallbackBaseUrl,
          onFallback: (notice) => {
            mainFallbackNotice = notice;
            return onFallback(notice);
          },
          onProviderUsed: (origin) => {
            generationProviderOrigin =
              origin.kind === "fallback"
                ? {
                    model: origin.model,
                    provider: origin.provider,
                    accountName: mainFallbackAccountName,
                    fallback: mainFallbackNotice,
                  }
                : { model: conn.model, provider: conn.provider, accountName: mainAccountName };
          },
          chatMode,
          chatParameters: chatMeta.chatParameters,
          managedParameterDefinitions,
          modelAccessPolicy,
          initial: {
            temperature,
            maxTokens,
            topP,
            topK,
            minP,
            frequencyPenalty,
            presencePenalty,
            showThoughts,
            reasoningEffort,
            verbosity,
            serviceTier,
            assistantPrefill,
            assistantReasoningPrefill,
            customThinkingTags,
            customParameters,
            enabledParameters,
            stopSequences,
            effectiveMaxContext,
          },
        });
        const {
          connectionParams,
          resolvedEffort,
          providerReasoningEffort,
          enableThinking,
          isClaudeNoSampling,
          providerTopK,
          supportsAssistantReasoningPrefill: providerSupportsAssistantReasoningPrefill,
          primaryProvider: agentChatProvider,
          provider: runtimeProvider,
        } = providerRuntime;
        // A Claude model that thinks natively is never asked to write its planning into a <think> block:
        // Claude can refuse that as an attempt to extract its reasoning (#9092).
        const claudeThinksNatively = isClaudeNoSampling || (enableThinking && /claude/i.test(conn?.model ?? ""));
        // A defined Game Master intro (1.339) is the game's first message exactly as set: streamed as written.
        const definedIntro = await gameIntroNow();
        const provider =
          definedIntro?.mode === "defined" ? fixedTextProvider(definedIntro.text, runtimeProvider) : runtimeProvider;
        ({
          temperature,
          maxTokens,
          topP,
          minP,
          frequencyPenalty,
          presencePenalty,
          showThoughts,
          reasoningEffort,
          verbosity,
          serviceTier,
          assistantPrefill,
          assistantReasoningPrefill,
          customThinkingTags,
          customParameters,
          enabledParameters,
          stopSequences,
          effectiveMaxContext,
        } = providerRuntime);
        // A defined intro is the whole reply as set: no prefill goes before it.
        if (definedIntro?.mode === "defined") assistantPrefill = "";

        const chatConnectionMaxParallelJobs = Number(conn.maxParallelJobs) || 1;
        const chatConnectionKnownModel = findKnownModel(conn.provider as APIProvider, conn.model.trim());
        const chatConnectionMaxOutputTokens =
          chatConnectionKnownModel?.maxOutput && chatConnectionKnownModel.maxOutput > 0
            ? Math.floor(chatConnectionKnownModel.maxOutput)
            : null;
        const { enabledConfigs, resolvedAgents, agentConnectionWarnings } = await resolveAgentPipelineAgents({
          connections,
          configuredAgents: chatEnableAgents
            ? pipelineConfiguredPromptAgents
            : pipelineConfiguredPromptAgents.filter((agent) => roleplayCommandAgentIds.has(agent.type)),
          chatId: input.chatId,
          chatEnableAgents: chatEnableAgents || roleplayCommandAgentIds.size > 0,
          hasPerChatAgentList: hasPerChatAgentList || roleplayCommandAgentIds.size > 0,
          perChatAgentSet: new Set([...(chatEnableAgents ? perChatAgentSet : []), ...roleplayCommandAgentIds]),
          agentPromptTemplateSelections,
          chatProvider: agentChatProvider,
          chatConnectionId: connId ?? "",
          chatModel: conn.model,
          chatConnectionProvider: conn.provider,
          chatDefaultParameters: conn.defaultParameters,
          managedParameterDefinitions,
          chatCustomParameters: connectionParams?.customParameters ?? {},
          chatTemperature: temperature,
          chatEnabledParameters: enabledParameters,
          chatSuppressModelParameters: suppressModelParameters,
          chatMaxOutputTokens: chatConnectionMaxOutputTokens,
          chatMaxParallelJobs: chatConnectionMaxParallelJobs,
          chatEnableCaching: conn.enableCaching === "true",
          chatAnthropicExtendedCacheTtl: conn.anthropicExtendedCacheTtl === "true",
          chatCachingAtDepth: conn.cachingAtDepth ?? 5,
          activeMusicPlayerSource,
          chatMetadata: chatMeta,
          chatCharacterIds: allCharacterIds,
          chatConnectionName: conn.name,
          onFallback,
          resolveBaseUrl,
        });

        const builtInAgentTypes = new Set(BUILT_IN_AGENTS.map((agent) => agent.id));
        const createsAssistantMessage = !input.impersonate && !input.regenerateMessageId && !input.continueMessageId;
        // Whether the automatic summary runs after this reply; agents set to "Run with summaries" run with it. A
        // regenerated or continued reply is already counted, and impersonation writes no reply for a summary to follow.
        const summaryAgentsRunThisTurn =
          !input.impersonate &&
          summariesPaceAgents(chatMeta, chatMode) &&
          automaticSummaryDueAfterReply(chatMeta, allChatMessages, createsAssistantMessage);
        const trackerAgentTypes = getTrackerAgentTypes();
        const manualTrackers = chatMeta.manualTrackers === true;
        const manualTrackerAgentTypes = normalizeManualTrackerAgentTypes(chatMeta.manualTrackerAgentTypes);

        for (let index = resolvedAgents.length - 1; index >= 0; index--) {
          const agent = resolvedAgents[index]!;
          // Illustrator gates automatic runs below; keep it available for extra command requests.
          if (!agentSupportsActivationGate(agent.type)) continue;

          if (agent.phase !== "post_processing") {
            const activation = matchCustomAgentActivation(agent.settings, chatMessages);
            if (activation.configured && !activation.matched) {
              logger.debug(
                "[agents] Skipping agent %s because no activation keywords matched in the last %d messages",
                agent.type,
                activation.scanDepth,
              );
              resolvedAgents.splice(index, 1);
              continue;
            }
          }

          // Built-ins keep their own cadence handling; only the activation gate applies to them.
          if (builtInAgentTypes.has(agent.type)) continue;

          const runInterval = Number(agent.settings.runInterval ?? 0);
          if (!Number.isFinite(runInterval) || runInterval <= 1) continue;

          if (
            await shouldSkipAgentByMessageInterval({
              agentsStore,
              chatId: input.chatId,
              agentType: agent.type,
              settings: agent.settings,
              fallbackInterval: runInterval,
              messages: allChatMessages,
              countUpcomingAssistantMessage: agent.phase === "post_processing" && createsAssistantMessage,
            })
          ) {
            logger.debug("[agents] Skipping custom agent %s until its message cadence threshold", agent.type);
            resolvedAgents.splice(index, 1);
          }
        }

        const charInfo = await loadCharacterPromptInfo({ chars, characterIds, chatMode, chatId: input.chatId });
        // Who Illustrator can show: the chat's characters (and a character used as the user's identity)
        // and the user's persona, with their appearance and avatars. Pictures and clips match names against it.
        const illustratorCast = () => ({
          chatCharacters: [
            ...charInfo.map((character) => ({
              id: character.id,
              name: character.name,
              avatarPath: character.avatarPath,
              appearance: character.appearance,
              appearanceOverride: character.imageAppearanceOverride ?? null,
            })),
            ...(identity?.source === "character" && !charInfo.some((character) => character.id === identity.id)
              ? [
                  {
                    id: identity.id,
                    name: identity.name,
                    avatarPath: identity.avatarPath,
                    appearance: identity.appearance,
                    // #7053: mirror the charInfo entries above so a
                    // character used as the user identity keeps its
                    // image-prompt override.
                    appearanceOverride: identity.imageAppearanceOverride || null,
                  },
                ]
              : []),
          ],
          persona:
            identity?.source === "persona" && persona
              ? {
                  id: personaId,
                  name: personaName,
                  avatarPath: persona.avatarPath as string | null,
                  appearance: personaFields.appearance,
                  // #7053: identity-source persona, so the override
                  // is already resolved as a string.
                  appearanceOverride: persona.imageAppearanceOverride || null,
                  characterSheetImageId:
                    typeof persona.characterSheetImageId === "string" ? persona.characterSheetImageId : null,
                  useCharacterSheetAsReference: persona.useCharacterSheetAsReference,
                  nameAliases: persona.nameAliases ?? [],
                  wardrobeImages: persona.wardrobeReferenceImages,
                }
              : null,
        });
        // Who a clip shows and its video prompt, shared with re-running Illustrator from a message.
        const { resolveClipCast, writeClipPrompt } = createRoleplayClipTools({
          db,
          chat,
          chatMeta,
          chatId: input.chatId,
          characterNames: charInfo.map((character) => character.name),
          cast: illustratorCast,
          charactersStore: chars,
          characterGallery,
          personaGallery,
          debugMode: input.debugMode,
          signal: agentSignal,
        });
        // A Roleplay clip, automatic or asked for with [illustrate], starts only once the Video run interval has passed
        // (checked and recorded in one step, given back if the clip fails), and at most Videos per reply of them join
        // one reply. Null when it may not start.
        let roleplayClipLimit: Promise<number> | undefined;
        let roleplayClipsStarted = 0;
        const claimRoleplayClip = async (messageId: string) => {
          roleplayClipLimit ??= appSettings
            .get(VIDEO_GENERATION_SETTINGS_KEY)
            .then((raw) => normalizeVideoGenerationUserSettings(raw).maxCharacterVideosPerReply);
          if (roleplayClipsStarted >= (await roleplayClipLimit)) return null;
          roleplayClipsStarted += 1;
          const claim = await claimAutomaticVideoRun(chats, input.chatId, messageId, async (current) =>
            automaticVideoAllowed(
              await chats.listMessages(input.chatId),
              current,
              await loadVideoRunInterval(agentsStore, current),
              false,
              messageId,
            ),
          );
          if (!claim) {
            roleplayClipsStarted -= 1;
            return null;
          }
          // A clip that fails gives its place in the reply back, as it gives back the interval.
          let settled = false;
          return {
            settle: async (made: boolean) => {
              if (settled) return;
              settled = true;
              if (!made) roleplayClipsStarted -= 1;
              await claim.settle(made);
            },
          };
        };
        const roleplayRollParticipants = identity
          ? [
              ...charInfo.filter((character) => character.id !== identity.id),
              {
                id: identity.id,
                name: identity.name,
                rpgStats: normalizeCharacterRpgStats(parseExtra(identity.personaStats).rpgStats),
              },
            ]
          : charInfo;
        for (const character of charInfo) {
          const resolveCharacterPromptText = (value: string): string =>
            resolveHistoryMessageMacros([{ content: value, characterId: character.id }])[0]?.content ?? value;
          character.description = resolveCharacterPromptText(character.description);
          character.personality = resolveCharacterPromptText(character.personality);
          character.scenario = resolveCharacterPromptText(character.scenario);
          character.systemPrompt = resolveCharacterPromptText(character.systemPrompt);
          character.backstory = resolveCharacterPromptText(character.backstory);
          character.appearance = resolveCharacterPromptText(character.appearance);
          // Resolved like Appearance, which ends with it, so the writer can still split the outfit off.
          if (character.outfit) character.outfit = resolveCharacterPromptText(character.outfit);
          character.mesExample = resolveCharacterPromptText(character.mesExample);
          character.firstMes = resolveCharacterPromptText(character.firstMes);
        }
        const isAvailableGroupResponder = (characterId: string): boolean =>
          chatMode !== "conversation" || conversationRespondingCharacterIds?.has(characterId) === true;
        const availableGroupCharacters = charInfo.filter((character) => isAvailableGroupResponder(character.id));
        const groupResponderName = (characterId: string): string =>
          conversationCharacterPresenceById.get(characterId)?.displayName ??
          charInfo.find((character) => character.id === characterId)?.name ??
          "Character";

        await appendConversationCustomAssetAdvertisements({
          chatMode,
          mentionedCharacterNames: input.mentionedCharacterNames,
          promptTargetCharacterId,
          charInfo,
          personaId,
          chatMeta,
          finalMessages,
          currentUserInputContent,
          customEmojisStore,
          customStickersStore,
          personaGallery,
          characterGallery,
          connections,
          conversationCustomEmojiUrlByName,
          visionCatalog: conversationAssetVision,
          embeddingSource: memoryRecallEmbeddingSource,
          replyRulesMacroPlacement: conversationContextMacroSlots.replyRules
            ? (content) => {
                conversationReplyRulesBlockValue = content;
                replaceConversationContextMacro(finalMessages, "replyRules", content);
              }
            : undefined,
        });

        let resolvedGameDiscordSpeakerName: string | null = null;
        let gameDiscordSpeakerResolved = false;

        const resolveGameDiscordSpeakerName = async (): Promise<string> => {
          if (gameDiscordSpeakerResolved) {
            return resolvedGameDiscordSpeakerName ?? "Narrator";
          }

          gameDiscordSpeakerResolved = true;
          const gmMode = typeof earlyMeta.gameGmMode === "string" ? earlyMeta.gameGmMode : "";
          const gmCharacterId =
            typeof earlyMeta.gameGmCharacterId === "string" && earlyMeta.gameGmCharacterId.trim()
              ? earlyMeta.gameGmCharacterId.trim()
              : null;

          if (chatMode === "game" && gmMode === "character" && gmCharacterId) {
            const knownCharacter = charInfo.find((character) => character.id === gmCharacterId);
            if (knownCharacter?.name) {
              resolvedGameDiscordSpeakerName = knownCharacter.name;
              return knownCharacter.name;
            }

            const gmRow = await chars.getById(gmCharacterId, input.chatId);
            if (gmRow) {
              try {
                const gmData = JSON.parse(gmRow.data as string);
                if (typeof gmData.name === "string" && gmData.name.trim()) {
                  const gmName = gmData.name.trim();
                  resolvedGameDiscordSpeakerName = gmName;
                  return gmName;
                }
              } catch {
                /* ignore malformed GM card data */
              }
            }
          }

          resolvedGameDiscordSpeakerName = "Narrator";
          return "Narrator";
        };

        if (shouldInjectIdentityFallback({ chatMode, presetId })) {
          injectIdentityFallbackMessages({
            messages: finalMessages,
            charInfo,
            promptTargetCharacterId,
            promptMacroContext,
            wrapFormat,
            personaName,
            personaDescription,
            personaFields,
            sendPersonaPublicFace,
            persona,
            personaPoolsLive,
            promptTemplateSources: identityFallbackPromptTemplateSources,
            resolvePromptMacros,
            isConversation: chatMode === "conversation",
            impersonatePublicFaces,
            cardTexts: promptCardTexts,
          });
        }

        const presetPlacedAdvancedMemory = advancedMemoryPlacements.length > 0;
        if (advancedMemoryEnabled && !presetPlacedAdvancedMemory) {
          advancedMemoryPlacements = ADVANCED_MEMORY_MARKER_TYPES.map((type) =>
            createAdvancedMemoryPlacement(type, wrapFormat),
          );
        }
        // Game places its memory after the history, just before the turn reminder (below), so the
        // summary and recalled scenes that change each turn never sit in front of the cached history.
        if (advancedMemoryEnabled && !presetPlacedAdvancedMemory && chatMode !== "game") {
          const historyIndex = finalMessages.findIndex((message) => message.contextKind === "history");
          finalMessages.splice(
            historyIndex < 0 ? finalMessages.length : historyIndex,
            0,
            ...advancedMemoryPlacements.map((placement) => ({
              role: placement.role,
              content: placement.token,
              contextKind: "prompt" as const,
            })),
          );
        }
        if (chatMode === "roleplay" && !resolvedPreset && !advancedMemoryEnabled) {
          finalMessages = appendFallbackChatSummaryToSystemPrompt(
            finalMessages,
            activeChatSummary,
            wrapFormat,
            promptMacroContext,
            deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined,
            chatSummaryReaders,
            activeChatSummarySource.layout,
            conn.enableCaching === "true",
          );
        }

        if (isSceneChat) {
          const before = typeof chatMeta.sceneConversationContext === "string" ? chatMeta.sceneConversationContext : "";
          injectSceneContextMessages({
            messages: finalMessages,
            chatMetadata: {
              ...chatMeta,
              sceneConversationContext: newestLinesWithin(
                before.split("\n\n"),
                linkedTextBudget(finalMessages, promptWindow),
              ).join("\n\n"),
            },
            charInfo,
            personaName,
          });
        }

        let canonicalGamePartyNames: string[] = [];

        // Roleplay played by a ruleset
        // A Roleplay chat pinned to a ruleset from its Chat settings runs the sheet, check and clock
        // passes a game runs (they key off the pin and the cards, not the mode), and its narrator is
        // taught them in the prompt tail. Rooms keep their own command allowlist, so they are left out.
        const roleplayRulesetTurn =
          chatMode === "roleplay" && chatMeta.gameRuleset != null && !chatMeta.multiplayer && !input.impersonate;
        let roleplayRulesetReminder = "";
        if (roleplayRulesetTurn) {
          const pinned = resolveGameRuleset(chatMeta, await loadRulesetRegistry());
          turnGameRuleset = pinned;
          if (pinned.status === "ok") {
            try {
              const definition = pinned.definition;
              const sheetMeta = await rulesetAdvancementTurnStart(
                db,
                input.chatId,
                chatMeta,
                input.regenerateMessageId,
              );
              const sheetCards = Array.isArray(sheetMeta.gameCharacterCards) ? sheetMeta.gameCharacterCards : [];
              const startSnapshot = await turnStartRulesetSnapshot();
              const catalogs =
                definition.resolution.kind === "dice-pool"
                  ? (turnRulesetCatalogs ??= await loadTurnRulesetCatalogs(
                      {
                        definition,
                        packageId: pinned.packageId,
                        cards: sheetCommandCards(definition, sheetCards),
                        playerName: personaName || null,
                      },
                      "",
                      { force: true },
                    ))
                  : {};
              const latestUserText =
                input.userMessage ??
                [...chatMessages].reverse().find((message: any) => message.role === "user")?.content ??
                "";
              const sheetBlocks = renderGameRulesetSheetBlocks(
                definition,
                sheetCards,
                parseStoredRulesetLive(startSnapshot?.rulesetLive),
                catalogs,
                undefined,
                sheetMeta.gamePartySheet,
                personaName || null,
              );
              const clocks = definition.clocks ? parseStoredRulesetClocks(startSnapshot?.rulesetClocks) : undefined;
              roleplayRulesetReminder = buildRulesetRoleplayReminder({
                ruleset: definition,
                sheetBlocks,
                clocks,
                playerAsksRest: rulesetRestAskedFor(definition, String(latestUserText).trimStart()),
              });
            } catch (err) {
              logger.warn(err, "[generate/roleplay] Could not build the ruleset reminder for chat %s", input.chatId);
            }
          } else {
            logger.warn("[generate/roleplay] Chat %s is pinned to a ruleset that is not available", input.chatId);
          }
        }

        // One-request dice: the roll_dice split (#6215)
        // Resolved here, above the GM format reminder, because the reminder has to describe the
        // tool exactly when the turn offers it. Both facts below are read twice: once by the
        // reminder, once by the tool resolution far below, and they must be the same answer.
        const oneRequestDiceTurn = chatMode === "game" && !input.impersonate && isOneRequestDiceEnabled(chatMeta);
        // One-request dice: the sighted pool sub-option (#6215)
        // Off by default, and only ever read while the switch above is on. The session is
        // loaded once for the whole turn and shared by the prompt block and both readers,
        // because the queue the model was SHOWN and the queue the engine spends from have to
        // be the same object or the slot names stop meaning anything.
        const gameDicePoolTurn = oneRequestDiceTurn && isGameDicePoolEnabled(chatMeta);
        const gameDicePoolTarget: GameDicePoolTarget = input.continueMessageId
          ? {
              kind: "continue",
              messageId: input.continueMessageId,
              swipeIndex:
                typeof continueTargetMessage?.activeSwipeIndex === "number"
                  ? continueTargetMessage.activeSwipeIndex
                  : 0,
            }
          : input.regenerateMessageId
            ? { kind: "regenerate", messageId: input.regenerateMessageId }
            : { kind: "fresh" };
        let gameDicePoolSession: GameDicePoolSession | null = null;
        const ensureGameDicePoolSession = async (): Promise<GameDicePoolSession | null> => {
          if (!gameDicePoolTurn) return null;
          gameDicePoolSession ??= await loadGameDicePoolSession(
            db,
            input.chatId,
            gameDicePoolTarget,
            readGameDicePoolSettings(chatMeta),
          );
          return gameDicePoolSession;
        };
        // Auto-attach is the mode default, and a tool call costs a whole extra provider round,
        // which is the same cost the switch exists to remove, so the switch withdraws the default.
        // What "Enable tool use" then does is honored as-is: an explicit user toggle outranks a
        // mode default, and this deliberately does not subtract a tool the user turned on.
        const gameDiceToolAutoAttached =
          !input.impersonate &&
          !oneRequestDiceTurn &&
          (chatMode === "game" || (chatMode === "roleplay" && isRoleplayCommandEnabled(chatMeta, "roll")));
        const gameToolConnectionId =
          chatMode === "game" && !input.impersonate && typeof chatMeta.gameGmToolConnectionId === "string"
            ? chatMeta.gameGmToolConnectionId.trim()
            : "";
        // A configured Game tool connection must support native tools: generation refuses the
        // turn below when it does not, so any turn that reaches the model has its answer. With
        // no such connection the narrator's own decides, exactly as the tool resolution reads it.
        const nativeToolsAvailableForTurn = gameToolConnectionId ? true : supportsNativeToolCalls(conn.provider);
        const rollDiceToolAttached = isChatToolResolved("roll_dice", {
          enableChatTools: resolveChatToolsEnabled({
            requestBody: input as Record<string, unknown>,
            chatMetadata: chatMeta,
            nativeToolsAvailable: nativeToolsAvailableForTurn,
          }),
          activeToolIds: readChatActiveToolIds(chatMeta),
          autoAttachToolNames:
            gameDiceToolAutoAttached && nativeToolsAvailableForTurn ? GAME_MODE_AUTO_ATTACH_TOOL_NAMES : [],
        });

        let addressMode: "party" | "gm" | undefined;
        // The d20 faces the player's own message threw for this turn: the only die the Game Master
        // may write into a check for them.
        let playerD20s: number[] = [];
        const roomTurn = roomPolicy && chatMode === "game" ? submittedRoomTurn(roomPolicy, chatMeta) : undefined;
        if (chatMode === "game") {
          // The lore written after the GM's prompt: the game's standing instructions go in front of
          // it, so lore that comes and goes leaves them in the cached part of the system prompt.
          let gameLoreAfterBlock = "";
          // Resolve once so the cached reference and per-turn guidance use the same ruleset.
          // `loadRulesetRegistry` never throws: a failed read returns an empty registry, and a
          // pin the install cannot honour keeps the built-in reminder and saves checks sparse.
          const pinnedGameRuleset =
            chatMeta.gameRuleset != null ? resolveGameRuleset(chatMeta, await loadRulesetRegistry()) : null;
          turnGameRuleset = pinnedGameRuleset;
          const firstGameCard = Array.isArray(chatMeta.gameCharacterCards)
            ? (chatMeta.gameCharacterCards as Array<{ name?: unknown }>)[0]?.name
            : undefined;
          gameStandIn =
            persona == null &&
            pinnedGameRuleset?.status === "ok" &&
            typeof firstGameCard === "string" &&
            firstGameCard.trim()
              ? firstGameCard.trim()
              : undefined;
          const selectedGamePrompt =
            resolvedPreset && presetId
              ? resolvePresetModePrompt(resolvedPreset as Record<string, unknown>, "game")
              : "";
          const gamePromptMetadata =
            selectedGamePrompt &&
            !(typeof chatMeta.gameSystemPrompt === "string" && chatMeta.gameSystemPrompt.trim().length > 0) &&
            !(typeof chatMeta.gameGmPromptTemplateId === "string" && chatMeta.gameGmPromptTemplateId.trim().length > 0)
              ? { ...chatMeta, gameSystemPrompt: selectedGamePrompt }
              : chatMeta;
          const { gmCtx, gameActiveState, sessionNumber, gameTurnNumber, gameTime, gameMap, hasSceneModel } =
            await injectGameGmPromptRuntime({
              messages: finalMessages,
              chatId: input.chatId,
              chat,
              chatMetadata: gamePromptMetadata,
              world: await loadGameWorld(db, input.chatId, gamePromptMetadata),
              ruleset: pinnedGameRuleset?.status === "ok" ? pinnedGameRuleset.definition : undefined,
              rulesetPackageId: pinnedGameRuleset?.status === "ok" ? pinnedGameRuleset.packageId : null,
              characterIds,
              chars,
              chats,
              selectedGameStateSnapshotPromise,
              mappedMessages,
              replacingMessageId: input.regenerateMessageId ?? null,
              continuingMessageId: input.continueMessageId ?? null,
              personaName,
              hasPlayerIdentity: persona != null,
              resolvePromptMacros,
            });
          canonicalGamePartyNames = gmCtx.partyNames;

          // Lorebook injection for game mode
          if (!presetHandledLorebooks) {
            sendProgress("lorebooks");
            const lorebookResult = await processLorebooks(
              db,
              toLorebookScanMessages(),
              await selectedGameStateForPrompt(),
              {
                chatId: input.chatId,
                characterIds: withIdentityLorebookScope(characterIds),
                personaId,
                activeLorebookIds: chatActiveLorebookIds,
                forcedEntryIds:
                  ownerSpatialProjection?.ownerMode === "game" ? ownerSpatialProjection.lorebookEntryIds : [],
                excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
                excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
                capabilityProvider: lorebookScopeExclusions.capabilityProvider,
                wrapFormat,
                swipeOverride: loreSwipeOverride,
                activeEntriesRead,
                tokenBudget: resolveLorebookTokenBudget(chatMeta),
                chatEmbedding: chatContextEmbedding,
                semanticEmbeddingsByLorebookId: lorebookSemanticEmbeddingsById,
                semanticEmbeddingSpaceId: lorebookSemanticEmbeddingSpaceId,
                semanticSimilarityBaseline: lorebookSemanticSimilarityBaseline,
                ...(await lorebookTurn.read(chatMeta)),
                generationTriggers: lorebookGenerationTriggers,
                resolveContent: resolvePromptMacrosForLorebook,
                resolveDecisions: lorebookDecisions,
              },
            );
            lorebookPromptScanResult = lorebookResult;
            lorebookScanSnapshot = toLorebookScanSnapshot(lorebookResult);
            peekInjectedBlocks.push(...worldInfoPeekBlocks(lorebookResult.depthEntries));
            rememberKnowledgeRouterActivatedLorebookIds(
              knowledgeRouterActivatedLorebookEntryIds,
              knowledgeRouterExcludedLorebookEntryIds,
              lorebookResult,
            );
            knowledgeRouterActivationPassCompleted = true;

            Object.assign(
              chatMeta,
              await persistLorebookState({
                db,
                chats,
                chatId: input.chatId,
                fallbackMeta: chatMeta,
                entryStateOverrides: lorebookResult.updatedEntryStateOverrides,
                entryTimingStates: lorebookResult.updatedEntryTimingStates,
              }),
            );
            const loreBefore = lorebookResult.worldInfoBefore
              ? `<lore>\n${lorebookResult.worldInfoBefore}\n</lore>`
              : "";
            const loreAfter = lorebookResult.worldInfoAfter ? `<lore>\n${lorebookResult.worldInfoAfter}\n</lore>` : "";
            gameLoreAfterBlock = loreAfter;
            if (loreBefore || loreAfter) {
              // Keep world-info positions on either side of the GM's character and game context.
              const sysMsg = finalMessages.find((m) => m.role === "system");
              if (sysMsg) {
                sysMsg.content = [loreBefore, sysMsg.content, loreAfter].filter(Boolean).join("\n\n");
              } else {
                finalMessages.unshift({
                  role: "system" as const,
                  content: [loreBefore, loreAfter].filter(Boolean).join("\n\n"),
                });
              }
            }
            if (lorebookResult.depthEntries.length > 0) {
              finalMessages = injectAtDepth(finalMessages, lorebookResult.depthEntries);
            }
          }

          // A package holding `prompt-context` appends its live state to the system message, the same way
          // the lorebook block above does. Nothing registered (the normal case) ⇒ no effect on the prompt.
          const capabilityPromptContext = await injectCapabilityContexts(
            finalMessages,
            {
              chatId: input.chatId,
              chatMeta,
              mode: "game",
              targetCharacterIds: promptTargetCharacterId ? [promptTargetCharacterId] : characterIds,
              personaId,
              placedAgentTypes: [...runtimeAgentSectionTypes],
              wrapFormat,
              regenerateMessageId: input.regenerateMessageId ?? null,
              currentLocation: capabilityPromptLocation(await ownerSpatialProjectionPromise, "game"),
            },
            db,
            runtimeAgentSectionTokens,
            {
              claimedLorebooks: claimedLorebookFallback(lorebookPromptScanResult, lorebookScopeExclusions),
              window: promptWindow,
            },
          );
          lorebookPromptScanResult = withRestoredLorebookEntries(
            lorebookPromptScanResult,
            capabilityPromptContext.restoredLorebookScans,
          );
          lorebookScanSnapshot = withRestoredLorebookSnapshot(
            lorebookScanSnapshot,
            capabilityPromptContext.restoredLorebookScans,
          );

          // Game bypasses the preset assembler, so card-authored depth and
          // post-history instructions must be injected explicitly before the
          // final GM format reminder claims the generation tail.
          await injectCharacterAdvancedPrompts();

          // LOG_LEVEL=debug or Settings -> Advanced -> Debug mode: log game-mode prompt details.
          if (isDebug || requestDebug) {
            const gameSystemChars = finalMessages
              .filter((message) => message.role === "system")
              .reduce((total, message) => total + message.content.length, 0);
            const gameHistoryMessages = finalMessages.filter(
              (message) => message.role === "user" || message.role === "assistant",
            ).length;
            debugLog(
              "[debug/game] GM prompt assembled before final format reminder: systemChars=%d, historyMessages=%d, messages=%d. Full provider prompt is logged once by [debug] Prompt sent to model.",
              gameSystemChars,
              gameHistoryMessages,
              finalMessages.length,
            );
            debugLog(
              "[debug/game] GM context: storyArc=%s, map=%s, npcs=%d, widgets=%s, hasSceneModel=%s, state=%s",
              !!gmCtx.storyArc,
              !!gmCtx.map,
              gmCtx.npcs.length,
              !!gmCtx.hudWidgets?.length,
              gmCtx.hasSceneModel,
              gmCtx.gameActiveState,
            );
          }

          // Inject the output format + commands as the last user message so they
          // sit closest to generation in the model's attention window.
          // Detect special address prefixes from the latest user message so the
          // prompt block is only sent when actually relevant.
          const latestUserMsg = [...finalMessages].reverse().find((m) => m.role === "user");
          const latestUserContent = (latestRoomGameAction ?? latestUserMsg?.content ?? "").trimStart();
          addressMode = roomTurn
            ? roomTurn.addressMode
            : latestUserContent.startsWith("[To the party]")
              ? "party"
              : latestUserContent.startsWith("[To the GM]")
                ? "gm"
                : undefined;
          const playerDiceRollSubmitted = roomTurn?.submitted ?? /\[dice\b/i.test(latestUserContent);
          if (!roomTurn) playerD20s = playerSubmittedD20Faces(latestUserContent);
          // The same table object the post-save parse will use — resolved here, cached for the turn.
          const gmVerbTableForPrompt = await getGmVerbTable();
          // One-request dice (#6215): the sheet names a `[[roll: 1d8+STR]]` placeholder
          // can actually resolve this turn. A name the chat cannot resolve is refused rather than
          // defaulted to zero, so the form is advertised only when there is something to resolve.
          // One read, on the switched-on path only, from the same loader the pass itself uses.
          // The loader refuses a ruleset pin the install cannot honour. That must cost this turn
          // only the advertised sheet names, never the turn itself.
          const turnSheetMetadata = await rulesetAdvancementTurnStart(
            db,
            input.chatId,
            chatMeta,
            input.regenerateMessageId,
          );
          const turnSheetCards = Array.isArray(turnSheetMetadata.gameCharacterCards)
            ? turnSheetMetadata.gameCharacterCards
            : [];
          const gameSkillModifierContext = oneRequestDiceTurn
            ? await loadSkillCheckModifierContext(db, input.chatId, undefined, input.regenerateMessageId).catch(
                (err: unknown) => {
                  logger.warn(err, "[game/one-request-dice] No sheet names to advertise for chat %s", input.chatId);
                  return null;
                },
              )
            : null;
          const gameSkillModifierView = gameSkillModifierContext
            ? buildGameSkillModifierView(gameSkillModifierContext)
            : undefined;
          const promptRulesetCatalogs =
            pinnedGameRuleset?.status === "ok" &&
            pinnedGameRuleset.definition.resolution.kind === "dice-pool" &&
            !input.impersonate
              ? (turnRulesetCatalogs ??= await loadTurnRulesetCatalogs(
                  {
                    definition: pinnedGameRuleset.definition,
                    packageId: pinnedGameRuleset.packageId,
                    cards: sheetCommandCards(pinnedGameRuleset.definition, turnSheetCards),
                    playerName: gmCtx.playerName ?? null,
                  },
                  "",
                  { force: true },
                ))
              : {};
          // The pool block is rendered from the same session the readers spend out of, and
          // from the same modifier context the resolver uses, so the block and the engine
          // cannot disagree about a value or about a total.
          const dicePoolSessionForPrompt = await ensureGameDicePoolSession();
          const dicePoolBlock = dicePoolSessionForPrompt
            ? renderGameDicePoolPromptBlock(dicePoolSessionForPrompt, gameSkillModifierContext)
            : undefined;
          // The inventory this telling starts from: for a regenerated reply whose turn the stacks still
          // remember, where the turn began, since that is what its tags are carried out on.
          const promptInventoryStacks =
            input.regenerateMessageId && regenMsg
              ? gameInventoryTellingStart(
                  readGameInventoryTurn(chatMeta.gameInventoryTurn),
                  normalizeGameInventoryStacks(chatMeta.gameInventory),
                  {
                    kind: "regenerate",
                    messageId: input.regenerateMessageId,
                    replaced: typeof regenMsg.activeSwipeIndex === "number" ? regenMsg.activeSwipeIndex : 0,
                    replacedContent: typeof regenMsg.content === "string" ? regenMsg.content : "",
                  },
                ).start
              : normalizeGameInventoryStacks(chatMeta.gameInventory);
          // A game with no ruleset buys, pays and earns in its setting kit's money.
          const promptKitItems =
            chatMeta.gameRuleset == null ? worldKitItems(marinaraGameWorldKit(chatMeta)) : undefined;
          // What each ruleset item the party holds is, for the Game Master: read when one is held, or
          // when the game has coins in use (its layers may hide them all), so an empty purse is said
          // too (never told one is empty, the Game Master narrates a buy the Engine then refuses).
          const promptHeldItem = promptInventoryStacks.some((stack) => stack.item);
          const promptItemBook =
            (pinnedGameRuleset?.status === "ok" &&
              (promptHeldItem ||
                rulesetLayeredCurrencies(pinnedGameRuleset.definition, gameRulesetLayerOptions(pinnedGameRuleset))
                  .length > 0)) ||
            (promptKitItems && promptHeldItem)
              ? await loadGameInventoryItemBook(
                  db,
                  { metadata: chatMeta, resolved: pinnedGameRuleset, playerName: personaName || null },
                  "game-master",
                )
              : undefined;
          // Where the scene is: the place the visible messages last said (not the telling a
          // regeneration replaces), read once for the market and the world.
          let promptRepliesRead: ReturnType<typeof gameRepliesBefore> | undefined;
          const promptRepliesAll = () =>
            (promptRepliesRead ??= gameRepliesBefore(db, input.chatId, input.regenerateMessageId ?? null));
          const promptReplies = async () => (await promptRepliesAll()).scoped;
          // The place in force: the map's location when the game's atlas puts the party at a world place, else the place the replies last named.
          const promptPlace = async () => {
            const ladder = (
              pinnedGameRuleset?.status === "ok"
                ? pinnedGameRuleset.definition.items?.market
                : promptKitItems?.definition.items?.market
            )?.places;
            // A walk this turn tells has taken the party where it walked.
            const walk = promptWorld ? await turnWalkPromise : null;
            // A visit in town to a named place there, or else a walk, has taken the party where it went; a
            // visit in a town the party has since walked away from does not.
            const visit = promptWorld ? await turnVisitPromise : null;
            const visited =
              visit && (!walk || visit.settlementId === walk.to)
                ? worldTown(
                    promptWorld!,
                    visit.settlementId,
                    worldPresent(promptWorld!, (await promptRepliesAll()).ledger),
                  )?.buildings.find((building) => building.id === visit.to)
                : undefined;
            if (visited?.placeId && visited.name) {
              return worldPlaceForTag(promptWorld!, visited.name, ladder) ?? { name: visited.name };
            }
            const walkedTo = walk ? promptWorld!.world.places.find((place) => place.id === walk.to) : undefined;
            if (walkedTo) return worldPlaceForTag(promptWorld!, walkedTo.name, ladder) ?? { name: walkedTo.name };
            return worldPlaceInForce(
              promptWorld,
              lastGamePlace(await promptReplies()),
              (await ownerSpatialProjectionPromise)?.currentLocationId,
              ladder,
            );
          };
          // Where the party is in the game's world: the place last said, when the world
          // lists it, else where the world starts the party until the Game Master says.
          const promptWorld = await loadGameWorld(db, input.chatId, chatMeta);
          // The people the party has already met, so the block offers only new ones.
          const promptMet = new Set(
            (Array.isArray(chatMeta.gameNpcs) ? (chatMeta.gameNpcs as GameNpc[]) : []).flatMap((npc) =>
              typeof npc.worldId === "string" ? [npc.worldId] : [],
            ),
          );
          // What the story says to the Game Master this turn: its values, the directions in
          // force, the scene just shown, and what it asks now.
          const promptTurnStory = await turnStory();
          // The Experience's companions (1.347), told with the story.
          const promptPackId = (chatMeta.gameMapPack as { packageId?: unknown } | undefined)?.packageId;
          const promptPeople =
            promptWorld && typeof promptPackId === "string" ? await readMapPackPeople(promptPackId) : null;
          const promptStoryNow = [
            // A guided intro (1.339), on the reply that opens the game.
            gameIntroGuidanceText(await gameIntroNow()),
            promptTurnStory ? storyTurnPromptText(promptTurnStory.story, promptTurnStory.turn) : "",
            promptPeople && promptWorld
              ? experienceCompanionsPromptText(promptWorld, promptPeople, canonicalGamePartyNames)
              : "",
          ]
            .filter(Boolean)
            .join("\n\n");
          // The map the party is on (dungeon maps), and what it did since the last turn.
          const promptDungeonMap = await (async () => {
            // After the turn's own read, which may have put back the map a replaced reply changed.
            const told = await turnDungeonPromise;
            const map = gameDungeonMapFromMetadata(chatMeta);
            const toldText = gameDungeonToldText(map, told.walk, told.left);
            // The hour, for who stands on a hand-made map's spots now.
            const hour = (chatMeta.gameTime as { hour?: unknown } | undefined)?.hour;
            const text = map ? gameDungeonMapPromptText(map, typeof hour === "number" ? hour : undefined) : "";
            // The sites the story keeps closed, and how to open one.
            const locksText = promptWorld
              ? worldSiteLocksText(
                  promptWorld,
                  worldSiteLocks(
                    promptWorld,
                    gameStoryFromMetadata(chatMeta, promptWorld),
                    (await promptRepliesAll()).all,
                  ),
                )
              : "";
            // Who lives there (dungeon spawns): every area's foes, fixed by the world, and no others.
            const here = map
              ? dungeonSiteHere({
                  meta: chatMeta,
                  setup: chatMeta.gameSetupConfig as Record<string, unknown> | undefined,
                  world: promptWorld,
                  partyPlace: (await promptPlace())?.name,
                  replies: (await promptRepliesAll()).all,
                })
              : null;
            // Its band is set the first time the party is there, and kept: it never moves after.
            if (here?.fresh)
              await chats.patchMetadata(
                input.chatId,
                (stored) => {
                  const sites = gameDungeonSitesFromMetadata(stored);
                  return sites[here.key] ? {} : { gameDungeonSites: gameDungeonSitesWith(sites, here.key, here.state) };
                },
                { touchUpdatedAt: false },
              );
            const spawnText = here
              ? dungeonSpawnPromptText({
                  map: here.map,
                  site: here.site,
                  areas: here.areas,
                  state: here.state,
                  setting: here.setting,
                  today: gameDay(chatMeta),
                  ...(gamePartyLevel(chatMeta) !== undefined ? { partyLevel: gamePartyLevel(chatMeta)! } : {}),
                })
              : "";
            // Hidden traps of a planned building, where the game's rules can find them.
            const trapText = map?.site?.traps ? siteTrapPromptText(map, await gameTrapSkills(chatMeta)) : "";
            return [text, spawnText, trapText, toldText, locksText].filter(Boolean).join("\n") || undefined;
          })();
          const promptWhereYouAre = promptWorld
            ? await (async () => {
                // The world as the story has left it: the ledger in all the replies.
                const present = worldPresent(promptWorld, (await promptRepliesAll()).ledger);
                const before = await promptPlace();
                const walk = await turnWalkPromise;
                const visit = await turnVisitPromise;
                const visitTown = visit ? worldTown(promptWorld, visit.settlementId, present) : null;
                // In the order they happened: a visit in a town the party then walked away from comes first.
                // Region spawns (Overworld): a walk may meet the land's own foes on the way, rolled here and
                // seeded by the walk, for the Game Master to tell; the land's danger is told where the party is.
                const spawns = regionSpawnGame(promptWorld, chatMeta, (await promptRepliesAll()).all);
                const met = spawns && walk ? regionWalkEncounterText(spawns, walk) : "";
                const walkLine = walk ? `${worldWalkText(promptWorld, walk)}${met ? ` ${met}` : ""}\n` : "";
                const danger = (place: { at: { x: number; y: number } } | undefined) => (where: string) =>
                  spawns && place
                    ? where.replace(
                        /<\/where_you_are>\s*$/,
                        `- ${regionDangerLine(spawns, place.at)}\n</where_you_are>`,
                      )
                    : where;
                const visitInside = visit && visitTown ? worldInterior(promptWorld, visitTown, visit.to) : null;
                const visitLine =
                  visit && visitTown
                    ? `${worldTownVisitText(promptWorld, visitTown, visit, turnHour, visitInside ? worldInteriorWords(visitInside, worldKitArtFamily(promptWorld.kit)) : undefined)}\n`
                    : "";
                const walked =
                  walk && visit && visit.settlementId !== walk.to ? visitLine + walkLine : walkLine + visitLine;
                if (!before?.name) {
                  const start = promptWorld.world.places.find((place) => place.id === promptWorld.world.startId);
                  return (
                    walked + danger(start)(worldWhereYouAreText(promptWorld, { place: start, met: promptMet, present }))
                  );
                }
                const here = worldPlaceByName(promptWorld.world, before.name);
                return (
                  walked +
                  danger(here)(
                    worldWhereYouAreText(promptWorld, {
                      place: here,
                      name: before.name,
                      met: promptMet,
                      present,
                    }),
                  )
                );
              })()
            : undefined;
          // The past the Game Master asked for in its last reply.
          const promptHistoryAsked = promptWorld
            ? worldHistoryAnswerText(promptWorld, (await promptReplies()).at(-1) ?? "")
            : undefined;
          // The market where the scene is, where the ruleset has one (#6917, #6934): the place the Game
          // Master's replies last said (not the telling a regeneration replaces), what its sellers sell,
          // and what the market day has left.
          const promptMarketBook =
            pinnedGameRuleset?.status === "ok" && pinnedGameRuleset.definition.items?.market
              ? (promptItemBook ??
                (await loadGameInventoryItemBook(
                  db,
                  { metadata: chatMeta, resolved: pinnedGameRuleset, playerName: personaName || null },
                  "game-master",
                )))
              : undefined;
          const promptMarketDay =
            promptMarketBook && pinnedGameRuleset?.status === "ok"
              ? await gameMarketDayFor(
                  db,
                  input.chatId,
                  input.regenerateMessageId ?? null,
                  undefined,
                  promptMarketBook,
                  await promptPlace(),
                )
              : undefined;
          const promptMarket =
            promptMarketBook && promptMarketDay && pinnedGameRuleset?.status === "ok"
              ? rulesetMarketPromptText(
                  pinnedGameRuleset.definition,
                  promptMarketBook,
                  promptMarketDay.place,
                  gameRulesetLayerOptions(pinnedGameRuleset),
                  promptMarketDay.day,
                )
              : promptKitItems?.definition.items?.market
                ? rulesetMarketPromptText(
                    promptKitItems.definition,
                    promptItemBook ??
                      (await loadGameInventoryItemBook(
                        db,
                        { metadata: chatMeta, playerName: personaName || null },
                        "game-master",
                      )) ?? { entries: [], coins: [] },
                    await promptPlace(),
                  )
                : undefined;
          // What each character carries, binds and wears against what they can, when the ruleset says.
          const promptBearers =
            promptItemBook?.bearer || promptItemBook?.slots
              ? Object.fromEntries(
                  [
                    undefined,
                    ...new Set(promptInventoryStacks.flatMap((stack) => (stack.holder ? [stack.holder] : []))),
                  ].map((holder) => [
                    gameInventoryBagKey(holder),
                    gameInventoryBearerStatus(promptInventoryStacks, holder, promptItemBook),
                  ]),
                )
              : undefined;
          // What each bag's coins are worth, family by family, where the ruleset has coins.
          const promptPurses = promptItemBook?.coins.length
            ? Object.fromEntries(
                [
                  undefined,
                  ...new Set(promptInventoryStacks.flatMap((stack) => (stack.holder ? [stack.holder] : []))),
                ].map((holder) => [
                  gameInventoryBagKey(holder),
                  rulesetPurseText(promptItemBook, promptInventoryStacks, holder),
                ]),
              )
            : undefined;
          // A fake's facts are what it truly is, which only the Game Master reads (1.79).
          const promptItemFacts = promptItemBook
            ? Object.fromEntries(
                promptInventoryStacks.flatMap((stack) =>
                  [stack.item, stack.truly].flatMap((ref) => {
                    const known = ref ? promptItemBook.itemOf(ref) : undefined;
                    return known ? [[known.item, rulesetItemPromptFacts(known.facts, known.summary)]] : [];
                  }),
                ),
              )
            : undefined;
          const promptFakeNames = promptItemBook
            ? Object.fromEntries(
                promptInventoryStacks.flatMap((stack) => {
                  const known = stack.truly ? promptItemBook.itemOf(stack.truly) : undefined;
                  return known ? [[known.item, known.name]] : [];
                }),
              )
            : undefined;
          // What each stack of an item that holds charges has left: its kept count, or all of them.
          const promptCharges = promptItemBook
            ? (stack: (typeof promptInventoryStacks)[number]) => {
                const held = stack.item ? promptItemBook.itemOf(stack.item)?.facts.use?.charges : undefined;
                const max = held?.max;
                // Found with rolled charges (1.573) until something changed them.
                const now = stack.charges ?? (held ? rulesetChargesStart(held, held.max, stack.id) : 0);
                return max === undefined ? undefined : { now: Math.min(max, now), max };
              }
            : undefined;
          // A question to the Game Master is no turn of the fight, and a reply that goes on has had its round.
          if (
            gmCtx.combatStyle === "narrated" &&
            chatMeta.gameRuleset &&
            addressMode !== "gm" &&
            !input.continueMessageId
          ) {
            const told = await narratedFoesText(
              db,
              input.chatId,
              chatMeta,
              (await promptRepliesAll()).story,
              parseStoredRulesetLive((await turnStartRulesetSnapshot())?.rulesetLive),
              (await promptRepliesAll()).player ?? "",
              input.regenerateMessageId,
            );
            gmCtx.foesLikely = told.text;
            narratedSaves = told.saves ?? [];
            toldFight = !!told.saves;
            toldAttacks = told.attacks;
            foeRolls = told.rolls ?? [];
            toldRound = told.round;
          }
          toldFoeDefense = narratedFoeDefense(gmCtx.foesLikely);
          const gmReminderArgs: Parameters<typeof buildGmFormatReminder>[0] = {
            sceneState: buildGmSceneState(gmCtx),
            // A Claude model that thinks natively is not asked for a written <think> plan (#9092).
            ...(claudeThinksNatively ? { thinksNatively: true } : {}),
            ttsEmotionIndicatorsEnabled: gameTtsEmotionIndicatorsEnabled(await appSettings.get(TTS_SETTINGS_KEY)),
            hasSceneModel,
            hudWidgets: gmCtx.hudWidgets,
            turnNumber: gameTurnNumber,
            gameActiveState: gameActiveState as import("@marinara-engine/shared").GameActiveState,
            combatStyle: gmCtx.combatStyle,
            ...(gmCtx.foesLikely ? { foesLikely: gmCtx.foesLikely } : {}),
            sessionNumber,
            gameTime,
            ...(gmCtx.gameWhere ? { gameWhere: gmCtx.gameWhere } : {}),
            map: gameMap,
            partyNames: gmCtx.partyNames,
            playerName: gmCtx.playerName,
            playerIsParty: gmCtx.playerIsParty,
            characterSprites: gmCtx.characterSprites,
            language: gmCtx.language,
            rating: gmCtx.rating,
            ratingGuidelines: gmCtx.ratingGuidelines,
            storyStyle: gmCtx.storyStyle,
            contentBoundaries: gmCtx.contentBoundaries,
            enableQuickTimeEvents: gmCtx.enableQuickTimeEvents,
            gameSpecialInstructions: gmCtx.gameSpecialInstructions,
            canGenerateBackgrounds: gmCtx.canGenerateBackgrounds,
            artStylePrompt: gmCtx.artStylePrompt,
            addressMode,
            ...(gmCtx.dm
              ? {
                  dm: gmCtx.dm,
                  dmTurn: input.impersonate
                    ? null
                    : // Only the chat's own messages: an injected lorebook entry can be an assistant row and end
                      // the look back before the DM's message.
                      collectGameDmTurn(
                        finalMessages.filter(
                          (message) => message.contextKind !== "injection" && message.contextKind !== "prompt",
                        ),
                      ),
                }
              : {}),
            playerDiceRollSubmitted,
            // One-request dice (#6215). Off, the three fields below are inert.
            oneRequestDice: oneRequestDiceTurn,
            skillModifiers: gameSkillModifierView,
            ...(promptKitItems ? { kitItems: promptKitItems.definition } : {}),
            ...(pinnedGameRuleset?.status === "ok"
              ? {
                  ruleset: pinnedGameRuleset.definition,
                  // A rest the player asked for by name is named in this turn's reminder.
                  ...(() => {
                    const asked = input.impersonate
                      ? undefined
                      : rulesetRestAskedFor(pinnedGameRuleset.definition, latestUserContent);
                    return asked ? { playerAsksRest: asked } : {};
                  })(),
                  // Gated on impersonate like the package verbs below: an impersonated turn is the
                  // player writing, nothing applies sheet commands to it, and a tag the model wrote
                  // there would land in the player's own message as visible text.
                  ...(!input.impersonate
                    ? {
                        rulesetClocks: pinnedGameRuleset.definition.clocks
                          ? parseStoredRulesetClocks((await turnStartRulesetSnapshot())?.rulesetClocks)
                          : undefined,
                        rulesetSheetBlocks: renderGameRulesetSheetBlocks(
                          pinnedGameRuleset.definition,
                          turnSheetCards,
                          parseStoredRulesetLive(
                            (
                              await (pinnedGameRuleset.definition.party
                                ? turnStartRulesetSnapshot()
                                : selectedGameStateSnapshotPromise)
                            )?.rulesetLive,
                          ),
                          promptRulesetCatalogs,
                          promptItemBook
                            ? {
                                book: promptItemBook,
                                stacks: promptInventoryStacks,
                                playerName: personaName || null,
                              }
                            : undefined,
                          turnSheetMetadata.gamePartySheet,
                          personaName || null,
                          await gameRulesetCardsAway(
                            db,
                            input.chatId,
                            pinnedGameRuleset.definition,
                            turnSheetMetadata as Record<string, unknown>,
                            chat.personaId,
                          ),
                        ),
                      }
                    : {}),
                }
              : {}),
            dicePoolMode: gameDicePoolTurn,
            dicePoolBlock,
            rollDiceToolAttached,
            // A package that brought its own inventory takes the built-in one out of the prompt.
            // Dungeon, cave and station maps are the Overworld RPG's; Classic Game mode never opens one.
            overworld: gameStyleFromMetadata(chatMeta) === "overworld",
            mrpg:
              (chatMeta.gameSetupConfig as { marinaraClasses?: unknown } | undefined)?.marinaraClasses === true &&
              chatMeta.gameRuleset == null,
            ...(marinaraGameUsesMrpgGear(chatMeta)
              ? {
                  mrpgGear: marinaraStoryGearNames(marinaraGamePartyTier(chatMeta), marinaraGameItemPlace(chatMeta)),
                }
              : {}),
            ...((chatMeta.gameSetupConfig as { marinaraClasses?: unknown } | undefined)?.marinaraClasses === true &&
            chatMeta.gameRuleset == null &&
            chatMeta.multiplayer
              ? { mrpgRoom: roomMrpgRoster(chatMeta as Record<string, unknown>) }
              : {}),
            experienceProvidedSystems: capabilityPromptContext.provides,
            // A package that declares GM verbs gets one COMMANDS line each.
            //
            // Gated on impersonate to match the scan below, which skips impersonated turns
            // (`chatMode === "game" && !input.impersonate`). An impersonated turn is the player
            // writing, so nothing parses verbs back out of it, and a verb tag the model wrote would
            // land in the player's own message as visible text.
            experienceGmVerbs:
              gmVerbTableForPrompt && !input.impersonate ? renderGmVerbInstructions(gmVerbTableForPrompt) : undefined,
            // One line per item with its total, so a stack the player split reads as one thing,
            // and the same per bag once anybody else in the party carries something.
            playerInventory: (() => {
              const inv = gameInventoryTotals(promptInventoryStacks, promptCharges);
              return inv.length > 0 ? inv : undefined;
            })(),
            partyInventory: gameInventoryBags(
              gameInventoryFoldStandIn(promptInventoryStacks, gameStandIn),
              promptCharges,
            ),
            ...(gameStandIn ? { playerBagName: gameStandIn } : {}),
            // Who has not taken the ruleset's starting gear yet, the player's own bag keyed "" (the opening handed out class gear, then the kit doubled it).
            ...(() => {
              if (pinnedGameRuleset?.status !== "ok" || !pinnedGameRuleset.definition.items?.startingGear) return {};
              const taken = readGameStartingGearTaken(chatMeta[GAME_STARTING_GEAR_TAKEN_KEY]);
              const own = gameInventoryBagKey(personaName || gameStandIn || "");
              const waiting = (turnSheetCards as Array<{ name?: unknown; rulesetSheet?: unknown }>).flatMap((card) => {
                if (typeof card?.name !== "string" || !card.name.trim() || !card.rulesetSheet) return [];
                const key = gameInventoryBagKey(card.name);
                return rulesetStartingGearTakenBy(taken, key === own ? "" : key).length === 0 ? [card.name.trim()] : [];
              });
              return waiting.length > 0 ? { startingGearWaiting: waiting } : {};
            })(),
            ...(promptItemFacts ? { inventoryItemFacts: promptItemFacts } : {}),
            ...(promptFakeNames && Object.keys(promptFakeNames).length > 0
              ? { inventoryFakeNames: promptFakeNames }
              : {}),
            ...(promptBearers ? { inventoryBearers: promptBearers } : {}),
            ...(promptPurses ? { inventoryPurses: promptPurses } : {}),
            ...(promptWhereYouAre
              ? { whereYouAre: [promptWhereYouAre, promptHistoryAsked].filter(Boolean).join("\n\n") }
              : {}),
            ...(promptStoryNow ? { storyNow: promptStoryNow } : {}),
            ...(promptMarket ? { market: promptMarket } : {}),
            ...(promptDungeonMap ? { dungeonMap: promptDungeonMap } : {}),
            ...(pinnedGameRuleset?.status === "ok" && pinnedGameRuleset.layers.length > 0
              ? {
                  rulesetLayerOptions: Object.fromEntries(
                    pinnedGameRuleset.layers.map((layer) => [rulesetLayerOptionKey(layer.id), true]),
                  ),
                }
              : {}),
          };
          // The instructions that hold for the whole game go into the system prompt, which a provider
          // caches together with the history behind it; only what changes turn to turn follows the
          // history. Sent whole after the history, the reminder kept everything after the system
          // prompt out of the cache.
          // An item the player names that no bag holds is said as a fact of this turn: a small model
          // reads past the pack's general rule and hands it over anyway.
          const turnNotices = gmTurnNotices({
            playerMessage:
              input.userMessage ??
              [...chatMessages].reverse().find((message: any) => message.role === "user")?.content ??
              "",
            knownItems: (promptItemBook?.entries ?? []).map((entry) => entry.name),
            heldItems: promptInventoryStacks.flatMap((stack) =>
              stack.nickname ? [stack.name, stack.nickname] : [stack.name],
            ),
          });
          const formatReminder = resolvePromptMacros(
            buildGmFormatReminder({ ...gmReminderArgs, part: "turn", turnNotices }),
          );
          insertStableGmInstructions(
            finalMessages,
            resolvePromptMacros(buildGmFormatReminder({ ...gmReminderArgs, part: "stable" })),
            gameLoreAfterBlock || capabilityPromptContext.eventBlock,
          );
          if (advancedMemoryEnabled)
            finalMessages.push(
              ...advancedMemoryPlacements.map((placement) => ({
                role: placement.role,
                content: placement.token,
                contextKind: "prompt" as const,
              })),
            );
          finalMessages.push({ role: "user" as const, content: formatReminder });
          logger.debug(
            "[generate/game] Injected format reminder (%d chars) as last user message",
            formatReminder.length,
          );
        }

        if (chatMode !== "game") {
          const capabilityPromptContext = await injectCapabilityContexts(
            finalMessages,
            {
              chatId: input.chatId,
              chatMeta,
              mode: chatMode,
              targetCharacterIds: promptTargetCharacterId ? [promptTargetCharacterId] : characterIds,
              personaId,
              placedAgentTypes: [...runtimeAgentSectionTypes],
              wrapFormat,
              regenerateMessageId: input.regenerateMessageId ?? null,
              currentLocation: capabilityPromptLocation(await ownerSpatialProjectionPromise, chatMode),
            },
            db,
            runtimeAgentSectionTokens,
            {
              claimedLorebooks: claimedLorebookFallback(lorebookPromptScanResult, lorebookScopeExclusions),
              window: promptWindow,
            },
          );
          // Restored lore is the turn's own from here: an Individual turn scopes it per responder, images go in.
          lorebookPromptScanResult = withRestoredLorebookEntries(
            lorebookPromptScanResult,
            capabilityPromptContext.restoredLorebookScans,
          );
          lorebookScanSnapshot = withRestoredLorebookSnapshot(
            lorebookScanSnapshot,
            capabilityPromptContext.restoredLorebookScans,
          );
        }

        const rosterPrompt = roomRosterPrompt(
          chatMode === "game" &&
            gameCombatStyleInPlay(chatMeta, turnGameRuleset?.status === "ok" ? turnGameRuleset.definition : null) ===
              "narrated",
        );
        if (rosterPrompt) finalMessages.push({ role: "system", content: rosterPrompt });

        if (chatMode === "conversation" && !conversationScopesAwarenessToResponder) {
          convoAwarenessBlock = await mergeConversationCharacterMemories({
            chars,
            characterIds,
            awarenessBlock: convoAwarenessBlock,
            timeZone: promptTimeZone,
            wrapFormat,
          });
        }

        // Inject cross-chat awareness (after persona info so it appears right before chat history)
        if (convoAwarenessBlock) {
          insertBeforeFirstTurn(finalMessages, { role: "system", content: convoAwarenessBlock });
        }

        // Memory recall: semantic retrieval of relevant past conversation fragments
        const enableMemoryRecall = isMemoryRecallOn(chatMode, chatMeta);
        const customAgentVectorAccessEnabled = resolvedAgents.some((agent) =>
          customAgentHasCapability(agent.settings, "access_vectors"),
        );
        let recalledAgentVectorMemories: string[] = [];
        // Agents with vector access read memories from the whole chat. The prompt's own recall serves them too
        // only when it also searches the whole chat.
        let agentVectorMemoriesRecalled = false;
        // History recall removed to make room; the request still reports it as not sent.
        const memoryRecallLeftOutHistory: GenerationPromptMessage[] = [];
        // By default the prompt recalls only messages it will not send: none while the whole chat fits.
        const enableMemoryRecallWholeChat = chatMeta.enableMemoryRecallWholeChat === true;
        const memoryRecallPromptWindow = (): MemoryRecallPromptWindow<GenerationPromptMessage> | undefined =>
          enableMemoryRecallWholeChat
            ? undefined
            : {
                prompt: finalMessages,
                messageCreatedAt: new Map(allChatMessages.map((message) => [message.id, message.createdAt])),
                // The fit this request gets below. Tool definitions are not known yet; reserving for them would
                // only make the request drop more history, which then waits a turn or two to be recalled.
                fit: (messages) =>
                  fitMessagesForModelAccess({
                    messages: limitPastReasoningMetadata(messages, chatMeta),
                    policy: { ...modelAccessPolicy, effectiveMaxContext },
                    maxTokens,
                    historyDropStep,
                  }).messages,
                onHistoryLeftOut: (messages) => memoryRecallLeftOutHistory.push(...messages),
              };
        // An active Long-term memory package replaces built-in recall in the main prompt (#8359).
        const conversationMemoriesSlot = chatMode === "conversation" && conversationContextMacroSlots.memories;
        const memoryRecallPolicy = resolveMemoryRecallPolicy({
          longTermMemoryActive,
          memoriesSlot: conversationMemoriesSlot,
        });
        let slotLongTermMemoryRecall: Awaited<ReturnType<typeof recallLongTermMemory>> = null;
        if (conversationMemoriesSlot) {
          const memoryRecallMessages: GenerationPromptMessage[] = [];
          if (memoryRecallPolicy.builtInRecall && enableMemoryRecall && memoryRecallVectorizerAvailable) {
            agentVectorMemoriesRecalled = enableMemoryRecallWholeChat;
            recalledAgentVectorMemories = await injectMemoryRecallContext({
              db,
              messages: memoryRecallMessages,
              currentInputMessages: currentInputMessages(),
              chatId: input.chatId,
              embeddingSource: memoryRecallEmbeddingSource,
              excludeFromMessageAt: regenerateContextCutoff,
              contextLimit: effectiveMaxContext ?? connectionMaxContext,
              promptWindow: memoryRecallPromptWindow(),
              sendProgress,
              signal: generationSignal,
              resolveMacros: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
              wrapFormat,
            });
          }
          let slotLongTermMemoryText: string | undefined;
          if (memoryRecallPolicy.longTermMemoryPlacement === "memories-slot" && input.regenerateMessageId) {
            // Regenerate reuses the original turn's cached notes (replayed below) instead of recalling again.
            slotLongTermMemoryText = splitCachedLongTermMemory(
              normalizeContextInjections(parseExtra(regenMsg?.extra).contextInjections),
            ).slotText;
          } else if (memoryRecallPolicy.longTermMemoryPlacement === "memories-slot") {
            slotLongTermMemoryRecall = await recallLongTermMemory({
              chatId: input.chatId,
              chatMode,
              characterIds: promptCharacterIds,
              messages: selectHistoryMessagesForRecall(
                roleplayAgentPrompt(
                  sharedPromptForAgents(conversationRecallHistory ?? finalMessages),
                  roleplayTimeline,
                  agentWhisperNames,
                ),
              ),
              signal: agentSignal,
              debugMode: requestDebug || isDebug,
            });
            slotLongTermMemoryText = slotLongTermMemoryRecall?.text;
          }
          const memoryRecallBlock = memoryRecallMessages
            .map((message) => message.content)
            .filter(Boolean)
            .join("\n\n");
          conversationMemoriesBlockValue = [conversationImportantMemoryBlock, memoryRecallBlock, slotLongTermMemoryText]
            .filter(Boolean)
            .join("\n\n");
          replaceConversationContextMacro(finalMessages, "memories", conversationMemoriesBlockValue);
        } else if (
          memoryRecallPolicy.builtInRecall &&
          !advancedMemoryEnabled &&
          enableMemoryRecall &&
          memoryRecallVectorizerAvailable
        ) {
          agentVectorMemoriesRecalled = enableMemoryRecallWholeChat;
          recalledAgentVectorMemories = await injectMemoryRecallContext({
            db,
            messages: finalMessages,
            currentInputMessages: currentInputMessages(),
            chatId: input.chatId,
            embeddingSource: memoryRecallEmbeddingSource,
            excludeFromMessageAt: regenerateContextCutoff,
            contextLimit: effectiveMaxContext ?? connectionMaxContext,
            promptWindow: memoryRecallPromptWindow(),
            sendProgress,
            signal: generationSignal,
            resolveMacros: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
            wrapFormat,
          });
        }
        if (
          !advancedMemoryEnabled &&
          customAgentVectorAccessEnabled &&
          memoryRecallVectorizerAvailable &&
          !agentVectorMemoriesRecalled
        ) {
          recalledAgentVectorMemories = await injectMemoryRecallContext({
            db,
            messages: [],
            currentInputMessages: currentInputMessages(),
            chatId: input.chatId,
            embeddingSource: memoryRecallEmbeddingSource,
            excludeFromMessageAt: regenerateContextCutoff,
            contextLimit: effectiveMaxContext ?? connectionMaxContext,
            sendProgress,
            signal: generationSignal,
            resolveMacros: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
            wrapFormat,
          });
        }
        // A preset's Memory recall marker that recall did not fill (off, nothing recalled) leaves the prompt.
        finalMessages = stripMemoryRecallSlot(finalMessages);

        // Deferred relocation {{#if}} decode (#3448)
        // Every relocation value is now known: evaluate {{#if memories != ""}} /
        // {{#if lorebook contains "x"}} etc. and fill in their inner macros.
        if (chatMode === "conversation") {
          // The scan has run unless each responder scans on its own. Then a block that tests the Lore or an Outlet
          // waits for that responder, and an Outlet elsewhere keeps its placeholder (#10934).
          decodeDeferredRelocationConditionals(
            finalMessages,
            buildConversationRelocationValues(conversationLorebookBlockValue),
            (deferConversationLorebookScanToResponder
              ? conversationOutlets?.macroContext(promptMacroContext)
              : conversationOutlets?.scannedContext(promptMacroContext, conversationOutletValues)) ??
              promptMacroContext,
            {
              ...(deferConversationLorebookScanToResponder
                ? { preserveKeys: new Set(["lorebook"] as const), preserveOperand: isOutletConditionOperand }
                : {}),
              ...conversationDecodeCharacterOptions,
            },
          );
          if (!deferConversationLorebookScanToResponder) {
            finalMessages = fillConversationOutletMessages(
              finalMessages,
              conversationOutlets,
              conversationOutletValues,
            );
          }
        }

        if (
          chatMode === "conversation" &&
          conversationCommandsReminder &&
          !input.impersonate &&
          !conversationContextMacroSlots.commands
        ) {
          finalMessages.push({ role: "user" as const, content: conversationCommandsReminder });
          logger.debug(
            "[generate/conversation] Injected commands reminder (%d chars) as last user message",
            conversationCommandsReminder.length,
          );
        }

        const roleplayDmCommandsEnabled =
          chatMode === "roleplay" && isRoleplayCommandEnabled(chatMeta, "dm") && !input.impersonate;

        if (input.continueMessageId) {
          finalMessages.push({
            role: "user" as const,
            content: !input.continueAddsNewline
              ? CONTINUE_ASSISTANT_MESSAGE_DIRECT_PROMPT
              : continuationStartsNewParagraph(continueTargetMessage?.content)
                ? CONTINUE_ASSISTANT_MESSAGE_PROMPT
                : CONTINUE_ASSISTANT_MESSAGE_MID_SENTENCE_PROMPT,
          });
          logger.debug("[generate] Injected continuation prompt for assistant message %s", input.continueMessageId);
        }

        // Game injects these later than the other modes. Build derived profiles only
        // after that injection, reusing its result rather than executing the card again.
        for (const character of charInfo) {
          const profile = historyMacroProfilesById.get(character.id);
          character.postHistoryInstructions =
            resolvedCharacterPostHistory.get(character.id) ??
            resolveMacrosForPreview(
              character.postHistoryInstructions,
              profile ? scopePromptMacroContextToCharacter(promptMacroContext, profile) : promptMacroContext,
            );
        }
        const characterMacroProfilesById = buildCharacterMacroProfilesById(charInfo);

        // Group chat processing
        // Preserve group-chat behavior when the user temporarily disables all but
        // one participant. The active list still controls who may respond.
        const isGroupChat = chatMode === "roleplay" ? allCharacterIds.length > 1 : characterIds.length > 1;
        const groupResponseOrder = effectiveGroupResponseOrder;
        const groupChatMode = groupGenerationMode;
        // Auto-enable speaker colors for conversation mode groups (system prompt already requests tags)
        const groupSpeakerColors = chatMeta.groupSpeakerColors === true || (chatMode === "conversation" && isGroupChat);
        const groupTurnPromptEnabled = chatMeta.groupTurnPromptEnabled !== false;
        // A new merged Conversation group reply goes through the responder filter even when everyone was available,
        // as a character can be put into a Scene while the provider call runs (#10131). The model is told who may
        // respond only when someone was already unavailable before the call.
        const filtersMergedResponders =
          chatMode === "conversation" &&
          isGroupChat &&
          groupChatMode === "merged" &&
          !input.impersonate &&
          !input.regenerateMessageId;
        const restrictMergedResponders = filtersMergedResponders && availableGroupCharacters.length < charInfo.length;

        if (isGroupChat && chatMode !== "conversation") {
          // Keep one concrete tagged assistant example while trimming redundant
          // wrappers from older roleplay history.
          stripSpeakerTagsExceptLastAssistant(finalMessages);
        }

        if (isGroupChat) {
          // Inject group chat instructions at the end of the last user message
          const groupInstructions: string[] = [];

          if (restrictMergedResponders) {
            groupInstructions.push(
              `- Only ${availableGroupCharacters.map((character) => groupResponderName(character.id)).join(", ")} may respond this turn. Other participants are unavailable; do not write their messages.`,
            );
          }
          if (
            groupExchangeOpenerId &&
            availableGroupCharacters.some((character) => character.id === groupExchangeOpenerId)
          ) {
            groupInstructions.push(
              `- ${groupResponderName(groupExchangeOpenerId)} starts a conversation with the others this turn. The others may answer in the same reply.`,
            );
          }

          if (groupChatMode === "merged" && groupSpeakerColors && chatMode !== "conversation") {
            groupInstructions.push(groupSpeakerInstruction(charInfo.map((c) => c.name)));
          }

          if (groupInstructions.length > 0) {
            const rawBlock = groupInstructions.join("\n");
            const instructionBlock = wrapFormat === "markdown" ? `\n## Group Chat\n${rawBlock}` : rawBlock;

            // Inject into the <output_format> section if present, otherwise append to last user message
            injectIntoOutputFormatOrLastUser(finalMessages, instructionBlock, { indent: true });
          }
        }

        finalMessages = injectOwnerSpatialPrompt(finalMessages, ownerSpatialProjection);

        // Get current game state (if any)
        // Prefer committed game state after a real user turn, but keep visible
        // uncommitted tracker edits authoritative for continue/impersonate flows.
        // Regenerate uses the previous assistant's tracker snapshot as the prompt baseline,
        // with the Tracker panel edits made on the regenerated reply laid over it.
        const latestGameState = await selectedGameStateSnapshotPromise;
        const baseGameStateSnapshot = latestGameState;
        const allowLatestGameStateFallback = !input.regenerateMessageId;
        const gameState = latestGameState ? parseGameStateRow(latestGameState as Record<string, unknown>) : null;
        // The row a new reply starts from. A picture picked while the reply is written is saved on the reply before it,
        // and the new row takes it too.
        const newReplyBase = async (store = gameStateStore) => {
          // A regeneration's baseline already has its reply's edits, which are not in the stored row.
          if (input.regenerateMessageId) return baseGameStateSnapshot;
          if (!baseGameStateSnapshot) return baseGameStateSnapshot;
          const { id, messageId, swipeIndex } = baseGameStateSnapshot;
          // A World State run on that reply replaces its row, and the id with it.
          const live =
            (await store.getById(id, input.chatId)) ??
            (messageId ? await store.getByChatAndMessage(input.chatId, messageId, swipeIndex) : null);
          if (!live) return baseGameStateSnapshot;
          const readCharacters = (value: unknown) => parseJsonField<Array<Record<string, unknown>>>(value, []);
          const characters = readCharacters(baseGameStateSnapshot.presentCharacters);
          mergeLiveTrackerPortraitChanges(
            characters,
            readCharacters(baseGameStateSnapshot.presentCharacters),
            readCharacters(live.presentCharacters),
          );
          return { ...baseGameStateSnapshot, presentCharacters: JSON.stringify(characters) };
        };
        // The row a regenerated swipe starts from: where the reply began, as the trackers were shown, with the
        // user's Tracker panel edits, also those made while the reply was written. The swipe before lends only
        // its locks and hidden fields, with the values they hold; the rest belongs to the telling it replaces,
        // such as the NPCs that telling brought in (#9697).
        const personaFieldAgents = resolvedAgents
          .filter((agent) => resolveAgentResultType(agent) === "persona_stats_update")
          .map((agent) => resolvePersonaStatsFieldSettings(agent.settings));
        const customFieldAgent = personaFieldAgents.find((settings) => settings.fieldsOn.includes("customFields"));
        const regeneratedSwipeBase = async (messageId: string, swipeIndex: number, store = gameStateStore) => {
          const replaced =
            input.regenerateMessageId && messageId && swipeIndex > 0
              ? await gameStateStore.getByChatAndMessage(input.chatId, messageId, swipeIndex - 1)
              : null;
          if (!replaced) return newReplyBase(store);
          const start =
            (await gameStateStore.applyManualEdits(input.chatId, messageId, baseGameStateSnapshot)) ??
            baseGameStateSnapshot;
          const replacedWithEdits =
            (await gameStateStore.applyManualEdits(input.chatId, messageId, replaced)) ?? replaced;
          return regeneratedSwipeTrackerBase(
            projectGameSnapshotLocation(start, ownerSpatialProjection),
            projectGameSnapshotLocation(replacedWithEdits, ownerSpatialProjection),
            agentContext.persona?.personaStats?.enabled ? agentContext.persona.personaStats.bars : null,
            // Pools seed only while a Persona Stats agent tracks them, or an untracked chat would own stale card values.
            personaFieldAgents.some((settings) => settings.fieldsOn.includes("pools"))
              ? configuredPersonaPools(agentContext.persona?.rpgStats)
              : null,
            customFieldAgent
              ? personaCustomFieldSeeds(customFieldAgent.customFields, agentContext.persona?.customFields)
              : null,
          ) as typeof baseGameStateSnapshot;
        };
        // Build base agent context (without mainResponse — that comes after generation)
        // Fetch enough history for the hungriest agent — individual agents trim to their own contextSize.
        const agentContextSize =
          resolvedAgents.length > 0
            ? Math.max(...resolvedAgents.map((a) => normalizeAgentContextSize(a.settings.contextSize)))
            : 5;
        // Advanced Memory's live view keeps no empty message; agents still read a whisper-only one as its whispers.
        const agentSlice = (
          advancedAgentSourceIds
            ? chatMessages.filter(
                (message) =>
                  advancedAgentSourceIds.has(message.id) ||
                  (!!agentWhisperNames && !!advancedAgentWhisperOnlyIds?.has(message.id)),
              )
            : chatMessages
        ).slice(-agentContextSize);
        const resolvedAgentSlice = resolveHistoryMessageMacros(
          agentSlice.map((message: any) => ({
            ...message,
            content: conversationPromptHistoryContent(message, chatMode),
            characterId: typeof message.characterId === "string" && message.characterId ? message.characterId : null,
          })),
        );

        // Batch-fetch the game state snapshots of the assistant messages in the agent context
        const historySnapshots = await gameStateStore.getForMessages(
          input.chatId,
          agentSlice.filter((m: any) => m.role === "assistant"),
        );
        // ponytail: bounded to 100 committed snapshots per turn to avoid full-chat scans; add a per-chat character
        // history index if returning characters absent >100 turns need older saved fields restored.
        const loadInactiveTrackerCards = () =>
          loadCharacterPromptInfo({
            chars,
            characterIds: allCharacterIds.filter((id) => !characterIds.includes(id)),
            chatMode,
            chatId: input.chatId,
          });
        const characterTrackerHistory = resolvedAgents.some(
          (agent) => agent.type === "character-tracker" || resolveAgentResultType(agent) === "character_tracker_update",
        )
          ? collectLatestTrackerCharacterHistory(
              await gameStateStore.getRecent(input.chatId, 100, latestGameState?.createdAt),
              await loadTrackerChatCards(charInfo, loadInactiveTrackerCards, "generate"),
            )
          : [];
        const visibleHistorySnapshot =
          latestGameState &&
          visibleGameStateAnchor &&
          latestGameState.messageId === visibleGameStateAnchor.messageId &&
          latestGameState.swipeIndex === visibleGameStateAnchor.swipeIndex
            ? latestGameState
            : null;
        // Individual group turns are saved one speaker per message, so agents can be told who spoke.
        // Merged replies are saved under the first character and keep attribution in <speaker> tags instead.
        const agentHistoryCharacterNamesById =
          isGroupChat && chatMode !== "game" && groupChatMode === "individual"
            ? await getGroupHistoryCharacterNamesById()
            : null;

        const recentMsgs = agentSlice.map((m: any, index: number) => {
          const resolved = resolvedAgentSlice[index];
          const speakerName =
            roomPolicy && m.role === "user"
              ? readPersonaSnapshotName(historyExtra(m))
              : agentHistoryCharacterNamesById
                ? resolveGroupIndividualHistorySpeaker(
                    {
                      role: m.role,
                      ...promptHistorySpeaker(m),
                      personaSnapshotName: m.role === "user" ? readPersonaSnapshotName(historyExtra(m)) : null,
                    },
                    { personaName, characterNamesById: agentHistoryCharacterNamesById },
                  )
                : null;
          const msg: AgentContext["recentMessages"][number] = {
            id: typeof m.id === "string" ? m.id : undefined,
            role: m.role as string,
            content: roleplayAgentText(resolved?.content ?? (m.content as string), m, agentWhisperNames),
            characterId: isNarratorMessage(m) ? null : (m.characterId ?? undefined),
            ...(speakerName ? { speakerName } : {}),
            ...(typeof m.createdAt === "string" ? { createdAt: m.createdAt } : {}),
          };
          if (m.role === "assistant") {
            const messageSwipeIndex =
              typeof m.activeSwipeIndex === "number" && Number.isInteger(m.activeSwipeIndex) && m.activeSwipeIndex >= 0
                ? m.activeSwipeIndex
                : 0;
            const snapRow =
              visibleHistorySnapshot &&
              m.id === visibleHistorySnapshot.messageId &&
              messageSwipeIndex === visibleHistorySnapshot.swipeIndex
                ? visibleHistorySnapshot
                : historySnapshots.get(m.id as string);
            if (snapRow) {
              msg.gameState = parseGameStateRow(snapRow as Record<string, unknown>);
            }
          }
          return msg;
        });
        // The main reply's custom tools act for the character responding, so their {{input}} is the latest user
        // message's public text, without the whispers agents read (#7430).
        const responderToolInput = agentWhisperNames
          ? ([...resolvedAgentSlice]
              .reverse()
              .find(
                (message) =>
                  message.role === "user" && (!advancedAgentSourceIds || advancedAgentSourceIds.has(message.id)),
              )?.content ?? "")
          : undefined;
        const agentsWithLorebookTriggers = resolvedAgents.filter(
          (agent) =>
            agent.settings.chatLorebookAttachmentEnabled === true ||
            (!builtInAgentTypes.has(agent.type) && agent.settings.triggerLorebooksForAgentCalls === true),
        );
        const resolveTriggeredLorebookEntriesByAgentId = createAgentLorebookTriggerResolver({
          agents: agentsWithLorebookTriggers.map((agent) => {
            const { sourceLorebookIds, source } =
              !builtInAgentTypes.has(agent.type) && agent.settings.triggerLorebooksForAgentCalls === true
                ? resolveKnowledgeSourceLorebookIds({ settings: agent.settings, chatActiveLorebookIds })
                : { sourceLorebookIds: [], source: "none" as const };
            return {
              id: agent.id,
              contextSize: normalizeAgentContextSize(agent.settings.contextSize),
              sourceLorebookIds,
              source,
              additionalManualLorebookIds:
                agent.settings.chatLorebookAttachmentEnabled === true &&
                typeof agent.settings.chatAttachedLorebookId === "string"
                  ? [agent.settings.chatAttachedLorebookId]
                  : [],
            };
          }),
          activeCharacterIds: promptCharacterIds,
          activeCharacterTags: Array.from(
            new Set(
              charInfo
                .filter((character) => promptCharacterIds.includes(character.id))
                .flatMap((character) => (Array.isArray(character.tags) ? character.tags : [])),
            ),
          ),
          embeddingSource: memoryRecallEmbeddingSource,
          entryStateOverrides: (await lorebookTurn.read(chatMeta)).entryStateOverrides ?? {},
          filterSourceLorebookIds: filterChatActiveLorebookSourceIdsForAgentTriggers,
          gameState: gameState as GameStateForScanning | null,
          generationTriggers: lorebookGenerationTriggers,
          // #9999: agents read lore as the active swipes do, not what a swiped-away reply wrote.
          listEntriesByLorebookIds: async (sourceIds) =>
            (await lorebooksStore.withActiveSwipes(
              await lorebooksStore.listEntriesByLorebooks(sourceIds),
              loreSwipeOverride,
            )) as LorebookEntry[],
          listLorebooks: async () => (await lorebooksStore.list()) as unknown as Lorebook[],
          resolveContent: (value) => resolvePromptMacrosForLorebook(value).content,
          signal: generationSignal,
          tokenBudget: resolveLorebookTokenBudget(chatMeta),
          vectorizerAvailable: memoryRecallVectorizerAvailable,
        });
        const triggeredLorebookEntriesByAgentId = await resolveTriggeredLorebookEntriesByAgentId(recentMsgs);
        const resolvePersonaPromptText = (value?: string): string | undefined => {
          if (!value) return value;
          return resolveHistoryMessageMacros([{ content: value, characterId: null }])[0]?.content ?? value;
        };

        // Fields switched off in the Character Tracker's settings stay out of every prompt (#10266).
        const characterFieldsOff = await loadCharacterTrackerFieldsOff(agentsStore);
        const agentContext: AgentContext = {
          sequentialExecution: chatMode === "game" && chatMeta.gameSequentialAgents === true,
          decisions: promptMacroContext.decisions,
          chatId: input.chatId,
          chatMacroVariables,
          chatMode,
          wrapFormat,
          // Agents read the main prompt's time context: {{idle_duration}}, its time zone and send times (#10885).
          idleDuration: promptMacroContext.idleDuration,
          timeZone: promptMacroContext.timeZone,
          recentMessages: recentMsgs,
          loadPreviousOutput: (agentId) =>
            agentsStore.getPreviousOutput(
              agentId,
              input.chatId,
              recentMsgs.at(-1)?.id,
              input.regenerateMessageId ?? undefined,
            ),
          mainResponse: null,
          gameState,
          currentLocation: agentCurrentLocationFromProjection(ownerSpatialProjection),
          characters: charInfo,
          chatCharacters: allCharacterIds.flatMap((id) => {
            const profile = historyMacroProfilesById.get(id);
            return profile ? [{ id, name: profile.name, active: characterIds.includes(id) }] : [];
          }),
          characterTrackerHistory: characterTrackerHistory as unknown as AgentContext["characterTrackerHistory"],
          persona: persona
            ? {
                name: personaName,
                ...(persona?.nameAliases?.length ? { nameAliases: persona.nameAliases } : {}),
                description: resolvePersonaPromptText(personaDescription) ?? "",
                personality: resolvePersonaPromptText(personaFields.personality) || undefined,
                backstory: resolvePersonaPromptText(personaFields.backstory) || undefined,
                appearance: resolvePersonaPromptText(personaFields.appearance) || undefined,
                outfit: resolvePersonaPromptText(personaFields.outfit) || undefined,
                wardrobeOutfitTags: persona?.wardrobeOutfitTags ?? null,
                // A persona that is one of the chat's characters, active or not, is the Character Tracker's (#10465).
                ...(persona?.wardrobeChoices && !allCharacterIds.includes(persona.wardrobeChoices.id)
                  ? { wardrobe: persona.wardrobeChoices }
                  : {}),
                scenario: resolvePersonaPromptText(personaFields.scenario) || undefined,
                publicFace: resolvePersonaPromptText(personaFields.publicFace) || undefined,
                ...(persona.customFields?.length ? { customFields: persona.customFields } : {}),
                ...(persona?.personaStats
                  ? (() => {
                      let pStats: any;
                      try {
                        pStats =
                          typeof persona.personaStats === "string"
                            ? JSON.parse(persona.personaStats)
                            : persona.personaStats;
                      } catch {
                        return {};
                      }
                      // Merge current values from gameState so the agent sees
                      // live stats instead of the persona's default config.
                      if (pStats?.bars && gameState?.personaStats && Array.isArray(gameState.personaStats)) {
                        const currentByName = new Map(
                          (gameState.personaStats as Array<{ name: string; value: number }>).map((s) => [
                            s.name,
                            s.value,
                          ]),
                        );
                        pStats.bars = pStats.bars.map((bar: any) => ({
                          ...bar,
                          value: currentByName.has(bar.name) ? currentByName.get(bar.name) : bar.value,
                        }));
                      }
                      if (pStats && !pStats.enabled) delete pStats.bars;
                      const result: Record<string, unknown> = { personaStats: pStats };
                      if (pStats?.rpgStats?.enabled) {
                        result.rpgStats = pStats.rpgStats;
                      }
                      return result;
                    })()
                  : {}),
              }
            : null,
          memory: {},
          lorebookEntryCounts: promptMacroContext.lorebookEntryCounts,
          lorebookIncludes: promptMacroContext.lorebookIncludes,
          writableLorebookIds: null,
          chatSummary: shouldAttachSummariesToAgents(chatMode, chatMeta) ? agentChatSummary : null,
          authorNotes: authorNotes || null,
          authorNotesDepth: normalizeAuthorNotesDepth(chatMeta.authorNotesDepth),
          activatedLorebookEntries: lorebookScanSnapshot.activatedEntries.map((entry) => ({
            id: entry.id,
            name: entry.name,
            content: entry.content,
          })),
          ...(customAgentVectorAccessEnabled
            ? {
                vectorContext: {
                  recalledMemories: recalledAgentVectorMemories,
                  semanticLorebookEntries: lorebookScanSnapshot.activatedEntries
                    .filter(
                      (entry) =>
                        entry.matchType === "semantic" ||
                        entry.activationSources.includes("semantic") ||
                        entry.matchedKeys.some((key) => key.startsWith("[semantic:")),
                    )
                    .map((entry) => ({
                      id: entry.id,
                      content: entry.content,
                      ...(typeof entry.semanticScore === "number" ? { semanticScore: entry.semanticScore } : {}),
                    })),
                },
              }
            : {}),
          ...(Object.keys(triggeredLorebookEntriesByAgentId).length > 0 ? { triggeredLorebookEntriesByAgentId } : {}),
          streaming: input.streaming,
          agentProgress: (event) => sendSseEvent(reply, { type: "agent_progress", data: event }),
          ...(requestDebug
            ? {
                agentDebug: (event: AgentCallDebugEvent) => {
                  sendSseEvent(reply, { type: "agent_debug", data: event });
                },
              }
            : {}),
          signal: agentSignal,
        };
        const preGenerationContext = (context = agentContext): AgentContext => ({
          ...context,
          chatMacroVariables: preGenerationVariables,
        });
        omitCharacterTrackerFieldsFromAgentContext(agentContext, characterFieldsOff);
        agentContext.personaPoolsLive = agentLivePools.personaPoolsLive;
        agentContext.liveCharacterPoolKeys = agentLivePools.liveCharacterPoolKeys;
        omitPersonaStatsFieldsFromAgentContext(agentContext, personaFieldSettings);

        const latestBeholderState = await loadPriorBeholderState({
          agentsStore,
          chatId: input.chatId,
          chatMode,
          activeAgentIds: chatActiveAgentIds,
          chatEnableAgents,
          excludeMessageId: input.regenerateMessageId,
        });
        if (latestBeholderState) agentContext.memory._beholderState = latestBeholderState;
        // `{{agent::TYPE}}` in agent prompts and activation questions reads the saved tracker
        // state a preset's Agent Data section shows, as of before this reply (#9658).
        agentContext.trackerMacroData = buildCommittedTrackerSections({
          chatEnableAgents,
          ...shownTrackers,
          latestGameState,
          beholderState: latestBeholderState,
          wrapFormat,
          characterFieldsOff,
          personaStatBars,
        });

        // Free keyword and cadence checks have already removed ineligible agents.
        // Character activity agents use their separate activation path and remain keyword-only.
        const gateActivationQuestions = async (
          agents: ResolvedAgent[],
          messages: Array<DecisionMessage & { characterId?: string | null }>,
          postProcessing: boolean,
        ): Promise<Set<string>> => {
          try {
            const candidates: ActivationQuestionCandidate[] = [];
            // References only: nothing is read until a model that looks at pictures asks.
            const withMedia = messages.map((message) => ({
              ...message,
              media: decisionMediaForMessage(
                { extra: historyExtra(message as { extra?: unknown }) },
                decisionMediaContext,
              ),
            }));
            // Agents whose question waits for a picture or clip that is not there: they do not run.
            const waiting = new Set<string>();
            for (const agent of agents) {
              if (!agentSupportsActivationGate(agent.type) || (agent.phase === "post_processing") !== postProcessing)
                continue;
              const activation = activationQuestionSettings(agent.settings);
              if (!activation) continue;
              if (activation.maxSkip) {
                const lastRun = await agentsStore.getLastSuccessfulRunByType(agent.type, input.chatId);
                if (
                  bypassActivationQuestion(
                    activation.maxSkip,
                    lastRun?.messageId,
                    allChatMessages,
                    postProcessing && createsAssistantMessage,
                  )
                )
                  continue;
              }
              if (
                activation.mediaWithin &&
                !hasRecentDecisionMedia(withMedia, activation.mediaWithin, activation.media)
              ) {
                waiting.add(agent.id);
                continue;
              }
              candidates.push({
                agentId: agent.id,
                question: renderAgentPromptTemplate(
                  activation.question,
                  agent.settings,
                  agent.phase === "pre_generation" ? preGenerationContext() : agentContext,
                  { agentType: agent.type },
                ),
                threshold: activation.threshold,
                scanDepth: activation.scanDepth,
                media: activation.media,
              });
            }
            if (candidates.length === 0 || agentSignal.aborted) return waiting;
            const backend = await resolveDecisionBackend(
              {
                getLocalDefault: () => appSettings.get(DECISION_SETTINGS_KEYS.localDefault),
                getThinkingPreGeneration: async () =>
                  (await appSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
                getDefaultConnection: () => connections.getDefaultForDecision(),
                getConnectionWithKey: (id) => connections.getWithKey(id),
                debugMode: requestDebug,
              },
              agentSignal,
            );
            if (!backend) return waiting;
            // A model that has to reason first takes seconds, and a pre-generation or
            // parallel gate sits in front of the user's reply. Those agents run as if
            // they had no question unless the user opted into waiting for them.
            if (!postProcessing && backend.deferPreGeneration) return waiting;
            const evaluation = await evaluateActivationQuestions({
              candidates,
              messages: withMedia.map((message) => ({
                ...message,
                name:
                  message.role === "user"
                    ? personaName
                    : isNarratorMessage(message)
                      ? NARRATOR_SPEAKER_NAME
                      : (charInfo.find((character) => character.id === message.characterId)?.name ??
                        (charInfo.length === 1 ? charInfo[0]!.name : NARRATOR_SPEAKER_NAME)),
              })),
              maxStateTokens: backend.maxStateTokens,
              defaultThreshold: backend.calibration.defaultThreshold,
              ...(backend.mediaTokens ? { mediaTokens: backend.mediaTokens } : {}),
              ask: backend.ask,
            });
            for (const candidate of candidates) {
              if (evaluation.skip.has(candidate.agentId))
                logger.debug(
                  "[agents] Skipping agent %s: activation question answered %s (threshold %s)",
                  candidate.agentId,
                  evaluation.results.get(candidate.agentId),
                  candidate.threshold,
                );
            }
            return new Set([...evaluation.skip, ...waiting]);
          } catch {
            logger.warn("[decision] Activation evaluation failed; leaving eligible agents enabled");
            return new Set();
          }
        };
        const inactivePreGenerationQuestionIds = await gateActivationQuestions(resolvedAgents, chatMessages, false);
        for (let index = resolvedAgents.length - 1; index >= 0; index--) {
          if (inactivePreGenerationQuestionIds.has(resolvedAgents[index]!.id)) resolvedAgents.splice(index, 1);
        }

        if (personaId) {
          agentContext.memory._personaId = personaId;
          // #7053: the persona's image-prompt override, read once from the
          // resolved identity so every image path keys it consistently. Set
          // unconditionally: the retry path reads this key without a guard, so
          // leaving it unset when the override is cleared would let a stale
          // value survive on a reused memory object.
          agentContext.memory._personaImageAppearanceOverride = identity?.imageAppearanceOverride ?? "";
          agentContext.memory._personaImageNegativeTags = identity?.imageNegativeTags ?? "";
        }
        if (userIdentityId) {
          agentContext.memory._userIdentityId = userIdentityId;
          agentContext.memory._userIdentitySource = identity?.source ?? null;
          agentContext.memory._personaAvatarPath = persona?.avatarPath ?? null;
        }
        const getLatestUserExpressionSource = () =>
          (
            [...agentContext.recentMessages]
              .reverse()
              .find((message) => message.role === "user" && message.content.trim())?.content ??
            currentUserInputContent() ??
            input.userMessage ??
            ""
          ).trim();

        const directorAgent = resolvedAgents.find((a) => a.type === "director");
        let directorSecretPlotAgent: ResolvedAgent | null = null;
        let directorSecretPlotMemory: Record<string, unknown> = {};
        let shouldRunDirectorSecretPlot = false;
        if (directorAgent) {
          const secretPlotEnabled = resolveDirectorSecretPlotEnabled(directorAgent.settings, chatMeta, chatMode);
          const directorSecretPlotRunInterval = resolveDirectorSecretPlotRunInterval(directorAgent.settings, chatMeta);
          directorAgent.settings = {
            ...directorAgent.settings,
            secretPlotEnabled,
            secretPlotRunInterval: directorSecretPlotRunInterval,
          };
          if (secretPlotEnabled) {
            directorSecretPlotAgent = { ...directorAgent };
            try {
              directorSecretPlotMemory = await agentsStore.getMemory(directorAgent.id, input.chatId);
              const state = buildSecretPlotStateFromMemory(directorSecretPlotMemory);
              if (Object.keys(state).length > 0) {
                agentContext.memory._secretPlotState = state;
              }
              shouldRunDirectorSecretPlot =
                !input.regenerateMessageId &&
                shouldRunDirectorSecretPlotMaintenance({
                  memory: directorSecretPlotMemory,
                  runInterval: directorSecretPlotRunInterval,
                  messages: allChatMessages,
                  countUpcomingMessage: !input.continueMessageId,
                });
            } catch (err) {
              logger.warn(err, "[narrative-director] Failed to load secret plot memory");
              shouldRunDirectorSecretPlot = !input.regenerateMessageId;
            }
          }
          // Push actions add their one-shot nudge at the responder boundary.
          // Secret Plot has its own maintenance call; neither needs a second planning-model direction.
          resolvedAgents.splice(resolvedAgents.indexOf(directorAgent), 1);
        }

        const illustratorAgentForInterval = resolvedAgents.find((a) => a.type === "illustrator");
        const storyboardAgentConfig = pipelineConfiguredPromptAgents.find(
          (agent) => agent.type === STORYBOARD_AGENT_ID,
        );
        const storyboardAgentSettings = normalizeStoryboardAgentSettings(
          mergeBuiltInAgentSettings(STORYBOARD_AGENT_ID, storyboardAgentConfig?.settings),
        );
        const storyboardAgentActive =
          chatEnableAgents &&
          hasPerChatAgentList &&
          perChatAgentSet.has(STORYBOARD_AGENT_ID) &&
          isBuiltInAgentHostManaged(STORYBOARD_AGENT_ID);
        const storyboardOwnsAutomaticForeground = shouldSuppressIllustratorForegroundForStoryboard({
          ownerMode: requestChatMode,
          storyboardAgentActive,
          createsAssistantMessage,
          meta: chatMeta,
          defaultAutoGenerateMode: storyboardAgentSettings.autoGenerateMode,
        });
        const skipAutomaticIllustrator =
          !chatEnableAgents ||
          !illustratorAgentForInterval ||
          (await shouldSkipAgentByMessageInterval({
            agentsStore,
            chatId: input.chatId,
            agentType: "illustrator",
            settings: applyIllustratorChatRunInterval(
              "illustrator",
              illustratorAgentForInterval.settings,
              chatMeta,
              requestChatMode,
            ),
            fallbackInterval: (getDefaultBuiltInAgentSettings("illustrator").runInterval as number) ?? 5,
            messages: allChatMessages,
            countUpcomingAssistantMessage: createsAssistantMessage,
          }));

        // Keep image-only appearances available to custom image agents and native
        // caption fallbacks, even when no built-in Illustrator instruction exists.
        const imageAppearanceOverrides = buildIllustratorImageAppearanceOverrides(charInfo, {
          id: userIdentityId,
          imageAppearanceOverride: identity?.imageAppearanceOverride || undefined,
        });
        if (imageAppearanceOverrides) {
          agentContext.memory[IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY] = imageAppearanceOverrides;
        }
        // #10009: only the prompt writer reads these, beside the appearance reference.
        const imageNegativeTags = buildIllustratorImageNegativeTags(charInfo, {
          id: userIdentityId,
          imageNegativeTags: identity?.imageNegativeTags || undefined,
        });
        if (imageNegativeTags) agentContext.memory[IMAGE_NEGATIVE_TAGS_MEMORY_KEY] = imageNegativeTags;

        const illustratorPromptAgent = resolvedAgents.find((agent) => agent.type === "illustrator");
        if (illustratorPromptAgent) {
          try {
            const { styleInstruction } = await resolveIllustratorPromptStyle({
              db,
              connections,
              illustratorAgent: illustratorPromptAgent,
              chatMode: requestChatMode,
              chatMetadata: chatMeta,
            });
            agentContext.memory._illustratorImageStyleInstruction = styleInstruction;
          } catch (error) {
            logger.warn(error, "[illustrator] Failed to resolve image style instruction for the prompt writer");
          }
          try {
            const { instruction: characterPromptInstruction } = await resolveIllustratorCharacterPromptInstruction({
              connections,
              illustratorAgent: illustratorPromptAgent,
              chatMode: requestChatMode,
              chatMetadata: chatMeta,
            });
            Object.assign(
              agentContext.memory,
              illustratorCaptionMemory({
                characterPromptInstruction,
                attachCardAppearance: illustratorAttachesCardAppearance(chatMeta, illustratorPromptAgent.settings),
                hasNegativeTags: !!imageNegativeTags,
              }),
            );
          } catch (error) {
            logger.warn(error, "[illustrator] Failed to resolve character prompt instruction for the prompt writer");
          }
        }

        if (resolvedAgents.some((a) => a.type === "lorebook-keeper")) {
          const { writableLorebookIds, writableLorebooks, targetLorebookId, targetLorebookName } =
            await resolveLorebookKeeperTarget({
              lorebooksStore,
              chatId: input.chatId,
              characterIds: withIdentityLorebookScope(characterIds),
              personaId,
              activeLorebookIds: chatActiveLorebookIds,
              preferredTargetLorebookId: lorebookKeeperSettings.targetLorebookId,
            });
          agentContext.writableLorebookIds = writableLorebookIds;
          agentContext.memory._writableLorebooks = writableLorebooks;
          agentContext.memory._lorebookKeeperTargetIsExplicit =
            !!targetLorebookId && targetLorebookId === lorebookKeeperSettings.targetLorebookId;
          if (targetLorebookId) {
            agentContext.memory._lorebookKeeperTargetLorebookId = targetLorebookId;
          }
          if (targetLorebookName) {
            agentContext.memory._lorebookKeeperTargetLorebookName = targetLorebookName;
          }

          // Interval gating: only run every N user/assistant messages
          const lkAgent = resolvedAgents.find((a) => a.type === "lorebook-keeper")!;
          const runInterval = (lkAgent.settings.runInterval as number) ?? 8;
          const historicalLorebookTarget = getLorebookKeeperAutomaticTarget(
            lorebookKeeperMessages,
            lorebookKeeperSettings.readBehindMessages,
          );
          if (lorebookKeeperSettings.readBehindMessages > 0 && !historicalLorebookTarget) {
            resolvedAgents.splice(resolvedAgents.indexOf(lkAgent), 1);
          } else if (agentRunsWithSummaries("lorebook-keeper", chatMeta, chatMode)) {
            // "Run with summaries": only on the reply the automatic summary follows, so its entries (and the
            // messages it retires) change the prompt on the same turn as the summary.
            if (!summaryAgentsRunThisTurn) resolvedAgents.splice(resolvedAgents.indexOf(lkAgent), 1);
          } else if (
            runInterval > 1 &&
            (await shouldSkipAgentByMessageInterval({
              agentsStore,
              chatId: input.chatId,
              agentType: "lorebook-keeper",
              settings: lkAgent.settings,
              fallbackInterval: 8,
              messages: lorebookKeeperMessages,
              countUpcomingAssistantMessage: createsAssistantMessage,
            }))
          ) {
            // Not enough chat messages since the last successful run — remove from pipeline.
            resolvedAgents.splice(resolvedAgents.indexOf(lkAgent), 1);
          }

          // Feed existing target-lorebook entries to the agent for deduplication
          if (resolvedAgents.some((a) => a.type === "lorebook-keeper")) {
            try {
              const existingEntries = await loadLorebookKeeperExistingEntries(
                lorebooksStore,
                targetLorebookId,
                loreSwipeOverride,
              );
              if (existingEntries.length > 0) {
                agentContext.memory._existingLorebookEntries = existingEntries;
              }
            } catch {
              /* non-critical */
            }
          }
        }

        // If the expression agent is enabled, load available sprite expressions per character
        if (resolvedAgents.some((a) => a.type === "expression")) {
          try {
            const spriteDisplayModes = normalizeSpriteDisplayModes(chatMeta.spriteDisplayModes);
            const selectedSpriteIds = new Set(
              Array.isArray(chatMeta.spriteCharacterIds)
                ? chatMeta.spriteCharacterIds.filter((id): id is string => typeof id === "string")
                : [],
            );
            const restrictToSelectedSprites = selectedSpriteIds.size > 0;
            const perChar: Array<{
              characterId: string;
              characterName: string;
              expressions: string[];
              expressionChoices?: string[];
            }> = [];
            for (const char of agentContext.characters) {
              if (restrictToSelectedSprites && !selectedSpriteIds.has(char.id)) continue;
              // #10076: the worn Form's or Outfit's sprite folder comes first.
              const sprites = await listCharacterSprites(char.id, {
                link: char.wardrobeSpriteLink,
                linkedFolderIds: char.wardrobeSpriteFolderIds,
              });
              if (!sprites) continue;
              const spriteCharacter = buildAvailableSpriteCharacter(char.id, char.name, sprites, spriteDisplayModes);
              if (spriteCharacter) perChar.push(spriteCharacter);
            }
            const includePersonaSprite =
              !!userIdentityId &&
              (Boolean(getLatestUserExpressionSource()) ||
                !restrictToSelectedSprites ||
                selectedSpriteIds.has(userIdentityId) ||
                chatMeta.expressionAvatarsEnabled === true);
            if (
              userIdentityId &&
              includePersonaSprite &&
              !perChar.some((entry) => entry.characterId === userIdentityId)
            ) {
              const sprites = await listCharacterSprites(userIdentityId, {
                link: persona?.wardrobeSpriteLink,
                linkedFolderIds: persona?.wardrobeSpriteFolderIds,
              });
              if (sprites) {
                const spritePersona = buildAvailableSpriteCharacter(
                  userIdentityId,
                  personaName,
                  sprites,
                  spriteDisplayModes,
                );
                if (spritePersona) perChar.push(spritePersona);
              }
            }
            if (perChar.length > 0) {
              agentContext.memory._availableSprites = perChar;
            }
          } catch {
            /* non-critical */
          }
        }

        // About Me Keeper (Convo only): give the agent each participant's current
        // public (card) + chat-specific about-me so it can decide what to update.
        if (resolvedAgents.some((a) => a.type === "about-me-keeper")) {
          const aboutMeOverridesForAgent = (chatMeta.conversationAboutMeOverrides ?? {}) as Record<string, string>;
          const aboutMeState: Array<{
            characterId: string;
            name: string;
            publicAboutMe: string;
            chatAboutMe: string;
          }> = [];
          for (const char of agentContext.characters) {
            let publicAboutMe = "";
            try {
              const row = await chars.getById(char.id, input.chatId);
              const data = row ? (typeof row.data === "string" ? JSON.parse(row.data) : row.data) : null;
              const ext = (data?.extensions ?? {}) as Record<string, unknown>;
              if (typeof ext.aboutMe === "string") publicAboutMe = ext.aboutMe;
            } catch {
              /* non-critical */
            }
            const chatAboutMe =
              typeof aboutMeOverridesForAgent[char.id] === "string" ? aboutMeOverridesForAgent[char.id]! : "";
            aboutMeState.push({ characterId: char.id, name: char.name, publicAboutMe, chatAboutMe });
          }
          agentContext.memory._aboutMeState = aboutMeState;
        }

        // If the background agent is enabled, load available backgrounds + tags into context
        // The Background agent, or a custom agent allowed to change backgrounds: both get the same checked list.
        const backgroundAgent = resolvedAgents.find(
          (a) => a.type === "background" || customAgentHasCapability(a.settings, "change_backgrounds"),
        );
        if (backgroundAgent) {
          agentContext.memory._availableBackgrounds = [];
          agentContext.memory._currentBackground = currentBackground;
          let library: Array<{ filename: string; tags: string[] }> = [];
          try {
            const bgDir = dataPath(DATA_DIR, "backgrounds");
            if (pathExists(bgDir)) {
              const exts = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
              const files = listFolderSync(bgDir).filter((f: string) => exts.has(extname(f).toLowerCase()));

              const meta = readBackgroundMeta(bgDir);

              library = files.map((f: string) => ({ filename: f, tags: meta[f]?.tags ?? [] }));
              if (currentBackground && isChatBackgroundWeatherVersion(currentBackground)) {
                const plainName = await chatBackgroundPlainPicture(currentBackground);
                if (plainName) agentContext.memory._currentBackground = plainName;
              }
            }
          } catch {
            /* non-critical */
          }
          // Gallery backgrounds (labelled with places) and pinned places are candidates too; library
          // files with no tags and a random file name are left out (nothing says what they show).
          const galleryCandidates =
            chatMode === "roleplay"
              ? await loadGalleryBackgroundAgentCandidates({
                  // The whole chat roster (an inactive character's room is still a place the story can go),
                  // plus the user's identity: a character-backed one by its character gallery.
                  ...backgroundAgentGalleryOwners({
                    roster: [...(await getGroupHistoryCharacterNamesById().catch(() => new Map<string, string>()))].map(
                      ([id, name]) => ({ id, name }),
                    ),
                    active: charInfo.map((character) => ({ id: character.id, name: character.name })),
                    identity: persona ? { source: persona.source, id: persona.id, name: personaName } : null,
                  }),
                  characterGallery,
                  personaGallery,
                }).catch(() => [])
              : [];
          // Unlabelled library pictures come back described by what they show, when the Embeddings model reads pictures.
          const { candidates, leftOut } = await addPictureDescribedBackgrounds(
            db,
            buildBackgroundAgentCandidates({ library, gallery: galleryCandidates, chatMetadata: chatMeta }),
            agentSignal,
          );
          agentContext.memory._availableBackgrounds = candidates;
          agentContext.memory._unlabelledBackgroundsLeftOut = leftOut.length;
          agentContext.memory._currentBackground = backgroundAgentHandleFor(
            agentContext.memory._currentBackground as string | null | undefined,
            candidates,
          );
          if (leftOut.length > 0) {
            logger.info(
              "[background-agent] %d library background(s) left out: no tags and a file name that says nothing (%s)",
              leftOut.length,
              leftOut.slice(0, 5).join(", "),
            );
          }
        }

        if (
          resolvedAgents.some((agent) => agent.type === "illustrator") &&
          illustratorBackgroundGenerationEnabled(chatMode, chatMeta)
        ) {
          agentContext.memory._illustratorBackgroundGenerationEnabled = true;
          // Raw value for the Illustrator; _currentBackground stays the Background agent's handle.
          agentContext.memory._illustratorCurrentBackground = currentBackground;
        }

        const spotifyMusicAgents = resolvedAgents.filter(
          (agent) =>
            agent.type === "spotify" &&
            agent.settings?.musicProvider !== "youtube" &&
            agent.settings?.musicPlayerSource !== "youtube" &&
            agent.settings?.musicProvider !== "custom" &&
            agent.settings?.musicPlayerSource !== "custom" &&
            !isPackageMusicProvider(agent.settings?.musicProvider) &&
            !isPackageMusicProvider(agent.settings?.musicPlayerSource),
        );
        if (spotifyMusicAgents.length > 0) {
          agentContext.memory._spotifyDjConstraints = buildSpotifyDjConstraints({ chatMode, chatMeta });
        }

        // If the haptic agent is enabled, inject connected device info (names + capabilities) into context
        if (resolvedAgents.some((a) => a.type === "haptic")) {
          try {
            const { hapticService } = await import("../haptic/buttplug-service.js");
            const hapticSettings = getChatHapticSettings(chatMeta);
            agentContext.memory._hapticSettings = formatHapticSettingsForPrompt(hapticSettings);
            if (!hapticService.connected) {
              try {
                await hapticService.connect(getChatHapticIntifaceUrl(chatMeta));
              } catch {
                logger.warn("[haptic] Auto-connect to Intiface Central failed — is the server running?");
              }
            }
            if (hapticService.connected && hapticService.devices.length > 0) {
              agentContext.memory._connectedDevices = hapticService.devices.map((d) => ({
                name: d.name,
                type: d.type,
                index: d.index,
                capabilities: d.capabilities,
              }));
              logger.debug(`[haptic] Injected ${hapticService.devices.length} device(s) into agent context`);
            } else if (!hapticService.connected) {
              logger.warn("[haptic] Agent enabled but Intiface Central is not connected — skipping device injection");
            } else {
              logger.warn("[haptic] Agent enabled and connected, but no devices found — did you scan for devices?");
            }
          } catch (err) {
            logger.error(err, "[haptic] Failed to inject device info");
          }
        }

        // If the CYOA agent is enabled, inject previous choices for anti-repetition
        if (resolvedAgents.some((a) => a.type === "cyoa")) {
          const lastAssistantMsg = chatMessages.filter((m: any) => m.role === "assistant").at(-1);
          if (lastAssistantMsg) {
            const lastExtra = parseExtra((lastAssistantMsg as any).extra);
            if (lastExtra.cyoaChoices) {
              agentContext.memory._lastCyoaChoices = lastExtra.cyoaChoices;
            }
          }
        }

        // If the knowledge-retrieval agent is enabled, load lorebook + file source material
        const knowledgeRetrievalAgent = resolvedAgents.find((a) => a.type === "knowledge-retrieval");
        if (knowledgeRetrievalAgent) {
          const materialParts: string[] = [];

          // Load lorebook entries
          try {
            const { sourceLorebookIds: rawSourceIds, source } = resolveKnowledgeSourceLorebookIds({
              settings: knowledgeRetrievalAgent.settings,
              chatActiveLorebookIds: chatActiveLorebookIds,
            });
            const sourceIds = await filterChatActiveLorebookSourceIdsForPrompt(rawSourceIds, source);
            if (sourceIds.length > 0) {
              // #9999: as the active swipes read it, like the prompt.
              const entries = await lorebooksStore.withActiveSwipes(
                await lorebooksStore.listEntriesByLorebooks(sourceIds),
                loreSwipeOverride,
              );
              const activeEntries = entries.filter((e: any) => e.enabled !== false);
              if (activeEntries.length > 0) {
                const formatted = activeEntries
                  .map((e: any) => {
                    const header = e.name || e.keys?.join(", ") || "Entry";
                    return `## ${header}\n${e.content}`;
                  })
                  .join("\n\n");
                materialParts.push(formatted);
              }
            }
          } catch {
            /* non-critical */
          }

          // Load uploaded file sources
          try {
            const sourceFileIds = (knowledgeRetrievalAgent.settings.sourceFileIds as string[]) ?? [];
            // "Search files by page": only the pages closest to the latest messages, not every file whole. A file
            // still getting ready goes whole this once.
            let wholeFileIds = sourceFileIds;
            // A regeneration reuses the cached Knowledge Retrieval result (shouldRunKR), so no pages are searched.
            if (
              sourceFileIds.length > 0 &&
              knowledgeRetrievalAgent.settings.searchFilesByPage === true &&
              !input.regenerateMessageId
            ) {
              // A search that fails (embedding model gone, say) leaves every file to go whole, as with the switch off.
              try {
                const files: FilePageSource[] = [];
                for (const fileId of sourceFileIds) {
                  const file = await getFilePageSource(fileId);
                  if (file) files.push(file);
                }
                const query = sliceTextToLength(
                  agentContext.recentMessages
                    .slice(-4)
                    .map((message) => message.content)
                    .join("\n"),
                  4000,
                  true,
                );
                // A model on record as refusing pictures gets none, and so no page that is only a picture: those
                // are left out of the search, so they take no place from a page with words.
                const refusesPictures = writerRejectsPictures(
                  writerVisionKey(knowledgeRetrievalAgent.connectionId, knowledgeRetrievalAgent.model),
                );
                // Twice as many as are sent, so a page without text whose picture is not sent leaves room for the next.
                const found = await searchFilePages({
                  files,
                  query,
                  embedder: await resolveFilePageEmbedder(db),
                  topK: FILE_PAGES_TO_SEND * 2,
                  textOnly: refusesPictures,
                  signal: agentSignal,
                });
                const { pages: sentPages, pictures } = await choosePagesToSend(
                  found.pages,
                  refusesPictures ? { pictureLimit: 0 } : {},
                );
                for (const page of sentPages) {
                  const where = page.kind === "page" ? `page ${page.page}` : `section ${page.page}`;
                  materialParts.push(
                    `## File: ${page.name}, ${where}\n${page.text || "(This page has no text; see its picture.)"}`,
                  );
                }
                if (pictures.length > 0) {
                  agentContext.memory[KNOWLEDGE_PAGE_PICTURES_MEMORY_KEY] = {
                    instruction:
                      "These are pages from the source files whose text is missing or incomplete. Read them as source material.",
                    pictures,
                  };
                }
                wholeFileIds = found.notReady.map((file) => file.id);
                logger.debug(
                  "[knowledge-pages] Sent %d page(s) (%d as pictures); %d file(s) not searchable yet",
                  sentPages.length,
                  pictures.length,
                  wholeFileIds.length,
                );
              } catch (error) {
                if (agentSignal?.aborted) throw error;
                logger.warn(error, "[knowledge-pages] Page search failed; sending the files whole");
                wholeFileIds = sourceFileIds;
              }
            }
            if (wholeFileIds.length > 0) {
              for (const fileId of wholeFileIds) {
                try {
                  const sourceInfo = await getSourceFilePath(fileId);
                  if (!sourceInfo) continue;
                  const { filePath, originalName, size, uploadedAt } = sourceInfo;
                  const text = await extractFileText(filePath, fileId, { size, uploadedAt });
                  if (text.trim()) {
                    materialParts.push(`## File: ${originalName}\n${text}`);
                  }
                } catch {
                  /* skip unreadable or missing files */
                }
              }
            }
          } catch {
            /* non-critical */
          }

          if (materialParts.length > 0) {
            agentContext.memory._knowledgeRetrievalMaterial = materialParts.join("\n\n");
          }
        }

        // If the knowledge-router agent is enabled, load candidate lorebook entries
        // for routing. The router picks IDs from this list and the selected entries
        // are injected verbatim — no per-entry summarization pass.
        const knowledgeRouterAgent = resolvedAgents.find((a) => a.type === "knowledge-router");
        const promptCharacterIdSet = new Set(promptCharacterIds);
        const knowledgeRouterActiveCharacterTags = Array.from(
          new Set(
            charInfo
              .filter((character) => promptCharacterIdSet.has(character.id))
              .flatMap((character) => character.tags),
          ),
        );
        let knowledgeRouterEntries: LorebookEntry[] = [];
        let knowledgeRouterActivatedEntries: LorebookEntry[] = [];
        let knowledgeRouterKeywordScanEntries: LorebookEntry[] = [];
        if (knowledgeRouterAgent) {
          try {
            // Keeper can finish a write while the prompt is being built. Read the books and entries together.
            const activeEntries = await lorebooksStore.listActiveEntries(lorebookScopeFilters, activeEntriesRead);
            // Keeper links its books to the chat without pinning them. Other automatic sources stay out of Router.
            const keeperIds = (activeEntriesRead.books ?? [])
              .filter((book) => book.chatId === input.chatId && book.sourceAgentId === "lorebook-keeper")
              .map((book) => book.id);
            const { sourceLorebookIds, source } = resolveKnowledgeSourceLorebookIds({
              settings: knowledgeRouterAgent.settings,
              chatActiveLorebookIds: [...chatActiveLorebookIds, ...keeperIds],
            });
            if (sourceLorebookIds.length > 0) {
              // The prompt read already applied chat exclusions, room access and disabled folders.
              const sourceIds = new Set(sourceLorebookIds);
              const candidates =
                source === "manual"
                  ? ((await lorebooksStore.listEntriesByLorebooks(sourceLorebookIds)) as LorebookEntry[])
                  : (activeEntries as LorebookEntry[]).filter((entry) => sourceIds.has(entry.lorebookId));
              // #9999: read the same swipe as the prompt, including the previous text of a rewritten entry.
              const entries = await lorebooksStore.withActiveSwipes(candidates, loreSwipeOverride);
              // Honor per-chat entry state overrides — a user can disable an entry for
              // this chat without touching the global lorebook, and ephemeral entries
              // carry per-chat countdown state. Mirrors the projection the standard
              // lorebook activation pipeline does in services/lorebook/index.ts.
              const entryStateOverrides = (await lorebookTurn.read(chatMeta)).entryStateOverrides ?? {};
              // Skip:
              //   - Disabled entries (off-limits, by global flag or per-chat override).
              //   - Chat-active constant entries, which are already injected by the standard lorebook path.
              //   - Exhausted ephemeral entries (countdown reached 0 in this chat).
              //   - Entries excluded by character/tag/generation-trigger filters.
              knowledgeRouterEntries = entries
                .filter((e: LorebookEntry) => {
                  if (source === "chat_active" && e.constant === true) return false;
                  const ov = entryStateOverrides[e.id];
                  const isEnabled = e.enabled !== false && ov?.enabled !== false;
                  if (!isEnabled) return false;
                  // Project the ephemeral override here so the exhaustion check uses
                  // the per-chat remaining count, not the stale global default.
                  const effectiveEphemeral = ov?.ephemeral !== undefined ? ov.ephemeral : e.ephemeral;
                  if (effectiveEphemeral === 0) return false;
                  if (
                    !lorebookEntryPassesContextFilters(e, {
                      activeCharacterIds: promptCharacterIds,
                      activeCharacterTags: knowledgeRouterActiveCharacterTags,
                      generationTriggers: lorebookGenerationTriggers,
                    })
                  ) {
                    return false;
                  }
                  return true;
                })
                .map((e: LorebookEntry) => {
                  const ov = entryStateOverrides[e.id];
                  return ov?.ephemeral !== undefined ? { ...e, ephemeral: ov.ephemeral } : e;
                });
              knowledgeRouterActivatedEntries = knowledgeRouterEntries.filter((entry) =>
                knowledgeRouterActivatedLorebookEntryIds.has(entry.id),
              );
              knowledgeRouterKeywordScanEntries = knowledgeRouterActivationPassCompleted
                ? knowledgeRouterEntries.filter(
                    (entry) =>
                      !knowledgeRouterActivatedLorebookEntryIds.has(entry.id) &&
                      !knowledgeRouterExcludedLorebookEntryIds.has(entry.id),
                  )
                : knowledgeRouterEntries;
            }
          } catch (err) {
            // Non-critical: the router simply skips this turn if loading fails. Log
            // so the failure is diagnosable instead of looking like "no matches found".
            logger.warn(err, "[knowledge-router] failed to load source lorebook entries");
          }
        }

        // Tracker data Injection
        // The Card Evolution Auditor proposes user-facing character-card edits,
        // so gate it by message cadence instead of auditing every turn.
        if (resolvedAgents.some((a) => a.type === "card-evolution-auditor")) {
          const ceaAgent = resolvedAgents.find((a) => a.type === "card-evolution-auditor")!;
          if (
            agentRunsWithSummaries("card-evolution-auditor", chatMeta, chatMode)
              ? !summaryAgentsRunThisTurn
              : await shouldSkipAgentByMessageInterval({
                  agentsStore,
                  chatId: input.chatId,
                  agentType: "card-evolution-auditor",
                  settings: ceaAgent.settings,
                  fallbackInterval:
                    (getDefaultBuiltInAgentSettings("card-evolution-auditor").runInterval as number) ?? 8,
                  messages: allChatMessages,
                  countUpcomingAssistantMessage: createsAssistantMessage,
                })
          ) {
            resolvedAgents.splice(resolvedAgents.indexOf(ceaAgent), 1);
          }
        }

        // About Me Keeper runs on its own cadence (default every 8 messages).
        if (resolvedAgents.some((a) => a.type === "about-me-keeper")) {
          const amkAgent = resolvedAgents.find((a) => a.type === "about-me-keeper")!;
          if (
            await shouldSkipAgentByMessageInterval({
              agentsStore,
              chatId: input.chatId,
              agentType: "about-me-keeper",
              settings: amkAgent.settings,
              fallbackInterval: (getDefaultBuiltInAgentSettings("about-me-keeper").runInterval as number) ?? 8,
              messages: allChatMessages,
              countUpcomingAssistantMessage: createsAssistantMessage,
            })
          ) {
            resolvedAgents.splice(resolvedAgents.indexOf(amkAgent), 1);
          }
        }

        injectCommittedTrackerContext({
          messages: finalMessages,
          chatEnableAgents,
          ...shownTrackers,
          latestGameState,
          beholderState: latestBeholderState,
          chatMetadata: chatMeta,
          wrapFormat,
          characterFieldsOff,
          personaStatBars,
          readPersonaStatEffect: personaStatEffectReader(resolvePersonaPromptMacros),
          presentRange: activeChatSummarySource.layout?.presentRange,
          placeSection: (agentType, content) => {
            const tokens = runtimeAgentSectionTokens.get(agentType);
            return !!tokens && replaceRuntimeAgentSection(finalMessages, tokens, content);
          },
          dedupeLastMessageWrappers,
          findTrackerContextInsertIndex,
        });

        const agentEventResolvedAgents =
          directorSecretPlotAgent && !resolvedAgents.some((agent) => agent.type === "director")
            ? [...resolvedAgents, directorSecretPlotAgent]
            : resolvedAgents;
        const requireAgentWriteApproval = agentWriteApprovalRequired(chatMeta);
        const customLorebookReadBehindTargets = new Map<
          string,
          { context: AgentContext; messageId: string; swipeIndex: number }
        >();
        let lorebookKeeperProcessedMessageRef: SourceMessageRef | null = null;
        const getLorebookSourceMessageRefs = (agent: { id: string; type: string }): SourceMessageRef[] => {
          const historical = customLorebookReadBehindTargets.get(agent.id);
          if (historical) return [{ id: historical.messageId, swipeIndex: historical.swipeIndex }];
          if (agent.type === "lorebook-keeper" && lorebookKeeperProcessedMessageRef)
            return [lorebookKeeperProcessedMessageRef];
          // #9999: a regenerated reply's new swipe counts from when it is saved (the override switches to it there).
          const regeneratedSwipe = input.regenerateMessageId
            ? (loreSwipeOverride?.get(input.regenerateMessageId) ?? -1)
            : -1;
          return [
            ...(currentTurnUserMessageId ? [{ id: currentTurnUserMessageId, swipeIndex: null }] : []),
            ...(currentIterationSavedMsg?.id
              ? [{ id: currentIterationSavedMsg.id, swipeIndex: lastSavedSwipeIndex ?? 0 }]
              : regeneratedSwipe >= 0
                ? [{ id: input.regenerateMessageId!, swipeIndex: regeneratedSwipe }]
                : []),
          ];
        };
        const markLorebookResultForApproval = (result: AgentResult): AgentResult => {
          const sourceMessageRefs = getLorebookSourceMessageRefs({ id: result.agentId, type: result.agentType });
          if (result.type === "lorebook_update" && isAgentWriteApprovalEnvelope(result.data)) {
            return {
              ...result,
              data: stampLorebookWriteApprovalSource(result.data, result.agentId, sourceMessageRefs),
            };
          }
          if (
            !requireAgentWriteApproval ||
            !result.success ||
            result.type !== "lorebook_update" ||
            !result.data ||
            typeof result.data !== "object" ||
            isAgentWriteApprovalEnvelope(result.data)
          ) {
            return result;
          }

          const lkData = result.data as Record<string, unknown>;
          const updates = Array.isArray(lkData.updates)
            ? lkData.updates.filter((update): update is Record<string, unknown> => {
                return !!update && typeof update === "object" && !Array.isArray(update);
              })
            : [];
          if (updates.length === 0) return result;

          const resultAgent = findResultAgent(result, resolvedAgents);
          const isBuiltInLorebookAgent = builtInAgentTypes.has(result.agentType);
          const customCanEditLorebooks =
            isBuiltInLorebookAgent ||
            (resultAgent ? customAgentHasCapability(resultAgent.settings, "edit_lorebooks") : false);
          const customCanCreateLorebooks =
            isBuiltInLorebookAgent ||
            (resultAgent ? customAgentHasCapability(resultAgent.settings, "create_lorebooks") : false);
          if (!customCanEditLorebooks && !customCanCreateLorebooks) return result;

          const customWritableLorebookIds =
            !isBuiltInLorebookAgent && resultAgent
              ? resolveCustomWritableLorebookIds(resultAgent.settings)
              : agentContext.writableLorebookIds;
          const writableLorebookIds = customCanEditLorebooks ? customWritableLorebookIds : null;
          const preferredTargetLorebookId =
            !isBuiltInLorebookAgent && resultAgent
              ? (writableLorebookIds?.[0] ?? null)
              : typeof agentContext.memory._lorebookKeeperTargetLorebookId === "string"
                ? (agentContext.memory._lorebookKeeperTargetLorebookId as string)
                : null;
          if (!customCanCreateLorebooks && !preferredTargetLorebookId && !writableLorebookIds?.length) {
            return result;
          }

          const agentName = resultAgent?.name ?? result.agentType;
          const existingEntries =
            isBuiltInLorebookAgent && Array.isArray(agentContext.memory._existingLorebookEntries)
              ? (agentContext.memory._existingLorebookEntries as Array<{
                  name?: string | null;
                  content?: string | null;
                }>)
              : undefined;
          return {
            ...result,
            data: {
              ...lkData,
              requiresApproval: true,
              approval: buildLorebookWriteApprovalProposal({
                chatId: input.chatId,
                agentType: result.agentType,
                agentName,
                updates,
                preferredTargetLorebookId,
                writableLorebookIds,
                allowTargetRouting:
                  !isBuiltInLorebookAgent || agentContext.memory._lorebookKeeperTargetIsExplicit !== true,
                writableLorebooks: Array.isArray(agentContext.memory._writableLorebooks)
                  ? (agentContext.memory._writableLorebooks as Array<{ id: string; name: string }>)
                  : undefined,
                writerOrder:
                  resultAgent?.isCustomAgent === true
                    ? parseLorebookWriterOrder(resultAgent.settings.newLorebookEntryOrder)
                    : undefined,
                lorebookNamingScheme: getLorebookNamingScheme(resultAgent?.settings),
                worldName: agentContext.characters[0]?.world ?? chat.name,
                existingEntries,
                sourceAgentId: result.agentId,
                sourceMessageRefs,
              }),
            },
          };
        };
        const { sendAgentEvent: sendRawAgentEvent, sendAgentResultEvent: sendRawAgentResultEvent } =
          createAgentEventDispatcher({
            resolvedAgents: agentEventResolvedAgents,
            sendEvent: (payload) => sendSseEvent(reply, payload),
            getOwnership: (result) => {
              const historicalTarget = customLorebookReadBehindTargets.get(result.agentId);
              return {
                chatId: input.chatId,
                messageId:
                  historicalTarget?.messageId ?? (typeof lastSavedMsg?.id === "string" ? lastSavedMsg.id : null),
                swipeIndex: historicalTarget?.swipeIndex ?? lastSavedSwipeIndex,
                generationId,
              };
            },
          });
        // The Background agent answers with a handle; the chat stores a file name or a gallery URL.
        // Resolved in place before the result goes out, so the client shows what the server keeps.
        const resolveBackgroundAgentResult = (result: AgentResult) => {
          if (!result.success || result.type !== "background_change") return;
          if (!result.data || typeof result.data !== "object") return;
          const candidates = agentContext.memory._availableBackgrounds as BackgroundAgentCandidate[] | undefined;
          if (!candidates) return;
          const data = result.data as { chosen?: unknown; reason?: unknown };
          if (typeof data.chosen !== "string" || !data.chosen.trim()) return;
          if (backgroundAgentStoredValues(candidates).has(data.chosen)) return;
          const handle = data.chosen;
          data.chosen = resolveBackgroundAgentChoice(handle, candidates);
          if (!data.chosen)
            logger.warn('[background-agent] "%s" is not one of the listed backgrounds; ignored', handle);
        };
        const sendAgentEvent = (result: AgentResult, options?: { finalized?: boolean }) => {
          resolveBackgroundAgentResult(result);
          const nextResult = markLorebookResultForApproval(result);
          if (!customAgentCanEmitResult(nextResult, resolvedAgents, builtInAgentTypes)) return;
          sendRawAgentEvent(nextResult, options);
        };
        const sendAgentResultEvent = (result: AgentResult) => {
          resolveBackgroundAgentResult(result);
          const nextResult = markLorebookResultForApproval(result);
          if (!customAgentCanEmitResult(nextResult, resolvedAgents, builtInAgentTypes)) return;
          sendRawAgentResultEvent(nextResult);
        };
        const deferredParallelAgentEvents: Array<{ result: AgentResult; options?: { finalized?: boolean } }> = [];
        let deferParallelAgentEvents = false;
        let parallelAgentStartPending = false;
        const sendAgentEventAfterMainStream = (result: AgentResult, options?: { finalized?: boolean }) => {
          if (shouldDeferCapabilityAgentResult(result.agentType, options?.finalized)) return;
          if (deferParallelAgentEvents) {
            deferredParallelAgentEvents.push({ result, options });
            return;
          }
          sendAgentEvent(result, options);
        };
        const flushDeferredParallelAgentEvents = () => {
          if (parallelAgentStartPending) {
            sendSseEvent(reply, { type: "agent_start", data: { phase: "parallel" } });
            parallelAgentStartPending = false;
          }
          if (deferredParallelAgentEvents.length === 0) return;
          const events = deferredParallelAgentEvents.splice(0);
          for (const event of events) {
            sendAgentEventAfterMainStream(event.result, event.options);
          }
        };

        for (const warning of agentConnectionWarnings) {
          sendSseEvent(reply, { type: "agent_warning", data: warning });
        }

        // Create the pipeline (exclude text rewrite agents — they run last,
        // after all other post-processing agents have produced their context).
        const allTextRewriteAgents = resolvedAgents.filter(
          (a) => a.phase === "post_processing" && resolveAgentResultType(a) === "text_rewrite",
        );
        // A defined intro (1.339) stays exactly as set: no agent rewrites it; its Game tags still run.
        const textRewriteAgents = definedIntro?.mode === "defined" ? [] : allTextRewriteAgents;
        const textRewriteRunAgents = mergePairedBuiltInRewriteAgents(textRewriteAgents);
        const textRewritePendingState = getTextRewritePendingState(textRewriteAgents);
        const holdForTextRewrite = shouldHoldForTextRewrite(textRewriteAgents);
        const textRewriteAgentIds = new Set(allTextRewriteAgents.map((a) => a.id));
        let lorebookKeeperAgent = resolvedAgents.find((a) => a.type === "lorebook-keeper") ?? null;
        let pipelineAgents = resolvedAgents.filter(
          (a) =>
            !textRewriteAgentIds.has(a.id) &&
            a.type !== "lorebook-keeper" &&
            (a.type === "illustrator"
              ? !skipAutomaticIllustrator
              : !roleplayCommandAgentIds.has(a.type) || (a.type === "combat" && chatMeta.encounterActive === true)),
        );
        const attachLorebooksToTrackers = chatMode === "roleplay" && chatMeta.attachLorebooksToTrackers === true;

        // Manual tracker agents are stripped from the automatic pipeline — the
        // user will trigger them manually via retry-agents.
        if (manualTrackers || Object.keys(manualTrackerAgentTypes).length > 0) {
          pipelineAgents = pipelineAgents.filter(
            (a) => !trackerAgentTypes.has(a.type) || (!manualTrackers && manualTrackerAgentTypes[a.type] !== true),
          );
        }

        // Echo Chamber should only fire on fresh user messages, not swipes/regenerates/continues.
        if (input.regenerateMessageId || input.continueMessageId) {
          pipelineAgents = pipelineAgents.filter((a) => a.type !== "echo-chamber");
        }

        // Combat agent only needs to run when an encounter is active.
        // If the last combat result stored encounterActive = false, skip it.
        if (chatMeta.encounterActive === false) {
          pipelineAgents = pipelineAgents.filter((a) => a.type !== "combat");
        }

        const gameToolConnection = gameToolConnectionId ? await connections.getWithKey(gameToolConnectionId) : null;
        if (
          gameToolConnectionId &&
          (!gameToolConnection?.model || !supportsNativeToolCalls(gameToolConnection.provider))
        ) {
          throw new Error(
            "The selected Game tool connection is unavailable or does not support native tools. Choose another tool connection in Chat settings.",
          );
        }
        const {
          enableChatTools,
          toolsAttached,
          chatResolvedToolNames,
          toolDefs,
          baseToolExecutionContext,
          updateChatMetadataForTools,
          finalizeLorebookWrites,
          applyHeldLorebookWrites,
        } = await resolveGenerationTools({
          requestBody: input as Record<string, unknown>,
          // A message-box draft runs no tools, so nothing changes before it is sent.
          nativeToolsAvailable:
            !input.impersonateDraft && supportsNativeToolCalls((gameToolConnection ?? conn).provider),
          lorebookEmbeddingOptions: { embeddingSource: memoryRecallEmbeddingSource, signal: generationSignal },
          chatId: input.chatId,
          chatMetadata: chatMeta,
          chats,
          agentsStore,
          customToolsStore,
          lorebooksStore,
          resolvedAgents,
          enabledConfigs,
          promptCharacterIds,
          lorebookCharacterIds: withIdentityLorebookScope(promptCharacterIds),
          personaId,
          activeLorebookIds: chatActiveLorebookIds,
          excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
          excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
          gameSpotifyMusicEnabled,
          agentContext,
          responderInput: responderToolInput,
          getLorebookSourceMessageRefs,
          swipeOverride: loreSwipeOverride,
          emitMetadataPatch: (patch) => sendSseEvent(reply, { type: "metadata_patch", data: patch }),
          // Game mode rolls its dice for real. This does not turn the chat's tool toggle on —
          // only roll_dice is attached, and everything keyed on enableChatTools stays quiet.
          // Impersonation writes the player's own line rather than GM narration, so it is left
          // out: there is nothing for the GM to resolve and no turn for the card to belong to.
          //
          // One-request dice withdraws this default (#6215): see
          // `gameDiceToolAutoAttached` above, which the format reminder reads from too.
          autoAttachToolNames: gameDiceToolAutoAttached ? GAME_MODE_AUTO_ATTACH_TOOL_NAMES : [],
        });
        // #9999: the regenerate saved `savedMsg`'s new swipe. Lore reads take it from here on, agents still working for
        // the swipe it replaced stop (they would write that swipe's lore after this request's agents wrote the new
        // one's), and the lore writes held for it are written under it. A regenerate that stops, fails or is refused
        // before this point cancels nothing and writes none of them.
        const regeneratedSwipeSaved = async (savedMsg: { id?: unknown } | null | undefined, swipeIndex: unknown) => {
          const messageId = input.regenerateMessageId;
          if (!loreSwipeOverride || !messageId || savedMsg?.id !== messageId || typeof swipeIndex !== "number") return;
          loreSwipeOverride.set(messageId, swipeIndex);
          for (const run of activeAgentRuns.get(input.chatId) ?? []) {
            if (run.messageId !== messageId) continue;
            logger.info(
              "[agents] Cancelling work for %s:%d, replaced by its regenerate",
              messageId,
              run.swipeIndex ?? 0,
            );
            run.abortController.abort();
          }
          await applyHeldLorebookWrites();
        };
        const eligiblePipelineAgents: typeof pipelineAgents = [];
        for (const agent of pipelineAgents) {
          const readBehindMessages = getCustomLorebookReadBehindMessages(agent.settings);
          const usesCustomLorebookReadBehind = customAgentUsesLorebookReadBehind(agent);
          if (!usesCustomLorebookReadBehind) {
            eligiblePipelineAgents.push(agent);
            continue;
          }

          const target = getLorebookKeeperAutomaticTarget(lorebookKeeperMessages, readBehindMessages);
          if (!target) continue;
          const context = buildHistoricalLorebookKeeperContext(agentContext, lorebookKeeperMessages, target.id);
          if (!context) continue;
          const runKey = customLorebookReadBehindRunKey(input.chatId, agent.id, target.id);
          if (!tryClaimCustomLorebookReadBehindRun(activeCustomLorebookReadBehindRuns, runKey)) {
            logger.debug(
              "[agents] Skipping custom lorebook read-behind agent %s for in-flight message %s",
              agent.type,
              target.id,
            );
            continue;
          }
          customLorebookReadBehindRunKeys.add(runKey);
          if (await agentsStore.hasSuccessfulRunForMessage(agent.id, input.chatId, target.id)) {
            activeCustomLorebookReadBehindRuns.delete(runKey);
            customLorebookReadBehindRunKeys.delete(runKey);
            logger.debug(
              "[agents] Skipping custom lorebook read-behind agent %s for already processed message %s",
              agent.type,
              target.id,
            );
            continue;
          }
          agent.batchContextKey = `message:${target.id}`;
          customLorebookReadBehindTargets.set(agent.id, {
            context,
            messageId: target.id,
            swipeIndex: typeof target.activeSwipeIndex === "number" ? target.activeSwipeIndex : 0,
          });
          eligiblePipelineAgents.push(agent);
        }
        pipelineAgents = eligiblePipelineAgents;
        if (chatMode === "roleplay") {
          for (const agent of pipelineAgents) {
            if (!trackerAgentTypes.has(agent.type)) continue;
            agent.batchContextKey = appendTrackerLorebookBatchContextKey(
              agent.batchContextKey,
              attachLorebooksToTrackers,
            );
          }
        }
        const appendLocalEndpointTools = (messages: typeof finalMessages, definitions: typeof toolDefs) => {
          if (!toolsAttached || !definitions?.length || conn.treatAsLocalEndpoint !== "true") return;
          const toolLines = definitions.map(
            (tool) =>
              `- ${tool.function.name}: ${tool.function.description}\n  Parameters: ${JSON.stringify(tool.function.parameters)}`,
          );
          appendToFirstSystemMessage(
            messages,
            `<available_functions>\nYou may call the following functions when appropriate. To invoke a function, include a tool_call block in your response:\n<tool_call>{"name": "function_name", "arguments": {"param_name": param_value}}</tool_call>\n\nAvailable functions:\n${toolLines.join("\n")}\n</available_functions>`,
          );
        };
        if (chatMode !== "roleplay" && !gameToolConnection) appendLocalEndpointTools(finalMessages, toolDefs);
        // Pre-generation prompt-patch agents read the assembled prompt here; this is overwritten
        // with the fitted provider prompt before each main model call.
        agentContext.memory._mainPromptPreview = promptPreviewForAgents(
          roleplayAgentPrompt(sharedPromptForAgents(finalMessages), roleplayTimeline, agentWhisperNames),
        );
        // Writer reference pictures (experiment, V-102 Fallback A): when the image connection drops reference
        // pictures, the Illustrator's prompt writer sees them instead. [illustrate: characters="…"] names its cards
        // up front; an automatic run takes the active cast, since the writer is what decides who is in the scene.
        // What the image model gets itself is named to the writer instead, so it leaves those looks out (#11992).
        const illustratorPictureMemoryFor = async (
          agent: AgentExecConfig,
          context: AgentContext,
          imageConnection: Parameters<typeof collectIllustratorPictureMemory>[0]["imageConnection"],
        ): Promise<Record<string, unknown>> => {
          const writerConnection = agent.connectionId ? await connections.getById(agent.connectionId) : conn;
          return collectIllustratorPictureMemory({
            agentSettings: agent.settings,
            chatMeta,
            imageConnection,
            connections,
            writer: {
              visionKey: writerVisionKey(agent.connectionId, (agent as { model?: string }).model ?? ""),
              connectionId: agent.connectionId ?? connId ?? "",
              imageInput: (writerConnection as { imageInput?: string | null } | null)?.imageInput,
            },
            namedCards: readWriterReferenceNames(context.memory),
            mapsLocation: !!context.currentLocation,
            describesClip: offeredClipSkipsPicture(context.memory._generatedVideos, chatMeta),
            cast: illustratorCast(),
            lorebookImageEntries: async () => lorebookPromptScanResult?.imageEntries,
            references: {
              charactersStore: chars,
              chatScope:
                requestChatMode === "roleplay"
                  ? { chatId: input.chatId, characterIds: allCharacterIds, getById: chars.getById }
                  : undefined,
              characterGallery,
              personaGallery,
            },
          });
        };
        const resolveAgentContext = async (agent: AgentExecConfig, context: AgentContext): Promise<AgentContext> => {
          const resolvedContext = customLorebookReadBehindTargets.get(agent.id)?.context ?? context;
          const trackerContext = applyTrackerLorebookContextPolicy({
            context: agent.phase === "pre_generation" ? preGenerationContext(resolvedContext) : resolvedContext,
            chatMode,
            isTracker: trackerAgentTypes.has(agent.type),
            attachLorebooksToTrackers,
          });
          const isImagePromptAgent =
            agent.type === "illustrator" ||
            (agent.isCustomAgent === true && customAgentHasCapability(agent.settings, "trigger_image_generation"));
          if (!isImagePromptAgent) return trackerContext;

          const memory = { ...trackerContext.memory };
          delete memory._imagePromptInstructions;
          const imageConnectionId =
            agent.type === "illustrator"
              ? resolveIllustratorImageConnectionId(chatMode, chatMeta, agent.settings.imageConnectionId)
              : typeof agent.settings.imageConnectionId === "string"
                ? agent.settings.imageConnectionId.trim()
                : "";
          let imageConnection = imageConnectionId ? await connections.getWithKey(imageConnectionId) : null;
          imageConnection ??= await connections.getDefaultForImageGeneration();
          const writesFor =
            imageConnection &&
            (await resolveWriterImageConnection({
              connections,
              imageConnection,
              chatMeta,
              agentSettings: agent.settings,
              usesChatSettings: agent.type === "illustrator",
            }));
          const imagePromptInstructions = resolveImagePromptWriterInstructions(writesFor);
          if (imagePromptInstructions) memory._imagePromptInstructions = imagePromptInstructions;
          // Offer the generateVideo/videoPrompt fields, guided by the video connection's instructions.
          delete memory._generatedVideos;
          // Offered only once the Video run interval has passed, counted over the whole chat as the check before making
          // the clip is, not the trimmed context. Re-runs from a message are asked for, so they are not gated.
          const videoOffer = automaticVideoAllowed(
            allChatMessages.filter((message) => message.id !== input.regenerateMessageId),
            chatMeta,
            await loadVideoRunInterval(agentsStore, chatMeta),
            true,
            input.regenerateMessageId,
          )
            ? await resolveIllustratorVideoOffer(chatMode, chatMeta, connections)
            : null;
          if (videoOffer) memory._generatedVideos = videoOffer;
          if (agent.type !== "illustrator" || !imageConnection) {
            delete memory[WRITER_REFERENCE_MEMORY_KEY];
            delete memory[IMAGE_MODEL_PICTURES_MEMORY_KEY];
          } else if (!memory[WRITER_REFERENCE_MEMORY_KEY] && !memory[IMAGE_MODEL_PICTURES_MEMORY_KEY]) {
            // A group resolves its first agent's context twice; the pictures are read once.
            Object.assign(
              memory,
              await illustratorPictureMemoryFor(agent, { ...trackerContext, memory }, imageConnection),
            );
          }
          return { ...trackerContext, memory };
        };
        // Decision statements in agent prompt templates (#6569), planned from the agents
        // that will actually run, with the templates they run with, once activation,
        // cadence and named-template choices have settled. Planned together with the
        // prompt's statements, which this turn has already answered, so only new ones are
        // asked and the per-turn limit covers both. Post-processing agents are asked
        // after the reply.
        // The agent executor sees only its own copy of the chat variables. A preset variable
        // with the same name must not change the question used to look up an agent's answer.
        const agentDecisionGroup = (texts: string[], variables: Record<string, string>) => {
          const ctx = agentShapedDecisionContext(
            { ...promptMacroContext, variables: {}, localVariables: { ...variables } },
            agentContext.trackerMacroData,
          );
          return { texts, ctx, reachable: reachableDecisionStatements(texts, ctx) };
        };
        // Keep the shared scan limit and agent order, but interpolate each question with
        // the variables its agent will see when looking up the answer.
        const preReplyAgentDecisionTexts: string[] = [];
        const preReplyAgentDecisionGroups = [];
        for (const agent of pipelineAgents) {
          if (agent.phase === "post_processing") continue;
          const start = preReplyAgentDecisionTexts.length;
          collectDecisionTexts(
            [effectiveAgentPromptTemplate(agent), agent.settings, agentTrackingNotes(agent.type, agentContext)],
            preReplyAgentDecisionTexts,
            1,
          );
          if (start === preReplyAgentDecisionTexts.length) continue;
          const texts = preReplyAgentDecisionTexts.slice(start);
          preReplyAgentDecisionGroups.push(
            agentDecisionGroup(texts, agent.phase === "pre_generation" ? preGenerationVariables : chatMacroVariables),
          );
        }
        if (preReplyAgentDecisionGroups.length > 0) {
          const agentDecisions = await answerDecisionPlan(
            planPromptDecisions(
              [
                { texts: promptDecisionTexts, ctx: promptMacroContext, reachable: promptDecisionReachable },
                ...preReplyAgentDecisionGroups,
              ],
              promptDecisionLimit,
              { held: heldDecisions },
            ),
            decisionMessages(),
            preReplyDecisionTurnId,
          );
          if (agentDecisions) agentContext.decisions = agentDecisions;
        }
        let preparedCapabilityPostContext: AgentContext | null = null;
        const pipeline = createAgentPipeline(
          pipelineAgents,
          agentContext,
          sendAgentEventAfterMainStream,
          resolveAgentContext,
          async (agents, context) => {
            preparedCapabilityPostContext = await prepareCapabilityAgentContexts(agents, context);
            return preparedCapabilityPostContext;
          },
        );
        let directorSecretPlotResults: AgentResult[] = [];
        let directorSecretPlotArcForPrompt: unknown = directorSecretPlotMemory.overarchingArc;

        // Phase 1: Pre-generation agents
        logger.debug(`[timing] Prompt assembly + context: ${Date.now() - _tAssemble}ms`);
        // Only run pre-gen agents on fresh generations (user sent a new message),
        // NOT on regenerations/swipes — EXCEPT for context-injection agents (like
        // prose-guardian) which improve writing quality and should run every time.
        // On regens, reuse cached injections from the first generation to save tokens.
        // Post-gen agents still run after every response.
        const agentNameByType = new Map(resolvedAgents.map((agent) => [agent.type, agent.name] as const));
        const attachAgentName = (entry: AgentInjection): AgentInjection => ({
          ...entry,
          agentName: agentNameByType.get(entry.agentType) ?? entry.agentName,
        });
        const reviewedAgentInjections: AgentInjection[] = input.agentInjectionOverrides
          .map((entry) =>
            attachAgentName({ agentType: entry.agentType.trim(), agentName: entry.agentName, text: entry.text }),
          )
          .filter((entry) => entry.agentType && entry.text.trim().length > 0);
        const reviewedAgentTypes = new Set(reviewedAgentInjections.map((entry) => entry.agentType));
        let contextInjections: AgentInjection[] = reviewedAgentInjections;
        const SEPARATE_INJECTION_AGENTS = new Set([
          "director",
          "knowledge-retrieval",
          "knowledge-router",
          "long-term-memory",
        ]);
        const EXCLUDED_FROM_PIPELINE = new Set(["knowledge-retrieval", "knowledge-router"]);
        const hasPreGenAgents = resolvedAgents.some(
          (a) => a.phase === "pre_generation" && !EXCLUDED_FROM_PIPELINE.has(a.type) && !reviewedAgentTypes.has(a.type),
        );

        // Run pre-gen agents, knowledge retrieval, and knowledge router in parallel when possible
        const shouldRunKR = !!(
          knowledgeRetrievalAgent &&
          agentContext.memory._knowledgeRetrievalMaterial &&
          !input.regenerateMessageId
        );
        const shouldRunRouter = !!(
          knowledgeRouterAgent &&
          knowledgeRouterEntries.length > 0 &&
          !input.regenerateMessageId
        );
        const shouldRunPreGen = (hasPreGenAgents || reviewedAgentInjections.length > 0) && !input.regenerateMessageId;
        const runDirectorSecretPlotMaintenance = async (): Promise<AgentResult[]> => {
          if (!directorSecretPlotAgent) return [];
          sendSseEvent(reply, { type: "agent_start", data: { phase: "pre_generation", agentType: "director" } });
          const secretAgent = buildDirectorSecretPlotAgent(directorSecretPlotAgent);
          const runOnce = async (state: Record<string, unknown>): Promise<AgentResult> => {
            const secretContext: AgentContext = {
              ...preGenerationContext(),
              memory: {
                ...agentContext.memory,
                ...(Object.keys(state).length > 0 ? { _secretPlotState: state } : {}),
              },
            };
            const result = await executeAgent(secretAgent, secretContext, secretAgent.provider, secretAgent.model);
            sendAgentEvent(result);
            if (result.success && result.data && typeof result.data === "object") {
              const plotData = result.data as Record<string, unknown>;
              if (plotData.overarchingArc !== undefined) {
                directorSecretPlotArcForPrompt = plotData.overarchingArc;
                try {
                  await agentsStore.setMemory(secretAgent.id, input.chatId, "overarchingArc", plotData.overarchingArc);
                  const nextState = buildSecretPlotStateFromMemory({ overarchingArc: plotData.overarchingArc });
                  if (Object.keys(nextState).length > 0) {
                    agentContext.memory._secretPlotState = nextState;
                  }
                } catch (err) {
                  logger.warn(err, "[narrative-director] Failed to persist secret plot arc");
                }
              }
            }
            return result;
          };

          const initialState = buildSecretPlotStateFromMemory(directorSecretPlotMemory);
          const firstResult = await runOnce(initialState);
          const results = [firstResult];
          if (firstResult.success && secretPlotArcIsCompleted(firstResult.data)) {
            const completedState =
              firstResult.data && typeof firstResult.data === "object"
                ? buildSecretPlotStateFromMemory(firstResult.data as Record<string, unknown>)
                : {};
            const nextResult = await runOnce(completedState);
            results.push(nextResult);
          }
          return results;
        };

        // Helper: wrap a separate-injection agent's text as protected prompt
        // context. Used by both knowledge-retrieval and knowledge-router on both
        // fresh generations AND regen-cache replays so the two paths stay aligned.
        const appendSeparateAgentInjection = (agentType: string, text: string): void => {
          appendSeparateAgentInjectionMessage(finalMessages, agentType, text, wrapFormat);
        };
        const placeRuntimeAgentInjection = (injection: AgentInjection): boolean => {
          const tokens = runtimeAgentSectionTokens.get(injection.agentType);
          if (tokens && replaceRuntimeAgentSection(finalMessages, tokens, injection.text)) return true;
          if (presetOwnsAgentPlacement && injection.agentType !== "director") return false;
          appendSeparateAgentInjection(injection.agentType, injection.text);
          return true;
        };
        const clearUnusedRuntimeSectionsBeforeLtm = (): void => {
          clearUnusedRuntimeAgentSections(
            finalMessages,
            [...runtimeAgentSectionTokens].filter(([agentType]) => agentType !== "long-term-memory"),
          );
        };

        if (shouldRunDirectorSecretPlot || shouldRunPreGen || shouldRunKR || shouldRunRouter) {
          sendProgress("agents");

          if (shouldRunDirectorSecretPlot) {
            const _tSecretPlot = Date.now();
            directorSecretPlotResults = await runDirectorSecretPlotMaintenance();
            logger.debug("[timing] Narrative Director secret plot: %dms", Date.now() - _tSecretPlot);
          }

          const preGenPromise = hasPreGenAgents
            ? (async () => {
                sendSseEvent(reply, { type: "agent_start", data: { phase: "pre_generation" } });
                if (isDebug) {
                  const preGenAgents = pipelineAgents.filter(
                    (a) => a.phase === "pre_generation" && !EXCLUDED_FROM_PIPELINE.has(a.type),
                  );
                  logger.debug(
                    "[debug] Pre-generation agents (%d): %s",
                    preGenAgents.length,
                    preGenAgents.map((a) => `${a.name} (${a.model})`).join(", "),
                  );
                }
                const _tAgents = Date.now();
                const injections = (
                  await pipeline.preGenerate((t) => !EXCLUDED_FROM_PIPELINE.has(t) && !reviewedAgentTypes.has(t))
                ).map(attachAgentName);
                logger.debug(`[timing] Pre-gen agents: ${Date.now() - _tAgents}ms`);
                return injections;
              })()
            : Promise.resolve([] as AgentInjection[]);

          if (agentContext.sequentialExecution) await preGenPromise;

          // Build the knowledge retrieval promise
          // Wrapped in try/catch so a KR failure (LLM error, parse error, etc.) never
          // aborts the whole generation — knowledge retrieval is an optional enhancement,
          // not a critical dependency. (Same pattern as the router promise below.)
          const krPromise = shouldRunKR
            ? (async () => {
                const _tKR = Date.now();
                try {
                  sendSseEvent(reply, {
                    type: "agent_start",
                    data: { phase: "pre_generation", agentType: "knowledge-retrieval" },
                  });
                  // The whole resolved agent, so its connection's saved parameters apply too (#7131).
                  const krConfig = { ...knowledgeRetrievalAgent! };
                  const sourceMaterial = agentContext.memory._knowledgeRetrievalMaterial as string;
                  const krResult = await executeKnowledgeRetrieval(
                    krConfig,
                    preGenerationContext(),
                    knowledgeRetrievalAgent!.provider,
                    knowledgeRetrievalAgent!.model,
                    sourceMaterial,
                  );
                  sendAgentEvent(krResult);
                  logger.debug(`[timing] Knowledge retrieval: ${Date.now() - _tKR}ms`);
                  return krResult;
                } catch (err) {
                  // Emit agent_error so the client closes the pending state opened by
                  // agent_start above — without this the UI shows the agent as forever-
                  // running. (Mirrors the Illustrator agent's failure protocol.)
                  // Use sendSseEvent rather than reply.raw.write so a disconnected
                  // client doesn't turn this caught failure back into a rejected promise.
                  logger.warn(err, "[knowledge-retrieval] failed — continuing generation without retrieved context");
                  sendSseEvent(reply, {
                    type: "agent_error",
                    data: {
                      agentType: "knowledge-retrieval",
                      agentName: knowledgeRetrievalAgent!.name,
                      error: err instanceof Error ? err.message : "Knowledge retrieval failed",
                    },
                  });
                  return null;
                }
              })()
            : Promise.resolve(null);

          if (agentContext.sequentialExecution) await krPromise;

          // Build the knowledge router promise
          // Wrapped in try/catch so a router failure (LLM error, parse error, etc.)
          // never aborts the whole generation — routing is an optional enhancement,
          // not a critical dependency.
          const krRouterPromise = shouldRunRouter
            ? (async () => {
                const _tRouter = Date.now();
                try {
                  sendSseEvent(reply, {
                    type: "agent_start",
                    data: { phase: "pre_generation", agentType: "knowledge-router" },
                  });
                  const routerConfig = { ...knowledgeRouterAgent! };
                  const routerResult = await executeKnowledgeRouter(
                    routerConfig,
                    preGenerationContext(),
                    knowledgeRouterAgent!.provider,
                    knowledgeRouterAgent!.model,
                    knowledgeRouterEntries,
                    {
                      embeddingSource: memoryRecallEmbeddingSource,
                      semanticEnabled: memoryRecallVectorizerAvailable,
                      semanticTopK: knowledgeRouterAgent!.settings.semanticTopK,
                      ...(knowledgeRouterActivationPassCompleted
                        ? { activatedEntries: knowledgeRouterActivatedEntries }
                        : {}),
                      keywordScanEntries: knowledgeRouterKeywordScanEntries,
                      // An activated entry can belong to an unused outlet or a position the preset omitted.
                      // Check only Router's selections against the actual prompt, never against chat history.
                      alreadyInPrompt: (entry) =>
                        chatMode === "roleplay" &&
                        entry.content.trim().length > 0 &&
                        !!lorebookPromptScanResult?.activatedEntries.some(
                          (active) => active.id === entry.id && active.content === entry.content,
                        ) &&
                        finalMessages.some(
                          (message) => message.contextKind !== "history" && message.content.includes(entry.content),
                        ),
                      scanMessages: toLorebookScanMessages(),
                      scanOptions: {
                        gameState: gameState as GameStateForScanning | null,
                        activeCharacterIds: promptCharacterIds,
                        activeCharacterTags: knowledgeRouterActiveCharacterTags,
                        generationTriggers: lorebookGenerationTriggers,
                      },
                    },
                  );
                  sendAgentEvent(routerResult);
                  logger.debug(`[timing] Knowledge router: ${Date.now() - _tRouter}ms`);
                  return routerResult;
                } catch (err) {
                  // Emit agent_error so the client closes the pending state opened by
                  // agent_start above — without this the UI shows the agent as forever-
                  // running. (Mirrors the Illustrator agent's failure protocol.)
                  // Use sendSseEvent rather than reply.raw.write so a disconnected
                  // client doesn't turn this caught failure back into a rejected promise.
                  logger.warn(err, "[knowledge-router] failed — continuing generation without routed context");
                  sendSseEvent(reply, {
                    type: "agent_error",
                    data: {
                      agentType: "knowledge-router",
                      error: err instanceof Error ? err.message : "Knowledge router failed",
                    },
                  });
                  return null;
                }
              })()
            : Promise.resolve(null);

          const [preGenResult, krResult, routerResult] = await Promise.all([preGenPromise, krPromise, krRouterPromise]);
          contextInjections = [...reviewedAgentInjections, ...preGenResult];

          // Failure gate: only block generation if a critical pre-gen agent failed
          // Secret plot maintenance shapes the hidden arc — generating without
          // it would produce incoherent output. Other agents are enhancement-only.
          const preGenResults = [
            ...directorSecretPlotResults,
            ...pipeline.results.filter(
              (r) => r.agentType !== "knowledge-retrieval" && r.agentType !== "knowledge-router",
            ),
          ];
          const latestUserMessageForPreGenRun = [...allChatMessages]
            .reverse()
            .find((message: any) => message.role === "user");
          const preGenRunMessageId = latestUserMessageForPreGenRun?.id ?? "";
          if (preGenRunMessageId) {
            for (const result of preGenResults) {
              // Successful custom output is anchored to the assistant swipe
              // below; only failures need a user-message fallback here.
              if (builtInAgentTypes.has(result.agentType) || result.success) continue;
              try {
                await agentsStore.saveRun({
                  agentConfigId: result.agentId,
                  chatId: input.chatId,
                  messageId: preGenRunMessageId,
                  result,
                });
              } catch {
                // Non-critical — cadence should not block the generation pipeline.
              }
            }
          }
          const criticalFailed = preGenResults.filter((r) => !r.success && r.type === "secret_plot");
          const nonCriticalFailed = preGenResults.filter((r) => !r.success && r.type !== "secret_plot");
          if (criticalFailed.length > 0) {
            const failedNames = criticalFailed.map((r) => r.agentType).join(", ");
            const firstError = criticalFailed[0]!.error ?? "unknown error";
            logger.error(`[pre-gen] FATAL: critical agent(s) failed (${failedNames}) — aborting generation`);
            sendSseEvent(reply, {
              type: "error",
              data: `Critical pre-generation agent failed (${failedNames}): ${firstError}. Please try again.`,
            });
            return;
          }
          if (nonCriticalFailed.length > 0) {
            const failedNames = nonCriticalFailed.map((r) => r.agentType).join(", ");
            logger.warn(`[pre-gen] Non-critical agent(s) failed (${failedNames}) — continuing generation`);
          }

          for (const result of preGenResults) {
            if (!result.success || result.type !== "prompt_patch") continue;
            if (!customAgentCanApplyResult(result, resolvedAgents, builtInAgentTypes, "edit_main_prompt")) continue;
            const applied = applyPromptPatchOperations(finalMessages, result.data);
            if (applied > 0) {
              logger.info("[custom-agent] Applied %d prompt patch operation(s) from %s", applied, result.agentType);
              sendSseEvent(reply, {
                type: "prompt_patch",
                data: { agentType: result.agentType, applied },
              });
            }
          }

          const shouldReviewWriterAgentOutputs =
            chatMode === "roleplay" &&
            requireAgentWriteApproval &&
            reviewedAgentInjections.length === 0 &&
            !input.regenerateMessageId;
          const reviewableWriterInjections = contextInjections.filter((entry) =>
            isReviewableWriterAgentType(entry.agentType),
          );
          if (shouldReviewWriterAgentOutputs && reviewableWriterInjections.length > 0) {
            const agentNames = new Map(resolvedAgents.map((agent) => [agent.type, agent.name] as const));
            sendSseEvent(reply, {
              type: "agent_injection_review",
              data: {
                chatId: input.chatId,
                injections: reviewableWriterInjections.map((entry) => ({
                  agentType: entry.agentType,
                  agentName: agentNames.get(entry.agentType) ?? entry.agentType,
                  text: entry.text,
                })),
              },
            });
            return;
          }

          const runtimeHandledPreGen = splitRuntimeHandledAgentInjections(
            finalMessages,
            runtimeAgentSectionTokens,
            contextInjections,
            { omitUnmatched: presetOwnsAgentPlacement },
          );
          contextInjections = contextInjections.filter(
            (injection) => !runtimeHandledPreGen.omittedInjections.includes(injection),
          );

          // Inject pre-gen agent context at depth 0 (very bottom of prompt)
          const fallbackPreGenInjections = runtimeHandledPreGen.fallbackInjections.filter(
            (inj) => !SEPARATE_INJECTION_AGENTS.has(inj.agentType),
          );
          const separatePreGenInjections = runtimeHandledPreGen.fallbackInjections.filter((inj) =>
            SEPARATE_INJECTION_AGENTS.has(inj.agentType),
          );
          if (fallbackPreGenInjections.length > 0) {
            const wrapped = formatAgentInjections(fallbackPreGenInjections, wrapFormat);
            finalMessages = injectAtDepth(finalMessages, [{ content: wrapped, role: "system", depth: 0 }]);
          }
          for (const inj of separatePreGenInjections) placeRuntimeAgentInjection(inj);

          // Inject KR output into the prompt
          if (krResult?.success && krResult.data) {
            const krText =
              typeof krResult.data === "string" ? krResult.data : ((krResult.data as { text?: string })?.text ?? "");
            if (krText) {
              const injection = { agentType: "knowledge-retrieval", text: krText };
              if (placeRuntimeAgentInjection(injection)) contextInjections.push(injection);
            }
          }

          // Inject Router output into the prompt
          if (routerResult?.success && routerResult.data) {
            const routerText =
              typeof routerResult.data === "string"
                ? routerResult.data
                : ((routerResult.data as { text?: string })?.text ?? "");
            if (routerText) {
              const injection = { agentType: "knowledge-router", text: routerText };
              if (placeRuntimeAgentInjection(injection)) contextInjections.push(injection);
            }
          }
          clearUnusedRuntimeSectionsBeforeLtm();
        } else if (input.regenerateMessageId) {
          // Regeneration — try to reuse cached context injections from the original generation.
          // This must run regardless of whether `hasPreGenAgents` is true, because the cached
          // injections may have come from agents in `EXCLUDED_FROM_PIPELINE` (knowledge-retrieval,
          // knowledge-router) — which `hasPreGenAgents` excludes. Without this, a chat whose
          // only pre-gen agent is KR or Router would silently drop the lore on every regen.
          const regenExtra = parseExtra(regenMsg?.extra);
          // Backwards compat: old caches stored plain string[], and some edited
          // caches may contain a mix of legacy strings and object-shaped entries.
          const cached = normalizeContextInjections(regenExtra.contextInjections);
          // Director nudges are one-shot and Secret Plot comes from its enabled memory state.
          // Never replay older planning directions or legacy Secret Plot Driver entries.
          const reusableCachedInjections = cached.filter(
            (i) => i.agentType !== "director" && i.agentType !== "secret-plot-driver",
          );

          if (reusableCachedInjections.length > 0) {
            contextInjections = reusableCachedInjections;
            if (reusableCachedInjections.some((injection) => injection.agentType === "long-term-memory")) {
              longTermMemoryRecallReceipt = null;
            }
          } else if (hasPreGenAgents) {
            const hasContextInjectionAgents = resolvedAgents.some(
              (a) => a.phase === "pre_generation" && !EXCLUDED_FROM_PIPELINE.has(a.type),
            );
            if (hasContextInjectionAgents) {
              sendSseEvent(reply, { type: "agent_start", data: { phase: "pre_generation" } });
              // On regens, exclude legacy Secret Plot Driver cache entries.
              contextInjections = (
                await pipeline.preGenerate(
                  (agentType) => !EXCLUDED_FROM_PIPELINE.has(agentType) && agentType !== "secret-plot-driver",
                )
              ).map(attachAgentName);

              // Failure gate — same as the new-message path
              const regenPreGenResults = pipeline.results.filter(
                (r) =>
                  r.agentType !== "knowledge-retrieval" &&
                  r.agentType !== "knowledge-router" &&
                  r.agentType !== "secret-plot-driver",
              );
              const criticalFailedRegen = regenPreGenResults.filter((r) => !r.success && r.type === "secret_plot");
              const nonCriticalFailedRegen = regenPreGenResults.filter((r) => !r.success && r.type !== "secret_plot");
              if (criticalFailedRegen.length > 0) {
                const failedNames = criticalFailedRegen.map((r) => r.agentType).join(", ");
                const firstError = criticalFailedRegen[0]!.error ?? "unknown error";
                logger.error(
                  `[pre-gen] FATAL: critical agent(s) failed on regen (${failedNames}) — aborting generation`,
                );
                sendSseEvent(reply, {
                  type: "error",
                  data: `Critical pre-generation agent failed (${failedNames}): ${firstError}. Please try again.`,
                });
                return;
              }
              if (nonCriticalFailedRegen.length > 0) {
                const failedNames = nonCriticalFailedRegen.map((r) => r.agentType).join(", ");
                logger.warn(`[pre-gen] Non-critical agent(s) failed on regen (${failedNames}) — continuing generation`);
              }
            }
          }

          // Split cached injections by injection placement, mirroring the fresh-generation path:
          //   - Pipeline agents (prose-guardian, etc.) inject at depth 0 as system context.
          //   - Separate-injection agents (director, knowledge-retrieval, knowledge-router) append
          //     to the last user message wrapped in their own tags.
          // Without this split, cached KR/Router output would be replayed in another prompt
          // position and wrapping than in the original generation.
          // Cached Long-term memory notes already sit in the conversation memories slot.
          const runtimeHandledCached = splitRuntimeHandledAgentInjections(
            finalMessages,
            runtimeAgentSectionTokens,
            memoryRecallPolicy.longTermMemoryPlacement === "memories-slot"
              ? splitCachedLongTermMemory(contextInjections).replay
              : contextInjections,
            { omitUnmatched: presetOwnsAgentPlacement },
          );
          const unmatchedCachedLongTermMemory = runtimeHandledCached.omittedInjections.filter(
            (injection) => injection.agentType === "long-term-memory",
          );
          contextInjections = contextInjections.filter(
            (injection) =>
              injection.agentType === "long-term-memory" || !runtimeHandledCached.omittedInjections.includes(injection),
          );
          runtimeHandledCached.fallbackInjections.push(...unmatchedCachedLongTermMemory);

          const cachedPipelineInjections = runtimeHandledCached.fallbackInjections.filter(
            (inj) => !SEPARATE_INJECTION_AGENTS.has(inj.agentType),
          );
          const cachedSeparateInjections = runtimeHandledCached.fallbackInjections.filter((inj) =>
            SEPARATE_INJECTION_AGENTS.has(inj.agentType),
          );

          if (cachedPipelineInjections.length > 0) {
            const wrapped = formatAgentInjections(cachedPipelineInjections, wrapFormat);
            finalMessages = injectAtDepth(finalMessages, [{ content: wrapped, role: "system", depth: 0 }]);
          }

          for (const inj of cachedSeparateInjections) {
            appendSeparateAgentInjection(inj.agentType, inj.text);
          }
          for (const inj of contextInjections) {
            sendSseEvent(reply, {
              type: "agent_result",
              data: {
                agentType: inj.agentType,
                agentName: agentNameByType.get(inj.agentType) ?? inj.agentName ?? inj.agentType,
                resultType: "context_injection",
                data: { text: inj.text },
                tokensUsed: 0,
                success: true,
                error: null,
                durationMs: 0,
                cached: true,
              },
            });
          }
          clearUnusedRuntimeSectionsBeforeLtm();
        } else {
          clearUnusedRuntimeSectionsBeforeLtm();
        }

        if (memoryRecallPolicy.longTermMemoryPlacement === "memories-slot") {
          // Already placed in the conversation memories slot; record it once without recalling again.
          if (slotLongTermMemoryRecall) {
            contextInjections.push({ agentType: "long-term-memory", text: slotLongTermMemoryRecall.text });
            longTermMemoryRecallReceipt = slotLongTermMemoryRecall.receipt;
          }
        } else if (memoryRecallPolicy.longTermMemoryPlacement === "agent" && !input.regenerateMessageId) {
          const recall = await recallLongTermMemory({
            chatId: input.chatId,
            chatMode,
            characterIds: promptCharacterIds,
            messages: selectHistoryMessagesForRecall(
              roleplayAgentPrompt(
                sharedPromptForAgents(conversationRecallHistory ?? finalMessages),
                roleplayTimeline,
                agentWhisperNames,
              ),
            ),
            signal: agentSignal,
            debugMode: requestDebug || isDebug,
          });
          if (recall) {
            const tokens = runtimeAgentSectionTokens.get("long-term-memory");
            const handledByPresetSection =
              tokens !== undefined && replaceRuntimeAgentSection(finalMessages, tokens, recall.text);
            if (!handledByPresetSection) {
              if (presetOwnsAgentPlacement) {
                logger.warn(
                  "[long-term-memory] Preset marker was not found; using fallback injection chatId=%s",
                  input.chatId,
                );
              }
              appendSeparateAgentInjection("long-term-memory", recall.text);
            }
            contextInjections.push({ agentType: "long-term-memory", text: recall.text });
            longTermMemoryRecallReceipt = recall.receipt;
          }
        }
        clearUnusedRuntimeAgentSections(finalMessages, runtimeAgentSectionTokens);

        if (directorSecretPlotAgent) {
          try {
            const plotMem = await agentsStore.getMemory(directorSecretPlotAgent.id, input.chatId);
            const secretPlotBlock = formatSecretPlotSystemBlock(
              directorSecretPlotArcForPrompt ?? plotMem.overarchingArc,
              wrapFormat,
            );
            appendSecretPlotSystemMessage(finalMessages, secretPlotBlock);
          } catch (plotInjectErr) {
            logger.error(plotInjectErr, "[narrative-director] Failed to inject secret plot");
            const secretPlotBlock = formatSecretPlotSystemBlock(directorSecretPlotArcForPrompt, wrapFormat);
            appendSecretPlotSystemMessage(finalMessages, secretPlotBlock);
          }
        }

        // Early exit if client disconnected during knowledge retrieval / injection
        if (generationSignal.aborted) return;

        // Main Generation Tool Configuration
        // Tool definitions (toolDefs) and custom tool metadata (customToolDefs)
        // were already resolved earlier for the agent pipeline and are reused here.

        // Impersonate: inject instruction to respond as the user's character
        // Only on the user's actual turn (iteration 0). A Mari follow-up pass
        // is a continuation of the assistant's prior message, not a new user
        // turn, so re-injecting impersonate/prefill would scramble the prompt.
        if (input.impersonate && followUpIteration === 0) {
          const impersonateInstruction = buildImpersonateInstruction({
            customPrompt: input.impersonatePromptTemplate || chatMeta.impersonatePrompt,
            direction: input.userMessage,
            personaName,
            personaDescription: resolvePromptMacros(personaDescription),
          });
          finalMessages.push({ role: "user", content: impersonateInstruction });
        }

        const tailMessages = appendGenerationTailMessages(finalMessages, {
          assistantPrefill,
          assistantReasoningPrefill,
          supportsAssistantReasoningPrefill: providerSupportsAssistantReasoningPrefill,
          followUpIteration,
          impersonate: input.impersonate,
          // Gemini on OpenRouter, NanoGPT or custom also ends on the rewrite instruction. Ending on the AI's reply would
          // continue that reply into the user's swipe (#7558).
          isGoogleProvider: isGoogleProvider || isGeminiModel(conn.model),
          regenerateUserMessage,
        });
        if (tailMessages.googleUserRegenerationInjected && assistantPrefill.trim()) {
          logger.debug("[generate] Preserved assistant prefill before Gemini user-message regeneration instruction");
        }

        let fullResponse = "";
        let fullThinking = "";
        let providerThinking = "";
        // The provider thinking of the latest request only. A tool round's planning is not the
        // final reply's, so only this may stand in for an empty Game mode reply.
        let replyThinking = "";
        let allResponses: string[] = [];
        // The scenes a game reply shows as written: a rewrite of the reply must keep them.
        let turnShownScenes: readonly string[] = [];
        // The earlier parts of the last reply, when it was split at scene breaks; its last part is the last response.
        let lastReplyEarlierParts: Array<{ message: any; content: string }> = [];
        const allResponseSegments: NonNullable<AgentContext["mainResponseSegments"]> = [];
        const roleplayResponseIndexes = new Map<string, number>();
        let continuedMessageRewriteSource: string | null = null;
        const generatedExpressionTargetIds = new Set<string>();
        // Each Individual group reply, so it can carry its own character's expression (#7712).
        const individualReplyTargets = new Map<string, { messageId: string; swipeIndex: number }>();
        const recordExpressionTarget = (savedMsg: any, fallbackCharacterId: string | null) => {
          const savedRole =
            typeof savedMsg?.role === "string" ? savedMsg.role : input.impersonate ? "user" : "assistant";
          if (savedRole === "assistant" && fallbackCharacterId) {
            generatedExpressionTargetIds.add(fallbackCharacterId);
          } else if (savedRole === "user" && userIdentityId) {
            generatedExpressionTargetIds.add(userIdentityId);
          }
        };

        const onThinking = (chunk: string) => {
          providerThinking += chunk;
          replyThinking += chunk;
          if (showThoughts) {
            streamOutput.receivedThinking = true;
            fullThinking += chunk;
            sendSseEvent(reply, { type: "thinking", data: chunk });
          }
        };
        const captureReasoning = chatMode === "roleplay" && showThoughts;

        const roleplayMediaRequests: Array<{
          command: RoleplayCommand;
          messageId: string;
          swipeIndex: number;
          /** The command's place in its message's saved activity, so its images can be shown where it was written. */
          activityIndex?: number;
        }> = [];
        const streamOutput = new GenerationStreamOutput(
          reply,
          holdForTextRewrite,
          // One-request dice: the stream filter (#6215)
          // A placeholder and a branch block both stream before the chance pass runs, so
          // without this the player watches `[[roll: 2d6+3]]` appear and silently become a
          // number. Held here, the finished text arrives through content_replace instead.
          chatMode === "game" && !input.impersonate && isOneRequestDiceEnabled(chatMeta)
            ? createGameChanceStreamFilter()
            : null,
          hierarchicalMapsEnabledForChat && (requestChatMode === "roleplay" || requestChatMode === "game")
            ? createAssistantSpatialDirectiveStreamFilter()
            : null,
          generationSignal,
        );
        const writeContentChunked = async (text: string) => {
          fullResponse += text;
          await streamOutput.write(text);
        };

        const resolveMessageSpeakerName = (message: any): string => {
          if (message.role === "user") return personaName;
          const speakerId = messageSpeakerId(message);
          if (speakerId) return charInfo.find((c) => c.id === speakerId)?.name ?? "Character";
          return chatMode === "conversation" ? "another group member" : "the narrator";
        };

        const getExplicitlyMentionedCharacterIds = (assistantText?: string): string[] => {
          const latestUserMessage = [...chatMessages].reverse().find((message: any) => message.role === "user");
          const latestUserText =
            assistantText ??
            (typeof input.userMessage === "string" && input.userMessage.trim()
              ? input.userMessage
              : String(latestUserMessage?.content ?? ""));
          const requestedNames = new Set(
            (assistantText === undefined ? (input.mentionedCharacterNames ?? []) : []).map((name: string) =>
              normalizeTextForMatch(name),
            ),
          );
          // Replying to a character's message addresses that character, like an @mention.
          const reply =
            assistantText === undefined
              ? messageReplySchema.safeParse(parseExtra(latestUserMessage?.extra).replyTo)
              : null;
          // The whole chat, since the quoted message may be hidden from the AI or past the context limit.
          const quotedMessage = reply?.success
            ? allChatMessages.find((message: any) => message.id === reply.data.messageId)
            : undefined;
          const replyCharacterId = quotedMessage?.role === "assistant" ? messageSpeakerId(quotedMessage) : undefined;

          const candidates =
            assistantText !== undefined && chatMode === "conversation"
              ? charInfo.filter((character) => conversationMentionResponderDelays.has(character.id))
              : availableGroupCharacters;
          return candidates
            .filter((character) => {
              if (character.id === replyCharacterId) return true;
              const names = [character.name, conversationCharacterPresenceById.get(character.id)?.displayName].filter(
                (name): name is string => typeof name === "string" && name.trim().length > 0,
              );
              if (names.some((name) => requestedNames.has(normalizeTextForMatch(name)))) return true;
              return names.some((name) => {
                const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                return new RegExp(`(?:^|[\\s\\p{P}\\p{S}])@${escaped}(?=$|[\\s\\p{P}\\p{S}])`, "iu").test(
                  latestUserText,
                );
              });
            })
            .map((character) => character.id);
        };

        const parseSmartGroupSelectionIds = (raw: string): string[] => {
          const cleaned = raw
            .trim()
            .replace(/```(?:json)?\s*/gi, "")
            .replace(/```/g, "");
          const arrayStart = cleaned.indexOf("[");
          const arrayEnd = cleaned.lastIndexOf("]");
          const objectStart = cleaned.indexOf("{");
          const objectEnd = cleaned.lastIndexOf("}");
          if (arrayStart < 0 && objectStart < 0) return [];

          const parsed: unknown =
            arrayStart >= 0 && (objectStart < 0 || arrayStart < objectStart)
              ? JSON.parse(cleaned.slice(arrayStart, arrayEnd + 1))
              : JSON.parse(cleaned.slice(objectStart, objectEnd + 1));
          const parsedRecord =
            parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
          const rawIds = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsedRecord.characterIds)
              ? parsedRecord.characterIds
              : Array.isArray(parsedRecord.characters)
                ? parsedRecord.characters
                : [];
          const validIds = new Set(availableGroupCharacters.map((character) => character.id));
          const namesByLower = new Map(
            availableGroupCharacters.flatMap((character) => {
              const displayName = conversationCharacterPresenceById.get(character.id)?.displayName;
              return [character.name, displayName]
                .filter((name): name is string => typeof name === "string" && name.trim().length > 0)
                .map((name) => [normalizeTextForMatch(name), character.id] as const);
            }),
          );
          const selected: string[] = [];

          for (const rawId of rawIds) {
            const value = String(rawId).trim();
            const id = validIds.has(value) ? value : (namesByLower.get(normalizeTextForMatch(value)) ?? "");
            if (validIds.has(id) && !selected.includes(id)) selected.push(id);
          }

          return selected;
        };

        const findLastSpeakerId = (): string | null => {
          const last = [...chatMessages]
            .reverse()
            .find((message: any) => message.role === "assistant" && messageSpeakerId(message));
          return last ? messageSpeakerId(last) : null;
        };

        /**
         * Smart order answered by the Decision model, when the user turned that on.
         *
         * Null means "ask the chat model": the switch is off, no decision model is chosen, it did
         * not answer, or it is a reasoning model that would hold up the reply. The chat-model
         * selector stays the floor, so this can only save a call, never lose a turn.
         */
        const selectSmartGroupRespondersByDecision = async (): Promise<string[] | null> => {
          try {
            if ((await appSettings.get(DECISION_SETTINGS_KEYS.smartOrder)) !== "true") return null;
            const backend = await resolveDecisionBackend(
              {
                getLocalDefault: () => appSettings.get(DECISION_SETTINGS_KEYS.localDefault),
                getThinkingPreGeneration: async () =>
                  (await appSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
                getDefaultConnection: () => connections.getDefaultForDecision(),
                getConnectionWithKey: (id) => connections.getWithKey(id),
                debugMode: requestDebug,
              },
              generationSignal,
            );
            // Picking a speaker sits in front of the reply, exactly like a
            // pre-generation gate, so a reasoning model defers here on the same terms.
            if (!backend || backend.deferPreGeneration) return null;
            const candidates: SmartOrderCandidate[] = availableGroupCharacters.map((character) => {
              const presence = conversationCharacterPresenceById.get(character.id);
              return {
                id: character.id,
                name: presence?.displayName ?? character.name,
                status: presence?.status,
                activity: presence?.activity,
                talkativeness: presence?.talkativeness ?? Math.round(character.talkativeness * 100),
                about: character.personality || character.description || undefined,
              };
            });
            // Smart order reads whispers like every agent: a whisper to Bob can make Bob the one who replies (#7430).
            const transcript = chatMessages
              .filter((message: any) => message.role === "user" || message.role === "assistant")
              .map((message: any) => ({
                role: message.role as string,
                name: resolveMessageSpeakerName(message),
                content: stripConversationPromptTimestamps(
                  roleplayAgentText(conversationPromptHistoryContent(message, chatMode), message, agentWhisperNames),
                ),
              }));
            const answers = await backend.ask(
              smartOrderState(transcript, candidates, backend.maxStateTokens),
              smartOrderQuestions(candidates),
            );
            if (!answers) return null;
            const chosen = chooseSmartResponders({
              answers,
              candidateIds: candidates.map((candidate) => candidate.id),
              lastSpeakerId: findLastSpeakerId(),
              threshold: backend.calibration.defaultThreshold,
              mode: chatMode === "conversation" ? "conversation" : "roleplay",
            });
            if (chosen)
              logger.debug(
                "[group-smart] Decision model chose %s for chat %s (%s)",
                chosen.map((id) => charInfo.find((character) => character.id === id)?.name ?? id).join(", "),
                input.chatId,
                candidates.map((candidate) => `${candidate.name}=${answers.get(candidate.id)?.toFixed(3)}`).join(" "),
              );
            return chosen;
          } catch (error) {
            logger.warn(
              { err: error, chatId: input.chatId },
              "[group-smart] Decision model failed; asking the chat model",
            );
            return null;
          }
        };

        const selectSmartGroupResponders = async (): Promise<string[]> => {
          const explicitMentionIds = getExplicitlyMentionedCharacterIds();
          if (explicitMentionIds.length > 0) return explicitMentionIds;

          const decided = await selectSmartGroupRespondersByDecision();
          if (generationSignal.aborted) return [];
          if (decided && decided.length > 0) return decided;

          const recentTurns: string[] = chatMessages
            .filter((message: any) => message.role === "user" || message.role === "assistant")
            .slice(-5)
            .map((message: any) => {
              const speaker = resolveMessageSpeakerName(message);
              const text = roleplayAgentText(
                conversationPromptHistoryContent(message, chatMode),
                message,
                agentWhisperNames,
              );
              return `${speaker}: ${stripConversationPromptTimestamps(text).replace(/\s+/g, " ").trim()}`;
            });

          const candidates = formatSmartGroupCandidates(
            availableGroupCharacters.map((character) => {
              const presence = conversationCharacterPresenceById.get(character.id);
              return {
                id: character.id,
                name: presence?.displayName ?? character.name,
                talkativeness: presence?.talkativeness ?? Math.round(character.talkativeness * 100),
                status: presence?.status,
                activity: presence?.activity,
                personality: character.personality,
                description: character.description,
              };
            }),
            chatMode === "conversation",
          );

          const selectorInstructions =
            chatMode === "conversation"
              ? [
                  `You are a hidden response orchestrator for a Conversation-mode group chat.`,
                  `Choose one or more available characters to respond next, based on the latest message, recent conversation, relevance, personality, current schedule status, activity, talkativeness, and who has spoken recently.`,
                  `Select every character who has a natural immediate reason to respond. One or several responders are equally valid.`,
                  `In a larger group, do not default to one responder merely because the group is large; include multiple characters when several are directly involved or independently motivated, without forcing uninvolved characters to speak.`,
                  `Prefer an online character over an idle or do-not-disturb character unless the conversation clearly calls for someone else.`,
                  `Do not always choose the first character. Avoid making the same character speak twice in a row unless the context clearly calls for it.`,
                ]
              : [
                  `You are a hidden response orchestrator for a roleplay group chat.`,
                  `Choose which character or characters should respond next, based on the latest user message, recent scene context, relevance, personality, and who has spoken recently.`,
                  `Usually choose exactly one character. Choose multiple only when multiple characters have a strong immediate reason to answer.`,
                  `Do not always choose the first character. Avoid making the same character speak twice in a row unless the context clearly calls for it.`,
                ];

          const selectionPrompt: ChatMessage[] = [
            {
              role: "system",
              content: [
                ...selectorInstructions,
                `Return ONLY a valid JSON array of character IDs, such as ["character-id"]. No prose, no object wrapper, no markdown.`,
              ].join("\n"),
            },
            userMessageFromParts(
              [
                `<persona>${personaName}</persona>\n<candidates>\n`,
                ...candidates,
                `\n</candidates>\n<recent_transcript>`,
                ...(recentTurns.length > 0
                  ? recentTurns.flatMap((turn) => ["\n", { chatText: turn }])
                  : ["\nNo recent transcript."]),
                `\n</recent_transcript>`,
              ],
              "",
            ),
          ];

          try {
            const selectorConnection = (await connections.getDefaultForAgents()) ?? conn;
            const selectorFallbackConnection = await connections.getFallbackForAgents();
            const selectorBaseUrl = resolveBaseUrl(selectorConnection);
            if (!selectorBaseUrl) throw new Error("The group responder connection has no base URL");
            const selectorProvider = withConnectionFallbackProvider({
              primary: createLLMProvider(
                selectorConnection.provider,
                selectorBaseUrl,
                selectorConnection.apiKey,
                selectorConnection.maxContext,
                selectorConnection.openrouterProvider,
                selectorConnection.maxTokensOverride,
                selectorConnection.claudeFastMode === "true",
                selectorConnection.treatAsLocalEndpoint === "true",
                selectorConnection.defaultParameters,
              ),
              primaryConnectionId: selectorConnection.id,
              fallbackConnection: selectorFallbackConnection,
              fallbackBaseUrl: selectorFallbackConnection ? resolveBaseUrl(selectorFallbackConnection) : "",
              category: "agents",
              onFallback,
            });
            const selectorModel = selectorConnection.model;
            const selectorPolicy = resolveModelAccessPolicy({
              provider: selectorConnection.provider,
              model: selectorModel,
              maxContext: selectorConnection.maxContext,
            });
            const selectorDefaults = resolveStoredChatOptions(
              selectorConnection.defaultParameters,
              selectorConnection.provider,
              selectorModel,
            );
            const selectorMaxTokens = withAlwaysOnThinkingHeadroom({
              provider: selectorConnection.provider,
              model: selectorModel,
              maxTokens: clampGenerationMaxOutputTokens({
                provider: selectorConnection.provider,
                model: selectorModel,
                maxTokens: resolveStoredMaxTokens(selectorConnection.defaultParameters, DEFAULT_AGENT_MAX_TOKENS),
                maxTokensOverride: selectorConnection.maxTokensOverride,
              }),
              reasoningEffort: selectorDefaults.reasoningEffort,
              maxTokensOverride: selectorConnection.maxTokensOverride,
            });

            const result = await withLlmRequestTimeout(chatGenerationTimeoutMs, () =>
              selectorProvider.chatComplete(selectionPrompt, {
                model: selectorModel,
                ...(selectorPolicy.suppressModelParameters
                  ? {}
                  : {
                      ...selectorDefaults,
                      temperature: selectorDefaults.temperature ?? 0.2,
                      topP: selectorDefaults.topP ?? 1,
                      maxTokens: selectorMaxTokens,
                      maxContext: selectorPolicy.effectiveMaxContext,
                    }),
                suppressModelParameters: selectorPolicy.suppressModelParameters,
                stream: false,
                signal: generationSignal,
              }),
            );
            const selectedIds = parseSmartGroupSelectionIds(result.content ?? "");
            if (selectedIds.length > 0) {
              logger.debug(
                "[group-smart] selected responders for chat %s: %s",
                input.chatId,
                selectedIds.map((id) => charInfo.find((character) => character.id === id)?.name ?? id).join(", "),
              );
              return selectedIds;
            }
            logger.warn(
              { chatId: input.chatId, raw: (result.content ?? "").slice(0, 500) },
              "[group-smart] Selector returned no valid character IDs",
            );
          } catch (error) {
            if (generationSignal.aborted) return [];
            logger.warn({ err: error, chatId: input.chatId }, "[group-smart] Selector failed; using fallback");
          }

          return [];
        };

        const selectFallbackSmartGroupResponder = (): string[] => {
          const lastAssistantCharacterId = findLastSpeakerId();
          const fallback =
            availableGroupCharacters.find((character) => character.id !== lastAssistantCharacterId)?.id ??
            availableGroupCharacters[0]?.id ??
            null;
          return fallback ? [fallback] : [];
        };

        // Determine characters to generate for
        // Individual group mode: each character responds separately
        // Merged/single: one generation for the first (or mentioned) character
        const usesIndividualGroupGeneration = groupChatMode === "individual";
        const useIndividualLoop =
          isGroupChat && usesIndividualGroupGeneration && !input.regenerateMessageId && !input.impersonate;
        // Only a character's message regenerates as that character. A persona's turn, typed or impersonated (also
        // one whose replay a branch dropped), takes the single/Merged path that rewrites or re-impersonates it (#8682).
        const regenGroupChatIndividual =
          isGroupChat && usesIndividualGroupGeneration && input.regenerateMessageId && regenMsg?.role !== "user";
        // A Grouped exchange opener answers no user message, so an @mention in an older one doesn't pick its speaker.
        const explicitlyMentionedConversationCharacterIds =
          chatMode === "conversation" && isGroupChat && !input.impersonate && !groupExchangeOpenerId
            ? getExplicitlyMentionedCharacterIds()
            : [];
        const mentionedConversationCharacters = charInfo.filter((character) =>
          explicitlyMentionedConversationCharacterIds.includes(character.id),
        );

        const hasExplicitGenerationDirective =
          input.impersonate === true || (Boolean(input.generationGuide?.trim()) && !smartResponseRequested);
        const selectExplicitOrFallbackSmartGroupResponder = (): string[] => {
          const explicitMentionIds = getExplicitlyMentionedCharacterIds();
          return explicitMentionIds.length > 0 ? explicitMentionIds : selectFallbackSmartGroupResponder();
        };
        const needsSmartResponseQueue =
          useIndividualLoop &&
          groupResponseOrder === "smart" &&
          !input.forCharacterId &&
          !hasExplicitGenerationDirective;
        let smartResponseQueue =
          useIndividualLoop && groupResponseOrder === "smart" && !input.forCharacterId
            ? hasExplicitGenerationDirective
              ? selectExplicitOrFallbackSmartGroupResponder()
              : await selectSmartGroupResponders()
            : null;

        if (needsSmartResponseQueue && (!smartResponseQueue || smartResponseQueue.length === 0)) {
          smartResponseQueue = selectFallbackSmartGroupResponder();
          if (smartResponseQueue.length > 0) {
            logger.warn(
              "[group-smart] Falling back to %s for chat %s after selector produced no queue",
              charInfo.find((character) => character.id === smartResponseQueue?.[0])?.name ?? smartResponseQueue[0],
              input.chatId,
            );
          }
        }

        if (chatMode === "conversation" && smartResponseQueue?.length) {
          smartResponseQueue = orderConversationRespondersByDelay(smartResponseQueue, conversationResponderDelays);
        }

        if (smartResponseQueue && smartResponseQueue.length > 0) {
          sendSseEvent(reply, {
            type: "response_queue",
            data: {
              characterIds: smartResponseQueue,
              characters: smartResponseQueue.map((id, index) => ({
                id,
                name: groupResponderName(id),
                order: index + 1,
              })),
            },
          });
        }

        if (
          useIndividualLoop &&
          groupResponseOrder === "smart" &&
          !input.forCharacterId &&
          (!smartResponseQueue || smartResponseQueue.length === 0)
        ) {
          sendSseEvent(reply, { type: "response_queue_failed", data: "No response queue was created." });
          sendSseEvent(reply, { type: "done", data: "" });
          return;
        }

        // Turn-game board awareness is injected per responding character inside
        // generateForCharacter (seat-aware: a seated character sees their own
        // hand / color / last move; everyone else gets the spectator view).
        // The game itself is loaded ONCE here — the builder closes over the
        // loaded state so each character only pays for its own summary text.
        const turnGameContextForSeat =
          chatMode === "conversation" ? await getTurnGameContextBuilder(db, input.chatId) : null;

        // Manual mode with forCharacterId: only generate for the specified character.
        // Sequential: all available characters respond. Smart: generate the selected queue in order.
        let respondingCharIds = useIndividualLoop
          ? input.forCharacterId && characterIds.includes(input.forCharacterId)
            ? [input.forCharacterId]
            : explicitlyMentionedConversationCharacterIds.length > 0
              ? explicitlyMentionedConversationCharacterIds
              : groupResponseOrder === "manual"
                ? [] // manual mode without forCharacterId or a mention: no auto-generation
                : groupResponseOrder === "sequential"
                  ? availableGroupCharacters.map((character) => character.id)
                  : smartResponseQueue?.length
                    ? [...smartResponseQueue]
                    : []
          : [characterIds[0] ?? null];
        if (chatMode === "conversation" && useIndividualLoop) {
          respondingCharIds = orderConversationRespondersByDelay(
            respondingCharIds.filter((characterId): characterId is string => typeof characterId === "string"),
            conversationResponderDelays,
          );
        }

        if (deferConversationLorebookScanToResponder && respondingCharIds.length > 0) {
          await scanConversationLorebooks(
            respondingCharIds.filter((characterId): characterId is string => typeof characterId === "string"),
            { recordSnapshot: false },
          );
        }

        const conversationLorebookScansByResponder = new Map<string, LorebookScanResult>();
        const prepareConversationLorebookForResponder = async (
          targetCharId: string | null,
          messages: GenerationPromptMessage[],
        ): Promise<GenerationPromptMessage[]> => {
          if (!deferConversationLorebookScanToResponder) return messages;
          if (!targetCharId) {
            const unscanned = [...messages];
            decodeDeferredRelocationConditionals(
              unscanned,
              buildConversationRelocationValues(""),
              conversationOutlets?.scannedContext(promptMacroContext, undefined) ?? promptMacroContext,
              conversationDecodeCharacterOptions,
            );
            return fillConversationOutletMessages(unscanned, conversationOutlets, undefined);
          }

          const lorebookResult = await scanConversationLorebooks([targetCharId], { previewOnly: true });
          lorebookResult.imageEntries = markConversationOutletImagesUsed(lorebookResult.imageEntries);
          conversationLorebookScansByResponder.set(targetCharId, lorebookResult);

          const loreContent = [
            lorebookResult.worldInfoBefore,
            lorebookResult.worldInfoAfter,
            conversationOutlets?.unplaced(lorebookResult.outlets),
          ]
            .filter(Boolean)
            .join("\n");
          const loreBlock = loreContent ? wrapContent(loreContent, "Lore", wrapFormat) : "";
          let prepared = fillConversationOutletMessages(messages, conversationOutlets, lorebookResult.outlets).map(
            (message) => ({
              ...message,
              content: message.content.split(INDIVIDUAL_CONVERSATION_LOREBOOK_TOKEN).join(loreBlock),
            }),
          );

          if (loreBlock && !conversationContextMacroSlots.lorebook) {
            insertBeforeFirstTurn(prepared, { role: "system" as const, content: loreBlock });
          }
          if (lorebookResult.depthEntries.length > 0) {
            prepared = injectAtDepth(prepared, lorebookResult.depthEntries);
          }

          decodeDeferredRelocationConditionals(
            prepared,
            buildConversationRelocationValues(loreBlock),
            conversationOutlets?.scannedContext(promptMacroContext, lorebookResult.outlets) ?? promptMacroContext,
            conversationDecodeCharacterOptions,
          );
          return fillConversationOutletMessages(prepared, conversationOutlets, lorebookResult.outlets);
        };

        // Only the outgoing prompt counts toward the memory cutoff: the first main-model input
        // of each responder (the narrator or a character). Tool rounds and roll or Game
        // follow-ups resend that prompt with the model's own output and results, so they
        // never count, nor do output tokens, summed usage or agent/planner requests.
        let maxMainRequestInputTokens: number | null = null;
        // The model's own window, before Advanced Memory narrows it to the cap for the
        // outgoing prompt. Follow-ups are bounded only by this window.
        const modelMaxContext = effectiveMaxContext;
        /** Generate a single response for a given character and save it. */
        const generateForCharacter = async (
          targetCharId: string | null,
          messagesForGen: GenerationPromptMessage[],
          markGenerationCommitted = false,
          speaksOnlyTargetCharacter = true,
        ): Promise<{
          savedMsg: Awaited<ReturnType<typeof chats.createMessage>>;
          savedSwipeIndex: number | null;
          response: string;
          /** A reply split at scene breaks: the parts saved before `savedMsg`, its last part. */
          earlierParts?: Array<{ message: any; content: string }>;
          commands: CharacterCommand[];
          commandCharacterIds: (string | null)[] | null;
          oocMessages: string[];
          characterId: string | null;
        } | null> => {
          if (
            chatMode === "conversation" &&
            (speaksOnlyTargetCharacter || input.continueMessageId) &&
            targetCharId &&
            !input.regenerateMessageId &&
            !input.impersonate &&
            (
              await resolveSceneBusyCharacterIds(chats, input.chatId, undefined, {
                userReply: input.autonomous !== true,
              })
            ).includes(targetCharId)
          ) {
            sendSseEvent(reply, {
              type: "offline",
              reason: "scene_busy",
              characters: [groupResponderName(targetCharId)],
            });
            return null;
          }
          generationProviderOrigin = { model: conn.model, provider: conn.provider, accountName: mainAccountName };
          let recoveredAlreadyAppliedSpatialTurn = false;
          const pendingGameStateToolCalls: Parameters<typeof executeToolCalls>[0] = [];
          const roomTrackerEvents: Record<string, unknown>[] = [];
          const persistGameStateToolCalls = async (
            messageId: string,
            swipeIndex: number,
            tx?: DB,
            allowLockRefusal = false,
          ) => {
            if (tx) generationSignal.throwIfAborted();
            if (!pendingGameStateToolCalls.length || !messageId || generationSignal.aborted) return;
            const state = tx ? createGameStateStorage(tx) : gameStateStore;
            const emit = (event: Record<string, unknown>) => {
              if (tx) roomTrackerEvents.push(event);
              else sendSseEvent(reply, event);
            };
            const siblingSnapshot = projectGameSnapshotLocation(
              input.regenerateMessageId && swipeIndex > 0
                ? await state.getByChatAndMessage(input.chatId, messageId, swipeIndex - 1)
                : null,
              ownerSpatialProjection,
            );
            const toolBaseSnapshot = siblingSnapshot ?? baseGameStateSnapshot;
            const refusals: GameTrackerLockedError[] = [];
            const results = await executeToolCalls(pendingGameStateToolCalls.splice(0), {
              chatId: input.chatId,
              applyGameStateUpdate: async ({ type, value }) => {
                const field = type === "location_change" ? "location" : "time";
                const patch = await state
                  .updateFromTool(input.chatId, field, value, ownerSpatialProjection?.ownerMode === "game", {
                    messageId,
                    swipeIndex,
                    baseSnapshot: toolBaseSnapshot,
                    ...(ownerSpatialProjection?.ownerMode === "game"
                      ? { compatibilityLocation: toolBaseSnapshot?.location ?? null }
                      : {}),
                  })
                  .catch((err: unknown) => {
                    if (err instanceof GameTrackerLockedError) refusals.push(err);
                    throw err;
                  });
                logger.debug("[game_state_patch] tool update_game_state: %j", patch);
                emit({ type: "game_state_patch", data: patch });
                return patch;
              },
            });
            if (tx) {
              if (results.filter((result) => !result.success).length !== refusals.length)
                throw new Error("The shared Game tracker update could not be saved.");
              // A new lock can refuse a tool without losing visible prose. A command-only
              // anchor or a linked inventory change must not claim a refused action took effect.
              if (!allowLockRefusal && refusals.length) throw refusals[0];
            }
            for (const result of results) {
              emit({
                type: "tool_result",
                data: { name: result.name, result: result.result, success: result.success },
              });
            }
          };
          const publishGameStateToolCalls = async (messageId: string, swipeIndex: number) => {
            // A rolled-back room reply must never announce its tracker changes.
            if (roomPolicy && chatMode === "game") {
              for (const event of roomTrackerEvents) sendSseEvent(reply, event);
            } else await persistGameStateToolCalls(messageId, swipeIndex);
          };
          const targetCharacterProfile = targetCharId ? characterMacroProfilesById.get(targetCharId) : undefined;
          const deferredTargetCharacterProfile = deferCharacterMacros ? targetCharacterProfile : undefined;
          // Turn-game board awareness: when a table game is active in this chat,
          // give THIS responder the current board — from their own seat when they
          // are playing (own hand / color / last move), spectator view otherwise.
          // Injected per character so one player's private hand can never leak
          // into another responder's prompt; impersonation gets the human seat,
          // and a merged generation that may voice several characters at once
          // stays on the hand-free spectator view.
          let gameAwareMessagesForGen = await prepareConversationLorebookForResponder(targetCharId, messagesForGen);
          // World Info @depth injected for this responder only (Individual group chats scan per responder).
          const responderPeekBlocks =
            deferConversationLorebookScanToResponder && targetCharId
              ? worldInfoPeekBlocks(conversationLorebookScansByResponder.get(targetCharId)?.depthEntries)
              : [];
          let responderLorebookScan =
            (targetCharId ? conversationLorebookScansByResponder.get(targetCharId) : undefined) ??
            lorebookPromptScanResult;
          if (conversationScopesAwarenessToResponder && targetCharId) {
            let responderAwarenessBlock: string | null = null;
            if (conversationCrossChatAwarenessEnabled && !input.regenerateMessageId) {
              const { buildAwarenessBlock } = await import("../conversation/awareness.service.js");
              responderAwarenessBlock = await buildAwarenessBlock(
                db,
                input.chatId,
                [targetCharId],
                new Map(charInfo.map((character) => [character.id, character.name])),
                personaName,
                input.userMessage ?? "",
                linkedTextBudget(gameAwareMessagesForGen, promptWindow),
                promptTimeZone,
                wrapFormat,
              );
            }
            responderAwarenessBlock = await mergeConversationCharacterMemories({
              chars,
              characterIds: [targetCharId],
              awarenessBlock: responderAwarenessBlock,
              timeZone: promptTimeZone,
              wrapFormat,
            });
            if (responderAwarenessBlock) {
              gameAwareMessagesForGen = [...gameAwareMessagesForGen];
              insertBeforeFirstTurn(gameAwareMessagesForGen, { role: "system", content: responderAwarenessBlock });
            }
          }
          if (turnGameContextForSeat) {
            const viewerSeatId = input.impersonate
              ? chat.personaId || "human"
              : speaksOnlyTargetCharacter
                ? targetCharId
                : null;
            const turnGameContext = turnGameContextForSeat(viewerSeatId);
            if (turnGameContext) {
              gameAwareMessagesForGen = injectAtDepth(gameAwareMessagesForGen, [
                { content: turnGameContext, role: "system", depth: 0 },
              ]);
            }
          }
          const audienceCharacterIds = input.impersonate
            ? []
            : speaksOnlyTargetCharacter
              ? targetCharId
                ? [targetCharId]
                : []
              : characterIds;
          const roleplayPrivateAvailable =
            Boolean(targetCharId) && (allCharacterIds.length === 1 || usesIndividualGroupGeneration);
          // One Merged reply voices the whole cast: its narrator keeps notes for itself and for each character,
          // marked with who knows them, so they stay private again in Individual mode. Whispers still need Individual.
          const roleplayMergedNarrator = allCharacterIds.length > 1 && !usesIndividualGroupGeneration;
          const roleplayCallerId = roleplayPrivateAvailable && speaksOnlyTargetCharacter ? targetCharId : null;
          const promptTimeline = chatMode === "roleplay" ? roleplayTimeline.map(promptRow) : roleplayTimeline;
          gameAwareMessagesForGen = filterPromptMessagesForCharacterAudience(
            gameAwareMessagesForGen,
            audienceCharacterIds,
            chatMode === "roleplay" && !input.impersonate
              ? roleplayHiddenWhisperMessageIds(promptTimeline, roleplayCallerId)
              : undefined,
          );
          if (
            usesIndividualGroupGeneration &&
            deferCharacterMacros &&
            promptCharacterIds.length > 1 &&
            targetCharId &&
            lorebookPromptScanResult
          ) {
            let scopedScanPromise = scopedLorebookScansByCharacterId.get(targetCharId);
            if (!scopedScanPromise) {
              scopedScanPromise = scopeLorebookScanResultToCharacter(
                db,
                lorebookPromptScanResult,
                targetCharId,
                lorebookGenerationTriggers,
              );
              scopedLorebookScansByCharacterId.set(targetCharId, scopedScanPromise);
            }
            const scopedLorebookScan = await scopedScanPromise;
            responderLorebookScan = scopedLorebookScan;
            gameAwareMessagesForGen = scopeLorebookPromptMessagesForCharacter(
              gameAwareMessagesForGen,
              lorebookPromptScanResult,
              scopedLorebookScan,
              promptCardTexts,
            );
          }
          if (isGroupChat && usesIndividualGroupGeneration && targetCharId) {
            for (const [shared, own] of [
              [conversationContextBlockValue, conversationContextBlocksByCharacterId.get(targetCharId)],
              [conversationStoryBlockValue, conversationStoryBlocksByCharacterId.get(targetCharId)],
            ] as const) {
              if (!shared || !own) continue;
              gameAwareMessagesForGen = gameAwareMessagesForGen.map((message) => ({
                ...message,
                content: replaceConversationContextBlockForTarget(message.content, shared, own),
              }));
            }
          }
          const regexScripts = await getPromptRegexScripts();
          const regexSpeakerNames =
            deferGroupPromptRegex && shouldPrefixGroupHistorySpeakers
              ? await getGroupHistoryCharacterNamesById()
              : null;
          const targetRegexOptions = {
            resolveMacros: (value: string, randomSeed?: string) =>
              resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
            targetCharacterId: targetCharId,
            targetPromptPresetId: presetId ?? null,
          };
          const scopedMessagesForGen =
            isGroupChat && usesIndividualGroupGeneration && targetCharId
              ? scopeIndividualGroupMessagesForTarget(
                  gameAwareMessagesForGen,
                  targetCharId,
                  charInfo,
                  deferGroupPromptRegex
                    ? (history) => {
                        applyRegexScriptsToPromptMessages(history, regexScripts, targetRegexOptions);
                        if (regexSpeakerNames) {
                          const prefixed = prefixGroupIndividualHistorySpeakers(history, {
                            personaName,
                            characterNamesById: regexSpeakerNames,
                            recipientScoped: true,
                          });
                          history.forEach((message, index) => {
                            message.content = prefixed[index]!.content;
                          });
                        }
                      }
                    : undefined,
                  // Roleplay records every card it sends. Conversation and Game prompts also share bios, behavior
                  // directives and party cards, so they keep the name and field checks.
                  chatMode === "roleplay" ? promptCardTexts : undefined,
                )
              : gameAwareMessagesForGen;
          // Each responder owns its injections; never mutate the shared prompt array.
          const targetScopedMessagesForGen = scopedMessagesForGen.map((message) => ({ ...message }));
          // #9425: added after scoping, which would strip blocks about the other characters. #10253: in the
          // preset's Others' public faces slot when it has one; an empty block clears the slot.
          placeOtherPublicFacesBlock(
            targetScopedMessagesForGen,
            sendOtherPublicFaces && targetCharId
              ? buildOtherPublicFacesBlock({
                  profilesById: historyMacroProfilesById,
                  activeCharacterIds: characterIds,
                  targetCharacterId: targetCharId,
                  promptMacroContext,
                  wrapFormat,
                })
              : "",
          );
          if (!deferGroupPromptRegex && !promptTargetCharacterId && targetCharId) {
            applyRegexScriptsToPromptMessages(targetScopedMessagesForGen, regexScripts, {
              ...targetRegexOptions,
              targetedOnly: true,
            });
          }
          if (chatMode === "roleplay" && requestedNarrativeDirectorMode && directorAgent) {
            appendSeparateAgentInjectionMessage(
              targetScopedMessagesForGen,
              "director",
              requestedNarrativeDirectorMode === "random"
                ? "The scene is getting stale. For this next response, introduce a random but plausible event that fits the scene and continuity. Surprise the user!"
                : "The scene is getting stale. For this next response, switch the scene to a new one or push the existing story forward naturally through its current tensions, goals, or unresolved threads.",
              wrapFormat,
            );
          }
          await appendLorebookImageMessages(targetScopedMessagesForGen, responderLorebookScan?.imageEntries, {
            onNotice: notifyLorebookImages,
            rememberImage: (dataUrl) => lorebookReferenceImages.add(dataUrl),
          });
          if (emojiVisionEnabled) {
            try {
              const legend = await buildConversationEmojiVisionLegend(
                targetScopedMessagesForGen,
                emojiVisionPrefs,
                conversationAssetVision,
              );
              if (legend) {
                insertConversationEmojiVisionLegend(targetScopedMessagesForGen, legend.message);
                for (const image of legend.images) emojiVisionImages.add(image);
              }
            } catch (error) {
              logger.warn(error, "[custom-emoji] Could not build the emoji picture sheet; sending names only");
            }
          }
          const spatiallyScopedMessagesForGen = injectOwnerSpatialPrompt(
            targetScopedMessagesForGen,
            ownerSpatialProjection,
          );
          const responderMacroContext = targetCharId
            ? {
                ...promptMacroContext,
                convoFields: conversationMacroFieldsByCharacterId.get(targetCharId) ?? promptMacroContext.convoFields,
              }
            : promptMacroContext;
          // Peek resolves its labels from the variables as they were before the message pass, on copies, so a
          // variable write in a block (an incvar) still happens once per reply.
          const peekMacroContext = cloneMacroContextForPreview(responderMacroContext);
          const macroScopedMessagesForGen = spatiallyScopedMessagesForGen.map((message) => ({
            ...message,
            content: (deferredTargetCharacterProfile
              ? resolveDeferredCharacterMacros(message.content, deferredTargetCharacterProfile, responderMacroContext)
              : message.content
            ).replace(/\n([ \t]*\n){2,}/g, "\n\n"),
          }));
          // Resolve again at the provider boundary. History is normally expanded
          // earlier, but guide/system/depth blocks can be appended afterward; a
          // last scoped pass prevents raw identity macros from escaping (#3704).
          const providerMacroContext = targetCharacterProfile
            ? scopePromptMacroContextToCharacter(responderMacroContext, targetCharacterProfile)
            : responderMacroContext;
          // Peek prompt's injected blocks get the same macro passes as this responder's messages, so a note with
          // {{char}} still matches the text that was sent.
          const responderPeekPromptBlocks = peekBlocksForResponder(
            [
              ...peekInjectedBlocks,
              ...responderPeekBlocks,
              ...characterDepthPeekBlocks(
                promptCardTexts.depthPrompts,
                isGroupChat && usesIndividualGroupGeneration ? targetCharId : null,
              ),
            ],
            (text) => {
              const peekContext = cloneMacroContextForPreview(peekMacroContext);
              const deferred = deferredTargetCharacterProfile
                ? resolveDeferredCharacterMacros(text, deferredTargetCharacterProfile, peekContext)
                : text;
              const [resolved] = resolvePromptMessageMacros(
                [{ role: "system" as const, content: deferred }],
                targetCharacterProfile
                  ? scopePromptMacroContextToCharacter(peekContext, targetCharacterProfile)
                  : peekContext,
                historyMacroProfilesById,
              );
              return resolved?.content ?? deferred;
            },
          );
          const preparedMessagesForGen = resolvePromptMessageMacros(
            macroScopedMessagesForGen,
            providerMacroContext,
            historyMacroProfilesById,
          );
          // The group reply format is for the characters' replies. Impersonation and a user-message rewrite write the
          // user's message, and the rewrite instruction stays last.
          if (
            chatMode === "conversation" &&
            conversationIsGroup &&
            !input.impersonate &&
            !tailMessages.googleUserRegenerationInjected
          ) {
            const turnCharacterName =
              usesIndividualGroupGeneration && groupTurnPromptEnabled && speaksOnlyTargetCharacter && targetCharId
                ? (charInfo.find((character) => character.id === targetCharId)?.name ?? null)
                : null;
            if (!usesIndividualGroupGeneration || turnCharacterName) {
              preparedMessagesForGen.push({
                role: "user",
                content: formatConversationGroupOutputFormat({
                  wrapFormat,
                  characterNames: conversationCharacterNames,
                  userName: personaName,
                  turnCharacterName,
                }),
                contextKind: "injection",
              });
            }
          }
          // Blocks deferred for a pending preset variable are settled on what is
          // actually sent: the history array decoded after assembly is a copy
          // taken earlier. Gated to the modes that can claim a name, so a
          // Conversation relocation token its own decode deliberately preserved
          // is never consumed here.
          if (chatMode !== "conversation" && chatMode !== "game") {
            decodeDeferredPresetConditionals(preparedMessagesForGen, providerMacroContext);
          }
          // Defense in depth: the relocation decode pass should have consumed
          // every token already; strip any that slipped through so no control
          // sentinel reaches the provider (#3448).
          for (const message of preparedMessagesForGen) {
            if (hasDeferredRelocationConditionals(message.content)) {
              logger.error(
                { chatId: input.chatId },
                "[generate] Deferred relocation conditional token remained before provider request",
              );
              message.content = message.content.replace(DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE, "");
            }
          }
          dedupeLastMessageWrappers(preparedMessagesForGen);
          if (
            deferCharacterMacros &&
            preparedMessagesForGen.some((message) => hasDeferredCharacterMacros(message.content))
          ) {
            logger.error(
              { chatId: input.chatId, targetCharId },
              "[generate] Deferred character macro placeholder remained before provider request",
            );
            sendSseEvent(reply, { type: "error", data: "Prompt preparation failed before generation" });
            return null;
          }

          // Agents get their own copy, with every whisper (#7430). The responder's whispers, notes and personal
          // state enter only its own request, after that copy is made.
          const agentRoleplayPrompt =
            chatMode === "roleplay"
              ? toProviderMessages(
                  roleplayAgentPrompt(sharedPromptForAgents(preparedMessagesForGen), promptTimeline, agentWhisperNames),
                )
              : null;
          const roleplayWhisperContext =
            chatMode === "roleplay" &&
            appendRoleplayWhispers(
              preparedMessagesForGen,
              promptTimeline,
              input.impersonate
                ? { id: identity?.id ?? "user", kind: "persona" }
                : roleplayCallerId
                  ? { id: roleplayCallerId, kind: "character" }
                  : null,
              charInfo.some((character) => character.id === chatMeta.roleplayCommandNarratorId)
                ? (chatMeta.roleplayCommandNarratorId as string)
                : null,
              !input.impersonate && (allCharacterIds.length <= 1 || !usesIndividualGroupGeneration),
            );
          // A note the user shared with the replying character is private context, like a whisper.
          const roleplayNoteContext =
            chatMode === "roleplay" &&
            !input.impersonate &&
            appendRoleplayMessageNotes(
              preparedMessagesForGen,
              promptTimeline,
              roleplayCallerId ? { id: roleplayCallerId, kind: "character" } : null,
            );
          const latestRoleplayMessage = roleplayTimeline.at(-1);
          const roleplayInterruptionTarget =
            chatMode === "roleplay" &&
            !input.impersonate &&
            !input.continueMessageId &&
            latestRoleplayMessage &&
            (latestRoleplayMessage.role === "user" || latestRoleplayMessage.role === "assistant") &&
            !(
              speaksOnlyTargetCharacter &&
              latestRoleplayMessage.role === "assistant" &&
              messageSpeakerId(latestRoleplayMessage) === targetCharId
            ) &&
            preparedMessagesForGen.some(
              (message) => message.contextKind === "history" && message.id === latestRoleplayMessage.id,
            )
              ? {
                  id: latestRoleplayMessage.id,
                  activeSwipeIndex: latestRoleplayMessage.activeSwipeIndex ?? 0,
                  content: latestRoleplayMessage.content,
                }
              : null;
          const roleplayRollEnabled = isRoleplayRollEnabled({
            chatMode,
            impersonate: input.impersonate,
            chatMeta,
            callerId: roleplayCallerId,
            resolvedToolNames: chatResolvedToolNames,
          });
          const roleplayActivity: RoleplayCommandActivity[] = [];
          const roleplayInlinePrefixes = new Map<RoleplayCommandActivity, string>();
          // The reply text before each command, so a reply split at scene breaks keeps it with its part.
          const roleplayActivityPlaces = new Map<RoleplayCommandActivity, string>();
          // Each DM this reply sends, with its activity, so the saved place can be handed to the DM runtime.
          const roleplayDmSent: Array<{ activity: RoleplayCommandActivity; command: DirectMessageCommand }> = [];
          let roleplayParsedLength = 0;
          const responderToolDefs =
            chatMode === "roleplay"
              ? withRoleplayRollSchema(
                  toolDefs?.filter((tool) => tool.function.name !== "roll_dice" || roleplayRollEnabled),
                  roleplayRollParticipants,
                )
              : toolDefs;
          const responderToolsAttached = toolsAttached && Boolean(responderToolDefs?.length);
          if (chatMode === "roleplay") appendLocalEndpointTools(preparedMessagesForGen, responderToolDefs);
          let roleplayPersonalContext = "";
          // [video] is offered only while a clip may be made now: a video connection, and the Video run interval passed.
          let roleplayVideoOffer: { instructions: string } | null = null;
          if (
            chatMode === "roleplay" &&
            !input.impersonate &&
            isRoleplayCommandEnabled(chatMeta, "video") &&
            // Counted over the whole chat, as the check before making the clip is, not the trimmed context.
            automaticVideoAllowed(
              allChatMessages.filter((message) => message.id !== input.regenerateMessageId),
              chatMeta,
              await loadVideoRunInterval(agentsStore, chatMeta),
              true,
              input.regenerateMessageId,
            )
          ) {
            const videoConnectionId = await resolveSceneVideoConnectionId(chatMeta, connections);
            const videoConnection = videoConnectionId ? await connections.getWithKey(videoConnectionId) : null;
            if (videoConnection?.provider === "video_generation") {
              roleplayVideoOffer = {
                instructions: normalizeVideoPromptInstructions(videoConnection.videoPromptInstructions) ?? "",
              };
            }
          }
          if (chatMode === "roleplay" && !input.impersonate) {
            const personalCharacters = [...(await getGroupHistoryCharacterNamesById())].map(([id, name]) => ({
              id,
              name,
            }));
            roleplayPersonalContext = buildRoleplayPersonalContext({
              messages: promptTimeline,
              metadata: chatMeta,
              characters: personalCharacters,
              characterId: roleplayPrivateAvailable ? targetCharId : null,
              individual: usesIndividualGroupGeneration,
              merged: roleplayMergedNarrator,
              format: wrapFormat,
            });
            appendRoleplayPromptTail(
              preparedMessagesForGen,
              roleplayPersonalContext,
              [
                buildRoleplayCommandsReminder({
                  metadata: chatMeta,
                  privateAvailable: roleplayPrivateAvailable,
                  mergedNarrator: roleplayMergedNarrator,
                  availableAgentIds: new Set(resolvedAgents.map((agent) => agent.type)),
                  format: wrapFormat,
                  characterNames: charInfo.map((character) => character.name),
                  noteCharacters: charInfo,
                  // Who is in the linked chat: anyone else's text arrives privately.
                  linkedChat: isRoleplayCommandAllowed(chatMeta, "dm", roleplayCallerId)
                    ? await linkedChatForDmPrompt(chats, chars, input.chatId)
                    : null,
                  characterId: roleplayCallerId,
                  interruptAvailable: Boolean(roleplayInterruptionTarget),
                  video: roleplayVideoOffer,
                  // Only the characters this reply speaks as offer their Gallery pictures (#10889).
                  gallery: isRoleplayCommandAllowed(chatMeta, "gallery", roleplayCallerId)
                    ? await loadGalleryPictureOffers(
                        characterGallery,
                        charInfo.filter((character) => audienceCharacterIds.includes(character.id)),
                      )
                    : [],
                }),
                roleplayRulesetReminder,
              ]
                .filter(Boolean)
                .join("\n\n"),
              wrapFormat,
            );
          }
          // The request ends on the Assistant prefill, after everything this responder's prompt gained above.
          const prefillTurn = endPromptOnAssistantPrefill<GenerationPromptMessage>(
            preparedMessagesForGen,
            tailMessages.prefill &&
              resolvePromptMessageMacros([tailMessages.prefill], providerMacroContext, historyMacroProfilesById)[0]!,
            !rejectsFinalAssistantMessage(conn.provider, conn.model),
            (message) => {
              const source = message.id ? allChatMessages.find((saved: any) => saved.id === message.id) : undefined;
              return source ? conversationPromptHistoryContent(source, chatMode) : undefined;
            },
          );
          if (tailMessages.prefill?.content) {
            logger.debug(
              "[generate] Assistant prefill (%d chars) %s",
              assistantPrefill.length,
              prefillTurn.opensReply
                ? "as the final assistant message"
                : "at the start of the last assistant reply, if any: the model refuses a final assistant message",
            );
          }

          const providerMessageParameters = {
            ...(resolvedPreset && !isStockMarinaraUniversalPreset(resolvedPreset)
              ? parseStoredGenerationParameters(resolvedPreset.parameters)
              : {}),
            ...providerRuntime.connectionParams,
            ...providerRuntime.chatParams,
          };
          const prepareProviderMessages = (messages: ChatMessage[]): ChatMessage[] =>
            postProcessMessages(messages, providerMessageParameters, prefillTurn.endsOnPrefill, {
              keepHistoryCacheBoundary: keepsHistoryCacheBoundary(conn, mainFallbackConnection),
            });

          let advancedMemoryReceipt: AdvancedMemoryReceipt | undefined;
          let advancedMemorySnapshot: AdvancedMemorySnapshot | undefined;
          let advancedPreparedProviderMessages: ChatMessage[] | undefined;
          if (advancedMemoryEnabled) {
            const prepared = await prepareAdvancedMemoryContext({
              service: advancedMemory,
              chatId: input.chatId,
              cachedSnapshots: input.regenerateMessageId
                ? (await chats.getSwipes(input.regenerateMessageId)).map(
                    (swipe) => parseExtra(swipe.extra).advancedMemorySnapshot,
                  )
                : undefined,
              settings: advancedMemorySettings,
              sourceMessages: advancedSourceMessages,
              messages: preparedMessagesForGen,
              placements: advancedMemoryPlacements,
              // The GM reads a Game chat's memory alone, as its narrator.
              audienceCharacterIds:
                chatMode === "game" && !input.impersonate ? [GAME_MASTER_MEMORY_READER_ID] : audienceCharacterIds,
              audienceMode: input.impersonate ? "owner" : undefined,
              maxContext: effectiveMaxContext ?? connectionMaxContext,
              maxTokens,
              tools: gameToolConnection ? undefined : responderToolDefs,
              query: currentInputMessages()
                .slice(-4)
                .map((message) => message.content)
                .join("\n"),
              continueMessageId: input.continueMessageId ?? undefined,
              signal: generationSignal,
              debugMode: requestDebug,
              blocking: true,
              onProgress: (job) =>
                sendSseEvent(reply, { type: "advanced_memory_status", data: { chatId: input.chatId, job } }),
              toProviderMessages: (messages) =>
                prepareProviderMessages(limitPastReasoningMetadata(toProviderMessages(messages), chatMeta)),
            });
            advancedPreparedProviderMessages = prepared.providerMessages;
            advancedMemoryReceipt = prepared.receipt;
            advancedMemorySnapshot = prepared.snapshot;
            effectiveMaxContext = prepared.maxContext;
            maxTokens = prepared.maxTokens;
            sendSseEvent(reply, {
              type: "advanced_memory_receipt",
              data: { chatId: input.chatId, receipt: prepared.receipt },
            });
            logDebugOverride(
              requestDebug || isDebugAgentsEnabled(),
              "[advanced-memory] Prepared context %j",
              prepared.receipt,
            );
          }
          let finalPromptSent: ChatMessage[] = [];
          // The last chat completions body sent for this reply, for Peek prompt's "Copy request JSON".
          let sentRequestBody: Record<string, unknown> | null = null;
          const rememberRequestBody = (body: Record<string, unknown>) => {
            sentRequestBody = body;
          };
          const rememberMainPromptPreviewForAgents = (messages: ChatMessage[]) => {
            agentContext.memory._mainPromptPreview = promptPreviewForAgents(agentRoleplayPrompt ?? messages);
          };
          let effectiveMaxTokensForSend: number | undefined = maxTokens;
          let maxContextForSend = effectiveMaxContext;
          let lastContextFit: ReturnType<typeof fitMessagesForModelAccess>["contextFit"] | undefined;
          // Advanced Memory holds the outgoing prompt to its cap. A follow-up (tool round, roll or
          // Game continuation) resends that prompt with the reply so far and the results, so only
          // the model's own window bounds it, and it reserves room only for the tools it sends.
          const fitPromptForSend = async (
            candidateMessages: ChatMessage[],
            followUp?: { tools: ChatOptions["tools"] },
          ): Promise<ChatMessage[]> => {
            if (advancedMemoryEnabled) {
              if (advancedMemoryReceipt)
                await advancedMemory.validatePrepared(input.chatId, advancedSourceMessages, advancedMemoryReceipt);
              const messages = limitPastReasoningMetadata(candidateMessages, chatMeta);
              maxContextForSend = followUp ? modelMaxContext : effectiveMaxContext;
              const budget = maxContextForSend
                ? measureContextBudget(messages, {
                    maxContext: maxContextForSend,
                    maxTokens,
                    tools: followUp ? followUp.tools : gameToolConnection ? undefined : responderToolDefs,
                  })
                : undefined;
              if (budget && !budget.fits)
                throw new ContextFitError(
                  followUp
                    ? "This tool follow-up or continuation exceeds the model's context window. Reduce the tool result or reply space."
                    : "Advanced memory: the complete request exceeds the context cap. Reduce fixed prompt content, attachments or the reply reserve, or increase the cap.",
                );
              finalPromptSent = messages;
              effectiveMaxTokensForSend = maxTokens;
              return messages;
            }
            const sentTools = gameToolConnection ? undefined : responderToolDefs;
            const fittingMessages = isHomeProfessorMariAssistantChat
              ? fitMariFetchedItems(candidateMessages, {
                  maxContext: effectiveMaxContext ?? connectionMaxContext,
                  maxTokens,
                  tools: sentTools,
                })
              : candidateMessages;
            const fit = fitMessagesForModelAccess({
              messages: limitPastReasoningMetadata(fittingMessages, chatMeta),
              policy: { ...modelAccessPolicy, effectiveMaxContext },
              maxTokens,
              tools: sentTools,
              keepLatestUserTurn: true,
              historyDropStep,
            });
            finalPromptSent = fit.messages;
            effectiveMaxTokensForSend = fit.maxTokensForSend;
            lastContextFit = withHistoryLeftOutEarlier(fit.contextFit, memoryRecallLeftOutHistory);
            return fit.messages;
          };

          const savedMessageIds = new Set(allChatMessages.map((message) => message.id));
          const initialProviderMessages = advancedPreparedProviderMessages
            ? await fitPromptForSend(advancedPreparedProviderMessages)
            : prepareProviderMessages(
                await fitPromptForSend(
                  toProviderMessages(
                    withHistoryGapMarkers(
                      preparedMessagesForGen,
                      chatMode === "roleplay" && includeSummaryHeaders
                        ? {
                            // Replies saved earlier in this turn follow the chat as it was read.
                            allMessages: [
                              ...allChatMessages,
                              ...roleplayTimeline.filter((message) => !savedMessageIds.has(message.id)),
                            ],
                            summaryEntries: chatMeta.summaryEntries,
                          }
                        : null,
                    ),
                  ),
                ),
              );
          finalPromptSent = initialProviderMessages;
          rememberMainPromptPreviewForAgents(initialProviderMessages);

          // Reset per-character accumulators
          streamOutput.roleplayCommandFilter =
            chatMode === "roleplay" && !input.impersonate ? new RoleplayCommandStreamFilter(roleplayRollEnabled) : null;
          if (chatMode === "roleplay") encryptedReasoningItems = undefined;
          fullResponse = "";
          fullThinking = "";
          providerThinking = "";
          replyThinking = "";
          streamOutput.resetReasoningClock();
          if (prefillTurn.opensReply && assistantPrefill) {
            await writeContentChunked(assistantPrefill);
          }
          let geminiResponseParts: unknown[] | null = null;
          // Each generation attempt owns its rolls; swipes never inherit this list.
          const toolDiceRollResults: DiceRollResult[] = [];
          let chatCompletionsReasoning: Record<string, unknown> | null = null;
          const rememberChatCompletionsReasoning = (metadata: Record<string, unknown>) => {
            chatCompletionsReasoning = readChatCompletionsReasoningMetadata(metadata) ?? metadata;
          };

          const genStartTime = Date.now();
          streamOutput.generationStartedAt = genStartTime;
          let usage: LLMUsage | undefined;
          let tokensContext: number | null = null;
          let tokensLastRequestInput: number | null = null;
          let requestCount = 0;
          /** `addedToLostPrompt`: what a follow-up added to an outgoing prompt whose usage was lost. */
          const recordRequestUsage = (next: LLMUsage | undefined, addedToLostPrompt?: ChatMessage[]) => {
            requestCount++;
            tokensContext = getRequestContextTokens(next, generationProviderOrigin.provider);
            tokensLastRequestInput = getRequestInputTokens(next, generationProviderOrigin.provider);
            // The first request carries the outgoing prompt; a follow-up never stands in for it.
            // When cutting a streamed reply at its roll lost that usage (OpenAI-compatible providers
            // send it last), the first later request that reports input, minus the bytes added since,
            // is a floor for it: every token covers at least one byte, so it never cuts early.
            // ponytail: a prompt only just past the cap can cut a turn late. Upgrade: a
            // provider-reported count of the outgoing prompt.
            const outgoingInput =
              tokensLastRequestInput === null
                ? null
                : requestCount === 1
                  ? tokensLastRequestInput
                  : addedToLostPrompt
                    ? tokensLastRequestInput - utf8ByteLength(JSON.stringify(addedToLostPrompt))
                    : null;
            if (outgoingInput !== null)
              maxMainRequestInputTokens = Math.max(maxMainRequestInputTokens ?? 0, outgoingInput);
            usage = addGenerationUsage(usage, next);
          };
          let finishReason: string | undefined;

          const logPromptSentToModel = (messages: ChatMessage[], label = "Prompt sent to model") => {
            const promptDebugOverride = requestDebug || isDebugAgentsEnabled();
            if (isDebug || promptDebugOverride) {
              const logProviderPrompt = (message: string, ...args: unknown[]) =>
                logDebugOverride(promptDebugOverride, message, ...args);
              const effModel = conn.model.toLowerCase();
              const tempSuppressed =
                ((conn.provider === "openai" || conn.provider === "openrouter") &&
                  (/^(o1|o3|o4)/.test(effModel) ||
                    isOpenAIGpt6AlwaysReasoningModel(effModel) ||
                    (isOpenAIGpt6Model(effModel) && !!resolvedEffort) ||
                    (effModel.startsWith("gpt-5") && !!resolvedEffort))) ||
                isClaudeNoSampling;
              const effTemp = tempSuppressed ? "N/A" : temperature;
              const effTopP = tempSuppressed ? "N/A" : topP;

              logProviderPrompt(
                "\n[debug] %s (%d messages):\n  Model: %s (%s)  Temp: %s  MaxTokens: %s  MaxContext: %s  TopP: %s  TopK: %s  EnableThinking: %s  ShowThoughts: %s  Effort: %s  Verbosity: %s  Stream: %s",
                label,
                messages.length,
                conn.model,
                conn.provider,
                effTemp,
                effectiveMaxTokensForSend,
                maxContextForSend ?? connectionMaxContext ?? "default",
                effTopP,
                providerTopK ?? "default",
                enableThinking,
                showThoughts,
                resolvedEffort ?? "none",
                verbosity ?? "default",
                input.streaming,
              );
              for (const m of messages) {
                const extras: string[] = [];
                if (m.images?.length) extras.push(`images=${m.images.length}`);
                if (m.files?.length) extras.push(`files=${m.files.length}`);
                if (m.tool_call_id) extras.push(`tool_call_id=${m.tool_call_id}`);
                if (m.tool_calls?.length) extras.push(`tool_calls=${JSON.stringify(m.tool_calls)}`);
                if (m.providerMetadata) {
                  extras.push(`providerMetadataKeys=${Object.keys(m.providerMetadata).join(",")}`);
                  const reasoningMetadata = readChatCompletionsReasoningMetadata(m.providerMetadata);
                  const promptMetadata = {
                    ...(reasoningMetadata ?? {}),
                    ...(m.providerMetadata.partial === true ? { partial: true } : {}),
                  };
                  if (Object.keys(promptMetadata).length > 0) {
                    extras.push(`providerMetadata=${JSON.stringify(promptMetadata)}`);
                  }
                }
                logProviderPrompt(
                  "  [%s]%s %s",
                  m.role.toUpperCase(),
                  extras.length ? ` ${extras.join(" ")}` : "",
                  m.content,
                );
              }
            }
          };

          const recordAcceptedLongTermMemoryPrompt = async (messages: ChatMessage[]) => {
            if (longTermMemoryPromptRecorded || longTermMemoryRecallReceipt === undefined) return;
            longTermMemoryPromptRecorded = true;
            await recordLongTermMemoryPromptAccepted({
              chatId: input.chatId,
              receipt: longTermMemoryRecallReceipt,
              messages: messages.map(({ role, content }) => {
                const publicContent = roleplayPersonalContext
                  ? content.replaceAll(roleplayPersonalContext, "")
                  : content;
                return {
                  role,
                  content:
                    chatMode === "roleplay" && role === "assistant"
                      ? parseRoleplayCommands(publicContent).content
                      : publicContent,
                };
              }),
            });
          };

          const textChatOptions: ChatOptions = {
            // The provider fits the formatted prompt again (Single user message adds role labels): it must not cut the
            // newest turn either.
            ...(advancedMemoryEnabled ? { preserveContext: true } : { keepLatestUserTurn: true }),
            historyDropStep,
            localPriority: "reply",
            model: conn.model,
            temperature,
            maxTokens: effectiveMaxTokensForSend,
            maxContext: effectiveMaxContext,
            topP,
            topK: providerTopK,
            frequencyPenalty: frequencyPenalty || undefined,
            presencePenalty: presencePenalty || undefined,
            minP: minP || undefined,
            stop: stopSequences.length ? stopSequences : undefined,
            stream: input.streaming,
            enableCaching: conn.enableCaching === "true",
            anthropicExtendedCacheTtl: conn.anthropicExtendedCacheTtl === "true",
            cachingAtDepth: conn.cachingAtDepth ?? 5,
            enableThinking,
            captureReasoning,
            reasoningEffort: providerReasoningEffort,
            excludePastReasoning,
            verbosity: verbosity ?? undefined,
            serviceTier,
            customParameters,
            enabledParameters,
            suppressModelParameters,
            openrouterProvider: conn.openrouterProvider ?? undefined,
            onThinking,
            onResponseParts: (parts) => {
              geminiResponseParts = parts;
            },
            signal: generationSignal,
            encryptedReasoningItems: excludePastReasoning ? undefined : encryptedReasoningItems,
            onEncryptedReasoning: excludePastReasoning
              ? undefined
              : (items) => {
                  encryptedReasoningItems = items;
                },
            onChatCompletionsReasoning: rememberChatCompletionsReasoning,
            onRequestBody: rememberRequestBody,
            onRateLimitPause,
          };

          let narratorMessages = initialProviderMessages;
          const gameToolPlan =
            gameToolConnection && !input.continueMessageId && toolsAttached && toolDefs?.length
              ? await withLlmRequestTimeout(chatGenerationTimeoutMs, () =>
                  planGameToolCalls({
                    connection: gameToolConnection,
                    baseUrl: resolveBaseUrl(gameToolConnection),
                    messages: initialProviderMessages,
                    tools: toolDefs,
                    forceToolCall: enableChatTools && chatMeta.forceToolCall === true,
                    signal: generationSignal,
                    debugMode: requestDebug,
                    debugLog,
                  }),
                )
              : null;
          if (generationSignal.aborted) return null;
          if (
            responderToolsAttached &&
            (gameToolPlan || (!gameToolConnection && typeof provider.chatComplete === "function"))
          ) {
            // A game turn rolls a check or two, so it gets a few rounds, never the general limit: a
            // model that keeps asking for a roll (a proxy that loses the results makes Claude re-roll
            // forever) costs a few calls, not a hundred. MAX_TOOL_ROUNDS still wins when lower.
            const maxToolRounds = gameToolPlan
              ? 1
              : chatMode === "game"
                ? Math.min(getMaxToolRounds(), GAME_TURN_MAX_TOOL_ROUNDS)
                : getMaxToolRounds();
            const nativeToolCalls = supportsNativeToolCalls(conn.provider);
            const rounds = await runToolRounds(
              {
                provider,
                // Read per request: fitting sets the limits, and a round can bring new encrypted reasoning.
                // Each request also starts the reply's thinking afresh.
                requestOptions: () => {
                  replyThinking = "";
                  return {
                    localPriority: "reply",
                    model: conn.model,
                    preserveContext: advancedMemoryEnabled,
                    keepLatestUserTurn: !advancedMemoryEnabled,
                    historyDropStep,
                    temperature,
                    maxTokens: effectiveMaxTokensForSend,
                    maxContext: maxContextForSend,
                    topP,
                    topK: providerTopK,
                    frequencyPenalty: frequencyPenalty || undefined,
                    presencePenalty: presencePenalty || undefined,
                    minP: minP || undefined,
                    stop: stopSequences.length ? stopSequences : undefined,
                    enableCaching: conn.enableCaching === "true",
                    anthropicExtendedCacheTtl: conn.anthropicExtendedCacheTtl === "true",
                    cachingAtDepth: conn.cachingAtDepth ?? 5,
                    enableThinking,
                    captureReasoning,
                    reasoningEffort: providerReasoningEffort,
                    excludePastReasoning,
                    verbosity: verbosity ?? undefined,
                    serviceTier,
                    customParameters,
                    enabledParameters,
                    suppressModelParameters,
                    onThinking,
                    openrouterProvider: conn.openrouterProvider ?? undefined,
                    encryptedReasoningItems: excludePastReasoning ? undefined : encryptedReasoningItems,
                    onEncryptedReasoning: excludePastReasoning
                      ? undefined
                      : (items) => {
                          encryptedReasoningItems = items;
                        },
                    onChatCompletionsReasoning: rememberChatCompletionsReasoning,
                    onRequestBody: rememberRequestBody,
                    onRateLimitPause,
                  };
                },
                streaming: input.streaming,
                signal: generationSignal,
                timeoutMs: chatGenerationTimeoutMs,
                stream: streamOutput,
                output: reply,
                chatMode,
                customThinkingTags,
                impersonate: !!input.impersonate,
                roleplayRollEnabled,
                gameToolPlan,
                maxToolRounds,
                initialMessages: initialProviderMessages,
                assistantPrefillInjected: prefillTurn.endsOnPrefill,
                // A Single user message labels each turn, so the merged prefill carries its "[USER]" label.
                userPrefill:
                  prefillTurn.userPrefill &&
                  `${providerMessageParameters.singleUserMessage ? "[USER]\n" : ""}${prefillTurn.userPrefill}`,
                tools: nativeToolCalls ? responderToolDefs : undefined,
                toolChoice: (round) =>
                  nativeToolCalls
                    ? resolveMainGenerationToolChoice({ chatMetadata: chatMeta, enableChatTools, round })
                    : undefined,
                debugMode: requestDebug,
                allowedToolNames: chatResolvedToolNames,
                usageProvider: () => generationProviderOrigin.provider,
                fit: fitPromptForSend,
                rememberPromptPreview: rememberMainPromptPreviewForAgents,
                logPrompt: logPromptSentToModel,
                recordLongTermMemoryPrompt: recordAcceptedLongTermMemoryPrompt,
                recordUsage: recordRequestUsage,
                executeTools: (calls) =>
                  executeToolCalls(calls, {
                    ...baseToolExecutionContext,
                    ...(chatMode === "roleplay"
                      ? {
                          prepareDiceRoll: (args: Record<string, unknown>) =>
                            prepareRoleplayRoll(args, roleplayRollParticipants, roleplayCallerId),
                        }
                      : {}),
                    applyGameStateUpdate: async ({ type, value }) => {
                      if (chatMode !== "game") throw new Error("Game-state writes are only available in Game mode.");
                      const field = type === "location_change" ? "location" : "time";
                      if (field === "location" && ownerSpatialProjection?.ownerMode === "game") {
                        throw new Error("Location is controlled by spatial context. Use the game's movement controls.");
                      }
                      if (!gameState) throw new Error("No game-state snapshot is available to update.");
                      const patch = applyTrackerFieldLocksToGameStatePatch({ [field]: value }, gameState);
                      if (patch[field] !== value)
                        throw new Error(`The ${field} field is locked; no change was applied.`);
                      return { ...patch, pending: true };
                    },
                    // The character whose turn this is — update_about_me writes their about-me.
                    // Only attribute when this generation voices exactly one character and the
                    // user isn't impersonating; otherwise the caller is ambiguous (merged group)
                    // and the tool refuses rather than write the wrong character's about-me.
                    callingCharacterId:
                      speaksOnlyTargetCharacter && !input.impersonate
                        ? (targetCharId ?? input.forCharacterId ?? null)
                        : null,
                  }),
                roleplayActivity,
                roleplayInlinePrefixes,
                toolDiceRollResults,
                pendingGameStateToolCalls,
                getCharacter: (id) => chars.getById(id, input.chatId),
                sendAgentResult: sendAgentResultEvent,
              },
              fullResponse,
            );
            // Kept before the abort return: a merged generation saves the partial reply.
            fullResponse = rounds.fullResponse;
            if (rounds.aborted) return null;
            ({ finishReason, geminiResponseParts, narratorMessages } = rounds);
          }
          if (!responderToolsAttached || gameToolConnection) {
            // The narrator owns this finish reason, including when its
            // transport reports none. A planner's synthetic tool_calls is not it.
            finishReason = undefined;
            replyThinking = "";
            rememberMainPromptPreviewForAgents(narratorMessages);
            logPromptSentToModel(narratorMessages);
            const gen = provider.chat(narratorMessages, { ...textChatOptions, maxContext: maxContextForSend });
            // Text from before this request (an assistant prefill) is not a reply the provider sent.
            const replyStart = fullResponse.length;
            try {
              let result = await withLlmRequestTimeout(chatGenerationTimeoutMs, () => gen.next());
              await recordAcceptedLongTermMemoryPrompt(narratorMessages);
              while (!result.done) {
                if (generationSignal.aborted) {
                  return null;
                }
                fullResponse += result.value;
                // Break large chunks (e.g. Gemini non-streaming) into small pieces
                // so the client sees progressive streaming.
                await streamOutput.write(result.value);
                result = await withLlmRequestTimeout(chatGenerationTimeoutMs, () => gen.next());
              }
              // Generator return value contains usage
              recordRequestUsage(result.value || undefined);
              finishReason = result.value?.finishReason ?? finishReason;
            } catch (err) {
              if (generationSignal.aborted || isAbortLikeError(err)) {
                return null;
              }
              // A provider that drops the connection partway ("terminated: other side closed") keeps the visible
              // text that already streamed, like a reply cut at the token limit. Game turns still fail: half a GM
              // turn in the story is worse than a retry. So does a reply cut off while the model was still thinking.
              const before = fullResponse.slice(0, replyStart);
              if (chatMode === "game" || !addsVisibleText(before, fullResponse.slice(replyStart), customThinkingTags))
                throw err;
              logger.warn(
                { err, chatId: input.chatId },
                "[generate] Reply stream dropped partway; keeping the partial reply",
              );
              sendSseEvent(reply, { type: "reply_interrupted", data: errorMessageWithCause(err) });
              finishReason = "error";
            } finally {
              // Abort/disconnect/token-write failures leave this manual loop without forwarding a
              // return to the generator, so the admission wrapper's own finally never runs and the
              // connection stays marked foreground-active forever. Closing here is a no-op once the
              // stream finished normally. Teardown errors are logged, never thrown over the real one.
              await gen.return(undefined).catch((closeError: unknown) => {
                logger.warn(closeError, "[generate] Failed to close the generation stream");
              });
            }
            if (generationSignal.aborted) {
              return null;
            }
          }

          await streamOutput.flush();

          // A reverse proxy that failed answers with HTTP 200 and its error written as the reply. That is a failed
          // request, never the character's words: it is not saved, so it is not sent back next turn (QC7 p11-02).
          const proxyError = proxyErrorFromReply(fullResponse);
          if (proxyError) {
            if (!holdForTextRewrite) sendSseEvent(reply, { type: "content_replace", data: "" });
            const answeredBy =
              generationProviderOrigin.fallback?.connectionName ?? generationProviderOrigin.accountName ?? conn.name;
            throw new Error(
              `${answeredBy ? `${answeredBy}: the` : "The"} proxy answered with an error instead of a reply: ${proxyError}`,
            );
          }

          let durationMs = Date.now() - genStartTime;

          if (input.debugMode && chatMode === "game") {
            debugLog(
              "[generate/game/raw] chatId=%s characterId=%s chars=%d BEGIN",
              input.chatId,
              targetCharId ?? "gm",
              fullResponse.length,
            );
            debugLog("[generate/game/raw] %s", fullResponse);
            debugLog("[generate/game/raw] chatId=%s characterId=%s END", input.chatId, targetCharId ?? "gm");
          }

          let contentReplaced = false;
          let gameOutcomeNarrationFailed = false;
          let brokenTurn: ReturnType<typeof gameBrokenTurn> = null;
          let gameDiceTurnNotice: GameDiceTurnNotice | null = null;
          let gameFightRound: GameFightRound | null = null;
          /** Live sheet state after any check in this turn bought something with a pool. Set by the
           *  check pass and read by the sheet-command pass, which is the order they happened in. */
          let checkSpendLive: RulesetLiveStates | null = null;
          // The counters its checks brought to an end they stay at.
          const checkEnded: EndedTracks = {};
          /**
           * The live sheet state THIS TURN starts from, read once and shared by both passes.
           *
           * The check pass spends before the dice are thrown and the sheet pass after, so both
           * begin from the same balance: the row this turn follows, or a continuation's own row.
           * The newest stored row is a different balance for a regenerate or a swipe.
           */
          const turnStartRulesetLive = async () =>
            parseStoredRulesetLive((await turnStartRulesetSnapshot())?.rulesetLive);

          // Some models inline reasoning blocks instead of using provider-native
          // thinking channels. Lift those blocks into message.extra.thinking.
          const inlineThinking = extractLeadingThinkingBlocks(fullResponse, customThinkingTags);
          if (inlineThinking.stripped) {
            if (inlineThinking.thinking) {
              fullThinking = fullThinking ? fullThinking + "\n\n" + inlineThinking.thinking : inlineThinking.thinking;
            }
            fullResponse = inlineThinking.content;
            contentReplaced = true;
          }
          // A thinking block that never closed is a Game turn stopped while it still thought: no line of it is story.
          let stoppedThinking = false;
          if (chatMode === "game" && !input.impersonate) {
            const open = unclosedThinking(fullResponse, customThinkingTags);
            if (open !== null) {
              stoppedThinking = true;
              if (open) fullThinking = fullThinking ? `${fullThinking}\n\n${open}` : open;
              fullResponse = "";
              contentReplaced = true;
            }
          }
          // A Game Master (not the player's own impersonated line) that plans on the page instead ("Opening scene: ... / Plan: ...") keeps it out of the scene.
          if (chatMode === "game" && !input.impersonate && addressMode !== "gm") {
            const writtenPlan = extractLeadingGmPlanning(fullResponse);
            if (writtenPlan.planning) {
              fullThinking = fullThinking ? `${fullThinking}\n\n${writtenPlan.planning}` : writtenPlan.planning;
              fullResponse = writtenPlan.content;
              contentReplaced = true;
            }
            brokenTurn = gameBrokenTurn(fullResponse, {
              thinkingLifted: !!writtenPlan.planning,
              finishReason,
              toldFight,
            });
            // An authored introduction is given whole, and says nothing of why it stopped.
            if (brokenTurn === "cut" && definedIntro?.mode === "defined") brokenTurn = null;
            // The tag it stopped inside names nobody and does nothing, and hides the line it opens.
            if (brokenTurn === "cut" && fullResponse.lastIndexOf("[") > fullResponse.lastIndexOf("]")) {
              fullResponse = fullResponse.slice(0, fullResponse.lastIndexOf("[")).trimEnd();
              contentReplaced = true;
            }
          }
          // A markdown rule between an OOC note and the scene is no story (a lone
          // `---` stood where an OOC answer was).
          if (chatMode === "game" && !input.impersonate) {
            const unruled = stripStrayRuleLines(fullResponse);
            if (unruled !== fullResponse) {
              fullResponse = unruled;
              contentReplaced = true;
            }
          }

          const keptInStory = leftToStory(fullResponse);
          if (keptInStory !== fullResponse) {
            fullResponse = keptInStory;
            contentReplaced = true;
          }

          // ── LOG_LEVEL=debug or Settings -> Advanced -> Debug mode: log full response + usage to server console ──
          if (isDebug || requestDebug) {
            debugLog("[debug] LLM response (%d chars, %dms):\n%s", fullResponse.length, durationMs, fullResponse);
            if (fullThinking) {
              debugLog("[debug] Thinking tokens (%d chars):\n%s", fullThinking.length, fullThinking);
            }
            if (usage) {
              const hiddenCompletionTokens = getHiddenCompletionTokens(usage);
              const visibleCompletionTokens = getVisibleCompletionTokens(usage);
              const hiddenThinkingUnreported = fullThinking.trim().length > 0 && hiddenCompletionTokens == null;
              debugLog(
                "[debug] Token usage — prompt: %s  completion: %s  visibleCompletion: %s  reasoning: %s  total: %s  cached: %s  cacheWrite: %s  finish: %s",
                usage.promptTokens ?? "N/A",
                usage.completionTokens ?? "N/A",
                hiddenThinkingUnreported
                  ? "unknown (provider did not split hidden thinking)"
                  : (visibleCompletionTokens ?? "N/A"),
                usage.completionReasoningTokens ?? (hiddenThinkingUnreported ? "unreported" : "N/A"),
                usage.totalTokens ?? "N/A",
                usage.cachedPromptTokens ?? "N/A",
                usage.cacheWritePromptTokens ?? "N/A",
                finishReason ?? "N/A",
              );
              if (
                fullThinking.trim().length > 0 &&
                typeof usage.completionTokens === "number" &&
                typeof effectiveMaxTokensForSend === "number" &&
                usage.completionTokens >= effectiveMaxTokensForSend
              ) {
                debugLog(
                  "[debug] Completion budget warning — hidden thinking was present and completion usage reached maxTokens=%s; visible response may be short even when finish=%s.",
                  effectiveMaxTokensForSend,
                  finishReason ?? "N/A",
                );
              }
            }
          }

          // Parse and strip hidden character commands
          let roleplayHadCommands = false;
          let replyHtmlArtifacts = 0;
          const currentRoleplayMedia: RoleplayCommand[] = [];
          const roleplayGalleryCommands: CharacterCommand[] = [];
          if (chatMode === "roleplay" && !input.impersonate) {
            const parsed = parseRoleplayCommands(fullResponse);
            roleplayHadCommands = parsed.content !== fullResponse;
            fullResponse = parsed.content;
            roleplayParsedLength = parsed.content.length;
            // A swipe of a split reply's earlier part is a new version of that part alone (#7481). Its prompt is the
            // whole reply's, but the scenes after its break already have their own message and audience.
            let regeneratedPartEnd = Infinity;
            if (input.regenerateMessageId && parseExtra(regenMsg?.extra).continuesAfterSceneBreak === true) {
              const [firstPart] = splitAtSceneBreaks(fullResponse);
              if (firstPart !== undefined && firstPart !== fullResponse) {
                regeneratedPartEnd = fullResponse.indexOf(firstPart) + firstPart.length;
                fullResponse = firstPart;
              }
            }
            if (!roleplayDmCommandsEnabled) fullResponse = parseDirectMessageCommands(fullResponse).cleanContent;
            contentReplaced = true;
            if (parsed.invalid) sendSseEvent(reply, { type: "roleplay_command_error", data: { invalid: true } });
            for (const activity of parsed.activity) {
              const { command } = activity;
              if ((parsed.positions.get(activity) ?? 0) > regeneratedPartEnd) continue;
              if (
                !roomRoleplayCommandAllowed(command.type) ||
                !isRoleplayCommandAllowed(chatMeta, roleplayCommandKey(command), roleplayCallerId)
              )
                continue;
              if (command.type === "interrupt" && generationSignal.aborted)
                activity.error = "Interruption was not applied because generation was cancelled.";
              if (
                command.type === "notes" ||
                command.type === "dismiss_notes" ||
                command.type === "memory" ||
                command.type === "dismiss_memory"
              ) {
                if (roleplayMergedNarrator) {
                  const owner = resolveRoleplayNoteOwner(command, activeRoleplayNoteCharacters(charInfo, chatMeta));
                  if (!owner) {
                    sendSseEvent(reply, { type: "roleplay_command_error", data: { invalid: true } });
                    continue;
                  }
                  activity.noteOwner = owner;
                } else if (!roleplayPrivateAvailable || !targetCharId) continue;
              }
              if (command.type === "roll") continue; // Recorded with its actual tool result.
              if (command.type === "whisper") {
                if (!roleplayPrivateAvailable || !roleplayCallerId) continue;
                const recipient = resolveRoleplayWhisperRecipient(command.character, charInfo, {
                  id: identity?.id ?? "user",
                  name: personaName,
                });
                if (!recipient) {
                  sendSseEvent(reply, { type: "roleplay_command_error", data: { invalid: true } });
                  continue;
                }
                activity.whisperRecipient = recipient;
                roleplayInlinePrefixes.set(activity, parsed.content.slice(0, activity.contentOffset));
              }
              if (command.type === "mask") {
                activity.maskKnownBy = resolveRoleplayMaskKnownBy(command, (name) =>
                  resolveRoleplayWhisperRecipient(name, charInfo, { id: identity?.id ?? "user", name: personaName }),
                );
                roleplayInlinePrefixes.set(activity, parsed.content.slice(0, activity.contentOffset));
              }
              if (command.type === "document") activity.documentStyle = Math.floor(Math.random() * 3);
              const requiredAgent =
                command.type === "illustrate" || command.type === "video"
                  ? "illustrator"
                  : command.type === "combat"
                    ? "combat"
                    : command.type === "music"
                      ? "spotify"
                      : null;
              if (requiredAgent && !resolvedAgents.some((agent) => agent.type === requiredAgent)) continue;
              // A defined intro stays exactly as the card set it.
              if (command.type === "html" && definedIntro?.mode === "defined") continue;
              if (command.type === "html" && ++replyHtmlArtifacts > HTML_ARTIFACT_LIMIT_PER_REPLY)
                activity.error = HTML_ARTIFACT_LIMIT_ERROR;
              if (
                command.type === "html" ||
                // A sound's place lets text to speech play it at that point of the reading (#10011).
                command.type === "sound" ||
                (command.type === "illustrate" && chatMeta.roleplayIllustrateInline === true)
              ) {
                // Saved like a whisper's place, so edits keep the result next to the same text.
                activity.contentOffset = parsed.positions.get(activity) ?? parsed.content.length;
                roleplayInlinePrefixes.set(activity, parsed.content.slice(0, activity.contentOffset));
              }
              roleplayActivity.push(activity);
              roleplayActivityPlaces.set(activity, parsed.content.slice(0, parsed.positions.get(activity)));
              // A picture from the Gallery of a character this reply speaks as, attached once the reply is saved.
              if (command.type === "gallery")
                roleplayGalleryCommands.push({ type: "gallery", id: command.id, ownerIds: audienceCharacterIds });
              if (
                command.type === "illustrate" ||
                command.type === "video" ||
                command.type === "combat" ||
                command.type === "music" ||
                command.type === "sound" ||
                (command.type === "html" && !activity.error)
              )
                currentRoleplayMedia.push(command);
            }
          }
          let parsedCommands: CharacterCommand[] = roleplayGalleryCommands;
          // Parallel to parsedCommands: per-command character attribution for merged
          // group conversations (null elsewhere — caller falls back to the message char).
          let parsedCommandCharacterIds: (string | null)[] | null = null;
          let parsedRawCommandCount = 0;
          // Package-declared GM verbs parsed out of this pass's narration (#5798). Deliberately its
          // own array rather than a widening of the CharacterCommand union: these never reach the
          // Conversation command pipeline, and nothing downstream of that union should have to learn
          // a shape it will never dispatch.
          let collectedGmVerbCalls: GmVerbCall[] = [];
          let gmVerbRefusals: string[] = [];
          let assistantSpatialDirective: ReturnType<typeof extractAssistantSpatialDirective>["directive"] = null;
          let assistantSpatialDirectiveDetected = false;
          let conversationCommandContent: string | null = null;
          if (prefillTurn.opensReply && assistantPrefill && fullResponse.startsWith(assistantPrefill)) {
            const responseAfterPrefill = fullResponse.slice(assistantPrefill.length);
            if (responseAfterPrefill.startsWith(assistantPrefill)) {
              fullResponse = assistantPrefill + responseAfterPrefill.slice(assistantPrefill.length);
              contentReplaced = true;
            }
          }
          // Game mode promotes only the final reply's own provider thinking, never an earlier tool round's.
          // Thinking that is plainly that ("**Assessing ...** I am ...") is no misplaced answer (company campaign, 12-23).
          const promotableThinking =
            chatMode === "game"
              ? stoppedThinking
                ? ""
                : extractLeadingGmPlanning(replyThinking.trim()).content.trim()
              : providerThinking.trim() || fullThinking.trim();
          // Some OpenAI-compatible providers misplace the actual assistant text
          // in reasoning/thinking fields; thinkingOnlyReplyPromotable says when
          // that recovery applies (never to a cut-off Game mode reply).
          const isGlmModel = conn.model.toLowerCase().includes("glm");
          const shouldPromoteThinkingOnlyResponse = thinkingOnlyReplyPromotable({
            chatMode,
            reasoningRequested: Boolean(enableThinking || resolvedEffort),
            finishReason,
            providerThinking: chatMode === "game" ? replyThinking : providerThinking,
          });
          if (!fullResponse.trim() && promotableThinking && shouldPromoteThinkingOnlyResponse) {
            if (isGlmModel) {
              logger.warn(
                "[generate] Refusing to promote GLM thinking-only response for chat %s (char: %s, model: %s)",
                input.chatId,
                targetCharId,
                conn.model,
              );
            } else {
              logger.warn(
                "[generate] Promoting thinking-only response to visible text for %s chat %s (char: %s, model: %s)",
                chatMode,
                input.chatId,
                targetCharId,
                conn.model,
              );
              fullResponse = leftToStory(promotableThinking);
              fullThinking = "";
              providerThinking = "";
              replyThinking = "";
              contentReplaced = true;
              // The thinking now is the reply, and is read as one ("I'm an AI assistant ...").
              if (chatMode === "game" && !input.impersonate && addressMode !== "gm")
                brokenTurn = gameBrokenTurn(fullResponse, { thinkingLifted: false, finishReason });
            }
          }
          // Whatever the turn's tools still add to it, nothing was told.
          if (chatMode === "game" && !input.impersonate && addressMode !== "gm" && !fullResponse.trim())
            brokenTurn = "wordless";
          if (chatMode === "game") {
            const canonicalResponse = canonicalizeGamePartySpeakerLabels(fullResponse, canonicalGamePartyNames);
            if (canonicalResponse !== fullResponse) {
              fullResponse = canonicalResponse;
              contentReplaced = true;
            }
          }
          // The names a merged reply may write each character under: every card name, then every Conversation display
          // name. The responder filter and command attribution both read this list. A card name comes first, so a
          // display name that equals another character's card name does not take it over (#10131).
          const mergedSpeakerNames = [
            ...charInfo.map(({ id, name }) => ({ id, name })),
            ...charInfo.map(({ id }) => ({ id, name: groupResponderName(id) })),
          ];
          // The command parse below runs only then, so the filter takes commands out of kept text only then.
          const parsesReplyCommands = conversationCommandsEnabled && !input.impersonate;
          // When the filter keeps text an unavailable speaker owns, the implicit-selfie recovery reads only the rest.
          let selfieRecoveryText: string | undefined;
          if (filtersMergedResponders) {
            // Who may reply was decided before the provider call. A character put into a Scene while it ran is
            // unavailable too, so the roster is read again here, once, for the cut and for its notices (#10131).
            const sceneBusyIds = new Set(
              await resolveSceneBusyCharacterIds(chats, input.chatId, undefined, {
                userReply: input.autonomous !== true,
              }),
            );
            const namesOf = (matches: (characterId: string) => boolean) =>
              new Set(
                mergedSpeakerNames
                  .filter(({ id }) => matches(id))
                  .map(({ name }) => normalizeTextForMatch(name))
                  .filter(Boolean),
              );
            // A shared display name stays unavailable if any matching character is busy.
            const unavailableNames = namesOf((id) => !isAvailableGroupResponder(id) || sceneBusyIds.has(id));
            // Tags and the `Name:` lines outside them, split as command attribution splits them.
            const { source: spanSource, segments } = parseMergedSpeakerSegments(
              stripLeadingMessageTimestamps(fullResponse),
              namesOf(() => true),
            );
            const isUnavailableName = (name: string | null) =>
              !!name && unavailableNames.has(normalizeTextForMatch(name));
            // Text no named part owns is the turn's own character's: it is saved as theirs and its commands run as
            // theirs. So a reply that names nobody is cut whole when that character is Scene-busy by now (#10131).
            const turnCharacterBusy = !!targetCharId && sceneBusyIds.has(targetCharId);
            const isBlocked = ({ speaker, owner }: { speaker: string | null; owner: string | null }) =>
              isUnavailableName(speaker) || (!owner && turnCharacterBusy);
            const blockedSegments = segments.filter(isBlocked);
            if (blockedSegments.length) {
              // Only the unavailable speakers' parts are cut; the rest of the reply stays (#10125). Text outside a
              // named part stays as well, but when its commands would be credited to an unavailable speaker it loses
              // them here, before the command parse below can credit them to someone else (#10131).
              let kept = "";
              // What is kept, less the text an unavailable speaker owns: the implicit-selfie recovery's text, so their
              // prose cannot become the turn's character's selfie (#10131).
              let eligible = "";
              let keptForeign = false;
              let cursor = 0;
              let keepsText = false;
              for (const segment of segments) {
                const { owner, text, start, end } = segment;
                const foreign = isUnavailableName(owner);
                // The same parser the command parse uses, so nothing it would find is left in that text.
                const left = (part: string) =>
                  isBlocked(segment)
                    ? ""
                    : parsesReplyCommands && foreign
                      ? part.replace(part.trim(), () => parseCharacterCommands(part).cleanContent)
                      : part;
                // Whether the reply keeps text is judged on what is left: a cut command alone is an empty reply.
                const keeps = !!left(text).trim();
                keepsText ||= keeps;
                keptForeign ||= keeps && foreign;
                const gap = spanSource.slice(cursor, start);
                kept += gap + left(spanSource.slice(start, end));
                eligible += gap + (foreign ? "" : left(spanSource.slice(start, end)));
                cursor = end;
              }
              kept = (kept + spanSource.slice(cursor)).replace(/\n\s*\n/g, "\n\n").trim();
              if (keptForeign) selfieRecoveryText = (eligible + spanSource.slice(cursor)).trim();
              fullResponse = keepsText ? kept : "";
              if (!holdForTextRewrite) sendSseEvent(reply, { type: "content_replace", data: fullResponse });
              const sceneBusyNames = namesOf((id) => sceneBusyIds.has(id));
              // Only a character who is really offline gets the offline notice, not one this turn left out.
              const offlineSpeakerNames = namesOf(
                (id) =>
                  !isAvailableGroupResponder(id) &&
                  !sceneBusyIds.has(id) &&
                  conversationCharacterPresenceById.get(id)?.status === "offline",
              );
              const names = [
                ...new Set(blockedSegments.map(({ speaker }) => speaker ?? groupResponderName(targetCharId!))),
              ];
              const sceneNames = names.filter((name) => sceneBusyNames.has(normalizeTextForMatch(name)));
              const offlineNames = names.filter((name) => offlineSpeakerNames.has(normalizeTextForMatch(name)));
              if (sceneNames.length) {
                sendSseEvent(reply, { type: "offline", reason: "scene_busy", characters: sceneNames });
              }
              if (offlineNames.length) sendSseEvent(reply, { type: "offline", characters: offlineNames });
              if (!keepsText) return null;
              contentReplaced = true;
            }
          }
          if (parsesReplyCommands) {
            const parsed = parseConversationReplyCommands(fullResponse, {
              chatId: input.chatId,
              chatMeta,
              charInfo,
              targetCharId,
              speakerAttribution: isGroupChat && groupChatMode === "merged" && chatMode === "conversation",
              speakerNames: mergedSpeakerNames,
              implicitSelfieText: selfieRecoveryText,
              latestUserMessage: input.userMessage,
              selfieImagesDefaultId: selfieFollowsImagesDefault(chatMeta)
                ? ((await connections.getDefaultForImageGeneration())?.id ?? null)
                : null,
            });
            parsedRawCommandCount += parsed.rawCount;
            parsedCommands = parsed.commands;
            parsedCommandCharacterIds = parsed.commandCharacterIds;
            conversationCommandContent = parsed.commandContent;
            fullResponse = parsed.text;
            if (parsed.changed) contentReplaced = true;
          }
          if (roleplayDmCommandsEnabled) {
            const parsed = await parseRoleplayDmReplyCommands(fullResponse, {
              charInfo,
              listCharacters: async () => (await chars.list()) as Array<{ id: string; data?: unknown }>,
            });
            roleplayActivity.push(...parsed.activity);
            if (parsed.commands.length > 0) parsedCommands = [...parsedCommands, ...parsed.commands];
            // Earlier commands' saved text still holds the DM commands this pass removed.
            for (const [item, prefix] of roleplayInlinePrefixes)
              roleplayInlinePrefixes.set(item, parsed.rewrite(prefix));
            for (const [item, place] of roleplayActivityPlaces) roleplayActivityPlaces.set(item, parsed.rewrite(place));
            // A DM's card goes where the narrator wrote it, saved like a whisper's place.
            for (const [item, prefix] of parsed.prefixes) {
              roleplayInlinePrefixes.set(item, prefix);
              roleplayActivityPlaces.set(item, prefix);
            }
            roleplayDmSent.push(...parsed.sent);
            fullResponse = parsed.text;
            if (parsed.changed) contentReplaced = true;
          }

          // A defined intro was written, not cut off: it is kept whole.
          const cleanup = {
            chatId: input.chatId,
            chatMode,
            impersonate: input.impersonate,
            connectedChatId: chat.connectedChatId,
            isGroupChat,
            usesIndividualGroupGeneration,
            targetCharId,
            charInfo,
            trimIncompleteEnding:
              input.trimIncompleteModelOutput && !input.impersonate && definedIntro?.mode !== "defined",
          };
          const cleanedReply = cleanGeneratedReply(fullResponse, cleanup);
          if ("dropped" in cleanedReply) {
            sendSseEvent(reply, { type: "content_replace", data: "" });
            return null;
          }
          const hasMask = [...roleplayInlinePrefixes.keys()].some(({ command }) => command.type === "mask");
          if (cleanedReply.trimmedEnding && hasMask) {
            const whole = cleanGeneratedReply(fullResponse, { ...cleanup, trimIncompleteEnding: false });
            if ("text" in whole)
              dropCutRoleplayMasks(roleplayInlinePrefixes, fullResponse, whole.text, cleanedReply.text);
          }
          fullResponse = cleanedReply.text;
          if (cleanedReply.changed) contentReplaced = true;
          if (chatMode === "conversation" && !input.impersonate) {
            const stickerFix = rewriteStickerNamesWrittenAsEmojis(
              fullResponse,
              conversationAssetVision.stickerPaths,
              conversationAssetVision.emojiPaths,
            );
            if (stickerFix.changed) {
              fullResponse = stickerFix.text;
              contentReplaced = true;
            }
          }
          // The "Trim incomplete sentences" setting shortened the reply; say so rather than cut it silently (#8643).
          if (cleanedReply.trimmedEnding) sendSseEvent(reply, { type: "reply_trimmed" });
          const oocMessages = cleanedReply.oocMessages;

          // The outcome rewrite must see the commands it is asked to retain or reject.
          const gameDraftWithCommands = fullResponse;

          // What the player said they pay on a roll goes on the check, where the reply forgot it.
          if (
            chatMode === "game" &&
            !input.impersonate &&
            chatMeta.gameRuleset &&
            /\[skill_check:/iu.test(fullResponse)
          ) {
            const sheets = await loadGameRulesetSheetContext(db, input.chatId);
            const paid =
              sheets &&
              withAskedBuy(
                fullResponse,
                sheets.definition,
                (await gameRepliesBefore(db, input.chatId, input.regenerateMessageId ?? null)).player ?? "",
                sheets.playerName ?? "",
              );
            if (paid) fullResponse = withPaidCheckOnce(paid, sheets.playerName ?? "");
          }

          // One-request dice: the chance pass, branch arm (#6215)
          // One session per turn, two insertion points. This is the first: before spatial
          // extraction and before the package-verb strip, so a discarded half's commands are
          // gone before anything collects them. The placeholder arm cannot run here — the verb
          // table is not fetched until below — so it runs immediately after that strip instead.
          // The wrapper never throws out: on an internal failure the turn is saved with a notice
          // and the affected tags are left sparse.
          // A failed roll that is paid for now is in the reply before this one.
          const replyBefore = () => {
            const last = chatMessages.filter((message: any) => message.role === "assistant").at(-1);
            return typeof last?.content === "string" ? last.content : undefined;
          };
          const gameChanceSession =
            chatMode === "game" && !input.impersonate && isOneRequestDiceEnabled(chatMeta)
              ? createGameTurnChanceSession({
                  db,
                  chatId: input.chatId,
                  lastReply: replyBefore,
                  playerD20s,
                  roomD20s: roomTurn?.byName,
                  loadModifierContext: async () =>
                    withToldFight(
                      loadSkillCheckModifierContext(
                        db,
                        input.chatId,
                        await turnStartRulesetLive(),
                        input.regenerateMessageId,
                      ),
                    ),
                })
              : null;
          if (gameChanceSession) {
            const branchArm = await runGameTurnChancePass(
              fullResponse,
              gameChanceSession,
              resolveGameTurnBranches,
              "branch",
            );
            if (branchArm.changed) {
              fullResponse = branchArm.content;
              contentReplaced = true;
            }
          }

          if (hierarchicalMapsEnabledForChat && (requestChatMode === "roleplay" || requestChatMode === "game")) {
            const parsedSpatial = extractAssistantSpatialDirective(fullResponse);
            assistantSpatialDirectiveDetected = parsedSpatial.directive !== null;
            // A queued owner movement is the sole spatial mutation for this turn.
            // Still strip any package directive from the visible response, but do
            // not let model output compete with the already accepted route.
            assistantSpatialDirective = shouldSuppressAssistantSpatialMutation(input) ? null : parsedSpatial.directive;
            if (parsedSpatial.matched) {
              fullResponse = parsedSpatial.cleanContent;
              contentReplaced = true;
            }
            if (assistantSpatialDirective) {
              logger.debug(
                "[generate/spatial] Parsed assistant %s directive for chat %s",
                assistantSpatialDirective.type,
                input.chatId,
              );
            } else if (parsedSpatial.directive && shouldSuppressAssistantSpatialMutation(input)) {
              logger.debug(
                input.impersonate
                  ? "[generate/spatial] Stripped impersonated %s directive for chat %s"
                  : "[generate/spatial] Stripped queued owner travel %s directive for chat %s",
                parsedSpatial.directive.type,
                input.chatId,
              );
            }
          }

          // Strip package verbs before looking for roll tags, so a tag inside
          // a verb's argument never rolls. If real dice require new narration,
          // its commands are parsed afresh before any package verb executes.

          // Parse and strip package-declared GM verbs (#5798)
          // Game mode only, and a narrow path of its own: `conversationCommandsEnabled` gates the
          // ENTIRE Conversation command surface, so flipping it here would arm every registered
          // conversation command on every game turn. An impersonated turn is the player writing, not
          // the GM, so it declares nothing. This runs BEFORE the content_replace frame below —
          // anything that must reach the client has to be in `fullResponse` by then.
          if (chatMode === "game" && !input.impersonate && fullResponse) {
            const verbTable = await getGmVerbTable();
            if (verbTable) {
              const verbScan = parseAndStripGmVerbCalls(fullResponse, verbTable);
              collectedGmVerbCalls = verbScan.calls;
              gmVerbRefusals = verbScan.refusals;
              if (verbScan.matched) {
                fullResponse = verbScan.content;
                contentReplaced = true;
              }
            }
          }

          // One-request dice: the chance pass, placeholder arm (#6215)
          // The second insertion point, deliberately right here: a claimed verb and its
          // argument are already gone, so a placeholder written inside a verb's argument is
          // never rolled and the scanner needs no verb-table awareness of its own.
          if (gameChanceSession) {
            const placeholderArm = await runGameTurnChancePass(
              fullResponse,
              gameChanceSession,
              resolveGameTurnPlaceholders,
              "placeholder",
            );
            if (placeholderArm.changed) {
              fullResponse = placeholderArm.content;
              contentReplaced = true;
            }
            // Each substituted placeholder is a real roll, so it rides the same array
            // every other roll in this turn does: into message extra, the dice history and
            // the session log's own 🎲 line. Deliberately WITHOUT the tool_result frame the
            // general dice resolver emits below — that frame pops a full-screen dice card,
            // and a damage number popping one would bury the narration it belongs to.
            toolDiceRollResults.push(...gameChanceSession.diceRolls);
          }

          // Resolve this new segment before content_replace and persistence.
          // A continuation's already-saved segment is never rolled again.
          if ((chatMode === "game" || roleplayRulesetTurn) && !input.impersonate) {
            // The sighted pool is handed to BOTH readers and to nobody else. It is what tells
            // a record the model just wrote apart from one read back out of a saved message:
            // the two are the same bytes, so the distinction is carried out of band rather
            // than by a marker in the text that would change how an older turn reads.
            const dicePoolSession = await ensureGameDicePoolSession();
            const rolled = await resolveSkillCheckTagsInContent(fullResponse, {
              loadContext: async () =>
                withToldFight(
                  loadSkillCheckModifierContext(
                    db,
                    input.chatId,
                    gameChanceSession?.spentLive
                      ? { ...(await turnStartRulesetLive()), ...gameChanceSession.spentLive }
                      : await turnStartRulesetLive(),
                    input.regenerateMessageId,
                  ),
                ),
              chatId: input.chatId,
              // A pushed roll (1.826) starts from the record in the reply before this one.
              lastReply: () => {
                const last = chatMessages.filter((message: any) => message.role === "assistant").at(-1);
                return typeof last?.content === "string" ? last.content : undefined;
              },
              // What a branch arm rolled above stands: the tag pass does not roll it again.
              ...(gameChanceSession
                ? {
                    engineRecords: gameChanceSession.engineRecords,
                    engineDice: gameChanceSession.engineDice,
                    branchResults: gameChanceSession.branchResults,
                    pushesUsed: gameChanceSession.pushesUsed,
                  }
                : {}),
              // Keyed on the pin being PRESENT, not on it resolving. A pin the install cannot
              // honour must still fail closed (the context refuses to load and the checks are
              // saved sparse); treating it as unpinned would roll a ruleset game's checks with
              // the Engine's own arithmetic.
              ...(chatMeta.gameRuleset != null ? { rulesetPinned: true } : {}),
              ...(dicePoolSession ? { pool: dicePoolSession } : {}),
              // A die the Game Master wrote stands only when the player or the Engine threw it this
              // turn: the player's own, a branch check's above, and outside a ruleset game the dice
              // tool's or a placeholder's.
              roomD20s: roomTurn?.byName,
              issuedD20s: checkIssuedD20s(
                chatMeta.gameRuleset != null,
                gameChanceSession?.issuedD20s ?? playerD20s,
                toolDiceRollResults,
              ),
              // The prompt, check and sheet passes share the same catalog entries for this turn.
              loadCatalogs: async () => {
                if (turnRulesetCatalogs) return turnRulesetCatalogs;
                const context = await loadGameRulesetSheetContext(
                  db,
                  input.chatId,
                  turnGameRuleset,
                  input.regenerateMessageId,
                );
                return (turnRulesetCatalogs = context
                  ? await loadTurnRulesetCatalogs(context, fullResponse, { force: true })
                  : {});
              },
            });
            // A check that BOUGHT something (a point of will for an automatic success) paid for it
            // before the dice were thrown, so the points are already gone. That state is what the
            // sheet-command pass below has to start from, or its own writes would put them back.
            if (rolled.live || gameChanceSession?.spentLive)
              checkSpendLive = { ...gameChanceSession?.spentLive, ...rolled.live };
            for (const [who, tracks] of [
              ...Object.entries(gameChanceSession?.endedTracks ?? {}),
              ...Object.entries(rolled.ended ?? {}),
            ])
              noteEndedTracks(checkEnded, who, tracks);
            const generalRolls = resolveGameDiceRequests(
              rolled.content,
              toolDiceRollResults,
              undefined,
              dicePoolSession ?? undefined,
              // A ruleset game's checks were the pass above's alone, on the same terms as its pin.
              chatMeta.gameRuleset != null,
            );
            if (generalRolls.content !== fullResponse) {
              fullResponse = generalRolls.content;
              contentReplaced = true;
            }
            for (const result of generalRolls.diceRolls) {
              toolDiceRollResults.push(result);
              sendSseEvent(reply, {
                type: "tool_result",
                data: {
                  name: "roll_dice",
                  result: JSON.stringify(result),
                  success: true,
                  diceRollResult: result,
                },
              });
            }
            // A defined intro stays as set: its rolls are recorded, its text is not rewritten around them.
            if (
              definedIntro?.mode !== "defined" &&
              // One-request dice (a game's default) settles a roll inside the draft; Roleplay has no such
              // pass, so a ruleset chat always narrates what its dice did, unless its narration is off.
              (roleplayRulesetTurn
                ? chatMeta.gameDiceOutcomeNarration !== false &&
                  Boolean(
                    rolled.resolved ||
                    rolled.untrained ||
                    rolled.unknownRoller ||
                    rolled.notPushable ||
                    generalRolls.rolled,
                  )
                : shouldNarrateGameDiceOutcome(
                    chatMeta,
                    Boolean(
                      rolled.resolved ||
                      rolled.untrained ||
                      rolled.unknownRoller ||
                      rolled.notPushable ||
                      generalRolls.rolled,
                    ),
                  ))
            ) {
              // The first draft predates these results. Rewrite it with the real
              // outcomes in context, including on providers without a tools API.
              const records = [...fullResponse.matchAll(createGameRollTagRegex())].map((match) => match[0]);
              // The draft as it stands now, its chance branches already picked: a cost in the half the
              // dice threw away was never spent.
              const draftForCosts = fullResponse;
              const checks = [...(rolled.results ?? []), ...generalRolls.checkResults];
              const paidCheckCosts = (rolled.results ?? []).flatMap(({ who, spent }) =>
                spent ? [{ who: who ?? null, ...spent }] : [],
              );
              const resolvedSummary = [
                // Each line names its roller, so the sheet commands asked for below land on the right member.
                ...checks.map((check) => `${check.who ? `${check.who}: ` : ""}${formatSkillCheckResultSummary(check)}`),
                ...toolDiceRollResults.map(
                  (result) => `🎲 ${result.label ? `${result.label}: ` : ""}${result.notation} = ${result.total}`,
                ),
              ].join("\n");
              // A prompt that ended on an assistant prefill already holds the start of the draft's
              // turn. Sent as a second assistant message after it, the two turns no longer alternate,
              // which strict Anthropic-format endpoints refuse; the draft takes the prefill's place.
              const prefillTurn = narratorMessages.at(-1);
              const endsOnPrefill = prefillTurn?.role === "assistant" && !prefillTurn.tool_calls?.length;
              const draftTurn: ChatMessage = {
                role: "assistant",
                content:
                  endsOnPrefill && !gameDraftWithCommands.startsWith(prefillTurn.content)
                    ? prefillTurn.content + gameDraftWithCommands
                    : gameDraftWithCommands,
              };
              // The person's turn, the draft and the rewrite instruction can outgrow a prompt that only just fit. A fit
              // error then keeps the real results, as a failed rewrite does, instead of ending the turn.
              let continuationMessages: ChatMessage[] | null = null;
              try {
                continuationMessages = await fitPromptForSend(
                  [
                    ...(endsOnPrefill ? narratorMessages.slice(0, -1) : narratorMessages),
                    draftTurn,
                    {
                      role: "user",
                      content: `${resolvedSummary ? `The engine has now rolled the requested dice:\n${resolvedSummary}` : "The engine has now read the requested checks:\nNo dice were rolled."}${paidCheckCosts.length ? `\nReported check-purchase payments (other check-entry costs may also have been paid): ${JSON.stringify(paidCheckCosts)}` : ""}${generalRolls.unresolved.length ? `\nUnresolved requests:\n${generalRolls.unresolved.join("\n")}` : ""}${rolled.sparse - (rolled.untrained ?? 0) - (rolled.unknownRoller?.count ?? 0) - (rolled.notPushable ?? 0) > 0 ? "\nSome checks could not be rolled and remain unresolved." : ""}${rolled.notPushable ? "\nSome pushes were not made, because your previous reply has no roll of that check by that character to push (or it was already pushed): the earlier roll stands, so narrate it as it was." : ""}${rolled.untrained ? "\nSome checks were not rolled because the character has no training in them: narrate that they could not attempt them." : ""}${rolled.unknownRoller ? "\nSome checks were not rolled because they did not name one party member: leave their outcome open; ask again next turn with who= set to the party member's name." : ""}\n${addressMode === "gm" ? "Rewrite your entire last out-of-character answer using these real results, correcting any contradictory outcome before or after a check. Answer the player's question now." : "Rewrite your entire last narration using these real results, correcting any contradictory outcome before or after a check. Narrate the consequences now."} Do not repeat this player's action, invent numbers, request more rolls, or include dice/check tags: the engine keeps their records. For unresolved requests, leave the outcome open and explain what the player needs to clarify in supported notation. Re-emit every original movement or package command still justified by these outcomes; omit commands invalidated by them.${rewriteKeptCommandsNote(chatMeta.gameRuleset != null)} ${addressMode === "gm" ? "Return only the complete revised out-of-character answer in the game's language, starting directly with the answer" : roleplayRulesetTurn ? "Return only the complete revised reply, starting directly with it" : "Return only the complete revised GM narration in the game's language, starting directly with the scene"}: ${claudeThinksNatively ? "no planning, notes or analysis, only the reply itself" : "any planning goes inside one <think>...</think> block at the very start, never in the narration"}.`,
                    },
                  ],
                  { tools: undefined },
                );
              } catch (err) {
                if (generationSignal.aborted) return null;
                // Only a size failure: anything else (an Advanced Memory snapshot that changed) keeps its own error.
                if (!(err instanceof ContextFitError)) throw err;
                logger.warn(
                  err,
                  "[generate/game] The outcome narration prompt does not fit; preserving the resolved rolls for chat %s",
                  input.chatId,
                );
              }
              // The replacement is a new assistant response; old native parts
              // and reasoning envelopes cannot describe it.
              geminiResponseParts = null;
              chatCompletionsReasoning = null;
              encryptedReasoningItems = undefined;
              let narration = "";
              if (continuationMessages) {
                logPromptSentToModel(continuationMessages, "Game narration after engine rolls");
                rememberMainPromptPreviewForAgents(continuationMessages);
                const followup = provider.chat(continuationMessages, {
                  ...textChatOptions,
                  maxTokens: effectiveMaxTokensForSend,
                  maxContext: maxContextForSend,
                  encryptedReasoningItems: undefined,
                });
                try {
                  let next = await withLlmRequestTimeout(chatGenerationTimeoutMs, () => followup.next());
                  while (!next.done) {
                    if (generationSignal.aborted) return null;
                    narration += next.value;
                    next = await withLlmRequestTimeout(chatGenerationTimeoutMs, () => followup.next());
                  }
                  finishReason = next.value?.finishReason;
                  recordRequestUsage(next.value || undefined);
                  const thinking = extractLeadingThinkingBlocks(narration, customThinkingTags);
                  narration = thinking.content;
                  if (thinking.thinking) fullThinking = [fullThinking, thinking.thinking].filter(Boolean).join("\n\n");
                  if (addressMode !== "gm") {
                    const writtenPlan = extractLeadingGmPlanning(narration);
                    narration = writtenPlan.content;
                    if (writtenPlan.planning)
                      fullThinking = [fullThinking, writtenPlan.planning].filter(Boolean).join("\n\n");
                  }
                  narration = stripStrayRuleLines(narration);
                } catch (err) {
                  if (generationSignal.aborted) return null;
                  geminiResponseParts = null;
                  chatCompletionsReasoning = null;
                  encryptedReasoningItems = undefined;
                  logger.warn(
                    err,
                    "[generate/game] Outcome narration failed; preserving the resolved rolls for chat %s",
                    input.chatId,
                  );
                  narration = "";
                  gameOutcomeNarrationFailed = true;
                } finally {
                  await followup.return?.().catch((closeError: unknown) => {
                    logger.warn(closeError, "[generate/game] Failed to close the outcome narration stream");
                  });
                }
              }
              // Keep the engine's records exactly once, even if the rewrite
              // echoed or changed them. On failure, save the real results rather
              // than the first draft's guessed outcome or a partial replacement.
              narration = narration.replace(createGameRollTagRegex(), "").trim();
              if (!narration) {
                gameOutcomeNarrationFailed = true;
                sendSseEvent(reply, { type: "game_outcome_narration_failed", data: { chatId: input.chatId } });
              }
              debugLog("[generate/game/raw] rewrite after rolls: %s", narration);
              brokenTurn =
                addressMode === "gm" ? null : gameBrokenTurn(narration, { thinkingLifted: false, finishReason });
              // What the draft spent to act at all, and what it traded, happen whatever the dice say,
              // even where the rewrite left them out or failed.
              narration = keepDraftCosts(
                draftForCosts,
                narration,
                persona ? personaName : null,
                chatMeta.gameRuleset != null,
              ).trim();
              narration = leftToStory(narration);
              fullResponse = [narration, ...records].join("\n");
              if (hierarchicalMapsEnabledForChat) {
                const spatial = extractAssistantSpatialDirective(fullResponse);
                assistantSpatialDirectiveDetected = spatial.directive !== null;
                assistantSpatialDirective = shouldSuppressAssistantSpatialMutation(input) ? null : spatial.directive;
                fullResponse = spatial.cleanContent;
              }
              collectedGmVerbCalls = [];
              gmVerbRefusals = [];
              if (gmVerbTable) {
                const verbs = parseAndStripGmVerbCalls(fullResponse, gmVerbTable);
                collectedGmVerbCalls = verbs.calls;
                gmVerbRefusals = verbs.refusals;
                fullResponse = verbs.content;
              }
              if (chatMode === "game") {
                // The rewrite writes rolls of its own, as the draft did: a heal's dice in the story and on the sheet.
                const session = gameChanceSession ?? createGameTurnChanceSession({ db, chatId: input.chatId });
                const before = session.diceRolls.length;
                const rewritten = await runGameTurnChancePass(
                  fullResponse,
                  session,
                  resolveGameTurnPlaceholders,
                  "placeholder",
                );
                fullResponse = rewritten.content;
                toolDiceRollResults.push(...session.diceRolls.slice(before));
              }
              contentReplaced = true;
              durationMs = Date.now() - genStartTime;
            }
          }

          // The GM can give a guest an item without being allowed to speak for them. Speaker
          // matching stays limited to AI companions, but equipment and bags include every seat.
          const inventoryParty = {
            player: gameStandIn ?? (personaName || undefined),
            members: roomPolicy
              ? [
                  ...canonicalGamePartyNames,
                  ...roomPolicy.participants.filter((p) => !p.isHost).map((p) => p.persona.name),
                ]
              : canonicalGamePartyNames,
          };
          // Ruleset sheet commands (Game mode)
          // After every rewrite above, so only the commands of the reply that is actually saved
          // apply. They are measured against the live state this turn STARTED with: the row of
          // the message before it, or, for a continuation, the row the continued message already
          // has. That is what keeps a swipe or a regenerated turn from spending twice.
          let rulesetSheetTurn: GameRulesetSheetTurn | null = null;
          // Kept for the inventory tags below, which use items onto the same sheets.
          let turnSheetContext: GameRulesetSheetContext | null = null;
          if ((chatMode === "game" || roleplayRulesetTurn) && !input.impersonate && chatMeta.gameRuleset != null) {
            // Purchases the checks above already paid for, folded onto the turn's starting state
            // one character at a time, so a member nobody spent for is untouched.
            const withSpends = (base: RulesetLiveStates | null) =>
              checkSpendLive ? { ...(base ?? {}), ...checkSpendLive } : base;
            try {
              const sheetContext = await loadGameRulesetSheetContext(
                db,
                input.chatId,
                turnGameRuleset,
                input.regenerateMessageId,
                // What the reply puts on counts on the sheets its commands read.
                {
                  content: fullResponse,
                  party: inventoryParty,
                },
              );
              if (sheetContext) sheetContext.ended = checkEnded;
              turnSheetContext = sheetContext;
              if (sheetContext) {
                // What the places the party has been in did to it (1.362), applied with the reply's own.
                const thrown = toldRound && fullResponse.trim() ? writeToldRound(toldRound, fullResponse) : undefined;
                if (thrown) {
                  fullResponse = thrown.content;
                  toldItems = thrown.items;
                  // Whoever a friend's healing got up first has no dying save to make: two failures stood on the sheet of
                  // somebody who was already back in the fight.
                  narratedSaves = narratedSaves.filter(({ name }) => !thrown.raised?.includes(name));
                  gameFightRound = {
                    ...thrown.shown,
                    lines: [...narratedSaves.map(({ line }) => line), ...thrown.shown.lines],
                  };
                  sheetContext.engineTags = thrown.sheet.match(/\[sheet:[^\]]*\]/gu) ?? [];
                  contentReplaced = true;
                }
                if (narratedSaves.length)
                  sheetContext.savesFailed = Object.fromEntries(
                    narratedSaves.map((save) => [normalizeCharacterLookupName(save.name), save.failures]),
                  );
                const storySheet = fullResponse.trim()
                  ? [thrown?.sheet, (await turnStory())?.turn.sheet, ...narratedSaves.map((save) => save.sheet)]
                      .filter(Boolean)
                      .join(" ")
                  : "";
                if (storySheet) {
                  fullResponse = `${storySheet}\n\n${fullResponse}`;
                  contentReplaced = true;
                }
                const withRolls = tellFoeRolls(fullResponse, foeRolls);
                if (withRolls !== fullResponse) {
                  fullResponse = withRolls;
                  contentReplaced = true;
                }
                rulesetSheetTurn = applyGameRulesetSheetTurn(
                  sheetContext,
                  fullResponse,
                  // The same turn-start state the check pass read, with whatever it already spent
                  // laid over it, so the two passes of one turn cannot begin from two balances.
                  withSpends(await turnStartRulesetLive()),
                  (turnRulesetCatalogs ??= await loadTurnRulesetCatalogs(sheetContext, fullResponse)),
                );
                // Items used later in this reply read the build the advancement pass left.
                turnSheetContext = {
                  ...sheetContext,
                  cards: sheetContext.cards.map((card) => ({
                    ...card,
                    build: rulesetSheetTurn!.builds[normalizeCharacterLookupName(card.name)] ?? card.build,
                  })),
                };
                if (rulesetSheetTurn.content !== fullResponse) {
                  fullResponse = rulesetSheetTurn.content;
                  contentReplaced = true;
                }
              }
            } catch (err) {
              // The reply is saved as the Game Master wrote it; the commands stay unapplied.
              if (!rulesetSheetTurn) toldItems = [];
              logger.error(err, "[game/sheet] Could not load the sheet context for chat %s", input.chatId);
            }
          }

          let rulesetClocksAfterTurn: RulesetClocks | undefined;
          if (turnSheetContext?.definition.clocks) {
            const clockTurn = applyClockCommandTags(
              fullResponse,
              turnSheetContext.definition,
              parseStoredRulesetClocks((await turnStartRulesetSnapshot())?.rulesetClocks),
            );
            rulesetClocksAfterTurn = clockTurn.clocks;
            if (clockTurn.content !== fullResponse) {
              fullResponse = clockTurn.content;
              contentReplaced = true;
            }
          }

          // Inventory tags (Game mode)
          // After every rewrite above, like the sheet commands: each `[inventory:]` tag is answered
          // with what really happened, so a refusal is read back next turn and the client only
          // announces. A regenerated telling starts from where its turn began when the stacks are
          // still what the telling it replaces left (`gameInventoryTellingStart`), so tellings never
          // add up. The answers are worked out here, on the stacks as they are, so the reply is saved
          // with them; the stacks themselves only change once the reply is saved (below), so a reply
          // that is never saved changes nothing.
          // The world's people this reply named, tracked once it is saved.
          let worldNpcsNamed: { world: GameWorld; people: WorldPerson[] } | undefined;
          let inventoryTurn: {
            requested: string;
            preview: string;
            telling: Parameters<typeof gameInventoryTellingStart>[2];
            party: { player?: string; members: string[] };
            tellsInventory: boolean;
            advance?: (
              stacks: ReturnType<typeof normalizeGameInventoryStacks>,
            ) => ReturnType<typeof elapsedGameInventory>;
            stackIds: () => () => string;
            /** The ruleset's items, which a name the Game Master writes may be. */
            rules?: RulesetItemBook;
            messageId: string | null;
            /** The swipe a regenerated or continued telling replaced or added to. */
            replaced: number | null;
            /** What a `use` works on: the sheets as the sheet commands left them, and the dice's seed,
             *  so the answers worked out now and once the reply is saved roll the same. */
            uses?: {
              context: GameRulesetSheetContext;
              live: RulesetLiveStates;
              seed: number;
              /** The rests the turn's sheet commands took, whose charges come back to what is carried. */
              rests: Array<{ who: string; rest: string }>;
              /** The priced materials the turn's casts used up (1.790), taken off what is carried. */
              materials: RulesetMaterialTaken[];
              /** What a told fight's round left in the items it was fought with. */
              items: RulesetFightItemChange[];
            };
            /** What a `[loot:]` rolls: the ruleset its tables are in, and the dice's seed. */
            loot?: { definition: RulesetDefinition; seed: number };
            /** Makes the market the reply's buys and sales are priced at (#6917, #6934): a fresh one for
             *  each reading, since a market counts what the reply buys and sells. */
            market?: () => GameInventoryMarket;
          } | null = null;
          // Before the story's own gifts join the reply: a mark of one the Game Master wrote is dropped.
          if (chatMode === "game" && /\bsource\s*=\s*["']?story/i.test(fullResponse)) {
            const unmarked = dropForgedStorySources(fullResponse);
            if (unmarked !== fullResponse) {
              fullResponse = unmarked;
              contentReplaced = true;
            }
          }
          // Place tags (#6917)
          // Where the scene is, for a ruleset with a market or a game with a world: the last place the
          // player's visible messages said (not the telling a regeneration replaces), then the reply's
          // own, each answered in place. The reply's buys are priced at the place it leaves the party
          // in. A name the world lists takes its size from the world.
          let turnPlace: GamePlace | null = null;
          let turnPlaceBefore: GamePlace | null = null;
          let turnToldWalk: WorldWalk | null = null;
          let turnToldVisit: WorldTownVisit | null = null;
          let turnClockDays = 0;
          // A game with no ruleset has its setting kit's market.
          const turnKitItems =
            chatMode === "game" && !input.impersonate && chatMeta.gameRuleset == null
              ? worldKitItems(marinaraGameWorldKit(chatMeta))
              : undefined;
          const turnMarket =
            chatMode === "game" && !input.impersonate && turnGameRuleset?.status === "ok"
              ? turnGameRuleset.definition.items?.market
              : turnKitItems?.definition.items?.market;
          const turnWorld =
            chatMode === "game" && !input.impersonate ? await loadGameWorld(db, input.chatId, chatMeta) : null;
          let turnPresent: WorldPresent | undefined;
          // The Game Master's replies before this one (a regeneration's before the telling it replaces).
          let turnReplies: Awaited<ReturnType<typeof gameRepliesBefore>> | undefined;
          if (turnMarket || turnWorld) {
            const replies = await gameRepliesBefore(db, input.chatId, input.regenerateMessageId ?? null);
            turnReplies = replies;
            turnPlace = worldPlaceInForce(
              turnWorld,
              lastGamePlace(replies.scoped),
              (await ownerSpatialProjectionPromise)?.currentLocationId,
              turnMarket?.places,
            );
            turnPlaceBefore = turnPlace;
            // What the reply does to the world: each world tag answered in place against
            // the world as the replies before it left it, before its place tags, so a place it adds is
            // a place it can go.
            if (turnWorld) {
              // The walk this turn tells, its days and where it ended, then the visit in town, answered with the reply, so the world, the place and the map follow: a named place
              // visited is where the reply leaves the party unless the Game Master's own place tags say
              // otherwise. Never on a reply with nothing to tell.
              const walk = await turnWalkPromise;
              const visit = await turnVisitPromise;
              const visitTown = visit
                ? worldTown(turnWorld, visit.settlementId, worldPresent(turnWorld, replies.ledger))
                : null;
              let walkTags = "";
              let visitTags = "";
              if (walk && fullResponse.trim()) {
                walkTags = worldWalkTags(turnWorld, walk);
                turnToldWalk = walk;
              }
              if (visit && visitTown && fullResponse.trim()) {
                visitTags = worldTownVisitTags(visitTown, visit);
                turnToldVisit = visit;
              }
              // In the order they happened, so the place the reply leaves the party in is the last one.
              const told =
                walk && visit && visit.settlementId !== walk.to ? visitTags + walkTags : walkTags + visitTags;
              // The story: the Game Master's own story tags answered first, against the story
              // as this turn's trips left it; then what the turn tripped goes before the reply, after the
              // walk and the visit it may have tripped on.
              const storyTurnTold = await turnStory();
              const story = storyTurnTold?.story ?? gameStoryFromMetadata(chatMeta, turnWorld);
              if (/\[story:/i.test(fullResponse)) {
                // Without a story, nothing answers them: refused, so none can count if a story comes later.
                const answered = story
                  ? applyStoryTags(
                      fullResponse,
                      story,
                      turnWorld,
                      storyTurnTold?.turn.state ?? storyState(story, readStoryLedger(replies.all)),
                      storyTurnTold?.turn.tripped,
                      storyTurnTold?.item,
                      storyTurnTold
                        ? Object.assign(new Set(storyTurnTold.turn.party), {
                            partySize: storyTurnTold.turn.partySize,
                          })
                        : undefined,
                    )
                  : refuseStoryTags(fullResponse);
                if (answered !== fullResponse) {
                  fullResponse = answered;
                  contentReplaced = true;
                }
              }
              const storyPrefix = storyTurnTold && fullResponse.trim() ? storyTurnTold.turn.prepend : "";
              if (told || storyPrefix) {
                fullResponse = `${told}${storyPrefix}${fullResponse}`;
                contentReplaced = true;
              }
              if (storyPrefix) turnShownScenes = storyTurnTold!.turn.shown;
              const ledger = replies.ledger;
              if (/\[world:/i.test(fullResponse)) {
                const answered = applyWorldTags(fullResponse, turnWorld, ledger);
                if (answered !== fullResponse) {
                  fullResponse = answered;
                  contentReplaced = true;
                }
              }
              turnPresent = worldPresent(turnWorld, [...ledger, ...readWorldLedger([fullResponse])]);
              // The days the Game Master's telling passed (not the walk's, already on the clock) move the
              // game's clock, on a new turn: a regeneration does not move it again.
              // ponytail: a regeneration that tells other days leaves the clock as the first telling set
              // it (the HUD's day editor corrects it); per-reply clock deltas would undo and redo it.
              if (!input.regenerateMessageId) {
                const told = readWorldLedger([fullResponse]).reduce((sum, entry) => sum + (Number(entry.days) || 0), 0);
                turnClockDays = Math.max(0, told - (turnToldWalk ? Math.round(turnToldWalk.days) : 0));
              }
            }
            if (/\[place:/i.test(fullResponse)) {
              const placed = applyGamePlaceTags(
                fullResponse,
                (word) => (turnMarket ? rulesetMarketPlace(turnMarket, word) : worldKitSize(turnWorld!.kit, word)),
                turnWorld ? (name) => worldPlaceForTag(turnWorld, name, turnMarket?.places, turnPresent) : undefined,
              );
              if (placed.content !== fullResponse) {
                fullResponse = placed.content;
                contentReplaced = true;
              }
              if (placed.place) turnPlace = placed.place;
              // The map follows the story: a world place the reply names, when the game's
              // atlas has it, is the reply's move on the map unless the reply made one of its own.
              // A market game without a world answers place tags too, and has no world places to map.
              const mapped =
                turnWorld && placed.place?.name ? worldPlaceByName(turnWorld.world, placed.place.name) : undefined;
              if (
                mapped &&
                hierarchicalMapsEnabledForChat &&
                !assistantSpatialDirective &&
                !shouldSuppressAssistantSpatialMutation(input) &&
                // By id alone, as the place in force reads the map: the player may rename it.
                parseStoredSpatialDefinition(chatMeta)?.locations.some((location) => location.id === mapped.id)
              ) {
                assistantSpatialDirective = { type: "move", destinationId: mapped.id };
              }
            }
          }
          // The past the reply asks for: answered in place, carried on the next turn.
          if (turnWorld && /\[history:/i.test(fullResponse)) {
            const asked = applyWorldHistoryTags(fullResponse, turnWorld);
            if (asked !== fullResponse) {
              fullResponse = asked;
              contentReplaced = true;
            }
          }
          // People the reply brings in: one of the people of the place the scene was in,
          // or moved to, named in full, becomes a tracked NPC with the world's id and sheet, once.
          if (turnWorld) {
            const startPlace = turnWorld.world.places.find((place) => place.id === turnWorld.world.startId);
            // Where the scene is now first, so a name both places have is the person here.
            const placeIds = [turnPlace, turnPlaceBefore].flatMap((place) => {
              const found = place?.name
                ? (worldPlaceByName(turnWorld.world, place.name) ??
                  (turnPresent ? worldAddedPlace(turnWorld, turnPresent, place.name)?.within : undefined))
                : startPlace;
              return found ? [found.id] : [];
            });
            const named = worldPeopleNamed(turnWorld, placeIds, fullResponse);
            // Tracked once the reply is saved (below), so a discarded or stopped reply adds nobody.
            if (named.length > 0) worldNpcsNamed = { world: turnWorld, people: named };
          }
          // An Experience's companions keep up with the party's level (1.347).
          if (chatMode === "game" && !input.impersonate && chatMeta.gameMapPack && chatMeta.gameRuleset != null) {
            try {
              await syncCompanionSheets(db, input.chatId, chatMeta);
            } catch (error) {
              logger.warn(error, "[generate] Could not bring the Experience's companions up to the party's level");
            }
          }
          const tellsInventory = /\[(?:inventory|loot):/i.test(fullResponse);
          // A rest the sheet commands took may bring charges back to what the rested carry.
          const turnRests = rulesetSheetTurn?.rests ?? [];
          // A priced material a cast used up (1.790) comes out of the bag.
          const turnMaterials = rulesetSheetTurn?.materials ?? [];
          // Every Game Master turn out of a fight takes time (the owner's call, 2027-01-02): the kind its [time:] tag
          // names, or a talk's. A walk or told days already moved the clock, and a regeneration or a continuation
          // does not move it again.
          const turnClockMinutes =
            chatMode === "game" &&
            !input.impersonate &&
            !input.regenerateMessageId &&
            !input.continueMessageId &&
            chatMeta.gameActiveState !== "combat" &&
            !turnToldWalk &&
            !(turnClockDays > 0) &&
            fullResponse.trim()
              ? gameTurnMinutes(fullResponse)
              : 0;
          // A room's bag ages inside the turn's own save, by the days and minutes the turn took.
          const ageRoomBag =
            !!roomPolicy && (turnClockDays > 0 || turnClockMinutes > 0) && turnGameRuleset?.status === "ok";
          const retellsInventoryTurn =
            !!input.regenerateMessageId &&
            readGameInventoryTurn(chatMeta.gameInventoryTurn)?.messageId === input.regenerateMessageId;
          if (
            chatMode === "game" &&
            !input.impersonate &&
            (tellsInventory ||
              retellsInventoryTurn ||
              ageRoomBag ||
              turnRests.length > 0 ||
              turnMaterials.length > 0 ||
              toldItems.length > 0)
          ) {
            try {
              const party = inventoryParty;
              const retoldId = input.regenerateMessageId ?? input.continueMessageId ?? null;
              const retold = retoldId ? await chats.getMessage(retoldId) : null;
              const telling = retold
                ? {
                    kind: input.regenerateMessageId ? ("regenerate" as const) : ("continue" as const),
                    messageId: retold.id,
                    replaced: retold.activeSwipeIndex ?? 0,
                    replacedContent: typeof retold.content === "string" ? retold.content : "",
                  }
                : ({ kind: "new" } as const);
              const current = await chats.getById(input.chatId);
              const currentMeta =
                typeof current?.metadata === "string"
                  ? (JSON.parse(current.metadata || "{}") as Record<string, unknown>)
                  : ((current?.metadata ?? {}) as Record<string, unknown>);
              // What a won fight already dropped is not added again by the reply to its recap.
              const recap = [...allChatMessages].reverse().find((message) => message.role === "user");
              const requested = dropGameLootRepeats(
                fullResponse,
                typeof recap?.content === "string" ? recap.content : "",
              );
              const rules =
                tellsInventory || ageRoomBag || turnRests.length > 0 || turnMaterials.length > 0 || toldItems.length > 0
                  ? await loadGameInventoryItemBook(
                      db,
                      { metadata: currentMeta, resolved: turnGameRuleset, playerName: personaName || null },
                      "game-master",
                    )
                  : undefined;
              // The journey ages the bag the party left with, before any gifts on arrival.
              const definition = turnGameRuleset?.status === "ok" ? turnGameRuleset.definition : null;
              const elapsedSeed = ageRoomBag ? rollDieSecurely(2 ** 31 - 1) - 1 : null;
              const advance =
                elapsedSeed !== null && definition && rules
                  ? (stacks: ReturnType<typeof normalizeGameInventoryStacks>) =>
                      elapsedGameInventory(
                        stacks,
                        definition,
                        rules.itemOf,
                        turnClockDays * 1440 + turnClockMinutes,
                        rulesetCombatRoller(elapsedSeed, 0),
                      )
                  : undefined;
              const currentStacks = normalizeGameInventoryStacks(currentMeta.gameInventory);
              const plan = gameInventoryTellingStart(
                readGameInventoryTurn(currentMeta.gameInventoryTurn),
                advance?.(currentStacks).stacks ?? currentStacks,
                telling,
              );
              const uses =
                rules && turnSheetContext && rulesetSheetTurn
                  ? {
                      context: turnSheetContext,
                      live: rulesetSheetTurn.live,
                      seed: rollDieSecurely(2 ** 31 - 1) - 1,
                      rests: turnRests,
                      materials: turnMaterials,
                      items: toldItems,
                    }
                  : undefined;
              const loot =
                turnGameRuleset?.status === "ok" && turnGameRuleset.definition.items?.lootTables?.length
                  ? { definition: turnGameRuleset.definition, seed: rollDieSecurely(2 ** 31 - 1) - 1 }
                  : undefined;
              // A seller's `only` reads the turn's own live state, as the items this reply uses do.
              const marketDay =
                rules && turnMarket && !turnKitItems
                  ? await gameMarketDayFor(
                      db,
                      input.chatId,
                      input.regenerateMessageId ?? null,
                      requested,
                      rules,
                      turnPlace,
                    )
                  : undefined;
              // A fresh market for each reading, as the ruleset's is: a market counts what the reply buys.
              const kitMarket =
                rules && turnMarket && turnKitItems ? loadGameKitMarket(turnKitItems, rules, turnPlace) : undefined;
              const market =
                kitMarket && rules && turnKitItems
                  ? () => loadGameKitMarket(turnKitItems, rules, turnPlace) ?? kitMarket
                  : rules && marketDay
                    ? await loadGameMarket(
                        db,
                        input.chatId,
                        turnGameRuleset,
                        rules,
                        marketDay.place,
                        rulesetSheetTurn?.live ?? {
                          ...((await turnStartRulesetLive()) ?? {}),
                          ...(checkSpendLive ?? {}),
                        },
                        marketDay.day,
                      )
                    : undefined;
              // A new item's rolled charges depend on its stack ID. Replay the same sequence
              // in the preview and the save, even when the reply uses what it just acquired.
              const stackSeed = newId();
              const stackIds = () => {
                let serial = 0;
                return () => `st-${stackSeed}-${++serial}`;
              };
              const preview = tellsInventory
                ? applyGameInventoryTags(
                    requested,
                    plan.start,
                    party,
                    stackIds(),
                    rules,
                    uses && rules
                      ? gameInventoryItemUser(uses.context, rules.itemOf, uses.live, uses.seed).useItem
                      : undefined,
                    loot ? gameLootTagRoller(loot.definition, rules, loot.seed) : undefined,
                    market?.(),
                  ).content
                : requested;
              if (preview !== fullResponse) {
                fullResponse = preview;
                contentReplaced = true;
              }
              inventoryTurn = {
                requested,
                preview,
                telling,
                party,
                tellsInventory,
                stackIds,
                advance,
                ...(rules ? { rules } : {}),
                ...(uses ? { uses } : {}),
                ...(loot ? { loot } : {}),
                ...(market ? { market } : {}),
                messageId: retold?.id ?? null,
                replaced: retold ? (retold.activeSwipeIndex ?? 0) : null,
              };
            } catch (err) {
              // Nothing is carried out, and the reply says so: no tag in it may read as done.
              logger.error(err, "[game/inventory] Could not read the inventory for chat %s", input.chatId);
              if (ageRoomBag) throw err;
              inventoryTurn = null;
              const refused = refuseGameInventoryTags(fullResponse, "unapplied");
              if (refused !== fullResponse) {
                fullResponse = refused;
                contentReplaced = true;
              }
            }
          }

          // One-request dice: the turn notice (#6215)
          // Sibling of the narration-failure notice above: a clean turn records nothing, and a
          // turn where something could not be rolled says so in plain words instead of leaving
          // the player to guess. The saved flag rides on the message extra; the frame is for the
          // live session log.
          if (gameChanceSession) {
            gameDiceTurnNotice = summarizeGameDiceTurn(gameChanceSession, gameDicePoolSession);
            if (gameDiceTurnNotice) {
              sendSseEvent(reply, {
                type: "game_dice_turn_notice",
                data: { chatId: input.chatId, ...gameDiceTurnNotice },
              });
            }
          }

          // Package-declared GM verb execution (Game mode) (#5798)
          // Its own execution site, deliberately not the Conversation command block below: that one
          // brackets its work in assistant_commands_start/_end frames the game client does not
          // consume, and it never runs in game mode at all.
          //
          // A closure rather than one inline block because the turn reaches this from two places —
          // the saved-message path and the hidden-anchor path a verb-only turn takes, which returns
          // before the saved-message path is ever reached. The verbs are validated identically on
          // both; only the turn reference they claim against differs.
          //
          // Nothing runs on an aborted turn. For a state verb that is a policy choice — a stopped
          // turn must not change the world. For an event verb it is not a choice at all: the client
          // has dropped the stream, so the frame would evaporate unlogged.
          const executeCollectedGmVerbCalls = async (turnRef: { messageId: string; swipeIndex: number }) => {
            if (collectedGmVerbCalls.length > 0 && gmVerbTable && !generationSignal.aborted) {
              let gmVerbMetadataWritten = false;
              await executeGmVerbCalls({
                calls: collectedGmVerbCalls,
                table: gmVerbTable,
                turn: { chatId: input.chatId, ...turnRef },
                store: chats,
                reply,
                onMetadataWritten: () => {
                  gmVerbMetadataWritten = true;
                },
              });
              if (gmVerbMetadataWritten) {
                // The payload is inert — the client handler reads only the event type and refetches
                // the chat, which re-delivers the whole metadata object to the package's surface as
                // props. It rides along for debuggability, not because anything consumes it.
                sendSseEvent(reply, {
                  type: "metadata_patch",
                  data: { source: "gm_verb", packageId: gmVerbTable.packageId },
                });
              }
            }
          };

          // Scripts set to change the saved message rewrite the new reply once, before it is saved.
          if (fullResponse) {
            const savedMessageText = applyRegexScriptsToSavedMessage(
              fullResponse,
              await getPromptRegexScripts(),
              input.impersonate ? "user_input" : "ai_output",
              {
                resolveMacros: (value, randomSeed) =>
                  resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
                targetCharacterId: targetCharId,
                targetPromptPresetId: presetId ?? null,
              },
            );
            if (savedMessageText !== fullResponse) {
              fullResponse = savedMessageText;
              contentReplaced = true;
            }
          }

          if (contentReplaced) {
            if (!holdForTextRewrite) {
              sendSseEvent(reply, { type: "content_replace", data: fullResponse });
            }
          }

          const sceneCommandIndex = parsedCommands.findIndex((command) => command.type === "scene");
          const sceneCommand = parsedCommands[sceneCommandIndex];
          const sceneCharacterId = parsedCommandCharacterIds?.[sceneCommandIndex] ?? targetCharId;
          const sceneRequest =
            chatMode === "conversation" && !input.impersonate && sceneCommand?.type === "scene"
              ? {
                  prompt: sceneCommand.scenario,
                  background: sceneCommand.background ?? null,
                  planHint: sceneCommand.plan ?? null,
                  initiatorCharId: sceneCharacterId,
                  initiatorCharName: charInfo.find((character) => character.id === sceneCharacterId)?.name ?? null,
                  connectionId: connId,
                }
              : null;

          const saveTurnDicePool = async (db: DB, messageId: string, swipeIndex: number) => {
            if (!gameDicePoolSession) return;
            const turn = serializeGameDicePoolTurn(gameDicePoolSession);
            const pools = createGameDicePoolsStorage(db);
            const save = () =>
              pools.save({
                chatId: input.chatId,
                messageId,
                swipeIndex,
                pool: turn.pool,
                consumed: turn.consumed,
              });
            try {
              return await save();
            } catch (err) {
              logger.error(err, "[game/dice-pool] Could not save the pool row for chat %s", input.chatId);
              // Retry the same idempotent upsert inside the room transaction. A persistent
              // failure must not commit a reply that can spend the previous pool twice.
              if (roomPolicy && chatMode === "game") return save();
            }
          };

          // The turn spends from its starting sheet, but new room snapshots inherit any
          // locks or tracker edits the host saved while the model was answering.
          const turnBase = async (tx?: DB) => {
            if (!tx || !baseGameStateSnapshot?.id) return newReplyBase();
            const current = await createGameStateStorage(tx).getById(baseGameStateSnapshot.id, input.chatId);
            if (!current) throw new Error("The shared Game tracker changed during this turn.");
            return projectGameSnapshotLocation(current, await ownerSpatialProjectionPromise);
          };

          // A party's clock, consumed walk and aged bag must survive the same interruption.
          // The hour this turn's clock reached, for a reply row the sheet save makes after the clock was saved.
          let turnRowTime: string | undefined;
          // Whether the reply had its own row when the clock was saved (the clock save wrote the hour on it then).
          let turnRowHadTime = false;
          const saveTurnClock = async (
            store: typeof chats,
            messageId: string,
            swipeIndex: number,
            tx?: DB,
            // the reply's earlier parts (Advanced Memory splits a long reply) whose own words add memories
            rememberingParts: readonly string[] = [],
          ) => {
            // The day a reply that adds memories was told on, kept with it (game-memories.ts).
            const remembers = chatMode === "game" && /\[remember:/iu.test(fullResponse);
            // Where the party stood and the week the reply was told in: the next turn reads an arrival and a new week
            // against them, and a retry or a regeneration reads the turn before again.
            const clockDay = (chatMeta.gameTime as GameTime | undefined)?.day;
            const turnTold =
              chatMode === "game" && !input.impersonate
                ? {
                    ...((chatMeta.gameMap as { partyPosition?: unknown } | undefined)?.partyPosition !== undefined
                      ? {
                          mapAt: (chatMeta.gameMap as { partyPosition?: unknown }).partyPosition,
                          // (which map: two maps can share a cell or a node id)
                          ...(typeof (chatMeta.gameMap as { id?: unknown }).id === "string"
                            ? { mapId: (chatMeta.gameMap as { id: string }).id }
                            : {}),
                        }
                      : {}),
                    bondWeek: gameBondWeek(typeof clockDay === "number" && Number.isFinite(clockDay) ? clockDay : 1),
                  }
                : null;
            if (
              !turnToldWalk &&
              !turnToldVisit &&
              !(turnClockDays > 0) &&
              !(turnClockMinutes > 0) &&
              !remembers &&
              !turnTold
            )
              return;
            // Cleared first, so a failed write never leaves a told walk pending to be told twice.
            let clock: GameTime | undefined;
            let savedTime: unknown = chatMeta.gameTime;
            await store.patchMetadata(
              input.chatId,
              (fresh) => {
                savedTime = fresh.gameTime;
                return {
                  ...(turnToldWalk && worldWalkFromMetadata(fresh)?.id === turnToldWalk.id
                    ? { gameWorldWalk: null }
                    : {}),
                  ...(turnToldVisit && worldTownVisitFromMetadata(fresh)?.id === turnToldVisit.id
                    ? { gameTownVisit: null }
                    : {}),
                  ...(turnClockDays > 0 || turnClockMinutes > 0
                    ? {
                        gameTime: (clock = addMinutes(
                          // (a game whose clock was never set starts from the tracker's hour, not from 08:00)
                          (fresh.gameTime as GameTime) ??
                            gameTimeFromLabel(baseGameStateSnapshot?.time) ??
                            createInitialTime(),
                          turnClockDays * 24 * 60 + turnClockMinutes,
                        )),
                      }
                    : {}),
                };
              },
              { metadataQueueHeld: !!tx },
            );
            const toldDay = remembers ? (clock ?? (chatMeta.gameTime as GameTime | undefined))?.day : undefined;
            // A regenerated reply keeps the minutes its turn first put on the clock (only the extra, not the clock).
            const turnMinutesTold =
              turnClockDays * 24 * 60 + turnClockMinutes ||
              (input.regenerateMessageId
                ? ((await store.getSwipes(messageId))
                    .map((swipe) => parseExtra(swipe.extra)[GAME_TURN_MINUTES_EXTRA])
                    .find((minutes): minutes is number => typeof minutes === "number" && minutes > 0) ?? 0)
                : 0);
            if (
              turnToldWalk ||
              turnToldVisit ||
              typeof toldDay === "number" ||
              turnTold ||
              turnMinutesTold > 0 ||
              input.continueMessageId
            ) {
              // On the swipe just saved, whichever swipe is shown by then.
              await store.updateMessageExtraForSwipe(messageId, swipeIndex, (existing) => ({
                ...(turnToldWalk ? { worldWalk: turnToldWalk } : {}),
                ...(turnToldVisit ? { worldTownVisit: turnToldVisit } : {}),
                // a continued reply keeps the day its first words were told on
                ...(typeof toldDay === "number" &&
                !(input.continueMessageId && typeof existing[GAME_DAY_EXTRA] === "number")
                  ? { [GAME_DAY_EXTRA]: toldDay }
                  : {}),
                ...(turnTold && !input.continueMessageId ? { [GAME_TURN_EXTRA]: turnTold } : {}),
                // A continuation tells new time of its own: a label read from it is not measured from the first turn.
                ...(turnMinutesTold > 0 || input.continueMessageId
                  ? { [GAME_TURN_MINUTES_EXTRA]: turnMinutesTold }
                  : {}),
              }));
              if (typeof toldDay === "number")
                for (const partId of rememberingParts)
                  await store.updateMessageExtra(partId, { [GAME_DAY_EXTRA]: toldDay });
            }

            // A regenerated reply took no time of its own, and its row shows the hour the turn it replaces reached.
            const rowClock =
              clock ??
              // (the clock as this save read it: a time advance made during the reroll counts)
              (input.regenerateMessageId && chatMode === "game" && gameClockMinutes(savedTime) !== undefined
                ? { ...createInitialTime(), ...(savedTime as GameTime) }
                : undefined);
            if (!rowClock) return;
            turnRowTime = formatGameTime(rowClock);
            const state = tx ? createGameStateStorage(tx) : gameStateStore;
            // On this reply's own row, or on a row no earlier reply owns: the last reply's row keeps the hour that turn
            // ended at, so a swipe or a regeneration goes back to it. A new row is not made here, as the tracker's
            // reads go by the rows the replies own; the header and the Game Master read the clock itself. Walks and
            // told days move the latest row, as before.
            const own = await state.getByChatAndMessage(input.chatId, messageId, swipeIndex);
            turnRowHadTime = !!own;
            const latestRow = own ?? (tx ? await turnBase(tx) : await state.getLatest(input.chatId));
            const latest =
              own || turnToldWalk || turnClockDays > 0 || !latestRow?.messageId || latestRow.messageId === messageId
                ? latestRow
                : null;
            if (latest) {
              const patch = applyTrackerFieldLocksToGameStatePatch(
                { time: formatGameTime(rowClock) },
                parseGameStateRow(latest as Record<string, unknown>),
              );
              if (tx || own)
                await state.updateByMessage(messageId, swipeIndex, input.chatId, patch, undefined, {
                  baseSnapshot: latest,
                });
              else await state.updateLatest(input.chatId, patch);
            }
            if (!clock) return;
            if (!tx) await passGameInventoryTime(db, input.chatId, turnClockDays * 24 * 60 + turnClockMinutes);
          };

          let inventoryLive: RulesetLiveStates | undefined;
          // A room must be able to recover the reply with the same clocks, sheet commands and points spent on checks.
          // Solo turns also use this path after the inventory and any refused advancement have settled.
          const saveTurnRulesetState = async (messageId: string, swipeIndex: number, tx?: DB) => {
            const state = tx ? createGameStateStorage(tx) : gameStateStore;
            const turnLive = inventoryLive ?? rulesetSheetTurn?.live ?? checkSpendLive;
            // Keep changes made on the sheet while this reply was written.
            const liveAfterTurn = await (async () => {
              const startRow = await turnStartRulesetSnapshot();
              if (!startRow?.id) return turnLive;
              const nowRow = await state.getById(startRow.id, input.chatId);
              const startLive = parseStoredRulesetLive(startRow.rulesetLive) ?? {};
              const nowLive = parseStoredRulesetLive(nowRow?.rulesetLive) ?? {};
              if (!nowRow || isDeepStrictEqual(startLive, nowLive)) return turnLive;
              return rebaseTurnRulesetLive(startLive, turnLive ?? startLive, nowLive);
            })().catch((err) => {
              if (tx) throw err;
              return turnLive;
            });
            const rowNow =
              turnRowTime !== undefined && !turnRowHadTime
                ? await state.getByChatAndMessage(input.chatId, messageId, swipeIndex)
                : undefined;
            if (!liveAfterTurn && rulesetClocksAfterTurn === undefined && !rowNow) return;
            // A row made here for the reply shows the hour its turn reached, not the one it was copied from.
            const patch = {
              ...(liveAfterTurn ? { rulesetLive: liveAfterTurn } : {}),
              ...(rulesetClocksAfterTurn !== undefined ? { rulesetClocks: rulesetClocksAfterTurn } : {}),
            };
            // Clone the same row as Game tools or Roleplay trackers. Never inherit a sibling swipe's spending.
            const baseSnapshot =
              chatMode !== "game"
                ? await regeneratedSwipeBase(messageId, swipeIndex, state)
                : ((input.regenerateMessageId && swipeIndex > 0
                    ? await state.getByChatAndMessage(input.chatId, messageId, swipeIndex - 1)
                    : null) ?? (await turnBase(tx)));
            // (a row another save made meanwhile, such as the inventory's, still shows the copied hour unless a tool
            // set one)
            const madeRow =
              turnRowTime !== undefined &&
              !turnRowHadTime &&
              (!rowNow || (rowNow as { time?: unknown }).time === (baseSnapshot as { time?: unknown } | null)?.time);
            const rowPatch =
              // (locks as the row being written has them: a tool may have copied a new lock onto it)
              madeRow && (rowNow ?? baseSnapshot)
                ? applyTrackerFieldLocksToGameStatePatch(
                    { ...patch, time: turnRowTime },
                    parseGameStateRow((rowNow ?? baseSnapshot) as Record<string, unknown>),
                  )
                : madeRow
                  ? { ...patch, time: turnRowTime }
                  : patch;
            if (!Object.keys(rowPatch).length) return;
            await state.updateByMessage(messageId, swipeIndex, input.chatId, rowPatch, undefined, { baseSnapshot });
            const event = { type: "game_state_patch", data: rowPatch };
            if (tx) roomTrackerEvents.push(event);
            else sendSseEvent(reply, event);
            return patch;
          };

          // Guard: don't save empty responses — the model returned nothing useful.
          // Exception: if the model emitted character commands (e.g. [fetch:...]) with
          // no surrounding prose, treat the commands as the useful output. Skip saving
          // a blank assistant bubble but still return the commands so they execute.
          if (!fullResponse.trim() && !roleplayActivity.length && !currentRoleplayMedia.length) {
            // Say what the provider reported instead of a generic retry line. An
            // always-reasoning model that spends its whole output budget thinking
            // arrives here with finish_reason "length" and reasoning tokens at the
            // cap; the fix is a setting, not a retry (#5963).
            const emptyResponseMessage = gmVerbRefusals.length
              ? gmVerbRefusals.join("\n")
              : stoppedThinking && finishReason !== "length"
                ? "The Game Master stopped while it was still thinking and told nothing of the scene. Try again."
                : describeEmptyModelResponse({
                    finishReason,
                    usage,
                    maxTokens: sentOutputBudget(effectiveMaxTokensForSend, conn.maxTokensOverride),
                    hadThinking: providerThinking.trim().length > 0 || fullThinking.trim().length > 0,
                  });
            logger.warn(
              {
                chatId: input.chatId,
                targetCharId,
                parsedCommandCount: parsedCommands.length,
                parsedRawCommandCount,
                gmVerbCallCount: collectedGmVerbCalls.length,
                providerThinkingLength: providerThinking.length,
                fullThinkingLength: fullThinking.length,
                contentReplaced,
                chatMode,
                groupChatMode,
                finishReason: finishReason ?? null,
                completionTokens: usage?.completionTokens ?? null,
                completionReasoningTokens: usage?.completionReasoningTokens ?? null,
                maxTokens: sentOutputBudget(effectiveMaxTokensForSend, conn.maxTokensOverride) ?? null,
              },
              "[generate] Empty response after post-processing",
            );
            if (
              shouldSaveHiddenGenerationAnchor({
                impersonate: input.impersonate,
                hasActionableOutput:
                  (chatMode === "conversation"
                    ? parsedCommands.some(
                        (command) => command.type !== "react" || Boolean(targetCharId || input.regenerateMessageId),
                      )
                    : parsedCommands.length > 0 || parsedRawCommandCount > 0) ||
                  collectedGmVerbCalls.length > 0 ||
                  (pendingGameStateToolCalls.length > 0 && !generationSignal.aborted),
                spatialDirectiveDetected: assistantSpatialDirectiveDetected,
              })
            ) {
              logger.info(
                "[generate] Model emitted %d enabled command(s) (%d parsed) and %d GM verb(s) with no visible prose for chat %s; saving hidden command anchor",
                parsedCommands.length,
                parsedRawCommandCount,
                collectedGmVerbCalls.length,
                input.chatId,
              );
              // The anchor is the reply: it keeps the lorebook timing record a saved reply keeps (#10188).
              const persistAnchor = (store: typeof chats) =>
                saveHiddenCommandAnchor(store, {
                  chatId: input.chatId,
                  regenerateMessageId: input.regenerateMessageId,
                  targetCharId,
                  sceneRequest,
                  conversationCommandContent,
                  encryptedReasoningItems,
                  gameBrokenTurn: chatMode === "game" && stoppedThinking ? "wordless" : null,
                });
              const anchoredMsg = await saveRerollSwipe(
                async () => {
                  if (!roomPolicy || chatMode !== "game") return persistAnchor(chats);
                  const result = await saveRoomGameReply(db, roomPolicy, async (store, tx) => {
                    const savedMsg = await persistAnchor(store);
                    if (!savedMsg) throw new Error("Missing shared Game command anchor.");
                    await persistGameStateToolCalls(savedMsg.id, savedMsg.activeSwipeIndex ?? 0, tx);
                    await saveTurnRulesetState(savedMsg.id, savedMsg.activeSwipeIndex ?? 0, tx);
                    const dice = await saveTurnDicePool(tx, savedMsg.id, savedMsg.activeSwipeIndex ?? 0);
                    return { savedMsg, fullResponse: "", dice };
                  });
                  return result.savedMsg;
                },
                (anchored) => anchored,
              );
              if (!input.regenerateMessageId && anchoredMsg?.id) {
                const anchorTimingChanges = await lorebookTurn.record();
                if (anchorTimingChanges)
                  await chats.updateMessageExtraForSwipe(
                    anchoredMsg.id,
                    typeof anchoredMsg.activeSwipeIndex === "number" ? anchoredMsg.activeSwipeIndex : 0,
                    { lorebookTimingChanges: anchorTimingChanges },
                  );
              }
              // Active context reads the latest reply, which this hidden anchor now is (#11136).
              const anchorSummaryScan = chatSummaryScanFor(targetCharId);
              // Only Active context reads it, so a failed write must not keep the anchor's commands from running.
              if (anchoredMsg?.id && anchorSummaryScan) {
                await chats
                  .updateMessageExtraForSwipe(
                    anchoredMsg.id,
                    typeof anchoredMsg.activeSwipeIndex === "number" ? anchoredMsg.activeSwipeIndex : 0,
                    { chatSummaryScan: anchorSummaryScan },
                  )
                  .catch((error) => logger.warn(error, "[chat-summary] Could not record the anchor's summary picks"));
              }
              // #9999: as for a saved reply, the anchor's new swipe is the regenerated reply's from here on.
              await regeneratedSwipeSaved(anchoredMsg, anchoredMsg?.activeSwipeIndex);
              if (sceneRequest && anchoredMsg?.id) {
                sendSseEvent(reply, { type: "message_saved", data: anchoredMsg });
              }
              // The anchor exists so this can run: a verb-only turn's writes land here, against the
              // anchor's own message, in the same order the saved-message path uses them.
              await executeCollectedGmVerbCalls({
                messageId: anchoredMsg?.id ?? "",
                swipeIndex: anchoredMsg?.activeSwipeIndex ?? 0,
              });
              await publishGameStateToolCalls(anchoredMsg?.id ?? "", anchoredMsg?.activeSwipeIndex ?? 0);
              if (
                anchoredMsg?.id &&
                hierarchicalMapsEnabledForChat &&
                (requestChatMode === "roleplay" || requestChatMode === "game") &&
                !shouldSuppressAssistantSpatialMutation(input)
              ) {
                const assistantSpatialSnapshot = await materializeAssistantSpatialState(
                  {
                    chatId: input.chatId,
                    messageId: anchoredMsg.id,
                    swipeIndex: anchoredMsg.activeSwipeIndex ?? 0,
                    regenerate: Boolean(input.regenerateMessageId),
                    continuation: false,
                    directive: assistantSpatialDirective,
                  },
                  chatMeta,
                );
                if (assistantSpatialSnapshot?.transitionCommandId) {
                  sendSseEvent(reply, {
                    type: "spatial_transition_committed",
                    data: {
                      chatId: input.chatId,
                      commandId: assistantSpatialSnapshot.transitionCommandId,
                      currentLocationId: assistantSpatialSnapshot.currentLocationId,
                      definitionRevision: assistantSpatialSnapshot.definitionRevision,
                    },
                  });
                }
              }
              if (markGenerationCommitted && anchoredMsg?.id) {
                generationComplete = true;
              }
              if (chatMode === "conversation" && !input.regenerateMessageId) {
                recordAssistantActivity(
                  input.chatId,
                  // A character exchange turn is not a check-in, so it doesn't use up check-in follow-ups (#10835).
                  input.autonomous && !isExchangeIntent(input.autonomousIntentKey)
                    ? (targetCharId ?? undefined)
                    : undefined,
                  anchoredMsg?.createdAt ? new Date(anchoredMsg.createdAt).getTime() : undefined,
                );
                conversationAssistantSaved = true;
              }
              await recordSavedAutonomousGeneration(targetCharId);
              // The turn's state changes stand, but it stopped while still thinking and told nothing: say so.
              if (chatMode === "game" && stoppedThinking)
                sendSseEvent(reply, {
                  type: "game_broken_turn",
                  data: { chatId: input.chatId, kind: "wordless" },
                });
              return {
                savedMsg: anchoredMsg,
                savedSwipeIndex:
                  typeof anchoredMsg?.activeSwipeIndex === "number" ? anchoredMsg.activeSwipeIndex : null,
                response: "",
                commands: parsedCommands,
                commandCharacterIds: parsedCommandCharacterIds,
                oocMessages,
                characterId: targetCharId,
              };
            }
            logger.warn(
              `[generate] Empty response from model for chat ${input.chatId} (char: ${targetCharId}): ${emptyResponseMessage}`,
            );
            sendSseEvent(reply, { type: "error", data: emptyResponseMessage });
            return null;
          }

          if (
            chatMode === "conversation" &&
            !input.impersonate &&
            !input.regenerateMessageId &&
            !input.continueMessageId &&
            isRepeatedConversationResponse(await chats.listMessages(input.chatId), targetCharId, fullResponse)
          ) {
            logger.warn(
              { chatId: input.chatId, characterId: targetCharId, responseLength: fullResponse.length },
              "[generate] Discarding repeated Conversation response",
            );
            fullResponse = "";
            if (!holdForTextRewrite) sendSseEvent(reply, { type: "content_replace", data: "" });
            sendSseEvent(reply, {
              type: "generation_discarded",
              data: { reason: "duplicate_response", characterId: targetCharId },
            });
            return null;
          }

          // An impersonate draft goes back to the message box unsaved; the caller ends the turn there.
          if (input.impersonateDraft) {
            sendSseEvent(reply, { type: "impersonate_draft", data: { chatId: input.chatId, text: fullResponse } });
            return null;
          }

          // Save assistant message (or user message for impersonate)
          const persist = (store: typeof chats) =>
            saveGeneratedReply(
              {
                chats: store,
                reply,
                input,
                chatMode,
                targetCharId,
                continueTargetMessage,
                advancedMemoryEnabled,
              },
              fullResponse,
            );
          const inventoryChange =
            (pending: NonNullable<typeof inventoryTurn>, messageId: string, swipeIndex: number) =>
            (stacks: ReturnType<typeof normalizeGameInventoryStacks>, metadata: Record<string, unknown>) => {
              const elapsed = pending.advance?.(stacks);
              const plan = gameInventoryTellingStart(
                readGameInventoryTurn(metadata.gameInventoryTurn),
                elapsed?.stacks ?? stacks,
                pending.telling,
              );
              const user =
                pending.uses && pending.rules
                  ? gameInventoryItemUser(
                      pending.uses.context,
                      pending.rules.itemOf,
                      pending.uses.live,
                      pending.uses.seed,
                    )
                  : undefined;
              const acquired = new Set<string>();
              const outcome = pending.tellsInventory
                ? applyGameInventoryTags(
                    pending.requested,
                    plan.start,
                    pending.party,
                    pending.stackIds(),
                    pending.rules,
                    user?.useItem,
                    pending.loot
                      ? gameLootTagRoller(pending.loot.definition, pending.rules, pending.loot.seed)
                      : undefined,
                    pending.market?.(),
                    acquired,
                  )
                : { content: pending.requested, stacks: plan.start, journal: [] };
              // A weapon, armour piece or accessory the story gave in an MRPG game becomes its MRPG item,
              // keeping the story's name, so the Gear tab can equip it.
              outcome.stacks = marinaraStoryGearStacks(outcome.stacks, acquired, metadata);
              // What the round took out of an item, before a rest after the fight fills it up again. (One that has left the
              // bag since has nothing to keep count of.)
              for (const change of pending.uses?.items ?? [])
                outcome.stacks = applyRulesetFightItemChanges(outcome.stacks, [change])?.stacks ?? outcome.stacks;
              // The turn's rests bring charges back on top of what its tags did, from the same start.
              if (pending.uses?.rests.length && pending.rules) {
                outcome.stacks = gameInventoryRestRecharge(
                  pending.uses.context,
                  pending.rules.itemOf,
                  pending.uses.rests,
                  pending.uses.seed,
                )(outcome.stacks);
              }
              if (pending.uses?.materials.length) {
                outcome.stacks = gameInventoryMaterialsTaken(pending.uses.materials)(outcome.stacks);
              }
              const turnRecord = recordGameInventoryTelling(
                pending.messageId ?? messageId,
                plan.before,
                plan.swipes,
                swipeIndex,
                outcome.stacks,
              );
              return {
                stacks: outcome.stacks,
                acquired,
                journal: elapsed ? [...elapsed.journal, ...outcome.journal] : outcome.journal,
                events: elapsed?.events,
                // What this telling left, remembered in the same write as the stacks, with any
                // item its tags invented, so a stack never names an item the game does not keep.
                // Only what the stacks or a remembered telling still hold is kept: a switch back
                // to another telling finds the item it holds.
                metadata: {
                  gameInventoryTurn: turnRecord,
                  ...(pending.rules?.inventedChanged()
                    ? {
                        gameInventedItems: rulesetInventedItemsHeld(
                          pending.rules.inventedItems(),
                          outcome.stacks,
                          turnRecord.before,
                          ...Object.values(turnRecord.swipes),
                        ),
                      }
                    : {}),
                },
                value: { content: outcome.content, before: stacks, plan, live: user?.used() ? user.live() : undefined },
              };
            };

          // The room can recover a saved reply without calling the provider again.
          // Its inventory, journal and item uses must already belong to that same commit.
          const roomGame = chatMode === "game" ? roomPolicy : null;
          const persistRoom = async (store: typeof chats, tx: DB) => {
            const saved = await persist(store);
            const messageId = saved.savedMsg.id;
            const swipeIndex = saved.savedSwipeIndex ?? 0;
            if (rulesetSheetTurn && turnSheetContext) {
              await saveGameRulesetAdvancement(
                tx,
                input.chatId,
                messageId,
                swipeIndex,
                turnSheetContext.definition,
                rulesetSheetTurn,
                { newMessageInTransaction: true },
              );
            }
            // The tracker sees current locks before inventory can clone an older snapshot.
            await persistGameStateToolCalls(messageId, swipeIndex, tx, !inventoryTurn?.tellsInventory);
            if (inventoryTurn) {
              const change = inventoryChange(inventoryTurn, messageId, swipeIndex);
              const committed = await applyGameInventoryChangeHeld(
                tx,
                input.chatId,
                async (stacks, metadata) => {
                  const outcome = change(stacks, metadata);
                  inventoryLive = outcome.value.live;
                  // Touch damage is applied by the inventory writer. Start it from the sheet
                  // that already paid for checks, GM commands and item uses this turn.
                  const patch = await saveTurnRulesetState(messageId, swipeIndex, tx);
                  return { ...outcome, value: { content: outcome.value.content, patch } };
                },
                { kind: "message", messageId, swipeIndex, baseSnapshot: await turnBase(tx) },
              );
              if (!committed || committed.value.content !== inventoryTurn.preview) {
                throw new Error("The shared inventory changed before the Game Master reply could be saved.");
              }
              // Publish the final sheet, including any damage or effects lost with worn items.
              const { patch } = committed.value;
              if (patch?.rulesetLive) {
                const row = await createGameStateStorage(tx).getByChatAndMessage(input.chatId, messageId, swipeIndex);
                patch.rulesetLive = parseStoredRulesetLive(row?.rulesetLive) ?? patch.rulesetLive;
              }
            } else await saveTurnRulesetState(messageId, swipeIndex, tx);
            await saveTurnClock(
              store,
              messageId,
              swipeIndex,
              tx,
              (saved.replyParts?.slice(0, -1) ?? [])
                .filter((part) => /\[remember:/iu.test(part.content))
                .map((part) => part.message.id),
            );
            // The recovery record captures both rows before later generation extras are written.
            if (toolDiceRollResults.length || gameDiceTurnNotice || gameFightRound) {
              const updated = await store.updateMessageExtraForSwipe(messageId, swipeIndex, {
                diceRollResults: toolDiceRollResults,
                diceRollResult: null,
                ...(gameDiceTurnNotice ? { gameDiceTurn: gameDiceTurnNotice } : {}),
                ...(gameFightRound ? { gameFightRound } : {}),
              });
              if (!updated) throw new Error("Missing shared Game dice results.");
            }
            const dice = await saveTurnDicePool(tx, messageId, swipeIndex);
            return { ...saved, dice };
          };
          const savedReply = await saveRerollSwipe(
            () => (roomGame ? saveRoomGameReply(db, roomGame, persistRoom) : persist(chats)),
            (saved) =>
              saved.savedMsg && {
                id: saved.savedMsg.id,
                activeSwipeIndex: saved.savedSwipeIndex ?? saved.savedMsg.activeSwipeIndex,
              },
          );
          let savedMsg = savedReply.savedMsg;
          // Whether the client had gone when the reply was delivered (message_saved): a push notification
          // covers only a reply it never received.
          let clientGoneAtDelivery = clientDisconnected;
          const savedSwipeIndex = savedReply.savedSwipeIndex;
          await regeneratedSwipeSaved(savedMsg, savedSwipeIndex);
          const replyParts = savedReply.replyParts;
          fullResponse = savedReply.fullResponse;
          if (savedReply.continuedSource !== null) continuedMessageRewriteSource = savedReply.continuedSource;
          if (savedReply.recoveredSpatialTurn) {
            recoveredAlreadyAppliedSpatialTurn = true;
            recoveredAlreadyAppliedOwnerTurn = true;
            encryptedReasoningItems = undefined;
          }
          // The scenes the reply shows as written stay with it, so a rewrite later (a retry, or
          // after a continuation) keeps them too.
          if (savedMsg?.id && turnShownScenes.length && !input.continueMessageId) {
            await chats
              .updateMessageExtra(savedMsg.id, { worldShownScenes: [...turnShownScenes] })
              .catch((err: unknown) => logger.warn(err, "[generate/game] Could not keep the story's scenes"));
          }
          if (!roomGame && savedMsg?.id) {
            try {
              await saveTurnClock(
                chats,
                savedMsg.id,
                savedSwipeIndex ?? 0,
                undefined,
                (replyParts?.slice(0, -1) ?? [])
                  .filter((part) => /\[remember:/iu.test(part.content))
                  .map((part) => part.message.id),
              );
            } catch (err) {
              logger.error(err, "[generate] Overworld walk and clock update failed for chat %s", input.chatId);
            }
          }
          // The world's people the saved reply named become tracked NPCs.
          if (worldNpcsNamed && savedMsg?.id && !generationSignal.aborted) {
            const { world: namedWorld, people: named } = worldNpcsNamed;
            // An Experience's own people (1.346) come dressed: their portrait and who they are.
            const packId = (chatMeta.gameMapPack as { packageId?: unknown } | undefined)?.packageId;
            const people = typeof packId === "string" ? await readMapPackPeople(packId) : null;
            await chats.patchMetadata(input.chatId, (current) => {
              const npcs = Array.isArray(current.gameNpcs) ? (current.gameNpcs as GameNpc[]) : [];
              const known = new Set(npcs.flatMap((npc) => (npc.worldId ? [npc.worldId] : [])));
              const added = named
                .filter((person) => !known.has(person.id))
                .map((person) => experienceDressedNpc(worldPersonNpc(namedWorld, person), people));
              return added.length > 0 ? { gameNpcs: [...npcs, ...added] } : {};
            });
          }
          // Dungeon, cave and station maps
          // The walk and the leaving this reply told stay with it and are no longer pending; its `[map:]`
          // tags open a map (the last one wins) or leave the one the party is on.
          if (
            savedMsg?.id &&
            chatMode === "game" &&
            !input.impersonate &&
            fullResponse.trim() &&
            gameStyleFromMetadata(chatMeta) === "overworld"
          ) {
            try {
              const told = await turnDungeonPromise;
              // A reveal opens a closed site to the party and no map: it is read from the replies.
              const tags = readGameDungeonTags(fullResponse).filter(
                (tag): tag is Exclude<GameDungeonTag, { reveal: true }> => tag.leave === true || !tag.reveal,
              );
              const last = tags.at(-1);
              if (told.walk || told.left || last || told.restore) {
                const family = worldKitArtFamily(gameWorldKitFromMetadata(chatMeta) ?? undefined);
                let before: { map: unknown; view: unknown } | undefined;
                // A building laid out to a plan reads its fate and land from the world, its traps from the rules.
                const planContext =
                  last && !last.leave
                    ? await dungeonPlanContext({
                        world: await loadGameWorld(db, input.chatId, chatMeta),
                        meta: chatMeta,
                        name: last.name,
                      })
                    : {};
                await chats.patchMetadata(input.chatId, (stored) => {
                  const patch: Record<string, unknown> = {};
                  // A regeneration first puts the map back as it stood before the reply it replaced.
                  if (told.restore)
                    Object.assign(patch, {
                      gameDungeonMap: told.restore.map,
                      gameDungeonView: told.restore.view,
                      gameDungeonWalk: null,
                      gameDungeonLeft: null,
                    });
                  const fresh = { ...stored, ...patch };
                  const current = gameDungeonMapFromMetadata(fresh);
                  if (told.walk && gameDungeonWalkFromMetadata(fresh)?.id === told.walk.id)
                    patch.gameDungeonWalk = null;
                  if (told.left && fresh.gameDungeonLeft === told.left) patch.gameDungeonLeft = null;
                  if (last?.leave) {
                    if (current) {
                      before = { map: current, view: fresh.gameDungeonView ?? null };
                      Object.assign(patch, { gameDungeonMap: null, gameDungeonWalk: null });
                    }
                  } else if (last && current?.name.toLowerCase() !== last.name.toLowerCase()) {
                    // A map the party is already on is kept as it stands: the Game Master may name it again.
                    before = { map: current, view: fresh.gameDungeonView ?? null };
                    // A building by its name (a manor, a keep, a temple) is laid out to a plan, unless the Game
                    // Master named a cave or a station or a look of its own.
                    const set =
                      (!last.set && last.kind !== "cave" && last.kind !== "station"
                        ? dungeonBuildingSetForName(last.name, family)
                        : null) ?? dungeonSetFor(last.kind, family, last.set);
                    Object.assign(patch, {
                      // Its first floor; a place deeper than one floor has its way down (owner 2026-11-13).
                      gameDungeonMap: gameDungeonSiteMap({
                        setId: set.id,
                        name: last.name,
                        siteSeed: gameDungeonSeed(input.chatId, last.name),
                        id: crypto.randomUUID(),
                        ...planContext,
                      }),
                      gameDungeonWalk: null,
                      gameDungeonView: "map",
                    });
                  }
                  return patch;
                });
                if (told.walk || told.left || before) {
                  await chats.updateMessageExtra(savedMsg.id, {
                    ...(told.walk ? { dungeonWalk: told.walk } : {}),
                    ...(told.left ? { dungeonLeft: told.left } : {}),
                    ...(before ? { dungeonBefore: before } : {}),
                  });
                }
              }
            } catch (err) {
              // The reply is saved either way.
              logger.error(err, "[generate] Dungeon map update failed for chat %s", input.chatId);
            }
          }
          // `[site: displaced]`: the story drove the holders of the map the party is on out for good.
          if (
            savedMsg?.id &&
            chatMode === "game" &&
            !input.impersonate &&
            readGameDungeonSiteTags(fullResponse).displaced
          ) {
            try {
              await chats.patchMetadata(
                input.chatId,
                (stored) => {
                  const map = gameDungeonMapFromMetadata(stored);
                  if (!map) return {};
                  const sites = gameDungeonSitesFromMetadata(stored);
                  const key = gameDungeonSiteKey(map);
                  const kept = sites[key];
                  return kept && !kept.displaced
                    ? { gameDungeonSites: gameDungeonSitesWith(sites, key, { ...kept, displaced: true }) }
                    : {};
                },
                { touchUpdatedAt: false },
              );
            } catch (err) {
              logger.error(err, "[generate] Dungeon site update failed for chat %s", input.chatId);
            }
          }
          // A planned building's tags: a lock the story opened, traps found or disarmed.
          const planTags = readGameDungeonPlanTags(fullResponse);
          if (
            savedMsg?.id &&
            chatMode === "game" &&
            !input.impersonate &&
            (planTags.unlock.length || planTags.found.length || planTags.disarmed.length)
          ) {
            try {
              await chats.patchMetadata(
                input.chatId,
                (stored) => {
                  const map = gameDungeonMapFromMetadata(stored);
                  return map?.site ? { gameDungeonMap: siteApplyTags(map, planTags) } : {};
                },
                { touchUpdatedAt: false },
              );
            } catch (err) {
              logger.error(err, "[generate] Planned building update failed for chat %s", input.chatId);
            }
          }
          // Permanent changes and their undo record are saved only with a durable reply.
          if (rulesetSheetTurn && turnSheetContext && savedMsg?.id) {
            let advancementSaved = false;
            try {
              if (!roomGame)
                await saveGameRulesetAdvancement(
                  db,
                  input.chatId,
                  savedMsg.id,
                  savedSwipeIndex ?? 0,
                  turnSheetContext.definition,
                  rulesetSheetTurn,
                );
              advancementSaved = true;
              if (
                turnSheetContext.definition.sheet.advancement ||
                turnSheetContext.definition.party ||
                Object.keys(rulesetSheetTurn.builds).length > 0
              ) {
                const metadata = parseExtra((await chats.getById(input.chatId))?.metadata);
                sendSseEvent(reply, {
                  type: "metadata_patch",
                  data: {
                    gameCharacterCards: metadata.gameCharacterCards,
                    ...(turnSheetContext.definition.party ? { gamePartySheet: metadata.gamePartySheet } : {}),
                  },
                });
              }
            } catch (err) {
              logger.error(err, "[game/sheet] Could not save advancement for chat %s", input.chatId);
              if (!advancementSaved) {
                // A refused build cannot lend its new maximums to the remaining live commands.
                turnSheetContext = {
                  ...turnSheetContext,
                  advancementRefusal: "save-failed",
                  cards: turnSheetContext.cards.map((card) => ({
                    ...card,
                    build: rulesetSheetTurn!.baseBuilds[normalizeCharacterLookupName(card.name)] ?? card.build,
                  })),
                };
                const base = await turnStartRulesetLive();
                rulesetSheetTurn = applyGameRulesetSheetTurn(
                  turnSheetContext,
                  fullResponse,
                  checkSpendLive ? { ...(base ?? {}), ...checkSpendLive } : base,
                  turnRulesetCatalogs ?? {},
                );
                if (inventoryTurn?.uses) {
                  inventoryTurn.uses.context = turnSheetContext;
                  inventoryTurn.uses.live = rulesetSheetTurn.live;
                  inventoryTurn.uses.rests = rulesetSheetTurn.rests;
                  inventoryTurn.uses.materials = rulesetSheetTurn.materials;
                }
                const before = fullResponse;
                fullResponse = rulesetSheetTurn.content;
                const at = savedMsg.content.lastIndexOf(before);
                if (at >= 0) {
                  const corrected =
                    savedMsg.content.slice(0, at) + fullResponse + savedMsg.content.slice(at + before.length);
                  try {
                    const active = await chats.getMessage(savedMsg.id);
                    if (active?.activeSwipeIndex === (savedSwipeIndex ?? 0)) {
                      savedMsg = (await chats.updateMessageContent(savedMsg.id, corrected)) ?? savedMsg;
                      if (continuedMessageRewriteSource !== null) continuedMessageRewriteSource = corrected;
                    }
                  } catch (writeError) {
                    logger.error(
                      writeError,
                      "[game/sheet] Could not record refused advancement for chat %s",
                      input.chatId,
                    );
                  }
                }
              }
            }
          }

          // Empty messageId on the paths that save no message; that costs the claim, never the effect.
          // Inventory tags: the stacks, the turn's record, and the detailed inventory on its row
          // Now that the reply is saved, its tags are carried out on the stacks as they are, in one
          // save with the journal. What this telling left is remembered beside where its turn began,
          // and what its tags did is laid onto the row the reply was saved with.
          // The sheets as the items the reply's inventory tags used left them, when any were used.
          if (inventoryTurn && savedMsg?.id && !roomGame) {
            const pending = inventoryTurn;
            let carriedOut = false;
            try {
              const swipeIndex = savedSwipeIndex ?? 0;
              const committed = await commitGameInventoryChange(
                db,
                input.chatId,
                inventoryChange(pending, savedMsg.id, swipeIndex),
                { kind: "none" },
              );
              if (committed) {
                carriedOut = true;
                inventoryLive = committed.value.live;
                const { plan, content, before } = committed.value;
                // The stacks moved while the reply was being written (the player changed them), so
                // its saved answers are brought in line with what really happened.
                if (content !== pending.preview) {
                  const answers = [...content.matchAll(createInventoryTagRegex())].map((match) => match[0]);
                  const saved = typeof savedMsg.content === "string" ? savedMsg.content : "";
                  const corrected = replaceTrailingInventoryTags(saved, answers);
                  if (corrected !== saved) {
                    savedMsg = (await chats.updateMessageContent(savedMsg.id, corrected)) ?? savedMsg;
                    // And everything after this reads the corrected reply too.
                    fullResponse = replaceTrailingInventoryTags(fullResponse, answers);
                    if (continuedMessageRewriteSource !== null) continuedMessageRewriteSource = corrected;
                  }
                }
                if (committed.stacks !== before) {
                  sendSseEvent(reply, { type: "metadata_patch", data: { gameInventory: committed.stacks } });
                }
                const restarted = plan.start !== before;
                // A telling that started again carries its turn's beginning even when its own tags
                // changed nothing, since its row may have been cloned from the telling it replaced.
                if (restarted || committed.stacks !== plan.start) {
                  // The row this telling started from: the turn's own beginning when it started
                  // again, the telling it replaced when it built on that one, and otherwise the row
                  // before it.
                  // A continuation starts from its own message's row, which its first part wrote.
                  const startRow =
                    restarted || pending.messageId === null || pending.replaced === null
                      ? baseGameStateSnapshot
                      : ((await gameStateStore.getByChatAndMessage(
                          input.chatId,
                          pending.messageId,
                          pending.replaced,
                        )) ?? baseGameStateSnapshot);
                  const playerStats = await followGameInventoryOnRow(db, input.chatId, plan.start, committed.stacks, {
                    kind: "message",
                    messageId: savedMsg.id,
                    swipeIndex,
                    baseSnapshot: startRow,
                  });
                  if (playerStats) sendSseEvent(reply, { type: "game_state_patch", data: { playerStats } });
                }
              } else {
                // The chat is gone, so nothing was carried out and the answers are taken back below.
                throw new Error("The chat's inventory could not be read");
              }
            } catch (err) {
              logger.error(err, "[game/inventory] Could not carry out the inventory tags for chat %s", input.chatId);
              // When the stacks never changed, the saved answers are taken back: nothing happened.
              if (!carriedOut && savedMsg?.id) {
                try {
                  const refusals = [
                    ...refuseGameInventoryTags(pending.preview, "unapplied").matchAll(createInventoryTagRegex()),
                  ].map((match) => match[0]);
                  const saved = typeof savedMsg.content === "string" ? savedMsg.content : "";
                  const corrected = replaceTrailingInventoryTags(saved, refusals);
                  if (corrected !== saved) {
                    savedMsg = (await chats.updateMessageContent(savedMsg.id, corrected)) ?? savedMsg;
                    fullResponse = replaceTrailingInventoryTags(fullResponse, refusals);
                    if (continuedMessageRewriteSource !== null) continuedMessageRewriteSource = corrected;
                  }
                } catch (restoreErr) {
                  logger.error(
                    restoreErr,
                    "[game/inventory] Could not take back the answers for chat %s",
                    input.chatId,
                  );
                }
              }
            }
          }

          if (savedMsg?.id && savedSwipeIndex !== null && outputTranslationConfig && !input.impersonate) {
            // A split reply's earlier parts are translated first, in order; their source is saved with their extras.
            for (const part of replyParts?.slice(0, -1) ?? []) translationMessages.set(part.message.id, 0);
            translationMessages.set(savedMsg.id, savedSwipeIndex);
            // Persist ownership before message_saved can trigger Game's legacy
            // browser backfill, which also runs when navigating between chats.
            savedMsg =
              (await chats.updateMessageExtraForSwipe(
                savedMsg.id,
                savedSwipeIndex,
                { automaticTranslationSource: savedMsg.content },
                savedMsg.content,
              )) ?? savedMsg;
          }
          await executeCollectedGmVerbCalls({ messageId: savedMsg?.id ?? "", swipeIndex: savedSwipeIndex ?? 0 });
          await publishGameStateToolCalls(savedMsg?.id ?? "", savedSwipeIndex ?? 0);

          if (!roomGame && savedMsg?.id) {
            try {
              await saveTurnRulesetState(savedMsg.id, savedSwipeIndex ?? 0);
            } catch (err) {
              logger.error(err, "[game/sheet] Could not save live sheet state for chat %s", input.chatId);
            }
          }

          // One-request dice: the pool row (#6215)
          // Written in the same block as the message rather than through the game-state snapshot,
          // because that snapshot is gated on a tracker agent result. The REFILL is deliberately
          // not applied here: the row carries the queue this turn was prompted with plus what it
          // spent, and the next accepted turn derives the refill from the pair, so a swipe, a
          // regenerate and a continuation of this turn face the same luck.
          if (!roomGame && savedMsg?.id) await saveTurnDicePool(db, savedMsg.id, savedSwipeIndex ?? 0);

          if (
            savedMsg?.id &&
            savedSwipeIndex !== null &&
            !shouldSuppressAssistantSpatialMutation(input) &&
            hierarchicalMapsEnabledForChat &&
            (requestChatMode === "roleplay" || requestChatMode === "game")
          ) {
            const assistantSpatialSnapshot = await materializeAssistantSpatialState(
              {
                chatId: input.chatId,
                messageId: savedMsg.id,
                swipeIndex: savedSwipeIndex,
                regenerate: Boolean(input.regenerateMessageId),
                continuation: Boolean(input.continueMessageId),
                directive: assistantSpatialDirective,
              },
              chatMeta,
            );
            if (assistantSpatialSnapshot?.transitionCommandId) {
              sendSseEvent(reply, {
                type: "spatial_transition_committed",
                data: {
                  chatId: input.chatId,
                  commandId: assistantSpatialSnapshot.transitionCommandId,
                  currentLocationId: assistantSpatialSnapshot.currentLocationId,
                  definitionRevision: assistantSpatialSnapshot.definitionRevision,
                },
              });
            }
          }
          if (markGenerationCommitted && savedMsg?.id) {
            generationComplete = true;
          }
          if (chatMode === "conversation" && !input.impersonate && !input.regenerateMessageId) {
            recordAssistantActivity(
              input.chatId,
              // A character exchange turn is not a check-in, so it doesn't use up check-in follow-ups (#10835).
              input.autonomous && !isExchangeIntent(input.autonomousIntentKey)
                ? (targetCharId ?? undefined)
                : undefined,
              savedMsg?.createdAt ? new Date(savedMsg.createdAt).getTime() : undefined,
            );
            await recordSavedAutonomousGeneration(targetCharId);
            conversationAssistantSaved = true;
          }

          // Persist thinking/reasoning and generation info
          if (savedMsg?.id && recoveredAlreadyAppliedSpatialTurn) {
            clientGoneAtDelivery = clientDisconnected;
            sendSseEvent(reply, {
              type: "message_saved",
              data: savedMsg,
            });
          } else if (savedMsg?.id) {
            // The world-set market place this turn was at (a ruleset's market where the world put the party
            // and no place tag began a day), saved on the reply so the market day there runs across turns.
            const marketWorldPlace =
              chatMode === "game" && turnMarket && !turnKitItems && turnReplies && typeof savedMsg.content === "string"
                ? gameMarketWorldPlace(turnReplies.scoped, savedMsg.content, turnPlace)
                : undefined;
            const extraUpdate = buildGenerationInfoExtra({
              chatMode,
              gameOutcomeNarrationFailed,
              gameBrokenTurn: brokenTurn,
              marketWorldPlace,
              gameToolPlan,
              gameToolConnection,
              generationProviderOrigin,
              continuedFallback: input.continueMessageId
                ? (parseExtra(savedMsg.extra).generationInfo as GenerationInfo | undefined)?.fallback
                : undefined,
              temperature,
              effectiveMaxTokensForSend,
              suppressModelParameters,
              effectiveMaxContext,
              connectionMaxContext,
              showThoughts,
              resolvedEffort,
              reasoningEffort,
              verbosity,
              serviceTier,
              assistantPrefill,
              assistantReasoningPrefill,
              customParameters,
              usage,
              tokensContext,
              tokensLastRequestInput,
              requestCount,
              durationMs,
              reasoningDurationMs: streamOutput.reasoningDurationMs,
              finishReason,
              lastContextFit,
              fullThinking,
              geminiResponseParts,
              chatCompletionsReasoning,
              encryptedReasoningItems,
              contextInjections,
            });
            // Continuing extends this swipe; a new or regenerated reply owns a fresh reference snapshot.
            if (
              chatMode === "roleplay" &&
              groupGenerationMode === "merged" &&
              allCharacterIds.length > 1 &&
              !input.impersonate
            ) {
              const previousReferenceIds = input.continueMessageId
                ? parseExtra(savedMsg.extra).referencedCharacterIds
                : null;
              extraUpdate.referencedCharacterIds = [
                ...new Set([
                  ...(Array.isArray(previousReferenceIds)
                    ? previousReferenceIds.filter(
                        (id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{21}$/.test(id),
                      )
                    : []),
                  ...referencedCharacterIds,
                ]),
              ];
              // The roster this reply was written with, so its narrator avatars outlast later roster changes (#8762).
              // Continuing keeps the reply's own as saved, even members who have left the chat since; only a reply
              // without one derives it from its expression result.
              const previousRosterIds = input.continueMessageId
                ? mergedReplyRoster(parseExtra(savedMsg.extra), allCharacterIds)
                : [];
              extraUpdate.mergedRosterCharacterIds = [...new Set([...previousRosterIds, ...characterIds])];
            } else {
              extraUpdate.referencedCharacterIds = [];
              // Continuing keeps the reply's saved roster even when the chat is down to one member, so the others
              // come back if they rejoin; a new or regenerated reply here saves none, so no swipe inherits one.
              const savedRosterIds = input.continueMessageId
                ? parseExtra(savedMsg.extra).mergedRosterCharacterIds
                : null;
              extraUpdate.mergedRosterCharacterIds = Array.isArray(savedRosterIds)
                ? savedRosterIds.filter((id): id is string => typeof id === "string")
                : [];
            }
            extraUpdate.conversationCommandContent =
              chatMode === "conversation" && !input.impersonate ? conversationCommandContent : null;
            extraUpdate.sceneRequest =
              sceneRequest ?? (input.continueMessageId ? (parseExtra(savedMsg.extra).sceneRequest ?? null) : null);
            if (chatMode === "roleplay" && !input.impersonate) {
              const previousExtra = input.continueMessageId
                ? parseExtra((await chats.getMessage(savedMsg.id))?.extra)
                : {};
              const placeInReply = (rawPrefix: string) =>
                placeAfterPrefix(fullResponse, stripSpacesBeforeLineBreaks(rawPrefix).trim());
              // A split reply places its commands in the whole reply first, then in the part each one was in.
              const placedContent = replyParts ? fullResponse : savedMsg.content;
              for (const [activity, rawPrefix] of roleplayInlinePrefixes) {
                const offset = placeInReply(rawPrefix);
                if (offset !== null) {
                  activity.contentOffset = Math.max(0, placedContent.length - fullResponse.length) + offset;
                  activity.contentAnchor =
                    activity.contentOffset === 0
                      ? placedContent.slice(0, 80)
                      : placedContent.slice(Math.max(0, activity.contentOffset - 80), activity.contentOffset);
                }
              }
              // A mask is saved right where its phrase stands. One whose phrase cleanup took out is saved as removed.
              for (const [index, settled] of settleRoleplayMasks(placedContent, roleplayActivity).entries())
                Object.assign(roleplayActivity[index]!, settled);
              if (replyParts) {
                const placed = placeRoleplayActivityInParts(replyParts, roleplayActivity, (item) => {
                  if (typeof item.contentOffset === "number") return item.contentOffset;
                  const place = roleplayActivityPlaces.get(item);
                  if (place === undefined) return null;
                  // Not found after cleanup: the same relative place, so the command still lands near its part.
                  return (
                    placeInReply(place) ??
                    Math.round((place.length * fullResponse.length) / Math.max(1, roleplayParsedLength))
                  );
                });
                for (const [index, part] of replyParts.entries()) part.activity = placed[index]!;
              }
              const previousActivity = getRoleplayCommandActivity(previousExtra);
              const savedActivity = replyParts?.at(-1)!.activity ?? roleplayActivity;
              extraUpdate.roleplayCommandActivity = [...previousActivity, ...savedActivity];
              // New records own their editable context; legacy extras are read only as a fallback.
              extraUpdate.roleplayPrivateCommands = null;
              extraUpdate.roleplayDocuments = null;
              extraUpdate.roleplayPrivateContext = Boolean(
                roleplayPersonalContext ||
                roleplayWhisperContext ||
                roleplayNoteContext ||
                roleplayHadCommands ||
                previousExtra.roleplayPrivateContext,
              );
              extraUpdate.roleplayPrivateOnly = false;
              if (
                previousExtra.roleplayPrivateOnly === true ||
                parseExtra(regenMsg?.extra).roleplayPrivateOnly === true
              )
                extraUpdate.hiddenFromUser = false;
              const timelineMessage = { ...savedMsg, extra: { ...parseExtra(savedMsg.extra), ...extraUpdate } };
              for (const part of replyParts?.slice(0, -1) ?? [])
                roleplayTimeline.push({
                  ...part.message,
                  extra: {
                    ...parseExtra(part.message.extra),
                    roleplayCommandActivity: part.activity,
                    roleplayPrivateContext: extraUpdate.roleplayPrivateContext,
                  },
                });
              const existingTimelineIndex = roleplayTimeline.findIndex((message) => message.id === savedMsg.id);
              if (existingTimelineIndex >= 0) roleplayTimeline[existingTimelineIndex] = timelineMessage;
              else roleplayTimeline.push(timelineMessage);
              for (const command of currentRoleplayMedia) {
                const part = replyParts?.find((item) => item.activity.some((activity) => activity.command === command));
                // Only the last part keeps the earlier activity of a continued message ahead of its own.
                const partActivity = replyParts ? part?.activity : roleplayActivity;
                const index = partActivity?.findIndex((activity) => activity.command === command) ?? -1;
                roleplayMediaRequests.push({
                  command,
                  messageId: (part?.message ?? savedMsg).id,
                  swipeIndex: savedSwipeIndex ?? 0,
                  ...(index >= 0
                    ? { activityIndex: (partActivity === savedActivity ? previousActivity.length : 0) + index }
                    : {}),
                });
              }
              // The same place for each DM, so its runtime writes where the message landed onto this exact record.
              for (const { activity, command } of roleplayDmSent) {
                const part = replyParts?.find((item) =>
                  item.activity.some((entry) => entry.command === activity.command),
                );
                const partActivity = replyParts ? part?.activity : roleplayActivity;
                const index = partActivity?.findIndex((entry) => entry.command === activity.command) ?? -1;
                if (index < 0) continue;
                command.roleplayActivityTarget = {
                  messageId: (part?.message ?? savedMsg).id,
                  swipeIndex: savedSwipeIndex ?? 0,
                  activityIndex: (partActivity === savedActivity ? previousActivity.length : 0) + index,
                };
              }
            }
            // Reconcile against the fitted prompt: if last-resort context fitting evicted the connected-influence
            // injection block, do not record or consume influences the model never received (#10870).
            const influenceBlockSent =
              connectedInfluenceUse !== null &&
              (connectedInfluenceUse.influences.length === 0 ||
                finalPromptSent.some(
                  (message) =>
                    message.content.includes("<story_texts>") || message.content.includes("<ooc_influences>"),
                ));
            const influencesUsed =
              chatMode === "roleplay" && !input.continueMessageId && influenceBlockSent ? connectedInfluenceUse : null;
            if (influencesUsed) extraUpdate.connectedInfluences = influencesUsed.influences;
            // Whether the message that keeps them was saved; with split parts that is the first part.
            let influencesOwnerSaved: boolean | null = null;
            extraUpdate.generationReplay = buildGenerationReplay(input);
            // Every group reply retains this request's intent, even after other replies or system notes follow it.
            extraUpdate.lorebookGenerationTriggers = [...lorebookGenerationTriggers];
            extraUpdate.startsNewAssistantBubble = startsNewAssistantBubble;
            if (chatMode === "game") {
              const previousExtra = input.continueMessageId ? parseExtra(savedMsg.extra) : {};
              const previousRolls = previousExtra.diceRollResults ?? previousExtra.diceRollResult;
              const retainedRolls = (Array.isArray(previousRolls) ? previousRolls : [previousRolls])
                .map((roll) => parseRollDiceToolResult(JSON.stringify(roll) ?? ""))
                .filter((roll): roll is DiceRollResult => roll !== null);
              extraUpdate.diceRollResults = [...retainedRolls, ...toolDiceRollResults];
              // Message-extra updates are shallow: clear a legacy card on every new swipe.
              extraUpdate.diceRollResult = null;
              // A continuation writes into the same swipe through a shallow merge, so this
              // segment's notice is folded into the first segment's rather than replacing it, like
              // the dice history above. A turn with nothing to record writes nothing.
              const mergedDiceTurn = mergeGameDiceTurnNotices(
                input.continueMessageId ? previousExtra.gameDiceTurn : null,
                gameDiceTurnNotice,
              );
              if (mergedDiceTurn || input.continueMessageId) extraUpdate.gameDiceTurn = mergedDiceTurn;
              // (a new version of the reply never keeps the round of the one before)
              if (gameFightRound || !input.continueMessageId) extraUpdate.gameFightRound = gameFightRound;
            } else if (chatMode === "roleplay" && !input.impersonate) {
              // Roleplay results stay behind their command disclosure.
              extraUpdate.diceRollResult = null;
            } else if (toolDiceRollResults.length || !input.continueMessageId) {
              extraUpdate.diceRollResult = toolDiceRollResults.at(-1) ?? null;
            }
            // Cache the final prompt (what was actually sent to the model) for Peek Prompt
            // `parts` names injected blocks merged into a message (Peek prompt only; never sent).
            extraUpdate.cachedPrompt = labelInjectedParts(finalPromptSent, responderPeekPromptBlocks).map(
              ({ message: m, parts }) => ({
                role: m.role,
                content: m.content,
                ...(parts.length > 0 ? { parts } : {}),
                ...(m.providerMetadata ? { providerMetadata: m.providerMetadata } : {}),
              }),
            );
            // The request body as it went out, bounded so a prompt full of pictures is not stored twice.
            const requestBodyJson = sentRequestBody ? JSON.stringify(sentRequestBody) : "";
            extraUpdate.cachedRequestBody =
              requestBodyJson && requestBodyJson.length <= MAX_CACHED_REQUEST_BODY_CHARS ? sentRequestBody : null;
            // Cache the lorebook scan that produced the prompt so Active context
            // reflects the last generation instead of a best-effort rescan.
            extraUpdate.lorebookScan = lorebookScanSnapshot;
            const replySummaryScan = chatSummaryScanFor(targetCharId);
            if (replySummaryScan) extraUpdate.chatSummaryScan = replySummaryScan;
            // A Roleplay continuation that records none (Advanced Memory on) must not keep the earlier generation's.
            else if (input.continueMessageId && chatMode === "roleplay") extraUpdate.chatSummaryScan = null;
            // What this reply did to the lorebook timing, so a reroll, a swipe switch or a delete can take it back. A
            // reroll's went onto its swipe with the save (`saveRerollSwipe`).
            if (!input.regenerateMessageId) {
              const lorebookTimingChanges = await lorebookTurn.record();
              if (lorebookTimingChanges) extraUpdate.lorebookTimingChanges = lorebookTimingChanges;
            }
            extraUpdate.chatSummaryFingerprint = fingerprintChatSummary(chatMeta.summary);
            if (advancedMemoryReceipt) extraUpdate.advancedMemoryReceipt = advancedMemoryReceipt;
            // A continuation has its own prompt, but regenerating the whole message
            // must still reuse the memory from before that message first began.
            if (advancedMemorySnapshot && !input.continueMessageId)
              extraUpdate.advancedMemorySnapshot = advancedMemorySnapshot;
            const persistentAttachments = resolveUserRegenerationPersistentAttachments(regenMsg ?? {});
            if (persistentAttachments) extraUpdate.attachments = persistentAttachments;
            // While a rewrite agent holds the reply, each saved message shows its placeholder until its rewrite arrives.
            const heldForRewrite = (message: any) =>
              holdForTextRewrite && !input.impersonate
                ? {
                    ...message,
                    content: textRewritePendingState?.message ?? PROSE_GUARDIAN_PENDING_MESSAGE,
                    extra: {
                      ...parseExtra(message.extra),
                      postProcessingPending: {
                        agentType: textRewritePendingState?.agentType ?? "prose-guardian",
                        message: textRewritePendingState?.message ?? PROSE_GUARDIAN_PENDING_MESSAGE,
                      },
                    },
                  }
                : message;
            if (replyParts) {
              // The reasoning and the memory preparation belong to the first part, whose prompt produced them.
              // Usage, the prompt cache and everything that ends the turn stay with the last part.
              // Each part keeps what regenerating it replays. Gemini parts hold the whole reply's text, so a
              // split reply keeps none: replayed with one part, they would show the others to its readers.
              const firstPartKeys = [
                "thinking",
                "chatCompletionsReasoning",
                "encryptedReasoning",
                "advancedMemorySnapshot",
                "startsNewAssistantBubble",
                // The first part is the reply that used them; a regenerate of it replays them (#10825).
                "connectedInfluences",
              ];
              const pick = (keys: string[]) =>
                Object.fromEntries(keys.filter((key) => key in extraUpdate).map((key) => [key, extraUpdate[key]]));
              const everyPart = pick([
                "contextInjections",
                "generationReplay",
                "lorebookGenerationTriggers",
                "referencedCharacterIds",
                "mergedRosterCharacterIds",
                // Active context reads the latest reply; with the last part deleted, an earlier one is it (#11136).
                "chatSummaryScan",
              ]);
              // Every fallback-written part keeps its identity, without duplicating the turn's usage.
              if (generationProviderOrigin.fallback) everyPart.generationInfo = generationProviderOrigin;
              for (const [index, part] of replyParts.slice(0, -1).entries()) {
                const savedPart = await chats.updateMessageExtraForSwipe(part.message.id, 0, {
                  ...everyPart,
                  ...(index === 0 ? pick(firstPartKeys) : {}),
                  roleplayCommandActivity: part.activity,
                  roleplayPrivateContext: extraUpdate.roleplayPrivateContext,
                  // The reply goes on in the next message: its reasoning covers both, and a swipe keeps this part.
                  continuesAfterSceneBreak: true,
                  ...(outputTranslationConfig ? { automaticTranslationSource: part.content } : {}),
                });
                if (index === 0) influencesOwnerSaved = savedPart != null;
                // The live reply keeps showing the rest, so the part appears above it without a repeat. While a
                // rewrite agent holds the reply, the live reply stays empty until the rewrite arrives.
                sendSseEvent(reply, {
                  type: "message_saved",
                  data: heldForRewrite(savedPart ?? part.message),
                  remainingContent: holdForTextRewrite
                    ? ""
                    : replyParts
                        .slice(index + 1)
                        .map((rest) => rest.content)
                        .join("\n\n"),
                });
              }
              for (const key of firstPartKeys) extraUpdate[key] = key === "startsNewAssistantBubble" ? false : null;
              extraUpdate.geminiParts = null;
            }
            let refreshedMsg;
            if (roleplayActivity.some((item) => item.command.type === "interrupt")) {
              const committed = await chats.commitRoleplayInterruption({
                messageId: savedMsg.id,
                swipeIndex: savedSwipeIndex ?? savedMsg.activeSwipeIndex ?? 0,
                extraUpdate,
                target: roleplayInterruptionTarget,
                signal: generationSignal,
              });
              refreshedMsg = committed.message;
              const interrupted = committed.interruptedMessage;
              if (interrupted && roleplayInterruptionTarget) {
                sendSseEvent(reply, {
                  type: "roleplay_interrupted_message",
                  data: { message: interrupted, previousContent: roleplayInterruptionTarget.content },
                });
                for (const source of [...allChatMessages, ...advancedSourceMessages, ...roleplayTimeline]) {
                  if (source.id === interrupted.id) Object.assign(source, interrupted);
                }
                const previousBody = roleplayHistoryBodies.get(interrupted.id);
                const interruption = getRoleplayCommandActivity(parseExtra(refreshedMsg?.extra)).find(
                  (item) => item.command.type === "interrupt" && item.interruption?.targetMessageId === interrupted.id,
                );
                if (!previousBody || interruption?.command.type !== "interrupt")
                  throw new Error("Interrupted history changed during prompt formatting; retry generation.");
                {
                  const nextBody = updateInterruptedPromptHistory(
                    [...mappedMessages, ...finalMessages, ...runningMessagesForFollowUp, ...messagesForGen],
                    {
                      id: interrupted.id,
                      originalContent: roleplayInterruptionTarget.content,
                      interruptedContent: interrupted.content,
                      part: interruption.command.part,
                    },
                    previousBody,
                    wrapFormat,
                  );
                  roleplayHistoryBodies.set(interrupted.id, nextBody);
                }
                const responseIndex = roleplayResponseIndexes.get(interrupted.id);
                if (responseIndex !== undefined) {
                  allResponses[responseIndex] = interrupted.content;
                  if (allResponseSegments[responseIndex])
                    allResponseSegments[responseIndex]!.content = interrupted.content;
                }
              }
            } else {
              refreshedMsg =
                savedSwipeIndex !== null
                  ? await chats.updateMessageExtraForSwipe(savedMsg.id, savedSwipeIndex, extraUpdate)
                  : await chats.updateMessageExtra(savedMsg.id, extraUpdate);
            }
            if (influencesUsed && (influencesOwnerSaved ?? refreshedMsg != null)) {
              // Only the first reply of the turn owns them. A failed reply never gets here, and a reply deleted before
              // its record was saved leaves them queued too.
              connectedInfluenceUse = null;
              // The reply is saved with them; if marking them used fails, they stay queued and the reply goes on.
              await influencesUsed.consume().catch((error) => {
                logger.warn(error, "[generate] Could not mark connected influences used for chat %s", input.chatId);
              });
            }
            // Activation statistics count successfully saved replies, not Continue chunks.
            if (!input.continueMessageId) {
              recordLorebookActivations(db, {
                entryIds: lorebookScanSnapshot.activatedEntries.map((entry) => entry.id),
                chatId: input.chatId,
              });
            }

            clientGoneAtDelivery = clientDisconnected;
            // The turn goes on with the row as now saved, so the ready reply carries these extras, such as where its
            // sound cues are, without reading the row again (#10011).
            savedMsg = refreshedMsg ?? savedMsg;
            sendSseEvent(reply, {
              type: "message_saved",
              data: heldForRewrite(savedMsg),
            });

            if (chatMode === "game" && !input.impersonate) {
              const mapUpdates = parseMapUpdateCommands(fullResponse);
              if (mapUpdates.length > 0) {
                try {
                  const freshChat = await chats.getById(input.chatId);
                  const freshMeta = freshChat ? (parseExtra(freshChat.metadata) as Record<string, unknown>) : chatMeta;
                  const originalMap = (freshMeta.gameMap as GameMap | null) ?? null;
                  let nextMap = originalMap;
                  let latestLocation: string | null = null;

                  for (const command of mapUpdates) {
                    const updatedMap = applyMapUpdateCommand(nextMap, command);
                    if (!updatedMap) continue;
                    nextMap = updatedMap;
                    latestLocation = command.newLocation;
                  }

                  if (nextMap && nextMap !== originalMap) {
                    const nextMeta = withActiveGameMapMeta(freshMeta, nextMap);
                    await chats.updateMetadata(input.chatId, nextMeta);
                    chatMeta.gameMap = nextMeta.gameMap;
                    chatMeta.gameMaps = nextMeta.gameMaps;
                    chatMeta.activeGameMapId = nextMeta.activeGameMapId;
                    sendSseEvent(reply, { type: "game_map_update", data: nextMeta.gameMap });

                    const persistedMsg = refreshedMsg ?? savedMsg;
                    if (latestLocation && persistedMsg?.id && ownerSpatialProjection?.ownerMode !== "game") {
                      const persistedSwipeIndex = persistedMsg.activeSwipeIndex ?? 0;
                      const targetSnapshot =
                        (await gameStateStore.getByChatAndMessage(
                          input.chatId,
                          persistedMsg.id,
                          persistedSwipeIndex,
                        )) ?? baseGameStateSnapshot;
                      const locationPatch = applyTrackerFieldLocksToGameStatePatch(
                        { location: latestLocation },
                        targetSnapshot ? parseGameStateRow(targetSnapshot as Record<string, unknown>) : null,
                      );
                      await gameStateStore.updateByMessage(
                        persistedMsg.id,
                        persistedSwipeIndex,
                        input.chatId,
                        locationPatch,
                        undefined,
                        { baseSnapshot: await newReplyBase() },
                      );
                      sendSseEvent(reply, { type: "game_state_patch", data: locationPatch });
                    }

                    logger.info(
                      "[generate/game/map_update] chatId=%s applied=%d location=%s",
                      input.chatId,
                      mapUpdates.length,
                      latestLocation ?? "",
                    );
                  }
                } catch (err) {
                  logger.warn(err, "[generate/game/map_update] Failed to apply map_update");
                }
              }
            }

            // Evict cachedPrompt from older messages to save storage (keep last 2 assistant msgs).
            // Reuse the already-fetched message objects (they carry `extra`) rather than a
            // per-id chats.getMessage — the latter is a full table scan each in the file-native
            // store, which made this loop O(n^2) in total chat size (#3402). Only messages that
            // still hold a cachedPrompt need the (bounded) update + swipe cleanup.
            const allMsgs = await chats.listMessages(input.chatId);
            const staleAssistants = allMsgs.filter((m) => m.role === "assistant").slice(0, -2);
            for (const staleMsg of staleAssistants) {
              const staleExtra =
                typeof staleMsg.extra === "string" ? JSON.parse(staleMsg.extra) : (staleMsg.extra ?? {});
              if (!staleExtra.cachedPrompt) continue;
              await chats.updateMessageExtra(staleMsg.id, { cachedPrompt: null, cachedRequestBody: null });
              // Also clean swipes
              const swipes = await chats.getSwipes(staleMsg.id);
              for (const sw of swipes) {
                const swExtra = typeof sw.extra === "string" ? JSON.parse(sw.extra) : (sw.extra ?? {});
                if (swExtra.cachedPrompt) {
                  await chats.updateSwipeExtra(staleMsg.id, sw.index, { cachedPrompt: null, cachedRequestBody: null });
                }
              }
            }
          }

          // Mirror character response to Discord (fire-and-forget, skip regens/swipes)
          if (discordWebhookUrl && fullResponse.trim() && !input.impersonate && !input.regenerateMessageId) {
            const charName =
              chatMode === "game"
                ? await resolveGameDiscordSpeakerName()
                : (charInfo.find((c) => c.id === targetCharId)?.name ?? "Character");
            postToDiscordWebhook(discordWebhookUrl, { content: fullResponse, username: charName });
          }

          // Push notification for a closed app (fire-and-forget; the settings decide whether it sends).
          publishReplyPushNotification(
            db,
            {
              chatId: input.chatId,
              title:
                chatMode === "game"
                  ? chat.name?.trim() || "Game"
                  : `New message from ${charInfo.find((c) => c.id === targetCharId)?.name ?? "Character"}`,
              content: fullResponse,
            },
            {
              // The chain after the user's own message (#10936) is part of the chat they are in: notify it as a reply.
              autonomous: input.autonomous === true && input.autonomousIntentKey !== "exchange_after_user",
              clientDisconnected: clientGoneAtDelivery,
              regenerate: Boolean(input.regenerateMessageId),
              impersonate: Boolean(input.impersonate),
              content: fullResponse,
            },
          );

          // The reply this turn goes on with is a split reply's last part; the caller records the earlier ones.
          if (replyParts) fullResponse = replyParts.at(-1)!.content;
          return {
            savedMsg,
            savedSwipeIndex,
            response: fullResponse,
            earlierParts: replyParts?.slice(0, -1).map(({ message, content }) => ({ message, content })),
            commands: recoveredAlreadyAppliedSpatialTurn ? [] : parsedCommands,
            commandCharacterIds: recoveredAlreadyAppliedSpatialTurn ? [] : parsedCommandCharacterIds,
            oocMessages: recoveredAlreadyAppliedSpatialTurn ? [] : oocMessages,
            characterId: targetCharId,
          };
        };

        // Phase 2: Fire parallel agents alongside the main generation
        const hasParallelAgents = pipelineAgents.some((a) => a.phase === "parallel");
        let parallelPromise: Promise<AgentResult[]> | null = null;
        if (hasParallelAgents && !generationSignal.aborted) {
          deferParallelAgentEvents = true;
          parallelAgentStartPending = true;
          if (!agentContext.sequentialExecution) parallelPromise = pipeline.runParallel();
        }

        // Run generation
        // (firstSavedMsg/lastSavedMsg/collectedCommands/collectedOocMessages
        // are declared above the follow-up loop so they survive iterations.)

        const generationGuideInstruction = buildGenerationGuideInstruction(input.generationGuide, promptMacroContext);
        const buildRoleplayCharacterInstruction = (charName: string) =>
          groupTurnPromptEnabled && chatMode === "roleplay" ? `Respond ONLY as ${charName}.` : null;

        const mergedSpeaksOnlyTarget =
          !isGroupChat || Boolean(regenGroupChatIndividual) || mentionedConversationCharacters.length === 1;
        if (useIndividualLoop) {
          // Individual group mode: generate one response per character
          sendProgress("generating");
          let runningMessages = [...finalMessages];
          // Exchange turns leave @mention handoffs to the exchange reply chain, which counts and caps the replies.
          const routeCharacterMentions =
            !input.continueMessageId &&
            (chatMode === "conversation" || chatMode === "roleplay") &&
            !isExchangeIntent(input.autonomousIntentKey);

          if (generationGuideInstruction) {
            runningMessages.push({ role: "system", content: generationGuideInstruction });
          }
          const knownConversationMessageIds = new Set(
            scopedMessages
              .filter((message: any) => !supportsHiddenFromAI || !isMessageHiddenFromAI(message))
              .map((message: any) => message.id)
              .filter((messageId: unknown): messageId is string => typeof messageId === "string"),
          );

          const inTurnMessageIds = new Set<string>();
          for (let ci = 0; ci < respondingCharIds.length; ci++) {
            if (generationSignal.aborted) break;
            const charId = respondingCharIds[ci];
            if (!charId) continue;
            const charName = charInfo.find((c) => c.id === charId)?.name ?? "Character";
            if (decidesMessageVisibility && inTurnMessageIds.size) {
              // Earlier replies in this turn are decided before the next character reads them (#7192).
              await advancedMemory.settleMessageVisibility(input.chatId, {
                signal: generationSignal,
                debugMode: requestDebug,
              });
              for (const [index, message] of runningMessages.entries()) {
                if (!message.id || !inTurnMessageIds.has(message.id)) continue;
                const saved = await chats.getMessage(message.id);
                // Apply the saved list even when empty: the user may have unhidden this reply mid-turn.
                if (saved)
                  runningMessages[index] = {
                    ...message,
                    hiddenFromAICharacterIds: getMessageHiddenFromAICharacterIds(saved),
                  };
              }
              inTurnMessageIds.clear();
            }

            if (chatMode === "conversation") {
              const responderDelay = conversationResponderDelays.get(charId);
              const remainingDelayMs = responderDelay
                ? remainingConversationPresenceDelay(responderDelay.delayMs, conversationPresenceDelayStartedAt)
                : 0;
              if (responderDelay && remainingDelayMs > 0) {
                sendSseEvent(reply, {
                  type: "delayed",
                  characters: [groupResponderName(charId)],
                  characterIds: [charId],
                  characterStatuses: { [charId]: responderDelay.status },
                  status: responderDelay.status,
                  delayMs: remainingDelayMs,
                });
                await waitForConversationPresenceDelay(remainingDelayMs, generationSignal, {
                  skips: presenceSkips,
                  characterIds: [charId],
                });
                if (generationSignal.aborted) break;
              }

              if (responderDelay) {
                const refreshedMessages = await chats.listMessages(input.chatId);
                const latestUserMessageId = [...refreshedMessages]
                  .reverse()
                  .find((message) => message.role === "user")?.id;
                for (const message of refreshedMessages) {
                  if (message.role !== "user" || (supportsHiddenFromAI && isMessageHiddenFromAI(message))) continue;
                  const known = knownConversationMessageIds.has(message.id);
                  const index = runningMessages.findIndex((item) => item.id === message.id);
                  // Only an older quote needs rebuilding; preserve other already-formatted history.
                  if (known && (index < 0 || !parseExtra(message.extra).replyTo)) continue;
                  const mapped = await mapChatHistoryMessageForPrompt(message, latestUserMessageId);
                  applyRegexScriptsToPromptMessages([mapped], await getPromptRegexScripts(), {
                    resolveMacros: (value, randomSeed) =>
                      resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
                    targetCharacterId: promptTargetCharacterId,
                    targetPromptPresetId: presetId ?? null,
                  });
                  mapped.content = mapped.content.replace(/\n([ \t]*\n){2,}/g, "\n\n");
                  let resolved = resolveHistoryMessageMacros([mapped])[0] ?? mapped;
                  if (shouldPrefixGroupHistorySpeakers) {
                    resolved =
                      prefixGroupIndividualHistorySpeakers([resolved], {
                        personaName,
                        characterNamesById: await getGroupHistoryCharacterNamesById(),
                      })[0] ?? resolved;
                  }
                  if (known) runningMessages[index] = { ...runningMessages[index], ...resolved };
                  else {
                    knownConversationMessageIds.add(message.id);
                    runningMessages.push(resolved);
                  }
                }
              }
              sendSseEvent(reply, { type: "typing", characters: [groupResponderName(charId)] });
            }

            // Tell the client which character is responding next
            sendSseEvent(reply, {
              type: "group_turn",
              data: { characterId: charId, characterName: charName, index: ci },
            });

            // Conversation puts its short turn instruction in Output Format.
            // Keep the established Roleplay instruction placement unchanged.
            const charInstruction = buildRoleplayCharacterInstruction(charName);
            const messagesWithInstruction = [...runningMessages];
            // Add as a system message at the end (just before any trailing user message)
            if (charInstruction) {
              messagesWithInstruction.push({ role: "system", content: charInstruction });
            }
            // @Name handoffs are a Conversation convention. Roleplay's turn
            // instruction is only the reminder above, so replies don't end in
            // @-pings (#7319); a mention a reply writes anyway still routes below.
            if (routeCharacterMentions && groupTurnPromptEnabled && chatMode === "conversation") {
              messagesWithInstruction.push({
                role: "system",
                contextKind: "injection",
                content:
                  "You may address another group member with @Name to invite their next reply. Each available character can reply once in this turn.",
              });
            }

            const genResult = await generateForCharacter(
              charId,
              messagesWithInstruction,
              ci === respondingCharIds.length - 1,
            );
            if (!genResult) {
              if (generationSignal.aborted) break;
              continue;
            }
            // A reply split at scene breaks is read and decided part by part, like separate replies.
            const replyParts = [
              ...(genResult.earlierParts ?? []),
              { message: genResult.savedMsg, content: genResult.response },
            ];
            firstSavedMsg ??= replyParts[0]!.message;
            lastSavedMsg = genResult.savedMsg;
            lastSavedSwipeIndex = genResult.savedSwipeIndex;
            // Rewrite agents rewrite only the last reply, so an earlier responder's held parts show their text again.
            if (holdForTextRewrite)
              for (const part of lastReplyEarlierParts)
                sendSseEvent(reply, {
                  type: "text_rewrite",
                  data: { messageId: part.message.id, editedText: part.content, changes: [], rewriteApplied: false },
                });
            lastReplyEarlierParts = genResult.earlierParts ?? [];
            currentIterationSavedMsg = genResult.savedMsg;
            for (const part of replyParts) {
              if (typeof part.message?.id === "string") {
                knownConversationMessageIds.add(part.message.id);
                inTurnMessageIds.add(part.message.id);
                roleplayResponseIndexes.set(part.message.id, allResponses.length);
              }
              allResponses.push(part.content);
              allResponseSegments.push({ characterId: charId, characterName: charName, content: part.content });
            }
            recordExpressionTarget(genResult.savedMsg, charId);
            if (typeof genResult.savedMsg?.id === "string")
              individualReplyTargets.set(charId, {
                messageId: genResult.savedMsg.id,
                swipeIndex: genResult.savedSwipeIndex ?? genResult.savedMsg.activeSwipeIndex ?? 0,
              });
            for (const cmd of genResult.commands) {
              collectedCommands.push({
                command: cmd,
                characterId: charId,
                messageId: genResult.savedMsg?.id ?? "",
                swipeIndex: genResult.savedSwipeIndex ?? genResult.savedMsg?.activeSwipeIndex ?? 0,
              });
            }
            collectedOocMessages.push(...genResult.oocMessages);

            if (routeCharacterMentions) {
              // Reuse this turn's queue: prioritize mentions, but never revisit a speaker.
              const visited = new Set(respondingCharIds.slice(0, ci + 1));
              let mentioned = getExplicitlyMentionedCharacterIds(
                replyParts.map((part) => part.content).join("\n\n"),
              ).filter((id) => !visited.has(id));
              let remaining = respondingCharIds.slice(ci + 1).filter((id) => !mentioned.includes(id!));
              let queueChanged = false;
              if (shouldAccountAutonomousGeneration && mentioned.length > 0) {
                // Every autonomous reply counts, so handoffs must fit the daily
                // limit together with the replies already queued (#7055).
                const { schedules } = await chats.resolveConversationPresenceState(input.chatId);
                let projectedMeta = chatMeta;
                const reserve = (id: string) => {
                  // Like /autonomous/check, a character without a schedule uses its card talkativeness.
                  const capSchedule = schedules[id] ?? {
                    talkativeness: Math.round((charInfo.find((c) => c.id === id)?.talkativeness ?? 0.5) * 100),
                  };
                  const next = { ...projectedMeta, ...buildAutonomousDailyBudgetPatch(projectedMeta, id) };
                  // Like /autonomous/exchange, a handoff never takes a shared limit's last check-in.
                  const capMeta = sharesAutonomousDailyBudget(projectedMeta) ? next : projectedMeta;
                  if (isAutonomousDailyBudgetExhausted(id, capSchedule, capMeta)) return false;
                  projectedMeta = next;
                  return true;
                };
                // Queued replies keep their place first; any that no longer fit the limit leave the queue.
                const kept = remaining.filter((id) => !id || reserve(id));
                queueChanged = kept.length !== remaining.length;
                remaining = kept;
                mentioned = mentioned.filter(reserve);
              }
              if (mentioned.length > 0 || queueChanged) {
                for (const id of mentioned) {
                  const delay = conversationMentionResponderDelays.get(id);
                  if (delay && !conversationResponderDelays.has(id)) conversationResponderDelays.set(id, delay);
                }
                respondingCharIds.splice(ci + 1, respondingCharIds.length, ...mentioned, ...remaining);
                const pending = respondingCharIds.slice(ci + 1);
                sendSseEvent(reply, {
                  type: "response_queue",
                  data: {
                    characterIds: pending,
                    characters: pending.map((id, index) => ({
                      id,
                      name: groupResponderName(id!),
                      order: index + 1,
                    })),
                  },
                });
              }
            }

            // Add this character's response to the running context for the next character
            for (const part of replyParts) {
              const inTurnMessage = {
                id: part.message?.id,
                role: "assistant",
                content:
                  chatMode === "roleplay"
                    ? conversationPromptHistoryContent(
                        roleplayTimeline.find((message) => message.id === part.message?.id) ?? {
                          role: "assistant",
                          content: part.content,
                        },
                        chatMode,
                      )
                    : part.content,
                contextKind: "history",
                characterId: charId,
              } as const;
              if (shouldPrefixGroupHistorySpeakers && !deferGroupPromptRegex) {
                const characterNamesById = await getGroupHistoryCharacterNamesById();
                const [prefixed] = prefixGroupIndividualHistorySpeakers([inTurnMessage], {
                  personaName,
                  characterNamesById,
                });
                roleplayHistoryBodies.set(inTurnMessage.id, (prefixed ?? inTurnMessage).content);
                runningMessages.push(prefixed ?? inTurnMessage);
              } else {
                roleplayHistoryBodies.set(inTurnMessage.id, inTurnMessage.content);
                runningMessages.push(inTurnMessage);
              }
            }
          }
        } else {
          // Single/merged: one generation
          sendProgress("generating");
          let targetCharId =
            typeof input.forCharacterId === "string" && characterIds.includes(input.forCharacterId)
              ? input.forCharacterId
              : ((chatMode === "conversation"
                  ? (
                      availableGroupCharacters.find((character) => character.id === groupExchangeOpenerId) ??
                      availableGroupCharacters[0]
                    )?.id
                  : characterIds[0]) ?? null);
          const sentMessages = [...finalMessages];
          // A user-message rewrite instruction stays last. A guide ("do not include a reply from {{user}}") after it
          // can turn the user's swipe into a character's reply.
          const userRewrite = tailMessages.googleUserRegenerationInjected ? sentMessages.pop() : undefined;

          if (generationGuideInstruction) {
            sentMessages.push({ role: "system", content: generationGuideInstruction });
          }

          if (mentionedConversationCharacters.length > 0 && !regenGroupChatIndividual) {
            const mentionedNames = mentionedConversationCharacters.map((character) => character.name);

            if (mentionedConversationCharacters.length === 1) {
              const mentionedCharacter = mentionedConversationCharacters[0]!;
              targetCharId = mentionedCharacter.id;
              sentMessages.push({
                role: "system",
                content: `Respond ONLY as ${mentionedCharacter.name}. The user's latest message explicitly @mentions ${mentionedCharacter.name}, so no other character should reply to this turn.`,
              });
            } else {
              sentMessages.push({
                role: "system",
                content: `The user's latest message explicitly @mentions ${mentionedNames.join(", ")}. Only those mentioned characters may reply to this turn. Do not include any response lines from any other character.`,
              });
            }
          }

          if (regenGroupChatIndividual) {
            if (regenMsg?.chatId !== input.chatId) {
              sendSseEvent(reply, { type: "error", data: "Regenerated message does not belong to this chat" });
              return;
            }
            if (!regenMsg?.characterId) {
              sendSseEvent(reply, { type: "error", data: "Regenerated message is missing character" });
              return;
            }

            // Conversation puts its short turn instruction in Output Format.
            targetCharId = regenMsg?.characterId ?? null;
            const targetCharName = charInfo.find((c) => c.id === targetCharId)?.name ?? "Character";
            const charInstruction = buildRoleplayCharacterInstruction(targetCharName);
            if (charInstruction) {
              sentMessages.push({ role: "system", content: charInstruction });
            }
          }
          if (userRewrite) sentMessages.push(userRewrite);

          // A merged group generation may voice several characters unless a regen
          // target or a single explicit @mention pins it to exactly one speaker.
          const genResult = await generateForCharacter(targetCharId, sentMessages, true, mergedSpeaksOnlyTarget);
          if (input.impersonateDraft) {
            // The draft was sent back unsaved: no reply was written, so nothing after it runs.
            sendSseEvent(reply, { type: "done", data: "" });
            return;
          }
          if (genResult) {
            // A reply split at scene breaks: agents read every part, each with its own whispers.
            for (const part of genResult.earlierParts ?? []) {
              firstSavedMsg ??= part.message;
              roleplayResponseIndexes.set(part.message.id, allResponses.length);
              allResponses.push(part.content);
              allResponseSegments.push({
                ...(genResult.characterId ? { characterId: genResult.characterId } : {}),
                characterName:
                  charInfo.find((character) => character.id === genResult.characterId)?.name ?? "Character",
                content: part.content,
              });
            }
            lastReplyEarlierParts = genResult.earlierParts ?? [];
            firstSavedMsg ??= genResult.savedMsg;
            lastSavedMsg = genResult.savedMsg;
            lastSavedSwipeIndex = genResult.savedSwipeIndex;
            currentIterationSavedMsg = genResult.savedMsg;
            recordExpressionTarget(genResult.savedMsg, genResult.characterId);
            for (let cmdIndex = 0; cmdIndex < genResult.commands.length; cmdIndex++) {
              collectedCommands.push({
                command: genResult.commands[cmdIndex]!,
                // Merged group responses attribute each command to its speaker; fall
                // back to the generation's character when no attribution is available.
                characterId: genResult.commandCharacterIds?.[cmdIndex] ?? genResult.characterId,
                messageId: genResult.savedMsg?.id ?? "",
                swipeIndex: genResult.savedSwipeIndex ?? genResult.savedMsg?.activeSwipeIndex ?? 0,
              });
            }
            collectedOocMessages.push(...genResult.oocMessages);
            const characterName = genResult.characterId
              ? (charInfo.find((character) => character.id === genResult.characterId)?.name ?? "Character")
              : "Character";
            allResponseSegments.push({
              ...(genResult.characterId ? { characterId: genResult.characterId } : {}),
              characterName,
              content: genResult.response,
            });
          }
          if (genResult?.savedMsg?.id) roleplayResponseIndexes.set(genResult.savedMsg.id, allResponses.length);
          allResponses.push(fullResponse);
        }

        const combinedResponse = allResponses.join("\n\n");
        const completedResponse = continuedMessageRewriteSource ?? combinedResponse;
        // Agents read the new reply with its whispers (#7430). Text rewrite agents still edit the public text.
        const responseMessageIds = new Map([...roleplayResponseIndexes].map(([id, index]) => [index, id]));
        const agentReplyText = (text: string, id: unknown) =>
          roleplayAgentText(
            text,
            roleplayTimeline.find((message) => message.id === id),
            agentWhisperNames,
          );
        const agentCompletedResponse =
          continuedMessageRewriteSource !== null
            ? agentReplyText(continuedMessageRewriteSource, input.continueMessageId)
            : allResponses
                .map((response, index) => agentReplyText(response, responseMessageIds.get(index)))
                .join("\n\n");
        // The Illustrator's scene-background tail: a new place gets a new background, the same place its
        // weather version. Made by the Illustrator's own result, or by the optional Decision model checks
        // on a reply the Illustrator skipped. Runs after "done", once the trackers have saved.
        const illustratorAutomaticBackgrounds = illustratorBackgroundGenerationEnabled(chatMode, chatMeta);
        const illustratorWeatherVersions = illustratorWeatherVersionsEnabled(chatMode, chatMeta);
        const illustratorTimeVersions = illustratorTimeVersionsEnabled(chatMode, chatMeta);
        const illustratorChecks = illustratorDecisionChecks(chatMeta, {
          automaticBackgrounds: illustratorAutomaticBackgrounds,
          weatherVersions: illustratorWeatherVersions,
          timeVersions: illustratorTimeVersions,
        });
        const noIllustratorDecisions = {
          locationChanged: null,
          weatherChanged: null,
          weather: null,
          timeChanged: null,
          time: null,
        };
        const askIllustratorBackgroundDecisions = async (pickWeather: boolean, pickTime: boolean) => {
          if (!illustratorChecks.location && !illustratorChecks.weather && !illustratorChecks.time) {
            return noIllustratorDecisions;
          }
          const backend = await resolveDecisionBackend(
            {
              getLocalDefault: () => appSettings.get(DECISION_SETTINGS_KEYS.localDefault),
              getThinkingPreGeneration: async () =>
                (await appSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
              getDefaultConnection: () => connections.getDefaultForDecision(),
              getConnectionWithKey: (id) => connections.getWithKey(id),
              debugMode: requestDebug,
            },
            agentSignal,
          ).catch(() => null);
          if (!backend) return noIllustratorDecisions;
          return askIllustratorDecisionChecks({
            backend,
            checks: illustratorChecks,
            pickWeather,
            pickTime,
            messages: [
              ...agentContext.recentMessages
                .slice(-4)
                .map((message) => ({ role: message.role, content: message.content })),
              { role: "assistant", content: agentCompletedResponse },
            ],
            signal: agentSignal,
          });
        };
        // Where this turn's story is (tracker text + World Maps place) checked against the chat's pinned places.
        // Background pictures (with places) in the galleries of the chat's characters and persona.
        let galleryPinsLoad: Promise<LocationBackgroundPin[]> | null = null;
        const galleryPinsForChat = () =>
          (galleryPinsLoad ??=
            chatMode === "roleplay"
              ? loadGalleryBackgroundPins({
                  characters: charInfo.map((character) => ({ id: character.id, name: character.name })),
                  persona: personaId ? { id: personaId, name: personaName } : null,
                  characterGallery,
                  personaGallery,
                }).catch((err: unknown) => {
                  logger.warn(err, "[location-backgrounds] Could not load gallery background pins");
                  return [];
                })
              : Promise.resolve([]));
        const replySpeakerName = () =>
          (lastSavedMsg as { role?: string } | null)?.role === "user"
            ? personaName
            : (charInfo.find(
                (character) => character.id === (lastSavedMsg as { characterId?: string } | null)?.characterId,
              )?.name ?? null);
        /** The tracker state saved for this reply, else the state the turn started with. */
        const trackedStateForTurn = async (snapshotMessageId: string, snapshotSwipeIndex: number) => {
          const snapshot = snapshotMessageId
            ? await gameStateStore.getByChatAndMessage(input.chatId, snapshotMessageId, snapshotSwipeIndex)
            : null;
          return snapshot ? parseGameStateRow(snapshot as Record<string, unknown>) : gameState;
        };
        const pinnedSceneBackgroundForTurn = async (snapshotMessageId: string, snapshotSwipeIndex: number) => {
          const state = await trackedStateForTurn(snapshotMessageId, snapshotSwipeIndex);
          const projection = hierarchicalMapsEnabledForChat
            ? await resolveOwnerSpatialProjection(input.chatId, {}, chatMeta)
            : null;
          return pinnedSceneBackground({
            chatMode,
            chatMetadata: chatMeta,
            location: state?.location ?? null,
            projection,
            userName: personaName,
            characterNames: charInfo.map((character) => character.name),
            // The reply's character: "my bedroom" in John's reply is John's.
            speakerName: replySpeakerName(),
            weather: state?.weather ?? null,
            weatherVersions: illustratorWeatherVersionsEnabled(chatMode, chatMeta),
            time: state?.time ?? null,
            timeVersions: illustratorTimeVersionsEnabled(chatMode, chatMeta),
            galleryPins: await galleryPinsForChat(),
          });
        };
        const makeIllustratorBackgroundTail = (tail: {
          illustratorAgent: ResolvedAgent;
          /** The Illustrator ran on this reply (its run interval), not only the Decision model checks. */
          illustratorRan: boolean;
          requestedBackground: boolean;
          illustratorReason?: string;
          messageId: string;
          swipeIndex: number;
        }) => {
          const automaticBackgroundsEnabled = illustratorAutomaticBackgrounds;
          const weatherVersionsEnabled = illustratorWeatherVersions;
          const timeVersionsEnabled = illustratorTimeVersions;
          const backgroundAtDecision =
            typeof chatMeta.background === "string" && chatMeta.background.trim() ? chatMeta.background.trim() : null;
          const trackedLocationAtDecision = gameState?.location ?? null;
          const trackedTimeOfDayAtDecision = backgroundTimeOfDay(gameState?.time);
          const backgroundReply = { chatId: input.chatId, messageId: tail.messageId, swipeIndex: tail.swipeIndex };
          /** Shows a picture only while the chat still shows `before` and this reply is still the newest. */
          const showIfUnchanged = (filename: string, before: string | null) =>
            showBackgroundIfUnchanged(chats, backgroundReply, filename, before, () => agentSignal.aborted);
          return async () => {
            try {
              const freshChat = await chats.getById(input.chatId);
              const freshMeta = parseExtra(freshChat?.metadata) as Record<string, unknown>;
              const backgroundBeforeGeneration =
                typeof freshMeta.background === "string" && freshMeta.background.trim()
                  ? freshMeta.background.trim()
                  : null;
              // A pinned place keeps its picture: no new background, only its weather version.
              const pinnedHere = locationBackgroundPinsApply(chatMode, freshMeta, await galleryPinsForChat())
                ? await pinnedSceneBackgroundForTurn(tail.messageId, tail.swipeIndex)
                : null;
              // A picture picked by hand in a pinned place stays: only the pin's own picture gets versions.
              if (
                pinnedHere &&
                backgroundBeforeGeneration &&
                (await chatBackgroundPlainPicture(backgroundBeforeGeneration)) !==
                  (await chatBackgroundPlainPicture(pinnedHere.filename))
              ) {
                return;
              }
              if (
                backgroundBeforeGeneration !== backgroundAtDecision &&
                !(backgroundBeforeGeneration && backgroundsShownThisTurn.has(backgroundBeforeGeneration)) &&
                !pinnedHere
              ) {
                logger.info(
                  "[illustrator-background] Skipping automatic background because the active background changed after the Illustrator decision",
                );
                return;
              }

              const latestSnapshot = tail.messageId
                ? await gameStateStore.getByChatAndMessage(input.chatId, tail.messageId, tail.swipeIndex)
                : await gameStateStore.getForGeneration(input.chatId, { preferLatestVisible: true });
              const latestGameState = latestSnapshot
                ? parseGameStateRow(latestSnapshot as Record<string, unknown>)
                : gameState;
              const trackerLocationChanged = illustratorTrackerLocationChanged(
                trackedLocationAtDecision,
                latestGameState?.location,
              );
              // Optional Decision model checks (off by default): they read every reply and only add reasons to act.
              const trackedWeather = latestGameState?.weather?.trim() ?? "";
              const trackedTime = latestGameState?.time?.trim() ?? "";
              const decided = await askIllustratorBackgroundDecisions(
                trackedWeather.length === 0,
                backgroundTimeOfDay(trackedTime) === "",
              );
              // Saved only from the newest reply, so an older reply finishing late can't overwrite a newer pick.
              try {
                await saveDecisionPicksIfNewest(chats, backgroundReply, decided, () => agentSignal.aborted);
              } catch {
                /* only a fallback for later replies */
              }
              const decidedNewPlace = decided.locationChanged === true;
              // The World State clock moved to another part of the day (night -> dawn) on this reply.
              const trackedTimeOfDay = backgroundTimeOfDay(trackedTime);
              const trackerTimeOfDayChanged =
                !!trackedTimeOfDay && !!trackedTimeOfDayAtDecision && trackedTimeOfDay !== trackedTimeOfDayAtDecision;
              // A reply the Illustrator skipped that only has a time change to show never paints a new place.
              const mayPaintNewPlace = tail.illustratorRan || illustratorChecks.location || illustratorChecks.weather;
              if (trackerLocationChanged && !mayPaintNewPlace && !pinnedHere) return;
              // The story's weather and time of day. Without a World State weather or time, the Decision
              // model's pick on this reply, else its last saved pick, stands in for it.
              const savedDecisionWeather =
                typeof freshMeta.illustratorDecisionWeather === "string" ? freshMeta.illustratorDecisionWeather : "";
              const savedDecisionTime =
                typeof freshMeta.illustratorDecisionTime === "string" ? freshMeta.illustratorDecisionTime : "";
              const weatherNow = weatherVersionsEnabled
                ? trackedWeather || decided.weather || (illustratorChecks.weather ? savedDecisionWeather : "")
                : "";
              const timeNow = timeVersionsEnabled
                ? (trackedTimeOfDay ? trackedTime : "") ||
                  decided.time ||
                  (illustratorChecks.time ? savedDecisionTime : "")
                : "";
              if (
                !automaticBackgroundsEnabled ||
                pinnedHere ||
                (!tail.requestedBackground && !trackerLocationChanged && !decidedNewPlace)
              ) {
                // Same place: show it in the story's weather and time of day (each version made once, then reused).
                if (!weatherNow && !timeNow) return;
                // A reply the Illustrator skipped is only looked at when the weather or the time of day changed.
                // The Decision model's first pick (nothing saved before) counts as a change.
                const decidedWeatherIsNew = !!decided.weather && decided.weather !== savedDecisionWeather;
                const decidedTimeIsNew = !!decided.time && decided.time !== savedDecisionTime;
                if (
                  !tail.illustratorRan &&
                  decided.weatherChanged !== true &&
                  decided.timeChanged !== true &&
                  !decidedWeatherIsNew &&
                  !decidedTimeIsNew &&
                  !(timeNow && trackerTimeOfDayChanged)
                ) {
                  return;
                }
                const weatherPlan = await planChatBackgroundVersion(backgroundBeforeGeneration, {
                  weather: weatherNow || null,
                  time: timeNow || null,
                });
                if (weatherPlan.kind === "keep") return;
                let weatherFilename: string | null = null;
                let weatherGenerated = false;
                if (weatherPlan.kind === "switch") {
                  weatherFilename = weatherPlan.filename;
                } else {
                  const made = await generateIllustratorBackgroundWeatherVersion({
                    db,
                    chatId: input.chatId,
                    chatName: chat.name,
                    chatMode: chatMode === "game" ? "game" : "roleplay",
                    chatMetadata: freshMeta,
                    currentBackground: backgroundBeforeGeneration,
                    illustratorAgent: tail.illustratorAgent,
                    assistantResponse: agentCompletedResponse,
                    gameState: latestGameState,
                    recentMessages: agentContext.recentMessages,
                    signal: agentSignal,
                    debugLog,
                    baseFilename: weatherPlan.baseFilename,
                    version: weatherPlan.version,
                    time: weatherPlan.time,
                    scenePrompt: weatherPlan.scenePrompt,
                  });
                  if (!made) return;
                  weatherFilename = made.filename;
                  weatherGenerated = true;
                }
                const chatAfterWeather = await chats.getById(input.chatId);
                const metaAfterWeather = parseExtra(chatAfterWeather?.metadata) as Record<string, unknown>;
                const backgroundAfterWeather =
                  typeof metaAfterWeather.background === "string" && metaAfterWeather.background.trim()
                    ? metaAfterWeather.background.trim()
                    : null;
                if (backgroundAfterWeather !== backgroundBeforeGeneration || agentSignal.aborted) return;
                if (!weatherFilename || !(await showIfUnchanged(weatherFilename, backgroundBeforeGeneration))) return;
                sendSseEvent(reply, {
                  type: "agent_result",
                  data: {
                    agentType: "illustrator",
                    agentName: tail.illustratorAgent.name ?? "Illustrator",
                    resultType: "background_change",
                    data: {
                      chosen: weatherFilename,
                      generated: weatherGenerated,
                      weatherVersion: true,
                      reason: [weatherNow ? `Weather: ${weatherNow}` : "", timeNow ? `Time: ${timeNow}` : ""]
                        .filter(Boolean)
                        .join(". "),
                    },
                    success: true,
                    error: null,
                  },
                });
                logger.info(
                  '[background-weather] Showing "%s" for weather "%s", time "%s"',
                  weatherFilename,
                  weatherNow || "-",
                  timeNow || "-",
                );
                return;
              }
              const backgroundDecisionReason = tail.requestedBackground
                ? tail.illustratorReason
                : trackerLocationChanged
                  ? `Tracker location changed from ${trackedLocationAtDecision || "an unspecified location"} to ${latestGameState?.location}.`
                  : "The decision model read that the latest message moves the scene to a new place.";
              if (trackerLocationChanged && !tail.requestedBackground) {
                logger.info(
                  '[illustrator-background] Tracker location changed from "%s" to "%s"; generating despite a false Illustrator background decision',
                  trackedLocationAtDecision || "(none)",
                  latestGameState?.location,
                );
              }
              // A place the chat already has a picture of (pin, then library by name/tags) is shown, not painted again.
              const weatherForReuse = weatherNow;
              const timeForReuse = timeNow;
              // When only the Decision model saw a move, the tracker still names the old place: match the
              // place name the background plan writes instead, so the old place's picture isn't reused.
              const trackerNamesThisPlace = trackerLocationChanged || tail.requestedBackground || !decidedNewPlace;
              const existingHere = await findExistingSceneBackground({
                chatMode,
                chatMetadata: freshMeta,
                location: trackerNamesThisPlace ? (latestGameState?.location ?? null) : null,
                projection: hierarchicalMapsEnabledForChat
                  ? await resolveOwnerSpatialProjection(input.chatId, {}, chatMeta)
                  : null,
                userName: personaName,
                characterNames: charInfo.map((character) => character.name),
                speakerName: replySpeakerName(),
                weather: weatherForReuse,
                weatherVersions: weatherVersionsEnabled,
                time: timeForReuse,
                timeVersions: timeVersionsEnabled,
                galleryPins: await galleryPinsForChat(),
              });
              const reuseFromPlan = async (plan: { locationName: string }) => {
                // No tracker location to go by: the Prompt Model's place name is matched instead.
                const library = readChatBackgroundLibrary();
                const found =
                  matchLibraryBackgroundForLocation(plan.locationName, library) ??
                  // Optional: no name matches, so a decision model that reads pictures looks at a
                  // few backgrounds sharing words with the place, and reuses one that shows it.
                  (freshMeta.illustratorReuseByLooking === true
                    ? await reuseLibraryBackgroundByLooking(db, plan.locationName, library, agentSignal)
                    : null);
                if (!found) return null;
                if (!weatherForReuse && !timeForReuse) return found;
                const weatherPlan = await planChatBackgroundVersion(found, {
                  weather: weatherForReuse || null,
                  time: timeForReuse || null,
                });
                return weatherPlan.kind === "switch" ? weatherPlan.filename : found;
              };
              const picked = existingHere
                ? {
                    filename: existingHere.filename,
                    locationName: latestGameState?.location ?? existingHere.filename,
                    reason: `Already in the library for ${latestGameState?.location ?? "this place"}.`,
                    tags: [] as string[],
                    reused: true,
                  }
                : await generateIllustratorSceneBackground({
                    db,
                    chatId: input.chatId,
                    chatName: chat.name,
                    chatMode: chatMode === "game" ? "game" : "roleplay",
                    chatMetadata: freshMeta,
                    currentBackground: backgroundBeforeGeneration ?? currentBackground,
                    illustratorAgent: tail.illustratorAgent,
                    assistantResponse: agentCompletedResponse,
                    decisionReason: backgroundDecisionReason,
                    // Without a World State weather or time, the Decision model's picks are painted (and recorded).
                    gameState:
                      latestGameState && (weatherNow || timeNow)
                        ? {
                            ...latestGameState,
                            weather: latestGameState.weather?.trim() ? latestGameState.weather : weatherNow || null,
                            time: backgroundTimeOfDay(latestGameState.time) ? latestGameState.time : timeNow || null,
                          }
                        : latestGameState,
                    recentMessages: agentContext.recentMessages,
                    signal: agentSignal,
                    debugLog,
                    reuseExisting: chatMode === "roleplay" ? reuseFromPlan : undefined,
                  });
              // A picture the chat already had arrives in today's weather and time: its version, made once when missing.
              let generated = picked;
              if (picked.reused === true && (weatherForReuse || timeForReuse)) {
                const reuseWeather = await planChatBackgroundVersion(picked.filename, {
                  weather: weatherForReuse || null,
                  time: timeForReuse || null,
                });
                if (reuseWeather.kind === "switch") {
                  generated = { ...picked, filename: reuseWeather.filename };
                } else if (reuseWeather.kind === "generate") {
                  const made = await generateIllustratorBackgroundWeatherVersion({
                    db,
                    chatId: input.chatId,
                    chatName: chat.name,
                    chatMode: chatMode === "game" ? "game" : "roleplay",
                    chatMetadata: freshMeta,
                    currentBackground: picked.filename,
                    illustratorAgent: tail.illustratorAgent,
                    assistantResponse: agentCompletedResponse,
                    gameState: latestGameState,
                    recentMessages: agentContext.recentMessages,
                    signal: agentSignal,
                    debugLog,
                    baseFilename: reuseWeather.baseFilename,
                    version: reuseWeather.version,
                    time: reuseWeather.time,
                    scenePrompt: reuseWeather.scenePrompt,
                  });
                  if (made) {
                    generated = {
                      ...picked,
                      filename: made.filename,
                      reason: [
                        picked.reason,
                        weatherForReuse ? `Weather: ${weatherForReuse}.` : "",
                        timeForReuse ? `Time: ${timeForReuse}.` : "",
                      ]
                        .filter(Boolean)
                        .join(" "),
                    };
                  }
                }
              }
              if (generated.filename === backgroundBeforeGeneration) {
                logger.info('[illustrator-background] "%s" already shows this place', generated.filename);
                return;
              }

              const chatAfterGeneration = await chats.getById(input.chatId);
              const metaAfterGeneration = parseExtra(chatAfterGeneration?.metadata) as Record<string, unknown>;
              const backgroundAfterGeneration =
                typeof metaAfterGeneration.background === "string" && metaAfterGeneration.background.trim()
                  ? metaAfterGeneration.background.trim()
                  : null;
              if (backgroundAfterGeneration !== backgroundBeforeGeneration) {
                logger.info(
                  "[illustrator-background] Saved %s to the library without activating it because the background changed during generation",
                  generated.filename,
                );
                return;
              }
              if (agentSignal.aborted) return;
              if (!(await showIfUnchanged(generated.filename, backgroundBeforeGeneration))) return;
              sendSseEvent(reply, {
                type: "agent_result",
                data: {
                  agentType: "illustrator",
                  agentName: tail.illustratorAgent.name ?? "Illustrator",
                  resultType: "background_change",
                  data: {
                    chosen: generated.filename,
                    generated: generated.reused !== true,
                    location: generated.locationName,
                    reason: generated.reason,
                    tags: generated.tags,
                  },
                  success: true,
                  error: null,
                },
              });
              logger.info(
                '[illustrator-background] %s and activated "%s" for %s',
                generated.reused ? "Reused" : "Generated",
                generated.filename,
                generated.locationName,
              );
            } catch (backgroundError) {
              logger.error(backgroundError, "[illustrator-background] Automatic scene background failed");
              sendSseEvent(reply, {
                type: "agent_error",
                data: {
                  agentType: "illustrator",
                  agentName: tail.illustratorAgent.name ?? "Illustrator",
                  retryTarget: "background",
                  error: `Background generation failed: ${
                    backgroundError instanceof Error ? backgroundError.message : String(backgroundError)
                  }`,
                },
              });
            }
          };
        };
        let assistantMessageReadySent = false;
        const sendAssistantMessageReady = async (savedMessage?: typeof currentIterationSavedMsg) => {
          if (assistantMessageReadySent || generationSignal.aborted || input.impersonate) return;
          const messageId = (currentIterationSavedMsg as { id?: unknown } | null)?.id;
          if (typeof messageId !== "string" || !messageId) return;
          const readyMessage = savedMessage ?? (await chats.getMessage(messageId));
          if (!readyMessage || readyMessage.role !== "assistant") return;
          // A false socket write can mean the event was queued under backpressure. Do not send it twice.
          assistantMessageReadySent = true;
          sendSseEvent(reply, {
            type: "assistant_message_ready",
            data: readyMessage,
          });
          // The client releases its composer on this event. Release the matching server slot at once,
          // including while unrelated post-agent activation questions are still running.
          if (chatMode === "roleplay" && assistantMessageReadySent) {
            moveToActiveAgentRuns(messageId, lastSavedSwipeIndex ?? readyMessage.activeSwipeIndex ?? 0);
          }
        };

        // No enabled editor can change this text. Speaker/emotion extraction may start now, without
        // waiting for activation decisions for trackers or any other non-rewriting agent (#8026).
        if (chatMode === "roleplay" && textRewriteRunAgents.length === 0) {
          // Readiness also unlocks the next turn: commit this prompt's variable changes first.
          await persistChatMacroVariables();
          await sendAssistantMessageReady(currentIterationSavedMsg);
        }

        const continuedTargetIndex = input.continueMessageId
          ? chatMessages.findIndex((message) => message.id === input.continueMessageId)
          : -1;
        const postActivationMessages =
          continuedTargetIndex >= 0
            ? chatMessages.map((message, index) =>
                index === continuedTargetIndex ? { ...message, content: completedResponse } : message,
              )
            : [
                ...chatMessages,
                {
                  role: "assistant",
                  content: completedResponse,
                  // Combined group replies are narration; a single speaker retains its identity.
                  characterId:
                    allResponseSegments.length === 1 && (useIndividualLoop || mergedSpeaksOnlyTarget)
                      ? (lastSavedMsg?.characterId ?? null)
                      : null,
                },
              ];
        const inactivePostProcessingAgentIds = new Set<string>();
        for (const agent of resolvedAgents) {
          if (agent.phase !== "post_processing" || !agentSupportsActivationGate(agent.type)) continue;
          const activation = matchCustomAgentActivation(agent.settings, postActivationMessages);
          if (!activation.configured || activation.matched) continue;
          inactivePostProcessingAgentIds.add(agent.id);
          logger.debug(
            "[agents] Skipping agent %s because no activation keywords matched in the completed response window of %d messages",
            agent.type,
            activation.scanDepth,
          );
        }
        const inactivePostQuestionIds = await gateActivationQuestions(
          resolvedAgents.filter((agent) => !inactivePostProcessingAgentIds.has(agent.id)),
          postActivationMessages,
          true,
        );
        for (const id of inactivePostQuestionIds) inactivePostProcessingAgentIds.add(id);
        if (inactivePostProcessingAgentIds.size > 0) {
          for (let index = resolvedAgents.length - 1; index >= 0; index--) {
            if (inactivePostProcessingAgentIds.has(resolvedAgents[index]!.id)) resolvedAgents.splice(index, 1);
          }
          for (let index = pipelineAgents.length - 1; index >= 0; index--) {
            if (inactivePostProcessingAgentIds.has(pipelineAgents[index]!.id)) pipelineAgents.splice(index, 1);
          }
          // Lorebook Keeper runs outside the pipeline, from a reference taken before gating.
          if (lorebookKeeperAgent && inactivePostProcessingAgentIds.has(lorebookKeeperAgent.id)) {
            lorebookKeeperAgent = null;
          }
        }
        const activatedTextRewriteRunAgents = activeTextRewriteRunAgents(
          textRewriteAgents,
          inactivePostProcessingAgentIds,
        );
        await persistChatMacroVariables();

        // Speech uses only the assistant message. Do not hold it behind
        // Illustrator, trackers, summaries, or other non-rewriting agents.
        if (activatedTextRewriteRunAgents.length === 0) {
          await sendAssistantMessageReady(currentIterationSavedMsg);
        }

        // Collect parallel results + Phase 3: Post-processing agents
        // Await parallel agents that were started alongside the generation
        let parallelResults: AgentResult[] = [];
        if (hasParallelAgents && agentContext.sequentialExecution && !generationSignal.aborted) {
          parallelPromise = pipeline.runParallel();
        }
        if (parallelPromise) {
          try {
            const completedParallelResults = await parallelPromise;
            if (!recoveredAlreadyAppliedOwnerTurn) parallelResults = completedParallelResults;
          } catch {
            // Non-critical — parallel agents may fail independently
          }
        }
        deferParallelAgentEvents = false;
        if (recoveredAlreadyAppliedOwnerTurn) {
          deferredParallelAgentEvents.length = 0;
          parallelAgentStartPending = false;
        } else {
          flushDeferredParallelAgentEvents();
        }

        // Persist successful one-shot Narrative Director runs for agent history.
        // Pre-gen runs before the assistant message exists, so anchor the run to
        // the first saved assistant message from this turn.
        const preGenAnchorMessageId =
          (firstSavedMsg as any)?.role === "assistant" ? ((firstSavedMsg as any)?.id ?? "") : "";
        if (
          !recoveredAlreadyAppliedOwnerTurn &&
          preGenAnchorMessageId &&
          !input.regenerateMessageId &&
          !generationSignal.aborted
        ) {
          const preGenSuccessful = pipeline.results.filter((r) => {
            if (!r.success || (builtInAgentTypes.has(r.agentType) && r.agentType !== "director")) return false;
            const cfg = pipelineAgents.find((a) => a.type === r.agentType);
            return cfg?.phase === "pre_generation";
          });
          const directorSecretPlotSuccessful = directorSecretPlotResults.filter(
            (result) => result.success && result.agentType === "director" && result.type === "secret_plot",
          );
          for (const result of [...preGenSuccessful, ...directorSecretPlotSuccessful]) {
            try {
              await agentsStore.saveRun({
                agentConfigId: result.agentId,
                chatId: input.chatId,
                messageId: preGenAnchorMessageId,
                result,
              });
            } catch (err) {
              logger.warn(err, "[agents] Failed to persist pre-generation run");
            }
          }
          if (directorSecretPlotSuccessful.length > 0) {
            try {
              await agentsStore.setMemory(
                directorSecretPlotSuccessful.at(-1)!.agentId,
                input.chatId,
                DIRECTOR_SECRET_PLOT_LAST_MESSAGE_KEY,
                preGenAnchorMessageId,
              );
            } catch (err) {
              logger.warn(err, "[narrative-director] Failed to persist secret plot cadence anchor");
            }
          }
        }

        await finalizeLorebookWrites();
        // The reply is written: what this generation still sends the built-in model ranks below the next reply.
        lowerLocalModelPriorityAfterReply();
        const hasPostProcessingAgents = resolvedAgents.some((a) => a.phase === "post_processing");
        // A continued reply's segment is only the added text, so it reads only the whispers written with it.
        agentContext.mainResponseSegments = shouldPrefixGroupHistorySpeakers
          ? allResponseSegments.map((segment, index) => {
              const id = responseMessageIds.get(index);
              return {
                ...segment,
                content:
                  continuedMessageRewriteSource !== null && id === input.continueMessageId
                    ? roleplayAgentContinuation(
                        segment.content,
                        roleplayTimeline.find((message) => message.id === id),
                        getRoleplayCommandActivity(parseExtra(continueTargetMessage?.extra)).length,
                        agentWhisperNames,
                      )
                    : agentReplyText(segment.content, id),
              };
            })
          : undefined;
        let lorebookKeeperProcessedMessageId = "";
        // Illustration runs asynchronously so it doesn't block other agents.
        // (pendingIllustration is hoisted above the follow-up loop.)
        const hasPostWork =
          !recoveredAlreadyAppliedOwnerTurn &&
          (hasPostProcessingAgents ||
            parallelResults.length > 0 ||
            holdForTextRewrite ||
            roleplayMediaRequests.length > 0);
        const latestAssistantMessageId =
          (lastSavedMsg as any)?.role === "assistant" ? ((lastSavedMsg as any)?.id ?? "") : "";
        let pendingSceneCheck: AdvancedMemorySceneCheck | null = null;

        const runAutomaticRoleplaySummary = async () => {
          if (
            advancedMemoryEnabled ||
            !latestAssistantMessageId ||
            !isRoleplaySummaryMode(chatMode) ||
            !isAutomaticRoleplaySummaryEnabled(chatMeta) ||
            generationSignal.aborted
          ) {
            return;
          }

          const [freshChat, freshMessages] = await Promise.all([
            chats.getById(input.chatId),
            chats.listMessages(input.chatId),
          ]);
          if (freshChat) {
            chatMeta = await withChatSummaryEntries(freshChat.metadata);
          }
          // Counts from the newest summarized message too, so Backfill and manual summaries move the
          // countdown, and covers only what no summary covers yet.
          const automaticPlan = selectAutomaticRoleplaySummary({
            messages: freshMessages,
            summaryEntries: chatMeta.summaryEntries as ChatSummaryEntry[] | undefined,
            lastAutomaticSummaryMessageId:
              typeof chatMeta.lastAutomaticSummaryMessageId === "string"
                ? chatMeta.lastAutomaticSummaryMessageId
                : null,
            interval: clampRoleplaySummaryInterval(chatMeta.summaryRunInterval),
            readBehind: chatMeta.summaryReadBehind,
          });
          if (!automaticPlan.due) return;
          const processedSummaryMessageId = automaticPlan.processedMessageId;
          const selectedMessages = automaticPlan.messages;
          if (selectedMessages.length === 0) {
            await chats.patchMetadata(input.chatId, { lastAutomaticSummaryMessageId: processedSummaryMessageId });
            return;
          }

          const summaryMaxTokens = clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens);

          const resolvedSummaryConnection = await resolveChatSummaryConnection({
            chatConnectionId: chat.connectionId,
            chatMetadata: chatMeta,
            connections,
            resolveBaseUrl,
          });
          if (!resolvedSummaryConnection.ok) {
            logger.warn(
              { chatId: input.chatId, warnings: resolvedSummaryConnection.warnings },
              "[chat-summary] Skipping automatic summary because no summary connection is usable",
            );
            return;
          }
          if (resolvedSummaryConnection.warnings.length > 0) {
            logger.warn(
              {
                chatId: input.chatId,
                connectionId: resolvedSummaryConnection.connectionId,
                source: resolvedSummaryConnection.source,
                warnings: resolvedSummaryConnection.warnings,
              },
              "[chat-summary] Resolved automatic summary connection after fallback",
            );
          }
          const summaryProvider = resolvedSummaryConnection.provider;
          const summaryModel = resolvedSummaryConnection.model;
          const summaryTemperatureOptions = resolveChatSummaryTemperatureOptions(resolvedSummaryConnection);

          const autoEntryMessageIds = selectedMessages.map((message: any) => message.id);
          // The messages as the model reads them, so an edit while it writes shows as changed (#10996).
          const autoSourceFingerprint = fingerprintSummaryMessages(selectedMessages);
          const autoRange = computeSummaryMessageRange(freshMessages, selectedMessages);
          const autoRangeStartIndex = autoRange?.startIndex;
          const autoRangeEndIndex = autoRange?.endIndex;

          const globalSummaryPromptSettings = await appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY);
          const rawSummaryPrompt = resolveChatSummaryPrompt({
            chatMetadata: chatMeta,
            globalSettingsValue: globalSummaryPromptSettings,
          });
          // Off, or the Long-term memory prompt: no instruction, so no earlier notes either.
          const privateNotesOn = privateNotesAsked(
            rawSummaryPrompt,
            resolveEffectiveChatSummaryPrivateNotes(chatMeta, globalSummaryPromptSettings),
          );
          const rawPrivateNotesPrompt = privateNotesOn
            ? resolveChatSummaryPrivateNotesPrompt(globalSummaryPromptSettings)
            : "";
          const summaryContext = await buildRoleplaySummaryPromptContext({
            db,
            chat,
            chatMeta,
            allMessages: freshMessages,
            selectedMessages,
            rangeEndIndex: autoRangeEndIndex,
            // Lorebook macros load only for these texts, so the private-notes prompt is among them when it is sent.
            macroSources: rawPrivateNotesPrompt ? [rawSummaryPrompt, rawPrivateNotesPrompt] : [rawSummaryPrompt],
            model: summaryModel,
            contextSources: resolveEffectiveChatSummaryContextSources(chatMeta, globalSummaryPromptSettings),
          });
          const chatLog = formatRoleplaySummaryChatLog(
            summaryContext.resolveHistoryMessages(selectedMessages),
            chatMode,
            summaryContext.chatLogOptions,
          );
          const characterNames = summaryContext.chatLogOptions.characterNames ?? new Map<string, string>();
          const summaryPrompt = withPrivateNotesInstruction(
            resolveSummaryPromptWithMacros(rawSummaryPrompt, summaryContext.macroContext),
            rawSummaryPrompt,
            privateNotesOn,
            resolveSummaryPromptWithMacros(rawPrivateNotesPrompt, summaryContext.macroContext),
          );
          const existingEntries = normalizeChatSummaryEntries(chatMeta.summaryEntries, {
            legacySummary: typeof chatMeta.summary === "string" ? chatMeta.summary : null,
          });
          const previousSummaryCount = resolveEffectiveChatSummaryPreviousCount(chatMeta, globalSummaryPromptSettings);
          // Earlier notes go to the summary model only with the setting on, next to the instruction keeping them apart;
          // with it off, entries of notes alone are left out before the count picks the latest.
          const previousEntries = selectPreviousSummaryEntries({
            entries: existingEntries.filter((entry) => privateNotesOn || entry.content.trim()),
            count: previousSummaryCount,
            targetRangeStartIndex: autoRangeStartIndex,
            messageOrder: summaryContext.messageNumbers,
          });
          const previousSummaryText = previousEntries
            .map((entry) =>
              formatSummaryEntryForPrompt(
                entry,
                summaryContext.messageNumbers,
                privateNotesOn ? characterNames : undefined,
              ),
            )
            .join("\n\n");
          const summaryMessages: Array<{ role: "system" | "user"; content: string }> = [
            { role: "system", content: summaryPrompt },
            {
              role: "user",
              content: formatRoleplaySummaryRequestContent({
                contextBlock: summaryContext.contextBlock,
                previousSummaryText,
                previousSummaryCount: previousEntries.length,
                chatLog,
              }),
            },
          ];
          const summaryDebugMode = requestDebug || isDebugAgentsEnabled();
          logDebugOverride(
            summaryDebugMode,
            "[debug/chat-summary/auto] Final prompt messages:\n%s",
            debugJson(summaryMessages),
          );
          const result = await summaryProvider.chatComplete(summaryMessages, {
            model: summaryModel,
            ...summaryTemperatureOptions,
            maxTokens: summaryMaxTokens,
            debugMode: summaryDebugMode,
            signal: generationSignal,
          });
          if (generationSignal.aborted) return;
          const parsedSummary = result.content
            ? parseChatSummaryResult(result.content)
            : { summary: "", title: "", timeframe: "", privateNotes: [] };
          const newText = parsedSummary.summary;
          const autoPrivateNotes = privateNotesOn
            ? mapPrivateNotesToCharacters(parsedSummary.privateNotes, characterNames)
            : [];
          // ponytail: a proposal needs shared text to approve, so with approval on a run that wrote private notes
          // alone saves nothing, like an empty one. Upgrade path: show notes in the proposal.
          const hasSummaryOutput = !!newText || (autoPrivateNotes.length > 0 && !requireAgentWriteApproval);

          let createdEntry: ChatSummaryEntry | null = null;
          let summaryEntries: ChatSummaryEntry[] = [];
          const shouldReviewSummary = requireAgentWriteApproval && !!newText;
          let hiddenMessageIds: string[] = [];
          let turnedOffDuringRun = false;
          const updatedChat = await withChatMetadataPatchQueue(input.chatId, async () => {
            const [latestChatBeforeSummaryHide, latestMessagesBeforeSummaryHide] = await Promise.all([
              chats.getById(input.chatId),
              chats.listMessages(input.chatId),
            ]);
            if (!latestChatBeforeSummaryHide) return null;
            // Summary entries live beside the metadata (#10629); the catch-up hiding needs them.
            const latestMetaBeforeSummaryHide = await withChatSummaryEntries(latestChatBeforeSummaryHide.metadata);
            // Turned off while the model was answering: the user's newer choice wins, so nothing is saved or hidden
            // and the setting is not switched back on.
            if (!isAutomaticRoleplaySummaryEnabled(latestMetaBeforeSummaryHide)) {
              turnedOffDuringRun = true;
              return null;
            }
            const existingEntriesBeforeSummaryHide = normalizeChatSummaryEntries(
              latestMetaBeforeSummaryHide.summaryEntries,
              {
                legacySummary:
                  typeof latestMetaBeforeSummaryHide.summary === "string" ? latestMetaBeforeSummaryHide.summary : null,
              },
            );
            const autoHidePlan =
              hasSummaryOutput && !shouldReviewSummary && latestMetaBeforeSummaryHide.hideSummarisedMessages === true
                ? planSummaryEntryHiding({
                    messages: latestMessagesBeforeSummaryHide,
                    entries: existingEntriesBeforeSummaryHide,
                    entryMessageIds: autoEntryMessageIds,
                    tail: resolveRoleplaySummaryTail(latestMetaBeforeSummaryHide.summaryTailMessages),
                    historyDropStep: chatHistoryDropStep(latestMetaBeforeSummaryHide),
                  })
                : null;
            if (autoHidePlan && autoHidePlan.allIds.length > 0) {
              try {
                hiddenMessageIds = await chats.bulkSetHiddenFromAI(
                  input.chatId,
                  autoHidePlan.allIds,
                  true,
                  {},
                  {
                    respectManualIds: new Set(autoHidePlan.reclaimByEntry.flat()),
                  },
                );
              } catch (err) {
                logger.error(err, "[chat-summary] Failed to auto-hide summarized roleplay messages");
              }
            }
            const hiddenMessageIdSet = new Set(hiddenMessageIds);
            const entryHiddenMessageIds = (autoHidePlan?.entryHideIds ?? []).filter((id) => hiddenMessageIdSet.has(id));

            try {
              const updated = await chats.patchMetadata(
                input.chatId,
                (currentMeta) => {
                  const activeAgentIds = withoutRetiredChatSummaryAgentIds(currentMeta);
                  const basePatch: Record<string, unknown> = {
                    automaticSummaryEnabled: true,
                    lastAutomaticSummaryMessageId: processedSummaryMessageId,
                    ...(activeAgentIds ? { activeAgentIds } : {}),
                  };
                  if (!hasSummaryOutput || shouldReviewSummary) return basePatch;

                  const now = new Date().toISOString();
                  // Older entries take the messages hidden for them before the append prunes old automated
                  // entries, so an entry that now owns a hidden message is kept.
                  const claimedMeta = autoHidePlan
                    ? {
                        ...currentMeta,
                        summaryEntries: claimReclaimedSummaryHiding(
                          normalizeChatSummaryEntries(currentMeta.summaryEntries, {
                            legacySummary: typeof currentMeta.summary === "string" ? currentMeta.summary : null,
                          }),
                          existingEntriesBeforeSummaryHide,
                          autoHidePlan,
                          hiddenMessageIds,
                          now,
                        ),
                      }
                    : currentMeta;
                  const appended = appendChatSummaryEntryToMetadata(
                    claimedMeta,
                    {
                      kind: "rolling",
                      origin: "automated",
                      sourceMode: "agent",
                      ...(parsedSummary.title ? { title: parsedSummary.title } : {}),
                      ...(parsedSummary.timeframe ? { timeframe: parsedSummary.timeframe } : {}),
                      content: newText,
                      ...(autoPrivateNotes.length > 0 ? { privateNotes: autoPrivateNotes } : {}),
                      enabled: true,
                      messageCount: selectedMessages.length,
                      rangeStartIndex: autoRangeStartIndex,
                      rangeEndIndex: autoRangeEndIndex,
                      messageIds: autoEntryMessageIds,
                      sourceFingerprint: autoSourceFingerprint,
                      ...(entryHiddenMessageIds.length > 0 ? { hiddenMessageIds: entryHiddenMessageIds } : {}),
                      promptTemplateId:
                        typeof chatMeta.activeSummaryPromptTemplateId === "string"
                          ? chatMeta.activeSummaryPromptTemplateId
                          : null,
                      createdAt: now,
                      updatedAt: now,
                    },
                    { createId: newId, now },
                  );
                  createdEntry = appended.entry;
                  summaryEntries = appended.entries;
                  return {
                    ...basePatch,
                    summary: appended.summary,
                    summaryEntries,
                  };
                },
                { touchUpdatedAt: false, metadataQueueHeld: true, withSummaryEntries: true },
              );
              if (!updated && hiddenMessageIds.length > 0) {
                await chats.bulkSetHiddenFromAI(input.chatId, hiddenMessageIds, false);
              }
              return updated;
            } catch (err) {
              if (hiddenMessageIds.length > 0) {
                await chats.bulkSetHiddenFromAI(input.chatId, hiddenMessageIds, false);
              }
              throw err;
            }
          });

          if (turnedOffDuringRun) return;
          if (updatedChat) {
            chatMeta = await withChatSummaryEntries(updatedChat.metadata);
          }
          if (hasSummaryOutput) {
            if (shouldReviewSummary) {
              sendSseEvent(reply, {
                type: "agent_write_proposal",
                data: buildSummaryWriteApprovalProposal({
                  chatId: input.chatId,
                  agentType: null,
                  agentName: "Automatic summary",
                  text: newText,
                  payload: {
                    messageIds: selectedMessages.map((message: any) => message.id),
                    messageCount: selectedMessages.length,
                    sourceFingerprint: autoSourceFingerprint,
                    // Accept compares the text it gets with this, so a proposal edited before Accept counts as a hand edit.
                    proposedText: newText,
                    summaryTitle: parsedSummary.title,
                    summaryTimeframe: parsedSummary.timeframe,
                    ...(autoPrivateNotes.length > 0 ? { privateNotes: autoPrivateNotes } : {}),
                    rangeStartIndex: autoRangeStartIndex,
                    rangeEndIndex: autoRangeEndIndex,
                    promptTemplateId:
                      typeof chatMeta.activeSummaryPromptTemplateId === "string"
                        ? chatMeta.activeSummaryPromptTemplateId
                        : null,
                  },
                }),
              });
            } else {
              const combined = typeof chatMeta.summary === "string" ? chatMeta.summary : newText;
              sendSseEvent(reply, {
                type: "chat_summary",
                data: { summary: combined, entry: createdEntry, entries: summaryEntries, hiddenMessageIds },
              });
              // "Combine older summaries automatically": right after a new entry is saved, the moment Past
              // Events changes anyway, so folding the older entries together costs no extra cache write.
              const combineIds = selectEntriesToAutoCombine(
                summaryEntries,
                normalizeSummaryAutoCombineAbove(chatMeta.summaryAutoCombineAbove),
              );
              if (combineIds.length >= 2 && !generationSignal.aborted) {
                try {
                  const folded = await combineSummaryEntries({
                    chatId: input.chatId,
                    chatMeta,
                    db: db,
                    chat,
                    allMessages: freshMessages,
                    entryIds: combineIds,
                    provider: summaryProvider,
                    model: summaryModel,
                    temperatureOptions: summaryTemperatureOptions,
                    summaryMaxTokens,
                    promptTemplateId:
                      typeof chatMeta.activeSummaryPromptTemplateId === "string"
                        ? chatMeta.activeSummaryPromptTemplateId
                        : null,
                    globalSummaryPromptSettings,
                    storage: chats,
                    signal: generationSignal,
                    chapter: true,
                  });
                  if (folded.ok) {
                    chatMeta = { ...chatMeta, summary: folded.summary, summaryEntries: folded.entries };
                    sendSseEvent(reply, {
                      type: "chat_summary",
                      data: {
                        summary: folded.summary,
                        entry: folded.entry,
                        entries: folded.entries,
                        hiddenMessageIds: [],
                      },
                    });
                  } else {
                    logger.warn(
                      { chatId: input.chatId, error: folded.error },
                      "[chat-summary] Automatic combine skipped",
                    );
                  }
                } catch (err) {
                  logger.warn(err, "[chat-summary] Automatic combine failed; the entries stay as they are");
                }
              }
            }
          }
        };

        // Agents also process a reply that is only a whisper (#7430).
        if (hasPostWork && (agentCompletedResponse || roleplayMediaRequests.length > 0) && !generationSignal.aborted) {
          // A tracker the user gave its own request does not take on the scene check (#6977);
          // Advanced Memory then checks the scene in a request of its own.
          const sceneCheckTrackers = pipelineAgents.filter(
            (agent) =>
              agent.phase === "post_processing" &&
              agent.settings.batchWithOtherAgents !== false &&
              (trackerAgentTypes.has(agent.type) || resolveAgentResultType(agent) === "custom_tracker_update"),
          );
          if (
            advancedMemoryEnabled &&
            !advancedMemorySettings.decisionEnabled &&
            latestAssistantMessageId &&
            !input.impersonate &&
            !input.regenerateMessageId &&
            sceneCheckTrackers.length
          ) {
            try {
              const request = await advancedMemory.getSceneCheck(input.chatId, {
                asOfMessageId: latestAssistantMessageId,
              });
              const allowedIds = new Set([
                ...(advancedAgentSourceIds ?? chatMessages.map((message) => message.id)),
                latestAssistantMessageId,
              ]);
              // A tracker must not gain source history outside its audience's live view.
              if (request && request.messages.every((message) => allowedIds.has(message.messageId))) {
                pendingSceneCheck = request;
                agentContext.sceneCheck = {
                  trackerAgentIds: sceneCheckTrackers.map((agent) => agent.id),
                  // The previous message joins only when this tracker could already see it.
                  prompt: `${request.prompt}\nTranscript:\n${sceneCheckTranscript(request, !!request.previous && allowedIds.has(request.previous.messageId))}`,
                  claimed: false,
                };
              }
            } catch (error) {
              logger.warn(error, "[advanced-memory] Could not attach scene check to post-processing trackers");
            }
          }
          if (agentsWithLorebookTriggers.some((agent) => agent.phase === "post_processing")) {
            agentContext.triggeredLorebookEntriesByAgentId = await resolveTriggeredLorebookEntriesByAgentId([
              ...recentMsgs,
              {
                id: latestAssistantMessageId || undefined,
                role: "assistant",
                content: agentCompletedResponse,
              },
            ]);
          }
          // The persona needs an expression on the turn the player wrote, including its swipes and
          // continuations. Later replies leave it to the Expression Engine, so a persona who has left the scene
          // is not shown again by "Only show active sprites" while an older message of theirs is in context.
          const replyIndex = allChatMessages.findIndex(
            (message) => message.id === (input.regenerateMessageId ?? input.continueMessageId),
          );
          if (
            userIdentityId &&
            (currentTurnUserMessageId ||
              playerTurnAwaitsExpression(allChatMessages, replyIndex >= 0 ? replyIndex : allChatMessages.length)) &&
            getLatestUserExpressionSource() &&
            Array.isArray(agentContext.memory._availableSprites)
          ) {
            generatedExpressionTargetIds.add(userIdentityId);
          }
          if (generatedExpressionTargetIds.size > 0 && Array.isArray(agentContext.memory._availableSprites)) {
            // Merged narration can evaluate the whole active cast without requiring every sprite to be present.
            const mergedRoleplayResponse =
              chatMode === "roleplay" &&
              isGroupChat &&
              groupChatMode === "merged" &&
              lastSavedMsg?.role === "assistant";
            if (!mergedRoleplayResponse) {
              agentContext.memory._availableSprites = (
                agentContext.memory._availableSprites as Array<{ characterId: string }>
              ).filter((sprite) => generatedExpressionTargetIds.has(sprite.characterId));
            }
            agentContext.memory._expressionTargetIds = [...generatedExpressionTargetIds];
          }
          if (hasPostProcessingAgents || roleplayMediaRequests.some(({ command }) => command.type === "html")) {
            sendSseEvent(reply, { type: "agent_start", data: { phase: "post_generation" } });
          }

          // LOG_LEVEL=debug: log post-processing agents
          if (isDebug) {
            const postAgents = pipelineAgents.filter((a) => a.phase === "post_processing");
            logger.debug(
              "[debug] Post-generation agents (%d): %s",
              postAgents.length,
              postAgents.map((a) => `${a.name} (${a.model})`).join(", "),
            );
          }

          // Agents that run after the reply read it as the latest message, so their
          // decision statements are asked with it included, not with the answers taken
          // before it existed (#6569). That is the post-processing pipeline, plus the
          // text-rewrite agents and the Lorebook Keeper, which run outside it.
          const postAgentDecisionTexts = collectDecisionTexts(
            [
              ...pipelineAgents.filter((agent) => agent.phase === "post_processing"),
              ...activatedTextRewriteRunAgents,
              ...(lorebookKeeperAgent ? [lorebookKeeperAgent] : []),
            ].map((agent) => [
              effectiveAgentPromptTemplate(agent),
              agent.settings,
              agentTrackingNotes(agent.type, agentContext),
            ]),
          );

          const postAgentDecisions =
            postAgentDecisionTexts.length > 0
              ? await answerDecisionPlan(
                  planPromptDecisions(
                    [agentDecisionGroup(postAgentDecisionTexts, chatMacroVariables)],
                    promptDecisionLimit,
                    { held: heldDecisions },
                  ),
                  [
                    ...decisionMessages(),
                    {
                      role: "assistant",
                      name: charInfo.length === 1 ? charInfo[0]!.name : "Narrator",
                      content: completedResponse,
                    },
                  ],
                  replyDecisionTurnId(latestAssistantMessageId, completedResponse),
                  true,
                )
              : undefined;
          const postReplyDecisionContext = postAgentDecisionTexts.length > 0 ? { decisions: postAgentDecisions } : {};
          // The reply may have moved the party on the map; it is committed before post-reply
          // agents run, so they see where the story is now, not where the turn started (#8251).
          const postReplySpatialProjection = hierarchicalMapsEnabledForChat
            ? await resolveOwnerSpatialProjection(input.chatId, {}, chatMeta)
            : ownerSpatialProjection;
          const postAgentContext: AgentContext = {
            ...agentContext,
            ...postReplyDecisionContext,
            currentLocation: agentCurrentLocationFromProjection(postReplySpatialProjection),
            mainResponse: agentCompletedResponse,
            preGenInjections: contextInjections,
            parallelResults,
          };

          const finalizeExpressionAgentResult = (result: AgentResult): AgentResult => {
            if (!result.success || result.type !== "sprite_change" || !result.data || typeof result.data !== "object") {
              return result;
            }

            const spriteData = { ...(result.data as Record<string, unknown>) } as {
              expressions?: Array<{
                characterId?: string;
                characterName?: string;
                expression?: string;
                transition?: string;
              }>;
            };
            const availableSprites = agentContext.memory._availableSprites as
              Array<{ characterId: string; characterName: string; expressions: string[] }> | undefined;
            const rawExpressions = Array.isArray(spriteData.expressions) ? spriteData.expressions : [];
            const validation = validateSpriteExpressionEntries(rawExpressions, availableSprites);
            let validatedExpressions = validation.expressions as typeof spriteData.expressions;
            if (!Array.isArray(spriteData.expressions) && rawExpressions.length === 0) {
              logger.warn("[generate] Expression agent returned no expression entries — filling required targets");
            }
            for (const warning of validation.warnings) {
              logger.warn("[generate] %s", warning.message);
            }
            const requiredExpressionTargetIds = normalizeRequiredSpriteExpressionIds(
              agentContext.memory._expressionTargetIds,
            );
            if (requiredExpressionTargetIds.length > 0) {
              const latestUserExpressionSource = getLatestUserExpressionSource();
              const sourceTextByCharacterId = new Map<string, string>();
              if (userIdentityId && latestUserExpressionSource) {
                sourceTextByCharacterId.set(userIdentityId, latestUserExpressionSource);
              }
              const completion = completeRequiredSpriteExpressionEntries(
                validatedExpressions ?? [],
                availableSprites,
                requiredExpressionTargetIds,
                {
                  defaultSourceText: completedResponse,
                  sourceTextByCharacterId,
                },
              );
              validatedExpressions = completion.expressions as typeof spriteData.expressions;
              for (const warning of completion.warnings) {
                logger.warn("[generate] %s", warning.message);
              }
            }
            spriteData.expressions = validatedExpressions;

            return { ...result, data: spriteData };
          };

          let postResults = hasPostProcessingAgents
            ? [
                ...(await pipeline.postGenerate(agentCompletedResponse, {
                  preGenInjections: contextInjections,
                  parallelResults,
                  currentLocation: postAgentContext.currentLocation,
                  ...postReplyDecisionContext,
                })),
                ...parallelResults,
              ]
            : [...parallelResults];

          if (lorebookKeeperAgent) {
            const historicalLorebookTarget = getLorebookKeeperAutomaticTarget(
              lorebookKeeperMessages,
              lorebookKeeperSettings.readBehindMessages,
            );
            const lorebookKeeperContext = historicalLorebookTarget
              ? buildHistoricalLorebookKeeperContext(agentContext, lorebookKeeperMessages, historicalLorebookTarget.id)
              : { ...agentContext, ...postReplyDecisionContext, mainResponse: agentCompletedResponse };
            const processedMessageId = historicalLorebookTarget?.id ?? (lastSavedMsg as any)?.id ?? "";

            if (lorebookKeeperContext && processedMessageId) {
              lorebookKeeperProcessedMessageId = processedMessageId;
              lorebookKeeperProcessedMessageRef = {
                id: processedMessageId,
                swipeIndex: historicalLorebookTarget?.activeSwipeIndex ?? lastSavedSwipeIndex ?? 0,
              };
              const lorebookKeeperResult = await executeAgent(
                lorebookKeeperAgent,
                lorebookKeeperContext,
                lorebookKeeperAgent.provider,
                lorebookKeeperAgent.model,
              );
              const finalizedLorebookKeeperResult = markLorebookResultForApproval(lorebookKeeperResult);
              sendAgentEvent(finalizedLorebookKeeperResult);
              postResults.push(finalizedLorebookKeeperResult);
            }
          }

          const spotifyFallbackInputResults = postResults;
          postResults = await applySpotifyAgentPlaybackFallbacks(postResults, resolvedAgents, postAgentContext);
          postResults = postResults.map(markLorebookResultForApproval);
          for (let i = 0; i < postResults.length; i++) {
            const result = postResults[i];
            if (!result) continue;
            if (
              result.agentType === "spotify" ||
              (result.type !== "lorebook_update" && result !== spotifyFallbackInputResults[i])
            ) {
              sendAgentEvent(result, { finalized: result.agentType === "spotify" });
            }
          }

          // Auto-retry failed agents once
          const failedResults = postResults.filter((r) => !r.success);
          if (failedResults.length > 0 && !generationSignal.aborted) {
            const retryableFailures = failedResults.filter(shouldAutomaticallyRetryAgentResult);
            const timedOutFailures = failedResults.filter((result) => !shouldAutomaticallyRetryAgentResult(result));
            if (timedOutFailures.length > 0) {
              logger.warn(
                "[agents] Skipping automatic retry after timeout for: %s",
                timedOutFailures.map((result) => result.agentType).join(", "),
              );
            }
            const retryResults: AgentResult[] = [];
            for (const failed of retryableFailures) {
              const agentCfg = resolvedAgents.find((a) => a.type === failed.agentType);
              if (!agentCfg) continue;
              try {
                const historicalLorebookTarget =
                  failed.agentType === "lorebook-keeper"
                    ? getLorebookKeeperAutomaticTarget(
                        lorebookKeeperMessages,
                        lorebookKeeperSettings.readBehindMessages,
                      )
                    : null;
                const phaseRetryContext: AgentContext =
                  agentCfg.phase === "post_processing"
                    ? {
                        ...(preparedCapabilityPostContext ?? postAgentContext),
                        mainResponse: agentCompletedResponse,
                      }
                    : agentContext;
                const retryCtx: AgentContext = historicalLorebookTarget
                  ? (buildHistoricalLorebookKeeperContext(
                      agentContext,
                      lorebookKeeperMessages,
                      historicalLorebookTarget.id,
                    ) ?? phaseRetryContext)
                  : phaseRetryContext;
                const resolvedRetryContext = await resolveAgentContext(agentCfg, retryCtx);
                const retried = await executeAgent(
                  agentCfg,
                  resolvedRetryContext,
                  agentCfg.provider,
                  agentCfg.model,
                  agentCfg.type === "spotify" ? undefined : agentCfg.toolContext,
                );
                const finalizedRetryResults = await applySpotifyAgentPlaybackFallbacks(
                  [retried],
                  resolvedAgents,
                  retryCtx,
                );
                const finalizedRetry = finalizedRetryResults[0] ?? retried;
                sendAgentEventAfterMainStream(finalizedRetry, {
                  finalized: finalizedRetry.agentType === "spotify",
                });
                retryResults.push(finalizedRetry);
              } catch {
                retryResults.push(failed);
              }
            }
            postResults = postResults.map((r) => {
              if (r.success) return r;
              const retried = retryResults.find((rr) => rr.agentType === r.agentType);
              return retried ?? r;
            });

            // Notify client about agents that still failed after retry
            // Use postResults (not retryResults) so agents skipped during retry (e.g. agentCfg not found) are included
            const stillFailed = postResults.filter((r) => !r.success);
            if (stillFailed.length > 0) {
              sendSseEvent(reply, {
                type: "agents_retry_failed",
                data: stillFailed.map((r) => ({
                  agentType: r.agentType,
                  agentName: resolvedAgents.find((agent) => agent.type === r.agentType)?.name ?? r.agentType,
                  error: r.error,
                })),
              });
            }
          }

          postResults = postResults.map(markLorebookResultForApproval);

          postResults = await finalizeCapabilityAgentResults(
            postResults,
            resolvedAgents,
            preparedCapabilityPostContext ?? postAgentContext,
          );
          for (const result of postResults) {
            if (shouldDeferCapabilityAgentResult(result.agentType)) {
              sendAgentEvent(result, { finalized: true });
            }
          }

          // Finalize expression results before streaming/persisting them so
          // required persona/character entries are visible immediately.
          postResults = postResults.map(finalizeExpressionAgentResult);
          for (const result of postResults) {
            if (shouldDeferExpressionAgentEvent(result)) {
              sendAgentResultEvent(result);
            }
          }

          // LOG_LEVEL=debug: log post-generation agent results
          if (isDebug) {
            for (const r of postResults) {
              logger.debug(
                "[debug] Agent result: %s — %s (%dms, %d tokens)%s",
                r.agentType,
                r.success ? "OK" : "FAILED",
                r.durationMs,
                r.tokensUsed,
                r.error ? ` — ${r.error}` : "",
              );
            }
          }

          // Persist agent runs to DB + handle game state updates
          const roleplayMediaTargets = new Map<AgentResult, (typeof roleplayMediaRequests)[number]>();
          let combatRequested = chatMeta.encounterActive === true;
          // Each artifact needs no other's result, so they share the connection's Max Parallel Agent Jobs, which is 1
          // on a local model that serves one request at a time.
          let limitHtmlArtifact: ReturnType<typeof createAgentConcurrencyLimiter> | undefined;
          for (const request of roleplayMediaRequests) {
            if (agentSignal.aborted) break;
            const { command } = request;
            if (command.type === "html") {
              const { activityIndex } = request;
              if (activityIndex === undefined) continue;
              limitHtmlArtifact ??= createAgentConcurrencyLimiter(
                await resolveHtmlArtifactMaxParallelJobs(db, conn.id),
              );
              const artifactRun = limitHtmlArtifact(async () => {
                const error = await runHtmlArtifactCommand({
                  db,
                  messageId: request.messageId,
                  swipeIndex: request.swipeIndex,
                  activityIndex,
                  request: command.prompt,
                  chatConnectionId: conn.id,
                  referenceContext: buildAgentReferenceContextBlock(postAgentContext),
                  debugLog,
                  signal: agentSignal,
                });
                sendSseEvent(reply, { type: "roleplay_artifact", data: { messageId: request.messageId } });
                if (error && !agentSignal.aborted)
                  sendSseEvent(reply, { type: "roleplay_command_error", data: { error } });
              });
              pendingRoleplayMedia.push(artifactRun);
              continue;
            }
            if (command.type === "sound") {
              pendingRoleplayMedia.push(
                (async () => {
                  try {
                    const { resolveRoleplaySoundCue } = await import("../audio/roleplay-sound-cue.js");
                    const audio = await resolveRoleplaySoundCue(db, command.description, {
                      source: getRoleplaySoundSource(chatMeta),
                      connectionId:
                        typeof chatMeta.roleplaySoundConnectionId === "string"
                          ? chatMeta.roleplaySoundConnectionId
                          : null,
                      debugMode: requestDebug || isDebugAgentsEnabled(),
                      signal: agentSignal,
                    });
                    if (!audio) {
                      logger.info(
                        "[roleplay/commands] No Game Assets sound effect fits a sound cue; generation is off",
                      );
                      return;
                    }
                    const attachment = {
                      type: AUDIO_MIME_MAP[extname(audio.path).toLowerCase()] ?? "audio/mpeg",
                      roleplaySound: true,
                      name: command.description,
                      url: `/api/game-assets/file/${audio.path.split("/").map(encodeURIComponent).join("/")}`,
                    };
                    await chats.appendSwipeAttachment(request.messageId, request.swipeIndex, attachment);
                    const message = await chats.appendMessageAttachmentForActiveSwipe(
                      request.messageId,
                      request.swipeIndex,
                      attachment,
                    );
                    if (message) {
                      sendSseEvent(reply, {
                        type: "roleplay_sound",
                        data: { messageId: request.messageId, ...attachment },
                      });
                    }
                  } catch (error) {
                    if (agentSignal.aborted) return;
                    logger.error(error, "[roleplay/commands] Sound cue failed");
                    // The message and name let a reading waiting for this sound go on without it (#10011).
                    sendSseEvent(reply, {
                      type: "roleplay_command_error",
                      data: {
                        error: error instanceof Error ? error.message : "Sound generation failed",
                        messageId: request.messageId,
                        name: command.description,
                      },
                    });
                  }
                })(),
              );
              continue;
            }
            if (
              command.type !== "illustrate" &&
              command.type !== "video" &&
              command.type !== "music" &&
              command.type !== "combat"
            )
              continue;
            if (command.type === "combat" && combatRequested) continue;
            const pictureCommand = command.type === "illustrate" || command.type === "video";
            const agent = resolvedAgents.find(
              (candidate) =>
                candidate.type === (pictureCommand ? "illustrator" : command.type === "combat" ? "combat" : "spotify"),
            );
            if (!agent) {
              sendSseEvent(reply, {
                type: "roleplay_command_error",
                data: { error: "The requested media agent is unavailable." },
              });
              continue;
            }
            // A [video] whose First frame is the avatar or no picture skips Illustrator's picture.
            if (command.type === "video") {
              const imageConnectionId = resolveIllustratorImageConnectionId(
                chatMode,
                chatMeta,
                agent.settings.imageConnectionId,
              );
              const firstFrame = roleplayVideoFirstFrame(
                chatMeta,
                Boolean(imageConnectionId || (await connections.getDefaultForImageGeneration())),
              );
              if (firstFrame !== "picture") {
                pendingRoleplayMedia.push(
                  (async () => {
                    let videoRun: AutomaticVideoRunClaim | null = null;
                    try {
                      // Re-checked here, as the clip starts: another clip may have started since [video] was offered,
                      // or the reply may already have its Videos per reply clips.
                      videoRun = await claimRoleplayClip(request.messageId);
                      if (!videoRun) {
                        logger.info(
                          "[roleplay/commands] Skipped a [video]: the Video Run Interval has not passed or the reply has its clips",
                        );
                        return;
                      }
                      // The stream now waits on a clip, not text, so the client can let the next message start.
                      sendSseEvent(reply, { type: "video_started", data: { messageId: request.messageId } });
                      // The storyteller's subject and motion are the request; the Clip Director writes the clip to
                      // the video connection's instructions.
                      const prompt = await writeClipPrompt({
                        messageId: request.messageId,
                        request: [command.subject, command.motion].filter(Boolean).join("\n"),
                        withoutPicture: true,
                      });
                      const cast = await resolveClipCast(
                        command.characters ?? [],
                        [command.subject, prompt].filter(Boolean).join("\n"),
                        firstFrame !== "none",
                      );
                      const video = await generateRoleplayClip(db, {
                        chatId: input.chatId,
                        chatMeta,
                        prompt,
                        firstFrame,
                        avatar: cast.avatar,
                        characterIds: cast.characterIds,
                        appearanceBlock:
                          chatMeta.illustratorVideoIncludeCharacterAppearance === true ? cast.appearanceBlock : null,
                        queue: true,
                        signal: agentSignal,
                        debugMode: input.debugMode,
                      });
                      // The clip is saved by now, so it counts as made: failing to add it to the reply only logs,
                      // and the Video run interval counts from this reply either way.
                      await videoRun.settle(true);
                      let attachedTo: string | null = null;
                      try {
                        const attached = await attachVideoToMessage(
                          chats,
                          { messageId: request.messageId, swipeIndex: request.swipeIndex },
                          buildChatVideoAttachment(video),
                        );
                        // Reported on the reply only when the clip landed (the reply may have been deleted meanwhile).
                        if (attached) attachedTo = request.messageId;
                      } catch (attachErr) {
                        logger.warn(attachErr, "[roleplay/commands] Saved clip %s but could not attach it", video.id);
                      }
                      sendSseEvent(reply, {
                        type: "video",
                        data: {
                          messageId: attachedTo,
                          videoUrl: video.url,
                          videoId: video.id,
                          characterName: cast.avatar?.name || agent.name,
                        },
                      });
                    } catch (error) {
                      await videoRun?.settle(false);
                      if (agentSignal.aborted) return;
                      logger.warn(error, "[roleplay/commands] Video request failed");
                      sendSseEvent(reply, {
                        type: "video_error",
                        data: { error: error instanceof Error ? error.message : "Video generation failed" },
                      });
                    }
                  })(),
                );
                continue;
              }
            }
            // The swipe that issued the command, not whichever swipe is active by now.
            const sourceRow = await chats.getMessage(request.messageId);
            const sourceSwipe = sourceRow
              ? (await chats.getSwipes(request.messageId)).find((swipe) => swipe.index === request.swipeIndex)
              : undefined;
            const sourceMessage =
              sourceRow && sourceSwipe
                ? { ...sourceRow, content: sourceSwipe.content, extra: sourceSwipe.extra }
                : sourceRow;
            const sourceNarrated = !!sourceMessage && isNarratorMessage(sourceMessage);
            const sourceSpeakerId = sourceMessage ? messageSpeakerId(sourceMessage) : null;
            const sourceName = sourceNarrated
              ? NARRATOR_SPEAKER_NAME
              : sourceSpeakerId
                ? (await getGroupHistoryCharacterNamesById()).get(sourceSpeakerId)
                : undefined;
            const sourceText = sourceMessage
              ? roleplayAgentText(sourceMessage.content, sourceMessage, agentWhisperNames)
              : agentCompletedResponse;
            const sourceSpeaker = agentHistoryCharacterNamesById ? sourceName : undefined;
            const commandContext = pictureCommand
              ? // The writer sees the reply the command was written in, as the newest history message.
                withCommandSourceReply(postAgentContext, {
                  id: request.messageId,
                  role: "assistant",
                  content: sourceText,
                  ...(sourceNarrated ? { characterId: null } : sourceSpeakerId ? { characterId: sourceSpeakerId } : {}),
                  ...(sourceSpeaker ? { speakerName: sourceSpeaker } : {}),
                })
              : postAgentContext;
            const context = await resolveAgentContext(agent, {
              ...commandContext,
              // [illustrate: characters="…"]: the writer gets exactly these cards' reference pictures.
              memory: pictureCommand
                ? { ...postAgentContext.memory, [WRITER_REFERENCE_NAMES_MEMORY_KEY]: command.characters ?? [] }
                : postAgentContext.memory,
              mainResponse: `${sourceName ? `${sourceName}: ` : ""}${sourceText}\n\nExplicit scene request: ${pictureCommand ? `${command.subject}${command.characters?.length ? `\nInvolved characters: ${command.characters.join(", ")}. Depict only these participants.` : ""}` : command.type === "combat" ? "Combat starts now. Establish and track the encounter from the current scene." : command.mood}`,
            });
            try {
              let result: AgentResult;
              if (pictureCommand) {
                // Generated videos offered this turn: Illustrator may turn a requested picture into a clip.
                const offeredVideo = context.memory._generatedVideos as
                  { instructions?: unknown; clipsOnly?: unknown } | undefined;
                result = await runManualIllustratorRequest({
                  illustratorAgent: agent,
                  context,
                  videoOffer:
                    command.type === "illustrate" && offeredVideo && offeredVideo.clipsOnly !== true
                      ? offeredVideo
                      : null,
                  request: `${command.subject}${command.characters?.length ? `\nInvolved characters: ${command.characters.join(", ")}. Depict only these participants.` : ""}`,
                  imagePromptInstructions:
                    typeof context.memory._imagePromptInstructions === "string"
                      ? context.memory._imagePromptInstructions
                      : undefined,
                  signal: agentSignal,
                  debugLog,
                  styleInstruction:
                    typeof agentContext.memory._illustratorImageStyleInstruction === "string"
                      ? agentContext.memory._illustratorImageStyleInstruction
                      : undefined,
                  // The command's cast is the picture's cast.
                  data: {
                    ...(command.characters?.length ? { characters: command.characters } : {}),
                    generateBackground: false,
                    // [video]: the picture is the clip's first frame, animated with the storyteller's motion.
                    ...(command.type === "video"
                      ? { generateVideo: true, videoRequested: true, videoPrompt: command.motion || command.subject }
                      : {}),
                  },
                });
              } else {
                const selected = await executeAgent(agent, context, agent.provider, agent.model, agent.toolContext);
                [result] = (
                  command.type === "music"
                    ? await applySpotifyAgentPlaybackFallbacks([selected], resolvedAgents, context)
                    : [selected]
                ) as [AgentResult];
                if (command.type === "combat" && result.success) combatRequested = true;
              }
              roleplayMediaTargets.set(result, request);
              sendAgentEvent(result, { finalized: result.agentType === "spotify" });
              postResults.push(result);
            } catch (error) {
              if (agentSignal.aborted) break;
              logger.error(error, "[roleplay/commands] Media request failed");
              sendSseEvent(reply, {
                type: "roleplay_command_error",
                data: { error: error instanceof Error ? error.message : "Media request failed" },
              });
            }
          }

          // Sort so game_state_update (world-state) is processed before dependent types
          // (character_tracker_update, persona_stats_update) that merge into the snapshot.
          const RESULT_ORDER: Record<string, number> = { game_state_update: 0 };
          const sortedResults = postResults
            .filter((result) => customAgentCanEmitResult(result, resolvedAgents, builtInAgentTypes))
            .sort((a, b) => (RESULT_ORDER[a.type] ?? 1) - (RESULT_ORDER[b.type] ?? 1));
          const messageId = (lastSavedMsg as any)?.id ?? "";
          // Determine swipe index for this generation so ALL tracker agents target the
          // same (messageId, swipeIndex) snapshot that the world-state agent creates.
          // Capture the immutable swipe selected when this response was saved.
          // Re-reading the message here can observe a newer user-selected swipe
          // while these agents are still running and attach old results to it.
          const targetSwipeIndex =
            typeof lastSavedSwipeIndex === "number"
              ? lastSavedSwipeIndex
              : typeof (lastSavedMsg as { activeSwipeIndex?: unknown } | null)?.activeSwipeIndex === "number"
                ? (lastSavedMsg as { activeSwipeIndex: number }).activeSwipeIndex
                : 0;
          const trackerBaseGameStateSnapshot = await regeneratedSwipeBase(messageId, targetSwipeIndex);

          const defaultResultMessageId = messageId;
          const defaultResultSwipeIndex = targetSwipeIndex;
          if (messageId && locationBackgroundPinsApply(chatMode, chatMeta, await galleryPinsForChat())) {
            pendingLocationPin = async () => {
              try {
                const pinned = await pinnedSceneBackgroundForTurn(messageId, targetSwipeIndex);
                const freshChat = await chats.getById(input.chatId);
                const freshMeta = parseExtra(freshChat?.metadata) as Record<string, unknown>;
                const shownPinId =
                  typeof freshMeta[LOCATION_BACKGROUND_PIN_SHOWN_KEY] === "string"
                    ? (freshMeta[LOCATION_BACKGROUND_PIN_SHOWN_KEY] as string)
                    : null;
                if (!pinned) {
                  // Left the pinned place: the next arrival there shows its picture again.
                  if (shownPinId)
                    await chats.patchMetadata(input.chatId, { [LOCATION_BACKGROUND_PIN_SHOWN_KEY]: null });
                  return;
                }
                // Same pinned place as before: a picture the user picked by hand here stays.
                if (shownPinId === pinned.match.pin.id) return;
                backgroundsShownThisTurn.add(pinned.filename);
                // A literal patch (pinnedBackgroundMetadataPatch's keys) so the metadata sweep can read it.
                await chats.patchMetadata(input.chatId, {
                  background: pinned.filename,
                  [LOCATION_BACKGROUND_PIN_SHOWN_KEY]: pinned.match.pin.id,
                  [BACKGROUND_CHOICE_NOTE_KEY]: {
                    background: pinned.filename,
                    by: "pinned-place",
                    reason: pinned.match.matched,
                    at: new Date().toISOString(),
                  },
                });
                sendSseEvent(reply, {
                  type: "agent_result",
                  data: {
                    agentType: "location-backgrounds",
                    agentName: "Pinned place",
                    resultType: "background_change",
                    data: { chosen: pinned.filename, pinnedPlace: pinned.match.matched },
                    success: true,
                    error: null,
                  },
                });
                logger.info(
                  '[location-backgrounds] Arrived at "%s"; showing "%s"',
                  pinned.match.matched,
                  pinned.filename,
                );
              } catch (pinError) {
                logger.warn(pinError, "[location-backgrounds] Could not show the pinned background");
              }
            };
          }
          // How the shared tracker effects (#9508) reach this generation's snapshot for one message and swipe.
          const characterTrackerSettings =
            resolvedAgents.find((agent) => agent.type === "character-tracker")?.settings ?? null;
          const generateBackgroundEffects = (messageId: string, targetSwipeIndex: number): BackgroundEffectTarget => ({
            canChangeBackground: (backgroundResult) =>
              customAgentCanEmitResult(backgroundResult, resolvedAgents, builtInAgentTypes),
            // Read from the tracker state saved for this reply (World State runs first), else the turn's start.
            // Without a World State weather or time, the Decision model's last pick (when its check is on).
            versionState: async () => {
              const weatherOn = illustratorWeatherVersionsEnabled(chatMode, chatMeta);
              const timeOn = illustratorTimeVersionsEnabled(chatMode, chatMeta);
              if (!weatherOn && !timeOn) return { weather: "", time: "" };
              const pickState = await trackedStateForTurn(messageId, targetSwipeIndex).catch(() => gameState);
              const weather = weatherOn
                ? pickState?.weather?.trim() ||
                  (chatMeta.illustratorDecisionWeatherCheck === true &&
                  typeof chatMeta.illustratorDecisionWeather === "string"
                    ? chatMeta.illustratorDecisionWeather
                    : "")
                : "";
              const time = timeOn
                ? (backgroundTimeOfDay(pickState?.time) ? (pickState?.time ?? "") : "") ||
                  (chatMeta.illustratorDecisionTimeCheck === true &&
                  typeof chatMeta.illustratorDecisionTime === "string"
                    ? chatMeta.illustratorDecisionTime
                    : "")
                : "";
              return { weather, time };
            },
            pinsApply: async () => locationBackgroundPinsApply(chatMode, chatMeta, await galleryPinsForChat()),
            pinnedBackground: () => pinnedSceneBackgroundForTurn(messageId, targetSwipeIndex),
            shownBeforePick: () =>
              typeof chatMeta.background === "string" && chatMeta.background.trim() ? chatMeta.background.trim() : null,
            readMetadata: async () =>
              parseExtra((await chats.getById(input.chatId))?.metadata) as Record<string, unknown>,
            writeMetadata: (patch) => updateChatMetadataForTools(patch),
            markShown: (background) => {
              backgroundsShownThisTurn.add(background);
            },
            emitFinalPick: (backgroundResult, chosen) =>
              sendSseEvent(reply, {
                type: "agent_result",
                data: {
                  agentType: backgroundResult.agentType,
                  agentName: agentNameByType.get(backgroundResult.agentType) ?? backgroundResult.agentType,
                  resultType: "background_change",
                  data: { chosen },
                  success: true,
                  error: null,
                },
              }),
          });
          const generateTrackerEffects = (messageId: string, targetSwipeIndex: number): TrackerEffectTarget => {
            const readTargetRow = () => gameStateStore.getByChatAndMessage(input.chatId, messageId, targetSwipeIndex);
            const saveCharacters = (
              presentCharacters: Array<Record<string, unknown>>,
              movedKeys?: { fieldLocks: Record<string, boolean>; hiddenTrackerFields: Record<string, boolean> },
            ) =>
              gameStateStore.updateByMessage(
                messageId,
                targetSwipeIndex,
                input.chatId,
                { presentCharacters, ...movedKeys } as any,
                undefined,
                {
                  baseSnapshot: trackerBaseGameStateSnapshot,
                },
              );
            return {
              db,
              personaStats: agentContext.persona?.personaStats,
              personaPools: configuredPersonaPools(agentContext.persona?.rpgStats),
              personaCustomFields: agentContext.persona?.customFields,
              personaWardrobe: personaWardrobeOwner(agentContext.persona),
              canEditTrackers: (trackerResult) =>
                customAgentCanApplyResult(trackerResult, resolvedAgents, builtInAgentTypes, "edit_trackers"),
              // A world-state run may not have made this swipe's snapshot; clone the generation baseline into one
              // so the tracker never writes onto an older message's row.
              loadSnapshot: async () => {
                const existing = await readTargetRow();
                if (existing) return existing;
                await gameStateStore.updateByMessage(messageId, targetSwipeIndex, input.chatId, {}, undefined, {
                  baseSnapshot: trackerBaseGameStateSnapshot,
                });
                return readTargetRow();
              },
              emitGameStatePatch: (patch) => sendSseEvent(reply, { type: "game_state_patch", data: patch }),
              characters: {
                cards: charInfo,
                loadInactiveCards: loadInactiveTrackerCards,
                history: characterTrackerHistory,
                gameNpcs: Array.isArray(chatMeta.gameNpcs) ? (chatMeta.gameNpcs as GameNpc[]) : [],
                npcPortraitsAtStart,
                settings: characterTrackerSettings,
                fieldsOffAtStart: characterFieldsOff,
                agentSettings: (trackerResult) => findResultAgent(trackerResult, resolvedAgents)?.settings ?? null,
                emitWardrobeChanged: (changes) => sendSseEvent(reply, { type: "wardrobe_changed", data: { changes } }),
                emitMetadataPatch: (patch) => sendSseEvent(reply, { type: "metadata_patch", data: patch }),
                loadBaseline: async () =>
                  (await readTargetRow()) ??
                  trackerBaseGameStateSnapshot ??
                  (allowLatestGameStateFallback ? await gameStateStore.getLatest(input.chatId) : null),
                save: saveCharacters,
                loadForBackgroundSave: async () => (await readTargetRow()) ?? trackerBaseGameStateSnapshot,
                saveInBackground: saveCharacters,
                drawPortrait: (character, { connectionId, includeOutfit }) =>
                  generateTrackerPortrait({
                    db,
                    connectionId,
                    chatId: input.chatId,
                    styleProfileId: trackerPortraitStyleProfileId(chatMeta),
                    character,
                    includeOutfit,
                    rewritePrompt: trackerPortraitRewriteOption(characterTrackerSettings, chatMeta, conn.id),
                    debugMode: input.debugMode,
                    onFallback,
                  }),
              },
              world: {
                loadPrevious: async () => {
                  // The room may already have saved the reply's inventory with new tracker edits and locks.
                  if (roomPolicy && chatMode === "game") {
                    const saved = await readTargetRow();
                    if (saved) return saved;
                    if (baseGameStateSnapshot?.id)
                      return gameStateStore.getById(baseGameStateSnapshot.id, input.chatId);
                    return gameStateStore.getLatest(input.chatId);
                  }
                  return (
                    trackerBaseGameStateSnapshot ??
                    (allowLatestGameStateFallback ? await gameStateStore.getLatest(input.chatId) : null)
                  );
                },
                // In a Game whose spatial map owns the location, the agent's location only guides a transition.
                resolveAuthoritativeLocation: async (guidance) => {
                  let effectiveSpatialProjection = ownerSpatialProjection;
                  if (hierarchicalMapsEnabledForChat && messageId) {
                    effectiveSpatialProjection = await resolveOwnerSpatialProjection(input.chatId, {}, chatMeta);
                    if (
                      guidance &&
                      effectiveSpatialProjection?.ownerMode === "game" &&
                      !shouldSuppressAssistantSpatialMutation(input)
                    ) {
                      const previousSpatialLocationId = effectiveSpatialProjection?.currentLocationId ?? null;
                      const previousSpatialRevision = effectiveSpatialProjection?.definitionRevision ?? 0;
                      const guidedSpatialSnapshot = await materializeAssistantSpatialState(
                        {
                          chatId: input.chatId,
                          messageId,
                          swipeIndex: targetSwipeIndex,
                          regenerate: Boolean(input.regenerateMessageId),
                          continuation: Boolean(input.continueMessageId),
                          locationGuidance: guidance,
                        },
                        chatMeta,
                      );
                      if (
                        guidedSpatialSnapshot?.transitionCommandId &&
                        (guidedSpatialSnapshot.currentLocationId !== previousSpatialLocationId ||
                          guidedSpatialSnapshot.definitionRevision !== previousSpatialRevision)
                      ) {
                        sendSseEvent(reply, {
                          type: "spatial_transition_committed",
                          data: {
                            chatId: input.chatId,
                            commandId: guidedSpatialSnapshot.transitionCommandId,
                            currentLocationId: guidedSpatialSnapshot.currentLocationId,
                            definitionRevision: guidedSpatialSnapshot.definitionRevision,
                          },
                        });
                        effectiveSpatialProjection = await resolveOwnerSpatialProjection(input.chatId, {}, chatMeta);
                      }
                    }
                  }
                  return effectiveSpatialProjection?.ownerMode === "game"
                    ? formatOwnerSpatialBreadcrumb(effectiveSpatialProjection)
                    : null;
                },
                patchScope: "full",
                // Every swipe gets its own row. The world-state agent can mix in other agents' fields (characters,
                // stats) in batch mode, so those always come from the previous row; their own trackers update them.
                save: (fields, { previous, recentEvents }) => {
                  const lockState = previous ? parseGameStateRow(previous as Record<string, unknown>) : null;
                  const presentCharacters = parseJsonField<any[]>(previous?.presentCharacters, []);
                  const personaStats = parseJsonField<any[] | null>(previous?.personaStats, null);
                  logger.info(
                    `[generate] world-state snapshot: chars=${presentCharacters.length} (prev), personaStats=${personaStats ? "present" : "null"} (prev)`,
                  );
                  return gameStateStore.create(
                    {
                      chatId: input.chatId,
                      messageId,
                      swipeIndex: targetSwipeIndex,
                      date: fields.date as string | null,
                      time: fields.time as string | null,
                      location: fields.location as string | null,
                      weather: fields.weather as string | null,
                      temperature: fields.temperature as string | null,
                      worldCustomFields: normalizeWorldCustomFields(fields.worldCustomFields),
                      presentCharacters,
                      recentEvents: (recentEvents as string[] | undefined) ?? [],
                      playerStats: parseJsonField<PlayerStats | null>(previous?.playerStats, null),
                      personaStats,
                      personaPools: parseJsonField<any[] | null>(previous?.personaPools, null),
                      fieldLocks: normalizeTrackerFieldLocksForState(lockState?.fieldLocks, lockState),
                      hiddenTrackerFields: lockState?.hiddenTrackerFields,
                    },
                    null, // never copy the base's edit record; a rewritten row keeps its own
                    // The stats above are the turn before's; this turn's inventory tags already wrote its own.
                    { keepReplacedInventory: true },
                  );
                },
                chatMeta,
                mapOwnedBySpatial: ownerSpatialProjection?.ownerMode === "game",
                emitGameMapUpdate: (map) => sendSseEvent(reply, { type: "game_map_update", data: map }),
              },
            };
          };
          for (const result of sortedResults) {
            const commandTarget = roleplayMediaTargets.get(result);
            const messageId = commandTarget?.messageId ?? defaultResultMessageId;
            const targetSwipeIndex = commandTarget?.swipeIndex ?? defaultResultSwipeIndex;
            const resultMessageId =
              result.agentType === "lorebook-keeper" && lorebookKeeperProcessedMessageId
                ? lorebookKeeperProcessedMessageId
                : (customLorebookReadBehindTargets.get(result.agentId)?.messageId ?? messageId);

            // Validate background agent result — reject hallucinated filenames
            if (
              result.success &&
              result.type === "background_change" &&
              result.data &&
              typeof result.data === "object"
            ) {
              const bgData = result.data as {
                chosen?: string | null;
              };
              if (typeof bgData.chosen === "string") {
                bgData.chosen = bgData.chosen.trim() || null;
              } else {
                bgData.chosen = null;
              }
              if (bgData.chosen) {
                const availableBgs = agentContext.memory._availableBackgrounds as
                  BackgroundAgentCandidate[] | undefined;
                if (availableBgs) {
                  // Already resolved when the result went out (a gallery handle is its URL by now).
                  const stored = backgroundAgentStoredValues(availableBgs);
                  const resolved = stored.has(bgData.chosen)
                    ? bgData.chosen
                    : resolveBackgroundAgentChoice(bgData.chosen, availableBgs);
                  if (!resolved) {
                    logger.warn(`[generate] Background agent chose "${bgData.chosen}" which doesn't exist — rejecting`);
                  }
                  bgData.chosen = resolved;
                }
              }

              // The shared effect below shows the checked pick: its weather version, a pinned place, the save (#9508).
            }

            const runCheckpoint = {
              runId: newId(),
              agentConfigId: result.agentId,
              chatId: input.chatId,
              messageId: resultMessageId,
              result,
            };
            try {
              // Persist the agent decision before any background image work so
              // a new message observes the configured run interval immediately.
              await agentsStore.saveRun(runCheckpoint);
            } catch {
              if (result.agentType === "illustrator" || result.type === "image_prompt") {
                try {
                  await agentsStore.saveRun(runCheckpoint);
                } catch (retryError) {
                  logger.error(retryError, "[illustrator] Failed to persist cadence checkpoint after retry");
                  throw retryError;
                }
              }
            }

            // These entries were finalized before SSE. Check their concrete handles
            // without interpreting labels or rerolling variants a second time.
            if (result.success && result.type === "sprite_change" && result.data && typeof result.data === "object") {
              const spriteData = result.data as {
                expressions?: Array<{
                  characterId?: string;
                  characterName?: string;
                  expression?: string;
                  transition?: string;
                }>;
              };
              const availableSprites = agentContext.memory._availableSprites as
                Array<{ characterId: string; characterName: string; expressions: string[] }> | undefined;
              if (Array.isArray(spriteData.expressions)) {
                const validation = validateSpriteExpressionEntries(spriteData.expressions, availableSprites, {
                  resolvedHandles: true,
                });
                let validatedExpressions = validation.expressions as typeof spriteData.expressions;
                for (const warning of validation.warnings) {
                  logger.warn("[generate] %s", warning.message);
                }
                const requiredExpressionTargetIds = normalizeRequiredSpriteExpressionIds(
                  agentContext.memory._expressionTargetIds,
                );
                if (requiredExpressionTargetIds.length > 0) {
                  const latestUserExpressionSource = getLatestUserExpressionSource();
                  const sourceTextByCharacterId = new Map<string, string>();
                  if (userIdentityId && latestUserExpressionSource) {
                    sourceTextByCharacterId.set(userIdentityId, latestUserExpressionSource);
                  }
                  const completion = completeRequiredSpriteExpressionEntries(
                    validatedExpressions ?? [],
                    availableSprites,
                    requiredExpressionTargetIds,
                    {
                      defaultSourceText: completedResponse,
                      sourceTextByCharacterId,
                    },
                  );
                  validatedExpressions = completion.expressions as typeof spriteData.expressions;
                  for (const warning of completion.warnings) {
                    logger.warn("[generate] %s", warning.message);
                  }
                }
                spriteData.expressions = validatedExpressions;
              }
              // The shared effect below saves the validated list (#9508).
            }

            // Effects shared with the retry-agents route (CYOA choices, World State, the trackers, the sprite
            // expressions, the Background agent and lorebook updates so far, #9508)
            await applyAgentResultEffect(result, {
              origin: "generate",
              chatId: input.chatId,
              messageId,
              swipeIndex: targetSwipeIndex,
              chats,
              trackers: generateTrackerEffects(messageId, targetSwipeIndex),
              background: generateBackgroundEffects(messageId, targetSwipeIndex),
              sprites: {
                userIdentityId,
                characterIds,
                findPersonaMessageId: async () =>
                  currentTurnUserMessageId ?? (await findLastUserMessageIdBefore(chats, input.chatId, messageId)),
                individualReplyTargets,
              },
              lorebook: {
                lorebooksStore,
                findAgent: (lorebookResult) => findResultAgent(lorebookResult, resolvedAgents),
                agentContext,
                chatName: chat.name,
                sourceMessageRefs: (lorebookResult) =>
                  getLorebookSourceMessageRefs({ id: lorebookResult.agentId, type: lorebookResult.agentType }),
                revectorizeEntry: memoryRecallVectorizerAvailable
                  ? async (entry) => {
                      await warmLorebookEntryEmbeddings(db, [entry], {
                        embeddingSource: memoryRecallEmbeddingSource,
                        signal: agentSignal,
                      });
                    }
                  : undefined,
                signal: agentSignal,
              },
            });

            // Combat agent → persist encounterActive flag to chatMeta so we can
            // skip the combat agent on subsequent generations when no encounter is running.
            if (result.success && result.agentType === "combat" && result.data && typeof result.data === "object") {
              try {
                const combatData = result.data as Record<string, unknown>;
                const isActive = combatData.encounterActive === true;
                const freshChat = await chats.getById(input.chatId);
                if (freshChat) {
                  const freshMeta = parseExtra(freshChat.metadata);
                  await chats.updateMetadata(input.chatId, { ...freshMeta, encounterActive: isActive });
                }
              } catch {
                // Non-critical
              }
            }

            // About Me Keeper: apply chat-specific overrides, re-emit public edits for approval
            if (result.success && result.type === "about_me_update" && result.data && typeof result.data === "object") {
              try {
                const rawUpdates = (result.data as Record<string, unknown>).updates;
                const updates = Array.isArray(rawUpdates) ? (rawUpdates as Array<Record<string, unknown>>) : [];
                const validCharIds = new Set(agentContext.characters.map((c) => c.id));
                const isUsable = (u: Record<string, unknown>) =>
                  typeof u.characterId === "string" && validCharIds.has(u.characterId) && typeof u.newText === "string";
                const chatUpdates = updates.filter((u) => u.target === "chat" && isUsable(u));
                const publicUpdates = updates.filter((u) => u.target === "public" && isUsable(u));

                // Chat-specific overrides auto-apply to chat metadata (low stakes, this chat only).
                // Use the queued patchMetadata (atomic read-modify-write) so a concurrent
                // metadata write can't clobber the override map — same path the tool uses.
                if (chatUpdates.length > 0) {
                  await chats.patchMetadata(input.chatId, (currentMeta) => {
                    const overrides = {
                      ...((currentMeta.conversationAboutMeOverrides as Record<string, string> | undefined) ?? {}),
                    };
                    for (const u of chatUpdates) {
                      const id = u.characterId as string;
                      const text = u.newText as string;
                      if (text.trim()) overrides[id] = text;
                      else delete overrides[id];
                    }
                    return { conversationAboutMeOverrides: overrides };
                  });
                }

                // Public edits change the shared card → route through the existing
                // character-card approval modal. oldText is computed server-side from
                // the known current public about-me so the modal's replace is exact.
                if (publicUpdates.length > 0) {
                  const state = (agentContext.memory._aboutMeState ?? []) as Array<{
                    characterId: string;
                    publicAboutMe: string;
                  }>;
                  const currentById = new Map(state.map((s) => [s.characterId, s.publicAboutMe]));
                  const cardUpdates = publicUpdates
                    .map((u) => {
                      const id = u.characterId as string;
                      const oldText = currentById.get(id) ?? "";
                      const newText = u.newText as string;
                      if (oldText === newText) return null;
                      return {
                        action: "update" as const,
                        characterId: id,
                        field: "aboutMe" as const,
                        oldText,
                        newText,
                        reason: typeof u.reason === "string" ? u.reason : "About Me Keeper suggested update",
                      };
                    })
                    .filter((u): u is NonNullable<typeof u> => u !== null);
                  if (cardUpdates.length > 0) {
                    sendAgentResultEvent({ ...result, type: "character_card_update", data: { updates: cardUpdates } });
                  }
                }
              } catch (err) {
                logger.warn(err, "[about-me-keeper] failed to apply results");
              }
            }

            // Haptic agent: execute device commands from agent output
            if (result.success && result.type === "haptic_command" && result.data && typeof result.data === "object") {
              try {
                const hData = result.data as Record<string, unknown>;
                if (hData.parseError) {
                  logger.warn(
                    "[haptic] Agent output could not be parsed as JSON: %s",
                    (hData.raw as string)?.slice(0, 200),
                  );
                } else {
                  const cmds = normalizeHapticAgentCommands(hData).slice(0, MAX_AGENT_HAPTIC_COMMANDS);
                  if (cmds.length > 0) {
                    const hapticSettings = getChatHapticSettings(chatMeta);
                    const { hapticService } = await import("../haptic/buttplug-service.js");
                    if (hapticService.connected) {
                      const executedCommands: HapticDeviceCommand[] = [];
                      for (const cmd of cmds) {
                        const hapticCommand = normalizeHapticAgentCommand(cmd, hapticSettings);
                        if (!hapticCommand) {
                          logger.warn("[haptic] Agent produced unsupported command action: %s", String(cmd.action));
                          continue;
                        }

                        try {
                          await hapticService.executeCommand(hapticCommand);
                          executedCommands.push(hapticCommand);
                        } catch (commandErr) {
                          logger.warn(commandErr, "[haptic] Agent command %s skipped", hapticCommand.action);
                        }
                      }
                      if (executedCommands.length > 0) {
                        sendSseEvent(reply, {
                          type: "haptic_command",
                          data: { commands: executedCommands, reasoning: hData.reasoning },
                        });
                        logger.info(
                          "[haptic] Agent executed %d command(s): %s",
                          executedCommands.length,
                          hData.reasoning ?? "",
                        );
                      } else {
                        logger.warn(
                          "[haptic] Agent produced %d command(s), but none could be executed: %s",
                          cmds.length,
                          hData.reasoning ?? "",
                        );
                      }
                    } else {
                      logger.warn(
                        `[haptic] Agent produced ${cmds.length} command(s) but Intiface Central is disconnected — commands dropped`,
                      );
                    }
                  } else {
                    logger.debug(
                      `[haptic] Agent returned no commands (reasoning: ${(hData.reasoning as string) ?? "none"})`,
                    );
                  }
                }
              } catch (hapErr) {
                logger.error(hapErr, "[haptic] Agent command execution failed");
              }
            }

            // ILLUSTRATOR HANDLER: generate image from agent prompt
            if (
              result.success &&
              result.type === "image_prompt" &&
              result.data &&
              typeof result.data === "object" &&
              customAgentCanApplyResult(result, resolvedAgents, builtInAgentTypes, "trigger_image_generation")
            ) {
              const illData = result.data as Record<string, unknown>;
              const shouldGenerate = illData.shouldGenerate === true;
              const imagePrompt = ((illData.prompt as string) ?? "").trim();
              const negativePrompt = ((illData.negativePrompt as string) ?? "").trim();
              const style = ((illData.style as string) ?? "").trim();
              const illCharacters = Array.isArray(illData.characters) ? (illData.characters as string[]) : [];
              const resultAgent = resolvedAgents.find((agent) => agent.id === result.agentId);
              const fallbackIllustratorAgent = resolvedAgents.find((agent) => agent.type === "illustrator");
              const imagePromptAgent =
                resultAgent ?? (result.agentType === "illustrator" ? fallbackIllustratorAgent : undefined);
              // A saved clip counts as made: failing to add it to the reply only logs, so the clip stays in the
              // Gallery and no error or stand-in picture is shown for it.
              const attachClipToReply = async (
                video: Parameters<typeof buildChatVideoAttachment>[0],
                clipMessageId: string,
                swipeIndex: number,
              ) => {
                let attachedTo: string | null = null;
                try {
                  const attached = await attachVideoToMessage(
                    chats,
                    { messageId: clipMessageId, swipeIndex },
                    buildChatVideoAttachment(video),
                  );
                  // Reported on the reply only when the clip landed (the reply may have been deleted meanwhile).
                  if (attached) attachedTo = clipMessageId;
                } catch (attachErr) {
                  logger.warn(attachErr, "[illustrator] Saved clip %s but could not attach it", video.id);
                }
                sendSseEvent(reply, {
                  type: "video",
                  data: {
                    messageId: attachedTo,
                    videoUrl: video.url,
                    videoId: video.id,
                    characterName: imagePromptAgent?.name ?? "Illustrator",
                  },
                });
              };
              const usesChatIllustratorSettings =
                resultAgent?.type === "illustrator" || (!resultAgent && result.agentType === "illustrator");
              const illustratorBackgroundAgent =
                resultAgent?.type === "illustrator"
                  ? resultAgent
                  : result.agentType === "illustrator"
                    ? fallbackIllustratorAgent
                    : undefined;
              const requestedBackground = illustratorRequestedBackground(illData.generateBackground);
              const automaticBackgroundsEnabled = illustratorBackgroundGenerationEnabled(chatMode, chatMeta);
              const storyboardSuppressesForeground =
                !commandTarget && storyboardOwnsAutomaticForeground && result.agentType === "illustrator";

              logger.debug(
                `[illustrator] shouldGenerate=${shouldGenerate}, generateBackground=${requestedBackground}, reason="${(illData.reason as string) ?? "none"}", prompt="${imagePrompt.slice(0, 500) || "(empty)"}"${illData.parseError ? " [JSON PARSE ERROR — raw: " + ((illData.raw as string) ?? "").slice(0, 300) + "]" : ""}`,
              );

              const weatherVersionsEnabled = illustratorWeatherVersionsEnabled(chatMode, chatMeta);
              const timeVersionsEnabled = illustratorTimeVersionsEnabled(chatMode, chatMeta);
              if (
                !commandTarget &&
                (automaticBackgroundsEnabled || weatherVersionsEnabled || timeVersionsEnabled) &&
                illustratorBackgroundAgent
              ) {
                pendingIllustratorBackground = makeIllustratorBackgroundTail({
                  illustratorAgent: illustratorBackgroundAgent,
                  illustratorRan: true,
                  requestedBackground,
                  illustratorReason: typeof illData.reason === "string" ? illData.reason : undefined,
                  messageId,
                  swipeIndex: targetSwipeIndex,
                });
              }

              if (storyboardSuppressesForeground) {
                if (shouldGenerate && imagePrompt) {
                  logger.info(
                    "[illustrator] Skipping foreground image because automatic Roleplay Storyboard owns this response",
                  );
                }
              }

              // Optional: skip a picture the chat's newest one already shows. Never for a picture the user asked for.
              let alreadyShown = false;
              if (
                !storyboardSuppressesForeground &&
                shouldGenerate &&
                imagePrompt &&
                !commandTarget &&
                usesChatIllustratorSettings &&
                chatMeta.illustratorSkipShownScene === true
              ) {
                const skipBackend = await resolvePictureDecisionBackend(db, agentSignal);
                const newest = skipBackend
                  ? await newestChatPicture(allChatMessages as Array<{ extra?: unknown }>, decisionMediaContext)
                  : null;
                alreadyShown =
                  !!skipBackend &&
                  !!newest &&
                  (await newestPictureAlreadyShows({
                    backend: skipBackend,
                    picture: newest,
                    description: imagePrompt,
                  }));
                if (alreadyShown) logger.info("[illustrator] Skipped: the newest picture already shows this moment");
              }

              if (!storyboardSuppressesForeground && shouldGenerate && imagePrompt && !alreadyShown) {
                // Resolve connections: text LLM = connectionId, image gen = settings.imageConnectionId
                const imagePositivePrompt = ((imagePromptAgent?.settings?.imagePositivePrompt as string) ?? "").trim();
                const savedNegativePrompt = ((imagePromptAgent?.settings?.imageNegativePrompt as string) ?? "").trim();
                const imageConnectionOverride = usesChatIllustratorSettings
                  ? resolveIllustratorImageConnectionId(
                      requestChatMode,
                      chatMeta,
                      imagePromptAgent?.settings?.imageConnectionId,
                    )
                  : typeof imagePromptAgent?.settings?.imageConnectionId === "string"
                    ? imagePromptAgent.settings.imageConnectionId.trim()
                    : "";
                let imgConnFull = imageConnectionOverride
                  ? await connections.getWithKey(imageConnectionOverride)
                  : null;
                if (imageConnectionOverride && !imgConnFull) {
                  logger.warn(
                    "[illustrator] Image connection %s could not be resolved; falling back to the default Images connection",
                    imageConnectionOverride,
                  );
                }
                imgConnFull ??= await connections.getDefaultForImageGeneration();
                // Clips only needs a working video connection, as the agent was told; without one it makes pictures.
                const clipsOnlyUsable =
                  (await resolveIllustratorVideoOffer(requestChatMode, chatMeta, connections))?.clipsOnly === true;
                // Clips only, starting from the avatar or from no picture: no picture is drawn at all. A storyteller's
                // [video] that reaches here draws its picture as the clip's first frame (below).
                const clipOnlyFrame =
                  clipsOnlyUsable && illData.videoRequested !== true
                    ? roleplayVideoFirstFrame(chatMeta, Boolean(imgConnFull))
                    : "picture";
                // The model writes [illustrate] itself, so its clips are paced like Illustrator's own; a refused one
                // shows its picture instead.
                const clipOnlyRun =
                  clipOnlyFrame !== "picture" && messageId ? await claimRoleplayClip(messageId) : null;
                const clipOnlyRefused = clipOnlyFrame !== "picture" && !!messageId && !clipOnlyRun;
                if (clipOnlyRefused) {
                  logger.info(
                    "[illustrator] Skipped a clip: the Video Run Interval has not passed or the reply has its clips",
                  );
                }
                if (clipOnlyRun && messageId && clipOnlyFrame !== "picture") {
                  const videoRun = clipOnlyRun;
                  // The stream now waits on a clip, not text, so the client can let the next message start.
                  sendSseEvent(reply, { type: "video_started", data: { messageId } });
                  pendingRoleplayMedia.push(
                    (async () => {
                      try {
                        const motion = typeof illData.videoPrompt === "string" ? illData.videoPrompt.trim() : "";
                        // No picture shows this moment, so the Clip Director writes the whole clip (scene and motion)
                        // to the video connection's instructions.
                        const prompt = await writeClipPrompt({
                          messageId,
                          request: [imagePrompt, motion].filter(Boolean).join("\n"),
                          withoutPicture: true,
                        });
                        const cast = await resolveClipCast(illCharacters, prompt, clipOnlyFrame !== "none");
                        const video = await generateRoleplayClip(db, {
                          chatId: input.chatId,
                          chatMeta,
                          prompt,
                          firstFrame: clipOnlyFrame,
                          avatar: cast.avatar,
                          characterIds: cast.characterIds,
                          appearanceBlock:
                            chatMeta.illustratorVideoIncludeCharacterAppearance === true ? cast.appearanceBlock : null,
                          queue: true,
                          signal: agentSignal,
                          debugMode: input.debugMode,
                        });
                        await videoRun.settle(true);
                        await attachClipToReply(video, messageId, targetSwipeIndex);
                      } catch (videoErr) {
                        await videoRun.settle(false);
                        logger.warn(videoErr, "[illustrator] Clip failed");
                        // A clip the user stopped is no failure to report.
                        if (!agentSignal.aborted) {
                          sendSseEvent(reply, {
                            type: "video_error",
                            data: { error: videoErr instanceof Error ? videoErr.message : String(videoErr) },
                          });
                        }
                      }
                    })(),
                  );
                } else if (clipOnlyRefused && !commandTarget) {
                  // Illustrator's own clip waits for the Video run interval; Clips only draws no picture meanwhile.
                } else if (imgConnFull) {
                  const resolvedImageConnection = imgConnFull;
                  sendSseEvent(reply, {
                    type: "illustration_queued",
                    data: { messageId, reason: illData.reason },
                  });
                  // Queue image generation to run after the result loop so it doesn't
                  // block other agents (game state, trackers, rewrite agents).
                  // Keep earlier images alive when automatic and command requests share a turn.
                  if (pendingIllustration) pendingRoleplayMedia.push(pendingIllustration);
                  pendingIllustration = (async () => {
                    // Clips only holds back saved pictures for the clip; a later failure still shows them.
                    const pictureShows: Array<() => Promise<void>> = [];
                    const galleryImages = createPendingGalleryImages(input.chatId);
                    try {
                      const galleryStore = createGalleryStorage(db);

                      // The reference pictures come first: a request that carries any is drawn by the connection this
                      // one names for them (#12129), and everything below follows the connection that draws.
                      const referenceConnection = await resolveReferenceImageConnection(
                        connections,
                        resolvedImageConnection,
                      );
                      // Collect optional character visual context. Prefer avatar
                      // portraits for references, then fall back to full-body sprites.
                      // Illustrate commands follow the same reference switch as automatic and manual
                      // illustrations; naming characters only narrows whose references are sent.
                      const {
                        avatarReferencesOn,
                        imageModelGetsReferences,
                        include: includeReferences,
                      } = illustratorReferencePictures({
                        chatMeta,
                        agentSettings: imagePromptAgent?.settings,
                        imageConnection: referenceConnection,
                        usesChatSettings: usesChatIllustratorSettings,
                      });
                      const spatialLocationReferenceImage = await resolveSpatialLocationReferenceImage({
                        db,
                        chatId: input.chatId,
                        projection:
                          postReplySpatialProjection?.ownerMode === "roleplay" ? postReplySpatialProjection : null,
                      });
                      let illustratorRefImages: string[] | undefined;
                      let illustratorRefRoles: ReturnType<typeof referenceRoleOf>[] | undefined;
                      const referenceRoom = referencePictureRoom(resolveConnectionImageDefaults(referenceConnection));
                      const referenceResolution = await resolveIllustratorCharacterReferences({
                        charactersStore: chars,
                        chatScope:
                          requestChatMode === "roleplay"
                            ? { chatId: input.chatId, characterIds: allCharacterIds, getById: chars.getById }
                            : undefined,
                        characterGallery,
                        personaGallery,
                        ...illustratorCast(),
                        requestedNames: illCharacters.filter((name): name is string => typeof name === "string"),
                        promptText: [
                          currentUserInputContent() ?? "",
                          imagePrompt,
                          style,
                          typeof illData.reason === "string" ? illData.reason : "",
                          completedResponse,
                        ].join("\n"),
                        fallbackToChatCharacters: false,
                        includeReferenceImages: includeReferences,
                        includePersonaWhenMentionedInPrompt: false,
                        includeWardrobeExtras: imageConnectionTakesEntryPictures(referenceConnection),
                        // A reference budget picks among all of them (#10227); without one the location keeps a slot.
                        maxReferences: spatialLocationReferenceImage && referenceRoom === null ? 5 : 6,
                      });
                      // Location, cast, then activated entries' pictures in what the cap leaves (#9698), where the
                      // connection takes them; a NovelAI reference budget drops the least useful first (#10227).
                      // "Reference pictures go to" shows, and holds back lorebook pictures, only with avatar references on.
                      const references = await assembleReferencePictures({
                        location: spatialLocationReferenceImage,
                        cast: referenceResolution.referencePictures,
                        readLorebook:
                          (!avatarReferencesOn || imageModelGetsReferences) &&
                          imageConnectionTakesEntryPictures(referenceConnection)
                            ? async (room) =>
                                lorebookPictures(
                                  await readLorebookReferenceImages(lorebookPromptScanResult?.imageEntries, room),
                                )
                            : null,
                        room: referenceRoom,
                      });
                      if (references.images.length > 0) {
                        illustratorRefImages = references.images;
                        illustratorRefRoles = references.roles;
                      }

                      const imgConnFull = references.images.length > 0 ? referenceConnection : resolvedImageConnection;
                      // The writer ran before that was known and wrote for this one (resolveWriterImageConnection).
                      const writerConnection =
                        avatarReferencesOn && imageModelGetsReferences ? referenceConnection : resolvedImageConnection;

                      const imgModel = imgConnFull.model || "";
                      const characterPromptLimit = writtenCaptionLimit(imgConnFull, writerConnection);
                      const illustratorCharacterPrompts = readCharacterPrompts(
                        illData,
                        illCharacters.filter((name): name is string => typeof name === "string"),
                        characterPromptLimit,
                      );
                      if (illustratorCharacterPrompts.length > 0) {
                        logger.debug(
                          "[illustrator] Sending %d native NovelAI character caption(s): %s",
                          illustratorCharacterPrompts.length,
                          illustratorCharacterPrompts.map((entry) => entry.name).join(", "),
                        );
                      }
                      const imgBaseUrl = imgConnFull.baseUrl || "https://image.pollinations.ai";
                      const imgApiKey = imgConnFull.apiKey || "";
                      const imgSource = (imgConnFull as any).imageGenerationSource || imgModel;
                      const imgServiceHint = imgConnFull.imageService || imgSource;
                      const imageFallback = await resolveImageConnectionFallback(connections, imgConnFull.id);
                      const suppressReferencePromptLine = suppressesReferencePromptLine(
                        {
                          model: imgModel,
                          baseUrl: imgBaseUrl,
                          imageService: imgServiceHint,
                          imageGenerationSource: imgSource,
                        },
                        imageFallback,
                      );
                      const imageDefaults = resolveConnectionImageDefaults(imgConnFull);
                      const imageSettings = await loadImageGenerationUserSettings(db);
                      const styleProfileId = resolveCustomAgentStyleProfileId({
                        usesChatIllustratorSettings,
                        agentSettings: imagePromptAgent?.settings,
                        availableProfiles: imageSettings.styleProfiles.profiles,
                        gameStyleProfileId: (chatMeta.gameSetupConfig as Record<string, unknown> | undefined)
                          ?.imageStyleProfileId,
                        chatStyleProfileId: chatMeta.imageStyleProfileId,
                      });

                      const illustrationSize = resolveIllustratorImageSize(
                        requestChatMode === "game" ? imageSettings.game : imageSettings.illustration,
                        illData.aspectRatio,
                      );
                      const imgWidth = illustrationSize.width;
                      const imgHeight = illustrationSize.height;

                      // The writer follows the Style text and the connection's instructions; a sentence
                      // of them it copied word for word is not image-model text (#7357).
                      const writerGuidance = [
                        typeof agentContext.memory._illustratorImageStyleInstruction === "string"
                          ? agentContext.memory._illustratorImageStyleInstruction
                          : null,
                        resolveImagePromptWriterInstructions(writerConnection),
                      ];
                      // A style that was only the copied Style text is dropped; the prompt keeps the subject.
                      const promptMode = findImageStyleProfile(
                        imageSettings.styleProfiles,
                        styleProfileId || imageDefaults?.styleProfileId,
                      ).promptMode;
                      // The writer's style was written for its connection's Style Profile; a drawing connection with
                      // another one uses its own instead.
                      const writerStyleApplies = writtenStyleApplies(styleProfileId, writerConnection, imgConnFull);
                      const writerStyle = writerStyleApplies
                        ? removeCopiedPromptGuidance(style, writerGuidance, { allowEmpty: true, promptMode })
                        : "";
                      const writerPrompt = removeCopiedPromptGuidance(imagePrompt, writerGuidance, { promptMode });
                      const writerSources = buildIllustratorPromptSources({
                        generatedStyle: writerStyle,
                        imagePrompt: writerPrompt,
                        imagePositivePrompt,
                        promptMode,
                      });
                      let fullPrompt = writerSources.prompt;
                      const requestedNegativePrompt = [negativePrompt, savedNegativePrompt].filter(Boolean).join(", ");

                      logger.debug(`[illustrator] Starting image generation (${imgWidth}x${imgHeight})...`);

                      const includeCharacterAppearance =
                        usesChatIllustratorSettings &&
                        typeof chatMeta.illustratorIncludeCharacterAppearance === "boolean"
                          ? chatMeta.illustratorIncludeCharacterAppearance
                          : imagePromptAgent?.settings?.includeCharacterAppearance === true;
                      if (includeCharacterAppearance) {
                        const appearanceBlock = buildIllustratorAppearanceAppendix({
                          sources: [
                            ...agentContext.characters.map((character) => ({
                              name: character.name,
                              // #7053: image-only override; the shared
                              // `appearance` stays untouched for lore.
                              appearance:
                                readIllustratorImageAppearanceOverride(agentContext.memory, character.id) ??
                                character.appearance ??
                                "",
                            })),
                            ...(agentContext.persona
                              ? [
                                  {
                                    name: agentContext.persona.name,
                                    appearance:
                                      readIllustratorImageAppearanceOverride(
                                        agentContext.memory,
                                        personaEntityId(agentContext.memory),
                                      ) ??
                                      agentContext.persona.appearance ??
                                      "",
                                  },
                                ]
                              : []),
                            ...referenceResolution.appearanceSources,
                          ],
                          // No `characters` list at all: the writer didn't say who is visible, so the resolver's cast stands.
                          pictured: Array.isArray(illData.characters)
                            ? illCharacters.filter((name): name is string => typeof name === "string")
                            : null,
                          characterPrompts: illustratorCharacterPrompts,
                          wroteCaptions: Array.isArray(illData.characterPrompts) && illData.characterPrompts.length > 0,
                          resolution: referenceResolution,
                          prompt: fullPrompt,
                          // Same rule as `agentAttachesCardAppearance`: who was handed the card appearance reference.
                          writerHadAppearance:
                            imagePromptAgent?.type === "illustrator"
                              ? agentContext.memory._illustratorCaptionAppearanceReference === true
                              : imagePromptAgent?.settings?.includeCharacterAppearance === true,
                        });
                        if (appearanceBlock) {
                          fullPrompt += `\n\n${appearanceBlock}`;
                          logger.debug("[illustrator] Added appearance for characters without native captions");
                        }
                      }
                      if (references.cast.length > 0) {
                        if (references.castLine && !suppressReferencePromptLine)
                          fullPrompt += `\n\n${references.castLine}`;
                        logger.debug(
                          "[illustrator] Sending %d character reference(s) for: %s",
                          references.cast.length,
                          references.cast.map((picture) => picture.name).join(", "),
                        );
                      }
                      if (references.locationKept) {
                        fullPrompt += `\n\n${SPATIAL_LOCATION_REFERENCE_PROMPT_LINE}`;
                        logger.debug("[illustrator] Sending the current Maps location reference image first");
                      }
                      if (references.lorebookLine) {
                        if (!suppressReferencePromptLine) fullPrompt += `\n\n${references.lorebookLine}`;
                        logger.debug(
                          "[illustrator] Sending %d lorebook reference(s) for: %s",
                          references.lorebook.length,
                          references.lorebook.map((picture) => picture.name).join("; "),
                        );
                      }
                      if (referenceRoom !== null) {
                        logger.debug("[illustrator] NovelAI reference budget: %d picture(s) of room", referenceRoom);
                      }

                      const compiledPrompt = compileImagePrompt({
                        kind: "illustration",
                        prompt: fullPrompt,
                        negativePrompt: requestedNegativePrompt || undefined,
                        styleProfiles: imageSettings.styleProfiles,
                        styleProfileId,
                        imageDefaults,
                        generatedStyle: writerSources.generatedStyle,
                        omitProfileStyleText:
                          writerStyleApplies &&
                          typeof agentContext.memory._illustratorImageStyleInstruction === "string",
                        omitProfileSubjectTags: illustratorPromptTemplateOwnsComposition(
                          imagePromptAgent?.promptTemplate ?? "",
                          promptMode,
                        ),
                      });
                      const finalNegativePrompt = mergeIllustratorNegativePrompt(
                        compiledPrompt.profile.promptMode,
                        compiledPrompt.prompt,
                        compiledPrompt.negativePrompt,
                        requestedNegativePrompt,
                        imgConnFull,
                      );
                      const fallbackCompiledPrompt = imageFallback
                        ? compileImagePrompt({
                            kind: "illustration",
                            prompt: fullPrompt,
                            negativePrompt: requestedNegativePrompt || undefined,
                            styleProfiles: imageSettings.styleProfiles,
                            styleProfileId,
                            imageDefaults: imageFallback.imageDefaults,
                            generatedStyle: writerSources.generatedStyle,
                            omitProfileStyleText:
                              writerStyleApplies &&
                              typeof agentContext.memory._illustratorImageStyleInstruction === "string",
                            omitProfileSubjectTags: illustratorPromptTemplateOwnsComposition(
                              imagePromptAgent?.promptTemplate ?? "",
                              findImageStyleProfile(
                                imageSettings.styleProfiles,
                                styleProfileId || imageFallback.imageDefaults?.styleProfileId,
                              ).promptMode,
                            ),
                          })
                        : null;
                      const providerAwareImageFallback =
                        imageFallback && fallbackCompiledPrompt
                          ? {
                              ...imageFallback,
                              prompt: fallbackCompiledPrompt.prompt,
                              negativePrompt:
                                mergeIllustratorNegativePrompt(
                                  fallbackCompiledPrompt.profile.promptMode,
                                  fallbackCompiledPrompt.prompt,
                                  fallbackCompiledPrompt.negativePrompt,
                                  requestedNegativePrompt,
                                  imageFallback,
                                ) || null,
                            }
                          : undefined;
                      fullPrompt = compiledPrompt.prompt;

                      // Optional: a decision model that reads pictures checks each picture against what was
                      // asked, and asks for another when it does not match (or always makes two and keeps
                      // the better). Off, or without such a model, nothing is asked.
                      const pictureCheckMode = normalizePictureCheckMode(chatMeta.pictureCheck);
                      const pictureCheckBackend =
                        pictureCheckMode === "off" ? null : await resolvePictureDecisionBackend(db, agentSignal);
                      const pictureCheckLines: PictureCheckLine[] = [
                        ...(writerPrompt.trim()
                          ? [{ statement: `The picture matches this description: ${writerPrompt.trim()}` }]
                          : []),
                        ...parsePictureCheckLines(chatMeta.pictureCheckLines),
                      ];
                      const imageResults = await generateIllustratorImageVariants({
                        count: chatMeta.illustratorImagesPerGeneration,
                        generate: async () =>
                          (
                            await generateCheckedPicture({
                              mode: pictureCheckMode,
                              backend: pictureCheckBackend,
                              lines: pictureCheckLines,
                              label: "Illustrator",
                              toDataUrl: generatedGalleryPictureDataUrl,
                              discard: galleryImages.discard,
                              generate: () =>
                                galleryImages.generate(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
                                  prompt: compiledPrompt.prompt,
                                  negativePrompt: finalNegativePrompt || undefined,
                                  model: imgModel,
                                  width: imgWidth,
                                  height: imgHeight,
                                  imageEndpointId: imgConnFull.imageEndpointId || undefined,
                                  comfyWorkflow: imgConnFull.comfyuiWorkflow || undefined,
                                  imageDefaults,
                                  quality: resolveConnectionImageQuality(imgConnFull),
                                  referenceImages: illustratorRefImages,
                                  referenceRoles: illustratorRefRoles,
                                  ...(illustratorCharacterPrompts.length > 0
                                    ? { characterPrompts: illustratorCharacterPrompts }
                                    : {}),
                                  debugMode: input.debugMode,
                                  fallback: providerAwareImageFallback,
                                  onFallback,
                                }),
                            })
                          ).result,
                        onVariantError: (error, index) =>
                          logger.warn(error, "[illustrator] Image variant %d failed", index + 1),
                      });

                      // Clips only, or a [video] drawn as its first frame: the picture is the clip's first frame,
                      // shown only if the clip fails.
                      const clipsOnly = clipsOnlyUsable;
                      const pictureIsFirstFrame = clipsOnly || illData.videoRequested === true;
                      let firstGalleryImageId: string | null = null;
                      for (const [variantIndex, imageResult] of imageResults.entries()) {
                        const renderedPrompt = imageResult.effectivePrompt ?? fullPrompt;
                        const { filePath } = imageResult;

                        // A fallback connection may have rendered this variant;
                        // record the connection that actually produced it.
                        const effectiveImageProvider =
                          imageResult.effectiveConnection?.provider ?? imgConnFull.provider ?? "image_generation";
                        const effectiveImageModel = imageResult.effectiveConnection?.model || imgModel || "unknown";

                        // Keep the fallback's raw request separate from its display prompt, which may include captions.
                        const renderedByFallback =
                          imageResult.effectiveConnection?.connectionId === providerAwareImageFallback?.connectionId &&
                          !!providerAwareImageFallback;
                        const galleryEntry = await galleryStore.create({
                          chatId: input.chatId,
                          filePath,
                          prompt: renderedPrompt,
                          provider: effectiveImageProvider,
                          model: effectiveImageModel,
                          width: imageResult.width,
                          height: imageResult.height,
                          generation: buildChatImageGenerationRecord({
                            prompt: renderedByFallback ? providerAwareImageFallback.prompt : compiledPrompt.prompt,
                            connectionId: imageResult.effectiveConnection?.connectionId ?? imgConnFull.id,
                            negativePrompt: renderedByFallback
                              ? (imageResult.effectiveNegativePrompt ?? providerAwareImageFallback.negativePrompt ?? "")
                              : finalNegativePrompt,
                            characterPrompts: illustratorCharacterPrompts,
                            ...(includeReferences
                              ? recordedReferenceIds(
                                  references,
                                  {
                                    characterIds: referenceResolution.characterIds,
                                    personaId: referenceResolution.personaId,
                                  },
                                  referenceRoom,
                                  includeReferences === "sheets",
                                )
                              : { referenceCharacterIds: [], referencePersonaId: null }),
                            locationImageId: references.locationKept
                              ? postReplySpatialProjection?.referenceImageId
                              : null,
                            lorebookImagePaths: references.lorebookLine
                              ? references.lorebook.map((picture) => picture.lorebookPath!)
                              : undefined,
                            wardrobeImagePaths: references.wardrobeImagePaths,
                            wardrobeReplacedIds: references.wardrobeReplacedIds,
                            seed: imageResult.seed,
                            requestSize: { width: imgWidth, height: imgHeight },
                          }),
                        });
                        if (!galleryEntry) throw new Error("Illustration gallery entry could not be saved");
                        galleryImages.keep(imageResult);
                        firstGalleryImageId ??= galleryEntry.id;
                        await persistGeneratedImageToEntityGalleries({
                          enabled: imageSettings.autoSaveToGalleries,
                          sourceFilePath: filePath,
                          sourceChatImageId: galleryEntry?.id,
                          generation: galleryEntry?.generation,
                          characterIds: referenceResolution.characterIds,
                          personaIds: referenceResolution.personaId ? [referenceResolution.personaId] : [],
                          characterGallery,
                          personaGallery,
                          prompt: renderedPrompt,
                          provider: effectiveImageProvider,
                          model: effectiveImageModel,
                          width: imageResult.width,
                          height: imageResult.height,
                        });

                        // Attach to the assistant message + its specific swipe row
                        const filename = filePath.split("/").pop()!;
                        const imageUrl = `/api/gallery/file/${input.chatId}/${encodeURIComponent(filename)}`;
                        const showPicture = async () => {
                          if (messageId) {
                            const attachment = {
                              type: "image",
                              url: imageUrl,
                              filename: `illustration_${variantIndex + 1}.${imageResult.ext}`,
                              prompt: renderedPrompt,
                              galleryId: (galleryEntry as any)?.id,
                              ...(commandTarget?.command.type === "illustrate" &&
                              typeof commandTarget.activityIndex === "number"
                                ? { roleplayCommandIndex: commandTarget.activityIndex }
                                : {}),
                            };

                            // Always persist to the swipe row so the attachment survives
                            // swipe switches even if the user has already navigated away.
                            await chats.appendSwipeAttachment(messageId, targetSwipeIndex, attachment);

                            // Also update the live message row if this swipe is still active,
                            // so the SSE illustration event is immediately visible.
                            const msgRow = await chats.getMessage(messageId);
                            if (msgRow && (msgRow.activeSwipeIndex ?? 0) === targetSwipeIndex) {
                              await chats.appendMessageAttachment(messageId, attachment);
                            }
                          }

                          sendSseEvent(reply, {
                            type: "illustration",
                            data: {
                              messageId,
                              imageUrl,
                              prompt: renderedPrompt,
                              reason: illData.reason,
                              galleryId: (galleryEntry as any)?.id,
                            },
                          });
                        };
                        if (pictureIsFirstFrame) pictureShows.push(showPicture);
                        else await showPicture();
                      }
                      logger.info(
                        "[illustrator] Generated %d illustration(s): %s...",
                        imageResults.length,
                        (illData.reason as string)?.slice(0, 80) ?? imagePrompt.slice(0, 80),
                      );

                      // Generated videos: Illustrator chose to animate its picture, the chat makes clips only, or
                      // the storyteller asked for a [video]. The clip joins the same message when it is ready.
                      const videoMode = normalizeIllustratorVideoMode(chatMeta.illustratorVideoMode);
                      const videoRequested = illData.videoRequested === true;
                      const writtenMotion = typeof illData.videoPrompt === "string" ? illData.videoPrompt.trim() : "";
                      // A clip the writer chose without saying how it moves is skipped: with Pictures and clips the
                      // clip is optional, and a paid clip with nothing to direct it shows nothing of the moment.
                      // Clips only and the storyteller's [video] always make one.
                      const wantsVideo =
                        videoRequested ||
                        clipsOnly ||
                        (videoMode === "pictures_and_clips" && illData.generateVideo === true && !!writtenMotion);
                      // Every clip starts from the chat's First frame, except a [video] whose picture was drawn as it.
                      const videoFirstFrame = videoRequested
                        ? "picture"
                        : roleplayVideoFirstFrame(chatMeta, true, true);
                      const showPicturesInstead = async () => {
                        // One picture that can't be added doesn't hold back the others.
                        for (const show of pictureShows.splice(0)) {
                          await show().catch((err) => logger.warn(err, "[illustrator] Could not show a picture"));
                        }
                      };
                      // Re-checked here, as the clip starts: another clip may have started since the agent was offered
                      // one. A clip [illustrate] asked for is paced the same way; a refused one shows its picture.
                      const videoRun =
                        wantsVideo && firstGalleryImageId && messageId && chatMode === "roleplay"
                          ? await claimRoleplayClip(messageId)
                          : null;
                      if (wantsVideo && !videoRun) {
                        logger.info(
                          "[illustrator] Skipped a clip: the Video Run Interval has not passed or the reply has its clips",
                        );
                      }
                      // The stream now waits on a clip, not text, so the client can let the next message start.
                      if (videoRun) sendSseEvent(reply, { type: "video_started", data: { messageId } });
                      if (videoRun && firstGalleryImageId && messageId) {
                        try {
                          const appearanceBlock =
                            chatMeta.illustratorVideoIncludeCharacterAppearance === true
                              ? referenceResolution.appearanceBlock
                              : null;
                          const video =
                            videoFirstFrame === "picture"
                              ? await animateGalleryImage(db, {
                                  chatId: input.chatId,
                                  chatMeta,
                                  galleryImageId: firstGalleryImageId,
                                  // Illustrator's videoPrompt was written to the video connection's instructions. A
                                  // storyteller's [video] motion, or a required clip without one, goes through the
                                  // Gallery animation director, which writes it to those instructions.
                                  motionPrompt:
                                    writtenMotion && !videoRequested
                                      ? writtenMotion
                                      : await writeClipPrompt({
                                          messageId,
                                          request: videoRequested ? writtenMotion : "",
                                          withoutPicture: false,
                                          referenceImagePrompt: imagePrompt,
                                        }),
                                  // Filed under the people the picture shows (and the persona), as the picture is.
                                  characterIds: referenceResolution.personaId
                                    ? [...referenceResolution.characterIds, referenceResolution.personaId]
                                    : referenceResolution.characterIds,
                                  appearanceBlock,
                                  queue: true,
                                  signal: agentSignal,
                                  debugMode: input.debugMode,
                                })
                              : await generateRoleplayClip(db, {
                                  chatId: input.chatId,
                                  chatMeta,
                                  // No picture starts this clip, so the Clip Director writes the scene and motion to the
                                  // video connection's instructions.
                                  prompt: await writeClipPrompt({
                                    messageId,
                                    request: [typeof illData.prompt === "string" ? illData.prompt : "", writtenMotion]
                                      .filter(Boolean)
                                      .join("\n"),
                                    withoutPicture: true,
                                  }),
                                  firstFrame: videoFirstFrame,
                                  // The same characters (and persona) the picture showed; its appearance lines too.
                                  avatar:
                                    videoFirstFrame === "none"
                                      ? null
                                      : (await resolveClipCast(illCharacters, imagePrompt, true)).avatar,
                                  characterIds: referenceResolution.personaId
                                    ? [...referenceResolution.characterIds, referenceResolution.personaId]
                                    : referenceResolution.characterIds,
                                  appearanceBlock,
                                  queue: true,
                                  signal: agentSignal,
                                  debugMode: input.debugMode,
                                });
                          await videoRun.settle(true);
                          await attachClipToReply(video, messageId, targetSwipeIndex);
                        } catch (videoErr) {
                          await videoRun.settle(false);
                          logger.warn(videoErr, "[illustrator] Generated video failed");
                          if (!agentSignal.aborted) {
                            sendSseEvent(reply, {
                              type: "video_error",
                              data: { error: videoErr instanceof Error ? videoErr.message : String(videoErr) },
                            });
                          }
                          // Clips only: a failed clip still leaves its picture in the reply.
                          await showPicturesInstead();
                        }
                      } else {
                        await showPicturesInstead();
                      }
                    } catch (illErr) {
                      logger.error(illErr, "[illustrator] Image generation failed");
                      for (const show of pictureShows.splice(0)) await show().catch(() => undefined);
                      sendSseEvent(reply, {
                        type: "agent_error",
                        data: {
                          agentType: result.agentType,
                          agentName: imagePromptAgent?.name ?? "Illustrator",
                          retryTarget: "illustration",
                          error: `Image generation failed: ${illErr instanceof Error ? illErr.message : String(illErr)}`,
                        },
                      });
                    } finally {
                      galleryImages.cleanup();
                    }
                  })();
                  if (agentContext.sequentialExecution) await pendingIllustration;
                  if (commandTarget) pendingRoleplayMedia.push(pendingIllustration);
                } else {
                  logger.warn("[illustrator] Agent wants to generate but no image generation connection configured");
                  sendSseEvent(reply, {
                    type: "agent_error",
                    data: {
                      agentType: result.agentType,
                      agentName: imagePromptAgent?.name ?? "Illustrator",
                      retryTarget: "illustration",
                      code: "image_connection_missing",
                      error: `No image model is set for ${
                        imagePromptAgent?.name?.trim() ||
                        (result.agentType === "illustrator" ? "the Illustrator agent" : "this image agent")
                      } or as the Images default in the Connections sidebar. Pick one there or in the agent's settings.`,
                    },
                  });
                }
              }
            }
          }

          // ── Text rewrite/editing agents: run after ALL other agents ──
          // A game reply keeps what the Engine wrote: every world, place and story tag, and
          // every scene shown as written (a continuation's, kept with the reply it continues).
          const engineScenes =
            requestChatMode === "game"
              ? turnShownScenes.length
                ? turnShownScenes
                : input.continueMessageId
                  ? storyScenesOf(continueTargetMessage?.extra)
                  : []
              : null;
          // Each part of a reply split at scene breaks is a message of its own, so the agents rewrite every part on
          // its own, in order. A part's break line stays on top of it, and a failed rewrite leaves its part as written.
          // They rewrite only the last reply's own text, never the replies of earlier responders in an individual group.
          const rewriteParts = lastReplyEarlierParts.length
            ? [...lastReplyEarlierParts, { message: lastSavedMsg, content: allResponses.at(-1)! }].map((part) => ({
                messageId: (part.message?.id as string | undefined) ?? "",
                content: part.content,
              }))
            : [{ messageId, content: continuedMessageRewriteSource ?? allResponses.at(-1) ?? "" }];
          // Every successful agent output, as a summary for rewrite agents; it is the same for every part.
          const agentSummary: Record<string, unknown> = {};
          for (const result of postResults) {
            if (result.success && result.data) {
              agentSummary[result.agentType ?? result.type] = result.data;
            }
          }
          for (const { messageId, content: originalResponseBeforeRewrite } of rewriteParts) {
            const sceneBreak = lastReplyEarlierParts.length ? leadingSceneBreak(originalResponseBeforeRewrite) : "";
            let textRewriteApplied = false;
            // Rewrite agents edit the public text, so a reply without any is left alone.
            const hasPublicReply = !!originalResponseBeforeRewrite.slice(sceneBreak.length).trim();
            if (activatedTextRewriteRunAgents.length > 0 && messageId && hasPublicReply && !generationSignal.aborted) {
              let currentResponseForRewrite = originalResponseBeforeRewrite.slice(sceneBreak.length);

              for (const textRewriteAgent of activatedTextRewriteRunAgents) {
                if (generationSignal.aborted) break;
                try {
                  const editorContext: AgentContext = {
                    ...agentContext,
                    ...postReplyDecisionContext,
                    mainResponse: currentResponseForRewrite,
                    preGenInjections:
                      textRewriteAgent.settings.includePreGenInjections === true ? contextInjections : undefined,
                    parallelResults:
                      textRewriteAgent.settings.includeParallelResults === true ? parallelResults : undefined,
                    memory: { ...agentContext.memory, _agentResults: agentSummary },
                  };

                  const editorResult = await executeAgent(
                    textRewriteAgent,
                    editorContext,
                    textRewriteAgent.provider,
                    textRewriteAgent.model,
                  );
                  sendAgentEvent(editorResult);

                  try {
                    await agentsStore.saveRun({
                      agentConfigId: editorResult.agentId,
                      chatId: input.chatId,
                      messageId,
                      result: editorResult,
                    });
                  } catch {
                    /* Non-critical */
                  }

                  if (
                    editorResult.success &&
                    editorResult.type === "text_rewrite" &&
                    editorResult.data &&
                    customAgentCanApplyResult(editorResult, resolvedAgents, builtInAgentTypes, "edit_messages")
                  ) {
                    const edData = editorResult.data as Record<string, unknown>;
                    const editedText = typeof edData.editedText === "string" ? edData.editedText : "";
                    let sanitizedEditedText = editedText;
                    if (
                      hierarchicalMapsEnabledForChat &&
                      (requestChatMode === "roleplay" || requestChatMode === "game")
                    ) {
                      const parsedRewriteSpatial = extractAssistantSpatialDirective(editedText);
                      if (parsedRewriteSpatial.matched) {
                        sanitizedEditedText = parsedRewriteSpatial.cleanContent;
                        logger.warn(
                          "[text-rewrite] Stripped package-owned spatial directive from rewritten message %s",
                          messageId,
                        );
                      }
                    }
                    sanitizedEditedText = leftToStory(sanitizedEditedText);
                    const changes = Array.isArray(edData.changes)
                      ? (edData.changes as Array<{ description: string }>)
                      : [{ description: "Rewrote the assistant response." }];
                    const editNeededValue = edData.editNeeded;
                    const strictEditNeeded = isBuiltInTextRewriteAgentType(editorResult.agentType);
                    const rewriteAllowed =
                      editNeededValue === false
                        ? false
                        : strictEditNeeded
                          ? explicitlyRequestsTextRewrite(editNeededValue)
                          : true;
                    const droppedProtectedMarkup =
                      (strictEditNeeded &&
                        textRewriteDropsProtectedMarkup(currentResponseForRewrite, sanitizedEditedText)) ||
                      (engineScenes !== null &&
                        textRewriteChangesEngineText(currentResponseForRewrite, sanitizedEditedText, engineScenes));
                    if (droppedProtectedMarkup) {
                      logger.warn(
                        "[text-rewrite] Skipping %s rewrite because it dropped protected markup from message %s",
                        editorResult.agentType,
                        messageId,
                      );
                    }
                    const rewriteCharacterId =
                      typeof (lastSavedMsg as { characterId?: unknown } | null)?.characterId === "string"
                        ? (lastSavedMsg as { characterId: string }).characterId
                        : null;
                    const repeatsPriorConversationResponse =
                      rewriteAllowed &&
                      !strictEditNeeded &&
                      chatMode === "conversation" &&
                      !input.impersonate &&
                      !input.regenerateMessageId &&
                      !input.continueMessageId &&
                      sanitizedEditedText.trim().length > 0 &&
                      isRepeatedConversationResponse(
                        await chats.listMessages(input.chatId),
                        rewriteCharacterId,
                        sanitizedEditedText,
                        { excludeMessageId: messageId },
                      );
                    if (repeatsPriorConversationResponse) {
                      logger.warn(
                        { chatId: input.chatId, characterId: rewriteCharacterId, messageId },
                        "[text-rewrite] Skipping custom rewrite because it repeated a prior Conversation response",
                      );
                    }
                    const changedMessage =
                      rewriteAllowed &&
                      !droppedProtectedMarkup &&
                      !repeatsPriorConversationResponse &&
                      sanitizedEditedText.trim().length > 0 &&
                      sanitizedEditedText !== currentResponseForRewrite;
                    if (changedMessage) {
                      const originalText = strictEditNeeded ? originalResponseBeforeRewrite : null;
                      currentResponseForRewrite = sanitizedEditedText;
                      // A split part keeps its break line on top of the rewritten text.
                      sanitizedEditedText = sceneBreak + sanitizedEditedText;
                      await chats.updateMessageContent(messageId, sanitizedEditedText);
                      if (originalText) {
                        await chats.updateMessageExtra(messageId, {
                          proseGuardianOriginalText: originalText,
                          proseGuardianRewrittenText: sanitizedEditedText,
                          proseGuardianRewrittenAt: new Date().toISOString(),
                        });
                      }
                      textRewriteApplied = true;
                      sendSseEvent(reply, {
                        type: "text_rewrite",
                        data: {
                          messageId,
                          editedText: sanitizedEditedText,
                          changes,
                          rewriteApplied: true,
                          ...(originalText ? { originalText, agentType: editorResult.agentType } : {}),
                        },
                      });
                    }
                  }
                } catch {
                  // Non-critical — don't fail generation if a rewrite agent errors.
                }
              }
            }

            if (holdForTextRewrite && !textRewriteApplied && !generationSignal.aborted) {
              sendSseEvent(reply, {
                type: "text_rewrite",
                data: {
                  messageId,
                  editedText: originalResponseBeforeRewrite,
                  changes: [],
                  rewriteApplied: false,
                },
              });
            }
          }
        }

        // Optional Decision model checks also look at replies the Illustrator skipped (its run interval),
        // and so do time of day versions: the World State clock reaching night shows the night picture.
        if (
          !pendingIllustratorBackground &&
          (illustratorChecks.location ||
            illustratorChecks.weather ||
            illustratorChecks.time ||
            illustratorTimeVersions) &&
          chatEnableAgents &&
          !input.impersonate &&
          !recoveredAlreadyAppliedOwnerTurn &&
          latestAssistantMessageId &&
          agentCompletedResponse &&
          !generationSignal.aborted
        ) {
          const illustratorForChecks = resolvedAgents.find((agent) => agent.type === "illustrator");
          if (illustratorForChecks) {
            pendingIllustratorBackground = makeIllustratorBackgroundTail({
              illustratorAgent: illustratorForChecks,
              illustratorRan: false,
              requestedBackground: false,
              messageId: latestAssistantMessageId,
              swipeIndex:
                typeof lastSavedSwipeIndex === "number"
                  ? lastSavedSwipeIndex
                  : typeof (lastSavedMsg as { activeSwipeIndex?: unknown } | null)?.activeSwipeIndex === "number"
                    ? (lastSavedMsg as { activeSwipeIndex: number }).activeSwipeIndex
                    : 0,
            });
          }
        }

        // No tracker may have written the regenerated swipe's row (manual trackers, a failed run).
        // It then starts as the state this reply began from, so the user's Tracker panel edits
        // stay on screen and carry into the next message.
        if (
          input.regenerateMessageId &&
          chatMode !== "game" &&
          lastSavedMsg?.id === input.regenerateMessageId &&
          typeof lastSavedSwipeIndex === "number" &&
          !generationSignal.aborted
        ) {
          try {
            const regeneratedSwipeRow = await gameStateStore.getByChatAndMessage(
              input.chatId,
              input.regenerateMessageId,
              lastSavedSwipeIndex,
            );
            const editedBase = regeneratedSwipeRow
              ? null
              : await gameStateStore.applyManualEdits(input.chatId, input.regenerateMessageId, baseGameStateSnapshot);
            if (editedBase) {
              await gameStateStore.updateByMessage(
                input.regenerateMessageId,
                lastSavedSwipeIndex,
                input.chatId,
                {},
                undefined,
                { baseSnapshot: editedBase },
              );
            }
          } catch (err) {
            logger.warn(err, "[generate] Could not keep Tracker Panel edits on the regenerated swipe");
          }
        }

        // Rewriting agents own the final spoken text, so wait for their
        // persisted edit (or no-op result) before releasing TTS.
        if (activatedTextRewriteRunAgents.length > 0) {
          await sendAssistantMessageReady();
        }

        // Regenerating a Conversation reply cancels any still-pending influences from its previous swipe(s)
        // as soon as the replacement swipe is committed — even if Stop arrived right after save — so regenerating
        // never leaves stale pending influences behind (#10870). Failures here are isolated from the already-saved
        // reply and unrelated commands, and skip only replacement `<influence>` commands until cleanup succeeds.
        let regenerateInfluenceCleanupFailed = false;
        if (
          chatMode === "conversation" &&
          input.regenerateMessageId &&
          lastSavedMsg?.id === input.regenerateMessageId
        ) {
          try {
            const cancelled = await cancelPendingInfluencesForRegeneratedMessage(
              chats,
              input.chatId,
              input.regenerateMessageId,
            );
            if (!generationSignal.aborted) {
              for (const affectedChatId of cancelled.affectedChatIds) {
                if (affectedChatId === input.chatId) continue;
                sendSseEvent(reply, {
                  type: "assistant_action",
                  data: {
                    action: "influence_removed",
                    chatId: input.chatId,
                    messageId: input.regenerateMessageId,
                    targetChatId: affectedChatId,
                  },
                });
              }
            }
          } catch (err) {
            regenerateInfluenceCleanupFailed = true;
            logger.warn(
              err,
              "[commands] Could not cancel pending influences for regenerated message %s; skipping replacement influence commands",
              input.regenerateMessageId,
            );
          }
        }

        // The first reply to the player's text from a Roleplay goes back to it as a "Text from" card (#10961).
        if (chatMode === "conversation" && !input.impersonate) {
          const replyIds = new Set(
            [firstSavedMsg?.id, lastSavedMsg?.id].filter((id): id is string => typeof id === "string"),
          );
          for (const replyMessageId of replyIds) {
            try {
              const synced = await syncPersonaDmReplyCard(chats, {
                chatId: input.chatId,
                replyMessageId,
                personaName,
                characterName: async (characterId) => {
                  const row = await chars.getById(characterId, input.chatId);
                  const name = row ? (parseExtra(row.data) as Record<string, unknown>).name : null;
                  return typeof name === "string" && name.trim() ? name : null;
                },
              });
              if (synced) {
                sendSseEvent(reply, {
                  type: "assistant_action",
                  data: {
                    action: "dm_reply_posted",
                    chatId: input.chatId,
                    messageId: replyMessageId,
                    targetChatId: synced.roleplayChatId,
                  },
                });
              }
            } catch (err) {
              logger.warn(err, "[commands] Could not pass reply %s back to its Roleplay", replyMessageId);
            }
          }
        }

        if (!recoveredAlreadyAppliedOwnerTurn && !generationSignal.aborted) {
          try {
            await runAutomaticRoleplaySummary();
          } catch (summaryErr) {
            logger.warn(summaryErr, "[chat-summary] Automatic summary update failed");
          }
        }

        // Character Command Execution (Conversation mode)
        if (collectedCommands.length > 0 && !generationSignal.aborted) {
          const professorMariCommandCount = countProfessorMariCommands(collectedCommands);
          sendSseEvent(reply, {
            type: "assistant_commands_start",
            data: { count: collectedCommands.length, professorMariCommandCount },
          });
          // React target resolution needs the FULL chat-member list (disabled
          // members included — the client segments with them). Built lazily once
          // per request: each getById is a full-table scan in the file-native
          // store, and a multi-react group reply runs several react commands.
          let reactChatMembersCache: Array<{ id: string; name: string }> | null = null;
          const getReactChatMembers = async (): Promise<Array<{ id: string; name: string }>> => {
            if (reactChatMembersCache) return reactChatMembersCache;
            const members: Array<{ id: string; name: string }> = charInfo.map((c) => ({ id: c.id, name: c.name }));
            for (const cid of allCharacterIds) {
              if (members.some((m) => m.id === cid)) continue;
              const row = await chars.getById(cid, input.chatId);
              if (!row) continue;
              try {
                const name = JSON.parse(row.data as string)?.name;
                if (typeof name === "string" && name.trim()) members.push({ id: cid, name });
              } catch {
                // Malformed character data — not addressable as a react target.
              }
            }
            reactChatMembersCache = members;
            return members;
          };
          try {
            // Up to the Videos per reply setting (Settings, Generations, Video), one per character, once the Video
            // Run interval has passed. A group turn is one reply, so this is what lets several characters each send one.
            // ponytail: clips past the limit are dropped (logged). Upgrade path: a button on each reply whose clip was
            // skipped that makes it on request and attaches it to that reply.
            const automaticVideoAllowedNow = automaticVideoAllowed(
              await chats.listMessages(input.chatId),
              chatMeta,
              await loadVideoRunInterval(agentsStore, chatMeta),
              false,
              input.regenerateMessageId,
            );
            let videosLeft = automaticVideoAllowedNow
              ? normalizeVideoGenerationUserSettings(await appSettings.get(VIDEO_GENERATION_SETTINGS_KEY))
                  .maxCharacterVideosPerReply
              : 0;
            const videoCharacterIds = new Set<string>();
            // Replies that already got their one Gallery picture.
            const galleryPictureMessageIds = new Set<string>();
            for (const { command, characterId, messageId, swipeIndex } of collectedCommands) {
              if (
                !roomConversationCommandAllowed(command.type) ||
                (roomPolicy && (!characterId || !roomPolicy.characterIds.includes(characterId)))
              )
                continue;
              try {
                await handleConversationScheduleCommand({
                  command,
                  characterId,
                  chatId: input.chatId,
                  chats,
                  characters: chars,
                  sendUpdated: (data) => {
                    sendSseEvent(reply, { type: "schedule_updated", data });
                  },
                });

                await handleConversationCrossPostCommand({
                  command,
                  characterId,
                  chatId: input.chatId,
                  messageId,
                  fullResponse,
                  chats,
                  sendCrossPost: (data) => {
                    sendSseEvent(reply, { type: "cross_post", data });
                  },
                });

                await handleConversationSelfieCommand({
                  command,
                  characterId,
                  chatId: input.chatId,
                  messageId,
                  characterWritten: true,
                  swipeIndex,
                  chatMeta,
                  charInfo,
                  persona:
                    identity?.source === "persona" && persona
                      ? {
                          id: personaId,
                          name: personaName,
                          avatarPath: persona.avatarPath as string | null,
                          appearance: personaFields.appearance,
                          // #7053: image prompts prefer the card override. The
                          // resolved identity already exposes it as a ready
                          // string (separate from `appearance`, which stays the
                          // narrator's text).
                          appearanceOverride: persona.imageAppearanceOverride || null,
                        }
                      : null,
                  promptConnection: conn,
                  promptConnectionId: conn.id,
                  generationGuide: input.generationGuide,
                  debugMode: input.debugMode,
                  serviceTier,
                  db,
                  chars,
                  chats,
                  connections,
                  sendEvent: (payload) => {
                    sendSseEvent(reply, payload);
                  },
                  lorebookImageEntries: (
                    (characterId ? conversationLorebookScansByResponder.get(characterId) : undefined) ??
                    lorebookPromptScanResult
                  )?.imageEntries,
                  // From the chat's agent list, not `resolvedAgents`: a regenerate reuses the saved notes of an agent
                  // that its Run interval or activation keywords keep out of this run, but not of one taken out of
                  // the chat since.
                  agentNotes: buildConversationSelfieAgentNotes(
                    contextInjections,
                    new Set(
                      enabledConfigs
                        .map((agent) => String(agent.type))
                        .filter((type) => perChatAgentSet.has(type) && !builtInAgentTypes.has(type)),
                    ),
                  ),
                });

                await handleGalleryPictureCommand({
                  command,
                  characterId,
                  messageId,
                  swipeIndex,
                  sent: galleryPictureMessageIds,
                  nameOf: (id) => charInfo.find((character) => character.id === id)?.name,
                  gallery: characterGallery,
                  chats,
                });

                // A clip takes minutes; it finishes after "done" while the stream stays open for media.
                const videoAllowed = videosLeft > 0 && !(characterId && videoCharacterIds.has(characterId));
                if (command.type === "video" && !videoAllowed) {
                  logger.info(
                    "[commands] Skipped a video from %s: %s",
                    charInfo.find((character) => character.id === characterId)?.name ?? "a character",
                    !automaticVideoAllowedNow
                      ? "the Video run interval has not passed"
                      : videosLeft > 0
                        ? "one video per character per reply"
                        : "the reply's video limit was reached",
                  );
                }
                const videoMessage = !videoAllowed
                  ? null
                  : startConversationVideoCommand({
                      command,
                      // Who the user is: the persona, or a character played as the user who is not one of the chat's
                      // characters (the cast lists that character after the chat's own).
                      persona: (() => {
                        const cast = illustratorCast();
                        return (
                          cast.persona ??
                          cast.chatCharacters.find(
                            (entry) => !charInfo.some((character) => character.id === entry.id),
                          ) ??
                          null
                        );
                      })(),
                      characterId,
                      chatId: input.chatId,
                      messageId,
                      swipeIndex,
                      chatMeta,
                      charInfo,
                      promptConnection: conn,
                      promptConnectionId: conn.id,
                      debugMode: input.debugMode,
                      serviceTier,
                      db,
                      signal: agentSignal,
                      sendEvent: (payload) => {
                        sendSseEvent(reply, payload);
                      },
                    });
                if (videoMessage) {
                  // The slot is held while the clip is made, and given back if it isn't, as Roleplay clips do.
                  videosLeft -= 1;
                  if (characterId) videoCharacterIds.add(characterId);
                  pendingRoleplayMedia.push(
                    videoMessage.then((made) => {
                      if (made) return;
                      videosLeft += 1;
                      if (characterId) videoCharacterIds.delete(characterId);
                    }),
                  );
                }

                await handleConversationCallCommand({
                  command,
                  characterId,
                  chatId: input.chatId,
                  chatMode,
                  messageId,
                  db,
                  chats,
                  sendRingingEvent: (data) => {
                    sendSseEvent(reply, {
                      type: "conversation_call_ringing",
                      data,
                    });
                  },
                });

                const sideEffectHandled =
                  regenerateInfluenceCleanupFailed && command.type === "influence"
                    ? false
                    : await handleConversationSideEffectCommand({
                        command,
                        characterId,
                        chatId: input.chatId,
                        messageId,
                        chars,
                        chats,
                      });
                // The message got its "Passed to" record after it was saved, so the client reloads it (#10825).
                if (sideEffectHandled && command.type === "influence") {
                  sendSseEvent(reply, {
                    type: "assistant_action",
                    data: {
                      action: "influence_sent",
                      chatId: input.chatId,
                      messageId,
                      targetChatId: storyChatIdOf(await chats.getById(input.chatId)),
                    },
                  });
                }

                await handleConversationMusicCommand({
                  command,
                  chatId: input.chatId,
                  chatMode,
                  agentsStore,
                  sendEvent: (event) => {
                    sendSseEvent(reply, event);
                  },
                });

                await handleConversationReactCommand({
                  command,
                  characterId,
                  sourceMessageId: messageId,
                  chatMode,
                  chatMessages,
                  personaId,
                  personaName,
                  conversationCustomEmojiUrlByName,
                  customEmojisStore,
                  chars,
                  chats,
                  getReactChatMembers,
                });

                await handleRoleplayDmCommand({
                  command,
                  chatId: input.chatId,
                  sourceChat: chat,
                  messageId,
                  allChatMessages,
                  chats,
                  sendAssistantAction: (data) => {
                    sendSseEvent(reply, { type: "assistant_action", data });
                  },
                });

                await handleHapticCommand({
                  command,
                  sendEvent: (data) => {
                    sendSseEvent(reply, { type: "haptic_command", data });
                  },
                });

                await handleTurnGameCommand({
                  commandType: command.type === "capability" ? command.commandType : command.type,
                  characterId,
                  chatId: input.chatId,
                  chatMeta,
                  db,
                  chats,
                  conn,
                  baseUrl,
                  reply,
                  signal: generationSignal,
                  debugLog: turnGameDebugLog,
                });

                if (command.type === "capability") {
                  await dispatchCapabilityConversationAction(
                    {
                      type: "capability",
                      commandType: command.commandType,
                      payload: command.payload,
                      chatId: input.chatId,
                      sourceMessageId: messageId,
                      swipeIndex,
                      branchChatId: input.chatId,
                      characterId,
                    },
                    () =>
                      chats.claimMessageExtraForSwipe(
                        messageId,
                        swipeIndex,
                        `capabilityAction:${command.commandType}`,
                        {
                          actionId: `${input.chatId}:${messageId}:${swipeIndex}:${command.commandType}`,
                          status: "claimed",
                        },
                      ),
                  );
                }

                const professorMariResult = await handleProfessorMariCommand({
                  command,
                  characterId,
                  chatId: input.chatId,
                  sourceChatMetadata: chat.metadata,
                  isHomeProfessorMariAssistantChat,
                  db,
                  stores: { chars, chats, lorebooksStore, presets },
                  embeddingSource: memoryRecallEmbeddingSource,
                  vectorizerAvailable: memoryRecallVectorizerAvailable,
                  sendAssistantAction: (data) => {
                    sendSseEvent(reply, { type: "assistant_action", data });
                  },
                });
                if (professorMariResult.fetchSucceeded) {
                  mariFetchSucceededThisIteration = true;
                }
              } catch (cmdErr) {
                logger.error(cmdErr, `[commands] Error processing ${command.type} command`);
              }
            }
          } finally {
            sendSseEvent(reply, {
              type: "assistant_commands_end",
              data: {},
            });
          }
        }

        // Trigger follow-up generation if Professor Mari's fetch landed. chatMeta.mariContext is
        // only read into the prompt at the start of a generation pass, so without a follow-up turn
        // Mari would go silent after the fetch. Gated on the success flag rather than on a parsed
        // [fetch:], so a fetch that found nothing or threw costs no extra pass.
        if (
          mariFetchSucceededThisIteration &&
          chatMode === "conversation" &&
          !input.impersonate &&
          !input.regenerateMessageId &&
          !generationSignal.aborted &&
          followUpIteration < MAX_FOLLOW_UP_ITERATIONS
        ) {
          followUpIteration++;
          logger.info(
            "[generate] Professor Mari fetch succeeded; triggering follow-up generation (iteration %d)",
            followUpIteration,
          );

          // Carry the just-streamed assistant turn into the next prompt so
          // Mari sees her own prior message before speaking again. Apply the
          // same regex-script + blank-line compaction transforms here, since
          // the iteration-0 block above only runs on the original history.
          const lastResponseText = allResponses.join("\n\n");
          if (lastResponseText) {
            const newMariMsg: GenerationPromptMessage = {
              role: "assistant",
              content: lastResponseText,
              characterId: null,
            };
            applyRegexScriptsToPromptMessages([newMariMsg], await regexScriptsStore.list(), {
              resolveMacros: (value, randomSeed) =>
                resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
              targetPromptPresetId: presetId ?? null,
            });
            newMariMsg.content = newMariMsg.content.replace(/\n([ \t]*\n){2,}/g, "\n\n");
            runningMessagesForFollowUp.push(resolveHistoryMessageMacros([newMariMsg])[0] ?? newMariMsg);
          }

          // Re-read chat metadata so the freshly-persisted mariContext is
          // visible to the next pass.
          const freshChat = await chats.getById(input.chatId);
          if (freshChat) {
            chatMeta = await withChatSummaryEntries(freshChat.metadata);
          }

          // Reset hoisted per-iteration accumulators before continuing.
          // (firstSavedMsg stays — it's "first across the whole turn".
          //  lastSavedMsg, pendingIllustration are overwritten naturally.)
          collectedCommands.length = 0;
          collectedOocMessages.length = 0;

          continue;
        }

        // Background: chunk & embed new messages for memory recall, while something can read the chat's memories.
        // Runs once on the final iteration. Lives inside the
        // loop because charInfo is scoped here; only executes when we break.
        if (!recoveredAlreadyAppliedOwnerTurn) {
          const charNameMap: Record<string, string> = {};
          for (const ci of charInfo) {
            charNameMap[ci.id] = ci.name;
          }
          if (advancedMemoryEnabled) {
            if (
              latestAssistantMessageId &&
              !input.impersonate &&
              !input.regenerateMessageId &&
              !generationSignal.aborted
            ) {
              pendingAdvancedMemory = advancedMemory
                .checkScenesAfterGeneration(input.chatId, {
                  debugMode: requestDebug,
                  blocking: false,
                  signal: agentSignal,
                  agentProgress: agentContext.agentProgress,
                  asOfMessageId: latestAssistantMessageId,
                  maxRequestInputTokens: maxMainRequestInputTokens,
                  ...(pendingSceneCheck && agentContext.sceneCheck?.result !== undefined
                    ? { batchedCheck: { request: pendingSceneCheck, result: agentContext.sceneCheck.result } }
                    : {}),
                  onProgress: (job) =>
                    sendSseEvent(reply, { type: "advanced_memory_status", data: { chatId: input.chatId, job } }),
                })
                .catch((error) => logger.error(error, "[advanced-memory] Background scene check failed"));
            } else if (input.impersonate && decidesMessageVisibility && !generationSignal.aborted) {
              // A message written for you is decided once, when it is posted, like one you send (#7349).
              const impersonatedId = typeof lastSavedMsg?.id === "string" ? lastSavedMsg.id : null;
              pendingAdvancedMemory = advancedMemory
                .settleMessageVisibility(input.chatId, { debugMode: requestDebug, signal: agentSignal })
                .then(async () => {
                  // Show the decision now, not when this request's other background work ends.
                  const decided = impersonatedId ? await chats.getMessage(impersonatedId) : null;
                  if (decided) sendSseEvent(reply, { type: "message_saved", data: decided });
                })
                .catch((error) => logger.error(error, "[advanced-memory] Message visibility failed"));
            }
          } else if (memoryRecallVectorizerAvailable) {
            chunkAndEmbedMessages(
              db,
              input.chatId,
              { userName: personaName, characterNames: charNameMap },
              {
                embeddingSource: memoryRecallEmbeddingSource,
                readBehindMessageCount: steppedLimitFloor(contextMessageLimit, historyDropStep),
                isWanted: () => chatMemoriesAreRead(db, chats, input.chatId),
              },
            ).catch((err) => logger.error(err, "[memory-recall] Background chunking failed"));
          }
        }
        break;
      } // end of Professor Mari follow-up loop

      await persistChatMacroVariables();

      // Post OOC messages to connected conversation (Roleplay → Conversation)
      if (!roomPolicy && collectedOocMessages.length > 0 && chat.connectedChatId && !generationSignal.aborted) {
        try {
          for (const oocText of collectedOocMessages) {
            await chats.createMessage({
              chatId: chat.connectedChatId as string,
              role: "assistant",
              characterId: lastSavedMsg?.characterId ?? characterIds[0] ?? null,
              content: oocText,
            });
          }
          logger.info(
            `[generate] Posted ${collectedOocMessages.length} OOC message(s) to conversation ${chat.connectedChatId}`,
          );
          sendSseEvent(reply, {
            type: "ooc_posted",
            data: { chatId: chat.connectedChatId, count: collectedOocMessages.length },
          });
        } catch (oocErr) {
          logger.error(oocErr, "[generate] Failed to post OOC messages");
        }
      }

      // A normal chat send can claim the client's per-chat generation lock at
      // the same moment a turn-game requests its bot loop. The bot request is
      // then intentionally skipped, so resume any pending bot seat before this
      // Conversation stream releases the lock. Human turns and chats without an
      // active game are cheap no-ops inside the shared runner.
      if (chatMode === "conversation" && !input.impersonate && !generationSignal.aborted) {
        try {
          await runTurnGameBotTurns({
            db,
            chatId: input.chatId,
            conn,
            baseUrl,
            reply,
            signal: generationSignal,
            debugLog: turnGameDebugLog,
          });
        } catch (turnGameErr) {
          if (generationSignal.aborted || isAbortLikeError(turnGameErr)) return;
          logger.warn(turnGameErr, "[turn-game] Failed to resume pending bot turns after Conversation reply");
        }
        if (generationSignal.aborted) return;
      }

      dispatchAutomaticTranslations();

      // Signal completion before the slow illustration tail. The client keeps
      // listening until the HTTP stream closes, so late illustration events can
      // still arrive without holding the chat's generation lock hostage.
      sendSseEvent(reply, { type: "done", data: "" });
      releaseActiveGeneration();

      // Start the independent scene-background tail after tracker persistence,
      // then keep the SSE stream open for visual jobs and Advanced recall activity.
      if (chatMode === "game" && chatMeta.gameSequentialAgents === true) await pendingIllustration;
      if (pendingLocationPin) await pendingLocationPin();
      const pendingBackground = pendingIllustratorBackground ? pendingIllustratorBackground() : null;
      if (pendingIllustration || pendingBackground || pendingAdvancedMemory || pendingRoleplayMedia.length) {
        await Promise.allSettled(
          [pendingIllustration, pendingBackground, pendingAdvancedMemory, ...pendingRoleplayMedia].filter(
            Boolean,
          ) as Promise<void>[],
        );
      }
    } catch (err) {
      if (generationSignal.aborted || isAbortLikeError(err)) {
        logger.info({ chatId: input.chatId }, "[generate] Generation stopped before it finished");
        return;
      }
      // The one server line for a failed generation; the client gets the message over SSE.
      logger.error({ err, chatId: input.chatId }, "[generate] Generation failed");
      // A later error cancels remaining generation work, not an already saved reply's translation.
      translationAfterFailure = true;
      if (!generationSignal.aborted) {
        abortController.abort();
      }
      // A provider that never started replying names the Text generation timeout (#10495).
      const timeoutMessage = errorMessageWithCause(err, chatGenerationTimeoutMs);
      const message =
        timeoutMessage !== errorMessageWithCause(err) ? timeoutMessage : errorWithFallback(err, "Generation failed");
      sendSseEvent(reply, { type: "error", data: message });
    } finally {
      dispatchAutomaticTranslations(translationAfterFailure);
      if (restoredRoleplayInterruption && input.regenerateMessageId) {
        try {
          const reconciled = await chats.reconcileRoleplayInterruption(input.regenerateMessageId);
          if (reconciled.interruptedMessage) {
            const receipt = getRoleplayCommandActivity(parseExtra(reconciled.message?.extra)).find(
              (item) => item.interruption?.targetMessageId === reconciled.interruptedMessage?.id,
            )?.interruption;
            sendSseEvent(reply, {
              type: "roleplay_interrupted_message",
              data: { message: reconciled.interruptedMessage, previousContent: receipt?.originalContent },
            });
          }
        } catch (error) {
          logger.warn(error, "[interrupt] Could not reconcile the selected response after regeneration");
        }
      }
      for (const runKey of customLorebookReadBehindRunKeys) {
        activeCustomLorebookReadBehindRuns.delete(runKey);
      }
      if (conversationGenerationStartedAt != null && !conversationAssistantSaved) {
        clearGenerationInProgress(input.chatId, conversationGenerationStartedAt);
      }
      if (generationSignal.aborted && !clientDisconnected && !generationOutputSettled(reply)) {
        // Stopped from elsewhere (an explicit abort, the room closing) while this stream was still open: say so, so
        // the client ends its generating state and offers Retry instead of waiting for a reply that will not come.
        sendSseEvent(reply, { type: "error", data: "Generation was stopped before it finished." });
      }
      stopSseKeepalive();
      detachCloseListener();
      // Before the release: a client that finds the chat idle reads why in the same answer.
      const failureMessage = generationOutputError(reply);
      if (failureMessage && input.stopId) {
        const failure: GenerationFailure = { stopId: input.stopId, message: failureMessage };
        lastFailures.set(input.chatId, failure);
        setTimeout(() => {
          if (lastFailures.get(input.chatId) === failure) lastFailures.delete(input.chatId);
        }, GENERATION_FAILURE_KEPT_MS).unref?.();
      }
      releaseActiveGeneration();
      releaseActiveAgentRun();
      if (!clientDisconnected && isSseReplyWritable(reply)) {
        endGenerationOutput(reply);
      }
    }
  };

  const runGeneration: GenerationRunner = async (request, output, roomContext) => {
    const input = generateRequestSchema.parse(request);
    const saved = await chats.getById(input.chatId);
    if (!saved) return rejectGenerationOutput(output, 404, { error: "Chat not found" });
    // A closed connection is not a Stop: the held message still runs and is saved for the client to find.
    const spatialTransition = !!input.pendingSpatialTransition;
    // While it waits, Stop ends it and the chat's status reports it as active.
    const held = holdGeneration(input.chatId, input.stopId);
    try {
      let chat: Awaited<ReturnType<typeof waitForChatPackages<NonNullable<typeof saved>>>>;
      let stopKeepalive: (() => void) | undefined;
      try {
        const signal = roomContext?.signal ? AbortSignal.any([roomContext.signal, held.signal]) : held.signal;
        chat = await waitForChatPackages(db, saved, signal, { spatialTransition }, (packages) => {
          startSseReply(output, { "X-Accel-Buffering": "no" });
          sendSseEvent(output, { type: "packages_starting", data: { packages } });
          stopKeepalive ??= startSseKeepalive(output);
        });
        if (stopKeepalive) sendSseEvent(output, { type: "packages_starting", data: { packages: [] } });
      } catch (error) {
        if (!stopKeepalive) throw error;
        return rejectGenerationOutput(output, 503, { error: (error as Error).message });
      } finally {
        stopKeepalive?.();
      }
      // A message that did not wait is the run's own to stop from here, unless a Stop came during the check.
      if (!stopKeepalive && !held.signal.aborted) held.release();
      if (chat === false) return rejectGenerationOutput(output, 499, { error: "Stopped before it started." });
      if (!chat) return rejectGenerationOutput(output, 404, { error: "Chat not found" });
      let policy;
      try {
        policy = resolveRoomGenerationPolicy(
          input.chatId,
          parseExtra(chat.metadata),
          parseJsonField<string[]>(chat.characterIds, []),
          roomContext,
        );
      } catch (error) {
        return rejectGenerationOutput(output, 409, {
          error: (error as Error).message,
          code: "room_generation_required",
        });
      }
      // Built-in model requests made while this reply is prepared rank above everything else;
      // the context drops a level once the reply is written (see local-model-priority.ts).
      return await runWithLocalModelPriority("prepare", () =>
        runWithRoomGeneration(policy, () => executeGeneration(input, output, held)),
      ).catch((error: unknown) => {
        // After a wait the answer is a stream already, so an error before the run's own stream goes there too.
        if (!stopKeepalive || "kind" in output) throw error;
        logger.error(error, "Generation failed after waiting for packages");
        return rejectGenerationOutput(output, 500, { error: errorMessage(error) });
      });
    } finally {
      // Usually released already, once the run is registered and Stop finds it there.
      held.release();
    }
  };

  return runGeneration;
}

/**
 * Aborts the chat's generation and its agent runs, or with `agentsOnly` only the agents' work. A `stopId` that names an
 * earlier generation leaves the running one alone, and stops a request still queued in the chat's Game queue.
 */
export async function stopGeneration(
  { activeGenerations, activeAgentRuns }: Pick<GenerationRegistries, "activeGenerations" | "activeAgentRuns">,
  chatId: string,
  body: { agentsOnly?: boolean; stopId?: unknown },
): Promise<{ aborted: false; reason: string } | { aborted: true; count: number }> {
  // A message still waiting for packages has no run yet.
  const held = stopHeldGenerations(chatId, body.stopId, body.agentsOnly === true);
  const agentRuns = [...(activeAgentRuns.get(chatId) ?? [])];
  const registeredGeneration = activeGenerations.get(chatId);
  const activeGeneration =
    typeof body.stopId === "string" && registeredGeneration?.stopId !== body.stopId ? undefined : registeredGeneration;
  const queuedStop = typeof body.stopId === "string" ? queuedGameTaskStop(chatId, body.stopId) : undefined;
  const targets = [...(activeGeneration ? [activeGeneration] : []), ...agentRuns];
  const abortControllers = Array.from(
    new Set(
      body.agentsOnly === true
        ? [
            ...(activeGeneration?.agentAbortController ? [activeGeneration.agentAbortController] : []),
            ...agentRuns.map((run) => run.agentAbortController ?? run.abortController),
          ]
        : [...targets.map((target) => target.abortController), ...(queuedStop ? [queuedStop] : [])],
    ),
  );
  if (abortControllers.length === 0) {
    if (held > 0) return { aborted: true, count: held };
    return { aborted: false, reason: "No active generation for this chat" };
  }

  logger.info("[abort] Explicit abort requested for %d run(s) in chat: %s", abortControllers.length, chatId);
  for (const controller of abortControllers) controller.abort();

  // An agent tail may overlap a newer reply on the same backend. Its scoped
  // AbortSignal is safe; a backend-wide abort endpoint is not.
  if (body.agentsOnly !== true && activeGeneration?.backendUrl) {
    const abortUrl = activeGeneration.backendUrl;
    logger.info("[abort] Sending abort to backend: %s", abortUrl);
    try {
      await sendLocalAbort(abortUrl);
      logger.info("[abort] Backend abort sent successfully");
    } catch (err) {
      logger.warn(err, "[abort] Backend abort failed");
    }
  }

  // Keep the entry registered until the generation route reaches its
  // identity-checked finally block. Deleting here opens a same-chat race where
  // a replacement request can register before the aborted request has unwound.
  return { aborted: true, count: abortControllers.length + held };
}
