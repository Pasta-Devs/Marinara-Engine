import {
  applyGameWidgetUpdate,
  applyTrackerFieldLocksToGameStatePatch,
  gameRouteCreateGameSchema,
  gameRouteMarinaraJoinBodySchema,
  gameRouteSetupConfigSchema,
  gameRouteSetupSchema,
  narratedFightOn,
  normalizeCharacterLookupName,
  parseGmTags,
  readMarinaraCardClassic,
  readWorldSnapshot,
  resolveMessageWeatherAction,
  type GameActiveState,
  type GameCombatStateSnapshot,
  type GameNpc,
  type GameSetupConfig,
  type HudWidget,
  type MultiplayerStoredRoom,
} from "@marinara-engine/shared";
import { z } from "zod";
import type { DB } from "../../db/connection.js";
import { isOverworldGamesEnabled } from "../../config/runtime-config.js";
import type { GenerationRunner } from "../generation/run-generation.js";
import { createGenerationEventSink, type GenerationOutput } from "../../routes/generate/sse.js";
import { parseGameStateRow } from "../../routes/generate/generate-route-utils.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { buildPartyNpcId } from "../generation/game-party-utils.js";
import { marinaraJoinPatch } from "../game/marinara-card-classic.service.js";
import { describeSkippedReputation, gamePartyNames, processReputationActions } from "../game/reputation.service.js";
import { logger } from "../../lib/logger.js";
import { gameWeatherNow } from "../game/world-weather.service.js";
import { validateTransition } from "../game/state-machine.service.js";
import { gameStyleWorldIssue } from "../game/game-world.service.js";
import { gameTellsFights } from "../game/ruleset-registry.service.js";
import { parseChatCharacterIds, parseMeta } from "../game/game-chat-records.js";
import { flushRoomGameFinish, pendingGameReply, savedGameMessage } from "./pending-game-reply.js";
import { record } from "./room-projection.js";
import { ensureRoomHumanGameCards } from "./game-persona.js";
import {
  currentRoomGeneration,
  filterRoomGamePartyCharacterIds,
  resolveRoomGenerationPolicy,
  runWithRoomGeneration,
  type GenerationRoomContext,
  type PendingGameFinish,
} from "./generation-policy.js";

const arrayRecords = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(record) : []);

interface GameOperations {
  create(input: CreateGameRequest, output: GenerationOutput): Promise<unknown>;
  setup(input: SetupGameRequest, output: GenerationOutput, signal?: AbortSignal): Promise<unknown>;
  start(input: { chatId: string }): Promise<{ status: string; alreadyStarted: boolean }>;
}
export interface RoomGameStartInput {
  chatId: string;
  config: GameSetupConfig;
  preferences?: string;
  gmConnectionId?: string | null;
  gameName?: string;
}
export type RoomGameRuntime = ReturnType<typeof createRoomGameRuntime>;

// The host coordinator owns the persisted claim and awaits this entire operation.
// An internal output is never a request to the Engine's administrative HTTP routes.
export function createRoomGameRuntime(db: DB, operations: GameOperations) {
  const chats = createChatsStorage(db);
  async function read(chatId: string, claim: GenerationRoomContext, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const chat = await chats.getById(chatId);
    if (!chat || chat.mode !== "game") throw new Error("The shared Game no longer exists.");
    const metadata = record(chat.metadata);
    const policy = resolveRoomGenerationPolicy(chatId, metadata, [], claim);
    if (!policy) throw new Error("The shared Game is not active.");
    if (metadata.gameExperienceId || record(metadata.gameSetupConfig).gameExperienceId) {
      throw new Error("Package Game Experiences are unavailable in shared rooms.");
    }
    return { chat, metadata, policy };
  }
  async function execute(operation: (output: GenerationOutput) => Promise<unknown>) {
    let failure: Error | undefined;
    const output = createGenerationEventSink({
      onEvent(event) {
        if (event.type === "error") failure = new Error("The shared Game generation failed.");
      },
      onFinish(result) {
        if (result.statusCode >= 400) {
          failure = new Error(
            typeof record(result.body).error === "string"
              ? (record(result.body).error as string)
              : "The shared Game operation failed.",
          );
        }
      },
    });
    const result = await operation(output);
    if (failure) throw failure;
    return result;
  }

  async function finishGameTurn(chatId: string, claim: GenerationRoomContext, signal?: AbortSignal) {
    const { policy } = await read(chatId, claim, signal);
    return runWithRoomGeneration(policy, () =>
      withChatMetadataPatchQueue(chatId, () =>
        db.transaction(async (tx) => {
          const store = createChatsStorage(tx);
          const chat = await store.getById(chatId);
          if (!chat) throw new Error("The shared Game no longer exists.");
          const metadata = record(chat.metadata);
          const live = resolveRoomGenerationPolicy(chatId, metadata, [], claim)!;
          signal?.throwIfAborted();
          return applyRoomGameTurn(tx, chatId, metadata, live.characterIds, signal);
        }),
      ),
    );
  }

  async function runGameStart(
    input: RoomGameStartInput,
    claim: GenerationRoomContext,
    runner: GenerationRunner,
    signal?: AbortSignal,
  ) {
    const initial = await read(input.chatId, claim, signal);
    if (pendingGameReply(initial.metadata)) {
      await finishGameTurn(input.chatId, claim, signal);
      return;
    }
    const roomCharacters = arrayRecords(record(initial.metadata.multiplayer).characters);
    const names = [
      ...initial.policy.participants.map((participant) => participant.persona.name),
      ...roomCharacters.map((character) => String(character.name ?? "")),
    ].map(normalizeCharacterLookupName);
    if (new Set(names).size !== names.length)
      throw new Error("Every shared Game character and human persona needs a distinct name.");
    if (input.config.gameExperienceId) throw new Error("Package Game Experiences are unavailable in shared rooms.");
    if (
      input.config.partyCharacterIds.some((id) => !initial.policy.characterIds.includes(id)) ||
      (input.config.gmCharacterId && !initial.policy.characterIds.includes(input.config.gmCharacterId))
    ) {
      throw new Error("The Game can only use host-approved room characters.");
    }
    await runWithRoomGeneration(initial.policy, async () => {
      const status = initial.metadata.gameSessionStatus;
      if (status !== "setup" && status !== "ready" && status !== "active") {
        const config: GameSetupConfig = {
          ...input.config,
          // Party combat needs a single authority for initiative and each player's choices.
          combatDirector: true,
          // Rooms use Engine-owned narration and trackers. These options execute downloadable packages.
          gameWorldMapMode: "standard",
          enableSpotifyDj: false,
          enableLorebookKeeper: false,
          enableSpriteGeneration: false,
          gameStoryboardsEnabled: false,
          gameStoryboardAutoIllustrationsEnabled: false,
          gameStoryboardAutoGenerationEnabled: false,
          personaId: initial.chat.personaId ?? undefined,
        };
        await execute((output) =>
          operations.create(
            {
              chatId: input.chatId,
              name: input.gameName || initial.chat.name,
              setupConfig: {
                ...config,
                customHudWidgets: config.customHudWidgets?.map((widget) => ({
                  ...widget,
                  config: { ...widget.config },
                })),
              },
              preferences: input.preferences ?? "",
              connectionId: input.gmConnectionId ?? undefined,
            },
            output,
          ),
        );
      }
      const current = await read(input.chatId, claim, signal);
      if (current.metadata.gameSessionStatus === "setup") {
        await runWithRoomGeneration(current.policy, () =>
          execute((output) =>
            operations.setup(
              {
                chatId: input.chatId,
                preferences: input.preferences ?? "",
                connectionId: input.gmConnectionId ?? undefined,
                streaming: false,
              },
              output,
              signal,
            ),
          ),
        );
      }
      const prepared = await read(input.chatId, claim, signal);
      await withChatMetadataPatchQueue(input.chatId, () =>
        db.transaction((tx) =>
          ensureRoomHumanGameCards(
            tx,
            input.chatId,
            record(prepared.metadata.multiplayer) as unknown as MultiplayerStoredRoom,
            true, // Setup may replace cards reserved for a player admitted while its provider call was in flight.
          ),
        ),
      );
      const started = await operations.start({ chatId: input.chatId });
      if (
        started.alreadyStarted &&
        (await chats.listMessages(input.chatId)).some(
          (message) => message.role === "assistant" && message.content.trim(),
        )
      )
        return;
      await read(input.chatId, claim, signal);
      await execute((output) =>
        runner(
          {
            chatId: input.chatId,
            connectionId: input.gmConnectionId ?? null,
            generationGuide:
              "Begin the game now with the first visible GM VN narration/dialogue segment. This is an invisible startup trigger, not a player action. Do not mention a start command.",
            generationGuideSource: "game_start",
          },
          output,
          claim,
        ),
      );
    });
    await finishGameTurn(input.chatId, claim, signal);
  }
  return { runGameStart, finishGameTurn };
}

// Called under the chat metadata queue in the same transaction as the effects
// receipt. Shutdown can finish a saved reply without restoring network access.
export async function applyRoomGameTurn(
  tx: DB,
  chatId: string,
  metadata: Record<string, unknown>,
  characterIds: readonly string[],
  signal?: AbortSignal,
) {
  const store = createChatsStorage(tx);
  const room = record(metadata.multiplayer) as unknown as MultiplayerStoredRoom;
  const pending = pendingGameReply(metadata);
  if (!pending && room.round) {
    // Committing the effects can succeed even when advancing the round fails.
    // Retry only that boundary. Never reinterpret a different assistant row.
    if (room.round.effectsPending && record(metadata.multiplayerGameTurn).roundId !== room.round.id)
      throw new Error("The shared round has no saved Game Master reply.");
    return { applied: false };
  }
  const message = pending
    ? await savedGameMessage(store, chatId, pending)
    : (await store.listMessages(chatId)).reverse().find((item) => item.role === "assistant" && item.content.trim());
  if (pending && !message) throw new Error("The saved Game Master reply is missing.");
  const players =
    pending?.players ??
    room.participants
      .filter((p) => !p.joinsNextRound)
      .map((p) => ({
        id: p.id,
        name: p.persona.name,
        isHost: p.isHost,
        classic: p.persona.classic,
      }));
  if (!message) return { applied: false };
  const appliedIds = Array.isArray(metadata.multiplayerGameAppliedMessages)
    ? metadata.multiplayerGameAppliedMessages.filter((id): id is string => typeof id === "string")
    : [];
  if (appliedIds.includes(message.id)) return { applied: false };
  const tellsFights = await gameTellsFights(metadata, tx);
  const tags = parseGmTags(message.content, { lastState: tellsFights });
  const previousState = (metadata.gameActiveState as GameActiveState) || "exploration";
  const nextState =
    tags.stateChange && ["exploration", "dialogue", "combat", "travel_rest"].includes(tags.stateChange)
      ? validateTransition(previousState, tags.stateChange as GameActiveState)
      : previousState;
  const npcs = Array.isArray(metadata.gameNpcs) ? (metadata.gameNpcs as GameNpc[]) : [];
  const reputation = processReputationActions(
    npcs,
    tags.reputationActions.map((action) => ({
      npcId: action.id ?? action.npcName,
      npcName: action.npcName,
      action: action.action,
      impact: action.impact,
      reason: action.reason,
    })),
    { excludedNames: [...gamePartyNames(metadata), ...players.map((player) => player.name)] },
  );
  if (reputation.added.length) logger.info(`[game/reputation] New NPCs tracked: ${reputation.added.join(", ")}`);
  if (reputation.skipped.length) {
    logger.info(`[game/reputation] Tags that changed nobody: ${describeSkippedReputation(reputation.skipped)}`);
  }
  const widgetState = metadata.gameWidgetState ?? record(metadata.gameBlueprint).hudWidgets;
  let widgets = Array.isArray(widgetState) ? (widgetState as HudWidget[]) : [];
  for (const update of tags.widgetUpdates) widgets = applyGameWidgetUpdate(widgets, update);

  // Tracked NPCs belong to the game. A generated name never authorizes a library lookup.
  let partyIds = filterRoomGamePartyCharacterIds(metadata, characterIds);
  const cards = createCharactersStorage(tx);
  const approvedCards = tags.partyChanges.length ? await cards.getByIds([...characterIds]) : [];
  const companions = [
    ...approvedCards.map((card) => ({ id: card.id, name: String(record(card.data).name ?? "") })),
    ...npcs
      .filter((npc) => typeof npc.name === "string" && npc.name.trim())
      .map((npc) => ({ id: buildPartyNpcId(npc.name), name: npc.name })),
  ];
  for (const change of tags.partyChanges) {
    const wantedName = normalizeCharacterLookupName(change.characterName);
    if (!wantedName || players.some((p) => normalizeCharacterLookupName(p.name) === wantedName)) continue;
    const matches = companions.filter((candidate) => normalizeCharacterLookupName(candidate.name) === wantedName);
    if (matches.length !== 1) continue;
    const id = matches[0]!.id;
    if (id === metadata.gameGmCharacterId || companions.filter((other) => other.id === id).length !== 1) continue;
    partyIds = change.change === "add" ? [...new Set([...partyIds, id])] : partyIds.filter((partyId) => partyId !== id);
  }
  const patch: Record<string, unknown> = {
    gameActiveState: nextState,
    ...(pending && { multiplayerGamePending: null }),
    gameNpcs: reputation.npcs,
    gameWidgetState: widgets,
    gamePartyCharacterIds: partyIds,
    multiplayerGameAppliedMessages: [...appliedIds, message.id].slice(-64),
    multiplayerGameTurn: {
      roundId: room.round?.id ?? null,
      messageId: message.id,
      choices: tags.choices,
      qte: tags.qte,
      skillChecks: tags.skillChecks,
      combatEncounter: tags.combatEncounter,
    },
  };
  // A narrated fight opens no battle screen on the host, so its save, which keeps the style it started with, is made
  // here, and goes when the fight ends.
  if (tellsFights && nextState === "combat" && !narratedFightOn(metadata)) {
    patch.gameCombatState = {
      party: [],
      enemies: [],
      itemEffects: [],
      mechanics: [],
      dialogueCues: [],
      startMessageId: message.id,
      combatStyle: "narrated",
    } satisfies GameCombatStateSnapshot;
  } else if (nextState !== "combat" && narratedFightOn(metadata)) {
    patch.gameCombatState = null;
    // The DM's tracker of that fight is done with it.
    if (metadata.gameDmFight) patch.gameDmFight = null;
  }
  // The host may never mount GameSurface for this turn. Apply a welcome once, under
  // the round claim, only to the card of a seated guest who played this round.
  for (const join of tags.mrpgJoins) {
    const parsed = gameRouteMarinaraJoinBodySchema.safeParse({ ...join, name: join.characterName, chatId });
    if (!parsed.success) continue;
    const key = normalizeCharacterLookupName(parsed.data.name);
    const guest = players.find((p) => !p.isHost && normalizeCharacterLookupName(p.name) === key);
    if (!guest) continue;
    const result = marinaraJoinPatch(
      { ...metadata, ...patch },
      parsed.data,
      readMarinaraCardClassic(guest.classic),
      guest.id,
    );
    if (result.patch) Object.assign(patch, result.patch);
  }
  const states = createGameStateStorage(tx);
  const latest = await states.getLatest(chatId);
  const weatherAction = resolveMessageWeatherAction(previousState, message.content);
  let weatherWrite: PendingGameFinish | undefined;
  if (weatherAction) {
    // The weather where the party is, in the place's own season (it used to be always summer here).
    const weather = await gameWeatherNow(tx, chatId, metadata, {
      location: latest?.location ?? "",
    });
    patch.gameWeather = weather;
    if (latest) {
      const lockedPatch = applyTrackerFieldLocksToGameStatePatch(
        { weather: weather.type, temperature: `${weather.temperature}°C` },
        parseGameStateRow(latest as Record<string, unknown>),
      );
      await states.updateLatest(chatId, lockedPatch);
      weatherWrite = {
        roomId: room.roomId,
        epoch: room.epoch,
        finishing: { weather: { snapshotId: latest.id, messageId: latest.messageId, ...lockedPatch } },
      };
      patch.multiplayerGamePending = weatherWrite;
    }
  }
  signal?.throwIfAborted();
  await store.patchMetadata(chatId, patch, {
    metadataQueueHeld: true,
    allowRoomKeys: ["multiplayerGamePending", "multiplayerGameAppliedMessages", "multiplayerGameTurn"],
  });
  if (weatherWrite) await flushRoomGameFinish(tx, chatId);
  return { applied: true, messageId: message.id };
}

export function parseRoomGameConfig(value: unknown): GameSetupConfig {
  // Overworld games locked (MARINARA_OVERWORLD_GAMES): a room game with a setting kit or a world is refused.
  const asked =
    value && typeof value === "object" ? (value as { worldKit?: unknown; world?: unknown; gameStyle?: unknown }) : {};
  if (!isOverworldGamesEnabled() && (asked.worldKit || asked.world || asked.gameStyle === "overworld")) {
    throw new Error("Overworld games are not available on this server yet.");
  }
  const { worldSnapshot, ...parsedConfig } = gameRouteSetupConfigSchema.parse(value);
  // A room's new game plays MRPG too: never Legacy.
  const config: typeof parsedConfig = { ...parsedConfig, marinaraClasses: true };
  if (config.gameExperienceId) throw new Error("Package Game Experiences are unavailable in shared rooms.");
  const styleIssue = gameStyleWorldIssue({ ...config, worldSnapshot });
  if (styleIssue) throw new Error(styleIssue);
  // A world another generator made comes with its snapshot, checked whole here as at creation.
  if (worldSnapshot == null) return config;
  const read = readWorldSnapshot(worldSnapshot);
  if (!read.ok) throw new Error(`The world's snapshot does not read: ${read.issues[0]}`);
  return { ...config, worldSnapshot: read.snapshot };
}

export function assertRoomGameOperation(chat: { id: string; metadata: unknown; characterIds: unknown }) {
  try {
    resolveRoomGenerationPolicy(
      chat.id,
      parseMeta(chat.metadata),
      parseChatCharacterIds(chat.characterIds),
      currentRoomGeneration(),
    );
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error("The shared Game is not active."), {
      statusCode: 409,
    });
  }
}

export type CreateGameRequest = z.input<typeof gameRouteCreateGameSchema>;

export type SetupGameRequest = z.input<typeof gameRouteSetupSchema>;
