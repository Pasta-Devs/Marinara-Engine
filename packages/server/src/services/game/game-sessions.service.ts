// Game: a game's sessions (#10605): starting the next one, concluding one, and regenerating a summary, its Lorebook
// Keeper entries or the campaign's progression, each with the JSON repair the player can apply by hand.
import {
  selectSessionForNextStart,
  buildRecapPrompt,
  getAlreadyConcludedSummary,
  assertRoundFinished,
  findSessionSummaryForNumber,
} from "./session.service.js";
import { z } from "zod";
import {
  gameRouteStartSessionSchema,
  type MultiplayerStoredRoom,
  type GameSetupConfig,
  type SessionSummary,
  carryWorldLedger,
  worldLedgerCarry,
  extractLeadingThinkingBlocks,
  normalizeWorldCustomFields,
  parseTrackerHiddenFields,
  carryGameInventory,
  rulesetInventedItemRef,
  worldFold,
  gameRouteConcludeSessionSchema,
  type GameNpc,
  resolveGameContentBoundaries,
  gameDmSettingsFromMetadata,
  gameRouteJsonRepairApplySchema,
  gameRouteRegenerateSessionLorebookSchema,
  gameRouteRegenerateSessionConclusionSchema,
  gameRouteUpdateCampaignProgressionSchema,
} from "@marinara-engine/shared";
import { withWorldLock, loadGameWorld } from "./game-world.service.js";
import {
  createChatsStorage,
  METADATA_WRITE_ORDINALS_KEY,
  withChatMetadataPatchQueue,
} from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import {
  parseMeta,
  parseChatCharacterIds,
  mirrorGameMessageToDiscord,
  applyGameSegmentEditsForPrompt,
  formatGameTranscript,
  parseJSON,
  isSessionConclusionMessage,
} from "./game-chat-records.js";
import { assertSoloGameSettled, hostsLiveRoom } from "../multiplayer/generation-policy.js";
import {
  reconcileGamePartyCharacterIds,
  syncSetupConfigPartyIds,
  keepFreshClassicSetup,
  keepFreshGameOwnedCardFields,
} from "./game-party-roster.js";
import { isPartyNpcId } from "../generation/game-party-utils.js";
import {
  normalizeStoredSessionSummaries,
  normalizePartyArcPayload,
  normalizeMoraleValue,
  currentGameCampaignPlan,
  fitSessionConclusionMessages,
  type SessionConclusionApplication,
  applySessionConclusionPayload,
  buildSessionPlanMetadataUpdates,
  buildMoraleMetadataUpdates,
  type CampaignProgressionState,
  applyCampaignProgressionPayload,
} from "./session-conclusion.js";
import { loadGameInventoryItemBook } from "./game-inventory.service.js";
import { withoutSessionAdvancedMemory } from "../advanced-memory.js";
import { isGameMasterReply, gameRepliesBefore } from "./game-market.service.js";
import { carriedGameBonds } from "./game-bonds.service.js";
import { GAME_TURN_EXTRA, lastGameMasterReplyExtra, readGameMemories } from "./game-memories.service.js";
import {
  resolveConnection,
  createGameMainProvider,
  runGameChatComplete,
  gameGenOptions,
  createResponseAbortTracker,
  resolveStoredGameGenerationParameters,
  resolveGameModelAccessPolicy,
  SESSION_CONCLUSION_DEFAULT_OUTPUT_TOKENS,
  assertCompleteGameJson,
  CAMPAIGN_PROGRESSION_DEFAULT_OUTPUT_TOKENS,
} from "./game-generation-runtime.js";
import { type ChatMessage, withLlmRequestTimeout } from "../llm/base-provider.js";
import { getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { logger } from "../../lib/logger.js";
import type { DB } from "../../db/connection.js";
import {
  createGameStateStorage,
  parseStoredRulesetLive,
  parseStoredRulesetClocks,
} from "../storage/game-state.storage.js";
import { parseJsonField } from "../../routes/generate/generate-route-utils.js";
import { createGameWorldSnapshotsStorage } from "../storage/game-world-snapshots.storage.js";
import { resolveEffectiveSpatialState } from "../spatial-context/state-resolution.js";
import { createSpatialContextStorage } from "../storage/spatial-context.storage.js";
import { resolveOwnerSpatialProjection, formatOwnerSpatialBreadcrumb } from "../spatial-context/projection.js";
import { createCheckpointService } from "./checkpoint.service.js";
import { buildStructuredRecap, type Journal, createJournal } from "./journal.service.js";
import { buildJsonRepairPayload, type JsonRepairRouteResult } from "./game-request-results.js";
import {
  queueGameLorebookKeeperAfterConclusion,
  runGameLorebookKeeperAfterConclusion,
  hasGameLorebookKeeperEntryEnvelope,
  normalizeGameLorebookKeeperEntries,
  resolveGameLorebookKeeperBook,
  createGameLorebookKeeperEntries,
} from "./session-lorebook-keeper.js";
import { AppError } from "../../lib/app-error.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { buildCampaignProgressionPrompt } from "./gm-prompts.js";
import { fitMessagesToModelAccessContext } from "../generation/model-access-policy.js";
import type { MultiplayerService } from "../multiplayer/service.js";

export function createGameSessions(
  db: DB,
  options: { roomSessions?: Pick<MultiplayerService, "continueGameSession" | "gameChanged"> },
) {
  // A world being given to the game's latest session is given before this session starts from it.
  const startGameSession = ({ gameId, sourceChatId, connectionId }: z.infer<typeof gameRouteStartSessionSchema>) =>
    withWorldLock(`game:${gameId}`, async () => {
      const chats = createChatsStorage(db);
      const connections = createConnectionsStorage(db);

      const sessions = await chats.listByGroup(gameId);
      const latestSession = selectSessionForNextStart(sessions, sourceChatId);
      if (!latestSession) throw new Error("No previous session found for this game");

      const prevMeta = parseMeta(latestSession.metadata);
      assertSoloGameSettled(prevMeta);
      const shared = hostsLiveRoom(prevMeta);
      const previousRoom = prevMeta.multiplayer as MultiplayerStoredRoom | undefined;
      const formerHost = previousRoom?.role === "host" && previousRoom.status === "ended";
      if (
        (shared && !options.roomSessions) ||
        (!shared && !formerHost && (previousRoom || prevMeta.multiplayerSetup))
      ) {
        throw Object.assign(new Error("Start the next session from the live Game room."), { statusCode: 409 });
      }
      // The previous session's summary entries live in their own table (#10629); some carry over below.
      const previousSummaryEntries = await chats.getSummaryEntries(latestSession.id, latestSession.metadata);
      if (previousSummaryEntries.length) prevMeta.summaryEntries = previousSummaryEntries;
      const baseSessionName = latestSession.name.replace(/ — Session \d+$/, "");
      const latestStatus = (prevMeta.gameSessionStatus as string) || "active";
      const prevSetupConfig = (prevMeta.gameSetupConfig as GameSetupConfig | null) ?? null;
      const latestSessionCharacterIds = parseChatCharacterIds(latestSession.characterIds);
      const carriedPartyIds = prevSetupConfig
        ? reconcileGamePartyCharacterIds(prevMeta, prevSetupConfig, latestSessionCharacterIds)
        : latestSessionCharacterIds;
      const carriedSetupConfig = prevSetupConfig ? syncSetupConfigPartyIds(prevSetupConfig, carriedPartyIds) : null;
      const carriedChatCharacterIds = carriedPartyIds.filter((id) => !isPartyNpcId(id));
      const summaries = normalizeStoredSessionSummaries(prevMeta.gamePreviousSessionSummaries);
      const currentSessionNumber = latestStatus === "concluded" ? Math.max(summaries.length, 1) : summaries.length + 1;
      const expectedLatestSessionName = `${baseSessionName} — Session ${currentSessionNumber}`;

      // Never replace a live coordinator's roster, receipts or claims with an earlier metadata snapshot.
      if (!shared && !formerHost) {
        if (
          currentSessionNumber !== ((prevMeta.gameSessionNumber as number) || 0) ||
          summaries.length !== (((prevMeta.gamePreviousSessionSummaries as SessionSummary[]) || []).length ?? 0)
        ) {
          await chats.patchMetadata(latestSession.id, {
            gameSessionNumber: currentSessionNumber,
            gamePreviousSessionSummaries: summaries,
            ...(carriedSetupConfig ? { gameSetupConfig: carriedSetupConfig } : {}),
            gamePartyCharacterIds: carriedPartyIds,
          });
        } else if (carriedSetupConfig) {
          await chats.patchMetadata(latestSession.id, {
            gameSetupConfig: carriedSetupConfig,
            gamePartyCharacterIds: carriedPartyIds,
          });
        }

        if (latestSession.name !== expectedLatestSessionName) {
          await chats.update(latestSession.id, { name: expectedLatestSessionName });
        }

        if (
          JSON.stringify(parseChatCharacterIds(latestSession.characterIds)) !== JSON.stringify(carriedChatCharacterIds)
        ) {
          await chats.update(latestSession.id, { characterIds: carriedChatCharacterIds });
        }
      }

      if (
        latestStatus === "ready" ||
        latestStatus === "active" ||
        (previousRoom?.role === "host" && sourceChatId && latestSession.id !== sourceChatId)
      ) {
        const existingChat = await chats.getById(latestSession.id);
        if (!existingChat) throw new Error("Existing session not found");
        return { sessionChat: existingChat, sessionNumber: currentSessionNumber, recap: "" };
      }

      const sessionNumber = summaries.length + 1;
      const latestSessionMessages = await chats.listMessages(latestSession.id);
      let latestSessionEndingBeat: string | null = null;
      for (let i = latestSessionMessages.length - 1; i >= 0; i--) {
        const message = latestSessionMessages[i]!;
        if (typeof message.content !== "string" || !message.content.trim()) continue;
        if (message.role === "assistant") {
          latestSessionEndingBeat = message.content;
          break;
        }
        if (
          latestSessionEndingBeat == null &&
          message.role === "narrator" &&
          !/^\*\*Session \d+ Concluded\*\*/.test(message.content.trim())
        ) {
          latestSessionEndingBeat = message.content;
        }
      }

      // The ruleset's items, so what comes back from the detailed inventory is stacked as its item allows.
      const carryRules = await loadGameInventoryItemBook(db, { metadata: prevMeta }, "game-master");
      const {
        gameLastIllustrationTurn: _previousIllustrationTurn,
        gameLastIllustrationSessionNumber: _previousIllustrationSessionNumber,
        gameLastIllustrationTag: _previousIllustrationTag,
        branchName: _previousBranchName,
        gameSceneBackground: _previousSceneBackground,
        gameSceneMusic: _previousSceneMusic,
        gameSceneAmbient: _previousSceneAmbient,
        gameRecentMusic: _previousRecentMusic,
        gameRecentSpotifyTracks: _previousRecentSpotifyTracks,
        // #5406: the write-ordinal mirror is per-chat and never travels. A new session clones no
        // engine rows, so it has nothing to order against — carrying the previous session's
        // stamps into a chat whose counter starts at null would just make its first real writes
        // compare as older than the inherited ones. (allocateWriteOrdinal's mirror floor covers
        // the same hazard, but the mirror is meaningless here regardless.)
        [METADATA_WRITE_ORDINALS_KEY]: _previousWriteOrdinals,
        // The tellings of one of the previous session's turns: the stacks carry over, the record
        // of how that turn was told does not.
        gameInventoryTurn: _previousInventoryTurn,
        multiplayer: _previousRoom,
        multiplayerSetup: _previousRoomSetup,
        multiplayerSetupComplete: _previousRoomReady,
        multiplayerGameSetup: _previousGameSetup,
        multiplayerCharacterMemories: _previousMemories,
        multiplayerGameAppliedMessages: _previousApplied,
        multiplayerGameTurn: _previousTurn,
        multiplayerGamePending: _previousPending,
        ...previousSessionMeta
      } = prevMeta;
      // Advanced Memory's settings carry over; its progress and its own recaps of the previous
      // session's messages do not, so the new session builds its memory from its own story.
      const carryMeta = withoutSessionAdvancedMemory(previousSessionMeta);

      const sessionMeta = {
        ...carryMeta,
        gameId,
        ...(formerHost ? { gameSoloOriginChatId: latestSession.id } : {}),
        gameSessionNumber: sessionNumber,
        gameSessionStatus: "ready",
        gameCurrentSessionStartedAt: new Date().toISOString(),
        gameActiveState: "exploration",
        gamePartyChatId: null,
        gamePreviousSessionSummaries: summaries,
        // What the world's ledger read in the sessions before, and in this one: the new one goes on from it.
        gameLedgerCarry: carryWorldLedger(
          worldLedgerCarry(prevMeta.gameLedgerCarry),
          latestSessionMessages.filter(isGameMasterReply).map((message) => message.content),
        ),
        gameBonds: await carriedGameBonds(db, latestSession.id, prevMeta, latestSessionMessages),
        // What everyone remembers, with the player's edits folded in: the new session's edits start empty.
        gameMemories: readGameMemories(prevMeta, latestSessionMessages),
        gameMemoryEdits: {},
        // The last week whose companion time was told, so a week that began just before the new session is still told.
        gameBondToldWeek: carriedBondToldWeek(prevMeta, latestSessionMessages),
        gameDialogueChatId: null,
        gameCombatChatId: null,
        gameSceneBackground: null,
        gameSceneMusic: null,
        gameSceneAmbient: null,
        gameRecentMusic: [],
        gameRecentSpotifyTracks: [],
        ...(carriedSetupConfig ? { gameSetupConfig: carriedSetupConfig } : {}),
        gamePartyCharacterIds: carriedPartyIds,
        enableAgents: carriedSetupConfig?.enableAgents ?? prevMeta.enableAgents === true,
      };
      // Do not hold the room, combat or storage queues during the provider call.
      const fallbackRecap = `Session ${sessionNumber} begins. The adventure continues...`;
      let recapMessageId = "";
      let recapText = "";
      let recapThinking = "";
      if (summaries.length > 0) {
        try {
          const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
            connections,
            connectionId,
            connectionId || latestSession.connectionId,
          );
          const provider = await createGameMainProvider(connections, conn, baseUrl);

          const recapMessages: ChatMessage[] = [
            { role: "system", content: buildRecapPrompt(summaries, latestSessionEndingBeat) },
            { role: "user", content: "Generate the session recap." },
          ];

          const result = await runGameChatComplete(
            provider,
            recapMessages,
            gameGenOptions(
              conn.model,
              {
                temperature: 0.7,
                // Only the time limit stops it: a client that goes away (#10917) still gets its recap saved.
                signal: createResponseAbortTracker(null, getChatGenerationTimeoutMs(), "Game session recap", "chat")
                  .signal,
              },
              resolveStoredGameGenerationParameters(sessionMeta, defaultGenerationParameters),
              conn.provider,
            ),
            "Game session recap",
          );
          const recapExtraction = extractLeadingThinkingBlocks(result.content ?? "");
          recapText = recapExtraction.content;
          recapThinking = recapExtraction.thinking;
          if (recapThinking) {
            logger.debug("[game/session/start] Recap thinking (%d chars):\n%s", recapThinking.length, recapThinking);
          }
        } catch {
          recapText = fallbackRecap;
          recapThinking = "";
        }
      }
      if (shared && !recapText.trim()) recapText = fallbackRecap;

      const persistSession = async (db: DB, lobby?: MultiplayerStoredRoom) => {
        const chats = createChatsStorage(db);
        // Tracker edits made during the recap update the snapshot without touching chat metadata.
        const stateStore = createGameStateStorage(db);
        const previousState = await stateStore.getLatest(latestSession.id);
        const previousPresentCharacters = parseJsonField<any[]>(previousState?.presentCharacters, []);
        const previousWorldCustomFields = normalizeWorldCustomFields(
          parseJsonField<unknown[]>(previousState?.worldCustomFields, []),
        );
        const previousRecentEvents = parseJsonField<string[]>(previousState?.recentEvents, []);
        const previousPlayerStats = parseJsonField<Record<string, unknown> | null>(previousState?.playerStats, null);
        const previousPersonaStats = parseJsonField<any[] | null>(previousState?.personaStats, null);
        const previousPersonaPools = parseJsonField<any[] | null>(previousState?.personaPools, null);
        const previousHiddenTrackerFields = parseTrackerHiddenFields(previousState?.hiddenTrackerFields);
        // What the party carried comes back whatever the ruleset lets the Game Master add: a plain item
        // held before `native` was switched off is still held.
        const carriedInventory = carryGameInventory(
          prevMeta.gameInventory,
          previousPlayerStats?.inventory,
          carryRules && { ...carryRules, plain: "allow" },
        );
        const newChat = await chats.create({
          name: `${baseSessionName} — Session ${sessionNumber}`,
          mode: "game",
          characterIds: carriedChatCharacterIds,
          groupId: gameId,
          personaId: latestSession.personaId,
          promptPresetId: latestSession.promptPresetId,
          connectionId: connectionId || latestSession.connectionId,
        });
        if (!newChat) throw new Error("Failed to create new session chat");

        const updatedNewMeta: Record<string, unknown> = {
          ...parseMeta(newChat.metadata),
          ...sessionMeta,
          ...(carriedInventory.length > 0 ? { gameInventory: carriedInventory } : {}),
          // The items the Game Master invented come along while anyone still holds them: one nothing
          // holds is never read again. Without the ruleset to read them they are kept as saved, by the
          // same rule.
          ...(carryRules || prevMeta.gameInventedItems !== undefined
            ? {
                gameInventedItems: (carryRules
                  ? carryRules.inventedItems()
                  : Array.isArray(prevMeta.gameInventedItems)
                    ? (prevMeta.gameInventedItems as unknown[])
                    : []
                ).filter((made) => {
                  const id = made && typeof made === "object" ? (made as { id?: unknown }).id : undefined;
                  return (
                    typeof id === "string" &&
                    carriedInventory.some((stack) => stack.item === rulesetInventedItemRef(id))
                  );
                }),
              }
            : {}),
          ...(lobby
            ? {
                multiplayer: lobby,
                multiplayerSetup: true,
                multiplayerSetupComplete: true,
                multiplayerGameSetup: prevMeta.multiplayerGameSetup ?? { preferences: "" },
                multiplayerCharacterMemories: prevMeta.multiplayerCharacterMemories,
              }
            : {}),
        };
        // The new session plays in the same world: its snapshot comes with it, and the living world as
        // the sessions so far left it, which the new one folds on from.
        const worldSnapshots = createGameWorldSnapshotsStorage(db);
        if (await worldSnapshots.copy(latestSession.id, newChat.id)) {
          const sessionWorld = await loadGameWorld(db, latestSession.id, prevMeta);
          if (sessionWorld) {
            const sessionLedger = (await gameRepliesBefore(db, latestSession.id)).ledger;
            await worldSnapshots.setFold(newChat.id, worldFold(sessionWorld, sessionLedger));
          }
        }
        // The Journal can change the GM voice or reset it to null during the recap.
        // Serialize the handoff with those edits. The room coordinator already holds the source queue.
        const saveSessionMetadata = async () => {
          const previousChat = await chats.getById(latestSession.id);
          if (previousChat) {
            const freshMeta = parseMeta(previousChat.metadata);
            updatedNewMeta.gameGmVoice = freshMeta.gameGmVoice;
            // (and the memories with the Journal edits made while the recap was written,
            // read from the replies as they are now, so a swipe changed during the recap counts)
            const freshMessages = await chats.listMessages(latestSession.id);
            updatedNewMeta.gameMemories = readGameMemories(freshMeta, freshMessages);
          }
          await chats.updateMetadata(newChat.id, updatedNewMeta);
        };
        if (lobby) await saveSessionMetadata();
        else await withChatMetadataPatchQueue(latestSession.id, saveSessionMetadata);

        if (recapText) {
          try {
            const recapMsg = await chats.createMessage({
              chatId: newChat.id,
              role: "narrator",
              characterId: null,
              content: recapText,
            });
            recapMessageId = recapMsg?.id ?? "";
            if (lobby && !recapMessageId) throw new Error("Failed to save the room recap");
            if (recapMsg?.id && recapThinking) {
              await chats.updateMessageExtra(recapMsg.id, { thinking: recapThinking });
            }
          } catch (err) {
            if (lobby) throw err;
            logger.warn(err, "[game/session/start] Failed to persist recap message");
          }
        }

        let carriedStateSnapshotId = "";
        if (previousState) {
          try {
            const previousSpatialState = await resolveEffectiveSpatialState(latestSession.id, {}, prevMeta);
            if (previousSpatialState.definition?.enabled && previousSpatialState.currentLocationId) {
              await createSpatialContextStorage().replaceBootstrap({
                chatId: newChat.id,
                currentLocationId: previousSpatialState.currentLocationId,
                definitionRevision: previousSpatialState.definition.revision,
                source: "branch_copy",
                transitionCommandId: null,
                transitionPayloadHash: null,
              });
            }
            const ownerSpatialProjection = await resolveOwnerSpatialProjection(newChat.id, {}, updatedNewMeta);
            carriedStateSnapshotId = await stateStore.create({
              chatId: newChat.id,
              messageId: recapMessageId,
              swipeIndex: 0,
              date: previousState.date,
              time: previousState.time,
              location:
                ownerSpatialProjection?.ownerMode === "game"
                  ? formatOwnerSpatialBreadcrumb(ownerSpatialProjection)
                  : previousState.location,
              weather: previousState.weather,
              temperature: previousState.temperature,
              worldCustomFields: previousWorldCustomFields,
              presentCharacters: previousPresentCharacters,
              recentEvents: previousRecentEvents,
              playerStats: previousPlayerStats as any,
              personaStats: previousPersonaStats as any,
              personaPools: previousPersonaPools as any,
              hiddenTrackerFields: previousHiddenTrackerFields,
              // A new session continues with the party as the last one left it: spent slots stay
              // spent until a rest restores them.
              rulesetLive: parseStoredRulesetLive(previousState.rulesetLive),
              rulesetClocks: parseStoredRulesetClocks(previousState.rulesetClocks),
              committed: true,
            });
          } catch (err) {
            if (lobby) throw err;
            logger.warn(err, "[game/session/start] Failed to carry forward previous game state");
          }
        }

        // Auto-checkpoint at session start
        try {
          if (carriedStateSnapshotId) {
            const cpSvc = createCheckpointService(db);
            await cpSvc.create({
              chatId: newChat.id,
              snapshotId: carriedStateSnapshotId,
              messageId: recapMessageId,
              label: `Session ${sessionNumber} start`,
              triggerType: "session_start",
              location: previousState?.location,
              gameState: "exploration",
              weather: previousState?.weather,
              timeOfDay: previousState?.time,
            });
          }
        } catch {
          /* non-fatal */
        }

        const updatedChat = await chats.getById(newChat.id);
        if (!updatedChat) throw new Error("Failed to reload new session chat");

        return updatedChat;
      };

      const sessionChat = shared
        ? await options.roomSessions!.continueGameSession(latestSession, persistSession)
        : await persistSession(db);
      if (recapMessageId) mirrorGameMessageToDiscord(parseMeta(sessionChat.metadata), recapText, "Narrator");
      return { sessionChat, sessionNumber, recap: recapText };
    });

  const publishSessionSummary = async (
    chatId: string,
    meta: Record<string, unknown>,
    summary: SessionSummary,
    thinking?: string,
  ) => {
    const chats = createChatsStorage(db);
    const content = `**Session ${summary.sessionNumber} Concluded**\n\n${summary.summary}\n\n*Party Dynamics:* ${summary.partyDynamics}`;
    try {
      const message = await chats.createMessage({ chatId, role: "narrator", characterId: null, content });
      if (message?.id && thinking) await chats.updateMessageExtra(message.id, { thinking });
    } finally {
      // The room revision is already committed. Wake guests after the transcript write, even if it failed.
      options.roomSessions?.gameChanged(chatId);
    }
    mirrorGameMessageToDiscord(meta, content, "Narrator");
  };

  const concludeGameSession = async (
    { chatId, connectionId, streaming, nextSessionRequest }: z.infer<typeof gameRouteConcludeSessionSchema>,
    retainTask: (task: Promise<unknown>) => void,
  ) => {
    const trimmedNextSessionRequest = nextSessionRequest.trim();
    logger.info("[game/session/conclude] Starting manual conclude for chat %s", chatId);
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const alreadyConcludedSummary = getAlreadyConcludedSummary(meta);
    if (alreadyConcludedSummary) {
      logger.info("[game/session/conclude] Session already concluded for chat %s", chatId);
      return { summary: alreadyConcludedSummary, alreadyConcluded: true };
    }
    const roundId = assertRoundFinished(meta)?.round?.id;
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    const chatCharacterIds = parseChatCharacterIds(chat.characterIds);
    const syncedPartyIds = setupConfig
      ? reconcileGamePartyCharacterIds(meta, setupConfig, chatCharacterIds)
      : chatCharacterIds;
    const syncedSetupConfig = setupConfig ? syncSetupConfigPartyIds(setupConfig, syncedPartyIds) : null;
    const prevSummaries = normalizeStoredSessionSummaries(meta.gamePreviousSessionSummaries);
    const sessionNumber = prevSummaries.length + 1;

    const messages = await chats.listMessages(chatId);
    const relevantMessages = applyGameSegmentEditsForPrompt(messages, meta).filter(
      (message) => message.role !== "system",
    );
    const transcriptText = formatGameTranscript(relevantMessages);
    const journalRecap = buildStructuredRecap((meta.gameJournal as Journal | null) ?? createJournal(), sessionNumber);

    const gameStates = createGameStateStorage(db);
    const latestState = await gameStates.getLatest(chatId);

    const currentStoryArc = (meta.gameStoryArc as string) || null;
    const currentPlotTwists = Array.isArray(meta.gamePlotTwists) ? (meta.gamePlotTwists as string[]) : [];
    const currentPartyArcs = Array.isArray(meta.gamePartyArcs) ? normalizePartyArcPayload(meta.gamePartyArcs) : [];
    const currentMorale = normalizeMoraleValue(meta.gameMorale, 50);
    const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const currentCampaignPlan = currentGameCampaignPlan(meta);
    const currentNpcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, connectionId, chat);
    const conclusionGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
    const modelAccessPolicy = resolveGameModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      parameters: conclusionGenerationParameters,
    });
    const provider = await createGameMainProvider(connections, conn, baseUrl);

    const conclusionTimeoutMs = getChatGenerationTimeoutMs();
    // Only the time limit stops it: a client that goes away (#10901) still gets its summary saved. A model that
    // never answers runs this timer out before the Game wait, so it raises the same timeout (#10923).
    const conclusionAbort = createResponseAbortTracker(null, conclusionTimeoutMs, "Game session conclusion", "chat");
    const conclusionOptions = gameGenOptions(
      conn.model,
      {
        maxTokens: SESSION_CONCLUSION_DEFAULT_OUTPUT_TOKENS,
        temperature: 0.45,
        stream: streaming,
        signal: conclusionAbort.signal,
        ...(streaming ? { onToken: () => conclusionAbort.touch(), onThinking: () => conclusionAbort.touch() } : {}),
        onTokenKeepaliveOnly: true,
      },
      conclusionGenerationParameters,
      conn.provider,
    );
    const { messages: conclusionMessages, transcriptTruncated } = fitSessionConclusionMessages({
      sessionNumber,
      language: setupConfig?.language ?? null,
      contentBoundaries: resolveGameContentBoundaries(setupConfig),
      dm: gameDmSettingsFromMetadata(meta),
      journalRecap,
      transcriptText,
      transcriptMessageCount: relevantMessages.length,
      latestState,
      currentStoryArc,
      currentPlotTwists,
      currentPartyArcs,
      currentMorale,
      currentCards,
      currentCampaignPlan,
      currentNpcs,
      nextSessionRequest: trimmedNextSessionRequest || null,
      modelAccessPolicy,
      maxTokens: conclusionOptions.maxTokens,
    });
    if (transcriptTruncated) {
      logger.info(
        "[game/session/conclude] Transcript exceeded context for chat %s; trimmed only the middle of the transcript to fit.",
        chatId,
      );
    }

    const result = await withLlmRequestTimeout(conclusionTimeoutMs, () =>
      runGameChatComplete(
        provider,
        conclusionMessages,
        conclusionOptions,
        "Game session conclusion",
        conclusionTimeoutMs,
      ),
    );
    logger.info("[game/session/conclude] Conclusion generation completed for chat %s", chatId);
    const conclusionExtraction = extractLeadingThinkingBlocks(
      result.content ?? "",
      conclusionGenerationParameters?.customThinkingTags,
    );
    if (conclusionExtraction.thinking) {
      logger.debug(
        "[game/session/conclude] Thinking tokens (%d chars):\n%s",
        conclusionExtraction.thinking.length,
        conclusionExtraction.thinking,
      );
    }

    assertCompleteGameJson(conclusionExtraction.content, result.finishReason);
    let appliedConclusion: SessionConclusionApplication;
    try {
      const parsedConclusion = parseJSON(conclusionExtraction.content) as Record<string, unknown>;
      appliedConclusion = applySessionConclusionPayload(parsedConclusion, {
        sessionNumber,
        nextSessionRequest: trimmedNextSessionRequest || null,
        currentStoryArc,
        currentPlotTwists,
        currentPartyArcs,
        currentMorale,
        currentCards,
      });
      if (appliedConclusion.updatedCardCount > 0) {
        logger.info(
          `[session/conclude] Updated ${appliedConclusion.updatedCardCount} character cards after session ${sessionNumber}`,
        );
      }
    } catch (err) {
      logger.warn(err, "[session/conclude] Combined session conclusion parsing failed");
      return {
        type: "json_repair",
        error: "The generated session conclusion was not valid JSON.",
        repair: buildJsonRepairPayload({
          kind: "session_conclusion",
          title: `Repair session ${sessionNumber} summary JSON`,
          rawJson: conclusionExtraction.content,
          applyEndpoint: "/game/session/conclude/apply-json",
          applyBody: { chatId, roundId, connectionId: conn.id, nextSessionRequest: trimmedNextSessionRequest },
        }),
      } satisfies JsonRepairRouteResult;
    }

    let conclusionWasStored = false;
    let storedConclusionSummary = appliedConclusion.summary;
    await chats.patchMetadata(chatId, (freshMeta) => {
      const freshSummaries = normalizeStoredSessionSummaries(freshMeta.gamePreviousSessionSummaries);
      const existingSummary = findSessionSummaryForNumber(freshSummaries, sessionNumber);
      if (existingSummary) {
        storedConclusionSummary = existingSummary;
        return {};
      }

      const room = assertRoundFinished(freshMeta, meta);
      conclusionWasStored = true;
      return {
        ...(room && { multiplayer: { ...room, revision: room.revision + 1 } }),
        ...(syncedSetupConfig ? { gameSetupConfig: keepFreshClassicSetup(syncedSetupConfig, freshMeta) } : {}),
        gamePartyCharacterIds: syncedPartyIds,
        gameSessionNumber: sessionNumber,
        gameSessionStatus: "concluded",
        gameStoryArc: appliedConclusion.updatedStoryArc,
        gamePlotTwists: appliedConclusion.updatedPlotTwists,
        gamePartyArcs: appliedConclusion.updatedPartyArcs,
        gamePreviousSessionSummaries: [...freshSummaries, appliedConclusion.summary],
        gameCharacterCards: keepFreshGameOwnedCardFields(appliedConclusion.updatedCards, freshMeta.gameCharacterCards),
        ...buildSessionPlanMetadataUpdates(freshMeta, appliedConclusion),
        ...buildMoraleMetadataUpdates(freshMeta, appliedConclusion.updatedMorale),
      };
    });
    if (!conclusionWasStored) {
      logger.info("[game/session/conclude] Session %d was already concluded for chat %s", sessionNumber, chatId);
      return { summary: storedConclusionSummary, alreadyConcluded: true };
    }

    await publishSessionSummary(chatId, meta, appliedConclusion.summary, conclusionExtraction.thinking);

    // Push an OOC influence to the connected conversation if linked
    if (chat.connectedChatId) {
      await chats.createInfluence(
        chatId,
        chat.connectedChatId as string,
        `Game session ${sessionNumber} just concluded. Summary: ${appliedConclusion.summary.summary}${
          appliedConclusion.summary.keyDiscoveries.length
            ? ` Key discoveries: ${appliedConclusion.summary.keyDiscoveries.join(", ")}`
            : ""
        }`,
      );
    }

    // Auto-checkpoint at session end
    try {
      if (latestState) {
        const cpSvc = createCheckpointService(db);
        await cpSvc.create({
          chatId,
          snapshotId: latestState.id,
          messageId: latestState.messageId,
          label: `Session ${sessionNumber} end`,
          triggerType: "session_end",
          location: latestState.location,
          gameState: (meta.gameActiveState as string) ?? "exploration",
          weather: latestState.weather,
          timeOfDay: latestState.time,
        });
      }
    } catch {
      /* non-fatal */
    }

    retainTask(
      queueGameLorebookKeeperAfterConclusion({
        db: db,
        chatId,
        connectionId: conn.id,
        sessionNumber,
        sessionSummary: appliedConclusion.summary,
        streaming,
      }),
    );

    logger.info("[game/session/conclude] Session %d concluded for chat %s", sessionNumber, chatId);
    return { summary: appliedConclusion.summary };
  };

  const applySessionConclusionJson = async (
    {
      chatId,
      roundId,
      rawJson,
      connectionId,
      nextSessionRequest,
    }: z.infer<typeof gameRouteJsonRepairApplySchema> & { roundId?: string },
    retainTask: (task: Promise<unknown>) => void,
  ) => {
    const trimmedNextSessionRequest = nextSessionRequest.trim();
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const alreadyConcludedSummary = getAlreadyConcludedSummary(meta);
    if (alreadyConcludedSummary) {
      logger.info("[game/session/conclude/apply-json] Session already concluded for chat %s", chatId);
      return { summary: alreadyConcludedSummary, alreadyConcluded: true };
    }
    assertRoundFinished(meta, meta, roundId ?? null);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    const chatCharacterIds = parseChatCharacterIds(chat.characterIds);
    const syncedPartyIds = setupConfig
      ? reconcileGamePartyCharacterIds(meta, setupConfig, chatCharacterIds)
      : chatCharacterIds;
    const syncedSetupConfig = setupConfig ? syncSetupConfigPartyIds(setupConfig, syncedPartyIds) : null;
    const prevSummaries = normalizeStoredSessionSummaries(meta.gamePreviousSessionSummaries);
    const sessionNumber = prevSummaries.length + 1;
    const currentStoryArc = (meta.gameStoryArc as string) || null;
    const currentPlotTwists = Array.isArray(meta.gamePlotTwists) ? (meta.gamePlotTwists as string[]) : [];
    const currentPartyArcs = Array.isArray(meta.gamePartyArcs) ? normalizePartyArcPayload(meta.gamePartyArcs) : [];
    const currentMorale = normalizeMoraleValue(meta.gameMorale, 50);
    const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    let appliedConclusion: SessionConclusionApplication;
    try {
      const parsedConclusion = parseJSON(rawJson) as Record<string, unknown>;
      appliedConclusion = applySessionConclusionPayload(parsedConclusion, {
        sessionNumber,
        nextSessionRequest: trimmedNextSessionRequest || null,
        currentStoryArc,
        currentPlotTwists,
        currentPartyArcs,
        currentMorale,
        currentCards,
      });
    } catch (err) {
      logger.warn(err, "[session/conclude/apply-json] Repaired session conclusion JSON still failed to parse");
      return {
        type: "json_repair",
        error: "The edited session conclusion JSON is still invalid.",
        repair: buildJsonRepairPayload({
          kind: "session_conclusion",
          title: `Repair session ${sessionNumber} summary JSON`,
          rawJson,
          applyEndpoint: "/game/session/conclude/apply-json",
          applyBody: { chatId, roundId, connectionId, nextSessionRequest: trimmedNextSessionRequest },
        }),
      } satisfies JsonRepairRouteResult;
    }

    let conclusionWasStored = false;
    let storedConclusionSummary = appliedConclusion.summary;
    await chats.patchMetadata(chatId, (freshMeta) => {
      const freshSummaries = normalizeStoredSessionSummaries(freshMeta.gamePreviousSessionSummaries);
      const existingSummary = findSessionSummaryForNumber(freshSummaries, sessionNumber);
      if (existingSummary) {
        storedConclusionSummary = existingSummary;
        return {};
      }

      const room = assertRoundFinished(freshMeta, meta, roundId ?? null);
      conclusionWasStored = true;
      return {
        ...(room && { multiplayer: { ...room, revision: room.revision + 1 } }),
        ...(syncedSetupConfig ? { gameSetupConfig: keepFreshClassicSetup(syncedSetupConfig, freshMeta) } : {}),
        gamePartyCharacterIds: syncedPartyIds,
        gameSessionNumber: sessionNumber,
        gameSessionStatus: "concluded",
        gameStoryArc: appliedConclusion.updatedStoryArc,
        gamePlotTwists: appliedConclusion.updatedPlotTwists,
        gamePartyArcs: appliedConclusion.updatedPartyArcs,
        gamePreviousSessionSummaries: [...freshSummaries, appliedConclusion.summary],
        gameCharacterCards: keepFreshGameOwnedCardFields(appliedConclusion.updatedCards, freshMeta.gameCharacterCards),
        ...buildSessionPlanMetadataUpdates(freshMeta, appliedConclusion),
        ...buildMoraleMetadataUpdates(freshMeta, appliedConclusion.updatedMorale),
      };
    });
    if (!conclusionWasStored) {
      logger.info(
        "[game/session/conclude/apply-json] Session %d was already concluded for chat %s",
        sessionNumber,
        chatId,
      );
      return { summary: storedConclusionSummary, alreadyConcluded: true };
    }

    await publishSessionSummary(chatId, meta, appliedConclusion.summary);

    if (chat.connectedChatId) {
      await chats.createInfluence(
        chatId,
        chat.connectedChatId as string,
        `Game session ${sessionNumber} just concluded. Summary: ${appliedConclusion.summary.summary}${
          appliedConclusion.summary.keyDiscoveries.length
            ? ` Key discoveries: ${appliedConclusion.summary.keyDiscoveries.join(", ")}`
            : ""
        }`,
      );
    }

    try {
      const latestState = await createGameStateStorage(db).getLatest(chatId);
      if (latestState) {
        const cpSvc = createCheckpointService(db);
        await cpSvc.create({
          chatId,
          snapshotId: latestState.id,
          messageId: latestState.messageId,
          label: `Session ${sessionNumber} end`,
          triggerType: "session_end",
          location: latestState.location,
          gameState: (meta.gameActiveState as string) ?? "exploration",
          weather: latestState.weather,
          timeOfDay: latestState.time,
        });
      }
    } catch {
      /* non-fatal */
    }

    retainTask(
      queueGameLorebookKeeperAfterConclusion({
        db: db,
        chatId,
        connectionId,
        sessionNumber,
        sessionSummary: appliedConclusion.summary,
      }),
    );

    return { summary: appliedConclusion.summary };
  };

  const regenerateSessionLorebook = async ({
    chatId,
    connectionId,
    sessionNumber: requestedSessionNumber,
    streaming,
  }: z.infer<typeof gameRouteRegenerateSessionLorebookSchema>): Promise<unknown> => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");
    if ((chat.mode as string) !== "game") throw new Error("Lorebook Keeper retry is only available in game mode");

    const meta = parseMeta(chat.metadata);
    if (meta.gameLorebookKeeperEnabled !== true) {
      throw new Error("Game Lorebook Keeper is not enabled for this game");
    }

    const summaries = normalizeStoredSessionSummaries(meta.gamePreviousSessionSummaries);
    const sessionNumber = requestedSessionNumber ?? summaries.length;
    const summary = summaries[sessionNumber - 1];
    if (!summary) throw new Error("Session summary not found");

    // Only the time limit stops it: a client that goes away (#10917) still gets its entries saved.
    const lorebookKeeperAbort = createResponseAbortTracker(
      null,
      getChatGenerationTimeoutMs(),
      "Game lorebook keeper regeneration",
      "chat",
    );
    const result = await runGameLorebookKeeperAfterConclusion({
      db: db,
      chatId,
      connectionId,
      sessionNumber,
      sessionSummary: summary,
      replaceExistingSessionEntries: true,
      streaming,
      signal: lorebookKeeperAbort.signal,
      onToken: () => lorebookKeeperAbort.touch(),
    });

    if (result.status === "failed") {
      if (result.rawJson) {
        return {
          type: "json_repair",
          error: result.error || "Game Lorebook Keeper returned invalid JSON.",
          repair: buildJsonRepairPayload({
            kind: "lorebook_keeper",
            title: `Repair session ${sessionNumber} lorebook JSON`,
            rawJson: result.rawJson,
            applyEndpoint: "/game/session/lorebook-keeper/apply-json",
            applyBody: { chatId, connectionId, sessionNumber },
          }),
        } satisfies JsonRepairRouteResult;
      }
      // A failure the client can explain, such as the 504 generation_timeout (#10939), is answered as itself.
      if (result.cause instanceof AppError) throw result.cause;
      throw new Error(result.error || "Game Lorebook Keeper failed");
    }
    if (result.status === "skipped") {
      throw new Error(result.reason || "Game Lorebook Keeper did not run");
    }

    return {
      sessionNumber,
      lorebookId: result.lorebookId,
      entryCount: result.entryCount,
    };
  };

  const applyLorebookKeeperJson = async ({
    chatId,
    rawJson,
    sessionNumber,
  }: z.infer<typeof gameRouteJsonRepairApplySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");
    if ((chat.mode as string) !== "game") throw new Error("Lorebook Keeper repair is only available in game mode");

    const meta = parseMeta(chat.metadata);
    if (meta.gameLorebookKeeperEnabled !== true) {
      throw new Error("Game Lorebook Keeper is not enabled for this game");
    }
    if (!sessionNumber) throw new Error("Session number is required for Lorebook Keeper repair");

    let parsed: Record<string, unknown>;
    try {
      parsed = parseJSON(rawJson) as Record<string, unknown>;
    } catch (err) {
      logger.warn(err, "[game/lorebook-keeper/apply-json] Repaired lorebook JSON still failed to parse");
      return {
        type: "json_repair",
        error: "The edited Lorebook Keeper JSON is still invalid.",
        repair: buildJsonRepairPayload({
          kind: "lorebook_keeper",
          title: `Repair session ${sessionNumber} lorebook JSON`,
          rawJson,
          applyEndpoint: "/game/session/lorebook-keeper/apply-json",
          applyBody: { chatId, sessionNumber },
        }),
      } satisfies JsonRepairRouteResult;
    }

    if (!hasGameLorebookKeeperEntryEnvelope(parsed)) {
      throw new Error("Lorebook Keeper JSON must include an entries or updates array.");
    }
    const entries = normalizeGameLorebookKeeperEntries(parsed);
    const lorebooksStore = createLorebooksStorage(db);
    const lorebook = await resolveGameLorebookKeeperBook({ lorebooksStore, chat, meta });
    if (!lorebook?.id) throw new Error("Could not resolve target lorebook.");

    const createdCount = await createGameLorebookKeeperEntries({
      lorebooksStore,
      lorebookId: lorebook.id,
      sessionNumber,
      entries,
      replaceExistingSessionEntries: true,
    });

    await chats.patchMetadata(chatId, (current) => {
      const activeLorebookIds = Array.isArray(current.activeLorebookIds)
        ? current.activeLorebookIds.filter((id): id is string => typeof id === "string")
        : [];
      return {
        gameLorebookKeeperLorebookId: lorebook.id,
        activeLorebookIds: Array.from(new Set([...activeLorebookIds, lorebook.id])),
        gameLorebookKeeperLastRun: {
          sessionNumber,
          status: "success",
          updatedAt: new Date().toISOString(),
          lorebookId: lorebook.id,
          entryCount: createdCount,
        },
      };
    });

    return { sessionNumber, lorebookId: lorebook.id, entryCount: createdCount };
  };

  const regenerateSessionConclusion = async ({
    chatId,
    connectionId,
    sessionNumber,
    streaming,
  }: z.infer<typeof gameRouteRegenerateSessionConclusionSchema>): Promise<unknown> => {
    logger.info("[game/session/regenerate-conclusion] Regenerating session %s for chat %s", sessionNumber, chatId);
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    const prevSummaries = normalizeStoredSessionSummaries(meta.gamePreviousSessionSummaries);
    const targetIndex = sessionNumber - 1;
    if (targetIndex < 0 || targetIndex >= prevSummaries.length) {
      throw new Error("Session summary not found");
    }
    const existingNextSessionRequest = prevSummaries[targetIndex]?.nextSessionRequest?.trim() || null;

    const messages = await chats.listMessages(chatId);
    const conclusionHeader = `**Session ${sessionNumber} Concluded**`;
    const relevantMessages = applyGameSegmentEditsForPrompt(messages, meta).filter(
      (message) => message.role !== "system" && !isSessionConclusionMessage(message.content),
    );
    const transcriptText = formatGameTranscript(relevantMessages);
    const journalRecap = buildStructuredRecap((meta.gameJournal as Journal | null) ?? createJournal(), sessionNumber);

    const gameStates = createGameStateStorage(db);
    const latestState = await gameStates.getLatest(chatId);

    const currentStoryArc = (meta.gameStoryArc as string) || null;
    const currentPlotTwists = Array.isArray(meta.gamePlotTwists) ? (meta.gamePlotTwists as string[]) : [];
    const currentPartyArcs = Array.isArray(meta.gamePartyArcs) ? normalizePartyArcPayload(meta.gamePartyArcs) : [];
    const currentMorale = normalizeMoraleValue(meta.gameMorale, 50);
    const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const currentCampaignPlan = currentGameCampaignPlan(meta);
    const currentNpcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, connectionId, chat);
    const conclusionGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
    const modelAccessPolicy = resolveGameModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      parameters: conclusionGenerationParameters,
    });
    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const conclusionTimeoutMs = getChatGenerationTimeoutMs();
    // Only the time limit stops it: a client that goes away (#10917) still gets its summary saved.
    const conclusionAbort = createResponseAbortTracker(
      null,
      conclusionTimeoutMs,
      "Game session conclusion regeneration",
      "chat",
    );
    const conclusionOptions = gameGenOptions(
      conn.model,
      {
        maxTokens: SESSION_CONCLUSION_DEFAULT_OUTPUT_TOKENS,
        temperature: 0.45,
        stream: streaming,
        signal: conclusionAbort.signal,
        ...(streaming ? { onToken: () => conclusionAbort.touch(), onThinking: () => conclusionAbort.touch() } : {}),
        onTokenKeepaliveOnly: true,
      },
      conclusionGenerationParameters,
      conn.provider,
    );
    const { messages: conclusionMessages, transcriptTruncated } = fitSessionConclusionMessages({
      sessionNumber,
      language: setupConfig?.language ?? null,
      contentBoundaries: resolveGameContentBoundaries(setupConfig),
      dm: gameDmSettingsFromMetadata(meta),
      journalRecap,
      transcriptText,
      transcriptMessageCount: relevantMessages.length,
      latestState,
      currentStoryArc,
      currentPlotTwists,
      currentPartyArcs,
      currentMorale,
      currentCards,
      currentCampaignPlan,
      currentNpcs,
      nextSessionRequest: existingNextSessionRequest,
      modelAccessPolicy,
      maxTokens: conclusionOptions.maxTokens,
    });
    if (transcriptTruncated) {
      logger.info(
        "[game/session/regenerate-conclusion] Transcript exceeded context for chat %s; trimmed only the middle of the transcript to fit.",
        chatId,
      );
    }

    const result = await withLlmRequestTimeout(conclusionTimeoutMs, () =>
      runGameChatComplete(
        provider,
        conclusionMessages,
        conclusionOptions,
        "Game session conclusion regeneration",
        conclusionTimeoutMs,
      ),
    );
    const conclusionExtraction = extractLeadingThinkingBlocks(
      result.content ?? "",
      conclusionGenerationParameters?.customThinkingTags,
    );
    assertCompleteGameJson(conclusionExtraction.content, result.finishReason);
    let appliedConclusion: SessionConclusionApplication;
    try {
      const parsedConclusion = parseJSON(conclusionExtraction.content) as Record<string, unknown>;
      appliedConclusion = applySessionConclusionPayload(parsedConclusion, {
        sessionNumber,
        nextSessionRequest: existingNextSessionRequest,
        currentStoryArc,
        currentPlotTwists,
        currentPartyArcs,
        currentMorale,
        currentCards,
      });
      if (appliedConclusion.updatedCardCount > 0) {
        logger.info(
          "[session/regenerate-conclusion] Updated %d character cards for session %d",
          appliedConclusion.updatedCardCount,
          sessionNumber,
        );
      }
    } catch (err) {
      logger.warn(err, "[session/regenerate-conclusion] Session conclusion parsing failed");
      return {
        type: "json_repair",
        error: "The regenerated conclusion was not valid JSON.",
        repair: buildJsonRepairPayload({
          kind: "session_conclusion",
          title: `Repair session ${sessionNumber} summary JSON`,
          rawJson: conclusionExtraction.content,
          applyEndpoint: "/game/session/regenerate-conclusion/apply-json",
          applyBody: { chatId, sessionNumber },
        }),
      } satisfies JsonRepairRouteResult;
    }

    await chats.patchMetadata(chatId, (freshMeta) => {
      const freshSummaries = normalizeStoredSessionSummaries(freshMeta.gamePreviousSessionSummaries);
      if (!findSessionSummaryForNumber(freshSummaries, sessionNumber)) {
        throw new Error("Session summary not found");
      }
      const nextSummaries = freshSummaries.map((existingSummary) =>
        existingSummary.sessionNumber === sessionNumber ? appliedConclusion.summary : existingSummary,
      );
      return {
        gameStoryArc: appliedConclusion.updatedStoryArc,
        gamePlotTwists: appliedConclusion.updatedPlotTwists,
        gamePartyArcs: appliedConclusion.updatedPartyArcs,
        gamePreviousSessionSummaries: nextSummaries,
        gameCharacterCards: keepFreshGameOwnedCardFields(appliedConclusion.updatedCards, freshMeta.gameCharacterCards),
        ...buildSessionPlanMetadataUpdates(freshMeta, appliedConclusion),
        ...buildMoraleMetadataUpdates(freshMeta, appliedConclusion.updatedMorale),
      };
    });

    const nextContent = `**Session ${sessionNumber} Concluded**\n\n${appliedConclusion.summary.summary}\n\n*Party Dynamics:* ${appliedConclusion.summary.partyDynamics}`;
    const existingConclusionMessage = [...messages]
      .reverse()
      .find((message) => message.role === "narrator" && message.content.trim().startsWith(conclusionHeader));
    if (existingConclusionMessage) {
      await chats.updateMessageContent(existingConclusionMessage.id, nextContent);
      if (conclusionExtraction.thinking) {
        await chats.updateMessageExtra(existingConclusionMessage.id, { thinking: conclusionExtraction.thinking });
      }
    }

    return { summary: appliedConclusion.summary };
  };

  const applyRegeneratedConclusionJson = async ({
    chatId,
    rawJson,
    sessionNumber,
  }: z.infer<typeof gameRouteJsonRepairApplySchema>) => {
    if (!sessionNumber) throw new Error("Session number is required");
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const prevSummaries = normalizeStoredSessionSummaries(meta.gamePreviousSessionSummaries);
    const targetIndex = sessionNumber - 1;
    if (targetIndex < 0 || targetIndex >= prevSummaries.length) {
      throw new Error("Session summary not found");
    }
    const existingNextSessionRequest = prevSummaries[targetIndex]?.nextSessionRequest?.trim() || null;
    const currentStoryArc = (meta.gameStoryArc as string) || null;
    const currentPlotTwists = Array.isArray(meta.gamePlotTwists) ? (meta.gamePlotTwists as string[]) : [];
    const currentPartyArcs = Array.isArray(meta.gamePartyArcs) ? normalizePartyArcPayload(meta.gamePartyArcs) : [];
    const currentMorale = normalizeMoraleValue(meta.gameMorale, 50);
    const currentCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    let appliedConclusion: SessionConclusionApplication;
    try {
      const parsedConclusion = parseJSON(rawJson) as Record<string, unknown>;
      appliedConclusion = applySessionConclusionPayload(parsedConclusion, {
        sessionNumber,
        nextSessionRequest: existingNextSessionRequest,
        currentStoryArc,
        currentPlotTwists,
        currentPartyArcs,
        currentMorale,
        currentCards,
      });
    } catch (err) {
      logger.warn(err, "[session/regenerate-conclusion/apply-json] Repaired session JSON still failed to parse");
      return {
        type: "json_repair",
        error: "The edited session summary JSON is still invalid.",
        repair: buildJsonRepairPayload({
          kind: "session_conclusion",
          title: `Repair session ${sessionNumber} summary JSON`,
          rawJson,
          applyEndpoint: "/game/session/regenerate-conclusion/apply-json",
          applyBody: { chatId, sessionNumber },
        }),
      } satisfies JsonRepairRouteResult;
    }

    await chats.patchMetadata(chatId, (freshMeta) => {
      const freshSummaries = normalizeStoredSessionSummaries(freshMeta.gamePreviousSessionSummaries);
      if (!findSessionSummaryForNumber(freshSummaries, sessionNumber)) {
        throw new Error("Session summary not found");
      }
      const nextSummaries = freshSummaries.map((existingSummary) =>
        existingSummary.sessionNumber === sessionNumber ? appliedConclusion.summary : existingSummary,
      );
      return {
        gameStoryArc: appliedConclusion.updatedStoryArc,
        gamePlotTwists: appliedConclusion.updatedPlotTwists,
        gamePartyArcs: appliedConclusion.updatedPartyArcs,
        gamePreviousSessionSummaries: nextSummaries,
        gameCharacterCards: keepFreshGameOwnedCardFields(appliedConclusion.updatedCards, freshMeta.gameCharacterCards),
        ...buildSessionPlanMetadataUpdates(freshMeta, appliedConclusion),
        ...buildMoraleMetadataUpdates(freshMeta, appliedConclusion.updatedMorale),
      };
    });

    const conclusionHeader = `**Session ${sessionNumber} Concluded**`;
    const nextContent = `**Session ${sessionNumber} Concluded**\n\n${appliedConclusion.summary.summary}\n\n*Party Dynamics:* ${appliedConclusion.summary.partyDynamics}`;
    const messages = await chats.listMessages(chatId);
    const existingConclusionMessage = [...messages]
      .reverse()
      .find((message) => message.role === "narrator" && message.content.trim().startsWith(conclusionHeader));
    if (existingConclusionMessage) {
      await chats.updateMessageContent(existingConclusionMessage.id, nextContent);
    }

    return { summary: appliedConclusion.summary };
  };

  const updateCampaignProgression = async ({
    chatId,
    connectionId,
    sessionNumber,
    streaming,
  }: z.infer<typeof gameRouteUpdateCampaignProgressionSchema>): Promise<unknown> => {
    logger.info(
      "[game/session/update-campaign-progression] Updating campaign progression from session %s for chat %s",
      sessionNumber,
      chatId,
    );
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);

    const currentChat = await chats.getById(chatId);
    if (!currentChat) throw new Error("Chat not found");
    if ((currentChat.mode as string) !== "game")
      throw new Error("Campaign progression can only be updated in game mode");

    const currentMeta = parseMeta(currentChat.metadata);
    const gameId = (currentMeta.gameId as string) || currentChat.groupId || currentChat.id;
    const sessions = await chats.listByGroup(gameId);
    const gameSessions = sessions
      .filter((session) => (session.mode as string) === "game")
      .sort((a, b) => {
        const aMeta = parseMeta(a.metadata);
        const bMeta = parseMeta(b.metadata);
        return ((aMeta.gameSessionNumber as number) || 0) - ((bMeta.gameSessionNumber as number) || 0);
      });
    const targetSession =
      gameSessions.find(
        (session) => ((parseMeta(session.metadata).gameSessionNumber as number) || 0) === sessionNumber,
      ) ?? (sessionNumber === ((currentMeta.gameSessionNumber as number) || 0) ? currentChat : null);
    if (!targetSession) throw new Error("Session not found");

    const targetMeta = parseMeta(targetSession.metadata);
    const setupConfig =
      (currentMeta.gameSetupConfig as GameSetupConfig | null) ?? (targetMeta.gameSetupConfig as GameSetupConfig | null);
    const targetMessages = await chats.listMessages(targetSession.id);
    const relevantMessages = applyGameSegmentEditsForPrompt(targetMessages, targetMeta).filter(
      (message) => message.role !== "system" && !isSessionConclusionMessage(message.content),
    );
    const transcriptText = formatGameTranscript(relevantMessages, { dmNotes: "drop" });
    if (!transcriptText.trim()) throw new Error("Selected session has no transcript to analyze");

    const gameStates = createGameStateStorage(db);
    const latestState = await gameStates.getLatest(targetSession.id);
    const journalRecap = buildStructuredRecap(
      (targetMeta.gameJournal as Journal | null) ?? createJournal(),
      sessionNumber,
    );
    const currentProgression: CampaignProgressionState = {
      storyArc: (currentMeta.gameStoryArc as string) || null,
      plotTwists: Array.isArray(currentMeta.gamePlotTwists) ? (currentMeta.gamePlotTwists as string[]) : [],
      partyArcs: Array.isArray(currentMeta.gamePartyArcs) ? normalizePartyArcPayload(currentMeta.gamePartyArcs) : [],
    };

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      connectionId,
      currentChat,
    );
    const progressionGenerationParameters = resolveStoredGameGenerationParameters(
      currentMeta,
      defaultGenerationParameters,
    );
    const provider = await createGameMainProvider(connections, conn, baseUrl);
    // Only the time limit stops it: a client that goes away (#10917) still gets its plot arcs saved.
    const progressionAbort = createResponseAbortTracker(
      null,
      getChatGenerationTimeoutMs(),
      "Game campaign progression update",
      "chat",
    );
    const progressionOptions = gameGenOptions(
      conn.model,
      {
        maxTokens: CAMPAIGN_PROGRESSION_DEFAULT_OUTPUT_TOKENS,
        temperature: 0.35,
        stream: streaming,
        signal: progressionAbort.signal,
        ...(streaming ? { onToken: () => progressionAbort.touch(), onThinking: () => progressionAbort.touch() } : {}),
        onTokenKeepaliveOnly: true,
      },
      progressionGenerationParameters,
      conn.provider,
    );
    const modelAccessPolicy = resolveGameModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      parameters: progressionGenerationParameters,
    });
    const userLines = [
      `Session ${sessionNumber} journal recap:`,
      journalRecap,
      "",
      `Session ${sessionNumber} transcript (${relevantMessages.length} messages):`,
      transcriptText,
      "",
      "Current story arc:",
      currentProgression.storyArc ?? "",
      "",
      "Current plot twists:",
      JSON.stringify(currentProgression.plotTwists, null, 2),
      "",
      "Current party arcs:",
      JSON.stringify(currentProgression.partyArcs, null, 2),
    ];
    if (latestState) {
      userLines.push("", "Latest state from the selected session:", JSON.stringify(latestState, null, 2));
    }
    userLines.push(
      "",
      "Update only the campaign progression fields. Treat the completed session as seed material for FUTURE secret GM planning: evolve the story arc, add or sharpen future twists/hooks, and advance party arcs without merely restating the current state. Return full updated values.",
    );

    const progressionMessages: ChatMessage[] = [
      {
        role: "system",
        content: buildCampaignProgressionPrompt(
          setupConfig?.language ?? null,
          resolveGameContentBoundaries(setupConfig),
        ),
      },
      { role: "user", content: userLines.join("\n") },
    ];
    const fit = fitMessagesToModelAccessContext({
      messages: progressionMessages,
      policy: modelAccessPolicy,
      maxTokens: progressionOptions.maxTokens,
    });
    if (fit.trimmed) {
      logger.info(
        "[game/session/update-campaign-progression] Context trimmed while updating session %s for chat %s",
        sessionNumber,
        chatId,
      );
    }

    const result = await runGameChatComplete(
      provider,
      fit.trimmed ? fit.messages : progressionMessages,
      progressionOptions,
      "Game campaign progression update",
    );
    const rawProgressionContent = result.content ?? "";
    const extraction = extractLeadingThinkingBlocks(
      rawProgressionContent,
      progressionGenerationParameters?.customThinkingTags,
    );
    logger.info(
      "[game/session/update-campaign-progression] Response length=%d chars, extracted=%d chars, maxTokens=%d",
      rawProgressionContent.length,
      extraction.content.length,
      progressionOptions.maxTokens ?? 0,
    );
    assertCompleteGameJson(extraction.content, result.finishReason);
    let updatedProgression: CampaignProgressionState;
    try {
      const parsedProgression = parseJSON(extraction.content) as Record<string, unknown>;
      updatedProgression = applyCampaignProgressionPayload(parsedProgression, currentProgression);
    } catch (err) {
      logger.warn(
        err,
        "[game/session/update-campaign-progression] Campaign progression parsing failed (chars=%d)",
        extraction.content.length,
      );
      if (logger.isLevelEnabled("debug")) {
        logger.debug(
          "[game/session/update-campaign-progression] Invalid JSON tail (debug): %s",
          extraction.content.slice(-200),
        );
      }
      return {
        type: "json_repair",
        error: "The campaign progression update was not valid JSON.",
        repair: buildJsonRepairPayload({
          kind: "campaign_progression",
          title: `Repair session ${sessionNumber} plot JSON`,
          rawJson: extraction.content,
          applyEndpoint: "/game/session/update-campaign-progression/apply-json",
          applyBody: { chatId, sessionNumber },
        }),
      } satisfies JsonRepairRouteResult;
    }

    // Only the plot fields, into the metadata as it is now: the model call can take minutes, and what was saved
    // meanwhile, such as player notes, stays (#10917).
    for (const sessionId of new Set([currentChat.id, targetSession.id])) {
      await chats.patchMetadata(sessionId, {
        gameStoryArc: updatedProgression.storyArc,
        gamePlotTwists: updatedProgression.plotTwists,
        gamePartyArcs: updatedProgression.partyArcs,
      });
    }

    const sessionChat = await chats.getById(currentChat.id);
    if (!sessionChat) throw new Error("Failed to reload game session");

    return {
      sessionChat,
      gameId,
      campaignProgression: updatedProgression,
    };
  };

  const applyCampaignProgressionJson = async ({
    chatId,
    rawJson,
    sessionNumber,
  }: z.infer<typeof gameRouteJsonRepairApplySchema>) => {
    if (!sessionNumber) throw new Error("Session number is required");
    const chats = createChatsStorage(db);

    const currentChat = await chats.getById(chatId);
    if (!currentChat) throw new Error("Chat not found");
    if ((currentChat.mode as string) !== "game")
      throw new Error("Campaign progression can only be updated in game mode");

    const currentMeta = parseMeta(currentChat.metadata);
    const gameId = (currentMeta.gameId as string) || currentChat.groupId || currentChat.id;
    const sessions = await chats.listByGroup(gameId);
    const gameSessions = sessions
      .filter((session) => (session.mode as string) === "game")
      .sort((a, b) => {
        const aMeta = parseMeta(a.metadata);
        const bMeta = parseMeta(b.metadata);
        return ((aMeta.gameSessionNumber as number) || 0) - ((bMeta.gameSessionNumber as number) || 0);
      });
    const targetSession =
      gameSessions.find(
        (session) => ((parseMeta(session.metadata).gameSessionNumber as number) || 0) === sessionNumber,
      ) ?? (sessionNumber === ((currentMeta.gameSessionNumber as number) || 0) ? currentChat : null);
    if (!targetSession) throw new Error("Session not found");

    const targetMeta = parseMeta(targetSession.metadata);
    const currentProgression: CampaignProgressionState = {
      storyArc: (currentMeta.gameStoryArc as string) || null,
      plotTwists: Array.isArray(currentMeta.gamePlotTwists) ? (currentMeta.gamePlotTwists as string[]) : [],
      partyArcs: Array.isArray(currentMeta.gamePartyArcs) ? normalizePartyArcPayload(currentMeta.gamePartyArcs) : [],
    };

    let updatedProgression: CampaignProgressionState;
    try {
      const parsedProgression = parseJSON(rawJson) as Record<string, unknown>;
      updatedProgression = applyCampaignProgressionPayload(parsedProgression, currentProgression);
    } catch (err) {
      logger.warn(err, "[game/session/update-campaign-progression/apply-json] Repaired progression JSON failed");
      return {
        type: "json_repair",
        error: "The edited campaign progression JSON is still invalid.",
        repair: buildJsonRepairPayload({
          kind: "campaign_progression",
          title: `Repair session ${sessionNumber} plot JSON`,
          rawJson,
          applyEndpoint: "/game/session/update-campaign-progression/apply-json",
          applyBody: { chatId, sessionNumber },
        }),
      } satisfies JsonRepairRouteResult;
    }

    await chats.updateMetadata(currentChat.id, {
      ...currentMeta,
      gameStoryArc: updatedProgression.storyArc,
      gamePlotTwists: updatedProgression.plotTwists,
      gamePartyArcs: updatedProgression.partyArcs,
    });

    if (targetSession.id !== currentChat.id) {
      await chats.updateMetadata(targetSession.id, {
        ...targetMeta,
        gameStoryArc: updatedProgression.storyArc,
        gamePlotTwists: updatedProgression.plotTwists,
        gamePartyArcs: updatedProgression.partyArcs,
      });
    }

    const sessionChat = await chats.getById(currentChat.id);
    if (!sessionChat) throw new Error("Failed to reload game session");

    return {
      sessionChat,
      gameId,
      campaignProgression: updatedProgression,
    };
  };

  return {
    startGameSession,
    concludeGameSession,
    applySessionConclusionJson,
    regenerateSessionLorebook,
    applyLorebookKeeperJson,
    regenerateSessionConclusion,
    applyRegeneratedConclusionJson,
    updateCampaignProgression,
    applyCampaignProgressionJson,
  };
}

/** The last game week whose companion time a Game Master reply told: the session's own last marked reply, or what
 *  the session carried from the one before it. */
function carriedBondToldWeek(
  prevMeta: Record<string, unknown>,
  messages: Parameters<typeof lastGameMasterReplyExtra>[0],
): number | null {
  const told = lastGameMasterReplyExtra(messages)?.[GAME_TURN_EXTRA] as { bondWeek?: unknown } | undefined;
  if (typeof told?.bondWeek === "number") return told.bondWeek;
  return typeof prevMeta.gameBondToldWeek === "number" ? prevMeta.gameBondToldWeek : null;
}
