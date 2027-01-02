// Game: a game's maps and where the party is (#10605): the model drawing a map for a place, the party moving on it,
// walking the overworld, a town and the maps it goes down into, and the weather where it is.
import { z } from "zod";
import {
  gameRouteMapGenerateSchema,
  gameWorldBattlefields,
  extractLeadingThinkingBlocks,
  type GameMap,
  gameRouteMapMoveSchema,
  gameRouteMapBindingSchema,
  gameRouteWeatherUpdateBodySchema,
  normalizeWeatherType,
  type GameWorld,
  worldPresent,
  gameStoryFromMetadata,
  worldSiteLocks,
  storyPlaceSeasons,
  storyState,
  readStoryLedger,
  worldWalkFromMetadata,
  worldPlaceInForce,
  lastGamePlace,
  worldOverworldSpot,
  worldIsSite,
  worldSettlementOf,
  worldTown,
  worldTownSpotFromMetadata,
  worldPlaceByName,
  worldAddedPlace,
  worldTownDoor,
  worldTownVisitFromMetadata,
  gameRouteTownInteriorQuerySchema,
  worldInterior,
  gameRouteTownVisitBodySchema,
  worldTownPath,
  worldTownMinutes,
  type WorldTownVisit,
  WORLD_WALK_STEPS_MAX,
  gameDungeonMapFromMetadata,
  gameDungeonWalkFromMetadata,
  gameRouteMapWalkBodySchema,
  type GameDungeonWalk,
  type GameDungeonMap,
  dungeonFromGameDungeonMap,
  dungeonPath,
  dungeonWalkMinutes,
  gameRouteMapLeaveBodySchema,
  gameDungeonOnWayOut,
  gameRouteMapEnterBodySchema,
  worldKitArtFamily,
  gameWorldKitFromMetadata,
  worldPlaceMap,
  dungeonSetForPlace,
  dungeonSetFor,
  gameDungeonMapSchema,
  gameDungeonMapFromPlaceMap,
  worldCast,
  gameDungeonSeed,
  gameRouteOverworldWalkBodySchema,
  worldTrip,
  type WorldWalk,
  worldWalkJoined,
} from "@marinara-engine/shared";
import { normalizeMapGenerationContext, buildMapGenerationPrompt } from "./map.service.js";
import { systemMessageWithTexts } from "../generation/prompt-texts.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import {
  resolveConnection,
  createGameMainProvider,
  createResponseAbortTracker,
  runGameChatComplete,
  gameGenOptions,
  resolveStoredGameGenerationParameters,
} from "./game-generation-runtime.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { parseMeta, parseJSON, updateLatestGameStateWithTrackerLocks } from "./game-chat-records.js";
import { getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { logger } from "../../lib/logger.js";
import { getGameMapsFromMeta, ensureGameMapId, withActiveGameMapMeta, getGameMapId } from "./map-position.service.js";
import type { DB } from "../../db/connection.js";
import { createGameMetaLoaders } from "./game-meta-loaders.js";
import { GameRouteRefusal } from "./game-request-results.js";
import {
  type UpdateGameMapBindingInput,
  updateGameMapBinding,
  GameMapBindingError,
} from "../spatial-context/game-map-binding.js";
import { parseStoredSpatialDefinition } from "../spatial-context/state-resolution.js";
import { loadGameWorld } from "./game-world.service.js";
import { type GameTime, createInitialTime, addMinutes, formatGameTime } from "./time.service.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { gameRepliesBefore } from "./game-market.service.js";
import { resolveOwnerSpatialProjection } from "../spatial-context/projection.js";
import { passGameInventoryTime } from "./game-inventory.service.js";
import {
  WeatherType,
  environmentHeldPlaces,
  gameDungeonLinkAt,
  gameDungeonMapForFloor,
  gameDungeonOnWayDown,
  gameDungeonOnWayUp,
  gameDungeonPlannedMap,
  gameDungeonSiteMap,
  readEnvironmentHolds,
  sitePlanInputOf,
  siteWalk,
  worldBandCells,
  worldEnvironmentHolds,
  worldSettlementBands,
} from "@marinara-engine/shared";
import {
  dungeonCatchOnPath,
  dungeonGuardMarks,
  dungeonPlanContext,
  dungeonSiteHere,
  dungeonSiteReplies,
  gameDay,
} from "./dungeon-spawns.service.js";
import { gameWeatherNow } from "./world-weather.service.js";
import { regionSpawnGame } from "./region-spawns.service.js";

export function createGameMaps(db: DB) {
  const { buildHydratedGameMeta } = createGameMetaLoaders(db);

  const generateMap = async ({
    chatId,
    locationType,
    context,
    connectionId,
  }: z.infer<typeof gameRouteMapGenerateSchema>): Promise<unknown> => {
    const mapContext = normalizeMapGenerationContext(context);
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, connectionId, chat);
    const provider = await createGameMainProvider(connections, conn, baseUrl);

    const messages: ChatMessage[] = [
      // The context stands before the rules: on a small window its oldest part gives way, not the rules.
      systemMessageWithTexts(
        buildMapGenerationPrompt(locationType, mapContext, gameWorldBattlefields(parseMeta(chat.metadata))),
        [{ text: mapContext, keepEnd: true }],
      ),
      { role: "user", content: "Generate the map." },
    ];

    // Only the time limit stops it: a client that goes away (#10917) still gets its map saved.
    const mapAbortSignal = createResponseAbortTracker(
      null,
      getChatGenerationTimeoutMs(),
      "Game map generation",
      "chat",
    ).signal;
    const result = await runGameChatComplete(
      provider,
      messages,
      gameGenOptions(
        conn.model,
        {
          temperature: 0.6,
          signal: mapAbortSignal,
        },
        resolveStoredGameGenerationParameters(parseMeta(chat.metadata), defaultGenerationParameters),
        conn.provider,
      ),
      "Game map generation",
    );
    const mapExtraction = extractLeadingThinkingBlocks(result.content ?? "");
    const mapContent = mapExtraction.content;
    if (mapExtraction.thinking) {
      logger.debug(
        "[game/map/generate] Thinking tokens (%d chars):\n%s",
        mapExtraction.thinking.length,
        mapExtraction.thinking,
      );
    }

    let map: GameMap;
    try {
      map = parseJSON(mapContent) as GameMap;
    } catch {
      throw new Error("Failed to parse map from AI response");
    }

    // #10341: the model call above can take a while, and the chat may be saved in the meantime (a Chat
    // Settings change, a move on another map). Add the map to the chat's metadata as it is NOW, inside the
    // per-chat metadata queue, instead of writing back the copy read before the call.
    let mapWithId: GameMap = map;
    const saved = await chats.patchMetadata(chatId, async (current) => {
      const existingMaps = getGameMapsFromMeta(current);
      mapWithId = ensureGameMapId(map, existingMaps);
      const hydrated = await buildHydratedGameMeta(
        chatId,
        withActiveGameMapMeta({ ...current, gameMaps: existingMaps }, mapWithId),
      );
      // Only the keys adding a map and hydrating can change, so the rest of the chat stays as it is now.
      return {
        gameMap: hydrated.gameMap,
        gameMaps: hydrated.gameMaps,
        activeGameMapId: hydrated.activeGameMapId,
        gameJournal: hydrated.gameJournal,
        gameNpcs: hydrated.gameNpcs,
      };
    });
    if (!saved) throw new Error("Chat not found");
    const hydratedMeta = parseMeta(saved.metadata);

    return {
      map: (hydratedMeta.gameMap as GameMap) ?? mapWithId,
      maps: getGameMapsFromMeta(hydratedMeta),
      activeGameMapId: (hydratedMeta.activeGameMapId as string | null) ?? getGameMapId(hydratedMeta.gameMap as GameMap),
    };
  };

  const moveOnMap = async ({ chatId, position, mapId }: z.infer<typeof gameRouteMapMoveSchema>) => {
    const chats = createChatsStorage(db);

    // #10341: read, change and write the map inside the per-chat metadata queue, so a save that lands in
    // between (Chat Settings, a map being generated) is not overwritten with an older copy of the chat.
    let movedMap: GameMap | null = null;
    let movedTo: string | null = null;
    const saved = await chats.patchMetadata(chatId, async (current) => {
      const maps = getGameMapsFromMeta(current);
      const targetMapId =
        mapId ?? (current.activeGameMapId as string | null) ?? getGameMapId(current.gameMap as GameMap);
      const map =
        maps.find((entry, index) => getGameMapId(entry, index) === targetMapId) ?? (current.gameMap as GameMap | null);
      if (!map) throw new Error("No map exists for this game");

      const updatedMap = { ...map, partyPosition: position };

      if (map.type === "grid" && typeof position === "object" && "x" in position) {
        const cells = [...(map.cells || [])];
        const cellIdx = cells.findIndex((c) => c.x === position.x && c.y === position.y);
        if (cellIdx !== -1) {
          cells[cellIdx] = { ...cells[cellIdx]!, discovered: true };
          updatedMap.cells = cells;
        }
      } else if (map.type === "node" && typeof position === "string") {
        const nodes = [...(map.nodes || [])];
        const nodeIdx = nodes.findIndex((n) => n.id === position);
        if (nodeIdx !== -1) {
          nodes[nodeIdx] = { ...nodes[nodeIdx]!, discovered: true };
          updatedMap.nodes = nodes;
        }
      }

      // Resolve the destination's label so hydration's location-derived reconciliation
      // (syncGameMapMetaPartyPosition + reconcileJournal) runs against the explicit move
      // instead of the stale snapshot location.
      const explicitLocation =
        typeof position === "string"
          ? (updatedMap.nodes?.find((node) => node.id === position)?.label ?? position)
          : (updatedMap.cells?.find((cell) => cell.x === position.x && cell.y === position.y)?.label ?? null);
      movedTo = explicitLocation;

      const hydratedMeta = await buildHydratedGameMeta(chatId, withActiveGameMapMeta(current, updatedMap), {
        explicitLocation,
      });
      // syncGameMapMetaPartyPosition matches by label across all maps, so a label collision
      // could leave hydratedMeta.gameMap pointing at a different map than the one the client
      // clicked within. Anchor finalMap to the hydrated copy of the target map (falling back
      // to updatedMap) and re-apply the exact chosen position so the response stays consistent
      // with the user's click.
      const hydratedMaps = getGameMapsFromMeta(hydratedMeta);
      const hydratedTargetMap =
        hydratedMaps.find((entry, index) => getGameMapId(entry, index) === targetMapId) ?? updatedMap;
      const finalMap: GameMap = { ...hydratedTargetMap, partyPosition: position };
      movedMap = finalMap;
      const moved = withActiveGameMapMeta(hydratedMeta, finalMap);
      return {
        gameMap: moved.gameMap,
        gameMaps: moved.gameMaps,
        activeGameMapId: moved.activeGameMapId,
        gameJournal: moved.gameJournal,
        gameNpcs: moved.gameNpcs,
      };
    });
    if (!saved) throw new Error("Chat not found");
    // The tracker's place follows the move. Left as it was, the next hydration put the party back where the tracker
    // last said, and the Game Master kept telling the old place.
    if (movedTo) await updateLatestGameStateWithTrackerLocks(createGameStateStorage(db), chatId, { location: movedTo });
    const finalMeta = parseMeta(saved.metadata);

    return {
      map: (finalMeta.gameMap as GameMap) ?? movedMap,
      maps: getGameMapsFromMeta(finalMeta),
      activeGameMapId: (finalMeta.activeGameMapId as string | null) ?? getGameMapId(finalMeta.gameMap as GameMap),
    };
  };

  return { generateMap, moveOnMap };
}

/** Where the party is and how it gets about: the overworld, the town it is in and the maps it goes down into, a
 *  Game map's place on the world map, and the weather where the party is, whose season the place can hold. */
export function createGamePlaces(db: DB) {
  const bindGameMap = async (input: z.infer<typeof gameRouteMapBindingSchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(input.chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found.", code: "game_chat_missing" });
    if (chat.mode !== "game") {
      return new GameRouteRefusal(400, { error: "Map bindings require a Game chat.", code: "game_mode_required" });
    }
    try {
      const bindingInput = input as UpdateGameMapBindingInput & { chatId: string };
      const updated = await chats.patchMetadata(input.chatId, (metadata) => {
        const definition = parseStoredSpatialDefinition(metadata);
        if (!definition?.enabled) {
          throw Object.assign(new Error("Enable and save the world map before binding Game maps."), {
            code: "spatial_definition_missing",
            statusCode: 409,
          });
        }
        if (
          input.spatialLocationId &&
          !definition.locations.some(
            (location) => location.id === input.spatialLocationId && location.status === "active",
          )
        ) {
          throw Object.assign(new Error("The selected hierarchical location no longer exists."), {
            code: "spatial_location_missing",
            statusCode: 400,
          });
        }
        return updateGameMapBinding(metadata, bindingInput);
      });
      if (!updated) return new GameRouteRefusal(404, { error: "Chat not found.", code: "game_chat_missing" });
      const updatedMetadata = parseMeta(updated.metadata);
      return {
        sessionChat: updated,
        map: updatedMetadata.gameMap as GameMap,
        maps: getGameMapsFromMeta(updatedMetadata),
        activeGameMapId:
          (updatedMetadata.activeGameMapId as string | null) ?? getGameMapId(updatedMetadata.gameMap as GameMap | null),
      };
    } catch (error) {
      if (
        error instanceof Error &&
        "statusCode" in error &&
        typeof error.statusCode === "number" &&
        "code" in error &&
        typeof error.code === "string"
      ) {
        return new GameRouteRefusal(error.statusCode, { error: error.message, code: error.code });
      }
      if (error instanceof GameMapBindingError) {
        return new GameRouteRefusal(400, { error: error.message, code: error.code });
      }
      throw error;
    }
  };

  // The weather where the party is (world-weather.service): read from the world's climate at the party's
  // map cell and the game's clock, so it drifts instead of being rolled fresh. "set" (the scene analyzer,
  // the Game Master) asks for a weather, which is fitted to the place: never snow in a hot desert.
  const updateWeather = async (input: z.infer<typeof gameRouteWeatherUpdateBodySchema>) => {
    const { chatId, action, location, type } = input;
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const previous = meta.gameWeather as { type?: string; temperature?: number } | undefined;
    let wanted: WeatherType | null = null;
    if (action === "set" && type) {
      wanted = normalizeWeatherType(type) ?? null;
      if (!wanted) return { changed: false, weather: meta.gameWeather ?? null };
    }
    const weather = await gameWeatherNow(db, chatId, meta, { location, wanted });
    const changed =
      !!wanted ||
      previous?.type !== weather.type ||
      Math.abs((previous?.temperature ?? NaN) - weather.temperature) >= 1;
    if (!changed && previous && (previous as { note?: string }).note === weather.note) {
      return { changed: false, weather: meta.gameWeather ?? null };
    }

    // #5076: narrow queued patch so a concurrent metadata write is merged, not clobbered.
    await chats.patchMetadata(chatId, { gameWeather: weather });
    // Also update the game state snapshot so WeatherEffects picks it up
    const gameStateStore = createGameStateStorage(db);
    await updateLatestGameStateWithTrackerLocks(gameStateStore, chatId, {
      weather: weather.type,
      temperature: `${weather.temperature}°C`,
    });
    return { changed, weather };
  };

  // The overworld
  // Where the party is on it: where a walk it has pending took it, else the settlement of the place in
  // force, as a turn reads it.
  const overworldPlace = async (chatId: string, meta: Record<string, unknown>, world: GameWorld) => {
    const replies = await gameRepliesBefore(db, chatId);
    const present = worldPresent(world, replies.ledger);
    // The sites the story keeps closed until the Game Master opens them (design-game-overworld-sites.md).
    // Reveals from every session (carried ones first), not only this one's.
    const story = gameStoryFromMetadata(meta, world);
    const locks = worldSiteLocks(world, story, replies.all);
    // The places the story holds at a season whatever the day (1.351).
    const storySeasons = story
      ? storyPlaceSeasons(story, storyState(story, readStoryLedger(replies.all)).seasons, world)
      : {};
    // The Game Master's holds (environment.ts) draw over the story's: a cursed autumn, a city of night.
    const holds = readEnvironmentHolds(replies.all, worldEnvironmentHolds(world));
    const seasons = { ...storySeasons, ...environmentHeldPlaces(holds, world, "season") };
    const lights = environmentHeldPlaces(holds, world, "light");
    const walk = worldWalkFromMetadata(meta);
    if (walk) return { here: walk.to, walk, present, placeName: undefined, locks, seasons, lights };
    const place = worldPlaceInForce(
      world,
      lastGamePlace(replies.scoped),
      (await resolveOwnerSpatialProjection(chatId, {}, meta))?.currentLocationId,
    );
    return {
      here: worldOverworldSpot(world, present, place?.name)?.id ?? null,
      walk: null,
      present,
      locks,
      seasons,
      lights,
      placeName: place?.name,
    };
  };

  // The town the party is in
  // Laid out from the world, with where in it the party stands: where it last walked to there, else the
  // building of the place in force when that is a place in town, else the square.
  const townOf = async (chatId: string, meta: Record<string, unknown>, world: GameWorld) => {
    const { here: overworldAt, present, placeName } = await overworldPlace(chatId, meta, world);
    // At a site a few steps out of its settlement, the party is still by that settlement's town.
    const here =
      overworldAt && worldIsSite(world, overworldAt)
        ? (worldSettlementOf(world, overworldAt)?.id ?? null)
        : overworldAt;
    const town = here ? worldTown(world, here, present) : null;
    if (!town) return null;
    const spot = worldTownSpotFromMetadata(meta);
    const named = placeName
      ? (worldPlaceByName(world.world, placeName)?.id ?? worldAddedPlace(world, present, placeName)?.place.id)
      : undefined;
    const at =
      (spot?.settlementId === town.settlementId && worldTownDoor(town, spot.at) ? spot.at : undefined) ??
      town.buildings.find((building) => named && building.placeId === named)?.id ??
      "square";
    const visit = worldTownVisitFromMetadata(meta);
    return { town, at, visit: visit?.settlementId === town.settlementId ? visit : null, pending: visit };
  };

  const readTown = async (chatId: string) => {
    const chat = await createChatsStorage(db).getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(db, chat.id, meta) : null;
    const found = world ? await townOf(chatId, meta, world) : null;
    return { town: found ? { ...found.town, at: found.at, visit: found.visit } : null };
  };

  // The rooms of a building in the town the party is in, as the world keeps them.
  const readTownInterior = async (
    chatId: string,
    building: z.infer<typeof gameRouteTownInteriorQuerySchema>["building"],
  ) => {
    const chat = await createChatsStorage(db).getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(db, chat.id, meta) : null;
    const found = world ? await townOf(chatId, meta, world) : null;
    if (!world || !found) return new GameRouteRefusal(400, { error: "The party is not in a town." });
    const interior = worldInterior(world, found.town, building);
    return interior ? { interior } : new GameRouteRefusal(404, { error: "No such building in this town." });
  };

  // A walk across town to a building or the square: its minutes on the game's clock, where the party
  // stands kept, and the visit kept for the next turn to tell the Game Master.
  const visitTown = async (chatId: string, { to }: z.infer<typeof gameRouteTownVisitBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(db, chat.id, meta) : null;
    const found = world ? await townOf(chatId, meta, world) : null;
    if (!found) return new GameRouteRefusal(400, { error: "The party is not in a town." });
    if (!worldTownDoor(found.town, to)) return new GameRouteRefusal(400, { error: "No such place in this town." });
    if (to === found.at) return new GameRouteRefusal(400, { error: "The party is already there." });
    const path = worldTownPath(found.town, found.at, to) ?? [];
    const minutes = worldTownMinutes(found.town, found.at, to);
    let visit: WorldTownVisit | undefined;
    let time: GameTime | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      // A turn told the visit, another visit landed, or the party walked to another settlement, since the
      // town was read.
      if (
        (worldTownVisitFromMetadata(fresh)?.id ?? null) !== (found.pending?.id ?? null) ||
        (worldWalkFromMetadata(fresh)?.id ?? null) !== (worldWalkFromMetadata(meta)?.id ?? null)
      ) {
        throw Object.assign(new Error("The party has moved in the meantime. Try again."), { statusCode: 409 });
      }
      visit = {
        id: crypto.randomUUID(),
        settlementId: found.town.settlementId,
        to,
        minutes: (found.visit?.minutes ?? 0) + minutes,
        // Every cell walked since the last turn told, for the story's step events (map events).
        steps: [...(found.visit?.steps ?? []), ...path].slice(-WORLD_WALK_STEPS_MAX),
      };
      time = addMinutes((fresh.gameTime as GameTime) ?? createInitialTime(), minutes);
      return { gameTownVisit: visit, gameTownSpot: { settlementId: found.town.settlementId, at: to }, gameTime: time };
    });
    if (!updated || !visit || !time) return new GameRouteRefusal(404, { error: "Chat not found" });
    await updateLatestGameStateWithTrackerLocks(createGameStateStorage(db), chatId, {
      time: formatGameTime(time),
    });
    await passGameInventoryTime(db, chatId, minutes);
    return { visit, at: to, path, minutes, time, formatted: formatGameTime(time) };
  };

  const readDungeonMap = async (chatId: string) => {
    const chat = await createChatsStorage(db).getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const map = gameDungeonMapFromMetadata(meta);
    // Where the holders keep their posts (dungeon spawns; owner 2026-11-13: their guards show on the map,
    // squatters stay hidden until the party walks in on them).
    const site = map
      ? dungeonSiteHere({
          meta,
          setup: meta.gameSetupConfig as Record<string, unknown> | undefined,
          world: await loadGameWorld(db, chat.id, meta),
          replies: await dungeonSiteReplies(db, chat.id, meta),
        })
      : null;
    return { map, walk: gameDungeonWalkFromMetadata(meta), guards: site ? dungeonGuardMarks(site, gameDay(meta)) : [] };
  };

  const walkDungeonMap = async (chatId: string, body: z.infer<typeof gameRouteMapWalkBodySchema>) => {
    const chats = createChatsStorage(db);
    // Who holds the place (dungeon spawns): walking in on them stops the walk where they catch the party,
    // and the fight starts there (owner 2026-11-16: enemies catching up with the party start combat).
    const chat = await chats.getById(chatId);
    const before = chat ? parseMeta(chat.metadata) : null;
    const here =
      before && gameDungeonMapFromMetadata(before)
        ? dungeonSiteHere({
            meta: before,
            setup: before.gameSetupConfig as Record<string, unknown> | undefined,
            world: await loadGameWorld(db, chatId, before),
            replies: await dungeonSiteReplies(db, chatId, before),
          })
        : null;
    let path: Array<{ x: number; y: number }> | null = null;
    let minutes = 0;
    let met: { area: number; name: string } | undefined;
    let walk: GameDungeonWalk | undefined;
    let time: GameTime | undefined;
    let map: GameDungeonMap | undefined;
    let step: { unlocked: string[]; trap?: { area: number; dc: number }; met?: { area: number; name: string } } = {
      unlocked: [],
    };
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const kept = gameDungeonMapFromMetadata(fresh);
      if (!kept || kept.id !== body.map) {
        throw Object.assign(new Error("The party is not on that map."), { statusCode: 409 });
      }
      const cells = dungeonFromGameDungeonMap(kept);
      if (kept.at.x === body.x && kept.at.y === body.y) {
        throw Object.assign(new Error("The party is already there."), { statusCode: 400 });
      }
      path = dungeonPath(cells, kept.at, body);
      if (!path) throw Object.assign(new Error("There is no path to that spot."), { statusCode: 400 });
      // Into a room where foes are: they catch the party on its first step inside (not in the room it set
      // out from, which it may have fled a fight in).
      if (here && here.key && here.map.id === kept.id) {
        const caught = dungeonCatchOnPath(here, kept, path, gameDay(fresh));
        if (caught) {
          path = path.slice(0, caught.step + 1);
          met = { area: caught.area, name: caught.name };
        }
      }
      // A planned building: rooms walked into are seen, keys open locks, a hidden trap stops the walk.
      const walked = siteWalk(kept, path);
      path = walked.path;
      // A trap sprung before the foes were reached stops the walk short of them.
      if (met && walked.path.length < path.length) met = undefined;
      step = {
        unlocked: walked.unlocked,
        ...(walked.trap ? { trap: walked.trap } : {}),
        ...(met ? { met } : {}),
      };
      minutes = dungeonWalkMinutes(path.length);
      const pending = gameDungeonWalkFromMetadata(fresh);
      const before = pending?.map === kept.id ? pending : undefined;
      const unlocked = [...(before?.unlocked ?? []), ...walked.unlocked].slice(-12);
      const trap = walked.trap ?? before?.trap;
      walk = {
        id: crypto.randomUUID(),
        map: kept.id,
        from: pending?.map === kept.id ? pending.from : kept.at,
        to: walked.map.at,
        ...(unlocked.length ? { unlocked } : {}),
        ...(trap ? { trap } : {}),
        minutes: Math.min(600, (pending?.map === kept.id ? pending.minutes : 0) + minutes),
        // On a map made by hand: its place and every cell walked, for the story's step events.
        ...(kept.hand && kept.place
          ? {
              place: kept.place,
              steps: [...(pending?.map === kept.id ? (pending.steps ?? []) : []), ...path!].slice(
                -WORLD_WALK_STEPS_MAX,
              ),
            }
          : {}),
      };
      map = walked.map;
      time = addMinutes((fresh.gameTime as GameTime) ?? createInitialTime(), minutes);
      return { gameDungeonMap: map, gameDungeonWalk: walk, gameTime: time };
    });
    if (!updated || !walk || !time || !map) return new GameRouteRefusal(404, { error: "Chat not found" });
    await updateLatestGameStateWithTrackerLocks(createGameStateStorage(db), chatId, {
      time: formatGameTime(time),
    });
    await passGameInventoryTime(db, chatId, minutes);
    // This walk's own news (the walk record gathers every walk since the last turn): locks it opened, a
    // trap it set off.
    return { map, walk, path, minutes, time, formatted: formatGameTime(time), step };
  };

  const leaveDungeonMap = async (chatId: string, body: z.infer<typeof gameRouteMapLeaveBodySchema>) => {
    const chats = createChatsStorage(db);
    let left: string | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const kept = gameDungeonMapFromMetadata(fresh);
      if (!kept || kept.id !== body.map) {
        throw Object.assign(new Error("The party is not on that map."), { statusCode: 409 });
      }
      if (!gameDungeonOnWayOut(kept)) {
        throw Object.assign(new Error("The party is not at the exit."), { statusCode: 400 });
      }
      left = kept.name;
      return { gameDungeonMap: null, gameDungeonWalk: null, gameDungeonLeft: kept.name };
    });
    if (!updated || !left) return new GameRouteRefusal(404, { error: "Chat not found" });
    return { left };
  };

  // The party takes the stairs it stands on (owner 2026-11-13: separate maps per floor): the way down to the
  // next floor, at its way in; the way up to the floor above, at its way down. Each floor is laid out again
  // from the place's seed, the same every time.
  const takeDungeonStairs = async (chatId: string, body: { map: string }) => {
    const chats = createChatsStorage(db);
    let map: GameDungeonMap | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const kept = gameDungeonMapFromMetadata(fresh);
      if (!kept || kept.id !== body.map) {
        throw Object.assign(new Error("The party is not on that map."), { statusCode: 409 });
      }
      // A planned building: the link the party stands on, to its level, at the link back.
      const link = gameDungeonLinkAt(kept);
      const planInput = sitePlanInputOf(kept);
      if (link && planInput && kept.site) {
        map = {
          ...gameDungeonPlannedMap({
            plan: planInput,
            name: kept.name,
            id: crypto.randomUUID(),
            level: link.level,
            from: kept.site.level,
            ...(kept.site.traps ? { traps: true } : {}),
            state: {
              seen: kept.site.seen,
              unlocked: kept.site.unlocked,
              trapsFound: kept.site.trapsFound,
              trapsGone: kept.site.trapsGone,
            },
          }),
          ...(kept.place ? { place: kept.place } : {}),
        };
        return { gameDungeonMap: map, gameDungeonWalk: null };
      }
      const floor = kept.floor ?? 1;
      const down = gameDungeonOnWayDown(kept);
      if ((!down && !gameDungeonOnWayUp(kept)) || kept.siteSeed === undefined || !kept.floors) {
        throw Object.assign(new Error("There are no stairs here."), { statusCode: 400 });
      }
      const next = gameDungeonMapForFloor({
        setId: kept.set,
        name: kept.name,
        siteSeed: kept.siteSeed,
        floor: down ? floor + 1 : floor - 1,
        floors: kept.floors,
        id: crypto.randomUUID(),
      });
      map = {
        ...next,
        ...(kept.place ? { place: kept.place } : {}),
        // Up, the party comes out at the way down of the floor above.
        ...(!down && next.down ? { at: next.down } : {}),
      };
      return { gameDungeonMap: map, gameDungeonWalk: null };
    });
    if (!updated || !map) return new GameRouteRefusal(404, { error: "Chat not found" });
    return { map };
  };

  const enterDungeonMap = async (chatId: string, body: z.infer<typeof gameRouteMapEnterBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(db, chat.id, meta) : null;
    if (!world) return new GameRouteRefusal(400, { error: "This game has no world." });
    // A site out in the world (design-game-overworld-sites.md): the one the party is at on the overworld.
    // Else a building in the town the party is in, where it stands.
    let building: { id: string; placeId?: string; name?: string } | undefined;
    let placeKey: string;
    if (body.place) {
      const { here, locks } = await overworldPlace(chatId, meta, world);
      if (here !== body.place || !worldIsSite(world, body.place))
        return new GameRouteRefusal(400, { error: "The party is not there." });
      if (locks.has(body.place)) return new GameRouteRefusal(400, { error: "The party cannot enter that place yet." });
      building = { id: body.place, placeId: body.place };
      placeKey = body.place;
    } else {
      const found = await townOf(chatId, meta, world);
      if (!found) return new GameRouteRefusal(400, { error: "The party is not in a town." });
      if (found.at !== body.at) return new GameRouteRefusal(400, { error: "The party is not there." });
      building = found.town.buildings.find((each) => each.id === body.at);
      placeKey = building?.placeId ?? `${found.town.settlementId}:${building?.id}`;
    }
    const place = building?.placeId ? world.world.places.find((each) => each.id === building.placeId) : undefined;
    const name = building?.name ?? place?.name;
    const family = worldKitArtFamily(gameWorldKitFromMetadata(meta) ?? undefined);
    // A map made for the place by hand is the one gone down into; else one laid out
    // from its name, for a place whose words say it is one to go down into.
    const hand = building?.placeId ? worldPlaceMap(world, building.placeId) : null;
    const set =
      building && name
        ? (dungeonSetForPlace({ name, tags: place?.tags }, family) ?? (hand ? dungeonSetFor(undefined, family) : null))
        : null;
    if (!building || !name || !set) return new GameRouteRefusal(400, { error: "There is no way down here." });
    let map: GameDungeonMap | undefined;
    // A building laid out to a plan reads its fate and land from the world, and its traps from the rules.
    const planContext = await dungeonPlanContext({ world, meta, name, placeId: building.placeId });
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const current = gameDungeonMapFromMetadata(fresh);
      if (current?.place === placeKey) {
        map = current;
        return { gameDungeonView: "map" };
      }
      // Another map the party is on (one the Game Master opened) is never thrown away for this one.
      if (current)
        throw Object.assign(new Error("The party is on another map. Leave that map first."), { statusCode: 409 });
      if (hand) {
        // A hand-made map the game cannot keep (made for a later Engine) is never half kept.
        const kept = gameDungeonMapSchema.safeParse(
          gameDungeonMapFromPlaceMap(
            hand,
            name,
            set,
            crypto.randomUUID(),
            placeKey,
            (person) => worldCast(world, person.replace(/-e?\d+$/u, "")).find((each) => each.id === person)?.name,
          ),
        );
        if (!kept.success) throw Object.assign(new Error("This place's map can't be read."), { statusCode: 400 });
        map = kept.data;
      } else {
        // Its first floor; a place deeper than one floor has its way down (owner 2026-11-13).
        map = {
          ...gameDungeonSiteMap({
            setId: set.id,
            name,
            siteSeed: gameDungeonSeed(chatId, name),
            id: crypto.randomUUID(),
            ...planContext,
          }),
          place: placeKey,
        };
      }
      return { gameDungeonMap: map, gameDungeonWalk: null, gameDungeonLeft: null, gameDungeonView: "map" };
    });
    if (!updated || !map) return new GameRouteRefusal(404, { error: "Chat not found" });
    return { map };
  };

  const readOverworld = async (chatId: string) => {
    const chat = await createChatsStorage(db).getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(db, chat.id, meta) : null;
    if (!world) return { overworld: null };
    const { here, walk, present, locks, seasons, lights } = await overworldPlace(chatId, meta, world);
    // A hidden site is never sent: the player does not know it is there.
    const locked = Object.fromEntries([...locks].filter(([, lock]) => lock === "sealed"));
    const hidden = new Set([...locks].filter(([, lock]) => lock === "hidden").map(([id]) => id));
    return {
      overworld: {
        here,
        walk,
        ruined: present.ruined,
        // Only when the story keeps a site closed: an overworld without any reads as it always did.
        ...(Object.keys(locked).length ? { locked } : {}),
        ...(hidden.size ? { hidden: [...hidden] } : {}),
        // Only when the story holds a place at a season (1.351).
        ...(Object.keys(seasons).length ? { seasons } : {}),
        // Only when the Game Master holds a place at night, dusk or day (environment.ts).
        ...(Object.keys(lights).length ? { lights } : {}),
        // Region spawns (MRPG games): each settlement's level band and each cell's, for the danger view
        // and its band editor. Bands as set (story, hand or map), before the game's difficulty shifts them.
        ...(await (async () => {
          const spawns = regionSpawnGame(world, meta, (await gameRepliesBefore(db, chat.id)).all);
          return spawns
            ? {
                bands: {
                  settlements: worldSettlementBands(spawns.game),
                  cells: worldBandCells(spawns.game),
                  difficulty: spawns.difficulty,
                },
              }
            : {};
        })()),
      },
    };
  };

  // A walk to a settlement along the world's ways: its route and days read here, never the client's, the
  // days passed on the game's clock, and the walk kept for the next turn to tell the Game Master.
  const walkOverworld = async (chatId: string, { to }: z.infer<typeof gameRouteOverworldWalkBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(db, chat.id, meta) : null;
    if (!world) return new GameRouteRefusal(400, { error: "This game has no world." });
    const { here, walk, locks } = await overworldPlace(chatId, meta, world);
    if (locks.has(to)) return new GameRouteRefusal(400, { error: "The party cannot enter that place yet." });
    const route = here ? worldTrip(world, here, to) : null;
    if (!route) return new GameRouteRefusal(400, { error: "There is no route to that place from where the party is." });
    let walked: WorldWalk | undefined;
    let time: GameTime | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      // A turn told the walk, or another walk landed, since the route was read: the party is elsewhere.
      if ((worldWalkFromMetadata(fresh)?.id ?? null) !== (walk?.id ?? null)) {
        throw Object.assign(new Error("The party has moved in the meantime. Try again."), { statusCode: 409 });
      }
      walked = worldWalkJoined(walk, route, crypto.randomUUID());
      time = addMinutes((fresh.gameTime as GameTime) ?? createInitialTime(), Math.round(route.days * 24 * 60));
      return { gameWorldWalk: walked, gameTime: time };
    });
    if (!updated || !walked || !time) return new GameRouteRefusal(404, { error: "Chat not found" });
    await updateLatestGameStateWithTrackerLocks(createGameStateStorage(db), chatId, {
      time: formatGameTime(time),
    });
    await passGameInventoryTime(db, chatId, Math.round(route.days * 24 * 60));
    return { walk: walked, route, time, formatted: formatGameTime(time) };
  };

  return {
    bindGameMap,
    updateWeather,
    readTown,
    readTownInterior,
    visitTown,
    readDungeonMap,
    walkDungeonMap,
    leaveDungeonMap,
    takeDungeonStairs,
    enterDungeonMap,
    readOverworld,
    walkOverworld,
  };
}
