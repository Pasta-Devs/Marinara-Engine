import { createRoomGameRuntime, type RoomGameRuntime } from "../services/multiplayer/game-runtime.js";
import type { MultiplayerService } from "../services/multiplayer/service.js";
import { guardSoloGameWrite } from "../services/multiplayer/pending-game-reply.js";
import { sendSseEvent, startSseKeepalive, startSseReply } from "./generate/sse.js";
import type { ActiveAgentRun } from "./generate/retry-agents-route.js";
import {
  rollDieSecurely,
  rollSymbolDiceNotation,
  gameRouteConcludeSessionSchema,
  gameRouteDiceRollSchema,
  gameRouteGameStartSchema,
  gameRouteJsonRepairApplySchema,
  gameRouteMapBindingSchema,
  gameRouteMapGenerateSchema,
  gameRouteMapMoveSchema,
  gameRouteRecruitPartyMemberSchema,
  gameRouteRegenerateCharacterSheetSchema,
  gameRouteRegenerateSessionConclusionSchema,
  gameRouteRegenerateSessionLorebookSchema,
  gameRouteRemovePartyMemberSchema,
  gameRouteSetupSchema,
  gameRouteStartSessionSchema,
  gameRouteStateTransitionSchema,
  gameRouteUpdateCampaignProgressionSchema,
  gameRouteWorldBriefWriteSchema,
  gameRouteWorldCanonReadSchema,
  gameRouteWorldKitWriteSchema,
  gameRouteMarinaraJoinBodySchema,
  gameRouteMarinaraUpgradeLegacyPreviewQuerySchema,
  gameRouteMarinaraUpgradeLegacyBodySchema,
  gameRouteSkillCheckSchema,
  gameRouteMoraleSchema,
  gameRouteCombatRoundPartySchema,
  gameRouteCombatNarrateBodySchema,
  gameRouteCombatTacticalStartBodySchema,
  gameRouteCombatTacticalActionBodySchema,
  gameRouteTimeAdvanceBodySchema,
  gameRouteWeatherUpdateBodySchema,
  gameRouteEncounterRollBodySchema,
  gameRouteReputationUpdateBodySchema,
  gameRouteJournalEntryBodySchema,
  gameRouteTownInteriorQuerySchema,
  gameRouteTownVisitBodySchema,
  gameRouteMapWalkBodySchema,
  gameRouteMapLeaveBodySchema,
  gameRouteMapEnterBodySchema,
  gameRouteWorldTownQuerySchema,
  gameRouteWorldInteriorQuerySchema,
  gameRouteWorldKitsReadBodySchema,
  gameRouteWorldPeopleQuerySchema,
  gameRouteWorldBodySchema,
  gameRouteOverworldWalkBodySchema,
  gameRouteEntryIndexSchema,
  gameRouteJournalEntriesBodySchema,
  gameRouteNotesBodySchema,
  gameRouteExperienceStateBodySchema,
  gameRouteExperienceGenerationSchema,
  gameRouteWidgetsBodySchema,
  gameRoutePartyTurnSchema,
  gameRouteSpotifyCandidatesSchema,
  gameRouteSpotifyPlaySchema,
  gameRouteSceneWrapSchema,
  gameRouteGenerateAssetsSchema,
  gameRouteGenerateSceneVideoSchema,
  gameRouteListStoryboardsQuerySchema,
  gameRouteGenerateStoryboardSchema,
  gameRouteCheckpointCreateSchema,
  gameRouteCheckpointLoadSchema,
  MAX_EXPERIENCE_STATE_CHARS,
} from "@marinara-engine/shared";
import {
  worldEditsSchema,
  worldKitFile,
  readWorldKitFile,
  parseWorldKit,
  WORLD_STARTER_KITS,
  WORLD_SHARE_FILE_MAX_BYTES,
} from "@marinara-engine/shared";
import { gameDataEditRequestSchema } from "@marinara-engine/shared";
// Routes: Game Mode
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { checkMapPack, readMapPack, type MapPackCheckInput } from "../services/game/map-pack.service.js";
import { AppError, appErrorFields } from "../lib/app-error.js";
import { logger } from "../lib/logger.js";
import { failureLevel } from "../lib/log-context.js";
import { narrateCombatBeats, NoCombatNarratorError } from "../services/game/combat-narration.service.js";
import { registerSequentialGameTasks, retainSequentialGameTask } from "../services/game/sequential-tasks.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createGameSceneVideosStorage } from "../services/storage/game-scene-videos.storage.js";
import { isRollableDiceNotation, rollDice, symbolDiceResolution } from "../services/game/dice.service.js";
import { createCheckpointService, createGameCheckpoints } from "../services/game/checkpoint.service.js";
import { isOverworldGamesEnabled } from "../config/runtime-config.js";
import { openGameSceneVideoFile } from "../platform/game-scene-video-files.js";
import { sendValidatedMediaFile } from "../utils/media-file-security.js";
import { notFound } from "../utils/not-found.js";
import { createResponseAbortTracker } from "../services/game/game-generation-runtime.js";
import {
  jsonRepairErrorBody,
  isJsonRepairRouteResult,
  GameRouteRefusal,
  sendJsonRepairError,
} from "../services/game/game-request-results.js";
import { type StoredChatRecord, parseMeta } from "../services/game/game-chat-records.js";
import { type CreateGameRequest } from "../services/multiplayer/game-runtime.js";
import { GAME_SCENE_VIDEO_FILENAME_RE, createSceneVideos } from "../services/game/game-scene-media.js";
import { selectSessionForNextStart } from "../services/game/session.service.js";
import { createGameSetup } from "../services/game/game-setup.service.js";
import { createGameSessions } from "../services/game/game-sessions.service.js";
import { createGameParty } from "../services/game/game-party.service.js";
import { createGameStateActions } from "../services/game/game-state-actions.service.js";
import { createGameCombat } from "../services/game/game-combat.service.js";
import { createGameJournal } from "../services/game/game-journal.service.js";
import { createWorldWriting } from "../services/game/world-writing.service.js";
import { createGameMaps, createGamePlaces } from "../services/game/game-map.service.js";
import { EXPERIENCE_STATE_KEEP_ANCHORS, createExperienceState } from "../services/game/experience-state.service.js";
import { createExperienceGeneration } from "../services/game/experience-generation.service.js";
import { createPartyTurn } from "../services/game/party-turn.service.js";
import { createSceneWrap } from "../services/game/scene-wrap.service.js";
import { createGameStoryboards } from "../services/game/game-storyboards.service.js";
import { createGameAssets } from "../services/game/game-assets.service.js";
import { createGameWorldMaker } from "../services/game/game-world-maker.service.js";
import { createGameHandEdits } from "../services/game/game-data-edit.service.js";
import { createGameSceneMusic } from "../services/spotify/game-spotify-music.service.js";

/** Route-level body ceiling for the experience-state import (#5405): the PUT's per-save formula
 *  (up to 6 raw bytes per stored UTF-16 unit, for \uXXXX escapes) scaled by the row cap, plus a
 *  small per-row envelope for the anchor fields and a fixed slack for the array wrapper. Stays
 *  under the app-wide 256 MiB ceiling, so an oversize import still dies at the socket with 413. */
const EXPERIENCE_STATE_IMPORT_BODY_LIMIT =
  (MAX_EXPERIENCE_STATE_CHARS * 6 + 1_024) * EXPERIENCE_STATE_KEEP_ANCHORS + 16_384;

function createResponseAbortSignal(reply: FastifyReply, timeoutMs: number, label: string): AbortSignal {
  return createResponseAbortTracker(reply, timeoutMs, label).signal;
}

/** Sends a Game service's refusal, a JSON repair's 422 included, with its own status and body; any other result is
 *  returned for Fastify to send. */
function sendGameServiceResult(reply: FastifyReply, result: unknown): unknown {
  if (isJsonRepairRouteResult(result)) {
    sendJsonRepairError(reply, result.error, result.repair, result.validationError);
    return;
  }
  if (!(result instanceof GameRouteRefusal)) return result;
  if (result.headers) reply.headers(result.headers);
  return reply.code(result.status).send(result.body);
}

/** The status and body the error handler (middleware/error-handler.ts) answers `error` with, for a reply that is
 *  already an event stream, and the line it logs: a 5xx AppError at warn, an unexpected failure at error with its
 *  details kept off the wire. */
function gameRouteErrorEvent(
  error: unknown,
  route: string,
  id: string,
): { status: number; data: Record<string, unknown> } {
  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger[failureLevel(error, "warn")](error, `[${route}] Failed for %s`, id);
    }
    return { status: error.statusCode, data: { error: error.message, ...appErrorFields(error) } };
  }
  const statusCode = (error as { statusCode?: unknown } | null)?.statusCode;
  if (error instanceof Error && typeof statusCode === "number" && statusCode > 0) {
    return { status: statusCode, data: { error: error.message } };
  }
  logger.error(error, `[${route}] Failed for %s`, id);
  return { status: 500, data: { error: "Internal Server Error" } };
}

/** The status and body a long Game route's result refuses with, a JSON repair's 422 included; null for a result. */
function gameRouteRefusal(result: unknown): { status: number; data: Record<string, unknown> } | null {
  if (isJsonRepairRouteResult(result)) {
    return { status: 422, data: jsonRepairErrorBody(result.error, result.repair, result.validationError) };
  }
  return result instanceof GameRouteRefusal ? { status: result.status, data: result.body } : null;
}

/**
 * Answers a long Game route with its result (#10901, #10917, #10939): End session, Start session, Regenerate summary,
 * Campaign progression, Lorebook Keeper regeneration, map generation, world setup and the world wizard. A client that
 * accepts an event stream gets the headers at once and a keepalive every 15 s, so a reverse proxy that closes a request
 * with no answer (a Cloudflare Tunnel does after 100 s) no longer cuts a long model call short; the result, or its
 * refusal, is the stream's last event. Other clients get plain JSON. Unless the route hands its reply to the abort
 * tracker (the world wizard, which saves nothing), the work does not watch this reply: it finishes and saves after the
 * client goes away. `route` names the route in the log lines and `id` the chat or game it works on.
 */
async function sendGameRouteResult(
  request: FastifyRequest,
  reply: FastifyReply,
  route: string,
  id: string,
  work: Promise<unknown>,
): Promise<unknown> {
  let answered = false;
  const onClose = () => {
    if (!answered) logger.info(`[${route}] Client disconnected before the answer for %s`, id);
  };
  reply.raw.once("close", onClose);
  try {
    if (!String(request.headers.accept ?? "").includes("text/event-stream")) {
      const result = await work;
      const refusal = gameRouteRefusal(result);
      if (refusal) {
        reply.status(refusal.status).send(refusal.data);
        return;
      }
      return result;
    }

    startSseReply(reply, { "X-Accel-Buffering": "no" });
    reply.raw.flushHeaders?.();
    const stopKeepalive = startSseKeepalive(reply);
    try {
      const result = await work;
      const refusal = gameRouteRefusal(result);
      sendSseEvent(reply, refusal ? { type: "error", ...refusal } : { type: "done", data: result });
    } catch (error) {
      sendSseEvent(reply, { type: "error", ...gameRouteErrorEvent(error, route, id) });
    } finally {
      stopKeepalive();
      // Ended after a disconnect too, so Fastify and the Game queue (sequential-tasks.ts) see a finished reply.
      reply.raw.end();
    }
  } finally {
    answered = true;
    reply.raw.off("close", onClose);
  }
}

export interface GameRouteOptions {
  onRoomRuntimeReady?: (runtime: RoomGameRuntime) => void;
  roomSessions?: Pick<MultiplayerService, "continueGameSession" | "gameChanged">;
}

export async function gameRoutes(app: FastifyInstance, options: GameRouteOptions = {}) {
  app.addHook("preHandler", guardSoloGameWrite);
  registerSequentialGameTasks(app, [
    "/setup",
    "/session/conclude",
    "/session/conclude/apply-json",
    "/session/regenerate-lorebook",
    "/session/regenerate-conclusion",
    "/session/update-campaign-progression",
    "/character-sheet/regenerate",
    "/party/recruit",
    "/:chatId/experience-generation",
    "/party-turn",
    "/scene-wrap",
    "/storyboard/generate",
    "/generate-scene-video",
    "/generate-assets/preview",
    "/generate-assets",
    "/map/generate",
  ]);

  const { executeCreateGame, executeSetupGame, setupGameResult, applyGameSetupJson, executeStartGame } =
    createGameSetup(
      app.db,
      () => (app as unknown as { activeGenerations?: Map<string, ActiveAgentRun> }).activeGenerations,
    );

  // POST /game/create
  app.post("/create", (req, reply) => executeCreateGame(req.body as CreateGameRequest, reply));

  // POST /game/setup
  app.post("/setup", (req, reply) => {
    const input = gameRouteSetupSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/setup", input.chatId, setupGameResult(input));
  });

  // POST /game/setup/apply-json
  app.post("/setup/apply-json", async (req, reply) =>
    applyGameSetupJson(gameRouteJsonRepairApplySchema.parse(req.body), reply),
  );

  // POST /game/start
  app.post("/start", (req) => executeStartGame(gameRouteGameStartSchema.parse(req.body)));
  options.onRoomRuntimeReady?.(
    createRoomGameRuntime(app.db, {
      create: executeCreateGame,
      setup: executeSetupGame,
      start: executeStartGame,
    }),
  );

  const pendingSessionStarts = new Map<
    string,
    Promise<{ sessionChat: StoredChatRecord; sessionNumber: number; recap: string }>
  >();
  const pendingSessionConclusions = new Map<string, Promise<unknown>>();

  // POST /game/session/start
  registerSequentialGameTasks(app, ["/session/start"], async (request) => {
    const { gameId, sourceChatId } = gameRouteStartSessionSchema.parse(request.body);
    const sessions = await createChatsStorage(app.db).listByGroup(gameId);
    return selectSessionForNextStart(sessions, sourceChatId)?.id ?? null;
  });
  const {
    startGameSession,
    concludeGameSession,
    applySessionConclusionJson,
    regenerateSessionLorebook,
    applyLorebookKeeperJson,
    regenerateSessionConclusion,
    applyRegeneratedConclusionJson,
    updateCampaignProgression,
    applyCampaignProgressionJson,
  } = createGameSessions(app.db, options);

  app.post("/session/start", async (req, reply) => {
    const { gameId, sourceChatId, connectionId } = gameRouteStartSessionSchema.parse(req.body);
    // A party and a solo chat can share a campaign. Only retries from the same source share a result.
    const startKey = JSON.stringify([gameId, sourceChatId]);
    const existingStart = pendingSessionStarts.get(startKey);
    if (existingStart) return sendGameRouteResult(req, reply, "game/session/start", gameId, existingStart);

    const startSessionRequest = startGameSession({ gameId, sourceChatId, connectionId });

    pendingSessionStarts.set(startKey, startSessionRequest);

    try {
      return await sendGameRouteResult(req, reply, "game/session/start", gameId, startSessionRequest);
    } finally {
      if (pendingSessionStarts.get(startKey) === startSessionRequest) {
        pendingSessionStarts.delete(startKey);
      }
    }
  });

  // POST /game/session/conclude
  app.post("/session/conclude", async (req, reply) => {
    const { chatId, connectionId, streaming, nextSessionRequest } = gameRouteConcludeSessionSchema.parse(req.body);
    const existingConclusion = pendingSessionConclusions.get(chatId);
    if (existingConclusion) return sendGameRouteResult(req, reply, "game/session/conclude", chatId, existingConclusion);

    const conclusionRequest = concludeGameSession({ chatId, connectionId, streaming, nextSessionRequest }, (task) =>
      retainSequentialGameTask(req, task),
    );

    pendingSessionConclusions.set(chatId, conclusionRequest);
    try {
      return await sendGameRouteResult(req, reply, "game/session/conclude", chatId, conclusionRequest);
    } finally {
      if (pendingSessionConclusions.get(chatId) === conclusionRequest) {
        pendingSessionConclusions.delete(chatId);
      }
    }
  });

  // POST /game/session/conclude/apply-json
  const conclusionRepairSchema = gameRouteJsonRepairApplySchema.extend({ roundId: z.string().min(1).optional() });

  app.post("/session/conclude/apply-json", async (req, reply) => {
    const { chatId, roundId, rawJson, connectionId, nextSessionRequest } = conclusionRepairSchema.parse(req.body);
    const existingConclusion = pendingSessionConclusions.get(chatId);
    if (existingConclusion) {
      return sendGameServiceResult(reply, await existingConclusion);
    }

    const conclusionRequest = applySessionConclusionJson(
      { chatId, roundId, rawJson, connectionId, nextSessionRequest },
      (task) => retainSequentialGameTask(req, task),
    );

    pendingSessionConclusions.set(chatId, conclusionRequest);
    try {
      return sendGameServiceResult(reply, await conclusionRequest);
    } finally {
      if (pendingSessionConclusions.get(chatId) === conclusionRequest) {
        pendingSessionConclusions.delete(chatId);
      }
    }
  });

  // POST /game/session/regenerate-lorebook
  app.post("/session/regenerate-lorebook", async (req, reply) => {
    const input = gameRouteRegenerateSessionLorebookSchema.parse(req.body);
    const route = "game/session/regenerate-lorebook";
    return sendGameRouteResult(req, reply, route, input.chatId, regenerateSessionLorebook(input));
  });

  // POST /game/session/lorebook-keeper/apply-json
  app.post("/session/lorebook-keeper/apply-json", async (req, reply) =>
    sendGameServiceResult(reply, await applyLorebookKeeperJson(gameRouteJsonRepairApplySchema.parse(req.body))),
  );

  // POST /game/session/regenerate-conclusion
  app.post("/session/regenerate-conclusion", async (req, reply) => {
    const input = gameRouteRegenerateSessionConclusionSchema.parse(req.body);
    const route = "game/session/regenerate-conclusion";
    return sendGameRouteResult(req, reply, route, input.chatId, regenerateSessionConclusion(input));
  });

  // POST /game/session/regenerate-conclusion/apply-json
  app.post("/session/regenerate-conclusion/apply-json", async (req, reply) =>
    sendGameServiceResult(reply, await applyRegeneratedConclusionJson(gameRouteJsonRepairApplySchema.parse(req.body))),
  );

  // POST /game/session/update-campaign-progression
  app.post("/session/update-campaign-progression", async (req, reply) => {
    const input = gameRouteUpdateCampaignProgressionSchema.parse(req.body);
    const route = "game/session/update-campaign-progression";
    return sendGameRouteResult(req, reply, route, input.chatId, updateCampaignProgression(input));
  });

  // POST /game/session/update-campaign-progression/apply-json
  app.post("/session/update-campaign-progression/apply-json", async (req, reply) =>
    sendGameServiceResult(reply, await applyCampaignProgressionJson(gameRouteJsonRepairApplySchema.parse(req.body))),
  );

  const {
    regenerateCharacterSheet,
    joinMarinaraGame,
    previewMarinaraLegacyUpgrade,
    upgradeMarinaraLegacy,
    recruitPartyMember,
    removePartyMember,
  } = createGameParty(app.db);

  // POST /game/character-sheet/regenerate
  app.post("/character-sheet/regenerate", async (req, reply) =>
    regenerateCharacterSheet(gameRouteRegenerateCharacterSheetSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  // POST /game/marinara/join
  app.post("/marinara/join", async (req, reply) =>
    sendGameServiceResult(reply, await joinMarinaraGame(gameRouteMarinaraJoinBodySchema.parse(req.body))),
  );

  // GET /game/marinara/upgrade-legacy/preview
  app.get("/marinara/upgrade-legacy/preview", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await previewMarinaraLegacyUpgrade(gameRouteMarinaraUpgradeLegacyPreviewQuerySchema.parse(req.query).chatId),
    ),
  );

  // POST /game/marinara/upgrade-legacy
  app.post("/marinara/upgrade-legacy", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await upgradeMarinaraLegacy(gameRouteMarinaraUpgradeLegacyBodySchema.parse(req.body), (timeoutMs, label) =>
        createResponseAbortSignal(reply, timeoutMs, label),
      ),
    ),
  );

  // POST /game/party/recruit
  app.post("/party/recruit", async (req, reply) =>
    recruitPartyMember(gameRouteRecruitPartyMemberSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  // POST /game/party/remove
  app.post("/party/remove", async (req) => removePartyMember(gameRouteRemovePartyMemberSchema.parse(req.body)));

  // POST /game/dice/roll
  app.post("/dice/roll", async (req, reply) => {
    const { chatId, notation } = gameRouteDiceRollSchema.parse(req.body);
    if (isRollableDiceNotation(notation)) return { result: rollDice(notation) };
    // Anything else may name a symbol-pool game's own dice: "2 ability 1 proficiency vs 2 difficulty".
    const chat = chatId ? await createChatsStorage(app.db).getById(chatId) : null;
    const resolution = chat?.mode === "game" ? await symbolDiceResolution(parseMeta(chat.metadata), app.db) : null;
    const result = rollSymbolDiceNotation(resolution, notation, rollDieSecurely);
    if (!result) return reply.status(400).send({ error: "Invalid dice notation" });
    return { result };
  });

  const { rollSkillCheck, applyMorale, transitionGameState, advanceGameTime, rollGameEncounter, updateReputation } =
    createGameStateActions(app.db);

  // POST /game/skill-check

  // ponytail: dc stays capped at 40 here even when a ruleset's ladder reaches further. Generation
  // post-processing already honours the ladder; widen this when a ruleset needs the fallback too.
  app.post("/skill-check", async (req, reply) =>
    sendGameServiceResult(reply, await rollSkillCheck(gameRouteSkillCheckSchema.parse(req.body))),
  );

  // POST /game/morale
  app.post("/morale", async (req) => applyMorale(gameRouteMoraleSchema.parse(req.body)));

  // POST /game/state/transition
  app.post("/state/transition", async (req) => transitionGameState(gameRouteStateTransitionSchema.parse(req.body)));

  const { writeWorldKit, writeWorldBrief, readWorldCanon } = createWorldWriting(app.db);

  // POST /game/world-kit
  app.post("/world-kit", async (req, reply) => {
    const input = gameRouteWorldKitWriteSchema.parse(req.body);
    return sendGameRouteResult(
      req,
      reply,
      "game/world-kit",
      "the world wizard",
      writeWorldKit(input, (timeoutMs, label) => createResponseAbortSignal(reply, timeoutMs, label)),
    );
  });

  // POST /game/world-brief
  app.post("/world-brief", async (req, reply) => {
    const input = gameRouteWorldBriefWriteSchema.parse(req.body);
    return sendGameRouteResult(
      req,
      reply,
      "game/world-brief",
      "the world wizard",
      writeWorldBrief(input, (timeoutMs, label) => createResponseAbortSignal(reply, timeoutMs, label)),
    );
  });

  // POST /game/world-canon
  app.post("/world-canon", async (req, reply) => {
    const input = gameRouteWorldCanonReadSchema.parse(req.body);
    return sendGameRouteResult(
      req,
      reply,
      "game/world-canon",
      "the world wizard",
      readWorldCanon(input, (timeoutMs, label) => createResponseAbortSignal(reply, timeoutMs, label)),
    );
  });

  const { generateMap, moveOnMap } = createGameMaps(app.db);

  // POST /game/map/generate
  app.post("/map/generate", async (req, reply) => {
    const input = gameRouteMapGenerateSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/map/generate", input.chatId, generateMap(input));
  });

  // POST /game/map/move
  app.post("/map/move", async (req) => moveOnMap(gameRouteMapMoveSchema.parse(req.body)));

  const {
    bindGameMap,
    updateWeather,
    readTown,
    readTownInterior,
    visitTown,
    readDungeonMap,
    walkDungeonMap,
    leaveDungeonMap,
    enterDungeonMap,
    readOverworld,
    walkOverworld,
  } = createGamePlaces(app.db);

  // PUT /game/map/binding
  app.put("/map/binding", async (req, reply) =>
    sendGameServiceResult(reply, await bindGameMap(gameRouteMapBindingSchema.parse(req.body))),
  );

  app.get<{ Params: { gameId: string } }>("/:gameId/sessions", async (req) => {
    const chats = createChatsStorage(app.db);
    const sessions = await chats.listByGroup(req.params.gameId);
    return sessions
      .filter((c) => (c.mode as string) === "game")
      .sort((a, b) => {
        const ma = parseMeta(a.metadata);
        const mb = parseMeta(b.metadata);
        return ((ma.gameSessionNumber as number) || 0) - ((mb.gameSessionNumber as number) || 0);
      });
  });

  const { playCombatRound, startTacticalCombat, applyTacticalAction } = createGameCombat(app.db);

  // POST /game/combat/round
  app.post("/combat/round", async (req, reply) => {
    const parsed = gameRouteCombatRoundPartySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    return sendGameServiceResult(reply, await playCombatRound(parsed.data));
  });

  // POST /game/combat/narrate
  // A batch of blows told as prose. 503 when no model is set up, and the screen keeps its own lines.
  app.post("/combat/narrate", async (req, reply) => {
    const parsed = gameRouteCombatNarrateBodySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    try {
      return await narrateCombatBeats(
        app.db,
        parsed.data,
        createResponseAbortSignal(reply, 90_000, "Battle narration"),
      );
    } catch (error) {
      if (error instanceof NoCombatNarratorError) return reply.code(503).send({ error: error.message });
      logger.warn(error, "[game/combat:narrate] narration failed");
      return reply.code(502).send({ error: error instanceof Error ? error.message : "Battle narration failed" });
    }
  });

  // Tactical (grid) combat
  // Alternative to classic menu combat. The battle engine lives in the shared
  // package (pure, deterministic, seeded); these endpoints are thin adapters.
  // State round-trips through the client exactly like classic combat — no DB
  // table; the client persists the snapshot to chat metadata.

  // POST /game/combat/tactical/start
  app.post("/combat/tactical/start", async (req, reply) => {
    const parsed = gameRouteCombatTacticalStartBodySchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return reply
        .status(400)
        .send({ error: `Invalid tactical battle request: ${field}${issue?.message ?? "invalid input"}` });
    }
    return sendGameServiceResult(reply, await startTacticalCombat(parsed.data, () => randomInt(0, 0x1_0000_0000)));
  });

  // POST /game/combat/tactical/action
  app.post("/combat/tactical/action", async (req, reply) => {
    const parsed = gameRouteCombatTacticalActionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return reply
        .status(400)
        .send({ error: `Invalid tactical action request: ${field}${issue?.message ?? "invalid input"}` });
    }
    return sendGameServiceResult(reply, await applyTacticalAction(parsed.data));
  });

  // POST /game/time/advance
  app.post("/time/advance", async (req) => advanceGameTime(gameRouteTimeAdvanceBodySchema.parse(req.body)));

  // POST /game/weather/update
  app.post("/weather/update", async (req) => updateWeather(gameRouteWeatherUpdateBodySchema.parse(req.body)));

  // POST /game/encounter/roll
  app.post("/encounter/roll", async (req) => rollGameEncounter(gameRouteEncounterRollBodySchema.parse(req.body)));

  // POST /game/reputation/update
  app.post("/reputation/update", async (req) => updateReputation(gameRouteReputationUpdateBodySchema.parse(req.body)));

  const { addJournalEntry, readJournal, editJournalEntry, deleteJournalEntry } = createGameJournal(app.db);

  // POST /game/journal/entry
  app.post("/journal/entry", async (req) => addJournalEntry(gameRouteJournalEntryBodySchema.parse(req.body)));

  // GET /game/:chatId/journal
  app.get<{ Params: { chatId: string } }>("/:chatId/journal", async ({ params: { chatId } }) => readJournal(chatId));

  // Whether this server lets players make Overworld games (MARINARA_OVERWORLD_GAMES); the wizard greys the
  // setting kit and world out when it does not.
  app.get("/overworld", async () => ({ enabled: isOverworldGamesEnabled() }));

  const {
    readWorldJournal,
    listGameWorlds,
    readWorldForEdits,
    readWorldTownForEditor,
    readWorldInteriorForEditor,
    saveWorldEdits,
    listWorldKits,
    readGameWorldKit,
    readWorldFile,
    readStory,
    saveStory,
    deleteStory,
    readWorldPeople,
    readWorld,
    giveGameWorld,
  } = createGameWorldMaker(app.db);

  // GET /game/:chatId/world-journal
  app.get<{ Params: { chatId: string } }>("/:chatId/world-journal", async (req, reply) =>
    sendGameServiceResult(reply, await readWorldJournal(req.params.chatId)),
  );

  // GET /game/:chatId/town
  app.get<{ Params: { chatId: string } }>("/:chatId/town", async (req, reply) =>
    sendGameServiceResult(reply, await readTown(req.params.chatId)),
  );

  // GET /game/:chatId/town/interior?building=
  app.get<{ Params: { chatId: string } }>("/:chatId/town/interior", async (req, reply) => {
    const { building } = gameRouteTownInteriorQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readTownInterior(req.params.chatId, building));
  });

  // POST /game/:chatId/town/visit
  app.post<{ Params: { chatId: string } }>("/:chatId/town/visit", async (req, reply) =>
    sendGameServiceResult(reply, await visitTown(req.params.chatId, gameRouteTownVisitBodySchema.parse(req.body))),
  );

  // Dungeon, cave and station maps
  // A map the Game Master opened with `[map:]`, kept on the chat as it was made: where the party stands
  // on it, a walk across it on the game's clock, kept for the next turn to tell, and the way out.

  // GET /game/:chatId/map: the game's map and the walk not yet told, or null for none.
  app.get<{ Params: { chatId: string } }>("/:chatId/map", async (req, reply) =>
    sendGameServiceResult(reply, await readDungeonMap(req.params.chatId)),
  );

  // POST /game/:chatId/map/walk: the party walks to a cell by the shortest way; the minutes go on the
  // clock and the walk waits for the next turn, joined to any walk not yet told.
  app.post<{ Params: { chatId: string } }>("/:chatId/map/walk", async (req, reply) =>
    sendGameServiceResult(reply, await walkDungeonMap(req.params.chatId, gameRouteMapWalkBodySchema.parse(req.body))),
  );

  // POST /game/:chatId/map/leave: the party leaves by the way out it stands on; the next turn says so.
  app.post<{ Params: { chatId: string } }>("/:chatId/map/leave", async (req, reply) =>
    sendGameServiceResult(reply, await leaveDungeonMap(req.params.chatId, gameRouteMapLeaveBodySchema.parse(req.body))),
  );

  // POST /game/:chatId/map/enter: the party goes down into the place in town it stands at (a cave, a
  // mine, a crypt, a sewer, by its words): its map, laid out from the game and the
  // place's name as the Game Master's `[map:]` would be, or the one the party is already on.
  app.post<{ Params: { chatId: string } }>("/:chatId/map/enter", async (req, reply) =>
    sendGameServiceResult(reply, await enterDungeonMap(req.params.chatId, gameRouteMapEnterBodySchema.parse(req.body))),
  );

  // The world editor: a game's world as compiled, its hand edits, a place's people
  // The editor draws the compiled world with its edit layer on top and saves the whole layer; the
  // Engine checks every layer against the world it edits.

  // GET /game/worlds: the games with a world, for an editor to pick from.
  app.get("/worlds", async () => listGameWorlds());

  // GET /game/:chatId/world/edit: the world as compiled (before any edit), in a shape an editor draws,
  // the stored edit layer, and the ways as they run with it.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/edit", async (req, reply) =>
    sendGameServiceResult(reply, await readWorldForEdits(req.params.chatId)),
  );

  // GET /game/:chatId/world/town?settlement=: a settlement's town for a town editor.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/town", async (req, reply) => {
    const { settlement } = gameRouteWorldTownQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readWorldTownForEditor(req.params.chatId, settlement));
  });

  // GET /game/:chatId/world/interior?settlement=&building=: a building's rooms for a room editor.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/interior", async (req, reply) => {
    const { settlement, building } = gameRouteWorldInteriorQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readWorldInteriorForEditor(req.params.chatId, { settlement, building }));
  });

  // PUT /game/:chatId/world/edits: the whole edit layer, checked against the world; an empty one clears it.
  //
  // A caller that read the layer first may pass it as `expected`, the "Last write wins" of a maker
  // screen made safe: the layer is compared with it inside the write itself, so one saved by another
  // writer meanwhile is refused instead of replaced by this draft (#7743).
  app.put<{ Params: { chatId: string } }>("/:chatId/world/edits", async (req, reply) => {
    const { chatId } = req.params;
    const body = (req.body ?? {}) as { edits?: unknown; expected?: unknown };
    const parsed = worldEditsSchema.safeParse(body.edits);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return reply.status(400).send({ error: `The edits do not read: ${issue?.path.join(".")}: ${issue?.message}` });
    }
    return sendGameServiceResult(reply, await saveWorldEdits(chatId, body, parsed.data));
  });

  // Setting kits for a maker: the starter kits, the games' kits, and a kit checked and
  // written as a file, so a kit editor (Pixelforge's) never writes one this Engine would refuse

  // GET /game/world-kits: the starter kits, and each game's kit.
  app.get("/world-kits", async () => listWorldKits());

  // GET /game/world-kits/starter/:id: a starter kit, as a kit reads.
  app.get<{ Params: { id: string } }>("/world-kits/starter/:id", async (req, reply) => {
    const starter = WORLD_STARTER_KITS.find((kit) => kit.id === req.params.id);
    const read = starter ? parseWorldKit(starter) : null;
    if (!read?.ok) return notFound(reply, "No such starter kit.");
    return { kit: read.kit };
  });

  // GET /game/:chatId/world-kit: the kit a game keeps.
  app.get<{ Params: { chatId: string } }>("/:chatId/world-kit", async (req, reply) =>
    sendGameServiceResult(reply, await readGameWorldKit(req.params.chatId)),
  );

  // POST /game/world-kits/check {kit}: the kit as this Engine reads it, and as a kit file; or why not.
  app.post("/world-kits/check", async (req, reply) => {
    const read = parseWorldKit((req.body as { kit?: unknown } | undefined)?.kit);
    if (!read.ok) {
      return reply
        .status(400)
        .send({ error: `The kit does not read: ${read.issues[0]}`, issues: read.issues.slice(0, 20) });
    }
    return { kit: read.kit, file: worldKitFile(read.kit) };
  });

  // POST /game/world-kits/read {text}: a kit file, read; or why it cannot be.
  app.post("/world-kits/read", { bodyLimit: WORLD_SHARE_FILE_MAX_BYTES * 6 + 16_384 }, async (req, reply) => {
    const { text } = gameRouteWorldKitsReadBodySchema.parse(req.body);
    const read = readWorldKitFile(text);
    if (!read.ok) return reply.status(400).send({ error: read.issues[0], issues: read.issues });
    return { kit: read.kit, notes: read.notes };
  });

  // POST /game/experience/check (Capability API 1.350): a whole map pack an author is about to export,
  // checked as an installed one is read, without installing it.
  app.post("/experience/check", { bodyLimit: 128 * 1024 * 1024 }, async (req, reply) => {
    const body = req.body as Partial<MapPackCheckInput> | null;
    if (
      !body ||
      typeof body !== "object" ||
      !body.files ||
      typeof body.files !== "object" ||
      Array.isArray(body.files)
    ) {
      return reply.status(400).send({ error: "Send the map pack block, its files by path and its assets." });
    }
    const assets = Array.isArray(body.assets)
      ? body.assets.flatMap((asset) =>
          asset && typeof asset.path === "string" && Number.isFinite(asset.bytes)
            ? [{ path: asset.path, bytes: Number(asset.bytes) }]
            : [],
        )
      : [];
    return checkMapPack({ mapPack: body.mapPack, files: body.files as Record<string, unknown>, assets });
  });

  // GET /game/experience-map-pack/:packageId: an installed Experience's map pack, checked,
  // for the setup wizard to lock to and a game to draw with; null when it ships none.
  app.get<{ Params: { packageId: string } }>("/experience-map-pack/:packageId", async (req, reply) => {
    const read = await readMapPack(req.params.packageId);
    if (!read) return { mapPack: null };
    if (!read.ok)
      return reply.status(400).send({ error: `Marinara could not read this Experience's map pack: ${read.reason}` });
    return { mapPack: read.pack };
  });

  // GET /game/:chatId/world/file: the game's world as a share file: its kit, and its world
  app.get<{ Params: { chatId: string } }>("/:chatId/world/file", async (req, reply) =>
    sendGameServiceResult(reply, await readWorldFile(req.params.chatId)),
  );

  // A game's story script, for a maker: read, saved (checked against the game's world,
  // its hand edits included) and taken away. What the story has done so far is folded from the replies,
  // so a script changed mid-game never rewrites it.

  // GET /game/:chatId/story
  app.get<{ Params: { chatId: string } }>("/:chatId/story", async (req, reply) =>
    sendGameServiceResult(reply, await readStory(req.params.chatId)),
  );

  // PUT /game/:chatId/story {story, expected} — `story: null` takes the story away.
  //
  // A caller that read the story first may pass it as `expected`: compared inside the write itself, so a
  // story saved by another writer meanwhile is refused instead of replaced (#7743).
  app.put<{ Params: { chatId: string } }>("/:chatId/story", async (req, reply) =>
    sendGameServiceResult(reply, await saveStory(req.params.chatId, req.body)),
  );

  // DELETE /game/:chatId/story
  app.delete<{ Params: { chatId: string } }>("/:chatId/story", async (req, reply) =>
    sendGameServiceResult(reply, await deleteStory(req.params.chatId)),
  );

  // GET /game/:chatId/world/people?place=: a place's people as the game has them, edits applied.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/people", async (req, reply) => {
    const { place } = gameRouteWorldPeopleQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readWorldPeople(req.params.chatId, place));
  });

  // GET /game/:chatId/world — the game's world for its screen: as its snapshot keeps it, so the
  // screen never makes it again from the recipe.
  app.get<{ Params: { chatId: string } }>("/:chatId/world", async (req, reply) =>
    sendGameServiceResult(reply, await readWorld(req.params.chatId)),
  );

  // POST /game/:chatId/world {worldKit, world, worldSnapshot?, story?} — a world for a game made without
  // one, only ever when the player asks: checked as a new game's world is, kept as its
  // snapshot, then named in the session's metadata, so later sessions take it as they take any world. It
  // starts now: the game's past turns, map and people are left as they are.
  app.post<{ Params: { chatId: string } }>("/:chatId/world", async (req, reply) => {
    // A legacy game is not turned into an Overworld game while Overworld games are locked.
    if (!isOverworldGamesEnabled()) {
      return reply
        .status(403)
        .send({ error: "Overworld games are not available on this server yet.", code: "overworld_locked" });
    }
    const body = gameRouteWorldBodySchema.safeParse(req.body);
    if (!body.success) {
      const issue = body.error.issues[0];
      return reply.status(400).send({ error: `The world does not read: ${issue?.path.join(".")}: ${issue?.message}` });
    }
    return sendGameServiceResult(reply, await giveGameWorld(req.params.chatId, body.data));
  });

  // GET /game/:chatId/overworld
  app.get<{ Params: { chatId: string } }>("/:chatId/overworld", async (req, reply) =>
    sendGameServiceResult(reply, await readOverworld(req.params.chatId)),
  );

  // POST /game/:chatId/overworld/walk
  app.post<{ Params: { chatId: string } }>("/:chatId/overworld/walk", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await walkOverworld(req.params.chatId, gameRouteOverworldWalkBodySchema.parse(req.body)),
    ),
  );

  // PUT /game/:chatId/journal/entries/:entryIndex
  app.put<{ Params: { chatId: string; entryIndex: string } }>(
    "/:chatId/journal/entries/:entryIndex",
    async (req, reply) => {
      const entryIndex = gameRouteEntryIndexSchema.parse(req.params.entryIndex);
      const { title, content } = gameRouteJournalEntriesBodySchema.parse(req.body);
      return sendGameServiceResult(reply, await editJournalEntry(req.params.chatId, entryIndex, { title, content }));
    },
  );

  // DELETE /game/:chatId/journal/entries/:entryIndex
  app.delete<{ Params: { chatId: string; entryIndex: string } }>(
    "/:chatId/journal/entries/:entryIndex",
    async (req, reply) => {
      const entryIndex = gameRouteEntryIndexSchema.parse(req.params.entryIndex);
      return sendGameServiceResult(reply, await deleteJournalEntry(req.params.chatId, entryIndex));
    },
  );

  // PUT /game/:chatId/notes
  app.put<{ Params: { chatId: string } }>("/:chatId/notes", async (req) => {
    const { notes } = gameRouteNotesBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(req.params.chatId);
    if (!chat) throw new Error("Chat not found");

    await chats.patchMetadata(req.params.chatId, () => ({ gamePlayerNotes: notes }));

    return { ok: true };
  });

  const {
    withExperienceStateWriteLock,
    readExperienceState,
    saveExperienceState,
    deleteExperienceState,
    exportExperienceState,
    importExperienceState,
  } = createExperienceState(app.db);

  // GET /game/:chatId/experience-state
  app.get<{ Params: { chatId: string } }>("/:chatId/experience-state", async (req, reply) =>
    sendGameServiceResult(reply, await readExperienceState(req.params.chatId)),
  );

  // PUT /game/:chatId/experience-state
  // Route-level bodyLimit so an oversize save dies at the socket with 413 instead of
  // being buffered and parsed under the app-wide 256 MiB ceiling: the raw JSON body
  // can spend up to 6 bytes per stored UTF-16 unit (\uXXXX escapes), plus envelope.
  app.put<{ Params: { chatId: string } }>(
    "/:chatId/experience-state",
    { bodyLimit: MAX_EXPERIENCE_STATE_CHARS * 6 + 16_384 },
    async (req, reply) =>
      sendGameServiceResult(
        reply,
        await saveExperienceState(req.params.chatId, gameRouteExperienceStateBodySchema.parse(req.body ?? {})),
      ),
  );

  // Experience save management: delete / export / import (#5405)
  // Three player-initiated verbs over the same namespace the GET/PUT above own.
  // Nothing automatic calls any of them: a package surfaces them behind explicit
  // player action ("New Game", "Free up space", "Back up this campaign"). All three
  // reuse resolveExperienceStateGameType, so a chat without a valid game-mode stamp
  // gets the same 409 the GET/PUT give and a missing chat the same 404; all three run
  // inside withExperienceStateWriteLock, so none of them can interleave with a concurrent
  // save's delete-then-insert (export included — a backup has to be atomic against a
  // concurrent save by construction). CSRF needs no route-level work: the app's
  // onRequest hook treats DELETE and POST as unsafe methods (UNSAFE_METHODS covers
  // POST/PUT/PATCH/DELETE) for every /api/ path, so both are origin-checked already.

  // DELETE /game/:chatId/experience-state
  app.delete<{ Params: { chatId: string } }>("/:chatId/experience-state", async (req, reply) =>
    sendGameServiceResult(reply, await deleteExperienceState(req.params.chatId)),
  );

  // GET /game/:chatId/experience-state/export
  app.get<{ Params: { chatId: string } }>("/:chatId/experience-state/export", async (req, reply) =>
    sendGameServiceResult(reply, await exportExperienceState(req.params.chatId)),
  );

  // POST /game/:chatId/experience-state/import
  app.post<{ Params: { chatId: string } }>(
    "/:chatId/experience-state/import",
    { bodyLimit: EXPERIENCE_STATE_IMPORT_BODY_LIMIT },
    async (req, reply) => sendGameServiceResult(reply, await importExperienceState(req.params.chatId, req.body)),
  );

  const { generateExperience } = createExperienceGeneration(app.db);

  app.post<{ Params: { chatId: string } }>(
    "/:chatId/experience-generation",
    // Entry IDs can outgrow 64 KiB before their selected content reaches the model context limit.
    { bodyLimit: 1024 * 1024 },
    async (req, reply) =>
      sendGameServiceResult(
        reply,
        await generateExperience(
          req.params.chatId,
          gameRouteExperienceGenerationSchema.parse(req.body ?? {}),
          (timeoutMs, label) => createResponseAbortSignal(reply, timeoutMs, label),
        ),
      ),
  );

  const { saveWidgets, editGameData } = createGameHandEdits(app.db);

  // PUT /game/:chatId/widgets
  app.put<{ Params: { chatId: string } }>("/:chatId/widgets", async (req, reply) => {
    const { widgets: rawWidgets, expected } = gameRouteWidgetsBodySchema.parse(req.body);
    const checksBaseline = "expected" in ((req.body ?? {}) as object);
    return sendGameServiceResult(
      reply,
      await saveWidgets(req.params.chatId, { widgets: rawWidgets, expected }, checksBaseline),
    );
  });

  // PATCH /game/:chatId/data
  app.patch<{ Params: { chatId: string } }>("/:chatId/data", async (req, reply) => {
    const parsed = gameDataEditRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid game data edit", issues: [] });
    const { edits } = parsed.data;
    if (new Set(edits.map((edit) => edit.key)).size !== edits.length) {
      return reply.status(400).send({ error: "Each key may be edited once per save", issues: [] });
    }
    return sendGameServiceResult(reply, await editGameData(req.params.chatId, edits));
  });

  const { runPartyTurn } = createPartyTurn(app.db);

  // POST /game/party-turn
  app.post("/party-turn", async (req, reply) =>
    runPartyTurn(gameRoutePartyTurnSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  const { findSceneMusic, playSceneMusic } = createGameSceneMusic(app.db);

  // POST /game/spotify/candidates
  app.post("/spotify/candidates", async (req, reply) =>
    sendGameServiceResult(reply, await findSceneMusic(gameRouteSpotifyCandidatesSchema.parse(req.body))),
  );

  // POST /game/spotify/play
  app.post("/spotify/play", async (req, reply) =>
    sendGameServiceResult(reply, await playSceneMusic(gameRouteSpotifyPlaySchema.parse(req.body))),
  );

  const { wrapScene } = createSceneWrap(app.db);

  // POST /game/scene-wrap
  app.post("/scene-wrap", async (req, reply) =>
    wrapScene(gameRouteSceneWrapSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  const { listStoryboards, generateStoryboard } = createGameStoryboards(app.db);

  app.get<{
    Params: { chatId: string };
    Querystring: { messageId?: string; swipeIndex?: string; limit?: string };
  }>("/storyboards/:chatId", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await listStoryboards(req.params.chatId, gameRouteListStoryboardsQuerySchema.parse(req.query)),
    ),
  );

  app.post("/storyboard/generate", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await generateStoryboard(
        gameRouteGenerateStoryboardSchema.parse(req.body),
        (timeoutMs, label) => createResponseAbortSignal(reply, timeoutMs, label),
        (task) => retainSequentialGameTask(req, task),
      ),
    ),
  );

  const { listSceneVideos, generateSceneVideo } = createSceneVideos(app.db);

  app.get<{ Params: { chatId: string } }>("/scene-videos/:chatId", async (req, reply) =>
    sendGameServiceResult(reply, await listSceneVideos(req.params.chatId)),
  );

  app.get<{ Params: { chatId: string; filename: string } }>(
    "/scene-videos/file/:chatId/:filename",
    async (req, reply) => {
      const { chatId, filename } = req.params;
      if (
        !chatId ||
        chatId.includes("..") ||
        chatId.includes("/") ||
        chatId.includes("\\") ||
        !GAME_SCENE_VIDEO_FILENAME_RE.test(filename)
      ) {
        return reply.status(400).send({ error: "Invalid scene video path" });
      }

      const normalizedFilePath = `${chatId}/${filename}`;
      const storage = createGameSceneVideosStorage(app.db);
      const videos = await storage.listByChatId(chatId);
      const matchingRow = videos.find((video) => video.filePath.replace(/\\/g, "/") === normalizedFilePath);
      if (!matchingRow) return notFound(reply, "Scene video not found");

      // A missing file fails the check with the same 404.
      const video = await openGameSceneVideoFile(chatId, filename);
      if (!video) return notFound(reply, "Scene video file not found");

      return sendValidatedMediaFile(reply, video, {
        method: req.method,
        rangeHeader: req.headers.range,
        cacheControl: "public, max-age=31536000, immutable",
      });
    },
  );

  app.post("/generate-scene-video", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await generateSceneVideo(gameRouteGenerateSceneVideoSchema.parse(req.body), (timeoutMs, label) =>
        createResponseAbortSignal(reply, timeoutMs, label),
      ),
    ),
  );

  const { previewGameAssets, generateGameAssets } = createGameAssets(app.db);

  app.post("/generate-assets/preview", async (req) => previewGameAssets(gameRouteGenerateAssetsSchema.parse(req.body)));

  // POST /game/generate-assets
  app.post("/generate-assets", async (req, reply) =>
    generateGameAssets(gameRouteGenerateAssetsSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  const { createCheckpoint, loadCheckpoint } = createGameCheckpoints(app.db, options, withExperienceStateWriteLock);

  // POST /game/checkpoint
  app.post("/checkpoint", async (req) => createCheckpoint(gameRouteCheckpointCreateSchema.parse(req.body)));

  // GET /game/:chatId/checkpoints
  // List all checkpoints for a chat.
  app.get("/:chatId/checkpoints", async (req) => {
    const { chatId } = req.params as { chatId: string };
    const checkpoints = createCheckpointService(app.db);
    return checkpoints.listForChat(chatId);
  });

  // DELETE /game/checkpoint/:id
  // Delete a specific checkpoint.
  app.delete("/checkpoint/:id", async (req) => {
    const { id } = req.params as { id: string };
    // Optional chatId keeps the lazy store from loading the whole table for a bare-id delete.
    const { chatId } = req.query as { chatId?: string };
    const checkpoints = createCheckpointService(app.db);
    await checkpoints.deleteById(id, typeof chatId === "string" && chatId ? chatId : undefined);
    return { ok: true };
  });

  // POST /game/checkpoint/load
  app.post("/checkpoint/load", async (req) => loadCheckpoint(gameRouteCheckpointLoadSchema.parse(req.body)));
}
