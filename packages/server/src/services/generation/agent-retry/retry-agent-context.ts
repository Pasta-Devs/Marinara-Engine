// Retry Agents (#10605): the agent context a retry runs with, read from the chat as it stood at the retried reply.
import { normalizePromptTimeZone, resolveConversationTimeZone } from "../../conversation/timezone.js";
import { logger } from "../../../lib/logger.js";
import {
  customAgentHasCapability,
  resolveMacros,
  resolveGameSetupArtStylePrompt,
  type AgentContext,
  type ChatMode,
  type WrapFormat,
  activeWardrobeOutfitTags,
  activeWardrobeSpriteLink,
  wardrobeLinkedSpriteFolderIds,
  wardrobeOutfitChoices,
  activeWardrobeOutfitText,
  musicPackageSourceId,
  isPackageMusicProvider,
  isBuiltInMusicPlayerSource,
  type MusicPlayerSource,
  isNarratorMessage,
  messageSpeakerId,
} from "@marinara-engine/shared";
import { listCharacterSprites } from "../../game/sprite.service.js";
import { DATA_DIR } from "../../../utils/data-dir.js";
import { dataPath } from "../../../platform/data-layout.js";
import { listFolderSync, pathExists } from "../../../platform/files.js";
import { extname } from "../../../utils/posix-path.js";
import type { ResolvedAgent } from "../../agents/agent-pipeline.js";
import {
  normalizeAgentContextSize,
  normalizeAuthorNotesDepth,
  resolveAgentResultType,
} from "../../agents/agent-executor.js";
import { normalizeNameAliases } from "@marinara-engine/shared";
import { buildSpotifyDjConstraints } from "../../spotify/spotify-dj-constraints.js";
import {
  buildPromptMacroContext,
  normalizeChatMacroVariables,
  resolveCharacterMacroData,
  resolvePromptIdleDuration,
  resolvePromptMessageMacros,
} from "../../prompt/index.js";
import { cardPromptText } from "../../prompt/card-text.js";
import { getAssetManifest } from "../../game/asset-manifest.service.js";
import { readBackgroundMeta } from "../../background-library-meta.js";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { loadPriorBeholderState } from "../../agents/beholder-state.js";
import { configuredPersonaStatBars, personaTrackingNotes } from "../../agents/persona-stat-bars.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../../chat-user-identity.js";
import { createChatsStorage } from "../../storage/chats.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import { resolveIllustratorVideoOffer } from "../../video/roleplay-illustrator-clips.js";
import { createCharacterGalleryStorage } from "../../storage/character-gallery.storage.js";
import {
  backgroundAgentGalleryOwners,
  backgroundAgentHandleFor,
  buildBackgroundAgentCandidates,
  loadGalleryBackgroundAgentCandidates,
} from "../background-agent-candidates.js";
import { createPersonaGalleryStorage } from "../../storage/persona-gallery.storage.js";
import { minContextLimit, normalizeMaxContext } from "../generation-parameters.js";
import { injectMemoryRecallContext } from "../memory-recall-context.js";
import { buildCommittedTrackerSections } from "../committed-tracker-context.js";
import { loadShownTrackers } from "../shown-trackers.js";
import {
  loadCharacterTrackerFieldsOff,
  loadPersonaStatsFieldSettings,
  omitPersonaStatsFieldsFromAgentContext,
  omitCharacterTrackerFieldsFromAgentContext,
  resolveLivePromptPools,
} from "../../agents/agent-tracker-context.js";
import {
  isMemoryRecallVectorizerAvailable,
  resolveMemoryRecallEmbeddingSource,
} from "../../memory-recall-embedding.js";
import { createGameStateStorage } from "../../storage/game-state.storage.js";
import { loadCharacterPromptInfo, normalizeCharacterRpgStats } from "../character-prompt-context.js";
import { loadTrackerChatCards } from "../agent-result-effects/index.js";
import { createLorebooksStorage } from "../../storage/lorebooks.storage.js";
import { normalizeGenerationReplay } from "../../../routes/generate/generation-replay.js";
import { createAgentLorebookTriggerResolver } from "../agent-lorebook-triggers.js";
import {
  normalizeStoredLorebookGenerationTriggers,
  resolveLorebookGenerationTriggers,
  resolveLorebookTokenBudget,
} from "../lorebook-generation-runtime.js";
import type { Lorebook, LorebookEntry } from "@marinara-engine/shared";
import type { GameStateForScanning } from "../../lorebook/keyword-scanner.js";
import { filterRelevantLorebooks } from "../../lorebook/index.js";
import {
  inlineProviderScanContent,
  storedContentForTextlessScanEntries,
} from "../../lorebook/lorebook-scan-compaction.js";
import {
  agentCurrentLocationFromProjection,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../../spatial-context/projection.js";
import {
  collectLatestTrackerCharacterHistory,
  parseExtra,
  parseGameStateRow,
  resolveActiveCharacterIds,
  resolveCharacterNameMap,
  resolveGroupGenerationMode,
  resolveRoleplayChatSummaryForPrompt,
  resolveVisibleGameStateAnchor,
  resolveKnowledgeSourceLorebookIds,
} from "../../../routes/generate/generate-route-utils.js";
import { shouldAttachSummariesToAgents } from "../roleplay-summary-retrieval.js";
import { roleplayAgentsSeeWhispers, roleplayAgentText } from "../roleplay-commands.js";
import {
  getLorebookKeeperSettings,
  loadLorebookKeeperExistingEntries,
  resolveLorebookKeeperTarget,
} from "../../../routes/generate/lorebook-keeper-utils.js";
import { resolveLorebookScopeExclusions } from "../../lorebook/game-lorebook-scope.js";
import {
  buildAvailableSpriteCharacter,
  playerTurnAwaitsExpression,
  normalizeSpriteDisplayModes,
} from "../../../routes/generate/expression-agent-utils.js";
import { illustratorBackgroundGenerationEnabled } from "../illustrator-background-generation.js";
import { resolveCustomWritableLorebookIds } from "../agent-prompt-runtime.js";
import { musicAgentUsesSource } from "../agent-resolution.js";
import { buildRetryAgentPersona } from "../identity-context-runtime.js";
import { parseJsonRecord } from "../../../utils/large-json.js";
import {
  type PersonaContext,
  isBuiltInAgentType,
  parseJsonIfString,
  isChatAgentsEnabled,
  resolveActiveRetryAgentTypes,
} from "./retry-agent-resolution.js";
import { addPictureDescribedBackgrounds } from "../background-picture-ranking.js";

function getGameImageStylePrompt(chat: any, chatMeta: Record<string, unknown>): string {
  if (((chat as any).mode ?? "conversation") !== "game") return "";
  const setupConfig = parseJsonRecord(chatMeta.gameSetupConfig);
  return resolveGameSetupArtStylePrompt(setupConfig);
}

export async function resolvePersonaContext(
  chars: ReturnType<typeof createCharactersStorage>,
  chat: any,
): Promise<PersonaContext> {
  let personaName = "User";
  let personaId: string | null = null;
  let identityId: string | null = null;
  let identitySource: "persona" | "character" | null = null;
  let personaDescription = "";
  let personaFields: PersonaContext["personaFields"] = {};
  let personaStats: any = null;
  let rpgStats: any = null;
  let imageAppearanceOverride = "";
  let imageNegativeTags = "";

  const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
  const persona = await resolveChatUserIdentity(chars, {
    id: chat.id,
    personaId: chat.personaId,
    personaCharacterId: chat.personaCharacterId,
    mode: chatMode,
  });

  if (!persona) {
    return {
      personaId,
      identityId,
      identitySource,
      personaName,
      personaDescription,
      personaFields,
      personaStats,
      rpgStats,
      imageAppearanceOverride,
      imageNegativeTags,
    };
  }

  identityId = persona.id as string;
  identitySource = persona.source;
  personaId = persona.source === "persona" ? (persona.id as string) : null;
  personaName = persona.name;
  personaDescription = cardPromptText(persona.description);
  const personaAvatarPath = typeof persona.avatarPath === "string" ? persona.avatarPath : null;
  imageAppearanceOverride = persona.imageAppearanceOverride ?? "";
  imageNegativeTags = persona.imageNegativeTags ?? "";
  personaFields = personaPromptFields(persona);

  if (persona.personaStats) {
    try {
      const parsed = parseJsonIfString<any>(persona.personaStats);
      if (parsed?.enabled) personaStats = parsed;
      if (parsed?.rpgStats?.enabled) rpgStats = parsed.rpgStats;
    } catch {
      // Ignore malformed JSON in legacy rows.
    }
  }

  return {
    personaId,
    identityId,
    identitySource,
    personaName,
    personaDescription,
    personaFields,
    personaAvatarPath,
    personaStats,
    customFields: persona.customFields,
    rpgStats,
    imageAppearanceOverride,
    imageNegativeTags,
    wardrobeOutfitTags: persona.wardrobeOutfitTags,
    wardrobeSpriteLink: persona.wardrobeSpriteLink,
    wardrobeSpriteFolderIds: persona.wardrobeSpriteFolderIds,
    wardrobeChoices: persona.wardrobeChoices,
    nameAliases: persona.nameAliases ?? [],
  };
}

function musicPlayerSourceFromMusicSettings(settings: Record<string, unknown>): MusicPlayerSource {
  const raw = settings.musicPlayerSource ?? settings.musicProvider;
  if (isBuiltInMusicPlayerSource(raw)) return raw;
  const packageId = musicPackageSourceId(raw);
  if (packageId) return `package:${packageId}`;
  return isPackageMusicProvider(raw) ? `package:${raw}` : "spotify";
}

export function resolveRetryAgentContextPolicy(resolvedAgents: readonly ResolvedAgent[]): {
  contextSize: number;
  customAgentVectorAccessEnabled: boolean;
  musicPlayerSource: MusicPlayerSource | null;
} {
  const contextSize =
    resolvedAgents.length > 0
      ? Math.max(...resolvedAgents.map((agent) => normalizeAgentContextSize(agent.settings.contextSize)))
      : normalizeAgentContextSize(undefined);
  const customAgentVectorAccessEnabled = resolvedAgents.some((agent) =>
    customAgentHasCapability(agent.settings, "access_vectors"),
  );
  const musicAgent = resolvedAgents.find((agent) => agent.type === "spotify" || agent.type === "youtube");
  const musicSettings = musicAgent?.settings ?? {};
  const musicPlayerSource = musicAgent
    ? musicAgent.type === "youtube" || musicAgentUsesSource(musicSettings, "youtube")
      ? "youtube"
      : musicAgentUsesSource(musicSettings, "custom")
        ? "custom"
        : musicPlayerSourceFromMusicSettings(musicSettings)
    : null;
  return { contextSize, customAgentVectorAccessEnabled, musicPlayerSource };
}

export function resolveLorebookKeeperRetryAnchor(target: { id: string; activeSwipeIndex?: number | null }): {
  messageId: string;
  swipeIndex: number;
} {
  return { messageId: target.id, swipeIndex: target.activeSwipeIndex ?? 0 };
}

export function resolveRetryLorebookGenerationTriggers(
  messages: Array<{ id: string; role?: unknown; content?: string }>,
  target: { id: string; extra?: unknown; activeSwipeIndex?: number | null } | null | undefined,
  chatMode: string,
): string[] {
  const targetExtra = parseExtra(target?.extra);
  const saved = normalizeStoredLorebookGenerationTriggers(targetExtra.lorebookGenerationTriggers, chatMode);
  if (saved) return saved;
  const targetIndex = target ? messages.findIndex((message) => message.id === target.id) : messages.length;
  const previous = messages
    .slice(0, targetIndex < 0 ? messages.length : targetIndex)
    .filter((message) => message.role === "user" || message.role === "assistant")
    .at(-1);
  const replay = normalizeGenerationReplay(targetExtra.generationReplay);
  return resolveLorebookGenerationTriggers(
    {
      ...replay,
      userMessage: replay?.userMessage ?? (previous?.role === "user" ? previous.content : null),
      regenerateMessageId: target && (target.activeSwipeIndex ?? 0) > 0 ? target.id : null,
    },
    chatMode,
  );
}

export type RetryAgentPhaseToolInputs = {
  requestBody: Record<string, unknown>;
  promptCharacterIds: string[];
  agentContext: AgentContext;
};

type RetryTargetMessage = Parameters<typeof messageSpeakerId>[0];

function resolveRetryTargetCharacterId(
  activeCharacterIds: string[],
  selectedTargetMessage: RetryTargetMessage | null | undefined,
): string | null {
  const speakerId = selectedTargetMessage?.role === "assistant" ? messageSpeakerId(selectedTargetMessage) : null;
  return speakerId && activeCharacterIds.includes(speakerId) ? speakerId : null;
}

/**
 * {{idle_duration}} as the retried turn read it (#10885): a normal turn counts from the activity before the user
 * message that started it. A reply saved with a typed message's triggers counts from before the newest user message
 * ahead of it, past the earlier group replies of its turn; any other reply counts from before itself, and from before
 * a user message right ahead of it.
 * ponytail: replies keep no turn id, so a group turn with no typed message (autonomous, Continue, guided) still
 * counts from its own earlier replies; save the turn id on each reply to bound those too.
 */
function resolveRetryIdleDuration(
  messages: any[],
  reply: { id?: unknown; extra?: unknown } | null | undefined,
): string {
  const replyIndex = reply ? messages.findIndex((message) => message.id === reply.id) : -1;
  const beforeReply = replyIndex >= 0 ? messages.slice(0, replyIndex) : messages;
  const extra = parseExtra(reply?.extra);
  const typedTurn =
    Array.isArray(extra.lorebookGenerationTriggers) &&
    extra.lorebookGenerationTriggers.includes("chat") &&
    !normalizeGenerationReplay(extra.generationReplay)?.generationGuide;
  const turnIndex = typedTurn
    ? beforeReply.map((message) => message.role).lastIndexOf("user")
    : beforeReply.at(-1)?.role === "user"
      ? beforeReply.length - 1
      : -1;
  return resolvePromptIdleDuration(turnIndex >= 0 ? beforeReply.slice(0, turnIndex) : beforeReply);
}

export function resolveRetryAgentPhaseToolInputs(args: {
  requestBody: Record<string, unknown>;
  agentContext: AgentContext;
  preGenerationAgentContext: AgentContext | null;
  selectedTargetMessage: RetryTargetMessage | null | undefined;
}): {
  default: RetryAgentPhaseToolInputs;
  preGeneration: RetryAgentPhaseToolInputs | null;
} {
  const resolveForContext = (agentContext: AgentContext): RetryAgentPhaseToolInputs => {
    const activeCharacterIds = agentContext.characters.map((character) => character.id);
    const targetCharacterId = resolveRetryTargetCharacterId(activeCharacterIds, args.selectedTargetMessage);
    const requestBody = { ...args.requestBody };
    if (targetCharacterId) {
      requestBody.forCharacterId = targetCharacterId;
    } else {
      delete requestBody.forCharacterId;
    }
    return {
      agentContext,
      requestBody,
      promptCharacterIds: targetCharacterId ? [targetCharacterId] : activeCharacterIds,
    };
  };
  return {
    default: resolveForContext(args.agentContext),
    preGeneration: args.preGenerationAgentContext ? resolveForContext(args.preGenerationAgentContext) : null,
  };
}

export async function buildRetryAgentContext(args: {
  selectedTargetMessage: RetryTargetMessage | null | undefined;
  signal: AbortSignal;
  lorebookGenerationTriggers: string[];
  cyoaAgentWillRun: boolean;
  /** The player's direction for a Guided CYOA re-roll; read only when the CYOA agent runs. */
  cyoaGuidance?: string;
  chatId: string;
  /** Prose Beholder should read instead of the chat, when the operator typed a correction. */
  beholderDirective?: string;
  /** Set when the retry targets a specific earlier message rather than the latest turn. */
  historicalAnchorId?: string | null;
  db: Parameters<typeof buildPromptMacroContext>[0]["db"];
  chat: any;
  chatMeta: Record<string, unknown>;
  currentBackground: string | null;
  recentMessages: any[];
  /** `lastAssistant` and what follows it stay in the agents' history: a backfill step or a manual illustration. */
  keepReplyInHistory?: boolean;
  resolvedAgents: ResolvedAgent[];
  lastAssistant: any;
  chars: ReturnType<typeof createCharactersStorage>;
  personaContext: PersonaContext;
  gameStateStore: ReturnType<typeof createGameStateStorage>;
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  streaming: boolean;
  wrapFormat: WrapFormat;
  forceIllustratorBackgroundGeneration: boolean;
  /** Snapshot button (#4682): tell retried custom image agents the user explicitly requested an image. */
  forceCustomImageGeneration: boolean;
  /** Draw a picture only: no clip is offered or made (the caller animates the picture itself). */
  illustratorStillOnly?: boolean;
  /**
   * When retrying agents for a specific assistant message (e.g. refreshing cached prompt injections),
   * use the game-state snapshot committed for that message+swipe — not the latest chat snapshot.
   */
  historicalGameStateAnchor?: { messageId: string; swipeIndex: number } | null;
  /** When false, do not fall back to the current latest snapshot if no historical anchor exists. */
  useLatestGameStateFallback?: boolean;
  /** Read the map's location as of this message, not as of the message the state belongs to (a backfill's step). */
  spatialThroughMessageId?: string;
}) {
  const {
    cyoaAgentWillRun,
    chatId,
    db,
    chat,
    chatMeta,
    currentBackground,
    recentMessages,
    resolvedAgents,
    lastAssistant,
    chars,
    personaContext,
    gameStateStore,
    lorebooksStore,
    streaming,
    wrapFormat,
    forceIllustratorBackgroundGeneration,
    forceCustomImageGeneration,
    historicalGameStateAnchor,
    useLatestGameStateFallback = true,
  } = args;
  const resolvedAgentTypes = new Set(resolvedAgents.map((agent) => agent.type));

  const allCharacterIds: string[] =
    typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : (chat.characterIds ?? []);
  const characterIds = resolveActiveCharacterIds(allCharacterIds, chatMeta, {
    mode: (chat as any).mode ?? "conversation",
    allowEmpty: true,
  });
  const activeLorebookIds: string[] = Array.isArray(chatMeta.activeLorebookIds)
    ? (chatMeta.activeLorebookIds as string[])
    : [];
  const charInfo: AgentContext["characters"] = [];
  const characterTagsById = new Map<string, string[]>();
  for (const cid of characterIds) {
    const charRow = await chars.getById(cid, chatId);
    if (!charRow) continue;
    const charData = parseJsonIfString<Record<string, unknown>>(charRow.data as string);
    characterTagsById.set(
      cid,
      Array.isArray(charData.tags) ? charData.tags.filter((tag): tag is string => typeof tag === "string") : [],
    );
    const extensions =
      charData.extensions && typeof charData.extensions === "object" && !Array.isArray(charData.extensions)
        ? (charData.extensions as Record<string, unknown>)
        : {};
    const outfitChoices = wardrobeOutfitChoices(charData);
    charInfo.push({
      id: cid,
      name: (charData.name as string | undefined) ?? "Unknown",
      nameAliases: normalizeNameAliases(extensions.nameAliases),
      world: cardPromptText(extensions.world) || undefined,
      description: cardPromptText(charData.description),
      personality: cardPromptText(charData.personality) || undefined,
      scenario: cardPromptText(charData.scenario) || undefined,
      systemPrompt: cardPromptText(charData.system_prompt) || undefined,
      backstory: cardPromptText(extensions.backstory ?? charData.backstory) || undefined,
      appearance: cardPromptText(extensions.appearance ?? charData.appearance) || undefined,
      outfit: activeWardrobeOutfitText(charData) || undefined,
      wardrobeOutfitTags: activeWardrobeOutfitTags(charData),
      wardrobeSpriteLink: activeWardrobeSpriteLink(charData),
      wardrobeSpriteFolderIds: wardrobeLinkedSpriteFolderIds(charData),
      wardrobeOutfits: outfitChoices.outfits,
      wardrobeOutfitId: outfitChoices.wornOutfitId,
      wardrobeOutfitIsDefault: outfitChoices.wornOutfitIsDefault,
      wardrobeForms: outfitChoices.forms,
      wardrobeFormId: outfitChoices.wornFormId,
      publicFace: cardPromptText(extensions.publicFace) || undefined,
      mesExample: cardPromptText(charData.mes_example) || undefined,
      firstMes: cardPromptText(charData.first_mes) || undefined,
      postHistoryInstructions: cardPromptText(charData.post_history_instructions) || undefined,
      avatarPath: typeof charRow.avatarPath === "string" ? charRow.avatarPath : null,
      avatarCrop: extensions.avatarCrop ?? null,
      rpgStats: normalizeCharacterRpgStats(extensions.rpgStats),
    });
  }

  const availableCharacterIds = charInfo.map((character) => character.id);
  const targetCharacterId = resolveRetryTargetCharacterId(availableCharacterIds, args.selectedTargetMessage);
  const promptCharacterIds = targetCharacterId ? [targetCharacterId] : availableCharacterIds;
  const attachmentCharacterTags = new Set(promptCharacterIds.flatMap((id) => characterTagsById.get(id) ?? []));

  const lorebookCharacterIds =
    personaContext.identitySource === "character" &&
    personaContext.identityId &&
    !characterIds.includes(personaContext.identityId)
      ? [...characterIds, personaContext.identityId]
      : characterIds;
  const initialMacroVariables = normalizeChatMacroVariables(chatMeta.macroVariables);
  const retryMacroVariables = { ...initialMacroVariables };
  const promptWorldState = historicalGameStateAnchor
    ? await gameStateStore.getByChatAndMessage(
        chatId,
        historicalGameStateAnchor.messageId,
        historicalGameStateAnchor.swipeIndex,
      )
    : useLatestGameStateFallback
      ? await gameStateStore.getForGeneration(chatId, {
          preferLatestVisible: true,
          visibleAnchor: lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null,
        })
      : null;
  const promptMacroContext = await buildPromptMacroContext({
    db,
    worldState: promptWorldState,
    characterIds,
    personaName: personaContext.personaName,
    personaDescription: personaContext.personaDescription,
    personaFields: personaContext.personaFields,
    variables: {},
    localVariables: retryMacroVariables,
    groupScenarioOverrideText:
      typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
        ? (chatMeta.groupScenarioText as string).trim()
        : null,
    lastInput: [...recentMessages].reverse().find((message: any) => message.role === "user")?.content,
    chatId,
    lastGenerationType: "retry_agents",
    // A pre-generation retry reads the history before its reply and has no last assistant, so it names the reply.
    idleDuration: resolveRetryIdleDuration(recentMessages, lastAssistant ?? args.selectedTargetMessage),
    // The zone a normal turn uses: a retry has no browser zone, so it reads the one the chat saved.
    timeZone:
      chat.mode === "conversation"
        ? resolveConversationTimeZone(chatMeta)
        : normalizePromptTimeZone(chatMeta.promptTimeZone),
    macroSources: [
      ...recentMessages.map((message: any) => (typeof message.content === "string" ? message.content : "")),
      // Agent prompts and the author's note too, so `{{include::...}}` in them has lorebooks to read (#7212).
      ...resolvedAgents.flatMap((agent) => [agent.promptTemplate, JSON.stringify(agent.settings)]),
      ...personaTrackingNotes(personaContext),
      typeof chatMeta.authorNotes === "string" ? chatMeta.authorNotes : "",
    ],
  });
  const historyMacroProfilesById = (await resolveCharacterMacroData(db, allCharacterIds, chatId)).profilesById;
  const resolveHistoryMessageMacros = <T extends { content: string; characterId?: string | null }>(
    messages: T[],
    context = promptMacroContext,
  ): T[] => resolvePromptMessageMacros(messages, context, historyMacroProfilesById);
  for (const character of charInfo) {
    const resolveCharacterPromptText = (value?: string): string | undefined => {
      if (!value) return value;
      return resolveHistoryMessageMacros([{ content: value, characterId: character.id }])[0]?.content ?? value;
    };
    character.description = resolveCharacterPromptText(character.description) ?? "";
    character.personality = resolveCharacterPromptText(character.personality);
    character.scenario = resolveCharacterPromptText(character.scenario);
    character.systemPrompt = resolveCharacterPromptText(character.systemPrompt);
    character.backstory = resolveCharacterPromptText(character.backstory);
    character.appearance = resolveCharacterPromptText(character.appearance);
    // Resolved like Appearance, which ends with it, so the writer can still split the outfit off.
    character.outfit = resolveCharacterPromptText(character.outfit);
    character.mesExample = resolveCharacterPromptText(character.mesExample);
    character.firstMes = resolveCharacterPromptText(character.firstMes);
    character.postHistoryInstructions = resolveCharacterPromptText(character.postHistoryInstructions);
  }
  const contextPolicy = resolveRetryAgentContextPolicy(resolvedAgents);
  // As on the live turn, the history ends before the reply the agents run for, which they are sent on its own. With it in
  // there, trackers read its old values and counted what the user did before it again (#12040).
  const replyIndex =
    lastAssistant && !args.keepReplyInHistory
      ? recentMessages.findIndex((message: any) => message.id === lastAssistant.id)
      : -1;
  const agentSlice = (replyIndex < 0 ? recentMessages : recentMessages.slice(0, replyIndex)).slice(
    -contextPolicy.contextSize,
  );
  // Every agent reads Roleplay whispers, each with its recipient's name (#7430). Null where they don't.
  const agentWhisperNames = roleplayAgentsSeeWhispers(chat.mode, chatMeta)
    ? new Map<string, string>([
        ...(await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id))),
        [personaContext.identityId ?? "user", personaContext.personaName],
      ])
    : null;
  // Replay stored messages together, but don't commit their writes again. A replay could otherwise
  // replace a later edit or break the next retry's undo of a later reply.
  const replayContext = { ...promptMacroContext, localVariables: { ...retryMacroVariables } };
  const resolvedAgentSlice = resolveHistoryMessageMacros(
    agentSlice.map((message: any) => ({
      ...message,
      content: (message.content as string) ?? "",
      characterId: typeof message.characterId === "string" && message.characterId ? message.characterId : null,
    })),
    replayContext,
  );
  const historySnapshots = await gameStateStore.getForMessages(
    chatId,
    agentSlice.filter((message: any) => message.role === "assistant"),
  );
  const retryVisibleAnchor =
    historicalGameStateAnchor ??
    (useLatestGameStateFallback && lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null);
  const retryVisibleHistorySnapshot = retryVisibleAnchor
    ? await gameStateStore.getByChatAndMessage(chatId, retryVisibleAnchor.messageId, retryVisibleAnchor.swipeIndex)
    : null;
  // ponytail: bounded to 100 committed snapshots per retry to avoid full-chat scans; add a per-chat character
  // history index if returning characters absent >100 turns need older saved fields restored.
  const characterTrackerHistory =
    resolvedAgentTypes.has("character-tracker") ||
    resolvedAgents.some((agent) => resolveAgentResultType(agent) === "character_tracker_update")
      ? collectLatestTrackerCharacterHistory(
          await gameStateStore.getRecent(chatId, 100, retryVisibleHistorySnapshot?.createdAt),
          await loadTrackerChatCards(
            charInfo,
            () =>
              loadCharacterPromptInfo({
                chars,
                characterIds: allCharacterIds.filter((id) => !availableCharacterIds.includes(id)),
                chatMode: chat.mode,
                chatId,
              }),
            "retry",
          ),
        )
      : [];
  const retryOwnerSpatialProjection = args.spatialThroughMessageId
    ? await resolveOwnerSpatialProjection(chatId, { throughMessageId: args.spatialThroughMessageId }, chatMeta)
    : retryVisibleAnchor
      ? ((await resolveOwnerSpatialProjection(chatId, { exactAnchor: retryVisibleAnchor }, chatMeta)) ??
        (await resolveOwnerSpatialProjection(chatId, { throughMessageId: retryVisibleAnchor.messageId }, chatMeta)))
      : await resolveOwnerSpatialProjection(chatId, {}, chatMeta);
  const resolvedLastAssistantContent = lastAssistant
    ? (resolveHistoryMessageMacros(
        [
          {
            content: (lastAssistant.content as string) ?? "",
            characterId:
              typeof lastAssistant.characterId === "string" && lastAssistant.characterId
                ? lastAssistant.characterId
                : null,
          },
        ],
        replayContext,
      )[0]?.content ??
      ((lastAssistant.content as string) || ""))
    : "";
  const resolvePersonaPromptText = (value?: string): string | undefined => {
    if (!value) return value;
    return resolveHistoryMessageMacros([{ content: value, characterId: null }])[0]?.content ?? value;
  };

  const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
  const customAgentVectorAccessEnabled = contextPolicy.customAgentVectorAccessEnabled;
  const lastAssistantExtra = lastAssistant ? parseExtra((lastAssistant as any).extra) : {};
  const rawLorebookScan =
    lastAssistantExtra.lorebookScan &&
    typeof lastAssistantExtra.lorebookScan === "object" &&
    !Array.isArray(lastAssistantExtra.lorebookScan)
      ? (lastAssistantExtra.lorebookScan as Record<string, unknown>)
      : {};
  // Scans compacted by the opt-in LOREBOOK_COMPACT_STORED_SCANS keep no entry text; use the stored entry text, as the
  // active swipes read it (#9999), as the scan did.
  const storedLoreContentById = await storedContentForTextlessScanEntries(rawLorebookScan, async (id) => {
    const entry = await lorebooksStore.getEntry(id);
    return entry ? ((await lorebooksStore.withActiveSwipes([entry]))[0] ?? null) : null;
  });
  // Stored scan text was resolved when it was generated; the stored entry text still holds its macros.
  const scanEntryContent = (row: Record<string, unknown>): string | undefined => {
    if (typeof row.content === "string") return row.content;
    // An inline provider entry has no stored row; its compacted scan keeps one resolved copy on providerEntry.
    const inline = inlineProviderScanContent(row);
    if (inline !== undefined) return inline;
    const stored = typeof row.id === "string" ? storedLoreContentById.get(row.id) : undefined;
    if (stored === undefined) return undefined;
    return resolveHistoryMessageMacros([{ content: stored, characterId: null }])[0]?.content ?? stored;
  };
  const activatedLorebookEntries = (
    Array.isArray(rawLorebookScan.activatedEntries) ? rawLorebookScan.activatedEntries : []
  ).flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const content = scanEntryContent(row);
    return typeof row.id === "string" && typeof content === "string"
      ? [{ id: row.id, name: typeof row.name === "string" ? row.name : undefined, content }]
      : [];
  });
  const semanticLorebookEntries = (
    Array.isArray(rawLorebookScan.activatedEntries) ? rawLorebookScan.activatedEntries : []
  ).flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const activationSources = Array.isArray(row.activationSources) ? row.activationSources : [];
    const matchedKeys = Array.isArray(row.matchedKeys) ? row.matchedKeys : [];
    const semanticMatch =
      row.matchType === "semantic" ||
      activationSources.includes("semantic") ||
      matchedKeys.some((key) => typeof key === "string" && key.startsWith("[semantic:"));
    const content = scanEntryContent(row);
    if (!semanticMatch || typeof row.id !== "string" || typeof content !== "string") return [];
    return [
      {
        id: row.id,
        content,
        ...(typeof row.semanticScore === "number" && Number.isFinite(row.semanticScore)
          ? { semanticScore: row.semanticScore }
          : {}),
      },
    ];
  });
  let recalledAgentVectorMemories: string[] = [];
  let embeddingSource: Awaited<ReturnType<typeof resolveMemoryRecallEmbeddingSource>> | null = null;
  let summaryVectorizerAvailable = false;
  const agentsWithLorebookTriggers = resolvedAgents.filter(
    (agent) =>
      agent.settings.chatLorebookAttachmentEnabled === true ||
      (!isBuiltInAgentType(agent.type) && agent.settings.triggerLorebooksForAgentCalls === true),
  );
  if (
    customAgentVectorAccessEnabled ||
    chatMeta.semanticSummaryRetrievalEnabled === true ||
    agentsWithLorebookTriggers.length > 0
  ) {
    try {
      const connectionId = typeof chat.connectionId === "string" ? chat.connectionId : null;
      embeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
        chatMetadata: chatMeta,
        connectionId,
      });
      if (chatMeta.semanticSummaryRetrievalEnabled === true || agentsWithLorebookTriggers.length > 0) {
        summaryVectorizerAvailable =
          embeddingSource !== null ||
          (await isMemoryRecallVectorizerAvailable(db, {
            chatMetadata: chatMeta,
            connectionId,
          }));
      }
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to resolve vector context");
    }
  }
  if (customAgentVectorAccessEnabled) {
    try {
      const latestUserMessage = [...resolvedAgentSlice]
        .reverse()
        .find((message: any) => message.role === "user" && message.content?.trim());
      recalledAgentVectorMemories = await injectMemoryRecallContext({
        db,
        messages: [],
        currentInputMessages: latestUserMessage ? [{ role: "user", content: String(latestUserMessage.content) }] : [],
        chatId,
        embeddingSource,
        // The agents that read the memories share them, so the smallest of their windows counts.
        contextLimit: minContextLimit(
          ...resolvedAgents
            .filter((agent) => customAgentHasCapability(agent.settings, "access_vectors"))
            .map((agent) => normalizeMaxContext(agent.provider.maxContextValue)),
        ),
        sendProgress: () => {},
        resolveMacros: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
        wrapFormat,
      });
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to resolve custom-agent vector context");
    }
  }
  const agentSummaryMessageOrder = new Map<string, number>();
  for (let index = 0; index < recentMessages.length; index += 1) {
    const id = recentMessages[index]?.id;
    if (typeof id === "string" && id) agentSummaryMessageOrder.set(id, index + 1);
  }
  const activeChatSummary = shouldAttachSummariesToAgents(chatMode, chatMeta)
    ? await resolveRoleplayChatSummaryForPrompt({
        chatMode,
        chatMetadata: chatMeta,
        messages: resolvedAgentSlice,
        // Pass messageOrder only (no sent-history cutoff): recentMessages may start after a
        // conversation-start marker and individual agents can slice shorter than agentSlice.
        historyContext: { messageOrder: agentSummaryMessageOrder },
        vectorizerAvailable: summaryVectorizerAvailable,
        embeddingOptions: { embeddingSource },
        embeddingStore: { db, chatId },
      })
    : null;
  const toAgentMessage = (message: any, content: string): AgentContext["recentMessages"][number] => ({
    id: typeof message.id === "string" ? message.id : undefined,
    role: message.role,
    content: roleplayAgentText(content, message, agentWhisperNames),
    characterId: isNarratorMessage(message) ? null : (message.characterId ?? undefined),
    ...(typeof message.createdAt === "string" ? { createdAt: message.createdAt } : {}),
  });
  const agentContext: AgentContext = {
    sequentialExecution: chatMode === "game" && chatMeta.gameSequentialAgents === true,
    chatId,
    chatMode,
    wrapFormat,
    // Only ever set for a directive; every other run reads the story.
    narrationOverride: args.beholderDirective,
    idleDuration: promptMacroContext.idleDuration,
    timeZone: promptMacroContext.timeZone,
    recentMessages: agentSlice.map((message: any, index: number) => {
      const nextMessage = toAgentMessage(message, resolvedAgentSlice[index]?.content ?? message.content);
      const snapRow = historySnapshots.get(message.id as string);
      if (snapRow) nextMessage.gameState = parseGameStateRow(snapRow as Record<string, unknown>);
      return nextMessage;
    }),
    ...(replyIndex < 0 ? {} : { retriedReply: toAgentMessage(lastAssistant, resolvedLastAssistantContent) }),
    mainResponse: resolvedLastAssistantContent,
    loadPreviousOutput: (agentId) =>
      createAgentsStorage(db).getPreviousOutput(
        agentId,
        chatId,
        lastAssistant?.id ?? agentSlice.at(-1)?.id,
        typeof lastAssistant?.id === "string" ? lastAssistant.id : undefined,
      ),
    gameState: null,
    currentLocation: agentCurrentLocationFromProjection(retryOwnerSpatialProjection),
    characters: charInfo,
    chatCharacters: allCharacterIds.flatMap((id) => {
      const profile = historyMacroProfilesById.get(id);
      return profile ? [{ id, name: profile.name, active: characterIds.includes(id) }] : [];
    }),
    characterTrackerHistory: characterTrackerHistory as unknown as AgentContext["characterTrackerHistory"],
    persona: buildRetryAgentPersona(
      {
        identityId: personaContext.identityId,
        name: personaContext.personaName,
        description: personaContext.personaDescription,
        ...personaContext.personaFields,
        personaStats: personaContext.personaStats,
        customFields: personaContext.customFields,
        rpgStats: personaContext.rpgStats,
        wardrobeOutfitTags: personaContext.wardrobeOutfitTags ?? null,
        // A persona that is one of the chat's characters, active or not, is the Character Tracker's (#10465).
        wardrobeChoices:
          personaContext.wardrobeChoices && !allCharacterIds.includes(personaContext.wardrobeChoices.id)
            ? personaContext.wardrobeChoices
            : null,
        nameAliases: personaContext.nameAliases ?? [],
      },
      resolvePersonaPromptText,
    ),
    writableLorebookIds: null,
    chatSummary: activeChatSummary,
    authorNotes:
      typeof chatMeta.authorNotes === "string" && chatMeta.authorNotes.trim()
        ? resolveMacros(chatMeta.authorNotes, promptMacroContext, { trimResult: false }).trim()
        : null,
    authorNotesDepth: normalizeAuthorNotesDepth(chatMeta.authorNotesDepth),
    activatedLorebookEntries,
    ...(customAgentVectorAccessEnabled
      ? {
          vectorContext: {
            recalledMemories: recalledAgentVectorMemories,
            semanticLorebookEntries,
          },
        }
      : {}),
    streaming,
    memory: {},
    lorebookEntryCounts: promptMacroContext.lorebookEntryCounts,
    lorebookIncludes: promptMacroContext.lorebookIncludes,
  };

  const previousBeholderState = await loadPriorBeholderState({
    agentsStore: createAgentsStorage(db),
    chatId,
    chatMode,
    activeAgentIds: resolvedAgentTypes,
    chatEnableAgents: isChatAgentsEnabled(chatMeta),
    // A retry re-runs a message, so it starts from the state as it was BEFORE that message and
    // re-derives it. A directive states a fact on top of what is there now, so excluding the last
    // message would discard everything that turn established, such as every other character in the
    // panel.
    //
    // But only when the directive is about the current turn. With a historical anchor the run IS a
    // re-run of an earlier message, and without the exclusion it could be seeded from a message
    // after the one being redone.
    excludeMessageId:
      (args.beholderDirective && !args.historicalAnchorId) || typeof lastAssistant?.id !== "string"
        ? null
        : lastAssistant.id,
  });
  if (previousBeholderState) agentContext.memory._beholderState = previousBeholderState;
  // A re-run Illustrator (or custom image agent) is offered clips exactly as on a fresh reply: Illustrator makes and a
  // working video connection. Only agents that make images are shown the offer.
  const videoOffer = args.illustratorStillOnly
    ? null
    : await resolveIllustratorVideoOffer(chat.mode, chatMeta, createConnectionsStorage(db));
  if (videoOffer) agentContext.memory._generatedVideos = videoOffer;

  const gameImageStylePrompt = getGameImageStylePrompt(chat, chatMeta);
  if (gameImageStylePrompt) {
    agentContext.memory._gameImageStylePrompt = gameImageStylePrompt;
  }
  if (personaContext.personaId) {
    agentContext.memory._personaId = personaContext.personaId;
    // #7053: set unconditionally (mirrors the generate route). The reader treats
    // this key as authoritative, so leaving it unset when the override is empty
    // would let a stale value survive on a reused memory object.
    agentContext.memory._personaImageAppearanceOverride = personaContext.imageAppearanceOverride ?? "";
    agentContext.memory._personaImageNegativeTags = personaContext.imageNegativeTags ?? "";
  }
  if (personaContext.identityId) {
    agentContext.memory._userIdentityId = personaContext.identityId;
    agentContext.memory._userIdentitySource = personaContext.identitySource;
    agentContext.memory._personaAvatarPath = personaContext.personaAvatarPath ?? null;
  }

  if (resolvedAgentTypes.has("lorebook-keeper")) {
    const lorebookKeeperSettings = getLorebookKeeperSettings(chatMeta);
    const { writableLorebookIds, writableLorebooks, targetLorebookId, targetLorebookName } =
      await resolveLorebookKeeperTarget({
        lorebooksStore,
        chatId,
        characterIds: lorebookCharacterIds,
        personaId: personaContext.personaId,
        activeLorebookIds,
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
    const existingEntries = await loadLorebookKeeperExistingEntries(lorebooksStore, targetLorebookId);
    if (existingEntries.length > 0) {
      agentContext.memory._existingLorebookEntries = existingEntries;
    }
  }

  const customWritableLorebookIds = new Set(
    resolvedAgents
      .filter((agent) => agent.isCustomAgent === true && customAgentHasCapability(agent.settings, "edit_lorebooks"))
      .flatMap((agent) => resolveCustomWritableLorebookIds(agent.settings) ?? []),
  );
  if (customWritableLorebookIds.size > 0) {
    const allLorebooks = (await lorebooksStore.list()) as unknown as Array<{ id: string; name?: string | null }>;
    const writableLorebooks = new Map(
      (Array.isArray(agentContext.memory._writableLorebooks)
        ? (agentContext.memory._writableLorebooks as Array<{ id: string; name: string }>)
        : []
      ).map((book) => [book.id, book]),
    );
    for (const book of allLorebooks) {
      if (customWritableLorebookIds.has(book.id)) {
        writableLorebooks.set(book.id, { id: book.id, name: book.name?.trim() || book.id });
      }
    }
    agentContext.memory._writableLorebooks = [...writableLorebooks.values()];
  }

  // The saved tracker state this context reads, located as the turn sees it, and the message it
  // belongs to (undefined: the latest).
  let trackerStateRow: Parameters<typeof buildCommittedTrackerSections>[0]["latestGameState"] = null;
  let trackerStateMessageId: string | undefined;
  if (historicalGameStateAnchor) {
    const snap = await gameStateStore.getByChatAndMessage(
      chatId,
      historicalGameStateAnchor.messageId,
      historicalGameStateAnchor.swipeIndex,
    );
    trackerStateRow = projectGameSnapshotLocation(snap, retryOwnerSpatialProjection);
    trackerStateMessageId = historicalGameStateAnchor.messageId;
    if (snap) {
      const parsedGameState = parseGameStateRow(snap as Record<string, unknown>);
      agentContext.gameState =
        projectGameSnapshotLocation(parsedGameState, retryOwnerSpatialProjection) ?? parsedGameState;
    } else {
      agentContext.gameState = null;
    }
  } else if (useLatestGameStateFallback) {
    const visibleAnchor = lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null;
    const latestGS = await gameStateStore.getForGeneration(chatId, {
      preferLatestVisible: true,
      visibleAnchor,
    });
    trackerStateRow = projectGameSnapshotLocation(latestGS, retryOwnerSpatialProjection);
    trackerStateMessageId = typeof lastAssistant?.id === "string" ? lastAssistant.id : undefined;
    if (latestGS) {
      const parsedGameState = parseGameStateRow(latestGS as Record<string, unknown>);
      agentContext.gameState =
        projectGameSnapshotLocation(parsedGameState, retryOwnerSpatialProjection) ?? parsedGameState;
    }
  }
  // `{{agent::TYPE}}` in retried templates reads the trackers' state saved on that same message (#9658).
  const activeTrackerTypes = resolveActiveRetryAgentTypes(chatMode, chatMeta);
  const readsTrackerState = !!historicalGameStateAnchor || useLatestGameStateFallback;
  const agentsStore = createAgentsStorage(db);
  // Fields switched off in the Character Tracker's settings stay out of every prompt (#10266).
  const characterFieldsOff = await loadCharacterTrackerFieldsOff(agentsStore);
  omitCharacterTrackerFieldsFromAgentContext(agentContext, characterFieldsOff);
  const personaFieldSettings = await loadPersonaStatsFieldSettings(agentsStore);
  const livePools = await resolveLivePromptPools({
    agentsEnabled: isChatAgentsEnabled(chatMeta),
    activeAgentIds: activeTrackerTypes,
    personaFieldSettings,
    characterFieldsOff,
    readSnapshot: () => agentContext.gameState,
  });
  agentContext.personaPoolsLive = livePools.personaPoolsLive;
  agentContext.liveCharacterPoolKeys = livePools.liveCharacterPoolKeys;
  omitPersonaStatsFieldsFromAgentContext(agentContext, personaFieldSettings);
  const beholderConfig =
    readsTrackerState && chatMode === "roleplay" && activeTrackerTypes.has("beholder")
      ? await agentsStore.getByType("beholder")
      : null;
  agentContext.trackerMacroData = buildCommittedTrackerSections({
    chatEnableAgents: isChatAgentsEnabled(chatMeta),
    ...(await loadShownTrackers(db, { chatMode, activeAgentIds: activeTrackerTypes })),
    latestGameState: trackerStateRow,
    beholderState: beholderConfig
      ? await agentsStore.getPreviousOutput(beholderConfig.id, chatId, trackerStateMessageId)
      : null,
    wrapFormat,
    characterFieldsOff,
    personaStatBars: configuredPersonaStatBars(personaContext.personaStats),
  });

  // CYOA re-rolls: inject the previous choices so the agent generates a fresh,
  // meaningfully different set instead of repeating the last batch. Mirrors
  // the same injection in the main generate route.
  if (cyoaAgentWillRun && lastAssistant) {
    const lastExtra = parseExtra((lastAssistant as any).extra);
    if (lastExtra.cyoaChoices) {
      agentContext.memory._lastCyoaChoices = lastExtra.cyoaChoices;
    }
  }
  if (cyoaAgentWillRun && args.cyoaGuidance) {
    agentContext.memory._cyoaGuidance = args.cyoaGuidance;
  }

  // If the expression agent is being retried, load available sprite expressions per character
  if (resolvedAgentTypes.has("expression")) {
    try {
      const spriteDisplayModes = normalizeSpriteDisplayModes(chatMeta.spriteDisplayModes);
      const selectedSpriteIds = new Set(
        Array.isArray(chatMeta.spriteCharacterIds)
          ? chatMeta.spriteCharacterIds.filter((id): id is string => typeof id === "string")
          : [],
      );
      const restrictToSelectedSprites = selectedSpriteIds.size > 0;
      const hasPersonaExpressionSource = agentContext.recentMessages.some(
        (message) => message.role === "user" && message.content.trim(),
      );
      // As on generation, the persona needs an expression only while the retried reply belongs to the turn the
      // player wrote. Read the history up to that reply, not the agents' trimmed context.
      const retriedIndex = recentMessages.findIndex((message: any) => message.id === lastAssistant?.id);
      const personaTurn =
        !!personaContext.identityId && retriedIndex > 0 && playerTurnAwaitsExpression(recentMessages, retriedIndex);
      const perChar: Array<{
        characterId: string;
        characterName: string;
        expressions: string[];
        expressionChoices?: string[];
      }> = [];
      for (const char of agentContext.characters) {
        if (restrictToSelectedSprites && !selectedSpriteIds.has(char.id)) continue;
        const sprites = await listCharacterSprites(char.id, {
          link: char.wardrobeSpriteLink,
          linkedFolderIds: char.wardrobeSpriteFolderIds,
        });
        if (!sprites) continue;
        const spriteCharacter = buildAvailableSpriteCharacter(char.id, char.name, sprites, spriteDisplayModes);
        if (spriteCharacter) perChar.push(spriteCharacter);
      }
      const includePersonaSprite =
        !!personaContext.identityId &&
        (hasPersonaExpressionSource ||
          personaTurn ||
          !restrictToSelectedSprites ||
          selectedSpriteIds.has(personaContext.identityId) ||
          chatMeta.expressionAvatarsEnabled === true);
      if (
        personaContext.identityId &&
        includePersonaSprite &&
        !perChar.some((entry) => entry.characterId === personaContext.identityId)
      ) {
        const sprites = await listCharacterSprites(personaContext.identityId, {
          link: personaContext.wardrobeSpriteLink,
          linkedFolderIds: personaContext.wardrobeSpriteFolderIds,
        });
        if (sprites) {
          const spritePersona = buildAvailableSpriteCharacter(
            personaContext.identityId,
            personaContext.personaName,
            sprites,
            spriteDisplayModes,
          );
          if (spritePersona) perChar.push(spritePersona);
        }
      }
      const expressionTargetIds = new Set<string>();
      const lastSpeakerId = lastAssistant ? messageSpeakerId(lastAssistant) : null;
      if (lastSpeakerId) {
        expressionTargetIds.add(lastSpeakerId);
      } else if (lastAssistant?.role === "user" && personaContext.identityId) {
        expressionTargetIds.add(personaContext.identityId);
      }
      if (personaTurn) expressionTargetIds.add(personaContext.identityId!);
      const mergedRoleplayResponse =
        lastAssistant?.role === "assistant" &&
        chatMode === "roleplay" &&
        allCharacterIds.length > 1 &&
        (resolveGroupGenerationMode(chatMode, chatMeta.groupChatMode) === "merged" || isNarratorMessage(lastAssistant));
      const targetedSprites =
        expressionTargetIds.size > 0 && !mergedRoleplayResponse
          ? perChar.filter((sprite) => expressionTargetIds.has(sprite.characterId))
          : perChar;
      if (targetedSprites.length > 0 || expressionTargetIds.size > 0) {
        agentContext.memory._availableSprites = targetedSprites;
        if (expressionTargetIds.size > 0) {
          agentContext.memory._expressionTargetIds = [...expressionTargetIds];
        }
      }
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to load available sprites for retry");
    }
  }

  // If the background agent (or a custom agent allowed to change backgrounds) is being retried, load the
  // available backgrounds into context: a background answer is only applied when it is on this list.
  if (
    resolvedAgentTypes.has("background") ||
    resolvedAgents.some(
      (agent) => !isBuiltInAgentType(agent.type) && customAgentHasCapability(agent.settings, "change_backgrounds"),
    )
  ) {
    try {
      const availableBackgrounds: Array<{
        filename: string;
        tags: string[];
        source?: "user" | "game_asset";
      }> = [];
      const bgDir = dataPath(DATA_DIR, "backgrounds");
      if (pathExists(bgDir)) {
        const exts = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
        const files = listFolderSync(bgDir).filter((f: string) => exts.has(extname(f).toLowerCase()));
        const meta = readBackgroundMeta(bgDir);
        availableBackgrounds.push(
          ...files.map((f: string) => ({
            filename: f,
            tags: meta[f]?.tags ?? [],
            source: "user" as const,
          })),
        );
      }
      availableBackgrounds.push(
        ...(getAssetManifest().byCategory.backgrounds ?? [])
          .filter((entry) => !entry.path.startsWith("__user_bg__/"))
          .map((entry) => ({
            filename: `gameAsset:${entry.path}`,
            tags: entry.subcategory ? [entry.subcategory] : [],
            source: "game_asset" as const,
          })),
      );
      // Same list as on generation: gallery backgrounds by their places, no unreadable unlabelled files.
      const galleryCandidates =
        (chat as { mode?: unknown }).mode === "roleplay"
          ? await loadGalleryBackgroundAgentCandidates({
              // The whole chat roster (an inactive character's room is still a place the story can go),
              // plus the user's identity: a character-backed one by its character gallery.
              ...backgroundAgentGalleryOwners({
                roster: [
                  ...(await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId)).catch(
                    () => new Map<string, string>(),
                  )),
                ].map(([id, name]) => ({ id, name })),
                active: agentContext.characters.map((character) => ({ id: character.id, name: character.name })),
                identity: personaContext.identitySource
                  ? {
                      source: personaContext.identitySource,
                      id: personaContext.identityId,
                      name: personaContext.personaName,
                    }
                  : null,
              }),
              characterGallery: createCharacterGalleryStorage(db),
              personaGallery: createPersonaGalleryStorage(db),
            }).catch(() => [])
          : [];
      const { candidates, leftOut } = await addPictureDescribedBackgrounds(
        db,
        buildBackgroundAgentCandidates({
          library: availableBackgrounds,
          gallery: galleryCandidates,
          chatMetadata: chatMeta,
        }),
        args.signal,
      );
      agentContext.memory._availableBackgrounds = candidates;
      agentContext.memory._unlabelledBackgroundsLeftOut = leftOut.length;
      agentContext.memory._currentBackground = backgroundAgentHandleFor(currentBackground, candidates);
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to load available backgrounds for retry");
    }
  }

  if (
    resolvedAgentTypes.has("illustrator") &&
    (forceIllustratorBackgroundGeneration ||
      illustratorBackgroundGenerationEnabled((chat as { mode?: unknown }).mode, chatMeta))
  ) {
    agentContext.memory._illustratorBackgroundGenerationEnabled = true;
    // Raw value for the Illustrator; _currentBackground stays the Background agent's handle.
    agentContext.memory._illustratorCurrentBackground = currentBackground;
  }

  // Scoped to single-agent retries: memory is shared across the batch, and the
  // snapshot button (#4682) only ever targets one agent — enforce that here so
  // a multi-agent force request can't leak the directive to unrelated agents.
  if (forceCustomImageGeneration && resolvedAgentTypes.size === 1) {
    agentContext.memory._forceImageGeneration = true;
  }

  if (contextPolicy.musicPlayerSource === "youtube") {
    const mode = ((chat as any).mode ?? "conversation") as string;
    agentContext.memory._youtubeDjConstraints = {
      manualRetry: true,
      forceFreshPick: true,
      mode,
      retryNote:
        mode === "game"
          ? "This is a manual Music DJ YouTube retry from game mode. Pick a fresh fitting track now with action 'play' and a new searchQuery; do not keep the current track merely because it still fits."
          : "This is a manual Music DJ YouTube retry. Pick a fresh fitting track now with action 'play' and a new searchQuery.",
    };
  }

  const packageMusicSourceId = musicPackageSourceId(contextPolicy.musicPlayerSource);
  if (contextPolicy.musicPlayerSource === "custom" || packageMusicSourceId) {
    const mode = ((chat as any).mode ?? "conversation") as string;
    const providerName = packageMusicSourceId
      ? packageMusicSourceId
          .split(/[-_]/)
          .filter(Boolean)
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" ")
      : "Custom";
    agentContext.memory._customMusicDjConstraints = {
      manualRetry: true,
      forceFreshPick: true,
      mode,
      retryNote: packageMusicSourceId
        ? mode === "game"
          ? `This is a manual Music DJ ${providerName} retry from game mode. Pick a fresh fitting music intent now with action 'play'; do not keep the current choice merely because it still fits.`
          : `This is a manual Music DJ ${providerName} retry. Pick a fresh fitting music intent now with action 'play'.`
        : mode === "game"
          ? `This is a manual Music DJ ${providerName} retry from game mode. Pick a fresh fitting local track path now with action 'play'; do not keep the current track merely because it still fits.`
          : `This is a manual Music DJ ${providerName} retry. Pick a fresh fitting local track path now with action 'play'.`,
    };
  }

  if (contextPolicy.musicPlayerSource === "spotify") {
    const mode = ((chat as any).mode ?? "conversation") as string;
    agentContext.memory._spotifyDjConstraints = {
      ...buildSpotifyDjConstraints({
        chatMode: mode,
        chatMeta,
        manualRetry: true,
        forceFreshPick: true,
      }),
      retryNote:
        mode === "game"
          ? "This is a manual Music DJ Spotify retry from game mode. Pick a fresh fitting track now and call spotify_play unless Spotify playback is unavailable; do not keep the current track merely because it still fits."
          : "This is a manual Music DJ Spotify retry from roleplay. Pick a fresh fitting queue now and call spotify_play unless Spotify playback is unavailable.",
    };
  }

  if (agentsWithLorebookTriggers.length > 0) {
    const lorebookScopeExclusions = resolveLorebookScopeExclusions(chat.mode, chatMeta);
    const scopedLorebookIds = new Set(
      filterRelevantLorebooks((await lorebooksStore.list()) as unknown as Lorebook[], {
        chatId,
        characterIds: [
          ...promptCharacterIds,
          ...(personaContext.identitySource === "character" && personaContext.identityId
            ? [personaContext.identityId]
            : []),
        ],
        personaId: personaContext.personaId,
        activeLorebookIds,
        ...lorebookScopeExclusions,
      }).map((book) => book.id),
    );
    agentContext.triggeredLorebookEntriesByAgentId = await createAgentLorebookTriggerResolver({
      agents: agentsWithLorebookTriggers.map((agent) => ({
        id: agent.id,
        contextSize: normalizeAgentContextSize(agent.settings.contextSize),
        ...(!isBuiltInAgentType(agent.type) && agent.settings.triggerLorebooksForAgentCalls === true
          ? resolveKnowledgeSourceLorebookIds({ settings: agent.settings, chatActiveLorebookIds: activeLorebookIds })
          : { sourceLorebookIds: [], source: "none" as const }),
        additionalManualLorebookIds:
          agent.settings.chatLorebookAttachmentEnabled === true &&
          typeof agent.settings.chatAttachedLorebookId === "string"
            ? [agent.settings.chatAttachedLorebookId]
            : [],
      })),
      activeCharacterIds: promptCharacterIds,
      activeCharacterTags: [...attachmentCharacterTags],
      embeddingSource,
      entryStateOverrides:
        (chatMeta.entryStateOverrides as Record<string, { enabled?: boolean; ephemeral?: number | null }>) ?? {},
      filterSourceLorebookIds: async (ids, source) =>
        source === "chat_active" ? ids.filter((id) => scopedLorebookIds.has(id)) : ids,
      gameState: agentContext.gameState as GameStateForScanning | null,
      generationTriggers: args.lorebookGenerationTriggers,
      // #9999: agents read lore as the active swipes do, not what a swiped-away reply wrote.
      listEntriesByLorebookIds: async (ids) =>
        (await lorebooksStore.withActiveSwipes(await lorebooksStore.listEntriesByLorebooks(ids))) as LorebookEntry[],
      listLorebooks: async () => (await lorebooksStore.list()) as unknown as Lorebook[],
      resolveContent: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
      tokenBudget: resolveLorebookTokenBudget(chatMeta),
      vectorizerAvailable: summaryVectorizerAvailable,
      signal: args.signal,
      // Lorebook keywords count in the reply too, as in the live turn's scan after it.
    })([...agentContext.recentMessages, ...(agentContext.retriedReply ? [agentContext.retriedReply] : [])]);
  }
  return {
    agentContext,
    characterTrackerHistory,
    initialMacroVariables,
    macroVariables: retryMacroVariables,
    agentWhisperNames,
  };
}

export async function persistRetryMacroVariables(
  chats: ReturnType<typeof createChatsStorage>,
  chatId: string,
  initialVariables: Record<string, string>,
  macroVariables: Record<string, string>,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const normalizedVariables = normalizeChatMacroVariables(macroVariables);
  const changes = Object.entries(normalizedVariables).filter(([name, value]) => initialVariables[name] !== value);
  if (!changes.length) return;
  await chats.patchMetadata(
    chatId,
    (current) => {
      signal.throwIfAborted();
      // A settings edit made while the retry was starting takes precedence over that retry's write.
      const saved = normalizeChatMacroVariables(current.macroVariables);
      const pending = changes.filter(([name]) => saved[name] === initialVariables[name]);
      if (!pending.length) return current;
      return {
        ...current,
        macroVariables: normalizeChatMacroVariables({ ...saved, ...Object.fromEntries(pending) }),
      };
    },
    { touchUpdatedAt: false },
  );
  signal.throwIfAborted();
}
