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

/** A name that fits several entries: unlike no match, it must not fall back to another form of the name. */
const AMBIGUOUS = Symbol("ambiguous");
type Found<T> = T | null | typeof AMBIGUOUS;

/** The one entry of `matches`, null for none, AMBIGUOUS for several. */
function single<T>(matches: readonly T[]): Found<T> {
  if (matches.length === 0) return null;
  return matches.length === 1 ? matches[0]! : AMBIGUOUS;
}

/** The card a tracker's `character` names: its id, else a name or Other name no other card shares. */
function findCard(cards: readonly Card[], name: string): Found<Card> {
  const byId = cards.find((card) => card.id === name);
  if (byId) return byId;
  const key = normalizeTextForMatch(name);
  if (!key) return null;
  const byName = single(cards.filter((card) => normalizeTextForMatch(card.name) === key));
  if (byName !== null) return byName;
  return single(cards.filter((card) => (card.nameAliases ?? []).some((alias) => normalizeTextForMatch(alias) === key)));
}

/**
 * The entry a name finds, trying the unescaped name and, when it differs, the name as written. Both finding different
 * entries (a card holds "A &amp; B" and "A & B"), or either fitting several, is ambiguous and finds nothing.
 */
function findEither<T>(decoded: string, raw: string | undefined, find: (name: string) => Found<T>): T | null {
  const found = find(decoded);
  if (found === AMBIGUOUS) return null;
  if (raw === undefined) return found;
  const foundRaw = find(raw);
  if (foundRaw === AMBIGUOUS) return null;
  if (found && foundRaw && found !== foundRaw) return null;
  return found ?? foundRaw;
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
      const card = findEither(change.character, change.rawCharacter, (name) => findCard(target.cards, name));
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
      const outfits = normalizeWardrobeItems(parseCardData(row?.data).extensions?.wardrobe).filter(
        (item) => item.mode === "outfit",
      );
      const outfit = findEither(change.outfit, change.rawOutfit, (name) => {
        const key = normalizeTextForMatch(name);
        return single(outfits.filter((item) => normalizeTextForMatch(item.name) === key));
      });
      if (!outfit) {
        logger.debug(
          '[agent-effects] tracker wardrobe: "%s" matches none or several of %s\'s outfits; keeping the pick',
          change.outfit,
          card.name,
        );
        continue;
      }
      picks.set(card.id, { card, outfitId: outfit.id, outfitName: outfit.name });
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
