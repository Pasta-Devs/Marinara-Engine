import type { z } from "zod";
import {
  type combatDirectorMarinaraProgressionSchema,
  normalizeCharacterLookupName,
  marinaraLearnedSkills,
  marinaraReleaseCompanion,
  marinaraSetActiveCompanion,
  marinaraKeptTraits,
  marinaraCarryRedundant,
  marinaraClass,
  marinaraUsableSkills,
  readMarinaraCardProgression,
  marinaraEquipmentForClass,
  marinaraEquipRefusal,
  marinaraGameItemPlace,
  marinaraOwnedGear,
  setMarinaraCarried,
  setMarinaraClass,
  createMarinaraCardProgression,
  gameCardTemperament,
  gameInventoryBagKey,
  partyTemperamentFallback,
  normalizeGameInventoryStacks,
  type MarinaraCardClassic,
  type MarinaraCardProgression,
  type MarinaraPartyTemperament,
} from "@marinara-engine/shared";

/** The same progression and gear checks apply whether the player is local or seated in a room. */
export function changeMarinaraProgression(
  current: Record<string, unknown>,
  input: z.infer<typeof combatDirectorMarinaraProgressionSchema>,
  classicPicks: Map<string, MarinaraCardClassic>,
  owner?: Record<string, unknown>,
) {
  let dropped: string[] = [];
  const refuse = (refusal: string) => ({ refusal, patch: {}, progression: null, dropped });
  const cards = Array.isArray(current.gameCharacterCards)
    ? (current.gameCharacterCards as Record<string, unknown>[])
    : [];
  const index = owner
    ? cards.indexOf(owner)
    : cards.findIndex(
        (card) =>
          typeof card.name === "string" &&
          normalizeCharacterLookupName(card.name) === normalizeCharacterLookupName(input.name),
      );
  let next: MarinaraCardProgression | undefined =
    index >= 0 ? readMarinaraCardProgression(cards[index]!.marinara) : undefined;
  if (next?.fallen) {
    return refuse("This party member has fallen.");
  }
  if (input.primary && index >= 0) {
    // The player picks the primary tree. Once they have grown in it, it stays.
    const fresh = !next || (next.level === 1 && next.xp === 0 && Object.keys(next.classLevels).length === 1);
    if (!fresh) {
      return refuse("You cannot change a party member's main tree after they have gained experience in it.");
    }
    if (!next || next.primary !== input.primary) {
      const card = cards[index]!;
      const name = typeof card.name === "string" ? card.name : input.name;
      const temperament = (gameCardTemperament(card)?.initial ??
        partyTemperamentFallback(input.chatId, name)) as MarinaraPartyTemperament;
      const made = createMarinaraCardProgression({
        gameId: input.chatId,
        card: card as unknown as Parameters<typeof createMarinaraCardProgression>[0]["card"],
        temperament: next?.temperament ?? temperament,
        primary: input.primary,
        classic: classicPicks.get(normalizeCharacterLookupName(name)),
      });
      next = {
        ...made,
        ...(next?.row ? { row: next.row } : {}),
        ...(next?.equipment ? { equipment: next.equipment } : {}),
        // Their tamed beasts aren't the class's: they stay with them through a new main tree.
        ...(next?.companions ? { companions: next.companions } : {}),
        ...(next?.activeCompanion ? { activeCompanion: next.activeCompanion } : {}),
        ...(next?.pendingCompanion ? { pendingCompanion: next.pendingCompanion } : {}),
      };
    }
  }
  if (!next) {
    return refuse(
      "This party member has no MRPG class yet. Pick their main tree, or they will get one in their first fight.",
    );
  }
  if (input.row !== undefined) {
    const { row: _row, ...rest } = next;
    next = input.row ? { ...rest, row: input.row } : rest;
  }
  if (next.fallen) {
    return refuse("This party member has fallen.");
  }
  if (input.activeCompanion || input.releaseCompanion) {
    if (current.gameActiveState === "combat") {
      return refuse("You can only swap companions outside battle.");
    }
    try {
      if (input.releaseCompanion) next = marinaraReleaseCompanion(next, input.releaseCompanion);
      if (input.activeCompanion) next = marinaraSetActiveCompanion(next, input.activeCompanion);
    } catch (err) {
      return refuse(err instanceof Error ? err.message : "No such companion.");
    }
  }
  try {
    const before = marinaraUsableSkills(next);
    if (input.classId && input.classId !== next.activeClass)
      next = { ...next, ...setMarinaraClass(next, input.classId) };
    // A class switched to sets its own skills apart from the carried ones: one carried from it is
    // dropped, as is one its tree keeps anyway (a trait).
    const kept = marinaraKeptTraits(next);
    const archetype = marinaraClass(next.activeClass)?.archetype;
    const carried: string[] = [];
    for (const id of input.carried ?? next.carried) {
      const keep = marinaraLearnedSkills(next!).some(
        (skill) =>
          skill.id === id &&
          skill.classId !== next!.activeClass &&
          !(kept.includes(id) && marinaraClass(skill.classId)?.archetype === archetype) &&
          !marinaraCarryRedundant({ ...next!, carried }, id),
      );
      if (keep && !carried.includes(id)) carried.push(id);
    }
    const afterIds = () => new Set(marinaraUsableSkills(next!).map((skill) => skill.id));
    next = { ...next, ...setMarinaraCarried(next, input.carried && !input.classId ? input.carried : carried) };
    // Say what the change took away (a promotion dropped the Witch's Rot unseen).
    const now = afterIds();
    dropped = [...new Set(before.filter((skill) => !now.has(skill.id)).map((skill) => skill.label))];
    // Gear the new class can't use comes off; gear asked for must fit the class and be in a bag,
    // one for everyone wearing it.
    let equipment = marinaraEquipmentForClass(next.activeClass, next.equipment);
    if (input.equipment) {
      const stacks = normalizeGameInventoryStacks(current.gameInventory);
      const place = marinaraGameItemPlace(current);
      const requested = { classId: next.activeClass, equipment: input.equipment };
      if (owner) {
        // Both accessory slots can take the same item. Each copy must be in this player's bag.
        const key = gameInventoryBagKey(input.name);
        const own = stacks.filter((stack) => stack.holder && gameInventoryBagKey(stack.holder) === key);
        const missing = marinaraEquipRefusal({ ...requested, owned: marinaraOwnedGear(own, place), others: [] });
        if (missing) return refuse(missing);
      }
      const why = marinaraEquipRefusal({
        ...requested,
        owned: marinaraOwnedGear(stacks, place),
        others: cards.flatMap((card, i) =>
          i === index ? [] : [readMarinaraCardProgression(card.marinara)?.equipment],
        ),
      });
      if (why) {
        return refuse(why);
      }
      equipment = input.equipment;
    }
    const { equipment: _was, ...rest } = next;
    next = { ...rest, ...(equipment && Object.keys(equipment).length ? { equipment } : {}) };
  } catch (err) {
    return refuse(err instanceof Error ? err.message : "That class change is not allowed.");
  }
  // A card whose class text names its MRPG class (an upgraded Legacy card) follows a class change.
  const was = readMarinaraCardProgression(cards[index]!.marinara);
  const wasLabel = was ? marinaraClass(was.activeClass)?.label : undefined;
  const nowLabel = marinaraClass(next.activeClass)?.label;
  const patch = {
    gameCharacterCards: cards.map((card, i) =>
      i !== index
        ? card
        : {
            ...card,
            ...(wasLabel && nowLabel && card.class === wasLabel ? { class: nowLabel } : {}),
            marinara: next,
          },
    ),
  };
  return { refusal: null, patch, progression: next, dropped };
}
