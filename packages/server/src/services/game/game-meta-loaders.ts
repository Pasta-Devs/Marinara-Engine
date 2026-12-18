// Game: what a game's chat is read with before it is shown or prompted (#10605): its party's portraits, and its metadata
// with the party's map position and the Journal brought up to date.
import { getStoryboardLibraryCharacterIds } from "./game-illustration-assets.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { loadScopedCharacterAvatarLookup, sanitizeGameNpcAvatarUrls } from "./npc-avatar-utils.js";
import { logger } from "../../lib/logger.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import type { GameNpc } from "@marinara-engine/shared";
import { extractActiveQuests, type Journal, createJournal, reconcileJournal } from "./journal.service.js";
import { syncGameMapMetaPartyPosition } from "./map-position.service.js";
import type { DB } from "../../db/connection.js";

export function createGameMetaLoaders(db: DB) {
  const loadGameAvatarLookup = async (meta: Record<string, unknown>, chatCharacterIds: string[]) => {
    const ids = getStoryboardLibraryCharacterIds(
      meta,
      (meta.gameSetupConfig as Record<string, unknown>) ?? null,
      chatCharacterIds,
    );
    const characters = createCharactersStorage(db);
    return loadScopedCharacterAvatarLookup(
      ids,
      (scopedIds) => characters.getByIds(scopedIds),
      (error) => logger.warn(error, "[game] Failed to load active character portraits"),
    );
  };

  const buildHydratedGameMeta = async (
    chatId: string,
    baseMeta: Record<string, unknown>,
    options: { explicitLocation?: string | null } = {},
  ): Promise<Record<string, unknown>> => {
    const gameStateStore = createGameStateStorage(db);
    const latestState = await gameStateStore.getLatest(chatId);

    let hydratedMeta = baseMeta;
    const gameNpcs = Array.isArray(hydratedMeta.gameNpcs) ? (hydratedMeta.gameNpcs as GameNpc[]) : null;
    if (gameNpcs) {
      const sanitizedNpcs = sanitizeGameNpcAvatarUrls(gameNpcs);
      if (sanitizedNpcs !== gameNpcs) hydratedMeta = { ...hydratedMeta, gameNpcs: sanitizedNpcs };
    }
    const activeQuests = extractActiveQuests(latestState?.playerStats);
    // Prefer a caller-supplied explicit location over the most recent snapshot. The snapshot's
    // location field only refreshes after /generate persists a new game state, so callers that
    // have just committed a deliberate move (e.g. /map/move) need to override it — otherwise the
    // sync and journal reconciliation below run against the previous location.
    const snapshotLocation = typeof latestState?.location === "string" ? latestState.location : null;
    const currentLocation = options.explicitLocation ?? snapshotLocation;
    hydratedMeta = syncGameMapMetaPartyPosition(hydratedMeta, currentLocation);
    const currentJournal = (hydratedMeta.gameJournal as Journal) ?? createJournal();
    return {
      ...hydratedMeta,
      gameJournal: reconcileJournal(currentJournal, hydratedMeta, activeQuests, currentLocation),
    };
  };

  return { loadGameAvatarLookup, buildHydratedGameMeta };
}
