// Chat Settings search: what it can find inside the sections
//
// Section titles come from the sections on screen (they register themselves, see chat-settings-find.tsx), so a
// new section is found with no change here. A section's body is not rendered while it is closed, so the settings
// inside it are listed below by their en.json keys, each as the setting shows it on screen (its visible label, or the
// aria-label of an icon button or group that has none). Adding a setting people look for: add a row here, scoped to
// the modes that show it. A row whose section the open chat does not show is left out of the results.
// scripts/regressions/chat/chat-settings-find checks that every key exists.

export interface ChatSettingsCatalogEntry {
  /** The section's id, or its end after the chat mode: `memory-recall` matches `roleplay-memory-recall`. */
  section: string;
  /** en.json key of the setting's label, exactly as the setting shows it. */
  label: string;
  /** en.json key of the setting's description. */
  description?: string;
  /** en.json key of other words people type for it ("samplers", "max tokens", "stop strings"), found like its label. */
  keywords?: string;
  /** The agent card inside the section that holds the setting: the end of the card's id (`illustrator`). */
  card?: string;
  /** en.json key of that card's title, for the result's path. */
  cardTitle?: string;
  /** en.json key of the switch that shows the setting. While it is off, a jump lands on that switch instead. */
  shownBy?: string;
  /** The chat modes that show it, for a section every mode has (Function Calling, Memory Recall). All when unset. */
  modes?: readonly ChatSettingsMode[];
  /** Shown only while the chat is linked to a Game (true), or only while it is not (false). Either when unset. */
  linkedGame?: boolean;
  /** Left out of Marinara Lite, which never shows it. */
  notInLite?: true;
}

export type ChatSettingsMode = "conversation" | "roleplay" | "game";

// Memory: Off / Simple / Advanced (p2-02). A setting that shows under one of them names that option.
const MEMORY = "chat.memoryMode.label";
const ADVANCED_MEMORY = "chat.memoryMode.advanced";
const SIMPLE_MEMORY = "chat.memoryMode.simple";
const ENABLE_AGENTS = "ui.chat.chatsettingsdrawer.enableAgents";
const TRACKERS_CONTROL = "chat.settings.agents.trackersControl";
const ILLUSTRATOR = "ui.chat.chatsettingsdrawer.illustrator";
const CONVERSATION_ILLUSTRATOR = "ui.chat.chatsettingsdrawer.illustratorSettings";

const STORY_CHOICES = "chat.settings.promptPreset.storyChoices.title";
/**
 * The stock preset's story choices, by the plain labels Story choices shows for them (ChoiceSelectionModal). A custom
 * preset asks its own questions, so these land on Story choices with a note when the preset has no such choice.
 */
const storyChoice = (label: string, keywords?: string): ChatSettingsCatalogEntry => ({
  section: "prompt-preset",
  label,
  keywords,
  card: "story-choices",
  cardTitle: STORY_CHOICES,
  modes: ["roleplay"],
});

export const CHAT_SETTINGS_CATALOG: readonly ChatSettingsCatalogEntry[] = [
  { section: "prompt-preset", label: STORY_CHOICES },
  // p2-03: "length", "reply" and "short" found only Max Output Tokens, which cuts a reply off rather than shortening it.
  storyChoice("chat.setupPage.plain.length", "chat.settings.find.keywords.replyLength"),
  storyChoice("chat.setupPage.plain.role"),
  storyChoice("chat.setupPage.plain.rating", "chat.settings.find.keywords.rating"),
  storyChoice("chat.setupPage.plain.narration"),
  storyChoice("chat.setupPage.plain.pov"),
  storyChoice("chat.setupPage.plain.tense"),
  storyChoice("chat.setupPage.plain.language"),
  { section: "game-prompt", label: "ui.chatSettings.conversationpromptsection.promptSource" },
  { section: "game-prompt", label: "ui.chatSettings.gameextrapromptsection.gmPromptStyle" },
  { section: "game-prompt", label: "ui.chatSettings.gameextrapromptsection.extraInstructions" },
  { section: "game-prompt", label: "ui.chatSettings.gameextrapromptsection.ratingGuidelines" },
  // The generation fields (QC panel Dec 1, #9: "temperature", "samplers", "max tokens" and "stop" found nothing).
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.temperature",
    keywords: "chat.settings.find.keywords.samplers",
  },
  {
    section: "advanced-parameters",
    label: "ui.agents.agenteditor.maxOutputTokens",
    keywords: "chat.settings.find.keywords.maxTokens",
  },
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.topP",
    keywords: "chat.settings.find.keywords.samplers",
  },
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.topK",
    keywords: "chat.settings.find.keywords.samplers",
  },
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.minP",
    keywords: "chat.settings.find.keywords.samplers",
  },
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.frequency",
    keywords: "chat.settings.find.keywords.penalties",
  },
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.presence",
    keywords: "chat.settings.find.keywords.penalties",
  },
  {
    section: "advanced-parameters",
    label: "generationParameters.selfHosted.label",
    keywords: "chat.settings.find.keywords.selfHosted",
  },
  {
    section: "advanced-parameters",
    label: "generationParameters.stopSequences.label",
    keywords: "chat.settings.find.keywords.stop",
  },
  {
    section: "advanced-parameters",
    label: "ui.ui.generationparametersfields.reasoningEffort",
    keywords: "chat.settings.find.keywords.reasoning",
  },
  {
    section: "advanced-parameters",
    label: "ui.chatSettings.advancedparameterssection.limitContextMessages",
    description: "ui.chatSettings.advancedparameterssection.onlySendTheLastNMessagesToTheModel",
    keywords: "chat.settings.find.keywords.context",
  },
  {
    section: "advanced-parameters",
    label: "ui.chatSettings.advancedparameterssection.excludePastReasoning",
    description: "ui.chatSettings.advancedparameterssection.keepStoredThinkingReasoningMetadataOutOfFuturePrompts",
  },
  { section: "advanced-parameters", label: "ui.chatSettings.advancedparameterssection.imageCaptioning" },
  {
    section: "roleplay-persona",
    label: "ui.chat.chatsettingsdrawer.colorPersonaNameInText",
    description: "ui.chat.chatsettingsdrawer.colorPersonaNameInTextDescription",
  },
  {
    section: "roleplay-persona",
    label: "ui.chat.chatsettingsdrawer.sendPersonaPublicFace",
    description: "ui.chat.chatsettingsdrawer.sendPersonaPublicFaceOff",
  },
  {
    section: "roleplay-characters",
    label: "ui.chat.chatsettingsdrawer.colorCharacterNamesInText",
    description: "ui.chat.chatsettingsdrawer.colorCharacterNamesInTextDescription",
  },
  { section: "characters", label: "ui.chat.chatsettingsdrawer.cardTheming" },
  { section: "game-party", label: "ui.chat.chatsettingsdrawer.cardTheming" },
  {
    section: "roleplay-group-chat",
    label: "ui.chat.chatsettingsdrawer.colorDialogues",
    description: "ui.chat.chatsettingsdrawer.colorCharacterDialoguesDifferentlyUsingTheSpecialTagsThe",
  },
  { section: "group-chat", label: "ui.chat.chatsettingsdrawer.addTurnToPrompt" },
  { section: "roleplay-group-chat", label: "ui.chat.chatsettingsdrawer.namePrefixHistory" },
  { section: "roleplay-group-chat", label: "ui.chat.chatsettingsdrawer.othersPublicFaces" },
  { section: "roleplay-group-chat", label: "ui.chat.chatsettingsdrawer.scenarioOverride" },
  {
    section: "scoped-regex",
    label: "chat.settings.regex.usePreset",
  },
  {
    section: "roleplay-background",
    label: "chat.settings.weatherEffect.label",
    description: "chat.settings.weatherEffect.help",
  },
  {
    section: "conversation-connected-chats",
    label: "ui.chat.chatsettingsdrawer.crossChatAwareness",
    description: "ui.chat.chatsettingsdrawer.charactersKnowWhatHappensInTheirOtherChats",
  },
  {
    section: "connected-chats",
    label: "ui.chat.chatsettingsdrawer.linkedRoleplayChoice.outOfCharacter",
    description: "ui.chat.chatsettingsdrawer.linkedRoleplayChoice.outOfCharacterHint",
    modes: ["conversation", "roleplay"],
    linkedGame: false,
  },
  {
    section: "connected-chats",
    label: "ui.chat.chatsettingsdrawer.linkedRoleplayChoice.inStory",
    description: "ui.chat.chatsettingsdrawer.linkedRoleplayChoice.inStoryHint",
    modes: ["conversation", "roleplay"],
    linkedGame: false,
  },
  {
    section: "connected-chats",
    label: "ui.chat.chatsettingsdrawer.linkedRoleplayState.label",
    description: "ui.chat.chatsettingsdrawer.linkedRoleplayState.description",
    modes: ["conversation", "roleplay"],
    linkedGame: false,
  },
  {
    section: "conversation-connected-chats",
    label: "ui.chat.chatsettingsdrawer.linkedTimeTogether.label",
    description: "ui.chat.chatsettingsdrawer.linkedTimeTogether.roleplayDescription",
    linkedGame: false,
  },
  {
    section: "conversation-connected-chats",
    label: "ui.chat.chatsettingsdrawer.linkedTimeTogether.label",
    description: "ui.chat.chatsettingsdrawer.linkedTimeTogether.gameDescription",
    linkedGame: true,
  },
  {
    section: "roleplay-connected-chats",
    label: "ui.chat.chatsettingsdrawer.allowCharacterDms",
    description: "roleplay.commands.dm.shortcutDescription",
  },
  {
    section: "connected-chats",
    label: "ui.chat.chatsettingsdrawer.allowNoodleReferences",
    description: "ui.chat.chatsettingsdrawer.timelineRefreshesMayIncludeRecentMessagesFromThisChat",
  },
  {
    section: "connected-chats",
    label: "ui.chat.chatsettingsdrawer.allowSlurpActivity",
    description: "ui.chat.chatsettingsdrawer.allowSlurpActivityDescription",
  },
  {
    section: "memory-recall",
    label: MEMORY,
    description: "chat.memoryMode.simpleDescription",
    keywords: "chat.settings.find.keywords.memory",
    modes: ["conversation"],
  },
  {
    section: "memory-recall",
    label: MEMORY,
    description: "chat.memoryMode.advancedDescription",
    keywords: "chat.settings.find.keywords.memoryAdvanced",
    modes: ["roleplay", "game"],
  },
  {
    section: "memory-recall",
    label: "chat.memoryRecall.wholeChat.label",
    description: "chat.memoryRecall.wholeChat.description",
    shownBy: SIMPLE_MEMORY,
  },
  {
    section: "roleplay-memory-recall",
    label: "chat.advancedMemory.characterRecollections",
    description: "chat.advancedMemory.characterRecollectionsHelp",
    shownBy: ADVANCED_MEMORY,
  },
  {
    section: "memory-recall",
    label: "chat.advancedMemory.decisionEnabled",
    description: "chat.advancedMemory.decisionDescription",
    shownBy: ADVANCED_MEMORY,
    modes: ["roleplay", "game"],
  },
  {
    section: "roleplay-memory-recall",
    label: "chat.advancedMemory.autoMessageVisibility",
    description: "chat.advancedMemory.autoMessageVisibilityHelp",
    shownBy: ADVANCED_MEMORY,
  },
  {
    section: "memory-recall",
    label: "chat.advancedMemory.initialModel",
    shownBy: ADVANCED_MEMORY,
    modes: ["roleplay", "game"],
  },
  {
    section: "function-calling",
    label: "ui.chatSettings.functioncallingsection.enableToolUse",
    description: "ui.chatSettings.functioncallingsection.allowAiToCallFunctionsDiceRollsGameState",
  },
  {
    section: "function-calling",
    label: "ui.chatSettings.functioncallingsection.forceToCallTool",
    description: "ui.chatSettings.functioncallingsection.forceToCallToolDescription",
    shownBy: "ui.chatSettings.functioncallingsection.enableToolUse",
  },
  {
    section: "function-calling",
    label: "chat.settings.tools.oneRequestDice",
    description: "chat.settings.tools.oneRequestDiceHelp",
    modes: ["game"],
  },
  {
    section: "function-calling",
    label: "chat.settings.tools.dicePool",
    description: "chat.settings.tools.dicePoolHelp",
    shownBy: "chat.settings.tools.oneRequestDice",
    modes: ["game"],
  },
  {
    section: "function-calling",
    label: "chat.settings.tools.diceOutcomeNarration",
    description: "chat.settings.tools.diceOutcomeNarrationHelp",
    modes: ["game"],
  },
  {
    section: "function-calling",
    label: "chat.settings.tools.loreSearch",
    description: "chat.settings.tools.loreSearchHelp",
    modes: ["game"],
  },
  {
    section: "translation",
    label: "ui.chatSettings.translationsection.modelLanguage",
    description: "ui.chatSettings.translationsection.yourOutgoingMessagesAreTranslatedIntoThisLanguage",
  },
  {
    section: "translation",
    label: "ui.chatSettings.translationsection.myLanguage",
    description: "ui.chatSettings.translationsection.incomingModelResponsesAreTranslatedIntoThisLanguage",
  },
  {
    section: "translation",
    label: "ui.chatSettings.translationsection.autoTranslateResponses",
    description: "ui.chatSettings.translationsection.automaticallyTranslateAiResponsesAfterGeneration",
  },
  {
    section: "translation",
    label: "ui.chatSettings.translationsection.translateMyMessages",
    description: "ui.chatSettings.translationsection.translateYourMessagesToTheTargetLanguageBeforeSending",
  },
  {
    section: "translation",
    label: "ui.chatSettings.translationsection.showDraftTranslateButton",
    description: "ui.chatSettings.translationsection.addATranslateButtonBesideSendSoYouCan",
  },
  {
    section: "translation",
    label: "ui.chatSettings.translationsection.showOnlyTranslation",
    description: "ui.chatSettings.translationsection.onceAMessageIsTranslatedShowJustTheTranslation",
  },
  { section: "translation", label: "ui.chatSettings.translationsection.outgoingMessagePrompt" },
  { section: "translation", label: "ui.chatSettings.translationsection.incomingResponsePrompt" },
  {
    section: "impersonate",
    label: "ui.chatSettings.impersonatesection.skipAgents",
    description: "ui.chatSettings.impersonatesection.suppressTrackersRoutersAndOtherAgentWork",
  },
  {
    section: "impersonate",
    label: "ui.chatSettings.impersonatesection.sendPublicFaces",
    description: "ui.chatSettings.impersonatesection.sendPublicFacesDescription",
  },
  {
    section: "impersonate",
    label: "ui.chatSettings.impersonatesection.useCyoaAsDirection",
    description: "ui.chatSettings.impersonatesection.treatChoicesAsImpersonateGuidance",
  },
  { section: "combat-style", label: "ui.chatSettings.combatstylesection.battleSystem" },
  { section: "combat-style", label: "ui.chatSettings.combatstylesection.turnOrder" },
  { section: "combat-style", label: "ui.chatSettings.combatstylesection.narration" },
  {
    section: "conversation-autonomous-messaging",
    label: "ui.chat.chatsettingsdrawer.autonomousMessages",
    description: "ui.chat.chatsettingsdrawer.charactersMessageYouWhenYouReInactiveEvenWithout",
  },
  {
    section: "conversation-autonomous-messaging",
    label: "ui.chat.chatsettingsdrawer.chatCheckInCap",
    shownBy: "ui.chat.chatsettingsdrawer.autonomousMessages",
  },
  {
    section: "conversation-autonomous-messaging",
    label: "ui.chat.chatsettingsdrawer.characterExchanges",
    description: "ui.chat.chatsettingsdrawer.charactersChatWithEachOtherInGroupChats",
  },
  {
    section: "conversation-autonomous-messaging",
    label: "ui.chat.chatsettingsdrawer.schedules",
    description: "ui.chat.chatsettingsdrawer.optionalCharacterRoutinesForAvailabilityAndDelays",
  },
  {
    section: "conversation-automatic-summarization",
    label: "ui.chat.chatsettingsdrawer.semanticSummaryRetrieval",
    description: "ui.chat.chatsettingsdrawer.keepRecentSummariesInContextAndRetrieveOnlyRelevantOlder",
    notInLite: true,
  },
  { section: "conversation-automatic-summarization", label: "ui.chat.summarypopover.summaryConnection_febe5c4" },
  { section: "conversation-automatic-summarization", label: "ui.chat.chatsettingsdrawer.dayRolloverHour" },
  // Agents: the switch first, then the cards and the settings inside them.
  { section: "roleplay-agents", label: ENABLE_AGENTS },
  { section: "game-agents", label: ENABLE_AGENTS },
  {
    section: "game-agents",
    label: "chat.settings.game.sequentialTasks",
    description: "chat.settings.game.sequentialTasksHelp",
  },
  {
    section: "game-agents",
    label: "ui.chat.chatsettingsdrawer.gameSessionKeeper",
    description: "ui.chat.chatsettingsdrawer.gameModeRunsThisAfterASessionEndsWith",
  },
  {
    section: "game-agents",
    label: ILLUSTRATOR,
    description: "ui.chat.chatsettingsdrawer.autoGenerateSceneIllustrationsNpcPortraitsAndLocationBackgrounds",
  },
  {
    section: "game-agents",
    label: "ui.chat.chatsettingsdrawer.automaticVisuals",
    description: "ui.chat.chatsettingsdrawer.letGameModeAutomaticallyRequestBackgroundsNpcPortraitsAnd",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: "ui.chat.chatsettingsdrawer.gameIllustrator",
  },
  {
    section: "game-agents",
    label: "ui.chat.chatsettingsdrawer.useCampaignArtStyle",
    description: "ui.chat.chatsettingsdrawer.addThisGameSSetupGeneratedArtDirectionAs",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: "ui.chat.chatsettingsdrawer.gameIllustrator",
  },
  {
    section: "game-agents",
    label: "ui.chat.agentaddsetupfields.attachCardAppearance",
    description: "ui.chat.chatsettingsdrawer.appendMatchedCharacterAppearanceDetailsToTheFinalScene",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: "ui.chat.chatsettingsdrawer.gameIllustrator",
  },
  {
    section: "game-agents",
    label: "ui.chat.agentaddsetupfields.sendAvatarReferences",
    description: "ui.chat.chatsettingsdrawer.sendMatchingCharacterAndPersonaAvatarsOrSpritesAs",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: "ui.chat.chatsettingsdrawer.gameIllustrator",
  },
  {
    section: "game-agents",
    label: "ui.chat.chatsettingsdrawer.enableSceneVideos",
    description: "ui.chat.chatsettingsdrawer.showSceneVideoControlsAndAllowManualVideoGeneration",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
  },
  // The Tracker panel switch (also the dice in Chat settings' header and the Trackers Quick switch), H1.
  {
    section: "roleplay-agents",
    label: "ui.panels.trackerpanelappearancedrawer.trackerPanel",
    description: "chat.settings.trackerPanelHelp",
    keywords: "chat.settings.find.keywords.trackerPanel",
    card: "trackers-control",
    cardTitle: TRACKERS_CONTROL,
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: TRACKERS_CONTROL,
    description: "chat.settings.agents.trackersControlHelp",
    card: "trackers-control",
  },
  {
    section: "roleplay-agents",
    label: "chat.settings.agents.attachSummaries",
    description: "chat.settings.agents.attachSummariesHelp",
    card: "trackers-control",
    cardTitle: TRACKERS_CONTROL,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.chatsettingsdrawer.attachLorebooksToTrackers",
    description: "ui.chat.chatsettingsdrawer.attachLorebooksToTrackersDescription",
    card: "trackers-control",
    cardTitle: TRACKERS_CONTROL,
    shownBy: ENABLE_AGENTS,
  },
  { section: "roleplay-agents", label: ILLUSTRATOR, card: "illustrator", shownBy: ENABLE_AGENTS },
  // The Illustrator card's switches (QC Dec 8 p10-08: "Attach Card" found nothing).
  {
    section: "roleplay-agents",
    label: "ui.chat.agentaddsetupfields.attachCardAppearance",
    description: "ui.chat.agentaddsetupfields.appendMatchedCharacterAppearanceLinesToImagePromptsUsing",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.agentaddsetupfields.sendAvatarReferences",
    description: "ui.chat.agentaddsetupfields.sendMatchingCharacterAndPersonaAvatarsOrSpritesAs",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.chatsettingsdrawer.generateSceneBackgrounds",
    description: "ui.chat.chatsettingsdrawer.whenTheStoryEntersANewLocationLetIllustrator",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.chatsettingsdrawer.weatherVersionsOfBackgrounds",
    description: "ui.chat.chatsettingsdrawer.weatherVersionsOfBackgroundsHelp",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.chatsettingsdrawer.timeVersionsOfBackgrounds",
    description: "ui.chat.chatsettingsdrawer.timeVersionsOfBackgroundsHelp",
    card: "illustrator",
    cardTitle: ILLUSTRATOR,
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.agents.agenteditor.secretPlot",
    description: "ui.chat.chatsettingsdrawer.maintainAHiddenLongTermArcForThisRoleplay",
    card: "director",
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.agents.agenteditor.bannedWords",
    card: "prose-guardian",
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.knowledgeagentsettingscard.searchFilesByPage",
    description: "ui.chat.knowledgeagentsettingscard.searchFilesByPageHint",
    card: "knowledge-retrieval",
    cardTitle: "ui.agents.agenteditor.knowledgeRetrieval",
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.expressionsetupfields.expressionAvatars",
    description: "ui.chat.expressionsetupfields.replaceMessageAvatarsWithTheSelectedExpressionSprite",
    card: "expression",
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "ui.chat.expressionSprites.onlyActive",
    description: "ui.chat.expressionSprites.onlyActiveDescription",
    card: "expression",
    shownBy: ENABLE_AGENTS,
  },
  {
    section: "roleplay-agents",
    label: "roleplay.commands.title",
    description: "roleplay.commands.description",
  },
  // Each command by name (QC panel 8, p7-12: "whisper", "interruptions", "html artifacts" and "personal notes" found
  // nothing). They show once Commands is on.
  ...(["whisper", "interrupt", "html", "notes"] as const).map((command): ChatSettingsCatalogEntry => ({
    section: "roleplay-agents",
    label: `roleplay.commands.${command}.label`,
    description: `roleplay.commands.${command}.description`,
    card: "roleplay-commands",
    cardTitle: "roleplay.commands.title",
    shownBy: "roleplay.commands.title",
    modes: ["roleplay"],
  })),
  {
    section: "conversation-agents",
    label: "ui.chat.chatsettingsdrawer.commands",
    description: "ui.chat.chatsettingsdrawer.allowModelsToInteractWithYouThroughInstalledCommands",
    card: "conversation-commands",
  },
  {
    section: "conversation-agents",
    label: CONVERSATION_ILLUSTRATOR,
    description: "ui.chat.chatsettingsdrawer.configureIllustratorSSelfieCommandImageConnectionPromptModel",
    card: "illustrator",
  },
  {
    section: "conversation-agents",
    label: "ui.chat.chatsettingsdrawer.generatedSelfies",
    description: "ui.chat.chatsettingsdrawer.enableIllustratorSSelfiesCommandForThisConversation",
    card: "illustrator",
    cardTitle: CONVERSATION_ILLUSTRATOR,
  },
  {
    section: "conversation-agents",
    label: "ui.chat.chatsettingsdrawer.generatedVideos",
    description: "ui.chat.chatsettingsdrawer.generatedVideosConversationHelp",
    card: "illustrator",
    cardTitle: CONVERSATION_ILLUSTRATOR,
  },
  {
    section: "conversation-agents",
    label: "ui.chat.chatsettingsdrawer.longTermMemory",
    description: "ui.chat.chatsettingsdrawer.enableLongTermMemoryForThisConversation",
  },
  // QC panel 6, p2-04: "export" found only the Docs page; Search and Find a setting land on the Export button.
  { section: "chat-branches", label: "chat.branches.exportChat", description: "chat.branches.exportChatTitle" },
];

/** A section registered by its id; `help` is its help tip. */
export interface ChatSettingsFindSection {
  id: string;
  title: string;
  help?: string;
}

export interface ChatSettingsFindResult {
  /** Unique within one search. */
  key: string;
  sectionId: string;
  /** The section's title for a section, the setting's label for a setting. */
  label: string;
  /** Where it is: the section, then the card. Empty for a section. */
  path: string[];
  /** For a setting: what the jump looks for inside the section. */
  setting?: { label: string; card?: string; shownBy?: string };
}

/**
 * Chat setup is not a section: its picker shows at the top of Edit. Find a setting offers it by name and by the words
 * people use for it (QC panel 8, p8-03: "chat setup" found nothing), and picking it opens Edit at the picker.
 */
export const CHAT_SETUP_FIND_ID = "edit:chat-setup";

export function catalogSectionMatches(sectionId: string, catalogSection: string): boolean {
  return sectionId === catalogSection || sectionId.endsWith(`-${catalogSection}`);
}

function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const MAX_RESULTS = 20;

/**
 * Sections and settings whose words contain every word of the query, best first: a label that starts with the
 * query, then a label holding every word, then a match in the section, the card or a description.
 */
export function searchChatSettings(
  query: string,
  sections: readonly ChatSettingsFindSection[],
  localize: (key: string) => string,
  /** The open chat's mode, whether it is linked to a Game, and whether this is Marinara Lite: rows they never show are left out. */
  options: { mode?: ChatSettingsMode; linkedGame?: boolean; lite?: boolean; chatSetup?: boolean } = {},
  catalog: readonly ChatSettingsCatalogEntry[] = CHAT_SETTINGS_CATALOG,
): ChatSettingsFindResult[] {
  const wanted = normalize(query);
  if (!wanted) return [];
  const words = wanted.split(" ");
  const scored: Array<{ result: ChatSettingsFindResult; score: number; order: number }> = [];
  const consider = (result: ChatSettingsFindResult, label: string, rest: string[]) => {
    const name = normalize(label);
    const all = [name, ...rest.map(normalize)].join(" ");
    if (!words.every((word) => all.includes(word))) return;
    const score = name.startsWith(wanted) ? 0 : words.every((word) => name.includes(word)) ? 1 : 2;
    scored.push({ result, score, order: scored.length });
  };
  // First among equals: what it matched was said for it ("reuse"), not a word inside some section's help.
  if (options.chatSetup) {
    const label = localize("chat.settingsProfile.label");
    const where = localize("chat.settingsProfile.builder.edit");
    consider(
      { key: CHAT_SETUP_FIND_ID, sectionId: CHAT_SETUP_FIND_ID, label, path: [where], setting: { label } },
      label,
      [localize("chat.settings.find.keywords.chatSetup")],
    );
  }
  for (const section of sections) {
    consider({ key: section.id, sectionId: section.id, label: section.title, path: [] }, section.title, [
      section.help ?? "",
    ]);
    catalog.forEach((entry, index) => {
      if (!catalogSectionMatches(section.id, entry.section)) return;
      if (entry.modes && options.mode && !entry.modes.includes(options.mode)) return;
      if (entry.linkedGame !== undefined && entry.linkedGame !== (options.linkedGame ?? false)) return;
      if (entry.notInLite && options.lite) return;
      const label = localize(entry.label);
      const cardTitle = entry.cardTitle ? localize(entry.cardTitle) : null;
      consider(
        {
          key: `${section.id}:${index}`,
          sectionId: section.id,
          label,
          path: cardTitle ? [section.title, cardTitle] : [section.title],
          setting: {
            label,
            card: entry.card,
            shownBy: entry.shownBy ? localize(entry.shownBy) : undefined,
          },
        },
        label,
        [
          section.title,
          cardTitle ?? "",
          entry.description ? localize(entry.description) : "",
          entry.keywords ? localize(entry.keywords) : "",
        ],
      );
    });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, MAX_RESULTS)
    .map((entry) => entry.result);
}

/** The sections each chat mode showed last time, kept so Ctrl+K can search them while Chat settings is closed. */
export const CHAT_SETTINGS_KNOWN_SECTIONS_KEY = "marinara:chat-settings-known-sections:v1";

export function readStoredKnownChatSettingsSections(): Record<string, ChatSettingsFindSection[]> {
  try {
    if (typeof localStorage === "undefined") return {};
    const parsed = JSON.parse(localStorage.getItem(CHAT_SETTINGS_KNOWN_SECTIONS_KEY) ?? "{}") as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ChatSettingsFindSection[]>) : {};
  } catch {
    return {};
  }
}
