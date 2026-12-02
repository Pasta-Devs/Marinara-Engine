// Character Tracker outfit changes (#10134): with "Change outfits from the story" on, the tracker may name the
// Wardrobe outfit a chat character changed into, and this sets the chat's pick, so the sprite folder, the narrator's
// <current_wardrobe> and the Illustrator follow. A name that matches no outfit (or two) changes nothing.
import {
  characterTrackerLockKey,
  isTrackerFieldLocked,
  normalizeTextForMatch,
  normalizeWardrobeItems,
  parseCardData,
  readChatWardrobePick,
  readTrackerWardrobeChanges,
  resolveTrackerWardrobeSettings,
  setChatWardrobePick,
  CHAT_WARDROBE_METADATA_KEY,
  type AgentResult,
  type PresentCharacter,
  type TrackerFieldLocks,
} from "@marinara-engine/shared";
import { logger } from "../../../lib/logger.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import type { AgentResultEffectDeps } from "./types.js";

type Card = { id: string; name: string; nameAliases?: readonly string[] | null };

export type TrackerWardrobeChangeEvent = { characterId: string; characterName: string; outfitName: string };

/** The card a tracker's `character` names: its id, else a name or Other name no other card shares. */
function findCard(cards: readonly Card[], name: string): Card | null {
  const byId = cards.find((card) => card.id === name);
  if (byId) return byId;
  const key = normalizeTextForMatch(name);
  if (!key) return null;
  const byName = cards.filter((card) => normalizeTextForMatch(card.name) === key);
  if (byName.length > 0) return byName.length === 1 ? byName[0]! : null;
  const byAlias = cards.filter((card) =>
    (card.nameAliases ?? []).some((alias) => normalizeTextForMatch(alias) === key),
  );
  return byAlias.length === 1 ? byAlias[0]! : null;
}

/**
 * Applies a tracker result's `wardrobe` entries. `tracked` is the character list as saved this turn and `fieldLocks`
 * its locks: a character whose Outfit field the user locked keeps the outfit the chat has. Never throws.
 */
export async function applyTrackerWardrobeChanges(
  result: AgentResult,
  deps: AgentResultEffectDeps,
  tracked: { characters: ReadonlyArray<Record<string, unknown>>; fieldLocks: TrackerFieldLocks | null | undefined },
): Promise<TrackerWardrobeChangeEvent[]> {
  const target = deps.trackers.characters;
  if (!resolveTrackerWardrobeSettings(target.agentSettings(result)).enabled) return [];
  const changes = readTrackerWardrobeChanges(result.data);
  if (changes.length === 0) return [];
  try {
    const characters = createCharactersStorage(deps.trackers.db);
    const picks = new Map<string, { card: Card; outfitId: string; outfitName: string }>();
    for (const change of changes) {
      const card = findCard(target.cards, change.character);
      if (!card) {
        logger.debug('[agent-effects] tracker wardrobe: no chat card named "%s"', change.character);
        continue;
      }
      const rowIndex = tracked.characters.findIndex((row) => row.characterId === card.id);
      if (
        rowIndex >= 0 &&
        isTrackerFieldLocked(
          tracked.fieldLocks,
          characterTrackerLockKey(
            tracked.characters[rowIndex] as unknown as Pick<PresentCharacter, "characterId" | "name">,
            rowIndex,
            "outfit",
          ),
        )
      ) {
        logger.debug("[agent-effects] tracker wardrobe: %s's outfit is locked; keeping the pick", card.name);
        continue;
      }
      // The authored card, not the chat's projection: the items are the same, and nothing else is needed.
      const row = await characters.getById(card.id);
      const key = normalizeTextForMatch(change.outfit);
      const matches = normalizeWardrobeItems(parseCardData(row?.data).extensions?.wardrobe).filter(
        (item) => item.mode === "outfit" && normalizeTextForMatch(item.name) === key,
      );
      if (matches.length !== 1) {
        logger.debug(
          '[agent-effects] tracker wardrobe: "%s" matches %d of %s\'s outfits; keeping the pick',
          change.outfit,
          matches.length,
          card.name,
        );
        continue;
      }
      picks.set(card.id, { card, outfitId: matches[0]!.id, outfitName: matches[0]!.name });
    }
    if (picks.size === 0) return [];

    deps.signal?.throwIfAborted();
    const changed: TrackerWardrobeChangeEvent[] = [];
    await deps.chats.patchMetadata(deps.chatId, (current) => {
      changed.length = 0;
      let next: Record<string, unknown> = current;
      for (const { card, outfitId, outfitName } of picks.values()) {
        if (readChatWardrobePick(next, "character", card.id)?.outfitId === outfitId) continue;
        next = setChatWardrobePick(next, "character", card.id, "outfit", outfitId);
        changed.push({ characterId: card.id, characterName: card.name, outfitName });
      }
      // patchMetadata merges keys; an unchanged chat writes nothing new.
      return changed.length > 0 ? { [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] } : {};
    });
    for (const change of changed) {
      logger.info(
        "[agent-effects] tracker wardrobe: %s now wears %s origin=%s chatId=%s",
        change.characterName,
        change.outfitName,
        deps.origin,
        deps.chatId,
      );
    }
    return changed;
  } catch (err) {
    deps.signal?.throwIfAborted();
    logger.warn(
      err,
      "[agent-effects] tracker wardrobe: failed to set the outfit origin=%s chatId=%s",
      deps.origin,
      deps.chatId,
    );
    return [];
  }
}
