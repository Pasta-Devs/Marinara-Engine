// Character Tracker wardrobe changes (#10134, #10153): with "Change outfits and forms from the story" on, the tracker
// may name the Wardrobe outfit or Form a chat character changed into, or take one off, and this sets the chat's pick,
// so the sprite folder, the narrator's <current_wardrobe> and the Illustrator follow. A name that matches no item
// (or two) changes nothing; only `null` or "none" takes one off.
import {
  characterTrackerLockKey,
  isTrackerFieldLocked,
  normalizeTextForMatch,
  normalizeWardrobeItems,
  parseCardData,
  readChatWardrobePick,
  resolveActiveWardrobe,
  wardrobeFormReplacesAppearance,
  WARDROBE_OUTFIT_OFF,
  readTrackerWardrobeChanges,
  resolveTrackerWardrobeSettings,
  setChatWardrobePick,
  CHAT_WARDROBE_METADATA_KEY,
  cardWardrobe,
  type AgentResult,
  type PresentCharacter,
  type TrackerFieldLocks,
  type TrackerWardrobeChange,
  type AgentContext,
  type WardrobeEntityKind,
  type WardrobeItem,
} from "@marinara-engine/shared";
import type { DB } from "../../../db/connection.js";
import { logger } from "../../../lib/logger.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { createChatsStorage } from "../../storage/chats.storage.js";
import type { AgentResultEffectDeps } from "./types.js";

type Card = { id: string; name: string; nameAliases?: readonly string[] | null };
type Slot = "outfit" | "form";

/** What changed for one character: `itemName` null means the outfit came off, or the Form ended. */
export type TrackerWardrobeChangeEvent = {
  characterId: string;
  characterName: string;
  slot: Slot;
  itemName: string | null;
  /** The item worn before, when the card still has it; for "Raven takes off Swimsuit". */
  previousName: string | null;
};

const SLOTS: readonly Slot[] = ["outfit", "form"];
const SLOT_MODE: Record<Slot, WardrobeItem["mode"]> = { outfit: "outfit", form: "transformation" };
// A Form replaces the character's appearance, so a locked Appearance field keeps the Form.
const SLOT_LOCK_FIELD = { outfit: "outfit", form: "appearance" } as const;
const NONE = "none";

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
 * The item a change puts on, "off" to take the slot's item off, or null to leave the slot alone: an absent slot, a
 * name that matches no item (or several). "none" means off unless the card has an item of that name.
 */
function resolveSlot(
  change: TrackerWardrobeChange,
  slot: Slot,
  items: readonly WardrobeItem[],
): WardrobeItem | "off" | null {
  const value = change[slot];
  if (value === undefined) return null;
  if (value === null) return "off";
  const raw = slot === "outfit" ? change.rawOutfit : change.rawForm;
  const found = findEither(value, raw, (name) => {
    const key = normalizeTextForMatch(name);
    return single(items.filter((item) => normalizeTextForMatch(item.name) === key));
  });
  if (found) return found;
  const namesNone = items.some((item) => normalizeTextForMatch(item.name) === NONE);
  return !namesNone && normalizeTextForMatch(value) === NONE ? "off" : null;
}

/** The character list a tracker saved, and its locks. */
type TrackedLocks = {
  characters: ReadonlyArray<{ characterId?: unknown }>;
  fieldLocks: TrackerFieldLocks | null | undefined;
};

/** A locked Outfit field keeps the outfit, a locked Appearance field keeps the Form. */
function isSlotLocked(tracked: TrackedLocks, cardId: string, slot: Slot): boolean {
  const rowIndex = tracked.characters.findIndex((row) => row.characterId === cardId);
  return (
    rowIndex >= 0 &&
    isTrackerFieldLocked(
      tracked.fieldLocks,
      characterTrackerLockKey(
        tracked.characters[rowIndex] as unknown as Pick<PresentCharacter, "characterId" | "name">,
        rowIndex,
        SLOT_LOCK_FIELD[slot],
      ),
    )
  );
}

/** What a slot wears with this pick. */
function wornItem(wardrobe: unknown, slot: Slot, pick: ReturnType<typeof readChatWardrobePick>): WardrobeItem | null {
  const active = resolveActiveWardrobe(wardrobe, pick);
  return slot === "form" ? active.form : active.outfit;
}

/**
 * Applies a tracker result's `wardrobe` entries. `tracked` is the character list as saved this turn and `fieldLocks`
 * its locks: a locked Outfit field keeps the outfit, a locked Appearance field keeps the Form. Never throws.
 */
export async function applyTrackerWardrobeChanges(
  result: AgentResult,
  deps: AgentResultEffectDeps,
  tracked: TrackedLocks,
): Promise<TrackerWardrobeChangeEvent[]> {
  if (!resolveTrackerWardrobeSettings(deps.trackers.characters.agentSettings(result)).enabled) return [];
  const changes = readTrackerWardrobeChanges(result.data);
  if (changes.length === 0) return [];
  return applyWardrobeChanges(changes, deps, {
    cards: deps.trackers.characters.cards,
    kind: "character",
    label: "tracker wardrobe",
    locked: (card, slot) => isSlotLocked(tracked, card.id, slot),
  });
}

/**
 * The end of a tracker backfill (#11942): for each outfit or Form its steps chose, the chat takes the pick in `copy`,
 * the chat metadata the steps worked on. A locked one stays, and with `keepPicked` one the chat has picked itself.
 */
export async function takeOverWardrobePicks(args: {
  db: DB;
  chatId: string;
  copy: unknown;
  choices: ReadonlyArray<Pick<TrackerWardrobeChangeEvent, "characterId" | "characterName" | "slot">>;
  personaId: string | null;
  keepPicked: boolean;
  loadLocks: () => Promise<TrackedLocks>;
}): Promise<TrackerWardrobeChangeEvent[]> {
  const { db, chatId, copy, choices, keepPicked } = args;
  if (choices.length === 0) return [];
  const characters = createCharactersStorage(db);
  const planned: Array<(typeof choices)[number] & { kind: WardrobeEntityKind; wardrobe: unknown }> = [];
  for (const choice of choices) {
    const wardrobe = cardWardrobe((await characters.getById(choice.characterId))?.data);
    planned.push({ ...choice, wardrobe, kind: choice.characterId === args.personaId ? "persona" : "character" });
  }
  const changed: TrackerWardrobeChangeEvent[] = [];
  await createChatsStorage(db).patchMetadata(chatId, async (current) => {
    // Read inside the write, which a lock or a pick made by hand waits for.
    const locks = await args.loadLocks();
    const taken = planned.filter(({ characterId, slot, kind }) => {
      const pick = readChatWardrobePick(current, kind, characterId);
      const picked = slot === "form" ? pick?.formId : pick?.outfitId || pick?.outfitOff;
      return !(keepPicked && picked) && !isSlotLocked(locks, characterId, slot);
    });
    let next: Record<string, unknown> = current;
    for (const { characterId, slot, kind } of taken) {
      const pick = readChatWardrobePick(copy, kind, characterId);
      const outfit = pick?.outfitOff ? WARDROBE_OUTFIT_OFF : pick?.outfitId;
      next = setChatWardrobePick(next, kind, characterId, slot, (slot === "form" ? pick?.formId : outfit) ?? null);
    }
    changed.length = 0;
    for (const { characterId, characterName, slot, kind, wardrobe } of taken) {
      const was = wornItem(wardrobe, slot, readChatWardrobePick(current, kind, characterId));
      const now = wornItem(wardrobe, slot, readChatWardrobePick(next, kind, characterId));
      if (was?.id === now?.id) continue;
      changed.push({ characterId, characterName, slot, itemName: now?.name ?? null, previousName: was?.name ?? null });
    }
    return taken.length > 0 ? { [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] ?? {} } : {};
  });
  return changed;
}

/** The card the user plays, as the route knows it, when its Wardrobe has outfits or Forms (#10465). */
export type PersonaWardrobeOwner = Card & { kind: WardrobeEntityKind };

/** The persona's owner for the effect, from the agent context's persona (null without a Wardrobe). */
export function personaWardrobeOwner(persona: AgentContext["persona"] | null | undefined): PersonaWardrobeOwner | null {
  const wardrobe = persona?.wardrobe;
  if (!persona || !wardrobe) return null;
  return {
    id: wardrobe.id,
    name: persona.name,
    ...(persona.nameAliases?.length ? { nameAliases: persona.nameAliases } : {}),
    kind: wardrobe.kind,
  };
}

/**
 * Applies a Persona Stats result's `wardrobe` entries to the persona (#10465). An entry must name the persona; a
 * persona that is also a chat character is the Character Tracker's to change. No field locks: Persona Stats has no
 * Outfit field. Never throws.
 */
export async function applyPersonaWardrobeChanges(
  result: AgentResult,
  deps: AgentResultEffectDeps,
): Promise<TrackerWardrobeChangeEvent[]> {
  const owner = deps.trackers.personaWardrobe;
  if (!owner) return [];
  if (!resolveTrackerWardrobeSettings(deps.trackers.characters.agentSettings(result)).enabled) return [];
  if (deps.trackers.characters.cards.some((card) => card.id === owner.id)) return [];
  const changes = readTrackerWardrobeChanges(result.data);
  if (changes.length === 0) return [];
  return applyWardrobeChanges(changes, deps, {
    cards: [owner],
    kind: owner.kind,
    label: "persona wardrobe",
    locked: () => false,
  });
}

/** Sets the chat's picks the changes name, for cards of one kind. */
async function applyWardrobeChanges(
  changes: readonly TrackerWardrobeChange[],
  deps: AgentResultEffectDeps,
  owner: {
    cards: readonly Card[];
    kind: WardrobeEntityKind;
    /** For the logs. */
    label: string;
    locked: (card: Card, slot: Slot) => boolean;
  },
): Promise<TrackerWardrobeChangeEvent[]> {
  const label = owner.label;
  try {
    const characters = createCharactersStorage(deps.trackers.db);
    type Planned = {
      card: Card;
      slot: Slot;
      /** null clears the pick; "off" takes the default outfit off too (#10170). */
      item: WardrobeItem | "off" | null;
      /** The item is the card's soft default outfit (#10170). */
      isDefault: boolean;
      /** All of the card's items, to resolve what the chat wears before and after. */
      items: WardrobeItem[];
    };
    const planned = new Map<string, Planned>();
    for (const change of changes) {
      const card = findEither(change.character, change.rawCharacter, (name) => findCard(owner.cards, name));
      if (!card) {
        logger.debug('[agent-effects] %s: no card named "%s"', label, change.character);
        continue;
      }
      let cardItems: WardrobeItem[] | null = null;
      for (const slot of SLOTS) {
        if (change[slot] === undefined) continue;
        if (owner.locked(card, slot)) {
          logger.debug("[agent-effects] %s: %s's %s is locked; keeping the pick", label, card.name, slot);
          continue;
        }
        // The authored card, not the chat's projection: the items are the same, and nothing else is needed.
        cardItems ??= normalizeWardrobeItems(
          parseCardData((await characters.getById(card.id))?.data).extensions?.wardrobe,
        );
        const items = cardItems.filter((item) => item.mode === SLOT_MODE[slot]);
        const resolved = resolveSlot(change, slot, items);
        if (!resolved) {
          logger.debug(
            '[agent-effects] %s: "%s" matches none or several of %s\'s %ss; keeping the pick',
            label,
            change[slot],
            card.name,
            slot,
          );
          continue;
        }
        // Taking the outfit off takes the soft default (#10170) off too when the card has one, so the tracker's own
        // Outfit line is what the character wears.
        const fallback = slot === "outfit" ? (items.find((item) => item.default === true) ?? null) : null;
        planned.set(`${card.id}:${slot}`, {
          card,
          slot,
          item: resolved === "off" ? (fallback ? "off" : null) : resolved,
          isDefault: resolved !== "off" && resolved.id === fallback?.id,
          items: cardItems,
        });
      }
    }
    if (planned.size === 0) return [];

    deps.signal?.throwIfAborted();
    const changed: TrackerWardrobeChangeEvent[] = [];
    // A changed stored pick, with or without a change in what the chat wears.
    let wrote = false;
    await deps.chats.patchMetadata(deps.chatId, (current) => {
      changed.length = 0;
      // The write waits its turn in the chat's queue; a retry cancelled meanwhile changes nothing.
      if (deps.signal?.aborted) return current;
      let next: Record<string, unknown> = current;
      // Forms first: whether the soft default is worn depends on the Form this same result may put on (#10255).
      const ordered = [...planned.values()].sort((a, b) => Number(a.slot === "outfit") - Number(b.slot === "outfit"));
      wrote = false;
      for (const { card, slot, item, isDefault, items } of ordered) {
        const wardrobe = { items };
        const before = readChatWardrobePick(next, owner.kind, card.id);
        // The default is what no pick wears, so naming it clears the pick and stays quiet (#10170). Under a Form with
        // prose no pick wears nothing (#10255), so there it is put on as a pick. A chat that already picked it by name
        // keeps that pick (#10286): it is the same outfit, worn with its reminder.
        const value =
          item === "off"
            ? WARDROBE_OUTFIT_OFF
            : isDefault &&
                item &&
                before?.outfitId !== item.id &&
                !wardrobeFormReplacesAppearance(resolveActiveWardrobe(wardrobe, before).form)
              ? null
              : (item?.id ?? null);
        const after = setChatWardrobePick(next, owner.kind, card.id, slot, value);
        const afterPick = readChatWardrobePick(after, owner.kind, card.id);
        // The pick is stored whenever it changes, even when the chat wears the same now: an outfit taken off under a
        // Form stays off after it, and a cleared pick of the default doesn't come back under a later Form.
        if (JSON.stringify(before) !== JSON.stringify(afterPick)) {
          next = after;
          wrote = true;
        }
        // The toast follows what the chat wears, not the stored pick: a pick of the default and no pick wear the same.
        const was = wornItem(wardrobe, slot, before);
        const now = wornItem(wardrobe, slot, afterPick);
        // A backfill's step reports every choice, because the chat may wear something else than its copy (#11942).
        if (deps.origin !== "backfill" && (was?.id ?? null) === (now?.id ?? null)) continue;
        changed.push({
          characterId: card.id,
          characterName: card.name,
          slot,
          itemName: now?.name ?? null,
          previousName: was?.name ?? null,
        });
      }
      // Events in the result's order, though Forms were applied first.
      const order = [...planned.keys()];
      changed.sort((x, y) => order.indexOf(`${x.characterId}:${x.slot}`) - order.indexOf(`${y.characterId}:${y.slot}`));
      // patchMetadata merges keys, so the last pick taken off writes an empty map; an unchanged chat writes nothing.
      return wrote ? { [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] ?? {} } : {};
    });
    for (const change of changed) {
      logger.info(
        "[agent-effects] %s: %s %s %s origin=%s chatId=%s",
        label,
        change.characterName,
        change.slot,
        change.itemName ?? "off",
        deps.origin,
        deps.chatId,
      );
    }
    return changed;
  } catch (err) {
    deps.signal?.throwIfAborted();
    if (deps.strict) throw err;
    logger.warn(
      err,
      "[agent-effects] %s: failed to change the wardrobe origin=%s chatId=%s",
      label,
      deps.origin,
      deps.chatId,
    );
    return [];
  }
}
